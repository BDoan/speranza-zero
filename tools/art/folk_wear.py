"""Clothes for everybody who is not the player: cut from MakeHuman's outfits, reshaped, or modelled here.

Every garment is made on the lifter's body (the game stretches it to other people) and in shades of
grey, because its colours come from the person who wears it. A material names two colour slots; the
second one shows where the material's `second` socket is bright.
"""
import math

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

import bl
from body import map_weights, top_weights
from folk_body import onto, triangles
from kit import SURFACES, Nodes, cloth, finish, srgb
from people import Figure, store

#: Which colour of a person a corner takes. The order is part of the file format (`src/entities/wardrobe.ts`).
SLOTS = ['plain', 'top', 'trim', 'under', 'bottom', 'patch', 'shoe', 'sole', 'hat', 'band', 'scarf', 'skin', 'limb',
         'hair', 'beard', 'brow', 'scalp', 'jaw', 'palm', 'tip', 'strap', 'metal', 'accent', 'lens', 'over', 'edge',
         'eye', 'glow']


def slots(mat, first, second='plain', mask=None, pattern=True, glow=False):
    """Says which colours a material takes. mask: a socket or number, 1 = the second colour."""
    s = SURFACES[mat.name]
    s['slots'] = (SLOTS.index(first), SLOTS.index(second), int(pattern), int(glow))
    s['second'] = mask
    return mat


