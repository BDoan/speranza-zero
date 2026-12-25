"""What the staff of the grand hotel wears. They still open every morning at six.

A tailcoat with gold wherever there was room for it, a page's tunic, a reception bell for a hat, luggage,
and the top hat and curled moustache that any villain can borrow. Sizes are metres on the lifter's body.
"""
import math

import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from folk_body import triangles
from folk_clothes import (ARMS, AXIS, TOP, belt, hull_radius, leather, metal, plastic, smooth_step)
from folk_head import line, rim
from folk_wear import Where, band, fabric, seam, sewn, sheet, slots
from kit import xf
from people import trunk_tree

SUIT = 'toigo_male_double-breasted_suit'


class Cloth:
    """The outside of a piece that has been sewn already, to put things on. Blender axes, + = the wearer's left."""

    def __init__(self, t, node):
        parts = [o for o in t.kit.parts if o['node'] == node and o['bone'] == '*']
        self.tree = trunk_tree(parts, {i for i, q in enumerate(t.names) if q.split('_')[0] in ARMS})
        self.sleeves = trunk_tree(parts, set())

    def _hit(self, o, d, tree=None):
        q, n = (tree or self.tree).ray_cast(Vector(o), Vector(d), 1.5)[:2]
        if q is None:
            return Vector(o) + Vector(d) * .57, -Vector(d)
        return q, n if n.dot(Vector(d)) < 0 else -n

    def at(self, a, y):
        """Seen from the middle of the trunk: angle in degrees from the front, and height."""
        d = Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0))
        return self._hit(Vector((0, .018, y)) + d * .7, -d)

    def front(self, x, y):
        return self._hit((x, -.7, y), (0, 1, 0), self.sleeves)

    def back(self, x, y):
        return self._hit((x, .7, y), (0, -1, 0), self.sleeves)

    def under_arm(self, a, y):
        """Like `at`, but from within, because outside an arm may be in the way."""
        d = Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0))
        q, n = self._hit((0, .018, y), d, self.sleeves)
        return q, -n

    def above(self, x, y=-.012):
        return self._hit((x, y, 2), (0, 0, -1), self.sleeves)


def face(q, n, up=(0, 0, 1)):
    """A frame that lies on a surface: x across, y down, z out."""
    n = Vector(n).normalized()
    x = Vector(up).cross(n).normalized()
    m = Matrix((x, n.cross(x).normalized() * -1, n)).transposed().to_4x4()
    if m.to_3x3().determinant() < 0:
        m = Matrix((x, n.cross(x).normalized(), n)).transposed().to_4x4()
    m.translation = q
    return m


def studs(t, node, places, mat, r=.0105):
    """Domed buttons."""
    k = t.kit
    k.node, k.bone = node, None
    for q, n in places:
        k.ball(r, 8, 3, m=face(q - n * .001, n) @ Matrix.Diagonal((1, 1, .62, 1)), cut=(0, 90), mat=mat)


def gold(name, slot='trim', **k):
    """Braid, cord and buttons: thread and brass in the second colour."""
    return slots(fabric(name, slot, light=.62, fold=.15, weave=1.6, rough=.55, vary=.25, grime=.25, pattern=False, **k), slot, pattern=False)


def brass(name, slot='trim'):
    return metal(name, slot, rough=.3, light=.62)


# ---------------------------------------------------------------- clothes

def tail(t, top, side, waist=1.075, low=.38, rows=12, columns=13):
    """One of the two tails: its front edge runs back in a curve, its tip hangs behind the knee."""
    body = np.concatenate([top, t.metres(t.h.pos)[:13380]])
    body = body[t.limbs(body)[0] < .3]
    r = np.random.default_rng(11 + side)
    ph, amp = r.uniform(0, 6.28, 3), r.uniform(.7, 1.2, 3)
    P, W = np.zeros((rows, columns, 3)), np.zeros((rows, columns, len(t.names)))
    hip, thigh = t.names.index('pelvis'), t.names.index('thigh_l' if side > 0 else 'thigh_r')
    for i in range(rows):
        f = i / (rows - 1)
        y = waist + (low - waist) * f
        a0, a1 = 64 + 56 * smooth_step(f / .72) + 9 * f, 184 - 7 * f ** 1.6
        a = np.radians(np.linspace(a0, a1, columns)) * side
        rad = hull_radius(body[np.abs(body[:, 1] - y) < .035], a, AXIS) - .010 + .022 * min(1, f * 5) + .085 * f ** 1.4
        wave = .012 * min(1, f * 1.6) * sum(amp[k] * np.sin(n * a + ph[k]) for k, n in enumerate((6, 9, 14))) / 2
        # Between the legs it hangs straight, not round the hollow.
        rad = rad + wave + .012 * f * np.clip((np.abs(np.degrees(a)) - 160) / 20, 0, 1)
        drop = -.070 * f ** 3 * np.linspace(0, 1, columns)
        P[i] = np.stack([AXIS[0] + np.sin(a) * rad, y + drop, AXIS[1] + np.cos(a) * rad], 1)
        k = .55 * smooth_step(f / .5)
        W[i, :, hip], W[i, :, thigh] = 1 - k, k
    if side < 0:
        P, W = P[:, ::-1], W[:, ::-1]
    return sheet(P, W)


