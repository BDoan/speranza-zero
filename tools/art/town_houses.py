"""Houses made from the town's plan: fronts with windows and shops, arcades one can walk through, backs, roofs with
chimneys, and what shots and feet bump into.

A Face is a wall seen from outside: s runs to the right along it, z up, d outwards. Heights count from the street.
"""
import math
import random

import bpy  # Comes first: it brings mathutils.
import numpy as np
from mathutils import Vector
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

import town_plan as plan
from build import METAL, STONE, TILE, WOOD, rgb
from hotel import edges
from rooms import Z, polys, quad, rectangles, sheet, strip

GROUND, UPPER, CEIL = 3.9, 3.1, 3.5      # height of the ground floor and of those above it, of the ceiling in arcades and shops
CURB = .10                               # pavements and floors of houses lie this much higher than the street
WIN = (1.05, 1.65)                       # the windows of town_things.py
TRIM, WOODY, IRON, PLINTH, COPPER = map(rgb, ('#efe6d2', '#6b4a35', '#2f3a36', '#cfc6b2', '#6f8f80'))
CEILING, BOARDS = map(rgb, ('#e6dfce', '#b8875c'))
WALLS = {k: rgb(v) for k, v in dict(ochre='#e2b26c', rose='#dc9f86', cream='#eadfc4', sky='#a3bcc8', mint='#afc6a6', terracotta='#cf7f5a', sand='#d8c09a',
                                    white='#f0eadc', wine='#b4655a', olive='#bcb482').items()}
LEAVES = {k: rgb(v) for k, v in dict(green='#4f6f56', blue='#4a6c86', red='#9c3f33', brown='#6b4a35', teal='#3f7274', grey='#8a918c').items()}
SHOPS = {'bakery': '#7a4b2c', 'barber': '#9c3f33', 'shoes': '#3f5f4a', 'cafe': '#8c3a35', 'watches': '#35506a', 'toys': '#c9713a', 'pharmacy': '#4f7a5e', 'dentist': '#7fa3b0',
         'travel': '#3f7274', 'lawyer': '#4a4440', 'ski': '#5a86a0', 'flowers': '#b06a78', 'hats': '#35506a', 'bank': '#8a7a58', 'police': '#35506a', 'inn': '#3f5f4a', 'grave': '#3a3836',
         'rain': '#3f7274', 'piano': '#8c3a35', 'butcher': '#a8443c'}
WIDTHS = {'shop': 3.3, 'open': 3.3, 'door': 1.75, 'win': 1.7, 'gate': 3.2, 'passage': 3.4, 'gap': .8}


class Face:
    def __init__(self, a, b):
        self.a, self.b = Vector((*a, 0)), Vector((*b, 0))
        d = self.b - self.a
        self.len = d.length
        self.along = d / self.len
        self.out = Vector((self.along.y, -self.along.x, 0))
        self.yaw = math.degrees(math.atan2(self.along.y, self.along.x))

    def p(self, s, z, d=0.0):
        return self.a + self.along * s + self.out * d + Z * z

    def at(self, w, s, z=0.0, d=0.0, turn=0):
        """A frame on the wall: x along it, -y outwards."""
        q = self.p(s, z, d)
        return w.at(q.x, q.y, q.z, self.yaw + turn)

    def sheet(self, w, shape, d, mat, tint=None, back=False, **k):
        sheet(w, shape, self.p(0, 0, d), self.along, Z, -self.out if back else self.out, mat, tint, **k)

    def box(self, w, mat, size, s, z, d, tint=None, **k):
        """A box on the wall: size is along, outwards, up; d is the middle of its depth."""
        q = self.p(s, z, d)
        return w.b(mat, size, q, self.yaw, tint=tint, bevel=k.pop('bevel', 0), solid=k.pop('solid', False), **k)

    def shifted(self, d):
        q = self.out * d
        return Face((self.a + q)[:2], (self.b + q)[:2])


def sides(r):
    """The four walls of a rectangle."""
    x0, y0, x1, y1 = r
    return {'N': Face((x1, y1), (x0, y1)), 'S': Face((x0, y0), (x1, y0)), 'E': Face((x1, y0), (x1, y1)), 'W': Face((x0, y1), (x0, y0))}


def blocks(w, shape, z0, z1, kind=STONE, block=3):
    """Solid boxes that fill a shape whose edges run along the axes."""
    for p in polys(shape):
        c = [q for ring in (p.exterior, *p.interiors) for q in ring.coords]
        xs, ys = (sorted({round(q[i], 3) for q in c}) for i in (0, 1))
        k = np.array([[0 if p.contains(Point((a + b) / 2, (e + f) / 2)) else -1 for a, b in zip(xs, xs[1:])] for e, f in zip(ys, ys[1:])])
        for i, j, a, b, _ in rectangles(k):
            x0, x1, y0, y1 = xs[i], xs[i + a], ys[j], ys[j + b]
            w.solid((x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), 0, kind, block)


def floors(w, shape, z, mat, tint=None, thick=None, turn=False, kind=STONE):
    """A flat floor to walk on, with its front where it ends."""
    sheet(w, shape, (0, 0, z), (1, 0, 0), (0, 1, 0), Z, mat, tint, turn=turn)
    for p in polys(shape):
        c = [q for ring in (p.exterior, *p.interiors) for q in ring.coords]
        xs, ys = (sorted({round(q[i], 3) for q in c}) for i in (0, 1))
        k = np.array([[0 if p.contains(Point((a + b) / 2, (e + f) / 2)) else -1 for a, b in zip(xs, xs[1:])] for e, f in zip(ys, ys[1:])])
        for i, j, a, b, _ in rectangles(k):
            x0, x1, y0, y1 = xs[i], xs[i + a], ys[j], ys[j + b]
            w.floor((x1 - x0, y1 - y0), ((x0 + x1) / 2, (y0 + y1) / 2), z, thick=thick, kind=kind)


def curbs(w, shape, z=CURB, deep=.14, mat='stone', tint=(.86, .84, .8)):
    """The stones along the edge of a pavement."""
    for p in polys(shape):
        for ring in (p.exterior, *p.interiors):
            c = list(ring.coords)
            m = 1 if ring.is_ccw == (ring is p.exterior) else -1
            for a, b in zip(c, c[1:]):
                n = Vector((b[1] - a[1], a[0] - b[0], 0)) * m
                strip(w, [(a[0], a[1], z - deep), (b[0], b[1], z - deep)], Z * deep, mat, tint, inside=Vector((a[0], a[1], z)) + n * 9)


