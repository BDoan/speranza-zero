"""Bodies and heads for everybody who is not the player.

All clothes are made once, on the lifter's body. A person is that body plus a handful of MakeHuman
shapes (sex, age, ancestry, muscle, weight, a longer nose). For each shape this module writes down how
far the joints move and what is left over at a few hundred guide points on the skin; the game moves
clothes and gear along with both. The head keeps every vertex, because faces need the detail.
"""
import numpy as np

from body import LEAVES, fit_skeleton, map_weights
from rig import Skeleton

ANCESTRY = ('caucasian', 'african', 'asian')

#: Paired left and right targets are listed without their first letter.
DETAILS = {
    'head_oval': 'head/head-oval', 'head_round': 'head/head-round', 'head_square': 'head/head-square',
    'head_long': 'head/head-rectangular', 'head_heart': 'head/head-invertedtriangular',
    'head_wedge': 'head/head-triangular', 'head_diamond': 'head/head-diamond',
    'head_wide': 'head/head-scale-horiz-incr', 'head_fat': 'head/head-fat-incr', 'head_age': 'head/head-age-incr',
    'forehead_big': 'forehead/forehead-nubian-incr', 'forehead_out': 'forehead/forehead-trans-forward',
    'temple': 'forehead/forehead-temple-incr',
    'brow_down': 'eyebrows/eyebrows-trans-down', 'brow_angle': 'eyebrows/eyebrows-angle-down',
    'brow_out': 'eyebrows/eyebrows-trans-forward',
    'eye_big': 'eyes/*-eye-scale-incr', 'eye_open': 'eyes/*-eye-height2-incr', 'eye_apart': 'eyes/*-eye-trans-out',
    'eye_tilt': 'eyes/*-eye-corner2-up', 'eye_fold': 'eyes/*-eye-epicanthus-in', 'eye_bag': 'eyes/*-eye-bag-incr',
    'nose_long': 'nose/nose-scale-vert-incr', 'nose_wide': 'nose/nose-scale-horiz-incr',
    'nose_out': 'nose/nose-scale-depth-incr', 'nose_hump': 'nose/nose-hump-incr',
    'nose_curve': 'nose/nose-curve-concave', 'nose_up': 'nose/nose-point-up', 'nose_tip': 'nose/nose-point-width-incr',
    'nose_bridge': 'nose/nose-width2-incr',
    'mouth_wide': 'mouth/mouth-scale-horiz-incr', 'mouth_up': 'mouth/mouth-trans-up',
    'lip_low': 'mouth/mouth-lowerlip-volume-incr', 'lip_top': 'mouth/mouth-upperlip-volume-incr',
    'mouth_smile': 'mouth/mouth-angles-up',
    'chin_wide': 'chin/chin-width-incr', 'chin_out': 'chin/chin-prominent-incr', 'chin_long': 'chin/chin-height-incr',
    'chin_jut': 'chin/chin-prognathism-incr', 'chin_cleft': 'chin/chin-cleft-incr', 'jaw': 'chin/chin-bones-incr',
    'cheek_bone': 'cheek/*-cheek-bones-incr', 'cheek_full': 'cheek/*-cheek-volume-incr',
    'ear_big': 'ears/*-ear-scale-incr', 'ear_out': 'ears/*-ear-wing-incr',
    'neck_wide': 'neck/neck-scale-horiz-incr', 'neck_deep': 'neck/neck-scale-depth-incr',
    'neck_double': 'neck/neck-double-incr',
    'frown': 'expression/units/caucasian/eyebrows-*-down', 'squint': 'expression/units/caucasian/eye-*-slit',
}
SIDES = {'expression': ('left', 'right')}


