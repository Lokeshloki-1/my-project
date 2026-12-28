"""Real AI try-on services. Each provider takes pictures and returns the bytes of a generated picture.

There is deliberately no "fake" provider: with no API key the site runs in demo
mode and says so, instead of showing a picture that is not a real try-on.

Request formats follow the official SDKs: `fashn` 0.15 and `@google/genai` 3.12.
"""

import base64
import binascii
import time

import requests
from django.conf import settings

POLL_SECONDS = 2


class ProviderError(Exception):
    """code is shown to the customer as a friendly message (see MESSAGES); detail goes to the log only."""

    def __init__(self, code, detail=""):
        super().__init__(f"{code}: {detail}")
        self.code = code


MESSAGES = {
    "blocked": "The AI service declined this picture. Please try a clear photo of one fully dressed adult.",
    "no_pose": "The AI could not see a person clearly. Stand straight, facing the camera, with your full body in view.",
    "bad_image": "The AI service could not read one of the pictures. Please take a new photo.",
    "busy": "The AI service is busy right now. Please try again in a minute.",
    "timeout": "This took too long, so we stopped it. Please try again.",
    "account": "The AI service refused our account. Please tell our staff.",
    "service": "The AI service had a problem. Please try again.",
}


def _data_uri(image):
    return "data:image/jpeg;base64," + base64.b64encode(image).decode()


def _decode(b64):
    try:
        return base64.b64decode(b64, validate=True)
    except (binascii.Error, ValueError):
        raise ProviderError("service", "invalid base64 in response") from None


def _call(method, url, **kwargs):
    try:
        r = requests.request(method, url, **kwargs)
    except requests.Timeout:
        raise ProviderError("timeout", "HTTP timeout") from None
    except requests.RequestException as e:
        raise ProviderError("service", type(e).__name__) from None
    if r.status_code in (401, 402, 403) or (r.status_code == 400 and "API key" in r.text):
        raise ProviderError("account", f"HTTP {r.status_code}: {r.text[:300]}")
    if r.status_code == 429:
        raise ProviderError("busy", f"HTTP 429: {r.text[:300]}")
    if not r.ok:
        raise ProviderError("service", f"HTTP {r.status_code}: {r.text[:300]}")
    try:
        return r.json()
    except ValueError:
        raise ProviderError("service", "response was not JSON") from None


def _saree_facts(saree):
    return ", ".join(v for v in (saree["name"], saree["colour"], saree["fabric"], saree["details"]) if v)


class FashnProvider:
    name = "fashn"
    label = "FASHN Virtual Try-On"
    ERRORS = {"ContentModerationError": "blocked", "PoseError": "no_pose", "ImageLoadError": "bad_image", "PollingTimeout": "timeout"}

    def generate(self, person, saree, saree_image):
        inputs = {
            "model_image": _data_uri(person),
            "output_format": "jpeg",
            "return_base64": True,  # FASHN then does not store the output on its servers
        }
        if settings.FASHN_MODEL == "tryon-max":
            inputs |= {
                "product_image": _data_uri(saree_image),
                "generation_mode": settings.FASHN_QUALITY,
                "prompt": "Drape as a traditional Indian saree in nivi style with pleats at the waist, the pallu over "
                f"the left shoulder and a modest matching blouse. {_saree_facts(saree)}",
            }
        else:  # tryon-v1.6
            inputs |= {
                "garment_image": _data_uri(saree_image),
                "category": "one-pieces",
                "mode": "quality",
                "moderation_level": "conservative",
            }
        headers = {"Authorization": f"Bearer {settings.FASHN_API_KEY}"}
        base = settings.FASHN_API_BASE.rstrip("/")
        deadline = time.monotonic() + settings.TRYON_TIMEOUT_SECONDS
        started = _call(
            "POST", f"{base}/v1/run", json={"model_name": settings.FASHN_MODEL, "inputs": inputs}, headers=headers, timeout=60
        )
        if started.get("error") or not started.get("id"):
            raise ProviderError("service", str(started.get("error")))
        while time.monotonic() < deadline:
            time.sleep(POLL_SECONDS)
            state = _call("GET", f"{base}/v1/status/{started['id']}", headers=headers, timeout=30)
            if state.get("status") == "completed":
                output = state.get("output") or []
                if not output or not output[0].startswith("data:"):
                    raise ProviderError("service", "completed without a base64 picture")
                return _decode(output[0].split(",", 1)[1])
            if state.get("status") in ("failed", "canceled", "time_out"):
                err = state.get("error") or {}
                raise ProviderError(self.ERRORS.get(err.get("name"), "service"), f"{err.get('name')}: {err.get('message')}")
        raise ProviderError("timeout", "polling deadline reached")


class GeminiProvider:
    name = "gemini"
    label = "Google Gemini image model"

    PROMPT = (
        "Virtual try-on for a saree shop. Image 1 is the customer. Image 2 is one saree: its fabric, "
        "border and pallu.\n"
        "Edit image 1 so the customer is wearing exactly this saree in place of their current clothes.\n"
        "Keep unchanged: the customer's face, identity, skin tone, hair, body shape, pose, hands, and the background, "
        "lighting and framing of the photo.\n"
        "Drape: traditional nivi style, neat pleats at the waist, border along the hem and pallu edge, pallu falling "
        "over the left shoulder, with a modest matching blouse.\n"
        "Copy the saree's colours, motifs, border width and pallu design as they appear; do not invent a new design.\n"
        "Return one photorealistic picture."
    )

    def generate(self, person, saree, saree_image):
        prompt = f"{self.PROMPT}\nSaree details: {_saree_facts(saree)}."
        images = [person, saree_image]
        body = {
            "contents": [{
                "role": "user",
                "parts": [
                    {"text": prompt},
                    *({"inlineData": {"mimeType": "image/jpeg", "data": base64.b64encode(i).decode()}} for i in images),
                ],
            }],
            "generationConfig": {"responseModalities": ["IMAGE"]},
        }
        data = _call(
            "POST",
            f"{settings.GEMINI_API_BASE.rstrip('/')}/v1beta/models/{settings.GEMINI_MODEL}:generateContent",
            json=body,
            headers={"x-goog-api-key": settings.GEMINI_API_KEY},
            timeout=settings.TRYON_TIMEOUT_SECONDS,
        )
        if (data.get("promptFeedback") or {}).get("blockReason"):
            raise ProviderError("blocked", data["promptFeedback"]["blockReason"])
        candidate = (data.get("candidates") or [{}])[0]
        for part in (candidate.get("content") or {}).get("parts") or []:
            # "thought" parts can hold draft pictures; the answer is the part without that flag
            if part.get("inlineData") and not part.get("thought"):
                return _decode(part["inlineData"]["data"])
        reason = candidate.get("finishReason", "no picture")
        blocked = any(w in reason for w in ("SAFETY", "PROHIBITED", "BLOCKLIST", "RECITATION"))
        raise ProviderError("blocked" if blocked else "service", reason)


def get_provider():
    """The configured provider, or None (= demo mode)."""
    available = {}
    if settings.GEMINI_API_KEY:
        available["gemini"] = GeminiProvider
    if settings.FASHN_API_KEY:
        available["fashn"] = FashnProvider
    if settings.TRYON_PROVIDER:
        cls = available.get(settings.TRYON_PROVIDER)
    else:
        cls = next(iter(available.values()), None)
    return cls() if cls else None
