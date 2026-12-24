"""Mark's own browser window (Playwright), with its own profile in ~/.mark/browser."""

import hashlib
import ipaddress
import re
from urllib.parse import urlsplit

from playwright.async_api import Error, async_playwright

from .config import Refused, home

# Buttons that can send, spend, publish or delete need the user's approval each time.
RISKY = re.compile(
    r"\b(send|post|publish|tweet|reply|share|buy|pay|order|purchase|checkout|book|subscribe|unsubscribe|donate|transfer|withdraw|delete|remove|"
    r"erase|clear|cancel|confirm|submit|approve|accept|agree|allow|authori[sz]e|sign ?up|register|log ?out|sign ?out|call|follow|invite|install|"
    r"download|upload|save|apply|place)\b|அனுப்பு|வாங்கு|நீக்கு|செலுத்து|உறுதி|பதிவு",
    re.I,
)
# WhatsApp does not permit automating WhatsApp Web, so Mark may open it but not click or type in it.
HANDS_OFF = {"web.whatsapp.com"}

COLLECT = """() => {
  const seen = [];
  const wanted = 'a[href],button,input:not([type=hidden]),textarea,select,summary,[role=button],[role=link],[role=textbox],[role=searchbox],' +
    '[role=combobox],[role=menuitem],[role=tab],[role=checkbox],[role=option],[contenteditable=""],[contenteditable=true],[onclick]';
  for (const el of document.querySelectorAll(wanted)) {
    const box = el.getBoundingClientRect(), style = getComputedStyle(el);
    if (box.width < 3 || box.height < 3 || style.visibility === 'hidden' || style.opacity === '0') continue;
    seen.push(el);
    if (seen.length >= 200) break;
  }
  return seen;
}"""
DESCRIBE = """el => {
  const byId = (el.getAttribute('aria-labelledby') || '').split(' ').map(i => document.getElementById(i)?.innerText || '').join(' ');
  const input = ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
  const type = (el.getAttribute('type') || '').toLowerCase();
  const label = el.getAttribute('aria-label') || byId.trim() || (input && el.labels?.[0]?.innerText) || el.getAttribute('placeholder') ||
    (input ? (['submit', 'button'].includes(type) ? el.value : el.name) : el.innerText) || el.title || el.querySelector('img')?.alt || '';
  return {
    tag: el.tagName.toLowerCase(), type, role: el.getAttribute('role') || '', label: label.replace(/\\s+/g, ' ').trim().slice(0, 120),
    href: el.tagName === 'A' ? el.href.slice(0, 300) : '', auto: el.getAttribute('autocomplete') || '', name: el.getAttribute('name') || '',
    submits: el.tagName === 'BUTTON' ? (el.type === 'submit' && !!el.form) : (el.tagName === 'INPUT' && ['submit', 'image'].includes(type)),
    search: el.form ? !!(el.form.getAttribute('role') === 'search' || el.form.querySelector('[type=search],[role=combobox],[name=q],[name=query],[name=search_query]')) : false,
  };
}"""


def check_url(url: str, allow_local: bool) -> None:
    parts = urlsplit(url)
    host = (parts.hostname or "").lower()
    if parts.scheme not in ("http", "https") or not host:
        raise Refused("Only http and https addresses can be opened.")
    if allow_local:
        return
    try:
        private = not ipaddress.ip_address(host).is_global
    except ValueError:
        private = host == "localhost" or "." not in host or host.endswith((".local", ".internal", ".localhost"))
    if private:
        raise Refused("Addresses on your own network are blocked.")


