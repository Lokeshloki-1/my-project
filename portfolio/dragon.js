// The dragon: a sculpted, skinned body with scales, wings that are posed joint by joint every frame,
// flight and walk, and fire.
import * as THREE from './vendor/three.bundle.min.js';

const { PI, sin, cos, max, min, abs, exp } = Math;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;

// Overlapping scales as a tiling normal map; alpha holds the height
function scaleMap() {
  const N = 256, C = 8, h = new Float32Array(N * N), out = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N * C, v = y / N * C; let best = 0;
    for (let r = -1; r <= 2; r++) { // rows overlap like roof tiles
      const row = Math.floor(v) + r, off = ((row % 2) + 2) % 2 * 0.5, cx = Math.round(u - off) + off, dx = u - cx, dy = v - row;
      const id = sin((((cx % C) + C) % C) * 12.9 + (((row % C) + C) % C) * 78.2) * 43758.5, d = Math.hypot(dx / 0.56, dy < 0 ? dy / 0.42 : dy / 1.15);
      if (d < 1) best = max(best, (1 - d ** 2.4) * (0.55 + 0.45 * (1 - dy)) + 0.10 * (id - Math.floor(id)) + 0.16 * max(0, 1 - abs(dx) * 9) * (1 - d));
    }
    h[y * N + x] = best;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const at = (a, b) => h[((b + N) % N) * N + (a + N) % N], n = V((at(x - 1, y) - at(x + 1, y)) * 3, (at(x, y - 1) - at(x, y + 1)) * 3, 1).normalize(), o = (y * N + x) * 4;
    out[o] = n.x * 127 + 128; out[o + 1] = n.y * 127 + 128; out[o + 2] = n.z * 127 + 128; out[o + 3] = min(1, h[y * N + x]) * 255;
  }
  const t = new THREE.DataTexture(out, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

const smoothGlide = t => clamp((sin(t * 0.9) - 0.45) * 4, 0, 1) * 0.9; // now and then it sails

const RIM = `{ float edge = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
  vec3 sky = normalize((viewMatrix * vec4(0., 1., -.35, 0.)).xyz); reflectedLight.indirectDiffuse += diffuseColor.rgb * .16; reflectedLight.directDiffuse += edge * saturate(dot(normal, sky) * .7 + .3) * (vec3(.035, .04, .06) + diffuseColor.rgb * 1.6); }`;

function skin(mat, heat) {
  mat.roughness = 0.46;
  const map = scaleMap();
  mat.onBeforeCompile = s => {
    s.uniforms.uScales = { value: map }; s.uniforms.uHeat = heat;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest, vRestN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vRestN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uScales; uniform float uHeat; varying vec3 vRest, vRestN;
      vec3 bumpFrom(vec2 uv, vec3 N, float amount, inout float deep) {
        vec4 tx = texture2D(uScales, uv); vec3 n = tx.xyz * 2. - 1.; deep += amount * (1. - tx.a);
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
        vec3 a = cross(q1, N), b = cross(N, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
        float d = max(dot(T, T), dot(B, B)), k = d == 0. ? 0. : inversesqrt(d); return (T * n.x + B * n.y) * k * amount; }`)
      .replace('#include <normal_fragment_maps>', `
        vec3 side = pow(abs(normalize(vRestN)), vec3(5.)); side /= side.x + side.y + side.z;
        float plate = smoothstep(.36, .50, vColor.g / max(vColor.r, .001)) * step(.35, vRest.y + step(vRest.z, -.6));
        float headward = smoothstep(.98, 1.08, vRest.y) * step(.5, vRest.z), f = mix(7.2, 10.5, step(.5, headward)), deep = 0.;
        // scales differ in size from place to place: two layers, mixed by region
        float patchy = smoothstep(-.35, .35, sin(vRest.z * 9. + sin(vRest.y * 11.) * 1.3) * cos(vRest.y * 8. - vRest.x * 10.)) * (1. - .55 * headward);
        vec3 fine = bumpFrom(vRest.zy * f * 1.9 + .17, normal, side.x, deep) + bumpFrom(vRest.xz * f * 1.9 + .47, normal, side.y, deep) + bumpFrom(vRest.xy * f * 1.9 + .77, normal, side.z, deep); float deepFine = deep; deep = 0.;
        vec3 bend = bumpFrom(vRest.zy * f, normal, side.x, deep) + bumpFrom(vRest.xz * f + .3, normal, side.y, deep) + bumpFrom(vRest.xy * f + .6, normal, side.z, deep);
        bend = mix(bend, fine, .25 + .6 * patchy); deep = mix(deep, deepFine, .25 + .6 * patchy);
        normal = normalize(normal + bend * .62 * (1. - .85 * plate)); deep = mix(deep, .12, plate);
        float blot = sin(vRest.x * 23. + sin(vRest.z * 17.) * 2.) * sin(vRest.y * 19. + sin(vRest.x * 13.) * 2.) * sin(vRest.z * 14. + sin(vRest.y * 11.) * 2.);
        diffuseColor.rgb *= (1.12 + .26 * blot) * mix(1.3, .22, smoothstep(.12, .85, deep)); roughnessFactor = mix(.50, .95, deep) + .10 * blot;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float throat = smoothstep(.10, .30, vRest.z) * smoothstep(.40, .60, vRest.y) * (1. - smoothstep(.95, 1.12, vRest.y) * .6) * smoothstep(.35, -.5, normalize(vRestN).y - normalize(vRestN).z * .6);
        totalEmissiveRadiance += vec3(2.6, .62, .08) * uHeat * throat * (.25 + .9 * deep);`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + RIM);
  };
}

// One wing: arm, forearm and four fingers, with skin stretched between them. All in the space of the chest bone.
const ARM = 0.36, FORE = 0.46, FINGER = [0.86, 0.80, 0.68, 0.54], ACROSS = 12, DOWN = 10;
function wing(k, chest, origin, boneMat, webMat) {
  const root = V(k * 0.066, 0.700, 0.085).sub(origin), hip = V(k * 0.066, 0.655, -0.30).sub(origin);
  const PANELS = 5, count = PANELS * (ACROSS + 1) * (DOWN + 1), geo = new THREE.BufferGeometry(), pos = new Float32Array(count * 3), uv = [], idx = [];
  for (let p = 0; p < PANELS; p++) for (let i = 0; i <= ACROSS; i++) for (let j = 0; j <= DOWN; j++) {
    uv.push(i / ACROSS, j / DOWN);
    if (i < ACROSS && j < DOWN) { const o = p * (ACROSS + 1) * (DOWN + 1) + i * (DOWN + 1) + j, q = o + DOWN + 1; k > 0 ? idx.push(o, o + 1, q, q, o + 1, q + 1) : idx.push(o, q, o + 1, q, q + 1, o + 1); }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  geo.boundingSphere = new THREE.Sphere(V(), 3);
  const web = new THREE.Mesh(geo, webMat); web.castShadow = web.receiveShadow = true; web.frustumCulled = false; chest.add(web);
  const stick = (a, b, claw) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(b, a, 1, 9, 5).translate(0, 0.5, 0), claw || boneMat); // slightly waisted
    const q = m.geometry.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i), s = 1 - 0.22 * sin(y * PI); q.setX(i, q.getX(i) * s); q.setZ(i, q.getZ(i) * s); } m.geometry.computeVertexNormals();
    m.castShadow = true; m.frustumCulled = false; chest.add(m); return m; };
  const ball = r => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), boneMat); m.castShadow = true; m.frustumCulled = false; chest.add(m); return m; };
  const arm = stick(0.052, 0.024), fore = stick(0.031, 0.016), rays = FINGER.map((_, n) => [stick(0.0165 - n * 0.001, 0.0115), stick(0.0115, 0.0035)]);
  const knobs = [ball(0.0245), ball(0.0185), ...FINGER.map(() => ball(0.0112))], thumb = new THREE.Mesh(new THREE.ConeGeometry(0.0125, 0.085, 9).translate(0, 0.0425, 0), new THREE.MeshStandardMaterial({ color: 0x2a1c16, roughness: 0.35 })); thumb.castShadow = true; chest.add(thumb);
  const up = V(0, 1, 0), d = V(), place = (m, a, b) => { m.position.copy(a); d.subVectors(b, a); m.scale.y = max(1e-4, d.length()); m.quaternion.setFromUnitVectors(up, d.normalize()); };
  // a: angle in the wing's plane, 0 = straight out, positive = forward. e: raised above the horizon
  const dir = (a, e) => V(k * cos(a) * cos(e), cos(a) * sin(e), sin(a));
  const elbow = V(), wrist = V(), mid = FINGER.map(() => V()), end = FINGER.map(() => V()), P = V(), Q = V(), R = V(), nrm = V();
  const along = (n, v, to) => v < 0.5 ? to.lerpVectors(wrist, mid[n], v * 2) : to.lerpVectors(mid[n], end[n], v * 2 - 1);
  return (open, lift, bend, billow, droop) => {
    const m = (a, b) => mix(a, b, open), base = m(1.02, lift);
    elbow.copy(root).addScaledVector(dir(m(-1.12, -0.32), base), ARM);
    wrist.copy(elbow).addScaledVector(dir(m(1.02, 0.42), base + m(0.10, bend * 0.35)), FORE);
    FINGER.forEach((len, n) => {
      const a = m(-1.36 - n * 0.045, [0.20, -0.36, -0.86, -1.34][n]), e = base + m(0.35 - n * 0.10, bend * 0.75), curl = m(-0.10, -0.16 - n * 0.03);
      mid[n].copy(wrist).addScaledVector(dir(a, e), len * 0.48);
      end[n].copy(mid[n]).addScaledVector(dir(a + curl, e + m(-0.1, bend * 0.45)), len * 0.52);
      if (open < 0.99) { mid[n].y -= (1 - open) * droop * 0.5; end[n].y -= (1 - open) * droop; }
    });
    place(arm, root, elbow); place(fore, elbow, wrist); knobs[0].position.copy(elbow); knobs[1].position.copy(wrist);
    rays.forEach(([a, b], n) => { place(a, wrist, mid[n]); place(b, mid[n], end[n]); knobs[n + 2].position.copy(mid[n]); });
    thumb.position.copy(wrist); thumb.quaternion.setFromUnitVectors(up, d.copy(dir(1.0, base + 0.5)));
    let o = 0; const put = q => { pos[o++] = q.x; pos[o++] = q.y; pos[o++] = q.z; };
    nrm.set(-k * sin(base), cos(base), 0);
    for (let n = 0; n < 3; n++) for (let i = 0; i <= ACROSS; i++) for (let j = 0; j <= DOWN; j++) { // between the fingers, scalloped at the edge
      const u = i / ACROSS, v = j / DOWN, belly = sin(PI * u), vv = v * (1 - 0.20 * belly - (i % ACROSS ? 0.035 * sin(i * 7.3 + n * 4.1) : 0));
      along(n, vv, P); along(n + 1, vv, Q); put(P.lerp(Q, u).addScaledVector(nrm, billow * belly * v * open));
    }
    for (let i = 0; i <= ACROSS; i++) for (let j = 0; j <= DOWN; j++) { // from the last finger to the flank
      const u = i / ACROSS, v = j / DOWN, belly = sin(PI * u);
      u < 0.5 ? P.lerpVectors(wrist, elbow, u * 2) : P.lerpVectors(elbow, root, u * 2 - 1);
      along(3, v, Q); if (u > 0) { Q.lerpVectors(end[3], hip, u); Q.lerp(P, 0.24 * belly); R.lerpVectors(P, Q, v); if (i === 0) R.copy(Q); } else R.copy(Q);
      put(R.addScaledVector(nrm, billow * 1.2 * belly * sin(PI * 0.5 * v) * open));
    }
    for (let i = 0; i <= ACROSS; i++) for (let j = 0; j <= DOWN; j++) { // the small sail in front of the elbow
      const u = i / ACROSS, v = j / DOWN; u < 0.5 ? P.lerpVectors(root, elbow, u * 2) : P.lerpVectors(elbow, wrist, u * 2 - 1);
      Q.lerpVectors(root, wrist, u); Q.lerp(P, 0.22 * sin(PI * u)); put(P.lerp(Q, 1 - v).addScaledVector(nrm, billow * 0.3 * sin(PI * v) * sin(PI * u)));
    }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
  };
}

function webTexture() { // dark skin with branching veins
  const el = document.createElement('canvas'); el.width = el.height = 512; const g = el.getContext('2d');
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const base = g.createLinearGradient(0, 0, 0, 512); base.addColorStop(0, '#2a1511'); base.addColorStop(0.55, '#4a2418'); base.addColorStop(1, '#1c0e0c'); g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '20,4,4' : '190,80,40'},${0.02 + rnd() * 0.05})`; g.beginPath(); g.ellipse(rnd() * 512, rnd() * 512, 6 + rnd() * 34, 4 + rnd() * 14, rnd() * PI, 0, 7); g.fill(); }
  const vein = (x, y, a, w, n) => { g.lineCap = 'round'; for (let i = 0; i < n; i++) { const x1 = x + cos(a) * 15, y1 = y + sin(a) * 15; g.strokeStyle = `rgba(28,5,5,${0.25 + w * 0.09})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke(); x = x1; y = y1; a += (rnd() - 0.5) * 0.42; w *= 0.955; if (rnd() < 0.24 && w > 0.8) vein(x, y, a + (rnd() < 0.5 ? 1 : -1) * (0.4 + rnd() * 0.4), w * 0.65, n - i); } };
  for (const x of [8, 504]) for (let y = 30; y < 480; y += 52) vein(x, 512 - y, (x < 99 ? 0 : PI) + (x < 99 ? 1 : -1) * 0.75, 3.6, 16);
  const t = new THREE.CanvasTexture(el); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function webBump() { // fine creases running out from the arm, crossed by slack folds
  const N = 256, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, w = 0.5 + 0.20 * sin(u * 60 + sin(v * 4 + u * 7) * 1.1) + 0.015 * sin(v * 40 + sin(u * 14) * 4 + sin(v * 13 + u * 9) * 3) + 0.05 * sin(u * 143 + sin(v * 17 + u * 5) * 3), o = (y * N + x) * 4;
    d[o] = d[o + 1] = d[o + 2] = clamp(w, 0, 1) * 255; d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

function flames() {
  const N = 420, geo = new THREE.BufferGeometry(), seed = new Float32Array(N * 3).map((_, i) => { const x = sin(i * 91.7 + 3.1) * 43758.5; return x - Math.floor(x); });
  geo.setAttribute('position', new THREE.BufferAttribute(seed, 3));
  const u = { uAge: { value: 99 }, uLen: { value: 1.5 }, uSize: { value: 600 } };
  const m = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uAge, uLen, uSize; varying float vLife, vSeed;
      void main() { float T = .62 + position.y * .5, c = uAge / T + position.x, life = fract(c), born = uAge - life * T; vLife = life; vSeed = position.z;
        float far = 1. - pow(1. - life, 1.7), a = position.y * 40. + position.z * 6.28, r = (.012 + .30 * far * far) * sqrt(position.z);
        vec3 p = vec3(cos(a) * r, sin(a) * r * .8 + .16 * life * life, far * (1.25 + .55 * position.x));
        p.xy += .055 * far * vec2(sin(uAge * 9. + p.z * 7.), cos(uAge * 7.3 + p.z * 6.));
        vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
        gl_PointSize = (born > 0. && born < uLen) ? uSize * (.045 + .30 * far) * (1. - .55 * smoothstep(.6, 1., life)) / -mv.z : 0.; if (gl_PointSize == 0.) gl_Position = vec4(9., 9., 9., 1.); }`,
    fragmentShader: `varying float vLife, vSeed;
      void main() { vec2 q = gl_PointCoord * 2. - 1.; float a = vSeed * 6.28 + vLife * 2.; q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q; q += .22 * vec2(sin(q.y * 5. + vSeed * 20.), cos(q.x * 6. + vSeed * 31.));
        float d = 1. - smoothstep(.05, 1., length(q)); vec3 c = mix(vec3(2.6, 1.7, .75), vec3(1.9, .55, .08), smoothstep(.0, .35, vLife)); c = mix(c, vec3(.55, .07, .015), smoothstep(.4, 1., vLife));
        gl_FragColor = vec4(c * d * d * (1. - vLife) * .26, 1.); }` }));
  m.frustumCulled = false; m.raycast = () => {};
  return { mesh: m, u };
}

export async function dragon() {
  const root = (await new THREE.GLTFLoader().loadAsync(new URL('models/dragon.glb', import.meta.url).href)).scene, b = {}, rest = {}, heat = { value: 0 };
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (o.isBone) { b[o.name] = o; rest[o.name] = { p: o.position.clone(), w: o.getWorldPosition(V()) }; }
    if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; if (o.name === 'skin') skin(o.material, heat); }
  });
  const hide = scaleMap(); hide.repeat.set(1, 3);
  const boneMat = new THREE.MeshStandardMaterial({ color: 0x3a1c14, roughness: 0.68, normalMap: hide, normalScale: new THREE.Vector2(0.9, 0.9) }), webMat = new THREE.MeshStandardMaterial({ map: webTexture(), roughness: 0.70, side: THREE.DoubleSide, bumpMap: webBump(), bumpScale: 1.4 });
  webMat.onBeforeCompile = s => { // sunlight glows through the thin skin
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        reflectedLight.directDiffuse += directionalLights[0].color * saturate(-dot(normal, directionalLights[0].direction) * .8 + .2) * diffuseColor.rgb * vec3(.85, .36, .17);
      #endif
      reflectedLight.directDiffuse += diffuseColor.rgb * .20;`);
  };
  const wings = [1, -1].map(k => wing(k, b.chest, rest.chest.w, boneMat, webMat));

  // Eyes: amber with a slit
  const el = document.createElement('canvas'); el.width = 512; el.height = 256; const g = el.getContext('2d');
  g.fillStyle = '#1a0804'; g.fillRect(0, 0, 512, 256); const ir = g.createRadialGradient(256, 128, 6, 256, 128, 112); ir.addColorStop(0, '#d9b24a'); ir.addColorStop(0.45, '#b8741c'); ir.addColorStop(0.85, '#5a2408'); ir.addColorStop(1, '#1a0804');
  g.fillStyle = ir; g.beginPath(); g.arc(256, 128, 112, 0, 7); g.fill(); for (let i = 0; i < 90; i++) { const a = i * 2.399; g.strokeStyle = i % 2 ? 'rgba(90,20,0,.35)' : 'rgba(255,230,140,.3)'; g.beginPath(); g.moveTo(256 + cos(a) * 14, 128 + sin(a) * 14); g.lineTo(256 + cos(a) * 104, 128 + sin(a) * 104); g.stroke(); }
  g.fillStyle = '#050201'; g.beginPath(); g.ellipse(256, 128, 11, 88, 0, 0, 7); g.fill();
  const eyeMap = new THREE.CanvasTexture(el); eyeMap.colorSpace = THREE.SRGBColorSpace;
  const eyeMat = new THREE.MeshStandardMaterial({ map: eyeMap, emissiveMap: eyeMap, emissive: 0xffffff, emissiveIntensity: 0.16, roughness: 0.08 }), HS = 1.22;
  const inHead = (x, y, z) => V(0, 1.150, 0.745).add(V(x, y, z).multiplyScalar(HS)).sub(rest.head.w);
  for (const k of [1, -1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.0140 * HS, 24, 16), eyeMat); e.position.copy(inHead(k * 0.0335, 0.0210, 0.0470)); e.rotation.y = k > 0 ? -0.42 : PI + 0.42; b.head.add(e); }

  const fire = flames(); fire.mesh.position.copy(inHead(0, -0.026, 0.185)); fire.mesh.rotation.x = 0.10; b.head.add(fire.mesh);
  const flare = new THREE.PointLight(0xff7a22, 0, 9, 1.6); flare.position.copy(inHead(0, 0, 0.55)); b.head.add(flare);

  let phase = 0, beat = 0, air = 0, open = 0, go = 0, age = 99, fold = 0;
  const HOLD = 0.55, LEN = 1.7; // a breath in, then the flame
  return {
    root, busy: () => age < HOLD + LEN + 0.4, breathe() { age = 0; },
    setView(h) { fire.u.uSize.value = h; },
    // speed: metres a second (own scale), fly: 0..1 wanted, gaze: where to look, turn: how fast it is turning, show: wings half open on the ground
    update(t, dt, speed, fly, gaze, turn, show, snap = false) {
      const ease = k => snap ? 1 : 1 - exp(-dt * k);
      age += dt;
      air += (fly - air) * ease(fly > air ? 3.2 : 2.4); open += (max(fly, show) - open) * ease(fly > open ? 7 : 3);
      go += (clamp(speed / 0.5 + abs(turn) * 0.5, 0, 1) * (1 - fly) - go) * ease(7);
      phase += dt * (min(speed, 1.6) * 5.2 + abs(turn) * 2.6);
      beat += dt * (4.6 + 1.8 * clamp(speed / 6, 0, 1)) * (0.25 + 0.75 * open) * (cos(beat) > 0 ? 0.86 : 1.2); // slow lift, quick push
      const gulp = clamp(age / HOLD, 0, 1), blast = age > HOLD && age < HOLD + LEN ? min(1, (age - HOLD) * 9) * min(1, (HOLD + LEN - age) * 5) : 0, breath = age < HOLD ? gulp * gulp * (3 - 2 * gulp) : 0, still = 1 - max(go, air);
      const ground = 1 - air, breathing = sin(t * 1.5) * still;

      // body
      const stroke = sin(beat), lag = sin(beat - 0.9), glide = air * smoothGlide(t);
      b.body.position.set(rest.body.p.x, rest.body.p.y + air * (0.48 - 0.055 * stroke) + (cos(phase * 2) * 0.007 - 0.008) * go + breathing * 0.003, rest.body.p.z);
      b.body.rotation.set(-0.10 * air + 0.045 * air * cos(beat) - breath * 0.06, sin(phase) * 0.03 * go, sin(phase) * 0.025 * go - clamp(turn, -3, 3) * 0.12 * air);
      b.chest.rotation.set(-breath * 0.06 + blast * 0.05, sin(phase) * 0.03 * go, 0); b.chest.scale.set(1 + breathing * 0.010 + breath * 0.05, 1 + breathing * 0.008 + breath * 0.03, 1);
      b.hips.rotation.set(0, -sin(phase) * 0.05 * go, 0);

      // legs: walk on the ground, tucked in the air
      [['hindL', 0], ['foreL', 0.25], ['hindR', 0.5], ['foreR', 0.75]].forEach(([leg, shift]) => {
        const a = phase + shift * PI * 2, lift = max(0, cos(a)) * go, hind = leg[0] === 'h', sw = sin(beat + shift * 2) * 0.05 * air;
        b[leg + 0].rotation.x = ground * (-sin(a) * 0.30 * go - 0.10 * lift) + air * (hind ? 0.95 : 0.55) + sw;
        b[leg + 1].rotation.x = ground * lift * (hind ? 0.55 : 0.10) + air * (hind ? 0.55 : -0.55) + sw;
        b[leg + 2].rotation.x = ground * lift * (hind ? -0.30 : 0.75) + air * (hind ? -0.25 : 1.05);
        b[leg + 3].rotation.x = ground * (sin(a) * 0.22 * go + 0.25 * lift) + air * 0.75;
      });

      // neck and head
      const look = gaze * (1 - 0.6 * air), pitch = [0.34, 0.24, 0.10, -0.12];
      for (let i = 0; i < 4; i++) b['neck' + i].rotation.set(air * pitch[i] - breath * [0.10, 0.16, 0.12, 0.05][i] + blast * [0.16, 0.12, 0.05, 0][i] + sin(t * 0.9 - i * 0.6) * 0.016 + air * 0.03 * sin(beat - i * 0.5) - 0.02 * go * cos(phase * 2 - i), look * 0.24 + sin(t * 0.43 - i * 0.5) * 0.035 * ground, 0);
      b.head.rotation.set(-air * 0.42 + breath * 0.24 + blast * (-0.22 + 0.02 * sin(t * 41)) + sin(t * 0.8) * 0.025, look * 0.30 + sin(t * 0.37) * 0.05 * ground, sin(t * 0.5) * 0.03);
      b.jaw.rotation.x = blast * 0.52 + breath * 0.10 + max(0, sin(t * 0.6) - 0.9) * 0.6;
      heat.value = max(breath, blast * (0.75 + 0.25 * sin(t * 37)));
      fire.u.uAge.value = age - HOLD; fire.u.uLen.value = LEN; fire.mesh.visible = age > HOLD && age < HOLD + LEN + 1.3;
      flare.intensity = blast * (6 + 1.6 * sin(t * 31) + 1.2 * sin(t * 53));

      // tail: rests on the ground, streams behind in flight
      for (let i = 0; i < 8; i++) b['tail' + i].rotation.set(air * ([0.20, 0.14, 0.10, 0.04, -0.04, -0.05, -0.04, -0.03][i] + 0.05 * sin(beat - 0.8 - i * 0.55)), sin(t * 0.8 - i * 0.55) * (0.05 + 0.012 * i) * (1 + go * 0.6) + clamp(turn, -3, 3) * 0.05, 0);

      // wings
      fold = open * open * (3 - 2 * open);
      const wide = air * 1, lift = mix(0.62 + 0.05 * sin(t * 1.1), mix(0.12 + 0.70 * stroke, 0.16 + 0.05 * stroke, glide), wide), bend = mix(-0.25, mix(0.75 * lag - 0.05, 0.10, glide), wide);
      const rate = cos(beat) * air; // skin bellies out against the stroke
      for (const w of wings) w(fold * (1 - 0.13 * max(0, rate) * air), lift, bend, -0.05 * rate + 0.03 * air + 0.012 * sin(t * 2.1), 0.16 + 0.01 * breathing);
    },
  };
}
