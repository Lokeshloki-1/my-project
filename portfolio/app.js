(() => {
  const P = window.PROFILE;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const state = {
    clone: false, sound: false, tilt: true, talking: 0, speaking: false,
    mx: 0, my: 0, warp: 0, busy: 0,
  };

  /* =========================================================
     1. RENDER CONTENT
  ========================================================= */
  document.title = `${P.name}, ${P.role}`;
  $$("[data-name]").forEach((e) => (e.textContent = P.name));
  $$("[data-bio]").forEach((e) => (e.textContent = P.bio));
  $$("[data-loc]").forEach((e) => (e.textContent = P.location));
  $("#resumeLink").href = P.resume;
  $(".clone-cta span").textContent = "A clone, not me. Ask it anything, it talks back.";

  $("#stack").innerHTML = [...P.stack, ...P.stack].map((s) => `<span>${s}</span>`).join("");

  // statement words fade in one by one
  $("#statement").innerHTML = P.statement
    .split(" ").map((w, i) => `<span class="w" style="--i:${i}">${w}</span>`).join(" ");

  /* =========================================================
     2. THE FACE (original stylised SVG, used big and small)
  ========================================================= */
  const HEAD = "M150 22 C 226 22 262 84 262 162 C 262 232 244 290 206 330 C 186 352 168 364 150 364 C 132 364 114 352 94 330 C 56 290 38 232 38 162 C 38 84 74 22 150 22 Z";
  function faceSVG(id) {
    return `<svg class="face" viewBox="0 0 300 380" aria-hidden="true">
<defs>
  <radialGradient id="sk${id}" cx="42%" cy="34%" r="78%">
    <stop offset="0" stop-color="#3d3e46"/><stop offset=".5" stop-color="#15161b"/><stop offset="1" stop-color="#020203"/>
  </radialGradient>
  <linearGradient id="ed${id}" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#ffffff"/><stop offset=".4" stop-color="#d6dcff"/>
    <stop offset=".62" stop-color="#ffd3ee"/><stop offset=".8" stop-color="#b4f6ff"/><stop offset="1" stop-color="#ffffff"/>
  </linearGradient>
  <linearGradient id="sh${id}" x1="0" x2="1">
    <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>
  <radialGradient id="ey${id}" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#5a5c66"/><stop offset="1" stop-color="#0a0a0d"/></radialGradient>
  <filter id="gl${id}" x="-30%" y="-30%" width="160%" height="160%">
    <feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
  <filter id="soft${id}"><feGaussianBlur stdDeviation="10"/></filter>
  <clipPath id="cl${id}"><path d="${HEAD}"/></clipPath>
</defs>
<ellipse cx="150" cy="200" rx="150" ry="180" fill="#9aa4ff" opacity=".07" filter="url(#soft${id})"/>
<path d="${HEAD}" fill="url(#sk${id})"/>
<g clip-path="url(#cl${id})">
  <ellipse cx="110" cy="120" rx="70" ry="50" fill="#fff" opacity=".05"/>
  <path d="M62 210 C 74 266 98 306 124 330" stroke="#fff" stroke-opacity=".08" stroke-width="18" fill="none"/>
  <path d="M238 210 C 226 266 202 306 176 330" stroke="#000" stroke-opacity=".35" stroke-width="22" fill="none"/>
  <rect class="shine" x="0" y="-20" width="150" height="420" fill="url(#sh${id})"/>
</g>
<g fill="none" stroke="url(#ed${id})" stroke-linecap="round" stroke-linejoin="round" filter="url(#gl${id})">
  <path d="${HEAD}" stroke-width="1.4" opacity=".55"/>
  <path class="rim" d="M56 138 C 58 52 242 52 244 138" stroke-width="3.4"/>
  <path d="M40 168 C 30 176 30 200 42 212" stroke-width="1.6" opacity=".7"/>
  <path d="M260 168 C 270 176 270 200 258 212" stroke-width="1.6" opacity=".7"/>
  <path d="M84 152 C 100 139 124 139 138 147" stroke-width="3"/>
  <path d="M162 147 C 176 139 200 139 216 152" stroke-width="3"/>
  <g class="eye">
    <path d="M92 182 C 104 169 124 169 136 182 C 124 191 104 191 92 182 Z" fill="url(#ey${id})" stroke-width="1.8"/>
  </g>
  <g class="eye">
    <path d="M164 182 C 176 169 196 169 208 182 C 196 191 176 191 164 182 Z" fill="url(#ey${id})" stroke-width="1.8"/>
  </g>
  <g class="pupils" stroke="none" fill="#fff">
    <circle cx="116" cy="179" r="2.4"/><circle cx="186" cy="179" r="2.4"/>
  </g>
  <path d="M150 190 C 148 206 146 222 141 236" stroke-width="1.3" opacity=".55"/>
  <path d="M133 246 C 138 236 144 240 150 252 C 156 240 162 236 167 246" stroke-width="2"/>
  <path d="M127 238 C 122 246 126 254 134 254" stroke-width="1.6" opacity=".8"/>
  <path d="M173 238 C 178 246 174 254 166 254" stroke-width="1.6" opacity=".8"/>
  <ellipse class="mouth-in" cx="150" cy="289" rx="28" ry="10" fill="#000" stroke="none"/>
  <path d="M116 287 C 130 276 142 278 150 283 C 158 278 170 276 184 287 C 168 292 132 292 116 287 Z" fill="#1b1c22" stroke-width="2"/>
  <path class="lip-low" d="M118 290 C 132 309 168 309 182 290 C 168 296 132 296 118 290 Z" fill="#18191e" stroke-width="2"/>
  <path d="M136 326 C 144 332 156 332 164 326" stroke-width="1.4" opacity=".6"/>
</g>
</svg>`;
  }
  $("#smallface").innerHTML = faceSVG("S");
  const faces = $$(".face");

  // blinking
  (function blink() {
    faces.forEach((f) => f.classList.add("blink"));
    setTimeout(() => faces.forEach((f) => f.classList.remove("blink")), 130);
    setTimeout(blink, 2200 + Math.random() * 3500);
  })();

  /* =========================================================
     3. SPACE BACKGROUND (stars + nebula + light ribbons)
  ========================================================= */
  const cv = $("#space");
  const ctx = cv.getContext("2d");
  let W, H, DPR, stars = [], neb;

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * DPR; cv.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const n = Math.round((W * H) / 2600);
    stars = Array.from({ length: n }, () => ({
      x: Math.random() * W, y: Math.random() * H, z: Math.random() ** 2 * 0.9 + 0.1,
      tw: Math.random() * Math.PI * 2, ts: 0.5 + Math.random() * 2,
    }));
    // nebula prerender
    neb = document.createElement("canvas");
    neb.width = W; neb.height = H;
    const g = neb.getContext("2d");
    const blobs = [
      [0.55, 0.32, 0.55, "rgba(120,125,145,0.22)"],
      [0.3, 0.2, 0.4, "rgba(90,95,120,0.18)"],
      [0.85, 0.55, 0.35, "rgba(110,100,140,0.12)"],
      [0.6, 0.7, 0.4, "rgba(70,80,110,0.12)"],
    ];
    blobs.forEach(([x, y, r, c]) => {
      const rg = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, r * Math.max(W, H));
      rg.addColorStop(0, c); rg.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = rg; g.fillRect(0, 0, W, H);
    });
  }
  resize();
  addEventListener("resize", resize);

  const ribbons = [
    { y: 0.68, amp: 0.07, f: 0.0042, s: 0.18, strands: 26, spread: 26, a: 0.05, ph: 0 },
    { y: 0.12, amp: 0.05, f: 0.0035, s: -0.12, strands: 16, spread: 18, a: 0.035, ph: 2, tilt: 0.12 },
  ];

  function ribbonY(r, x, t, k) {
    return (
      r.y * H +
      (r.tilt ? -(x / W) * H * r.tilt : 0) +
      Math.sin(x * r.f + t * r.s + r.ph) * r.amp * H +
      Math.sin(x * r.f * 2.3 - t * r.s * 1.7 + k * 0.08) * r.amp * H * 0.35 +
      Math.sin(x * 0.0009 + t * 0.07) * H * 0.04
    );
  }

  let t0 = performance.now(), scrollY = 0;
  function frame(now) {
    if (state.clone) { requestAnimationFrame(frame); return; } // hidden behind the full-screen AI
    const t = (now - t0) / 1000;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);

    const sp = clamp(scrollY / H, 0, 3);
    ctx.globalAlpha = 1 - clamp(sp * 0.25, 0, 0.6);
    ctx.drawImage(neb, -state.mx * 10, -state.my * 10 - sp * 40);
    ctx.globalAlpha = 1;

    // stars
    state.warp *= 0.96;
    const cx = W / 2, cy = H / 2;
    for (const s of stars) {
      if (state.warp > 0.01) {
        s.x += (s.x - cx) * state.warp * 0.05 * s.z;
        s.y += (s.y - cy) * state.warp * 0.05 * s.z;
        if (s.x < 0 || s.x > W || s.y < 0 || s.y > H) {
          s.x = cx + (Math.random() - 0.5) * W * 0.3; s.y = cy + (Math.random() - 0.5) * H * 0.3;
        }
      }
      const px = s.x - state.mx * 30 * s.z;
      let py = (s.y - state.my * 30 * s.z - scrollY * 0.25 * s.z) % H;
      if (py < 0) py += H;
      const tw = 0.55 + 0.45 * Math.sin(t * s.ts + s.tw);
      ctx.globalAlpha = tw * (0.25 + s.z * 0.75);
      if (state.warp > 0.05) {
        ctx.strokeStyle = "#fff"; ctx.lineWidth = s.z * 1.4;
        ctx.beginPath(); ctx.moveTo(px, py);
        ctx.lineTo(px - (px - cx) * state.warp * 0.25 * s.z, py - (py - cy) * state.warp * 0.25 * s.z);
        ctx.stroke();
      } else {
        ctx.fillStyle = "#fff";
        const r = s.z * 1.3;
        ctx.fillRect(px, py, r, r);
      }
    }
    ctx.globalAlpha = 1;

    // ribbons
    ctx.globalCompositeOperation = "lighter";
    const dim = state.clone ? 0.75 : 1;
    for (const r of ribbons) {
      const off = -scrollY * 0.35 * (r === ribbons[0] ? 1 : 0.5);
      for (let k = 0; k < r.strands; k++) {
        const d = (k / (r.strands - 1) - 0.5) * 2;
        ctx.strokeStyle = `rgba(225,228,240,${r.a * dim * (1 - Math.abs(d) * 0.6)})`;
        ctx.lineWidth = 1.2 + (1 - Math.abs(d)) * 2.5;
        ctx.beginPath();
        for (let x = -40; x <= W + 40; x += 10) {
          const spread = r.spread * (0.55 + 0.45 * Math.sin(x * 0.005 + t * 0.3 + k * 0.05));
          const y = ribbonY(r, x, t, k) + d * spread + off - state.my * 14;
          x === -40 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = "source-over";

    // mouth animation
    let m = 0;
    if (state.talking) {
      m = 0.15 + 0.55 * Math.abs(Math.sin(t * 15)) * (0.5 + 0.5 * Math.sin(t * 4.3));
    }
    state.mouth = (state.mouth || 0) + (m - (state.mouth || 0)) * 0.35;
    faces.forEach((f) => f.style.setProperty("--m", state.mouth.toFixed(3)));

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* =========================================================
     4. POINTER: parallax + head tilt
  ========================================================= */
  function look(nx, ny) {
    state.mx = nx; state.my = ny;
    faces.forEach((f) => { f.style.setProperty("--px", nx * 4 + "px"); f.style.setProperty("--py", ny * 3 + "px"); });
  }
  addEventListener("pointermove", (e) => {
    look((e.clientX / innerWidth - 0.5) * 2, (e.clientY / innerHeight - 0.5) * 2);
  });

  /* =========================================================
     5. SCROLL ANIMATIONS
  ========================================================= */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      if (e.target.matches(".stat")) countUp($("b", e.target));
      io.unobserve(e.target);
    });
  }, { threshold: 0.18, rootMargin: "0px 0px -8% 0px" });
  $$(".rv, .split, .card").forEach((el) => io.observe(el));

  function countUp(el) {
    const to = +el.dataset.count, suf = el.dataset.suffix, t1 = performance.now();
    (function step(n) {
      const p = clamp((n - t1) / 1600);
      el.textContent = Math.round(to * (1 - Math.pow(1 - p, 4))) + suf;
      if (p < 1) requestAnimationFrame(step);
    })(t1);
  }

  const hero = $("#hero");
  function onScroll() { scrollY = window.scrollY; }
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // smooth nav
  $$('a[href^="#"]').forEach((a) => a.addEventListener("click", (e) => {
    const id = a.getAttribute("href");
    if (id.length < 2) return;
    e.preventDefault();
    goTo(id.slice(1));
    $("#side").classList.remove("open");
  }));
  function goTo(id) {
    const el = $("#" + id);
    if (el) scrollTo({ top: el.offsetTop, behavior: reduce ? "auto" : "smooth" });
  }

  $("#menuBtn").addEventListener("click", (e) => { e.stopPropagation(); $("#side").classList.toggle("open"); });
  document.addEventListener("click", (e) => {
    if (!e.target.closest("#side") && !e.target.closest("#menuBtn")) $("#side").classList.remove("open");
  });

  // clock
  const clock = $("#clock");
  const tick = () => (clock.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + " local");
  tick(); setInterval(tick, 20000);

  /* =========================================================
     6. VOICE + AI
     When this page runs as a Claude artifact it can use Claude's
     natural voice (tts), real AI answers (sample) and voice input
     (dictation). Hosted anywhere else, it falls back to the browser's
     own voice and the answers written in data.js.
  ========================================================= */
  const caps = { ai: null, tts: null, dict: null };
  let ttsReady = null, ttsLastStart = 0, speechSeq = 0;
  if (window.claude && typeof window.claude.use === "function") {
    const use = (n) => window.claude.use(n).catch(() => null);
    use("sample").then((x) => (caps.ai = x));
    ttsReady = use("tts").then((x) => {
      caps.tts = x;
      if (x && x.onState) x.onState(({ state: st }) => { if (st === "speaking") ttsLastStart = Date.now(); });
    });
    use("dictation").then((x) => { caps.dict = x; if (x) wireDictation(x); });
  }

  const soundBtn = $("#soundBtn");
  let soundTouched = false; // has the visitor switched the voice on/off themselves?
  function setSound(on) {
    state.sound = on;
    soundBtn.textContent = on ? "[ Voice on ]" : "[ Voice off ]";
    const mv = document.getElementById("mindVoice");
    if (mv) mv.textContent = on ? "Voice on" : "Voice off";
    if (!on) stopVoice();
  }
  soundBtn.addEventListener("click", () => {
    soundTouched = true;
    setSound(!state.sound);
    if (state.sound) speak("Voice is on."); // instant check that the voice works
  });

  function stopVoice() {
    speechSeq++;
    try { caps.tts && caps.tts.stop(); } catch (_) {}
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  }

  // Browser fallback voice: English only, best-sounding voice available.
  let voice;
  function pickVoice() {
    const vs = speechSynthesis.getVoices().filter((v) => /^en[-_]/i.test(v.lang) || v.lang === "en");
    const prefer = [/natural/i, /neural/i, /google us english/i, /samantha/i, /daniel/i, /microsoft (guy|aria|jenny)/i];
    voice = null;
    for (const re of prefer) { voice = vs.find((v) => re.test(v.name)); if (voice) break; }
    voice = voice || vs.find((v) => /en[-_]US/i.test(v.lang)) || vs.find((v) => /en[-_]GB/i.test(v.lang)) || vs[0] || null;
  }
  if ("speechSynthesis" in window) { pickVoice(); speechSynthesis.addEventListener?.("voiceschanged", pickVoice); }

  function browserSpeak(text) {
    if (!("speechSynthesis" in window)) return Promise.resolve(false);
    speechSynthesis.cancel();
    if (!voice) pickVoice();
    const parts = text.split(/(?<=[.!?])\s+/).filter(Boolean); // sentence ends only, so "Node.js" stays whole
    return new Promise((res) => {
      let left = parts.length, done = false, started = false;
      const finish = () => { if (!done) { done = true; clearTimeout(guard); res(started); } };
      // if nothing has started after 2.5s, the browser can't speak here
      setTimeout(() => { if (!started) { speechSynthesis.cancel(); finish(); } }, 2500);
      const guard = setTimeout(finish, text.length * 85 + 4000); // never hang
      parts.forEach((part) => {
        const u = new SpeechSynthesisUtterance(part.trim());
        u.lang = voice ? voice.lang : "en-US";
        if (voice) u.voice = voice;
        u.onstart = () => { started = true; };
        u.onend = () => { started = true; if (--left === 0) finish(); };
        u.onerror = finish;
        speechSynthesis.speak(u);
      });
    });
  }

  // Speak out loud. Resolves when finished. The face's mouth moves while it talks.
  // Tries Claude's voice first, then the browser's voice; if neither can play, says why.
  async function speak(text) {
    const my = ++speechSeq;
    state.talking++;
    try {
      let why = "";
      if (!caps.tts && ttsReady) await Promise.race([ttsReady, wait(2000)]);
      if (my !== speechSeq) return;
      if (caps.tts) {
        const t0 = Date.now();
        try {
          await caps.tts.speak(text.slice(0, 2000), { language: "en" });
          return;
        } catch (e) {
          why = (e && e.code) || "error";
          if (why === "not_granted") caps.tts = null;
          // it had started and was then stopped or replaced on purpose: stay quiet
          if (my !== speechSeq || (ttsLastStart >= t0 && why !== "rate_limited")) return;
        }
      }
      const ok = await browserSpeak(text);
      if (!ok && my === speechSeq) {
        toast(why ? `Voice couldn't play (${why}). Check volume, then tap Voice on.` : "This browser can't speak. Check volume or try Chrome.");
      }
    } finally {
      state.talking = Math.max(0, state.talking - 1);
    }
  }

  /* =========================================================
     7. THE CLONE: open / close / ask
  ========================================================= */
  const input = $("#askInput"), answerEl = $("#answer"), qEcho = $("#qEcho");
  const statusEl = $("#status"), statusText = $("#statusText");

  function setStatus(s) {
    statusEl.dataset.s = s;
    const words = { listening: "Listening", thinking: "Thinking…", speaking: "Speaking", hearing: "Hearing you" };
    statusText.textContent = `You're talking to ${P.name}'s AI · ${words[s]}`;
  }
  setStatus("listening");

  // opening the AI = the full-screen space experience
  function openClone(skipIntro) {
    if (state.clone) return;
    state.clone = true;
    mind.classList.add("open");
    mind.setAttribute("aria-hidden", "false");
    document.body.classList.add("locked");
    // clicking turns the voice on (unless the visitor switched it off themselves)
    if (!soundTouched && !state.sound) setSound(true);
    startMind(skipIntro === true);
  }
  function closeClone() {
    if (!state.clone) return;
    state.clone = false; state.busy++;
    mind.classList.remove("open");
    mind.setAttribute("aria-hidden", "true");
    document.body.classList.remove("locked");
    stopVoice();
    state.talking = 0; setConvo(false);
    stopMind();
    input.blur();
    setStatus("listening");
  }
  $("#avatar").addEventListener("click", () => openClone());
  // "Get in touch" opens the AI and asks how to reach you
  $("#touchBtn").addEventListener("click", () => {
    if (!soundTouched && !state.sound) setSound(true);
    if (!state.clone) openClone(true);
    ask("How can I contact you?");
  });

  addEventListener("keydown", (e) => {
    const typing = document.activeElement === input;
    if (e.key === "Escape") return closeClone();
    if (!state.clone) {
      if (e.code === "Space" && !e.target.closest("button,a,input")) { e.preventDefault(); openClone(); }
      return;
    }
    if (phase === "intro" && !typing && ["ArrowDown", "ArrowRight", "PageDown", "Enter", " "].includes(e.key)) { e.preventDefault(); nextScene(); }
    else if (e.key === "/" && !typing) { e.preventDefault(); input.focus(); }
  });

  // matching
  const norm = (s) => " " + s.toLowerCase().replace(/[^a-z0-9\s']/g, " ").replace(/\s+/g, " ").trim() + " ";
  function match(q) {
    const t = norm(q);
    let best = null, score = 0;
    for (const k of window.KB) {
      let s = 0;
      for (const key of k.keys) {
        const short = key.length <= 3;
        if (short ? t.includes(" " + key + " ") : t.includes(key)) s += key.split(" ").length * 2 + (short ? 0 : 1);
      }
      if (s > score) { score = s; best = k; }
    }
    return best;
  }

  async function type(text, run, instant) {
    answerEl.classList.toggle("long", text.length > 48);
    if (instant) { answerEl.textContent = text; return true; }
    answerEl.textContent = "";
    const caret = document.createElement("span"); caret.className = "caret";
    answerEl.append(caret);
    const node = document.createTextNode("");
    answerEl.insertBefore(node, caret);
    for (let i = 0; i < text.length; i++) {
      if (run !== state.busy) return false;
      node.data += text[i];
      answerEl.scrollTop = answerEl.scrollHeight;
      await wait(text[i] === "." || text[i] === "," ? 90 : 16);
    }
    setTimeout(() => caret.remove(), 1200);
    return true;
  }

  async function say(text, action, instant) {
    const run = ++state.busy;
    setStatus("speaking");
    const voiceP = state.sound ? speak(text) : null;
    if (!voiceP) state.talking++;
    const done = await type(text, run, instant);
    if (!voiceP) state.talking = Math.max(0, state.talking - 1);
    else await voiceP;
    if (run !== state.busy) return;
    setStatus("listening");
    // during a voice conversation, keep talking instead of scrolling the page away
    if (done && action && !convo) runAction(action);
    else if (convo && state.clone) setTimeout(() => convo && !rec && !dictating && listen(), 350);
  }

  // Real AI answers (Claude), grounded in data.js so it only says true things.
  const history = [];
  function buildPrompt(q) {
    const facts = {
      name: P.name, role: P.role, location: P.location, bio: P.bio, about: P.about,
      email: P.email, github: P.github, stack: P.stack,
    };
    const convo = history.map(([u, a]) => `Visitor: ${u}\nAssistant: ${a}`).join("\n");
    return `You are the AI assistant on ${P.name}'s personal website, talking out loud with a visitor.
Answer whatever the visitor types or says, on any topic: general knowledge, coding, tech, careers, study, everyday questions, or questions about ${P.name}.
Talk like a friendly, smart person in a voice conversation: warm, natural and to the point.
Rules:
- Always reply in English, even if the visitor writes in Tamil or Tanglish.
- The visitor may be using a microphone, so their words can have speech-recognition mistakes. Work out what they most likely meant and answer that.
- Answer the actual question directly and correctly. If it's ambiguous, give the most likely answer, then ask one short follow-up question.
- Keep it short enough to listen to: usually 2 to 4 sentences, at most about 90 words.
- Plain spoken sentences only: no markdown, bullet lists, emoji, links or code blocks. Say code ideas in words.
- When asked about ${P.name}, use only the facts below. Never invent projects, jobs, clients, degrees, dates or numbers. If something isn't in the facts (for example his projects), say honestly that it isn't shared here yet and suggest emailing ${P.email}.
- If the visitor wants to contact or hire ${P.name}, give the email ${P.email}.

${visitorName ? `The visitor's name is ${visitorName}; use it now and then, naturally.\n` : ""}Facts about ${P.name} (JSON):
${JSON.stringify(facts)}

${convo ? "Conversation so far:\n" + convo + "\n\n" : ""}Visitor: ${q}
Assistant:`;
  }

  async function ask(q) {
    q = q.trim();
    if (!q) return;
    if (!state.clone) openClone(true);
    if (phase === "intro") toChat();
    const run = ++state.busy;
    stopVoice();
    state.talking = 0;
    qEcho.textContent = "> " + q;
    input.value = "";
    setStatus("thinking");
    answerEl.classList.remove("long");
    answerEl.innerHTML = '<span class="caret"></span>';
    const hit = match(q);

    let text = "", streamed = false;
    if (caps.ai) {
      try {
        const res = await caps.ai(buildPrompt(q), {
          modelTier: "default",
          cache: false,
          onText: ({ text: t }) => {
            if (run !== state.busy || !t || /^thinking/i.test(t)) return;
            streamed = true;
            state.talking = 1;
            setStatus("speaking");
            answerEl.classList.toggle("long", t.length > 48);
            answerEl.textContent = t;
            answerEl.scrollTop = answerEl.scrollHeight;
          },
        });
        text = (res && res.text ? res.text : "").trim();
      } catch (e) {
        if (e && e.code === "not_granted") caps.ai = null;
        if (e && e.code === "rate_limited") toast("The AI is busy. Using my saved answers for now.");
        text = "";
      }
      state.talking = 0;
    } else {
      await wait(450 + Math.random() * 450);
    }
    if (run !== state.busy) return;
    if (!text) { text = hit ? hit.answer : window.FALLBACK; streamed = false; }
    history.push([q, text]);
    if (history.length > 6) history.shift();
    say(text, hit && hit.action, streamed);
  }
  $("#askForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = input.value.trim();
    input.value = ""; askForm.classList.remove("has-text");
    if (phase === "name") return setName(v);
    if (phase === "intro") toChat();
    if (v) { activeNode = -1; ask(v); }
  });

  async function runAction(a) {
    await wait(900);
    if (!state.clone) return;
    if (a === "tour") {
      closeClone();
      const run = state.busy;
      for (const id of ["work", "lab", "about", "contact"]) {
        await wait(id === "work" ? 500 : 3200);
        if (run !== state.busy) return;
        toast(`Tour / ${id}`);
        goTo(id);
      }
      return;
    }
    closeClone();
    setTimeout(() => goTo(a), 350);
  }

  /* =========================================================
     7b. THE MIND: full-screen space story, then a constellation
     you can talk to. Scroll / swipe / tap moves the story on.
  ========================================================= */
  const mind = $("#mind"), mcv = $("#mindCv"), mctx = mcv.getContext("2d");
  const askForm = $("#askForm");
  const STORY = window.STORY.map((s) => s.replace("{name}", P.name));
  const NODES = window.NODES;
  let phase = "intro", scene = 0, sceneTimer = 0, mindRAF = 0, lastAdvance = 0, seenIntro = false;
  let MW = 0, MH = 0, MDPR = 1, MS = 1, MCX = 0, MCY = 0;
  let visitorName = "";
  try { visitorName = localStorage.getItem("visitorName") || ""; } catch (_) {}
  let hoverNode = -1, activeNode = -1, activeP = 0;
  const mouse = { x: 0, y: 0 };
  const rnd = (a, b) => a + Math.random() * (b - a);

  // world layout: your name in the middle, topics around it, the visitor bottom-left
  const ORIGIN = { x: 0, y: 0, z: 0 };
  const nodeWorld = NODES.map((n, i) => {
    const a = -Math.PI / 2 + (i / NODES.length) * Math.PI * 2 + 0.4;
    const r = i % 2 ? 0.62 : 0.84;
    return { x: Math.cos(a) * r * 1.3, y: Math.sin(a) * r * 0.74, z: ((i % 3) - 1) * 0.22, kind: i % 3 };
  });
  const YOU = { x: -1.2, y: 0.5, z: 0.1 };
  const nodeScreen = nodeWorld.map(() => ({ x: -999, y: -999 }));

  // what each story scene looks like
  const SCENES = [
    { zoom: 1.9, link: 0, wire: 0, label: 0, you: 0, youLine: 0, rays: 1 },
    { zoom: 1.5, link: 0, wire: 0, label: 0, you: 0, youLine: 0, rays: 0.8 },
    { zoom: 1.22, link: 1, wire: 0.5, label: 0, you: 0, youLine: 0, rays: 0.6 },
    { zoom: 1.06, link: 1, wire: 1, label: 0, you: 0, youLine: 0, rays: 0.5 },
    { zoom: 0.96, link: 1, wire: 1, label: 1, you: 0, youLine: 0, rays: 0.4 },
    { zoom: 0.9, link: 1, wire: 1, label: 1, you: 1, youLine: 1, rays: 0.35 },
  ];
  const FINAL = SCENES[SCENES.length - 1];
  const anim = { ...SCENES[0] }, goal = { ...SCENES[0] };

  // sparks
  const parts = Array.from({ length: 300 }, (_, i) => ({
    i, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0,
    s: Math.random() ** 3 * 1.8 + 0.45, b: 0.35 + Math.random() * 0.65,
    tint: Math.random() < 0.08 ? (Math.random() < 0.5 ? 1 : 2) : 0,
    ph: Math.random() * 6.28, u: Math.random(), v: Math.random(), w: Math.random(),
    far: { x: rnd(-3.6, 3.6), y: rnd(-2.3, 2.3), z: rnd(-1, 4) },
  }));
  function scatter() { parts.forEach((p) => { p.x = p.far.x; p.y = p.far.y; p.z = p.far.z; }); }
  scatter();

  // a gentle arc between two points (f = 0..1)
  function arc(a, b, f) {
    const mx = (a.x + b.x) / 2 - (b.y - a.y) * 0.2, my = (a.y + b.y) / 2 + (b.x - a.x) * 0.2, mz = (a.z + b.z) / 2;
    const g = 1 - f;
    return { x: g * g * a.x + 2 * g * f * mx + f * f * b.x, y: g * g * a.y + 2 * g * f * my + f * f * b.y, z: g * g * a.z + 2 * g * f * mz + f * f * b.z };
  }
  function layout(sc) {
    parts.forEach((p) => {
      let t = p.far;
      const i = p.i;
      if (sc === 0) {
        // dust everywhere, a few sparks gathering at the centre
        if (i < 36) t = { x: (p.u - 0.5) * 0.45, y: (p.v - 0.5) * 0.45, z: (p.w - 0.5) * 0.45 };
      } else if (sc === 1) {
        // a loose ring of questions
        const a = p.u * Math.PI * 2, r = 0.44 + (p.v - 0.5) * 0.14;
        if (i < 210) t = { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.9, z: (p.w - 0.5) * 0.3 };
      } else if (sc === 2) {
        // sparks travelling out along the links
        const c = arc(ORIGIN, nodeWorld[i % NODES.length], p.u);
        if (i < 240) t = { x: c.x + (p.v - 0.5) * 0.04, y: c.y + (p.w - 0.5) * 0.04, z: c.z };
      } else {
        // a little cluster around every node
        const k = i % (NODES.length + 1), n = k === 0 ? ORIGIN : nodeWorld[k - 1];
        const rr = (k === 0 ? 0.17 : 0.11) * Math.cbrt(p.u), th = p.v * Math.PI * 2, ph = Math.acos(2 * p.w - 1);
        if (i < 265) t = { x: n.x + rr * Math.sin(ph) * Math.cos(th), y: n.y + rr * Math.sin(ph) * Math.sin(th), z: n.z + rr * Math.cos(ph) };
      }
      p.tx = t.x; p.ty = t.y; p.tz = t.z;
    });
  }
  function setScene(sc) {
    layout(Math.min(sc, 3));
    Object.assign(goal, SCENES[Math.min(sc, SCENES.length - 1)]);
  }

  // glow sprites
  function sprite(r, g, b) {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.12, `rgba(${r},${g},${b},0.9)`);
    gr.addColorStop(0.38, `rgba(${r},${g},${b},0.22)`);
    gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return c;
  }
  const SPR = [sprite(255, 255, 255), sprite(150, 185, 255), sprite(255, 195, 150)], BLUE = sprite(70, 110, 255);

  // wireframe shapes at the nodes (octahedron, cube, icosahedron)
  const PHI = (1 + Math.sqrt(5)) / 2;
  const SHAPES = [
    [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
    [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]].map((v) => v.map((c) => c * 0.62)),
    [[0, 1, PHI], [0, -1, PHI], [0, 1, -PHI], [0, -1, -PHI], [1, PHI, 0], [-1, PHI, 0], [1, -PHI, 0], [-1, -PHI, 0], [PHI, 0, 1], [-PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, -1]].map((v) => v.map((c) => c / 1.9)),
  ].map((v) => {
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    let min = Infinity;
    v.forEach((a, i) => v.forEach((b, j) => { if (i < j) min = Math.min(min, d(a, b)); }));
    const e = [];
    v.forEach((a, i) => v.forEach((b, j) => { if (i < j && d(a, b) < min * 1.05) e.push([i, j]); }));
    return { v, e };
  });

  // soft light rays, drawn once and blurred, then slowly turned each frame
  const RAYS = document.createElement("canvas");
  (() => {
    RAYS.width = RAYS.height = 512;
    const x = RAYS.getContext("2d"), c = 256;
    const gr = x.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, "rgba(255,255,255,0.11)"); gr.addColorStop(0.5, "rgba(255,255,255,0.03)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    x.filter = "blur(7px)";
    x.fillStyle = gr;
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 6.283 + Math.sin(i * 7.3) * 0.35, w = 0.035 + (i % 3) * 0.025;
      x.beginPath(); x.moveTo(c, c);
      x.lineTo(c + Math.cos(a - w) * c, c + Math.sin(a - w) * c);
      x.lineTo(c + Math.cos(a + w) * c, c + Math.sin(a + w) * c);
      x.closePath(); x.fill();
    }
  })();

  // background stars of the mind
  let mbg = [];
  function mindResize() {
    MDPR = Math.min(devicePixelRatio || 1, 2);
    MW = mind.clientWidth; MH = mind.clientHeight;
    mcv.width = MW * MDPR; mcv.height = MH * MDPR;
    MS = Math.min(MW * 0.36, MH * 0.4);
    mbg = Array.from({ length: Math.round((MW * MH) / 2800) }, () => ({
      x: Math.random(), y: Math.random(), r: Math.random() < 0.9 ? 1 : 1.8, a: 0.15 + Math.random() * 0.55,
      d: Math.random(), ts: 0.5 + Math.random() * 2, ph: Math.random() * 6.28,
    }));
  }
  addEventListener("resize", () => { if (state.clone) mindResize(); });

  const cam = { rx: 0, ry: 0 };
  function proj(x, y, z) {
    const cy = Math.cos(cam.ry), sy = Math.sin(cam.ry), cx = Math.cos(cam.rx), sx = Math.sin(cam.rx);
    const X = x * cy - z * sy; let Z = x * sy + z * cy;
    const Y = y * cx - Z * sx; Z = y * sx + Z * cx;
    const d = 2.6 / Math.max(0.3, 2.6 + Z), sc = MS * anim.zoom * d;
    return { x: MCX + X * sc, y: MCY + Y * sc, s: d * anim.zoom, z: Z };
  }
  function dotted(g, a, b, prog, color, n, size) {
    g.fillStyle = color;
    const upto = Math.floor(n * prog);
    for (let i = 0; i <= upto; i++) {
      const q = arc(a, b, i / n), p = proj(q.x, q.y, q.z);
      g.beginPath(); g.arc(p.x, p.y, size * Math.min(1.6, p.s), 0, 6.283); g.fill();
    }
  }

  function mindFrame(now) {
    mindRAF = requestAnimationFrame(mindFrame);
    const t = now / 1000, g = mctx;
    for (const k in anim) anim[k] += (goal[k] - anim[k]) * 0.03;
    activeP += ((activeNode >= 0 ? 1 : 0) - activeP) * 0.05;
    cam.ry = Math.sin(t * 0.07) * 0.22 + mouse.x * 0.2;
    cam.rx = Math.sin(t * 0.05) * 0.05 + mouse.y * 0.1;
    MCX = MW / 2; MCY = MH * (MW < 700 ? 0.36 : 0.37);

    g.setTransform(MDPR, 0, 0, MDPR, 0, 0);
    g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    g.fillStyle = "#000"; g.fillRect(0, 0, MW, MH);
    g.globalCompositeOperation = "lighter";

    // soft light rays from the centre
    const R = Math.hypot(MW, MH) * 0.6;
    g.save();
    g.translate(MCX, MCY); g.rotate(t * 0.012);
    g.globalAlpha = anim.rays;
    g.drawImage(RAYS, -R, -R, R * 2, R * 2);
    g.restore();

    // far stars
    g.fillStyle = "#fff";
    for (const s of mbg) {
      g.globalAlpha = s.a * (0.55 + 0.45 * Math.sin(t * s.ts + s.ph));
      g.fillRect(s.x * MW - mouse.x * 10 * s.d, s.y * MH - mouse.y * 10 * s.d, s.r, s.r);
    }
    g.globalAlpha = 1;

    // links from the centre to each topic
    if (anim.link > 0.01) nodeWorld.forEach((n) => dotted(g, ORIGIN, n, anim.link, `rgba(255,255,255,${0.2 * anim.link})`, 34, 1.1));
    // the visitor's blue path to the centre, and to the topic they picked
    if (anim.youLine > 0.01) dotted(g, YOU, ORIGIN, anim.youLine, "rgba(95,135,255,0.9)", 30, 1.7);
    if (activeNode >= 0 && activeP > 0.01) dotted(g, ORIGIN, nodeWorld[activeNode], activeP, "rgba(95,135,255,0.9)", 34, 1.7);

    // sparks
    for (const p of parts) {
      p.x += (p.tx - p.x) * 0.022; p.y += (p.ty - p.y) * 0.022; p.z += (p.tz - p.z) * 0.022;
      const q = proj(p.x + Math.sin(t * 0.6 + p.ph) * 0.006, p.y + Math.cos(t * 0.5 + p.ph) * 0.006, p.z);
      if (q.z < -2.2 || q.x < -40 || q.x > MW + 40 || q.y < -40 || q.y > MH + 40) continue;
      const size = p.s * 6.5 * q.s;
      g.globalAlpha = Math.min(1, p.b * clamp(q.s, 0.25, 1.3) * (0.7 + 0.3 * Math.sin(t * 2 + p.ph)));
      g.drawImage(SPR[p.tint], q.x - size, q.y - size, size * 2, size * 2);
    }
    g.globalAlpha = 1;

    // topic nodes: a bright core with a slowly turning wireframe
    nodeWorld.forEach((n, k) => {
      const q = proj(n.x, n.y, n.z);
      nodeScreen[k].x = q.x; nodeScreen[k].y = q.y;
      if (anim.wire < 0.01) return;
      const hot = k === hoverNode || k === activeNode;
      const core = (hot ? 16 : 11) * q.s;
      g.globalAlpha = anim.wire;
      g.drawImage(SPR[0], q.x - core, q.y - core, core * 2, core * 2);
      g.strokeStyle = `rgba(230,232,245,${(hot ? 0.75 : 0.42) * anim.wire})`;
      g.lineWidth = 1;
      if (n.kind === 2) {
        for (let r = 0; r < 2; r++) {
          g.beginPath();
          g.ellipse(q.x, q.y, (16 + r * 9) * q.s, (16 + r * 9) * q.s * (0.45 + r * 0.5), t * 0.3 + r, 0, 6.283);
          g.stroke();
        }
      } else {
        const sh = SHAPES[n.kind === 0 ? 0 : (k % 2 ? 1 : 2)], sz = 0.075;
        const ca = Math.cos(t * 0.4 + k), sa = Math.sin(t * 0.4 + k), cb = Math.cos(0.5 + k), sb = Math.sin(0.5 + k);
        const pv = sh.v.map(([x, y, z]) => {
          const X = x * ca - z * sa, Z = x * sa + z * ca, Y = y * cb - Z * sb, Z2 = y * sb + Z * cb;
          return proj(n.x + X * sz, n.y + Y * sz, n.z + Z2 * sz);
        });
        g.beginPath();
        sh.e.forEach(([a, b]) => { g.moveTo(pv[a].x, pv[a].y); g.lineTo(pv[b].x, pv[b].y); });
        g.stroke();
      }
    });

    // the centre: you (the owner)
    const c = proj(0, 0, 0), cs = (14 + Math.sin(t * 1.6) * 1.5) * c.s * (0.6 + 0.4 * anim.zoom);
    g.globalAlpha = 1;
    g.drawImage(SPR[0], c.x - cs, c.y - cs, cs * 2, cs * 2);
    if (anim.wire > 0.01) {
      g.strokeStyle = `rgba(255,255,255,${0.22 * anim.wire})`;
      g.beginPath(); g.ellipse(c.x, c.y, 34 * c.s, 34 * c.s, 0, 0, 6.283); g.stroke();
      g.beginPath(); g.ellipse(c.x, c.y, 34 * c.s, 13 * c.s, t * 0.25, 0, 6.283); g.stroke();
    }

    // the visitor
    let yq = null;
    if (anim.you > 0.01) {
      yq = proj(YOU.x, YOU.y, YOU.z);
      const ys = (13 + Math.sin(t * 2.2) * 2) * yq.s;
      g.globalAlpha = anim.you;
      g.drawImage(BLUE, yq.x - ys * 1.6, yq.y - ys * 1.6, ys * 3.2, ys * 3.2);
      g.drawImage(SPR[1], yq.x - ys * 0.6, yq.y - ys * 0.6, ys * 1.2, ys * 1.2);
    }

    // labels
    g.globalCompositeOperation = "source-over";
    if (anim.label > 0.01) {
      g.textBaseline = "middle";
      g.globalAlpha = anim.label;
      g.font = "600 15px Inter, system-ui, sans-serif"; g.fillStyle = "#fff";
      g.fillText(P.name, c.x + 22 * c.s, c.y);
      g.font = "400 13px Inter, system-ui, sans-serif";
      NODES.forEach((n, k) => {
        const hot = k === hoverNode || k === activeNode;
        g.fillStyle = hot ? "#fff" : "rgba(190,192,202,0.72)";
        g.fillText(n.label, nodeScreen[k].x + 26, nodeScreen[k].y + 1);
      });
    }
    if (yq) {
      g.globalAlpha = anim.you;
      g.font = "500 13px Inter, system-ui, sans-serif"; g.fillStyle = "#7f9cff"; g.textBaseline = "middle";
      g.fillText(visitorName || "You", yq.x + 18, yq.y + 1);
    }
    g.globalAlpha = 1;

    // vignette
    const vg = g.createRadialGradient(MW / 2, MH / 2, Math.min(MW, MH) * 0.35, MW / 2, MH / 2, Math.max(MW, MH) * 0.75);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.75)");
    g.fillStyle = vg; g.fillRect(0, 0, MW, MH);
  }

  // ---- story flow: intro -> name -> chat ----
  function dots() {
    const intro = phase === "intro";
    $("#mindDots").innerHTML = STORY.map((_, i) => `<i class="${!intro || i <= scene ? "on" : ""}"></i>`).join("") +
      `<span></span>`;
    $("#mindDots span").textContent = intro ? `${scene + 1} of ${STORY.length}` : `You're talking to ${P.name}'s AI`;
  }
  function setPhase(ph) { phase = ph; mind.dataset.phase = ph; dots(); }
  function caption(text) {
    state.busy++;
    answerEl.classList.add("fade");
    setTimeout(() => {
      answerEl.classList.remove("long");
      answerEl.textContent = text;
      answerEl.classList.remove("fade");
    }, 420);
  }
  function playScene(i) {
    clearTimeout(sceneTimer);
    scene = i;
    setPhase("intro");
    setScene(i);
    qEcho.textContent = "";
    caption(STORY[i]);
    if (state.sound) speak(STORY[i]);
    sceneTimer = setTimeout(() => nextScene(true), 4400);
  }
  function nextScene(auto) {
    if (phase !== "intro") return;
    const now = Date.now();
    if (!auto && now - lastAdvance < 700) return;
    lastAdvance = now;
    if (scene < STORY.length - 1) playScene(scene + 1);
    else endIntro();
  }
  function endIntro() {
    clearTimeout(sceneTimer);
    seenIntro = true;
    setScene(SCENES.length - 1);
    if (!visitorName) askName();
    else toChat(`Welcome back, ${visitorName}. So, how can I help?`);
  }
  function askName() {
    setPhase("name");
    input.placeholder = "Your name";
    say("Before we begin, what should I call you?");
    setTimeout(() => input.focus({ preventScroll: true }), 600);
  }
  function setName(n) {
    visitorName = (n || "").replace(/[^\p{L}\p{N} .'-]/gu, "").trim().slice(0, 24) || "friend";
    try { localStorage.setItem("visitorName", visitorName); } catch (_) {}
    toChat(`Nice to meet you, ${visitorName}. I'm ${P.name}'s AI. Ask me anything: type it, or tap the mic and just talk.`);
  }
  function toChat(greeting) {
    clearTimeout(sceneTimer);
    setPhase("chat");
    Object.assign(goal, FINAL);
    input.placeholder = "Ask anything: skills, code, AI, hiring…";
    if (greeting) say(greeting);
  }
  function startMind(skip) {
    mindResize();
    cancelAnimationFrame(mindRAF);
    mindRAF = requestAnimationFrame(mindFrame);
    qEcho.textContent = "";
    if (skip || seenIntro) {
      setScene(SCENES.length - 1);
      if (!seenIntro) { Object.assign(anim, FINAL); parts.forEach((p) => { p.x = p.tx; p.y = p.ty; p.z = p.tz; }); }
      seenIntro = true;
      if (skip) { setPhase("chat"); input.placeholder = "Ask anything: skills, code, AI, hiring…"; answerEl.textContent = ""; }
      else if (!visitorName) askName();
      else toChat(`Welcome back, ${visitorName}. So, how can I help?`);
    } else {
      scatter();
      Object.assign(anim, SCENES[0]);
      playScene(0);
    }
  }
  function stopMind() { clearTimeout(sceneTimer); cancelAnimationFrame(mindRAF); }
  function pickNode(k) {
    activeNode = k; activeP = 0;
    if (phase !== "chat") toChat();
    ask(NODES[k].q);
  }

  // scroll, swipe, tap and keys move the story on
  mind.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (phase === "intro" && Math.abs(e.deltaY) > 6) nextScene();
  }, { passive: false });
  let touchY = null;
  mind.addEventListener("touchstart", (e) => { touchY = e.touches[0].clientY; }, { passive: true });
  mind.addEventListener("touchend", (e) => {
    if (touchY == null || phase !== "intro" || e.target.closest("button,input,form")) return;
    const dy = touchY - e.changedTouches[0].clientY;
    if (dy > 30) nextScene();
    touchY = null;
  }, { passive: true });
  mcv.addEventListener("click", (e) => {
    if (phase === "intro") return nextScene();
    if (hoverNode >= 0) pickNode(hoverNode);
  });
  mcv.addEventListener("pointermove", (e) => {
    mouse.x = (e.clientX / MW - 0.5) * 2; mouse.y = (e.clientY / MH - 0.5) * 2;
    hoverNode = -1;
    if (anim.label > 0.5) nodeScreen.forEach((n, k) => { if (Math.hypot(e.clientX - n.x, e.clientY - n.y) < 30) hoverNode = k; });
    mind.classList.toggle("hover-node", hoverNode >= 0);
  });
  $("#skipBtn").addEventListener("click", endIntro);
  $("#replayBtn").addEventListener("click", () => { stopVoice(); setConvo(false); activeNode = -1; scatter(); Object.assign(anim, SCENES[0]); playScene(0); });
  $("#mindClose").addEventListener("click", () => closeClone());
  $("#aroundBtn").addEventListener("click", () => ask("Give me a quick introduction: who are you and what do you do?"));
  $("#mindVoice").addEventListener("click", () => { soundTouched = true; setSound(!state.sound); if (state.sound) speak("Voice is on."); });
  input.addEventListener("input", () => askForm.classList.toggle("has-text", input.value.trim().length > 0));

  // MIC = voice conversation. Tap once: it listens, you speak, it understands and
  // answers out loud, then listens again. Tap again to stop.
  // Uses Claude dictation in the artifact, else the browser's speech recognition.
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const micBtn = $("#micBtn");
  let rec = null, dictating = false, heard = "", convo = false, quietTimer, misses = 0;

  function micOn(on) {
    micBtn.classList.toggle("rec", on);
    if (on) setStatus("hearing");
    else if (statusEl.dataset.s === "hearing") setStatus("listening");
  }
  function setConvo(on) {
    convo = on;
    micBtn.setAttribute("aria-label", on ? "Stop talking" : "Talk with your voice");
    micBtn.classList.toggle("on", on);
    if (!on) { clearTimeout(quietTimer); stopMic(); }
  }
  function gotSpeech(q) {
    q = q.trim();
    if (!q) return noSpeech();
    misses = 0;
    ask(q);
  }
  function noSpeech() {
    if (!convo) return;
    if (++misses >= 2) { setConvo(false); toast("I didn't hear anything. Tap MIC to talk again."); return; }
    setTimeout(() => convo && listen(), 300);
  }

  function wireDictation(d) {
    d.onPartial(({ text }) => {
      input.value = (heard + " " + text).trim();
      clearTimeout(quietTimer);
    });
    d.onFinal(({ text }) => {
      heard = (heard + " " + text).trim();
      input.value = heard;
      // you stopped talking for a moment: send it
      clearTimeout(quietTimer);
      quietTimer = setTimeout(() => dictating && d.stop().catch(() => {}), 1300);
    });
    d.onState(({ state: st }) => {
      const was = dictating;
      dictating = st === "listening";
      micOn(dictating);
      if (was && !dictating) { const q = heard; heard = ""; input.value = ""; gotSpeech(q); }
    });
  }

  function listen() {
    if (!state.clone) return setConvo(false);
    state.busy++; // stop any answer still typing/speaking, so it can't overwrite "Hearing you"
    stopVoice();
    if (caps.dict) {
      heard = "";
      caps.dict.start().catch((e) => {
        const code = e && e.code;
        if (code === "not_granted") { caps.dict = null; if (SR) return listen(); setConvo(false); toast("Mic not allowed. Type instead."); }
        else if (convo) { micOn(false); toast("Tap MIC to reply."); setConvo(false); }
      });
      return;
    }
    if (!SR) { setConvo(false); return toast("Voice input isn't available here. Open the link in Chrome, or type."); }
    try {
      rec = new SR();
      rec.lang = "en-IN"; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
      let final = "", errored = false;
      rec.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) final += e.results[i][0].transcript + " ";
          else interim += e.results[i][0].transcript;
        }
        input.value = (final + interim).trim();
      };
      rec.onerror = (e) => {
        errored = true;
        if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture") {
          setConvo(false);
          toast("Mic isn't available here. Open the link in Chrome and allow the mic, or type.");
        } else if (e.error === "no-speech") noSpeech();
      };
      rec.onend = () => {
        micOn(false); rec = null;
        input.value = "";
        if (!errored) gotSpeech(final);
      };
      rec.start();
      micOn(true);
    } catch (_) {
      setConvo(false); toast("Couldn't start the mic. Type instead.");
    }
  }

  function stopMic() {
    if (caps.dict && dictating) caps.dict.stop().catch(() => {});
    if (rec) { try { rec.abort(); } catch (_) {} rec = null; micOn(false); }
  }

  micBtn.addEventListener("click", () => {
    if (convo) return setConvo(false);
    if (!soundTouched && !state.sound) setSound(true);
    misses = 0;
    setConvo(true);
    listen(); // started straight from the tap, so the browser allows the mic
  });

  // toast
  let tt;
  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg; el.classList.add("show");
    clearTimeout(tt); tt = setTimeout(() => el.classList.remove("show"), 2200);
  }

  /* =========================================================
     8. BOOT
  ========================================================= */
  const bootN = $("#bootN");
  let n = 0;
  const boot = setInterval(() => {
    n = Math.min(100, n + Math.ceil(Math.random() * 9));
    bootN.textContent = String(n).padStart(2, "0");
    if (n >= 100) {
      clearInterval(boot);
      setTimeout(() => { $("#boot").classList.add("done"); document.body.classList.add("ready"); }, 200);
    }
  }, reduce ? 1 : 28);
})();
