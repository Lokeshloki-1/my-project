"""Sculpts a male lion (the mane is grown in lion.js) and writes it as a JavaScript module. usage: build_lion.py OUT.js
Needs numpy, scipy, scikit-image, fast-simplification. Metres, looks along +z, shoulder height about 0.74."""
import base64, json, sys
from multiprocessing import Pool
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.sparse import coo_matrix, diags
from skimage.measure import marching_cubes
import fast_simplification

STEP = .0029
LO, HI = np.array([-.012, -.012, -1.20]), np.array([.235, .89, .800])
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


carve = lambda k, a, b: -smin(k, -a, b)  # b is solid where negative: removes b from a

H = A([0, .705, .535])   # middle of the head
HS = 1.20                # head size
EYE = A([.0365, .0175, .0690])
TAIL = [(0, .640, -.500), (0, .560, -.590), (0, .455, -.655), (0, .345, -.715), (0, .250, -.790), (0, .195, -.885), (0, .185, -.990), (0, .215, -1.085), (0, .270, -1.150)]
TR = (.043, .034, .028, .0235, .0225, .022, .0215, .021, .017)
SCAP, SHO, ELB, WRI, PAW = (.062, .690, .135), (.088, .500, .265), (.098, .385, .115), (.090, .135, .160), (.090, .045, .190)
HIP, KNE, HOC, TOE, HPAW = (.070, .600, -.395), (.108, .405, -.255), (.088, .205, -.490), (.088, .065, -.425), (.088, .040, -.395)


from scipy.interpolate import CubicSpline
_t = np.arange(9); FINE = np.c_[CubicSpline(_t, TAIL)(np.linspace(0, 8, 41)), np.interp(np.linspace(0, 8, 41), _t, TR)]


def head(q):
    x, y, z = q[..., 0], q[..., 1], q[..., 2]
    d = smin(.045, ell(q, (0, .022, -.020), (.064, .055, .082)), ell(q, (.037, -.004, .016), (.041, .044, .056)))
    d = smin(.035, d, ell(q, (.046, -.030, -.004), (.030, .040, .044)))                       # jaw muscle
    d = smin(.035, d, cap(q, (0, .036, .040), (0, .0120, .138), .0290, .0225))              # bridge of the nose
    d = smin(.030, d, ell(q, (0, -.014, .106), (.043, .035, .050)))                            # muzzle
    d = smin(.014, d, ell(q, (.0205, -.0225, .1260), (.0235, .0225, .0270)))                  # whisker pads
    jaw = smin(.030, cap(q, (0, -.048, .020), (0, -.0520, .098), .033, .0215), ell(q, (0, -.053, .117), (.0220, .0170, .0150)))
    d = smin(.012, d, jaw)
    lip = -.0375 + .55 * np.maximum(0, .100 - z) * .20 - .10 * np.abs(x) + .0045 * np.clip(1 - np.abs(x) / .010, 0, 1)
    mouth = np.maximum(np.abs(y - lip) - .0024, np.maximum(.050 - z, np.maximum(-d - .026, x - .060)))
    d = carve(.007, d, mouth)
    d = smin(.012, d, ell(q, (.0310, .0390, .0560), (.0220, .0100, .0230), rx=.35, rz=-.25))   # brow
    d = smin(.010, d, ell(q, EYE + A([-.0015, 0, -.0050]), (.0190, .0165, .0170)))             # lids
    # almond opening, inner corner lower
    e = q - EYE
    u, w = e[..., 0] * .95 + e[..., 1] * .32, e[..., 1] * .95 - e[..., 0] * .32
    almond = np.hypot(u / .0148, w / (.0068 - .08 * np.abs(u))) - 1
    d = carve(.0030, d, np.maximum(almond * .0075, np.abs(e[..., 2] - .008) - .016))
    d = smin(.006, d, ell(q, (0, .0045, .1555), (.0225, .0125, .0090)))                       # nose leather
    d = carve(.0030, d, ell(q, (.0098, .0010, .1628), (.0050, .0032, .0060), rz=.5))          # nostril
    d = carve(.0030, d, np.maximum(np.abs(x) - .0006, np.maximum(np.abs(y + .018) - .016, .144 - z)))
    # rounded ears, hollow in front
    ear = ell(q, (.0545, .0700, -.0260), (.0285, .0330, .0125), rx=-.18, ry=.50, rz=-.36)
    ear = carve(.0060, ear, ell(q, (.0590, .0715, -.0120), (.0200, .0240, .0135), rx=-.18, ry=.50, rz=-.36))
    return smin(.016, d, ear)


