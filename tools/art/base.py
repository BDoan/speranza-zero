"""The base: the old top station of lift 3, on a shelf of the mountain west of the valley, with a terrace over all of it.

    python -I base.py <texture folder> <work folder> [preview.jpg [camera ...]]

Writes base.raw.blend (the shell, with two uv sets, tints) and base.json (solids, furniture, lamps, places of people and
things, and what comes with each step of its extensions). Its own axes: x points out over the valley and is 0 at the
front wall, y points north, z counts from the floor. It stands apart from everything a raid needs: its solids are its own.
"""
import json
import math
import os
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import bpy
from mathutils import Vector
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

import base_things
import bl
import hotel_rooms
import powerhouse_rooms
import town_things
from build import CONCRETE, CREAM, DARK, METAL, STONE, WOOD, World, materials, merge, rgb, triangles, write_json
from dressing import Dressing
from kit import xf
from rooms import Opening, Z, sheet, strip

AT = (-119.0, -30.0, 68.0)                  # where its own zero lies in the valley (ground.py)
D, N, S = 14.0, 12.0, -12.0                 # how deep the hall is, and its ends
EAVES, RIDGE = 5.4, 8.8
MID = -D / 2
WALL = .36
OUT, SOUTH, NORTH = 9.0, -12.0, 5.7         # the terrace
LOFT, LX, LY = 3.0, -7.4, -5.0              # the floor under the roof, and how far it reaches

TIMBER, HONEY, FLOOR, DECK = map(rgb, ('#8a664a', '#f0d8b4', '#dcc09a', '#c9b094'))
STONEY, PALE, ROOF, STEEL = map(rgb, ('#b7ada0', '#ddd6c8', '#7c4a3c', '#8d9797'))
WARM, FIRE, COOL = '#ffc487', '#ff8a40', '#ffe2b8'


def top(x):
    """Height of the roof over a place."""
    return EAVES + (RIDGE - EAVES) * (1 - abs(x - MID) / (D / 2))


GABLE = Polygon([(-D, 0), (0, 0), (0, EAVES), (MID, RIDGE), (-D, EAVES)])

# Front and back lie on lines of x, the ends on lines of y: middle, sill, width, height.
FRONT = dict(door=(0, 0, 3.4, 3.2), dock=(9.0, 0, 5.2, 5.0), w0=(-10.2, 1.0, 2.4, 2.2), w1=(-7.2, 1.0, 2.4, 2.2), w2=(-4.2, 1.0, 2.4, 2.2), w3=(3.9, 1.0, 2.6, 2.2),
             h0=(-9.6, 3.85, 3.6, 1.0), h1=(-5.2, 3.85, 3.6, 1.0), h2=(0, 3.85, 3.6, 1.0), h3=(3.9, 3.85, 2.6, 1.0))
BACK = dict(b0=(-9.4, 3.7, 1.9, 1.1), b1=(4.0, 2.7, 3.2, 1.3))
ENDS = dict(south=[(-10.6, 3.95, 1.8, 1.5), (MID, 5.9, 1.7, 1.7), (-4.2, 1.15, 2.0, 1.35)], north=[(MID, 3.2, 3.0, 3.2), (-2.6, 1.2, 2.0, 2.0)])


def opening(axis, line, q, out):
    """out: which way outside lies along the other axis."""
    at, sill, wide, high = q
    a, b = sorted((0, out * WALL))
    return Opening(axis, line, at, sill, wide, high, d0=a, d1=b, jamb=('planks', TIMBER))


def bars(w, o, nx, nz=2, front=0.0):
    """Wooden bars of a window without glass."""
    mid = (o.d0 + o.d1) / 2 + front
    for i in range(1, nx):
        s = o.at - o.width / 2 + o.width * i / nx
        w.beam('planks', o.point(s, o.sill, mid), o.point(s, o.sill + o.height, mid), .07, .07, tint=TIMBER)
    for j in range(1, nz):
        z = o.sill + o.height * j / nz
        w.beam('planks', o.point(o.at - o.width / 2, z, mid), o.point(o.at + o.width / 2, z, mid), .06, .06, tint=TIMBER)


