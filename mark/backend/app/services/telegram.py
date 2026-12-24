"""Telegram Bot API. https://core.telegram.org/bots/api"""

from .http import request


async def call(token: str, method: str, **params):
    data = await request("POST", f"https://api.telegram.org/bot{token}/{method}", service="Telegram", json=params)
    return data["result"]


async def send(token: str, chat_id: str, text: str, buttons: list[tuple[str, str]] | None = None) -> str:
    """Send a message (split at Telegram's 4096-character limit). Returns the last message id."""
    message = {}
    parts = [text[i:i + 4000] for i in range(0, len(text), 4000)] or ["…"]
    for i, part in enumerate(parts):
        extra = {}
        if buttons and i == len(parts) - 1:
            extra["reply_markup"] = {"inline_keyboard": [[{"text": t, "callback_data": d} for t, d in buttons]]}
        message = await call(token, "sendMessage", chat_id=chat_id, text=part, **extra)
    return str(message["message_id"])
