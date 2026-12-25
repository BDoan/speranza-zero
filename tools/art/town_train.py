"""The night train: an engine that runs in its sleep, a sleeping car, warm milk, and what tells it to stop.

Built like the other pieces of the town (town_things.py), along x, rails at z = 0. It goes towards -x.
The game moves the four parts of it (src/world/train.ts); its measures are at the end.
"""
import math

import bpy  # Comes first: it brings bmesh and mathutils.
import bmesh
from mathutils import Matrix, Vector
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

import town_big as big
from build import METAL, WOOD, rgb
from furnish import R, T, bx, piece
from kit import xf
from rooms import Z, quad, sheet
from town_things import GLOW, IRON, LINEN, MAIN, NIGHT, STEEL, WOODY, cow

NIGHTBLUE, DEEP, GOLD, CREAM, WINE, SOOT = map(rgb, ('#2b3f68', '#1c2a47', '#d6a94c', '#efe6d0', '#9c3436', '#34322f'))
ROSE, HIDE = rgb('#d9a79a'), rgb('#efe9dc')


def words(w, text, size, m, tint, font='josefin700', spacing=1.0, mat='plain'):
    """Letters cut out of tin: they stand in the x-y plane of a matrix, centred, and look along its z."""
    c = bpy.data.curves.new('words', 'FONT')
    c.body, c.size, c.align_x, c.align_y, c.resolution_u, c.space_character = text, size, 'CENTER', 'CENTER', 2, spacing
    c.font = bpy.data.fonts.load(f'{w.fonts}/{font}.ttf', check_existing=True)
    ob = bpy.data.objects.new('words', c)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bm = bmesh.new()
    bm.from_mesh(me)
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=size * .002)
    bm.normal_update()
    for f in bm.faces:
        if f.normal.z < 0:
            f.normal_flip()
    # Curves come with an empty picture layer of their own.
    for lay in list(bm.loops.layers.uv):
        bm.loops.layers.uv.remove(lay)
    w.add(bm, mat, m=m, smooth=False, tint=tint)


def side(s, x, z, y):
    """The plane of a side wall: s = 1 for the one that looks to +y. Its x runs to the reader's right."""
    m = Matrix((((-s, 0, 0, x), (0, 0, s, s * y), (0, 1, 0, z), (0, 0, 0, 1))))
    return m


def plate(w, shape, m, tint, mat='plain', lift=.0):
    """A flat shape in such a plane."""
    q = m.to_3x3()
    sheet(w, shape, m @ Vector((0, 0, lift)), q @ Vector((1, 0, 0)), q @ Vector((0, 1, 0)), q @ Vector((0, 0, 1)), mat, tint)


def bogie(w, x, span=1.2):
    """Two axles and what holds them."""
    for dx in (-span / 2 - .1, span / 2 + .1):
        for y in (-.80, .80):
            w.lathe([(.46, -.05), (.46, .02), (.41, .06), (.18, .05), (0, .08)], 12, m=xf((x + dx, y, .46), (90 if y < 0 else -90, 0, 0)), mat='plate', tint=SOOT, cap=False)
        bx(w, 'plate', (.13, 1.6, .13), (x + dx, 0, .46), SOOT, 0)
    for s in (-1, 1):
        bx(w, 'plate', (span + 1.0, .10, .20), (x, s * .92, .52), SOOT, 0)
        bx(w, 'plate', (.42, .16, .34), (x, s * .96, .46), rgb('#4a4540'), 0)


def buffers(w, x, s):
    for y in (-.75, .75):
        w.lathe([(.07, 0), (.07, .26), (.20, .28), (.20, .34), (0, .36)], 9, m=xf((x, y, 1.0), (0, 90 * s, 0)), mat='plate', tint=SOOT, cap=False)


