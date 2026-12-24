import json

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import RedirectResponse
from sqlalchemy import delete, select

from ..config import get_settings
from ..db import AsyncSession, get_db
from ..models import Integration, User
from ..schemas import TelegramIn, TwilioIn, WhatsAppIn
from ..security import audit, current_user, decrypt, make_jwt, new_token, read_jwt
from ..services import google, integrations, telegram, twilio, whatsapp
from ..services.integrations import IntegrationError

router = APIRouter(prefix="/integrations", tags=["integrations"])


@router.get("")
async def status(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """What is connected. Secrets are never returned; the webhook values are for the user to paste at the provider."""
    s = get_settings()
    rows = {r.provider: r for r in await db.scalars(select(Integration).filter_by(user_id=user.id))}
    result = {p: {"connected": p in rows, "account": rows[p].account if p in rows else ""} for p in ("google", "whatsapp", "telegram", "twilio")}
    result["google"]["available"] = google.configured()
    result["google"]["redirect_uri"] = google.redirect_uri()
    if "whatsapp" in rows:
        result["whatsapp"] |= {
            "webhook_url": f"{s.base_url}/api/webhooks/whatsapp/{rows['whatsapp'].webhook_id}",
            "verify_token": json.loads(decrypt(rows["whatsapp"].secret))["verify_token"],
        }
    if "telegram" in rows:
        state = rows["telegram"].state
        result["telegram"] |= {"linked": bool(state.get("owner_chat_id")), "link_code": state.get("link_code", "")}
    if "twilio" in rows:
        result["twilio"]["webhook_url"] = f"{s.base_url}/api/webhooks/twilio/{rows['twilio'].webhook_id}/incoming"
    return {**result, "openai": {"connected": bool(s.openai_api_key), "account": s.openai_model}, "public_https": s.base_url.startswith("https://")}


async def _connect(db: AsyncSession, user: User, provider: str, secret: dict, check) -> dict:
    """Test the credentials with the provider before saving them."""
    try:
        account = await check
    except IntegrationError as exc:
        raise HTTPException(400, str(exc)) from exc
    await integrations.save(user.id, provider, secret, account)
    await audit(db, user.id, "integration.connected", f"{provider}: {account}")
    await db.commit()
    return {"connected": True, "account": account}


@router.put("/whatsapp")
async def connect_whatsapp(body: WhatsAppIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    old = await integrations.find(user.id, "whatsapp")
    verify = json.loads(decrypt(old.secret))["verify_token"] if old else new_token()
    secret = {**body.model_dump(), "verify_token": verify}
    return await _connect(db, user, "whatsapp", secret, whatsapp.account_name(secret))


@router.put("/telegram")
async def connect_telegram(body: TelegramIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    async def check():
        return "@" + (await telegram.call(body.bot_token, "getMe"))["username"]

    result = await _connect(db, user, "telegram", body.model_dump(), check())
    row = await db.scalar(select(Integration).filter_by(user_id=user.id, provider="telegram"))
    row.state = {"link_code": new_token()[:12]}
    await db.commit()
    return result


@router.put("/twilio")
async def connect_twilio(body: TwilioIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    return await _connect(db, user, "twilio", body.model_dump(), twilio.account_name(body.model_dump()))


@router.post("/google/start")
async def google_start(user: User = Depends(current_user)):
    if not google.configured():
        raise HTTPException(400, "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not set on the backend.")
    return {"url": google.consent_url(make_jwt("google", user.id, 10))}


@router.get("/google/callback", include_in_schema=False)
async def google_callback(state: str = "", code: str = "", error: str = "", db: AsyncSession = Depends(get_db)):
    from urllib.parse import quote

    page = f"{get_settings().origins[0]}/integrations"
    claims = read_jwt(state, "google")
    if not claims:
        return RedirectResponse(f"{page}?error={quote('The Google sign-in expired. Please try again.')}")
    if error or not code:
        return RedirectResponse(f"{page}?error={quote('Google access was not granted.')}")
    try:
        await google.connect(int(claims["sub"]), code)
    except IntegrationError as exc:
        return RedirectResponse(f"{page}?error={quote(str(exc))}")
    await audit(db, int(claims["sub"]), "integration.connected", "google")
    await db.commit()
    return RedirectResponse(f"{page}?connected=google")


@router.delete("/{provider}", status_code=204)
async def disconnect(provider: str, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    await db.execute(delete(Integration).filter_by(user_id=user.id, provider=provider))
    await audit(db, user.id, "integration.disconnected", provider)
    await db.commit()
