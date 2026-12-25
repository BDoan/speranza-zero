"""Furniture and fittings for the big buildings, made with World's shapes.

    with w.at(x, y, z, yaw):
        furnish.bed_double(w, state='bare')

Every function builds its piece round (0, 0, 0) of the World's current frame, with the front towards -y, and
adds simple solids. The floor is z = 0. Pieces that stand free have their middle at the origin. Pieces that
belong to a wall ("wall" in their description) have the wall at y = 0 and stand out towards -y. Hanging things
have the ceiling at z = 0. Their look comes from one picture set, fittings_c/_n/_d (see fittings.py).
"""
import functools
import math
import random
import zlib

import bpy  # Comes first: it brings bmesh and mathutils.
import bmesh
import numpy as np
from mathutils import Matrix, Vector, noise as mnoise

import build
from build import METAL, STONE, WOOD, rgb
from fittings import N, RECTS
from kit import xf

build.TILE.setdefault('fittings', 1.0)
build.KIND.setdefault('fittings', METAL)

WALNUT, OAK, MAHOGANY, PINE = map(rgb, ('#7d5138', '#b98f62', '#7a3c2a', '#cfa878'))
LACQUER, IVORY, IRON, COPPER = map(rgb, ('#1d1a18', '#eee4cf', '#4a4c4d', '#c67b4e'))
BRASS, STEEL, OLDBRASS = map(rgb, ('#d2a552', '#c6cacc', '#9c7c48'))
LINEN, WINE, PETROL, MOSS, MUSTARD = map(rgb, ('#e3d8c2', '#8e2f33', '#2f6468', '#66744c', '#c9943c'))
CARPET, CREAM, GREENISH = map(rgb, ('#8c2f2a', '#e6dcc4', '#8fa596'))

T = lambda x, y, z: Matrix.Translation((x, y, z))
R = lambda a, axis: Matrix.Rotation(math.radians(a), 4, axis)


# ------------------------------------------------------------------ materials
def lay(ob, name, inv, turn, luck):
    """Texture coordinates for a patch: the shape's own sides, at the patch's scale, somewhere inside it."""
    me = ob.data
    if not len(me.polygons):
        return
    x0, y0, pw, ph, dens = RECTS[name]
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    m = np.array(inv)
    co = co.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]
    vi = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', vi)
    fn = np.empty(len(me.polygons) * 3, np.float32)
    me.polygons.foreach_get('normal', fn)
    ax = np.abs(fn.reshape(-1, 3) @ np.linalg.inv(m[:3, :3])).argmax(1)
    count = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('loop_total', count)
    ax = np.repeat(ax, count)
    lo, size = co.min(0), np.ptp(co, axis=0)
    uv = np.empty((len(vi), 2))
    span = np.full(2, 1e-6)
    for a in range(3):
        q = ax == a
        u, v = sorted((i for i in range(3) if i != a), key=lambda i: size[i])
        if turn:
            u, v = v, u
        if q.any():
            uv[q] = (co[vi[q]] - lo)[:, [u, v]]
            span = np.maximum(span, size[[u, v]])
    room = np.array([pw, ph]) - 6.0
    k = min(dens, *(room / span))
    off = np.array([x0, y0]) + 3 + (room - span * k) * [luck.random(), luck.random()]
    uv = (uv * k + off) / N
    uv[:, 1] = 1 - uv[:, 1]
    me.uv_layers['tile'].data.foreach_set('uv', uv.astype(np.float32).ravel())


def piece(f):
    """Lets a function use the patches of fittings.py as materials."""
    @functools.wraps(f)
    def g(w, *a, **k):
        if 'add' in w.__dict__:
            return f(w, *a, **k)
        plain, p = w.add, w.space.translation
        luck = w.luck = random.Random(zlib.crc32(f'{f.__name__} {p.x:.1f} {p.y:.1f} {p.z:.1f}'.encode()))

        def add(bm, mat=None, m=None, tint=None, turn=False, **o):
            name = mat or w.mat
            if name not in RECTS:
                return plain(bm, name, m=m, tint=tint, turn=turn, **o)
            ob = plain(bm, 'fittings', m=m, tint=tint, **o)
            lay(ob, name, (w.space @ (m if m is not None else Matrix())).inverted(), turn, luck)
            return ob
        w.add = add
        try:
            return f(w, *a, **k)
        finally:
            del w.add
    return g


def picture(w, name, size, m, part=(0, 0, 1, 1), tint=None):
    """One of the printed details, seen from -y of its own frame. part: x, y, width, height inside it, 0 to 1."""
    x0, y0, pw, ph = RECTS[name][:4]
    x0, y0, pw, ph = x0 + pw * part[0] + .6, y0 + ph * part[1] + .6, pw * part[2] - 1.2, ph * part[3] - 1.2
    a, b = size[0] / 2, size[1] / 2
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x, 0, z)) for x, z in ((-a, -b), (a, -b), (a, b), (-a, b))])
    w.add(bm, 'fittings', m=m, tint=tint, smooth=False,
          uv=lambda c: ((x0 + (c.x / a * .5 + .5) * pw) / N, 1 - (y0 + (.5 - c.z / b * .5) * ph) / N))


def number(w, value, h, m):
    """Painted digits in a row on a white plate."""
    s = str(value)
    for i, c in enumerate(s):
        picture(w, 'digits', (h * .8, h), m @ T((i - (len(s) - 1) / 2) * h * .72, 0, 0), (int(c) / 10 + .012, 0, .076, 1), tint=OLDBRASS)


# ------------------------------------------------------------------ soft and round shapes
def bx(w, mat, size, loc, tint=None, bevel=.012, rot=None, seg=1, m=None, **k):
    """A box without a solid."""
    q = xf(loc, rot or (0, 0, 0))
    return w.box(size, bevel, seg, m=m @ q if m is not None else q, mat=mat, tint=tint, **k)


def sheet(w, nx, ny, f, mat, tint=None, back=False, m=None, sharp=60, **k):
    """A surface from f(u, v) with u and v from 0 to 1. back: also seen from behind."""
    bm = bmesh.new()
    p = [[Vector(f(i / nx, j / ny)) for i in range(nx + 1)] for j in range(ny + 1)]
    for s in ((0, 1) if back else (0,)):
        g = [[bm.verts.new(c) for c in row] for row in p]
        for j in range(ny):
            for i in range(nx):
                q = (g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i])
                bm.faces.new(q[::-1] if s else q)
        if back and not s:  # The other side lies 4 mm behind this one.
            bm.normal_update()
            p = [[v.co - v.normal * .004 for v in row] for row in g]
    return w.add(bm, mat, m=m, tint=tint, sharp=sharp, **k)


def pillow(w, size, m, mat='cloth', tint=LINEN, n=6):
    """A stuffed cushion with pinched corners, lying flat."""
    a, b, h = (s / 2 for s in size)
    bm = bmesh.new()
    rim = {}

    def v(i, j, s):
        x, y = i / n * 2 - 1, j / n * 2 - 1
        e = max(abs(x), abs(y))
        if e > .999:
            if (i, j) not in rim:
                q = 1 - .07 * (1 - (min(abs(x), abs(y))) ** 2)
                rim[i, j] = bm.verts.new((x * a * q, y * b * q, 0))
            return rim[i, j]
        z = h * ((1 - x ** 4) * (1 - y ** 4)) ** .5
        return bm.verts.new((x * a, y * b, z * s))
    for s in (1, -1):
        g = [[v(i, j, s) for i in range(n + 1)] for j in range(n + 1)]
        for j in range(n):
            for i in range(n):
                q = (g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i])
                bm.faces.new(q if s > 0 else q[::-1])
    return w.add(bm, mat, m=m, tint=tint, sharp=75)


def oval(a, b, z, n=20, e=2.0, x=0.0, y=0.0):
    """Points of a rounded outline. e: 2 is an ellipse, more is boxier."""
    out = []
    for i in range(n):
        t = 2 * math.pi * i / n
        c, s = math.cos(t), math.sin(t)
        out.append(Vector((x + a * math.copysign(abs(c) ** (2 / e), c), y + b * math.copysign(abs(s) ** (2 / e), s), z)))
    return out


def heap(w, size, h, m, mat='cloth', tint=LINEN, n=9, seed=0):
    """Cloth that was dropped: a crumpled mound."""
    def f(u, v):
        x, y = u * 2 - 1, v * 2 - 1
        d = max(0, 1 - (abs(x) ** 2.5 + abs(y) ** 2.5))
        z = h * d ** .6 * (.45 + .9 * abs(mnoise.noise(Vector((x * 2.1 + seed, y * 2.1, seed)))) + .5 * mnoise.noise(Vector((x * 4.7, y * 4.7 + seed, 1))))
        q = 1 + .16 * mnoise.noise(Vector((x * 2, y * 2, seed + 5)))
        return (x * size[0] / 2 * q, y * size[1] / 2 * q, max(.006, z))
    sheet(w, n, n, f, mat, tint, m=m)


