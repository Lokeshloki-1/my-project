import * as THREE from './vendor/three.bundle.min.js';
import { sculpt, ell, cap, join, cut } from './sculpt.js';

const std = (color, roughness = 0.42) => new THREE.MeshStandardMaterial({ color, roughness });
const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
const put = (geo, mat, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
const ball = (r, mat, parent, x, y, z) => put(new THREE.SphereGeometry(r, 24, 18), mat, parent, x, y, z);

function shadow(parent, size) {
  const el = document.createElement('canvas');
  el.width = el.height = 128;
  const g = el.getContext('2d'), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(8,12,28,.55)'); grad.addColorStop(1, 'rgba(8,12,28,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const m = put(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(el), transparent: true, depthWrite: false }), parent, 0, 0.02, 0);
  m.rotation.x = -Math.PI / 2;
  return m;
}

// Baby elephant. Looks along +z.
export function elephant() {
  const root = new THREE.Group(), body = group(root);
  const skin = std(0xff6f52, 0.36), pale = std(0xffc2a6, 0.5), dark = std(0x10131f, 0.12), white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const blob = shadow(root, 2.4);

  put(sculpt((x, y, z) => join(0.25,
    ell(x, y, z, 0, 0.86, -0.12, 0.47, 0.44, 0.58),
    ell(x, y, z, 0, 0.98, 0.3, 0.32, 0.32, 0.34)), [-0.6, 0.3, -0.85], [0.6, 1.5, 0.8], 0.05), skin, body);

  const head = group(body, 0, 1.2, 0.48);
  put(sculpt((x, y, z) => {
    const s = Math.abs(x);
    let d = join(0.18, ell(x, y, z, 0, 0.08, 0.04, 0.42, 0.42, 0.38), ell(s, y, z, 0.17, -0.1, 0.2, 0.2, 0.17, 0.19), ell(s, y, z, 0.13, 0.28, 0.02, 0.2, 0.2, 0.22));
    d = join(0.14, d, cap(x, y, z, [0, -0.02, 0.34], [0, -0.16, 0.5], 0.16, 0.125));
    return cut(0.06, d, ell(x, y, z, 0, -0.3, 0.3, 0.1, 0.05, 0.12)); // mouth
  }, [-0.6, -0.45, -0.5], [0.6, 0.65, 0.75], 0.042), skin, head);
  for (const s of [-1, 1]) {
    const eye = ball(0.072, dark, head, s * 0.215, 0.09, 0.345);
    eye.scale.set(0.85, 1.15, 0.7);
    ball(0.021, white, head, s * 0.215 + 0.02, 0.125, 0.4);
    const brow = put(new THREE.CapsuleGeometry(0.016, 0.07, 4, 8), dark, head, s * 0.22, 0.235, 0.355);
    brow.rotation.z = Math.PI / 2 - s * 0.2;
  }
  const earShape = sculpt((x, y, z) => cut(0.08, join(0.15,
    ell(x, y, z, 0.27, 0.08, 0, 0.33, 0.37, 0.075), ell(x, y, z, 0.24, -0.2, 0, 0.2, 0.24, 0.065)),
    ell(x, y, z, 0.28, -0.02, 0.1, 0.24, 0.3, 0.055)), [-0.15, -0.55, -0.15], [0.7, 0.55, 0.18], 0.035);
  const ears = [-1, 1].map(s => {
    const ear = group(head, s * 0.3, 0.12, -0.06);
    const flip = group(ear);
    flip.scale.x = s;
    put(earShape, skin, flip);
    const inner = ball(1, pale, flip, 0.28, 0, 0.012);
    inner.scale.set(0.23, 0.29, 0.035);
    return { ear, s };
  });
  const trunk = [];
  let joint = group(head, 0, -0.16, 0.5);
  for (let i = 0; i < 9; i++) {
    ball(0.128 - i * 0.0065, skin, joint, 0, 0, 0).scale.y = 1.12;
    trunk.push(joint);
    joint = group(joint, 0, -0.078, 0);
  }
  ball(0.045, pale, trunk[8], 0, -0.045, 0).scale.y = 0.6;

  const legShape = sculpt((x, y, z) => join(0.08, cap(x, y, z, [0, 0, 0], [0, -0.36, 0], 0.17, 0.145), ell(x, y, z, 0, -0.42, 0.02, 0.18, 0.08, 0.19)), [-0.28, -0.56, -0.28], [0.28, 0.24, 0.3], 0.045);
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, f]) => {
    const leg = group(body, s * 0.25, 0.51, f > 0 ? 0.3 : -0.38);
    put(legShape, skin, leg);
    for (const t of [-1, 0, 1]) ball(0.042, pale, leg, t * 0.085, -0.44, 0.19 - Math.abs(t) * 0.03);
    return leg;
  });
  const tail = group(body, 0, 1.0, -0.66);
  put(new THREE.CapsuleGeometry(0.03, 0.34, 4, 10), skin, tail, 0, -0.18, 0);
  ball(0.06, dark, tail, 0, -0.39, 0).scale.y = 1.4;

  let phase = 0, run = 0, hop = 0;
  const day = new THREE.Color(0xff6f52), gold = new THREE.Color(0xffb32e);
  return {
    root,
    jump() { if (hop <= 0) hop = 1; },
    // moved: metres travelled this frame, happy: 0..1 celebration at the end
    update(t, dt, moved, happy, lookX) {
      phase += Math.min(moved, 1.2) * 2.6;
      const ease = 1 - Math.exp(-dt * 8);
      run += (Math.min(1, moved / Math.max(dt, 1e-3) / 9) - run) * ease;
      hop = Math.max(0, hop - dt * 1.5);
      const air = Math.sin(hop * Math.PI) * 0.8 + Math.abs(Math.sin(phase)) * 0.16 * run + Math.abs(Math.sin(t * 5)) * 0.22 * happy;
      const idle = 1 - run;
      body.position.y = air;
      blob.scale.setScalar(1 / (1 + air));
      body.rotation.x = Math.sin(phase * 2) * 0.07 * run - Math.sin(hop * Math.PI) * 0.3;
      body.rotation.z = Math.sin(phase) * 0.06 * run + Math.sin(t * 5) * 0.09 * happy;
      body.scale.set(1, 1 + Math.sin(t * 2.2) * 0.012 * idle, 1);
      legs.forEach((leg, i) => { leg.rotation.x = Math.sin(phase + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.85 * run - Math.sin(hop * Math.PI) * (i < 2 ? 0.9 : -0.6); });
      head.rotation.set(Math.sin(t * 1.3) * 0.05 - run * 0.08, lookX * 0.45 * idle + Math.sin(t * 0.7) * 0.12, Math.sin(t * 0.9) * 0.07 * idle);
      ears.forEach(({ ear, s }) => { ear.rotation.y = s * (0.45 + Math.sin(t * 2.4) * 0.16 * idle + (0.35 + Math.sin(phase * 2) * 0.35) * run + Math.sin(t * 10) * 0.2 * happy); });
      const lift = Math.max(happy, Math.sin(hop * Math.PI), run * 0.45);
      trunk.forEach((j, i) => { j.rotation.set(-0.02 - (i ? 0.29 : 0.75) * lift - (i > 4 ? 0.14 : 0) * (1 - lift), 0, Math.sin(t * 1.8 - i * 0.35) * 0.075); });
      tail.rotation.set(0.35 + run * 0.7, 0, Math.sin(t * 4) * 0.35);
      skin.color.lerpColors(day, gold, happy);
      skin.emissive.copy(gold).multiplyScalar(happy * 0.4);
    },
  };
}

