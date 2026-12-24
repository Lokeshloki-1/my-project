"""Settings on this computer (~/.mark/config.json). Only this computer can change them; the server can't."""

import json
import os
import sys
from pathlib import Path

CAPABILITIES = {
    "browser": "open and control web pages in Mark's own browser window",
    "screenshot": "take screenshots of your screen",
    "input": "use your mouse and keyboard",
    "apps": "open the applications in your allowed list",
    "files": "list, read and change files in the folders you choose",
}


class Refused(Exception):
    """Not allowed, or it failed. The message is shown to the user."""


def home() -> Path:
    path = Path(os.getenv("MARK_HOME", Path.home() / ".mark"))
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    return path


def default_apps() -> dict:
    """name -> command to start it, and the process name that proves it is running."""
    if sys.platform == "win32":
        def start(target):
            return ["cmd", "/c", "start", "", target]
        return {
            "chrome": {"command": start("chrome"), "process": "chrome"},
            "whatsapp": {"command": start("whatsapp:"), "process": "whatsapp"},
            "telegram": {"command": start("tg:"), "process": "telegram"},
            "notepad": {"command": ["notepad"], "process": "notepad"},
            "calculator": {"command": ["calc"], "process": "calc"},
        }
    if sys.platform == "darwin":
        return {name: {"command": ["open", "-a", app], "process": app} for name, app in {
            "chrome": "Google Chrome", "whatsapp": "WhatsApp", "telegram": "Telegram", "notes": "Notes", "calculator": "Calculator",
        }.items()}
    return {
        "chrome": {"command": ["google-chrome"], "process": "chrome"},
        "telegram": {"command": ["telegram-desktop"], "process": "telegram"},
        "calculator": {"command": ["gnome-calculator"], "process": "gnome-calculator"},
    }


DEFAULTS = {
    "server": "", "token": "",
    "permissions": {"browser": True, "screenshot": False, "input": False, "apps": False, "files": False},
    "folders": [],
    "browser": {"channel": "", "executable": "", "headless": False, "allow_local_addresses": False},
}


def path() -> Path:
    return home() / "config.json"


def load() -> dict:
    saved = json.loads(path().read_text("utf-8")) if path().exists() else {}
    return {
        **DEFAULTS, "apps": default_apps(), **saved,
        "permissions": {**DEFAULTS["permissions"], **saved.get("permissions", {})},
        "browser": {**DEFAULTS["browser"], **saved.get("browser", {})},
    }


def save(config: dict) -> None:
    temp = path().with_suffix(".tmp")
    fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)  # holds the pairing token
    with os.fdopen(fd, "w", encoding="utf-8") as file:
        json.dump(config, file, indent=2, ensure_ascii=False)
    temp.replace(path())
