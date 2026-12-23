// The flight: real planet maps lit by one sun, a small spacecraft, a galaxy and a ray-traced black hole.
import * as THREE from './vendor/three.bundle.min.js';

const R = 10, GAP = 640; // radius of every body and distance between stops: made to look good, not to scale
const { sin, cos, exp, PI, max, min, abs, floor } = Math;
// One row per stop. wide / tall: where the body sits seen from the stop (right, up, ahead, in radii) on wide and upright screens.
// sun: direction of the light. turn: [tilt, longitude facing us, roll] in degrees.
const BODIES = [
  { map: 'earth', wide: [.44, -1.06, 2.02], tall: [.10, -.99, 1.95], sun: [.80, .16, -.62], turn: [-27, 80, 8], air: [.25, .52, 1], glow: 1.5, earth: 1, spin: .002 },
  { map: 'moon', wide: [-1.30, -.30, 2.05], tall: [.2, 1.24, 3.0], sun: [.93, .28, .16], turn: [8, -20, 0], bump: 5 },
  { map: 'mars', wide: [1.32, .10, 2.3], tall: [-.1, 1.22, 3.0], sun: [-.80, .35, .48], turn: [16, -60, -20], lit: .72, air: [1, .55, .32], glow: .55, bump: 2.4 },
  { map: 'jupiter', wide: [-1.22, .15, 1.95], tall: [.2, 1.20, 2.7], sun: [.90, .22, .34], turn: [12, -80, 6], lit: .44, air: [.95, .75, .55], glow: .25, spin: .012, moon: 1 },
  { map: 'saturn', wide: [1.55, .25, 3.6], tall: [0, 1.65, 5.2], sun: [-.86, .40, .26], turn: [21, 0, -20], lit: .42, air: [1, .85, .6], glow: .2, ring: 1, spin: .01 },
  { map: 'uranus', wide: [-1.35, .05, 2.6], tall: [.1, 1.22, 3.1], sun: [.92, .25, .12], turn: [0, 0, 82], lit: .42, air: [.45, .9, 1], glow: .5 },
  { map: 'neptune', wide: [1.28, .08, 2.05], tall: [-.1, 1.20, 2.8], sun: [-.80, .25, .40], turn: [18, 20, -24], lit: .55, air: [.3, .5, 1], glow: .7, spin: .006 },
  { map: 'pluto', wide: [-1.36, .06, 2.4], tall: [.1, 1.22, 3.0], sun: [.86, .25, .36], turn: [26, 168, 0], lit: .70, air: [.45, .62, .95], glow: .22, bump: 3 },
  { map: 'star', wide: [1.45, .12, 2.6], tall: [0, 1.32, 3.4], sun: [-.4, .1, .9], turn: [10, 0, 14], star: 1, spin: .008 },
  { galaxy: 1, wide: [-1.9, .30, 5.2], tall: [0, 1.65, 7.4], sun: [.5, .6, .6] },
  { hole: 1, wide: [2.05, .10, 7.0], tall: [0, 1.75, 10.5], sun: [.6, .3, .3] },
];

const NOISE = `
  float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + 1.7; a *= .5; } return s; }`;
const SKY = `uniform sampler2D milky; ${NOISE}
  vec3 starsAt(vec3 d, float n, float keep) {
    vec3 a = abs(d), c; // six faces of a cube, a jittered star per cell
    vec2 p = a.x > a.y && a.x > a.z ? d.yz / a.x : a.y > a.z ? d.xz / a.y : d.xy / a.z;
    float face = a.x > a.y && a.x > a.z ? (d.x > 0. ? 1. : 2.) : a.y > a.z ? (d.y > 0. ? 3. : 4.) : (d.z > 0. ? 5. : 6.);
    vec2 g = p * n, i = floor(g); vec3 s = vec3(i, face * 31.);
    float r = h3(s + .5); if (r < keep) return vec3(0.);
    vec2 o = vec2(h3(s + 3.1), h3(s + 7.7)) * .6 + .2; float px = max(length(fwidth(d)) * n * .9, .035), q = length(fract(g) - o) / px;
    float b = pow((r - keep) / (1. - keep), 5.) * 2.6 + .10; b *= min(1., .06 / px);
    return b * exp(-q * q * 1.4) * mix(vec3(1., .74, .5), vec3(.68, .82, 1.), h3(s + 9.9)); }
  vec3 skyAt(vec3 d) {
    d = normalize(d); vec3 t = vec3(d.x * .82 - d.y * .57, d.x * .57 + d.y * .82, d.z); // lean the Milky Way across the view
    vec2 uv = vec2(atan(t.x, -t.z) / 6.2831853 + .5, asin(clamp(t.y, -1., 1.)) / 3.14159265 + .5);
    vec3 m = textureLod(milky, uv, 0.).rgb;
    m = mix(m, vec3(dot(m, vec3(.33))) * vec3(.92, .96, 1.12), .5); return pow(m, vec3(1.35)) * .052 + starsAt(d, 70., .80) * .8 + starsAt(d.zxy, 170., .82) * .42; }`;
