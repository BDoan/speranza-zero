"""Pieces made for the machine hall: the rotor on the crane's hook, the main switch, lamps, charging cradles,
hard hats, and the most precious thing in the strong room. The same rules as in furnish.py: the front looks
to -y, wall pieces have the wall at y = 0, the floor is z = 0."""
import math
import random

import bpy  # noqa: F401  Comes first: it brings bmesh and mathutils.
from mathutils import Vector

from build import METAL, WOOD, rgb
from furnish import BRASS, COPPER, IVORY, LACQUER, OLDBRASS, PETROL, SIGNAL, SOOT, STEEL, SUN, WINE, R, T, around, bx, oval, picture, piece, shell, sheet, sign_number
from hotel_inside import pic

MOSS, BLOOD, GREEN, MILK = map(rgb, ('#5d8076', '#8a3a30', '#3e6b5c', '#ffe9c8'))
HATS = tuple(map(rgb, ('#e8b23a', '#e7e2d4', '#c9552e', '#e8b23a', '#4f7f9a')))


# ------------------------------------------------------------------ the great hall
@piece
def rotor(w, tint=MOSS):
    """What turns inside a generator, 4.9 m wide, hanging from two slings. Its lower rim is z = 0, the hook 3.7."""
    shell(w, [(1.86, .08), (2.12, .08), (2.12, 1.42), (1.86, 1.42)], 28, None, True, mat='plate', tint=tint)
    for i in range(20):
        a = 360 * i / 20
        m = R(a, 'Z') @ T(0, -2.28, .75)
        bx(w, 'metal', (.50, .32, 1.30), (0, 0, 0), COPPER, .02, m=m)
        bx(w, 'plate', (.34, .08, 1.50), (0, -.19, 0), tint, 0, m=m)
    for i in range(6):
        m = R(60 * i, 'Z')
        for z in (.30, 1.20):
            bx(w, 'plate', (1.55, .26, .10), (1.12, 0, z), tint, 0, m=m)
        bx(w, 'plate', (1.55, .06, .86), (1.12, 0, .75), tint, 0, m=m)
    w.lathe([(0, -1.5), (.20, -1.5), (.24, -1.42), (.24, -.35), (.46, -.25), (.46, 1.75), (.30, 1.85), (.30, 2.55), (.36, 2.60), (.36, 2.72), (0, 2.72)], 18, mat='steel')
    bx(w, 'plate', (2.6, .24, .30), (0, 0, 2.86), SUN, .02)
    for s in (-1, 1):
        picture(w, 'hazard', (1.5, .18), T(0, s * .1215, 2.86) @ R(90 + s * 90, 'Z'))
        w.beam('plain', (s * 1.18, 0, 2.95), (0, 0, 3.70), .06, .06, tint=SOOT)
        w.beam('plate', (s * 1.18, 0, 2.75), (s * 1.18, 0, 1.40), .08, .08, tint=SUN)
    w.round(2.45, 1.5, (0, 0, 0), METAL)


@piece
def marks(w, number):
    """The number of a generator, on three plates round its drum."""
    for a in (-30, 30, 180):
        sign_number(w, number, .46, around(a, 2.905, 1.30))


@piece
def high_lamp(w, chain=4.4, tint=GREEN):
    """An enamel lamp as large as an umbrella on its chain; the lower edge is z = 0. It burns when the mains are on."""
    shell(w, [(.80, 0), (.80, .03), (.62, .30), (.34, .46), (.24, .50), (.24, .74), (.12, .80), (.03, .82)], 18, mat='enamel', tint=tint, sharp=50)
    sheet_disc(w, .77, .02, 'plain', (.9, .88, .82))
    sheet_disc(w, .52, .012, 'mains', MILK)
    w.tube([(0, 0, .80), (0, 0, .80 + chain)], .022, 4, mat='plain', tint=SOOT, cap=False)
    w.torus(.10, .02, 10, 4, m=T(0, 0, .88) @ R(90, 'X'), mat='metal', tint=STEEL)


