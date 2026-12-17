import base64
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
import json
import logging
import re
import time
import urllib.parse
import urllib.request
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from google import genai

from app.config import settings
from app.constants import LANGUAGE_NAME_TO_CODE, SUPPORTED_LANGUAGES

LATIN_TARGET_LANGS = {"English", "French", "Spanish", "German", "Portuguese"}
logger = logging.getLogger(__name__)


@lru_cache(maxsize=2)
def _create_client(api_key: str, timeout_ms: int) -> "genai.Client":
    from google import genai
    types = _genai_types()

    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(
            timeout=timeout_ms,
            retry_options=types.HttpRetryOptions(attempts=1),
        ),
    )


def _client(timeout_ms: int | None = None) -> "genai.Client":
    if not settings.gemini_api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured on the server.")
    return _create_client(
        settings.gemini_api_key,
        timeout_ms if timeout_ms is not None else settings.gemini_request_timeout_ms,
    )


def warmup_ai_client() -> None:
    if not settings.gemini_api_key:
        return
    started_at = time.perf_counter()
    _client()
    duration_ms = round((time.perf_counter() - started_at) * 1000)
    if duration_ms >= 1000:
        logger.warning("Gemini client warmup took %s ms.", duration_ms)


def _genai_types():
    from google.genai import types

    return types


def _json_text(text: str | None) -> dict | list:
    cleaned = (text or "").strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned).strip()
    return json.loads(cleaned) if cleaned else {}