const VERT = 'varying vec3 vW, vN; varying vec2 vU; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal; vU = uv; gl_Position = projectionMatrix * viewMatrix * w; }';

const PLANET = `
  uniform sampler2D map, lights, clouds; uniform vec3 sun, air, centre, ringN; uniform float bump, glow, earth, lit, ring, time; varying vec3 vW, vN; varying vec2 vU;
  ${'RINGS'}
  float lum(vec2 u) { return dot(texture2D(map, u).rgb, vec3(.333)); }
  void main() {
    vec3 N = normalize(vN), V = normalize(cameraPosition - vW), c = texture2D(map, vU).rgb;
    float flat_ = dot(N, sun);
    if (bump > 0.) { // relief: brighter ground is taken as higher ground
      vec2 e = vec2(1. / 1024., 1. / 512.); vec3 T = normalize(cross(vec3(0., 1., 0.), N)), B = cross(N, T);
      float h = lum(vU); N = normalize(N - bump * ((lum(vU + vec2(e.x, 0.)) - h) * T + (lum(vU + vec2(0., e.y)) - h) * B)); }
    float l = dot(N, sun), day = smoothstep(-.02, .10, flat_) * max(l, 0.), rim = 1. - max(dot(normalize(vN), V), 0.);
    vec3 col;
    if (earth > .5) {
      float cl = texture2D(clouds, vU + vec2(time * .0006, 0.)).r; cl = smoothstep(.12, .95, cl);
      float sea = smoothstep(.02, .10, c.b - c.r); vec3 H = normalize(sun + V);
      float soft = smoothstep(-.10, .30, flat_);
      vec3 warm = mix(vec3(1., .42, .16), vec3(1.), smoothstep(0., .34, flat_));
      vec3 land = c * 1.5 + sea * pow(max(dot(N, H), 0.), 60.) * vec3(1., .8, .6) * .9 * (1. - cl);
      col = mix(land, vec3(1.02), cl * .92) * max(flat_ + .05, 0.) * soft * warm * 1.9;
      float city = texture2D(lights, vU).r; float night = 1. - smoothstep(-.16, .06, flat_);
      col += (pow(city, 1.5) * vec3(1., .62, .27) * 6. + pow(c, vec3(.8)) * vec3(.030, .036, .055) + cl * vec3(.010, .014, .024)) * night * (1. - cl * .55);
    } else col = c * c * .25 + c * .75, col *= day * 2.3 * lit + .0015;
    if (ring > .5) { float k = -dot(vW - centre, ringN) / dot(sun, ringN); if (k > 0.) col *= 1. - .85 * rings(length(vW + sun * k - centre) / ${R}.).a; }
    col += air * glow * pow(rim, 3.2) * smoothstep(-.15, .45, flat_) * .75;
    gl_FragColor = vec4(col, 1.); }`;
const RINGS = `
  float r1(float x) { return fract(sin(floor(x) * 91.7) * 4375.5); } float rn(float x) { float f = fract(x); return mix(r1(x), r1(x + 1.), f * f * (3. - 2. * f)); }
  vec4 rings(float r) { // C ring, bright B ring, Cassini division, A ring with the Encke gap
    float d = smoothstep(1.24, 1.30, r) * .16; d = mix(d, .86, smoothstep(1.52, 1.56, r)); d = mix(d, .07, smoothstep(1.945, 1.955, r));
    d = mix(d, .62, smoothstep(2.02, 2.03, r)); d *= 1. - smoothstep(2.262, 2.272, r); d *= 1. - .85 * (smoothstep(2.208, 2.211, r) - smoothstep(2.217, 2.220, r));
    float g = rn(r * 46.) * .5 + rn(r * 160.) * .3 + rn(r * 520.) * .2;
    return vec4(mix(vec3(.62, .52, .42), vec3(1., .90, .76), g) * (.55 + .6 * g), clamp(d * (.62 + .62 * g), 0., 1.)); }`;
const AIR = `
  uniform vec3 sun, air, centre; uniform float glow, thick; varying vec3 vW, vN; varying vec2 vU;
  void main() {
    vec3 rd = normalize(vW - cameraPosition), o = cameraPosition - centre; vec3 near = o - rd * dot(o, rd); float b = length(near) / ${R}., alt = (b - 1.) / thick;
    vec3 n = normalize(near); float lit = smoothstep(-.42, .30, dot(n, sun)), ahead = pow(max(dot(rd, sun), 0.), 10.);
    float d = alt > 0. ? exp(-alt * 4.6) * (1. - smoothstep(.6, 1., alt)) : pow(max(b, 0.), 26.) * .55;
    vec3 col = mix(mix(vec3(1., .42, .16), air, .25), air, smoothstep(-.12, .34, dot(n, sun)));
    gl_FragColor = vec4(col * d * lit * glow * (1.1 + 5. * ahead), 1.); }`;
