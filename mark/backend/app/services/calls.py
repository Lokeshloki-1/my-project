"""Bridge a Twilio phone call to OpenAI Realtime (both use 8 kHz mu-law, so audio passes straight through)."""

import asyncio
import json
import logging

from fastapi import WebSocket, WebSocketDisconnect

from ..config import get_settings
from ..db import SessionLocal
from ..models import Call, User
from ..schemas import UserSettings
from . import ai
from .hub import hub

log = logging.getLogger(__name__)


def call_event(call: Call) -> dict:
    return {"type": "call", "call": {
        "id": call.id, "direction": call.direction, "peer": call.peer, "peer_name": call.peer_name,
        "purpose": call.purpose, "status": call.status, "transcript": call.transcript, "created_at": call.created_at.isoformat(),
    }}


def instructions(call: Call, owner: str) -> str:
    rules = (
        f"You are Mark, an AI assistant on a phone call for {owner}. In your first sentence say that you are an AI "
        "assistant and whom you call for. If asked, always admit you are an AI. Speak the other person's language "
        "(Tamil or English), in short natural sentences. Never share private details, codes or passwords, never agree "
        "to payments or contracts, and say goodbye when finished. If they do not want to talk to an AI, apologise and end."
    )
    if call.direction == "out":
        return f"{rules}\nYou called {call.peer_name or call.peer}. Purpose of the call: {call.purpose}"
    return f"{rules}\nSomeone called {owner}. Ask who is calling and why, and take a message. You cannot do anything else."


async def bridge(ws: WebSocket, call: Call) -> None:
    async with SessionLocal() as db:
        user = await db.get(User, call.user_id)
    voice = UserSettings(**user.settings).voice
    pcmu = {"type": "audio/pcmu"}
    stream = {"sid": None}
    transcript: list[dict] = []

    async with ai.client().realtime.connect(model=get_settings().openai_call_model) as conn:
        await conn.session.update(session={
            "type": "realtime", "output_modalities": ["audio"], "instructions": instructions(call, user.name),
            "audio": {
                "input": {
                    "format": pcmu, "turn_detection": {"type": "server_vad"},
                    "transcription": {"model": get_settings().openai_transcribe_model},
                },
                "output": {"format": pcmu, "voice": voice},
            },
        })

        async def from_phone():
            while True:
                event = json.loads(await ws.receive_text())
                if event["event"] == "start":
                    stream["sid"] = event["start"]["streamSid"]
                    await conn.response.create()  # Mark speaks first
                elif event["event"] == "media":
                    await conn.input_audio_buffer.append(audio=event["media"]["payload"])
                elif event["event"] == "stop":
                    return

        async def from_ai():
            async for event in conn:
                if event.type == "response.output_audio.delta":
                    await ws.send_json({"event": "media", "streamSid": stream["sid"], "media": {"payload": event.delta}})
                elif event.type == "input_audio_buffer.speech_started":
                    await ws.send_json({"event": "clear", "streamSid": stream["sid"]})  # caller interrupted
                elif event.type == "response.output_audio_transcript.done":
                    transcript.append({"who": "Mark", "text": event.transcript})
                elif event.type == "conversation.item.input_audio_transcription.completed":
                    transcript.append({"who": call.peer_name or call.peer, "text": event.transcript})
                elif event.type == "error":
                    log.warning("Realtime call error: %s", event.error.message)

        tasks = [asyncio.create_task(from_phone()), asyncio.create_task(from_ai())]
        try:
            done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
            for task in done:
                if (exc := task.exception()) and not isinstance(exc, WebSocketDisconnect):
                    log.warning("Call %s ended with an error: %s", call.id, exc)
        finally:
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
            async with SessionLocal() as db:
                saved = await db.get(Call, call.id)
                saved.transcript = transcript
                await db.commit()
                await hub.send(call.user_id, call_event(saved))
