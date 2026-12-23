"""Builds models/person.glb from MakeHuman assets (CC0).

usage: build_person.py MAKEHUMAN_DATA MPFB2_DATA OUT.glb
  MAKEHUMAN_DATA  the data folder of MakeHuman (clothes, hair, skins)
  MPFB2_DATA      the data folder of MPFB2 (body targets, rig and weights)
"""
import gzip, json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, gaussian_filter, label
from glb import Glb, top4

MH, MP, OUT = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
SHAPE = {  # body targets and how much of each
    'macrodetails/universal-male-young-averagemuscle-averageweight': 0.5, 'macrodetails/universal-male-young-minmuscle-averageweight': 0.5,
    'macrodetails/caucasian-male-young': 0.55, 'macrodetails/african-male-young': 0.15, 'macrodetails/asian-male-young': 0.3,
    'macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions': 0.6,
}

base = np.load(MH / '3dobjs/base.npz')
co = base['coord'].astype(float)
for name, k in SHAPE.items():
    for line in gzip.open(MP / f'targets/{name}.target.gz', 'rt'):
        p = line.split()
        if len(p) == 4 and p[0] != '#':
            co[int(p[0])] += k * np.array(p[1:], float)

blob, starts = b''.join(base['fgstr']) if base['fgstr'].dtype.itemsize > 1 else base['fgstr'].tobytes(), list(base['fgidx'])
groups = [blob[a:b].decode().strip('\0') for a, b in zip(starts, starts[1:] + [len(blob)])]
face_group = base['group']
group_verts = lambda n: np.unique(base['fvert'][face_group == groups.index(n)])


def proxy(path):
    """Fits a MakeHuman proxy (clothes, hair, eyes) onto the shaped body."""
    path = MH / path
    z, scale, rows, hide, part = np.load(path.with_suffix('.npz')), np.ones(3), [], [], None
    for line in open(path.with_suffix('.mhclo')):
        p = line.split()
        if not p or p[0].startswith('#'):
            continue
        if p[0] in ('verts', 'delete_verts'):
            part = p[0]
        elif p[0] in ('x_scale', 'y_scale', 'z_scale'):
            i = 'xyz'.index(p[0][0])
            scale[i] = abs(co[int(p[1])][i] - co[int(p[2])][i]) / float(p[3])
        elif part == 'verts' and p[0].isdigit():
            rows.append([float(v) for v in p] if len(p) >= 9 else [float(p[0])] * 3 + [1, 0, 0, 0, 0, 0])
        elif part == 'delete_verts':
            k = 0
            while k < len(p):
                a = int(p[k])
                if k + 2 < len(p) and p[k + 1] == '-':
                    hide += range(a, int(p[k + 2]) + 1); k += 3
                else:
                    hide.append(a); k += 1
    r = np.array(rows)
    ref, w = r[:, :3].astype(int), r[:, 3:6]
    return z, (co[ref] * w[..., None]).sum(1) + r[:, 6:9] * scale, ref, w, hide


# Skeleton
rig = json.load(open(MP / 'rigs/standard/rig.game_engine.json'))
rig = rig.get('bones', rig)


def joint(h):
    if h['strategy'] == 'CUBE':
        return co[group_verts(h['cube_name'])].mean(0)
    return co[h['vertex_indices'] if 'vertex_indices' in h else [h['vertex_index']]].mean(0)


order = []
while len(order) < len(rig):
    order += [n for n in rig if n not in order and (not rig[n].get('parent') or rig[n]['parent'] in order)]
W = np.zeros((len(co), len(order)))
for n, pairs in json.load(open(MP / 'rigs/standard/weights.game_engine.json'))['weights'].items():
    for v, w in pairs:
        W[int(v), order.index(n)] = w
W[W.sum(1) == 0, order.index('head')] = 1

suit = proxy('clothes/male_casualsuit01/male_casualsuit01')
shoes = proxy('clothes/shoes01/shoes01')
ground = shoes[1][:, 1].min()
unit = lambda p: (p - [0, ground, 0]) * 0.1

g = Glb()
g.skeleton({n: (rig[n].get('parent') or None, unit(joint(rig[n]['head']))) for n in order})


def mend(tri, tuv):
    """Closes small holes (the ripped knee) with a fan of triangles."""
    corner = {}
    for t, u in zip(tri, tuv):
        for i in range(3):
            corner[(t[i], t[(i + 1) % 3])] = u[i]
    follow = {b: (a, corner[(a, b)]) for a, b in corner if (b, a) not in corner}  # walk the rim backwards
    nt, nu = [], []
    while follow:
        start = v = next(iter(follow)); loop = []
        while v in follow:
            w, u = follow.pop(v); loop.append((w, u)); v = w
        if v == start and 3 <= len(loop) < 40:
            for a, b in zip(loop[1:], loop[2:]):
                nt.append([loop[0][0], a[0], b[0]]); nu.append([loop[0][1], a[1], b[1]])
            print('  closed a hole with', len(loop), 'edges')
    return (np.r_[tri, nt].astype(int), np.r_[tuv, nu].astype(int)) if nt else (tri, tuv)


