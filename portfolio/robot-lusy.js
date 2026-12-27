/* LUSY, the second assistant, in black and orange: one AI for the whole business. Iron Man goes, the screen is black, and she comes in:
   the parts of a business light up all round, a single core in the middle reaches out and joins them, draws them all into itself,
   and what they were made of closes into a turning globe of light, which becomes her glass ball. Then she says hello. She moves with her voice.
   robot-voice.js listens for her name and answers; this file only draws. The moving ball is lusy/orb.mp4; without it a drawn one is shown. */
window.ROBOT_LUSY = (() => {
  const boot = document.getElementById("boot"), el = document.createElement("div"); el.className = "ai"; el.hidden = true;
  el.innerHTML = '<div class="ai__bg" aria-hidden="true"><i></i><i></i><i></i></div><canvas class="ai__net" aria-hidden="true"></canvas><canvas class="ai__net" aria-hidden="true"></canvas><div class="ai__in" role="img" aria-label="Lusy"><i class="ai__glow"></i><i class="ai__wave"></i><i class="ai__wave"></i><i class="ai__wave"></i><div class="ai__ball"><video muted loop playsinline preload="none" disablepictureinpicture aria-hidden="true"></video></div></div><p class="ai__name" aria-hidden="true">' + [..."LUSY"].map((c, i) => `<span style="--n:${i}">${c}</span>`).join("") + '</p><p class="ai__tag">One AI. Your whole business.</p><p class="ai__s" role="status"></p>';
  boot.append(el); const video = el.querySelector("video"), note = el.querySelector(".ai__s"), [dust, net] = el.querySelectorAll(".ai__net"), seat = el.querySelector(".ai__in"), still = matchMedia("(prefers-reduced-motion: reduce)");
  let on = false, v = 0, raf = 0, gone = 0, ready = false, born = 0, ink = null;
  video.muted = true; video.addEventListener("error", () => el.classList.add("plain"));
  const play = () => { if (!on || document.hidden || still.matches) video.pause(); else video.play().catch(() => {}); };
  document.addEventListener("visibilitychange", play); still.addEventListener("change", play); addEventListener("click", () => { if (on && video.paused) play(); });
  // fetched and made ready beforehand, so that she comes at once
  function load() { if (ready) return; ready = true; video.poster = "lusy/orb.jpg"; video.src = "lusy/orb.mp4"; video.preload = "auto"; video.load(); try { ink = network(); } catch (_) { ink = null; } }

  /* ---------- how she comes in, in seconds ---------- */
  const PARTS = [
    ["Sales", "M4 20V13M10 20V9M16 20V5M3 20H21"], ["Finance", "M7 4H17M7 8.5H17M7 4C15 4 15 13 7 13L15 20"], ["HR", "M12 11a3.6 3.6 0 1 0 0-7.2a3.6 3.6 0 0 0 0 7.2M4.5 20.5c.6-9 14.4-9 15 0"], ["Marketing", "M12 20.5a8.5 8.5 0 1 0 0-17a8.5 8.5 0 0 0 0 17M12 16a4 4 0 1 0 0-8a4 4 0 0 0 0 8M12 12L20 4"],
    ["Support", "M4 5H20V16H11L7 20V16H4Z M8 10.5H8.1M12 10.5H12.1M16 10.5H16.1"], ["Stock", "M12 3L20 7.5V16.5L12 21L4 16.5V7.5ZM4 7.5L12 12L20 7.5M12 12V21"], ["Projects", "M4 6L6 8L9 4.5M12 6.5H20M4 12.5L6 14.5L9 11M12 13H20M4 19L6 21L9 17.5M12 19.5H20"], ["Reports", "M12 3.5V12H20.5A8.5 8.5 0 1 1 12 3.5M15.5 3.8A8.5 8.5 0 0 1 20.2 8.5H15.5Z"],
  ];
  const N = PARTS.length, LIGHT = 0.12, EACH = 0.08, JOIN = 0.86, JOINED = 1.5, DRAW = 2.25, GLOBE = 3.3, BALL = 4.1, DONE = BALL + 0.45, DOTS = 3600;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, out = (x) => 1 - (1 - clamp(x)) ** 3, spring = (x) => { x = clamp(x); return 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2; };

  // the dots of light: each belongs to one part, flies to it, is drawn into the middle and takes its place on the globe
  function network() {
    const gl = dust.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" }), c = net.getContext("2d"); if (!gl || !c) return null;
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }, prog = gl.createProgram();
    gl.attachShader(prog, make(gl.VERTEX_SHADER, `precision highp float; attribute vec4 a; attribute vec3 b;      // a: random, and which part; b: its place on the globe
      uniform vec2 size, mid; uniform vec3 part[${N}]; uniform float t, big, dot; varying float glow; varying float warm;
      float soft(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
      void main() {
        vec3 home = vec3(0.); for (int i = 0; i < ${N}; i++) if (abs(float(i) - a.w) < .5) home = part[i];
        float ang = a.x * 6.2832 + t * (1.2 + a.y * 2.), r = big * (.13 + .17 * a.z);                                          // a small cloud round its part
        vec2 cloud = home.xy + r * vec2(cos(ang), sin(ang) * mix(.35, 1., a.y));
        vec2 far = mid + (cloud - mid) * (1.7 + 1.5 * a.z) + vec2(a.x - .5, a.y - .5) * size * .9;
        float come = soft((t - ${LIGHT.toFixed(2)} - a.w * ${EACH.toFixed(2)} * .8 - a.z * .2) / .55); vec2 p = mix(far, cloud, come);
        float go = soft((t - ${DRAW.toFixed(2)} - a.w * .05 - a.x * .42) / .72), turn = go * (1. - go) * 3.4;                       // the way in is a spiral
        float spin = t * 2.4 + 9. * pow(1. - soft((t - ${DRAW.toFixed(2)}) / 1.5), 2.); vec3 g = vec3(b.x * cos(spin) + b.z * sin(spin), b.y, b.z * cos(spin) - b.x * sin(spin)); float tip = .42; g = vec3(g.x, g.y * cos(tip) - g.z * sin(tip), g.z * cos(tip) + g.y * sin(tip));
        float close = soft((t - ${GLOBE.toFixed(2)}) / .7), swell = mix(1.5, 1., close) * (1. + .1 * sin(b.y * 9. - t * 11.) * (1. - close)); vec2 seat = mid + g.xy * big * swell / (1. - g.z * .16);
        vec2 way = p - mid; float s = sin(turn), k = cos(turn); way = vec2(way.x * k - way.y * s, way.x * s + way.y * k); p = mix(mid + way, seat, go);
        float front = mix(1., .3 + .7 * smoothstep(-.7, .9, g.z), go), scan = go * exp(-pow((b.y - 1.5 + 3. * fract((t - ${GLOBE.toFixed(2)}) * 1.25)) * 7., 2.));
        glow = come * front * (.35 + .5 * a.y + .6 * go * (1. - go) * 4. * .5) + scan * .9; glow *= 1. - soft((t - ${BALL.toFixed(2)} + .1) / .4); warm = clamp(a.z * .7 + scan + go * .15, 0., 1.);
        gl_Position = vec4(p / size * 2. - 1., 0., 1.); gl_Position.y *= -1.; gl_PointSize = dot * (1.3 + 1.7 * a.z * a.z + 1.2 * go * max(g.z, 0.) + 1.5 * scan);
      }`));
    gl.attachShader(prog, make(gl.FRAGMENT_SHADER, "precision mediump float; varying float glow; varying float warm; void main() { vec2 q = gl_PointCoord - .5; float d = dot(q, q) * 4.; if (d > 1.) discard; float k = (1. - d) * (1. - d) * glow; gl_FragColor = vec4(mix(vec3(1., .3, .03), vec3(1., .74, .4), warm) * k, k * .6); }"));
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null; gl.useProgram(prog);
    const data = new Float32Array(DOTS * 7); for (let i = 0; i < DOTS; i++) { const y = 1 - 2 * (i + 0.5) / DOTS, r = Math.sqrt(1 - y * y), f = i * 2.39996; data.set([Math.random(), Math.random(), Math.random(), i % N, Math.cos(f) * r, y, Math.sin(f) * r], i * 7); }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); for (const [n, k, at] of [["a", 4, 0], ["b", 3, 16]]) { const l = gl.getAttribLocation(prog, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, k, gl.FLOAT, false, 28, at); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
    const U = {}; for (const n of ["size", "mid", "part", "t", "big", "dot"]) U[n] = gl.getUniformLocation(prog, n); const icons = PARTS.map((p) => new Path2D(p[1])), at = new Float32Array(N * 3);
    // one soft light, drawn once and used everywhere
    const lamp = document.createElement("canvas"); lamp.width = lamp.height = 128; { const l = lamp.getContext("2d"), g = l.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,214,160,1)"); g.addColorStop(0.14, "rgba(255,140,40,.75)"); g.addColorStop(0.42, "rgba(255,84,6,.24)"); g.addColorStop(1, "rgba(255,70,0,0)"); l.fillStyle = g; l.fillRect(0, 0, 128, 128); }
    const light = (x, y, r, k) => { if (k <= 0.004 || r <= 0) return; c.globalAlpha = Math.min(1, k); c.drawImage(lamp, x - r, y - r, r * 2, r * 2); c.globalAlpha = 1; };
    return {
      get lost() { return gl.isContextLost(); },
      clear() { gl.clear(gl.COLOR_BUFFER_BIT); c.clearRect(0, 0, net.width, net.height); },
      // everything is worked out from the time alone, so a slow device drops pictures but never lags behind her voice
      draw(t) {
        const w = net.clientWidth, h = net.clientHeight; if (!w || !h) return; const s = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2e6 / (w * h))), W = Math.round(w * s), H = Math.round(h * s); if (net.width !== W || net.height !== H) { net.width = dust.width = W; net.height = dust.height = H; }
        const box = seat.getBoundingClientRect(), all = net.getBoundingClientRect(), mx = box.left + box.width / 2 - all.left, my = box.top + box.height / 2 - all.top, big = box.width * 0.4;
        const card = clamp(Math.min(w, h) * 0.055, 21, 40), rx = Math.min(w / 2 - card * 1.9, h * 0.72), ry = Math.max(card * 3, Math.min(my - card * 1.7, h - my - card * 2.6, w * 0.62)), text = clamp(card * 0.42, 11, 16);
        // where each part is: on a slowly turning ring, then drawn in on a spiral
        const parts = PARTS.map((_, i) => { const go = clamp((t - DRAW - i * 0.05) / 0.85), k = 1 - go * go * (3 - 2 * go), a = -Math.PI / 2 + (i + 0.5) / N * Math.PI * 2 + 0.05 * (t - 1) + 1.9 * go * go, pop = spring((t - LIGHT - i * EACH) / 0.42) * (t > LIGHT + i * EACH ? 1 : 0); return { x: mx + Math.cos(a) * rx * k, y: my + Math.sin(a) * ry * k, k, pop, go }; });
        parts.forEach((p, i) => at.set([p.x, p.y, p.pop], i * 3));
        gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(U.size, w, h); gl.uniform2f(U.mid, mx, my); gl.uniform3fv(U.part, at); gl.uniform1f(U.t, t); gl.uniform1f(U.big, big); gl.uniform1f(U.dot, s * clamp(Math.min(w, h) / 420, 1, 1.9)); gl.drawArrays(gl.POINTS, 0, DOTS);

        c.setTransform(s, 0, 0, s, 0, 0); c.clearRect(0, 0, w, h); c.globalCompositeOperation = "lighter"; c.lineCap = c.lineJoin = "round"; const leave = 1 - ease((t - BALL + 0.15) / 0.4);
        // the core: a point of light that grows with every part it takes in
        const taken = parts.reduce((n, p) => n + ease(p.go * 1.25 - 0.25), 0) / N, core = out((t - 0.45) / 0.5) * leave; light(mx, my, big * (0.28 + 0.1 * ease((t - JOIN) / 0.5) + 1.25 * taken + 0.03 * Math.sin(t * 9)), core * 0.95);
        // rings of an instrument round the core, turning against each other
        const ring = ease((t - JOIN + 0.15) / 0.5) * (1 - ease((t - GLOBE - 0.25) / 0.5)); if (ring > 0) for (const [r, v, n, len, width] of [[0.34, 1.6, 3, 0.62, 2], [0.43, -1.05, 5, 0.3, 1.2], [0.52, 0.7, 36, 0.3, 4]]) { const R = big * r * mix(0.5, 1, out((t - JOIN + 0.15) / 0.6)) * (1 + 1.25 * taken); c.strokeStyle = `rgba(255,${n > 9 ? 110 : 150},${n > 9 ? 20 : 60},${(n > 9 ? 0.4 : 0.8) * ring})`; c.lineWidth = width; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + t * v; c.beginPath(); c.arc(mx, my, R, a, a + Math.PI * 2 / n * len); c.stroke(); } }
        // it reaches out to every part, and the parts are joined to each other; then work runs along the lines into it
        parts.forEach((p, i) => {
          const f = out((t - JOIN - i * 0.045) / 0.42) * (p.go > 0 ? 1 - ease(p.go * 1.6) : 1); if (f <= 0) return; const dx = p.x - mx, dy = p.y - my, L = Math.hypot(dx, dy) || 1, r0 = Math.min(L, big * 0.3), r1 = Math.max(r0, L - card * 1.15), bend = 0.12 * L * (i % 2 ? 1 : -1), qx = mx + dx * 0.5 - dy / L * bend, qy = my + dy * 0.5 + dx / L * bend;
          const on = (u) => { const v = 1 - u, X = v * v * (mx + dx / L * r0) + 2 * v * u * qx + u * u * (mx + dx / L * r1), Y = v * v * (my + dy / L * r0) + 2 * v * u * qy + u * u * (my + dy / L * r1); return [X, Y]; };
          c.beginPath(); for (let k = 0; k <= 22; k++) { const [X, Y] = on(k / 22 * f); k ? c.lineTo(X, Y) : c.moveTo(X, Y); } c.strokeStyle = `rgba(255,120,30,${0.55 * leave})`; c.lineWidth = 1.4; c.stroke(); if (f < 0.98 && p.go <= 0) { const [X, Y] = on(f); light(X, Y, 13, 1); }
          if (t > JOIN + 0.4) for (let k = 0; k < 3; k++) { const u = 1 - ((t * 1.35 + k / 3 + i * 0.17) % 1), [X, Y] = on(u * f); light(X, Y, 8, 0.95 * ease((t - JOIN - 0.4) / 0.3)); }
          const q = parts[(i + 1) % N], e = ease((t - JOINED + 0.25 - i * 0.03) / 0.35) * (1 - ease(p.go * 3)); if (e > 0) { c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(mix(p.x, q.x, e), mix(p.y, q.y, e)); c.strokeStyle = `rgba(255,100,20,${0.2 * e})`; c.lineWidth = 1; c.stroke(); }
        });
        // one beat goes out from the core when all are joined
        { const f = (t - JOINED) / 0.6; if (f > 0 && f < 1) { c.beginPath(); c.ellipse(mx, my, mix(big * 0.3, rx * 1.12, out(f)), mix(big * 0.3, ry * 1.12, out(f)), 0, 0, 7); c.strokeStyle = `rgba(255,150,60,${0.6 * (1 - f)})`; c.lineWidth = 2.5; c.stroke(); } }
        // the parts themselves
        parts.forEach((p, i) => {
          if (p.pop <= 0) return; const z = Math.max(0, p.pop) * mix(0.18, 1, p.k), fade = clamp(p.k * 6) , r = card * z, hit = Math.exp(-(((t - JOINED - 0.28) * 6) ** 2)); if (r < 1) return; light(p.x, p.y, r * (2.5 + hit), (0.32 + 0.5 * hit) * fade);
          c.globalCompositeOperation = "source-over"; c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fillStyle = `rgba(20,7,1,${0.86 * fade})`; c.fill(); c.globalCompositeOperation = "lighter"; c.strokeStyle = `rgba(255,${Math.round(134 + 80 * hit)},${Math.round(44 + 100 * hit)},${0.95 * fade})`; c.lineWidth = 1.6; c.stroke();
          c.beginPath(); const a = t * (i % 2 ? 1.5 : -1.5) + i; c.arc(p.x, p.y, r * 1.17, a, a + 1.5); c.strokeStyle = `rgba(255,170,90,${0.7 * fade})`; c.stroke();
          c.save(); c.translate(p.x, p.y); c.scale(r / 21, r / 21); c.translate(-12, -12); c.strokeStyle = `rgba(255,226,196,${fade})`; c.lineWidth = 1.8; c.stroke(icons[i]); c.restore();
          const say = clamp((t - LIGHT - i * EACH - 0.2) / 0.3) * (1 - ease(p.go * 5)); if (say > 0) { c.font = `500 ${text}px Inter, system-ui, sans-serif`; c.textAlign = "center"; c.fillStyle = `rgba(255,232,210,${say})`; c.fillText(PARTS[i][0], p.x, p.y + r * 1.2 + text * 1.25); }
        });
        // the globe closes: a flash, and her ball is there
        const flash = Math.exp(-(((t - BALL + 0.02) / 0.13) ** 2)); light(mx, my, big * 2.5, flash * 0.85); c.globalCompositeOperation = "source-over";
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
    show() {
      if (on) return 0; on = true; load(); clearTimeout(gone); const whole = !!ink && !ink.lost && !still.matches; el.classList.remove("off"); el.classList.toggle("coming", whole); el.style.setProperty("--in", (whole ? BALL - 0.12 : 0.1) + "s"); el.hidden = true; void el.offsetWidth; el.hidden = false; born = whole ? performance.now() : 0;
      try { video.currentTime = 0; } catch (_) {} play(); if (!raf) raf = requestAnimationFrame(step); return whole ? (BALL + 0.15) * 1000 : 900;
    },
    hide(now) { if (!on) return; on = false; if (born) { born = 0; ink.clear(); } el.classList.add("off"); clearTimeout(gone); gone = setTimeout(() => { el.hidden = true; play(); }, now ? 0 : 700); },
  };
})();
