"""What one can walk into in the town: five shops, the ruin on the far side of the canal, and the courtyard behind Main Street
with its stairs to a roof. Heights count from the street.
"""
import math

import bpy  # Comes first: it brings mathutils.
from mathutils import Vector
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

import town_plan as plan
from build import DARK, METAL, STONE, WOOD, rgb
from hotel import edges
from kit import xf
from rooms import Z, polys, quad, sheet
from town_houses import CEIL, CEILING, CURB, GROUND, IRON, PLINTH, UPPER, WALL, WOODY, Face, arch, curbs, floors, patch, reveal, sides
from town_square import OAKEN, PINE, treads
from town_works import COPING, WALLSTONE

OPEN = 2.72                 # height of a shop's open front
BRICK = (.92, .82, .74)


def shell(w, r, ways, tint, floor, high=CEIL, ceiling=CEILING):
    """The inside of a room: floor, walls and ceiling, with a hole for every way in. ways: (front of the house, middle)."""
    old, w.room = w.room, .8
    inner = box(*r)
    floors(w, inner, CURB, *floor, thick=.4)
    sheet(w, inner, (0, 0, high), (1, 0, 0), (0, 1, 0), -Z, 'plaster', ceiling)
    holes = {k: [] for k in 'NESW'}
    walls = sides(r)
    for f, s in ways:
        hole = box(s - 1.5, CURB, s + 1.5, CURB + OPEN)
        reveal(w, f, hole, -WALL, 0, 'plaster', tint, sill=False)
        floors(w, patch(f, s - 1.5, s + 1.5, -WALL, 0), CURB, *floor, thick=.4)
        k = max(walls, key=lambda q: walls[q].out.dot(f.out))
        m = (f.p(s, 0) - walls[k].a).dot(walls[k].along)
        holes[k].append(box(m - 1.5, 0, m + 1.5, CURB + OPEN))
    for k, f in walls.items():
        f.sheet(w, box(0, CURB, f.len, high).difference(unary_union(holes[k] or [Polygon()])), 0, 'plaster', tint, back=True)
        # A skirting board.
        for q in polys(box(0, 0, f.len, .5).difference(unary_union(holes[k] or [Polygon()]))):
            a, _, b, _ = q.bounds
            quad(w, f.p(b, CURB, -.02), f.p(a, CURB, -.02), f.p(a, CURB + .14, -.02), f.p(b, CURB + .14, -.02), 'planks', WOODY)
            quad(w, f.p(b, CURB + .14, -.02), f.p(a, CURB + .14, -.02), f.p(a, CURB + .14, 0), f.p(b, CURB + .14, 0), 'planks', WOODY)
    w.room = old


def hang(d, x, y, colour='#ffc98a', power=6.0, z=CEIL):
    """A lamp under the ceiling: in the shops somebody has left the light on."""
    d.put('lamp_globe', x, y, z, solid=False)
    d.lamp(x, y, z - .85, colour, power * 2, 8)


def inside(w, d, h, bays):
    """Furnishes the shop in a house. bays: (front, kind, name, middle) of what its ground floor opens to."""
    ways = [q for q in bays if q[1] == 'open']
    SHOPS[ways[0][2]](w, d, h.room, [(f, s) for f, _, _, s in ways])


