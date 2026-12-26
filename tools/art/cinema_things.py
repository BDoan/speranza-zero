"""Pieces made for the cinema LUX: its seats and curtains, the projector and its reels, the popcorn machine, the star's
mirror, and what is left of three films behind the screen. The same rules as in furnish.py: the front looks to -y, wall
pieces have the wall at y = 0, hanging things have the ceiling at z = 0, the floor is z = 0.

`lamp` never goes out, `mains` burns while the house is lit, which it is not as long as the film runs."""
import math
import random

import bpy  # noqa: F401  Comes first: it brings bmesh and mathutils.
from mathutils import Vector, noise as mnoise

from build import METAL, WOOD, rgb
from furnish import BRASS, COPPER, CREAM, IVORY, LACQUER, LINEN, OLDBRASS, PETROL, SOOT, STEEL, WALNUT, WINE, R, T, bx, picture, piece, shell, sheet
from hotel_inside import pic

PLUSH, VELVET, GOLD, BULB, MILK = map(rgb, ('#a03039', '#8c2831', '#d2a44a', '#ffd9a0', '#ffe9c8'))
CORN, BUTTER, ROSE, NIGHT, TIN = map(rgb, ('#f3e6bf', '#ead38c', '#d98a92', '#22315e', '#c3c9cb'))
SEAT = .56          # from one seat to the next


# ------------------------------------------------------------------ the hall
@piece
def seats(w, n=4, tint=PLUSH, without=(), down=(), solid=True):
    """n seats in a row, folded up, 1 m high. without: those that are gone; down: those that no longer spring back."""
    wide = n * SEAT
    for i in range(n + 1):
        x = -wide / 2 + i * SEAT
        if {i - 1, i} <= {*without, -1, n}:
            continue
        bx(w, 'iron', (.045, .34, .60), (x, .02, .29), LACQUER, 0)
        bx(w, 'wood', (.066, .38, .035), (x, -.05, .605), WALNUT, 0)
    back = [(-.245, 0), (.245, 0), (.245, .47), (.17, .59), (-.17, .59), (-.245, .47)]
    for i in range(n):
        if i in without:
            continue
        x = -wide / 2 + (i + .5) * SEAT
        m = T(x, .16, .42) @ R(-8, 'X')
        w.prism(back, .085, .022, 1, m, 'Y', mat='cloth', tint=tint, sharp=70)
        w.prism([(a * 1.03, b * 1.015 - .004) for a, b in back], .018, 0, 1, m @ T(0, .05, 0), 'Y', mat='wood', tint=WALNUT)
        if i in down:
            bx(w, 'cloth', (.47, .44, .11), (x, -.10, .43), tint, .03, (3, 0, 0))
        else:
            bx(w, 'cloth', (.47, .10, .40), (x, .02, .56), tint, .03, (-13, 0, 0))
            bx(w, 'wood', (.43, .014, .36), (x, -.045, .555), WALNUT, 0, (-13, 0, 0))
    if solid:
        w.solid((wide, .46, 1.0), (0, .04, .5), 0, WOOD)


@piece
def seat_heap(w, seed=1, n=6, wide=1.5):
    """Seats that somebody has torn out and thrown together to have more room."""
    r = random.Random(seed)
    for i in range(n):
        a = math.tau * i / n + r.uniform(-.3, .3)
        old, w.space = w.space, w.space @ T(math.cos(a) * wide * r.uniform(.25, .6), math.sin(a) * wide * r.uniform(.25, .5), r.uniform(.02, .14) + .42 * (i % 2)) \
            @ R(math.degrees(a) + r.uniform(-50, 50), 'Z') @ R(r.choice((88, -86, 62, 118)), 'X') @ R(r.uniform(-14, 14), 'Y') @ T(0, 0, -.42)
        seats(w, 2, down=(0,) if i % 3 == 0 else (), solid=False)
        w.space = old
    w.solid((wide * 1.45, wide * 1.25, .95), (0, 0, .47), 0, WOOD)


@piece
def curtain(w, side=1, W=1.62, H=7.4, tint=VELVET, seed=0):
    """Velvet that hangs open beside the screen, held by a cord. Wall piece; side: on which end the screen is, 1 for +x."""
    off = random.Random(seed).uniform(0, 9)

    def f(u, v):
        z = H * v
        tie = math.exp(-((z - 2.1) / 1.25) ** 2)
        x = -W / 2 + W * u * (1 - .52 * tie) + .10 * math.sin(v * 9 + off) * u * (1 - tie)
        return side * x, -.20 - .085 * math.sin(u * 34 + off) * (1 - .45 * tie) - .04 * math.sin(u * 11), z + (.05 * math.sin(u * 9 + off) if v == 0 else 0)
    sheet(w, 30, 9, f if side > 0 else lambda u, v: f(1 - u, v), 'cloth', tint, sharp=85)
    a, e = W * .48, -side * W / 2
    w.tube([(e, -.02, 2.25), (e + side * .05, -.34, 2.14), (e + side * a * .6, -.38, 2.06), (e + side * a, -.24, 2.10)], .035, 6, mat='metal', tint=BRASS)
    w.lathe([(.02, 0), (.05, -.05), (.04, -.10), (.065, -.38), (0, -.38)], 8, m=T(e + side * a * .55, -.40, 2.02), mat='metal', tint=BRASS)


@piece
def pelmet(w, W=14.6, n=8, tint=VELVET):
    """What hides the rail of the curtain: a row of swags with fringe. It hangs from z = 0, the wall is y = 0."""
    L = W / n
    bx(w, 'metal', (W + .1, .26, .10), (0, -.13, -.05), BRASS, 0)
    for i in range(n):
        x0 = -W / 2 + i * L
        low = lambda u: .42 + .72 * math.sin(math.pi * u) ** .8

        def f(u, v):
            d = low(u) * v
            return x0 + L * (.5 + (u - .5) * (1 + .05 * math.sin(v * 3))), -.12 - .16 * math.sin(math.pi * v) * math.sin(math.pi * u) - .035 * math.sin(v * 17) * math.sin(math.pi * u), -.08 - d
        sheet(w, 10, 8, lambda u, v: f(1 - u, v), 'cloth', tint, sharp=85)
        w.tube([Vector(f(k / 8, 1)) + Vector((0, -.012, -.02)) for k in range(9)], .035, 4, mat='metal', tint=BRASS, cap=False)
        if i:
            sheet(w, 4, 3, lambda u, v: (x0 + (.5 - u) * (.20 + .16 * v), -.20 - .05 * math.sin(u * 13), -.06 - (1.05 - .3 * abs(u - .5)) * v), 'cloth', tuple(c * .85 for c in tint), sharp=85)


