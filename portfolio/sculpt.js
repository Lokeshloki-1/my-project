// Smooth "clay" shapes: describe a form as a distance function, get back a mesh (surface nets).
import * as THREE from './vendor/three.bundle.min.js';

export const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz;
  const k0 = Math.hypot(a, b, c), k1 = Math.hypot(a / rx, b / ry, c / rz);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
};
export const cap = (x, y, z, a, b, ra, rb) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  const h = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
};
export const join = (k, ...d) => d.reduce((a, b) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
});
export const cut = (k, a, b) => -join(k, -a, b); // a with b removed

export function sculpt(f, lo, hi, step) {
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / step) + 1);
  const at = (i, j, k) => i + n[0] * (j + n[1] * k);
  const val = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
    val[at(i, j, k)] = f(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step);
  }
  const cell = new Int32Array(val.length).fill(-1), pos = [], nor = [], index = [];
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(b => [b & 1, b >> 1 & 1, b >> 2 & 1]);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let x = 0, y = 0, z = 0, hits = 0;
    for (let a = 0; a < 8; a++) for (let bit = 1; bit < 8; bit <<= 1) {
      if (a & bit) continue;
      const A = corners[a], B = corners[a | bit];
      const va = val[at(i + A[0], j + A[1], k + A[2])], vb = val[at(i + B[0], j + B[1], k + B[2])];
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb);
      x += A[0] + (B[0] - A[0]) * t; y += A[1] + (B[1] - A[1]) * t; z += A[2] + (B[2] - A[2]) * t;
      hits++;
    }
    if (!hits) continue;
    const p = [lo[0] + (i + x / hits) * step, lo[1] + (j + y / hits) * step, lo[2] + (k + z / hits) * step];
    const e = step * 0.5;
    const g = new THREE.Vector3(
      f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]),
      f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]),
      f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)).normalize();
    cell[at(i, j, k)] = pos.length / 3;
    pos.push(...p); nor.push(g.x, g.y, g.z);
  }
  const unit = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    for (let a = 0; a < 3; a++) {
      const u = unit[a], b = unit[(a + 1) % 3], c = unit[(a + 2) % 3];
      const inside = val[at(i, j, k)] < 0;
      if (inside === val[at(i + u[0], j + u[1], k + u[2])] < 0) continue;
      const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([s, t]) => cell[at(i - b[0] * s - c[0] * t, j - b[1] * s - c[1] * t, k - b[2] * s - c[2] * t)]);
      if (!inside) q.reverse();
      index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(index);
  return geo;
}
