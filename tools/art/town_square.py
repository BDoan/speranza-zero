"""The festival that was never cleared away: the largest fondue in the world, its market and stage, garlands over the streets,
and what else stands about in the town: lamps, tubs, cows and cars. Heights count from the street.
"""
import math

import bpy  # Comes first: it brings mathutils.
from mathutils import Vector
from shapely.geometry import Polygon, box

import town_plan as plan
from build import CREAM, DARK, GREEN, METAL, OCHRE, STONE, TEAL, WOOD, YELLOW, rgb
from kit import xf
from rooms import Z, quad, sheet, strip
from town_houses import CURB, IRON, Face, curbs, floors
from town_things import MAIN
from town_works import BED, COPING, RUST, WALLSTONE, steps

RED, MILK, CHEESE, CRUST = map(rgb, ('#b8352b', '#ece3cd', '#e3a92f', '#b9783a'))
FLAGS = [rgb(c) for c in ('#b8352b', '#ece3cd', '#d9a13a', '#3f7274', '#c9713a')]
PINE, OAKEN = (.88, .78, .64), (.62, .52, .43)
POT = (0, -142)


def treads(w, a, b, width, n, rails=(1, 1), tint=PINE, thick=.07, kind=WOOD, mat='planks', iron=IRON):
    """Open stairs of boards between two beams, from the middle of the lower edge to that of the upper one."""
    a, b = Vector(a), Vector(b)
    d = Vector((b.x - a.x, b.y - a.y, 0))
    L = d.length
    d.normalize()
    left = Vector((-d.y, d.x, 0))
    yaw = math.degrees(math.atan2(d.y, d.x))
    rise = (b.z - a.z) / n
    old, w.room = w.room, .5
    for i in range(n):
        p = a.lerp(b, (i + .5) / n)
        w.b(mat, (L / n + .05, width - .06, thick), (p.x, p.y, a.z + rise * (i + 1) - thick / 2), yaw, tint=tint, bevel=0, solid=False)
    for s in (-1, 1):
        o = left * s * (width / 2)
        w.beam(mat, a + o - Z * .12, b + o - Z * .12, .07, .28, tint=tuple(c * .8 for c in tint))
    w.room = old
    m = (a + b) / 2
    w.floor((L, width), (m.x, m.y), a.z + .06, b.z, yaw, thick=.25, kind=kind)
    w.crawl(a, b, width, kind)
    for s, on in ((1, rails[0]), (-1, rails[1])):
        if on:
            o = left * s * (width / 2 - .03)
            w.rail([a + o, b + o], .98, 1.5, iron)


