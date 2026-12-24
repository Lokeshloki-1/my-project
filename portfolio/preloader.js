/* =========================================================
   OPENING: the AI is trapped behind the screen, and your scrolling moves it.
   Scroll down: it presses a hand on the glass, punches it three times, the
   name lands, and the glass breaks open onto the site. Stop, and it stops;
   scroll up, and it all runs backwards (also from the top of the site).
   The robot is a 3D render, one picture per moment (robot/000.webp ...);
   cracks, name and falling glass are drawn here.
   Turn it off in data.js.
========================================================= */
(() => {
  const boot = document.getElementById("boot"), cv = document.getElementById("bootCv"), nEl = document.getElementById("bootN"), skipBtn = document.getElementById("bootSkip");
  const TITLE = ((window.PROFILE || {}).name || "Hello").toUpperCase();
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TEAL = "95,240,228";
  let over = false;                            // the site is open and this scene rests
  window.__intro = true;                       // the page behind rests meanwhile (app.js, face3d.js)
  function finish() {
    over = true; window.__intro = false;
    boot.classList.add("open", "done"); document.body.classList.add("ready"); document.body.classList.remove("locked");
  }
  if (window.PRELOADER === false || calm || !cv) return finish();
  document.body.classList.add("locked");
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";   // the scene opens onto the top of the page

  const g = cv.getContext("2d");
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mix = (a, b, k) => a + (b - a) * k;
  const ease = (k) => k * k * (3 - 2 * k);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const rr = (a, b) => a + rnd() * (b - a);

  // the scene is 1000 x 560 units around the middle; U is one unit in pixels
  let W, H, U, VW, VH, VX, VY;
  function size() {
    const d = Math.min(devicePixelRatio || 1, 1.5);
    W = cv.width = Math.round(innerWidth * d); H = cv.height = Math.round(innerHeight * d);
    U = Math.min(H / 560, W / 640);
    const wide = Math.max(W, H * 16 / 9);      // fill the screen; on a tall one stay wide enough to see both hands
    VW = W < H ? Math.min(wide, W * 1.5) : wide; VH = VW * 9 / 16; VX = (W - VW) / 2; VY = (H - VH) / 2;
  }

  /* ---------- the robot ---------- */
  const FPS = 24, COUNT = 115, pics = new Array(COUNT);
  const order = []; for (const k of [8, 4, 2, 1]) for (let i = 0; i < COUNT; i += k) if (!order.includes(i)) order.push(i);   // rough first, so scrolling works early
  let loaded = 0, failed = 0;
  function load() {
    const i = order.shift(); if (i === undefined) return;
    const im = new Image(), next = () => load();
    im.onload = () => { const ok = () => { pics[i] = im; loaded++; next(); }; im.decode ? im.decode().then(ok, ok) : ok(); };
    im.onerror = () => { failed++; next(); };
    im.src = `robot/${String(i).padStart(3, "0")}.webp`;
  }
  for (let n = 0; n < 6; n++) load();
  function picAt(t) {                          // the picture for this moment, or the nearest one that is here
    const i = Math.round(clamp(t * FPS, 0, COUNT - 1));
    for (let d = 0; d < COUNT; d++) { if (pics[i - d]) return pics[i - d]; if (pics[i + d]) return pics[i + d]; }
    return null;
  }

  /* ---------- colour on the hands, where the mouse is ---------- */
  const hands = new Image(); hands.src = "robot/hands.webp";     // the hands' outline for every picture, 10 in a row, 320 x 180 each
  const tint = document.createElement("canvas"); tint.width = 640; tint.height = 360; const tg2 = tint.getContext("2d");
  const HUES = ["#ff4fa3", "#ffb23e", "#5dff9b", "#38c8ff", "#9a6bff", "#ff4fa3"];
  let glow = 0, near = false, cx = 0, cy = 0;                    // cx, cy: the mouse on the screen
  function colour(t, zoom, ox, oy) {
    if (glow < 0.01 || !hands.complete || !hands.naturalWidth) return;
    // the mouse's place in the picture
    const x = ((cx / innerWidth * W - ox) / zoom - (VX - W / 2)) / VW * 640, y = ((cy / innerHeight * H - oy) / zoom - (VY - H / 2)) / VH * 360;
    const i = Math.round(clamp(t * FPS, 0, COUNT - 1)), c = tg2;
    c.globalCompositeOperation = "copy"; c.drawImage(hands, (i % 10) * 320, Math.floor(i / 10) * 180, 320, 180, 0, 0, 640, 360);
    c.globalCompositeOperation = "source-in";                    // rainbow bands that drift slowly over the hand
    const a = now * 0.5, dx = Math.cos(a) * 130, dy = Math.sin(a) * 130, r = c.createLinearGradient(x - dx, y - dy, x + dx, y + dy);
    HUES.forEach((h, k) => r.addColorStop(k / (HUES.length - 1), h)); c.fillStyle = r; c.fillRect(0, 0, 640, 360);
    c.globalCompositeOperation = "destination-in";               // strongest under the mouse, gone a hand's width away
    const s = c.createRadialGradient(x, y, 0, x, y, 125); s.addColorStop(0, "#000"); s.addColorStop(0.45, "rgba(0,0,0,.85)"); s.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = s; c.fillRect(0, 0, 640, 360);
    const box = [(VX - W / 2) / U, (VY - H / 2) / U, VW / U, VH / U], was = g.globalAlpha;
    g.globalCompositeOperation = "color"; g.globalAlpha = was * glow; g.drawImage(tint, ...box);
    g.globalCompositeOperation = "screen"; g.globalAlpha = was * glow * 0.38; g.drawImage(tint, ...box);
    g.globalCompositeOperation = "source-over"; g.globalAlpha = was;
  }

  /* ---------- the glass ---------- */
  const HITS = [1.45, 2.4, 3.4], END = 4.6, TOTAL = END + 1.2;   // moments, in seconds: the three punches, the glass gives way, all pieces gone
  const SPOT = [[0.265, 0.568], [0.303, 0.662], [0.282, 0.625]];  // where the fist lands in the film, 0 to 1
  const spot = (i) => [(VX + SPOT[i][0] * VW - W / 2) / U, (VY + SPOT[i][1] * VH - H / 2) / U];
  const cracks = [];
  function crack(i) {
    const [cx, cy] = spot(i), big = [70, 150, 560][i], rays = [9, 12, 19][i];
    for (let r = 0; r < rays; r++) {
      let a = (r / rays) * 6.283 + rr(-0.2, 0.2), x = cx, y = cy; const pts = [[x, y]], len = big * rr(0.45, 1.1), steps = 7;
      for (let s = 0; s < steps; s++) { a += rr(-0.26, 0.26); x += Math.cos(a) * len / steps; y += Math.sin(a) * len / steps; pts.push([x, y]); }
      cracks.push({ t: HITS[i], pts, w: rr(0.6, 1.7) });
      if (rnd() < 0.6) { const [bx, by] = pts[3], b = a + rr(0.5, 1) * (rnd() < 0.5 ? -1 : 1), l = len * 0.35; cracks.push({ t: HITS[i] + 0.03, pts: [[bx, by], [bx + Math.cos(b) * l * 0.5, by + Math.sin(b) * l * 0.5], [bx + Math.cos(b + 0.3) * l, by + Math.sin(b + 0.3) * l]], w: 0.6 }); }
    }
    for (let k = 1; k <= 3; k++) { const R = big * 0.1 * k, from = rr(0, 6), pts = []; for (let s = 0; s < 6; s++) pts.push([cx + Math.cos(from + s * 0.5) * R * rr(0.9, 1.1), cy + Math.sin(from + s * 0.5) * R * rr(0.9, 1.1)]); cracks.push({ t: HITS[i] + 0.02 * k, pts, w: 0.7 }); }
  }
  function drawCracks(t) {
    for (const pass of [0, 1]) for (const c of cracks) {
      const k = clamp((t - c.t) / 0.1); if (!k) continue;
      const upto = k * (c.pts.length - 1);
      g.beginPath(); c.pts.forEach(([x, y], i) => { if (i > upto) return; const o = pass ? 0 : 1.2; i ? g.lineTo(x + o, y + o) : g.moveTo(x + o, y + o); });
      g.strokeStyle = pass ? "rgba(226,255,252,.82)" : "rgba(0,0,0,.6)"; g.lineWidth = c.w * (pass ? 1 : 1.6); g.stroke();
    }
  }
  // the pieces the glass falls into: rings and spokes round the last hit
  let shards = null, snap = null;
  function shatter() {
    scene(END, true); snap = document.createElement("canvas"); snap.width = W; snap.height = H; snap.getContext("2d").drawImage(cv, 0, 0);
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

  let now = 0, shown = 0, hitAt = -9, hard = 1, mx = 0, my = 0, px = 0, py = 0;
  function scene(t, plain) {
    const since = plain ? 9 : now - hitAt, jolt = Math.exp(-since * 9) * hard;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    // it leans with the mouse and breathes, so it is alive even when the scroll rests
    const alive = plain ? 0 : 1 - clamp((t - END + 0.4) / 0.4), zoom = 1.025 + 0.03 * clamp(t / END) + jolt * 0.018 + Math.sin(now * 1.7) * 0.0035 * alive;
    const ox = W / 2 + (Math.sin(now * 71) * jolt * 6 - px * 9 * alive) * U, oy = H / 2 + (Math.cos(now * 83) * jolt * 5 - py * 5 * alive) * U;
    g.setTransform(U * zoom, 0, 0, U * zoom, ox, oy);
    g.globalAlpha = plain ? 1 : ease(clamp(shown / 0.9));
    const pic = picAt(t);
    if (pic) g.drawImage(pic, (VX - W / 2) / U, (VY - H / 2) / U, VW / U, VH / U);
    if (pic && !plain) colour(t, zoom, ox, oy);
    if (VH < H) for (const s of [-1, 1]) {      // a tall screen: the picture's edges sink into black
      const e = s * VH / 2 / U, f = g.createLinearGradient(0, e, 0, e * 0.55); f.addColorStop(0, "#000"); f.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = f; g.fillRect(-W / U, Math.min(e * 1.02, e * 0.55), 2 * W / U, Math.abs(e) * 0.47);
    }
    g.globalAlpha = 1; drawCracks(t);
    // the name lands on the last hit
    const tk = clamp((t - HITS[2] - 0.12) / 0.3);
    if (tk) {
      const ww = Math.min(W / U * 0.86, 820), base = 100;
      g.save(); g.font = `800 ${base}px Inter, system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "alphabetic";
      const fit = Math.min(ww / g.measureText(TITLE).width, 1.75), z = fit * mix(1.35, 1, ease(tk));
      g.translate(0, 168); g.scale(z, z); g.globalAlpha = tk; g.shadowColor = "rgba(0,0,0,.8)"; g.shadowBlur = 24 * U;
      const tg = g.createLinearGradient(0, -74, 0, 4); tg.addColorStop(0, "#fff"); tg.addColorStop(1, "#b9d4d4"); g.fillStyle = tg; g.fillText(TITLE, 0, 0); g.restore();
    }
    if (since >= 0 && since < 0.09) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = `rgba(190,255,250,${0.16 * hard * (1 - since / 0.09)})`; g.fillRect(0, 0, W, H); }
  }

  /* ---------- the scroll ---------- */
  let t = 0, want = 0, last = 0, topSince = 0, quick = false, moved = 0, lastWheel = -9999, away = 1;
  const fit = () => { size(); seed = 7; cracks.length = 0; [0, 1, 2].forEach(crack); shards = snap = null; };
  fit(); addEventListener("resize", () => { fit(); if (!over) wake(); });
  if (document.fonts && document.fonts.load) document.fonts.load("800 40px Inter").then(() => { shards = null; }, () => {});
  const go = (d) => { quick = false; moved = now; if (d) away = d > 0 ? 1 : -1; want = clamp(want + d, 0, TOTAL); };
  const skip = () => { t = Math.max(t, END); want = TOTAL; quick = true; };

  addEventListener("wheel", (e) => {
    const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1);
    const fresh = performance.now() - lastWheel > 350; lastWheel = performance.now();
    if (!over) { e.preventDefault(); e.stopPropagation(); return e.ctrlKey ? undefined : go(clamp(d, -240, 240) * 0.0028); }
    // on the open site, a new scroll up that starts at the top puts the glass back together
    if (d < 0 && !e.ctrlKey && fresh && topSince && performance.now() - topSince > 350 && !document.querySelector(".hero.clone, .side.open")) { e.preventDefault(); back(); go(clamp(d, -240, 0) * 0.0028); }
  }, { passive: false, capture: true });
  const atTop = () => { topSince = scrollY < 1 ? topSince || performance.now() : 0; };
  addEventListener("scroll", atTop, { passive: true });
  function back() { over = false; t = want = TOTAL - 0.01; boot.classList.remove("done"); document.body.classList.add("locked"); wake(); }

  // a finger drags the scene like a page, and it glides on a little after you let go
  let ty = null, tv = 0, tt = 0;
  boot.addEventListener("touchstart", (e) => { ty = e.touches[0].clientY; tv = 0; tt = performance.now(); }, { passive: true });
  boot.addEventListener("touchmove", (e) => {
    if (e.cancelable) e.preventDefault(); if (ty === null) return;
    const y = e.touches[0].clientY, n = performance.now(), d = ty - y; tv = tv * 0.6 + (d / Math.max(8, n - tt)) * 0.4; ty = y; tt = n; go(d * 0.0036);
  }, { passive: false });
  boot.addEventListener("touchend", () => { if (ty !== null && performance.now() - tt < 80) go(clamp(tv, -3, 3) * 0.32); ty = null; });
  addEventListener("pointermove", (e) => { cx = e.clientX; cy = e.clientY; near = true; if (e.pointerType !== "touch") { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; } }, { passive: true });

  document.documentElement.addEventListener("pointerleave", () => { near = false; });
  addEventListener("pointerup", (e) => { if (e.pointerType === "touch") near = false; }); addEventListener("pointercancel", () => { near = false; });

  const KEYS = { ArrowDown: 0.3, PageDown: 0.9, " ": 0.9, ArrowUp: -0.3, PageUp: -0.9, Home: -TOTAL };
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
    const dt = Math.min(0.05, (ms - (last || ms)) / 1000); last = ms; now += dt;
    if (failed && failed + loaded >= COUNT && !loaded) return finish();     // no pictures at all: just open the site
    if (loaded) shown += dt;
    glow += ((near ? 1 : 0) - glow) * Math.min(1, dt * 5);
    px += (mx - px) * Math.min(1, dt * 4); py += (my - py) * Math.min(1, dt * 4);
    // the scene follows the scroll softly, never faster than a real punch
    if (t > END && now - moved > 0.45 && !quick) { want = away > 0 ? TOTAL : END - 0.1; quick = true; }   // never leave the glass half fallen
    const was = t, step = (want - t) * (1 - Math.exp(-dt * 9)), top = (quick ? 1.1 : 2.6) * dt;
    if (loaded) t = Math.abs(want - t) < 0.002 ? want : t + clamp(step, -top, top);
    HITS.forEach((h, i) => { if (was < h && t >= h) { hitAt = now; hard = i === 2 ? 1.8 : 1; } });
    try {
      const open = t >= END;
      window.__intro = t < END - 0.7;                                      // the page behind warms up for its entrance
      if (open && !shards) shatter();
      boot.classList.toggle("open", open); boot.classList.toggle("moved", t > 0.25);
      if (open) document.body.classList.add("ready");
      open ? drawShards(t - END) : scene(t);
      nEl.textContent = String(Math.round(clamp(t / HITS[2]) * 100)).padStart(2, "0");
      if (t >= TOTAL) { topSince = performance.now(); return finish(); }
    } catch (e) { console.error(e); return finish(); }
    wake2();
  }
  const wake2 = () => { raf = requestAnimationFrame(frame); };
  wake();
})();
