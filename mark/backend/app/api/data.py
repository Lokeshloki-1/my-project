"""Conversations, tasks, contacts, memories, reminders, documents, devices, messages, calls and the audit log."""

import asyncio
import io

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from sqlalchemy import delete, select

from ..db import AsyncSession, get_db
from ..models import (
    AuditLog, Call, ChannelMessage, Contact, Conversation, Device, Document, Memory, Message, Reminder, Task, User,
)
from ..brain import task_event
from ..schemas import ContactIn, DeviceIn, MemoryIn, ReminderIn, UserSettings
from ..security import audit, current_user, limiter, new_token, sha256
from ..services.calls import call_event
from ..services.hub import hub
from ..tools.base import ToolError
from ..tools.personal import parse_local

router = APIRouter(tags=["data"])
MAX_UPLOAD = 15 * 1024 * 1024


def out(row, *fields) -> dict:
    return {f: getattr(row, f) for f in ("id", *fields, "created_at")}


async def mine(db: AsyncSession, model, row_id: int, user: User):
    row = await db.get(model, row_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, "Not found.")
    return row


async def listing(db: AsyncSession, model, user: User, limit: int = 200, before: int | None = None):
    query = select(model).where(model.user_id == user.id)
    if before:
        query = query.where(model.id < before)
    return (await db.scalars(query.order_by(model.id.desc()).limit(limit))).all()


# --- Conversations and tasks -------------------------------------------------