# ------------------------------------------------------------------ shops
def bakery(w, d, r, ways):
    x0, y0, x1, y1 = r
    shell(w, r, ways, rgb('#e8cfa0'), ('glaze', rgb('#d9c7a6')))
    # The oven: a wall of bricks with a mouth. Something in it still glows.
    f = Face((x0 + 2.5, y0 + 1.25), (x0, y0 + 1.25))
    way = arch(1.25, 1.1, .72, .95, 6)
    f.sheet(w, box(0, 0, 2.5, CEIL).difference(way), 0, 'brick', BRICK)
    Face((x0 + 2.5, y0), (x0 + 2.5, y0 + 1.25)).sheet(w, box(0, 0, 1.25, CEIL), 0, 'brick', BRICK)
    reveal(w, f, way, -1.0, 0, 'brick', tuple(c * .7 for c in BRICK))
    f.sheet(w, way, -1.0, 'plain', rgb('#15110e'))
    ring = arch(1.25, 1.5, 1.0, .85, 6).difference(way.union(box(.7, 0, 1.8, .94)))
    f.sheet(w, ring, .05, 'stone', PLINTH)
    edges(w, f, ring, 0, .05, 'stone', PLINTH)
    d.fire(x0 + 1.25, y0 + .70, .97, .6)
    w.solid((2.5, 1.25, CEIL), (x0 + 1.25, y0 + .62, CEIL / 2), 0, STONE)
    w.b('planks', (.04, 2.2, .03), (x0 + 2.75, y0 + .9, 1.15), rot=(62, 0, 0), tint=PINE, bevel=0, solid=False)
    for i in range(3):
        d.put('bar', x0 + 2.75 + i * 1.02, y0 + 2.9, CURB, 180, '#8a5a34')
    d.put('bread_rack', x0 + 4.2, y0 + .26, CURB, 180)
    d.wall('bread_rack', 'E', x1, y0 + 5.0, CURB)
    d.wall('sideboard', 'W', x0, y1 - 1.7, CURB)
    d.put('sandbags_low', x1 - .90, y0 + .40, CURB, 0, '#e6dcc6')
    d.search('fridge', 'W', x0, y0 + 2.6, CURB)
    d.case(x1 - 1.6, y0 + 1.1, CURB, 12, name='YESTERDAY\'S BREAD')
    d.put('table_cafe', x0 + 1.4, y1 - 3.0, CURB, 20)
    d.put('dining_chair', x0 + 1.5, y1 - 2.3, CURB, 172)
    hang(d, x0 + 3.0, y1 - 2.2)
    hang(d, x0 + 4.6, y0 + 1.6)


def shoes(w, d, r, ways):
    x0, y0, x1, y1 = r
    shell(w, r, ways, rgb('#b9c4ae'), ('planks', PINE))
    for i, x in enumerate((x0 + 1.8, x0 + 4.2)):
        d.put(f'shoe_rack{i}', x, y1 - .20, CURB, 0)
        d.put(f'shoe_rack{2 - i}', x, y0 + .20, CURB, 180)
    d.put('shoe_rack1', x1 - .20, y0 + 1.8, CURB, -90)
    d.put('survivor', x0 + 3.0, (y0 + y1) / 2 - .3, CURB, 110)
    d.put('pouf', x0 + 4.1, y0 + 2.5, CURB, 30)
    d.put('pouf', x0 + 4.1, y1 - 1.9, CURB, 65)
    d.put('rug_flat', x0 + 3.1, (y0 + y1) / 2 - .3, CURB + .005, 90, '#7c3a34', solid=False)
    d.search('locker', 'E', x1, y1 - 1.7, CURB)
    d.case(x1 - .9, y0 + .75 + 2.6, CURB, 84, name='LEFT SHOES ONLY')
    hang(d, x0 + 3.0, (y0 + y1) / 2 - .3, '#ffe0b0', 7)
    hang(d, x1 - 1.3, y0 + 3.2, '#ffe0b0', 4)


