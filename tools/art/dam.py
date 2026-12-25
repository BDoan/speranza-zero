"""Stillwater Dam from outside: a shell of concrete blocks round the machine hall (powerhouse.py), its two gates,
the steel stairs up its face, the road on top, and the pool at its foot. Axes as in ground.py."""
import math

from mathutils import Matrix, Vector
from shapely.geometry import box
from shapely.ops import unary_union

import ground
from build import CONCRETE, CREAM, DARK, GREY, METAL, OCHRE, ORANGE, TEAL, YELLOW, rgb
from kit import xf
from rooms import Z, sheet, strip

# ------------------------------------------------------------------ the plan, shared with powerhouse.py
EAST, WEST, GATE = 31, -60, 4.4             # the middle of both gates, and how wide and high they are
CREST = 24.35                               # the road on top
HALL = (-36, 79, 36, 103)                   # the machine hall from wall to wall: least x and y, greatest x and y
UP = 5.2                                    # the gallery in the hall, and the control room
CONTROL = (-34, 75, -18, 79)
WINDOWS = (-32.6, -30.3, -27.0, -24.6, -22.2, -19.8)     # over the valley, 1.8 wide, from 6.3 to 7.7
SILL, HEAD = 6.3, 7.7
DOOR = -36.5                                # where the steel stairs lead in, 1.3 wide
TOWER = (-43.9, 79.2, -37.1, 83.3)          # stairs up to the road
SHAFT = (37.2, 79.3, 41.6, 83.3)            # the freight lift
HOLE = -38.4                                # up to here the road is open over the stairs
HOUSES = (-23.5, 23.5)                      # gatehouses on the road
PIERS = (-17.3, -5.8, 5.8, 17.3)
STATION = 0                                 # the lift station over the lake

PALE = rgb('#e9e2d4')
LEAN = 7.8 / 20.6                           # the face leans back this much per metre
UPWARD, OUT = Vector((0, LEAN, 1)).normalized(), Vector((0, -1, LEAN)).normalized()
STEEP = math.hypot(1, LEAN)                 # metres along the face for one metre of height


def front(z, d=0.0):
    """How far north the face stands at a height, or d metres behind it."""
    return 70.8 + LEAN * z + d


def openings():
    """What is cut out of the face: across and up along it."""
    q = lambda x, w, z0, z1: box(x - w / 2, z0 * STEEP, x + w / 2, z1 * STEEP)
    return unary_union([q(EAST, GATE, -4, GATE), q(WEST, GATE, -4, GATE), q(DOOR, 1.3, UP, UP + 2.2), *[q(x, 1.8, SILL, HEAD) for x in WINDOWS]])


