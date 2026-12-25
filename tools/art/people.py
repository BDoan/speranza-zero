"""The figure on which everything people wear is made: a MakeHuman body with the bones of the animation library.

`folk.py` makes bodies and clothes on it, `gear.py` helmets, vests and backpacks, `moves.py` its movements.
Sources, all CC0: MakeHuman (body, clothes, photos) and Quaternius' Universal Animation Library (movement).
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

import bl
from body import LEAVES, fit_skeleton, map_weights, top_weights
from kit import Kit
from makehuman import Human
from rig import Glb, Skeleton, skin


def human(root):
    h = Human(root)
    for n, a in (('macrodetails/caucasian-male-young', 1),
                 ('macrodetails/universal-male-young-averagemuscle-averageweight', .45),
                 ('macrodetails/universal-male-young-maxmuscle-averageweight', .55),
                 ('macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions', .5)):
        h.target(n, a)
    return h


class Figure:
    """Clothes and skin as kit parts, with skin weights remembered per vertex."""

    def __init__(self, root, quat):
        self.root, self.tex = root, root + '/textures/'
        self.h = human(root)
        self.floor = self.h.pos[:13380, 1].min()
        self.glb = Glb(quat + '/animation-library-1/UAL1_Standard.glb')
        self.glb2 = Glb(quat + '/animation-library-2/UAL2_Standard.glb')
        self.skel = Skeleton(self.glb, LEAVES)
        self.bind, self.ratio = fit_skeleton(self.skel, self.h)
        self.catalog = json.load(open(root + '/catalog.json'))
        self.kit = Kit()
        self.source = []       # (points, joints, weights) that gear can copy from
        self.hidden = np.zeros(len(self.h.pos), bool)

    def metres(self, p):
        return (p - [0, self.floor, 0]) * .1

    def at(self, joint):
        p = self.bind[1][self.skel.index[joint]]
        return Vector((p[0], -p[2], p[1]))

    def _part(self, name, pos, faces, fuv, uvs, mats, face_mats, jw, node):
        ob = bl.mesh(name, pos, faces, mats, face_mats, uvs, fuv)
        store(ob, *jw)
        ob['node'], ob['bone'] = node, '*'
        self.kit.parts.append(ob)
        v = np.stack([pos[:, 0], -pos[:, 2], pos[:, 1]], 1)
        used = np.unique([i for f in faces for i in f])
        self.source.append((v[used], jw[0][used], jw[1][used]))
        return ob

    def wear(self, kind, ident, mats, pick, node='body', push=0.0):
        """pick(face centre, uv centre) -> index into mats."""
        c = next(q for q in self.catalog[kind] if q['id'] == ident)
        f = self.h.fit(f"{self.root}/{c['file']}")
        self.hidden[f['delete']] = True
        pos = self.metres(f['pos'])
        fm = [pick(pos[list(q)].mean(0), f['uvs'][list(u)].mean(0)) for q, u in zip(f['faces'], f['face_uvs'])]
        jw = map_weights(self.h, self.skel, f['refs'], f['weights'])
        return self._part(ident, pos, f['faces'], f['face_uvs'], f['uvs'], mats, fm, jw, node)

    def bare(self, mats, pick, keep=lambda c, b: True, node='body', push=None):
        """The body's own skin where no clothes hide it. pick gets the face centre and its main bone."""
        h = self.h
        jw = map_weights(h, self.skel)
        pos = self.metres(h.pos)
        F, U, M = [], [], []
        for f, u in zip(h.faces, h.face_uvs):
            if f.max() >= 13380 or self.hidden[f].any():
                continue
            c = pos[f].mean(0)
            bone = self.skel.names[int(np.bincount(jw[0][f, 0]).argmax())]
            if not keep(c, bone):
                continue
            F.append(tuple(int(x) for x in f))
            U.append(tuple(int(x) for x in u))
            M.append(pick(c, bone))
        ob = self._part('skin', pos, F, U, h.uvs, mats, M, jw, node)
        if push:
            n = np.zeros(len(ob.data.vertices) * 3)
            ob.data.vertices.foreach_get('normal', n)
            n = n.reshape(-1, 3)
            for v, q in zip(ob.data.vertices, n):
                v.co += Vector(q) * push
        return ob

    def finish_weights(self):
        """Gear moves with one bone, or with the cloth beneath it."""
        pts = np.concatenate([s[0] for s in self.source])
        J = np.concatenate([s[1] for s in self.source])
        W = np.concatenate([s[2] for s in self.source])
        kd = KDTree(len(pts))
        for i, p in enumerate(pts):
            kd.insert(p, i)
        kd.balance()
        nb = len(self.skel.names)
        for ob in self.kit.parts:
            if ob['bone'] == '*':
                continue
            n = len(ob.data.vertices)
            if ob['bone']:
                j = np.zeros((n, 4), int)
                j[:, 0] = self.skel.index[ob['bone']]
                w = np.zeros((n, 4))
                w[:, 0] = 1
            else:
                full = np.zeros((n, nb))
                for k, v in enumerate(ob.data.vertices):
                    for _, i, d in kd.find_n(v.co, 6):
                        full[k][J[i]] += W[i] / (d + .004) ** 2
                j, w = top_weights(full)
            store(ob, j, w)


def store(ob, j, w):
    for name, a in (('jo', j), ('we', w)):
        at = ob.data.attributes.new(name, 'FLOAT_COLOR', 'POINT')
        at.data.foreach_set('color', np.asarray(a, np.float32)[:len(ob.data.vertices)].ravel())


def read(ob):
    n = len(ob.data.vertices)
    out = []
    for name in ('jo', 'we'):
        a = np.zeros(n * 4, np.float32)
        ob.data.attributes[name].data.foreach_get('color', a)
        out.append(a.reshape(n, 4))
    return out[0].round().astype(int), out[1]


def trunk_tree(obs, arms):
    vs, fs = [], []
    for ob in obs:
        o = len(vs)
        j, _ = read(ob)
        vs += [v.co.copy() for v in ob.data.vertices]
        fs += [[o + i for i in p.vertices] for p in ob.data.polygons if not any(int(j[i, 0]) in arms for i in p.vertices)]
    return BVHTree.FromPolygons(vs, fs)
