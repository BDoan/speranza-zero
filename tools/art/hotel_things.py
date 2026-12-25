"""Small things for the rooms of the hotel that nobody else made: sandbags, a safe, a billiard table, a nest of
scrap. Built like the pieces in furnish.py: middle at the origin, front to -y, wall pieces with the wall at y = 0."""
import math
import random

from mathutils import Vector

import furnish as f
from build import METAL, STONE, WOOD, rgb
from furnish import R, T, bx, heap, number, piece, picture, pillow

MAIN = (1.0, 0.0, 1.0)      # takes the colour of the copy
SAND, KHAKI, STEEL, SOOTY = rgb('#c2ad84'), rgb('#6d6a4c'), rgb('#8b9190'), rgb('#3a3633')
GLOW = rgb('#7fe9e0')


# ------------------------------------------------------------------ the camp
@piece
def sandbags(w, L=2.2, rows=4, seed=1):
    """A low wall of sandbags, waist high."""
    r = random.Random(seed)
    for k in range(rows):
        n = round(L / .52) - (k % 2)
        x0 = -(n - 1) / 2 * .52
        for i in range(n):
            if k == rows - 1 and r.random() < .35:
                continue
            pillow(w, (.58, .36, .22), T(x0 + i * .52 + r.uniform(-.03, .03), r.uniform(-.03, .03), .10 + k * .185) @ R(r.uniform(-7, 7), 'Z') @ R(r.uniform(-4, 4), 'Y'),
                   mat='cloth', tint=tuple(c * r.uniform(.86, 1.05) for c in SAND), n=3)
    w.solid((L, .40, rows * .185 + .02), (0, 0, rows * .0925), 0, STONE)


@piece
def sleeping_bag(w):
    """0.8 x 2.0 m, the head towards +y."""
    pillow(w, (.80, 1.95, .20), T(0, 0, .05), mat='blanket', tint=MAIN, n=6)
    pillow(w, (.50, .32, .16), T(0, .80, .16) @ R(6, 'Z'), tint=f.LINEN, n=4)
    bx(w, 'cloth', (.70, .10, .05), (0, -.98, .05), KHAKI, .02)


@piece
def mattress(w):
    """A mattress on the floor, 0.95 x 2.0 m, the head towards +y."""
    bx(w, 'cloth', (.95, 2.0, .17), (0, 0, .085), rgb('#cdbf9f'), .04)
    pillow(w, (.60, .40, .16), T(.05, .74, .24) @ R(12, 'Z'), tint=f.LINEN, n=4)
    heap(w, (1.0, 1.0), .16, T(-.06, -.40, .17), 'blanket', MAIN, n=6, seed=3)


@piece
def jerrycan(w):
    bx(w, 'paint', (.34, .16, .42), (0, 0, .23), MAIN, .03)
    bx(w, 'paint', (.24, .05, .03), (0, 0, .50), MAIN, .008)
    for s in (-1, 1):
        bx(w, 'paint', (.03, .05, .07), (s * .10, 0, .465), MAIN, .004)
    w.cyl(.028, .05, seg=8, bevel=0, m=T(.13, 0, .455) @ R(25, 'Y'), mat='metal', tint=f.STEEL)


@piece
def radio(w):
    """A field radio, front to -y."""
    bx(w, 'paint', (.52, .24, .34), (0, 0, .17), KHAKI, .015)
    for i in range(3):
        picture(w, f'gauge{i}', (.11, .11), T(-.17 + i * .125, -.1225, .24))
    for i in range(5):
        w.cyl(.017, .02, seg=8, bevel=0, m=T(-.18 + i * .09, -.13, .10) @ R(90, 'X'), mat='iron', tint=SOOTY)
    w.tube([(.20, .06, .34), (.20, .06, 1.25)], .006, 4, mat='metal', tint=f.STEEL)
    w.tube([(-.26, 0, .30), (-.32, -.03, .14), (-.36, -.10, .02), (-.30, -.24, .01)], .010, 4, mat='iron', tint=SOOTY)
    bx(w, 'iron', (.05, .19, .05), (-.24, -.30, .025), SOOTY, .012, (0, 0, 30))


