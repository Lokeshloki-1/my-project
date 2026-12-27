/* LUSY, the second assistant, in black and orange. Iron Man goes, the screen is black, and she comes in:
   a drop falls out of the upper right corner, splashes on the floor, crawls three steps on tendrils like a living liquid,
   leaps to the middle, bursts into spikes and closes into her glass ball. Then she says hello. She moves with her voice.
   robot-voice.js listens for her name and answers; this file only draws. The moving ball is lusy/orb.mp4; without it a drawn one is shown. */
window.ROBOT_LUSY = (() => {
  const boot = document.getElementById("boot"), el = document.createElement("div"); el.className = "ai"; el.hidden = true;
  el.innerHTML = '<div class="ai__bg" aria-hidden="true"><i></i><i></i><i></i></div><canvas class="ai__goo" aria-hidden="true"></canvas><div class="ai__in" role="img" aria-label="Lusy"><i class="ai__glow"></i><i class="ai__wave"></i><i class="ai__wave"></i><i class="ai__wave"></i><div class="ai__ball"><video muted loop playsinline preload="none" disablepictureinpicture aria-hidden="true"></video></div></div><p class="ai__name" aria-hidden="true">' + [..."LUSY"].map((c, i) => `<span style="--n:${i}">${c}</span>`).join("") + '</p><p class="ai__s" role="status"></p>';
  boot.append(el); const video = el.querySelector("video"), note = el.querySelector(".ai__s"), goo = el.querySelector(".ai__goo"), seat = el.querySelector(".ai__in"), still = matchMedia("(prefers-reduced-motion: reduce)");
  let on = false, v = 0, raf = 0, gone = 0, ready = false, born = 0, ink = null;
  video.muted = true; video.addEventListener("error", () => el.classList.add("plain"));
  const play = () => { if (!on || document.hidden || still.matches) video.pause(); else video.play().catch(() => {}); };
  document.addEventListener("visibilitychange", play); still.addEventListener("change", play); addEventListener("click", () => { if (on && video.paused) play(); });
  // fetched and made ready beforehand, so that she comes at once
  function load() { if (ready) return; ready = true; video.poster = "lusy/orb.jpg"; video.src = "lusy/orb.mp4"; video.preload = "auto"; video.load(); try { ink = liquid(); } catch (_) { ink = null; } }

  /* ---------- how she comes in, in seconds ---------- */
  const FALL = 0.72, REST = 1.12, STEP = 0.56, STEPS = 3, CROUCH = REST + STEP * STEPS, LEAP = CROUCH + 0.22, THERE = LEAP + 0.42, BALL = THERE + 0.62, DONE = BALL + 0.4;
  const BALLS = 16, ARMS = 14, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, out = (x) => 1 - (1 - clamp(x)) ** 3, hop = (x) => Math.sin(Math.PI * clamp(x)), any = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

  // the liquid: balls and arms that melt into each other, lit as one wet body
  function liquid() {
    const gl = goo.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" }); if (!gl) return null;
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }, prog = gl.createProgram();
    gl.attachShader(prog, make(gl.VERTEX_SHADER, "attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }"));
    gl.attachShader(prog, make(gl.FRAGMENT_SHADER, `precision highp float;
      uniform vec2 size; uniform vec3 ball[${BALLS}]; uniform vec4 arm[${ARMS}]; uniform vec2 wide[${ARMS}]; uniform float melt, thick, heat, time, fade, ground, unit; uniform vec3 pool;
      float join(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
      float field(vec2 p) {
        float d = 9.; p += .0035 * unit * vec2(sin(p.y * 58. / unit + time * 5.), sin(p.x * 51. / unit - time * 4.));
        for (int i = 0; i < ${BALLS}; i++) { if (ball[i].z > 0.) d = join(d, length(p - ball[i].xy) - ball[i].z, melt); }
        for (int i = 0; i < ${ARMS}; i++) { if (wide[i].x > 0.) { vec2 a = arm[i].xy, b = arm[i].zw - a; float h = clamp(dot(p - a, b) / max(dot(b, b), 1e-6), 0., 1.); d = join(d, length(p - a - b * h) - mix(wide[i].x, wide[i].y, h) * (1. - .5 * sin(3.1416 * h)), melt * .7); } }
        return d;
      }
      void main() {
        vec2 p = gl_FragCoord.xy / size.y; float d = field(p), px = 1.2 / size.y; vec3 col = vec3(0.); float a = 0.;
        // its light on the floor, and in the air round it
        vec2 f = (p - vec2(pool.x, ground)) / vec2(.34, .035) / unit; col += vec3(1., .3, .03) * pool.z * exp(-dot(f, f)) * .5; col += vec3(1., .28, .02) * (.1 + .32 * heat) * exp(-max(d, 0.) * 15. / unit);
        if (d < px) {
          float e = .0025 * unit; vec2 g = vec2(field(p + vec2(e, 0.)) - d, field(p + vec2(0., e)) - d) / e; g /= max(length(g), 1.);
          float k = clamp(-d / thick, 0., 1.), z = sqrt(max(1. - (1. - k) * (1. - k), 0.)); vec3 n = normalize(vec3(g * (1. - k), z + .03));
          vec2 q = (p - pool.xy) / (thick + .02 * unit) * 1.5; q += .7 * vec2(sin(q.y * 1.3 + time * 1.4), cos(q.x * 1.1 - time * 1.1)); q += .4 * vec2(sin(q.y * 2.3 - time), cos(q.x * 2.1 + time * 1.3)); float flow = .5 + .5 * sin(q.x + q.y * .8 + time);
          vec3 inside = mix(vec3(.75, .13, .0), vec3(1., .47, .06), flow), skin = vec3(.03, .008, .002);
          vec3 c = mix(skin, inside, smoothstep(.25, .95, z) * mix(.16 + .22 * flow, 1., heat));
          float rim = pow(1. - n.z, 2.2); c += rim * vec3(1., .38, .05) * (.35 + .65 * clamp(n.x * .5 - n.y * .5 + .6, 0., 1.)) * (1. - .45 * heat);
          float up = n.x * -.45 + n.y * .89, side = n.x * .92 + n.y * -.2;                                    // two long lamps mirrored in the wet skin
          c += vec3(1., .86, .68) * smoothstep(.1, .0, abs(up - .62) - .05) * smoothstep(-.5, .2, n.x + .4) * .95; c += vec3(1., .55, .2) * smoothstep(.07, .0, abs(side - .78) - .02) * .6;
          c += vec3(1., .95, .85) * pow(max(dot(n, normalize(vec3(-.42, .55, .72))), 0.), 70.) * 1.2;
          a = smoothstep(px, -px, d); col = mix(col, c, a);
        }
        gl_FragColor = vec4(min(col, 1.), max(a, min(max(col.r, max(col.g, col.b)), 1.))) * fade;
      }`)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, "a"); const at = gl.getAttribLocation(prog, "a"); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    const U = {}; for (const n of ["size", "ball", "arm", "wide", "melt", "thick", "heat", "time", "fade", "ground", "unit", "pool"]) U[n] = gl.getUniformLocation(prog, n);
    const balls = new Float32Array(BALLS * 3), arms = new Float32Array(ARMS * 4), wide = new Float32Array(ARMS * 2);
    return {
      get lost() { return gl.isContextLost(); },
      clear() { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); },
      // everything is worked out from the time alone, so a slow device drops pictures but never lags behind her voice
      draw(t) {
        const w = goo.clientWidth, h = goo.clientHeight, s = Math.min(devicePixelRatio || 1, 2, Math.sqrt(9e5 / (w * h))), W = Math.round(w * s), H = Math.round(h * s); if (!W || !H) return; if (goo.width !== W || goo.height !== H) { goo.width = W; goo.height = H; } gl.viewport(0, 0, W, H);
        const wideAs = w / h, u = Math.min(1, wideAs * 1.15), box = seat.getBoundingClientRect(), all = goo.getBoundingClientRect(), mid = { x: (box.left + box.width / 2 - all.left) / h, y: 1 - (box.top + box.height / 2 - all.top) / h }, big = box.width * 0.4 / h, body = 0.066 * u, floor = Math.max(0.1, mid.y - big - 0.12 * u), from = wideAs * 0.86;
        const stand = floor + body * 0.75, spot = (k) => mix(from, wideAs * 0.5, k / STEPS);
        // where the body is at a time
        const path = (q) => {
          if (q < FALL) { const f = clamp(q / FALL); return [mix(wideAs * 0.985, from, ease(f)), mix(1.06, stand, f * f)]; }
          if (q < REST) return [from, stand - body * 0.35 * hop((q - FALL) / (REST - FALL))];
          if (q < CROUCH) { const k = Math.floor((q - REST) / STEP), f = (q - REST) / STEP - k, go = ease((f - 0.34) / 0.52); return [mix(spot(k), spot(k + 1), go), stand + 0.12 * u * hop((f - 0.34) / 0.52) - body * 0.3 * hop((f - 0.86) / 0.14)]; }
          if (q < LEAP) return [spot(STEPS), stand - body * 0.55 * ease((q - CROUCH) / 0.18)];
          const f = out((q - LEAP) / (THERE - LEAP)); return [mix(spot(STEPS), mid.x, f), mix(stand, mid.y, f) + 0.035 * u * hop((q - THERE) / 0.3)];
        };
        balls.fill(0); arms.fill(0); wide.fill(0); let nb = 0, na = 0; const drop = (x, y, r) => { if (nb < BALLS && r > 0.0005) balls.set([x, y, r], 3 * nb++); }, limb = (x, y, X, Y, r, R) => { if (na < ARMS && r > 0.0004) { arms.set([x, y, X, Y], 4 * na); wide.set([r, R], 2 * na++); } };
        const [x, y] = path(t), grow = ease((t - THERE) / (BALL - THERE - 0.08)), splat = t < FALL ? 0 : Math.exp(-(t - FALL) * 5.2) * Math.abs(Math.cos((t - FALL) * 9)), press = Math.max(splat, 0.75 * hop((t - CROUCH) / 0.26) * (t < LEAP ? 1 : 0.5));
        // the body: a big ball and smaller ones that come after it, so that it stretches when it is quick
        const size = mix(mix(0.42, 1, ease(t / FALL)), big / body, grow) * (1 + 0.05 * grow * Math.sin((t - THERE) * 24) * Math.exp(-(t - THERE) * 5)); drop(x, y - body * 0.35 * press, body * size * (1 - 0.32 * press));
        for (let i = 1; i < 7; i++) { const [X, Y] = path(t - i * (t > LEAP ? 0.022 : 0.03)), a = i * 2.4 + t * 5, side = i % 2 ? 1 : -1, r = body * mix(0.82 - i * 0.085, 0.3, grow) * (t < FALL ? 0.5 : 1); drop(X + body * (0.24 * Math.cos(a) + side * press * i * 0.62) * (1 - grow), Math.max(floor + r * 0.4, Y + body * 0.3 * Math.sin(a) * (1 - press) * (1 - grow) - body * 0.4 * press), r * (1 - 0.3 * press)); }
        // the thread it falls on, until it snaps
        if (t < FALL + 0.1) { const top = path(-0.01), f = clamp((t - FALL * 0.62) / 0.3); limb(x, y, mix(top[0], x, f), mix(1.05, y, f * f), body * 0.34 * (1 - f), body * 0.12 * (1 - f)); }
        // splashes, which are drunk up again
        for (let i = 0; i < 7; i++) { const f = (t - FALL) / 0.5, dir = (i - 3) / 3 + (any(i) - 0.5) * 0.3; if (f > 0 && f < 1) drop(x + dir * 0.17 * u * out(f) * (1 - ease((f - 0.6) / 0.4)), floor + Math.max(0, (0.1 + 0.13 * any(i + 9)) * u * 4 * f * (1 - f) * (1 - Math.abs(dir) * 0.4)) + body * 0.1, body * (0.13 + 0.13 * any(i + 4)) * (1 - ease((f - 0.75) / 0.25))); }
        // each step: arms shoot ahead and grip, then the body is dragged after them; two old ones let go behind
        for (let k = 0; k < STEPS; k++) {
          const f = (t - REST) / STEP - k; if (f < 0 || f > 1.35) continue; const dir = -1, reach = spot(k + 1);
          for (let i = 0; i < 4; i++) { const go = out((f - i * 0.045) / 0.24), back = ease((f - 0.86) / 0.3), X = reach + dir * (0.085 + 0.05 * i) * u + (any(k * 7 + i) - 0.5) * 0.03 * u, Y = [floor, floor + 0.2 * u, floor + 0.004, floor + 0.07 * u][i] + (i % 2 ? 0.05 * u * any(k + i) : 0), e = go * (1 - back); if (e > 0.02) { const ex = mix(x, X, e), ey = mix(y, Y, e) + 0.03 * u * hop(go) * (i % 2 ? 1 : -0.2); limb(x, y, ex, Math.max(floor, ey), body * (0.46 - i * 0.03) * (1 - 0.4 * back), body * (0.13 + 0.05 * (go > 0.98 ? 1 : 0))); } }
          for (let i = 0; i < 2; i++) { const lag = clamp((f - 0.34) / 0.5), end = ease((f - 0.62) / 0.34); if (lag > 0 && end < 1) limb(x, y, mix(spot(k) - dir * 0.03 * i * u, x, end), mix(floor, y, end), body * 0.3 * (1 - end), body * 0.16 * (1 - end)); }
        }
        // the leap: strings still stick to the floor, grow thin and snap
        if (t > LEAP && t < THERE + 0.16) for (let i = 0; i < 5; i++) { const f = (t - LEAP) / (THERE - LEAP), end = ease((f - 0.62 - 0.08 * any(i)) / 0.4), X = spot(STEPS) + (i - 2) * 0.045 * u; if (end < 1) limb(x, y, mix(X, x, end * 0.7), mix(floor, y, end), body * 0.34 * (1 - end), body * 0.2 * (1 - 0.8 * clamp(f)) * (1 - end)); }
        // there: spikes in every direction, drawn back in as the ball closes
        if (t > THERE - 0.06 && t < BALL + 0.1) for (let i = 0; i < 11; i++) { const f = clamp((t - THERE + 0.06 - 0.09 * any(i + 20)) / 0.56), a = i / 11 * 6.283 + 0.5 * any(i) + 0.5 * f, len = (big * 0.55 + big * (0.75 + 0.5 * any(i + 3))) * hop(f) ** 0.8; if (f > 0 && f < 1) limb(x, y, x + Math.cos(a) * len, y + Math.sin(a) * len, body * 0.5 * (1 - 0.5 * f), body * 0.03); }
        const heat = mix(0.12 + 0.12 * clamp(t / CROUCH), 1, ease((t - LEAP) / (BALL - LEAP)));
        gl.uniform2f(U.size, W, H); gl.uniform3fv(U.ball, balls); gl.uniform4fv(U.arm, arms); gl.uniform2fv(U.wide, wide); gl.uniform1f(U.melt, mix(0.045, 0.06, grow) * u); gl.uniform1f(U.thick, mix(body * 0.8, big * 0.9, grow)); gl.uniform1f(U.heat, heat); gl.uniform1f(U.time, t); gl.uniform1f(U.fade, 1 - ease((t - BALL + 0.02) / (DONE - BALL))); gl.uniform1f(U.ground, floor - 0.004); gl.uniform1f(U.unit, u);
        gl.uniform3f(U.pool, x, y, clamp(1.15 - (y - floor) / (0.34 * u)) * clamp((t - 0.25) * 2)); gl.drawArrays(gl.TRIANGLES, 0, 3);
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
