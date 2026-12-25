"""What stands in the streets of the town, and what makes a front out of a wall: windows, shutters, shop fronts, awnings,
lamps, market stalls, cows. Built like the pieces in furnish.py: middle at the origin, front to -y; what belongs to a wall
has the wall at y = 0. Windows lie .15 m behind the wall, in a hole of their own size.
"""
import math
import random

import bpy  # Comes first: it brings bmesh and mathutils.
import bmesh
import shapely
from mathutils import Vector
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

import furnish as f
import rooms
from build import METAL, STONE, WOOD, rgb
from fittings import RECTS
from furnish import R, T, bx, piece, pillow

MAIN = (1.0, 0.0, 1.0)      # takes the colour of the copy
FRAME, WOODY, IRON, STEEL = rgb('#e9e2d0'), rgb('#6f4c33'), rgb('#2f3a36'), rgb('#8b9190')
NIGHT, LINEN, GLOW, CREAM = rgb('#14181a'), rgb('#e6dcc6'), rgb('#ffd59a'), rgb('#ece3cd')
X, Z, OUT = (1, 0, 0), (0, 0, 1), (0, -1, 0)


def patch(w, faces, mat, tint=None):
    """Flat faces with a piece of the furniture's own picture sheet (fittings.py)."""
    bm = bmesh.new()
    seen = {}
    for q in faces:
        v = [seen.get(tuple(p)) or seen.setdefault(tuple(p), bm.verts.new(p)) for p in q]
        bm.faces.new(v)
    w.add(bm, mat, tint=tint, smooth=False)


def face(w, shape, y, mat, tint=None, **k):
    """A flat shape that looks out of the wall. Its points are metres to the right and up."""
    if mat not in RECTS:
        rooms.sheet(w, shape, (0, y, 0), X, Z, OUT, mat, tint, **k)
        return
    out = []
    for p in rooms.polys(shape):
        for t in shapely.constrained_delaunay_triangles(p).geoms:
            c = [(round(a, 4), y, round(b, 4)) for a, b in list(t.exterior.coords)[:3]]
            out.append(c if t.exterior.is_ccw else c[::-1])
    patch(w, out, mat, tint)


def grid(x0, z0, x1, z1, cols, rows, bar):
    """Panes between glazing bars."""
    a, b = (x1 - x0 + bar) / cols, (z1 - z0 + bar) / rows
    return [box(x0 + i * a, z0 + j * b, x0 + (i + 1) * a - bar, z0 + (j + 1) * b - bar) for i in range(cols) for j in range(rows)]


def star(x, z, r, rng, n=9):
    return Polygon([(x + r * (1 if i % 2 else .42) * rng.uniform(.7, 1.1) * math.cos(math.tau * i / n), z + r * (1 if i % 2 else .42) * rng.uniform(.7, 1.1) * math.sin(math.tau * i / n)) for i in range(n)]).buffer(0)


# ------------------------------------------------------------------ windows
def glazing(w, W, H, cols, rows, look, seed=1, y=.15):
    """Frame, bars and what one sees behind them. look: curtain, dark, broken, blind, board or lit."""
    r = random.Random(seed)
    whole = box(-W / 2, 0, W / 2, H)
    panes = grid(-W / 2 + .06, .07, W / 2 - .06, H - .06, cols, rows, .042)
    face(w, whole.difference(unary_union(panes)), y, 'plain', FRAME)
    if look == 'board':
        for i, z in enumerate((.18, .52, .86)):
            bx(w, 'wood', (W * .98, .03, .19), (0, y - .02, z * H + .02), f.PINE if i % 2 else f.OAK, 0, rot=(0, r.uniform(-7, 7), 0))
    if look == 'lit':
        face(w, whole, y + .03, 'lamp', GLOW)
        return
    if look == 'broken':
        holes = unary_union([star((p.bounds[0] + p.bounds[2]) / 2, (p.bounds[1] + p.bounds[3]) / 2, r.uniform(.16, .30), r) for p in panes if r.random() < .6] or [Polygon()])
        face(w, whole, y + .04, 'plain', NIGHT)
        face(w, whole.difference(holes), y + .025, 'glass')
        return
    face(w, whole, y + .03, 'glass')
    if look == 'curtain':
        for s in (-1, 1):
            a, b = sorted((s * W / 2, s * W * .19))
            m = s * W * .33
            face(w, Polygon([(a, H - .05), (b, H - .05), (b if s > 0 else m, H * .45), (b if s > 0 else m * 1.1, .02), (a if s < 0 else m * 1.1, .02), (a if s < 0 else m, H * .45)]).buffer(0), y + .02, 'cloth', LINEN)
    if look == 'blind':
        face(w, box(-W / 2 + .05, H * .42, W / 2 - .05, H), y + .02, 'cloth', rgb('#c9b27e'))


def shutter(w, W, H, tint=MAIN):
    """One leaf with louvres, its lower left corner at the origin, front to -y."""
    bx(w, 'plain', (W, .035, H), (W / 2, 0, H / 2), tint, 0)
    for z0, z1 in ((.08, H * .47), (H * .53, H - .08)):
        n = max(1, round((z1 - z0) / .36))
        h = (z1 - z0) / n
        for i in range(n):
            f.picture(w, 'louvre', (W - .12, h), T(W / 2, -.021, z0 + h * (i + .5)), (.1, 0, (W - .12) / 1.6, 1), tint=tint)


def window(w, W=1.05, H=1.65, look='curtain', leaves='open', seed=1, sill=True):
    if leaves != 'shut':
        glazing(w, W, H, 2, 3 if H < 2 else 4, look, seed)
    if sill:
        bx(w, 'plaster', (W + .24, .17, .09), (0, -.055, -.045), (.92, .89, .82), 0)
    q = random.Random(seed)
    if leaves == 'open':
        for s in (-1, 1):
            hang = q.uniform(5, 12) * s if q.random() < .25 else 0
            shutter_at = T(s * (W / 2 + .03), -.05, H) @ R(hang, 'Y') @ T(0 if s > 0 else -W / 2, 0, -H)
            old, w.space = w.space, w.space @ shutter_at
            shutter(w, W / 2, H)
            w.space = old
    if leaves == 'shut':
        for s in (-1, 1):
            old, w.space = w.space, w.space @ T(-W / 2 if s < 0 else .005, .05, 0)
            shutter(w, W / 2 - .005, H)
            w.space = old