def police(w, d, r, ways):
    x0, y0, x1, y1 = r
    shell(w, r, ways, rgb('#a9bcc4'), ('glaze', rgb('#8f9a94')))
    # The only prisoner. She did not talk.
    cx, cy = x0 + 3.0, y0 + 3.0
    for i in range(3):
        d.put('grille', x0 + .5 + i, cy, CURB, 0)
        if i != 1:
            d.put('grille', cx, y0 + .5 + i, CURB, 90)
    d.put('grille', cx + .46, y0 + 1.90, CURB, 18)          # the door of the cell stands open
    d.put('mattress', x0 + .55, y0 + 1.5, CURB, 3, '#7d8a78')
    d.put('cow', x0 + 1.55, y0 + 1.75, CURB, 200, '#5f6f8c')
    for k in range(6):
        w.b('plain', (1.6, .01, .012), (x0 + 1.6, y0 + .01, 1.0 + k * .25), tint=DARK, bevel=0, solid=False)
    d.put('desk', x0 + 4.3, y1 - 3.5, CURB, 180)
    d.put('school_chair', x0 + 4.4, y1 - 4.4, CURB, 20)
    d.put('papers0', x0 + 4.1, y1 - 3.45, CURB + .79, 12)
    d.put('bench', x0 + .32, y1 - 1.8, CURB, 90, '#5f4632')
    d.search('safe', 'E', x1, y0 + .9, CURB)
    d.search('locker', 'E', x1, y0 + 2.5, CURB)
    d.search('locker', 'S', y0, x1 - 1.9, CURB)
    d.case(x1 - .55, y0 + 4.2, CURB, 90, name='EVIDENCE')
    d.wall('locker_open', 'W', x0, y0 + 4.0, CURB)
    hang(d, x0 + 4.4, y1 - 3.0, '#d8ecff', 6)
    hang(d, x0 + 4.9, y0 + 1.8, '#d8ecff', 4)
    hang(d, x0 + 1.5, y0 + 1.2, '#d8ecff', 3)
    w.decal('clock', .55, (x1 - .02, y1 - 2.8, 2.5), (-1, 0, 0))
    w.decal('cow', .62, (x0 + .02, y1 - 3.3, 1.75), (1, 0, 0))
    w.decal('danger', .8, (x0 + .02, y1 - 2.4, 1.8), (1, 0, 0))


def cafe(w, d, r, ways):
    x0, y0, x1, y1 = r
    shell(w, r, ways, rgb('#c98a6a'), ('parquet', (.95, .86, .74)))
    n = 6
    for i in range(n):
        d.put('bar', x0 + 1.75, y0 + 2.6 + i * 1.0, CURB, 90)
    for i in range(4):
        d.put('bar_stool', x0 + 2.65 + (i % 2) * .08, y0 + 2.8 + i * 1.35, CURB, 40 * i, '#8c3a35')
    d.put('bottles', x0, y0 + 5.2, CURB, 90)
    d.search('fridge', 'W', x0, y0 + 2.2, CURB)
    d.wall('sideboard', 'W', x0, y0 + 8.4, CURB)
    d.put('piano', x1 - 1.1, y0 + .9, CURB, 180)
    # Two along the wall and one in the corner, with an aisle between them and the stools that is wide enough for a robot.
    for i, (x, y) in enumerate(((5.45, 3.5), (5.45, 5.9), (2.0, 9.6))):
        d.put('table_cafe', x0 + x, y0 + y, CURB, 30 * i, '#e6dcc6')
        for s in (-1, 1):
            u, v = (.06 * s, .66 * s) if i < 2 else (.66 * s, .08)
            d.put('dining_chair', x0 + x + u, y0 + y + v, CURB, (90 + s * 90 if i < 2 else s * 90) + 8 * i, '#4f6f56')
    d.put('plant_broad', x0 + .8, y1 - .8, CURB, 0)
    for y, k in ((y0 + 3.4, 0), (y0 + 6.2, 1)):
        d.put(f'painting{k}', x1 - .015, y, CURB + 1.95, -90)
    d.case(x0 + .75, y0 + .8, CURB, 90, name='LOST UMBRELLAS')
    for y in (2.4, 5.6, 8.8):
        hang(d, x0 + 3.2, y0 + y, '#ffb070', 5)
    # Tables under the arcade.
    for i, (x, y, a) in enumerate(((-8.6, -168.6, 0), (-8.4, -171.8, 40), (-13.4, -164.6, 20))):
        d.put('garden_table', x, y, CURB, a, '#ece3cd')
        d.put('garden_chair', x + .1, y + .75, CURB, 4 + a, '#4f6f56')
        d.put('garden_chair', x - .1, y - .75, CURB, 176 + a, '#4f6f56')


