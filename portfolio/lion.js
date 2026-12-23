// The lion: skinned body, short dense coat drawn in layers, a mane of loose locks, eyes, whiskers,
// and a gait that plants each paw and goes from a walk to a gallop.
import * as THREE from './vendor/three.bundle.min.js';
import { meta, data } from './lion-mesh.js';

const mix = (a, b, k) => a + (b - a) * k, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), PI = Math.PI;
const step = (a, b, v) => { const x = clamp((v - a) / (b - a)); // a may be larger than b
  return x * x * (3 - 2 * x); };

const NOISE = `
  float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  vec3 h33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  float n31(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

// Where the mane grows (rest pose): behind the face, over neck and shoulders, down the chest
const MANE = `
  float maneAt(vec3 p){ vec3 h = (p - vec3(0., .705, .535)) / 1.2; float back = smoothstep(.020, -.012, h.z + .55 * max(0., h.y - .045) - .10 * smoothstep(-.02, -.07, h.y));
    float end = smoothstep(.02, .16, p.z + .22 * (.62 - p.y) * step(p.y, .62) ), low = smoothstep(.36, .43, p.y); return back * end * low * (1. - smoothstep(.095, .125, abs(p.x)) * smoothstep(.60, .52, p.y)); }`;
const maneAt = (x, y, z) => { const hy = (y - .705) / 1.2, hz = (z - .535) / 1.2; return step(.020, -.012, hz + .55 * Math.max(0, hy - .045) - .10 * step(-.02, -.07, hy)) * step(.02, .16, z + .22 * Math.max(0, .62 - y)) * step(.36, .43, y) * (1 - step(.095, .125, Math.abs(x)) * step(.60, .52, y)); };

function unpack() {
  const raw = Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer, n = meta.verts;
  let at = 0;
  const take = (T, count) => { const a = new T(raw.slice(at, at + count * T.BYTES_PER_ELEMENT)); at += a.byteLength; return a; };
  const p16 = take(Uint16Array, n * 3), index = take(Uint16Array, meta.tris * 3), nor = take(Int8Array, n * 3), flow = take(Int8Array, n * 3), coat = take(Uint8Array, n * 4), joints = take(Uint8Array, n * 4), weights = take(Uint8Array, n * 4);
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) pos[i] = meta.lo[i % 3] + p16[i] / 65535 * (meta.hi[i % 3] - meta.lo[i % 3]);
  const wide = (a, k, C) => { const o = new C(n * 4); for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) o[i * 4 + c] = a[i * k + c]; return o; }; // four-byte rows
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(wide(nor, 3, Int8Array), 4, true));
  g.setAttribute('aFlow', new THREE.BufferAttribute(wide(flow, 3, Int8Array), 4, true));
  g.setAttribute('aCoat', new THREE.BufferAttribute(coat, 4, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

export function lion(layers = 12) {
  const root = new THREE.Group(), geo = unpack(), b = {}, rest = {};
  const bones = meta.bones.map(([name, parent, x, y, z]) => {
    const o = new THREE.Bone(); o.name = name; b[name] = o; rest[name] = new THREE.Vector3(x, y, z);
    const up = parent < 0 ? null : meta.bones[parent]; o.position.set(x - (up ? up[2] : 0), y - (up ? up[3] : 0), z - (up ? up[4] : 0)); return o;
  });
  meta.bones.forEach(([, parent], i) => { if (parent >= 0) bones[parent].add(bones[i]); });
  const inverse = meta.bones.map(([, , x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -y, -z));
  root.add(b.body);
  const skeleton = new THREE.Skeleton(bones, inverse);

  // uRim: two soft lights from behind that follow the lion, so it never melts into the dark
  const U = { uRimA: { value: new THREE.Color(.45, .55, .75) }, uRimB: { value: new THREE.Color(1.1, .66, .36) }, uDirA: { value: new THREE.Vector3(-.7, .55, -.6).normalize() }, uDirB: { value: new THREE.Vector3(.8, .5, -.45).normalize() }, uDetail: { value: 1 } };
  const coat = (shell) => {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .62, metalness: 0 });
    if (shell) { m.transparent = false; m.alphaToCoverage = true; Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); }
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
          attribute vec4 aFlow, aCoat; ${shell ? 'attribute float aLayer;' : ''} varying vec3 vRest, vFlow, vRestFlow; varying vec4 vCoat; varying float vLayer, vMane;${MANE}`)
        .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
          vFlow = normalMatrix * (mat3(bindMatrixInverse) * mat3(skinMatrix) * mat3(bindMatrix) * aFlow.xyz); vRestFlow = aFlow.xyz; vRest = position; vCoat = aCoat; vLayer = ${shell ? 'aLayer' : '0.'}; vMane = maneAt(position);`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          ${shell ? 'float len = aCoat.x * 1.5 * .0105; transformed += (normal.xyz * (1. - .35 * aLayer) + aFlow.xyz * aLayer * 1.25) * len * aLayer;' : ''}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          uniform vec3 uRimA, uRimB, uDirA, uDirB; uniform float uDetail; varying vec3 vRest, vFlow, vRestFlow; varying vec4 vCoat; varying float vLayer, vMane; float streak, tip; ${NOISE}`)
        .replace('#include <color_fragment>', `
          float px = length(fwidth(vRest)); // how much of the coat one pixel covers
          vec3 fl = normalize(vRestFlow + 1e-4);
          streak = 0.; for (int i = 0; i < 4; i++) streak += n31((vRest + fl * (float(i) - 1.5) * .0042) * 260.); streak = (streak / 4. - .5) * 2.4 * smoothstep(.0065, .0015, px);
          float clump = 0.; for (int i = 0; i < 3; i++) clump += n31((vRest + fl * (float(i) - 1.) * .011) * 85.); clump = (clump / 3. - .5) * 2.;
          tip = 1.;
          ${shell ? `
          vec3 cell = vRest * 520.; vec3 id = floor(cell), jit = h33(id); float tall = .35 + .65 * jit.x, r = length(fract(cell) - .5 - (jit - .5) * .5);
          float strand = step(vLayer, tall) * smoothstep(.62 * (1. - vLayer * .8 / tall), .30 * (1. - vLayer * .8 / tall), r);
          float cover = mix(strand, (1. - vLayer) * .55, smoothstep(.0008, .0024, px)); // too far to see hairs: soften the outline instead
          if (vCoat.x < .02) discard;
          diffuseColor.a = cover; tip = .74 + vLayer * .42;` : ''}
          vec3 fur = mix(vec3(.32, .172, .070), vec3(.47, .282, .132), clamp(.5 + clump * .5 + (vRest.y - .5) * .5, 0., 1.)); // tawny
          fur = mix(fur, vec3(.74, .58, .40), smoothstep(.5, 1., vCoat.z)); fur = mix(vec3(.020, .012, .009), fur, smoothstep(0., .5, vCoat.z));
          fur = mix(fur, vec3(.105, .046, .034), vCoat.w);
          fur = mix(fur, vec3(.30, .06, .045), (1. - smoothstep(.12, .30, vCoat.y)) * step(.58, vRest.z)); // inside of the mouth
          fur *= mix(1., .42, vMane);
          diffuseColor.rgb = fur * tip * mix(.34, 1., vCoat.y) * (1. + streak * .45);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(.56 - streak * .10 - clump * .06, .3, .9), .34, vCoat.w);')
        .replace('#include <normal_fragment_maps>', `vec3 T0 = normalize(vFlow + 1e-4), S0 = normalize(cross(normal, T0)); normal = normalize(normal + (S0 * (streak * .34 + clump * .16)) * (1. - vCoat.w));`)
        .replace('#include <alphatest_fragment>', shell ? 'if (diffuseColor.a < .06) discard;' : '')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          { vec3 V = normalize(vViewPosition), T = normalize(T0 + normal * (.12 + streak * .18)); float occ = mix(.12, 1., vCoat.y * vCoat.y);
            vec3 dirs[2]; dirs[0] = normalize((viewMatrix * vec4(uDirA, 0.)).xyz); dirs[1] = normalize((viewMatrix * vec4(uDirB, 0.)).xyz); vec3 cols[2]; cols[0] = uRimA; cols[1] = uRimB;
            for (int i = 0; i < 2; i++) { vec3 L = dirs[i], Hv = normalize(L + V); float nl = saturate(dot(normal, L) * .8 + .2), th = dot(T, Hv), sn = sqrt(max(0., 1. - th * th));
              float edge = pow(1. - saturate(dot(normal, V)), 2.6);
              reflectedLight.directSpecular += cols[i] * occ * nl * (.055 * pow(sn, 42.) + .020 * pow(sn, 9.) + .16 * edge) * (1. + streak * .5); } }`);
    };
    m.customProgramCacheKey = () => 'coat' + shell; return m;
  };
  const body = new THREE.SkinnedMesh(geo, coat(false)); body.castShadow = body.receiveShadow = true;
  const sg = new THREE.InstancedBufferGeometry(); sg.index = geo.index; Object.entries(geo.attributes).forEach(([k, a]) => sg.setAttribute(k, a));
  sg.setAttribute('aLayer', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: layers }, (_, i) => (i + 1) / layers)), 1)); sg.instanceCount = layers;
  const shells = new THREE.SkinnedMesh(sg, coat(true)); shells.receiveShadow = true; shells.layers.set(1); // layer 1: skipped by the floor reflection
  for (const m of [body, shells]) { m.frustumCulled = false; root.add(m); m.bind(skeleton, new THREE.Matrix4()); }

  // Eyes
  const HS = meta.hs, inHead = (obj, p) => { obj.position.set(p[0] - rest.head.x, p[1] - rest.head.y, p[2] - rest.head.z); obj.scale.setScalar(HS); b.head.add(obj); return obj; };
  const paint = (w, h, draw) => { const el = document.createElement('canvas'); el.width = w; el.height = h; draw(el.getContext('2d'), w, h); const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const iris = glow => paint(512, 256, (g, w, h) => { // rows run from the middle of the pupil outwards
    const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#000'); s.addColorStop(.115, '#000'); s.addColorStop(.135, '#6a4a10'); s.addColorStop(.2, '#c08a24'); s.addColorStop(.30, '#9a5f12'); s.addColorStop(.345, '#3d2206'); s.addColorStop(.37, glow ? '#000' : '#0d0806'); s.addColorStop(1, glow ? '#000' : '#0d0806'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { const x = Math.random() * w; g.strokeStyle = Math.random() < .5 ? '#fff0a030' : '#2a160038'; g.lineWidth = 1 + Math.random(); g.beginPath(); g.moveTo(x, h * .135); g.lineTo(x + Math.random() * 8 - 4, h * (.2 + Math.random() * .13)); g.stroke(); }
  });
  const eyeMat = new THREE.MeshStandardMaterial({ map: iris(false), emissiveMap: iris(true), emissive: 0xffffff, emissiveIntensity: .10, roughness: .04 });
  const eyes = [1, -1].map(k => { const e = inHead(new THREE.Group(), [k * meta.eye[0], meta.eye[1], meta.eye[2] - .0045 * HS]); const m = new THREE.Mesh(new THREE.SphereGeometry(.0152, 32, 24).rotateX(PI / 2), eyeMat); e.add(m); e.userData.k = k; return e; });

  // Whiskers
  const hair = new THREE.MeshStandardMaterial({ color: 0xbfb8ae, roughness: .5 });
  let seed = 9; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const k of [1, -1]) for (let i = 0; i < 17; i++) {
    const brow = i > 13, row = i % 4, col = Math.floor(i / 4), len = brow ? .03 : .075 + rnd() * .06;
    const p = brow ? [k * (.034 + (i - 14) * .006), .040, .066] : [k * (.0290 + col * .0035), -.013 - row * .0062, .128 - col * .009];
    const d = brow ? [k * .55, .8, .15] : [k * .95, .10 - row * .13, .10 - col * .12], drop = brow ? -.01 : .022;
    const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...p), new THREE.Vector3(...p.map((v, n) => v + d[n] * len * .55)), new THREE.Vector3(p[0] + d[0] * len, p[1] + d[1] * len - drop, p[2] + d[2] * len - .02));
    const t = new THREE.TubeGeometry(c, 8, .00042, 4), q = t.attributes.position;
    for (let n = 0; n <= 8; n++) { const mid = c.getPointAt(n / 8); for (let r = 0; r < 5; r++) { const j = n * 5 + r, f = 1 - n / 8 * .85; q.setXYZ(j, mid.x + (q.getX(j) - mid.x) * f, mid.y + (q.getY(j) - mid.y) * f, mid.z + (q.getZ(j) - mid.z) * f); } }
    inHead(new THREE.Mesh(t, hair), meta.head);
  }
  // Canines sit inside the closed mouth and show when it roars
  const teeth = [], ivory = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: .35 });
  for (const k of [1, -1]) for (const [up, h] of [[1, .026], [-1, .021]]) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(.0052, h, 10).translate(0, h / 2, 0), ivory); if (up > 0) t.rotation.x = PI;
    const p = [k * (up > 0 ? .0175 : .0140), up > 0 ? -.030 : -.052, up > 0 ? .124 : .112].map((v, n) => v * HS + meta.head[n]); t.scale.setScalar(HS); teeth.push(t);
    const bone = up > 0 ? b.head : b.jaw, r0 = up > 0 ? rest.head : rest.jaw; t.position.set(p[0] - r0.x, p[1] - r0.y, p[2] - r0.z); bone.add(t);
  }

  // ---- Mane and tail tuft: flat locks that follow the skin at their root and swing towards the tip
  const strands = paint(128, 256, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 210; i++) { const x = w * (.5 + (rnd() - .5) * .92), len = h * (.55 + rnd() * .45), drift = (w / 2 - x) * .55 + (rnd() - .5) * 18, v = 95 + rnd() * 160 | 0; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = .8 + rnd() * 1.7;
      g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + (rnd() - .5) * 10, h - len * .5, x + drift, h - len); g.stroke(); } });
  strands.anisotropy = 4; strands.colorSpace = THREE.NoColorSpace;
  const P = geo.attributes.position, N = geo.attributes.normal, F = geo.attributes.aFlow, J = geo.attributes.skinIndex, W = geo.attributes.skinWeight, SEG = 6;
  const out = { p: [], n: [], uv: [], c: [], j: [], w: [], i: [] }, col = new THREE.Color(), v3 = () => new THREE.Vector3();
  const lock = (i, len, width, dir, sag, tone) => {
    const root0 = v3().fromBufferAttribute(P, i), n = v3().fromBufferAttribute(N, i), d = dir.clone().normalize(), side = v3().crossVectors(d, n).normalize().applyAxisAngle(d, (rnd() - .5) * 1.3), base = out.p.length / 3, curl = (rnd() - .5) * .5;
    const at = v3().copy(root0).addScaledVector(n, -.006), go = d.clone();
    for (let s = 0; s <= SEG; s++) { const q = s / SEG, wd = width * (.55 + 1.1 * q * (1 - q) + .25 * q) * (1 - .55 * q * q);
      for (const e of [-1, 1]) { out.p.push(at.x + side.x * e * wd, at.y + side.y * e * wd, at.z + side.z * e * wd);
        const nn = v3().copy(n).multiplyScalar(.75).addScaledVector(side, e * .45).add(v3().set(root0.x * 3, (root0.y - .62) * 2, 0)).normalize(); out.n.push(nn.x, nn.y, nn.z); out.uv.push(e * .5 + .5, q);
        const k = mix(.34, 1, step(0, .55, q)) * mix(.85, 1.15, rnd()); out.c.push(tone.r * k, tone.g * k, tone.b * k); for (let a = 0; a < 4; a++) { out.j.push(J.getComponent(i, a)); out.w.push(W.getComponent(i, a)); } }
      go.y -= sag * q * .9; go.addScaledVector(side, curl * .16).normalize(); at.addScaledVector(go, len / SEG); }
    for (let s = 0; s < SEG; s++) { const o = base + s * 2; out.i.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  };
  const gold = new THREE.Color(.47, .225, .070), umber = new THREE.Color(.115, .048, .018), spots = [];
  for (let i = 0; i < P.count; i++) { const m = maneAt(P.getX(i), P.getY(i), P.getZ(i)); if (m > .12) spots.push([i, m]); }
  const used = new Set(), cell = .0125; let made = 0;
  for (let n = 0; n < spots.length * 3 && made < 3000; n++) { // spread evenly: one lock per small cell and layer
    const [i, m] = spots[Math.floor(rnd() * spots.length)], x = P.getX(i), y = P.getY(i), z = P.getZ(i), key = [x, y, z].map(q => Math.round(q / cell)).join() + (n & 1); if (used.has(key)) continue; used.add(key); made++;
    if (y < .53 && z < .24 && Math.abs(x) > .05 || Math.hypot(Math.abs(x) - .067, y - .797, z - .515) < .038) continue; // elbows and ears stay free
    const rim = step(.36, .44, z) * step(.52, .60, y), chest = step(.60, .46, y), nrm = v3().fromBufferAttribute(N, i), dir = v3().fromBufferAttribute(F, i);
    const radial = v3().set(x, y - .70, 0).normalize();
    dir.multiplyScalar(.95).addScaledVector(nrm, .52 + .30 * rim).addScaledVector(radial, .75 * rim); const crest = step(.68, .74, y) * step(.10, .20, z) * step(.46, .38, z); dir.y += .55 * crest - .30 - .55 * chest; dir.x += (rnd() - .5) * .35; dir.y += (rnd() - .5) * .25; dir.z += (rnd() - .5) * .25 + .25 * chest;
    col.copy(gold).lerp(umber, clamp(step(.44, .24, z) * .75 + chest * .55 + step(.70, .84, y) * .15 * (1 - rim) + (rnd() - .5) * .45));
    lock(i, mix(.055, .165, m) * mix(1, .72, rim) * (1 + .25 * chest) * (1 + .30 * crest) * (1 - .22 * rim * step(.76, .82, y)) * (.75 + rnd() * .5), .0125 + rnd() * .009, dir, .30, col);
  }
  const tipAt = rest.tail7, tuft = []; for (let i = 0; i < P.count; i++) if (P.getZ(i) < tipAt.z - .035) tuft.push(i);
  for (let n = 0; n < 100; n++) { const i = tuft[Math.floor(rnd() * tuft.length)], d = v3().set((rnd() - .5) * .8, .35 + (rnd() - .5) * .8, -1).addScaledVector(v3().fromBufferAttribute(N, i), .45); col.copy(umber).multiplyScalar(.45 + rnd() * .5); lock(i, .05 + rnd() * .05, .007 + rnd() * .004, d, .10, col); }
  const mg = new THREE.BufferGeometry(), put = (k, a, n, T = Float32Array) => mg.setAttribute(k, new THREE.BufferAttribute(new T(a), n));
  put('position', out.p, 3); put('normal', out.n, 3); put('uv', out.uv, 2); put('color', out.c, 3); put('skinIndex', out.j, 4, Uint16Array); put('skinWeight', out.w, 4); mg.setIndex(out.i);
  const wind = { uTime: { value: 0 }, uFlow: { value: new THREE.Vector3() } };
  const maneMat = new THREE.MeshStandardMaterial({ alphaMap: strands, vertexColors: true, roughness: .72, side: THREE.DoubleSide, alphaTest: .30, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  maneMat.onBeforeCompile = s => {
    Object.assign(s.uniforms, wind, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uFlow; varying float vAlong;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vAlong = uv.y; float sw = uv.y * uv.y; vec3 ph = position * vec3(9., 7., 11.);
        transformed += sw * (vec3(sin(uTime * 1.7 + ph.z + ph.y), sin(uTime * 2.1 + ph.x + ph.z) * .5, sin(uTime * 1.3 + ph.y)) * (.007 + .012 * length(uFlow)) + uFlow * .06);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRimA, uRimB, uDirA, uDirB; varying float vAlong;')
      .replace('#include <alphamap_fragment>', 'float hairs = texture2D(alphaMap, vAlphaMapUv).g; diffuseColor.a *= min(1., hairs * 2.4); diffuseColor.rgb *= .25 + 1.15 * hairs * hairs;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 V = normalize(vViewPosition); for (int i = 0; i < 2; i++) { vec3 L = normalize((viewMatrix * vec4(i == 0 ? uDirA : uDirB, 0.)).xyz); float edge = pow(1. - abs(dot(normal, V)), 2.), nl = saturate(dot(normal, L) * .7 + .3);
          reflectedLight.directDiffuse += (i == 0 ? uRimA : uRimB) * diffuseColor.rgb * nl * (.10 + .45 * edge) * vAlong; } }`);
  };
  const mane = new THREE.SkinnedMesh(mg, maneMat); mane.castShadow = mane.receiveShadow = true; mane.frustumCulled = false; root.add(mane); mane.bind(skeleton, new THREE.Matrix4());

  // ---- Gait: legs are solved in the side plane so the paws stay planted
  const ang = (a, c) => Math.atan2(c.z - a.z, c.y - a.y), V = () => new THREE.Vector3();
  const legs = [['hindL', 0, 0], ['foreL', .25, .50], ['hindR', .5, .12], ['foreR', .75, .62]].map(([n, walk, run]) => {
    const j = [0, 1, 2, 3].map(i => rest[n + i]); return { n, walk, run, hind: n[0] === 'h', j, l1: j[1].distanceTo(j[2]), l0: j[0].distanceTo(j[1]), a: [ang(j[0], j[1]), ang(j[1], j[2]), ang(j[2], j[3])] };
  });
  const planar = (a, c) => Math.hypot(a.y - c.y, a.z - c.z);
  const solve = (y, z, ty, tz, l1, l2, bend) => { // two bones from (y, z) towards (ty, tz): returns both angles and the end point
    let D = Math.hypot(ty - y, tz - z); D = clamp(D, Math.abs(l1 - l2) + .01, (l1 + l2) * .995); const base = Math.atan2(tz - z, ty - y), c = Math.acos(clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1)), a1 = base + bend * c;
    const my = y + Math.cos(a1) * l1, mz = z + Math.sin(a1) * l1; return [a1, Math.atan2(z + Math.sin(base) * D - mz, y + Math.cos(base) * D - my)];
  };
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  let phase = 0, go = 0, run = 0, look = 0, nod = 0, crouch = 0, blink = 3, tail = 0, open = 0;
  return {
    root, body, shells, mane, uniforms: U, eyeMat,
    detail(n) { sg.instanceCount = n; shells.visible = n > 0; },
    // speed in body units per second; gaze/dip: where the head turns; low: 0..1 stalking crouch; turn: turning rate
    update(t, dt, speed, gaze = 0, dip = 0, low = 0, turn = 0, roar = 0, snap = false) {
      const ease = k => (snap ? 1 : 1 - Math.exp(-dt * k));
      go += (clamp(speed / .35) - go) * ease(7); run += (step(1.7, 3.6, speed) - run) * ease(4); look += (clamp(gaze, -1.25, 1.25) - look) * ease(3.6); nod += (dip - nod) * ease(3); crouch += (low - crouch) * ease(2.5); tail += (clamp(turn, -1.5, 1.5) - tail) * ease(2.5);
      const duty = mix(.64, .34, run), reach = mix(mix(.135, .19, clamp(speed / 1.6)), .29, run), rate = Math.min(speed * duty / (reach * 2), mix(1.5, 2.9, run)); phase = (phase + rate * dt) % 1;
      const w = phase * PI * 2, breath = Math.sin(t * 1.5), still = 1 - go;
      const bounce = mix(Math.cos(w * 2 + .6) * .007, Math.sin(w + 1.2) * .045, run) * go, flex = Math.sin(w + .4) * run * go;
      const by = bounce - .012 * go - .075 * crouch + breath * .0015, pitch = flex * .05 + crouch * .03;
      b.body.position.set(Math.sin(w) * .010 * go * (1 - run) + Math.sin(t * .5) * .006 * still, rest.body.y + by, rest.body.z);
      b.body.rotation.set(pitch, Math.sin(w) * .025 * go, Math.sin(w) * .028 * go * (1 - run));
      const hipsX = -flex * .17 - pitch * .5, chestX = flex * .15 + crouch * .04;
      b.hips.rotation.set(hipsX, -Math.sin(w) * .055 * go * (1 - run) + tail * .10, 0); b.chest.rotation.set(chestX, Math.sin(w) * .045 * go * (1 - run) - tail * .10, 0); b.chest.scale.setScalar(1 + breath * .006);
      legs.forEach(L => {
        const { n, hind, j, a } = L, p = (((phase + mix(L.walk, L.run, run)) % 1) + 1) % 1, on = p < duty, q = on ? p / duty : (p - duty) / (1 - duty), k = go;
        const sw = on ? 0 : Math.sin(q * PI), e = q * q * (3 - 2 * q), fz = (on ? mix(reach, -reach, q) : mix(-reach, reach, e)) * k + (hind ? -.045 : .05) * run, lift = Math.pow(sw, .8) * mix(.055, .15, run) * k;
        const up = (hind ? hipsX + pitch : chestX + pitch), pivot = hind ? rest.hips : rest.chest, py = j[0].y - pivot.y, pz = j[0].z - pivot.z; // joint carried along by hips or chest
        const jy = pivot.y + by + py * Math.cos(up) - pz * Math.sin(up), jz = pivot.z + py * Math.sin(up) + pz * Math.cos(up);
        const toe = sw * k * (hind ? .75 : 1.05) + (on ? step(.72, 1, q) * k * (hind ? .55 : .35) : (1 - q) * (1 - q) * k * (hind ? .4 : .25)); // heel peels off, paw folds while it swings
        let a0, a1, a2;
        if (hind) {
          a2 = a[2] + toe * .55 + fz * .55; const l3 = planar(j[2], j[3]), hy = j[3].y + lift - Math.cos(a2) * l3 + step(.72, 1, on ? q : 0) * .02 * k, hz = j[3].z + fz - Math.sin(a2) * l3;
          [a0, a1] = solve(jy, jz, hy, hz, planar(j[0], j[1]), planar(j[1], j[2]), -1);
        } else {
          const slide = fz * .42 - sw * .02 * k; a0 = a[0] + slide * .9; const l0 = planar(j[0], j[1]), sy = jy + Math.cos(a0) * l0 + (on ? .014 * k * (1 - run) : 0), sz = jz + Math.sin(a0) * l0;
          [a1, a2] = solve(sy, sz, j[3].y + lift + toe * .035, j[3].z + fz - toe * .03, planar(j[1], j[2]), planar(j[2], j[3]), 1);
          b[n + 0].position.y = rest[n + 0].y - rest.chest.y + (on ? .016 : -.004) * k * (1 - run) + crouch * .035; // shoulder blades rise and sink
        }
        const d0 = wrap(a0 - a[0]), d1 = wrap(a1 - a[1]), d2 = wrap(a2 - a[2]);
        b[n + 0].rotation.x = d0 - up; b[n + 1].rotation.x = wrap(d1 - d0); b[n + 2].rotation.x = wrap(d2 - d1); b[n + 3].rotation.x = wrap(-d2 + toe * (hind ? .5 : .95));
      });
      // Neck and head: level gaze, low while prowling
      const lowHead = .30 * go * (1 - run) + .20 * run + .34 * crouch;
      b.neck.rotation.set(lowHead - nod * .35 - .10 * still + Math.sin(w * 2) * .02 * go - chestX - pitch, look * .42, 0); b.head.rotation.set(-lowHead * .82 + nod * .5 + Math.sin(t * .7) * .012 * still + .05 * still, look * .58, look * -.10 + Math.sin(t * .37) * .03 * still);
      for (let i = 0; i < 8; i++) { const r = i / 7;
        b['tail' + i].rotation.set((i < 3 ? .10 : -.05) * go + run * (i < 2 ? .06 : i < 5 ? .02 : -.03) + Math.sin(t * .9 - i * .5) * .035 + (i > 5 ? -.12 * Math.sin(t * .6) : 0) , (Math.sin(t * 1.15 - i * .62) * .13 * mix(1, .5, run) * (.3 + r) + Math.sin(w - i * .5) * .07 * go * (1 - run)) - tail * .10, 0); }
      // Roar: the head lifts and pushes forward, the jaw drops, the mane shakes
      open += (roar - open) * ease(9); const shake = Math.sin(t * 34) * open;
      b.jaw.rotation.x = open * .67 - .05; for (const q of teeth) q.visible = open > .12; b.neck.rotation.x += -open * .10; b.head.rotation.x += -open * .20; b.head.rotation.z += shake * .016; b.chest.scale.multiplyScalar(1 + open * .025);
      wind.uTime.value = t; wind.uFlow.value.set(shake * .10 - tail * .1, .10 * run + .10 * open, -.75 * run - .18 * go);
      blink -= dt; if (blink < -.16) blink = 2.5 + Math.random() * 4; const shut = Math.max(open * .35, blink < 0 ? Math.sin(-blink / .16 * PI) : 0);
      eyes.forEach(e => { e.rotation.set(-.02 + shut * 1.3, e.userData.k * .10 + clamp(gaze - look, -.3, .3) * .5, 0); });
    },
  };
}
