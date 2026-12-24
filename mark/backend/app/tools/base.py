"""
How a tool works:

  - it takes validated arguments and returns a Result, or raises ToolError
  - Result.status is "succeeded" only when the outcome was checked, else "unverified"
  - anything sensitive calls `await ctx.approve(...)` first, which raises Declined unless the user says yes
"""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any

from pydantic import BaseModel

from ..models import User
from ..schemas import UserSettings


class ToolError(Exception):
    """The action failed. The message is safe to show."""


class Declined(Exception):
    """The user said no, or did not answer."""


@dataclass
class Result:
    text: str
    status: str = "succeeded"  # or "unverified"
    data: Any = None  # extra detail for the AI, treated as untrusted content
    image: str | None = None  # base64 JPEG


@dataclass
class Context:
    user: User
    settings: UserSettings
    conversation_id: int
    ask_approval: Callable[[str, list[tuple[str, str]]], Awaitable[bool | None]]
    open_on_device: Callable[[str, str], Awaitable[bool | None]]  # (url, label) -> opened?
    committed: bool = False  # the user approved, so the action must be allowed to finish
    on_waiting: Callable[[bool], Awaitable[None]] | None = field(default=None)

    async def approve(self, title: str, details: list[tuple[str, str]]) -> None:
        if self.on_waiting:
            await self.on_waiting(True)
        answer = await self.ask_approval(title, details)
        if self.on_waiting:
            await self.on_waiting(False)
        if answer is None:
            raise Declined("No answer to the approval request, so nothing was done.")
        if not answer:
            raise Declined("The user declined, so nothing was done.")
        self.committed = True


@dataclass
class Tool:
    name: str
    description: str
    group: str | None  # a ToolGroups field; None = always on
    args: type[BaseModel]
    run: Callable[[Context, Any], Awaitable[Result]]
    title: Callable[[Any], str]

    def schema(self) -> dict:
        parameters = self.args.model_json_schema()
        parameters.pop("title", None)
        return {"type": "function", "name": self.name, "description": self.description, "parameters": parameters, "strict": False}


REGISTRY: dict[str, Tool] = {}


def tool(name: str, description: str, args: type[BaseModel], group: str | None, title: Callable[[Any], str]):
    def register(fn):
        REGISTRY[name] = Tool(name, description, group, args, fn, title)
        return fn
    return register


class NoArgs(BaseModel):
    pass
