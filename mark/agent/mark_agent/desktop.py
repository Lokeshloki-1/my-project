"""Screen, mouse, keyboard and applications."""

import base64
import io
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

from PIL import Image

from .config import Refused, home

MAX_SIDE = 1600
_last_size: tuple[int, int] | None = None  # size of the last full screenshot as the AI saw it


def package(png: bytes, full_screen: bool) -> dict:
    """Save the full-size PNG here and return a smaller JPEG for the AI."""
    global _last_size
    folder = home() / "screenshots"
    folder.mkdir(exist_ok=True)
    path: Path = folder / f"{datetime.now():%Y-%m-%d_%H-%M-%S-%f}.png"
    path.write_bytes(png)
    image = Image.open(io.BytesIO(png)).convert("RGB")
    image.thumbnail((MAX_SIDE, MAX_SIDE))
    out = io.BytesIO()
    image.save(out, "JPEG", quality=75)
    if full_screen:
        _last_size = image.size
    return {"path": str(path), "image": base64.b64encode(out.getvalue()).decode(), "width": image.width, "height": image.height}


def screen_png() -> bytes:
    import mss
    import mss.tools

    try:
        with mss.MSS() as screen:
            shot = screen.grab(screen.monitors[1])
            return mss.tools.to_png(shot.rgb, shot.size)
    except Exception as exc:  # noqa: BLE001 - differs per system: no display, no permission, Wayland
        hint = " Allow Screen Recording for your terminal in System Settings → Privacy." if sys.platform == "darwin" else ""
        raise Refused(f"The screen could not be captured.{hint}") from exc


def desktop_input(action: str, x=None, y=None, text=None, amount=-5) -> dict:
    try:
        import pyautogui
    except (Exception, SystemExit) as exc:  # noqa: BLE001 - no display; and on Linux it calls sys.exit() if tkinter is missing
        hint = " Run: sudo apt install python3-tk python3-dev" if sys.platform == "linux" else ""
        raise Refused(f"Mouse and keyboard control is not available on this computer.{hint}") from exc
    try:
        if action.endswith("click"):
            if x is None or y is None or _last_size is None:
                raise Refused("Take a screen screenshot first, then give x and y from it.")
            width, height = _last_size
            if not (0 <= x < width and 0 <= y < height):
                raise Refused("That position is outside the screen.")
            screen = pyautogui.size()
            px, py = x * screen.width / width, y * screen.height / height
            pyautogui.click(px, py, clicks=2 if action == "double_click" else 1, interval=0.1, button="right" if action == "right_click" else "left")
        elif action == "type":
            if not text:
                raise Refused("There is no text to type.")
            if text.isascii():
                pyautogui.write(text, interval=0.01)
            else:  # Tamil and other scripts go through the clipboard
                import pyperclip

                try:
                    before = pyperclip.paste()
                    pyperclip.copy(text)
                except pyperclip.PyperclipException as exc:
                    raise Refused("Typing this language needs a clipboard tool. On Linux run: sudo apt install xclip") from exc
                pyautogui.hotkey("command" if sys.platform == "darwin" else "ctrl", "v")
                time.sleep(0.3)
                pyperclip.copy(before)
        elif action == "press":
            keys = [k.strip().lower() for k in (text or "").split("+") if k.strip()]
            if not keys or any(k not in pyautogui.KEYBOARD_KEYS for k in keys):
                raise Refused("Unknown key.")
            pyautogui.hotkey(*keys)
        elif action == "scroll":
            pyautogui.scroll(amount * (120 if sys.platform == "win32" else 1))
        else:
            raise Refused("Unknown action.")
    except pyautogui.FailSafeException as exc:
        raise Refused("You moved the mouse to a screen corner, so I stopped.") from exc
    return {}


def is_running(process: str) -> bool:
    import psutil

    return any(process.lower() in (p.info["name"] or "").lower() for p in psutil.process_iter(["name"]))


def open_app(name: str, apps: dict) -> dict:
    app = apps.get(name.strip().lower())
    if not app:
        raise Refused(f"“{name}” is not in your allowed apps. Allowed: {', '.join(apps) or 'none'}.")
    try:
        subprocess.Popen(app["command"], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    except OSError as exc:
        raise Refused(f"{name} is not installed, or its command in the config is wrong.") from exc
    for _ in range(20):
        time.sleep(0.4)
        if is_running(app["process"]):
            return {"running": True}
    return {"running": False}
