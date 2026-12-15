from datetime import datetime, timezone

def iso(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat().replace("+00:00", "Z")


def serialize_user(user: dict) -> dict:
    return {
        "id": user["id"],
        "fullName": user["full_name"],
        "email": user["email"],
        "preferredLanguage": user.get("preferred_language"),
        "preferredSourceLang": user.get("preferred_source_lang", "English"),
        "preferredTargetLang": user.get("preferred_target_lang", "English"),
        "voiceRate": user.get("voice_rate", 1.0),
        "voiceAutoPlay": user.get("voice_auto_play", True),
        "createdAt": iso(user["created_at"]),
        "updatedAt": iso(user.get("updated_at", user["created_at"])),
    }


def serialize_history(row: dict) -> dict:
    return {
        "id": row["id"],
        "originalText": row["original_text"],
        "translatedText": row["translated_text"],
        "sourceLang": row["source_lang"],
        "targetLang": row["target_lang"],
        "transliteration": row.get("transliteration", ""),
        "mode": row.get("mode", "text"),
        "createdAt": iso(row["created_at"]),
    }


def serialize_saved(row: dict) -> dict:
    return {
        "id": row["id"],
        "originalText": row["original_text"],
        "translatedText": row["translated_text"],
        "sourceLang": row["source_lang"],
        "targetLang": row["target_lang"],
        "transliteration": row.get("transliteration", ""),
        "category": row.get("category", "General"),
        "createdAt": iso(row["created_at"]),
    }
