import hashlib
import json
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.constants import PHRASE_CATEGORIES, SUPPORTED_LANGUAGES
from app.db import get_db
from app.dependencies import get_current_user
from app.models import SavedTranslation, TranslationHistory, TravelPhrase, User
from app.schemas import SavedTranslationRequest
from app.serializers import serialize_history, serialize_saved
from app.services.ai import translate_phrase_batch

router = APIRouter(tags=["history and phrasebook"])

with Path(__file__).resolve().parents[1].joinpath("phrase_seed.json").open(encoding="utf-8") as seed_file:
    BASE_PHRASES = json.load(seed_file)

def _phrase_key(category: str, language: str, original: str) -> str:
    return hashlib.sha256(f"{category}\0English\0{language}\0{original}".encode("utf-8")).hexdigest()


def _saved_key(original: str, translated: str, target: str) -> str:
    return hashlib.sha256(f"{original}\0{translated}\0{target}".encode("utf-8")).hexdigest()


@router.get("/api/dashboard/summary")
def dashboard(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    history = db.scalars(
        select(TranslationHistory)
        .where(TranslationHistory.user_id == user.id)
        .order_by(TranslationHistory.created_at.desc())
        .limit(5)
    ).all()
    saved = db.scalars(
        select(SavedTranslation)
        .where(SavedTranslation.user_id == user.id)
        .order_by(SavedTranslation.created_at.desc())
        .limit(4)
    ).all()
    history_count = db.scalar(
        select(func.count()).select_from(TranslationHistory).where(TranslationHistory.user_id == user.id)
    )
    saved_count = db.scalar(
        select(func.count()).select_from(SavedTranslation).where(SavedTranslation.user_id == user.id)
    )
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
    db: Session = Depends(get_db),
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
        categories = PHRASE_CATEGORIES if category == "All" else (category,)
        missing_translations = []
        for phrase_category in categories:
            existing_originals = set(db.scalars(
                select(TravelPhrase.original_phrase).where(
                    TravelPhrase.category == phrase_category,
                    TravelPhrase.source_lang == "English",
                    TravelPhrase.target_lang == targetLang,
                )
            ).all())
            category_phrases = [phrase for phrase in BASE_PHRASES if phrase["category"] == phrase_category]
            for phrase in category_phrases:
                if phrase["original"] in existing_originals:
                    continue
                known = phrase["translations"].get(targetLang)
                if known:
                    db.add(TravelPhrase(
                        category=phrase_category,
                        source_lang="English",
                        target_lang=targetLang,
                        original_phrase=phrase["original"],
                        translation=known["text"],
                        pronunciation=known.get("pronunciation", ""),
                        phrase_key=_phrase_key(phrase_category, targetLang, phrase["original"]),
                    ))
                else:
                    missing_translations.append((phrase_category, phrase))
        db.commit()
        if missing_translations:
            try:
                batch = translate_phrase_batch(
                    [phrase["original"] for _, phrase in missing_translations],
                    targetLang,
                )
            except Exception as exc:
                raise HTTPException(
                    status_code=502,
                    detail=str(exc) or "Unable to load phrases for this language.",
                )
            by_original = {
                str(item.get("original", "")): item
                for item in batch if isinstance(item, dict)
            }
            for phrase_category, phrase in missing_translations:
                translated = by_original.get(phrase["original"])
                if translated and translated.get("translation"):
                    db.add(TravelPhrase(
                        category=phrase_category,
                        source_lang="English",
                        target_lang=targetLang,
                        original_phrase=phrase["original"],
                        translation=str(translated["translation"]),
                        pronunciation=str(translated.get("pronunciation", "")),
                        phrase_key=_phrase_key(phrase_category, targetLang, phrase["original"]),
                    ))
            db.commit()
        statement = select(TravelPhrase).where(TravelPhrase.target_lang == targetLang)
        if category != "All":
            statement = statement.where(TravelPhrase.category == category)
        rows = [
            {
                "id": row.id,
                "category": row.category,
                "sourceLang": row.source_lang,
                "targetLang": row.target_lang,
                "originalPhrase": row.original_phrase,
                "translation": row.translation,
                "pronunciation": row.pronunciation,
            }
            for row in db.scalars(statement.order_by(TravelPhrase.id.asc())).all()
        ]
    query = q.strip().casefold()
    if query:
        rows = [
            row for row in rows
            if any(query in str(row[field]).casefold() for field in ("originalPhrase", "translation", "category", "pronunciation"))
        ]
    return {"phrases": rows}


@router.get("/api/saved")
def list_saved(q: str = "", user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    statement = select(SavedTranslation).where(SavedTranslation.user_id == user.id)
    if q.strip():
        term = f"%{q.strip()}%"
        statement = statement.where(or_(
            SavedTranslation.original_text.ilike(term),
            SavedTranslation.translated_text.ilike(term),
            SavedTranslation.source_lang.ilike(term),
            SavedTranslation.target_lang.ilike(term),
            SavedTranslation.category.ilike(term),
        ))
    rows = db.scalars(statement.order_by(SavedTranslation.created_at.desc())).all()
    return {"items": [serialize_saved(row) for row in rows]}


@router.post("/api/saved", status_code=201)
def save_translation(
    payload: SavedTranslationRequest,
    response: Response,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    values = payload.model_dump()
    for key in ("originalText", "translatedText", "sourceLang", "targetLang"):
        values[key] = values[key].strip()
    if not all(values[key] for key in ("originalText", "translatedText", "sourceLang", "targetLang")):
        raise HTTPException(status_code=400, detail="Complete translation details are required to save.")
    existing = db.scalar(select(SavedTranslation).where(
        SavedTranslation.user_id == user.id,
        SavedTranslation.original_text == values["originalText"],
        SavedTranslation.translated_text == values["translatedText"],
        SavedTranslation.target_lang == values["targetLang"],
    ))
    if existing:
        response.status_code = 200
        return {"id": existing.id, "alreadySaved": True, "message": "Already in your saved translations."}
    item = SavedTranslation(
        user_id=user.id,
        original_text=values["originalText"],
        translated_text=values["translatedText"],
        source_lang=values["sourceLang"],
        target_lang=values["targetLang"],
        transliteration=values["transliteration"].strip(),
        category=(values["category"].strip() or "General")[:60],
        dedupe_key=_saved_key(values["originalText"], values["translatedText"], values["targetLang"]),
    )
    db.add(item)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.scalar(select(SavedTranslation).where(
            SavedTranslation.user_id == user.id,
            SavedTranslation.original_text == values["originalText"],
            SavedTranslation.translated_text == values["translatedText"],
            SavedTranslation.target_lang == values["targetLang"],
        ))
        if existing:
            response.status_code = 200
            return {"id": existing.id, "alreadySaved": True, "message": "Already in your saved translations."}
        raise
    db.refresh(item)
    return serialize_saved(item)


@router.delete("/api/saved/{item_id}")
def delete_saved(item_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = db.scalar(select(SavedTranslation).where(
        SavedTranslation.id == item_id,
        SavedTranslation.user_id == user.id,
    ))
    if not item:
        raise HTTPException(status_code=404, detail="Saved item not found.")
    db.delete(item)
    db.commit()
    return {"success": True}


@router.get("/api/history")
def list_history(q: str = "", user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    statement = select(TranslationHistory).where(TranslationHistory.user_id == user.id)
    if q.strip():
        term = f"%{q.strip()}%"
        statement = statement.where(or_(
            TranslationHistory.original_text.ilike(term),
            TranslationHistory.translated_text.ilike(term),
            TranslationHistory.source_lang.ilike(term),
            TranslationHistory.target_lang.ilike(term),
        ))
    rows = db.scalars(statement.order_by(TranslationHistory.created_at.desc())).all()
    return {"items": [serialize_history(row) for row in rows]}


@router.delete("/api/history")
def clear_history(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.query(TranslationHistory).filter(TranslationHistory.user_id == user.id).delete()
    db.commit()
    return {"success": True}


@router.delete("/api/history/{item_id}")
def delete_history(item_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = db.scalar(select(TranslationHistory).where(
        TranslationHistory.id == item_id,
        TranslationHistory.user_id == user.id,
    ))
    if not item:
        raise HTTPException(status_code=404, detail="History item not found.")
    db.delete(item)
    db.commit()
    return {"success": True}