def band(w, f, z, prof, mat='plaster', tint=TRIM, turn=(False, False), s0=0.0, s1=None):
    """Mouldings along a wall; prof: (outwards, height) from bottom to top. turn: which ends run round a corner."""
    s1 = f.len if s1 is None else s1
    for (d0, h0), (d1, h1) in zip(prof, prof[1:]):
        a, b = (1 if t else 0 for t in turn)
        v = [f.p(s0 - d0 * a, z + h0, d0), f.p(s1 + d0 * b, z + h0, d0), f.p(s1 + d1 * b, z + h1, d1), f.p(s0 - d1 * a, z + h1, d1)]
        n = f.out * (h1 - h0) - Z * (d1 - d0)
        quad(w, *(v if (v[1] - v[0]).cross(v[2] - v[0]).dot(n) > 0 else v[::-1]), mat, tint)
    for s, t, side in ((s0, turn[0], -1), (s1, turn[1], 1)):
        if not t:
            q = [(d, h) for d, h in prof] + [(0, prof[-1][1]), (0, prof[0][1])]
            sheet(w, Polygon(q).buffer(0), f.p(s, z), f.out, Z, f.along * side, mat, tint)


CORNICE = [(0, 0), (.09, .05), (.09, .15), (.16, .21), (.16, .28), (0, .32)]
STRING = [(0, 0), (.07, .04), (.07, .14), (0, .18)]
EAVES = [(0, 0), (.08, .04), (.08, .14), (.22, .26), (.22, .36), (0, .40)]


def arch(s, wide, high, z=0.0, n=8):
    r = wide / 2
    return Polygon([(s - r, z), (s + r, z)] + [(s + r * math.cos(math.pi * i / n), z + high - r + r * math.sin(math.pi * i / n)) for i in range(n + 1)])


def reveal(w, f, hole, d0, d1, mat='plaster', tint=TRIM, sill=True):
    """The sides of a hole in a wall."""
    c = list(hole.exterior.coords)
    m = f.p(*hole.centroid.coords[0], (d0 + d1) / 2)
    low = min(q[1] for q in c)
    for a, b in zip(c, c[1:]):
        if (a[1] < low + .01 and b[1] < low + .01 and not sill) or math.hypot(b[0] - a[0], b[1] - a[1]) < .01:
            continue
        strip(w, [f.p(*a, d0), f.p(*b, d0)], f.out * (d1 - d0), mat, tint, inside=m)


def surround(w, f, s, z, W, H, t=.14, d=.05, tint=TRIM):
    """A plain frame of plaster round a window: left, top, right."""
    a, b, h = s - W / 2, s + W / 2, z + H
    for x0, x1, z0, z1 in ((a - t, a, z, h), (b, b + t, z, h), (a - t, b + t, h, h + t)):
        quad(w, f.p(x0, z0, d), f.p(x1, z0, d), f.p(x1, z1, d), f.p(x0, z1, d), 'plaster', tint)
    quad(w, f.p(a - t, z, 0), f.p(a - t, z, d), f.p(a - t, h + t, d), f.p(a - t, h + t, 0), 'plaster', tint)
    quad(w, f.p(b + t, z, d), f.p(b + t, z, 0), f.p(b + t, h + t, 0), f.p(b + t, h + t, d), 'plaster', tint)
    quad(w, f.p(a - t, h + t, d), f.p(b + t, h + t, d), f.p(b + t, h + t, 0), f.p(a - t, h + t, 0), 'plaster', tint)
    for x, n in ((a, 1), (b, -1)):
        v = [f.p(x, z, d), f.p(x, z, 0), f.p(x, h, 0), f.p(x, h, d)]
        quad(w, *(v if n > 0 else v[::-1]), 'plaster', tint)
    quad(w, f.p(b, h, d), f.p(a, h, d), f.p(a, h, 0), f.p(b, h, 0), 'plaster', tint)


def tunnel(s):
    """The mouth of a passage through a house."""
    return arch(s, 3.0, 3.2).union(box(s - 1.5, -1, s + 1.5, .1))


def rim(w, f, s):
    """The stones round it."""
    ring = arch(s, 3.5, 3.5).difference(arch(s, 3.0, 3.2, -.01).union(box(s - 1.5, -1, s + 1.5, .1)))
    f.sheet(w, ring, .06, 'stone', PLINTH)
    edges(w, f, ring, 0, .06, 'stone', PLINTH)


def quoins(w, f, z0, z1, ends, tint=TRIM):
    """Corner stones, long and short in turn."""
    n = int((z1 - z0) / .46)
    for i in range(n):
        q = .52 if i % 2 else .32
        for s, on in ((q / 2, ends[0]), (f.len - q / 2, ends[1])):
            if on:
                f.box(w, 'plaster', (q, .10, .40), s, z0 + (i + .5) * .46, 0, tint)


def railing(w, a, b, h=1.0, posts=(1, 1), solid=True, wood=True):
    """Iron panels a metre wide under a handrail, from foot to foot."""
    a, b = Vector(a), Vector(b)
    n = max(1, round((b - a).length))
    old, w.room = w.room, .3
    x0, y0, pw, ph = w.atlas['rail']
    u0, u1, v0, v1 = x0 / 2048, (x0 + pw) / 2048, 1 - (y0 + ph) / 1024, 1 - y0 / 1024
    for i in range(n):
        p, q = a.lerp(b, i / n), a.lerp(b, (i + 1) / n)
        w.flat([p + Z * .04, q + Z * .04, q + Z * (h - .02), p + Z * (h - .02)], [(0, 1, 2, 3)], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], 'iron')
    w.beam('plain', a + Z * h, b + Z * h, .07, .05, tint=rgb('#5b3d2a') if wood else IRON)
    for p, on in ((a, posts[0]), (b, posts[1])):
        if on:
            w.b('plain', (.07, .07, h + .08), (p.x, p.y, p.z + (h + .08) / 2), tint=IRON, bevel=0, solid=False)
    w.room = old
    if solid:
        d = b - a
        w.solid((math.hypot(d.x, d.y), .08, h), (a + b) / 2 + Z * h / 2, math.degrees(math.atan2(d.y, d.x)), METAL, 2)


