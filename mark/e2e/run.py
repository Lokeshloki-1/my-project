"""
Full check of Mark: real website, real backend, real desktop agent and a real browser.
Only OpenAI is replaced, by backend/tests/fake_openai.py. Needs an empty PostgreSQL database.

    cd frontend && npm run build && cd ..
    E2E_DATABASE_URL=postgresql+psycopg://mark:...@localhost:5432/mark_e2e python e2e/run.py [folder for screenshots]
"""

import contextlib
import http.server
import json
import math
import os
import re
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
import wave
from pathlib import Path

from cryptography.fernet import Fernet
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
WORK = Path(tempfile.mkdtemp(prefix="mark-e2e-"))
SHOTS = Path(sys.argv[1]) if len(sys.argv) > 1 else WORK
SHOTS.mkdir(parents=True, exist_ok=True)
CHROMIUM = os.getenv("MARK_TEST_CHROMIUM") or None
WEB, API, AI = "http://localhost:5199", "http://localhost:8199", "http://127.0.0.1:9199"
PAGES = {"/": "Vanakkam", "/voice": "Voice chat", "/chat": "Text chat", "/connections": "Connected apps", "/history": "Task history", "/contacts": "Contacts",
         "/automation": "Automation", "/memory": "Memory", "/integrations": "API integrations", "/profile": "Profile & security"}
running = []


def start(name, args, cwd, **env):
    log = open(WORK / f"{name}.log", "w")  # noqa: SIM115 - lives as long as the process
    running.append(subprocess.Popen(args, cwd=cwd, env=os.environ | env, stdout=log, stderr=subprocess.STDOUT))
    return running[-1]


def wait_for(url):
    for _ in range(150):
        with contextlib.suppress(OSError):
            return urllib.request.urlopen(url, timeout=2)
        time.sleep(0.1)
    raise SystemExit(f"{url} did not start. Logs: {WORK}")


def heard(text):
    """What speech recognition will return next."""
    req = urllib.request.Request(f"{AI}/transcript", json.dumps({"text": text}).encode(), {"Content-Type": "application/json"})
    urllib.request.urlopen(req)


def microphone():
    """A sound file used as the microphone: 1.5 s of voice-like sound every 7 s."""
    path, rate = WORK / "mic.wav", 48000
    with wave.open(str(path), "wb") as f:
        f.setparams((1, 2, rate, 0, "NONE", ""))
        for i in range(rate * 7):
            t = i / rate
            on = 1.5 < t < 3
            v = sum(math.sin(2 * math.pi * (140 + 25 * math.sin(3 * t)) * k * t) / k for k in range(1, 9)) * (0.6 + 0.4 * math.sin(25 * t)) if on else 0
            f.writeframesraw(struct.pack("<h", int(v * 7000)))
    return path


