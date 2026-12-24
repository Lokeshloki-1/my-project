import http.server
import os
import sys
import threading
import types

import pytest

from mark_agent import config, desktop
from mark_agent.browser import Browser, check_url
from mark_agent.client import Agent
from mark_agent.config import Refused
from mark_agent.files import Files

PAGE = """<!doctype html><title>Shop</title><body style="height:4000px">
<form role=search action="/found"><input type=search name=q aria-label="Search box"></form>
<a href="/about">About us</a> <button onclick="document.title='bought'">Buy now</button>
<button onclick="document.title='opened'">Show more</button>
<form action="/sent"><input name=note aria-label="Note"><button>Go</button></form>
<input type=password aria-label="Secret"></body>"""


@pytest.fixture(autouse=True)
def own_home(tmp_path, monkeypatch):
    monkeypatch.setenv("MARK_HOME", str(tmp_path / "mark"))


@pytest.fixture(scope="session")
def site():
    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write((PAGE if self.path == "/" else f"<title>{self.path}</title>ok").encode())

        def log_message(self, *_):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}/"
    server.shutdown()


@pytest.fixture
async def browser(site):
    b = Browser({"headless": True, "channel": "", "executable": os.getenv("MARK_TEST_CHROMIUM", ""), "allow_local_addresses": True})
    await b.open(site)
    yield b
    await b.close()


def number(page, label):
    return next(int(e[1:e.index("]")]) for e in page["elements"] if f": {label}" in e)


async def test_safe_clicks_and_search_run_at_once(browser):
    page = await browser.read()
    assert (await browser.click(number(page, "Show more")))["title"] == "opened"
    with pytest.raises(Refused):
        await browser.click(0)  # numbers are only good until the page changes
    page = await browser.read()
    result = await browser.type(number(page, "Search box"), "பருத்தி", press_enter=True)
    assert "/found?q=" in result["url"]


async def test_risky_actions_need_approval(browser):
    page = await browser.read()
    buy = number(page, "Buy now")
    ask = await browser.click(buy)
    assert ask["needs_approval"] == "Click “Buy now”" and ask["title"] == "Shop"
    with pytest.raises(Refused):
        await browser.click(buy, approved=True, expect="something else")
    assert (await browser.click(buy, approved=True, expect=ask["fingerprint"]))["title"] == "bought"
    page = await browser.read()
    assert "needs_approval" in await browser.click(number(page, "Go"))  # submits a form
    assert "needs_approval" in await browser.type(number(page, "Note"), "hi", press_enter=True)
    with pytest.raises(Refused, match="never types passwords"):
        await browser.type(number(page, "Secret"), "x")


async def test_scroll_and_back(browser, site):
    assert (await browser.move("scroll_down"))["scrolled"] > 0
    page = await browser.read()
    assert (await browser.click(number(page, "About us")))["url"].endswith("/about")
    assert (await browser.move("back"))["url"] == site


def test_addresses():
    check_url("https://www.youtube.com/", False)
    for bad in ("file:///etc/passwd", "http://localhost:8000", "http://192.168.1.1/", "http://127.0.0.1", "http://[::1]/", "javascript:1", "http://router/"):
        with pytest.raises(Refused):
            check_url(bad, False)


def test_files_stay_inside_allowed_folders(tmp_path):
    allowed, secret = tmp_path / "docs", tmp_path / "secret.txt"
    allowed.mkdir()
    secret.write_text("private")
    os.symlink(secret, allowed / "link.txt")
    files = Files([str(allowed)])
    files.write(str(allowed / "a.txt"), "வணக்கம்")
    assert files.read("a.txt")["text"] == "வணக்கம்"
    for bad in (str(secret), "../secret.txt", str(allowed / "link.txt")):
        with pytest.raises(Refused):
            files.read(bad)
    with pytest.raises(Refused):
        files.write(str(tmp_path / "new.txt"), "x")
    files.write("b.txt", "x")
    with pytest.raises(Refused):
        files.move("a.txt", "b.txt")  # never overwrites
    assert files.move("a.txt", "c.txt")["path"].endswith("c.txt")
    assert len(files.find("c.t")["items"]) == 1
    with pytest.raises(Refused):
        files.delete(str(allowed))
    files.delete("c.txt")
    assert not (allowed / "c.txt").exists()
    with pytest.raises(Refused):
        Files([]).read(str(secret))


async def test_permissions_are_enforced_here():
    agent = Agent()
    for command, args in (("screenshot", {"what": "screen"}), ("desktop_input", {"action": "press", "text": "a"}),
                          ("app_open", {"name": "chrome"}), ("file_list", {"path": "/"})):
        with pytest.raises(Refused, match="does not allow"):
            await agent.run(command, args)
    with pytest.raises(Refused, match="does not know"):
        await agent.run("browser_evaluate", {})


def test_config_is_private():
    config.save(config.load() | {"token": "secret"})
    assert config.path().stat().st_mode & 0o077 == 0


def test_only_listed_apps_open():
    apps = {"sleeper": {"command": ["sleep", "3"], "process": "sleep"}, "ghost": {"command": ["/no/such/app"], "process": "x"}}
    assert desktop.open_app("Sleeper", apps) == {"running": True}
    for name in ("ghost", "bash"):
        with pytest.raises(Refused):
            desktop.open_app(name, apps)


@pytest.mark.skipif(not os.getenv("DISPLAY"), reason="needs a screen")
def test_real_screen_and_mouse(monkeypatch):
    try:
        import tkinter  # noqa: F401
    except ImportError:  # PyAutoGUI imports it on Linux but does not need it here
        for name in ("tkinter", "tkinter.ttk"):
            monkeypatch.setitem(sys.modules, name, types.ModuleType(name))
        sys.modules["tkinter"].TkVersion = 8.6
        sys.modules["tkinter"].ttk, sys.modules["tkinter"].Event = sys.modules["tkinter.ttk"], object
    import pyautogui

    shot = desktop.package(desktop.screen_png(), True)
    desktop.desktop_input("click", x=shot["width"] // 2, y=shot["height"] // 4)
    position, size = pyautogui.position(), pyautogui.size()
    assert abs(position.x - size.width // 2) <= 2 and abs(position.y - size.height // 4) <= 2
    with pytest.raises(Refused):
        desktop.desktop_input("click", x=99999, y=0)
