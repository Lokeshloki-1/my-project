"""Uses Mark like a person on a Windows desktop: types commands in his window, and takes pictures.
Run: python -m tests.windows_demo <folder>. Gemini is a stand-in here; everything else is real."""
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
    "Open Chrome": ("Opening Chrome.", [("open_app", "Google Chrome")], "chrome"),
    "Open Notepad and type வணக்கம்": ("Opening Notepad and typing it.", [("open_app", "Notepad"), ("type_text", "வணக்கம், I am Mark")], "notepad"),
    "Close Chrome": ("Closing Chrome.", [("close_app", "Google Chrome")], None),
}


class Gemini(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_POST(self):
        asked = json.loads(self.rfile.read(int(self.headers["content-length"])))
        if "tts" in self.path:
            return self.send_error(404)
        reply, actions, _ = COMMANDS[asked["contents"][-1]["parts"][0]["text"]]
        text = json.dumps({"heard": "", "reply": reply, "actions": [{"name": n, "target": t} for n, t in actions]})
        body = json.dumps({"candidates": [{"content": {"parts": [{"text": text}]}}]}).encode()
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
    if program:
        opened = desktop._until(lambda: window(program), 30)
        assert opened, f"{command}: nothing opened"
        time.sleep(4)
        move(opened, split, 60 if program == "chrome" else high // 2, wide - split, high // 2 - 60, True)
    else:
        assert desktop._until(lambda: not window("chrome"), 15), "Chrome is still open"
    time.sleep(2)
    gui.screenshot(str(out / f"{number}.png"))
    print(command, "->", [w[1:] for w in desktop.windows()])
