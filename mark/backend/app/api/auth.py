from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import delete, func, select, text

from ..config import get_settings
from ..db import AsyncSession, get_db
from ..models import LoginSession, User
from ..schemas import LoginIn, PasswordIn, ProfileIn, RefreshIn, RegisterIn, UserSettings
from ..security import (
    audit, check_password, client_ip, current_user, hash_password, limiter, make_jwt, new_token, sha256,
)
from ..services.hub import hub

router = APIRouter(prefix="/auth", tags=["auth"])


def user_out(user: User) -> dict:
    return {"id": user.id, "name": user.name, "email": user.email, "settings": UserSettings(**user.settings).model_dump()}


async def _sign_in(db: AsyncSession, user: User, request: Request) -> dict:
    s = get_settings()
    refresh = new_token()
    session = LoginSession(
        user_id=user.id, token_hash=sha256(refresh), user_agent=request.headers.get("user-agent", "")[:300],
        expires_at=datetime.now(timezone.utc) + timedelta(days=s.refresh_token_days),
    )
    db.add(session)
    await db.flush()
    return {"access_token": make_jwt("access", user.id, s.access_token_minutes, sid=session.id), "refresh_token": refresh, "user": user_out(user)}


async def _may_register(db: AsyncSession) -> bool:
    return get_settings().allow_registration or not await db.scalar(select(func.count(User.id)))


@router.get("/status")
async def status(db: AsyncSession = Depends(get_db)):
    return {"registration_open": await _may_register(db)}


@router.post("/register", status_code=201)
async def register(body: RegisterIn, request: Request, db: AsyncSession = Depends(get_db)):
    limiter.check(f"register:{client_ip(request)}", 5, 3600)
    await db.execute(text("SELECT pg_advisory_xact_lock(7001)"))  # two people can't both be "the first user"
    if not await _may_register(db):
        raise HTTPException(403, "Registration is closed on this server.")
    email = body.email.lower()
    if await db.scalar(select(User.id).filter_by(email=email)):
        raise HTTPException(409, "An account with this email already exists.")
    user = User(email=email, name=body.name.strip(), password_hash=hash_password(body.password), settings=UserSettings().model_dump())
    db.add(user)
    await db.flush()
    result = await _sign_in(db, user, request)
    await audit(db, user.id, "auth.register", ip=client_ip(request))
    await db.commit()
    return result


@router.post("/login")
async def login(body: LoginIn, request: Request, db: AsyncSession = Depends(get_db)):
    email = body.email.lower()
    limiter.check(f"login:{client_ip(request)}", 20, 300)
    limiter.check(f"login:{email}", 8, 300)
    user = await db.scalar(select(User).filter_by(email=email))
    if not check_password(body.password, user.password_hash if user else None):
        await audit(db, user.id if user else None, "auth.login_failed", ip=client_ip(request))
        await db.commit()
        raise HTTPException(401, "Wrong email or password.")
    result = await _sign_in(db, user, request)
    await audit(db, user.id, "auth.login", request.headers.get("user-agent", ""), client_ip(request))
    await db.commit()
    return result


@router.post("/refresh")
async def refresh(body: RefreshIn, request: Request, db: AsyncSession = Depends(get_db)):
    limiter.check(f"refresh:{client_ip(request)}", 60, 300)
    now = datetime.now(timezone.utc)
    session = await db.scalar(select(LoginSession).filter_by(token_hash=sha256(body.refresh_token)))
    if not session or session.expires_at < now:
        raise HTTPException(401, "Please sign in again.")
    session.last_used_at = now
    user = await db.get(User, session.user_id)
    await db.commit()
    return {"access_token": make_jwt("access", user.id, get_settings().access_token_minutes, sid=session.id), "user": user_out(user)}


@router.post("/logout", status_code=204)
async def logout(request: Request, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    await db.execute(delete(LoginSession).filter_by(id=request.state.session_id))
    await db.commit()


@router.get("/me")
async def me(user: User = Depends(current_user)):
    return user_out(user)


@router.patch("/me")
async def update_me(body: ProfileIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    user.name = body.name.strip()
    await db.commit()
    return user_out(user)


@router.put("/settings")
async def update_settings(body: UserSettings, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    user.settings = body.model_dump()
    await audit(db, user.id, "settings.changed")
    await db.commit()
    return user_out(user)


@router.post("/password", status_code=204)
async def change_password(body: PasswordIn, request: Request, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    limiter.check(f"password:{user.id}", 5, 300)
    if not check_password(body.current_password, user.password_hash):
        raise HTTPException(400, "The current password is wrong.")
    user.password_hash = hash_password(body.new_password)
    await db.execute(delete(LoginSession).where(LoginSession.user_id == user.id, LoginSession.id != request.state.session_id))
    await audit(db, user.id, "auth.password_changed", "Other sessions were signed out", client_ip(request))
    await db.commit()


@router.get("/sessions")
async def sessions(request: Request, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.scalars(select(LoginSession).filter_by(user_id=user.id).order_by(LoginSession.last_used_at.desc()))).all()
    return [{"id": r.id, "user_agent": r.user_agent, "last_used_at": r.last_used_at, "current": r.id == request.state.session_id} for r in rows]


@router.delete("/sessions/{session_id}", status_code=204)
async def end_session(session_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    await db.execute(delete(LoginSession).filter_by(id=session_id, user_id=user.id))
    await audit(db, user.id, "auth.session_ended")
    await db.commit()
    for ws in list(hub.browsers.get(user.id, ())):
        if getattr(ws.state, "session_id", None) == session_id:
            await ws.close(4401)