def tailcoat(t):
    """Short in front, two long tails behind."""
    c = t.cut('outfits', SUIT, lambda lo, hi, n: hi[1] > 1.35 and n > 1000)
    whole = c.pos.copy()
    a = np.arctan2(c.pos[:, 0], c.pos[:, 2] - AXIS[1])
    c = c.clip(1.035 + .062 * smooth_step((np.cos(a) - .15) / .55) - c.pos[:, 1])
    c.grow(.006)
    tree = BVHTree.FromPolygons([Vector(p) for p in c.pos], np.asarray(triangles(c.faces)).tolist())

    # One half of the front lies under the other, and both under the lapels. What nobody sees is left out, and the rest of
    # it goes a little deeper: with few triangles the layers would cross.
    n = c.normals()
    n *= np.where((n * (c.pos - [0, 0, AXIS[1]]))[:, [0, 2]].sum(1) < 0, -1, 1)[:, None]
    below = (c.pos[:, 2] > .035) & (c.pos[:, 1] < 1.47) & (t.limbs(c.pos)[0] < .5)
    below &= np.array([tree.ray_cast(Vector(p + m * .0008), Vector(m), .03)[0] is not None for p, m in zip(c.pos, n)])
    c.pos = c.pos - n * (.005 * c.relax(2, field=below.astype(float)))[:, None]
    c = c.without(c.relax(3, field=below.astype(float)) > .97)

    def folded(w, where):
        out = np.zeros(len(w.p))
        for i in np.flatnonzero(where):
            q, n = tree.find_nearest(Vector(w.p[i]))[:2]
            out[i] = tree.ray_cast(q - n * .0008, -n, .0095)[0] is not None
        return out

    def fn(w):
        # Lapels and collar are where the cloth lies double, but not where one half of the front lies over the other.
        lapel = folded(w, (w.y > 1.187) & (w.sleeve < .5) & ((w.z > .035) | (w.y > 1.44)) &
                       ~((w.y < 1.302) & (w.x > np.interp(w.y, [1.190, 1.210, 1.270, 1.302], [-.063, -.050, -.012, .002]))))
        cuff = np.maximum(band(w.arm, .448, 9), band(w.arm, .428, .436)) * (w.sleeve > .5)
        hem = band(w.hem, -1, .009) * (w.sleeve < .5) * (w.z > .02)
        return .0016 * np.maximum(cuff, hem), np.maximum(np.maximum(lapel, cuff), hem), 1.0
    t.add('tails', c, sewn(t, c, 'tails', 'top', 'trim', fn, normal=t.tex + 'outfit_toigo_male_double-breasted_suit_normal.jpg',
                           light=.5, fold=.35, weave=.3, rough=.8, size=1280), 1500)
    for side in (1, -1):
        q = tail(t, whole, side)
        edge = lambda w: np.minimum(w.hem, w.front)
        t.add('tails', q, sewn(t, q, f'tails_tail{side}', 'top', 'trim', lambda w: (
            seam(edge(w), .016, .003), band(edge(w), -1, .013) * (w.y < 1.0), 1.0), light=.5, fold=.45, weave=.3, rough=.8, size=512))
    on = Cloth(t, 'tails')
    k = t.kit

    # A broad sash in pleats under the coat.
    n, heights = 40, (.978, 1.020, 1.066, 1.112)
    q = np.linspace(-np.pi, np.pi, n, endpoint=False)
    skin = t.metres(t.h.pos)[:13380]
    skin = skin[t.limbs(skin)[0] < .3]
    P = np.zeros((len(heights), n, 3))
    for i, y in enumerate(heights[::-1]):
        # Under the coat, whose hem falls away to the sides.
        rad = hull_radius(skin[np.abs(skin[:, 1] - y) < .03], q, AXIS) + .012 - .020 * smooth_step((np.abs(q) - .55) / .5) * (y > 1.05) - .022 * smooth_step((np.abs(q) - 1.6) / .8)
        P[i] = np.stack([AXIS[0] + np.sin(q) * rad, np.full(n, y), AXIS[1] + np.cos(q) * rad], 1)
    c = sheet(P, np.zeros((len(heights), n, len(t.names))), wrap=True)
    c.w = t.bones_at(c.pos, 30, .03)
    t.add('tails', c, sewn(t, c, 'tails_sash', 'accent', 'accent', lambda w: (
        .0022 * np.abs(np.sin((w.y + .004 * np.sin(w.round * 9)) * 190)), 0.0, 1.0), light=.5, fold=.5, weave=.2, rough=.6, size=384, pattern=False))

    button = brass('tails_button')
    studs(t, 'tails', [on.front(x, y) for x in (-.056, .038) for y in (1.122, 1.166)] + [on.at(a, 1.062) for a in (164, 196)], button)

    # Boards on the shoulders, with a fringe of thick thread.
    braid = gold('tails_braid')
    fringe = gold('tails_fringe', bump=lambda n: _comb(n))
    for s in (1, -1):
        k.node, k.bone = 'tails', None
        p0, n0 = on.above(.112 * s)
        p1, n1 = on.above(.200 * s)
        up = (n0 + n1).normalized()
        m = face((p0 + p1) / 2 + up * .005, up, (0, 1, 0))
        long = (p1 - p0).length
        k.box((long, .056, .009), .003, 1, m=m, mat=braid)
        tip = p1 + up * .008
        m = face(tip, up, (0, 1, 0))
        k.cyl(.041, .013, seg=16, bevel=.003, m=m, mat=braid)
        # Hangs from the edge of the round end, all the way round except towards the neck.
        turn = [math.radians(-125 + 250 * i / 22) for i in range(23)]
        rows = []
        for f, r in ((0, .040), (.5, .047), (1, .049)):
            rows.append([tip + Vector((math.cos(a) * r * s, math.sin(a) * r, -.004 - f * (.046 + (.008 if i % 2 else 0)) - .018 * max(0, math.cos(a)) * f)) + up * -.002 for i, a in enumerate(turn)])
        k.loft(rows, closed=False, mat=fringe)

    # A cord from the right shoulder to the breast, twice.
    k.node, k.bone = 'tails', None
    for sag, end, thick in ((.085, 1.262, .0052), (.150, 1.240, .0046)):
        way = []
        for i in range(13):
            f = i / 12
            q, n = on.front(-.158 + .105 * f, 1.448 + (end - 1.448) * f - sag * 4 * f * (1 - f) * .5)
            way.append(q + n * .010)
        k.tube(way, thick, 5, mat=braid)
    # What he has awarded himself: a badge with his name and two medals.
    q, n = on.front(.110, 1.335)
    k.box((.056, .017, .005), 0, 1, m=face(q + n * .005, n), mat=slots(plastic('tails_badge', 'under', light=.8, rough=.4, chips=.1), 'under', pattern=False))
    for i, x in enumerate((.090, .124)):
        q, n = on.front(x, 1.292)
        m = face(q + n * .005, n)
        k.box((.016, .024, .004), 0, 1, m=m, mat=slots(fabric(f'tails_ribbon{i}', 'accent' if i else 'under', light=.6, fold=.1, pattern=False), 'accent' if i else 'under', pattern=False))
        k.cyl(.011, .004, seg=9, bevel=0, m=m @ xf((0, .021 if m.to_3x3().col[1].z < 0 else -.021, .001)), mat=button)


