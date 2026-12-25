"""Buildings from floor plans: rooms painted on a grid of metres become walls, floors, ceilings and solids.

A Building has storeys, a storey has a grid of letters. Cells with the same letter are one room; between
different letters stands a wall, unless the pair is `open`. Openings cut doors and windows, `cut` tears
a part of the building away. Local axes are those of the World's frame: x east, y north, z up.
"""
import math

import numpy as np
import shapely
from mathutils import Vector
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

from build import KIND, STONE, TILE

HALF = .1            # half the thickness of a wall between rooms
Z = Vector((0, 0, 1))


def polys(g):
    if g is None or g.is_empty:
        return []
    if g.geom_type == 'Polygon':
        return [g] if g.area > 1e-4 else []
    return [q for p in getattr(g, 'geoms', []) for q in polys(p)]


def lines(g):
    if g is None or g.is_empty:
        return []
    if g.geom_type in ('LineString', 'LinearRing'):
        return [g] if g.length > 1e-3 else []
    return [q for p in getattr(g, 'geoms', []) for q in lines(p)]


def torn(pts, rng, amp=.22, step=.55, closed=True):
    """A broken outline: every edge gets extra points that stray to both sides. Points with a third value stay put."""
    out = []
    n = len(pts)
    for i in range(n if closed else n - 1):
        a, b = pts[i], pts[(i + 1) % n]
        out.append((a[0], a[1]))
        if len(a) > 2 and len(b) > 2:
            continue
        d = math.hypot(b[0] - a[0], b[1] - a[1])
        k = max(1, round(d / step))
        nx, ny = -(b[1] - a[1]) / max(d, 1e-6), (b[0] - a[0]) / max(d, 1e-6)
        for j in range(1, k):
            t, o = (j + rng.uniform(-.25, .25)) / k, rng.uniform(-amp, amp)
            out.append((a[0] + (b[0] - a[0]) * t + nx * o, a[1] + (b[1] - a[1]) * t + ny * o))
    if not closed:
        out.append(tuple(pts[-1][:2]))
    return out


def sheet(w, shape, o, ex, ey, face, mat, tint=None, from_=0.0, turn=False, **k):
    """A flat piece: a 2D shape in the plane o + ex * s + ey * t, seen from the side `face` points to.
    The surface picture starts at t = from_."""
    o, ex, ey = Vector(o), Vector(ex), Vector(ey)
    back = ex.cross(ey).dot(Vector(face)) < 0
    m = 1 / TILE[mat] / w.tile
    # The picture runs on over corners and floors: it starts at the building's own corner.
    s0 = o.dot(ex)
    for p in polys(shape):
        pts, seen, faces, uvs = [], {}, [], []

        def v(q):
            key = (round(q[0], 3), round(q[1], 3))
            if key not in seen:
                seen[key] = len(pts)
                pts.append(o + ex * q[0] + ey * q[1])
                a, b = (q[0] + s0) * m, (q[1] - from_) * m
                uvs.append((b, a) if turn else (a, b))
            return seen[key]
        for t in shapely.constrained_delaunay_triangles(p).geoms:
            c = list(t.exterior.coords)[:3]
            if t.exterior.is_ccw == back:
                c.reverse()
            q = [v(x) for x in c]
            if len(set(q)) == 3:
                faces.append(q)
        if faces:
            w.flat(pts, faces, uvs, mat, tint, **k)


def flat_uv(w, pts, n, mat, turn=False):
    """Picture coordinates of a face that looks along n, like World.add makes them."""
    k = 1 / TILE[mat] / w.tile
    ax = max(range(3), key=lambda i: abs(n[i]))
    out = []
    for c in pts:
        a, b = (c[1], c[2]) if ax == 0 else (c[0], c[2]) if ax == 1 else (c[0], c[1])
        out.append((b * k, a * k) if turn else (a * k, b * k))
    return out


def quad(w, a, b, c, d, mat, tint=None, turn=False, **k):
    P = [Vector(p) for p in (a, b, c, d)]
    n = (P[1] - P[0]).cross(P[2] - P[0]) + (P[2] - P[0]).cross(P[3] - P[0])
    w.flat(P, [(0, 1, 2, 3)], flat_uv(w, P, n, mat, turn), mat, tint, **k)


