"""Messages and call updates from WhatsApp and Twilio. Every request must carry a valid signature."""

import json
import logging

from fastapi import APIRouter, HTTPException, Request, Response, WebSocket
from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert

from ..config import get_settings
from ..db import SessionLocal
from ..models import Call, ChannelMessage, Contact, User
from ..schemas import UserSettings
from ..security import new_token
from ..services import integrations, twilio, whatsapp
from ..services.calls import bridge, call_event
from ..services.hub import hub

router = APIRouter(tags=["webhooks"], include_in_schema=False)
log = logging.getLogger(__name__)


def message_event(m: ChannelMessage) -> dict:
    return {"type": "channel_message", "message": {
        "id": m.id, "channel": m.channel, "direction": m.direction, "peer": m.peer, "peer_name": m.peer_name,
        "body": m.body, "status": m.status, "error": m.error, "created_at": m.created_at.isoformat(),
    }}


async def store_incoming(user_id: int, channel: str, peer: str, name: str, body: str, external_id: str) -> bool:
    """Save an incoming message once (providers repeat deliveries) and show it. Returns False for a repeat."""
    async with SessionLocal() as db:
        row_id = await db.scalar(
            insert(ChannelMessage).values(user_id=user_id, channel=channel, direction="in", peer=peer, peer_name=name[:120],
                                          body=body, external_id=external_id, status="received", error="")
            .on_conflict_do_nothing().returning(ChannelMessage.id)
        )
        await db.commit()
        if row_id is None:
            return False
        await hub.send(user_id, message_event(await db.get(ChannelMessage, row_id)))
        return True


@router.get("/webhooks/whatsapp/{webhook_id}")
async def whatsapp_verify(webhook_id: str, request: Request):
    found = await integrations.by_webhook(webhook_id, "whatsapp")
    q = request.query_params
    if not found or q.get("hub.mode") != "subscribe" or q.get("hub.verify_token") != found[1]["verify_token"]:
        raise HTTPException(403)
    return Response(q.get("hub.challenge", ""), media_type="text/plain")


# WhatsApp may deliver updates out of order; never go backwards.
ORDER = ["accepted", "sent", "delivered", "read"]


@router.post("/webhooks/whatsapp/{webhook_id}")
async def whatsapp_event(webhook_id: str, request: Request):
    found = await integrations.by_webhook(webhook_id, "whatsapp")
    body = await request.body()
    if not found or not whatsapp.valid_signature(found[1]["app_secret"], body, request.headers.get("x-hub-signature-256", "")):
        raise HTTPException(403)
    user_id = found[0].user_id
    for entry in json.loads(body).get("entry", []):
        for change in entry.get("changes", []):
            value = change.get("value", {})
            names = {c["wa_id"]: c.get("profile", {}).get("name", "") for c in value.get("contacts", [])}
            for m in value.get("messages", []):
                text = m["text"]["body"] if m["type"] == "text" else f"[{m['type']} message]"
                await store_incoming(user_id, "whatsapp", "+" + m["from"], names.get(m["from"], ""), text, m["id"])
            for s in value.get("statuses", []):
                errors = s.get("errors") or []
                detail = "; ".join(e.get("error_data", {}).get("details") or e.get("title", "") for e in errors)
                allowed = ORDER[:ORDER.index(s["status"])] if s["status"] in ORDER else ORDER
                async with SessionLocal() as db:
                    row = await db.scalar(
                        update(ChannelMessage)
                        .where(ChannelMessage.user_id == user_id, ChannelMessage.channel == "whatsapp",
                               ChannelMessage.external_id == s["id"], ChannelMessage.status.in_(allowed))
                        .values(status=s["status"], error=detail).returning(ChannelMessage)
                    )
                    await db.commit()
                if row:
                    await hub.send(user_id, message_event(row))
    return {"ok": True}


async def _twilio(webhook_id: str, request: Request):
    found = await integrations.by_webhook(webhook_id, "twilio")
    form = {k: str(v) for k, v in (await request.form()).items()}
    url = get_settings().base_url + request.url.path
    if not found or not twilio.valid_signature(found[1]["auth_token"], url, form, request.headers.get("x-twilio-signature", "")):
        raise HTTPException(403)
    return found[0].user_id, form


@router.post("/webhooks/twilio/{webhook_id}/status")
async def twilio_status(webhook_id: str, request: Request):
    user_id, form = await _twilio(webhook_id, request)
    async with SessionLocal() as db:
        call = await db.scalar(select(Call).filter_by(user_id=user_id, sid=form.get("CallSid", "")))
        if call and call.status not in twilio.FINAL:
            call.status = form.get("CallStatus", call.status)
            await db.commit()
            await hub.send(user_id, call_event(call))
    return Response(status_code=204)


@router.post("/webhooks/twilio/{webhook_id}/incoming")
async def twilio_incoming(webhook_id: str, request: Request):
    user_id, form = await _twilio(webhook_id, request)
    async with SessionLocal() as db:
        user = await db.get(User, user_id)
        peer = form.get("From", "unknown")[:20]
        name = await db.scalar(select(Contact.name).filter_by(user_id=user_id, phone=peer).limit(1)) or ""
        answer = UserSettings(**user.settings).answer_ai_calls
        call = await db.scalar(select(Call).filter_by(user_id=user_id, sid=form["CallSid"]))
        if not call:
            call = Call(user_id=user_id, direction="in", peer=peer, peer_name=name, purpose="Incoming call", sid=form["CallSid"],
                        stream_token=new_token(), status="in-progress" if answer else "not answered")
            db.add(call)
            await db.commit()
    await hub.send(user_id, call_event(call))
    return Response(twilio.stream_twiml(call.stream_token) if answer else "<Response><Reject/></Response>", media_type="text/xml")


@router.websocket("/calls/stream/{stream_token}")
async def call_stream(ws: WebSocket, stream_token: str):
    """Twilio's audio. The random token works for one connection only."""
    async with SessionLocal() as db:
        call = await db.scalar(select(Call).filter_by(stream_token=stream_token).with_for_update())
        if not call or call.status in twilio.FINAL:
            await ws.close(4403)
            return
        call.stream_token = new_token()
        await db.commit()
    await ws.accept()
    try:
        await bridge(ws, call)
    except Exception:  # noqa: BLE001 - e.g. OpenAI is unreachable: end the call instead of leaving silence
        log.exception("Call %s could not be connected to the AI", call.id)
    try:
        await ws.close()
    except RuntimeError:
        pass  # the caller already hung up
