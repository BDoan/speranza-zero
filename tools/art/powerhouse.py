"""The machine hall inside Stillwater Dam: a nave under the lake, its cellar, the control room, the crew's rooms,
the stairs and the lift up to the road.

    python -I powerhouse.py <texture folder> <work folder>

Writes power.raw.blend (the shell, with two uv sets, tints and zones) and power.json (solids, furniture, lamps,
cases). Axes as in ground.py; what it shares with the outside of the dam stands in dam.py.
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import bpy
import bmesh
import numpy as np
import shapely
from mathutils import Vector
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

import bl
import powerhouse_plan as plan
from build import CONCRETE, CREAM, DARK, METAL, STONE, WOOD, World, materials, merge, rgb, triangles, write_json
from dam import CONTROL, CREST, DOOR, EAST, GATE, HALL, HEAD, HOLE, SHAFT, SILL, TOWER, UP, WEST, WINDOWS, front
from dressing import Dressing
from hotel_inside import flight, pic, slab
from kit import xf
from rooms import Building, Finish, Opening, Z, polys, quad, rectangles, sheet, strip

OUT, NAVE, CELLAR, CREW, OFFICE, STRONG, STAIRS, LIFT, TUNNEL = range(9)      # parts that are hidden one by one
X0, Y0, X1, Y1 = HALL
MID = (Y0 + Y1) / 2
SPRING, RISE = 9.5, 7.0                     # the walls end here, and the vault rises that much above them
DEEP, SLAB = -6.0, .5                       # the floor of the cellar, and how thick the one above it is
AXIS = 93                                   # the generators stand on this line …
GENS = (-27, -9, 9, 27)                     # … here; the third is open, its rotor hangs from the crane
OPEN, PIT = 9, 2.9
BAY = 9.0
WELLS, WELL = (-18, 18), (94.0, 101.0)      # stairs to the cellar: their holes are 3 m wide
WIDE = 2.2                                  # the gallery
FACES = {'N': ((1, 0, 0), (0, 1, 0)), 'S': ((1, 0, 0), (0, -1, 0)), 'E': ((0, 1, 0), (1, 0, 0)), 'W': ((0, 1, 0), (-1, 0, 0))}      # along the wall, and where it looks

SEA, BLOOD, IVORY, STEP = map(rgb, ('#86b8a8', '#8a3a30', '#efe6d0', '#cfc8b8'))
PALE, SHADE, MOSS = map(rgb, ('#e6e0d2', '#a9a69a', '#5d8076'))
IRON, SUN, MACHINE, BELLY = map(rgb, ('#3c4442', '#d9a53a', '#6d978c', '#86988f'))
MILK, AMBER, HONEY, SKY = map(rgb, ('#ffe9c8', '#ffb455', '#ffd48c', '#cfe6d2'))


def openings():
    """All doors and windows between the parts, in the axes of the valley."""
    b = Building(1, 1)
    d = b.door
    # The nave: south, west, east.
    b.tunnel = d('x', Y0, EAST, 0, GATE, GATE, d0=-.6, d1=0, jamb=('concrete', PALE))
    b.panes = [d('x', Y0, x, UP + .9, wide, 1.75, d0=-.3, d1=0, jamb=('panel', None), walk=99) for x, wide in ((-32.28, 2.85), (-29.12, 2.85), (-24.95, 2.7), (-21.95, 2.7))]
    b.office = d('x', Y0, -19.5, UP, 1.3, 2.3, d0=-.3, d1=0, jamb=('panel', None))
    west = dict(d0=-1.0, d1=0, jamb=('plaster', IVORY))
    b.corridor = d('y', X0, 85.5, 0, 3.0, 3.2, **west)
    b.store = d('y', X0, 95.5, 0, 2.4, 2.8, **west)
    b.stairs = [d('y', X0, 80.5, z, 1.3, 2.4, d0=TOWER[2] - X0, d1=0, jamb=('concrete', PALE)) for z in (0, UP)]
    b.lift = d('y', X1, 81.3, 0, 3.6, 3.6, d0=0, d1=SHAFT[0] - X1, jamb=('concrete', PALE))
    b.strong = d('y', X1, 92, 0, 4.0, 3.6, d0=0, d1=SHAFT[0] - X1, jamb=('plate', IRON))
    # Gate room and crew's rooms, on the lines of their outer walls.
    b.gate = d('x', Y0 - .02, WEST, 0, GATE, GATE, d0=-.6, d1=.02, jamb=('concrete', PALE))
    b.guard = d('y', -56, 85.5, 0, 2.6, 2.8, d0=-1.0, d1=0, jamb=('plaster', IVORY))
    b.vestibule = d('y', CONTROL[0], 76.5, UP, 1.3, 2.2, d0=-.2, d1=0, jamb=('panel', None))
    return b


def cuts(b, axis, c):
    """What the openings take out of a wall on that line."""
    return unary_union([o.shape for o in b.openings if o.axis == axis and abs(o.c - c) < .05])


def face(w, side, line, a, b, z0, bands, holes=None, **k):
    """One face of a wall, seen from where it looks to: from a to b along it, bands of surfaces from z0 up."""
    ex, n = FACES[side]
    o = (0, line, 0) if side in 'NS' else (line, 0, 0)
    low = z0
    for z1, mat, tint in bands:
        shape = box(a, low, b, z1)
        if holes is not None:
            shape = shape.difference(holes)
        sheet(w, shape, o, ex, Z, n, mat, tint, from_=0, **k)
        low = z1


def flat(w, shape, z, up, mat, tint=None, **k):
    sheet(w, shape, (0, 0, z), (1, 0, 0), (0, 1, 0), Z if up else -Z, mat, tint, **k)


def lined(w, x0, y0, x1, y1, z0, z1, walls, floor, ceil, holes=None):
    """A plain room: four walls, floor and ceiling. holes: per side N, S, E, W (the wall that lies there) a shape."""
    holes = holes or {}
    for wall, side, line, a, b in (('N', 'S', y1, x0, x1), ('S', 'N', y0, x0, x1), ('E', 'W', x1, y0, y1), ('W', 'E', x0, y0, y1)):
        face(w, side, line, a, b, z0, walls, holes.get(wall))
    r = box(x0, y0, x1, y1)
    if floor:
        flat(w, r, z0, True, *floor)
    if ceil:
        flat(w, r, z1, False, *ceil)


def hull(w, x0, y0, x1, y1, z0, z1, t=.6, sides='NSEW', kind=CONCRETE):
    """Solid walls round a shaft."""
    for k in sides:
        size, at = {'N': ((x1 - x0 + 2 * t, t), ((x0 + x1) / 2, y1 + t / 2)), 'S': ((x1 - x0 + 2 * t, t), ((x0 + x1) / 2, y0 - t / 2)),
                    'E': ((t, y1 - y0), (x1 + t / 2, (y0 + y1) / 2)), 'W': ((t, y1 - y0), (x0 - t / 2, (y0 + y1) / 2))}[k]
        w.solid((*size, z1 - z0), (*at, (z0 + z1) / 2), 0, kind)


def hoop(w, prof, seg, m, mat='plate', tint=None):
    """A ring: a closed outline of (radius, height) points turned round the axis."""
    bm = bmesh.new()
    rows = [[bm.verts.new((r * math.cos(math.tau * i / seg), r * math.sin(math.tau * i / seg), z)) for i in range(seg)] for r, z in prof]
    for a, b in zip(rows, rows[1:] + rows[:1]):
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    w.add(bm, mat, m=m, tint=tint)


def rail(w, *pts, h=1.05, gap=1.5, tint=SUN):
    """Two pipes on posts along a line of points; people climb over it, shots go through."""
    w.rail(pts, h, gap, tint, 'plain', solid=False)
    for a, b in zip(pts, pts[1:]):
        a, b = Vector(a), Vector(b)
        d = b - a
        w.solid((d.length, .08, h), (a + b) / 2 + Z * h / 2, math.degrees(math.atan2(d.y, d.x)), METAL, 2)


# ------------------------------------------------------------------ the nave
ARC = 24
ANGLES = [math.pi * i / ARC for i in range(ARC + 1)]


def bow(t, inset=0.0):
    """A point of the vault: 0 at the south wall, pi at the north wall."""
    r = (Y1 - Y0) / 2
    return MID - (r - inset) * math.cos(t), SPRING + (RISE - inset) * math.sin(t)


LENGTHS = np.concatenate([[0], np.cumsum([math.dist(bow(a), bow(b)) for a, b in zip(ANGLES, ANGLES[1:])])])


def smooth(w, faces, mat, tint, lit=None, sharp=30):
    """Faces given as lists of points, joined where they touch and shaded round."""
    bm, seen = bmesh.new(), {}

    def v(p):
        k = tuple(round(c, 3) for c in p)
        if k not in seen:
            seen[k] = bm.verts.new(k)
        return seen[k]
    for f in faces:
        q = [v(p) for p in f]
        if len(set(q)) > 2 and not bm.faces.get(q):
            bm.faces.new(q)
    return w.add(bm, mat, tint=tint, sharp=sharp, uv=lambda co: (co.x / 3 / w.tile, float(np.interp(math.atan2((co.z - SPRING) / RISE, (MID - co.y) / ((Y1 - Y0) / 2)), ANGLES, LENGTHS)) / 3 / w.tile), lit=lit)


def vault(w):
    """Concrete between ribs, with round windows into the lake along its top."""
    w.zone, w.room, w.tile = NAVE, .5, 1.6
    top = LENGTHS[-1] / 2
    eyes = unary_union([Point(x, top).buffer(1.6, 10) for x in lakes()])
    faces = []
    for i in range(ARC):
        s0, s1 = LENGTHS[i], LENGTHS[i + 1]
        p, q = Vector((0, *bow(ANGLES[i]))), Vector((0, *bow(ANGLES[i + 1])))
        for k in range(8):
            g = box(X0 + BAY * k, s0, X0 + BAY * (k + 1), s1).difference(eyes)
            for t in polys(g):
                for f in shapely.constrained_delaunay_triangles(t).geoms:
                    c = list(f.exterior.coords)[:3]
                    # Seen from below.
                    if f.exterior.is_ccw:
                        c.reverse()
                    faces.append([p.lerp(q, (s - s0) / (s1 - s0)) + Vector((x, 0, 0)) for x, s in c])
    smooth(w, faces, 'concrete', PALE)
    # Ribs, a hand deep, on pillars that stand out of both walls.
    w.room = .6
    for k in range(9):
        x = X0 + BAY * k
        a, b = max(X0, x - .45), min(X1, x + .45)
        inner, outer = [bow(t, .3) for t in ANGLES], [bow(t) for t in ANGLES]
        faces = []
        for i in range(ARC):
            (y0, z0), (y1, z1), (Y, H), (V, U) = inner[i], inner[i + 1], outer[i], outer[i + 1]
            faces.append([(a, y1, z1), (b, y1, z1), (b, y0, z0), (a, y0, z0)])
            if a > X0:
                faces.append([(a, V, U), (a, y1, z1), (a, y0, z0), (a, Y, H)])
            if b < X1:
                faces.append([(b, y1, z1), (b, V, U), (b, Y, H), (b, y0, z0)])
        smooth(w, faces, 'plaster', IVORY)
    w.tile = 1.0
    # Eyes of the lake: a steel ring, thick glass, and light that comes down through the water.
    for x in lakes():
        m = xf((x, MID, SPRING + RISE))
        hoop(w, [(1.66, .95), (1.42, .95), (1.42, -.16), (1.74, -.16), (1.74, .10), (1.66, .10)], 28, m, tint=MOSS)
        for i in range(12):
            a = math.tau * i / 12
            w.cyl(.045, .05, seg=6, bevel=0, m=m @ xf((1.57 * math.cos(a), 1.57 * math.sin(a), -.18)), mat='steel', lit=False)
        flat(w, disc(x, MID, 1.44), SPRING + RISE + .82, False, 'water', lit=False)
        for s in (-.5, .5):
            w.beam('steel', tuple(m @ Vector((-1.36, s * .95, .60))), tuple(m @ Vector((1.36, s * .95, .60))), .07, .12)
    # What stops shots and the camera, in steps.
    r = (Y1 - Y0) / 2
    marks = (12.6, 11.4, 9.8, 7.6, 4.6, 0)
    for u1, u0 in zip(marks, marks[1:]):
        u = min(r, (u0 + u1) / 2)
        z = SPRING + RISE * math.sqrt(max(0, 1 - (u / r) ** 2))
        for s in (-1, 1):
            w.solid((X1 - X0, u1 - u0, 19.5 - z), (0, MID + s * (u0 + u1) / 2, (19.5 + z) / 2), 0, CONCRETE)
    w.room = 1.0


def lakes():
    return [X0 + BAY * (k + .5) for k in range(8)]


def fake(k):
    """The false window of a bay in the north wall: middle, half width, sill, height of its straight part, top."""
    return X0 + BAY * (k + .5), 2.6, 1.15, 5.05, 7.65


def arch(x, r, z0, z1, n=14):
    return Polygon([(x - r, z0), (x + r, z0)] + [(x + r * math.cos(math.pi * i / n), z1 + r * math.sin(math.pi * i / n)) for i in range(n + 1)])


def nave_walls(w, b):
    w.zone, w.room = NAVE, 1.0
    low = [(.16, 'glaze', MOSS), (2.4, 'glaze', SEA), (2.62, 'glaze', BLOOD), (SPRING, 'plaster', IVORY)]
    windows = unary_union([arch(fake(k)[0], fake(k)[1], fake(k)[2], fake(k)[3]) for k in range(8)])
    niches = unary_union([box(x - 2.5, UP + .9, x + 2.5, UP + 2.5) for x in offices()])
    face(w, 'S', Y1, X0, X1, 0, low, windows)
    face(w, 'N', Y0, X0, X1, 0, low, unary_union([cuts(b, 'x', Y0), niches]))
    face(w, 'E', X0, Y0, Y1, 0, low, cuts(b, 'y', X0))
    face(w, 'W', X1, Y0, Y1, 0, low, cuts(b, 'y', X1))
    for o in [b.tunnel, b.office, *b.panes, b.corridor, b.store, *b.stairs, b.lift, b.strong]:
        o.reveal(w, floor=o.walk if o.sill - o.walk < .05 else None)
    for o, mat, tint, kind in ((b.office, 'parquet', rgb('#c9b39c'), None), (b.stairs[0], 'concrete', SHADE, None), (b.stairs[1], 'concrete', SHADE, CONCRETE), (b.lift, 'plate', IRON, METAL),
                               (b.strong, 'plate', IRON, METAL)):
        threshold(w, o, mat, tint, kind)
    # Pillars under the ribs. The gallery goes through those of the south wall, and one stands between two windows of the control room.
    w.room = .7
    for k in range(9):
        x = X0 + BAY * k
        a, c = max(X0, x - .45), min(X1, x + .45)
        for y, s in ((Y0, 1), (Y1, -1)):
            parts = [(0, SPRING)] if s < 0 else [(0, UP - .3), (UP, UP + .8), (UP + 2.75, SPRING)] if x == -27 else [(0, UP - .3), (UP, SPRING)]
            for z0, z1 in parts:
                y1 = y + s * .3
                strip(w, [(a, y1, z0), (c, y1, z0)], Z * (z1 - z0), 'plaster', IVORY, inside=(x, MID, z0))
                if a > X0:
                    strip(w, [(a, y, z0), (a, y1, z0)], Z * (z1 - z0), 'plaster', IVORY, inside=(x - 9, y1, z0))
                if c < X1:
                    strip(w, [(c, y, z0), (c, y1, z0)], Z * (z1 - z0), 'plaster', IVORY, inside=(x + 9, y1, z0))
                w.solid((c - a, .32, z1 - z0), ((a + c) / 2, y + s * .15, (z0 + z1) / 2), 0, STONE)
            w.b('glaze', (c - a + .08, .38, 1.1), ((a + c) / 2, y + s * .17, .55), tint=MOSS, bevel=.02, solid=False)
    # Where the vault begins: a ledge with a hidden band of light on it.
    for y, s in ((Y0, 1), (Y1, -1)):
        P = [(0, -.55), (.10, -.55), (.14, -.42), (.34, -.30), (.42, -.12), (.42, .10), (.34, .10), (.34, -.02), (0, -.02)]
        for (d0, e0), (d1, e1) in zip(P, P[1:]):
            strip(w, [(X0, y + s * d0, SPRING + e0), (X1, y + s * d0, SPRING + e0)], (0, s * (d1 - d0), e1 - e0), 'plaster', IVORY,
                  inside=(0, y + s * (3 if d1 >= d0 else 0), SPRING + (-5 if e0 < -.2 else 5 if e1 <= e0 and d1 < d0 else 0)))
        for k in range(8):
            a = X0 + BAY * k + .6
            strip(w, [(a, y + s * .10, SPRING + .02), (a + BAY - 1.2, y + s * .10, SPRING + .02)], (0, s * .16, 0), 'mains', MILK, inside=(0, y, SPRING + 5), lit=False)
    # The false windows of the north wall: milky glass with lamps behind it, so that nobody misses the sun.
    for k in range(8):
        x, r, sill, z1, top = fake(k)
        w.room = .7
        g = arch(x, r, sill, z1)
        c = list(g.exterior.coords)
        if not g.exterior.is_ccw:
            c.reverse()
        for p, q in zip(c, c[1:]):
            strip(w, [(p[0], Y1, p[1]), (q[0], Y1, q[1])], (0, .42, 0), 'plaster', IVORY, inside=(x, Y1, 4))
        w.b('plaster', (r * 2 + .5, .24, .16), (x, Y1 - .04, sill - .06), tint=IVORY, bevel=.02, solid=False)
        # Panes, some of them blind, and a small sun in the half round top.
        gone = random.Random(40 + k)

        def pane(shape, tint):
            dead = gone.random() < .05
            sheet(w, shape, (0, Y1 + .40, 0), (1, 0, 0), Z, (0, -1, 0), 'plain' if dead else 'mains', (.12, .16, .15) if dead else tint, lit=False)
        wide, high = r * 2 / 5, (z1 - sill) / 4
        for i in range(5):
            for j in range(4):
                pane(box(x - r + i * wide, sill + j * high, x - r + (i + 1) * wide, sill + (j + 1) * high), (MILK, SKY)[j == 0 or i in (0, 4)])
        half, core = box(x - r, z1, x + r, z1 + r).intersection(g), Point(x, z1).buffer(.95, 8)
        pane(half.intersection(core), AMBER)
        for i in range(7):
            a0, a1 = math.pi * i / 7, math.pi * (i + 1) / 7
            pane(half.intersection(Polygon([(x, z1), (x + 9 * math.cos(a0), z1 + 9 * math.sin(a0)), (x + 9 * math.cos(a1), z1 + 9 * math.sin(a1))])).difference(core), (HONEY, MILK)[i % 2])
        w.room = .3
        bars = dict(tint=MOSS, bevel=0, solid=False)
        for i in range(6):
            w.b('plate', (.07, .10, z1 - sill), (x - r + i * wide, Y1 + .33, (sill + z1) / 2), **bars)
        for j in range(5):
            w.b('plate', (r * 2, .09, .07), (x, Y1 + .33, sill + j * high), **bars)
        for i in range(1, 7):
            c, d_ = math.cos(math.pi * i / 7), math.sin(math.pi * i / 7)
            w.beam('plate', (x + .95 * c, Y1 + .33, z1 + .95 * d_), (x + r * c, Y1 + .33, z1 + r * d_), .07, .09, tint=MOSS)
        for q in (.95, r - .03):
            w.tube([(x + q * math.cos(math.pi * i / 12), Y1 + .33, z1 + q * math.sin(math.pi * i / 12)) for i in range(13)], .05, 4, mat='plate', tint=MOSS, cap=False)
    # Long panes of the offices nobody works in any more, over the south gallery.
    for x in offices():
        w.room = .5
        z0, z1 = UP + .9, UP + 2.5
        for p, q in (((x - 2.5, z0), (x + 2.5, z0)), ((x + 2.5, z0), (x + 2.5, z1)), ((x + 2.5, z1), (x - 2.5, z1)), ((x - 2.5, z1), (x - 2.5, z0))):
            strip(w, [(p[0], Y0, p[1]), (q[0], Y0, q[1])], (0, -.2, 0), 'plaster', IVORY, inside=(x, Y0, (z0 + z1) / 2))
        sheet(w, box(x - 2.5, z0, x + 2.5, z1), (0, Y0 - .18, 0), (1, 0, 0), Z, (0, 1, 0), 'mains', MILK, lit=False)
        for i in range(6):
            w.b('plate', (.07, .08, z1 - z0), (x - 2.5 + i, Y0 - .12, (z0 + z1) / 2), tint=MOSS, bevel=0, solid=False)
        for z in (z0 + .03, z0 + .95, z1 - .03):
            w.b('plate', (5, .08, .07), (x, Y0 - .12, z), tint=MOSS, bevel=0, solid=False)
    # Bars in the windows of the control room.
    for o in b.panes:
        for i in range(4):
            w.b('plate', (.06, .08, o.height), (o.at - o.width / 2 + o.width * i / 3, Y0 - .15, o.sill + o.height / 2), tint=MOSS, bevel=0, solid=False)
        for z in (o.sill + .03, o.sill + 1.2, o.sill + o.height - .03):
            w.b('plate', (o.width, .08, .06), (o.at, Y0 - .15, z), tint=MOSS, bevel=0, solid=False)
    w.room = 1.0
    ends(w)
    # What stops people and shots.
    b.block(w, 'x', Y0, CONTROL[0] - 3.9, CONTROL[2] + .2, UP, 8.6, -.3, 0, kind=STONE)
    b.block(w, 'y', X0, Y0, Y1, 0, SPRING + .5, -1.1, 0, kind=STONE)
    b.block(w, 'y', X1, Y0, Y1, 0, SPRING + .5, 0, 1.2, kind=STONE)
    w.solid((X1 - X0, .6, SPRING + 1), (0, Y1 + .3, (SPRING + 1) / 2), 0, STONE)
    for x in (X0 - .5, X1 + .5):
        w.solid((1.0, Y1 - Y0, 8), (x, MID, SPRING + 4), 0, STONE)


def offices():
    return [X0 + BAY * (k + .5) for k in range(2, 7)]


def ends(w):
    """The two half round walls over the ends: a painted sun in the west, a giant fan in the east."""
    r = (Y1 - Y0) / 2
    half = Polygon([bow(t) for t in ANGLES])
    w.room = .8
    cy, cz = MID, SPRING - .6
    for i in range(24):
        a0, a1 = math.pi * i / 24, math.pi * (i + 1) / 24
        ray = Polygon([(cy, cz), (cy + 40 * math.cos(a0), cz + 40 * math.sin(a0)), (cy + 40 * math.cos(a1), cz + 40 * math.sin(a1))]).difference(Point(cy, cz).buffer(3.1, 24)).intersection(half)
        sheet(w, ray, (X0, 0, 0), (0, 1, 0), Z, (1, 0, 0), 'plaster', (rgb('#e3b45c'), IVORY, rgb('#c9674a'), IVORY)[i % 4])
    sheet(w, Point(cy, cz).buffer(3.1, 24).intersection(half), (X0, 0, 0), (0, 1, 0), Z, (1, 0, 0), 'plaster', rgb('#d98a3c'))
    hole = Point(MID, 12.6).buffer(2.2, 14)
    sheet(w, half.difference(hole), (X1, 0, 0), (0, 1, 0), Z, (-1, 0, 0), 'plaster', IVORY)
    m = xf((X1, MID, 12.6), (0, -90, 0))
    hoop(w, [(2.28, -.9), (2.18, -.9), (2.18, .12), (2.5, .12), (2.5, -.05), (2.28, -.05)], 32, m, tint=MOSS)
    sheet(w, Point(MID, 12.6).buffer(2.2, 7), (X1 + .88, 0, 0), (0, 1, 0), Z, (-1, 0, 0), 'plain', (.03, .03, .03), lit=False)
    for i in range(3):
        a = math.tau * i / 3 + .5
        w.beam('plate', tuple(m @ Vector((0, 0, .02))), tuple(m @ Vector((2.3 * math.cos(a), 2.3 * math.sin(a), .02))), .10, .16, tint=MOSS)
    w.room = 1.0


def disc(x, y, r, n=28):
    return Point(x, y).buffer(r, n // 4)


def nave_floor(w):
    """Small tiles with a chequered way along the hall, and a ring round each machine."""
    w.zone, w.room = NAVE, 1.0
    r = box(X0, Y0, X1, Y1)
    gone = unary_union([box(x - 1.5, WELL[0], x + 1.5, WELL[1]) for x in WELLS] + [disc(OPEN, AXIS, PIT, 40)])
    whole = r.difference(gone)
    done = Polygon()

    def lay(shape, mat, tint, **k):
        nonlocal done
        flat(w, shape.intersection(whole).difference(done), 0, True, mat, tint, **k)
        done = unary_union([done, shape])
    for x in GENS:
        lay(disc(x, AXIS, 3.35, 40).difference(disc(x, AXIS, 2.6)), 'plate', MACHINE)
        lay(disc(x, AXIS, 3.95, 40), 'glaze', BLOOD)
        lay(disc(x, AXIS, 4.15, 40), 'glaze', IVORY)
    lay(box(EAST - 2.1, Y0, EAST + 2.1, 96.4), 'plate', IRON)             # the rails' bed
    lay(box(X0, 84, X1, 87), 'marble', None)
    lay(box(X0, 83.6, X1, 84), 'glaze', MOSS)
    lay(box(X0, 87, X1, 87.4), 'glaze', MOSS)
    lay(r.difference(box(X0 + .8, Y0 + .8, X1 - .8, Y1 - .8)), 'glaze', MOSS)
    lay(r, 'glaze', rgb('#d9bf97'))
    # The edges of the holes.
    for x in WELLS:
        c = [(x - 1.5, WELL[0]), (x + 1.5, WELL[0]), (x + 1.5, WELL[1]), (x - 1.5, WELL[1])]
        for p, q in ((c[3], c[0]), (c[0], c[1]), (c[1], c[2])):
            strip(w, [(*p, -SLAB), (*q, -SLAB)], Z * SLAB, 'concrete', PALE, inside=(x, 97, 0))
    ring = list(disc(OPEN, AXIS, PIT, 40).exterior.coords)
    for p, q in zip(ring, ring[1:]):
        strip(w, [(*p, -SLAB), (*q, -SLAB)], Z * SLAB, 'plate', SUN, inside=(OPEN, AXIS, 0))
    # For feet: squares of half a metre.
    n = 2
    kind = np.full(((Y1 - Y0) * n, (X1 - X0) * n), STONE)
    for j in range(kind.shape[0]):
        for i in range(kind.shape[1]):
            if gone.contains(Point(X0 + (i + .5) / n, Y0 + (j + .5) / n)):
                kind[j, i] = -1
    for i, j, a, b, k in rectangles(kind):
        w.floor((a / n, b / n), (X0 + (i + a / 2) / n, Y0 + (j + b / 2) / n), 0, thick=SLAB, kind=k)
    # Rails for wagons, from the gate to the crane.
    for s in (-.72, .72):
        w.b('steel', (.09, 96.0 - 66.5, .07), (EAST + s, (96.0 + 66.5) / 2, .03), bevel=0, solid=False)
    w.b('steel', (1.7, .3, .5), (EAST, 96.2, .25), bevel=.02)
    # Railings round the stairs down and round the open machine.
    for x in WELLS:
        a, c, y = x - 1.58, x + 1.58, WELL[0] - .08
        rail(w, (a, WELL[1], 0), (a, y, 0), (c, y, 0), (c, WELL[1], 0))
    # Torn open on the west side.
    rail(w, *[(OPEN + 3.12 * math.cos(t), AXIS + 3.12 * math.sin(t), 0) for t in (math.pi + math.tau * i / 20 for i in range(1, 20))], gap=9)


def track(w):
    """What the crane rolls on, along both walls."""
    a, b, z = -18.4, X1, 8.45
    w.room = .4
    for y, s in ((Y0, 1), (Y1, -1)):
        yy = y + s * .45
        w.beam('steel', (a, yy, z - .04), (b, yy, z - .04), .07, .08)
        for size, at in (((b - a, .34, .04), z - .10), ((b - a, .34, .04), z - .66), ((b - a, .03, .54), z - .38)):
            w.b('plate', size, ((a + b) / 2, yy, at), tint=SUN, bevel=0, solid=False)
        for k in range(2, 9):
            x = min(X0 + BAY * k, X1 - .2)
            w.prism([(-.17, -.70), (.45, -.70), (.45, -1.30)] if s < 0 else [(.17, -.70), (-.45, -1.30), (-.45, -.70)], .20, 0, m=xf((x, yy, z), (0, 0, 90)), axis='Y', mat='plate', tint=SUN)
        w.b('plate', (.12, .36, .36), (a + .06, yy, z + .12), tint=BLOOD, bevel=.02, solid=False)
    w.room = 1.0


def threshold(w, o, mat, tint=None, kind=None):
    """The floor inside an opening. `kind`: what it sounds like, where no other floor reaches into it."""
    a, b, c, e = o.at - o.width / 2, o.at + o.width / 2, o.c + o.d0, o.c + o.d1
    x0, y0, x1, y1 = (a, c, b, e) if o.axis == 'x' else (c, a, e, b)
    flat(w, box(x0, y0, x1, y1), o.walk, True, mat, tint)
    if kind is not None:
        w.floor((x1 - x0 + .1, y1 - y0 + .1), ((x0 + x1) / 2, (y0 + y1) / 2), o.walk, thick=.4, kind=kind)


# ------------------------------------------------------------------ the gallery
def gallery(w):
    """A steel walk round three sides, with stairs."""
    w.zone, w.room = NAVE, .7
    z, t = UP, .24
    parts = unary_union([box(X0, Y0, X1, Y0 + WIDE), box(X0, Y0, X0 + WIDE, Y1), box(X1 - WIDE, Y0, X1, Y1),
                         box(-24, Y0 + WIDE, -22, 83.2), box(X0 + WIDE, 100.65, -30, Y1), box(30, 100.65, X1 - WIDE, Y1)])
    flat(w, parts, z, True, 'plate', IRON)
    flat(w, parts, z - t, False, 'plate', BELLY)
    for q in polys(parts):
        c = list(shapely.geometry.polygon.orient(q).exterior.coords)
        for p, e in zip(c, c[1:]):
            m = ((p[0] + e[0]) / 2, (p[1] + e[1]) / 2)
            if min(m[0] - X0, X1 - m[0], m[1] - Y0, Y1 - m[1]) < .05:
                continue
            out = Vector((e[1] - p[1], p[0] - e[0], 0)).normalized()
            strip(w, [(*p, z - t - .12), (*e, z - t - .12)], Z * (t + .14), 'plate', SUN, inside=Vector((*m, z)) + out)
    for x, y, a, b in ((0, Y0 + WIDE / 2, X1 - X0, WIDE), (X0 + WIDE / 2, (Y0 + WIDE + Y1) / 2, WIDE, Y1 - Y0 - WIDE), (X1 - WIDE / 2, (Y0 + WIDE + Y1) / 2, WIDE, Y1 - Y0 - WIDE),
                       (-23, (Y0 + WIDE + 83.2) / 2, 2, 83.2 - Y0 - WIDE), ((X0 + WIDE - 30) / 2, (100.65 + Y1) / 2, -30 - X0 - WIDE, Y1 - 100.65),
                       ((X1 - WIDE + 30) / 2, (100.65 + Y1) / 2, X1 - WIDE - 30, Y1 - 100.65)):
        w.floor((a, b), (x, y), z, thick=t, kind=METAL)
    # Brackets.
    for k in range(25):
        x = X0 + 1.5 + k * 3 - (0 if k else 0)
        if abs(x - EAST) > 2.4 and abs(((x - X0) % BAY) - 0) > .6 and x < X1 - 2:
            w.prism([(0, z - t), (WIDE - .1, z - t), (WIDE - .1, z - t - .16), (0, z - t - 1.1)], .10, bevel=0, m=xf((x, Y0, 0)), mat='plate', tint=BELLY)
    for y in (84, 88, 90, 94.2, 97, 100):
        if not 83.5 < y < 87.5:
            w.prism([(0, z - t), (-WIDE + .1, z - t), (-WIDE + .1, z - t - .16), (0, z - t - 1.1)], .10, bevel=0, m=xf((X0, y, 0), (0, 0, 90)), mat='plate', tint=BELLY)
            w.prism([(0, z - t), (WIDE - .1, z - t), (WIDE - .1, z - t - .16), (0, z - t - 1.1)], .10, bevel=0, m=xf((X1, y, 0), (0, 0, 90)), mat='plate', tint=BELLY)
    # Railings along the free edges.
    e = .05
    y = Y0 + WIDE - e
    for path in (((-30, 100.65 + e), (X0 + WIDE - e, 100.65 + e), (X0 + WIDE - e, y), (-24 + e, y), (-24 + e, 83.2 - e), (-22, 83.2 - e)),
                 ((-22, y), (X1 - WIDE + e, y), (X1 - WIDE + e, 100.65 + e), (30, 100.65 + e))):
        rail(w, *[(*p, z) for p in path], gap=1.6)
    # Three flights of steel stairs up to it.
    for x0, x1, yy in ((-14, -22, 82.25), (-22, -30, 101.6), (22, 30, 101.6)):
        steps(w, (x0, yy, 0), (x1, yy, z), 1.86, 28)
    w.room = 1.0


def steps(w, a, b, width, n, tint=SUN, walls=(1, 1)):
    """Open steel stairs with railings. walls: on which sides (left, right of the way up) there is a railing."""
    a, b = Vector(a), Vector(b)
    d = Vector((b.x - a.x, b.y - a.y, 0))
    L = d.length
    d.normalize()
    left = Vector((-d.y, d.x, 0))
    yaw = math.degrees(math.atan2(d.y, d.x))
    for i in range(n):
        p = a.lerp(b, (i + .5) / n)
        w.b('plate', (L / n + .03, width - .06, .05), (p.x, p.y, a.z + (b.z - a.z) * (i + 1) / n - .025), yaw, tint=IRON, bevel=0, solid=False)
    m = (a + b) / 2
    w.floor((L, width), (m.x, m.y), a.z, b.z, yaw, thick=.2, kind=METAL)
    for s, on in ((1, walls[0]), (-1, walls[1])):
        o = left * s * (width / 2 - .03)
        w.beam('plate', a + o + Z * .02, b + o - Z * .14, .06, .30, tint=tint)
        if on:
            w.rail([a + o + d * .1 + Z * .12, b + o], 1.0, 1.8, tint, 'plain', solid=False)
            k = 6
            for i in range(k):
                p = a.lerp(b, (i + .5) / k) + o
                z0, z1 = a.z + (b.z - a.z) * i / k, a.z + (b.z - a.z) * (i + 1) / k + 1.0
                w.solid((L / k, .08, z1 - z0), (p.x, p.y, (z0 + z1) / 2), yaw, METAL, 2)


# ------------------------------------------------------------------ the cellar
def cellar(w):
    w.zone, w.room = CELLAR, .8
    r = box(X0, Y0, X1, Y1)
    gone = unary_union([box(x - 1.5, WELL[0], x + 1.5, WELL[1]) for x in WELLS] + [disc(OPEN, AXIS, PIT, 40)])
    walls = [(DEEP + 1.4, 'concrete', MOSS), (-SLAB, 'concrete', SHADE)]
    lined(w, X0, Y0, X1, Y1, DEEP, -SLAB, walls, None, None)
    flat(w, r, DEEP, True, 'concrete', SHADE)
    flat(w, r.difference(gone), -SLAB, False, 'concrete', PALE)
    w.floor((X1 - X0, Y1 - Y0), (0, MID), DEEP, thick=.5, kind=CONCRETE)
    hull(w, X0, Y0, X1, Y1, DEEP - .5, -.02)
    # Beams under the ceiling, and pillars.
    w.room = .5
    for k in range(1, 8):
        x = X0 + BAY * k
        gap = (WELL[0] - .06, WELL[1] + .06) if x in WELLS else (AXIS - PIT - .1, AXIS + PIT + .1) if x == OPEN else (AXIS, AXIS)
        for y0, y1 in ((Y0, gap[0]), (gap[1], Y1)):
            w.b('concrete', (.5, y1 - y0, .5), (x, (y0 + y1) / 2, -SLAB - .25), tint=SHADE, bevel=0, solid=False)
        for y in (87.5, 99.5):
            if y > 90 and x in WELLS:
                continue
            w.b('concrete', (.7, .7, -SLAB - DEEP), (x, y, (DEEP - SLAB) / 2), tint=SHADE, bevel=.04)
            w.b('concrete', (.74, .74, .5), (x, y, DEEP + .7), tint=SUN, bevel=.02, solid=False)
    # Stairs down from the hall.
    for x in WELLS:
        w.room = .7
        flight(w, (x, 92.3, DEEP), (x, WELL[1], 0), 2.9, 32, tint=STEP)
        w.floor((3.0, .3), (x, WELL[1] + .1), 0, thick=.4, kind=CONCRETE)
        for s in (-1, 1):
            w.rail([(x + s * 1.4, 92.5, DEEP), (x + s * 1.4, 100.9, 0)], .95, 1.6, SUN, 'plain', solid=False)
            for i in range(5):
                y = 92.3 + (i + .5) * (WELL[1] - 92.3) / 5
                z = DEEP * (1 - (i + .5) / 5)
                w.solid((.08, (WELL[1] - 92.3) / 5, 2.1), (x + s * 1.44, y, z + .3), 0, METAL, 2)
    w.room = .8
    for i, x in enumerate(GENS):
        snail(w, x, x == OPEN)
    w.room = 1.0


def snail(w, cx, opened):
    """The turbine under a generator: water comes through a pipe from the lake and runs round in a spiral."""
    z, n = -4.15, 26
    pts, rs = [(cx + 2.75, Y1, z), (cx + 2.75, 98, z), (cx + 2.75, 94.6, z)], [1.2, 1.2, 1.18]
    for i in range(n + 1):
        t = i / n
        a = -math.radians(335) * t
        r = 2.75 - .75 * t
        pts.append((cx + r * math.cos(a), AXIS + r * math.sin(a), z))
        rs.append(1.16 - .74 * t)
    w.tube(pts, rs, 14, mat='plate', tint=MACHINE)
    for y in (Y1 - .15, 98.4):
        w.lathe([(1.2, -.12), (1.5, -.12), (1.5, .12), (1.2, .12)], 20, m=xf((cx + 2.75, y, z)), axis='Y', mat='plate', tint=IRON)
    for a in (20, 80, 150, 215, 275):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        w.b('concrete', (.9, .7, 1.4), (cx + 2.4 * c, AXIS + 2.4 * s, DEEP + .6), a, tint=SHADE, bevel=.03, solid=False)
    w.b('concrete', (1.6, .9, 1.2), (cx + 2.75, 100.6, DEEP + .4), tint=SHADE, bevel=.03, solid=False)
    # The wheel's house in the middle; from the open machine one looks right onto the blades.
    top = -2.75 if opened else -SLAB
    w.lathe([(1.7, DEEP), (1.7, -3.2), (1.9, -3.1), (1.9, -2.9), (1.55, -2.85), (1.55, top)] + ([(1.35, top), (1.35, -3.3), (0, -3.3)] if opened else []), 24, m=xf((cx, AXIS, 0)), mat='plate', tint=MACHINE)
    if opened:
        w.lathe([(0, -2.75), (.34, -2.85), (.42, -3.3)], 14, m=xf((cx, AXIS, 0)), mat='plate', tint=SUN)
        for i in range(9):
            a = math.tau * i / 9
            w.beam('plate', (cx + .34 * math.cos(a), AXIS + .34 * math.sin(a), -3.0), (cx + 1.32 * math.cos(a + .5), AXIS + 1.32 * math.sin(a + .5), -3.16), .30, .05, tint=SUN, up=(math.cos(a), math.sin(a), 1.4))
        w.round(3.3, -3.1 - DEEP, (cx, AXIS, DEEP), METAL)
        for size in ((6.0, 2.2), (2.2, 6.0), (4.6, 4.6)):
            w.floor(size, (cx, AXIS), -3.1, thick=.4, kind=METAL)
    else:
        w.round(3.4, -3.0 - DEEP, (cx, AXIS, DEEP), METAL)
        w.round(1.6, -SLAB - DEEP, (cx, AXIS, DEEP), METAL)
        w.cyl(.28, 1.4, seg=12, bevel=0, m=xf((cx, AXIS, -1.2)), mat='steel')
    w.solid((2.5, Y1 - 95, 2.5), (cx + 2.75, (Y1 + 95) / 2, z), 0, METAL)


# ------------------------------------------------------------------ tunnels, stairs, lift, the rooms at the sides
def tunnels(w):
    w.room = .9
    X = Vector((1, 0, 0))
    for x, zone in ((EAST, TUNNEL), (WEST, CREW)):
        w.zone = zone
        a, b, y0, y1 = x - GATE / 2, x + GATE / 2, 71.75, Y0 - .6 if x == EAST else Y0
        flat(w, box(a, 69.2, b, Y0), .012, True, 'concrete', SHADE)
        flat(w, box(a, y0, b, y1), GATE, False, 'concrete', PALE)
        for side, line in (('E', a), ('W', b)):
            face(w, side, line, y0, y1, 0, [(1.3, 'glaze', SEA), (1.5, 'glaze', BLOOD), (GATE, 'concrete', PALE)])
        w.floor((GATE, Y0 - 69.4), (x, (Y0 + 69.4) / 2), .01, thick=.4, kind=CONCRETE)
        for y in (72.6, 75.0, 77.4):
            for s in (-1, 1):
                w.b('concrete', (.16, .4, GATE - .18), (x + s * (GATE / 2 - .08), y, GATE / 2 - .09), tint=PALE, bevel=0, solid=False)
            w.b('concrete', (GATE, .4, .18), (x, y, GATE - .09), tint=PALE, bevel=0, solid=False)
    w.room = 1.0


def tower(w):
    """Ten flights round a narrow gap, from the hall past the gallery to the road."""
    w.zone, w.room = STAIRS, .8
    x0, y0, x1, y1 = TOWER
    b = w.doors
    walls = [(CREST, 'concrete', PALE)]
    doors = cuts(b, 'y', X0)
    lined(w, x0, y0, x1, y1, 0, CREST, walls, ('concrete', SHADE), None, {'E': doors})
    a, c = x0 + 1.3, HOLE               # the flights lie between the landings
    south, north = (y0, y0 + 1.9), (y1 - 1.9, y1)
    levels = [0, UP / 2] + [UP + (CREST - UP) * i / 8 for i in range(9)]
    stone = dict(top=('concrete', STEP), under=('concrete', PALE), kind=CONCRETE)
    for i, (z0, z1) in enumerate(zip(levels, levels[1:])):
        lane = south if i % 2 == 0 else north
        y = sum(lane) / 2
        p, q = ((c, y, z0), (a, y, z1)) if i % 2 == 0 else ((a, y, z0), (c, y, z1))
        n = 14 if i < 2 else 13
        flight(w, p, q, 1.9, n, tint=STEP, sides=(1, 1))
        if i % 2 == 0:
            slab(w, x0, y0, a, y1, z1, .2, open_='E', **stone)
        elif i < 9:
            slab(w, c, y0, x1, y1, z1, .2, open_='W', **stone)
        mid = (y0 + 1.96) if i % 2 == 0 else (y1 - 1.96)
        w.rail([(p[0], mid, z0), (q[0], mid, z1)], .95, 1.4, SUN, 'plain', solid=False)
    w.floor((x1 - x0, y1 - y0), ((x0 + x1) / 2, (y0 + y1) / 2), 0, thick=.5, kind=CONCRETE)
    w.solid((c - a - .1, .12, CREST + 1), ((a + c) / 2, (y0 + y1) / 2, (CREST + 1) / 2), 0, METAL, 2)
    hull(w, x0, y0, x1, y1, 0, 18, sides='NSW')
    b.block(w, 'y', X0, y0, y1, 0, 18, x1 - X0, x1 - X0 + .3, kind=CONCRETE)
    # How high one is, on the wall one walks towards.
    for i, z in enumerate((0, *levels[2:-1:2])):
        w.decal(f'm{i}', 1.1, (x1 - .01, y1 - 1.0, z + 1.75), (-1, 0, 0))
    # Two eyes that look into the lake.
    for z in (levels[5] + 1.7, levels[7] + 1.7):
        m = xf((x0 + .65, y1, z), (90, 0, 0))
        hoop(w, [(.54, .06), (.54, -.10), (.36, -.10), (.36, .06)], 20, m, tint=MOSS)
        sheet(w, Point(x0 + .65, z).buffer(.37, 5), (0, y1 - .02, 0), (1, 0, 0), Z, (0, -1, 0), 'water', lit=False)
    w.decal('glass', .5, (x0 + 1.35, y1, levels[5] + 1.6), (0, -1, 0))
    w.room = 1.0


def shaft(w):
    """The well of the freight lift. The platform is the game's: it moves."""
    w.zone, w.room = LIFT, .7
    x0, y0, x1, y1 = SHAFT
    lined(w, x0, y0, x1, y1, -.45, CREST, [(4.2, 'concrete', PALE), (CREST, 'concrete', SHADE)], ('concrete', SHADE), None, {'W': unary_union([cuts(w.doors, 'y', X1), box(y0, -1, y0, 0)])})
    w.floor((x1 - x0, y1 - y0), ((x0 + x1) / 2, (y0 + y1) / 2), -.45, thick=.5, kind=CONCRETE)
    hull(w, x0, y0, x1, y1, -1, 18, sides='NSE')
    w.solid((.6, y1 - y0, 18 - SPRING), (x0 - .3, (y0 + y1) / 2, (18 + SPRING) / 2), 0, CONCRETE)
    for y in (y0 + .12, y1 - .12):
        for x in (x0 + 1.2, x1 - 1.2):
            w.b('steel', (.14, .16, CREST + .5), (x, y, CREST / 2), bevel=0, solid=False)
    for i in range(7):
        z = 2.2 + i * 3.6
        for y in (y0 + .10, y1 - .10):
            w.b('steel', (x1 - x0, .10, .16), ((x0 + x1) / 2, y, z), bevel=0, solid=False)
    for x in (x0 + 1.2, x1 - 1.2):
        w.lathe([(0, -.45), (.22, -.45), (.22, -.38), (.12, -.36), (.12, -.1), (.2, -.06), (0, -.06)], 12, m=xf((x, (y0 + y1) / 2, 0)), mat='plate', tint=SUN)
    w.room = 1.0