@piece
def sconce(w, mat='lamp', tint=BULB):
    """A fan of brass and glass on the wall. Its middle is z = 0."""
    bx(w, 'metal', (.13, .05, .70), (0, -.025, -.02), BRASS, 0)
    for i in range(5):
        a = (i - 2) * 17
        m = T(0, -.05 - .03 * (2 - abs(i - 2)), -.26) @ R(a, 'Y')
        bx(w, mat, (.115, .03, .56 - .05 * abs(i - 2)), (0, 0, .30), tint, 0, m=m)
        bx(w, 'metal', (.012, .05, .60 - .05 * abs(i - 2)), (.062, 0, .30), BRASS, 0, m=m)
    w.lathe([(0, -.34), (.05, -.30), (.11, -.18), (.13, -.14), (0, -.14)], 10, m=T(0, -.09, 0), mat='metal', tint=BRASS)


@piece
def rings(w):
    """The lamp of the lobby: three rings of brass with rods of glass. The ceiling is z = 0."""
    for r, z, n, h in ((1.05, -.95, 30, .34), (.74, -1.22, 22, .32), (.42, -1.48, 13, .30)):
        shell(w, [(r - .03, z), (r + .03, z), (r + .03, z + .10), (r - .03, z + .10)], 24, None, True, mat='metal', tint=BRASS)
        for i in range(n):
            a = math.tau * i / n
            bx(w, 'lamp', (.05, .05, h), (r * math.cos(a), r * math.sin(a), z - h / 2), BULB, 0, (0, 0, math.degrees(a)))
    for i in range(3):
        a = math.tau * i / 3
        w.tube([(1.05 * math.cos(a), 1.05 * math.sin(a), -.86), (.42 * math.cos(a), .42 * math.sin(a), -1.40)], .012, 4, mat='metal', tint=BRASS, cap=False)
        w.tube([(1.05 * math.cos(a), 1.05 * math.sin(a), -.86), (.10 * math.cos(a), .10 * math.sin(a), 0)], .012, 4, mat='metal', tint=BRASS, cap=False)


@piece
def globe(w):
    """A ball of milky glass on a foot of brass."""
    w.lathe([(.12, 0), (.12, .03), (.04, .06), (.03, .22), (.08, .27), (0, .27)], 10, mat='metal', tint=BRASS)
    w.ball(.19, 12, 8, m=T(0, 0, .44), mat='lamp', tint=BULB)


@piece
def way_out(w):
    """The sign over the way out. Wall piece, its middle is z = 0."""
    bx(w, 'plain', (1.02, .10, .36), (0, -.05, 0), SOOT, 0)
    pic(w, 'exit', (-.48, -.102, -.155), (.48, -.102, -.155), (.48, -.102, .155), (-.48, -.102, .155))
    for z in (-.20, .20):
        bx(w, 'lamp', (.98, .06, .035), (0, -.06, z), rgb('#5dff9c'), 0)


@piece
def door_leaf(w, W=1.16, H=2.42, tint=WINE, turn=0):
    """One leaf of a door with a round window, hinged at x = 0, reaching to +x. turn: how far it stands open."""
    old, w.space = w.space, w.space @ R(turn, 'Z')
    bx(w, 'paint', (W, .05, H), (W / 2, 0, H / 2 + .01), tint, 0)
    for s in (-1, 1):
        m = T(W * .56, s * .025, 1.60) @ R(90 * -s, 'X')
        w.lathe([(.25, 0), (.25, .022), (.20, .022)], 14, m=m, mat='metal', tint=BRASS, cap=False)
        w.lathe([(.205, .006), (0, .006)], 14, m=m, mat='iron', tint=rgb('#2c3838'), cap=False)
        bx(w, 'metal', (W - .14, .012, .30), (W / 2, s * .030, .20), BRASS, 0)
        bx(w, 'metal', (.05, .05, .62), (W - .13, s * .055, 1.12), BRASS, 0)
    w.solid((W, .08, H), (W / 2, 0, H / 2), 0, WOOD)
    w.space = old


# ------------------------------------------------------------------ the booth
@piece
def reel(w, r=.30, full=.7):
    """A reel of film; its axis is x and goes through the origin. The game turns it."""
    turn = R(90, 'Y')
    w.lathe([(0, -.022), (r * full, -.022), (r * full, .022), (0, .022)], 20, m=turn, mat='leather', tint=rgb('#2b211d'))
    w.lathe([(0, -.05), (.045, -.05), (.045, .05), (0, .05)], 8, m=turn, mat='metal', tint=STEEL)
    for s in (-1, 1):
        shell(w, [(r - .022, s * .028 - .005), (r, s * .028 - .005), (r, s * .028 + .005), (r - .022, s * .028 + .005)], 20, turn, True, mat='metal', tint=TIN)
        for i in range(3):
            bx(w, 'metal', (.008, .05, 2 * r - .03), (s * .028, 0, 0), TIN, 0, (60 * i + 10, 0, 0))


@piece
def projector(w, tint=PETROL, lit=True):
    """A projector for 35 mm film. It looks to -y, the lens is 1.42 m high; the reels are pieces of their own."""
    w.lathe([(.36, 0), (.36, .05), (.18, .10), (.12, .22), (.12, .84), (.20, .92), (0, .92)], 14, mat='iron', tint=SOOT)
    bx(w, 'iron', (.30, 1.10, .06), (0, .12, .95), tint, 0)
    bx(w, 'enamel', (.46, .60, .64), (0, .42, 1.33), tint, .03)                    # the house of the lamp …
    for s in (-1, 1):
        picture(w, 'louvre', (.44, .12), T(s * .2315, .42, 1.50) @ R(90 * s, 'Z'))
        if lit:
            for k in range(3):
                bx(w, 'lamp', (.012, .30, .022), (s * .232, .42, 1.16 + k * .06), rgb('#fff0cf'), 0)
    w.lathe([(.10, 0), (.10, .10), (.085, .12), (.085, 1.13)], 10, m=T(0, .50, 1.65), mat='metal', tint=STEEL, cap=False)        # … and its chimney
    bx(w, 'enamel', (.26, .36, .60), (0, -.10, 1.38), tint, .02)
    bx(w, 'metal', (.02, .26, .46), (.138, -.10, 1.38), STEEL, .004)
    for y, z in ((-.16, 1.55), (-.05, 1.44), (-.16, 1.30), (-.04, 1.20)):
        w.lathe([(0, 0), (.032, 0), (.032, .06), (0, .06)], 8, m=T(.148, y, z) @ R(90, 'Y'), mat='metal', tint=BRASS)
    w.lathe([(.052, 0), (.052, .13), (.074, .15), (.074, .27), (.060, .27), (.056, .22)], 14, m=T(0, -.27, 1.42) @ R(90, 'X'), mat='metal', tint=BRASS, cap=False)
    w.lathe([(.058, 0), (0, 0)], 14, m=T(0, -.51, 1.42) @ R(90, 'X'), mat='lamp' if lit else 'iron', tint=rgb('#ffffff') if lit else SOOT, cap=False)
    for (y0, z0), (y1, z1) in (((-.02, 1.62), (.02, 2.10)), ((-.30, .98), (-.34, .66))):
        w.beam('iron', (.06, y0, z0), (.06, y1, z1), .05, .05, tint=tint)
        w.tube([(.06, y1, z1), (.30, y1, z1)], .016, 6, mat='metal', tint=STEEL)
    for a in (((.24, -.16, 1.96), (.17, -.17, 1.62), (.17, -.12, 1.50)), ((.17, -.12, 1.24), (.18, -.20, 1.04), (.24, -.50, .80))):
        w.tube(a, .016, 4, flat=.15, mat='plain', tint=rgb('#33241c'), cap=False)
    w.solid((.60, 1.20, 1.75), (0, .10, .87), 0, METAL)


