// The little race car: body shell from models/car.glb, everything else is built here.
import * as THREE from './vendor/three.bundle.min.js';

const PAINT = 0xb4531f, STRIPE = 0xf1ece0; // change the colours here
const { PI, sin, cos, abs, min, max } = Math;
const FRONT = 1.02, REAR = -1.02, WHEEL = 0.243, TRACK = 0.655, LOW = 0.038;

// Shared by paint and glass: outlines of windows, doors and lids, drawn on the rest position
const OUTLINES = `
  varying vec3 vR, vRN;
  float seg(vec2 p, vec2 a, vec2 b) { vec2 e = b - a; return dot(p - a, vec2(e.y, -e.x)) / length(e); }
  float rmax(float a, float b, float r) { vec2 u = max(vec2(a, b) + r, 0.); return min(max(a, b), -r) + length(u); }
  float quad(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d, float r) { return rmax(rmax(seg(p, a, b), seg(p, c, d), r), rmax(seg(p, b, c), seg(p, d, a), r), r); }
  float glassAt(vec3 p, vec3 n) {
    if (p.y < .82) return 1.;
    float ax = abs(p.x);
    if (abs(n.x) > .62) return min(quad(p.zy, vec2(-.325, .895), vec2(.425, .895), vec2(.225, 1.243), vec2(-.325, 1.243), .04), quad(p.zy, vec2(-1.06, .895), vec2(-.375, .895), vec2(-.375, 1.243), vec2(-.90, 1.243), .05));
    if (p.z > 0.) return quad(p.xy, vec2(-.565, .895), vec2(.565, .895), vec2(.49, 1.255), vec2(-.49, 1.255), .07);
    return quad(p.xy, vec2(-.49, .925), vec2(.49, .925), vec2(.425, 1.232), vec2(-.425, 1.232), .08);
  }`;
const rest = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR, vRN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = position; vRN = normal;'); };

