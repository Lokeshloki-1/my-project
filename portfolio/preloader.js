/* =========================================================
   PRELOADER: the AI is trapped behind the screen. It presses a hand on the
   glass, punches it three times, the name lands, and the glass breaks
   open onto the site. The robot is a 3D render (intro.mp4 / intro.webm, with
   intro.jpg until it plays); cracks, name and falling glass are drawn here.
   Tap, click or press a key to skip. Turn it off in data.js.
========================================================= */
(() => {
  const boot = document.getElementById("boot"), cv = document.getElementById("bootCv"), nEl = document.getElementById("bootN");
  const TITLE = ((window.PROFILE || {}).name || "Hello").toUpperCase();
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TEAL = "95,240,228";
  let over = false;
  window.__intro = true;                       // the page behind rests meanwhile (app.js, face3d.js)
  function reveal() { window.__intro = false; boot.classList.add("open"); document.body.classList.add("ready"); document.body.classList.remove("locked"); }
  function finish() { if (over) return; over = true; reveal(); boot.classList.add("done"); }
  if (window.PRELOADER === false || calm || !cv) return finish();
  document.body.classList.add("locked");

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
  const still = new Image(); still.src = "intro.jpg";
  const film = document.createElement("video");
  film.muted = film.playsInline = true; film.preload = "auto"; film.setAttribute("muted", ""); film.setAttribute("playsinline", "");
  for (const [src, type] of [["intro.mp4", 'video/mp4; codecs="avc1.64001f"'], ["intro.webm", 'video/webm; codecs="vp9"']]) { const s = document.createElement("source"); s.src = src; s.type = type; film.append(s); }
  film.lastChild.addEventListener("error", () => { held = 9; });   // no version of the film loads: use the still at once
  let held = 0, started = false; film.addEventListener("playing", () => { started = true; });
  const play = film.play(); if (play) play.catch(() => {});

  /* ---------- the glass ---------- */
  const HITS = [1.45, 2.4, 3.4], END = 4.75;   // seconds: the three punches, and when the glass gives way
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
    snap = document.createElement("canvas"); snap.width = W; snap.height = H; snap.getContext("2d").drawImage(cv, 0, 0);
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

  function scene(t) {
    const since = Math.min(...HITS.map((h) => (t >= h ? t - h : 9))), hard = t >= HITS[2] ? 1.8 : 1;
    const jolt = Math.exp(-since * 9) * hard, show = ease(clamp(t / 0.7));
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    const zoom = 1 + 0.03 * clamp(t / END) + jolt * 0.018;
    g.setTransform(U * zoom, 0, 0, U * zoom, W / 2 + Math.sin(t * 71) * jolt * 6 * U, H / 2 + Math.cos(t * 83) * jolt * 5 * U);
    g.globalAlpha = show;
    const pic = started && film.readyState > 1 ? film : still.complete && still.naturalWidth ? still : null;
    if (pic) g.drawImage(pic, (VX - W / 2) / U, (VY - H / 2) / U, VW / U, VH / U);
    if (VH < H) for (const s of [-1, 1]) {      // a tall screen: the film's edges sink into black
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
    if (since < 0.09) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = `rgba(190,255,250,${0.16 * hard * (1 - since / 0.09)})`; g.fillRect(0, 0, W, H); }
  }

  /* ---------- run ---------- */
  const fit = () => { size(); seed = 7; cracks.length = 0; [0, 1, 2].forEach(crack); };
  fit(); addEventListener("resize", () => { if (!shards && !over) fit(); });
  if (document.fonts && document.fonts.load) document.fonts.load("800 40px Inter").catch(() => {});
  let t = 0, last = 0, broke = 0;
  const breakNow = () => { if (!broke) { shatter(); broke = t || 0.001; film.pause(); reveal(); } };
  const skip = (e) => { if (over) return; if (e.type === "keydown") { e.preventDefault(); e.stopImmediatePropagation(); } breakNow(); };
  boot.addEventListener("pointerdown", skip); addEventListener("keydown", skip, true);
  function frame(now) {
    if (over) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    // the film is the clock, so cracks land with the fist; if it can't start or gets stuck, go on without it
    if (broke || film.ended) t += dt;
    else if (started && film.currentTime > t) { t = film.currentTime; held = 0; }
    else if ((held += dt) > (started ? 1.5 : 4)) t += dt;
    try {
      if (!broke) {
        scene(t);
        nEl.textContent = String(Math.round(clamp(t / HITS[2]) * 100)).padStart(2, "0");
        if (t > HITS[2] + 0.5) window.__intro = false;                 // the page behind warms up for its entrance
        if (t >= END) breakNow();
      } else { drawShards(t - broke); if (t - broke > 1.25) return finish(); }
    } catch (e) { console.error(e); return finish(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  setTimeout(finish, 20000);                    // whatever happens, the site opens
})();