def paw(m, c, s=1.):
    x, y, z = c
    d = smin(.022, ell(m, (x, .036, z), (.043 * s, .034, .052)), ell(m, (x, .024, z + .018), (.044 * s, .023, .044)))
    for dx, dz in ((-.030, .040), (-.0105, .055), (.0105, .055), (.030, .040)):
        d = smin(.008, d, ell(m, (x + dx * s, .0225, z + dz), (.0135, .0195, .0215), rx=.15))
    return d


def sdf(p):
    m = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    x, y, z = m[..., 0], m[..., 1], m[..., 2]
    d = smin(.10, ell(m, (0, .520, .090), (.122, .172, .255)), ell(m, (0, .548, -.165), (.104, .124, .245)))
    d = smin(.08, d, ell(m, (0, .592, -.370), (.098, .098, .150)), ell(m, (0, .490, .265), (.080, .100, .095)))
    d = smin(.05, d, cap(m, (0, .650, .10), (0, .648, -.36), .038, .040))                      # spine muscles
    d = smin(.07, d, cap(m, (0, .575, .230), (0, .680, .455), .112, .086), cap(m, (0, .640, .16), (0, .708, .44), .060, .046))
    d = smin(.05, d, cap(m, (0, .500, .300), (0, .610, .470), .060, .048))                      # throat
    # shoulder blade, upper arm, forearm
    d = smin(.090, d, cap(m, (.048, .680, .128), (.088, .520, .230), .034, .052))
    d = smin(.070, d, ell(m, (.092, .470, .165), (.040, .095, .070), rx=.45), ell(m, (.090, .500, .262), (.040, .052, .044)))
    fore = smin(.030, cap(m, SHO, ELB, .056, .053), cap(m, ELB, WRI, .0510, .0360), ell(m, (.098, .325, .140), (.036, .075, .043), rx=.15))
    fore = smin(.020, fore, cap(m, WRI, PAW, .0370, .0370), ell(m, (.092, .388, .088), (.021, .026, .022)))
    fore = smin(.024, fore, paw(m, (.090, 0, .198), 1.12))
    d = smin(.042, d, fore)
    # haunch, knee, hock
    hind = smin(.050, ell(m, (.074, .510, -.350), (.058, .140, .112), rx=-.45), cap(m, HIP, KNE, .076, .056))
    hind = smin(.030, hind, cap(m, KNE, HOC, .0530, .0250), ell(m, (.100, .345, -.335), (.034, .085, .050), rx=.95))
    hind = smin(.045, hind, cap(m, (.096, .34, -.40), (.088, .225, -.500), .012, .0130))    # tendon
    hind = smin(.022, hind, cap(m, HOC, TOE, .0290, .0300), ell(m, (.088, .214, -.503), (.019, .024, .020)))
    hind = smin(.022, hind, paw(m, (.088, 0, -.388), 1.05))
    d = smin(.090, d, hind)
    flank = cap(m, (.070, .420, -.235), (.055, .440, -.120), .012, .010)
    d = smin(.060, d, flank)                                                                   # fold of skin before the thigh
    for (*a, ra), (*b, rb) in zip(FINE, FINE[1:]):
        d = smin(.030 if a[2] > -.52 else .003, d, cap(m, a, b, ra, rb))
    near = z > .36
    if near.any():
        h = head((m - H) / A(HS)) * HS
        d = np.where(near, smin(.060, d, h), d)
    # ribs and muscle ridges, only just visible under the coat
    d = d + .0005 * np.sin(z * 150 + y * 40) * np.clip(1 - np.abs(z - .02) / .13, 0, 1) * np.clip(1 - np.abs(y - .50) / .10, 0, 1)
    return np.maximum(d, .0015 - y)