def strong(w):
    """Steel plates on all sides, and one door."""
    w.zone = STRONG
    x0, y0, x1, y1 = SHAFT[0], 88, SHAFT[0] + 10, 98
    lined(w, x0, y0, x1, y1, 0, 3.6, [(3.6, 'plate', rgb('#7e8a84'))], ('plate', IRON), ('plate', rgb('#8b948e')), {'W': cuts(w.doors, 'y', X1)})
    w.floor((x1 - x0, y1 - y0), ((x0 + x1) / 2, (y0 + y1) / 2), 0, thick=.5, kind=METAL)
    hull(w, x0, y0, x1, y1, -.5, 4.2, sides='NSE')
    w.solid((x1 - x0 + 1.2, y1 - y0 + 1.2, .6), ((x0 + x1) / 2, (y0 + y1) / 2, 3.9), 0, CONCRETE)
    w.room = .5
    for y in (y0 + .06, y1 - .06):
        for i in range(6):
            w.b('plate', (.16, .12, 3.6), (x0 + 1 + i * 1.6, y, 1.8), tint=IRON, bevel=0, solid=False)
    for i in range(4):
        w.b('plate', (x1 - x0, .2, .16), ((x0 + x1) / 2, y0 + 1.6 + i * 2.27, 3.52), tint=IRON, bevel=0, solid=False)
    w.room = 1.0