@piece
def slides(w):
    """The mayor's own machine: a lantern for slides on a small table."""
    for x, y in ((-.30, -.24), (.30, -.24), (-.30, .24), (.30, .24)):
        bx(w, 'wood', (.05, .05, .92), (x, y, .46), WALNUT, 0)
    bx(w, 'wood', (.72, .60, .05), (0, 0, .94), WALNUT, 0)
    bx(w, 'enamel', (.26, .40, .30), (0, .06, 1.15), rgb('#b9b48f'), .02)
    w.lathe([(.05, 0), (.05, .16), (.06, .17), (.06, .22), (.05, .22)], 10, m=T(0, -.14, 1.16) @ R(90, 'X'), mat='metal', tint=BRASS, cap=False)
    w.lathe([(.05, 0), (0, 0)], 10, m=T(0, -.30, 1.16) @ R(90, 'X'), mat='iron', tint=SOOT, cap=False)
    for i in range(8):
        bx(w, 'paint', (.10, .012, .10), (.20, -.10 + i * .045, 1.06), CREAM, 0)
    bx(w, 'leather', (.30, .22, .10), (-.18, -.16, 1.01), COPPER, .01)
    w.solid((.72, .60, 1.2), (0, 0, .6), 0, WOOD)


@piece
def cans(w, n=5, seed=1, r=.20):
    """Cans of film, one on another."""
    rng = random.Random(seed)
    z = 0
    for i in range(n):
        h, k = .05, r * rng.choice((1, 1, .8))
        m = T(rng.uniform(-.02, .02), rng.uniform(-.02, .02), z)
        w.lathe([(0, 0), (k, 0), (k, h * .55), (k * 1.02, h * .55), (k * 1.02, h), (0, h)], 12, m=m, mat='metal', tint=rng.choice((TIN, TIN, STEEL, rgb('#b5a37c'))))
        if rng.random() < .7:
            bx(w, 'paint', (.13, .006, .03), (0, -k * 1.02, h * .5), CREAM, 0, (0, 0, 0), m=m @ R(rng.uniform(-50, 50), 'Z'))
        z += h
    w.solid((r * 1.8, r * 1.8, z), (0, 0, z / 2), 0, METAL)


@piece
def reel_rack(w):
    """The three films there are, each with its name. Wall piece, 2.1 m wide."""
    for x in (-1.05, -.35, .35, 1.05):
        bx(w, 'wood', (.04, .34, 1.30), (x, -.17, .95), WALNUT, 0)
    for z in (.32, .98, 1.60):
        bx(w, 'wood', (2.14, .34, .04), (0, -.17, z), WALNUT, 0)
    bx(w, 'wood', (2.10, .02, 1.30), (0, -.012, .95), tuple(c * .8 for c in WALNUT), 0)
    for i, name in enumerate(('reel_tin', 'reel_magnet', 'reel_slides')):
        x = (i - 1) * .70
        pic(w, name, (x - .32, -.345, 1.66), (x + .32, -.345, 1.66), (x + .32, -.345, 1.81), (x - .32, -.345, 1.81))
        bx(w, 'plain', (.68, .03, .19), (x, -.325, 1.735), GOLD, 0)
        w.lathe([(0, -.03), (.24, -.03), (.24, .03), (0, .03)], 18, m=T(x, -.20, 1.24) @ R(90 + 9, 'X'), mat='metal', tint=(TIN, rgb('#b04a3a'), rgb('#5b8f8d'))[i])
        w.lathe([(.05, .034), (0, .034)], 10, m=T(x, -.20, 1.24) @ R(90 + 9, 'X'), mat='metal', tint=BRASS, cap=False)
    for k, (x, z) in enumerate(((-.82, .34), (-.55, .34), (.02, .34), (.55, .34), (.85, .34))):
        old, w.space = w.space, w.space @ T(x, -.18, z)
        for j in range(2 + k % 3):
            w.lathe([(0, 0), (.13, 0), (.13, .045), (0, .045)], 12, m=T(.01 * (j % 2), 0, j * .046), mat='metal', tint=(TIN, rgb('#b5a37c'), STEEL)[(j + k) % 3])
        w.space = old
    w.solid((2.14, .36, 1.62), (0, -.18, .81), 0, WOOD)


@piece
def splicer(w):
    """The table where torn film is mended, with a roll at each end and a lamp in the middle."""
    bx(w, 'wood', (1.5, .62, .05), (0, 0, .86), WALNUT, 0)
    for x in (-.70, .70):
        for y in (-.25, .25):
            bx(w, 'wood', (.06, .06, .84), (x, y, .42), WALNUT, 0)
        bx(w, 'iron', (.05, .05, .32), (x * .8, .05, 1.04), SOOT, 0)
        old, w.space = w.space, w.space @ T(x * .8, -.02, 1.18) @ R(90, 'Z')
        reel(w, .20, .8 if x < 0 else .45)
        w.space = old
    w.tube([(-.56, -.02, .99), (-.2, -.04, .90), (.2, -.04, .90), (.56, -.02, 1.09)], .016, 4, flat=.15, mat='plain', tint=rgb('#33241c'), cap=False)
    bx(w, 'metal', (.24, .14, .04), (0, -.05, .90), STEEL, 0)
    w.tube([(.12, .22, .88), (.12, .24, 1.20), (.06, .10, 1.30)], .010, 5, mat='metal', tint=BRASS)
    w.lathe([(.09, 0), (.03, .09), (0, .09)], 10, m=T(.05, .06, 1.24), mat='enamel', tint=rgb('#3e6b5c'))
    w.lathe([(.06, 0), (0, 0)], 8, m=T(.05, .06, 1.245) @ R(180, 'X'), mat='lamp', tint=BULB, cap=False)
    # Film that nobody has rolled up again.
    r = random.Random(4)
    pts = [(.45 + .3 * math.sin(i * 1.9) * r.uniform(.5, 1), -.36 + .16 * math.cos(i * 1.9), .02 + (.84 if i == 0 else 0) + .05 * r.random()) for i in range(15)]
    w.tube(pts, .018, 4, flat=.15, mat='plain', tint=rgb('#33241c'), cap=False)
    w.solid((1.5, .62, .9), (0, 0, .45), 0, WOOD)


