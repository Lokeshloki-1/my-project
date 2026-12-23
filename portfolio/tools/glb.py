"""Minimal writer for skinned GLB files."""
import io, json, struct
import numpy as np


def normals(pos, tri):
    n = np.zeros_like(pos)
    f = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
    for i in range(3):
        np.add.at(n, tri[:, i], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def top4(w):
    """Dense (vertices, bones) weights -> 4 joints and weights per vertex."""
    j = np.argsort(-w, axis=1)[:, :4]
    v = np.take_along_axis(w, j, 1)
    return j.astype(np.uint8), (v / np.maximum(v.sum(1, keepdims=True), 1e-9)).astype(np.float32)


class Glb:
    def __init__(self):
        self.bin = b''
        self.g = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], skins=[],
                      materials=[], textures=[], images=[], accessors=[], bufferViews=[])

    def view(self, data, target=None):
        self.bin += b'\0' * (-len(self.bin) % 4)
        v = dict(buffer=0, byteOffset=len(self.bin), byteLength=len(data))
        if target:
            v['target'] = target
        self.bin += data
        self.g['bufferViews'].append(v)
        return len(self.g['bufferViews']) - 1

    def accessor(self, a, kind, target=None, normalized=False, bounds=False):
        ct = {'float32': 5126, 'uint32': 5125, 'uint16': 5123, 'uint8': 5121, 'int8': 5120, 'int16': 5122}[a.dtype.name]
        acc = dict(bufferView=self.view(a.tobytes(), target), componentType=ct, count=len(a), type=kind)
        if normalized:
            acc['normalized'] = True
        if bounds:
            acc['min'], acc['max'] = a.min(0).tolist(), a.max(0).tolist()
        self.g['accessors'].append(acc)
        return len(self.g['accessors']) - 1

    def image(self, img, **opts):
        b = io.BytesIO()
        img.save(b, 'WEBP', method=6, **opts)
        self.g['images'].append(dict(bufferView=self.view(b.getvalue()), mimeType='image/webp'))
        self.g['textures'].append(dict(extensions=dict(EXT_texture_webp=dict(source=len(self.g['images']) - 1))))
        self.g['extensionsUsed'] = self.g['extensionsRequired'] = ['EXT_texture_webp']
        return dict(index=len(self.g['textures']) - 1)

    def material(self, name, tex=None, normal=None, color=(1, 1, 1), rough=0.6, alpha='OPAQUE', double=False):
        m = dict(name=name, alphaMode=alpha, doubleSided=double,
                 pbrMetallicRoughness=dict(baseColorFactor=[*color, 1], metallicFactor=0, roughnessFactor=rough))
        if tex:
            m['pbrMetallicRoughness']['baseColorTexture'] = tex
        if normal:
            m['normalTexture'] = normal
        self.g['materials'].append(m)
        return len(self.g['materials']) - 1

    def skeleton(self, bones):
        """bones: ordered {name: (parent or None, head position)}. Bones carry no rest rotation."""
        base, names = len(self.g['nodes']), list(bones)
        for n in names:
            p, h = bones[n]
            t = np.subtract(h, bones[p][1]) if p else np.array(h)
            kids = [base + names.index(c) for c in names if bones[c][0] == n]
            self.g['nodes'].append(dict(name=n, translation=[float(v) for v in t], **(dict(children=kids) if kids else {})))
        ibm = np.tile(np.eye(4, dtype=np.float32), (len(names), 1, 1))
        for i, n in enumerate(names):
            ibm[i, 3, :3] = -np.array(bones[n][1])  # column-major
        self.g['skins'].append(dict(joints=[base + i for i in range(len(names))], inverseBindMatrices=self.accessor(ibm.reshape(-1, 16), 'MAT4')))
        self.g['scenes'][0]['nodes'] += [base + i for i, n in enumerate(names) if bones[n][0] is None]

    def mesh(self, name, pos, tri, mat, joints, weights, nor=None, uv=None, color=None):
        nor = normals(pos, tri) if nor is None else nor
        w = np.round(weights * 255).astype(np.int32)
        w[:, 0] += 255 - w.sum(1)  # must add up exactly
        at = dict(POSITION=self.accessor(pos.astype(np.float32), 'VEC3', 34962, bounds=True),
                  NORMAL=self.accessor(np.c_[np.round(nor * 127), np.zeros(len(nor))].astype(np.int8), 'VEC4', 34962, True),
                  JOINTS_0=self.accessor(joints, 'VEC4', 34962), WEIGHTS_0=self.accessor(w.astype(np.uint8), 'VEC4', 34962, True))
        # three-component bytes, padded to four
        a = self.g['accessors'][at['NORMAL']]
        a['type'] = 'VEC3'
        self.g['bufferViews'][a['bufferView']]['byteStride'] = 4
        if uv is not None:
            at['TEXCOORD_0'] = self.accessor(uv.astype(np.float32), 'VEC2', 34962)
        if color is not None:
            at['COLOR_0'] = self.accessor(np.c_[np.clip(color, 0, 1) * 255, np.full(len(color), 255)].astype(np.uint8), 'VEC4', 34962, True)
        idx = tri.astype(np.uint16 if len(pos) < 65535 else np.uint32).reshape(-1)
        prim = dict(attributes=at, indices=self.accessor(idx, 'SCALAR', 34963), material=mat)
        self.g['meshes'].append(dict(name=name, primitives=[prim]))
        self.g['nodes'].append(dict(name=name, mesh=len(self.g['meshes']) - 1, skin=0))
        self.g['scenes'][0]['nodes'].append(len(self.g['nodes']) - 1)

    def save(self, path):
        self.bin += b'\0' * (-len(self.bin) % 4)
        g = {k: v for k, v in self.g.items() if v != []}
        g['buffers'] = [dict(byteLength=len(self.bin))]
        j = json.dumps(g, separators=(',', ':')).encode()
        j += b' ' * (-len(j) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(self.bin)))
            f.write(struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(self.bin), b'BIN\0') + self.bin)
        print(path, round((28 + len(j) + len(self.bin)) / 1e6, 2), 'MB')
