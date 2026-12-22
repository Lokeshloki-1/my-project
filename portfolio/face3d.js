/* ------------------------------------------------------------------
   The AI face: the face image (face.jpg) drawn in WebGL, exactly as the
   picture. Around it, where the mouse or finger goes, a water drop and
   ripples show on the dark space; the face itself is never bent. Only the
   lips move, in step with the voice. The same picture fills the small faces.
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
  const MOUTH_AT = [0.5, 0.712];
  const N = 16; // ripples at once
  const SX = 3;  // the canvas spans 3 face-widths, so the water works around the face too

  const VS = "attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}";
  const FS = `
precision highp float;
varying vec2 v;
uniform sampler2D TEX, MASK;  // MASK: white where the face is
uniform float T, MOUTH, HOVER, AR;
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
  // where the face is: the face itself is never bent or covered, it stays exactly as the picture
  float inb0 = step(0., base.x)*step(base.x, 1.);
  float face = texture2D(MASK, base).r * inb0;
  float bg = 1. - face;
  // ripples: only on the dark space around the face
  const float e = .0025;
  vec2 g = vec2(wave(p + vec2(e, 0.)) - wave(p - vec2(e, 0.)), wave(p + vec2(0., e)) - wave(p - vec2(0., e))) / (2.*e);
  uv += g*.002*bg;
  // talking: the lower lip drops a little, the upper lip lifts a touch
  vec2 mq = (uv - MC) / vec2(.16, .07);
  float mw = exp(-dot(mq, mq)*1.6);
  uv.y -= MOUTH * mw * (uv.y > MC.y ? .016 : -.004);
  // the water drop under the pointer (around the face only)
  vec2 dm = (p - vec2(MP.x*AR, MP.y));
  float LR = .075 * HOVER, L = LR > .001 ? length(dm)/LR : 9.;
  float lz = 0.;
  if (L < 1.){
    lz = sqrt(1. - L*L);
    uv -= dm/vec2(AR, 1.) * .45 * lz * bg;
  }
  float inb = step(0., uv.x)*step(uv.x, 1.)*step(0., uv.y)*step(uv.y, 1.);
  vec3 col = texture2D(TEX, uv).rgb * inb;
  vec3 n = normalize(vec3(-g*.06, 1.));
  vec3 Ld = normalize(vec3(-.4, -.55, .75));
  col += (vec3(.75, .85, 1.) * pow(max(dot(n, Ld), 0.), 30.) * length(g)*.3 + vec3(.5, .65, 1.) * abs(wave(p))*.35) * bg;
  if (L < 1.){
    vec3 ln = normalize(vec3(dm/LR, lz));
    col += (vec3(.9, .95, 1.) * pow(max(dot(reflect(vec3(0., 0., -1.), ln), Ld), 0.), 24.) * .9
          + vec3(.55, .7, 1.) * smoothstep(.82, 1., L) * .35 + vec3(.04, .06, .1)*lz) * bg;
  }
  // the pointer on the face: a rainbow sheen like light through a soap film, following the face's shine
  float rd = length(dm);
  float rw = face * HOVER * exp(-rd*rd/(.2*.2));
  if (rw > .002){
    float lum = dot(col, vec3(.33));
    float hue = rd*5. + lum*2.2 + (p.x*.7 - p.y*.5)*3. - T*.35;
    vec3 rb = .5 + .5*cos(6.2832*(hue + vec3(0., .33, .67)));
    col = mix(col, col*rb*2.2, rw*.7);                 // the shine on the face turns rainbow
    col += rb * rw * (.05 + .55*lum);                  // and a soft rainbow glow over it
  }
  // the lips part
  float gap = MOUTH * exp(-pow((uv.y - MC.y)/.011, 2.)) * exp(-pow((uv.x - MC.x)/.1, 2.));
  col *= 1. - gap*.85;
  col *= smoothstep(1., .93, v.y);                       // the neck fades out
  // the face is solid (it is dark glass, the stars must not show through it); around it, by brightness
  float a = clamp(max(max(col.r, max(col.g, col.b))*1.5, face*smoothstep(1., .93, v.y)), 0., 1.);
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
  ["TEX", "MASK", "T", "MOUTH", "HOVER", "AR", "MP", "DROPS"].forEach((k) => (U[k] = gl.getUniformLocation(pr, k)));
  gl.uniform1f(U.AR, AR);

  // the face's outline (white inside), on texture unit 1; until it loads, nothing counts as face
  const maskTex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, maskTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  ["TEXTURE_WRAP_S", "TEXTURE_WRAP_T"].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, gl[k], gl.CLAMP_TO_EDGE));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.uniform1i(U.MASK, 1);
  gl.activeTexture(gl.TEXTURE0);
  const maskImg = new Image();
  maskImg.onload = () => {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, maskTex);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, maskImg); } catch (_) {}
    gl.activeTexture(gl.TEXTURE0);
  };
  maskImg.src = "face-mask.png";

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
    // the mouth follows the real voice (see mouthNow in app.js)
    const mt = window.__ai && window.__ai.mouth ? window.__ai.mouth(t) : 0;
    st.mouth += (mt - st.mouth) * 0.45;
    st.hover += ((m === "big" && st.over ? 1 : 0) - st.hover) * 0.12;
    // the head leans toward the pointer
    const tilt = !window.__faceTilt || window.__faceTilt();
    st.rx += ((tilt ? st.lx : 0) - st.rx) * 0.06; st.ry += ((tilt ? st.ly : 0) - st.ry) * 0.06;
    cv.style.transform = "translateX(-50%)"; // the face stays still, as the picture

    dropData.fill(0);
    drops.forEach((d, i) => {
      const age = t - d.t0;
      if (age > 3.5) return;
      dropData.set([d.x, d.y, age, d.a], i * 4);
    });
    gl.uniform4fv(U.DROPS, dropData);
    gl.uniform1f(U.T, t);
    gl.uniform1f(U.MOUTH, Math.max(0, st.mouth));
    gl.uniform1f(U.HOVER, st.hover);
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
