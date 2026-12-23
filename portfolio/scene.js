// The forest: real photographs in flat layers, no 3D models. The eagle is five photos of real
// eagles. Its wings beat by folding the wing part of a photo towards the body.
const VERT = `#version 300 es
in vec2 g; uniform vec2 view, pos, size, pivot; uniform vec4 warp; uniform vec3 head; uniform float rot, flip, time; out vec2 uv;
void main() {
  uv = g;
  vec2 p = g * size;
  // warp = body line, half the body's thickness, fold above it, fold below it (all in photo heights)
  float d = g.y - warp.x, a = abs(d), wing = max(a - warp.y, 0.);
  float k = d < 0. ? warp.z : warp.w;
  if (warp.y > 0.) p = vec2(p.x - wing * max(1. - k, 0.) * .22 * size.y, (warp.x + sign(d) * (min(a, warp.y) + wing * k)) * size.y);
  // head = neck point and turn angle: everything above the neck follows smoothly
  float up = smoothstep(.06, -.12, g.y - head.y) * step(.001, head.y);
  vec2 n = head.xy * size, q = p - n; float c = cos(head.z * up), s = sin(head.z * up);
  p = n + mat2(c, s, -s, c) * q;
  p -= pivot * size; p.x *= flip;
  c = cos(rot); s = sin(rot);
  p = pos + mat2(c, s, -s, c) * p;
  gl_Position = vec4(p / view * 2. - 1., 0, 1); gl_Position.y *= -1.;
}`;
const FRAG = `#version 300 es
precision highp float;
in vec2 uv; uniform sampler2D map; uniform vec3 light, haze; uniform float alpha, soft, mist, time, grade, foot; uniform vec2 view; out vec4 o;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.7, 78.2))) * 43758.5); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
void main() {
  if (grade > 0.) { // drifting mist over everything behind the trees
    vec2 p = gl_FragCoord.xy / view.y * 2.2 + vec2(time * .035 + mist, 0);
    float f = n(p) * .5 + n(p * 2.1 + time * .02) * .3 + n(p * 4.3) * .2;
    float low = 1. - gl_FragCoord.y / view.y;
    float a = smoothstep(.35, .85, f) * alpha * (.35 + .65 * low);
    o = vec4(haze * a, a); return;
  }
  vec4 t = texture(map, uv, soft);
  o = vec4(mix(t.rgb * light, haze * t.a, mist), t.a) * alpha * (1. - foot * smoothstep(.72, 1., uv.y)); // foot: sink into ground mist
}`;

// Measured on the photos, in pixels. `len` is beak to tail, so every pose comes out the same size.
const BIRD = {
  perched: { len: 680, at: [270, 240], head: [.72, .27] },
  launch: { len: 430, at: [440, 420], body: [.72, .16] },
  up: { file: 'wings-up', len: 618, at: [370, 372], body: [.86, .12] },
  down: { file: 'wings-down', len: 665, at: [350, 100], body: [.13, .12] },
  landing: { len: 430, at: [470, 380], body: [.74, .16] },
};
const FEET = [385, 428]; // where the perched eagle touches the branch
// A tree is one or more photos: [photo, screen heights per pixel, x, y of the perch in that photo, shift to the side]
const TREES = {
  oak: [['oak', .0017, 735, 408]],
  snag: [['snag', .0016, 612, 630]],
  crown: [['crown', .0017, 656, 474]],
  pine: [['branch', .00105, 560, 80], ['trunk', .0022, 100, 300, -.5]],
  limbs: [['limbs', .0014, 304, 372], ['trunk', .0021, 100, 380, -.42]],
  trunk: [['trunk', .0024, 100, 330]],
};
// One line per stop: tree, background photo, its light, the haze colour
const DAY = [1, 1, 1], STOPS = [
  ['snag', 'pines', [.72, .76, .78], [.62, .7, .72]], ['oak', 'pines', [.72, .76, .78], [.62, .7, .72]],
  ['pine', 'mist', [.8, .74, .68], [.75, .66, .55]],
  ['crown', 'trail', [.75, .76, .8], [.66, .68, .74]], ['limbs', 'redwoods', [.9, .86, .8], [.6, .56, .45]], ['snag', 'blue', [.8, .86, .95], [.5, .62, .75]],
  ['oak', 'gate', [.85, .8, .7], [.62, .56, .42]], ['pine', 'leaves', [.8, .76, .76], [.6, .56, .55]],
  ['crown', 'rays', [.72, .7, .55], [.75, .7, .42]], ['snag', 'rose', [.85, .75, .75], [.75, .58, .55]], ['limbs', 'ember', [.85, .75, .65], [.75, .45, .2]],
  ['oak', 'moon', [.4, .5, .72], [.3, .38, .55]],
];