@piece
def map_table(w):
    """A door on trestles with maps on it, 2.1 x 1.0 m, 0.8 m high."""
    f.panel_door(w, 2.1, 1.0, T(-1.05, .5, .775) @ R(-90, 'X') @ T(0, 0, -1.0), f.WALNUT, thick=.045)
    bx(w, 'wood', (2.1, 1.0, .012), (0, 0, .805), f.WALNUT, 0)
    for x in (-.72, .72):
        for s in (-1, 1):
            bx(w, 'wood', (.06, .05, .80), (x, s * .26, .37), f.PINE, 0, (s * 21, 0, 0))
        bx(w, 'wood', (.06, .62, .06), (x, 0, .74), f.PINE, 0)
    for i, (x, y, a, s, name) in enumerate(((-.42, .05, 6, .72, 'news'), (.18, -.10, -9, .60, 'page'), (.52, .20, 24, .42, 'page'), (-.10, .30, -30, .34, 'page'))):
        picture(w, name, (s, s * .8), T(x, y, .815 + i * .002) @ R(a, 'Z') @ R(-90, 'X'))
    w.solid((2.1, 1.0, .82), (0, 0, .41), 0, WOOD)


@piece
def ammo(w):
    """Two wooden boxes and a steel one."""
    for (x, y, z, a, tint) in ((0, 0, 0, 0, f.PINE), (.04, .02, .36, 9, f.OAK)):
        q = T(x, y, z) @ R(a, 'Z')
        bx(w, 'wood', (.90, .44, .31), (0, 0, .175), tint, .006, m=q)
        for s in (-1, 1):
            bx(w, 'wood', (.05, .47, .34), (s * .36, 0, .175), tint, .004, m=q)
            w.tube([q @ T(s * .45, -.09, .22).translation, q @ T(s * .50, -.05, .16).translation, q @ T(s * .50, .05, .16).translation, q @ T(s * .45, .09, .22).translation], .012, 4, mat='cloth', tint=SAND)
        picture(w, 'labels', (.42, .10), q @ T(0, -.223, .19))
    bx(w, 'paint', (.32, .20, .22), (.18, -.02, .82), KHAKI, .012, (0, 0, -14))
    bx(w, 'paint', (.33, .21, .03), (.18, -.02, .935), KHAKI, .006, (0, 0, -14))
    w.solid((.94, .5, .92), (0, 0, .46), 0, WOOD)


@piece
def candles(w):
    """A cluster of candles in saucers."""
    r = random.Random(5)
    for i, (x, y) in enumerate(((0, 0), (.09, .05), (-.06, .08), (.03, -.09))):
        h = r.uniform(.05, .16)
        w.lathe([(.045, 0), (.05, .012), (.022, .012), (.022, h), (.012, h + .004)], 7, m=T(x, y, 0), mat='enamel', tint=rgb('#efe3c4'))
        w.lathe([(.002, h), (.011, h + .014), (.003, h + .045), (0, h + .05)], 5, m=T(x, y, 0), mat='lamp', tint=rgb('#ffc070'))


# ------------------------------------------------------------------ offices, cards, books
@piece
def desk(w):
    """A writing desk with drawers on both sides, 1.7 x 0.8 x 0.77 m; the visitor's side is -y."""
    tint = f.MAHOGANY
    bx(w, 'wood', (1.70, .80, .035), (0, 0, .755), tint, .010, turn=True)
    bx(w, 'leather', (1.20, .52, .008), (0, .02, .775), rgb('#4f6b52'), 0)
    for s in (-1, 1):
        bx(w, 'wood', (.42, .70, .66), (s * .60, 0, .40), tint, .006)
        bx(w, 'wood', (.46, .74, .07), (s * .60, 0, .035), tint, .008)
        for i, (z, h) in enumerate(((.62, .15), (.44, .17), (.22, .22))):
            out = .06 if (s > 0 and i == 1) else 0
            bx(w, 'wood', (.36, .02 + out, h - .02), (s * .60, .36 + out / 2, z), tint, .006)
            f.knob(w, (s * .60, .372 + out, z), .014, f.OLDBRASS, (0, 1, 0))
        bx(w, 'wood', (.34, .02, .50), (s * .60, -.355, .42), tint, .012)
    bx(w, 'wood', (.80, .02, .50), (0, -.33, .50), tint, .012)
    picture(w, 'page', (.21, .16), T(.18, .06, .782) @ R(14, 'Z') @ R(-90, 'X'))
    picture(w, 'news', (.30, .30), T(-.25, .10, .781) @ R(-20, 'Z') @ R(-90, 'X'))
    w.solid((1.7, .8, .78), (0, 0, .39), 0, WOOD)