def ring(x, half, low, high, r, n=5):
    """A cross section with round shoulders, from the lower left round the top to the lower right."""
    pts = [(x, -half, low)]
    for i in range(n + 1):
        a = math.pi - math.pi / 2 * i / n
        pts.append((x, -half + r + r * math.cos(a), high - r + r * math.sin(a)))
    for i in range(n + 1):
        a = math.pi / 2 - math.pi / 2 * i / n
        pts.append((x, half - r + r * math.cos(a), high - r + r * math.sin(a)))
    pts.append((x, half, low))
    return pts


def nightcap(w):
    """Knitted from tin, and long enough for a whole locomotive."""
    path = [((-2.15, 0, 3.66), 1.16), ((-1.98, 0, 4.12), 1.10), ((-1.66, .02, 4.55), .95), ((-1.18, .08, 4.86), .76), ((-.55, .20, 4.98), .57), ((.10, .38, 4.86), .42), ((.66, .60, 4.52), .30), ((1.06, .82, 4.06), .20), ((1.26, .96, 3.62), .13)]
    P = [Vector(p) for p, _ in path]
    rings = []
    for i, (p, (_, r)) in enumerate(zip(P, path)):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized() if i else Vector((0, 0, 1))
        u = Vector((0, 1, 0)) - d * d.y
        u.normalize()
        v = d.cross(u)
        rings.append([p + u * r * math.cos(math.tau * k / 14) + v * r * math.sin(math.tau * k / 14) for k in range(14)])
    for i, (a, b) in enumerate(zip(rings, rings[1:])):
        # Two stripes for every bend.
        mid = [p.lerp(q, .5) for p, q in zip(a, b)]
        w.loft([a, mid], cap=False, mat='plain', tint=CREAM, sharp=80)
        w.loft([mid, b], cap=False, mat='plain', tint=WINE, sharp=80)
    w.torus(1.15, .20, 18, 7, m=T(-2.15, 0, 3.74), mat='plain', tint=CREAM)
    w.ball(.30, 10, 7, m=T(1.30, 1.0, 3.36), mat='plain', tint=CREAM)


def lid(w, m, r, tint):
    """The upper lid of a headlight, three quarters shut, with lashes."""
    w.ball(r * 1.10, 14, 6, m=m @ R(-24, 'Y'), cut=(4, 90), mat='plain', tint=tint)
    w.torus(r * 1.10, r * .07, 16, 5, m=m @ R(-24, 'Y') @ T(0, 0, r * .06), mat='plain', tint=DEEP)
    for i in range(5):
        a = math.radians(180 + (i - 2) * 24)
        p = Vector((math.cos(a), math.sin(a), .02)) * r * 1.10
        q = Vector((math.cos(a) * 1.42, math.sin(a) * 1.46, -.20)) * r * 1.10
        w.tube([m @ R(-24, 'Y') @ p, m @ R(-24, 'Y') @ (p.lerp(q, .55) + Vector((0, 0, -.02))), m @ R(-24, 'Y') @ q], [r * .055, r * .045, r * .012], 5, mat='plain', tint=DEEP)


