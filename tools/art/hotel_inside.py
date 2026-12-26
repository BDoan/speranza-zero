"""What belongs to the walls of the hotel: stairs, columns, railings, the lift, the roof, balconies, and
the corner that fell down. hotel.py calls everything here inside the hotel's own axes."""
import math
import random

import bmesh
import bpy
from mathutils import Vector
from shapely.geometry import Polygon, box

from build import CREAM, DARK, GREEN, METAL, STONE, WOOD, rgb
from kit import xf
from rooms import Z, flat_uv, quad, sheet, strip, torn

ATLAS = (2048, 1024)
IRON = rgb('#3a3532')
TRIM, ROSY = rgb('#efe6d2'), rgb('#e2a184')
STEP = rgb('#ded5c2')
WOODY = rgb('#c9ab90')
OUT, HALL, SIDE, R1, R2, R3, R4, TORN = range(8)
S = 3.4
TOP = S * 6


def pic(w, name, a, b, c, d, part=(0, 0, 1, 1), mat='decal', tint=None, lit=None):
    """A part of a picture from the sign atlas on four corners: lower left, lower right, upper right,
    upper left. part: u0, v0, u1, v1 from the picture's lower left corner."""
    if w.pictures is not None:
        w.pictures.append((name, *(w.space @ Vector(p) for p in (a, b, c, d)), part, mat, tint, lit))
        return
    x0, y0, pw, ph = w.atlas[name]
    u = [(x0 + pw * t) / ATLAS[0] for t in (part[0], part[2])]
    v = [1 - (y0 + ph * (1 - t)) / ATLAS[1] for t in (part[1], part[3])]
    w.flat([a, b, c, d], [(0, 1, 2, 3)], [(u[0], v[0]), (u[1], v[0]), (u[1], v[1]), (u[0], v[1])], mat, tint, lit)


def railing(w, a, b, h=1.0, solid=True, posts=(1, 1), step=1.0):
    """Iron panels with a wooden rail from a to b, the feet of both ends."""
    a, b = Vector(a), Vector(b)
    n = max(1, round((b - a).length / step))
    old, w.room = w.room, .45
    for i in range(n):
        p, q = a.lerp(b, i / n), a.lerp(b, (i + 1) / n)
        pic(w, 'railing', p + Z * .04, q + Z * .04, q + Z * (h - .02), p + Z * (h - .02), mat='iron')
    w.beam('plain', a + Z * h, b + Z * h, .075, .05, tint=rgb('#5b3d2a'))
    for p, on in ((a, posts[0]), (b, posts[1])):
        if on:
            w.b('plain', (.07, .07, h + .06), (p.x, p.y, p.z + (h + .06) / 2), tint=IRON, bevel=0, solid=False)
            w.b('plain', (.11, .11, .05), (p.x, p.y, p.z + h + .08), tint=IRON, bevel=0, solid=False)
    w.room = old
    if solid:
        d = b - a
        if abs(d.z) < .05:
            w.solid((d.length, .08, h), (a + b) / 2 + Z * h / 2, math.degrees(math.atan2(d.y, d.x)), METAL, 2)


def flight(w, a, b, width, n, tint=STEP, runner=None, thick=.18, sides=(1, 1), closed=None, storey=True):
    """Stairs from a to b, the middles of the lower and the upper edge. sides: which side faces are seen (left,
    right). closed: height down to which the sides go; otherwise there is a sloping underside."""
    a, b = Vector(a), Vector(b)
    d = Vector((b.x - a.x, b.y - a.y, 0))
    run, rise = d.length / n, (b.z - a.z) / n
    d.normalize()
    left = Vector((-d.y, d.x, 0))
    half = left * width / 2
    P = lambda i, k: a + d * run * i + Z * rise * k
    for i in range(n):
        quad(w, P(i, i) + half, P(i, i) - half, P(i, i + 1) - half, P(i, i + 1) + half, 'concrete', tuple(c * .9 for c in tint))
        quad(w, P(i, i + 1) + half, P(i, i + 1) - half, P(i + 1, i + 1) - half, P(i + 1, i + 1) + half, 'concrete', tint)
        if runner:
            h = left * runner[1] / 2
            q = (i % 2) * .5
            e, f = d * -.006, Z * .008
            pic(w, runner[0], P(i, i) + h + e, P(i, i) - h + e, P(i, i + 1) - h + e, P(i, i + 1) + h + e, (0, q, 1, q + .18))
            pic(w, runner[0], P(i, i + 1) + h + f, P(i, i + 1) - h + f, P(i + 1, i + 1) - h + f, P(i + 1, i + 1) + h + f, (0, q + .18, 1, q + .5))
    outline = [(0, 0)]
    for i in range(n):
        outline += [(i * run, (i + 1) * rise), ((i + 1) * run, (i + 1) * rise)]
    L = n * run
    if closed is None:
        outline += [(L, n * rise - thick - rise), (run * .6, -thick * .2), (0, 0)]
        lo, hi = a + d * run * .6 - Z * thick * .2, b - Z * (thick + rise)
        quad(w, lo - half, lo + half, hi + half, hi - half, 'plaster', TRIM)
    else:
        outline += [(L, closed - a.z), (0, closed - a.z)]
    shape = Polygon(outline).buffer(0)
    for s, on in ((1, sides[0]), (-1, sides[1])):
        if on:
            sheet(w, shape, a + half * s, d, Z, left * s, 'plaster', TRIM)
    m = (a + b) / 2
    yaw = math.degrees(math.atan2(d.y, d.x))
    if storey:
        w.floor((L, width), (m.x, m.y), a.z + .05, b.z, yaw, thick=.2, kind=STONE)
    else:
        w.floor((L, width), (m.x, m.y), a.z + .05, b.z, yaw)