def add(name, z, pos, w, mat, keep=None, see_through=None):
    fv, ft = z['fvert'].astype(int), z['fuvs'].astype(int)
    if keep is not None:
        fv, ft = fv[keep], ft[keep]
    # smooth normals come from the welded mesh, then vertices split along texture seams
    from glb import normals
    tri = np.r_[fv[:, [0, 1, 2]], fv[:, [0, 2, 3]]]
    tuv = np.r_[ft[:, [0, 1, 2]], ft[:, [0, 2, 3]]]
    ok = (tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])
    if see_through is not None:  # drop the clear cornea shell that would hide the iris
        c = z['texco'][tuv].mean(1)
        h = see_through.shape[0]
        ok &= see_through[np.clip(((1 - c[:, 1]) * h).astype(int), 0, h - 1), np.clip((c[:, 0] * h).astype(int), 0, h - 1)] > 128
    tri, tuv = tri[ok], tuv[ok]
    if name == 'suit':
        tri, tuv = mend(tri, tuv)
    pos = unit(pos)
    nor = normals(pos, tri)
    pair, inv = np.unique(np.c_[tri.reshape(-1), tuv.reshape(-1)], axis=0, return_inverse=True)
    uv = z['texco'][pair[:, 1]].copy()
    uv[:, 1] = 1 - uv[:, 1]
    j, k = top4(w[pair[:, 0]])
    g.mesh(name, pos[pair[:, 0]], inv.reshape(-1, 3), mat, j, k, nor[pair[:, 0]], uv)
    print(f'{name}: {len(pair)} vertices, {len(tri)} triangles')


img = lambda p, size, mode='RGB': Image.open(MH / p).convert(mode).resize((size, size), Image.LANCZOS)

skin = np.asarray(img('skins/textures/young_lightskinned_male_diffuse.png', 2048)).astype(float) / 255
skin = np.clip(skin ** 1.1 * [0.74, 0.70, 0.69], 0, 1)
skin = g.image(Image.fromarray((skin * 255).astype(np.uint8)), quality=82)
hidden = np.zeros(len(co), bool)
hidden[suit[4] + shoes[4]] = True
body = (face_group == groups.index('body')) & ~hidden[base['fvert'].astype(int)].all(1)
# Skin under the open collar stays, pushed in a little so it cannot poke through the shirt
from glb import normals
fv = base['fvert'].astype(int)
inward = co - normals(co, np.r_[fv[:, [0, 1, 2]], fv[:, [0, 2, 3]]]) * np.where(hidden, 0.06, 0)[:, None]
height, bodyface = unit(co)[:, 1], face_group == groups.index('body')
chest = bodyface & (height[fv].mean(1) > 1.30) & (np.abs(co[fv][..., 0].mean(1)) < 1.0)
add('skin', base, inward, W, g.material('skin', skin, rough=0.52), body | chest)
# Dark lining behind the worn patches of the jeans
legs = bodyface & hidden[fv].all(1) & (height[fv].mean(1) < 0.95)
add('lining', base, inward, W, g.material('lining', color=(0.03, 0.035, 0.05), rough=0.95), legs)

for name, path, tex, size, opts in [
    ('suit', 'clothes/male_casualsuit01/male_casualsuit01', '_diffuse.png', 2048, dict(rough=0.86, double=True)),
    ('shoes', 'clothes/shoes01/shoes01', '_diffuse.png', 512, dict(rough=0.45)),
    ('hair', 'hair/short01/short01', '_diffuse.png', 1024, dict(rough=0.5, alpha='MASK', double=True, color=(0.09, 0.07, 0.06))),
    ('brows', 'eyebrows/eyebrow001/eyebrow001', '.png', 512, dict(rough=0.8, alpha='BLEND', color=(0.25, 0.2, 0.18))),
    ('lashes', 'eyelashes/eyelashes01/eyelashes01', '.png', 512, dict(rough=0.8, alpha='BLEND', double=True)),
    ('eyes', 'eyes/high-poly/high-poly', None, 512, dict(rough=0.08)),
]:
    z, pos, ref, w, _ = proxy(path)
    alpha = 'alpha' in opts
    pic = img('eyes/materials/brown_eye.png' if name == 'eyes' else path + tex, size, 'RGBA')
    a = np.array(pic)
    clear = a[..., 3].copy()
    if alpha:  # carry colour into the transparent pixels, so edges get no pale halo
        solid = clear > 200
        a[~solid, :3] = np.median(a[solid][:, :3], 0)
    if name == 'suit':  # darken the large pale rips in the jeans, but not the shirt buttons
        blobs, _ = label(a[..., :3].min(-1) > 100)
        big = np.isin(blobs, np.nonzero(np.bincount(blobs.ravel())[1:] > 150)[0] + 1)
        k = gaussian_filter(binary_dilation(big, iterations=5).astype(float), 3)[..., None]
        a[..., :3] = a[..., :3] * (1 - k) + np.array([50, 53, 60]) * k
    pic = Image.fromarray(a if alpha else a[..., :3])
    t = g.image(pic, quality=82, **(dict(exact=True) if alpha else {}))
    nrm = MH / (path + '_normal.png')
    n = g.image(img(path + '_normal.png', 1024), quality=85) if name in ('suit', 'shoes') and nrm.exists() else None
    weights = (W[ref] * w[..., None]).sum(1)
    if name in ('hair', 'brows', 'lashes', 'eyes'):
        weights = np.zeros((len(pos), len(order))); weights[:, order.index('head')] = 1
    low = unit(pos)[z['fvert'].astype(int)][..., 1].max(1) < 0.13 if name == 'shoes' else None  # no socks through the jeans
    add(name, z, pos, np.clip(weights, 0, None), g.material(name, t, n, **opts), keep=low, see_through=clear if name == 'eyes' else None)
g.save(OUT)
