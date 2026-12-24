"""WhatsApp, Telegram and calls. Everything that reaches another person asks for approval first."""

import asyncio
import re
from urllib.parse import quote

from pydantic import BaseModel, Field
from sqlalchemy import select

from ..db import SessionLocal
from ..models import Call, ChannelMessage, Contact
from ..security import new_token
from ..services import integrations, telegram, twilio, whatsapp
from ..services.calls import call_event
from ..services.hub import hub
from .base import Context, Result, ToolError, tool


class Person(BaseModel):
    contact_id: int | None = Field(default=None, description="From find_contact. Preferred.")
    phone: str | None = Field(default=None, description="Only if the user dictated a number. With country code, e.g. +919876543210")


async def contact(ctx: Context, contact_id: int) -> Contact:
    async with SessionLocal() as db:
        row = await db.scalar(select(Contact).where(Contact.id == contact_id, Contact.user_id == ctx.user.id))
    if not row:
        raise ToolError("That contact does not exist. Use find_contact first.")
    return row


async def phone_of(ctx: Context, a: Person) -> tuple[str, str]:
    """(name, E.164 number)"""
    if a.contact_id is not None:
        row = await contact(ctx, a.contact_id)
        if not row.phone:
            raise ToolError(f"{row.name} has no phone number saved.")
        return row.name, row.phone
    number = re.sub(r"[\s()\-.]", "", a.phone or "")
    if not re.fullmatch(r"\+[1-9]\d{7,14}", number):
        raise ToolError("A saved contact, or a full number with country code, is needed.")
    return number, number


async def record(ctx: Context, channel: str, peer: str, name: str, body: str, external_id: str, status: str) -> None:
    async with SessionLocal() as db:
        db.add(ChannelMessage(user_id=ctx.user.id, channel=channel, direction="out", peer=peer, peer_name=name,
                              body=body, external_id=external_id, status=status))
        await db.commit()


class SendWhatsApp(Person):
    message: str = Field(min_length=1, max_length=4096, description="The exact words to send")


async def delivery(ctx: Context, external_id: str, seconds: float = 6) -> ChannelMessage:
    """Wait briefly for WhatsApp's delivery webhook."""
    row = None
    for _ in range(int(seconds * 2)):
        async with SessionLocal() as db:
            row = await db.scalar(select(ChannelMessage).filter_by(user_id=ctx.user.id, channel="whatsapp", external_id=external_id))
        if row.status != "accepted":
            break
        await asyncio.sleep(0.5)
    return row


async def whatsapp_result(ctx: Context, name: str, message_id: str) -> Result:
    row = await delivery(ctx, message_id)
    if row.status == "failed":
        raise ToolError(f"WhatsApp could not deliver the message to {name}: {row.error or 'no reason given'}")
    if row.status == "accepted":
        return Result(f"WhatsApp accepted the message to {name}, but has not confirmed delivery yet.", "unverified")
    return Result(f"WhatsApp message to {name}: {row.status}.")


@tool("send_whatsapp", "Send a WhatsApp message from the user's connected WhatsApp Business number. The user approves it first. "
      "WhatsApp only allows free text within 24 hours of the person's last message; otherwise use send_whatsapp_template.",
      SendWhatsApp, "whatsapp", lambda a: "Send a WhatsApp message")
async def send_whatsapp(ctx, a):
    creds = await integrations.credentials(ctx.user.id, "whatsapp")
    name, number = await phone_of(ctx, a)
    await ctx.approve("Send this WhatsApp message?", [("To", f"{name} ({number})"), ("Message", a.message)])
    message_id = await whatsapp.send_text(creds, number, a.message)
    await record(ctx, "whatsapp", number, name, a.message, message_id, "accepted")
    return await whatsapp_result(ctx, name, message_id)


class SendTemplate(Person):
    template: str = Field(pattern=r"^[a-z0-9_]+$", description="Name of a template approved in WhatsApp Manager")
    language: str = Field(default="en", description="Template language code, e.g. en, en_US, ta")
    values: list[str] = Field(default=[], description="Values for {{1}}, {{2}}… in order")


@tool("send_whatsapp_template", "Send a pre-approved WhatsApp template, needed when the person has not written in the last 24 hours. "
      "Ask the user for the template name if you don't know it.", SendTemplate, "whatsapp", lambda a: "Send a WhatsApp template")
async def send_whatsapp_template(ctx, a):
    creds = await integrations.credentials(ctx.user.id, "whatsapp")
    name, number = await phone_of(ctx, a)
    await ctx.approve("Send this WhatsApp template?", [
        ("To", f"{name} ({number})"), ("Template", f"{a.template} ({a.language})"), ("Values", ", ".join(a.values) or "—"),
    ])
    message_id = await whatsapp.send_template(creds, number, a.template, a.language, a.values)
    await record(ctx, "whatsapp", number, name, f"[template {a.template}] {', '.join(a.values)}", message_id, "accepted")
    return await whatsapp_result(ctx, name, message_id)


class SendTelegram(BaseModel):
    contact_id: int = Field(description="From find_contact")
    message: str = Field(min_length=1, max_length=4096)