@piece
def flower_box(w, seed=1):
    """Geraniums on a window sill: nobody has watered them for forty years, and they have never looked better."""
    r = random.Random(seed)
    bx(w, 'wood', (1.0, .20, .17), (0, -.20, .055), WOODY, 0)
    for i in range(7):
        x = -.44 + i * .147 + r.uniform(-.03, .03)
        w.lathe([(0, .10), (.10, .16), (.11, .24), (0, .33)], 5, m=T(x, -.20 + r.uniform(-.05, .05), 0) @ R(r.uniform(0, 70), 'Z'), mat='plain', tint=rgb('#4d6b3a'))
        w.lathe([(0, -.05), (.075, .01), (0, .07)], 5, m=T(x + r.uniform(-.05, .05), -.24 + r.uniform(-.07, .05), .30 + r.uniform(-.10, .05)), mat='plain', tint=MAIN)


@piece
def dormer(w, look='curtain'):
    """A window in a roof. The origin lies on the roof at the foot of its front; the little house runs back into the slope."""
    W, H, L = 1.25, 1.25, 2.4
    bx(w, 'plaster', (W, L, H + .5), (0, L / 2, H / 2 - .25), CREAM, 0)
    old, w.space = w.space, w.space @ T(0, -.17, .10)
    glazing(w, W - .24, H - .25, 2, 2, look, 3)
    w.space = old
    for s in (-1, 1):
        a, b = (s * (W / 2 + .16), H - .08), (0, H + .52)
        q = [(a[0], -.2, a[1]), (a[0], L, a[1]), (b[0], L, b[1]), (b[0], -.2, b[1])]
        rooms.quad(w, *(q if s > 0 else q[::-1]), 'tiles', MAIN, turn=True)
    face(w, Polygon([(-W / 2, H - .02), (W / 2, H - .02), (0, H + .48)]), -.001, 'plaster', CREAM)
    for s in (-1, 1):
        w.beam('planks', (s * (W / 2 + .16), -.19, H - .10), (0, -.19, H + .50), .05, .10, tint=WOODY)


# ------------------------------------------------------------------ ground floors
@piece
def house_door(w, W=1.15, H=2.45):
    """A front door with a light over it, 1.15 x 2.45 m, flat on the wall."""
    top = H - .42
    ring = box(-W / 2 - .13, 0, W / 2 + .13, H + .13).difference(box(-W / 2, 0, W / 2, H))
    face(w, ring, -.07, 'stone', (.95, .90, .80))
    for s in (-1, 1):
        rooms.quad(w, *[(s * (W / 2 + .13), y, z) for y, z in (((-.07, 0), (0, 0), (0, H + .13), (-.07, H + .13)) if s > 0 else ((0, 0), (-.07, 0), (-.07, H + .13), (0, H + .13)))], 'stone', (.95, .90, .80))
    rooms.quad(w, (-W / 2 - .13, -.07, H + .13), (W / 2 + .13, -.07, H + .13), (W / 2 + .13, 0, H + .13), (-W / 2 - .13, 0, H + .13), 'stone', (.95, .90, .80))
    bx(w, 'wood', (W, .04, top), (0, -.02, top / 2), MAIN, 0)
    for x0, x1, z0, z1 in ((-.46, -.05, .16, .92), (.05, .46, .16, .92), (-.46, -.05, 1.06, 1.88), (.05, .46, 1.06, 1.88)):
        bx(w, 'wood', (x1 - x0, .03, z1 - z0), ((x0 + x1) / 2, -.045, (z0 + z1) / 2), MAIN, .012)
    face(w, box(-W / 2, top + .05, W / 2, H), -.02, 'glass')
    face(w, box(-W / 2, top, W / 2, H).difference(unary_union(grid(-W / 2 + .05, top + .07, W / 2 - .05, H - .05, 3, 1, .04))), -.035, 'plain', FRAME)
    f.knob(w, (.44, -.05, 1.02), .022, f.BRASS)
    bx(w, 'stone', (W + .5, .42, .10), (0, -.21, .02), (.92, .88, .80), 0)


@piece
def shop_front(w, kind=0, W=3.1, H=2.7):
    """A wooden shop front: windows over a panelled base, a door, pilasters. The board with the name hangs over it."""
    r = random.Random(kind)
    y = -.10
    door = {0: (.62, 1.42), 1: (-1.42, -.62), 2: (-.45, .45)}[kind]
    x0, x1 = -W / 2 + .14, W / 2 - .14
    holes = []
    for a, b in ((x0, door[0] - .08), (door[1] + .08, x1)):
        if b - a > .25:
            holes += grid(a, .62, b, 2.06, max(1, round((b - a) / 1.1)), 1, .05) + grid(a, 2.12, b, H - .10, max(1, round((b - a) / .55)), 1, .04)
    pane = box(door[0] + .13, .80, door[1] - .13, 1.98)
    holes += [pane] + grid(door[0], 2.12, door[1], H - .10, 2, 1, .04)
    shape = box(-W / 2, 0, W / 2, H)
    face(w, shape.difference(unary_union(holes)), y, 'wood', MAIN)
    broken = [star((p.bounds[0] + p.bounds[2]) / 2, (p.bounds[1] + p.bounds[3]) / 2, r.uniform(.3, .55), r, 13) for p in holes if p.area > .7 and r.random() < .5]
    glass = shape.difference(unary_union(broken)) if broken else shape
    face(w, glass, y + .05, 'glass')
    if broken:
        face(w, shape, y + .07, 'plain', NIGHT)
    for s in (-1, 1):
        patch(w, [[(s * W / 2, a, b) for a, b in (((y, 0), (0, 0), (0, H), (y, H)) if s > 0 else ((0, 0), (y, 0), (y, H), (0, H)))]], 'wood', MAIN)
        bx(w, 'wood', (.20, .07, H), (s * (W / 2 - .10), y - .03, H / 2), MAIN, .01)
        bx(w, 'wood', (.26, .12, .14), (s * (W / 2 - .10), y - .05, .07), MAIN, 0)
        bx(w, 'wood', (.26, .16, .16), (s * (W / 2 - .10), y - .06, H - .08), MAIN, 0)
    bx(w, 'wood', (W + .16, .22, .08), (0, y - .02, H + .04), MAIN, .01)
    for a, b in ((x0, door[0] - .08), (door[1] + .08, x1)):
        if b - a > .5:
            bx(w, 'wood', (b - a - .16, .03, .34), ((a + b) / 2, y - .012, .32), MAIN, .01)
    f.knob(w, (door[0] + .07, y, 1.02), .02, f.BRASS)


