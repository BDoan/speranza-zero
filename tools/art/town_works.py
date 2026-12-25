"""What holds the town together: the wall with its stairs and ramp, the canal and its bridges, pavements, the pylons of the
lift, the railway with tunnels and yard. Heights count from the street; the valley above lies UP metres higher.
"""
import math

import bpy  # Comes first: it brings mathutils.
from mathutils import Vector
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

import furnish as f_
import ground
import town_plan as plan
from build import CREAM, DARK, GREEN, METAL, ORANGE, STONE, WOOD, YELLOW, rgb
from hotel import edges
from kit import xf
from rooms import Z, polys, quad, sheet, strip
from town_houses import BOARDS, CEILING, COPPER, CORNICE, CURB, IRON, PLINTH, STRING, TRIM, WALLS, WOODY, Face, arch, band, blocks, chimney, curbs, floors, railing, reveal, roof, sides

UP = -ground.TOWN
BED = ground.CANAL[2] - ground.TOWN          # the bottom of the canal
WALLSTONE, COPING, SLAB = rgb('#d6cbb6'), rgb('#dcd4c4'), (.95, .92, .86)
RUST, BLACK = rgb('#8a4a30'), rgb('#101213')
W0, W1 = plan.WALL, -78.2                    # the wall's face, and the back of its niches
DECK = plan.TOP
E0, E1 = 51.2, 56.8                          # the walls of the canal


def steps(w, a, b, width, n, sides_=(1, 1), foot=0.0, mat='concrete', tint=SLAB, wall='stone', parapet=(0, 0)):
    """Stairs from the middle of the lower edge to that of the upper one, solid down to `foot`. sides_, parapet: left, right."""
    a, b = Vector(a), Vector(b)
    d = Vector((b.x - a.x, b.y - a.y, 0))
    L = d.length
    run, rise = L / n, (b.z - a.z) / n
    d.normalize()
    left = Vector((-d.y, d.x, 0))
    half = left * width / 2
    P = lambda i, k: a + d * run * i + Z * rise * k
    for i in range(n):
        quad(w, P(i, i) + half, P(i, i) - half, P(i, i + 1) - half, P(i, i + 1) + half, mat, tuple(c * .86 for c in tint))
        quad(w, P(i, i + 1) + half, P(i, i + 1) - half, P(i + 1, i + 1) - half, P(i + 1, i + 1) + half, mat, tint)
    outline = [(0, foot - a.z), (0, 0)]
    for i in range(n):
        outline += [(i * run, (i + 1) * rise), ((i + 1) * run, (i + 1) * rise)]
    outline.append((L, foot - a.z))
    for s, on in ((1, sides_[0]), (-1, sides_[1])):
        if on:
            sheet(w, Polygon(outline).buffer(0), a + half * s, d, Z, left * s, wall, WALLSTONE)
    yaw = math.degrees(math.atan2(d.y, d.x))
    m = (a + b) / 2
    w.floor((L, width), (m.x, m.y), a.z + .05, b.z, yaw, kind=STONE)
    for s, high in ((1, parapet[0]), (-1, parapet[1])):
        if high:
            o = left * s * (width / 2 - .17)
            sloped(w, a + o, b + o, high)


def sloped(w, a, b, high=1.0, thick=.34, mat='stone', tint=WALLSTONE, ends=True):
    """A parapet that climbs with a stair or a ramp; a and b are its feet."""
    a, b = Vector(a), Vector(b)
    d = Vector((b.x - a.x, b.y - a.y, 0))
    L = d.length
    d.normalize()
    left = Vector((-d.y, d.x, 0))
    k = (b.z - a.z) / L
    shape = Polygon([(0, 0), (L, L * k), (L, L * k + high), (0, high)])
    for s in (1, -1):
        sheet(w, shape, a + left * s * thick / 2, d, Z, left * s, mat, tint)
    old, w.room = w.room, .5
    w.beam('concrete', a + Z * (high + .05), b + Z * (high + .05), thick + .12, .12, tint=COPING)
    if ends:
        for p, n in ((a, -1), (b, 1)):
            strip(w, [p - left * thick / 2, p + left * thick / 2], Z * high, mat, tint, inside=p + d * n * 5)
    w.room = old
    n = max(1, round(L / .9))
    yaw = math.degrees(math.atan2(d.y, d.x))
    for i in range(n):
        p = a.lerp(b, (i + .5) / n)
        w.solid((L / n + .02, thick, high + abs(k) * L / n), (p.x, p.y, p.z + high / 2), yaw, STONE)


def pier(w, x, y, z=0.0, h=1.18, size=.5):
    """A stone post of a balustrade."""
    w.b('stone', (size, size, h), (x, y, z + h / 2), tint=WALLSTONE, bevel=0, solid=False)
    w.b('concrete', (size + .14, size + .14, .12), (x, y, z + h + .04), tint=COPING, bevel=0, solid=False)
    w.solid((size, size, h + .1), (x, y, z + h / 2), 0, STONE)


def balustrade(w, a, b, z=0.0, gap=4.0, h=1.0, first=True, last=True):
    """Stone posts with iron between them."""
    a, b = Vector((*a, z)), Vector((*b, z))
    n = max(1, round((b - a).length / gap))
    d = (b - a).normalized()
    old, w.room = w.room, .5
    for i in range(n + 1):
        p = a.lerp(b, i / n)
        if (i or first) and (i < n or last):
            pier(w, p.x, p.y, z)
        if i < n:
            q = a.lerp(b, (i + 1) / n)
            railing(w, p + d * .25, q - d * .25, h, posts=(0, 0), wood=False)
    w.room = old


# ------------------------------------------------------------------ the wall under the promenade
NICHES = [-66, -60, -54, 19, 25, 31, 37, 43]


