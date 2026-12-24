import asyncio
import json
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from sqlalchemy import select

from app.db import SessionLocal
from app.models import Call, ChannelMessage, Contact, Memory, Message, Reminder, Task, User
from app.services.hub import AgentLink, hub
from app.tools import REGISTRY
from app.workers import TelegramBot, reminders_once

GRAPH = "https://graph.facebook.com/v23.0/1/messages"
WHATSAPP = {"access_token": "t", "phone_number_id": "1", "app_secret": "s", "verify_token": "v"}


@pytest.fixture(autouse=True)
def local(outside):
    outside.route(host="127.0.0.1").pass_through()


def do(*steps):
    return "do " + "; then ".join(f"{name} {json.dumps(args)}" for name, args in steps)


async def add_contact(user_id, **fields):
    async with SessionLocal() as db:
        row = Contact(user_id=user_id, **fields)
        db.add(row)
        await db.commit()
        return row.id


async def test_plain_chat_streams_and_is_saved(mark):
    assert await mark.say("vanakkam") == "You said: vanakkam. That is all."
    assert "".join(e["text"] for e in mark.events if e["type"] == "delta") == "You said: vanakkam. That is all."
    async with SessionLocal() as db:
        assert [m.role for m in await db.scalars(select(Message).order_by(Message.id))] == ["user", "assistant"]


async def test_openai_failure_is_reported(mark):
    assert "rejected the API key" in await mark.say("make openai fail")


async def test_whatsapp_needs_approval_and_waits_for_delivery(mark, connect, outside):
    await connect("whatsapp", **WHATSAPP)
    anand = await add_contact(mark.user_id, name="Anand", phone="+919876543210")
    send = outside.post(GRAPH).respond(json={"messages": [{"id": "wamid.1"}]})
    text = do(("find_contact", {"name": "anand"}), ("send_whatsapp", {"contact_id": anand, "message": "I will call you tomorrow"}))

    mark.approve = False
    assert (await mark.say(text)).startswith("denied:")
    mark.approve = None
    assert "No answer" in await mark.say(text)
    assert not send.called

    mark.approve = True

    async def delivered():
        while True:
            await asyncio.sleep(0.1)
            async with SessionLocal() as db:
                if row := await db.scalar(select(ChannelMessage)):
                    row.status = "delivered"
                    await db.commit()
                    return

    webhook = asyncio.create_task(delivered())
    assert await mark.say(text) == "succeeded: WhatsApp message to Anand: delivered."
    await webhook
    assert mark.cards[-1][1] == {"To": "Anand (+919876543210)", "Message": "I will call you tomorrow"}
    assert json.loads(send.calls.last.request.content)["to"] == "919876543210"


async def test_whatsapp_is_not_called_sent_until_confirmed(mark, connect, outside, monkeypatch):
    from app.tools import comms
    real = comms.delivery
    monkeypatch.setattr(comms, "delivery", lambda ctx, mid: real(ctx, mid, 0.5))
    await connect("whatsapp", **WHATSAPP)
    outside.post(GRAPH).respond(json={"messages": [{"id": "wamid.1"}]})
    assert (await mark.say(do(("send_whatsapp", {"phone": "+919876543210", "message": "hi"})))).startswith("unverified:")


async def test_provider_error_reaches_the_user(mark, connect, outside):
    await connect("whatsapp", **WHATSAPP)
    outside.post(GRAPH).respond(400, json={"error": {"message": "Re-engagement message"}})
    assert "Re-engagement message" in await mark.say(do(("send_whatsapp", {"phone": "+919876543210", "message": "hi"})))
    assert mark.tasks[0]["status"] == "failed"


async def test_not_connected(mark):
    assert "not connected" in await mark.say(do(("send_whatsapp", {"phone": "+919876543210", "message": "hi"})))
    assert "No computer is connected" in await mark.say(do(("take_screenshot", {})))


async def test_bad_arguments_and_switched_off_tools(mark, openai_server):
    assert "Wrong arguments" in await mark.say(do(("set_reminder", {"text": "x"})))
    async with SessionLocal() as db:
        user = await db.get(User, mark.user_id)
        user.settings = {**user.settings, "tools": {**user.settings["tools"], "gmail": False}}
        await db.commit()
    assert "switched off" in await mark.say(do(("list_emails", {})))
    assert "list_emails" not in {t["name"] for t in openai_server.requests[-1]["tools"]}


def test_every_tool_that_reaches_out_or_changes_things_asks_first():
    import inspect
    for name in ("send_email", "send_whatsapp", "send_whatsapp_template", "send_telegram", "start_call", "place_ai_call", "save_contact",
                 "remember", "cancel_reminder", "write_file", "move_file", "delete_file", "create_event", "desktop_input"):
        assert "ctx.approve(" in inspect.getsource(REGISTRY[name].run), name


