"""Parol xeshlash, JWT token va rol tekshiruvi."""
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .errors import ApiError
from .models import User

ALGO = "HS256"
bearer = HTTPBearer(auto_error=False)


def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode()[:72], bcrypt.gensalt(rounds=10)).decode()


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode()[:72], hashed.encode())
    except ValueError:
        return False


def create_token(user: User) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": str(user.id), "role": user.role, "iat": now, "exp": now + timedelta(minutes=settings.access_token_minutes)}
    return jwt.encode(payload, settings.secret_key, algorithm=ALGO)


def decode_token(token: str) -> int | None:
    try:
        return int(jwt.decode(token, settings.secret_key, algorithms=[ALGO])["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None


def user_from_token(db: Session, token: str | None) -> User | None:
    uid = decode_token(token) if token else None
    user = db.get(User, uid) if uid else None
    return user if user and not user.blocked else None


def optional_user(cred: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> User | None:
    return user_from_token(db, cred.credentials if cred else None)


def current_user(cred: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> User:
    if not cred:
        raise ApiError("Avval tizimga kiring", 401)
    uid = decode_token(cred.credentials)
    user = db.get(User, uid) if uid else None
    if not user:
        raise ApiError("Avval tizimga kiring", 401)
    if user.blocked:
        raise ApiError("Akkauntingiz administrator tomonidan bloklangan", 403)
    return user


def require_role(*roles: str):
    """Rolga asoslangan avtorizatsiya: Depends(require_role("organizer"))"""
    def dep(user: User = Depends(current_user)) -> User:
        if user.role not in roles:
            raise ApiError("Bu amal uchun huquqingiz yo'q", 403)
        return user
    return dep


# --- Oddiy rate limiter (parolni taxmin qilishga qarshi) ---
_hits: dict[str, deque] = defaultdict(deque)


def rate_limit(request: Request, key: str = "login", limit: int | None = None, window: int = 60):
    limit = limit or settings.login_rate_limit
    ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "?")).split(",")[0].strip()
    q = _hits[f"{key}:{ip}"]
    now = time.monotonic()
    while q and now - q[0] > window:
        q.popleft()
    if len(q) >= limit:
        raise ApiError("Juda ko'p urinish. Bir daqiqadan keyin qayta urinib ko'ring.", 429)
    q.append(now)