def wall(w, d):
    f = Face((-74, W0), (74, W0))
    s = lambda x: x + 74
    r = 1.8
    holes = {x: arch(s(x), 2 * r, 4.0, 0) for x in NICHES}
    gorge = arch(s(54), 7.4, 9.4, -4.2, 12)
    face = box(0, -.4, f.len, UP).difference(unary_union([*(h.union(box(h.bounds[0], -.5, h.bounds[2], .1)) for h in holes.values()), gorge]))
    f.sheet(w, face, 0, 'stone', WALLSTONE)
    for x, h in holes.items():
        reveal(w, f, h, W0 - W1, 0, 'stone', WALLSTONE, sill=False)
        f.sheet(w, h, W0 - W1, 'brick' if x % 4 else 'planks', (.8, .74, .7) if x % 4 else WOODY)
        ring = arch(s(x), 2 * r + .7, 4.35, 0).difference(h.union(box(s(x) - r, -1, s(x) + r, .1)))
        f.sheet(w, ring, .07, 'concrete', COPING)
        edges(w, f, ring, 0, .07, 'concrete', COPING)
    # The stream comes through under the promenade.
    reveal(w, f, gorge, -7.9, 0, 'stone', tuple(c * .85 for c in WALLSTONE), sill=False)
    ring = arch(s(54), 8.6, 10.0, -4.2, 12).difference(gorge.union(box(s(50.3), -9, s(57.7), 0))).intersection(box(0, 0, 999, 5.4))
    f.sheet(w, ring, .09, 'concrete', COPING)
    edges(w, f, ring, 0, .09, 'concrete', COPING)
    north = Face((59.6, -71.5), (48.4, -71.5))
    north.sheet(w, box(0, 0, north.len, UP - .02).difference(arch(north.len / 2, 7.4, 9.4, -4.2, 12)), 0, 'stone', WALLSTONE)
    # Buttresses, plinth and cornice; stairs, ramp and mill hide some of it.
    old, w.room = w.room, .6
    for x in [-71, *(q + 3 for q in NICHES if q < 0), *(q - 3 for q in NICHES if q > 0), 46]:
        f.box(w, 'stone', (1.0, .8, UP - .55), s(x), UP / 2 - .28, 0, WALLSTONE)
        f.box(w, 'concrete', (1.2, 1.0, .16), s(x), UP - .60, 0, COPING)
        w.solid((1.0, .4, UP), (x, W0 - .2, UP / 2), 0, STONE)
    w.room = old
    band(w, f, UP - .42, [(0, 0), (.10, .05), (.10, .16), (.24, .26), (.24, .42), (0, .42)], 'concrete', COPING)
    # On top: slabs, the bridge over the stream, and what holds people back.
    top = box(-74, W0 - .24, 74, DECK).union(box(48.4, W0, 59.6, -71.5))
    sheet(w, top, (0, 0, UP), (1, 0, 0), (0, 1, 0), Z, 'concrete', SLAB)
    curbs(w, box(48.4, W0 - .24, 59.6, -71.5).union(top), UP, .04)
    w.floor((148, W1 - W0 + .24), (0, (W0 - .24 + W1) / 2), UP, thick=1.6, kind=STONE)
    for x0, x1 in ((-74, 48.4), (59.6, 74)):
        w.floor((x1 - x0, DECK - W1), ((x0 + x1) / 2, (W1 + DECK) / 2), UP, kind=STONE)
    w.floor((11.2, W1 + 71.5 - 2 * W1), (54, (W1 - 71.5) / 2), UP, thick=.8, kind=STONE)
    solid = box(-74, W0, 74, W1).difference(unary_union([box(x - r, W0 - 1, x + r, W1 + 1) for x in NICHES] + [box(50.2, -99, 57.8, 0)]))
    blocks(w, solid, -.4, UP - .05)
    for x in NICHES:
        w.solid((2 * r, W1 - W0, 2.2), (x, (W0 + W1) / 2, UP - 1.15), 0, STONE)
    for x0, x1 in ((46.5, 50.3), (57.7, 61.5)):
        w.solid((x1 - x0, 7.9, UP + 4), ((x0 + x1) / 2, -75.4, UP / 2 - 2), 0, STONE)
    p = plan.RAMP
    e = W0 + .10
    for a, b, first, last in ((-73.6, p[0] - .1, True, True), (p[1] + .2, -plan.STAIRS[0] - .1, True, True), (plan.STAIRS[0] + .1, 58.4, True, True), (61.4, 73.6, True, True)):
        balustrade(w, (a, e), (b, e), UP, first=first, last=last)
    balustrade(w, (48.6, -71.7), (59.4, -71.7), UP, 3.6)


def stairs(w):
    """Two flights that meet on a platform, with a fountain under it."""
    hx, end, out = plan.STAIRS
    y0, y = W0 - out, W0 - out / 2
    run = (end - hx - 1.4) / 2
    for s in (-1, 1):
        steps(w, (s * end, y, 0), (s * (end - run), y, UP / 2), out, 18, sides_=(s > 0, s < 0), parapet=((1.0, 0) if s > 0 else (0, 1.0)))
        steps(w, (s * (hx + run), y, UP / 2), (s * hx, y, UP), out, 18, sides_=(s > 0, s < 0), parapet=((1.0, 0) if s > 0 else (0, 1.0)))
        a, b = sorted((s * (hx + run), s * (end - run)))
        r = box(a, y0, b, W0)
        floors(w, r, UP / 2, 'concrete', SLAB)
        g = Face((a, y0), (b, y0))
        g.sheet(w, box(0, 0, g.len, UP / 2), 0, 'stone', WALLSTONE)
        sloped(w, (a, y0 + .17, UP / 2), (b, y0 + .17, UP / 2), 1.0, ends=False)
        for x, z in ((s * end, 0), (s * (end - run), UP / 2), (s * (hx + run), UP / 2)):
            pier(w, x, y0 + .20, z, 1.32, .62)
            w.ball(.26, 12, 8, m=xf((x, y0 + .20, z + 1.62)), mat='concrete', tint=COPING)
    floors(w, box(-hx, y0, hx, W0), UP, 'concrete', SLAB)
    f = Face((-hx, y0), (hx, y0))
    niche = arch(hx, 3.0, 3.6, 0)
    f.sheet(w, box(0, -.3, f.len, UP).difference(niche), 0, 'stone', WALLSTONE)
    reveal(w, f, niche, -.9, 0, 'stone', WALLSTONE, sill=False)
    f.sheet(w, niche, -.9, 'stone', tuple(c * .8 for c in WALLSTONE))
    ring = arch(hx, 3.7, 3.95, 0).difference(niche)
    f.sheet(w, ring, .08, 'concrete', COPING)
    edges(w, f, ring, 0, .08, 'concrete', COPING)
    band(w, f, UP - .42, [(0, 0), (.10, .05), (.10, .16), (.22, .26), (.22, .42), (0, .42)], 'concrete', COPING, turn=(True, True))
    w.decal('the_square', 1.0, (2.5, y0 - .01, 2.3), (0, -1, 0))
    # The town's animal, in stone. Water came out of its mouth once.
    k = dict(mat='concrete', tint=(.86, .80, .70))
    m = xf((0, y0 + .72, 2.05))
    w.ball(.40, 14, 9, m=m @ xf((0, -.10, .18), (0, 0, 0), (.95, .9, 1.05)), **k)
    w.ball(.27, 12, 8, m=m @ xf((0, -.46, -.10), (0, 0, 0), (1.1, 1.0, .82)), **k)
    for s in (-1, 1):
        w.ball(.16, 10, 6, m=m @ xf((s * .50, -.12, .22), (0, s * 24, 0), (1.5, .5, .75)), **k)
        w.tube([m @ Vector((s * .22, -.14, .50)), m @ Vector((s * .46, -.20, .66)), m @ Vector((s * .50, -.26, .90))], [.085, .065, .02], 6, mat='concrete', tint=(.95, .90, .80))
        w.ball(.05, 8, 5, m=m @ xf((s * .20, -.44, .24)), mat='plain', tint=BLACK)
    w.tube([(0, y0 + .12, 1.86), (0, y0 - .22, 1.80)], .055, 8, mat='plate', tint=rgb('#b08a4a'))
    basin(w, 0, y0 - .25, 1.9)
    w.solid((2 * hx, W0 - y0, UP), (0, (W0 + y0) / 2, UP / 2 - .05), 0, STONE)
    e = y0 + .20
    balustrade(w, (-hx, e), (hx, e), UP, 3.2)