const paint = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.6, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.03, side: THREE.DoubleSide });
paint.onBeforeCompile = s => {
  rest(s);
  Object.assign(s.uniforms, { uPaint: { value: new THREE.Color(PAINT) }, uStripe: { value: new THREE.Color(STRIPE) } });
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uPaint, uStripe; ${OUTLINES}
    float cutD, black, chrome, white, inside;
    float line(float d, float w) { float a = fwidth(d) + 1e-5, k = max(w, a * .7); return (1. - smoothstep(k - a * .5, k + a * .5, abs(d))) * min(1., w * 1.6 / a); }
    float fill(float d) { float a = fwidth(d) + 1e-5; return 1. - smoothstep(-a * .5, a * .5, d); }`)
    .replace('#include <map_fragment>', `
      vec3 rn = normalize(vRN); float ax = abs(vR.x), g = glassAt(vR, rn);
      if (g < 0.) discard;
      inside = gl_FrontFacing ? 0. : 1.;
      float sideFace = step(.62, abs(rn.x));
      cutD = 9.;
      // door, with its frame around the window
      if (sideFace > .5) {
        cutD = rmax(quad(vR.zy, vec2(-.352, .285), vec2(.50, .285), vec2(.50, .86), vec2(-.352, .86), .07), -9., .01);
        cutD = min(cutD, quad(vR.zy, vec2(-.352, .80), vec2(.475, .80), vec2(.235, 1.272), vec2(-.352, 1.272), .05));
      } else if (vR.y > .70 && vR.z > .55) cutD = quad(vec2(vR.x, vR.z), vec2(-.44, .72), vec2(.44, .72), vec2(.40, 1.60), vec2(-.40, 1.60), .06); // bonnet
      else if (vR.z < -1.2) cutD = quad(vR.xy, vec2(-.43, .47), vec2(.43, .47), vec2(.45, .845), vec2(-.45, .845), .06); // boot lid
      // vertical seams at the corners, as on the original pressed body
      float seam = vR.y < .85 && vR.y > .2 ? min(abs(vR.z - .60 + (.85 - vR.y) * .12), abs(vR.z + 1.31 + (vR.y - .85) * .1)) * step(.45, abs(rn.x)) + (1. - step(.45, abs(rn.x))) * 9. : 9.;
      float gap = line(cutD, .0022);
      float wheel = min(length(vR.yz - vec2(${WHEEL}, ${FRONT.toFixed(2)})), length(vR.yz - vec2(${WHEEL}, ${REAR.toFixed(2)})));
      float grille = vR.z > 1.3 ? quad(vR.xy, vec2(-.33, .455), vec2(.33, .455), vec2(.385, .665), vec2(-.385, .665), .07) : 9.;
      black = max(fill(g - .017), max(fill(wheel - .326) * step(.638, ax) + step(wheel, .297), max(fill(grille), step(vR.y, .215))));
      if (vR.z > 1.3) black = max(black, fill(quad(vR.xy, vec2(-.30, .245), vec2(.30, .245), vec2(.36, .375), vec2(-.36, .375), .04))); // intake
      black = clamp(max(black, step(ax, .6) * step(vR.y, .25)), 0., 1.);
      chrome = max(line(g - .009, .0032), line(grille, .008));
      float gutter = abs(vR.y - 1.272) < .06 ? vR.y - 1.272 : 9.;
      chrome = max(chrome, line(gutter, .0045) * step(.3, abs(rn.x) + abs(rn.z)));
      // twin stripes from nose to tail
      white = fill(abs(ax - .135) - .075) * step(.35, max(abs(rn.y), abs(rn.z)));
      vec3 base = mix(uPaint, uStripe, white);
      base = mix(base, vec3(.012), black); base = mix(base, vec3(.86), chrome);
      base *= 1. - .93 * gap * (1. - black);
      base *= 1. - .35 * line(seam, .004);
      base *= mix(.45, 1., smoothstep(.16, .42, vR.y));
      diffuseColor.rgb = mix(base, vec3(.035, .03, .028), inside);
      float plain = max(max(black, inside), gap);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, .55, plain), .07, chrome);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(metalness * (1. - white) * (1. - plain), 1., chrome);')
    .replace('#include <normal_fragment_maps>', `
      vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); // seams catch the light like real folded edges
      float hgt = -.0022 * exp(-cutD * cutD / .00002) + .0016 * exp(-seam * seam / .00004) + .004 * exp(-pow(g - .009, 2.) / .00006);
      vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1);
      if (fwidth(vR.y) + fwidth(vR.z) + fwidth(vR.x) < .004) normal = normalize(normal - .8 * sign(det) * (clamp(dFdx(hgt), -.002, .002) * r1 + clamp(dFdy(hgt), -.002, .002) * r2) / max(abs(det), 1e-7));`)
    .replace('#include <clearcoat_normal_fragment_maps>', '')
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1. - plain;');
};

const glass = new THREE.MeshStandardMaterial({ color: 0x0a0f10, roughness: 0.03, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1.6 });
glass.onBeforeCompile = s => {
  rest(s);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${OUTLINES}`)
    .replace('#include <map_fragment>', 'if (glassAt(vR, normalize(vRN)) > .003) discard;')
    .replace('#include <opaque_fragment>', `float fres = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
      diffuseColor.a = clamp(.42 + .5 * fres + dot(outgoingLight, vec3(.5)), 0., 1.); outgoingLight *= 1.3;
      #include <opaque_fragment>`);
};

