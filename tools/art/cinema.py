"""The cinema LUX from inside: lobby with two stairs and a gallery, stalls and balcony, the booth, and what is behind the screen.

    python -I cinema.py <texture folder> <work folder> [preview.jpg [camera ...]]

Writes cinema.raw.blend (the shell, with two uv sets, tints and zones) and cinema.json (solids, furniture, lamps, cases).
Its outside belongs to the town (town_big.cinema). Where things are stands in cinema_plan.py; heights count from the street.
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import bpy
import shapely
from mathutils import Vector
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

import bl
import cinema_plan as plan
from build import METAL, STONE, WOOD, World, materials, merge, rgb, triangles, write_json
from cinema_plan import AXIS, CURB, DAIS, FRONT, HIGH, LID, LOFT, NORTHERN, REAR, ROOF, SOUTHERN, STREET, UP, WALK, mirror
from dressing import Dressing
from hotel_inside import flight
from powerhouse import cuts, face, flat, lined, threshold
from rooms import Building, Z, polys, quad, sheet, strip

LOBBY, HALL, BOOTH, STAGE, NORTH, SOUTH, PASSAGE = range(1, 8)
CREAM, GOLD, WINE, TEAL, NIGHT, STRAW = map(rgb, ('#efe4c8', '#d2a44a', '#7c2f35', '#2f6a70', '#1d2440', '#e3cc98'))
VELVET, DARK, OAK, SAGE, MIST = map(rgb, ('#8a2630', '#2a2522', '#7a5138', '#9db09a', '#c9c2b0'))
STARS, DOOR_WOOD = rgb('#fff2cc'), ('plain', rgb('#5d2a2a'))


def openings():
    """All doors and windows between the parts, in the axes of the town."""
    b = Building(1, 1)
    d = b.door
    walls = dict(jamb=DOOR_WOOD)
    b.street = [d('y', plan.HOUSE[2], y, CURB, 1.7, 2.5, d0=0, d1=.3, **walls) for y in plan.STREET_DOORS]
    b.stalls = [d('y', plan.WALL[1], y, HIGH, 2.4, 2.5, d0=-.3, d1=0, **walls) for y in plan.STALL_DOORS]
    b.balcony = [d('y', plan.WALL[1], y, UP, 1.6, 2.3, d0=-.3, d1=0, **walls) for y in plan.BALCONY_DOORS]
    b.windows = [d('y', plan.WALL[1], y, plan.SILL, wide, plan.HEAD - plan.SILL, d0=-.3, d1=0, jamb=('plain', DARK), walk=99) for y, wide in plan.WINDOWS]
    b.stage = [d('y', plan.PROSCENIUM[1], y, CURB, 1.4, 2.3, d0=-.3, d1=0, jamb=('plain', DARK)) for y in plan.STAGE_DOORS]
    b.exit = d('x', NORTHERN, plan.EXIT, CURB, 1.6, 2.4, d0=0, d1=.3, **walls)
    b.wash = d('x', NORTHERN, plan.SIDE_DOOR, HIGH, 1.3, 2.2, d0=0, d1=.3, **walls)
    b.cloaks = d('x', SOUTHERN, plan.SIDE_DOOR, HIGH, 1.3, 2.2, d0=-.3, d1=0, **walls)
    b.booth = d('x', plan.CABIN[3], plan.SIDE_DOOR, UP, 1.1, 2.2, d0=-.12, d1=0, jamb=('plain', SAGE))
    b.star = d('y', plan.STAR[0], plan.STAR_DOOR, CURB, 1.1, 2.2, d0=-.3, d1=0, jamb=('plain', DARK))
    return b


def boxed(w, mat, a, b, tint=None, solid=False, **k):
    """A box from one corner to the other."""
    a, b = Vector(a), Vector(b)
    size = [abs(q - p) for p, q in zip(a, b)]
    return w.b(mat, size, (a + b) / 2, tint=tint, bevel=k.pop('bevel', 0), solid=solid, **k)


def balustrade(w, a, b, h=.95, thick=.12, mat=('plain', CREAM), top=GOLD):
    """A closed parapet with a brass rail, level or climbing; a and b are its feet."""
    a, b = Vector(a), Vector(b)
    d = b - a
    flat_ = Vector((d.x, d.y, 0))
    L = flat_.length
    u = flat_ / L
    n = Vector((-u.y, u.x, 0)) * thick / 2
    old, w.room = w.room, .7
    foot = Z * (.24 if abs(d.z) > .1 else 0)        # On stairs it reaches down behind the steps.
    for s in (-1, 1):
        q = (a + n * s - foot, b + n * s - foot, b + n * s + Z * h, a + n * s + Z * h)
        quad(w, *(q if s < 0 else q[::-1]), *mat)
        for k in (.30, .62):        # Two fine lines all the way along.
            w.beam('plain', a + n * s * 1.06 + Z * h * k, b + n * s * 1.06 + Z * h * k, .012, .03, tint=top)
    for p, s in ((a, -1), (b, 1)):
        q = (p - n, p + n, p + n + Z * h, p - n + Z * h)
        quad(w, *(q if s > 0 else q[::-1]), *mat)
    w.beam('plain', a + Z * (h + .03), b + Z * (h + .03), thick + .05, .07, tint=top)
    w.room = old
    k = max(1, round(L / 1.2)) if abs(d.z) > .1 else 1
    yaw = math.degrees(math.atan2(u.y, u.x))
    for i in range(k):
        p, q = a.lerp(b, i / k), a.lerp(b, (i + 1) / k)
        z0, z1 = min(p.z, q.z), max(p.z, q.z) + h
        w.solid((L / k, thick, z1 - z0), ((p.x + q.x) / 2, (p.y + q.y) / 2, (z0 + z1) / 2), yaw, STONE)


def lamps_along(w, a, b, gap, size, out, dead=.08, seed=1):
    """Bulbs in a row on a wall that looks along `out`."""
    a, b, out = Vector(a), Vector(b), Vector(out)
    n = max(1, round((b - a).length / gap))
    rng = random.Random(seed)
    for i in range(n + 1):
        p = a.lerp(b, i / n)
        w.b('lamp' if rng.random() > dead else 'plain', [size if abs(c) < .5 else size * .7 for c in out], p + out * size * .3, tint=rgb('#ffd9a0'), bevel=0, solid=False)


# ------------------------------------------------------------------ the lobby
def lobby(w):
    b = w.doors
    w.zone, w.room = LOBBY, 1.0
    x0, y0, x1, y1 = plan.HOUSE
    niche = box(x0, AXIS - 4, DAIS, AXIS + 4)
    low = unary_union([box(DAIS, y0, x1, y1), niche])
    # The sun rises between the doors.
    c = Vector((x1 + .4, AXIS))
    left = low
    for r, tint in ((1.1, GOLD), (1.3, CREAM)):
        ring = shapely.Point(c.x, c.y).buffer(r, 24)
        flat(w, left.intersection(ring), CURB, True, 'marble', tint)
        left = left.difference(ring)
    n = 22
    for i in range(n):
        a0, a1 = math.pi / 2 + math.pi * i / n, math.pi / 2 + math.pi * (i + 1) / n
        ray = Polygon([(c.x, c.y), (c.x + 30 * math.cos(a0), c.y + 30 * math.sin(a0)), (c.x + 30 * math.cos(a1), c.y + 30 * math.sin(a1))])
        flat(w, left.intersection(ray), CURB, True, 'marble', (WINE, CREAM, TEAL, CREAM)[i % 4])
    for s0, s1 in ((AXIS + 4, y1), (y0, AXIS - 4)):
        flat(w, box(x0, s0, DAIS, s1), HIGH, True, 'carpet', VELVET)
        w.floor((DAIS - x0, s1 - s0), ((x0 + DAIS) / 2, (s0 + s1) / 2), HIGH, kind=STONE)
        flat(w, box(DAIS - .06, s0, DAIS + .03, s1), HIGH + .012, True, 'plain', GOLD)
    face(w, 'E', DAIS, AXIS + 4, y1, CURB, [(HIGH, 'marble', WINE)])
    face(w, 'E', DAIS, y0, AXIS - 4, CURB, [(HIGH, 'marble', WINE)])
    face(w, 'S', AXIS + 4, x0, DAIS, CURB, [(HIGH, 'marble', WINE)])
    face(w, 'N', AXIS - 4, x0, DAIS, CURB, [(HIGH, 'marble', WINE)])
    w.floor((x1 - x0 + .6, y1 - y0), ((x0 + x1) / 2 + .15, (y0 + y1) / 2), CURB, kind=STONE)
    for y in plan.STALL_DOORS:
        flight(w, (plan.STEPS[1], y, CURB), (plan.STEPS[0], y, HIGH), 3.2, 5, tint=CREAM, closed=CURB, storey=False)
    # Walls: dark marble, a line of brass, plaster.
    wall = lambda z: [(z + 1.15, 'marble', WINE), (z + 1.21, 'plain', GOLD), (LID, 'paper', STRAW)]
    under = lambda z: [(z + 1.15, 'marble', WINE), (z + 1.21, 'plain', GOLD), (UP - .3, 'paper', STRAW)]
    face(w, 'W', x1, y0, y1, CURB, wall(CURB), cuts(b, 'y', x1))
    face(w, 'S', y1, x0, x1, CURB, wall(HIGH), cuts(b, 'x', y1))
    face(w, 'N', y0, x0, x1, CURB, wall(HIGH), cuts(b, 'x', y0))
    face(w, 'E', x0, y0, y1, CURB, under(HIGH), cuts(b, 'y', x0))
    face(w, 'E', x0, y0, y1, UP, [(UP + 1.15, 'panel', OAK), (LID, 'paper', STRAW)], unary_union([cuts(b, 'y', x0), box(plan.CABIN[1], UP, plan.CABIN[3], LID)]))
    for o in b.stalls + b.balcony:
        o.reveal(w, floor=o.sill)
        threshold(w, o, 'carpet', VELVET)
        frame(w, o, 'E', plan.WALL[1])
    for o in b.street:
        o.reveal(w, floor=o.sill)
        threshold(w, o, 'marble', CREAM)
        frame(w, o, 'W', x1)
    for o, k, line in ((b.wash, 'S', y1), (b.cloaks, 'N', y0)):
        o.reveal(w, floor=o.sill)
        threshold(w, o, 'marble', CREAM, kind=STONE)
        frame(w, o, k, line)
    # The ceiling: three rings, each one step deeper, with light behind their edges.
    lid = box(x0, y0, x1, y1).difference(box(*plan.CABIN))
    m = ((DAIS + x1) / 2 + .7, AXIS)
    for i, (r, z, hole) in enumerate(((2.45, LID - .30, 1.85), (1.85, LID - .15, 1.2), (1.2, LID, 0))):
        out = shapely.Point(*m).buffer(r, 24)
        flat(w, out.difference(shapely.Point(*m).buffer(hole, 24)) if hole else out, z, False, 'plain', CREAM)
        q = [(*p, z - .15 if i else z) for p in shapely.geometry.polygon.orient(out).exterior.coords]
        if i:
            strip(w, q, Z * .15, 'lamp', rgb('#ffdcae'), inside=(*m, z))
        else:
            strip(w, q, Z * .30, 'plain', CREAM, inside=(m[0] + 99, m[1], z))
    flat(w, lid.difference(shapely.Point(*m).buffer(2.45, 24)), LID, False, 'plain', CREAM)
    w.solid((x1 - x0 + .6, y1 - y0, .5), ((x0 + x1) / 2, AXIS, LID + .25), 0, STONE)
    for s in (0, 1):
        staircase(w, s)
    gallery(w)
    cabin(w)


def frame(w, o, side, line, tint=GOLD, t=.10, d=.05):
    """Brass round an opening, on the side of the wall that looks to `side`."""
    n = {'N': (0, 1), 'S': (0, -1), 'E': (1, 0), 'W': (-1, 0)}[side]
    a, b, z0, z1 = o.at - o.width / 2, o.at + o.width / 2, o.sill, o.sill + o.height
    for p, q, r, s in ((a - t, a, z0, z1 + t), (b, b + t, z0, z1 + t), (a, b, z1, z1 + t)):
        if side in 'NS':
            boxed(w, 'plain', (p, line, r), (q, line + n[1] * d, s), tint)
        else:
            boxed(w, 'plain', (line, p, r), (line + n[0] * d, q, s), tint)


def staircase(w, south):
    """Along the front, a turn, and on along the side wall up to the gallery."""
    s = plan.STAIR
    Y = mirror if south else (lambda y: y)
    x1, y1 = plan.HOUSE[2], NORTHERN
    m, e = x1 - s['wide'] / 2, (s['turn'] + y1) / 2
    land = s['land']
    flight(w, (m, Y(s['foot']), CURB), (m, Y(s['turn']), land), s['wide'], 16, tint=CREAM, closed=CURB, storey=False, sides=(1, 1))
    flight(w, (s['edge'], Y(e), land), (DAIS, Y(e), UP), s['wide'], 13, tint=CREAM, closed=CURB, storey=False, sides=(1, 1))
    lo, hi = sorted((Y(s['turn']), Y(y1)))
    flat(w, box(s['edge'], lo, x1, hi), land, True, 'concrete', CREAM)
    w.floor((s['wide'], hi - lo), (m, (lo + hi) / 2), land, kind=STONE)
    # A carpet with brass rods would be too much for anybody's feet: red down the middle has to do.
    for a, b, k in (((m, Y(s['foot']), CURB), (m, Y(s['turn']), land), 16), ((s['edge'], Y(e), land), (DAIS, Y(e), UP), 13)):
        runner(w, a, b, 1.3, k)
    flat(w, box(m - .65, min(Y(s['turn']), Y(e + .65)), m + .65, max(Y(s['turn']), Y(e + .65))), land + .008, True, 'carpet', VELVET)
    flat(w, box(s['edge'], min(Y(e - .65), Y(e + .65)), m - .65, max(Y(e - .65), Y(e + .65))), land + .008, True, 'carpet', VELVET)
    inner = s['edge'] + .06
    balustrade(w, (inner, Y(s['foot']), CURB), (inner, Y(s['turn'] + .06), land))
    balustrade(w, (inner, Y(s['turn'] + .06), land), (DAIS, Y(s['turn'] + .06), UP))
    # Where one goes up stands a lamp.
    boxed(w, 'marble', (inner - .19, Y(s['foot'] - .30) - .19, CURB), (inner + .19, Y(s['foot'] - .30) + .19, CURB + 1.15), WINE)
    boxed(w, 'plain', (inner - .23, Y(s['foot'] - .30) - .23, CURB + 1.15), (inner + .23, Y(s['foot'] - .30) + .23, CURB + 1.21), GOLD)
    w.solid((.4, .4, 1.2), (inner, Y(s['foot'] - .30), CURB + .6), 0, STONE)


def runner(w, a, b, width, n):
    """A carpet on stairs from a up to b."""
    a, b = Vector(a), Vector(b)
    d = Vector((b.x - a.x, b.y - a.y, 0))
    run, up = d / n, (b.z - a.z) / n
    u = d.normalized()
    h = Vector((-u.y, u.x, 0)) * width / 2
    P = lambda i, k: a + run * i + Z * up * k
    for i in range(n):
        f, g = -u * .007, Z * .008
        quad(w, P(i, i) + h + f, P(i, i) - h + f, P(i, i + 1) - h + f + g, P(i, i + 1) + h + f + g, 'carpet', tuple(c * .85 for c in VELVET))
        quad(w, P(i, i + 1) + h + f + g, P(i, i + 1) - h + f + g, P(i + 1, i + 1) - h + f + g, P(i + 1, i + 1) + h + f + g, 'carpet', VELVET)


def gallery(w):
    """Over the high part of the lobby, left and right of the booth."""
    x0 = plan.HOUSE[0]
    for s0, s1 in ((plan.CABIN[3], NORTHERN), (SOUTHERN, plan.CABIN[1])):
        r = box(x0, s0, DAIS, s1)
        flat(w, r, UP, True, 'carpet', VELVET)
        flat(w, r, UP - .3, False, 'plain', CREAM)
        w.floor((DAIS - x0 + .3, s1 - s0), ((x0 - .3 + DAIS) / 2, (s0 + s1) / 2), UP, thick=.3, kind=WOOD)
    flat(w, box(x0, plan.CABIN[1], DAIS, plan.CABIN[3]), UP - .3, False, 'plain', CREAM)
    for s0, s1 in ((plan.CABIN[3], plan.STAIR['turn']), (mirror(plan.STAIR['turn']), plan.CABIN[1])):
        boxed(w, 'plain', (DAIS, s0, UP - .34), (DAIS + .05, s1, UP + .02), GOLD)
        balustrade(w, (DAIS - .06, s0, UP), (DAIS - .06, s1, UP))
        lamps_along(w, (DAIS + .05, s0 + .3, UP - .16), (DAIS + .05, s1 - .3, UP - .16), .36, .09, (1, 0, 0), seed=int(-s0))


def cabin(w):
    """The booth from outside: it hangs over the counter like the cabin of a ship."""
    x0, y0, x1, y1 = plan.CABIN
    low = UP - .46
    b = w.doors
    w.room = 1.0
    face(w, 'E', x1, y0, y1, low, [(UP + .3, 'plain', WINE), (UP + .36, 'plain', GOLD), (UP + 2.6, 'plain', CREAM), (UP + 2.66, 'plain', GOLD), (LID, 'plain', CREAM)])
    for side, line in (('N', y1), ('S', y0)):
        hole = cuts(b, 'x', y1) if side == 'N' else None
        face(w, side, line, x0, DAIS, UP, [(UP + .3, 'plain', WINE), (UP + .36, 'plain', GOLD), (LID, 'plain', CREAM)], hole)
        face(w, side, line, DAIS, x1, low, [(UP + .3, 'plain', WINE), (UP + .36, 'plain', GOLD), (LID, 'plain', CREAM)], hole)
    flat(w, box(DAIS, y0, x1, y1), low, False, 'plain', CREAM)
    face(w, 'W', DAIS, y0, y1, low, [(UP - .3, 'plain', CREAM)])
    for i in range(4):
        z = UP + .75 + i * .12
        boxed(w, 'plain', (x1, y0 - .02, z), (x1 + .035, y0 + 1.5, z + .04), GOLD)
        boxed(w, 'plain', (x1, y1 - 1.5, z), (x1 + .035, y1 + .02, z + .04), GOLD)
    w.decal('lux', 3.0, (x1 + .01, AXIS, UP + 1.62), (1, 0, 0))
    lamps_along(w, (x1, y0 + .25, UP + .16), (x1, y1 - .25, UP + .16), .32, .10, (1, 0, 0), seed=5)
    lamps_along(w, (x1, y0 + .25, UP + 2.63), (x1, y1 - .25, UP + 2.63), .32, .10, (1, 0, 0), seed=6)
    for i in range(3):
        for k in range(9):
            w.b('lamp' if (i * 9 + k) % 7 else 'plain', (.16, .16, .05), (DAIS + .25 + i * .36, AXIS - 2.9 + k * .725, low - .02), tint=rgb('#ffdcae'), bevel=0, solid=False)
    b.booth.reveal(w, floor=UP)
    frame(w, b.booth, 'N', y1, SAGE)
    # Solid: floor and walls; the door stays open.
    w.floor((x1 - x0 + .3, y1 - y0), ((x0 - .3 + x1) / 2, AXIS), UP, thick=.46, kind=WOOD)
    b.block(w, 'x', y1, x0, x1, UP, LID, -.12, 0, kind=WOOD)
    w.solid((x1 - x0, .12, LID - UP), ((x0 + x1) / 2, y0 + .06, (LID + UP) / 2), 0, WOOD)
    w.solid((.12, y1 - y0, LID - UP), (x1 - .06, AXIS, (LID + UP) / 2), 0, WOOD)


def booth(w):
    w.zone, w.room = BOOTH, 1.0
    b = w.doors
    x0, y0, x1, y1 = plan.CABIN
    t, top = .12, UP + 2.8
    lined(w, x0, y0 + t, x1 - t, y1 - t, UP, top, [(UP + 1.1, 'plain', SAGE), (top, 'plain', MIST)], ('planks', rgb('#8d7a68')), ('plain', MIST), {'N': cuts(b, 'x', y1), 'W': cuts(b, 'y', x0)})
    for o in b.windows:
        o.reveal(w)
    threshold(w, b.booth, 'planks', rgb('#8d7a68'))


# ------------------------------------------------------------------ the hall
def slope(w, y0, y1, mat, tint, x0=plan.STALLS[0], x1=plan.STALLS[2]):
    """The floor of the stalls between two lines."""
    xs = [x0] + [x for x in (FRONT, REAR) if x0 < x < x1] + [x1]
    for a, b in zip(xs, xs[1:]):
        quad(w, (a, y0, plan.rise(a)), (b, y0, plan.rise(b)), (b, y1, plan.rise(b)), (a, y1, plan.rise(a)), mat, tint)


def hall(w):
    b = w.doors
    w.zone, w.room = HALL, 1.0
    x0, y0, x1, y1 = plan.STALLS
    aisle, seat = ('carpet', VELVET), ('planks', rgb('#5e4a3e'))
    lines = [y0, AXIS - 9.9, AXIS - 6.3, AXIS - 4.7]
    lines += [mirror(y) for y in lines[::-1]]
    for i, (a, c) in enumerate(zip(lines, lines[1:])):
        slope(w, a, c, *(seat if i in (1, 3, 5) else aisle), x0=FRONT, x1=REAR)
    slope(w, y0, y1, *aisle, x1=FRONT)
    slope(w, y0, y1, *aisle, x0=REAR)
    w.floor((REAR - FRONT, y1 - y0), ((REAR + FRONT) / 2, AXIS), CURB, HIGH, kind=WOOD)
    w.floor((FRONT - x0 + .3, y1 - y0), ((FRONT + x0 - .3) / 2, AXIS), CURB, kind=WOOD)
    w.floor((x1 - REAR + .3, y1 - y0), ((x1 + .3 + REAR) / 2, AXIS), HIGH, kind=WOOD)
    # Walls: wood below, velvet above, pilasters of plaster and brass between.
    bands = [(2.3, 'panel', rgb('#8a5f48')), (2.38, 'plain', GOLD), (ROOF, 'paper', rgb('#93303a'))]
    face(w, 'S', y1, x0, x1, CURB, bands, cuts(b, 'x', y1))
    face(w, 'N', y0, x0, x1, CURB, bands, None)
    face(w, 'W', x1, y0, y1, CURB, [(2.3, 'panel', rgb('#8a5f48')), (2.38, 'plain', GOLD), (ROOF, 'plaster', tuple(c * .8 for c in WINE))], cuts(b, 'y', plan.WALL[1]))
    proscenium(w)
    w.room = .7
    for x in (x0 + 1.9, x0 + 4.9, x0 + 7.9):
        for line, n in ((y0, 1), (y1, -1)):
            if n < 0 and abs(x - plan.EXIT) < 1.2:
                continue
            boxed(w, 'plaster', (x - .34, line, CURB), (x + .34, line + n * .22, ROOF - .9), CREAM)
            for s in (-1, 0, 1):
                boxed(w, 'plain', (x + s * .2 - .025, line + n * .22, 1.2), (x + s * .2 + .025, line + n * .25, ROOF - 1.2), GOLD)
            boxed(w, 'plaster', (x - .46, line, ROOF - .9), (x + .46, line + n * .34, ROOF - .62), CREAM)
    w.room = 1.0
    for o, k, line in ((b.exit, 'S', y1),):
        o.reveal(w, floor=CURB)
        threshold(w, o, *aisle, kind=WOOD)
        frame(w, o, k, line)
    for o in b.stalls + b.balcony:
        frame(w, o, 'W', x1)
    sky(w)
    balcony(w)
    w.solid((x1 - x0 + .6, y1 - y0, .5), ((x0 + x1) / 2, AXIS, ROOF + .25), 0, STONE)


def proscenium(w):
    """The golden frame of the screen, in three steps, and the wall round it."""
    b = w.doors
    x0, y0, y1 = plan.STALLS[0], SOUTHERN, NORTHERN
    s0, z0, s1, z1 = plan.SCREEN
    wide, high = 7.15, 7.75
    hole = box(AXIS - wide, CURB, AXIS + wide, high)
    face(w, 'E', x0, y0, y1, CURB, [(2.3, 'panel', rgb('#8a5f48')), (2.38, 'plain', GOLD), (ROOF, 'plaster', tuple(c * .8 for c in WINE))], unary_union([hole, cuts(b, 'y', x0)]))
    for o in b.stage:
        o.reveal(w, floor=CURB)
        threshold(w, o, 'planks', rgb('#5e4a3e'))
        frame(w, o, 'E', x0)
    for i, (t, d, mat, tint) in enumerate(((.34, .42, 'plain', CREAM), (.24, .27, 'plain', GOLD), (.34, .13, 'plain', CREAM))):
        k = wide + sum(q[0] for q in ((.34,), (.24,), (.34,))[i + 1:]) - .4
        top = high + sum(q[0] for q in ((.34,), (.24,), (.34,))[i + 1:]) - .4
        for s in (-1, 1):
            boxed(w, mat, (x0 - .3, AXIS + s * k, CURB), (x0 + d, AXIS + s * (k + t), top + t), tint)
        boxed(w, mat, (x0 - .3, AXIS - k, top), (x0 + d, AXIS + k, top + t), tint)
    for s in (-1, 1):
        w.decal('fan', 2.7, (x0, AXIS + s * 9.75, 5.0), (1, 0, 0))
        w.decal('star', .9, (x0 + .01, AXIS + s * 9.75, 7.4), (1, 0, 0))
    # Black cloth round the screen, on the line where it hangs.
    x = plan.SHEET - .02
    for a, c, e, f in ((AXIS - 7.4, s0, CURB, high + .4), (s1, AXIS + 7.4, CURB, high + .4), (s0, s1, CURB, z0), (s0, s1, z1, high + .4)):
        quad(w, (x, a, e), (x, c, e), (x, c, f), (x, a, f), 'plain', rgb('#15130f'))
        quad(w, (x - .03, c, e), (x - .03, a, e), (x - .03, a, f), (x - .03, c, f), 'plain', rgb('#2b2620'))
    for a, c in ((AXIS - 7.4, s0), (s1, AXIS + 7.4)):
        w.solid((.08, c - a, high), (x, (a + c) / 2, CURB + high / 2), 0, WOOD, 7)
    w.solid((.08, s1 - s0, z0 - CURB), (x, AXIS, (z0 + CURB) / 2), 0, WOOD, 7)
    w.solid((.06, s1 - s0, z1 - z0), (x, AXIS, (z0 + z1) / 2), 0, WOOD, 6)
    w.solid((.08, 14.8, high + .4 - z1), (x, AXIS, (z1 + high + .4) / 2), 0, WOOD, 4)
    # The wall itself, with its holes.
    for a, c in ((y0, AXIS - wide), (AXIS + wide, y1)):
        b.block(w, 'y', x0, a, c, CURB, ROOF, -.3, 0, kind=STONE)
    w.solid((.3, 2 * wide, ROOF - high), (x0 - .15, AXIS, (ROOF + high) / 2), 0, STONE)


def sky(w):
    """The ceiling is a night in June."""
    x0, y0, x1, y1 = plan.STALLS
    flat(w, box(x0, y0, x1, y1), ROOF, False, 'plain', NIGHT)
    rng = random.Random(8)
    for i in range(230):
        x, y = rng.uniform(x0 + 1.0, x1 - .3), rng.uniform(y0 + 1.2, y1 - 1.2)
        k = rng.choice((.018, .024, .024, .04))
        a = rng.uniform(0, 1.5)
        p = [(x + k * math.cos(a + q * math.pi / 2), y + k * math.sin(a + q * math.pi / 2), ROOF - .006) for q in range(4)]
        w.flat(p[::-1], [(0, 1, 2, 3)], [(0, 0)] * 4, 'lamp', STARS)
    # Two steps along the walls that hide the light of the house.
    w.room = .8
    for k, (d, z) in enumerate(((1.1, ROOF - .45), (.62, ROOF - .85))):
        for line, n in ((y0, 1), (y1, -1)):
            boxed(w, 'plaster', (x0, line, z), (x1, line + n * d, z + .16), CREAM)
            boxed(w, 'plain', (x0, line + n * d, z - .03), (x1, line + n * (d + .04), z + .22), GOLD)
            boxed(w, 'mains', (x0 + .3, line + n * (d - .24), z + .17), (x1 - .3, line + n * (d - .14), z + .20), rgb('#ffcf90'))
    w.room = 1.0


def balcony(w):
    """Three steps over the back of the stalls."""
    x1 = plan.WALL[0]
    y0, y1 = SOUTHERN, NORTHERN
    old = x1
    steps = [(x, z) for x, z in plan.ROWS] + [(plan.BALCONY, WALK)]
    carpet = ('carpet', VELVET)
    for i, (x, z) in enumerate(steps):
        flat(w, box(x, y0, old, y1), z, True, *carpet)
        w.floor((old - x + (.3 if i == 0 else 0), y1 - y0), ((old + (.3 if i == 0 else 0) + x) / 2, AXIS), z, thick=.35, kind=WOOD)
        if i:
            face(w, 'W', old, y0, y1, z, [(steps[i - 1][1], *carpet)])
        old = x
    # From below: smooth, with lamps in it.
    a, c = (plan.BALCONY, WALK - .4), (x1, UP - .55)
    quad(w, (a[0], y0, a[1]), (a[0], y1, a[1]), (c[0], y1, c[1]), (c[0], y0, c[1]), 'plain', CREAM)
    for x, y in ((x, y) for x in (-39.2, -41.0) for y in (AXIS - 9, AXIS - 5.4, AXIS - 1.8, AXIS + 1.8, AXIS + 5.4, AXIS + 9)):
        z = a[1] + (c[1] - a[1]) * (x - a[0]) / (c[0] - a[0])
        w.b('mains', (.24, .24, .05), (x, y, z - .03), tint=rgb('#ffcf90'), bevel=0, solid=False)
    # The front, in three curves that are none.
    x = plan.BALCONY
    top = WALK + .92
    for d, z0, z1, mat, tint in ((0, WALK - .42, top, 'plain', CREAM), (.05, WALK - .1, WALK + .02, 'plain', GOLD), (.05, WALK + .24, WALK + .30, 'plain', GOLD), (.05, WALK + .40, WALK + .46, 'plain', GOLD)):
        boxed(w, mat, (x - .10 - d, y0, z0), (x if d == 0 else x - .10, y1, z1), tint)
    boxed(w, 'carpet', (x - .15, y0, top), (x + .05, y1, top + .09), VELVET)
    w.solid((.16, y1 - y0, top + .09 - WALK + .4), (x - .05, AXIS, (top + .09 + WALK - .4) / 2), 0, WOOD)
    for k in range(7):
        w.decal('star', .34, (x - .10, AXIS - 9.6 + k * 3.2, WALK + .68), (-1, 0, 0))


# ------------------------------------------------------------------ behind the screen
def stage(w):
    b = w.doors
    w.zone, w.room = STAGE, .7
    x0, y0, x1, y1 = plan.BACK
    black, boards = ('plaster', rgb('#4a423c')), ('planks', rgb('#7d6552'))
    wide = 7.15
    hole = unary_union([box(AXIS - wide, CURB, AXIS + wide, 7.75), cuts(b, 'y', plan.PROSCENIUM[1])])
    alley = box(plan.ALLEY[0], CURB, plan.ALLEY[2], 3.0)
    lined(w, x0, y0, x1, y1, CURB, LOFT, [(1.4, 'brick', rgb('#8d6a5a')), (LOFT, 'brick', rgb('#7b5d50'))], boards, ('planks', rgb('#5a4a40')), {'E': hole, 'S': alley})
    w.floor((x1 - x0, y1 - y0), ((x0 + x1) / 2, AXIS), CURB, kind=WOOD)
    # A bridge for whoever has to reach the ropes.
    for y in (AXIS - 8.6, AXIS + 8.6):
        boxed(w, 'planks', (x0, y - .5, 6.0), (x1, y + .5, 6.08), rgb('#8a7260'))
        for s in (-1, 1):
            w.beam('plain', (x0, y + s * .48, 6.95), (x1, y + s * .48, 6.95), .05, tint=DARK)
            for i in range(4):
                w.beam('plain', (x0 + .3 + i * 1.4, y + s * .48, 6.0), (x0 + .3 + i * 1.4, y + s * .48, 6.95), .05, tint=DARK)
    for i in range(9):
        y = AXIS - 6.6 + i * 1.65
        w.beam('plain', (x0 + 1.2, y, 7.9), (x1 - .4, y, 7.9), .07, tint=DARK)
    # The way out to Fondue Lane, and the star's room beside it.
    w.room = .8
    grey = [(1.5, 'glaze', rgb('#6f8a80')), (2.95, 'plaster', MIST)]
    r = plan.ALLEY
    door = box(plan.STAGE_EXIT - .75, CURB, plan.STAGE_EXIT + .75, CURB + 2.3)
    lined(w, r[0], r[1], r[2], r[3], CURB, 2.95, grey, ('concrete', MIST), ('plaster', MIST),
          {'S': door, 'N': box(r[0], CURB, r[2], 2.95), 'E': cuts(b, 'y', plan.STAR[0])})
    w.floor((r[2] - r[0], r[3] - r[1] + .5), ((r[0] + r[2]) / 2, (r[1] + r[3]) / 2 - .2), CURB, kind=STONE)
    b.star.reveal(w, floor=CURB)
    threshold(w, b.star, 'parquet', None, kind=WOOD)
    r = plan.STAR
    rose = [(1.1, 'panel', CREAM), (2.95, 'paper', rgb('#d8a0a0'))]
    lined(w, *r[:3], r[3], CURB, 2.95, rose, ('carpet', rgb('#8d5a6a')), ('plaster', CREAM), {'W': cuts(b, 'y', r[0])})
    w.floor((r[2] - r[0], r[3] - r[1]), ((r[0] + r[2]) / 2, (r[1] + r[3]) / 2), CURB, kind=WOOD)


def sides_(w):
    """The narrow rooms along both sides."""
    b = w.doors
    top = HIGH + 2.75
    w.zone, w.room = NORTH, .9
    r = plan.WASH
    tiled = [(HIGH + 1.6, 'glaze', rgb('#8fb0a8')), (HIGH + 1.68, 'glaze', WINE), (top, 'plaster', CREAM)]
    lined(w, *r, HIGH, top, tiled, ('glaze', rgb('#cfc6b4')), ('plaster', CREAM), {'S': cuts(b, 'x', NORTHERN)})
    w.floor((r[2] - r[0], r[3] - r[1]), ((r[0] + r[2]) / 2, (r[1] + r[3]) / 2), HIGH, kind=STONE)
    w.zone = SOUTH
    r = plan.CLOAKS
    lined(w, *r, HIGH, top, [(HIGH + 1.1, 'panel', rgb('#9a6c50')), (top, 'paper', rgb('#c9b27a'))], ('parquet', None), ('plaster', CREAM), {'N': cuts(b, 'x', SOUTHERN)})
    w.floor((r[2] - r[0], r[3] - r[1]), ((r[0] + r[2]) / 2, (r[1] + r[3]) / 2), HIGH, kind=WOOD)
    w.zone = PASSAGE
    r = plan.EXITS
    door = box(plan.OUTER_EXIT - .75, CURB, plan.OUTER_EXIT + .75, CURB + 2.3)
    lined(w, *r, CURB, 2.9, [(1.5, 'glaze', rgb('#6f8a80')), (2.9, 'plaster', MIST)], ('concrete', MIST), ('plaster', MIST), {'S': cuts(b, 'x', NORTHERN), 'N': door})
    w.floor((r[2] - r[0], r[3] - r[1] + .5), ((r[0] + r[2]) / 2, (r[1] + r[3]) / 2 + .2), CURB, kind=STONE)


def walls(w):
    """What stops feet and shots between the rooms. The outer walls belong to the town."""
    b = w.doors
    x0, x1 = plan.BACK[0], plan.HOUSE[2]
    top = ROOF + .2
    b.block(w, 'x', NORTHERN, x0, x1 + .3, CURB, top, 0, .3, kind=STONE)
    alley = shapely.LineString([(plan.ALLEY[0], -200), (plan.ALLEY[0], -100)]).buffer(0)
    for a, c in ((x0, plan.ALLEY[0]), (plan.ALLEY[2], x1 + .3)):
        b.block(w, 'x', SOUTHERN, a, c, CURB, top, -.3, 0, kind=STONE)
    w.solid((plan.ALLEY[2] - plan.ALLEY[0], .3, top - 2.95), ((plan.ALLEY[0] + plan.ALLEY[2]) / 2, SOUTHERN - .15, (top + 2.95) / 2), 0, STONE)
    b.block(w, 'y', plan.WALL[1], SOUTHERN, NORTHERN, CURB, top, -.3, 0, kind=STONE)
    b.block(w, 'y', plan.HOUSE[2], SOUTHERN, NORTHERN, CURB, LID + .5, 0, .3, kind=STONE)
    b.block(w, 'y', plan.STAR[0], plan.STAR[1], plan.STAR[3], CURB, 3.2, -.3, 0, kind=STONE)
    # Ceilings over the low rooms, up to the walls of the high ones.
    for r, z in ((plan.WASH, HIGH + 2.75), (plan.CLOAKS, HIGH + 2.75), (plan.EXITS, 2.9), (plan.ALLEY, 2.95), (plan.STAR, 2.95)):
        w.solid((r[2] - r[0], r[3] - r[1], .4), ((r[0] + r[2]) / 2, (r[1] + r[3]) / 2, z + .2), 0, STONE)
    for y, wide in plan.WINDOWS:
        # The camera of whoever is in the booth stays there.
        w.solid((.1, wide, plan.HEAD - plan.SILL), (plan.WALL[0] + .1, y, (plan.HEAD + plan.SILL) / 2), 0, METAL, 4)
    w.solid((plan.BACK[2] - x0, NORTHERN - SOUTHERN, .5), ((x0 + plan.BACK[2]) / 2, AXIS, LOFT + .25), 0, WOOD)


# ------------------------------------------------------------------ putting it together
def build(tex, mats, furnished=True):
    atlas = json.load(open(f'{tex}/cinema.json'))
    w = World(atlas, 31)
    w.trim = None
    w.fonts = os.path.join(os.path.dirname(os.path.abspath(tex)), 'fonts')
    w.doors = openings()
    d = Dressing(w, mats, tex)
    if furnished:
        import cinema_rooms as rooms
        rooms.kit(d)
    with w.at(0, 0, STREET):
        lobby(w)
        booth(w)
        hall(w)
        stage(w)
        sides_(w)
        walls(w)
        if furnished:
            rooms.dress(d)
    w.flush()
    return w, d


def scene(s, d, film=True):
    """Lamps for quick looks: those that are always on, and either the lamps of the hall or the film."""
    from light import film as film_light
    for rows, k in ((d.lamps, 14), (d.mains if not film else [], 24)):
        for x, z, y, col, power, reach in rows:
            o = bpy.data.objects.new('lamp', bpy.data.lights.new('lamp', 'POINT'))
            o.data.energy, o.data.shadow_soft_size = power * k, .25
            o.data.color = tuple((int(col[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5))
            o.location = (x, -y, z)
            s.collection.objects.link(o)
    if film:
        film_light()


T = STREET
CAMERAS = {
    'lobby': ((-30.6, AXIS - .5, T + 1.8), (-37, AXIS + 1.5, T + 3.6), 15), 'stair': ((-34.6, AXIS - 6, T + 1.8), (-31, AXIS + 9, T + 3.0), 15), 'gallery': ((-37.4, AXIS + 10.6, UP + T + 1.8), (-32, AXIS - 3, UP + T - .6), 15),
    'hall': ((-39.2, AXIS + 5.4, T + HIGH + 1.8), (-51, AXIS - 1.2, T + 3.4), 15), 'back': ((-50.6, AXIS + 9.4, T + 1.8), (-40, AXIS - 3, T + 3.4), 15), 'balcony': ((-38.8, AXIS - 8.6, T + UP + 1.8), (-51, AXIS + 1, T + 3.6), 15),
    'booth': ((-35.0, AXIS + 2.7, T + UP + 1.8), (-38, AXIS - 1.4, T + UP + 1.1), 16), 'stage': ((-52.6, AXIS + 10.4, T + 1.8), (-55, AXIS - 4, T + 2.6), 15), 'star': ((-52.2, plan.STAR_DOOR, T + 1.8), (-47, -155.3, T + 1.0), 16),
    'wash': ((-37.4, -129.8, T + HIGH + 1.8), (-31, -128.4, T + HIGH + .9), 16), 'cloaks': ((-37.4, -154.4, T + HIGH + 1.8), (-31, -155.6, T + HIGH + .9), 16), 'exit': ((-50.9, -130.0, T + 1.8), (-48, -127.6, T + 1.2), 16),
    'front': ((-49.9, AXIS + 9.0, T + 1.8), (-49.0, AXIS - 6, T + 1.2), 16), 'counter': ((-31.6, AXIS + 2.4, T + 1.8), (-37, AXIS - 1.0, T + 1.3), 18),
}


def main():
    tex, out = (os.path.abspath(p) for p in sys.argv[1:3])
    args = sys.argv[3:]
    bare = '--bare' in args
    args = [a for a in args if not a.startswith('--')]
    s = bl.reset()
    mats = materials(tex, 'cinema')
    w, d = build(tex, mats, not bare)
    n = len(w.parts)
    ob = merge(w.parts, mats)
    ob.name = 'cinema'
    names, rows = d.table()
    size = {k: sum(len(p.vertices) - 2 for p in d.kit[k].polygons) for k in names}
    print('parts', n, 'triangles', triangles(ob), 'boxes', len(w.boxes), 'cylinders', len(w.cyls), 'floors', len(w.floors), flush=True)
    print('kit', len(names), 'pieces', sum(size.values()), 'triangles;', len(rows), 'copies', sum(size[names[r[0]]] for r in rows), 'triangles', flush=True)
    write_json(f'{out}/cinema.json', {**w.solids(), 'pieces': names, 'boxes_of': d.frames(names), 'rows': rows, 'lamps': d.lamps, 'mains': d.mains, 'cases': d.cases, 'fires': d.fires,
                                      'loose': d.loose, 'swaps': d.swaps, 'parts': plan.parts(), 'ways': plan.ways(), 'places': plan.places(), 'rooms': plan.rooms()})
    d.show()
    if not bare:
        bpy.ops.wm.save_as_mainfile(filepath=f'{out}/cinema.raw.blend', compress=False, relative_remap=False)
    if args:
        dark = '--lit' in sys.argv
        scene(s, d, not dark)
        for name in (args[1:] or CAMERAS):
            loc, tgt, lens = CAMERAS[name]
            bl.camera(s, loc, tgt, lens)
            bl.render(s, args[0].replace('.jpg', f'_{name}.jpg'), 800, 600, 12)


if __name__ == '__main__':
    main()
