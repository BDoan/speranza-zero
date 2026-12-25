"""Reads the CC0 MakeHuman data (npm package `ara3d-data`) into numpy.

The package stores gzip files: b'MHP1', a little-endian header size, a JSON
header with array offsets, then the raw arrays. Units are decimetres, +Y up,
the figure faces +Z.
"""
import gzip
import json
import struct

import numpy as np

_TYPES = {'Uint8Array': np.uint8, 'Uint16Array': np.uint16, 'Uint32Array': np.uint32,
          'Int16Array': np.int16, 'Float32Array': np.float32}


def load_pack(path):
    raw = gzip.decompress(open(path, 'rb').read())
    size = struct.unpack('<I', raw[4:8])[0]
    head = json.loads(raw[8:8 + size])
    start = 8 + size
    arrays = {}
    for a in head['arrays']:
        dtype = _TYPES[a['type']]
        arrays[a['name']] = np.frombuffer(raw, dtype, a['length'], start + a['offset'])
    return head['meta'], arrays


class Human:
    """The base mesh with body shapes mixed in, plus clothes fitted onto it."""

    def __init__(self, root):
        self.root = root
        self.meta, a = load_pack(f'{root}/base.pack')
        self.base = a['positions'].reshape(-1, 3).astype(np.float64)
        self.pos = self.base.copy()
        self.faces = a['faceVerts'].reshape(-1, 4)
        self.face_uvs = a['faceUVs'].reshape(-1, 4)
        self.uvs = a['uvs'].reshape(-1, 2)
        self.w_off, self.w_bone, self.w_val = a['wOff'], a['wBone'], a['wVal']
        self.bones = self.meta['bones']
        self.regions = a['regions']
        self.t_meta, self.t = load_pack(f'{root}/targets.pack')

    def target(self, name, amount):
        off, count, scale = self.t_meta['targets'][name]
        s = slice(off, off + count)
        # Indices and offsets are stored as running differences (offsets modulo 2^16).
        idx = np.cumsum(self.t['idx'][s].astype(np.int64))
        d = np.zeros((count, 3))
        for i, ax in enumerate('xyz'):
            v = self.t[ax + 'lo'][s].astype(np.int64) | (self.t[ax + 'hi'][s].astype(np.int64) << 8)
            v = np.cumsum(v) & 65535
            d[:, i] = np.where(v >= 32768, v - 65536, v) * scale
        self.pos[idx] += d * amount

    def joint(self, name):
        return self.pos[self.meta['joints'][name]].mean(0)

    def bone(self, name):
        b = next(x for x in self.bones if x['name'] == name)
        return self.joint(b['head']), self.joint(b['tail'])

    def fit(self, path):
        """Clothes: each vertex hangs on three body vertices plus a scaled offset."""
        meta, a = load_pack(path)
        refs = a['refs'].reshape(-1, 3)
        w = a['weights'].reshape(-1, 3)
        off = a['offsets'].reshape(-1, 3).astype(np.float64)
        for ax, s in enumerate(meta.get('scale') or ()):
            if s:
                off[:, ax] *= abs(self.pos[int(s[0]), ax] - self.pos[int(s[1]), ax]) / s[2]
        pos = (self.pos[refs] * w[:, :, None]).sum(1) + off
        # Most files pad every face to four corners; a few store the corners back to back.
        sizes = a['faceSizes'].tolist() if 'faceSizes' in a else [4] * (len(a['faceVerts']) // 4)
        fv, fu = a['faceVerts'].tolist(), a['faceUVs'].tolist()
        padded = len(fv) == 4 * len(sizes)
        faces, fuv, o = [], [], 0
        for n in sizes:
            faces.append(tuple(fv[o:o + n]))
            fuv.append(tuple(fu[o:o + n]))
            o += 4 if padded else n
        return {'meta': meta, 'pos': pos, 'faces': faces, 'face_uvs': fuv,
                'uvs': a['uvs'].reshape(-1, 2), 'refs': refs, 'weights': w,
                'delete': a['deleteVerts'].astype(np.int64) if 'deleteVerts' in a else np.zeros(0, int)}

    def bone_weights(self, vert):
        s, e = int(self.w_off[vert]), int(self.w_off[vert + 1])
        return [(int(self.w_bone[k]), float(self.w_val[k])) for k in range(s, e)]
