"""The Grand Hotel Acquaferma on the west side of the valley: seven levels you can walk through.

    python -I hotel.py <texture folder> <work folder>

Writes hotel.raw.blend (the shell, with two uv sets, tints and zones), and hotel.json (solids, rooms,
furniture, lamps, cases). Local axes: (0, 0) is the inner south-west corner, x to the front (east),
y along the front (north), z from the floor of the lobby.
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import bpy
import numpy as np
import shapely
from mathutils import Matrix, Vector
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

import bl
import furnish
import ground
import hotel_inside as inside
import hotel_rooms
from build import CREAM, DARK, GREEN, METAL, STONE, WOOD, World, materials, merge, rgb, triangles, write_json
from kit import xf
from dressing import Dressing
from rooms import Building, Finish, Opening, Z, lines, polys, quad, sheet, strip, torn

X0, Y0, BASE = -71, 11, .45       # where the hotel stands on the map
W, H, S = 20, 36, 3.4             # inside, and from floor to floor
TOP = S * 6                       # the roof terrace
OUT, HALL, SIDE, R1, R2, R3, R4, TORN = range(8)
LEVELS = ['LOBBY', 'GALLERY', 'FLOOR 1', 'FLOOR 2', 'FLOOR 3', 'FLOOR 4', 'ROOF GARDEN']

ROSY, TRIM, SHUTTER, IRON = map(rgb, ('#e2a184', '#efe6d2', '#5f8670', '#34302d'))
WOODY, LIGHTWOOD = rgb('#e8d6c4'), rgb('#ffffff')
CEIL = rgb('#e9e2d2')
PAPERS = {2: rgb('#c4665a'), 3: rgb('#dcae5e'), 4: rgb('#8fae7c'), 5: rgb('#7f9fc0')}
CARPETS = {2: rgb('#a8332e'), 3: rgb('#b8802f'), 4: rgb('#437f59'), 5: rgb('#335f92')}


# ------------------------------------------------------------------ floor plans
def black(c, k):
    """What the fire on the second floor left of a colour."""
    return c if k != 3 else tuple(.44 * a + b for a, b in zip(c or (1, 1, 1), (.07, .045, .03)))


def corridor(k):
    paint = lambda c: tuple(.72 * a for a in c) if k == 3 else c
    return Finish(('carpet', paint(CARPETS[k])), [(1.0, 'panel', paint(WOODY)), (None, 'paper', paint(PAPERS[k]))], ('plaster', paint(CEIL)), rail=('panel', paint(WOODY)),
                  crown=('plaster', paint(TRIM)), zone=HALL)


def guest(k, letter):
    """The look of a guest room: another wallpaper in every one."""
    tints = ['#c98f86', '#a9b58c', '#93abb8', '#d9b777', '#b79ab0', '#c7b08a', '#8fb0a4', '#d49a72']
    i = (k * 5 + ord(letter) * 3) % len(tints)
    floor = ('parquet', black(rgb('#ffffff'), k)) if (k + ord(letter)) % 3 else ('carpet', black(CARPETS[k], k))
    return Finish(floor, [(None, 'paper', black(rgb(tints[i]), k))], ('plaster', black(CEIL, k)), skirt=('panel', black(WOODY, k)), crown=('plaster', black(TRIM, k)), zone=R1 + k - 2)


def bath(k):
    soot = lambda c: tuple(.55 * a for a in c) if k == 3 else c
    return Finish(('glaze', soot(rgb('#6f8f8a'))), [(1.6, 'glaze', soot(rgb(['#cfe0da', '#e8dcc0', '#cfd8e2', '#dfe6dc'][k - 2]))), (None, 'plaster', soot(CEIL))], ('plaster', soot(CEIL)), zone=R1 + k - 2)


HALLWAY = Finish(('marble', None), [(2.0, 'panel', WOODY), (None, 'paper', rgb('#d9c08a'))], ('plaster', CEIL), rail=('panel', WOODY), crown=('plaster', TRIM), zone=HALL)
VOID = Finish(None, [(None, 'paper', rgb('#d9c08a'))], ('plaster', CEIL), crown=('plaster', TRIM), zone=HALL, floored=False)
CORE = Finish(None, [(None, 'paper', rgb('#d9c08a'))], None, zone=HALL, floored=False)
FOOT = Finish(('marble', None), [(None, 'paper', rgb('#d9c08a'))], None, zone=HALL)
SERVICE = Finish(('glaze', rgb('#a9b0a4')), [(1.5, 'glaze', rgb('#d5ddd2')), (None, 'plaster', CEIL)], ('plaster', CEIL), zone=SIDE)
BALLROOM = Finish(('parquet', None), [(1.0, 'panel', LIGHTWOOD), (None, 'paper', rgb('#b9615c'))], ('plaster', CEIL), rail=('panel', LIGHTWOOD), zone=SIDE)
BALLVOID = Finish(None, [(None, 'paper', rgb('#b9615c'))], ('plaster', CEIL), crown=('plaster', TRIM), zone=SIDE, floored=False)
BAR = Finish(('parquet', rgb('#b9a08c')), [(2.0, 'panel', rgb('#c8a890')), (None, 'paper', rgb('#5f7f6a'))], ('plaster', CEIL), rail=('panel', rgb('#c8a890')), crown=('plaster', TRIM), zone=TORN)
OFFICE = Finish(('parquet', None), [(None, 'paper', rgb('#a9b58c'))], ('plaster', CEIL), skirt=('panel', WOODY), crown=('plaster', TRIM), zone=SIDE)
DINING = Finish(('parquet', None), [(1.0, 'panel', LIGHTWOOD), (None, 'paper', rgb('#8fa9b4'))], ('plaster', CEIL), rail=('panel', LIGHTWOOD), crown=('plaster', TRIM), zone=SIDE)
CARDS = Finish(('carpet', rgb('#3f6b52')), [(1.0, 'panel', rgb('#c8a890')), (None, 'paper', rgb('#a8443c'))], ('plaster', CEIL), rail=('panel', rgb('#c8a890')), crown=('plaster', TRIM), zone=SIDE)
TERRACE = Finish(('glaze', rgb('#c98a66')), [(None, 'plaster', ROSY)], None, zone=OUT, low=1.05)
HEAD = Finish(('marble', None), [(None, 'plaster', CEIL)], ('plaster', CEIL), zone=HALL)
HEADCORE = Finish(None, [(None, 'plaster', CEIL)], ('plaster', CEIL), zone=HALL, floored=False)

# What fell away at the south-east corner, floor by floor. A third value keeps an edge straight.
CUTS = {
    1: [(21, 1.6), (19.3, 1.2), (18.5, -.6), (18.5, -1), (21, -1)],
    2: [(21, 6.0), (17.4, 6.1), (14.5, 6.1), (14.3, 3.0), (14.4, -1), (21, -1)],
    3: [(21, 5.4), (18.2, 5.6), (15.9, 5.0), (15.3, 2.4), (15.2, -1), (21, -1)],
    4: [(21, 4.4), (18.4, 4.7), (17.0, 3.7), (16.3, 1.8), (16.4, -1), (21, -1)],
    5: [(21, 5.7), (18.0, 5.9), (16.2, 5.1), (15.7, 2.6), (15.6, -1), (21, -1)],
    6: [(21, 6.8), (18.2, 7.0), (15.7, 6.3), (14.8, 3.4), (14.6, -1), (21, -1)],
}
CUT_EAST = [(-2, .35), (1.6, .5), (2.2, -.1), (4.7, -.1), (5.4, 1.2), (5.9, 3.4), (6.3, 5.2), (6.25, 6.8), (6.5, 8.6), (5.8, 10.2), (6.2, 12.2), (4.8, 13.6), (5.3, 15.4),
            (6.0, 17.0), (6.8, 18.8), (7.1, 20.4), (7.4, 24), (-2, 24)]
CUT_SOUTH = [(22, .3), (18.6, .7), (16.6, 1.9), (15.2, 3.4), (14.2, 5.0), (14.05, 6.8), (14.5, 8.6), (14.9, 10.2), (15.3, 12.0), (16.1, 13.6), (15.7, 15.4), (15.3, 17.0),
             (14.6, 18.8), (14.3, 20.4), (14.0, 24), (22, 24)]

# Which guest rooms are open on each floor: all others are shut and only their doors are there.
ROOMS = {
    'A': (0, 30, 7, 36), 'B': (7, 30, 13, 36), 'C': (15, 30, 20, 36), 'D': (0, 24, 5, 30), 'E': (15, 27, 20, 30), 'F': (15, 21, 20, 27), 'G': (0, 18, 5, 24),
    'H': (15, 15, 20, 21), 'I': (0, 12, 5, 18), 'J': (15, 9, 20, 15), 'K': (0, 9, 5, 12), 'L': (0, 0, 7, 9), 'M': (7, 0, 14, 9), 'N': (14, 0, 20, 9),
}

# What the screen calls the place somebody walks into: storey, rectangle, name. Special rooms first, then whole floors.
PLACES = [
    (0, (0, 0, 13, 9), 'BALLROOM'), (1, (0, 0, 13, 9), 'BALLROOM'), (0, (13, 0, 20, 9), 'HOTEL BAR'), (0, (0, 30, 13, 36), 'KITCHEN'), (0, (15, 30, 20, 36), 'OFFICE'),
    (1, (0, 24, 5, 30), 'LIBRARY'), (1, (0, 30, 13, 36), 'RESTAURANT'), (1, (15, 30, 20, 36), 'CARD ROOM'), (1, (13, 0, 20, 9), 'SMOKING ROOM'),
    (2, ROOMS['M'], 'COMMAND POST'), (5, ROOMS['L'], 'PRESIDENTIAL SUITE'), (5, ROOMS['M'], 'PRESIDENTIAL SUITE'),
    *[(k, (0, 0, W, H), name) for k, name in enumerate(('HOTEL LOBBY', 'GALLERY', 'FLOOR 1 · THE CAMP', 'FLOOR 2 · BURNT OUT', 'FLOOR 3 · THE NEST', 'FLOOR 4 · THE SUITES', 'ROOF GARDEN'))]]


def rooms():
    """The rooms beside the open hall, the same on every floor: least and greatest x and z in the game. Their furniture is drawn room by room."""
    return [[X0 + x0, -Y0 - y1, X0 + x1, -Y0 - y0] for x0, y0, x1, y1 in ROOMS.values()]


def places():
    return [[X0 + x0, -Y0 - y1, X0 + x1, -Y0 - y0, round(BASE + S * k, 2), name] for k, (x0, y0, x1, y1), name in PLACES]


BATHS = {'A': (0, 30, 3, 33), 'B': (10, 30, 13, 32), 'C': (18, 33, 20, 36), 'D': (3, 24, 5, 27), 'F': (15, 21, 17, 24), 'G': (3, 18, 5, 21), 'H': (15, 15, 17, 18),
         'I': (3, 15, 5, 18), 'J': (15, 9, 17, 12), 'L': (0, 6, 3, 9), 'M': (11, 6, 14, 9)}
# Doors to the corridor and to the bath: axis, line, middle.
DOORS = {'A': ('x', 30, 5.5), 'B': ('y', 13, 34.5), 'C': ('y', 15, 31.5), 'D': ('y', 5, 28.5), 'E': ('y', 15, 28.5), 'F': ('y', 15, 25.5), 'G': ('y', 5, 22.5),
         'H': ('y', 15, 19.5), 'I': ('y', 5, 13.5), 'J': ('y', 15, 13.5), 'K': ('y', 5, 10.5), 'L': ('x', 9, 5.5), 'M': ('x', 9, 9.5), 'N': ('x', 9, 14.5)}
# (Enemies find their way on squares of a metre: a door lets them through where the middle of a square lies well inside it.)
WET = {'A': ('x', 33, 1.5), 'B': ('x', 32, 11.5), 'C': ('y', 18, 34.5), 'D': ('x', 27, 3.55), 'F': ('x', 24, 16.45), 'G': ('x', 21, 3.55), 'H': ('x', 18, 16.45),
       'I': ('x', 15, 3.55), 'J': ('x', 12, 16.45), 'L': ('x', 6, 1.5), 'M': ('x', 6, 12.5)}
OPENED = {2: 'BFHIJKMN', 3: 'DFGHMN', 4: 'ABCGILN', 5: 'AFJLMN'}


def plans():
    b = Building(W, H)
    g = b.storey(0)
    for c, *r in (('l', 0, 9, 20, 12), ('l', 5, 12, 20, 24), ('l', 5, 24, 7, 30), ('l', 7, 24, 13, 26), ('l', 13, 24, 20, 30), ('s', 7, 26, 13, 30), ('g', 0, 12, 5, 18),
                  ('m', 0, 18, 5, 24), ('w', 0, 24, 5, 30), ('K', 0, 30, 13, 36), ('c', 13, 30, 15, 36), ('O', 15, 30, 20, 36), ('B', 0, 0, 13, 9), ('a', 13, 0, 20, 9)):
        g.paint(c, *r)
    g.finish = {'l': HALLWAY, 's': FOOT, 'g': OFFICE, 'm': SERVICE, 'w': SERVICE, 'K': SERVICE, 'c': SERVICE, 'O': OFFICE, 'B': BALLROOM, 'a': BAR}
    g.open('lc')
    p = b.storey(S)
    for c, *r in (('l', 0, 9, 20, 12), ('l', 0, 12, 5, 24), ('l', 5, 24, 7, 30), ('l', 7, 24, 13, 26), ('l', 13, 24, 20, 30), ('.', 5, 12, 20, 24), ('s', 7, 26, 13, 30),
                  ('W', 0, 24, 5, 30), ('D', 0, 30, 13, 36), ('c', 13, 30, 15, 36), ('G', 15, 30, 20, 36), ('V', 0, 0, 13, 9), ('a', 13, 0, 20, 9), ('l', 5, 22, 7, 24)):
        p.paint(c, *r)
    p.finish = {'l': Finish(('parquet', rgb('#d8c4b0')), HALLWAY.walls, ('plaster', CEIL), rail=('panel', WOODY), crown=('plaster', TRIM), zone=HALL), '.': VOID, 's': CORE, 'W': OFFICE,
                'D': DINING, 'c': Finish(('carpet', rgb('#a8332e')), HALLWAY.walls, ('plaster', CEIL), rail=('panel', WOODY), zone=HALL), 'G': CARDS, 'V': BALLVOID, 'a': BAR}
    p.open('l.', 'lc')
    for k in range(2, 6):
        f = b.storey(S * k)
        for r in ((5, 9, 15, 12), (5, 12, 7, 30), (13, 12, 15, 36), (7, 24, 13, 26)):
            f.paint('c', *r)
        f.paint('.', 7, 12, 13, 24)
        f.paint('s', 7, 26, 13, 30)
        for n, r in ROOMS.items():
            f.paint(n if n in OPENED[k] else 'x', *r)
            if n in OPENED[k]:
                f.finish[n] = guest(k, n)
                if n == 'N':
                    f.finish[n].zone = TORN
                if n in BATHS:
                    f.paint(n.lower() + '', *BATHS[n]) if n not in 'CG' else f.paint({'C': 'q', 'G': 'y'}[n], *BATHS[n])
                    f.finish[{'C': 'q', 'G': 'y'}.get(n, n.lower())] = bath(k)
        f.finish.update({'c': corridor(k), '.': Finish(None, [], ('plaster', CEIL), zone=HALL, floored=False), 's': CORE})
        f.open('c.')
    r = b.storey(TOP)
    r.paint('T', 0, 0, W, H)
    r.paint('.', 7, 12, 13, 24)
    r.paint('h', 7, 24, 13, 26)
    r.paint('s', 7, 26, 13, 30)
    r.finish = {'T': TERRACE, '.': Finish(None, [(None, 'plaster', ROSY)], None, zone=OUT, floored=False), 'h': HEAD, 's': HEADCORE}
    r.open('T.', 'hs')
    rng = random.Random(4)
    for k, c in CUTS.items():
        b.storeys[k].cut = Polygon(torn(c, rng, .24, .6)).buffer(0)
    # Fires, water and shells made holes in some floors, and in walls between rooms.
    b.storeys[3].holes.append(Polygon(torn([(17.4, 17.2), (19.2, 16.9), (19.3, 19.0), (17.9, 19.4)], rng, .2, .5)))
    b.storeys[4].holes.append(Polygon(torn([(1.2, 20.2), (2.9, 20.0), (2.8, 22.2), (1.4, 22.4)], rng, .2, .5)))
    b.storeys[5].holes.append(Polygon(torn([(4.7, 5.1), (6.0, 5.0), (6.1, 6.9), (4.8, 7.0)], rng, .2, .5)))
    b.bites = [('x', 21, Polygon(torn([(17.6, 10.3, 0), (19.6, 10.3, 0), (19.7, 11.8), (18.9, 12.6), (17.8, 12.3)], rng, .12, .4))),       # floor 2, between H and F
               ('x', 18, Polygon(torn([(.5, 13.7, 0), (2.4, 13.7, 0), (2.6, 15.0), (1.7, 15.9), (.6, 15.5)], rng, .12, .4))),              # floor 3, between I and G
               ('y', 7, Polygon(torn([(32.6, 13.7, 0), (34.6, 13.7, 0), (34.7, 15.2), (33.8, 15.8), (32.7, 15.3)], rng, .12, .4)))]          # floor 3, between A and B
    return b


# ------------------------------------------------------------------ the outer walls
class Side:
    def __init__(self, name, cut=None):
        self.name = name
        self.axis, self.c, self.sign, self.len, self.yaw = {'E': ('y', W, 1, H, 90), 'W': ('y', 0, -1, H, -90), 'N': ('x', H, 1, W, 180), 'S': ('x', 0, -1, W, 0)}[name]
        self.cut = Polygon(torn(cut, random.Random(9), .16, .5)).buffer(0) if cut else None
        self.holes = []

    def p(self, s, z, d=0.0):
        """A point: along the wall, height, and outwards from its inner face."""
        v = self.c + self.sign * d
        return Vector((v, s, z)) if self.axis == 'y' else Vector((s, v, z))

    @property
    def out(self):
        return self.p(0, 0, 1) - self.p(0, 0, 0)

    @property
    def along(self):
        return Vector((0, 1, 0)) if self.axis == 'y' else Vector((1, 0, 0))

    def at(self, w, s, z, d=.5):
        """A frame in the wall: x along it, -y outwards; y = 0 is the outer face."""
        q = self.p(s, z, d)
        return w.at(q.x, q.y, q.z, self.yaw)

    def sheet(self, w, shape, d, mat, tint, **k):
        sheet(w, shape, self.p(0, 0, d), self.along, Z, self.out, mat, tint, **k)

    def gone(self, s, z):
        return self.cut is not None and self.cut.contains(Point(s, z))


def edges(w, side, shape, d0, d1, mat, tint, skip=lambda a, b: False):
    """The thickness of a flat shape on a wall, from d0 to d1."""
    across = side.out * (d1 - d0)
    for p in polys(shape):
        p = shapely.geometry.polygon.orient(p)
        for ring in [p.exterior, *p.interiors]:
            c = list(ring.coords)
            for a, b in zip(c, c[1:]):
                if skip(a, b) or math.hypot(b[0] - a[0], b[1] - a[1]) < .004:
                    continue
                n = Vector((b[1] - a[1], a[0] - b[0]))      # outwards of the shape
                q = side.p(a[0], a[1], d0)
                away = side.along * n.x + Z * n.y
                strip(w, [q, side.p(b[0], b[1], d0)], across, mat, tint, inside=q + away)


def moulding(w, side, z, prof, mat='plaster', tint=TRIM, s0=None, s1=None, block=None):
    """A band of mouldings along a side; prof: (outwards from the wall, height) from bottom to top. Corners are mitred."""
    a, b = -.5 if s0 is None else s0, side.len + .5 if s1 is None else s1
    run = LineString([(a, z), (b, z)])
    if side.cut is not None:
        run = run.difference(side.cut)
    if block is not None:
        run = run.difference(block)
    for g in lines(run):
        q0, q1 = sorted((g.coords[0][0], g.coords[-1][0]))
        m0, m1 = (s0 is None and q0 < -.49), (s1 is None and q1 > side.len + .49)
        for (d0, h0), (d1, h1) in zip(prof, prof[1:]):
            v = [side.p(q0 - (d0 if m0 else 0), z + h0, .5 + d0), side.p(q1 + (d0 if m1 else 0), z + h0, .5 + d0),
                 side.p(q1 + (d1 if m1 else 0), z + h1, .5 + d1), side.p(q0 - (d1 if m0 else 0), z + h1, .5 + d1)]
            # The profile runs upwards: its outside is to the right of the way up.
            n = side.out * (h1 - h0) - Z * (d1 - d0)
            quad(w, *(v if (v[1] - v[0]).cross(v[2] - v[0]).dot(n) > 0 else v[::-1]), mat, tint)
        for q, m in ((q0, m0), (q1, m1)):
            if not m:
                pts = [(d, h) for d, h in prof] + [(0, prof[-1][1]), (0, prof[0][1])]
                sheet(w, Polygon(pts).buffer(0), side.p(q, z, .5), side.out, Z, side.along * (q - (q0 + q1) / 2), 'stone')


def leaf(w, width, height, tint, hole=None, thick=.04):
    """A louvred shutter; x from 0 to width, standing on z = 0, front to -y."""
    t = w.tile
    w.b('plain', (width, thick, height), (width / 2, 0, height / 2), tint=tint, bevel=0, solid=False)
    w.tile = .34
    for z0, z1 in ((.09, height * .47), (height * .53, height - .09)):
        for s in (-1, 1):
            y = s * (thick / 2 + .003)
            p = [(.07, y, z0), (width - .07, y, z0), (width - .07, y, z1), (.07, y, z1)]
            quad(w, *(p if s < 0 else p[::-1]), 'corrugated', tuple(c * .92 for c in tint), turn=True)
    w.tile = t


def casement(w, a, b, z0, z1, y, rng, broken=.5, tint=rgb('#cfc7b2'), bars=3):
    """One half of a window: stiles, rails, glazing bars and what is left of the panes."""
    k = dict(tint=tint, bevel=0, solid=False)
    t = .05
    for x in (a + t / 2, b - t / 2):
        w.b('plain', (t, .045, z1 - z0), (x, y, (z0 + z1) / 2), **k)
    for z in (z0 + t / 2, z1 - t / 2):
        w.b('plain', (b - a - 2 * t, .045, t), ((a + b) / 2, y, z), **k)
    for i in range(1, bars):
        if rng.random() > .25:
            w.b('plain', (b - a - 2 * t, .03, .028), ((a + b) / 2, y, z0 + (z1 - z0) * i / bars), **k)
    for i in range(bars):
        lo, hi = z0 + t + (z1 - z0 - 2 * t) * i / bars, z0 + t + (z1 - z0 - 2 * t) * (i + 1) / bars
        x0, x1 = a + t, b - t
        if rng.random() < broken:
            # Shards in the corners.
            for cx, cz, sx, sz in ((x0, lo, 1, 1), (x1, lo, -1, 1), (x0, hi, 1, -1), (x1, hi, -1, -1)):
                if rng.random() < .55:
                    u, v = rng.uniform(.06, .20) * sx, rng.uniform(.06, .30) * sz
                    for f in (1, -1):
                        q = [Vector((cx, y + .002 * f, cz)), Vector((cx + u, y + .002 * f, cz)), Vector((cx, y + .002 * f, cz + v))]
                        n = (q[1] - q[0]).cross(q[2] - q[0]).y
                        w.flat(q if n * f > 0 else q[::-1], [(0, 1, 2)], [(0, 0)] * 3, 'glass')


def window(w, side, o, kind, blind, rng, gable=False):
    """Everything round one opening, inside and out."""
    room = w.room
    s, z, wd, ht = o.at, o.sill, o.width, o.height
    ring = o.shape.buffer(.17, join_style='mitre')
    ring = ring.difference(o.shape).intersection(box(s - 9, z if kind in ('french', 'gate', 'hall') else z - .02, s + 9, 99))
    side.sheet(w, ring, .56, 'plaster', TRIM)
    edges(w, side, ring, .5, .56, 'plaster', TRIM, skip=lambda a, b: o.shape.buffer(.01).covers(LineString([a, b])))
    w.room = .45
    with side.at(w, s, z):
        if kind in ('sash', 'arch', 'gal'):
            w.b('plaster', (wd + .5, .26, .10), (0, -.10, -.05), tint=TRIM, bevel=.012, solid=False)
        if o.arch:
            w.b('plaster', (.20, .16, .42), (0, -.06, ht + .13), tint=TRIM, bevel=.012, solid=False, taper=(1.25, 1))
        elif gable:
            # A little gable over the windows of the first floor.
            w.prism([(-wd / 2 - .3, ht + .20), (wd / 2 + .3, ht + .20), (wd / 2 + .3, ht + .27), (0, ht + .58), (-wd / 2 - .3, ht + .27)], .20, bevel=.012, m=xf((0, -.08, 0)),
                    axis='Y', mat='plaster', tint=TRIM)
        else:
            w.b('plaster', (wd + .46, .20, .10), (0, -.08, ht + .22), tint=TRIM, bevel=.012, solid=False)
        frame = rgb('#cfc7b2')
        k = dict(tint=frame, bevel=0, solid=False)
        y = .24
        if blind:
            # Shutters pulled to, a little behind the wall.
            q = .10
            for sx in (-1, 1):
                with w.at(sx * wd / 2, q, 0, 0 if sx < 0 else 180):
                    if o.arch:
                        r = wd / 2
                        leaf(w, r - .01, ht - r, SHUTTER)
                    else:
                        leaf(w, wd / 2 - .01, ht, SHUTTER)
            if o.arch:
                r = wd / 2
                pts = [(-r, ht - r)] + [(-r * math.cos(math.pi * i / 10), ht - r + r * math.sin(math.pi * i / 10)) for i in range(1, 11)]
                sheet(w, Polygon(pts), (0, q - .02, 0), (1, 0, 0), Z, (0, -1, 0), 'plain', tuple(c * .8 for c in SHUTTER))
        elif kind in ('gate', 'hall'):
            # Tall arched windows of iron; the lower part of the gates stands open or is gone.
            r = wd / 2
            lo = 3.35 if wd > 3 else 2.75 if kind == 'gate' else 2.6
            n = 6 if wd > 3 else 4
            for i in range(n + 1):
                x = -r + wd * i / n
                top = ht - r + math.sqrt(max(0, r * r - x * x))
                w.b('steel', (.07, .07, top - lo), (min(r - .03, max(-r + .03, x)), y, (top + lo) / 2), bevel=0, solid=False, tint=GREEN)
            for h in (lo, lo + .95, lo + 1.9):
                if h < ht - r + .4:
                    w.b('steel', (wd, .07, .07), (0, y, h), bevel=0, solid=False, tint=GREEN)
            w.b('steel', (wd, .16, .14), (0, y, lo - .08), bevel=0, solid=False, tint=GREEN)
            side.fans.append((s, z + lo - .15, z + lo + .05, wd))
            for i in range(n):
                for j, (h0, h1) in enumerate(((lo, lo + .95), (lo + .95, lo + 1.9))):
                    if rng.random() < .30 and h1 < ht - r + .3:
                        x0, x1 = -r + wd * i / n + .04, -r + wd * (i + 1) / n - .04
                        for f in (1, -1):
                            q = [(x0, y + .004 * f, h0), (x1, y + .004 * f, h0), (x1, y + .004 * f, h1 - rng.uniform(0, .5)), (x0, y + .004 * f, h1 - rng.uniform(0, .5))]
                            quad(w, *(q[::-1] if f > 0 else q), 'glass')
        else:
            x = wd / 2
            for sx in (-1, 1):
                w.b('plain', (.06, .10, ht - (wd / 2 if o.arch else 0)), (sx * (x - .03), y, (ht - (wd / 2 if o.arch else 0)) / 2), **k)
            if o.arch:
                w.b('plain', (wd - .1, .10, .06), (0, y, ht - wd / 2), **k)
                r = wd / 2 - .02
                w.tube([(r * math.cos(math.pi * i / 10), y, ht - wd / 2 + r * math.sin(math.pi * i / 10)) for i in range(11)], .035, 4, mat='plain', tint=frame)
                w.b('plain', (.035, .05, wd / 2 - .05), (0, y, ht - wd / 4), **k)
            else:
                w.b('plain', (wd - .1, .10, .06), (0, y, ht - .03), **k)
            h = ht - (wd / 2 if o.arch else .06)
            for sx in (-1, 1):
                r = rng.random()
                a, b = (-x + .06, -.005) if sx < 0 else (.005, x - .06)
                if r < .42:
                    casement(w, a, b, .02, h, y, rng, .72)
                elif r < .8:
                    # Standing open into the room.
                    L = b - a
                    with w.at(sx * (x - .06), y + .03, 0, (rng.uniform(62, 98)) * (1 if sx < 0 else -1) + (0 if sx < 0 else 180)):
                        casement(w, 0, L, .02, h, 0, rng, .72)
            if kind == 'sash' or kind == 'french':
                # Shutters folded back against the wall, some hanging by one hinge, some gone.
                for sx in (-1, 1):
                    r = rng.random()
                    if r < .20 or side.gone(s + sx * wd, z + ht / 2):
                        continue
                    tilt = 0 if r < .82 else rng.uniform(5, 13) * sx
                    old = w.space
                    w.space = w.space @ xf((sx * (wd / 2 + .19), -.10, ht), (0, tilt, 0)) @ xf((0, 0, -ht))
                    if sx < 0:
                        w.space = w.space @ xf((-wd / 2, 0, 0))
                    leaf(w, wd / 2, ht, SHUTTER)
                    w.space = old
    w.room = room


def facade(w, b, sides, rng):
    """The four outer walls with their windows, mouldings and what is left of the south-east corner."""
    E_, W_, N_, S_ = (sides[k] for k in 'EWNS')
    B3 = [1.5 + 3 * i for i in range(12)]
    todo = []
    for s in B3:
        if 13 < s < 23:
            if s in (13.5, 22.5):
                todo.append((E_, 0, s, 'gate', 2.2, 0, 5.7, True))
        else:
            todo += [(E_, 0, s, 'arch', 1.5, .75, 2.1, True), (E_, 1, s, 'gal', 1.4, .8, 1.95, True)]
        for k in range(2, 6):
            todo.append((E_, k, s, 'french', 1.3, 0, 2.45, False) if k in (2, 5) else (E_, k, s, 'sash', 1.2, .8, 1.75, False))
    for s in (1.5, 4.5, 8.5, 11.5, 15.5, 18.5):
        if s < 13:
            todo.append((S_, 0, s, 'hall', 1.7, 0, 5.4, True))
        else:
            todo += [(S_, 0, s, 'arch', 1.5, .75, 2.1, True), (S_, 1, s, 'gal', 1.4, .8, 1.95, True)]
        for k in range(2, 6):
            todo.append((S_, k, s, 'french', 1.3, 0, 2.45, False) if k in (2, 5) else (S_, k, s, 'sash', 1.2, .8, 1.75, False))
    for s in B3:
        for k in range(0, 6):
            if s < 9 and k < 2:
                continue
            if k == 1 and 16 < s < 20:
                continue
            if 9 < s < 12 and k > 1:
                continue
            todo.append((W_, k, s, 'arch' if k == 0 else 'gal' if k == 1 else 'sash', 1.2, .8, 1.75 if k > 1 else 1.95, k < 2))
    todo.append((E_, 0, 18.0, 'gate', 3.8, 0, 5.6, True))         # the portal: even the great machines fit through
    todo.append((W_, 1, 18.0, 'gal', 3.0, .75, 2.15, True))
    for s in (2.5, 5.5, 9.5):
        for k in range(0, 6):
            if s == 9.5 and k > 1:
                continue
            todo.append((N_, k, s, 'arch' if k == 0 else 'gal' if k == 1 else 'sash', 1.2, .8, 1.75 if k > 1 else 1.95, k < 2))
    for k in range(2, 6):
        todo += [(N_, k, 8.5, 'sash', 1.2, .8, 1.75, False), (N_, k, 11.5, 'sash', 1.2, .8, 1.75, False)]
    for k in range(0, 6):
        todo.append((N_, k, 16.75, 'arch' if k == 0 else 'gal' if k == 1 else 'sash', 1.2, .8, 1.75 if k > 1 else 1.95, k < 2))
        todo.append((N_, k, 14.0, 'fire', 1.8, 0, 2.25, False))
    made = []
    for side, k, s, kind, wd, sill, ht, arch in todo:
        st = b.storeys[k]
        z = st.z + sill
        i, j = {'E': (W - 1, int(s)), 'W': (0, int(s)), 'N': (int(s), H - 1), 'S': (int(s), 0)}[side.name]
        blind = st.cell(i, j) in ' x'
        d = (0, .56) if side.sign > 0 else (-.56, 0)
        o = Opening(side.axis, side.c, s, z, wd, ht, arch=arch, d0=d[0], d1=d[1], jamb=('plaster', TRIM), blind=blind, walk=st.z)
        if side.cut is not None and o.shape.intersection(side.cut).area > .06 * o.shape.area:
            continue
        side.holes.append(o)
        made.append((side, o, kind, blind, k))
        b.openings.append(o)
    # A gap in the parapet for the fire stairs.
    gap = Opening('x', H, 14.0, TOP, 1.8, 1.4, d0=0, d1=.5, jamb=('plaster', TRIM))
    N_.holes.append(gap)
    b.openings.append(gap)
    gap.reveal(w, floor=TOP)
    # Walls: a pale base of stone courses, rosy plaster above it.
    for side in sides.values():
        side.fans = []
        w.zone = OUT
        whole = box(-.5, -.9, side.len + .5, TOP + 1.05)
        holes = unary_union([o.shape for o in side.holes])
        shape = whole.difference(holes)
        if side.cut is not None:
            shape = shape.difference(side.cut)
            # The torn edge shows the stones in the wall.
            hit = side.cut.buffer(.02)
            edges(w, side, shape, 0, .5, 'stone', rgb('#e6d6bc'), skip=lambda a, c: not hit.covers(LineString([a, c])))
        side.sheet(w, shape.intersection(box(-1, -1, 99, 6.55)), .5, 'plaster', TRIM)
        side.sheet(w, shape.intersection(box(-1, 6.55, 99, 99)), .5, 'plaster', ROSY)
        trims = unary_union([o.shape.buffer(.21, join_style='mitre') for o in side.holes])
        for i in range(13):
            z0 = -.15 + i * .5
            band = box(-.55, z0 + .03, side.len + .55, z0 + .47).intersection(shape.buffer(.06, join_style='mitre')).difference(trims)
            if side.cut is not None:
                band = band.difference(side.cut)
            w.room = .8
            side.sheet(w, band, .55, 'plaster', TRIM)
            edges(w, side, band, .5, .55, 'plaster', TRIM, skip=lambda a, c: abs(a[0] - c[0]) < .01 and (a[0] < -.5 or a[0] > side.len + .5))
            w.room = 1.0
        # Bands, corner stones, the big cornice.
        moulding(w, side, 6.45, [(0, 0), (.08, .04), (.08, .12), (.20, .20), (.20, .30), (0, .34)])
        for k in (3, 4, 5):
            moulding(w, side, S * k - .22, [(0, 0), (.07, .03), (.07, .13), (.11, .16), (.11, .20), (0, .22)])
        moulding(w, side, TOP - .85, [(0, 0), (.06, .02), (.06, .26), (.14, .32), (.14, .44), (.44, .60), (.44, .74), (.56, .80), (.56, .92), (0, .96)])
        n = int(side.len / .6)
        for i in range(n):
            s = (i + .5) * side.len / n
            if not side.gone(s, TOP - .5) and side.name != 'W':
                with side.at(w, s, TOP - .43):
                    w.room = .3
                    w.b('plaster', (.22, .26, .16), (0, -.24, 0), tint=TRIM, bevel=0, solid=False)
                    w.room = 1.0
        # What keeps people and shots out.
        b.block(w, side.axis, side.c, -.5, side.len + .5, -.9, TOP + 1.05, *((0, .5) if side.sign > 0 else (-.5, 0)), bites=[(side.axis, side.c, side.cut)] if side.cut is not None else ())
    for x, y in ((0, 0), (0, H), (W, H)):
        for i in range(31):
            z = 6.95 + i * .43
            if z > TOP - 1.0:
                break
            q = .62 if i % 2 else .42
            sx, sy = (-1 if x == 0 else 1), (-1 if y == 0 else 1)
            w.room = .5
            w.b('plaster', (q, q, .38), (x + sx * (.55 - q / 2), y + sy * (.55 - q / 2), z), tint=TRIM, bevel=.015, solid=False)
            w.room = 1.0
    # Openings themselves.
    for side, o, kind, blind, k in made:
        w.zone = OUT
        o.reveal(w, floor=o.walk if o.sill - o.walk < .05 else None)
        if k and not blind and o.sill - o.walk < .05:
            q = side.p(o.at, 0, .28)
            w.floor((.6, o.width) if side.axis == 'y' else (o.width, .6), (q.x, q.y), o.walk, thick=.3, kind=STONE)
        if kind == 'fire':
            window_fire(w, side, o, blind)
            continue
        window(w, side, o, kind, blind, rng, k == 2)
        if o.sill - o.walk > .3 and not blind:
            # Shots fly out of a window. The camera behind somebody in the room does not.
            with side.at(w, o.at, o.sill):
                w.solid((o.width, .1, o.height), (0, .25, o.height / 2), 0, WOOD, 4)
        if kind == 'french' and not (side is E_ and k == 2 and 12 < o.at < 24):
            inside.balcony(w, side, o.at, S * k, 2.1, .95, solid=not blind)
    inside.balcony(w, E_, 18.0, S * 2, 12.4, 1.5, small=False)
    return made


def window_fire(w, side, o, blind):
    """The door to the fire stairs."""
    with side.at(w, o.at, o.sill):
        for sx in (-1, 1):
            w.b('steel', (.09, .60, o.height + .05), (sx * (o.width / 2 - .03), .22, o.height / 2), bevel=0, solid=False)
        w.b('steel', (o.width, .60, .09), (0, .22, o.height + .0), bevel=0, solid=False)
        w.b('steel', (o.width, .56, .03), (0, .25, .005), bevel=0, solid=False)


# ------------------------------------------------------------------ putting it together
def build(tex, mats):
    atlas = json.load(open(f'{tex}/hotel.json'))
    w = World(atlas, 21)
    w.trim = None
    w.fonts = os.path.join(os.path.dirname(os.path.abspath(tex)), 'fonts')
    rng = random.Random(12)
    b = plans()
    sides = {'E': Side('E', CUT_EAST), 'W': Side('W'), 'N': Side('N'), 'S': Side('S', CUT_SOUTH)}
    d = Dressing(w, mats, tex)
    hotel_rooms.kit(d)
    with w.at(X0, Y0, BASE):
        b.bites += [('y', W, sides['E'].cut), ('x', 0, sides['S'].cut)]
        inner(b)
        facade(w, b, sides, rng)
        for s in b.storeys:
            s.plan()
        for i, s in enumerate(b.storeys):
            s.build(w, b.storeys[i + 1] if i + 1 < len(b.storeys) else None)
            s.solids(w)
        inside.core(w)
        inside.lobby(w)
        inside.atrium(w)
        inside.ballroom(w)
        inside.roof(w, sides, rng)
        inside.pool(w)
        inside.entrance(w)
        inside.fire_stairs(w)
        inside.ruin(w, rng)
        inside.fountain(w, None)
        hotel_rooms.dress(d, ROOMS, DOORS, OPENED)
    w.flush()
    return w, b, d


def inner(b):
    """Doors between the rooms."""
    wide = dict(jamb=('panel', WOODY))
    b.door('x', 9, 3.5, 0, 2.8, 2.85, arch=True, **wide)
    b.door('x', 9, 9.5, 0, 2.8, 2.85, arch=True, **wide)
    b.door('x', 9, 16.5, 0, 2.0, 2.7, arch=True, **wide)
    b.door('y', 13, 4.5, 0, 1.6, 2.4)
    b.door('y', 5, 13.5, 0)
    b.door('y', 5, 22.5, 0)
    b.door('y', 5, 26.5, 0)
    b.door('x', 30, 2.5, 0)
    b.door('y', 13, 33.5, 0)
    b.door('y', 15, 33.5, 0)
    b.door('x', 30, 17.5, 0)
    z = S
    b.door('x', 30, 5.95, z, 1.7, 2.4, **wide)
    b.door('y', 13, 32.5, z)
    b.door('y', 5, 27.5, z)
    b.door('y', 15, 32.5, z)
    b.door('x', 30, 17.5, z)
    b.door('x', 9, 16.5, z, 1.6, 2.5, arch=True, **wide)
    for u in (2.0, 5.0, 8.0, 11.0):
        o = b.door('x', 9, u, z + 1.0, 1.9, 1.7, arch=True, **wide)
        o.walk = z + .9
    for k, letters in OPENED.items():
        for n in letters:
            axis, c, at = DOORS[n]
            b.door(axis, c, at, S * k, {'M': 1.6, 'N': .84}.get(n, 1.1), 2.25)
            if n in WET:
                axis, c, at = WET[n]
                b.door(axis, c, at, S * k, 1.0 if n in 'ABCLM' else .9, 2.15)
    b.door('y', 7, 3.0, S * 5, 1.8, 2.4, arch=True, **wide)      # between the two rooms of the suite
    b.door('y', 7, 24.8, TOP, 1.4, 2.25)
    b.door('y', 13, 24.8, TOP, 1.4, 2.25)
    # The stairwell: an arch for each flight, and the lift between them.
    for k in range(6):
        b.door('x', 26, 8.0, S * k, 1.8, 2.75, arch=True, **wide)
        b.door('x', 26, 12.0, S * k, 1.8, 2.75, arch=True, **wide)
        b.door('x', 26, 10.0, S * k, 1.3, 2.2, jamb=('plaster', TRIM))


CAMERAS = {
    'front': ((-20, 14, 4.0), (-60, 30, 10), 24), 'corner': ((-28, -6, 5), (-56, 20, 10), 26), 'air': ((-10, -20, 44), (-60, 30, 6), 30),
    'lobby': ((-54, 26, 2.1), (-66, 30, 4.2), 15), 'up': ((-60, 27, 1.6), (-61, 32, 20), 13), 'gallery': ((-70, 21, 5.6), (-55, 31, 3.4), 15),
}


def main():
    tex, out = (os.path.abspath(p) for p in sys.argv[1:3])
    s = bl.reset()
    mats = materials(tex, 'hotel')
    w, b, d = build(tex, mats)
    n = len(w.parts)
    ob = merge(w.parts, mats)
    ob.name = 'hotel'
    names, rows = d.table()
    size = {k: sum(len(p.vertices) - 2 for p in d.kit[k].polygons) for k in names}
    print('parts', n, 'triangles', triangles(ob), 'boxes', len(w.boxes), 'cylinders', len(w.cyls), 'floors', len(w.floors), flush=True)
    print('kit', len(names), 'pieces', sum(size.values()), 'triangles;', len(rows), 'copies', sum(size[names[r[0]]] for r in rows), 'triangles; by zone',
          [sum(size[names[r[0]]] for r in rows if r[9] == z) for z in range(8)], flush=True)
    write_json(f'{out}/hotel.json', {**w.solids(), 'pieces': names, 'boxes_of': d.frames(names), 'rows': rows, 'lamps': d.lamps, 'cases': d.cases, 'fires': d.fires, 'places': places(), 'rooms': rooms()})
    d.show()
    bpy.ops.wm.save_as_mainfile(filepath=f'{out}/hotel.raw.blend', compress=False, relative_remap=False)


if __name__ == '__main__':
    main()