def basin(w, x, y, r):
    """Half a round trough at a wall, dry."""
    old, w.room = w.room, .7
    n = 12
    at = lambda q, a: (x + q * math.cos(a), y - q * math.sin(a))
    for i in range(n):
        a, b = math.pi * i / n, math.pi * (i + 1) / n
        for q0, q1, z0, z1 in ((r + .16, r, 0, .16), (r, r - .06, .16, .52), (r + .06, r + .06, .52, .66), (r + .06, r - .26, .66, .66), (r - .26, r - .26, .66, .30)):
            p = [(*at(q0, a), z0), (*at(q0, b), z0), (*at(q1, b), z1), (*at(q1, a), z1)]
            m = Vector((x, y, 0)) if z0 > z1 else Vector((x, y, .3))
            nn = (Vector(p[1]) - Vector(p[0])).cross(Vector(p[2]) - Vector(p[0]))
            out = Vector((math.cos((a + b) / 2), -math.sin((a + b) / 2), 0)) * (-1 if z1 < z0 else 1) if abs(z1 - z0) > .01 else Z
            quad(w, *(p if nn.dot(out) > 0 else p[::-1]), 'concrete', COPING)
    c = [at(r - .26, math.pi * i / n) for i in range(n + 1)]
    sheet(w, Polygon(c), (0, 0, .30), (1, 0, 0), (0, 1, 0), Z, 'glaze', rgb('#8fb0a4'))
    w.room = old
    w.solid((2 * r * .92, r * .8, .68), (x, y - r * .4, .34), 0, STONE)


def ramp(w):
    """The way down for carts, and for machines that do not climb stairs."""
    x0, x1, x2, wide = plan.RAMP
    y0 = W0 - wide
    floors(w, box(x0, y0, x1, W0), UP, 'concrete', SLAB, thick=1.2)
    quad(w, (x1, y0, UP), (x2, y0, 0), (x2, W0, 0), (x1, W0, UP), 'concrete', SLAB)
    w.floor((x2 - x1, wide), ((x1 + x2) / 2, (y0 + W0) / 2), UP, .02, kind=STONE)
    f = Face((x0, y0), (x2, y0))
    side = Polygon([(0, -.3), (x2 - x0, -.3), (x2 - x0, 0), (x1 - x0, UP), (0, UP)])
    ways = [arch(2.6, 2.6, 3.4, 0), arch(7.6, 2.6, 2.9, 0), arch(12.0, 2.2, 2.1, 0)]
    f.sheet(w, side.difference(unary_union(ways)), 0, 'stone', WALLSTONE)
    for i, q in enumerate(ways):
        # Vaults under the ramp, bricked up long ago; one was somebody's hiding place.
        deep = -2.2 if i == 0 else -.5
        reveal(w, f, q, deep, 0, 'stone', WALLSTONE, sill=False)
        f.sheet(w, q, deep, 'brick', (.8, .74, .7))
        ring = arch(q.centroid.x, q.bounds[2] - q.bounds[0] + .6, q.bounds[3] + .3, 0).difference(q)
        f.sheet(w, ring, .07, 'concrete', COPING)
        edges(w, f, ring, 0, .07, 'concrete', COPING)
    g = Face((x0, W0), (x0, y0))
    g.sheet(w, box(0, -.3, wide, UP), 0, 'stone', WALLSTONE)
    e = y0 + .17
    sloped(w, (x0 + .17, W0, UP), (x0 + .17, y0, UP), 1.0, ends=False)
    sloped(w, (x0, e, UP), (x1, e, UP), 1.0, ends=False)
    sloped(w, (x1, e, UP), (x2, e, 0), 1.0)
    pier(w, x2 - .1, e, 0, 1.35, .62)
    # Shots do not fly through the earth under it.
    n = 8
    body = box(x0, y0, x1, W0).difference(box(x0 + 1.3, y0 - 1, x0 + 3.9, y0 + 2.2))
    blocks(w, body, -.3, UP - .06)
    w.solid((2.6, 2.2, UP - 3.3), (x0 + 2.6, y0 + 1.1, (UP + 3.2) / 2), 0, STONE)
    for i in range(n):
        a, b = x1 + (x2 - x1) * i / n, x1 + (x2 - x1) * (i + 1) / n
        h = UP * (1 - (i + 1) / n)
        if h > .3:
            w.solid((b - a, wide, h), ((a + b) / 2, (y0 + W0) / 2, h / 2), 0, STONE)


def millstairs(w):
    """A steep narrow stair at the mill, which nobody notices from above."""
    x0, x1 = 59.7, 61.0
    steps(w, ((x0 + x1) / 2, W0 - 9.7, CURB), ((x0 + x1) / 2, W0, UP), x1 - x0, 34, sides_=(0, 1))
    w.rail([(x0 + .06, W0 - 9.4, CURB + .2), (x0 + .06, W0 - .1, UP)], .95, 2.2, IRON, solid=False)


# ------------------------------------------------------------------ water that is no longer there
def canal(w, d):
    y0, y1 = -233.0, W0
    old = w.room
    for x, sx, k in ((E0, 1, 'E'), (E1, -1, 'W')):
        f = Face((x, y0), (x, y1)) if sx > 0 else Face((x, y1), (x, y0))
        f.sheet(w, box(0, BED - .4, f.len, 0), 0, 'stone', tuple(c * .9 for c in WALLSTONE))
        band(w, f, BED + .9, [(0, 0), (.05, .03), (.05, .12), (0, .15)], 'concrete', COPING)
        a, b = sorted((x + sx * .06, x - sx * 1.4))
        top = box(a, y0, b, y1)
        floors(w, top, CURB, 'concrete', COPING)
        curbs(w, top, CURB, .22, 'concrete', COPING)
        w.solid((1.4, y1 - y0, -BED + .3), (x - sx * .7, (y0 + y1) / 2, BED / 2 - .1), 0, STONE)
        w.room = .4
        for y in (-97, -111.5, -131, -152, -181, -191):
            # Drains.
            w.lathe([(.36, 0), (.36, .22), (.27, .22), (.27, -.2)], 12, m=xf((x, y + sx * 1.5, BED + 1.15), (0, 90 * sx, 0)), mat='concrete', cap=False)
            f.sheet(w, Polygon([(abs(y + sx * 1.5 - f.a.y) + .27 * math.cos(math.tau * i / 12), BED + 1.15 + .27 * math.sin(math.tau * i / 12)) for i in range(12)]), .01, 'plain', BLACK)
        w.room = old
    # Rails along the edge, with holes where something went through.
    for x, gaps in ((E0 - .55, [(-105.2, -98.8), (-119.9, -116.7), (-144.4, -139.6), (-176.2, -171.8), (-211, -198.6), (-128, -124.2), (-157, -153.5), (-188, -184.5)]),
                    (E1 + .55, [(-105.2, -98.8), (-144.4, -139.6), (-167.4, -164.0), (-176.2, -171.8), (-211, -198.6), (-94.5, -90.5), (-134, -130), (-190.5, -187)])):
        cuts = sorted([(-233, -231.5), *gaps, (W0 - 1.6, W0)])
        for (_, a), (b, _) in zip(cuts, cuts[1:]):
            if b - a > .8:
                w.rail([(x, a, CURB), (x, b, CURB)], 1.0, 2.0, IRON, r=.026)
    # Two stairs up to the quays.
    for x, sx, ya, yb in ((E0 + .72, 1, -123.0, -118.2), (E1 - .72, -1, -161.0, -165.8)):
        steps(w, (x, ya, BED), (x, yb, CURB), 1.4, 18, sides_=(sx < 0, sx > 0) if yb > ya else (sx > 0, sx < 0), foot=BED - .3)
        y2 = yb + (1.5 if yb > ya else -1.5)
        a, b = sorted((yb, y2))
        floors(w, box(x - .7, a, x + .7, b), CURB, 'concrete', SLAB)
        g = Face((x + .7, a), (x + .7, b)) if sx > 0 else Face((x - .7, b), (x - .7, a))
        g.sheet(w, box(0, BED - .3, g.len, CURB), 0, 'stone', WALLSTONE)
        g = Face((x + .7, y2), (x - .7, y2)) if yb > ya else Face((x - .7, y2), (x + .7, y2))
        g.sheet(w, box(0, BED - .3, g.len, CURB), 0, 'stone', WALLSTONE)
        q = x + sx * .62
        w.rail([(q, ya, BED + .1), (q, yb, CURB), (q, y2, CURB)], .95, 1.7, IRON, solid=False)
    # Where it leaves the town: a black hole with bars.
    f = Face((E1, -232.0), (E0, -232.0))
    hole = arch(f.len / 2, 4.2, 2.9, BED - .3)
    f.sheet(w, box(0, BED - .4, f.len, 1.3).difference(hole), 0, 'stone', WALLSTONE)
    reveal(w, f, hole, -.8, 0, 'stone', WALLSTONE, sill=False)
    f.sheet(w, hole, -.8, 'plain', BLACK)
    for i in range(9):
        s = f.len / 2 - 1.9 + i * .475
        f.box(w, 'steel', (.07, .07, 3.0), s, BED + 1.1, -.4)
    w.solid((f.len, .8, 5), (54, -232.4, -1.2), 0, STONE)
    boat(w, 53.7, -131, BED, 74, -13)


