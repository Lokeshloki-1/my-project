"""Sculpts a young Asian elephant and writes a skinned GLB. usage: build_elephant.py OUT.glb
Needs numpy, scipy, scikit-image, fast-simplification. One unit is roughly the shoulder height. Looks along +z."""
import sys
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from skimage.measure import marching_cubes
import fast_simplification
from glb import Glb, normals, top4

STEP = 0.0068
LO, HI = np.array([-0.46, -0.03, -0.72]), np.array([0.46, 1.16, 1.02])
A = np.array


def ell(p, c, r, rx=0, ry=0, rz=0):
    q = p - A(c, np.float32)
    for ang, (i, j) in ((ry, (2, 0)), (rx, (1, 2)), (rz, (0, 1))):
        if ang:
            s, k = np.sin(ang), np.cos(ang)
            q = q.copy(); a, b = q[..., i].copy(), q[..., j].copy()
            q[..., i], q[..., j] = k * a + s * b, k * b - s * a
    r = A(r, np.float32)
    k0, k1 = np.linalg.norm(q / r, axis=-1), np.linalg.norm(q / r ** 2, axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def cap(p, a, b, ra, rb):
    a, b = A(a, np.float32), A(b, np.float32)
    h = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(p - a - h[..., None] * (b - a), axis=-1) - (ra + (rb - ra) * h)


def smin(k, *d):
    out = d[0]
    for b in d[1:]:
        h = np.maximum(k - np.abs(out - b), 0) / k
        out = np.minimum(out, b) - h * h * k * 0.25
    return out


carve = lambda k, a, b: -smin(k, -a, b)

TRUNK = [(0, .800, .690, .080), (0, .715, .748, .071), (0, .620, .782, .062), (0, .520, .797, .054), (0, .425, .800, .047),
         (0, .335, .800, .041), (0, .250, .806, .036), (0, .175, .826, .032), (0, .122, .864, .029)]
TAIL = [(0, .800, -.455), (0, .660, -.535), (0, .520, -.545), (0, .390, -.530)]
EYE = A([.122, .842, .640])


def ear(p):  # p with x >= 0; a thin, gently cupped flap
    s, k = np.sin(.62), np.cos(.62)
    q = p - A([.140, .900, .500], np.float32)
    u, w = k * q[..., 0] - s * q[..., 2], s * q[..., 0] + k * q[..., 2]  # u: outwards along the flap, w: across it
    v = q[..., 1]
    w = w + .30 * (u - .10) ** 2 - .02 * np.sin(v * 22 + 1) * np.clip(u * 4, 0, 1) - .03 * np.clip(v - .04, 0, 1) * 6 * np.clip(u, 0, 1)
    outline = smin(.07, np.hypot((u - .115) / 1.0, (v - .000) / 1.08) - .135, np.hypot((u - .095) / .85, (v + .150) / 1.35) - .085)
    return np.maximum(smin(.03, outline, outline), np.abs(w) - .0085 - .010 * np.clip(1 - u / .12, 0, 1)) - .006


def sdf(p):
    x = np.abs(p[..., 0])
    y, z = p[..., 1], p[..., 2]
    m = np.stack([x, y, z], -1)
    torso = smin(.16, ell(m, (0, .690, -.06), (.240, .245, .385)), ell(m, (0, .870, -.06), (.120, .110, .270)),
                 ell(m, (.055, .720, -.330), (.160, .200, .165)), ell(m, (.060, .690, .240), (.155, .215, .150)), ell(m, (0, .545, .01), (.205, .155, .290)))
    torso = smin(.12, torso, cap(m, (0, .760, .28), (0, .815, .50), .165, .130))
    head = smin(.10, ell(m, (0, .855, .555), (.132, .155, .145)), ell(m, (.062, .955, .530), (.080, .090, .100)), ell(m, (.075, .775, .570), (.072, .090, .095)))
    head = smin(.05, head, ell(m, (.098, .885, .628), (.045, .026, .045)))  # brow ridge
    jaw = cap(m, (0, .715, .560), (0, .645, .668), .060, .024)
    trunk = np.full(x.shape, 9, np.float32)
    for a, b in zip(TRUNK, TRUNK[1:]):
        trunk = smin(.012, trunk, cap(m, a[:3], b[:3], a[3], b[3]))
    # rings around the trunk, deeper in front, fading in from the forehead
    ring = np.sin((y + .25 * (z - .8)) * 185 + np.sin(x * 40) * .5)
    trunk = trunk + ring * .0013 * np.clip((.80 - y) * 7, 0, 1) * np.clip((z - .70) * 14, .25, 1)
    tip = A(TRUNK[-1][:3]) + A([0, -.012, .022])
    trunk = carve(.006, trunk, ell(m, tip + A([.0115, 0, 0]), (.0085, .010, .016)))
    trunk = smin(.012, trunk, ell(m, tip + A([0, .022, .004]), (.010, .010, .016)))  # finger at the tip
    head = smin(.075, head, trunk)
    head = smin(.022, head, jaw)
    head = carve(.025, head, ell(m, (.062, .712, .645), (.040, .007, .045)))  # mouth corner
    # eyelids with an opening
    head = smin(.02, head, ell(m, EYE, (.026, .025, .030)))
    head = carve(.006, head, ell(m, EYE + A([.018, -.001, .006]), (.022, .0095, .021)))
    d = smin(.09, torso, head)
    d = smin(.035, d, ear(m))
    fore = smin(.05, cap(m, (.112, .600, .225), (.128, .330, .238), .105, .070), cap(m, (.128, .330, .238), (.128, .070, .228), .070, .062))
    hind = smin(.05, cap(m, (.112, .590, -.300), (.128, .330, -.262), .130, .078), cap(m, (.128, .330, -.262), (.128, .075, -.325), .076, .058))
    for leg, fz in ((fore, .236), (hind, -.314)):
        leg = smin(.04, leg, ell(m, (.128, .040, fz), (.080, .052, .086)))
        leg = leg + np.sin(y * 150 + x * 30) * .0011 * np.clip(1 - np.abs(y - .33) * 5, 0, 1)  # knee folds
        d = smin(.055, d, leg)
    for a, b, ra, rb in zip(TAIL, TAIL[1:], (.034, .018, .013), (.018, .013, .010)):
        d = smin(.03, d, cap(m, a, b, ra, rb))
    d = smin(.004, d, nails(m) + .001)
    return np.maximum(d, -y)


def nails(m):
    d = np.full(m.shape[:-1], 9, np.float32)
    for fz, n in ((.236, 5), (-.314, 4)):
        for a in np.linspace(-1.15, 1.15, n):
            d = np.minimum(d, ell(m, (.128 + np.sin(a) * .077, .026, fz + np.cos(a) * .083), (.017, .019, .0075), ry=a))
    return d


# ---- mesh
axes = [np.arange(l, h, STEP, dtype=np.float32) for l, h in zip(LO, HI)]
field = np.stack([sdf(np.stack(np.meshgrid(xs, axes[1], axes[2], indexing='ij'), -1)[0]) for xs in axes[0][:, None]]).astype(np.float32)
v, f, _, _ = marching_cubes(field, 0, spacing=(STEP,) * 3)
v = v + LO.astype(np.float32)
f = f[:, ::-1]
v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=80000, agg=3)
v = v.astype(np.float32)
if (np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]) * (v[f].mean(1) - A([0, .6, 0]))).sum() < 0:
    f = f[:, ::-1]
