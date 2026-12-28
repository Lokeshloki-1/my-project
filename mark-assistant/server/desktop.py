"""Does things on the Windows desktop. Only the commands in ACTIONS can run; there is no way to run a free command."""
import ctypes
import difflib
import json
import os
import re
import subprocess
import sys
import threading
import time
import webbrowser
from datetime import datetime
from pathlib import Path
from urllib.parse import quote_plus

WINDOWS = sys.platform == "win32"
if WINDOWS:
    from ctypes import wintypes
    user32, kernel32 = ctypes.WinDLL("user32"), ctypes.WinDLL("kernel32")
    user32.GetForegroundWindow.restype = user32.WindowFromPoint.restype = user32.GetAncestor.restype = kernel32.OpenProcess.restype = wintypes.HANDLE
    for f, args in [
        (user32.GetWindowTextW, [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]),
        (user32.GetClassNameW, [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]),
        (user32.IsWindowVisible, [wintypes.HWND]), (user32.IsIconic, [wintypes.HWND]),
        (user32.ShowWindow, [wintypes.HWND, ctypes.c_int]), (user32.SetForegroundWindow, [wintypes.HWND]),
        (user32.PostMessageW, [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]),
        (user32.GetWindowThreadProcessId, [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]),
        (user32.WindowFromPoint, [wintypes.POINT]), (user32.GetAncestor, [wintypes.HWND, wintypes.UINT]),
        (user32.GetWindowRect, [wintypes.HWND, ctypes.POINTER(wintypes.RECT)]),
        (kernel32.OpenProcess, [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]),
        (kernel32.CloseHandle, [wintypes.HANDLE]),
        (kernel32.QueryFullProcessImageNameW, [wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD)]),
    ]:
        f.argtypes = args


class DesktopError(Exception):
    """Why a command could not be done, in words for the person."""


# ---------- finding the right app or website ----------
# What people say -> what Windows calls it
ALIASES = {
    "chrome": "google chrome", "edge": "microsoft edge", "vs code": "visual studio code", "vscode": "visual studio code",
    "code": "visual studio code", "microsoft word": "word", "ms word": "word", "microsoft excel": "excel", "ms excel": "excel",
    "microsoft powerpoint": "powerpoint", "ppt": "powerpoint", "calc": "calculator", "cmd": "command prompt",
    "explorer": "file explorer", "files": "file explorer", "file manager": "file explorer", "my computer": "file explorer",
    "this pc": "file explorer", "windows settings": "settings",
}
# Programs whose file name differs from what people call them
PROGRAMS = {"chrome": "google chrome", "msedge": "microsoft edge", "code": "visual studio code", "winword": "word",
            "powerpnt": "powerpoint", "explorer": "file explorer", "calculatorapp": "calculator", "cmd": "command prompt"}
SITES = {
    "youtube": "www.youtube.com", "linkedin": "www.linkedin.com", "telegram": "web.telegram.org", "whatsapp": "web.whatsapp.com",
    "gmail": "mail.google.com", "google": "www.google.com", "google maps": "maps.google.com", "maps": "maps.google.com",
    "google drive": "drive.google.com", "instagram": "www.instagram.com", "facebook": "www.facebook.com", "twitter": "x.com",
    "x": "x.com", "github": "github.com", "chatgpt": "chatgpt.com", "gemini": "gemini.google.com", "claude": "claude.ai",
    "netflix": "www.netflix.com", "amazon": "www.amazon.in", "flipkart": "www.flipkart.com", "spotify": "open.spotify.com",
}


def plain(name: str) -> str:
    words = re.sub(r"[^\w+]+|_", " ", name.lower()).split()
    return " ".join(w for w in words if w not in ("the", "app", "application")) or " ".join(words)


def wanted(target: str) -> str:
    return ALIASES.get(plain(target), plain(target))


def closeness(target: str, name: str) -> float:
    """How well a spoken name fits an app's name: 0 is not at all, 100 is the same."""
    t, n = target.split(), name.split()
    if not t or not n:
        return 0
    if "".join(t) == "".join(n):
        return 100
    if n[:len(t)] == t:
        return 90
    if len(target) >= 5 and "".join(n).startswith("".join(t)):
        return 85
    if set(t) <= set(n):
        return 80
    likeness = difflib.SequenceMatcher(None, "".join(t), "".join(n)).ratio()
    return likeness * 75 if likeness >= 0.8 else 0


