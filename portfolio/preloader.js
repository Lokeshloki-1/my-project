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
    if (t < 7.3) return;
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
    if (!ac) { ac = new A(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    if (ac.state === "suspended") ac.resume();
  }
  ["pointerdown", "pointerup", "touchend", "keydown", "click"].forEach((n) => addEventListener(n, hear, { passive: true, capture: true }));
  function env(node, at, level, fade) { const v = ac.createGain(); v.gain.setValueAtTime(level, at); v.gain.exponentialRampToValueAtTime(0.001, at + fade); node.connect(v).connect(ac.destination); }
  function hiss(at, type, freq, level, fade) { const s = ac.createBufferSource(), q = ac.createBiquadFilter(); s.buffer = noise; q.type = type; q.frequency.value = freq; s.connect(q); env(q, at, level, fade); s.start(at, Math.random() * 0.5, fade + 0.02); }
  function tone(at, from, to, level, fade) { const o = ac.createOscillator(); o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + fade); env(o, at, level, fade); o.start(at); o.stop(at + fade + 0.02); }
  function thud(power) {
    if (!ac || ac.state !== "running") return; const n = ac.currentTime;
    tone(n, 150, 42, 0.8 * power, 0.22); hiss(n, "lowpass", 700, 0.6 * power, 0.12);
    for (let i = 0; i < 9; i++) hiss(n + 0.012 + rr(0, 0.16) * (i / 9 + 0.2), "highpass", rr(2500, 6000), rr(0.12, 0.42) * power, rr(0.012, 0.045));   // the little crack
    tone(n + 0.02, rr(3200, 3800), 2400, 0.07 * power, 0.16);
  }
  function snapWire() { if (!ac || ac.state !== "running") return; const n = ac.currentTime; hiss(n, "bandpass", rr(1600, 2800), 0.55, 0.08); tone(n, rr(500, 800), 90, 0.22, 0.12); hiss(n + 0.03, "highpass", 5000, 0.2, 0.05); }
  let snapped = 0;

  function word(text, t, on, off, at, size, left) {               // a big word lands, and goes
    const k = clamp((t - on) / 0.3), a = k * (off ? 1 - ramp(t, off, off + 0.35) : 1); if (!a) return;
    const w = W / U, h = H / U; g.save(); g.font = "800 100px Inter, system-ui, sans-serif"; g.textAlign = left ? "left" : "center"; g.textBaseline = "alphabetic";
    const z = Math.min(w * size / g.measureText(text).width, 1.75) * mix(1.3, 1, ease(k)); g.translate(left ? -w * 0.44 : 0, Math.min(at, h * 0.38)); g.scale(z, z); g.globalAlpha = a; g.shadowColor = "rgba(0,0,0,.8)"; g.shadowBlur = 24 * U;
    const c = g.createLinearGradient(0, -74, 0, 4); c.addColorStop(0, "#fff"); c.addColorStop(1, "#b9d4d4"); g.fillStyle = c; g.fillText(text, 0, 0); g.restore();
  }

  /* ---------- the glass ---------- */
  const HITS = [1.45, 2.4, 3.4], NAME = 4.1, END = T.end, TOTAL = END + 1.2;   // moments, in seconds: the three punches, the name, the glass gives way, all pieces gone
  const SPOT = [[0.265, 0.568], [0.303, 0.662], [0.282, 0.625]];  // where the fist lands on a 16:9 screen, 0 to 1
  const spot = (i) => [(SPOT[i][0] - 0.5) * 0.51 / R3.view.x * W / U, (SPOT[i][1] - 0.5) * 0.2867 / R3.view.y * H / U];
  // a punch on the glass: a ring of light and a few short cracks, gone in a moment
  const landed = [], splits = Array.from({ length: 8 }, (_, j) => ({ a: j / 8 * 6.283 + rr(-0.3, 0.3), len: rr(45, 105), bend: [rr(-0.35, 0.35), rr(-0.35, 0.35)] }));
  function ripple() {
    landed.forEach((hit, i) => {
      if (!hit) return; const age = now - hit.at; if (age > 0.9) return;
      if (!hit.xy) { const p = R3.fist(); hit.xy = [(p.x - 0.5) * W / U, (p.y - 0.5) * H / U]; }
      const [cx, cy] = hit.xy, k = age / 0.45, big = i === 2 ? 1.4 : 1;
      if (k < 1) { g.beginPath(); g.arc(cx, cy, (30 + 190 * ease(k)) * big, 0, 6.283); g.strokeStyle = `rgba(200,255,250,${0.5 * (1 - k)})`; g.lineWidth = 2 + 10 * (1 - k); g.stroke(); }
      g.strokeStyle = `rgba(225,255,252,${0.85 * (1 - ramp(age, 0.35, 0.9))})`; g.lineWidth = 1.6;
      for (const s of splits) {
        let a = s.a, x = cx + Math.cos(a) * 14, y = cy + Math.sin(a) * 14; g.beginPath(); g.moveTo(x, y);
        for (const b of [0, ...s.bend]) { a += b; x += Math.cos(a) * s.len * big / 3; y += Math.sin(a) * s.len * big / 3; g.lineTo(x, y); }
        g.stroke();
      }
    });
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
  let blow = null, due = [];                                        // the punch being thrown, and the ones waiting
  let now = 0, shown = 0, hitAt = -9, hard = 1, mx = 0, my = 0, px = 0, py = 0, dt = 0.016, real = 0, toX = 0, toY = 0;
  function scene(t, plain) {
    const since = plain ? 9 : now - hitAt, jolt = Math.exp(-since * 9) * hard;
    R3.draw({ t, T, now, dt, real, w: W, h: H, lookX, lookY, toX, toY, px, py, since, hard, warm: ease(warmth), punch: blow && { s: blow.s, i: blow.i }, handX: 0.5, handY: 0.04, swayX: sx, swayY: sy, tap: tapping, foldL: ease(curl.L) * 0.62, foldR: ease(curl.R) * 0.62, show: plain ? 1 : ease(clamp(shown / 0.9)) });
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, W, H);
    g.setTransform(U, 0, 0, U, W / 2, H / 2); drawSparks(t);
    g.setTransform(U, 0, 0, U, W / 2, H / 2); ripple();
    g.setTransform(U, 0, 0, U, W / 2, H / 2);
    word(TITLE, t, NAME, 4.85, 168, 0.82); word("HELLO", t, T.hello, 6.9, 215, 0.36, true); word("I AM HERE", t, T.here, T.word - 0.4, 215, 0.46, true); word("COME IN", t, T.word, 0, 215, 0.42, true);
    if (since >= 0 && since < 0.09) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = `rgba(190,255,250,${0.16 * hard * (1 - since / 0.09)})`; g.fillRect(0, 0, W, H); }
  }

  /* ---------- the scroll ---------- */
  let t = 0, want = 0, last = 0, topSince = 0, quick = false, moved = 0, lastWheel = -9999, away = 1;
  const fit = () => { size(); shards = snap = null; };
  fit(); addEventListener("resize", () => { fit(); if (!over) wake(); });
  if (document.fonts && document.fonts.load) document.fonts.load("800 40px Inter").then(() => { shards = null; }, () => {});
  const go = (d) => { quick = false; moved = now; if (d) away = d > 0 ? 1 : -1; want = clamp(want + d, 0, TOTAL); };
  const skip = () => { t = Math.max(t, END); want = TOTAL; quick = true; };

  addEventListener("wheel", (e) => {
    const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1);
    const fresh = performance.now() - lastWheel > 350; lastWheel = performance.now();
    if (!over) { e.preventDefault(); e.stopPropagation(); return e.ctrlKey ? undefined : go(clamp(d, -240, 240) * 0.0038); }
    // on the open site, a new scroll up that starts at the top puts the glass back together
    if (d < 0 && !e.ctrlKey && fresh && topSince && performance.now() - topSince > 350 && !document.querySelector(".hero.clone, .side.open")) { e.preventDefault(); back(); go(clamp(d, -240, 0) * 0.0038); }
  }, { passive: false, capture: true });
  const atTop = () => { topSince = scrollY < 1 ? topSince || performance.now() : 0; };
  addEventListener("scroll", atTop, { passive: true });
  function back() { over = false; t = want = TOTAL - 0.01; boot.classList.remove("done"); document.body.classList.add("locked"); wake(); }

  // a finger drags the scene like a page, and it glides on a little after you let go
  let ty = null, tv = 0, tt = 0;
  boot.addEventListener("touchstart", (e) => { ty = e.touches[0].clientY; tv = 0; tt = performance.now(); }, { passive: true });
  boot.addEventListener("touchmove", (e) => {
    if (e.cancelable) e.preventDefault(); if (ty === null) return;
    const y = e.touches[0].clientY, n = performance.now(), d = ty - y; tv = tv * 0.6 + (d / Math.max(8, n - tt)) * 0.4; ty = y; tt = n; go(d * 0.0062);
  }, { passive: false });
  boot.addEventListener("touchend", () => { if (ty !== null && performance.now() - tt < 80) go(clamp(tv, -3, 3) * 0.5); ty = null; });
  addEventListener("pointerdown", (e) => { cx = e.clientX; cy = e.clientY; near = true; }, { passive: true });
  addEventListener("pointermove", (e) => { cx = e.clientX; cy = e.clientY; near = true; if (e.pointerType !== "touch") { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; } }, { passive: true });

  document.documentElement.addEventListener("pointerleave", () => { near = false; });
  addEventListener("pointerup", (e) => { if (e.pointerType === "touch") near = false; }); addEventListener("pointercancel", () => { near = false; });

  const KEYS = { ArrowDown: 0.4, PageDown: 1.2, " ": 1.2, ArrowUp: -0.4, PageUp: -1.2, Home: -TOTAL };
  addEventListener("keydown", (e) => {
    if (over || e.ctrlKey || e.metaKey || e.altKey || e.key === "Tab") return;
    if (e.target === skipBtn && (e.key === "Enter" || e.key === " ")) return;
    if (e.key in KEYS) go(KEYS[e.key]); else if (e.key === "Escape" || e.key === "End" || e.key === "Enter") skip(); else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  skipBtn.addEventListener("click", skip);

  let raf = 0;
  const wake = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
  function frame(ms) {
    raf = 0; if (over) return;
    real = ms - (last || ms); dt = Math.min(0.05, real / 1000); last = ms; now += dt;
    if (ready) shown += dt;
    // the mouse in the middle of a palm: that hand folds its fingers and the background turns orange
    let touched = null;
    if (near && ready && shown > 0.05) { const reach = Math.min(innerWidth, innerHeight) * 0.15; for (const h of R3.palms()) if (off(h) < reach && !(h.side === "R" && blow) && !(h.side === "L" && R3.held())) touched = h.side; }     // not while it punches with it
    for (const s of ["L", "R"]) curl[s] = clamp(curl[s] + (touched === s ? dt * 1.2 : -dt * 1.2));
    // the raised hand leans a little with the mouse; on the middle of its palm the first finger taps
    sx += ((near ? (cx / innerWidth - 0.5) * 0.35 : Math.sin(now * 0.7) * 0.05) - sx) * Math.min(1, dt * 5); sy += ((near ? (cy / innerHeight - 0.5) * 0.25 : Math.sin(now * 0.9) * 0.04) - sy) * Math.min(1, dt * 5);
    const palm = ready ? R3.held() : null, was_on = on; on = !!(palm && near && off(palm) < Math.min(innerWidth, innerHeight) * 0.13);
    if (on && !was_on) tapAt = now; if (on) touched = "free";
    tapping += ((on ? Math.pow(Math.abs(Math.sin((now - tapAt) * 2.2)), 0.6) : 0) - tapping) * Math.min(1, dt * 7);
    warmth = clamp(warmth + (touched ? dt : -dt) * 2);
    // the face looks at the mouse; without one it looks about by itself
    toX = Math.sin(now * 0.6) * 0.22; toY = Math.sin(now * 0.43) * 0.15;
    if (near && ready && shown > 0.05) { const m = R3.at(0, 7.95, 1); toX = clamp((cx / innerWidth - m[0]) / 0.42, -1, 1); toY = clamp((cy / innerHeight - m[1]) / 0.45, -1, 1); }
    lookX += (toX - lookX) * (1 - Math.exp(-dt * 6)); lookY += (toY - lookY) * (1 - Math.exp(-dt * 6));
    px += (mx - px) * Math.min(1, dt * 4); py += (my - py) * Math.min(1, dt * 4);
    // the scene follows the scroll softly, never faster than a real punch
    if (t > END && now - moved > 0.45 && !quick) { want = away > 0 ? TOTAL : END - 0.1; quick = true; }   // never leave the glass half fallen
    const was = t, step = (want - t) * (1 - Math.exp(-dt * 9)), top = (quick ? 1.1 : 2.6) * dt;
    if (ready) t = Math.abs(want - t) < 0.002 ? want : t + clamp(step, -top, top);
    // scrolling past a mark throws a whole punch at its own speed; stop scrolling and the hand is back on the glass by itself
    HITS.forEach((h, i) => { const from = h - 0.55; if (was < from && t >= from && !due.includes(i)) due.push(i); if (t < from) { due = due.filter((q) => q !== i); if (!blow || blow.i !== i) landed[i] = null; } });
    if (t > 4.3) due = [];
    if (!blow && due.length) blow = { i: due.shift(), s: -0.45 };
    if (blow) {
      const s0 = blow.s; blow.s += Math.min(0.08, real / 1000);
      if (s0 < 0 && blow.s >= 0) { blow.s = 0.001; hitAt = now; hard = blow.i === 2 ? 1.8 : 1; thud(blow.i === 2 ? 1 : 0.7); landed[blow.i] = { at: now }; }
      else if (blow.s > 0.85) blow = null;
    }
    try {
      const open = t >= END;
      window.__intro = t < END - 0.7;                                      // the page behind warms up for its entrance
      if (!open) shards = null; else if (!shards) shatter();
      boot.classList.toggle("open", open); boot.classList.toggle("moved", t > 0.25);
      if (open) document.body.classList.add("ready");
      cv3.style.visibility = open ? "hidden" : "";
      if (ready) open ? drawShards(t - END) : scene(t);
      const parted = ready && !open ? R3.cutCount() : 0; if (parted > snapped) snapWire(); snapped = parted;
      nEl.textContent = String(Math.round(clamp(t / END) * 100)).padStart(2, "0");
      if (t >= TOTAL) { topSince = performance.now(); return finish(); }
    } catch (e) { console.error(e); return finish(); }
    wake2();
  }
  const wake2 = () => { raf = requestAnimationFrame(frame); };
  wake();
})();
