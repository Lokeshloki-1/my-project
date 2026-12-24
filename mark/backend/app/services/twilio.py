"""Phone calls through Twilio, joined to OpenAI's Realtime voice model."""

import base64
import hashlib
import hmac
from xml.sax.saxutils import quoteattr

from ..config import get_settings
from .http import request
from .integrations import IntegrationError

FINAL = {"completed", "busy", "failed", "no-answer", "canceled"}


def _url(creds: dict, path: str) -> str:
    return f"https://api.twilio.com/2010-04-01/Accounts/{creds['account_sid']}{path}.json"


async def account_name(creds: dict) -> str:
    auth = (creds["account_sid"], creds["auth_token"])
    data = await request("GET", _url(creds, ""), service="Twilio", auth=auth)
    numbers = await request("GET", _url(creds, "/IncomingPhoneNumbers"), service="Twilio", auth=auth,
                            params={"PhoneNumber": creds["from_number"]})
    if not numbers.get("incoming_phone_numbers"):
        raise IntegrationError(f"{creds['from_number']} is not a number in this Twilio account.")
    return f"{data.get('friendly_name', '')} {creds['from_number']}".strip()


def stream_twiml(stream_token: str) -> str:
    url = get_settings().base_url.replace("http", "ws", 1) + f"/api/calls/stream/{stream_token}"
    return f"<Response><Connect><Stream url={quoteattr(url)}/></Connect></Response>"


async def start_call(creds: dict, to: str, stream_token: str, webhook_id: str) -> str:
    base = get_settings().base_url
    if not base.startswith("https://"):
        raise IntegrationError("AI phone calls need PUBLIC_URL to be a public https:// address, so Twilio can connect back.")
    data = await request("POST", _url(creds, "/Calls"), service="Twilio", auth=(creds["account_sid"], creds["auth_token"]), data={
        "To": to, "From": creds["from_number"], "Twiml": stream_twiml(stream_token), "TimeLimit": "600",
        "StatusCallback": f"{base}/api/webhooks/twilio/{webhook_id}/status",
        "StatusCallbackEvent": ["initiated", "ringing", "answered", "completed"],
    })
    return data["sid"]


async def call_status(creds: dict, sid: str) -> str:
    data = await request("GET", _url(creds, f"/Calls/{sid}"), service="Twilio", auth=(creds["account_sid"], creds["auth_token"]))
    return data["status"]


def valid_signature(auth_token: str, url: str, params: dict, header: str) -> bool:
    text = url + "".join(k + params[k] for k in sorted(params))
    expected = base64.b64encode(hmac.new(auth_token.encode(), text.encode(), hashlib.sha1).digest())
    return hmac.compare_digest(expected, header.encode())
