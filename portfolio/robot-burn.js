/* The chat box burns when the light from both his hands is held on it: the spot grows hot, catches fire, and the fire eats its way through the box from there.
   Then it is gone, until you show a finger heart (robot-hands.js): the box builds itself again, with everything that was typed or said.
   ROBOT_BURN(boot, sound) gives step(dt, now, points): where the light falls now, in pixels of the window; called for every picture by preloader.js. back(): the finger heart */
window.ROBOT_BURN = (boot, sound) => {
  const HEAT = 0.5, LAST = 4.6, BUILD = 0.9;           // seconds: until it catches, until all has burned, and how long it takes to come back
  const rr = (a, b) => a + Math.random() * (b - a), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k;
  const cv = document.createElement("canvas"), g = cv.getContext("2d"); cv.className = "burn"; cv.setAttribute("aria-hidden", "true"); cv.hidden = true; boot.append(cv);
  const PAD = [70, 190, 70, 44];                                 // room round the box for the flames: left, above, right, below
  let state = "whole", heat = 0, spot = null, r = 0, far = 1, turn = [0, 0, 0], since = 0, bits = [], last = "", box = null, spare = 0, asked = false;
  const dot = (stops) => { const c = document.createElement("canvas"); c.width = c.height = 64; const d = c.getContext("2d"), f = d.createRadialGradient(32, 32, 0, 32, 32, 32); stops.forEach(([k, s]) => f.addColorStop(k, s)); d.fillStyle = f; d.fillRect(0, 0, 64, 64); return c; };
  let art = null; const paint = () => (art = art || {
    hot: dot([[0, "rgba(255,246,205,.95)"], [0.3, "rgba(255,196,84,.6)"], [0.65, "rgba(255,120,24,.2)"], [1, "rgba(255,80,0,0)"]]), warm: dot([[0, "rgba(255,166,58,.85)"], [0.4, "rgba(255,98,18,.42)"], [1, "rgba(200,30,0,0)"]]), red: dot([[0, "rgba(232,74,16,.6)"], [0.5, "rgba(170,30,6,.24)"], [1, "rgba(120,10,0,0)"]]),
    smoke: dot([[0, "rgba(92,94,100,.34)"], [0.5, "rgba(76,78,84,.16)"], [1, "rgba(60,62,68,0)"]]), light: dot([[0, "rgba(255,255,255,1)"], [0.2, "rgba(225,244,255,.85)"], [0.5, "rgba(130,200,255,.3)"], [1, "rgba(70,140,255,0)"]]) });
  // the edge of the hole, never round: how far it is in each direction
  const reach = (a) => r * (1 + 0.15 * Math.sin(3 * a + turn[0]) + 0.09 * Math.sin(7 * a + turn[1]) + 0.05 * Math.sin(17 * a + turn[2])) + (r > 4 ? 2.5 * Math.sin(41 * a + turn[1]) : 0);
  const N = 168, edge = () => Array.from({ length: N }, (_, i) => { const a = i / N * Math.PI * 2, d = Math.max(0, reach(a)); return [spot.x + Math.cos(a) * d, spot.y + Math.sin(a) * d]; });
  const line = (pts, dx = 0, dy = 0) => pts.map(([x, y], i) => (i ? "L" : "M") + (x - dx).toFixed(1) + " " + (y - dy).toFixed(1)).join("") + "Z";
  const clip = (s) => { if (s !== last) { last = s; box.style.clipPath = s; } };
  // the parts that can burn: the messages in view, the line below them, the bar
  function parts() {
    const out = [], log = box.querySelector(".talk__log"), see = log && log.getBoundingClientRect();
    if (log) for (const c of log.children) { const q = c.getBoundingClientRect(), top = Math.max(q.top, see.top), low = Math.min(q.bottom, see.bottom); if (low - top > 2) out.push([q.left, top, q.width, low - top, 14]); }
    const bar = box.querySelector(".talk__bar"); if (bar) { const q = bar.getBoundingClientRect(); out.push([q.left, q.top, q.width, q.height, 26]); } return out;
  }
  function step(dt, now, points) {
    if (!box) box = boot.querySelector(".talk"); if (!box || !boot.classList.contains("talks")) return; if (state === "whole" && !box.classList.contains("box")) return;      // there is only a chat box to burn when you have asked for it
    if (state === "whole" && !points.length && heat <= 0 && cv.hidden) return;
    const b = box.getBoundingClientRect(), at = points.find((p) => p.x > b.left - 10 && p.x < b.right + 10 && p.y > b.top - 8 && p.y < b.bottom + 10);
    if (state === "whole" && !at && heat <= 0 && !bits.length) { if (!cv.hidden) cv.hidden = true; return; }
    paint(); const list = parts(), inside = (x, y) => list.some((q) => x > q[0] && x < q[0] + q[2] && y > q[1] && y < q[1] + q[3]);
    if (state === "whole") {
      if (at) { heat += dt / HEAT; if (!spot) spot = { x: at.x, y: at.y }; const k = 1 - Math.exp(-dt * 12); spot.x = mix(spot.x, clamp(at.x, b.left + 6, b.right - 6), k); spot.y = mix(spot.y, clamp(at.y, b.top + 6, b.bottom - 6), k); if (Math.random() < dt * 30) sound.crack(); } else heat -= dt / 0.8;
      if (heat <= 0) { heat = 0; spot = null; }
      if (heat >= 1) { state = "burns"; r = 3; turn = [rr(0, 6), rr(0, 6), rr(0, 6)]; far = Math.max(...[[b.left, b.top], [b.right, b.top], [b.left, b.bottom], [b.right, b.bottom]].map(([x, y]) => Math.hypot(x - spot.x, y - spot.y))) / 0.7; since = 0; box.style.pointerEvents = "none"; if (box.contains(document.activeElement)) document.activeElement.blur(); sound.catch(); }
    }
    let rim = null;
    if (state === "burns") {
      since += dt; r = 3 + far * Math.pow(since / LAST, 1.35) * (at ? 1.12 : 1); turn[0] += dt * 0.5; turn[1] -= dt * 0.8; turn[2] += dt * 1.1; rim = edge(); sound.burn(dt);
      clip(`path(evenodd, "M-20 -20H${(b.width + 20).toFixed(0)}V${(b.height + 20).toFixed(0)}H-20Z${line(rim, b.left, b.top)}")`);
      const live = rim.filter(([x, y]) => inside(x, y)); spare += dt * Math.min(230, 40 + live.length * 6);
      for (; live.length && spare > 1; spare--) { const [x, y] = live[Math.floor(Math.random() * live.length)], big = Math.random(); bits.push(big < 0.78 ? { k: 0, x: x + rr(-5, 5), y: y + rr(-3, 5), vx: rr(-10, 10), vy: rr(-120, -45), at: 0, life: rr(0.28, 0.75), s: rr(9, 23) } : big < 0.88 ? { k: 1, x, y: y - 10, vx: rr(-10, 14), vy: rr(-75, -40), at: 0, life: rr(1.2, 2.4), s: rr(16, 30) } : { k: 2, x, y, vx: rr(-45, 45), vy: rr(-190, -60), at: 0, life: rr(0.7, 1.8), s: rr(0.8, 2) }); }
      if (since > 0.5 && !live.length && r > far * 0.5) { state = "gone"; since = 0; box.style.visibility = "hidden"; sound.end(); }
    } else if (state === "gone") { since += dt; if (asked) { asked = false; state = "builds"; since = 0; box.style.visibility = ""; sound.back(); } }
    else if (state === "builds") { since += dt; const k = clamp(since / BUILD); clip(`inset(-20px ${((1 - k) * 100).toFixed(1)}% -20px -20px)`); if (k >= 1) { state = "whole"; heat = 0; spot = null; r = 0; clip(""); box.style.pointerEvents = ""; } }
    draw(dt, now, b, list, rim, at);
  }
  function draw(dt, now, b, list, rim, at) {
    const x0 = Math.floor(b.left - PAD[0]), y0 = Math.floor(b.top - PAD[1]), w = Math.ceil(b.width + PAD[0] + PAD[2]), h = Math.ceil(b.height + PAD[1] + PAD[3]), d = Math.min(devicePixelRatio || 1, 1.5);
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); cv.style.width = w + "px"; cv.style.height = h + "px"; } cv.style.left = x0 + "px"; cv.style.top = y0 + "px"; cv.hidden = false;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(d, 0, 0, d, -x0 * d, -y0 * d);
    const put = (img, x, y, s, a, tall = 1) => { g.globalAlpha = clamp(a); g.drawImage(img, x - s, y - s * tall, s * 2, s * 2 * tall); }, only = () => { g.beginPath(); for (const q of list) { if (g.roundRect) g.roundRect(q[0], q[1], q[2], q[3], q[4]); else g.rect(q[0], q[1], q[2], q[3]); } g.clip(); };
    if (state === "whole" && spot) {                              // the spot blackens and begins to glow
      g.save(); only(); const s = 14 + 40 * heat, c = g.createRadialGradient(spot.x, spot.y, 0, spot.x, spot.y, s); c.addColorStop(0, `rgba(12,5,2,${0.95 * heat})`); c.addColorStop(0.55, `rgba(30,12,4,${0.7 * heat})`); c.addColorStop(1, "rgba(30,12,4,0)"); g.globalAlpha = 1; g.fillStyle = c; g.fillRect(spot.x - s, spot.y - s, s * 2, s * 2); g.globalCompositeOperation = "lighter"; put(art.warm, spot.x, spot.y, s, heat); g.restore();
      if (Math.random() < dt * 40 * heat) bits.push({ k: Math.random() < 0.5 ? 1 : 2, x: spot.x, y: spot.y, vx: rr(-50, 50), vy: rr(-130, -40), at: 0, life: rr(0.5, 1.2), s: Math.random() < 0.5 ? 2 : 14 });
      for (const q of bits) if (q.k === 2 && q.s > 3) q.s = 1.6;
    }
    if (rim) {                                                    // black where it is burned, then the glowing edge
      g.save(); only(); const p = new Path2D(line(rim)); g.lineJoin = "round"; g.globalAlpha = 1;
      for (const [wide, tone] of [[46, "rgba(14,7,4,.35)"], [30, "rgba(10,5,3,.6)"], [17, "rgba(6,3,2,.9)"]]) { g.lineWidth = wide; g.strokeStyle = tone; g.stroke(p); }
      g.globalCompositeOperation = "destination-out"; g.fillStyle = "#000"; g.fill(p); g.globalCompositeOperation = "lighter"; const f = 0.8 + 0.2 * Math.sin(now * 23) * Math.sin(now * 13);
      for (const [wide, tone] of [[11, `rgba(255,70,10,${0.35 * f})`], [5, `rgba(255,140,40,${0.8 * f})`], [1.8, "rgba(255,232,170,.95)"]]) { g.lineWidth = wide; g.strokeStyle = tone; g.stroke(p); } g.restore();
    }
    for (const k of [1, 0, 2]) { g.globalCompositeOperation = k === 1 ? "source-over" : "lighter"; for (const q of bits) { if (q.k !== k) continue; const a = q.at / q.life; if (k === 0) put(a < 0.3 ? art.hot : a < 0.65 ? art.warm : art.red, q.x, q.y, q.s * (1 - 0.7 * a), 0.85 * (1 - a * a), 1.7); else if (k === 1) put(art.smoke, q.x, q.y, q.s * (1 + 1.6 * a), Math.sin(Math.PI * Math.min(1, a * 1.1 + 0.05)) * 0.9); else { g.globalAlpha = 1 - a; g.fillStyle = a < 0.4 ? "#ffe2a0" : "#ff8a30"; g.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s); } } }
    for (const q of bits) { q.at += dt; q.x += (q.vx + (q.k ? 18 * Math.sin(now * 3 + q.y * 0.03) : 0)) * dt; q.y += q.vy * dt; if (q.k === 2) q.vy += 60 * dt; } bits = bits.filter((q) => q.at < q.life);
    if (at && state !== "gone") { g.globalCompositeOperation = "lighter"; const s = 34 * (0.92 + 0.08 * Math.sin(now * 37)); put(art.light, at.x, at.y, s * 1.8, 0.5); put(art.light, at.x, at.y, s, 1); }      // his light, seen on the box and not behind it
    if (state === "builds") { const x = b.left + b.width * clamp(since / BUILD); g.save(); only(); g.globalCompositeOperation = "lighter"; const c = g.createLinearGradient(x - 60, 0, x + 6, 0); c.addColorStop(0, "rgba(90,230,235,0)"); c.addColorStop(0.9, "rgba(140,245,250,.6)"); c.addColorStop(1, "rgba(255,255,255,.95)"); g.globalAlpha = 1; g.fillStyle = c; g.fillRect(x - 60, b.top, 66, b.height); g.restore(); }
    g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  }
  return { step, state: () => state, back() { if (state !== "gone") return false; return (asked = true); } };
};
