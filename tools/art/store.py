"""The department store GALERIE STILLWATER from inside: three sales floors round a well under a glass dome, moving stairs that
cross it, and what customers never see.

    python -I store.py <texture folder> <work folder> [preview.jpg [camera ...]]

Writes store.raw.blend (the shell, with two uv sets, tints and zones) and store.json (solids, furniture, lamps, cases).
Its outside belongs to the town (town_big.store). Where things are stands in store_plan.py; heights count from the street.
"""
import json
import math
import os
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import bpy
import shapely
from mathutils import Vector
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

import bl
import store_plan as plan
from build import METAL, STONE, WOOD, World, materials, merge, rgb, triangles, write_json
from cinema import boxed, frame
from dressing import Dressing
from hotel_inside import flight, railing
from powerhouse import cuts, face, flat, lined, threshold
from rooms import Building, Z, quad, sheet, strip
from store_plan import AXIS, CURB, FIRST, FLOORS, HOUSE, LID, SECOND, SLAB, STREET, WALL, WELL

GROUND, HOME, BEDS, BACK, OFFICE = range(1, 6)
CREAM, GOLD, IRON, MINT, PEACH, NIGHT = map(rgb, ('#f0e6cd', '#d2a44a', '#2f5c4c', '#a9c6b2', '#e8b792', '#2b3a63'))
WINE, OAK, SAND, GREY, DARK, RUBBER, STEEL = map(rgb, ('#8c2f38', '#a9764a', '#d9c39c', '#b9b5aa', '#2a2826', '#1d1c1c', '#aeb4b4'))
BULB = rgb('#ffdcae')
LOOKS = {CURB: (MINT, 'plain'), FIRST: (PEACH, 'paper'), SECOND: (NIGHT, 'paper')}      # colour and surface of the walls on each floor
SPAN = (WELL[2] - WELL[0]) / 2


def openings():
    """All doors and windows between the parts, in the axes of the town."""
    b = Building(1, 1)
    d = b.door
    wood = dict(jamb=('plain', rgb('#6b4a34')))
    wall = dict(d0=-(WALL[1] - WALL[0]), d1=0)
    b.front = d('y', HOUSE[2], plan.FRONT[0], CURB, plan.FRONT[1], plan.FRONT[2], d0=0, d1=.32, jamb=('plain', WINE))
    b.window = d('x', HOUSE[1], plan.WINDOW[0], *plan.WINDOW[2:3], plan.WINDOW[1], plan.WINDOW[3], d0=-.36, d1=0, jamb=('plain', DARK), walk=plan.WINDOW[2])
    b.gate = d('y', HOUSE[0], plan.GATE[0], CURB, plan.GATE[1], plan.GATE[2], d0=-.4, d1=0, jamb=('planks', None))
    b.stock = d('y', WALL[1], plan.STOCK_DOOR, CURB, 2.0, 2.5, **wall, **wood)
    b.stairs = [d('y', WALL[1], plan.STAIR_DOOR, z, 1.3, 2.3, **wall, **wood) for z in FLOORS]
    b.yard = d('x', plan.GOODS[3], plan.YARD_DOOR, CURB, 1.2, 2.3, d0=0, d1=.25, **wood)
    b.husbands = d('y', WALL[1], -114.7, CURB, 7.4, 3.1, **wall, **wood)
    b.complaints = d('y', WALL[1], plan.OFFICE_DOOR, FIRST, 1.1, 2.2, **wall, **wood)
    b.counter = d('y', WALL[1], -115.6, FIRST + .95, 3.6, 1.35, walk=99, **wall, **wood)
    b.office = d('y', WALL[1], plan.OFFICE_DOOR, SECOND, 1.1, 2.2, **wall, **wood)
    b.lookout = d('y', WALL[1], -115.6, SECOND + .95, 3.6, 1.55, walk=99, **wall, **wood)
    return b


def well():
    return box(*WELL)


def sales():
    """All that customers walk on, on the upper floors."""
    return unary_union([box(WALL[1], HOUSE[1], HOUSE[2], HOUSE[3]), box(HOUSE[0], plan.ALCOVE[0], WALL[1], plan.ALCOVE[1])]).difference(well())


