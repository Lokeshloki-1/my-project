/* ------------------------------------------------------------------
   The AI face: a glass/water face image (face.jpg) drawn in WebGL with
   a water effect. Where the mouse or finger goes, a water drop sits on
   the face like a lens and ripples spread out; now and then a drop falls
   by itself. The lips part while the AI talks, it blinks, and the head
   leans toward the pointer. The same picture fills the small faces.
   Without WebGL the old SVG face stays.
------------------------------------------------------------------- */
(() => {
  const big = document.getElementById("bigface");
  if (!big) return;
  const cv = document.createElement("canvas");
  cv.className = "face3d";
  const gl = cv.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false }) ||
             cv.getContext("experimental-webgl");
  if (!gl) return;

  const AR = 900 / 1270; // the image's width / height
  // where things are on the image (0..1, from the top-left)
  const MOUTH_AT = [0.5, 0.708], EYES_Y = 0.432, EYE_L = 0.285, EYE_R = 0.708;
  const N = 16; // ripples at once
  const SX = 3;  // the canvas spans 3 face-widths, so the water works around the face too

  const VS = "attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}";
  const FS = `
precision highp float;
varying vec2 v;
uniform sampler2D TEX;
uniform float T, MOUTH, BLINK, HOVER, AR, YAW, PITCH;
const float SX = ${SX}.;    // the canvas is this many face-widths wide: water around the face too
uniform vec2 MP;            // the pointer, in image coords
uniform vec4 DROPS[${N}];   // x, y, age (s), strength
const vec2 MC = vec2(${MOUTH_AT[0]}, ${MOUTH_AT[1]});

// ripple height at a point (rings spreading out from each drop)
float wave(vec2 p){
  float s = 0.;
  for (int i = 0; i < ${N}; i++){
    vec4 d = DROPS[i];
    if (d.w <= 0.) continue;
    float x = length(p - vec2(d.x*AR, d.y)) - d.z*.3;
    s += d.w * sin(x*90.) * exp(-x*x*420.) * exp(-d.z*1.4) * smoothstep(0., .06, d.z);
  }
  return s;
}

void main(){
  vec2 uv = vec2((v.x - .5)*SX + .5, v.y), p = vec2(uv.x*AR, uv.y);   // image coords
  vec2 base = uv;
  // turn the head toward the pointer: the face is treated as a rounded shape,
  // so one side squeezes and the other opens up, like a real head turning
  vec2 hc = vec2(.5, .46);
  float dx = (uv.x - hc.x)/.6, dy = (uv.y - hc.y)/.75;
  float tx = asin(clamp(dx, -1., 1.)) - YAW, ty = asin(clamp(dy, -1., 1.)) - PITCH;
  // full turn in the middle of the face, less toward the outline, so the head keeps its shape
  float wx = 1. - smoothstep(.45, .9, abs(dx)), wy = 1. - smoothstep(.5, .95, abs(dy));
  uv.x = mix(uv.x, hc.x + sin(clamp(tx, -1.57, 1.57))*.6, wx);
  uv.y = mix(uv.y, hc.y + sin(clamp(ty, -1.57, 1.57))*.75, wy);
  float turnShade = mix(1., .72 + .28*cos(tx), wx);      // the far side gets a little darker
  // a slow watery shimmer over the whole face
  uv += vec2(sin(uv.y*17. + T*1.1), cos(uv.x*15. + T*.9)) * .0011;
  // ripples bend the picture
  const float e = .0025;
  vec2 g = vec2(wave(p + vec2(e, 0.)) - wave(p - vec2(e, 0.)), wave(p + vec2(0., e)) - wave(p - vec2(0., e))) / (2.*e);
  uv += g*.002;
  // talking: the lower lip drops, the upper lip lifts a touch
  vec2 mq = (uv - MC) / vec2(.16, .07);
  float mw = exp(-dot(mq, mq)*1.6);
  uv.y -= MOUTH * mw * (uv.y > MC.y ? .02 : -.005);
  // blink: the lids slide down over the eyes
  for (int k = 0; k < 2; k++){
    vec2 ec = vec2(k == 0 ? ${EYE_L} : ${EYE_R}, ${EYES_Y});
    vec2 eq = (uv - ec) / vec2(.085, .032);
    float ew = exp(-dot(eq, eq)*1.3);
    uv.y -= BLINK * ew * .03;
  }
  // the water drop under the pointer: a little lens that magnifies
  vec2 dm = (p - vec2(MP.x*AR, MP.y));
  float LR = .075 * HOVER, L = LR > .001 ? length(dm)/LR : 9.;
  float lz = 0.;
  if (L < 1.){
    lz = sqrt(1. - L*L);
    uv -= dm/vec2(AR, 1.) * .45 * lz;
  }
  float inb = step(0., uv.x)*step(uv.x, 1.)*step(0., uv.y)*step(uv.y, 1.);
  vec3 col = texture2D(TEX, uv).rgb * inb * turnShade;
  float inb0 = step(0., base.x)*step(base.x, 1.);
  float face = smoothstep(.03, .16, dot(texture2D(TEX, base, 4.).rgb, vec3(.33))) * inb0;  // where the face is
  // light on the ripples and the drop
  vec3 n = normalize(vec3(-g*.06, 1.));
  vec3 Ld = normalize(vec3(-.4, -.55, .75));
  // shine on the ripples: on the face, and fainter on the water around it
  col += vec3(.75, .85, 1.) * pow(max(dot(n, Ld), 0.), 30.) * length(g)*.3 * (.35 + .65*face);
  col += vec3(.5, .65, 1.) * abs(wave(p))*.35 * (1. - face);
  if (L < 1.){
    vec3 ln = normalize(vec3(dm/LR, lz));
    col += vec3(.9, .95, 1.) * pow(max(dot(reflect(vec3(0., 0., -1.), ln), Ld), 0.), 24.) * .9;
    col += vec3(.55, .7, 1.) * smoothstep(.82, 1., L) * .35;                    // bright rim
    col *= 1. + .25*lz;
    col += vec3(.04, .06, .1)*lz*(1. - face);   // the drop itself shows over the dark background
  }
  // the lips part
  float gap = MOUTH * exp(-pow((uv.y - MC.y)/.011, 2.)) * exp(-pow((uv.x - MC.x)/.1, 2.));
  col *= 1. - gap*.85;
  col *= smoothstep(1., .93, v.y);                       // the neck fades out
  float a = clamp(max(col.r, max(col.g, col.b))*1.5, 0., 1.);
  gl_FragColor = vec4(col, a);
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
  ["TEX", "T", "MOUTH", "BLINK", "HOVER", "AR", "MP", "DROPS", "YAW", "PITCH"].forEach((k) => (U[k] = gl.getUniformLocation(pr, k)));
  gl.uniform1f(U.AR, AR);

  // load the face into a 1024x1024 texture (square, so it can have mipmaps)
  let ready = false;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas"); c.width = c.height = 1024;
    c.getContext("2d").drawImage(img, 0, 0, 1024, 1024);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); }
    catch (_) { cv.remove(); smalls.forEach((s) => s.c.remove()); return; } // can't use the image here: keep the SVG face
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(U.TEX, 0);
    ready = true;
    // swap the SVG faces for this one
    big.classList.add("gl");
    smalls.forEach((s) => s.el.classList.add("gl"));
  };
  img.src = "face.jpg";

  big.prepend(cv);
  const smalls = ["smallface", "storyFace"].map((id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const c = document.createElement("canvas");
    c.className = "face3d-small";
    el.prepend(c);
    return { el, c, g: c.getContext("2d") };
  }).filter(Boolean);

  const hero = document.querySelector(".hero"), stage = document.getElementById("stage");
  const st = { mouth: 0, blink: 0, hover: 0, mx: 0.5, my: 0.45, lx: 0, ly: 0, rx: 0, ry: 0, over: false, last: 0 };
  const drops = [];
  function addDrop(x, y, a) {
    drops.push({ x, y, t0: performance.now() / 1000, a });
    if (drops.length > N) drops.shift();
  }

  // pointer: where it is on the face image
  function onMove(e) {
    st.lx = (e.clientX / innerWidth - 0.5) * 2; st.ly = (e.clientY / innerHeight - 0.5) * 2;
    if (mode === "big") { // measured from the face itself, so it looks right at the pointer
      const fr = big.getBoundingClientRect(), hr0 = hero.getBoundingClientRect();
      const cx = fr.left + fr.width / 2, cy = fr.top + fr.height * 0.42;
      st.lx = Math.max(-1, Math.min(1, (e.clientX - cx) / (hr0.width * 0.45)));
      st.ly = Math.max(-1, Math.min(1, (e.clientY - cy) / (hr0.height * 0.5)));
    }
    if (mode !== "big") return;
    const r = cv.getBoundingClientRect(), hr = hero.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width - 0.5) * SX + 0.5, y = (e.clientY - r.top) / r.height;
    // anywhere over the face or the space around it (inside the hero)
    st.over = e.clientX > hr.left && e.clientX < hr.right && e.clientY > hr.top && e.clientY < hr.bottom && y > -0.05 && y < 1;
    if (!st.over) return;
    const now = performance.now() / 1000;
    // leave ripples behind as it moves
    if (Math.hypot((x - st.mx) * AR, y - st.my) > 0.035 || now - st.last > 0.5) {
      addDrop(x, y, 0.35); st.last = now;
    }
    st.mx = x; st.my = y;
  }
  addEventListener("pointermove", onMove, { passive: true });
  addEventListener("pointerdown", (e) => {
    onMove(e);
    if (st.over) addDrop(st.mx, st.my, 1);
  }, { passive: true });
  addEventListener("pointerleave", () => (st.over = false));
  addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") st.over = false; }); // finger lifted
  document.addEventListener("pointerout", (e) => { if (!e.relatedTarget) st.over = false; });

  // blink now and then
  (function blink() {
    st.blinkUntil = performance.now() + 150;
    setTimeout(blink, 2600 + Math.random() * 3500);
  })();

  let mode = "", W = 0, H = 0;
  function size(m) {
    const b = big.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 1.25);
    const h = m === "big" ? Math.max(240, Math.round(b.height * dpr)) : 300;
    const w = Math.round(h * AR * SX);
    if (w !== W || h !== H) { W = cv.width = w; H = cv.height = h; gl.viewport(0, 0, w, h); }
  }
  function wanted() {
    if (hero.classList.contains("clone")) return "big";
    const hr = hero.getBoundingClientRect();
    if (hr.bottom > 0 && hr.top < innerHeight) return "small";
    if (stage && stage.dataset.scene === "end") return "small";
    return "off";
  }

  const dropData = new Float32Array(N * 4);
  function frame(now) {
    requestAnimationFrame(frame);
    if (!ready || document.hidden) return;
    const m = wanted();
    if (m === "off") return;
    if (m !== mode) { mode = m; size(m); }
    const t = now / 1000;
    const talking = window.__ai && window.__ai.talking && window.__ai.talking();
    const mt = talking ? 0.25 + 0.75 * Math.abs(Math.sin(t * 13)) * (0.45 + 0.55 * Math.sin(t * 3.7)) : 0;
    st.mouth += (mt - st.mouth) * 0.3;
    st.blink += ((now < (st.blinkUntil || 0) ? 1 : 0) - st.blink) * 0.5;
    st.hover += ((m === "big" && st.over ? 1 : 0) - st.hover) * 0.12;
    // the head leans toward the pointer
    const tilt = !window.__faceTilt || window.__faceTilt();
    st.rx += ((tilt ? st.lx : 0) - st.rx) * 0.06; st.ry += ((tilt ? st.ly : 0) - st.ry) * 0.06;
    cv.style.transform = `translateX(calc(-50% + ${(st.rx * 14).toFixed(1)}px)) perspective(900px) rotateY(${(st.rx * 4).toFixed(2)}deg)`;

    dropData.fill(0);
    drops.forEach((d, i) => {
      const age = t - d.t0;
      if (age > 3.5) return;
      dropData.set([d.x, d.y, age, d.a], i * 4);
    });
    gl.uniform4fv(U.DROPS, dropData);
    gl.uniform1f(U.T, t);
    gl.uniform1f(U.MOUTH, Math.max(0, st.mouth));
    gl.uniform1f(U.BLINK, st.blink);
    gl.uniform1f(U.HOVER, st.hover);
    gl.uniform1f(U.YAW, st.rx * 0.45);   // up to about 25 degrees left or right
    gl.uniform1f(U.PITCH, st.ry * 0.15);
    gl.uniform2f(U.MP, st.mx, st.my);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // the small faces show the head and face, down to the chin
    smalls.forEach((s) => {
      const r = s.el.getBoundingClientRect();
      if (!r.width) return;
      const px = Math.round(r.width * Math.min(devicePixelRatio || 1, 2));
      if (s.c.width !== px) { s.c.width = px; s.c.height = Math.round(px * 1.15); }
      s.g.clearRect(0, 0, s.c.width, s.c.height);
      const fw = W / SX; // just the face, from the middle of the canvas
      s.g.drawImage(cv, fw, 0, fw, fw * 1.15, 0, 0, s.c.width, s.c.height);
    });
  }
  addEventListener("resize", () => { mode = ""; });
  requestAnimationFrame(frame);
})();