def boat(w, x, y, z, yaw, roll):
    """A barge for cheese that has been waiting for water ever since."""
    old, w.space = w.space, w.space @ xf((x, y, z), (0, 0, yaw)) @ xf((0, 0, 0), (roll, 0, 0))
    secs = []
    for u, wide, lo, hi in ((-3.4, .75, .42, 1.42), (-3.0, 1.0, .16, 1.22), (-1.5, 1.22, .04, 1.06), (0, 1.26, 0, 1.02), (1.5, 1.2, .04, 1.08), (2.8, .8, .22, 1.34), (3.5, .12, .62, 1.72)):
        secs.append([(u, -wide, hi), (u, -wide * .92, lo + .35), (u, -wide * .5, lo), (u, wide * .5, lo), (u, wide * .92, lo + .35), (u, wide, hi)])
    for i, (p, q) in enumerate(zip(secs, secs[1:])):
        for j in range(5):
            tint = rgb('#8c3a35') if j in (0, 4) else rgb('#5b4a3a')
            quad(w, p[j], q[j], q[j + 1], p[j + 1], 'planks', tint, turn=False)
            quad(w, *[Vector(v) + Vector((0, 0, .05)) for v in (p[j + 1], q[j + 1], q[j], p[j])], 'planks', (.7, .6, .5))
    a = secs[0]
    quad(w, a[0], a[1], a[4], a[5], 'planks', rgb('#8c3a35'))
    quad(w, a[1], a[2], a[3], a[4], 'planks', rgb('#5b4a3a'))
    w.b('planks', (1.0, 2.1, .06), (-2.2, 0, .85), tint=(.85, .75, .65), bevel=0, solid=False)
    w.b('planks', (.5, 2.2, .06), (.9, 0, .80), tint=(.85, .75, .65), bevel=0, solid=False)
    w.lathe([(0, 0), (.44, 0), (.44, .30), (0, .30)], 14, m=xf((-.6, .2, .34), (0, 0, 0)), mat='plain', tint=rgb('#d8a53a'))
    w.lathe([(0, 0), (.44, 0), (.44, .30), (0, .30)], 14, m=xf((.1, -.35, .30), (62, 0, 30)), mat='plain', tint=rgb('#c98f34'))
    w.space = old
    with w.at(x, y, z, yaw):
        w.solid((6.2, 2.4, 1.1), (0, 0, .55), 0, WOOD)


def bridges(w):
    """Two of stone, one of iron. The railway has its own."""
    for y, h, rise in ((-102, 3.0, 1.75), (-142, 2.2, 1.75)):
        x0, x1 = 49.8, 58.2
        L = x1 - x0
        # A low arch, and a road with a slight hump over it.
        way = Polygon([(1.3, BED - 1)] + [(1.3 + (L - 2.6) * i / 10, BED + 1.2 + rise * math.sin(math.pi * i / 10) ** .75) for i in range(11)] + [(L - 1.3, BED - 1)])
        for s in (-1, 1):
            f = Face((x0, y - h), (x1, y - h)) if s < 0 else Face((x1, y + h), (x0, y + h))
            f.sheet(w, box(0, BED - .4, L, 1.0).difference(way), 0, 'stone', WALLSTONE)
            f.sheet(w, box(0, CURB, L, 1.0), -.4, 'stone', WALLSTONE, back=True)
            old, w.room = w.room, .5
            f.box(w, 'concrete', (L + .1, .52, .12), L / 2, 1.05, -.2, COPING)
            w.room = old
            w.solid((L, .4, 1.1), f.p(L / 2, .55, -.2), 0, STONE)
            for q in (0, L):
                p = f.p(q, 0, -.2)
                pier(w, p.x, p.y, 0, 1.3, .7)
        f = Face((x0, y - h), (x1, y - h))
        c = [q for q in list(way.exterior.coords) if q[1] > BED]
        c = sorted(set(c))
        for a, b in zip(c, c[1:]):
            strip(w, [f.p(*a, 0), f.p(*b, 0)], f.out * (-2 * h), 'stone', tuple(q * .8 for q in WALLSTONE), inside=f.p(L / 2, BED - 5, -h))
        floors(w, box(x0, y - h + .4, x1, y + h - .4), CURB + .02, 'concrete', SLAB, thick=.45)
    y, h = -174, 2.0
    for s in (-1, 1):
        w.girder((49.9, y + s * (h - .15), -.28), (58.1, y + s * (h - .15), -.28), .56, .26, GREEN)
        w.rail([(49.9, y + s * (h - .12), CURB), (58.1, y + s * (h - .12), CURB)], 1.05, 1.6, GREEN)
        for i in range(6):
            x = 50.4 + i * 1.44
            w.beam('plate', (x, y + s * (h - .15), CURB + .02), (x + .72, y + s * (h - .15), 1.1), .05, tint=GREEN)
            w.beam('plate', (x + 1.44, y + s * (h - .15), CURB + .02), (x + .72, y + s * (h - .15), 1.1), .05, tint=GREEN)
    old, w.room = w.room, .5
    for i in range(27):
        if i not in (9, 17):
            w.b('planks', (.28, 2 * h - .1, .07), (50.0 + .15 + i * .305, y, CURB - .02), tint=(.8, .74, .68), bevel=0, solid=False, turn=True)
    w.room = old
    w.floor((8.4, 2 * h - .1), (54, y), CURB, thick=.4, kind=WOOD)
    # Plate girders and a bed of gravel for two tracks.
    y0, y1 = plan.RAILS[1] + .2, plan.RAILS[3] - .2
    for y in (y0 + .2, (y0 + y1) / 2, y1 - .2):
        w.b('plate', (8.6, .3, 1.5), (54, y, .02), tint=RUST, bevel=0)
        for i in range(7):
            w.b('plate', (.09, .5, 1.4), (50.4 + i * 1.2, y, .02), tint=RUST, bevel=0, solid=False)
        w.b('plate', (8.6, .5, .06), (54, y, .78), tint=RUST, bevel=0, solid=False)
    floors(w, box(49.8, y0 + .3, 58.2, y1 - .3), .04, 'concrete', (.62, .58, .54), thick=.5)
    sheet(w, box(50.8, y0, 57.2, y1), (0, 0, -.5), (1, 0, 0), (0, 1, 0), -Z, 'plate', RUST)


