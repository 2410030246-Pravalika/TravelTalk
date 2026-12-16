import hashlib
import json
import logging
import re
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Response
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from app.constants import PHRASE_CATEGORIES, SUPPORTED_LANGUAGES
from app.db import get_db, next_id
from app.dependencies import get_current_user
from app.models import User
from app.schemas import SavedTranslationRequest
from app.serializers import serialize_history, serialize_saved
from app.services.ai import translate_phrase_batch, translate_phrase_batch_mymemory

router = APIRouter(tags=["history and phrasebook"])
logger = logging.getLogger(__name__)

with Path(__file__).resolve().parents[1].joinpath("phrase_seed.json").open(encoding="utf-8") as seed_file:
    BASE_PHRASES = json.load(seed_file)


def _phrase_key(category: str, language: str, original: str) -> str:
    return hashlib.sha256(f"{category}\0English\0{language}\0{original}".encode("utf-8")).hexdigest()


def _translate_missing_phrases(
    db: Database,
    target_lang: str,
    missing_translations: list[tuple[str, dict]],
) -> list[dict]:
    if not missing_translations:
        return []

    translations = []
    try:
        translations = translate_phrase_batch_mymemory(
            [phrase["original"] for _, phrase in missing_translations],
            target_lang,
        )
    except Exception as exc:
        logger.warning("MyMemory phrase translation failed (%s).", type(exc).__name__)

    translated_originals = {
        str(item.get("original", ""))
        for item in translations if isinstance(item, dict) and item.get("translation")
    }
    remaining = [
        item for item in missing_translations
        if item[1]["original"] not in translated_originals
    ]
    if remaining:
        try:
            translations.extend(
                translate_phrase_batch([phrase["original"] for _, phrase in remaining], target_lang)
            )
        except Exception as exc:
            logger.warning("Gemini phrase translation failed (%s).", type(exc).__name__)

    by_original = {
        str(item.get("original", "")): item
        for item in translations if isinstance(item, dict)
    }
    response_rows = []
    for phrase_category, phrase in missing_translations:
        translated = by_original.get(phrase["original"])
        if not translated or not translated.get("translation"):
            continue
        row = {
            "category": phrase_category,
            "sourceLang": "English",
            "targetLang": target_lang,
            "originalPhrase": phrase["original"],
            "translation": str(translated["translation"]),
            "pronunciation": str(translated.get("pronunciation", "")),
        }
        response_rows.append(row)
        row["id"] = 1_000_000 + next(
            index for index, item in enumerate(BASE_PHRASES)
            if item["original"] == phrase["original"]
        )
        try:
            identifier = next_id(db, "travel_phrases")
            db.travel_phrases.insert_one({
                "id": identifier,
                "source_lang": "English",
                "target_lang": target_lang,
                "category": phrase_category,
                "original_phrase": phrase["original"],
                "translation": str(translated["translation"]),
                "pronunciation": str(translated.get("pronunciation", "")),
                "phrase_key": _phrase_key(phrase_category, target_lang, phrase["original"]),
            })
        except DuplicateKeyError:
            pass
        except Exception as exc:
            logger.warning("Phrase translation could not be cached (%s).", type(exc).__name__)
        else:
            row["id"] = identifier
    return response_rows


def _saved_key(original: str, translated: str, target: str) -> str:
    return hashlib.sha256(f"{original}\0{translated}\0{target}".encode("utf-8")).hexdigest()


@router.get("/api/dashboard/summary")
def dashboard(user: User = Depends(get_current_user), db: Database = Depends(get_db)):
    history = list(db.translation_history.find({"user_id": user["id"]}).sort("created_at", -1).limit(5))
    saved = list(db.saved_translations.find({"user_id": user["id"]}).sort("created_at", -1).limit(4))
    history_count = db.translation_history.count_documents({"user_id": user["id"]})
    saved_count = db.saved_translations.count_documents({"user_id": user["id"]})
    return {
        "recentTranslations": [serialize_history(row) for row in history],
        "savedPreview": [serialize_saved(row) for row in saved],
        "historyCount": history_count or 0,
        "savedCount": saved_count or 0,
    }


@router.get("/api/phrases/categories")
def phrase_categories():
    return {"categories": ["All", *PHRASE_CATEGORIES]}