# ------------------------------------------------------------------ the pot
def pot(w, d):
    """Three metres of enamel full of cheese. A gangway runs round one side of it, and one can step over the rim."""
    deck, rim, r, out = 3.62, 4.0, 3.2, 4.9
    with w.at(*POT, 0):
        old = w.room
        w.room = .8
        for q, h in ((5.3, .16), (4.7, .32)):
            w.lathe([(q, 0), (q, h), (0, h)], 16, mat='concrete', tint=COPING, cap=False, sharp=20)
            for k in range(4):
                w.floor((2 * q * .98, 2 * q * .40), (0, 0), h, yaw=45 * k)
        # A spirit burner as large as a car. It still burns, and nobody knows on what.
        w.lathe([(1.15, .32), (1.25, .40), (1.25, .95), (1.1, 1.08), (.55, 1.14), (.55, 1.30), (.75, 1.34), (.75, 1.42), (0, 1.42)], 20, mat='plate', tint=rgb('#b08a4a'), cap=False)
        w.round(1.25, 1.4, (0, 0, .3), METAL)
        d.fire(0, 0, 1.44, 1.5)
        for k in range(4):
            a = math.radians(45 + 90 * k)
            c, s = math.cos(a), math.sin(a)
            w.tube([(2.5 * c, 2.5 * s, 2.35), (3.0 * c, 3.0 * s, 1.9), (2.9 * c, 2.9 * s, 1.1), (3.35 * c, 3.35 * s, .40), (3.75 * c, 3.75 * s, .36)], [.13, .13, .12, .12, .10], 7, mat='steel', tint=rgb('#3a3d3f'))
            w.solid((.4, .4, 2.0), (3.05 * c, 3.05 * s, 1.3), 45, METAL)
        w.room = 1.0
        w.lathe([(0, 1.98), (1.9, 2.02), (2.75, 2.30), (3.16, 2.85), (3.24, 3.40), (3.12, 3.80), (3.16, 3.90), (3.27, 3.95), (3.24, 4.02), (3.08, 4.0), (3.02, 3.85), (3.0, 3.5)], 32, mat='plate', tint=RED, cap=False, sharp=50)
        w.round(3.15, 1.5, (0, 0, 2.05), METAL)
        # The cheese: skin with bubbles, and what ran over the rim.
        w.lathe([(3.04, 3.72), (2.9, 3.66), (2.3, 3.62), (1.2, 3.65), (0, 3.63)], 32, mat='plain', tint=CHEESE, cap=False, sharp=0)
        g = w.rng
        for i in range(13):
            a, q = g.uniform(0, math.tau), g.uniform(.5, 2.7)
            w.ball(g.uniform(.10, .30), 10, 5, m=xf((q * math.cos(a), q * math.sin(a), 3.62), (0, 0, 0), (1, 1, .45)), mat='plain', tint=tuple(c * g.uniform(.95, 1.1) for c in CHEESE))
        for i in range(15):
            a = math.tau * (i + g.uniform(-.3, .3)) / 15
            c, s = math.cos(a), math.sin(a)
            low, k = g.uniform(2.5, 3.6), g.uniform(.10, .22)
            path = [(2.95, 3.70), (3.10, 4.02), (3.26, 4.02), (3.28, 3.86), (3.20, 3.72), (3.28, 3.40)] + ([(3.20, 2.95)] if low < 3.0 else [])
            pts = [(q * c, q * s, z) for q, z in path] + [((3.19 if low < 3 else 3.27) * c, (3.19 if low < 3 else 3.27) * s, low)]
            w.tube(pts, [k * .9, k * .8, k * .7, k * .7, k * .65, k * .6] + ([k * .55] if low < 3.0 else []) + [k * .85], 6, mat='plain', tint=CHEESE)
        for k in range(4):
            w.floor((2 * 2.98, 2 * 2.98 * .415), (0, 0), deck, yaw=45 * k, thick=.6, kind=STONE)      # reaches under the rim: no slit to fall through
        for k in range(8):
            a = math.radians(45 * k)
            w.floor((.34, 2.75), (3.12 * math.cos(a), 3.12 * math.sin(a)), rim, yaw=45 * k, thick=.5, kind=METAL)
        # Its handle sticks out over the square.
        w.tube([(3.15, 0, 3.55), (3.9, 0, 3.72), (5.0, 0, 3.78)], [.26, .18, .17], 10, mat='plate', tint=RED)
        w.tube([(5.0, 0, 3.78), (5.2, 0, 3.78), (8.0, 0, 3.72), (8.5, 0, 3.62), (8.7, 0, 3.60)], [.17, .28, .33, .28, .16], 10, mat='planks', tint=(.42, .33, .27))
        for s in (-1, 1):
            w.beam('planks', (7.4, s * 1.1, 0), (7.4, -s * .22, 3.95), .18, tint=OAKEN)
            w.solid((.3, .3, 2.4), (7.4, s * .75, 1.2), 0, WOOD)
        # The gangway: five of eight sides, from the southern stairs round the west to the northern ones.
        half = math.tan(math.radians(22.5))
        for k in (2, 3, 4, 5, 6):
            a = math.radians(45 * k)
            n, t = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
            p = [n * 3.32 - t * 3.32 * half, n * out - t * out * half, n * out + t * out * half, n * 3.32 + t * 3.32 * half]
            quad(w, *[q + Z * deck for q in p], 'planks', PINE, turn=k % 2 == 0)
            quad(w, *[q + Z * (deck - .16) for q in p[::-1]], 'planks', OAKEN)
            quad(w, p[1] + Z * (deck - .22), p[2] + Z * (deck - .22), p[2] + Z * deck, p[1] + Z * deck, 'planks', OAKEN)
            c = n * (3.32 + out) / 2
            w.floor((out - 3.32, 2 * out * half), (c.x, c.y), deck, yaw=45 * k, thick=.2, kind=WOOD)
            for s in (-1, 1):
                q = n * (out - .16) + t * s * (out - .16) * half
                if s < 0 or k == 6:
                    w.b('planks', (.17, .17, deck + 1.0), (q.x, q.y, (deck + 1.0) / 2), 45 * k, tint=OAKEN, bevel=0, solid=False)
                    w.solid((.2, .2, deck), (q.x, q.y, deck / 2), 0, WOOD)
            a_, b_ = n * (out - .10) - t * (out - .10) * half, n * (out - .10) + t * (out - .10) * half
            if k in (2, 6):
                # Beside the head of the stairs.
                c, e = n * (out - .10) + Vector((.5, 0, 0)), t * .95
                for u, v in ((a_, c - e), (c + e, b_)):
                    w.rail([u + Z * deck, v + Z * deck], 1.0, 2.0, IRON)
            else:
                # Boards to hide behind, with gaps to shoot through.
                L = (b_ - a_).length
                yaw = 45 * k + 90
                for i in range(5):
                    if (i + k) % 5 != 2:
                        q = a_.lerp(b_, (i + .5) / 5)
                        w.b('planks', (L / 5 - .03, .05, .92), (q.x, q.y, deck + .52), yaw, tint=FLAGS[(i + k) % 2], bevel=0, solid=False, turn=True)
                        w.solid((L / 5, .08, 1.0), (q.x, q.y, deck + .5), yaw, WOOD)
                w.beam('planks', a_ + Z * (deck + 1.02), b_ + Z * (deck + 1.02), .10, .07, tint=OAKEN)
        # Eastern ends of the gangway.
        for k, s in ((2, -1), (6, 1)):
            a = math.radians(45 * k)
            n, t = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
            u, v = n * 3.5 + t * s * 3.5 * half, n * (out - .1) + t * s * (out - .1) * half
            w.rail([u + Z * deck, v + Z * deck], 1.0, 2.0, IRON)
            q = n * (out - .16) + t * s * (out - .16) * half
            if s < 0:
                w.b('planks', (.17, .17, deck + 1.0), (q.x, q.y, (deck + 1.0) / 2), 45 * k, tint=OAKEN, bevel=0, solid=False)
        for s in (-1, 1):
            treads(w, (.5, s * (out + 5.6), 0), (.5, s * out, deck), 1.8, 18)      # over the middle of a square, so that machines find it
        # On the menu.
        for x, y, z, yaw, k, tilt in ((-1.5, .9, 3.25, 24, 'a', None), (.9, -1.4, 3.30, -38, 'b', (6, -9)), (1.35, 1.35, 3.05, 61, 'c', None)):
            d.put(f'bread_{k}', x, y, z, yaw, tilt=tilt, solid=((1.1, 1.1, 1.1), (0, 0, .55)) if tilt else None)
        d.case(.2, .4, deck + .02, 30, name='SECRET RECIPE')
        # Forks for giants: one stands upright, and all the garlands hang from it.
        d.put('fork', 1.62, 1.55, 9.75, 215, '#5f4632', tilt=(0, 86), solid=False)
        d.put('fork', -5.6, -2.6, 5.05, 14, '#9c3f33', tilt=(0, 14), solid=False)
        d.put('fork', 8.2, 6.4, .12, 196, '#3f5f4a', solid=False)
        for y, s in ((out + .02, 1), (-out - .02, -1)):
            x = s * 2.35 + .45
            w.b('planks', (2.5, .05, .72), (x, y, deck - .48), tint=OAKEN, bevel=0, solid=False)
            w.decal('fondue', 2.4, (x, y + s * .03, deck - .48), (0, s, 0))
        w.room = old