def board(w, W, h, arch, m, tint, thick=.05, n=8):
    """A bed end or a mirror back: straight sides and a curved top."""
    top = [(W / 2 - W * i / n, h + arch * math.sin(math.pi * i / n) ** .8) for i in range(n + 1)]
    w.prism([(-W / 2, 0), (W / 2, 0)] + top, thick, bevel=.010, m=m, axis='Y', mat='wood', tint=tint)


def knob(w, loc, r=.018, tint=BRASS, out=(0, -1, 0)):
    q = Vector(out).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    w.lathe([(r * .45, 0), (r * .45, r), (r, r * 1.6), (r * .8, r * 2.5), (0, r * 2.8)], 7, m=T(*loc) @ q, mat='metal', tint=tint)


def panel_door(w, W, H, m, tint, panels=((.08, .40), (.52, .40)), thick=.026, both=False):
    """A framed door leaf with raised panels. It hangs from x = 0 to W, z = 0 to H, in the plane y = 0."""
    bx(w, 'wood', (W, thick, H), (W / 2, 0, H / 2), tint, .006, m=m)
    for z, h in panels:
        for s in ((-1, 1) if both else (-1,)):
            bx(w, 'wood', (W - .16, .016, H * h), (W / 2, s * (thick / 2 + .003), H * (z + h / 2)), tint, .014, m=m, turn=W - .16 > H * h)


# ------------------------------------------------------------------ bedrooms
def drape(w, W, z, y0, y1, drop, mat, tint, lift=0.0, ny=10, seed=0, wild=1.0):
    """A blanket over a mattress, hanging down on both sides."""
    side, total = drop, 2 * drop + W
    cols = [0, .5 * side, side - .03] + [side + .015 + (W - .03) * i / 9 for i in range(10)] + [total - side + .03, total - .5 * side, total]

    def f(u, v):
        s = cols[round(u * (len(cols) - 1))]
        y = y0 + (y1 - y0) * v
        e = .012 * wild * mnoise.noise(Vector((s * 3, y * 3, seed))) + .02 * wild * mnoise.noise(Vector((s * 1.3, y * 1.6, seed + 3)))
        if s < side or s > total - side:
            sg = -1 if s < side else 1
            d = s if s < side else total - s
            low = (1 - d / side)
            wave = .022 * wild * math.sin(y * 17 + seed) * low
            return (sg * (W / 2 + .028 + lift + .075 * low + wave), y, z - side + d - .02 + .03 * wild * low * mnoise.noise(Vector((y * 2.2, seed, sg))))
        x = s - side - W / 2
        r = max(0, abs(x) - W / 2 + .07) / .07
        return (x * (1 + .044 / W), y, z + lift + e - .012 * r * r)
    sheet(w, len(cols) - 1, ny, f, mat, tint, sharp=80)


@piece
def bed_double(w, tint=WINE, state='made', wood=WALNUT):
    """Double bed, 1.76 x 2.16 m, head towards +y. state: made, bare or broken."""
    W, L = 1.60, 2.0
    old = w.space
    if state == 'broken':
        w.space = w.space @ xf((0, 0, -.03), (2.2, -5.5, 0))
    for y, h, arch in ((L / 2 + .05, .98, .20), (-L / 2 - .05, .56, .09)):
        if state == 'broken' and y < 0:
            continue
        board(w, W + .04, h, arch, T(0, y, .10), wood)
        for s in (-1, 1):
            bx(w, 'wood', (W * .40, .02, h * .62), (s * W * .235, y - math.copysign(.028, y), .16 + h * .46), wood, .016)
            w.lathe([(.022, 0), (.036, .05), (.036, h + .06), (.026, h + .09), (.044, h + .14), (.030, h + .19), (0, h + .205)], 8, m=T(s * (W / 2 + .05), y, 0), mat='wood', tint=wood)
    for s in (-1, 1):
        bx(w, 'wood', (.035, L, .17), (s * (W / 2 + .035), 0, .30), wood, .006)
    if state == 'made':
        bx(w, 'cloth', (W, L, .24), (0, 0, .47), LINEN, .05)
        drape(w, W, .605, -L / 2 + .01, .40, .34, 'blanket', tint, seed=1)
        drape(w, W, .605, .30, .50, .27, 'cloth', LINEN, lift=.014, ny=3, seed=2)
        for s in (-1, 1):
            pillow(w, (.70, .44, .20), T(s * .38, .74, .67) @ R(14, 'X') @ R(s * 3, 'Z'))
    else:
        for i in range(9):
            y = -.90 + i * .225
            if state == 'broken' and i in (3, 4, 6):
                for s in (-1, 1):
                    bx(w, 'wood', (W * .47, .075, .018), (s * W * .26, y, .27), PINE, 0, (0, s * 17, s * 4))
            elif state == 'broken' or i % 2 == 0:
                bx(w, 'wood', (W, .075, .018), (0, y, .355), PINE, 0)
        if state == 'bare':
            bx(w, 'cloth', (W, L, .22), (.05, -.04, .475), rgb('#cdbf9f'), .05, (0, 0, 2.5))
            pillow(w, (.68, .42, .17), T(-.42, .66, .66) @ R(8, 'X') @ R(24, 'Z'), tint=rgb('#cfc2a8'))
            heap(w, (.9, .8), .20, T(.42, -.55, .58), 'blanket', tint, seed=4)
        else:
            q = T(.62, -.14, .34) @ R(24, 'Y') @ R(-9, 'Z')
            bx(w, 'cloth', (W * .96, L * .97, .20), (0, 0, .10), rgb('#b9a988'), .05, m=q)
            pillow(w, (.66, .42, .15), T(-.46, .70, .42) @ R(-24, 'Z') @ R(8, 'X'), tint=rgb('#c7b99c'))
    w.space = old
    if state == 'broken':
        board(w, W + .04, .56, .09, T(-.15, -L / 2 - .34, .035) @ R(9, 'Z') @ R(86, 'X'), wood)
        heap(w, (1.3, .9), .24, T(-.55, -.55, .30), 'blanket', tint, seed=7)
        w.solid((W, L, .5), (.1, 0, .25), 0, WOOD)
    else:
        w.solid((W + .1, L + .1, .62), (0, 0, .31), 0, WOOD)
    w.solid((W + .1, .10, 1.1), (0, L / 2 + .05, .55), 0, WOOD)


@piece
def wardrobe(w, tint=WALNUT, state='shut'):
    """Wardrobe, 1.36 x 0.62 x 2.14 m. state: shut or open."""
    W, D, H = 1.30, .58, 2.0
    bx(w, 'wood', (W + .02, D + .01, .10), (0, 0, .05), tint, .008)
    for s in (-1, 1):
        bx(w, 'wood', (.03, D, H - .10), (s * (W / 2 - .015), 0, H / 2 + .05), tint, .004)
        w.lathe([(.028, 0), (.028, .06), (.020, .09), (.020, H - .30), (.030, H - .26), (.030, H - .20)], 7, m=T(s * (W / 2 - .02), -D / 2 - .004, .12), mat='wood', tint=tint)
    bx(w, 'wood', (W - .04, .015, H - .10), (0, D / 2 - .01, H / 2 + .05), tint, 0)
    bx(w, 'wood', (W, D, .03), (0, 0, H - .01), tint, .004)
    bx(w, 'wood', (W + .03, D + .02, .05), (0, 0, H + .02), tint, .012)
    bx(w, 'wood', (W + .08, D + .05, .04), (0, -.01, H + .065), tint, .014)
    n = 8
    w.prism([(-W / 2, 0), (W / 2, 0)] + [(W / 2 - W * i / n, .03 + .10 * math.sin(math.pi * i / n) ** 1.5) for i in range(n + 1)], .03, .006,
            m=T(0, -D / 2 + .02, H + .08), axis='Y', mat='wood', tint=tint)
    dw, dh = W / 2 - .045, H - .16
    for s in (-1, 1):
        a = 0 if state == 'shut' else (108 if s < 0 else -76)
        q = T(s * (dw + .004), -D / 2 - .012, .13) @ R(-a, 'Z') @ (Matrix() if s < 0 else T(-dw, 0, 0))
        panel_door(w, dw, dh, q, tint, ((.06, .26), (.37, .57)))
        p = q @ T(dw - .05 if s < 0 else .05, -.014, dh * .47)
        knob(w, p.translation, tint=OLDBRASS, out=(p.to_3x3() @ Vector((0, -1, 0))))
    if state != 'shut':
        bx(w, 'wood', (W - .06, D - .04, .02), (0, .01, 1.72), tint, 0)
        w.tube([(-W / 2 + .03, 0, 1.62), (W / 2 - .03, 0, 1.62)], .012, 6, mat='metal', tint=OLDBRASS, cap=False)
        for i, (x, col) in enumerate(((-.40, PETROL), (-.24, rgb('#8a7a5c')), (.10, None), (.34, WINE))):
            w.tube([(x, .17, 1.50), (x, .05, 1.55), (x, 0, 1.63), (x, -.05, 1.55), (x, -.17, 1.50)], .006, 4, mat='wood', tint=PINE, cap=False)
            if col:
                w.loft([oval(.035, .06, 1.54, 8, x=x), oval(.045, .19, 1.49, 8, x=x), oval(.05, .20, 1.10, 8, x=x), oval(.06, .23, .62 - .1 * (i % 2), 8, x=x)], mat='cloth', tint=col)
        for i, col in enumerate((LINEN, MOSS, LINEN)):
            bx(w, 'cloth', (.44, .34, .07), (-.30, .02, 1.765 + i * .072), col, .025, (0, 0, (-3, 4, 1)[i]))
        for s in (-1, 1):
            w.solid((.05, dw, dh), (s * (W / 2 - .02 + (.12 if s < 0 else -.02)), -D / 2 - dw / 2, dh / 2 + .13), 0, WOOD, 2)
    w.solid((W, D, H + .1), (0, 0, H / 2 + .05), 0, WOOD)