def _generate(
    contents,
    response_mime_type: str = "application/json",
    timeout_budget_ms: int | None = None,
):
    budget_ms = (
        settings.gemini_request_timeout_ms
        if timeout_budget_ms is None
        else timeout_budget_ms
    )
    setup_started_at = time.perf_counter()
    types = _genai_types()
    client = _client(timeout_ms=budget_ms)
    setup_duration_ms = round((time.perf_counter() - setup_started_at) * 1000)
    if setup_duration_ms >= 1000:
        logger.warning("Gemini client setup took %s ms.", setup_duration_ms)
    deadline = time.monotonic() + budget_ms / 1000
    last_error = None
    last_code = None
    models = dict.fromkeys((settings.gemini_primary_model, settings.gemini_fallback_model))
    model_list = list(models)
    first_attempt = True
    for model_index, model in enumerate(model_list):
        is_fallback = model_index == len(model_list) - 1
        deadline_exceeded = False
        model_unavailable = False
        provider_busy = False
        for attempt in range(2 if is_fallback else 1):
            remaining_ms = int((deadline - time.monotonic()) * 1000)
            if remaining_ms <= 0:
                last_error = TimeoutError("Gemini request time budget exceeded.")
                last_code = 504
                logger.warning("Gemini request time budget exhausted before model %s.", model)
                break

            timeout_granularity_ms = min(1000, budget_ms)
            request_timeout_ms = (remaining_ms // timeout_granularity_ms) * timeout_granularity_ms
            if first_attempt:
                first_attempt = False
            else:
                client = _client(timeout_ms=request_timeout_ms or remaining_ms)
            started_at = time.perf_counter()
            try:
                response = client.models.generate_content(
                    model=model,
                    contents=contents,
                    config=types.GenerateContentConfig(response_mime_type=response_mime_type),
                )
                duration_ms = round((time.perf_counter() - started_at) * 1000)
                if duration_ms >= 1000:
                    logger.warning(
                        "Gemini generation completed slowly (model=%s, attempt=%s, duration_ms=%s).",
                        model,
                        attempt + 1,
                        duration_ms,
                    )
                return response
            except Exception as exc:
                last_error = exc
                code = getattr(exc, "code", None)
                last_code = code
                logger.warning(
                    "Gemini generation failed (model=%s, attempt=%s, status=%s, error_type=%s, duration_ms=%s).",
                    model,
                    attempt + 1,
                    code,
                    type(exc).__name__,
                    round((time.perf_counter() - started_at) * 1000),
                )
                message = str(exc).casefold()
                deadline_exceeded = isinstance(exc, TimeoutError) or code == 504 or any(
                    marker in message
                    for marker in ("deadline_exceeded", "deadline expired", "timed out")
                )
                model_unavailable = code == 404 or (
                    code == 400
                    and "model" in message
                    and any(phrase in message for phrase in ("not found", "not supported", "unknown"))
                )
                provider_busy = code in {429, 500, 502, 503}
                if deadline_exceeded:
                    if not is_fallback:
                        logger.warning(
                            "Gemini model %s timed out; trying the fallback model.",
                            model,
                        )
                    break
                if is_fallback and attempt == 0 and code in {500, 502, 503}:
                    logger.warning(
                        "Gemini fallback model %s returned provider status %s; retrying once.",
                        model,
                        code,
                    )
                    time.sleep(0.5)
                    continue
                if not is_fallback and (model_unavailable or provider_busy):
                    logger.warning(
                        "Gemini model %s returned provider status %s; trying the fallback model.",
                        model,
                        code,
                    )
                    break
                break
        if not is_fallback and not (deadline_exceeded or model_unavailable or provider_busy):
            break
    if isinstance(last_error, TimeoutError) or last_code == 504:
        message = "The AI service took too long to respond. Please try again."
    elif last_code in {429, 500, 502, 503}:
        message = "The translation service is busy right now. Please try again in a moment."
    else:
        message = "The translation service is temporarily unavailable. Please try again shortly."
    raise RuntimeError(message) from last_error


def translate_text(text: str, source_lang: str, target_lang: str, context: str = "") -> dict:
    translit_rule = (
        f"Because {target_lang} uses Latin script, transliteration must be empty."
        if target_lang in LATIN_TARGET_LANGS
        else f"Give a Romanized pronunciation guide for the {target_lang} translation only."
    )
    prompt = (
        f"Translate the entire input naturally into {target_lang}. "
        f"Source language: {source_lang}. {translit_rule} "
        "Translate every sentence including mixed-language words, and never omit clauses. "
        "Return JSON with translatedText, detectedLanguage, transliteration, culturalTip. "
        f"Travel context: {context or 'Travel communication'}.\nInput:\n{text}"
    )
    result = _json_text(_generate(prompt).text)
    if not isinstance(result, dict) or not str(result.get("translatedText", "")).strip():
        raise RuntimeError("Translation service returned an empty result. Please try again.")
    result.setdefault("detectedLanguage", source_lang if source_lang != "Auto-detect" else "Detected")
    result.setdefault("transliteration", "")
    result.setdefault("culturalTip", "")
    if target_lang in LATIN_TARGET_LANGS:
        result["transliteration"] = ""
    return result


def translate_phrase_batch(phrases: list[str], target_lang: str) -> list[dict]:
    numbered = "\n".join(f"{i + 1}. {phrase}" for i, phrase in enumerate(phrases))
    prompt = (
        f"Translate these English travel phrases into natural, polite {target_lang}. "
        "Give a Romanized pronunciation for non-Latin scripts. Return a JSON array with "
        "objects {original, translation, pronunciation} in the same order.\n" + numbered
    )
    result = _json_text(_generate(prompt).text)
    return result if isinstance(result, list) else []


def _translate_phrase_with_mymemory(phrase: str, target_lang: str) -> dict | None:
    language_code = LANGUAGE_NAME_TO_CODE[target_lang]
    query = urllib.parse.urlencode({
        "q": phrase,
        "langpair": f"en|{language_code}",
    })
    request = urllib.request.Request(
        f"https://api.mymemory.translated.net/get?{query}",
        headers={"User-Agent": "TravelTalk/1.0"},
    )
    try:
        with urllib.request.urlopen(request, timeout=4) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except Exception as exc:
        logger.warning("MyMemory phrase translation failed (%s).", type(exc).__name__)
        return None

    translation = str(payload.get("responseData", {}).get("translatedText", "")).strip()
    if payload.get("responseStatus") != 200 or not translation:
        logger.warning("MyMemory returned no phrase translation for status %s.", payload.get("responseStatus"))
        return None
    return {
        "original": phrase,
        "translation": translation,
        "pronunciation": "",
    }


def translate_phrase_batch_mymemory(phrases: list[str], target_lang: str) -> list[dict]:
    if target_lang not in LANGUAGE_NAME_TO_CODE:
        raise ValueError(f"MyMemory does not support phrase translation for {target_lang}.")
    with ThreadPoolExecutor(max_workers=5) as executor:
        results = executor.map(
            lambda phrase: _translate_phrase_with_mymemory(phrase, target_lang),
            phrases,
        )
        return [result for result in results if result]


def _detected_image_language(extracted_text: str, reported_language: str, source_hint: str) -> str:
    if re.search(r"[\u3040-\u30ff]", extracted_text):
        return "Japanese"

    normalized = re.split(r"[\(\[]", reported_language.strip(), maxsplit=1)[0].strip().casefold()
    language = next((name for name in SUPPORTED_LANGUAGES if name.casefold() == normalized), None)
    if language:
        return language
    return source_hint if source_hint in SUPPORTED_LANGUAGES else "Unknown"


def scan_image(image: bytes, mime_type: str, source_lang: str, target_lang: str) -> dict:
    source_hint = (
        "No source language hint; identify the language from the image."
        if source_lang == "Auto-detect"
        else f"The user selected {source_lang} as a source-language hint; verify it against the image and do not assume it is correct."
    )
    prompt = (
        "Inspect the image itself and identify the language of the main real-world sign, menu, or document. "
        f"{source_hint} The detected language must describe the extracted content, not a watermark or interface. "
        "Extract only text that is legible in the main photographed subject. Ignore stock-photo watermarks, "
        "photo credits, browser or camera UI, and unrelated logos; include a brand only when it is part of the "
        "actual sign or document. Preserve the original script exactly. Do not guess missing or blurry text. "
        "If the main text is not legible, return empty extractedText, translatedText, and items. "
        f"Translate only the extracted text into {target_lang}. If bilingual, avoid duplicate translations. "
        f"Set detectedLanguage to the canonical language name from this list: {', '.join(SUPPORTED_LANGUAGES)}, "
        "or Unknown if it cannot be identified. Return JSON with extractedText, detectedLanguage, translatedText, "
        "and items (array of {original, translated, note})."
    )
    types = _genai_types()
    parts = [
        types.Part.from_bytes(data=image, mime_type=mime_type),
        types.Part.from_text(text=prompt),
    ]
    result = _json_text(_generate(parts).text)
    if not isinstance(result, dict):
        raise RuntimeError("Unable to extract and translate image text.")
    extracted = str(result.get("extractedText", "")).strip()
    items = result.get("items") if isinstance(result.get("items"), list) else []
    detected = _detected_image_language(
        extracted,
        str(result.get("detectedLanguage") or ""),
        source_lang,
    )
    if not extracted:
        return {
            "extractedText": "",
            "detectedLanguage": detected,
            "translatedText": "",
            "items": [],
        }

    translated = str(result.get("translatedText", "")).strip()
    if not translated and items:
        translated = "\n".join(str(item.get("translated", "")) for item in items if isinstance(item, dict))
    return {
        "extractedText": extracted,
        "detectedLanguage": detected,
        "translatedText": translated or extracted,
        "items": [
            {
                "original": str(item.get("original", "")),
                "translated": str(item.get("translated", "")),
                "note": str(item.get("note", "")),
            }
            for item in items if isinstance(item, dict)
        ],
    }


def transcribe_audio(audio: bytes, mime_type: str, language: str | None = None) -> str:
    types = _genai_types()
    prompt = "Transcribe these spoken words accurately in the original language script. Return only the transcription."
    if language:
        prompt += f" The speaker is likely speaking {language}."
    contents = [types.Part.from_bytes(data=audio, mime_type=mime_type), types.Part.from_text(text=prompt)]
    budget_ms = settings.gemini_request_timeout_ms
    client = _client()
    started_at = time.monotonic()
    try:
        response = client.models.generate_content(
            model="gemini-3.5-transcribe",
            contents=contents,
            config=types.GenerateContentConfig(response_mime_type="text/plain"),
        )
        logger.info(
            "Gemini transcription completed (duration_ms=%s).",
            round((time.monotonic() - started_at) * 1000),
        )
    except Exception as exc:
        remaining_ms = budget_ms - round((time.monotonic() - started_at) * 1000)
        if remaining_ms <= 0:
            raise RuntimeError("The audio transcription service took too long. Please try again.") from exc
        logger.warning(
            "Gemini transcription failed (error_type=%s, duration_ms=%s); trying translation-model fallback with %s ms remaining.",
            type(exc).__name__,
            round((time.monotonic() - started_at) * 1000),
            remaining_ms,
        )
        response = _generate(contents, response_mime_type="text/plain", timeout_budget_ms=remaining_ms)
    return (response.text or "").strip()


def _split_text(text: str, max_len: int = 175) -> list[str]:
    clean = re.sub(r"\s+", " ", text).strip()
    chunks = []
    while len(clean) > max_len:
        split_at = max((clean.rfind(sep, 0, max_len) for sep in (". ", "! ", "? ", ", ", " ")), default=-1)
        if split_at < max_len * 0.4:
            split_at = max_len
        chunks.append(clean[:split_at].strip())
        clean = clean[split_at:].strip()
    if clean:
        chunks.append(clean)
    return chunks


def synthesize_speech(text: str, language: str) -> tuple[str, str]:
    try:
        types = _genai_types()
        client = _client()
    except Exception as exc:
        logger.warning("Gemini speech client unavailable (%s); trying external TTS.", type(exc).__name__)
    else:
        for model in ("gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"):
            started_at = time.perf_counter()
            try:
                response = client.models.generate_content(
                    model=model,
                    contents=text,
                    config=types.GenerateContentConfig(response_modalities=["AUDIO"]),
                )
                for candidate in response.candidates or []:
                    for part in candidate.content.parts or []:
                        if part.inline_data and part.inline_data.data:
                            raw = part.inline_data.data
                            audio = raw if isinstance(raw, bytes) else base64.b64decode(raw)
                            logger.info(
                                "Gemini speech synthesis completed (model=%s, duration_ms=%s).",
                                model,
                                round((time.perf_counter() - started_at) * 1000),
                            )
                            return base64.b64encode(audio).decode("ascii"), part.inline_data.mime_type or "audio/wav"
                logger.warning(
                    "Gemini speech model %s returned no audio (duration_ms=%s).",
                    model,
                    round((time.perf_counter() - started_at) * 1000),
                )
            except Exception as exc:
                logger.warning(
                    "Gemini speech model %s failed (error_type=%s, duration_ms=%s).",
                    model,
                    type(exc).__name__,
                    round((time.perf_counter() - started_at) * 1000),
                )

    lang_codes = {
        "English": "en", "Telugu": "te", "Hindi": "hi", "Tamil": "ta", "Kannada": "kn",
        "Malayalam": "ml", "Bengali": "bn", "Marathi": "mr", "Gujarati": "gu", "Punjabi": "pa",
        "Urdu": "ur", "French": "fr", "Spanish": "es", "German": "de", "Japanese": "ja",
        "Korean": "ko", "Chinese": "zh-CN", "Arabic": "ar", "Portuguese": "pt",
    }
    data = b""
    chunks = _split_text(text)
    fallback_started_at = time.perf_counter()
    for chunk in chunks:
        query = urllib.parse.urlencode({"ie": "UTF-8", "client": "tw-ob", "tl": lang_codes.get(language, "en"), "q": chunk})
        request = urllib.request.Request(
            f"https://translate.google.com/translate_tts?{query}",
            headers={"User-Agent": "Mozilla/5.0"},
        )
        with urllib.request.urlopen(request, timeout=10) as response:
            data += response.read()
    if not data:
        raise RuntimeError("Speech synthesis did not return audio data.")
    logger.info(
        "External speech fallback completed (chunks=%s, duration_ms=%s).",
        len(chunks),
        round((time.perf_counter() - fallback_started_at) * 1000),
    )
    return base64.b64encode(data).decode("ascii"), "audio/mpeg"