def wall(w, axis, line, out, shape, holes):
    """Both faces of an outer wall: stone below, planks above, and the sides of its holes."""
    n = (0, out, 0) if axis == 'x' else (out, 0, 0)
    ex = (1, 0, 0) if axis == 'x' else (0, 1, 0)
    gone = unary_union([o.shape for o in holes])
    low = box(-99, -9, 99, 1.0)
    for off, face, k in ((0, tuple(-c for c in n), 1.0), (out * WALL, n, .6)):
        o = (0, line + off, 0) if axis == 'x' else (line + off, 0, 0)
        w.room = k
        sheet(w, shape.intersection(low).difference(gone), o, ex, Z, face, 'stone', STONEY)
        sheet(w, shape.difference(low).difference(gone), o, ex, Z, face, 'planks', HONEY if off == 0 else TIMBER, turn=True)
    w.room = .5
    for o in holes:
        o.reveal(w, floor=0 if o.sill < .05 else None)
        if o.sill > .05:
            s = out * (WALL + .05)
            a, b = o.point(o.at - o.width / 2 - .08, o.sill - .03, 0), o.point(o.at + o.width / 2 + .08, o.sill - .03, 0)
            shift = Vector((0, 1, 0)) if axis == 'x' else Vector((1, 0, 0))
            w.beam('planks', a + shift * (s / 2 - out * .06), b + shift * (s / 2 - out * .06), WALL + .20, .06, tint=TIMBER)
    # Solid: whole columns between the holes, and what is above and below them.
    x0, _, x1, z1 = shape.bounds
    cuts = sorted({x0, x1, *(c for o in holes for c in (o.at - o.width / 2, o.at + o.width / 2))})
    for a, b in zip(cuts, cuts[1:]):
        if b - a < .02:
            continue
        m, low_ = (a + b) / 2, 0.0
        for o in sorted((o for o in holes if abs(m - o.at) < o.width / 2), key=lambda o: o.sill) + [None]:
            high = o.sill if o else z1
            if high - low_ > .04:
                size, at = (b - a, high - low_), (m, (low_ + high) / 2)
                if axis == 'x':
                    w.solid((size[0], WALL, size[1]), (at[0], line + out * WALL / 2, at[1]), 0, WOOD)
                else:
                    w.solid((WALL, size[0], size[1]), (line + out * WALL / 2, at[0], at[1]), 0, WOOD)
            if o:
                # Nobody climbs out of a window.
                if o.sill > .05:
                    s = (WALL, o.width, o.height) if axis == 'y' else (o.width, WALL, o.height)
                    w.solid(s, tuple(o.point(o.at, o.sill + o.height / 2, out * WALL / 2)), 0, WOOD, 2)
                low_ = o.sill + o.height


def house(w):
    front = {k: opening('y', 0, q, 1) for k, q in FRONT.items()}
    back = {k: opening('y', -D, q, -1) for k, q in BACK.items()}
    wall(w, 'y', 0, 1, box(S, 0, N, EAVES), list(front.values()))
    wall(w, 'y', -D, -1, box(S, 0, N, EAVES), list(back.values()))
    ends = {k: [opening('x', line, q, out) for q in ENDS[k]] for k, line, out in (('south', S, -1), ('north', N, 1))}
    wall(w, 'x', S, -1, GABLE, ends['south'])
    wall(w, 'x', N, 1, GABLE, ends['north'])
    w.room = .4
    for k, o in {**front, **back}.items():
        if k[0] in 'wb':
            bars(w, o, 3)
        elif k[0] == 'h':
            bars(w, o, 4, 1)
    for o in ends['south'] + ends['north']:
        bars(w, o, 3 if o.width > 1.75 else 2, 2)
    # The ends of the front door's lintel, and its two leaves, slid aside on a rail.
    w.beam('steel', (.5, -4.6, 3.42), (.5, 4.6, 3.42), .06, .10)
    for s in (-1, 1):
        y = s * 2.65
        w.b('planks', (.08, 1.8, 3.2), (.50, y, 1.68), tint=rgb('#8c3f35'), bevel=.01, solid=False, turn=True)
        for z in (.35, 1.68, 3.0):
            w.b('planks', (.06, 1.8, .18), (.57, y, z), tint=TIMBER, bevel=.01, solid=False)
        w.beam('planks', (.57, y - s * .8, .45), (.57, y + s * .8, 2.9), .06, .16, tint=TIMBER)
        w.solid((.14, 1.8, 3.2), (.50, y, 1.6), 0, WOOD)


