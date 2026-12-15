from fastapi import APIRouter, Depends, HTTPException
from datetime import datetime, timezone
from pymongo.database import Database

from app.constants import LANGUAGE_CODE_TO_NAME, LANGUAGE_NAME_TO_CODE, SUPPORTED_LANGUAGES
from app.db import get_db
from app.dependencies import get_current_user
from app.models import User
from app.schemas import PasswordRequest, PreferencesUpdate, ProfileUpdate, validate_password
from app.security import hash_password, verify_password
from app.serializers import serialize_user

router = APIRouter(tags=["profile"])


@router.get("/api/profile")
def get_profile(user: User = Depends(get_current_user)):
    return {"user": serialize_user(user)}


def _apply_user_settings(user: User, values: dict) -> None:
    preferences = user.setdefault("preferences", {
        "preferred_source_language": user.get("preferred_source_lang", "English"),
        "preferred_target_language": user.get("preferred_target_lang", "English"),
        "voice_rate": user.get("voice_rate", 1.0),
        "voice_auto_play": user.get("voice_auto_play", True),
    })
    if "fullName" in values and values["fullName"] is not None:
        full_name = values["fullName"].strip()
        if not 2 <= len(full_name) <= 80:
            raise HTTPException(status_code=400, detail="Full name must be between 2 and 80 characters.")
        user["full_name"] = full_name
    source_language = values.get("preferredSourceLang")
    if source_language is not None:
        if source_language not in SUPPORTED_LANGUAGES:
            raise HTTPException(status_code=400, detail="Please select a valid supported source language.")
        user["preferred_source_lang"] = source_language
        preferences["preferred_source_language"] = source_language

    target_language = values.get("preferredTargetLang")
    if target_language is not None:
        if target_language not in SUPPORTED_LANGUAGES:
            raise HTTPException(status_code=400, detail="Please select a valid supported target language.")
        user["preferred_target_lang"] = target_language
        preferences["preferred_target_language"] = target_language
        user["preferred_language"] = LANGUAGE_NAME_TO_CODE[target_language]

    preferred_language = values.get("preferredLanguage")
    if preferred_language is not None:
        target_language = LANGUAGE_CODE_TO_NAME.get(preferred_language)
        if target_language is None:
            raise HTTPException(status_code=400, detail="Please select a valid preferred language.")
        user["preferred_language"] = preferred_language
        user["preferred_target_lang"] = target_language
        preferences["preferred_target_language"] = target_language
    if values.get("voiceRate") is not None:
        user["voice_rate"] = min(1.5, max(0.6, values["voiceRate"]))
        preferences["voice_rate"] = user["voice_rate"]
    if values.get("voiceAutoPlay") is not None:
        user["voice_auto_play"] = values["voiceAutoPlay"]
        preferences["voice_auto_play"] = user["voice_auto_play"]
    now = datetime.now(timezone.utc)
    user["updated_at"] = now
    preferences["updated_at"] = now


def _save_user(db: Database, user: User) -> None:
    fields = (
        "full_name", "preferred_language", "preferred_source_lang", "preferred_target_lang",
        "voice_rate", "voice_auto_play", "updated_at", "preferences",
    )
    db.users.update_one({"id": user["id"]}, {"$set": {key: user[key] for key in fields}})


@router.patch("/api/profile")
@router.put("/api/profile")
def update_profile(payload: ProfileUpdate, user: User = Depends(get_current_user), db: Database = Depends(get_db)):
    _apply_user_settings(user, payload.model_dump(exclude_unset=True))
    _save_user(db, user)
    return {"user": serialize_user(user)}


@router.get("/api/preferences")
def get_preferences(user: User = Depends(get_current_user)):
    preferences = user.get("preferences", {})
    return {
        "preferredLanguage": user.get("preferred_language"),
        "preferredSourceLang": preferences.get("preferred_source_language", user.get("preferred_source_lang", "English")),
        "preferredTargetLang": preferences.get("preferred_target_language", user.get("preferred_target_lang", "English")),
        "voiceRate": preferences.get("voice_rate", user.get("voice_rate", 1.0)),
        "voiceAutoPlay": preferences.get("voice_auto_play", user.get("voice_auto_play", True)),
    }


@router.put("/api/preferences")
def update_preferences(
    payload: PreferencesUpdate,
    user: User = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    _apply_user_settings(user, payload.model_dump(exclude_unset=True))
    _save_user(db, user)
    preferences = user["preferences"]
    return {
        "preferredLanguage": user.get("preferred_language"),
        "preferredSourceLang": preferences.get("preferred_source_language", user.get("preferred_source_lang", "English")),
        "preferredTargetLang": preferences.get("preferred_target_language", user.get("preferred_target_lang", "English")),
        "voiceRate": preferences.get("voice_rate", user.get("voice_rate", 1.0)),
        "voiceAutoPlay": preferences.get("voice_auto_play", user.get("voice_auto_play", True)),
    }


@router.post("/api/profile/password")
def change_password(
    payload: PasswordRequest,
    user: User = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    if not verify_password(payload.currentPassword, user["password_hash"]):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    try:
        validate_password(payload.newPassword)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="New password must be at least 8 characters and include letters and numbers.")
    if payload.newPassword != payload.confirmPassword:
        raise HTTPException(status_code=400, detail="New passwords do not match.")
    db.users.update_one(
        {"id": user["id"]}, {"$set": {"password_hash": hash_password(payload.newPassword)}}
    )
    return {"message": "Password updated successfully."}