@router.get("/conversations")
async def conversations(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    rows = await db.scalars(select(Conversation).filter_by(user_id=user.id).order_by(Conversation.updated_at.desc()).limit(200))
    return [out(r, "title", "updated_at") for r in rows]


@router.get("/conversations/{conversation_id}")
async def conversation(conversation_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    row = await mine(db, Conversation, conversation_id, user)
    messages = await db.scalars(select(Message).filter_by(conversation_id=row.id).order_by(Message.id))
    return {**out(row, "title"), "messages": [{
        **out(m, "role", "content"), "tasks": [{k: t[k] for k in ("title", "status", "result")} for t in m.tasks],
    } for m in messages]}


@router.delete("/conversations/{conversation_id}", status_code=204)
async def delete_conversation(conversation_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    await db.delete(await mine(db, Conversation, conversation_id, user))
    await db.commit()


@router.get("/tasks")
async def tasks(status: str = "", before: int | None = None, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    query = select(Task).where(Task.user_id == user.id)
    if status:
        query = query.where(Task.status == status)
    if before:
        query = query.where(Task.id < before)
    return [task_event(t)["task"] for t in await db.scalars(query.order_by(Task.id.desc()).limit(50))]


# --- Contacts ----------------------------------------------------------------

CONTACT = ("name", "phone", "email", "telegram_username", "telegram_chat_id", "notes")


@router.get("/contacts")
async def contacts(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    rows = await db.scalars(select(Contact).filter_by(user_id=user.id).order_by(Contact.name).limit(2000))
    return [out(r, *CONTACT) for r in rows]


@router.post("/contacts", status_code=201)
async def add_contact(body: ContactIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    row = Contact(user_id=user.id, **body.model_dump())
    db.add(row)
    await db.commit()
    return out(row, *CONTACT)


@router.put("/contacts/{contact_id}")
async def edit_contact(contact_id: int, body: ContactIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    row = await mine(db, Contact, contact_id, user)
    for key, value in body.model_dump().items():
        setattr(row, key, value)
    await db.commit()
    return out(row, *CONTACT)


@router.delete("/contacts/{contact_id}", status_code=204)
async def delete_contact(contact_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    await db.delete(await mine(db, Contact, contact_id, user))
    await db.commit()


# --- Memory ------------------------------------------------------------------

@router.get("/memories")
async def memories(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    return [out(r, "content") for r in await listing(db, Memory, user)]


@router.post("/memories", status_code=201)
async def add_memory(body: MemoryIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    row = Memory(user_id=user.id, content=body.content.strip())
    db.add(row)
    await db.commit()
    return out(row, "content")


@router.delete("/memories/{memory_id}", status_code=204)
async def delete_memory(memory_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    await db.delete(await mine(db, Memory, memory_id, user))
    await db.commit()


@router.delete("/memories", status_code=204)
async def clear_memories(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    await db.execute(delete(Memory).filter_by(user_id=user.id))
    await audit(db, user.id, "memory.cleared")
    await db.commit()


# --- Reminders ---------------------------------------------------------------

@router.get("/reminders")
async def reminders(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    rows = await db.scalars(select(Reminder).where(Reminder.user_id == user.id, Reminder.delivered_at.is_(None)).order_by(Reminder.due_at))
    return [out(r, "text", "due_at") for r in rows]


@router.post("/reminders", status_code=201)
async def add_reminder(body: ReminderIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    try:
        due = parse_local(body.due_at, UserSettings(**user.settings).timezone)
    except ToolError as exc:
        raise HTTPException(422, str(exc)) from exc
    row = Reminder(user_id=user.id, text=body.text, due_at=due)
    db.add(row)
    await db.commit()
    return out(row, "text", "due_at")


@router.delete("/reminders/{reminder_id}", status_code=204)
async def delete_reminder(reminder_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    await db.delete(await mine(db, Reminder, reminder_id, user))
    await db.commit()


# --- Documents ---------------------------------------------------------------

def extract_text(name: str, data: bytes) -> str:
    kind = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if kind == "pdf":
        from pypdf import PdfReader

        return "\n\n".join(page.extract_text() or "" for page in PdfReader(io.BytesIO(data)).pages[:500])
    if kind == "docx":
        from docx import Document as Docx

        doc = Docx(io.BytesIO(data))
        cells = [" | ".join(c.text for c in row.cells) for table in doc.tables for row in table.rows]
        return "\n".join([p.text for p in doc.paragraphs] + cells)
    if kind in ("txt", "md", "csv", "json", "log", "html", "xml"):
        return data.decode("utf-8", "replace")
    raise ValueError("Only PDF, Word (.docx) and text files can be read.")


@router.get("/documents")
async def documents(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    return [out(r, "name") | {"characters": len(r.text)} for r in await listing(db, Document, user)]


@router.post("/documents", status_code=201)
async def upload_document(file: UploadFile, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    limiter.check(f"upload:{user.id}", 30, 600)
    data = await file.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "The file is larger than 15 MB.")
    try:
        text = await asyncio.wait_for(asyncio.to_thread(extract_text, file.filename or "", data), 60)
    except ValueError as exc:
        raise HTTPException(415, str(exc)) from exc
    except Exception as exc:  # noqa: BLE001 - damaged or encrypted files raise many different errors
        raise HTTPException(422, "This file could not be read. It may be damaged or password-protected.") from exc
    text = text.replace("\x00", "").strip()
    if not text:
        raise HTTPException(422, "No text was found. If it is a scan, attach a photo of the page in the chat instead.")
    row = Document(user_id=user.id, name=(file.filename or "file")[-255:], text=text[:2_000_000])
    db.add(row)
    await db.commit()
    return out(row, "name") | {"characters": len(row.text)}


@router.delete("/documents/{document_id}", status_code=204)
async def delete_document(document_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    await db.delete(await mine(db, Document, document_id, user))
    await db.commit()


# --- Computers, messages, calls, audit ----------------------------------------

@router.get("/devices")
async def devices(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    online = hub.agents.get(user.id, {})
    return [out(d, "name", "platform", "permissions", "last_seen_at") | {"online": d.id in online} for d in await listing(db, Device, user)]


@router.post("/devices", status_code=201)
async def add_device(body: DeviceIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Pair a computer. The token is shown this once; only its hash is stored."""
    token = new_token()
    row = Device(user_id=user.id, name=body.name.strip(), token_hash=sha256(token), permissions={})
    db.add(row)
    await audit(db, user.id, "device.paired", body.name)
    await db.commit()
    return {"id": row.id, "name": row.name, "token": token}


@router.delete("/devices/{device_id}", status_code=204)
async def delete_device(device_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    row = await mine(db, Device, device_id, user)
    await audit(db, user.id, "device.removed", row.name)
    await db.delete(row)
    await db.commit()
    if link := hub.agents.get(user.id, {}).get(device_id):
        await link.ws.close(4401)


@router.get("/messages")
async def channel_messages(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    fields = ("channel", "direction", "peer", "peer_name", "body", "status", "error")
    return [out(m, *fields) for m in await listing(db, ChannelMessage, user, 100)]


@router.get("/calls")
async def calls(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    return [call_event(c)["call"] for c in await listing(db, Call, user, 50)]


@router.get("/audit")
async def audit_log(before: int | None = None, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    return [out(a, "event", "detail", "ip") for a in await listing(db, AuditLog, user, 50, before)]
