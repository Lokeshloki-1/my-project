/* =========================================================
   OPENING: the AI is trapped behind the screen, and your scrolling moves it.
   Scroll down: from holding the glass with both hands it punches three times
   and lets its head hang; the camera moves close and a hand follows your
   mouse; the power goes, it sinks into the dark; it wakes in blue light, and
   the glass breaks onto the site. Stop, and it stops; scroll up, and it all
   runs backwards (also from the top of the site).
   The robot itself is live 3D (robot3d.js, three.js): its face and eyes follow
   the mouse, and a mouse on a palm folds that hand and turns the background orange. The scroll, the
   ripples on the glass, the words, the sparks and the falling glass are here.
   Turn it off in data.js.
========================================================= */
(() => {
  const boot = document.getElementById("boot"), cv = document.getElementById("bootCv"), cv3 = document.getElementById("boot3d"), R3 = window.ROBOT3D, nEl = document.getElementById("bootN"), skipBtn = document.getElementById("bootSkip");
  const talker = window.ROBOT_TALK, onBar = (e) => !!(e.target.closest && e.target.closest(".talk, .hands, .hud, .hudbig"));      // robot-voice.js: he speaks and listens once he stands
  const TITLE = ((window.PROFILE || {}).name || "Hello").toUpperCase();
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TEAL = "95,240,228";
  let over = false;                            // the site is open and this scene rests
  window.__intro = true;                       // the page behind rests meanwhile (app.js, face3d.js)
  function finish() {
    over = true; window.__intro = false;
    boot.classList.add("open", "done"); document.body.classList.add("ready"); document.body.classList.remove("locked");
  }
  if (window.PRELOADER === false || calm || !cv || !cv3 || !R3) return finish();
  document.body.classList.add("locked");
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";   // the scene opens onto the top of the page

  const g = cv.getContext("2d");
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mix = (a, b, k) => a + (b - a) * k;
  const ease = (k) => k * k * (3 - 2 * k);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const rr = (a, b) => a + rnd() * (b - a);

  // the scene is 1000 x 560 units around the middle; U is one unit in pixels
  let W, H, U;
  function size() {
    const d = Math.min(devicePixelRatio || 1, 1.5);
    W = cv.width = Math.round(innerWidth * d); H = cv.height = Math.round(innerHeight * d);
    U = Math.min(H / 560, W / 640); R3.frame(W, H);
  }
  const ramp = (t, a, b) => ease(clamp((t - a) / (b - a)));

  /* ---------- the robot ---------- */
  let ready = false;
  R3.start(cv3).then((ok) => { ok ? ready = true : finish(); }, (e) => { console.error(e); finish(); });
  cv3.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (!over) finish(); });
  let lookX = 0, lookY = 0, near = false, cx = 0, cy = 0, warmth = 0, sx = 0, sy = 0, tapping = 0, tapAt = 0, on = false; const curl = { L: 0, R: 0 };   // where it looks, -1 to 1; the mouse on the screen; orange behind; how far each hand has folded

  /* ---------- later: the words and the sparks ---------- */
  const T = { near: 4.75, hello: 5.75, cut: 7.35, blue: 8.75, wake: 9.55, here: 10.05, word: 11.35, warm: 11.4, end: 12.7 };   // moments, in seconds
  // sparks where each wire parts, as it parts; each one is a small throw, so they also fly backwards
  const sparks = Array.from({ length: 30 }, () => { const a = rr(-2.9, -0.2), v = rr(40, 300); return { t: rr(0, 0.12), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rr(0.3, 0.75), w: rr(0.6, 1.9) }; });
  function drawSparks(t) {
    const w = W / U, h = H / U;
    g.globalCompositeOperation = "lighter";
    for (const c of R3.cuts()) {
      const x = (c.at[0] - 0.5) * w, y = (c.at[1] - 0.5) * h, b = Math.exp(-c.age * 6);
      if (b > 0.02) { const r = g.createRadialGradient(x, y, 0, x, y, 95); r.addColorStop(0, `rgba(255,240,190,${b})`); r.addColorStop(0.2, `rgba(255,190,80,${0.5 * b})`); r.addColorStop(1, "rgba(255,140,40,0)"); g.fillStyle = r; g.fillRect(x - 95, y - 95, 190, 190); }
      sparks.forEach((s, n) => {
        const k = c.age - s.t; if (k < 0 || k > s.life) return;
        const turn = n % 2 === c.i % 2 ? 1 : -1, at = (q) => [x + turn * s.vx * q, y + s.vy * q + 330 * q * q], a = at(k), z = at(Math.max(0, k - 0.035)), al = 1 - k / s.life;
        g.beginPath(); g.moveTo(...z); g.lineTo(...a); g.strokeStyle = `rgba(255,${Math.round(150 + 90 * al)},${Math.round(60 + 130 * al)},${al})`; g.lineWidth = s.w; g.stroke();
      });
    }
    g.globalCompositeOperation = "source-over";
  }

  /* ---------- the sounds, made here: a thud with a little crack for a punch, a snap for a wire ---------- */
  let ac = null, noise = null;
  function hear() {                                               // a browser lets a page make sound only after a tap, click or key
    const A = window.AudioContext || window.webkitAudioContext; if (!A || over) return;
    if (!ac) { ac = new A(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      if (window.ROBOT_SHOT) { const b = Uint8Array.from(atob(window.ROBOT_SHOT), (c) => c.charCodeAt(0)); window.ROBOT_SHOT = null; ac.decodeAudioData(b.buffer).then((a) => { shotSound = a; }).catch(() => {}); } }
    if (ac.state === "suspended") ac.resume();
  }
  ["pointerdown", "pointerup", "touchend", "keydown", "click"].forEach((n) => addEventListener(n, hear, { passive: true, capture: true }));
  function env(node, at, level, fade) { const v = ac.createGain(); v.gain.setValueAtTime(level, at); v.gain.exponentialRampToValueAtTime(0.001, at + fade); node.connect(v).connect(ac.destination); }
  function hiss(at, type, freq, level, fade) { const s = ac.createBufferSource(), q = ac.createBiquadFilter(); s.buffer = noise; q.type = type; q.frequency.value = freq; s.connect(q); env(q, at, level, fade); s.start(at, Math.random() * 0.5, fade + 0.02); }
  function tone(at, from, to, level, fade) { const o = ac.createOscillator(); o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + fade); env(o, at, level, fade); o.start(at); o.stop(at + fade + 0.02); }
  function thud(power, last) {
    if (!ac || ac.state !== "running") return; const n = ac.currentTime, long = last ? 0.55 : 0.2;
    tone(n, 150, 42, 0.8 * power, 0.22); hiss(n, "lowpass", 700, 0.6 * power, 0.12);
    hiss(n + 0.006, "highpass", 3200, 0.55 * power, 0.07);                                                    // the glass gives
    for (let i = 0; i < (last ? 22 : 10); i++) hiss(n + 0.01 + Math.pow(Math.random(), 1.7) * long, "highpass", rr(2500, 7000), rr(0.1, 0.45) * power, rr(0.008, 0.04));   // the crack runs
    for (let i = 0; i < (last ? 6 : 2); i++) { const f0 = rr(2800, 5600); tone(n + 0.02 + rr(0, long), f0, f0 * 0.93, 0.05 * power, rr(0.1, 0.3)); }
  }
  function tink() { if (!ac || ac.state !== "running") return; const n = ac.currentTime; hiss(n, "bandpass", 3800, 0.22, 0.018); tone(n, 2350, 2300, 0.2, 0.16); tone(n, 5200, 5100, 0.07, 0.09); tone(n, 320, 180, 0.12, 0.05); }
  // a tight wire parting: a sharp click, the snap, the loose ends ringing, and the current spitting
  function snapWire() {
    if (!ac || ac.state !== "running") return; const n = ac.currentTime, f0 = rr(380, 520);
    hiss(n, "highpass", 4500, 0.8, 0.018); hiss(n, "bandpass", rr(1500, 2400), 0.6, 0.06); tone(n, 180, 60, 0.35, 0.08);
    tone(n + 0.008, f0, f0 * 0.28, 0.22, 0.4); tone(n + 0.008, f0 * 2.76, f0 * 0.9, 0.08, 0.22);
    for (let i = 0; i < 10; i++) hiss(n + 0.03 + Math.pow(Math.random(), 1.5) * 0.4, "highpass", rr(5000, 9000), rr(0.06, 0.22), rr(0.006, 0.02));
  }
  let snapped = 0;
  // his weight on the floor: a deep blow, the metal ringing, and loose parts rattling
  function crash(power) {
    if (!ac || ac.state !== "running") return; const n = ac.currentTime;
    tone(n, 95, 28, 0.9 * power, 0.5); hiss(n, "lowpass", 380, 0.9 * power, 0.3); hiss(n, "bandpass", 1100, 0.4 * power, 0.1);
    for (const f0 of [212, 347, 586, 911]) tone(n + rr(0, 0.02), f0, f0 * 0.96, 0.09 * power, rr(0.25, 0.6));
    for (let i = 0; i < 9; i++) { const at = n + 0.06 + Math.pow(Math.random(), 1.4) * 0.6; hiss(at, "bandpass", rr(1800, 4200), rr(0.08, 0.25) * power, rr(0.01, 0.035)); if (i % 3 === 0) tone(at, rr(900, 1700), 700, 0.05 * power, 0.09); }
  }
  let landedAt = -9;
  // orange sparks where his fist hits the floor: they fly out, bounce, and go dark
  let embers = [], trail = [], trailAt = 0;
  function strike() {
    const [x, y, z] = R3.landing(); embers = [];
    for (let i = 0; i < 230; i++) { const a = rr(0, Math.PI * 2), v = 2 + 19 * Math.random() ** 2; embers.push({ x, y: y + 0.1, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v * 0.7, vy: rr(0.5, 9) * (i % 3 ? 0.55 : 1), life: rr(0.5, 1.9), w: rr(0.9, 2.4) }); }
  }
  function drawEmbers(dt) {
    const age = now - landedAt; if (age > 2 || R3.fallen() < 0) { embers = []; return; } const [fx, fy, fz] = R3.landing(); g.globalCompositeOperation = "lighter";
    { const p = R3.at(fx, fy + 0.1, fz), a = Math.exp(-age * 3), x = (p[0] - 0.5) * W / U, y = (p[1] - 0.5) * H / U, r = 95; g.save(); g.translate(x, y); g.scale(1, 0.3); const c = g.createRadialGradient(0, 0, 0, 0, 0, r); c.addColorStop(0, `rgba(255,170,80,${0.75 * a})`); c.addColorStop(1, "rgba(255,90,20,0)"); g.fillStyle = c; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); }
    for (const s of embers) {
      if (age > s.life) continue; const px = s.x, py = s.y, pz = s.z; s.vy -= 22 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.y < R3.floorY + 0.05) { s.y = R3.floorY + 0.05; s.vy *= -0.38; s.vx *= 0.6; s.vz *= 0.6; }
      const a = R3.at(px, py, pz), b = R3.at(s.x, s.y, s.z), k = 1 - age / s.life; g.strokeStyle = `rgba(255,${Math.round(110 + 120 * k)},${Math.round(40 + 90 * k)},${Math.min(1, k * 1.8)})`; g.lineWidth = s.w; g.lineCap = "round"; g.beginPath(); g.moveTo((a[0] - 0.5) * W / U, (a[1] - 0.5) * H / U); g.lineTo((b[0] - 0.5) * W / U + 0.6, (b[1] - 0.5) * H / U); g.stroke();
    }
    g.globalCompositeOperation = "source-over";
  }
  // thin smoke left behind by the flames as he turns over
  function drawTrail(dt) {
    if (R3.fallen() < 0) { trail = []; return; } trailAt += dt; if (trailAt > 0.03) { trailAt = 0; const s = R3.sky(); if (s.power > 0.03) { if (s.h < 3.4) for (const p of R3.feet()) for (const d of [-1, 1]) trail.push({ x: p.at[0], y: R3.floorY + 0.35, z: p.at[2] + 0.6, at: now, r: rr(9, 17) * s.power, d: d * rr(2, 5.5), up: rr(0.2, 1.1) }); }      // he hovers: the dust runs out over the floor
      else for (const e of R3.jets()) if (R3.turning() > 0.2) trail.push({ x: e.x, y: e.y, z: e.z, at: now, r: rr(6, 9), d: 0, up: 0, hot: 1 }, { x: e.x, y: e.y, z: e.z, at: now, r: rr(14, 26), d: rr(-0.7, 0.7) }); else trail.push({ x: e.x, y: e.y, z: e.z, at: now, r: rr(14, 26), d: rr(-0.7, 0.7) }); } trail = trail.filter((p) => now - p.at < 1.3);
    for (const q of trail) { const k = (now - q.at) / (q.hot ? 0.38 : 1.3); if (k > 1) continue; const p = R3.at(q.x + q.d * k, q.y + (q.up === undefined ? -1.2 : q.up) * k, q.z), x = (p[0] - 0.5) * W / U, y = (p[1] - 0.5) * H / U, r = q.r * (0.7 + 2 * k), c = g.createRadialGradient(x, y, 0, x, y, r); if (q.hot) { c.addColorStop(0, `rgba(255,225,130,${0.26 * (1 - k)})`); c.addColorStop(0.4, `rgba(255,165,45,${0.16 * (1 - k)})`); c.addColorStop(1, "rgba(255,120,20,0)"); } else { c.addColorStop(0, `rgba(165,185,205,${0.11 * (1 - k)})`); c.addColorStop(1, "rgba(165,185,205,0)"); } g.fillStyle = c; g.fillRect(x - r, y - r, r * 2, r * 2); }
  }
  // the motors as he gets up
  function servo() {
    if (!ac || ac.state !== "running") return; const n = ac.currentTime; tone(n, 95, 240, 0.07, 0.5); tone(n, 287, 725, 0.02, 0.5); hiss(n, "bandpass", 900, 0.05, 0.5);
  }
  // under the crash: a very deep blow, a long rumble, and the smoke rushing out
  function boom() {
    if (!ac || ac.state !== "running") return; const n = ac.currentTime;
    tone(n, 62, 24, 1, 1.3); tone(n, 120, 34, 0.6, 0.35); hiss(n, "lowpass", 160, 1, 0.95); hiss(n + 0.05, "bandpass", 520, 0.35, 0.95); for (let i = 1; i < 6; i++) hiss(n + 0.45 * i, "lowpass", 420 - 45 * i, 0.3 - 0.045 * i, 0.9);
  }
  // inside the smoke: the light in his chest powers up, then his eyes come on
  function glowUp() { if (!ac || ac.state !== "running") return; const n = ac.currentTime; tone(n, 55, 165, 0.3, 1.5); tone(n, 110, 660, 0.09, 1.3); tone(n + 0.1, 880, 1760, 0.02, 1.1); }
  function eyesOn() { if (!ac || ac.state !== "running") return; const n = ac.currentTime; for (const at of [0, 0.1, 0.2]) hiss(n + at, "highpass", 5200, 0.12, 0.03); tone(n + 0.3, 1320, 1300, 0.09, 0.5); tone(n + 0.3, 1980, 1960, 0.05, 0.4); tone(n + 0.3, 90, 60, 0.3, 0.3); }
  // each step as he walks out of the smoke: the motor of the leg, then the weight of the foot
  let trod = 0;
  function stomp(s) {
    if (!ac || ac.state !== "running") return; const n = ac.currentTime, w = 0.35 + 0.09 * s;
    tone(n, 105, 38, w, 0.24); hiss(n, "lowpass", 420, w * 0.9, 0.14); hiss(n + 0.01, "bandpass", rr(1500, 2300), w * 0.25, 0.05); tone(n + 0.01, rr(300, 360), 300, w * 0.09, 0.22);
    if (s < 5) { tone(n + 0.16, 120, 210, 0.04, 0.42); hiss(n + 0.16, "bandpass", 900, 0.03, 0.4); }
  }
  let fellFor = -1, doneFor = 0, goneFor = 0;
  const down = () => (R3.fallen ? R3.fallen() : -1);
  function wind() { if (ac && ac.state === "running") { hiss(ac.currentTime, "bandpass", 420, 0.22, R3.landsAt); hiss(ac.currentTime + 0.25, "bandpass", 900, 0.16, R3.landsAt - 0.25); const n = ac.currentTime + 0.3; hiss(n, "lowpass", 620, 0.5, 0.95); for (const [at, f0, l] of [[0.6, 520, 0.3], [1.2, 600, 0.32], [1.8, 720, 0.38], [2.4, 900, 0.46]]) hiss(n + at, "lowpass", f0, l, 0.95); hiss(n + 0.78, "lowpass", 1000, 0.6, 0.4); hiss(n + 0.78, "bandpass", 2100, 0.14, 0.25); hiss(n, "bandpass", 1900, 0.2, 1.7); tone(n, 70, 120, 0.3, 1.8); } }
  function lift() { R3.mend(); if (window.ROBOT_HUD) window.ROBOT_HUD.show(false); if (talker) { talker.rest(); talker.change("armour"); } if (window.ROBOT_CAMERA) window.ROBOT_CAMERA.again(); snapped = 0; fellFor = -1; doneFor = goneFor = 0; lit = false; boot.classList.remove("down", "gone"); hint.textContent = hintText; }
  const hint = boot.querySelector(".boot__hint"), hintText = hint.textContent;

  function word(text, t, on, off, at, size, left) {               // a big word lands, and goes
    const k = clamp((t - on) / 0.3), a = k * (off ? 1 - ramp(t, off, off + 0.35) : 1); if (!a) return;
    const w = W / U, h = H / U; g.save(); g.font = "800 100px Inter, system-ui, sans-serif"; g.textAlign = left ? "left" : "center"; g.textBaseline = "alphabetic";
    const z = Math.min(w * size / g.measureText(text).width, 1.75) * mix(1.3, 1, ease(k)); g.translate(left ? -w * 0.44 : 0, Math.min(at, h * 0.38)); g.scale(z, z); g.globalAlpha = a; g.shadowColor = "rgba(0,0,0,.8)"; g.shadowBlur = 24 * U;
    const c = g.createLinearGradient(0, -74, 0, 4); c.addColorStop(0, "#fff"); c.addColorStop(1, "#b9d4d4"); g.fillStyle = c; g.fillText(text, 0, 0); g.restore();
  }

  /* ---------- the glass ---------- */
  const HITS = [1.45, 2.4], NAME = 4.1, END = T.end, TOTAL = END + 1.2;   // moments, in seconds: the two punches (the second breaks the glass), the name, the glass gives way, all pieces gone
  const SPOT = [[0.265, 0.568], [0.303, 0.662], [0.282, 0.625]];  // where the fist lands on a 16:9 screen, 0 to 1
  const spot = (i) => [(SPOT[i][0] - 0.5) * 0.51 / R3.view.x * W / U, (SPOT[i][1] - 0.5) * 0.2867 / R3.view.y * H / U];
  // a punch cracks the glass like a mirror: jagged rays with branches and rings of splinters. Each punch adds to it.
  const landed = [];
  function splinter(big) {
    const rays = [], rings = [], n = 11;
    const walk = (x, y, a, len, steps) => { const line = [[x, y]]; for (let s = 0; s < steps; s++) { const d = a + rr(-0.32, 0.32), l = len / steps * rr(0.7, 1.3); x += Math.cos(d) * l; y += Math.sin(d) * l; line.push([x, y]); } return line; };
    for (let j = 0; j < n; j++) {
      const a = (j + rr(-0.3, 0.3)) / n * 6.283, len = rr(90, 270) * big * (Math.cos(a) > 0.5 ? 0.6 : 1), line = walk(0, 0, a, len, 6);
      rays.push({ line, w: rr(1.4, 2.6) });
      for (let b = 0; b < 2; b++) if (Math.random() < 0.6) { const k = 1 + Math.floor(rr(0, 4)); rays.push({ line: walk(line[k][0], line[k][1], a + (b ? 1 : -1) * rr(0.4, 0.9), len * rr(0.18, 0.4), 3), w: 0.9 }); }
    }
    const main = rays.filter((r) => r.w > 1);
    for (const k of [1, 2, 4]) main.forEach((r, j) => { const q = main[(j + 1) % main.length]; if (Math.random() < (k === 4 ? 0.35 : 0.75)) rings.push({ line: [r.line[k], [(r.line[k][0] + q.line[k][0]) / 2 * rr(0.86, 1), (r.line[k][1] + q.line[k][1]) / 2 * rr(0.86, 1)], q.line[k]], w: 0.9 }); });
    return rays.concat(rings);
  }
  function ripple(t) {
    const left = 1 - ramp(t, 4.3, 4.9); if (left <= 0 || down() >= 0) return;
    g.lineJoin = "round";
    landed.forEach((hit, i) => {
      if (!hit || (landed[1] && now - landed[1].at > 0.05)) return; const age = now - hit.at;
      if (!hit.xy) { const p = R3.fist(); hit.xy = [(p.x - 0.5) * W / U, (p.y - 0.5) * H / U]; hit.lines = splinter([0.8, 1.3][i]); }
      const [cx, cy] = hit.xy, grow = clamp(age / 0.14), k = age / 0.45;
      if (k < 1) { g.beginPath(); g.arc(cx, cy, (30 + 190 * ease(k)) * (i ? 1.4 : 1), 0, 6.283); g.strokeStyle = `rgba(200,255,250,${0.35 * (1 - k)})`; g.lineWidth = 2 + 8 * (1 - k); g.stroke(); }
      for (const [dx, colour, thick] of [[2, `rgba(0,8,10,${0.6 * left})`, 1.3], [0, `rgba(228,255,253,${(0.62 + 0.33 * Math.exp(-age * 3)) * left})`, 1]]) {
        g.strokeStyle = colour;
        for (const { line, w } of hit.lines) {
          const upto = grow * (line.length - 1); g.lineWidth = w * thick; g.beginPath(); g.moveTo(cx + line[0][0] + dx, cy + line[0][1] + dx);
          for (let s = 1; s < line.length && s - 1 < upto; s++) { const q = Math.min(1, upto - s + 1); g.lineTo(cx + line[s - 1][0] + (line[s][0] - line[s - 1][0]) * q + dx, cy + line[s - 1][1] + (line[s][1] - line[s - 1][1]) * q + dx); }
          g.stroke();
        }
      }
      const glow = g.createRadialGradient(cx, cy, 0, cx, cy, 34); glow.addColorStop(0, `rgba(235,255,253,${0.55 * left})`); glow.addColorStop(1, "rgba(235,255,253,0)"); g.fillStyle = glow; g.fillRect(cx - 34, cy - 34, 68, 68);
    });
  }
  // the second punch: the glass bursts toward you and rains down, and there is no glass after that
  let broke = -9, bits = null, pane = null;
  function burst() {
    pane = document.createElement("canvas"); pane.width = W; pane.height = H; const p2 = pane.getContext("2d"); p2.drawImage(cv3, 0, 0, W, H); p2.drawImage(cv, 0, 0);
    const [hx, hy] = (landed[1] && landed[1].xy) || [0, 0], ox = W / 2 + hx * U, oy = H / 2 + hy * U, far = Math.hypot(Math.max(ox, W - ox), Math.max(oy, H - oy)), R = [0, 0.05, 0.12, 0.23, 0.4, 0.64, 1.08], N = 14;
    const P = R.map((r, i) => Array.from({ length: N }, (_, j) => { const a = (j + (i % 2) * 0.5 + rr(-0.28, 0.28)) / N * 6.283, q = far * r * (i && i < 6 ? rr(0.84, 1.16) : 1); return [ox + Math.cos(a) * q, oy + Math.sin(a) * q]; })), S = H / 560;
    bits = [];
    const add = (p, late, small) => { const x = p.reduce((s, q) => s + q[0], 0) / p.length, y = p.reduce((s, q) => s + q[1], 0) / p.length, a = Math.atan2(y - oy, x - ox) + rr(-0.25, 0.25), v = rr(60, 330) * S * (small ? 1.9 : 1); bits.push({ p: p.map(([u, w]) => [u - x, w - y]), x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - rr(30, 130) * S, near: rr(0.2, small ? 2.4 : 0.9), spin: rr(-3, 3), tip: rr(2, 7) * (Math.random() < 0.5 ? -1 : 1), way: rr(0, 6.28), late, small }); };
    for (let i = 0; i < 6; i++) for (let j = 0; j < N; j++) { const j2 = (j + 1) % N, a = P[i][j], b = P[i][j2], c = P[i + 1][j2], d = P[i + 1][j]; if (!i) add([P[0][0], d, c], 0); else if (i > 1 && rnd() < 0.5) { add([a, b, d], i * 0.022); add([b, c, d], i * 0.022 + 0.01); } else add([a, b, c, d], i * 0.022); }
    for (let n = 0; n < 90; n++) { const a = rr(0, 6.283), q = far * 0.3 * Math.sqrt(rnd()), r = rr(2, 8) * S, x = ox + Math.cos(a) * q, y = oy + Math.sin(a) * q; add([0, 2.2, 4.1].map((e) => [x + Math.cos(a + e) * r, y + Math.sin(a + e) * r * rr(0.4, 1)]), 0, true); }
  }
  function drawBits() {
    const age = now - broke; if (age < 0 || age > 1.5) { bits = pane = null; return; } if (!bits) burst();
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (const b of bits) {
      const k = Math.max(0, age - b.late), x = b.x + b.vx * k, y = b.y + b.vy * k + 1.5 * H * k * k, z = 1 + b.near * k, al = 1 - clamp((k - 0.65) / 0.5); if (!al || y - 200 * z > H) continue;
      const flat = Math.cos(b.tip * k), shine = Math.pow(Math.abs(Math.sin(b.tip * k + b.way)), 6);
      g.save(); g.translate(x, y); g.rotate(b.way); g.scale(1, Math.abs(flat) < 0.06 ? 0.06 : flat); g.rotate(b.spin * k - b.way); g.scale(z, z);
      g.beginPath(); b.p.forEach(([u, v], i) => (i ? g.lineTo(u, v) : g.moveTo(u, v))); g.closePath();
      if (!b.small) { g.save(); g.clip(); g.globalAlpha = al * mix(0.9, 0.34, clamp(k * 3)); g.drawImage(pane, -b.x, -b.y); g.restore(); }      // what was seen through it
      g.globalAlpha = al; g.fillStyle = `rgba(205,255,250,${b.small ? 0.35 + 0.6 * shine : 0.05 + 0.4 * shine})`; g.fill();
      g.strokeStyle = `rgba(232,255,253,${b.small ? 0.5 + 0.5 * shine : 0.2 + 0.4 * Math.exp(-k * 5) + 0.4 * shine})`; g.lineWidth = (b.small ? 0.6 : 1.3) * U / z; g.stroke(); g.restore();
    }
    g.globalAlpha = 1;
  }
  // a whole pane going, then the pieces ringing on the ground
  function smash() {
    if (!ac || ac.state !== "running") return; const n = ac.currentTime;
    hiss(n, "highpass", 1800, 0.9, 0.32); hiss(n + 0.02, "bandpass", 5200, 0.6, 0.55); tone(n, 110, 34, 0.7, 0.35);
    for (let i = 0; i < 46; i++) { const at = n + 0.03 + Math.pow(Math.random(), 1.4) * 1.5, f0 = rr(2300, 7800); tone(at, f0, f0 * 0.97, rr(0.015, 0.07), rr(0.05, 0.26)); if (i % 2) hiss(at, "highpass", rr(4000, 9000), rr(0.05, 0.3), rr(0.008, 0.04)); }
  }

  /* ---------- the shot from his palm ---------- */
  const shotAt = { left: -1, right: -1 };
  function drawShot(side) {
    const q = R3.shooting && R3.shooting(side); if (!q) { shotAt[side] = -1; return; }
    if (shotAt[side] < 0 || q.s < shotAt[side]) load(q.fire - q.s); shotAt[side] = q.s;
    const h = H / U, w = W / U, spot2 = (k) => { const p = q.at(k); return [(p.x - 0.5) * w, (p.y - 0.5) * h, p.unit * h]; }, [x, y, one] = spot2(0), f = q.s - q.fire;
    const glow = (x, y, r, a, warm = 1) => { if (a < 0.01 || r < 0.5) return; const c = g.createRadialGradient(x, y, 0, x, y, r); c.addColorStop(0, `rgba(255,255,255,${a})`); c.addColorStop(0.18, `rgba(255,250,244,${a * 0.92})`); c.addColorStop(0.4, `rgba(255,214,188,${a * 0.42 * warm})`); c.addColorStop(0.7, `rgba(190,205,255,${a * 0.12})`); c.addColorStop(1, "rgba(160,200,255,0)"); g.fillStyle = c; g.fillRect(x - r, y - r, r * 2, r * 2); };
    g.globalCompositeOperation = "lighter";
    if (f < 0) {                                                  // light gathers in the closing hand
      const k = ease(clamp(q.s / q.fire)); glow(x, y, one * mix(0.5, 1.9, k) * (1 + 0.06 * Math.sin(now * 60)), 0.25 + 0.75 * k);
      for (let i = 0; i < 16; i++) { const p = (i * 0.37 + q.s * 2.4) % 1, a = i * 2.4, r0 = one * 2.6 * (1 - p), r1 = r0 + one * 0.4 * (1 - p); g.beginPath(); g.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); g.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); g.strokeStyle = `rgba(255,236,220,${0.7 * p * k})`; g.lineWidth = one * 0.035; g.stroke(); }
    } else {
      const fade = Math.exp(-f * 5.5); glow(x, y, one * (1.6 + 3.6 * fade), Math.min(1, fade * 1.5));
      const ring = clamp(f / 0.45); if (ring < 1) { g.beginPath(); g.arc(x, y, one * (0.4 + 4.6 * ease(ring)), 0, 6.283); g.strokeStyle = `rgba(225,240,255,${0.35 * (1 - ring) ** 2})`; g.lineWidth = one * 0.55 * (1 - ring); g.stroke(); }
      const FLY = 0.42, head = f / FLY, go = (v) => clamp(v);      // the bolt itself: into the middle of the screen, growing as it comes near
      if (head < 1.5) for (let i = 0; i < 26; i++) { const v = head - i * 0.018; if (v <= 0 || v >= 1) continue; const [bx, by, u] = spot2(go(v)); glow(bx, by, u * mix(0.55, 0.2, i / 26), (1 - i / 26) * 0.9); }
      const flash = Math.exp(-Math.pow((f - FLY) / 0.09, 2)) * 0.2 + 0.14 * Math.exp(-f * 16); if (f > FLY) { const gone = f - FLY, [mx2, my2] = spot2(1); glow(mx2, my2, h * (0.34 + gone * 1.6), Math.exp(-gone * 8)); }      // it bursts there
      if (flash > 0.01) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = `rgba(255,240,228,${flash})`; g.fillRect(0, 0, W, H); g.setTransform(U, 0, 0, U, W / 2, H / 2); }
    }
    g.globalCompositeOperation = "source-over";
    if (f > 0.1) for (let i = 0; i < 7; i++) { const k = f - 0.1 - i * 0.07; if (k < 0) continue; const r = one * (0.25 + k * 0.8), px = x + Math.sin(i * 2.1 + k * 2) * one * 0.25, py = y - k * one * 1.3, a = 0.13 * (1 - clamp(k / 1.5)), c = g.createRadialGradient(px, py, 0, px, py, r); c.addColorStop(0, `rgba(190,205,225,${a})`); c.addColorStop(1, "rgba(190,205,225,0)"); g.fillStyle = c; g.fillRect(px - r, py - r, r * 2, r * 2); }      // a little smoke
  }
  // the light that streams from both palms while your two hands are up: two beams that meet in the middle of the screen
  let dot = null, streamed = false;
  function drawStream() {
    const q = R3.streaming && R3.streaming(); if (!!(q && q.on) !== streamed) { streamed = !!(q && q.on); hum(streamed); } if (!q) return;
    if (!dot) { dot = document.createElement("canvas"); dot.width = dot.height = 128; const d = dot.getContext("2d"), c = d.createRadialGradient(64, 64, 0, 64, 64, 64); c.addColorStop(0, "rgba(255,255,255,1)"); c.addColorStop(0.16, "rgba(240,250,255,.9)"); c.addColorStop(0.36, "rgba(150,215,255,.42)"); c.addColorStop(0.68, "rgba(80,150,255,.11)"); c.addColorStop(1, "rgba(60,120,255,0)"); d.fillStyle = c; d.fillRect(0, 0, 128, 128); }
    const h = H / U, w = W / U, spot2 = (f, k) => { const p = f(k); return [(p.x - 0.5) * w, (p.y - 0.5) * h, p.unit * h]; }, glow = (x, y, r, a) => { if (a < 0.01) return; g.globalAlpha = Math.min(1, a); g.drawImage(dot, x - r, y - r, r * 2, r * 2); };
    g.globalCompositeOperation = "lighter"; const live = 0.93 + 0.07 * Math.sin(now * 37) * Math.sin(now * 23), wide = Math.min(h * 0.055, spot2(q.at[0], 0)[2] * 0.62), even = (v) => 1 - Math.sqrt(1 - v);      // wide: how thick a beam ends, by the size of his hands, so that it never hides him
    for (const f of q.at) {
      const [x, y, near] = spot2(f, 0), one = Math.min(near, h * 0.1); glow(x, y, one * (0.8 + 1.5 * q.load + 1.1 * q.k) * live, 0.3 + 0.6 * q.load);
      if (q.k < 1 && q.on) for (let i = 0; i < 14; i++) { const p = (i * 0.37 + q.s * 2.6) % 1, a = i * 2.4, r0 = one * 2.6 * (1 - p); glow(x + Math.cos(a) * r0, y + Math.sin(a) * r0, one * 0.16, p * q.load); }      // light runs into the palm first
      if (q.k <= 0) continue;
      const head = clamp((q.s - 0.45) / 0.16), size = (v) => wide * mix(0.42, 1, v) * (0.88 + 0.12 * Math.sin(v * 24 - now * 34));      // light runs along the beam
      const N = 26; for (let i = 0; i <= N; i++) { const v = i / N; if (v > head) break; const [bx, by] = spot2(f, even(v)); glow(bx, by, size(v) * 2.4 * q.k, 0.2 * q.k * live); }
      const [ex, ey] = spot2(f, even(head)), len = Math.hypot(ex - x, ey - y) || 1, nx = -(ey - y) / len, ny = (ex - x) / len;      // and the white heart of it
      for (const [s, a] of [[0.8, 0.28], [0.52, 0.45], [0.26, 0.95]]) { g.globalAlpha = a * q.k * live; g.fillStyle = s > 0.6 ? "rgb(70,150,255)" : s > 0.3 ? "rgb(205,235,255)" : "#fff"; g.beginPath(); for (let i = 0; i <= 12; i++) { const v = i / 12 * head, [bx, by] = spot2(f, even(v)), r = size(v) * s; g.lineTo(bx + nx * r, by + ny * r); } for (let i = 12; i >= 0; i--) { const v = i / 12 * head, [bx, by] = spot2(f, even(v)), r = size(v) * s; g.lineTo(bx - nx * r, by - ny * r); } g.fill(); }
    }
    const ends = q.at.map((f) => spot2(f, 1)), apart = clamp(Math.hypot(ends[0][0] - ends[1][0], ends[0][1] - ends[1][1]) / (wide * 4));
    if (q.k > 0 && q.s > 0.6) for (const [mx2, my2] of ends) {      // where they meet, or where each one ends
      const r = wide * mix(2.7, 2.3, apart) * live, part = mix(0.55, 1, apart); glow(mx2, my2, r * 2.2, 0.3 * q.k * part); glow(mx2, my2, r, 0.9 * q.k * part); g.lineCap = "round"; g.strokeStyle = "rgb(190,230,255)";
      for (let i = 0; i < 18; i++) { const p = (i * 0.618 + now * 2.1) % 1, a = i * 2.4 + Math.floor(i * 0.618 + now * 2.1) * 1.7, r0 = r * (0.4 + 2.1 * p), r1 = r0 + r * 0.45 * (1 - p); g.globalAlpha = 0.65 * (1 - p) * q.k; g.lineWidth = wide * 0.07; g.beginPath(); g.moveTo(mx2 + Math.cos(a) * r0, my2 + Math.sin(a) * r0); g.lineTo(mx2 + Math.cos(a) * r1, my2 + Math.sin(a) * r1); g.stroke(); }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  }
  // his light on the chat box sets it on fire (robot-burn.js)
  let burner = null, roarAt = 0; const plays = () => ac && ac.state === "running";
  function burning() {
    if (!alone || !window.ROBOT_BURN) return; burner = burner || window.ROBOT_BURN(boot, {
      crack() { if (plays()) hiss(ac.currentTime, "bandpass", rr(2200, 6000), rr(0.05, 0.16), rr(0.008, 0.025)); },
      catch() { if (!plays()) return; const n = ac.currentTime; hiss(n, "lowpass", 700, 0.5, 0.7); hiss(n, "bandpass", 1500, 0.2, 0.35); tone(n, 110, 50, 0.3, 0.4); },
      burn(dt) { if (!plays()) return; const n = ac.currentTime; if ((roarAt -= dt) < 0) { roarAt = 0.16; hiss(n, "lowpass", rr(380, 620), 0.17, 0.5); } if (Math.random() < dt * 26) hiss(n, "bandpass", rr(1500, 6500), rr(0.06, 0.26), rr(0.006, 0.03)); },
      end() { if (plays()) hiss(ac.currentTime, "bandpass", 3400, 0.12, 0.9); }, back() { if (plays()) { const n = ac.currentTime; tone(n, 330, 990, 0.06, 0.8); tone(n + 0.75, 1760, 1740, 0.08, 0.3); } },
    });
    const q = R3.streaming && R3.streaming(), points = [];
    if (q && q.k > 0.5 && q.s > 0.6) for (const v of [1, 0.9, 0.8, 0.7, 0.6]) for (const f of q.at) { const p = f(1 - Math.sqrt(1 - v)); points.push({ x: p.x * innerWidth, y: p.y * innerHeight }); }      // the end of each beam first, then the part before it
    burner.step(dt, now, points);
  }
  // its sound: it gathers, bursts out as his shot does, then roars steadily until your hands go
  let roar = null;
  function hum(on) {
    if (roar && !on) { const { v, nodes } = roar, n = ac.currentTime; roar = null; v.gain.cancelScheduledValues(n); v.gain.setTargetAtTime(0, n, 0.07); for (const s of nodes) s.stop(n + 0.5); if (ac.state === "running") tone(n, 420, 70, 0.12, 0.4); return; }
    if (!on || roar || !ac || ac.state !== "running") return; load(0.45);
    const n = ac.currentTime, v = ac.createGain(), nodes = []; v.gain.setValueAtTime(0.0001, n); v.gain.linearRampToValueAtTime(0.05, n + 0.4); v.gain.linearRampToValueAtTime(0.32, n + 0.55); v.connect(ac.destination);
    const add = (s, q, level) => { const l = ac.createGain(); l.gain.value = level; s.connect(q).connect(l).connect(v); s.start(n); nodes.push(s); }, filter = (type, freq, sharp = 0.8) => { const q = ac.createBiquadFilter(); q.type = type; q.frequency.value = freq; q.Q.value = sharp; return q; }, air = () => { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; return s; };
    add(air(), filter("bandpass", 1500), 0.5); add(air(), filter("lowpass", 260), 0.9);
    for (const [f0, level] of [[82, 0.42], [83.4, 0.42], [329, 0.1], [662, 0.05]]) { const o = ac.createOscillator(); o.type = f0 < 100 ? "sawtooth" : "sine"; o.frequency.value = f0; add(o, filter("lowpass", f0 < 100 ? 620 : 3000), level); }
    roar = { v, nodes };
  }
  // his shot sounds as in the recording in robot-sound.js, its bang falling on the moment the light leaves his palm
  const BANG = 0.17; let shotSound = null, lastLoad = -9;
  function load(left) {
    if (!ac || ac.state !== "running") return; const n = ac.currentTime; for (let i = 0; i < 4; i++) hiss(n + i * 0.06, "bandpass", 2600, 0.1, 0.02);      // the fingers closing
    if (!shotSound) return; const s = ac.createBufferSource(), v = ac.createGain(); s.buffer = shotSound; v.gain.value = n - lastLoad < 0.4 ? 0.5 : 1; lastLoad = n; s.connect(v).connect(ac.destination); s.start(n + Math.max(0, left - BANG));
  }

  // the pieces the glass falls into: rings and spokes round the last hit
  let shards = null, snap = null;
  function shatter() {
    scene(END, true); snap = document.createElement("canvas"); snap.width = W; snap.height = H; const s2 = snap.getContext("2d"); s2.drawImage(cv3, 0, 0, W, H); s2.drawImage(cv, 0, 0);
    const [sx, sy] = spot(2), ox = W / 2 + sx * U, oy = H / 2 + sy * U, far = Math.hypot(W, H), R = [0, 0.05, 0.13, 0.26, 0.46, 1.05], N = 13;
    const P = R.map((r, i) => Array.from({ length: N }, (_, j) => { const a = (j + (i % 2) * 0.5 + rr(-0.25, 0.25)) / N * 6.283, q = far * r * (i && i < 5 ? rr(0.85, 1.15) : 1); return [ox + Math.cos(a) * q, oy + Math.sin(a) * q]; }));
    shards = [];
    for (let i = 0; i < 5; i++) for (let j = 0; j < N; j++) {
      const p = i ? [P[i][j], P[i][(j + 1) % N], P[i + 1][(j + 1) % N], P[i + 1][j]] : [P[0][0], P[1][j], P[1][(j + 1) % N]];
      const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cy = p.reduce((s, q) => s + q[1], 0) / p.length, a = Math.atan2(cy - oy, cx - ox), v = rr(0.12, 0.5) * H;
      shards.push({ p, cx, cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.1 * H, spin: rr(-1.8, 1.8), wait: i * 0.045 + rr(0, 0.05), flip: rr(2, 5) });
    }
  }
  function drawShards(t) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    for (const s of shards) {
      const k = Math.max(0, t - s.wait), al = 1 - clamp((k - 0.45) / 0.5); if (!al) continue;
      g.save(); g.globalAlpha = al; g.translate(s.cx + s.vx * k, s.cy + s.vy * k + 1.5 * H * k * k); g.rotate(s.spin * k); g.scale(1, Math.cos(Math.min(1.4, s.flip * k * 0.5))); g.translate(-s.cx, -s.cy);
      g.beginPath(); s.p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
      g.save(); g.clip(); g.drawImage(snap, 0, 0); g.restore();
      g.strokeStyle = "rgba(214,255,251,.75)"; g.lineWidth = U * 1.1; g.stroke(); g.restore();
    }
  }

  const off = (h) => { const ax = h.x * innerWidth, ay = h.y * innerHeight, bx = h.tip.x * innerWidth - ax, by = h.tip.y * innerHeight - ay, k = clamp(((cx - ax) * bx + (cy - ay) * by) / (bx * bx + by * by || 1)); return Math.hypot(cx - ax - bx * k, cy - ay - by * k); };
  let blow = null, due = [], lit = false, tapped = 0;                                        // the punch being thrown, and the ones waiting
  let now = 0, shown = 0, hitAt = -9, hard = 1, mx = 0, my = 0, px = 0, py = 0, dt = 0.016, real = 0, toX = 0, toY = 0;
  function scene(t, plain) {
    if (goneFor > 3) return;                                        // black: nothing to draw, all the power is for Lusy
    const since = plain ? 9 : now - hitAt, jolt = Math.exp(-since * 9) * hard;
    R3.draw({ t, T, now, dt, real, w: W, h: H, lookX, lookY, toX, toY, px, py, since, hard, warm: ease(warmth), punch: blow && { s: blow.s, i: blow.i ? 2 : 0 }, mouse: near && !plain ? { x: cx / innerWidth, y: cy / innerHeight } : null, handX: 0.5, handY: 0.22, swayX: sx, swayY: sy, tap: tapping, foldL: ease(curl.L) * 0.62, foldR: ease(curl.R) * 0.62, voice: talker ? talker.level() : 0, show: plain ? 1 : ease(clamp(shown / 0.9)) });
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, W, H);
    g.setTransform(U, 0, 0, U, W / 2, H / 2); drawSparks(t);
    g.setTransform(U, 0, 0, U, W / 2, H / 2); ripple(t); if (!plain) drawBits();
    g.setTransform(U, 0, 0, U, W / 2, H / 2); if (!plain) { drawTrail(dt); drawEmbers(dt); drawSpits(); g.setTransform(U, 0, 0, U, W / 2, H / 2); for (const side of ["left", "right"]) { g.setTransform(U, 0, 0, U, W / 2, H / 2); drawShot(side); } g.setTransform(U, 0, 0, U, W / 2, H / 2); drawStream(); }
    g.setTransform(U, 0, 0, U, W / 2, H / 2);
    if (!alone && down() < 0) { word(TITLE, t, NAME, 4.85, 168, 0.82); word("HELLO", t, T.hello, 6.9, 215, 0.36, true); word("I AM HERE", t, T.here, T.word - 0.4, 215, 0.46, true); word("COME IN", t, T.word, 0, 215, 0.42, true); }      // the big words; on his own page there are none
    if (since >= 0 && since < 0.09) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = `rgba(190,255,250,${0.16 * hard * (1 - since / 0.09)})`; g.fillRect(0, 0, W, H); }
  }

  /* ---------- the scroll ---------- */
  let t = 0, want = 0, last = 0, topSince = 0, quick = false, moved = 0, lastWheel = -9999, away = 1;
  const fit = () => { size(); shards = snap = bits = pane = null; if (now - broke < 2) broke = -9; };
  fit(); addEventListener("resize", () => { fit(); if (!over) wake(); });
  if (document.fonts && document.fonts.load) document.fonts.load("800 40px Inter").then(() => { shards = null; }, () => {});
  const alone = !!window.ROBOT_ONLY; if (alone) skipBtn.style.display = "none";
  const go = (d) => { if (down() >= 0) { if (alone) R3.zoom(d * 0.45); else if (d > 0 && down() > R3.upAt) skip(); return; }      // after the fall the scroll zooms
    quick = false; moved = now; if (d) away = d > 0 ? 1 : -1; want = clamp(want + d, 0, alone ? END - 0.05 : TOTAL); };
  const skip = () => { if (alone) return; if (down() >= 0) lift(); t = Math.max(t, END); want = TOTAL; quick = true; };

  addEventListener("wheel", (e) => {
    if (onBar(e)) return;                                            // the chat scrolls by itself
    const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1);
    const fresh = performance.now() - lastWheel > 350; lastWheel = performance.now();
    if (!over) { e.preventDefault(); e.stopPropagation(); return e.ctrlKey ? (down() >= 0 ? R3.zoom(clamp(d, -60, 60) * 0.008) : undefined) : go(clamp(d, -240, 240) * 0.0038); }
    // on the open site, a new scroll up that starts at the top puts the glass back together
    if (d < 0 && !e.ctrlKey && fresh && topSince && performance.now() - topSince > 350 && !document.querySelector(".hero.clone, .side.open")) { e.preventDefault(); back(); go(clamp(d, -240, 0) * 0.0038); }
  }, { passive: false, capture: true });
  const atTop = () => { topSince = scrollY < 1 ? topSince || performance.now() : 0; };
  addEventListener("scroll", atTop, { passive: true });
  function back() { lift(); over = false; t = want = TOTAL - 0.01; boot.classList.remove("done"); document.body.classList.add("locked"); wake(); }

  // a finger drags the scene like a page, and it glides on a little after you let go
  let ty = null, tv = 0, tt = 0, apart = 0;                         // apart: how far two fingers are from each other
  const span = (e) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  boot.addEventListener("touchstart", (e) => { if (e.touches.length > 1) { apart = span(e); ty = null; return; } ty = e.touches[0].clientY; tv = 0; tt = performance.now(); }, { passive: true });
  boot.addEventListener("touchmove", (e) => {
    if (e.cancelable) e.preventDefault(); if (e.touches.length > 1) { const s = span(e); if (down() >= 0 && apart > 0 && s > 0) R3.zoom(Math.log(apart / s)); apart = s; return; } if (ty === null) return;
    const y = e.touches[0].clientY, n = performance.now(), d = ty - y; tv = tv * 0.6 + (d / Math.max(8, n - tt)) * 0.4; ty = y; tt = n; go(d * 0.0062);
  }, { passive: false });
  boot.addEventListener("touchend", () => { if (ty !== null && performance.now() - tt < 80) go(clamp(tv, -3, 3) * 0.5); ty = null; });
  let held = null, dragged = 0;                                     // where the pressed mouse or finger was last
  addEventListener("pointerdown", (e) => { cx = e.clientX; cy = e.clientY; near = true; held = [cx, cy]; dragged = 0; if (!over && e.pointerType === "mouse" && e.target !== skipBtn && !onBar(e)) e.preventDefault(); }, { passive: false });
  function cut(x, y) {
    if (!held || down() >= 0) return; dragged += Math.hypot(x - held[0], y - held[1]);
    if (!over && ready && Math.abs(x - held[0]) > Math.abs(y - held[1])) R3.slash(held[0] / innerWidth, held[1] / innerHeight, x / innerWidth, y / innerHeight);
    held = [x, y];
  }
  addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; if (e.buttons & 1) cut(e.clientX, e.clientY); else held = null; }, { passive: true });
  addEventListener("touchmove", (e) => cut(e.touches[0].clientX, e.touches[0].clientY), { passive: true, capture: true });
  addEventListener("pointerup", () => { held = null; });
  addEventListener("pointermove", (e) => { cx = e.clientX; cy = e.clientY; near = true; if (e.pointerType !== "touch") { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; } }, { passive: true });

  document.documentElement.addEventListener("pointerleave", () => { near = false; });
  addEventListener("pointerup", (e) => { if (e.pointerType === "touch") near = false; }); addEventListener("pointercancel", () => { near = false; });

  const KEYS = { ArrowDown: 0.4, PageDown: 1.2, " ": 1.2, ArrowUp: -0.4, PageUp: -1.2, Home: -TOTAL };
  addEventListener("keydown", (e) => {
    if (over || e.ctrlKey || e.metaKey || e.altKey || e.key === "Tab" || onBar(e)) return;
    if (e.target === skipBtn && (e.key === "Enter" || e.key === " ")) return;
    if (e.key in KEYS) go(KEYS[e.key]); else if (e.key === "Escape" || e.key === "End" || e.key === "Enter") skip(); else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  skipBtn.addEventListener("click", skip);
  const onHeart = (h) => Math.hypot(cx - h.x * innerWidth, cy - h.y * innerHeight) < Math.max(30, h.r * innerHeight * 1.25);
  // the mask closing in one move, and locking
  function maskOn() { if (!ac || ac.state !== "running") return; const n = ac.currentTime; tink(); hiss(n, "bandpass", 1700, 0.16, 1); tone(n, 200, 760, 0.07, 1); hiss(n + 0.95, "bandpass", 2400, 0.5, 0.05); tone(n + 0.95, 260, 90, 0.5, 0.14); tone(n + 0.96, 1850, 1700, 0.09, 0.25); tone(n + 1.02, 500, 1500, 0.06, 0.3); }
  function maskOff() { if (!ac || ac.state !== "running") return; const n = ac.currentTime; tink(); hiss(n, "bandpass", 2400, 0.4, 0.05); tone(n, 720, 220, 0.06, 1.1); hiss(n + 0.05, "bandpass", 1500, 0.12, 1); }
  const onHand = (h, i = 1) => {                                  // his hands, once he stands: 1 is the one on the right. A hand that hangs below the picture is clicked on its arm
    const p = R3.palms()[i]; if (p.y < 0.96) return off(p) < Math.max(30, h.r * innerHeight * 2);
    const r = h.r * innerHeight, dx = (cx - h.x * innerWidth) * (i ? 1 : -1); return dx > r * 3.4 && dx < r * 8 && cy > h.y * innerHeight - r * 3.2;
  };
  const onFace = (h) => { const far = (o) => Math.hypot(cx - o.x * innerWidth, cy - o.y * innerHeight), d = far(h); return d < Math.max(26, h.r * innerHeight) && d < far(R3.heart()) && !R3.palms().some((o) => off(o) < d); };      // his face, his chest and a raised hand can be close together: the nearest one counts
  function paint() { const to = R3.paint(); if (to && ac && ac.state === "running") { const n = ac.currentTime; tink(); hiss(n, "bandpass", 900, 0.1, 1.7); tone(n, to === "red" ? 140 : 420, to === "red" ? 620 : 120, 0.08, 1.7); } return to; }      // his colours
  // a dying jet spits sparks and a puff of dark smoke
  let spits = [];
  function spit(s) { const p = R3.palms(), feet = R3.feet(); for (const [i, a] of [p[1], p[0], feet[0], feet[1]].entries()) { if (!s.dead[i] || !a) continue; const low = R3.at(0, R3.floorY, 3)[1]; for (let k = 0; k < 14; k++) spits.push({ x: a.x, y: a.y, vx: rr(-0.13, 0.13), vy: rr(-0.1, 0.22), at: now, life: rr(0.25, 0.7), w: rr(0.8, 2.2), smoke: k < 3, low }); } }
  function drawSpits() {
    if (!spits.length) return; spits = spits.filter((s) => now - s.at < s.life * (s.smoke ? 1.6 : 1));
    for (const s of spits) { const a = now - s.at, k = a / s.life, x = (v) => (s.x + s.vx * v - 0.5) * W / U, y = (v) => (Math.min(s.y + s.vy * v + 0.35 * v * v, s.low) - 0.5) * H / U;
      if (s.smoke) { const q = k / 1.6, r = 10 + 34 * q, X = x(a * 0.5), Y = y(0) - 40 * q, c = g.createRadialGradient(X, Y, 0, X, Y, r); c.addColorStop(0, `rgba(96,104,116,${0.3 * (1 - q)})`); c.addColorStop(1, "rgba(96,104,116,0)"); g.fillStyle = c; g.fillRect(X - r, Y - r, r * 2, r * 2); continue; }
      g.strokeStyle = `rgba(255,${Math.round(150 + 90 * (1 - k))},${Math.round(70 + 130 * (1 - k))},${1 - k})`; g.lineWidth = s.w; g.lineCap = "round"; g.beginPath(); g.moveTo(x(a), y(a)); g.lineTo(x(Math.max(0, a - 0.035)), y(Math.max(0, a - 0.035))); g.stroke(); }
  }
  const onFeet = () => { const a = R3.feet(), h = R3.heart(); return !!h && a.some((p) => Math.hypot(cx - p.x * innerWidth, cy - p.y * innerHeight) < Math.max(30, h.r * innerHeight * 2.2)); };
  // the jets as long as he is up, and his feet on the floor again
  // what he feels on his first flight, said in his own speaking voice: joy, a fright, alarm as he slips, relief
  let mood = { t: -1, said: 0, frights: 0, cuts: 0 };
  function moodStep() {
    const s = R3.sky(), m = mood, say = (t) => { if (talker) talker.react(t); };
    if (s.t >= 0 && m.t < 0) { m.said = 0; m.frights = 0; m.cuts = s.cuts; }
    if (s.t >= 0) {
      if (!m.said && s.away < 0 && s.t > 2.6 && s.down < 0) { m.said = 1; say("Wow! I'm flying!"); }
      if (s.cuts !== m.cuts) { m.cuts = s.cuts; if (s.h < 1.6) say("Oh no!"); else if (m.frights++ === 0) say("Whoa! What's happening?"); }
    }
    if (s.t < 0 && m.t >= 0) say("Phew. That was close.");
    m.t = s.t;
  }
  let burn = null, touched = 0, scuffs = 0, cuts = 0, pops = 0;
  function burnStep() {
    moodStep();
    const s = R3.sky(), on = ac && ac.state === "running"; if (s.falls !== touched) { touched = s.falls; if (on) { const n = ac.currentTime; tone(n, 120, 42, 0.6, 0.25); hiss(n, "lowpass", 420, 0.5, 0.16); hiss(n + 0.02, "bandpass", 1500, 0.12, 0.3); } }
    if ((s.scuffs || 0) !== scuffs) { scuffs = s.scuffs || 0; if (on) { const n = ac.currentTime; hiss(n, "bandpass", 1900, 0.2, 0.42); hiss(n + 0.05, "bandpass", 3100, 0.1, 0.3); tone(n + 0.45, 150, 70, 0.25, 0.14); } }      // his feet scrape over the floor
    if (s.cuts !== cuts) { cuts = s.cuts; spit(s); if (on) { const n = ac.currentTime; tone(n, 300, 60, 0.22, 0.13); hiss(n, "bandpass", 700, 0.35, 0.07); tone(n + 0.03, 900, 180, 0.05, 0.35); } }      // one side dies
    if (s.pops !== pops) { pops = s.pops; if (on) { const n = ac.currentTime; tone(n, 90, 170, 0.35, 0.12); hiss(n, "lowpass", 900, 0.55, 0.14); hiss(n + 0.09, "bandpass", 1700, 0.18, 0.08); } }      // and catches again
    if (!on) return; if (s.power > 0.03 && !burn) { const src = ac.createBufferSource(), low = ac.createBiquadFilter(), high = ac.createBiquadFilter(), a = ac.createGain(), b = ac.createGain(); src.buffer = noise; src.loop = true; low.type = "lowpass"; low.frequency.value = 520; high.type = "bandpass"; high.frequency.value = 2300; a.gain.value = b.gain.value = 0; src.connect(low); low.connect(a); src.connect(high); high.connect(b); a.connect(ac.destination); b.connect(ac.destination); src.start(); burn = { src, a, b, low }; }
    if (burn) { const n = ac.currentTime, w = s.power / (1 + 0.03 * Math.max(0, s.h - 9)) * (s.t >= 0 ? s.j.reduce((a, b) => a + b) / 4 : 1); burn.a.gain.setTargetAtTime(0.55 * w, n, 0.02); burn.b.gain.setTargetAtTime(0.1 * w * w, n, 0.02); burn.low.frequency.setTargetAtTime(380 + 420 * w, n, 0.03); if (s.power < 0.01) { burn.src.stop(n + 0.2); burn = null; } }
  }
  function mask() { const to = R3.change(); if (to === "mask") maskOn(); else if (to) maskOff(); if (talker && to) talker.change(to); }
  addEventListener("click", (e) => {
    if (over || !ready || e.target === skipBtn || onBar(e) || dragged > 14) return; cx = e.clientX; cy = e.clientY;
    if (down() >= 0) { const h = R3.heart(); if (h && onFace(R3.face())) { hear(); mask(); } else if (h && onHeart(h)) { hear(); paint(); } else if (h && (onHand(h) || onHand(h, 0))) { hear(); if (R3.fire((onHand(h, 0) && onHand(h) ? off(R3.palms()[0]) < off(R3.palms()[1]) : onHand(h, 0)) ? "left" : "right")) tink(); } else if (h && onFeet()) { hear(); R3.hover(4.2); } return; }      // standing: the light in his chest changes his colour, his face the mask, each hand goes up and shoots
    const reach = Math.min(innerWidth, innerHeight) * 0.15, hands = [...R3.palms(), R3.held()].filter(Boolean);
    if (hands.some((h) => off(h) < reach)) { lit = !lit; gripAt = now; hear(); tink(); }
  });

  // for robot-hands.js: what your own hands, seen by the camera, can do
  if (alone) window.ROBOT_HANDS = {
    standing: () => ready && !!R3.heart(),
    point(x, y) { near = true; cx = x * innerWidth; cy = y * innerHeight; mx = x * 2 - 1; my = y * 2 - 1; },
    swipe(x0, x1, y) { if (!ready || down() >= 0) return; const a = Math.min(x0, x1) - 0.12, b = Math.max(x0, x1) + 0.12; R3.slash(a, y, b, y); if (y < 0.6) for (const h of [0.06, 0.2]) R3.slash(a, h, b, h); },      // the wires are high on the screen: a swipe in the upper half reaches them
    punch() { const h = HITS.find((v) => want < v + 0.05); if (ready && down() < 0 && h) go(h + 0.1 - want); },
    lift(side, up) { if (R3.lift(side, up) !== null) tink(); }, copy: (b) => R3.copy(b), shoot(side, sudden) { const f = R3.fire(side, sudden); if (f) tink(); return f; }, stream(on, to) { const f = R3.stream(on, to); if (!on) { streamed = false; hum(false); } return f; }, mask, paint, hover: (keep) => (keep === true ? R3.sky().t >= 0 && R3.hover() : R3.sky().t < 0 && R3.hover(keep)), zoom: (d) => R3.zoom(d),
    grab(on, up) { const was = R3.placed().held, f = R3.grab(on, up); if (on && f && up && !was) { tink(); servo(); } return f; }, carry: (x, y, k) => R3.carry(x, y, k), placed: () => R3.placed(),
    burned: () => !!burner && burner.state() === "gone", unburn: () => !!burner && burner.back(),
  };
  let gripAt = -9, restX = 0, restY = 0, restAt = 0;                  // when it was clicked; where the mouse came to rest, and when
  let raf = 0;
  const wake = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
  function frame(ms) {
    raf = 0; if (over) return;
    real = ms - (last || ms); dt = Math.min(0.05, real / 1000); last = ms; now += dt;
    if (ready) shown += dt;
    // the mouse in the middle of a palm: that hand folds its fingers and the background turns orange
    let touched = null;
    if (near && ready && shown > 0.05) { const reach = Math.min(innerWidth, innerHeight) * 0.15; for (const h of R3.palms()) if (h.side === "R" && off(h) < reach && !blow) touched = "R"; if (now - gripAt < 0.8 && !R3.held()) touched = touched || "L"; }     // the hand that follows the mouse closes on a click
    for (const s of ["L", "R"]) curl[s] = clamp(curl[s] + (touched === s ? dt * 1.2 : -dt * 1.2));
    // the raised hand leans a little with the mouse; on the middle of its palm the first finger taps
    sx += ((near ? (cx / innerWidth - 0.5) * 0.35 : Math.sin(now * 0.7) * 0.05) - sx) * Math.min(1, dt * 5); sy += ((near ? (cy / innerHeight - 0.5) * 0.25 : Math.sin(now * 0.9) * 0.04) - sy) * Math.min(1, dt * 5);
    const palm = ready ? R3.held() : null, was_on = on; if (Math.hypot(cx - restX, cy - restY) > 6) { restX = cx; restY = cy; restAt = now; }
    on = !!(palm && near && now - restAt > 0.35 && now - restAt < 3.2 && off(palm) < Math.min(innerWidth, innerHeight) * 0.13);
    if (on && !was_on) tapAt = now;
    tapping += ((on ? Math.pow(Math.abs(Math.sin((now - tapAt) * 2.2)), 0.6) : 0) - tapping) * Math.min(1, dt * 7);
    if (t > 4.3 && t < T.wake) lit = false;                              // no hand to click there
    warmth = clamp(warmth + (lit ? dt : -dt) * 2);
    const beat = on ? Math.floor(((now - tapAt) * 2.2 + Math.PI / 2) / Math.PI) : 0; if (beat > tapped) tink(); tapped = beat;      // one ring for every tap
    // the face looks at the mouse; without one it looks about by itself
    toX = Math.sin(now * 0.6) * 0.22; toY = Math.sin(now * 0.43) * 0.15;
    if (near && ready && shown > 0.05) { const m = R3.at(0, 7.95, 1); toX = clamp((cx / innerWidth - m[0]) / 0.42, -1, 1); toY = clamp((cy / innerHeight - m[1]) / 0.45, -1, 1); }
    { const q = R3.streaming && R3.streaming(); if (q) { toX = clamp(q.aim[0] * 1.3, -1, 1); toY = clamp(q.aim[1] * 1.1, -1, 1); } }      // he looks where his light goes
    lookX += (toX - lookX) * (1 - Math.exp(-dt * 6)); lookY += (toY - lookY) * (1 - Math.exp(-dt * 6));
    px += (mx - px) * Math.min(1, dt * 4); py += (my - py) * Math.min(1, dt * 4);
    // the scene follows the scroll softly, never faster than a real punch
    if (t > END && now - moved > 0.45 && !quick) { want = away > 0 ? TOTAL : END - 0.1; quick = true; }   // never leave the glass half fallen
    const was = t, step = (want - t) * (1 - Math.exp(-dt * 9)), top = (quick ? 1.1 : 2.6) * dt;
    if (ready) t = Math.abs(want - t) < 0.002 ? want : t + clamp(step, -top, top);
    // once he is falling the story waits
    const fell = ready ? down() : -1;
    { const h = fell >= 0 && near ? R3.heart() : null; boot.style.cursor = h && (onHeart(h) || onFace(R3.face()) || onHand(h) || onHand(h, 0) || onFeet()) ? "pointer" : ""; }
    if (fell >= 0) {
      burnStep();
      t = want = was; blow = null; due = []; lit = false; landed.length = 0;
      if (fellFor < 0) wind();
      if (fellFor < R3.landsAt && fell >= R3.landsAt) { landedAt = now; strike(); crash(1); boom(); }
      if (fellFor < R3.suitsAt && fell >= R3.suitsAt && talker) talker.change("mask");      // he speaks as the masked one from now on
      if (fellFor < R3.lampAt && fell >= R3.lampAt) glowUp(); if (fellFor < R3.eyesAt && fell >= R3.eyesAt) eyesOn();
      { const s = R3.steps(); if (s > trod) stomp(s); trod = s; }
      if (fellFor < R3.risesAt && fell >= R3.risesAt) servo();
      if ((window.ROBOT_HUD && window.ROBOT_HUD.done) || (talker && talker.off)) { doneFor += dt; if (doneFor > 0.6) R3.leave(); } else doneFor = 0;      // all ten pictures seen, or "Jarvis off": he flies away
      if (R3.sky().gone) { goneFor += dt; if (!boot.classList.contains("gone")) { boot.classList.add("gone"); hint.textContent = ""; if (talker) talker.sleep(); if (window.ROBOT_CAMERA) window.ROBOT_CAMERA.off(); if (window.ROBOT_HUD) { window.ROBOT_HUD.clear([0.5]); window.ROBOT_HUD.leave(); } } }
      else if (fell > R3.upAt) { if (alone && window.ROBOT_CAMERA && !(talker && talker.off)) window.ROBOT_CAMERA.open(); if (talker) talker.stand(); if (window.ROBOT_HUD) { window.ROBOT_HUD.show(true); window.ROBOT_HUD.clear([...R3.palms(), ...R3.feet()].filter(Boolean).map((p) => p.x)); } boot.classList.add("down"); hint.textContent = alone ? "Click his chest: colour · His face: mask · A hand: it shoots · His feet: he flies" : "He is up · Scroll to enter the site"; }
    }
    fellFor = fell;
    // scrolling past a mark throws a whole punch at its own speed; stop scrolling and the hand is back on the glass by itself
    HITS.forEach((h, i) => { const from = h - 0.55; if (was < from && t >= from && !due.includes(i)) due.push(i); if (t < from) { due = due.filter((q) => q !== i); if (!blow || blow.i !== i) landed[i] = null; } });
    if (t > 4.3) due = [];
    if (!blow && due.length) blow = { i: due.shift(), s: -0.45 };
    if (blow) {
      const s0 = blow.s; blow.s += Math.min(0.08, real / 1000);
      if (s0 < 0 && blow.s >= 0) { blow.s = 0.001; hitAt = now; hard = blow.i ? 1.8 : 1; thud(blow.i ? 1 : 0.7, !!blow.i); landed[blow.i] = { at: now }; if (blow.i) { broke = now; bits = null; smash(); } }
      else if (blow.s > 0.85) blow = null;
    }
    try {
      const open = t >= END;
      window.__intro = t < END - 0.7;                                      // the page behind warms up for its entrance
      if (!open) shards = null; else if (!shards) shatter();
      boot.classList.toggle("open", open); boot.classList.toggle("moved", t > 0.25 || down() >= 0); boot.classList.toggle("cut", down() >= 0);
      if (open) document.body.classList.add("ready");
      cv3.style.visibility = open ? "hidden" : "";
      if (ready) open ? drawShards(t - END) : scene(t); if (ready && !open) burning();
      const parted = ready && !open ? R3.cutCount() : 0; if (parted > snapped) snapWire(); snapped = parted;
      nEl.textContent = String(Math.round(clamp(t / END) * 100)).padStart(2, "0");
      if (t >= TOTAL) { topSince = performance.now(); return finish(); }
    } catch (e) { console.error(e); return finish(); }
    wake2();
  }
  const wake2 = () => { raf = requestAnimationFrame(frame); };
  wake();
})();