def office(w):
    """The control room between the valley and the hall, and the little room behind the steel stairs."""
    w.zone = OFFICE
    b = w.doors
    x0, y0, x1, _ = CONTROL
    y1, z1 = Y0 - .3, 8.4
    slits = unary_union([box(x - .9, SILL, x + .9, HEAD) for x in WINDOWS])
    walls = [(UP + .12, 'panel', rgb('#a97f66')), (UP + 1.0, 'panel', None), (z1, 'plaster', rgb('#b9cdb6'))]
    lined(w, x0, y0, x1, y1, UP, z1, walls, ('parquet', rgb('#c9b39c')), ('plaster', IVORY),
          {'N': cuts(b, 'x', Y0), 'S': slits, 'W': cuts(b, 'y', x0)})
    b.vestibule.reveal(w, floor=UP)
    threshold(w, b.vestibule, 'parquet', rgb('#c9b39c'))
    for x in WINDOWS:
        A = lambda s, z, back: (x + s * .9, y0 if back else front(z) - .01, z)
        P = lambda *q: quad(w, *q, 'concrete', PALE)
        P(A(-1, SILL, 0), A(1, SILL, 0), A(1, SILL, 1), A(-1, SILL, 1))
        P(A(1, HEAD, 0), A(-1, HEAD, 0), A(-1, HEAD, 1), A(1, HEAD, 1))
        P(A(-1, HEAD, 0), A(-1, SILL, 0), A(-1, SILL, 1), A(-1, HEAD, 1))
        P(A(1, SILL, 0), A(1, HEAD, 0), A(1, HEAD, 1), A(1, SILL, 1))
        for i in range(4):
            w.b('steel', (.05, .05, HEAD - SILL), (x - .9 + .6 * i, 74.2, (SILL + HEAD) / 2), bevel=0, solid=False)
        w.b('steel', (1.8, .05, .05), (x, 74.2, SILL + .9), bevel=0, solid=False)
    # The entry from the steel stairs.
    v0, v1 = x0 - 3.9, x0 - .2
    way = box(DOOR - .65, UP, DOOR + .65, UP + 2.2)
    lined(w, v0, y0, v1, y1, UP, z1, [(UP + 1.3, 'glaze', SEA), (z1, 'plaster', IVORY)], ('concrete', SHADE), ('plaster', IVORY), {'S': way, 'E': cuts(b, 'y', x0)})
    A = lambda s, z, back: (DOOR + s * .65, y0 if back else front(z) - .01, z)
    t = UP + 2.2
    quad(w, A(-1, UP, 0), A(1, UP, 0), A(1, UP, 1), A(-1, UP, 1), 'concrete', SHADE)
    quad(w, A(1, t, 0), A(-1, t, 0), A(-1, t, 1), A(1, t, 1), 'concrete', PALE)
    quad(w, A(-1, t, 0), A(-1, UP, 0), A(-1, UP, 1), A(-1, t, 1), 'concrete', PALE)
    quad(w, A(1, UP, 0), A(1, t, 0), A(1, t, 1), A(1, UP, 1), 'concrete', PALE)
    # Solids: floor, the wall to the valley with its slits, the walls between.
    f = front(UP)
    w.floor((x1 - v0 + .3, Y0 - y0), ((v0 + x1) / 2, (y0 + Y0) / 2), UP, thick=.8, kind=WOOD)
    w.floor((1.3, y0 - f + .3), (DOOR, (y0 + f - .3) / 2), UP, thick=.8, kind=CONCRETE)
    holes = [(x, 1.8, SILL, HEAD) for x in WINDOWS] + [(DOOR, 1.3, UP, UP + 2.2)]
    at = v0 - .3
    for x, wide, lo, hi in sorted(holes) + [(x1 + .05, .1, 0, 0)]:
        a = x - wide / 2
        w.solid((a - at, y0 - f, 8.6 - UP), ((a + at) / 2, (y0 + f) / 2, (8.6 + UP) / 2), 0, CONCRETE)
        for z0, z in ((UP, lo), (hi, 8.6)):
            if z - z0 > .05 and hi:
                w.solid((wide, y0 - f, z - z0), (x, (y0 + f) / 2, (z + z0) / 2), 0, CONCRETE)
        at = x + wide / 2
    # The camera behind somebody in here stays in the room.
    for x in WINDOWS:
        w.solid((1.8, .1, HEAD - SILL), (x, y0 - .1, (SILL + HEAD) / 2), 0, METAL, 4)
    for o in b.panes:
        w.solid((o.width, .1, o.height), (o.at, Y0 - .15, o.sill + o.height / 2), 0, METAL, 4)
    b.block(w, 'y', x0, y0, y1, UP, 8.6, -.2, 0, kind=WOOD)
    w.solid((.3, Y0 - y0, 8.6 - UP), (v0 - .15, (y0 + Y0) / 2, (8.6 + UP) / 2), 0, CONCRETE)
    w.solid((x1 - v0, Y0 - f, .3), ((v0 + x1) / 2, (Y0 + f) / 2, 8.55), 0, CONCRETE)