axes = [np.arange(l, h, STEP, dtype=np.float32) for l, h in zip(LO, HI)]


def slab(x):
    return sdf(np.stack(np.meshgrid(A([x]), axes[1], axes[2], indexing='ij'), -1)[0]).astype(np.float32)


def grid():
    with Pool(4) as p:
        return np.stack(p.map(slab, axes[0], chunksize=4))


BONES = {'body': (None, (0, .56, -.12)), 'chest': ('body', (0, .60, .02)), 'neck': ('chest', (0, .625, .270)), 'head': ('neck', (0, .690, .455)), 'hips': ('body', (0, .60, -.24)), 'jaw': ('head', tuple(H + A([0, -.022, .012]) * HS))}
SEG = {'body': [((0, .56, -.18), (0, .56, -.02), .10)], 'chest': [((0, .52, .04), (0, .52, .24), .115)], 'neck': [((0, .62, .30), (0, .665, .42), .085)],
       'head': [((0, .70, .50), (0, .68, .64), .055)], 'hips': [((0, .60, -.30), (0, .60, -.44), .085)], 'jaw': [((0, -9, 0), (0, -9.1, 0), .01)]}
for s, k in (('L', 1), ('R', -1)):
    f = lambda q: (k * q[0], q[1], q[2])
    for part, top, js, rr in (('fore', 'chest', (SCAP, SHO, ELB, WRI, (.09, .03, .235)), (.048, .044, .034, .034)), ('hind', 'hips', (HIP, KNE, HOC, TOE, (.088, .03, -.355)), (.075, .034, .024, .034))):
        for i in range(4):
            BONES[f'{part}{s}{i}'] = (f'{part}{s}{i - 1}' if i else top, f(js[i])); SEG[f'{part}{s}{i}'] = [(f(js[i]), f(js[i + 1]), rr[i])]
for i in range(8):
    BONES[f'tail{i}'] = (f'tail{i - 1}' if i else 'hips', TAIL[i]); SEG[f'tail{i}'] = [(TAIL[i], TAIL[i + 1], TR[i])]
NAMES = list(BONES)


