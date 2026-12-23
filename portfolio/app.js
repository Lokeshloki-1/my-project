(() => {
  const P = window.PROFILE;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const state = {
    clone: false, sound: false, tilt: false, talking: 0, speaking: false,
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
  $("#bigface").innerHTML = faceSVG("B");
  $("#smallface").innerHTML = faceSVG("S");
  $("#storyFace").innerHTML = faceSVG("T");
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
    if (window.__storyCover) { requestAnimationFrame(frame); return; } // the story fills the screen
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
    // with the clone open, face3d.js draws soft smoke instead
    state.rib = state.rib == null ? 1 : state.rib + ((state.clone && document.querySelector(".face3d") ? 0 : 1) - state.rib) * 0.05;
    const dim = state.rib;
    if (dim > 0.02) for (const r of ribbons) {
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
    m = mouthNow(t) * 0.75;
    state.mouth = (state.mouth || 0) + (m - (state.mouth || 0)) * 0.35;
    faces.forEach((f) => f.style.setProperty("--m", state.mouth.toFixed(3)));

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* =========================================================
     4. POINTER: parallax + head tilt
  ========================================================= */
  const big = $("#bigface svg");
  window.__faceTilt = () => state.tilt; // the 3D face (face3d.js) asks this
  function look(nx, ny) {
    state.mx = nx; state.my = ny;
    if (!state.tilt) { nx = ny = 0; }
    big.style.transform = `rotateY(${nx * 16}deg) rotateX(${-ny * 12}deg)`;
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
  const caps = { ai: null, tts: null, dict: null, gem: false };
  // The voices to choose from: the device's own voice made deep, then deeper still, then Claude's four,
  // whose pitch cannot be changed.
  // Which one sounds most like a man is up to the visitor's ear: the [ Voice n ] button tries the next one.
  let VOICES = ["deep", "deeper", "rounded", "buttery", "glassy", "airy"];
  const DEEP = { deep: [0.55, 0.9], deeper: [0.3, 0.86] };      // pitch and pace (1 is the voice as it comes)
  let voiceIx = 0;
  try { voiceIx = Math.max(0, VOICES.indexOf(localStorage.getItem("clone-voice-2") || "deep")); } catch (_) {}
  let ttsReady = null, ttsLastStart = 0, speechSeq = 0;
  // What the voice is really doing, from the audio events, so the mouth and the words keep pace with it.
  // active: a line is being spoken (maybe still loading); on: sound is coming out right now;
  // level: how loud Gemini's voice is just now (-1: not known);
  // chars: how far the browser voice has read; ms: how far Claude's voice has played; pulse: last word start.
  const vs = { active: false, on: false, start: 0, chars: -1, ms: -1, pulse: 0, level: -1 };
  function voiceOn(on) {
    if (on && !vs.on) vs.start = performance.now();
    vs.on = on;
  }
  if (window.claude && typeof window.claude.use === "function") {
    const use = (n) => window.claude.use(n).catch(() => null);
    use("sample").then((x) => (caps.ai = x));
    ttsReady = use("tts").then((x) => {
      caps.tts = x;
      if (x && x.onState) x.onState(({ state: st }) => {
        if (st === "speaking") ttsLastStart = Date.now();
        voiceOn(st === "speaking");
      });
      if (x && x.onPosition) x.onPosition(({ ms }) => { vs.ms = ms; });
    });
    use("dictation").then((x) => { caps.dict = x; if (x) wireDictation(x); });
  }

  // On your own site (see netlify/) Gemini answers and speaks, if its key is set there. Claude's pages can't reach it.
  const GEM = ["Charon", "Algenib", "Orus", "Fenrir"];
  if (!window.claude && /^http/.test(location.protocol)) {
    const mine = /^(localhost|127\.0\.0\.1)$/.test(location.hostname); // the owner, trying it out
    fetch("/api/ask").then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((r) => {
      if (!r.ready) {
        if (mine) toast("ready" in r ? "No Gemini key found. Put it in the .env file and start again." : "Gemini is off: this page has no backend. Run: node server.mjs");
        return;
      }
      caps.gem = true;
      VOICES = [...GEM, "deep", "deeper"];
      let saved = null;
      try { saved = localStorage.getItem("clone-voice-2"); } catch (_) {}
      voiceIx = Math.max(0, VOICES.indexOf(saved));
      showVoice();
    }).catch(() => {});
  }
  let actx = null, gemSrc = null;
  const gemLines = new Map(); // lines already fetched
  function gemLine(text, name) {
    const url = `/api/voice?voice=${name}&text=${encodeURIComponent(text)}`;
    if (!gemLines.has(url)) {
      // Tamil letters grow ninefold in a link, so long lines are posted instead
      const get = url.length < 1800 ? fetch(url) : fetch("/api/voice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, voice: name }) });
      const p = get.then(async (r) => { if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "failed"); return r.arrayBuffer(); }).then((b) => actx.decodeAudioData(b));
      p.catch(() => gemLines.delete(url));
      gemLines.set(url, p);
      if (gemLines.size > 12) gemLines.delete(gemLines.keys().next().value);
    }
    return gemLines.get(url);
  }
  // Speak with Gemini: the first sentence alone, so it starts soon, while the rest is on its way.
  // Gives back how many letters were said (all of them if it went well).
  async function gemSpeak(text, name, my) {
    let said = 0;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state !== "running") await Promise.race([actx.resume(), wait(600)]);
      if (actx.state !== "running") return 0;
      const cut = text.slice(0, 1700).match(/^[\s\S]{40,}?[.!?](?=\s)/);
      const parts = cut ? [cut[0], text.slice(cut[0].length)] : [text];
      const lines = parts.map((p) => gemLine(p.trim().slice(0, 1700), name));
      lines.forEach((l) => l.catch(() => {}));
      for (let i = 0; i < parts.length; i++) {
        const buf = await lines[i];
        if (my !== speechSeq) return text.length;
        await new Promise((res) => {
          const src = gemSrc = actx.createBufferSource(), an = actx.createAnalyser(), wave = new Uint8Array(an.fftSize = 512);
          src.buffer = buf; src.connect(an); an.connect(actx.destination);
          const t0 = actx.currentTime;
          const guard = setTimeout(() => end(), buf.duration * 1000 + 1500);
          const step = setInterval(() => {
            if (my !== speechSeq) return end();
            an.getByteTimeDomainData(wave);
            let s = 0; for (const x of wave) s += (x - 128) ** 2;
            vs.level = Math.min(1, Math.sqrt(s / wave.length) / 22);          // the mouth opens with the real sound
            vs.chars = said + Math.floor(Math.min(1, (actx.currentTime - t0) / buf.duration) * parts[i].length);
          }, 40);
          function end() { clearInterval(step); clearTimeout(guard); vs.level = -1; voiceOn(false); res(); }
          src.onended = end; src.start(); voiceOn(true);
        });
        if (my !== speechSeq) return text.length;
        said += parts[i].length;
      }
    } catch (e) {
      const why = { busy: "Gemini's voice has reached its limit for now", key: "Gemini did not accept the key", offline: "Gemini can't be reached" }[e.message] || "Gemini's voice did not work";
      if (my === speechSeq) toast(why + ". Using this device's voice.");
    }
    return said;
  }

  const soundBtn = $("#soundBtn");
  let soundTouched = false; // has the visitor switched the voice on/off themselves?
  function setSound(on) {
    state.sound = on;
    soundBtn.textContent = on ? "[ Voice on ]" : "[ Voice off ]";
    if (!on) stopVoice();
  }
  // try the voice out; the mic rests meanwhile, so it neither cuts the voice off nor hears it
  function sample(text) {
    const again = convo; setConvo(false);
    speak(text).then(() => { if (again && !convo && !vs.active && live()) { misses = 0; setConvo(true); listen(); } });
  }
  const voicePick = $("#voicePick");
  const showVoice = () => (voicePick.textContent = `[ Voice ${voiceIx + 1} ]`);
  showVoice();
  voicePick.addEventListener("click", () => {
    voiceIx = (voiceIx + 1) % VOICES.length;
    try { localStorage.setItem("clone-voice-2", VOICES[voiceIx]); } catch (_) {}
    showVoice();
    soundTouched = true;
    if (!state.sound) setSound(true);
    stopVoice();
    sample("Hi, this is Mukesh's AI clone. Is this voice good?");
  });
  soundBtn.addEventListener("click", () => {
    soundTouched = true;
    setSound(!state.sound);
    if (state.sound) sample("Voice is on."); // instant check that the voice works
  });

  function stopVoice() {
    speechSeq++;
    vs.active = false; vs.on = false;
    try { caps.tts && caps.tts.stop(); } catch (_) {}
    try { gemSrc && gemSrc.stop(); } catch (_) {}
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  }

  // Browser fallback voice: English only, best-sounding voice available.
  let voice;
  function pickVoice() {
    const vs = speechSynthesis.getVoices().filter((v) => /^en[-_]/i.test(v.lang) || v.lang === "en");
    // a male voice, to match the face
    const prefer = [/(guy|andrew|brian|christopher|eric|roger|davis).*(natural|online)/i, /google uk english male/i,
      /microsoft (guy|david|mark|ryan|james)/i, /\bdaniel\b/i, /en-(us-x-(iol|iom|tpd)|gb-x-(rjs|gbb|gbd)|in-x-(end|ene))/i, /\b(alex|aaron|arthur|fred|tom|rishi)\b/i, /\bmale\b/i];
    voice = null;
    for (const re of prefer) { voice = vs.find((v) => re.test(v.name)); if (voice) break; }
    voice = voice || vs.find((v) => /en[-_]US/i.test(v.lang)) || vs.find((v) => /en[-_]GB/i.test(v.lang)) || vs[0] || null;
  }
  if ("speechSynthesis" in window) { pickVoice(); speechSynthesis.addEventListener?.("voiceschanged", pickVoice); }

  function browserSpeak(text) {
    if (!("speechSynthesis" in window)) return Promise.resolve(false);
    speechSynthesis.cancel();
    if (!voice) pickVoice();
    const tamil = /[\u0B80-\u0BFF]/.test(text);                             // an English voice cannot read Tamil
    const tVoice = tamil && speechSynthesis.getVoices().find((v) => /^ta\b/i.test(v.lang));
    const parts = text.split(/(?<=[.!?])\s+/).filter(Boolean); // sentence ends only, so "Node.js" stays whole
    let offset = 0;
    const offsets = parts.map((part) => { const o = text.indexOf(part, offset); offset = o + part.length; return o; });
    return new Promise((res) => {
      let left = parts.length, done = false, started = false;
      const finish = () => { if (!done) { done = true; clearTimeout(guard); res(started); } };
      // if nothing has started after 2.5s, the browser can't speak here
      setTimeout(() => { if (!started) { speechSynthesis.cancel(); finish(); } }, 2500);
      const guard = setTimeout(finish, text.length * 85 + 4000); // never hang
      parts.forEach((part, i) => {
        const u = new SpeechSynthesisUtterance(part.trim());
        // each word the voice reaches: open the mouth and show the text up to there
        u.onboundary = (e) => {
          if (e.name && e.name !== "word") return;
          vs.pulse = performance.now(); vs.chars = offsets[i] + e.charIndex;
          voiceOn(true);
        };
        u.lang = tamil ? "ta-IN" : voice ? voice.lang : "en-US";
        [u.pitch, u.rate] = DEEP[VOICES[voiceIx]] || DEEP.deep; u.volume = 1; // deep and calm, a big man's voice
        if (tamil) { if (tVoice) u.voice = tVoice; } else if (voice) u.voice = voice;
        u.onstart = () => { started = true; vs.chars = Math.max(vs.chars, offsets[i]); voiceOn(true); };
        u.onend = () => { started = true; voiceOn(false); if (--left === 0) finish(); };
        u.onerror = finish;
        speechSynthesis.speak(u);
      });
    });
  }

  // Speak out loud. Resolves when finished. The face's mouth moves while it talks.
  // The deep voices are the device's own; the others are Claude's. Each stands in when the other can't play.
  let deviceSpoke = false, deviceMute = false;
  async function speak(text, quiet) {
    const my = ++speechSeq;
    vs.active = true; vs.on = false; vs.chars = -1; vs.ms = -1;
    try {
      let why = "";
      if (!DEEP[VOICES[voiceIx]] && !caps.tts && ttsReady) await Promise.race([ttsReady, wait(2000)]);
      if (my !== speechSeq) return;
      const gem = caps.gem && GEM.includes(VOICES[voiceIx]);
      if (gem) {
        const said = await gemSpeak(text, VOICES[voiceIx], my);
        if (my !== speechSeq || said) return;     // if it could not start, the device's voice steps in
      }
      const deep = gem || !!DEEP[VOICES[voiceIx]];
      if (deep) {
        if (!deviceMute && await browserSpeak(text)) { deviceSpoke = true; return; }
        if (my !== speechSeq) return;
        if (!deviceSpoke) deviceMute = true;      // it has no voice of its own: no need to wait for it each time
      }
      if (caps.tts) {
        const t0 = Date.now();
        try {
          await caps.tts.speak(text.slice(0, 2000), { language: "en", voice: deep ? "rounded" : VOICES[voiceIx], rate: deep ? 0.88 : 0.95 });
          return;
        } catch (e) {
          why = (e && e.code) || "error";
          if (why === "not_granted") caps.tts = null;
          // it had started and was then stopped or replaced on purpose: stay quiet
          if (my !== speechSeq || (ttsLastStart >= t0 && why !== "rate_limited")) return;
        }
      }
      const ok = !deep && await browserSpeak(text);
      if (!ok && my === speechSeq && !quiet) {
        toast(why ? `Voice couldn't play (${why}). Check volume, then tap Voice on.` : "This browser can't speak. Check volume or try Chrome.");
      }
    } finally {
      if (my === speechSeq) { vs.active = false; vs.on = false; }
    }
  }

  // How open the mouth is right now (0..1). With the voice on it follows the real audio:
  // closed while the voice loads, a fresh opening on each word; with the voice off it moves while text types.
  function mouthNow(t) {
    const syll = 0.2 + 0.8 * Math.abs(Math.sin(t * 11)) * (0.5 + 0.5 * Math.sin(t * 3.1));
    if (vs.active) {
      if (!vs.on) return 0;
      if (vs.level >= 0) return vs.level;
      const sinceWord = performance.now() - vs.pulse;
      const word = sinceWord < 400 ? Math.exp(-sinceWord / 140) : 0; // browser voice: per word
      return Math.max(syll * (vs.chars >= 0 ? 0.6 : 0.9), word);
    }
    return state.talking > 0 ? syll * 0.8 : 0;
  }

  /* =========================================================
     7. THE CLONE: open / close / ask
  ========================================================= */
  const chipsEl = $("#chips"), input = $("#askInput");
  // the AI can talk in two places: the hero clone, or at the bottom of the scroll story
  const heroUI = { input, answer: $("#answer"), echo: $("#qEcho"), mic: $("#micBtn") };
  const storyUI = { input: $("#storyInput"), answer: $("#storyAnswer"), echo: $("#storyQ"), mic: $("#storyMic") };
  let ui = heroUI;
  const live = () => (ui === storyUI ? storyOn : state.clone);
  let storyOn = false;
  const statusEl = $("#status"), statusText = $("#statusText");
  chipsEl.innerHTML = window.CHIPS.map((c, i) => `<button class="chip" style="--i:${i}">${c}</button>`).join("");
  $$(".chip", chipsEl).forEach((b) => b.addEventListener("click", () => ask(b.textContent.replace("/", ""))));

  function setStatus(s) {
    statusEl.dataset.s = s;
    const words = { listening: "Listening", thinking: "Thinking", speaking: "Speaking", hearing: "Hearing you", speak: "Speak now", tap: "Tap here and speak" };
    statusText.textContent = `${P.name}'s clone / ${words[s]}`;
  }
  setStatus("listening");

  function openClone(silent) {
    if (state.clone) return;
    if (scrollY > 40) goTo("hero");
    state.clone = true;
    if (ui !== heroUI) { setConvo(false); ui = heroUI; }
    hero.classList.add("clone");
    // Clicking the face turns the voice on (unless the visitor switched sound off),
    // and the clone introduces itself straight away, inside the click, so browsers allow the voice.
    if (!soundTouched && !state.sound) setSound(true);
    // after the greeting it listens by itself, so you can simply talk; without a mic, the cursor waits in the text box
    const talk = silent !== true && canHear();
    if (talk) { misses = 0; setConvo(true); }
    else setTimeout(() => input.focus({ preventScroll: true }), 700);
    if (silent !== true) say(window.INTRO.replace("{name}", P.name));
  }
  function closeClone() {
    if (!state.clone) return;
    state.clone = false; state.busy++;
    hero.classList.remove("clone");
    stopVoice();
    state.talking = 0; setConvo(false);
    input.blur();
    setStatus("listening");
  }
  $("#avatar").addEventListener("click", () => (state.clone ? closeClone() : openClone()));
  // "Get in touch" opens the clone and asks how to reach you
  $("#touchBtn").addEventListener("click", () => {
    if (!soundTouched && !state.sound) setSound(true);
    if (!state.clone) openClone(true);
    ask("How can I contact you?");
  });

  addEventListener("keydown", (e) => {
    const typing = document.activeElement === input;
    if (e.key === "Escape") closeClone();
    if (e.code === "Space" && !typing && !e.target.closest("button,a,input") && scrollY < innerHeight * 0.5) {
      e.preventDefault();
      state.clone ? closeClone() : openClone();
    }
    if (e.key === "/" && state.clone && !typing) { e.preventDefault(); input.focus(); }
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
    const answerEl = ui.answer;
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

  // Show the answer in step with the voice: nothing while it loads, then the words as they are heard.
  // Browser voice: exact, from its word events. Claude's voice: from how long it has played.
  async function syncType(text, run, voiceP) {
    const answerEl = ui.answer;
    answerEl.classList.toggle("long", text.length > 48);
    answerEl.innerHTML = '<span class="caret"></span>';
    const node = document.createTextNode("");
    answerEl.insertBefore(node, answerEl.firstChild);
    let finished = false, heard = false;
    voiceP.then(() => (finished = true));
    const CPS = 15; // characters a second, for Claude's voice at normal pace
    while (!finished) {
      if (run !== state.busy) return false;
      if (vs.on) heard = true;
      let n = 0;
      if (vs.chars >= 0) n = text.indexOf(" ", vs.chars + 1); // up to the end of the word being said
      else if (vs.ms >= 0) n = Math.round((vs.ms / 1000) * CPS);
      else if (heard) n = Math.round(((performance.now() - vs.start) / 1000) * CPS);
      if (n < 0) n = text.length;
      n = Math.min(text.length, n);
      if (node.data.length !== n && n > node.data.length) {
        node.data = text.slice(0, n);
        answerEl.scrollTop = answerEl.scrollHeight;
      }
      await wait(50);
    }
    if (run !== state.busy) return false;
    node.data = text; // the voice is done (or couldn't play): show it all
    const c = answerEl.querySelector(".caret");
    setTimeout(() => c && c.remove(), 1200);
    return true;
  }

  async function say(text, action, instant, voiceOnly) {
    const run = ++state.busy;
    setStatus("speaking");
    const voiceP = state.sound ? speak(text, voiceOnly) : null;
    if (voiceOnly) { if (voiceP) await voiceP; if (run === state.busy) { setStatus("listening"); if (micOK && live()) { misses = 0; setConvo(true); listen(); } } return; }
    let done;
    if (voiceP) done = await syncType(text, run, voiceP);
    else {
      state.talking++;
      done = await type(text, run, instant);
      state.talking = Math.max(0, state.talking - 1);
    }
    if (run !== state.busy) return;
    setStatus("listening");
    // during a voice conversation, keep talking instead of scrolling the page away
    if (done && action && !convo) runAction(action);
    else if (convo && live()) setTimeout(() => convo && !rec && !dictating && listen(), 350);
  }

  // Real AI answers (Claude, or Gemini on your own site), grounded in data.js so it only says true things.
  const history = [];
  // audio: a recording of the visitor, for Gemini to listen to (then q comes back from it)
  async function ask(q, where, audio) {
    q = q.trim();
    if (!q && !audio) return;
    if (where === "story") {
      if (ui !== storyUI) { setConvo(false); ui = storyUI; }
      if (!soundTouched && !state.sound) setSound(true);
    } else if (!state.clone) openClone(true);
    else if (ui !== heroUI) { setConvo(false); ui = heroUI; }
    // sent by hand while it was still listening: close the mic, so the same words are not sent twice
    if (dictating || rec) { clearTimeout(quietTimer); heard = words = ""; stopMic(); dictating = false; micOn(false); }
    const answerEl = ui.answer;
    const run = ++state.busy;
    stopVoice();
    state.talking = 0;
    ui.echo.textContent = q ? "> " + q : "";
    ui.input.value = "";
    setStatus("thinking");
    answerEl.classList.remove("long");
    answerEl.innerHTML = '<span class="caret"></span>';
    let hit = match(q);

    let text = "", streamed = false;
    if (caps.ai) {
      try {
        const res = await caps.ai(window.buildPrompt(q, history), {
          modelTier: "default",
          cache: false,
          onText: ({ text: t }) => {
            if (run !== state.busy || !t || /^thinking/i.test(t)) return;
            if (state.sound) return; // the voice will read it out, and the words appear with it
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
    } else if (caps.gem) {
      try {
        const r = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(audio ? { audio, history } : { q, history }) });
        if (r.ok) {
          const a = await r.json();
          text = (a.text || "").trim();
          if (audio && run === state.busy) {
            if (!a.heard || !text) { answerEl.textContent = ""; setStatus("listening"); toast("I didn't catch that. Please say it again."); return noSpeech(); }
            misses = 0; q = a.heard; hit = match(q); ui.echo.textContent = "> " + q;
          }
        }
        else if (run === state.busy) {
          const why = (await r.json().catch(() => ({}))).error;
          toast(why === "key" ? "Gemini did not accept the key." : why === "offline" ? "Gemini can't be reached. Check the internet." : "The AI is busy. Using my saved answers for now.");
        }
      } catch (_) { if (run === state.busy) toast("The backend has stopped. Start it again."); }
    } else {
      await wait(450 + Math.random() * 450);
    }
    if (run !== state.busy) return;
    if (!text && audio) { answerEl.textContent = ""; setStatus("listening"); return waitForTap(true); }   // the reason is already on screen
    if (!text) { text = hit ? hit.answer : window.FALLBACK; streamed = false; }
    history.push([q, text]);
    if (history.length > 6) history.shift();
    say(text, hit && hit.action, streamed);
  }
  $("#askForm").addEventListener("submit", (e) => { e.preventDefault(); ask(input.value); });
  // lets the scroll story (story.js) hand questions to the AI
  window.__ai = {
    ask: (q, where) => ask(q, where),
    talking: () => mouthNow(performance.now() / 1000) > 0.05,
    mouth: (t) => mouthNow(t),
    // the story reached its end (or left it)
    storyEnd(on) {
      storyOn = on;
      if (on) {
        if (state.clone) closeClone();
        if (ui !== storyUI) { setConvo(false); ui = storyUI; }
        if (!soundTouched && !state.sound) setSound(true);
        if (state.sound) say("So tell me, how can I help?", null, true, true);
      } else if (ui === storyUI) {
        state.busy++; setConvo(false); stopVoice(); state.talking = 0;
      }
    },
  };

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

  // tilt
  const tiltBtn = $("#tiltBtn");
  tiltBtn.addEventListener("click", async () => {
    state.tilt = !state.tilt;
    tiltBtn.classList.toggle("on", state.tilt);
    if (state.tilt && window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === "function") {
      try { await DeviceOrientationEvent.requestPermission(); } catch (_) {}
    }
    look(state.mx, state.my);
    toast(state.tilt ? "Head follows you" : "Head still");
  });
  addEventListener("deviceorientation", (e) => {
    if (e.gamma == null) return;
    look(clamp(e.gamma / 30, -1, 1), clamp((e.beta - 45) / 30, -1, 1));
  });

  // MIC = voice conversation. Tap once: it listens, you speak, it understands and
  // answers out loud, then listens again. Tap again to stop.
  // Uses Claude dictation in the artifact, else the browser's speech recognition.
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const micBtns = [heroUI.mic, storyUI.mic];
  // micOK: the mic has worked once; micNo: it was refused, so it is not asked for again on its own;
  // tapToTalk: the browser wants a tap before it listens again, and a tap anywhere will do
  let micOK = false, micNo = false, tapToTalk = false;
  const canRecord = () => caps.gem && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const canHear = () => !micNo && !!(caps.dict || canRecord() || SR);
  function waitForTap(quiet) {
    if (!convo) return;
    micOn(false); tapToTalk = true; setStatus("tap");
    if (!quiet) toast("Tap anywhere and speak.");
  }
  addEventListener("click", (e) => {
    if (!tapToTalk || !convo || !live() || e.target.closest("button,a,input,textarea")) return;
    tapToTalk = false; misses = 0; listen();
  });
  // typing instead: leave the mic alone
  [heroUI.input, storyUI.input].forEach((x) => x.addEventListener("input", (e) => { if (e.isTrusted && convo) setConvo(false); }));
  let rec = null, dictating = false, heard = "", convo = false, quietTimer, misses = 0;

  function micOn(on) {
    micBtns.forEach((b) => b.classList.toggle("rec", on && b === ui.mic));
    if (on) { micOK = true; setStatus("hearing"); }
    else if (/hearing|speak$/.test(statusEl.dataset.s)) setStatus("listening");
  }
  function setConvo(on) {
    convo = on; tapToTalk = false;
    micBtns.forEach((b) => {
      const me = on && b === ui.mic;
      if (b === heroUI.mic) b.textContent = me ? "Stop" : "Mic";
      b.classList.toggle("on", me);
    });
    if (!on) { clearTimeout(quietTimer); stopMic(); }
  }
  function gotSpeech(q) {
    q = q.trim();
    if (!q) return noSpeech();
    misses = 0;
    ask(q, ui === storyUI ? "story" : undefined);
  }
  function noSpeech() {
    if (!convo) return;
    if (++misses >= 2) return waitForTap();
    setTimeout(() => convo && listen(), 300);
  }

  // what has been heard so far; when it stops changing for a moment you have finished: it is sent, no button needed
  let words = "";
  function hearWords(text, pause) {
    if (!dictating || text === words) return;
    words = text; ui.input.value = text;
    clearTimeout(quietTimer);
    if (text) quietTimer = setTimeout(finishWords, pause);
  }
  function finishWords() {
    if (!dictating) return;
    caps.dict.stop().catch(() => {});
    quietTimer = setTimeout(sendWords, 700);     // the mic normally closes at once; if it doesn't say so, send anyway
  }
  function sendWords(reason) {
    if (!dictating) return;
    clearTimeout(quietTimer);
    const q = words; words = heard = ""; ui.input.value = "";
    dictating = false; micOn(false);
    if (!q && reason === "viewer_stopped") return setConvo(false);
    gotSpeech(q);
  }
  function wireDictation(d) {
    d.onPartial(({ text }) => hearWords((heard + " " + text).trim(), 1500));
    d.onFinal(({ text }) => {
      if (!dictating) return;
      heard = (heard + " " + text).trim();
      if (heard === words) { clearTimeout(quietTimer); quietTimer = setTimeout(finishWords, 900); }
      else hearWords(heard, 900);
    });
    d.onState(({ state: st, reason }) => {
      if (st === "listening") { dictating = true; micOn(true); }
      else setTimeout(() => sendWords(reason), 60);      // a last word may arrive together with the closing
    });
  }

  // Record the visitor and hand the recording to Gemini, which understands Tamil, English and more.
  // It starts by itself when a voice comes and ends after a second of quiet.
  async function record() {
    let stream, node, src, stopped = false;
    const me = rec = { abort: () => close() };
    function close() {
      if (stopped) return; stopped = true;
      try { node && (node.onaudioprocess = null, node.disconnect()); src && src.disconnect(); } catch (_) {}
      stream && stream.getTracks().forEach((t) => t.stop());   // free the mic, so the answer plays at full volume
      if (rec === me) { rec = null; micOn(false); }
    }
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state !== "running") await Promise.race([actx.resume(), wait(600)]);
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      if (stopped) return;
      close();
      if (e && e.name === "NotReadableError") { toast("Another app is using the mic. Close it, then tap here."); return waitForTap(true); }
      micNo = true; setConvo(false);
      return toast(e && e.name === "NotFoundError" ? "No mic found. Type instead." : "Mic is blocked. Tap the icon left of the address, allow the microphone, then reload.");
    }
    if (stopped) return stream.getTracks().forEach((t) => t.stop());
    if (actx.state !== "running") { close(); return waitForTap(); }
    src = actx.createMediaStreamSource(stream); node = actx.createScriptProcessor(2048, 1, 1);
    const frame = 2048 / actx.sampleRate;
    let chunks = [], floor = 0.01, loud = 0, voiced = 0, talking = false, quiet = 0, time = 0, peak = 0;
    node.onaudioprocess = (e) => {
      const x = new Float32Array(e.inputBuffer.getChannelData(0));
      let s = 0; for (const v of x) s += v * v;
      const level = Math.sqrt(s / x.length);
      peak = Math.max(peak, level); time += frame;
      floor = level < floor ? Math.max(level, 0.0005) : floor * 1.005;         // how loud the room is
      const on = level > clamp(floor * 3, 0.006, 0.05);
      chunks.push(x);
      if (!talking) {
        loud = on ? loud + 1 : Math.max(0, loud - 1);
        if (loud >= 3) { talking = true; quiet = 0; voiced = loud * frame; setStatus("hearing"); }
        else if (chunks.length * frame > 0.6) chunks.shift();                   // keep a little from before, for the first word
        if (!talking && time > 10) { close(); if (peak < 0.0004) { toast("The mic gives no sound. Check that it isn't muted."); waitForTap(true); } else noSpeech(); }
        return;
      }
      if (on) { quiet = 0; voiced += frame; } else quiet += frame;
      if (quiet < 1.2 && chunks.length * frame < 30) return;
      const rate = actx.sampleRate; close();
      if (voiced < 0.25) return noSpeech();                                     // a knock or a click
      ask("", ui === storyUI ? "story" : undefined, toWav(chunks, rate));
    };
    src.connect(node); node.connect(actx.destination);
    micOn(true); setStatus("speak");
  }
  // 16 kHz mono WAV as base64
  function toWav(chunks, rate) {
    const step = rate / 16000, all = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
    let at = 0; chunks.forEach((c) => { all.set(c, at); at += c.length; });
    const n = Math.floor(all.length / step), b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer);
    const word = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
    word(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); word(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); word(36, "data"); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      const from = Math.floor(i * step), to = Math.max(from + 1, Math.floor((i + 1) * step));
      let s = 0; for (let j = from; j < to; j++) s += all[j] || 0;
      v.setInt16(44 + i * 2, clamp(s / (to - from), -1, 1) * 32767, true);
    }
    let out = ""; for (let i = 0; i < b.length; i += 8192) out += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
    return btoa(out);
  }

  function listen() {
    if (!live()) return setConvo(false);
    state.busy++; // stop any answer still typing/speaking, so it can't overwrite "Hearing you"
    stopVoice();
    if (caps.dict) {
      heard = words = "";
      caps.dict.start().catch((e) => {
        const code = e && e.code;
        if (code === "not_granted") { caps.dict = null; if (SR) return listen(); micNo = true; setConvo(false); toast("Mic not allowed. Type instead."); }
        else waitForTap();
      });
      return;
    }
    if (canRecord()) return record();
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
        ui.input.value = (final + interim).trim();
      };
      rec.onerror = (e) => {
        errored = true;
        if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture") {
          micNo = true; setConvo(false);
          toast("Mic isn't available here. Open the link in Chrome and allow the mic, or type.");
        } else if (e.error === "no-speech") noSpeech();
      };
      rec.onend = () => {
        micOn(false); rec = null;
        ui.input.value = "";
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

  micBtns.forEach((b) => b.addEventListener("click", () => {
    const want = b === storyUI.mic ? storyUI : heroUI;
    if (convo && ui === want) return setConvo(false);
    setConvo(false);
    if (want === heroUI && !state.clone) openClone(true);
    ui = want;
    if (!soundTouched && !state.sound) setSound(true);
    misses = 0;
    setConvo(true);
    listen(); // started straight from the tap, so the browser allows the mic
  }));

  // toast
  let tt;
  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg; el.classList.add("show");
    clearTimeout(tt); tt = setTimeout(() => el.classList.remove("show"), Math.max(2200, msg.length * 60));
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