@piece
def shop_open(w, W=3.0, H=2.72):
    """The front of a shop one can walk into, for a hole of this size: a window without its pane, and a doorway to the right of it."""
    r = random.Random(8)
    door = (.22, 1.42)
    k = dict(tint=MAIN, bevel=.01)
    for x in (-W / 2 + .06, door[0] - .06, W / 2 - .04):
        bx(w, 'wood', (.12 if x < 1 else .08, .16, H), (x, .02, H / 2), **k)
    bx(w, 'wood', (W, .18, .10), (0, .02, H - .05), **k)
    bx(w, 'wood', (W, .12, .08), (0, .02, 2.20), **k)
    a, b = -W / 2 + .12, door[0] - .12
    bx(w, 'wood', (b - a, .14, .58), ((a + b) / 2, .02, .29), **k)
    bx(w, 'wood', (b - a - .2, .03, .34), ((a + b) / 2, -.06, .31), **k)
    bx(w, 'wood', (b - a, .30, .05), ((a + b) / 2, .02, .60), **k)
    # Shards round the edge, and panes over the door.
    pane = box(a, .62, b, 2.16)
    hole = star((a + b) / 2, 1.35, .95, r, 17)
    for y, n in ((.02, 1), (.03, -1)):
        q = pane.difference(hole)
        rooms.sheet(w, q, (0, y, 0), X, Z, (0, -n, 0), 'glass')
    for x0, x1 in ((a, (a + b) / 2 - .02), ((a + b) / 2 + .02, b), door):
        for y, n in ((.02, 1), (.03, -1)):
            rooms.sheet(w, box(x0, 2.24, x1, H - .10), (0, y, 0), X, Z, (0, -n, 0), 'glass')
    # The door stands open into the shop.
    old, w.space = w.space, w.space @ T(door[1] - .02, .06, 0) @ R(-82, 'Z') @ T(-1.14, 0, 0)
    bx(w, 'wood', (1.14, .04, .80), (.57, 0, .42), **k)
    for x in (.06, 1.08):
        bx(w, 'wood', (.12, .04, 1.34), (x, 0, 1.49), **k)
    bx(w, 'wood', (1.14, .04, .12), (.57, 0, 2.10), **k)
    w.space = old
    bx(w, 'stone', (door[1] - door[0], .30, .03), (sum(door) / 2, 0, .005), (.8, .76, .7), 0)
    w.solid((b - a + .24, .2, .62), ((a + b) / 2, .02, .31), 0, WOOD, 3)
    w.solid((b - a + .24, .2, H - .6), ((a + b) / 2, .02, H / 2 + .3), 0, WOOD, 2)


@piece
def awning(w, torn=False, W=3.1, out=1.35, drop=.55):
    """A striped awning; its upper edge lies on the wall at z = 0."""
    n = 8
    r = random.Random(5 if torn else 3)
    for i in range(n):
        a, b = -W / 2 + W * i / n, -W / 2 + W * (i + 1) / n
        tint = MAIN if i % 2 == 0 else CREAM
        reach = 1.0 if not torn or r.random() < .55 else r.uniform(.35, .8)
        q = [(a, 0, 0), (b, 0, 0), (b, -out * reach, -drop * reach - .03), (a, -out * reach, -drop * reach - .03)]
        patch(w, [q[::-1]], 'cloth', tint)
        patch(w, [[(x, y, z - .012) for x, y, z in q]], 'cloth', tint)
        if reach == 1:
            for s in (1, -1):
                v = [(a, -out, -drop - .03), (b, -out, -drop - .03), (b, -out, -drop - .20), ((a + b) / 2, -out, -drop - .27), (a, -out, -drop - .20)]
                w.flat([(x, y - .004 * s, z) for x, y, z in v], [(4, 3, 2, 1, 0) if s > 0 else (0, 1, 2, 3, 4)], [(.30 + .03 * k, .90) for k in range(5)], 'fittings', tint)
    for s in (-1, 1):
        w.tube([(s * (W / 2 - .05), 0, -.75), (s * (W / 2 - .05), -out + .03, -drop - .04)], .016, 4, mat='iron', tint=IRON, cap=False)
    w.tube([(-W / 2, -out, -drop - .04), (W / 2, -out, -drop - .04)], .018, 4, mat='iron', tint=IRON)


@piece
def wall_lantern(w, lit=True):
    """An iron arm with a lantern."""
    w.tube([(0, 0, 0), (0, -.20, .16), (0, -.46, .18)], .016, 5, mat='iron', tint=IRON)
    w.tube([(0, 0, -.24), (0, -.30, .16)], .012, 4, mat='iron', tint=IRON, cap=False)
    q = T(0, -.46, -.16)
    w.lathe([(.07, 0), (.105, .24)], 6, m=q, mat='lamp' if lit else 'glass', tint=GLOW, cap=False)
    w.lathe([(0, -.03), (.075, -.02), (.08, .01), (0, .01)], 6, m=q, mat='iron', tint=IRON)
    w.lathe([(.13, .23), (.12, .26), (.05, .34), (0, .37)], 6, m=q, mat='iron', tint=IRON)


@piece
def lamp_post(w, lit=True):
    """A street lamp with two arms, 3.9 m high."""
    w.lathe([(.20, 0), (.20, .10), (.13, .16), (.12, .62), (.07, .70), (.055, 3.3), (.075, 3.36), (.03, 3.46), (.03, 3.84), (0, 3.92)], 8, mat='iron', tint=IRON)
    for s in (-1, 1):
        w.tube([(0, 0, 3.10), (s * .22, 0, 3.24), (s * .50, 0, 3.28), (s * .56, 0, 3.22)], .02, 5, mat='iron', tint=IRON, cap=False)
        q = T(s * .56, 0, 2.86)
        w.lathe([(.075, 0), (.12, .28)], 6, m=q, mat='lamp' if lit else 'glass', tint=GLOW, cap=False)
        w.lathe([(0, -.04), (.08, -.02), (.085, .01), (0, .01)], 6, m=q, mat='iron', tint=IRON)
        w.lathe([(.15, .27), (.14, .30), (.05, .37), (0, .40)], 6, m=q, mat='iron', tint=IRON)
    w.solid((.3, .3, 3.4), (0, 0, 1.7), 0, METAL)