def sheet_disc(w, r, z, mat, tint, seg=18):
    """A round face that looks down."""
    pts = [(r * math.cos(-math.tau * i / seg), r * math.sin(-math.tau * i / seg), z) for i in range(seg)]
    w.flat(pts, [tuple(range(seg))], [(.5 + p[0] / r * .5, .5 + p[1] / r * .5) for p in pts], mat, tint, lit=False)


@piece
def red_lamp(w, mat='lamp', tint=rgb('#ff4326')):
    """A lamp behind bars that runs on its own battery. Wall piece, middle at z = 0. mat 'mains': it needs the main switch."""
    bx(w, 'iron', (.17, .04, .30), (0, -.02, 0), LACQUER, .01)
    w.lathe([(.055, -.11), (.062, -.08), (.062, .06), (.045, .10), (0, .115)], 9, m=T(0, -.105, -.01), mat=mat, tint=tint, lit=False)
    bx(w, 'metal', (.15, .14, .03), (0, -.105, -.13), STEEL, .006)
    for a in (-60, 0, 60):
        c, s = math.sin(math.radians(a)) * .085, -.105 - math.cos(math.radians(a)) * .085
        w.tube([(c, s, -.12), (c, s, .08), (c * .3, -.105 + (s + .105) * .3, .135)], .006, 3, mat='metal', tint=STEEL, cap=False)
    w.torus(.088, .006, 12, 3, m=T(0, -.105, -.01), mat='metal', tint=STEEL)


@piece
def cage_lamp(w):
    """A round lamp in a cage under a ceiling (z = 0); it burns when the mains are on."""
    w.lathe([(0, -.03), (.17, -.03), (.17, 0)], 12, mat='enamel', tint=GREEN)
    w.lathe([(0, -.17), (.09, -.15), (.13, -.09), (.13, -.03)], 12, mat='mains', tint=MILK, lit=False)
    for a in (0, 60, 120):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        w.tube([(c * .16, s * .16, -.02), (c * .155, s * .155, -.12), (0, 0, -.20), (-c * .155, -s * .155, -.12), (-c * .16, -s * .16, -.02)], .007, 3, mat='metal', tint=STEEL, cap=False)


@piece
def fan(w):
    """The wings of the fan in the east wall, 2 m from its axis, which is z. It turns when the mains are on."""
    w.lathe([(0, .16), (.16, .14), (.30, .04), (.30, -.18), (0, -.18)], 14, mat='plate', tint=SUN)
    for i in range(7):
        a = 360 * i / 7
        old, w.space = w.space, w.space @ R(a, 'Z')
        sheet(w, 1, 4, lambda u, v: (.26 + 1.74 * v, (u - .5) * (.42 + .62 * v) + .10 * v, (.5 - u) * (.34 - .16 * v) * 1.2), 'plate', MOSS, back=True)
        w.space = old


@piece
def clock(w, hours=8, minutes=31):
    """The clock over the end of the hall, 2 m wide. Wall piece, middle at z = 0. It stopped with the last shift."""
    shell(w, [(1.0, 0), (1.12, -.02), (1.12, .16), (1.02, .18), (1.0, .10)], 28, R(90, 'X'), mat='plate', tint=MOSS)
    pic(w, 'clock', (-1.0, -.10, -1.0), (1.0, -.10, -1.0), (1.0, -.10, 1.0), (-1.0, -.10, 1.0))
    for a, L, t in ((30 * hours + minutes / 2, .50, .075), (6 * minutes, .80, .05)):
        bx(w, 'iron', (t, .02, L), (0, 0, L * .42), LACQUER, 0, m=T(0, -.125 - .02 * (t < .06), 0) @ R(a, 'Y'))
    w.cyl(.07, .06, seg=10, bevel=0, m=T(0, -.14, 0) @ R(90, 'X'), mat='metal', tint=OLDBRASS)