def toys(w, d, r, ways):
    x0, y0, x1, y1 = r
    shell(w, r, ways, rgb('#e9c98a'), ('planks', rgb('#c9b48f')))
    for i in range(2):
        d.put(f'toy_rack{i}', x0 + 3.3 + i * 2.4, y1 - .22, CURB, 0)
        d.put(f'toy_rack{2 - i}', x0 + 2.2 + i * 2.4, y0 + .22, CURB, 180)
    d.put('duck', x0 + 4.4, y0 + 2.95, CURB, -62)
    d.put('big_robot', x0 + 1.1, y0 + 1.5, CURB, -76, '#c8443c')
    d.put('cubes', x0 + 2.9, y0 + 1.6, CURB, 8)
    d.put('bar', x1 - 1.2, y1 - 1.15, CURB, 90, '#5f8f86')
    railway(w, x0 + 2.5, y0 + 3.9)
    hang(d, x0 + 2.4, y0 + 3.2, '#ffd9a0', 6)
    hang(d, x0 + 5.0, y0 + 3.4, '#ffd9a0', 6)
    d.case(x1 - .55, y1 - 1.35, CURB, 90, name='TOY CHEST')
    d.search('locker', 'E', x1, y0 + 1.6, CURB)


def railway(w, x, y):
    """A toy train on its ring. It stops for you."""
    R = .95
    for q in (R - .05, R + .05):
        w.torus(q, .008, 28, 3, m=xf((x, y, CURB + .03)), mat='steel')
    for i in range(20):
        a = 18 * i
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        w.b('planks', (.17, .035, .02), (x + R * c, y + R * s, CURB + .012), a, tint=OAKEN, bevel=0, solid=False)
    for i, (tint, h) in enumerate((('#2f4f46', .15), ('#8c3a35', .13), ('#8c3a35', .13), ('#c9913a', .08))):
        a = 200 - 17 * i
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        w.b('plain', (.10, .24, h), (x + R * c, y + R * s, CURB + .06 + h / 2), a, tint=rgb(tint), bevel=0, solid=False)
        if not i:
            w.lathe([(0, 0), (.02, 0), (.02, .07), (.035, .12), (0, .12)], 8, m=xf((x + R * math.cos(math.radians(a + 4)), y + R * math.sin(math.radians(a + 4)), CURB + .21)), mat='plain', tint=IRON)


SHOPS = {'bakery': bakery, 'shoes': shoes, 'police': police, 'cafe': cafe, 'toys': toys}