def floors(w):
    w.room = 1.0
    inner = box(-D, S, 0, N)
    dock = box(-D, 5.8, 0, N)
    sill = unary_union([box(0, a - b / 2, WALL, a + b / 2) for a, z, b, _ in FRONT.values() if z == 0])
    hearth = Point(MID, 0).buffer(2.3, 8)
    for shape, mat, tint, turn in ((inner.difference(unary_union([dock, hearth])), 'planks', FLOOR, True), (dock, 'concrete', PALE, False), (hearth, 'stone', STONEY, False), (sill, 'concrete', PALE, False)):
        sheet(w, shape, (0, 0, 0), (1, 0, 0), (0, 1, 0), Z, mat, tint, turn=turn)
    w.floor((D + 1, 5.8 - S), (-D / 2 + .5, (S + 5.8) / 2), 0, thick=.4, kind=WOOD)
    w.floor((D + WALL, N - 5.8), ((-D + WALL) / 2, (5.8 + N) / 2), 0, thick=.4, kind=CONCRETE)
    w.floor((4.8, 4.0), (MID, 0), .012, thick=.4, kind=STONE)
    # The ceiling's beams, and the roof.
    w.room = .5
    for y in (-11.6, -8.3, -5.0, -1.7, 1.7, 5.8, 9.0, 11.7):
        w.beam('planks', (-D, y, EAVES - .16), (0, y, EAVES - .16), .20, .30, tint=TIMBER)
        w.beam('planks', (MID, y, EAVES), (MID, y, RIDGE - .3), .16, .16, tint=TIMBER)
        for s in (-1, 1):
            e = MID + s * D / 2
            w.beam('planks', (e, y, EAVES - .02), (MID, y, RIDGE - .12), .16, .22, tint=TIMBER)
            w.beam('planks', (MID + s * 2.6, y, EAVES - .05), (MID + s * .2, y, RIDGE - 1.5), .12, .14, tint=TIMBER)
            if y not in (-8.3, 9.0) or s < 0:
                w.b('planks', (.22, .24, EAVES), (e - s * .11, y, EAVES / 2), tint=TIMBER, bevel=.015, solid=False)
    slope = math.hypot(D / 2, RIDGE - EAVES)
    over, side = 1.5, .9
    k = (slope + over) / slope
    for s in (-1, 1):
        ridge, eave = Vector((MID, 0, RIDGE)), Vector((MID + s * D / 2, 0, EAVES))
        d = eave - ridge
        a, b = ridge, ridge + d * k
        for off, mat, tint, up, r in ((0, 'planks', HONEY, False, .8), (.26, 'corrugated', ROOF, True, .5)):
            w.room = r
            P = [a + Z * off, b + Z * off]
            strip(w, [(P[0].x, S - side, P[0].z), (P[0].x, N + side, P[0].z)], P[1] - P[0], mat, tint, inside=(MID, 0, 60 if up else -60))
        w.room = .3
        w.beam('planks', (b.x, S - side, b.z + .12), (b.x, N + side, b.z + .12), .05, .32, tint=TIMBER)
        for y in (S - side, N + side):
            w.beam('planks', (a.x, y, a.z + .12), (b.x, y, b.z + .12), .05, .32, tint=TIMBER)
    # What stops the camera, in steps.
    for i in range(7):
        u = i + .5
        for s in (-1, 1):
            w.solid((1.0, N - S + 1, .5), (MID + s * u, 0, top(MID + s * u) + .28), 0, WOOD)
    w.room = 1.0


def loft(w, d):
    """The gallery at the south end, where one sleeps, and the stairs up along the back wall."""
    hole = box(-D, LY - .1, -D + 1.3, LY + .05)
    r = box(-D, S, LX, LY).difference(hole)
    w.room = .8
    sheet(w, r, (0, 0, LOFT), (1, 0, 0), (0, 1, 0), Z, 'planks', FLOOR)
    sheet(w, r, (0, 0, LOFT - .24), (1, 0, 0), (0, 1, 0), -Z, 'planks', HONEY)
    strip(w, [(LX, S, LOFT - .24), (LX, LY, LOFT - .24)], Z * .24, 'planks', TIMBER, inside=(9, 0, LOFT))
    strip(w, [(LX, LY, LOFT - .24), (-D, LY, LOFT - .24)], Z * .24, 'planks', TIMBER, inside=(LX, 9, LOFT))
    w.floor((LX + D, LY - S), ((LX - D) / 2, (LY + S) / 2), LOFT, thick=.24, kind=WOOD)
    w.room = .4
    for x in (-13.8, -10.7, LX - .1):
        w.beam('planks', (x, S, LOFT - .34), (x, LY, LOFT - .34), .14, .20, tint=TIMBER)
    for x, y in ((LX - .12, LY - .12), (LX - .12, -8.4), (-10.7, LY - .12)):
        w.b('planks', (.22, .22, LOFT - .24), (x, y, (LOFT - .24) / 2), tint=TIMBER, bevel=.015)
    fence(w, (LX - .05, S + .02, LOFT), (LX - .05, LY - .05, LOFT))
    fence(w, (LX - .05, LY - .05, LOFT), (-D + 1.35, LY - .05, LOFT))
    a, b = (-D + .68, LY + 5.0, 0), (-D + .68, LY - .02, LOFT)
    n = 16
    A, B = Vector(a), Vector(b)
    run, rise = (B.y - A.y) / n, LOFT / n
    for i in range(n):
        w.b('planks', (1.16, abs(run) + .05, .06), (A.x, A.y + run * (i + .5), rise * (i + 1) - .03), tint=FLOOR, bevel=.008, solid=False)
    for s in (-1, 1):
        w.beam('planks', A + Vector((s * .60, 0, .02)), B + Vector((s * .60, 0, -.10)), .07, .30, tint=TIMBER)
    w.floor((abs(B.y - A.y), 1.2), (A.x, (A.y + B.y) / 2), .05, LOFT, -90, thick=.2, kind=WOOD)
    w.crawl(a, b, 1.2, WOOD)
    fence(w, (A.x + .62, A.y - .1, .1), (B.x + .62, B.y + .1, LOFT))
    w.room = 1.0