class Tailor(Figure):
    """A figure whose parts are single garments instead of one outfit."""

    def __init__(self, root, quat):
        super().__init__(root, quat)
        self.names = self.skel.names
        self.pieces = {}

    def bones_at(self, p, count=14, soft=.012):
        """Weights on every joint for free points, from the skin next to them."""
        from scipy.spatial import cKDTree
        if not hasattr(self, '_near'):
            j, w = map_weights(self.h, self.skel)
            self._near = cKDTree(self.metres(self.h.pos)[:13380]), self._full(j[:13380], w[:13380])
        tree, full = self._near
        d, k = tree.query(p, count, workers=-1)
        w = 1 / (d + soft)
        return ((w / w.sum(1, keepdims=True))[:, :, None] * full[k]).sum(1)

    def limbs(self, p):
        """How much every point belongs to an arm and to a leg, 0..1, from the skin next to it."""
        kind = np.array([n.split('_')[0] for n in self.names])
        arm = np.isin(kind, ['upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky'])
        leg = np.isin(kind, ['thigh', 'calf', 'foot', 'ball'])
        w = np.concatenate([self.bones_at(p[o:o + 40000]) @ np.stack([arm, leg], 1).astype(np.float32) for o in range(0, len(p), 40000)])
        return w[:, 0], w[:, 1]

    # ---- cutting

    def cut(self, kind, ident, keep=None):
        """A garment as arrays: position, faces, uv corners, and full skin weights per vertex.

        keep(lowest, highest, faces) decides on each loose part."""
        c = next(q for q in self.catalog[kind] if q['id'] == ident)
        f = self.h.fit(f"{self.root}/{c['file']}")
        pos = self.metres(f['pos'])
        faces, fuv = f['faces'], f['face_uvs']
        if keep:
            faces, fuv = zip(*[(a, b) for (a, b), ok in zip(zip(faces, fuv), self._loose(pos, faces, keep)) if ok])
        j, w = map_weights(self.h, self.skel, f['refs'], f['weights'])
        return Cut(pos, list(faces), f['uvs'][[u for q in fuv for u in q]], self._full(j, w)).tidy()

    def skin(self, keep, grow=0.0):
        """Part of the bare body, as a garment."""
        h = self.h
        j, w = map_weights(h, self.skel)
        pos = self.metres(h.pos)
        ok = h.faces.max(1) < 13380
        F, U = h.faces[ok], h.face_uvs[ok]
        bone = np.array(self.names)[j[F[:, 0], 0]]
        pick = keep(pos[F].mean(1), bone)
        return Cut(pos, F[pick].tolist(), h.uvs[U[pick].ravel()], self._full(j, w)).tidy()

    def _full(self, j, w):
        out = np.zeros((len(j), len(self.names)), np.float32)
        for k in range(j.shape[1]):
            np.add.at(out, (np.arange(len(j)), j[:, k]), w[:, k])
        return out

    @staticmethod
    def _loose(pos, faces, keep):
        parent = np.arange(len(pos))

        def top(x):
            while parent[x] != x:
                parent[x] = parent[parent[x]]
                x = parent[x]
            return x
        for q in faces:
            a = top(q[0])
            for b in q[1:]:
                parent[top(b)] = a
        group = np.array([top(q[0]) for q in faces])
        good = {}
        for g in np.unique(group):
            ids = np.flatnonzero(group == g)
            p = pos[np.unique([i for k in ids for i in faces[k]])]
            good[g] = keep(p.min(0), p.max(0), len(ids))
        return [good[g] for g in group]

    # ---- sewing

    def clear(self, p, tris, by):
        """The points of a cloth moved until they, and the middles of its triangles, are `by` metres off the skin."""
        if not hasattr(self, '_skin'):
            f = triangles(self.h.faces[self.h.faces.max(1) < 13380].tolist())
            self._skin = BVHTree.FromPolygons([Vector(q) for q in self.metres(self.h.pos)[:13380]], f.tolist())

        def lack(q):
            s, n, _, d = self._skin.find_nearest(Vector(q))
            return np.array(n) * max(0.0, by - (Vector(q) - s).dot(n)) if d < .04 else np.zeros(3)
        for _ in range(3):
            p = p + np.array([lack(q) for q in p])
            push = np.array([lack(q) for q in p[tris].mean(1)])
            size = np.linalg.norm(push, axis=1)
            for t in np.argsort(size)[np.searchsorted(np.sort(size), 1e-5):]:
                for i in tris[t]:
                    p[i] = p[i] + push[t] * .5
        return p

    def add(self, name, cut, mat, tris=None, keep_detail=None, pick=None, mats=None, bone=None):
        """Turns a cut into a part of piece `name`, with at most `tris` triangles."""
        full, src = cut, cut
        ob = cut.mesh(name, mats or [mat], pick)
        n = sum(len(f) - 2 for f in cut.faces)
        if tris and tris < n:
            md = ob.modifiers.new('d', 'DECIMATE')
            md.ratio = tris / n
            if keep_detail is not None:
                g = ob.vertex_groups.new(name='keep')
                for i, w in enumerate(1 - np.clip(keep_detail(cut.pos), 0, 1)):
                    g.add([i], float(w), 'REPLACE')
                md.vertex_group = 'keep'
            me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            ob.modifiers.clear()
            ob.data = me
        me = ob.data
        co = np.zeros(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        p = np.stack([co[0::3], co[2::3], -co[1::3]], 1).astype(float)
        if name in CLOTHES and not bone:
            me.calc_loop_triangles()
            p = self.clear(p, np.array([t.vertices for t in me.loop_triangles]), .005)
            me.vertices.foreach_set('co', np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).ravel())
            me.update()
        if bone:
            j = np.zeros((len(p), 4), int)
            j[:, 0] = self.skel.index[bone]
            w = np.zeros((len(p), 4))
            w[:, 0] = 1
        else:
            ids, share, _ = onto(p, src.pos, triangles(src.faces), facing(me))
            j, w = top_weights((src.w[ids] * share[:, :, None]).sum(1))
        for a in ('jo', 'we'):
            if a in me.attributes:
                me.attributes.remove(me.attributes[a])
        store(ob, j, w)
        ob['node'], ob['bone'] = name, '*'
        self.kit.parts.append(ob)
        return ob


#: Pieces that must not cut into the skin, however few triangles they have.
CLOTHES = {'jacket', 'shirt', 'tee', 'tank', 'jumper', 'parka', 'boiler', 'coat', 'tails', 'tunic', 'robe', 'dungarees', 'jeans', 'cargo', 'breeches', 'slim', 'shorts'}