# ------------------------------------------------------------------ streets
def pavements(w):
    out = {
        'north': [box(4.9, -121, 7, -91), box(4.9, -92.8, 44, -91), box(4.9, -122.4, 45.4, -121), box(44, -121, 45.4, -91)],
        'inn': [box(-7, -122.4, -4.9, -91), box(-61, -92.8, -4.9, -91), box(-61, -122.4, -4.9, -121)],
        'south': [box(-7, -180, -4.9, -161.6), box(-57, -163, -4.9, -161.6), box(-57, -179.4, -4.9, -178)],
        'works': [box(4.9, -199, 10, -161.6), box(4.9, -165, 42, -161.6)],
        'far': [box(E1 + 1.4, -199, 61, W0 - .1)],
    }
    keep = unary_union([box(4.9, -121, 7, -91)])
    for name, r in out.items():
        yield name, unary_union(r)


def marks(w):
    """Paint on the asphalt."""
    old, w.room = w.room, .2
    for x in range(-4, 5):
        for y in (-92.6, -119.8, -164.6, -197.2):
            w.decal('zebra', .55, (x, y, .02), (0, 0, 1), up=(0, 1, 0), h=2.5)
    for y in (-97, -102, -107, -112, -170, -176, -182, -188):
        w.decal('dash', .16, (0, y, .02), (0, 0, 1), up=(0, 1, 0), h=2.2)
    for x, y, a in ((2.6, -109, 1.7), (-20, -88.4, 2.0), (30, -88.0, 1.6), (46.5, -127, 1.8), (-2.4, -186, 1.9), (2, -220, 2.2)):
        w.decal('oil', a, (x, y, .02), (0, 0, 1), up=(0, 1, 0))
    w.room = old


# ------------------------------------------------------------------ the pylons of the lift, astride Main Street
def towers(w, d):
    for n, (x, y, h) in enumerate(plan.TOWERS):
        z = h - ground.TOWN - .74                # where the rollers lie
        top, foot = 2.45, 5.75
        old, w.room = w.room, .4
        for sx in (-1, 1):
            for sy in (-1, 1):
                a, b = Vector((sx * foot, y + sy * 1.7, .3)), Vector((sx * top, y + sy * .5, z - .3))
                w.tube([a, b], [.30, .19], 8, mat='plate', tint=CREAM, cap=False)
                w.b('concrete', (1.35, 1.35, 1.1), (sx * foot, y + sy * 1.7, .35), bevel=.05)
                for k in range(3):
                    p = a.lerp(b, .06 + .08 * k)
                    w.solid((.62, .62, 2.3), (p.x, p.y, p.z + .4), 0, METAL)
            for k in range(5):
                # Struts between the two legs of one side.
                t0, t1 = .22 + .155 * k, .22 + .155 * (k + 1)
                P = lambda t, sy: Vector((sx * (foot + (top - foot) * t), y + sy * (1.7 - 1.2 * t), .3 + (z - .6) * t))
                w.beam('plate', P(t0, -1), P(t0, 1), .13, tint=CREAM)
                w.beam('plate', P(t0, -1), P(t1, 1), .10, tint=CREAM)
                w.beam('plate', P(t0, 1), P(t1, -1), .10, tint=CREAM)
        for k, wide in ((z, 6.6), (z - 7.2, 7.4)):
            w.b('plate', (wide, .55, .5), (x, y, k - .1 if k == z else k), tint=ORANGE, bevel=.03, solid=False)
        for s in (-1, 1):
            w.b('plate', (.16, 2.3, .26), (x + s * 1.15, y, z + .36), tint=ORANGE, bevel=.02, solid=False)
            for i in range(4):
                w.cyl(.16, .10, seg=10, bevel=0, m=xf((x + s * 1.15, y - .9 + i * .6, z + .54), (0, 90, 0)), mat='plate', tint=YELLOW)
        w.b('plate', (.3, 2.7, .34), (x, y, z + .55), tint=ORANGE, bevel=.03, solid=False)
        # The lowest beam carries the name of the town over the street.
        q = 8.4
        half = foot + (top - foot) * (q / z)
        for sy in (-1, 1):
            w.b('plate', (2 * half, .16, .3), (x, y + sy * (1.7 - 1.2 * q / z), q), tint=ORANGE, bevel=0, solid=False)
        name = 'stillwater' if n == 0 else 'festival'
        wide = 6.6 if n == 0 else 8.6
        hh = wide * w.atlas[name][3] / w.atlas[name][2]
        for sy in (-1, 1):
            o = y + sy * (1.7 - 1.2 * q / z + .14)
            w.b('planks', (wide + .2, .08, hh + .16), (x, o, q - .1), tint=(.5, .42, .36), bevel=0, solid=False)
            w.decal(name, wide, (x, o + sy * .05, q - .1), (0, sy, 0), h=hh)
        w.room = old


# ------------------------------------------------------------------ the railway
TRACKS = (-202.0, -207.5)


def track(w, L=6.0):
    """A piece of track with its sleepers."""
    n = 8
    for i in range(n):
        w.b('planks', (.26, 2.5, .16), (-L / 2 + (i + .5) * L / n, 0, .05), tint=(.62, .54, .48), bevel=0, solid=False, turn=True)
    for s in (-1, 1):
        w.b('steel', (L, .15, .02), (0, s * .75, .14), bevel=0, solid=False)
        w.b('steel', (L, .03, .12), (0, s * .75, .20), bevel=0, solid=False)
        w.b('steel', (L, .075, .05), (0, s * .75, .28), tint=(1.2, 1.15, 1.1), bevel=0, solid=False)