def slab(w, x0, y0, x1, y1, z, thick=.18, top=('concrete', STEP), under=('plaster', TRIM), kind=STONE, open_='NESW', solid=True):
    """A flat landing. open_: which edges are seen."""
    r = box(x0, y0, x1, y1)
    sheet(w, r, (0, 0, z), (1, 0, 0), (0, 1, 0), Z, *top)
    sheet(w, r, (0, 0, z - thick), (1, 0, 0), (0, 1, 0), -Z, *under)
    for k, p, q, n in (('S', (x0, y0), (x1, y0), (0, -1)), ('E', (x1, y0), (x1, y1), (1, 0)), ('N', (x1, y1), (x0, y1), (0, 1)), ('W', (x0, y1), (x0, y0), (-1, 0))):
        if k in open_:
            strip(w, [(*p, z - thick), (*q, z - thick)], Z * thick, under[0], under[1], inside=(p[0] + n[0] * 9, p[1] + n[1] * 9, z))
    if solid:
        w.floor((x1 - x0, y1 - y0), ((x0 + x1) / 2, (y0 + y1) / 2), z, thick=thick, kind=kind)


# ------------------------------------------------------------------ the stairwell and the lift
def core(w):
    w.zone = HALL
    for k in range(6):
        z = S * k
        h = S / 3
        red = 'runner' if k % 2 == 0 else 'runner2'
        flight(w, (12, 26.1, z), (12, 28, z + h), 1.9, 6, runner=(red, 1.2), sides=(1, 0))
        slab(w, 11, 28, 12.9, 29.9, z + h, open_='SW')
        flight(w, (11, 28.95, z + h), (9, 28.95, z + 2 * h), 1.9, 6, runner=(red, 1.2), sides=(1, 0))
        slab(w, 7.1, 28, 9, 29.9, z + 2 * h, open_='SE')
        flight(w, (8, 28, z + 2 * h), (8, 26.1, z + S), 1.9, 6, runner=(red, 1.2), sides=(1, 0))
        old, w.room = w.room, .5
        for p, q in (((11.05, 26.2, z), (11.05, 28, z + h)), ((11, 28.05, z + h), (9, 28.05, z + 2 * h)), ((8.95, 28, z + 2 * h), (8.95, 26.2, z + S))):
            w.beam('plain', Vector(p) + Z * .95, Vector(q) + Z * .95, .06, .05, tint=rgb('#5b3d2a'))
        w.room = old
        # The floor goes on under the wall, up to the first and the last step.
        w.floor((5.8, .3), (10, 26.0), z + S, thick=.2, kind=STONE)
    slab(w, 7.0, 26.0, 13.0, 26.1, TOP, thick=.3, top=('marble', None), open_='N', solid=False)
    railing(w, (11.0, 26.06, TOP), (12.88, 26.06, TOP))
    lift(w)


def lift(w):
    """An iron cage through all floors, with a cabin that got stuck."""
    x0, x1, y0, y1 = 9.05, 10.95, 26.05, 27.95
    top = TOP + 3.0
    old, w.room = w.room, .4
    for x in (x0, x1):
        for y in (y0, y1):
            w.b('steel', (.09, .09, top), (x, y, top / 2), bevel=0, solid=False, tint=GREEN)
    for k in range(7):
        for dz in (0, 2.35):
            z = S * k + dz
            if z < top:
                for p, q in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))):
                    w.beam('steel', (*p, z + .05), (*q, z + .05), .07, .09, tint=GREEN)
        rows = [(0, 1.15), (1.15, 2.35), (2.35, 3.4)] if k < 6 else [(0, 1.15), (1.15, 2.35)]
        for a, b in rows:
            for p, q in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))):
                P, Q = Vector((*p, 0)), Vector((*q, 0))
                for i in range(2):
                    c, d = P.lerp(Q, i / 2), P.lerp(Q, (i + 1) / 2)
                    pic(w, 'railing', c + Z * (S * k + a), d + Z * (S * k + a), d + Z * (S * k + b), c + Z * (S * k + b), mat='iron')
    # The cabin hangs askew between floors 2 and 3; its cables go up to the wheel.
    with w.at(10, 27, S * 3 - .7):
        old_ = w.space
        w.space = w.space @ xf((0, 0, 0), (3, 5, 0))
        for size, loc in (((1.6, 1.6, .10), (0, 0, 0)), ((1.6, 1.6, .10), (0, 0, 2.3)), ((.06, 1.6, 2.2), (-.77, 0, 1.15)), ((.06, 1.6, 2.2), (.77, 0, 1.15)), ((1.5, .06, 2.2), (0, .77, 1.15))):
            w.b('panel', size, loc, bevel=0, solid=False, tint=WOODY)
        w.space = old_
    for dx in (-.05, .05):
        w.tube([(10 + dx, 27, S * 3 + 1.6), (10 + dx, 27, top)], .015, 4, mat='steel', cap=False)
    w.tube([(10.4, 27.2, S * 2), (10.38, 27.25, 5.0), (10.2, 26.9, 1.2), (10.3, 27.0, .1)], .015, 4, mat='steel', cap=False)
    w.lathe([(.05, -.05), (.42, -.05), (.46, -.08), (.46, .08), (.42, .05), (.05, .05)], 18, m=xf((10, 27, top - .1)), axis='X', mat='steel', tint=GREEN)
    w.b('steel', (2.1, .16, .16), (10, 27, top - .55), bevel=0, solid=False, tint=GREEN)
    w.room = old
    w.solid((2.0, 2.0, top), (10, 27, top / 2), 0, METAL, 2)
    w.solid((1.7, 1.7, 2.4), (10, 27, S * 3 + .5), 4, WOOD, 1)