@piece
def safe(w, state='shut'):
    """A steel safe, 0.74 x 0.66 x 1.15 m, front to -y. state: shut or open."""
    green = rgb('#3f5a4c')
    for sx in (-1, 1):
        for sy in (-1, 1):
            w.cyl(.05, .08, seg=8, bevel=0, m=T(sx * .28, sy * .22, .04), mat='iron', tint=SOOTY)
    if state == 'shut':
        bx(w, 'paint', (.74, .62, 1.05), (0, .02, .60), green, .035)
        q = T(0, 0, 0)
    else:
        for s in (-1, 1):
            bx(w, 'paint', (.07, .62, 1.05), (s * .335, .02, .60), green, .020)
            bx(w, 'paint', (.74, .62, .07), (0, .02, .60 + s * .49), green, .020)
        bx(w, 'paint', (.64, .06, .95), (0, .29, .60), rgb('#a89a78'), 0)
        for z in (.42, .74):
            bx(w, 'metal', (.60, .50, .012), (0, .04, z), STEEL, 0)
        for i, (x, y, z, a) in enumerate(((-.17, -.02, .13, 4), (-.17, .0, .19, -5), (-.02, .02, .13, 9), (.15, -.03, .13, -3), (.15, -.02, .19, 5), (.14, .0, .25, -8))):
            bx(w, 'paint', (.12, .24, .055), (x, y, z + .03), rgb('#b9c49a'), .004, (0, 0, a))
            bx(w, 'paint', (.125, .05, .057), (x, y, z + .03), rgb('#e9dcb8'), 0, (0, 0, a))
        for x, z in ((-.20, .45), (-.10, .45), (-.15, .49)):
            bx(w, 'metal', (.085, .22, .036), (x, .02, z), rgb('#e0ad3c'), .008)
        bx(w, 'wood', (.24, .18, .12), (.15, .02, .488), f.MAHOGANY, .008)
        picture(w, 'page', (.30, .22), T(-.05, .02, .752) @ R(12, 'Z') @ R(-90, 'X'))
        w.lathe([(0, 0), (.05, 0), (.055, .01), (.015, .03), (.012, .09), (.05, .13), (.055, .19), (0, .19)], 10, m=T(.19, .06, .75), mat='metal', tint=f.OLDBRASS)
        q = T(-.33, -.29, 0) @ R(-112, 'Z') @ T(.33, .29, 0)
    bx(w, 'paint', (.62, .05, .92), (0, -.305, .60), tuple(c * 1.12 for c in green), .020, m=q)
    bx(w, 'metal', (.54, .012, .84), (0, -.330, .60), f.OLDBRASS, .004, m=q)
    bx(w, 'paint', (.52, .016, .82), (0, -.332, .60), green, .004, m=q)
    w.lathe([(0, 0), (.075, 0), (.085, .02), (.05, .035), (.045, .05), (0, .05)], 14, m=q @ T(-.10, -.34, .72) @ R(90, 'X'), mat='metal', tint=f.STEEL)
    w.torus(.10, .010, 14, 5, m=q @ T(.12, -.40, .56) @ R(90, 'X'), mat='metal', tint=f.OLDBRASS)
    for a in (0, 60, 120):
        k = q @ T(.12, -.40, .56) @ R(a, 'Y')
        w.tube([k @ T(-.10, 0, 0).translation, k @ T(.10, 0, 0).translation], .008, 5, mat='metal', tint=f.OLDBRASS)
    w.tube([q @ Vector((.12, -.34, .56)), q @ Vector((.12, -.41, .56))], .018, 7, mat='metal', tint=f.OLDBRASS)
    for z in (.30, .90):
        w.cyl(.022, .14, seg=7, bevel=0, m=T(-.335, -.31, z), mat='metal', tint=f.OLDBRASS)
    picture(w, 'badge', (.20, .083), q @ T(0, -.342, .94))
    w.solid((.74, .66, 1.15), (0, 0, .575), 0, METAL)