@piece
def nightstand(w, tint=WALNUT):
    """Bedside table, 0.46 x 0.38 x 0.62 m."""
    bx(w, 'wood', (.40, .32, .30), (0, 0, .42), tint, .006)
    bx(w, 'marble', (.46, .37, .025), (0, 0, .585), None, .008)
    bx(w, 'wood', (.34, .012, .11), (0, -.163, .49), tint, .008)
    knob(w, (0, -.168, .49), .012, OLDBRASS)
    bx(w, 'wood', (.34, .012, .13), (0, -.163, .35), tint, .008)
    for sx in (-1, 1):
        for sy in (-1, 1):
            w.tube([(sx * .17, sy * .13, .28), (sx * .19, sy * .15, 0)], [.022, .012], 4, mat='wood', tint=tint)
    w.solid((.46, .38, .6), (0, 0, .3), 0, WOOD)


@piece
def room_door(w, state='shut', number_=214, tint=WALNUT, W=.95, H=2.2):
    """Door leaf, 0.95 x 2.2 m, hinges at -x; the wall is the plane y = 0 and the number faces -y.
    state: shut, ajar (open towards +y) or fallen (kicked in, it lies on the floor behind the wall, y from 0.1 to 2.5)."""
    m = T(-W / 2, 0, .01)
    if state == 'ajar':
        m = m @ R(68, 'Z')
    elif state == 'fallen':
        m = T(-W / 2 + .12, .22, .030) @ R(-9, 'Z') @ R(-88.6, 'X')
    panel_door(w, W, H, m, tint, ((.05, .30), (.42, .20), (.67, .28)), .044, both=True)
    number(w, number_, .055, m @ T(W / 2, -.0236, H * .647))
    for s in (-1, 1):
        q = m @ T(W - .07, s * .026, H * .46) @ (Matrix() if s < 0 else R(180, 'Z'))
        bx(w, 'metal', (.045, .008, .19), (0, 0, 0), OLDBRASS, .003, m=q)
        w.tube([q @ Vector(p) for p in ((0, 0, .03), (0, -.05, .03), (-.03 if s < 0 else .03, -.058, .03), (-.11 if s < 0 else .11, -.055, .026))], .009, 6, mat='metal', tint=OLDBRASS)
    for z in (.12, .5, .88):
        w.cyl(.011, .11, seg=6, bevel=0, m=m @ T(-.004, -.02, H * z), mat='metal', tint=OLDBRASS)
    if state == 'shut':
        w.solid((W, .08, H), (0, 0, H / 2), 0, WOOD)
    elif state == 'ajar':
        a = math.radians(68)
        w.solid((W, .06, H), (-W / 2 + W / 2 * math.cos(a), W / 2 * math.sin(a), H / 2), 68, WOOD)


@piece
def curtains(w, tint=WINE, W=1.3, H=2.3, open_=.55, seed=0):
    """Two torn curtains with a brass rail for a window that starts at z = 0. Wall piece."""
    r = random.Random(zlib.crc32(b'curtain') + seed)
    top = H + .16
    w.tube([(-W / 2 - .26, -.10, top), (W / 2 + .26, -.10, top)], .014, 7, mat='metal', tint=OLDBRASS)
    for s in (-1, 1):
        w.lathe([(.012, 0), (.030, .02), (.024, .05), (0, .065)], 7, m=T(s * (W / 2 + .26), -.10, top) @ R(s * 90, 'Y'), mat='metal', tint=OLDBRASS)
        w.tube([(s * (W / 2 + .18), 0, top - .03), (s * (W / 2 + .18), -.10, top)], .009, 5, mat='metal', tint=OLDBRASS)
        width = W * (.26 + .30 * open_ * r.uniform(.6, 1.2))
        torn = [r.uniform(0, .20) + (.55 * r.random() if r.random() < .3 else 0) for _ in range(13)]
        off = r.uniform(0, 9)
        slip = r.uniform(.05, .22)

        def f(u, v, s=s, width=width, torn=torn, off=off, slip=slip):
            i = min(12, round(u * 12))
            z = top - .02 - (top - .05 - torn[i]) * v - slip * max(0, u - .7) * (1 - v) * 2
            gather = 1 - .16 * math.sin(math.pi * min(1, v * 1.15)) + .1 * v
            x = W / 2 + .20 - width * u * gather
            return (s * x, -.10 + .036 * math.sin(u * 23 + off) * (.6 + .5 * v) + .02 * mnoise.noise(Vector((u * 3, v * 3, off))), z)
        sheet(w, 12, 7, f if s > 0 else (lambda u, v, f=f: f(1 - u, v)), 'cloth', tint, back=True, sharp=80)


@piece
def rug(w, size=(2.6, 1.8), tint=None, fold=True):
    """A worn carpet with one corner turned up."""
    W, D = size
    x0, y0, pw, ph = RECTS['rug'][:4]

    def f(u, v):
        x, y = (u - .5) * W, (v - .5) * D
        z = .012 + .010 * mnoise.noise(Vector((x * 1.4, y * 1.4, W)))
        q = max(0, u + v - 1.72) if fold else 0
        return (x - q * .6 * W * .35, y - q * .6 * D * .35, z + q * .55)
    nx, ny = 10, 7
    bm = bmesh.new()
    lay_ = bm.loops.layers.uv.new('own')
    g = [[bm.verts.new(f(i / nx, j / ny)) for i in range(nx + 1)] for j in range(ny + 1)]
    where = {}
    for j in range(ny + 1):
        for i in range(nx + 1):
            where[g[j][i].co.copy().freeze()] = (i / nx, j / ny)
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]))
    bm.loops.layers.uv.remove(lay_)

    def uv(c):
        u, v = where[c.copy().freeze()]
        return ((x0 + 1 + u * (pw - 2)) / N, 1 - (y0 + 1 + (1 - v) * (ph - 2)) / N)
    w.add(bm, 'fittings', uv=uv, tint=tint, sharp=80)


@piece
def painting(w, kind=0, W=.9, tint=OLDBRASS, tilt=0):
    """A framed view of the valley, middle at 1.7 m. kind: 0 dam, 1 lift, 2 hotel. Wall piece."""
    H = W * 120 / 168
    m = T(0, -.02, 1.7) @ R(tilt, 'Y')
    for s in (-1, 1):
        bx(w, 'metal', (.07, .035, H + .13), (s * (W / 2 + .03), 0, 0), tint, .014, m=m)
        bx(w, 'metal', (W + .13, .035, .07), (0, 0, s * (H / 2 + .03)), tint, .014, m=m)
    picture(w, f'view{kind}', (W, H), m)


# ------------------------------------------------------------------ bathrooms
def tap(w, m, tint=OLDBRASS, reach=.12):
    """Two cross handles and a curved spout. It comes out towards -y."""
    q = lambda *p: m @ Vector(p)
    w.tube([q(-.09, 0, .02), q(.09, 0, .02)], .013, 6, mat='metal', tint=tint)
    w.tube([q(0, 0, .02), q(0, 0, .12), q(0, -reach * .5, .155), q(0, -reach, .12), q(0, -reach, .09)], .011, 6, mat='metal', tint=tint)
    for s in (-1, 1):
        w.cyl(.014, .06, seg=6, bevel=0, m=m @ T(s * .09, 0, .04), mat='metal', tint=tint)
        for a in (20, 110):
            bx(w, 'metal', (.062, .010, .010), (s * .09, 0, .075), tint, 0, (0, 0, a), m=m)


