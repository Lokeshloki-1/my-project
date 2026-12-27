/* LUSY, the second assistant: one AI for the whole business, told as a short film. Iron Man goes and the screen is black.
   1. Close to one card of dark glass; the camera draws back, and the parts of a business hang there, grey and each on its own. A light follows your finger over them.   2. In the middle a spark catches fire: the first colour.
   3. It reaches out to one part after another; each turns over from grey to orange, falls into place and begins to work. Touch one, and it is that one's turn.
   4. All are joined: they circle it as one.   5. They are drawn in, and what they were made of closes into a turning globe.   6. It becomes her glass ball.
   Then she says hello. The next time, and when she is called with a question, only the end is shown. She moves with her voice.
   robot-voice.js listens for her name and answers; this file only draws. The moving ball is lusy/orb.mp4; without it a drawn one is shown. */
window.ROBOT_LUSY = (() => {
  const boot = document.getElementById("boot"), el = document.createElement("div"); el.className = "ai"; el.hidden = true;
  const words = (line) => line.split(" ").map((w, i) => `<span style="--n:${i}">${w}</span>`).join(" ");
  el.innerHTML = '<div class="ai__bg" aria-hidden="true"><i></i><i></i><i></i></div><canvas class="ai__net" aria-hidden="true"></canvas><canvas class="ai__net" aria-hidden="true"></canvas><div class="ai__in" role="img" aria-label="Lusy"><i class="ai__glow"></i><i class="ai__wave"></i><i class="ai__wave"></i><i class="ai__wave"></i><p class="ai__say" aria-hidden="true">' + words("Your business has many parts.") + '</p><p class="ai__say ai__say--b" aria-hidden="true">' + words("Imagine one AI for all of it.") + '</p><div class="ai__ball"><video muted loop playsinline preload="none" disablepictureinpicture aria-hidden="true"></video></div></div><p class="ai__name" aria-hidden="true">' + [..."LUSY"].map((c, i) => `<span style="--n:${i}">${c}</span>`).join("") + '</p><p class="ai__tag">One AI. Your whole business.</p><p class="ai__s" role="status"></p>';
  boot.append(el); const video = el.querySelector("video"), note = el.querySelector(".ai__s"), [dust, net] = el.querySelectorAll(".ai__net"), seat = el.querySelector(".ai__in"), still = matchMedia("(prefers-reduced-motion: reduce)");
  let on = false, v = 0, raf = 0, gone = 0, ready = false, born = 0, ink = null, seen = false;
  video.muted = true; video.addEventListener("error", () => el.classList.add("plain"));
  const play = () => { if (!on || document.hidden || still.matches) video.pause(); else video.play().catch(() => {}); };
  document.addEventListener("visibilitychange", play); still.addEventListener("change", play); addEventListener("click", () => { if (on && video.paused) play(); });
  // fetched and made ready beforehand, so that she comes at once
  function load() { if (ready) return; ready = true; video.poster = "lusy/orb.jpg"; video.src = "lusy/orb.mp4"; video.preload = "auto"; video.load(); try { ink = network(); } catch (_) { ink = null; } }

  /* ---------- how she comes in, in seconds ---------- */
  const NAMES = ["Sales", "Finance", "HR", "Marketing", "Support", "Stock", "Projects", "Reports"], N = NAMES.length, TURN = [0, 4, 6, 2, 1, 5, 7, 3];      // in which order they are joined
  const SPARK = 3.35, HIT = 4.2, JOINED = 6.75, DRAW = 8.2, GLOBE = 9.35, BALL = 10.3, DONE = BALL + 0.45, DOTS = 4200, plan = NAMES.map((_, i) => HIT + 2.35 * (TURN.indexOf(i) / N) ** 0.75), BEAM = 0.2; let hit = [...plan];
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, out = (x) => 1 - (1 - clamp(x)) ** 3, spring = (x) => (x <= 0 ? 0 : 1 - Math.exp(-6.5 * x) * Math.cos(9 * x)), any = (n) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); }, bump = (x, w) => Math.exp(-((x / w) ** 2));
  // grey while on its own, orange once it is joined
  const ink3 = (on, k, white = 0) => `rgba(${Math.round(mix(mix(128, 255, on), 255, white))},${Math.round(mix(mix(138, 128, on), 236, white))},${Math.round(mix(mix(152, 36, on), 214, white))},${clamp(k).toFixed(3)})`;

  // your finger or mouse: the light goes with it, and a card that is touched wakes up at once
  const hand = { x: 0, y: 0, k: 0, on: false, taps: [], poked: NAMES.map(() => -9), cards: [] };
  addEventListener("pointermove", (e) => { hand.x = e.clientX; hand.y = e.clientY; hand.on = true; }, { passive: true }); addEventListener("pointerout", (e) => { if (!e.relatedTarget && e.pointerType === "mouse") hand.on = false; }); for (const n of ["pointerup", "pointercancel"]) addEventListener(n, (e) => { if (e.pointerType !== "mouse") hand.on = false; });
  addEventListener("pointerdown", (e) => {
    hand.x = e.clientX; hand.y = e.clientY; hand.on = true; if (!born) return; const t = (performance.now() - born) / 1000; hand.taps.push([e.clientX, e.clientY, t]); if (hand.taps.length > 6) hand.taps.shift();
    let best = -1, near = 1; hand.cards.forEach((q, i) => { const d = Math.max(Math.abs(e.clientX - q.x) / (q.w * 0.62), Math.abs(e.clientY - q.y) / (q.h * 0.68)); if (d < near) { near = d; best = i; } }); if (best < 0) return;
    hand.poked[best] = t; if (t > SPARK + 0.45 && t < hit[best] - BEAM) hit[best] = t + BEAM;
  }, { passive: true });

  // the dots of light: each belongs to one part, flies to it, is drawn into the middle and takes its place on the globe
  function network() {
    const gl = dust.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" }), paper = net.getContext("2d"), sharp = [], soft = []; let made = "", c = paper; if (!gl || !c) return null;
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }, prog = gl.createProgram();
    gl.attachShader(prog, make(gl.VERTEX_SHADER, `precision highp float; attribute vec4 a; attribute vec3 b;      // a: random, and which part; b: its place on the globe
      uniform vec2 size, mid, card; uniform vec3 part[${N}]; uniform float t, big, dot; varying float glow; varying float warm; varying float on;
      float soft(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
      void main() {
        vec3 home = vec3(0.); for (int i = 0; i < ${N}; i++) if (abs(float(i) - a.w) < .5) home = part[i]; on = home.z;
        float ang = a.x * 6.2832 + t * (.25 + a.y * .5) * (1. + 2. * on), r = mix(1.1 + 2.2 * a.z * a.y, .75 + .45 * a.z, on);              // a loose cloud round its part, closer once it is joined
        vec2 cloud = home.xy + card * r * vec2(cos(ang), sin(ang));
        vec2 far = mid + (cloud - mid) * (1.7 + 1.5 * a.z) + vec2(a.x - .5, a.y - .5) * size * .9;
        float come = soft((t - 1. - a.w * .09 - a.z * .6) / 1.6); vec2 p = mix(far, cloud, come);
        float go = soft((t - ${DRAW.toFixed(2)} - a.w * .04 - a.x * .5) / .85), turn = go * (1. - go) * 3.4;                       // the way in is a spiral
        float spin = t * 2.4 + 9. * pow(1. - soft((t - ${DRAW.toFixed(2)}) / 1.9), 2.); vec3 g = vec3(b.x * cos(spin) + b.z * sin(spin), b.y, b.z * cos(spin) - b.x * sin(spin)); float tip = .42; g = vec3(g.x, g.y * cos(tip) - g.z * sin(tip), g.z * cos(tip) + g.y * sin(tip));
        float close = soft((t - ${GLOBE.toFixed(2)}) / .8), swell = mix(1.75, 1., close) * (1. + .1 * sin(b.y * 9. - t * 11.) * (1. - close)); vec2 seat = mid + g.xy * big * swell / (1. - g.z * .16);
        vec2 way = p - mid; float s = sin(turn), k = cos(turn); way = vec2(way.x * k - way.y * s, way.x * s + way.y * k); p = mix(mid + way, seat, go);
        float front = mix(1., .3 + .7 * smoothstep(-.7, .9, g.z), go), scan = go * exp(-pow((b.y - 1.5 + 3. * fract((t - ${GLOBE.toFixed(2)}) * 1.2)) * 7., 2.));
        glow = come * mix(mix(.22, .55, on), 1., go) * front * (.35 + .5 * a.y + .6 * go * (1. - go) * 4. * .5) + scan * .9; glow *= 1. - soft((t - ${BALL.toFixed(2)} + .1) / .4); warm = clamp(a.z * .7 + scan + go * .15, 0., 1.);
        gl_Position = vec4(p / size * 2. - 1., 0., 1.); gl_Position.y *= -1.; gl_PointSize = dot * (1.3 + 1.7 * a.z * a.z + 1.2 * go * max(g.z, 0.) + 1.5 * scan);
      }`));
    gl.attachShader(prog, make(gl.FRAGMENT_SHADER, "precision mediump float; varying float glow; varying float warm; varying float on; void main() { vec2 q = gl_PointCoord - .5; float d = dot(q, q) * 4.; if (d > 1.) discard; float k = (1. - d) * (1. - d) * glow; gl_FragColor = vec4(mix(vec3(.42, .47, .55), mix(vec3(1., .3, .03), vec3(1., .74, .4), warm), on) * k, k * .6); }"));
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null; gl.useProgram(prog);
    const data = new Float32Array(DOTS * 7); for (let i = 0; i < DOTS; i++) { const y = 1 - 2 * (i + 0.5) / DOTS, r = Math.sqrt(1 - y * y), f = i * 2.39996; data.set([Math.random(), Math.random(), Math.random(), i % N, Math.cos(f) * r, y, Math.sin(f) * r], i * 7); }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); for (const [n, k, at] of [["a", 4, 0], ["b", 3, 16]]) { const l = gl.getAttribLocation(prog, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, k, gl.FLOAT, false, 28, at); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
    const U = {}; for (const n of ["size", "mid", "part", "t", "big", "dot", "card"]) U[n] = gl.getUniformLocation(prog, n); const at = new Float32Array(N * 3);
    // one soft light, drawn once and used everywhere
    const lamp = document.createElement("canvas"); lamp.width = lamp.height = 128; { const l = lamp.getContext("2d"), g = l.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,214,160,1)"); g.addColorStop(0.14, "rgba(255,140,40,.75)"); g.addColorStop(0.42, "rgba(255,84,6,.24)"); g.addColorStop(1, "rgba(255,70,0,0)"); l.fillStyle = g; l.fillRect(0, 0, 128, 128); }
    const lit = document.createElement("canvas"); lit.width = lit.height = 128; { const l = lit.getContext("2d"), g = l.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(0.3, "rgba(226,234,248,.36)"); g.addColorStop(1, "rgba(200,212,235,0)"); l.fillStyle = g; l.fillRect(0, 0, 128, 128); }
    const light = (x, y, r, k) => { if (k <= 0.004 || r <= 0) return; c.globalAlpha = Math.min(1, k); c.drawImage(lamp, x - r, y - r, r * 2, r * 2); c.globalAlpha = 1; };
    return {
      get lost() { return gl.isContextLost(); },
      clear() { gl.clear(gl.COLOR_BUFFER_BIT); c.clearRect(0, 0, net.width, net.height); },
      // everything is worked out from the time alone, so a slow device drops pictures but never lags behind her voice
      draw(t) {
        const w = net.clientWidth, h = net.clientHeight; if (!w || !h) return; const s = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2e6 / (w * h))), W = Math.round(w * s), H = Math.round(h * s); if (net.width !== W || net.height !== H) { net.width = dust.width = W; net.height = dust.height = H; }
        const box = seat.getBoundingClientRect(), all = net.getBoundingClientRect(), mx = box.left + box.width / 2 - all.left, my = box.top + box.height / 2 - all.top, big = box.width * 0.4;
        const card = clamp(Math.min(w, h) * 0.056, 20, 44), cw = card * 3.1, ch = card * 2.25, rx = Math.min(w / 2 - cw / 2 - 12, h * 0.74), ry = Math.max(ch, Math.min(my - ch / 2 - 12, h - my - ch / 2 - 14, w * 0.72)), text = clamp(card * 0.4, 10, 17), small = Math.min(w, h);
        // where each part is: adrift; on its place in the ring; then circling in depth; then drawn in
        const round = t > JOINED ? 0.95 * (t - JOINED) ** 2 : 0, deep = ease((t - JOINED + 0.05) / 0.8), shake = NAMES.reduce((n, _, i) => n + (t > hit[i] ? Math.exp(-(t - hit[i]) * 13) : 0), 0) * Math.sin(t * 90) * 2.2;
        // the camera: at first right before one card, then slowly back until all are seen; it leans a little to where your finger is
        const back = clamp((t - 0.25) / 2.3), pull = 1 - (1 - back * back * (3 - 2 * back)) ** 1.6, spot = (i, q) => { const a = -Math.PI / 2 + (i + 0.5) / N * Math.PI * 2; return [Math.cos(a) * rx * (0.86 + 0.14 * any(i)) + small * 0.022 * Math.sin(q * 0.8 + i * 2), Math.sin(a) * ry * (0.8 + 0.1 * any(i + 9)) + small * 0.02 * Math.cos(q * 0.7 + i * 3)]; }, zoom = Math.min(3.9, w * 0.62 / cw) ** (1 - pull) * (1 + 0.05 * (1 - clamp((t - 2.5) / 1.6))), eye = spot(0, t).map((v) => v * (1 - pull / zoom ** (0.7 + 0.6 * (1 + (any(2) - 0.5) * 0.5))));
        hand.k += ((hand.on ? 1 : 0) - hand.k) * 0.12; const tour = [mx + Math.cos(t * 0.95 - 1.9) * rx * 0.95, my + Math.sin(t * 1.25 - 1.5) * ry * 0.8], glow = [mix(mix(mx - cw * 2.6 + cw * 5 * ease(t / 1.7), tour[0], pull), hand.x - all.left, hand.k), mix(mix(my - ch * 0.9, tour[1], pull), hand.y - all.top, hand.k)], aim = [clamp((glow[0] - mx) / rx, -1.2, 1.2), clamp((glow[1] - my) / ry, -1.2, 1.2)];
        const parts = NAMES.map((_, i) => {
          const a = -Math.PI / 2 + (i + 0.5) / N * Math.PI * 2, on = clamp((t - hit[i]) / 0.42), set = spring((t - hit[i]) / 0.75), go = clamp((t - DRAW - ((i * 3) % N) * 0.045) / 0.95), k = 1 - go * go * (3 - 2 * go), come = 1;
          const far = 1 + (any(i + 2) - 0.5) * 0.5 * (1 - set), b = a + round, loose = spot(i, t).map((v, q) => (v - eye[q]) * zoom ** (0.7 + 0.6 * far) - aim[q] * small * (q ? 0.025 : 0.05) * far);
          const X = Math.cos(b) * rx * mix(1, 0.94, deep), depth = Math.sin(b) * deep, Y = Math.sin(b) * ry * mix(1, 0.4, deep), size = mix(1, 1 + 0.36 * depth, deep) * mix(0.12, 1, k);
          return { x: mx + mix(mix(loose[0], X - aim[0] * card * 0.22 * (1 + depth) * clamp(k * 2), set), 0, 1 - k), y: my + mix(mix(loose[1], Y - aim[1] * card * 0.16 * (1 + depth) * clamp(k * 2), set), 0, 1 - k), tilt: (any(i + 4) - 0.5) * 0.2 * (1 - set) * pull + 0.02 * Math.sin(t + i) * (1 - on), flip: on > 0 && on < 1 ? Math.cos(Math.PI * ease(on)) : 1, on: ease((on - 0.45) * 4), work: clamp((t - hit[i] - 0.3) / 0.8), size: size * mix(zoom ** (0.7 + 0.6 * far), 1, set) * (1 + 0.1 * bump(t - hand.poked[i] - 0.12, 0.14)) * (1 + 0.16 * bump(t - hit[i] - 0.05, 0.12)), blur: clamp((i ? 1.15 * (1 - ease((t - 0.7 - 0.09 * i) / 1.7)) : 0.55 * (1 - ease(t / 0.8))) + 0.5 * Math.abs(far - 1) * 2 * (1 - ease((t - SPARK) / 0.4))) * (1 - set), see: ease((t - (i ? 0.45 : 0.05)) / 0.8) * clamp(k * 5) * mix(1, 0.62 + 0.38 * (depth * 0.5 + 0.5), deep), depth, go, k, since: t - hit[i] };
        });
        hand.cards = parts.map((p) => ({ x: p.x + all.left, y: p.y + all.top, w: cw * p.size, h: ch * p.size })); const ranks = NAMES.map((_, i) => i).sort((a, b) => hit[a] - hit[b]);
        parts.forEach((p, i) => at.set([p.x, p.y, p.on], i * 3));
        gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(U.size, w, h); gl.uniform2f(U.mid, mx, my); gl.uniform3fv(U.part, at); gl.uniform1f(U.t, t); gl.uniform1f(U.big, big); gl.uniform2f(U.card, cw * 0.62, ch * 0.7); gl.uniform1f(U.dot, s * clamp(small / 420, 1, 1.9)); gl.drawArrays(gl.POINTS, 0, DOTS);

        c.setTransform(s, 0, 0, s, shake * s, 0); c.clearRect(-9, 0, w + 18, h); c.globalCompositeOperation = "lighter"; c.lineCap = c.lineJoin = "round"; const leave = 1 - ease((t - BALL + 0.15) / 0.4), live = ease((t - SPARK) / 0.5), joined = parts.reduce((n, p) => n + p.on, 0) / N, taken = parts.reduce((n, p) => n + ease(p.go * 1.25 - 0.25), 0) / N;

        // the floor: a net of light that spreads from under the core and runs towards you
        const floor = ease((t - SPARK - 0.4) / 2.2) * (1 - ease((t - GLOBE - 0.3) / 0.7)); if (floor > 0) {
          const top = my + Math.min(big * 0.75, (h - my) * 0.42), span = h - top, fade = c.createRadialGradient(mx, h, 0, mx, h, Math.max(w * 0.62 * floor, 1)); fade.addColorStop(0, `rgba(255,96,14,${0.34 * floor})`); fade.addColorStop(1, "rgba(255,80,0,0)"); c.strokeStyle = fade; c.lineWidth = 1; c.beginPath();
          for (let i = -14; i <= 14; i++) { c.moveTo(mx + i * w * 0.028, top); c.lineTo(mx + i * w * 0.17, h); } for (let i = 0; i < 9; i++) { const f = ((i + t * 0.9) % 9) / 9, y = top + span * f * f; c.moveTo(0, y); c.lineTo(w, y); } c.stroke();
        }
        // words, letter by letter
        const say = (words, x, y, size, from, to, colour, pull = 0) => { c.textAlign = "left"; c.textBaseline = "middle"; c.font = `600 ${size}px Inter, system-ui, sans-serif`; const gap = size * 0.02, all = [...words], wide = all.reduce((n, l) => n + c.measureText(l).width + gap, 0); let X = x - wide / 2; all.forEach((l, i) => { const f = out((t - from - i * 0.028) / 0.5), g = ease((t - to - (pull ? 0 : i * 0.012)) / 0.32), lw = c.measureText(l).width; if (f > 0 && g < 1) { c.save(); c.translate(mix(X, x, g * pull), mix(y + (1 - f) * size * 0.7, y, g)); if (pull) c.scale(1 - g * 0.9, 1 - g * 0.9); c.fillStyle = colour(f * (1 - g)); c.fillText(l, 0, 0); c.restore(); } X += lw + gap; }); c.textBaseline = "alphabetic"; };

        // the core: a spark, then a light that grows with every part it takes in
        const born = t > SPARK ? spring((t - SPARK) / 0.7) : 0, beat = NAMES.reduce((n, _, i) => n + bump(t - hit[i] + BEAM, 0.09), 0), seedY = my; light(mx, seedY, small * 0.9, bump(t - SPARK - 0.03, 0.1) * 0.6); const flare = (x, y, long, thin, k) => { if (k <= 0.004) return; c.globalAlpha = Math.min(1, k); c.drawImage(lamp, x - long, y - thin, long * 2, thin * 2); c.globalAlpha = 1; }; { const f = t - SPARK, k = f > -0.12 ? Math.exp(-Math.max(0, f) * 2.1) * ease((f + 0.12) / 0.12) : 0; flare(mx, my, w * 0.75 * out((f + 0.12) / 0.5), 5 + 16 * k, k); flare(mx, my, w * 0.4 * out((f + 0.12) / 0.4), 40 + 60 * k, k * 0.6); }
        light(mx, my, big * (0.2 + 0.16 * joined + 0.1 * beat + 1.15 * taken + 0.02 * Math.sin(t * 9)) * born, leave);
        for (let i = 0; i < 26; i++) { const f = (t - SPARK) / (0.7 + 0.5 * any(i)), a = any(i + 40) * 6.283; if (f <= 0 || f >= 1) continue; const r0 = big * (0.1 + 1.5 * any(i + 70)) * out(f), r1 = r0 + big * 0.16 * (1 - f); c.beginPath(); c.moveTo(mx + Math.cos(a) * r0, my + Math.sin(a) * r0); c.lineTo(mx + Math.cos(a) * r1, my + Math.sin(a) * r1); c.strokeStyle = ink3(1, 1 - f, 0.3); c.lineWidth = 1.6; c.stroke(); }
        const wave = (from, far, wide, k) => { const f = (t - from) / 0.85; if (f <= 0 || f >= 1) return; c.beginPath(); c.ellipse(mx, my, mix(big * 0.15, rx * far, out(f)), mix(big * 0.15, ry * far, out(f)), 0, 0, 7); c.strokeStyle = ink3(1, k * (1 - f), 0.2); c.lineWidth = wide; c.stroke(); }; wave(SPARK, 1.35, 1.6, 0.6);
        for (const [x, y, from] of hand.taps) { const f = (t - from) / 0.7; if (f > 0 && f < 1) { c.beginPath(); c.arc(x - all.left, y - all.top, card * (0.3 + 2.4 * out(f)), 0, 7); c.strokeStyle = ink3(live, 0.55 * (1 - f), 0.4); c.lineWidth = 1.5; c.stroke(); } } wave(JOINED, 1.25, 3, 0.85); wave(JOINED + 0.12, 1.1, 1.4, 0.5); wave(JOINED + 0.55, 0.9, 1.2, 0.4);

        // the instrument round it: one piece of the ring lights up for every part that is joined
        const dial = ease((t - SPARK - 0.25) / 0.5) * (1 - ease((t - GLOBE - 0.2) / 0.5)); if (dial > 0) {
          const R = big * 0.42 * mix(0.4, 1, out((t - SPARK - 0.25) / 0.7)) * (1 + 1.1 * taken), arc = (r, a, b, style, width) => { c.beginPath(); c.arc(mx, my, r, a, b); c.strokeStyle = style; c.lineWidth = width; c.stroke(); };
          for (let i = 0; i < N; i++) { const a = -Math.PI / 2 + i / N * 6.283 + 0.05 + round * 0.6, f = parts[ranks[i]].on; arc(R, a, a + 0.685, ink3(1, 0.14 * dial), 5); if (f > 0) arc(R, a, a + 0.685 * f, ink3(1, dial, 0.25 * f), 5); }
          for (let i = 0; i < 60; i++) { const a = i / 60 * 6.283 - t * 0.35, r = R * 1.2, l = i % 5 ? 4 : 8; c.beginPath(); c.moveTo(mx + Math.cos(a) * r, my + Math.sin(a) * r); c.lineTo(mx + Math.cos(a) * (r + l), my + Math.sin(a) * (r + l)); c.strokeStyle = ink3(1, (i % 5 ? 0.3 : 0.65) * dial); c.lineWidth = 1.2; c.stroke(); }
          for (let i = 0; i < 3; i++) { const a = i * 2.094 + t * 1.7; arc(R * 0.78, a, a + 1.1, ink3(1, 0.75 * dial, 0.2), 1.5); const b = -t * 1.1 + i * 2.094; arc(R * 1.42, b, b + 0.6, ink3(1, 0.5 * dial), 1.3); }
          const look = t * 2.6; c.beginPath(); c.moveTo(mx, my); c.arc(mx, my, R * 1.18, look, look + 0.5); c.closePath(); c.fillStyle = ink3(1, 0.1 * dial); c.fill();
        }

        // the lines: a beam shoots out to a part, then its work runs back along it
        const link = (p, i) => {
          const f = clamp((p.since + BEAM) / BEAM) * (1 - ease(p.go * 1.8)); if (f <= 0) return; const dx = p.x - mx, dy = p.y - my, L = Math.hypot(dx, dy) || 1, r0 = Math.min(L, big * 0.44), r1 = Math.max(r0, L - ch * 0.5 * p.size), bend = 0.15 * L * (i % 2 ? 1 : -1) * Math.min(1, 0.2 + p.since * 2) * Math.cos(Math.max(0, p.since) * 14) ** 2 * Math.exp(-Math.max(0, p.since) * 4) + 0.08 * L * (i % 2 ? 1 : -1), qx = mx + dx * 0.5 - dy / L * bend, qy = my + dy * 0.5 + dx / L * bend;
          const on = (u) => { const v = 1 - u; return [v * v * (mx + dx / L * r0) + 2 * v * u * qx + u * u * (mx + dx / L * r1), v * v * (my + dy / L * r0) + 2 * v * u * qy + u * u * (my + dy / L * r1)]; }, path = (a, b) => { c.beginPath(); for (let k = 0; k <= 18; k++) { const [X, Y] = on(mix(a, b, k / 18)); k ? c.lineTo(X, Y) : c.moveTo(X, Y); } }, fresh = Math.exp(-Math.max(0, p.since) * 5);
          path(0, f); c.strokeStyle = ink3(1, 0.18 * leave); c.lineWidth = 6 + 8 * fresh; c.stroke(); c.strokeStyle = ink3(1, (0.6 + 0.4 * fresh) * leave, 0.15 + 0.6 * fresh); c.lineWidth = 1.5 + 2 * fresh; c.stroke(); if (p.since < 0) { const [X, Y] = on(f); light(X, Y, 26, 1); }
          if (p.since > 0.35 && p.go <= 0) for (let k = 0; k < 3; k++) { const u = 1 - ((t * (1.1 + deep * 0.7) + k / 3 + i * 0.17) % 1), lit = ease((p.since - 0.35) / 0.3); path(u, Math.min(1, u + 0.1)); c.strokeStyle = ink3(1, 0.9 * lit, 0.6); c.lineWidth = 2.4; c.stroke(); const [X, Y] = on(u); light(X, Y, 10, lit); }
        };
        // what a part does: each has its own small moving picture, asleep until it is joined
        const work = (i, f, on, X, Y, A, B, see) => {
          const line = (k = 1, white = 0) => ink3(on, k * see, white), g = mix(0.34, 1, out(f)), pen = (k, l = 1.8, white = 0.1) => { c.strokeStyle = line(k, white); c.lineWidth = l; }, dotAt = (x, y, r, k = 1) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = line(k, 0.3); c.fill(); }, wob = on * Math.sin(t * 3 + i);
          if (i === 0) { for (let k = 0; k < 6; k++) { const H1 = B * (0.25 + 0.13 * k) * mix(0.4, 1, spring(f * 1.3 - k * 0.09)) * (1 + 0.07 * on * Math.sin(t * 4 + k)), bw = A / 6; c.fillStyle = line(0.45 + 0.1 * k, k === 5 ? 0.35 : 0); c.fillRect(X + k * bw + bw * 0.14, Y + B - H1, bw * 0.72, H1); } }
          else if (i === 1) { c.beginPath(); const y = (u) => Y + B * (0.85 - 0.75 * u * g) + B * 0.13 * Math.sin(u * 11 + on * t * 1.5) * (1 - u * 0.5); for (let k = 0; k <= 24; k++) { const u = k / 24; k ? c.lineTo(X + A * u, y(u)) : c.moveTo(X, y(0)); } pen(1); c.stroke(); c.lineTo(X + A, Y + B); c.lineTo(X, Y + B); c.closePath(); c.fillStyle = line(0.2); c.fill(); dotAt(X + A, y(1), 2.6 + wob); }
          else if (i === 2) { for (let k = 0; k < 4; k++) { const v = on ? spring(f * 1.4 - k * 0.16) : 0.8, x = X + A * (0.14 + 0.24 * k), r = B * 0.17 * Math.max(0, v); c.beginPath(); c.arc(x, Y + B * 0.3, r, 0, 7); c.moveTo(x - r * 1.7, Y + B * 0.95); c.arc(x, Y + B * 0.95, r * 1.7, Math.PI, 0); pen(k === Math.floor(t * 2) % 4 ? 1 : 0.6, 1.7, k === Math.floor(t * 2) % 4 ? 0.5 * on : 0); c.stroke(); } }
          else if (i === 3) { const x = X + A * 0.5, y = Y + B * 0.52; for (let k = 0; k < 3; k++) { const u = on ? (t * 0.8 + k / 3) % 1 : (k + 1) / 3; c.beginPath(); c.ellipse(x, y, A * 0.46 * u, B * 0.5 * u, 0, 0, 7); pen(on ? 1 - u : 0.4, 1.6); c.stroke(); } dotAt(x, y, B * 0.1 * (1 + 0.3 * wob)); }
          else if (i === 4) { for (let k = 0; k < 2; k++) { const v = clamp(on ? spring(f * 1.3 - k * 0.3) : 0.85, 0, 1.2), W1 = A * (k ? 0.62 : 0.7) * v, x = k ? X + A - W1 : X, y = Y + B * (0.02 + 0.52 * k), hh = B * 0.4; c.beginPath(); c.roundRect(x, y, Math.max(W1, 1), hh, hh * 0.45); c.fillStyle = line(k ? 0.55 : 0.22); c.fill(); for (let j = 0; j < 3; j++) if (v > 0.7) dotAt(x + W1 * (0.3 + 0.2 * j), y + hh * 0.5 - on * Math.max(0, Math.sin(t * 7 - j * 0.8 - k * 2)) * hh * 0.2, hh * 0.11); } }
          else if (i === 5) { const q = B * 0.44; for (let k = 0; k < 7; k++) { const row = k < 4 ? 0 : 1, col = row ? k - 4 + 0.5 : k, v = on ? out(f * 1.6 - k * 0.12) : 1, x = X + A / 2 + (col - 2) * q * 1.16, y = Y + B - (row + 1) * q * 1.08 - (1 - v) * B * 0.8; c.beginPath(); c.roundRect(x, y, q, q, 2); c.fillStyle = line(0.3 * v * (1 + 0.5 * on * Math.sin(t * 4 + k))); c.fill(); pen(0.85 * v, 1.2); c.stroke(); } }
          else if (i === 6) { for (let k = 0; k < 3; k++) { const y = Y + B * (0.16 + 0.34 * k), v = on ? clamp(f * 2 - k * 0.45) : 0, q = B * 0.2; c.beginPath(); c.roundRect(X, y - q / 2, q, q, 2); pen(0.7, 1.3); c.stroke(); c.beginPath(); c.moveTo(X + q * 1.8, y); c.lineTo(X + A, y); pen(0.22, 2.6); c.stroke(); if (v > 0) { c.beginPath(); c.moveTo(X + q * 1.8, y); c.lineTo(mix(X + q * 1.8, X + A * (1 - 0.13 * k), v), y); pen(0.95, 2.6); c.stroke(); c.beginPath(); c.moveTo(X + q * 0.2, y); c.lineTo(X + q * 0.45, y + q * 0.28); c.lineTo(X + q * 1.15, y - q * 0.6); pen(v, 1.8, 0.7); c.stroke(); } } }
          else { const r = B * 0.44, x = X + A * 0.27, y = Y + B * 0.52; [0.46, 0.3, 0.24].reduce((n, u, k) => { const a = -1.57 + n * 6.283 * g + on * t * 0.5; c.beginPath(); c.arc(x, y, r, a, a + u * 6.283 * g - 0.12); pen(1 - 0.28 * k, r * 0.42, k ? 0 : 0.2); c.lineCap = "butt"; c.stroke(); c.lineCap = "round"; return n + u; }, 0); for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(X + A * 0.62, Y + B * (0.2 + 0.32 * k)); c.lineTo(X + A * mix(0.7, 1 - 0.1 * k, g), Y + B * (0.2 + 0.32 * k)); pen(0.7 - 0.12 * k, 2.4); c.stroke(); } }
        };
        // the face of a card. While asleep it is dark glass, painted once sharp and once out of focus, and lit live
        const shape = () => { c.beginPath(); c.roundRect(-cw / 2, -ch / 2, cw, ch, card * 0.42); };
        const face = (i, on, f, see, flash) => {
          c.globalCompositeOperation = "source-over"; shape(); const skin = c.createLinearGradient(-cw / 2, -ch / 2, cw * 0.3, ch / 2); if (on > 0.5) { skin.addColorStop(0, `rgba(78,29,6,${0.94 * see})`); skin.addColorStop(0.5, `rgba(34,12,2,${0.94 * see})`); skin.addColorStop(1, `rgba(13,5,1,${0.94 * see})`); } else { skin.addColorStop(0, `rgba(52,55,62,${0.96 * see})`); skin.addColorStop(0.5, `rgba(27,29,33,${0.96 * see})`); skin.addColorStop(1, `rgba(13,14,16,${0.96 * see})`); } c.fillStyle = skin; c.fill();
          const edge = c.createLinearGradient(0, -ch / 2, 0, ch / 2); edge.addColorStop(0, on > 0.5 ? `rgba(255,206,158,${0.95 * see})` : `rgba(255,255,255,${0.5 * see})`); edge.addColorStop(0.35, on > 0.5 ? `rgba(255,128,36,${0.6 * see})` : `rgba(255,255,255,${0.14 * see})`); edge.addColorStop(1, on > 0.5 ? `rgba(255,110,24,${0.35 * see})` : `rgba(255,255,255,${0.07 * see})`); c.strokeStyle = edge; c.lineWidth = 1.2 + 1.6 * flash; c.stroke();
          c.globalCompositeOperation = "lighter"; c.font = `600 ${text}px Inter, system-ui, sans-serif`; c.textAlign = "left"; c.fillStyle = on > 0.5 ? ink3(1, see, 0.85) : `rgba(236,238,243,${0.92 * see})`; c.fillText(NAMES[i], -cw / 2 + card * 0.36, -ch / 2 + card * 0.3 + text * 0.85); if (on > 0.5) { c.beginPath(); c.arc(cw / 2 - card * 0.45, -ch / 2 + card * 0.5, card * 0.09, 0, 7); c.fillStyle = ink3(1, see * (0.6 + 0.4 * Math.sin(t * 8 + i)), 0.5); c.fill(); }
          work(i, f, on, -cw / 2 + card * 0.38, -ch / 2 + card * 0.9, cw - card * 0.76, ch - card * 1.26, see);
        };
        const PAD = 1.36, size = cw + "/" + ch; if (made !== size) { made = size; const k = 720 / cw; NAMES.forEach((_, i) => {
          const a = sharp[i] = document.createElement("canvas"), b = soft[i] = document.createElement("canvas"); a.width = Math.round(cw * PAD * k); a.height = Math.round(ch * PAD * k); c = a.getContext("2d"); c.lineCap = c.lineJoin = "round"; c.setTransform(k, 0, 0, k, a.width / 2, a.height / 2); face(i, 0, 0, 1, 0);
          b.width = a.width >> 2; b.height = a.height >> 2; const g = b.getContext("2d"); g.filter = "blur(8px)"; g.drawImage(a, 0, 0, b.width, b.height); }); c = paper; }
        const plate = (p, i) => {
          const z = p.size; if (p.see <= 0.01 || z < 0.03 || Math.abs(p.x - mx) > w / 2 + cw * z || Math.abs(p.y - h / 2) > h / 2 + ch * z) return; const on = p.on, flash = bump(p.since, 0.13), poke = bump(t - hand.poked[i] - 0.1, 0.16); if (on > 0) light(p.x, p.y, cw * z * (0.95 + 0.7 * flash + 0.4 * poke), (0.3 + 0.6 * flash + 0.5 * poke) * p.see);
          c.save(); c.translate(p.x, p.y); c.rotate(p.tilt); c.transform(1, 0.035 * aim[1] * (1 - on), 0.05 * aim[0] * (1 - on), 1, 0, 0); c.scale(z * (Math.abs(p.flip) < 0.04 ? 0.04 : Math.abs(p.flip)), z);
          if (on > 0.5) face(i, on, p.work, p.see, flash);
          else {
            c.globalCompositeOperation = "source-over"; c.globalAlpha = p.see; if (p.blur < 0.98) c.drawImage(sharp[i], -cw * PAD / 2, -ch * PAD / 2, cw * PAD, ch * PAD); if (p.blur > 0.02) { c.globalAlpha = p.see * p.blur; c.drawImage(soft[i], -cw * PAD / 2, -ch * PAD / 2, cw * PAD, ch * PAD); } c.globalAlpha = 1;
            // the light on the glass, and the first warm light when the spark goes by
            c.globalCompositeOperation = "lighter"; const lx = (glow[0] - p.x) / z, ly = (glow[1] - p.y) / z, r = Math.max(cw * 1.05, small * 0.34 / z), near = Math.exp(-((Math.hypot(lx, ly) / (r * 1.2)) ** 2)) * p.see * (1 - 0.6 * p.blur), warm = bump(t - SPARK - 0.28 * Math.hypot(p.x - mx, p.y - my) / rx, 0.2) + 0.13 * live; shape(); c.save(); c.clip(); c.globalAlpha = clamp(0.42 * near); c.drawImage(lit, lx - r, ly - r, r * 2, r * 2); if (warm > 0.02) { const q = cw * 1.3; c.globalAlpha = clamp(warm * 0.6 * p.see); c.drawImage(lamp, (mx - p.x) / z * 0.22 - q, (my - p.y) / z * 0.22 - q, q * 2, q * 2); } c.restore(); c.globalAlpha = 1; shape(); c.strokeStyle = `rgba(255,255,255,${clamp(0.75 * near + 0.5 * poke)})`; c.lineWidth = 1.1 / Math.sqrt(z); c.stroke();
          }
          if (flash > 0.02) { c.globalCompositeOperation = "lighter"; shape(); c.fillStyle = `rgba(255,170,90,${0.42 * flash * p.see})`; c.fill(); } c.restore(); c.globalCompositeOperation = "lighter";
          if (p.since > 0 && p.since < 0.55) for (let k = 0; k < 12; k++) { const f = p.since / 0.55, a = (k + any(k + i * 13)) / 12 * 6.283, r = cw * (0.4 + (0.35 + 0.5 * any(k * 3 + i)) * out(f)); c.beginPath(); c.moveTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.75); c.lineTo(p.x + Math.cos(a) * (r + card * 0.5 * (1 - f)), p.y + Math.sin(a) * (r + card * 0.5 * (1 - f)) * 0.75); c.strokeStyle = ink3(1, 1 - f, 0.5); c.lineWidth = 1.7; c.stroke(); }
        };
        const order = parts.map((p, i) => [p, i]).sort((a, b) => a[0].depth - b[0].depth); order.forEach(([p, i]) => link(p, i)); if (deep > 0) { c.beginPath(); c.ellipse(mx, my, rx * 0.94 * (1 - taken), ry * 0.4 * (1 - taken), 0, 0, 7); c.strokeStyle = ink3(1, 0.3 * deep * (1 - taken)); c.lineWidth = 1.2; c.stroke(); } order.forEach(([p, i]) => plate(p, i));
        { const k = ease((t - SPARK - 0.75) / 0.4) * (1 - ease((t - JOINED + 1.1) / 0.4)); if (k > 0) { c.font = `500 ${clamp(small * 0.024, 12, 17)}px Inter, system-ui, sans-serif`; c.textAlign = "center"; c.fillStyle = `rgba(232,226,220,${0.8 * k})`; c.fillText("Touch a card to wake it", mx, my + big * 0.92); } }
        // all joined: said in words, while they circle
        const size2 = Math.min(clamp(small * 0.07, 22, 52), w * 0.066), line2 = Math.min(h - size2 * 0.9, my + ry * 0.4 + ch * 0.9 + size2 * 1.1); const long = (words, size) => { c.font = `600 ${size}px Inter, system-ui, sans-serif`; return [...words].reduce((n, l) => n + c.measureText(l).width + size * 0.02, 0); }, one = long("One AI.", size2), rest = long("Everything connected.", size2 * 0.62), space = size2 * 0.45, start = mx - (one + space + rest) / 2;
        say("One AI.", start + one / 2, line2, size2, JOINED + 0.1, DRAW + 0.1, (k) => ink3(1, k, 0.2)); say("Everything connected.", start + one + space + rest / 2, line2 + size2 * 0.09, size2 * 0.62, JOINED + 0.4, DRAW + 0.1, (k) => ink3(1, k, 0.9));

        // drawn in: streaks of light rush to the middle
        for (let i = 0; i < 46; i++) { const f = (t - DRAW - 0.1 - any(i) * 0.75) / 0.5; if (f <= 0 || f >= 1) continue; const a = any(i + 200) * 6.283, far = Math.max(w, h) * 0.62, r0 = far * (1 - f * f) + big * 0.3, r1 = Math.min(r0 + far * 0.24 * f, far * 1.1); c.beginPath(); c.moveTo(mx + Math.cos(a) * r0, my + Math.sin(a) * r0); c.lineTo(mx + Math.cos(a) * r1, my + Math.sin(a) * r1); c.strokeStyle = ink3(1, 0.7 * f * (1 - f) * 3, 0.3 * any(i + 5)); c.lineWidth = 1 + 1.4 * any(i + 8); c.stroke(); }
        // hoops turning round the globe in depth, each with a light running on it
        const hoop = ease((t - GLOBE + 0.45) / 0.5) * (1 - ease((t - BALL + 0.3) / 0.35)); if (hoop > 0) for (let i = 0; i < 4; i++) { const R = big * (1.28 + 0.16 * i) * mix(1.5, 1, out((t - GLOBE + 0.45) / 0.9)) * mix(0.72, 1, hoop), lean = i * 0.785 + t * 0.5, thin = Math.abs(Math.sin(t * 1.5 + i * 0.9)) * 0.85 + 0.08, a = t * (3 + i) + i; c.beginPath(); c.ellipse(mx, my, R, R * thin, lean, 0, 7); c.strokeStyle = ink3(1, 0.5 * hoop, 0.1 * i); c.lineWidth = 1.4; c.stroke(); c.beginPath(); c.ellipse(mx, my, R, R * thin, lean, a, a + 0.7); c.strokeStyle = ink3(1, hoop, 0.6); c.lineWidth = 2.6; c.stroke(); const X = Math.cos(a + 0.7) * R, Y = Math.sin(a + 0.7) * R * thin; light(mx + X * Math.cos(lean) - Y * Math.sin(lean), my + X * Math.sin(lean) + Y * Math.cos(lean), 16, hoop); }
        // the globe closes: a flash, and her ball is there
        const flash = bump(t - BALL + 0.02, 0.14); light(mx, my, big * 2.8, flash * 0.9); c.globalCompositeOperation = "source-over";
      },
    };
  }

  function step() {
    raf = on ? requestAnimationFrame(step) : 0; const T = window.ROBOT_TALK, now = T.now; v += (T.level() - v) * 0.25; el.style.setProperty("--v", v.toFixed(3));
    if (born) { const t = (performance.now() - born) / 1000; if (t > DONE) { born = 0; ink.clear(); el.classList.remove("coming"); } else ink.draw(t); }
    if (el.dataset.now !== now) el.dataset.now = now; const s = T.trouble; if (note.textContent !== s) note.textContent = s;
  }
  return {
    load, get on() { return on; },
    // gives back after how many milliseconds she is there and can speak
    show(asked) {
      if (on) return 0; on = true; load(); clearTimeout(gone); const whole = !!ink && !ink.lost && !still.matches, from = !whole ? 0 : asked ? DRAW - 0.3 : seen ? JOINED - 0.35 : 0; seen = seen || (whole && !asked); hit = [...plan]; hand.taps = []; hand.poked.fill(-9); hand.on = false; hand.k = 0; el.classList.toggle("first", whole && !from); el.classList.remove("off"); el.classList.toggle("coming", whole); el.style.setProperty("--in", (whole ? BALL - 0.12 - from : 0.1) + "s"); el.style.setProperty("--lit", (whole ? Math.max(0, SPARK - from) : 0.1) + "s"); el.hidden = true; void el.offsetWidth; el.hidden = false; born = whole ? performance.now() - from * 1000 : 0;
      try { video.currentTime = 0; } catch (_) {} play(); if (!raf) raf = requestAnimationFrame(step); return whole ? (BALL + 0.15 - from) * 1000 : 900;
    },
    hide(now) { if (!on) return; on = false; if (born) { born = 0; ink.clear(); } el.classList.add("off"); clearTimeout(gone); gone = setTimeout(() => { el.hidden = true; play(); }, now ? 0 : 700); },
  };
})();