# ------------------------------------------------------------------ floors and walls
def floors(w):
    x, y = plan.MIDDLE
    x0, y0, x1, y1 = WALL[1], HOUSE[1], HOUSE[2], HOUSE[3]
    # The ground floor: a star under the dome, tiles in two colours round it.
    w.zone, w.room = GROUND, 1.0
    room = box(x0, y0, x1, y1)
    star = Polygon([(x + (3.9 if i % 2 else 1.5) * math.cos(math.tau * i / 24), y + (3.9 if i % 2 else 1.5) * math.sin(math.tau * i / 24)) for i in range(24)])
    disc, ring = shapely.Point(x, y).buffer(4.3, 20), shapely.Point(x, y).buffer(4.55, 20)
    flat(w, star, CURB, True, 'marble', IRON)
    flat(w, disc.difference(star), CURB, True, 'marble', CREAM)
    flat(w, ring.difference(disc), CURB, True, 'marble', GOLD)
    S = 1.95
    dark, light = [], []
    for i in range(math.ceil((x1 - x0) / S)):
        for j in range(math.ceil((y1 - y0) / S)):
            (dark if (i + j) % 2 else light).append(box(x0 + i * S, y0 + j * S, x0 + (i + 1) * S, y0 + (j + 1) * S))
    for tiles, tint in ((light, CREAM), (dark, rgb('#93b3a0'))):
        flat(w, unary_union([t.buffer(-.001, join_style=2) for t in tiles]).intersection(room).difference(ring), CURB, True, 'marble', tint)
    w.floor((x1 - x0 + .4, y1 - y0), ((x0 + x1) / 2, AXIS), CURB, kind=STONE)
    for r, z in ((plan.GOODS, CURB), (plan.STAIRS, CURB), (plan.CORNER, CURB)):
        w.floor((r[2] - r[0] + .32, r[3] - r[1] + .3), ((r[0] + r[2]) / 2 + .14, (r[1] + r[3]) / 2), z, kind=STONE)
    # The upper floors.
    for z, mat, tint in ((FIRST, 'parquet', rgb('#c99a68')), (SECOND, 'carpet', rgb('#3c5590'))):
        w.zone, w.room = (HOME if z == FIRST else BEDS), 1.0
        flat(w, sales(), z, True, mat, tint)
        kind = WOOD
        a, b, c, e = WELL
        for r in ((x0, e, x1, y1), (x0, y0, x1, b), (x0, b, a, e), (c, b, x1, e), (HOUSE[0], plan.ALCOVE[0], x0, plan.ALCOVE[1]), (plan.CORNER[0], plan.CORNER[1], x0, plan.ALCOVE[0])):
            w.floor((r[2] - r[0], r[3] - r[1]), ((r[0] + r[2]) / 2, (r[1] + r[3]) / 2), z, thick=SLAB, kind=kind)
        # What hangs under it is the ceiling of the floor below.
        w.zone = GROUND if z == FIRST else HOME
        under = sales() if z == SECOND else sales().difference(box(HOUSE[0], plan.ALCOVE[0], WALL[1], plan.ALCOVE[1]))
        flat(w, under, z - SLAB, False, 'plain', CREAM)


def walls(w):
    """The outer walls and the wall to the back, floor by floor."""
    b = w.doors
    x0, y0, x1, y1 = WALL[1], HOUSE[1], HOUSE[2], HOUSE[3]
    back = {CURB: None, FIRST: box(plan.ALCOVE[0], FIRST, plan.ALCOVE[1], SECOND), SECOND: box(plan.ALCOVE[0], SECOND, plan.ALCOVE[1], LID)}
    for zone, z, top in ((GROUND, CURB, FIRST - SLAB), (HOME, FIRST, SECOND - SLAB), (BEDS, SECOND, LID)):
        w.zone, w.room = zone, .8
        tint, mat = LOOKS[z]
        bands = [(z + 1.05, 'panel', OAK if z != CURB else CREAM), (z + 1.12, 'plain', GOLD), (top - .5, mat, tint), (top - .42, 'plain', GOLD), (top, 'plain', CREAM)]
        face(w, 'S', y1, x0, x1, z, bands)
        face(w, 'N', y0, x0, x1, z, bands, cuts(b, 'x', y0))
        face(w, 'W', x1, y0, y1, z, bands, cuts(b, 'y', x1))
        holes = cuts(b, 'y', x0)
        face(w, 'E', x0, y0, y1, z, bands, unary_union([holes, back[z]]) if back[z] else holes)
        if z != CURB:
            for side, line in (('N', plan.ALCOVE[0]), ('S', plan.ALCOVE[1])):
                face(w, side, line, HOUSE[0], x0, z, bands)
            face(w, 'E', HOUSE[0], *plan.ALCOVE, z, bands)
        # Flat pillars where the great ones outside stand.
        for i in range(1, 6):
            x = plan.SITE[0] + 34 / 6 * i
            for line, n in ((y1, -1), (y0, 1)):
                if x > x0 + .4:
                    pilaster(w, (x - .3, line, z), (x + .3, line + n * .16, top))
        for i in range(1, 5):
            y = plan.SITE[1] + 6.0 * i
            pilaster(w, (x1 - .16, y - .3, z), (x1, y + .3, top))
        if z != CURB:
            blinds(w, z, top)
    w.zone, w.room = GROUND, .9
    for o, k, line in ((b.front, 'W', x1), (b.window, 'N', y0), (b.husbands, 'E', x0), (b.stock, 'E', x0)):
        o.reveal(w, floor=o.sill if o is not b.window else None)
        frame(w, o, k, line)
    threshold(w, b.front, 'marble', CREAM, kind=STONE)
    threshold(w, b.husbands, 'marble', CREAM)
    threshold(w, b.stock, 'concrete', GREY)
    for z, zone, o in zip(FLOORS, (GROUND, HOME, BEDS), b.stairs):
        w.zone = zone
        o.reveal(w, floor=o.sill)
        frame(w, o, 'E', x0)
        threshold(w, o, 'concrete', GREY, kind=STONE)
    for zone, z, those in ((HOME, FIRST, (b.complaints, b.counter)), (BEDS, SECOND, (b.office, b.lookout))):
        w.zone = zone
        for o in those:
            o.reveal(w, floor=o.sill if o.walk < 99 else None)
            frame(w, o, 'E', x0)
        threshold(w, those[0], 'planks', OAK, kind=WOOD)