class Browser:
    def __init__(self, config: dict):
        self.config = config
        self.playwright = self.context = self.elements = None
        self.count = 0

    async def page(self):
        if self.context is None:
            self.playwright = self.playwright or await async_playwright().start()
            options = {"headless": self.config["headless"], "no_viewport": not self.config["headless"]}
            if self.config["channel"]:
                options["channel"] = self.config["channel"]  # e.g. "chrome" to use the installed Google Chrome
            if self.config["executable"]:
                options["executable_path"] = self.config["executable"]
            try:
                self.context = await self.playwright.chromium.launch_persistent_context(str(home() / "browser"), **options)
            except Error as exc:
                raise Refused("Mark's browser could not start. Run: python -m playwright install chromium") from exc
            self.context.on("close", lambda _: setattr(self, "context", None))
        pages = self.context.pages
        return pages[-1] if pages else await self.context.new_page()

    async def close(self) -> None:
        if self.context:
            await self.context.close()
        if self.playwright:
            await self.playwright.stop()

    async def _state(self, page, **extra) -> dict:
        try:
            await page.wait_for_load_state("domcontentloaded", timeout=10_000)
            title = await page.title()
        except Error:
            title = ""
        return {"url": page.url, "title": title, **extra}

    async def open(self, url: str) -> dict:
        check_url(url, self.config["allow_local_addresses"])
        page = await self.page()
        if page.url != "about:blank":
            page = await self.context.new_page()
        try:
            response = await page.goto(url, wait_until="domcontentloaded", timeout=30_000)
        except Error as exc:
            raise Refused(f"The page did not load: {exc.message.splitlines()[0][:200]}") from exc
        if response and response.status >= 400:
            raise Refused(f"The site answered with error {response.status}.")
        await page.bring_to_front()
        return await self._state(page)

    async def read(self) -> dict:
        page = await self.page()
        if page.url == "about:blank":
            raise Refused("No page is open yet.")
        self.elements = await page.evaluate_handle(COLLECT)
        found = await self.elements.evaluate(f"els => els.map({DESCRIBE})")
        self.count = len(found)
        listing = [
            f"[{i}] {d['role'] or d['type'] or d['tag']}: {d['label'] or '(no label)'}" + (f" -> {d['href']}" if d["href"] else "")
            for i, d in enumerate(found)
        ]
        text = await page.evaluate("document.body ? document.body.innerText : ''")
        return await self._state(page, text=text[:15_000], text_cut=len(text) > 15_000, elements=listing)

    async def _element(self, number: int):
        page = await self.page()
        if (urlsplit(page.url).hostname or "") in HANDS_OFF:
            raise Refused("WhatsApp does not allow automating WhatsApp Web. Mark can open it, but you need to click and type there yourself.")
        if self.elements is None or not 0 <= number < self.count:
            raise Refused("Read the page again first; that element number is not known.")
        try:
            element = (await self.elements.get_property(str(number))).as_element()
            info = await element.evaluate(DESCRIBE)
            if not await element.is_visible():
                raise Refused("That element is no longer visible. Read the page again.")
        except Error as exc:
            raise Refused("The page has changed. Read it again.") from exc
        return page, element, info

    async def _gate(self, page, number, info, reason, approved, expect) -> dict | None:
        """Ask for approval, or on the second call make sure it is still the very same button on the same page."""
        fingerprint = hashlib.sha256(f"{page.url}|{number}|{info}".encode()).hexdigest()
        if approved:
            if expect != fingerprint:
                raise Refused("The page changed after you approved, so I did not continue.")
            return None
        return await self._state(page, needs_approval=reason, fingerprint=fingerprint)

    async def click(self, element: int, approved: bool = False, expect: str = "") -> dict:
        page, handle, info = await self._element(element)
        label = info["label"] or info["href"] or "(no label)"
        plain_link = info["tag"] == "a" and info["href"].startswith("http")
        risky = RISKY.search(info["label"]) or (info["submits"] and not info["search"]) or (not info["label"] and not plain_link)
        if risky and (ask := await self._gate(page, element, info, f"Click “{label}”", approved, expect)):
            return ask
        try:
            await handle.click(timeout=8000)
            await page.wait_for_timeout(700)
        except Error as exc:
            raise Refused("The click did not work; something may be covering it.") from exc
        return await self._after(label)

    async def type(self, element: int, text: str, press_enter: bool = False, approved: bool = False, expect: str = "") -> dict:
        page, handle, info = await self._element(element)
        if info["type"] == "password" or info["auto"].startswith("cc-") or info["auto"] in ("one-time-code", "current-password", "new-password"):
            raise Refused("Mark never types passwords, codes or card details. Please type it yourself.")
        search = info["search"] or info["type"] == "search" or info["role"] in ("searchbox", "combobox") or info["name"] in ("q", "query", "search")
        if press_enter and not search:
            reason = f"Type into “{info['label'] or 'a field'}” and press Enter"
            if ask := await self._gate(page, element, info, reason, approved, expect):
                return ask
        try:
            if info["tag"] == "select":
                await handle.select_option(label=text, timeout=5000)
            else:
                await handle.fill(text, timeout=8000)
                typed = await handle.evaluate("el => 'value' in el ? el.value : el.innerText")
                if typed.strip() != text.strip():
                    raise Refused("The field did not accept the text exactly.")
            if press_enter:
                await handle.press("Enter")
                await page.wait_for_timeout(1000)
        except Error as exc:
            raise Refused("I could not type into that field.") from exc
        return await self._after(info["label"] or "the field")

    async def _after(self, label: str) -> dict:
        page = await self.page()  # may be a new tab
        self.elements = None
        state = await self._state(page, label=label)
        try:
            state["text"] = (await page.evaluate("document.body ? document.body.innerText : ''"))[:1500]
        except Error:
            pass
        return state

    async def move(self, action: str) -> dict:
        page = await self.page()
        self.elements = None if action not in ("scroll_down", "scroll_up") else self.elements
        extra = {}
        try:
            if action in ("scroll_down", "scroll_up"):
                sign = 1 if action == "scroll_down" else -1
                await page.evaluate("s => window.scrollBy(0, s * innerHeight * 0.85)", sign)
                await page.wait_for_timeout(300)
                extra["scrolled"] = await page.evaluate(
                    "() => { const h = document.documentElement; return Math.round(100 * scrollY / Math.max(1, h.scrollHeight - innerHeight)) }")
            elif action == "back":
                if await page.go_back(wait_until="domcontentloaded") is None:
                    raise Refused("There is no earlier page.")
            elif action == "forward":
                if await page.go_forward(wait_until="domcontentloaded") is None:
                    raise Refused("There is no later page.")
            elif action == "reload":
                await page.reload(wait_until="domcontentloaded")
            else:
                raise Refused("Unknown action.")
        except Error as exc:
            raise Refused("The page did not respond.") from exc
        return await self._state(page, **extra)

    async def screenshot(self) -> bytes:
        page = await self.page()
        if page.url == "about:blank":
            raise Refused("No page is open yet.")
        return await page.screenshot(type="png")
