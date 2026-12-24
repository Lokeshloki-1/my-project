import re
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

FEMALE_VOICES = ("marin", "coral", "sage", "shimmer")
MALE_VOICES = ("cedar", "ash", "echo", "verse")
Voice = Literal["marin", "coral", "sage", "shimmer", "cedar", "ash", "echo", "verse"]


class ToolGroups(BaseModel):
    """Which abilities Mark may use at all."""

    web_search: bool = True
    desktop_browser: bool = True
    desktop_apps: bool = True
    desktop_input: bool = True
    screenshots: bool = True
    files: bool = True
    gmail: bool = True
    calendar: bool = True
    whatsapp: bool = True
    telegram: bool = True
    calls: bool = True
    reminders: bool = True


class UserSettings(BaseModel):
    voice: Voice = "marin"
    language: Literal["auto", "ta", "en", "tanglish"] = "auto"
    speak_replies: bool = True
    timezone: str = "Asia/Kolkata"
    memory_enabled: bool = True
    # Sending, calling and deleting always ask. These are the only prompts that can be switched off.
    confirm_calendar: bool = True
    confirm_desktop_input: bool = True
    telegram_auto_reply: bool = False
    answer_ai_calls: bool = False
    tools: ToolGroups = Field(default_factory=ToolGroups)

    @field_validator("timezone")
    @classmethod
    def _known_zone(cls, value):
        try:
            ZoneInfo(value)
        except Exception as exc:
            raise ValueError("Unknown time zone") from exc
        return value


class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(min_length=10, max_length=200)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=200)


class RefreshIn(BaseModel):
    refresh_token: str = Field(max_length=100)


class PasswordIn(BaseModel):
    current_password: str = Field(max_length=200)
    new_password: str = Field(min_length=10, max_length=200)


class ProfileIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)


class ContactIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    phone: str = ""
    email: EmailStr | Literal[""] = ""
    telegram_username: str = Field(default="", max_length=64)
    telegram_chat_id: str = Field(default="", pattern=r"^-?\d*$", max_length=32)
    notes: str = Field(default="", max_length=2000)

    @field_validator("phone")
    @classmethod
    def _e164(cls, value):
        value = re.sub(r"[\s()\-.]", "", value)
        if value and not re.fullmatch(r"\+[1-9]\d{7,14}", value):
            raise ValueError("Use the full number with country code, for example +919876543210")
        return value

    @field_validator("telegram_username")
    @classmethod
    def _username(cls, value):
        value = value.strip().lstrip("@")
        if value and not re.fullmatch(r"\w{4,64}", value):
            raise ValueError("Not a valid Telegram username")
        return value


class MemoryIn(BaseModel):
    content: str = Field(min_length=1, max_length=500)


class ReminderIn(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    due_at: str


class DeviceIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)


class SpeakIn(BaseModel):
    text: str = Field(min_length=1, max_length=4000)


class WhatsAppIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    access_token: str = Field(min_length=10)
    phone_number_id: str = Field(pattern=r"^\d+$")
    app_secret: str = Field(min_length=10)


class TelegramIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    bot_token: str = Field(pattern=r"^\d+:[\w-]{20,}$")


class TwilioIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    account_sid: str = Field(pattern=r"^AC[0-9a-fA-F]{32}$")
    auth_token: str = Field(min_length=16)
    from_number: str = Field(pattern=r"^\+[1-9]\d{7,14}$")