from scipy.sparse import coo_matrix, diags
e = np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]
adj = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (len(v),) * 2).tocsr()
adj = diags(1 / np.maximum(A(adj.sum(1)).ravel(), 1)) @ adj
mv = np.c_[np.abs(v[:, 0]), v[:, 1:]]
rim = (np.clip(1 - np.abs(ear(mv)) / .012, 0, 1) * np.clip((mv[:, 0] - .17) * 20, 0, 1))[:, None]
for _ in range(12):  # Taubin smoothing keeps the size
    v = v + .5 * rim * (adj @ v - v); v = v - .52 * rim * (adj @ v - v)
v = v.astype(np.float32)
at = lambda p: map_coordinates(field, ((p - LO) / STEP).T, order=1, mode='nearest')
e = STEP * .8
n = np.stack([at(v + A(d) * e) - at(v - A(d) * e) for d in np.eye(3)], 1)
n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
n = n * (1 - rim) + normals(v, f) * rim

# ---- colour: baked occlusion, creases, pink freckles on ears and trunk
occ = np.zeros(len(v))
for i, r in enumerate((.02, .045, .09, .16)):
    occ += np.clip(r - at(v + n * r), 0, None) / r * .5 ** i
ao = np.clip(1 - .62 * occ, .16, 1)
smooth = gaussian_filter(field, 2.2)
crease = np.clip((map_coordinates(smooth, ((v - LO) / STEP).T, order=1)) * 160, -1, 1)
rng = np.random.default_rng(4)


