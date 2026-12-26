"""Furniture that only the base has: the great wheel of the cableway, the hearth, a dog's three homes, shelves for the
stash, the still, the board with jobs. Pieces face -y and stand on the floor, like those of furnish.py."""
import math

from mathutils import Vector

from build import METAL, STONE, WOOD, rgb
from furnish import BRASS, COPPER, IRON, IVORY, MOSS, OAK, OLDBRASS, PINE, R, SEA, SIGNAL, SOOT, STEEL, SUN, T, WALNUT, WINE, bottle, bx, heap, picture, piece, pillow

BLANKET, STRAW, SLATE = map(rgb, ('#b5523b', '#c9a45c', '#4a5557'))
RED = rgb('#a8402f')


@piece
def wheel(w, r=1.7):
    """What the rope runs round, lying flat; its middle is the middle of the piece."""
    w.torus(r, .10, 40, 8, mat='paint', tint=SIGNAL)
    w.torus(r + .06, .035, 40, 6, mat='iron', tint=SOOT)
    w.torus(r * .5, .045, 24, 6, mat='paint', tint=SIGNAL)
    for i in range(6):
        a = math.tau * i / 6
        w.beam('paint', (.22 * math.cos(a), .22 * math.sin(a), 0), ((r - .06) * math.cos(a), (r - .06) * math.sin(a), 0), .12, .16, tint=SIGNAL)
    w.cyl(.30, .34, seg=16, mat='metal', tint=STEEL)
    w.cyl(.12, .60, seg=12, mat='iron', tint=SOOT)


@piece
def motor(w):
    """Turns the wheel from above: hangs under two beams, its foot at 0."""
    w.cyl(.36, .9, seg=16, m=T(0, 0, .45), mat='paint', tint=SEA)
    for i in range(8):
        a = math.tau * i / 8
        bx(w, 'paint', (.05, .05, .7), (.38 * math.cos(a), .38 * math.sin(a), .45), SEA, 0, rot=(0, 0, math.degrees(a)))
    w.cyl(.22, .14, seg=14, m=T(0, 0, .97), mat='iron', tint=SOOT)
    bx(w, 'paint', (1.5, .16, .16), (0, 0, 1.05), SLATE, .01)


@piece
def hood(w, up=4.4):
    """A copper hood over the hearth, with a pipe through the roof. Its lower edge at 0."""
    w.lathe([(1.12, 0), (1.16, .05), (1.10, .10), (.62, .52), (.30, .86), (.20, 1.05), (.20, up)], 24, cap=False, mat='metal', tint=COPPER)
    w.lathe([(1.08, .04), (.58, .50), (.24, .86), (0, .9)], 24, cap=False, mat='iron', tint=SOOT)
    for z, r in ((.07, 1.15), (1.05, .215), (2.6, .215)):
        w.torus(r, .022, 24, 5, m=T(0, 0, z), mat='metal', tint=OLDBRASS)


@piece
def logs(w):
    """Firewood in a neat heap."""
    k = 0
    for j in range(4):
        for i in range(7 - j):
            x, z, r = -.66 + i * .2 + j * .1, .10 + j * .175, .085 + .02 * ((k * 7) % 3) / 2
            w.cyl(r, .48, seg=8, bevel=0, axis='Y', m=T(x, .02 * ((k * 5) % 3 - 1), z), mat='wood', tint=(WALNUT, OAK, PINE)[k % 3])
            k += 1
    w.solid((1.4, .5, .7), (0, 0, .35), 0, WOOD)


def bowl(w, x, y, food):
    w.lathe([(0, .012), (.10, .012), (.12, .05), (.125, .07), (.15, 0), (0, 0)], 16, m=T(x, y, 0), mat='paint', tint=RED)
    w.lathe([(0, .055), (.09, .05), (.115, .045)], 12, m=T(x, y, 0), cap=False, mat='cloth' if food else 'metal', tint=WALNUT if food else STEEL)