def fence(w, a, b, h=1.02, step=1.5, feet=True):
    """A wooden railing that stops feet but not the eye."""
    a, b = Vector(a), Vector(b)
    d = b - a
    n = max(1, round(d.length / step))
    for i in range(n + 1):
        p = a.lerp(b, i / n)
        w.beam('planks', p, p + Z * (h + .04), .09, .09, tint=TIMBER)
    for z in (h, h * .62, h * .28):
        w.beam('planks', a + Z * z, b + Z * z, .05, .12 if z == h else .09, tint=TIMBER if z == h else HONEY)
    if feet:
        n = max(1, math.ceil(abs(d.z) / .6))
        for i in range(n):
            w.solid((math.hypot(d.x, d.y) / n, .10, h), a.lerp(b, (i + .5) / n) + Z * h / 2, math.degrees(math.atan2(d.y, d.x)), WOOD, 2)


def terrace(w):
    w.room = .9
    r = box(WALL, SOUTH, OUT, NORTH)
    sheet(w, r, (0, 0, -.02), (1, 0, 0), (0, 1, 0), Z, 'planks', DECK)
    w.floor((OUT + .2, NORTH - SOUTH), (OUT / 2, (NORTH + SOUTH) / 2), -.02, thick=.4, kind=WOOD)
    w.room = .3
    for p, q, n in (((WALL, SOUTH), (OUT, SOUTH), (0, -9)), ((OUT, SOUTH), (OUT, NORTH), (99, 0)), ((OUT, NORTH), (WALL, NORTH), (0, 99))):
        strip(w, [(*p, -.40), (*q, -.40)], Z * .38, 'planks', TIMBER, inside=(p[0] + n[0], p[1] + n[1], 0))
    fence(w, (OUT - .1, SOUTH + .1, 0), (OUT - .1, NORTH - .1, 0), step=1.75)
    fence(w, (WALL, SOUTH + .1, 0), (OUT - .1, SOUTH + .1, 0), step=1.75)
    fence(w, (OUT - .1, NORTH - .1, 0), (WALL, NORTH - .1, 0), step=1.75)
    w.solid((.3, .3, 6), (OUT + .1, 0, 0), 0, WOOD, 2)
    # Legs down to the rock.
    for y in (-11, -5.6, 0, 5):
        w.beam('concrete', (OUT - 1.2, y, -.4), (OUT - 2.6, y, -16), .55, .55, tint=PALE)
        w.beam('planks', (.3, y, -4.5), (OUT - 1.0, y, -.55), .22, .26, tint=TIMBER)
        w.beam('planks', (.3, y, -.55), (OUT - .1, y, -.55), .22, .30, tint=TIMBER)
    # The station's foot.
    w.room = .35
    foot = [(-D - WALL, S - WALL), (WALL, S - WALL), (WALL, N + WALL), (-D - WALL, N + WALL)]
    for p, q in zip(foot, foot[1:] + foot[:1]):
        strip(w, [(*p, -12), (*q, -12)], Z * 12, 'stone', STONEY, inside=(p[0] + (q[1] - p[1]) * 9, p[1] - (q[0] - p[0]) * 9, -5))
    w.room = 1.0


def rocks(w):
    """The shelf of the mountain it stands on."""
    w.room = .25
    g = [(-22, -9, -3.0, 9, 11, 9), (-23, 3, -3.0, 10, 13, 10), (-20.5, 18.5, -3.0, 10, 9, 8), (-9, 20.5, -5.5, 14, 9, 9), (1.5, 17.5, -8.5, 9, 9, 9), (-9, -20, -5.0, 15, 8, 9),
         (2, -18, -8.0, 11, 9, 9), (8.5, -8, -13.5, 9, 10, 9), (8, 5, -13.5, 10, 11, 9), (13, 14, -15, 9, 9, 9), (-27, -19, -1.5, 9, 10, 10), (-29, 14, -.5, 10, 11, 11)]
    for i, (x, y, z, a, b, c) in enumerate(g):
        w.rock((a, b, c), (x, y, z), 60 + i, yaw=i * 47, solid=False, tint=rgb('#b9a893') if i % 2 else rgb('#a99a88'), detail=3)
    w.room = 1.0


