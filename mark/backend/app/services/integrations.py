"""Load and save connected-app credentials (encrypted at rest)."""

import json

from sqlalchemy import select

from ..db import SessionLocal
from ..models import Integration
from ..security import decrypt, encrypt, new_token


NAMES = {"whatsapp": "WhatsApp"}


class IntegrationError(Exception):
    """An outside service is not connected, refused, or failed. The message is safe to show."""


async def find(user_id: int, provider: str) -> Integration | None:
    async with SessionLocal() as db:
        return await db.scalar(select(Integration).filter_by(user_id=user_id, provider=provider))


async def credentials(user_id: int, provider: str) -> dict:
    row = await find(user_id, provider)
    if not row:
        raise IntegrationError(f"{NAMES.get(provider, provider.title())} is not connected. Connect it on the API Integrations page.")
    return json.loads(decrypt(row.secret))


async def save(user_id: int, provider: str, secret: dict, account: str) -> Integration:
    async with SessionLocal() as db:
        row = await db.scalar(select(Integration).filter_by(user_id=user_id, provider=provider))
        if not row:
            row = Integration(user_id=user_id, provider=provider, webhook_id=new_token(), state={})
            db.add(row)
        row.secret, row.account = encrypt(json.dumps(secret)), account[:200]
        await db.commit()
        return row


async def by_webhook(webhook_id: str, provider: str) -> tuple[Integration, dict] | None:
    async with SessionLocal() as db:
        row = await db.scalar(select(Integration).filter_by(webhook_id=webhook_id, provider=provider))
    return (row, json.loads(decrypt(row.secret))) if row else None