@piece
def billiards(w):
    """A billiard table, 1.45 x 2.6 m along y, 0.85 m high."""
    tint = f.MAHOGANY
    a, b = .72, 1.30
    bx(w, 'wood', (2 * a, 2 * b, .20), (0, 0, .70), tint, .015, turn=False)
    bx(w, 'cloth', (2 * a - .20, 2 * b - .20, .01), (0, 0, .806), rgb('#2f7a54'), 0)
    for s in (-1, 1):
        bx(w, 'wood', (.11, 2 * b, .06), (s * (a - .055), 0, .83), tint, .014)
        bx(w, 'wood', (2 * a - .2, .11, .06), (0, s * (b - .055), .83), tint, .014)
        bx(w, 'cloth', (.04, 2 * b - .26, .04), (s * (a - .125), 0, .825), rgb('#2a6a49'), .008)
        bx(w, 'cloth', (2 * a - .30, .04, .04), (0, s * (b - .125), .825), rgb('#2a6a49'), .008)
        for t in (-1, 1):
            w.lathe([(.07, 0), (.05, .06), (.05, .10), (.085, .16), (.07, .30), (.045, .46), (.09, .56), (.09, .62)], 9, m=T(s * (a - .16), t * (b - .20), 0), mat='wood', tint=tint)
    for x in (-1, 1):
        for y in (-1, 0, 1):
            w.lathe([(.0, 0), (.055, 0), (.055, .004)], 9, m=T(x * (a - .11), y * (b - .11), .858), mat='iron', tint=rgb('#141210'))
    for x, y, col in ((.10, .35, '#d23c30'), (.16, .43, '#e9c23c'), (.05, .45, '#2f5fae'), (-.25, -.10, '#f2ede0'), (.32, -.62, '#1c1a19'), (-.38, .74, '#3f8a4c')):
        w.lathe([(0, 0), (.022, .008), (.029, .028), (.022, .049), (0, .057)], 7, m=T(x, y, .811), mat='enamel', tint=rgb(col))
    w.tube([(-.42, -.95, .84), (.30, .22, .845)], .011, 5, mat='wood', tint=f.OAK)
    w.solid((2 * a, 2 * b, .86), (0, 0, .43), 0, WOOD)


@piece
def bookcase(w, seed=1, full=.85):
    """A tall case full of books, 1.2 x 0.36 x 2.3 m. Wall piece."""
    r = random.Random(seed)
    W, D, H, tint = 1.2, .34, 2.25, f.WALNUT
    bx(w, 'wood', (W, .02, H), (0, -.01, H / 2), tint, 0)
    for s in (-1, 1):
        bx(w, 'wood', (.04, D, H), (s * (W / 2 - .02), -D / 2, H / 2), tint, .005)
    bx(w, 'wood', (W + .08, D + .04, .06), (0, -D / 2 - .01, H + .02), tint, .015)
    bx(w, 'wood', (W, D, .10), (0, -D / 2, .05), tint, 0)
    zs = [.10, .52, .90, 1.26, 1.60, 1.92]
    for i, z in enumerate(zs):
        bx(w, 'wood', (W - .08, D - .02, .024), (0, -D / 2, z), tint, 0)
        h = min(.29, (zs[i + 1] if i + 1 < len(zs) else H - .03) - z - .06)
        x = -W / 2 + .05
        while x < W / 2 - .12:
            L = min(r.uniform(.16, .42), W / 2 - .05 - x)
            if r.random() < full:
                u, k = r.uniform(0, .35), r.uniform(.82, 1.0)
                hh = h * k
                y = -D + .05 + r.uniform(0, .04)
                bx(w, 'cloth', (L, .22, hh - .01), (x + L / 2, y + .115, z + .012 + hh / 2), rgb('#cdb893'), 0)
                picture(w, 'spines', (L, hh), T(x + L / 2, y, z + .012 + hh / 2), (u, 0, min(.6, L * 1.5), 1))
            x += L + .005
    w.solid((W, D, H), (0, -D / 2, H / 2), 0, WOOD)


@piece
def papers(w, seed=0):
    """Sheets of paper on the floor."""
    r = random.Random(seed)
    for i in range(7):
        s = r.uniform(.8, 1.1)
        picture(w, r.choice(['page', 'page', 'news']), (.26 * s, .21 * s), T(r.gauss(0, .5), r.gauss(0, .4), .008 + i * .0015) @ R(r.uniform(0, 360), 'Z') @ R(-90, 'X'))