def find_app(target: str, apps: list[tuple[str, str]]) -> tuple[str, str] | None:
    want, best = wanted(target), None
    for name, app_id in apps:
        n = plain(name)
        if re.search(r"\b(uninstall|help|readme|website|documentation|manual)\b", n) and n != want:
            continue
        score = (closeness(want, n), -len(n))
        if score[0] and (best is None or score > best[0]):
            best = (score, (name, app_id))
    return best and best[1]


_apps: list[tuple[str, str]] = []
_apps_lock = threading.Lock()


def installed_apps(refresh=False) -> list[tuple[str, str]]:
    """Everything in the Start menu, Store apps too. Read once, then kept, so commands are quick."""
    global _apps
    with _apps_lock:
        if WINDOWS and (refresh or not _apps):
            script = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; ConvertTo-Json -Compress @(Get-StartApps | Select-Object Name,AppID)"
            try:
                out = subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script],
                                     capture_output=True, timeout=30, creationflags=subprocess.CREATE_NO_WINDOW).stdout
                _apps = [(a["Name"], a["AppID"]) for a in json.loads(out.decode("utf-8-sig"))]
            except (OSError, ValueError, KeyError, TypeError, subprocess.TimeoutExpired) as e:
                print("Could not read the list of installed apps:", type(e).__name__)
        return _apps


# ---------- windows on the screen ----------
def windows() -> list[tuple[int, str, str]]:
    """(handle, title, program) of every window a person can see, front one first."""
    found = []

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def look(handle, _):
        if user32.IsWindowVisible(handle):
            text = ctypes.create_unicode_buffer(512)
            user32.GetClassNameW(handle, text, 512)
            if text.value not in ("Progman", "WorkerW", "Shell_TrayWnd"):  # the desktop and the taskbar
                user32.GetWindowTextW(handle, text, 512)
                if text.value:
                    found.append((handle, text.value, _program(handle)))
        return True

    user32.EnumWindows(look, 0)
    return found


def _program(handle) -> str:
    pid = wintypes.DWORD()
    user32.GetWindowThreadProcessId(handle, ctypes.byref(pid))
    process = kernel32.OpenProcess(0x1000, False, pid.value)  # may only ask for its name
    if not process:
        return ""
    try:
        path, size = ctypes.create_unicode_buffer(1024), wintypes.DWORD(1024)
        kernel32.QueryFullProcessImageNameW(process, 0, path, ctypes.byref(size))
        return Path(path.value).stem.lower()
    finally:
        kernel32.CloseHandle(process)


def belongs_to(target: str, title: str, program: str) -> bool:
    """Is this a window of the app? Titles end with the app's name: "Inbox - Google Chrome"."""
    want, sure = wanted(target), (80, 90, 100)  # not 85 or a likeness: closing must hit the right app
    if program in PROGRAMS:  # a browser's or folder's title can hold any other app's name
        return closeness(want, PROGRAMS[program]) in sure
    program, ending = plain(program), plain(re.split(r" [-–—] ", title)[-1])
    return closeness(want, program) in sure or closeness(program, want) in sure or closeness(want, ending) in sure


def is_mark(title: str, name: str) -> bool:
    return bool(re.fullmatch(re.escape(name) + r"( - .+| and \d+ more pages? - .+)?", title))


def _bring_forward(handle):
    if user32.GetForegroundWindow() == handle:
        return
    if user32.IsIconic(handle):
        user32.ShowWindow(handle, 9)  # restore
    _gui().press("alt")  # Windows lets a program change the front window only after a key press
    user32.SetForegroundWindow(handle)
    _until(lambda: user32.GetForegroundWindow() == handle, 1)  # so the next command reaches it


def _until(check, seconds):
    end = time.monotonic() + seconds
    while not (result := check()) and time.monotonic() < end:
        time.sleep(0.1)
    return result