def balcony(w, d, f, s, z, wide, deep=.95, flowers=None):
    old, w.room = w.room, .5
    f.box(w, 'plaster', (wide, deep, .14), s, z - .07, deep / 2, TRIM)
    for x in (s - wide / 2 + .3, s + wide / 2 - .3):
        with f.at(w, x, z - .14):
            w.prism([(0, 0), (-deep * .8, 0), (-deep * .3, -.22), (0, -.55)], .16, bevel=0, axis='X', mat='plaster', tint=TRIM)
    w.room = old
    a, b, e = s - wide / 2 + .06, s + wide / 2 - .06, deep - .06
    for i, (p, q) in enumerate((((a, 0), (a, e)), ((a, e), (b, e)), ((b, e), (b, 0)))):
        railing(w, f.p(p[0], z, p[1]), f.p(q[0], z, q[1]), .95, posts=(0, i < 2), solid=False, wood=False)
    w.solid((wide, deep, 1.1) if abs(f.along.x) > .5 else (deep, wide, 1.1), f.p(s, z + .45, deep / 2), 0, METAL, 2)
    if flowers:
        for k in range(max(1, int(wide / 1.3))):
            with f.at(w, s + (k - (max(1, int(wide / 1.3)) - 1) / 2) * 1.2, z + .72, deep):
                d.put('flowers_' + 'abc'[k % 3], 0, .10, 0, 0, tint=flowers, solid=False)


# ------------------------------------------------------------------ roofs
def slopes(r, kind, t):
    """A roof over a rectangle that starts at height 0 round its edge: flat pieces as (corners, first two along the eaves)."""
    x0, y0, x1, y1 = r
    xm, ym, h = (x0 + x1) / 2, (y0 + y1) / 2, min(x1 - x0, y1 - y0) / 2
    if kind == 'x':
        k = (y1 - y0) / 2 * t
        return [[(x0, y0, 0), (x1, y0, 0), (x1, ym, k), (x0, ym, k)], [(x1, y1, 0), (x0, y1, 0), (x0, ym, k), (x1, ym, k)]], [((x0, ym, k), (x1, ym, k))]
    if kind == 'y':
        k = (x1 - x0) / 2 * t
        return [[(x1, y0, 0), (x1, y1, 0), (xm, y1, k), (xm, y0, k)], [(x0, y1, 0), (x0, y0, 0), (xm, y0, k), (xm, y1, k)]], [((xm, y0, k), (xm, y1, k))]
    k = h * t
    if x1 - x0 >= y1 - y0:
        p, q = (x0 + h, ym, k), (x1 - h, ym, k)
        out = [[(x0, y0, 0), (x1, y0, 0), q, p], [(x1, y1, 0), (x0, y1, 0), p, q], [(x1, y0, 0), (x1, y1, 0), q], [(x0, y1, 0), (x0, y0, 0), p]]
        lines_ = [(p, q), ((x0, y0, 0), p), ((x0, y1, 0), p), ((x1, y0, 0), q), ((x1, y1, 0), q)]
    else:
        p, q = (xm, y0 + h, k), (xm, y1 - h, k)
        out = [[(x1, y0, 0), (x1, y1, 0), q, p], [(x0, y1, 0), (x0, y0, 0), p, q], [(x0, y0, 0), (x1, y0, 0), p], [(x1, y1, 0), (x0, y1, 0), q]]
        lines_ = [(p, q), ((x0, y0, 0), p), ((x1, y0, 0), p), ((x0, y1, 0), q), ((x1, y1, 0), q)]
    return out, [l for l in lines_ if (Vector(l[0]) - Vector(l[1])).length > .05]


def slope(w, pts, z, mat, tint, holes=None):
    """One piece of a roof; its picture runs along the eaves and up."""
    P = [Vector(p) + Z * z for p in pts]
    u = (P[1] - P[0]).normalized()
    n = (P[1] - P[0]).cross(P[-1] - P[0]).normalized()
    v = n.cross(u)
    m = 1 / TILE[mat] / w.tile
    w.flat(P, [tuple(range(len(P)))], [((p - P[0]).dot(u) * m, (p - P[0]).dot(v) * m) for p in P], mat, tint)


def roof(w, r, eaves, kind='x', pitch=.72, over=(.55, .35), tint=None, mat='tiles', thick=.16, rafters=True, walled='', solid=True):
    """A pitched roof over the walls of a rectangle. over: how far it reaches out over the eaves and over the gables;
    walled: sides where a neighbour stands (N, E, S, W): there it ends at the wall. Returns the height of the ridge."""
    x0, y0, x1, y1 = r
    e, g = over
    ox = {'x': g, 'y': e}.get(kind, e)
    oy = {'x': e, 'y': g}.get(kind, e)
    R = [x0 - (0 if 'W' in walled else ox), y0 - (0 if 'S' in walled else oy), x1 + (0 if 'E' in walled else ox), y1 + (0 if 'N' in walled else oy)]
    if kind == 'x':
        R[1], R[3] = y0 - oy, y1 + oy
    if kind == 'y':
        R[0], R[2] = x0 - ox, x1 + ox
    z = eaves - e * pitch + .10
    pieces, ridges = slopes(R, kind, pitch)
    old, w.room = w.room, .35
    for p in pieces:
        slope(w, p, z, mat, tint)
    wood = tuple(c * .8 for c in WOODY)
    for p in pieces:
        # The board along the eaves, and the underside of what reaches over the wall.
        a, b = Vector(p[0]) + Z * z, Vector(p[1]) + Z * z
        n = Vector((b.y - a.y, a.x - b.x, 0)).normalized()
        quad(w, a - Z * thick, b - Z * thick, b, a, 'planks', wood)
        i = -n * (e + .1) + Z * ((e + .1) * pitch)
        quad(w, b - Z * thick, a - Z * thick, a - Z * thick + i, b - Z * thick + i, 'planks', wood)
        if rafters:
            L = (b - a).length
            k = max(2, int(L / .95))
            for j in range(k):
                q = a.lerp(b, (j + .5) / k) - Z * (thick + .06) + n * -.06
                w.beam('planks', q, q + i * .9, .09, .12, tint=wood)
    if kind in 'xy':
        for s in (0, 1):
            side = {'x': 'WE', 'y': 'SN'}[kind][s]
            if side in walled:
                continue
            for p in pieces:
                c = [Vector(q) + Z * z for q in p]
                lo, hi = (c[0], c[3]) if ((c[0] - c[1]).dot(Vector((-1, 0, 0) if kind == 'x' else (0, -1, 0))) > 0) == (s == 0) else (c[1], c[2])
                n = Vector((-1, 0, 0) if kind == 'x' else (0, -1, 0)) * (1 if s == 0 else -1)
                v = [lo - Z * (thick + .06), lo + Z * .02, hi + Z * .02, hi - Z * (thick + .06)]
                quad(w, *(v if (v[1] - v[0]).cross(v[2] - v[0]).dot(n) > 0 else v[::-1]), 'planks', wood)
                u = [lo - Z * thick, hi - Z * thick, hi - Z * thick - n * (g + .1), lo - Z * thick - n * (g + .1)]
                quad(w, *(u if (u[1] - u[0]).cross(u[2] - u[0]).z < 0 else u[::-1]), 'planks', wood)
    for a, b in ridges:
        w.beam(mat, Vector(a) + Z * (z + .02), Vector(b) + Z * (z + .02), .26, .12, tint=tint)
    w.room = old
    if solid:
        solids(w, R, z, kind, pitch)
    return z + max(q[2] for p in pieces for q in p)


