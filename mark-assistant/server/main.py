"""The local Mark service. It serves the page and answers it, on this computer only."""
import asyncio
import os
import subprocess
import threading
import webbrowser
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, model_validator

from . import desktop, gemini, screen

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env", encoding="utf-8-sig")  # utf-8-sig: Notepad may add a hidden mark at the start


@asynccontextmanager
async def lifespan(app: FastAPI):
    threading.Thread(target=desktop.installed_apps, daemon=True).start()  # ready before the first command
    async with httpx.AsyncClient(timeout=40) as client:
        app.state.http = client
        yield


app = FastAPI(title="Mark", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def only_our_page(request: Request, call_next):
    """Refuse other websites open in the browser: they must not use the key or, later, the desktop."""
    host = request.headers.get("host", "")
    origin = request.headers.get("origin")
    if host.rsplit(":", 1)[0] not in ("127.0.0.1", "localhost") or (origin and origin != f"http://{host}"):
        return JSONResponse({"error": "forbidden", "message": "Open Mark from its own address."}, 403)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-cache"
    response.headers["Content-Security-Policy"] = "default-src 'self'; media-src blob:; frame-ancestors 'none'"
    return response


@app.exception_handler(gemini.GeminiError)
async def gemini_error(_, e: gemini.GeminiError):
    return JSONResponse({"error": e.code, "message": e.message}, e.status)


class Turn(BaseModel):
    said: str = Field(min_length=1, max_length=4000)
    replied: str = Field(min_length=1, max_length=8000)


class Ask(BaseModel):
    text: str = Field("", max_length=4000)
    audio: str = Field("", max_length=2_000_000, pattern=r"^(UklG[A-Za-z0-9+/]+=*)?$")  # a WAV file in base64
    history: list[Turn] = Field([], max_length=20)
    name: str = Field("Mark", pattern=r"^[\w .'-]{1,30}$")
    by_name: bool = False  # answer speech only when called by name
    see_screen: bool = True  # may send pictures of the screen to Gemini

    @model_validator(mode="after")
    def one_input(self):
        self.text = self.text.strip()
        if bool(self.text) == bool(self.audio):
            raise ValueError("send either text or audio")
        return self


class Speak(BaseModel):
    text: str = Field(min_length=1, max_length=1500)


@app.get("/api/status")
async def status():
    return {"has_key": bool(gemini.api_key())}


@app.post("/api/ask")
async def ask(body: Ask, request: Request):
    out = await gemini.answer(
        request.app.state.http, text=body.text, audio=body.audio, name=body.name, by_name=body.by_name,
        history=[(t.said, t.replied) for t in body.history],
    )
    actions = out.pop("actions") if out["heard"] else []
    out["steps"] = steps = []
    job = screen.new_job() if out["heard"] else 0  # a new command ends work that is still going on
    for action in actions:
        if action["name"] != "use_screen":
            steps += await asyncio.to_thread(desktop.run, [action], body.name)
        elif not body.see_screen:
            steps.append({"ok": False, "message": "For that I must see the screen. You can allow it in Settings."})
        else:
            steps.append(await screen.work(request.app.state.http, action["target"], action["allow"], body.name, job))
            out["reply"] = steps[-1]["message"]
        if not steps[-1]["ok"]:
            out["reply"] = steps[-1]["message"]  # say what really happened
            break
    return out


@app.post("/api/stop")
async def stop():
    screen.new_job()
    return {}


@app.post("/api/speak")
async def speak(body: Speak, request: Request):
    return Response(await gemini.speak(request.app.state.http, body.text), media_type="audio/wav")


app.mount("/", StaticFiles(directory=ROOT / "web", html=True))

def open_window(url):
    """Mark gets a window of his own, so closing or using your browser does not disturb him."""
    for base in filter(None, map(os.getenv, ("ProgramFiles(x86)", "ProgramFiles", "LocalAppData"))):
        for browser in ("Microsoft/Edge/Application/msedge.exe", "Google/Chrome/Application/chrome.exe"):
            if (Path(base) / browser).exists():
                subprocess.Popen([str(Path(base) / browser), f"--app={url}"])
                return
    webbrowser.open(url)


if __name__ == "__main__":
    port = int(os.getenv("PORT") or 8765)
    url = f"http://localhost:{port}"
    print(f"\n  Mark is at {url}\n  Keep this window open. Press Ctrl+C to stop.\n")
    threading.Timer(1.5, open_window, [url]).start()
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")