# ------------------------------------------------------------------ market and stage
STALLS = (
    ('cheese', -11.6, -130.9, 0, '#c8443c'), ('bread', -15.7, -131.4, 9, '#3f7274'), ('fruit_torn', -20.0, -133.8, 42, '#c9713a'),
    ('junk', -20.6, -150.4, 131, '#4a6c86'), ('cheese_torn', -15.8, -153.4, 175, '#4f6f56'), ('empty', -11.3, -153.9, 184, '#c8443c'),
    ('fruit', 11.6, -153.9, 178, '#4f6f56'), ('bread_torn', 15.9, -153.3, 187, '#c9713a'), ('cheese', 20.2, -150.2, 226, '#c8443c'),
)


def market(w, d):
    for goods, x, y, yaw, tint in STALLS:
        d.put(f'stall_{goods}', x, y, 0, yaw, tint)
    # Long tables, half of them still laid.
    r = w.rng
    for x, ys in ((-10.4, (-137.0, -139.3, -144.8, -147.1)), (-14.4, (-138.2, -140.5, -145.4)), (10.6, (-145.6, -147.9)), (14.4, (-140.6, -142.9, -147.0))):
        for i, y in enumerate(ys):
            d.put('feast_' + 'abc'[(i * 2 + int(abs(x))) % 3], x + r.uniform(-.1, .1), y, 0, 90 + r.uniform(-4, 4))