def _comb(n):
    """Threads side by side round the end of a shoulder board."""
    p = n.new('SeparateXYZ', Vector=n.coord()).outputs
    a = n.math('ARCTAN2', n.math('ADD', p[1], .012), n.math('SUBTRACT', n.math('ABSOLUTE', p[0]), .200))
    return n.math('MULTIPLY', n.math('ABSOLUTE', n.math('SINE', n.math('MULTIPLY', a, 22))), .0030)


def tunic(t):
    """Buttoned up to the chin in two rows, with braid between them."""
    c = t.cut('outfits', 'male_casualsuit02', TOP).fine(1)
    c.relax(6)
    a = np.arctan2(c.pos[:, 0], c.pos[:, 2] - AXIS[1])
    c = c.clip(1.0 - .030 * np.exp(-(a / .35) ** 2) - c.pos[:, 1])
    w = Where(t, c.pos)
    c.grow(.006 + .003 * band(w.arm, .1, .45, .1))
    rows = [1.060 + .066 * i for i in range(6)]
    half = lambda y: .040 + .050 * np.clip((y - 1.0) / .4, 0, 1)

    def fn(w):
        front = (w.z > .03) * (w.sleeve < .5)
        braid = sum(band(w.y, y - .0055, y + .0055) for y in rows) * (np.abs(w.x) < half(w.y) + .004) * front
        edge = np.maximum(band(w.hem, -1, .011) * (w.sleeve < .5), np.maximum(band(w.cuff, -1, .010), band(w.cuff, .046, .054)) * (w.sleeve > .5))
        side = band(np.abs(np.abs(w.x) - half(w.y) - .013), -1, .0030) * front * (w.y < 1.445)
        out = np.maximum(np.maximum(braid, edge), side)
        return .0020 * out + seam(np.abs(w.x), 0, .0025, .002) * front, out, 1.0
    t.add('tunic', c, sewn(t, c, 'tunic', 'top', 'trim', fn, light=.5, fold=.30, weave=.3, rough=.85, size=1024), 1600)
    on = Cloth(t, 'tunic')
    studs(t, 'tunic', [on.front(s * float(half(y)), y) for s in (1, -1) for y in rows], brass('tunic_button'), .0100)

    # A stiff collar.
    n = 26
    q = np.linspace(-np.pi, np.pi, n, endpoint=False)
    ring = lambda y, rx, rz: np.stack([np.sin(q) * rx, y - .012 * np.cos(q), .034 + np.cos(q) * rz], 1)
    P = np.stack([ring(1.521, .0655, .0625), ring(1.524, .0690, .0660), ring(1.494, .0715, .0675), ring(1.460, .0800, .0640)])
    c = sheet(P, np.zeros((4, n, len(t.names))), wrap=True)
    c.w = t.bones_at(c.pos, 30, .03)
    t.add('tunic', c, sewn(t, c, 'tunic_collar', 'top', 'trim', lambda w: (0.0, np.maximum(band(w.y + .012 * np.cos(w.round * np.pi), 1.512, 9), band(np.abs(w.x), -1, .006) * (w.z > .05)), 1.0),
                           light=.5, fold=.15, weave=.3, rough=.85, size=256))
    k = t.kit
    k.node, k.bone = 'tunic', None
    for s in (1, -1):
        way = [on.above(x * s) for x in (.092, .128, .164, .200)]
        k.ribbon([p for p, _ in way], [m for _, m in way], [.040, .046, .050, .054], .006, lift=.003, mat=gold(f'tunic_board{s}'))


