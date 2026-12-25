"""What people wear on head, face and neck, and their beards.

Seen from the middle of the head a hat is a height field over the skin (`folk_hair.Field`): every piece
here is a formula for how far out it lies, cut to shape along another formula. Hard things (goggles,
filters, headphones) are modelled with the kit. Angles are degrees from the front, + = the wearer's left.
"""
import math

import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from scipy import ndimage as nd

from folk_body import decimate, triangles
from folk_clothes import drape, leather, metal, plastic, roll
from folk_hair import CENTRE, Field, shell, surface
from folk_wear import Cut, band, fabric, seam, sewn, sheet, slots
from kit import glow, lens, xf


class Skull:
    """The bare head as distances, for a grid of directions."""

    def __init__(self, t):
        self.t = t
        self.pos = t.metres(t.h.pos)[:13380]
        f = t.h.faces[t.h.faces.max(1) < 13380]
        f = f[self.pos[f].mean(1)[:, 1] > 1.40]
        self.tree = BVHTree.FromPolygons([Vector(p) for p in self.pos], triangles(f.tolist()).tolist())

    def look(self, at, out):
        q = self.tree.ray_cast(Vector(at + out * .4), Vector(-out), .4)[0]
        return (float((np.array(q) - at) @ out), 0) if q is not None else None

    def grid(self, low, w=56, h=26, smooth=1.2, fill=5):
        """A grid of directions with the head's distance, hollows filled the way cloth would span them."""
        f = Field(low)
        u, v = np.meshgrid(np.arange(w) / w, (np.arange(h) + .35) / h)
        at, out = f.rays(u, v)
        r = scan_at(self.look, at, out)
        # Nothing hit (below the chin): the distance of the nearest direction that did.
        ix = nd.distance_transform_edt(r <= 0, return_distances=False, return_indices=True)
        r = r[tuple(ix)]
        s = r
        if fill:
            n = fill
            a = np.concatenate([r[:, -n:], r, r[:, :n]], 1)
            a = nd.grey_closing(np.pad(a, ((n, n), (0, 0)), mode='edge'), (fill, fill))
            a = nd.gaussian_filter(a, smooth)
            s = np.maximum(a[n:-n, n:-n], r)
        return Grid(f, u, v, at, out, r, s)


def scan_at(look, at, out):
    r = np.zeros(at.shape[:2])
    for i in np.ndindex(*r.shape):
        q = look(at[i], out[i])
        if q:
            r[i] = q[0]
    return r


class Grid:
    """Directions round the head: angle in degrees, height, bare distance `r` and cloth distance `s`."""

    def __init__(self, field, u, v, at, out, r, s):
        self.field, self.u, self.v, self.at, self.out, self.r, self.s = field, u, v, at, out, r, s
        self.a = (u - .5) * 360
        self.p = at + out * s[..., None]
        self.x, self.y, self.z = self.p[..., 0], self.p[..., 1], self.p[..., 2]
        self.up = out[..., 1]

    def cut(self, t, R, value, rigid=True, hem=.007):
        """The surface at distance R where value(points) < 0. hem: how far the edge turns in."""
        P = self.at + self.out * R[..., None]
        h, w = R.shape
        n = len(t.names)
        c = sheet(P, np.zeros((h, w, n)), wrap=True)
        # The crown is one point.
        top = len(c.pos)
        pos = np.concatenate([c.pos, P[0].mean(0)[None] + [0, .0015, 0]])
        uv = np.concatenate([c.uv] + [np.array([(x + .5, h), (x, h - 1), (x + 1, h - 1)]) / [w, h - 1] for x in range(w)])
        c = Cut(pos, c.faces + [(top, x, (x + 1) % w) for x in range(w)], uv, np.zeros((len(pos), n)))
        c = c.clip(value(c.pos))
        if hem:
            c = turn_in(c, hem)
        c.w = np.zeros((len(c.pos), n))
        if rigid:
            c.w[:, t.names.index('Head')] = 1
        else:
            c.w[:] = t.bones_at(c.pos, 30, .02)
        return c


