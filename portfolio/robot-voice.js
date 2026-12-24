/* A normal AI chat with the robot: once he stands, speak or type to him and he answers out loud.
   The answers come from Claude (when this page is opened on claude.ai) or from Gemini (on your own site with
   server.mjs or Netlify and a key). In armour and without it he has two voices. What he is told: robot-chat.js.
   robot3d.js moves his mouth with ROBOT_TALK.level(). */
window.ROBOT_TALK = (() => {
  const boot = document.getElementById("boot"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const form = document.createElement("form"); form.className = "talk"; form.autocomplete = "off";
  form.innerHTML = '<div class="talk__log" role="log" aria-label="Chat" tabindex="0"></div><p class="talk__s" role="status"></p><div class="talk__bar"><button type="button" class="talk__mic" aria-pressed="false">Talk</button><input class="talk__in" type="text" maxlength="500" aria-label="Message" placeholder="Message" /><button class="talk__go">Send</button></div>';
  boot.append(form); const [log, stateEl] = form.children, mic = form.querySelector(".talk__mic"), input = form.querySelector(".talk__in");
  // the chat scrolls and is touched by itself: the scene behind does not zoom or move with it
  for (const k of ["wheel", "touchstart", "touchmove", "touchend"]) form.addEventListener(k, (e) => e.stopPropagation(), { passive: true });
  function line(who, text) { const p = document.createElement("p"); p.className = "msg msg--" + who; p.textContent = text; log.append(p); while (log.children.length > 60) log.firstChild.remove(); log.scrollTop = log.scrollHeight; }

  // with and without his mask: how the device's own voice is bent, and which of Claude's stands in for it
  const LOOKS = { armour: { pitch: 0.4, rate: 0.92, claude: "rounded", gem: "Charon", hello: "" }, face: { pitch: 0.4, rate: 0.92, claude: "rounded", gem: "Charon", hello: "Mask off." }, mask: { pitch: 0.3, rate: 0.9, claude: "rounded", gem: "Charon", hello: "Mask on." } };
  let look = "armour", up = false, run = 0, talkingOn = false, misses = 0; const history = [], caps = { ai: null, tts: null, dict: null, gem: false };
  const status = (s) => { stateEl.textContent = s; };

  /* ---------- what is there to use ---------- */
  let asked = Promise.resolve();
  if (window.claude && typeof window.claude.use === "function") {
    const use = (n) => window.claude.use(n).catch(() => null);
    asked = Promise.all([use("sample").then((x) => { caps.ai = x; }), use("tts").then((x) => { caps.tts = x; if (x) x.onState(({ state }) => { sound.on = state === "speaking"; }); }), use("dictation").then((x) => { caps.dict = x; if (x) wire(x); })]);
  } else if (/^http/.test(location.protocol)) asked = fetch("/api/ask").then((r) => (r.ok ? r.json() : {})).then((r) => { caps.gem = !!r.ready; }).catch(() => {});

  /* ---------- speaking ---------- */
  const sound = { on: false, pulse: 0, level: -1 }; let turn = 0, ac = null, src = null;
  function hush() { turn++; sound.on = false; sound.level = -1; try { caps.tts && caps.tts.stop(); } catch (_) {} try { src && src.stop(); } catch (_) {} if ("speechSynthesis" in window) speechSynthesis.cancel(); }
  function man() {
    const all = speechSynthesis.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang));
    for (const re of [/(guy|andrew|brian|christopher|eric|roger|davis).*(natural|online)/i, /google uk english male/i, /microsoft (guy|david|mark|ryan|james)/i, /\bdaniel\b/i, /en-(us-x-(iol|iom|tpd)|gb-x-(rjs|gbb|gbd)|in-x-(end|ene))/i, /\b(alex|aaron|arthur|fred|tom|rishi)\b/i, /\bmale\b/i]) { const v = all.find((x) => re.test(x.name)); if (v) return v; }
    return all.find((v) => /US/i.test(v.lang)) || all[0] || null;
  }
  // the device's own voice, made deep; false if it has none
  function device(text, my, lively) {
    if (!("speechSynthesis" in window)) return Promise.resolve(false);
    speechSynthesis.cancel(); const tamil = /[\u0B80-\u0BFF]/.test(text), voice = tamil ? speechSynthesis.getVoices().find((v) => /^ta\b/i.test(v.lang)) : man(), parts = text.split(/(?<=[.!?])\s+/).filter(Boolean), L = LOOKS[look];
    return new Promise((res) => {
      let left = parts.length, began = false, done = false; const end = () => { if (done) return; done = true; clearTimeout(guard); if (my === turn) sound.on = false; res(began); }, guard = setTimeout(end, text.length * 95 + 4000);
      setTimeout(() => { if (!began) { if (my === turn) speechSynthesis.cancel(); end(); } }, 2500);
      for (const part of parts) {
        const u = new SpeechSynthesisUtterance(part); u.lang = tamil ? "ta-IN" : voice ? voice.lang : "en-US"; if (voice) u.voice = voice; u.pitch = lively ? 0.95 : L.pitch; u.rate = lively ? 1.15 : L.rate;
        u.onstart = () => { began = true; if (my === turn) sound.on = true; }; u.onboundary = () => { sound.pulse = performance.now(); };
        u.onend = () => { if (my === turn) sound.on = false; if (--left === 0) end(); }; u.onerror = end; speechSynthesis.speak(u);
      }
    });
  }
  async function gemini(text, my) {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== "running") await Promise.race([ac.resume(), wait(600)]); if (ac.state !== "running") return false;
    const r = await fetch("/api/voice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: text.slice(0, 1700), voice: LOOKS[look].gem }) }); if (!r.ok) return false;
    const buf = await ac.decodeAudioData(await r.arrayBuffer()); if (my !== turn) return true;
    await new Promise((res) => {
      src = ac.createBufferSource(); const an = ac.createAnalyser(), wave = new Uint8Array(an.fftSize = 512); src.buffer = buf; src.connect(an).connect(ac.destination);
      const tick = setInterval(() => { if (my !== turn) return end(); an.getByteTimeDomainData(wave); let s = 0; for (const x of wave) s += (x - 128) ** 2; sound.level = Math.min(1, Math.sqrt(s / wave.length) / 22); }, 40), guard = setTimeout(() => end(), buf.duration * 1000 + 1500);
      const end = () => { clearInterval(tick); clearTimeout(guard); if (my === turn) { sound.level = -1; sound.on = false; } res(); }; src.onended = end; src.start(); sound.on = true;
    }); return true;
  }
  let deaf = false;                                               // the device has no voice: no need to wait for it each time
  async function speak(text, lively) {
    hush(); const my = turn;
    if (caps.gem && await gemini(text, my).catch(() => false)) return true; if (my !== turn) return true;
    if (!deaf) { if (await device(text, my, lively)) return true; if (my !== turn) return true; deaf = true; }
    await Promise.race([asked, wait(6000)]); if (my !== turn) return true;
    for (let go = 0; caps.tts && go < 2; go++) {
      try { await caps.tts.speak(text.slice(0, 2000), { voice: LOOKS[look].claude, rate: lively ? 1.15 : 0.9, language: "en" }); return true; }
      catch (e) { const why = e && e.code; if (my !== turn || why === "viewer_stopped") return true; if (why === "not_granted") caps.tts = null; else if (why === "rate_limited") break; else if (!go) { await wait(900); if (my !== turn) return true; } }
    }
    return my !== turn;
  }
  // how open his mouth is now, 0 to 1
  let openTo = 0, openFrom = 0;
  function level() {
    const at = performance.now(); if (at < openTo) return 0.55 + 0.4 * Math.sin(Math.min(1, (at - openFrom) / 160) * 1.57) * (0.8 + 0.2 * Math.sin(at / 45));      // a cry
    if (!sound.on) return 0; if (sound.level >= 0) return sound.level;
    const t = performance.now() / 1000, word = Math.exp(-(performance.now() - sound.pulse) / 140); return Math.max(word * 0.9, (0.15 + 0.7 * Math.abs(Math.sin(t * 11))) * (0.55 + 0.45 * Math.sin(t * 3.1)));
  }

  /* ---------- answering ---------- */
  async function ask(q) {
    q = q.trim(); if (!q) return; const my = ++run; ear(false); hush(); boot.classList.add("talked"); line("me", q); input.value = ""; status("Thinking");
    let text = ""; await Promise.race([asked, wait(4000)]); if (my !== run) return;
    if (caps.ai) try { const r = await caps.ai(window.buildPrompt(q, history), { modelTier: "default", cache: false }); text = ((r && r.text) || "").trim(); } catch (e) { if (e && e.code === "not_granted") caps.ai = null;  }
    else if (caps.gem) try { const r = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q, history }) }); if (r.ok) text = ((await r.json()).text || "").trim(); } catch (_) { /* told below */ }
    if (my !== run) return;
    if (!text) return say(caps.ai || caps.gem ? "Sorry, I couldn't answer just now. Please send it again." : "I can't answer here yet, because no AI is connected to this page.", my);
    history.push([q, text]); if (history.length > 6) history.shift(); await say(text, my);
  }
  async function say(text, my = ++run) {
    line("ai", text); status("Speaking"); const ok = await speak(text); if (my !== run) return;
    owed = !ok && caps.tts ? text : ""; status(ok ? "" : owed ? "Click once to hear me" : "No voice on this browser"); if (talkingOn) listen();
  }
  // Claude's voice may only speak after a click on the page: what was not heard is said again at the next one
  let owed = "";
  addEventListener("click", () => { const text = owed, my = run; if (!text) return; setTimeout(async () => { if (owed !== text || my !== run || talkingOn || input.value) return; owed = ""; status("Speaking"); const ok = await speak(text); if (my === run) status(ok ? "" : "No voice just now"); }, 60); });

  /* ---------- listening: press Talk once, and he listens again after each answer ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let rec = null, hearing = false, words = "", settled = "", quiet = 0;
  function talk(on) { talkingOn = on; misses = 0; mic.textContent = on ? "Stop" : "Talk"; mic.classList.toggle("on", on); mic.setAttribute("aria-pressed", on); if (!on) { ear(false); if (/^(Listening|Tap)/.test(stateEl.textContent)) status(""); } }
  function ear(on) { clearTimeout(quiet); if (on) return; words = settled = ""; if (hearing) { hearing = false; try { caps.dict && caps.dict.stop().catch(() => {}); } catch (_) {} } if (rec) { const r = rec; rec = null; try { r.abort(); } catch (_) {} } }
  function none(why) { talk(false); status(why); input.focus(); }
  function heard(q) { if (q) { misses = 0; return ask(q); } if (!talkingOn) return; if (++misses > 1) { talk(false); return status("I heard nothing. Press Talk and speak"); } setTimeout(() => talkingOn && listen(), 300); }
  function wire(d) {
    const send = () => { if (!hearing) return; const q = words; hearing = false; words = settled = ""; input.value = ""; clearTimeout(quiet); d.stop().catch(() => {}); heard(q); };
    const got = (t, pause) => { if (!hearing) return; words = t.trim(); input.value = words; clearTimeout(quiet); if (words) quiet = setTimeout(send, pause); };
    d.onPartial(({ text }) => got(settled + " " + text, 1500)); d.onFinal(({ text }) => { settled = (settled + " " + text).trim(); got(settled, 900); });
    d.onState(({ state, reason }) => { if (state === "listening") { if (talkingOn) { hearing = true; status("Listening"); } } else if (reason === "viewer_stopped") talk(false); else setTimeout(send, 80); });
  }
  function listen() {
    hush(); run++; ear(false);
    if (caps.dict) { caps.dict.start().catch((e) => { if (e && e.code === "not_granted") { caps.dict = null; none("The mic is not allowed. Type to me instead"); } else { talk(false); status("Press Talk and speak"); } }); return; }
    if (!SR) return none("The mic doesn't work here. Open me in Chrome, or type");
    const r = rec = new SR(); let final = "", bad = false; r.lang = "en-IN"; r.interimResults = true;
    r.onstart = () => status("Listening"); r.onresult = (e) => { let now = ""; for (let i = e.resultIndex; i < e.results.length; i++) e.results[i].isFinal ? final += e.results[i][0].transcript + " " : now += e.results[i][0].transcript; input.value = (final + now).trim(); };
    r.onerror = (e) => { if (/not-allowed|service-not-allowed|audio-capture/.test(e.error) && rec === r) { bad = true; rec = null; none("The mic doesn't work here. Open me in Chrome, or type"); } };
    r.onend = () => { if (rec !== r || bad) return; rec = null; input.value = ""; heard(final.trim()); };
    try { r.start(); } catch (_) { none("The mic doesn't work here. Type to me instead"); }
  }
  mic.addEventListener("click", () => { if (talkingOn) { run++; hush(); return talk(false); } talk(true); listen(); });
  input.addEventListener("input", (e) => { if (e.isTrusted && talkingOn) talk(false); });
  form.addEventListener("submit", (e) => { e.preventDefault(); ask(input.value); });

  const busy = () => talkingOn || hearing || sound.on || /^(Thinking|Speaking|Listening)/.test(stateEl.textContent) || !!input.value;
  return {
    level, busy, taken: () => talkingOn || hearing || (sound.on && /^Speaking/.test(stateEl.textContent)), open(sec) { openFrom = performance.now(); openTo = openFrom + sec * 1000; },
    // a few words of his own while he flies; never over an answer or while you speak
    react(text) { if (up && !busy()) speak(text, true).catch(() => {}); },
    // he has got up: he says hello and the bar comes
    stand() { if (up) return; up = true; boot.classList.add("talks"); say(`Hi! What would you like to talk about?`); },
    rest() { up = false; run++; hush(); talk(false); boot.classList.remove("talks", "talked"); log.textContent = ""; history.length = 0; status(""); },
    change(to) { look = to; if (up) { ear(false); say(LOOKS[look].hello); } },
  };
})();