@piece
def flat_car(w, tint=BLOOD):
    """A wagon for heavy things, 4.8 m along y, 2.3 m wide, its deck 0.95 m high."""
    for s in (-1, 1):
        bx(w, 'plate', (.14, 4.6, .30), (s * .86, 0, .70), tint, 0)
        for y in (-1.5, 1.5):
            w.lathe([(0, -.05), (.42, -.05), (.42, -.02), (.36, 0), (.36, .08), (0, .08)], 16, m=T(s * .72, y, .42) @ R(90 * s, 'Y'), mat='steel')
            bx(w, 'iron', (.12, .30, .26), (s * .98, y, .42), SOOT, .02)
        for x in (-.62, .62):
            w.cyl(.14, .22, seg=10, bevel=0, m=T(x, s * 2.46, .70) @ R(90, 'X'), mat='steel')
    for y in (-2.25, 0, 2.25):
        bx(w, 'plate', (2.2, .16, .22), (0, y, .72), tint, 0)
    for i in range(11):
        bx(w, 'planks', (2.3, .41, .08), (0, -2.15 + i * .43, .90), None, 0)
    w.solid((2.3, 4.8, .95), (0, 0, .475), 0, WOOD)


@piece
def drum(w, standing=True, tint=rgb('#c9a878'), cable=SOOT):
    """A wooden drum full of cable, 1.7 m high. standing: on its rim, axis along x; otherwise it lies like a table."""
    m = T(0, 0, .85) @ R(90, 'Y') if standing else T(0, 0, .48)
    for s in (-1, 1):
        w.lathe([(0, s * .42 - .035), (.85, s * .42 - .035), (.85, s * .42 + .035), (0, s * .42 + .035)], 18, m=m, mat='planks', tint=tint)
    w.lathe([(.60, -.385), (.64, -.30), (.62, -.2), (.645, -.1), (.62, 0), (.645, .1), (.62, .2), (.64, .30), (.60, .385)], 16, m=m, mat='iron', tint=cable)
    for i in range(6):
        a = math.tau * i / 6
        for s in (-1, 1):
            w.cyl(.03, .03, seg=6, bevel=0, m=m @ T(.38 * math.cos(a), .38 * math.sin(a), s * .465), mat='metal', tint=STEEL)
    if standing:
        w.solid((.9, 1.5, 1.6), (0, 0, .8), 0, WOOD)
    else:
        w.round(.8, .92, (0, 0, 0), WOOD)


# ------------------------------------------------------------------ control room
@piece
def main_switch(w, on=False):
    """The switch for everything: a slate board with three copper knives and one long handle, 1.3 m wide, 2.5 m high. Wall piece."""
    bx(w, 'plate', (1.34, .10, 1.70), (0, -.05, 1.62), PETROL, .02)
    bx(w, 'iron', (1.16, .04, 1.46), (0, -.115, 1.60), rgb('#3b4147'), .008)
    for s in (-1, 1):
        for z in (.86, 2.38):
            w.cyl(.03, .03, seg=6, bevel=0, m=T(s * .61, -.105, z) @ R(90, 'X'), mat='metal', tint=BRASS)
        picture(w, f'gauge{(s + 1) // 2}', (.30, .30), T(s * .33, -.142, 2.13))
        w.torus(.155, .018, 16, 4, m=T(s * .33, -.14, 2.13) @ R(90, 'X'), mat='metal', tint=BRASS)
    w.lathe([(.05, 0), (.05, .03), (.03, .06), (0, .07)], 10, m=T(0, -.135, 2.13) @ R(90, 'X'), mat='lamp', tint=rgb('#58e08a') if on else rgb('#ff4326'), lit=False)
    low, high = 1.10, 1.78
    for x in (-.34, 0, .34):
        for z in (low, high):
            bx(w, 'metal', (.15, .05, .16), (x, -.155, z), COPPER, .008)
            for s in (-1, 1):
                bx(w, 'metal', (.018, .13, .12), (x + s * .034, -.21, z), COPPER, 0)
    a = 0 if on else -128
    m = T(0, -.21, low) @ R(-a, 'X')
    for x in (-.34, 0, .34):
        bx(w, 'metal', (.03, .055, .74), (x, 0, .35), COPPER, .004, m=m)
    bx(w, 'enamel', (.86, .07, .07), (0, -.03, .52), BLOOD, .012, m=m)
    w.tube([m @ Vector(p) for p in ((0, -.03, .52), (0, -.12, .60), (0, -.14, .98))], .024, 7, mat='metal', tint=STEEL)
    w.lathe([(0, 0), (.045, .02), (.055, .10), (.04, .24), (.05, .30), (.03, .34), (0, .35)], 10, m=m @ T(0, -.14, .88), mat='enamel', tint=BLOOD)
    picture(w, 'hazard', (1.16, .10), T(0, -.142, .93))
    for x in (-.34, 0, .34):
        w.tube([(x, -.09, .80), (x, -.09, .0)], .045, 6, mat='iron', tint=SOOT, cap=False)
    w.solid((1.3, .16, 2.4), (0, -.08, 1.2), 0, METAL)


