import os
import threading
import time

from cryptography.fernet import Fernet

# Tests use their own database and never touch real services.
os.environ |= {
    "SECRET_KEY": "test-secret-key-0123456789-0123456789", "ENCRYPTION_KEY": Fernet.generate_key().decode(),
    "DATABASE_URL": os.getenv("TEST_DATABASE_URL", "postgresql+psycopg://mark:mark_dev_password@localhost:5432/mark_test"),
    "OPENAI_API_KEY": "sk-test", "OPENAI_BASE_URL": "http://127.0.0.1:9098/v1", "PUBLIC_URL": "https://mark.test",
    "FRONTEND_ORIGINS": "http://localhost:5173", "ALLOW_REGISTRATION": "true", "GOOGLE_CLIENT_ID": "gid", "GOOGLE_CLIENT_SECRET": "gsecret",
    "CONFIRM_TIMEOUT_SECONDS": "2",
}

import httpx  # noqa: E402
import pytest  # noqa: E402
import respx  # noqa: E402
import uvicorn  # noqa: E402

from app.brain import Turn, new_conversation  # noqa: E402
from app.db import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import User  # noqa: E402
from app.security import limiter  # noqa: E402
from app.services import integrations  # noqa: E402

from . import fake_openai  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def openai_server():
    server = uvicorn.Server(uvicorn.Config(fake_openai.app, port=9098, log_level="warning"))
    threading.Thread(target=server.run, daemon=True).start()
    while not server.started:
        time.sleep(0.05)
    yield fake_openai.app.state
    server.should_exit = True


@pytest.fixture(autouse=True)
async def clean():
    limiter._hits.clear()
    fake_openai.app.state.requests.clear()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield


@pytest.fixture
async def api():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url="https://mark.test/api") as client:
        yield client


async def register(api, email="a@example.com"):
    res = await api.post("/auth/register", json={"name": "Asha", "email": email, "password": "correct horse"})
    assert res.status_code == 201, res.text
    data = res.json()
    return data, {"Authorization": f"Bearer {data['access_token']}"}


@pytest.fixture
async def signed_in(api):
    data, headers = await register(api)
    api.headers.update(headers)
    return data


@pytest.fixture
def outside():
    """Mocks every outside service. Anything not mocked is an error."""
    with respx.mock(assert_all_called=False) as mock:
        yield mock


class Session:
    """Runs turns the way the website does, answering approval cards with `approve`."""

    def __init__(self, user_id):
        self.user_id, self.approve, self.opened = user_id, True, True
        self.events, self.cards, self.urls = [], [], []

    async def say(self, text, **kwargs):
        async with SessionLocal() as db:
            user = await db.get(User, self.user_id)

        async def emit(event):
            self.events.append(event)

        async def ask(title, details):
            self.cards.append((title, dict(details)))
            return self.approve

        async def open_url(url, label):
            self.urls.append(url)
            return self.opened

        self.turn = Turn(user, await new_conversation(user.id), emit=emit, ask_approval=ask, open_on_device=open_url)
        return await self.turn.run(text, **kwargs)

    @property
    def tasks(self):
        return self.turn.done_tasks


@pytest.fixture
def mark(signed_in):
    return Session(signed_in["user"]["id"])


@pytest.fixture
def connect(signed_in):
    async def go(provider, **secret):
        return await integrations.save(signed_in["user"]["id"], provider, secret, "test")
    return go