def strip(w, pts, across, mat, tint=None, inside=None, flip=False, **k):
    """A band along a line of 3D points, as wide as the vector `across`. inside: a point it faces."""
    a = Vector(across)
    P = [Vector(p) for p in pts]
    if inside is not None:
        flip = (P[1] - P[0]).cross(a).dot(Vector(inside) - P[0]) < 0
    for p, q in zip(P, P[1:]):
        if (q - p).length > 1e-4:
            f = (p, q, q + a, p + a)
            quad(w, *(f[::-1] if flip else f), mat, tint, **k)


class Finish:
    """What a kind of room is made of. walls: (height up to, surface, colour) from the floor up. low: how high
    the outer walls are where there is no ceiling."""

    def __init__(self, floor=None, walls=(), ceil=None, skirt=None, rail=None, crown=None, zone=0, turn=False, floored=True, room=None, low=None):
        self.floor, self.walls, self.ceil, self.low = floor, list(walls), ceil, low
        self.skirt, self.rail, self.crown, self.zone, self.turn, self.floored, self.room = skirt, rail, crown, zone, turn, floored, room


class Opening:
    """A door or window in the wall on the line x = c (axis 'y') or y = c (axis 'x'), centred at `at`."""

    def __init__(self, axis, c, at, sill, width, height, arch=False, d0=-HALF, d1=HALF, jamb=('planks', None), blind=False, walk=None):
        self.axis, self.c, self.at, self.sill, self.width, self.height = axis, c, at, sill, width, height
        self.d0, self.d1, self.jamb, self.blind, self.arch = d0, d1, jamb, blind, arch
        self.walk = sill if walk is None else walk
        a, b, top = at - width / 2, at + width / 2, sill + height
        if arch:
            r = width / 2
            n = 10
            pts = [(a, sill), (b, sill)] + [(at + r * math.cos(math.pi * i / n), top - r + r * math.sin(math.pi * i / n)) for i in range(n + 1)]
        else:
            pts = [(a, sill), (b, sill), (b, top), (a, top)]
        self.shape = Polygon(pts)

    def point(self, s, z, d=0.0):
        return Vector((s, self.c + d, z)) if self.axis == 'x' else Vector((self.c + d, s, z))

    def reveal(self, w, floor=None):
        """The sides of the hole. floor: height at which there is a threshold instead of a sill."""
        c = list(self.shape.exterior.coords)
        if not self.shape.exterior.is_ccw:
            c.reverse()
        mid = self.point(self.at, self.sill + self.height * .5, (self.d0 + self.d1) / 2)
        across = self.point(0, 0, self.d1) - self.point(0, 0, self.d0)
        run = []
        for a, b in zip(c, c[1:]):
            if floor is not None and abs(a[1] - floor) < .02 and abs(b[1] - floor) < .02:
                continue
            run.append((a, b))
        # Straight sides one by one, the arch in one piece.
        for a, b in run:
            strip(w, [self.point(*a, self.d0), self.point(*b, self.d0)], across, self.jamb[0], self.jamb[1], inside=mid)