const std = (color, roughness, metalness = 0, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
const mats = {
  chrome: std(0xe2e4e6, 0.06, 1, { envMapIntensity: 1.35 }), alloy: std(0xd4d6d8, 0.3, 0.6), rubber: std(0x0d0d0e, 0.82), dark: std(0x070708, 0.6, 0.2),
  seat: std(0x141416, 0.7), carbon: std(0x101114, 0.32, 0.35), stripe: std(STRIPE, 0.35), red2: std(0xc21818, 0.6), trim: std(0x15120f, 0.7), amber: std(0xff7a10, 0.2, 0, { emissive: 0xff6a00, emissiveIntensity: 0.12 }),
  red: std(0x9c0508, 0.15, 0, { emissive: 0xff1208, emissiveIntensity: 0.3 }), lamp: std(0xe6eaec, 0.16, 0.85, { emissive: 0xffe2b0, emissiveIntensity: 0.1 }),
};

// Collects shapes per material and joins them, so the whole car is only a few draw calls
function kit() {
  const parts = {};
  return {
    put(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
      const g = (geo.index ? geo.toNonIndexed() : geo.clone()), k = Array.isArray(s) ? s : [s, s, s];
      g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(...k)));
      (parts[mat] ||= []).push(g);
    },
    build(into) {
      for (const [mat, list] of Object.entries(parts)) {
        const g = new THREE.BufferGeometry();
        for (const name of ['position', 'normal']) {
          const all = new Float32Array(list.reduce((n, p) => n + p.attributes[name].array.length, 0));
          let at = 0;
          for (const p of list) { all.set(p.attributes[name].array, at); at += p.attributes[name].array.length; }
          g.setAttribute(name, new THREE.BufferAttribute(all, 3));
        }
        const m = new THREE.Mesh(g, mats[mat]);
        m.castShadow = m.receiveShadow = true;
        into.add(m);
      }
      return into;
    },
  };
}
const spin = (pts, n = 40) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n); // around y
const tube = (pts, r, n = 40, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed, 'centripetal'), n, r, 10, closed);
const block = (w, h, d, r = 0.02) => {
  const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r;
  s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: d - 2 * r, bevelSize: r, bevelThickness: r, bevelSegments: 4, curveSegments: 4 }).translate(0, 0, -d / 2 + r);
};

function wheel() {
  const k = kit(), R = WHEEL;
  // tyre: tread with grooves, shoulder, sidewall
  k.put('rubber', spin([[.138, -.062], [.150, -.070], [.185, -.077], [.218, -.074], [.236, -.064], [R, -.052], [R, -.030], [R - .006, -.028], [R - .006, -.022], [R, -.020], [R, -.004], [R - .006, -.002], [R - .006, .002], [R, .004], [R, .020], [R - .006, .022], [R - .006, .028], [R, .030], [R, .052], [.236, .064], [.218, .074], [.185, .077], [.150, .070], [.138, .062]], 56), 0, 0, 0, 0, 0, -PI / 2);
  // deep rim with eight spokes; +x is outside
  k.put('alloy', spin([[.128, -.05], [.128, .035], [.136, .058], [.146, .066], [.149, .060], [.141, .048], [.139, -.05]], 48), 0, 0, 0, 0, 0, -PI / 2);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * PI * 2, spoke = new THREE.Shape([[-.021, .035], [.021, .035], [.015, .085], [.024, .132], [-.024, .132], [-.015, .085]].map(p => new THREE.Vector2(...p)));
    k.put('alloy', new THREE.ExtrudeGeometry(spoke, { depth: .02, bevelSize: .004, bevelThickness: .005, bevelSegments: 2 }).rotateY(PI / 2), .012, 0, 0, a, 0, 0);
  }
  k.put('alloy', spin([[0, .052], [.026, .05], [.033, .042], [.036, .03], [.05, .026], [.05, 0]], 32), 0, 0, 0, 0, 0, -PI / 2);
  for (let i = 0; i < 4; i++) k.put('chrome', new THREE.CylinderGeometry(.006, .006, .014, 6), .034, sin(i * PI / 2 + .4) * .042, cos(i * PI / 2 + .4) * .042, 0, 0, PI / 2);
  k.put('dark', new THREE.CylinderGeometry(.126, .126, .02, 32), -.03, 0, 0, 0, 0, PI / 2);
  k.put('alloy', new THREE.CylinderGeometry(.105, .105, .008, 32), -.014, 0, 0, 0, 0, PI / 2);
  return k.build(new THREE.Group());
}

