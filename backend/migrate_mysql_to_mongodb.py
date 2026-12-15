import argparse
from collections import defaultdict
from urllib.parse import parse_qs, unquote, urlparse

import pymysql
from pymongo.database import Database
from pymysql.cursors import DictCursor

from app.config import settings
from app.db import ensure_indexes, get_database, get_mongo_client


TABLES = (
    "users",
    "user_preferences",
    "sessions",
    "password_resets",
    "password_reset_rate_limits",
    "translation_history",
    "saved_translations",
    "travel_phrases",
    "tts_cache",
)
COLLECTIONS = (
    "users",
    "sessions",
    "password_resets",
    "password_reset_rate_limits",
    "translation_history",
    "saved_translations",
    "travel_phrases",
    "tts_cache",
    "counters",
)
ID_COLLECTIONS = (
    "users",
    "sessions",
    "password_resets",
    "password_reset_rate_limits",
    "translation_history",
    "saved_translations",
    "travel_phrases",
)


def _mysql_connection_options(url: str) -> dict:
    normalized = url.replace("mysql+pymysql://", "mysql://", 1)
    parsed = urlparse(normalized)
    query = parse_qs(parsed.query)
    return {
        "host": parsed.hostname or "localhost",
        "port": parsed.port or 3306,
        "user": unquote(parsed.username or ""),
        "password": unquote(parsed.password or ""),
        "database": unquote(parsed.path.lstrip("/")),
        "charset": query.get("charset", ["utf8mb4"])[0],
        "cursorclass": DictCursor,
    }


def _read_source_rows(source_url: str) -> dict[str, list[dict]]:
    rows = {}
    with pymysql.connect(**_mysql_connection_options(source_url)) as connection:
        with connection.cursor() as cursor:
            for table in TABLES:
                cursor.execute(f"SELECT * FROM `{table}`")
                rows[table] = list(cursor.fetchall())
    return rows


def _combine_user_preferences(rows: dict[str, list[dict]]) -> list[dict]:
    preferences = {row["user_id"]: row for row in rows["user_preferences"]}
    users = []
    for source in rows["users"]:
        user = dict(source)
        preference = preferences.get(user["id"])
        if preference:
            user["preferences"] = {
                "id": preference["id"],
                "preferred_source_language": preference["preferred_source_language"],
                "preferred_target_language": preference["preferred_target_language"],
                "voice_rate": preference["voice_rate"],
                "voice_auto_play": preference["voice_auto_play"],
                "updated_at": preference["updated_at"],
            }
        else:
            user["preferences"] = {
                "preferred_source_language": user.get("preferred_source_lang", "English"),
                "preferred_target_language": user.get("preferred_target_lang", "English"),
                "voice_rate": user.get("voice_rate", 1.0),
                "voice_auto_play": user.get("voice_auto_play", True),
                "updated_at": user["updated_at"],
            }
        users.append(user)
    return users


def _documents_by_collection(rows: dict[str, list[dict]]) -> dict[str, list[dict]]:
    documents = {
        "users": _combine_user_preferences(rows),
        "sessions": rows["sessions"],
        "password_resets": rows["password_resets"],
        "password_reset_rate_limits": rows["password_reset_rate_limits"],
        "translation_history": rows["translation_history"],
        "saved_translations": rows["saved_translations"],
        "travel_phrases": rows["travel_phrases"],
        "tts_cache": rows["tts_cache"],
    }
    return documents


def _ensure_empty_target(db: Database) -> None:
    occupied = [name for name in COLLECTIONS if db[name].find_one({}, {"_id": 1})]
    if occupied:
        raise RuntimeError(
            "MongoDB target is not empty for TravelTalk collections: " + ", ".join(occupied)
        )


def migrate(source_url: str, db: Database, dry_run: bool = False) -> dict[str, int]:
    _ensure_empty_target(db)
    documents = _documents_by_collection(_read_source_rows(source_url))
    counts = {name: len(items) for name, items in documents.items()}
    if dry_run:
        return counts

    ensure_indexes(db)
    for name, items in documents.items():
        if items:
            db[name].insert_many(items, ordered=True)

    maxima = defaultdict(int)
    for collection in ID_COLLECTIONS:
        maxima[collection] = max((item["id"] for item in documents[collection]), default=0)
    for collection, maximum in maxima.items():
        db.counters.insert_one({"_id": collection, "value": maximum})
    return counts


def main() -> None:
    parser = argparse.ArgumentParser(description="Copy TravelTalk data from MySQL to MongoDB.")
    parser.add_argument("--dry-run", action="store_true", help="Count source documents without writing to MongoDB.")
    args = parser.parse_args()
    if not settings.mysql_source_url:
        raise SystemExit("Set MYSQL_SOURCE_URL (or the legacy DATABASE_URL) in backend/.env first.")
    try:
        counts = migrate(settings.mysql_source_url, get_database(), args.dry_run)
    finally:
        get_mongo_client().close()
    action = "Would copy" if args.dry_run else "Copied"
    for collection, count in counts.items():
        print(f"{action} {count} documents to {collection}")


if __name__ == "__main__":
    main()