@piece
def basket(w):
    """Where the dog sleeps at first: a wicker basket with a blanket somebody misses."""
    for i in range(6):
        w.torus(.50 + .012 * (i % 2), .032, 28, 5, m=T(0, 0, .035 + i * .038) @ R(i * 9, 'Z'), mat='wood', tint=(OAK, PINE)[i % 2])
    w.cyl(.47, .05, seg=20, bevel=0, m=T(0, 0, .03), mat='wood', tint=OAK)
    heap(w, (.80, .80), .10, T(0, 0, .07), tint=BLANKET, seed=4)
    bowl(w, .72, -.30, True)
    bowl(w, .74, .06, False)


@piece
def kennel(w):
    """A house of planks with a name over the door, 1.5 x 1.3 m."""
    W, D, H = 1.30, 1.25, .86
    bx(w, 'wood', (W + .16, D + .16, .10), (0, 0, .05), WALNUT, .01)
    for sx in (-1, 1):
        for i in range(4):
            bx(w, 'wood', (.045, D, .205), (sx * W / 2, 0, .20 + i * .212), (OAK, PINE)[i % 2], .004)
    for i in range(4):
        bx(w, 'wood', (W, .045, .205), (0, D / 2, .20 + i * .212), (OAK, PINE)[i % 2], .004)
    for sx in (-1, 1):
        bx(w, 'wood', (.30, .045, .84), (sx * (W / 2 - .15), -D / 2, .52), OAK, .004)
    w.prism([(-W / 2 - .02, .72), (-.35, .72), (-.24, .88), (0, .95), (.24, .88), (.35, .72), (W / 2 + .02, .72), (W / 2 + .02, .94), (0, 1.42), (-W / 2 - .02, .94)], .045, .002, m=T(0, -D / 2, 0), axis='Y', mat='wood', tint=PINE)
    w.prism([(-W / 2, .94), (W / 2, .94), (0, 1.42)], .045, .002, m=T(0, D / 2, 0), axis='Y', mat='wood', tint=PINE)
    for s in (-1, 1):
        for i in range(4):
            bx(w, 'paint', (.225, D + .34, .035), (s * (.10 + i * .195), 0, 1.445 - i * .143 - .05), RED, .004, rot=(0, s * 36, 0))
    bx(w, 'paint', (.62, .02, .15), (0, -D / 2 - .035, 1.08), IVORY, .004)
    w.prism([(-.17, -.02), (.17, -.02), (.17, .02), (-.17, .02)], .012, 0, m=T(0, -D / 2 - .05, 1.08), axis='Y', mat='paint', tint=WINE)
    for sx in (-1, 1):
        for sz in (-1, 1):
            w.cyl(.028, .012, seg=10, bevel=0, axis='Y', m=T(sx * .18, -D / 2 - .05, 1.08 + sz * .022), mat='paint', tint=WINE)
    heap(w, (1.0, .9), .12, T(0, .1, .10), tint=BLANKET, seed=2)
    bowl(w, -.95, -.55, True)
    bowl(w, -.95, -.15, False)
    w.solid((W, D, 1.3), (0, 0, .65), 0, WOOD)


@piece
def palace(w):
    """The same with a tower, a lamp and a dish: the dog has done well."""
    kennel.__wrapped__(w)
    x, y = .86, .30
    w.cyl(.34, 1.75, seg=14, bevel=0, m=T(x, y, .875), mat='wood', tint=PINE)
    for z in (.35, 1.0, 1.62):
        w.torus(.345, .022, 20, 5, m=T(x, y, z), mat='metal', tint=OLDBRASS)
    w.lathe([(.46, 1.72), (.05, 2.42), (0, 2.45)], 14, m=T(x, y, 0), mat='paint', tint=RED)
    w.tube([(x, y, 2.40), (x, y, 2.86)], .012, 5, mat='iron', tint=SOOT)
    w.prism([(0, 2.60), (.40, 2.68), (.0, 2.84)], .014, 0, m=T(x, y, 0), axis='Y', mat='cloth', tint=WINE)
    bx(w, 'lamp', (.16, .02, .22), (x, y - .345, 1.30), (1, .72, .36), 0, lit=False)
    w.lathe([(0, 0), (.10, .015), (.20, .06), (.25, .11)], 14, cap=False, m=T(-.42, .2, 1.36) @ R(58, 'X'), mat='paint', tint=IVORY)
    w.tube([(-.42, .2, 1.18), (-.42, .2, 1.38)], .018, 5, mat='iron', tint=SOOT)
    w.solid((.66, .66, 1.8), (x, y, .9), 0, WOOD)