def cableway(w, d):
    """The wheel under the roof, its rope down into the valley, and the platform where the cabin waits."""
    w.room = .4
    x, y, z = -8.6, 9.0, 4.82
    d.put('great_wheel', x, y, z, solid=False)
    d.loose['wheel'] = len(d.rows) - 1
    d.put('motor', x, y, z + .28, solid=False)
    for s in (-1, 1):
        w.beam('steel', (x + s * .55, 5.8, z + 1.42), (x + s * .55, N, z + 1.42), .16, .22)
        a, b = (x, y + s * 1.7, z), (.2, y + s * 1.7, z)
        w.rope(a, b, 0, .022, 2)
        w.rope(b, (74, 14 + s * 3, -26), 1.2, .022, 14)
        w.rope((74, 14 + s * 3, -26), (150, 20 + s * 3, -44), .8, .022, 6)
        w.b('steel', (.5, .10, .10), (.1, y + s * 1.7, z + .06), solid=False)
    w.beam('steel', (.1, 6.4, z + .16), (.1, 11.6, z + .16), .14, .14)
    # One stands behind the yellow line.
    w.decal('hazard', 5.0, (-.22, 9.0, 0), (0, 0, 1), up=(-1, 0, 0), h=.36)
    w.decal('oil', 1.7, (-6.6, 9.6, 0), (0, 0, 1), up=(0, 1, 0))
    for a, b in ((6.45, 5.95 + .5), (8.75, 11.55)):
        if b - a > .5:
            fence(w, (.05, a, 0), (.05, b, 0), step=1.4)
    w.solid((.2, 5.2, 1.4), (.1, 9.0, .7), 0, METAL, 2)
    d.put('levers_stop', -5.6, 11.35, 0, 0)
    d.put('call_box', -.45, 5.98, 0, 180)
    d.put('high_lamp', -4.6, 9.0, EAVES - .1, solid=False)
    d.lamp(-4.6, 9.0, 4.0, COOL, 11, 10)
    w.room = 1.0


def board(w, name, wide, loc, face):
    """A sign on a plank of its own, for where there is a window behind it."""
    _, _, pw, ph = w.atlas[name]
    high = wide * ph / pw
    n = Vector(face)
    w.b('planks', (.05, wide + .10, high + .10), tuple(Vector(loc) - n * .03), tint=TIMBER, bevel=.006, solid=False)
    w.decal(name, wide, loc, face)
    for s in (-1, 1):
        w.beam('steel', Vector(loc) + Vector((-n.x * .03, s * wide * .42, high / 2)), (loc[0], loc[1] + s * wide * .42, EAVES), .02, .02)


def signs(w):
    w.room = .3
    P = w.decal
    P('station', 5.6, (WALL + .02, 0, 5.0), (1, 0, 0))
    P('l3', 1.0, (WALL + .02, 5.9, 2.2), (1, 0, 0))
    board(w, 'lift', 1.5, (-.10, 3.9, 3.62), (-1, 0, 0))
    P('stash', 2.6, (-D + .02, 7.4, 3.0), (1, 0, 0))
    P('bram', 2.6, (-D + .02, 3.6, 2.32), (1, 0, 0))
    P('seva', 2.0, (LX + .14, -6.9, 2.45), (1, 0, 0))
    board(w, 'odile', 2.0, (-.10, -6.65, 3.62), (-1, 0, 0))
    P('kitchen', 2.3, (-4.2, S + .02, 2.85), (0, 1, 0))
    P('menu', .95, (-6.15, S + .02, 1.95), (0, 1, 0))
    P('days', 1.0, (-.02, 2.2 - .02, 2.45), (-1, 0, 0))
    P('rules', 1.0, (-D + .02, 6.5, 1.75), (1, 0, 0))
    P('crew', 1.2, (-D + .02, -1.9, 4.3), (1, 0, 0))
    P('dog', 1.3, (4.6, NORTH - .16, .72), (0, -1, 0))
    P('jump', 1.4, (OUT - .16, 2.4, .72), (-1, 0, 0))
    P('poster1', .9, (-4.9, N - .02, 1.9), (0, -1, 0))
    P('poster2', .9, (-12.9, N - .02, 3.2), (0, -1, 0))
    P('film1', .85, (-9.0, S + .02, LOFT + 1.5), (0, 1, 0))
    P('film2', .85, (-12.6, S + .02, LOFT + 1.5), (0, 1, 0))
    P('jobs', 1.55, (-.03, -2.35, 1.85), (-1, 0, 0))
    for i, (x, y, z, n) in enumerate(((WALL + .02, -8.7, 3.4, (1, 0, 0)), (WALL + .02, 5.5, 3.8, (1, 0, 0)))):
        P(f'leak{i}', 1.0, (x, y, z), n)
    w.room = 1.0


