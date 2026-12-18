import json
import re
from pathlib import Path


with Path(__file__).resolve().parents[1].joinpath("phrase_seed.json").open(encoding="utf-8") as seed_file:
    BASE_PHRASES = json.load(seed_file)


def _normalize_phrase(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip().casefold().rstrip(" .!?")


_PHRASES_BY_TEXT = {
    _normalize_phrase(phrase["original"]): phrase
    for phrase in BASE_PHRASES
}


def find_seeded_translation(text: str, source_lang: str, target_lang: str) -> dict | None:
    if source_lang not in {"English", "Auto-detect"}:
        return None

    phrase = _PHRASES_BY_TEXT.get(_normalize_phrase(text))
    translation = phrase.get("translations", {}).get(target_lang) if phrase else None
    if not translation or not translation.get("text"):
        return None

    return {
        "translatedText": translation["text"],
        "detectedLanguage": "English",
        "transliteration": translation.get("pronunciation", ""),
        "culturalTip": "",
    }