@piece
def bathtub(w, tint=(1, 1, 1)):
    """Free-standing bathtub on claw feet, 1.70 m along x, 0.80 m deep, 0.62 m high."""
    n, e = 22, 2.7
    secs = [oval(.50, .20, .17, n, e), oval(.66, .275, .21, n, e), oval(.75, .325, .36, n, e), oval(.80, .355, .55, n, e), oval(.845, .395, .59, n, e),
            oval(.85, .40, .61, n, e), oval(.82, .37, .622, n, e), oval(.785, .335, .60, n, e), oval(.73, .30, .42, n, e), oval(.62, .235, .26, n, e), oval(.45, .15, .225, n, e)]
    w.loft(secs, mat='enamel', tint=tint, sharp=70)
    for sx in (-1, 1):
        for sy in (-1, 1):
            w.tube([(sx * .50, sy * .22, .26), (sx * .58, sy * .30, .18), (sx * .57, sy * .30, .08), (sx * .62, sy * .345, .025)], [.045, .036, .020, .034], 6, mat='metal', tint=OLDBRASS)
    tap(w, T(.74, .0, .62) @ R(-90, 'Z'), reach=.16)
    w.tube([(.90, .05, 0), (.90, .05, .60), (.80, .05, .64)], .012, 6, mat='metal', tint=OLDBRASS, cap=False)
    w.cyl(.028, .012, seg=8, bevel=0, m=T(-.10, 0, .232), mat='metal', tint=OLDBRASS)
    w.solid((1.62, .74, .62), (0, 0, .31), 0, STONE)


@piece
def washbasin(w, tint=(1, 1, 1), mirror=True, wood=WALNUT):
    """Washbasin on a foot, with a mirror and a shelf above it, 0.64 x 0.50 m. Wall piece."""
    y = -.25
    n = 18
    w.loft([oval(.14, .12, 0, 12, 2.6, y=-.13), oval(.115, .095, .05, 12, 2.6, y=-.13), oval(.080, .075, .30, 12, 2.6, y=-.13), oval(.10, .10, .66, 12, 2.6, y=-.14)], mat='enamel', tint=tint, sharp=60)
    w.loft([oval(.12, .10, .64, n, 2.4, y=y + .06), oval(.27, .20, .70, n, 3, y=y + .01), oval(.315, .235, .78, n, 3.4, y=y), oval(.32, .24, .815, n, 3.4, y=y), oval(.30, .22, .825, n, 3.4, y=y),
            oval(.245, .165, .81, n, 2.6, y=y - .02), oval(.20, .13, .74, n, 2.3, y=y - .02), oval(.08, .06, .70, n, 2, y=y - .02)], mat='enamel', tint=tint, sharp=60)
    bx(w, 'enamel', (.60, .03, .12), (0, -.02, .87), tint, .012)
    tap(w, T(0, -.07, .825), reach=.10)
    w.cyl(.018, .008, seg=8, bevel=0, m=T(0, y - .02, .705), mat='metal', tint=OLDBRASS)
    if mirror:
        for s in (-1, 1):
            bx(w, 'wood', (.05, .035, .84), (s * .275, -.02, 1.62), wood, .010)
            bx(w, 'wood', (.60, .035, .05), (0, -.02, 1.62 + s * .42), wood, .010)
        picture(w, 'mirror', (.52, .82), T(0, -.018, 1.62))
        bx(w, 'marble', (.56, .11, .016), (0, -.06, 1.12), None, .004)
        for x, h, r, c in ((-.19, .10, .028, rgb('#a8c0bc')), (.14, .07, .022, IVORY), (.21, .13, .018, rgb('#7a4a2c'))):
            w.lathe([(r, 0), (r, h * .7), (r * .55, h * .85), (r * .55, h)], 7, m=T(x, -.06, 1.128), mat='enamel', tint=c)
    w.solid((.62, .48, .84), (0, y, .42), 0, STONE)


@piece
def toilet(w, tint=(1, 1, 1), wood=WALNUT):
    """Toilet with a high cistern and a chain, 0.42 x 0.66 m, 2.1 m high. Wall piece."""
    n = 16
    y = -.36
    w.loft([oval(.12, .20, 0, n, 2.6, y=y + .06), oval(.105, .185, .05, n, 2.6, y=y + .06), oval(.10, .16, .18, n, 2.4, y=y + .05), oval(.165, .22, .33, n, 2.2, y=y - .02), oval(.185, .245, .385, n, 2.2, y=y - .03),
            oval(.17, .23, .395, n, 2.2, y=y - .03), oval(.125, .18, .375, n, 2.2, y=y - .03), oval(.09, .12, .25, n, 2, y=y - .02), oval(.04, .05, .20, n, 2, y=y)], mat='enamel', tint=tint, sharp=60)
    ring = [Vector((.158 * math.cos(a), y - .03 + .212 * math.sin(a), .412)) for a in (2 * math.pi * i / 18 for i in range(18))]
    w.tube(ring, .030, 6, closed=True, flat=.45, up=(0, 0, 1), mat='wood', tint=wood)
    w.loft([[p + Vector((0, .015, 0)) for p in oval(.18, .225, 0, 16, 2.3)], oval(.18, .225, .02, 16, 2.3, y=.015)], m=T(0, -.095, .64) @ R(80, 'X'), mat='wood', tint=wood, sharp=40)
    bx(w, 'enamel', (.44, .19, .30), (0, -.115, 1.93), tint, .02)
    bx(w, 'enamel', (.47, .215, .03), (0, -.115, 2.09), tint, .010)
    for s in (-1, 1):
        bx(w, 'iron', (.02, .16, .03), (s * .15, -.09, 1.765), IRON, 0)
    w.tube([(0, -.10, 1.79), (0, -.10, .52), (0, -.14, .42), (0, -.24, .37)], .021, 7, mat='metal', tint=OLDBRASS, cap=False)
    w.tube([(.17, -.12, 2.12), (.25, -.12, 2.13), (.25, -.12, 1.25)], .005, 4, mat='metal', tint=OLDBRASS, cap=False)
    w.lathe([(.010, 0), (.018, .02), (.012, .07), (.016, .11), (0, .12)], 6, m=T(.25, -.12, 1.14), mat='enamel', tint=IVORY)
    w.solid((.38, .60, .42), (0, -.34, .21), 0, STONE)


@piece
def radiator(w, n=11, tint=CREAM):
    """Cast-iron radiator, 0.74 m high; width is 0.065 m for each rib. Wall piece."""
    W = n * .065
    for i in range(n):
        x = (i - (n - 1) / 2) * .065
        bx(w, 'paint', (.050, .15, .60), (x, -.15, .43), tint, .022)
        bx(w, 'paint', (.066, .06, .05), (x, -.15, .20), tint, 0)
        bx(w, 'paint', (.066, .06, .05), (x, -.15, .66), tint, 0)
    for s in (-1, 1):
        bx(w, 'paint', (.05, .12, .14), (s * (W / 2 - .035), -.15, .07), tint, .010)
    w.tube([(W / 2 - .02, -.15, .20), (W / 2 + .12, -.15, .20), (W / 2 + .15, -.15, .17), (W / 2 + .15, -.15, 0)], .016, 6, mat='metal', tint=COPPER, cap=False)
    w.lathe([(0, -.012), (.034, -.012), (.034, .012), (0, .012)], 8, m=T(W / 2 + .08, -.15, .25), mat='iron', tint=WINE)
    w.cyl(.01, .05, seg=5, bevel=0, m=T(W / 2 + .08, -.15, .225), mat='metal', tint=BRASS)
    w.solid((W, .18, .74), (0, -.15, .37), 0, METAL)


@piece
def wall_lamp(w, lit=False, tint=OLDBRASS, shade=CREAM):
    """Brass wall lamp with a cloth shade, middle at 1.85 m. Wall piece."""
    z = 1.75
    w.lathe([(.055, 0), (.055, .010), (.030, .025), (0, .03)], 10, m=T(0, 0, z) @ R(90, 'X'), mat='metal', tint=tint)
    w.tube([(0, -.02, z), (0, -.10, z - .05), (0, -.17, z - .02), (0, -.18, z + .06)], .010, 6, mat='metal', tint=tint)
    w.lathe([(.014, 0), (.034, .012), (.030, .022), (.012, .026), (.012, .07), (0, .07)], 8, m=T(0, -.18, z + .05), mat='metal', tint=tint)
    m = T(0, -.18, z + .09)
    kind = dict(mat='lamp', tint=rgb('#f2c98c')) if lit else dict(mat='cloth', tint=shade)
    w.lathe([(.105, 0), (.062, .15), (.058, .15), (.100, .002), (.105, 0)], 12, m=m, sharp=50, **kind)