def stage(w, d):
    """Where the band played on, until it did not."""
    x0, y0, x1, y1 = 13.2, -134.6, 21.8, -129.0
    H = .92
    r = box(x0, y0, x1, y1)
    old = w.room
    floors(w, r, H, 'planks', PINE, kind=WOOD)
    curbs(w, r, H, H + .1, 'planks', OAKEN)
    w.solid((x1 - x0, y1 - y0, H - .06), ((x0 + x1) / 2, (y0 + y1) / 2, H / 2 - .03), 0, WOOD)
    steps(w, (x0 - 1.3, y1 - 1.2, 0), (x0, y1 - 1.2, H), 1.5, 5, mat='planks', tint=PINE, wall='planks')
    w.room = .5
    # Four masts, a roof of cloth and mountains on canvas.
    top = 5.0
    for x in (x0 + .25, x1 - .25):
        for y, h in ((y0 + .25, top), (y1 - .25, top - .9)):
            w.tube([(x, y, H), (x, y, h)], .06, 6, mat='steel', cap=False)
            w.solid((.16, .16, h - H), (x, y, (h + H) / 2), 0, METAL)
        w.beam('steel', (x, y0 - .4, top + .10), (x, y1 + .1, top - 1.0), .08)
    for y, h in ((y0 + .25, top), (y1 - .25, top - .9)):
        w.beam('steel', (x0, y, h), (x1, y, h), .10)
    n = 12
    for i in range(n):
        a, b = x0 - .1 + (x1 - x0 + .2) * i / n, x0 - .1 + (x1 - x0 + .2) * (i + 1) / n
        q = [(a, y0 - .5, top + .17), (b, y0 - .5, top + .17), (b, y1 + .15, top - .96), (a, y1 + .15, top - .96)]
        c = MILK if i % 2 else RED
        quad(w, *q, 'plain', c)
        quad(w, *[Vector(p) - Z * .02 for p in q[::-1]], 'plain', tuple(k * .8 for k in c))
    f, g = Face((x0 + .35, y1 - .30), (x1 - .35, y1 - .30)), Face((x1 - .35, y1 - .30), (x0 + .35, y1 - .30))
    L, B, T = f.len, H + .02, top - .95
    flat = lambda pts, tint, k: f.sheet(w, Polygon(pts), .012 * k, 'plain', tint)
    layers = [([(0, B), (L, B), (L, T), (0, T)], '#9cc0c4'), ([(0, B), (L, B), (L, T - 1.2), (L * .86, T - .5), (L * .70, T - 1.5), (L * .52, T - .25), (L * .38, T - 1.3), (L * .20, T - .7), (0, T - 1.6)], '#e8e4d6'),
              ([(0, B), (L, B), (L, T - 2.0), (L * .80, T - 1.55), (L * .60, T - 2.2), (L * .42, T - 1.75), (L * .22, T - 2.35), (0, T - 1.9)], '#5f8578'), ([(0, B), (L, B), (L, T - 2.5), (L * .66, T - 2.35), (L * .30, T - 2.6), (0, T - 2.4)], '#7f9b3a')]
    for k, (pts, c) in enumerate(layers):
        flat(pts, rgb(c), k)
    sun = [(L * .30 + .5 * math.cos(math.tau * i / 14), T - .62 + .5 * math.sin(math.tau * i / 14)) for i in range(14)]
    flat(sun, CHEESE, .5)
    g.sheet(w, Polygon(layers[0][0]), .04, 'planks', (.6, .52, .45))
    w.solid((L, .12, T - B), ((x0 + x1) / 2, y1 - .28, (T + B) / 2), 0, WOOD)
    w.b('planks', (7.9, .06, 1.44), ((x0 + x1) / 2, y0 - .42, top - .35), tint=OAKEN, bevel=0, solid=False)
    w.decal('festival', 7.7, ((x0 + x1) / 2, y0 - .46, top - .35), (0, -1, 0))
    # Loudspeakers.
    for x in (x0 + .62, x1 - .62):
        for k in range(3):
            w.b('plain', (.95, .75, .72), (x, y0 + .75, H + .36 + k * .74), (-6 if x < 17 else 6) * (k + 1), tint=rgb('#1d2022'), bevel=0, solid=False)
        for k in range(3):
            w.lathe([(.32, 0), (.32, .03), (.28, .035), (.11, .006), (.08, .03), (0, .04)], 12, m=xf((x, y0 + .375, H + .36 + k * .74), (90, 0, 0)), mat='plain', tint=rgb('#5a6064'), cap=False)
        w.solid((1.0, .8, 2.2), (x, y0 + .75, H + 1.1), 0, WOOD)
    # A microphone, chairs, a tuba, and a drummer who never missed a beat.
    x = (x0 + x1) / 2
    w.tube([(x - 1.0, y0 + 1.2, H), (x - 1.0, y0 + 1.2, H + 1.42), (x - 1.0, y0 + 1.02, H + 1.58)], .015, 5, mat='steel')
    w.ball(.05, 8, 6, m=xf((x - 1.0, y0 + 1.0, H + 1.6)), mat='steel', tint=(.5, .5, .5))
    for i, (u, v, a) in enumerate(((-2.3, 2.2, 14), (-1.4, 2.6, 6), (2.9, 1.8, -30))):
        d.put('garden_chair', x + u, y0 + v, H, a, '#4f6f56')
    drums(w, x + .9, y0 + 2.35, H)
    d.put('cow', x + .9, y0 + 3.75, H, 0, '#c9713a')
    d.loose['drummer'] = len(d.rows) - 1
    w.lathe([(.28, 0), (.20, .05), (.09, .22), (.06, .5), (.055, .8)], 14, m=xf((x - 2.35, y0 + 3.1, H + 1.02), (0, 200, 20)), mat='plate', tint=rgb('#c39a4a'), cap=False)
    w.torus(.23, .055, 16, 6, m=xf((x - 2.2, y0 + 3.1, H + .32), (90, 0, 0)), mat='plate', tint=rgb('#c39a4a'))
    w.room = old
    d.case(x1 - 1.2, y1 - 1.0, H, 90, name='DRUM CASE')