def solids(w, r, z, kind, t, n=3):
    """A roof as a few steps, for shots and for whoever lands on it."""
    x0, y0, x1, y1 = r
    h = {'x': (y1 - y0) / 2, 'y': (x1 - x0) / 2}.get(kind, min(x1 - x0, y1 - y0) / 2)
    for i in range(n):
        q = h * (i + .5) / n
        a, b = (0 if kind == 'x' else q), (0 if kind == 'y' else q)
        w.solid((x1 - x0 - 2 * a, y1 - y0 - 2 * b, h * t / n), ((x0 + x1) / 2, (y0 + y1) / 2, z + h * t * (i + .5) / n), 0, STONE)


def chimney(w, x, y, z0, z1, size=(.9, .6), mat='plaster', tint=TRIM, pots=2):
    old, w.room = w.room, .3
    w.b(mat, (*size, z1 - z0), (x, y, (z0 + z1) / 2), tint=tint, bevel=0, solid=False)
    w.b('concrete', (size[0] + .16, size[1] + .16, .12), (x, y, z1 + .02), bevel=0, solid=False)
    for i in range(pots):
        w.lathe([(.12, 0), (.10, .42), (.13, .42), (.13, .50)], 8, m=_t(x + (i - (pots - 1) / 2) * .4, y, z1 + .06), mat='tiles', tint=rgb('#d08a62'), cap=False)
    w.room = old
    w.solid((*size, z1 - z0 + .4), (x, y, (z0 + z1) / 2 + .2), 0, STONE)


def _t(x, y, z):
    from kit import xf
    return xf((x, y, z))


# ------------------------------------------------------------------ arcades
def arches(w, f, n, wide=2.7, rise=3.25, T=.6, top=GROUND, wall=('plaster', TRIM), lining=('plaster', CEILING), base=PLINTH, solid=True, first=True):
    """A wall on arches, its outer face on the line. People walk through. first: whether the pier at its left end is not there yet."""
    step = f.len / n
    at = [(i + .5) * step for i in range(n)]
    holes = [arch(s, wide, rise, 0) for s in at]
    gone = unary_union([arch(s, wide, rise + .4, -.4) for s in at])
    gone = unary_union([h.union(box(h.bounds[0], -.5, h.bounds[2], .01)) for h in holes])
    f.sheet(w, box(0, -.3, f.len, top).difference(gone), 0, *wall)
    f.sheet(w, box(T, 0, f.len - T, CEIL).difference(gone), -T, *lining, back=True)
    for h in holes:
        reveal(w, f, h, -T, 0, *lining, sill=False)
    r = wide / 2
    old, w.room = w.room, .5
    for i in range(0 if first else 1, n + 1):
        a, b = (0 if i == 0 else at[i - 1] + r), (f.len if i == n else at[i] - r)
        for z0, z1, o in ((-.2, .42, .07), (rise - r - .10, rise - r + .06, .06)):
            # Foot and head of each pier.
            f.box(w, 'stone' if o > .065 else wall[0], (b - a + 2 * o, T + 2 * o, z1 - z0), (a + b) / 2, (z0 + z1) / 2, -T / 2, base if o > .065 else TRIM)
        if solid:
            q = f.p((a + b) / 2, top / 2, -T / 2)
            w.solid((b - a, T, top) if abs(f.along.x) > .5 else (T, b - a, top), q, 0, STONE)
    for s in at:
        with f.at(w, s, rise, .03):
            w.b('plaster', (.26, .14, .44), (0, 0, .06), tint=TRIM, bevel=0, solid=False, taper=(1.3, 1))
    w.room = old
    if solid:
        q = f.p(f.len / 2, 0, -T / 2)
        lo = rise - .5
        w.solid((f.len, T, top - lo) if abs(f.along.x) > .5 else (T, f.len, top - lo), (q.x, q.y, (lo + top) / 2), 0, STONE)


# ------------------------------------------------------------------ ground floors
DOORWAY = .85     # where the door of an open shop lies, to the right of its middle


def bays(text, f):
    """Where the parts of a ground floor lie: 'shop:hats door' -> [(kind, name, middle)]."""
    items = [(*t.split(':'), None)[:2] for t in text.split()]
    need = sum(WIDTHS[k] for k, _ in items)
    gap = (f.len - need) / len(items)
    assert gap > -.3, (text, f.len, need)
    out, s = [], gap / 2
    for k, name in items:
        m = s + WIDTHS[k] / 2
        if k in ('open', 'passage'):
            # Enemies find their way on squares of a metre: the middle of a doorway is the middle of a square.
            q = f.p(m + (DOORWAY if k == 'open' else 0), 0)
            u = q.x if abs(f.along.x) > .5 else q.y
            m += (math.floor(u) + .5 - u) * (f.along.x + f.along.y) if k == 'open' else (round(u) - u) * (f.along.x + f.along.y)
        out.append((k, name, m))
        s += WIDTHS[k] + gap
    return out