def drop(ob, test):
    """Removes faces nobody can see."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if test(f.normal, f.calc_center_median())], context='FACES')
    bm.to_mesh(ob.data)
    bm.free()


# ------------------------------------------------------------------ the wall
def wall(w):
    w.room, w.tile = .34, 2.6
    holes = openings()
    n = 15
    edges = [-86 + 172 * i / n for i in range(n + 1)]
    X = Vector((1, 0, 0))
    for a, b in zip(edges, edges[1:]):
        c, j = (a + b) / 2, w.rng.uniform(-.09, .09)
        if abs(c) < 17.5:
            # The spillway: water runs down here when the gates are up.
            p = [(83, 19.4), (80.6, 20.0), (78.6, 19.0), (76.0, 14.5), (71.2, 2.6), (69.4, .1), (67.6, -.75), (67.4, -3.2),
                 (71.6, -3.2), (71.9, 0), (73.4, 3.0), (77.6, 13.6), (79.6, 17.6), (83, 17.6)]
            o = w.prism(p, b - a - .05, bevel=.06, m=xf((c, 0, 0)), mat='concrete', tint=PALE)
            drop(o, lambda n, c: n.y > .3 or n.z < -.5)
            continue
        sheet(w, box(a + .03, -3.4, b - .03, 20.6 * STEEP).difference(holes), (0, 70.8 + j, 0), X, UPWARD, OUT, 'concrete', PALE)
        sheet(w, box(a + .03, 20.6, b - .03, 24.0), (0, 78.6 + j, 0), X, Z, (0, -1, 0), 'concrete', PALE)
    # Joints between the blocks.
    for e in edges[1:-1]:
        if abs(e) < 17.5:
            continue
        sheet(w, box(e - .04, -3.4, e + .04, 20.6 * STEEP), (0, 71.1, 0), X, UPWARD, OUT, 'concrete', DARK)
        sheet(w, box(e - .04, 20.6, e + .04, 24.0), (0, 78.9, 0), X, Z, (0, -1, 0), 'concrete', DARK)
        for s in (-1, 1):
            for p, q in (((e + s * .03, 69.4, -3.4 / STEEP), (e + s * .03, 78.6, 20.6)), ((e + s * .03, 78.6, 20.6), (e + s * .03, 78.6, 24.0))):
                strip(w, [p, q], (0, .5, 0), 'concrete', PALE, inside=(e, 75, 10))
    # The side towards the lake.
    sheet(w, box(-86, 18.5, 86, 24.0), (0, 83.6, 0), X, Z, (0, 1, 0), 'concrete', PALE)
    # Buttresses on the east wing; the name of the place is painted on the west wing.
    for x in (25.5, 36.5, 47.5, 58.5, 69.5):
        o = w.prism([(78.7, 23), (77.4, 23), (76.7, 20.0), (69.2, 0), (69.2, -3), (71.0, -3)], 1.5, bevel=.05, m=xf((x, 0, 0)), mat='concrete')
        drop(o, lambda n, c: n.y > .3)
    w.room, w.tile = 1.0, 1.0


def solids(w):
    """What keeps people, shots and cameras out of the concrete, in steps that follow the slope."""
    far = 86.0
    x0, x1 = CONTROL[0] - 4.2, CONTROL[2]
    for z0, z1, gaps, y1 in ((-8, GATE, ((WEST - GATE / 2, WEST + GATE / 2), (EAST - GATE / 2, EAST + GATE / 2)), 79), (GATE, 8.6, ((x0, x1),), 79), (8.6, 13, (), 79), (13, 17.5, (), 79),
                             (17.5, CREST - .5, ((TOWER[0], TOWER[2]), (SHAFT[0], SHAFT[2])), 83.6)):
        y0 = front(max(z0, 0) + (z1 - max(z0, 0)) * .25)
        marks = [-far] + [v for g in gaps for v in g] + [far]
        for a, b in zip(marks[::2], marks[1::2]):
            w.solid((b - a, y1 - y0, z1 - z0), ((a + b) / 2, (y0 + y1) / 2, (z0 + z1) / 2), 0, CONCRETE)
    w.solid((2 * PIERS[-1], 2.4, 10), (0, 70.4, -3), 0, CONCRETE)        # the foot of the spillway
    for a, b in ((TOWER[0], TOWER[2]), (SHAFT[0], SHAFT[2])):
        for y0, y1 in ((78.4, 79.2), (83.3, 83.6)):
            w.solid((b - a, y1 - y0, CREST - 18), ((a + b) / 2, (y0 + y1) / 2, (CREST + 17) / 2), 0, CONCRETE)
    for x in (25.5, 36.5, 47.5, 58.5, 69.5):
        w.solid((1.5, 3.0, 9), (x, 71.6, 3.5), 0, CONCRETE)
        w.solid((1.5, 3.0, 9), (x, 75.0, 12.5), 0, CONCRETE)


# ------------------------------------------------------------------ gates and stairs at its foot
def rails(w, a, b):
    """The track for wagons, from the square through the east gate to the crane."""
    for s in (-.72, .72):
        w.b('steel', (.09, b - a, .07), (EAST + s, (a + b) / 2, .03), bevel=0, solid=False)


def gates(w, lamp):
    rails(w, 66.5, 69.3)
    for x in (EAST, WEST):
        with w.at(x, 0, 0):
            for s in (-1, 1):
                w.b('concrete', (1.1, 2.6, GATE + .8), (s * (GATE / 2 + .55), 70.5, GATE / 2 - .4), bevel=.06)
                # The doors have been rolled aside.
                w.b('plate', (2.3, .14, 4.3), (s * 3.62, 69.02, 2.28), tint=ORANGE, bevel=.03, solid=False)
                for z in (.9, 2.3, 3.7):
                    w.b('plate', (2.2, .06, .16), (s * 3.62, 68.93, z), tint=ORANGE, bevel=.01, solid=False)
                w.b('plate', (.10, .10, 1.0), (s * 2.66, 68.90, 1.5), tint=DARK, bevel=.02, solid=False)
                w.decal('hazard', 2.2, (s * 3.62, 68.94, .34), (0, -1, 0), h=.34)
                w.b('steel', (.14, .22, .34), (s * 3.0, 69.02, 4.56), bevel=0, solid=False)
                w.b('steel', (.14, .22, .34), (s * 4.2, 69.02, 4.56), bevel=0, solid=False)
                w.solid((2.3, .2, 4.3), (s * 3.62, 69.02, 2.2), 0, METAL)
            w.b('concrete', (GATE + 2.2, 2.6, 1.3), (0, 70.5, GATE + .65), bevel=.06)
            w.b('steel', (9.8, .10, .20), (0, 69.02, 4.78), bevel=.01, solid=False)
            w.b('lamp', (.6, .16, .18), (0, 69.14, 5.3), tint=(1, .78, .45), bevel=.02, solid=False)
            lamp(w, (0, 67.6, 4.9), '#ffb45e', 8, 11)
        w.decal('danger', .8, (x + 5.3, front(1.7) - .08, 1.7), OUT, UPWARD)


def face_stairs(w):
    """Steel stairs up the face to the control room."""
    x0, x1, y, n = DOOR - 10.4, DOOR - 1.6, 69.7, 26
    for i in range(n):
        t = (i + 1) / n
        w.b('steel', ((x1 - x0) / n + .03, 1.16, .04), (x0 + (x1 - x0) * (i + .5) / n, y, UP * t - .02), bevel=0, solid=False)
    for s in (-1, 1):
        w.beam('plate', (x0 - .1, y + s * .60, .02), (x1, y + s * .60, UP - .10), .05, .28, tint=YELLOW)
        w.rail([(x0 + .1, y + s * .60, .12), (x1, y + s * .60, UP)], 1.0, 1.8, YELLOW, 'plate', solid=False)
        for i in range(4):
            a, b = i / 4, (i + 1) / 4
            w.solid(((x1 - x0) / 4, .08, UP / 4 + 1.0), (x0 + (x1 - x0) * (a + b) / 2, y + s * .62, UP * a + (UP / 4 + 1.0) / 2), 0, METAL, 2)
    w.floor((x1 - x0, 1.16), ((x0 + x1) / 2, y), 0, UP, thick=.2, kind=METAL)
    w.crawl((x0, y, 0), (x1, y, UP), 1.1)
    # The landing before the door.
    a, b, back = x1, DOOR + 1.3, front(UP) + .1
    w.b('steel', (b - a, back - 69.1, .06), ((a + b) / 2, (back + 69.1) / 2, UP - .03), bevel=0, solid=False)
    for v in (69.14, 70.6, back - .1):
        w.beam('plate', (a, v, UP - .16), (b, v, UP - .16), .08, .2, tint=YELLOW)
    w.floor((b - a, back - 69.1), ((a + b) / 2, (back + 69.1) / 2), UP, thick=.2, kind=METAL)
    w.rail([(x1, 69.14, UP), (b, 69.14, UP), (b, back - .1, UP)], 1.05, 1.6, YELLOW, 'plate')
    w.rail([(x1, 70.4, UP), (x1, back - .1, UP)], 1.05, 1.6, YELLOW, 'plate')
    for x in (a + .15, b - .15):
        w.b('steel', (.14, .14, UP), (x, 69.3, UP / 2 - .1), bevel=0, solid=False)
        w.round(.12, UP, (x, 69.3, 0), METAL)
        w.beam('steel', (x, 69.3, 3.2), (x, back, UP - .3), .08)
    w.b('steel', (.12, .12, 2.6), (x0 + (x1 - x0) * .5, y - .5, 1.2), bevel=0, solid=False)
    w.b('concrete', (1.6, 1.6, .3), (x0 - .7, y, -.06), bevel=.03, solid=False)
    # The door itself hangs open.
    w.b('concrete', (1.8, .5, .22), (DOOR, front(UP + 2.3) - .05, UP + 2.33), bevel=.03, solid=False)
    with w.at(DOOR + .67, front(UP + 1) - .15, UP, -62):
        w.b('plate', (1.2, .06, 2.1), (.60, 0, 1.08), tint=TEAL, bevel=.01, solid=False)
        w.b('steel', (.05, .16, .05), (1.05, 0, 1.05), bevel=0, solid=False)


def pool(w):
    """Walls round the water, with a fence on them."""
    for x in (-26.4, 26.4):
        w.b('concrete', (.8, 14.2, 4.0), (x, 65.6, -1.1), bevel=.05)
        w.rail([(x, 58.7, .88), (x, 70.4, .88)], 1.1, 2.2, YELLOW, 'plate', solid=False)
        w.solid((.3, 14.0, 4), (x, 65.6, 2.4), 0, METAL, 2)
    for a, b in ((-26.8, -9), (-6.4, 6.4), (9, 26.8)):
        w.b('concrete', (b - a, .7, 4.0), ((a + b) / 2, 58.6, -1.1), bevel=.05)
        w.rail([(a + .3, 58.6, .88), (b - .3, 58.6, .88)], 1.1, 2.2, YELLOW, 'plate', solid=False)
    for a in (-7.7, 7.7):
        w.rail([(a - 1.3, 58.6, .02), (a + 1.3, 58.6, .02)], 1.96, 1.3, YELLOW, 'plate', solid=False)
        w.rail([(a - 1.3, 58.6, .02), (a + 1.3, 58.6, .02)], .5, 1.3, YELLOW, 'plate', solid=False)
    w.solid((53, .3, 4), (0, 58.6, 2.4), 0, METAL, 2)
    for x in (-22, -14, 14, 22):
        w.tube([(x, 59.1, .92), (x, 59.5, .86), (x, 59.5, -2.4)], .03, 5, mat='steel')
        w.tube([(x + .5, 59.1, .92), (x + .5, 59.5, .86), (x + .5, 59.5, -2.4)], .03, 5, mat='steel')
        for i in range(8):
            w.beam('steel', (x, 59.5, .5 - i * .35), (x + .5, 59.5, .5 - i * .35), .03)


# ------------------------------------------------------------------ the road on top
def road(w):
    X = Vector((1, 0, 0))
    w.room = .6
    open_ = unary_union([box(TOWER[0], TOWER[1], HOLE, TOWER[3]), box(*SHAFT)])
    top = box(-86, 78.4, 86, 83.6).difference(open_)
    lane = box(-86, 79.3, 86, 82.7)
    sheet(w, top.intersection(lane), (0, 0, CREST), X, (0, 1, 0), Z, 'asphalt')
    sheet(w, top.difference(lane), (0, 0, CREST), X, (0, 1, 0), Z, 'concrete')
    for y, s in ((78.4, -1), (83.6, 1)):
        sheet(w, box(-86, CREST - .5, 86, CREST), (0, y, 0), X, Z, (0, s, 0), 'concrete')
    sheet(w, box(-86, 78.4, 86, 78.62), (0, 0, CREST - .5), X, (0, 1, 0), -Z, 'concrete')
    a, b = HOLE, SHAFT[0]
    w.floor((b - a, 5.2), ((a + b) / 2, 81), CREST, thick=.5)
    # Parapets, with gaps where the station and the houses stand.
    skip = [(x - 3.2, x + 3.2) for x in HOUSES] + [(TOWER[0] - .4, TOWER[2] + .4), (SHAFT[0] - .4, SHAFT[2] + .8)]
    for y in (78.5, 83.4):
        holes = skip + [(x - .78, x + .78) for x in PIERS] + ([(STATION - 4.78, STATION + 4.78)] if y > 80 else [])
        at = -85.9
        for p, q in sorted(holes) + [(85.9, 86)]:
            n = max(1, round((p - at) / 6))
            for i in range(n):
                L = (p - at) / n
                w.b('concrete', (L - .04, .22, 1.05), (at + L * (i + .5), y, CREST + .52), bevel=.03, solid=False)
            if p > TOWER[0] and at < SHAFT[2]:
                w.solid((p - at, .22, 1.05), ((p + at) / 2, y, CREST + .52), 0, CONCRETE)
            at = q
    # Nobody climbs over them: it is 24 metres down to the valley, and the lake is cold.
    def nobody(x0, y0, x1, y1):
        w.solid((x1 - x0, y1 - y0, 3.4), ((x0 + x1) / 2, (y0 + y1) / 2, CREST + 2.6), 0, CONCRETE, 2)
    nobody(a, 78.35, b, 78.6)
    nobody(a, 83.3, STATION - 4.78, 83.55)
    nobody(STATION + 4.78, 83.3, b, 83.55)
    for x in (-4.9, 4.65):
        nobody(STATION + x, 83.3, STATION + x + .25, 97)
    nobody(STATION - 4.9, 96.8, STATION + 4.9, 97.05)
    # Lamp posts.
    for x in (-68, -50, -34, 34, 50, 68):
        w.tube([(x, 78.7, CREST), (x, 78.7, 28.6), (x, 77.7, 29.3)], .07, 6, mat='steel')
        w.b('plate', (.36, .8, .16), (x, 77.4, 29.3), tint=CREAM, bevel=.03, solid=False)
        w.round(.08, 4, (x, 78.7, CREST), METAL)
    w.room = 1.0


def spillway(w):
    """Piers, gates and the crane beam that lifts them. The road passes through the piers."""
    w.tile = 2.6
    for x in PIERS:
        w.room = .4
        w.prism([(84, 24.1), (77.42, 24.1), (76.6, 19.5), (73.4, 11.0), (74.6, 10.0), (78.2, 14.5), (80.0, 17.6), (84, 17.6)], 1.5, bevel=.06, m=xf((x, 0, 0)), mat='concrete')
        for y0, y1 in ((77.45, 78.75), (83.15, 84.4)):
            w.b('concrete', (1.5, y1 - y0, 3.4), (x, (y0 + y1) / 2, CREST - .25 + 1.45), bevel=.06, solid=False)
            w.solid((1.5, y1 - y0, 3.4), (x, (y0 + y1) / 2, CREST + 1.45), 0, CONCRETE)
        w.b('concrete', (1.5, 84.4 - 77.45, .55), (x, 80.92, 27.23), bevel=.06, solid=False)
        w.solid((1.5, 6.9, 1.2), (x, 80.92, 27.6), 0, CONCRETE)
    w.room = .34
    for x in (-11.5, 0, 11.5):
        up = 1.5 if x == 0 else 0
        w.lathe([(3.9, -4.9), (3.9, 4.9)], 26, m=xf((x, 81.8, 21.0 + up), (0, 0, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ xf(rot=(0, 0, 137)), angle=86, mat='plate', tint=TEAL)
        for s in (-1, 1):
            for z in (19.2, 22.2):
                w.beam('steel', (x + s * 4.2, 78.2, z + up), (x + s * 4.7, 82.4, 21.4 + up), .22, .28)
        for z in (19.0, 20.4, 21.8, 23.2):
            w.b('plate', (9.7, .16, .18), (x, 81.8 - math.sqrt(max(.1, 3.98 ** 2 - (z - 21.0) ** 2)), z + up), tint=TEAL, bevel=0, solid=False)
    w.tile, w.room = 1.0, .6
    w.b('plate', (36, 1.3, .8), (0, 80.6, 27.9), tint=YELLOW, bevel=.03, solid=False)
    for x in (-11.5, 0, 11.5):
        w.b('plate', (2.2, 2.0, 1.4), (x, 80.6, 28.9), tint=CREAM, bevel=.05, solid=False)
        for s in (-1, 1):
            w.beam('steel', (x + s * 2.6, 79.6, 27.8), (x + s * 2.6, 78.3, 22.2), .05)
    w.room = 1.0


def houses(w):
    """Two gatehouses one walks through, the head of the stairs and the head of the lift."""
    def windows(us, H, y, face):
        for u in us:
            w.frame(u, 1.1, 1.0, 2.1, y=y, nx=2, nz=3, t=.06, miss=.3)
            w.b('concrete', (1.3, .22, .12), (u, y + face * .12, 1.04), bevel=.02, solid=False)
    w.room = .7
    for x in HOUSES:
        with w.at(x, 80.95, CREST):
            H = 4.3
            us = (-1.9, 0, 1.9)
            for s in (-1, 1):
                w.wall(6.4, H, .30, (0, s * 2.45, 0), 0, [(u, 1.1, 1.0, 2.1) for u in us], mat='plaster', tint=OCHRE)
                windows(us, H, s * 2.45, s)
                w.wall(4.6, H, .30, (s * 3.05, 0, 0), 90, [(0, 0, 1.6, 2.5)], mat='plaster', tint=OCHRE)
                w.b('concrete', (.36, 2.1, .2), (s * 3.05, 0, 2.6), bevel=.03, solid=False)
            w.b('concrete', (6.9, 5.7, .32), (0, 0, H + .14), bevel=.04, solid=False)
            w.solid((6.4, 5.2, .3), (0, 0, H + .15), 0, CONCRETE)
            w.lathe([(5.2, 0), (0, 2.5)], 4, m=xf((0, 0, H + .3), (0, 0, 45), (1, .86, 1)), mat='tiles', sharp=20)
    # The stairs come up here.
    a, b = TOWER[0] - .4, TOWER[2] + .4
    with w.at((a + b) / 2, 81.0, CREST):
        L, H = b - a, 3.1
        for s in (-1, 1):
            w.wall(L, H, .36, (0, s * 2.42, 0), 0, [(1.6, 1.1, 1.4, 1.2), (-1.4, 1.1, 1.4, 1.2)], mat='concrete')
            for u in (1.6, -1.4):
                w.frame(u, 1.1, 1.4, 1.2, y=s * 2.42, nx=2, nz=2, t=.05, miss=.2)
        w.wall(4.5, H, .36, (-L / 2 + .18, 0, 0), 90, mat='concrete')
        w.wall(4.5, H, .36, (L / 2 - .18, 0, 0), 90, [(0, 0, 1.6, 2.4)], mat='concrete')
        w.b('concrete', (L + .5, 5.6, .28), (0, 0, H + .14), bevel=.05, solid=False)
        w.solid((L, 5.2, .3), (0, 0, H + .15), 0, CONCRETE)
        w.decal('arrow', 1.2, (L / 2 + .02, 1.6, 1.8), (1, 0, 0))
    # The lift's winch stands on its roof.
    a, b = SHAFT[0] - .4, SHAFT[2] + .8
    with w.at((a + b) / 2, 81.0, CREST):
        L, H = b - a, 4.4
        for s in (-1, 1):
            w.wall(L, H, .36, (0, s * 2.42, 0), 0, [(0, 1.2, 2.4, 1.6)], mat='concrete')
            w.frame(0, 1.2, 2.4, 1.6, y=s * 2.42, nx=4, nz=2, t=.05, miss=.2)
        w.wall(4.5, H, .36, (L / 2 - .18, 0, 0), 90, mat='concrete')
        w.wall(4.5, H, .36, (-L / 2 + .18, 0, 0), 90, [(0, 0, 3.6, 3.2)], mat='concrete')
        w.b('concrete', (L + .5, 5.6, .3), (0, 0, H + .15), bevel=.05, solid=False)
        w.solid((L, 5.2, .3), (0, 0, H + .15), 0, CONCRETE)
        for s in (-1, 1):
            w.prism([(-1.2, 0), (1.2, 0), (.2, 1.9), (-.2, 1.9)], .16, bevel=.01, m=xf((0, s * .8, H + .3)), axis='Y', mat='plate', tint=ORANGE)
        w.lathe([(1.25, -.18), (1.45, -.2), (1.36, 0), (1.45, .2), (1.25, .18)], 30, m=xf((0, 0, H + 2.1), (90, 0, 0)), mat='plate', tint=ORANGE)
        for i in range(6):
            t = math.tau * i / 6
            w.beam('plate', (0, 0, H + 2.1), (1.3 * math.cos(t), 0, H + 2.1 + 1.3 * math.sin(t)), .10, .12, tint=ORANGE)
        w.cyl(.12, 2.0, seg=10, bevel=0, m=xf((0, 0, H + 2.1), (90, 0, 0)), mat='steel')
        w.decal('hazard', 4.2, (-L / 2 - .02, 0, 3.42), (-1, 0, 0), h=.26)
    w.room = 1.0


def paint(w):
    """The name, height marks and stains down the face."""
    on = lambda x, z: (x, front(z), z)
    w.room, w.tile = .34, 2.6
    w.decal('stillwater', 38, on(-45.5, 13.6), OUT, UPWARD, lift=.14)
    w.decal('four', 5.6, on(-22.6, 13.6), OUT, UPWARD, lift=.14)
    for i in range(34):
        x = -82 + i * 5 + w.rng.uniform(-1.6, 1.6)
        if abs(x) < 18.5 or any(abs(x - q) < 1.6 for q in (25.5, 36.5, 47.5, 58.5, 69.5)):
            continue
        h, wide = w.rng.uniform(7, 17), w.rng.uniform(2.6, 5.5)
        # They end above windows and gates.
        if CONTROL[0] - 5 - wide / 2 < x < CONTROL[2] + wide / 2:
            h = min(h, 20.4 - HEAD - .5)
        elif min(abs(x - EAST), abs(x - WEST)) < 3.4 + wide / 2:
            h = min(h, 13.5)
        w.decal(w.rng.choice(['leak0', 'leak1', 'leak2', 'leak2']), wide, on(x, 20.6 - h / 2 - .1), OUT, UPWARD, h=h, lift=.12 + .004 * (i % 4))
    w.room, w.tile = 1.0, 1.0


def dam(w, lamp):
    wall(w)
    solids(w)
    spillway(w)
    road(w)
    houses(w)
    paint(w)
    gates(w, lamp)
    face_stairs(w)
    pool(w)


def piles(w):
    """What the station stands on, over the lake."""
    for x in (-3.6, 3.6):
        for y in (85.2, 90, 95.4):
            w.lathe([(.5, 18.4), (.45, 23.2)], 12, m=xf((STATION + x, y, 0)), mat='concrete')      # the hall is right below the lake
    for y in (85.2, 90, 95.4):
        w.b('concrete', (9.2, .8, .6), (STATION, y, 22.7), bevel=.04, solid=False)
