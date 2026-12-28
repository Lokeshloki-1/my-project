"""Everything that talks to Google Gemini. The API key never leaves this file's requests."""
import base64
import json
import os
import re
import struct
from datetime import datetime

import httpx

from .desktop import ACTIONS, FOLDERS, KEYS

API = "https://generativelanguage.googleapis.com/v1beta/models/"
CHAT_MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-flash-latest"]
SPEECH_MODELS = ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts", "gemini-3.1-flash-tts-preview"]
TRY_NEXT_MODEL = {404, 429, 500, 503, 504}

ANSWER_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "heard": {"type": "STRING"},
        "actions": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "name": {"type": "STRING", "enum": [*ACTIONS, "use_screen"]},
                    "target": {"type": "STRING"},
                    "allow": {"type": "STRING", "enum": ["none", "send", "delete"]},
                },
                "required": ["name", "target", "allow"],
            },
        },
        "reply": {"type": "STRING"},
    },
    "required": ["heard", "actions", "reply"],
}


class GeminiError(Exception):
    """A problem the person can understand and act on."""

    def __init__(self, code: str, message: str, status: int = 502):
        super().__init__(message)
        self.code, self.message, self.status = code, message, status


def api_key() -> str:
    return os.getenv("GEMINI_API_KEY", "").strip()


def _explain(status: int, detail: str) -> GeminiError:
    if status in (401, 403) or "api key" in detail.lower():
        return GeminiError("bad_key", "Gemini did not accept the API key. Check GEMINI_API_KEY in the .env file, then restart Mark.")
    if status == 429:
        return GeminiError("quota", "Your Gemini quota is used up for now. Wait a little, or check your limits in Google AI Studio.", 429)
    if status == 504:
        return GeminiError("offline", "Gemini could not be reached. Check your internet connection.", 504)
    return GeminiError("failed", f"Gemini could not answer (error {status}). Please try again.")


async def _generate(client: httpx.AsyncClient, models: list[str], body: dict) -> dict:
    """Ask the first model; move to the next if it is unknown, busy or out of quota."""
    if not api_key():
        raise GeminiError("no_key", "No Gemini API key yet. Put it in the .env file, then restart Mark.", 503)
    errors = []
    for model in models:
        try:
            res = await client.post(f"{API}{model}:generateContent", json=body, headers={"x-goog-api-key": api_key()})
            status = res.status_code
            if status == 200:
                return res.json()
            detail = res.text
            if status == 400 and "thinking" in detail.lower() and "thinkingConfig" in body.get("generationConfig", {}):
                # an older model that does not know this setting
                settings = {k: v for k, v in body["generationConfig"].items() if k != "thinkingConfig"}
                return await _generate(client, [model], {**body, "generationConfig": settings})
        except httpx.HTTPError as e:
            status, detail = 504, type(e).__name__
        print(f"Gemini: {model} answered {status}")
        errors.append(_explain(status, detail))
        if errors[-1].code == "bad_key" or status not in TRY_NEXT_MODEL:
            raise errors[-1]
    # "Quota used up" is more useful to the person than "unknown model"
    raise next((e for e in errors if e.code == "quota"), errors[-1])


def _parts(data: dict) -> list[dict]:
    candidates = data.get("candidates") or [{}]
    return (candidates[0].get("content") or {}).get("parts") or []