def sign(w, f, s, name, z=3.2, wide=3.15):
    """The painted board over a shop."""
    h = wide * w.atlas[name][3] / w.atlas[name][2]
    f.box(w, 'planks', (wide + .14, .07, h + .12), s, z, .05, tuple(c * .8 for c in WOODY))
    w.decal(name, wide, f.p(s, z, .085), f.out, h=h)


def ground_floor(w, d, f, text, rng, leaves, door='#5f4632', awnings=True, base=0.0):
    """Shops, doors and windows along a wall. Returns the holes it needs and the bays that are open."""
    holes, rooms = [], []
    for kind, name, s in bays(text, f):
        if kind == 'shop':
            with f.at(w, s, base):
                d.put('shop_' + 'abc'[rng.randrange(3)], 0, 0, 0, 0, tint=SHOPS[name])
                if awnings and rng.random() < .8:
                    d.put('awning_torn' if rng.random() < .3 else 'awning', 0, -.10, 2.78, 0, tint=rng.choice(('#a8443c', '#4f7a5e', '#4a6c86', '#c9913a', '#7a4b5c')), solid=False)
            sign(w, f, s, name, base + 3.25)
        elif kind == 'door':
            with f.at(w, s, base):
                d.put('house_door', 0, 0, 0, 0, tint=door, solid=False)
                d.put('lantern' if rng.random() < .6 else 'lantern_dead', .95 if rng.random() < .5 else -.95, 0, 2.35, 0, solid=False)
        elif kind == 'win':
            holes.append((s, base + 1.0, *WIN))
            with f.at(w, s, base + 1.0):
                d.put('win_' + rng.choice(('curtain', 'dark', 'shut', 'board', 'broken')), 0, 0, 0, 0, tint=leaves, solid=False)
        elif kind == 'gate':
            f.sheet(w, arch(s, 2.6, 3.1, base), .02, 'planks', tuple(c * 1.2 for c in WOODY), turn=True)
            ring = arch(s, 3.0, 3.35, base).difference(arch(s, 2.6, 3.1, base - .01))
            f.sheet(w, ring, .07, 'stone', PLINTH)
            edges(w, f, ring, 0, .07, 'stone', PLINTH)
            f.box(w, 'plain', (.05, .03, 2.9), s, base + 1.45, .03, IRON)
            for z in (.7, 2.1):
                f.box(w, 'plain', (2.5, .025, .07), s, base + z, .035, IRON)
        elif kind == 'open':
            rooms.append((kind, name, s))
            with f.at(w, s, CURB):
                d.put('shop_open', 0, .10, 0, 0, tint=SHOPS[name])
                if awnings:
                    d.put('awning', 0, 0, 2.80, 0, tint=SHOPS[name], solid=False)
            sign(w, f, s, name, base + 3.25)
        else:
            rooms.append((kind, name, s))
    return holes, rooms


# ------------------------------------------------------------------ a house
class House:
    def __init__(self, at, high, wall, leaves, roof='x', pitch=.72, style='plain', up=0.0, tint=None, seed=None, arcade='', room=None, gap=None, **fronts):
        self.r, self.high, self.wall, self.leaves = at, high, WALLS[wall], LEAVES[leaves]
        self.kind, self.pitch, self.style, self.tint = roof, pitch, style, tint
        self.eaves = GROUND + UPPER * (high - 1) + .30 + up
        self.arcade, self.room = arcade, room      # room: the rectangle of the shop one can go into
        self.gap = gap                             # where stairs lead through the parapet of a flat roof: side, from, to
        self.fronts = fronts                       # side -> what its ground floor is made of
        self.seed = seed if seed is not None else int(at[0] * 13 - at[1] * 7) & 1023
        self.sides = sides(at)
        self.shape = box(*at)

    def hidden(self, side, others):
        """What neighbours cover of a wall: (from, to, how high)."""
        f, out = self.sides[side], []
        for r, high in others:
            for g in sides(r).values():
                if g.along.dot(f.along) > -.99 or abs((g.a - f.a).dot(f.out)) > .06:
                    continue
                s0, s1 = sorted(((g.a - f.a).dot(f.along), (g.b - f.a).dot(f.along)))
                s0, s1 = max(0, s0), min(f.len, s1)
                if s1 - s0 > .3:
                    out.append((s0, s1, high))
        return out


DEEP = 3.0        # how far an arcade reaches into a house