@piece
def fireplace(w):
    """A marble fireplace with embers in it, 1.8 m wide, 1.25 m high. Wall piece."""
    m = rgb('#efe9df')
    for s in (-1, 1):
        bx(w, 'marble', (.28, .30, 1.05), (s * .72, -.15, .525), m, .012)
        bx(w, 'marble', (.20, .04, .70), (s * .72, -.31, .55), m, .012)
        bx(w, 'marble', (.34, .36, .10), (s * .72, -.17, .05), m, .012)
    bx(w, 'marble', (1.72, .30, .24), (0, -.15, 1.06), m, .012)
    bx(w, 'marble', (1.92, .42, .06), (0, -.20, 1.21), m, .014)
    bx(w, 'iron', (1.18, .02, .95), (0, -.02, .47), SOOTY, 0)
    bx(w, 'marble', (1.9, .55, .03), (0, -.30, .015), rgb('#5a5552'), 0)
    for i, (x, y, z, a) in enumerate(((-.12, -.16, .14, 8), (.14, -.20, .14, -14), (.0, -.17, .25, 22))):
        w.tube([T(x, y, z) @ R(a, 'Z') @ T(-.27, 0, 0).translation, T(x, y, z) @ R(a, 'Z') @ T(.27, 0, 0).translation], .055, 7, mat='wood', tint=SOOTY)
    for i in range(9):
        r = w.luck
        w.lathe([(.05, 0), (.03, .035), (0, .04)], 5, m=T(r.uniform(-.34, .34), r.uniform(-.24, -.10), .035), mat='lamp', tint=rgb('#ff8a3c'))
    for x in (-.42, .42):
        w.tube([(x, -.32, 0), (x, -.32, .26)], .014, 5, mat='metal', tint=f.OLDBRASS)
        w.lathe([(0, 0), (.03, .03), (0, .07)], 7, m=T(x, -.32, .25), mat='metal', tint=f.OLDBRASS)
    w.solid((1.8, .42, 1.25), (0, -.21, .625), 0, STONE)


@piece
def coats(w):
    """A rail with forgotten coats, 1.6 m wide, 1.75 m high."""
    for s in (-1, 1):
        w.tube([(s * .8, 0, 0), (s * .8, 0, 1.70)], .016, 6, mat='metal', tint=f.OLDBRASS)
        w.tube([(s * .8, -.26, .03), (s * .8, .26, .03)], .014, 6, mat='metal', tint=f.OLDBRASS)
    w.tube([(-.8, 0, 1.70), (.8, 0, 1.70)], .016, 6, mat='metal', tint=f.OLDBRASS)
    r = random.Random(8)
    for i, x in enumerate((-.66, -.50, -.33, -.05, .12, .30, .62)):
        col = rgb(('#2f4048', '#6b4a35', '#8e2f33', '#4f573f', '#2a2a2e', '#a08a62', '#54404a')[i])
        q = r.uniform(-8, 8)
        long = r.uniform(.35, .75)
        w.loft([[p + f.Vector((0, q * .002, 0)) for p in f.oval(.03, .06, 1.62, 8, x=x)], f.oval(.05, .21, 1.55, 8, x=x), f.oval(.06, .20, 1.15, 8, x=x), f.oval(.07, .25, long, 8, x=x)], mat='cloth', tint=col)
    w.solid((1.7, .5, 1.7), (0, 0, .85), 0, WOOD, 2)


# ------------------------------------------------------------------ rooms and roof
@piece
def leaf(w):
    """A door leaf, hinges at the origin, along +x."""
    f.panel_door(w, .98, 2.18, T(0, 0, .01), f.WALNUT, ((.05, .30), (.42, .20), (.67, .28)), .042, both=True)
    for s in (-1, 1):
        f.knob(w, (.90, s * .022, 1.0), .022, f.OLDBRASS, (0, s, 0))
    w.solid((.98, .06, 2.2), (.49, 0, 1.1), 0, WOOD, 1)


@piece
def casing(w, W=.97, H=2.21):
    """The frame round a door. Wall piece."""
    for s in (-1, 1):
        bx(w, 'wood', (.12, .035, H + .11), (s * (W / 2 + .06), -.012, (H + .11) / 2), f.WALNUT, .010)
    bx(w, 'wood', (W + .24, .045, .13), (0, -.014, H + .065), f.WALNUT, .010)
    bx(w, 'wood', (W + .32, .07, .035), (0, -.025, H + .15), f.WALNUT, .008)