class Site(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        self.wfile.write(b"<title>Loom Shop</title><button onclick=\"document.title='Order placed'\">Buy now</button>")

    def log_message(self, *_):
        pass


def check(page):
    def step(name):
        print("  ok", name, flush=True)

    def tell(text):
        page.get_by_label("Message to Mark").fill(text)
        page.get_by_role("button", name="Send", exact=True).click()

    def shot(name):
        page.wait_for_timeout(400)
        page.screenshot(path=SHOTS / f"{name}.png")

    dialog = page.get_by_role("alertdialog")
    page.goto(WEB)
    page.get_by_role("button", name="Create an account").click()
    page.get_by_label("Your name").fill("Asha")
    page.get_by_label("Email").fill("asha@example.com")
    page.get_by_label("Password").fill("correct horse")
    page.wait_for_timeout(1300)
    shot("login")
    page.get_by_role("button", name="Create account").click()
    expect(page.get_by_role("heading", name="Vanakkam, Asha")).to_be_visible()
    expect(page.get_by_text("Mark is online").first).to_be_visible()
    step("register and connect")

    page.get_by_role("link", name="Connected apps").click()
    page.get_by_label("Computer name").fill("Office laptop")
    page.get_by_role("button", name="Pair a computer").click()
    code = page.locator("code").first
    expect(code).to_be_visible()
    home = WORK / "agent"
    home.mkdir()
    (home / "files").mkdir()
    (home / "config.json").write_text(json.dumps({
        "server": API, "token": code.inner_text(), "folders": [str(home / "files")], "permissions": {"browser": True, "files": True, "screenshot": True},
        "browser": {"headless": True, "executable": CHROMIUM or "", "allow_local_addresses": True}}))
    agent = start("agent", [sys.executable, "-m", "mark_agent", "run"], ROOT / "agent", MARK_HOME=str(home))
    expect(page.get_by_text(re.compile("Online · "))).to_be_visible(timeout=15000)
    page.get_by_role("button", name="I’ve copied it").click()
    step("pair the desktop agent")

    site = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Site)
    threading.Thread(target=site.serve_forever, daemon=True).start()
    page.get_by_role("link", name="Text chat").click()
    tell(f'do open_website {{"site": "http://127.0.0.1:{site.server_port}/"}}; then read_page {{}}; then click_page {{"element": 0}}')
    expect(dialog).to_contain_text("Buy now", timeout=20000)
    shot("approval")
    dialog.get_by_role("button", name="Decline").click()
    expect(page.get_by_text("Declined", exact=True)).to_be_visible()
    step("open a site, and decline a risky click")

    tell('do write_file {"path": "note.txt", "content": "hello from Mark"}')
    dialog.get_by_role("button", name="Approve").click(timeout=10000)
    expect(page.locator("main ol").get_by_text(re.compile("^succeeded: "))).to_be_visible()
    assert (home / "files" / "note.txt").read_text() == "hello from Mark"
    step("write a file after approval")
    shot("chat")

    page.get_by_role("link", name="Contacts").click()
    page.get_by_role("button", name="Add contact").click()
    page.get_by_label("Name", exact=True).fill("Anand")
    page.get_by_label("Phone / WhatsApp").fill("+919876543210")
    page.get_by_role("button", name="Save contact").click()
    page.get_by_role("button", name="Edit Anand").click()
    page.get_by_label("Email").fill("anand@example.com")
    page.get_by_role("button", name="Save contact").click()
    expect(page.get_by_text("+919876543210 · anand@example.com")).to_be_visible()
    step("add and edit a contact")

    page.get_by_role("link", name="Text chat").click()
    tell('do start_call {"contact_id": 1, "app": "phone"}')
    dialog.get_by_role("button", name="Approve").click(timeout=10000)
    expect(dialog.get_by_role("link", name="Open")).to_have_attribute("href", "tel:+919876543210", timeout=10000)
    dialog.get_by_role("button", name="Cancel").click()
    expect(dialog).to_be_hidden()
    expect(page.get_by_label("Stop", exact=True)).to_be_hidden()
    step("offer the phone dialer")

    tell('do send_whatsapp {"contact_id": 1, "message": "hi"}')
    expect(page.locator("main ol").get_by_text(re.compile("^failed: .*not connected", re.I))).to_be_visible(timeout=10000)
    step("say honestly that WhatsApp isn't connected")

    page.get_by_role("link", name="Voice chat").click()
    heard("hello there")
    page.get_by_role("button", name=re.compile("^Tap to talk")).click()
    expect(page.get_by_text("You said: hello there. That is all.").first).to_be_visible(timeout=20000)
    expect(page.get_by_text("Speaking. Talk over me to interrupt.")).to_be_visible(timeout=5000)
    shot("voice")
    step("tap to talk, and a spoken reply")

    page.get_by_role("button", name="Allow continuous listening").click()
    heard("someone else talking")
    expect(page.get_by_text("Choose how you want to talk")).to_be_visible()
    page.evaluate("Date.now = ((real) => () => real() + 60000)(Date.now)")  # past the time after a reply when "Hey Mark" isn't needed
    page.get_by_role("button", name=re.compile("Hey Mark")).click()
    with page.expect_response(re.compile("transcribe"), timeout=20000):
        pass
    page.wait_for_timeout(800)
    expect(page.get_by_text("someone else talking")).to_have_count(0)
    heard('Hey Mark, do remember {"fact": "Likes filter coffee"}')
    expect(dialog).to_contain_text("filter coffee", timeout=20000)
    heard("yes")
    expect(dialog).to_be_hidden(timeout=25000)
    page.get_by_role("button", name=re.compile("^Stop: ")).click()
    page.get_by_role("link", name="Memory").click()
    expect(page.get_by_text("Likes filter coffee")).to_be_visible(timeout=10000)
    step("“Hey Mark”: ignore other talk, obey, approve by voice")

    page.locator("input[type=file]").set_input_files({"name": "plan.txt", "mimeType": "text/plain", "buffer": b"Weave 200 metres."})
    expect(page.get_by_text("17 characters of text")).to_be_visible()
    page.get_by_role("switch", name=re.compile("Use memory")).click()
    expect(page.get_by_role("switch", name=re.compile("Use memory"))).to_have_attribute("aria-checked", "false")
    page.get_by_role("button", name="Delete plan.txt").click()
    page.get_by_role("button", name="Tap again to confirm").click()
    expect(page.get_by_text("17 characters of text")).to_be_hidden()
    step("documents and memory switch")

    page.get_by_role("link", name="Automation").click()
    page.get_by_label("Remind me to").fill("Call the dyeing unit")
    page.get_by_label("When").fill("2099-01-01T10:00")
    page.get_by_role("button", name="Add reminder").click()
    expect(page.get_by_text("1 Jan").or_(page.get_by_text("Jan 1"))).to_be_visible()
    page.get_by_role("switch", name="Web research").click()
    page.reload()
    expect(page.get_by_role("switch", name="Web research")).to_have_attribute("aria-checked", "false")
    step("reminders and permissions are saved")

    page.get_by_role("link", name="API integrations").click()
    page.get_by_label("Bot token").fill("not-a-token")
    page.get_by_role("button", name="Test and connect").nth(1).click()
    expect(page.get_by_role("status").or_(page.get_by_role("alert")).first).to_be_visible(timeout=15000)
    expect(page.get_by_text("Connected and tested")).to_be_hidden()
    step("a wrong key is refused")

    page.get_by_role("link", name="Profile & security").click()
    page.get_by_label("Current password").fill("correct horse")
    page.get_by_label("New password").fill("another good horse")
    page.get_by_role("button", name="Change password").click()
    expect(page.get_by_text("Password changed.").first).to_be_visible()
    step("change the password")

    page.get_by_role("link", name="Task history").click()
    page.get_by_role("button", name="Declined").click()
    expect(page.locator("main li")).to_have_count(1)
    step("task history filter")

    agent.terminate()
    expect(page.get_by_text("No computer connected").first).to_be_visible(timeout=10000)
    step("notice when the computer goes offline")

    for theme, width, height in (("dark", 1440, 900), ("light", 1440, 900), ("dark", 390, 844), ("light", 820, 1180)):
        page.set_viewport_size({"width": width, "height": height})
        page.evaluate(f"localStorage.setItem('mark_theme', '{theme}')")
        page.reload()
        page.wait_for_timeout(1500)
        for path, title in PAGES.items():
            page.evaluate("(path) => { history.pushState(null, '', path); dispatchEvent(new PopStateEvent('popstate')) }", path)
            expect(page.get_by_role("heading", level=1, name=title)).to_be_visible()
            expect(page.get_by_text("Loading…")).to_have_count(0)
            wide = page.evaluate("document.documentElement.scrollWidth - innerWidth")
            assert wide <= 0, f"{path} is {wide}px too wide at {width}px: " + page.evaluate(
                "[...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > innerWidth).map((e) => e.className).join(' | ')")
            shot(f"{theme}-{width}-{path.strip('/') or 'home'}")
    step("all 10 pages in dark and light, on desktop, tablet and phone")

    page.get_by_role("button", name="Sign out", exact=True).click()
    page.get_by_label("Email").fill("asha@example.com")
    page.get_by_label("Password").fill("another good horse")
    expect(page.get_by_role("button", name="Create an account")).to_be_hidden()
    page.get_by_role("button", name="Sign in").click()
    expect(page.get_by_role("heading", level=1)).to_be_visible()
    step("sign out and in; registration is closed")