@piece
def hat(w, tint=HATS[0]):
    """A hard hat, lying on whatever is under it."""
    w.loft([oval(.118, .142, .025, 12), oval(.116, .140, .06, 12), oval(.100, .124, .105, 12), oval(.062, .080, .135, 12), oval(.012, .016, .145, 12)], mat='enamel', tint=tint)
    w.loft([oval(.128, .170, .018, 12, y=-.012), oval(.130, .173, .026, 12, y=-.012), oval(.114, .138, .032, 12)], mat='enamel', tint=tint)
    bx(w, 'enamel', (.022, .22, .012), (0, 0, .143), tint, .004)


@piece
def hat_rack(w):
    """Five hooks and four hats, 1.8 m wide, middle at 1.7 m. Wall piece."""
    bx(w, 'wood', (1.8, .025, .16), (0, -.013, 1.72), rgb('#8a5f42'), .006)
    bx(w, 'wood', (1.8, .24, .025), (0, -.12, 1.83), rgb('#8a5f42'), .006)
    old = w.space
    for i, x in enumerate((-.72, -.36, 0, .36, .72)):
        w.tube([(x, -.02, 1.70), (x, -.10, 1.68), (x, -.11, 1.73)], .008, 4, mat='metal', tint=OLDBRASS)
        if i == 3:
            continue
        w.space = old @ T(x, -.125, 1.842) @ R((14, -20, 6, 0, 32)[i], 'Z')
        hat(w, HATS[i])
    w.space = old


# ------------------------------------------------------------------ crew
@piece
def mess_table(w, tint=rgb('#b58a62')):
    """A long table with its two benches, 2.2 x 1.7 m."""
    bx(w, 'wood', (2.2, .74, .05), (0, 0, .75), tint, .008)
    for s in (-1, 1):
        bx(w, 'wood', (2.2, .30, .045), (0, s * .68, .45), tint, .008)
        x = s * .82
        w.beam('plate', (x, -.70, .40), (x, .70, .40), .05, .06, tint=MOSS)
        for t in (-1, 1):
            w.beam('plate', (x, t * .62, 0), (x, t * .20, .73), .05, .06, tint=MOSS)
    w.beam('plate', (-.82, 0, .40), (.82, 0, .40), .04, .05, tint=MOSS)
    w.solid((2.2, .78, .78), (0, 0, .39), 0, WOOD)
    for s in (-1, 1):
        w.solid((2.2, .32, .47), (0, s * .68, .235), 0, WOOD, 2)


@piece
def plates(w, seed=1):
    """Tin plates, mugs and spoons that nobody washed, for a table 0.8 m high."""
    r = w.luck
    for i in range(4):
        x, y = -.80 + i * .52 + r.uniform(-.08, .08), (-.2, .2)[i % 2]
        w.lathe([(0, .775), (.09, .775), (.125, .795), (.118, .797), (.085, .782), (0, .782)], 12, m=T(x, y, 0), mat='metal', tint=STEEL)
        w.lathe([(.034, .775), (.038, .86), (.033, .86), (.030, .79), (0, .79)], 8, m=T(x + .2, y * .6, 0), mat='enamel', tint=(IVORY, MOSS)[i % 2])