const VY = .44; // height of the vanishing point
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t), step = (a, b, v) => ease(clamp((v - a) / (b - a)));
const mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

export async function start(c, calm, onStop) {
  const ahead = c.view === 'ahead'; // fly into the forest, instead of past it
  const canvas = document.getElementById('scene'), bubble = document.getElementById('bubble');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true });
  if (!gl) throw Error('no WebGL 2');
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i++) { const { name } = gl.getActiveUniform(prog, i); u[name] = gl.getUniformLocation(prog, name); }
  // One 32 x 32 grid is used for every photo, fine enough for wings to bend smoothly
  const N = 32, grid = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) grid.push((x + a) / N, (y + b) / N);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(grid), gl.STATIC_DRAW);
  const g = gl.getAttribLocation(prog, 'g'); gl.enableVertexAttribArray(g); gl.vertexAttribPointer(g, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  const upload = (img, tex = gl.createTexture()) => {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return { tex, w: img.width, h: img.height };
  };
  const photos = {};
  const load = async name => {
    const img = new Image(); img.src = new URL(`photos/${name}.webp`, import.meta.url); await img.decode();
    photos[name] = upload(img);
  };
  // More or fewer cards than lines in STOPS: reuse or drop trees, the last line always stays last
  const stops = [...document.querySelectorAll('.stop')], last = STOPS.pop();
  for (let i = 2; STOPS.length < stops.length - 1; i++) STOPS.push(STOPS[i]);
  STOPS.length = stops.length - 1; STOPS.push(last);
  const backs = [...new Set(STOPS.map(s => s[1]))];
  await Promise.all([...Object.entries(BIRD).map(([k, b]) => load(b.file || k)), ...['foot', 'oak', 'snag', 'crown', 'branch', 'limbs', 'trunk', backs[0]].map(load), document.fonts.load('900 100px Figtree')]);
  const later = Promise.all(backs.slice(1).map(load)); // the rest of the forest arrives while the loader opens
  later.catch(e => console.warn('A background photo is missing:', e));

  let W, H, U, B, tall, dpr, xs = [], cams = [], tops = [], title;
  const perchY = i => H * (tall ? .43 : i < 2 ? .53 : .63); // higher at the start, to leave room for the text
  const layout = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight; tall = W < 821 && W < H * 1.1;
    canvas.width = W * dpr; canvas.height = H * dpr; gl.viewport(0, 0, canvas.width, canvas.height);
    U = Math.min(H, W * 1.5); B = U * (tall ? .4 : .44); // U: size of the trees, B: length of the eagle
    const sit = W * (tall ? .5 : .3), gap = W * .75 + U * .8;
    xs = [W * (tall ? .3 : .24), W * (tall ? .74 : .8)]; cams = [0, 0];
    for (let i = 2; i < STOPS.length; i++) { xs[i] = xs[i - 1] + gap; cams[i] = xs[i] - sit; }
    tops = stops.map((s, i) => { const r = s.getBoundingClientRect(); return i ? r.top + scrollY + r.height / 2 - H / 2 : 0; });
    // The name, set large behind the trees
    const cv = document.createElement('canvas'), x = cv.getContext('2d'), lines = tall ? c.name.split(' ') : [c.name];
    cv.width = W * dpr; let px = 400; x.font = `900 ${px}px Figtree`;
    px = Math.min(px * W * .94 / Math.max(...lines.map(l => x.measureText(l).width)), H * .42); cv.height = px * lines.length * dpr;
    x.scale(dpr, dpr); x.font = `900 ${px}px Figtree`; x.textAlign = 'center'; x.fillStyle = '#f3f5f2';
    if ('letterSpacing' in x) x.letterSpacing = '-0.03em';
    lines.forEach((l, i) => x.fillText(l, W / 2, px * (.8 + i * .92)));
    title = upload(cv, title?.tex); title.y = tall ? H * .1 : H * .33 - px / 2;
  };

  let light = DAY, haze = DAY, time = 0;
  const draw = (p, o) => {
    gl.bindTexture(gl.TEXTURE_2D, p.tex);
    gl.uniform2f(u.pos, o.x, o.y); gl.uniform2f(u.size, o.w, o.h); gl.uniform2f(u.pivot, ...(o.pivot || [0, 0]));
    gl.uniform4f(u.warp, ...(o.warp || [0, 0, 1, 1])); gl.uniform3f(u.head, ...(o.head || [0, 0, 0]));
    gl.uniform1f(u.rot, o.rot || 0); gl.uniform1f(u.flip, o.flip ?? 1); gl.uniform1f(u.grade, o.grade || 0);
    gl.uniform1f(u.alpha, o.alpha ?? 1); gl.uniform1f(u.soft, o.soft || 0); gl.uniform1f(u.mist, o.mist || 0); gl.uniform1f(u.foot, o.foot || 0);
    gl.uniform3f(u.light, ...(o.light || light)); gl.uniform3f(u.haze, ...(o.haze || haze));
    gl.drawArrays(gl.TRIANGLES, 0, N * N * 6);
  };
  const back = (i, pan, alpha) => { // fills the screen, with spare width to pan through
    const p = photos[STOPS[i][1]]; if (!p || alpha <= 0) return;
    const k = Math.max(W * 1.16 / p.w, H * 1.06 / p.h), w = p.w * k, h = p.h * k;
    if (ahead) { const z = 1.04 + pan; draw(p, { x: W * .5, y: H * VY, w: w * z, h: h * z, pivot: [.5, VY], alpha, light: STOPS[i][2], soft: .6 }); return; }
    draw(p, { x: -(w - W) * clamp(pan), y: (H - h) * .5, w, h, alpha, light: STOPS[i][2], soft: .6 });
  };
  const tree = (i, camX, sway) => {
    const flip = i === 1 ? -1 : 1, x0 = xs[i] - camX; // the second tree at the start faces in from the right
    if (x0 < -U * 1.6 || x0 > W + U * 1.6) return;
    for (const [name, k, px, py, shift = 0] of TREES[STOPS[i][0]]) {
      const p = photos[name], w = p.w * k * U, h = p.h * k * U, y = perchY(i) + B * .012, below = h * (1 - py / p.h);
      const grow = name === 'branch' ? 1 : Math.max(1, (H * 1.03 - y) / below); // on tall screens the trunk reaches further down
      draw(p, { x: x0 + shift * U * flip, y, w, h, pivot: [px / p.w, py / p.h], flip, rot: sway * .002, mist: .1, warp: [py / p.h, .01, 1, grow] });
    }
  };
  // --- flying ahead: flat trees at real distances. Depth 1 is one stop further on, everything closes in on (W / 2, VY).
  const near = d => d > -.31 ? 1 / (1 + d * 3) : 0;
  const deep = (kind, x0, y0, d, flip, sway) => {
    const s = near(d); if (!s || s > 3.6) return;
    const x = W * .5 + (x0 - W * .5) * s, y = H * VY + (y0 - H * VY) * s; if (x < -U * 1.6 * s || x > W + U * 1.6 * s) return;
    for (const [name, k, px, py, shift = 0] of TREES[kind]) {
      const p = photos[name], w = p.w * k * U * s, h = p.h * k * U * s, below = h * (1 - py / p.h), base = (H * 1.35 - y0) * s;
      draw(p, { x: x + shift * U * s * flip, y: y + B * .012 * s, w, h, pivot: [px / p.w, py / p.h], flip, rot: sway * .002, warp: [py / p.h, .01, name === 'trunk' ? 2.6 : 1, name === 'branch' ? 1 : Math.max(1, base / below)],
        mist: clamp(1 - s, .08, .4), foot: name === 'branch' ? 0 : 1 - step(.6, 1, s), soft: clamp(s - 1.2, 0, 3), alpha: (1 - step(1.9, 3.6, s)) * step(.27, .5, s) });
    }
  };
  const rnd = n => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };
  const forest = (cam, sway) => { // the trees of the stops, and others lining the way on both sides, far to near
    const list = STOPS.map(([kind], n) => [kind, xs[n] - cams[n], perchY(n), (n && n - 1) - cam, n === 1 ? -1 : 1]);
    for (let m = Math.floor(cam * 5) - 1; m < cam * 5 + 6; m++) if (m > 1) {
      const side = m % 2 ? 1 : -1, off = .95 + rnd(m) * .9;
      list.push([rnd(m + 9) < .25 ? 'snag' : 'trunk', W * .5 + side * off * Math.max(W, U), H * .5, m / 5 + rnd(m + 5) * .08 - cam, side]);
    }
    list.filter(t => t[3] > -.31 && t[3] < 1).sort((a, b) => b[3] - a[3]).forEach(t => deep(...t, sway));
  };
  const bird = (key, x, y, o = {}) => {
    const b = BIRD[key], p = photos[b.file || key], k = B * (o.size || 1) / b.len, [k1, k2] = o.fold || [1, 1];
    draw(p, { x, y, w: p.w * k, h: p.h * k, pivot: [b.at[0] / p.w, b.at[1] / p.h], warp: b.body ? [...b.body, k1, k2] : undefined, mist: .04, ...o });
  };

  // Scroll position to stop number. Each stop holds still for a while, the flight happens in between.
  const where = () => {
    const y = scrollY, hold = H * .28;
    let i = tops.findLastIndex(t => y >= t - hold); i = clamp(i, 0, tops.length - 1);
    if (i === tops.length - 1) return i;
    return i + clamp((y - tops[i] - hold) / (tops[i + 1] - tops[i] - 2 * hold));
  };
  let at = 0, still = 0, lastY = -1, dir = 1, turn = 1, beat = 0, shown = -1, prev = performance.now(), ready = false;
  const frame = now => {
    requestAnimationFrame(frame);
    const dt = clamp((now - prev) / 1000, 0, .05); prev = now; time += dt;
    still = scrollY === lastY ? still + dt : 0; lastY = scrollY;
    let goal = where();
    if (calm || still > .3) goal = Math.round(goal); // stopped half way: carry on to the nearest branch
    const gap = goal - at, max = Math.max(ahead ? .5 : .62, Math.abs(gap) * 1.5) * dt;
    if (calm) at = goal; else at += clamp(gap * Math.min(1, dt * 9), -max, max);
    if (Math.abs(goal - at) < .004) at = goal;
    if (Math.abs(gap) > .004) dir = Math.sign(gap);

    const i = Math.min(Math.floor(at), STOPS.length - 2), f = at - i, e = ease(f); // f: how far along this flight
    const camX = mix(cams[i], cams[i + 1], e), pan = at / STOPS.length * 1.0, cross = step(.3, .7, f);
    const same = STOPS[i][1] === STOPS[i + 1][1];
    light = mix3(STOPS[i][2], STOPS[i + 1][2], cross).map(v => Math.min(1.08, v * 1.22)); haze = mix3(STOPS[i][3], STOPS[i + 1][3], cross);
    gl.uniform2f(u.view, W, H); gl.uniform1f(u.time, calm ? 0 : time);
    const sway = calm ? 0 : Math.sin(time * .6), cam = i ? i - 1 + e : 0;
    if (ahead) {
      back(i, i ? .05 + e * .6 : .05, 1);
      if (!same) back(i + 1, e * .05, photos[STOPS[i + 1][1]] ? cross : 0);
      const s = 1.75 / Math.max(.2, 1 + (.25 - cam) * 3); // through the letters
      if (at < 2.2 && s < 6) draw(title, { x: W / 2, y: H * VY + (title.y - H * VY) * s, w: W * s, h: title.h / dpr * s, pivot: [.5, 0], light: DAY, alpha: .93 * (1 - step(1.6, 5, s)) });
    } else {
      back(i, i ? .25 + f * .6 : f * .6, 1);
      if (!same) back(i + 1, .25 + (f - 1) * .6 * (cross < 1 ? .4 : 0), photos[STOPS[i + 1][1]] ? cross : 0);
      if (at < 2.2) draw(title, { x: -camX * .75, y: title.y, w: W, h: title.h / dpr, light: DAY, alpha: .93 });
    }
    // The mist shader works in real pixels
    gl.uniform2f(u.view, W, H); draw(title, { x: 0, y: 0, w: W, h: H, grade: 1, alpha: .5, mist: camX / H * .5 });
    if (ahead) forest(cam, sway);
    else for (let n = Math.max(0, i - 1); n <= Math.min(STOPS.length - 1, i + 2); n++) tree(n, camX, sway);

    // --- the eagle: t runs 0 to 1 in the direction it is travelling
    const flying = f > .002 && f < .998, t = dir > 0 ? f : 1 - f;
    turn += clamp((flying ? dir : 1) - turn, -dt * 9, dt * 9);
    const face = Math.abs(turn) < .12 ? .12 * (Math.sign(turn) || 1) : turn;
    const lift = Math.sin(Math.PI * f), up = [(270 - FEET[0]) / 680 * B, (240 - FEET[1]) / 680 * B];
    const away = ahead && i > 0; // the eagle leads the way, so it gets smaller and nears the middle
    const size = away ? 1 - lift * .42 : 1 + lift * .22, bx = (away ? xs[i] - cams[i] + (xs[i + 1] - cams[i + 1] - xs[i] + cams[i]) * e : mix(xs[i], xs[i + 1], e) - camX) + up[0] + lift * W * (i ? (away ? .24 : .16) : 0);
    let by = mix(perchY(i), perchY(i + 1), e) + up[1] - lift * H * (i ? .09 : .04);
    if (!flying) {
      const breath = Math.sin(time * 1.7) * .004, look = calm ? 0 : (Math.sin(time * .37) * Math.sin(time * .9 + 1)) * .09;
      const p = photos.perched, k = B / 680, s = Math.sign(face) * Math.max(.3, Math.abs(face));
      const fx = bx - up[0], fy = by - up[1], opt = { w: p.w * k * (1 + breath), h: p.h * k * (1 + breath), pivot: [FEET[0] / p.w, FEET[1] / p.h], flip: s, mist: .02 };
      draw(p, { x: fx, y: fy, ...opt, head: [...BIRD.perched.head, look] });
      const ft = photos.foot; draw(ft, { x: fx, y: fy, w: ft.w * k, h: ft.h * k, pivot: [47 / ft.w, 31 / ft.h], flip: s });
    } else {
      // Quicker beats while climbing and braking, a slower stroke in between
      beat = t < .2 ? 0 : beat + dt * (t < .45 ? 14 : 10);
      // Wings are up when this photo takes over from the take-off, and again for the landing
      const flutter = Math.cos(time * 13), wing = mix(Math.cos(beat), 1, step(.6, .73, t)), out = step(.03, .09, t), glide = step(.2, .27, t), land = step(.74, .82, t), sit = step(.955, .995, t);
      by += -wing * B * .03 * glide * (1 - land);
      const o = { size, flip: face, rot: -.16 * dir * step(.02, .25, t) * (1 - step(.3, .6, t)) + .06 * dir * step(.5, .7, t) * (1 - land) };
      const flap = a => {
        const over = .16, d = clamp((over - wing) / (2 * over)), k = .1 + .9 * Math.pow(Math.abs(wing), .8);
        if (d < 1) bird('up', bx, by, { ...o, fold: [k, 1], alpha: a, soft: (1 - k) * .8 });
        if (d > 0) bird('down', bx, by, { ...o, fold: [1, k], alpha: a * d, soft: (1 - k) * .8 });
      };
      const beatFold = .8 + .2 * flutter;
      if (out < 1) bird('perched', bx, by, { ...o, alpha: 1 - step(.5, 1, out), rot: .1 * dir * out });
      if (out > 0 && glide < 1) bird('launch', bx, by, { ...o, fold: [beatFold, 1], alpha: out * (1 - step(.5, 1, glide)) });
      if (glide > 0 && land < 1) flap(Math.min(1, glide * 2) * (1 - step(.5, 1, land)));
      if (land > 0 && sit < 1) bird('landing', bx, by, { ...o, fold: [.88 + .12 * flutter, 1], alpha: Math.min(1, land * 2) * (1 - step(.5, 1, sit)) });
      if (sit > 0) bird('perched', bx, by, { ...o, alpha: Math.min(1, sit * 2) });
    }
    const near = Math.round(at), landed = Math.abs(at - near) < .12 ? near : -1;
    if (landed !== shown) { shown = landed; onStop(shown); }
    bubble.hidden = !(at === STOPS.length - 1);
    if (!bubble.hidden) { bubble.style.left = clamp(bx + B * .3, 120, W - 120) + 'px'; bubble.style.top = by - B * .42 + 'px'; }
    ready = true;
  };
  layout();
  new ResizeObserver(layout).observe(document.body); addEventListener('resize', layout);
  document.body.classList.add('live');
  requestAnimationFrame(frame);
  await new Promise(r => (function wait() { ready ? r() : requestAnimationFrame(wait); })());
}
