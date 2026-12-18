from collections.abc import Generator
from threading import Lock

from pymongo import MongoClient, ReturnDocument
from pymongo.database import Database

from app.config import settings


_client: MongoClient | None = None
_client_lock = Lock()
_indexes_ready = False
_indexes_lock = Lock()


def get_mongo_client() -> MongoClient:
    global _client
    if _client is None:
        with _client_lock:
            if _client is None:
                _client = MongoClient(
                    settings.mongodb_uri,
                    appname="TravelTalk",
                    # Interactive API requests should fail promptly when the remote database is unreachable.
                    serverSelectionTimeoutMS=5_000,
                    connectTimeoutMS=5_000,
                    # These API reads and writes are short OLTP operations, not long-running analytics.
                    timeoutMS=5_000,
                )
    return _client


def get_database() -> Database:
    return get_mongo_client()[settings.mongodb_database]


def ensure_indexes(db: Database) -> None:
    db.users.create_index("id", unique=True)
    db.users.create_index("email", unique=True)
    db.sessions.create_index("id", unique=True)
    db.sessions.create_index("jti", unique=True)
    db.sessions.create_index([("user_id", 1), ("expires_at", 1)])
    db.password_resets.create_index("id", unique=True)
    db.password_resets.create_index("token_hash", unique=True)
    db.password_resets.create_index("user_id")
    db.password_reset_rate_limits.create_index("id", unique=True)
    db.password_reset_rate_limits.create_index([("key_hash", 1), ("created_at", 1)])
    db.translation_history.create_index("id", unique=True)
    db.translation_history.create_index([("user_id", 1), ("created_at", -1)])
    db.saved_translations.create_index("id", unique=True)
    db.saved_translations.create_index([("user_id", 1), ("created_at", -1)])
    db.saved_translations.create_index([("user_id", 1), ("dedupe_key", 1)], unique=True)
    db.travel_phrases.create_index("id", unique=True)
    db.travel_phrases.create_index("phrase_key", unique=True)
    db.travel_phrases.create_index([("category", 1), ("target_lang", 1)])
    db.tts_cache.create_index("cache_key", unique=True)


def get_db() -> Generator[Database, None, None]:
    global _indexes_ready
    database = get_database()
    if not _indexes_ready:
        with _indexes_lock:
            if not _indexes_ready:
                ensure_indexes(database)
                _indexes_ready = True
    yield database


def next_id(db: Database, collection: str) -> int:
    counter = db.counters.find_one_and_update(
        {"_id": collection},
        {"$inc": {"value": 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    return counter["value"]