@tool("send_telegram", "Send a Telegram message from the user's bot. The user approves it first. "
      "A bot can only write to people who have messaged it before.", SendTelegram, "telegram", lambda a: "Send a Telegram message")
async def send_telegram(ctx, a):
    creds = await integrations.credentials(ctx.user.id, "telegram")
    person = await contact(ctx, a.contact_id)
    if not person.telegram_chat_id:
        raise ToolError(f"{person.name} has no Telegram chat ID. They must message your bot once; then copy their ID from "
                        "Connected Applications into the contact.")
    await ctx.approve("Send this Telegram message?", [("To", person.name), ("Message", a.message)])
    message_id = await telegram.send(creds["bot_token"], person.telegram_chat_id, a.message)
    await record(ctx, "telegram", person.telegram_chat_id, person.name, a.message, f"out-{message_id}", "sent")
    return Result(f"Telegram message sent to {person.name}.")


class ReadMessages(BaseModel):
    channel: str = Field(pattern="^(whatsapp|telegram)$")
    limit: int = Field(default=10, ge=1, le=50)


@tool("read_messages", "Read recent messages sent to or from the user's WhatsApp Business number or Telegram bot. "
      "This is not their personal WhatsApp or Telegram.", ReadMessages, None, lambda a: f"Read {a.channel.title()} messages")
async def read_messages(ctx, a):
    if not getattr(ctx.settings.tools, a.channel):
        raise ToolError(f"{a.channel.title()} is switched off in Automation Settings.")
    async with SessionLocal() as db:
        rows = (await db.scalars(select(ChannelMessage).filter_by(user_id=ctx.user.id, channel=a.channel)
                                 .order_by(ChannelMessage.id.desc()).limit(a.limit))).all()
    return Result(f"{len(rows)} message(s).", data=[{
        "direction": m.direction, "person": m.peer_name or m.peer, "text": m.body, "status": m.status, "at": m.created_at.isoformat(),
    } for m in rows])


# --- Calls ------------------------------------------------------------------

class StartCall(Person):
    app: str = Field(default="phone", pattern="^(phone|whatsapp|telegram)$")


@tool("start_call", "Get ready for the USER to talk to someone: opens the phone dialer, WhatsApp chat or Telegram chat on their device. "
      "The user presses the call button themselves, so never say the call was placed.", StartCall, "calls",
      lambda a: f"Open {a.app} to call")
async def start_call(ctx, a):
    if a.app == "telegram":
        if a.contact_id is None:
            raise ToolError("A saved contact with a Telegram username is needed.")
        person = await contact(ctx, a.contact_id)
        if not person.telegram_username:
            raise ToolError(f"{person.name} has no Telegram username saved.")
        name, where, url = person.name, f"@{person.telegram_username}", f"https://t.me/{person.telegram_username}"
    else:
        name, where = await phone_of(ctx, a)
        url = f"tel:{where}" if a.app == "phone" else f"https://wa.me/{quote(where.lstrip('+'))}"
    label = {"phone": "phone dialer", "whatsapp": "WhatsApp chat", "telegram": "Telegram chat"}[a.app]
    await ctx.approve(f"Open the {label} to call?", [("Person", name), ("Number" if a.app != "telegram" else "Username", where)])
    if not await ctx.open_on_device(url, f"Call {name}"):
        raise ToolError(f"The {label} did not open.")
    return Result(f"I opened the {label} for {name}. Press the call button there; I can't see whether the call is placed.", "unverified")


class AICall(Person):
    purpose: str = Field(min_length=5, max_length=1000, description="What Mark should say or find out on the call")


@tool("place_ai_call", "Mark phones someone and talks to them himself, through Twilio. Use only when the user wants Mark to do the talking.",
      AICall, "calls", lambda a: "Place an AI phone call")
async def place_ai_call(ctx, a):
    creds = await integrations.credentials(ctx.user.id, "twilio")
    name, number = await phone_of(ctx, a)
    await ctx.approve("Let Mark place this call?", [("To", f"{name} ({number})"), ("Purpose", a.purpose), ("Note", "Mark will say he is an AI. Call charges apply.")])
    row = await integrations.find(ctx.user.id, "twilio")
    async with SessionLocal() as db:
        call = Call(user_id=ctx.user.id, direction="out", peer=number, peer_name=name, purpose=a.purpose, stream_token=new_token())
        db.add(call)
        await db.commit()
        try:
            call.sid = await twilio.start_call(creds, number, call.stream_token, row.webhook_id)
        except integrations.IntegrationError:
            call.status = "failed"
            await db.commit()
            raise
        await db.commit()
        for _ in range(45):  # until answered or over; Twilio is asked directly, so this works even if a webhook is lost
            await asyncio.sleep(1)
            status = await twilio.call_status(creds, call.sid)
            if status != call.status:
                call.status = status
                await db.commit()
                await hub.send(ctx.user.id, call_event(call))
            if status == "in-progress":
                return Result(f"{name} answered and the call is in progress. The transcript will be in Connected Applications.")
            if status == "completed":
                return Result(f"The call to {name} was answered and has ended.")
            if status in twilio.FINAL:
                raise ToolError(f"The call to {name} did not go through: {status}.")
    return Result(f"The call to {name} is {call.status}; nobody has answered yet.", "unverified")