def turn_in(c, d):
    """A strip along every open edge that turns inwards, so that cloth looks as if it had a thickness."""
    count = {}
    for f in c.faces:
        for a, b in zip(f, f[1:] + f[:1]):
            count[(a, b)] = 1
    free = [(a, b) for a, b in count if (b, a) not in count]
    if not free:
        return c
    n = c.normals()
    ids = sorted({i for e in free for i in e})
    new = {i: len(c.pos) + k for k, i in enumerate(ids)}
    pos = np.concatenate([c.pos, c.pos[ids] - n[ids] * d])
    some = {}
    o = 0
    for f in c.faces:
        for k, i in enumerate(f):
            some[i] = c.uv[o + k]
        o += len(f)
    faces = c.faces + [(b, a, new[a], new[b]) for a, b in free]
    uv = np.concatenate([c.uv] + [np.array([some[b], some[a], some[a], some[b]]) for a, b in free])
    return Cut(pos, faces, uv, np.concatenate([c.w, c.w[ids]]))


def line(p, front, back, side=None):
    """Below 0 above a slanted hat line: its height at the forehead, at the back, and optionally over the ears."""
    k = np.clip((p[:, 2] + .045) / .18, 0, 1)
    y = back + (front - back) * k
    if side is not None:
        y = y + (side - (front + back) / 2) * np.sin(np.pi * k)
    return y - p[:, 1]


def angle(p):
    return np.degrees(np.arctan2(p[:, 0], p[:, 2] - .050))


def rim(cut):
    """The outer open edge of a piece as one ring of points, Blender axes, starting anywhere."""
    nxt = {}
    seen = set()
    for f in cut.faces:
        for e in zip(f, f[1:] + f[:1]):
            seen.add(e)
    for a, b in seen:
        if (b, a) not in seen:
            nxt[a] = b
    best = []
    while nxt:
        a = next(iter(nxt))
        ring = []
        while a in nxt:
            ring.append(a)
            a = nxt.pop(a)
        if len(ring) > len(best):
            best = ring
    return cut.pos[best]


# ---------------------------------------------------------------- hats

