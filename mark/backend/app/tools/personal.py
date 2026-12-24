"""Contacts, memory, reminders, documents, web search, Gmail and Calendar."""

import re
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select

from ..db import SessionLocal
from ..models import Contact, Document, Memory, Reminder, Task
from ..services import ai, google
from .base import NoArgs, Result, ToolError, tool


def parse_local(value: str, zone: str) -> datetime:
    try:
        when = datetime.fromisoformat(value)
    except ValueError:
        raise ToolError(f"'{value}' is not a valid date and time.") from None
    return when if when.tzinfo else when.replace(tzinfo=ZoneInfo(zone))


def nice(when: datetime, zone: str) -> str:
    return when.astimezone(ZoneInfo(zone)).strftime("%a %d %b %Y, %I:%M %p")


class FindContact(BaseModel):
    name: str = Field(description="Name or part of a name. Contacts may be saved in Tamil or English letters, so try both.")


@tool("find_contact", "Look up a saved contact. Use before messaging or calling anyone by name.", FindContact, None,
      lambda a: f"Find contact “{a.name}”")
async def find_contact(ctx, a):
    async with SessionLocal() as db:
        rows = (await db.scalars(
            select(Contact).where(Contact.user_id == ctx.user.id, Contact.name.icontains(a.name, autoescape=True)).limit(20)
        )).all()
    if not rows:
        raise ToolError(f"No saved contact matches “{a.name}”. Ask for the number, or to add them on the Contacts page.")
    data = [{
        "contact_id": c.id, "name": c.name, "phone": c.phone, "email": c.email,
        "telegram": bool(c.telegram_chat_id or c.telegram_username), "notes": c.notes,
    } for c in rows]
    return Result(f"Found {len(rows)} contact(s)." + (" Ask which one is meant." if len(rows) > 1 else ""), data=data)