# ------------------------------------------------------------------ the lobby
def corn(w, p, r, rng):
    """One popped grain."""
    w.ball(r * rng.uniform(.8, 1.25), 5, 3, m=T(*p) @ R(rng.uniform(0, 360), 'Z') @ R(rng.uniform(0, 360), 'X'), mat='plain', tint=rng.choice((CORN, CORN, BUTTER, rgb('#fff6dc'))), sharp=20)


@piece
def popcorn(w):
    """The machine that does not stop: a red cart, a kettle, and POPCORN on top. 1.1 m wide, 2 m high."""
    r = random.Random(7)
    bx(w, 'enamel', (1.10, .66, .62), (0, 0, .52), WINE, .02)
    bx(w, 'metal', (1.16, .72, .05), (0, 0, .85), BRASS, 0)
    bx(w, 'metal', (1.12, .68, .03), (0, 0, .24), BRASS, 0)
    for s in (-1, 1):
        shell(w, [(.27, -.02), (.31, -.02), (.31, .02), (.27, .02)], 18, T(s * .62, 0, .31) @ R(90, 'Y'), True, mat='metal', tint=BRASS)
        for i in range(4):
            bx(w, 'metal', (.02, .025, .56), (s * .62, 0, .31), BRASS, 0, (45 * i, 0, 0))
        for y in (-.31, .31):
            bx(w, 'metal', (.045, .045, .74), (s * .53, y, 1.24), BRASS, 0)
    arch = [(-.60, 0)] + [(-.60 + 1.2 * i / 10, .10 + .26 * math.sin(math.pi * i / 10)) for i in range(11)] + [(.60, 0)]
    w.prism(arch, .76, 0, 1, T(0, 0, 1.60), 'Y', mat='enamel', tint=WINE, sharp=30)
    pic(w, 'popcorn', (-.42, -.384, 1.66), (.42, -.384, 1.66), (.42, -.384, 1.80), (-.42, -.384, 1.80))
    for i in range(9):
        x = -.56 + 1.12 * i / 8
        w.ball(.024, 6, 4, m=T(x, -.385, 1.625), mat='lamp', tint=BULB)
    bx(w, 'lamp', (.90, .06, .02), (0, .20, 1.585), BULB, 0)
    shell(w, [(.05, 1.18), (.17, 1.20), (.19, 1.36), (.15, 1.39)], 12, T(.18, .02, 0), mat='metal', tint=COPPER)
    w.lathe([(.16, 1.36), (.04, 1.42), (.02, 1.60)], 12, m=T(.18, .02, 0), mat='metal', tint=COPPER, cap=False)
    hill = lambda u, v: ((u - .5) * 1.04, (v - .5) * .60, .87 + .30 * (math.sin(math.pi * u) * math.sin(math.pi * v)) ** .6 + .05 * mnoise.noise(Vector((u * 7, v * 5, 3))))
    sheet(w, 13, 8, hill, 'plain', CORN, sharp=12)
    for i in range(34):
        u, v = r.uniform(.05, .95), r.uniform(.04, .96)
        corn(w, Vector(hill(u, v)) + Vector((0, 0, .015)), .028, r)
    for i in range(16):
        corn(w, (r.uniform(-.6, .6), r.uniform(-.75, -.36), .02), .024, r)
    w.solid((1.16, .72, 1.95), (0, 0, .97), 0, METAL)


@piece
def corn_heap(w):
    """Popcorn on the floor, 1 m to its rim and 0.5 m high. The game lets it grow."""
    r = random.Random(3)

    def f(u, v):
        a, k = math.tau * u, v
        q = Vector((math.cos(a) * k, math.sin(a) * k, 0))
        z = .5 * (1 - k) ** 1.15 + (.06 * mnoise.noise(q * 5) + .035 * mnoise.noise(q * 17)) * (1 - k * .8)
        e = 1 + .10 * math.sin(a * 3 + 1) + .06 * math.sin(a * 7)
        return q.x * e, q.y * e, max(.004, z)
    sheet(w, 30, 10, lambda u, v: f(u, 1 - v), 'plain', tuple(c * .94 for c in CORN), sharp=5)
    for i in range(170):
        p = f(r.random(), min(1, r.random() ** .55 * 1.05))
        corn(w, (p[0], p[1], p[2] + .010), .027, r)


@piece
def tubs(w, seed=1, n=3):
    """Striped boxes, some of them empty by now."""
    r = random.Random(seed)
    for i in range(n):
        x, y, a = r.uniform(-.45, .45), r.uniform(-.35, .35), r.uniform(0, 360)
        lies = r.random() < .55
        m = T(x, y, 0) @ R(a, 'Z') @ (T(0, 0, .07) @ R(90, 'X') if lies else R(0, 'X'))
        w.box((.15, .15, .24), 0, 1, m=m @ T(0, 0, .12) @ R(180, 'X'), taper=(.72, .72), mat='paint', tint=IVORY)
        for k in range(4):
            for s in (-.036, .036):
                w.box((.03, .012, .235), 0, 1, m=m @ R(90 * k, 'Z') @ T(s, -.0655, .12) @ R(7.5, 'X'), mat='paint', tint=WINE)
        for k in range(7):
            q = (x + r.uniform(-.3, .3), y + r.uniform(-.3, .3), .014) if lies else Vector((x, y, .24)) + Vector((r.uniform(-.05, .05), r.uniform(-.05, .05), r.uniform(-.01, .03)))
            corn(w, q, .024, r)


@piece
def showcase(w, seed=1):
    """A piece of the counter, 1.2 m long, with sweets behind brass. The front is y = -0.33."""
    r = random.Random(seed)
    bx(w, 'marble', (1.2, .56, .52), (0, 0, .30), WINE, 0)
    bx(w, 'metal', (1.2, .50, .05), (0, 0, .025), OLDBRASS, 0)
    bx(w, 'metal', (1.2, .64, .035), (0, 0, .57), BRASS, 0)
    bx(w, 'marble', (1.2, .72, .05), (0, 0, 1.10), CREAM, 0)
    bx(w, 'metal', (1.2, .74, .025), (0, 0, 1.065), BRASS, 0)
    bx(w, 'wood', (1.2, .02, .50), (0, .28, .82), WALNUT, 0)
    bx(w, 'lamp', (1.14, .03, .02), (0, -.26, 1.045), BULB, 0)
    for x in (-.59, .59):
        bx(w, 'metal', (.025, .025, .50), (x, -.30, .82), BRASS, 0)
    bx(w, 'metal', (1.2, .40, .015), (0, .06, .80), STEEL, 0)
    colours = [rgb(c) for c in ('#d9483b', '#3f8f9b', '#e8b23a', '#7a4a8c', '#e8dfc8', '#5a8f4e', '#e08a3c', '#c2607a')]
    for z, deep in ((.59, -.12), (.81, .0)):
        x = -.54
        while x < .50:
            a, h, c = r.uniform(.07, .15), r.uniform(.05, .15), r.choice(colours)
            for k in range(r.choice((1, 1, 2))):
                bx(w, 'paint', (a * .94, .16, h * .9), (x + a / 2, deep + r.uniform(-.02, .02), z + h * (k + .5)), c, 0, (0, 0, r.uniform(-7, 7)))
                if h * (k + 2) > .2:
                    break
            x += a + .012
    w.solid((1.2, .72, 1.12), (0, 0, .56), 0, WOOD)


