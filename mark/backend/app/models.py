from datetime import datetime

from sqlalchemy import JSON, DateTime, ForeignKey, Index, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base

TS = DateTime(timezone=True)


def owner():
    return mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)


def created():
    return mapped_column(TS, server_default=func.now(), index=True)


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    name: Mapped[str] = mapped_column(String(100))
    password_hash: Mapped[str] = mapped_column(String(255))
    settings: Mapped[dict] = mapped_column(JSON, default=dict)  # see schemas.UserSettings
    created_at: Mapped[datetime] = created()


class LoginSession(Base):
    """A signed-in browser. Holds only a hash of the refresh token."""

    __tablename__ = "login_sessions"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = owner()
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    user_agent: Mapped[str] = mapped_column(String(300), default="")
    created_at: Mapped[datetime] = created()
    last_used_at: Mapped[datetime] = mapped_column(TS, server_default=func.now())
    expires_at: Mapped[datetime] = mapped_column(TS)


class Conversation(Base):
    __tablename__ = "conversations"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = owner()
    title: Mapped[str] = mapped_column(String(120), default="New chat")
    created_at: Mapped[datetime] = created()
    updated_at: Mapped[datetime] = mapped_column(TS, server_default=func.now(), onupdate=func.now())


class Message(Base):
    __tablename__ = "messages"
    id: Mapped[int] = mapped_column(primary_key=True)
    conversation_id: Mapped[int] = mapped_column(ForeignKey("conversations.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(10))  # user | assistant
    content: Mapped[str] = mapped_column(Text)
    tasks: Mapped[list] = mapped_column(JSON, default=list)  # what the tools really did in this turn
    created_at: Mapped[datetime] = created()


class Task(Base):
    """One tool call. status: running | awaiting_approval | succeeded | unverified | failed | denied | cancelled"""

    __tablename__ = "tasks"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = owner()
    conversation_id: Mapped[int | None] = mapped_column(ForeignKey("conversations.id", ondelete="SET NULL"), index=True)
    tool: Mapped[str] = mapped_column(String(60))
    title: Mapped[str] = mapped_column(String(300))
    arguments: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(20), default="running", index=True)
    result: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = created()
    finished_at: Mapped[datetime | None] = mapped_column(TS)


class Contact(Base):
    __tablename__ = "contacts"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = owner()
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(20), default="")  # E.164, e.g. +919876543210
    email: Mapped[str] = mapped_column(String(254), default="")
    telegram_username: Mapped[str] = mapped_column(String(64), default="")
    telegram_chat_id: Mapped[str] = mapped_column(String(32), default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = created()


class Memory(Base):
    __tablename__ = "memories"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = owner()
    content: Mapped[str] = mapped_column(String(500))
    created_at: Mapped[datetime] = created()


class Integration(Base):
    """A connected app. Credentials are encrypted and are never sent to the browser."""

    __tablename__ = "integrations"
    __table_args__ = (UniqueConstraint("user_id", "provider"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = owner()
    provider: Mapped[str] = mapped_column(String(20))  # google | whatsapp | telegram | twilio
    secret: Mapped[str] = mapped_column(Text)
    account: Mapped[str] = mapped_column(String(200), default="")
    webhook_id: Mapped[str] = mapped_column(String(43), unique=True)
    state: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = created()


class ChannelMessage(Base):
    """A WhatsApp or Telegram message, in or out."""

    __tablename__ = "channel_messages"
    __table_args__ = (UniqueConstraint("user_id", "channel", "external_id"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = owner()
    channel: Mapped[str] = mapped_column(String(10))
    direction: Mapped[str] = mapped_column(String(3))  # in | out
    peer: Mapped[str] = mapped_column(String(64))
    peer_name: Mapped[str] = mapped_column(String(120), default="")
    body: Mapped[str] = mapped_column(Text)
    external_id: Mapped[str] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(String(20), default="")
    error: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = created()


class Call(Base):
    """An AI phone call through Twilio. status is only ever what Twilio reports."""

    __tablename__ = "calls"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = owner()
    direction: Mapped[str] = mapped_column(String(3))
    peer: Mapped[str] = mapped_column(String(20))
    peer_name: Mapped[str] = mapped_column(String(120), default="")
    purpose: Mapped[str] = mapped_column(Text, default="")
    sid: Mapped[str | None] = mapped_column(String(64), unique=True)
    stream_token: Mapped[str] = mapped_column(String(43), unique=True)
    status: Mapped[str] = mapped_column(String(20), default="requested")
    transcript: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = created()


class Reminder(Base):
    __tablename__ = "reminders"
    __table_args__ = (Index("ix_reminders_due", "delivered_at", "due_at"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = owner()
    text: Mapped[str] = mapped_column(String(500))
    due_at: Mapped[datetime] = mapped_column(TS)
    delivered_at: Mapped[datetime | None] = mapped_column(TS)
    created_at: Mapped[datetime] = created()


class Document(Base):
    """Text taken from an uploaded file. The original file is not kept."""

    __tablename__ = "documents"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = owner()
    name: Mapped[str] = mapped_column(String(255))
    text: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = created()


class Device(Base):
    """A paired computer running the desktop agent."""

    __tablename__ = "devices"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = owner()
    name: Mapped[str] = mapped_column(String(100))
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    platform: Mapped[str] = mapped_column(String(100), default="")
    permissions: Mapped[dict] = mapped_column(JSON, default=dict)  # last reported by the agent; the agent enforces them
    last_seen_at: Mapped[datetime | None] = mapped_column(TS)
    created_at: Mapped[datetime] = created()


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    event: Mapped[str] = mapped_column(String(60))
    detail: Mapped[str] = mapped_column(String(500), default="")
    ip: Mapped[str] = mapped_column(String(64), default="")
    created_at: Mapped[datetime] = created()