def pilaster(w, a, b):
    boxed(w, 'plaster', a, b, CREAM)
    x0, y0, x1, y1 = min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])
    for z, h in ((a[2] + .02, .30), (b[2] - .62, .16)):
        boxed(w, 'plain', (x0 - .05, y0 - .05, z), (x1 + .05, y1 + .05, z + h), GOLD if h < .2 else IRON)


def blinds(w, z, top):
    """The great windows of the upper floors, with paper over them that says so."""
    old, w.room = w.room, .5
    for at, along, way, lo, hi in plan.panes(z, top):
        window(w, at, along, way, lo, hi, rgb('#b7ab90'))
    w.room = old


def window(w, at, along, out, lo, hi, paper, W=plan.PANE):
    a, n = Vector((*along, 0)), Vector((*out, 0))
    c = Vector((*at, 0))
    p = lambda s, z, d: c + a * s + n * d + Z * z
    sheet(w, box(-W / 2, lo, W / 2, hi), c + n * .03, a, Z, n, 'lamp', tuple(v * .42 for v in paper))
    for s in (-W / 2, -W / 6, W / 6, W / 2):
        boxed(w, 'plain', p(s - .05, lo - .06, 0), p(s + .05, hi + .06, .09), IRON)
    for z in (lo, lo + (hi - lo) * .7, hi):
        boxed(w, 'plain', p(-W / 2 - .05, z - .05, 0), p(W / 2 + .05, z + .05, .08), IRON)


# ------------------------------------------------------------------ the well
def columns():
    a, b, c, e = WELL
    m, k = (a + c) / 2, .34
    return [(x, y) for x in (a - k, m, c + k) for y in (b - k, AXIS, e + k) if not (x == m and y == AXIS)]


def the_well(w):
    x0, y0, x1, y1 = WELL
    for zone, z, top in ((GROUND, CURB, FIRST - SLAB), (HOME, FIRST, SECOND - SLAB), (BEDS, SECOND, LID)):
        w.zone, w.room = zone, .6
        for x, y in columns():
            w.lathe([(.44, 0), (.44, .30), (.36, .38), (.29, .48)], 12, m=place(x, y, z), mat='marble', tint=IRON, cap=False)
            w.lathe([(.27, .48), (.235, top - z - .75)], 12, m=place(x, y, z), mat='marble', tint=CREAM if z != SECOND else SAND, cap=False)
            w.lathe([(.25, top - z - .78), (.30, top - z - .72), (.25, top - z - .62), (.30, top - z - .45), (.46, top - z - .12), (.46, top - z)], 12, m=place(x, y, z), mat='plain', tint=GOLD, cap=False)
            w.round(.32, top - z, (x, y, z), STONE)
        arches(w, z, top)
    # The edges of the upper floors: iron, gold, and lamps that wait for their day.
    for zone, z in ((HOME, FIRST), (BEDS, SECOND)):
        w.zone, w.room = zone, .6
        rim(w, z - SLAB - .04, z + .05)
        for side in 'NSEW':
            for a, b in edge(side, z):
                railing(w, a, b, 1.02, posts=(1, 1), step=.98)
    w.zone = BEDS


def place(x, y, z):
    from kit import xf
    return xf((x, y, z))


def edge(side, z):
    """The railings on one side of the well: gaps where one gets onto the moving stairs."""
    x0, y0, x1, y1 = WELL
    e = .06
    lanes = [(y, abs(foot - top)) for y, foot, top, *_ in plan.UPWARD]
    gaps = {('W', FIRST): [lanes[0][0], lanes[1][0]], ('E', SECOND): [lanes[1][0]]}.get((side, z), [])
    if side in 'NS':
        y = y1 + e if side == 'N' else y0 - e
        return [((x0, y, z), (x1, y, z))]
    x = x0 - e if side == 'W' else x1 + e
    cut, out = y0, []
    for y in sorted(gaps):
        if y - plan.TREAD / 2 - cut > .2:
            out.append(((x, cut, z), (x, y - plan.TREAD / 2, z)))
        cut = y + plan.TREAD / 2
    if y1 - cut > .2:
        out.append(((x, cut, z), (x, y1, z)))
    return out