def shirtfront(t):
    """A white shirt as far as one can see it, a stiff collar, cuffs and a bow tie."""
    c = t.cut('outfits', SUIT, lambda lo, hi, n: (lo[1] > 1.34 and n < 500) or n == 72)
    c.grow(.001)
    t.add('bowtie', c, fabric('bowtie_shirt', 'under', light=.7, fold=.2, weave=.3, rough=.8, pattern=False), 460)
    k = t.kit
    k.node, k.bone = 'bowtie', None
    m = slots(fabric('bowtie', 'scarf', light=.5, fold=.5, weave=.2, rough=.55, pattern=False), 'scarf', pattern=False)
    q, _ = Cloth(t, 'bowtie').front(-.002, 1.455)
    q = q + Vector((0, -.007, 0))
    for s in (1, -1):
        rows = []
        for x, h, d, z in ((.004, .008, .006, 0), (.016, .015, .008, -.001), (.034, .021, .009, -.002), (.050, .019, .007, -.001)):
            rows.append([q + Vector((s * (x + (.004 if abs(v) > .9 else 0) * (x > .04)), u * d, v * h + z)) for u, v in ((-1, -.6), (-1, .6), (0, 1), (1, .6), (1, -.6), (0, -1))])
        k.loft(rows, mat=m)
    k.box((.013, .018, .017), .004, 1, m=Matrix.Translation(q + Vector((0, -.003, 0))), mat=m)