@piece
def shower(w):
    """A shower with a tray and a rose, 0.9 m. Wall piece."""
    bx(w, 'enamel', (.90, .86, .10), (0, -.44, .05), IVORY, .02)
    w.tube([(0, -.05, .95), (0, -.05, 2.10), (0, -.22, 2.20), (0, -.30, 2.14)], .014, 6, mat='metal', tint=STEEL)
    w.lathe([(0, .0), (.10, .0), (.03, .07), (0, .07)], 10, m=T(0, -.30, 2.07), mat='metal', tint=STEEL)
    for s in (-1, 1):
        w.lathe([(0, 0), (.035, 0), (.035, .05), (0, .05)], 7, m=T(s * .09, -.03, 1.05) @ R(90, 'X'), mat='enamel', tint=(WINE, PETROL)[s > 0])
    for s in (-1, 1):
        bx(w, 'enamel', (.03, .90, 1.95), (s * .48, -.45, 1.05), rgb('#c9d6cf'), 0)
        w.solid((.05, .9, 1.95), (s * .48, -.45, 1.0), 0, METAL)


BOARDS = ((.67, -1.1, 1.1), (1.10, -.05, 1.05), (1.33, -1.12, -.15), (1.76, -.05, 1.05))      # of the wide shelf: height, from x to x


@piece
def goods(w, seed=1):
    """Tins, jars and boxes for the wide shelf, every tin of the same soup."""
    r = random.Random(seed)
    for z, x0, x1 in BOARDS:
        x = x0 + .12
        while x < x1 - .16:
            k = r.random()
            if k < .36:
                s = r.uniform(.22, .34)
                h = r.uniform(.16, .30)
                if x + s > x1:
                    break
                bx(w, 'planks' if r.random() < .5 else 'cloth', (s, r.uniform(.24, .36), h), (x + s / 2, r.uniform(-.08, .08), z + h / 2), rgb('#c2a077') if r.random() < .6 else MOSS, 0, (0, 0, r.uniform(-9, 9)))
                x += s + r.uniform(.03, .14)
            elif k < .80:
                for y in (-.16, .0, .16):
                    if r.random() < .8:
                        for j in range(r.choice((1, 1, 2, 2))):
                            w.lathe([(0, 0), (.05, 0), (.05, .13), (0, .13)], 7, m=T(x + .06, y + r.uniform(-.02, .02), z + .13 * j), mat='enamel', tint=(BLOOD, BLOOD, SUN)[r.randrange(3)])
                x += .14
            else:
                x += r.uniform(.10, .30)


# ------------------------------------------------------------------ cellar
@piece
def cradle(w):
    """Where a Warden sleeps while it is charged: a low plate and a frame with lamps behind it, 2.6 m wide. Wall piece."""
    bx(w, 'plate', (2.6, 2.3, .12), (0, -1.25, .06), rgb('#4b5452'), .015)
    for s in (-1, 1):
        picture(w, 'hazard', (2.3, .11), T(s * 1.306, -1.25, .06) @ R(90 * s, 'Z'))
        bx(w, 'plate', (.24, .30, 2.5), (s * 1.12, -.20, 1.25), SUN, .02)
        w.tube([(s * 1.0, -.30, 2.2), (s * .72, -.62, 1.95), (s * .52, -.95, 1.35), (s * .45, -1.05, .85)], .045, 6, mat='iron', tint=SOOT)
        w.lathe([(0, 0), (.09, .02), (.09, .16), (.05, .20), (0, .20)], 9, m=T(s * .45, -1.05, .68), mat='metal', tint=COPPER)
    picture(w, 'hazard', (2.5, .11), T(0, -2.405, .06))
    bx(w, 'plate', (2.5, .26, .34), (0, -.20, 2.36), SUN, .02)
    bx(w, 'paint', (1.5, .16, .90), (0, -.10, 1.65), PETROL, .02)
    picture(w, 'rack', (.7, .74), T(-.33, -.1815, 1.65), (0, .2, 1, .5))
    picture(w, 'volt', (.34, .34), T(.42, -.1815, 1.80))
    for i in range(3):
        bx(w, 'lamp', (.09, .03, .05), (.24 + i * .17, -.195, 1.44), (rgb('#ffb43c'), rgb('#ff5a36'), rgb('#ffb43c'))[i], 0, lit=False)
    w.solid((2.6, 2.3, .12), (0, -1.25, .06), 0, METAL, 2)
    for s in (-1, 1):
        w.solid((.24, .30, 2.5), (s * 1.12, -.20, 1.25), 0, METAL)
    w.solid((2.5, .26, 1.4), (0, -.14, 1.85), 0, METAL)


