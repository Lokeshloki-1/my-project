"""Really opens, uses and closes Notepad. Skipped on anything but Windows."""
import subprocess
import sys
import webbrowser
from pathlib import Path

import pytest

from server import desktop

pytestmark = pytest.mark.skipif(sys.platform != "win32", reason="needs Windows")


def do(name, target=""):
    step = desktop.run([{"name": name, "target": target}], "Mark")[0]
    print(name, target, "->", step, "| open:", [w[1:] for w in desktop.windows()])
    return step


def test_apps_are_listed():
    names = [name for name, _ in desktop.installed_apps()]
    print(names)
    assert len(names) > 5


def test_notepad_from_open_to_close():
    subprocess.run(["taskkill", "/f", "/im", "notepad.exe"], capture_output=True)
    assert not do("close_app", "Notepad")["ok"]
    assert do("open_app", "note pad") == {"ok": True, "message": "Opened Notepad"}
    assert do("scroll_down")["ok"]
    assert do("close_app", "Notepad") == {"ok": True, "message": "Closed Notepad"}


def test_chrome_from_open_to_close():
    assert do("open_app", "Chrome")["ok"]  # the very first start of Chrome can take longer than Mark waits
    assert desktop._until(lambda: any(program == "chrome" for *_, program in desktop.windows()), 30)
    assert do("open_app", "Chrome") == {"ok": True, "message": "Opened Google Chrome"}
    assert do("switch_tab", "next")["ok"] and do("scroll_down")["ok"]
    assert do("close_app", "Chrome") == {"ok": True, "message": "Closed Chrome"}


def test_typing_tamil_and_unsaved_work_is_kept():
    steps = desktop.run([{"name": "open_app", "target": "Notepad"}, {"name": "type_text", "target": "வணக்கம் hello"}], "Mark")
    assert [s["ok"] for s in steps] == [True, True]
    from ctypes import create_unicode_buffer
    front = desktop.user32.GetForegroundWindow()
    edit = desktop.user32.FindWindowExW(front, None, "Edit", None)
    if edit:  # the classic Notepad, as on Windows 10
        text = create_unicode_buffer(100)

        def arrived():
            desktop.user32.SendMessageW(edit, 0x000D, 100, text)
            return text.value == "வணக்கம் hello"

        assert desktop._until(arrived, 3), text.value
        step = do("close_app", "Notepad")
        assert not step["ok"] and "save" in step["message"]
    subprocess.run(["taskkill", "/f", "/im", "notepad.exe"], capture_output=True)


def test_screenshot_is_saved():
    step = do("screenshot")
    assert step["ok"] and (Path.home() / "Pictures" / "Mark" / step["message"].split(": ")[1]).stat().st_size > 1000


def test_websites(monkeypatch):
    opened = []
    monkeypatch.setattr(webbrowser, "open", lambda url: opened.append(url) or True)
    for name, target in [("open_website", "YouTube"), ("open_app", "Telegram"), ("open_website", "example.com"),
                         ("open_website", "file:///C:/x"), ("search_youtube", "ilaiyaraaja songs")]:
        assert do(name, target)["ok"]
    assert opened == ["https://www.youtube.com", "https://web.telegram.org", "https://example.com",
                      "https://www.google.com/search?q=file%3A%2F%2F%2FC%3A%2Fx", "https://www.youtube.com/results?search_query=ilaiyaraaja+songs"]