@router.get("/api/phrases")
def list_phrases(
    category: str = "All",
    targetLang: str = "English",
    q: str = "",
    db: Database = Depends(get_db),
):
    if targetLang not in SUPPORTED_LANGUAGES:
        raise HTTPException(status_code=400, detail="Invalid target language.")
    if category != "All" and category not in PHRASE_CATEGORIES:
        raise HTTPException(status_code=400, detail="Invalid phrasebook category.")

    if targetLang == "English":
        rows = [
            {
                "id": index + 1,
                "category": entry["category"],
                "sourceLang": "English",
                "targetLang": "English",
                "originalPhrase": entry["original"],
                "translation": entry["original"],
                "pronunciation": "",
            }
            for index, entry in enumerate(BASE_PHRASES)
            if category == "All" or entry["category"] == category
        ]
    else:
        missing_translations = []
        requested_categories = PHRASE_CATEGORIES if category == "All" else (category,)
        for phrase_category in requested_categories:
            existing_originals = {
                row["original_phrase"] for row in db.travel_phrases.find(
                    {"category": phrase_category, "source_lang": "English", "target_lang": targetLang},
                    {"original_phrase": 1},
                )
            }
            category_phrases = [phrase for phrase in BASE_PHRASES if phrase["category"] == phrase_category]
            for phrase in category_phrases:
                if phrase["original"] in existing_originals:
                    continue
                known = phrase["translations"].get(targetLang)
                if known:
                    try:
                        db.travel_phrases.insert_one({
                            "id": next_id(db, "travel_phrases"),
                            "category": phrase_category,
                            "source_lang": "English",
                            "target_lang": targetLang,
                            "original_phrase": phrase["original"],
                            "translation": known["text"],
                            "pronunciation": known.get("pronunciation", ""),
                            "phrase_key": _phrase_key(phrase_category, targetLang, phrase["original"]),
                        })
                    except DuplicateKeyError:
                        pass
                else:
                    missing_translations.append((phrase_category, phrase))
        translated_rows = _translate_missing_phrases(db, targetLang, missing_translations)
        phrase_filter = {"target_lang": targetLang}
        if category != "All":
            phrase_filter["category"] = category
        rows = [
            {
                "id": row["id"],
                "category": row["category"],
                "sourceLang": row["source_lang"],
                "targetLang": row["target_lang"],
                "originalPhrase": row["original_phrase"],
                "translation": row["translation"],
                "pronunciation": row.get("pronunciation", ""),
            }
            for row in db.travel_phrases.find(phrase_filter).sort("id", 1)
        ]
        cached_originals = {row["originalPhrase"] for row in rows}
        rows.extend(
            {
                "id": translated["id"],
                **{key: value for key, value in translated.items() if key != "id"},
            }
            for translated in translated_rows
            if translated["originalPhrase"] not in cached_originals
        )
    query = q.strip().casefold()
    if query:
        rows = [
            row for row in rows
            if any(query in str(row[field]).casefold() for field in ("originalPhrase", "translation", "category", "pronunciation"))
        ]
    response = {"phrases": rows}
    if targetLang != "English" and missing_translations:
        requested_count = sum(
            1 for phrase in BASE_PHRASES
            if category == "All" or phrase["category"] == category
        )
        if len(rows) < requested_count:
            available_count = len(rows)
            if available_count:
                response["warning"] = (
                    f"Showing {available_count} of {requested_count} {targetLang} phrases. "
                    "Some translations are temporarily unavailable."
                )
            else:
                response["warning"] = (
                    f"Translations for {targetLang} are temporarily unavailable. "
                    "Please try again shortly."
                )
    return response


@router.get("/api/saved")
def list_saved(q: str = "", user: User = Depends(get_current_user), db: Database = Depends(get_db)):
    query = {"user_id": user["id"]}
    if q.strip():
        term = re.escape(q.strip())
        query["$or"] = [
            {field: {"$regex": term, "$options": "i"}}
            for field in ("original_text", "translated_text", "source_lang", "target_lang", "category")
        ]
    rows = list(db.saved_translations.find(query).sort("created_at", -1))
    return {"items": [serialize_saved(row) for row in rows]}


@router.post("/api/saved", status_code=201)
def save_translation(
    payload: SavedTranslationRequest,
    response: Response,
    user: User = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    values = payload.model_dump()
    for key in ("originalText", "translatedText", "sourceLang", "targetLang"):
        values[key] = values[key].strip()
    if not all(values[key] for key in ("originalText", "translatedText", "sourceLang", "targetLang")):
        raise HTTPException(status_code=400, detail="Complete translation details are required to save.")
    match = {
        "user_id": user["id"],
        "original_text": values["originalText"],
        "translated_text": values["translatedText"],
        "target_lang": values["targetLang"],
    }
    existing = db.saved_translations.find_one(match)
    if existing:
        response.status_code = 200
        return {"id": existing["id"], "alreadySaved": True, "message": "Already in your saved translations."}
    item = {
        "user_id": user["id"],
        "original_text": values["originalText"],
        "translated_text": values["translatedText"],
        "source_lang": values["sourceLang"],
        "target_lang": values["targetLang"],
        "transliteration": values["transliteration"].strip(),
        "category": (values["category"].strip() or "General")[:60],
        "dedupe_key": _saved_key(values["originalText"], values["translatedText"], values["targetLang"]),
        "created_at": datetime.now(timezone.utc),
    }
    try:
        item["id"] = next_id(db, "saved_translations")
        db.saved_translations.insert_one(item)
    except DuplicateKeyError:
        existing = db.saved_translations.find_one(match)
        if existing:
            response.status_code = 200
            return {"id": existing["id"], "alreadySaved": True, "message": "Already in your saved translations."}
        raise
    return serialize_saved(item)


@router.delete("/api/saved/{item_id}")
def delete_saved(item_id: int, user: User = Depends(get_current_user), db: Database = Depends(get_db)):
    result = db.saved_translations.delete_one({"id": item_id, "user_id": user["id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Saved item not found.")
    return {"success": True}


@router.get("/api/history")
def list_history(q: str = "", user: User = Depends(get_current_user), db: Database = Depends(get_db)):
    query = {"user_id": user["id"]}
    if q.strip():
        term = re.escape(q.strip())
        query["$or"] = [
            {field: {"$regex": term, "$options": "i"}}
            for field in ("original_text", "translated_text", "source_lang", "target_lang")
        ]
    rows = list(db.translation_history.find(query).sort("created_at", -1))
    return {"items": [serialize_history(row) for row in rows]}


@router.delete("/api/history")
def clear_history(user: User = Depends(get_current_user), db: Database = Depends(get_db)):
    db.translation_history.delete_many({"user_id": user["id"]})
    return {"success": True}


@router.delete("/api/history/{item_id}")
def delete_history(item_id: int, user: User = Depends(get_current_user), db: Database = Depends(get_db)):
    result = db.translation_history.delete_one({"id": item_id, "user_id": user["id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="History item not found.")
    return {"success": True}