# ------------------------------------------------------------------ the festival
def cheese(w, m, r=.24, h=.13, tint=None, cut=0.0):
    """A wheel of cheese; cut: how many degrees are gone."""
    tint = tint or rgb('#e0a93c')
    if not cut:
        w.lathe([(0, 0), (r * .94, 0), (r, h * .2), (r, h * .8), (r * .94, h), (0, h)], 12, m=m, mat='plain', tint=tint)
        return
    w.lathe([(0, 0), (r * .94, 0), (r, h * .2), (r, h * .8), (r * .94, h), (0, h)], 10, m=m, mat='plain', tint=tint, angle=360 - cut, cap=False)
    inner = rgb('#f3d67a')
    for a, s in ((0, 1), (math.radians(360 - cut), -1)):
        c, d = math.cos(a), math.sin(a)
        q = [m @ Vector(p) for p in ((0, 0, .002), (r * .94 * c, r * .94 * d, .002), (r * .97 * c, r * .97 * d, h - .002), (0, 0, h - .002))]
        w.flat(q if s > 0 else q[::-1], [(0, 1, 2, 3)], [(0, 0)] * 4, 'plain', inner)


def loaf(w, m, L=.34, k=1.0, tint=None):
    w.ball(1.0, 8, 5, m=m @ T(0, 0, .06 * k) @ f.xf((0, 0, 0), (0, 0, 0), (L / 2, .085 * k, .075 * k)), mat='plain', tint=tint or rgb('#b9783a'))


