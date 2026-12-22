/* ------------------------------------------------------------------
   A real-time 3D chrome head (an original, generic mannequin face),
   ray-marched in a WebGL shader: dark liquid-metal skin, a thin-film
   rainbow on the edges, and two floating chrome shapes beside it.
   The mouth opens while the AI talks and the head follows the pointer.
   The same picture is copied into the small faces (avatar button and
   the end of the scroll story). If WebGL is missing, the SVG face stays.
------------------------------------------------------------------- */
(() => {
  const big = document.getElementById("bigface");
  if (!big) return;
  const cv = document.createElement("canvas");
  cv.className = "face3d";
  const gl = cv.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false }) ||
             cv.getContext("experimental-webgl");
  if (!gl) return;

  const VS = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
  const FS = `
precision highp float;
uniform vec2 R; uniform float T, YAW, PITCH, MOUTH, EYES; uniform vec2 OFF;
uniform vec3 BLOB, TAIL; uniform float BS;   // the liquid drop that follows your finger
const float PI = 3.14159265;

float smin(float a, float b, float k){ float h = clamp(.5+.5*(b-a)/k, 0., 1.); return mix(b, a, h) - k*h*(1.-h); }
float smax(float a, float b, float k){ return -smin(-a, -b, k); }
float ell(vec3 p, vec3 r){ float k0 = length(p/r), k1 = length(p/(r*r)); return k0*(k0-1.)/k1; }
float torus(vec3 p, vec2 t){ vec2 q = vec2(length(p.xz)-t.x, p.y); return length(q)-t.y; }
float cap(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p-a, ba = b-a; float h = clamp(dot(pa,ba)/dot(ba,ba), 0., 1.); return length(pa-ba*h)-r; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float head(vec3 p){
  vec3 q = vec3(abs(p.x), p.y, p.z);                       // mirror for left/right parts
  float m = MOUTH;
  float d = ell(p - vec3(0., .22, -.08), vec3(.7, .9, .82));                // skull
  d = smin(d, ell(p - vec3(0., -.38, .12), vec3(.5, .62, .58)), .3);        // face mass
  d = smin(d, ell(p - vec3(0., .4, .6), vec3(.4, .22, .16)), .32);         // forehead
  d = smin(d, ell(q - vec3(.39, .0, .44), vec3(.18, .13, .18)), .2);        // cheekbones
  d = smin(d, ell(q - vec3(.27, -.6, .4), vec3(.18, .16, .19)), .22);        // jaw
  d = smin(d, ell(q - vec3(.08, -.88, .42), vec3(.13, .12, .14)), .14);     // square chin
  vec3 bq = q - vec3(.3, .27, .69); bq.xy *= rot(-.14);
  d = smin(d, ell(bq, vec3(.2, .035, .07)), .05);                           // brows
  d = smin(d, cap(p, vec3(0., .2, .74), vec3(0., -.16, .9), .055), .1);    // nose bridge
  d = smin(d, ell(p - vec3(0., -.2, .88), vec3(.075, .065, .07)), .07);     // nose tip
  d = smin(d, ell(q - vec3(.085, -.235, .8), vec3(.065, .05, .06)), .06);   // nose wings
  d = smax(d, -ell(q - vec3(.05, -.275, .84), vec3(.024, .014, .03)), .015);// nostrils
  d = smin(d, ell(q - vec3(.72, .02, -.04), vec3(.06, .2, .12)), .06);      // ears
  d = smin(d, cap(p, vec3(0., -.7, -.2), vec3(0., -1.9, -.28), .32), .25);  // neck
  // eyes: socket, eyeball, upper lid (closes when it blinks)
  d = smax(d, -ell(q - vec3(.29, .12, .72), vec3(.17, .085, .12)), .08);
  d = smin(d, length(q - vec3(.29, .11, .55)) - .12, .03);
  d = smin(d, ell(q - vec3(.29, .155 - (1.-EYES)*.04, .65), vec3(.15, .03 + (1.-EYES)*.045, .08)), .035);
  // philtrum and lips; the mouth opens while it talks
  d = smin(d, ell(p - vec3(0., -.34, .84), vec3(.05, .06, .03)), .05);
  d = smin(d, ell(p - vec3(0., -.43, .8), vec3(.18, .04, .08)), .06);
  d = smin(d, ell(p - vec3(0., -.52 - m*.07, .78 - m*.02), vec3(.15, .05, .08)), .06);
  d = smax(d, -ell(p - vec3(0., -.475 - m*.035, .86), vec3(.17, .006 + m*.06, .2)), .015);
  d = smax(d, -ell(p - vec3(0., -.64 - m*.06, .82), vec3(.12, .03, .05)), .05); // groove under the lip
  return d;
}

float map(vec3 p){
  // floating chrome shapes (they don't turn with the head)
  vec3 a = p - vec3(-1.72, .62 + sin(T*.7)*.06, -.35);
  a.yz *= rot(1.1 + sin(T*.4)*.25); a.xy *= rot(.6 + T*.15);
  float d = torus(a, vec2(.3, .075));
  vec3 b = p - vec3(1.72, .22 + cos(T*.6)*.06, -.35);
  b.xz *= rot(T*.25); b.xy *= rot(.5);
  vec3 b2 = b; b2.xy *= rot(PI*.5);
  d = min(d, smin(torus(b, vec2(.2, .06)), torus(b2.yxz, vec2(.17, .055)), .08));
  // the liquid drop: a wobbling bead with a trailing tail
  float drop = 1e3;
  if (BS > .01){
    float r = .2*BS;
    vec3 q = p - BLOB;
    drop = length(q) - r - sin(q.x*11. + T*3.)*sin(q.y*9. - T*2.3)*sin(q.z*10. + T*1.7)*.025*BS;
    drop = smin(drop, cap(p, BLOB, TAIL, r*.42), .16);
  }
  // the head, turned; near the drop its features get pulled into the liquid
  vec3 h = p, bh = BLOB;
  h.xz *= rot(YAW); h.yz *= rot(PITCH);
  bh.xz *= rot(YAW); bh.yz *= rot(PITCH);
  vec3 dv = h - bh;
  h -= dv * exp(-dot(dv, dv)*4.5) * .38 * BS;
  float bound = length(h - vec3(0., -.2, 0.)) - 1.9;
  float hd = bound > .25 ? bound : head(h);
  return min(d, smin(hd, drop, .34*BS + .001));
}

vec3 nrm(vec3 p){
  const vec2 e = vec2(.0015, -.0015);
  return normalize(e.xyy*map(p+e.xyy) + e.yyx*map(p+e.yyx) + e.yxy*map(p+e.yxy) + e.xxx*map(p+e.xxx));
}

// a dark studio: soft top light, two long strip lights and a faint horizon band
vec3 env(vec3 d){
  vec3 c = vec3(.012) + vec3(.09)*smoothstep(-.3, 1., d.y);
  c += vec3(1.)*pow(max(0., dot(d, normalize(vec3(-.55, .55, .63)))), 28.)*1.3;
  c += vec3(.85, .9, 1.)*pow(max(0., dot(d, normalize(vec3(.75, .25, .5)))), 46.);
  c += vec3(.5)*exp(-pow((d.y - .62)*9., 2.)) * smoothstep(-.2, .6, d.z);
  c += vec3(.25)*smoothstep(.985, 1., dot(d, normalize(vec3(0., 1., .2))));
  return c;
}

// surface bend: high on sharp ridges (brows, lids, lips, ears), drawn as thin bright lines
float curv(vec3 p){
  const float e = .02;
  return (map(p+vec3(e,0.,0.)) + map(p-vec3(e,0.,0.)) + map(p+vec3(0.,e,0.)) + map(p-vec3(0.,e,0.))
        + map(p+vec3(0.,0.,e)) + map(p-vec3(0.,0.,e)) - 6.*map(p)) / (e*e);
}

void main(){
  vec2 uv = (gl_FragCoord.xy - .5*R) / R.y + OFF;
  vec3 ro = vec3(0., -.1, 4.3), rd = normalize(vec3(uv, -1.65));
  float t = 1.8, d = 1., md = 1.; int hit = 0;
  for (int i = 0; i < 90; i++){
    vec3 p = ro + rd*t; d = map(p); md = min(md, d/t);
    if (d < .0012){ hit = 1; break; }
    t += d*.72;
    if (t > 7.5) break;
  }
  if (hit == 0){
    // a soft rainbow glow just outside the edges (also smooths the outline)
    float gw = exp(-md*900.)*.55*smoothstep(-.42, -.3, uv.y); // none around the fading neck
    vec3 gc = mix(vec3(.85), .5 + .5*cos(2.*PI*(vec3(0., .33, .67) + uv.y*1.5 + uv.x)), .3); // mostly silver
    gl_FragColor = vec4(gc*gw, gw); return;
  }
  vec3 p = ro + rd*t, n = nrm(p), v = -rd, r = reflect(rd, n);
  float f = pow(1. - max(dot(n, v), 0.), 3.);
  float ao = clamp(map(p + n*.08)/.08, 0., 1.)*.6 + .4;
  float ndv = max(dot(n, v), 0.);
  // where it's chrome: the floating rings, and around the liquid drop
  vec3 ba = TAIL - BLOB; float hh = clamp(dot(p - BLOB, ba)/max(dot(ba, ba), 1e-4), 0., 1.);
  float near = exp(-max(length(p - BLOB - ba*hh) - .2, 0.)*3.2)*BS;
  float chrome = clamp(max(near, step(1.35, abs(p.x))), 0., 1.);
  vec3 film = .5 + .5*cos(2.*PI*(vec3(0., .33, .67) + f*1.6 + n.y*.35 + n.x*.25));
  // matte dark skin with soft studio light
  vec3 L = normalize(vec3(-.35, .65, .7));
  float dif = max(dot(n, L), 0.), back = max(dot(n, normalize(vec3(.6, .2, -.4))), 0.);
  vec3 skin = vec3(.075, .078, .086)*(.3 + .9*dif)*ao + vec3(.03)*back;
  skin += vec3(.16)*pow(max(dot(r, L), 0.), 18.)*ao;                       // satin sheen
  skin += env(r)*(.03 + .35*f)*ao;
  // thin silver lines on ridges and on the outline
  float c = curv(p);
  skin += vec3(.8)*smoothstep(28., 70., c)*smoothstep(.25, .75, 1. - ndv);
  skin += vec3(.55)*pow(1. - ndv, 9.);
  skin += film*pow(f, 2.)*.18;
  // chrome look (drop, rings)
  vec3 chr = vec3(.02) + env(r)*(.18 + .82*f) + film*pow(f, 1.6)*.75;
  vec3 film2 = .5 + .5*cos(2.*PI*(vec3(0., .33, .67) + dot(n, vec3(1.3, .8, .4)) + T*.08));
  chr += film2*near*(.3 + .7*f)*.8;
  vec3 col = mix(skin, chr, chrome);
  col += vec3(.6)*pow(max(dot(r, normalize(vec3(-.3, .7, .6))), 0.), 90.)*(.3 + .7*chrome);
  float fade = smoothstep(-1.4, -.92, p.y);                              // the neck melts away
  col = pow(col, vec3(.85));
  gl_FragColor = vec4(col*fade, fade);
}`;

  function sh(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
    return s;
  }
  const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) return;
  const pr = gl.createProgram();
  gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, "a");
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  ["R", "T", "YAW", "PITCH", "MOUTH", "EYES", "OFF", "BLOB", "TAIL", "BS"].forEach((k) => (U[k] = gl.getUniformLocation(pr, k)));

  // WebGL works: swap the SVG faces for the 3D one
  big.classList.add("gl");
  big.prepend(cv);
  const smalls = ["smallface", "storyFace"].map((id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const c = document.createElement("canvas");
    c.className = "face3d-small";
    el.classList.add("gl"); el.prepend(c);
    return { el, c, g: c.getContext("2d") };
  }).filter(Boolean);

  const hero = document.querySelector(".hero"), stage = document.getElementById("stage");
  const st = { yaw: 0, pitch: 0, mouth: 0, eyes: 1, ly: 0, lp: 0 };
  // the drop: follows the pointer over the face, drifts around on its own when idle
  const drop = { x: 1.4, y: .3, z: .4, tx: 1.4, ty: .3, tz: .4, vx: 0, vy: 0, vz: 0, s: 0, last: -1e9 };
  function aim(e) {
    const r = cv.getBoundingClientRect();
    if (!r.height) return;
    const ux = (e.clientX - r.left - r.width / 2) / r.height, uy = -(e.clientY - r.top - r.height / 2) / r.height;
    // ray from the camera through the pointer, stopped at the front of the face
    const len = Math.hypot(ux, uy, 1.65), dz = -1.65 / len, k = (0.75 - 4.3) / dz;
    drop.tx = Math.max(-2.4, Math.min(2.4, (ux / len) * k));
    drop.ty = Math.max(-1.1, Math.min(1.4, -0.1 + (uy / len) * k));
    drop.tz = 0.75; drop.last = performance.now();
  }
  addEventListener("pointerdown", aim, { passive: true });
  addEventListener("pointermove", (e) => {
    aim(e);
    st.ly = (e.clientX / innerWidth - 0.5) * 2; st.lp = (e.clientY / innerHeight - 0.5) * 2;
  }, { passive: true });
  // blink now and then
  (function blink() {
    st.eyes = 0; setTimeout(() => (st.eyes = 1), 140);
    setTimeout(blink, 2400 + Math.random() * 3500);
  })();

  let mode = "", W = 0, H = 0;
  function size(m) {
    const b = big.getBoundingClientRect();
    let w, h;
    if (m === "big") {
      // the canvas is wider than the face box so the floating shapes fit beside the head
      const cap = innerWidth < 1100 ? 0.7 : 0.85; // render scale: keeps tablets smooth
      h = Math.max(200, Math.round(b.height * cap)); w = Math.round(h * 2.3);
    } else { h = 220; w = Math.round(h * 2.3); }
    if (w !== W || h !== H) { W = cv.width = w; H = cv.height = h; gl.viewport(0, 0, w, h); }
  }

  function wanted() {
    if (hero.classList.contains("clone")) return "big";
    const hr = hero.getBoundingClientRect();
    if (hr.bottom > 0 && hr.top < innerHeight) return "small";
    if (stage && stage.dataset.scene === "end") return "small";
    return "off";
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const m = wanted();
    if (m === "off") return;
    if (m !== mode) { mode = m; size(m); }
    const t = now / 1000;
    const tilt = !window.__faceTilt || window.__faceTilt();
    const talking = window.__ai && window.__ai.talking && window.__ai.talking();
    const mt = talking ? 0.2 + 0.8 * Math.abs(Math.sin(t * 13)) * (0.45 + 0.55 * Math.sin(t * 3.7)) : 0;
    st.mouth += (mt - st.mouth) * 0.3;
    const ty = (tilt ? st.ly * 0.45 : 0) + Math.sin(t * 0.35) * 0.06;
    const tp = (tilt ? st.lp * 0.22 : 0) + Math.sin(t * 0.5) * 0.025;
    st.yaw += (ty - st.yaw) * 0.08; st.pitch += (tp - st.pitch) * 0.08;
    gl.uniform2f(U.R, W, H); gl.uniform1f(U.T, t);
    gl.uniform1f(U.YAW, st.yaw); gl.uniform1f(U.PITCH, st.pitch);
    gl.uniform1f(U.MOUTH, Math.max(0, st.mouth)); gl.uniform1f(U.EYES, st.eyes);
    gl.uniform2f(U.OFF, 0, 0);
    // move the drop: springy, so it lags and wobbles like liquid
    if (now - drop.last > 2500) { // idle: wander around the head
      drop.tx = Math.cos(t * 0.45) * 1.25; drop.ty = 0.2 + Math.sin(t * 0.7) * 0.45; drop.tz = 0.35 + Math.sin(t * 0.45) * 0.45;
    }
    drop.vx = (drop.vx + (drop.tx - drop.x) * 0.06) * 0.82;
    drop.vy = (drop.vy + (drop.ty - drop.y) * 0.06) * 0.82;
    drop.vz = (drop.vz + (drop.tz - drop.z) * 0.06) * 0.82;
    drop.x += drop.vx; drop.y += drop.vy; drop.z += drop.vz;
    drop.s += ((m === "big" ? 1 : 0) - drop.s) * 0.06;
    gl.uniform3f(U.BLOB, drop.x, drop.y, drop.z);
    // a short liquid tail behind the drop (capped, so fast moves don't make a long spike)
    const vl = Math.hypot(drop.vx, drop.vy, drop.vz), tk = vl > 0.12 ? 0.12 / vl : 1;
    gl.uniform3f(U.TAIL, drop.x - drop.vx * 3.5 * tk, drop.y - drop.vy * 3.5 * tk, drop.z - drop.vz * 3.5 * tk);
    gl.uniform1f(U.BS, m === "big" ? Math.max(drop.s, 0.001) : 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // copy the head (the middle of the picture) into the little faces
    const sw = H * 0.78, sx = (W - sw) / 2;
    smalls.forEach((s) => {
      const r = s.el.getBoundingClientRect();
      if (!r.width) return;
      const px = Math.round(r.width * Math.min(devicePixelRatio || 1, 2));
      if (s.c.width !== px) { s.c.width = px; s.c.height = Math.round(px * 1.15); }
      s.g.clearRect(0, 0, s.c.width, s.c.height);
      s.g.drawImage(cv, sx, H * 0.02, sw, H * 0.9, 0, 0, s.c.width, s.c.height);
    });
  }
  addEventListener("resize", () => { mode = ""; });
  requestAnimationFrame(frame);
})();