class Storey:
    def __init__(self, b, z, clear=3.1, slab=.3):
        self.b, self.z, self.clear, self.slab = b, z, clear, slab
        self.grid = np.full((b.h, b.w), ' ')
        self.finish, self.open_ = {}, set()
        self.cut = None          # polygon that is gone, with walls and all
        self.holes = []          # polygons missing from this floor
        self.bites = []          # (axis, c, polygon (along, z)): holes in walls with broken edges
        self.regions = {}

    def paint(self, letter, u0, v0, u1, v1):
        self.grid[v0:v1, u0:u1] = letter

    def open(self, *pairs):
        for p in pairs:
            self.open_ |= {(p[0], p[1]), (p[1], p[0])}

    def cell(self, i, j):
        return self.grid[j, i] if 0 <= i < self.b.w and 0 <= j < self.b.h else 'O'

    def runs(self):
        """Walls between rooms: (axis, line, from, to), as long as they go straight."""
        out = []
        for axis in 'yx':
            n, m = (self.b.w, self.b.h) if axis == 'y' else (self.b.h, self.b.w)
            for c in range(1, n):
                start = None
                for s in range(m + 1):
                    wall = False
                    if s < m:
                        p, q = (self.cell(c - 1, s), self.cell(c, s)) if axis == 'y' else (self.cell(s, c - 1), self.cell(s, c))
                        wall = p != q and (p, q) not in self.open_ and not (p in ' x' and q in ' x')
                    if wall and start is None:
                        start = s
                    if not wall and start is not None:
                        out.append((axis, c, start, s))
                        start = None
        return out

    def plan(self):
        """Works out the clear space of each room."""
        seg = [LineString([(c, a), (c, b)] if ax == 'y' else [(a, c), (b, c)]).buffer(HALF, cap_style='square') for ax, c, a, b in self.runs()]
        self.walls = unary_union(seg) if seg else Polygon()
        self.full = box(0, 0, self.b.w, self.b.h)
        for letter in sorted(set(self.grid.ravel()) - set(' x')):
            js, is_ = np.nonzero(self.grid == letter)
            g = unary_union([box(i, j, i + 1, j + 1) for i, j in zip(is_, js)]).difference(self.walls)
            if self.cut is not None:
                g = g.difference(self.cut)
            self.regions[letter] = g

    def nofloor(self):
        """Where this storey has no floor: open halls, stairwells, holes, what fell down."""
        g = [r for k, r in self.regions.items() if not self.finish[k].floored]
        return unary_union(g + [Polygon(h) if not hasattr(h, 'geom_type') else h for h in self.holes] + ([self.cut] if self.cut is not None else []))

    def build(self, w, above=None):
        z, top = self.z, self.z + self.clear
        gone = above.nofloor() if above else None
        holes = unary_union([Polygon(h) if not hasattr(h, 'geom_type') else h for h in self.holes]) if self.holes else None
        doors = [o for o in self.b.openings if abs(o.walk - z) < .7 and o.d0 > -.2 and o.d1 < .2]
        for letter, region in self.regions.items():
            f = self.finish[letter]
            w.zone, room = f.zone, w.room
            if f.room:
                w.room = f.room
            if f.floored and f.floor:
                g = region if holes is None else region.difference(holes)
                sheet(w, g, (0, 0, z), (1, 0, 0), (0, 1, 0), Z, f.floor[0], f.floor[1], turn=f.turn)
            if f.ceil:
                g = region if gone is None else region.difference(gone)
                sheet(w, g, (0, 0, top), (1, 0, 0), (0, 1, 0), -Z, f.ceil[0], f.ceil[1])
            for p in polys(region):
                p = shapely.geometry.polygon.orient(p)
                for ring in [p.exterior, *p.interiors]:
                    self.sides(w, f, list(ring.coords)[:-1], gone)
            w.room = room
        # Thresholds under doors.
        for o in doors:
            a, b = o.at - o.width / 2, o.at + o.width / 2
            r = box(a, o.c + o.d0, b, o.c + o.d1) if o.axis == 'x' else box(o.c + o.d0, a, o.c + o.d1, b)
            sheet(w, r, (0, 0, z), (1, 0, 0), (0, 1, 0), Z, 'planks', (.62, .5, .42))
        self.edges(w, holes)
        self.ends(w, gone)

    def edges(self, w, holes, mat='plaster', tint=(.93, .90, .82)):
        """The front of the floor slab where it ends: smooth round open halls, broken where it fell."""
        rough = [g for g in (self.cut, holes) if g is not None]
        slab = self.full.difference(self.nofloor())
        for p in polys(slab):
            p = shapely.geometry.polygon.orient(p)
            for ring in [p.exterior, *p.interiors]:
                c = list(ring.coords)
                for a, b in zip(c, c[1:]):
                    m = Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                    L = math.hypot(b[0] - a[0], b[1] - a[1])
                    if L < .004:
                        continue
                    out = Vector((b[1] - a[1], a[0] - b[0], 0)) / L
                    torn_ = any(g.boundary.distance(m) < .004 for g in rough)
                    if not torn_ and (self.full.boundary.distance(m) < .004 or self.walls.distance(m) < .004):
                        continue
                    q = Vector((a[0], a[1], self.z - self.slab))
                    zone = w.zone
                    w.zone = self.zone_at(m)
                    strip(w, [q, (b[0], b[1], q.z)], Z * self.slab, 'concrete' if torn_ else mat, (.8, .76, .7) if torn_ else tint, inside=q + out)
                    w.zone = zone

    def zone_at(self, p):
        """The zone of the room next to a point."""
        best = min(self.regions, key=lambda k: self.regions[k].distance(p) + (0 if self.finish[k].floored else .5))
        return self.finish[best].zone

    def ends(self, w, gone):
        """Bricks where walls broke off, and the tops of walls that lost their ceiling."""
        z, top = self.z, self.z + self.clear
        if self.cut is not None:
            for p in polys(self.walls.difference(self.cut)):
                p = shapely.geometry.polygon.orient(p)
                c = list(p.exterior.coords)
                for a, b in zip(c, c[1:]):
                    m = Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                    L = math.hypot(b[0] - a[0], b[1] - a[1])
                    if L < .01 or self.cut.boundary.distance(m) > .004:
                        continue
                    w.zone = self.zone_at(m)
                    q = Vector((a[0], a[1], z))
                    strip(w, [q, (b[0], b[1], z)], Z * self.clear, 'stone', (.95, .78, .66), inside=q + Vector((b[1] - a[1], a[0] - b[0], 0)))
        if gone is not None:
            g = self.walls.difference(self.cut).intersection(gone) if self.cut is not None else self.walls.intersection(gone)
            for p in polys(g):
                w.zone = self.zone_at(p.representative_point())
                sheet(w, p, (0, 0, top), (1, 0, 0), (0, 1, 0), Z, 'stone', (.95, .78, .66))

    def sides(self, w, f, c, gone):
        """Wall faces, skirting boards and mouldings along the outline of a room (inside to the left)."""
        z, top = self.z, self.z + self.clear
        n = len(c)
        for i in range(n):
            p, q = c[i], c[(i + 1) % n]
            dx, dy = q[0] - p[0], q[1] - p[1]
            L = math.hypot(dx, dy)
            if L < .004 or min(abs(dx), abs(dy)) > 1e-3:
                continue
            axis = 'x' if abs(dx) > abs(dy) else 'y'
            inward = Vector((-dy / L, dx / L, 0))
            m = Point((p[0] + q[0]) / 2 - inward.x * .05, (p[1] + q[1]) / 2 - inward.y * .05)
            outer = not self.full.contains(m)
            if not outer and not self.walls.contains(m):
                continue
            line = p[1] if axis == 'x' else p[0]
            a, b = sorted((p[0], q[0]) if axis == 'x' else (p[1], q[1]))
            lo = z if f.floored else z - self.slab
            shape = box(a, lo, b, z + f.low if outer and f.low else top)
            passes = []
            for o in self.b.openings:
                if o.axis == axis and min(abs(line - o.c - o.d0), abs(line - o.c - o.d1)) < .03 and not o.blind:
                    shape = shape.difference(o.shape)
                    if o.sill < z + .12 and o.sill + o.height > z + .5:
                        passes.append((o.at - o.width / 2, o.at + o.width / 2))
            for ax, cc, g in self.bites + self.b.bites:
                if ax == axis and abs(line - cc) < .6:
                    shape = shape.difference(g)
            o0 = Vector((0, line, 0)) if axis == 'x' else Vector((line, 0, 0))
            ex = Vector((1, 0, 0)) if axis == 'x' else Vector((0, 1, 0))
            h0 = lo
            for h1, mat, tint in f.walls:
                h1 = top if h1 is None else min(top, z + h1)
                sheet(w, shape.intersection(box(a, h0, b, h1)), o0, ex, Z, inward, mat, tint, from_=z)
                h0 = h1
            # Boards and mouldings run past outside corners and stop at doors.
            prev, nxt = c[i - 1], c[(i + 2) % n]
            out0 = (p[0] - prev[0]) * dy - (p[1] - prev[1]) * dx < 0
            out1 = dx * (nxt[1] - q[1]) - dy * (nxt[0] - q[0]) < 0
            lo_, hi_ = (out0, out1) if (q[0] - p[0] if axis == 'x' else q[1] - p[1]) > 0 else (out1, out0)
            for kind, size, y0 in ((f.skirt, .02, z), (f.crown, .13, top)):
                if not kind or (outer and f.low):
                    continue
                run = LineString([(a - (size if lo_ else 0), 0), (b + (size if hi_ else 0), 0)])
                if y0 == z:
                    if not f.floored:
                        continue
                    for s in passes:
                        run = run.difference(box(s[0] - .1, -1, s[1] + .1, 1))
                    for g in self.b.bites + self.bites:
                        if g[0] == axis and abs(line - g[1]) < .6:
                            hit = g[2].intersection(box(a, z, b, z + .1))
                            if not hit.is_empty:
                                run = run.difference(box(hit.bounds[0], -1, hit.bounds[2], 1))
                for g in lines(run):
                    s0, s1 = g.coords[0][0], g.coords[-1][0]
                    A, B = o0 + ex * s0, o0 + ex * s1
                    if y0 == z:
                        h = kind[2] if len(kind) > 2 else .14
                        strip(w, [A + inward * size + Z * z, B + inward * size + Z * z], Z * h, kind[0], kind[1], inside=A + inward * 2 + Z * z)
                        strip(w, [A + inward * size + Z * (z + h), B + inward * size + Z * (z + h)], -inward * size, kind[0], kind[1], inside=A + Z * (z + 9))
                    else:
                        P = [(0, -.17), (.03, -.17), (.05, -.10), (.11, -.05), (.13, -.02), (.13, 0)]
                        for (d0, e0), (d1, e1) in zip(P, P[1:]):
                            strip(w, [A + inward * d0 + Z * (top + e0), B + inward * d0 + Z * (top + e0)], inward * (d1 - d0) + Z * (e1 - e0), kind[0], kind[1],
                                  inside=(A + B) / 2 + inward * 3 + Z * (top - 3))

            if f.rail and f.walls[0][0]:
                y = z + f.walls[0][0]
                cut_ = shape.intersection(LineString([(a, y), (b, y)]))
                for g in lines(cut_):
                    s0, s1 = sorted((g.coords[0][0], g.coords[-1][0]))
                    s0, s1 = s0 - (.035 if lo_ and s0 < a + .01 else 0), s1 + (.035 if hi_ and s1 > b - .01 else 0)
                    A, B = o0 + ex * s0 + Z * (y - .05), o0 + ex * s1 + Z * (y - .05)
                    for d0, e0, d1, e1 in ((0, 0, .02, .01), (.02, .01, .035, .05), (.035, .05, .035, .075), (.035, .075, 0, .075)):
                        strip(w, [A + inward * d0 + Z * e0, B + inward * d0 + Z * e0], inward * (d1 - d0) + Z * (e1 - e0), f.rail[0], tuple(c * .8 for c in f.rail[1] or (1, 1, 1)),
                              inside=(A + B) / 2 + inward * 3 + Z * (9 if d1 < d0 else 1.2 if e1 > .06 else -.2 if e0 == 0 else 0))

    # ------------------------------------------------------------ solids
    def solids(self, w):
        """Floors as rectangles of whole cells, walls as boxes with room for the openings."""
        z = self.z
        gone = self.nofloor()
        kind = np.full(self.grid.shape, -1)
        for (j, i), letter in np.ndenumerate(self.grid):
            f = self.finish.get(letter)
            if f and f.floored and f.floor and not gone.contains(Point(i + .5, j + .5)):
                kind[j, i] = KIND[f.floor[0]]
        for i, j, a, b, k in rectangles(kind):
            w.floor((a, b), (i + a / 2, j + b / 2), z, thick=self.slab, kind=k)
        for axis, c, a, b in self.runs():
            self.b.block(w, axis, c, a - HALF, b + HALF, z, z + self.clear, -HALF, HALF, self.cut, self.bites)


