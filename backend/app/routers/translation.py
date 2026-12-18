import hashlib
import logging
import re
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pymongo.database import Database
from starlette.concurrency import run_in_threadpool

from app.constants import SUPPORTED_LANGUAGES
from app.db import get_db, next_id
from app.dependencies import get_current_user
from app.models import User
from app.schemas import TTSRequest, TranslationRequest
from app.serializers import iso
from app.services.ai import (
    scan_image,
    synthesize_speech,
    transcribe_audio,
    translate_known_text,
    translate_text,
    translate_text_with_mymemory,
)

router = APIRouter(tags=["translation and voice"])
logger = logging.getLogger(__name__)
MAX_AUDIO_BYTES = 10 * 1024 * 1024
MAX_IMAGE_BYTES = 15 * 1024 * 1024
ALLOWED_AUDIO = {"audio/webm", "audio/wav", "audio/mp3", "audio/mpeg", "audio/ogg", "audio/mp4", "audio/x-m4a"}
ALLOWED_IMAGES = {"image/jpeg", "image/jpg", "image/png", "image/webp", "image/heic", "image/heif", "image/avif", "image/bmp", "image/gif"}


def _image_mime(data: bytes, content_type: str, filename: str) -> str | None:
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"
    if data.startswith(b"BM"):
        return "image/bmp"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    mime = content_type.split(";", 1)[0].strip().lower()
    if len(data) >= 12 and data[4:8] == b"ftyp":
        brand = data[8:12].decode("ascii", "ignore").lower()
        if brand in {"avif", "avis"}:
            return "image/avif"
        if brand.startswith(("hei", "hev")) or brand == "mif1":
            return "image/heif" if mime == "image/heif" else "image/heic"
    if mime in {"image/heic", "image/heif", "image/avif"}:
        return mime
    if mime in {"application/octet-stream", ""} and re.search(r"\.(jpe?g|png|webp|heic|heif|avif|bmp|gif)$", filename, re.I):
        return None
    return None


def _history(
    db: Database,
    user_id: int,
    original: str,
    translated: str,
    source: str,
    target: str,
    mode: str,
    transliteration: str = "",
) -> dict:
    row = {
        "id": next_id(db, "translation_history"),
        "user_id": user_id,
        "original_text": original,
        "translated_text": translated,
        "source_lang": source,
        "target_lang": target,
        "transliteration": transliteration,
        "mode": mode,
        "created_at": datetime.now(timezone.utc),
    }
    db.translation_history.insert_one(row)
    return row


@router.post("/api/translate")
def translate(
    payload: TranslationRequest,
    user: User = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    text = payload.text.strip()
    source_lang = payload.sourceLang.strip()
    target_lang = payload.targetLang.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Please enter text to translate.")
    if len(text) > 3000:
        raise HTTPException(status_code=400, detail="Input text cannot exceed 3,000 characters.")
    if target_lang not in SUPPORTED_LANGUAGES:
        raise HTTPException(status_code=400, detail="Please select a valid target language.")
    if source_lang != "Auto-detect" and source_lang not in SUPPORTED_LANGUAGES:
        raise HTTPException(status_code=400, detail="Please select a valid source language.")
    context = "Spoken traveler conversation" if payload.mode == "voice" else "Travel communication"
    fast_mode = payload.mode in {"quick", "voice"}
    try:
        if fast_mode:
            result = translate_known_text(text, source_lang, target_lang)
            if not result:
                try:
                    result = translate_text_with_mymemory(text, source_lang, target_lang)
                except Exception as exc:
                    logger.warning("Quick translation provider failed (%s).", type(exc).__name__)
                    result = None
            if not result:
                result = translate_text(
                    text,
                    source_lang,
                    target_lang,
                    context,
                    timeout_budget_ms=10_000,
                    quick_mode=True,
                )
        else:
            result = translate_text(text, source_lang, target_lang, context)
    except Exception as exc:
        if fast_mode:
            label = "Voice" if payload.mode == "voice" else "Quick"
            try:
                result = translate_text(
                    text,
                    source_lang,
                    target_lang,
                    context,
                    timeout_budget_ms=10_000,
                    quick_mode=True,
                    fallback_only=True,
                )
                logger.warning("%s translation used the fallback Gemini model after %s.", label, type(exc).__name__)
            except Exception as fallback_exc:
                logger.warning(
                    "%s translation failed after provider fallbacks (%s).",
                    label,
                    type(fallback_exc).__name__,
                )
                raise HTTPException(
                    status_code=503,
                    detail="The translation service is temporarily unavailable. Please try again shortly.",
                ) from fallback_exc
        else:
            logger.warning("Translation request failed (%s).", type(exc).__name__)
            raise HTTPException(
                status_code=503,
                detail="The translation service is temporarily unavailable. Please try again shortly.",
            ) from exc

    detected = str(result.get("detectedLanguage") or "").strip()
    resolved_source = detected if source_lang == "Auto-detect" or (
        detected and ("," in detected or "&" in detected or source_lang.casefold() not in detected.casefold())
    ) else source_lang
    history_id = None
    created_at = datetime.now(timezone.utc)
    if payload.saveToHistory:
        row = _history(
            db, user["id"], text, result["translatedText"], resolved_source, target_lang,
            "voice" if payload.mode == "voice" else "text", str(result.get("transliteration") or ""),
        )
        history_id = row["id"]
        created_at = row["created_at"]
    return {
        "id": history_id,
        "originalText": text,
        "translatedText": result["translatedText"],
        "sourceLang": resolved_source,
        "targetLang": target_lang,
        "detectedLanguage": result.get("detectedLanguage", resolved_source),
        "transliteration": result.get("transliteration", ""),
        "culturalTip": result.get("culturalTip", ""),
        "createdAt": iso(created_at),
    }


@router.post("/api/voice/transcribe")
async def voice_transcribe(
    audio: UploadFile = File(...),
    language: str | None = Form(default=None),
    user: User = Depends(get_current_user),
):
    if (audio.content_type or "").split(";", 1)[0].lower() not in ALLOWED_AUDIO:
        raise HTTPException(status_code=400, detail="Unsupported audio format.")
    contents = await audio.read(MAX_AUDIO_BYTES + 1)
    if not contents:
        raise HTTPException(status_code=400, detail="No audio recording was received.")
    if len(contents) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=400, detail="Audio file cannot exceed 10 MB.")
    try:
        transcript = await run_in_threadpool(
            transcribe_audio,
            contents,
            (audio.content_type or "audio/webm").split(";", 1)[0].lower(),
            language if language in SUPPORTED_LANGUAGES else None,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc) or "Could not transcribe audio. Please try again.")
    if not transcript:
        raise HTTPException(
            status_code=422,
            detail="No clear speech was detected in the recording. Please try speaking closer to the microphone.",
        )
    return {"transcript": transcript}


