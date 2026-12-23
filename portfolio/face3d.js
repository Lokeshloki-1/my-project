/* ------------------------------------------------------------------
   The AI face: the face image (face.jpg) drawn in WebGL, exactly as the
   picture. Around it, where the mouse or finger goes, a water drop and
   ripples show on the dark space; the face itself is never bent. Only the
   lips move, in step with the voice. The same picture fills the small faces.
   The mouse (or a finger) leaves a trail of glassy liquid behind it, a small
   fluid simulation. Moved more over the face, the liquid opens by itself into
   a round bowl: first full of strings that snap one by one, then a pixel skull
   on a circuit board shows. Every spot keeps its own time: where the pointer has
   not been for a while the liquid dissolves like smoke into the face, so going
   left closes the right side, and resting closes it all.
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
uniform sampler2D SOFT;       // the same, blurred
uniform sampler2D DYE;        // how much liquid is at each point of the canvas (from the fluid simulation)
uniform float ASP, MELT, YOUNG;      // canvas width / height; MELT: is there any liquid at all
uniform float CUT;            // the melt stays above this line (canvas y, 0..1): the clone's text panel stays clear
uniform float T, MOUTH, HOVER, AR;
uniform float DIS;            // 0 .. 1: an open melt dissolving into coloured haze
uniform float SHOW;           // 0: all dark .. 1: the face is there
uniform vec3 TR[10];           // where the pointer has just been (image coords) and how strong there, newest first
uniform vec3 LENS;            // the small circle: where on the canvas, and its radius (canvas heights)
uniform vec3 CUR;             // the little drop that sits on the cursor: where, and how much
uniform vec3 LAG;             // the way the drop is being pulled, and how hard
uniform float STAGE;          // how far the drop has grown, 0..1
uniform float WIDE;           // how much wider than tall it has become
uniform vec3 SHUT;            // the opening: its middle and half width across the canvas, and the pointer's side
uniform vec3 WARP;            // the pointer on the face: where (image coords) and how strong
uniform vec2 DRAG;            // how far the skin is being pulled along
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
// a thick clear bubble: what is behind shows through, the edges go dark, sharp white reflections split into
// colours run along it, and a film of rainbow lies on it
vec3 glass(vec3 behind, vec2 nd, float t, float wob, vec2 p){        // t: 0 at one edge of its run, 1 at the other
  float s = clamp(t*2. - 1., -1., 1.);
  vec2 ripple = vec2(sin(p.y*17. + T*1.5 + wob*6.), cos(p.x*15. - T*1.2 + wob*5.))*.13;
  vec3 n = normalize(vec3(nd*s*.97 + ripple*(1. - s*s), sqrt(max(.06, 1. - s*s*.94))));
  vec3 r = reflect(vec3(0., 0., -1.), n);
  float rim = 1. - n.z;
  vec3 up = vec3(-r.y + .3*(wob - .5)) + vec3(-.045, 0., .045);            // red, green and blue a little apart
  vec3 strips = .9*exp(-pow((up - .42)/.085, vec3(2.))) + .55*exp(-pow((up + .55)/.1, vec3(2.)))
              + .45*exp(-pow((vec3(r.x + .66) + vec3(-.04, 0., .04))/.075, vec3(2.)));
  vec3 film = .5 + .5*cos(6.2832*(t*1.6 + wob*1.7 + nd.x*.3 + nd.y*.2 + vec3(0., .33, .67)));
  float band = smoothstep(.12, .5, rim) * (.45 + .55*smoothstep(-.5, .8, -nd.y*s + wob - .5));
  float edge = smoothstep(.8, 1., abs(s));
  vec3 c = behind * (1. - .82*smoothstep(.1, .7, rim));
  float u = -r.y + .3*(wob - .5);                                           // a dim room with a bright ceiling and floor
  float room = .14 + .5*smoothstep(-.15, .9, u) + .26*smoothstep(-.35, -.9, u);
  room *= 1. - .8*exp(-pow((u + .06)/.11, 2.));
  c = mix(c, vec3(.9, .93, 1.)*room*mix(vec3(1.), .5 + film, .35*rim), .7*(1. - smoothstep(.55, .95, abs(s))*.5));
  c += mix(film*film, vec3(.3), .22) * band * .6 * (1. - .7*edge);
  c += strips + vec3(.8, .84, .92) * pow(max(dot(n, normalize(vec3(-.4, -.62, .68))), 0.), 90.);
  return c;
}
float streak(vec2 q){          // how much of the pointer's path runs through q
  float m = 0.;
  for (int i = 0; i < 9; i++){
    vec2 a = TR[i].xy*vec2(AR, 1.), ab = TR[i+1].xy*vec2(AR, 1.) - a, qa = q*vec2(AR, 1.) - a;
    float h = clamp(dot(qa, ab)/(dot(ab, ab) + 1e-5), 0., 1.), k = (float(i) + h)/9.;
    float s = mix(TR[i].z, TR[i+1].z, h) * (1. - .5*k);
    float d = length(qa - ab*h)/(.009 + .048*s*(1. - .7*k));
    m = max(m, s*exp(-d*d));
  }
  return m;
}
vec3 spectrum(float u){ return clamp(1.25 - abs(vec3(u) - vec3(.12, .48, .84))*2.9, 0., 1.); }   // red, green, blue
float dropR(float an){          // the drop's radius in one direction: slow lobes, small swells, a tail behind it
  vec2 ring = vec2(cos(an), sin(an));
  float lobes = .28*(vnoise(ring*1.15 + vec2(T*.13, -T*.1)) - .5) + .06*(vnoise(ring*2.4 + vec2(4. - T*.18, T*.15)) - .5);
  return LENS.z*(.95 + lobes + LAG.z*pow(max(0., dot(ring, LAG.xy)), 3.));
}
float body(vec2 at){             // how far outside the liquid (negative: inside), in canvas heights
  vec2 o = (at - LENS.xy)*vec2(ASP/WIDE, 1.);
  float d = length(o) - dropR(atan(o.y, o.x + 1e-5));
  if (TR[0].z + TR[1].z + TR[3].z + TR[6].z < .05) return d;       // nothing is flowing behind: skip the work
  vec2 q = at*vec2(ASP, 1.);
  for (int i = 0; i < 9; i++){
    vec2 a = (FR.xy + TR[i].xy*FR.zw)*vec2(ASP, 1.), ab = (FR.xy + TR[i+1].xy*FR.zw)*vec2(ASP, 1.) - a, qa = q - a;
    float h = clamp(dot(qa, ab)/(dot(ab, ab) + 1e-5), 0., 1.), k = (float(i) + h)/9.;
    float s = mix(TR[i].z, TR[i+1].z, h);
    float e = length(qa - ab*h) - LENS.z*.68*sqrt(s)*(1. - .7*k) + .03*step(s, .03);
    float m = clamp(.5 + .5*(e - d)/.11, 0., 1.);        // they melt into one another
    d = mix(e, d, m) - .11*m*(1. - m);
  }
  for (int i = 0; i < 3; i++){
    int j = 3*i + 2; vec3 t = i == 0 ? TR[2] : (i == 1 ? TR[5] : TR[8]);
    float an = float(j)*2.4 + T*.35;
    vec2 b = (FR.xy + t.xy*FR.zw)*vec2(ASP, 1.) + vec2(cos(an), sin(an*1.3)*.6)*LENS.z*(.7 + .15*float(i));
    d = min(d, length((q - b)*vec2(.8, 1.25)) - LENS.z*.13*sqrt(t.z) + .03*step(t.z, .03));
  }
  return d;
}
vec4 dropEdge(vec3 c, vec2 at){                 // returns the colour over c, and how solid it is
  vec2 o = (at - LENS.xy)*vec2(ASP/WIDE, 1.);
  float an = atan(o.y, o.x + 1e-5), dist = length(o);
  vec2 ring = vec2(cos(an), sin(an));
  float r = dropR(an);
  float w = (.006 + .085*LENS.z) * (.55 + 1.1*vnoise(ring*2.3 + vec2(5., T*.4)));
  float u = body(at)/w;
  float thick = smoothstep(.52, .74, vnoise(ring*2.3 + vec2(T*.3, 9.)) + .16*max(0., -ring.y));   // where the white metal gathers
  float q = dist/(r + 1e-4);
  c *= 1. - .4*smoothstep(1.05, 1.3, q)*(1. - smoothstep(1.4, 1.75, q));
  c += vec3(.62, .68, .8) * exp(-pow((q - 1.55 - .22*(vnoise(ring*2.2 - T*.2) - .5))/.028, 2.)) * smoothstep(.52, .8, vnoise(ring*1.5 + vec2(7., T*.22)));
  // soft coloured halo outside
  float far = exp(-pow((u - 1.6)/1.3, 2.));
  c = c*(1. - .55*exp(-pow((u - 1.1)/.9, 2.))) + mix(spectrum(fract(u*.3 + an*.16 + .1)), vec3(.35), .4)*far*.17*smoothstep(.25, .75, vnoise(ring*1.3 + T*.15));
  // the spectrum band
  float band = smoothstep(-.1, .2, u) * (1. - smoothstep(.75, 1.3, u));
  vec3 sp = spectrum(clamp(u*.9 + .25*(vnoise(ring*3. - T*.5) - .5), 0., 1.));
  float arc = smoothstep(.3, .72, vnoise(ring*2.1 + vec2(T*.22, 3.)));
  sp = mix(sp, vec3(dot(sp, vec3(.34))), .3) * (.8 + .2*sin(u*21. + an*5.));         // fine streaks, as on oil
  c = mix(c, sp*.85, band*(.12 + .75*arc));
  // thick glossy white, rounded, with a dark streak in it
  float mu = (u + .5 + .35*sin(an*4. + T*1.3))/((.28 + .55*thick) * mix(.4, 1., smoothstep(.15, .7, STAGE)));
  float metal = (1. - smoothstep(.7, 1., abs(mu))) * smoothstep(.05, .45, thick) * smoothstep(.06, .3, STAGE);      // none on a new, empty drop
  float gloss = .97 - .28*mu*mu - .75*exp(-pow((mu - .25 - .2*sin(an*7. - T))/.14, 2.));
  c = mix(c, vec3(.9, .94, 1.)*gloss, metal);
  // black line between them, a fine white line inside and a hairline loop outside
  c *= 1. - .85*exp(-pow((u + .05)/.11, 2.));
  c += vec3(.9, .93, 1.) * exp(-pow((u + 1.05)/.09, 2.)) * .8;
  c += vec3(.8, .84, .92) * exp(-pow((u - 1.45 - .5*sin(an*2. + T*.8))/.07, 2.)) * smoothstep(.35, .7, vnoise(ring*1.4 - T*.25));
  float solid = max(max(metal, band*.7), max(far*.35, exp(-pow((u + .05)/.3, 2.))));
  return vec4(c, clamp(solid, 0., 1.));
}
float liquid(vec2 c){           // how much liquid is at this point: 0 outside .. 1 well inside
  if (LENS.z <= 0.) return 0.;
  return clamp(.56 - (body(c) + LENS.z*.09)/min(LENS.z*.7, .07), 0., 1.);
}

// the face as a dark grey mask: the picture's light and shade, without its colours
float tone(vec3 c){ float l = dot(c, vec3(.3, .4, .3)); return .05*smoothstep(0., .04, l) + .40*pow(l, .85); }

void main(){
  vec2 uv = (v - FR.xy) / FR.zw;                               // image coords
  // the head turns: what is nearer (the middle of the face) moves further than the rim
  vec2 el = (uv - vec2(.5, .45)) / vec2(.50, .56);
  float deep = max(0., 1. - dot(el, el));
  uv -= ROT * (vec2(.12, .07) * deep + vec2(.03, .018));     // the middle swings furthest, the whole head follows a little
  // the skin under the pointer stretches after it and ripples
  vec2 wd = (uv - WARP.xy)*vec2(AR, 1.);
  float wr = length(wd), ww = WARP.z * exp(-wr*wr/(.11*.11));
  vec2 wdir = wd/(wr + .001)/vec2(AR, 1.);
  uv -= DRAG * ww * .35;
  uv += wdir * sin(wr*24. - T*3.) * .0025 * ww;
  vec2 ca = (wdir*.018 + DRAG*.4) * ww;                     // red and blue come apart
  if (LENS.z > 0.){
    vec2 o = (v - LENS.xy)*vec2(ASP/WIDE, 1.);
    float dist = length(o), r = dropR(atan(o.y, o.x + 1e-5));
    float k = exp(-pow((dist - r*1.2)/(.3*r + .02), 2.)) * (1. - DIS);
    uv -= o/(dist + .001) * vec2(WIDE/ASP, 1.)/FR.zw * k * min(.09*r, .022);
  }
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
  // the liquid: nothing (0) .. a glassy chrome lip .. all liquid (1), where the skull shows
  if (MELT > .5){
    vec3 col0 = col;
    float fade = smoothstep(CUT + .05, CUT - .01, v.y);            // stays above the clone's text panel
    const float h = .005;
    vec2 hx = vec2(h/ASP, 0.), hy = vec2(0., h);
    vec2 flow = vec2(sin(v.y*19. + T*1.3 + 2.*sin(v.x*7. - T*.6)) + .45*sin(v.y*47. - T*2.1 + v.x*13.),
                     sin(v.x*15. - T*1.1 + 2.*sin(v.y*9. + T*.5)) + .45*sin(v.x*41. + T*1.7 - v.y*17.)) * vec2(.0035/ASP, .0035);
    vec2 fv = v + flow;
    float dl = liquid(fv - hx), dr = liquid(fv + hx), du = liquid(fv - hy), dd = liquid(fv + hy);
    float d = (dl + dr + du + dd) * .25;
    if (d > .004 || (LENS.z > 0. && body(v) < LENS.z*.8)){
      vec2 gd = vec2(dr - dl, dd - du) / (2.*h);             // points into the liquid
      float gl = length(gd);
      vec2 nd = gd / (gl + .001);
      float CLOSE = 0.;   // 1 where it is dissolving: soft, like smoke
      float soft = mix(.035, .3, CLOSE);
      float inside = smoothstep(.56 - soft, .56 + soft, d);
      // what is behind, bent by the liquid's slope, each colour a little differently
      vec2 bend = nd * min(gl*.02, .1) * (1. - .75*smoothstep(.7, .95, d));   // calm where it is fully open
      vec2 toImg = vec2(1.) / (FR.zw * vec2(ASP, 1.));       // canvas heights -> image coords
      vec3 under = vec3(0.);
      vec2 still = (v - FR.xy)/FR.zw;
      float broke = smoothstep(0., .4, DIS);
      vec2 sway = vec2(sin(v.y*21. + T*2.6) + .5*sin(v.y*47. - T*3.4), sin(v.x*17. - T*2.1));
      still += sway*vec2(.014, .008)*broke;
      for (int c = 0; c < 6; c++){                           // six steps through the spectrum, so colours fringe softly
        float k = float(c)/5.;
        vec2 b = base - bend * (.72 + .56*k) * toImg;
        float fc = tone(texture2D(TEX, b).rgb) * step(0., b.x) * step(b.x, 1.) * step(0., b.y) * step(b.y, 1.);
        float sc = skull_at(still + vec2((k - .5)*.05, sin(k*6.28)*.018)*broke);
        vec3 w = max(vec3(0.), 1. - abs(vec3(k) - vec3(.1, .5, .9))*2.2);
        under += w * mix(fc, sc, inside);
      }
      under /= vec3(1.9, 2.24, 1.9);
      // signals run along the circuit's traces, chips flicker
      vec2 skuv = (skAt(still) - .5)/K + .5;
      float skull = 1. - smoothstep(.36, .44, length((skAt(still) - vec2(.5, .47)) * vec2(1.05, .78)));
      vec2 lo = vec2((skuv.x - .5)*900.*AR, skuv.y*450.);       // the eyes glow
      under += vec3(.2, .8, 1.) * exp(-pow(length(vec2(abs(lo.x) - 18.9, lo.y - 228.7))/6.5, 2.)) * inside;
      // wherever the board is dark it is a night sky: deep blue, with stars that twinkle
      vec2 sq = v*vec2(ASP, 1.)*70., cell = floor(sq);
      float star = step(.93, hash(cell)) * smoothstep(.32, .02, length(fract(sq) - .5)) * (.55 + .45*sin(hash(cell + 7.)*40.));
      vec3 sky = mix(vec3(.012, .016, .026), vec3(.004, .005, .009), v.y) + vec3(.012, .016, .026)*smoothstep(.35, .8, fbm(v*vec2(ASP, 1.)*2.2)) + vec3(.85, .93, 1.)*star;
      under += sky * (1. - smoothstep(.03, .22, under.g)) * inside * (1. - skull);
      // the lip: a run of poured silver round the opening
      float wob = fbm(p*3.2 + vec2(T*.12, -T*.1));
      vec3 hue = .5 + .5*cos(6.2832*(d*1.9 + wob*1.3 + nd.x*.2 + vec3(0., .33, .67)));
      vec3 chrome = glass(mix(col0, under, inside), nd, (d - .12)/.72, wob, p);
      float steep = smoothstep(.2, .8, gl);
      float lip = smoothstep(.12, .16, d) * (1. - smoothstep(.8, .84, d)) * steep * (1. - .6*CLOSE);
      // a net of liquid strings over a fresh opening; they thin out and snap one after another
      float web = 0., webIn = 0., set = smoothstep(.3, .75, STAGE);
      if (inside > .01 && set < .97 && CLOSE < .9){
        vec2 q = p*vec2(11., 9.) + 1.2*vec2(wob, -wob) + nd*gl*.12 + 1.3*vec2(vnoise(p*13. + T*.35) - .5, vnoise(p*13. + 9. - T*.3) - .5), cell = floor(q);
        float f1 = 9., f2 = 9.; float id = 0.;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
          vec2 c = cell + vec2(float(i), float(j));
          float hs = hash(c);
          vec2 o = c + .5 + .42*sin(6.2832*vec2(hs, hash(c + 7.7)) + T*.5) - q;
          float m = dot(o, o);
          if (m < f1){ f2 = f1; f1 = m; id += hs; } else if (m < f2){ f2 = m; id += hs*.37; }
        }
        float gap = sqrt(f2) - sqrt(f1);
        float wd = (.2 + .34*vnoise(p*9. - T*.4))*max(0., 1. - set*1.4)*step(.45 + set*.5, fract(id*3.7));
        web = (1. - smoothstep(wd*.75, wd + .02, gap)) * step(.01, wd) * inside * (1. - CLOSE);
        webIn = 1. - smoothstep(wd*.2, wd*.8, gap);
      }
      col = mix(col0, under, inside);
      col = mix(col, mix(vec3(.12), vec3(.9, .92, .96)*(.7 + .5*wob), webIn), web*.95);
      // where the pointer has left, the edge turns to pale smoke, a little violet and green
      col = mix(col, vec3(.27, .28, .37)*(.45 + .9*wob) + hue*.13, CLOSE * smoothstep(.03, .3, d) * (1. - smoothstep(.6, .98, d)) * .7);
      // outside it: a soft mist with a faint rainbow
      if (YOUNG > .01){
        float bead = smoothstep(.13, .3, d);
        float loops = pow(max(0., 1. - abs(fbm(p*11. + vec2(T*.22, -T*.17)) - .5)*16.), 2.);
        vec3 film = .5 + .5*cos(6.2832*(fbm(p*5. - T*.12)*2.4 + vec3(0., .33, .67)));
        vec3 shell = glass(col0*.6, nd, (d - .13)/.75, wob, p);
        vec3 pool = mix(col0, mix(shell, col0*.45 + film*(.07 + loops*.8) + loops*.25, inside), bead);
        col = mix(col, pool, YOUNG);
      }
      vec4 rimc = dropEdge(col, fv + sway*.008*broke);
      col = mix(col0, rimc.rgb, fade);
      a0 = max(inside, rimc.a) * fade;
      if (DIS > 0.){
        // it does not shrink away: it goes soft like coloured smoke, starting at one side (the one away from
        // the pointer's side of the face) and moving across to the other
        float n = fbm(p*2.2 + vec2(T*.09, -T*.06));
        float order = clamp(.5 + SHUT.z*(v.x - SHUT.x)/(2.4*SHUT.y + .01), 0., 1.);
        float t0 = clamp((DIS - .35)/.65, 0., 1.)*1.55 - order*.95 - n*.3;
        float gone = smoothstep(-.18, .5, t0);
        float bell = smoothstep(-.3, .05, t0) * (1. - smoothstep(.15, .6, t0));
        float where = smoothstep(.0, .35, d) * fade;
        vec3 hue = .5 + .5*cos(6.2832*(fbm(p*1.7 - T*.05)*2.6 + vec3(0., .33, .67)));
        vec3 haze = vec3(.10, .11, .13)*smoothstep(.3, .7, n) + hue*.42*smoothstep(.45, .72, fbm(p*2.6 + 7. + T*.07));
        col = mix(col, col0, gone*.98) + haze * bell * where;
        a0 = max(a0*(1. - gone), bell*where*.6);
      }
    }
  }
  // the glitch trail: torn into thin slices, red, green and blue pulled apart
  vec2 tq = (v - FR.xy)/FR.zw;
  vec2 off = vec2(.022, .006);
  vec3 tr = vec3(streak(tq + off), streak(tq), streak(tq - off));
  if (max(tr.r, max(tr.g, tr.b)) > .01){
    col = col*(1. - .2*tr.g) + tr*.5;
    a0 = max(a0, max(tr.r, max(tr.g, tr.b)));
  }
  if (CUR.z > 0.){
    vec2 o = (v - CUR.xy)*vec2(ASP, 1.);
    float an = atan(o.y, o.x + 1e-5), dist = length(o);
    float r = .046*(1. + .2*(vnoise(vec2(cos(an), sin(an))*1.4 + T*.45) - .5));
    if (dist < r*2.){
      float q = dist/r, low = smoothstep(-.3, .8, sin(an) + .25*sin(T*.9)), high = smoothstep(.2, 1., -sin(an + .7));
      float rim = exp(-pow((q - 1.)/.07, 2.));
      float lip = exp(-pow((q - .76)/.17, 2.))*low + .7*exp(-pow((q - .55)/.09, 2.))*high;
      vec3 film = .5 + .5*cos(6.2832*(q*1.4 + an*.3 - T*.2 + vec3(0., .33, .67)));
      col *= 1. - .8*CUR.z*(1. - smoothstep(.85, 1.15, q));
      vec3 add = (vec3(.8, .85, .95)*rim*.35 + vec3(.55)*lip + film*(.13*exp(-pow((q - .95)/.28, 2.)) + .06*exp(-pow((q - 1.5)/.3, 2.))))*CUR.z;
      col += add;
      a0 = max(a0, max(CUR.z*(1. - smoothstep(.95, 1.2, q))*.85, dot(add, vec3(.5))));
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
  ["TEX", "MASK", "SK", "DYE", "SOFT", "ASP", "MELT", "YOUNG", "CUT", "FR", "T", "MOUTH", "HOVER", "AR", "MP", "DROPS", "SHOW", "ROT", "DIS", "WARP", "DRAG", "TR", "SHUT", "LENS", "STAGE", "WIDE", "LAG", "CUR"].forEach((k) => (U[k] = gl.getUniformLocation(pr, k)));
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

  // ---- the fluid: velocity on a small grid, the liquid ("dye") on a finer one ----
  const fluid = (() => {
    const hf = gl.getExtension("OES_texture_half_float");
    gl.getExtension("OES_texture_half_float_linear"); gl.getExtension("EXT_color_buffer_half_float");
    const VQ = "attribute vec2 a;varying vec2 s;void main(){s=a*.5+.5;gl_Position=vec4(a,0.,1.);}";
    const HEAD = `precision highp float;varying vec2 s;uniform sampler2D A,B;uniform vec2 PX;uniform float ASP,DT,K;uniform vec4 P,Q;
      vec4 a(vec2 o){return texture2D(A,s+o*PX);} vec4 b(vec2 o){return texture2D(B,s+o*PX);}
      const vec2 X=vec2(1.,0.),Y=vec2(0.,1.);void main(){`;
    const vq = sh(gl.VERTEX_SHADER, VQ);
    const prog = (body) => {
      const q = gl.createProgram(), fsh = sh(gl.FRAGMENT_SHADER, HEAD + body + "}");
      if (!vq || !fsh) return null;
      gl.attachShader(q, vq); gl.attachShader(q, fsh); gl.bindAttribLocation(q, 0, "a"); gl.linkProgram(q);
      const u = {}; ["A", "B", "PX", "ASP", "DT", "K", "P", "Q"].forEach((k) => (u[k] = gl.getUniformLocation(q, k)));
      return { q, u };
    };
    const S = {
      move: prog("vec2 c=s-DT*texture2D(B,s).xy/vec2(ASP,1.);gl_FragColor=texture2D(A,c)*K;"),
      dry: prog("gl_FragColor=texture2D(A,s)*K;"),
      push: prog("vec2 d=(s-P.xy)*vec2(ASP,1.);gl_FragColor=texture2D(A,s)+vec4(Q.xy*exp(-dot(d,d)/(P.z*P.z)),0.,0.);"),
      // r: the liquid; g: how settled the opening is there (0 fresh, full of strings .. 1 clear);
      // b: how recently the pointer was near (1 just now .. 0 long ago)
      pour: prog("vec2 d=(s-P.xy)*vec2(ASP,1.);float l=dot(d,d);vec4 o=texture2D(A,s);o.r+=max(0.,Q.y-o.r)*Q.x*exp(-l/(P.z*P.z));o.b=max(o.b,1.1*exp(-l/(P.w*P.w)));gl_FragColor=o;"),
      // near the pointer the opening spreads by itself (B: the blurred liquid) into an oval round the skull. The oval's
      // edge is a slope, and that slope is the thick silver ring; what flows out past it dries. Where the pointer has
      // not been for a while it all dissolves
      grow: prog("vec4 o=texture2D(A,s);float b=texture2D(B,s).r;vec2 q=(s-P.xy)*vec2(ASP,1.)/P.zw;float n=atan(q.y,q.x),box=smoothstep(.44,.56,P.z/ASP),e=mix(length(q),pow(dot(q*q,q*q),.25),box)*(1.+(1.-.7*Q.y)*(.022*sin(n*3.+Q.x*.7)+.014*sin(n*5.-Q.x*.9))),near=smoothstep(.18,.42,o.b),top=1.05*(1.-smoothstep(.76-.22*max(0.,-sin(n)),1.18,e));o.r+=max(0.,top-o.r)*(1.-exp(-DT*K*near*max(smoothstep(.1,.4,b),Q.y*.6)));o.r-=max(0.,o.r-top)*(1.-exp(-DT*min(K,mix(4.5,8.,Q.y))));o.r=max(0.,o.r-DT*.8*(1.-near));o.g=clamp(o.g+DT*(o.r>.75?.55:-1.5),0.,1.);o.b=max(0.,o.b-DT*.42);gl_FragColor=o;"),
      // drying: from the edges and the far corners inward
      shrink: prog("vec2 q=s-vec2(.5,.7);vec4 o=texture2D(A,s);o.r=max(0.,o.r-DT*K*(.11+(max(0.,1.03-texture2D(B,s).r)*.8+dot(q,q))));gl_FragColor=o;"),
      curl: prog("gl_FragColor=vec4(.5*(a(X).y-a(-X).y-a(Y).x+a(-Y).x));"),
      swirl: prog("float c=b(vec2(0.)).r;vec2 f=.5*vec2(abs(b(Y).r)-abs(b(-Y).r),abs(b(-X).r)-abs(b(X).r));f/=length(f)+1e-4;gl_FragColor=vec4(clamp(a(vec2(0.)).xy+f*c*K*DT,-3.,3.),0.,0.);"),
      blur: prog("vec4 c=a(vec2(0.))*.2;for(int i=1;i<5;i++){float t=float(i),w=exp(-t*t/9.);vec2 o=Q.xy*t*2.1;c+=(a(o)+a(-o))*w*.2;}gl_FragColor=c/(.2+.4*(.8948+.6412+.3679+.1690));"),
      div: prog("gl_FragColor=vec4(.5*(a(X).x-a(-X).x+a(Y).y-a(-Y).y));"),
      pres: prog("gl_FragColor=vec4((a(X).r+a(-X).r+a(Y).r+a(-Y).r-b(vec2(0.)).r)*.25);"),
      proj: prog("gl_FragColor=vec4(a(vec2(0.)).xy-.5*vec2(b(X).r-b(-X).r,b(Y).r-b(-Y).r),0.,0.);"),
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
    const flows = type !== gl.UNSIGNED_BYTE;                 // without float textures the liquid still shows, it just doesn't swirl
    let vel, dye, prs, tmp, wide, asp = 1;
    const pair = (w, h) => [buf(w, h, type), buf(w, h, type)];
    function run(p, out, A, B, o = {}) {
      gl.useProgram(p.q);
      gl.bindFramebuffer(gl.FRAMEBUFFER, out[1].fb); gl.viewport(0, 0, out[1].w, out[1].h);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, A.t); gl.uniform1i(p.u.A, 3);
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, (B || A).t); gl.uniform1i(p.u.B, 4);
      gl.uniform2f(p.u.PX, 1 / out[1].w, 1 / out[1].h); gl.uniform1f(p.u.ASP, asp);
      gl.uniform1f(p.u.DT, o.dt || 0); gl.uniform1f(p.u.K, o.k == null ? 1 : o.k);
      if (o.p) gl.uniform4f(p.u.P, o.p[0], 1 - o.p[1], o.p[2], o.p[3] || 0);
      if (o.q) gl.uniform4f(p.u.Q, o.q[0], o.q[1], 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      out.reverse();
    }
    const done = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(pr); gl.viewport(0, 0, W, H); gl.activeTexture(gl.TEXTURE0); };
    let live = 0;                                            // seconds of liquid left at most, 0: dry
    return {
      get live() { return live > 0; },
      clear() { this.resize(asp); },
      resize(a) {
        [vel, dye, prs, tmp, wide].forEach((x) => x && x.forEach((b) => { gl.deleteTexture(b.t); gl.deleteFramebuffer(b.fb); }));
        asp = a; const w = (h) => Math.max(8, Math.round(h * a));
        vel = pair(w(112), 112); prs = pair(w(112), 112); tmp = pair(w(112), 112); dye = pair(w(420), 420); wide = pair(w(140), 140);
        live = 0; done();
      },
      // x, y: canvas coords (0..1, y down); sizes in canvas heights; vx, vy: heights per second (y down)
      pour(x, y, r, k, full, reach) { run(S.pour, dye, dye[0], null, { p: [x, y, r, reach], q: [k, full] }); live = 5; },
      push(x, y, r, vx, vy) { if (flows) run(S.push, vel, vel[0], null, { p: [x, y, r], q: [vx, -vy] }); },
      step(dt, drying, spread, oval, round, age) {
        if (live <= 0) return;
        if (drying) live -= dt;
        if (flows) {
          run(S.move, vel, vel[0], vel[0], { dt, k: Math.exp(-dt * 0.9) });
          run(S.curl, tmp, vel[0]);
          run(S.swirl, vel, vel[0], tmp[0], { dt, k: 5.5 });
          run(S.div, tmp, vel[0]);
          run(S.dry, prs, prs[0], null, { k: 0.8 });
          for (let i = 0; i < 12; i++) run(S.pres, prs, prs[0], tmp[0]);
          run(S.proj, vel, vel[0], prs[0]);
          run(S.move, dye, dye[0], vel[0], { dt });
        }
        if (drying) run(S.shrink, dye, dye[0], wide[0], { dt, k: drying });
        run(S.grow, dye, dye[0], wide[0], { dt: dt * age, k: drying ? 0 : spread, p: oval, q: [performance.now() / 1000 % 628, round] });   // round: 1 a circle beside the face .. 0 the oval round the skull
        run(S.blur, wide, dye[0], null, { q: [1, 0] }); run(S.blur, wide, wide[0], null, { q: [0, 1] });
      },
      bind() { done(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, dye[0].t); gl.uniform1i(U.DYE, 5);
        gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, wide[0].t); gl.activeTexture(gl.TEXTURE0); },
    };
  })();
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(pr); gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(U.DYE, 5); gl.uniform1i(U.SOFT, 6);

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
  const st = { mouth: 0, blink: 0, hover: 0, mx: 0.5, my: 0.45, lx: 0, ly: 0, rx: 0, ry: 0, over: false, last: 0, young: 1, on: 0, px: null, py: null };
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
  let energy = 0;            // how much it has been moved lately, 0..1: the more, the wider the liquid
  let lastStir = 0;
  let trail = [];            // pointer positions not poured yet, on the canvas (0..1), null where it was lifted
  const stir = (k) => {
    if (mode !== "big") return;
    energy = Math.max(0, Math.min(1, energy + k));
    lastStir = performance.now();
  };
  const keepsScroll = (t) => t && t.closest && t.closest(".answer, .chips, input, textarea, button, a");
  function onFace(cx, cy) {
    if (mode !== "big") return false;
    const hr = hero.getBoundingClientRect();
    const x = (cx - hr.left - fr.x) / fr.w, y = (cy - hr.top - fr.y) / fr.h;
    return x > 0.06 && x < 0.94 && y > 0.02 && y < 0.9;
  }
  addEventListener("pointermove", (e) => {
    if (mode !== "big") { trail = []; return; }
    const hr = hero.getBoundingClientRect();
    act.user = performance.now();
    const mv = st.moved;
    // moving the mouse is enough; a finger has to be dragged on the face
    if ((e.pointerType === "mouse" || (st.drag && (e.buttons & 1))) && (!mv || Math.hypot(e.clientX - mv[0], e.clientY - mv[1]) > 4)) {
      // the further it has been dragged, the bigger the circle
      if (st.moved) st.grow = Math.min(1, (st.grow || 0) + Math.hypot(e.clientX - st.moved[0], e.clientY - st.moved[1]) / (hr.height * 1.7));
      st.moved = [e.clientX, e.clientY]; st.moveAt = act.user;
      st.ptr = [(e.clientX - hr.left) / hr.width, (e.clientY - hr.top) / hr.height];
    }
    const x = (e.clientX - hr.left) / hr.width, y = (e.clientY - hr.top) / hr.height;
    const ok = x > 0 && x < 1 && y > 0 && y < panelY / hr.height;   // anywhere above the text panel
    // once it is open, a moving pointer keeps it open wherever it goes, over the text panel or off to the side too;
    // the opening then stays by the nearest edge and only the other side closes
    const open = energy >= 0.12, m = st.alive;
    if (open && (!m || Math.hypot(e.clientX - m[0], e.clientY - m[1]) > 10)) { st.alive = [e.clientX, e.clientY]; lastStir = performance.now(); }
    const kx = Math.max(0.02, Math.min(0.98, x)), ky = Math.max(0.02, Math.min(panelY / hr.height - 0.02, y));
    trail.push(ok || open ? [kx, ky, ok && onFace(e.clientX, e.clientY), performance.now(), !ok] : null);
    if (trail.length > 24) trail.shift();
  }, { passive: true });
  // a finger that starts on the face moves the liquid; anywhere else it scrolls the page
  let touchOnFace = false;
  addEventListener("touchstart", (e) => {
    const tt = e.touches[0];
    trail.push(null);
    touchOnFace = !!tt && !keepsScroll(e.target) && onFace(tt.clientX, tt.clientY);
  }, { passive: true });
  addEventListener("touchmove", (e) => { if (mode === "big" && touchOnFace && e.cancelable) e.preventDefault(); }, { passive: false });
  window.__faceMelt = (k) => stir(k == null ? 1 : k);
  window.__faceMeltLevel = () => [energy, fluid && fluid.live ? 1 : 0];
  // a press that starts on the page's own buttons or text is left to them
  addEventListener("pointerdown", (e) => {
    st.drag = mode === "big" && e.button === 0 && hero.contains(e.target) && !keepsScroll(e.target);
    st.moved = [e.clientX, e.clientY];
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
    if (window.__faceHold) lastStir = now;                   // tests: hold it where it is
    if (m !== "big") { energy = 0; trail = []; st.tp = null; }
    if (now - st.openAt < 2500) { trail = []; st.tp = null; }
    if (act.playing && m === "big") {
      // the show stirs the liquid with a pointer of its own, wandering over the face
      energy = Math.max(0, Math.min(1, energy + act.melt - act.last));
      if (act.melt >= act.last && act.melt > 0) {
        lastStir = now;
        if (now - act.user > 500) {
          const k = Math.min(1, act.melt * 3), hw = hero.clientWidth, hh = hero.clientHeight;
          trail.push([(fr.x + fr.w * (0.5 + 0.34 * k * Math.sin(t * 5.1))) / hw, (fr.y + fr.h * (0.4 + 0.24 * k * Math.sin(t * 7.3 + 1))) / hh, true, now, true]);
        }
      }
      act.last = act.melt;
      if (st.mine > 0.05) handOver();
    } else st.mine = 0;
    const idle = now - lastStir > (energy < 0.12 ? 1400 : 2200);
    const resting = !idle && energy >= 0.12 && now - lastStir > 600;   // stopped, but keep it as it is
    if (idle) drops.length = 0;
    energy = Math.max(0, energy - dt * (idle ? 1.5 : energy < 0.12 ? 0.012 : 0));
    // the small circle follows the pointer while it moves; once it rests the circle holds, then turns to smoke
    const alive = m === "big" && st.ptr && now - st.moveAt < 2200 && now - (st.openAt || 0) > 2500;
    if (alive) {
      const k = st.lens ? Math.min(1, dt * 7) : 1;                    // heavy liquid: it arrives a moment late
      st.at = st.at && st.lens ? [st.at[0] + (st.ptr[0] - st.at[0]) * k, st.at[1] + (st.ptr[1] - st.at[1]) * k] : st.ptr.slice();
      st.lens = (st.lens || 0) + (1 - (st.lens || 0)) * Math.min(1, dt * 7);
      st.dis = Math.max(0, (st.dis || 0) - dt * 3);
    } else if (st.lens) {
      st.dis = (st.dis || 0) + dt / 5.5;
      if (st.dis >= 1 || m !== "big") { st.lens = 0; st.dis = 0; st.grow = 0; }
    }
    const simulate = false;                                  // the opening is the small circle now
    if (simulate && fluid && m === "big") {
      const a = W / H, sdt = Math.min(dt, 1 / 30);
      // the liquid follows the pointer a moment later, as if it were heavy
      let due = 0;
      while (due < trail.length && (!trail[due] || now - trail[due][3] > 110)) due++;
      const hh = hero.clientHeight, tall = fr.h / hh * 0.465;   // the ring fits the skull, whatever the screen
// beside the face the opening is a round bubble at the pointer; once the pointer has been on the face it is an
      // oval round the skull, which leans and widens toward the pointer: the ring goes where the mouse goes
      const fx = (fr.x + fr.w / 2) / hero.clientWidth, fy = (fr.y + fr.h * 0.418) / hh, to = st.tp && !idle ? st.tp : null;
      if (!fluid.live) { st.on = 0; st.px = st.py = null; }
      if (to) {
        const k = Math.min(1, dt * 11);
        st.px = st.px == null ? to[0] : st.px + (to[0] - st.px) * k; st.py = st.py == null ? to[1] : st.py + (to[1] - st.py) * k;
        if (to[2]) st.on = Math.min(1, st.on + dt * 1.6);
      }
      const px = st.px == null ? fx : st.px, py = st.py == null ? fy : st.py, on = st.on * st.on * (3 - 2 * st.on), mix = (p, q) => p + (q - p) * on;
      const ball = tall * (0.34 + 0.44 * Math.max(0, Math.min(1, (energy - 0.1) / 0.2)));   // it grows as a circle
      // it grows with how much the pointer has moved: a small bubble on the pointer, then the whole skull,
      // then the whole panel, board and all
      const step = (lo, hi) => { const k = Math.max(0, Math.min(1, (energy - lo) / (hi - lo))); return k * k * (3 - 2 * k); };
      const skullK = step(0.3, 0.55), wide = step(0.62, 0.92), room = panelY / hh;
      const to4 = (s, t, k) => s.map((v, i) => v + (t[i] - v) * k);
      // it opens right where the pointer is, never anywhere else; more movement only makes it bigger
      st.side = px < fx ? -1 : 1;
      const oval = to4(to4([px, py, ball * 0.95, ball], [px, py, tall * 0.95, tall * 1.2], skullK), [px, py, Math.min(a * 0.34, tall * 1.6), room * 0.6], wide);
      if (skullK > 0 && !idle && fluid.live) fluid.pour(oval[0], oval[1], Math.min(oval[2], oval[3]) * 0.6, 0.35 * skullK, 1.05, Math.max(oval[2], oval[3]) * 1.25);
      if (!fading) st.shut = [oval[0], oval[2] / a, st.side];   // where it is, for closing from one side
      let left = 10;                                         // splashes at most per frame
      trail.splice(0, due).forEach((q) => {
        const o = st.tp; st.tp = q;
        if (!q || !o) return;
        const dx = (q[0] - o[0]) * a, dy = q[1] - o[1], len = Math.hypot(dx, dy);
        if (len < 0.0005) return;
        // movement over the face or beside it (never over the text panel) opens it
        // (about half a canvas height of movement, a stroke or two across the face, before the skull starts to open)
        // a hand that trembles on one spot is not moving: only getting somewhere counts
        const far = st.anchor ? Math.hypot((q[0] - st.anchor[0]) * a, q[1] - st.anchor[1]) : len;
        if (!q[4] && far > 0.02) { st.anchor = q; stir(far * (energy < 0.12 ? 0.16 : 0.14)); st.mine = (st.mine || 0) + far * 0.05; }
        const r = 0.032 + 0.05 * energy, n = Math.min(left, Math.max(1, Math.ceil(len / (r * 0.6))));
        const open = Math.max(0, Math.min(1, (energy - 0.12) / 0.1));
        const calm = 1 - open * (0.45 + 0.35 * (1 - on));      // an open bubble keeps its shape: the pointer stirs it less
        const full = (q[2] ? 0.5 : 0.34) * (1 - open) + 1.05 * open;
        const v = Math.min(1.6, len / Math.max(dt, 0.008)) / len;
        for (let i = 1; i <= n; i++) {
          const k = i / n, sw = Math.random() - 0.5;
          const x = o[0] + (q[0] - o[0]) * k, y = o[1] + dy * k;
          // past the ring it stays a trail of glass
          const out = Math.hypot((x - oval[0]) * a / oval[2], (y - oval[1]) / oval[3]) > 0.9;
          fluid.pour(x, y, r * (0.8 + 0.4 * Math.random()), 0.5, out ? Math.min(full, on > 0.5 ? 0.5 : 0.5 - 0.3 * open) : full, fr.w / hero.clientHeight * 0.6);
          fluid.push(x, y, r * 1.1, (dx * v * 0.8 - dy * v * sw) * calm * 0.3, (dy * v * 0.8 + dx * v * sw) * calm * 0.3);
        }
        left = Math.max(1, left - n);
      });
      // drops of liquid circle the head while it is open; they wrap round it, stretch, and merge with the ring
      const orbs = 0;                                        // no stray drops away from the pointer
      if (orbs > 0.02 && !calmMotion) for (let i = 0; i < 3; i++) {
        const an = t * (0.75 + 0.12 * i) + i * 2.1, far = 1.22 + 0.12 * Math.sin(t * 0.9 + i * 1.7), r = (0.034 + 0.012 * i) * (0.5 + 0.5 * orbs);
        const ow = Math.max(oval[2], tall * 0.98), x = oval[0] + Math.cos(an) * Math.min(ow * far * 1.22, a * 0.47) / a, y = oval[1] + Math.sin(an) * tall * far * 0.72;
        if (y > panelY / hh - 0.02) continue;
        fluid.pour(x, y, r, 0.3, 0.62 * orbs, r * 1.8);
        fluid.push(x, y, r * 1.4, -Math.sin(an) * 0.05, Math.cos(an) * 0.05);
      }
      // a fresh trail is a pool of black glass with a thin white edge; with more movement it turns to rainbow and chrome
      st.young = fluid.live ? Math.min(st.young, 1 - Math.max(0, Math.min(1, (energy - 0.05) / 0.05))) : 1;
      if (fluid.live) {
        fluid.step(sdt, fading ? 0 : st.young < 0.01 && idle ? 3 : energy < 0.12 ? 1.5 : 0,      // until it opens, the trail keeps drying behind the pointer
          9 * Math.max(0, Math.min(1, (energy - 0.12) / 0.25)),
          oval, 1 - on, resting || fading ? 0.04 : 1);
        fluid.bind();
      }
    }
    // the head leans toward the pointer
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
      gl.uniform2f(U.DRAG, on ? dx : 0, on ? dy : 0);
      // the path behind the pointer: a point every few hundredths of a second, each fading out
      const tp = st.path || (st.path = new Float32Array(30));
      const moved = Math.hypot(st.mx - tp[0], st.my - tp[1]);
      for (let i = 2; i < 30; i += 3) tp[i] *= 0.962;
      if (on && moved > 0.008 && now - (st.pathAt || 0) > 55) {
        const first = !st.pathAt || now - st.pathAt > 300;      // after a pause the path starts afresh
        tp.copyWithin(3, 0, 27);
        if (first) for (let i = 0; i < 30; i += 3) { tp[i] = st.mx; tp[i + 1] = st.my; tp[i + 2] = 0; }
        tp[0] = st.mx; tp[1] = st.my; tp[2] = first ? 0 : Math.min(1, moved * 24);
        st.pathAt = now;
      }
      gl.uniform3fv(U.TR, tp);
    }
    gl.uniform1f(U.DIS, m === "big" ? st.dis || 0 : 0);
    // small at first, then growing until the whole skull fits inside it
    st.size = st.lens ? (st.size || 0) + Math.max(-dt, Math.min(dt * 0.17, (st.grow || 0) - (st.size || 0))) : 0;   // never faster than about six seconds to full
    const big = st.size * st.size * (3 - 2 * st.size);
    const lr = st.lens ? (fr.h / hero.clientHeight) * (0.13 + 0.45 * big) * st.lens : 0, at = st.at || [0.5, 0.5];
    // as in the recording: it turns into a wide oval, and only the last part of the growth draws it over the face
    const ramp = (lo, hi) => { const k = Math.max(0, Math.min(1, (st.size - lo) / (hi - lo))); return k * k * (3 - 2 * k); };
    const wider = 1 + 0.5 * ramp(0.45, 1), home = ramp(0.62, 1);
    const cx = at[0] + ((fr.x + fr.w / 2) / hero.clientWidth - at[0]) * home, cy = at[1] + ((fr.y + fr.h * 0.44) / hero.clientHeight - at[1]) * home;
    gl.uniform3f(U.LENS, cx, cy, lr);
    gl.uniform1f(U.STAGE, st.size);
    // the cursor's drop is there as soon as the mouse is over the panel, and follows a moment behind
    const here = m === "big" && st.ptr && st.over && !calmMotion;
    if (here) { const k = Math.min(1, dt * 12); st.cur = st.curOn > 0.01 ? [st.cur[0] + (st.ptr[0] - st.cur[0]) * k, st.cur[1] + (st.ptr[1] - st.cur[1]) * k] : st.ptr.slice(); }
    st.curOn = (st.curOn || 0) + ((here ? 1 - 0.85 * big : 0) - (st.curOn || 0)) * Math.min(1, dt * 6);
    gl.uniform3f(U.CUR, st.cur ? st.cur[0] : 0.5, st.cur ? st.cur[1] : 0.5, st.curOn < 0.01 ? 0 : st.curOn);
    const pull = st.lens && st.ptr ? [(at[0] - st.ptr[0]) * (W / H), at[1] - st.ptr[1]] : [0, 0], far = Math.hypot(pull[0], pull[1]);
    gl.uniform3f(U.LAG, far ? pull[0] / far : 0, far ? pull[1] / far : 0, Math.min(0.2, far * 1.5));
    gl.uniform1f(U.WIDE, wider);
    gl.uniform1f(U.YOUNG, 1 - ramp(0.04, 0.19));
    gl.uniform3f(U.SHUT, cx, lr * wider / (W / H), at[0] < 0.5 ? -1 : 1);
    gl.uniform1f(U.SHOW, m === "big" ? act.show * (1 - act.scroll) : 1);
    const sway = calmMotion ? 0 : 0.12 * Math.sin(t * 0.6);     // it never holds quite still
    // while it speaks the head moves with the voice: small nods on the syllables and a slow turn
    st.voice = (st.voice || 0) + ((st.mouth > 0.04 ? 1 : 0) - (st.voice || 0)) * 0.05;
    const talk = calmMotion ? 0 : st.voice, nod = talk * (st.mouth * 0.3 + 0.1 * Math.sin(t * 2.7)), turn = talk * 0.16 * Math.sin(t * 1.3);
    if (m === "big") gl.uniform2f(U.ROT, Math.max(-1, Math.min(1, st.rx + act.turn + sway + turn)), Math.max(-1, Math.min(1, st.ry * 0.85 + act.nod + sway * 0.5 + act.scroll * 0.6 + nod)));
    else gl.uniform2f(U.ROT, 0, 0);
    gl.uniform1f(U.MELT, m === "big" && st.lens ? 1 : 0);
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