def crew(w):
    """Behind the west gate: the guard's room, a workshop, a canteen, bunks, showers and a store."""
    b = w.doors
    tiled = lambda c, up=1.5: [(up, 'glaze', c), (None, 'plaster', IVORY)]
    ceil = ('plaster', IVORY)
    g = Building(6, 8)
    s = g.storey(0, 4.6, .5)
    s.paint('G', 0, 0, 6, 8)
    s.finish = {'G': Finish(('concrete', SHADE), [(1.5, 'glaze', SEA), (1.7, 'glaze', BLOOD), (None, 'concrete', PALE)], ('concrete', PALE), zone=CREW)}
    g.door('x', 0, 3.0, 0, GATE, GATE, d0=-.6, d1=0, jamb=('concrete', PALE))
    g.door('y', 6, 6.5, 0, 2.6, 2.8, d0=0, d1=1.0)
    q = Building(19, 19)
    r = q.storey(0, 3.2, .5)
    for c, *a in (('c', 0, 5, 19, 8), ('W', 0, 0, 12, 5), ('C', 0, 8, 8, 19), ('B', 8, 8, 14, 14), ('L', 14, 8, 19, 14), ('R', 8, 14, 19, 19)):
        r.paint(c, *a)
    r.finish = {
        'c': Finish(('glaze', rgb('#b9b3a4')), [(1.5, 'glaze', SEA), (1.62, 'glaze', BLOOD), (None, 'plaster', IVORY)], ceil, zone=CREW),
        'W': Finish(('concrete', SHADE), tiled(rgb('#b7c4b4'), 1.2), ('concrete', PALE), zone=CREW),
        'C': Finish(('glaze', rgb('#d8a878')), [(1.1, 'panel', rgb('#c9ab90')), (None, 'plaster', rgb('#e6cf9c'))], ceil, rail=('panel', rgb('#c9ab90')), zone=CREW),
        'B': Finish(('parquet', rgb('#b9a08c')), [(1.1, 'plaster', rgb('#8fa79a')), (None, 'plaster', IVORY)], ceil, skirt=('panel', None), zone=CREW),
        'L': Finish(('glaze', rgb('#7f9a96')), tiled(rgb('#d6e2dc'), 2.1), ceil, zone=CREW),
        'R': Finish(('concrete', SHADE), [(None, 'concrete', PALE)], ('concrete', PALE), zone=CREW)}
    d = q.door
    out = dict(jamb=('plaster', IVORY))
    d('y', 19, 6.5, 0, 3.0, 3.2, d0=0, d1=1.0, **out)
    d('y', 19, 16.5, 0, 2.4, 2.8, d0=0, d1=1.0, **out)
    d('y', 0, 6.5, 0, 2.6, 2.8, d0=-1.0, d1=0, **out)
    d('x', 5, 3.5, 0, 1.3)
    d('x', 5, 9.5, 0, 1.3)
    d('x', 8, 3.0, 0, 2.2, 2.4)
    d('x', 8, 10.5, 0, 1.3)
    d('x', 8, 16.5, 0, 1.3)
    d('y', 14, 11.5, 0, 1.3)
    d('x', 14, 16.5, 0, 1.3)
    d('y', 8, 16.5, 0, 1.3)
    for h, x in ((g, WEST - 3), (q, -56)):
        with w.at(x, Y0, 0):
            for t in h.storeys:
                t.plan()
                t.build(w)
                t.solids(w)
    b.guard.reveal(w, floor=0)
    flat(w, box(WEST - GATE / 2, Y0 - .02, WEST + GATE / 2, Y0 + .02), 0, True, 'concrete', SHADE)
    w.zone = CREW
    for x0, x1, o in ((-57, -56, b.guard), (X0 - 1, X0, b.corridor), (X0 - 1, X0, b.store)):
        flat(w, box(x0, o.at - o.width / 2, x1, o.at + o.width / 2), 0, True, 'concrete', SHADE)
    w.floor((1.0, 8), (-56.5, 83), 0, thick=.5, kind=CONCRETE)
    w.floor((1.0, Y1 - Y0), (X0 - .5, MID), 0, thick=.5, kind=CONCRETE)
    b.block(w, 'y', -56, Y0, 98, 0, 4.6, -1.0, 0, kind=STONE)
    hull(w, WEST - 3, Y0, WEST + 3, 87, 0, 5.2, sides='NW')
    hull(w, -56, Y0, X0 - 1, 98, 0, 3.8, sides='N')
    w.solid((7.6, 8.6, .6), (WEST, 83, 4.9), 0, CONCRETE)
    w.solid((20.4, 20, .6), (-46.5, 88.5, 3.5), 0, CONCRETE)