def hats(t, S):
    g = S.grid(1.55)
    k = t.kit
    up = np.clip(g.up, 0, 1)

    # Woollen hat with a fold.
    fold = lambda p: line(p, 1.678, 1.618)
    d = -fold(g.p.reshape(-1, 3)).reshape(g.s.shape)
    cuff = band(d, -1, .044, .004)
    R = g.s + .007 + .008 * cuff + .012 * up ** 3 * (1 - .5 * np.cos(np.radians(g.a)))
    c = g.cut(t, R, fold)
    t.add('beanie', c, sewn(t, c, 'beanie', 'hat', 'band', lambda w: (
        .0016 * np.abs(np.sin(w.round * 100)) * (w.y < 1.74) + .0010 * np.abs(np.sin(w.y * 700)) * (w.hem > .044),
        (w.hem < .044) * 1.0, 1 - .35 * band(w.hem, .040, .048, .003)), light=.55, fold=.3, weave=.9, rough=.96, size=384), 700)
    k.node, k.bone = 'bobble', 'Head'
    k.ball(.024, 10, 6, m=xf((0, -.047, CENTRE[1] + g.s[0].mean() + .030), scale=(1, 1, .9)), mat=fabric('bobble', 'band', light=.6, fold=1.5, weave=3, rough=1, vary=.5, pattern=False))

    # Cap with a visor.
    edge = lambda p: line(p, 1.690, 1.650)
    c = g.cut(t, g.s + .006 + .014 * up ** 2 + .006 * np.cos(np.radians(g.a)) * (1 - up), edge)
    t.add('cap', c, sewn(t, c, 'cap', 'hat', 'band', lambda w: (
        seam(np.abs(np.sin(w.round * np.pi * 1.5)), 0, .03, .0012) + seam(w.hem, .018, .002), 0.0, 1.0), light=.55, fold=.2, weave=.4, size=384), 480)
    visor = slots(fabric('visor_cloth', 'band', light=.5, fold=.1, weave=.3, pattern=False), 'band', pattern=False)
    k.node, k.bone = 'cap', 'Head'
    rows = []
    for i in range(4):
        f = i / 3
        row = []
        for s in range(13):
            a = math.radians(-64 + 128 * s / 12)
            r0 = np.array([math.sin(a) * .088, .050 + math.cos(a) * .102])
            out = f * (.068 * math.cos(a * .98) ** .7)
            y = 1.691 - .010 * f - .020 * (math.sin(a) ** 2) * (1 + .3 * f) - .010 * f * f
            row.append(Vector((r0[0] * (1 + .04 * f), -(r0[1] + out), y)))
        rows.append(row)
    top = rows
    low = [[p - Vector((0, 0, .004)) for p in r] for r in rows]
    k.loft([a + b[::-1] for a, b in zip(top, low)], mat=visor)
    k.cyl(.006, .004, seg=8, bevel=0, m=xf((0, -.050, CENTRE[1] + g.s[0].mean() + .021)), mat=visor)

    # Wide-brimmed hat and bucket hat share a crown.
    felt = lambda name: fabric(name, 'hat', light=.5, fold=.25, weave=.3, rough=.9, vary=.25, pattern=False)
    for name, front, tall, wide in (('brim', 1.694, .052, .078), ('bucket', 1.688, .016, .050)):
        edge = lambda p: line(p, front, front - .020)
        pinch = np.exp(-(g.x / .020) ** 2) * np.clip((g.z + .02) / .08, 0, 1) if name == 'brim' else 0
        lift = up ** 1.5 * tall
        c = g.cut(t, np.maximum(g.s + .008 + lift - .024 * pinch * up ** 2, g.s + .004), edge, hem=0)
        m = felt(name) if name == 'brim' else fabric(name, 'hat', light=.5, fold=.3, weave=.6)
        ring = rim(c)
        t.add(name, c, m, 420)
        ring = ring[np.argsort(np.arctan2(ring[:, 0], ring[:, 2] - .05))]
        a = np.arctan2(ring[:, 0], ring[:, 2] - .05)
        want = np.linspace(-np.pi, np.pi, 28, endpoint=False)
        ring = np.stack([np.interp(want, a, ring[:, i], period=2 * np.pi) for i in range(3)], 1)
        out = np.stack([np.sin(want), np.zeros(28), np.cos(want)], 1)
        rows = []
        for f in (0, .35, .7, 1, 1.0, 0):
            under = -.005 if len(rows) > 3 else 0
            y = (.030 * np.sin(want) ** 2 * f ** 2 - .010 * f) if name == 'brim' else -.034 * f
            rows.append([Vector((q[0], -q[2], q[1])) for q in ring + out * (wide * f * (1 + .12 * np.cos(want) ** 2))[:, None] + np.stack([0 * y, y + under, 0 * y], 1)]
                        if not np.isscalar(y) else
                        [Vector((q[0], -q[2], q[1] + y + under)) for q in ring + out * wide * f])
        k.node, k.bone = name, 'Head'
        k.loft(rows, cap=False, mat=m)
        mid = [Vector((q[0], -q[2], q[1] + .012)) + Vector((o[0], -o[2], 0)) * .002 for q, o in zip(ring, out)]
        k.ribbon(mid, [Vector((o[0], -o[2], .15)) for o in out], .022, .003, closed=True,
                 mat=fabric(name + '_band', 'band', light=.5, fold=.2, weave=.4, pattern=False))

    # Flyer's cap: leather over the ears, wool at the edge.
    g = S.grid(1.50, h=30)

    def flaps(p):
        a = np.abs(angle(p))
        low = np.interp(a, [0, 42, 58, 72, 100, 118, 180], [1.680, 1.678, 1.640, 1.560, 1.555, 1.600, 1.590])
        return low - p[:, 1]
    d = -flaps(g.p.reshape(-1, 3)).reshape(g.s.shape)
    c = g.cut(t, g.s + .006 + .006 * band(d, -1, .016, .004), flaps)
    t.add('flyer', c, sewn(t, c, 'flyer', 'hat', 'band', lambda w: (
        seam(np.abs(w.x), .040, .003, .0016) * (w.y > 1.68) + .003 * band(w.hem, -1, .015) * np.random.default_rng(0).random(len(w.x)),
        (w.hem < .015) * 1.0, 1.0), light=.5, fold=.35, rough=.6, weave=.1, size=512), 720)

    # Kerchief, tied behind.
    edge = lambda p: line(p, 1.690, 1.606)
    c = g.cut(t, g.s + .004, edge, hem=.004)
    cloth = sewn(t, c, 'kerchief', 'scarf', 'band', lambda w: (seam(w.hem, .010), 0.0, 1.0), light=.55, fold=.6, weave=.5, size=384)
    t.add('kerchief', c, cloth, 420)
    k.node, k.bone = 'kerchief', 'Head'
    k.ball(.012, 8, 5, m=xf((0, .058, 1.612), scale=(1.4, .9, .9)), mat=cloth)
    for sx in (1, -1):
        k.loft([[Vector((sx * x + w * c1, .056 + d, z)) for w, c1 in ((-w1, 1), (w1, 1))] + [Vector((sx * x + w * c1, .060 + d, z)) for w, c1 in ((w1, 1), (-w1, 1))]
                for x, d, z, w1 in ((.004, .004, 1.612, .005), (.018, .012, 1.575, .013), (.024, .004, 1.530, .017), (.032, .006, 1.505, .003))], mat=cloth)

    # Balaclava.
    g = S.grid(1.452, h=38, w=64, smooth=.7, fill=3)

    def slot(p):
        a = angle(p)
        e = np.sqrt((a / 47) ** 4 + ((p[:, 1] - 1.6385 - .004 * np.cos(np.radians(a * 3))) / .020) ** 4) ** .5
        return np.where(p[:, 2] > .05, 1 - e, -1)
    # A coarse net must clear the tip of the nose and the ears between its knots.
    high = nd.gaussian_filter(nd.maximum_filter(g.r, (3, 3), mode=('nearest', 'wrap')), .6, mode=('nearest', 'wrap'))
    c = g.cut(t, np.maximum(g.s, high) + .0045, slot, rigid=False, hem=.004)
    t.add('balaclava', c, sewn(t, c, 'balaclava', 'hat', 'band', lambda w: (.0008 * np.abs(np.sin(w.y * 600)), 0.0, 1.0),
                               light=.55, fold=.3, weave=.9, rough=.97, size=512), 1000)


