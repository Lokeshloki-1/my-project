import httpx

from .integrations import IntegrationError


async def request(method: str, url: str, *, service: str, **kwargs) -> dict:
    """Call an outside API. Raises IntegrationError with a readable message on any failure."""
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            res = await client.request(method, url, **kwargs)
    except httpx.TimeoutException as exc:
        raise IntegrationError(f"{service} did not answer in time. The result is unknown; please check before retrying.") from exc
    except httpx.HTTPError as exc:
        # str(exc) can hold the URL, and a Telegram URL contains the bot token.
        raise IntegrationError(f"Could not reach {service}.") from exc
    try:
        data = res.json() if res.content else {}
    except ValueError:
        data = {}
    if res.is_error:
        error = data.get("error") if isinstance(data, dict) else None
        detail = (
            error.get("message") if isinstance(error, dict)
            else data.get("description") or data.get("message") or data.get("error_description") or error
        ) if isinstance(data, dict) else None
        raise IntegrationError(f"{service} refused the request ({res.status_code}): {detail or res.reason_phrase}")
    return data