def main():
    env = {
        "SECRET_KEY": "e2e-only-secret-key-0123456789-0123456789", "ENCRYPTION_KEY": Fernet.generate_key().decode(), "DATABASE_URL": os.environ["E2E_DATABASE_URL"],
        "OPENAI_API_KEY": "sk-e2e", "OPENAI_BASE_URL": f"{AI}/v1", "FRONTEND_ORIGINS": WEB, "PUBLIC_URL": API,
    }
    try:
        subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=ROOT / "backend", env=os.environ | env, check=True, capture_output=True)
        start("openai", [sys.executable, "-m", "tests.fake_openai", "9199"], ROOT / "backend")
        start("backend", [sys.executable, "-m", "uvicorn", "app.main:app", "--port", "8199"], ROOT / "backend", **env)
        start("web", ["node", "node_modules/vite/bin/vite.js", "preview", "--port", "5199", "--strictPort"], ROOT / "frontend", BACKEND_URL=API)
        wait_for(f"{API}/api/health")
        wait_for(WEB)
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=CHROMIUM, args=[
                "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", f"--use-file-for-fake-audio-capture={microphone()}",
                "--autoplay-policy=user-gesture-required",
                "--disable-features=LocalNetworkAccessChecks"])  # pages changed by add_policy count as public, and this is localhost
            page = browser.new_context(viewport={"width": 1440, "height": 900}, permissions=["microphone", "clipboard-write"], color_scheme="dark").new_page()
            # The security policy that Netlify adds in production
            policy = re.search("Content-Security-Policy: (.+)", (ROOT / "frontend/public/_headers").read_text())[1]

            def add_policy(route):
                response = route.fetch()
                route.fulfill(response=response, headers=response.headers | {"content-security-policy": policy})

            page.route(lambda url: url.rstrip("/") == WEB or url[len(WEB):] in PAGES, add_policy)
            problems = []
            page.on("pageerror", lambda e: problems.append(str(e)))
            page.on("console", lambda m: problems.append(m.text) if m.type == "error" and "status of 4" not in m.text else None)
            try:
                check(page)
            except Exception:
                page.screenshot(path=SHOTS / "failed.png")
                print("Logs:", WORK, "Console:", problems)
                raise
            assert not problems, problems
            browser.close()
        print("All checks passed. Screenshots:", SHOTS)
    finally:
        for process in reversed(running):
            process.terminate()


if __name__ == "__main__":
    main()
