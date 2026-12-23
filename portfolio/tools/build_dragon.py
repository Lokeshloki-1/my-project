"""Sculpts a dragon and writes a skinned GLB (the wings are drawn in dragon.js). usage: build_dragon.py OUT.glb
Needs numpy, scipy, scikit-image, fast-simplification. Metres, looks along +z, back height about 0.75."""
import sys
from multiprocessing import Pool
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.interpolate import CubicSpline
from scipy.sparse import coo_matrix, diags
from skimage.measure import marching_cubes
import fast_simplification
from glb import Glb, normals, top4

STEP = .0037
LO, HI = np.array([-.0148, -.012, -2.02]), np.array([.225, 1.36, 1.16])
A = lambda v: np.asarray(v, np.float32)


def ell(p, c, r, rx=0, ry=0, rz=0):
    q = p - A(c)
    for ang, (i, j) in ((ry, (2, 0)), (rx, (1, 2)), (rz, (0, 1))):
        if ang:
            s, k = np.sin(ang), np.cos(ang)
            q = q.copy(); a, b = q[..., i].copy(), q[..., j].copy()
            q[..., i], q[..., j] = k * a + s * b, k * b - s * a
    r = A(r)
    k0, k1 = np.linalg.norm(q / r, axis=-1), np.linalg.norm(q / r ** 2, axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def cap(p, a, b, ra, rb):
    a, b = A(a), A(b)
    h = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(p - a - h[..., None] * (b - a), axis=-1) - (ra + (rb - ra) * h)


def smin(k, *d):
    out = d[0]
    for b in d[1:]:
        h = np.maximum(k - np.abs(out - b), 0) / k
        out = np.minimum(out, b) - h * h * k * .25
    return out


carve = lambda k, a, b: -smin(k, -a, b)

NECK = [(0, .625, .230), (0, .725, .400), (0, .860, .520), (0, 1.000, .590), (0, 1.115, .670)]
NR = (.125, .092, .072, .062, .058)
H, HS = A([0, 1.150, .745]), 1.22           # middle of the skull, head size
EYE = A([.0405, .0215, .0480])
TAIL = [(0, .620, -.450), (0, .560, -.620), (0, .450, -.790), (0, .335, -.970), (0, .245, -1.160), (0, .190, -1.360), (0, .175, -1.560), (0, .200, -1.750), (0, .250, -1.920)]
TR = (.098, .080, .064, .051, .041, .032, .024, .017, .011)
SCAP, SHO, ELB, WRI, PAW = (.062, .690, .135), (.088, .500, .265), (.098, .385, .115), (.090, .135, .160), (.090, .045, .190)
HIP, KNE, HOC, TOE = (.070, .600, -.395), (.108, .405, -.255), (.088, .205, -.490), (.088, .065, -.425)


def fine(path, rad, n):
    t = np.arange(len(path)); u = np.linspace(0, len(path) - 1, n)
    return np.c_[CubicSpline(t, path)(u), np.interp(u, t, rad)]


NF, TF = fine(NECK, NR, 21), fine(TAIL, TR, 41)
lip_at = lambda x, z: -.0225 + .020 * np.sin(np.clip((z - .02) / .19, 0, 1) * np.pi) * .55 + .012 * np.clip((z - .185) / .03, 0, 1) * -1 - .05 * x


def head(q):
    x, y, z = q[..., 0], q[..., 1], q[..., 2]
    d = smin(.040, ell(q, (0, .012, -.012), (.056, .050, .078)), ell(q, (.034, -.014, -.004), (.034, .040, .052)))
    snout = np.minimum(cap(q, (.010, .008, .040), (.010, -.004, .196), .0360, .0250), cap(q, (0, .012, .040), (0, .002, .200), .0350, .0250))
    d = smin(.036, d, snout)
    d = smin(.018, d, ell(q, (.0165, .0130, .2020), (.0125, .0110, .0170)))                    # raised nostrils
    d = smin(.018, d, cap(q, (.0350, .0440, -.012), (.0370, .0385, .066), .0130, .0080))       # heavy brow
    d = smin(.018, d, cap(q, (.0225, .0290, .060), (.0135, .0190, .170), .0070, .0050))        # ridges along the snout
    d = smin(.022, d, cap(q, (.046, -.006, .040), (.056, -.010, -.050), .0120, .0140))         # cheek bone
    jaw = smin(.024, cap(q, (.012, -.050, -.010), (.007, -.0430, .182), .0250, .0150), ell(q, (.036, -.040, -.020), (.020, .026, .036)))
    d = smin(.012, d, jaw)
    d = smin(.012, d, ell(q, (0, -.0540, .180), (.011, .013, .015)))                            # chin
    d = carve(.004, d, np.maximum(np.abs(y - lip_at(x, z)) - .0030, np.maximum(.012 - z, np.maximum(-d - .020, x - .070))))
    d = smin(.008, d, ell(q, EYE + A([-.0040, 0, -.0010]), (.0160, .0145, .0190)))
    e = q - EYE
    u, w = e[..., 2] * .96 - e[..., 1] * .28, e[..., 1] * .96 + e[..., 2] * .28
    d = carve(.0025, d, np.maximum((np.hypot(u / .0140, w / .0078) - 1) * .0078, np.abs(e[..., 0] - .006) - .012))
    d = carve(.0040, d, ell(q, (.0195, .0165, .2130), (.0050, .0040, .0085), ry=.5))
    return d


def paw(m, c, s=1.):
    x, y, z = c
    d = smin(.020, ell(m, (x, .040, z), (.036 * s, .034, .046)), ell(m, (x, .026, z + .016), (.036 * s, .022, .040)))
    for dx in (-.030, 0, .030):
        a = (x + dx * .55 * s, .034, z + .020); b = (x + dx * 1.25 * s, .021, z + .072 - abs(dx) * .35)
        d = smin(.012, d, cap(m, a, b, .0165, .0120), ell(m, b, (.0140, .0145, .0160)))
    return smin(.012, d, cap(m, (x - .012, .034, z - .02), (x - .030, .019, z - .055), .0130, .0090))


def sdf(p):
    m = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    x, y, z = m[..., 0], m[..., 1], m[..., 2]
    d = smin(.10, ell(m, (0, .525, .100), (.128, .180, .255)), ell(m, (0, .560, -.170), (.098, .118, .250)))
    d = smin(.08, d, ell(m, (0, .592, -.370), (.096, .096, .150)), ell(m, (0, .480, .235), (.086, .110, .110)))
    d = smin(.05, d, cap(m, (0, .655, .12), (0, .650, -.36), .044, .044))
    d = smin(.07, d, ell(m, (.070, .665, .070), (.052, .056, .120)))                           # wing muscle
    d = smin(.040, d, cap(m, (.052, .672, .120), (.092, .520, .235), .034, .050))
    d = smin(.038, d, ell(m, (.094, .470, .165), (.040, .095, .070), rx=.45), ell(m, (.090, .500, .262), (.040, .052, .044)))
    fore = smin(.030, cap(m, SHO, ELB, .052, .042), cap(m, ELB, WRI, .0420, .0255), ell(m, (.098, .325, .140), (.036, .075, .043), rx=.15))
    fore = smin(.020, fore, cap(m, WRI, PAW, .0265, .0300), ell(m, (.094, .385, .080), (.018, .022, .026)))
    d = smin(.042, d, smin(.022, fore, paw(m, (.090, 0, .192), 1.1)))
    hind = smin(.050, ell(m, (.076, .510, -.350), (.062, .145, .118), rx=-.45), cap(m, HIP, KNE, .076, .054))
    hind = smin(.030, hind, cap(m, KNE, HOC, .0460, .0200), ell(m, (.100, .345, -.335), (.034, .085, .050), rx=.95))
    hind = smin(.022, hind, cap(m, HOC, TOE, .0260, .0280), ell(m, (.088, .214, -.503), (.019, .024, .022)))
    d = smin(.045, d, smin(.022, hind, paw(m, (.088, 0, -.392), 1.1)))
    for F, k in ((NF, .05), (TF, .045)):
        for i, ((*a, ra), (*b, rb)) in enumerate(zip(F, F[1:])):
            d = smin(k if i < 6 else .004, d, cap(m, a, b, ra, rb))
    tip = ell(m, (0, .262, -1.935), (.062, .009, .085), rx=-.28)                                   # spade at the end of the tail
    d = smin(.012, d, np.maximum(tip, x * .75 + (-1.985 - z) * 1.0 - .012))
    d = smin(.020, d, cap(m, (.036, .640, .250), (.044, .790, .455), .030, .018), cap(m, (.044, .790, .455), (.036, 1.030, .600), .018, .016))   # cords along the neck
    near = (z > .50) & (y > .95)
    if near.any(): d = np.where(near, smin(.050, d, head((m - H) / A(HS)) * HS), d)
    # broad plates under throat, chest and belly
    return np.maximum(d, .0015 - y)


axes = [np.arange(l, h, STEP, dtype=np.float32) for l, h in zip(LO, HI)]


def slab(x):
    return sdf(np.stack(np.meshgrid(A([x]), axes[1], axes[2], indexing='ij'), -1)[0]).astype(np.float32)


BONES = {'body': (None, (0, .56, -.12)), 'chest': ('body', (0, .60, .02)), 'hips': ('body', (0, .60, -.24))}
SEG = {'body': [((0, .56, -.18), (0, .56, -.02), .10)], 'chest': [((0, .52, .04), (0, .52, .22), .125)], 'hips': [((0, .60, -.30), (0, .60, -.42), .09)]}
for i in range(4):
    BONES[f'neck{i}'] = (f'neck{i - 1}' if i else 'chest', NECK[i]); SEG[f'neck{i}'] = [(NECK[i], NECK[i + 1], NR[i] * .85)]
BONES['head'] = ('neck3', NECK[4]); SEG['head'] = [(H, H + A([0, 0, .15]), .055)]
BONES['jaw'] = ('head', tuple(H + A([0, -.020, .000]) * HS)); SEG['jaw'] = [((0, -9, 0), (0, -9.1, 0), .01)]
for s, k in (('L', 1), ('R', -1)):
    f = lambda q: (k * q[0], q[1], q[2])
    for part, top, js, rr in (('fore', 'chest', (SCAP, SHO, ELB, WRI, (.09, .03, .235)), (.048, .044, .034, .034)), ('hind', 'hips', (HIP, KNE, HOC, TOE, (.088, .03, -.355)), (.075, .034, .024, .034))):
        for i in range(4):
            BONES[f'{part}{s}{i}'] = (f'{part}{s}{i - 1}' if i else top, f(js[i])); SEG[f'{part}{s}{i}'] = [(f(js[i]), f(js[i + 1]), rr[i])]
for i in range(8):
    BONES[f'tail{i}'] = (f'tail{i - 1}' if i else 'hips', TAIL[i]); SEG[f'tail{i}'] = [(TAIL[i], TAIL[i + 1], TR[i])]
NAMES = list(BONES)


class Horns:
    """Curved cones: horns, spines, claws and teeth."""
    def __init__(self): self.v, self.f, self.w, self.c, self.n = [], [], [], [], 0

    def add(self, path, r, weight, tone, flat=1., sides=9, rings=9, across=(1, 0, 0), ridges=0):
        path = np.array(path, float); t = np.linspace(0, 1, len(path)); u = np.linspace(0, 1, rings)
        c = CubicSpline(t, path)(u) if len(path) > 2 else path[0] + (path[1] - path[0]) * u[:, None]
        d = np.gradient(c, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True)
        a = np.array(across, float) - d * (d @ np.array(across, float))[:, None]; a /= np.linalg.norm(a, axis=1, keepdims=True); b = np.cross(d, a)
        rad = r * (1 - u ** 1.35) ** .85 * (1 + ridges * np.sin(u * 42) * (1 - u)) + .0004
        ang = np.linspace(0, 2 * np.pi, sides, endpoint=False)
        ring = c[:, None] + (np.cos(ang)[None, :, None] * a[:, None] * flat + np.sin(ang)[None, :, None] * b[:, None]) * rad[:, None, None]
        i = np.arange((rings - 1) * sides).reshape(rings - 1, sides); j = np.roll(i, -1, 1)
        self.f.append(np.r_[np.c_[i.ravel(), j.ravel(), (j + sides).ravel()], np.c_[i.ravel(), (j + sides).ravel(), (i + sides).ravel()]] + self.n)
        self.v.append(ring.reshape(-1, 3)); self.n += rings * sides
        w = np.zeros((rings * sides, len(NAMES)))
        for k, q in weight.items(): w[:, NAMES.index(k)] = q
        self.w.append(w); lo, hi = np.array(tone[0]), np.array(tone[1]); self.c.append(np.repeat(lo + (hi - lo) * u[:, None] ** .7, sides, 0))


def along(F, prefix, i):  # bone weights for something growing at sample i of a neck or tail curve
    n = 4 if prefix == 'neck' else 8; u = i / (len(F) - 1) * n; k = min(int(u), n - 1); q = np.clip((u - k) * 2 - .5, 0, 1) if k + 1 < n else 0
    return {f'{prefix}{k}': 1 - q * .5, **({f'{prefix}{k + 1}': q * .5} if k + 1 < n else {})}


def main():
    with Pool(4) as p: field = np.stack(p.map(slab, axes[0], chunksize=2))
    c0 = int(np.argmin(np.abs(axes[0]))); x0 = axes[0][c0]; print('field', field.shape, 'mirror at', x0, flush=True)
    full = np.concatenate([field[:c0:-1], field[c0:]]); n0 = len(field) - 1 - c0
    v, f, _, _ = marching_cubes(full, 0, spacing=(STEP,) * 3); v[:, 0] -= n0 * STEP; v[:, 1:] += LO[1:]
    v, f = v.astype(np.float32), f.astype(np.int32)
    G = 1.6; grow = 1 + (G - 1) * np.clip((v[:, 1] - 1.04) / .05, 0, 1) * (v[:, 2] > .5); c = A([0, 1.04, .75])  # keep more detail on the head
    v2, f = fast_simplification.simplify((c + (v - c) * grow[:, None]).astype(np.float32), f, target_count=64000, agg=2)
    lo, hi = np.ones(len(v2)), np.full(len(v2), G)
    for _ in range(30):
        mid = (lo + hi) / 2; q = c + (v2 - c) / mid[:, None]; want = 1 + (G - 1) * np.clip((q[:, 1] - 1.04) / .05, 0, 1) * (q[:, 2] > .5); lo, hi = np.where(want > mid, mid, lo), np.where(want > mid, hi, mid)
    v = (c + (v2 - c) / ((lo + hi) / 2)[:, None]).astype(np.float32)
    used = np.unique(f); re = np.full(len(v), -1); re[used] = np.arange(len(used)); v, f = v[used], re[f]
    if (np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]) * (v[f].mean(1) * A([1, 0, 0]))).sum() < 0: f = f[:, ::-1]
    flank = np.clip((v[:, 2] + .27) / .06, 0, 1) * np.clip((.13 - v[:, 2]) / .06, 0, 1) * np.clip((v[:, 1] - .44) / .05, 0, 1) * np.clip((.645 - v[:, 1]) / .05, 0, 1) * (np.abs(v[:, 0]) > .05)
    v[:, 0] += (np.sign(v[:, 0]) * flank * .0042 * np.sin((v[:, 2] + .30 * v[:, 1]) * 2 * np.pi / .052)).astype(np.float32)        # ribs
    e = np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]
    adj = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (len(v),) * 2).tocsr(); adj.data[:] = 1
    adj = diags(1 / np.maximum(np.asarray(adj.sum(1)).ravel(), 1)) @ adj
    mir = lambda p: np.c_[np.abs(p[:, 0]), p[:, 1:]]
    at = lambda p, g=field: map_coordinates(g, ((mir(p) - LO) / STEP).T, order=1, mode='nearest')
    h = STEP; n = np.stack([at(v + d * h) - at(v - d * h) for d in np.eye(3)], 1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    occ = np.zeros(len(v))
    for i, r in enumerate((.008, .02, .045, .09)): occ += np.clip(r - at(v + n * r), 0, None) / r * .6 ** i
    ao = np.clip(1 - .55 * occ, .10, 1)

    w = np.zeros((len(v), len(NAMES)))
    for b, parts in SEG.items(): w[:, NAMES.index(b)] = np.exp(-np.clip(np.min([cap(v, a, c, r, r) for a, c, r in parts], 0), -.012, None) / (.020 if b[:4] in ('tail', 'neck') else .013))
    for s, k in (('L', 1), ('R', -1)):
        for part, front in (('fore', True), ('hind', False)):
            for i in range(4): w[:, NAMES.index(f'{part}{s}{i}')] *= np.clip(v[:, 0] * k / .03 + .4, 0, 1) * ((v[:, 2] > -.08) == front) * (v[:, 1] < .82)
    q = (v - H) / HS; mq = mir(q); isH = np.clip((q[:, 2] + .055 + .5 * (q[:, 1] + .03)) / .05, 0, 1) * (v[:, 1] > .95)
    w *= (1 - isH)[:, None]
    under = np.clip((lip_at(mq[:, 0], q[:, 2]) - q[:, 1]) / .0012 + .5, 0, 1) * np.clip((q[:, 2] + .015) / .045, 0, 1) * isH
    w[:, NAMES.index('head')] += isH - under; w[:, NAMES.index('jaw')] += under
    w /= np.maximum(w.sum(1, keepdims=True), 1e-9); keep = isH[:, None]; w0 = w.copy()
    for _ in range(40): w = .35 * w + .65 * (adj @ w); w = w * (1 - keep) + w0 * keep

    # colour: dark crimson back, ember flanks, sand-gold plates underneath
    up = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1)
    rng = np.random.default_rng(5)
    def noise(p, freq): return map_coordinates(NG, (p * freq).T, order=1, mode='grid-wrap')
    NG = rng.random((32, 32, 32)).astype(np.float32)
    mott = .5 * noise(v, 11) + .3 * noise(v, 27) + .2 * noise(v, 70)
    big = .6 * noise(v, 4.5) + .4 * noise(v, 13)
    col = A([.034, .020, .017]) + (A([.215, .062, .030]) - A([.034, .020, .017])) * np.clip((mott * .6 + big * .9) * 2.9 - 1.95, 0, 1)[:, None]
    dust = up(big, .52, .70) * up(mott, .45, .60) * .35; col = col * (1 - dust[:, None]) + A([.200, .135, .085]) * dust[:, None]
    back = up(n[:, 1], .35, .95) * (np.abs(v[:, 0]) < .12); col *= (1 - .68 * back)[:, None]
    limb = up(.30 - v[:, 1], 0, .22) * (v[:, 2] > -.62); col *= (1 - .72 * limb)[:, None]; col *= (1 - .75 * up(-v[:, 2], 1.0, 1.9))[:, None]
    # how far round to the underside: plates follow neck, belly and tail
    mid = np.r_[TF[::-1, :3], [[0, .60, -.2], [0, .56, 0], [0, .56, .12]], NF[2:, :3]]; from scipy.spatial import cKDTree
    _, i = cKDTree(mid).query(v); tang = np.gradient(mid, axis=0); tang /= np.linalg.norm(tang, axis=1, keepdims=True); down = np.cross(tang, [1, 0, 0]); down *= np.sign(-down[:, 1:2] + 1e-9)
    dirn = v - mid[i]; dirn[:, 0] *= 1; dirn /= np.maximum(np.linalg.norm(dirn, axis=1, keepdims=True), 1e-6)
    arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(mid, axis=0), axis=1))]; s = arc[i] + ((v - mid[i]) * tang[i]).sum(1)
    belly = up((dirn * down[i]).sum(1), .60, .74) * (np.abs(v[:, 0]) < .10) * (1 - isH) * up(v[:, 2], -1.75, -1.2) * np.where((v[:, 1] < .42) & (np.abs(v[:, 0]) > .06) & (v[:, 2] > -.6) | (v[:, 1] < .33) & (v[:, 2] > -.70), 0, 1)
    seam = np.exp(-((np.abs((s / .034) % 1 - .5) - .5) / .13) ** 2)
    col = col * (1 - belly[:, None]) + A([.215, .140, .085]) * (.45 + .8 * mott)[:, None] * (1 - .80 * seam)[:, None] * belly[:, None]
    v = v + n * ((.0042 * (1 - seam) - .0034 * seam) * belly)[:, None].astype(np.float32)
    n2 = normals(v, f); n = n2 * np.sign((n2 * n).sum(1, keepdims=True) + 1e-9)
    # face: darker brow and snout, pale jaw, red mouth, black lids
    col = col * (1 - (isH * up(q[:, 1], .0, .03) * .45)[:, None]); pj = isH * up(-q[:, 1], .035, .055); col = col * (1 - pj[:, None]) + A([.200, .130, .078]) * pj[:, None]
    lid = np.linalg.norm((mq - EYE) / A([1, .8, 1.1]), axis=1); col *= (1 - .85 * np.clip(1 - (lid - .0135) / .006, 0, 1))[:, None]
    inside = isH * np.clip(1 - np.abs(q[:, 1] - lip_at(mq[:, 0], q[:, 2])) / .0055, 0, 1) * (ao < .42) * (q[:, 2] > .01); col = col * (1 - inside[:, None]) + A([.42, .05, .04]) * inside[:, None]
    col = np.clip(col * ao[:, None] ** .9, 0, 1)

    # ---- horns, spines, claws, teeth
    K = Horns(); bone, ink, ivory = ((.030, .020, .017), (.36, .26, .17)), ((.022, .012, .012), (.12, .055, .035)), ((.62, .52, .36), (.86, .80, .66))
    hp = lambda *ps: [H + A(p) * HS for p in ps]
    for k in (1, -1):
        m = lambda *ps: hp(*[(k * a, b, c) for a, b, c in ps])
        K.add(m((.030, .038, -.030), (.048, .080, -.090), (.066, .102, -.170), (.074, .100, -.250), (.066, .118, -.325)), .0215, {'head': 1}, bone, rings=28, sides=12, ridges=.10)
        K.add(m((.046, .018, -.045), (.072, .034, -.105), (.090, .034, -.170)), .0120, {'head': 1}, bone, rings=14, ridges=.08)
        K.add(m((.050, -.020, -.045), (.080, -.026, -.090), (.098, -.020, -.140)), .0100, {'head': 1}, bone, rings=12)
        K.add(m((.040, -.048, -.020), (.058, -.066, -.052), (.066, -.070, -.085)), .0075, {'jaw': 1}, bone, rings=10)
        for z, l in ((.070, .016), (.030, .022), (-.004, .026)): K.add(m((.038, .046, z), (.044, .046 + l * .8, z - l * .9)), .0060, {'head': 1}, ink)
        for j, z in enumerate((.196, .176, .158, .138, .118, .098, .078, .060)):                 # teeth
            l = (.022, .012, .010, .018, .012, .011, .010, .008)[j]; x = .0165 + (.196 - z) * .16; y = float(lip_at(x, z)); K.add(m((x, y + .004, z), (x + .001, y - l * .6, z + .001), (x - .001, y - l, z - .003)), .0034 if l > .015 else .0026, {'head': 1}, ivory, sides=6, rings=5)
            l *= .8; z -= .009; K.add(m((x - .005, y - .006, z), (x - .005, y + l - .004, z - .002)), .0026, {'jaw': 1}, ivory, sides=6, rings=5)
        for part, zc, sc in (('fore', .192, 1.1), ('hind', -.392, 1.1)):
            side = 'L' if k > 0 else 'R'; xc = .090 if part == 'fore' else .088
            for dx in (-.030, 0, .030):
                x, z = xc + dx * 1.25 * sc, zc + .072 - abs(dx) * .35; o = dx * .25
                K.add([(k * x, .026, z + .006), (k * (x + o), .029, z + .030), (k * (x + o * 1.6), .004, z + .054)], .0088, {f'{part}{side}3': 1}, ((.02, .014, .012), (.16, .10, .07)), rings=8)
    path = np.r_[TF[::-1][3:, :], [[0, .600, -.36, .092], [0, .600, -.24, .100], [0, .600, -.12, .100], [0, .600, 0, .098], [0, .600, .12, .100]], NF[2:-1]]
    pts, gap, last = [], 0, None
    dense = np.stack([np.interp(np.linspace(0, len(path) - 1, 900), np.arange(len(path)), path[:, c]) for c in range(4)], 1)
    tg = np.gradient(dense[:, :3], axis=0); tg /= np.linalg.norm(tg, axis=1, keepdims=True); tg = gaussian_filter(tg, (12, 0)); arc = np.cumsum(np.r_[0, np.linalg.norm(np.diff(dense[:, :3], axis=0), axis=1)])
    s = 0.
    while s < arc[-1]:
        i = int(np.searchsorted(arc, s)); p, r = dense[i, :3], dense[i, 3]; t = tg[i]; u = np.cross(t, [1, 0, 0]); u *= np.sign(u[1])
        lo_, hi_ = 0., .3                                                                      # find the skin above the curve
        for _ in range(18): mid_ = (lo_ + hi_) / 2; lo_, hi_ = (mid_, hi_) if at((p + u * mid_)[None])[0] < 0 else (lo_, mid_)
        size = np.interp(p[2], [-1.8, -1.2, -.4, .15, .42, .72], [.020, .038, .060, .062, .064, .040]); q0 = p + u * (lo_ - .008)
        j = np.argmin(np.linalg.norm(v - (p + u * lo_), axis=1))
        K.add([q0, q0 + u * size * .62 - t * size * .28, q0 + u * size - t * size * .85], size * .33, dict(zip(NAMES, w[j])), ink, flat=.30, sides=8, rings=7); s += size * .74 + .004
    kv, kf, kw, kc = np.concatenate(K.v).astype(np.float32), np.concatenate(K.f), np.concatenate(K.w), np.concatenate(K.c)
    if (normals(kv, kf)[:9] * (kv[:9] - kv[:9].mean(0))).sum() < 0: kf = kf[:, ::-1]

    g = Glb(); g.skeleton(BONES)
    j, k = top4(w); g.mesh('skin', v, f, g.material('skin', rough=.5), j, k, n, None, np.sqrt(col) ** 2)
    j, k = top4(kw); g.mesh('horn', kv, kf, g.material('horn', rough=.38), j, k, None, None, kc)
    print(len(v), 'vertices', len(f), 'triangles, horns', len(kf)); g.save(sys.argv[1])


if __name__ == '__main__':
    main()