@piece
def loco(w):
    """The engine. Nobody has been awake in it for years."""
    H = 1.36
    bx(w, 'plate', (9.3, 2.5, .30), (0, 0, 1.02), SOOT, 0)
    for x in (-2.95, 2.95):
        bogie(w, x, 1.4)
    bx(w, 'plate', (2.0, 2.2, .58), (0, 0, .60), SOOT, .05)
    buffers(w, 4.62, 1)
    # Hood, windscreen, cab and engine room in one piece of tin.
    rings = [ring(4.72, H, 1.16, 3.62, .55), ring(-2.45, H, 1.16, 3.62, .55), ring(-2.70, H - .01, 1.16, 3.56, .52), ring(-3.34, H - .03, 1.16, 2.72, .40), ring(-3.55, H - .04, 1.16, 2.62, .40),
             ring(-4.25, H - .12, 1.16, 2.50, .46), ring(-4.62, H - .30, 1.18, 2.28, .50), ring(-4.80, H - .62, 1.24, 1.98, .34)]
    w.loft(rings, mat='plain', tint=NIGHTBLUE, sharp=34)
    # The windscreen: two dark panes, blinds half down.
    a, b = Vector((-2.70, 0, 3.56)), Vector((-3.34, 0, 2.72))
    n = Vector((-.795, 0, .606))
    for s in (-1, 1):
        p = lambda t, y: a.lerp(b, t) + Vector((0, s * y, 0)) + n * .02
        q = [p(.90, .10), p(.90, 1.06), p(.16, .92), p(.16, .10)]
        quad(w, *(q if s < 0 else q[::-1]), 'glass')
        q = [p(.52, .12), p(.52, .99), p(.18, .92), p(.18, .12)]
        q = [v + n * .012 for v in q]
        quad(w, *(q if s < 0 else q[::-1]), 'plain', CREAM)
    # Its name for those who stand in front of it, and an excuse.
    for s in (-1, 1):
        w.beam('plain', (-4.98, s * 1.18, .30), (-4.98, s * 1.18, 1.10), .10, .10, tint=SOOT)
    bars = [(-5.52, 0), (-5.40, .42), (-5.20, .82), (-4.98, 1.20)]
    for s in (-1, 1):
        for (x0, y0), (x1, y1) in zip(bars, bars[1:]):
            q = [(x0, s * y0, .22), (x1, s * y1, .22), (x1 + .34, s * y1, 1.02), (x0 + .34, s * y0, 1.02)]
            quad(w, *(q if s < 0 else q[::-1]), 'plain', WINE)
            quad(w, *(q[::-1] if s < 0 else q), 'plain', SOOT)
        w.beam('plain', (-5.54, 0, .20), (-4.98, s * 1.22, .20), .08, .10, tint=GOLD)
        w.beam('plain', (-5.20, 0, 1.04), (-4.64, s * 1.22, 1.04), .08, .10, tint=GOLD)
    m = Matrix(((0, -.39, -.92, -5.47), (-1, 0, 0, 0), (0, .92, -.39, .62), (0, 0, 0, 1)))
    q = Polygon([(-.98, -.22), (.98, -.22), (.98, .22), (-.98, .22)]).buffer(.05, join_style='mitre')
    plate(w, q, m, CREAM, lift=.05)
    plate(w, q, m @ T(0, 0, .04) @ R(180, 'Y'), SOOT)
    words(w, 'SORRY', .44, m @ T(0, -.02, .062), WINE, spacing=1.25)
    # Asleep: lids over the lamps, a mouth that snores, a moon.
    for s in (-1, 1):
        c = T(-4.42, s * .66, 2.30)
        w.lathe([(.36, 0), (.36, .34), (.30, .40), (.28, .34)], 14, m=c @ R(-90, 'Y') @ T(0, 0, -.16), mat='plain', tint=DEEP, cap=False)
        w.ball(.285, 12, 5, m=c @ R(-90, 'Y') @ T(0, 0, .06), cut=(8, 90), mat='lamp', tint=GLOW)
        lid(w, c @ T(-.06, 0, 0) @ R(0, 'Z'), .30, NIGHTBLUE)
    w.torus(.24, .07, 16, 6, m=T(-4.83, 0, 1.56) @ R(90, 'Y'), mat='plain', tint=WINE)
    w.lathe([(0, 0), (.24, 0)], 14, m=T(-4.815, 0, 1.56) @ R(-90, 'Y'), mat='plain', tint=NIGHT, cap=False)
    moon = Point(0, 0).buffer(.23, 10).difference(Point(.11, .05).buffer(.19, 10))
    m = Matrix(((0, .30, -.954, -4.53), (-1, 0, 0, 0), (0, .954, .30, 2.33), (0, 0, 0, 1)))
    plate(w, moon, m, GOLD, lift=.06)
    # The sides: a belt of cream, gold lines, portholes, vents, and a request.
    for s in (-1, 1):
        for z, h, t in ((1.32, .30, CREAM), (1.56, .05, GOLD), (2.86, .05, GOLD)):
            plate(w, box(-3.45, -h / 2, 4.6, h / 2) if s < 0 else box(-4.6, -h / 2, 3.45, h / 2), side(s, 0, z, H + .006), t)
        words(w, 'DO NOT WAKE THE DRIVER', .44, side(s, 1.35, 2.14, H + .012), GOLD, spacing=1.06)
        words(w, 'Zzz', .62, side(s, -3.05, 2.12, H + .012), CREAM, 'limelight')
        for x in (3.9, 3.2):
            w.lathe([(.25, 0), (.25, .05), (.20, .07), (.20, .02)], 14, m=xf((x, s * H, 3.02 - .30), (-90 * s, 0, 0)), mat='plain', tint=GOLD, cap=False)
            w.lathe([(0, .02), (.20, .02)], 14, m=xf((x, s * H, 3.02 - .30), (-90 * s, 0, 0)), mat='glass', cap=False)
        for i in range(5):
            bx(w, 'plain', (.86, .03, .05), (1.9, s * (H - .06), 2.95 + .075 * i), DEEP, 0)
            bx(w, 'plain', (.86, .03, .05), (.7, s * (H - .06), 2.95 + .075 * i), DEEP, 0)
        # Steps and rails of the cab door, and the door itself.
        ring_ = box(-.36, -.92, .36, .92).difference(box(-.31, -.87, .31, .87))
        plate(w, ring_, side(s, -2.05, 2.14, H + .009), DEEP)
        plate(w, box(-.22, .12, .22, .62), side(s, -2.05, 2.14, H + .010), None, 'glass')
        for x in (-2.52, -1.58):
            w.tube([(x, s * (H + .01), 1.50), (x, s * (H + .09), 1.56), (x, s * (H + .09), 2.70), (x, s * (H + .01), 2.76)], .022, 5, mat='plain', tint=GOLD)
        for z in (.62, .94):
            bx(w, 'plate', (.62, .20, .05), (-2.05, s * (H - .06), z), SOOT, 0)
    # On the roof: two chimneys, a fan, and what keeps its head warm.
    for x in (2.3, 2.95):
        w.lathe([(.17, 0), (.15, .10), (.15, .34), (.19, .38), (.13, .38), (.12, .1)], 10, m=T(x, 0, 3.60), mat='plate', tint=SOOT, cap=False)
    w.lathe([(.56, 0), (.56, .12), (.48, .16), (.46, .08), (0, .08)], 16, m=T(3.95, 0, 3.60), mat='plate', tint=SOOT, cap=False)
    nightcap(w)
    w.solid((9.6, 2.8, 3.6), (0, 0, 1.9), 0, METAL)