@router.post("/api/tts")
def tts(payload: TTSRequest, user: User = Depends(get_current_user), db: Database = Depends(get_db)):
    text = payload.text.strip()
    language = payload.language.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Text is required for audio playback.")
    if len(text) > 1000:
        raise HTTPException(status_code=400, detail="Audio playback is limited to 1,000 characters at a time.")
    key = hashlib.sha256(f"{language.casefold()}::{text}".encode()).hexdigest()
    cached = db.tts_cache.find_one({"cache_key": key})
    if cached:
        return {"audioBase64": cached["audio_base64"], "mimeType": cached.get("mime_type") or "audio/wav"}
    try:
        audio_base64, mime_type = synthesize_speech(text, language)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc) or "Speech synthesis unavailable.")
    db.tts_cache.update_one(
        {"cache_key": key},
        {"$setOnInsert": {
            "cache_key": key,
            "audio_base64": audio_base64,
            "mime_type": mime_type,
            "created_at": datetime.now(timezone.utc),
        }},
        upsert=True,
    )
    return {"audioBase64": audio_base64, "mimeType": mime_type}


@router.post("/api/scan/ocr-translate")
async def scan_ocr_translate(
    image: UploadFile = File(...),
    sourceLang: str = Form(default="Auto-detect"),
    targetLang: str = Form(default="English"),
    user: User = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    contents = await image.read(MAX_IMAGE_BYTES + 1)
    if not contents:
        raise HTTPException(status_code=400, detail="Please select or capture an image to scan.")
    if len(contents) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=400, detail="Image cannot exceed 15 MB.")
    mime = _image_mime(contents, image.content_type or "", image.filename or "")
    if not mime:
        raise HTTPException(status_code=400, detail="The uploaded file does not appear to be a valid image.")
    source = sourceLang.strip()
    target = targetLang.strip()
    if target not in SUPPORTED_LANGUAGES:
        raise HTTPException(status_code=400, detail="Please select a valid target language.")
    if source != "Auto-detect" and source not in SUPPORTED_LANGUAGES:
        raise HTTPException(status_code=400, detail="Please select a valid source language.")
    try:
        result = await run_in_threadpool(scan_image, contents, mime, source, target)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc) or "Unable to extract and translate image text.")
    if not result["extractedText"]:
        raise HTTPException(
            status_code=422,
            detail="No readable text was found in the main subject. Try a closer, sharper photo without overlays or watermarks.",
        )
    resolved_source = result["detectedLanguage"]
    history_id = None
    if result["extractedText"] and result["translatedText"]:
        row = _history(db, user["id"], result["extractedText"], result["translatedText"], resolved_source, target, "scan")
        history_id = row["id"]
    return {**result, "sourceLang": resolved_source, "targetLang": target, "historyId": history_id}