# ------------------------------------------------------------------ lobby
@piece
def reception(w, tint=WALNUT, corner=False):
    """Reception counter, 1.1 m high. A straight piece is 1 m long, with the guests' side at y = -0.36 and the back at
    0.31. The corner is a quarter circle in the square from -0.36 to 0.36: straight pieces join at (0.86, 0) with
    yaw 0 and at (0, 0.86) with yaw -90."""
    if not corner:
        bx(w, 'wood', (1.0, .60, .94), (0, -.03, .56), tint, 0)
        bx(w, 'wood', (1.0, .64, .10), (0, -.03, .05), LACQUER, 0)
        for x in (-.25, .25):
            bx(w, 'wood', (.40, .03, .62), (x, -.335, .56), tint, .014)
            bx(w, 'wood', (.29, .03, .50), (x, -.350, .56), tint, .012)
        bx(w, 'wood', (1.0, .05, .05), (0, -.345, 1.0), tint, 0)
        w.tube([(-.5, -.350, .115), (.5, -.350, .115)], .012, 6, mat='metal', tint=OLDBRASS, cap=False)
        bx(w, 'marble', (1.0, .42, .045), (0, -.20, 1.077), None, .010)
        bx(w, 'wood', (1.0, .28, .03), (0, .15, 1.045), tint, 0)
        w.solid((1.0, .66, 1.1), (0, -.03, .55), 0, WOOD)
        return
    c, k = Vector((.36, .36)), 9
    arc = lambda r, a0=180, a1=270, k=k: [(c.x + r * math.cos(math.radians(a0 + (a1 - a0) * i / k)), c.y + r * math.sin(math.radians(a0 + (a1 - a0) * i / k))) for i in range(k + 1)]
    for r, z0, z1, mat, col, bev in ((.69, .09, 1.03, 'wood', tint, 0), (.71, 0, .10, 'wood', LACQUER, 0), (.735, .975, 1.025, 'wood', tint, 0), (.77, 1.055, 1.10, 'marble', None, .010)):
        w.prism([(c.x, c.y)] + arc(r), z1 - z0, bev, m=T(0, 0, (z0 + z1) / 2), axis='Z', mat=mat, tint=col)
    for a in (202, 225, 248):
        q = T(c.x, c.y, 0) @ R(a - 270, 'Z')
        bx(w, 'wood', (.20, .03, .62), (0, -.695, .56), tint, .012, m=q)
    w.tube([(x, y, .115) for x, y in arc(.71)], .012, 6, mat='metal', tint=OLDBRASS, cap=False)
    w.solid((.60, .60, 1.1), (.06, .06, .55), 0, WOOD)


@piece
def key_rack(w, tint=WALNUT, cols=12, rows=5):
    """Pigeonholes with room keys behind the reception, 2.4 m wide, from 1.0 to 2.2 m above the floor. Wall piece."""
    s, D, z0 = .20, .17, 1.02
    W, H = cols * s, rows * s
    r = w.luck
    bx(w, 'wood', (W + .02, .015, H), (0, -.01, z0 + H / 2), tint, 0)
    for i in range(cols + 1):
        bx(w, 'wood', (.014 if 0 < i < cols else .035, D, H), (-W / 2 + i * s, -D / 2, z0 + H / 2), tint, 0)
    for k in range(rows + 1):
        bx(w, 'wood', (W, D - .004, .014), (0, -D / 2, z0 + k * s), tint, 0)
    bx(w, 'wood', (W + .12, D + .05, .05), (0, -D / 2 - .01, z0 + H + .03), tint, .014)
    bx(w, 'wood', (W + .06, D + .02, .04), (0, -D / 2 - .005, z0 - .02), tint, .010)
    for k in range(rows):
        for i in range(cols):
            x, z = -W / 2 + (i + .5) * s, z0 + (rows - 1 - k) * s
            if (i + k) % 2 == 0:
                number(w, (rows - k) * 100 + i + 1, .022, T(x, -D - .002, z + .002))
            q = r.random()
            if q < .55:
                a = r.uniform(-10, 10)
                bx(w, 'metal', (.030, .008, .062), (x, -D + .02, z + .095), BRASS if q > .1 else OLDBRASS, 0, (0, a, 0))
                bx(w, 'metal', (.010, .006, .050), (x + .012, -D + .016, z + .050), STEEL, 0, (0, a + 8, 0))
                bx(w, 'metal', (.006, .03, .006), (x, -D + .03, z + .135), OLDBRASS, 0)
            elif q < .78:
                picture(w, 'page', (.10, .15), T(x + r.uniform(-.02, .02), -.07, z + .085) @ R(r.uniform(-14, 14), 'Y') @ R(12, 'X'), (0, 0, .48, 1))


@piece
def piano(w, tint=LACQUER, lid=True, bench=True):
    """Grand piano, 1.5 m wide and 1.95 m long; the player sits at -y. lid: propped open."""
    pts = [(-.74, -.70), (.74, -.70), (.74, -.12), (.725, .14), (.64, .37), (.50, .57), (.39, .76), (.29, .97), (.12, 1.14), (-.12, 1.22), (-.38, 1.22), (-.60, 1.14), (-.72, .98), (-.74, .78)]
    small = lambda f, y0=-9: [((x + .15) * f - .15, max(y0, (y - .2) * f + .2)) for x, y in pts]
    top = .97
    w.prism(small(1, -.40), .30, .008, m=T(0, 0, top - .15), axis='Z', mat='enamel', tint=tint)
    w.prism(small(.94, -.30), .012, 0, m=T(0, 0, top + .001), axis='Z', mat='metal', tint=rgb('#b98c44'))
    for i in range(7):
        w.b('plain', (.006, 1.25 - i * .12, .006), (-.58 + i * .15, .32 - i * .07, top + .012), rot=(0, 0, 4 + i * 1.5), tint=rgb('#3a2f22'), bevel=0, solid=False)
    # Keyboard: bed, cheeks, keys, fall board, music stand.
    bx(w, 'enamel', (1.48, .34, .09), (0, -.56, .685), tint, .008)
    for s in (-1, 1):
        bx(w, 'enamel', (.10, .32, .13), (s * .69, -.55, .785), tint, .014)
    picture(w, 'keys', (1.27, .16), T(0, -.605, .748) @ R(-86, 'X'))
    bx(w, 'wood', (1.27, .012, .020), (0, -.686, .735), CARPET, 0)
    bx(w, 'enamel', (1.28, .03, .20), (0, -.475, .83), tint, .006, (-10, 0, 0))
    bx(w, 'enamel', (.80, .014, .24), (0, -.27, 1.09), tint, .008, (-18, 0, 0))
    picture(w, 'page', (.32, .23), T(-.08, -.292, 1.095) @ R(-18, 'X'))
    if lid:
        m = T(-.74, 0, top + .012) @ R(-36, 'Y') @ T(.74, 0, 0)
        w.prism(small(1.01, -.16), .022, .006, m=m, axis='Z', mat='enamel', tint=tint)
        w.tube([(.60, .02, top), m @ Vector((.42, .10, -.012))], .011, 5, mat='enamel', tint=tint)
        bx(w, 'enamel', (1.46, .27, .022), (0, -.16, top + .045), tint, .006, (6, 0, 0))
    else:
        w.prism(small(1.01, -.36), .024, .006, m=T(0, 0, top + .02), axis='Z', mat='enamel', tint=tint)
    for x, y in ((-.62, -.48), (.62, -.48), (-.26, .96)):
        w.lathe([(.030, .07), (.034, .12), (.048, .40), (.066, .52), (.066, .56), (.078, .57), (.078, .68)], 8, m=T(x, y, 0), mat='enamel', tint=tint)
        w.lathe([(0, -.016), (.034, -.016), (.034, .016), (0, .016)], 9, m=T(x, y, .035) @ R(30, 'Z'), axis='X', mat='metal', tint=OLDBRASS)
    for s in (-1, 1):
        w.tube([(s * .05, -.30, .68), (s * .09, -.31, .40), (s * .06, -.32, .14)], .013, 5, mat='enamel', tint=tint)
    bx(w, 'enamel', (.26, .12, .07), (0, -.32, .13), tint, .010)
    for i in (-1, 0, 1):
        bx(w, 'metal', (.030, .14, .012), (i * .07, -.42, .10), BRASS, .004, (6, 0, 0))
    w.solid((1.5, 1.0, 1.05), (0, -.16, .53), 0, WOOD)
    w.solid((.95, .85, 1.05), (-.26, .78, .53), 0, WOOD)
    if bench:
        q = T(.12, -1.12, 0) @ R(9, 'Z')
        bx(w, 'enamel', (.74, .34, .07), (0, 0, .43), tint, .010, m=q)
        pillow(w, (.70, .31, .10), q @ T(0, 0, .475), 'leather', rgb('#5a2a22'))
        for sx in (-1, 1):
            for sy in (-1, 1):
                w.tube([q @ Vector((sx * .32, sy * .12, .40)), q @ Vector((sx * .335, sy * .13, 0))], [.026, .014], 4, mat='enamel', tint=tint)
        w.solid((.74, .34, .48), (.12, -1.12, .24), 9, WOOD)