def main():
    field = grid(); print('field', field.shape, flush=True)
    full = np.concatenate([field[:3:-1], field[4:]])                                          # mirror (x = 0 at index about 4)
    x0 = axes[0][4]
    v, f, _, _ = marching_cubes(full, 0, spacing=(STEP,) * 3)
    n0 = len(field) - 4
    v[:, 0] = np.where(v[:, 0] <= (n0 - 1) * STEP, v[:, 0] - (n0 - 1) * STEP - x0, v[:, 0] - n0 * STEP + x0)
    v[:, 1:] += LO[1:]
    lab_in = (v[:, 2] > .46)
    v, f = v.astype(np.float32), f.astype(np.int32)
    # keep twice the detail on the face: simplify head and body to one mesh by scaling the head up first
    grow = 1 + 1.5 * np.clip((v[:, 2] - .52) / .06, 0, 1)
    c = A([0, .69, .52]); v2 = c + (v - c) * grow[:, None]
    v2, f = fast_simplification.simplify(v2.astype(np.float32), f, target_count=62000, agg=2)
    lo, hi = np.ones(len(v2)), np.full(len(v2), 2.5)                                            # undo the scaling
    for _ in range(30):
        mid = (lo + hi) / 2; z = .52 + (v2[:, 2] - .52) / mid
        want = 1 + 1.5 * np.clip((z - .52) / .06, 0, 1); lo, hi = np.where(want > mid, mid, lo), np.where(want > mid, hi, mid)
    v = (c + (v2 - c) / ((lo + hi) / 2)[:, None]).astype(np.float32)
    used = np.unique(f); re = np.full(len(v), -1); re[used] = np.arange(len(used)); v, f = v[used], re[f]
    if (np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]) * v[f].mean(1)).sum() < 0: f = f[:, ::-1]
    e = np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]
    adj = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (len(v),) * 2).tocsr()
    adj.data[:] = 1; adj = diags(1 / np.maximum(np.asarray(adj.sum(1)).ravel(), 1)) @ adj

    mir = lambda p: np.c_[np.abs(p[:, 0]), p[:, 1:]]
    at = lambda p, g=field: map_coordinates(g, ((mir(p) - LO) / STEP).T, order=1, mode='nearest')
    h = STEP * 1.1
    n = np.stack([at(v + d * h) - at(v - d * h) for d in np.eye(3)], 1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

    occ = np.zeros(len(v))
    for i, r in enumerate((.008, .02, .045, .09)): occ += np.clip(r - at(v + n * r), 0, None) / r * .6 ** i
    ao = np.clip(1 - .55 * occ, .12, 1)

    # weights
    w = np.zeros((len(v), len(NAMES)))
    for b, parts in SEG.items():
        w[:, NAMES.index(b)] = np.exp(-np.clip(np.min([cap(v, a, c, r, r) for a, c, r in parts], 0), -.012, None) / (.022 if b[:4] == 'tail' else .013))
    for s, k in (('L', 1), ('R', -1)):
        for part, front in (('fore', True), ('hind', False)):
            for i in range(4):
                w[:, NAMES.index(f'{part}{s}{i}')] *= np.clip(v[:, 0] * k / .03 + .4, 0, 1) * ((v[:, 2] > -.08) == front)
    q = (v - H) / HS; isH = np.clip((v[:, 2] - .475 - .25 * np.clip(.66 - v[:, 1], 0, 1)) / .035, 0, 1)
    w *= (1 - isH)[:, None]; lip = -.0375 + .11 * np.maximum(0, .100 - q[:, 2]) - .10 * np.abs(q[:, 0]) + .0045 * np.clip(1 - np.abs(q[:, 0]) / .010, 0, 1)
    under = np.clip((lip - q[:, 1]) / .0012 + .5, 0, 1) * np.clip((q[:, 2] - .012) / .045, 0, 1) * isH        # moves with the jaw
    w[:, NAMES.index('head')] += isH - under; w[:, NAMES.index('jaw')] += under
    w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    keep = np.clip(isH, 0, 1)[:, None]
    w0 = w.copy()
    for _ in range(40): w = .35 * w + .65 * (adj @ w); w = w * (1 - keep) + w0 * keep

    # direction the coat lies in
    flow = np.zeros_like(v); tails = [np.subtract(TAIL[i + 1], TAIL[i]) for i in range(8)]
    for i, b in enumerate(NAMES):
        d = {'body': (0, -.15, -1), 'chest': (0, -.25, -1), 'neck': (0, -.35, -1), 'hips': (0, -.35, -1), 'head': (0, 0, -1), 'jaw': (0, 0, -1)}.get(b)
        if d is None:
            if b[:4] == 'tail': d = tails[int(b[4])]
            else: d = np.subtract(SEG[b][0][1], SEG[b][0][0]) if b[-1] != '0' else (0, -.8, -.6)
        d = A(d); flow += w[:, [i]] * (d / np.linalg.norm(d))
    away = q - A([0, .008, .148]); away /= np.maximum(np.linalg.norm(away, axis=1, keepdims=True), 1e-6)
    flow = flow * (1 - keep) + away * keep
    flow -= n * (flow * n).sum(1, keepdims=True); flow /= np.maximum(np.linalg.norm(flow, axis=1, keepdims=True), 1e-6)
    for _ in range(4): flow = adj @ flow
    flow -= n * (flow * n).sum(1, keepdims=True); flow /= np.maximum(np.linalg.norm(flow, axis=1, keepdims=True), 1e-6)

    # masks: length of the coat, bare skin, ghost rosettes
    mq = mir(q); lid = np.linalg.norm((mq - EYE) / A([1.25, 1, 1]), axis=1)
    nose = np.clip(1 - (np.linalg.norm((mq - A([0, .0040, .1575])) / A([1.75, 1.0, 1.0]), axis=1) - .0105) / .0030, 0, 1)
    rim = np.clip(1 - (lid - .0125) / .0050, 0, 1)
    face = np.clip((q[:, 2] - .02) / .07, 0, 1)
    length = np.clip(1 - .72 * face, 0, 1) * (1 - nose) * (1 - rim)
    length *= 1 - .6 * np.clip((.09 - v[:, 1]) / .05, 0, 1) * (v[:, 2] > -.7)
    length *= np.where((v[:, 1] < .012), 0, 1)
    earm = np.clip((mq[:, 1] - .045) / .02, 0, 1) * np.clip((mq[:, 0] - .022) / .01, 0, 1); length *= 1 - .45 * earm
    length *= 1 + .5 * np.clip((.47 - v[:, 1]) / .08, 0, 1) * np.clip(1 - np.abs(v[:, 2] + .02) / .25, 0, 1)
    # how pale the coat is: .5 tawny, 1 cream (chin, lips, belly, inside of the legs), 0 dark (back of the ears, lids, mouth)
    up = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1)
    pale = np.maximum.reduce([up(-q[:, 1], .012, .040) * up(q[:, 2], .06, .10), up(-n[:, 1], .2, .8) * (v[:, 1] > .3), .75 * up(-n[:, 0] * np.sign(v[:, 0]), .2, .9) * (v[:, 1] < .42),
                              np.clip(1 - np.abs(np.linalg.norm((mq - EYE + A([0, .012, 0])) / A([1.2, 1, 1]), axis=1) - .021) / .008, 0, 1) * (mq[:, 1] < EYE[1] + .002) * .4, .5 * earm * (n[:, 2] > .3)])
    dark = np.maximum.reduce([rim, earm * up(-n[:, 2], .0, .5) * up(mq[:, 1], .055, .075), np.clip(1 - np.abs(q[:, 1] - (-.0375 + .11 * np.maximum(0, .1 - q[:, 2]) - .1 * mq[:, 0])) / .004, 0, 1) * up(q[:, 2], .05, .07) * .85])
    tone = np.clip(.5 + .5 * pale, 0, 1) * (1 - dark)

    j = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, j, 1); ww = np.round(ww / ww.sum(1, keepdims=True) * 255).astype(int); ww[:, 0] += 255 - ww.sum(1)
    lo, hi = v.min(0), v.max(0)
    q16 = np.round((v - lo) / (hi - lo) * 65535).astype(np.uint16)
    u8 = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8); s8 = lambda a: np.round(a * 127).astype(np.int8)
    # order triangles for compact deltas: vertices by first use
    order = np.full(len(v), -1, int); flat = f.reshape(-1); _, first = np.unique(flat, return_index=True); seq = flat[np.sort(first)]; order[seq] = np.arange(len(seq)); f = order[f]
    pick = lambda a: a[seq]
    print(len(v), 'vertices', len(f), 'triangles')
    assert len(v) < 65536
    blob = b''.join(a.tobytes() for a in (pick(q16), f.astype(np.uint16), pick(s8(n)), pick(s8(flow)), pick(np.c_[u8(length / 1.5), u8(ao), u8(tone), u8(nose)]), pick(j.astype(np.uint8)), pick(ww.astype(np.uint8))))
    meta = dict(hs=HS, verts=len(v), tris=len(f), lo=lo.tolist(), hi=hi.tolist(), bones=[[b, NAMES.index(p) if p else -1, *map(float, h)] for b, (p, h) in BONES.items()], eye=(H + EYE * HS).tolist(), head=H.tolist())
    with open(sys.argv[1], 'w') as o:
        o.write('// Generated by tools/build_lion.py: quantised mesh, bones and coat maps\nexport const meta = ' + json.dumps(meta, separators=(',', ':')) + ';\nexport const data = "' + base64.b64encode(blob).decode() + '";\n')
    print(round(len(blob) / 1e6, 2), 'MB')


if __name__ == '__main__':
    main()