def furnish(w, d):
    """Who lives where. `stage`: what comes with which step of an extension (0: it is there from the beginning)."""
    p = d.put
    stages, spots = {}, {}

    def stage(name, low, high, put, *a, **k):
        solid = len(w.boxes)
        put(*a, **k)
        row = len(d.rows) - 1
        if low:
            d.spare.add(row)
        stages.setdefault(name, []).append([row, low, high, solid, len(w.boxes)])

    def spot(name, x, y, z=0.0, turn=0.0):
        """A place with a name, and which way somebody there looks: 0 out over the valley, 90 north."""
        spots[name] = [round(AT[0] + x, 2), round(AT[2] + z, 2), round(-(AT[1] + y), 2), round(math.radians(turn + 90), 3)]
    # The hearth in the middle, and seats round it.
    w.lathe([(0, 0), (1.05, 0), (1.10, .06), (1.10, .44), (1.02, .50), (.80, .50), (.78, .34), (0, .34)], 24, cap=False, m=xf((MID, 0, 0)), mat='stone', tint=STONEY)
    w.round(1.1, .5, (MID, 0, 0), STONE)
    d.fire(MID, 0, .34, .62)
    p('hood', MID, 0, 2.55, solid=False)
    p('rug_flat', MID - 2.6, 0, .012, 90, solid=False)
    p('sofa_long', MID - 2.75, 0, 0, 90)
    p('easy_chair', MID + .1, 2.55, 0, -8, tint='#8c3f35')
    p('lounge_chair', MID - .1, -2.6, 0, 176)
    p('table_side', MID + 1.15, 2.75, 0, 12)
    p('books', MID + 1.12, 2.72, .57, 30, solid=False)
    p('logs', MID + 1.35, -2.2, 0, 215)
    spot('grandma', MID + .1, 1.75, 0, 200)
    spot('album', MID + 1.0, 2.1, 0, 90)
    stage('kennel', 0, 0, p, 'basket', MID + 2.1, 1.0, 0, -60)
    spot('basket', MID + 2.1, 1.0, 0, 0)
    # Bram.
    at = -D
    d.wall('gunboard', 'W', at, 4.15, 1.02 + .02, solid=False)
    spots['pegs'] = [round(AT[0] + at + .2, 2), round(AT[2] + 1.04, 2), round(-(AT[1] + 4.15), 2), 0]
    stage('bench', 0, 9, d.wall, 'workbench', 'W', at, 1.65)
    stage('bench', 1, 9, d.wall, 'locker', 'W', at, 5.0)
    stage('bench', 2, 9, p, 'press', -11.0, 5.15, 0, 0)
    stage('bench', 3, 9, p, 'server_rack', -9.6, 5.25, 0, 0)
    p('bar', -11.15, 2.0, 0, 90)
    p('bar', -11.15, 3.0, 0, 90)
    p('ammo', -10.95, .95, 0, 78)
    spot('vittore', -12.1, 2.6, 0, 0)
    spot('bench', -12.75, 1.65, 0, 180)
    d.lamp(-11.8, 2.6, 3.0, WARM, 12, 8)
    p('lamp_globe', -11.6, 2.6, 3.95, solid=False)
    # The stash behind its bars.
    for i, (x, y, side) in enumerate(((-D, 10.9, 'W'), (-D, 8.6, 'W'), (-12.0, N, 'N'), (-9.7, N, 'N'))):
        if side == 'W':
            stage('stash', i, 9, d.wall, f'rack{i}', 'W', x, y)
        else:
            stage('stash', i, 9, d.wall, f'rack{i}', 'N', y, x)
    stage('stash', 1, 9, p, 'crates_low', -11.6, 8.3, 0, 8)
    stage('stash', 2, 9, d.wall, 'safe', 'W', -D, 7.0)
    stage('stash', 3, 9, p, 'barrel_blue', -10.0, 7.0)
    spot('stash', -11.9, 9.7, 0, 180)
    # Dr. Seva, under the stairs' landing.
    b = d.wall
    b('bunk', 'S', S, -12.6)
    b('cabinet', 'W', -D, -8.2)
    b('washbasin', 'W', -D, -6.9)
    p('plant_tall', -8.0, -11.4, 0, 20)
    p('table_stand', -11.1, -11.4, 0)
    stage('med', 1, 9, b, 'still', 'S', S, -9.75)
    stage('med', 2, 9, p, 'barrel', -8.0, -9.6)
    stage('med', 3, 9, p, 'server_rack', -8.05, -10.45, 0, -90)
    spot('dottore', -10.4, -8.6, 0, 60)
    d.lamp(-10.8, -8.6, 2.45, COOL, 12, 7)
    p('cage_lamp', -10.8, -8.6, LOFT - .26, solid=False)
    # Grandma's kitchen.
    b('range', 'S', S, -5.45)
    b('steel_table', 'S', S, -3.45)
    b('fridge', 'S', S, -1.9)
    p('bar', -4.6, -9.15, 0, 0)
    p('bar', -3.6, -9.15, 0, 0)
    for x in (-4.9, -4.1, -3.3):
        p('bar_stool', x, -8.35, 0, x * 60)
    stage('kitchen', 1, 9, p, 'vat', -1.0, -9.5)
    stage('kitchen', 2, 9, b, 'bottles', 'E', 0, -10.4)
    stage('kitchen', 3, 9, p, 'cheese_pallet', -6.6, -9.3, 0, 8)
    spot('kitchen', -4.1, -10.2, 0, 90)
    p('lamp_globe', -4.1, -9.4, 3.6, solid=False)
    d.lamp(-4.1, -9.4, 2.7, WARM, 7, 7)
    # Odile and her radios at the windows.
    p('control_desk', -.62, -6.2, 0, -90)
    p('radio', -.55, -4.55, 0, -90)
    stage('radio', 1, 9, p, 'server_rack', -.45, -7.75, 0, -90)
    spot('shani', -1.75, -6.0, 0, 200)
    spot('jobs', -1.2, -2.6, 0, 0)
    d.lamp(-2.5, -5.3, 3.1, WARM, 7, 6)
    p('lamp_globe', -2.5, -5.3, 4.0, solid=False)
    # The long table, for everybody.
    p('mess_table', -3.2, 3.6, 0, 90)
    p('candles', -3.2, 3.3, .78, 0, solid=False)
    d.lamp(-3.2, 3.6, 3.0, WARM, 6, 7)
    p('lamp_globe', -3.2, 3.6, 4.0, solid=False)
    # Upstairs: the lifter's own corner.
    b('bed', 'S', S, -11.5, LOFT, tint='#2f6468')
    b('nightstand', 'S', S, -9.75, LOFT)
    b('wardrobe', 'W', -D, -7.4, LOFT)
    b('trophies', 'S', S, -8.5, LOFT)
    p('rug', -10.4, -7.6, LOFT + .005, 90, solid=False, tint='#8c3f35')
    p('sofa_short', -8.35, -7.4, LOFT, -90)
    d.lamp(-10.4, -8.0, LOFT + 2.0, WARM, 11, 7)
    p('lamp_globe', -10.4, -8.0, LOFT + 2.9, solid=False)
    spot('wardrobe', -12.8, -7.4, LOFT, 180)
    spot('trophies', -8.5, -10.8, LOFT, 270)
    spot('bed', -10.2, -10.4, LOFT, 180)
    # The dock is where things are put down.
    p('crates', -1.3, 11.2, 0, 4)
    p('trolley', -9.9, 6.6, 0, 80)
    p('crates_low', -6.0, 6.5, 0, 14)
    p('barrel', -6.9, 11.4)
    p('coats', -7.9, -5.6, 0, 90)
    p('rug_flat', -10.6, -9.0, .012, 0, solid=False, tint='#3f6f73')
    # Two big lamps hang from the ridge: the hall is full of dark wood.
    for y in (-3.6, 3.4):
        p('high_lamp', MID, y, EAVES + 1.6, solid=False)
        d.lamp(MID, y, 4.6, WARM, 22, 14)
    d.lamp(-11.8, 9.2, 3.2, COOL, 8, 7)
    p('cage_lamp', -11.8, 9.2, EAVES - .3, solid=False)
    # Outside.
    p('telescope', 7.7, -2.2, 0, 90)
    spot('telescope', 6.9, -2.2, 0, 0)
    p('garden_table', 3.0, -3.6, 0, 20)
    for a, c in ((3.75, -3.2), (2.4, -4.3)):
        p('garden_chair', a, c, 0, math.degrees(math.atan2(c + 3.6, a - 3.0)) - 90)
    p('parasol', 3.0, -3.62, 0, 0, tint='#b5523b', solid=False)
    for y in (-8.0, -5.2):
        p('planter_long', 8.45, y, 0, 90)
    p('planter_low', .75, -5.7, 0, 90)
    p('bench', .75, -7.6, 0, 90)
    p('barrel', .85, 4.9)
    p('bicycle', .72, 3.0, 0, 90, solid=False)
    stage('kennel', 1, 1, p, 'kennel', 3.2, 4.4, 0, 0)
    stage('kennel', 2, 9, p, 'palace', 3.2, 4.4, 0, 0)
    spot('kennel', 3.2, 3.2, 0, 270)
    stage('radio', 0, 0, p, 'antenna', 7.9, 4.7, 0, 0)
    stage('radio', 1, 2, p, 'antenna2', 7.9, 4.7, 0, 0)
    stage('radio', 3, 9, p, 'antenna3', 7.9, 4.7, 0, 0)
    for y in (-2.3, 2.3):
        p('lantern', WALL, y, 2.5, 90, solid=False)
        d.lamp(WALL + .6, y, 2.5, WARM, 4, 6)
    # The circus has moved in on the terrace.
    p('cubes', 1.8, -11.2, 0, 180)
    p('duck', 7.6, -10.8, 0, 160)
    for name, x, y, turn in (('Lupe', 5.9, -6.6, 200), ('Arvid', 3.6, -9.6, 60), ('Henk', 1.9, -7.6, 20), ('Kit', 6.4, -9.2, 130), ('Grandma', MID + .1, 1.75, 200)):
        spot(name, x, y, 0, turn)
    spot('door', -.9, 0, 0, 180)
    spot('start', -2.4, 7.0, 0, 200)
    spot('cabin', -2.6, 7.3, 0, 0)
    spot('lift', -4.7, 7.6, 0, 0)
    spot('view', 7.4, .6, 0, 0)
    return stages, spots