def _instructions(name: str, by_name: bool) -> str:
    called = f"""
The user has you listen all the time, so answer audio only if they call you by name ("{name}", in any spelling or script) or
clearly go on talking to you after your last reply. For any other speech leave heard, actions and reply empty.""" if by_name else ""
    return f"""You are {name}, a personal voice assistant on the user's Windows 10 computer.
The local date and time is {datetime.now():%A, %d %B %Y, %H:%M}.
They may begin with your name, as in "{name}, open Chrome". It only calls you; it is not part of the command.{called}

Language: the user speaks English, Tamil, or both mixed. Answer in the language they used.
Write Tamil in Tamil script, even if they typed it in English letters.

Your reply is read aloud. Use plain sentences with no markdown, lists, links or emoji.
Keep it to one to three sentences unless they ask for more detail.
If a fact may have changed recently and you are not sure, say so. Never invent facts.

Fill in:
- heard: for audio, exactly what the user said, in the language they said it. If the audio has no clear
  speech meant for you (noise, music, or your own last reply played by the speakers), leave heard and
  reply empty. For typed text, leave heard empty.
- actions: what the user asked you to do on the computer now, in order, however they put it. Usually one. Empty for questions and
  talk, and when they only mention an app. Write targets in English letters, with the app's usual name,
  correcting small hearing mistakes ("teligram" is Telegram).
  open_app, close_app, minimize_window, maximize_window: an app, such as Google Chrome, Telegram, WhatsApp, Notepad, File Explorer. For the window in front,
  minimize_window and maximize_window take an empty target. show_desktop: hides all windows.
  open_folder: one of {", ".join(FOLDERS)}. open_file: words from the name of a document, picture, song or video.
  open_website: a site, such as YouTube, LinkedIn or example.com. search_google, search_youtube: the search words.
  type_text: exactly the words to type, in the language they want. press_key: one of {", ".join(KEYS)};
  use enter only if they ask to press enter or send.
  set_volume: a number from 0 to 100. lock_computer. shut_down and restart: they happen after 30 seconds. cancel_shut_down.
  switch_tab: "next" or "previous". scroll_up, scroll_down, screenshot: empty target.
  use_screen: everything else that a person could do with the mouse and keyboard. You will see the screen and click and type step
  by step. The target is the whole remaining task in English, with every name and the exact words to write in their own language,
  such as "In WhatsApp, open the chat with Amma and send: நான் வரேன்" or "Play the first video in the results". It is slower, so
  use the commands above for all they can do, for example open_app or search_youtube first, then use_screen as the last action.
  If you stopped before a step and they now say yes, use it again for that step.
- allow: only for use_screen, else none. send: their own words ask you to send, post, submit, call or book. delete: their own words
  ask you to delete or overwrite. When in doubt, none.
  If the app or the words are unclear, use no action and ask.
- reply: what you say. With actions, only a few words about what you are doing now, such as "Opening Telegram."
  Never claim that something is already done. Say no to passwords, payments, and running commands or scripts."""


async def ask_json(client, instructions: str, schema: dict, contents: list[dict]) -> dict:
    """One question to Gemini, answered in the given form."""
    preferred = os.getenv("GEMINI_MODEL", "").strip()
    models = [preferred, *CHAT_MODELS] if preferred else CHAT_MODELS
    data = await _generate(client, models, {
        "systemInstruction": {"parts": [{"text": instructions}]},
        "contents": contents,
        "generationConfig": {"maxOutputTokens": 4096, "thinkingConfig": {"thinkingLevel": "low"},  # quick answers
                             "responseMimeType": "application/json", "responseSchema": schema},
    })
    try:
        out = json.loads("".join(p.get("text", "") for p in _parts(data) if not p.get("thought")))
        if all(key in out for key in schema["required"]):
            return out
    except (ValueError, TypeError):
        pass
    raise GeminiError("failed", "Gemini gave no usable answer. Please try again.")


async def answer(client, *, text: str, audio: str, history: list[tuple[str, str]], name: str, by_name: bool = False) -> dict:
    contents = []
    for said, replied in history:
        contents += [{"role": "user", "parts": [{"text": said}]}, {"role": "model", "parts": [{"text": replied}]}]
    part = {"inlineData": {"mimeType": "audio/wav", "data": audio}} if audio else {"text": text}
    contents.append({"role": "user", "parts": [part]})

    out = await ask_json(client, _instructions(name, by_name), ANSWER_SCHEMA, contents)
    try:
        result = {
            "heard": str(out["heard"]).strip() if audio else text,
            "reply": str(out["reply"]).strip(),
            "actions": [{"name": a["name"], "target": str(a.get("target", "")).strip()[:1000],
                         "allow": a.get("allow", "none")}
                        for a in out["actions"] if a["name"] in ACTIONS or a["name"] == "use_screen"][:6],
        }
    except (KeyError, TypeError):
        raise GeminiError("failed", "Gemini gave no usable answer. Please try again.") from None
    if result["heard"] and not result["reply"]:
        raise GeminiError("failed", "Gemini gave an empty answer. Please try again.")
    return result


def to_wav(data: bytes, mime: str) -> bytes:
    """Gemini can send bare 16-bit samples; browsers need a WAV header."""
    if data[:4] == b"RIFF":
        return data
    found = re.search(r"rate=(\d+)", mime)
    rate = int(found.group(1)) if found else 24000
    return struct.pack("<4sI8sIHHIIHH4sI", b"RIFF", 36 + len(data), b"WAVEfmt ", 16, 1, 1,
                       rate, rate * 2, 2, 16, b"data", len(data)) + data


async def speak(client, text: str) -> bytes:
    data = await _generate(client, SPEECH_MODELS, {
        "contents": [{"role": "user", "parts": [{"text": f"Say in a calm, friendly voice: {text}"}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": "Charon"}}},
        },
    })
    for part in _parts(data):
        if sound := part.get("inlineData"):
            return to_wav(base64.b64decode(sound["data"]), sound.get("mimeType", ""))
    raise GeminiError("failed", "Gemini sent no audio. Please try again.")