@piece
def plate(w, n):
    """A brass number plate. Wall piece, middle at z = 0."""
    bx(w, 'metal', (.24, .014, .13), (0, -.007, 0), f.OLDBRASS, .005)
    bx(w, 'paint', (.21, .004, .10), (0, -.0145, 0), rgb('#f0e6cf'), 0)
    number(w, n, .062, T(0, -.0175, 0))


@piece
def stall(w):
    """A toilet stall: both side walls and a half open door, 1.0 x 1.5 m, 2.0 m high. The wall is y = 0."""
    tint = rgb('#7d8f7a')
    for s in (-1, 1):
        bx(w, 'paint', (.035, 1.45, 1.85), (s * .52, -.73, 1.08), tint, .004)
        w.solid((.05, 1.45, 2.0), (s * .52, -.73, 1.0), 0, WOOD)
    bx(w, 'paint', (1.07, .04, .08), (0, -1.45, 1.97), tint, .004)
    bx(w, 'paint', (.62, .03, 1.75), (0, 0, 0), tint, .004, m=T(-.50, -1.45, 1.03) @ R(-104, 'Z') @ T(.31, 0, 0))
    f.toilet(w)


@piece
def scrap(w, seed=1, k=1.0):
    """A nest of scrap the machines pulled together, about 2 m wide, with something glowing inside."""
    r = random.Random(seed)
    look = [('paint', rgb('#d9763a')), ('paint', rgb('#e6dcc4')), ('metal', STEEL), ('iron', rgb('#4a4c4d')), ('paint', rgb('#5f9298')), ('iron', SOOTY)]
    for i in range(34):
        a = i * 2.4 + r.uniform(-.3, .3)
        rad = k * (1.05 - .018 * i) * r.uniform(.55, 1.0)
        z = k * (.05 + .024 * i) * r.uniform(.6, 1.1)
        mat, tint = r.choice(look)
        s = k * r.uniform(.22, .62)
        size = (s, s * r.uniform(.25, .7), k * r.uniform(.03, .10))
        bx(w, mat, size, (0, 0, 0), tint, .008 if r.random() < .3 else 0, m=T(rad * math.cos(a), rad * math.sin(a), z) @ R(math.degrees(a) + r.uniform(60, 120), 'Z') @ R(r.uniform(18, 62), 'X'))
    for i in range(9):
        a = r.uniform(0, math.tau)
        p = [(k * rr * math.cos(a + t), k * rr * math.sin(a + t), max(.02, k * z)) for rr, t, z in ((.25, 0, .55), (.62, .2, .62 + r.uniform(-.1, .2)), (.95, .5, .30), (1.25 + r.uniform(0, .3), .7, .02))]
        w.tube(p, .017 * k, 5, mat='iron', tint=r.choice([SOOTY, rgb('#a8402f'), rgb('#dcae44')]), cap=False)
    for i in range(5):
        a = i * 1.256 + .4
        w.lathe([(0, -.10 * k), (.10 * k, -.03 * k), (.11 * k, .05 * k), (0, .13 * k)], 7, m=T(.26 * k * math.cos(a), .26 * k * math.sin(a), k * (.50 + .05 * (i % 2))), mat='lamp', tint=GLOW)
    w.solid((1.7 * k, 1.7 * k, .75 * k), (0, 0, .375 * k), 0, METAL)


@piece
def embers(w, seed=3):
    """What a fire left: charred beams over coals that still glow. The game lets it burn."""
    r = random.Random(seed)
    for i in range(9):
        a = i * 40 + r.uniform(-14, 14)
        w.lathe([(0, .02), (.13, .03), (.11, .09), (0, .13)], 6, m=T(r.uniform(-.32, .32), r.uniform(-.30, .30), 0) @ R(a, 'Z'), mat='lamp', tint=rgb('#ff6a1e'))
    for i in range(8):
        a = i * 45 + r.uniform(-12, 12)
        L = r.uniform(.55, 1.05)
        bx(w, 'wood', (L, .09, .08), (0, 0, 0), rgb('#2a2320'), .006, m=R(a, 'Z') @ T(L * .30, 0, .16 + .03 * (i % 3)) @ R(r.uniform(14, 34), 'Y'))
    for i in range(10):
        a, d = r.uniform(0, math.tau), r.uniform(.35, .85)
        s = r.uniform(.08, .22)
        bx(w, 'wood', (s, s * .6, .05), (0, 0, 0), rgb('#332a26'), 0, m=T(d * math.cos(a), d * math.sin(a), .025) @ R(r.uniform(0, 180), 'Z'))
    w.solid((.9, .9, .3), (0, 0, .15), 0, METAL, 2)


