"""The user's computer, through the paired desktop agent. The agent checks its own local permissions again."""

import re
from urllib.parse import quote_plus, urlsplit

from pydantic import BaseModel, Field

from ..services.hub import AgentLink, hub
from .base import NoArgs, Result, ToolError, tool

SITES = {
    "instagram": "https://www.instagram.com/", "youtube": "https://www.youtube.com/", "google": "https://www.google.com/",
    "whatsapp": "https://web.whatsapp.com/", "telegram": "https://web.telegram.org/", "gmail": "https://mail.google.com/",
    "facebook": "https://www.facebook.com/", "x": "https://x.com/", "twitter": "https://x.com/", "linkedin": "https://www.linkedin.com/",
    "maps": "https://maps.google.com/", "calendar": "https://calendar.google.com/",
}


def clean_url(value: str) -> str:
    value = value.strip()
    if value.lower() in SITES:
        return SITES[value.lower()]
    if not re.match(r"^[a-z][a-z0-9+.-]*:", value, re.I) or re.match(r"^[\w.-]+:\d+(/|$)", value):
        value = "https://" + value
    parts = urlsplit(value)
    if parts.scheme not in ("http", "https") or not parts.hostname or "." not in parts.hostname:
        raise ToolError("Only normal web addresses (http or https) can be opened.")
    return value


def agent(ctx) -> AgentLink:
    link = hub.agent(ctx.user.id)
    if not link:
        raise ToolError("No computer is connected. Start the Mark desktop agent on it (see Connected Applications).")
    return link


def page(result: dict) -> str:
    return f"“{result.get('title') or 'Untitled'}” at {result.get('url')}"


class OpenSite(BaseModel):
    site: str = Field(description="A name such as youtube, or a full web address")


@tool("open_website", "Open a website on the user's screen. Works with or without the desktop agent.", OpenSite, "desktop_browser",
      lambda a: f"Open {a.site}")
async def open_website(ctx, a):
    url = clean_url(a.site)
    link = hub.agent(ctx.user.id)
    if link and link.permissions.get("browser"):
        result = await link.call("browser_open", {"url": url})
        return Result(f"Opened {page(result)} on {link.name}.")
    if await ctx.open_on_device(url, f"Open {urlsplit(url).hostname}"):
        return Result(f"Opened {url} in a new tab. Without the desktop agent I can't see or control that page.")
    raise ToolError("The page did not open.")


class SearchScreen(BaseModel):
    query: str = Field(min_length=1, max_length=300)


@tool("search_google", "Show Google results for something on the user's screen.", SearchScreen, "desktop_browser",
      lambda a: f"Search Google for {a.query}")
async def search_google(ctx, a):
    return await open_website(ctx, OpenSite(site=f"https://www.google.com/search?q={quote_plus(a.query)}"))


@tool("read_page", "Read the page open in Mark's browser: its text, plus numbered buttons, links and fields for click_page and type_page.",
      NoArgs, "desktop_browser", lambda a: "Read the open web page")
async def read_page(ctx, a):
    result = await agent(ctx).call("browser_read", {})
    return Result(f"Read {page(result)}.", data=result)


async def browser_step(ctx, command: str, args: dict) -> dict:
    """Run a browser step. If the agent says it could send, buy or delete something, ask the user and repeat."""
    link = agent(ctx)
    result = await link.call(command, args)
    if result.get("needs_approval"):
        await ctx.approve("Allow this on the web page?", [
            ("Action", result["needs_approval"]), ("Page", page(result)), *([("Text", args["text"])] if args.get("text") else []),
        ])
        result = await link.call(command, {**args, "approved": True, "expect": result["fingerprint"]})
    return result


class Click(BaseModel):
    element: int = Field(description="Number from read_page")


@tool("click_page", "Click a button or link on the page open in Mark's browser. Call read_page first.", Click, "desktop_browser",
      lambda a: "Click on the web page")
async def click_page(ctx, a):
    result = await browser_step(ctx, "browser_click", {"element": a.element})
    return Result(f"Clicked “{result['label']}”. The page is now {page(result)}. Read the page to see the effect.", data=result.get("text"))


class TypePage(BaseModel):
    element: int = Field(description="Number from read_page")
    text: str = Field(max_length=5000)
    press_enter: bool = False


@tool("type_page", "Type into a field on the page open in Mark's browser. Call read_page first. Never for passwords or card details.",
      TypePage, "desktop_browser", lambda a: "Type on the web page")
async def type_page(ctx, a):
    result = await browser_step(ctx, "browser_type", a.model_dump())
    return Result(f"Typed into “{result['label']}”. The page is now {page(result)}.", data=result.get("text"))


class Move(BaseModel):
    action: str = Field(pattern="^(scroll_down|scroll_up|back|forward|reload)$")


@tool("move_page", "Scroll, go back, go forward or reload in Mark's browser.", Move, "desktop_browser", lambda a: a.action.replace("_", " ").capitalize())
async def move_page(ctx, a):
    result = await agent(ctx).call("browser_move", {"action": a.action})
    return Result(f"Done. Now on {page(result)}{', ' + str(result['scrolled']) + '% down the page' if 'scrolled' in result else ''}.")


