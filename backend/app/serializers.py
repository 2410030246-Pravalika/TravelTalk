from datetime import datetime, timezone

from app.models import SavedTranslation, TranslationHistory, User


def iso(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat().replace("+00:00", "Z")


def serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "fullName": user.full_name,
        "email": user.email,
        "preferredLanguage": user.preferred_language,
        "preferredSourceLang": user.preferred_source_lang,
        "preferredTargetLang": user.preferred_target_lang,
        "voiceRate": user.voice_rate,
        "voiceAutoPlay": user.voice_auto_play,
        "createdAt": iso(user.created_at),
        "updatedAt": iso(user.updated_at),
    }


def serialize_history(row: TranslationHistory) -> dict:
    return {
        "id": row.id,
        "originalText": row.original_text,
        "translatedText": row.translated_text,
        "sourceLang": row.source_lang,
        "targetLang": row.target_lang,
        "transliteration": row.transliteration,
        "mode": row.mode,
        "createdAt": iso(row.created_at),
    }


def serialize_saved(row: SavedTranslation) -> dict:
    return {
        "id": row.id,
        "originalText": row.original_text,
        "translatedText": row.translated_text,
        "sourceLang": row.source_lang,
        "targetLang": row.target_lang,
        "transliteration": row.transliteration,
        "category": row.category,
        "createdAt": iso(row.created_at),
    }
