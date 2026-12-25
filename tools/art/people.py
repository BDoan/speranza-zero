"""The people of Last Lift Out: a realistic body in a field jacket and climbing gear.

    python -I people.py <ara3d-data assets> <quaternius folder> <out folder> [preview.jpg]

Sources, all CC0: MakeHuman (body, jacket, trousers, boots and their photos) and Quaternius'
Universal Animation Library (movement). The climbing gear is modelled here.
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

import bl
from body import LEAVES, fit_skeleton, map_weights, top_weights
from gltf_out import Out, geometry
from kit import (Kit, SURFACES, bake, cloth, finish, glow, join, lens, pack_maps, paint, srgb, surface_tree, unwrap, xf)
from makehuman import Human
from rig import Clip, Glb, Skeleton, skin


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


def surfaces(tex):
    s = {}
    s['jacket'] = cloth('jacket', '#c9c4b8', tex=tex + 'outfit_male_casualsuit05_dye.jpg', gain=1.15, gamma=1.3,
                        normal=tex + 'outfit_male_casualsuit05_normal.jpg', fold=.35, mask=(1, 0, 0), grime=.4)
    s['shirt'] = cloth('shirt', '#6b6255', fold=.4, grime=.6)
    s['trousers'] = cloth('trousers', '#6d6656', tex=tex + 'outfit_male_casualsuit05_dye.jpg', gain=.95, gamma=1.6,
                          normal=tex + 'outfit_male_casualsuit05_normal.jpg', dirt_low=.75, grime=.5, vary=.25)
    s['boots'] = cloth('boots', '#c9b49a', .7, tex=tex + 'outfit_shoes02.jpg', keep_color=True, dirt_low=.16, grime=.4)
    s['knit'] = cloth('knit', '#33302c', .95, weave=.6, fold=.15, grime=.2)
    s['glove'] = cloth('glove', '#3b342c', .72, fold=.3, vary=.35)
    s['palm'] = cloth('palm', '#6e4a2c', .66, fold=.2, vary=.35)
    s['pack'] = cloth('pack', '#c8c0b0', .9, fold=.55, weave=.4, mask=(0, 1, 0), grime=.6, vary=.25)
    s['scarf'] = cloth('scarf', '#c9c2b6', .95, fold=.9, weave=.4, mask=(0, 0, 1), grime=.35)
    s['roll'] = cloth('roll', '#7a7666', .95, fold=.9, weave=.5, vary=.3)
    s['strap'] = cloth('strap', '#2d2a25', .85, weave=.8, vary=.3)
    s['leather'] = cloth('leather', '#6b4325', .58, fold=.3, vary=.45, grime=.6)
    s['rope'] = cloth('rope', '#e8782a', .85, weave=1.0, vary=.4, grime=.5)
    s['pouch'] = cloth('pouch', '#5a5444', .88, fold=.5, weave=.5, vary=.25)
    s['shell'] = paint('shell', '#d9d3c5', .42, chips=.45, under='#4b4a47', under_metal=.1, under_rough=.7, edge=.004,
                       grime=.5, bevel=.003, scale=9, mask=(0, 0, 1))
    s['steel'] = paint('steel', '#8b8a86', .38, .95, chips=0, vary=.35, grime=.55, bevel=.002, scale=14)
    s['dark'] = paint('dark', '#2a2b2c', .55, .25, chips=.35, under='#77736c', edge=.003, grime=.35, bevel=.002, scale=12)
    s['pad'] = paint('pad', '#45433c', .6, 0, chips=.5, under='#817a6b', under_metal=0, edge=.005, grime=.5, bevel=.004,
                     scale=10)
    s['orange'] = paint('orange', '#d9641e', .5, 0, chips=.4, under='#8c8375', edge=.004, grime=.4, bevel=.003, scale=10)
    s['lens'] = lens('lens', '#b5561b', .07)
    s['lamp'] = glow('lamp', '#ffe2ad')
    s['screen'] = glow('screen', '#5fd8c4')
    return s


def dress(fig, s):
    """The clothes, then the gear in named pieces that the game can switch on and off."""
    # In the outfit's texture the jeans fill the lower left, the striped shirt the red strips.

    def pick(c, uv):
        u, v = uv[0], 1 - uv[1]
        if u < .60 and v > .57:
            return 1
        if (.57 < u < .69 and v < .33) or (u > .82 and .25 < v < .58) or (u < .21 and v < .25 and not (.17 < u and v > .10)):
            return 2
        if .60 < u < .80 and .56 < v < .63:
            return 2
        return 0
    fig.wear('outfits', 'male_casualsuit05', [s['jacket'], s['trousers'], s['shirt']], pick)
    fig.wear('shoes', 'shoes02', [s['boots']], lambda c, uv: 0)
    fig.bare([s['glove'], s['knit'], s['palm']],
             lambda c, b: 1 if b in ('Head', 'neck_01', 'spine_03', 'clavicle_l', 'clavicle_r') else 0, push=.0025)

    k = fig.kit
    base = list(k.parts)
    skin_tree = surface_tree(base)
    J = fig.at
    # Straps go round the trunk and legs, never round the hanging arms.
    arms = {i for i, n in enumerate(fig.skel.names) if n[:8] in ('upperarm', 'lowerarm') or n.split('_')[0] in
            ('hand', 'thumb', 'index', 'middle', 'ring', 'pinky')}
    trunk = trunk_tree(base, arms)

    def ray(o, d):
        p, n, _, _ = trunk.ray_cast(Vector(o), Vector(d).normalized(), 3)
        return (p, n) if p is not None else (Vector(o) + Vector(d) * .5, -Vector(d))

    def around(a, z, axis=(0, 0), r=.9):
        """The surface at azimuth a (0 = front, 90 = the figure's left) and height z."""
        d = Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0))
        return ray(Vector((axis[0], axis[1], z)) + d * r, -d)

    def smooth(pts, times=2):
        for _ in range(times):
            pts = [pts[0]] + [(a + b * 2 + c) / 4 for a, b, c in zip(pts, pts[1:], pts[2:])] + [pts[-1]]
        return pts

    def wrap(ctrl, width, thick, mat, axis=(0, 0), closed=False, n=8, lift=.002, r=.9, node=None, bone=None):
        """A strap through (azimuth, height) points."""
        c = ctrl + ([(ctrl[0][0] + 360, ctrl[0][1])] if closed else [])
        ps, ns = [], []
        for (a0, z0), (a1, z1) in zip(c, c[1:]):
            m = max(2, int(abs(a1 - a0) / 360 * 40) + int(abs(z1 - z0) * n * 2))
            for i in range(m):
                f = i / m
                p, q = around(a0 + (a1 - a0) * f, z0 + (z1 - z0) * f, axis, r)
                ps.append(p)
                ns.append(Vector((q.x, q.y, q.z * .3)))
        if not closed:
            p, q = around(*c[-1], axis, r)
            ps.append(p)
            ns.append(q)
        else:
            ps2 = ps + ps + ps
            flat = smooth(ps2, 3)[len(ps):2 * len(ps)]
            # Smoothing pulls a belt into the body: never closer to the middle than the cloth.
            c0 = Vector((axis[0], axis[1], 0))
            for i, (a, b) in enumerate(zip(flat, ps)):
                da, db = Vector((a.x, a.y, 0)) - c0, Vector((b.x, b.y, 0)) - c0
                if da.length < db.length:
                    flat[i] = Vector((c0.x, c0.y, a.z)) + da.normalized() * db.length
            ps = smooth(flat + flat + flat, 1)[len(ps):2 * len(ps)]
        k.ribbon(smooth(ps) if not closed else ps, ns, width, thick, closed=closed, lift=lift, mat=mat, node=node, bone=bone)

    def over(x_front, x_back, f0, f1, width, thick, mat, lift=.004, node=None, zc=1.33, yc=.02, n=22):
        """A strap over the shoulder. Angles: 0 = chest height at the front, 90 = up, 180 = back."""
        ps, ns = [], []
        for i in range(n + 1):
            t = i / n
            a = math.radians(f0 + (f1 - f0) * t)
            x = x_front + (x_back - x_front) * t
            d = Vector((0, -math.cos(a), math.sin(a)))
            p, q = ray(Vector((x, yc, zc)) + d * .8, -d)
            ps.append(p)
            ns.append(q)
        k.ribbon(smooth(ps, 4), smooth([Vector(q) for q in ns], 4), width, thick, lift=lift, mat=mat, node=node)
        return ps

    def stick(a, z, out=0.0, axis=(0, 0), tilt=0):
        """A frame on the surface: +Z outward, +Y up."""
        p, q = around(a, z, axis)
        q = Vector((q.x, q.y, q.z * .35)).normalized()
        up = Vector((0, 0, 1))
        x = up.cross(q).normalized()
        y = q.cross(x)
        m = Matrix((x, y, q)).transposed().to_4x4()
        return Matrix.Translation(p + q * out) @ m @ Matrix.Rotation(math.radians(tilt), 4, 'Z')

    head = J('Head')
    eye = fig.metres(np.array([fig.h.bone('eye.L')[0]]))[0]
    hc = Vector((0, head.y - .015, float(eye[1]) + .012))

    # ---- helmet: a climbing helmet with a lamp
    k.node, k.bone = 'helmet', 'Head'
    dome = Matrix.Translation(hc + Vector((0, .014, .044))) @ Matrix.Rotation(math.radians(9), 4, 'X') @ Matrix.Diagonal((.106, .126, .100, 1))
    k.ball(1, 36, 14, m=dome, cut=(-14, 90), mat=s['shell'])
    k.ball(.965, 30, 8, m=dome, cut=(-15, 60), mat=s['dark'])
    rim = []
    for i in range(48):
        a = 2 * math.pi * i / 48
        rim.append(dome @ Vector((math.cos(a) * .985, math.sin(a) * .985, -.235)))
    k.tube(rim, .0075, 8, closed=True, mat=s['dark'])
    for x in (-.42, 0, .42):
        ridge = []
        for i in range(15):
            a = math.radians(26 + 118 * i / 14)
            q = Vector((x * (1 - .25 * abs(math.cos(a))), -math.cos(a) * math.sqrt(1 - x * x), math.sin(a) * math.sqrt(1 - x * x)))
            ridge.append(dome @ (q * 1.0))
        k.tube(ridge, [.004 + .009 * math.sin(math.pi * i / 14) for i in range(15)], 8, flat=.7, mat=s['shell'])
    for sx in (-1, 1):
        for a in (52, 78, 104):
            r = math.radians(a)
            x = .68 * sx
            q = Vector((x, -math.cos(r) * math.sqrt(1 - x * x), math.sin(r) * math.sqrt(1 - x * x)))
            p = dome @ q
            m = Matrix.Translation(p) @ (p - hc).to_track_quat('Z', 'Y').to_matrix().to_4x4()
            k.box((.014, .034, .006), .003, 1, m=m, mat=s['dark'])
        k.ribbon([dome @ Vector((.985 * sx, -.10, -.2)), hc + Vector((.093 * sx, -.018, -.05)), hc + Vector((.072 * sx, -.045, -.115)),
                  hc + Vector((.02 * sx, -.075, -.142))],
                 [Vector((sx, 0, 0)), Vector((sx, 0, 0)), Vector((sx, -.5, -.3)), Vector((0, -.6, -1))], .014, .003, mat=s['strap'])
    band = [dome @ Vector((math.cos(2 * math.pi * i / 40) * 1.0, math.sin(2 * math.pi * i / 40) * 1.0, .02 - .13 * math.sin(2 * math.pi * i / 40))) for i in range(40)]
    k.ribbon(band, [(p - hc) for p in band], .017, .003, closed=True, mat=s['strap'])
    lamp = Matrix.Translation(hc + Vector((0, -.121, .066))) @ Matrix.Rotation(math.radians(98), 4, 'X')
    k.box((.062, .040, .022), .008, 2, m=lamp, mat=s['dark'])
    k.cyl(.0205, .016, seg=20, m=lamp @ Matrix.Translation((0, 0, .014)), mat=s['steel'])
    k.cyl(.0165, .004, seg=18, m=lamp @ Matrix.Translation((0, 0, .0225)), mat=s['lamp'])

    # ---- hood: soft shell for the others
    k.node, k.bone = 'hood', 'Head'
    hood = Matrix.Translation(hc + Vector((0, .018, .0))) @ Matrix.Diagonal((.108, .130, .122, 1))
    secs = []
    for i in range(15):
        lat = math.radians(-62 + 152 * i / 14)
        ring = []
        for j in range(33):
            a = math.radians(-152 + 304 * j / 32)
            r = math.cos(lat) * (1 + .03 * math.sin(a * 5 + i)) + (.12 if i < 2 else 0)
            y = math.cos(a) * r
            ring.append(hood @ Vector((math.sin(a) * r, y - (.16 * max(0, -y) if lat > 0 else 0), math.sin(lat))))
        secs.append(ring)
    k.loft(secs, closed=False, cap=False, mat=s['scarf'])
    edge = [r[0] for r in secs] + [r[-1] for r in secs[::-1]]
    k.tube(edge, .011, 8, mat=s['scarf'])

    # ---- goggles
    k.node = 'goggles'
    for sx in (-1, 1):
        g = Matrix.Translation(hc + Vector((.0335 * sx, -.098, .004))) @ Matrix.Rotation(math.radians(90), 4, 'X') @ Matrix.Rotation(math.radians(-13 * sx), 4, 'Y')
        k.cyl(.0315, .026, r2=.029, bevel=.004, seg=24, m=g, mat=s['dark'])
        k.torus(.0265, .0035, 24, 8, m=g @ Matrix.Translation((0, 0, .013)), mat=s['steel'])
        k.ball(.030, 20, 5, m=g @ Matrix.Translation((0, 0, -.011)), cut=(52, 90), mat=s['lens'])
        k.prism([(-.03, -.018), (.022, -.024), (.022, .022), (-.03, .016)], .005, .002, m=Matrix.Translation(hc + Vector((.066 * sx, -.071, .003))) @ Matrix.Rotation(math.radians(22 * sx), 4, 'Z'), mat=s['leather'])
    k.box((.016, .014, .010), .003, 1, m=Matrix.Translation(hc + Vector((0, -.107, .006))), mat=s['dark'])
    st = [hc + Vector((math.cos(2 * math.pi * i / 36) * .0885, math.sin(2 * math.pi * i / 36) * .102 + .008, .006 + .01 * math.sin(2 * math.pi * i / 36))) for i in range(36)]
    k.ribbon(st, [(p - hc) for p in st], .024, .004, closed=True, mat=s['strap'])

    # ---- breathing mask
    k.node = 'mask'
    mk = hc + Vector((0, -.082, -.066))
    k.ball(1, 24, 12, m=Matrix.Translation(mk) @ Matrix.Diagonal((.046, .038, .040, 1)), mat=s['dark'])
    for sx in (-1, 1):
        c = Matrix.Translation(mk + Vector((.040 * sx, -.018, -.010))) @ Matrix.Rotation(math.radians(90), 4, 'X') @ Matrix.Rotation(math.radians(38 * sx), 4, 'Y')
        k.cyl(.0235, .026, bevel=.004, seg=22, m=c @ Matrix.Translation((0, 0, .012)), mat=s['orange'])
        k.cyl(.0195, .006, bevel=.002, seg=22, m=c @ Matrix.Translation((0, 0, .027)), mat=s['dark'])
    k.cyl(.0145, .014, bevel=.003, seg=16, m=Matrix.Translation(mk + Vector((0, -.036, .004))) @ Matrix.Rotation(math.radians(90), 4, 'X'), mat=s['steel'])
    k.torus(1, .06, 32, 6, m=Matrix.Translation(hc + Vector((0, .004, -.055))) @ Matrix.Rotation(math.radians(-14), 4, 'X') @ Matrix.Diagonal((.079, .095, .1, 1)), mat=s['strap'])

    # ---- scarf
    k.node, k.bone = 'scarf', None
    neck = J('neck_01')
    for q, (dz, rx, ry, r, tilt) in enumerate(((.012, .088, .094, .030, 10), (-.018, .104, .104, .032, 14))):
        ring = []
        for i in range(40):
            a = 2 * math.pi * i / 40
            wob = 1 + .06 * math.sin(3 * a + q) + .03 * math.sin(7 * a)
            y = math.sin(a) * ry * wob
            ring.append(Vector((math.cos(a) * rx * wob, neck.y + .002 + y, neck.z + dz + .022 + y * math.tan(math.radians(tilt)) + .006 * math.sin(4 * a + q))))
        k.tube(ring, [r * (1 + .16 * math.sin(5 * i * 2 * math.pi / 40 + q)) for i in range(40)], 10, closed=True, flat=.85, up=(0, 0, 1), mat=s['scarf'])
    tail = []
    for i in range(9):
        p, q = around(-26 - i * 1.2, 1.50 - i * .030)
        tail.append((p + q * (.010 + .004 * math.sin(i)), q))
    k.ribbon([p for p, _ in tail], [q for _, q in tail], [.07 + .012 * math.sin(i * .9) + i * .003 for i in range(9)], .012, mat=s['scarf'])

    # ---- harness: chest straps, belt, leg loops, pouches, hardware
    k.node, k.bone = 'harness', None
    wrap([(a, 1.255 + .012 * math.cos(math.radians(a))) for a in range(0, 360, 20)], .042, .006, s['strap'], closed=True, lift=.004)
    wrap([(a, 1.015 - .012 * math.cos(math.radians(a))) for a in range(0, 360, 20)], .060, .007, s['pouch'], closed=True, lift=.004)
    wrap([(a, 1.015 - .012 * math.cos(math.radians(a))) for a in range(0, 360, 20)], .034, .004, s['strap'], closed=True, lift=.011)
    for sx in (-1, 1):
        th = (J('thigh_l') * .45 + J('calf_l') * .55)
        ax = (th.x * sx, th.y)
        wrap([(a, .765 + .025 * math.cos(math.radians(a))) for a in range(0, 360, 24)], .040, .005, s['strap'], axis=ax, closed=True, r=.10 + .02)
        over(.115 * sx, .10 * sx, -28, 172, .044, .008, s['pack'], lift=.004)
        over(.115 * sx, .10 * sx, -28, 172, .022, .003, s['strap'], lift=.012)
    for a, w, h in ((-31, .078, .125), (-1, .078, .125), (29, .078, .125)):
        m = stick(a, 1.185, .016)
        k.box((w, h, .036), .010, 2, m=m, mat=s['pouch'])
        k.box((w + .005, h * .38, .041), .010, 2, m=m @ Matrix.Translation((0, h * .33, 0)), mat=s['pouch'])
        k.box((.018, .034, .006), .002, 1, m=m @ Matrix.Translation((0, h * .10, .021)), mat=s['strap'])
    rad = stick(34, 1.375, .020, tilt=-8)
    k.box((.050, .088, .030), .006, 2, m=rad, mat=s['dark'])
    k.box((.034, .022, .004), .002, 1, m=rad @ Matrix.Translation((0, .016, .016)), mat=s['screen'])
    k.cyl(.006, .012, m=rad @ Matrix.Translation((.014, .050, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), mat=s['steel'])
    k.tube([rad @ Vector((-.016, .040, 0)), rad @ Vector((-.018, .14, -.004)), rad @ Vector((-.024, .24, -.016))], [.0036, .0026, .0016], 6, mat=s['dark'])
    for a, z, w, h, d in ((68, .975, .10, .12, .05), (-72, .985, .085, .10, .05), (118, .98, .11, .095, .05), (-122, .975, .12, .11, .055)):
        m = stick(a, z, .024)
        k.box((w, h, d), .014, 2, m=m, mat=s['pouch'])
        k.box((w + .006, h * .4, d + .006), .012, 2, m=m @ Matrix.Translation((0, h * .32, 0)), mat=s['leather'] if a > 0 else s['pouch'])
        k.box((.016, .03, .006), .002, 1, m=m @ Matrix.Translation((0, h * .08, d / 2 + .003)), mat=s['strap'])
    for i, (a, col) in enumerate(((40, 'steel'), (48, 'orange'), (-46, 'steel'), (-53, 'orange'), (150, 'steel'))):
        m = stick(a, .955, .026, tilt=6 * (i % 3) - 6)
        ring = [m @ Vector((math.cos(t) * .017, math.sin(t) * .033, 0)) for t in [2 * math.pi * j / 18 for j in range(18)]]
        k.tube(ring, .0042, 6, closed=True, mat=s[col])
    b = stick(0, 1.005, .018)
    k.box((.056, .044, .012), .005, 2, m=b, mat=s['steel'])
    k.torus(.022, .006, 20, 8, m=b @ Matrix.Translation((0, -.036, .004)), mat=s['orange'])

    # ---- pads, gaiters, wrist computer
    k.node = 'pads'
    for sx, S in ((1, 'l'), (-1, 'r')):
        kn, ft = J(f'calf_{S}'), J(f'foot_{S}')
        ax = (kn.x, kn.y)
        k.bone = f'calf_{S}'
        p, q = around(8 * sx, kn.z + .005, ax, .3)
        m = Matrix.Translation(p + Vector((0, .006, 0))) @ Matrix.Rotation(math.radians(8 * sx), 4, 'Z') @ Matrix.Rotation(math.radians(90), 4, 'X')
        k.ball(1, 20, 7, m=m @ Matrix.Diagonal((.064, .082, .030, 1)), cut=(8, 90), mat=s['pad'])
        k.ball(1, 16, 5, m=m @ Matrix.Translation((0, 0, .012)) @ Matrix.Diagonal((.040, .050, .026, 1)), cut=(20, 90), mat=s['dark'])
        for dz in (.045, -.045):
            wrap([(a, kn.z + dz) for a in range(0, 360, 30)], .022, .004, s['strap'], axis=ax, closed=True, r=.14)
        k.bone = None
        secs = []
        for i in range(9):
            z = .385 - i * .036
            f = i / 8
            c = kn.lerp(ft, (kn.z - z) / (kn.z - ft.z))
            ring = []
            for j in range(20):
                p, q = around(j * 18, z, (c.x, c.y), .16)
                d = Vector((p.x - c.x, p.y - c.y, 0))
                rr = max(d.length, .052 + .012 * f)
                ring.append(Vector((c.x, c.y, z)) + d.normalized() * (rr + .007 + .003 * math.sin(j * 2.1 + i * 1.7)))
            secs.append(ring)
        k.loft(secs, cap=False, mat=s['pack'])
        k.tube(secs[0], .006, 6, closed=True, mat=s['strap'])
        for z in (.33, .17):
            c = kn.lerp(ft, (kn.z - z) / (kn.z - ft.z))
            ring = secs[round((.385 - z) / .036)]
            k.ribbon(ring, [Vector((p.x - c.x, p.y - c.y, 0)) for p in ring], .020, .004, closed=True, lift=.002, mat=s['leather'])
    el, wr = J('lowerarm_l'), J('hand_l')
    d = (wr - el).normalized()
    k.bone = 'lowerarm_l'
    out_ = Vector((.55, -.1, .8))
    out_ = (out_ - d * out_.dot(d)).normalized()
    m = Matrix((d.cross(out_), d, out_)).transposed().to_4x4()
    m = Matrix.Translation(el.lerp(wr, .60)) @ m
    p, q, _, _ = skin_tree.ray_cast(m @ Vector((0, 0, .3)), -(m.to_3x3() @ Vector((0, 0, 1))), .4)
    lift = (m.inverted() @ p).z if p is not None else .045
    k.box((.062, .098, .022), .006, 2, m=m @ Matrix.Translation((0, 0, lift + .010)), mat=s['dark'])
    k.box((.044, .060, .004), .002, 1, m=m @ Matrix.Translation((0, .006, lift + .022)), mat=s['screen'])
    k.cyl(.007, .010, m=m @ Matrix.Translation((.018, -.036, lift + .024)), mat=s['orange'])
    # Shoulder cap on the left, where the rifle doesn't sit.
    k.bone = 'upperarm_l'
    sh = J('upperarm_l')
    m = Matrix.Translation(sh + Vector((.022, .0, -.012))) @ Matrix.Rotation(math.radians(38), 4, 'Y')
    k.ball(1, 26, 9, m=m @ Matrix.Diagonal((.092, .088, .074, 1)), cut=(-8, 90), mat=s['shell'])
    k.tube([m @ Vector((math.cos(2 * math.pi * i / 30) * .0915, math.sin(2 * math.pi * i / 30) * .0875, -.010)) for i in range(30)], .006, 6, closed=True, mat=s['dark'])
    k.box((.030, .062, .006), .002, 1, m=m @ Matrix.Translation((0, 0, .074)), mat=s['orange'])

    # ---- the pack: rucksack, blanket roll, rope and the pulley that rides the cable
    k.node, k.bone = 'pack', 'spine_03'
    bk = max(ray((0, 1, z), (0, -1, 0))[0].y for z in (1.15, 1.25, 1.35))
    P = Matrix.Translation((0, bk + .004, 1.245)) @ Matrix.Rotation(math.radians(-3), 4, 'X')
    T = lambda x, y, z: P @ Matrix.Translation((x, y, z))
    k.box((.250, .034, .400), .014, 2, m=T(0, .016, .01), mat=s['strap'])
    k.box((.292, .162, .400), .046, 4, m=T(0, .112, 0), taper=(.94, .92), mat=s['pack'])
    k.box((.318, .200, .080), .034, 3, m=T(0, .110, .222) @ Matrix.Rotation(math.radians(-7), 4, 'X'), mat=s['pack'])
    k.box((.206, .058, .200), .024, 3, m=T(0, .205, -.075), mat=s['pack'])
    k.box((.212, .064, .062), .018, 2, m=T(0, .207, .018), mat=s['leather'])
    for sx in (-1, 1):
        k.box((.060, .112, .190), .024, 3, m=T(.163 * sx, .100, -.095), mat=s['pouch'])
        k.box((.064, .116, .050), .016, 2, m=T(.163 * sx, .100, -.010), mat=s['pouch'])
        pts = [T(.082 * sx, y, z) @ Vector() for y, z in ((.012, .262), (.08, .272), (.16, .268), (.213, .222), (.208, .15), (.197, .06))]
        nr = [P.to_3x3() @ Vector(v) for v in ((0, -.4, 1), (0, 0, 1), (0, .3, 1), (0, 1, .5), (0, 1, 0), (0, 1, 0))]
        k.ribbon(pts, nr, .022, .004, lift=.003, mat=s['strap'])
        k.box((.030, .010, .024), .003, 1, m=T(.082 * sx, .212, .128), mat=s['steel'])
        # Straps under the arms, back to the pack.
        side = [T(.120 * sx, .02, -.13) @ Vector()]
        for a, z in ((128, 1.13), (104, 1.155), (80, 1.19), (58, 1.225)):
            p, q = around(a * sx, z)
            side.append(p + q * .004)
        k.ribbon(side, [Vector((sx, .6, 0)), Vector((sx, .5, 0)), Vector((sx, .1, 0)), Vector((sx, -.3, 0)), Vector((sx * .7, -.7, 0))], .024, .004, mat=s['strap'], bone='')
    # blanket roll below
    R = T(0, .118, -.262)
    k.lathe([(0, -.215), (.030, -.214), (.058, -.206), (.064, -.19), (.0655, 0), (.064, .19), (.058, .206), (.030, .214), (0, .215)], 22, m=R, axis='X', mat=s['roll'])
    for sx in (-1, 1):
        k.torus(.067, .010, 24, 6, m=R @ Matrix.Translation((.112 * sx, 0, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'), squash=.4, mat=s['leather'])
        sp = [R @ Vector((.2165 * sx, math.cos(t) * r, math.sin(t) * r)) for t, r in [(j * .55, .008 + j * .0021) for j in range(24)]]
        k.tube(sp, .0045, 5, mat=s['strap'])
    # rope coil on the back
    rng = np.random.default_rng(3)
    for c in range(6):
        a0 = rng.uniform(0, 6)
        rx, rz = .058 + .008 * (c % 3), .100 + .010 * ((c * 2) % 3)
        ring = [T(-.075 + .004 * math.sin(3 * t + a0), .218 + .012 * (c // 2) + .004 * math.sin(2 * t + a0), .125 - .008 * c) @
                Vector((math.cos(t) * rx, 0, math.sin(t) * rz)) for t in [2 * math.pi * j / 30 for j in range(30)]]
        k.tube(ring, .0082, 7, closed=True, mat=s['rope'])
    for j in range(5):
        k.torus(.026, .0085, 14, 7, m=T(-.075, .230, .205 + j * .0135) @ Matrix.Diagonal((1.15, 1.0, 1, 1)), mat=s['rope'])
    # cable pulley: the lifters' trade mark
    U = T(.098, .232, .105)
    k.lathe([(.012, -.012), (.040, -.013), (.046, -.010), (.036, -.003), (.036, .003), (.046, .010), (.040, .013), (.012, .012)], 26, m=U, axis='Y', mat=s['steel'])
    k.cyl(.012, .038, m=U, axis='Y', mat=s['dark'])
    k.prism([(-.020, .012), (-.030, -.060), (-.014, -.110), (.014, -.110), (.030, -.060), (.020, .012), (.012, .030), (-.012, .030)], .007, .002, axis='Y', m=U @ Matrix.Translation((0, .020, 0)), mat=s['orange'])
    hook = [U @ Vector((math.sin(t) * .024, .020, -.128 - math.cos(t) * .024 + .024)) for t in np.linspace(-2.7, 2.2, 14)]
    k.tube(hook, .0065, 8, mat=s['steel'])
    # ice axe on the figure's right
    ax0, ax1 = T(-.205, .075, -.265) @ Vector(), T(-.180, .125, .265) @ Vector()
    k.tube([ax0, ax0.lerp(ax1, .5), ax1], [.010, .0105, .011], 8, flat=.7, mat=s['steel'])
    k.tube([ax0, ax0.lerp(ax1, .30)], .0135, 8, flat=.8, mat=s['orange'])
    m = Matrix.Translation(ax1) @ P.to_3x3().to_4x4()
    k.prism([(-.13, -.030), (-.075, .002), (-.02, .016), (.03, .014), (.085, .026), (.092, .006), (.085, -.016), (.03, -.012), (-.02, -.014), (-.07, -.018)], .009, .003, axis='X', m=m, mat=s['steel'])
    # water flask and a small lamp
    k.cyl(.034, .15, bevel=.012, seg=20, m=T(.166, .100, .045), mat=s['orange'])
    k.cyl(.017, .022, bevel=.004, seg=14, m=T(.166, .100, .130), mat=s['dark'])
    k.cyl(.020, .012, m=T(.130, .200, -.165), axis='Y', mat=s['dark'])
    k.cyl(.013, .016, m=T(.130, .204, -.165), axis='Y', mat=s['lamp'])


CLIPS = [('idle', 1, 'Idle_Loop'), ('walk', 1, 'Walk_Loop'), ('jog', 1, 'Jog_Fwd_Loop'), ('sprint', 1, 'Sprint_Loop'),
         ('crouch_idle', 1, 'Crouch_Idle_Loop'), ('crouch_walk', 1, 'Crouch_Fwd_Loop'), ('roll', 1, 'Roll'),
         ('hit_chest', 1, 'Hit_Chest'), ('hit_head', 1, 'Hit_Head'), ('death', 1, 'Death01'),
         ('knockback', 2, 'Hit_Knockback'), ('use', 1, 'Interact'), ('kneel', 1, 'Fixing_Kneeling'),
         ('hold', 1, 'Pistol_Idle_Loop'), ('heal', 2, 'Consume'), ('yes', 2, 'Yes'),
         ('phone', 2, 'Idle_TalkingPhone_Loop'), ('throw', 2, 'OverhandThrow'), ('vault', 2, 'ClimbUp_1m')]


def main():
    root, quat, out = sys.argv[1:4]
    preview = sys.argv[4] if len(sys.argv) > 4 else None
    size = int(os.environ.get('SIZE', 2048))
    sc = bl.reset()
    fig = Figure(root, quat)
    s = surfaces(fig.tex)
    dress(fig, s)
    fig.finish_weights()
    ob, nodes = join(fig.kit.parts, 'lifter')
    if os.environ.get('RAW'):
        hide = [nodes.index(n) for n in os.environ['RAW'].split(',') if n in nodes]
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        lay = bm.faces.layers.int['part']
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[lay] in hide], context='FACES')
        bm.to_mesh(ob.data)
        bl.studio(sc)
        shots(sc, preview)
        return
    unwrap(ob, .0025, weights={'knit': .7, 'boots': .9, 'strap': .85, 'trousers': .9, 'rope': .7, 'pack': 1.1})
    raw = bake(ob, size, 6, ao_dist=.25, ao_samples=24, margin=6)
    # Someone with light armor wears neither pads nor helmet: what lies under them must not be black.
    cover = [nodes.index(n) for n in ('pads', 'helmet')]
    bare, inside = without(ob, cover, size)
    for k, v in bake(bare, size, 6, ao_dist=.25, ao_samples=24, margin=6).items():
        raw[k][~inside] = v[~inside]
    bpy.data.objects.remove(bare)
    ob.hide_render = False
    maps = pack_maps(raw, .45)
    tint = np.array([SURFACES[m.name]['mask'] for m in ob.data.materials], np.float32)
    geo = geometry(ob, color_of=tint)
    j, w = read(ob)
    g = Out()
    mat = g.material('lifter', maps)
    ids, sk = g.skin(fig.skel, fig.bind)
    total = 0
    for p, a in geo.items():
        a['joints'], a['weights'] = j[a['vertex']], w[a['vertex']]
        total += len(a['index']) // 3
        g.node(nodes[p], None, mesh=g.mesh(nodes[p], [g.prim(a, mat)]), skin=sk)
        print(f"  {nodes[p]:9s} {len(a['index']) // 3:6d} triangles")
    for name, lib, clip in CLIPS:
        src = fig.glb if lib == 1 else fig.glb2
        try:
            g.clip(name, fig.skel, ids, Clip(src, clip), fig.ratio)
        except StopIteration:
            print('no clip', clip)
    os.makedirs(out, exist_ok=True)
    g.save(f'{out}/lifter.raw.glb')
    from PIL import Image
    for k, v in maps.items():
        Image.fromarray(v).save(f'{out}/lifter_{k}.png')
    print('triangles', total, 'bytes', os.path.getsize(f'{out}/lifter.raw.glb'))
    if preview:
        baked_preview(sc, ob, maps, out, preview)


def without(ob, parts, size):
    """A copy without these parts, and the area of the picture that belongs to them."""
    import bmesh
    from PIL import Image, ImageDraw, ImageFilter
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    part, uv = bm.faces.layers.int['part'], bm.loops.layers.uv['atlas']
    im = Image.new('L', (size, size))
    d = ImageDraw.Draw(im)
    gone = [f for f in bm.faces if f[part] in parts]
    for f in gone:
        d.polygon([(lp[uv].uv.x * size, (1 - lp[uv].uv.y) * size) for lp in f.loops], fill=255)
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    c = ob.copy()
    c.data = ob.data.copy()
    bm.to_mesh(c.data)
    bm.free()
    bpy.context.scene.collection.objects.link(c)
    ob.hide_render = True
    return c, np.asarray(im.filter(ImageFilter.MaxFilter(7))) > 0


def baked_preview(sc, ob, maps, out, preview):
    """Shows the figure as the game will: only the baked textures, dyed."""
    m = bpy.data.materials.new('baked')
    from kit import Nodes
    n = Nodes(m)
    c = n.image(f'{out}/lifter_color.png', uv='atlas')
    orm = n.new('SeparateColor', Color=n.image(f'{out}/lifter_orm.png', True, 'atlas'))
    nm = n.new('NormalMap', {'uv_map': 'atlas'}, Color=n.image(f'{out}/lifter_normal.png', True, 'atlas'))
    me = ob.data
    at = me.attributes.new('dye', 'FLOAT_COLOR', 'FACE')
    dyes = [srgb('#5f9298'), srgb('#d98a4a'), srgb('#e8dcc4')]
    vals = []
    for p in me.polygons:
        k = SURFACES[me.materials[p.material_index].name]['mask']
        col = np.ones(3)
        for q, d in zip(k, dyes):
            if q:
                col = np.array(d)
        vals += [*col, 1]
    at.data.foreach_set('color', vals)
    c = n.mix(1.0, c, n.new('Attribute', {'attribute_name': 'dye'}).outputs[0], 'MULTIPLY')
    finish(m, c, orm.outputs[1], orm.outputs[2], nm.outputs[0], n.image(f'{out}/lifter_emit.png', uv='atlas') if 'emit' in maps else None)
    me.materials.clear()
    me.materials.append(m)
    me.polygons.foreach_set('material_index', [0] * len(me.polygons))
    bl.studio(sc)
    shots(sc, preview)


def shots(sc, path):
    from PIL import Image
    ims = []
    for i, (loc, at, lens_) in enumerate((((1.2, -2.6, 1.55), (0, 0, .95), 42), ((-1.5, 2.5, 1.7), (0, 0, .98), 42),
                                          ((.55, -1.15, 1.72), (0, 0, 1.45), 48), ((-.75, 1.25, 1.65), (0, .1, 1.3), 42))):
        bl.camera(sc, loc, at, lens_)
        f = f'{path}.{i}.jpg'
        bl.render(sc, f, 620, 860, 10)
        ims.append(Image.open(f))
    w = Image.new('RGB', (620 * 4, 860))
    for i, im in enumerate(ims):
        w.paste(im, (620 * i, 0))
    w.save(path, quality=88)


if __name__ == '__main__':
    main()
