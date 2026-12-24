import hashlib
import hmac
import io
import json

from sqlalchemy import select

from app.config import get_settings
from app.db import SessionLocal
from app.models import ChannelMessage, Integration, User
from app.services import twilio

from .conftest import register


async def test_register_login_refresh_logout(api):
    data, headers = await register(api)
    assert (await api.get("/auth/me", headers=headers)).json()["email"] == "a@example.com"
    assert (await api.post("/auth/login", json={"email": "a@example.com", "password": "wrong"})).status_code == 401
    assert (await api.post("/auth/login", json={"email": "A@Example.com", "password": "correct horse"})).status_code == 200
    fresh = await api.post("/auth/refresh", json={"refresh_token": data["refresh_token"]})
    assert fresh.status_code == 200
    assert (await api.post("/auth/logout", headers=headers)).status_code == 204
    # Signing out ends both tokens at once
    assert (await api.get("/auth/me", headers=headers)).status_code == 401
    assert (await api.post("/auth/refresh", json={"refresh_token": data["refresh_token"]})).status_code == 401


async def test_registration_closes_after_first_user(api, monkeypatch):
    monkeypatch.setattr(get_settings(), "allow_registration", False)
    assert (await api.get("/auth/status")).json() == {"registration_open": True}
    await register(api)
    res = await api.post("/auth/register", json={"name": "B", "email": "b@example.com", "password": "correct horse"})
    assert res.status_code == 403


async def test_login_is_rate_limited(api):
    codes = [(await api.post("/auth/login", json={"email": "x@example.com", "password": "no"})).status_code for _ in range(9)]
    assert codes[-1] == 429


async def test_password_change_signs_out_other_browsers(api, signed_in):
    other = (await api.post("/auth/login", json={"email": "a@example.com", "password": "correct horse"})).json()
    assert (await api.post("/auth/password", json={"current_password": "bad", "new_password": "a new password"})).status_code == 400
    assert (await api.post("/auth/password", json={"current_password": "correct horse", "new_password": "a new password"})).status_code == 204
    assert (await api.get("/auth/me")).status_code == 200
    assert (await api.get("/auth/me", headers={"Authorization": f"Bearer {other['access_token']}"})).status_code == 401


async def test_everything_needs_sign_in(api):
    for path in ("conversations", "tasks", "contacts", "memories", "reminders", "documents", "devices", "messages", "calls", "audit", "integrations"):
        assert (await api.get(f"/{path}")).status_code == 401, path


async def test_users_cannot_reach_each_others_data(api, signed_in):
    contact = (await api.post("/contacts", json={"name": "Anand", "phone": "+91 98765 43210"})).json()
    assert contact["phone"] == "+919876543210"
    memory = (await api.post("/memories", json={"content": "Likes tea"})).json()
    _, other = await register(api, "b@example.com")
    assert (await api.get("/contacts", headers=other)).json() == []
    assert (await api.put(f"/contacts/{contact['id']}", json={"name": "X"}, headers=other)).status_code == 404
    assert (await api.delete(f"/contacts/{contact['id']}", headers=other)).status_code == 404
    assert (await api.delete(f"/memories/{memory['id']}", headers=other)).status_code == 404


async def test_contact_needs_country_code(api, signed_in):
    assert (await api.post("/contacts", json={"name": "Anand", "phone": "9876543210"})).status_code == 422


async def test_settings_are_validated(api, signed_in):
    settings = signed_in["user"]["settings"]
    assert (await api.put("/auth/settings", json=settings | {"voice": "cedar", "language": "ta"})).json()["settings"]["voice"] == "cedar"
    assert (await api.put("/auth/settings", json=settings | {"timezone": "Mars/Base"})).status_code == 422


async def test_documents(api, signed_in):
    from docx import Document

    buffer = io.BytesIO()
    doc = Document()
    doc.add_paragraph("Order 500 metres of cotton")
    doc.save(buffer)
    res = await api.post("/documents", files={"file": ("order.docx", buffer.getvalue())})
    assert res.status_code == 201 and res.json()["characters"] == 26
    assert (await api.post("/documents", files={"file": ("a.exe", b"MZ")})).status_code == 415
    assert (await api.post("/documents", files={"file": ("a.pdf", b"broken")})).status_code == 422


async def test_voice(api, signed_in, openai_server):
    res = await api.post("/voice/transcribe", files={"file": ("a.webm", b"audio", "audio/webm;codecs=opus")})
    assert res.json() == {"text": "open youtube"}
    res = await api.post("/voice/speak", json={"text": "வணக்கம்"})
    assert res.headers["content-type"] == "audio/pcm" and len(res.content) == 48000
    sent = openai_server.requests[-1]
    assert sent["model"] == "gpt-realtime-2.1-mini" and sent["realtime"][0]["session"]["audio"]["output"]["voice"] == "marin"
    assert (await api.post("/voice/transcribe", files={"file": ("a.txt", b"x", "text/plain")})).status_code == 415