class SaveContact(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    phone: str = Field(default="", description="With country code, e.g. +919876543210")
    email: EmailStr | None = None


@tool("save_contact", "Save a new contact the user dictated.", SaveContact, None, lambda a: f"Save contact {a.name}")
async def save_contact(ctx, a):
    from ..schemas import ContactIn

    try:
        clean = ContactIn(name=a.name, phone=a.phone, email=a.email or "")
    except ValueError:
        raise ToolError("The phone number needs its country code, for example +919876543210.") from None
    if not clean.phone and not clean.email:
        raise ToolError("A phone number or email address is needed.")
    await ctx.approve("Save this contact?", [("Name", clean.name), ("Phone", clean.phone or "—"), ("Email", clean.email or "—")])
    async with SessionLocal() as db:
        db.add(Contact(user_id=ctx.user.id, **clean.model_dump()))
        await db.commit()
    return Result(f"Saved {clean.name}.")


class Remember(BaseModel):
    fact: str = Field(max_length=500, description="One short fact or preference, e.g. 'Prefers replies in Tamil'")


@tool("remember", "Save a lasting fact or preference about the user. The user must approve it.", Remember, None,
      lambda a: "Remember a preference")
async def remember(ctx, a):
    if not ctx.settings.memory_enabled:
        raise ToolError("Memory is switched off in Memory Settings.")
    if re.search(r"password|passcode|\botp\b|\bcvv\b|\bpin\b", a.fact, re.I):
        raise ToolError("Passwords, PINs and codes are never saved in memory.")
    await ctx.approve("Should I remember this?", [("Memory", a.fact)])
    async with SessionLocal() as db:
        db.add(Memory(user_id=ctx.user.id, content=a.fact))
        await db.commit()
    return Result("Saved to memory.")


class SetReminder(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    at: str = Field(description="Local date and time, ISO format, e.g. 2026-05-01T09:00")


@tool("set_reminder", "Set a reminder for the user.", SetReminder, "reminders", lambda a: f"Set reminder: {a.text}")
async def set_reminder(ctx, a):
    when = parse_local(a.at, ctx.settings.timezone)
    if when <= datetime.now(timezone.utc):
        raise ToolError("That time has already passed.")
    async with SessionLocal() as db:
        db.add(Reminder(user_id=ctx.user.id, text=a.text, due_at=when))
        await db.commit()
    return Result(f"Reminder set for {nice(when, ctx.settings.timezone)}.")


@tool("list_reminders", "List upcoming reminders.", NoArgs, "reminders", lambda a: "List reminders")
async def list_reminders(ctx, a):
    async with SessionLocal() as db:
        rows = (await db.scalars(
            select(Reminder).where(Reminder.user_id == ctx.user.id, Reminder.delivered_at.is_(None)).order_by(Reminder.due_at).limit(50)
        )).all()
    return Result(f"{len(rows)} upcoming reminder(s).",
                  data=[{"id": r.id, "text": r.text, "at": nice(r.due_at, ctx.settings.timezone)} for r in rows])


class CancelReminder(BaseModel):
    reminder_id: int


@tool("cancel_reminder", "Delete a reminder. Get its id from list_reminders.", CancelReminder, "reminders", lambda a: "Cancel a reminder")
async def cancel_reminder(ctx, a):
    async with SessionLocal() as db:
        row = await db.get(Reminder, a.reminder_id)
        if not row or row.user_id != ctx.user.id:
            raise ToolError("That reminder does not exist.")
        await ctx.approve("Delete this reminder?", [("Reminder", row.text), ("Time", nice(row.due_at, ctx.settings.timezone))])
        await db.delete(row)
        await db.commit()
    return Result("Reminder deleted.")


@tool("recent_tasks", "What Mark did recently, with the true result of each action.", NoArgs, None, lambda a: "Check task history")
async def recent_tasks(ctx, a):
    async with SessionLocal() as db:
        rows = (await db.scalars(
            select(Task).where(Task.user_id == ctx.user.id, Task.tool != "recent_tasks").order_by(Task.id.desc()).limit(15)
        )).all()
    return Result(f"{len(rows)} recent task(s).", data=[
        {"task": t.title, "status": t.status, "result": t.result[:200], "at": nice(t.created_at, ctx.settings.timezone)} for t in rows
    ])


class Search(BaseModel):
    query: str = Field(min_length=2, max_length=1000, description="A full question, or a URL plus what to find out about it")


@tool("web_search", "Research the live web and get an answer with sources. Use for news, facts and explaining a public web page. "
      "This does not open anything on the user's screen.", Search, "web_search", lambda a: f"Search the web: {a.query}")
async def web_search(ctx, a):
    try:
        answer, sources = await ai.web_search(a.query)
    except Exception as exc:  # noqa: BLE001 - turned into a readable failure
        raise ToolError(ai.explain(exc)) from exc
    return Result(f"Searched the web and found {len(sources)} source(s).", data={"answer": answer, "sources": sources})


@tool("list_documents", "List files the user uploaded to Mark.", NoArgs, "files", lambda a: "List uploaded documents")
async def list_documents(ctx, a):
    async with SessionLocal() as db:
        rows = (await db.execute(
            select(Document.id, Document.name).where(Document.user_id == ctx.user.id).order_by(Document.id.desc()).limit(50)
        )).all()
    return Result(f"{len(rows)} document(s).", data=[{"document_id": r.id, "name": r.name} for r in rows])


PAGE = 40_000


class ReadDocument(BaseModel):
    document_id: int
    part: int = Field(default=1, ge=1, description="Long documents come in parts")


@tool("read_document", "Read an uploaded document, to summarise it or answer questions.", ReadDocument, "files", lambda a: "Read a document")
async def read_document(ctx, a):
    async with SessionLocal() as db:
        row = await db.scalar(select(Document).where(Document.id == a.document_id, Document.user_id == ctx.user.id))
    if not row:
        raise ToolError("That document does not exist.")
    parts = max(1, -(-len(row.text) // PAGE))
    if a.part > parts:
        raise ToolError(f"The document has only {parts} part(s).")
    return Result(f"Read “{row.name}”, part {a.part} of {parts}.", data=row.text[(a.part - 1) * PAGE:a.part * PAGE])


# --- Gmail ------------------------------------------------------------------

class ListEmails(BaseModel):
    query: str = Field(default="in:inbox", description="Gmail search, e.g. 'in:inbox is:unread' or 'from:anand newer_than:7d'")
    limit: int = Field(default=5, ge=1, le=15)


@tool("list_emails", "List Gmail messages, newest first.", ListEmails, "gmail", lambda a: "Check Gmail")
async def list_emails(ctx, a):
    rows = await google.list_emails(ctx.user.id, a.query, a.limit)
    return Result(f"Found {len(rows)} email(s).", data=rows)


class ReadEmail(BaseModel):
    message_id: str = Field(pattern=r"^\w+$")


@tool("read_email", "Read one Gmail message in full.", ReadEmail, "gmail", lambda a: "Read an email")
async def read_email(ctx, a):
    mail = await google.read_email(ctx.user.id, a.message_id)
    cut = len(mail["body"]) > PAGE
    mail["body"] = mail["body"][:PAGE]
    return Result("Read the email." + (" It is very long; only the first part is included." if cut else ""), data=mail)


class WriteEmail(BaseModel):
    to: EmailStr
    subject: str = Field(max_length=300)
    body: str = Field(min_length=1, max_length=20_000)


@tool("draft_email", "Save an email as a Gmail draft without sending it.", WriteEmail, "gmail", lambda a: f"Draft email to {a.to}")
async def draft_email(ctx, a):
    await google.create_draft(ctx.user.id, a.to, a.subject, a.body)
    return Result(f"Draft to {a.to} saved in Gmail. It has not been sent.")


@tool("send_email", "Send an email from the user's Gmail. The user approves it first.", WriteEmail, "gmail", lambda a: f"Send email to {a.to}")
async def send_email(ctx, a):
    await ctx.approve("Send this email?", [("To", a.to), ("Subject", a.subject), ("Message", a.body)])
    if await google.send_email(ctx.user.id, a.to, a.subject, a.body):
        return Result(f"Email sent to {a.to}. Gmail shows it in Sent.")
    return Result("Gmail accepted the email, but I could not confirm it in Sent.", "unverified")


# --- Calendar ---------------------------------------------------------------

class ListEvents(BaseModel):
    start: str = Field(description="Local date and time, ISO format")
    end: str = Field(description="Local date and time, ISO format")


@tool("list_events", "List Google Calendar events between two times.", ListEvents, "calendar", lambda a: "Check calendar")
async def list_events(ctx, a):
    start, end = (parse_local(v, ctx.settings.timezone) for v in (a.start, a.end))
    rows = await google.list_events(ctx.user.id, start.isoformat(), end.isoformat())
    return Result(f"{len(rows)} event(s).", data=rows)


class CreateEvent(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    start: str = Field(description="Local date and time, ISO format, e.g. 2026-05-01T10:00")
    duration_minutes: int = Field(default=60, ge=5, le=1440)
    location: str = ""
    description: str = ""
    attendees: list[EmailStr] = Field(default=[], max_length=50, description="They will be emailed an invitation")


@tool("create_event", "Create a Google Calendar event or meeting. If the time was not given, ask first.", CreateEvent, "calendar",
      lambda a: f"Create event: {a.title}")
async def create_event(ctx, a):
    zone = ctx.settings.timezone
    start = parse_local(a.start, zone)
    end = start + timedelta(minutes=a.duration_minutes)
    if ctx.settings.confirm_calendar or a.attendees:  # invitations are messages, so they always ask
        await ctx.approve("Create this event?", [
            ("Title", a.title), ("When", f"{nice(start, zone)} ({a.duration_minutes} min)"), ("Where", a.location or "—"),
            ("Invite", ", ".join(a.attendees) or "nobody"),
        ])
    link, verified = await google.create_event(
        ctx.user.id, a.title, start.isoformat(), end.isoformat(), zone, a.location, a.description, list(a.attendees)
    )
    text = f"“{a.title}” is in the calendar for {nice(start, zone)}."
    if verified:
        return Result(text, data={"link": link})
    return Result("Google accepted the event, but I could not read it back to confirm.", "unverified", {"link": link})
