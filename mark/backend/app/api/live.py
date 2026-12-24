"""WebSockets: the website's live channel and the desktop agent's channel."""

import asyncio
import logging
import re
from datetime import datetime, timezone

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import select

from ..brain import Turn, new_conversation
from ..config import get_settings
from ..db import SessionLocal
from ..models import Conversation, Device, User
from ..security import limiter, sha256, user_from_access_token
from ..services.hub import AgentLink, hub

router = APIRouter()
log = logging.getLogger(__name__)
running: dict[int, asyncio.Task] = {}  # one turn at a time per user
IMAGE = re.compile(r"^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$")
CAPABILITIES = ("browser", "screenshot", "input", "apps", "files")


async def stop_turn(user_id: int) -> None:
    task = running.pop(user_id, None)
    if task and not task.done():
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)


async def start_turn(ws: WebSocket, user_id: int, event: dict) -> None:
    text, image = str(event.get("text") or "").strip()[:8000], event.get("image")
    if not text:
        return
    if image and (not isinstance(image, str) or len(image) > 8_000_000 or not IMAGE.match(image)):
        await hub.send_one(ws, {"type": "error", "message": "That image can't be used. Use a PNG, JPEG or WebP under 6 MB."})
        return
    if not limiter.allow(f"turn:{user_id}", 30, 60):
        await hub.send_one(ws, {"type": "error", "message": "Too many requests. Please wait a moment."})
        return
    await stop_turn(user_id)
    conversation_id = event.get("conversation_id")
    async with SessionLocal() as db:
        user = await db.get(User, user_id)
        owned = isinstance(conversation_id, int) and await db.scalar(select(Conversation.id).filter_by(id=conversation_id, user_id=user_id))
    if not owned:
        conversation_id = await new_conversation(user_id)
    timeout = get_settings().confirm_timeout_seconds

    async def emit(item: dict):
        await hub.send(user_id, item)

    async def ask_approval(title, details):
        shown = {}

        async def show(question_id):
            shown["id"] = question_id
            await emit({"type": "approval", "id": question_id, "title": title, "details": details, "seconds": timeout})

        try:
            return await hub.ask(user_id, show, timeout)
        finally:
            await emit({"type": "approval_closed", "id": shown.get("id")})

    async def open_on_device(url, label):
        return await hub.ask(user_id, lambda qid: hub.send_one(ws, {"type": "open_url", "id": qid, "url": url, "label": label}), 60)

    turn = Turn(user, conversation_id, emit=emit, ask_approval=ask_approval, open_on_device=open_on_device)
    await emit({"type": "turn_started", "conversation_id": conversation_id, "text": text, "client_id": event.get("client_id")})
    running[user_id] = asyncio.create_task(turn.run(text, image))


async def browser_ready(ws: WebSocket) -> tuple[int, int] | None:
    """The first message must carry the access token (never the URL, where it would be logged)."""
    try:
        first = await asyncio.wait_for(ws.receive_json(), 10)
    except Exception:  # noqa: BLE001 - silence, bad JSON or a disconnect all mean "not signed in"
        return None
    async with SessionLocal() as db:
        found = await user_from_access_token(db, str(first.get("token") or "")) if isinstance(first, dict) else None
    return (found[0].id, found[1]) if found else None


async def agent_status(user_id: int) -> None:
    link = hub.agent(user_id)
    await hub.send(user_id, {"type": "agent", "online": bool(link), "name": link.name if link else "", "permissions": link.permissions if link else {}})


@router.websocket("/ws")
async def browser_socket(ws: WebSocket):
    if ws.headers.get("origin", "").rstrip("/") not in get_settings().origins:
        await ws.close(4403)
        return
    await ws.accept()
    ready = await browser_ready(ws)
    if not ready:
        await ws.close(4401)
        return
    user_id, ws.state.session_id = ready
    hub.browsers[user_id].add(ws)
    try:
        await hub.send_one(ws, {"type": "ready"})
        await agent_status(user_id)
        while True:
            event = await ws.receive_json()
            match event.get("type"):
                case "message":
                    await start_turn(ws, user_id, event)
                case "stop":
                    await stop_turn(user_id)
                case "approval" | "opened":
                    hub.answer(user_id, str(event.get("id")), event.get("ok") is True)
                case "ping":
                    await hub.send_one(ws, {"type": "pong"})
    except (WebSocketDisconnect, RuntimeError, ValueError, AttributeError):
        pass  # closed, or not valid JSON objects
    finally:
        hub.browsers[user_id].discard(ws)
        if not hub.browsers[user_id]:
            del hub.browsers[user_id]


@router.websocket("/agent")
async def agent_socket(ws: WebSocket):
    scheme, _, token = ws.headers.get("authorization", "").partition(" ")
    async with SessionLocal() as db:
        device = await db.scalar(select(Device).filter_by(token_hash=sha256(token))) if scheme == "Bearer" and token else None
    if not device:
        await ws.close(4401)
        return
    await ws.accept()
    link, user_id = AgentLink(ws, device.id, device.name), device.user_id
    if old := hub.agents[user_id].pop(device.id, None):
        await old.ws.close(4409)
    hub.agents[user_id][device.id] = link
    try:
        while True:
            message = await ws.receive_json()
            if message.get("type") == "hello":
                link.permissions = {k: bool(message.get("permissions", {}).get(k)) for k in CAPABILITIES}
                async with SessionLocal() as db:
                    row = await db.get(Device, device.id)
                    row.platform, row.permissions = str(message.get("platform", ""))[:100], link.permissions
                    row.last_seen_at = datetime.now(timezone.utc)
                    await db.commit()
                await agent_status(user_id)
            else:
                link.resolve(message)
    except (WebSocketDisconnect, RuntimeError, ValueError, AttributeError):
        pass
    finally:
        link.close()
        if hub.agents[user_id].get(device.id) is link:
            del hub.agents[user_id][device.id]
            async with SessionLocal() as db:
                if row := await db.get(Device, device.id):
                    row.last_seen_at = datetime.now(timezone.utc)
                    await db.commit()
        await agent_status(user_id)
