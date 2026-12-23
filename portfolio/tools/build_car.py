"""Sculpts the body shell of a small 1960s hatch and writes a GLB. usage: build_car.py OUT.glb
Needs numpy, scikit-image, fast-simplification. Metres, nose towards +z, wheels stand on y = 0.
Windows, seams and colours are drawn by the shader in car.js, wheels and trim are built there too."""
import json, struct, sys
import numpy as np
from skimage.measure import marching_cubes
import fast_simplification

STEP = 0.0125
LO, HI = np.array([-0.84, 0.10, -1.62]), np.array([0.84, 1.42, 1.60])


def smax(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.maximum(a, b) + h * h * k * 0.25


def smin(a, b, k):
    return -smax(-a, -b, k)


def convex(u, v, pts, k):
    """Rounded convex outline, points counter-clockwise."""
    d = None
    for (a, b), (c, e) in zip(pts, pts[1:] + pts[:1]):
        n = np.hypot(c - a, e - b)
        f = ((u - a) * (e - b) - (v - b) * (c - a)) / n
        d = f if d is None else smax(d, f, k)
    return d


def both(half):  # mirror an outline given for x >= 0, bottom to top
    return half + [(-x, y) for x, y in half[::-1]]


def body(p):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    ax = np.abs(x)
    side = convex(z, y, [(-1.38, .19), (1.38, .19), (1.485, .33), (1.49, .60), (1.43, .725), (1.10, .80), (.62, .865), (-1.27, .865), (-1.50, .52), (-1.50, .36)], .05)
    front = convex(x, y, both([(.60, .17), (.685, .33), (.705, .58), (.675, .80), (.60, .93)]), .06)
    plan = convex(x, z, both([(.40, -1.53), (.60, -1.44), (.695, -1.12), (.705, 0), (.70, 1.12), (.62, 1.38), (.42, 1.495)]), .06)
    low = smax(smax(side, front, .10), plan, .09)
    pod = np.linalg.norm(np.stack([ax - .505, y - .640, z - np.clip(z, 1.02, 1.36)], -1), axis=-1) - .118
    low = smin(low, pod, .09)
    top = convex(z, y, [(-1.34, .78), (.655, .78), (.315, 1.325), (.13, 1.385), (-.36, 1.405), (-.86, 1.375), (-1.02, 1.305)], .07)
    section = convex(x, y, both([(.665, .78), (.585, 1.265), (.53, 1.355), (.28, 1.405)]), .07)
    d = smin(low, smax(top, section, .15), .035)
    for zc in (1.02, -1.02):
        r = np.hypot(y - .243, z - zc)
        flare = smax(smax(np.abs(r - .303) - .020, np.abs(ax - .700) - .075, .02), .235 - y, .02)  # wide race arches
        d = smin(d, flare, .03)
        d = smax(d, np.minimum(.286 - r, ax - .44), .012)
    return d


def grad(p, e=0.0015):
    g = np.stack([body(p + d) - body(p - d) for d in np.eye(3) * e], -1)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)


n = np.ceil((HI - LO) / STEP).astype(int) + 1
grid = np.stack(np.meshgrid(*[np.arange(k) * STEP + l for k, l in zip(n, LO)], indexing='ij'), -1)
v, f, _, _ = marching_cubes(body(grid), 0)
v = v * STEP + LO
v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=56000, agg=2)
for _ in range(3):
    v = v - grad(v) * body(v)[:, None]
nor = grad(v)
face = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
if (face * nor[f[:, 0]]).sum() < 0:
    f = f[:, ::-1]
print(len(v), 'vertices', len(f), 'triangles', v.min(0), v.max(0))
assert len(v) < 65536
pos = v.astype('<f4').tobytes()
nrm = np.c_[np.round(nor * 32767), np.zeros(len(v))].astype('<i2').tobytes()
idx = f.astype('<u2').tobytes()
idx += b'\0' * (-len(idx) % 4)
data = pos + nrm + idx
g = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0, name='body')],
         meshes=[dict(primitives=[dict(attributes=dict(POSITION=0, NORMAL=1), indices=2)])],
         buffers=[dict(byteLength=len(data))],
         bufferViews=[dict(buffer=0, byteOffset=0, byteLength=len(pos), target=34962), dict(buffer=0, byteOffset=len(pos), byteLength=len(nrm), byteStride=8, target=34962),
                      dict(buffer=0, byteOffset=len(pos) + len(nrm), byteLength=len(idx), target=34963)],
         accessors=[dict(bufferView=0, componentType=5126, count=len(v), type='VEC3', min=v.min(0).tolist(), max=v.max(0).tolist()),
                    dict(bufferView=1, componentType=5122, normalized=True, count=len(v), type='VEC3'), dict(bufferView=2, componentType=5123, count=f.size, type='SCALAR')])
j = json.dumps(g, separators=(',', ':')).encode()
j += b' ' * (-len(j) % 4)
with open(sys.argv[1], 'wb') as out:
    out.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(data)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(data), b'BIN\0') + data)