// Standing figure for the About section. Looks along +z.
export function person() {
  const root = new THREE.Group();
  const skin = std(0xa66a45, 0.55), shirt = std(0xf3f1ec, 0.8), trousers = std(0x1c2c4d, 0.85), hair = std(0x15100f, 0.6), shoe = std(0xe9e6df, 0.5), sole = std(0x20242f);
  shadow(root, 1.6);
  const side = (f) => (x, y, z) => f(Math.abs(x), y, z);
  put(sculpt(side((x, y, z) => join(0.06, ell(x, y, z, 0, 0.93, 0, 0.17, 0.12, 0.125),
    cap(x, y, z, [0.095, 0.88, 0], [0.12, 0.5, 0.015], 0.1, 0.075), cap(x, y, z, [0.12, 0.5, 0.015], [0.125, 0.12, -0.01], 0.075, 0.066))), [-0.3, 0, -0.22], [0.3, 1.12, 0.22], 0.024), trousers, root);
  put(sculpt((ax, y, z) => { const x = Math.abs(ax);
    let d = join(0.09, ell(x, y, z, 0, 1.1, 0, 0.165, 0.17, 0.118), ell(x, y, z, 0, 1.31, 0.005, 0.19, 0.18, 0.125), cap(x, y, z, [0, 1.43, -0.01], [0.17, 1.41, -0.01], 0.07, 0.066));
    if (ax < 0) d = join(0.04, d, cap(x, y, z, [0.2, 1.4, -0.01], [0.275, 1.13, 0], 0.064, 0.056));
    return cut(0.02, d, cap(x, y, z, [0, 1.5, 0.02], [0, 1.45, 0.14], 0.055, 0.03));
  }, [-0.42, 0.9, -0.22], [0.42, 1.56, 0.22], 0.022), shirt, root);
  put(sculpt((x, y, z) => join(0.03, cap(x, y, z, [-0.275, 1.15, 0], [-0.275, 0.93, 0.05], 0.044, 0.034), ell(x, y, z, -0.27, 0.86, 0.06, 0.03, 0.06, 0.042)), [-0.36, 0.75, -0.08], [-0.18, 1.22, 0.16], 0.016), skin, root);

  const head = group(root, 0, 1.6, 0);
  head.scale.setScalar(1.16);
  put(sculpt((ax, y, z) => { const x = Math.abs(ax);
    let d = join(0.05, ell(x, y, z, 0, 0.1, 0, 0.092, 0.115, 0.108), ell(x, y, z, 0, 0.04, 0.03, 0.07, 0.066, 0.075), cap(x, y, z, [0, 0, -0.02], [0, -0.16, -0.025], 0.052, 0.06));
    d = join(0.025, d, cap(x, y, z, [0, 0.105, 0.1], [0, 0.068, 0.122], 0.01, 0.018));
    return join(0.015, d, ell(x, y, z, 0.097, 0.08, -0.005, 0.014, 0.032, 0.022));
  }, [-0.14, -0.2, -0.14], [0.14, 0.24, 0.17], 0.011), skin, head);
  put(sculpt((ax, y, z) => { const x = Math.abs(ax);
    const d = join(0.04, ell(x, y, z, 0, 0.135, -0.018, 0.106, 0.112, 0.116), ell(x, y, z, 0.03, 0.225, 0.045, 0.08, 0.04, 0.07));
    return cut(0.02, d, ell(x, y, z, 0, 0.04, 0.12, 0.1, 0.13, 0.15));
  }, [-0.14, -0.02, -0.17], [0.14, 0.3, 0.17], 0.012), hair, head);
  for (const s of [-1, 1]) {
    ball(0.0125, hair, head, s * 0.036, 0.1, 0.1).scale.y = 1.25;
    put(new THREE.CapsuleGeometry(0.0045, 0.032, 4, 8), hair, head, s * 0.038, 0.134, 0.104).rotation.z = Math.PI / 2 - s * 0.12;
    const foot = group(root, s * 0.13, 0, 0.05);
    const top = ball(1, shoe, foot, 0, 0.065, 0); top.scale.set(0.07, 0.065, 0.14);
    const base = ball(1, sole, foot, 0, 0.02, 0); base.scale.set(0.078, 0.024, 0.15);
  }
  const smile = put(new THREE.TorusGeometry(0.03, 0.0045, 8, 20, Math.PI * 0.8), std(0x6d2f22), head, 0, 0.052, 0.098);
  smile.rotation.set(0.15, 0, Math.PI * 1.1);

  const arm = group(root, 0.2, 1.4, -0.01), fore = group(arm, 0.02, -0.27, 0);
  put(new THREE.CapsuleGeometry(0.06, 0.26, 6, 16), shirt, arm, 0.01, -0.13, 0);
  put(new THREE.CapsuleGeometry(0.038, 0.22, 6, 16), skin, fore, 0, -0.14, 0);
  const hand = ball(1, skin, fore, 0, -0.32, 0); hand.scale.set(0.045, 0.062, 0.026);
  root.scale.setScalar(1.12);
  return {
    root,
    update(t) {
      arm.rotation.z = 0.95 + Math.sin(t * 1.5) * 0.03;
      fore.rotation.z = 1.75 + Math.sin(t * 4.5) * 0.28;
      head.rotation.set(0, Math.sin(t * 0.8) * 0.16, Math.sin(t * 1.1) * 0.04);
    },
  };
}
