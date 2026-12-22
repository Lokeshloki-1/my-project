/* ------------------------------------------------------------------
   The AI face: the face image (face.jpg) drawn in WebGL, exactly as the
   picture. Around it, where the mouse or finger goes, a water drop and
   ripples show on the dark space; the face itself is never bent. Only the
   lips move, in step with the voice. The same picture fills the small faces.
   Scrolling or moving fast over it melts the face into liquid chrome with
   rainbow edges over the face and the whole background, showing a pixel
   skull on a circuit board underneath; when
   things calm down it flows back into the face.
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
  const SX = 3;  // for the small faces: the canvas spans 3 face-widths
  const KX = 6, KY = 3; // the skull texture: the face in the middle, circuit board all around

  const VS = "attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}";
  const FS = `
precision highp float;
varying vec2 v;
uniform sampler2D TEX, MASK;  // MASK: white where the face is
uniform sampler2D SK;         // the pixel skull and circuit board, over the whole canvas
uniform float MELT;           // 0: the face; 1: melted away to the skull
uniform float CLOSE;          // 1 while it is closing: the face washes back in softly, the tubes thin out
uniform float CUT;            // the melt stays above this line (canvas y, 0..1): the clone's text panel stays clear
uniform float T, MOUTH, HOVER, AR;
uniform vec4 FR;            // where the face picture sits on the canvas: x, y, width, height (0..1)
const vec2 K = vec2(${KX}., ${KY}.);   // the skull texture spans this many face widths and heights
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

float hash(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7)))*43758.5453); }
float vnoise(vec2 q){
  vec2 i = floor(q), u = fract(q); u = u*u*(3. - 2.*u);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y);
}
float fbm(vec2 q){ float s = 0., a = .5; for (int i = 0; i < 3; i++){ s += a*vnoise(q); q *= 2.03; a *= .5; } return s; }
// the melt: where the liquid has eaten the face (>0) or not (<0)
float meltField(vec2 q, vec2 mp){
  float n = fbm(q*1.7 + vec2(T*.16, -T*.12) + .4*vec2(sin(T*.3 + q.y*3.), cos(T*.25 + q.x*3.)));
  // spreads from the middle over the face and the whole background, gathering near the pointer
  float d = length(q - mp);
  return n*1.3 - 1.25 + MELT*1.7 + MELT*HOVER*.3*exp(-d*d/.06) - .3*length((q - vec2(.5*AR, .45))*vec2(.75, 1.));
}

// the face as a dark grey mask: the picture's light and shade, without its colours
float tone(vec3 c){ return pow(dot(c, vec3(.3, .4, .3)), .95) * .85; }

void main(){
  vec2 uv = (v - FR.xy) / FR.zw, p = vec2(uv.x*AR, uv.y);   // image coords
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
  vec3 col0f = texture2D(TEX, uv).rgb * inb;
  vec3 col = mix(col0f, vec3(tone(col0f)) * vec3(.96, .98, 1.), smoothstep(.35, .75, face));
  // a thin silver line round the mask's outline
  float m0 = texture2D(MASK, base).r * inb0;
  col += vec3(.5, .52, .56) * smoothstep(.05, .5, m0) * smoothstep(.95, .5, m0) * 1.2;
  float a0 = 0.;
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
  // the melt: liquid chrome with rainbow edges eats the face and shows the skull underneath
  if (MELT > .003){
    vec3 col0 = col;
    float fade = smoothstep(CUT, CUT - .06, v.y);   // the whole screen above the clone's text panel
    vec2 mp = vec2(MP.x*AR, MP.y);
    // 1) the melt front: inside it the skull shows
    float fm = meltField(p, mp);
    const float h = .006;
    vec2 gm = vec2(meltField(p + vec2(h, 0.), mp) - fm, meltField(p + vec2(0., h), mp) - fm) / h;
    float d1 = fm / max(length(gm), .2);                     // distance to the front, in image units
    float soft = mix(.004, .14, CLOSE);                      // closing: a wide, blurry hand-over
    float inside = smoothstep(-soft, soft, d1);
    // 2) loose ribbons of liquid that keep swirling around, even once the skull is all out
    vec2 rq = p*1.25 + vec2(T*.09, -T*.07);
    float rf = fbm(rq) - .5;
    vec2 gr = vec2(fbm(rq + vec2(h*1.25, 0.)) - .5 - rf, fbm(rq + vec2(0., h*1.25)) - .5 - rf) / h;
    float d2 = rf / max(length(gr), .2);
    // the nearer tube wins; ribbons are thinner and only show once the melt has begun
    float TH1 = .075 * (1. - .85*CLOSE), TH2 = .034 * smoothstep(.15, .7, MELT) * (1. - .9*CLOSE);
    float t1 = abs(d1) / TH1, t2 = TH2 > .002 ? abs(d2) / TH2 : 9.;
    float tt = min(t1, t2);
    vec2 nd = t1 < t2 ? normalize(gm + 1e-5) * sign(d1) : normalize(gr + 1e-5) * sign(d2);
    float onTube = 1. - smoothstep(.85, 1., tt);
    float prof = sqrt(max(0., 1. - tt*tt));                  // the tube's round cross-section
    vec3 nrm = normalize(vec3(nd * tt, prof + .08));
    // 3) what is seen through the glass: bent by the tube, the colours split at the sides
    vec2 refr = nrm.xy * .11 * onTube;                       // thick glass: bends a lot
    vec2 skuv = (base - .5) / K + .5;
    vec2 ks = vec2(1./(K.x*AR), 1./K.y) * 1.6;
    vec3 under;
    for (int c = 0; c < 3; c++){
      float s = 1. + (float(c) - 1.) * .5;                   // strong rainbow split
      vec2 o = refr * s;
      float fc = tone(texture2D(TEX, base - o).rgb) * step(0., base.x - o.x) * step(base.x - o.x, 1.);
      float sc = texture2D(SK, skuv - o*ks)[c];
      under[c] = mix(fc, sc, inside);
    }
    // the circuit board behind the skull is alive: signals run along the traces, chips flicker
    float skull = 1. - smoothstep(.36, .44, length((base - vec2(.5, .47)) * vec2(1.05, .78)));
    float trace = smoothstep(.25, .55, under.g);
    float run = pow(.5 + .5*sin(dot(skuv, vec2(61., 37.)) * 3. - T*5.), 30.)
              + pow(.5 + .5*sin(dot(skuv, vec2(-29., 53.)) * 3. - T*3.7 + 1.7), 30.);
    vec2 cell = floor(skuv * vec2(90., 45.));
    float blink = step(.94, hash(cell + floor(T*4.))) * .6;
    under += vec3(.55, .75, 1.) * trace * (run*1.1 + blink) * inside * (1. - skull);
    // 4) the liquid metal: a mirror of a soft studio, rainbow at the thin edges, a hard white glint
    vec3 rd = reflect(vec3(0., 0., -1.), nrm);
    float env = smoothstep(-.15, .6, rd.y*-.8 + .25*sin(rd.x*5. + T*.4)) * .85 + .1;
    vec3 rb = .5 + .5*cos(6.2832*(tt*.9 + T*.15 + p.y*.8 + vec3(0., .33, .67)));
    float spec = pow(max(dot(rd, normalize(vec3(-.45, -.6, .65))), 0.), 40.);
    // clear glass: what's behind, a little light mirrored, a rainbow film, hard white glints and edges
    float rim = exp(-pow((tt - .9) / .07, 2.));
    vec3 tube = under * 1.05 + vec3(env) * .12 + rb * smoothstep(.2, 1., tt) * .6 + vec3(1.) * (spec * 1.8 + rim * .55);
    col = mix(under, tube, onTube);
    // 5) a soft rainbow haze drifting over the dark parts
    float haze = fbm(p*.9 - vec2(T*.05, T*.04));
    vec3 hz = .5 + .5*cos(6.2832*(haze*2. + T*.05 + vec3(0., .33, .67)));
    col += hz * smoothstep(.45, .8, haze) * (.07 + .25*CLOSE) * MELT * (1. - inside*.6);
    // closing: the face comes back through a soft, colour-split blur
    if (CLOSE > .01){
      vec3 bl = vec3(0.);
      for (int c = 0; c < 3; c++){
        vec2 o = vec2(.012 * (float(c) - 1.), 0.);
        bl[c] = texture2D(TEX, base + o, 3.)[c];
      }
      float wash = CLOSE * (1. - inside) * smoothstep(-.3, 0., d1);
      col = mix(col, bl * 1.15 + hz * .05, wash * .6);
    }
    col = mix(col0, col, fade);
    a0 = max(a0, max(inside, onTube) * fade);
  }
  // the lips part
  float gap = MOUTH * exp(-pow((uv.y - MC.y)/.011, 2.)) * exp(-pow((uv.x - MC.x)/.1, 2.));
  col *= 1. - gap*.85;
  col *= max(smoothstep(1., .93, base.y), a0);           // the neck fades out (not the melt)
  // the face is solid (it is dark glass, the stars must not show through it); around it, by brightness
  float a = clamp(max(max(max(col.r, max(col.g, col.b))*1.5, face*smoothstep(1., .93, base.y)), a0), 0., 1.);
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
  ["TEX", "MASK", "SK", "MELT", "CLOSE", "CUT", "FR", "T", "MOUTH", "HOVER", "AR", "MP", "DROPS"].forEach((k) => (U[k] = gl.getUniformLocation(pr, k)));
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

  // the pixel skull on a circuit board, drawn here (no image file), on texture unit 2
  function makeSkull() {
    const FH = 150, LH = FH * KY, LW = Math.round(FH * AR * KX);   // low-res pixel grid; the face is the middle cell
    const lo = document.createElement("canvas"); lo.width = LW; lo.height = LH;
    const g = lo.getContext("2d");
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    g.fillStyle = "#050505"; g.fillRect(0, 0, LW, LH);
    // circuit board: traces, pads and chips
    g.lineWidth = 1; g.lineCap = "square";
    for (let i = 0; i < 300; i++) {
      let x = Math.floor(rnd() * LW), y = Math.floor(rnd() * LH);
      g.strokeStyle = `rgb(${70 + rnd() * 70 | 0},${70 + rnd() * 70 | 0},${70 + rnd() * 70 | 0})`;
      g.beginPath(); g.moveTo(x + .5, y + .5);
      for (let k = 0; k < 4; k++) {
        if (rnd() < .5) x += Math.round((rnd() - .5) * 40); else y += Math.round((rnd() - .5) * 30);
        g.lineTo(x + .5, y + .5);
      }
      g.stroke();
      g.beginPath(); g.arc(x + .5, y + .5, 1.5 + rnd() * 2, 0, 7); g.stroke();
    }
    for (let i = 0; i < 110; i++) {
      const x = rnd() * LW | 0, y = rnd() * LH | 0, w = 6 + rnd() * 14 | 0, hh = 4 + rnd() * 9 | 0;
      g.fillStyle = "#151515"; g.fillRect(x, y, w, hh);
      g.strokeStyle = "#8a8a8a"; g.strokeRect(x + .5, y + .5, w, hh);
      for (let k = 2; k < w; k += 3) { g.fillStyle = "#9a9a9a"; g.fillRect(x + k, y - 1, 1, 1); g.fillRect(x + k, y + hh + 1, 1, 1); }
    }
    // the skull, over the face (the middle third)
    const cx = LW / 2, s = FH / 160, top = FH * (KY - 1) / 2;
    g.lineWidth = 1;
    const P = (x, y) => [cx + x * s, top + y * s];
    g.fillStyle = "#000"; g.beginPath(); g.ellipse(cx, top + 78 * s, 58 * s, 76 * s, 0, 0, 7); g.fill();
    const bone = g.createLinearGradient(0, 8 * s, 0, 140 * s);
    bone.addColorStop(0, "#f4f4f4"); bone.addColorStop(.55, "#bdbdbd"); bone.addColorStop(1, "#7d7d7d");
    g.fillStyle = bone;
    g.beginPath(); g.ellipse(...P(0, 52), 42 * s, 44 * s, 0, 0, 7); g.fill();          // cranium
    g.beginPath(); g.ellipse(...P(0, 84), 40 * s, 22 * s, 0, 0, 7); g.fill();          // cheekbones
    g.beginPath(); g.moveTo(...P(-28, 96)); g.lineTo(...P(28, 96)); g.lineTo(...P(24, 128));
    g.quadraticCurveTo(...P(0, 140), ...P(-24, 128)); g.closePath(); g.fill();         // jaw
    // eye sockets: dark, with rings and a spark in each
    [-17, 17].forEach((ex) => {
      g.fillStyle = "#0a0a0a"; g.beginPath(); g.ellipse(...P(ex, 78), 13 * s, 12 * s, 0, 0, 7); g.fill();
      g.strokeStyle = "#5c5c5c"; g.beginPath(); g.ellipse(...P(ex, 78), 9 * s, 8 * s, 0, 0, 7); g.stroke();
      g.strokeStyle = "#333"; g.beginPath(); g.ellipse(...P(ex, 78), 5 * s, 4.5 * s, 0, 0, 7); g.stroke();
      g.fillStyle = "#fff"; g.fillRect(...P(ex - 1, 77), 2 * s, 2 * s);
    });
    // nose
    g.fillStyle = "#0a0a0a"; g.beginPath(); g.moveTo(...P(0, 88)); g.lineTo(...P(-6, 100)); g.lineTo(...P(6, 100)); g.closePath(); g.fill();
    // teeth: two rows of blocks
    g.fillStyle = "#111"; g.fillRect(...P(-22, 106), 44 * s, 20 * s);
    for (let r = 0; r < 2; r++) for (let k = -5; k < 5; k++) {
      g.fillStyle = r ? "#cfcfcf" : "#f0f0f0";
      g.fillRect(...P(k * 4.4 + .6, 107 + r * 10), 3.4 * s, 8 * s);
    }
    // hairline cracks running down from the top of the cranium, with small branches
    g.strokeStyle = "#2a2a2a";
    const crack = (x, y, len, dx) => {
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < len; k++) {
        x += dx + (rnd() - .5) * 3 * s; y += (1.5 + rnd() * 2) * s; g.lineTo(x, y);
        if (rnd() < .18 && len > 3) { g.stroke(); crack(x, y, 3, (rnd() - .5) * 3 * s); g.beginPath(); g.moveTo(x, y); }
      }
      g.stroke();
    };
    [-24, -8, 9, 22].forEach((ox) => { const [x, y] = P(ox + (rnd() - .5) * 4, 12 + Math.abs(ox) * .25); crack(x, y, 7 + (rnd() * 4 | 0), ox * .02 * s); });
    // posterize, then scale up with hard pixels and scanlines
    const id = g.getImageData(0, 0, LW, LH), d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const l = (d[i] + d[i + 1] + d[i + 2]) / 3, x = (i / 4) % LW, y = (i / 4 / LW) | 0;
      const dith = ((x + y) & 1) * 18 - 9;
      const q = Math.round((l + dith) / 255 * 5) / 5 * 255;
      d[i] = d[i + 1] = d[i + 2] = q;
    }
    g.putImageData(id, 0, 0);
    const big2 = document.createElement("canvas"); big2.width = LW * 4; big2.height = LH * 4;
    const G = big2.getContext("2d"); G.imageSmoothingEnabled = false;
    G.drawImage(lo, 0, 0, big2.width, big2.height);
    G.fillStyle = "rgba(0,0,0,.22)";
    for (let y = 0; y < big2.height; y += 3) G.fillRect(0, y, big2.width, 1);
    return big2;
  }
  const skTex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, skTex);
  try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, makeSkull()); } catch (_) {}
  ["TEXTURE_WRAP_S", "TEXTURE_WRAP_T"].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, gl[k], gl.CLAMP_TO_EDGE));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.uniform1i(U.SK, 2);
  gl.activeTexture(gl.TEXTURE0);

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

  // the canvas covers the whole hero, so the melt and the circuit board fill the screen
  big.parentNode.insertBefore(cv, big);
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
    const hr = hero.getBoundingClientRect();
    const x = (e.clientX - hr.left - fr.x) / fr.w, y = (e.clientY - hr.top - fr.y) / fr.h;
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
  // scrolling, or moving fast, stirs the liquid; it settles back into the face after a few seconds
  let energy = 0, lastP = null;
  let lastStir = 0;
  const stir = (k) => {
    if (mode !== "big") return;
    energy = Math.max(0, Math.min(1.05, energy + k));
    if (k > 0) lastStir = performance.now();
  };
  // only scrolling over the face itself stirs the liquid (then the page stays put);
  // anywhere else the page scrolls as usual and the skull doesn't come
  const keepsScroll = (t) => t && t.closest && t.closest(".answer, .chips, input, textarea, button, a");
  function onFace(cx, cy) {
    if (mode !== "big") return false;
    const hr = hero.getBoundingClientRect();
    const x = (cx - hr.left - fr.x) / fr.w, y = (cy - hr.top - fr.y) / fr.h;
    return x > 0.06 && x < 0.94 && y > 0.02 && y < 0.9;
  }
  addEventListener("wheel", (e) => {
    if (mode !== "big" || keepsScroll(e.target) || e.ctrlKey || !onFace(e.clientX, e.clientY)) return;
    e.preventDefault();
    stir(Math.min(Math.abs(e.deltaY) + Math.abs(e.deltaX), 200) * 0.0013); // the more you scroll, the more skull
  }, { passive: false });
  addEventListener("pointermove", (e) => {
    const t = performance.now();
    if (lastP && onFace(e.clientX, e.clientY)) {
      const v = Math.hypot(e.clientX - lastP.x, e.clientY - lastP.y) / Math.max(8, t - lastP.t); // px per ms
      if (v > 0.8) stir((v - 0.8) * 0.02);
    }
    lastP = { x: e.clientX, y: e.clientY, t };
  }, { passive: true });
  let touchY = null;
  let touchOnFace = false;
  addEventListener("touchmove", (e) => {
    if (mode !== "big" || !touchOnFace || keepsScroll(e.target)) { touchY = null; return; }
    if (e.cancelable) e.preventDefault();
    const tt = e.touches[0];
    const y = tt && tt.clientY;
    if (tt) onMove({ clientX: tt.clientX, clientY: tt.clientY });   // the melt follows the finger
    if (touchY != null && y != null) stir(Math.min(Math.abs(y - touchY), 60) * 0.0018);
    touchY = y;
  }, { passive: false });
  addEventListener("touchend", () => (touchY = null), { passive: true });
  // the first touch on the face sets where the finger is, so the liquid follows it
  addEventListener("touchstart", (e) => {
    const tt = e.touches[0];
    touchY = tt ? tt.clientY : null;
    touchOnFace = !!tt && onFace(tt.clientX, tt.clientY);   // a swipe that starts on the face
  }, { passive: true });
  window.__faceMelt = (k) => stir(k == null ? 1 : k);
  window.__faceMeltLevel = () => [energy, st.melt || 0];
  addEventListener("pointerdown", (e) => {
    onMove(e);
    if (st.over) addDrop(st.mx, st.my, 1);
  }, { passive: true });
  addEventListener("pointerleave", () => (st.over = false));
  addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") st.over = false; }); // finger lifted
  document.addEventListener("pointerout", (e) => { if (!e.relatedTarget) st.over = false; });


  let mode = "", W = 0, H = 0;
  // the face's box in the hero, in CSS px (from the layout, so the open animation doesn't shift it)
  const fr = { x: 0, y: 0, w: 1, h: 1 };
  function size(m) {
    const dpr = Math.min(devicePixelRatio || 1, m === "big" ? 1 : 1.25);   // the full-screen melt is heavy: 1 px per CSS px
    let w, h;
    if (m === "big") {
      w = Math.round(hero.clientWidth * dpr); h = Math.round(hero.clientHeight * dpr);
      fr.h = big.offsetHeight; fr.w = fr.h * AR;
      fr.x = big.offsetLeft - fr.w / 2; fr.y = big.offsetTop;   // the box is centred on its left (translate -50%)
      const panel = hero.querySelector(".hero__bottom");
      gl.uniform1f(U.CUT, panel ? panel.offsetTop / hero.clientHeight : 1);
      gl.uniform4f(U.FR, fr.x / hero.clientWidth, fr.y / hero.clientHeight, fr.w / hero.clientWidth, fr.h / hero.clientHeight);
    } else {
      h = (window.__storyFP || 0) > 0.15 ? 600 : 300; w = Math.round(h * AR * SX);   // sharper when the story face is big
      gl.uniform4f(U.FR, 1 / SX, 0, 1 / SX, 1);
      gl.uniform1f(U.CUT, 1.2);
    }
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
    else if (m === "small" && H !== ((window.__storyFP || 0) > 0.15 ? 600 : 300)) size(m);
    const t = now / 1000;
    // the mouth follows the real voice (see mouthNow in app.js)
    const mt = window.__ai && window.__ai.mouth ? window.__ai.mouth(t) : 0;
    st.mouth += (mt - st.mouth) * 0.45;
    st.hover += ((m === "big" && st.over ? 1 : 0) - st.hover) * 0.12;
    const dt = Math.min(0.1, (now - (st.lastT || now)) / 1000); st.lastT = now;
    // as in the reference: it builds while you keep scrolling, and about a second after you stop
    // it closes: the face washes back in, soft and blurred, over the skull
    if (window.__faceHold) lastStir = now;                      // tests: hold it open
    const idle = now - lastStir > 250;
    energy = Math.max(0, energy - dt * (idle ? 1.8 : 0.05));
    const goal = m === "big" ? Math.min(1, energy) : 0;
    st.melt = (st.melt || 0) + (goal - (st.melt || 0)) * Math.min(1, dt * (goal > (st.melt || 0) ? 3 : 3.5));
    st.close = (st.close || 0) + ((idle && st.melt > 0.01 ? 1 : 0) - (st.close || 0)) * Math.min(1, dt * 4);
    // the head leans toward the pointer
    const tilt = !window.__faceTilt || window.__faceTilt();
    st.rx += ((tilt ? st.lx : 0) - st.rx) * 0.06; st.ry += ((tilt ? st.ly : 0) - st.ry) * 0.06;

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
    gl.uniform1f(U.MELT, st.melt);
    gl.uniform1f(U.CLOSE, st.close || 0);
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
      if (mode !== "small") return;
      const fw = W / SX; // just the face, from the middle of the canvas
      s.g.drawImage(cv, fw, 0, fw, fw * 1.15, 0, 0, s.c.width, s.c.height);
    });
  }
  addEventListener("resize", () => { mode = ""; });
  requestAnimationFrame(frame);
})();
