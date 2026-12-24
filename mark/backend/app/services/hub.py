"""Live connections: browsers and desktop agents. In memory, so the backend must run as ONE process."""

import asyncio
import logging
import uuid
from collections import defaultdict

from fastapi import WebSocket

log = logging.getLogger(__name__)


class AgentError(Exception):
    """The desktop agent is missing, refused, or failed. The message is safe to show."""


class AgentLink:
    def __init__(self, ws: WebSocket, device_id: int, name: str):
        self.ws, self.device_id, self.name = ws, device_id, name
        self.permissions: dict = {}
        self.pending: dict[str, asyncio.Future] = {}

    async def call(self, command: str, args: dict, timeout: float = 60) -> dict:
        request_id = uuid.uuid4().hex
        future = self.pending[request_id] = asyncio.get_running_loop().create_future()
        try:
            await self.ws.send_json({"id": request_id, "command": command, "args": args})
            reply = await asyncio.wait_for(future, timeout)
        except asyncio.TimeoutError:
            raise AgentError("The computer did not answer in time, so I can't tell whether it worked.") from None
        except (RuntimeError, OSError):
            raise AgentError("The connection to the computer was lost.") from None
        finally:
            self.pending.pop(request_id, None)
        if not reply.get("ok"):
            raise AgentError(str(reply.get("error") or "The computer reported an error.")[:500])
        return reply.get("result") or {}

    def resolve(self, reply: dict) -> None:
        future = self.pending.get(str(reply.get("id")))
        if future and not future.done():
            future.set_result(reply)

    def close(self) -> None:
        for future in self.pending.values():
            if not future.done():
                future.set_result({"ok": False, "error": "The computer disconnected before finishing."})


class Hub:
    def __init__(self):
        self.browsers: dict[int, set[WebSocket]] = defaultdict(set)
        self.agents: dict[int, dict[int, AgentLink]] = defaultdict(dict)
        self._questions: dict[str, tuple[int, asyncio.Future]] = {}

    async def send(self, user_id: int, event: dict) -> int:
        """Send to all of the user's open tabs. Returns how many received it."""
        delivered = 0
        for ws in list(self.browsers.get(user_id, ())):
            delivered += await self.send_one(ws, event)
        return delivered

    @staticmethod
    async def send_one(ws: WebSocket, event: dict) -> bool:
        try:
            await asyncio.wait_for(ws.send_json(event), 10)
            return True
        except Exception:  # noqa: BLE001 - a closed or stuck tab must not break the turn
            return False

    def agent(self, user_id: int) -> AgentLink | None:
        links = self.agents.get(user_id)
        return list(links.values())[-1] if links else None

    async def ask(self, user_id: int, send, timeout: float):
        """Ask the user something and wait for `answer`. Returns None if they don't reply in time."""
        question_id = uuid.uuid4().hex
        future = asyncio.get_running_loop().create_future()
        self._questions[question_id] = (user_id, future)
        try:
            await send(question_id)
            return await asyncio.wait_for(future, timeout)
        except asyncio.TimeoutError:
            return None
        finally:
            self._questions.pop(question_id, None)

    def answer(self, user_id: int, question_id: str, value) -> bool:
        owner, future = self._questions.get(question_id, (None, None))
        if owner != user_id or future.done():
            return False
        future.set_result(value)
        return True


hub = Hub()