def rim(w, z0, z1):
    """The front of a floor that ends at the well."""
    x0, y0, x1, y1 = WELL
    for side, line, a, b in (('S', y1, x0, x1), ('N', y0, x0, x1), ('W', x1, y0, y1), ('E', x0, y0, y1)):
        face(w, side, line, a, b, z0, [(z0 + .07, 'plain', GOLD), (z1 - .07, 'plain', IRON), (z1, 'plain', GOLD)])
        n = {'N': (0, 1), 'S': (0, -1), 'E': (1, 0), 'W': (-1, 0)}[side]
        k = round((b - a) / .5)
        for i in range(k):
            s = a + (b - a) * (i + .5) / k
            p = (s, line) if side in 'NS' else (line, s)
            size = (.10, .06, .10) if side in 'NS' else (.06, .10, .10)
            w.b('mains', size, (p[0] + n[0] * .03, p[1] + n[1] * .03, (z0 + z1) / 2), tint=BULB, bevel=0, solid=False)


def arches(w, z, top):
    """Iron arches between the pillars, seen from both sides."""
    x0, y0, x1, y1 = WELL
    k = .34
    for side, line, a, b in (('S', y1 + k, x0, x1), ('N', y0 - k, x0, x1), ('W', x1 + k, y0, y1), ('E', x0 - k, y0, y1)):
        for i in range(2):
            lo, hi = (a - k, a + SPAN) if i == 0 else (a + SPAN, b + k)
            m, r = (lo + hi) / 2, (hi - lo) / 2 - .22
            rise = 1.15
            arc = [(m + r * math.cos(math.pi * j / 12), top - rise + (rise - .16) * math.sin(math.pi * j / 12)) for j in range(13)]
            shape = Polygon([(lo, top), (lo, top - rise), *arc[::-1], (hi, top - rise), (hi, top)])
            hole = [shapely.Point(lo + .62, top - .38).buffer(.20, 5), shapely.Point(hi - .62, top - .38).buffer(.20, 5)]
            shape = shape.buffer(0).difference(unary_union(hole))
            n = {'N': 1, 'S': -1, 'E': 1, 'W': -1}[side]
            for s in (-1, 1):
                look = {'N': 'NS', 'S': 'SN', 'E': 'EW', 'W': 'WE'}[side][0 if s > 0 else 1]
                edge_ = line + n * s * .05
                ex, face_ = ((1, 0, 0), (0, {'N': 1, 'S': -1}.get(look, 0), 0)) if side in 'NS' else ((0, 1, 0), ({'E': 1, 'W': -1}.get(look, 0), 0, 0))
                sheet(w, shape, (0, edge_, 0) if side in 'NS' else (edge_, 0, 0), ex, Z, face_, 'plain', IRON)
            P = (lambda q, d=0.0: Vector((q[0], line + d, q[1]))) if side in 'NS' else (lambda q, d=0.0: Vector((line + d, q[0], q[1])))
            w.tube([P(q) for q in arc], .07, 4, mat='plain', tint=GOLD, cap=False)


def dome(w):
    """The ceiling of the top floor, the drum, and the iron of the dome. Its glass belongs to the town."""
    w.zone, w.room = BEDS, .8
    x, y = plan.MIDDLE
    eye = Polygon(plan.eye())
    whole = unary_union([box(WALL[1], HOUSE[1], HOUSE[2], HOUSE[3]), box(HOUSE[0], plan.ALCOVE[0], WALL[1], plan.ALCOVE[1])])
    coffer = shapely.Point(x, y).buffer(plan.EYE + .9, 20)
    flat(w, whole.difference(coffer), LID, False, 'plain', CREAM)
    flat(w, coffer.difference(eye), LID, False, 'plain', GOLD)
    ring = [Vector((*p, 0)) for p in plan.eye()]
    ring.append(ring[0])
    for z0, z1, tint in ((LID, LID + .5, GOLD), (LID + .5, LID + 2.9, rgb('#d8e4e2')), (LID + 2.9, LID + 3.2, GOLD), (LID + 3.2, plan.DRUM, CREAM)):
        strip(w, [p + Z * z0 for p in ring], Z * (z1 - z0), 'plaster' if z1 - z0 > 1 else 'plain', tint, inside=(x, y, z0))
    flat(w, shapely.Point(x, y).buffer(7.0, 20).difference(eye), plan.DRUM - .02, True, 'plain', CREAM)
    prof = [(6.9, 0), (6.9 * .955, 1.7), (6.9 * .83, 3.2), (6.9 * .62, 4.4), (6.9 * .37, 5.2), (1.35, 5.55)]
    for i in range(12):
        t = math.tau * i / 12
        w.tube([(x + q * math.cos(t), y + q * math.sin(t), plan.DRUM + h) for q, h in prof], .10, 4, mat='plain', tint=IRON, cap=False)
    for q, h in prof[1:]:
        w.tube([(x + q * math.cos(math.tau * i / 24), y + q * math.sin(math.tau * i / 24), plan.DRUM + h) for i in range(24)], .07, 4, closed=True, mat='plain', tint=IRON)
    w.lathe([(1.35, 0), (0, .1)], 16, m=place(x, y, plan.DRUM + 5.5), mat='plain', tint=GOLD)
    w.lathe([(0, -.1), (1.35, 0)], 16, m=place(x, y, plan.DRUM + 5.5), mat='plain', tint=GOLD, cap=False)
    # Names of the good things in life, on the drum.
    for i, name in enumerate(('good0', 'good1', 'good2', 'good3')):
        t = math.tau * (i + .5) / 4
        n = Vector((-math.cos(t), -math.sin(t), 0))
        w.decal(name, 3.4, Vector((x, y, LID + 1.7)) - n * (plan.EYE - .28), n)