# ------------------------------------------------------------------ strong room
@piece
def light_bulb(w, there=True):
    """The last bulb of the works on a velvet cushion: a pillar 1.05 m high. It still burns."""
    w.lathe([(0, 0), (.30, 0), (.30, .08), (.24, .12), (.20, .20), (.20, .84), (.24, .92), (.30, .96), (.30, 1.02), (0, 1.02)], 18, mat='marble', tint=IVORY)
    w.lathe([(.27, 1.02), (.29, 1.02), (.29, 1.05), (.27, 1.05)], 18, mat='metal', tint=BRASS)
    w.loft([oval(.17, .17, 1.03, 12, 5), oval(.19, .19, 1.075, 12, 4), oval(.15, .15, 1.115, 12, 4), oval(.03, .03, 1.10, 12, 3)], mat='cloth', tint=WINE)
    w.solid((.6, .6, 1.3), (0, 0, .65), 0, METAL)
    if not there:
        return
    m = T(0, 0, 1.14) @ R(62, 'Y')
    w.lathe([(0, -.01), (.020, 0), (.022, .055), (.030, .07), (.052, .11), (.058, .145), (.045, .185), (.020, .205), (0, .208)], 12, m=m, mat='lamp', tint=rgb('#ffcf7a'), lit=False)
    w.lathe([(0, -.012), (.021, -.002), (.024, .058), (0, .058)], 10, m=m, mat='metal', tint=BRASS)


@piece
def bars(w, n=3):
    """A pile of copper bars on a pallet, 1.2 x 0.8 m."""
    for i in range(3):
        bx(w, 'planks', (1.2, .10, .10), (0, -.33 + i * .33, .05), None, 0)
    for i in range(5):
        bx(w, 'planks', (.16, .84, .025), (-.50 + i * .25, 0, .112), None, 0)
    for k in range(n):
        for i in range(5 - k):
            y = (i - (4 - k) / 2) * .155
            w.prism([(-.065, 0), (.065, 0), (.045, .09), (-.045, .09)], 1.02 - .03 * k, bevel=.006, m=T(0, y, .127 + .092 * k) @ R(90, 'Z'), axis='Y', mat='metal', tint=COPPER)
    w.solid((1.2, .84, .13 + .092 * n), (0, 0, (.13 + .092 * n) / 2), 0, METAL)


@piece
def flap(w):
    """What a sleeping machine leaves behind: a mat of cables and an oil pan, 1.4 m."""
    r = w.luck
    for i in range(5):
        a = r.uniform(0, math.tau)
        p = [Vector((math.cos(a + t * .9) * (.2 + t * .22), math.sin(a + t * .9) * (.2 + t * .22), .03)) for t in range(4)]
        w.tube(p, .022, 4, mat='iron', tint=SOOT, cap=False)
    w.lathe([(0, .01), (.26, .01), (.30, .09), (.28, .09), (.25, .03), (0, .03)], 14, mat='metal', tint=SIGNAL)


