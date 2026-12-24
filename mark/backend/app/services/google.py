"""Gmail and Google Calendar over their REST APIs."""

import base64
import json
import time
from email.message import EmailMessage
from html.parser import HTMLParser
from urllib.parse import urlencode

from ..config import get_settings
from ..db import SessionLocal
from ..models import Integration
from ..security import decrypt, encrypt
from . import integrations
from .http import request
from .integrations import IntegrationError

SCOPES = [
    "openid", "email",
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/gmail.compose",  # drafts and sending; no delete
    "https://www.googleapis.com/auth/calendar.events",
]
TOKEN_URL = "https://oauth2.googleapis.com/token"
GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me"
CALENDAR = "https://www.googleapis.com/calendar/v3/calendars/primary/events"


def configured() -> bool:
    s = get_settings()
    return bool(s.google_client_id and s.google_client_secret)


def redirect_uri() -> str:
    return f"{get_settings().base_url}/api/integrations/google/callback"


def consent_url(state: str) -> str:
    return "https://accounts.google.com/o/oauth2/v2/auth?" + urlencode({
        "client_id": get_settings().google_client_id, "redirect_uri": redirect_uri(), "response_type": "code",
        "scope": " ".join(SCOPES), "access_type": "offline", "prompt": "consent", "state": state,
    })


async def _token(**params) -> dict:
    s = get_settings()
    data = await request("POST", TOKEN_URL, service="Google", data={
        "client_id": s.google_client_id, "client_secret": s.google_client_secret, **params,
    })
    return {**data, "expires_at": time.time() + data["expires_in"] - 60}


async def connect(user_id: int, code: str) -> None:
    token = await _token(code=code, grant_type="authorization_code", redirect_uri=redirect_uri())
    if "refresh_token" not in token:
        raise IntegrationError("Google did not give lasting access. Remove the app at myaccount.google.com/permissions and connect again.")
    granted = set(token.get("scope", "").split())
    if missing := [s for s in SCOPES if s.startswith("https") and s not in granted]:
        raise IntegrationError(f"Please tick every permission on Google's screen. Missing: {', '.join(m.rsplit('/', 1)[1] for m in missing)}")
    profile = await request("GET", f"{GMAIL}/profile", service="Google", headers={"Authorization": f"Bearer {token['access_token']}"})
    keep = {k: token[k] for k in ("access_token", "refresh_token", "expires_at")}
    await integrations.save(user_id, "google", keep, profile["emailAddress"])


async def _headers(user_id: int) -> dict:
    row = await integrations.find(user_id, "google")
    if not row:
        raise IntegrationError("Google is not connected. Connect it on the API Integrations page.")
    creds = json.loads(decrypt(row.secret))
    if creds["expires_at"] < time.time():
        fresh = await _token(refresh_token=creds["refresh_token"], grant_type="refresh_token")
        creds |= {"access_token": fresh["access_token"], "expires_at": fresh["expires_at"]}
        async with SessionLocal() as db:
            if saved := await db.get(Integration, row.id):
                saved.secret = encrypt(json.dumps(creds))
                await db.commit()
    return {"Authorization": f"Bearer {creds['access_token']}"}


async def _api(user_id: int, method: str, url: str, **kwargs) -> dict:
    return await request(method, url, service="Google", headers=await _headers(user_id), **kwargs)


class _Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts, self.skip = [], 0

    def handle_starttag(self, tag, attrs):
        self.skip += tag in ("script", "style")

    def handle_endtag(self, tag):
        self.skip -= tag in ("script", "style") and self.skip > 0

    def handle_data(self, data):
        if not self.skip and data.strip():
            self.parts.append(data.strip())


def _body(payload: dict) -> str:
    """Plain text of an email, preferring the text/plain part."""
    found: dict[str, str] = {}

    def walk(part):
        data = part.get("body", {}).get("data")
        kind = part.get("mimeType", "")
        if data and kind in ("text/plain", "text/html") and kind not in found:
            found[kind] = base64.urlsafe_b64decode(data + "=" * (-len(data) % 4)).decode("utf-8", "replace")
        for child in part.get("parts", []):
            walk(child)

    walk(payload)
    if "text/plain" in found:
        return found["text/plain"]
    parser = _Text()
    parser.feed(found.get("text/html", ""))
    return "\n".join(parser.parts)


def _summary(message: dict) -> dict:
    headers = {h["name"].lower(): h["value"] for h in message["payload"].get("headers", [])}
    return {
        "id": message["id"], "from": headers.get("from", ""), "to": headers.get("to", ""),
        "subject": headers.get("subject", "(no subject)"), "date": headers.get("date", ""),
        "unread": "UNREAD" in message.get("labelIds", []), "snippet": message.get("snippet", ""),
    }


async def list_emails(user_id: int, query: str, limit: int) -> list[dict]:
    found = await _api(user_id, "GET", f"{GMAIL}/messages", params={"q": query, "maxResults": limit})
    return [
        _summary(await _api(user_id, "GET", f"{GMAIL}/messages/{m['id']}", params={
            "format": "metadata", "metadataHeaders": ["From", "To", "Subject", "Date"],
        })) for m in found.get("messages", [])
    ]


async def read_email(user_id: int, message_id: str) -> dict:
    message = await _api(user_id, "GET", f"{GMAIL}/messages/{message_id}", params={"format": "full"})
    return {**_summary(message), "body": _body(message["payload"])}


def _raw(to: str, subject: str, body: str) -> dict:
    message = EmailMessage()
    message["To"], message["Subject"] = to, subject
    message.set_content(body)
    return {"raw": base64.urlsafe_b64encode(message.as_bytes()).decode()}


async def create_draft(user_id: int, to: str, subject: str, body: str) -> str:
    return (await _api(user_id, "POST", f"{GMAIL}/drafts", json={"message": _raw(to, subject, body)}))["id"]


async def send_email(user_id: int, to: str, subject: str, body: str) -> bool:
    """Send, then read the message back. True only if Gmail lists it as sent."""
    sent = await _api(user_id, "POST", f"{GMAIL}/messages/send", json=_raw(to, subject, body))
    try:
        saved = await _api(user_id, "GET", f"{GMAIL}/messages/{sent['id']}", params={"format": "minimal"})
    except IntegrationError:
        return False
    return "SENT" in saved.get("labelIds", [])


async def list_events(user_id: int, start: str, end: str) -> list[dict]:
    data = await _api(user_id, "GET", CALENDAR, params={
        "timeMin": start, "timeMax": end, "singleEvents": "true", "orderBy": "startTime", "maxResults": 50,
    })
    return [{
        "title": e.get("summary", "(no title)"), "start": e["start"].get("dateTime") or e["start"].get("date"),
        "end": e["end"].get("dateTime") or e["end"].get("date"), "location": e.get("location", ""),
    } for e in data.get("items", [])]


async def create_event(user_id: int, title: str, start: str, end: str, timezone: str, location: str,
                       description: str, attendees: list[str]) -> tuple[str, bool]:
    """Create the event, then read it back. Returns (link, verified)."""
    event = await _api(user_id, "POST", CALENDAR, params={"sendUpdates": "all" if attendees else "none"}, json={
        "summary": title, "location": location, "description": description,
        "start": {"dateTime": start, "timeZone": timezone}, "end": {"dateTime": end, "timeZone": timezone},
        "attendees": [{"email": a} for a in attendees],
    })
    try:
        saved = await _api(user_id, "GET", f"{CALENDAR}/{event['id']}")
    except IntegrationError:
        saved = {}
    return event.get("htmlLink", ""), saved.get("status") == "confirmed"