def build(w, d, h, others):
    """One house with everything that is stuck on it."""
    rng = random.Random(h.seed)
    r = h.r
    cover = {k: h.hidden(k, others) for k in 'NESW'}
    near = {k: sum(b - a for a, b, _ in v) > h.sides[k].len * .9 for k, v in cover.items()}
    ring = 'NESW'
    # The arcade: strips along some sides, open at both ends.
    x0, y0, x1, y1 = r
    strips = {'N': box(x0, y1 - DEEP, x1, y1), 'S': box(x0, y0, x1, y0 + DEEP), 'E': box(x1 - DEEP, y0, x1, y1), 'W': box(x0, y0, x0 + DEEP, y1)}
    walk = unary_union([strips[k] for k in h.arcade]) if h.arcade else Polygon()
    core = h.shape.difference(walk)
    rooms = []
    # Where passages come out at the other side.
    through = {k: [] for k in ring}
    for k, text in h.fronts.items():
        for kind, _, s in bays(text, h.sides[k]) if k not in h.arcade else ():
            if kind == 'passage':
                through[ring[(ring.index(k) + 2) % 4]].append(h.sides[k].len - s)
    gables = {'x': 'EW', 'y': 'NS'}.get(h.kind, '')
    top = {k: (h.sides[k].len / 2) * h.pitch if k in gables else 0 for k in 'NESW'}
    for k in 'NESW':
        f = h.sides[k]
        front = k in h.fronts
        turn = (not near[ring[(ring.index(k) + 1) % 4]], not near[ring[ring.index(k) - 1]])      # corners that are seen: left, right
        whole = box(0, -.35, f.len, h.eaves)
        if top[k]:
            whole = whole.union(Polygon([(0, h.eaves - .01), (f.len, h.eaves - .01), (f.len / 2, h.eaves + top[k])]))
        for s0, s1, high in cover[k]:
            whole = whole.difference(box(s0 - .001, -1, s1 + .001, high))
        if whole.area < .2:
            continue
        w.room = 1.0 if front else .45
        holes = []
        # Upper floors.
        n = max(1, round(f.len / (2.45 if front else 3.4)))
        for i in range(1, h.high):
            z = GROUND + UPPER * (i - 1) + .85
            for j in range(n):
                s = f.len * (j + .5) / n
                if not whole.buffer(-.2).contains(box(s - .7, z - .1, s + .7, z + WIN[1] + .1)):
                    continue
                if not front and rng.random() < .5:
                    continue
                if h.style == 'chalet' and front and i == h.high - 1 and k in gables:
                    # Glass doors to the long balcony.
                    z -= .75
                    holes.append((s, z, 1.15, 2.35))
                    with f.at(w, s, z):
                        d.put('tall_' + rng.choice(('curtain', 'dark', 'broken')), 0, 0, 0, 0, tint=h.leaves, solid=False)
                    continue
                holes.append((s, z, *WIN))
                look = rng.choices(('curtain', 'dark', 'broken', 'blind', 'board', 'shut', 'lit'), (32, 20, 18, 10, 5, 12, 4 if front else 1))[0]
                with f.at(w, s, z):
                    d.put('win_shut' if look == 'shut' else f'win_{look}' if front or rng.random() < .4 else f'win_{look}_bare', 0, 0, 0, 0, tint=h.leaves, solid=False)
                    if front and look in ('curtain', 'dark', 'lit') and rng.random() < .30:
                        d.put('flowers_' + rng.choice('abc'), 0, 0, 0, 0, tint=rng.choice(('#c8443c', '#d9849a', '#e6dcc6', '#b04a7a')), solid=False)
                if h.style in ('plain', 'rich') and front:
                    surround(w, f, s, z, *WIN)
                if h.style == 'rich' and front and i == 1:
                    f.box(w, 'plaster', (WIN[0] + .5, .24, .10), s, z + WIN[1] + .30, .10, TRIM)
        if top[k] > 2.2:
            # A small window under the ridge.
            s, z = f.len / 2, h.eaves + .35
            holes.append((s, z, .72, .95))
            with f.at(w, s, z):
                d.put('small_' + rng.choice(('curtain', 'dark', 'broken')), 0, 0, 0, 0, solid=False)
            surround(w, f, s, z, .72, .95, .10)
        # The ground floor, unless an arcade opens there.
        g, more = f, []
        if front and k in h.arcade:
            n_ = max(1, round(f.len / 3.7))
            i, j = ring[(ring.index(k) + 1) % 4], ring[ring.index(k) - 1]
            arches(w, f, n_, first=i not in h.arcade)
            whole = whole.difference(box(-1, -1, 99, GROUND))
            a, b = (DEEP if i in h.arcade else 0), (DEEP if j in h.arcade else 0)
            g = Face(f.p(a, 0, -DEEP)[:2], f.p(f.len - b, 0, -DEEP)[:2])
            w.room = .8
            more, open_ = ground_floor(w, d, g, h.fronts[k], rng, h.leaves, awnings=False, base=CURB)
            rooms += [(g, *q) for q in open_]
            wall_ = box(0, 0, g.len, CEIL).difference(unary_union([box(s - a_ / 2, z, s + a_ / 2, z + b_) for s, z, a_, b_ in more] or [Polygon()]))
            for kind, name, s in open_:
                wall_ = wall_.difference(box(s - 1.5, 0, s + 1.5, CURB + 2.72))
            g.sheet(w, wall_, 0, 'plaster', h.wall)
            for s, z, a_, b_ in more:
                reveal(w, g, box(s - a_ / 2, z, s + a_ / 2, z + b_), -.17, 0, 'plaster', h.wall)
            for side, q in ((0, i), (1, j)):
                # The open end of the arcade, unless the neighbour's goes on.
                if q in h.arcade or near[q]:
                    continue
                e = h.sides[q]
                ends = Face(e.p(e.len - DEEP, 0)[:2], e.p(e.len, 0)[:2]) if side == 0 else Face(e.p(0, 0)[:2], e.p(DEEP, 0)[:2])
                w.room = 1.0
                arches(w, ends, 1, wide=1.75, rise=2.95, first=side == 0)
            w.room = 1.0
        elif front:
            more, open_ = ground_floor(w, d, f, h.fronts[k], rng, h.leaves)
            rooms += [(f, *q) for q in open_]
            holes += more
            for kind, name, s in open_:
                whole = whole.difference(box(s - 1.5, -1, s + 1.5, CURB + 2.72) if kind == 'open' else tunnel(s))
        elif through[k]:
            for s in through[k]:
                whole = whole.difference(tunnel(s))
                rim(w, f, s)
        elif not near[k]:
            s = f.len * rng.uniform(.3, .7)
            if whole.contains(box(s - .8, 0, s + .8, 2.6)):
                with f.at(w, s, 0):
                    d.put('house_door', 0, 0, 0, 0, tint='#5f5a50', solid=False)
        for q in (h.arcade if not front else ''):
            # Where the end of an arcade opens in this wall, there is no wall.
            if ring[(ring.index(k) + 1) % 4] == q and not near[k]:
                whole = whole.difference(box(-1, -1, DEEP, GROUND))
            if ring[ring.index(k) - 1] == q and not near[k]:
                whole = whole.difference(box(f.len - DEEP, -1, f.len + 1, GROUND))
        shape = whole.difference(unary_union([box(s - a / 2, z, s + a / 2, z + b) for s, z, a, b in holes] or [Polygon()]))
        skin(w, d, h, f, k, shape, holes, front, turn, gables, rng)
        for s, z, a, b in holes:
            reveal(w, f, box(s - a / 2, z, s + a / 2, z + b), -.17, 0, 'plaster', h.wall if front else tuple(c * .92 for c in h.wall))
    # Roof, chimneys, dormers.
    w.room = .35
    walled = ''.join(k for k in 'NESW' if near[k])
    if h.kind == 'flat':
        terrace(w, h, near)
        ridge = h.eaves + 1
    else:
        ridge = roof(w, r, h.eaves, h.kind, h.pitch, (.75, .7) if h.style == 'chalet' else (.55, .32), h.tint, walled=walled)
        for i in range(1 if x1 - x0 < 10 else 2):
            if h.kind == 'y':
                x, y = (x0 + x1) / 2 + rng.choice((-1, 1)) * (x1 - x0) * .22, y0 + (y1 - y0) * (.3 + .45 * i + rng.uniform(-.08, .08))
            else:
                x, y = x0 + (x1 - x0) * (.28 + .46 * i + rng.uniform(-.08, .08)), (y0 + y1) / 2 + rng.choice((-1, 1)) * (y1 - y0) * .2
            chimney(w, x, y, h.eaves + .4, ridge + rng.uniform(.3, .8), mat=rng.choice(('plaster', 'brick')), tint=rng.choice((TRIM, h.wall)) if rng.random() < .5 else None)
        dormers(w, d, h, rng, near)
    # What one can walk into, and what stops shots and feet.
    free = Polygon()
    for f, kind, name, s in rooms:
        if kind == 'passage':
            deep = h.sides['E' if abs(f.along.x) > .5 else 'N'].len
            rim(w, f, s)
            old, w.room = w.room, .7
            reveal(w, f, arch(s, 3.0, 3.2), -deep, 0, 'plaster', h.wall, sill=False)
            w.room = old
            free = free.union(patch(f, s - 1.5, s + 1.5, -deep - .1, .1))
        else:
            free = free.union(patch(f, s - 1.5, s + 1.5, -WALL - .1, .1))
    if h.room:
        free = free.union(box(*h.room))
    if walk.area or free.area:
        blocks(w, core.difference(free), -.4, GROUND)
        blocks(w, h.shape, GROUND, h.eaves + .1)
    else:
        blocks(w, h.shape, -.4, h.eaves + .1)
    if walk.area:
        floors(w, walk, CURB, 'concrete', (.95, .92, .86))
        curbs(w, walk)
        sheet(w, walk, (0, 0, CEIL), (1, 0, 0), (0, 1, 0), -Z, 'plaster', CEILING)
    return walk, rooms