export async function car(plateText, number) {
  const shell = (await new THREE.GLTFLoader().loadAsync(new URL('models/car.glb', import.meta.url).href)).scene.getObjectByName('body').geometry;
  const root = new THREE.Group(), hull = new THREE.Group(), shape = new THREE.Group(); // hull rocks on the springs, its shape sits low over the wheels
  root.add(hull); hull.add(shape); shape.position.y = -LOW;
  const skin = new THREE.Mesh(shell, paint), panes = new THREE.Mesh(shell, glass);
  skin.castShadow = skin.receiveShadow = true;
  panes.renderOrder = 5;
  shape.add(skin, panes);

  // Outermost surface point of the shell, looking along z (faceZ) or x (faceX). Trim is placed with these.
  const P = shell.attributes.position.array, T = shell.index.array;
  const finder = (u, v, w) => { // triangles sorted into 4 cm cells, so each look-up tests only a few
    const cells = new Map(), key = (a, b) => Math.floor(a * 25) * 1000 + Math.floor(b * 25);
    for (let i = 0; i < T.length; i += 3) {
      const [a, b, c] = [T[i] * 3, T[i + 1] * 3, T[i + 2] * 3], q = o => [P[a + o], P[b + o], P[c + o]], U = q(u), V = q(v);
      for (let m = Math.floor(min(...U) * 25); m <= Math.floor(max(...U) * 25); m++) for (let n = Math.floor(min(...V) * 25); n <= Math.floor(max(...V) * 25); n++) {
        const id = m * 1000 + n; if (!cells.has(id)) cells.set(id, []); cells.get(id).push(a, b, c);
      }
    }
    return (x, y, s, other) => {
      const list = cells.get(key(x, y)) || []; let best = -9;
      for (let i = 0; i < list.length; i += 3) {
        const [a, b, c] = [list[i], list[i + 1], list[i + 2]], x0 = P[a + u] - x, y0 = P[a + v] - y, x1 = P[b + u] - x, y1 = P[b + v] - y, x2 = P[c + u] - x, y2 = P[c + v] - y;
        const k0 = x1 * y2 - x2 * y1, k1 = x2 * y0 - x0 * y2, k2 = x0 * y1 - x1 * y0, sum = k0 + k1 + k2;
        if (abs(sum) > 1e-12 && k0 * sum >= 0 && k1 * sum >= 0 && k2 * sum >= 0) best = max(best, s * (k0 * P[a + w] + k1 * P[b + w] + k2 * P[c + w]) / sum);
      }
      return best > -9 ? s * best : other;
    };
  };
  const alongZ = finder(0, 1, 2), alongX = finder(2, 1, 0), alongY = finder(0, 2, 1);
  const faceZ = (x, y, s) => alongZ(x, y, s, s * 1.49), faceX = (y, z, s) => alongX(z, y, s, s * .69);
  const k = kit();

  // Splitter, diffuser, side skirts
  const lip = new THREE.Shape(); lip.moveTo(-.70, 1.18);
  for (let i = -8; i <= 8; i++) { const x = i / 8 * .70; lip.lineTo(x, (abs(x) < .62 ? faceZ(x, .30, 1) : 1.36 - (abs(x) - .62) * 1.4) + .075); }
  lip.lineTo(.70, 1.18);
  k.put('carbon', new THREE.ExtrudeGeometry(lip, { depth: .012, bevelSize: .004, bevelThickness: .004, bevelSegments: 2 }), 0, .145, 0, PI / 2, 0, 0);
  k.put('carbon', block(1.16, .10, .05, .015), 0, .195, 1.40);
  for (const s of [-1, 1]) {
    k.put('carbon', block(.014, .10, .22, .005), s * .70, .185, 1.29, 0, s * -.25, 0);
    k.put('chrome', tube([[s * .34, .30, faceZ(.34, .30, 1)], [s * .34, .155, faceZ(.34, .30, 1) + .055]], .005, 4));
    k.put('carbon', block(.05, .075, 1.42, .015), s * .672, .185, 0);
    k.put('red2', tube([[s * .46, .30, faceZ(.46, .33, 1) - .01], [s * .46, .285, faceZ(.46, .33, 1) + .06], [s * .46, .24, faceZ(.46, .33, 1) + .05]], .011, 10));
  }
  k.put('carbon', block(1.10, .014, .34, .005), 0, .185, -1.42, .28, 0, 0);
  for (const x of [-.45, -.27, .27, .45]) k.put('carbon', block(.012, .10, .32, .004), x, .195, -1.43, .28, 0, 0);
  // Rear wing on two struts
  const foil = new THREE.Shape(); foil.moveTo(.13, 0); foil.quadraticCurveTo(.06, .032, -.10, .012); foil.lineTo(-.13, .030); foil.lineTo(-.13, .022); foil.quadraticCurveTo(.03, -.022, .13, 0);
  k.put('carbon', new THREE.ExtrudeGeometry(foil, { depth: 1.30, bevelEnabled: false, curveSegments: 16 }).translate(0, 0, -.65).rotateY(-PI / 2), 0, 1.235, -1.50, -.16, 0, 0);
  k.put('carbon', new THREE.ExtrudeGeometry(foil, { depth: 1.30, bevelEnabled: false, curveSegments: 12 }).translate(0, 0, -.65).rotateY(-PI / 2), 0, 1.300, -1.62, -.55, 0, 0, [1, .6, .42]);
  for (const s of [-1, 1]) {
    k.put('stripe', block(.012, .17, .34, .005), s * .655, 1.25, -1.53);
    k.put('carbon', tube([[s * .36, .84, -1.27], [s * .36, 1.02, -1.40], [s * .36, 1.23, -1.47]], .012, 12), 0, 0, 0, 0, 0, 0);
    k.put('carbon', tube([[s * .36, .72, -1.36], [s * .36, .98, -1.47], [s * .36, 1.23, -1.55]], .012, 12));
  }
  // Grille bars
  for (let i = 0; i < 9; i++) {
    const y = .474 + i * .0215, w = .328 + (y - .455) * .25 - (i === 0 || i === 8 ? .035 : 0), pts = [];
    for (let n = -5; n <= 5; n++) pts.push([n / 5 * w, y, faceZ(n / 5 * w, y, 1) + .006]);
    k.put('chrome', tube(pts, .0048, 24));
  }
  for (const x of [-.2, 0, .2]) k.put('chrome', tube([0, 1, 2, 3].map(i => [x, .46 + i * .066, faceZ(x, .46 + i * .066, 1) + .004]), .004, 12));
  // Lamps
  for (const s of [-1, 1]) {
    const x = s * .505, z = faceZ(x, .64, 1);
    k.put('chrome', spin([[.112, -.05], [.113, -.005], [.106, .012], [.097, .012], [.092, .002]], 48), x, .64, z - .012, PI / 2, 0, 0);
    k.put('lamp', spin([[.095, 0], [.08, .014], [.055, .024], [.028, .029], [0, .031]], 40), x, .64, z - .010, PI / 2, 0, 0);
    const zi = faceZ(x, .475, 1);
    k.put('chrome', new THREE.CylinderGeometry(.036, .036, .02, 28), x, .475, zi, PI / 2, 0, 0);
    k.put('amber', new THREE.SphereGeometry(.031, 20, 12), x, .475, zi + .008, 0, 0, 0, [1, 1, .6]);
    // tail lamps
    const xt = s * .545, zt = faceZ(xt, .585, -1);
    k.put('chrome', block(.088, .19, .03, .014), xt, .585, zt + .002, .1, s * -.32, 0);
    k.put('red', block(.068, .108, .03, .013), xt, .553, zt - .009, .1, s * -.32, 0);
    k.put('amber', block(.068, .052, .03, .012), xt, .640, zt - .002, .1, s * -.32, 0);
    // door handles, mirrors, hinges
    const xh = faceX(.765, -.26, s);
    k.put('chrome', block(.022, .02, .11, .008), xh + s * .028, .765, -.255);
    k.put('chrome', new THREE.CylinderGeometry(.013, .016, .03, 14), xh + s * .012, .765, -.295, 0, 0, PI / 2);
    for (const y of [.42, .70]) k.put('chrome', block(.02, .03, .05, .008), faceX(y, .515, s) + s * .008, y, .515);
    const xm = faceX(.86, .40, s);
    k.put('chrome', tube([[xm - s * .01, .85, .40], [xm + s * .04, .875, .41], [xm + s * .085, .905, .40]], .006, 12));
    k.put('chrome', new THREE.SphereGeometry(.056, 24, 16), xm + s * .10, .925, .405, 0, 0, 0, [1, .8, .42]);
    k.put('dark', new THREE.CircleGeometry(.047, 24), xm + s * .10, .925, .3805, 0, PI, 0, [1, .8, 1]);
    // wipers
    const w0 = [s * .10 - .18, .885], w1 = [s * .10 + .16, .905], zw = (x, y) => alongZ(x, y, 1, .6);
    k.put('dark', tube([[w0[0], .872, zw(w0[0], .872) + .012], [(w0[0] + w1[0]) / 2, .895, zw(0, .88) + .012], [w1[0], .915, zw(0, .89) + .012]], .005, 12));
  }
  // Bonnet badge, boot handle, fuel cap, exhausts, bonnet pins
  k.put('chrome', block(.10, .026, .016, .007), 0, .715, faceZ(0, .715, 1) + .002, -.5, 0, 0);
  k.put('chrome', block(.17, .022, .022, .009), 0, .795, faceZ(0, .795, -1) - .012, .35, 0, 0);
  k.put('chrome', new THREE.CylinderGeometry(.045, .05, .03, 28), faceX(.74, -1.2, 1) + .008, .74, -1.2, 0, 0, -PI / 2);
  for (const x of [-.062, .062]) k.put('chrome', spin([[.030, 0], [.040, .003], [.040, .20], [.030, .20], [.028, .02], [0, .02]], 28), x, .235, -1.40, -PI / 2, 0, 0);
  for (const s of [-1, 1]) { const y = 0.80; k.put('chrome', new THREE.CylinderGeometry(.016, .016, .02, 16), s * .36, alongY(s * .36, 1.36, 1, y), 1.36); } // bonnet pins
  // Cabin: seats, dashboard, wheel on the right as in India (nose is +z, so right is -x)
  for (const x of [-.29, .29]) { // bucket seats with harness slots
    k.put('seat', block(.44, .13, .44, .05), x, .50, -.12, -.12, 0, 0);
    k.put('seat', block(.40, .56, .10, .05), x, .78, -.36, -.22, 0, 0); k.put('seat', block(.24, .18, .08, .035), x, 1.07, -.43, -.2, 0, 0);
    for (const s of [-1, 1]) { k.put('seat', block(.05, .40, .18, .024), x + s * .20, .80, -.30, -.22, 0, 0); k.put('red2', block(.05, .52, .012, .005), x + s * .075, .80, -.298, -.22, 0, 0); }
  }
  // Roll cage
  const c0 = .505, hoop = z => tube([[-.56, .45, z], [-.555, .85, z], [-c0, 1.22, z], [-.40, 1.285, z], [.40, 1.285, z], [c0, 1.22, z], [.555, .85, z], [.56, .45, z]], .019, 60);
  k.put('stripe', hoop(-.50));
  for (const s of [-1, 1]) {
    k.put('stripe', tube([[s * .40, 1.285, -.50], [s * .47, .95, -1.02], [s * .48, .5, -1.10]], .019, 24));
    k.put('stripe', tube([[s * c0, 1.23, -.50], [s * .49, 1.25, .10], [s * .52, 1.12, .33], [s * .56, .86, .52]], .019, 30));
    k.put('stripe', tube([[s * .56, .50, .45], [s * .56, .88, -.50]], .017, 6));
  }
  k.put('stripe', tube([[-.50, 1.22, -.50], [.54, .55, -.50]], .017, 6));
  k.put('trim', block(1.10, .10, .16, .03), 0, .85, .47);
  k.put('trim', new THREE.TorusGeometry(.165, .012, 10, 40), -.29, .87, .22, -.95, 0, 0);
  k.put('alloy', block(.31, .022, .006, .002), -.29, .87, .22, -.95, 0, 0);
  k.put('trim', new THREE.CylinderGeometry(.016, .016, .28, 10), -.29, .80, .33, .62, 0, 0);
  k.put('trim', block(1.24, .03, 1.7, .01), 0, .42, -.35);
  k.build(shape);

  // Number plates
  const plate = (bg) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 116;
    const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 512, 116); g.strokeStyle = g.fillStyle = '#111'; g.lineWidth = 5; g.strokeRect(6, 6, 500, 104);
    g.font = '700 82px Figtree, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(plateText, 256, 63, 470);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.4 });
  };
  const plateGeo = new THREE.PlaneGeometry(.42, .095);
  const pb = new THREE.Mesh(plateGeo, plate('#f2f2ee'));
  pb.position.set(0, .60, faceZ(0, .57, -1) - .03); pb.rotation.set(-.18, PI, 0); pb.rotation.x = -.18;
  shape.add(pb);

  // Race numbers and the name strip: pictures laid onto the bodywork
  const sticker = (w, h, draw, place) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const geo = new THREE.PlaneGeometry(1, 1, 20, 20), at = geo.attributes.position;
    for (let i = 0; i < at.count; i++) at.setXYZ(i, ...place(at.getX(i), at.getY(i)));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: .35, transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.receiveShadow = true; m.renderOrder = 6; shape.add(m);
  };
  const disc = (g, w) => {
    g.fillStyle = '#111214'; g.beginPath(); g.arc(w / 2, w / 2, w * .485, 0, PI * 2); g.fill();
    g.fillStyle = '#f6f2e8'; g.beginPath(); g.arc(w / 2, w / 2, w * .455, 0, PI * 2); g.fill();
    g.fillStyle = '#111214'; g.font = `900 ${number.length > 1 ? w * .52 : w * .68}px Figtree, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(number, w / 2, w * .53, w * .8);
  };
  for (const s of [-1, 1]) sticker(512, 512, disc, (u, v) => { const y = .575 + v * .40, z = .075 - s * u * .40; return [faceX(y, z, s) + s * .004, y, z]; });
  sticker(512, 512, disc, (u, v) => { const x = u * .40, z = 1.12 - v * .40; return [x, alongY(x, z, 1, .8) + .004, z]; });
  sticker(1024, 110, (g, w, h) => {
    g.fillStyle = '#0c0d10'; g.fillRect(0, 0, w, h); g.fillStyle = '#f6f2e8'; g.font = '900 74px Figtree, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '6px'; g.fillText(plateText, w / 2, h * .54, w * .86);
  }, (u, v) => { const y = 1.196 + v * .10, x = u * 2 * (.485 + (1.24 - y) * .2); return [x, y, alongZ(x, y, 1, .3) + .005]; });

  // Wheels: front pair steers
  const wheels = [[1, FRONT], [-1, FRONT], [1, REAR], [-1, REAR]].map(([s, z]) => {
    const steer = new THREE.Group(), w = wheel(), roll = new THREE.Group();
    w.scale.x = 1.32; // wide race tyres
    w.rotation.y = s > 0 ? 0 : PI;
    roll.add(w); steer.add(roll); steer.position.set(s * TRACK, WHEEL, z); root.add(steer);
    return { steer, roll, front: z > 0 };
  });

  // Headlight glow, light on the floor
  const dot = document.createElement('canvas'); dot.width = dot.height = 128;
  { const g = dot.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, '#fff'); r.addColorStop(.12, 'rgba(255,255,255,.55)'); r.addColorStop(.4, 'rgba(255,255,255,.12)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }
  const map = new THREE.CanvasTexture(dot);
  const flares = [[.505, .64, 1.52, 0xffe0ae, .75], [-.505, .64, 1.52, 0xffe0ae, .75], [.545, .555, -1.52, 0xff2010, .42], [-.545, .555, -1.52, 0xff2010, .42]].map(([x, y, z, color, size]) => {
    const f = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    f.position.set(x, y - LOW, z); f.scale.setScalar(size); hull.add(f);
    return { f, front: z > 0, size };
  });
  const beam = new THREE.SpotLight(0xffe2b4, 0, 16, .5, .7, 1.4);
  beam.position.set(0, .66, 1.5); beam.target.position.set(0, -.1, 6); hull.add(beam, beam.target);

  // Flame from the exhaust on a hard launch, smoke from sliding tyres (smoke stays behind in the world)
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xff7a1c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  flame.position.set(0, .2, -1.72); hull.add(flame);
  const smoke = new THREE.Group(), puffs = Array.from({ length: 36 }, () => {
    const p = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xe9e9ec, transparent: true, depthWrite: false, opacity: 0 }));
    p.life = 0; p.visible = false; smoke.add(p); return p;
  });
  let next = 0, owed = 0, burst = 0;

  const v = new THREE.Vector3(), q = new THREE.Quaternion();
  let roll = 0, steer = 0, speed = 0, dive = 0, lean = 0, blink = 0, lastYaw = null, brake = 0;
  return {
    root, smoke,
    honk() { if (blink <= 0) blink = 1; },
    // moved: metres along the nose this frame, yaw: heading, night: 0..1, camera: to dim lamps seen from behind
    update(t, dt, moved, yaw, night, camera) {
      const turn = lastYaw === null ? 0 : (yaw - lastYaw) / dt; lastYaw = yaw;
      const now = moved / dt, push = (now - speed) / dt, soft = a => 1 - Math.exp(-dt * a);
      speed += (now - speed) * soft(9);
      roll += moved / WHEEL / root.scale.x;
      steer += (max(-.55, min(.55, turn * .32)) - steer) * soft(8);
      dive += (max(-1, min(1, push * .02)) - dive) * soft(5);
      lean += (max(-1, min(1, turn * .5)) - lean) * soft(5);
      brake += ((push < -3 || abs(now) < .15 ? 1 : 0) - brake) * soft(8);
      blink = max(0, blink - dt * 1.1);
      this.speed = speed;
      const go = min(1, abs(speed) / 4), hop = blink > 0 ? abs(sin(blink * PI * 3)) * .03 * blink : 0;
      hull.position.y = sin(t * 23) * .0012 * go + sin(t * 9.1) * .0025 * go + sin(t * 46) * .0005 * (1 - go) + hop;
      hull.rotation.set(-dive * .03, 0, lean * .045);
      wheels.forEach(w => { w.roll.rotation.x = roll; w.steer.rotation.y = w.front ? steer : 0; });
      const flash = blink > 0 && sin(blink * PI * 5) > 0 ? 1 : 0, on = max(.1 + night * .9, flash);
      root.getWorldQuaternion(q);
      const toCam = v.copy(camera.position).sub(root.position).setY(0).normalize().dot(new THREE.Vector3(0, 0, 1).applyQuaternion(q));
      mats.lamp.emissiveIntensity = .08 + on * on * 2.2;
      mats.red.emissiveIntensity = .15 + night * .7 + brake * 1.1;
      flares.forEach(({ f, front, size }) => {
        const see = max(0, front ? toCam : -toCam);
        f.material.opacity = see * see * (front ? on * on * .8 : (night * .4 + brake * .35));
        f.scale.setScalar(size * (.7 + .5 * see));
      });
      burst = max(0, burst - dt * 2.6); if (push > 14 && speed > .5 && burst <= 0) burst = 1;
      flame.material.opacity = burst * (.6 + .4 * sin(t * 90)); flame.scale.setScalar(.25 + .45 * burst);
      const slide = min(1, max(0, abs(turn) - .7) * .6 + burst * .8);
      for (owed += slide * dt * 34; owed >= 1; owed--) {
        const p = puffs[next = (next + 1) % puffs.length], s = next % 2 ? 1 : -1;
        p.position.set(s * TRACK, .10, REAR - .12); root.localToWorld(p.position);
        p.life = 1; p.drift = [sin(next * 7.3) * .35, .28 + (next % 5) * .05, cos(next * 4.1) * .35];
      }
      for (const p of puffs) {
        p.life = max(0, p.life - dt * .85); p.visible = p.life > 0;
        if (!p.visible) continue;
        p.position.x += p.drift[0] * dt; p.position.y += p.drift[1] * dt; p.position.z += p.drift[2] * dt;
        p.scale.setScalar(.45 + (1 - p.life) * 1.7);
        p.material.opacity = p.life * p.life * .42; p.material.color.setScalar(.92 - night * .55);
      }
      beam.intensity = on * on * 38 * (1 - .75 * max(0, toCam) ** 4);
    },
  };
}