def boom(w, L=6.4, state='up'):
    """A barrier for a level crossing; its arm runs along +x."""
    w.b('plate', (.42, .42, 1.1), (0, 0, .55), tint=GREEN, bevel=0)
    m = xf((0, 0, 1.0), (0, -68 if state == 'up' else -2 if state == 'down' else 9, 0))
    old, w.space = w.space, w.space @ m
    k = 6 if state != 'broken' else 3
    for i in range(k):
        w.b('plain', (L / 6, .07, .13), ((i + .5) * L / 6, -.26, 0), tint=rgb('#b8352b') if i % 2 else rgb('#ece3cd'), bevel=0, solid=False)
    w.b('plate', (.7, .3, .34), (-.55, -.26, 0), tint=DARK, bevel=0, solid=False)
    w.space = old
    if state == 'down':
        w.solid((L, .1, .3), (L / 2, -.26, 1.05), 0, METAL, 2)


def crossbuck(w):
    """St Andrew's cross with a bell and two dead lamps."""
    w.tube([(0, 0, 0), (0, 0, 3.0)], .05, 6, mat='plate', tint=rgb('#d8d2c4'))
    for s in (-1, 1):
        w.b('plain', (1.35, .03, .17), (0, -.07 - .015 * s, 2.72), rot=(0, 32 * s, 0), tint=rgb('#ece3cd'), bevel=0, solid=False)
        w.b('plain', (.36, .035, .175), (.50 * s, -.075, 2.72 + .31), rot=(0, -32 * s, 0), tint=rgb('#b8352b'), bevel=0, solid=False)
        w.lathe([(0, 0), (.13, 0), (.13, .05), (0, .07)], 10, m=xf((s * .22, -.08, 2.15), (90, 0, 0)), mat='glass')
    w.b('plain', (.74, .06, .32), (0, -.03, 2.15), tint=BLACK, bevel=0, solid=False)
    w.lathe([(.16, 0), (.15, .06), (.10, .13), (0, .15)], 12, m=xf((0, 0, 3.0)), mat='plate', tint=rgb('#b08a4a'))
    w.solid((.2, .2, 2.4), (0, 0, 1.2), 0, METAL)


def portals(w):
    """Mouths of the railway tunnel at both ends, and of a road that is closed."""
    for s in (-1, 1):
        x = s * 71.3
        f = Face((x, -212.2), (x, -197.4)) if s < 0 else Face((x, -197.4), (x, -212.2))
        at = [abs(y - f.a.y) for y in TRACKS]
        ways = [arch(q, 4.5, 5.9, 0, 10) for q in at]
        both = unary_union(ways)
        f.sheet(w, box(0, -.4, f.len, 8.6).difference(both.union(unary_union([box(q - 2.25, -1, q + 2.25, .1) for q in at]))), 0, 'stone', WALLSTONE)
        for way in ways:
            reveal(w, f, way, -3.2, 0, 'stone', tuple(c * .7 for c in WALLSTONE), sill=False)
            f.sheet(w, way, -3.2, 'plain', BLACK)
        ring = unary_union([arch(q, 5.4, 6.4, 0, 10) for q in at]).difference(both)
        f.sheet(w, ring, .10, 'concrete', COPING)
        edges(w, f, ring, 0, .10, 'concrete', COPING)
        band(w, f, 7.7, [(0, 0), (.14, .08), (.14, .26), (.30, .40), (.30, .62), (0, .62)], 'concrete', COPING)
        for y0, y1 in ((-214, -209.75), (-205.25, -204.25), (-199.75, -196)):
            w.solid((3.4, y1 - y0, 8.6), (x + s * 1.7, (y0 + y1) / 2, 4.3), 0, STONE)
        w.solid((3.4, 16, 3.0), (x + s * 1.7, -204.75, 7.2), 0, STONE)
    y = plan.YARD[1] - .4
    f = Face((6.5, y), (-6.5, y))
    way = arch(6.5, 7.4, 5.6, 0, 12)
    f.sheet(w, box(0, -.4, 13, 7.4).difference(way), 0, 'stone', WALLSTONE)
    reveal(w, f, way, -1.6, 0, 'stone', tuple(c * .8 for c in WALLSTONE), sill=False)
    f.sheet(w, way, -1.6, 'cliff', (.6, .56, .52))
    ring = arch(6.5, 8.4, 6.1, 0, 12).difference(way)
    f.sheet(w, ring, .10, 'concrete', COPING)
    edges(w, f, ring, 0, .10, 'concrete', COPING)
    band(w, f, 6.7, CORNICE, 'concrete', COPING, turn=(True, True))
    w.solid((13, 2.4, 7.4), (0, y - 1.3, 3.6), 0, STONE)
    w.b('planks', (2.8, .1, 1.1), (0, y + .9, 2.2), tint=(.6, .5, .42), bevel=0, solid=False)
    w.decal('closed', 2.7, (0, y + .96, 2.2), (0, 1, 0))
    for s in (-1, 1):
        w.b('planks', (.12, .12, 2.8), (s * 1.2, y + .84, 1.4), tint=(.6, .5, .42), bevel=0, solid=False)
    for i, (x, yy, size) in enumerate(((-2.4, y + .5, (2.6, 2.0, 1.7)), (2.6, y + .3, (3.0, 2.2, 2.1)), (.2, y + .1, (2.2, 1.8, 1.4)))):
        w.rock(size, (x, yy, 0), 60 + i, 30 * i, detail=2)


def rails(w, d):
    for y in TRACKS:
        for i in range(24):
            x = -69 + i * 6
            d.put('track', x, y, .04 if 49 < x < 59 else 0, 0, solid=False)
    # The crossing on Main Street.
    for y0, y1 in ((-201.1, -199.4), (-202.6, -201.4), (-206.6, -202.9), (-208.1, -206.9), (-210.1, -208.4)):
        sheet(w, box(-5.6, y0, 5.6, y1), (0, 0, .27), (1, 0, 0), (0, 1, 0), Z, 'planks', (.72, .66, .6))
    curbs(w, box(-5.6, -210.1, 5.6, -199.4), .27, .3, 'planks', (.6, .54, .5))
    w.floor((11.2, 10.7), (0, -204.75), .27, kind=WOOD)
    # Patches of tar lead up to the planks.
    for y, n in ((-199.4, 1), (-210.1, -1)):
        a, b = Vector((-5.9 * n, y + 1.3 * n, -.03)), Vector((5.9 * n, y + 1.3 * n, -.03))
        quad(w, b, a, Vector((-5.6 * n, y, .265)), Vector((5.6 * n, y, .265)), 'asphalt')
        w.floor((1.3, 11.2), (0, y + .65 * n), 0, .27, -90 * n)
    for x, y, yaw, state in ((-6.4, -198.9, 0, 'up'), (6.4, -198.9, 180, 'broken'), (6.4, -210.8, 180, 'up'), (-6.4, -210.8, 0, 'down')):
        d.put(f'boom_{state}', x, y, 0, yaw)
    for x, y, yaw in ((-7.4, -198.6, 180), (7.4, -211.0, 0)):
        d.put('crossbuck', x, y, 0, yaw)
        with w.at(x, y, 0, yaw):
            w.b('plate', (1.7, .04, .50), (0, -.06, 1.45), tint=(.8, .78, .74), bevel=0, solid=False)
            w.decal('crossing', 1.62, (0, -.08, 1.45), (0, -1, 0))