# ------------------------------------------------------------------ the lobby
def column(w, x, y, h, r=.34, z=0.0, tint=TRIM):
    with w.at(x, y, z):
        w.b('panel', (r * 2.9, r * 2.9, .34), (0, 0, .17), tint=WOODY, bevel=.02, solid=False)
        w.lathe([(r * 1.32, .34), (r * 1.36, .42), (r * 1.12, .50), (r * 1.14, .56), (r, .64), (r * 1.0, h * .35), (r * .88, h - .62), (r * .98, h - .60), (r * .98, h - .54),
                 (r * .90, h - .50), (r * .92, h - .40), (r * 1.42, h - .16)], 16, mat='plaster', tint=tint)
        w.b('plaster', (r * 3.0, r * 3.0, .16), (0, 0, h - .08), tint=tint, bevel=.015, solid=False)
        w.round(r * .94, h, (0, 0, 0), STONE)


def lobby(w):
    w.zone = HALL
    old, w.room = w.room, .8
    top = S * 2 - .3
    for x, y in ((13, 12), (13, 16), (13, 20), (13, 24), (7, 12), (7, 24)):
        column(w, x, y, top)
    # Beams between them carry the guest floors.
    for y in (12, 24):
        w.b('plaster', (5.4, .5, .36), (10, y, top - .18), tint=TRIM, bevel=.02, solid=False)
    w.b('plaster', (.5, 11.4, .36), (13, 18, top - .18), tint=TRIM, bevel=.02, solid=False)
    # The grand stairs up to the gallery.
    foot = 10.75
    flight(w, (foot, 18, 0), (5, 18, S), 4.0, 18, runner=('runner', 2.4), closed=0, storey=False)
    for s in (-1, 1):
        y = 18 + s * 2.0
        w.room = .6
        # A sloping string under the rail, and posts with lamps at the foot.
        w.beam('plaster', (foot, y, .16), (5, y, S + .16), .26, .22, tint=TRIM)
        railing(w, (foot - .3, y, .36), (5.0, y, S + .20), .82, solid=False, posts=(0, 0))
        # So far out that the great machines fit between the posts, and people between them and the columns.
        q, x = 18 + s * 2.12, foot + .15
        w.b('panel', (.38, .38, 1.35), (x, q, .675), tint=WOODY, bevel=.02)
        w.lathe([(.05, 1.35), (.05, 1.40), (.03, 1.5), (.03, 2.1), (.06, 2.14)], 8, m=xf((x, q, 0)), mat='plain', tint=rgb('#a98a4a'))
        w.lathe([(.02, 2.14), (.13, 2.20), (.17, 2.33), (.13, 2.46), (.02, 2.52)], 10, m=xf((x, q, 0)), mat='lamp', tint=rgb('#ffe2ae'))
    w.room = old
    # Gallery railings: round the hall, with a gap where the stairs arrive.
    z = S
    railing(w, (5, 12, z), (5, 16, z))
    railing(w, (5, 20, z), (5, 22, z))
    railing(w, (5, 22, z), (7, 22, z), posts=(0, 1))
    railing(w, (7, 22, z), (7, 24, z), posts=(0, 0))
    railing(w, (5, 12, z), (7, 12, z), posts=(0, 0))
    railing(w, (7, 12, z), (13, 12, z), posts=(0, 0))
    railing(w, (13, 12, z), (20, 12, z), posts=(0, 0))
    railing(w, (7, 24, z), (13, 24, z), posts=(0, 0))
    railing(w, (13, 24, z), (20, 24, z), posts=(0, 0))


def atrium(w):
    """Railings round the open shaft on the guest floors."""
    w.zone = HALL
    rng = random.Random(3)
    for k in range(2, 6):
        z = S * k
        # Each floor lost a piece of it.
        miss = {2: ('E', 5, 7), 3: ('W', 8, 10), 4: ('S', 2, 4), 5: ('E', 9, 11)}[k]
        for side, a, b in (('W', (7, 12), (7, 24)), ('E', (13, 12), (13, 24)), ('S', (7, 12), (13, 12)), ('N', (7, 24), (13, 24))):
            a, b = Vector((*a, z)), Vector((*b, z))
            L = (b - a).length
            parts = [(0, L)] if side != miss[0] else [(0, miss[1]), (miss[2], L)]
            for p, q in parts:
                railing(w, a.lerp(b, p / L), a.lerp(b, q / L), posts=(side in 'WE' or p > 0, side in 'WE' or q < L))
            if side == miss[0]:
                m, u = a.lerp(b, (miss[1] + .4) / L), a.lerp(b, (miss[1] + 1.4) / L)
                out = Vector((1, 0, 0)) if side == 'E' else Vector((-1, 0, 0)) if side == 'W' else Vector((0, -1, 0))
                pic(w, 'railing', m - out * .1 - Z * .05, u - out * .2 - Z * .25, u - out * .75 + Z * .5, m - out * .8 + Z * .6, mat='iron')