def gem(w, p, r, h, tint=rgb('#dfe9ea')):
    """A cut glass drop with its tip down."""
    w.lathe([(0, -h), (r, -h * .25), (0, h * .35)], 4, m=p if isinstance(p, Matrix) else T(*p), mat='enamel', tint=tint, sharp=20)


def _chandelier(w, D, arms, wreck, lit):
    """The frame of the lamp with z = 0 at the lower ring. wreck: how far the arms are bent."""
    g = w.luck
    k = D / 1.6
    w.lathe([(0, -.34 * k), (.05 * k, -.30 * k), (.09 * k, -.22 * k), (.05 * k, -.14 * k), (.11 * k, -.04 * k), (.12 * k, .03 * k), (.05 * k, .10 * k), (.035 * k, .30 * k), (.075 * k, .36 * k),
             (.035 * k, .42 * k), (.030 * k, .66 * k), (.06 * k, .70 * k), (0, .74 * k)], 9, mat='metal', tint=BRASS)
    for rad, z, r in ((D * .32, .05 * k, .016 * k), (D * .16, .62 * k, .012 * k)):
        ring = []
        for i in range(24):
            a = 2 * math.pi * i / 24
            e = wreck * .10 * mnoise.noise(Vector((math.cos(a) * 1.7, math.sin(a) * 1.7, D)))
            ring.append((math.cos(a) * rad * (1 + e), math.sin(a) * rad * (1 + e), z + e * D * .5))
        w.tube(ring, r, 4, closed=True, mat='metal', tint=BRASS, up=(0, 0, 1))
    for i in range(arms):
        a = 360 * i / arms
        bend = wreck * g.uniform(-1, 1)
        lost = wreck and g.random() < .22
        q = R(a + bend * 9, 'Z') @ R(bend * 16, 'X')
        up = .16 * k * (1 - .9 * abs(bend))
        path = [(.06 * k, 0, 0), (D * .16, 0, -.10 * k), (D * .32, 0, -.06 * k), (D * .44, 0, .03 * k), (D * .47, 0, .08 * k + up * .4)]
        w.tube([q @ Vector(p) for p in (path[:3] if lost else path)], [.018 * k, .015 * k, .013 * k, .012 * k, .014 * k][:3 if lost else 5], 5, mat='metal', tint=BRASS)
        w.tube([q @ Vector((.03 * k, 0, .66 * k)), q @ Vector((D * .17, 0, .40 * k)), q @ Vector((D * .32, 0, .06 * k))], .005 * k, 3, mat='enamel', tint=rgb('#e6eeee'), cap=False)
        if not lost:
            c = q @ T(D * .47, 0, .08 * k + up * .4)
            w.lathe([(.012 * k, 0), (.055 * k, .012 * k), (.050 * k, .024 * k), (.018 * k, .024 * k), (.018 * k, .13 * k), (0, .13 * k)], 7, m=c, mat='enamel', tint=IVORY)
            if lit or not wreck:
                w.lathe([(.008 * k, 0), (.018 * k, .022 * k), (0, .075 * k)], 5, m=c @ T(0, 0, .13 * k), mat='lamp' if lit else 'enamel', tint=rgb('#ffd59a') if lit else IVORY)
            gem(w, c @ T(0, 0, -.035 * k), .016 * k, .075 * k)
        if not wreck or g.random() < .5:
            gem(w, q @ T(D * .32, 0, -.10 * k), .018 * k, .09 * k)
        gem(w, q @ T(D * .16 + .01, 0, .56 * k), .013 * k, .07 * k)


@piece
def chandelier(w, state='hanging', lit=False, drop=.9):
    """Hanging: 1.6 m wide, the ceiling is z = 0 and the chain is `drop` long. Crashed: 3.2 m wide, lying on the floor."""
    old = w.space
    if state == 'hanging':
        w.tube([(0, 0, 0), (0, 0, -drop)], .012, 4, mat='metal', tint=OLDBRASS, cap=False)
        w.lathe([(0, -.07), (.05, -.06), (.11, -.01), (.11, 0)], 10, mat='metal', tint=BRASS)
        w.space = w.space @ T(0, 0, -drop - .74)
        _chandelier(w, 1.6, 10, 0, lit)
        w.space = old
        return
    g = w.luck
    w.space = w.space @ T(0, 0, .44) @ R(13, 'X') @ R(-6, 'Y')
    _chandelier(w, 3.2, 12, 1, False)
    w.space = old
    pts = [Vector((.35, .55, 1.72)), Vector((.6, .9, 1.2)), Vector((.95, 1.2, .35)), Vector((1.25, 1.1, .04)), Vector((1.6, .7, .03)), Vector((1.3, .2, .05)), Vector((1.7, -.2, .03)), Vector((2.1, -.1, .03))]
    w.tube(pts, .022, 4, mat='metal', tint=OLDBRASS)
    for i in range(34):
        a, d = g.uniform(0, math.tau), g.uniform(.5, 2.3)
        gem(w, T(math.cos(a) * d, math.sin(a) * d, .022) @ R(g.uniform(0, 360), 'Z') @ R(90, 'X'), g.uniform(.016, .034), g.uniform(.07, .15))
    for i in range(5):
        a, d = g.uniform(0, math.tau), g.uniform(1.5, 2.2)
        w.cyl(.034, .2, seg=6, bevel=0, m=T(math.cos(a) * d, math.sin(a) * d, .034) @ R(g.uniform(0, 360), 'Z') @ R(90, 'Y'), mat='enamel', tint=IVORY)
    w.round(1.35, .62, (0, 0, 0), METAL)
    w.round(.35, 1.75, (0, 0, 0), METAL)


@piece
def luggage_trolley(w, tint=BRASS, carpet=CARPET):
    """Brass birdcage trolley, 1.10 x 0.62 m, 1.85 m high."""
    L, D = 1.06, .58
    bx(w, 'wood', (L, D, .06), (0, 0, .22), LACQUER, .012)
    bx(w, 'cloth', (L - .04, D - .04, .02), (0, 0, .258), carpet, 0)
    rim = [Vector((x, y, .22)) for x, y in ((-L / 2, -D / 2 + .08), (-L / 2 + .08, -D / 2), (L / 2 - .08, -D / 2), (L / 2, -D / 2 + .08), (L / 2, D / 2 - .08), (L / 2 - .08, D / 2), (-L / 2 + .08, D / 2), (-L / 2, D / 2 - .08))]
    w.tube(rim, .022, 6, closed=True, mat='metal', tint=tint, up=(0, 0, 1))
    top = 1.80
    for sy in (-1, 1):
        path = [(-L / 2 + .06, sy * (D / 2 - .05), .22), (-L / 2 + .06, sy * (D / 2 - .05), 1.30)]
        for i in range(1, 8):
            a = math.pi * i / 8
            path.append((-(L / 2 - .06) * math.cos(a), sy * (D / 2 - .05) * (1 - .75 * math.sin(a)), 1.30 + (top - 1.30) * math.sin(a)))
        path += [(L / 2 - .06, sy * (D / 2 - .05), 1.30), (L / 2 - .06, sy * (D / 2 - .05), .22)]
        w.tube(path, .016, 6, mat='metal', tint=tint, cap=False)
    w.tube([(-L / 2 + .10, 0, 1.46), (L / 2 - .10, 0, 1.46)], .012, 6, mat='metal', tint=tint)
    for s in (-1, 1):
        w.tube([(s * (L / 2 - .10), -D / 2 + .08, 1.44), (s * (L / 2 - .10), D / 2 - .08, 1.44)], .010, 5, mat='metal', tint=tint)
    w.lathe([(.016, 0), (.035, .02), (.030, .05), (0, .07)], 8, m=T(0, 0, top - .01), mat='metal', tint=tint)
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = sx * (L / 2 - .14), sy * (D / 2 - .10)
            a = w.luck.uniform(-40, 40)
            w.lathe([(0, -.016), (.075, -.016), (.075, .016), (0, .016)], 10, m=T(x, y, .075) @ R(a, 'Z'), axis='X', mat='iron', tint=LACQUER)
            bx(w, 'metal', (.045, .03, .10), (x, y, .145), tint, 0, (0, 0, a))
    w.solid((L, D, .27), (0, 0, .135), 0, METAL)
    w.solid((L, D, 1.5), (0, 0, 1.0), 0, METAL, 2)