# The sleeping car: half its length, half its width, the height of its low floor, of its beds and of its ceiling.
LONG, HALF, LOW, BED, CEILING = 6.2, 1.38, .245, 1.18, 2.62
DOOR = 1.2


def passenger(w, s):
    """Somebody of glass fibre in her bed over the wheels, with a mask. s: which end of the car. Her head hangs into the aisle."""
    a, b = LONG - 2.14, LONG - .10
    bx(w, 'plain', (b - a, 2.44, .16), (s * (a + b) / 2, 0, BED + .08), LINEN, .05)
    old = w.space
    # Along the car, nose to its middle and a little down.
    w.space = old @ T(s * (a + 1.02), 0, BED + .16 - .50) @ R(-90 * s, 'Z') @ R(9, 'X') @ Matrix.Scale(.84, 4)
    cow(w, HIDE, lies=True)
    w.tube([(.21, -1.04, 1.45), (.17, -1.22, 1.45), (0, -1.29, 1.48), (-.17, -1.22, 1.45), (-.21, -1.04, 1.45)], [.05, .085, .075, .085, .05], 6, mat='plain', tint=WINE)
    w.space = old
    # A blanket over all but her head and shoulders.
    lump = []
    for t, wide, high in ((.50, .62, .60), (.62, .74, .70), (.95, .84, .74), (1.40, .82, .70), (1.80, .72, .56), (1.98, .60, .10)):
        x = s * (a + t)
        lump.append([(x, -wide - .18, BED + .17), (x, -wide, BED + .17 + high * .45), (x, -wide * .55, BED + .17 + high * .92), (x, 0, BED + .17 + high * 1.06), (x, wide * .55, BED + .17 + high * .92), (x, wide, BED + .17 + high * .45), (x, wide + .18, BED + .17)])
    for i, (p, q) in enumerate(zip(lump, lump[1:])):
        w.loft([p, q], closed=False, cap=False, mat='plain', tint=rgb('#b9553f') if i % 2 else WINE, sharp=60)
    bx(w, 'plain', (.52, 1.0, .20), (s * (a + .16), 0, BED + .25), CREAM, .07)