# ------------------------------------------------------------------ lift
@piece
def platform(w):
    """What the freight lift carries: 4.2 x 3.8 m, open to the west, its top at z = 0. It moves in the game."""
    L, D = 4.2, 3.8
    bx(w, 'plate', (L, D, .05), (0, 0, -.025), rgb('#5a625e'), 0)
    for y in (-D / 2 + .1, 0, D / 2 - .1):
        bx(w, 'plate', (L, .14, .26), (0, y, -.18), SUN, 0)
    for x in (-L / 2 + .08, 0, L / 2 - .08):
        bx(w, 'plate', (.14, D, .22), (x, 0, -.16), SUN, 0)
    picture(w, 'hazard', (D, .26), T(-L / 2 - .004, 0, -.15) @ R(-90, 'Z'))
    for s in (-1, 1):
        w.rail([(-L / 2 + .06, s * (D / 2 - .06), 0), (L / 2 - .06, s * (D / 2 - .06), 0)], 1.1, 1.4, SUN, 'plain', solid=False)
        bx(w, 'plate', (L, .03, .16), (0, s * (D / 2 - .03), .08), SUN, 0)
    w.rail([(L / 2 - .06, -D / 2 + .06, 0), (L / 2 - .06, D / 2 - .06, 0)], 1.1, 1.3, SUN, 'plain', solid=False)
    bx(w, 'plate', (.03, D, .16), (L / 2 - .03, 0, .08), SUN, 0)
    # The post with its lever.
    bx(w, 'plate', (.16, .16, .95), (1.62, -1.35, .475), SUN, .01)
    bx(w, 'paint', (.34, .30, .34), (1.58, -1.35, 1.08), PETROL, .02)
    w.tube([(1.44, -1.35, 1.12), (1.28, -1.35, 1.30)], .02, 6, mat='metal', tint=STEEL)
    w.lathe([(0, -.035), (.035, 0), (0, .035)], 8, m=T(1.27, -1.35, 1.32), mat='paint', tint=SIGNAL)
    for i, c in enumerate(('#58e08a', '#ff4326')):
        bx(w, 'mains', (.02, .06, .06), (1.405, -1.42 + i * .14, 1.0), rgb(c), 0, lit=False)


@piece
def call_box(w):
    """Two buttons that call the freight lift, and a lamp over them. Wall piece, middle at z = 0."""
    bx(w, 'paint', (.22, .10, .40), (0, -.05, 0), SUN, .012)
    bx(w, 'iron', (.17, .012, .27), (0, -.104, -.045), LACQUER, 0)
    for z, c in ((.02, GREEN), (-.10, BLOOD)):
        w.lathe([(.048, 0), (.048, .012), (.038, .03), (0, .03)], 10, m=T(0, -.108, z) @ R(90, 'X'), mat='enamel', tint=c)
    w.lathe([(.034, 0), (.034, .02), (.018, .045), (0, .05)], 9, m=T(0, -.10, .145) @ R(90, 'X'), mat='mains', tint=rgb('#58e08a'), lit=False)
    w.tube([(0, -.05, .20), (0, -.05, 1.3)], .018, 5, mat='metal', tint=STEEL, cap=False)


@piece
def gate(w, folded=False, wide=3.6, high=2.2):
    """A folding gate across the way into the lift, its middle at x = 0. Folded it hangs at one side."""
    n = 9
    a, b = (-wide / 2 + .06, wide / 2 - .06) if not folded else (-wide / 2 + .06, -wide / 2 + .66)
    at = [a + (b - a) * i / n for i in range(n + 1)]
    for i, x in enumerate(at):
        bx(w, 'plain', (.035, .03, high - .1), (x, 0, high / 2 + .02), SUN if i % 2 else rgb('#5a625e'), 0)
    for x0, x1 in zip(at, at[1:]):
        for z in (.16, .16 + (high - .34) / 2):
            for s in (0, 1):
                p, q = (x0, .018 if s else -.018, z + s * (high - .34) / 2), (x1, .018 if s else -.018, z + (1 - s) * (high - .34) / 2)
                w.beam('plain', p, q, .024, .012, tint=rgb('#5a625e'), up=(0, 1, 0))
    for z in (.03, high):
        bx(w, 'plate', (wide, .07, .05), (0, 0, z), SUN, 0)