# ------------------------------------------------------------------ the moving stairs
def moving_stairs(w):
    for i, (y, foot, top, z0, z1) in enumerate(plan.UPWARD):
        w.zone, w.room = (GROUND, HOME)[i], .6
        way = 1 if top > foot else -1
        W = plan.TREAD
        a, b = Vector((foot, y, z0)), Vector((top, y, z1))
        L = abs(top - foot)
        w.floor((L, W - .4), ((foot + top) / 2, y), z0 + .02, z1, 0 if way > 0 else 180, thick=.5, kind=METAL)
        # Landings: the lower one only where it does not lie on the floor, the upper one always.
        x_in = WELL[0] if (i == 0) else WELL[2]
        for x_a, x_b, z in ((top, x_in, z1), *(((WELL[0], foot, z0),) if i == 1 else ())):
            lo, hi = min(x_a, x_b), max(x_a, x_b)
            flat(w, box(lo, y - W / 2, hi, y + W / 2), z + .004, True, 'steel', STEEL)
            flat(w, box(lo, y - W / 2, hi, y + W / 2), z - SLAB, False, 'plain', IRON)
            for s in (-1, 1):
                face(w, 'N' if s > 0 else 'S', y + s * W / 2, lo, hi, z - SLAB, [(z + .02, 'plain', IRON)])
            w.floor((hi - lo, W), ((lo + hi) / 2, y), z, thick=SLAB, kind=METAL)
        for q, z in ((foot, z0), (top, z1)):
            boxed(w, 'steel', (q - .28, y - W / 2 + .16, z + .002), (q + .28, y + W / 2 - .16, z + .022), GREY)
        for s in (-1, 1):
            side(w, a, b, y + s * (W / 2 - .09), way, s, over=(1.0, abs(x_in - top)) if i == 0 else (abs(foot - WELL[0]), abs(x_in - top)))
        # The box that hangs below the steps.
        d = Vector((0, W / 2, 0))
        low = Z * .62
        lift = Vector((way * 1.0, 0, 0)) if i == 0 else Vector((0, 0, 0))
        A, B = a + lift - Z * (.0 if i == 0 else .42), b - low
        q = (A - d, A + d, B + d, B - d)
        quad(w, *(q if way < 0 else q[::-1]), 'plain', IRON)
        for s in (-1, 1):
            e = d * s
            c = (A + e, B + e, b + e + Z * .02, a + e + Z * .02)
            quad(w, *(c if s * way < 0 else c[::-1]), 'plain', IRON)
        if i == 0:
            w.crawl(a, b, W)
        else:
            w.crawl(a - Z * .3, b, W)


def side(w, a, b, y, way, s, over):
    """Glass and rubber beside the steps, with a stretch on the level at both ends."""
    u = Vector((way, 0, 0))
    p = [a - u * over[0], a + u * .25, b - u * .25, b + u * max(.05, over[1] - .05)]
    p[1].z, p[2].z = a.z, b.z
    p = [Vector((q.x, y, q.z)) for q in p]
    H = .98
    for q, r in zip(p, p[1:]):
        boxed_beam(w, q + Z * .10, r + Z * .10, .16, .24, STEEL)
        for n in (-1, 1):
            e = Vector((0, n * .015, 0))
            c = (q + e + Z * .2, r + e + Z * .2, r + e + Z * (H - .03), q + e + Z * (H - .03))
            quad(w, *(c if n * way < 0 else c[::-1]), 'glass')
        w.beam('plain', q + Z * H, r + Z * H, .09, .07, tint=RUBBER)
        flat_ = Vector((r.x - q.x, 0, 0)).length
        n = max(1, round(flat_ / 1.1)) if abs(r.z - q.z) > .1 else 1
        for i in range(n):
            f, g = q.lerp(r, i / n), q.lerp(r, (i + 1) / n)
            z0, z1 = min(f.z, g.z) - .1, max(f.z, g.z) + H
            w.solid((abs(g.x - f.x), .08, z1 - z0), ((f.x + g.x) / 2, y, (z0 + z1) / 2), 0, METAL, 2)
    for q, o in ((p[0], -u), (p[-1], u)):
        w.tube([q + Z * H, q + o * .10 + Z * (H - .08), q + o * .13 + Z * .6, q + o * .05 + Z * .25], .042, 6, mat='plain', tint=RUBBER)


