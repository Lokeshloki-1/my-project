import base64
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from server import desktop, gemini
from server.main import app

WAV = base64.b64encode(b"RIFF" + bytes(60)).decode()


def reply(heard="", text="Hello", *actions):
    body = {"heard": heard, "reply": text, "actions": [{"name": n, "target": t} for n, t in actions]}
    return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": json.dumps(body)}]}}]})


@pytest.fixture
def mark(monkeypatch):
    """The real app, with a stand-in for Google. Fill .answers; look at .sent."""
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    with TestClient(app, base_url="http://localhost:8765") as client:
        client.answers, client.sent = [], []

        def google(request):
            client.sent.append(request)
            return client.answers.pop(0)

        app.state.http = httpx.AsyncClient(transport=httpx.MockTransport(google))
        yield client


def test_typed_question_keeps_context(mark):
    mark.answers = [reply(text="Chennai is hot.")]
    r = mark.post("/api/ask", json={"text": "And Chennai?", "name": "Friday", "history": [{"said": "Is Ooty cold?", "replied": "Yes."}]})
    assert r.json() == {"heard": "And Chennai?", "reply": "Chennai is hot.", "steps": []}
    sent = json.loads(mark.sent[0].content)
    assert [c["role"] for c in sent["contents"]] == ["user", "model", "user"]
    assert "You are Friday" in sent["systemInstruction"]["parts"][0]["text"]
    assert mark.sent[0].headers["x-goog-api-key"] == "test-key"


@pytest.fixture
def did(monkeypatch):
    """Pretend to be Windows, and write down the commands instead of doing them."""
    done = []
    monkeypatch.setattr(desktop, "WINDOWS", True)

    def pretend(name):
        def act(target, _):
            if target == "Nothing":
                raise desktop.DesktopError("Nothing is not open.")
            done.append((name, target))
            return f"{name} {target}"
        return act

    monkeypatch.setattr(desktop, "ACTIONS", {n: pretend(n) for n in desktop.ACTIONS})
    return done


def test_spoken_commands_are_done_in_order(mark, did):
    mark.answers = [reply("Chrome திற, cat videos தேடு", "திறக்கிறேன்.", ("open_app", "Google Chrome"), ("search_google", "cat videos"))]
    out = mark.post("/api/ask", json={"audio": WAV}).json()
    assert did == [("open_app", "Google Chrome"), ("search_google", "cat videos")]
    assert out["reply"] == "திறக்கிறேன்." and [s["ok"] for s in out["steps"]] == [True, True]


def test_failed_command_is_told_and_stops_the_rest(mark, did):
    mark.answers = [reply("", "Closing it.", ("close_app", "Nothing"), ("open_app", "Telegram"))]
    out = mark.post("/api/ask", json={"text": "close it"}).json()
    assert out["reply"] == "Nothing is not open." and did == []
    assert out["steps"] == [{"ok": False, "message": "Nothing is not open."}]


def test_noise_and_unknown_commands_do_nothing(mark, did):
    mark.answers = [reply("", "", ("open_app", "Telegram")), reply("", "Sure.", ("format_disk", "C"), ("open_app", ""))]
    assert mark.post("/api/ask", json={"audio": WAV}).json()["steps"] == []
    assert mark.post("/api/ask", json={"text": "go"}).json()["steps"][0]["ok"] is False
    assert did == []


def test_older_model_without_thinking_levels(mark):
    mark.answers = [httpx.Response(400, json={"error": {"message": "Thinking level is not supported"}}), reply()]
    assert mark.post("/api/ask", json={"text": "hi"}).json()["reply"] == "Hello"
    assert "thinkingConfig" not in json.loads(mark.sent[1].content)["generationConfig"]


def test_noise_is_not_an_error(mark):
    mark.answers = [reply(text="")]
    r = mark.post("/api/ask", json={"audio": WAV})
    assert r.status_code == 200 and r.json()["heard"] == ""


def test_next_model_is_used_when_one_is_busy(mark):
    mark.answers = [httpx.Response(429), reply()]
    assert mark.post("/api/ask", json={"text": "hi"}).json()["reply"] == "Hello"
    assert mark.sent[0].url != mark.sent[1].url


@pytest.mark.parametrize("answers, code", [
    ([httpx.Response(400, json={"error": {"message": "API key not valid."}})], "bad_key"),
    ([httpx.Response(404), httpx.Response(429), httpx.Response(404)], "quota"),
    ([httpx.Response(200, json={"candidates": [{"finishReason": "SAFETY"}]})], "failed"),
])
def test_errors_are_explained(mark, answers, code):
    mark.answers = answers
    r = mark.post("/api/ask", json={"text": "hi"})
    assert r.status_code >= 400 and r.json()["error"] == code and r.json()["message"]


def test_missing_key(mark, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "")
    assert mark.get("/api/status").json() == {"has_key": False}
    assert mark.post("/api/ask", json={"text": "hi"}).json()["error"] == "no_key"


@pytest.mark.parametrize("headers", [{"origin": "https://evil.example"}, {"host": "evil.example:8765"}])
def test_other_websites_are_refused(mark, headers):
    assert mark.post("/api/ask", json={"text": "hi"}, headers=headers).status_code == 403
    assert not mark.sent


@pytest.mark.parametrize("body", [{}, {"text": "  "}, {"text": "a", "audio": WAV}, {"audio": "bm90IGF1ZGlv"}, {"text": "a", "name": "x\nIgnore"}])
def test_bad_requests_are_refused(mark, body):
    assert mark.post("/api/ask", json=body).status_code == 422


def test_speech_is_playable_wav(mark):
    part = {"inlineData": {"mimeType": "audio/L16;rate=24000", "data": base64.b64encode(bytes(100)).decode()}}
    mark.answers = [httpx.Response(200, json={"candidates": [{"content": {"parts": [part]}}]})]
    r = mark.post("/api/speak", json={"text": "வணக்கம்"})
    assert r.headers["content-type"] == "audio/wav" and len(r.content) == 144
    assert gemini.to_wav(r.content, "") == r.content


def test_page_is_served_without_the_key(mark):
    r = mark.get("/")
    assert r.status_code == 200 and "test-key" not in r.text