@piece
def sleeper(w):
    """The sleeping car. Its windows have been open since that night; two passengers have not noticed."""
    W = HALF
    for x in (-LONG + 1.25, LONG - 1.25):
        bogie(w, x, .9)
    for s in (-1, 1):
        buffers(w, s * (LONG - .02), s)
        bx(w, 'plate', (2.2, 2 * W - .1, .14), (s * (LONG - 1.1), 0, BED - .07), SOOT, 0)
        bx(w, 'planks', (.06, 2 * W - .1, BED - LOW), (s * (LONG - 2.18), 0, (BED + LOW) / 2), tuple(c * .8 for c in WOODY), 0)
    low = LONG - 2.2
    bx(w, 'plate', (2 * low, 2 * W - .06, .10), (0, 0, LOW - .09), SOOT, 0)
    sheet(w, box(-low, -W + .04, low, W - .04), (0, 0, LOW), (1, 0, 0), (0, 1, 0), Z, 'planks', (.86, .70, .52))
    # Side walls: panel, belt, posts, and the board with the name. The north side has the door.
    glass = [(-5.75, -4.35), (-4.05, -2.85), (-2.65, -1.42), (1.42, 2.65), (2.85, 4.05), (4.35, 5.75)]
    for s in (-1, 1):
        door = box(-DOOR, 0, DOOR, 2.44) if s > 0 else Polygon()
        panes = [box(a, 1.34, b, 2.40) for a, b in (glass if s > 0 else glass + [(-1.22, 1.22)])]
        wall = unary_union([box(-low, .10, low, 2.96), box(-LONG, .86, LONG, 2.96)]).difference(unary_union([*panes, door]))
        frame = Matrix(((1, 0, 0, 0), (0, 0, s, s * W), (0, 1, 0, 0), (0, 0, 0, 1)))
        for lift, face_, mat, tint in ((0, s, 'plain', NIGHTBLUE), (-.07, -s, 'planks', (.80, .58, .40))):
            sheet(w, wall, (0, s * (W + lift), 0), (1, 0, 0), Z, (0, face_, 0), mat, tint)
        for a, b in [(p.bounds[0], p.bounds[2]) for p in panes]:
            for (x0, z0), (x1, z1) in (((a, 1.34), (b, 1.34)), ((a, 2.40), (b, 2.40)), ((a, 1.34), (a, 2.40)), ((b, 1.34), (b, 2.40))):
                w.beam('plain', (x0, s * (W - .03), z0), (x1, s * (W - .03), z1), .11, .06, tint=GOLD if z0 == z1 == 1.34 else CREAM)
            # Curtains, pushed to the sides.
            for x, k in ((a, 1), (b, -1)):
                pts = [(x + k * t * .30, s * (W - .10 - (.035 if j % 2 else 0)), 0) for j, t in enumerate((0, .25, .5, .75, 1))]
                for p, q in zip(pts, pts[1:]):
                    f = [(p[0], p[1], 1.42), (q[0], q[1], 1.42), (q[0], q[1], 2.40), (p[0], p[1], 2.40)]
                    quad(w, *f, 'plain', WINE)
                    quad(w, *f[::-1], 'plain', WINE)
        for z, h, t in ((1.22, .05, GOLD), (.30, .05, GOLD), (2.94, .05, GOLD)):
            for x0, x1 in ((-LONG if z > .9 else -low, -DOOR), (DOOR, LONG if z > .9 else low)) if s > 0 and z < 2.4 else ((-LONG if z > .9 else -low, LONG if z > .9 else low),):
                sheet(w, box(x0, z - h / 2, x1, z + h / 2), (0, s * (W + .006), 0), (1, 0, 0), Z, (0, s, 0), 'plain', t)
        words(w, 'NIGHT TRAIN', .36, side(s, 0, 2.68, W + .012), GOLD, spacing=1.35)
        for x in (-2.75, 2.75):
            words(w, 'SLEEPING CAR', .24, side(s, x, .78, W + .012), GOLD, spacing=1.15)
        if s < 0:
            words(w, 'DO NOT DISTURB', .24, side(s, 0, .78, W + .012), CREAM, spacing=1.15)
        if s > 0:
            for x in (-DOOR, DOOR):
                w.beam('plain', (x, W - .03, LOW), (x, W - .03, 2.44), .12, .10, tint=CREAM)
                w.tube([(x * .93, W - .16, .75), (x * .93, W - .16, 1.75)], .022, 6, mat='plain', tint=GOLD)
            w.beam('plain', (-DOOR, W - .03, 2.44), (DOOR, W - .03, 2.44), .12, .10, tint=CREAM)
            bx(w, 'plate', (2 * DOOR, .20, .05), (0, W + .06, LOW - .025), GOLD, 0)
    for s in (-1, 1):
        # The ends, with a round window each.
        hole = Point(0, 1.95).buffer(.30, 8)
        end = Polygon([(-W, .86), (W, .86), (W, 2.96), (W - .5, 3.30), (-W + .5, 3.30), (-W, 2.96)]).difference(hole)
        sheet(w, end, (s * LONG, 0, 0), (0, 1, 0), Z, (s, 0, 0), 'plain', NIGHTBLUE)
        sheet(w, end, (s * (LONG - .06), 0, 0), (0, 1, 0), Z, (-s, 0, 0), 'planks', (.80, .58, .40))
        w.torus(.31, .04, 16, 5, m=T(s * LONG, 0, 1.95) @ R(90, 'Y'), mat='plain', tint=GOLD)
    # Roof, ceiling and lamps.
    prof = [(W + .06, 2.94), (W - .12, 3.16), (W - .55, 3.34), (0, 3.42)]
    prof = prof + [(-y, z) for y, z in prof[-2::-1]]
    for (y0, z0), (y1, z1) in zip(prof, prof[1:]):
        quad(w, (-LONG - .06, y0, z0), (LONG + .06, y0, z0), (LONG + .06, y1, z1), (-LONG - .06, y1, z1), 'plate', (.42, .44, .48))
    for s in (-1, 1):
        sheet(w, Polygon(prof), (s * (LONG + .06), 0, 0), (0, 1, 0), Z, (s, 0, 0), 'plate', (.42, .44, .48))
    for x in (-4.4, -1.5, 1.5, 4.4):
        w.lathe([(.16, 0), (.16, .10), (.26, .12), (.22, .22), (0, .26)], 10, m=T(x, 0, 3.38), mat='plate', tint=SOOT, cap=False)
    sheet(w, box(-LONG, -W, LONG, W), (0, 0, CEILING + .1), (1, 0, 0), (0, 1, 0), (0, 0, -1), 'plain', rgb('#d8cbb0'))
    for x in (-3.4, 0, 3.4):
        w.lathe([(.05, 0), (.05, -.10), (.20, -.12), (.17, -.22), (0, -.26)], 10, m=T(x, 0, CEILING + .1), mat='lamp', tint=GLOW, cap=False)
    # Two benches along the south side, a clock that has the right time once a day, and the passengers.
    for x in (-2.55, 2.55):
        bx(w, 'planks', (2.3, .46, .05), (x, -W + .34, LOW + .46), (.72, .48, .32), 0)
        bx(w, 'planks', (2.3, .05, .42), (x, -W + .12, LOW + .78), (.72, .48, .32), 0)
        for dx in (-1.0, 1.0):
            bx(w, 'plate', (.06, .40, .46), (x + dx, -W + .33, LOW + .23), GOLD, 0)
    for s in (-1, 1):
        passenger(w, s)