const STAR = `
  uniform sampler2D map; uniform float time; varying vec3 vW, vN; varying vec2 vU; ${NOISE}
  void main() {
    float m = max(dot(normalize(vN), normalize(cameraPosition - vW)), 0.);
    vec3 q = normalize(vN) * 7.; float n = fbm(q + fbm(q + time * .05) * 1.6);
    float heat = dot(texture2D(map, vU + (n - .5) * .012).rgb, vec3(.45, .4, .15)) * (.62 + .85 * n);
    vec3 c = mix(vec3(.55, .035, .008), vec3(1., .34, .07), smoothstep(.12, .52, heat)); c = mix(c, vec3(1., .80, .45), smoothstep(.46, .86, heat));
    gl_FragColor = vec4(c * (.40 + 1.0 * pow(heat, 3.)) * mix(.42, 1.25, pow(m, .55)), 1.); }`;
const CORONA = `
  uniform float time; varying vec2 vU; ${NOISE}
  void main() { vec2 p = (vU - .5) * 5.; float r = length(p); vec2 a = p / max(r, .01);
    float ray = fbm(vec3(a * 2.4, r * .5 - time * .04)), k = exp(-(r - 1.) * (3.4 - 2.4 * ray)) * smoothstep(.93, 1.01, r) * smoothstep(2.5, 1.5, r);
    gl_FragColor = vec4(vec3(1., .27, .06) * k * .55, 1.); }`;
const GALAXY = `
  varying vec2 vU; uniform float time; ${NOISE}
  void main() { vec2 p = (vU - .5) * 2.; float r = length(p); if (r > 1.) discard;
    float a = atan(p.y, p.x) + time * .004, w = a - log(r + .03) * 2.7; vec3 q = vec3(cos(w), sin(w), 0.) * 1.3;
    float cloud = fbm(vec3(p * 7., 2.)), fine = fbm(vec3(p * 24., 5.));
    float arm = pow(.5 + .5 * cos(2. * w + (cloud - .5) * 2.4), 1.7), dust = smoothstep(.42, .75, pow(.5 + .5 * cos(2. * w + 1.05 + (fine - .5) * 2.6), 3.) * (.55 + cloud));
    float disc = exp(-r * 3.3) * smoothstep(1., .55, r), core = exp(-r * r * 90.) * 1.2 + exp(-r * 11.) * .7;
    vec3 c = disc * (arm * (.35 + 1.5 * fine * cloud * 2.) * mix(vec3(1., .82, .62), vec3(.42, .60, 1.), smoothstep(.08, .5, r)) * 1.55 + vec3(.32, .25, .24) * .5);
    c += pow(max(fbm(vec3(p * 30., 9.)) - .52, 0.) * 4., 2.) * arm * disc * vec3(1., .25, .42) * 2.6 * smoothstep(.12, .3, r);
    c = c * (1. - .78 * dust * smoothstep(.05, .16, r)) + core * vec3(1., .80, .54);
    gl_FragColor = vec4(c, 1.); }`;
const HOLE = `
  uniform vec3 centre, axis; uniform float size, time; varying vec3 vW; ${SKY}
  void main() {
    vec3 rd = normalize(vW - cameraPosition), o = (cameraPosition - centre) / size; const float E = 15.;
    float b = dot(o, rd), h = b * b - dot(o, o) + E * E; if (h < 0.) discard;
    vec3 p = o + rd * max(0., -b - sqrt(h)), v = rd; float edge = length(o - rd * b) / E;
    vec3 L = cross(p, v); float h2 = dot(L, L); vec3 col = vec3(0.); float left = 1., side = dot(p, axis); bool gone = false;
    vec3 X = normalize(cross(axis, vec3(0., 0., 1.))), Y = cross(axis, X);
    p += v * h3(vec3(gl_FragCoord.xy, 1.)) * .12;
    for (int i = 0; i < 190; i++) {
      float r2 = dot(p, p), r = sqrt(r2); if (r < 1.02) { gone = true; break; } if (r > E + .3 && dot(p, v) > 0.) break;
      float dt = clamp((r - .85) * .16, .025, .75); vec3 was = p;
      v += -1.5 * h2 * p / (r2 * r2 * r) * dt; p += v * dt;
      float s = dot(p, axis);
      if (s * side < 0.) { // crossed the disc of hot gas
        vec3 q = mix(was, p, side / (side - s)); float d = length(q);
        if (d > 2.5 && d < 10.5) {
          float a = atan(dot(q, Y), dot(q, X)), turn = a + time * .9 / pow(d, 1.1);
          float n = fbm(vec3(cos(turn) * 2.2, sin(turn) * 2.2, d * 1.15)) * .62 + n3(vec3(cos(turn) * 3., sin(turn) * 3., d * 8.)) * .38;
          float f = smoothstep(2.5, 3.3, d) * smoothstep(10.5, 5., d) * smoothstep(.22, .72, n);
          vec3 flow = normalize(cross(axis, q)); float beam = 1. / (1. + .46 * dot(flow, normalize(v)) * sqrt(2.6 / d)); beam = beam * beam * beam;
          float heat = pow(2.9 / d, 1.5) * beam;
          vec3 c = mix(vec3(1., .26, .05), vec3(1., .74, .42), clamp(heat * 1.1, 0., 1.)); c = mix(c, vec3(1., .96, .92), clamp(heat - .8, 0., 1.));
          col += left * c * f * (heat * 1.15 + .10); left *= 1. - .82 * f; } }
      side = s; if (left < .02) break; }
    if (!gone) col += left * skyAt(mix(normalize(v), rd, smoothstep(.62, .98, edge)));
    gl_FragColor = vec4(col, 1.); }`;