# ------------------------------------------------------------------ the ruin
def ruin(w, d):
    """Half a house. Its stairs still lead up to a room without a roof."""
    x0, y0, x1, y1 = plan.RUIN
    F, H = 4.0, 7.4
    k = dict(mat='stone', tint=WALLSTONE)
    old, w.room = w.room, .9
    floors(w, box(x0, y0, x1, y1), CURB, 'concrete', (.72, .68, .62), thick=.4)
    m = (y0 + y1) / 2
    holes = [(-2.7, 1.0, 1.1, 1.65), (-.1, CURB, 1.5, 2.5), (2.6, .6, 1.4, 2.2), (-2.5, F + .8, 1.05, 1.65), (.4, F + .8, 1.05, 1.65)]
    # Wall from the street, seen from the canal: its southern half still stands.
    w.wall(y1 - y0, H, .42, (x0 + .21, m, 0), 90, holes, top=lambda u: H - .4 if u < -2.0 else F + 2.2 - (u + 2.0) * 1.05 if u < 1.5 else 2.2 - (u - 1.5) * .35, jag=.3, grid=.8, **k)
    w.wall(y1 - y0, H, .42, (x1 - .21, m, 0), 90, [(1.0, F + .7, 1.05, 1.65)], top=lambda u: H - .9 - .5 * abs(u - .5), jag=.35, grid=.9, **k)
    for y, s in ((y0 + .16, 1), (y1 - .16, -1)):
        w.wall(x1 - x0 - .84, H, .32, ((x0 + x1) / 2, y, 0), 0, [], top=(lambda u: H - .7 - .22 * (u + 4)) if s > 0 else (lambda u: 1.6 + max(0, u + .5) * 1.25), jag=.35, grid=.9, mat='plaster', tint=rgb('#c9b38a'))
    # The upper floor, broken off along a jagged line.
    edge = [(x0 + 1.6, y0 + 1.75), (x0 + 2.0, y0 + 3.0), (x0 + 3.4, y0 + 3.5), (x0 + 3.1, y0 + 4.6), (x0 + 4.6, y0 + 5.3), (x0 + 4.4, y0 + 6.7), (x0 + 5.4, y0 + 7.4), (x0 + 5.1, y1 - .32)]
    up = Polygon(edge + [(x1 - .42, y1 - .32), (x1 - .42, y0 + .32), (x0 + 7.6, y0 + .32), (x0 + 7.6, y0 + 1.75)])
    sheet(w, up, (0, 0, F), (1, 0, 0), (0, 1, 0), Z, 'planks', (.80, .70, .60))
    sheet(w, up, (0, 0, F - .28), (1, 0, 0), (0, 1, 0), -Z, 'planks', (.6, .52, .45))
    c = list(up.exterior.coords)
    for a, b in zip(c, c[1:]):
        quad(w, (*a, F - .28), (*b, F - .28), (*b, F), (*a, F), 'planks', (.55, .47, .4))
    for q in (box(x0 + 1.7, y0 + 1.75, x0 + 7.6, y0 + 2.95), box(x0 + 2.0, y0 + 2.95, x1 - .42, y0 + 3.5), box(x0 + 3.3, y0 + 3.5, x1 - .42, y0 + 5.2), box(x0 + 4.5, y0 + 5.2, x1 - .42, y1 - .32), box(x0 + 7.6, y0 + .32, x1 - .42, y0 + 2.95)):
        a, b, e, f = q.bounds
        w.floor((e - a, f - b), ((a + e) / 2, (b + f) / 2), F, thick=.28, kind=WOOD)
    for i in range(4):
        y = y0 + 3.4 + i * 1.6
        w.b('planks', (x1 - x0 - 1.0 - i * 1.1, .18, .24), ((x0 + x1) / 2 + .3 + i * .55, y, F - .40), tint=(.6, .5, .42), bevel=0, solid=False)
    for x, y in ((x0 + 3.4, y0 + 3.3), (x0 + 4.9, y1 - 2.3)):
        w.b('planks', (.22, .22, F - .5), (x, y, (F - .4) / 2), tint=(.6, .5, .42), bevel=0)
    treads(w, (x0 + 1.9, y0 + 1.03, CURB), (x0 + 7.6, y0 + 1.03, F), 1.35, 20, rails=(1, 0), tint=(.78, .68, .58))
    # What fell, and who stayed.
    w.rubble(x0 + 2.2, y1 - 2.4, 2.4, 26, 'stone', WALLSTONE, .8, False, .5, CURB)
    w.rubble(x0 - .3, y1 - 1.6, 1.3, 9, 'stone', WALLSTONE, .55, False, 0, CURB)
    for i, (x, y, a, q) in enumerate(((x0 + 2.6, y1 - 3.4, 30, 20), (x0 + 3.6, y1 - 2.0, -24, 28), (x0 + 1.4, y1 - 2.6, 75, 14))):
        L = 3.4 - i * .5
        r = math.radians(a)
        v = Vector((math.cos(r), math.sin(r), 0)) * L / 2
        w.beam('planks', Vector((x, y, .55)) - v, Vector((x, y, .55 + L * math.tan(math.radians(q)) / 2)) + v, .18, .2, tint=(.55, .46, .38))
    d.put('cow', x1 - 1.9, y1 - 1.7, F, 148, '#8a5a86')
    d.put('sofa_long', x1 - 2.2, y0 + 5.0, F, 262, '#7c3a34')
    d.put('scrap', x0 + 6.0, y0 + 4.6, CURB, 40)
    d.put('fireplace', x1 - .43, y0 + 3.4, F, -90)
    d.case(x1 - .82, y0 + .95, F, 90, name='FAMILY SILVER')
    d.case(x1 - 1.2, y1 - 1.2, CURB, 20, name='OLD CLOCKS')
    w.room = old


