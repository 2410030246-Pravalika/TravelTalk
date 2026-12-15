from datetime import datetime, timezone

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pymongo.database import Database

from app.db import get_db
from app.models import User
from app.security import decode_access_token

bearer = HTTPBearer(auto_error=False)


def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Database = Depends(get_db),
) -> User:
    token = credentials.credentials if credentials else request.cookies.get("traveltalk_token")
    claims = decode_access_token(token) if token else None
    if not claims or not claims.get("sub") or not claims.get("jti"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Please sign in to continue.")
    try:
        user_id = int(claims["sub"])
    except (TypeError, ValueError):
        raise HTTPException(status_code=401, detail="Please sign in to continue.")
    session = db.sessions.find_one(
        {
            "jti": claims["jti"],
            "user_id": user_id,
            "expires_at": {"$gt": datetime.now(timezone.utc)},
        }
    )
    user = db.users.find_one({"id": user_id})
    if not session or not user:
        raise HTTPException(status_code=401, detail="Your session has expired. Please sign in again.")
    request.state.session_jti = claims["jti"]
    return user