def noise(p, freq):
    g = rng.random((32, 32, 32)).astype(np.float32)
    return map_coordinates(g, (p * freq).T, order=1, mode='grid-wrap')


mott = .55 * noise(v, 14) + .3 * noise(v, 33) + .15 * noise(v, 80)
col = A([.205, .192, .186]) * (.72 + .56 * mott)[:, None]
m = v.copy(); m[:, 0] = np.abs(m[:, 0])
pink = np.clip(1 - np.abs(ear(m)) / .02, 0, 1) * np.clip((m[:, 0] - .17) * 8, 0, 1) + np.clip((.62 - m[:, 1]) * 2.2, 0, .8) * (m[:, 2] > .70)
speck = np.clip((noise(v, 62) - .5) * 5, 0, 1)
col = col * (1 - .42 * (pink * speck))[:, None] + A([.46, .27, .22]) * (.42 * pink * speck)[:, None]
col *= (1 - .30 * np.clip(-crease, 0, 1) + .12 * np.clip(crease, 0, 1))[:, None]  # dust in raised areas, dark folds
nail = np.clip(1 - nails(m) / .004, 0, 1)[:, None]
col = col * (1 - nail) + A([.46, .39, .32]) * nail
lid = np.linalg.norm((m - EYE - A([.012, 0, .008])) / A([1, .8, 1]), axis=1)
col *= (1 - .62 * np.clip(1 - (lid - .020) / .014, 0, 1))[:, None]
col = col * ao[:, None]

# ---- skeleton and weights
bones = {'root': (None, (0, 0, 0)), 'body': ('root', (0, .66, -.05)), 'neck': ('body', (0, .79, .34)), 'head': ('neck', (0, .84, .47))}
seg = {'body': [((0, .69, -.36), (0, .70, .26), .20)], 'neck': [((0, .78, .32), (0, .80, .42), .13)], 'head': [((0, .86, .52), (0, .84, .60), .13), ((0, .70, .58), (0, .65, .66), .04)]}
for i, t in enumerate(TRUNK[:-1]):
    bones[f'trunk{i}'] = (f'trunk{i - 1}' if i else 'head', t[:3])
    seg[f'trunk{i}'] = [(t[:3], TRUNK[i + 1][:3], t[3] * .9)]
for s, k in (('L', 1), ('R', -1)):
    bones[f'ear{s}'] = ('head', (k * .145, .90, .50))
    for part, a, b, c in (('fore', (.115, .60, .225), (.128, .33, .238), (.128, .07, .228)), ('hind', (.115, .60, -.30), (.128, .33, -.262), (.128, .075, -.325))):
        flip = lambda q: (k * q[0], q[1], q[2])
        bones[f'{part}{s}0'] = ('body', flip(a)); bones[f'{part}{s}1'] = (f'{part}{s}0', flip(b)); bones[f'{part}{s}2'] = (f'{part}{s}1', flip(c))
        seg[f'{part}{s}0'] = [(flip((a[0], a[1] - .06, a[2])), flip(b), .085)]
        seg[f'{part}{s}1'] = [(flip(b), flip(c), .065)]
        seg[f'{part}{s}2'] = [(flip((c[0], .06, c[2])), flip((c[0], .02, c[2] + .03)), .07)]
for i in range(3):
    bones[f'tail{i}'] = (f'tail{i - 1}' if i else 'body', TAIL[i]); seg[f'tail{i}'] = [(TAIL[i], TAIL[i + 1], .014)]
names = list(bones)


def skin(p):
    w = np.zeros((len(p), len(names)))
    for b, parts in seg.items():
        d = np.min([cap(p, a, c, r, r) for a, c, r in parts], 0)
        w[:, names.index(b)] = np.exp(-np.clip(d, -.02, None) / .018)
    low, front = np.clip((.60 - p[:, 1]) / .12, 0, 1), p[:, 2] > 0
    for s, k in (('L', 1), ('R', -1)):  # each leg moves only its own side; the belly stays with the body
        for part, fr in (('fore', True), ('hind', False)):
            for i in range(3):
                w[:, names.index(f'{part}{s}{i}')] *= np.clip(p[:, 0] * k / .03 + .5, 0, 1) * (front == fr) * low
    q = p.copy(); q[:, 0] = np.abs(q[:, 0])
    flap = np.clip(1 - ear(q) / .012, 0, 1) * np.clip((q[:, 0] - .145) / .06, 0, 1)
    w = w / np.maximum(w.sum(1, keepdims=True), 1e-9) * (1 - flap)[:, None]
    for s, k in (('L', 1), ('R', -1)):
        w[:, names.index(f'ear{s}')] = flap * (p[:, 0] * k > 0)
    return w


