"""The outsides of the town's big buildings: department store, cinema, church, cheese works, railway station and mill.

What lies behind their doors comes later, each as a house of its own. Until then the doors are shut, and what one sees of
the inside are the shallow boxes behind the shop windows. Heights count from the street.
"""
import math
import random

import bpy  # Comes first: it brings mathutils.
from mathutils import Matrix, Vector
from shapely import affinity
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

import cinema_plan
import furnish as f_
import ground
import store_plan
import town_plan as plan
from build import METAL, STONE, WOOD, rgb
from furnish import R, T, bx, piece
from hotel import edges
from kit import xf
from rooms import Z, polys, quad, sheet, strip
from town_houses import BOARDS, CEILING, COPPER, CURB, IRON, PLINTH, TRIM, WALLS, WOODY, Face, arch, band, blocks, chimney, curbs, floors, reveal, roof, sides, slope, slopes
from town_square import CHEESE as YOLK
from town_square import CRUST, FLAGS, garland
from town_things import GLOW, MAIN, NIGHT, STEEL, face, grid, star

SAND, GREEN, GOLD, WINE, TEAL, IVORY = map(rgb, ('#ead9b0', '#2f5a4a', '#d2a44a', '#7c2f35', '#2f6a70', '#efe4c8'))
BRICK, SOOT, SKIN = rgb('#c98a6e'), rgb('#3a3632'), rgb('#e8d3bb')
NEON, BULB = rgb('#ff5a4a'), rgb('#ffd9a0')
SLATE = rgb('#7d8790')


def segment(s, wide, z0, z1, rise=.0, n=8):
    """A hole with a flat arch: z1 is its top in the middle."""
    if rise <= 0:
        return box(s - wide / 2, z0, s + wide / 2, z1)
    r = (wide * wide / 4 + rise * rise) / (2 * rise)
    a = math.asin(min(1, wide / 2 / r))
    return Polygon([(s - wide / 2, z0), (s + wide / 2, z0)] + [(s + r * math.sin(a - 2 * a * i / n), z1 - r + r * math.cos(a - 2 * a * i / n)) for i in range(n + 1)])


def front(w, f, shape, holes, mat, tint, deep=.3, lining=None):
    """A wall with holes in it and the sides of those holes."""
    f.sheet(w, shape.difference(unary_union(holes)) if holes else shape, 0, mat, tint)
    for h in holes:
        reveal(w, f, h, -deep, 0, mat, lining or tint)


