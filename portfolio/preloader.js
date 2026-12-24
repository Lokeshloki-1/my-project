/* =========================================================
   OPENING: the AI is trapped behind the screen, and your scrolling moves it.
   Scroll down: from holding the glass with both hands it punches three times
   and lets its head hang; the camera moves close and a hand follows your
   mouse; the power goes, it sinks into the dark; it wakes in blue light, and
   the glass breaks onto the site. Stop, and it stops; scroll up, and it all
   runs backwards (also from the top of the site).
   The robot itself is live 3D (robot3d.js, three.js): its face and eyes follow
   the mouse, and a mouse on a palm folds that hand and turns the background orange. The scroll, the
   the breaking glass, the words, the sparks and the falling glass are here.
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
  let lookX = 0, lookY = 0, near = false, cx = 0, cy = 0, warmth = 0, hx = 0.56, hy = 0.1, sx = 0, sy = 0, pressed = false, grip = 0, on = false; const curl = { L: 0, R: 0 };   // where it looks, -1 to 1; the mouse on the screen; orange behind; how far each hand has folded

  /* ---------- later: the words and the sparks ---------- */
  const T = { near: 4.75, hello: 5.75, cut: 7.35, blue: 8.75, wake: 9.55, word: 10.1, warm: 10.6, end: 11.4 };   // moments, in seconds
  // sparks from the torn cables; each one is a small throw, so they also fly backwards
  const sparks = Array.from({ length: 150 }, (_, i) => { const j = i % 2, a = rr(-2.7, -0.4), v = rr(40, 300); return { t: 7.3 + j * 0.22 + rr(0, 0.28) + (i % 7 === 0 ? 0.5 : 0), j, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rr(0.35, 1), w: rr(0.6, 1.9) }; });
  function drawSparks(t) {
    if (t < 7.2 || t > T.wake) return;
    const w = W / U, h = H / U, from = R3.ends().map(([x, y]) => [x - 0.5, y - 0.5]);
    g.globalCompositeOperation = "lighter";
    from.forEach(([x, y], j) => { const k = t - 7.3 - j * 0.22, b = k > 0 ? Math.max(Math.exp(-k * 5), (0.38 + 0.12 * Math.sin(now * 9 + j * 2)) * (1 - ramp(t, T.blue + 0.3, T.wake))) : 0; if (b < 0.02) return; const r = g.createRadialGradient(x * w, y * h, 0, x * w, y * h, 95); r.addColorStop(0, `rgba(255,240,190,${b})`); r.addColorStop(0.2, `rgba(255,190,80,${0.5 * b})`); r.addColorStop(1, "rgba(255,140,40,0)"); g.fillStyle = r; g.fillRect(x * w - 95, y * h - 95, 190, 190); });
    for (const s of sparks) {
      const k = t - s.t; if (k < 0 || k > s.life) continue;
      const at = (q) => [from[s.j][0] * w + s.vx * q, from[s.j][1] * h + s.vy * q + 330 * q * q], a = at(k), b = at(Math.max(0, k - 0.035)), al = 1 - k / s.life;
      g.beginPath(); g.moveTo(...b); g.lineTo(...a); g.strokeStyle = `rgba(255,${Math.round(150 + 90 * al)},${Math.round(60 + 130 * al)},${al})`; g.lineWidth = s.w; g.stroke();
    }
    g.globalCompositeOperation = "source-over";
  }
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
  // a punch breaks the glass where the fist lands: short cracks flash, pieces burst out and fall, and all of it is
  // soon gone, so no lines stay across the face. Everything follows t, so it also flies back on the way up
  let breaks = [];
  function build() {
    breaks = HITS.map((at, i) => {
      const reach = [105, 135, 185][i], rays = [8, 10, 13][i];
      const cracks = Array.from({ length: rays }, (_, r) => { let a = (r + rr(-0.3, 0.3)) / rays * 6.283, x = 0, y = 0; const pts = [[0, 0]], len = reach * rr(0.5, 1); for (let s = 0; s < 4; s++) { a += rr(-0.3, 0.3); x += Math.cos(a) * len / 4; y += Math.sin(a) * len / 4; pts.push([x, y]); } return pts; });
      const pieces = Array.from({ length: [18, 26, 44][i] }, (_, n) => {
        const a = rr(0, 6.283), from = rr(6, reach * 0.55), size = rr(7, 22) * (n % 6 === 0 ? 2.1 : 1) * (1 + i * 0.18), v = rr(90, 330) * (1 + i * 0.25);
        const sides = n % 3 ? 3 : 4, shape = Array.from({ length: sides }, (_, k) => { const q = k / sides * 6.283 + rr(-0.5, 0.5), m = size * rr(0.45, 1.25); return [Math.cos(q) * m, Math.sin(q) * m]; });
        return { x: Math.cos(a) * from, y: Math.sin(a) * from, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, spin: rr(-5, 5), flip: rr(3, 9), life: rr(0.6, 1.05), shape, size };
      });
      return { at, cracks, pieces };
    });
  }
  build();
  const trace = (pts) => pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  function breaking(t) {
    breaks.forEach(({ at, cracks, pieces }, i) => {
      const k = t - at; if (k <= 0 || k >= 1.05) return; const [cx, cy] = spot(i);
      const hold = 1 - clamp((k - 0.2) / 0.4);
      if (hold > 0) {
        const grow = clamp(k / 0.07);
        g.save(); g.translate(cx, cy);
        for (const pass of [0, 1]) { g.beginPath(); for (const c of cracks) trace(c.slice(0, 1 + Math.round(grow * (c.length - 1))).map(([x, y]) => [x + (pass ? 0 : 2), y + (pass ? 0 : 2)])); g.strokeStyle = pass ? `rgba(232,255,252,${0.9 * hold})` : `rgba(0,0,0,${0.6 * hold})`; g.lineWidth = pass ? 1.6 : 2.8; g.stroke(); }
        const glow = g.createRadialGradient(0, 0, 0, 0, 0, 75); glow.addColorStop(0, `rgba(230,255,252,${0.75 * hold})`); glow.addColorStop(1, "rgba(190,255,250,0)"); g.fillStyle = glow; g.fillRect(-75, -75, 150, 150);
        g.restore();
      }
      for (const s of pieces) {
        const al = 1 - clamp((k - s.life * 0.55) / (s.life * 0.45)); if (al <= 0) continue;
        const x = cx + s.x + s.vx * k, y = cy + s.y + s.vy * k + 520 * k * k;
        g.save(); g.globalAlpha = al; g.translate(x, y); g.rotate(s.spin * k); g.scale(1, Math.max(0.2, Math.abs(Math.cos(s.flip * k))));
        g.beginPath(); trace(s.shape); g.closePath();
        if (s.size > 24) {                                        // a big piece bends the picture behind it, as thick glass does
          g.save(); g.clip(); g.setTransform(1, 0, 0, 1, 14 * U, -10 * U); g.drawImage(cv3, 0, 0, W, H); g.restore();
        }
        const shine = g.createLinearGradient(-s.size, -s.size, s.size, s.size); shine.addColorStop(0, "rgba(235,255,253,.55)"); shine.addColorStop(0.5, "rgba(150,225,220,.12)"); shine.addColorStop(1, "rgba(210,255,250,.34)");
        g.fillStyle = shine; g.fill(); g.strokeStyle = "rgba(240,255,253,.9)"; g.lineWidth = 1.1; g.stroke(); g.restore();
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

  let now = 0, shown = 0, hitAt = -9, hard = 1, mx = 0, my = 0, px = 0, py = 0, dt = 0.016, real = 0, toX = 0, toY = 0;
  function scene(t, plain) {
    const since = plain ? 9 : now - hitAt, jolt = Math.exp(-since * 9) * hard;
    R3.draw({ t, T, now, dt, real, w: W, h: H, lookX, lookY, toX, toY, px, py, since, hard, warm: ease(warmth), handX: hx, handY: hy, swayX: sx, swayY: sy, grip: ease(grip), foldL: ease(curl.L) * 0.62, foldR: ease(curl.R) * 0.62, show: plain ? 1 : ease(clamp(shown / 0.9)) });
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, W, H);
    g.setTransform(U, 0, 0, U, W / 2, H / 2); drawSparks(t);
    g.setTransform(U, 0, 0, U, W / 2, H / 2); breaking(t); if (!plain) label();
    g.setTransform(U, 0, 0, U, W / 2, H / 2);
    word(TITLE, t, NAME, 4.85, 168, 0.82); word("HELLO", t, T.hello, 6.9, 215, 0.36, true); word("COME IN", t, T.word, 0, 215, 0.42, true);
    if (since >= 0 && since < 0.09) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = `rgba(190,255,250,${0.16 * hard * (1 - since / 0.09)})`; g.fillRect(0, 0, W, H); }
  }

  function label() {
    const palm = R3.held(); if (!palm) return;
    const text = grip > 0.5 ? "LOCKED" : on ? (T.wake < t ? "HELLO THERE" : "PRESS AND HOLD") : t < T.cut ? "FOLLOWING YOU" : "TOUCH THE GLASS";
    const d = W / innerWidth; g.setTransform(d, 0, 0, d, 0, 0); g.font = "500 11px 'JetBrains Mono', ui-monospace, monospace"; g.textAlign = "center"; g.fillStyle = "rgba(235,255,252,.85)"; g.shadowColor = "#000"; g.shadowBlur = 6;
    g.fillText(text, Math.min(palm.x * innerWidth, innerWidth - 70), Math.min(palm.y * innerHeight + Math.min(innerHeight * 0.3, 190), innerHeight - 44)); g.shadowBlur = 0;
  }

  addEventListener("pointerdown", () => (pressed = true), { passive: true });
  ["pointerup", "pointercancel"].forEach((n) => addEventListener(n, () => (pressed = false), { passive: true }));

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
    if (near && ready && shown > 0.05) { const reach = Math.min(innerWidth, innerHeight) * 0.15; for (const h of R3.palms()) if (Math.hypot(cx - h.x * innerWidth, cy - h.y * innerHeight) < reach && !(h.side === "R" && t > 0.25 && t < 4.1)) touched = h.side; }     // not while it punches with it
    for (const s of ["L", "R"]) curl[s] = clamp(curl[s] + (touched === s ? dt * 3 : -dt * 3));
    // the second hand goes after the mouse on the right side of the face; pressing closes it
    const tx = near ? cx / innerWidth * 2 - 1 : 0.56 + Math.sin(now * 0.7) * 0.04, ty2 = near ? cy / innerHeight * 2 - 1 : 0.1 + Math.sin(now * 0.9) * 0.05, ox = hx, oy = hy;
    hx += (clamp(tx, 0.34, 0.8) - hx) * (1 - Math.exp(-dt * 6)); hy += (clamp(ty2, -0.3, 0.6) - hy) * (1 - Math.exp(-dt * 6));
    if (dt) { sx += (clamp((hx - ox) / dt * 0.12, -0.5, 0.5) - sx) * Math.min(1, dt * 8); sy += (clamp((hy - oy) / dt * 0.1, -0.4, 0.4) - sy) * Math.min(1, dt * 8); }
    grip = clamp(grip + (pressed ? dt : -dt) * 4);
    const palm = ready ? R3.held() : null; on = !!(palm && near && Math.hypot(cx - palm.x * innerWidth, cy - palm.y * innerHeight) < Math.min(innerWidth, innerHeight) * 0.13);
    if (on) touched = "free";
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
    HITS.forEach((h, i) => { if (was < h && t >= h) { hitAt = now; hard = i === 2 ? 1.8 : 1; } });
    try {
      const open = t >= END;
      window.__intro = t < END - 0.7;                                      // the page behind warms up for its entrance
      if (!open) shards = null; else if (!shards) shatter();
      boot.classList.toggle("open", open); boot.classList.toggle("moved", t > 0.25);
      if (open) document.body.classList.add("ready");
      cv3.style.visibility = open ? "hidden" : "";
      if (ready) open ? drawShards(t - END) : scene(t);
      nEl.textContent = String(Math.round(clamp(t / END) * 100)).padStart(2, "0");
      if (t >= TOTAL) { topSince = performance.now(); return finish(); }
    } catch (e) { console.error(e); return finish(); }
    wake2();
  }
  const wake2 = () => { raf = requestAnimationFrame(frame); };
  wake();
})();