def keys(t):
    """The keys to every room, on one ring at the left hip."""
    skin = t.metres(t.h.pos)[:13380]
    skin = skin[t.limbs(skin)[0] < .3]

    def hip(y, a=math.radians(66)):
        n = Vector((math.sin(a), -math.cos(a), 0))
        return Vector((AXIS[0], -AXIS[1], y)) + n * (hull_radius(skin[np.abs(skin[:, 1] - y) < .03], np.array([a]), AXIS)[0] + .012), n
    k = t.kit
    k.node, k.bone = 'keys', 'pelvis'
    steel, tag = metal('keys', 'metal', rough=.35), slots(plastic('key_tag', 'accent', light=.55, chips=.2), 'accent', pattern=False)
    q, n = hip(.985)
    top = q + n * .010
    way = [hip(y) for y in (1.052, 1.035, 1.012, .990)]
    k.ribbon([p for p, _ in way], [o for _, o in way], .022, .006, lift=.002, mat=leather('key_loop', 'scarf', light=.4))
    m = face(top + Vector((0, 0, -.040)), n)
    k.torus(.040, .0032, 14, 4, m=m, mat=steel)
    side = m.to_3x3().col[0]
    for i, (a, long, out) in enumerate(((-52, .062, .004), (-28, .070, .010), (-6, .058, .016), (16, .074, .008), (40, .064, .013), (62, .056, .005))):
        r = math.radians(a)
        way = (side * math.sin(r) + Vector((0, 0, -math.cos(r)))).normalized()
        start = top + Vector((0, 0, -.040)) + way * .040 + n * out
        f = Matrix((way.cross(n).normalized(), way, n)).transposed().to_4x4()
        f.translation = start + way * .012
        k.torus(.0115, .0028, 8, 4, m=f, mat=steel)
        f.translation = start + way * (.022 + long / 2)
        k.box((.0055, long, .0055), 0, 1, m=f, mat=steel)
        f.translation = start + way * (.018 + long) + way.cross(n) * .008
        k.box((.014, .014, .004), 0, 1, m=f, mat=steel)
        if i in (1, 4):
            f.translation = start + way * .050 + n * .008 + way.cross(n) * .012
            k.cyl(.0165, .004, seg=10, bevel=0, m=f, mat=tag)