def boxed_beam(w, a, b, wide, high, tint):
    w.beam('steel', a, b, wide, high, tint=tint)


# ------------------------------------------------------------------ what customers do not see
def back_stairs(w):
    s = plan.BACK_STAIR
    x0, y0, x1, y1 = plan.STAIRS
    b = w.doors
    w.zone, w.room = BACK, .7
    top = LID
    bands = [(CURB + 1.4, 'plain', rgb('#7f9a86')), (CURB + 1.45, 'plain', DARK), (top, 'plaster', CREAM)]
    face(w, 'S', y1, x0, x1, CURB, bands)
    face(w, 'N', y0, x0, x1, CURB, bands, cuts(b, 'x', plan.GOODS[3]))
    face(w, 'E', x0, y0, y1, CURB, bands)
    face(w, 'W', x1, y0, y1, CURB, bands, cuts(b, 'y', WALL[1]))
    flat(w, box(*plan.STAIRS), CURB, True, 'concrete', GREY)
    flat(w, box(*plan.STAIRS), top, False, 'plaster', CREAM)
    b.yard.reveal(w, floor=CURB)
    threshold(w, b.yard, 'concrete', GREY)
    W, n = s['wide'], s['steps']
    for z, up in ((CURB, FIRST), (FIRST, SECOND)):
        half = (z + up) / 2
        flight(w, (s['up'], s['foot'], z), (s['up'], s['turn'], half), W, n, tint=GREY, closed=CURB if z == CURB else None, sides=(0, 1))
        flight(w, (s['on'], s['turn'], half), (s['on'], s['foot'], up), W, n, tint=GREY, sides=(0, 1))
        flat(w, box(x0, s['turn'], x1, y1), half, True, 'concrete', GREY)
        flat(w, box(x0, s['turn'], x1, y1), half - .2, False, 'plaster', CREAM)
        face(w, 'S', s['turn'], x0, x1, half - .2, [(half, 'plaster', CREAM)])
        w.floor((x1 - x0, y1 - s['turn']), ((x0 + x1) / 2, (s['turn'] + y1) / 2), half, thick=.2, kind=STONE)
        flat(w, box(x0, y0, x1, s['foot']), up, True, 'concrete', GREY)
        flat(w, box(x0, y0, x1, s['foot']), up - .3, False, 'plaster', CREAM)
        face(w, 'N', s['foot'], x0, x1, up - .3, [(up, 'plaster', CREAM)])
        w.floor((x1 - x0, s['foot'] - y0), ((x0 + x1) / 2, (y0 + s['foot']) / 2), up, thick=.3, kind=STONE)
        m = (s['up'] + s['on']) / 2
        for side_, za, zb in ((-.09, z, half), (.09, up, half)):
            w.rail([(m + side_, s['foot'], za), (m + side_, s['turn'], zb)], .95, 1.4, WINE, 'plain', solid=False)
        w.solid((.12, s['foot'] - s['turn'] if False else abs(s['turn'] - s['foot']), up - z + .9), (m, (s['foot'] + s['turn']) / 2, (z + up + .9) / 2), 0, METAL, 2)
    # The way down from the top floor is open: a rail along it.
    a, c = (x0 + .02, s['foot'], SECOND), (s['on'] - W / 2 - .02, s['foot'], SECOND)
    w.rail([a, c], .95, 1.2, WINE, 'plain', solid=False)
    w.solid((c[0] - a[0], .08, 1.0), ((a[0] + c[0]) / 2, s['foot'], SECOND + .5), 0, METAL, 2)
    for z, name in zip(FLOORS, ('floor0', 'floor1', 'floor2')):
        w.decal(name, .95, (x0 + .01, -100.9, z + 1.9), (1, 0, 0))


def goods(w):
    b = w.doors
    w.zone, w.room = BACK, .8
    top = FIRST - SLAB
    bands = [(CURB + 1.4, 'plain', rgb('#7f9a86')), (CURB + 1.45, 'plain', DARK), (top, 'plaster', CREAM)]
    lined(w, *plan.GOODS, CURB, top, bands, ('concrete', GREY), ('plaster', CREAM),
          {'W': cuts(b, 'y', HOUSE[0]), 'E': cuts(b, 'y', WALL[1]), 'N': cuts(b, 'x', plan.GOODS[3])})
    b.gate.reveal(w, floor=CURB)
    threshold(w, b.gate, 'concrete', GREY, kind=STONE)