def drums(w, x, y, z):
    k = dict(mat='plate', tint=RED)
    skin = dict(mat='plain', tint=MILK)
    w.lathe([(.36, 0), (.36, .42)], 16, m=xf((x, y + .21, z + .37), (90, 0, 0)), cap=False, **k)
    w.lathe([(0, 0), (.36, 0)], 16, m=xf((x, y - .212, z + .37), (90, 0, 0)), cap=False, **skin)
    for u, v, h, r in ((-.32, .28, .72, .18), (.30, .28, .74, .18), (-.62, .55, .50, .19), (.66, .55, .34, .25)):
        w.lathe([(r, 0), (r, .22)], 12, m=xf((x + u, y + v, z + h)), cap=False, **k)
        w.lathe([(r, .222), (0, .222)], 12, m=xf((x + u, y + v, z + h)), cap=False, **skin)
        w.tube([(x + u, y + v, z), (x + u, y + v, z + h)], .014, 4, mat='steel', cap=False)
    for u, v, h in ((-.80, .15, 1.15), (.86, .15, 1.22)):
        w.lathe([(.24, 0), (.03, .04), (0, .05)], 14, m=xf((x + u, y + v, z + h), (12, 0, 0)), mat='plate', tint=rgb('#c39a4a'), cap=False)
        w.tube([(x + u, y + v, z), (x + u, y + v, z + h)], .012, 4, mat='steel', cap=False)
    w.solid((1.6, .9, .8), (x, y + .2, z + .4), 0, WOOD)