def _gui():
    import pyautogui  # needs a real screen, so it is loaded only when used
    pyautogui.PAUSE = 0.03
    return pyautogui


def _work_window(name: str) -> int:
    """The window a command is about. If Mark is in front, that is the one used just before."""
    open_now, front = windows(), user32.GetForegroundWindow()
    if any(handle == front and not is_mark(title, name) for handle, title, _ in open_now):
        return front
    for other, title, _ in open_now:
        if not is_mark(title, name) and not user32.IsIconic(other):
            _bring_forward(other)
            if _until(lambda: user32.GetForegroundWindow() == other, 1):
                return other
            break
    raise DesktopError("Click the window you want me to use, then say it again.")


def program_in_front() -> str:
    return _program(user32.GetForegroundWindow())


def program_at(x: int, y: int) -> str:
    return _program(user32.GetAncestor(user32.WindowFromPoint(wintypes.POINT(x, y)), 2))  # 2: the whole window, not a button in it


def step_aside(name: str):
    """Mark minimises his own window, so that he sees the app he is to work in."""
    for handle, title, _ in windows():
        if is_mark(title, name) and not user32.IsIconic(handle):
            user32.ShowWindow(handle, 6)
            time.sleep(0.4)


def _window_of(target: str, name: str) -> int:
    if not target:
        return _work_window(name)
    for handle, title, program in windows():
        if belongs_to(target, title, program) and not is_mark(title, name):
            return handle
    raise DesktopError(f"{target} is not open.")


# ---------- the commands. Each returns what was done. ----------
def open_app(target, name):
    app = find_app(target, installed_apps()) or find_app(target, installed_apps(refresh=True))
    if not app:
        if site := SITES.get(plain(target)):
            _browse(f"https://{site}")
            return f"{target} is not installed, so I opened {site}"
        raise DesktopError(f"I could not find an app called {target} on this computer.")
    title, app_id = app
    before = {handle for handle, *_ in windows()}
    subprocess.Popen(["explorer.exe", f"shell:AppsFolder\\{app_id}"])

    def appeared():
        mine = [h for h, t, p in windows() if belongs_to(title, t, p) and not is_mark(t, name)]
        return next((h for h in mine if h not in before or h == user32.GetForegroundWindow()), None)

    handle = _until(appeared, 3)
    if not handle:  # an app that was already open shows the window it had
        handle = next((h for h, t, p in windows() if belongs_to(title, t, p) and not is_mark(t, name)), None)
    if handle:
        _bring_forward(handle)
        return f"Opened {title}"
    return f"Started {title}. Its window has not appeared yet"


def close_app(target, name):
    def mine():
        return [h for h, t, p in windows() if belongs_to(target, t, p) and not is_mark(t, name)]

    handles = mine()
    if not handles:
        raise DesktopError(f"{target} is not open.")
    for handle in handles:
        user32.PostMessageW(handle, 0x0010, 0, 0)  # the same as clicking X, so unsaved work is asked about
    if not _until(lambda: not set(mine()) & set(handles), 3):
        raise DesktopError(f"I asked {target} to close, but it is still open. It may be asking you to save.")
    return f"Closed {target}"


def _browse(url):
    if not webbrowser.open(url):
        raise DesktopError("The browser did not open.")


def open_website(target, name):
    site = SITES.get(plain(target)) or re.sub(r"^https?://", "", target.strip().lower())
    if not re.fullmatch(r"([a-z0-9-]+\.)+[a-z]{2,}(/[\w./?=&%+~-]*)?", site):
        return search_google(target, name)
    _browse(f"https://{site}")
    return f"Opened {site}"


def search_google(target, name):
    _browse(f"https://www.google.com/search?q={quote_plus(target)}")
    return f"Searched Google for {target}"


def search_youtube(target, name):
    _browse(f"https://www.youtube.com/results?search_query={quote_plus(target)}")
    return f"Searched YouTube for {target}"


