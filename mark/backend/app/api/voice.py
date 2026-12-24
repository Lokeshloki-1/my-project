from fastapi import APIRouter, Depends, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy import select

from ..db import AsyncSession, get_db
from ..models import Contact, User
from ..schemas import SpeakIn, UserSettings
from ..security import current_user, limiter
from ..services import ai

router = APIRouter(prefix="/voice", tags=["voice"])
MAX_AUDIO = 10 * 1024 * 1024
FORMATS = {"audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "mp4", "audio/wav": "wav", "audio/mpeg": "mp3"}


@router.post("/transcribe")
async def transcribe(file: UploadFile, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    limiter.check(f"voice:{user.id}", 60, 60)
    kind = (file.content_type or "").split(";")[0]
    if kind not in FORMATS:
        raise HTTPException(415, "This audio format is not supported.")
    data = await file.read(MAX_AUDIO + 1)
    if len(data) > MAX_AUDIO:
        raise HTTPException(413, "The recording is too long.")
    names = (await db.scalars(select(Contact.name).filter_by(user_id=user.id).limit(40))).all()
    try:
        return {"text": await ai.transcribe(data, f"speech.{FORMATS[kind]}", kind, list(names))}
    except Exception as exc:  # noqa: BLE001 - turned into a readable error
        raise HTTPException(502, ai.explain(exc)) from exc


@router.post("/speak")
async def speak(body: SpeakIn, user: User = Depends(current_user)):
    """Streams 24 kHz mono 16-bit PCM."""
    limiter.check(f"voice:{user.id}", 60, 60)
    chunks = ai.speak(body.text, UserSettings(**user.settings).voice)
    try:
        first = await anext(chunks)  # so a failure is a proper error, not an empty 200
    except StopAsyncIteration:
        raise HTTPException(502, "No speech was produced.") from None
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(502, ai.explain(exc)) from exc

    async def stream():
        yield first
        async for chunk in chunks:
            yield chunk

    return StreamingResponse(stream(), media_type="audio/pcm")