def rectangles(kind):
    """Covers equal cells with few rectangles: (column, row, width, height, value)."""
    k = kind.copy()
    out = []
    for j in range(k.shape[0]):
        for i in range(k.shape[1]):
            v = k[j, i]
            if v < 0:
                continue
            best = (0, 0, 0)
            wmax = k.shape[1]
            for h in range(1, k.shape[0] - j + 1):
                row = k[j + h - 1, i:wmax] == v
                n = len(row) if row.all() else int(row.argmin())
                if n == 0:
                    break
                wmax = i + n
                if n * h > best[0]:
                    best = (n * h, n, h)
            _, a, b = best
            k[j:j + b, i:i + a] = -1
            out.append((i, j, a, b, int(v)))
    return out


class Building:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.storeys, self.openings, self.bites = [], [], []

    def storey(self, z, clear=3.1, slab=.3):
        self.storeys.append(Storey(self, z, clear, slab))
        return self.storeys[-1]

    def door(self, axis, c, at, z, width=1.2, height=2.25, **k):
        o = Opening(axis, c, at, z, width, height, **k)
        self.openings.append(o)
        return o

    def block(self, w, axis, c, a, b, z0, z1, d0, d1, cut=None, bites=(), kind=STONE):
        """Solid boxes of a wall from a to b on line c, with its openings left free."""
        line = LineString([(c + (d0 + d1) / 2, a), (c + (d0 + d1) / 2, b)] if axis == 'y' else [(a, c + (d0 + d1) / 2), (b, c + (d0 + d1) / 2)])
        if cut is not None:
            line = line.difference(cut)
        for g in lines(line):
            q = [p[1] if axis == 'y' else p[0] for p in g.coords]
            lo, hi = min(q), max(q)
            shape = box(lo, z0, hi, z1)
            marks = {lo, hi}
            for o in self.openings:
                if o.axis == axis and abs(o.c - c) < .02 and not o.blind:
                    top = o.sill + o.height - (o.width * .11 if o.arch else 0)
                    shape = shape.difference(box(o.at - o.width / 2, o.sill, o.at + o.width / 2, top))
                    marks |= {o.at - o.width / 2, o.at + o.width / 2}
            for ax, cc, s in list(bites) + self.bites:
                if ax == axis and abs(cc - c) < .6:
                    x0, y0, x1, y1 = s.bounds
                    # A broken outline as a few steps.
                    n = max(1, round((x1 - x0) / .8))
                    for i in range(n):
                        u0, u1 = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
                        part = s.intersection(box(u0, y0, u1, y1))
                        if part.area > .25 * (u1 - u0) * .4:
                            v0, v1 = part.bounds[1], part.bounds[3]
                            shape = shape.difference(box(u0, v0, u1, v1))
                            marks |= {u0, u1}
            marks = sorted(m for m in marks if lo - 1e-6 <= m <= hi + 1e-6)
            done = []
            for u0, u1 in zip(marks, marks[1:]):
                if u1 - u0 < .02:
                    continue
                col = shape.intersection(LineString([((u0 + u1) / 2, z0 - 1), ((u0 + u1) / 2, z1 + 1)]))
                for s in lines(col):
                    v0, v1 = s.coords[0][1], s.coords[-1][1]
                    if v1 - v0 < .06:
                        continue
                    for d in done:
                        if abs(d[1] - u0) < 1e-4 and abs(d[2] - v0) < .02 and abs(d[3] - v1) < .02:
                            d[1] = u1
                            break
                    else:
                        done.append([u0, u1, v0, v1])
            for u0, u1, v0, v1 in done:
                m = ((u0 + u1) / 2, c + (d0 + d1) / 2)
                loc = (m[0], m[1], (v0 + v1) / 2) if axis == 'x' else (m[1], m[0], (v0 + v1) / 2)
                size = (u1 - u0, d1 - d0, v1 - v0) if axis == 'x' else (d1 - d0, u1 - u0, v1 - v0)
                w.solid(size, loc, 0, kind)


class Dressing:
    """Furniture: every piece is kept once, and a building only lists where copies of it stand."""

    def __init__(self, w):
        self.w, self.rows, self.parts = w, [], []

    def put(self, name, build, x, y, z=0.0, yaw=0.0, tint=None):
        w = self.w
        n = len(w.parts)
        with w.at(x, y, z, yaw):
            p, a = w.space.translation.copy(), w.space.to_euler('XYZ').z
            build(w)
        self.parts += w.parts[n:]
        del w.parts[n:]
        self.rows.append([name, round(p.x, 3), round(p.z, 3), round(-p.y, 3), round(a, 4), w.zone, tint])
