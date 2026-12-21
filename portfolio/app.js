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
  $("#mail").href = `mailto:${P.email}`;
  $("#mail").textContent = P.email;
  $("#gh").href = P.github;
  $("#li").href = P.linkedin;
  $("#yr").textContent = new Date().getFullYear();
  $(".clone-cta span").textContent = "A clone, not me. Ask it anything, it talks back.";

  $("#stack").innerHTML = [...P.stack, ...P.stack].map((s) => `<span>${s}</span>`).join("");

  // statement words fade in one by one
  $("#statement").innerHTML = P.statement
    .split(" ").map((w, i) => `<span class="w" style="--i:${i}">${w}</span>`).join(" ");

  const palettes = [
    ["#5b6cff", "#b06bff"], ["#22c55e", "#0ea5e9"], ["#f59e0b", "#ef4444"], ["#06b6d4", "#8b5cf6"],
  ];
  $("#workList").innerHTML = P.work.map((w, i) => {
    const [c1, c2] = palettes[i % palettes.length];
    const rows = [70, 45, 88, 60, 30, 76, 52]
      .map((x, j) => `<span class="row${j === 2 ? " hl" : ""}" style="--w:${x}%;--i:${j}"></span>`).join("");
    const tag = w.link ? "a" : "article";
    const href = w.link ? ` href="${w.link}" target="_blank" rel="noopener"` : "";
    return `<${tag} class="card rv" style="--d:${(i % 2) * 120}ms;--c1:${c1};--c2:${c2}"${href}>
      <div class="card__vis">
        <span class="card__no">${String(i + 1).padStart(2, "0")}</span>
        <span class="card__kind">${w.kind}</span>
        <div class="mock"><div class="bar"><i></i><i></i><i></i></div>${rows}</div>
      </div>
      <div class="card__meta">
        <h3>${w.title}<small>${w.year}</small></h3>
        <p>${w.desc}</p>
        <div class="tags">${w.tags.map((t) => `<span>${t}</span>`).join("")}</div>
      </div>
      <span class="go">&rarr;</span>
    </${tag}>`;
  }).join("");

  $("#labList").innerHTML = P.lab.map((l, i) => `
    <div class="lab__item rv" style="--d:${i * 90}ms">
      <span class="n">${String(i + 1).padStart(2, "0")}</span>
      <h3>${l.title}</h3><p>${l.desc}</p><span class="arr">&rarr;</span>
    </div>`).join("");

  $("#aboutText").innerHTML = P.about.split(" ").map((w) => `<span class="w">${w}</span>`).join(" ");

  P.stats = P.stats || [
    { n: P.work.length, label: "Projects shown here" },
    { n: P.stack.length, label: "Tools I use" },
    { n: P.lab.length, label: "Experiments" },
  ];
  $("#stats").innerHTML = P.stats.map((s, i) => `
    <div class="stat rv" style="--d:${i * 120}ms"><b data-count="${s.n}" data-suffix="${s.suffix || ""}">0</b><span>${s.label}</span></div>`).join("");

  $("#timeline").innerHTML = P.timeline.map((t) => `
    <div class="tl__item rv"><b>${t.year}</b><p>${t.text}</p></div>`).join("");

  // split headings into masked words
  $$(".split").forEach((h) => {
    h.innerHTML = h.textContent.split(" ")
      .map((w, i) => `<span class="w"><span style="--i:${i}">${w}</span></span>`).join(" ");
  });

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
  const big = $("#bigface svg");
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

  const hero = $("#hero"), progress = $("#progress"), scrub = $$("#aboutText .w"), tl = $("#timeline");
  const sections = ["work", "lab", "about", "contact"].map((id) => $("#" + id));
  const navLinks = $$("#nav a");
  const heroParts = [$(".topbar"), $(".hero__bottom"), $("#orb"), $(".avatar"), $(".chips")];

  function onScroll() {
    scrollY = window.scrollY;
    const vh = innerHeight;
    const max = document.documentElement.scrollHeight - vh;
    progress.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;

    // hero parallax out
    const hp = clamp(scrollY / vh);
    heroParts.forEach((el, i) => {
      el.style.translate = `0 ${-hp * (60 + i * 30)}px`;
      el.style.opacity = 1 - hp * 1.3;
    });

    // about words light up
    const r = $("#aboutText").getBoundingClientRect();
    const p = clamp((vh * 0.85 - r.top) / (r.height + vh * 0.35));
    const lit = Math.floor(p * scrub.length);
    scrub.forEach((w, i) => w.classList.toggle("lit", i < lit));

    // timeline line draws
    const tr = tl.getBoundingClientRect();
    tl.style.setProperty("--p", clamp((vh * 0.75 - tr.top) / tr.height).toFixed(3));

    // active nav
    let cur = null;
    sections.forEach((s) => { if (s.getBoundingClientRect().top < vh * 0.45) cur = s.id; });
    navLinks.forEach((a) => a.classList.toggle("active", a.dataset.sec === cur));
  }
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // 3D tilt on work cards
  $$(".card").forEach((c) => {
    c.addEventListener("pointermove", (e) => {
      const b = c.getBoundingClientRect();
      const x = (e.clientX - b.left) / b.width - 0.5, y = (e.clientY - b.top) / b.height - 0.5;
      c.style.transform = `rotateY(${x * 8}deg) rotateX(${-y * 8}deg)`;
      c.style.setProperty("--gx", (x + 0.5) * 100 + "%");
      c.style.setProperty("--gy", (y + 0.5) * 100 + "%");
    });
    c.addEventListener("pointerleave", () => (c.style.transform = ""));
  });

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
  const chipsEl = $("#chips"), input = $("#askInput"), answerEl = $("#answer"), qEcho = $("#qEcho");
  const statusEl = $("#status"), statusText = $("#statusText");
  chipsEl.innerHTML = window.CHIPS.map((c, i) => `<button class="chip" style="--i:${i}">${c}</button>`).join("");
  $$(".chip", chipsEl).forEach((b) => b.addEventListener("click", () => ask(b.textContent.replace("/", ""))));

  function setStatus(s) {
    statusEl.dataset.s = s;
    const words = { listening: "Listening", thinking: "Thinking", speaking: "Speaking", hearing: "Hearing you" };
    statusText.textContent = `${P.name}'s clone / ${words[s]}`;
  }
  setStatus("listening");

  function openClone(silent) {
    if (state.clone) return;
    if (scrollY > 40) goTo("hero");
    state.clone = true; state.warp = 1;
    hero.classList.add("clone");
    setTimeout(() => input.focus({ preventScroll: true }), 700);
    // Clicking the face turns the voice on (unless the visitor switched sound off),
    // and the clone introduces itself straight away, inside the click, so browsers allow the voice.
    if (!soundTouched && !state.sound) setSound(true);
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
  $("#talkAgain").addEventListener("click", () => openClone());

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
      name: P.name, role: P.role, location: P.location, bio: P.bio, statement: P.statement,
      email: P.email, github: P.github, stack: P.stack, work: P.work, lab: P.lab, about: P.about,
      timeline: P.timeline, notes: window.KB.map((k) => k.answer),
    };
    const convo = history.map(([u, a]) => `Visitor: ${u}\nClone: ${a}`).join("\n");
    return `You are the AI clone of ${P.name}, talking out loud to a visitor on ${P.name}'s portfolio website.
Talk like a real person in a relaxed voice conversation: warm, natural, confident, first person ("I", meaning ${P.name}).
Rules:
- The visitor may be speaking through a microphone, so their words can have speech-recognition mistakes, or be in Tamil or Tanglish. Work out what they most likely meant and answer that.
- Always reply in English.
- Keep it short: 1 to 3 spoken sentences, under 60 words.
- Plain sentences only: no markdown, lists, emoji, links or code.
- Use only the facts below. Never invent jobs, clients, degrees, dates or numbers. If you don't know, say so honestly and suggest emailing ${P.email}.
- If the visitor asks to see the work, a tour, or how to contact or hire, say you'll take them there.
- General questions (not about ${P.name}) can get a short, friendly, helpful answer.

Facts about ${P.name} (JSON):
${JSON.stringify(facts)}

${convo ? "Conversation so far:\n" + convo + "\n\n" : ""}Visitor: ${q}
Clone:`;
  }

  async function ask(q) {
    q = q.trim();
    if (!q) return;
    if (!state.clone) openClone(true);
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
  $("#askForm").addEventListener("submit", (e) => { e.preventDefault(); ask(input.value); });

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
  tiltBtn.classList.add("on");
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
  const micBtn = $("#micBtn");
  let rec = null, dictating = false, heard = "", convo = false, quietTimer, misses = 0;

  function micOn(on) {
    micBtn.classList.toggle("rec", on);
    if (on) setStatus("hearing");
    else if (statusEl.dataset.s === "hearing") setStatus("listening");
  }
  function setConvo(on) {
    convo = on;
    micBtn.textContent = on ? "Stop" : "Mic";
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