def garland(w, a, b, sag=.6, gap=.52, seed=0):
    """A line with flags. They catch the light of the day, not of the light map."""
    a, b = Vector(a), Vector(b)
    L = (b - a).length
    n = max(4, round(L / gap))
    at = lambda t: a.lerp(b, t) - Z * sag * 4 * t * (1 - t)
    w.rope(a, b, sag, .012, max(6, n // 3), sides=3, tint=rgb('#4a4238'))
    k = seed
    for i in range(n):
        if (i * 7 + seed) % 11 == 0:
            continue          # the wind has taken some
        p, q = at((i + .12) / n), at((i + .88) / n)
        m = (p + q) / 2 - Z * .34
        c = FLAGS[(i + k) % 5]
        w.flat([p, q, m], [(0, 1, 2), (2, 1, 0)], [(0, 0)] * 3, 'plain', c, lit=False)


def garlands(w):
    top = (1.55, -140.5, 9.55)
    r = 0
    for i, (x, y) in enumerate(((-9.6, -129.2), (9.9, -129.2), (-23.6, -133.0), (-23.6, -151.4), (-9.6, -155.4), (9.9, -155.4), (24.2, -151.6), (24.4, -135.6))):
        h = 5.6
        w.tube([(x, y, 0), (x, y, h)], [.07, .05], 6, mat='planks', tint=(.9, .86, .78))
        w.ball(.10, 8, 6, m=xf((x, y, h + .05)), mat='plate', tint=rgb('#c39a4a'))
        w.solid((.2, .2, h), (x, y, h / 2), 0, WOOD)
        garland(w, (x, y, h - .1), top, 1.0, seed=i * 3)
    # Over Main Street, from front to front.
    for i, (y, z, e) in enumerate(((-93.6, 7.6, 7), (-106.6, 8.2, 7), (-112.4, 7.8, 7), (-118.6, 8.4, 7), (-166.0, 7.6, 10), (-171.0, 8.0, 10), (-176.4, 7.4, 10))):
        garland(w, (-6.98, y, z), (e - .02, y + (-1.2 if i % 2 else 1.2), z + .3), .9, seed=i * 5 + 1)


# ------------------------------------------------------------------ along the streets
def street(w, d):
    r = w.rng
    post = lambda x, y, yaw=0, z=CURB: d.put('lamp_post' if r.random() < .55 else 'lamp_post_dead', x, y, z, yaw)
    for x, y, a in ((-5.4, -95.2, 90), (5.4, -106.0, 90), (-5.4, -113.6, 90), (5.4, -118.4, 90), (-5.4, -164.4, 90), (5.4, -168.8, 90), (-5.4, -175.2, 90), (5.4, -180.2, 90), (5.4, -192.4, 90), (-5.6, -192.6, 90),
                    (-21, -92.2, 0), (-36, -92.2, 0), (-50, -92.2, 0), (14, -92.2, 0), (30.8, -92.2, 0), (22, -121.8, 0), (38, -121.8, 0), (-19.6, -121.8, 0), (-34, -121.8, 0), (-51, -121.8, 0),
                    (-20, -162.4, 0), (-41, -162.4, 0), (18, -161.9, 0), (34, -161.9, 0), (-24, -178.8, 0), (-44, -178.8, 0),
                    (59.0, -98.0, 90), (59.0, -115.0, 90), (59.0, -131.6, 90), (59.0, -150.6, 90), (59.0, -169.0, 90), (59.0, -186.0, 90)):
        post(x, y, a)
    for x, y, a in ((-24.4, -128.4, 0), (24.6, -128.4, 0), (-24.8, -155.6, 0), (24.8, -155.8, 0)):
        post(x, y, a, 0)
    # Tubs with little trees, bins, post, a telephone.
    for x, y in ((-6.3, -102.4), (8.0, -90.3), (16.6, -90.3), (-26.2, -139.0), (-26.2, -145.0), (26.0, -139.6), (26.0, -144.4), (-8.0, -161.0), (-16.4, -161.0), (45.0, -112.6), (45.0, -118.2)):
        d.put('tub', x, y, CURB if abs(x) < 7 or x > 44 else 0, r.uniform(0, 360))
    for x, y in ((-5.5, -99.0), (5.5, -114.8), (-5.5, -168.6), (21.6, -92.3), (-27.6, -92.3), (-22.6, -128.2), (23.2, -155.2), (45.1, -134.4), (59.2, -160.0)):
        d.put('bin', x, y, CURB if y > -128 or y < -157 or x > 40 else 0, r.uniform(0, 360), '#4f6f56')
    d.put('phone_box', -8.3, -124.9, 0, 0, '#b8352b')
    d.put('phone_box', 45.2, -146.6, 0, 90, '#b8352b')
    d.put('post_box', -46.0, -162.2, CURB, 180, '#d8a53a')
    d.put('post_box', 6.4, -121.8, CURB, 90, '#d8a53a')
    for x, y in ((-9.0, -127.0), (9.6, -126.4), (-23.8, -159.4), (47.2, -124.0)):
        pillar(w, d, x, y)
    for x, y, a in ((16.8, -121.35, 180), (-9.6, -162.75, 0), (45.6, -103.4, 90), (60.7, -120.2, 90)):
        d.put('bicycle', x, y, CURB, a, r.choice(('#9c3f33', '#4a6c86', '#c9713a')), solid=False)
    # Benches.
    for x, y, a in ((-6.2, -95.9, 90), (6.0, -110.6, -90), (-26.0, -149.0, 90), (25.6, -148.4, -90), (-30, -163.4, 180), (12, -163.6, 180), (45.0, -138.0, 90), (45.0, -152.0, 90)):
        d.put('bench', x, y, 0 if -157 < y < -127 else CURB, a, '#5f4632')


def pillar(w, d, x, y):
    d.put('pillar', x, y, 0, 0)
    for i, (name, a) in enumerate((('poster1', 20), ('film1', 110), ('sale', 200), ('cow', 290))):
        t = math.radians(a + x * 7 % 60)
        n = Vector((math.cos(t), math.sin(t), 0))
        w.decal(name, .72, (x + n.x * .615, y + n.y * .615, 1.4), n)


def cows(w, d):
    """The festival had ordered them by the dozen."""
    for x, y, z, yaw, tint, tilt in (
            (55.2, -113.4, BED, 160, '#4a6c86', None), (-12.6, -198.5, .38, -12, '#c8443c', None), (31.6, -90.0, 0, 214, '#3f7274', None), (9.8, -124.2, 0, 60, '#d8a53a', None),
            (-31, -161, 0, -72, '#8a5a86', (88, 0)), (24, -215.6, 0, 130, '#c8443c', None), (-66.4, -140, 0, 100, '#4f6f56', None), (59.6, -140.4, CURB, 262, '#c9713a', None)):
        d.put('cow', x, y, z, yaw, tint, tilt=tilt, solid=((1.0, 2.0, 1.2), (0, 0, .6)) if tilt else None)
    # This one is about to leave: suitcase, hat and all.
    w.b('plain', (.62, .22, .44), (-11.5, -198.9, .38 + .22), 24, tint=rgb('#7a4b2c'), bevel=.02, solid=False)
    w.tube([(-11.65, -198.96, .38 + .44), (-11.65, -198.96, .38 + .52), (-11.35, -198.84, .38 + .52), (-11.35, -198.84, .38 + .44)], .015, 4, mat='plain', tint=DARK, cap=False)


def traffic(w, d):
    """Those who thought they could still get out by car."""
    old, w.room = w.room, .5
    for name, wheels in (('small_car', (1, 1, 1, 1)), ('small_car_front', (0, 1, 1, 1)), ('small_car_rear', (1, 1, 1, 0))):
        d.define(name, lambda k, on=wheels: k.car(0, 0, 0, MAIN, 0, on))
    # The green one in Wall Street is in the way of the cheese rolling (src/world/rolling.ts).
    for name, x, y, yaw, tint in (('small_car_rear', -2.8, -108.6, 8, TEAL), ('small_car', 2.9, -115.8, 187, OCHRE), ('small_car_front', 2.6, -170.4, 176, RED), ('small_car', -3.0, -190.6, 4, MILK),
                                  ('small_car_rear', 28.4, -86.2, 82, GREEN), ('small_car', 46.6, -157.4, 12, rgb('#5f7f94')), ('small_car_front', -52.0, -124.0, 96, YELLOW), ('small_car', -64.4, -182.0, 100, rgb('#8a5a86'))):
        d.put(name, x, y, 0, yaw, tint)
    w.bus(-38.5, -181.6, 86, z=0)
    w.truck(42.6, -219.5, 12, z=0)
    for x, y, a, n in ((-3.4, -125.0, 4, 2), (3.6, -124.4, -10, 1), (3.0, -159.2, 172, 2), (47.0, -100.4, 90, 1), (-64.0, -122.6, 95, 1)):
        w.barrier(x, y, a, n, z=0)
    for x, y, a, n in ((-1.6, -88.0, 0, 5), (4.4, -157.4, 14, 5), (-20.4, -125.4, 20, 4), (47.4, -178.0, 84, 4), (12.6, -212.8, -4, 5)):
        w.sandbags(x, y, a, n, z=0)
    w.room = old


# ------------------------------------------------------------------ what hangs on the walls
N, S, E, W_ = (0, 1, 0), (0, -1, 0), (1, 0, 0), (-1, 0, 0)


def notices(w):
    """Names of streets, posters, water marks, and arrows somebody has sprayed for whoever has to run."""
    old, w.room = w.room, .5
    for name, x, y, z, face in (('the_square', -26.98, -155.7, 3.2, E), ('fondue_lane', -12.0, -162.98, 3.58, N), ('main_street', -6.98, -170.5, 3.58, E), ('main_street', 6.98, -96.6, 3.58, W_),
                                ('wall_street', 12.5, -90.98, 3.58, N), ('cow_lane', 12.5, -121.02, 3.58, S), ('mill_lane', 44.02, -110.2, 3.5, E), ('the_square', 27.58, -139.6, 4.6, W_)):
        w.decal(name, 1.3, (x, y, z), face, lift=.03)
    for name, x, y, z, face in (('poster1', -47.25, -184.98, 2.2, N), ('film2', -50.5, -184.98, 2.2, N), ('poster2', -20.25, -184.98, 2.2, N), ('cow', -23.5, -184.98, 2.2, N),
                                ('poster2', -61.02, -104.6, 1.9, W_), ('cow', -61.02, -117.2, 1.9, W_), ('film1', -57.02, -166.4, 1.9, W_), ('sale', -57.02, -167.7, 1.9, W_), ('poster1', -41.02, -96.5, 1.9, W_),
                                ('cow', 15.8, plan.WALL - .02, 1.7, S), ('poster1', -21.0, plan.WALL - .02, 1.9, S), ('film1', -22.4, plan.WALL - .02, 1.9, S), ('sale', -23.7, plan.WALL - .02, 1.85, S)):
        w.decal(name, .95, (x, y, z), face, lift=.02)
    # Ways out.
    w.decal('lastlift', 2.7, (15.8, plan.WALL - .02, 3.5), S, lift=.02)
    w.decal('arrow', 1.5, (15.8, plan.WALL - .02, 2.7), S, up=(0, 0, -1), lift=.02)
    for x, y, face, flip in ((9.98, -196.2, W_, False), (-6.98, -178.0 + .8, E, True)):
        w.decal('l5', 1.0, (x, y, 2.6), face, lift=.12)
        w.decal('arrow', 1.3, (x, y, 1.85), face, up=(0, 0, -1) if flip else (0, 0, 1), lift=.12)
    r = w.rng
    for x, y, z, face in ((-26.98, -156.0, 8.0, E), (-26.98, -128.6, 8.0, E), (-26.98, -149.6, 11.0, E), (27.58, -144.0, 11.6, W_), (27.58, -140.4, 6.0, W_), (29.0, -145.02, 19.0, S), (36.0, -149.02, 6.4, S),
                          (-17.0, -184.98, 4.0, N), (-37.0, -184.98, 8.0, N), (-34.0, -197.02, 8.0, S), (-41.02, -100.0, 14.6, W_), (-41.02, -112.0, 15.0, W_), (-41.02, -118.0, 14.0, W_),
                          (18.0, plan.WALL - .02, 4.2, S), (-30.0, plan.WALL - .02, 4.2, S), (-62.6, plan.WALL - .02, 4.2, S), (40.0, plan.WALL - .02, 4.2, S)):
        k = r.uniform(1.0, 1.7)
        w.decal(f'leak{r.randrange(3)}', k, (x, y, z), face, h=k * 2.0, lift=.02)
    w.room = old


def freight(w, d):
    """Wagons that were shunted to the second track, and never away."""
    y, z = -207.5, .305
    for kind, x, tint in (('box', -35.2, '#8a4a3a'), ('tank', -25.4, None), ('box', 17.2, '#4f6f7a'), ('flat', 26.8, None)):
        d.put(f'wagon_{kind}', x, y, z, 0, tint)
    for x, a in ((23.6, 4), (25.0, -7), (26.5, 2)):
        d.put('cheese_pallet', x, y, z + 1.34, a)
    d.put('cow', 29.4, y + .1, z + 1.34, 96, '#d8a53a')


def loot(d):
    """Cases in places that ask for a detour."""
    for x, y, z, yaw, name in ((14.2, -226.4, .95, 30, 'FRAGILE'), (35.4, -217.4, .95, 100, 'THIS SIDE UP'), (-65.3, -213.4, 3.3, 172, 'LOST AND FOUND'), (-66.2, -108.4, 0, 80, 'SHOPPING'), (-43.3, -83.8, 0, 8, 'RACE DAY KIT'),
                               (54.6, -128.6, BED, 20, 'MESSAGE IN A BOX'), (59.9, -198.0, CURB, 90, 'PICNIC BASKET'), (-53.4, -226.4, 0, 30, "TOURIST'S CASE"), (69.6, -161.0, CURB, 60, 'SHOPPING'), (40.4, -152.9, 0, 0, 'COLLECTION BOX')):
        d.case(x, y, z, yaw, name=name)