async def test_stopping_before_and_after_approval(mark, connect, outside):
    await connect("whatsapp", **WHATSAPP)
    sending = asyncio.Event()

    async def slow(request):
        sending.set()
        await asyncio.sleep(0.4)
        return httpx.Response(200, json={"messages": [{"id": "w"}]})

    outside.post(GRAPH).mock(side_effect=slow)
    turn = asyncio.create_task(mark.say(do(("send_whatsapp", {"phone": "+919876543210", "message": "hi"}))))
    await sending.wait()
    turn.cancel()
    await asyncio.gather(turn, return_exceptions=True)
    async with SessionLocal() as db:  # it was already on its way, so the record must not say "cancelled"
        assert (await db.scalar(select(Task))).status == "unverified"
        assert (await db.scalar(select(ChannelMessage))).external_id == "w"


async def test_follow_up_sees_earlier_tool_results(mark, openai_server):
    from app.brain import history
    await mark.say(do(("web_search", {"query": "textile news"})))
    items = await history(mark.turn.conversation_id)
    assert [i.get("type", i.get("role")) for i in items] == ["user", "function_call", "function_call_output", "assistant"]
    assert "Cotton prices rose" in items[2]["output"]


async def test_memory_is_approved_and_used(mark, openai_server):
    await mark.say(do(("remember", {"fact": "Prefers Tamil"})))
    assert "never saved" in await mark.say(do(("remember", {"fact": "My ATM PIN is 1234"})))
    await mark.say("hello")
    assert "Prefers Tamil" in openai_server.requests[-1]["instructions"]
    async with SessionLocal() as db:
        assert len((await db.scalars(select(Memory))).all()) == 1


async def test_opening_without_agent(mark):
    assert "Opened https://www.youtube.com/" in await mark.say(do(("open_website", {"site": "YouTube"})))
    assert mark.urls == ["https://www.youtube.com/"]
    for bad in ("javascript:alert(1)", "file:///etc/passwd", "localhost"):
        assert (await mark.say(do(("open_website", {"site": bad})))).startswith("failed:")
    mark.opened = None
    assert (await mark.say(do(("open_website", {"site": "google"})))) == "failed: The page did not open."


async def test_dialer_never_claims_a_call(mark):
    reply = await mark.say(do(("start_call", {"phone": "+919876543210"})))
    assert reply.startswith("unverified:") and mark.urls == ["tel:+919876543210"]


class FakeAgent:
    def __init__(self, replies):
        self.replies, self.sent = replies, []

    async def send_json(self, message):
        self.sent.append(message)
        self.link.resolve({"id": message["id"], **self.replies.pop(0)})


async def test_risky_click_asks_then_repeats(mark):
    ws = FakeAgent([
        {"ok": True, "result": {"needs_approval": "Click “Buy now”", "fingerprint": "f1", "title": "Shop", "url": "https://shop.test"}},
        {"ok": True, "result": {"label": "Buy now", "title": "Done", "url": "https://shop.test/ok"}},
    ])
    ws.link = AgentLink(ws, 1, "Laptop")
    ws.link.permissions = {"browser": True}
    hub.agents[mark.user_id][1] = ws.link
    try:
        assert (await mark.say(do(("click_page", {"element": 3})))).startswith("succeeded: Clicked “Buy now”")
    finally:
        del hub.agents[mark.user_id]
    assert mark.cards[0][1]["Action"] == "Click “Buy now”"
    assert ws.sent[1]["args"] == {"element": 3, "approved": True, "expect": "f1"}


async def test_google(mark, connect, outside):
    await connect("google", access_token="old", refresh_token="r", expires_at=0)
    outside.post("https://oauth2.googleapis.com/token").respond(json={"access_token": "new", "expires_in": 3600})
    base = "https://gmail.googleapis.com/gmail/v1/users/me/messages"
    outside.get(base).respond(json={"messages": [{"id": "m1"}]})
    headers = [{"name": "From", "value": "Anand"}, {"name": "Subject", "value": "Fabric"}]
    outside.get(f"{base}/m1").respond(json={"id": "m1", "labelIds": ["UNREAD"], "snippet": "hi", "payload": {
        "headers": headers, "mimeType": "multipart/alternative", "parts": [{"mimeType": "text/html", "body": {"data": "PGI-SGVsbG88L2I-"}}]}})
    assert await mark.say(do(("list_emails", {}))) == "succeeded: Found 1 email(s)."
    await mark.say(do(("read_email", {"message_id": "m1"})))
    assert json.loads(mark.tasks[0]["content"])["body"] == "Hello"

    outside.post(f"{base}/send").respond(json={"id": "s1"})
    outside.get(f"{base}/s1").respond(json={"id": "s1", "labelIds": ["SENT"]})
    reply = await mark.say(do(("send_email", {"to": "a@example.com", "subject": "Hi", "body": "Hello"})))
    assert reply.startswith("succeeded: Email sent") and mark.cards[-1][1]["To"] == "a@example.com"

    events = "https://www.googleapis.com/calendar/v3/calendars/primary/events"
    create = outside.post(events).respond(json={"id": "e1", "htmlLink": "https://cal"})
    outside.get(f"{events}/e1").respond(json={"status": "confirmed"})
    assert (await mark.say(do(("create_event", {"title": "Meeting", "start": "2030-05-01T10:00"})))).startswith("succeeded:")
    assert json.loads(create.calls.last.request.content)["start"]["dateTime"] == "2030-05-01T10:00:00+05:30"