@piece
def suitcase(w, kind=0, tint=None, lying=False):
    """Old suitcase. kind: 0 large with straps (0.76 m), 1 middle with stickers (0.60 m), 2 small (0.44 m). lying: flat on the floor."""
    W, D, H = ((.76, .23, .50), (.60, .18, .40), (.44, .15, .30))[kind]
    tint = tint or (rgb('#8a5a34'), rgb('#4f6a5e'), rgb('#9c3b30'))[kind]
    m = T(0, 0, D / 2 + .005) @ R(-90, 'X') @ T(0, 0, -H / 2) if lying else T(0, 0, .008)
    dark = rgb('#4a2f20')
    bx(w, 'leather', (W, D, H), (0, 0, H / 2), tint, .028, m=m)
    bx(w, 'metal', (W + .006, .012, H + .006), (0, -.01, H / 2), OLDBRASS, 0, m=m)
    for sx in (-1, 1):
        for sz in (0, 1):
            bx(w, 'leather', (.075, D + .010, .075), (sx * (W / 2 - .034), 0, .034 + sz * (H - .068)), dark, .022, m=m)
        bx(w, 'metal', (.045, .012, .04), (sx * W * .28, -D / 2 - .002 if kind == 2 else -.02, H + .002 if kind != 2 else H * .8), BRASS, .004, m=m)
        if kind == 0:
            bx(w, 'leather', (.040, D + .014, H + .014), (sx * W * .27, 0, H / 2), dark, .004, m=m)
            bx(w, 'metal', (.052, .010, .036), (sx * W * .27, -D / 2 - .008, H * .72), BRASS, .003, m=m)
    w.tube([m @ Vector(p) for p in ((-.075, 0, H - .005), (-.070, 0, H + .032), (0, 0, H + .042), (.070, 0, H + .032), (.075, 0, H - .005))], .011, 6, flat=.7, mat='leather', tint=dark, cap=False)
    for i, (x, z, s, a) in enumerate({0: ((.02, .50, .13, -8),), 1: ((-.15, .60, .13, 9), (.02, .36, .12, -14), (.17, .64, .12, 4)), 2: ((.08, .42, .10, 12),)}[kind]):
        picture(w, f'sticker{(i + kind * 2) % 4}', (s, s), m @ T(x, -D / 2 - .0015, H * z) @ R(a, 'Y'))
    if lying:
        w.solid((W, H, D), (0, 0, D / 2), 0, WOOD)
    else:
        w.solid((W, D, H), (0, 0, H / 2), 0, WOOD)


# ------------------------------------------------------------------ bar and kitchen
def bottle(w, m, kind=0, tint=rgb('#33502f'), h=.30, label=0):
    """kind: 0 wine, 1 spirit, 2 round."""
    r = (.037, .040, .055)[kind]
    prof = {0: [(r, 0), (r, h * .60), (r * .38, h * .76), (r * .38, h)], 1: [(r, 0), (r, h * .68), (r * .40, h * .78), (r * .44, h)],
            2: [(r * .75, 0), (r, h * .18), (r * .85, h * .45), (r * .28, h * .62), (r * .32, h)]}[kind]
    w.lathe(prof, 7, m=m, mat='enamel', tint=tint)
    if label is not None and kind < 2:
        picture(w, 'labels', (.052, .075), m @ T(0, -r - .0005, h * .33), (label % 6 / 6 + .004, 0, .158, 1))


@piece
def bar_counter(w, tint=MAHOGANY, leather=rgb('#6e2a26')):
    """Bar counter, 1 m piece, 1.12 m high, front at y = -0.30, foot rail at -0.44, back at 0.30."""
    bx(w, 'wood', (1.0, .46, 1.0), (0, .02, .56), tint, 0)
    bx(w, 'wood', (1.0, .50, .10), (0, .02, .05), LACQUER, 0)
    for i in range(3):
        for k in range(2):
            pillow(w, (.325, .40, .09), T(-.333 + i * .333, -.215, .32 + k * .40) @ R(90, 'X'), 'leather', leather, 4)
    for x in (-.5, -.167, .167, .5):
        for z in (.52,):
            w.ball(.013, 6, 4, m=T(x * .999, -.235, z), mat='metal', tint=BRASS)
    bx(w, 'wood', (1.0, .05, .06), (0, -.225, .98), tint, 0)
    bx(w, 'wood', (1.0, .60, .055), (0, 0, 1.09), tint, 0)
    w.tube([(-.5, -.30, 1.09), (.5, -.30, 1.09)], .034, 8, mat='wood', tint=tint, cap=False)
    w.tube([(-.5, -.44, .20), (.5, -.44, .20)], .022, 8, mat='metal', tint=BRASS, cap=False)
    w.tube([(0, -.44, .20), (0, -.36, .17), (0, -.22, .17)], .013, 6, mat='metal', tint=BRASS, cap=False)
    w.solid((1.0, .60, 1.12), (0, 0, .56), 0, WOOD)


@piece
def bottle_shelf(w, tint=MAHOGANY, full=.62):
    """Back bar: cupboard, mirror and bottles, 1.8 x 0.46 m, 2.3 m high. Wall piece."""
    W, D, g = 1.8, .44, w.luck
    bx(w, 'wood', (W, D, .86), (0, -D / 2, .46), tint, .006)
    bx(w, 'wood', (W, D - .04, .06), (0, -D / 2 + .02, .03), LACQUER, 0)
    for i in range(4):
        x = -W / 2 + (i + .5) * W / 4
        bx(w, 'wood', (W / 4 - .05, .02, .68), (x, -D - .004, .47), tint, .010)
        bx(w, 'wood', (W / 4 - .16, .02, .54), (x, -D - .014, .47), tint, .010)
        knob(w, (x + (.13 if i % 2 == 0 else -.13), -D - .014, .62), .012, OLDBRASS)
    bx(w, 'marble', (W + .06, D + .04, .035), (0, -D / 2 - .01, .905), None, .008)
    picture(w, 'mirror', (W - .10, 1.12), T(0, -.012, 1.50))
    for s in (-1, 1):
        bx(w, 'wood', (.07, .22, 1.20), (s * (W / 2 - .035), -.11, 1.52), tint, .008)
    n = 10
    w.prism([(-W / 2 - .02, 0), (W / 2 + .02, 0)] + [((W / 2 + .02) * (1 - 2 * i / n), .10 + .13 * math.sin(math.pi * i / n)) for i in range(n + 1)], .24, .010, m=T(0, -.12, 2.10), axis='Y', mat='wood', tint=tint)
    for z in (1.30, 1.68):
        bx(w, 'wood', (W - .12, .17, .022), (0, -.10, z), tint, 0)
    cols = [rgb(c) for c in ('#33502f', '#5a3216', '#8a5a1e', '#2c3a34', '#b9c4b4', '#6e2320')]
    for z, y in ((.923, -.16), (1.311, -.10), (1.691, -.10)):
        x = -W / 2 + .14
        while x < W / 2 - .12:
            if g.random() < full:
                k = g.choice((0, 0, 1, 1, 2))
                h = g.uniform(.26, .32) if z > 1 else g.uniform(.27, .36)
                m = T(x, y + g.uniform(-.02, .02), z) @ R(g.uniform(-25, 25), 'Z')
                if g.random() < .06 and abs(x) < W / 2 - .45:
                    m = T(x, y, z + .04) @ R(g.uniform(-30, 30), 'Z') @ R(90, 'Y')
                    x += .16
                bottle(w, m, k, g.choice(cols), h, g.randrange(6))
            x += g.uniform(.10, .15)
    w.solid((W, D, .92), (0, -D / 2, .46), 0, WOOD)
    w.solid((W, .22, 1.4), (0, -.11, 1.6), 0, WOOD)


def pot(w, m, r=.13, h=.13, tint=COPPER, lid=False):
    w.lathe([(r * .92, 0), (r, h * .1), (r, h), (r * 1.05, h * 1.03), (r * .94, h), (r * .90, h * .12), (0, h * .10)], 12, m=m, mat='metal', tint=tint)
    for s in (-1, 1):
        w.tube([m @ Vector(p) for p in ((s * r, -.035, h * .75), (s * (r + .035), -.03, h * .80), (s * (r + .035), .03, h * .80), (s * r, .035, h * .75))], .007, 4, mat='metal', tint=OLDBRASS, cap=False)
    if lid:
        w.lathe([(r * 1.03, 0), (r * .6, .02), (.016, .03), (.02, .05), (0, .055)], 12, m=m @ T(0, 0, h), mat='metal', tint=tint)