@piece
def till(w):
    """The till: it shows what the last film cost."""
    bx(w, 'metal', (.40, .38, .16), (0, .02, .08), OLDBRASS, .02)
    w.prism([(-.17, 0), (.19, 0), (.19, .30), (.02, .30)], .36, .01, 1, T(0, .01, .15), 'X', mat='metal', tint=BRASS)
    bx(w, 'metal', (.34, .10, .14), (0, .12, .52), BRASS, .02)
    for i in range(3):
        picture(w, 'digits', (.06, .08), T((i - 1) * .08, .065, .52), (0, 0, .1, 1))
    for i in range(4):
        for k in range(3):
            w.cyl(.018, .02, seg=7, bevel=0, m=T((i - 1.5) * .075, -.10 + k * .055, .21 + k * .085) @ R(58, 'X'), mat='enamel', tint=IVORY)


@piece
def rope(w, L=1.5, post=True):
    """A post of brass at x = -L/2 and a red rope to where the next one stands."""
    if post:
        w.lathe([(.16, 0), (.16, .02), (.05, .05), (.022, .08), (.022, .88), (.045, .90), (.05, .95), (.03, 1.0), (0, 1.01)], 12, m=T(-L / 2, 0, 0), mat='metal', tint=BRASS)
        w.solid((.12, .12, 1.0), (-L / 2, 0, .5), 0, METAL, 2)
    if L > .1:
        w.tube([(-L / 2 + L * i / 8, 0, .88 - .30 * math.sin(math.pi * i / 8)) for i in range(9)], .024, 6, mat='cloth', tint=VELVET, cap=False)


@piece
def poster(w, name):
    """A film in its golden frame with a row of bulbs over it. Wall piece, its middle is z = 0."""
    W, H = 1.12, 1.62
    for x in (-1, 1):
        bx(w, 'metal', (.09, .07, H + .18), (x * (W / 2 + .045), -.035, 0), BRASS, 0)
    for z in (-1, 1):
        bx(w, 'metal', (W + .18, .07, .09), (0, -.035, z * (H / 2 + .045)), BRASS, 0)
    pic(w, name, (-W / 2, -.03, -H / 2), (W / 2, -.03, -H / 2), (W / 2, -.03, H / 2), (-W / 2, -.03, H / 2))
    bx(w, 'metal', (W + .10, .12, .05), (0, -.06, H / 2 + .13), BRASS, 0)
    for i in range(6):
        w.ball(.03, 6, 4, m=T(-W / 2 + .06 + (W - .12) * i / 5, -.085, H / 2 + .10), mat='lamp', tint=BULB)


@piece
def ashtray(w):
    """A stand of brass with sand in it."""
    w.lathe([(.15, 0), (.15, .03), (.04, .06), (.035, .55), (.12, .60), (.15, .68), (.13, .68), (.11, .64), (0, .64)], 12, mat='metal', tint=OLDBRASS)
    w.solid((.24, .24, .68), (0, 0, .34), 0, METAL, 2)


# ------------------------------------------------------------------ behind the screen
def heart_shape(k=1.0, n=24):
    out = []
    for i in range(n):
        t = math.tau * i / n
        out.append((k * .0625 * 16 * math.sin(t) ** 3, k * .0625 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) + .12 * k))
    return out


@piece
def tin_heart(w):
    """The heart of HEARTS OF TIN: 2.3 m of riveted sheet with a key to wind it up, on a cart."""
    pts = heart_shape(1.15)
    w.prism(pts, .46, .09, 2, T(0, 0, 1.62), 'Y', mat='metal', tint=rgb('#d5a3a0'), sharp=50)
    for s in (-1, 1):
        w.bolts([(p[0] * .87, s * .232, p[1] * .87 + 1.63) for p in pts[::2]], (0, s, 0), .034, .022, 5, mat='metal', tint=STEEL)
    bx(w, 'metal', (.035, .50, 2.05), (0, 0, 1.52), rgb('#b98784'), 0)
    w.tube([(.55, -.20, 1.75), (.55, -.52, 1.75)], .035, 8, mat='metal', tint=BRASS)
    for s in (-1, 1):
        shell(w, [(.07, -.02), (.14, -.02), (.14, .02), (.07, .02)], 12, T(.55 + s * .13, -.55, 1.75) @ R(90, 'X'), True, mat='metal', tint=BRASS)
    bx(w, 'planks', (1.9, .90, .10), (0, 0, .36), None, 0)
    for x in (-.75, .75):
        w.beam('planks', (x, 0, .40), (x * .5, 0, 1.15), .09, .12)
        for y in (-.36, .36):
            w.cyl(.15, .06, seg=12, bevel=0, m=T(x, y, .15) @ R(90, 'X'), mat='iron', tint=SOOT)
    w.solid((2.1, .7, 2.5), (0, 0, 1.25), 0, METAL)


def round_board(w, pts, m, tint, thick=.03):
    w.prism(pts, thick, 0, 1, m, 'Y', mat='paint', tint=tint, sharp=30)


@piece
def moon(w):
    """A moon of plywood asleep over the third act. It hangs from z = 0 by two ropes."""
    r, z = 1.05, -2.1
    ring = [(r * math.cos(math.tau * i / 26), r * math.sin(math.tau * i / 26)) for i in range(26)]
    round_board(w, ring, T(0, 0, z), rgb('#efdc9c'))
    for s in (-1, 1):
        w.tube([(s * .36 + .17 * math.cos(a), -.03, z + .18 + .10 * math.sin(a)) for a in (math.pi + math.pi * k / 6 for k in range(7))], .022, 4, mat='iron', tint=SOOT, cap=False)
        round_board(w, [(.15 * math.cos(math.tau * i / 12), .11 * math.sin(math.tau * i / 12)) for i in range(12)], T(s * .56, -.022, z - .22), ROSE, .012)
        w.tube([(s * .6, .02, z + .84), (s * .6, .02, 0)], .012, 4, mat='wood', tint=rgb('#b59a6a'), cap=False)
    w.tube([(.20 * math.cos(a) - .02, -.03, z - .34 + .12 * math.sin(a)) for a in (math.pi + math.pi * k / 6 for k in range(7))], .022, 4, mat='iron', tint=SOOT, cap=False)
    w.lathe([(.09, 0), (.07, .08), (0, .12)], 9, m=T(0, -.015, z - .06) @ R(90, 'X'), mat='paint', tint=rgb('#e3c67c'))
    for x, h in ((.35, .22), (.78, .30), (-.70, .18)):
        round_board(w, [(h * .45 * math.cos(math.tau * i / 10), h * .4 * math.sin(math.tau * i / 10)) for i in range(10)], T(x, -.02, z + .55 - abs(x) * .3), rgb('#d9c283'), .01)
    bx(w, 'planks', (1.7, .05, .09), (0, .045, z), None, 0)