def facing(me):
    """Normals of a mesh's points in glTF axes."""
    n = np.zeros(len(me.vertices) * 3, np.float32)
    me.vertex_normals.foreach_get('vector', n)
    return np.stack([n[0::3], n[2::3], -n[1::3]], 1).astype(float)


def sheet(points, weights, wrap=False):
    """A cut from rows of points (rows, columns, 3) with weights (rows, columns, joints). wrap: the last column meets the first."""
    h, w = points.shape[:2]
    faces, uv = [], []
    for y in range(h - 1):
        for x in range(w if wrap else w - 1):
            q = [(y, x), (y + 1, x), (y + 1, x + 1), (y, x + 1)]
            faces.append(tuple(a * w + b % w for a, b in q))
            uv += [(b / (w if wrap else w - 1), 1 - a / (h - 1)) for a, b in q]
    return Cut(points.reshape(-1, 3).copy(), faces, np.array(uv), weights.reshape(-1, weights.shape[2]).copy())


class Cut:
    """A piece of cloth in numpy: positions (glTF axes), faces, one uv per corner, weights on every joint."""

    def __init__(self, pos, faces, uv, w):
        self.pos, self.faces, self.uv, self.w = pos, faces, uv, w

    def tidy(self):
        """Drops unused points."""
        used, inv = np.unique([i for f in self.faces for i in f], return_inverse=True)
        o, faces = 0, []
        for f in self.faces:
            faces.append(tuple(int(i) for i in inv[o:o + len(f)]))
            o += len(f)
        return Cut(self.pos[used].copy(), faces, self.uv, self.w[used])

    def where(self, keep):
        """Only the faces whose middle passes keep(middles)."""
        c = np.array([self.pos[list(f)].mean(0) for f in self.faces])
        ok = keep(c)
        sizes = np.array([len(f) for f in self.faces])
        corner = np.repeat(ok, sizes)
        return Cut(self.pos, [f for f, k in zip(self.faces, ok) if k], self.uv[corner], self.w).tidy()

    def without(self, gone):
        """Leaves out the faces all of whose points are marked."""
        ok = np.array([not gone[list(f)].all() for f in self.faces])
        corner = np.repeat(ok, [len(f) for f in self.faces])
        return Cut(self.pos, [f for f, k in zip(self.faces, ok) if k], self.uv[corner], self.w).tidy()

    def normals(self):
        t = triangles(self.faces)
        a, b, c = self.pos[t[:, 0]], self.pos[t[:, 1]], self.pos[t[:, 2]]
        n = np.cross(b - a, c - a)
        out = np.zeros_like(self.pos)
        for k in range(3):
            np.add.at(out, t[:, k], n)
        return out / (np.linalg.norm(out, axis=1, keepdims=True) + 1e-12)

    def edges(self):
        e = {}
        for f in self.faces:
            for a, b in zip(f, f[1:] + f[:1]):
                k = (min(a, b), max(a, b))
                e[k] = e.get(k, 0) + 1
        return e

    def rim(self):
        """True for points on an open edge."""
        out = np.zeros(len(self.pos), bool)
        for (a, b), n in self.edges().items():
            if n == 1:
                out[a] = out[b] = True
        return out

    def edges_of(self, t):
        """Points along the open edges: round the neck, along the hem, round the cuffs, down the front."""
        e = np.array([k for k, n in self.edges().items() if n == 1])
        if not len(e):
            return [np.zeros((0, 3))] * 4
        a, b = self.pos[e[:, 0]], self.pos[e[:, 1]]
        # Close enough together that a hem drawn along them is no row of beads.
        many = 12
        q = np.concatenate([a + (b - a) * k / many for k in range(many)])
        d = np.tile(np.abs((b - a)[:, 1]) / (np.linalg.norm(b - a, axis=1) + 1e-9), many)
        arm, _ = t.limbs(q)
        neck = (q[:, 1] > 1.38) & (np.hypot(q[:, 0], q[:, 2] - .02) < .17)
        body = ~neck & (arm < .5)
        return q[neck], q[body & (d < .75)], q[~neck & (arm >= .5)], q[body & (d >= .75) & (np.abs(q[:, 0]) < .15)]

    def clip(self, value):
        """Keeps the side where value (one per point) is below 0, cutting faces along the line between."""
        value = np.asarray(value, float)
        P, W, faces, uv, seen, o = list(self.pos), list(self.w), [], [], {}, 0
        for f in self.faces:
            u = self.uv[o:o + len(f)]
            o += len(f)
            v = value[list(f)]
            if (v >= 0).all():
                continue
            if (v < 0).all():
                faces.append(tuple(f))
                uv.append(u)
                continue
            q, qu = [], []
            for i in range(len(f)):
                k = (i + 1) % len(f)
                if v[i] < 0:
                    q.append(f[i])
                    qu.append(u[i])
                if (v[i] < 0) != (v[k] < 0):
                    key, r = (min(f[i], f[k]), max(f[i], f[k])), v[i] / (v[i] - v[k])
                    if key not in seen:
                        seen[key] = len(P)
                        P.append(self.pos[f[i]] * (1 - r) + self.pos[f[k]] * r)
                        W.append(self.w[f[i]] * (1 - r) + self.w[f[k]] * r)
                    q.append(seen[key])
                    qu.append(u[i] * (1 - r) + u[k] * r)
            if len(q) > 2:
                faces.append(tuple(q))
                uv.append(np.array(qu))
        return Cut(np.array(P), faces, np.concatenate(uv), np.array(W)).tidy()

    def relax(self, times=5, amount=.5, pin=None, field=None):
        """Smooths positions (or any values per point) along the edges."""
        e = np.array(list(self.edges()))
        v = self.pos.copy() if field is None else np.asarray(field, float).copy()
        one = v.ndim == 1
        if one:
            v = v[:, None]
        n = np.zeros(len(self.pos))
        np.add.at(n, e[:, 0], 1)
        np.add.at(n, e[:, 1], 1)
        for _ in range(times):
            s = np.zeros_like(v)
            np.add.at(s, e[:, 0], v[e[:, 1]])
            np.add.at(s, e[:, 1], v[e[:, 0]])
            new = v + (s / n[:, None] - v) * amount
            v = new if pin is None else np.where(pin[:, None], v, new)
        if field is None:
            self.pos = v
            return self
        return v[:, 0] if one else v

    def grow(self, d):
        """Pushes every point outwards by d (one number or one per point)."""
        self.pos = self.pos + self.normals() * (d if np.isscalar(d) else np.asarray(d)[:, None])
        return self

    def fine(self, levels=1, smooth=True):
        """Four faces out of every one."""
        ob = self.mesh('fine', [], None)
        md = ob.modifiers.new('s', 'SUBSURF')
        md.levels = levels
        md.subdivision_type = 'CATMULL_CLARK' if smooth else 'SIMPLE'
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        co = np.zeros(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        uv = np.zeros(len(me.loops) * 2, np.float32)
        me.uv_layers['UVMap'].data.foreach_get('uv', uv)
        p = np.stack([co[0::3], co[2::3], -co[1::3]], 1).astype(float)
        faces = [tuple(q.vertices) for q in me.polygons]
        ids, share, _ = onto(p, self.pos, triangles(self.faces), facing(me))
        bpy.data.objects.remove(ob)
        return Cut(p, faces, uv.reshape(-1, 2), (self.w[ids] * share[:, :, None]).sum(1))

    def mesh(self, name, mats, pick):
        idx = np.arange(sum(len(f) for f in self.faces))
        o, fuv = 0, []
        for f in self.faces:
            fuv.append(idx[o:o + len(f)].tolist())
            o += len(f)
        fm = None
        if pick is not None:
            c = np.array([self.pos[list(f)].mean(0) for f in self.faces])
            u = np.array([self.uv[k].mean(0) for k in fuv])
            fm = np.asarray(pick(c, u)).astype(np.int32)
        return bl.mesh(name, self.pos, self.faces, mats, fm, self.uv, fuv)


def fabric(name, first, second='plain', *, light=.62, rough=.88, tex=None, normal=None, gain=1.0, gamma=1.0, mask=None,
           pattern=True, fold=.3, weave=.5, vary=.14, grime=.35, bump=None, dirt_low=None):
    """Dyeable cloth. mask(nodes) and bump(nodes) return sockets: where the second colour goes, extra relief in metres."""
    g = '#%02x%02x%02x' % ((int(round(255 * light ** (1 / 2.2))),) * 3)
    mat = cloth(name, g, rough, tex=tex, normal=normal, gain=gain, gamma=gamma, fold=fold, weave=weave, vary=vary,
                grime=grime, grime_color='#2c2822', dirt_low=dirt_low)
    s = SURFACES[name]
    n = s['nodes']
    if bump:
        b = n.new('Bump', Strength=1, Distance=1, Height=bump(n))
        if s['normal'] is not None:
            n.link(b.inputs['Normal'], s['normal'])
        s['normal'] = b.outputs[0]
        n.link(s['shader'].inputs['Normal'], s['normal'])
    return slots(mat, first, second, mask(n) if mask else None, pattern)


# ---------------------------------------------------------------- relief and masks by position

class Where:
    """Places on the body for a lot of points at once, so that a cuff or a quilt line can be written as a formula."""

    def __init__(self, t, p, cut=None):
        self.p, self.x, self.y, self.z = p, p[:, 0], p[:, 1], p[:, 2]
        J = lambda n: np.array(t.bind[1][t.skel.index[n]])
        self.sleeve, self.trouser = t.limbs(p)
        self.arm, self.arm_a = self._limb(p, [J('upperarm_l'), J('lowerarm_l'), J('hand_l'), J('middle_01_l')])
        self.arm = np.where(self.sleeve > .5, self.arm, np.minimum(self.arm, 0) - .2)
        self.leg, self.leg_a = self._limb(p, [J('thigh_l'), J('calf_l'), J('foot_l')])
        hips = J('pelvis')
        #: Round the trunk: 0 in front, +-1 behind.
        self.round = np.arctan2(self.x, self.z - hips[2] - .055) / np.pi
        if cut is not None:
            # How far it is to the garment's own open edges.
            self.neck, self.hem, self.cuff, self.front = (self._far(p, q) for q in cut.edges_of(t))

    @staticmethod
    def _far(p, q):
        from scipy.spatial import cKDTree
        return cKDTree(q).query(p, workers=-1)[0] if len(q) else np.full(len(p), 9.0)

    @staticmethod
    def _limb(p, joints):
        """(length along the limb in metres from its first joint, turn round it: 0 = front, .5 = outside, +-1 = back,
        -.5 = inside). Both sides alike."""
        q = p * [1, 1, 1]
        q[:, 0] = np.abs(q[:, 0])
        best, out, turn = np.full(len(p), 1e9), np.zeros(len(p)), np.zeros(len(p))
        base = 0
        for i, (a, b) in enumerate(zip(joints, joints[1:])):
            d = b - a
            n = np.linalg.norm(d)
            d = d / n
            s = (q - a) @ d
            c = np.clip(s, -9 if i == 0 else 0, 9 if i == len(joints) - 2 else n)
            r = q - a - c[:, None] * d
            far = np.linalg.norm(r, axis=1)
            side = np.cross(d, [0, 0, 1.0])
            side /= np.linalg.norm(side)
            front = np.cross(side, d)
            m = far < best
            best[m], out[m] = far[m], base + c[m]
            turn[m] = (np.arctan2(-(r @ side), r @ front) / np.pi)[m]
            base += n
        return out, turn


def picture(name, a):
    """A float picture inside Blender from an array (h, w) or (h, w, 3), first row on top."""
    a = np.asarray(a, np.float32)
    if a.ndim == 2:
        a = np.repeat(a[:, :, None], 3, 2)
    h, w = a.shape[:2]
    im = bpy.data.images.new(name, w, h, float_buffer=True, is_data=True)
    px = np.ones((h, w, 4), np.float32)
    px[:, :, :3] = a[::-1]
    im.pixels.foreach_set(px.ravel())
    im.pack()
    return im


def look_up(n, im, uv='UVMap'):
    t = n.new('TexImage')
    t.image = im
    t.extension = 'EXTEND'
    n.link(t.inputs[0], n.new('UVMap', {'uv_map': uv}).outputs[0])
    return t.outputs[0]


def survey(t, cut, size=768):
    """The body place behind every pixel of a garment's own picture."""
    from folk_body import raster
    from scipy import ndimage as nd
    tri, c, o = [], [], 0
    for f in cut.faces:
        for i in range(1, len(f) - 1):
            tri.append((f[0], f[i], f[i + 1]))
            c.append((o, o + i, o + i + 1))
        o += len(f)
    tri, c = np.array(tri), np.array(c)
    uv = (cut.uv % 1.0001)[c].reshape(-1, 2)
    p, ok = raster(uv, np.zeros(len(uv)), cut.pos[tri].reshape(-1, 3), size, np.arange(len(uv)).reshape(-1, 3))
    # A few pixels more round every island, so that filtering finds something there.
    far, ix = nd.distance_transform_edt(~ok, return_indices=True)
    near = far < 9
    return Where(t, p[ix[0][near], ix[1][near]], cut), near, size


class Relief:
    """Height (metres), second colour (0..1) and shade (1 = unchanged) painted over a garment by formula."""

    def __init__(self, t, cut, name, fn, size=768):
        w, ok, n = survey(t, cut, size)
        h, second, shade = fn(w)

        def full(a, empty):
            out = np.full((n, n), float(empty))
            out[ok] = a
            return out
        self.height = picture(name + '_h', full(h, 0))
        self.data = picture(name + '_d', np.stack([full(second, 0), full(shade, 1), np.zeros((n, n))], 2))

    def bump(self, n):
        return n.new('SeparateColor', Color=look_up(n, self.height)).outputs[0]

    def second(self, n):
        return n.new('SeparateColor', Color=look_up(n, self.data)).outputs[0]

    def shade(self, mat):
        """Darkens the cloth where shade < 1."""
        s = SURFACES[mat.name]
        n = s['nodes']
        k = n.new('SeparateColor', Color=look_up(n, self.data)).outputs[1]
        s['color'] = n.mix(1.0, s['color'], n.new('CombineColor', Red=k, Green=k, Blue=k).outputs[0], 'MULTIPLY')
        n.link(s['shader'].inputs['Base Color'], s['color'])
        return mat


def band(x, a, b, soft=.0015):
    """1 between a and b with short ramps."""
    return np.clip((x - a) / soft + .5, 0, 1) * np.clip((b - x) / soft + .5, 0, 1)


def seam(x, at, width=.0022, depth=.0016):
    """A stitched groove along x = at."""
    return -depth * np.exp(-((x - at) / width) ** 2)


def ribs(x, pitch, depth):
    return depth * np.sqrt(np.abs(np.sin(np.pi * x / pitch)) + 1e-6)


def sewn(t, cut, name, first, second, fn, *, size=768, **k):
    """Fabric with relief and second colour from a formula."""
    r = Relief(t, cut, name, fn, size)
    return r.shade(fabric(name, first, second, mask=r.second, bump=r.bump, **k))


def box_mask(boxes):
    """Second colour inside rectangles of the garment's own picture: (left, top, right, bottom)."""
    def f(n):
        s = n.new('SeparateXYZ', Vector=n.new('UVMap', {'uv_map': 'UVMap'}).outputs[0])
        u, v = s.outputs[0], n.math('SUBTRACT', 1, s.outputs[1])
        out = 0.0
        for a, b, c, d in boxes:
            m = n.math('MULTIPLY', n.math('MULTIPLY', n.math('GREATER_THAN', u, a), n.math('LESS_THAN', u, c)),
                       n.math('MULTIPLY', n.math('GREATER_THAN', v, b), n.math('LESS_THAN', v, d)))
            out = n.math('MAXIMUM', out, m)
        return out
    return f