@piece
def sleeper_door(w):
    """Half of a stable door, for passengers with horns. Its middle is at x = 0, its face at y = 0 looks to +y."""
    bx(w, 'plain', (DOOR, .05, .98), (0, 0, LOW + .52), NIGHTBLUE, .01)
    for z in (LOW + .06, LOW + .98):
        bx(w, 'plain', (DOOR, .07, .07), (0, 0, z), GOLD, 0)
    w.beam('plain', (-DOOR / 2 + .06, .035, LOW + .10), (DOOR / 2 - .06, .035, LOW + .94), .07, .03, tint=GOLD)
    w.beam('plain', (-DOOR / 2 + .06, .035, LOW + .94), (DOOR / 2 - .06, .035, LOW + .10), .07, .03, tint=GOLD)


@piece
def milk(w):
    """What helps the engine sleep."""
    big.wagon(w, 'tank')
    for s in (-1, 1):
        plate(w, box(-2.35, -.33, 2.35, .33), side(s, 0, 2.36, 1.135), HIDE)
        words(w, 'WARM MILK', .60, side(s, 0, 2.34, 1.150), NIGHTBLUE, 'limelight', 1.1)


@piece
def semaphore(w, state='go'):
    """A signal arm on a mast, for a train that comes along -x: it is read from +x."""
    w.lathe([(.22, 0), (.22, .10), (.10, .16)], 8, mat='plate', tint=IRON, cap=False)
    w.tube([(0, 0, .1), (0, 0, 5.3)], [.085, .06], 7, mat='plate', tint=rgb('#d8d2c4'))
    w.lathe([(.09, 0), (.12, .06), (0, .30)], 7, m=T(0, 0, 5.3), mat='plate', tint=WINE, cap=False)
    # The arm points to -y when it shows itself to the driver: straight for stop, up for go.
    m = T(.10, 0, 4.85) @ R(0 if state == 'stop' else 48, 'X')
    q = m.to_3x3()
    for face_ in (1, -1):
        for a, b, t in ((-1.55, -.10, WINE), (-1.30, -1.12, CREAM)):
            sheet(w, box(a, -.13, b, .13), m @ Vector((.02 * face_ + (.012 * face_ if t == CREAM else 0), 0, 0)), q @ Vector((0, 1, 0)), q @ Vector((0, 0, 1)), q @ Vector((face_, 0, 0)), 'plain', t)
    for z, on, t in ((4.35, state == 'stop', rgb('#ff4a35')), (3.98, state == 'go', rgb('#58e08a'))):
        bx(w, 'plain', (.10, .30, .30), (.06, 0, z), NIGHT, .02)
        w.lathe([(.11, 0), (.10, .04), (0, .06)], 10, m=T(.11, 0, z) @ R(90, 'Y'), mat='lamp' if on else 'glass', tint=t if on else None, cap=False)
    for i in range(12):
        bx(w, 'plate', (.05, .34, .03), (-.10, 0, .5 + i * .3), IRON, 0)
    w.solid((.24, .24, 5.2), (0, 0, 2.6), 0, METAL)


