import hashlib
import hmac
import logging
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from app.config import settings
from app.db import get_db, next_id
from app.dependencies import get_current_user
from app.models import User
from app.schemas import (
    ForgotPasswordRequest,
    DeleteAccountRequest,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    validate_password,
)
from app.security import create_access_token, hash_password, hash_token, verify_password
from app.serializers import serialize_user
from app.services.email import (
    build_password_reset_url,
    is_email_delivery_configured,
    send_password_reset_email,
)

router = APIRouter(prefix="/api/auth", tags=["authentication"])
logger = logging.getLogger(__name__)


def _rate_limit_key_hash(kind: str, value: str) -> str:
    key = f"password-reset:{kind}:{value}".encode()
    return hmac.new(settings.jwt_secret.encode(), key, hashlib.sha256).hexdigest()


def _session_cookie(response: Response, token: str, expires_at: datetime, remember: bool) -> None:
    response.set_cookie(
        "traveltalk_token",
        token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        expires=expires_at if remember else None,
        path="/",
    )


def _create_account(payload: RegisterRequest, response: Response, db: Database):
    email = str(payload.email).strip().lower()
    full_name = payload.fullName.strip()
    if not 2 <= len(full_name) <= 80:
        raise HTTPException(status_code=400, detail="Please enter your full name (2–80 characters).")
    existing = db.users.find_one({"email": email}, {"id": 1})
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    now = datetime.now(timezone.utc)
    user = {
        "id": next_id(db, "users"),
        "full_name": full_name,
        "email": email,
        "password_hash": hash_password(payload.password),
        "preferred_language": None,
        "preferred_source_lang": "English",
        "preferred_target_lang": "English",
        "voice_rate": 1.0,
        "voice_auto_play": True,
        "created_at": now,
        "updated_at": now,
        "preferences": {
            "preferred_source_language": "English",
            "preferred_target_language": "English",
            "voice_rate": 1.0,
            "voice_auto_play": True,
            "updated_at": now,
        },
    }
    try:
        db.users.insert_one(user)
    except DuplicateKeyError:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    token, jti, expires_at = create_access_token(user["id"], remember_me=True)
    try:
        db.sessions.insert_one({
            "id": next_id(db, "sessions"),
            "user_id": user["id"],
            "jti": jti,
            "expires_at": expires_at,
            "created_at": now,
        })
    except Exception:
        db.users.delete_one({"id": user["id"]})
        raise
    _session_cookie(response, token, expires_at, True)
    return {"token": token, "user": serialize_user(user)}


@router.post("/signup", status_code=status.HTTP_201_CREATED)
def signup(payload: RegisterRequest, response: Response, db: Database = Depends(get_db)):
    return _create_account(payload, response, db)


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, response: Response, db: Database = Depends(get_db)):
    return _create_account(payload, response, db)


@router.post("/login")
def login(payload: LoginRequest, response: Response, db: Database = Depends(get_db)):
    email = str(payload.email).strip().lower()
    user = db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    token, jti, expires_at = create_access_token(user["id"], payload.rememberMe)
    db.sessions.insert_one({
        "id": next_id(db, "sessions"),
        "user_id": user["id"],
        "jti": jti,
        "expires_at": expires_at,
        "created_at": datetime.now(timezone.utc),
    })
    _session_cookie(response, token, expires_at, payload.rememberMe)
    return {"token": token, "user": serialize_user(user)}


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    user: User = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    jti = getattr(request.state, "session_jti", None)
    if jti:
        db.sessions.delete_one({"jti": jti, "user_id": user["id"]})
    response.delete_cookie("traveltalk_token", path="/", secure=settings.cookie_secure, httponly=True, samesite="lax")
    return {"success": True}


