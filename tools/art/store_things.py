"""Pieces made for the department store: moving steps, clothes on rails, counters, televisions, the emperor's bed, the cow under
the dome and the last microwave of the valley. The same rules as in furnish.py: the front looks to -y, wall pieces have the
wall at y = 0, hanging things have the ceiling at z = 0, the floor is z = 0.

`lamp` always burns, `mains` burns once the sale has begun."""
import math
import random

import bpy  # noqa: F401  Comes first: it brings bmesh and mathutils.
from mathutils import Vector

import furnish as f
import store_plan as plan
from build import METAL, WOOD, rgb
from cinema_things import till
from dressing import MAIN
from furnish import BRASS, CREAM, IVORY, LACQUER, LINEN, OLDBRASS, SOOT, STEEL, WALNUT, WINE, R, T, bx, piece, pillow, shell, sheet
from hotel_inside import pic
from town_big import mannequin

BULB, GREEN, GOLD, NIGHT, RED, PINE = map(rgb, ('#ffdcae', '#2f5c4c', '#d2a44a', '#22315e', '#b8302c', '#d0aa74'))
CLOTHES = [rgb(c) for c in ('#c8443c', '#3f7274', '#d9a441', '#4a6c86', '#8a5a86', '#ece3cd', '#4f6f56', '#e07b4a', '#2f3a4a', '#d98a92')]
SKIN = rgb('#d9b48f')
STEP = .40          # from one moving step to the next, along the floor


# ------------------------------------------------------------------ what moves
@piece
def steps(w, i=0):
    """The steps of a moving stair, one more than show. They climb towards +x; the foot of the stair is x = 0. The game lets them run."""
    y, foot, top, z0, z1 = plan.UPWARD[i]
    L, H = abs(top - foot), z1 - z0
    n = math.floor(L / STEP)
    up = H / L * STEP
    for k in range(n):
        x, z = k * STEP, (k + .5) * up
        bx(w, 'steel', (STEP, plan.TREAD - .40, .06), (x + STEP / 2, 0, z), rgb('#8f9696'), 0)
        bx(w, 'steel', (.03, plan.TREAD - .40, up), (x + .015, 0, z - up / 2), rgb('#5a6060'), 0)
        bx(w, 'plain', (.045, plan.TREAD - .42, .012), (x + .03, 0, z + .033), rgb('#d8b13a'), 0)


@piece
def balloon(w, tint=rgb('#ece3cd')):
    """Lisl, the cow of the house, blown up to seven metres. She has hung under the dome since the last parade. Head to -y, her middle is z = 0."""
    k = 2.6
    old, w.space = w.space, w.space @ f.xf((0, 0, 0), (0, 0, 0), (k, k, k))
    P = dict(mat='plain', sharp=80)
    w.ball(1, 14, 10, m=f.xf((0, .10, 0), (0, 0, 0), (.62, .95, .60)), tint=tint, **P)
    w.ball(1, 12, 8, m=f.xf((0, -.98, .30), (0, 0, 0), (.34, .40, .34)), tint=tint, **P)
    w.ball(1, 10, 6, m=f.xf((0, -1.32, .19), (0, 0, 0), (.25, .20, .19)), tint=rgb('#e3a49c'), **P)
    for s in (-1, 1):
        for y in (-.42, .62):
            w.ball(1, 9, 6, m=f.xf((s * .36, y, -.56), (0, s * -14, 0), (.17, .17, .34)), tint=tint, **P)
            w.ball(1, 8, 5, m=f.xf((s * .43, y, -.84), (0, 0, 0), (.13, .13, .10)), tint=SOOT, **P)
        w.ball(1, 8, 5, m=f.xf((s * .40, -.92, .46), (0, s * 24, 0), (.18, .08, .09)), tint=tint, **P)
        w.tube([(s * .16, -.92, .58), (s * .26, -.94, .70), (s * .24, -.98, .82)], [.055, .045, .02], 6, mat='plain', tint=rgb('#d8c48e'))
        w.ball(.062, 8, 6, m=T(s * .17, -1.28, .44), mat='plain', tint=SOOT)
        w.ball(.035, 6, 4, m=T(s * .10, -1.51, .22), mat='plain', tint=rgb('#a5574f'))
    for x, y, z, a, b, c in ((.44, .22, .26, .26, .40, .30), (-.46, -.18, .20, .22, .34, .32), (-.30, .72, .24, .28, .28, .26), (.20, -.55, .42, .28, .24, .16), (.18, -1.02, .56, .16, .20, .10)):
        w.ball(1, 9, 6, m=f.xf((x, y, z), (0, 0, 0), (a, b, c)), tint=rgb('#4a3226'), **P)
    w.ball(1, 8, 5, m=f.xf((0, .45, -.55), (0, 0, 0), (.24, .26, .16)), tint=rgb('#e3a49c'), **P)
    # A ribbon round her, and the bell.
    shell(w, [(1.02, -.05), (1.02, .05)], 20, f.xf((0, .02, 0), (90, 0, 0), (.63, .62, 1.2)), mat='cloth', tint=RED, sharp=80)
    w.lathe([(.14, 0), (.10, .17), (.05, .22), (0, .23)], 9, m=T(0, -.80, -.24), mat='plain', tint=GOLD)
    for s in (-1, 1):
        w.tube([(s * .3, 0, .50), (s * 1.2, 0, 2.0)], .012, 3, mat='plain', tint=SOOT, cap=False)
    w.space = old


# ------------------------------------------------------------------ the ground floor
@piece
def podium(w):
    """Three round steps, red cloth and brass: here it stands."""
    w.lathe([(1.30, 0), (1.30, .16), (1.04, .16), (1.04, .34), (0, .34)], 24, mat='marble', tint=CREAM)
    w.lathe([(1.31, .05), (1.32, .09), (1.31, .13)], 24, mat='plain', tint=GOLD, cap=False)
    w.lathe([(.60, .34), (.52, .42), (.50, 1.0), (.60, 1.06), (0, 1.06)], 14, mat='cloth', tint=RED, sharp=70)
    w.lathe([(.63, 1.04), (.63, 1.09), (0, 1.09)], 18, mat='plain', tint=GOLD)
    for i in range(12):
        t = math.tau * i / 12
        w.ball(.045, 6, 4, m=T(1.17 * math.cos(t), 1.17 * math.sin(t), .19), mat='mains', tint=BULB)
    w.round(1.28, .16, (0, 0, 0), METAL)
    w.round(1.0, .34, (0, 0, 0), METAL)
    w.round(.55, 1.08, (0, 0, 0), WOOD)