def build(tex, mats):
    atlas = json.load(open(f'{tex}/base.json'))
    atlas['rustleak'] = atlas['leak0']
    w = World(atlas, 12)
    w.trim = None
    w.fonts = os.path.join(os.path.dirname(os.path.abspath(tex)), 'fonts')
    d = Dressing(w, mats, tex)
    hotel_rooms.kit(d)
    powerhouse_rooms.kit(d)
    town_things.define(d)
    import town_big
    import town_train
    town_big.define(d)
    town_train.define(d)
    base_things.define(d)
    with w.at(*AT):
        house(w)
        floors(w)
        loft(w, d)
        terrace(w)
        rocks(w)
        cableway(w, d)
        signs(w)
        stages, spots = furnish(w, d)
    w.flush()
    return w, d, stages, spots


CAMERAS = {
    'door': ((-1.2, -.6, 1.9), (-9, 1.2, 1.6), 17), 'back': ((-12.6, -1, 2.2), (0, 1.5, 1.6), 16), 'bram': ((-7.4, 3.6, 1.8), (-13.5, 2.8, 1.4), 18), 'stash': ((-6.4, 7.4, 1.8), (-13.4, 9.6, 1.4), 17),
    'seva': ((-6.9, -6.4, 1.8), (-12.6, -10, 1.2), 17), 'kitchen': ((-6.0, -5.8, 1.9), (-2.6, -11.4, 1.2), 16), 'radio': ((-5, -3.6, 1.8), (-.6, -5.8, 1.4), 18), 'dock': ((-10.4, 7.2, 2.2), (0, 8.8, 2.4), 16),
    'loft': ((-8.0, -5.7, LOFT + 1.8), (-12.6, -10.6, LOFT + 1), 16), 'terrace': ((.9, .8, 2.0), (8, -8.5, 1.0), 17), 'view': ((5.4, 1.4, 2.1), (40, -4, -12), 20), 'outside': ((24, -20, 7), (0, 0, 1), 20),
    'kennel': ((6.4, .4, 1.9), (2.6, 5.0, 1), 18), 'plan': ((-3, 0, 30), (-3, .01, 0), 24),
}