@router.delete("/account")
def delete_account(
    payload: DeleteAccountRequest,
    response: Response,
    user: User = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    if not verify_password(payload.currentPassword, user["password_hash"]):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")

    user_id = user["id"]
    db.sessions.delete_many({"user_id": user_id})
    db.password_resets.delete_many({"user_id": user_id})
    db.translation_history.delete_many({"user_id": user_id})
    db.saved_translations.delete_many({"user_id": user_id})
    db.user_preferences.delete_many({"user_id": user_id})
    db.users.delete_one({"id": user_id})
    response.delete_cookie(
        "traveltalk_token",
        path="/",
        secure=settings.cookie_secure,
        httponly=True,
        samesite="lax",
    )
    return {"message": "Your account has been permanently deleted."}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return {"user": serialize_user(user)}


def _record_password_reset_request(request: Request, email: str, db: Database) -> bool:
    now = datetime.now(timezone.utc)
    window_start = now - timedelta(minutes=settings.password_reset_rate_window_minutes)
    client_host = request.client.host if request.client else "unknown"
    key_hashes = {
        _rate_limit_key_hash("email", email),
        _rate_limit_key_hash("ip", client_host),
    }

    db.password_reset_rate_limits.delete_many({"created_at": {"$lt": window_start}})
    request_counts = {}
    for row in db.password_reset_rate_limits.find({
        "key_hash": {"$in": list(key_hashes)},
        "created_at": {"$gte": window_start},
    }, {"key_hash": 1}):
        request_counts[row["key_hash"]] = request_counts.get(row["key_hash"], 0) + 1
    request_count = max(request_counts.values(), default=0)
    if request_count >= settings.password_reset_rate_limit:
        return False

    db.password_reset_rate_limits.insert_many(
        {
            "id": next_id(db, "password_reset_rate_limits"),
            "key_hash": key_hash,
            "created_at": now,
        }
        for key_hash in key_hashes
    )
    return True


@router.post("/forgot-password")
def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db: Database = Depends(get_db),
):
    email = str(payload.email).strip().lower()
    if not _record_password_reset_request(request, email, db):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many password-reset requests. Please try again later.",
            headers={"Retry-After": str(settings.password_reset_rate_window_minutes * 60)},
        )

    email_delivery_configured = is_email_delivery_configured()
    client_host = request.client.host if request.client else None
    developer_links_enabled = settings.developer_reset_links_enabled(
        client_host,
        request.headers.get("origin"),
    )
    generic_message = (
        "If an account is registered with that email, reset instructions will be "
        "sent if email delivery succeeds."
    )
    if not email_delivery_configured and not developer_links_enabled:
        return {
            "message": "Password reset is unavailable because email delivery is not configured."
        }

    user = db.users.find_one({"email": email})
    if not user:
        return {"message": generic_message}

    raw_token = secrets.token_urlsafe(32)
    reset = {
        "id": next_id(db, "password_resets"),
        "user_id": user["id"],
        "token_hash": hash_token(raw_token),
        "expires_at": datetime.now(timezone.utc) + timedelta(minutes=15),
        "used": False,
        "created_at": datetime.now(timezone.utc),
    }
    db.password_resets.delete_many({"user_id": user["id"]})
    db.password_resets.insert_one(reset)

    if email_delivery_configured:
        try:
            send_password_reset_email(email, raw_token)
        except RuntimeError:
            db.password_resets.update_one({"id": reset["id"]}, {"$set": {"used": True}})
            logger.error("Password reset email delivery failed.")
        return {"message": generic_message}

    return {
        "message": "A local developer reset link was generated. It expires in 15 minutes.",
        "resetUrl": build_password_reset_url(raw_token),
    }


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Database = Depends(get_db)):
    try:
        validate_password(payload.newPassword)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if payload.newPassword != payload.confirmPassword:
        raise HTTPException(status_code=400, detail="Passwords do not match.")
    reset = db.password_resets.find_one({"token_hash": hash_token(payload.token.strip())})
    if not reset:
        raise HTTPException(status_code=400, detail="This password reset link is invalid or has expired.")
    user = db.users.find_one({"id": reset["user_id"]})
    if not user:
        raise HTTPException(status_code=400, detail="This password reset link is invalid or has expired.")

    now = datetime.now(timezone.utc)
    consumed = db.password_resets.update_one(
        {"id": reset["id"], "used": False, "expires_at": {"$gt": now}},
        {"$set": {"used": True}},
    )
    if consumed.modified_count != 1:
        raise HTTPException(status_code=400, detail="This password reset link is invalid or has expired.")

    db.users.update_one({"id": user["id"]}, {"$set": {"password_hash": hash_password(payload.newPassword)}})
    db.password_resets.update_many(
        {"user_id": user["id"], "used": False}, {"$set": {"used": True}}
    )
    db.sessions.delete_many({"user_id": user["id"]})
    return {"message": "Your password has been updated. Please sign in with your new password."}