@piece
def kitchen_range(w, tint=rgb('#2f4a4a'), pots=True):
    """Large hotel stove with three ovens, 1.8 x 0.86 m, 0.92 m high, shelf and flue up to 2.6 m."""
    W, D = 1.8, .80
    bx(w, 'iron', (W - .06, D - .08, .10), (0, .01, .05), LACQUER, 0)
    bx(w, 'enamel', (W, D, .72), (0, 0, .46), tint, .012)
    bx(w, 'iron', (W + .05, D + .05, .05), (0, 0, .865), IRON, .010)
    for i in range(3):
        x = (i - 1) * .58
        bx(w, 'enamel', (.52, .035, .46), (x, -D / 2 - .012, .36), tint, .016)
        w.tube([(x - .19, -D / 2 - .03, .52), (x - .19, -D / 2 - .075, .53), (x + .19, -D / 2 - .075, .53), (x + .19, -D / 2 - .03, .52)], .010, 5, mat='metal', tint=BRASS, cap=False)
        w.cyl(.055, .02, seg=12, bevel=.004, m=T(x, -D / 2 - .035, .34) @ R(90, 'X'), mat='metal', tint=BRASS)
        picture(w, f'gauge{2 if i else 0}', (.09, .09), T(x, -D / 2 - .0465, .34))
        for k in (-1, 1):
            q = T(x + k * .13, -D / 2 - .002, .70) @ R(90, 'X')
            w.lathe([(.030, 0), (.026, .035), (0, .037)], 9, m=q, mat='enamel', tint=IVORY)
        for y in (-.19, .19):
            w.lathe([(.125, 0), (.125, .010), (.085, .010), (.080, .006), (0, .008)], 14, m=T(x + (.0 if y < 0 else .03), y, .889), mat='iron', tint=rgb('#6a6a68'))
    w.tube([(-W / 2 + .02, -D / 2 - .10, .80), (W / 2 - .02, -D / 2 - .10, .80)], .014, 7, mat='metal', tint=BRASS)
    for s in (-1, 0, 1):
        w.tube([(s * (W / 2 - .06), -D / 2, .80), (s * (W / 2 - .06), -D / 2 - .10, .80)], .010, 5, mat='metal', tint=BRASS, cap=False)
    bx(w, 'enamel', (W, .035, .55), (0, D / 2 - .01, 1.15), tint, .008)
    bx(w, 'iron', (W, .24, .025), (0, D / 2 - .12, 1.44), IRON, .006)
    w.tube([(.55, D / 2 - .14, .88), (.55, D / 2 - .14, 2.6)], .085, 10, mat='iron', tint=IRON, cap=False)
    if pots:
        pot(w, T(-.58, -.19, .90), .14, .15, lid=True)
        pot(w, T(.02, .20, .90) @ R(35, 'Z'), .11, .11)
        pot(w, T(-.35, D / 2 - .12, 1.455), .09, .09, STEEL)
        pot(w, T(-.62, D / 2 - .12, 1.455) @ R(70, 'Z'), .10, .12, COPPER, True)
    w.solid((W, D + .06, .92), (0, 0, .46), 0, METAL)
    w.solid((W, .22, .6), (0, D / 2 - .11, 1.2), 0, METAL)


@piece
def steel_table(w, L=1.8, things=True):
    """Kitchen work table, 1.8 x 0.70 m, 0.90 m high, with a shelf below."""
    D = .70
    bx(w, 'metal', (L, D, .035), (0, 0, .885), STEEL, .008)
    bx(w, 'metal', (L - .08, D - .08, .06), (0, 0, .84), STEEL, 0)
    bx(w, 'metal', (L - .06, D - .06, .02), (0, 0, .24), STEEL, 0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            bx(w, 'metal', (.045, .045, .87), (sx * (L / 2 - .04), sy * (D / 2 - .04), .435), STEEL, 0)
    if things:
        bx(w, 'wood', (.46, .30, .035), (-.42, -.06, .92), OAK, .008, (0, 0, 8))
        bx(w, 'metal', (.20, .035, .003), (-.38, -.08, .940), STEEL, 0, (0, 0, 28))
        bx(w, 'wood', (.11, .025, .022), (-.52, -.155, .944), LACQUER, .004, (0, 0, 28))
        for i in range(4):
            w.lathe([(.05, 0), (.125, .028), (.12, .030), (0, .008)], 12, m=T(.30, .08, .903 + i * .014), mat='enamel', tint=IVORY)
        pot(w, T(.62, -.08, .903) @ R(20, 'Z'), .12, .10, STEEL)
        pot(w, T(-.35, .05, .25), .17, .22, STEEL, True)
        bx(w, 'wood', (.42, .32, .20), (.38, 0, .35), PINE, .006, (0, 0, -6))
    w.solid((L, D, .06), (0, 0, .87), 0, METAL)
    w.solid((L, D, .84), (0, 0, .42), 0, METAL, 2)


@piece
def fridge(w, state='shut', tint=rgb('#cfdad2')):
    """Rounded old refrigerator, 0.78 x 0.72 m, 1.72 m high. state: shut or open."""
    W, D, H = .76, .60, 1.68
    if state == 'shut':
        bx(w, 'enamel', (W, D, H), (0, .04, H / 2 + .06), tint, .07, seg=3)
    else:
        t = .055
        for s in (-1, 1):
            bx(w, 'enamel', (t, D, H - .12), (s * (W / 2 - t / 2), .04, H / 2 + .02), tint, .012)
        bx(w, 'enamel', (W, D, .13), (0, .04, H - .005), tint, .055, seg=2)
        bx(w, 'enamel', (W - .04, D, .07), (0, .04, .11), tint, .02)
        bx(w, 'enamel', (W - .04, .04, H - .10), (0, .04 + D / 2 - .02, H / 2 + .06), IVORY, 0)
        for z in (.45, .78, 1.10):
            bx(w, 'metal', (W - 2 * t, D - .10, .010), (0, .06, z), STEEL, 0)
        bx(w, 'enamel', (W - 2 * t - .04, D - .20, .22), (0, .08, 1.48), rgb('#a9c4c6'), .02)
        for x, z, k, c in ((-.18, .455, 0, '#33502f'), (-.08, .455, 0, '#5a3216'), (.14, .785, 2, '#d8cfae'), (-.14, 1.105, 1, '#e8e2d0')):
            bottle(w, T(x, 0, z), k, rgb(c), .26, 3)
    a = 0 if state == 'shut' else -112
    q = T(W / 2 - .02, -D / 2 + .035, 0) @ R(-a, 'Z') @ T(-W / 2 + .02, 0, 0)
    bx(w, 'enamel', (W, .10, H - .06), (0, -.055, H / 2 + .07), tint, .045, seg=2, m=q)
    w.tube([q @ Vector(p) for p in ((-W / 2 + .09, -.10, 1.02), (-W / 2 + .09, -.145, 1.04), (-W / 2 + .09, -.145, 1.24), (-W / 2 + .09, -.10, 1.26))], .014, 6, mat='metal', tint=STEEL, cap=False)
    picture(w, 'badge', (.19, .079), q @ T(.0, -.1065, 1.45))
    for sx in (-1, 1):
        for sy in (-1, 1):
            w.cyl(.022, .07, seg=6, bevel=0, m=T(sx * .30, .04 + sy * .22, .035), mat='iron', tint=LACQUER)
    w.solid((W, .72, H), (0, 0, H / 2 + .05), 0, METAL)


HOTEL = {
    'bed made': lambda w: bed_double(w), 'bed bare': lambda w: bed_double(w, PETROL, 'bare'), 'bed broken': lambda w: bed_double(w, MUSTARD, 'broken'),
    'wardrobe shut': lambda w: wardrobe(w), 'wardrobe open': lambda w: wardrobe(w, state='open'), 'nightstand': nightstand,
    'bathtub': bathtub, 'washbasin': washbasin, 'toilet': toilet, 'radiator': radiator, 'wall lamp': lambda w: wall_lamp(w, True), 'curtains': curtains,
    'reception': reception, 'reception corner': lambda w: reception(w, corner=True), 'key rack': key_rack, 'piano': piano,
    'trolley': luggage_trolley, 'suitcase 0': suitcase, 'suitcase 1': lambda w: suitcase(w, 1), 'suitcase 2': lambda w: suitcase(w, 2, lying=True),
    'bar counter': bar_counter, 'bottle shelf': bottle_shelf, 'kitchen range': kitchen_range, 'steel table': steel_table,
    'fridge shut': fridge, 'fridge open': lambda w: fridge(w, 'open'), 'door shut': room_door, 'door ajar': lambda w: room_door(w, 'ajar', 305),
    'door fallen': lambda w: room_door(w, 'fallen', 118), 'rug': rug, 'painting 0': painting, 'painting 1': lambda w: painting(w, 1, tilt=7), 'painting 2': lambda w: painting(w, 2),
    'chandelier hanging': lambda w: chandelier(w, lit=True), 'chandelier crashed': lambda w: chandelier(w, 'crashed'),
}