@piece
def levers(w, state='go'):
    """The frame in the signal box: eight levers, seven of them rusted fast. Front to -y."""
    bx(w, 'plate', (2.0, .62, .34), (0, 0, .17), rgb('#3f5a4a'), .02)
    bx(w, 'plate', (2.0, .30, .10), (0, .10, .39), SOOT, 0)
    for i in range(8):
        x = -.84 + i * .24
        live = i == 5
        lean = -26 if live and state == 'stop' else 14
        m = T(x, .10, .36) @ R(lean, 'X')
        tint = WINE if live else (rgb('#4f6f7a'), rgb('#6f6a5c'), rgb('#7a7466'))[i % 3]
        w.tube([m @ Vector((0, 0, 0)), m @ Vector((0, 0, .74))], [.030, .022], 6, mat='plate', tint=tint)
        w.tube([m @ Vector((0, 0, .74)), m @ Vector((0, 0, 1.0))], .028, 6, mat='metal', tint=(1.1, 1.08, 1.0))
        w.tube([m @ Vector((0, -.05, .60)), m @ Vector((0, -.07, .88))], .010, 4, mat='metal')
        bx(w, 'plain', (.15, .02, .09), (x, -.32, .24), CREAM if live else rgb('#b9b09a'), 0)
    w.solid((2.0, .62, 1.1), (0, 0, .55), 0, METAL)


