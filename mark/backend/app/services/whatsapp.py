"""WhatsApp Business Cloud API (official). https://developers.facebook.com/docs/whatsapp/cloud-api"""

import hashlib
import hmac

from ..config import get_settings
from .http import request


def _url(path: str) -> str:
    return f"https://graph.facebook.com/{get_settings().whatsapp_graph_version}/{path}"


async def account_name(creds: dict) -> str:
    data = await request(
        "GET", _url(creds["phone_number_id"]), service="WhatsApp", params={"fields": "display_phone_number,verified_name"},
        headers={"Authorization": f"Bearer {creds['access_token']}"},
    )
    return f"{data.get('verified_name', '')} {data.get('display_phone_number', '')}".strip()


async def _send(creds: dict, to: str, content: dict) -> str:
    data = await request(
        "POST", _url(f"{creds['phone_number_id']}/messages"), service="WhatsApp",
        headers={"Authorization": f"Bearer {creds['access_token']}"},
        json={"messaging_product": "whatsapp", "to": to.lstrip("+"), **content},
    )
    return data["messages"][0]["id"]


async def send_text(creds: dict, to: str, body: str) -> str:
    return await _send(creds, to, {"type": "text", "text": {"body": body}})


async def send_template(creds: dict, to: str, name: str, language: str, params: list[str]) -> str:
    template: dict = {"name": name, "language": {"code": language}}
    if params:
        template["components"] = [{"type": "body", "parameters": [{"type": "text", "text": p} for p in params]}]
    return await _send(creds, to, {"type": "template", "template": template})


def valid_signature(app_secret: str, body: bytes, header: str) -> bool:
    expected = "sha256=" + hmac.new(app_secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected.encode(), header.encode())