def ballroom(w):
    w.zone = SIDE
    old, w.room = w.room, .8
    # The stage.
    sheet(w, box(0, .6, 3.1, 8.4), (0, 0, .55), (1, 0, 0), (0, 1, 0), Z, 'planks', (.8, .62, .5))
    strip(w, [(3.1, .6, 0), (3.1, 8.4, 0)], Z * .55, 'panel', WOODY, inside=(9, 4, 0))
    strip(w, [(0, .6, 0), (3.1, .6, 0)], Z * .55, 'panel', WOODY, inside=(1, -9, 0))
    strip(w, [(0, 8.4, 0), (3.1, 8.4, 0)], Z * .55, 'panel', WOODY, inside=(1, 19, 0))
    w.floor((3.1, 7.8), (1.55, 4.5), .55, kind=WOOD)
    for y in (3.2, 5.8):
        w.b('planks', (.5, 1.1, .28), (3.35, y, .14), tint=(.8, .62, .5), bevel=.01, solid=False)
        w.floor((.5, 1.1), (3.35, y), .28)
    # A frame of plaster round the stage.
    for y in (.35, 8.65):
        w.b('plaster', (.5, .7, 5.9), (3.0, y, 2.95), tint=TRIM, bevel=.03, solid=False)
    w.b('plaster', (.5, 9, .7), (3.0, 4.5, 6.15), tint=TRIM, bevel=.03, solid=False)
    w.room = old


# ------------------------------------------------------------------ the roof
def roof(w, cut, rng):
    w.zone = OUT
    old, w.room = w.room, .8
    # Coping on the parapet.
    H = 1.05
    for axis, c, s, a, b in (('y', 20, 1, -.5, 36.5), ('y', 0, -1, -.5, 36.5), ('x', 0, -1, -.5, 20.5), ('x', 36, 1, -.5, 20.5)):
        from shapely.geometry import LineString
        from rooms import lines
        mid = c + s * .25
        run = LineString([(a, 0), (b, 0)])
        if axis == 'y' and s > 0:
            run = run.difference(box(-9, -1, 7.55, 1))
        if axis == 'x' and s < 0:
            run = run.difference(box(13.95, -1, 99, 1))
        if axis == 'x' and s > 0:
            run = run.difference(box(13.05, -1, 14.95, 1))      # the way out to the fire stairs
        for g in lines(run):
            q0, q1 = sorted((g.coords[0][0], g.coords[-1][0]))
            size, loc = ((.62, q1 - q0 + .06, .12), (mid, (q0 + q1) / 2, TOP + H + .04)) if axis == 'y' else ((q1 - q0 + .06, .62, .12), ((q0 + q1) / 2, mid, TOP + H + .04))
            w.b('plaster', size, loc, tint=TRIM, bevel=.02, solid=False)
    # The stair head: a flat roof with a rim, vents and the lift's wheel house.
    z = TOP + 3.1
    w.b('plaster', (6.9, 6.9, .28), (10, 27, z + .14), tint=TRIM, bevel=.03)
    w.b('corrugated', (2.5, 2.5, 1.3), (10, 27, z + .9), tint=GREEN, bevel=0)
    for x, y in ((7.9, 28.8), (12.1, 25.2)):
        w.cyl(.16, .8, seg=10, bevel=0, m=xf((x, y, z + .65)), mat='steel')
        w.lathe([(.16, 0), (.30, .03), (.30, .10), (.02, .24)], 10, m=xf((x, y, z + 1.05)), mat='steel')
    # The glass roof over the hall.
    x0, x1, y0, y1 = 7, 13, 12, 24
    for s, a, b in (('W', (x0, y0), (x0, y1)), ('E', (x1, y0), (x1, y1)), ('S', (x0, y0), (x1, y0))):
        a, b = Vector((*a, 0)), Vector((*b, 0))
        d = b - a
        size = (d.length + .24, .24, .62) if s == 'S' else (.24, d.length + .24, .62)
        w.b('plaster', size, (*((a + b) / 2).xy, TOP + .31), tint=TRIM, bevel=.02)
    zc, zr = TOP + .62, TOP + 2.7
    k = dict(tint=GREEN)
    n = 6
    for i in range(n + 1):
        y = y0 + (y1 - y0) * i / n
        if i == 4:
            continue                      # one of them fell into the hall
        for a, b in (((x0, y, zc), (10, y, zr)), ((x1, y, zc), (10, y, zr))):
            w.beam('steel', a, b, .08, .12, **k)
    for x, z in ((x0, zc), (10, zr), (x1, zc)):
        w.beam('steel', (x, y0, z), (x, y1, z), .10, .10, **k)
    for t in (.36, .70):
        for s in (-1, 1):
            w.beam('steel', (10 + s * 3 * (1 - t), y0, zc + (zr - zc) * t), (10 + s * 3 * (1 - t), y1 if s > 0 else 17.8, zc + (zr - zc) * t), .05, .06, **k)
    for i in range(n * 2):
        for j in range(3):
            for s in (-1, 1):
                if rng.random() < .30:
                    t0, t1 = (0, .36, .70)[j], (.36, .70, 1)[j]
                    ya, yb = y0 + (y1 - y0) * i / (2 * n) + .05, y0 + (y1 - y0) * (i + 1) / (2 * n) - .05
                    p = [(10 + s * 3 * (1 - t), y, zc + (zr - zc) * t + .05) for t, y in ((t0, ya), (t0, yb), (t1, yb), (t1, ya))]
                    quad(w, *(p if s > 0 else p[::-1]), 'glass')
                    quad(w, *(p[::-1] if s > 0 else p), 'glass')
    w.solid((6.2, 12.1, 2.7), (10, 17.95, TOP + 1.35), 0, METAL, 2)
    letters(w)
    # A water tank on legs, chimneys, aerials.
    with w.at(3.2, 31.8, TOP):
        for sx in (-1, 1):
            for sy in (-1, 1):
                w.b('steel', (.12, .12, 1.7), (sx * 1.0, sy * 1.0, .85), bevel=0, solid=False)
        w.beam('steel', (-1, -1, .2), (1, -1, 1.5), .05)
        w.beam('steel', (-1, 1, 1.5), (1, 1, .2), .05)
        w.lathe([(1.42, 1.7), (1.42, 3.9), (.2, 4.5), (0, 4.5)], 20, mat='planks', tint=(.85, .72, .6), turn=True)
        for z_ in (1.95, 2.7, 3.45):
            w.torus(1.43, .025, 24, 4, m=xf((0, 0, z_)), mat='steel')
        w.round(1.45, 2.4, (0, 0, 1.7), WOOD)
        w.solid((2.2, 2.2, 1.7), (0, 0, .85), 0, METAL, 2)
    for x, y in ((1.2, 14.5), (1.2, 21.0), (18.4, 33.4)):
        w.b('plaster', (1.0, 1.5, 2.3), (x, y, TOP + 1.15), tint=ROSY, bevel=.03)
        w.b('plaster', (1.2, 1.7, .16), (x, y, TOP + 2.36), tint=TRIM, bevel=.03, solid=False)
        for s in (-1, 1):
            w.lathe([(.15, 0), (.13, .5), (.17, .5), (.17, .56)], 9, m=xf((x, y + s * .38, TOP + 2.44)), mat='tiles', tint=rgb('#c98a66'))
    w.room = old