@piece
def signalman(w):
    """His chair and his blanket. He has gone to bed; the train has not noticed that either."""
    bx(w, 'planks', (.52, .50, .06), (0, 0, .46), WOODY, .01)
    for x in (-.22, .22):
        for y in (-.21, .21):
            bx(w, 'planks', (.05, .05, .46), (x, y, .23), WOODY, 0)
        bx(w, 'planks', (.05, .05, .62), (x, .23, .78), WOODY, 0)
    for z in (.72, .90, 1.04):
        bx(w, 'planks', (.46, .03, .10), (0, .23, z), WOODY, 0)
    w.loft([[(-.27, -.27, .50), (.27, -.27, .50), (.30, -.31, .20), (-.24, -.30, .16)], [(-.28, -.10, .54), (.28, -.10, .54), (.30, -.05, .50), (-.28, -.05, .50)]], closed=False, cap=False, mat='plain', tint=WINE)
    w.solid((.56, .52, .9), (0, 0, .45), 0, WOOD)


def define(d):
    d.define('loco', loco)
    d.define('sleeper', sleeper)
    d.define('sleeper_door', sleeper_door)
    d.define('milk', milk)
    for k in ('go', 'stop'):
        d.define(f'signal_{k}', lambda w, a=k: semaphore(w, a))
        d.define(f'levers_{k}', lambda w, a=k: levers(w, a), (2.0, .62, 1.4))
    d.define('signalman', signalman)


# Where it stands when it has to stop: the middle of the sleeping car's door, between two posts of the platform's roof.
STOP, TRACK, RAIL = -38.07, -202.0, .305
GAP = .75
PARTS = {'loco': STOP - LONG - GAP - 4.72, 'sleeper': STOP, 'milk': STOP + LONG + GAP + 4.45}


def train(w, d):
    """The train where it stops, the signal that makes it, and the lever for that."""
    for name, x in PARTS.items():
        d.put(name, x, TRACK, RAIL, 0, solid=False)
        d.loose[name] = len(d.rows) - 1
    for i, s in enumerate((-1, 1)):
        d.put('sleeper_door', STOP + s * DOOR / 2, TRACK + HALF + .10, RAIL, 0, solid=False)
        d.loose[f'door{i}'] = len(d.rows) - 1
    d.put('signal_go', 9.6, TRACK + 2.9, 0, 0)
    d.swaps['signal'] = d.swap(len(d.rows) - 1, 'signal_stop')
    d.put('levers_go', -66.25, -215.0, 3.3, 90)
    d.swaps['levers'] = d.swap(len(d.rows) - 1, 'levers_stop')
    d.put('signalman', -62.6, -213.5, 3.3, 200)
    # None of the cars is there when the light is computed: they would leave their shadows on the platform.
    d.spare |= {d.loose[k] for k in (*PARTS, 'door0', 'door1')}