@piece
def cable(w, seed=1, L=2.6):
    """Cables hanging from the ceiling (z = 0) with a dim light at one end."""
    r = random.Random(seed)
    for i in range(5):
        x, y = r.uniform(-.5, .5), r.uniform(-.5, .5)
        n = L * r.uniform(.45, 1.0)
        w.tube([(x, y, 0), (x + r.uniform(-.1, .1), y + r.uniform(-.1, .1), -n * .5), (x + r.uniform(-.25, .25), y + r.uniform(-.25, .25), -n * .9), (x + r.uniform(-.3, .3), y + r.uniform(-.3, .3), -n)],
               .014, 4, mat='iron', tint=r.choice([SOOTY, rgb('#a8402f'), SOOTY]), cap=False)
    w.lathe([(0, -.07), (.05, -.02), (.05, .03), (0, .07)], 6, m=T(.1, .05, -L * .62), mat='lamp', tint=GLOW)
    w.tube([(.1, .05, 0), (.1, .05, -L * .62)], .012, 4, mat='iron', tint=SOOTY, cap=False)


@piece
def telescope(w):
    """A brass telescope on a tripod that looks towards -y."""
    for a in (30, 150, 270):
        q = R(a, 'Z')
        w.tube([q @ f.Vector((.42, 0, 0)), q @ f.Vector((.05, 0, 1.15))], [.014, .022], 5, mat='wood', tint=f.OAK)
    q = T(0, 0, 1.28) @ R(12, 'X')
    w.lathe([(0, -.50), (.035, -.50), (.035, -.30), (.045, -.30), (.045, .15), (.060, .15), (.066, .60), (.072, .60), (.072, .66), (.06, .66), (0, .64)], 12, m=q @ R(90, 'X'), mat='metal', tint=f.BRASS)
    w.cyl(.05, .12, seg=8, bevel=0, m=T(0, 0, 1.18), mat='metal', tint=f.OLDBRASS)
    w.solid((.4, .4, 1.4), (0, 0, .7), 0, METAL, 2)


@piece
def parasol(w):
    """A torn sunshade, 2.6 m wide, 2.5 m high."""
    w.tube([(0, 0, 0), (0, 0, 2.55)], .022, 7, mat='wood', tint=f.OAK)
    w.cyl(.24, .10, seg=12, bevel=.02, m=T(0, 0, .05), mat='iron', tint=SOOTY)
    n = 8
    r = random.Random(2)
    for i in range(n):
        a, b = math.tau * i / n, math.tau * (i + 1) / n
        if i == 2:
            continue
        g = .25 if r.random() < .4 else 0
        pt = lambda t, a, d=0: (1.32 * t * math.cos(a), 1.32 * t * math.sin(a), 2.50 - .52 * t ** 1.4 - d)

        def cloth(u, v, a=a, b=b, g=g):
            t = .02 + v * (.98 - g * (1 - abs(2 * u - 1)))
            return pt(t, a + (b - a) * u, .05 * v * (1 - (2 * u - 1) ** 2))
        f.sheet(w, 3, 4, cloth, 'cloth', MAIN if i % 2 else f.LINEN, back=True, sharp=70)
        w.tube([pt(.02, a), pt(.5, a, .02), pt(1, a, .02)], .008, 4, mat='wood', tint=f.OAK, cap=False)
    w.solid((.3, .3, 1.8), (0, 0, .9), 0, WOOD, 2)


@piece
def bench_table(w):
    """A box of fruit and a crate that serves as a table."""
    bx(w, 'wood', (.62, .44, .34), (0, 0, .18), f.PINE, .004)
    for s in (-1, 1):
        bx(w, 'wood', (.05, .47, .36), (s * .24, 0, .18), f.OAK, .002)
    w.solid((.62, .46, .36), (0, 0, .18), 0, WOOD)
