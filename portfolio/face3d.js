/* ------------------------------------------------------------------
   The AI face: the face image (face.jpg) drawn in WebGL, exactly as the
   picture. Around it, where the mouse or finger goes, a water drop and
   ripples show on the dark space; the face itself is never bent. Only the
   lips move, in step with the voice. The same picture fills the small faces.
   The mouse (or a finger) paints liquid behind it, which stays where it was
   painted. Each stroke makes it thicker; where it is thick enough it opens, first
   full of strings that snap one by one, then a pixel skull on a circuit board shows.
   It slowly dries, so what was painted first closes first, like smoke.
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
uniform sampler2D DYE;        // the painted liquid: r half its thickness, g how long it has been open, b how freshly painted, a where it has been painted lately
uniform float ASP, MELT;      // canvas width / height; MELT: is there any liquid at all
uniform float CUT;            // the melt stays above this line (canvas y, 0..1): the clone's text panel stays clear
uniform float T, MOUTH, HOVER, AR;
uniform float SHOW;           // 0: all dark .. 1: the face is there
uniform vec3 CUR;             // the drop resting under the cursor: where on the canvas, and how thick
uniform vec3 WARP;            // the pointer on the face: where (image coords) and how strong
uniform vec2 ROT;             // how far the head is turned: x sideways, y up and down (-1..1)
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

// without sin(): some phone and tablet GPUs round it differently from cell to cell, which shows as torn squares
float hash(vec2 q){
  vec3 a = fract(vec3(q.xyx)*.1031);
  a += dot(a, a.yzx + 33.33);
  return fract((a.x + a.y)*a.z);
}
vec3 spectrum(float u){ return clamp(1.25 - abs(vec3(u) - vec3(.12, .48, .84))*2.9, 0., 1.); }   // red, green, blue
float vnoise(vec2 q){
  vec2 i = floor(q), u = fract(q); u = u*u*(3. - 2.*u);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y);
}
float fbm(vec2 q){ float s = 0., a = .5; for (int i = 0; i < 3; i++){ s += a*vnoise(q); q *= 2.03; a *= .5; } return s; }
// the skull sits a little higher and smaller than the face, so its teeth clear the buttons
vec2 skAt(vec2 b){ return (b - vec2(.5, .02))*1.15 + vec2(.5, .02); }
// mostly the softened field, so the liquid always has a broad, rounded lip, plus the fine swirls
// the skull picture
// its chains run (columns at 58, 154, 250 units either side of the middle): one goes up, the next down
float skull_at(vec2 b){
  vec2 q = (skAt(b) - .5)/K + .5;
  float x = (q.x - .5)*900.*AR, d = abs(x)/1.049, n = floor((d - 58.)/96. + .5);
  if (n >= 0. && abs(d - 58. - 96.*n) < 5.4) q.y = fract(q.y + T*.12*sign(x)*(mod(n, 2.) < .5 ? 1. : -1.));
  return texture2D(SK, q).r;
}
// how thick the liquid is here: what has been painted, and the small drop under the cursor
float thick(vec2 c){
  vec2 o = (c - CUR.xy)*vec2(ASP, 1.);
  float an = atan(o.y, o.x + 1e-5), r = .052*(1. + .06*sin(an*2. + T*.7) + .04*sin(an*3. - T*.9));
  return texture2D(DYE, vec2(c.x, 1. - c.y)).r*2. + CUR.z*exp(-dot(o, o)/(r*r));
}
float line(float x, float w){ return exp(-x*x/(w*w)); }
// the face as a dark grey mask: the picture's light and shade, without its colours
float tone(vec3 c){ float l = dot(c, vec3(.3, .4, .3)); return .05*smoothstep(0., .04, l) + .40*pow(l, .85); }

void main(){
  vec2 uv = (v - FR.xy) / FR.zw;                               // image coords
  // the head turns: what is nearer (the middle of the face) moves further than the rim
  vec2 el = (uv - vec2(.5, .45)) / vec2(.50, .56);
  float deep = max(0., 1. - dot(el, el));
  uv -= ROT * (vec2(.12, .07) * deep + vec2(.03, .018));     // the middle swings furthest, the whole head follows a little
  // round the pointer the light on the skin splits into colours; the skin itself keeps still
  vec2 wd = (uv - WARP.xy)*vec2(AR, 1.);
  float wr = length(wd), ww = WARP.z * exp(-wr*wr/(.11*.11));
  vec2 wdir = wd/(wr + .001)/vec2(AR, 1.);
  vec2 ca = wdir*.018 * ww;                     // red and blue come apart
  vec2 p = vec2(uv.x*AR, uv.y);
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
  uv.y -= MOUTH * mw * (uv.y > MC.y ? .03 : -.007);
  // (the glassy liquid took the place of the water drop under the pointer)
  vec2 dm = (p - vec2(MP.x*AR, MP.y));
  float LR = 0., L = LR > .001 ? length(dm)/LR : 9.;
  float lz = 0.;
  if (L < 1.){
    lz = sqrt(1. - L*L);
    uv -= dm/vec2(AR, 1.) * .45 * lz * bg;
  }
  float inb = step(0., uv.x)*step(uv.x, 1.)*step(0., uv.y)*step(uv.y, 1.);
  vec3 col0f = texture2D(TEX, uv).rgb * inb;
  vec3 col = mix(col0f, vec3(tone(col0f)) * vec3(.96, .98, 1.), smoothstep(.35, .75, face));
  if (ww > .004){
    vec3 split = vec3(tone(texture2D(TEX, uv + ca).rgb)*1.3, tone(col0f), tone(texture2D(TEX, uv - ca).rgb)*1.45) * inb;
    vec3 film = .5 + .5*cos(6.2832*(wr*5. - T*.4 + (p.x - p.y)*2. + vec3(0., .33, .67)));
    col = mix(col, split + film*(.04 + tone(col0f)*.5), min(1., ww*1.5) * face);
  }
  // the light stays where it is while the head turns, so the side turned to it brightens
  col *= 1. + face * clamp(dot(ROT, vec2(-el.x*.9, -el.y*.5)), -.45, .6);
  // big screen only: soft grey smoke drifting slowly in the dark round the face
  if (CUT < 1.1){
    float sm = fbm(p*.6 + vec2(T*.03, -T*.02) + .3*sin(p.yx*1.5 + T*.1));
    vec2 w = vec2(v.x*ASP, v.y), hd = (base - vec2(.5, .36)) * vec2(AR, 1.);
    float glow = smoothstep(.46, .82, sm)*.06 + exp(-dot(hd, hd)*3.6)*smoothstep(.25, .75, sm)*.10;     // smoke, thicker round the head
    // two ribbons of pale light that fold slowly, sharp on one side and blurred on the other; behind the face
    for (int i = 0; i < 2; i++){
      float k = float(i), sd = 7.3*k;
      float fold = .13*sin(w.y*13. + T*.13 + sd) + .34*(vnoise(w*2.7 + vec2(sd, T*.05)) - .5);
      float x = w.x + fold;
      float y = mix(.62, .05, k)*mix(1., CUT/.68, 1. - k) + .085*sin(x*5.2 - T*.11 + sd) + .15*(vnoise(vec2(x*2.6 + sd, T*.06)) - .5);
      float dy = v.y - y, wd = .008 + .026*vnoise(vec2(x*1.7 - T*.04, sd));
      float line = dy < 0. ? exp(dy/.009) : exp(-dy/wd);
      float away = smoothstep(.30, .62, abs(base.x - .5)*AR);                             // they fade out near the face
      glow += line * mix(.62, .42, k) * mix(.12, 1., away) * (.45 + .75*vnoise(vec2(x*1.9 + sd, 3. + T*.05)));
    }
    col += vec3(.92, .95, 1.) * glow * (1. - face) * (1. - smoothstep(CUT - .02, CUT + .12, v.y));
  }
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
  // the liquid. Its surface mirrors a dark room: a coloured light above, a white one below. So the slope that faces up
  // shows an outlined film of colour, the slope that faces down shows white metal, and where it has been painted
  // over often enough it is deep and level, and the skull shows through
  if (MELT > .5){
    float fade = smoothstep(CUT + .05, CUT - .01, v.y);            // stays above the clone's text panel
    const float h = .0055;
    float H = thick(v);
    vec4 dye = texture2D(DYE, vec2(v.x, 1. - v.y));
    if (max(H, dye.g*.2) > .012 && fade > 0.){
      vec3 col0 = col;
      float fresh = max(smoothstep(.05, .55, dye.b), step(.05, CUR.z)*smoothstep(.0, .2, H - dye.r*2.)), set = dye.g;
      vec2 g = vec2(thick(v + vec2(h/ASP, 0.)) - thick(v - vec2(h/ASP, 0.)), thick(v + vec2(0., h)) - thick(v - vec2(0., h)))/(2.*h);
      float gl = length(g);
      float soft = mix(.24, .07, fresh);                          // left alone, the opening closes like smoke
      float inside = smoothstep(.84 - soft, .84 + soft*.6, dye.r*2.);
      // what is behind, bent by the slope, each colour a little differently
      vec2 bend = g/(1. + gl*.12)*.0042, toImg = 1./(FR.zw*vec2(ASP, 1.));
      vec2 still = (v - FR.xy)/FR.zw;
      vec3 under = vec3(0.);
      for (int c = 0; c < 3; c++){
        float k = float(c) - 1.;
        vec2 b = base - bend*(1. + .35*k)*toImg;
        float fc = tone(texture2D(TEX, b).rgb) * step(0., b.x)*step(b.x, 1.)*step(0., b.y)*step(b.y, 1.);
        float sc = skull_at(still + vec2(k*.012*(1. - fresh), 0.) - g*.0012*(1. - smoothstep(.84, 1.1, H))*toImg);
        float x = mix(max(fc, 0.), sc, inside);
        under += c == 0 ? vec3(x, 0., 0.) : (c == 1 ? vec3(0., x, 0.) : vec3(0., 0., x));
      }
      // the skull's eyes glow; wherever the board is dark there is a night sky
      vec2 skuv = (skAt(still) - .5)/K + .5, lo = vec2((skuv.x - .5)*900.*AR, skuv.y*450.);
      under += vec3(.2, .8, 1.)*exp(-pow(length(vec2(abs(lo.x) - 18.9, lo.y - 228.7))/6.5, 2.))*inside;
      vec2 sq = v*vec2(ASP, 1.)*70., sc = floor(sq);
      under += vec3(.85, .93, 1.)*step(.95, hash(sc))*smoothstep(.3, .02, length(fract(sq) - .5))*(.55 + .45*sin(hash(sc + 7.)*40.))*(1. - smoothstep(.03, .2, under.g))*inside*.7;
      // strings of liquid across a fresh opening; they thin out and snap one after another
      if (inside > .02 && set < .97){
        float wob = vnoise(p*5. + T*.1);
        vec2 q = p*vec2(12., 6.5) + 1.1*vec2(vnoise(p*9. + T*.2) - .5, vnoise(p*9. + 9. - T*.2) - .5), cell = floor(q);
        float f1 = 9., f2 = 9., id = 0.;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
          vec2 c = cell + vec2(float(i), float(j));
          float hs = hash(c);
          vec2 o = c + .5 + .42*sin(6.2832*vec2(hs, hash(c + 7.7)) + T*.3) - q;
          float m = dot(o, o);
          if (m < f1){ f2 = f1; f1 = m; id += hs; } else if (m < f2){ f2 = m; id += hs*.37; }
        }
        float gap = sqrt(f2) - sqrt(f1), wd = (.1 + .26*wob)*(1. - set)*step(.3 + set*.65, fract(id*3.7));
        float web = (1. - smoothstep(wd*.7, wd + .02, gap))*step(.01, wd)*inside;
        under = mix(under, vec3(.86, .88, .92)*(1. - .85*smoothstep(wd*.35, wd, gap)), web*.95);
      }
      col = under;
      // grey mist where the liquid is thin, a dark hem at its foot
      // where it has closed: pale lavender mist with blurred green and blue seams, and dark hollows in it
      float mist = smoothstep(0., .75, dye.g)*(1. - inside)*(1. - fresh*.85);
      if (mist > .004){
        float n1 = vnoise(p*1.9 + vec2(T*.05, 3.)) + .25*(vnoise(p*4.1 - T*.07) - .5), hollow = smoothstep(.6, .78, n1);
        vec3 fog = vec3(.31, .305, .40)*(.75 + .5*vnoise(p*1.3 + 5. - T*.04));
        fog = mix(fog, vec3(.12, .34, .17), .6*line(n1 - .57, .07));
        fog = mix(fog, vec3(.16, .15, .50), .55*line(n1 - .42, .08));
        fog = mix(fog, vec3(.34, .10, .10), .35*line(n1 - .68, .05));
        fog *= 1. - .85*hollow;
        col = mix(col, fog + col*.35, mist*.85);
      }
      float body = smoothstep(.08, .6, H)*(1. - inside);
      col = mix(col, col*.55 + vec3(.085, .09, .115)*(.7 + .6*vnoise(p*3. + T*.08)), body);
      col += body*fresh*(vec3(.05, .055, .075) + .2*spectrum(fract(H*1.3 + .4*vnoise(p*2.6 - T*.1) + .15)));
      col *= 1. - .55*line(H - .1, .08);
      // the two lights, each colour catching them at a slightly different angle
      vec3 up = (g.y + .3*g.x*sin(T*.23))*vec3(.965, 1., 1.035)*.16;
      vec3 e = up - .5, lineW = vec3(mix(.3, .085, fresh));
      vec3 film = smoothstep(-.05, .25, e)*(1. - inside*.92);
      float hue = H*1.15 + up.g*.32 + .5*vnoise(p*2.2 + vec2(T*.06, 0.));
      vec3 oil = clamp(.5 + .56*cos(6.2832*(hue + vec3(.2, .5, .78))), 0., 1.);
      oil = mix(oil, vec3(dot(oil, vec3(.33))), .22);
      col = mix(col, oil*mix(.16, .62, smoothstep(.25, .9, H)), film*mix(.55, .9, fresh));
      col += exp(-e*e/(lineW*lineW))*mix(.16, .82, fresh)*(1. - inside*.85);                      // its white outline
      vec3 lowr = -up - .42;
      float rimmed = 1. - smoothstep(.98, 1.2, H);                  // well inside, nothing hides the skull
      vec3 dark = smoothstep(-.12, .1, lowr)*rimmed;
      col = mix(col, col*.12, dark);
      col += exp(-lowr*lowr/(lineW*lineW*.45))*mix(.12, .62, fresh);                               // a thin line, black, then metal
      vec3 m = lowr - .3;
      vec3 metal = smoothstep(0., .1, m)*(1. - .9*exp(-pow((m - .3)/.055, vec3(2.))))*(1. - .8*exp(-pow((m - .75)/.07, vec3(2.))))*(1. - .5*exp(-pow((m - 1.3)/.1, vec3(2.))))*rimmed;
      col = mix(col, vec3(.93, .95, 1.), metal*mix(.3, .96, fresh)*smoothstep(.12, .4, H));
      // the sides, which face neither light, split into a little colour
      float side = smoothstep(.45, 1.1, abs(g.x)*.2)*(1. - film.g)*(1. - dark.g);
      col += spectrum(fract(H*1.6 + .2))*side*.32*fresh;
      // a hairline round the foot of it
      col += vec3(.7, .74, .82)*line((H - .045)/(gl + .2), .0022)*.35*fresh;
      col = mix(col0, max(col, 0.), fade*max(mist, smoothstep(.012, .06, H)));
      a0 = max(a0, fade*max(max(inside, mist*.8), max(body*.75, max(dark.g, film.g))));
    }
  }
  // the lips part
  float gap = MOUTH * exp(-pow((uv.y - MC.y)/.011, 2.)) * exp(-pow((uv.x - MC.x)/.1, 2.));
  col *= 1. - gap*.85;
  col *= max(smoothstep(1., .93, base.y), a0);           // the neck fades out (not the melt)
  // the face is solid (it is dark glass, the stars must not show through it); around it, by brightness
  float a = clamp(max(max(max(col.r, max(col.g, col.b))*1.5, face*smoothstep(1., .93, base.y)), a0), 0., 1.);
  // out of the dark and back into it: patches of light spread over the face
  float dawn = smoothstep(0., .55, SHOW*1.75 - .55*fbm(p*2.6 + vec2(0., T*.06)) - .35*(1. - deep) - .12);
  dawn = mix(dawn, 1., smoothstep(.9, 1., SHOW));
  gl_FragColor = vec4(col*dawn, max(a*dawn, 1. - dawn));
}`;

  function sh(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
    return s;
  }
  const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) return;
  const pr = gl.createProgram();
  gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.bindAttribLocation(pr, 0, "a"); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, "a");
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  ["TEX", "MASK", "SK", "DYE", "ASP", "MELT", "CUT", "FR", "T", "MOUTH", "HOVER", "AR", "MP", "DROPS", "SHOW", "ROT", "WARP", "CUR"].forEach((k) => (U[k] = gl.getUniformLocation(pr, k)));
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
    for (let i = 0; i < 430; i++) {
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
    for (let i = 0; i < 120; i++) {
      const x = rnd() * LW | 0, y = rnd() * LH | 0, w = 6 + rnd() * 14 | 0, hh = 4 + rnd() * 9 | 0;
      g.fillStyle = "#151515"; g.fillRect(x, y, w, hh);
      g.strokeStyle = "#8a8a8a"; g.strokeRect(x + .5, y + .5, w, hh);
      for (let k = 2; k < w; k += 3) { g.fillStyle = "#9a9a9a"; g.fillRect(x + k, y - 1, 1, 1); g.fillRect(x + k, y + hh + 1, 1, 1); }
    }
    // the skull, over the face (the middle third)
    const cx = LW / 2, s = FH / 143, top = FH * (KY - 1) / 2;
    // the two sides: repeating columns of chain, ring pairs, rails, number codes and stepped wires
    const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
    [-1, 1].forEach((k) => {
      const at = (dx) => Math.round(cx + k * dx * s);
      for (let base = 54; base * s < LW / 2; base += 96) {
        box(at(base + 48) - 50 * s, 0, Math.round(100 * s), LH, "#0b0b0b");
        for (let y = (base % 7); y < LH; y += 9) {             // chain
          const x = at(base + 4);
          g.strokeStyle = "#c4c4c4"; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, 3, 4, 0, 0, 7); g.stroke(); box(x - 1, y + 2, 2, 5, "#7a7a7a");
        }
        g.lineWidth = 1;
        for (let y = 6; y < LH; y += 11) for (const dx of [19, 31]) {   // ring pairs
          if (rnd() < .18) continue;
          g.strokeStyle = rnd() < .5 ? "#b8b8b8" : "#6c6c6c"; g.lineWidth = 2; g.beginPath(); g.arc(at(base + dx), y, 3.2, 0, 7); g.stroke();
        }
        g.lineWidth = 1;
        for (const [dx, c] of [[11, "#8e8e8e"], [42, "#d0d0d0"], [46, "#5a5a5a"], [86, "#9a9a9a"]]) box(at(base + dx), 0, 2, LH, c);   // rails
        for (let y = 10; y < LH; y += 23) { box(at(base + 42) - 2, y, 6, 4, "#e0e0e0"); box(at(base + 86) - 2, y + 11, 6, 3, "#b0b0b0"); }
        for (let y = (rnd() * 30) | 0; y < LH; y += 58) {       // wires that step sideways, and a wedge
          g.strokeStyle = "#a6a6a6"; g.beginPath(); g.moveTo(at(base + 52), y); g.lineTo(at(base + 52), y + 14); g.lineTo(at(base + 68), y + 30); g.lineTo(at(base + 68), y + 46); g.stroke();
          box(at(base + 68) - 2, y + 46, 4, 4, "#eee");
          g.fillStyle = "#777"; g.beginPath(); g.moveTo(at(base + 82), y + 8); g.lineTo(at(base + 70), y + 20); g.lineTo(at(base + 82), y + 20); g.fill();
        }
      }
      const x = at(96), y = top + 108 * s;                    // a small skull on each side
      g.fillStyle = "#050505"; g.beginPath(); g.arc(x, y + 2, 20 * s, 0, 7); g.fill();
      g.fillStyle = "#ececec"; g.beginPath(); g.arc(x, y, 13 * s, 0, 7); g.fill(); g.fillRect(x - 8 * s, y + 6 * s, 16 * s, 12 * s);
      g.fillStyle = "#000"; [-1, 1].forEach((e) => { g.beginPath(); g.arc(x + e * 5.5 * s, y + 2 * s, 4 * s, 0, 7); g.fill(); });
      g.fillRect(x - s, y + 7 * s, 2 * s, 3 * s);
      for (let t = -2; t <= 2; t++) g.fillRect(x + t * 3 * s - .5, y + 13 * s, 1, 5 * s);
    });
    g.lineWidth = 1;
    g.lineWidth = 1;
    const P = (x, y) => [cx + x * s, top + y * s];
    g.fillStyle = "#000"; g.beginPath(); g.ellipse(cx, top + 78 * s, 52 * s, 73 * s, 0, 0, 7); g.fill();
    const bone = g.createRadialGradient(...P(-4, 40), 6 * s, ...P(0, 62), 74 * s);   // light on the forehead, sides and jaw in shade
    bone.addColorStop(0, "#fff"); bone.addColorStop(.42, "#f6f6f6"); bone.addColorStop(.5, "#b4b4b4"); bone.addColorStop(.72, "#808080"); bone.addColorStop(1, "#4c4c4c");
    g.fillStyle = bone;
    g.beginPath(); g.ellipse(...P(0, 52), 42 * s, 44 * s, 0, 0, 7); g.fill();          // cranium
    g.beginPath(); g.ellipse(...P(0, 84), 40 * s, 22 * s, 0, 0, 7); g.fill();          // cheekbones
    g.beginPath(); g.moveTo(...P(-28, 96)); g.lineTo(...P(28, 96)); g.lineTo(...P(24, 128));
    g.quadraticCurveTo(...P(0, 140), ...P(-24, 128)); g.closePath(); g.fill();         // jaw
    // the hollows under the cheekbones
    g.fillStyle = "rgba(20,20,20,.55)";
    [-1, 1].forEach((k) => {
      g.beginPath(); g.moveTo(...P(k * 36, 94)); g.lineTo(...P(k * 21, 101)); g.lineTo(...P(k * 25, 124)); g.lineTo(...P(k * 30, 100)); g.closePath(); g.fill();
    });
    // eye sockets: big and round, a grey eyeball deep inside, a small white cross in the middle
    [-1, 1].forEach((k) => {
      const [ex, ey] = P(k * 18, 75);
      const disc = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(ex, ey, r * s, 0, 7); g.fill(); };
      disc(16.5, "#d8d8d8"); disc(15, "#050505"); disc(10.5, "#777"); disc(9, "#2e2e2e"); disc(5.5, "#484848"); disc(3.5, "#000");
    });
    // nose
    g.fillStyle = "#0a0a0a"; g.beginPath(); g.moveTo(...P(0, 88)); g.lineTo(...P(-6, 100)); g.lineTo(...P(6, 100)); g.closePath(); g.fill();
    // teeth: two rows of blocks
    g.fillStyle = "#111"; g.fillRect(...P(-22, 106), 44 * s, 20 * s);
    for (let r = 0; r < 2; r++) for (let k = -5; k < 5; k++) {
      g.fillStyle = r ? "#cfcfcf" : "#f0f0f0";
      g.fillRect(...P(k * 4.4 + .6, 107 + r * 10), 3.4 * s, 8 * s);
    }
    // the machine: plates with seams and rivets, lens rings in the eyes, a gear at each temple, pistons on the jaw
    const seam = (pts) => { [["#1c1c1c", 0], ["#ffffff", 1]].forEach(([c, o]) => {
      g.strokeStyle = c; g.globalAlpha = o ? .45 : 1; g.beginPath();
      pts.forEach(([x, y], i) => { const q = P(x, y); i ? g.lineTo(q[0], q[1] + o) : g.moveTo(q[0], q[1] + o); }); g.stroke(); }); g.globalAlpha = 1; };
    seam([[-41, 46], [-26, 42], [-12, 46], [12, 46], [26, 42], [41, 46]]);
    seam([[0, 9], [0, 28]]); seam([[-12, 46], [-9, 60], [0, 64], [9, 60], [12, 46]]);
    [-1, 1].forEach((k) => {
      seam([[k * 9, 28], [k * 14, 36], [k * 12, 46]]); seam([[k * 9, 28], [0, 28]]); seam([[k * 38, 88], [k * 24, 92], [k * 12, 88]]);
      g.fillStyle = "#2a2a2a";
      [[34, 50], [20, 40], [31, 36], [8, 33], [7, 52], [33, 89], [15, 93]].forEach(([x, y]) => { const q = P(k * x, y); g.fillRect(q[0] - 1, q[1] - 1, 2, 2); });
      const [gx, gy] = P(k * 41, 64);
      g.fillStyle = "#9a9a9a"; for (let i = 0; i < 10; i++) { const t = i * .628; g.fillRect(gx + Math.cos(t) * 8 * s - 1, gy + Math.sin(t) * 8 * s - 1, 3, 3); }
      g.beginPath(); g.arc(gx, gy, 7 * s, 0, 7); g.fill(); g.fillStyle = "#222"; g.beginPath(); g.arc(gx, gy, 4 * s, 0, 7); g.fill();
      g.fillStyle = "#e8e8e8"; g.fillRect(gx - 1, gy - 1, 3, 3);
      const [ax, ay] = P(k * 32, 94), [bx, by] = P(k * 26, 124);
      [[5, "#111"], [3, "#8a8a8a"], [1, "#fff"]].forEach(([w, c]) => { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); });
      g.lineWidth = 5; g.strokeStyle = "#b8b8b8"; g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax + (bx - ax) * .4, ay + (by - ay) * .4); g.stroke(); g.lineWidth = 1;
    });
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
    [-24, 22].forEach((ox) => { const [x, y] = P(ox + (rnd() - .5) * 4, 12 + Math.abs(ox) * .25); crack(x, y, 7 + (rnd() * 4 | 0), ox * .02 * s); });
    // posterize, then scale up with hard pixels and scanlines
    const id = g.getImageData(0, 0, LW, LH), d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const l = (d[i] + d[i + 1] + d[i + 2]) / 3, x = (i / 4) % LW, y = (i / 4 / LW) | 0;
      const dith = ((x + y) & 1) * 10 - 5;
      const q = Math.round((l + dith) / 255 * 5) / 5 * 255;
      d[i] = d[i + 1] = d[i + 2] = q;
    }
    g.putImageData(id, 0, 0);
    [-1, 1].forEach((k) => {                                  // after the posterizing, so the crosses stay crisp
      const [ex, ey] = P(k * 18, 75), x = Math.round(ex), y = Math.round(ey);
      g.fillStyle = "#fff"; g.fillRect(x - 3, y, 7, 1); g.fillRect(x, y - 3, 1, 7);
    });
    const big2 = document.createElement("canvas"); big2.width = LW * 4; big2.height = LH * 4;
    const G = big2.getContext("2d"); G.imageSmoothingEnabled = false;
    G.drawImage(lo, 0, 0, big2.width, big2.height);
    // code between the traces, wherever the board is empty
    G.font = "bold 19px monospace"; G.textAlign = "center"; G.textBaseline = "middle";
    const glyphs = "LOKESH<>{}[]=+*/#%&;:0123456789ABCDEF";
    for (let y = 4; y < LH - 4; y += 8) for (let x = 4; x < LW - 4; x += 8) {
      if (Math.hypot((x - cx) / 60, (y - top - 78 * s) / 80) < .9 || rnd() < .1) continue;
      let busy = 0;
      for (let j = -3; j <= 3; j++) for (let i = -2; i <= 2; i++) busy += d[((y + j) * LW + x + i) * 4] > 40 ? 1 : 0;
      if (busy > 2) continue;
      const v = 90 + rnd() * 110 | 0; G.fillStyle = `rgb(${v},${v},${v})`;
      G.fillText(glyphs[rnd() * glyphs.length | 0], x * 4, y * 4);
    }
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

  let mode = "", W = 0, H = 0;

  // ---- the liquid: the pointer paints it, and it stays where it was painted ----
  // each stroke makes it thicker; it creeps, evens out and slowly dries, so what was painted first goes first
  const fluid = (() => {
    const hf = gl.getExtension("OES_texture_half_float") && gl.getExtension("OES_texture_half_float_linear") ? gl.getExtension("OES_texture_half_float") : null;
    gl.getExtension("EXT_color_buffer_half_float");
    const VQ = "attribute vec2 a;varying vec2 s;void main(){s=a*.5+.5;gl_Position=vec4(a,0.,1.);}";
    // P: the bit of path just travelled, from .xy to .zw; Q: amount, brush radius, then what each step needs
    const HEAD = `precision highp float;varying vec2 s;uniform sampler2D A,B;uniform vec2 PX;uniform float ASP,DT;uniform vec4 P,Q;
      vec4 a(vec2 o){return texture2D(A,s+o*PX);} vec4 b(vec2 o){return texture2D(B,s+o*PX);}
      float brush(){vec2 z=vec2(ASP,1.),q=(s-P.xy)*z,l=(P.zw-P.xy)*z;q-=l*clamp(dot(q,l)/(dot(l,l)+1e-7),0.,1.);return exp(-dot(q,q)/(Q.y*Q.y));}
      const vec2 X=vec2(1.,0.),Y=vec2(0.,1.);void main(){`;
    const vq = sh(gl.VERTEX_SHADER, VQ);
    const prog = (body) => {
      const q = gl.createProgram(), fsh = sh(gl.FRAGMENT_SHADER, HEAD + body + "}");
      if (!vq || !fsh) return null;
      gl.attachShader(q, vq); gl.attachShader(q, fsh); gl.bindAttribLocation(q, 0, "a"); gl.linkProgram(q);
      const u = {}; ["A", "B", "PX", "ASP", "DT", "P", "Q"].forEach((k) => (u[k] = gl.getUniformLocation(q, k)));
      return { q, u };
    };
    const S = {
      paint: prog("vec4 o=a(vec2(0.));float k=brush();o.r+=Q.x*k*max(0.,1.-o.r/Q.z);o.b=max(o.b,Q.w*smoothstep(.02,.45,k));o.a=max(o.a,smoothstep(.04,.3,k));gl_FragColor=o;"),
      push: prog("gl_FragColor=vec4(a(vec2(0.)).xy+Q.zw*brush(),0.,0.);"),
      calm: prog("vec2 c=s-DT*a(vec2(0.)).xy/vec2(ASP,1.);gl_FragColor=texture2D(A,c)*exp(-DT*2.6);"),
      div: prog("gl_FragColor=vec4(.5*(a(X).x-a(-X).x+a(Y).y-a(-Y).y));"),
      pres: prog("gl_FragColor=vec4((a(X).r+a(-X).r+a(Y).r+a(-Y).r-b(vec2(0.)).r)*.25);"),
      proj: prog("gl_FragColor=vec4(a(vec2(0.)).xy-.5*vec2(b(X).r-b(-X).r,b(Y).r-b(-Y).r),0.,0.);"),
      creep: prog("vec2 c=s-DT*texture2D(B,s).xy/vec2(ASP,1.);vec4 o=texture2D(A,c);vec2 t=PX*2.;vec4 n=(texture2D(A,c+X*t)+texture2D(A,c-X*t)+texture2D(A,c+Y*t)+texture2D(A,c-Y*t))*.25;vec2 z=(s-P.xy)*vec2(ASP*.7,1.);float away=smoothstep(0.,.2,length(z)-Q.z+.05*sin(z.y*9.+2.)+.05*sin(z.x*7.)),D=DT*Q.x*away,dry=1.-smoothstep(.98,1.03,o.b);float still=min(1.,D/DT)*dry;o.g=mix(o.g,n.g,.5*still);o.r=mix(o.r,n.r,min(.5,DT*mix(5.,22.,dry*min(1.,D/DT))));o.r=max(0.,o.r-dry*(o.r*(1.-exp(-D*mix(.26,.1,min(1.,o.b))))+D*.012));float w=Q.y*(1.-away)*smoothstep(.15,.6,o.a);o.r+=w*max(0.,.62-o.r)*(1.-exp(-DT*3.));o.b=max(o.b,1.75*w);o.a=max(0.,o.a-DT*.1);o.g=clamp(o.g+(o.r>.42?DT*.32:-DT*.14-D*.12),0.,1.);o.b=max(0.,o.b-D*.3);gl_FragColor=o;"),
    };
    if (Object.values(S).some((x) => !x)) return null;
    const buf = (w, h, type) => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, type, null);
      ["TEXTURE_WRAP_S", "TEXTURE_WRAP_T"].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, gl[k], gl.CLAMP_TO_EDGE));
      ["TEXTURE_MIN_FILTER", "TEXTURE_MAG_FILTER"].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, gl[k], gl.LINEAR));
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      return { t, fb, w, h, ok };
    };
    let type = hf ? hf.HALF_FLOAT_OES : gl.UNSIGNED_BYTE;
    if (hf && !buf(4, 4, type).ok) type = gl.UNSIGNED_BYTE;
    const flows = type !== gl.UNSIGNED_BYTE;                 // without float textures it is painted and dries, but does not flow
    let vel, dye, prs, tmp, asp = 1, live = 0, owed = 0;     // live: seconds until the last of it has dried
    const pair = (w, h) => [buf(w, h, type), buf(w, h, type)];
    function run(p, out, A, B, dt, P, Q) {
      gl.useProgram(p.q);
      gl.bindFramebuffer(gl.FRAMEBUFFER, out[1].fb); gl.viewport(0, 0, out[1].w, out[1].h);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, A.t); gl.uniform1i(p.u.A, 3);
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, (B || A).t); gl.uniform1i(p.u.B, 4);
      gl.uniform2f(p.u.PX, 1 / out[1].w, 1 / out[1].h); gl.uniform1f(p.u.ASP, asp); gl.uniform1f(p.u.DT, dt || 0);
      if (P) gl.uniform4f(p.u.P, P[0], 1 - P[1], P[2], 1 - P[3]);
      if (Q) gl.uniform4f(p.u.Q, Q[0], Q[1], Q[2], Q[3]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      out.reverse();
    }
    const done = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(pr); gl.viewport(0, 0, W, H); gl.activeTexture(gl.TEXTURE0); };
    return {
      get live() { return live > 0; },
      resize(a) {
        [vel, dye, prs, tmp].forEach((x) => x && x.forEach((b) => { gl.deleteTexture(b.t); gl.deleteFramebuffer(b.fb); }));
        asp = a; const w = (h) => Math.max(8, Math.round(h * a));
        vel = pair(w(96), 96); prs = pair(w(96), 96); tmp = pair(w(96), 96); dye = pair(w(320), 320);
        live = 0; done();
      },
      // from, to: canvas coords (0..1, y down); r in canvas heights; vx, vy: heights per second (y down)
      paint(from, to, r, amount, most, vx, vy) {
        const P = [from[0], from[1], to[0], to[1]];
        run(S.paint, dye, dye[0], null, 0, P, [amount, r, most, most > 0.31 ? 1.75 : 1]);
        if (flows) run(S.push, vel, vel[0], null, 0, P, [0, r, vx, -vy]);
        live = 17;
      },
      // age: how fast it dries, 1 at rest, less while the pointer is still at work; open: all that is fresh deepens and opens
      // at, left: at rest it closes from the outside in, toward the point at; left is the radius still open
      step(dt, age, open, at, left) {
        if (live <= 0) return;
        live -= dt * Math.min(1, age);
        if (flows) {
          run(S.calm, vel, vel[0], null, dt);
          run(S.div, tmp, vel[0]);
          for (let i = 0; i < 10; i++) run(S.pres, prs, prs[0], tmp[0]);
          run(S.proj, vel, vel[0], prs[0]);
        } else if ((owed += dt) < 0.25) return;              // coarse numbers: dry in bigger, rarer steps
        run(S.creep, dye, dye[0], vel[0], flows ? dt : owed, [at[0], at[1], 0, 0], [age, open, left, 0]); owed = 0;
      },
      bind() { done(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, dye[0].t); gl.activeTexture(gl.TEXTURE0); },
    };
  })();
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(pr); gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(U.DYE, 5);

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

  // the show, on GSAP timelines. show: out of the dark (0..1); melt: how far the liquid opens by itself; orbs: the
  // drops circling the head; turn, nod: the head's own movement; scroll: how far the hero is scrolled away
  const act = { show: window.gsap ? 0 : 1, melt: 0, orbs: 0, turn: 0, nod: 0, scroll: 0, last: 0, user: 0, playing: false, leaving: 0 };
  const calmMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let show = null;
  function enter() {
    act.leaving = 0; act.melt = act.last = act.orbs = act.turn = act.nod = 0;
    if (!window.gsap) return;
    if (show) show.kill();
    act.playing = !calmMotion;
    show = gsap.timeline({ onComplete: () => (act.playing = false) });
    show.fromTo(act, { show: 0 }, { show: 1, duration: calmMotion ? 0.6 : 2.4, ease: "power1.inOut" }, 0.3);
    if (calmMotion) return;
    show.to(act, { turn: -0.75, nod: 0.25, duration: 2, ease: "sine.inOut" }, 0.4)
      .to(act, { turn: 0.75, nod: -0.2, duration: 3.4, ease: "sine.inOut" }, 2.6)
      .to(act, { turn: 0, nod: 0, duration: 2, ease: "sine.inOut" }, 6.4);
  }
  // the visitor's own pointer takes over from the show
  function handOver() {
    act.playing = false; act.melt = act.last = 0;
    if (show) show.kill();
    gsap.to(act, { show: 1, orbs: 0, turn: 0, nod: 0, duration: 0.9, ease: "power1.out" });
  }
  function leave() {
    if (!window.gsap) return;
    if (show) show.kill();
    act.playing = false; act.melt = act.last = 0; act.leaving = performance.now() + 850;
    show = gsap.timeline().to(act, { show: 0, orbs: 0, turn: 0, nod: 0, duration: 0.7, ease: "power2.out" }, 0);
  }
  // scrolling the hero away sends the face back into the dark; scrolling up brings it back
  if (window.gsap && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    gsap.to(act, { scroll: 1, ease: "none", scrollTrigger: { trigger: hero, start: "top top", end: "bottom 30%", scrub: 0.4 } });
  }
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
      addDrop(x, y, 0.05); st.last = now;
    }
    st.mx = x; st.my = y;
  }
  addEventListener("pointermove", onMove, { passive: true });
  // moving the pointer over the face leaves liquid along its path; scrolling just scrolls the page
  const keepsScroll = (t) => t && t.closest && t.closest(".answer, .chips, input, textarea, button, a");
  function onFace(cx, cy) {
    if (mode !== "big") return false;
    const hr = hero.getBoundingClientRect();
    const x = (cx - hr.left - fr.x) / fr.w, y = (cy - hr.top - fr.y) / fr.h;
    return x > 0.06 && x < 0.94 && y > 0.02 && y < 0.9;
  }
  addEventListener("pointermove", (e) => {
    if (mode !== "big") return;
    // moving the mouse is enough; a finger has to be dragged on the face
    if (e.pointerType !== "mouse" && !(st.drag && (e.buttons & 1))) return;
    const hr = hero.getBoundingClientRect();
    st.ptr = [(e.clientX - hr.left) / hr.width, (e.clientY - hr.top) / hr.height];
    st.ptrAt = performance.now();
    // count the quick moves: one ends where the pointer turns back. A slow one takes the count back down,
    // unless it is open already: then any movement keeps it open
    const p = [e.clientX, e.clientY], d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const tm = performance.now();
    if (!st.from) { st.from = st.far = p; st.fromT = st.farT = tm; }
    const long = d(st.far, st.from);
    if (d(p, st.from) >= long) { if (d(p, st.from) > long) st.farT = tm; st.far = p; }
    else if (long > 90 && d(p, st.far) > 20) {
      const quick = long / Math.max(1, st.farT - st.fromT) * 1000 > Math.min(900, hr.width);      // px a second
      st.moves = quick ? (st.moves || 0) + 1 : st.moves >= 7 ? st.moves : Math.max(0, (st.moves || 0) - 1);
      st.from = st.far; st.fromT = st.farT; st.far = p; st.farT = tm;
    }
  }, { passive: true });
  // a finger that starts on the face moves the liquid; anywhere else it scrolls the page
  let touchOnFace = false;
  addEventListener("touchstart", (e) => {
    const tt = e.touches[0];
    touchOnFace = !!tt && !keepsScroll(e.target) && onFace(tt.clientX, tt.clientY);
  }, { passive: true });
  addEventListener("touchmove", (e) => { if (mode === "big" && touchOnFace && e.cancelable) e.preventDefault(); }, { passive: false });
  window.__faceMeltLevel = () => [0, fluid && fluid.live ? 1 : 0];      // for tests
  // a press that starts on the page's own buttons or text is left to them
  addEventListener("pointerdown", (e) => {
    st.drag = mode === "big" && e.button === 0 && hero.contains(e.target) && !keepsScroll(e.target);
    if (e.pointerType !== "mouse") st.ptr = st.brush = null;     // a new touch does not join on to the last one
    onMove(e);
    if (st.over) addDrop(st.mx, st.my, 1);
  }, { passive: true });
  addEventListener("pointerleave", () => (st.over = false));
  for (const up of ["pointerup", "pointercancel", "blur"]) addEventListener(up, () => (st.drag = false));
  addEventListener("selectstart", (e) => { if (st.drag) e.preventDefault(); });      // dragging must not select text
  addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") st.over = false; }); // finger lifted
  document.addEventListener("pointerout", (e) => { if (!e.relatedTarget) st.over = false; });


  // the face's box in the hero, in CSS px (from the layout, so the open animation doesn't shift it)
  const fr = { x: 0, y: 0, w: 1, h: 1 };
  let panelY = 1;                                            // where the text panel starts, in hero px
  function size(m, keep) {
    const dpr = Math.min(devicePixelRatio || 1, m === "big" ? 1 : 1.25) * (m === "big" ? st.q || 1 : 1);   // the full-screen melt is heavy: 1 px per CSS px
    let w, h;
    if (m === "big") {
      w = Math.round(hero.clientWidth * dpr); h = Math.round(hero.clientHeight * dpr);
      fr.h = big.offsetHeight; fr.w = fr.h * AR;
      fr.x = big.offsetLeft - fr.w / 2; fr.y = big.offsetTop;   // the box is centred on its left (translate -50%)
      const panel = hero.querySelector(".hero__bottom");
      panelY = panel ? panel.offsetTop : hero.clientHeight;
      gl.uniform1f(U.CUT, panelY / hero.clientHeight);
      gl.uniform4f(U.FR, fr.x / hero.clientWidth, fr.y / hero.clientHeight, fr.w / hero.clientWidth, fr.h / hero.clientHeight);
    } else {
      h = (window.__storyFP || 0) > 0.15 ? 600 : 300; w = Math.round(h * AR * SX);   // sharper when the story face is big
      gl.uniform4f(U.FR, 1 / SX, 0, 1 / SX, 1);
      gl.uniform1f(U.CUT, 1.2);
    }
    if (w !== W || h !== H) { W = cv.width = w; H = cv.height = h; gl.viewport(0, 0, w, h); }
    if (fluid && m === "big" && !keep) fluid.resize(w / h);
    gl.uniform1f(U.ASP, w / h);
  }
  function wanted() {
    if (hero.classList.contains("clone") || act.leaving > performance.now()) return "big";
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
    const isOpen = hero.classList.contains("clone");
    if (isOpen !== st.isOpen) { if (isOpen) { st.openAt = now; enter(); } else if (st.isOpen) leave(); st.isOpen = isOpen; }
    // the mouth follows the real voice (see mouthNow in app.js)
    const mt = window.__ai && window.__ai.mouth ? window.__ai.mouth(t) : 0;
    st.mouth += (mt - st.mouth) * 0.45;
    st.hover += ((m === "big" && st.over ? 1 : 0) - st.hover) * 0.12;
    const dt = Math.min(0.1, (now - (st.lastT || now)) / 1000); st.lastT = now;
    // a slow graphics chip gets a slightly coarser picture instead of a stutter
    if (m === "big" && !window.__fixedQ) {
      st.slow = (st.slow || 0) * 0.97 + (now - (st.prev || now)) * 0.03; st.prev = now; st.nq = (st.nq || 0) + 1;
      if (st.nq > 120 && st.slow > 21 && (st.q || 1) > 0.6) { st.q = (st.q || 1) * 0.84; st.nq = 0; size(m, true); }
    } else st.prev = now;
    // the brush: it runs after the pointer, a moment late, as if the liquid were heavy, and paints where it goes
    if (m !== "big" || now - (st.openAt || 0) < 2500) { st.ptr = st.brush = null; st.busy = 0; }
    if (fluid && m === "big") {
      const a = W / H, room = panelY / hero.clientHeight, sdt = Math.min(dt, 1 / 30);
      // slow or few strokes only leave liquid; after seven quick ones it may get deep enough to open
      if (now - (st.movedAt || 0) > 1500) { st.moves = 0; st.from = null; }
      st.open = Math.max(0, Math.min(1, (st.open || 0) + (st.moves >= 7 ? dt / 0.9 : -1)));      // seven turns: this is the eighth move
      if (st.ptr) {
        const o = st.brush || st.ptr, k = 1 - Math.exp(-dt * 6.5), b = [o[0] + (st.ptr[0] - o[0]) * k, o[1] + (st.ptr[1] - o[1]) * k];
        const dx = (b[0] - o[0]) * a, dy = b[1] - o[1], len = Math.hypot(dx, dy);
        // the longer it keeps moving, the broader the strokes, until the whole skull is open
        st.busy = Math.min(1, (st.busy || 0) + len / 7);
        if (len > 0.0006) {
          st.movedAt = now;
          if (!fluid.live) { st.lo = 1; st.hi = 0; }
          st.lo = Math.min(st.lo, b[0] - 0.12 / a); st.hi = Math.max(st.hi, b[0] + 0.12 / a);      // how far across it reaches
        }
        const open = st.open;
        const r = 0.05 + (0.012 + 0.05 * st.busy + 0.045) * open;
        if (len > 0.0006 && b[1] < room + 0.02) {
          const v = Math.min(1, 0.16 * len / Math.max(dt, 0.008)) / len * 0.35;
          fluid.paint(o, b, r, 0.27 * (1 - Math.exp(-len / (r * 1.1))), 0.3 + 0.5 * open, dx * v, dy * v);
        }
        if (len > 0.0006 || !st.brush) st.brush = b;
      }
      st.busy = Math.max(0, (st.busy || 0) - dt * 0.05);
      if (fluid.live) {
        // once open, it stays open round where the pointer has been working and slowly closes on the opposite side.
        // When the pointer rests (a second, then about four to close) the opening shrinks little by little toward it,
        // the farthest part first, and leaves mist behind
        const rest = (now - (st.ptrAt || 0)) / 1000, moving = rest < 0.3, at = st.brush || [0.5, 0.4], open = st.open >= 1;
        if (!st.mid || !open) st.mid = [(st.lo + st.hi) / 2, at[1]];
        const kk = 1 - Math.exp(-dt / 0.5); st.mid = [st.mid[0] + (at[0] - st.mid[0]) * kk, st.mid[1] + (at[1] - st.mid[1]) * kk];
        const far = Math.max(at[0] - st.lo, st.hi - at[0]) * a * 0.7 - 0.06, gone = (rest - 0.6) / 3.8;
        // in the middle it reaches both ends; the further to one side, the less of the other side stays open
        const off = Math.max(0, Math.min(1, (Math.abs(st.mid[0] - (st.lo + st.hi) / 2) / ((st.hi - st.lo) / 2 + 0.01) - 0.15) / 0.4));
        const all = (st.hi - st.lo) * a * 0.35 + 0.12, near = all + (0.06 - all) * off * off * (3 - 2 * off);
        const left = moving ? (open ? near : -9) : gone < 0 ? 9 : far - gone * (far + 0.16);
        for (let todo = dt, i = 0; todo > 0.001 && i < 3; todo -= sdt, i++) fluid.step(Math.min(sdt, todo), moving ? (open ? 2.8 : 0.22 + 3.4 * (1 - st.open)) : 5, moving ? st.open : 0, moving && open ? st.mid : at, left);
      }
      fluid.bind();
    }
    // the head keeps still, unless TILT is on: then it leans toward the pointer
    const tilt = !window.__faceTilt || window.__faceTilt();
    st.rx += ((tilt ? st.lx : 0) - st.rx) * 0.1; st.ry += ((tilt ? st.ly : 0) - st.ry) * 0.1;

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
    {   // the skin follows a little late, so a quick pointer pulls it further; it settles when the pointer leaves
      const on = m === "big" && st.over && !calmMotion;
      st.wx = (st.wx == null ? st.mx : st.wx) + (st.mx - (st.wx == null ? st.mx : st.wx)) * 0.16;
      st.wy = (st.wy == null ? st.my : st.wy) + (st.my - (st.wy == null ? st.my : st.wy)) * 0.16;
      const lim = (d) => Math.max(-0.06, Math.min(0.06, d)), dx = lim(st.mx - st.wx), dy = lim(st.my - st.wy);
      const to = on ? Math.min(1, 0.5 + Math.hypot(dx, dy) * 14) : 0;
      st.warp = (st.warp || 0) + (to - (st.warp || 0)) * (to > (st.warp || 0) ? 0.2 : 0.045);
      gl.uniform3f(U.WARP, st.wx, st.wy, st.warp);
    }
    // a drop rests under the cursor
    const here = m === "big" && st.brush && st.over;
    st.curOn = (st.curOn || 0) + ((here ? 1 : 0) - (st.curOn || 0)) * Math.min(1, dt * 4);
    if (st.brush) st.cur = st.brush;
    gl.uniform3f(U.CUR, st.cur ? st.cur[0] : 0.5, st.cur ? st.cur[1] : 0.5, st.curOn < 0.02 ? 0 : 0.34 * st.curOn);
    gl.uniform1f(U.SHOW, m === "big" ? act.show * (1 - act.scroll) : 1);
    if (m === "big") gl.uniform2f(U.ROT, st.rx, st.ry * 0.85);
    else gl.uniform2f(U.ROT, 0, 0);
    gl.uniform1f(U.MELT, m === "big" && fluid && (fluid.live || st.curOn > 0.02) ? 1 : 0);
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