def pool(w):
    """The dry pool on the roof: a raised basin you can hide in."""
    w.zone = OUT
    old, w.room = w.room, .8
    x0, y0, x1, y1, z, h = 2.0, 2.0, 11.5, 7.2, TOP, .85
    blue, rim = rgb('#4f9fa8'), rgb('#e9dfc9')
    outer, inner = box(x0, y0, x1, y1), box(x0 + .45, y0 + .45, x1 - .45, y1 - .45)
    sheet(w, outer.difference(inner), (0, 0, z + h), (1, 0, 0), (0, 1, 0), Z, 'concrete', rim)
    sheet(w, inner, (0, 0, z + .06), (1, 0, 0), (0, 1, 0), Z, 'glaze', blue)
    for g, up, mat, tint, side in ((outer, h, 'glaze', rgb('#cfe0da'), 1), (inner, h, 'glaze', blue, -1)):
        c = list(g.exterior.coords)
        for a, b in zip(c, c[1:]):
            m = Vector(((a[0] + b[0]) / 2 - (x0 + x1) / 2, (a[1] + b[1]) / 2 - (y0 + y1) / 2, 0)) * side
            strip(w, [(*a, z), (*b, z)], Z * up, mat, tint, inside=Vector((*a, z)) + m)
    # What the rain left at the deep end.
    sheet(w, box(x0 + .45, y0 + .45, x0 + 4.2, y1 - .45), (0, 0, z + .13), (1, 0, 0), (0, 1, 0), Z, 'glass')
    for (cx, cy, sx, sy) in ((x0 + .22, (y0 + y1) / 2, .45, y1 - y0), (x1 - .22, (y0 + y1) / 2, .45, y1 - y0), ((x0 + x1) / 2, y0 + .22, x1 - x0, .45), ((x0 + x1) / 2, y1 - .22, x1 - x0, .45)):
        w.solid((sx, sy, h), (cx, cy, z + h / 2), 0, STONE)
    # Steps in from the terrace, ladders, a springboard.
    for i in range(2):
        up = .28 * (2 - i)
        for y in (y1 + .3 + .6 * i, y1 - .45 - .3 - .6 * i):
            w.b('concrete', (1.8, .6, up), (9.5, y, z + up / 2), tint=rim, bevel=.015, solid=False)
            w.floor((1.8, .6), (9.5, y), z + up, thick=.2, kind=STONE)
    w.floor((1.8, .53), (9.5, y1 - .225), z + h, thick=.2, kind=STONE)
    for s in (-1, 1):
        w.tube([(6.4 + s * .28, y0 + .1, z + h), (6.4 + s * .28, y0 + .1, z + h + .55), (6.4 + s * .28, y0 + .34, z + h + .72), (6.4 + s * .28, y0 + .60, z + h + .55), (6.4 + s * .28, y0 + .60, z + .1)], .024, 7, mat='steel')
    for k in range(3):
        w.beam('steel', (6.12, y0 + .60, z + .3 + k * .28), (6.68, y0 + .60, z + .3 + k * .28), .05, .03)
    w.b('planks', (2.6, .5, .06), (x0 + 1.0, 4.6, z + h + .42), tint=(.75, .85, .9), bevel=0, solid=False)
    w.b('concrete', (.5, .6, .4), (x0 + .22, 4.6, z + h + .2), tint=rim, bevel=.02, solid=False)
    w.solid((.6, .6, .46), (x0 + .22, 4.6, z + h + .23), 0, STONE)
    w.room = old


