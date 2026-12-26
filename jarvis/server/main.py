"""The local JARVIS service. It serves the page and answers it, on this computer only."""
import os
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

from . import gemini

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env", encoding="utf-8-sig")  # utf-8-sig: Notepad may add a hidden mark at the start


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with httpx.AsyncClient(timeout=40) as client:
        app.state.http = client
        yield


app = FastAPI(title="JARVIS", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def only_our_page(request: Request, call_next):
    """Refuse other websites open in the browser: they must not use the key or, later, the desktop."""
    host = request.headers.get("host", "")
    origin = request.headers.get("origin")
    if host.rsplit(":", 1)[0] not in ("127.0.0.1", "localhost") or (origin and origin != f"http://{host}"):
        return JSONResponse({"error": "forbidden", "message": "Open JARVIS from its own address."}, 403)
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
    name: str = Field("JARVIS", pattern=r"^[\w .'-]{1,30}$")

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
    return await gemini.answer(
        request.app.state.http, text=body.text, audio=body.audio, name=body.name,
        history=[(t.said, t.replied) for t in body.history],
    )


@app.post("/api/speak")
async def speak(body: Speak, request: Request):
    return Response(await gemini.speak(request.app.state.http, body.text), media_type="audio/wav")


app.mount("/", StaticFiles(directory=ROOT / "web", html=True))

if __name__ == "__main__":
    port = int(os.getenv("PORT") or 8765)
    url = f"http://localhost:{port}"
    print(f"\n  JARVIS is at {url}\n  Keep this window open. Press Ctrl+C to stop.\n")
    threading.Timer(1.5, webbrowser.open, [url]).start()
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")
