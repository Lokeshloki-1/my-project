"""Background work: due reminders, and Telegram (long polling, so no public address is needed)."""

import asyncio
import logging
from datetime import datetime, timezone

from sqlalchemy import select

from .api.webhooks import store_incoming
from .brain import Turn, new_conversation, simple_reply
from .config import get_settings
from .db import SessionLocal
from .models import Conversation, Integration, Reminder, Task, User
from .schemas import UserSettings
from .security import limiter
from .services import ai, integrations, telegram
from .services.hub import hub
from .services.integrations import IntegrationError

log = logging.getLogger(__name__)


async def reminders_once() -> None:
    """Deliver due reminders. One that reaches nobody stays due until the user is back."""
    async with SessionLocal() as db:
        due = (await db.scalars(
            select(Reminder).where(Reminder.delivered_at.is_(None), Reminder.due_at <= datetime.now(timezone.utc)).limit(200)
        )).all()
        for r in due:
            reached = await hub.send(r.user_id, {"type": "reminder", "text": r.text, "due_at": r.due_at.isoformat()})
            row = await integrations.find(r.user_id, "telegram")
            if row and row.state.get("owner_chat_id"):
                try:
                    creds = await integrations.credentials(r.user_id, "telegram")
                    await telegram.send(creds["bot_token"], row.state["owner_chat_id"], f"⏰ {r.text}")
                    reached += 1
                except IntegrationError as exc:
                    log.warning("Reminder %s not sent to Telegram: %s", r.id, exc)
            if reached:
                r.delivered_at = datetime.now(timezone.utc)
                await db.commit()


async def reminder_loop() -> None:
    while True:
        try:
            await reminders_once()
        except Exception:  # noqa: BLE001 - keep the loop alive
            log.exception("Reminder check failed")
        await asyncio.sleep(10)


ICONS = {"succeeded": "✅", "unverified": "❔", "failed": "❌", "denied": "🚫", "cancelled": "⏹", "running": "⏳", "awaiting_approval": "✋"}
HELP = "Send me any instruction, in Tamil or English.\n/status – what I did recently\n/new – start a fresh chat\n/stop – stop what I'm doing"