WALL = .3        # between a shop and the street


def patch(f, s0, s1, d0, d1):
    """A rectangle of the plan before or behind a wall."""
    a, b = f.p(s0, 0, d0), f.p(s1, 0, d1)
    return box(min(a.x, b.x), min(a.y, b.y), max(a.x, b.x), max(a.y, b.y))


def skin(w, d, h, f, k, shape, holes, front, turn, gables, rng):
    """The wall itself: plaster, beams or boards, with mouldings and corner stones."""
    wall = h.wall if front else tuple(c * .92 for c in h.wall)
    if not front:
        f.sheet(w, shape, 0, 'plaster', wall)
        for s in ([f.len * .97] if rng.random() < .5 and shape.contains(Point(f.len * .97, 1)) else []):
            with f.at(w, s, 0, .07):
                w.tube([(0, 0, .1), (0, 0, h.eaves - .3)], .045, 6, mat='plate', tint=COPPER, cap=False)
        return
    low = shape.intersection(box(-1, -1, 99, GROUND))
    high = shape.intersection(box(-1, GROUND, 99, 99))
    if h.style == 'chalet':
        # White plaster below, dark boards and a carved balcony above.
        f.sheet(w, low, 0, 'plaster', WALLS['white'])
        f.sheet(w, high, 0, 'planks', BOARDS)
        for s, z, a, b in holes:
            if z > GROUND:
                surround(w, f, s, z, a, b, .10, .05, WALLS['white'])
        f.box(w, 'planks', (f.len + .1, .16, .26), f.len / 2, GROUND, .06, WOODY)
        if k in gables:
            gallery(w, d, f, h)
    elif h.style == 'half':
        f.sheet(w, low, 0, 'plaster', wall)
        f.sheet(w, high, 0, 'plaster', WALLS['white'])
        timbers(w, f, h, high, holes)
    else:
        f.sheet(w, low, 0, 'plaster', TRIM if h.style == 'rich' and k not in h.arcade else wall)
        f.sheet(w, high, 0, 'plaster', wall)
    if h.style in ('plain', 'rich'):
        band(w, f, GROUND - .16, CORNICE if h.style == 'rich' else STRING, turn=turn)
        if h.kind != 'flat' and k not in gables:
            band(w, f, h.eaves - .62, EAVES, turn=turn)
        if h.style == 'rich':
            for i in range(2, h.high):
                band(w, f, GROUND + UPPER * (i - 1) - .10, STRING, turn=turn)
            quoins(w, f, GROUND + .3, h.eaves - .7, turn)
            s = f.len / 2
            near_ = min((q for q in holes if abs(q[1] - GROUND - .85) < .1), key=lambda q: abs(q[0] - s), default=None)
            if near_ and f.len > 8:
                balcony(w, d, f, near_[0], GROUND + .55, 2.6, flowers='#c8443c' if rng.random() < .6 else None)
    if k not in h.arcade:
        # A plinth of stone, open where doors and shops are.
        free = low.intersection(box(-1, -.35, 99, .7))
        for kind, name, s in bays(h.fronts[k], f):
            if kind != 'win':
                free = free.difference(box(s - WIDTHS[kind] / 2 - .1, -1, s + WIDTHS[kind] / 2 + .1, 2))
        f.sheet(w, free, .06, 'stone', PLINTH)
        edges(w, f, free, 0, .06, 'stone', PLINTH, skip=lambda a, b: a[1] < -.3 and b[1] < -.3)
    if h.kind not in ('flat',) and k not in gables:
        # A gutter with its pipe.
        z, o = h.eaves - .55 * h.pitch + .02, .62
        w.tube([f.p(-.3 * turn[0], z, o), f.p(f.len + .3 * turn[1], z, o)], .075, 6, mat='plate', tint=COPPER)
        s = .22 if turn[0] else f.len - .22
        w.tube([f.p(s, z, o), f.p(s, z - .5, .10), f.p(s, .1 if k not in h.arcade else GROUND, .10)], .045, 6, mat='plate', tint=COPPER, cap=False)