class Shot(BaseModel):
    what: str = Field(default="screen", pattern="^(screen|page)$", description="'page' = only Mark's browser")


@tool("take_screenshot", "Take a screenshot of the user's computer screen or of Mark's browser page, save it there, and look at it.", Shot,
      "screenshots", lambda a: f"Take a screenshot of the {a.what}")
async def take_screenshot(ctx, a):
    result = await agent(ctx).call("screenshot", {"what": a.what})
    return Result(f"Screenshot saved on the computer as {result['path']}.", image=result["image"],
                  data={"width": result["width"], "height": result["height"]})


class App(BaseModel):
    name: str = Field(max_length=60)


@tool("open_app", "Open a desktop application (e.g. chrome, whatsapp, telegram, notepad). Only apps the user allowed on the agent.", App,
      "desktop_apps", lambda a: f"Open {a.name}")
async def open_app(ctx, a):
    result = await agent(ctx).call("app_open", {"name": a.name})
    if result.get("running"):
        return Result(f"{a.name} is open.")
    return Result(f"I started {a.name}, but could not confirm that it is running.", "unverified")


class DesktopInput(BaseModel):
    action: str = Field(pattern="^(click|double_click|right_click|type|press|scroll)$")
    x: int | None = Field(default=None, description="Pixels in the latest full screenshot")
    y: int | None = None
    text: str | None = Field(default=None, max_length=2000, description="Text to type, or keys to press such as 'enter' or 'ctrl+c'")
    amount: int = Field(default=-5, ge=-50, le=50, description="Scroll steps; negative is down")
    target: str = Field(max_length=200, description="In plain words, what this clicks or types into. The user sees this.")


@tool("desktop_input", "Use the real mouse or keyboard on the user's computer. Take a screen screenshot first. Prefer the page tools for websites.",
      DesktopInput, "desktop_input", lambda a: f"{a.action.replace('_', ' ').capitalize()}: {a.target}")
async def desktop_input(ctx, a):
    link = agent(ctx)
    if ctx.settings.confirm_desktop_input:
        await ctx.approve("Allow mouse or keyboard control?", [
            ("Action", a.action.replace("_", " ")), ("On", a.target), *([("Text / keys", a.text)] if a.text else []),
        ])
    await link.call("desktop_input", a.model_dump(exclude={"target"}))
    return Result("Input sent. Take a screenshot to check the effect.", "unverified")


# --- Files ------------------------------------------------------------------

class Path(BaseModel):
    path: str = Field(default="", max_length=1000, description="Path inside an allowed folder. Empty lists the allowed folders.")


@tool("list_files", "List a folder on the user's computer.", Path, "files", lambda a: f"List files {a.path}".strip())
async def list_files(ctx, a):
    result = await agent(ctx).call("file_list", {"path": a.path})
    return Result(f"{len(result['items'])} item(s).", data=result)


class FindFiles(BaseModel):
    name: str = Field(min_length=2, max_length=100)


@tool("find_files", "Find files by name in the allowed folders on the user's computer.", FindFiles, "files", lambda a: f"Find file “{a.name}”")
async def find_files(ctx, a):
    result = await agent(ctx).call("file_find", {"name": a.name})
    return Result(f"{len(result['items'])} match(es).", data=result)


class ReadFile(BaseModel):
    path: str = Field(min_length=1, max_length=1000)


@tool("read_file", "Read a text, PDF or Word file on the user's computer.", ReadFile, "files", lambda a: f"Read {a.path}")
async def read_file(ctx, a):
    result = await agent(ctx).call("file_read", {"path": a.path})
    return Result(f"Read {result['path']}{' (only the first part; it is long)' if result['cut'] else ''}.", data=result["text"])


class WriteFile(BaseModel):
    path: str = Field(min_length=1, max_length=1000)
    content: str = Field(max_length=200_000)


@tool("write_file", "Create or replace a text file on the user's computer. The user approves it first.", WriteFile, "files", lambda a: f"Write {a.path}")
async def write_file(ctx, a):
    await ctx.approve("Write this file?", [("File", a.path), ("Content", a.content[:1500])])
    result = await agent(ctx).call("file_write", a.model_dump())
    return Result(f"Saved {result['path']} ({result['size']} bytes).")


class MoveFile(BaseModel):
    source: str = Field(min_length=1, max_length=1000)
    destination: str = Field(min_length=1, max_length=1000)


@tool("move_file", "Move or rename a file on the user's computer. The user approves it first.", MoveFile, "files", lambda a: f"Move {a.source}")
async def move_file(ctx, a):
    await ctx.approve("Move this file?", [("From", a.source), ("To", a.destination)])
    result = await agent(ctx).call("file_move", a.model_dump())
    return Result(f"Moved to {result['path']}.")


@tool("delete_file", "Move a file on the user's computer to the recycle bin. The user approves it first.", ReadFile, "files", lambda a: f"Delete {a.path}")
async def delete_file(ctx, a):
    await ctx.approve("Move this file to the recycle bin?", [("File", a.path)])
    result = await agent(ctx).call("file_delete", {"path": a.path})
    return Result(f"{result['path']} is now in the recycle bin.")