def text(w, string, size, depth, mat, tint, m, font):
    """Solid letters: upright, facing -y of `m`, standing on z = 0 with their middle at x = 0."""
    f = bpy.data.fonts.load(font, check_existing=True)
    c = bpy.data.curves.new('text', 'FONT')
    c.body, c.font, c.size, c.extrude, c.resolution_u, c.align_x = string, f, size, depth / 2, 2, 'CENTER'
    o = bpy.data.objects.new('text', c)
    bpy.context.scene.collection.objects.link(o)
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    bm = bmesh.new()
    bm.from_mesh(me)
    bpy.data.objects.remove(o)
    bmesh.ops.dissolve_limit(bm, angle_limit=.03, verts=bm.verts, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    n = len(bm.faces)
    w.add(bm, mat, m=m @ xf((0, 0, 0), (90, 0, 0)), tint=tint, smooth=False)
    return n


def letters(w):
    """The hotel's name along the front edge of the roof."""
    name = 'ACQUAFERMA'
    y0, y1, x = 10.8, 34.6, 19.0
    step = (y1 - y0) / len(name)
    red = rgb('#c4453a')
    for i, ch in enumerate(name):
        y = y0 + step * (i + .5)
        tilt = (0, 0, 0)
        z = TOP + 2.25
        if i == 0:
            tilt, z = (9, 24, 0), TOP + 1.5
        if i == 6:
            tilt = (0, -7, 0)
        text(w, ch, 3.1, .22, 'plate', red, xf((x + .25, y, z), (0, 0, 90)) @ xf((0, 0, 0), tilt), w.fonts + '/cinzel800.ttf')
    old, w.room = w.room, .4
    for y in [y0 + (y1 - y0) * i / 7 for i in range(8)]:
        w.b('steel', (.09, .09, 4.3), (x, y, TOP + 2.15), bevel=0, solid=False)
        w.beam('steel', (x, y, TOP + 3.4), (x - 1.8, y, TOP + .05), .07)
    for z in (TOP + 2.15, TOP + 3.6):
        w.beam('steel', (x, y0, z), (x, y1, z), .08)
    w.room = old


# ------------------------------------------------------------------ outside
def balcony(w, side, s, z, width, deep, solid=True, small=True):
    """A stone slab on two brackets with an iron rail; the wall's outer face is at d = .5."""
    old, w.room = w.room, .6
    w.zone = OUT
    P = lambda t, d: side.p(t, 0, d)
    c = P(s, .5 + deep / 2)
    size = (deep, width) if side.axis == 'y' else (width, deep)
    w.b('plaster', (*size, .16), (c.x, c.y, z - .10), tint=TRIM, bevel=.02, solid=False)
    for t in ((s - width * .34, s + width * .34) if small else [s - width / 2 + .4 + i * (width - .8) / 6 for i in range(7)]):
        q = side.p(t, z - .18, .5)
        with w.at(q.x, q.y, q.z, side.yaw):
            w.prism([(0, 0), (-deep * .78, 0), (-deep * .74, -.10), (-deep * .34, -.22), (-.10, -.55), (0, -.62)], .20, bevel=0, axis='X', mat='plaster', tint=TRIM)
    a, b = s - width / 2 + .06, s + width / 2 - .06
    d1 = .5 + deep - .07
    pts = [side.p(a, z - .02, .52), side.p(a, z - .02, d1), side.p(b, z - .02, d1), side.p(b, z - .02, .52)]
    railing(w, pts[0], pts[1], posts=(0, 1), step=.95)
    railing(w, pts[1], pts[2], posts=(0, 1), step=1.0)
    railing(w, pts[2], pts[3], posts=(0, 0), step=.95)
    if solid:
        w.floor((*size,), (c.x, c.y), z - .02, thick=.16, kind=STONE)
    w.room = old


def entrance(w):
    """Steps, a glass canopy that lost its glass, and the sign."""
    w.zone = OUT
    old, w.room = w.room, .8
    for i, (d, h) in enumerate(((1.6, -.13), (1.1, .0))):
        w.b('concrete', (d + .5, 12.6 - i * .8, .13), (20 + (d + .5) / 2, 18, h - .065), tint=STEP, bevel=.015, solid=False)
        w.floor((d + .5, 12.6 - i * .8), (20 + (d + .5) / 2, 18), h)
    # The name hangs from the great balcony; one of its rods gave way.
    m = xf((21.86, 18, 6.13), (2.4, 0, 0))
    w.box((.07, 5.3, .66), .012, 1, m=m, mat='plain', tint=TRIM)
    w.box((.09, 5.42, .06), 0, 1, m=m @ xf((0, 0, .35)), mat='plain', tint=IRON)
    w.box((.09, 5.42, .06), 0, 1, m=m @ xf((0, 0, -.35)), mat='plain', tint=IRON)
    for s in (-1, 1):
        a, b, c, e = (m @ Vector((s * .038, y, z)) for y, z in ((-2.4 * s, -.215), (2.4 * s, -.215), (2.4 * s, .215), (-2.4 * s, .215)))
        pic(w, 'grand', a, b, c, e)
    for y, z in ((-2.2, 6.38), (2.2, 6.57)):
        w.beam('steel', (21.86, 18 + y, z), (21.86, 18 + y, 6.72), .03, tint=IRON)
    w.room = old


def fire_stairs(w):
    """Steel stairs up the north wall, from the ground to the roof."""
    w.zone = OUT
    old, w.room = w.room, .35
    tint = rgb('#7f8a80')
    y0, y1, y2 = 36.56, 37.76, 39.0
    w.floor((1.8, .6), (14.0, 36.28), TOP, thick=.3, kind=STONE)      # through the parapet
    for k in range(0, 7):
        z = S * k
        x0 = 12.4
        grate(w, x0, y0, 15.4, y2, z, tint) if k else None
        if k:
            railing_steel(w, [(15.36, y0, z), (15.36, y2 - .04, z), (x0, y2 - .04, z)] if k < 6 else [(15.36, y0, z), (15.36, y2 - .04, z), (x0, y2 - .04, z), (x0, y1, z)], tint)
        if k == 6:
            break
        m = z + S / 2
        grate(w, 7.8, y0, 9.4, y2, m, tint)
        railing_steel(w, [(9.4, y2 - .04, m), (7.84, y2 - .04, m), (7.84, y0, m)], tint)
        treads(w, (12.4, (y1 + y2) / 2, z), (9.4, (y1 + y2) / 2, m), 1.1, 9, tint)
        treads(w, (9.4, (y0 + y1) / 2, m), (12.4, (y0 + y1) / 2, z + S), 1.1, 9, tint)
    for x in (7.84, 12.4, 15.36):
        w.b('steel', (.13, .13, TOP + 1.3), (x, y2 + .05, (TOP + .8) / 2), tint=tint, bevel=0, solid=False)
        w.round(.07, TOP, (x, y2 + .09, -.3), METAL)
    w.room = old


def grate(w, x0, y0, x1, y1, z, tint):
    w.b('plate', (x1 - x0, y1 - y0, .05), ((x0 + x1) / 2, (y0 + y1) / 2, z - .025), tint=tint, bevel=0, solid=False)
    for y in (y0 + .04, y1 - .04):
        w.b('steel', (x1 - x0, .06, .16), ((x0 + x1) / 2, y, z - .12), tint=tint, bevel=0, solid=False)
    w.floor((x1 - x0, y1 - y0), ((x0 + x1) / 2, (y0 + y1) / 2), z, thick=.1, kind=METAL)


def treads(w, a, b, width, n, tint):
    a, b = Vector(a), Vector(b)
    d = b - a
    s = 1 if d.x > 0 else -1
    for i in range(n):
        p = a.lerp(b, (i + .5) / n)
        w.b('plate', (abs(d.x) / n + .03, width, .03), (p.x, p.y, p.z + d.z / n * .4), tint=tint, bevel=0, solid=False)
    for t in (-1, 1):
        o = Vector((0, t * width / 2, -.02))
        w.beam('steel', a + o, b + o, .04, .22, tint=tint)
    railing_steel(w, [a + Vector((0, width / 2, 0)), b + Vector((0, width / 2, 0))], tint, solid=False)
    w.floor((abs(d.x), width), ((a.x + b.x) / 2, a.y), a.z + .04, b.z, 0 if s > 0 else 180, thick=.1, kind=METAL)
    m = (a + b) / 2


def railing_steel(w, pts, tint, solid=True):
    w.rail(pts, 1.02, 1.6, tint=tint, solid=solid, r=.022)


def ruin(w, rng):
    """The corner that came down: a slope of masonry you can climb to the gallery, slabs, beams and pipes."""
    w.zone = OUT
    old, w.room = w.room, .8
    heap(w, rng)
    w.floor((7.4, 4.4), (23.3, 3.25), -.25, 3.4, 180)
    for a, b, s in (((26.2, 6.9, .1), (20.6, 5.9, 4.3), .16), ((25.0, -1.4, .3), (19.2, .3, 3.9), .14), ((19.6, -3.4, .1), (17.4, .4, 4.4), .15)):
        w.beam('planks', a, b, s, s * 1.3, tint=(.62, .5, .42))
    # The floor of the first storey hangs down into the smoking room: another way up.
    a, b = Vector((16.0, .4, 3.46)), Vector((16.0, 6.4, 6.76))
    d = (b - a).normalized()
    n = Vector((1, 0, 0)).cross(d)
    r = random.Random(6)
    shape = Polygon(torn([(-1.4, 0), (1.35, .1), (1.3, 6.85), (-1.35, 6.85)], r, .13, .5)).buffer(0)
    L = (b - a).length
    sheet(w, shape, a, (1, 0, 0), d, n, 'carpet', rgb('#a8332e'))
    sheet(w, shape, a - n * .26, (1, 0, 0), d, -n, 'plaster', TRIM)
    from shapely.geometry.polygon import orient
    c = list(orient(shape).exterior.coords)
    for p, q in zip(c, c[1:]):
        P, Q = a + Vector((p[0], 0, 0)) + d * p[1], a + Vector((q[0], 0, 0)) + d * q[1]
        o = Vector((q[1] - p[1], 0, 0)) + d * (p[0] - q[0])
        strip(w, [P - n * .26, Q - n * .26], n * .26, 'concrete', (.8, .76, .7), inside=P + o)
    w.rods(a - n * .13, (0, -1, -.2), 9, (1.2, .05, .05), .8)
    w.floor((6.3, 2.5), (16.0, 3.35), 3.42, 6.8, 90, thick=.3, kind=WOOD)
    # Bars and pipes out of the broken floors.
    for k, (x, y) in {2: (14.6, 5.4), 3: (16.2, 4.6), 4: (17.0, 3.6), 5: (16.4, 4.8), 6: (15.8, 5.9)}.items():
        w.rods((x, y, S * k - .15), (.7, -.7, 0), 7, (.7, .7, .06), .9)
        w.rods((18.8, y + .7, S * k - .15), (.2, -1, 0), 6, (.9, .15, .06), .8)
    w.tube([(13.6, .25, 13.4), (13.6, .25, 9.2), (13.9, .1, 8.6), (14.8, -.3, 7.4)], .05, 7, mat='steel', cap=False)
    w.tube([(19.7, 6.3, 20.0), (19.7, 6.3, 16.0), (19.9, 6.0, 15.2), (20.3, 5.0, 14.6)], .05, 7, mat='steel', cap=False)
    w.room = old


def slope(x, y):
    """Height of the heap of masonry: a way up in the middle, steep on both sides."""
    t = min(1, max(0, (27.0 - x) / 7.0))
    side = max(0, 1.1 - y, y - 5.4)
    front = max(0, x - 27.0)
    return max(-.8, -.25 + 3.62 * t - side * .78 - front * .1)


def chunk(w, r, p, size, mat, tint, flat=.55, yaw=None, tilt=26):
    """A piece of broken masonry."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        v.co += Vector((r.uniform(-1, 1) * size[0], r.uniform(-1, 1) * size[1], r.uniform(-.7, .7) * size[2])) * .13
    m = xf(p, (r.uniform(-tilt, tilt), r.uniform(-tilt, tilt), r.uniform(0, 360) if yaw is None else yaw))
    w.add(bm, mat, m=m, tint=tint, smooth=False)


def heap(w, rng):
    r = random.Random(11)
    # Dust and small stuff underneath.
    nx, ny = 17, 17
    bm = bmesh.new()
    v = {}
    for j in range(ny):
        for i in range(nx):
            x, y = 29.4 - 11.0 * i / (nx - 1), -4.6 + 14.2 * j / (ny - 1)
            on = 1.1 < y < 5.4 and x > 19.9
            h = slope(x, y) + (r.uniform(-.13, .0) if on else r.uniform(-.30, .16)) - .04
            if x < 20:
                h = min(h, 3.30)
            v[i, j] = bm.verts.new((x + r.uniform(-.2, .2), y + r.uniform(-.25, .25), h))
    for j in range(ny - 1):
        for i in range(nx - 1):
            q = [v[i, j], v[i, j + 1], v[i + 1, j + 1], v[i + 1, j]]
            if max(p.co.z for p in q) > -.5:
                bm.faces.new(q)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if sum(f.normal.z for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    w.add(bm, 'concrete', tint=rgb('#d8bfa2'), smooth=False)
    # Pieces of the wall and of the floors, big ones at the foot and beside the way up.
    looks = [('plaster', ROSY)] * 4 + [('plaster', TRIM)] * 3 + [('stone', rgb('#e6cdb4'))] * 5 + [('concrete', STEP)] * 3
    n = 0
    while n < 150:
        x, y = r.uniform(18.6, 29.6), r.uniform(-4.4, 9.6)
        h = slope(x, y)
        on = 1.1 < y < 5.4 and x > 19.4
        if h < -.62 or (x < 20.4 and h > 2.8):
            continue
        n += 1
        k = r.random() ** 1.7
        s = (.18 + .22 * k) if on else (.28 + 1.05 * k)
        mat, tint = r.choice(looks)
        t = .5 if mat == 'plaster' else .3 if mat == 'concrete' else .6
        size = (s * r.uniform(1.0, 1.7), s * r.uniform(.8, 1.2), max(.10, s * t) if not on else .11)
        chunk(w, r, (x, y, h + (size[2] * .12 if not on else -.02)), size, mat, tint, tilt=9 if on else 30)
        if not on and s > .8:
            w.solid((size[0] * .8, size[1] * .8, size[2] + .7), (x, y, h), 0, STONE)
    # Three slabs that came down whole.
    for p, size, rot, mat, tint in (((25.6, -1.3, .75), (2.6, 1.9, .5), (24, -12, 28), 'plaster', ROSY), ((22.6, 7.0, 1.35), (2.7, 1.7, .5), (-28, 14, -20), 'plaster', ROSY),
                                    ((21.4, -1.2, 1.7), (2.9, 1.9, .28), (20, 28, 74), 'concrete', STEP)):
        w.b(mat, size, p, rot=rot, tint=tint, bevel=.04, solid=False)
        w.solid((size[0] * .85, size[1] * .85, 1.2), p, rot[2], STONE)
        w.rods(p, (r.uniform(-1, 1), r.uniform(-1, 1), .4), 5, (size[0] * .4, size[1] * .4, .1), .7)


def fountain(w, G):
    """The dry fountain on the square before the entrance."""
    w.zone = OUT
    with w.at(27.6, 18.0, -.25):
        w.lathe([(2.7, -.3), (2.7, .42), (2.85, .46), (2.85, .58), (2.35, .58), (2.35, .16), (0, .14)], 28, mat='concrete', tint=STEP)
        w.lathe([(.55, .14), (.55, .5), (.34, .62), (.26, 1.3), (.34, 1.5), (1.15, 1.72), (1.2, 1.82), (.3, 1.74), (.2, 1.8), (.16, 2.5), (.3, 2.62), (.55, 2.7), (.5, 2.76), (0, 2.72)], 18,
                mat='concrete', tint=STEP)
        for i in range(12):
            a = math.tau * (i + .5) / 12
            w.solid((1.42, .5, .9), (2.6 * math.cos(a), 2.6 * math.sin(a), .13), math.degrees(a) + 90, STONE)
        w.round(.5, 2.7, (0, 0, 0), STONE)
        w.rubble(.4, -1.2, 1.0, 7, 'stone', TRIM, .3, rebar=False, z=.16)
