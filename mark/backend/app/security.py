"""Passwords, tokens, encryption and rate limits."""

import hashlib
import secrets
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from cryptography.fernet import Fernet
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .config import get_settings
from .db import AsyncSession, get_db
from .models import AuditLog, User

_hasher = PasswordHasher()
# Checked when the email is unknown, so both cases take the same time.
_DUMMY_HASH = _hasher.hash("not-a-real-password")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def check_password(password: str, hashed: str | None) -> bool:
    try:
        ok = _hasher.verify(hashed or _DUMMY_HASH, password)
    except (VerificationError, InvalidHashError):
        return False
    return ok and hashed is not None


def new_token() -> str:
    return secrets.token_urlsafe(32)


def sha256(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def encrypt(text: str) -> str:
    return Fernet(get_settings().encryption_key).encrypt(text.encode()).decode()


def decrypt(token: str) -> str:
    return Fernet(get_settings().encryption_key).decrypt(token.encode()).decode()


def make_jwt(kind: str, user_id: int, minutes: float, **claims) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": str(user_id), "kind": kind, "iat": now, "exp": now + timedelta(minutes=minutes), **claims}
    return jwt.encode(payload, get_settings().secret_key, algorithm="HS256")


def read_jwt(token: str, kind: str) -> dict | None:
    try:
        claims = jwt.decode(token, get_settings().secret_key, algorithms=["HS256"], options={"require": ["exp", "sub"]})
    except jwt.PyJWTError:
        return None
    return claims if claims.get("kind") == kind else None


async def user_from_access_token(db: AsyncSession, token: str) -> tuple[User, int] | None:
    """The user and their login session id. A signed-out session stops working at once."""
    from .models import LoginSession

    claims = read_jwt(token, "access")
    if not claims:
        return None
    session = await db.get(LoginSession, claims.get("sid", 0))
    if not session or str(session.user_id) != claims["sub"]:
        return None
    user = await db.get(User, session.user_id)
    return (user, session.id) if user else None


_bearer = HTTPBearer(auto_error=False)


async def current_user(
    request: Request,
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: AsyncSession = Depends(get_db),
) -> User:
    found = await user_from_access_token(db, creds.credentials) if creds else None
    if not found:
        raise HTTPException(401, "Please sign in again.")
    request.state.session_id = found[1]
    return found[0]


class RateLimiter:
    """Sliding window, in memory. Correct because the backend runs as one process (see README)."""

    def __init__(self):
        self._hits: dict[str, deque] = defaultdict(deque)

    def allow(self, key: str, limit: int, seconds: int) -> bool:
        now = time.monotonic()
        if len(self._hits) > 10_000:
            self._hits = defaultdict(deque, {k: v for k, v in self._hits.items() if v and now - v[-1] < 3600})
        hits = self._hits[key]
        while hits and now - hits[0] > seconds:
            hits.popleft()
        if len(hits) >= limit:
            return False
        hits.append(now)
        return True

    def check(self, key: str, limit: int, seconds: int) -> None:
        if not self.allow(key, limit, seconds):
            raise HTTPException(429, "Too many requests. Please wait a little and try again.")


limiter = RateLimiter()


def client_ip(request: Request) -> str:
    return request.client.host if request.client else ""


async def audit(db: AsyncSession, user_id: int | None, event: str, detail: str = "", ip: str = "") -> None:
    """Add an audit row. The caller commits."""
    db.add(AuditLog(user_id=user_id, event=event, detail=detail[:500], ip=ip))
