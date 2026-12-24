/* =========================================================
   OPENING: the AI is trapped behind the screen, and your scrolling moves it.
   Scroll down: from holding the glass with both hands it punches three times
   and lets its head hang; the camera moves close and a hand follows your
   mouse; the power goes, it sinks into the dark; it wakes in blue light, and
   the glass breaks onto the site. Stop, and it stops; scroll up, and it all
   runs backwards (also from the top of the site).
   Its face follows the mouse, and a hand takes colour where the mouse is.
   The robot is a 3D render: the body, one picture per moment (robot/000.webp
   ...), and the head in many directions (robot/head00.webp ...; warm and blue
   are the close scenes, palm the hand that follows the mouse);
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
  const FPS = 24, COUNT = 133, pics = new Array(COUNT);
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

  /* ---------- the head, turned to the mouse ---------- */
  // a set is one light: a picture strip per bend (robot/<name>00.webp ...), one direction beside the other. w, h: one direction in pixels;
  // x, y: where it was cut from the picture; k: pixels per 1/1152 of the picture; from and step: direction and bend in degrees
  const HEAD = window.ROBOT_HEAD || [];
  const set = (name, s) => Object.assign(s, { name, pics: [] });
  const FAR = set("head", { w: 390, h: 410, x: 430, y: 0, k: 1, n: 14, yaw: 24, ys: 3, lo: -12, ps: 4 });
  const WARM = set("warm", { w: 462, h: 615, x: 690, y: 0, k: 1.5, n: 5, yaw: 20, ys: 4, lo: -10, ps: 5 }), BLUE = set("blue", { w: 462, h: 615, x: 690, y: 0, k: 1.5, n: 11, yaw: 20, ys: 4, lo: -10, ps: 5 });
  const sheet = (s, p) => { if (!s.pics[p]) { s.pics[p] = new Image(); s.pics[p].src = `robot/${s.name}${String(p).padStart(2, "0")}.webp`; } const h = s.pics[p]; return h.complete && h.naturalWidth ? h : null; };
  [3, 4, 2, 5, 1, 6, 0, 7, 8, 9, 10, 11, 12, 13].forEach((p, n) => setTimeout(() => sheet(FAR, p), n < 3 ? 0 : 150 * n));
  const single = (n) => { const im = new Image(); im.src = `robot/${n}.webp`; return im; }, ok = (im) => im && im.complete && im.naturalWidth > 0;
  let far = null;                                                 // the pictures of the later scenes, fetched once the first ones are here
  const later = () => { if (far) return; far = { warm: single("body-warm"), dark: single("body-dark"), blue: single("body-blue"), palmWarm: single("palm-warm"), palmBlue: single("palm-blue") }; for (const s of [WARM, BLUE]) for (let p = 0; p < s.n; p++) sheet(s, p); };
  const whole = (s) => { for (let p = 0; p < s.n; p++) if (!sheet(s, p)) return false; return true; };
  const small = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c.getContext("2d"); };
  for (const s of [FAR, WARM, BLUE]) { s.mix = small(s.w, s.h); s.face = small(s.w, s.h); }
  const front = small(1152, 648);
  let lookX = 0, lookY = 0;                                       // where it looks, -1 to 1, eased
  const inPic = (sx, sy, zoom, ox, oy) => [((sx / innerWidth * W - ox) / zoom - (VX - W / 2)) / VW, ((sy / innerHeight * H - oy) / zoom - (VY - H / 2)) / VH];
  // between two pictures the middle of the face slides on while the head's outline stays, and they change over quickly: nothing shows twice
  const swap = (k) => ease(clamp((k - 0.36) / 0.28));
  function slideX(s, c, h, a, by) {                               // direction a, its face moved sideways; whole pixels, so no seams
    const L = Math.round((522 * s.k) - s.x), E = Math.round((716 * s.k) - s.x), m = Math.round((618 + Math.sin((a * s.ys - s.yaw) * Math.PI / 180) * 118) * s.k - s.x), to = Math.round(m + by), o = a * s.w;
    const part = (b, e, d, f) => c.drawImage(h, o + b, 0, e - b, s.h, d, 0, f - d, s.h);
    if (Math.abs(by) < 0.5) return part(0, s.w, 0, s.w);
    part(0, L, 0, L); part(L, m, L, to); part(m, E, to, E); part(E, s.w, E, s.w);
  }
  function slideY(s, c, h, b, by) {                               // bend b, its face moved down: the crown stays, the chin goes along
    const m = Math.round((190 + (b * s.ps + s.lo) * 1.8) * s.k), to = Math.round(m + by), top = Math.round(50 * s.k);
    if (Math.abs(by) < 0.5) return c.drawImage(h, 0, 0);
    c.drawImage(h, 0, 0, s.w, top, 0, 0, s.w, top); c.drawImage(h, 0, top, s.w, m - top, 0, top, s.w, to - top); c.drawImage(h, 0, m, s.w, s.h - m, 0, to, s.w, s.h - m);
  }
  function row(s, p, y) {                                         // one bend, between two neighbouring directions
    const c = s.mix, h = sheet(s, p) || sheet(s, 3); c.globalAlpha = 1; c.clearRect(0, 0, s.w, s.h); if (!h) return;
    const a = Math.floor(y), k = y - a, w = swap(k), by = 2.07 * s.ys * s.k;
    if (w < 1) slideX(s, c, h, a, k * by);
    if (w > 0) { c.globalAlpha = w; slideX(s, c, h, a + 1, (k - 1) * by); c.globalAlpha = 1; }
  }
  // the head in one light, turned and bent (degrees), standing where n says: x, y, distance, ., ., tilt
  function drawHead(s, turn, bend, n, o) {
    const y = (turn + s.yaw) / s.ys, b = (bend - s.lo) / s.ps, b0 = Math.floor(b), k = b - b0, w = swap(k), sy = 1.9 * s.ps * s.k * Math.cos((bend + 5) * Math.PI / 180), c = s.face;
    c.clearRect(0, 0, s.w, s.h);
    if (w < 1) { row(s, b0, y); slideY(s, c, s.mix.canvas, b0, k * sy); }
    if (w > 0) { row(s, Math.min(s.n - 1, b0 + 1), y); c.globalAlpha = w; slideY(s, c, s.mix.canvas, b0 + 1, (k - 1) * sy); c.globalAlpha = 1; }
    const q = VW / U / 1152 / s.k * o[2] / n[2];
    g.save(); g.translate((VX - W / 2 + n[0] * VW) / U, (VY - H / 2 + n[1] * VH) / U); g.rotate(n[5] * Math.PI / 180); g.scale(q, q);
    g.drawImage(c.canvas, s.x - o[0] * 1152 * s.k, s.y - o[1] * 648 * s.k); g.restore();
  }
  const here = (t) => Math.round(clamp(t * FPS, 0, COUNT - 1));
  function farHead(t, pic) {
    const i = here(t), n = HEAD[i]; if (!n) return;
    const tired = clamp((n[4] - 12) / 20), free = 1 - 0.55 * tired;    // hanging, it still follows a little
    const bend = clamp(n[4] + lookY * 12 * free, -12, 39.9), side = mix(23.9, 11.9, clamp((bend - 16) / 4));
    drawHead(FAR, clamp(n[3] + lookX * 23 * free, -side, side), bend, n, HEAD[0]);
    if (ok(hands)) {                                              // the fist passes in front of the face
      front.globalCompositeOperation = "copy"; front.drawImage(hands, (i % 10) * 320, Math.floor(i / 10) * 180, 320, 180, 0, 0, 1152, 648);
      front.globalCompositeOperation = "source-in"; front.drawImage(pic, 0, 0, 1152, 648);
      g.drawImage(front.canvas, ...frame0());
    }
  }
  const frame0 = () => [(VX - W / 2) / U, (VY - H / 2) / U, VW / U, VH / U];   // where the picture lies

  /* ---------- the later scenes: close, dark, blue ---------- */
  const T = { near: 4.75, hello: 5.75, cut: 7.35, blue: 8.75, wake: 9.55, word: 10.1, warm: 10.6 };   // moments, in seconds
  const ramp = (t, a, b) => ease(clamp((t - a) / (b - a)));
  function camera(t) {                                            // how near, and which place of the picture is in the middle
    const tall = W < H, close = tall ? 1.35 : 1.5, keys = [[T.near, 1, 0.5, 0.5], [5.7, close, tall ? 0.56 : 0.585, 0.375], [7.25, close * 1.03, tall ? 0.56 : 0.585, 0.375], [T.cut + 0.55, 1.2, 0.5, 0.45], [T.blue, 1.24, 0.52, 0.42], [T.wake + 0.2, close * 1.04, tall ? 0.57 : 0.595, 0.385], [END, close * 1.1, tall ? 0.57 : 0.595, 0.38]];
    let i = 1; while (i < keys.length - 1 && keys[i][0] < t) i++;
    const a = keys[i - 1], b = keys[i], k = ramp(t, a[0], b[0]); return [1, 2, 3].map((j) => mix(a[j], b[j], k));
  }
  function drawLater(t) {
    if (t < 5.2 || !far || !HEAD[COUNT - 1]) return;
    const n = HEAD[COUNT - 1].slice(), box = frame0(), was = g.globalAlpha;
    const hang = 38 * ramp(t, T.cut + 0.15, T.cut + 0.85) * (1 - ramp(t, T.wake, T.word + 0.1)), free = 1 - 0.5 * clamp((hang - 8) / 20);
    n[5] += lookX * 2.2 * free;
    const bend = clamp(hang + lookY * 10 * free, -10, 39.9), side = mix(19.9, 7.9, clamp((bend - 6) / 4)), turn = clamp(lookX * 20 * free, -side, side);
    const warm = ok(far.warm) && whole(WARM) ? ramp(t, 5.25, 5.75) : 0, blue = ok(far.blue) && whole(BLUE) ? ramp(t, T.cut, T.cut + 0.3) : 0;
    if (warm && blue < 1) { g.globalAlpha = was * warm; g.drawImage(far.warm, ...box); drawHead(WARM, turn, Math.min(bend, 9.9), n, n); }
    if (blue) {
      g.globalAlpha = was * blue; g.drawImage(far.blue, ...box);
      const d = ok(far.dark) ? 1 - ramp(t, T.blue, T.wake) : 0; if (d) { g.globalAlpha = was * blue * d; g.drawImage(far.dark, ...box); }
      g.globalAlpha = was * blue; drawHead(BLUE, turn, bend, n, n);
    }
    g.globalAlpha = was;
  }
  // the light over it: the power goes with a flicker, and warm light comes at the end
  function light(t) {
    const w = W / U, h = H / U; if (t < T.near) return;
    const edge = g.createRadialGradient(-w * 0.05, -h * 0.05, h * 0.35, 0, 0, w * 0.62); edge.addColorStop(0, "rgba(0,2,6,0)"); edge.addColorStop(1, "rgba(0,2,6,.8)");
    const was = g.globalAlpha; g.globalAlpha = ramp(t, T.near, 5.7); g.fillStyle = edge; g.fillRect(-w / 2, -h / 2, w, h); g.globalAlpha = was;
    const f = clamp((t - T.cut + 0.12) / 0.75);
    if (f > 0 && f < 1) { const d = (1 - f) * (0.55 + 0.45 * Math.sin(f * 47)) * 0.85; g.fillStyle = `rgba(0,0,0,${Math.max(0, d)})`; g.fillRect(-w / 2, -h / 2, w, h); }
    const k = ramp(t, T.warm, T.warm + 0.5);
    if (k) { const r = g.createRadialGradient(w * 0.42, h * 0.1, 0, w * 0.42, h * 0.1, w * 0.75); r.addColorStop(0, "rgba(255,132,48,.42)"); r.addColorStop(0.5, "rgba(255,104,40,.16)"); r.addColorStop(1, "rgba(255,90,30,0)"); g.globalCompositeOperation = "screen"; g.globalAlpha = k; g.fillStyle = r; g.fillRect(-w / 2, -h / 2, w, h); g.globalAlpha = was; g.globalCompositeOperation = "source-over"; }
  }
  // sparks from the torn cables; each one is a small throw, so they also fly backwards
  const sparks = Array.from({ length: 150 }, (_, i) => { const j = i % 3, a = rr(-2.7, -0.4), v = rr(40, 300); return { t: 7.3 + j * 0.16 + rr(0, 0.28) + (i % 7 === 0 ? 0.5 : 0), j, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rr(0.35, 1), w: rr(0.6, 1.9) }; });
  function drawSparks(t) {
    if (t < 7.2 || t > 9.4) return;
    const w = W / U, h = H / U, from = [[-0.33, -0.2], [0.3, -0.32], [-0.2, -0.36]];
    g.globalCompositeOperation = "lighter";
    from.forEach(([x, y], j) => { const k = t - 7.3 - j * 0.16, b = k > 0 ? Math.exp(-k * 5) : 0; if (b < 0.02) return; const r = g.createRadialGradient(x * w, y * h, 0, x * w, y * h, 95); r.addColorStop(0, `rgba(255,240,190,${b})`); r.addColorStop(0.2, `rgba(255,190,80,${0.5 * b})`); r.addColorStop(1, "rgba(255,140,40,0)"); g.fillStyle = r; g.fillRect(x * w - 95, y * h - 95, 190, 190); });
    for (const s of sparks) {
      const k = t - s.t; if (k < 0 || k > s.life) continue;
      const at = (q) => [from[s.j][0] * w + s.vx * q, from[s.j][1] * h + s.vy * q + 330 * q * q], a = at(k), b = at(Math.max(0, k - 0.035)), al = 1 - k / s.life;
      g.beginPath(); g.moveTo(...b); g.lineTo(...a); g.strokeStyle = `rgba(255,${Math.round(150 + 90 * al)},${Math.round(60 + 130 * al)},${al})`; g.lineWidth = s.w; g.stroke();
    }
    g.globalCompositeOperation = "source-over";
  }
  // the free hand: its palm follows the mouse
  const PALM = { w: 500, h: 770, x: 233, y: 456, n: 7 }, held = small(PALM.w, PALM.h); let hx = 0, hy = 0;   // x, y: the ring in the palm
  function drawPalm(t, plain) {
    const first = t < 8.2, up = first ? ramp(t, 5.6, 6.2) * (1 - ramp(t, 7.0, 7.45)) : ramp(t, T.wake + 0.05, T.word + 0.05), im = far && (first ? far.palmWarm : far.palmBlue);
    if (up <= 0 || !ok(im)) return;
    const h = H / U, s = Math.min(h * 0.62, W / U * 0.72) / PALM.h, fist = first ? ramp(t, 6.8, 7.2) : 1 - ramp(t, T.wake + 0.3, T.word + 0.1), f = fist * (PALM.n - 1), a = Math.floor(f), k = swap(f - a), c = held;
    c.globalCompositeOperation = "source-over"; c.clearRect(0, 0, PALM.w, PALM.h);
    if (k < 1) c.drawImage(im, a * PALM.w, 0, PALM.w, PALM.h, 0, 0, PALM.w, PALM.h);
    if (k > 0) { c.globalAlpha = k; c.drawImage(im, (a + 1) * PALM.w, 0, PALM.w, PALM.h, 0, 0, PALM.w, PALM.h); c.globalAlpha = 1; }
    if (glow > 0.01 && !plain) {                                  // and it takes colour there
      const x = PALM.x + (cx / innerWidth * W / U - W / U / 2 - hx) / s, y = PALM.y + (cy / innerHeight * h - h / 2 - hy) / s, r = c.createLinearGradient(x - 230, y - 190, x + 230, y + 190), m = c.createRadialGradient(x, y, 0, x, y, 330);
      HUES.forEach((q, i) => r.addColorStop(i / (HUES.length - 1), q)); m.addColorStop(0, "rgba(0,0,0,.9)"); m.addColorStop(1, "rgba(0,0,0,0)");
      const o = shade; o.globalCompositeOperation = "copy"; o.fillStyle = r; o.fillRect(0, 0, PALM.w, PALM.h); o.globalCompositeOperation = "destination-in"; o.fillStyle = m; o.fillRect(0, 0, PALM.w, PALM.h); o.drawImage(im, a * PALM.w, 0, PALM.w, PALM.h, 0, 0, PALM.w, PALM.h);
      c.globalAlpha = glow; c.globalCompositeOperation = "color"; c.drawImage(o.canvas, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
    }
    g.save(); g.translate(hx, hy + (1 - up) * h * 0.85); g.rotate((hx / (W / U)) * 0.22); g.scale(s, s); g.drawImage(held.canvas, -PALM.x, -PALM.y); g.restore();
  }
  const shade = small(PALM.w, PALM.h);
  function word(text, t, on, off, at, size, left) {               // a big word lands, and goes
    const k = clamp((t - on) / 0.3), a = k * (off ? 1 - ramp(t, off, off + 0.35) : 1); if (!a) return;
    const w = W / U, h = H / U; g.save(); g.font = "800 100px Inter, system-ui, sans-serif"; g.textAlign = left ? "left" : "center"; g.textBaseline = "alphabetic";
    const z = Math.min(w * size / g.measureText(text).width, 1.75) * mix(1.3, 1, ease(k)); g.translate(left ? -w * 0.44 : 0, Math.min(at, h * 0.38)); g.scale(z, z); g.globalAlpha = a; g.shadowColor = "rgba(0,0,0,.8)"; g.shadowBlur = 24 * U;
    const c = g.createLinearGradient(0, -74, 0, 4); c.addColorStop(0, "#fff"); c.addColorStop(1, "#b9d4d4"); g.fillStyle = c; g.fillText(text, 0, 0); g.restore();
  }

  /* ---------- colour on the hands, where the mouse is ---------- */
  const hands = new Image(); hands.src = "robot/hands.webp";     // the hands' outline for every picture, 10 in a row, 320 x 180 each
  const tint = document.createElement("canvas"); tint.width = 640; tint.height = 360; const tg2 = tint.getContext("2d");
  const HUES = ["#ff4fa3", "#ffb23e", "#5dff9b", "#38c8ff", "#9a6bff", "#ff4fa3"];
  let glow = 0, near = false, cx = 0, cy = 0;                    // cx, cy: the mouse on the screen
  function colour(t, zoom, ox, oy) {
    if (glow < 0.01 || !hands.complete || !hands.naturalWidth) return;
    // the mouse's place in the picture
    const at = inPic(cx, cy, zoom, ox, oy), x = at[0] * 640, y = at[1] * 360;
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
  const HITS = [1.45, 2.4, 3.4], NAME = 4.1, END = 11.4, TOTAL = END + 1.2;   // moments, in seconds: the three punches, the name, the glass gives way, all pieces gone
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
    const was = g.globalAlpha; g.globalAlpha = 1 - 0.8 * ramp(t, T.near, 5.6) * (1 - ramp(t, END - 0.35, END));   // they step back while the camera is close
    for (const pass of [0, 1]) for (const c of cracks) {
      const k = clamp((t - c.t) / 0.1); if (!k) continue;
      const upto = k * (c.pts.length - 1);
      g.beginPath(); c.pts.forEach(([x, y], i) => { if (i > upto) return; const o = pass ? 0 : 1.2; i ? g.lineTo(x + o, y + o) : g.moveTo(x + o, y + o); });
      g.strokeStyle = pass ? "rgba(226,255,252,.82)" : "rgba(0,0,0,.6)"; g.lineWidth = c.w * (pass ? 1 : 1.6); g.stroke();
    }
    g.globalAlpha = was;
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

  let aim = null, now = 0, shown = 0, hitAt = -9, hard = 1, mx = 0, my = 0, px = 0, py = 0;
  function scene(t, plain) {
    const since = plain ? 9 : now - hitAt, jolt = Math.exp(-since * 9) * hard;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    // it leans with the mouse and breathes, so it is alive even when the scroll rests
    const alive = plain ? 0 : 1 - clamp((t - END + 0.4) / 0.4), zoom = 1.025 + 0.03 * clamp(t / END) + jolt * 0.018 + Math.sin(now * 1.7) * 0.0035 * alive;
    const ox = W / 2 + (Math.sin(now * 71) * jolt * 6 - px * 9 * alive) * U, oy = H / 2 + (Math.cos(now * 83) * jolt * 5 - py * 5 * alive) * U;
    const [cz, fx, fy] = camera(t), z = zoom * cz, halfX = Math.min(0.5, W / 2 / VW / cz), halfY = Math.min(0.5, H / 2 / VH / cz);      // the picture always fills the screen
    const vx = ox - (clamp(fx, halfX, 1 - halfX) - 0.5) * VW * z, vy = oy - (clamp(fy, halfY, 1 - halfY) - 0.5) * VH * z;
    g.setTransform(U * z, 0, 0, U * z, vx, vy); aim = [z, vx, vy];
    g.globalAlpha = plain ? 1 : ease(clamp(shown / 0.9));
    const pic = picAt(t);
    if (pic) { g.drawImage(pic, ...frame0()); farHead(t, pic); if (!plain && t < 5.4) colour(t, z, vx, vy); drawLater(t); }
    if (VH < H) for (const s of [-1, 1]) {      // a tall screen: the picture's edges sink into black
      const e = s * VH / 2 / U, f = g.createLinearGradient(0, e, 0, e * 0.55); f.addColorStop(0, "#000"); f.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = f; g.fillRect(-W / U, Math.min(e * 1.02, e * 0.55), 2 * W / U, Math.abs(e) * 0.47);
    }
    g.setTransform(U, 0, 0, U, W / 2, H / 2); light(t); drawSparks(t);
    g.setTransform(U * zoom, 0, 0, U * zoom, ox, oy); g.globalAlpha = 1; drawCracks(t);
    g.setTransform(U, 0, 0, U, W / 2, H / 2); drawPalm(t, plain);
    word(TITLE, t, NAME, 4.85, 168, 0.82); word("HELLO", t, T.hello, 6.9, 215, 0.36, true); word("COME IN", t, T.word, 0, 215, 0.42, true);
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
    const dt = Math.min(0.05, (ms - (last || ms)) / 1000); last = ms; now += dt;
    if (failed && failed + loaded >= COUNT && !loaded) return finish();     // no pictures at all: just open the site
    const ready = loaded && FAR.pics[3].complete;                          // never show it before its head is here
    if (ready) shown += dt; if (loaded > COUNT * 0.5) later();
    // the free hand goes to the mouse; without one it floats beside the face
    const wx = W / U, wy = H / U, tx = near ? (cx / innerWidth - 0.5) * wx : (0.27 + Math.sin(now * 0.7) * 0.02) * wx, ty2 = near ? (cy / innerHeight - 0.5) * wy : (0.1 + Math.sin(now * 0.9) * 0.02) * wy;
    hx += (clamp(tx, -wx * 0.42, wx * 0.42) - hx) * (1 - Math.exp(-dt * 7)); hy += (clamp(ty2, -wy * 0.2, wy * 0.36) - hy) * (1 - Math.exp(-dt * 7));
    glow += ((near ? 1 : 0) - glow) * Math.min(1, dt * 5);
    // the face looks at the mouse; without one it looks about by itself
    let gx = Math.sin(now * 0.6) * 0.22, gy = Math.sin(now * 0.43) * 0.15;
    if (near && aim) { const n = HEAD[here(t)] || [0.54, 0.36], m = inPic(cx, cy, ...aim); gx = clamp((m[0] - n[0]) / 0.42, -1, 1); gy = clamp((m[1] - n[1] + 0.12) / 0.5, -1, 1); }
    lookX += (gx - lookX) * (1 - Math.exp(-dt * 6)); lookY += (gy - lookY) * (1 - Math.exp(-dt * 6));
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
      open ? drawShards(t - END) : scene(t);
      nEl.textContent = String(Math.round(clamp(t / END) * 100)).padStart(2, "0");
      if (t >= TOTAL) { topSince = performance.now(); return finish(); }
    } catch (e) { console.error(e); return finish(); }
    wake2();
  }
  const wake2 = () => { raf = requestAnimationFrame(frame); };
  wake();
})();