# ---------------------------------------------------------------- faces

def masks(t, S):
    k = t.kit
    # Neckerchief over the nose.
    g = S.grid(1.462, h=40, w=64, smooth=.8, fill=5)
    front = np.exp(-(g.a / 40) ** 4)
    hang = np.maximum.accumulate(np.where(g.y < 1.625, g.s, 0), 0)
    s = g.s * (1 - front) + np.where(g.y < 1.60, np.maximum(hang - (1.60 - g.y) * .10, g.s), g.s) * front

    def edge(p):
        a = np.abs(angle(p))
        high = np.interp(a, [0, 14, 40, 80, 180], [1.622, 1.612, 1.603, 1.606, 1.606])
        low = np.interp(a, [0, 25, 60, 95, 180], [1.480, 1.492, 1.535, 1.565, 1.574])
        return np.maximum(p[:, 1] - high, low - p[:, 1])
    c = g.cut(t, s + .005, edge, rigid=False, hem=.004)
    c.w[:] = 0
    c.w[:, t.names.index('Head')] = 1
    t.add('mask', c, sewn(t, c, 'mask', 'scarf', 'band', lambda w: (
        .0022 * np.sin(w.y * 260 + 2 * np.cos(w.round * 9)) * np.clip((np.abs(w.x) - .02) / .04, 0, 1), 0.0, 1.0), light=.55, fold=.7, weave=.5, size=512), 620)

    # Half mask with two filters.
    g = S.grid(1.50, h=46, w=84, smooth=1.0, fill=5)

    def half(p):
        a = angle(p)
        return np.sqrt((a / 38) ** 2 + ((p[:, 1] - 1.578) / .046) ** 2) + .25 * np.clip((p[:, 1] - 1.578) / .046, 0, 1) * np.abs(a) / 38 - 1
    v = np.clip(-half(g.p.reshape(-1, 3)).reshape(g.s.shape), 0, 1)
    c = g.cut(t, g.s + .003 + .016 * v ** .5, half, hem=.004)
    t.add('respirator', c, plastic('rubber', 'strap', light=.35, rough=.65, chips=.05), 340)
    k.node, k.bone = 'respirator', 'Head'
    hard, cap_ = plastic('filter', 'trim', light=.5), plastic('filter_cap', 'accent', light=.55)
    k.cyl(.017, .020, seg=12, bevel=.003, m=xf((0, -.186, 1.566), (75, 0, 0)), mat=hard)
    k.cyl(.012, .006, seg=10, bevel=.001, m=xf((0, -.197, 1.563), (75, 0, 0)), mat=cap_)
    for sx in (1, -1):
        m = xf((.052 * sx, -.160, 1.556), (72, 0, 42 * sx))
        k.cyl(.029, .024, seg=14, bevel=.003, m=m, mat=hard)
        k.cyl(.024, .006, seg=14, bevel=.002, m=m @ xf((0, 0, .015)), mat=cap_)
    strap = leather('face_strap', light=.4)
    around(k, S, strap, lambda a: 1.592 + .030 * (1 - math.cos(a)) / 2, 34, 326, .013, .002)

    # Goggles.
    k.node, k.bone = 'goggles', 'Head'
    frame, rubber, glass = metal('goggle_frame'), plastic('goggle_rubber', 'strap', light=.35, rough=.7, chips=0), slots(lens('goggle_glass', '#808080', .08), 'lens', pattern=False)
    for sx in (1, -1):
        m = xf((.034 * sx, -.138, 1.640), (90, 0, 13 * sx))
        k.lathe([(.030, -.010), (.031, .006), (.027, .010)], 14, m=m, mat=rubber)
        # The lathe closes both ends: the lid has to lie under the glass.
        k.lathe([(.027, .006), (.0285, .008), (.0285, .021), (.026, .023), (.023, .021), (.0225, .013)], 14, m=m, mat=frame)
        k.lathe([(.024, .0195), (.014, .0215), (0, .0225)], 14, m=m, mat=glass)
    k.box((.016, .010, .008), .002, 1, m=xf((0, -.156, 1.642)), mat=frame)
    around(k, S, slots(leather('goggle_strap', light=.45), 'band', pattern=False), lambda a: 1.641 + .012 * (1 - math.cos(a)) / 2, 33, 327, .024, .003, lift=.004)

    # Glasses.
    k.node, k.bone = 'glasses', 'Head'
    wire, see = metal('glasses_frame', rough=.3), slots(lens('glasses_glass', '#808080', .05), 'lens', pattern=False)
    for sx in (1, -1):
        m = xf((.033 * sx, -.150, 1.638), (90, 0, 9 * sx))
        k.torus(.0215, .0020, 16, 5, m=m, mat=wire)
        k.lathe([(.021, 0), (0, .0012)], 16, m=m, mat=see)
        k.tube([(.0545 * sx, -.144, 1.642), (.076 * sx, -.118, 1.643), (.083 * sx, -.050, 1.642), (.084 * sx, -.034, 1.632)], .0018, 4, mat=wire)
    k.tube([(-.012, -.153, 1.641), (0, -.157, 1.644), (.012, -.153, 1.641)], .0020, 4, mat=wire)

    # One dark glass across both eyes, with a lit rim.
    k.node, k.bone = 'visor', 'Head'
    m = xf((0, -.054, 1.640), scale=(.96, 1.06, 1))
    k.shell([(.099, -.021), (.107, 0), (.103, .023)], .004, -62, 62, 12, m=m, mat=slots(lens('visor_glass', '#808080', .06), 'lens', pattern=False))
    k.shell([(.102, .022), (.109, .026), (.104, .031)], .006, -66, 66, 10, m=m, mat=plastic('visor_frame', 'trim', light=.5))
    lit = slots(glow('visor_light', '#ffffff', 1), 'glow', pattern=False, glow=True)
    for sx in (1, -1):
        k.box((.010, .040, .034), .004, 1, m=xf((.093 * sx, -.078, 1.641), (0, 0, 14 * sx)), mat=plastic(f'visor_arm{sx}', 'trim', light=.5))
        k.box((.004, .026, .006), .001, 1, m=xf((.100 * sx, -.081, 1.641), (0, 0, 14 * sx)), mat=lit)

    # Eye patch.
    k.node, k.bone = 'patch', 'Head'
    hide = leather('eyepatch', light=.4)
    k.ball(.025, 10, 5, m=xf((.034, -.128, 1.638), (0, 0, 12), (1, .75, .95)), cut=(-90, 90), mat=hide)
    # From the patch over the ear, low round the back, and high over the other brow.
    turn, high = [0, 36, 60, 95, 140, 180, 225, 265, 300, 325, 345, 380], [1.650, 1.650, 1.660, 1.669, 1.660, 1.655, 1.668, 1.690, 1.704, 1.698, 1.682, 1.650]
    around(k, S, hide, lambda a: np.interp(math.degrees(a), turn, high), 36, 372, .006, .0015, n=30)

    # Headphones with a microphone.
    k.node, k.bone = 'headset', 'Head'
    shell_, pad = plastic('headset', 'accent', light=.55), plastic('headset_pad', 'strap', light=.35, rough=.8, chips=0)
    arc = [(math.sin(a) * .094, -.036 + .010 * math.cos(a), 1.664 + math.cos(a) * .098) for a in [math.radians(q) for q in range(-92, 93, 23)]]
    k.ribbon(arc, [Vector((p[0], 0, p[2] - 1.664)) for p in arc], .024, .006, mat=shell_)
    for sx in (1, -1):
        m = xf((.090 * sx, -.038, 1.632), (0, 90 * sx, 0))
        k.cyl(.030, .012, seg=12, bevel=.004, m=m, mat=pad)
        k.cyl(.027, .016, seg=12, bevel=.005, m=m @ xf((0, 0, .012)), mat=shell_)
    k.tube([(.100, -.050, 1.622), (.098, -.100, 1.585), (.070, -.145, 1.566)], .0028, 5, mat=pad)
    k.ball(.0075, 7, 5, m=xf((.066, -.149, 1.565)), mat=pad)