def suitcase(t):
    """Somebody's luggage, worn like a backpack."""
    on = Cloth(t, 'tunic')
    k = t.kit
    k.node, k.bone = 'suitcase', 'spine_02'
    hide, dark, steel = leather('suitcase', 'over', light=.5, rough=.55), leather('suitcase_strap', light=.4), brass('suitcase_metal', 'metal')
    q, _ = on.at(180, 1.24)
    m = Matrix.Translation(q + Vector((0, .072, 0))) @ Matrix.Rotation(math.radians(-7), 4, 'Y') @ Matrix.Rotation(math.radians(4), 4, 'X')
    w, d, h = .400, .125, .285
    k.box((w, d, h), .018, 2, m=m, mat=hide)
    # The seam where it opens, two belts, corners, and a handle.
    k.box((w + .004, .010, h + .004), .002, 1, m=m @ xf((0, .008, 0)), mat=dark)
    for x in (-.115, .115):
        loop = [m @ Vector((x, y, z)) for y, z in ((-d / 2, -h / 2 + .02), (-d / 2, h / 2 - .02), (-d / 2 + .02, h / 2), (d / 2 - .02, h / 2), (d / 2, h / 2 - .02), (d / 2, -h / 2 + .02), (d / 2 - .02, -h / 2), (-d / 2 + .02, -h / 2))]
        mid = m @ Vector((x, 0, 0))
        k.ribbon(loop, [p - mid for p in loop], .026, .004, closed=True, lift=.001, mat=dark)
        k.box((.036, .008, .028), .002, 1, m=m @ xf((x, d / 2 + .007, .045)), mat=steel)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.box((.050, .040, .050), .012, 1, m=m @ xf((sx * (w / 2 - .021), d / 2 - .016, sz * (h / 2 - .021))), mat=steel)
    k.tube([m @ Vector((x, .012, h / 2 + z)) for x, z in ((-.055, -.002), (-.050, .024), (-.025, .034), (.025, .034), (.050, .024), (.055, -.002))], .0075, 5, mat=dark)
    # Stickers from better days.
    for i, (x, z, a, size, slot) in enumerate(((-.030, .070, 12, (.075, .050), 'accent'), (.045, -.030, -9, (.060, .070), 'edge'), (-.150, -.060, 20, (.048, .048), 'trim'), (.035, .095, -16, (.050, .034), 'under'))):
        k.box((size[0], .003, size[1]), 0, 1, m=m @ xf((x, d / 2 + .0012 + i * .0004, z), (0, a, 0)), mat=slots(plastic(f'sticker{i}', slot, light=.6, rough=.6, chips=.5), slot, pattern=False))
    # Straps over both shoulders.
    k.bone = None
    for s in (1, -1):
        turn, corner = np.linspace(0, 1, 15), [0, .22, .45, .66, .82, 1]
        way = [on.back(x * s, y) for x, y in ((.074, 1.350), (.084, 1.385), (.097, 1.418))] + [on.above(.110 * s, y) for y in (.030, .005, -.020, -.040, -.057)] + \
              [on.under_arm(np.interp(f, corner, [40, 43, 52, 72, 100, 134]) * s, np.interp(f, corner, [1.385, 1.310, 1.225, 1.155, 1.125, 1.130])) for f in turn]
        k.ribbon([p for p, _ in way], [n for _, n in way], .032, .005, lift=.004, mat=dark)


# ---------------------------------------------------------------- heads

def bell_hat(t, S):
    """The bell from the reception desk, worn like a bowler."""
    k = t.kit
    k.node, k.bone = 'bell', 'Head'
    m = xf((0, -.046, 1.694), (-7, 4, 0))
    dome, base = metal('bell_dome', 'hat', rough=.16, light=.62), plastic('bell_base', 'band', light=.5, rough=.35, chips=.25)
    k.lathe([(.090, -.010), (.124, -.010), (.129, -.005), (.129, .001), (.122, .006), (.104, .008)], 22, m=m @ Matrix.Diagonal((.94, 1.02, 1, 1)), mat=base)
    k.lathe([(.109, .006), (.112, .010), (.111, .020), (.104, .044), (.089, .067), (.066, .084), (.036, .094), (.012, .097), (0, .097)], 22, m=m @ Matrix.Diagonal((.94, 1.02, 1, 1)), mat=dome)
    k.lathe([(.1125, .012), (.1165, .015), (.1125, .018)], 22, m=m @ Matrix.Diagonal((.94, 1.02, 1, 1)), mat=dome)
    k.cyl(.012, .012, seg=10, bevel=.002, m=m @ xf((0, 0, .101)), mat=base)
    k.lathe([(0, .107), (.019, .107), (.021, .111), (.018, .117), (0, .120)], 12, m=m, mat=dome)


def pillbox(t, S):
    """A page's round cap, worn at an angle that is in the rules."""
    k = t.kit
    k.node, k.bone = 'pillbox', 'Head'
    m = xf((-.019, -.055, 1.724), (8, -12, 0))
    felt = fabric('pillbox', 'hat', light=.5, fold=.15, weave=.3, rough=.9, pattern=False)
    trim = gold('pillbox_braid', 'band')
    k.lathe([(.060, -.006), (.0665, -.004), (.0685, .046), (.0655, .050), (0, .0535)], 22, m=m, mat=felt)
    k.lathe([(.0665, -.005), (.0705, -.003), (.0710, .011), (.0675, .013)], 22, m=m, mat=trim)
    k.lathe([(.0680, .041), (.0710, .043), (.0705, .049), (.0650, .0515)], 22, m=m, mat=trim)
    k.ball(.010, 8, 4, m=m @ xf((0, 0, .054), scale=(1, 1, .7)), mat=trim)


