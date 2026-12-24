"""Connects to the Mark server and runs commands, checking local permissions every time."""

import asyncio
import json
import logging
import platform

import websockets
from websockets.exceptions import ConnectionClosed, InvalidStatus

from . import config, desktop
from .browser import Browser
from .config import Refused
from .files import Files

log = logging.getLogger("mark")


class Agent:
    def __init__(self):
        self.browser: Browser | None = None
        self.lock = asyncio.Lock()  # one mouse, one browser: one command at a time

    def _browser(self, cfg) -> Browser:
        if self.browser is None:
            self.browser = Browser(cfg["browser"])
        self.browser.config = cfg["browser"]
        return self.browser

    async def run(self, command: str, args: dict) -> dict:
        cfg = config.load()  # read each time, so `deny` takes effect at once

        def need(capability):
            if not cfg["permissions"][capability]:
                raise Refused(f"This computer does not allow Mark to {config.CAPABILITIES[capability]}. To allow it, run there: python -m mark_agent allow {capability}")

        if command.startswith("browser_"):
            need("browser")
            b = self._browser(cfg)
            actions = {"browser_open": b.open, "browser_read": b.read, "browser_click": b.click, "browser_type": b.type, "browser_move": b.move}
            if command in actions:
                return await actions[command](**args)
        elif command == "screenshot":
            if args.get("what") == "page":
                need("browser")
                return desktop.package(await self._browser(cfg).screenshot(), False)
            need("screenshot")
            return desktop.package(await asyncio.to_thread(desktop.screen_png), True)
        elif command == "desktop_input":
            need("input")
            return await asyncio.to_thread(desktop.desktop_input, **args)
        elif command == "app_open":
            need("apps")
            return await asyncio.to_thread(desktop.open_app, args["name"], cfg["apps"])
        elif command.startswith("file_"):
            need("files")
            files = Files(cfg["folders"])
            actions = {"file_list": files.list, "file_find": files.find, "file_read": files.read, "file_write": files.write,
                       "file_move": files.move, "file_delete": files.delete}
            if command in actions:
                return await asyncio.to_thread(actions[command], **args)
        raise Refused("This agent does not know that command. Please update it.")

    async def handle(self, ws, message: dict) -> None:
        command, reply = str(message.get("command")), {"id": message.get("id")}
        async with self.lock:
            try:
                reply |= {"ok": True, "result": await self.run(command, message.get("args") or {})}
                log.info("%s: done", command)
            except Refused as exc:
                reply |= {"ok": False, "error": str(exc)}
                log.info("%s: %s", command, exc)
            except Exception:  # noqa: BLE001 - always answer the server
                log.exception("%s failed", command)
                reply |= {"ok": False, "error": "The desktop agent had an unexpected error. See its window for details."}
        try:
            await ws.send(json.dumps(reply))
        except ConnectionClosed:
            log.warning("Lost the connection before the result of %s could be sent", command)

    @staticmethod
    async def announce(ws) -> None:
        """Tell the server what is allowed here, now and whenever it changes."""
        last = None
        while True:
            now = config.load()["permissions"]
            if now != last:
                await ws.send(json.dumps({"type": "hello", "platform": f"{platform.system()} {platform.release()}", "permissions": now}))
                last = now
            await asyncio.sleep(3)

    async def serve(self) -> int:
        cfg = config.load()
        url = cfg["server"].replace("http", "ws", 1) + "/api/agent"
        wait, jobs = 1, set()
        try:
            while True:
                try:
                    async with websockets.connect(url, additional_headers={"Authorization": f"Bearer {cfg['token']}"}, max_size=4_000_000) as ws:
                        log.info("Connected to %s. Press Ctrl+C to stop.", cfg["server"])
                        wait = 1
                        news = asyncio.create_task(self.announce(ws))
                        try:
                            async for raw in ws:
                                job = asyncio.create_task(self.handle(ws, json.loads(raw)))
                                jobs.add(job)
                                job.add_done_callback(jobs.discard)
                        finally:
                            news.cancel()
                    code = ws.close_code
                    if code in (4401, 4409):
                        log.error("Stopped: %s", "this computer was removed on the website." if code == 4401 else "the agent was started twice.")
                        return 1
                except InvalidStatus as exc:
                    if exc.response.status_code in (401, 403):
                        log.error("The server refused this computer. Pair it again from the Connected Applications page.")
                        return 1
                    log.warning("The server answered with error %s", exc.response.status_code)
                except (OSError, ConnectionClosed, TimeoutError) as exc:
                    log.warning("No connection (%s)", type(exc).__name__)
                log.info("Trying again in %s s", wait)
                await asyncio.sleep(wait)
                wait = min(wait * 2, 60)
        finally:
            for job in jobs:
                job.cancel()
            if self.browser:
                await self.browser.close()