# ------------------------------------------------------------------ putting it together
def build(tex, mats, furnished=True):
    atlas = json.load(open(f'{tex}/power.json'))
    w = World(atlas, 31)
    w.trim = None
    w.fonts = os.path.join(os.path.dirname(os.path.abspath(tex)), 'fonts')
    w.doors = openings()
    d = Dressing(w, mats, tex)
    if furnished:
        import powerhouse_rooms as rooms
        rooms.kit(d)          # while the scene is still empty: joining parts is slow in a full one
    vault(w)
    nave_walls(w, w.doors)
    nave_floor(w)
    track(w)
    gallery(w)
    cellar(w)
    tunnels(w)
    tower(w)
    shaft(w)
    strong(w)
    office(w)
    crew(w)
    if furnished:
        rooms.dress(d)
    w.flush()
    return w, d


def main():
    tex, out = (os.path.abspath(p) for p in sys.argv[1:3])
    bl.reset()
    mats = materials(tex, 'power')
    w, d = build(tex, mats, '--bare' not in sys.argv)
    n = len(w.parts)
    ob = merge(w.parts, mats)
    ob.name = 'power'
    names, rows = d.table()
    size = {k: sum(len(p.vertices) - 2 for p in d.kit[k].polygons) for k in names}
    print('parts', n, 'triangles', triangles(ob), 'boxes', len(w.boxes), 'cylinders', len(w.cyls), 'floors', len(w.floors), flush=True)
    print('kit', len(names), 'pieces', sum(size.values()), 'triangles;', len(rows), 'copies', sum(size[names[r[0]]] for r in rows), 'triangles; by zone',
          [sum(size[names[r[0]]] for r in rows if r[9] == z) for z in range(9)], flush=True)
    write_json(f'{out}/power.json', {**w.solids(), 'pieces': names, 'boxes_of': d.frames(names), 'rows': rows, 'lamps': d.lamps, 'mains': d.mains, 'cases': d.cases, 'fires': d.fires,
                                     'loose': d.loose, 'swaps': d.swaps, 'shut': plan.shut(), 'parts': plan.parts(), 'ways': plan.ways(), 'places': plan.places(), 'rooms': plan.rooms()})
    d.show()
    bpy.ops.wm.save_as_mainfile(filepath=f'{out}/power.raw.blend', compress=False, relative_remap=False)


if __name__ == '__main__':
    main()