def bulbs(w, a, b, out, gap=.42, size=.11, colour=BULB, dead=.2, seed=1):
    """A row of small lamps between two points, flat on a surface that looks towards `out`."""
    a, b, n = Vector(a), Vector(b), Vector(out).normalized()
    u = (b - a).normalized()
    v = n.cross(u)
    r = random.Random(seed)
    k = max(1, round((b - a).length / gap))
    for i in range(k):
        p = a.lerp(b, (i + .5) / k) + n * .03
        on = r.random() > dead
        e = [p + u * size / 2 * x + v * size / 2 * y for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        quad(w, *(e if (e[1] - e[0]).cross(e[2] - e[1]).dot(n) > 0 else e[::-1]), 'lamp' if on else 'plain', colour if on else SOOT)


# ------------------------------------------------------------------ pieces that come more than once
def lattice(w, shape, panes, y, mat='plain', tint=GREEN, look='', seed=1, back=NIGHT):
    """Iron between panes of glass, and what is missing of it."""
    r = random.Random(seed)
    inside = [p.intersection(shape.buffer(-.09)) for p in panes]
    inside = [p for p in inside if p.area > .02]
    face(w, shape.difference(unary_union(inside)), y, mat, tint)
    if look == 'broken':
        gone = [star((p.bounds[0] + p.bounds[2]) / 2, (p.bounds[1] + p.bounds[3]) / 2, r.uniform(.30, .55) * min(1.2, p.bounds[2] - p.bounds[0], p.bounds[3] - p.bounds[1]) + .08, r, 11) for p in inside if r.random() < .45]
        face(w, shape, y + .09, 'plain', back)
        face(w, shape.difference(unary_union(gone)) if gone else shape, y + .04, 'glass')
    else:
        face(w, shape, y + .04, 'glass')


STORE_BAY = (4.4, 10.5)


def store_bay(w, look=''):
    """Three storeys of iron and glass between two pillars of the store."""
    W, H = STORE_BAY
    shape = segment(0, W, 0, H, .9)
    panes = []
    for z0, z1 in ((0, 3.1), (3.9, 7.3), (8.1, H)):
        panes += [box(-W / 2 + .10, z0 + .10, -.92, z1 - .85), box(-.80, z0 + .10, .80, z1 - .85), box(.92, z0 + .10, W / 2 - .10, z1 - .85)]
        panes += grid(-W / 2 + .10, z1 - .77, W / 2 - .10, z1 - .06, 6, 1, .07)
    lattice(w, shape, panes, .04, look=look, seed=5)
    for x in (-.86, .86):
        bx(w, 'plain', (.12, .16, H - .35), (x, 0, H / 2 - .10), GREEN, 0)
    for z in (3.5, 7.7):
        bx(w, 'plain', (W, .14, .64), (0, 0, z), GREEN, 0)
        for x in (-1.5, 0, 1.5):
            # Gilded garlands on the bands between the storeys.
            w.lathe([(.17, 0), (.15, .05), (0, .07)], 8, m=xf((x, -.07, z), (90, 0, 0)), mat='plain', tint=GOLD)
            if x < 1:
                face(w, Polygon([(x + .22, z + .10), (x + .75, z - .12), (x + 1.28, z + .10), (x + 1.28, z + .02), (x + .75, z - .22), (x + .22, z + .02)]), -.08, 'plain', GOLD)
    for z in (3.9, 8.1):
        # A little balcony rail in the middle.
        for i in range(7):
            bx(w, 'plain', (.03, .03, .62), (-.72 + i * .24, -.12, z + .40), IRON, 0)
        bx(w, 'plain', (1.60, .05, .05), (0, -.12, z + .72), IRON, 0)


DISPLAY = (4.3, 3.03)


def display(w, look=''):
    """The frame and the pane of a shop window of the store."""
    W, H = DISPLAY
    shape = segment(0, W, 0, H, .35)
    panes = [box(-W / 2 + .10, .10, W / 2 - .10, 2.28)] + grid(-W / 2 + .10, 2.36, W / 2 - .10, H - .08, 7, 1, .06)
    r = random.Random(3)
    ring = shape.difference(unary_union([p.intersection(shape.buffer(-.09)) for p in panes]))
    face(w, ring, .02, 'plain', GREEN)
    bx(w, 'plain', (W, .12, .09), (0, .04, 2.32), GREEN, 0)
    glass = shape
    if look == 'broken':
        glass = shape.difference(star(.35, 1.10, 1.25, r, 19))
    if look == 'open':
        # What was in the way of a stone, and of all who came after it.
        glass = unary_union([shape.difference(box(-1.25, -1, 1.25, 2.6)).difference(star(.0, 1.2, 1.9, r, 23)), box(-W / 2, 2.32, W / 2, H).intersection(shape)])
    for y, n in ((.06, -1), (.065, 1)):
        sheet(w, glass, (0, y, 0), (1, 0, 0), Z, (0, n, 0), 'glass')
    if look == 'broken':
        for i in range(22):
            a = r.uniform(0, math.tau)
            p = Vector((r.uniform(-1.2, 1.6), -r.uniform(.05, .7), .015))
            w.flat([p + Vector((math.cos(a + k * 2.1) * r.uniform(.015, .07), math.sin(a + k * 2.1) * r.uniform(.015, .07), 0)) for k in range(3)], [(0, 1, 2)], [(0, 0)] * 3, 'glass')


def grand_doors(w):
    """Doors of glass and brass, five metres wide, chained."""
    W, H = 5.2, 3.7
    shape = segment(0, W, 0, H, .5)
    leaves = [(-2.42, -1.28), (-1.18, -.05), (.05, 1.18), (1.28, 2.42)]
    panes = [box(a + .12, .42, b - .12, 2.38) for a, b in leaves] + grid(-2.5, 2.62, 2.5, H - .08, 8, 1, .07)
    lattice(w, shape, panes, .0)
    for a, b in leaves:
        bx(w, 'plain', (b - a - .1, .03, .28), ((a + b) / 2, -.02, .20), GOLD, 0)
        bx(w, 'plain', (.05, .07, 1.1), (b - .10 if a in (-2.42, .05) else a + .10, -.05, 1.35), GOLD, 0)
    for i in range(7):
        w.ball(.045, 5, 4, m=T(-.24 + i * .08, -.10, 1.18 - .05 * (3 - abs(i - 3))), mat='plain', tint=STEEL)
    bx(w, 'plain', (.13, .06, .15), (0, -.12, .98), GOLD, .01)


def grand_doors_open(w):
    """The great door of the store with all four leaves folded against the sides."""
    for s in (-1, 1):
        for k in range(2):
            m = T(s * (2.44 - .07 * k), -.02, 0) @ R(s * (84 + 6 * k), 'Z') @ T(-s * .57, 0, 0)
            bx(w, 'plain', (1.12, .05, 2.5), (0, 0, 1.27), GREEN, 0, m=m)
            for side_ in (-1, 1):
                bx(w, 'glass', (.88, .01, 1.96), (0, side_ * .028, 1.40), None, 0, m=m)
                bx(w, 'plain', (1.02, .015, .28), (0, side_ * .03, .20), GOLD, 0, m=m)
    bx(w, 'plain', (5.2, .08, .16), (0, 0, 2.60), GREEN, 0)
    for i in range(8):
        bx(w, 'glass', (.56, .02, .74), (-2.17 + i * .62, 0, 3.05), None, 0)
        bx(w, 'plain', (.06, .06, .86), (-2.48 + i * .62, 0, 3.05), GREEN, 0)


def mannequin(w, pose=0):
    """One of those who are still waiting for the sale. It takes the colour of its clothes from the copy. Front to -y."""
    def ring(z, a, b, x=0.0, y=0.0, n=8):
        return [(x + a * math.cos(math.tau * i / n), y + b * math.sin(math.tau * i / n), z) for i in range(n)]
    w.lathe([(.23, 0), (.23, .015), (0, .03)], 10, mat='plain', tint=STEEL)
    w.tube([(0, .03, .02), (0, .03, .55)], .014, 4, mat='plain', tint=STEEL, cap=False)
    k = dict(mat='plain', sharp=50)
    for s in (-1, 1):
        w.lathe([(.035, 0), (.05, .06), (.036, .14), (.055, .34), (.045, .46), (.085, .80)], 6, m=T(s * .085, 0, .05), tint=SKIN if pose != 1 else SOOT, cap=False, **k)
        bx(w, 'plain', (.08, .22, .06), (s * .085, -.05, .055), SOOT if pose == 1 else MAIN, 0)
    top = [ring(.80, .165, .115), ring(1.04, .125, .085), ring(1.30, .165, .115, y=-.01), ring(1.43, .185, .085), ring(1.49, .07, .06)]
    w.loft(top, tint=MAIN, **k)
    if pose == 0:
        w.lathe([(.33, .52), (.24, .80), (.128, 1.05)], 10, tint=MAIN, cap=False, **k)
        w.lathe([(.32, .53), (.0, .60)], 10, mat='plain', tint=NIGHT, cap=False)
    if pose == 2:
        w.lathe([(.27, .42), (.21, .85), (.15, 1.05), (.18, 1.30)], 10, tint=MAIN, cap=False, **k)
        w.lathe([(.26, .43), (.0, .50)], 10, mat='plain', tint=NIGHT, cap=False)
    w.lathe([(.05, 1.46), (.043, 1.54), (.05, 1.60)], 7, tint=SKIN, cap=False, **k)
    w.ball(1, 9, 7, m=xf((0, -.015, 1.685), (0, 0, 0), (.088, .108, .125)), mat='plain', tint=SKIN)
    arms = {0: (((-.20, 0, 1.40), (-.36, .02, 1.16), (-.17, -.10, 1.00)), ((.20, 0, 1.40), (.31, -.06, 1.14), (.30, -.24, .94))),
            1: (((-.20, 0, 1.40), (-.30, 0, 1.12), (-.28, -.10, .86)), ((.20, 0, 1.40), (.36, -.12, 1.56), (.34, -.20, 1.84))),
            2: (((-.20, 0, 1.40), (-.31, -.04, 1.13), (-.24, -.30, 1.12)), ((.20, 0, 1.40), (.30, 0, 1.12), (.32, -.06, .84)))}[pose]
    for a in arms:
        w.tube(a, [.048, .040, .028], 6, tint=MAIN if pose else SKIN, **k)
        w.ball(.036, 6, 4, m=T(*a[-1]), mat='plain', tint=SKIN)
    if pose == 0:
        w.lathe([(.20, 0), (.19, .02), (.10, .03), (.09, .12), (0, .13)], 12, m=xf((0, -.01, 1.765), (-6, 5, 0)), mat='plain', tint=MAIN)
    if pose != 1:
        x, y, z = arms[1][-1]
        bx(w, 'plain', (.13, .30, .34), (x, y, z - .32), rgb('#d9b44a') if pose else rgb('#ece3cd'), 0)
        w.tube([(x, y - .08, z - .15), (x, y, z), (x, y + .08, z - .15)], .008, 4, mat='plain', tint=SOOT, cap=False)
    else:
        bx(w, 'plain', (.05, .02, .22), (0, -.125, 1.28), rgb('#a8443c'), 0)
    w.solid((.5, .5, 1.75), (0, 0, .87), 0, WOOD)


def cinema_doors(w):
    """Two leaves with round windows and brass."""
    W, H = 1.7, 2.45
    for s in (-1, 1):
        bx(w, 'plain', (W / 2 - .02, .05, H), (s * W / 4, 0, H / 2), WINE, 0)
        w.lathe([(.25, 0), (.25, .03), (.20, .03), (.20, .01)], 14, m=xf((s * W / 4, -.025, 1.62), (90, 0, 0)), mat='plain', tint=GOLD, cap=False)
        w.lathe([(.20, .012), (0, .012)], 14, m=xf((s * W / 4, -.025, 1.62), (90, 0, 0)), mat='glass', cap=False)
        bx(w, 'plain', (W / 2 - .08, .02, .30), (s * W / 4, -.03, .19), GOLD, 0)
        bx(w, 'plain', (.045, .06, .80), (s * .09, -.05, 1.10), GOLD, 0)


def arch_window(w, look='', W=1.5, H=3.6, tint=TRIM):
    """A tall window with a round top, for the church and the station."""
    shape = arch(0, W, H)
    panes = grid(-W / 2 + .08, .08, W / 2 - .08, H - W / 2 - .04, 2, 4, .06)
    a = [Polygon([(.05 * math.cos(t), 0), *[((W / 2 - .09) * math.cos(t0 + (t1 - t0) * i / 4), (W / 2 - .09) * math.sin(t0 + (t1 - t0) * i / 4)) for i in range(5)]]) for t, t0, t1 in ((0, .04, .99), (1.5, 1.10, 2.04), (3, 2.15, 3.10))]
    panes += [affinity.translate(q.buffer(0), 0, H - W / 2 + .06) for q in a]
    lattice(w, shape, panes, .10, tint=tint, look=look, seed=9)


def works_window(w, look=''):
    """A window of the cheese works: small panes in iron, a flat arch on top."""
    W, H = 2.6, 4.2
    shape = segment(0, W, 0, H, .45)
    lattice(w, shape, grid(-W / 2 + .07, .07, W / 2 - .07, H - .06, 5, 6, .05), .12, tint=rgb('#4a5a55'), look=look, seed=4)


def cheese_wheel(w, r, t, m, seed=1, bite=0, rind=CRUST, segs=14, holes=0):
    """A wheel of cheese that lies flat; bite: how many degrees somebody has eaten."""
    if bite:
        n = segs
        a0, a1 = math.radians(bite / 2), math.tau - math.radians(bite / 2)
        P = [(r * math.cos(a0 + (a1 - a0) * i / n), r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
        shape = Polygon([(0, 0), *P])
        for z, up in ((t, 1), (0, -1)):
            sheet_m(w, shape, m, z, up, rind)
        for a, b in zip(P, P[1:]):
            q = [m @ Vector((*a, 0)), m @ Vector((*b, 0)), m @ Vector((*b, t)), m @ Vector((*a, t))]
            quad(w, *q, 'plain', rind)
        rnd = random.Random(seed)
        for p, flip in ((P[0], False), (P[-1], True)):
            # The cut, with its holes.
            q = [m @ Vector((0, 0, 0)), m @ Vector((*p, 0)), m @ Vector((*p, t)), m @ Vector((0, 0, t))]
            quad(w, *(q if not flip else q[::-1]), 'plain', YOLK)
            u = Vector((*p, 0)).normalized()
            out = Vector((u.y, -u.x, 0)) * (1 if not flip else -1)
            for _ in range(holes):
                c = u * rnd.uniform(.12, .9) * r + Z * rnd.uniform(.18, .82) * t + out * .006
                k = rnd.uniform(.035, .11) * r
                ring = [m @ (c + u * k * math.cos(math.tau * i / 9) + Z * k * math.sin(math.tau * i / 9)) for i in range(9)]
                nrm = (ring[1] - ring[0]).cross(ring[2] - ring[1])
                ring = ring if nrm.dot(m.to_3x3() @ out) > 0 else ring[::-1]
                w.flat(ring, [tuple(range(9))], [(0, 0)] * 9, 'plain', tuple(c * .62 for c in YOLK))
        return
    w.lathe([(r * .97, 0), (r, t * .12), (r, t * .88), (r * .97, t), (0, t)], segs, m=m, mat='plain', tint=rind, cap=False)


PRIZE = (1.2, .96)                        # the wheel that rolls: half its height, how thick it is


def prize(w):
    """First prize of the cheese rolling, one ton of it, standing on its edge: it rolls along x."""
    from town_train import words
    r, t = PRIZE
    wax = rgb('#b8352b')
    side = xf((0, 0, 0), (90, 0, 0))
    w.lathe([(0, -t / 2), (r - .09, -t / 2), (r - .02, -t / 2 + .05), (r, -t / 2 + .13), (r, t / 2 - .13), (r - .02, t / 2 - .05), (r - .09, t / 2), (0, t / 2)], 32, m=side, mat='plain', tint=wax, cap=False)
    spark = lambda z: Polygon([(.13 * (1 if i % 2 == 0 else .42) * math.sin(math.tau * i / 10), z + .13 * (1 if i % 2 == 0 else .42) * math.cos(math.tau * i / 10)) for i in range(10)])
    for s in (-1, 1):
        m = Matrix(((-s, 0, 0, 0), (0, 0, s, s * (t / 2 + .006)), (0, 1, 0, 0), (0, 0, 0, 1)))
        disc = lambda q, x=0, y=0, n=28: Polygon([(x + q * math.cos(math.tau * i / n), y + q * math.sin(math.tau * i / n)) for i in range(n)])
        sheet_m(w, disc(.86), m, 0, 1, YOLK)
        sheet_m(w, disc(.79), m, .004, 1, IVORY)
        words(w, 'GRAND', .42, m @ T(0, .17, .008), wax, 'limelight')
        words(w, 'PRIX', .42, m @ T(0, -.21, .008), wax, 'limelight')
        sheet_m(w, spark(.56), m, .008, 1, GOLD)
        sheet_m(w, spark(-.57), m, .008, 1, GOLD)
    rnd = random.Random(5)
    for i in range(11):
        # Without them one could not see it roll.
        a, y, q = math.tau * (i + rnd.uniform(-.2, .2)) / 11, rnd.uniform(-.24, .24), rnd.uniform(.07, .13)
        n = Vector((math.cos(a), 0, math.sin(a)))
        u = Vector((-n.z, 0, n.x))
        ring = [n * (r + .004 - q * q * math.sin(math.tau * k / 9) ** 2 / (2 * r)) + Vector((0, y + q * math.cos(math.tau * k / 9), 0)) + u * q * math.sin(math.tau * k / 9) for k in range(9)]
        nrm = (ring[1] - ring[0]).cross(ring[2] - ring[1])
        w.flat(ring if nrm.dot(n) > 0 else ring[::-1], [tuple(range(9))], [(0, 0)] * 9, 'plain', YOLK)


def wedge(w):
    """All that keeps it from rolling; it points to -x."""
    P = [Vector((x, y, z)) for y in (-.3, .3) for x, z in ((-.34, 0), (.34, 0), (.34, .36))]
    for q in ((0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)):
        v = [P[i] for i in q]
        w.flat(v, [tuple(range(len(v)))], [(p.x * 80, p.z * 80) if abs(v[0].y - v[1].y) < .01 and abs(v[1].y - v[2].y) < .01 else (p.y * 80, p.x * 80) for p in v], 'planks', BOARDS)
    w.torus(.09, .018, 10, 4, m=xf((.36, 0, .2), (0, 90, 0)), mat='plain', tint=SOOT)


def race(w, d):
    """The cheese rolling was to start at three o'clock, down the ramp and along Wall Street."""
    from town_train import words
    x0, x1, _, wide = plan.RAMP
    up, y, x = -ground.TOWN, plan.WALL - wide + 1.0, x1 - 1.6
    d.put('prize', x, y, up + PRIZE[0], 0, solid=False)
    d.loose['prize'] = len(d.rows) - 1
    d.put('wedge', x + .82, y, up, 0, solid=False)
    d.loose['wedge'] = len(d.rows) - 1
    d.spare |= {d.loose['prize'], d.loose['wedge']}
    # The start: a board on two poles, and what those read who stand below.
    old, w.room = w.room, .9
    a, b, top = plan.WALL - .4, plan.WALL - wide + .42, up + 4.1
    for v in (a, b):
        w.tube([(x1 + .1, v, up), (x1 + .1, v, top + .1)], .06, 6, mat='planks', tint=IVORY, cap=False)
        w.ball(.10, 8, 6, m=xf((x1 + .1, v, top + .14)), mat='plate', tint=GOLD)
        w.solid((.16, .16, top - up), (x1 + .1, v, (top + up) / 2), 0, WOOD)
    m = (a + b) / 2
    w.b('planks', (.07, a - b - .1, .82), (x1 + .1, m, top - .5), tint=WINE, bevel=0, solid=False)
    face = lambda s: Matrix(((0, 0, s, x1 + .1 + s * .045), (s, 0, 0, m), (0, 1, 0, top - .5), (0, 0, 0, 1)))
    words(w, 'CHEESE ROLLING', .52, face(-1), IVORY, 'limelight')
    words(w, 'IF YOU CAN READ THIS, RUN', .31, face(1), YOLK, spacing=1.05)
    for i in range(2 * 13):
        # The line, in black and white.
        k, j = i // 2, i % 2
        v0 = plan.WALL - wide + .42 + (wide - .5) * k / 13
        v1 = v0 + (wide - .5) / 13
        c = SOOT if (k + j) % 2 else IVORY
        u = x1 - .62 + j * .3
        quad(w, (u, v0, up + .012), (u + .3, v0, up + .012), (u + .3, v1, up + .012), (u, v1, up + .012), 'plain', c)
    w.room = old


def sheet_m(w, shape, m, z, up, tint):
    """A flat shape in the plane of a matrix."""
    q = m.to_3x3()
    sheet(w, shape, m @ Vector((0, 0, z)), q @ Vector((1, 0, 0)), q @ Vector((0, 1, 0)), q @ Vector((0, 0, up)), 'plain', tint)


def cheese_pallet(w):
    """Twelve wheels that never left the works."""
    for x in (-.5, 0, .5):
        bx(w, 'planks', (.10, 1.1, .10), (x, 0, .05), WOODY, 0)
    for y in (-.45, -.15, .15, .45):
        bx(w, 'planks', (1.25, .16, .03), (0, y, .115), BOARDS, 0)
    r = random.Random(8)
    for x in (-.31, .31):
        for k in range(4 if x < 0 else 3):
            cheese_wheel(w, .30, .17, xf((x + r.uniform(-.03, .03), r.uniform(-.05, .05), .13 + k * .175)), rind=CRUST if k % 2 else YOLK, segs=12)
    w.solid((1.25, 1.1, .8), (0, 0, .4), 0, WOOD)


def mill_wheel(w):
    """The wheel of the mill, axis along x. The game turns it."""
    r, half = 2.5, .62
    wood = tuple(c * .85 for c in WOODY)
    for x in (-half, half):
        for a, b in ((r, r - .24),):
            n = 20
            for i in range(n):
                t0, t1 = math.tau * i / n, math.tau * (i + 1) / n
                P = lambda q, t, o: Vector((x + o, q * math.cos(t), q * math.sin(t)))
                for o, s in ((-.05, -1), (.05, 1)):
                    v = [P(a, t0, o), P(a, t1, o), P(b, t1, o), P(b, t0, o)]
                    nrm = (v[1] - v[0]).cross(v[2] - v[1])
                    quad(w, *(v if nrm.x * s > 0 else v[::-1]), 'planks', wood)
                for q, s in ((a, 1), (b, -1)):
                    v = [P(q, t0, -.05), P(q, t0, .05), P(q, t1, .05), P(q, t1, -.05)]
                    nrm = (v[1] - v[0]).cross(v[2] - v[1])
                    m_ = Vector((0, math.cos((t0 + t1) / 2), math.sin((t0 + t1) / 2))) * s
                    quad(w, *(v if nrm.dot(m_) > 0 else v[::-1]), 'planks', wood)
        for i in range(6):
            t = math.tau * i / 6
            w.beam('planks', (x, 0, 0), (x, (r - .1) * math.cos(t), (r - .1) * math.sin(t)), .10, .08, tint=wood)
    for i in range(16):
        t = math.tau * (i + .5) / 16
        c, s = math.cos(t), math.sin(t)
        a, b = Vector((0, (r - .34) * c, (r - .34) * s)), Vector((0, (r + .04) * math.cos(t + .10), (r + .04) * math.sin(t + .10)))
        w.beam('planks', a, b, .05, 2 * half - .1, tint=BOARDS, up=(1, 0, 0))
    w.lathe([(.26, -.75), (.26, .75)], 10, m=xf((0, 0, 0), (0, 90, 0)), mat='plate', tint=SOOT)


def bell(w):
    w.lathe([(.55, 0), (.50, .12), (.36, .40), (.30, .72), (.18, .84), (0, .88)], 14, mat='plate', tint=rgb('#b58a3e'), cap=False)
    w.lathe([(.50, .01), (.30, .40), (0, .60)], 14, mat='plain', tint=NIGHT, cap=False)
    w.tube([(0, 0, .5), (0, 0, -.05)], .03, 5, mat='plain', tint=SOOT)
    w.ball(.09, 8, 5, m=T(0, 0, -.08), mat='plain', tint=SOOT)


def blot(rng, x, y, a, b, n=11):
    """One of a cow's patches."""
    return Polygon([(x + a * rng.uniform(.72, 1.12) * math.cos(math.tau * i / n), y + b * rng.uniform(.72, 1.12) * math.sin(math.tau * i / n)) for i in range(n)])


def wrap(w, shape, r, segs, place, mat, tint):
    """A flat shape round a cylinder with this many sides: its x runs along the skin, y along the axis. place(angle, y) -> point."""
    step = math.tau / segs
    x0, _, x1, _ = shape.bounds
    for i in range(math.floor(x0 / r / step), math.ceil(x1 / r / step)):
        a0, a1 = i * step, (i + 1) * step
        for p in polys(shape.intersection(box(a0 * r, -99, a1 * r, 99))):
            c = list(p.exterior.coords)[:-1]
            q = [Vector(place(a0, y)).lerp(Vector(place(a1, y)), (x / r - a0) / step) for x, y in c]
            out = Vector(place((a0 + a1) / 2, 0)) - Vector(place((a0 + a1) / 2 + math.pi, 0))
            n = sum(((q[j] - q[0]).cross(q[j + 1] - q[0]) for j in range(1, len(q) - 1)), Vector())
            w.flat(q if n.dot(out) > 0 else q[::-1], [tuple(range(len(q)))], [(0, 0)] * len(q), mat, tint)


def wagon(w, kind='box'):
    """A freight wagon, 9 m long, its rails at z = 0, along x."""
    rust = rgb('#7a4632')
    bx(w, 'plate', (8.8, 2.3, .24), (0, 0, 1.12), SOOT, 0)
    for x in (-3.0, 3.0):
        for y in (-.80, .80):
            w.lathe([(.50, -.05), (.50, .02), (.45, .06), (.20, .05), (0, .08)], 14, m=xf((x, y, .50), (90 * (1 if y < 0 else -1), 0, 0)), mat='plate', tint=SOOT, cap=False)
            bx(w, 'plate', (1.3, .10, .24), (x, y * 1.14, .84), SOOT, 0)
        bx(w, 'plate', (.14, 1.7, .14), (x, 0, .50), SOOT, 0)
    for s in (-1, 1):
        for y in (-.75, .75):
            w.lathe([(.07, 0), (.07, .34), (.20, .36), (.20, .42), (0, .44)], 9, m=xf((s * 4.4, y, 1.10), (0, 90 * s, 0)), mat='plate', tint=SOOT, cap=False)
    if kind == 'box':
        bx(w, 'planks', (8.6, 2.5, 2.35), (0, 0, 2.42), MAIN, 0)
        for s in (-1, 1):
            for x in (-4.2, -2.8, -1.05, 1.05, 2.8, 4.2):
                bx(w, 'plate', (.10, .06, 2.35), (x, s * 1.27, 2.42), SOOT, 0)
            bx(w, 'planks', (2.0, .05, 2.1), (.35, s * 1.29, 2.36), tuple(c * .8 for c in BOARDS), 0)
        q = [(1.36, 0), (1.10, .26), (.55, .44), (0, .50), (-.55, .44), (-1.10, .26), (-1.36, 0)]
        for (y0, z0), (y1, z1) in zip(q, q[1:]):
            quad(w, (-4.4, y0, 3.58 + z0), (4.4, y0, 3.58 + z0), (4.4, y1, 3.58 + z1), (-4.4, y1, 3.58 + z1), 'plate', STEEL)
        for s in (-1, 1):
            sheet(w, Polygon([(y, z) for y, z in q]), (s * 4.4, 0, 3.58), (0, 1, 0), Z, (s, 0, 0), 'planks', MAIN)
        w.solid((8.8, 2.6, 3.2), (0, 0, 2.5), 0, WOOD)
    elif kind == 'tank':
        # Milk, on its way to nowhere.
        w.lathe([(0, -4.0), (.70, -3.92), (1.05, -3.6), (1.12, -3.2), (1.12, 3.2), (1.05, 3.6), (.70, 3.92), (0, 4.0)], 16, m=xf((0, 0, 2.36), (0, 90, 0)), mat='plain', tint=IVORY, cap=False)
        for x in (-2.6, 0, 2.6):
            w.lathe([(1.14, -.05), (1.14, .05)], 16, m=xf((x, 0, 2.36), (0, 90, 0)), mat='plate', tint=SOOT, cap=False)
        r = random.Random(14)
        for x, a, l, h in ((-1.4, .55, 1.0, .62), (1.3, -.6, 1.15, .7), (.2, 2.6, .9, .7), (-2.9, 3.4, .8, .6), (2.9, 1.8, .7, .6), (-.6, 4.4, .85, .6), (2.4, 3.6, .7, .55)):
            wrap(w, blot(r, a * 1.132, x, h, l), 1.132, 16, lambda t, y: (y, 1.132 * math.cos(t), 2.36 + 1.132 * math.sin(t)), 'plain', SOOT)
        w.lathe([(.34, 0), (.34, .24), (.40, .26), (.40, .32), (0, .36)], 12, m=T(0, 0, 3.42), mat='plate', tint=STEEL, cap=False)
        w.solid((8.0, 2.2, 2.4), (0, 0, 2.36), 0, METAL)
    else:
        bx(w, 'planks', (8.8, 2.6, .10), (0, 0, 1.29), WOODY, 0)
        for x in (-4.2, -2.1, 0, 2.1, 4.2):
            for s in (-1, 1):
                bx(w, 'plate', (.09, .09, .9), (x, s * 1.28, 1.7), rust, 0)
        w.solid((8.8, 2.6, 1.0), (0, 0, .84), 0, WOOD)


def define(d):
    """Tells a Dressing about the pieces."""
    for k in ('', '_broken'):
        q = k[1:]
        d.define('store_bay' + k, lambda w, a=q: store_bay(w, a), (4.4, 0, 10.5))
        d.define('display' + k, lambda w, a=q: display(w, a), (4.3, 0, 3.0))
        d.define('arch_window' + k, lambda w, a=q: arch_window(w, a), (1.5, 0, 3.6))
        d.define('works_window' + k, lambda w, a=q: works_window(w, a), (2.6, 0, 4.2))
    d.define('display_open', lambda w: display(w, 'open'), (4.3, 0, 3.0))
    d.define('grand_doors', grand_doors, (5.2, 0, 3.7))
    d.define('grand_doors_open', grand_doors_open, (5.2, 0, 3.7))
    d.define('cinema_doors', cinema_doors, (1.7, 0, 2.5))
    for i in range(3):
        d.define('mannequin_' + 'abc'[i], lambda w, k=i: mannequin(w, k))
    d.define('cheese_pallet', cheese_pallet)
    d.define('mill_wheel', mill_wheel)
    d.define('bell', bell)
    d.define('prize', prize)
    d.define('wedge', wedge)
    for k in ('box', 'tank', 'flat'):
        d.define(f'wagon_{k}', lambda w, a=k: wagon(w, a))


# ------------------------------------------------------------------ the department store
def store(w, d):
    """GALERIE STILLWATER: stone pillars, iron and glass between them, a dome over the middle. Everything must go."""
    r = plan.STORE
    side, top = sides(r), 17.4
    rnd = random.Random(12)
    sand = tuple(c * .94 for c in SAND)
    for k, n in (('E', 5), ('N', 6), ('S', 6)):
        f = side[k]
        step = f.len / n
        w.room = 1.0
        shop, high = [], []
        for i in range(n):
            s = (i + .5) * step
            door = k == 'E' and i == 2
            shop.append(segment(s, 5.2, -.4, 3.7 + CURB, .5) if door else segment(s, *DISPLAY[:1], .62, .62 + DISPLAY[1], .35))
            high.append(segment(s, STORE_BAY[0], 5.6, 5.6 + STORE_BAY[1], .9))
            with f.at(w, s, 5.6, -.35):
                d.put('store_bay_broken' if rnd.random() < .35 else 'store_bay', 0, 0, 0, 0, solid=False)
            if door:
                entrance(w, d, f, s)
            elif k == 'S' and abs(f.p(s, 0).x - store_plan.WINDOW[0]) < .1:
                broken_window(w, d, f, s)
            else:
                window_box(w, d, f, s, rnd)
        f.sheet(w, box(0, -.35, f.len, top).difference(unary_union(shop + high)), 0, 'concrete', SAND)
        for h in high:
            reveal(w, f, h, -.35, 0, 'concrete', sand)
        # The band with the name, and pillars from the pavement to the roof.
        f.box(w, 'plain', (f.len + .24, .24, 1.24), f.len / 2, 4.78, .0, GREEN)
        for z, h, o in ((4.12, .10, .20), (5.44, .12, .26)):
            f.box(w, 'plain', (f.len + 2 * o, 2 * o, h), f.len / 2, z, .0, GOLD)
        w.decal('galerie', 13.0, f.p(f.len / 2, 4.78, .125), f.out)
        w.room = .5
        for i in range(n + 1):
            s = min(max(i * step, .45), f.len - .45)
            wide = .9 if i in (0, n) else .74
            f.box(w, 'concrete', (wide, .44, 11.4), s, 11.0, .0, SAND)
            f.box(w, 'concrete', (wide, .44, 4.4), s, 1.9, .0, SAND)
            f.box(w, 'stone', (wide + .20, .64, .95), s, .32, .0, PLINTH)
            f.box(w, 'plaster', (wide + .24, .72, .34), s, 16.35, .0, TRIM)
            f.box(w, 'plain', (.46, .52, .46), s, 15.75, .0, GOLD)
            # On the roof's edge: a post with a gilded ball.
            f.box(w, 'concrete', (.8, .55, 1.15), s, top + .57, -.2, SAND)
            q = f.p(s, top + 1.15, -.2)
            w.lathe([(.10, 0), (.10, .10), (.26, .28), (.26, .44), (.10, .62), (0, .66)], 8, m=xf(q), mat='plain', tint=GOLD)
    f = side['W']
    w.room = .45
    gate = segment(15, 3.6, -.4, 3.5, .4)
    at, wide, high = store_plan.GATE
    a, b = r[3] - at - wide / 2, r[3] - at + wide / 2
    way = box(a, -.4, b, CURB + high)              # half of the gate is gone
    dark = tuple(c * .85 for c in SAND)
    f.sheet(w, box(0, -.35, f.len, top).difference(gate), 0, 'plaster', dark)
    reveal(w, f, gate, -.3, 0, 'plaster', dark)
    f.sheet(w, gate.difference(way), -.3, 'planks', WOODY, turn=True)
    for s, long_, lean in ((a - .25, 2.7, 9), (b + .25, 1.7, -4), (b + .9, 2.4, -14)):
        with f.at(w, s, 0, .16):
            w.b('planks', (.24, .05, long_), (0, 0, long_ / 2), rot=(-6, lean, 0), tint=WOODY, bevel=0, solid=False)
    p, q = f.p(a, 0, -.45), f.p(b, 0, .75)
    floors(w, box(p.x, q.y, q.x, p.y) if p.x < q.x else box(q.x, q.y, p.x, p.y), CURB, 'concrete', (.9, .88, .84))
    for s in (4, 9.5, 21, 26):
        for z in (5.6, 9.8, 13.8):
            with f.at(w, s, z, .16):
                d.put('win_' + rnd.choice(('dark', 'broken', 'board')) + '_bare', 0, 0, 0, 0, solid=False)
    for s in (12.4, 28.6):
        w.tube([f.p(s, .1, .08), f.p(s, top - .7, .08)], .06, 6, mat='plate', tint=COPPER, cap=False)
    w.room = .6
    for k in 'NESW':
        f = side[k]
        band(w, f, 16.55, [(0, 0), (.14, .08), (.14, .26), (.46, .52), (.46, .76), (0, .86)], 'plaster', TRIM, turn=(True, True))
        f.box(w, 'concrete', (f.len - .1, .3, .85), f.len / 2, top + .42, -.2, SAND)
    x0, y0, x1, y1 = r
    w.room = .35
    sheet(w, box(*r).difference(Point((x0 + x1) / 2, (y0 + y1) / 2).buffer(6.6, 12)), (0, 0, top), (1, 0, 0), (0, 1, 0), Z, 'concrete', (.72, .72, .74))
    dome(w, (x0 + x1) / 2, (y0 + y1) / 2, top)
    w.room = .5
    for y in (y0 + 2.5, y1 - 2.5):
        turret(w, x1 - 2.5, y, top)
    # Solid are the outer walls and the roof: what stands between them comes with the inside (store.py).
    ring = box(*r).difference(unary_union([box(x1 - 1.7, -108.6, x1 + 1, -103.4), box(*store_plan.HOUSE)]))
    zs = sorted({CURB, top, *(z for _, z in store_plan.OUTSIDE)})
    blocks(w, ring, -.4, CURB)
    for z0, z1 in zip(zs, zs[1:]):
        blocks(w, ring.difference(unary_union([box(*q) for q, z in store_plan.OUTSIDE if z0 < z])), z0, z1)
    x, wide, sill, _ = store_plan.WINDOW
    w.solid((wide, 1.4, sill - CURB), (x, y0 + .65, (sill + CURB) / 2), 0, STONE)
    blocks(w, box(*store_plan.HOUSE).difference(box(-30, -112, -18, -100)), top - .5, top)
    w.solid((1.7, 5.2, top - 3.4), (x1 - .85, -106, (top + 3.4) / 2), 0, STONE)
    for k in 'NESW':
        f = side[k]
        q = f.p(f.len / 2, top + .45, -.2)
        w.solid((f.len, .3, .9) if abs(f.along.x) > .5 else (.3, f.len, .9), q, 0, STONE)


def window_box(w, d, f, s, rnd):
    """A shop window of the store: a shallow room behind glass, with those who wear the clothes."""
    hole = segment(s, DISPLAY[0], .62, .62 + DISPLAY[1], .35)
    colour = rnd.choice((WINE, TEAL, rgb('#b98a3a'), rgb('#4a5a7a')))
    deep, lit = .95, rnd.random() < .55
    old, w.room = w.room, .7
    reveal(w, f, hole, -deep, 0, 'plain', tuple(c * .9 for c in colour))
    f.sheet(w, hole, -deep, 'plain', colour)
    w.room = old
    look = 'broken' if rnd.random() < .4 else ''
    with f.at(w, s, .62, -.03):
        d.put('display' + ('_broken' if look else ''), 0, 0, 0, 0, solid=False)
        n = rnd.choice((1, 2, 2, 3))
        for i in range(n):
            x = (i - (n - 1) / 2) * 1.25 + rnd.uniform(-.2, .2)
            fallen = look and rnd.random() < .4
            d.put('mannequin_' + rnd.choice('abc'), x, .52, .02 if not fallen else .16, rnd.uniform(-28, 28) if not fallen else 78, rnd.choice(CLOTHES), tilt=(-86, 0) if fallen else None, solid=False)
        if rnd.random() < .7:
            w.decal('sale', .95, (rnd.choice((-1.55, 1.55)), -.012, 1.35), (0, -1, 0), lift=.01)
        w.b('lamp' if lit else 'plain', (3.0, .10, .05), (0, .45, 2.70), tint=GLOW if lit else SOOT, bevel=0, solid=False)
        if lit:
            d.lamp(0, .30, 2.45, '#ffcf90', 9, 6)


def broken_window(w, d, f, s):
    """The one window of the store that somebody could not walk past. Boards lead up to it, and on to the inside."""
    x, wide, sill, _ = store_plan.WINDOW
    hole = segment(s, DISPLAY[0], .62, .62 + DISPLAY[1], .35)
    way = box(s - wide / 2, sill, s + wide / 2, sill + store_plan.WINDOW[3])
    colour, deep = tuple(c * .9 for c in WINE), .94
    old, w.room = w.room, .7
    reveal(w, f, hole, -deep, 0, 'plain', colour)
    f.sheet(w, hole.difference(way), -deep, 'plain', WINE)
    w.room = old
    with f.at(w, s, .62, -.12):
        d.put('display_open', 0, 0, 0, 0, solid=False)
        d.put('mannequin_c', -1.72, .5, .02, 24, CLOTHES[4], solid=False)
        d.put('mannequin_a', 1.55, .46, .16, 78, CLOTHES[2], tilt=(-86, 0), solid=False)
    with f.at(w, s, 0, 0):
        for i in range(5):
            q = -.86 + i * .43
            w.beam('planks', (q, -2.0, .03), (q + .05, .06, sill + .02), .38, .05, tint=WOODY)
        w.floor((2.0, 2.2), (0, -.95), 0, sill, 90)
        w.floor((wide, 1.1), (0, .5), sill)
    with f.at(w, s, .74, -.62):
        w.b('stone', (.34, .34, .30), (1.5, 0, 0), rot=(14, 30, 8), tint=PLINTH, solid=False)


CLOTHES = ('#c8443c', '#3f7274', '#d9a441', '#4a6c86', '#8a5a86', '#ece3cd', '#4f6f56', '#e07b4a', '#2f3a4a')


def entrance(w, d, f, s):
    """The great door under its canopy, and the queue that has been standing there since that morning."""
    hole = segment(s, 5.2, CURB, 3.7 + CURB, .5)
    reveal(w, f, hole, -1.7, 0, 'plain', WINE, sill=False)
    a, b = f.p(s - 2.6, 0, -1.8), f.p(s + 2.6, 0, .1)
    inside = box(min(a.x, b.x), min(a.y, b.y), max(a.x, b.x), max(a.y, b.y))
    floors(w, inside, CURB + .005, 'concrete', (.9, .84, .74))
    c = f.p(s, 0, .55)
    sheet(w, box(c.x - 1.45, c.y - 1.2, c.x + 1.45, c.y + 1.2), (0, 0, CURB + .018), (1, 0, 0), (0, 1, 0), Z, 'plain', rgb('#a8332f'))
    with f.at(w, s, CURB, -1.66):
        d.put('grand_doors', 0, 0, 0, 0, solid=False)
        d.swaps['galerie'] = d.swap(len(d.rows) - 1, 'grand_doors_open')
    # The canopy: iron, glass and lamps.
    old, w.room = w.room, .5
    out, half, z = 2.7, 5.2, 3.98
    f.box(w, 'plain', (2 * half, .10, .30), s, z, out, GREEN)
    for q in (-half, half):
        f.box(w, 'plain', (.10, out, .30), s + q, z, out / 2, GREEN)
    for i in range(1, 6):
        f.box(w, 'plain', (.07, out, .12), s - half + 2 * half * i / 6, z - .04, out / 2, GREEN)
    for up in (1, -1):
        v = [f.p(s - half, z + .02 * up, 0), f.p(s + half, z + .02 * up, 0), f.p(s + half, z + .02 * up, out), f.p(s - half, z + .02 * up, out)]
        quad(w, *(v if (v[1] - v[0]).cross(v[2] - v[1]).z * up > 0 else v[::-1]), 'glass')
    bulbs(w, f.p(s - half, z, out + .05), f.p(s + half, z, out + .05), f.out, .40, .12, dead=.3)
    for q, seed in ((-half, 2), (half, 3)):
        bulbs(w, f.p(s + q * 1.01, z, .1), f.p(s + q * 1.01, z, out), f.along * (1 if q > 0 else -1), .40, .12, dead=.3, seed=seed)
        w.tube([f.p(s + q * .98, z + .1, out - .1), f.p(s + q * .98, 7.4, .1)], .022, 5, mat='plain', tint=IRON, cap=False)
    w.room = old
    q = f.p(s, z, out / 2)
    w.solid((out, 2 * half, .3), q, 0, METAL, 1)
    for x in (-2.6, 2.6):
        with f.at(w, s + x, 0, 1.2):
            d.lamp(0, 0, z - .3, '#ffcf90', 22, 9)
    # The queue. The cow was here first.
    rnd = random.Random(5)
    y = c.y - 3.4
    k = 0
    while y > -119.4:
        if k == 3:
            d.put('cow', -6.0, y - .9, CURB, 180, '#d9849a')
            w.b('plain', (.13, .36, .40), (-5.45, y + .55, CURB + .75), 10, tint=rgb('#c8443c'), bevel=0, solid=False)
            y -= 2.9
        else:
            d.put('mannequin_' + 'abc'[(k * 2 + 1) % 3], -6.0 + rnd.uniform(-.18, .18), y, CURB, 180 + rnd.uniform(-14, 14), CLOTHES[(k * 4) % 9])
            y -= rnd.uniform(.85, 1.15)
        k += 1
    posts = [(-5.06, c.y - 2.9 - i * 1.9) for i in range(6)]
    for x, y_ in posts:
        w.lathe([(.16, 0), (.16, .03), (.03, .06), (.026, .92), (.06, .96), (0, 1.02)], 8, m=xf((x, y_, CURB)), mat='plain', tint=GOLD)
        w.solid((.14, .14, 1.0), (x, y_, CURB + .5), 0, METAL)
    for (x, a_), (_, b_) in zip(posts, posts[1:]):
        w.rope((x, a_, CURB + .9), (x, b_, CURB + .9), .22, .025, 7, tint=WINE, sides=5)


def dome(w, x, y, z):
    """A dome of glass over the light well of the store."""
    R_ = 7.0
    w.lathe([(R_ + .5, 0), (R_ + .5, 1.2), (R_ + .75, 1.35), (R_ + .75, 1.6), (R_ - .1, 1.6)], 24, m=xf((x, y, z)), mat='plaster', tint=TRIM, cap=False)
    prof = [(R_, 0), (R_ * .955, 1.7), (R_ * .83, 3.2), (R_ * .62, 4.4), (R_ * .37, 5.2), (1.35, 5.6)]
    w.lathe(prof, 24, m=xf((x, y, z + 1.6)), mat='glass', cap=False)
    for i in range(12):
        t = math.tau * i / 12
        w.tube([(x + (q + .04) * math.cos(t), y + (q + .04) * math.sin(t), z + 1.6 + h) for q, h in prof], .085, 4, mat='plain', tint=GREEN, cap=False)
    for q, h in prof[1:5]:
        w.tube([(x + (q + .03) * math.cos(math.tau * i / 24), y + (q + .03) * math.sin(math.tau * i / 24), z + 1.6 + h) for i in range(24)], .055, 4, closed=True, mat='plain', tint=GREEN)
    w.lathe([(1.5, 0), (1.5, .2), (1.2, .3), (1.2, 1.6), (1.6, 1.7), (1.5, 2.0), (.9, 2.7), (.25, 3.1), (.12, 4.3), (0, 4.5)], 12, m=xf((x, y, z + 7.15)), mat='plate', tint=COPPER)
    w.ball(.26, 8, 6, m=xf((x, y, z + 11.7)), mat='plain', tint=GOLD)
    for i, (q, h) in enumerate(((6.6, 1.9), (5.0, 2.6), (2.8, 1.8))):
        w.solid((q * 1.5, q * 1.5, h), (x, y, z + (1.0, 3.2, 5.6)[i] + .4), 45 * (i % 2), METAL)


def turret(w, x, y, z):
    """A little round tower on the corner of the roof."""
    w.lathe([(2.35, 0), (2.35, 3.4), (2.75, 3.55), (2.75, 3.85), (2.4, 3.95)], 8, m=xf((x, y, z), (0, 0, 22.5)), mat='concrete', tint=SAND, cap=False)
    a = 2.35 * math.cos(math.pi / 8)
    for i in range(8):
        t = math.tau * i / 8
        n = Vector((math.cos(t), math.sin(t), 0))
        u = Vector((-n.y, n.x, 0))
        sheet(w, arch(0, 1.05, 2.2, .7), Vector((x, y, z)) + n * (a + .02), u, Z, n, 'glass')
        ring = arch(0, 1.35, 2.4, .6).difference(arch(0, 1.05, 2.2, .7))
        sheet(w, ring, Vector((x, y, z)) + n * (a + .05), u, Z, n, 'plain', GOLD)
    w.lathe([(2.6, 0), (2.62, .6), (2.35, 1.5), (1.7, 2.4), (.9, 3.0), (.42, 3.5), (.34, 4.3), (.5, 4.5), (0, 5.0)], 16, m=xf((x, y, z + 3.9)), mat='plate', tint=COPPER, cap=False)
    w.tube([(x, y, z + 8.8), (x, y, z + 11.4)], [.05, .02], 5, mat='plain', tint=GOLD)
    w.solid((4.4, 4.4, 4.6), (x, y, z + 2.3), 0, STONE)
    w.solid((2.6, 2.6, 3.0), (x, y, z + 6.0), 45, METAL)


# ------------------------------------------------------------------ the cinema
def cinema(w, d):
    """LUX: a front in steps with fins and neon, a canopy with lamps, and the same film since that day."""
    r = plan.CINEMA
    x0, y0, x1, y1 = r
    side = sides(r)
    f, L, body = side['E'], 30.0, 9.3
    half = [(0, 9.5), (3.4, 9.5), (3.4, 10.5), (5.9, 10.5), (5.9, 12.3), (8.2, 12.3), (8.2, 14.4), (10.2, 14.4), (10.2, 16.4)]
    sil = Polygon([(0, -.35), *half, *[(L - s, z) for s, z in half[::-1]], (L, -.35)])
    mouth = box(9.6, -.4, 20.4, 3.6)
    w.room = 1.0
    f.sheet(w, sil.difference(mouth), 0, 'plaster', IVORY)
    w.room = .5
    high = sil.intersection(box(-1, body, L + 1, 99))
    f.sheet(w, high, -.5, 'plaster', tuple(c * .9 for c in IVORY), back=True)
    edges(w, f, high, -.5, 0, 'plaster', IVORY, skip=lambda a, b: a[1] < body + .01 and b[1] < body + .01)
    for z in (5.9, 6.3, 6.7):
        for s in (4.1, L - 4.1):
            f.box(w, 'plain', (8.2, .16, .13), s, z, .0, WINE)
    for (s0, z0), (s1, z1) in zip(half, half[1:]):
        # A coping on every step.
        if z0 == z1:
            for s in ((s0 + s1) / 2, L - (s0 + s1) / 2):
                f.box(w, 'plain', (s1 - s0 + .14, .72, .16), s, z0 + .06, -.22, WINE)
    f.box(w, 'plain', (2 * (15 - 10.2) + .2, .74, .20), 15, 16.46, -.22, WINE)
    f.box(w, 'plain', (6.4, .60, .34), 15, 16.72, -.22, GOLD)
    f.box(w, 'plain', (3.2, .50, .34), 15, 17.04, -.22, GOLD)
    f.box(w, 'plain', (9.3, .06, 9.9), 15, 10.9, .0, TEAL)
    for i, s in enumerate((10.75, 12.0, 13.25, 16.75, 18.0, 19.25)):
        f.box(w, 'plaster', (.42, .96, 10.3), s, 10.75, .0, IVORY)
        f.box(w, 'plain', (.46, 1.0, .30), s, 15.95, .0, GOLD)
        f.box(w, 'lamp' if i != 4 else 'plain', (.06, .06, 9.4), s, 10.6, .50, NEON if i != 4 else SOOT)
    # The sign that sticks out over the square.
    f.box(w, 'plain', (.44, 2.56, 8.9), 15, 10.9, 1.86, SOOT)
    f.box(w, 'plain', (.60, 2.72, .22), 15, 15.4, 1.86, GOLD)
    f.box(w, 'plain', (.60, 2.72, .22), 15, 6.4, 1.86, GOLD)
    f.box(w, 'plain', (.9, 1.5, .30), 15, 15.65, 1.3, GOLD)
    for s in (-1, 1):
        w.decal('lux', 2.36, f.p(15 + s * .225, 10.9, 1.86), f.along * s, h=8.3)
        for q in (.64, 3.08):
            bulbs(w, f.p(15 + s * .235, 6.6, q), f.p(15 + s * .235, 15.2, q), f.along * s, .46, .12, NEON if q > 1 else BULB, .25, 7)
    bulbs(w, f.p(15, 6.6, 3.15), f.p(15, 15.2, 3.15), f.out, .46, .16, BULB, .2, 4)
    w.solid((2.6, .5, 9.2), f.p(15, 10.9, 1.86), 0, METAL)
    canopy(w, d, f)
    foyer(w, d, f, mouth)
    for s, name in ((5.0, 'film1'), (L - 5.0, 'film2')):
        f.box(w, 'plain', (2.6, .12, 3.6), s, 2.75, .0, GOLD)
        w.decal(name, 2.2, f.p(s, 2.75, .065), f.out)
        bulbs(w, f.p(s - 1.2, 4.62, .06), f.p(s + 1.2, 4.62, .06), f.out, .34, .10, seed=int(s))
    # Sides and back: brick, with the way out.
    for k in 'NSW':
        f = side[k]
        way = {'N': 22.5, 'S': 3.0}.get(k)          # the doors that stand open
        hole = box(way - .75, CURB, way + .75, CURB + 2.3) if way else Polygon()
        w.room = .55
        f.sheet(w, box(0, -.35, f.len, body).difference(hole), 0, 'brick', BRICK)
        if way:
            reveal(w, f, hole, -.35, 0, 'plain', WINE, sill=False)
            a, b = f.p(way - .75, 0, -.4), f.p(way + .75, 0, .1)
            floors(w, box(min(a.x, b.x), min(a.y, b.y), max(a.x, b.x), max(a.y, b.y)), CURB, 'concrete', (.9, .88, .84))
            for s in (way - .81, way + .81):
                f.box(w, 'plate', (.12, .08, 2.42), s, CURB + 1.21, .0, WINE)
        w.room = .4
        band(w, f, body - .5, [(0, 0), (.12, .08), (.12, .2), (.2, .3), (.2, .5), (0, .5)], 'plaster', TRIM, turn=(True, True))
        f.box(w, 'stone', (f.len + .1, .12, .9), f.len / 2, .10, .0, PLINTH)
        for i in range(7):
            s = min(max(i * 5.0, .3), f.len - .3)
            if k != 'S' or i not in (2, 3, 4):
                f.box(w, 'brick', (.6, .36, body - .6), s, (body - .6) / 2, .0, BRICK)
        for s in ((7.5, 22.5) if k != 'S' else (3.0, 27.0)):
            if s != way:
                f.box(w, 'plate', (1.5, .12, 2.3), s, CURB + 1.15, .0, WINE)
                f.box(w, 'plain', (.9, .05, .05), s, 1.15, .10, STEEL)
            f.box(w, 'concrete', (2.0, .7, .12), s, 2.62, .30, (.9, .88, .84))
            f.box(w, 'concrete', (1.9, .8, CURB), s, CURB / 2, .4, (.9, .88, .84))
    # What one sees from the lift.
    w.room = .9
    w.decal('mural', 11.4, side['S'].p(15, 4.75, .0), side['S'].out)
    for i, name in enumerate(('film2', 'film1', 'sale', 'poster1', 'film1')):
        w.decal(name, 1.05, side['N'].p(11.2 + i * 1.5, 1.95, 0), side['N'].out)
    # The roof: a vault over the hall, and the house of the stage.
    w.room = .35
    sheet(w, box(*r), (0, 0, body), (1, 0, 0), (0, 1, 0), Z, 'concrete', (.72, .72, .74))
    n, a, b, rise = 10, y0 + 2, y1 - 2, 3.2
    P = [(a + (b - a) * i / n, body + .3 + rise * math.sin(math.pi * i / n) ** .8) for i in range(n + 1)]
    for (ya, za), (yb, zb) in zip(P, P[1:]):
        quad(w, (-47, ya, za), (-30.5, ya, za), (-30.5, yb, zb), (-47, yb, zb), 'corrugated', SLATE, turn=True)
    end = Polygon([(a, body), *P, (b, body)])
    sheet(w, end, (-30.5, 0, 0), (0, 1, 0), Z, (1, 0, 0), 'brick', BRICK)
    for i in range(1, 4):
        q = (b - a) * i / 8
        w.solid((16.5, b - a - 2 * q, rise / 3), (-38.75, (a + b) / 2, body + .3 + rise * (i - .5) / 3), 0, METAL)
    st = sides((-56.6, -152.5, -47, -131.5))
    for k in 'NESW':
        st[k].sheet(w, box(0, body, st[k].len, 15.2), 0, 'brick', BRICK)
        band(w, st[k], 14.9, [(0, 0), (.12, .06), (.12, .3), (0, .36)], 'plaster', TRIM, turn=(True, True))
    sheet(w, box(-56.6, -152.5, -47, -131.5), (0, 0, 15.2), (1, 0, 0), (0, 1, 0), Z, 'concrete', (.72, .72, .74))
    w.solid((9.6, 21, 15.2 - body), (-51.8, -142, (15.2 + body) / 2), 0, STONE)
    # Solid is what lies round the rooms: the walls between them come with the inside (cinema.py).
    ring = box(*r).difference(unary_union([box(x1 - 2.9, y0 + 9.6, x1 + 1, y0 + 20.4), *(box(*q) for q in cinema_plan.HOLLOW)]))
    doors, low = unary_union([box(*q) for q, _ in cinema_plan.OUTSIDE]), CURB + min(h for _, h in cinema_plan.OUTSIDE)
    blocks(w, ring.difference(doors), -.4, low)
    blocks(w, ring, low, body + .2)
    for q, top in cinema_plan.DOORS:
        blocks(w, box(*q), top, body + .2)
    w.solid((2.9, 10.8, body - 3.4), (x1 - 1.45, y0 + 15, (body + 3.5) / 2), 0, STONE)
    w.solid((.5, 19, 5), (x1 - .25, y0 + 15, body + 2.4), 0, STONE)


def canopy(w, d, f):
    """The canopy with the name of the film, and lamps under it."""
    s0, s1, out, z0, z1 = 7.4, 22.6, 3.8, 3.95, 5.25
    m, wide = (s0 + s1) / 2, s1 - s0
    w.room = .8
    f.box(w, 'plain', (wide, out, z1 - z0), m, (z0 + z1) / 2, out / 2, WINE)
    for z in (z0 + .06, z1 - .06):
        f.box(w, 'plain', (wide + .12, .16, .12), m, z, out, GOLD)
        for s in (s0, s1):
            f.box(w, 'plain', (.16, out, .12), s, z, out / 2 + .05, GOLD)
    f.box(w, 'plain', (5.3, .10, 1.14), m, (z0 + z1) / 2, out + .04, SOOT)
    w.decal('marquee', 4.75, f.p(m, (z0 + z1) / 2, out + .09), f.out)
    for i in range(12):
        for s in (s0 + .35 + i * .38, s1 - .35 - i * .38):
            f.box(w, 'plain', (.09, .06, .86), s, (z0 + z1) / 2, out + .02, GOLD if i % 2 else IVORY)
    for s, n in ((s0, -1), (s1, 1)):
        w.decal('marquee', 3.4, f.p(s + n * .012, (z0 + z1) / 2, out / 2), f.along * n)
    for z in (z0 + .06, z1 - .06):
        bulbs(w, f.p(s0, z, out + .085), f.p(s1, z, out + .085), f.out, .40, .11, seed=int(z * 10))
    v = [f.p(s0, z0 - .005, 0), f.p(s1, z0 - .005, 0), f.p(s1, z0 - .005, out), f.p(s0, z0 - .005, out)]
    quad(w, *(v if (v[1] - v[0]).cross(v[2] - v[1]).z < 0 else v[::-1]), 'plain', IVORY)
    for i in range(3):
        bulbs(w, f.p(s0 + .6, z0, .7 + i * 1.2), f.p(s1 - .6, z0, .7 + i * 1.2), -Z, 1.25, .42, BULB, .25, 20 + i)
    for s in (-4.5, 0, 4.5):
        with f.at(w, m + s, 0, 2.0):
            d.lamp(0, 0, z0 - .35, '#ffcf90', 26, 11)
    w.solid((out, wide, z1 - z0), f.p(m, (z0 + z1) / 2, out / 2), 0, METAL)


def foyer(w, d, f, mouth):
    """The doors behind the front, and the box where a tin robot sells the tickets."""
    deep = 2.8
    low = box(mouth.bounds[0], CURB, mouth.bounds[2], mouth.bounds[3])
    w.room = .8
    reveal(w, f, low, -deep, 0, 'plain', TEAL, sill=False)
    inner = (12.65, 17.35)         # these two of the four doors stand open: their leaves belong to the lobby
    f.sheet(w, low.difference(unary_union([box(s - .85, CURB, s + .85, CURB + 2.5) for s in inner])), -deep, 'plain', IVORY)
    v = [f.p(9.6, 3.58, -deep), f.p(20.4, 3.58, -deep), f.p(20.4, 3.58, 0), f.p(9.6, 3.58, 0)]
    quad(w, *(v if (v[1] - v[0]).cross(v[2] - v[1]).z < 0 else v[::-1]), 'plain', IVORY)
    for i in range(12):
        for j in range(4):
            a, b = f.p(9.6 + .9 * i, CURB + .012, -deep + .7 * j), f.p(9.6 + .9 * (i + 1), CURB + .012, -deep + .7 * (j + 1))
            sheet(w, box(min(a.x, b.x), min(a.y, b.y), max(a.x, b.x), max(a.y, b.y)), (0, 0, CURB + .012), (1, 0, 0), (0, 1, 0), Z, 'plain', IVORY if (i + j) % 2 else WINE)
    f.box(w, 'concrete', (10.8, .24, CURB + .06), 15, CURB / 2 - .025, .08, (.86, .84, .8))
    a, b = f.p(9.6, 0, -deep - .1), f.p(20.4, 0, .2)
    m = (a + b) / 2
    w.floor((abs(a.x - b.x), abs(a.y - b.y)), (m.x, m.y), CURB, kind=STONE)
    for s in (10.75, 19.25):
        with f.at(w, s, CURB, -deep + .04):
            d.put('cinema_doors', 0, 0, 0, 0, solid=False)
    for s in inner:
        for q in (s - .90, s + .90):
            f.box(w, 'plain', (.10, .06, 2.6), q, CURB + 1.3, -deep + .0, GOLD)
    f.box(w, 'plain', (10.8, .08, .10), 15, 2.72, -deep + .04, GOLD)
    bulbs(w, f.p(10, 3.05, -deep), f.p(20, 3.05, -deep), f.out, .5, .13, seed=6)
    for s, n, name in ((9.6, 1, 'film2'), (20.4, -1, 'film1')):
        w.decal(name, 1.1, f.p(s, 1.95, -1.4), f.along * n)
    # The box office.
    with f.at(w, 15, CURB, -deep + .95):
        q = [(-1.0, .95), (-1.0, -.2), (-.6, -.75), (.6, -.75), (1.0, -.2), (1.0, .95)]
        for (ax, ay), (bx_, by) in zip(q, q[1:]):
            for z0, z1, mat, c in ((0, 1.02, 'plain', WINE), (2.25, 2.62, 'plain', GOLD)):
                quad(w, (ax, ay, z0), (bx_, by, z0), (bx_, by, z1), (ax, ay, z1), mat, c)
            if ay != by or ax < 0 and bx_ > 0:
                w.beam('plain', (ax, ay, 1.0), (ax, ay, 2.3), .07, tint=GOLD)
        w.beam('plain', (1.0, -.2, 1.0), (1.0, -.2, 2.3), .07, tint=GOLD)
        for z, n in ((1.02, 1), (2.62, 1), (2.25, -1)):
            sheet(w, Polygon(q), (0, 0, z), (1, 0, 0), (0, 1, 0), (0, 0, n), 'plain', GOLD if n > 0 else IVORY)
        w.b('plain', (1.5, .30, .05), (0, -.80, 1.05), tint=IVORY, bevel=0, solid=False)
        bulbs(w, (-.55, -.755, 2.44), (.55, -.755, 2.44), (0, -1, 0), .22, .10, dead=0)
        d.put('big_robot', 0, .25, 0, 0, '#c9713a', solid=False)
        w.solid((2.0, 1.7, 1.1), (0, .1, .55), 0, METAL)
        w.solid((2.0, 1.7, 1.5), (0, .1, 1.9), 0, METAL, 2)
    with f.at(w, 19.6, CURB, -.75):
        d.case(0, 0, 0, 84, name='SNACKS')


# ------------------------------------------------------------------ the church
def church(w, d):
    """White walls, a copper onion on the tower, four clocks that disagree with everybody, and one large bell."""
    white, shade = WALLS['white'], tuple(c * .93 for c in WALLS['white'])
    x0, y0, x1, y1 = tower = (27.6, -145.0, 33.6, -139.0)
    H, floor, lid = 21.6, 16.9, 20.9
    side = sides(tower)
    mid = 3.0
    w.room = .8
    for k in 'NESW':
        f = side[k]
        belfry = arch(mid, 2.1, 3.1, 17.6)
        wall = box(0, -.35, 6, H).difference(belfry)
        door = arch(mid, 2.4, 3.7, 0)
        if k == 'W':
            wall = wall.difference(door.union(box(1.8, -1, 4.2, .1)))
        f.sheet(w, wall, 0, 'plaster', white)
        reveal(w, f, belfry, -.55, 0, 'plaster', shade)
        f.sheet(w, box(.55, floor, 5.45, lid).difference(belfry), -.55, 'plaster', tuple(c * .5 for c in white), back=True)
        old, w.room = w.room, .4
        for z in (7.4, 13.0):
            band(w, f, z, [(0, 0), (.10, .05), (.10, .2), (0, .26)], 'plaster', TRIM, turn=(True, True))
        band(w, f, H - .6, [(0, 0), (.14, .08), (.14, .24), (.42, .5), (.42, .7), (0, .8)], 'plaster', TRIM, turn=(True, True))
        for i in range(int(16.4 / .52)):
            q = .74 if i % 2 else .46
            for s in (q / 2, 6 - q / 2):
                f.box(w, 'stone', (q, .10, .44), s, .5 + i * .52, .0, PLINTH)
        ring = arch(mid, 2.6, 3.45, 17.45).difference(belfry)
        f.sheet(w, ring, .08, 'plaster', TRIM)
        edges(w, f, ring, 0, .08, 'plaster', TRIM)
        f.sheet(w, box(-.0, -.35, 6, .5) if k != 'W' else box(0, -.35, 6, .5).difference(box(1.5, -1, 4.5, 2)), .08, 'stone', PLINTH)
        w.room = old
        # Each clock shows a time of its own.
        with f.at(w, mid, 15.35, .02):
            w.lathe([(1.36, 0), (1.36, .12), (1.22, .16), (1.22, .06), (0, .06)], 20, m=xf((0, 0, 0), (90, 0, 0)), mat='plain', tint=GOLD, cap=False)
            w.lathe([(1.20, .07), (0, .07)], 20, m=xf((0, 0, 0), (90, 0, 0)), mat='plain', tint=IVORY, cap=False)
            for i in range(12):
                t = math.tau * i / 12
                w.b('plain', (.07, .02, .24 if i % 3 else .34), (math.sin(t) * 1.0, -.09, math.cos(t) * 1.0), rot=(0, math.degrees(t), 0), tint=SOOT, bevel=0, solid=False)
            for angle, long, thick in {'W': ((128, .62, .11), (18, .98, .07)), 'N': ((205, .62, .11), (270, .98, .07)), 'S': ((31, .62, .11), (12, .98, .07)), 'E': ((310, .62, .11), (150, .98, .07))}[k]:
                t = math.radians(angle)
                w.b('plain', (thick, .02, long), (math.sin(t) * long * .42, -.11, math.cos(t) * long * .42), rot=(0, angle, 0), tint=SOOT, bevel=0, solid=False)
    inner = box(x0 + .55, y0 + .55, x1 - .55, y1 - .55)
    sheet(w, inner, (0, 0, floor), (1, 0, 0), (0, 1, 0), Z, 'planks', WOODY)
    sheet(w, inner, (0, 0, lid), (1, 0, 0), (0, 1, 0), -Z, 'planks', WOODY)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    w.beam('planks', (cx, y0 + .5, 20.3), (cx, y1 - .5, 20.3), .28, tint=WOODY)
    d.put('bell', cx, cy, 18.6, 0, scale=1.9, solid=False)
    d.loose['bell'] = len(d.rows) - 1
    # The door, its rim and three steps.
    f = side['W']
    door = arch(mid, 2.4, 3.7, 0)
    reveal(w, f, door, -.5, 0, 'stone', PLINTH, sill=False)
    f.sheet(w, door, -.5, 'planks', rgb('#7a4a34'), turn=True)
    f.box(w, 'plain', (.06, .05, 3.5), mid, 1.75, -.48, IRON)
    for z in (.7, 2.3):
        f.box(w, 'plain', (2.2, .04, .08), mid, z, -.47, IRON)
    ring = arch(mid, 3.1, 4.05).difference(arch(mid, 2.4, 3.7, -.01))
    f.sheet(w, ring, .10, 'stone', PLINTH)
    edges(w, f, ring, 0, .10, 'stone', PLINTH)
    f.box(w, 'concrete', (3.6, 1.1, CURB), mid, CURB / 2, .5, (.92, .9, .86))
    w.decal('cow', .78, f.p(mid + .62, 1.65, -.44), f.out)
    # The helmet of the tower.
    w.room = .5
    w.lathe([(3.75, 0), (3.6, .35), (2.75, 1.1), (2.35, 1.8), (2.75, 2.7), (3.05, 3.6), (2.85, 4.7), (2.05, 5.8), (1.05, 6.8), (.45, 7.8), (.22, 9.2), (.14, 10.4), (0, 10.5)], 16, m=xf((cx, cy, H + .1), (0, 0, 11.25)), mat='plate', tint=COPPER, cap=False)
    w.ball(.34, 10, 7, m=xf((cx, cy, H + 10.7)), mat='plain', tint=GOLD)
    w.b('plain', (.10, .10, 1.7), (cx, cy, H + 11.7), tint=GOLD, bevel=0, solid=False)
    w.b('plain', (.10, .95, .10), (cx, cy, H + 12.0), tint=GOLD, bevel=0, solid=False)
    # The nave.
    nave = (33.6, -149.0, 43.4, -135.0)
    eaves, pitch = 8.4, .95
    side = sides(nave)
    for k in 'NESW':
        f = side[k]
        L = f.len
        w.room = .8
        whole = box(0, -.35, L, eaves)
        if k in 'EW':
            whole = whole.union(Polygon([(0, eaves - .01), (L, eaves - .01), (L / 2, eaves + L / 2 * pitch)]))
        if k == 'W':
            whole = whole.difference(box(4.0, -1, 10.0, H))
        spots = {'N': (2.0, 4.9, 7.8), 'S': (2.0, 4.9, 7.8), 'E': (3.4, 10.6), 'W': ()}[k]
        holes = [arch(s, 1.5, 3.6, 2.7) for s in spots]
        rose = None
        if k == 'E':
            rose = Point(L / 2, 9.7).buffer(1.35, 5)
            holes.append(rose)
        front(w, f, whole, holes, 'plaster', white, .32, shade)
        for i, s in enumerate(spots):
            with f.at(w, s, 2.7, -.22):
                d.put('arch_window' + ('_broken' if (i + ord(k)) % 3 == 0 else ''), 0, 0, 0, 0, solid=False)
        w.room = .4
        for h in holes:
            grown = h.buffer(.18, join_style='mitre') if h is not rose else h.buffer(.22, 5)
            f.sheet(w, grown.difference(h), .05, 'plaster', TRIM)
            edges(w, f, grown.difference(h), 0, .05, 'plaster', TRIM)
        if rose is not None:
            f.sheet(w, rose, -.30, 'glass')
            for i in range(4):
                t = math.pi * i / 4
                a = Vector((math.cos(t), math.sin(t)))
                w.beam('plain', f.p(L / 2 - a.x * 1.3, 9.7 - a.y * 1.3, -.24), f.p(L / 2 + a.x * 1.3, 9.7 + a.y * 1.3, -.24), .09, tint=TRIM)
        if k in 'NS':
            band(w, f, eaves - .55, [(0, 0), (.10, .05), (.10, .2), (.26, .36), (.26, .5), (0, .55)], 'plaster', TRIM, turn=(True, True))
            for s in (.35, 3.45, 6.35, 9.4):
                f.box(w, 'plaster', (.7, 1.5, 5.4), s, 2.7, .0, white)
                v = [f.p(s - .35, 5.4, .75), f.p(s + .35, 5.4, .75), f.p(s + .35, 6.7, 0), f.p(s - .35, 6.7, 0)]
                quad(w, *v, 'tiles', None)
                for q, n in ((-.35, -1), (.35, 1)):
                    t = [f.p(s + q, 5.4, .75), f.p(s + q, 6.7, 0), f.p(s + q, 5.4, 0)]
                    nrm = (t[1] - t[0]).cross(t[2] - t[1])
                    t = t if nrm.dot(f.along) * n > 0 else t[::-1]
                    w.flat(t, [(0, 1, 2)], [(0, 0), (.4, 0), (.4, .4)], 'plaster', white)
                q = f.p(s, 2.9, .4)
                w.solid((.7, .8, 5.8), q, 0, STONE)
        f.sheet(w, whole.intersection(box(-1, -.35, L + 1, .6)), .06, 'stone', PLINTH)
    w.room = .5
    roof(w, nave, eaves, 'x', pitch, (.6, .35), walled='W', rafters=True)
    blocks(w, box(*nave), -.4, eaves)
    blocks(w, box(*tower).difference(box(x0 - 1, cy - 1.2, x0 + .5, cy + 1.2)), -.4, floor)
    w.solid((.5, 2.4, floor - 3.4), (x0 + .25, cy, (floor + 3.5) / 2), 0, STONE)
    for sx in (-1, 1):
        for sy in (-1, 1):
            w.solid((1.95, 1.95, lid - floor), (cx + sx * 2.02, cy + sy * 2.02, (lid + floor) / 2), 0, STONE)
    w.solid((6.2, 6.2, 1.4), (cx, cy, lid + .7), 0, STONE)
    w.solid((4.2, 4.2, 5.0), (cx, cy, H + 3.0), 0, METAL)
    # A few who came to stay, behind a low wall.
    w.room = .5
    for xa, ya, xb, yb in ((27.2, -150.6, 33.0, -150.6), (27.2, -150.6, 27.2, -146.4), (27.2, -137.6, 27.2, -133.4), (27.2, -133.4, 43.4, -133.4)):
        L = math.hypot(xb - xa, yb - ya)
        yaw = 0 if ya == yb else 90
        m = ((xa + xb) / 2, (ya + yb) / 2)
        w.b('stone', (L + .3, .34, .9), (*m, .35), yaw, tint=PLINTH, bevel=0, solid=False)
        w.b('concrete', (L + .4, .46, .10), (*m, .84), yaw, tint=(.86, .84, .8), bevel=0, solid=False)
        w.solid((L + .3, .34, 1.2), (*m, .3), yaw, STONE)
    rnd = random.Random(9)
    for i, (x, y) in enumerate(((28.7, -148.9), (30.5, -148.7), (32.2, -149.0), (28.8, -135.4), (30.6, -135.1), (32.3, -135.6), (35.2, -134.3), (38.0, -134.4))):
        with w.at(x, y, 0, rnd.uniform(-7, 7)):
            tall = rnd.uniform(.85, 1.25)
            tint = (rnd.uniform(.78, .95),) * 3
            w.prism([(-.34, -.1), (.34, -.1), (.34, tall - .3), (.22, tall - .08), (0, tall), (-.22, tall - .08), (-.34, tall - .3)], .15, bevel=0, axis='Y', mat='concrete', tint=tint, m=xf((0, 0, 0), (rnd.uniform(-9, 9), rnd.uniform(-6, 6), 0)))
            w.b('stone', (.9, 1.7, .16), (0, -1.0, .02), tint=(.62, .60, .55), bevel=0, solid=False)
            w.solid((.7, .2, tall), (0, 0, tall / 2), 0, STONE)


# ------------------------------------------------------------------ the cheese works
def works(w, d):
    """Brick halls under a saw-tooth roof, a tall chimney, two silos in cow's patches, and the largest cheese for miles."""
    x0, y0, x1, y1 = r = plan.CHEESE
    cx, cy = 35.0, -173.0                    # the corner left out for the silos
    shape = box(*r).difference(box(cx, cy, x1 + 1, y1 + 1))
    low, high, teeth, step = 9.0, 12.1, 4, 8.0
    walls = {'W': Face((x0, y1), (x0, y0)), 'N': Face((cx, y1), (x0, y1)), 'E1': Face((cx, cy), (cx, y1)), 'N2': Face((x1, cy), (cx, cy)), 'E': Face((x1, y0), (x1, cy)), 'S': Face((x0, y0), (x1, y0))}

    def saw(f, k):
        """The outline of a wall under the roof."""
        if k in ('N', 'N2'):
            return box(0, -.35, f.len, high)
        if k == 'S':
            return box(0, -.35, f.len, low + .05)
        pts = [(0, -.35)]
        up = f.b.y > f.a.y
        ys = sorted({f.a.y, f.b.y, *(y1 - step * i for i in range(teeth + 1) if min(f.a.y, f.b.y) - .01 <= y1 - step * i <= max(f.a.y, f.b.y) + .01)}, reverse=not up)
        line = []
        for a, b in zip(ys, ys[1:]):
            n, s_ = max(a, b), min(a, b)
            za, zb = (low, high) if up else (high, low)
            line += [(abs(a - f.a.y), za), (abs(b - f.a.y), zb)]
        return Polygon([(0, -.35), *line, (f.len, -.35)]).buffer(0)
    rnd = random.Random(21)
    for k, f in walls.items():
        L = f.len
        w.room = 1.0 if k == 'W' else .6
        whole = saw(f, k)
        holes, wins, gates = [], [], []
        n = max(1, round(L / 4))
        for i in range(n):
            s = L * (i + .5) / n
            if k == 'W' and i in (3, 4):
                continue
            if k == 'S' and i in (1, 4, 6):
                gates.append(s)
            elif k == 'N' and i == 2:
                gates.append(s)
            else:
                wins.append(s)
        if k == 'W':
            gates.append(16.0)
        for s in wins:
            holes.append(segment(s, 2.6, 1.5, 5.7, .45))
        big = {s: segment(s, 4.6 if k == 'W' else 2.8, -.4, 4.5 if k == 'W' else 3.2, .5) for s in gates}
        front(w, f, whole, holes, 'brick', BRICK, .22)
        for s, g in big.items():
            f.sheet(w, g.intersection(box(-1, 0, 99, 9)), .03, 'corrugated', rgb('#6f7f78') if k != 'W' else TEAL, turn=False)
            ring = g.buffer(.28, join_style='mitre').difference(g).intersection(box(-1, 0, 99, 9))
            f.sheet(w, ring, .10, 'concrete', (.9, .87, .8))
            edges(w, f, ring, 0, .10, 'concrete', (.9, .87, .8))
            if k != 'W':
                f.box(w, 'corrugated', (3.8, 1.5, .07), s, 3.75, .75, rgb('#7a8a84'))
                for q in (-1.7, 1.7):
                    w.beam('plate', f.p(s + q, 3.72, 1.4), f.p(s + q, 4.5, .02), .05, tint=IRON)
                w.solid((3.8, 1.5, .1) if abs(f.along.x) > .5 else (1.5, 3.8, .1), f.p(s, 3.75, .75), 0, METAL, 1)
        for i, s in enumerate(wins):
            with f.at(w, s, 1.5, -.08):
                d.put('works_window' + ('_broken' if rnd.random() < .5 else ''), 0, 0, 0, 0, solid=False)
        w.room = .4
        for i in range(n + 1):
            s = min(max(L * i / n, .34), L - .34)
            if k == 'W' and i == 4:
                continue
            f.box(w, 'brick', (.68, .44, low - .7), s, (low - .7) / 2, .0, tuple(c * .92 for c in BRICK))
            f.box(w, 'concrete', (.84, .60, .16), s, low - .66, .0, (.9, .87, .8))
        f.box(w, 'concrete', (L + .1, .20, .18), L / 2, 6.35, .0, (.9, .87, .8))
        f.sheet(w, whole.intersection(box(-1, -.35, L + 1, .75)).difference(unary_union(list(big.values())) if big else Polygon()), .05, 'stone', PLINTH)
        # A coping along the teeth.
        line = [q for q in polys(whole)[0].exterior.coords if q[1] > low - .1]
        ends = sorted(line, key=lambda q: (round(q[0], 2), q[1]))
        pts = [q for q in polys(whole)[0].exterior.coords[:-1]]
        for a, b in zip(pts, pts[1:] + pts[:1]):
            if a[1] > low - .1 and b[1] > low - .1 and math.dist(a, b) > .1:
                w.beam('concrete', f.p(*a, -.12), f.p(*b, -.12), .42, .16, tint=(.9, .87, .8))
    # The roof: four teeth, their glass to the north.
    w.room = .5
    for i in range(teeth):
        yn, ys = y1 - step * i, y1 - step * (i + 1)
        xe = cx if i == 0 else x1
        v = [(x0, ys, low + .1), (xe, ys, low + .1), (xe, yn, high), (x0, yn, high)]
        quad(w, *v, 'corrugated', rgb('#9aa39f') if i % 2 else rgb('#a87c62'), turn=True)
        if i:
            g = Face((cx if i == 1 else xe, yn), (x0, yn))
            g.sheet(w, box(0, low, g.len, high), .0, 'glass')
            for j in range(int(g.len / 2) + 1):
                g.box(w, 'plate', (.12, .14, high - low), j * g.len / int(g.len / 2), (low + high) / 2, .03, IRON)
        for j in range(3):
            # Steps for whoever lands on it.
            a = (j + .5) / 3
            w.solid((xe - x0, step / 3, .4), ((x0 + xe) / 2, ys + step * a, low + (high - low) * a - .1), 0, METAL)
    blocks(w, shape, -.4, low)
    # The name, and the cheese that made it.
    f = walls['W']
    w.room = 1.0
    f.box(w, 'planks', (11.4, .10, 2.42), 16, 7.62, .27, WOODY)
    w.decal('works', 11.1, f.p(16, 7.62, .33), f.out)
    big_cheese(w, x0 + .9, y1 - 16.0, low + 5.3)
    with f.at(w, 16, 0, 1.2):
        d.lamp(0, 0, 5.4, '#ffcf90', 24, 10)
    for s in (12.6, 19.4):
        with f.at(w, s, 0, .02):
            d.put('lantern', 0, 0, 3.4, 0, solid=False)
    # The chimney.
    w.room = .4
    x, y = 38.6, -193.4
    w.b('brick', (3.4, 3.4, 4.4), (x, y, low + 1.6), tint=BRICK, bevel=0, solid=False)
    w.lathe([(1.55, 0), (1.05, 14.5), (1.30, 14.8), (1.30, 15.6), (1.05, 15.8), (.80, 15.8)], 12, m=xf((x, y, low + 3.8)), mat='brick', tint=BRICK, cap=False)
    w.lathe([(.80, 15.8), (.75, 14.6), (0, 14.6)], 12, m=xf((x, y, low + 3.8)), mat='plain', tint=NIGHT, cap=False)
    for z in (4.0, 8.0, 12.0):
        q = 1.55 - .5 * z / 14.5
        w.lathe([(q + .02, 0), (q + .06, .04), (q + .06, .22), (q, .26)], 12, m=xf((x, y, low + 3.8 + z)), mat='plate', tint=SOOT, cap=False)
    w.solid((3.2, 3.2, 4.6), (x, y, low + 1.6), 0, STONE)
    w.solid((2.2, 2.2, 15.6), (x, y, low + 11.4), 0, STONE)
    # Milk.
    w.room = .8
    for i, (x, y) in enumerate(((37.2, -169.3), (40.6, -169.3))):
        silo(w, x, y, 1.45, 9.6, 5 + i * 3)
    w.pipe([(37.2, -170.6, 1.0), (37.2, -172.4, 1.0), (37.2, -172.4, 2.4), (37.2, -173.1, 2.4)], .09, STEEL)
    w.pipe([(40.6, -170.6, 1.0), (40.6, -171.8, 1.0), (37.2, -171.8, 1.0)], .09, STEEL)
    # What was to be delivered.
    for x, y, yaw in ((8.6, -167.6, 4), (8.7, -169.3, -6), (8.5, -186.8, 88), (12.6, -198.2, 2), (29.4, -198.3, -4), (31.2, -198.2, 5)):
        d.put('cheese_pallet', x, y, CURB if y > -198 else 0, yaw)


def big_cheese(w, x, y, z):
    """A cheese three metres in radius that stands on its edge over the gate and looks west. Somebody has begun it."""
    r, t = 2.9, 1.5
    m = xf((x, y, z)) @ xf((0, 0, 0), (0, -90, 0)) @ xf((0, 0, 0), (0, 0, 62))
    bite, n = 52, 28
    a0, a1 = math.radians(bite / 2), math.tau - math.radians(bite / 2)
    P = [(r * math.cos(a0 + (a1 - a0) * i / n), r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
    shape = Polygon([(0, 0), *P])
    rnd = random.Random(16)
    holes = []
    for _ in range(300):
        c = Point(rnd.uniform(-r, r), rnd.uniform(-r, r))
        q = rnd.uniform(.16, .46)
        h = c.buffer(q, 4)
        if shape.buffer(-.30).contains(h) and all(h.distance(o) > .16 for o in holes):
            holes.append(h)
        if len(holes) > 13:
            break
    front_ = shape.difference(unary_union(holes))
    q3 = m.to_3x3()
    dark = tuple(c * .55 for c in YOLK)
    sheet_m(w, front_, m, t, 1, YOLK)
    sheet_m(w, shape, m, 0, -1, YOLK)
    for h in holes:
        # Real holes, a hand deep.
        c = list(h.exterior.coords)
        mid = m @ Vector((h.centroid.x, h.centroid.y, t - .12))
        strip(w, [m @ Vector((*p, t - .26)) for p in c], q3 @ Vector((0, 0, .26)), 'plain', tuple(c_ * .78 for c_ in YOLK), inside=mid)
        sheet_m(w, h, m, t - .26, 1, dark)
    for a, b in zip(P, P[1:]):
        quad(w, m @ Vector((*a, 0)), m @ Vector((*b, 0)), m @ Vector((*b, t)), m @ Vector((*a, t)), 'plain', CRUST)
    for p, flip in ((P[0], False), (P[-1], True)):
        v = [m @ Vector((0, 0, 0)), m @ Vector((*p, 0)), m @ Vector((*p, t)), m @ Vector((0, 0, t))]
        quad(w, *(v if not flip else v[::-1]), 'plain', YOLK)
    # Its feet.
    for s in (-1, 1):
        for o in (.35, -t + .15):
            w.beam('plate', (x + o - .4, y + s * 1.9, z - r - 2.4), (x + o - .4, y + s * 1.25, z - r + .35), .20, tint=IRON)
        w.beam('plate', (x - .05, y + s * 1.3, z - r + .3), (x - t - .15, y + s * 1.3, z - r + .3), .22, tint=IRON)
    w.beam('plate', (x - .05, y - 1.4, z - r + .02), (x - .05, y + 1.4, z - r + .02), .18, tint=IRON)
    w.beam('plate', (x - t, y - 1.4, z - r + .02), (x - t, y + 1.4, z - r + .02), .18, tint=IRON)
    w.solid((t, 4.4, 4.4), (x - t / 2, y, z), 0, WOOD)
    w.solid((t, 5.6, 2.4), (x - t / 2, y, z), 0, WOOD)


def silo(w, x, y, r, h, seed):
    """Milk by the ton, in the colours of whoever gave it."""
    rnd = random.Random(seed)
    n, z0 = 20, 1.6
    w.lathe([(r, z0), (r, h)], n, m=xf((x, y, 0)), mat='plain', tint=IVORY, cap=False)
    for k in range(9):
        a, b = rnd.uniform(.55, 1.0), rnd.uniform(.6, 1.15)
        shape = blot(rnd, k * 2.4 % math.tau * r, z0 + 1.2 + (h - z0 - 2.4) * ((k * .618) % 1), a, b)
        wrap(w, shape, r + .012, n, lambda t, q: (x + (r + .012) * math.cos(t), y + (r + .012) * math.sin(t), q), 'plain', SOOT)
    w.lathe([(r, 0), (r * .97, .3), (r * .6, .8), (.35, 1.05), (.35, 1.3), (0, 1.35)], n, m=xf((x, y, h)), mat='plain', tint=IVORY, cap=False)
    w.lathe([(.25, .7), (r * .7, 1.15), (r, z0)], n, m=xf((x, y, 0)), mat='plain', tint=IVORY, cap=False)
    for i in range(4):
        t = math.tau * (i + .5) / 4
        q = Vector((x + (r - .15) * math.cos(t), y + (r - .15) * math.sin(t), 0))
        w.b('plate', (.18, .18, z0 + .3), (q.x, q.y, (z0 + .3) / 2), tint=STEEL, bevel=0, solid=False)
        w.solid((.2, .2, z0), (q.x, q.y, z0 / 2), 0, METAL)
    # A ladder.
    for s in (-.2, .2):
        w.beam('plate', (x + s, y + r + .16, .4), (x + s, y + r + .16, h + .2), .05, tint=STEEL)
    for k in range(int(h / .4)):
        w.b('plate', (.4, .03, .03), (x, y + r + .16, .6 + k * .4), tint=STEEL, bevel=0, solid=False)
    w.round(r, h - z0 + 1.0, (x, y, z0), METAL)


# ------------------------------------------------------------------ the railway station
def station(w, d):
    """Forty metres of waiting. The hall in the middle, a wing to each side, a clock that is late as well."""
    x0, y0, x1, y1 = plan.STATION
    ma, mb = -44.0, -30.0                    # the hall between the wings
    wall, low, high = WALLS['ochre'], 5.4, 9.2
    parts = [((x0, y0, ma, y1), low, 'W'), ((ma, y0, mb, y1), high, ''), ((mb, y0, x1, y1), low, 'E')]
    rnd = random.Random(33)
    for r, eaves, ends in parts:
        side = sides(r)
        hall = not ends
        for k in ('NS' if hall else 'NS' + ends):
            f = side[k]
            L = f.len
            w.room = 1.0 if hall else .8
            whole = box(0, -.35, L, eaves)
            if k == ends:
                whole = whole.union(Polygon([(0, eaves - .01), (L, eaves - .01), (L / 2, eaves + L / 2 * .62)]))
            doors, wins = [], []
            if hall:
                doors = [L / 2]
                wins = [2.2, L - 2.2]
            elif k in 'NS':
                n = round(L / 3.2)
                spots = [L * (i + .5) / n for i in range(n)]
                doors = [spots[1]] if k == 'S' else []
                wins = [s for s in spots if s not in doors]
            else:
                wins = [3.2, L - 3.2]
            holes = [arch(s, 1.5, 3.6, .95) for s in wins]
            gates = [arch(s, 2.6 if not hall else 5.0, 3.4 if not hall else 5.6, 0) for s in doors]
            big = arch(L / 2, 6.0, 6.7, 0) if hall else None
            front(w, f, whole.difference(unary_union([g.union(box(g.bounds[0], -1, g.bounds[2], .1)) for g in gates]) if gates else Polygon()), holes, 'plaster', wall, .30, tuple(c * .92 for c in wall))
            for i, s in enumerate(wins):
                with f.at(w, s, .95, -.20):
                    d.put('arch_window' + ('_broken' if rnd.random() < .45 else ''), 0, 0, 0, 0, solid=False)
                w.room = .4
                h = holes[i]
                ring = h.buffer(.16, join_style='mitre').difference(h)
                f.sheet(w, ring, .05, 'plaster', TRIM)
                edges(w, f, ring, 0, .05, 'plaster', TRIM)
            for g in gates:
                w.room = .6
                reveal(w, f, g, -.45, 0, 'plaster', TRIM, sill=False)
                gate_doors(w, f, g, -.45, hall)
                ring = g.buffer(.24, join_style='mitre').difference(g).intersection(box(-1, 0, 99, 99))
                f.sheet(w, ring, .08, 'stone', PLINTH)
                edges(w, f, ring, 0, .08, 'stone', PLINTH)
            w.room = .4
            band(w, f, eaves - .6, [(0, 0), (.10, .05), (.10, .2), (.28, .4), (.28, .56), (0, .6)], 'plaster', TRIM, turn=(True, True))
            plinth = whole.intersection(box(-1, -.35, 99, .75)).difference(unary_union([g.buffer(.24, join_style='mitre') for g in gates]) if gates else Polygon())
            f.sheet(w, plinth, .06, 'stone', PLINTH)
            edges(w, f, plinth, 0, .06, 'stone', PLINTH, skip=lambda a, b: a[1] < -.3 and b[1] < -.3)
            for i in range(int((eaves - 1.6) / .5)):
                q = .62 if i % 2 else .40
                for s in (q / 2, L - q / 2):
                    f.box(w, 'plaster', (q, .10, .42), s, .98 + i * .5, .0, TRIM)
        if hall:
            for k in 'EW':
                # What stands over the wings.
                w.room = .5
                side[k].sheet(w, box(0, low - .5, side[k].len, eaves), 0, 'plaster', wall)
                band(w, side[k], eaves - .6, [(0, 0), (.10, .05), (.10, .2), (.28, .4), (.28, .56), (0, .6)], 'plaster', TRIM, turn=(True, True))
        w.room = .4
        roof(w, r, eaves, 'hip' if hall else 'x', .62 if hall else .62, (.6, .3), walled='' if hall else ('E' if ends == 'W' else 'W'))
        blocks(w, box(*r), -.4, eaves)
    # The name over the doors, and when nothing leaves.
    for k in 'NS':
        f = sides(parts[1][0])[k]
        w.room = .8
        f.box(w, 'planks', (5.6, .10, 1.34), 7.0, 7.45, .05, WOODY)
        w.decal('stillwater', 5.4, f.p(7.0, 7.45, .11), f.out)
    clock_tower(w, d, -46.6, -188.0)
    platform(w, d)


def gate_doors(w, f, g, depth, hall):
    """Wooden doors with glass over them, in an arch."""
    a, _, b, top = g.bounds
    spring = top - (b - a) / 2
    f.sheet(w, g.intersection(box(a, 0, b, 2.75)), depth, 'planks', rgb('#5f7a66'), turn=True)
    f.sheet(w, g.intersection(box(a, 2.75, b, 99)), depth, 'glass')
    m = (a + b) / 2
    f.box(w, 'plain', (b - a, .10, .14), m, 2.78, depth + .05, TRIM)
    n = 4 if hall else 2
    for i in range(1, n):
        s = a + (b - a) * i / n
        f.box(w, 'plain', (.07, .08, 2.72), s, 1.36, depth + .04, IRON)
    for i in range(1, 6):
        t = math.pi * i / 6
        c = Vector((m, spring if spring > 2.8 else 2.8))
        q = (b - a) / 2 * .97
        w.beam('plain', f.p(c.x, c.y, depth + .05), f.p(c.x + q * math.cos(t), c.y + q * math.sin(t) * ((top - c.y) / ((b - a) / 2)), depth + .05), .07, tint=TRIM)
    for i in range(n):
        s = a + (b - a) * (i + .5) / n
        f.box(w, 'glass', ((b - a) / n * .62, .02, 1.0), s, 1.85, depth + .03)
        f.box(w, 'plain', (.05, .09, .34), s + (.36 if i % 2 == 0 else -.36) * (b - a) / n, 1.15, depth + .06, GOLD)


def clock_tower(w, d, x, y):
    """The station's clock. It stands where one sees it from everywhere, so everybody was late together."""
    a, H = 1.9, 17.4
    r = (x - a, y - a, x + a, y + a)
    side = sides(r)
    wall = WALLS['ochre']
    for k in 'NESW':
        f = side[k]
        w.room = .7
        hole = [arch(1.9, .9, 2.0, z) for z in (7.4, 10.4)]
        front(w, f, box(0, 4.0, 2 * a, H), hole, 'plaster', wall, .25)
        for h in hole:
            f.sheet(w, h, -.25, 'glass')
        w.room = .4
        band(w, f, 13.0, [(0, 0), (.10, .05), (.10, .2), (0, .26)], 'plaster', TRIM, turn=(True, True))
        band(w, f, H - .7, [(0, 0), (.12, .06), (.12, .24), (.40, .5), (.40, .68), (0, .75)], 'plaster', TRIM, turn=(True, True))
        w.lathe([(1.28, 0), (1.28, .10), (1.14, .13), (1.14, .04)], 18, m=xf(f.p(a, 14.95, .0), (90, 0, f.yaw)), mat='plain', tint=IRON, cap=False)
        w.decal('clock', 2.3, f.p(a, 14.95, .03), f.out)
        for i in range(24):
            q = .5 if i % 2 else .32
            for s in (q / 2, 2 * a - q / 2):
                if 5.2 + i * .5 < 12.8:
                    f.box(w, 'plaster', (q, .10, .42), s, 5.4 + i * .5, .0, TRIM)
    w.lathe([(2.75, 0), (2.6, .3), (1.5, 1.7), (1.1, 2.6), (1.25, 2.8), (.9, 3.6), (.2, 5.4), (.1, 6.6), (0, 6.7)], 4, m=xf((x, y, H), (0, 0, 45)), mat='plate', tint=COPPER, cap=False)
    w.ball(.2, 8, 6, m=xf((x, y, H + 6.8)), mat='plain', tint=GOLD)
    w.solid((2 * a, 2 * a, H - 4), (x, y, (H + 4) / 2), 0, STONE)
    w.solid((2.2, 2.2, 3.4), (x, y, H + 1.7), 0, METAL)


PLATFORM = .38


def platform(w, d):
    """Where they waited: a kerb, a roof on iron posts, benches, a board that has given up."""
    x0, x1, y0, y1 = -58.0, -8.4, -200.0, -197.0
    w.room = .7
    shape = box(x0, y0, x1, y1)
    floors(w, shape, PLATFORM, 'concrete', (.88, .86, .82))
    curbs(w, shape, PLATFORM, .6, 'concrete', (.82, .80, .76))
    sheet(w, box(x0, y0 + .32, x1, y0 + .46), (0, 0, PLATFORM + .012), (1, 0, 0), (0, 1, 0), Z, 'plain', rgb('#d9b23a'))
    # A ramp at the end, for suitcases.
    for a, b, z0 in ((x1, x1 + 2.6, 0),):
        quad(w, (a, y0, PLATFORM), (b, y0, z0), (b, y1, z0), (a, y1, PLATFORM), 'concrete', (.86, .84, .8))
        w.floor((b - a, y1 - y0), ((a + b) / 2, (y0 + y1) / 2), PLATFORM, .02, kind=STONE)
        for y, n in ((y0, -1), (y1, 1)):
            sheet(w, Polygon([(a, 0), (b, 0), (a, PLATFORM)]), (0, y, 0), (1, 0, 0), Z, (0, n, 0), 'concrete', (.8, .78, .74))
    top, low = 4.35, 3.75
    a, b = -55.5, -11.0
    w.room = .5
    for up in (1, -1):
        v = [(a, y0 + .2, low), (b, y0 + .2, low), (b, y1, top), (a, y1, top)]
        quad(w, *(v if up > 0 else v[::-1]), 'corrugated', rgb('#8fa098') if up > 0 else rgb('#d8d2c0'), turn=True)
    f = Face((a, y0 + .2), (b, y0 + .2))
    f.box(w, 'planks', (f.len, .05, .34), f.len / 2, low - .06, .02, GREEN)
    n = int(f.len / .5)
    teeth = unary_union([Polygon([(f.len * i / n, low - .22), (f.len * (i + 1) / n, low - .22), (f.len * (i + .5) / n, low - .42)]) for i in range(n)])
    f.sheet(w, teeth, .045, 'plain', GREEN)
    f.sheet(w, teeth, -.0, 'plain', GREEN, back=True)
    k = 9
    for i in range(k + 1):
        x = a + .6 + (b - a - 1.2) * i / k
        w.lathe([(.16, 0), (.16, .25), (.10, .35), (.075, .6), (.065, 2.9), (.13, 3.0), (.13, 3.12)], 8, m=xf((x, y0 + 1.05, PLATFORM)), mat='plate', tint=GREEN, cap=False)
        for s in (-1, 1):
            w.tube([(x, y0 + 1.05, 2.75), (x + s * .35, y0 + 1.05, 3.2), (x + s * .85, y0 + 1.05, 3.62)], .035, 5, mat='plate', tint=GREEN, cap=False)
        w.beam('plate', (x, y0 + .25, low - .02), (x, y1, top - .10), .09, .12, tint=GREEN)
        w.solid((.24, .24, 3.2), (x, y0 + 1.05, 1.9), 0, METAL)
    w.beam('plate', (a, y0 + 1.05, 3.62), (b, y0 + 1.05, 3.62), .10, .16, tint=GREEN)
    w.solid((b - a, 2.8, .3), ((a + b) / 2, (y0 + y1) / 2 + .1, 4.05), 0, METAL, 1)
    # The board, the benches, and lamps of which two still burn.
    with w.at(-22.6, -198.4, 0, 90):
        w.b('plain', (2.6, .16, 1.56), (0, 0, 2.95), tint=SOOT, bevel=.02, solid=False)
        for s in (-1, 1):
            w.decal('departures', 2.45, (0, s * .085, 2.95), (0, s, 0))
        for s in (-1, 1):
            w.b('plate', (.05, .05, .7), (s * 1.1, 0, 3.75), tint=IRON, bevel=0, solid=False)
    for x in (-53.5, -48.2, -27.2, -15.8):
        d.put('bench', x, -197.55, PLATFORM, 180, '#7a5a3a')
    for i, x in enumerate((-50.5, -37.0, -25.0, -13.6)):
        lit = i in (0, 2, 3)
        d.put('lamp_globe' if lit else 'lamp_globe_dead', x, -198.95, 3.55, 0, '#d8d2c0', solid=False)
        if lit:
            d.lamp(x, -198.95, 3.0, '#ffd9a0', 16, 9)
    for x, y, yaw, name, tint in ((-46.0, -197.6, 20, 'suitcase', '#7a4b2c'), (-45.2, -197.7, -8, 'suitcase', '#3f5f6a'), (-30.6, -197.6, 5, 'trolley', None), (-18.6, -197.7, 0, 'suitcase', '#8c3a35')):
        d.put(name, x, y, PLATFORM, yaw, tint, solid=False)
    # Whoever has a complaint finds the way to the lever.
    w.decal('ask', 1.5, (plan.STATION[2] + .02, y1 + 1.0, 2.25), (1, 0, 0), lift=.03)
    d.case(-29.4, -197.8, PLATFORM, 175, name='LOST LUGGAGE')
    d.case(-55.8, -198.2, PLATFORM, 95, name='LOST LUGGAGE')


# ------------------------------------------------------------------ the mill
def mill(w, d):
    """Stone below, boards above, and a wheel in the stream that has nothing left to grind."""
    x0, y0, x1, y1 = r = plan.MILL
    side = sides(r)
    base, eaves, pitch = 4.2, 7.4, .72
    for k in 'NESW':
        f = side[k]
        L = f.len
        w.room = .8 if k in 'WS' else .45
        door = arch(L * .72, 1.7, 2.7, 0) if k == 'W' else None
        lower = box(0, -.35, L, base)
        if door is not None:
            lower = lower.difference(door.union(box(door.bounds[0], -1, door.bounds[2], .1)))
        hole = Point(5.0, 2.6).buffer(.45, 4) if k == 'W' else None
        if hole is not None:
            lower = lower.difference(hole)
        f.sheet(w, lower, 0, 'stone', PLINTH)
        upper = box(0, base, L, eaves)
        if k in 'NS':
            upper = upper.union(Polygon([(0, eaves - .01), (L, eaves - .01), (L / 2, eaves + L / 2 * pitch)]))
        spots = [(L * .3, 5.0), (L * .7, 5.0)] + ([(L / 2, 8.2)] if k in 'NS' else [])
        holes = [box(s - .525, z, s + .525, z + 1.65) for s, z in spots]
        f.sheet(w, upper.difference(unary_union(holes)), 0, 'planks', BOARDS, turn=True)
        for (s, z), h in zip(spots, holes):
            reveal(w, f, h, -.17, 0, 'planks', WOODY)
            with f.at(w, s, z):
                d.put('win_' + ('broken' if s < L / 2 else 'dark'), 0, 0, 0, 0, tint=GREEN, solid=False)
        f.box(w, 'planks', (L + .16, .26, .30), L / 2, base, .0, WOODY)
        if door is not None:
            reveal(w, f, door, -.35, 0, 'stone', PLINTH, sill=False)
            f.sheet(w, door, -.35, 'planks', rgb('#7a4a34'), turn=True)
            f.sheet(w, hole, -.35, 'plain', NIGHT)
            reveal(w, f, hole, -.35, 0, 'stone', PLINTH)
    w.room = .4
    roof(w, r, eaves, 'y', pitch, (.7, .6), rafters=True)
    blocks(w, box(*r), -.4, eaves)
    # The shaft over the quay, its bearing on the canal's edge, and the wheel.
    y, z, x = y1 - 5.0, 2.6, 56.2
    y = side['W'].p(5.0, 0).y
    w.lathe([(.16, 0), (.16, x0 - x + .3)], 10, m=xf((x, y, z), (0, 90, 0)), mat='planks', tint=WOODY)
    for q in (57.45,):
        w.b('planks', (.34, .34, z + .1), (q, y - .42, z / 2), tint=WOODY, bevel=0)
        w.b('planks', (.34, .34, z + .1), (q, y + .42, z / 2), tint=WOODY, bevel=0)
        w.b('planks', (.40, 1.5, .28), (q, y, z - .30), tint=WOODY, bevel=0, solid=False)
    d.put('mill_wheel', x - .75, y, z, 0, solid=((1.3, 3.6, 3.6), (0, 0, 0)))
    d.loose['mill'] = len(d.rows) - 1
    w.decal('mill_lane', 1.5, side['W'].p(9.2, 3.1, .0), side['W'].out)


# Each building's place in town_plan.py.
BUILDINGS = dict(STORE=store, CINEMA=cinema, CHURCH=church, CHEESE=works, STATION=station, MILL=mill)