@piece
def cloud(w, seed=1):
    """It rains from this one, on cue: a cloud of plywood that hangs from z = 0."""
    r = random.Random(seed)
    z = -1.7
    pts = []
    for cx, cz, q, a0, a1 in ((.72, -.10, .32, -90, 70), (.30, .16, .42, 10, 130), (-.30, .10, .36, 50, 170), (-.74, -.12, .30, 100, 270)):
        for i in range(7):
            a = math.radians(a0 + (a1 - a0) * i / 6)
            pts.append((cx + q * math.cos(a), cz + q * math.sin(a)))
    round_board(w, pts, T(0, 0, z), rgb('#9fb3bd'))
    for i in range(7):
        x = -.72 + i * .24
        w.tube([(x, 0, z - .42), (x + .03, 0, z - .42 - r.uniform(.25, .65))], .006, 3, mat='metal', tint=STEEL, cap=False)
        w.lathe([(0, 0), (.035, .03), (0, .11)], 6, m=T(x + .03, 0, z - 1.02 + r.uniform(-.05, .15)), mat='paint', tint=rgb('#7fb4cf'))
    for s in (-1, 1):
        w.tube([(s * .5, .02, z + .2), (s * .5, .02, 0)], .010, 4, mat='wood', tint=rgb('#b59a6a'), cap=False)


@piece
def magnet(w, tint=rgb('#b3322c')):
    """The villain of MAGNET, 2.7 m high, leaning on two props. It is made of wood. Most of it."""
    a, thick, deep = .72, .46, .40
    rows = []
    path = [(a, 2.55, 0)] + [(a * math.cos(t), 1.15 - .95 * math.sin(t) + 0, t) for t in (math.pi * i / 12 for i in range(13))] + [(-a, 2.55, math.pi)]
    for x, z, t in path:
        n = Vector((math.cos(t), 0, -math.sin(t) * .95)).normalized() if 0 < t < math.pi else Vector((1 if x > 0 else -1, 0, 0))
        c = Vector((x, 0, z))
        rows.append([c + n * thick / 2 + Vector((0, -deep / 2, 0)), c + n * thick / 2 + Vector((0, deep / 2, 0)), c - n * thick / 2 + Vector((0, deep / 2, 0)), c - n * thick / 2 + Vector((0, -deep / 2, 0))])
    w.loft(rows, mat='paint', tint=tint, sharp=40)
    for s in (-1, 1):
        bx(w, 'paint', (thick + .02, deep + .02, .52), (s * a, 0, 2.42), IVORY, 0)
        w.beam('planks', (s * .60, .85, .03), (s * .72, .20, 1.7), .08, .10)
        # Eyes that nobody needed to paint so angry.
        old, w.space = w.space, w.space @ T(s * .33, -deep / 2 - .012, .47) @ R(-s * 16, 'Y')
        round_board(w, [(-.17, -.07), (.17, -.07), (.15, .09), (-.15, .02)][::1] if s < 0 else [(-.17, -.07), (.17, -.07), (.15, .02), (-.15, .09)], T(0, 0, 0), rgb('#f4d35a'), .012)
        w.cyl(.035, .02, seg=8, bevel=0, m=T(-s * .04, -.012, -.02) @ R(90, 'X'), mat='iron', tint=SOOT)
        w.space = old
    w.solid((1.95, .5, 2.7), (0, 0, 1.35), 0, WOOD)