class TelegramBot:
    """Listens to one user's bot. Only the linked owner can give Mark instructions."""

    def __init__(self, user_id: int, token: str):
        self.user_id, self.token = user_id, token
        self.turn: asyncio.Task | None = None
        self.side: set[asyncio.Task] = set()

    async def listen(self) -> None:
        offset = 0
        try:
            while True:
                try:
                    updates = await telegram.call(self.token, "getUpdates", offset=offset, timeout=15, allowed_updates=["message", "callback_query"])
                except IntegrationError as exc:
                    log.warning("Telegram for user %s: %s", self.user_id, exc)
                    await asyncio.sleep(15)
                    continue
                for update in updates:
                    offset = update["update_id"] + 1
                    try:
                        await self.handle(update)
                    except Exception:  # noqa: BLE001 - one bad update must not stop the bot
                        log.exception("Telegram update failed")
        finally:
            if self.turn:
                self.turn.cancel()

    async def say(self, chat_id: str, text: str, buttons=None) -> None:
        await telegram.send(self.token, chat_id, text, buttons)

    async def state(self, **changes) -> dict:
        async with SessionLocal() as db:
            row = await db.scalar(select(Integration).filter_by(user_id=self.user_id, provider="telegram"))
            if changes:
                row.state = {**row.state, **changes}
                await db.commit()
            return row.state

    async def handle(self, update: dict) -> None:
        if query := update.get("callback_query"):
            state = await self.state()
            if str(query["from"]["id"]) == state.get("owner_user_id"):
                question, _, answer = query.get("data", "").partition(":")
                known = hub.answer(self.user_id, question, answer == "yes")
                text = ("Approved" if answer == "yes" else "Declined") if known else "This request has expired."
                await telegram.call(self.token, "answerCallbackQuery", callback_query_id=query["id"], text=text)
            return
        message = update.get("message") or {}
        text, chat, sender = message.get("text", ""), message.get("chat", {}), message.get("from", {})
        if not chat or not sender:
            return
        chat_id, state = str(chat["id"]), await self.state()
        code = state.get("link_code")
        if code and chat["type"] == "private" and text.split() in (["/start", code], ["/link", code]):
            await self.state(owner_chat_id=chat_id, owner_user_id=str(sender["id"]), link_code="")
            await self.say(chat_id, "Linked. " + HELP)
            await hub.send(self.user_id, {"type": "integrations_changed"})
            return
        if chat_id == state.get("owner_chat_id") and str(sender["id"]) == state.get("owner_user_id"):
            await self.from_owner(chat_id, text)
            return
        name = " ".join(filter(None, [sender.get("first_name"), sender.get("last_name")]))
        fresh = await store_incoming(self.user_id, "telegram", chat_id, name, text or "[non-text message]", f"in-{chat_id}-{message['message_id']}")
        if fresh and text and chat["type"] == "private":
            async with SessionLocal() as db:
                user = await db.get(User, self.user_id)
            if UserSettings(**user.settings).telegram_auto_reply and limiter.allow(f"tg:{self.user_id}:{chat_id}", 10, 600):
                task = asyncio.create_task(self.auto_reply(user, chat_id, name, text))
                self.side.add(task)
                task.add_done_callback(self.side.discard)

    async def auto_reply(self, user: User, chat_id: str, name: str, text: str) -> None:
        try:
            await self.say(chat_id, await simple_reply(user, name, text))
        except Exception as exc:  # noqa: BLE001
            log.warning("Telegram auto-reply failed: %s", ai.explain(exc))

    async def from_owner(self, chat_id: str, text: str) -> None:
        command = text.split()[0].lower() if text.strip() else ""
        if command in ("/start", "/help"):
            await self.say(chat_id, HELP)
        elif command == "/status":
            async with SessionLocal() as db:
                rows = (await db.scalars(select(Task).filter_by(user_id=self.user_id).order_by(Task.id.desc()).limit(8))).all()
            await self.say(chat_id, "\n".join(f"{ICONS.get(t.status, '•')} {t.title}: {t.result or t.status}" for t in rows) or "Nothing yet.")
        elif command == "/new":
            await self.state(conversation_id=None)
            await self.say(chat_id, "Fresh chat started.")
        elif command == "/stop":
            if self.turn and not self.turn.done():
                self.turn.cancel()
                await self.say(chat_id, "Stopped.")
            else:
                await self.say(chat_id, "I'm not doing anything right now.")
        elif not text.strip() or command.startswith("/"):
            await self.say(chat_id, "Please send text. " + HELP)
        elif self.turn and not self.turn.done():
            await self.say(chat_id, "I'm still working on your last request. Send /stop to stop it.")
        elif limiter.allow(f"turn:{self.user_id}", 30, 60):
            self.turn = asyncio.create_task(self.answer(chat_id, text))

    async def answer(self, chat_id: str, text: str) -> None:
        state = await self.state()
        async with SessionLocal() as db:
            user = await db.get(User, self.user_id)
            conversation = await db.get(Conversation, state.get("conversation_id") or 0)
        conversation_id = conversation.id if conversation else await new_conversation(self.user_id)
        if not conversation:
            await self.state(conversation_id=conversation_id)

        async def emit(event):
            await hub.send(self.user_id, event)

        async def ask_approval(title, details):
            body = title + "\n\n" + "\n".join(f"{k}: {v}" for k, v in details)
            return await hub.ask(
                self.user_id, lambda qid: self.say(chat_id, body, [("✅ Approve", f"{qid}:yes"), ("🚫 Decline", f"{qid}:no")]),
                get_settings().confirm_timeout_seconds,
            )

        async def open_on_device(url, label):
            # Telegram can't report whether a link was tapped, so ask.
            return await hub.ask(
                self.user_id, lambda qid: self.say(chat_id, f"{label}: {url}\nDid it open?", [("Yes", f"{qid}:yes"), ("No", f"{qid}:no")]), 60,
            )

        try:
            turn = Turn(user, conversation_id, emit=emit, ask_approval=ask_approval, open_on_device=open_on_device)
            reply = await turn.run(text)
            log_lines = "\n".join(f"{ICONS[t['status']]} {t['title']}" for t in turn.done_tasks)
            await self.say(chat_id, "\n\n".join(filter(None, [reply, log_lines])) or "(no reply)")
        except IntegrationError as exc:
            log.warning("Telegram reply failed: %s", exc)


async def telegram_loop() -> None:
    """Keep one listener per connected bot, following changes made on the website."""
    bots: dict[tuple[int, str], asyncio.Task] = {}
    try:
        while True:
            try:
                async with SessionLocal() as db:
                    users = (await db.scalars(select(Integration.user_id).filter_by(provider="telegram"))).all()
                wanted = set()
                for user_id in users:
                    try:
                        wanted.add((user_id, (await integrations.credentials(user_id, "telegram"))["bot_token"]))
                    except IntegrationError:
                        pass  # disconnected a moment ago
                for key in list(bots):
                    if key not in wanted or bots[key].done():
                        bots.pop(key).cancel()
                for key in wanted - bots.keys():
                    bots[key] = asyncio.create_task(TelegramBot(*key).listen())
            except Exception:  # noqa: BLE001 - keep the loop alive
                log.exception("Telegram check failed")
            await asyncio.sleep(5)
    finally:
        for task in bots.values():
            task.cancel()


async def tidy_up_after_restart() -> None:
    """Tasks that were running when the server stopped have an unknown result. Say so."""
    from sqlalchemy import update

    async with SessionLocal() as db:
        await db.execute(
            update(Task).where(Task.status.in_(["running", "awaiting_approval"]))
            .values(status="failed", result="The server restarted, so the result is unknown.", finished_at=datetime.now(timezone.utc))
        )
        await db.commit()