def shed(w, d):
    """The goods shed south of the tracks: a dock, a roof on posts and walls of boards, wide open."""
    x0, y0, x1, y1 = 10, -229, 38, -215
    F, H = .95, 5.6
    r = box(x0, y0, x1, y1)
    dock = r.union(box(x0 + 2, y1, x1 - 2, y1 + 2.2))
    floors(w, dock, F, 'concrete', SLAB)
    curbs(w, dock, F, F + .3, 'brick', (.9, .84, .8))
    w.solid((x1 - x0, y1 - y0, F), ((x0 + x1) / 2, (y0 + y1) / 2, F / 2 - .02), 0, STONE)
    k = dict(mat='planks', tint=rgb('#b0785c'))
    wide, high = 3.4, 3.3
    holes = [(s, F, wide, high) for s in (-9, 0, 9)]
    m = ((x0 + x1) / 2, (y0 + y1) / 2)
    w.wall(x1 - x0, H, .16, (m[0], y1, 0), 0, holes, **k)
    w.wall(x1 - x0, H, .16, (m[0], y0, 0), 0, [(-9, F, wide, high)] + [(s, 2.6, 1.8, 1.2) for s in (-3, 3, 9)], **k)
    for x, h_ in ((x0, [(0, F, 3.2, 3.3)]), (x1, [(2.5, F, 2.6, 3.0)])):
        w.wall(y1 - y0, H, .16, (x, m[1], 0), 90, h_, **k)
        f = Face((x, y1), (x, y0)) if x == x0 else Face((x, y0), (x, y1))
        L = f.len
        for q in (False, True):
            f.sheet(w, Polygon([(0, H - .02), (L, H - .02), (L / 2, H + L / 2 * .42)]), -.08 if q else .08, 'planks', k['tint'], back=q)
    roof(w, (x0, y0, x1, y1), H, 'x', .42, (1.4, .8), rgb('#c9b0a0'), mat='corrugated', thick=.10)
    # The inside of the roof, and what carries it.
    for s, (a, b) in ((1, (y0, m[1])), (-1, (y1, m[1]))):
        z0, z1 = H - .02, H + (y1 - y0) / 2 * .42 - .02
        q = [(x0, a, z0), (x1, a, z0), (x1, b, z1), (x0, b, z1)]
        quad(w, *(q[::-1] if s > 0 else q), 'planks', (.7, .6, .52))
    for i in range(6):
        x = x0 + 2.33 + i * (x1 - x0 - 4.66) / 5
        for y in (y0 + 3.6, y1 - 3.6):
            w.b('planks', (.26, .26, H + 1.2 - F), (x, y, (F + H + 1.2) / 2), tint=(.75, .62, .52), bevel=0, solid=False)
            w.solid((.3, .3, H - F), (x, y, (F + H) / 2), 0, WOOD)
        w.beam('planks', (x, y0, H - .15), (x, y1, H - .15), .2, .28, tint=(.75, .62, .52))
        w.beam('planks', (x, y0 + .2, H), (x, m[1], H + 2.75), .14, .2, tint=(.75, .62, .52))
        w.beam('planks', (x, y1 - .2, H), (x, m[1], H + 2.75), .14, .2, tint=(.75, .62, .52))
    # Doors slid to the side, ramps and steps up to the dock.
    for s, on in ((-9, 1), (0, -1), (9, 1)):
        x = m[0] + s + on * 3.1
        w.b('planks', (wide, .08, high + .1), (x, y1 + .16, F + high / 2), tint=rgb('#7a4b3a'), bevel=0, solid=False, turn=True)
        w.beam('steel', (m[0] + s - 1.7, y1 + .16, F + high + .12), (x + on * 1.7, y1 + .16, F + high + .12), .06)
    for x, dx in ((x0 + 2, -1), (x1 - 2, 1)):
        steps(w, (x + dx * 1.55, y1 + 1.1, 0), (x, y1 + 1.1, F), 2.2, 5, sides_=(1, 1))
    y = m[1]
    quad(w, (x0 - 4.2, y - 1.6, 0), (x0, y - 1.6, F), (x0, y + 1.6, F), (x0 - 4.2, y + 1.6, 0), 'concrete', SLAB)
    w.floor((4.2, 3.2), (x0 - 2.1, y), .02, F, kind=STONE)
    for s in (-1, 1):
        sheet(w, Polygon([(0, 0), (4.2, 0), (4.2, F)]), (x0 - 4.2, y + s * 1.6, 0), (1, 0, 0), Z, (0, s, 0), 'brick', (.9, .84, .8))


def signalbox(w, d):
    """A room of glass on a tower of bricks: it sees every train, and everybody."""
    x0, y0, x1, y1 = -67, -217.5, -61, -212.5
    F = 3.3
    r = (x0, y0, x1, y1)
    DOOR = 1.5
    for k, f in sides(r).items():
        way = DOOR if k == 'E' else 0               # the door is at the southern end of the east side
        gap = box(.14, F, way, F + .9) if way else Polygon()
        f.sheet(w, box(0, -.3, f.len, F + .9).difference(gap), 0, 'brick', (.95, .9, .86))
        f.sheet(w, box(.12, F, f.len - .12, F + .9).difference(gap), -.14, 'planks', BOARDS, back=True)
        n = round(f.len / 1.25)
        old, w.room = w.room, .4
        for i in range(n + 1):
            u = min(max(f.len * i / n, .06), f.len - .06)
            f.box(w, 'planks', (.12, .14, 1.7), way if .5 < u < way else u, F + 1.75, -.07, (.95, .9, .8))
        f.box(w, 'planks', (f.len - way, .18, .12), (f.len + way) / 2, F + .93, -.05, (.95, .9, .8))
        f.box(w, 'planks', (f.len, .16, .22), f.len / 2, F + 2.62, -.07, (.95, .9, .8))
        if way:
            f.box(w, 'planks', (.10, .16, .98), way, F + .45, -.07, (.95, .9, .8))
        w.room = old
        for i in range(n):
            if (i * 7 + ord(k)) % 5 > 1 and f.len * i / n >= way:
                f.sheet(w, box(f.len * i / n + .06, F + .98, f.len * (i + 1) / n - .06, F + 2.5), -.06, 'glass')
        q = f.p((f.len + way) / 2, F + .47, -.07)
        w.solid((f.len - way, .14, .95) if abs(f.along.x) > .5 else (.14, f.len - way, .95), q, 0, STONE)
    inner = box(x0 + .14, y0 + .14, x1 - .14, y1 - .14)
    floors(w, inner, F, 'planks', (.8, .7, .6), thick=.3, kind=WOOD)
    sheet(w, inner, (0, 0, F + 2.72), (1, 0, 0), (0, 1, 0), -Z, 'planks', (.85, .78, .7))
    w.solid((x1 - x0, y1 - y0, F - .3), ((x0 + x1) / 2, (y0 + y1) / 2, F / 2 - .15), 0, STONE)
    roof(w, r, F + 2.75, 'hip', .5, (.8, .8), None)
    w.decal('stillwater', 2.4, (x1 + .02, y1 - 1.35, 2.80), (1, 0, 0))
    w.decal('lever', 1.25, (x0 + .16, -215.0, F + 2.35), (1, 0, 0), lift=.03)
    # Stairs along the east side to a small landing before the door. Not steeper than machines can climb.
    y, foot = y0 + .8, y1 + 1.6
    steps(w, (x1 + .7, foot, 0), (x1 + .7, y + .75, F), 1.3, 20, sides_=(1, 1))
    floors(w, box(x1 - .14, y - .85, x1 + 1.35, y + .75), F, 'planks', (.8, .7, .6), thick=.2, kind=WOOD)
    curbs(w, box(x1, y - .85, x1 + 1.35, y + .75), F, .2, 'planks', (.6, .5, .42))
    w.rail([(x1 + 1.3, foot, .1), (x1 + 1.3, y + .75, F), (x1 + 1.3, y - .8, F), (x1 + .05, y - .8, F)], 1.0, 1.7, GREEN)
    w.b('planks', (.14, .14, F), (x1 + 1.25, y - .7, F / 2), tint=(.6, .5, .42), bevel=0)