def timbers(w, f, h, shape, holes):
    """Half-timbering over the upper floors: posts, rails and braces."""
    dark, t, o = tuple(c * .72 for c in WOODY), .17, .035
    n = max(3, round(f.len / 1.225))
    gone = unary_union([box(s - a / 2 - .04, z - .12, s + a / 2 + .04, z + b + .04) for s, z, a, b in holes] or [Polygon()])
    bars = []
    levels = [GROUND + UPPER * i for i in range(h.high)]
    for z in levels:
        bars.append(box(-.02, z - .13, f.len + .02, z + .13))
    for z in levels[:-1]:
        bars.append(box(0, z + .73, f.len, z + .73 + t * .8))
    for i in range(n + 1):
        s = min(max(f.len * i / n, t / 2), f.len - t / 2)
        bars.append(box(s - t / 2, GROUND, s + t / 2, levels[-1]))
    for j, z in enumerate(levels[:-1]):
        for i in range(n):
            a, b = f.len * i / n, f.len * (i + 1) / n
            m = (i + j) % 3
            if (i in (0, n - 1) or m == 0) and gone.intersection(box(a + .1, z + .2, b - .1, z + UPPER - .2)).area < .2:
                bars.append(LineString([(a, z), (b, z + UPPER)] if (i < n / 2) else [(b, z), (a, z + UPPER)]).buffer(t / 2, cap_style='flat'))
            elif m == 1:
                bars.append(LineString([(a, z + .1), (b, z + .8)]).buffer(t * .4, cap_style='flat'))
                bars.append(LineString([(b, z + .1), (a, z + .8)]).buffer(t * .4, cap_style='flat'))
    if shape.bounds and shape.bounds[3] > h.eaves + .5:
        L, e = f.len, h.eaves
        k = shape.bounds[3] - e
        bars += [LineString([(L / 2 - L * .32, e), (L / 2 - L * .32, e + k)]).buffer(t / 2), LineString([(L / 2 + L * .32, e), (L / 2 + L * .32, e + k)]).buffer(t / 2),
                 box(0, e + k * .42, L, e + k * .42 + t)]
    net = unary_union(bars).intersection(shape.buffer(.001)).difference(gone)
    f.sheet(w, net, o, 'planks', dark)
    edges(w, f, net, 0, o, 'planks', dark)


def gallery(w, d, f, h):
    """The balcony of a chalet, as long as its front, with a carved rail."""
    z, deep = GROUND + UPPER * (h.high - 2) + .10, 1.25
    L = f.len
    dark = rgb('#7d5636')
    f.box(w, 'planks', (L, deep, .12), L / 2, z - .06, deep / 2, dark)
    old, w.room = w.room, .5
    for i in range(max(2, round(L / 2.6)) + 1):
        s = .3 + (L - .6) * i / max(2, round(L / 2.6))
        w.beam('planks', f.p(s, z - .75, .02), f.p(s, z - .12, deep - .15), .12, tint=dark)
        w.beam('planks', f.p(s, z, deep - .08), f.p(s, z + 2.3, deep - .08), .12, tint=dark)
    n = round(L / .42)
    for i in range(n):
        s = L * (i + .5) / n
        q = Polygon([(s - .15, z + .10), (s + .15, z + .10), (s + .15, z + .42), (s + .08, z + .52), (s + .15, z + .62), (s + .15, z + .86), (s - .15, z + .86), (s - .15, z + .62), (s - .08, z + .52), (s - .15, z + .42)])
        f.sheet(w, q, deep - .05, 'planks', BOARDS, turn=True)
        f.sheet(w, q, deep - .07, 'planks', BOARDS, turn=True, back=True)
    f.box(w, 'planks', (L, .12, .08), L / 2, z + .92, deep - .06, dark)
    w.room = old
    for i in range(int(L / 1.5)):
        with f.at(w, (i + .5) * L / int(L / 1.5), z + .80, deep):
            d.put('flowers_' + 'abc'[i % 3], 0, .16, 0, 0, tint='#c8443c' if i % 4 else '#e6dcc6', solid=False)
    q = f.p(L / 2, z + .4, deep / 2)
    w.solid((L, deep, 1.2) if abs(f.along.x) > .5 else (deep, L, 1.2), q, 0, WOOD)


def dormers(w, d, h, rng, near):
    """Little houses with windows in the slopes that look to the street."""
    if h.style == 'chalet':
        return
    for k in h.fronts:
        f = h.sides[k]
        if k in {'x': 'EW', 'y': 'NS'}.get(h.kind, '') or f.len < 7 or (h.kind == 'hip' and f.len < 9.5):
            continue
        depth = h.sides['E' if k in 'NS' else 'N'].len / 2
        if depth * h.pitch < 2.4:
            continue
        n = max(1, int((f.len - (7 if h.kind == 'hip' else 2.5)) / 3))
        for i in range(n):
            s = f.len / 2 + (i - (n - 1) / 2) * 3.1
            up = 1.15
            with f.at(w, s, h.eaves + .10 + up * h.pitch, -up):
                d.put('dormer_' + rng.choice(('curtain', 'dark', 'broken')), 0, 0, 0, 0, tint=h.tint or '#c9a890', solid=False)


def terrace(w, h, near):
    """A flat roof with a parapet."""
    x0, y0, x1, y1 = h.r
    z = h.eaves
    T = .35
    inner = box(x0 + T, y0 + T, x1 - T, y1 - T)
    side, a, b = h.gap or ('', 0, 0)
    if side:
        inner = inner.union(patch(h.sides[side], a, b, -T - .01, 0))
    floors(w, inner, z, 'glaze', rgb('#c98a66'), thick=.4)
    for k, f in h.sides.items():
        way = box(a, z, b, z + 2) if k == side else Polygon()
        f.sheet(w, box(0, z - .05, f.len, z + 1.0).difference(way), 0, 'plaster', h.wall)
        f.sheet(w, box(T, z, f.len - T, z + 1.0).difference(way), -T, 'plaster', h.wall, back=True)
        band(w, f, z - .45, EAVES, turn=(True, True))
        if k == side:
            reveal(w, f, box(a, z, b, z + 1), -T, 0, 'plaster', h.wall, sill=False)
        for s0, s1 in ((0, a), (b, f.len)) if k == side else ((0, f.len),):
            size = lambda t, high: (s1 - s0 + t, T + t, high) if abs(f.along.x) > .5 else (T + t, s1 - s0 + t, high)
            w.solid(size(0, 1.0), f.p((s0 + s1) / 2, z + .5, -T / 2), 0, STONE)
            w.b('stone', size(.1, .09), f.p((s0 + s1) / 2, z + 1.04, -T / 2), tint=PLINTH, bevel=0, solid=False)
