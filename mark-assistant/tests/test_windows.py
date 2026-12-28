"""Really opens, uses and closes Notepad. Skipped on anything but Windows."""
import asyncio
import subprocess
import sys
import webbrowser
from pathlib import Path

import pytest

from server import desktop, gemini, screen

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


def text_in_notepad():
    from ctypes import create_unicode_buffer
    edit = desktop.user32.FindWindowExW(desktop.user32.GetForegroundWindow(), None, "Edit", None)
    text = create_unicode_buffer(200)
    desktop.user32.SendMessageW(edit, 0x000D, 200, text)
    return text.value


def test_work_on_the_real_screen(monkeypatch):
    """Gemini is a stand-in; the pictures, clicks and keys are real."""
    assert do("open_app", "Notepad")["ok"]
    steps, pictures = [("click", ""), ("type", "abc வணக்கம்"), ("key", "ctrl+a"), ("type", "done"), ("key", "win+r"), ("done", "")], []

    async def gemini_says(client, instructions, schema, contents):
        pictures.append(contents[0]["parts"][1]["inlineData"]["data"])
        what, text = steps[len(pictures) - 1]
        box = desktop.wintypes.RECT()
        desktop.user32.GetWindowRect(desktop.user32.GetForegroundWindow(), desktop.ctypes.byref(box))
        wide, high = desktop._gui().size()
        return {"seen": "", "do": what, "x": (box.left + box.right) * 500 // wide, "y": (box.top + box.bottom) * 500 // high,
                "text": text, "effect": "none", "say": ""}

    monkeypatch.setattr(gemini, "ask_json", gemini_says)
    out = asyncio.run(screen.work(None, "write done", "none", "Mark", screen.new_job()))
    print(out, [len(p) for p in pictures])
    assert out["ok"] and len(pictures) == 6 and min(map(len, pictures)) > 5000
    assert desktop._until(lambda: text_in_notepad() == "done", 3), text_in_notepad()
    subprocess.run(["taskkill", "/f", "/im", "notepad.exe"], capture_output=True)


def test_command_windows_are_off_limits():
    console = subprocess.Popen(["cmd.exe", "/k", "title Danger"], creationflags=subprocess.CREATE_NEW_CONSOLE)
    try:
        handle = desktop._until(lambda: next((h for h, t, _ in desktop.windows() if "Danger" in t), None), 10)
        desktop._bring_forward(handle)
        print("in front:", desktop.program_in_front())
        for what in ("type", "key"):
            with pytest.raises(desktop.DesktopError):
                screen.step({"do": what, "text": "enter", "x": 500, "y": 500})
    finally:
        console.kill()


def test_windows_folders_and_files():
    assert do("open_app", "Notepad")["ok"]
    front = desktop.user32.GetForegroundWindow()
    assert do("maximize_window", "Notepad")["ok"] and desktop.user32.IsZoomed(front)
    assert do("minimize_window", "Notepad")["ok"] and desktop.user32.IsIconic(front)
    subprocess.run(["taskkill", "/f", "/im", "notepad.exe"], capture_output=True)
    assert do("open_folder", "my downloads")["ok"]
    assert desktop._until(lambda: any(t == "Downloads" for _, t, _ in desktop.windows()), 10)
    assert do("close_app", "File Explorer")["ok"]
    file = Path.home() / "Documents" / "shopping list.txt"
    file.write_text("milk")
    assert do("open_file", "shopping list") == {"ok": True, "message": "Opened shopping list.txt"}
    assert desktop._until(lambda: any("shopping list" in t for _, t, _ in desktop.windows()), 10)
    subprocess.run(["taskkill", "/f", "/im", "notepad.exe"], capture_output=True)
    file.unlink()
    assert do("set_volume", "40")["ok"] and do("show_desktop")["ok"]


def test_shut_down_can_be_cancelled(monkeypatch):
    monkeypatch.setattr(subprocess, "run", lambda *a, **k: pytest.fail("must not run"))
    assert not do("cancel_shut_down")["ok"]
    assert do("shut_down")["ok"] and do("cancel_shut_down")["ok"] and not do("cancel_shut_down")["ok"]