def around(k, S, mat, height, a0, a1, width, thick, lift=.002, n=22):
    """A strap round the back of the head. height(angle in radians)."""
    ps, ns = [], []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        at, out = np.array([0, height(a), .050]), np.array([math.sin(a), 0, math.cos(a)])
        q = S.look(at, out)
        p = at + out * (q[0] if q else .085)
        ps.append(Vector((p[0], -p[2], p[1])))
        ns.append(Vector((out[0], -out[2], 0)))
    # A tight strap does not follow every hollow.
    for _ in range(3):
        ps = [ps[0]] + [max(p, (a + b) / 2, key=lambda q: Vector((q.x, q.y + .05)).length) for a, p, b in zip(ps, ps[1:], ps[2:])] + [ps[-1]]
    k.ribbon(ps, ns, width, thick, lift=lift, mat=mat)


# ---------------------------------------------------------------- beards

def beards(t, S):
    """Four beards as shells on the skin; anything shorter is painted on."""
    f = Field(1.44)
    w, h = 176, 150
    u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
    at, out = f.rays(u, v)
    # Only the front half matters.
    skin = np.zeros((h, w))
    a = (u - .5) * 360
    for i in np.ndindex(h, w):
        if abs(a[i]) < 105 and v[i] > f.cap * .8:
            q = S.look(at[i], out[i])
            skin[i] = q[0] if q else 0
    y = at[..., 1]
    ix = nd.distance_transform_edt(skin <= 0, return_distances=False, return_indices=True)
    full = skin[tuple(ix)]
    b = np.abs(a)
    # Every outline as metres to the edge, below 0 outside: joined with max, cut with min.
    side = lambda limit: (limit - b) * .00148
    lips = (np.sqrt((a / 15) ** 2 + ((y - 1.5665) / .0085) ** 2) - 1) * .0085
    # The two halves of a moustache are thickest beside the nose and run out in a point.
    middle = np.interp(b, [0, 8, 16, 24, 33], [1.5840, 1.5840, 1.5790, 1.5675, 1.5520])
    lip = lambda ends: np.interp(b, [0, 6, 16, 25, 33], [.0060, .0085, .0088, *ends]) - np.abs(y - middle)
    tash = np.minimum(lip((.009, .009)), side(26))
    cheek = np.interp(b, [0, 16, 24, 45, 66, 82, 100], [1.552, 1.556, 1.584, 1.588, 1.606, 1.640, 1.68])
    cheek = nd.gaussian_filter1d(cheek, 3, axis=1)
    jaw = np.minimum(cheek - y, side(86))
    # The lower edge follows the jaw up to the ear.
    lower = {'beard': [1.488, 1.493, 1.522, 1.566], 'longbeard': [1.440, 1.462, 1.518, 1.566], 'goatee': [1.490, 1.505, 1.53, 1.56]}
    strands = .0016 * np.sin(a * 1.9 + 3 * np.sin(y * 120)) + .0012 * np.sin(a * 4.3 + 1.7)
    hair = fabric('beard', 'beard', light=.5, fold=.5, weave=2.5, vary=.5, rough=.85, pattern=False)
    chin = np.exp(-(b / 26) ** 2)
    full_jaw = np.minimum(np.maximum(jaw, tash), lips)
    for name, edge, thick, tris in (
            ('beard', full_jaw, .007 + .010 * chin * np.clip((1.57 - y) / .04, 0, 1), 560),
            ('longbeard', full_jaw, .008 + .016 * chin * np.clip((1.57 - y) / .03, 0, 1), 660),
            ('moustache', np.minimum(lip((.0062, .0004)), lips), .0045 + .0050 * np.clip((33 - b) / 14, 0, 1), 260),
            ('goatee', np.minimum(np.maximum(np.minimum(side(20), 1.557 - y), tash), lips), .006 + .010 * chin * np.clip((1.555 - y) / .03, 0, 1), 380)):
        s = full.copy()
        if name in lower:
            # Below the chin it hangs from where the chin is widest.
            deep = np.maximum.accumulate(np.where((y < 1.548), full, 0), 0)
            fall = {'longbeard': .16, 'beard': .75, 'goatee': .55}[name]
            s = np.where(y < 1.548, np.maximum(full, deep - fall * np.clip(1.535 - y, 0, 1) - .10 * np.clip(b - 12, 0, 90) / 100 * np.clip(1.535 - y, 0, .06) / .06), full)
            # Ends in tufts, not on a line.
            tuft = .0035 * np.abs(np.sin(a * .16 + .6 * np.sin(a * .07))) * np.exp(-(b / 40) ** 2)
            edge = np.minimum(edge, y - nd.gaussian_filter1d(np.interp(b, [0, 20, 45, 86], lower[name]), 3, axis=1) - tuft)
        r = np.where(edge > 0, s + thick + strands, 0)
        R, _, ends, edge = shell(r, r * 0 + .5, full, f, rim=.0045, close=1, smooth=1.0, ragged=0, far=edge, loose=.018)
        p, tr, edge = surface(R, ends, f, 1, edge)
        p, tr = decimate(p, tr.tolist(), tris, .55 * np.exp(-(edge / .006) ** 2), True)
        uv = f.place(p)[tr].reshape(-1, 2)
        c = Cut(p, [tuple(int(i) for i in q) for q in tr], uv, np.zeros((len(p), len(t.names))))
        c.w[:, t.names.index('Head')] = 1
        t.add(name, c, hair)