def main():
    tex, out = (os.path.abspath(p) for p in sys.argv[1:3])
    s = bl.reset()
    mats = materials(tex, 'base')
    w, d, stages, spots = build(tex, mats)
    ob = merge(w.parts, mats)
    ob.name = 'base'
    names, rows = d.table()
    size = {k: sum(len(p.vertices) - 2 for p in d.kit[k].polygons) for k in names}
    print('triangles', triangles(ob), 'boxes', len(w.boxes), 'kit', len(names), 'pieces', sum(size.values()), ';', len(rows), 'copies', sum(size[names[r[0]]] for r in rows), 'triangles', flush=True)
    x, y, _ = AT
    write_json(f'{out}/base.json', {**w.solids(), 'pieces': names, 'boxes_of': d.frames(names), 'rows': rows, 'lamps': d.lamps, 'fires': d.fires, 'cases': [], 'loose': d.loose, 'swaps': d.swaps,
                                     'places': [[x - D, -(y + N), x, -(y + S), AT[2], 'CRESTA TOP STATION', 9], [x, -(y + NORTH), x + OUT, -(y + SOUTH), AT[2], 'TERRACE', 6]], 'rooms': [],
                                     'stages': stages, 'spots': spots, 'floor': AT[2], 'area': [x - D - 4, -(y + N) - 4, 32, 32], 'limit': [x - D, x + OUT, -(y + N), -(y + S)]})
    d.show()
    bpy.ops.wm.save_as_mainfile(filepath=f'{out}/base.raw.blend', compress=False, relative_remap=False)
    if len(sys.argv) > 3:
        import light
        import terrain
        light.lamps(f'{out}/base.json')
        terrain.stand(tex, out)
        terrain.sky(s, f'{out}/sky.exr')
        for name in (sys.argv[4:] or CAMERAS):
            loc, tgt, lens = CAMERAS[name]
            bl.camera(s, Vector(loc) + Vector(AT), Vector(tgt) + Vector(AT), lens)
            bl.render(s, sys.argv[3].replace('.jpg', f'_{name}.jpg'), 640, 480, 10)


if __name__ == '__main__':
    main()