def basis():
    """Whole-body shapes: name -> targets with their amounts."""
    out = {}
    for sex in ('male', 'female'):
        for age in ('young', 'old'):
            for a in ANCESTRY:
                out[f'{a}_{sex}_{age}'] = [(f'macrodetails/{a}-{sex}-{age}', 1)]
        u = f'macrodetails/universal-{sex}-'
        mid = 'averagemuscle-averageweight'
        out[f'{sex}_young'] = [(u + 'young-' + mid, 1)]
        out[f'{sex}_old'] = [(u + 'old-' + mid, 1)]
        for name, t in (('strong', 'maxmuscle-averageweight'), ('slight', 'minmuscle-averageweight'),
                        ('heavy', 'averagemuscle-maxweight'), ('thin', 'averagemuscle-minweight')):
            out[f'{sex}_{name}'] = [(u + 'young-' + t, 1), (u + 'young-' + mid, -1)]
        out[f'{sex}_ideal'] = [(f'macrodetails/proportions/{sex}-young-{mid}-idealproportions', 1)]
    out['female_bust'] = [(f'breast/female-young-{mid}-maxcup-averagefirmness', 1)]
    return out


#: What the lifter's body is made of (see `people.human`).
REFERENCE = {'caucasian_male_young': 1, 'male_young': 1, 'male_strong': .55, 'male_ideal': .5}


def detail_targets(path):
    if '*' not in path:
        return [(path, 1)]
    return [(path.replace('*', s), 1) for s in SIDES.get(path.split('/')[0], 'lr')]


class Shapes:
    """How every shape moves joints and skin, seen from the reference body."""

    def __init__(self, fig):
        self.fig = fig
        h = fig.h
        self.names = fig.skel.names
        self.joints = np.array(fig.bind[1])
        self.pos = fig.metres(h.pos)
        self.j, self.w = map_weights(h, fig.skel)
        self.basis, self.details = {}, {}
        for name, targets in basis().items():
            self.basis[name] = self._move(targets, True)
        for name, path in DETAILS.items():
            self.details[name] = self._move(detail_targets(path), False)

    def _move(self, targets, joints):
        """(joint shifts, the whole mesh after them) in metres; the floor stays where the lifter stands."""
        h = self.fig.h
        keep = h.pos
        h.pos = keep.copy()
        for n, a in targets:
            h.target(n, a)
        dv = (h.pos - keep) * .1
        dj = np.zeros_like(self.joints)
        if joints:
            (_, at), _ = fit_skeleton(Skeleton(self.fig.glb, LEAVES), h)
            lift = (h.pos[:13380, 1].min() - self.fig.floor) * .1
            dj = np.array(at) + [0, lift, 0] - self.joints
            dj[self.names.index('root')] = 0
        h.pos = keep
        return dj, dv

    def left(self, move, j=None, w=None, dv=None):
        """What the joints do not explain, per vertex."""
        dj, full = move
        j, w = (self.j, self.w) if j is None else (j, w)
        return (full if dv is None else dv) - (dj[j] * w[:, :, None]).sum(1)


LIMBS = {'upperarm': 1, 'lowerarm': 1, 'hand': 1, 'index': 1, 'middle': 1, 'ring': 1, 'pinky': 1, 'thumb': 1,
         'thigh': 3, 'calf': 3, 'foot': 3, 'ball': 3}


def limb(name):
    """0 for trunk and head, then left arm, right arm, left leg, right leg."""
    k = LIMBS.get(name.split('_')[0], 0)
    return k + (name.endswith('_r') if k else 0)


def spread(pos, allowed, count, start=0):
    """Farthest point sampling: indices of `count` points spread evenly."""
    ids = np.flatnonzero(allowed)
    p = pos[ids]
    out = [start]
    d = ((p - p[start]) ** 2).sum(1)
    for _ in range(count - 1):
        k = int(d.argmax())
        out.append(k)
        d = np.minimum(d, ((p - p[k]) ** 2).sum(1))
    return ids[out]


def follow(points, limbs, guides, guide_limbs, count=6, soft=.025):
    """Which guides a point listens to, and how much. An arm never listens to the other arm or a leg."""
    near, share = np.zeros((len(points), count), np.int32), np.zeros((len(points), count))
    for o in range(0, len(points), 2048):
        p, l = points[o:o + 2048], limbs[o:o + 2048]
        d = ((p[:, None] - guides[None]) ** 2).sum(2)
        d[(l[:, None] != guide_limbs[None]) & (l[:, None] > 0) & (guide_limbs[None] > 0)] = 1e9
        k = np.argpartition(d, count, 1)[:, :count]
        w = 1 / (np.take_along_axis(d, k, 1) + soft ** 2)
        near[o:o + 2048], share[o:o + 2048] = k, w / w.sum(1, keepdims=True)
    return near, share