@piece
def horns(w):
    """What the pianist was replaced by: two horns on a box, 2.2 m high."""
    bx(w, 'wood', (1.7, .84, .95), (0, .10, .475), WALNUT, 0)
    shell(w, [(.36, 0), (.36, .02), (.30, .03), (.10, .10)], 16, T(-.38, -.32, .48) @ R(90, 'X'), mat='iron', tint=SOOT)
    shell(w, [(.36, 0), (.36, .02), (.30, .03), (.10, .10)], 16, T(.38, -.32, .48) @ R(90, 'X'), mat='iron', tint=SOOT)
    for z, a in ((1.36, -4), (1.88, 5)):
        old, w.space = w.space, w.space @ T(0, 0, z) @ R(a, 'X')
        out = lambda x, h, y, t=0: [Vector((sx * (x - t), y, sz * (h - t))) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        steps = [(.10, .08, .55), (.16, .10, .30), (.36, .15, .02), (.78, .23, -.36)]
        w.loft([*(out(*s) for s in steps), *(out(*s, t=.02) for s in steps[::-1])], mat='metal', tint=OLDBRASS, sharp=30)
        w.lathe([(.10, 0), (.14, .03), (.14, .16), (0, .18)], 10, m=T(0, .53, 0) @ R(-90, 'X'), mat='iron', tint=SOOT)
        w.space = old
    w.solid((1.7, .9, 2.1), (0, .05, 1.05), 0, WOOD)


@piece
def weights(w, seed=1):
    """Ropes on their pins with sacks of sand, and nobody who remembers which holds what. Wall piece, 2.4 m wide."""
    r = random.Random(seed)
    for z in (.95, 1.35):
        bx(w, 'planks', (2.4, .12, .10), (0, -.10, z), None, 0)
    for i in range(9):
        x = -1.08 + i * .27
        w.lathe([(0, -.16), (.018, -.14), (.018, .06), (.03, .10), (0, .16)], 6, m=T(x, -.17, .98), mat='wood', tint=WALNUT)
        if r.random() < .8:
            w.tube([(x, -.18, 1.02), (x + .02, -.12, 1.8), (x, -.10, 5.8)], .012, 4, mat='wood', tint=rgb('#b59a6a'), cap=False)
            shell(w, [(.055, -.20), (.075, -.10), (.075, .04), (.05, .10)], 7, T(x, -.20, .90), mat='wood', tint=rgb('#b59a6a'))
        if r.random() < .5:
            w.lathe([(0, 0), (.10, .02), (.115, .14), (.05, .30), (.03, .36), (0, .36)], 8, m=T(x, -.20, r.uniform(1.5, 2.4)), mat='cloth', tint=rgb('#a08a62'))


@piece
def star_table(w):
    """Where Stella Steel became beautiful: a mirror with bulbs, an oil can, and powder against rust. Wall piece, 1.3 m wide."""
    white = rgb('#ece3d6')
    bx(w, 'paint', (1.3, .48, .05), (0, -.25, .76), white, 0)
    for s in (-1, 1):
        bx(w, 'paint', (.34, .44, .72), (s * .46, -.25, .37), white, 0)
        for k in range(3):
            bx(w, 'paint', (.28, .02, .18), (s * .46, -.475, .17 + k * .22), rgb('#dcb9b4'), 0)
            w.ball(.016, 6, 4, m=T(s * .46, -.50, .17 + k * .22), mat='metal', tint=BRASS)
    bx(w, 'paint', (1.10, .05, .96), (0, -.03, 1.36), white, 0)
    bx(w, 'mirror', (.86, .012, .74), (0, -.062, 1.36), None, 0)
    for i in range(6):
        for s in (-1, 1):
            w.ball(.036, 7, 5, m=T(s * .49, -.075, 1.00 + i * .145), mat='lamp', tint=MILK)
    for i in range(5):
        w.ball(.036, 7, 5, m=T(-.33 + i * .165, -.075, 1.79), mat='lamp', tint=MILK)
    w.lathe([(.055, 0), (.055, .09), (.02, .12), (.014, .15)], 9, m=T(-.38, -.30, .785), mat='metal', tint=COPPER)
    w.tube([(-.38, -.30, .92), (-.30, -.34, .99), (-.25, -.38, 1.0)], [.012, .008, .004], 5, mat='metal', tint=COPPER)
    w.lathe([(.06, 0), (.06, .05), (.063, .05), (.063, .075), (0, .08)], 10, m=T(.05, -.28, .785), mat='enamel', tint=ROSE)
    w.ball(.045, 8, 5, m=T(.20, -.33, .82), mat='cloth', tint=LINEN)
    for k, c in enumerate((WINE, ROSE, NIGHT)):
        w.cyl(.014, .07, seg=7, bevel=0, m=T(.34 + k * .05, -.30 + k * .02, .82), mat='metal', tint=c)
    bx(w, 'paint', (.13, .012, .17), (.46, -.14, .87), OLDBRASS, 0, (-12, 0, 0))
    w.lathe([(.17, .42), (.19, .44), (.19, .50), (0, .53)], 12, m=T(0, -.72, 0), mat='cloth', tint=ROSE)
    for i in range(4):
        a = math.tau * (i + .5) / 4
        w.tube([(.13 * math.cos(a), -.72 + .13 * math.sin(a), .43), (.17 * math.cos(a), -.72 + .17 * math.sin(a), 0)], .014, 5, mat='metal', tint=BRASS)
    w.solid((1.3, .5, .8), (0, -.25, .4), 0, WOOD)


@piece
def costumes(w):
    """A rail with what one wore in the days of tin, 1.7 m wide."""
    for s in (-1, 1):
        w.tube([(s * .82, 0, .04), (s * .82, 0, 1.70)], .018, 7, mat='metal', tint=BRASS)
        w.tube([(s * .82, -.28, .03), (s * .82, .28, .03)], .018, 7, mat='metal', tint=BRASS)
    w.tube([(-.82, 0, 1.70), (.82, 0, 1.70)], .018, 7, mat='metal', tint=BRASS)
    looks = (('metal', TIN, 1.12), ('cloth', ROSE, 1.2), ('metal', COPPER, .8), ('cloth', NIGHT, 1.25), ('cloth', rgb('#d8b24a'), .9), ('metal', rgb('#d5a3a0'), 1.18), ('cloth', rgb('#5f8f86'), 1.1))
    for i, (mat, tint, L) in enumerate(looks):
        x = -.62 + i * .205
        m = T(x, 0, 1.66) @ R(80 + 12 * math.sin(i * 2.3), 'Z')
        w.tube([(-.17, 0, -.10), (0, 0, -.03), (.17, 0, -.10)], .008, 4, m=m, mat='wood', tint=WALNUT, cap=False)
        secs = []
        for z, a, b in ((-.06, .06, .03), (-.12, .19, .045), (-.36, .15, .05), (-.55, .13, .05), (-L * .8, .20, .08), (-L, .25, .10)):
            secs.append([(a * math.cos(math.tau * k / 9), b * math.sin(math.tau * k / 9) * (1 + .3 * math.sin(k * 3)), z) for k in range(9)])
        w.loft(secs, m=m, mat=mat, tint=tint, sharp=70)
    w.solid((1.7, .5, 1.7), (0, 0, .85), 0, METAL, 2)


@piece
def mail(w):
    """Letters from people who loved her, still in their sacks."""
    r = random.Random(12)
    for x, y, h, a in ((-.32, 0, .62, 4), (.30, .08, .54, -7)):
        w.lathe([(0, 0), (.24, .02), (.29, .18), (.26, h * .75), (.17, h * .92), (.21, h), (.17, h - .02), (0, h - .06)], 11, m=T(x, y, 0) @ R(a, 'Y'), mat='cloth', tint=rgb('#b8a67e'))
    for i in range(16):
        x, y, z = (r.uniform(-.44, .44), r.uniform(-.55, -.25), .008 + .004 * i) if i > 5 else (r.choice((-.32, .30)) + r.uniform(-.1, .1), r.uniform(-.05, .12), .58 + .02 * i)
        bx(w, 'paint', (.17, .11, .006), (x, y, z), r.choice((IVORY, IVORY, ROSE, rgb('#c9dbe0'))), 0, (r.uniform(-12, 12), r.uniform(-12, 12), r.uniform(0, 360)))
    w.solid((1.1, .6, .6), (0, .02, .3), 0, WOOD)


@piece
def lost(w):
    """A shelf with what people leave in a cinema. Wall piece, 1.8 m wide."""
    r = random.Random(5)
    for x in (-.89, .89):
        bx(w, 'wood', (.04, .40, 2.0), (x, -.20, 1.0), WALNUT, 0)
    for k in range(5):
        bx(w, 'wood', (1.78, .40, .035), (0, -.20, .06 + k * .475), WALNUT, 0)
    pic(w, 'lost', (-.5, -.405, 1.985), (.5, -.405, 1.985), (.5, -.405, 2.30), (-.5, -.405, 2.30))
    bx(w, 'plain', (1.04, .02, .34), (0, -.39, 2.142), GOLD, 0)
    # A toaster, an arm, boots, hats, a steering wheel, a cake, one roller skate, a trumpet, a birdcage and somebody's head.
    s = lambda i: .08 + i * .475
    bx(w, 'metal', (.30, .17, .20), (-.62, -.20, s(2) + .10), STEEL, .04)
    for x in (-.70, -.56):
        bx(w, 'paint', (.03, .11, .09), (x, -.20, s(2) + .22), rgb('#c98f4a'), 0)
    w.tube([(-.20, -.22, s(2) + .05), (.02, -.24, s(2) + .06), (.20, -.17, s(2) + .16)], [.045, .05, .04], 8, mat='metal', tint=rgb('#c9713a'))
    for k in range(3):
        w.tube([(.20, -.17, s(2) + .16), (.27 + .02 * k, -.19 + .04 * k, s(2) + .21), (.29 + .02 * k, -.20 + .05 * k, s(2) + .15)], .012, 5, mat='metal', tint=STEEL)
    for k, x in enumerate((.50, .64)):
        w.lathe([(.055, .10), (.06, .34), (.05, .34), (.045, .12)], 9, m=T(x, -.16, s(2)), mat='leather', tint=(LACQUER, rgb('#7a4a2c'))[k])
        bx(w, 'leather', (.10, .26, .10), (x, -.21, s(2) + .055), (LACQUER, rgb('#7a4a2c'))[k], .03)
    for x, c in ((-.66, NIGHT), (-.28, rgb('#8a6b46')), (.06, WINE)):
        w.lathe([(.17, 0), (.17, .012), (.10, .018), (.098, .13), (.06, .15), (0, .145)], 12, m=T(x, -.20, s(3)), mat='cloth', tint=c)
    shell(w, [(.155, -.014), (.18, -.014), (.18, .014), (.155, .014)], 16, T(.50, -.12, s(3) + .19) @ R(78, 'X'), True, mat='leather', tint=SOOT)
    for a in (90, 210, 330):
        w.tube([(.50, -.12, s(3) + .19), (.50 + .16 * math.cos(math.radians(a)), -.12, s(3) + .19 + .16 * math.sin(math.radians(a)))], .012, 5, mat='metal', tint=STEEL, cap=False)
    shell(w, [(.13, 0), (.15, .14), (.13, .24), (.05, .31), (.01, .32)], 12, T(-.60, -.20, s(1)), mat='metal', tint=BRASS)
    w.lathe([(0, 0), (.16, 0), (.16, .11), (0, .12)], 14, m=T(.02, -.20, s(1)), mat='paint', tint=rgb('#f1ddd6'))
    w.lathe([(.12, .12), (.12, .20), (0, .21)], 12, m=T(.02, -.20, s(1)), mat='paint', tint=ROSE)
    w.cyl(.010, .08, seg=5, bevel=0, m=T(.02, -.20, s(1) + .25), mat='paint', tint=IVORY)
    # The head still looks at whoever comes in.
    bx(w, 'enamel', (.24, .22, .22), (.55, -.20, s(1) + .11), rgb('#5b8f8d'), .03)
    for x in (-.055, .055):
        w.ball(.03, 8, 5, m=T(.55 + x, -.31, s(1) + .13), mat='lamp', tint=rgb('#ffd35a'))
    w.tube([(.55, -.20, s(1) + .22), (.55, -.20, s(1) + .33)], .008, 4, mat='metal', tint=STEEL)
    w.ball(.018, 6, 4, m=T(.55, -.20, s(1) + .34), mat='enamel', tint=WINE)
    for i in range(5):
        L = r.uniform(.5, .75)
        w.tube([(-.70 + i * .09, -.30 + .03 * (i % 2), .09), (-.72 + i * .10, -.14, .09 + .42)], .018, 6, mat='cloth', tint=(LACQUER, WINE, NIGHT, rgb('#5a8f4e'), LACQUER)[i])
    bx(w, 'leather', (.46, .26, .26), (.35, -.20, .22), rgb('#8a5a34'), .02)
    w.solid((1.8, .42, 2.3), (0, -.21, 1.15), 0, WOOD)


@piece
def bucket(w):
    """Sand against fire, on a hook. Wall piece, its rim is z = 0."""
    shell(w, [(0, -.30), (.10, -.30), (.15, 0), (.13, 0), (.10, -.04), (0, -.04)], 12, T(0, -.17, 0), mat='enamel', tint=WINE)
    w.tube([(-.15, -.17, 0), (-.10, -.12, .16), (0, -.05, .22), (.10, -.12, .16), (.15, -.17, 0)], .008, 4, mat='metal', tint=STEEL, cap=False)
    bx(w, 'metal', (.05, .06, .05), (0, -.03, .22), STEEL, 0)


def kit(d):
    """Names for everything that can be placed, with the size of free-standing pieces."""
    D = d.define
    for n in (2, 3, 4):
        D(f'seats{n}', lambda w, n=n: seats(w, n))
    D('seats4_left', lambda w: seats(w, 4, without=(2, 3), down=(1,)))
    D('seats4_right', lambda w: seats(w, 4, without=(0, 1)))
    D('seats3_down', lambda w: seats(w, 3, down=(0, 2)))
    D('seat_heap0', seat_heap)
    D('seat_heap1', lambda w: seat_heap(w, 5, 7, 1.7))
    D('curtain_l', curtain)
    D('curtain_r', lambda w: curtain(w, -1, seed=3))
    D('pelmet', pelmet)
    D('sconce', sconce)
    D('sconce_house', lambda w: sconce(w, 'mains', rgb('#ffcf90')))
    D('rings', rings)
    D('way_out', way_out)
    D('leaf_wide', door_leaf)
    D('leaf_narrow', lambda w: door_leaf(w, .78, 2.24))
    D('leaf_street', lambda w: door_leaf(w, .83, 2.42))
    D('leaf_plain', lambda w: door_leaf(w, 1.04, 2.14, rgb('#6f8a7c')))
    D('leaf_half', lambda w: door_leaf(w, .73, 2.24, rgb('#6f8a7c')))
    D('globe', globe)
    D('reel', reel)
    D('reel_thin', lambda w: reel(w, .30, .38))
    D('projector', projector)
    D('projector_dead', lambda w: projector(w, rgb('#7a7466'), False))
    D('slides', slides, (.72, .60, 1.2))
    D('cans', cans)
    D('cans_tall', lambda w: cans(w, 11, 3))
    D('cans_low', lambda w: cans(w, 2, 8))
    D('reel_rack', reel_rack)
    D('splicer', splicer, (1.5, .62, .9))
    D('popcorn', popcorn)
    D('corn_heap', corn_heap)
    for i in range(3):
        D(f'tubs{i}', lambda w, i=i: tubs(w, i + 1, 2 + i))
        D(f'showcase{i}', lambda w, i=i: showcase(w, i + 1))
    D('till', till)
    D('rope', rope)
    D('post', lambda w: rope(w, 0))
    for k in ('tin', 'rust', 'magnet', 'plug', 'toast', 'screws'):
        D(f'poster_{k}', lambda w, k=k: poster(w, f'film_{k}'))
    D('ashtray', ashtray)
    D('tin_heart', tin_heart)
    D('moon', moon)
    D('cloud', cloud)
    D('magnet', magnet)
    D('horns', horns)
    D('weights', weights)
    D('star_table', star_table)
    D('costumes', costumes, (1.7, .5, 1.7))
    D('mail', mail, (1.1, .7, .6))
    D('lost', lost)
    D('bucket', bucket)