async def test_ai_call_reports_only_what_twilio_says(mark, connect, outside, monkeypatch):
    await connect("twilio", account_sid="AC1", auth_token="tok", from_number="+15550001")
    base = "https://api.twilio.com/2010-04-01/Accounts/AC1/Calls"
    start = outside.post(f"{base}.json").respond(201, json={"sid": "CA1"})
    outside.get(f"{base}/CA1.json").mock(side_effect=[httpx.Response(200, json={"status": s}) for s in ("ringing", "no-answer")])
    reply = await mark.say(do(("place_ai_call", {"phone": "+919876543210", "purpose": "Ask about the delivery"})))
    assert reply == "failed: The call to +919876543210 did not go through: no-answer."
    assert b"wss%3A%2F%2Fmark.test" in start.calls.last.request.content
    async with SessionLocal() as db:
        assert (await db.scalar(select(Call))).status == "no-answer"


async def test_reminder_waits_until_someone_can_receive_it(mark, connect, outside):
    async with SessionLocal() as db:
        db.add(Reminder(user_id=mark.user_id, text="Call Anand", due_at=datetime.now(timezone.utc) - timedelta(minutes=1)))
        await db.commit()
    await reminders_once()

    async def delivered():
        async with SessionLocal() as db:
            return (await db.scalar(select(Reminder))).delivered_at is not None

    assert not await delivered()
    row = await connect("telegram", bot_token="1:x")
    async with SessionLocal() as db:
        (await db.merge(row)).state = {"owner_chat_id": "77"}
        await db.commit()
    send = outside.post("https://api.telegram.org/bot1:x/sendMessage").respond(json={"ok": True, "result": {"message_id": 1}})
    await reminders_once()
    await reminders_once()
    assert await delivered() and send.call_count == 1


async def test_telegram_only_obeys_its_owner(mark, connect, outside):
    row = await connect("telegram", bot_token="1:x")
    async with SessionLocal() as db:
        (await db.merge(row)).state = {"link_code": "secret-code"}
        await db.commit()
    said = []

    def send(request):
        said.append(json.loads(request.content))
        return httpx.Response(200, json={"ok": True, "result": {"message_id": len(said)}})

    outside.post("https://api.telegram.org/bot1:x/sendMessage").mock(side_effect=send)
    outside.post("https://api.telegram.org/bot1:x/answerCallbackQuery").respond(json={"ok": True, "result": True})
    bot = TelegramBot(mark.user_id, "1:x")

    def update(text, user, n):
        return {"update_id": n, "message": {"message_id": n, "text": text, "chat": {"id": user, "type": "private"}, "from": {"id": user, "first_name": "P"}}}

    await bot.handle(update("/link wrong", 5, 1))
    await bot.handle(update("/link secret-code", 7, 2))
    assert len(said) == 1 and said[0]["text"].startswith("Linked")
    await bot.handle(update("/link secret-code", 5, 3))  # the code works once
    await bot.handle(update(do(("cancel_reminder", {"reminder_id": 1})), 5, 4))  # a stranger
    assert bot.turn is None and len(said) == 1

    async with SessionLocal() as db:
        db.add(Reminder(user_id=mark.user_id, text="Tea", due_at=datetime(2030, 1, 1, tzinfo=timezone.utc)))
        await db.commit()
    await bot.handle(update(do(("cancel_reminder", {"reminder_id": 1})), 7, 5))
    while len(said) < 2:
        await asyncio.sleep(0.05)
    button = said[1]["reply_markup"]["inline_keyboard"][0][0]["callback_data"]
    await bot.handle({"update_id": 6, "callback_query": {"id": "q", "from": {"id": 5}, "data": button}})  # a stranger presses Approve
    await asyncio.sleep(0.1)
    assert not bot.turn.done()
    await bot.handle({"update_id": 7, "callback_query": {"id": "q", "from": {"id": 7}, "data": button}})
    await bot.turn
    assert "Reminder deleted." in said[-1]["text"]