@piece
def stall(w, goods='cheese', torn=False):
    """A market stall with a striped roof, 2.8 x 1.9 m. One buys from -y."""
    r = random.Random({'cheese': 1, 'bread': 2, 'fruit': 3, 'empty': 4, 'junk': 6}[goods])
    for x in (-1.32, 1.32):
        for y in (-.85, .85):
            w.beam('planks', (x, y, 0), (x, y, 2.10), .07, tint=(.80, .72, .60))
        w.beam('planks', (x, -.85, 2.10), (x, 0, 2.64), .06, tint=(.80, .72, .60))
        w.beam('planks', (x, .85, 2.10), (x, 0, 2.64), .06, tint=(.80, .72, .60))
    n = 7
    for i in range(n):
        a, b = -1.52 + 3.04 * i / n, -1.52 + 3.04 * (i + 1) / n
        tint = MAIN if i % 2 == 0 else CREAM
        for s in (-1, 1):
            t = 1.0 if not torn or r.random() < .6 else r.uniform(.3, .75)
            y, z = s * 1.12 * t, 2.74 - .72 * t
            q = [(a, 0, 2.74), (b, 0, 2.74), (b, y, z), (a, y, z)]
            patch(w, [q[::-1] if s < 0 else q], 'cloth', tint)
            patch(w, [[(u, v, k - .014) for u, v, k in (q if s < 0 else q[::-1])]], 'cloth', tint)
            if t == 1:
                v = [(a, y, z), (b, y, z), (b, y, z - .17), ((a + b) / 2, y, z - .24), (a, y, z - .17)]
                for k in (1, -1):
                    g = k * s
                    w.flat([(u, c + .004 * g, e) for u, c, e in v], [(4, 3, 2, 1, 0) if g < 0 else (0, 1, 2, 3, 4)], [(.30 + .03 * j, .90) for j in range(5)], 'fittings', tint)
    bx(w, 'wood', (2.7, .84, .06), (0, -.46, .92), f.PINE, 0)
    for x in (-1.25, 0, 1.25):
        bx(w, 'wood', (.07, .74, .88), (x, -.46, .44), f.OAK, 0)
    face(w, box(-1.35, .18, 1.35, .90), -.885, 'cloth', MAIN)
    top = .95
    if goods == 'cheese':
        for i in range(9):
            x, y = -1.1 + (i % 5) * .54 + r.uniform(-.04, .04), -.66 + (i // 5) * .40
            cheese(w, T(x, y, top) @ R(r.uniform(0, 360), 'Z'), r.uniform(.17, .25), r.uniform(.10, .17), r.choice([rgb('#e0a93c'), rgb('#e8c26a'), rgb('#c8452e'), rgb('#efe2b4')]), r.choice([0, 0, 50, 90]))
        for i in range(3):
            cheese(w, T(-.9 + i * .8, .45, .0) @ R(i * 40, 'Z'), .34, .20)
            cheese(w, T(-.9 + i * .8 + .03, .45, .20) @ R(i * 70, 'Z'), .33, .20, rgb('#e8c26a'))
    elif goods == 'bread':
        for i in range(16):
            loaf(w, T(-1.15 + (i % 8) * .33, -.68 + (i // 8) * .36, top) @ R(r.uniform(-14, 14) + 90 * (i % 3 == 0), 'Z'), r.uniform(.28, .44), r.uniform(.9, 1.3), r.choice([rgb('#b9783a'), rgb('#9a5d2a'), rgb('#cf9a56')]))
    elif goods == 'fruit':
        for i, c in enumerate(('#c0392b', '#e08a2e', '#7f9b3a', '#d8b13a')):
            x = -1.0 + i * .66
            bx(w, 'wood', (.56, .62, .16), (x, -.48, top + .07), f.OAK, 0)
            for j in range(9):
                w.ball(.075, 6, 4, m=T(x - .17 + (j % 3) * .17, -.66 + (j // 3) * .18, top + .17 + .02 * (j % 2)), mat='plain', tint=rgb(c))
    elif goods == 'junk':
        for i, c in enumerate(('#d9763a', '#5f9298', '#e6dcc4', '#a8402f', '#5f9298', '#dcae44')):
            s = r.uniform(.16, .30)
            bx(w, 'paint', (s, s * .8, s * r.uniform(.7, 1.5)), (-1.05 + i * .42, -.5 + r.uniform(-.14, .14), top + s * .5), rgb(c), .01, rot=(0, 0, r.uniform(-30, 30)))
        w.lathe([(0, .0), (.13, .0), (.15, .05), (.15, .22), (0, .22)], 10, m=T(.2, .5, 0), mat='metal', tint=STEEL)
    w.solid((2.7, .84, .95), (0, -.46, .475), 0, WOOD)
    for x in (-1.32, 1.32):
        for y in (-.85, .85):
            w.solid((.1, .1, 2.2), (x, y, 1.1), 0, WOOD)


@piece
def feast(w, seed=1):
    """A long table with two benches and what is left of the dinner, 2.2 x 1.6 m."""
    r = random.Random(seed)
    bx(w, 'wood', (2.2, .70, .05), (0, 0, .74), f.PINE, 0)
    for x in (-.85, .85):
        bx(w, 'wood', (.06, .60, .72), (x, 0, .36), f.OAK, 0)
    down = seed % 3 == 0
    for s in (-1, 1):
        q = T(0, s * .62, 0) if not (down and s > 0) else T(.1, s * .72, .13) @ R(90, 'X') @ T(0, -.24, -.12)
        bx(w, 'wood', (2.2, .27, .045), (0, 0, .45), f.PINE, 0, m=q)
        for x in (-.85, .85):
            bx(w, 'wood', (.05, .24, .43), (x, 0, .215), f.OAK, 0, m=q)
    for i in range(6):
        p = T(-.9 + i * .36 + r.uniform(-.05, .05), r.choice((-.2, .2)) + r.uniform(-.04, .04), .765)
        if r.random() < .7:
            f.disc(w, .11, p, tint=(.95, .93, .88), seg=10)
        else:
            f.bottle(w, p, 0, rgb('#33502f'), .28)
    w.lathe([(0, 0), (.13, 0), (.17, .09), (.165, .14), (.15, .14), (.14, .10), (0, .10)], 12, m=T(.1, 0, .77), mat='iron', tint=rgb('#8e2f33'))
    w.lathe([(0, 0), (.14, 0)], 12, m=T(.1, 0, .885), mat='plain', tint=rgb('#e9b94a'))
    w.solid((2.2, .72, .76), (0, 0, .38), 0, WOOD)
    for s in (-1, 1):
        w.solid((2.2, .28, .46), (0, s * .62, .23), 0, WOOD, 2)


@piece
def cow(w, tint=MAIN, lies=False):
    """A cow of glass fibre, as large as life. Somebody has put one in every street of the town. Head to -y.
    lies: without legs, for one that sleeps under a blanket."""
    hide, nose, horn = tint, rgb('#d9a79a'), rgb('#cfc4a4')

    def ring(y, z, a, b, n=10):
        return [(a * math.cos(math.tau * i / n), y, z + b * math.sin(math.tau * i / n)) for i in range(n)]
    w.loft([ring(.92, 1.10, .10, .14), ring(.84, 1.10, .26, .30), ring(.45, 1.06, .35, .37), ring(-.05, 1.02, .37, .40), ring(-.50, 1.06, .33, .37), ring(-.80, 1.14, .22, .28), ring(-1.00, 1.28, .15, .19), ring(-1.10, 1.36, .12, .14)],
           mat='plain', tint=hide, sharp=60)
    w.loft([ring(-.98, 1.42, .10, .12), ring(-1.08, 1.44, .15, .15), ring(-1.24, 1.38, .13, .13), ring(-1.42, 1.28, .10, .10), ring(-1.52, 1.24, .09, .085), ring(-1.55, 1.24, .05, .05)], mat='plain', tint=hide, sharp=60)
    w.ball(.10, 8, 5, m=T(0, -1.50, 1.235) @ f.xf((0, 0, 0), (0, 0, 0), (1.0, .8, .85)), mat='plain', tint=nose)
    for s in (-1, 1):
        for y in () if lies else (-.56, .68):
            w.lathe([(.05, .02), (.065, .10), (.055, .34), (.075, .50), (.11, .80), (.10, .95)], 7, m=T(s * .20, y, 0), mat='plain', tint=hide)
            w.lathe([(0, 0), (.07, 0), (.06, .10), (0, .10)], 7, m=T(s * .20, y, 0), mat='plain', tint=rgb('#3a332c'))
        w.tube([(s * .10, -1.05, 1.55), (s * .20, -1.06, 1.60), (s * .24, -1.08, 1.70)], [.028, .024, .008], 5, mat='plain', tint=horn)
        bx(w, 'plain', (.17, .03, .09), (s * .22, -1.02, 1.47), hide, .01, rot=(0, s * 20, 0))
        w.ball(.022, 5, 4, m=T(s * .135, -1.20, 1.44), mat='plain', tint=NIGHT)
    # Patches, a hair over the hide.
    spot = rgb('#4a3226')
    for x, y, z, a, b, c in ((.30, .25, 1.18, .12, .28, .22), (-.31, -.15, 1.14, .12, .30, .25), (.28, -.42, 1.02, .11, .20, .20), (-.26, .60, 1.12, .12, .19, .18), (.07, -1.16, 1.49, .10, .10, .06)):
        w.ball(1, 8, 5, m=T(x, y, z) @ f.xf((0, 0, 0), (0, 0, 0), (a, b, c)), mat='plain', tint=spot)
    if not lies:
        w.ball(1, 8, 5, m=T(0, .46, .74) @ f.xf((0, 0, 0), (0, 0, 0), (.16, .18, .11)), mat='plain', tint=nose)
        w.tube([(0, .92, 1.28), (0, 1.03, 1.10), (.03, 1.04, .72), (.02, 1.02, .58)], .018, 5, mat='plain', tint=hide)
        w.ball(.05, 6, 4, m=T(.02, 1.02, .54), mat='plain', tint=spot)
    # Her bell.
    w.lathe([(.075, 0), (.06, .10), (.03, .14), (0, .15)], 8, m=T(0, -.86, .84), mat='metal', tint=f.BRASS)
    w.solid((.76, 1.9, 1.5), (0, -.10, .75), 0, WOOD)
    w.solid((.3, .6, .5), (0, -1.25, 1.38), 0, WOOD, 1)


@piece
def bicycle(w):
    """A bicycle that leans on a wall (y = 0), 1.7 m long."""
    q = T(0, -.22, 0) @ R(-9, 'X')
    for x in (-.52, .52):
        w.torus(.32, .017, 16, 4, m=q @ T(x, 0, .34) @ R(90, 'X'), mat='iron', tint=rgb('#2a2624'))
        for k in range(4):
            c, s = math.cos(math.pi * k / 4), math.sin(math.pi * k / 4)
            w.tube([q @ Vector((x - .31 * c, 0, .34 - .31 * s)), q @ Vector((x + .31 * c, 0, .34 + .31 * s))], .004, 3, mat='metal', tint=STEEL, cap=False)
    P = {'b': (-.02, 0, .30), 's': (-.18, 0, .84), 'h': (.36, 0, .86), 'r': (-.52, 0, .34), 'f': (.52, 0, .34)}
    P = {k: q @ Vector(v) for k, v in P.items()}
    for a, b in ('bs', 'sh', 'hb', 'rb', 'rs', 'hf'):
        w.tube([P[a], P[b]], .016, 5, mat='paint', tint=MAIN, cap=False)
    w.tube([q @ Vector(p) for p in ((.36, 0, .86), (.33, 0, .98))], .014, 5, mat='metal', tint=STEEL)
    w.tube([q @ Vector(p) for p in ((.22, -.24, 1.0), (.33, -.20, .99), (.35, .20, .99), (.24, .24, 1.0))], .013, 5, mat='metal', tint=STEEL)
    bx(w, 'leather', (.24, .13, .05), (0, 0, 0), rgb('#4a3226'), .02, m=q @ T(-.21, 0, .90))
    f.sheet(w, 6, 1, lambda u, v: (.40 + .26 * math.cos(math.tau * u) * .5 + .02, -.0 + (v - .5) * .24, .76), 'wood', f.OAK, m=q)
    w.solid((1.7, .4, .9), (0, -.2, .45), 0, METAL, 2)


@piece
def phone_box(w):
    """A telephone box. The line is dead, but it does ring at night."""
    red = MAIN
    for x in (-.42, .42):
        for y in (-.42, .42):
            bx(w, 'paint', (.09, .09, 2.32), (x, y, 1.16), red, 0)
    for z, h in ((.09, .18), (2.24, .24)):
        bx(w, 'paint', (.94, .94, h), (0, 0, z), red, .01)
    w.lathe([(.66, 0), (.60, .08), (.30, .19), (0, .22)], 4, m=T(0, 0, 2.36) @ R(45, 'Z'), mat='paint', tint=red)
    for a in (0, 90, 180, 270):
        if a == 0:
            continue
        old, w.space = w.space, w.space @ R(a, 'Z')
        shape = box(-.38, .18, .38, 2.12)
        face(w, shape.difference(unary_union(grid(-.36, .22, .36, 2.10, 3, 6, .035))), -.44, 'paint', red)
        face(w, shape, -.425, 'glass')
        w.space = old
    old, w.space = w.space, w.space @ T(0, 0, 0)
    face(w, box(-.24, 2.14, .24, 2.30), -.475, 'plain', CREAM)
    w.space = old
    bx(w, 'iron', (.34, .16, .52), (0, .30, 1.32), rgb('#23262a'), .02)
    bx(w, 'iron', (.08, .07, .24), (-.12, .19, 1.36), rgb('#15171a'), .02)
    w.solid((.94, .94, 2.5), (0, 0, 1.25), 0, METAL)


@piece
def post_box(w):
    """A letter box on a post, by a wall or free."""
    bx(w, 'paint', (.42, .34, .62), (0, 0, 1.16), MAIN, .03)
    bx(w, 'iron', (.30, .02, .03), (0, -.175, 1.36), rgb('#15171a'), 0)
    bx(w, 'paint', (.46, .38, .05), (0, 0, 1.49), MAIN, .02)
    w.cyl(.05, .85, seg=8, bevel=0, m=T(0, 0, .425), mat='iron', tint=IRON)
    face(w, box(-.13, 1.02, .13, 1.20), -.172, 'plain', CREAM)
    w.solid((.42, .34, 1.5), (0, 0, .75), 0, METAL, 2)


@piece
def tub(w, seed=1):
    """A round tub with a box tree cut into a ball."""
    w.lathe([(0, 0), (.30, 0), (.38, .46), (.40, .50), (.35, .50), (.34, .44), (0, .44)], 10, mat='wood', tint=f.OAK)
    for z in (.10, .36):
        w.lathe([(.31 + z * .17, z), (.325 + z * .17, z + .03), (.31 + z * .17, z + .06)], 10, mat='iron', tint=IRON, cap=False)
    w.tube([(0, 0, .42), (0, 0, .95)], .03, 5, mat='wood', tint=WOODY)
    r = random.Random(seed)
    w.ball(.40, 9, 7, m=T(0, 0, 1.16) @ f.xf((0, 0, 0), (0, 0, r.uniform(0, 90)), (1, 1, 1.05)), mat='plain', tint=rgb('#4c6238'))
    w.solid((.7, .7, 1.4), (0, 0, .7), 0, WOOD, 2)
    w.solid((.7, .7, .5), (0, 0, .25), 0, WOOD, 1)


@piece
def bin_(w):
    """A street bin that nobody has emptied."""
    w.lathe([(0, .10), (.17, .10), (.20, .72), (.215, .74), (.18, .74), (.17, .60), (0, .60)], 10, mat='paint', tint=MAIN)
    w.tube([(.23, .02, 0), (.23, .02, .85)], .025, 5, mat='iron', tint=IRON)
    f.heap(w, (.36, .36), .16, T(0, 0, .66), mat='cloth', tint=rgb('#b9b4a4'), n=5, seed=3)
    w.solid((.42, .42, .75), (0, 0, .375), 0, METAL, 2)


@piece
def telegram(w):
    """A round pillar for posters with a little roof, 2.9 m high."""
    w.lathe([(0, 0), (.66, 0), (.66, .24), (.60, .30), (.60, 2.45), (.72, 2.52), (.72, 2.62), (.40, 2.86), (.06, 2.98), (.06, 3.10), (0, 3.14)], 16, mat='plaster', tint=rgb('#5e7d72'))
    w.round(.62, 2.9, (0, 0, 0), STONE)


@piece
def fork(w, L=6.4):
    """A fondue fork for a giant: the handle's end at the origin, prongs at x = L."""
    w.tube([(0, 0, 0), (.9, 0, 0)], .10, 8, mat='wood', tint=MAIN)
    w.lathe([(.12, 0), (.13, .06), (.12, .12)], 8, m=T(.9, 0, 0) @ R(90, 'Y'), mat='metal', tint=f.BRASS)
    w.tube([(1.0, 0, 0), (L - .9, 0, 0)], .045, 6, mat='metal', tint=STEEL)
    for s in (-1, 1):
        w.tube([(L - .95, 0, 0), (L - .75, s * .12, 0), (L, s * .12, 0)], [.045, .04, .012], 5, mat='metal', tint=STEEL)


@piece
def bread(w, S=1.1, seed=1):
    """A cube of bread as large as an armchair: a crust on two sides, holes in the others."""
    r = random.Random(seed)
    w.box((S, S, S), S * .12, 2, m=T(0, 0, S / 2), mat='plain', tint=rgb('#ead3a0'), taper=(.94, .92))
    w.box((S * 1.04, S * .16, S * .98), S * .06, 1, m=T(0, S * .46, S / 2), mat='plain', tint=rgb('#a8662c'))
    w.box((S * 1.02, S * 1.0, S * .14), S * .05, 1, m=T(0, .02, S * .96), mat='plain', tint=rgb('#b9783a'))
    for i in range(9):
        a, b = r.uniform(-.36, .36) * S, r.uniform(.12, .82) * S
        k = r.uniform(.04, .09) * S
        at = T(a, -S * .485, b) if i % 3 else T(S * .485, a, b)
        w.ball(k, 6, 4, m=at @ f.xf((0, 0, 0), (0, 0, 0), (1, .35, 1) if i % 3 else (.35, 1, 1)), mat='plain', tint=rgb('#c9a868'))
    w.solid((S, S, S), (0, 0, S / 2), 0, WOOD)


# ------------------------------------------------------------------ what the open shops sell
def rack(w, W, H, D, n, tint=f.PINE):
    """Shelves without a back, against a wall. Returns the heights of the boards."""
    for x in (-W / 2 + .03, W / 2 - .03):
        bx(w, 'wood', (.05, D, H), (x, 0, H / 2), tint, 0)
    at = [.12 + (H - .16) * i / n for i in range(n + 1)]
    for z in at:
        bx(w, 'wood', (W - .08, D, .035), (0, 0, z), tint, 0)
    face(w, box(-W / 2 + .05, .1, W / 2 - .05, H), D / 2 - .01, 'wood', tuple(c * .7 for c in tint))
    w.solid((W, D, H), (0, 0, H / 2), 0, WOOD)
    return [z + .018 for z in at[:-1]]


@piece
def bread_rack(w):
    """Baskets of bread, 2.3 m wide. It is as hard as stone by now."""
    r = random.Random(4)
    for k, z in enumerate(rack(w, 2.3, 2.15, .46, 4)):
        for i in range(6):
            if r.random() < .82:
                long = k % 2 == 0
                loaf(w, T(-.92 + i * .37, r.uniform(-.05, .03), z) @ R(90 + r.uniform(-9, 9) if long else r.uniform(-20, 20), 'Z'), .40 if long else .29, 1.15 if long else 1.5, r.choice([rgb('#b9783a'), rgb('#9a5d2a'), rgb('#cf9a56')]))


@piece
def shoe_rack(w, seed=1):
    """Boxes of shoes up to the ceiling, 2.3 m wide. Only left ones are gone."""
    r = random.Random(seed)
    for z in rack(w, 2.3, 2.3, .38, 6, f.OAK):
        x = -1.06
        while x < .78:
            if r.random() < .84:
                for k in range(r.choice((1, 2, 2))):
                    bx(w, 'paint', (.32, .22, .115), (x + .17, -.03 + r.uniform(-.03, .03), z + .06 + k * .118), rgb(r.choice(('#e6dcc4', '#c9713a', '#5f8f86', '#e6dcc4', '#8c3a35', '#d8b13a'))), 0, rot=(0, 0, r.uniform(-7, 7)))
            x += .36


def shoe(w, m, k=1.0, tint=MAIN):
    """One man's shoe; its toe points to -y."""
    m = m @ f.xf((0, 0, 0), (0, 0, 0), (k, k, k))
    w.loft([[(x * a, y, z) for x, z in ((-1, 0), (1, 0), (1, h * .6), (.6, h), (-.6, h), (-1, h * .6))] for a, y, h in ((.030, -.15, .035), (.048, -.11, .055), (.050, -.04, .075), (.040, .04, .12), (.040, .10, .13), (.034, .13, .12))], m=m @ T(0, 0, .02), mat='leather', tint=tint)
    w.box((.10, .28, .02), .006, 1, m=m @ T(0, -.01, .01), mat='plain', tint=IRON)
    w.box((.075, .07, .035), .004, 1, m=m @ T(0, .095, .012), mat='plain', tint=IRON)


@piece
def survivor(w):
    """The last shoe of the sale on a pillar of marble, under a glass that was too small for the price."""
    w.lathe([(0, 0), (.30, 0), (.30, .10), (.22, .16), (.19, .90), (.27, .98), (.27, 1.06), (0, 1.06)], 12, mat='plain', tint=(.90, .88, .82))
    shoe(w, T(0, .02, 1.07) @ R(24, 'Z'), 1.9, rgb('#d3a13c'))
    w.solid((.56, .56, 1.3), (0, 0, .65), 0, STONE)


@piece
def toy_rack(w, seed=1):
    """Shelves of toys, 2.3 m wide: blocks, balls, ducks and tin robots without batteries."""
    r = random.Random(seed)
    colours = [rgb(c) for c in ('#c8443c', '#d8b13a', '#3f7f8c', '#5f8f4a', '#d9763a', '#e6dcc4')]
    for z in rack(w, 2.3, 2.0, .42, 4, rgb('#d9c49a')):
        x = -.98
        while x < 1.0:
            c, what = r.choice(colours), r.choice('bbbdrro')
            if what == 'b':
                for k in range(r.choice((1, 2, 3))):
                    bx(w, 'paint', (.13, .13, .13), (x, -.04, z + .066 + .131 * k), r.choice(colours), 0, rot=(0, 0, r.uniform(-20, 20)))
            elif what == 'o':
                w.ball(.10, 8, 6, m=T(x, -.03, z + .10), mat='plain', tint=c)
            elif what == 'd':
                duckling(w, T(x, -.03, z) @ R(r.uniform(-50, 50), 'Z'), .17)
            else:
                tin_robot(w, T(x, -.03, z) @ R(r.uniform(-25, 25), 'Z'), .30, c)
            x += .235


def duckling(w, m, h, tint=rgb('#e9b52f')):
    """A rubber duck of this height; it looks to -y."""
    m = m @ f.xf((0, 0, 0), (0, 0, 0), (h, h, h))
    seg = 16 if h > .5 else 7
    k = dict(mat='plain', tint=tint)
    w.ball(1, seg, seg // 2 + 1, m=m @ f.xf((0, .06, .30), (0, 0, 0), (.36, .46, .31)), **k)
    w.ball(1, seg, seg // 2 + 1, m=m @ f.xf((0, -.17, .73), (0, 0, 0), (.25, .25, .25)), **k)
    w.ball(1, seg, seg // 2, m=m @ f.xf((0, .45, .44), (-38, 0, 0), (.16, .20, .09)), **k)
    w.ball(1, 8, 4, m=m @ f.xf((0, -.43, .69), (0, 0, 0), (.13, .14, .04)), mat='plain', tint=rgb('#d9632a'))
    for s in (-1, 1):
        w.ball(1, 8, 5, m=m @ f.xf((s * .33, .10, .36), (0, s * 14, 0), (.07, .26, .16)), **k)
        w.ball(1, 6, 4, m=m @ f.xf((s * .13, -.36, .80), (0, 0, 0), (.035, .03, .045)), mat='plain', tint=IRON)


@piece
def duck(w):
    """The prize of the shop's lottery, 1.7 m high. Nobody dared to win it."""
    duckling(w, T(0, 0, 0), 1.7)
    w.solid((1.15, 1.5, 1.0), (0, .05, .5), 0, WOOD)
    w.solid((.8, .8, .75), (0, -.28, 1.3), 0, WOOD)


def tin_robot(w, m, h, tint):
    """A toy robot of this height; it looks to -y."""
    m = m @ f.xf((0, 0, 0), (0, 0, 0), (h, h, h))
    mat = 'metal' if h > .5 else 'paint'
    grey = rgb('#a9adab')
    for size, at, t in (((.44, .30, .36), (0, 0, .46), tint), ((.32, .28, .24), (0, 0, .80), grey), ((.15, .22, .22), (-.13, 0, .15), grey), ((.15, .22, .22), (.13, 0, .15), grey),
                        ((.18, .30, .06), (-.13, -.03, .03), tint), ((.18, .30, .06), (.13, -.03, .03), tint)):
        bx(w, mat, size, at, t, 0, m=m)
    for s in (-1, 1):
        bx(w, mat, (.09, .11, .34), (s * .28, -.04, .46), grey, 0, m=m, rot=(-24 if s > 0 else 12, 0, 0))
        w.ball(.045, 7, 4, m=m @ T(s * .075, -.14, .82), mat='lamp' if h > .5 else 'plain', tint=rgb('#ff5a3a'))
    if h > .5:
        w.tube([m @ Vector((.0, 0, .92)), m @ Vector((0, 0, 1.0))], .012, 5, mat='metal')
        w.ball(.05, 8, 5, m=m @ T(0, 0, 1.01), mat='plain', tint=rgb('#c8443c'))
        for i in range(3):
            w.lathe([(.035, 0), (.035, .02), (0, .02)], 8, m=m @ T(-.10 + i * .10, -.15, .54) @ R(90, 'X'), mat='plain', tint=rgb(('#e9b52f', '#ece3cd', '#c8443c')[i]))
        w.lathe([(.09, 0), (.09, .01), (0, .01)], 14, m=m @ T(0, -.15, .40) @ R(90, 'X'), mat='plain', tint=rgb('#ece3cd'))


@piece
def big_robot(w):
    """The shop's own robot, as tall as a customer. Its key is missing, too."""
    tin_robot(w, T(0, 0, 0), 1.9, MAIN)
    w.solid((.9, .7, 1.9), (0, 0, .95), 0, METAL)


@piece
def cubes(w):
    """Building blocks as large as stools: a pyramid of six."""
    c = [rgb(k) for k in ('#c8443c', '#d8b13a', '#3f7f8c', '#5f8f4a', '#d9763a', '#8a5a86')]
    for i, (x, z, a) in enumerate(((-.64, 0, 4), (.02, 0, -6), (.68, 0, 9), (-.30, .6, -8), (.36, .6, 5), (.02, 1.2, 14))):
        bx(w, 'paint', (.58, .58, .58), (x, 0, z + .30), c[i], .03, rot=(0, 0, a))
        bx(w, 'paint', (.36, .60, .36), (x, 0, z + .30), (.93, .88, .78), .02, rot=(0, 0, a))
    w.solid((1.95, .6, .6), (.02, 0, .3), 0, WOOD)
    w.solid((1.3, .6, .6), (.02, 0, .9), 0, WOOD)
    w.solid((.6, .6, .6), (.02, 0, 1.5), 0, WOOD)


@piece
def grille(w, W=1.0, H=2.5):
    """Bars of a cell, a metre of them."""
    for i in range(8):
        w.tube([(-W / 2 + (i + .5) * W / 8, 0, 0), (-W / 2 + (i + .5) * W / 8, 0, H)], .013, 5, mat='iron', tint=IRON, cap=False)
    for z in (.12, 1.05, H - .04):
        bx(w, 'iron', (W, .045, .03), (0, 0, z), IRON, 0)
    w.solid((W, .08, H), (0, 0, H / 2), 0, METAL, 2)


def define(d):
    """Tells a Dressing about all of it. Names of windows: win or door, look, leaves."""
    for name, make, size in (('bread_rack', bread_rack, (2.3, .46, 2.15)), ('survivor', survivor, (.6, .6, 1.4)), ('duck', duck, (1.2, 1.6, 1.7)), ('big_robot', big_robot, (.9, .7, 1.9)), ('cubes', cubes, (2, .6, 1.8)), ('grille', grille, (1, .05, 2.5))):
        d.define(name, make, size)
    for i in range(3):
        d.define(f'shoe_rack{i}', lambda w, k=i: shoe_rack(w, k + 1), (2.3, .38, 2.3))
        d.define(f'toy_rack{i}', lambda w, k=i: toy_rack(w, k + 1), (2.3, .42, 2.0))
    for look in ('curtain', 'dark', 'broken', 'blind', 'board', 'lit'):
        for leaves in ('open', 'shut', 'none'):
            if leaves == 'shut' and look != 'dark':
                continue
            name = 'win_shut' if leaves == 'shut' else f'win_{look}' if leaves == 'open' else f'win_{look}_bare'
            d.define(name, piece(lambda w, a=look, b=leaves: window(w, look=a, leaves=b, seed=len(a) + len(b))), (1.05, 0, 1.65))
    for look in ('curtain', 'dark', 'broken'):
        d.define(f'tall_{look}', piece(lambda w, a=look: window(w, 1.15, 2.35, a, 'open', len(a), False)), (1.15, 0, 2.35))
        d.define(f'small_{look}', piece(lambda w, a=look: window(w, .72, .95, a, 'none', len(a))), (.72, 0, .95))
        d.define(f'dormer_{look}', lambda w, a=look: dormer(w, a))
    for i in range(3):
        d.define(f'shop_{"abc"[i]}', lambda w, k=i: shop_front(w, k))
        d.define(f'flowers_{"abc"[i]}', lambda w, k=i: flower_box(w, k + 1))
        d.define(f'feast_{"abc"[i]}', lambda w, k=i: feast(w, k + 1))
        d.define(f'bread_{"abc"[i]}', lambda w, k=i: bread(w, 1.1, k + 1))
    d.define('shop_open', shop_open)
    d.define('house_door', house_door)
    d.define('awning', awning)
    d.define('awning_torn', lambda w: awning(w, True))
    d.define('lantern', wall_lantern)
    d.define('lantern_dead', lambda w: wall_lantern(w, False))
    d.define('lamp_post', lamp_post)
    d.define('lamp_post_dead', lambda w: lamp_post(w, False))
    for goods in ('cheese', 'bread', 'fruit', 'empty', 'junk'):
        d.define(f'stall_{goods}', lambda w, g=goods: stall(w, g))
        d.define(f'stall_{goods}_torn', lambda w, g=goods: stall(w, g, True))
    for name, make in dict(cow=cow, bicycle=bicycle, phone_box=phone_box, post_box=post_box, tub=tub, bin=bin_, pillar=telegram, fork=fork).items():
        d.define(name, make)