# ---------------------------------------------------------------- round the neck

def scarves(t, S):
    k = t.kit
    wool = fabric('scarf', 'scarf', 'band', light=.55, fold=.5, weave=1.0, rough=.96)
    roll(t, 'scarf', wool, .078, .070, .025, 1.482, z0=.026, seed=21, tilt=.020, wave=.06, flat=1.2)
    roll(t, 'scarf', wool, .074, .068, .021, 1.512, z0=.030, seed=22, tilt=.026, wave=.07, flat=1.1)
    # The ends: one in front, one thrown over the shoulder.
    k.node, k.bone = 'scarf', None
    for pts, wide in ((((.030, -.118, 1.470), (.045, -.150, 1.420), (.050, -.158, 1.340), (.046, -.150, 1.245), (.050, -.148, 1.200)), .040),
                      (((-.040, .050, 1.490), (-.055, .085, 1.450), (-.062, .118, 1.370), (-.070, .125, 1.285)), .044)):
        s = -1 if pts[0][1] < 0 else 1
        k.loft([[Vector((x + o * wide * (.6 + .4 * min(1, i)), y + d * s, z)) for o, d in ((-1, 0), (-.3, .006), (.4, -.002), (1, .003), (1, .009), (.4, .005), (-.3, .013), (-1, .007))]
                for i, (x, y, z) in enumerate(pts)], mat=wool)
    over = t.metres(t.h.pos)[:13380]
    c = drape(t, over, lambda a: .20 + .05 * np.cos(a) + .03 * np.cos(3 * a), columns=32, rows=6, neck=(.082, .074), y0=1.496, ease=.022, folds=.012, seed=31, hang=.2)
    m = sewn(t, c, 'shemagh', 'scarf', 'band', lambda w: (.0012 * np.abs(np.sin(w.hem * 160)), band(w.hem, .012, .020), 1.0), light=.55, fold=.7, weave=.8, rough=.95, size=512)
    t.add('shemagh', c, m)
    roll(t, 'shemagh', m, .084, .076, .031, 1.492, z0=.026, seed=33, tilt=.022, wave=.09, flat=1.2)


def everything(t, S):
    for f in (hats, masks, beards, scarves):
        f(t, S)