# ---------------------------------------------------------------- the head

#: Heights that the cells of the head cover, the middle of the face, and the axis the head is unrolled around.
HEAD_LOW, HEAD_TOP, FACE_MID, AXIS_Z = 1.365, 1.754, 1.603, .045
#: How much of the cell goes to the front of the face.
WARP = 4.0


def _height(y):
    y = np.clip(y, HEAD_LOW, HEAD_TOP)
    return y + .085 * np.tanh((y - FACE_MID) / .075)


def face_uv(p):
    """Where a point of the head lies on its skin cell: round the neck's axis, and by height. 0..1 each way."""
    a = np.arctan2(p[:, 0], p[:, 2] - AXIS_Z) / np.pi
    s = np.sign(a) * np.log1p(np.abs(a) * WARP) / np.log1p(WARP)
    lo, hi = _height(HEAD_LOW), _height(HEAD_TOP)
    return np.stack([.5 + s * .5, (_height(p[:, 1]) - lo) / (hi - lo)], 1)


def corner_uv(p, tris):
    """face_uv per triangle corner; the seam at the back of the head stays closed."""
    uv = face_uv(p)[tris]
    side = np.sign(p[tris][:, :, 0].mean(1))[:, None]
    u = uv[:, :, 0]
    wrong = (np.sign(u - .5) != side) & (p[tris][:, :, 2] < AXIS_Z) & (np.abs(u - .5) > .3)
    u[wrong] = np.where(np.broadcast_to(side, u.shape)[wrong] > 0, 1, 0)
    return uv


def raster(uv, depth, values, size, tris):
    """Draws triangles over a square picture, the greatest depth in front. uv in 0..1 with v upwards.

    Returns (values per pixel, which pixels are covered)."""
    p = np.stack([uv[:, 0] * size - .5, (1 - uv[:, 1]) * size - .5], 1)
    out = np.zeros((size, size, values.shape[1]))
    near = np.full((size, size), -np.inf)
    for t in tris:
        a, b, c = p[t]
        lo = np.maximum(np.ceil(np.minimum(np.minimum(a, b), c) - 1e-6), 0).astype(int)
        hi = np.minimum(np.floor(np.maximum(np.maximum(a, b), c) + 1e-6), size - 1).astype(int)
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if (hi < lo).any() or abs(area) < 1e-9:
            continue
        x, y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
        w1 = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area
        w2 = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area
        w0 = 1 - w1 - w2
        inside = (w0 >= -1e-5) & (w1 >= -1e-5) & (w2 >= -1e-5)
        if not inside.any():
            continue
        x, y = x[inside], y[inside]
        w = np.stack([w0[inside], w1[inside], w2[inside]], 1)
        d = w @ depth[t]
        front = d > near[y, x]
        near[y[front], x[front]] = d[front]
        out[y[front], x[front]] = w[front] @ values[t]
    return out, near > -np.inf


def triangles(faces):
    return np.array([(f[0], f[i], f[i + 1]) for f in faces for i in range(1, len(f) - 1)])


def sample(image, uv):
    """Bilinear lookup in a picture (h, w, channels), v upwards."""
    h, w = image.shape[:2]
    x = np.clip(uv[..., 0] * w - .5, 0, w - 1.001)
    y = np.clip((1 - uv[..., 1]) * h - .5, 0, h - 1.001)
    x0, y0 = x.astype(int), y.astype(int)
    fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    return ((image[y0, x0] * (1 - fx) + image[y0, x0 + 1] * fx) * (1 - fy) +
            (image[y0 + 1, x0] * (1 - fx) + image[y0 + 1, x0 + 1] * fx) * fy)