def corner(w):
    """Three rooms, one over the other: husbands, complaints, and the manager."""
    b = w.doors
    for zone, z, top, bands, floor in (
            (GROUND, CURB, FIRST - SLAB, [(CURB + 1.05, 'panel', OAK), (CURB + 1.12, 'plain', GOLD), (FIRST - SLAB, 'paper', rgb('#8a7a52'))], ('carpet', rgb('#5b6b4a'))),
            (HOME, FIRST, SECOND - SLAB, [(FIRST + 1.1, 'plain', GREY), (SECOND - SLAB, 'plaster', rgb('#c9c7b4'))], ('planks', OAK)),
            (OFFICE, SECOND, LID, [(SECOND + 1.4, 'panel', rgb('#7a4a30')), (SECOND + 1.47, 'plain', GOLD), (LID, 'paper', WINE)], ('carpet', WINE))):
        w.zone, w.room = zone, .8
        lined(w, *plan.CORNER, z, top, bands, floor, ('plain', CREAM), {'E': cuts(b, 'y', WALL[1])})


def way_in(w):
    """Boards from the broken window down to the floor."""
    x, wide, sill, _ = plan.WINDOW
    y = HOUSE[1]
    w.zone, w.room = GROUND, .6
    for i in range(4):
        s = x - .62 + i * .42
        w.beam('planks', (s, y - .05, sill + .02), (s + .05, y + 1.55, CURB + .05), .36, .05, tint=rgb('#b98f62'))
    w.floor((1.6, 1.8), (x, y + .75), sill, CURB, 90)
    flat(w, box(x - wide / 2, y - .36, x + wide / 2, y), sill, True, 'planks', OAK)


# ------------------------------------------------------------------ what is solid
def solids(w):
    """What stops feet and shots between the rooms. The outer walls belong to the town."""
    b = w.doors
    t = WALL[1] - WALL[0]
    top = LID + .3
    lo, hi = plan.ALCOVE
    b.block(w, 'y', WALL[1], HOUSE[1], lo - .25, CURB, top, -t, 0, kind=STONE)
    b.block(w, 'y', WALL[1], hi + .25, HOUSE[3], CURB, top, -t, 0, kind=STONE)
    b.block(w, 'y', WALL[1], lo - .25, hi + .25, CURB, FIRST - SLAB, -t, 0, kind=STONE)
    x0, x1 = HOUSE[0], WALL[1]
    w.solid((x1 - x0, .25, top - CURB), ((x0 + x1) / 2, lo - .125, (top + CURB) / 2), 0, STONE)
    b.block(w, 'x', hi, x0, x1, CURB, top, 0, .25, kind=STONE)
    # Counter and window: nobody climbs through.
    for o in (b.counter, b.lookout):
        w.solid((.1, o.width, o.height), (WALL[0] + .15, o.at, o.sill + o.height / 2), 0, METAL, 4)
    # The ceiling round the eye of the dome.
    x, y = plan.MIDDLE
    e = plan.EYE - .3
    for r in ((x0, y + e, HOUSE[2], HOUSE[3]), (x0, HOUSE[1], HOUSE[2], y - e), (x0, y - e, x - e, y + e), (x + e, y - e, HOUSE[2], y + e)):
        w.solid((r[2] - r[0], r[3] - r[1], .5), ((r[0] + r[2]) / 2, (r[1] + r[3]) / 2, LID + .25), 0, STONE)


def shut():
    """The great door as long as it is closed: a box as in the list of the solid things (middle, half sizes, turn, surface, blocks)."""
    y, wide, high = plan.FRONT
    return {'galerie': [round(plan.SITE[2] - 1.66, 2), round(CURB + high / 2 + STREET, 2), -y, .12, high / 2 + .2, wide / 2 + .1, 0, METAL, 3]}


# ------------------------------------------------------------------ putting it together
def build(tex, mats, furnished=True):
    atlas = json.load(open(f'{tex}/store.json'))
    w = World(atlas, 41)
    w.trim = None
    w.fonts = os.path.join(os.path.dirname(os.path.abspath(tex)), 'fonts')
    w.doors = openings()
    d = Dressing(w, mats, tex)
    if furnished:
        import store_rooms as rooms
        rooms.kit(d)
    with w.at(0, 0, STREET):
        for part in (floors, walls, the_well, dome, moving_stairs, back_stairs, goods, corner, way_in, solids):
            part(w)
        if furnished:
            rooms.dress(d)
    w.flush()
    return w, d