w = skin(v)
# relax weights over the surface so joints bend softly
for _ in range(14):
    w = .4 * w + .6 * (adj @ w)

g = Glb()
g.skeleton(bones)
j, k = top4(w)
g.mesh('skin', v, f, g.material('skin', rough=.82), j, k, n, None, col)

# ---- sparse hair on head, back and tail tip: single tapered blades
tri = v[f]
area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
c = tri.mean(1)
wish = area * (np.clip((c[:, 1] - .80) * 6, 0, 1) * (np.abs(c[:, 0]) < .2) * (n[f].mean(1)[:, 1] > .1) + .05 * (c[:, 1] > .5))
pick = rng.choice(len(f), 1700, p=wish / wish.sum())
bp, bn, bw = c[pick], n[f].mean(1)[pick], w[f].mean(1)[pick]
dirs = bn + rng.normal(0, .3, bn.shape) + A([0, .1, -.9])
length = rng.uniform(.012, .034, len(bp))
th = rng.uniform(0, 1, 90)  # tail tuft
tp = A(TAIL[2]) + (A(TAIL[3]) - A(TAIL[2])) * (.6 + .4 * th)[:, None]
bp, dirs, length = np.r_[bp, tp], np.r_[dirs, rng.normal(0, .28, tp.shape) + A([0, -1, 0])], np.r_[length, rng.uniform(.05, .11, len(tp))]
tw = np.zeros((len(tp), len(names))); tw[:, names.index('tail2')] = 1
bw = np.r_[bw, tw]
dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
side = np.cross(dirs, rng.normal(size=dirs.shape)); side /= np.linalg.norm(side, axis=1, keepdims=True)
hv = np.stack([bp - side * .0005, bp + side * .0005, bp + dirs * length[:, None]], 1).reshape(-1, 3).astype(np.float32)
j, k = top4(np.repeat(bw, 3, 0))
g.mesh('hair', hv, np.arange(len(hv)).reshape(-1, 3), g.material('hair', color=(.035, .025, .02), rough=.7, double=True), j, k, np.repeat(dirs, 3, 0))

# ---- eyes
for s in (1, -1):
    t, q = np.meshgrid(np.linspace(0, np.pi, 17), np.linspace(0, 2 * np.pi, 25), indexing='ij')
    axis = A([s * .86, -.03, .50]); axis /= np.linalg.norm(axis)
    u = np.cross([0, 1, 0], axis); u /= np.linalg.norm(u); b = np.cross(axis, u)
    d = (np.cos(t)[..., None] * axis + np.sin(t)[..., None] * (np.cos(q)[..., None] * u + np.sin(q)[..., None] * b)).reshape(-1, 3)
    ev = (EYE * A([s, 1, 1]) - axis * .001 + d * .0195).astype(np.float32)
    ang = np.repeat(np.linspace(0, np.pi, 17), 25)
    ec = np.where((ang < .33)[:, None], A([.004, .003, .003]), np.where((ang < .85)[:, None], A([.10, .042, .014]), A([.20, .15, .12])))
    i = (np.arange(16)[:, None] * 25 + np.arange(24)).ravel()
    ef = np.r_[np.c_[i, i + 25, i + 26], np.c_[i, i + 26, i + 1]]
    if (np.cross(ev[ef[30, 1]] - ev[ef[30, 0]], ev[ef[30, 2]] - ev[ef[30, 0]]) @ d[ef[30, 0]]) < 0:
        ef = ef[:, ::-1]
    j, k = top4(np.eye(len(names))[np.full(len(ev), names.index('head'))])
    g.mesh('eye' + 'RL'[s > 0], ev, ef, g.material('eye', rough=.05), j, k, d, None, ec)
print(len(v), 'vertices', len(f), 'triangles')
g.save(sys.argv[1])