# ------------------------------------------------------------------ the courtyard
def courtyard(w, d):
    x0, y0, x1, y1 = 18, -111, 36, -102
    old = w.room
    w.room = .8
    # An iron stair climbs the back of the house with the flat roof.
    top = GROUND + 2 * UPPER + .30
    zs = [0, top / 3, top * 2 / 3, top]
    a, b, wide, land = 19.5, 25.1, 1.3, 1.4
    k = dict(tint=(.62, .66, .62), kind=METAL, mat='plate', iron=IRON)
    # The two rows lie where the machines can follow: their squares are a metre wide, with the middle at the half.
    rows = [y0 + .7, y0 + 2.3]
    for i, (z0, z1) in enumerate(zip(zs, zs[1:])):
        y = rows[1 - i % 2]
        p, q = ((a, y, z0), (b, y, z1)) if i % 2 == 0 else ((b, y, z0), (a, y, z1))
        treads(w, p, q, wide, 18, **k)
        # A landing at its head, across both flights; the last one leads onto the roof.
        x, out = (b, b + land) if i % 2 == 0 else (a, a - land)
        y2 = rows[1] + wide / 2
        g = box(min(x, out), y0, max(x, out), y2)
        floors(w, g, z1, 'plate', k['tint'], thick=.12, kind=METAL)
        sheet(w, g, (0, 0, z1 - .10), (1, 0, 0), (0, 1, 0), -Z, 'plate', k['tint'])
        curbs(w, g, z1, .10, 'plate', k['tint'])
        w.rail([(out, y0 + .05, z1), (out, y2 - .04, z1), (x, y2 - .04, z1)], 1.0, 1.4, IRON)
        if i == 2:
            w.rail([(x, rows[0] + wide / 2, z1), (x, y0 + .05, z1)], 1.0, 1.4, IRON)
        w.b('plate', (.10, .10, z1), (out, y2 - .05, z1 / 2), tint=k['tint'], bevel=0, solid=False)
        w.solid((.14, .14, z1), (out, y2 - .05, z1 / 2), 0, METAL)
    # The well.
    x, y = 31.6, -106.6
    w.lathe([(1.0, 0), (1.0, .82), (1.08, .84), (1.08, .98), (.76, .98), (.76, .30)], 16, m=xf((x, y, 0)), mat='stone', tint=WALLSTONE, cap=False, sharp=30)
    w.lathe([(.78, .34), (0, .34)], 16, m=xf((x, y, 0)), mat='plain', tint=rgb('#141817'), cap=False)
    w.round(1.04, .98, (x, y, 0), STONE)
    for s in (-1, 1):
        w.b('planks', (.14, .14, 2.3), (x + s * .92, y, 1.15), tint=OAKEN, bevel=0)
        for q in (-1, 1):
            quad(w, *[(x + u * 1.3, y + q * v, z) for u, v, z in ((-1, .85, 2.02), (1, .85, 2.02), (1, 0, 2.62), (-1, 0, 2.62))][::q], 'tiles', (.95, .9, .85))
            quad(w, *[(x + u * 1.3, y + q * v, z - .03) for u, v, z in ((-1, .85, 2.02), (1, .85, 2.02), (1, 0, 2.62), (-1, 0, 2.62))][::-q], 'planks', OAKEN)
    w.cyl(.09, 1.7, seg=8, bevel=0, m=xf((x, y, 1.85), (0, 90, 0)), mat='planks', tint=OAKEN)
    w.rope((x, y, 1.80), (x, y, 1.15), 0, .014, 2)
    w.lathe([(.12, 0), (.16, .26)], 9, m=xf((x, y, .92)), mat='steel', cap=False)
    # Washing that nobody took in.
    r = w.rng
    for p, q, n in (((27.3, -103.0, 4.6), (35.6, -103.6, 4.4), 9), ((29.5, -110.7, 5.6), (30.6, -102.3, 5.3), 8), ((18.3, -104.6, 6.2), (26.9, -103.8, 5.9), 8)):
        washing(w, p, q, n, r)
    d.put('table_cafe', 20.6, -103.6, 0, 10, '#ece3cd')
    d.put('dining_chair', 21.4, -103.7, 0, -84, '#9c3f33')
    d.put('dining_chair', 19.7, -103.4, 0, 70, '#9c3f33')
    d.put('tub', 26.0, -102.8, 0, 0)
    d.put('tub', 34.9, -109.6, 0, 50)
    d.put('bicycle', 34.2, -110.85, 0, 180, '#4a6c86', solid=False)
    d.case(28.2, -110.3, 0, 4, name='GARDEN TOOLS')
    # A gate to the quay, between two houses.
    x0, x1, y0, y1 = 43.6, 44.0, -109.0, -102.0
    f, g = Face((x1, y0), (x1, y1)), Face((x0, y1), (x0, y0))
    way = arch(3.5, 2.6, 3.0, 0)
    for q in (f, g):
        q.sheet(w, box(0, 0, 7, 3.9).difference(way), 0, 'stone', WALLSTONE)
        ring = arch(3.5, 3.2, 3.3, 0).difference(way)
        q.sheet(w, ring, .05, 'concrete', COPING)
        edges(w, q, ring, 0, .05, 'concrete', COPING)
    reveal(w, f, way, -.4, 0, 'stone', WALLSTONE, sill=False)
    w.b('concrete', (.62, 7, .14), ((x0 + x1) / 2, (y0 + y1) / 2, 3.96), tint=COPING, bevel=0, solid=False)
    for a, b in ((y0, y0 + 2.2), (y1 - 2.2, y1)):
        w.solid((.4, b - a, 3.9), ((x0 + x1) / 2, (a + b) / 2, 1.95), 0, STONE)
    w.solid((.4, 2.6, .9), ((x0 + x1) / 2, (y0 + y1) / 2, 3.45), 0, STONE)
    w.room = old


def washing(w, a, b, n, r):
    a, b = Vector(a), Vector(b)
    w.rope(a, b, .35, .008, 8, sides=3, tint=rgb('#d8d2c4'))
    along = (b - a).normalized()
    for i in range(n):
        t = (i + .5) / n
        p = a.lerp(b, t) - Z * .35 * 4 * t * (1 - t)
        kind = r.choice('ssht')
        c = rgb(r.choice(('#ece3cd', '#ece3cd', '#c8d6d8', '#c8443c', '#4a6c86', '#d8b13a', '#d9849a')))
        W, H = {'s': (.95, 1.05), 'h': (.62, .66), 't': (.34, .60)}[kind]
        e = along * W / 2
        q = [p - e - Z * H, p + e - Z * (H - .05), p + e, p - e]
        faces = [q]
        if kind == 'h':
            # A shirt has sleeves.
            for s in (-1, 1):
                faces.append([p + e * s * .9 - Z * .02, p + e * s * .9 - Z * .20, p + e * s * 1.55 - Z * .46, p + e * s * 1.75 - Z * .30])
        for v in faces:
            w.flat(v, [(0, 1, 2, 3), (3, 2, 1, 0)], [(0, 0)] * 4, 'plain', c, lit=False)