def decimate(pos, faces, target, weight=None, symmetry=True, factor=1.0):
    """Fewer triangles for a mesh (glTF axes). weight: 0..1 per vertex, 1 = keep the detail there."""
    import bl
    import bpy
    ob = bl.mesh('d', pos, faces)
    n = sum(len(f) - 2 for f in faces)
    md = ob.modifiers.new('d', 'DECIMATE')
    md.ratio = min(1, target / n)
    md.use_symmetry, md.symmetry_axis = symmetry, 'X'
    if weight is not None:
        g = ob.vertex_groups.new(name='keep')
        for i, w in enumerate(1 - np.asarray(weight, float)):
            g.add([i], float(w), 'REPLACE')
        md.vertex_group, md.vertex_group_factor = 'keep', factor
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    me.calc_loop_triangles()
    v = np.zeros(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', v)
    t = np.zeros(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', t)
    bpy.data.objects.remove(ob)
    v = v.reshape(-1, 3)
    return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1).astype(np.float64), t.reshape(-1, 3)


def onto(points, pos, tris, normals=None):
    """The closest spot of a mesh for every point: (corner indices, their weights, distance).

    normals: which way each point faces, so that the inside of one leg never takes the other leg for its own."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons([Vector(p) for p in pos], tris.tolist())
    ids, w, far = np.zeros((len(points), 3), np.int64), np.zeros((len(points), 3)), np.zeros(len(points))
    for i, p in enumerate(points):
        q, _, k, d = tree.find_nearest(Vector(p))
        if normals is not None:
            m = Vector(normals[i])
            best = 1e9
            for q_, n_, k_, d_ in tree.find_nearest_range(Vector(p), d + .03):
                cost = d_ + .045 * (1 - n_.dot(m))
                if cost < best:
                    best, q, k, d = cost, q_, k_, d_
        a, b, c = pos[tris[k]]
        v0, v1, v2 = b - a, c - a, np.array(q) - a
        m = np.array([[v0 @ v0, v0 @ v1], [v0 @ v1, v1 @ v1]])
        s, t = np.linalg.solve(m + np.eye(2) * 1e-14, [v2 @ v0, v2 @ v1])
        ww = np.clip([1 - s - t, s, t], 0, 1)
        ids[i], w[i], far[i] = tris[k], ww / ww.sum(), d
    return ids, w, far


def seen(pos, faces, solid, rays=60):
    """Which faces can be seen from outside at all (the inside of the mouth cannot)."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons([Vector(p) for p in pos], [tuple(int(i) for i in f) for f in solid])
    d = np.random.default_rng(0).normal(size=(rays, 3))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    q = pos[faces]
    n = np.cross(q[:, 2] - q[:, 0], q[:, 3] - q[:, 1])
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    c = q.mean(1) + n * .0006
    out = np.zeros(len(faces), bool)
    for i in range(len(faces)):
        for k in np.flatnonzero(d @ n[i] > .05):
            if tree.ray_cast(Vector(c[i]), Vector(d[k]), 2)[0] is None:
                out[i] = True
                break
    return out


def close(faces, inside):
    """Strips across the holes of a mesh whose edge points are all `inside`: a mouth without its cavity must not be open."""
    edges = {(int(a), int(b)) for f in faces for a, b in zip(f, np.roll(f, -1))}
    # The hole's own faces run the other way round.
    after = {b: a for a, b in edges if (b, a) not in edges and inside[a] and inside[b]}
    out = []
    while after:
        first, at = next(iter(after.items()))
        ring = [first]
        while at != first and at in after:
            ring.append(at)
            at = after.pop(at)
        after.pop(first, None)
        if at == first and len(ring) > 3:
            out.append(ring)
    return out


class Head:
    """Head and neck with fewer triangles, and the eyes: every vertex hangs on the full mesh."""

    def __init__(self, fig, shapes, triangles_=2300):
        h, pos = fig.h, shapes.pos
        names = np.array(shapes.names)
        f = h.faces[h.faces.max(1) < 13380]
        self.quads = f
        self.uv_quads = h.face_uvs[h.faces.max(1) < 13380]
        c = pos[f].mean(1)
        main = names[shapes.j[f[:, 0], 0]]
        pick = np.isin(main, ['Head', 'neck_01', 'spine_03', 'clavicle_l', 'clavicle_r'])
        pick &= (c[:, 1] > HEAD_LOW + .012) & (np.abs(c[:, 0]) < .148)
        show = np.zeros(len(f), bool)
        show[pick] = seen(pos[:13380], f[pick], f)
        # A few rays miss single faces: whoever has two neighbours in sight is in sight.
        edges = {}
        for i in np.flatnonzero(pick):
            for a, b in zip(f[i], np.roll(f[i], -1)):
                edges.setdefault((min(a, b), max(a, b)), []).append(i)
        for _ in range(3):
            count = np.zeros(len(f), int)
            for e in edges.values():
                if len(e) == 2:
                    count[e[0]] += show[e[1]]
                    count[e[1]] += show[e[0]]
            show |= pick & (count >= 2)
        # Lips and lids turn inwards: a bit more of them, or a slit opens at their corners.
        near = pick & (np.abs(c[:, 0]) < .055) & (c[:, 2] > .10) & (((c[:, 1] > 1.555) & (c[:, 1] < 1.580)) | ((c[:, 1] > 1.625) & (c[:, 1] < 1.655)))
        for _ in range(2):
            count = np.zeros(len(f), int)
            for e in edges.values():
                if len(e) == 2:
                    count[e[0]] += show[e[1]]
                    count[e[1]] += show[e[0]]
            show |= near & (count >= 1)
        pick = show
        self.pick = pick
        used, inv = np.unique(f[pick], return_inverse=True)
        p = pos[used]
        # Eyes, nose, mouth and ears keep their shape; the scalp is mostly under hair.
        front = np.clip((p[:, 2] - .105) / .03, 0, 1) * (p[:, 1] < 1.70) * (p[:, 1] > 1.515)
        eye = np.exp(-(((np.abs(p[:, 0]) - .031) / .024) ** 2 + ((p[:, 1] - 1.640) / .016) ** 2)) * front
        ear = np.exp(-(((np.abs(p[:, 0]) - .080) / .014) ** 2 + ((p[:, 1] - 1.625) / .035) ** 2 + ((p[:, 2] - .04) / .03) ** 2))
        nose = np.exp(-((p[:, 0] / .022) ** 2 + ((p[:, 1] - 1.605) / .03) ** 2)) * front
        skull = p[:, 1] > 1.55
        keep = np.clip(.02 + .22 * skull + .4 * front + .5 * eye + .45 * ear + .4 * nose, 0, 1)
        shape = inv.reshape(-1, 4)
        lips = (np.abs(p[:, 0]) < .05) & (p[:, 2] > .09) & (np.abs(p[:, 1] - 1.567) < .022)
        strips = []
        for ring in close(shape, lips):
            # Across the slit, from one corner of the mouth to the other.
            r = [int(q) for q in np.roll(ring, -int(np.argmax(p[ring, 0])))]
            n = len(r)
            strips.append((r[0], r[1], r[-1]))
            strips += [(r[k], r[k + 1], r[n - k - 1], r[n - k]) for k in range(1, (n - 1) // 2)]
            if n % 2 == 0:
                strips.append((r[n // 2 - 1], r[n // 2], r[n // 2 + 1]))
        print('mouth closed with', len(strips), 'faces')
        self.pos, self.tris = decimate(p, shape.tolist() + strips, triangles_, keep)
        full = triangles(f[pick])
        ids, w, far = onto(self.pos, pos, full)
        self.ids, self.w = ids, w
        self.uv = corner_uv(self.pos, self.tris)
        # Eyes: only the part that shows.
        e = h.fit(fig.root + '/proxies/eyes_low-poly.pack')
        q = fig.metres(e['pos'])
        et = triangles(e['faces'])
        et = et[q[et].mean(1)[:, 2] > .126]
        used, inv = np.unique(et, return_inverse=True)
        self.eyes = q[used], inv.reshape(-1, 3)
        self.eye_ids, self.eye_w = e['refs'][used].astype(np.int64), e['weights'][used]
        self.eye_file, self.eye_used = e, used