def top_hat(t, S):
    """Tall, and it has been sat on."""
    g = S.grid(1.55)
    k = t.kit
    edge = lambda p: line(p, 1.696, 1.672)
    c = g.cut(t, g.s + .009 + 0 * g.up, edge, hem=0)
    ring = rim(c)
    want = np.linspace(-np.pi, np.pi, 28, endpoint=False)
    order = np.argsort(np.arctan2(ring[:, 0], ring[:, 2] - .05))
    a = np.arctan2(ring[order][:, 0], ring[order][:, 2] - .05)
    ring = np.stack([np.interp(want, a, ring[order][:, i], period=2 * np.pi) for i in range(3)], 1)
    mid = ring.mean(0)
    out = np.stack([np.sin(want), np.zeros(28), np.cos(want)], 1)
    felt = fabric('tophat', 'hat', light=.5, fold=.2, weave=.25, rough=.72, vary=.2, pattern=False)
    B = lambda q: Vector((q[0], -q[2], q[1]))
    k.node, k.bone = 'tophat', 'Head'
    rows = []
    for h, wide in ((0, 1), (.030, .985), (.060, .965), (.090, .970), (.118, 1.0), (.142, 1.045), (.147, 1.02), (.148, .55), (.146, .05)):
        # It leans a little to the back and to the side, has a fold in the middle and a dent in the lid.
        dent = 1 - .10 * np.exp(-((want - 1.1) / .5) ** 2) * math.exp(-((h - .070) / .022) ** 2)
        q = mid + (ring - mid) * (wide * dent)[:, None] if h < .140 else mid + (ring - mid) * wide
        lean = np.array([.16 * h - .9 * h * h, 0, -.14 * h])
        q = q + np.array([0, h, 0]) + lean + np.stack([0 * want, .010 * (h / .147) * np.cos(want - .8), 0 * want], 1)
        rows.append([B(p) for p in q])
    k.loft(rows, mat=felt)
    rows = []
    for f, under in ((0, 0), (.4, 0), (.75, 0), (1, 0), (1.0, -.005), (0, -.005)):
        up = .034 * np.sin(want) ** 2 * f ** 2 - .008 * f * np.cos(want) ** 2
        rows.append([B(p) for p in ring + out * (.052 * f) + np.stack([0 * want, up + under, 0 * want], 1)])
    k.loft(rows, cap=False, mat=felt)
    k.ribbon([B(p) for p in mid + (ring - mid) * .996 + [0, .020, 0]], [B(o) for o in out], .032, .003, closed=True, mat=fabric('tophat_band', 'band', light=.55, fold=.3, weave=.3, rough=.6, pattern=False))


def whiskers(t, S):
    """A moustache that is waxed every morning."""
    k = t.kit
    k.node, k.bone = 'handlebar', 'Head'
    hair = fabric('handlebar', 'beard', light=.5, fold=.5, weave=2.5, vary=.4, rough=.75, pattern=False)
    for s in (1, -1):
        way = []
        for a, y, lift in ((0, 1.5835, .003), (7, 1.5830, .006), (15, 1.5790, .008), (24, 1.5745, .010), (33, 1.5740, .013), (41, 1.5800, .017), (46, 1.5910, .022), (46, 1.6020, .026), (41, 1.6080, .028), (36, 1.6060, .027)):
            r = math.radians(a)
            at, out = np.array([0, y, .050]), np.array([math.sin(r), 0, math.cos(r)])
            p = at + out * (S.look(at, out)[0] + lift)
            way.append(Vector((p[0] * s, -p[2], p[1])))
        k.tube(way, [.0060, .0085, .0096, .0090, .0074, .0058, .0045, .0035, .0026, .0014], 7, mat=hair)


def monocle(t, S):
    """One glass, so clean that it cannot be seen, and the chain that catches it when he is shocked."""
    k = t.kit
    k.node, k.bone = 'monocle', 'Head'
    wire = brass('monocle', 'metal')
    m = xf((.0335, -.151, 1.6375), (90, 0, 10))
    k.torus(.0225, .0026, 16, 5, m=m, mat=wire)
    k.bone = None
    k.tube([(.054, -.146, 1.628), (.066, -.140, 1.598), (.070, -.128, 1.560), (.064, -.128, 1.515), (.058, -.142, 1.460), (.060, -.158, 1.410), (.072, -.160, 1.372)], .0016, 4, mat=wire)


CLOTHES = (tailcoat, tunic, shirtfront, keys, suitcase)
HEADS = (bell_hat, pillbox, top_hat, whiskers, monocle)