def _scroll(amount, name):
    box = wintypes.RECT()
    user32.GetWindowRect(_work_window(name), ctypes.byref(box))
    gui = _gui()
    x, y = gui.position()
    if not (box.left < x < box.right and box.top < y < box.bottom):  # Windows scrolls what is under the pointer
        gui.moveTo((box.left + box.right) // 2, (box.top + box.bottom) // 2)
    gui.scroll(amount)


def scroll_down(target, name):
    _scroll(-600, name)
    return "Scrolled down"


def scroll_up(target, name):
    _scroll(600, name)
    return "Scrolled up"


def type_text(target, name):
    _work_window(name)
    text = " ".join(target.split())  # no line breaks: they would press Enter and could send a message
    _type(text)
    return f"Typed: {text}"


def _type(text):
    """Types any language. PyAutoGUI can type only English letters."""
    class Key(ctypes.Structure):
        _fields_ = [("vk", wintypes.WORD), ("scan", wintypes.WORD), ("flags", wintypes.DWORD),
                    ("time", wintypes.DWORD), ("extra", ctypes.c_size_t)]

    class Any(ctypes.Union):
        _fields_ = [("key", Key), ("size", ctypes.c_byte * (32 if ctypes.sizeof(ctypes.c_void_p) == 8 else 24))]

    class Input(ctypes.Structure):
        _fields_ = [("type", wintypes.DWORD), ("any", Any)]

    units = memoryview(text.encode("utf-16-le")).cast("H")
    events = [Input(1, Any(key=Key(0, u, flags, 0, 0))) for u in units for flags in (4, 4 | 2)]  # down, up
    if user32.SendInput(len(events), (Input * len(events))(*events), ctypes.sizeof(Input)) != len(events):
        raise DesktopError("Windows did not let me type in this window.")


def switch_tab(target, name):
    _work_window(name)
    back = "prev" in target.lower() or "back" in target.lower()
    _gui().hotkey(*(["ctrl", "shift", "tab"] if back else ["ctrl", "tab"]))
    return "Went to the previous tab" if back else "Went to the next tab"


KEYS = ["enter", "escape", "space", "tab", "backspace", "up", "down", "left", "right",
        "volumeup", "volumedown", "volumemute", "playpause"]


def press_key(target, name):
    key = re.sub(r"[\W_]+", "", target.lower())
    if key not in KEYS:
        raise DesktopError(f"I can not press {target}.")
    if key.startswith("volume") or key == "playpause":
        _gui().press(key, presses=5 if key in ("volumeup", "volumedown") else 1)
    else:
        _work_window(name)
        _gui().press(key)
    return f"Pressed {key}"


def screenshot(target, name):
    folder = Path.home() / "Pictures" / "Mark"
    folder.mkdir(parents=True, exist_ok=True)
    file = folder / f"{datetime.now():%Y-%m-%d %H-%M-%S}.png"
    _gui().screenshot(str(file))
    return f"Screenshot saved in Pictures, in the folder Mark: {file.name}"


def minimize_window(target, name):
    user32.ShowWindow(_window_of(target, name), 6)
    return f"Minimised {target or 'the window'}"


def maximize_window(target, name):
    handle = _window_of(target, name)
    _bring_forward(handle)
    user32.ShowWindow(handle, 3)
    return f"Maximised {target or 'the window'}"


def show_desktop(target, name):
    _gui().hotkey("win", "d")
    return "Showed the desktop"


FOLDERS = {"desktop": "Desktop", "documents": "Personal", "downloads": "Downloads", "pictures": "My Pictures", "music": "My Music",
           "videos": "My Video", "this pc": "MyComputerFolder", "recycle bin": "RecycleBinFolder"}


def open_folder(target, name):
    want = re.sub(r"^my | folder$", "", plain(target))
    if want not in FOLDERS:
        raise DesktopError(f"I can open these folders: {', '.join(FOLDERS)}.")
    subprocess.Popen(["explorer.exe", f"shell:{FOLDERS[want]}"])
    return f"Opened the folder {want}"


# Files that only show something. Programs and scripts are left out on purpose.
FILE_TYPES = set(".pdf .doc .docx .odt .rtf .txt .csv .xls .xlsx .ods .ppt .pptx .odp .jpg .jpeg .png .gif .bmp .webp .heic "
                 ".mp3 .wav .m4a .flac .ogg .wma .mp4 .mkv .avi .mov .wmv .webm".split())


def find_file(target: str, places: list[Path]) -> Path | None:
    """The file whose name fits best; of equals, the newest. Gives up looking after a few seconds."""
    best, end = None, time.monotonic() + 6
    want, kind = Path(target).stem, Path(target).suffix.lower()
    want = plain(want if kind in FILE_TYPES else target)
    for place in places:
        for folder, inside, files in os.walk(place):
            inside[:] = [d for d in inside if not d.startswith((".", "$")) and d not in ("node_modules", "AppData")]
            for file in files:
                path = Path(folder, file)
                if path.suffix.lower() not in FILE_TYPES or kind in FILE_TYPES and path.suffix.lower() != kind:
                    continue
                if fits := closeness(want, plain(path.stem)):
                    try:
                        score = (fits, path.stat().st_mtime)
                    except OSError:
                        continue
                    if best is None or score > best[0]:
                        best = (score, path)
            if time.monotonic() > end:
                return best and best[1]
    return best and best[1]


def open_file(target, name):
    homes = {Path.home(), *(Path(os.environ[k]) for k in ("OneDrive",) if os.getenv(k))}
    file = find_file(target, [h / f for h in homes for f in ("Desktop", "Documents", "Downloads", "Pictures", "Music", "Videos")])
    if not file:
        raise DesktopError(f"I found no file called {target} in your Desktop, Documents, Downloads, Pictures, Music or Videos.")
    os.startfile(file)
    return f"Opened {file.name}"


def set_volume(target, name):
    found = re.search(r"\d+", target)
    if not found:
        raise DesktopError("Tell me the volume as a number from 0 to 100.")
    level = min(100, int(found.group()))
    _gui().press("volumedown", presses=50)  # each press is 2 percent, so this reaches 0
    _gui().press("volumeup", presses=round(level / 2))
    return f"Set the volume to {level}"


def lock_computer(target, name):
    if not user32.LockWorkStation():
        raise DesktopError("Windows did not lock.")
    return "Locked the computer"


_power: threading.Timer | None = None


def _turn_off(option, words):
    global _power
    if _power:
        _power.cancel()
    # Without /f, so Windows still asks about unsaved work
    _power = threading.Timer(30, subprocess.run, [["shutdown.exe", option, "/t", "0"]])
    _power.daemon = True
    _power.start()
    return f"{words} in 30 seconds. Say cancel to stop it"


def shut_down(target, name):
    return _turn_off("/s", "Shutting down")


def restart(target, name):
    return _turn_off("/r", "Restarting")


def cancel_shut_down(target, name):
    global _power
    if not (_power and _power.is_alive()):
        raise DesktopError("There is nothing to cancel.")
    _power.cancel()
    _power = None
    return "Cancelled. The computer stays on"


ACTIONS = {f.__name__: f for f in (open_app, close_app, open_website, search_google, search_youtube, scroll_up, scroll_down,
                                   type_text, switch_tab, press_key, screenshot, minimize_window, maximize_window, show_desktop,
                                   open_folder, open_file, set_volume, lock_computer, shut_down, restart, cancel_shut_down)}
NEEDS_TARGET = {"open_app", "close_app", "open_website", "search_google", "search_youtube", "type_text", "press_key",
                "open_folder", "open_file", "set_volume"}
_one_at_a_time = threading.Lock()


def run(actions: list[dict], name: str) -> list[dict]:
    """Does the commands in order and stops at the first that fails. Says truthfully what happened to each."""
    steps = []
    with _one_at_a_time:
        for action in actions:
            try:
                if not WINDOWS:
                    raise DesktopError("I can control only a Windows computer.")
                if action["name"] in NEEDS_TARGET and not action["target"]:
                    raise DesktopError("I did not catch the name. Please say it again.")
                steps.append({"ok": True, "message": ACTIONS[action["name"]](action["target"], name)})
            except DesktopError as e:
                steps.append({"ok": False, "message": str(e)})
                break
            except Exception as e:  # one failed command must not stop Mark
                print(f"{action['name']} failed: {type(e).__name__}: {e}")
                steps.append({"ok": False, "message": "Windows did not let me do that."})
                break
    return steps