def scene(s, d, sale=True):
    """Lamps for quick looks: those that are always on, those that wait for the sale, and a sky over the dome."""
    for rows, k in ((d.lamps, 14), (d.mains if sale else [], 24)):
        for x, z, y, col, power, reach in rows:
            o = bpy.data.objects.new('lamp', bpy.data.lights.new('lamp', 'POINT'))
            o.data.energy, o.data.shadow_soft_size = power * k, .25
            o.data.color = tuple((int(col[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5))
            o.location = (x, -y, z)
            s.collection.objects.link(o)
    o = bpy.data.objects.new('sky', bpy.data.lights.new('sky', 'AREA'))
    o.data.shape, o.data.size, o.data.energy, o.data.color = 'DISK', 12, 9000, (.75, .87, 1)
    o.location = (*plan.MIDDLE, STREET + plan.TOP - .8)
    s.collection.objects.link(o)


T = STREET
CAMERAS = {
    'door': ((-10.2, AXIS + 1.4, T + 1.8), (-24, AXIS - .4, T + 4.4), 15), 'dome': ((-24.8, AXIS - 2.6, T + 1.7), (-23.4, AXIS + 2, T + 14), 14), 'under': ((-29.6, AXIS + 4.0, T + FIRST + 1.8), (-20, AXIS - 3, T + 5.6), 14),
    'beds': ((-12.0, -94.4, T + SECOND + 1.9), (-26, -99.6, T + SECOND + .6), 15), 'top': ((-33.4, -101.5, T + SECOND + 1.9), (-22, -108.5, T + SECOND - 1.0), 14), 'emperor': ((-31.4, AXIS + 3.2, T + SECOND + 1.9), (-39, AXIS - .4, T + SECOND + 1.0), 16),
    'home': ((-10.2, -118.4, T + FIRST + 1.9), (-13, -100, T + FIRST + .9), 15), 'toys': ((-12.4, -117.0, T + FIRST + 1.9), (-30, -116.0, T + FIRST + .9), 15), 'china': ((-13.0, -97.6, T + FIRST + 1.9), (-32, -95.0, T + FIRST + .9), 15),
    'tv': ((-31.6, AXIS - 2.5, T + FIRST + 1.8), (-40, AXIS + .6, T + FIRST + 1.3), 16), 'office': ((-36.8, -118.8, T + SECOND + 1.8), (-39.6, -111.4, T + SECOND + 1.2), 16), 'complaints': ((-33.4, -113.4, T + FIRST + 1.8), (-39, -116.4, T + FIRST + 1.2), 16),
    'husbands': ((-33.2, -112.0, T + 1.8), (-39.4, -116.4, T + 1.0), 16), 'goods': ((-37.0, -103.2, T + 1.8), (-40.4, -108.0, T + 1.0), 15), 'stairs': ((-36.8, -102.0, T + 1.9), (-39.6, -95, T + 2.2), 15),
    'fashion': ((-11.4, -98.4, T + 1.8), (-30, -94.6, T + 1.2), 15), 'gents': ((-32.4, -114.2, T + 1.8), (-16, -118.4, T + 1.0), 15), 'perfume': ((-15.8, -112.6, T + 1.8), (-11.6, -100, T + 1.2), 15),
}


def main():
    tex, out = (os.path.abspath(p) for p in sys.argv[1:3])
    args = sys.argv[3:]
    bare = '--bare' in args
    args = [a for a in args if not a.startswith('--')]
    s = bl.reset()
    mats = materials(tex, 'store')
    w, d = build(tex, mats, not bare)
    n = len(w.parts)
    ob = merge(w.parts, mats)
    ob.name = 'store'
    names, rows = d.table()
    size = {k: sum(len(p.vertices) - 2 for p in d.kit[k].polygons) for k in names}
    print('parts', n, 'triangles', triangles(ob), 'boxes', len(w.boxes), 'cylinders', len(w.cyls), 'floors', len(w.floors), flush=True)
    print('kit', len(names), 'pieces', sum(size.values()), 'triangles;', len(rows), 'copies', sum(size[names[r[0]]] for r in rows), 'triangles', flush=True)
    write_json(f'{out}/store.json', {**w.solids(), 'pieces': names, 'boxes_of': d.frames(names), 'rows': rows, 'lamps': d.lamps, 'mains': d.mains, 'cases': d.cases, 'fires': d.fires, 'loose': d.loose, 'swaps': d.swaps,
                                     'shut': shut(), 'parts': plan.parts(), 'ways': plan.ways(), 'places': plan.places(), 'rooms': plan.rooms()})
    d.show()
    if not bare:
        bpy.ops.wm.save_as_mainfile(filepath=f'{out}/store.raw.blend', compress=False, relative_remap=False)
    if args:
        scene(s, d, '--dark' not in sys.argv)
        for name in (args[1:] or CAMERAS):
            loc, tgt, lens = CAMERAS[name]
            bl.camera(s, loc, tgt, lens)
            bl.render(s, args[0].replace('.jpg', f'_{name}.jpg'), 800, 600, 12)


if __name__ == '__main__':
    main()