@piece
def microwave(w):
    """The microwave. There is one."""
    bx(w, 'paint', (.62, .44, .36), (0, 0, .20), rgb('#dfe3df'), .02)
    bx(w, 'plain', (.40, .02, .27), (-.08, -.222, .20), SOOT, 0)
    bx(w, 'lamp', (.33, .01, .19), (-.08, -.234, .20), rgb('#a5773a'), 0)
    bx(w, 'plain', (.13, .012, .28), (.22, -.222, .20), rgb('#3a4046'), 0)
    bx(w, 'lamp', (.10, .01, .035), (.22, -.231, .30), rgb('#6de58a'), 0)
    for i in range(6):
        bx(w, 'plain', (.028, .01, .024), (.19 + .03 * (i % 3), -.231, .24 - .035 * (i // 3)), IVORY, 0)
    bx(w, 'metal', (.02, .035, .25), (.125, -.24, .20), STEEL, 0)
    for s in (-1, 1):
        for q in (-1, 1):
            bx(w, 'plain', (.05, .05, .03), (s * .25, q * .16, .012), SOOT, 0)


@piece
def bell_jar(w):
    """Bars of brass round what is not for sale yet: 0.9 m high, over the podium."""
    for i in range(12):
        t = math.tau * i / 12
        x, y = math.cos(t), math.sin(t)
        w.tube([(.50 * x, .50 * y, 0), (.50 * x, .50 * y, .52), (.40 * x, .40 * y, .74), (.14 * x, .14 * y, .88)], .013, 4, mat='metal', tint=BRASS, cap=False)
    for r_, z in ((.50, .02), (.505, .30), (.50, .52)):
        w.torus(r_, .016, 20, 4, m=T(0, 0, z), mat='metal', tint=BRASS)
    w.lathe([(.16, .86), (.16, .90), (.05, .94), (.05, 1.0), (0, 1.02)], 10, mat='metal', tint=BRASS)
    bx(w, 'metal', (.13, .06, .15), (0, -.53, .20), OLDBRASS, .01)


@piece
def mattresses(w, seed=1):
    """Mattresses thrown on a heap, 3.6 m wide and 1.5 m high: whoever comes down from above comes down here."""
    r = random.Random(seed)
    tints = [rgb(c) for c in ('#e4dccb', '#c9d5d6', '#e3c9bd', '#d8d3a8', '#b9c7d8')]
    for z, n, spread in ((0, 6, 1.15), (.26, 5, .95), (.52, 4, .75), (.78, 3, .5), (1.04, 2, .25), (1.28, 1, 0)):
        for i in range(n):
            t = math.tau * i / n + z * 2
            m = T(spread * math.cos(t), spread * math.sin(t), z + .13) @ R(math.degrees(t) + r.uniform(-30, 30), 'Z') @ R(r.uniform(-6, 6), 'X') @ R(r.uniform(-6, 6), 'Y')
            c = r.choice(tints)
            bx(w, 'cloth', (1.0, 1.95, .24), (0, 0, 0), c, .05, m=m)
            for k in range(3):
                bx(w, 'cloth', (.10, 1.96, .02), ((k - 1) * .3, 0, .115), tuple(v * .72 for v in c), 0, m=m)
    for i in range(5):
        t = i * 1.7
        pillow(w, (.62, .42, .18), T(1.0 * math.cos(t), 1.0 * math.sin(t), 1.12 - .1 * i) @ R(i * 50, 'Z') @ R(16, 'X'), tint=LINEN, n=4)


@piece
def rail(w, seed=1, L=1.7):
    """Clothes on a rail, 1.7 m wide: as they were hung on the last evening, and as they were left."""
    r = random.Random(seed)
    for s in (-1, 1):
        w.tube([(s * L / 2, 0, .04), (s * L / 2, 0, 1.55)], .018, 5, mat='metal', tint=STEEL)
        w.tube([(s * L / 2, -.26, .03), (s * L / 2, .26, .03)], .018, 5, mat='metal', tint=STEEL)
    w.tube([(-L / 2, 0, 1.55), (L / 2, 0, 1.55)], .018, 5, mat='metal', tint=STEEL)
    x = -L / 2 + .14
    a, b = r.choice(CLOTHES), r.choice(CLOTHES)
    while x < L / 2 - .1:
        long_ = r.choice((.72, .78, 1.12)) + r.uniform(-.04, .04)
        m = T(x, 0, 1.53) @ R(84 + r.uniform(-10, 10), 'Z')
        w.tube([(-.17, 0, -.10), (0, 0, -.03), (.17, 0, -.10)], .008, 3, m=m, mat='wood', tint=WALNUT, cap=False)
        secs = [[(p * math.cos(math.tau * k / 7), q * math.sin(math.tau * k / 7), z) for k in range(7)] for z, p, q in ((-.06, .06, .03), (-.12, .20, .045), (-.45, .16, .05), (-long_, .21, .07))]
        w.loft(secs, m=m, mat='cloth', tint=r.choice((a, a, b, r.choice(CLOTHES))), sharp=70)
        x += r.uniform(.11, .2) if r.random() < .85 else .38
    w.solid((L, .45, 1.55), (0, 0, .78), 0, METAL, 2)


@piece
def carousel(w, seed=3):
    """A round rail in the middle of the floor. Dresses, one size, all of them."""
    r = random.Random(seed)
    w.lathe([(.34, 0), (.34, .03), (.03, .06), (.03, 1.45), (0, 1.47)], 12, mat='metal', tint=STEEL)
    w.torus(.52, .016, 20, 4, m=T(0, 0, 1.42), mat='metal', tint=STEEL)
    c = r.choice(CLOTHES)
    for i in range(15):
        if r.random() < .12:
            continue
        t = math.tau * i / 15
        m = T(.52 * math.cos(t), .52 * math.sin(t), 1.40) @ R(math.degrees(t), 'Z')
        secs = [[(p * math.cos(math.tau * k / 7), q * math.sin(math.tau * k / 7), z) for k in range(7)] for z, p, q in ((-.05, .05, .03), (-.11, .20, .04), (-.42, .15, .05), (-1.0, .24, .08))]
        w.loft(secs, m=m, mat='cloth', tint=c if r.random() < .7 else r.choice(CLOTHES), sharp=70)
    bx(w, 'plain', (.40, .02, .24), (0, 0, 1.62), RED, 0)
    w.round(.7, 1.45, (0, 0, 0), METAL, 2)


@piece
def folded(w, seed=1):
    """A table with piles of folded jumpers, 1.6 x 0.8 m. One hand has gone through all of them."""
    r = random.Random(seed)
    bx(w, 'wood', (1.6, .80, .05), (0, 0, .78), PINE, .01)
    for s in (-1, 1):
        for q in (-1, 1):
            bx(w, 'wood', (.06, .06, .76), (s * .72, q * .33, .38), PINE, 0)
    bx(w, 'wood', (1.44, .66, .03), (0, 0, .24), PINE, 0)
    for z in (.27, .81):
        for i in range(4):
            for k in range(2):
                c = r.choice(CLOTHES)
                for n in range(r.choice((1, 2, 3, 4))):
                    bx(w, 'cloth', (.31, .30, .055), (-.56 + i * .37, -.17 + k * .34, z + .03 + n * .058), c, .015, (0, 0, r.uniform(-6, 6)))
    f.heap(w, (.55, .45), .14, T(.50, -.10, .86), 'cloth', r.choice(CLOTHES), n=5, seed=seed)
    w.solid((1.6, .8, .95), (0, 0, .47), 0, WOOD)


@piece
def scents(w, seed=1):
    """A counter of glass with bottles that cost more than what is in them, 1.4 m long. The front is y = -0.33."""
    r = random.Random(seed)
    bx(w, 'marble', (1.4, .56, .46), (0, 0, .27), GREEN, 0)
    bx(w, 'metal', (1.42, .66, .03), (0, 0, .515), BRASS, 0)
    bx(w, 'metal', (1.42, .66, .03), (0, 0, 1.0), BRASS, 0)
    bx(w, 'lamp', (1.30, .03, .02), (0, -.25, .975), BULB, 0)
    for x in (-.69, .69):
        for y in (-.31, .31):
            bx(w, 'metal', (.025, .025, .48), (x, y, .76), BRASS, 0)
    bx(w, 'plain', (1.36, .02, .46), (0, .20, .76), rgb('#d9b7ad'), 0)
    tints = [rgb(c) for c in ('#e39aa6', '#8fc2c4', '#e4c46a', '#a88fc6', '#d9e2d2', '#7fae7a')]
    for z, y, n in ((.53, -.10, 9), (1.02, .10, 8)):
        for i in range(n):
            if r.random() < .18:
                continue
            x, h, c = -.60 + 1.2 * i / (n - 1) + r.uniform(-.02, .02), r.uniform(.07, .15), r.choice(tints)
            shape = r.choice('rbc')
            if shape == 'b':
                bx(w, 'paint', (.07, .04, h), (x, y, z + h / 2), c, .01)
            else:
                w.lathe([(.03, 0), (.045, h * .4), (.018, h), (0, h)] if shape == 'r' else [(.035, 0), (.035, h * .8), (.015, h), (0, h)], 7, m=T(x, y, z), mat='paint', tint=c)
            w.ball(.018, 6, 4, m=T(x, y, z + h + .012), mat='metal', tint=BRASS)
    w.solid((1.42, .66, 1.05), (0, 0, .52), 0, WOOD)


@piece
def checkout(w):
    """A till that wants no help: scanner, scales, a lamp on a pole and an opinion, 1.2 m wide."""
    bx(w, 'paint', (1.2, .62, .86), (0, 0, .43), IVORY, .02)
    bx(w, 'steel', (.62, .56, .03), (-.26, -.01, .875), rgb('#8f9696'), 0)
    bx(w, 'plain', (.30, .22, .01), (-.26, -.06, .894), SOOT, 0)
    bx(w, 'plain', (1.2, .012, .20), (0, -.316, .55), RED, 0)
    m = T(.32, .10, .86)
    bx(w, 'paint', (.42, .16, .62), (0, 0, .31), IVORY, .03, m=m)
    bx(w, 'plain', (.34, .02, .26), (0, -.082, .42), SOOT, 0, m=m)
    for s in (-1, 1):
        bx(w, 'lamp', (.05, .01, .07), (s * .08, -.095, .46), rgb('#8fe0a0'), 0, m=m)
    bx(w, 'lamp', (.18, .01, .022), (0, -.095, .35), rgb('#8fe0a0'), 0, m=m)
    bx(w, 'plain', (.16, .02, .02), (0, -.085, .16), SOOT, 0, m=m)
    w.tube([(.32, .16, 1.4), (.32, .16, 1.95)], .018, 5, mat='metal', tint=STEEL)
    w.lathe([(.05, 0), (.05, .14), (0, .16)], 8, m=T(.32, .16, 1.95), mat='lamp', tint=rgb('#ff5a3a'))
    w.solid((1.2, .62, .9), (0, 0, .45), 0, METAL)
    w.solid((.42, .2, .7), (.32, .1, 1.2), 0, METAL)


@piece
def waiting(w, pose=0):
    """A mannequin that has sat down: for him the shopping took a little longer. He sits at 0.42 m, front to -y."""
    k = dict(mat='plain', sharp=50)
    ring = lambda z, a, b, y=0.0: [(a * math.cos(math.tau * i / 8), y + b * math.sin(math.tau * i / 8), z) for i in range(8)]
    lean = .10 if pose == 1 else -.06
    w.loft([ring(.42, .17, .13, .05), ring(.62, .14, .10, .05), ring(.88, .19, .12, .03 + lean * .5), ring(1.00, .19, .09, lean), ring(1.06, .07, .06, lean)], tint=MAIN, **k)
    head = T(0, lean - (.06 if pose != 1 else -.05), 1.22) @ R(28 if pose != 1 else -26, 'X')
    w.ball(1, 9, 7, m=head @ f.xf((0, 0, 0), (0, 0, 0), (.088, .108, .125)), mat='plain', tint=SKIN)
    w.lathe([(.16, 0), (.15, .02), (.095, .03), (.085, .11), (0, .12)], 10, m=head @ T(0, .0, .075), mat='plain', tint=SOOT)
    for s in (-1, 1):
        w.tube([(s * .09, .02, .48), (s * .11, -.40, .50), (s * .11, -.42, .08)], [.085, .07, .045], 6, tint=NIGHT, **k)
        bx(w, 'plain', (.09, .24, .07), (s * .11, -.48, .04), SOOT, 0)
        hand = (s * .10, -.34, .78) if pose == 0 else (s * .16, -.22, .56)
        w.tube([(s * .20, lean, .96), (s * .27, -.06, .74), hand], [.05, .042, .03], 6, tint=MAIN, **k)
        w.ball(.036, 6, 4, m=T(*hand), mat='plain', tint=SKIN)
    if pose == 0:
        for s in (-1, 1):
            bx(w, 'paper', (.30, .006, .40), (s * .145, -.37, .86), rgb('#d9d2bd'), 0, (14, 0, s * 10))


@piece
def mirror(w):
    """A mirror on a stand, 0.8 x 1.9 m, in three parts. It shows what one wants to see: nothing."""
    for s, a in ((0, 0), (-1, 24), (1, -24)):
        m = T(s * .62, -.02 - .10 * abs(s), 0) @ R(a, 'Z')
        bx(w, 'wood', (.62, .05, 1.92), (0, 0, 1.02), WALNUT, .01, m=m)
        bx(w, 'metal', (.50, .01, 1.72), (0, -.031, 1.03), rgb('#c3d0d2'), 0, m=m)
    bx(w, 'wood', (.7, .5, .06), (0, .05, .03), WALNUT, 0)
    w.solid((1.75, .35, 1.95), (0, -.05, .97), 0, WOOD)


@piece
def cabin(w, tint=WINE):
    """A fitting room, 1.2 x 1.2 m, 2.3 m high. The curtain is half drawn. Its back is y = 0."""
    for s in (-1, 1):
        bx(w, 'panel', (.05, 1.2, 2.2), (s * .60, -.60, 1.12), rgb('#d8c9a8'), 0)
    bx(w, 'metal', (.60, .02, 1.5), (0, -.02, 1.15), rgb('#c3d0d2'), 0)
    w.tube([(-.6, -1.18, 2.2), (.6, -1.18, 2.2)], .016, 5, mat='metal', tint=BRASS)
    sheet(w, 16, 3, lambda u, v: (.58 - .66 * u, -1.18 + .05 * math.sin(u * 30), 2.18 - 2.0 * v), 'cloth', tint, back=True, sharp=80)
    bx(w, 'wood', (1.1, .35, .04), (0, -.19, .45), PINE, 0)
    for s in (-1, 1):
        w.solid((.06, 1.2, 2.2), (s * .60, -.60, 1.1), 0, WOOD)


# ------------------------------------------------------------------ upstairs
@piece
def telly(w, kind=0, tint=WALNUT):
    """A television on legs, 0.9 m wide. The picture comes with the sale, but some need no power."""
    bx(w, 'wood', (.90, .42, .62), (0, 0, .75), tint, .03)
    bx(w, 'plain', (.66, .02, .50), (-.08, -.215, .75), SOOT, .02)
    pic(w, f'tv{kind}', (-.38, -.228, .53), (.22, -.228, .53), (.22, -.228, .97), (-.38, -.228, .97))
    for i in range(2):
        w.lathe([(.035, 0), (.03, .03), (0, .03)], 8, m=T(.34, -.215, .88 - .12 * i) @ R(90, 'X'), mat='metal', tint=BRASS)
    bx(w, 'plain', (.12, .012, .18), (.34, -.216, .60), LACQUER, 0)
    for s in (-1, 1):
        for q in (-1, 1):
            w.tube([(s * .34, q * .14, .44), (s * .40, q * .18, 0)], .022, 5, mat='wood', tint=tint)
        w.tube([(0, .05, 1.06), (s * .28, .08, 1.50)], .008, 4, mat='metal', tint=STEEL)
    bx(w, 'mains', (.60, .004, .006), (-.08, -.23, .985), rgb('#a8c8e8'), 0)
    w.solid((.9, .42, 1.06), (0, 0, .53), 0, WOOD)


@piece
def tellies(w, cols=4, rows=3):
    """A wall of televisions, all on the same channel. Wall piece."""
    for z in range(rows + 1):
        bx(w, 'wood', (cols * .78 + .06, .46, .04), (0, -.23, .14 + z * .72), PINE, 0)
    for s in (-1, 1):
        bx(w, 'wood', (.04, .46, .16 + rows * .72), (s * (cols * .39 + .03), -.23, .08 + rows * .36), PINE, 0)
    r = random.Random(5)
    for i in range(cols):
        for k in range(rows):
            x, z = (i - (cols - 1) / 2) * .78, .16 + k * .72
            if r.random() < .10:
                continue
            bx(w, 'paint', (.70, .40, .58), (x, -.24, z + .29), r.choice((LACQUER, WALNUT, rgb('#a8443c'), IVORY)), .03)
            p = (x - .29, x + .19, -.443, z + .09, z + .49)
            pic(w, f'tv{r.choice((0, 1, 1, 2, 2))}', (p[0], p[2], p[3]), (p[1], p[2], p[3]), (p[1], p[2], p[4]), (p[0], p[2], p[4]))
            for q in range(2):
                bx(w, 'metal', (.045, .02, .045), (x + .27, -.446, z + .40 - .12 * q), BRASS, .01)
    w.solid((cols * .78 + .06, .46, .2 + rows * .72), (0, -.23, .1 + rows * .36), 0, WOOD)


@piece
def crockery(w, seed=1, W=1.8):
    """Shelves full of plates, cups and pots that nobody has broken yet, 1.8 m wide. Wall piece, 2 m high."""
    r = random.Random(seed)
    white, blue = rgb('#eef0ea'), rgb('#7f9fc0')
    bx(w, 'wood', (W, .03, 2.0), (0, -.015, 1.0), rgb('#c9d4cc'), 0)
    for s in (-1, 1):
        bx(w, 'wood', (.04, .36, 2.0), (s * W / 2, -.18, 1.0), rgb('#c9d4cc'), 0)
    for z in (.06, .52, .98, 1.44, 1.96):
        bx(w, 'wood', (W, .36, .03), (0, -.18, z), rgb('#c9d4cc'), 0)
    for z in (.075, .535, .995, 1.455):
        x = -W / 2 + .18
        while x < W / 2 - .12:
            c = r.choice((white, white, blue, rgb('#e6c9c0')))
            what = r.choice('ppscv')
            if what == 'p':      # A plate on its edge.
                w.lathe([(0, 0), (.09, .0), (.15, .025), (.145, .032), (0, .012)], 12, m=T(x, -.12, z + .155) @ R(78, 'X'), mat='enamel', tint=c)
            elif what == 's':
                for k in range(r.choice((4, 6, 8))):
                    w.lathe([(.08, 0), (.13, .018), (0, .018)], 10, m=T(x, -.19, z + k * .017), mat='enamel', tint=c)
            elif what == 'c':
                for k in (-1, 1):
                    w.lathe([(.035, 0), (.055, .07), (.05, .07), (.03, .01)], 8, m=T(x + k * .07, -.2, z), mat='enamel', tint=c, cap=False)
            else:
                h = r.uniform(.18, .32)
                w.lathe([(.05, 0), (.10, h * .4), (.045, h * .8), (.07, h), (0, h * .98)], 10, m=T(x, -.19, z), mat='enamel', tint=c)
            x += r.uniform(.24, .34)
    w.solid((W, .36, 2.0), (0, -.18, 1.0), 0, WOOD)


@piece
def tower(w):
    """The pride of the department: a tower of cups on a round table. It has stood there since that morning, and so should you."""
    w.lathe([(.35, 0), (.35, .03), (.05, .07), (.05, .70), (.62, .74), (.62, .78), (0, .78)], 16, mat='wood', tint=WALNUT)
    white, gold = rgb('#f1f2ec'), rgb('#dcb45c')
    z = .78
    for n, r_ in ((10, .44), (8, .35), (6, .26), (5, .20), (3, .12), (1, 0)):
        for i in range(n):
            t = math.tau * i / n + n
            w.lathe([(.04, 0), (.075, .10), (.068, .10), (.035, .012)], 8, m=T(r_ * math.cos(t), r_ * math.sin(t), z), mat='enamel', tint=white if (i + n) % 3 else gold, cap=False)
        z += .10
        w.lathe([(r_ + .10, 0), (r_ + .10, .012), (0, .012)], 14, m=T(0, 0, z), mat='enamel', tint=white)
        z += .012
    w.solid((1.0, 1.0, .8), (0, 0, .4), 0, WOOD)
    w.solid((.6, .6, .6), (0, 0, 1.1), 0, WOOD, 1)


@piece
def teddy(w, tint=rgb('#a87445')):
    """A bear, 2.6 m high as he sits. He was the prize for whoever brought back the most mothers."""
    P = dict(mat='cloth', tint=tint, sharp=80)
    soft = rgb('#dcb98a')
    w.ball(1, 14, 10, m=f.xf((0, 0, .80), (0, 0, 0), (.78, .66, .84)), **P)
    w.ball(1, 12, 8, m=f.xf((0, -.14, .80), (0, 0, 0), (.55, .56, .62)), mat='cloth', tint=soft, sharp=80)
    w.ball(1, 14, 10, m=f.xf((0, -.10, 1.92), (0, 0, 0), (.60, .54, .54)), **P)
    w.ball(1, 10, 7, m=f.xf((0, -.55, 1.80), (0, 0, 0), (.27, .22, .20)), mat='cloth', tint=soft, sharp=80)
    w.ball(1, 8, 5, m=f.xf((0, -.77, 1.90), (0, 0, 0), (.10, .07, .07)), mat='plain', tint=SOOT)
    for s in (-1, 1):
        w.ball(1, 10, 6, m=f.xf((s * .46, -.04, 2.36), (0, 0, 0), (.22, .12, .22)), **P)
        w.ball(1, 8, 5, m=f.xf((s * .46, -.12, 2.36), (0, 0, 0), (.13, .08, .13)), mat='cloth', tint=soft, sharp=80)
        w.ball(.055, 8, 5, m=T(s * .21, -.58, 2.03), mat='plain', tint=SOOT)
        w.ball(1, 10, 7, m=f.xf((s * .74, -.34, 1.10), (34, s * 30, 0), (.21, .23, .48)), **P)
        w.ball(1, 10, 7, m=f.xf((s * .50, -.78, .28), (0, 0, s * 16), (.28, .60, .28)), **P)
        w.ball(1, 9, 5, m=f.xf((s * .64, -1.32, .30), (0, 0, s * 16), (.22, .09, .24)), mat='cloth', tint=soft, sharp=80)
    for s in (-1, 1):
        w.prism([(0, 0), (s * .34, .18), (s * .34, -.18)], .10, 0, 1, T(0, -.58, 1.40), 'Y', mat='cloth', tint=RED)
    w.ball(.09, 7, 5, m=T(0, -.60, 1.40), mat='cloth', tint=RED)
    w.solid((1.6, 1.3, 1.5), (0, 0, .75), 0, WOOD)
    w.solid((1.1, 1.0, 1.0), (0, -.1, 2.0), 0, WOOD)
    w.solid((1.5, 1.0, .5), (0, -.9, .25), 0, WOOD)


@piece
def rocking_cow(w, tint=MAIN):
    """A cow on rockers, for children with strong nerves, 1.1 m long. Head to -y."""
    for s in (-1, 1):
        w.tube([(s * .20, -.55 + 1.1 * i / 8, .03 + .30 * (i / 4 - 1) ** 2) for i in range(9)], .025, 5, mat='wood', tint=PINE)
        for y in (-.26, .26):
            w.tube([(s * .20, y * 1.15, .10), (s * .11, y, .48)], .032, 5, mat='wood', tint=PINE)
    w.ball(1, 10, 7, m=f.xf((0, 0, .58), (0, 0, 0), (.19, .38, .19)), mat='paint', tint=tint)
    w.ball(1, 9, 6, m=f.xf((0, -.44, .78), (22, 0, 0), (.13, .20, .14)), mat='paint', tint=tint)
    w.ball(1, 7, 5, m=f.xf((0, -.61, .73), (0, 0, 0), (.09, .06, .07)), mat='paint', tint=rgb('#e3a49c'))
    w.tube([(-.26, -.32, .84), (.26, -.32, .84)], .018, 5, mat='wood', tint=WALNUT)
    for s in (-1, 1):
        w.ball(1, 7, 4, m=f.xf((s * .17, -.40, .88), (0, s * 20, 0), (.08, .03, .045)), mat='paint', tint=tint)
        w.ball(.02, 5, 4, m=T(s * .08, -.60, .83), mat='plain', tint=SOOT)
        w.ball(1, 7, 5, m=f.xf((s * .10, .08, .62), (0, 0, 0), (.11, .15, .12)), mat='paint', tint=rgb('#3a2c24'))
    bx(w, 'cloth', (.30, .26, .04), (0, .02, .77), RED, .015)
    w.solid((.5, 1.1, .85), (0, 0, .42), 0, WOOD, 2)


@piece
def ball_pit(w, S=2.6):
    """A pit of balls behind a low wall, 2.6 m square. Something has moved in there."""
    r = random.Random(4)
    for s, a in ((-1, 0), (1, 0), (-1, 90), (1, 90)):
        size = (S, .16, .52) if a == 0 else (.16, S, .52)
        at = (0, s * S / 2, .26) if a == 0 else (s * S / 2, 0, .26)
        bx(w, 'cloth', size, at, (rgb('#3f7f8c'), RED, rgb('#d8b13a'), rgb('#5f8f4a'))[(s + 1) // 2 + (2 if a else 0)], .05)
    colours = [rgb(c) for c in ('#c8443c', '#d8b13a', '#3f7f8c', '#5f8f4a', '#d9763a', '#d98a92')]
    n = 11
    for i in range(n):
        for k in range(n):
            x, y = (i + .5) / n * (S - .2) - S / 2 + .1, (k + .5) / n * (S - .2) - S / 2 + .1
            w.ball(.125, 6, 4, m=T(x + r.uniform(-.04, .04), y + r.uniform(-.04, .04), .30 + r.uniform(-.03, .07)), mat='plain', tint=r.choice(colours))
    bx(w, 'plain', (S - .1, S - .1, .02), (0, 0, .28), NIGHT, 0)
    for s in (-1, 1):
        w.solid((S, .16, .5), (0, s * S / 2, .25), 0, WOOD, 2)
        w.solid((.16, S, .5), (s * S / 2, 0, .25), 0, WOOD, 2)


@piece
def low_bed(w, tint=MAIN):
    """A bed one can walk over: what lies in it, lies on it (its floor comes with store_rooms.bed). Double, 1.7 x 2.1 m, 0.45 m high, head towards +y."""
    bx(w, 'wood', (1.72, 2.08, .20), (0, 0, .16), WALNUT, .01)
    bx(w, 'cloth', (1.60, 1.98, .20), (0, 0, .345), LINEN, .05)
    f.board(w, 1.76, 1.02, .18, T(0, 1.05, .06), WALNUT)
    f.drape(w, 1.60, .455, -1.0, .36, .26, 'blanket', tint, seed=2)
    for s in (-1, 1):
        pillow(w, (.66, .40, .17), T(s * .39, .74, .50) @ R(12, 'X') @ R(s * 4, 'Z'), n=5)
    # A price on a string.
    bx(w, 'paper', (.16, .006, .11), (.62, -1.05, .30), rgb('#f0e6cd'), 0, (0, 8, 0))
    w.solid((1.72, .10, 1.0), (0, 1.05, .5), 0, WOOD)


@piece
def emperor(w):
    """The largest bed of the house, 4.4 x 3.8 m, on two steps, under a sky of velvet. Head towards +y."""
    W, L = 4.4, 3.8
    bx(w, 'wood', (W + 1.2, L + .8, .18), (0, -.2, .09), WALNUT, 0)
    bx(w, 'wood', (W, L, .18), (0, 0, .27), WALNUT, 0)
    bx(w, 'cloth', (W - .15, L - .15, .26), (0, 0, .47), LINEN, .08)
    sheet(w, 18, 12, lambda u, v: ((W / 2 + .02) * (1 - 2 * u), -L / 2 - .02 + 2.5 * v, .635 + .05 * math.sin(u * 19) * math.sin(v * 14) + .02 * math.sin(u * 41)), 'blanket', rgb('#7a2f5a'), sharp=80)
    for i in range(6):
        pillow(w, (.68, .46, .20), T(-1.75 + i * .70, 1.42, .72) @ R(14, 'X') @ R((i * 37) % 11 - 5, 'Z'), tint=LINEN if i % 2 else rgb('#d9a9b8'), n=5)
    f.board(w, W + .1, 1.7, .5, T(0, L / 2 + .05, .1), WALNUT)
    for s in (-1, 1):
        for y in (-L / 2 + .06, L / 2 - .06):
            w.lathe([(.11, .36), (.08, .5), (.055, .9), (.075, 1.6), (.05, 2.2), (.06, 3.1)], 8, m=T(s * (W / 2 - .06), y, 0), mat='wood', tint=WALNUT)
            w.lathe([(.05, 3.1), (.12, 3.2), (.05, 3.35), (0, 3.45)], 8, m=T(s * (W / 2 - .06), y, 0), mat='metal', tint=BRASS)
            sheet(w, 8, 4, lambda u, v, y=y, s=s: (s * (W / 2 - .02 + .05 * math.sin(u * 20)), y - math.copysign(.62 * u * (1 - .55 * math.sin(math.pi * v)), y), 3.05 - 2.5 * v), 'cloth', WINE, back=True, sharp=80)
    bx(w, 'cloth', (W, L, .10), (0, 0, 3.10), WINE, 0)
    for s in (-1, 1):
        sheet(w, 24, 1, lambda u, v, s=s: (s * (W / 2 + .03), L / 2 - L * u, 3.15 - v * (.25 + .10 * abs(math.sin(u * 22)))), 'cloth', GOLD, back=True, sharp=80)
    sheet(w, 24, 1, lambda u, v: (-W / 2 + W * u, -L / 2 - .03, 3.15 - v * (.25 + .10 * abs(math.sin(u * 22)))), 'cloth', GOLD, back=True, sharp=80)
    w.solid((W + .1, .12, 2.0), (0, L / 2 + .05, 1.0), 0, WOOD)


@piece
def desk_lamp(w):
    w.lathe([(.10, 0), (.10, .02), (.015, .04), (.015, .30), (0, .3)], 9, mat='metal', tint=BRASS)
    w.lathe([(.14, .26), (.07, .40), (0, .41)], 10, mat='enamel', tint=GREEN)
    w.lathe([(.13, .265), (0, .27)], 10, mat='lamp', tint=BULB)


@piece
def sale_switch(w, on=False):
    """A lever as long as an arm on a board with lamps, 1.0 m wide, 1.7 m high. Wall piece."""
    bx(w, 'plate', (1.0, .10, 1.55), (0, -.05, 1.0), RED, .02)
    bx(w, 'plain', (.88, .02, 1.42), (0, -.108, 1.0), SOOT, 0)
    for i in range(16):
        t = i / 16 * 2 * (1.0 + 1.55)
        x, z = (-.45 + t, .27) if t < .9 else (.45, .27 + t - .9) if t < 2.36 else (.45 - (t - 2.36), 1.73) if t < 3.26 else (-.45, 1.73 - (t - 3.26))
        w.ball(.028, 6, 4, m=T(x, -.125, z), mat='mains', tint=BULB)
    bx(w, 'metal', (.16, .10, .55), (0, -.15, 1.0), OLDBRASS, .02)
    m = T(0, -.19, 1.0) @ R(52 if on else -52, 'X')
    w.tube([m @ Vector((0, 0, 0)), m @ Vector((0, -.52, 0))], .028, 7, mat='metal', tint=STEEL)
    w.ball(.075, 10, 7, m=m @ T(0, -.56, 0), mat='enamel', tint=RED)
    w.lathe([(.07, 0), (.07, .06), (0, .08)], 10, m=T(0, -.12, 1.52) @ R(90, 'X'), mat='lamp', tint=rgb('#58e08a') if on else rgb('#ff4326'), lit=False)


@piece
def shredder(w):
    """Where complaints go in. Where they come out is a basket."""
    bx(w, 'paint', (.62, .46, .92), (0, 0, .46), rgb('#8d968f'), .02)
    bx(w, 'plain', (.44, .06, .02), (0, -.02, .925), SOOT, 0)
    bx(w, 'plain', (.46, .02, .34), (0, -.235, .30), SOOT, 0)
    r = random.Random(2)
    for i in range(46):
        x, y = r.uniform(-.34, .34), -.32 - r.uniform(0, .5)
        w.tube([(x, y, .02 + r.uniform(0, .10)), (x + r.uniform(-.12, .12), y + r.uniform(-.1, .1), .05 + r.uniform(0, .16)), (x + r.uniform(-.2, .2), y + r.uniform(-.2, .2), .015)], .007, 3, mat='plain', tint=IVORY, cap=False)
    w.solid((.62, .46, .92), (0, 0, .46), 0, METAL)


@piece
def trolley(w):
    """A trolley for shopping that pulls to the left. As they all do."""
    c = dict(mat='metal', tint=STEEL)
    a, b = [(-.24, .38), (.24, .38), (.20, -.38), (-.20, -.38)], [(-.29, .46), (.29, .46), (.24, -.46), (-.24, -.46)]
    for z, p in ((.42, a), (.62, [((x0 + x1) / 2, (y0 + y1) / 2) for (x0, y0), (x1, y1) in zip(a, b)]), (.86, b)):
        w.tube([(x, y, z) for x, y in p], .011, 4, closed=True, **c)
    for (x0, y0), (x1, y1), (x2, y2), (x3, y3) in zip(a, a[1:] + a[:1], b, b[1:] + b[:1]):
        for i in range(5):
            t = i / 5
            w.tube([(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, .42), (x2 + (x3 - x2) * t, y2 + (y3 - y2) * t, .86)], .005, 3, cap=False, **c)
    for i in range(6):
        w.tube([(-.21 + i * .084, .37, .42), (-.18 + i * .072, -.37, .42)], .005, 3, cap=False, **c)
    w.tube([(-.29, .56, .96), (.29, .56, .96)], .018, 6, mat='plain', tint=RED)
    for s in (-1, 1):
        w.tube([(s * .28, .56, .96), (s * .28, .46, .86), (s * .22, .36, .14), (s * .20, -.38, .16)], .012, 4, cap=False, **c)
        for y in (.36, -.38):
            w.lathe([(.05, -.015), (.05, .015), (0, .015)], 8, m=T(s * .21, y, .055) @ R(90, 'Y'), mat='plain', tint=SOOT)
    w.solid((.6, 1.0, .95), (0, 0, .47), 0, METAL, 2)


@piece
def parcels(w, seed=1):
    """Boxes that never found a home, 1.4 m wide."""
    r = random.Random(seed)
    for x, y, z, a in ((-.42, .05, 0, .62), (.30, .0, 0, .70), (-.36, .02, .62, .46), (.25, .05, .70, .50), (.02, -.55, 0, .40), (.25, .03, 1.2, .32)):
        h = a * (.9 if z else 1)
        bx(w, 'wood', (a, a * .85, h), (x, y, z + h / 2), r.choice((rgb('#b98f62'), rgb('#a57c50'), rgb('#c9a273'))), .008, (0, 0, r.uniform(-14, 14)))
        bx(w, 'plain', (.07, a * .87, h + .008), (x, y, z + h / 2), rgb('#d8c79a'), 0)
    w.solid((1.35, .8, 1.3), (-.05, .02, .65), 0, WOOD)


@piece
def banner(w):
    """The words over the hall, on black cloth, 7 m wide. It hangs from z = 0; both sides count."""
    H = 1.5
    W = 7.0
    wave = lambda x: .10 * math.sin(x * 1.7)
    n = 14
    for s in (-1, 1):
        sheet(w, n, 1, lambda u, v, s=s: (s * W * (u - .5), wave(s * W * (u - .5)) - s * .012, -H + H * v), 'cloth', rgb('#201f24'), sharp=80)
        for i in range(n):
            x0, x1 = s * W * .46 * (2 * i / n - 1), s * W * .46 * (2 * (i + 1) / n - 1)
            pic(w, 'banner', (x0, wave(x0) - s * .03, -1.14), (x1, wave(x1) - s * .03, -1.14), (x1, wave(x1) - s * .03, -.32), (x0, wave(x0) - s * .03, -.32), (i / n, 0, (i + 1) / n, 1))
    for x in range(-9, 10):
        w.ball(.05, 6, 4, m=T(x * .37, wave(x * .37), .03), mat='mains', tint=BULB)
    for s in (-1, 1):
        w.tube([(s * W / 2, wave(s * W / 2), 0), (s * W / 2, 0, 1.6)], .012, 3, mat='plain', tint=SOOT, cap=False)


@piece
def shout(w, name, W=.9):
    """A price on cardboard, hanging on a string, seen from both sides."""
    H = W * .63
    for s in (-1, 1):
        pic(w, name, (-s * W / 2, -s * .012, -.8 - H), (s * W / 2, -s * .012, -.8 - H), (s * W / 2, -s * .012, -.8), (-s * W / 2, -s * .012, -.8))
    w.tube([(0, 0, 0), (0, 0, -.8)], .006, 3, mat='plain', tint=SOOT, cap=False)


@piece
def board(w, name, W=2.4, ratio=.24):
    """A sign that hangs from the ceiling on two rods, seen from both sides."""
    H = W * ratio
    bx(w, 'plain', (W + .08, .05, H + .08), (0, 0, -.55 - H / 2), GOLD, 0)
    for s in (-1, 1):
        pic(w, name, (-s * W / 2, -s * .028, -.55 - H), (s * W / 2, -s * .028, -.55 - H), (s * W / 2, -s * .028, -.55), (-s * W / 2, -s * .028, -.55))
        w.tube([(s * W * .4, 0, 0), (s * W * .4, 0, -.55)], .012, 4, mat='metal', tint=BRASS, cap=False)


@piece
def lustre(w):
    """The lamps of the house: a bowl of glass on a rod, for the day of the sale."""
    w.tube([(0, 0, 0), (0, 0, -.75)], .016, 5, mat='metal', tint=BRASS, cap=False)
    w.lathe([(0, -1.18), (.20, -1.12), (.34, -.95), (.36, -.86), (0, -.86)], 14, mat='mains', tint=BULB)
    w.lathe([(.37, -.88), (.39, -.85), (.37, -.82), (.10, -.76), (0, -.76)], 14, mat='metal', tint=BRASS)
    w.lathe([(0, -1.26), (.03, -1.23), (0, -1.17)], 7, mat='metal', tint=BRASS)


@piece
def night_light(w, tint=rgb('#ffb060')):
    """A lamp that has its own battery and burns a little. Wall piece, its middle is z = 0."""
    bx(w, 'metal', (.22, .07, .16), (0, -.035, 0), OLDBRASS, .01)
    bx(w, 'lamp', (.16, .02, .09), (0, -.075, 0), tint, 0)


def kit(d):
    """Names for everything that can be placed, with the size of free-standing pieces."""
    D = d.define
    for i in range(2):
        D(f'steps{i}', lambda w, i=i: steps(w, i))
        D(f'waiting{i}', lambda w, i=i: waiting(w, i))
        D(f'scents{i}', lambda w, i=i: scents(w, i + 1), (1.42, .66, 1.1))
        D(f'folded{i}', lambda w, i=i: folded(w, i + 1), (1.6, .8, .95))
        D(f'crockery{i}', lambda w, i=i: crockery(w, i + 1))
        D(f'carousel{i}', lambda w, i=i: carousel(w, i + 3))
        D(f'parcels{i}', lambda w, i=i: parcels(w, i + 1), (1.4, .9, 1.5))
    for i in range(3):
        D(f'rail{i}', lambda w, i=i: rail(w, i + 1), (1.7, .5, 1.6))
        D(f'telly{i}', lambda w, i=i: telly(w, i), (.9, .42, 1.1))
        D(f'mannequin_{"abc"[i]}', lambda w, i=i: mannequin(w, i))
    for name in ('half', 'ninety', 'last', 'free'):
        D(f'shout_{name}', lambda w, n=name: shout(w, n))
    for name, ratio in (('ladies', .23), ('gents', .23), ('perfume', .27), ('furniture', .27), ('porcelain', .27), ('toys', .27), ('tv', .27), ('beds', .23), ('checkout', .27), ('fitting', .27)):
        D(f'board_{name}', lambda w, n=name, r=ratio: board(w, n, 2.4, r))
    for name, make, size in (('balloon', balloon, (0, 0, 0)), ('podium', podium, (0, 0, 0)), ('microwave', microwave, (0, 0, 0)), ('bell_jar', bell_jar, (0, 0, 0)),
                             ('mattresses', mattresses, (0, 0, 0)), ('checkout', checkout, (1.2, .62, 2.1)), ('mirror', mirror, (1.8, .4, 1.95)), ('cabin', cabin, (0, 0, 0)), ('tellies', tellies, (0, 0, 0)), ('tower', tower, (0, 0, 0)),
                             ('teddy', teddy, (1.7, 1.4, 2.6)), ('rocking_cow', rocking_cow, (0, 0, 0)), ('ball_pit', ball_pit, (0, 0, 0)), ('bed_low', low_bed, (1.76, 2.2, 1.0)), ('emperor', emperor, (0, 0, 0)), ('desk_lamp', desk_lamp, (0, 0, 0)),
                             ('sale_switch', sale_switch, (0, 0, 0)), ('sale_switch_on', lambda w: sale_switch(w, True), (0, 0, 0)), ('shredder', shredder, (.62, .46, .92)), ('trolley_cart', trolley, (.6, 1.0, .95)), ('banner', banner, (0, 0, 0)),
                             ('lustre', lustre, (0, 0, 0)), ('night_light', night_light, (0, 0, 0)), ('till', till, (0, 0, 0))):
        D(name, make, size)