async def test_secrets_are_encrypted_and_never_returned(api, signed_in, outside):
    outside.get("https://graph.facebook.com/v23.0/12345").respond(json={"verified_name": "Loom", "display_phone_number": "+91 1"})
    body = {"access_token": "EAAG-very-secret", "phone_number_id": "12345", "app_secret": "app-secret-123"}
    assert (await api.put("/integrations/whatsapp", json=body)).status_code == 200
    page = (await api.get("/integrations")).text
    assert "very-secret" not in page and "app-secret" not in page and '"connected":true' in page
    async with SessionLocal() as db:
        assert "very-secret" not in (await db.scalar(select(Integration))).secret


async def test_wrong_credentials_are_not_saved(api, signed_in, outside):
    outside.get("https://graph.facebook.com/v23.0/12345").respond(401, json={"error": {"message": "Invalid OAuth access token"}})
    res = await api.put("/integrations/whatsapp", json={"access_token": "EAAG-very-secret", "phone_number_id": "12345", "app_secret": "app-secret-123"})
    assert res.status_code == 400 and "Invalid OAuth" in res.json()["detail"]
    assert not (await api.get("/integrations")).json()["whatsapp"]["connected"]


async def test_whatsapp_webhook(api, signed_in, connect):
    row = await connect("whatsapp", access_token="t", phone_number_id="1", app_secret="s3cret", verify_token="verify")
    url = f"/webhooks/whatsapp/{row.webhook_id}"
    ok = await api.get(url, params={"hub.mode": "subscribe", "hub.verify_token": "verify", "hub.challenge": "42"})
    assert ok.text == "42"
    assert (await api.get(url, params={"hub.mode": "subscribe", "hub.verify_token": "no"})).status_code == 403

    async def post(value, secret=b"s3cret"):
        body = json.dumps({"entry": [{"changes": [{"value": value}]}]}).encode()
        return await api.post(url, content=body, headers={"x-hub-signature-256": "sha256=" + hmac.new(secret, body, hashlib.sha256).hexdigest()})

    incoming = {"contacts": [{"wa_id": "91987", "profile": {"name": "Anand"}}], "messages": [{"from": "91987", "id": "w1", "type": "text", "text": {"body": "Hi"}}]}
    assert (await post(incoming, b"forged")).status_code == 403
    assert (await post(incoming)).status_code == 200
    assert (await post(incoming)).status_code == 200  # repeated delivery
    messages = (await api.get("/messages")).json()
    assert [(m["body"], m["peer_name"]) for m in messages] == [("Hi", "Anand")]

    async with SessionLocal() as db:
        db.add(ChannelMessage(user_id=row.user_id, channel="whatsapp", direction="out", peer="+91", body="x", external_id="o1", status="accepted"))
        await db.commit()
    await post({"statuses": [{"id": "o1", "status": "read"}]})
    await post({"statuses": [{"id": "o1", "status": "delivered"}]})  # late: must not go backwards
    assert (await api.get("/messages")).json()[0]["status"] == "read"


async def test_twilio_webhook_needs_signature(api, signed_in, connect):
    row = await connect("twilio", account_sid="AC1", auth_token="tok", from_number="+15550001")
    path = f"/webhooks/twilio/{row.webhook_id}/incoming"
    form = {"From": "+919876543210", "CallSid": "CA1"}
    assert (await api.post(path, data=form, headers={"x-twilio-signature": "bad"})).status_code == 403

    def sign(f):
        import base64
        text = f"https://mark.test/api{path}" + "".join(k + f[k] for k in sorted(f))
        return {"x-twilio-signature": base64.b64encode(hmac.new(b"tok", text.encode(), hashlib.sha1).digest()).decode()}

    assert "<Reject/>" in (await api.post(path, data=form, headers=sign(form))).text  # answering is off by default
    async with SessionLocal() as db:
        user = await db.get(User, row.user_id)
        user.settings = {**user.settings, "answer_ai_calls": True}
        await db.commit()
    form["CallSid"] = "CA2"
    assert "wss://mark.test/api/calls/stream/" in (await api.post(path, data=form, headers=sign(form))).text


def test_twilio_signature_matches_twilios_published_example():
    params = {"CallSid": "CA1234567890ABCDE", "Caller": "+14158675310", "Digits": "1234", "From": "+14158675310", "To": "+18005551212"}
    assert twilio.valid_signature("12345", "https://mycompany.com/myapp.php?foo=1&bar=2", params, "GvWf1cFY/Q7PnoempGyD5oXAezc=")


async def test_google_callback_rejects_forged_state(api):
    res = await api.get("/integrations/google/callback", params={"state": "forged", "code": "x"})
    assert res.status_code == 307 and "error=" in res.headers["location"]