def watertower(w, x, y):
    with w.at(x, y, 0):
        for i in range(4):
            a = math.radians(45 + 90 * i)
            w.beam('plate', (2.0 * math.cos(a), 2.0 * math.sin(a), 0), (1.6 * math.cos(a), 1.6 * math.sin(a), 7.2), .22, tint=RUST)
            b = math.radians(135 + 90 * i)
            for z0, z1 in ((.4, 3.6), (3.6, 7.0)):
                w.beam('plate', (1.96 * math.cos(a), 1.96 * math.sin(a), z0), (1.8 * math.cos(b), 1.8 * math.sin(b), z1), .09, tint=RUST)
            w.solid((.4, .4, 7.2), (1.9 * math.cos(a), 1.9 * math.sin(a), 3.6), 0, METAL)
        w.lathe([(0, 7.0), (2.1, 7.2), (2.25, 7.4), (2.25, 10.4), (2.4, 10.5), (2.4, 10.62), (.3, 11.9), (0, 12.0)], 16, mat='planks', tint=rgb('#a5826a'), sharp=30)
        for z in (7.8, 9.0, 10.0):
            w.lathe([(2.27, z), (2.30, z), (2.30, z + .1), (2.27, z + .1)], 16, mat='steel', cap=False)
        w.tube([(0, 0, 7.1), (0, 0, 2.6), (.9, 0, 2.2)], .12, 8, mat='plate', tint=COPPER)
        w.round(2.3, 4.9, (0, 0, 7.1), WOOD)


def rocks(w):
    """The foot of the cliffs along both sides, and in the south."""
    r = w.rng
    for i, (x, y) in enumerate([(-73.2, y) for y in range(-94, -196, -8)] + [(73.4, y) for y in range(-126, -164, -7)] + [(x, -234.2) for x in (-66, -56, -46, -34, -22, -11, 12, 24, 36, 46)]
                               + [(-73, -84), (-73.4, -220), (-73, -228), (66, -215.5), (62, -222), (69, -224), (62.5, -230)]):
        big = r.uniform(4.2, 6.4)
        w.rock((big, big * r.uniform(1.0, 1.4), r.uniform(3.0, 5.6)), (x + r.uniform(-.5, .5), y + r.uniform(-1, 1), -.6), 400 + i, r.uniform(0, 360), detail=2, tint=tuple([r.uniform(.86, 1.06)] * 3))


# ------------------------------------------------------------------ behind the houses in the west
def gardens(w, d):
    """Walls between gardens nobody weeds any more, sheds, hay and firewood: cover for whoever comes along the lane."""
    old, w.room = w.room, .5
    r = w.rng
    for y, x0, x1 in ((-99.4, -71.0, -66.4), (-109.0, -69.5, -64.4), (-131.6, -71.0, -65.6), (-146.4, -69.8, -62.6), (-160.4, -71.0, -66.0), (-174.6, -70.5, -64.8), (-187.4, -71.0, -66.2)):
        # A wall of field stones that has lost some.
        n = max(2, round((x1 - x0) / 1.3))
        for i in range(n):
            a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
            h = r.choice((1.15, 1.2, 1.1, .75, .45)) if 0 < i < n - 1 else 1.2
            w.b('stone', (b - a + .02, .46, h + .3), ((a + b) / 2, y + r.uniform(-.04, .04), h / 2 - .15), tint=WALLSTONE, bevel=0, solid=False)
            w.solid((b - a, .46, h), ((a + b) / 2, y, h / 2), 0, STONE)
        w.rubble((x0 + x1) / 2, y - .9, .9, 4, 'stone', WALLSTONE, .34, False, False, z=0)
    for x, y, yaw, tint in ((-68.2, -103.4, 90, '#8a5a40'), (-67.8, -155.6, 84, '#6f7a66'), (-68.4, -181.4, 96, '#7a4b3a')):
        # Sheds of boards under tin.
        c = rgb(tint)
        with w.at(x, y, 0, yaw):
            w.b('planks', (2.6, 2.1, 2.1), (0, 0, 1.05), tint=c, bevel=0, solid=False, turn=True)
            for s in (-1, 1):
                sheet(w, Polygon([(-1.05, 2.1), (1.05, 2.1), (1.05, 2.5)]), (s * 1.3, 0, 0), (0, 1, 0), Z, (s, 0, 0), 'planks', c)
            quad(w, (1.3, 1.05, 2.1), (-1.3, 1.05, 2.1), (-1.3, 1.05, 2.5), (1.3, 1.05, 2.5), 'planks', c)
            w.b('corrugated', (3.0, 2.7, .05), (0, 0, 2.36), rot=(10.6, 0, 0), tint=rgb('#a8765a'), bevel=0, solid=False)
            w.b('planks', (.95, .05, 1.85), (.3, -1.07, .95), tint=tuple(q * .7 for q in c), bevel=0, solid=False, turn=True)
            w.b('plain', (.08, .06, .18), (.65, -1.12, 1.0), tint=IRON, bevel=0, solid=False)
            w.solid((2.6, 2.1, 2.4), (0, 0, 1.2), 0, WOOD)
            # Firewood against its side.
            for i in range(4):
                for j in range(5):
                    w.lathe([(0, -.42), (.11, -.42), (.11, .42), (0, .42)], 6, m=xf((1.75 + .02 * (i % 2), -.86 + j * .235 + .11 * (i % 2), .12 + i * .205), (0, 90, 0)), mat='planks', tint=BOARDS if (i + j) % 3 else WOODY, cap=False)
            w.solid((.86, 1.2, .9), (1.76, -.36, .45), 0, WOOD)
    for x, y, k in ((-69.4, -118.6, 1.0), (-68.6, -138.6, 1.15), (-69.6, -166.4, .95)):
        # Hay round a pole.
        w.lathe([(0, 0), (1.35 * k, 0), (1.5 * k, .5), (1.35 * k, 1.3), (.8 * k, 2.1), (.18, 2.7), (0, 2.75)], 12, m=xf((x, y, 0), (0, 0, x * 40)), mat='planks', tint=(1.25, 1.02, .55))
        w.tube([(x, y, 2.4), (x + .05, y, 3.4)], .05, 5, mat='planks', tint=WOODY)
        w.solid((2.2 * k, 2.2 * k, 1.9), (x, y, .95), 0, WOOD)
    w.room = old
