import hashlib
import hmac
import logging
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.dependencies import get_current_user
from app.models import AuthSession, PasswordReset, PasswordResetRateLimit, User, UserPreferences
from app.schemas import (
    ForgotPasswordRequest,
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


def _create_account(payload: RegisterRequest, response: Response, db: Session):
    email = str(payload.email).strip().lower()
    full_name = payload.fullName.strip()
    if not 2 <= len(full_name) <= 80:
        raise HTTPException(status_code=400, detail="Please enter your full name (2–80 characters).")
    existing = db.scalar(select(User.id).where(User.email == email))
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    user = User(
        full_name=full_name,
        email=email,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    try:
        db.flush()
        db.add(UserPreferences(user_id=user.id))
        token, jti, expires_at = create_access_token(user.id, remember_me=True)
        db.add(AuthSession(user_id=user.id, jti=jti, expires_at=expires_at))
        db.commit()
        db.refresh(user)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    _session_cookie(response, token, expires_at, True)
    return {"token": token, "user": serialize_user(user)}


@router.post("/signup", status_code=status.HTTP_201_CREATED)
def signup(payload: RegisterRequest, response: Response, db: Session = Depends(get_db)):
    return _create_account(payload, response, db)


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, response: Response, db: Session = Depends(get_db)):
    return _create_account(payload, response, db)


@router.post("/login")
def login(payload: LoginRequest, response: Response, db: Session = Depends(get_db)):
    email = str(payload.email).strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    token, jti, expires_at = create_access_token(user.id, payload.rememberMe)
    db.add(AuthSession(user_id=user.id, jti=jti, expires_at=expires_at))
    db.commit()
    _session_cookie(response, token, expires_at, payload.rememberMe)
    return {"token": token, "user": serialize_user(user)}


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    jti = getattr(request.state, "session_jti", None)
    if jti:
        db.query(AuthSession).filter(AuthSession.jti == jti, AuthSession.user_id == user.id).delete()
        db.commit()
    response.delete_cookie("traveltalk_token", path="/", secure=settings.cookie_secure, httponly=True, samesite="lax")
    return {"success": True}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return {"user": serialize_user(user)}


def _record_password_reset_request(request: Request, email: str, db: Session) -> bool:
    now = datetime.now(timezone.utc)
    window_start = now - timedelta(minutes=settings.password_reset_rate_window_minutes)
    client_host = request.client.host if request.client else "unknown"
    key_hashes = {
        _rate_limit_key_hash("email", email),
        _rate_limit_key_hash("ip", client_host),
    }

    db.execute(
        delete(PasswordResetRateLimit).where(PasswordResetRateLimit.created_at < window_start)
    )
    request_counts = db.execute(
        select(
            PasswordResetRateLimit.key_hash,
            func.count(PasswordResetRateLimit.id),
        )
        .where(
            PasswordResetRateLimit.key_hash.in_(key_hashes),
            PasswordResetRateLimit.created_at >= window_start,
        )
        .group_by(PasswordResetRateLimit.key_hash)
    ).all()
    request_count = max((count for _, count in request_counts), default=0)
    if request_count >= settings.password_reset_rate_limit:
        db.commit()
        return False

    db.add_all(
        PasswordResetRateLimit(key_hash=key_hash, created_at=now)
        for key_hash in key_hashes
    )
    db.commit()
    return True


@router.post("/forgot-password")
def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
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

    user = db.scalar(select(User).where(User.email == email))
    if not user:
        return {"message": generic_message}

    raw_token = secrets.token_urlsafe(32)
    reset = PasswordReset(
        user_id=user.id,
        token_hash=hash_token(raw_token),
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=15),
    )
    db.execute(delete(PasswordReset).where(PasswordReset.user_id == user.id))
    db.add(reset)
    db.commit()

    if email_delivery_configured:
        try:
            send_password_reset_email(email, raw_token)
        except RuntimeError:
            reset.used = True
            db.commit()
            logger.error("Password reset email delivery failed.")
        return {"message": generic_message}

    return {
        "message": "A local developer reset link was generated. It expires in 15 minutes.",
        "resetUrl": build_password_reset_url(raw_token),
    }


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    try:
        validate_password(payload.newPassword)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if payload.newPassword != payload.confirmPassword:
        raise HTTPException(status_code=400, detail="Passwords do not match.")
    reset = db.scalar(
        select(PasswordReset).where(
            PasswordReset.token_hash == hash_token(payload.token.strip())
        )
    )
    if not reset:
        raise HTTPException(status_code=400, detail="This password reset link is invalid or has expired.")
    user = db.get(User, reset.user_id)
    if not user:
        raise HTTPException(status_code=400, detail="This password reset link is invalid or has expired.")

    now = datetime.now(timezone.utc)
    consumed = db.execute(
        update(PasswordReset)
        .where(
            PasswordReset.id == reset.id,
            PasswordReset.used.is_(False),
            PasswordReset.expires_at > now,
        )
        .values(used=True)
        .execution_options(synchronize_session=False)
    )
    if consumed.rowcount != 1:
        db.rollback()
        raise HTTPException(status_code=400, detail="This password reset link is invalid or has expired.")

    user.password_hash = hash_password(payload.newPassword)
    db.execute(
        update(PasswordReset)
        .where(PasswordReset.user_id == user.id, PasswordReset.used.is_(False))
        .values(used=True)
        .execution_options(synchronize_session=False)
    )
    db.query(AuthSession).filter(AuthSession.user_id == user.id).delete()
    db.commit()
    return {"message": "Your password has been updated. Please sign in with your new password."}