@piece
def rack(w, kind=0):
    """A steel shelf, 2.0 x 0.62 x 2.1 m, with what one keeps for later. kind: which things."""
    W, D, H = 2.0, .62, 2.1
    for sx in (-1, 1):
        for sy in (-1, 1):
            bx(w, 'paint', (.05, .05, H), (sx * (W / 2 - .025), sy * (D / 2 - .025), H / 2), SEA, 0)
    heights = (.14, .78, 1.42, 2.02)
    for z in heights:
        bx(w, 'metal', (W, D, .035), (0, 0, z), STEEL, .004)
    ink = [rgb(c) for c in ('#5f7f6a', '#b87a3c', '#4a6f86', '#8c3f35', '#c7a24a', '#6f6a5c')]
    for j, z in enumerate(heights[:3]):
        x, k = -W / 2 + .08, 0
        while x < W / 2 - .24:
            q = (kind * 31 + j * 17 + k * 7) % 12
            a = .24 + .05 * (q % 5)
            if x + a > W / 2 - .05:
                break
            h, c = .20 + .05 * (q % 6), ink[(q + j + kind) % 6]
            if q in (3, 8):
                w.cyl(a * .46, h, seg=12, m=T(x + a / 2, -.02, z + .018 + h / 2), mat='paint', tint=c)
                w.torus(a * .46, .012, 12, 4, m=T(x + a / 2, -.02, z + .02 + h * .72), mat='iron', tint=SOOT)
            elif q == 5:
                for i in range(3):
                    bottle(w, T(x + .07 + i * .10, -.05 + .03 * (i % 2), z + .018), i % 2, h=.28)
                a = .34
            else:
                bx(w, 'paint' if q % 2 else 'wood', (a, D * .78, h), (x + a / 2, 0, z + .018 + h / 2), c if q % 2 else (OAK, PINE)[q % 4 // 2], .015)
                bx(w, 'iron', (a + .012, .03, .03), (x + a / 2, -D * .39, z + .018 + h * .66), SOOT, 0)
            x += a + .05
            k += 1
    heap(w, (.9, .5), .16, T(-.4, 0, 2.04), tint=(MOSS, BLANKET, WINE, SEA)[kind % 4], seed=kind)
    w.solid((W, D, H), (0, 0, H / 2), 0, METAL)


@piece
def still(w):
    """Dr. Seva's still, 1.7 x 0.7 m and 1.9 m high: whatever comes out is good for you."""
    bx(w, 'wood', (1.7, .70, .06), (0, 0, .82), OAK, .008)
    for sx in (-1, 1):
        for sy in (-1, 1):
            bx(w, 'wood', (.07, .07, .80), (sx * .78, sy * .28, .40), OAK, 0)
    w.lathe([(0, .85), (.20, .85), (.27, .95), (.27, 1.15), (.18, 1.34), (.07, 1.44), (.06, 1.62)], 18, m=T(-.42, 0, 0), mat='metal', tint=COPPER)
    pts = [(-.42, 0, 1.60), (-.40, 0, 1.76), (-.25, 0, 1.82), (.05, 0, 1.70), (.18, 0, 1.55)]
    for i in range(26):
        a = i * .9
        pts.append((.32 + .13 * math.cos(a), .13 * math.sin(a), 1.50 - i * .019))
    w.tube(pts + [(.48, -.18, 1.00)], .016, 6, mat='metal', tint=COPPER)
    w.lathe([(.20, .96), (.205, 1.56)], 16, cap=False, m=T(.32, 0, 0), mat='metal', tint=(.55, .72, .70))
    for i, c in enumerate(('#6fae5a', '#c4553a', '#d8b13a', '#4a8fb0')):
        bottle(w, T(.62 + .1 * (i % 2), -.22 + .13 * i, .85), i % 2, rgb(c), .24)
    w.lathe([(0, .01), (.13, .01), (.15, .28), (.14, .30)], 12, m=T(.48, -.2, .85), mat='metal', tint=STEEL)
    w.cyl(.12, .10, seg=10, m=T(-.42, 0, .70), mat='iron', tint=SOOT)
    w.solid((1.7, .70, 1.3), (0, 0, .65), 0, METAL)


@piece
def press(w):
    """A drill and a lathe on one table, 2.0 x 0.8 m: from here on Bram is dangerous."""
    bx(w, 'paint', (2.0, .74, .80), (0, 0, .42), SLATE, .02)
    bx(w, 'metal', (2.04, .78, .05), (0, 0, .845), STEEL, .006)
    bx(w, 'paint', (.36, .34, .34), (-.74, .02, 1.05), SEA, .02)
    w.cyl(.12, .08, seg=14, axis='X', m=T(-.52, .02, 1.08), mat='metal', tint=STEEL)
    bx(w, 'paint', (.18, .24, .24), (.10, .02, 1.00), SEA, .02)
    w.tube([(-.50, .02, 1.08), (.02, .02, 1.08)], .035, 8, mat='metal', tint=BRASS)
    for y in (-.08, .12):
        w.tube([(-.55, y, .90), (.22, y, .90)], .018, 6, mat='metal', tint=STEEL)
    w.cyl(.05, 1.0, seg=10, m=T(.70, .16, 1.36), mat='metal', tint=STEEL)
    bx(w, 'paint', (.26, .50, .28), (.70, -.02, 1.72), SIGNAL, .03)
    w.cyl(.03, .26, seg=8, m=T(.70, -.16, 1.48), mat='metal', tint=STEEL)
    w.cyl(.17, .03, seg=16, m=T(.70, -.10, 1.10), mat='iron', tint=SOOT)
    for i in range(3):
        a = math.tau * i / 3 + .4
        w.tube([(.84, -.02, 1.72), (.86, -.02 + .20 * math.cos(a), 1.72 + .20 * math.sin(a))], .010, 5, mat='iron', tint=SOOT)
    for i in range(3):
        bx(w, 'metal', (.52, .02, .19), (-.60, -.375, .20 + i * .23), STEEL, .006)
    w.solid((2.0, .78, .9), (0, 0, .45), 0, METAL)
    w.solid((.4, .5, .9), (.70, .05, 1.35), 0, METAL)


@piece
def gunboard(w, W=2.4):
    """Pegs on the wall for guns: the game hangs them there. Its lower edge at 0, 1.2 m high."""
    bx(w, 'wood', (W, .04, 1.2), (0, 0, .6), WALNUT, .006)
    for z in (.02, 1.18):
        bx(w, 'wood', (W + .06, .06, .05), (0, 0, z), OAK, .006)
    for j in range(3):
        for i in range(2):
            for s in (-.22, .22):
                x = (i - .5) * 1.16 + s
                w.tube([(x, -.02, .22 + j * .36), (x, -.12, .22 + j * .36), (x, -.14, .25 + j * .36)], .011, 5, mat='metal', tint=BRASS)


@piece
def vat(w):
    """A copper kettle on its own fire, big enough for everybody."""
    w.lathe([(0, .30), (.30, .32), (.46, .48), (.52, .74), (.50, .92), (.55, .95), (.53, .97)], 22, cap=False, mat='metal', tint=COPPER)
    w.lathe([(0, .86), (.49, .86)], 22, cap=False, mat='cloth', tint=rgb('#efc862'))
    for i in range(3):
        a = math.tau * i / 3
        w.tube([(.30 * math.cos(a), .30 * math.sin(a), .36), (.42 * math.cos(a), .42 * math.sin(a), 0)], .025, 6, mat='iron', tint=SOOT)
    w.tube([(.1, 0, .80), (.34, .30, 1.42)], .022, 6, mat='wood', tint=PINE)
    for s in (-1, 1):
        w.torus(.08, .014, 12, 5, m=T(s * .56, 0, .84) @ R(90, 'X'), mat='iron', tint=SOOT)
    w.solid((.95, .95, .95), (0, 0, .48), 0, METAL)


@piece
def antenna(w, dishes=1):
    """A mast on a tripod that listens to robots."""
    for i in range(3):
        a = math.tau * i / 3 + .5
        w.tube([(0, 0, 1.0), (.62 * math.cos(a), .62 * math.sin(a), 0)], .025, 6, mat='metal', tint=STEEL)
    w.tube([(0, 0, .8), (0, 0, 4.2 + dishes * .8)], [.045, .025], 8, mat='metal', tint=STEEL)
    for k in range(dishes):
        z, a = 2.2 + k * 1.0, 40 - k * 75
        m = T(0, 0, z) @ R(a, 'Z') @ T(0, -.12, 0) @ R(68, 'X')
        w.lathe([(0, 0), (.22, .03), (.42, .11), (.54, .20)], 18, cap=False, m=m, mat='paint', tint=IVORY)
        w.tube([tuple(m @ Vector((0, 0, .02))), tuple(m @ Vector((0, 0, .34)))], .012, 5, mat='iron', tint=SOOT)
        w.ball(.04, 8, 6, m=m @ T(0, 0, .36), mat='paint', tint=SIGNAL)
    for i in range(5):
        L = 1.0 - i * .13
        z = 3.5 + dishes * .8 - .0 + i * .12
        w.tube([(-L / 2, 0, z), (L / 2, 0, z)], .010, 4, mat='metal', tint=STEEL)
    w.solid((.7, .7, 1.2), (0, 0, .6), 0, METAL)


@piece
def ball(w):
    w.ball(.075, 12, 8, mat='cloth', tint=rgb('#c9d64a'))


@piece
def trophies(w):
    """A cabinet without glass: whatever is worth showing stands in it. 1.8 m wide."""
    W, D, H = 1.8, .36, 1.9
    for s in (-1, 1):
        bx(w, 'wood', (.05, D, H), (s * (W / 2 - .025), 0, H / 2), WALNUT, .004)
    bx(w, 'wood', (W, .02, H), (0, D / 2 - .01, H / 2), WALNUT, 0)
    for z in (.06, .52, .96, 1.40, H - .025):
        bx(w, 'wood', (W, D, .035), (0, 0, z), OAK, .003)
    for i, (x, z) in enumerate(((-.6, .54), (.0, .54), (.55, .54), (-.5, .98), (.15, .98), (.6, .98), (-.3, 1.42), (.4, 1.42))):
        m = T(x, 0, z)
        if i % 3 == 0:
            w.lathe([(0, 0), (.07, 0), (.065, .03), (.02, .05), (.018, .11), (.07, .17), (.085, .27), (.075, .27), (.0, .18)], 14, m=m, mat='metal', tint=BRASS)
        elif i % 3 == 1:
            pillow(w, (.26, .20, .07), m @ T(0, 0, .035), tint=WINE)
            w.ball(.055, 10, 8, m=m @ T(0, 0, .11), mat='metal', tint=STEEL)
        else:
            bx(w, 'metal', (.20, .03, .26), (0, 0, .14), COPPER, .01, m=m, rot=(-8, 0, 0))
    w.solid((W, D, H), (0, 0, H / 2), 0, WOOD)


def define(d):
    D = d.define
    D('great_wheel', wheel)
    D('motor', motor)
    D('hood', hood)
    D('logs', logs, (1.4, .5, .7))
    D('basket', basket)
    D('kennel', kennel, (1.5, 1.4, 1.5))
    D('palace', palace, (1.9, 1.4, 2.4))
    for i in range(4):
        D(f'rack{i}', lambda w, k=i: rack(w, k), (2.0, .62, 2.1))
    D('still', still, (1.7, .7, 1.9))
    D('press', press, (2.0, .8, 1.9))
    D('gunboard', gunboard, (2.4, .06, 1.2))
    D('vat', vat, (1.1, 1.1, 1.0))
    D('antenna', antenna)
    D('antenna2', lambda w: antenna(w, 2))
    D('antenna3', lambda w: antenna(w, 3))
    D('ball', ball)
    D('trophies', trophies, (1.8, .36, 1.9))