// ---------- spacecraft: capsule, gold-foil service module, two solar wings; nose towards -z ----------
function craft(env) {
  const std = (color, roughness, metalness, more) => new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap: env, ...more });
  const foil = std(0xe0962c, .26, 1, { envMapIntensity: 1.05 });
  foil.onBeforeCompile = s => { // crumpled film
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vR; ${NOISE}`)
      .replace('#include <normal_fragment_maps>', 'vec3 cr = floor(vR * 13. + 2.2 * n3(vR * 9.)); normal = normalize(normal + (vec3(h3(cr), h3(cr + 5.), h3(cr + 11.)) - .5) * .62 + (vec3(n3(vR * 38.), n3(vR * 38. + 9.), n3(vR * 38. + 20.)) - .5) * .5);');
  };
  const cell = document.createElement('canvas'); cell.width = 512; cell.height = 256;
  { const g = cell.getContext('2d'); g.fillStyle = '#b9bec8'; g.fillRect(0, 0, 512, 256);
    for (let x = 0; x < 16; x++) for (let y = 0; y < 8; y++) { const t = (x * 7 + y * 13) % 5; g.fillStyle = `rgb(${12 + t * 3},${24 + t * 5},${74 + t * 9})`; g.fillRect(x * 32 + 1.5, y * 32 + 1.5, 29, 29); g.fillStyle = '#8fa0c455'; g.fillRect(x * 32 + 10, y * 32, 1, 32); g.fillRect(x * 32 + 21, y * 32, 1, 32); } }
  const cells = new THREE.CanvasTexture(cell); cells.colorSpace = THREE.SRGBColorSpace; cells.anisotropy = 8;
  const white = std(0xe9eaec, .42, .05), dark = std(0x17181b, .55, .4), metal = std(0xc9ccd2, .22, 1), wing = std(0xffffff, .22, .55, { map: cells }), glass = std(0x05070c, .05, .2, { envMapIntensity: 2 });
  const root = new THREE.Group(), add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; root.add(m); return m; };
  const turned = (pts, n = 48) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
  add(turned([[0, .62], [.07, .615], [.13, .59], [.15, .55], [.17, .53], [.445, -.02], [.46, -.06], [.44, -.09], [0, -.09]]), white, 0, 0, -.52, -PI / 2);
  add(turned([[.152, .562], [.176, .562], [.176, .535], [.152, .535]]), metal, 0, 0, -.52, -PI / 2);
  add(turned([[.452, -.02], [.468, -.055], [.452, -.095], [.40, -.10]]), dark, 0, 0, -.52, -PI / 2);
  for (const a of [.5, 1.35, 2.2, 3.7, 4.9]) { // windows on the cone
    const r = .315, m = add(new THREE.CylinderGeometry(.052, .052, .016, 24), metal, cos(a) * r, sin(a) * r, -.79), up = new THREE.Vector3(cos(a), sin(a), -.5).normalize();
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    const g = add(new THREE.CylinderGeometry(.039, .039, .02, 24), glass, cos(a) * r, sin(a) * r, -.79); g.quaternion.copy(m.quaternion);
  }
  add(new THREE.CylinderGeometry(.415, .415, .84, 48, 12), foil, 0, 0, .02, PI / 2);
  for (const z of [-.39, -.02, .43]) add(new THREE.CylinderGeometry(.424, .424, .03, 48), metal, 0, 0, z, PI / 2);
  add(turned([[0, 0], [.40, 0], [.30, -.08], [.10, -.11]]), dark, 0, 0, .45, -PI / 2);
  add(turned([[.075, .02], [.07, -.03], [.115, -.12], [.17, -.24], [.205, -.36], [.195, -.36], [.16, -.24], [.10, -.12], [.05, -.03]]), std(0x54504c, .34, .9, { side: THREE.DoubleSide }), 0, 0, .53, -PI / 2);
  for (let i = 0; i < 4; i++) { // thruster pods, tanks
    const a = i * PI / 2 + PI / 4; add(new THREE.SphereGeometry(.085, 20, 14), metal, cos(a) * .27, sin(a) * .27, .52);
    const p = add(new THREE.BoxGeometry(.09, .13, .15), white, cos(a) * .445, sin(a) * .445, -.2); p.rotation.z = a;
    for (const z of [-.09, .09]) add(new THREE.CylinderGeometry(.013, .024, .05, 12), dark, cos(a) * .47, sin(a) * .47, -.2 + z, z < 0 ? -PI / 2 : PI / 2);
  }
  const wings = [-1, 1].map(s => {
    const g = new THREE.Group(); g.position.set(s * .42, 0, .16); root.add(g);
    const part = (geo, mat, x, y = 0, z = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(s * x, y, z); m.rotation.z = rz; m.castShadow = m.receiveShadow = true; g.add(m); };
    part(new THREE.CylinderGeometry(.014, .014, .22, 10), metal, .10, 0, 0, PI / 2);
    for (let i = 0; i < 3; i++) { part(new THREE.BoxGeometry(.60, .52, .012), wing, .50 + i * .625); part(new THREE.BoxGeometry(.60, .016, .03), metal, .50 + i * .625, 0, -.014); part(new THREE.CylinderGeometry(.012, .012, .52, 8), metal, .19 + i * .625); }
    return g;
  });
  add(turned([[0, 0], [.06, .008], [.11, .03], [.15, .065], [.147, .07], [.10, .036], [0, .008]], 36), white, 0, .60, .22, -.9, 0, .2); add(new THREE.CylinderGeometry(.01, .01, .22, 8), metal, 0, .50, .24);
  add(new THREE.CylinderGeometry(.004, .004, .42, 6), metal, .12, -.60, .1, .3);
  [0xff8a26, 0xf6f6f4, 0x138808].forEach((color, i) => { const m = add(new THREE.CylinderGeometry(.4165, .4165, .035, 12, 1, true, PI / 2 - .17, .34), std(color, .5, 0), 0, 0, -.12 + i * .035, PI / 2); m.rotation.set(PI / 2, 0, 0); m.scale.set(1.012, 1, 1.012); });
  return { root, wings };
}

export async function start(canvas, { calm, stops, progress }) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance', antialias: false });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, .1, 6000), black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
  const loader = new THREE.TextureLoader(), load = async name => { const t = await loader.loadAsync(new URL(`maps/${name}.webp`, import.meta.url).href); t.colorSpace = ['clouds', 'lights'].includes(name) ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  let done = 0; const step = t => { progress(.1 + .22 * ++done); return t; };
  const [milky, earth, lights, clouds] = await Promise.all(['milky-way', 'earth', 'lights', 'clouds'].map(n => load(n).then(step)));
  milky.generateMipmaps = false; milky.minFilter = THREE.LinearFilter;

  const shade = (fragmentShader, uniforms, more = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, ...more });
  const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const time = { value: 0 }, u = value => ({ value }), V3 = a => new THREE.Vector3(...a);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { milky: u(milky) },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); }', fragmentShader: `varying vec3 vD; ${SKY} void main() { gl_FragColor = vec4(skyAt(vD), 1.); }`,
  })); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

  // ---------- bodies ----------
  const ball = new THREE.SphereGeometry(R, 160, 96), rad = PI / 180, wait = [];
  const bodies = BODIES.slice(0, stops).map((b, i) => {
    const g = new THREE.Group(), sun = V3(b.sun).normalize(); g.position.set(0, i * 24, -i * GAP); scene.add(g);
    const centre = u(g.position), out = { g, sun, b };
    if (b.map) {
      const map = u(i ? black : earth), [tilt, lon, roll] = b.turn; if (i) wait.push([b.map, map]);
      const pole = new THREE.Group(); pole.rotation.set(tilt * rad, 0, roll * rad, 'XZY'); g.add(pole);
      const ringN = u(new THREE.Vector3(0, 1, 0).applyEuler(pole.rotation));
      const mat = b.star ? shade(STAR, { map, time }) : shade(PLANET.replace('RINGS', RINGS), { map, lights: u(lights), clouds: u(clouds), sun: u(sun), air: u(V3(b.air || [0, 0, 0])), centre, ringN, lit: u(b.lit || .8), bump: u(b.bump || 0), glow: u(b.glow || 0), earth: u(b.earth || 0), ring: u(b.ring || 0), time });
      const m = new THREE.Mesh(ball, mat); out.turn = m; out.lon = (-90 - lon) * rad; m.rotation.y = out.lon; pole.add(m);
      if (b.air) { const thick = b.earth ? .032 : .05; const a = new THREE.Mesh(new THREE.SphereGeometry(R * (1 + thick), 128, 80), shade(AIR, { sun: u(sun), air: u(V3(b.air)), centre, glow: u(b.glow), thick: u(thick) }, ADD)); g.add(a); }
      if (b.ring) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(R * 1.2, R * 2.3, 200, 1), shade(`uniform vec3 sun, centre, ringN; varying vec3 vW; ${RINGS}
          void main() { vec3 q = vW - centre; vec4 c = rings(length(q) / ${R}.); float b = dot(q, sun); float off = length(q - sun * b);
            float lit = b < 0. ? smoothstep(${R}. * .985, ${R}. * 1.02, off) : 1.; vec3 V = normalize(cameraPosition - vW);
            float same = dot(ringN, sun) * dot(ringN, V) > 0. ? 1. : .35; gl_FragColor = vec4(c.rgb * (lit * same * .62 + .004), c.a); }`, { sun: u(sun), centre, ringN }, { transparent: true, side: THREE.DoubleSide, depthWrite: false }));
        ring.rotation.x = -PI / 2; pole.add(ring);
      }
      if (b.moon) { const io = u(black); wait.push(['io', io]); const m2 = new THREE.Mesh(new THREE.SphereGeometry(R * .085, 64, 40), shade(PLANET.replace('RINGS', RINGS), { map: io, lights: u(black), clouds: u(black), sun: u(sun), air: u(V3([0, 0, 0])), centre, ringN, lit: u(.6), bump: u(1), glow: u(0), earth: u(0), ring: u(0), time })); g.add(m2); out.moon = m2; }
      if (b.star) { const c = new THREE.Mesh(new THREE.PlaneGeometry(R * 5, R * 5), shade(CORONA, { time }, ADD)); g.add(c); out.face = c; }
    }
    if (b.galaxy) {
      const disc = new THREE.Group(); disc.rotation.set(-1.02, .34, .3); g.add(disc);
      disc.add(new THREE.Mesh(new THREE.PlaneGeometry(R * 4.4, R * 4.4), shade(GALAXY, { time }, { ...ADD, side: THREE.DoubleSide })));
      const n = 9000, pos = new Float32Array(n * 3), col = new Float32Array(n * 3); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, c = new THREE.Color();
      for (let k = 0; k < n; k++) {
        const r = -Math.log(1 - rnd() * .96) * .28 + .02, w = (rnd() < .5 ? 0 : PI) + (rnd() + rnd() + rnd() - 1.5) * .8 + Math.log(r + .03) * 2.7;
        pos.set([cos(w) * r * R * 2.2, sin(w) * r * R * 2.2, (rnd() + rnd() - 1) * R * .10 * exp(-r)], k * 3);
        c.setHSL(rnd() < .7 ? .6 : .07, .7, .75).multiplyScalar(.12 + rnd() ** 8 * 1.6); col.set([c.r, c.g, c.b], k * 3);
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      disc.add(new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, ...ADD }))); out.disc = disc;
    }
    if (b.hole) { const size = 2.35, m = new THREE.Mesh(new THREE.SphereGeometry(size * 15, 48, 32), shade(HOLE, { centre, axis: u(new THREE.Vector3(.24, .955, .17).normalize()), size: u(size), time, milky: u(milky) })); m.renderOrder = -5; g.add(m); out.hole = m; }
    return out;
  });
  // The rising sun behind the Earth
  const glare = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shade('varying vec2 vU; void main() { vec2 p = (vU - .5) * 2.; float r = length(p); float k = smoothstep(.034, .028, r) * 30. + .035 / (r * r + .004) * .22 + .5 * exp(-abs(p.y) * 60.) * exp(-abs(p.x) * 5.); gl_FragColor = vec4(vec3(1., .84, .62) * k * smoothstep(1., .5, r), 1.); }', {}, ADD));
  glare.scale.setScalar(620); glare.position.copy(bodies[0].g.position).addScaledVector(bodies[0].sun, 900); scene.add(glare);

  // ---------- spacecraft and its light ----------
  const box = new THREE.Scene(), panel = (color, k, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); box.add(m); };
  box.background = new THREE.Color(0x05070d); panel(0xfff2dd, 9, 6, 5, 4, 5, 5); panel(0xfff2dd, 5, -7, 3, 2, 2, 6); panel(0x4b86d8, 1.6, 0, -6, 0, 12, 12); panel(0xffb070, 2.4, 2, 1, -8, 6, 2);
  const env = new THREE.PMREMGenerator(renderer).fromScene(box, .03).texture;
  const { root: ship, wings } = craft(env); scene.add(ship);
  const key = new THREE.DirectionalLight(0xfff3e2, 3.4), fill = new THREE.HemisphereLight(0x9fb8ff, 0x101018, .16); scene.add(key, key.target, fill);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 20 }); key.shadow.bias = -.0006; key.shadow.normalBias = .012; renderer.shadowMap.enabled = true;
  const plume = new THREE.Mesh(new THREE.ConeGeometry(.17, 1, 32, 12, true).translate(0, -.5, 0).rotateX(-PI / 2), shade('uniform float power, time; varying vec2 vU; varying vec3 vW, vN; void main() { float k = pow(vU.y, 2.2) * (.75 + .25 * sin(vU.y * 60. - time * 50.)); float e = abs(dot(normalize(vN), normalize(cameraPosition - vW))); gl_FragColor = vec4(mix(vec3(.12, .35, 1.), vec3(.8, .92, 1.), vU.y * vU.y) * k * e * power * 3.5, 1.); }', { power: u(0), time }, { ...ADD, side: THREE.DoubleSide }));
  plume.position.z = .84; ship.add(plume);
  const nozzle = new THREE.PointLight(0x5a9bff, 0, 5); nozzle.position.z = 1.1; ship.add(nozzle);

  // ---------- asteroids between Mars and Jupiter ----------
  const rock = new THREE.IcosahedronGeometry(1, 5), rp = rock.attributes.position, tmp = new THREE.Vector3();
  for (let i = 0; i < rp.count; i++) { tmp.fromBufferAttribute(rp, i); const { x, y, z } = tmp; tmp.multiplyScalar(1 + .22 * sin(x * 2.3 + y * 1.7) + .16 * sin(z * 3.1 - x * 2.) + .07 * sin(y * 8 + z * 6) + .045 * sin(x * 15 + 2) * sin(z * 13) + .03 * sin(y * 24) * sin(x * 21)); tmp.y *= .72; rp.setXYZ(i, tmp.x, tmp.y, tmp.z); }
  rock.computeVertexNormals();
  const ROCKS = 230, rocks = new THREE.InstancedMesh(rock, new THREE.MeshStandardMaterial({ color: 0x8b8078, roughness: 1 }), ROCKS), o3 = new THREE.Object3D();
  rocks.frustumCulled = false; scene.add(rocks);

  // ---------- stars streaking past at speed ----------
  const LINES = 700, lp = new Float32Array(LINES * 6), end = new Float32Array(LINES * 2), DEEP = 260;
  for (let i = 0; i < LINES; i++) { const a = i * 2.39996, r = 5 + 75 * ((i * .7548) % 1), z = -((i * .5698) % 1) * DEEP; lp.set([cos(a) * r, sin(a) * r, z, cos(a) * r, sin(a) * r, z], i * 6); end[i * 2 + 1] = 1; }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lg.setAttribute('end', new THREE.BufferAttribute(end, 1));
  const streak = { run: u(0), reach: u(0) }, streaks = new THREE.LineSegments(lg, new THREE.ShaderMaterial({ uniforms: streak, ...ADD,
    vertexShader: `attribute float end; uniform float run, reach; varying float vA; void main() { vec3 p = position; p.z = mod(p.z + run, ${DEEP}.) - ${DEEP}.; vA = smoothstep(-${DEEP}., -150., p.z) * (1. - .85 * end); p.z -= end * reach; gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition, 1.); }`,
    fragmentShader: 'uniform float reach; varying float vA; void main() { gl_FragColor = vec4(vec3(.75, .87, 1.) * vA * min(reach * .05, 1.) * .6, 1.); }' }));
  streaks.frustumCulled = false; scene.add(streaks);

  const composer = new THREE.EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new THREE.RenderPass(scene, camera)); composer.addPass(new THREE.UnrealBloomPass(new THREE.Vector2(4, 4), .42, .6, .92)); composer.addPass(new THREE.OutputPass());

  const from = bodies.map(() => new THREE.Vector3()), fixed = new URLSearchParams(location.search).has('hq');
  let ratio = min(devicePixelRatio || 1, 1.75), tall = false;
  const layout = () => {
    const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); composer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setSize(w, h);
    camera.aspect = w / h; tall = camera.aspect < 1; camera.fov = tall ? 58 : 45; camera.updateProjectionMatrix();
    const squeeze = tall ? 1 : min(1, max(.8, camera.aspect / 1.65));
    bodies.forEach(({ g, b, sun }, i) => { sun.set(...b.sun); if (tall && i) sun.add(tmp.set(0, -.25, .7)); sun.normalize(); const [x, y, z] = tall ? b.tall : b.wide; from[i].set(-x * squeeze * R, -y * R, z * R).add(g.position); });
    for (let i = 0; i < ROCKS; i++) { // scattered around the line of flight, never on it
      const f = .16 + .66 * ((i * .618) % 1), a = i * 2.4, r = 7 + 60 * ((i * .7548) % 1) ** 1.6, s = .25 + 2.6 * ((i * .5698) % 1) ** 5;
      o3.position.lerpVectors(from[2], from[3], f).add(tmp.set(cos(a) * r, sin(a) * r * .55, 0)); o3.rotation.set(i, i * 1.7, i * .6); o3.scale.setScalar(min(s, r * .12)); o3.updateMatrix(); rocks.setMatrixAt(i, o3.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
  };
  layout(); let timer; addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(layout, 120); });

  // The other maps arrive while the first stop is on screen, nearest first
  wait.reduce((p, [name, slot]) => p.then(() => load(name)).then(t => { slot.value = t; renderer.initTexture(t); }).catch(e => console.warn('A map is missing:', name, e)), Promise.resolve());

  const mouse = { x: 0, y: 0 }, look = { x: 0, y: 0 }, spot = new THREE.Vector3(), aim = new THREE.Vector3(), sunNow = new THREE.Vector3(); let push = 0, run = 0, slow = 0, frames = 0, still = 1;
  addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1; });
  renderer.compile(scene, camera); progress(1);

  return (now, dt, p, speed) => {
    const t = calm ? 40 : now + 40, ease = k => (calm ? 1 : 1 - exp(-dt * k)); time.value = t % 3000;
    const i = min(stops - 2, floor(p)), f = p - i, mid = sin(f * PI), v = min(1, abs(speed) * 1.15);
    push += (v - push) * ease(4); still += ((v < .02 ? 1 : 0) - still) * ease(1.4);
    look.x += (mouse.x - look.x) * ease(2.5); look.y += (mouse.y - look.y) * ease(2.5);
    camera.position.lerpVectors(from[i], from[i + 1], f);
    camera.position.x += sin(t * .11) * .16 + look.x * .5; camera.position.y += cos(t * .13) * .12 - look.y * .35;
    camera.rotation.set(-look.y * .022 + sin(t * .09) * .004, -look.x * .03, (i % 2 ? -1 : 1) * mid * .16 * push + look.x * -.008, 'YXZ');
    camera.updateMatrixWorld();

    bodies.forEach((b, n) => {
      const on = p > n - (b.b.map && !b.b.star ? 1.02 : .8) && p < n + 1.02; b.g.visible = on; if (!on) return;
      if (b.turn) b.turn.rotation.y = b.lon + (calm ? 0 : (now % 3000) * (b.b.spin || .004));
      if (b.face) b.face.quaternion.copy(camera.quaternion);
      if (b.moon) { const a = 2.15 + t * .012; b.moon.position.set(cos(a) * R * -1.75 , R * .22, sin(a) * R * 1.05); if (tall) b.moon.position.set(R * .55, -R * .75, R * 1.1); }
      if (b.hole) b.hole.visible = p > stops - 2 + .3;
    });
    glare.visible = p < .9; glare.quaternion.copy(camera.quaternion); rocks.visible = p > 2 && p < 3; sky.position.copy(camera.position);
    run += speed * dt * GAP * .5; streak.run.value = run; streak.reach.value = push * 34; streaks.visible = push > .02;

    // The ship leads the way, and turns to show itself at each stop
    const a = i % 2 ? -1 : 1, side = a * (1 - f) - a * f;
    tall ? aim.set(1.0 * side, .05 - push * .3, -13) : aim.set(.55 * side, -2.75 + mid * 1.1, -11.5);
    if (!tall && i === 0) aim.add(tmp.set(3.5 * (1 - f), 3.7 * (1 - f), 0)); // over the sunrise at first
    aim.y += sin(t * .7) * .05; aim.x += -look.x * .25; aim.z -= push * 2.2; spot.lerp(aim, spot.lengthSq() ? ease(3) : 1);
    ship.position.copy(spot).applyMatrix4(camera.matrixWorld);
    ship.rotation.set(.16 + .10 * still + sin(t * .5) * .02 - look.y * .08, (.95 * side + .1) * still + (-side * .25) * (1 - still), side * .16 * still - look.x * .12 + sin(t * .43) * .03, 'YXZ');
    wings.forEach(w => { w.rotation.x = -.5 + sin(t * .05) * .1; });
    plume.material.uniforms.power.value = .12 + push * 1.3; plume.scale.set(1, 1, .35 + push * 2.2 + sin(t * 47) * .04 * push); nozzle.intensity = push * 6;
    sunNow.lerpVectors(bodies[i].sun, bodies[i + 1].sun, f).normalize(); if (p < 1) sunNow.lerp(tmp.set(.62, .5, .6), 1 - p).normalize(); key.target.position.copy(ship.position); key.position.copy(ship.position).addScaledVector(sunNow, 10); ship.updateMatrixWorld();
    composer.render(dt);

    if (!fixed && dt < .05 && ++frames > 40) { slow += dt; if (frames >= 100) { if (slow / 60 > .026 && ratio > .7) { ratio = max(.7, ratio * .8); layout(); } slow = 0; frames = 0; } }
    else if (!fixed && dt >= .05 && ++frames > 60) { if (ratio > .7) { ratio = max(.7, ratio * .7); layout(); } slow = 0; frames = 0; }
  };
}
