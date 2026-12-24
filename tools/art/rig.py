"""Skeleton maths without Blender: read a rigged GLB, fit its bones to another body, pose it.

The animation clips come from Quaternius' Universal Animation Library (CC0). Their bones keep
their own axes; only bone lengths change, so every clip plays unchanged on the fitted body.
Quaternions are (x, y, z, w) like glTF.
"""
import json
import struct

import numpy as np

COMP = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def norm(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def q_mat(q):
    x, y, z, w = norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def mat_q(m):
    t = np.trace(m)
    if t > 0:
        s = np.sqrt(t + 1) * 2
        q = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4]
    else:
        i = int(np.argmax(np.diag(m)))
        j, k = (i + 1) % 3, (i + 2) % 3
        s = np.sqrt(max(1e-12, 1 + m[i, i] - m[j, j] - m[k, k])) * 2
        q = [0, 0, 0, (m[k, j] - m[j, k]) / s]
        q[i], q[j], q[k] = s / 4, (m[j, i] + m[i, j]) / s, (m[k, i] + m[i, k]) / s
    return norm(q)


def frame(main, side):
    """Right-handed axes whose first column is `main` and whose second leans to `side`."""
    a = norm(main)
    c = norm(np.cross(a, side))
    return np.stack([a, np.cross(c, a), c], 1)


class Glb:
    def __init__(self, path):
        b = open(path, 'rb').read()
        n = struct.unpack('<I', b[12:16])[0]
        self.j = json.loads(b[20:20 + n])
        o = 20 + n
        self.bin = b[o + 8:o + 8 + struct.unpack('<I', b[o:o + 4])[0]]

    def accessor(self, i):
        a = self.j['accessors'][i]
        v = self.j['bufferViews'][a['bufferView']]
        t, w = COMP[a['componentType']], WIDTH[a['type']]
        o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = v.get('byteStride')
        size = np.dtype(t).itemsize * w
        if stride and stride != size:
            raw = np.frombuffer(self.bin, np.uint8, stride * (a['count'] - 1) + size, o)
            raw = np.lib.stride_tricks.as_strided(raw, (a['count'], size), (stride, 1)).copy()
            return np.frombuffer(raw.tobytes(), t).reshape(a['count'], w)
        return np.frombuffer(self.bin, t, a['count'] * w, o).reshape(a['count'], w)


class Skeleton:
    """Joints in parent-first order with local translations and rotations."""

    def __init__(self, glb, drop=()):
        j = glb.j
        self.names, self.parent, self.t, self.q = [], [], [], []
        parent = {c: i for i, n in enumerate(j['nodes']) for c in n.get('children', [])}
        joints = set(j['skins'][0]['joints'])
        order = []

        def walk(i):
            if i in joints and j['nodes'][i]['name'] not in drop:
                order.append(i)
            for c in j['nodes'][i].get('children', []):
                walk(c)
        for r in j['scenes'][0]['nodes']:
            walk(r)
        at = {n: k for k, n in enumerate(order)}
        for i in order:
            n = j['nodes'][i]
            self.names.append(n['name'])
            self.parent.append(at.get(parent.get(i), -1))
            self.t.append(np.array(n.get('translation', [0, 0, 0]), float))
            self.q.append(norm(n.get('rotation', [0, 0, 0, 1])))
        self.index = {n: i for i, n in enumerate(self.names)}

    def world(self, t=None, q=None):
        t, q = t or self.t, q or self.q
        rot, pos = [], []
        for i, p in enumerate(self.parent):
            r = q_mat(q[i])
            if p < 0:
                rot.append(r)
                pos.append(np.array(t[i], float))
            else:
                rot.append(rot[p] @ r)
                pos.append(pos[p] + rot[p] @ t[i])
        return rot, pos

    def set_world_rot(self, rot):
        """Local rotations that give these world rotations."""
        return [mat_q(rot[i] if p < 0 else rot[p].T @ rot[i]) for i, p in enumerate(self.parent)]


class Clip:
    def __init__(self, glb, name):
        a = next(x for x in glb.j['animations'] if x['name'] == name)
        self.name, self.rot, self.pos = name, {}, {}
        self.length = 0
        for c in a['channels']:
            s = a['samplers'][c['sampler']]
            bone = glb.j['nodes'][c['target']['node']]['name']
            t, v = glb.accessor(s['input'])[:, 0], glb.accessor(s['output'])
            self.length = max(self.length, float(t[-1]))
            if c['target']['path'] == 'rotation':
                self.rot[bone] = (t, v.astype(float))
            elif c['target']['path'] == 'translation':
                self.pos[bone] = (t, v.astype(float))

    @staticmethod
    def _at(track, time, quat):
        t, v = track
        k = int(np.clip(np.searchsorted(t, time) - 1, 0, max(0, len(t) - 2)))
        if len(t) == 1:
            return v[0]
        f = float(np.clip((time - t[k]) / max(1e-6, t[k + 1] - t[k]), 0, 1))
        a, b = v[k], v[k + 1]
        if quat:
            if np.dot(a, b) < 0:
                b = -b
            return norm(a * (1 - f) + b * f)
        return a * (1 - f) + b * f

    def pose(self, skel, time, pelvis_scale=1.0, base=None):
        t, q = [x.copy() for x in skel.t], [x.copy() for x in skel.q]
        for i, n in enumerate(skel.names):
            if n in self.rot:
                q[i] = self._at(self.rot[n], time, True)
            if n == 'pelvis' and n in self.pos:
                t[i] = self._at(self.pos[n], time, False) * pelvis_scale
        return t, q


def skin(vertices, joints, weights, skel, bind, t, q):
    """vertices posed: bind = (rot, pos) world of the bind pose, t/q = the pose's locals."""
    rb, pb = bind
    ra, pa = skel.world(t, q)
    out = np.zeros_like(vertices)
    for k in range(joints.shape[1]):
        for b in np.unique(joints[:, k]):
            m = (joints[:, k] == b) & (weights[:, k] > 0)
            if m.any():
                r = ra[b] @ rb[b].T
                out[m] += weights[m, k:k + 1] * ((vertices[m] - pb[b]) @ r.T + pa[b])
    return out
