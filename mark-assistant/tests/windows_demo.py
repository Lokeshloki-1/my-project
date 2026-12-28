"""Uses Mark like a person on a Windows desktop: types commands in his window, and takes pictures.
Run: python -m tests.windows_demo <folder>. Gemini is a stand-in here; everything else is real."""
import base64
import json
import os
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

os.environ["GEMINI_API_KEY"] = "stand-in"
import uvicorn  # noqa: E402

from server import desktop, gemini, main  # noqa: E402

COMMANDS = {
    "Mark, Chrome open pannu": ("Chrome திறந்துவிட்டேன்.", [("open_app", "Google Chrome")], "chrome"),
    "Mark, Notepad la shopping list ezhuthu": ("Notepad திறக்கிறேன்.", [("open_app", "Notepad"), ("use_screen", "Write a shopping list")], "notepad"),
    "Mark, Downloads open pannu": ("Downloads திறந்துவிட்டேன்.", [("open_folder", "downloads")], "explorer"),
}
# What the stand-in chooses when it is shown the screen
STEPS = [("click", ""), ("type", "Shopping list: பால், அரிசி, tomato, onion"), ("done", "")]


class Gemini(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_POST(self):
        asked = json.loads(self.rfile.read(int(self.headers["content-length"])))
        if "tts" in self.path:
            sound = {"mimeType": "audio/L16;rate=24000", "data": base64.b64encode(bytes(24000)).decode()}  # half a second of silence
            return self.send({"inlineData": sound})
        parts = asked["contents"][-1]["parts"]
        if len(parts) == 2:  # a step on the screen: aim at the middle of the window in front
            do, words = STEPS.pop(0)
            box = desktop.wintypes.RECT()
            desktop.user32.GetWindowRect(desktop.user32.GetForegroundWindow(), desktop.ctypes.byref(box))
            size = desktop._gui().size()
            text = json.dumps({"seen": "Notepad is open", "do": do, "text": words, "effect": "none", "say": "பட்டியலை எழுதிவிட்டேன்.",
                               "x": (box.left + box.right) * 500 // size[0], "y": (box.top + box.bottom) * 500 // size[1]})
        else:
            reply, actions, _ = COMMANDS[parts[0]["text"]]
            text = json.dumps({"heard": "", "reply": reply, "actions": [{"name": n, "target": t, "allow": "none"} for n, t in actions]})
        self.send({"text": text})

    def send(self, part):
        body = json.dumps({"candidates": [{"content": {"parts": [part]}}]}).encode()
        self.send_response(200)
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def window(program):
    return next((h for h, _, p in desktop.windows() if p == program), None)


out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
google = ThreadingHTTPServer(("127.0.0.1", 9911), Gemini)
threading.Thread(target=google.serve_forever, daemon=True).start()
gemini.API = "http://127.0.0.1:9911/"
threading.Thread(target=uvicorn.run, args=(main.app,), kwargs={"port": 8766, "log_level": "warning"}, daemon=True).start()
time.sleep(4)
main.open_window("http://localhost:8766")
mark = desktop._until(lambda: window("msedge"), 40)
assert mark, "Mark's window did not open"
time.sleep(6)

gui, move = desktop._gui(), desktop.user32.MoveWindow
wide, high = gui.size()
print("screen", wide, high)
split = max(900, int(wide * 0.62))
for number, (command, (_, _, program)) in enumerate(COMMANDS.items(), 1):
    desktop._bring_forward(mark)
    move(mark, 0, 0, split, high - 50, True)
    time.sleep(1)
    gui.click(int(split * 0.76), high - 50 - 72)  # the chat box
    desktop._type(command)
    time.sleep(0.5)
    gui.press("enter")
    opened = desktop._until(lambda: window(program), 30)
    assert opened, f"{command}: nothing opened"
    time.sleep(9)
    desktop._bring_forward(mark)
    move(opened, split, 60, wide - split, high - 200, True)
    desktop._bring_forward(opened)
    time.sleep(1)
    gui.screenshot(str(out / f"{number}.png"))
    print(command, "->", [w[1:] for w in desktop.windows()])
    if program != "notepad":
        desktop.user32.PostMessageW(opened, 0x0010, 0, 0)  # close it
    else:
        desktop.user32.ShowWindow(opened, 6)
    time.sleep(1)
assert not STEPS, "the work on the screen was not finished"
