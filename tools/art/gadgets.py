"""Things to throw. Nobody should bring them along, and everybody does.

    python -I gadgets.py <out folder> [thing …]
    RAW=1 python -I gadgets.py <out folder> [thing …]      only a picture of the plain models

Blender axes: up is +Z, the front looks along -Y, the origin lies on the floor under the middle. They are
modelled as large as they lie there, which is larger than life: a phone is small. In the hand the game
makes them smaller. One file and one picture for all of them, loaded when somebody carries one:

    <id>              what never moves
    <id>_move         what turns: a rotor
    <id>_glass        what one can see through
    duckling          what comes out of the duck
    snowman, heap     what the globe makes of people, and what is left of them. As large as the duck: the game
                      makes them as tall as whoever is in them

The out folder gets gadgets.raw.glb for pack.mjs.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector

import bl
from gltf_out import Out, geometry
from gunparts import letters, smooth
from guns import R, T
from kit import Kit, Nodes, bake, finish, join, lens, pack_maps, paint, srgb, surface_tree, unwrap
from oddities import S, cone, ellipse, trim, tris
from oddities import surfaces as odd_surfaces

V = Vector


# ---------------------------------------------------------------- surfaces of their own

def peel(name):
    """Banana skin on its best day but one."""
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    c = n.mix(n.ramp(n.noise(8, 4, .6), .3, .7), srgb('#f9cd1e'), srgb('#eeb010'))
    c = n.mix(n.math('MULTIPLY', n.ramp(n.noise(120, 3, .55), .60, .66), .80), c, srgb('#6b3f12'))
    c = n.mix(n.math('MULTIPLY', n.ramp(n.noise(24, 5, .66), .60, .69), .85), c, srgb('#4a2a0c'))
    g = n.math('MULTIPLY', n.ramp(n.ao(.03, 8), .9, .35), .45)
    c = n.mix(g, c, srgb('#6b3f12'))
    b = n.new('Bump', Strength=.25, Distance=.003, Height=n.noise(44, 3))
    return finish(m, c, .40, 0.0, b.outputs[0])


def pith(name):
    """The inside of the skin, with its strings."""
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    c = n.mix(n.ramp(n.noise(30, 5, .65), .35, .7), srgb('#fbeec4'), srgb('#ecd28c'))
    c = n.mix(n.math('MULTIPLY', n.ramp(n.noise(16, 4, .6), .60, .72), .5), c, srgb('#a87a34'))
    return finish(m, c, .8, 0.0, None)


def surfaces():
    s = odd_surfaces()
    soft = dict(chips=0, bevel=0, grime_dist=.03)
    s['peel'] = peel('peel')
    s['pith'] = pith('pith')
    s['stalk'] = paint('stalk', '#5c3a14', .75, 0, vary=.6, grime=.4, scale=60, **soft)
    s['duck'] = paint('duck', '#f8c714', .30, 0, vary=.10, grime=.40, grime_color='#a85a08', scale=9, **soft)
    s['beak'] = paint('beak', '#f0640f', .32, 0, vary=.15, grime=.40, grime_color='#7a1f04', scale=20, **soft)
    s['shades'] = lens('shades', '#0b0c10', .05)
    s['army'] = paint('army', '#57603a', .5, .1, chips=.7, under='#a9a49a', edge=.0020, bevel=.0014, scale=20, grime=.4, grime_dist=.02)
    s['ink'] = paint('ink', '#1b1512', .55, 0, vary=.1, grime=0, scale=60, chips=0, bevel=0)
    s['snow'] = paint('snow', '#f4f7fb', .75, 0, vary=.05, grime=.30, grime_color='#8fa6c8', scale=40, bump=.35, bump_scale=300, **soft)
    s['pine'] = paint('pine', '#1f6a3c', .7, 0, vary=.5, grime=.5, scale=70, **soft)
    s['coal'] = paint('coal', '#17171a', .6, 0, vary=.2, grime=0, scale=60, chips=0, bevel=0)
    s['mirror'] = lens('mirror', '#e8edf4', .07)
    s['grout'] = paint('grout', '#22242a', .55, .4, vary=.2, grime=.2, scale=40, chips=0, bevel=0)
    s['white2'] = paint('white2', '#f7f3ea', .35, 0, vary=.05, grime=.2, scale=40, chips=0, bevel=0)
    return s


# ---------------------------------------------------------------- shapes

def printed(k, text, size, x, z, mat, onto, spacing=1.0):
    """Letters on something round, read from the front (-Y): every point of them is laid on what stands behind it."""
    ob = letters(k, text, size, (x, -2, z), (1, 0, 0), (0, 0, 1), mat, spacing=spacing)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    wide = max(abs(v.co.x - x) for v in bm.verts)
    step = size * .22
    for axis, at, far in ((0, x, wide), (2, z, size)):
        no = tuple(1 if i == axis else 0 for i in range(3))
        for i in range(-int(far / step) - 1, int(far / step) + 2):
            co = tuple(at + i * step if j == axis else 0 for j in range(3))
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no)
    tree = surface_tree([onto])
    for v in bm.verts:
        hit = tree.ray_cast(v.co, V((0, 1, 0)))
        if hit[0] is not None:
            v.co = hit[0] + V((0, -.0009, 0))
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()


def flap(k, s, m, L, lift):
    """A quarter of the skin: up out of the neck, over, and down onto the floor. Yellow above, white below."""
    path = smooth([V((0, -.010, .108)), V((0, -.046, .126)), V((0, -.098, .094)), V((0, -.146, .036)), V((0, -L * .84, .0095)), V((0, -L, lift))], 4)
    n = len(path)
    x = V((1, 0, 0))
    for mat, top, low, narrow in (('peel', 0, -.0034, 1.0), ('pith', -.0030, -.0068, .95)):
        secs = []
        for j, p in enumerate(path):
            t = j / (n - 1)
            w = float(np.interp(t, (0, .16, .42, .72, .92, 1), (.024, .040, .052, .043, .021, .005))) * narrow
            curl = float(np.interp(t, (0, .3, .7, 1), (.95, .85, .45, .2)))
            d = (path[min(n - 1, j + 1)] - path[max(0, j - 1)]).normalized()
            up = d.cross(x).normalized()
            arch = [(w * math.sin(a) / math.sin(1.25), -w * curl * (1 - math.cos(a))) for a in np.linspace(-1.25, 1.25, 7)]
            secs.append([p + x * a + up * (b + top) for a, b in arch] + [p + x * a + up * (b + low) for a, b in arch[::-1]])
        k.loft(secs, m=m, mat=s[mat])


def banana(k, s):
    """What is left of one. It lies there the way they always do."""
    k.node = 'banana'
    for a, L, lift in ((16, .262, .016), (104, .236, .034), (200, .270, .012), (288, .226, .040)):
        flap(k, s, R(a, 'Z'), L, lift)
    k.lathe([(0, .098), (.030, .100), (.040, .108), (.038, .118), (.028, .130), (.019, .142)], 12, mat=s['peel'])
    path = smooth([V((0, 0, .126)), V((.003, .002, .152)), V((.013, .004, .184)), V((.031, .004, .214))], 3)
    k.tube(path, np.interp(range(len(path)), (0, 3, 6, 9), (.027, .0185, .0140, .0152)), 8, mat=s['peel'])
    d = (path[-1] - path[-2]).normalized()
    k.tube([path[-1] - d * .003, path[-1] + d * .004, path[-1] + d * .013], [.0160, .0168, .0142], 8, mat=s['stalk'])


def head(k, s, c, r, mat='duck', seg=22):
    k.ball(1, seg, int(seg * .62), m=T(*c) @ S(r, r * 1.02, r * .98), mat=s[mat])


def beak(k, s, c, r):
    """The upper half turns up at the end, the lower one hangs open a little."""
    x, y, z = c
    e = lambda d, w, up, down, h: ellipse(y - r * d, r * w, r * up, r * down, z + r * h, 14, 2.4)
    k.loft([e(.70, .50, .20, .14, -.12), e(.92, .56, .20, .10, -.14), e(1.18, .58, .13, .07, -.17), e(1.42, .56, .09, .06, -.15), e(1.60, .46, .07, .05, -.11), e(1.70, .26, .04, .03, -.09)], mat=s['beak'])
    k.loft([e(.70, .42, .08, .16, -.34), e(.96, .44, .05, .13, -.37), e(1.22, .40, .04, .10, -.39), e(1.40, .30, .03, .07, -.38), e(1.48, .14, .02, .04, -.37)], mat=s['beak'])


def duck(k, s):
    """For the bath of somebody one does not like."""
    k.node = 'duck'
    b = s['duck']
    e = lambda y, w, up, down, z: ellipse(y, w, up, down, z, 20, 2.15)
    body = k.loft([e(-.166, .012, .012, .012, .092), e(-.160, .048, .040, .042, .092), e(-.142, .084, .064, .066, .091), e(-.108, .116, .082, .082, .088), e(-.060, .136, .090, .087, .087),
                   e(.000, .143, .088, .087, .087), e(.060, .132, .080, .084, .089), e(.108, .106, .072, .072, .097), e(.144, .074, .062, .050, .112), e(.172, .044, .046, .030, .134),
                   e(.192, .020, .026, .016, .157), e(.200, .006, .008, .006, .168)], mat=b)
    # A roll of rubber where the neck stands on the body.
    c, r = (0, -.062, .254), .092
    k.lathe([(.090, .140), (.078, .160), (.070, .178), (.072, .194)], 20, m=T(0, -.058, 0), mat=b)
    head(k, s, c, r)
    beak(k, s, c, r)
    # A curl on the back of the head that the mould left.
    for sx in (-1, 1):
        # Wings with two feathers behind.
        m = T(.132 * sx, .012, .108) @ R(9 * sx, 'Z') @ R(-9, 'X')
        k.ball(1, 16, 10, m=m @ S(.021, .078, .046), mat=b)
        k.ball(1, 12, 8, m=m @ T(.001 * sx, .056, .020) @ R(20, 'X') @ S(.015, .044, .018), mat=b)
        k.ball(1, 12, 8, m=m @ T(.001 * sx, .054, -.004) @ R(10, 'X') @ S(.015, .040, .016), mat=b)
    # Dark glasses. It has seen things.
    w = [(-.034, .012), (-.030, .020), (.028, .021), (.036, .014), (.034, -.006), (.022, -.022), (-.002, -.026), (-.024, -.018)]
    for sx in (-1, 1):
        m = T(.041 * sx, c[1] - .0815, c[2] + .030) @ R(24 * sx, 'Z') @ R(-9, 'X')
        pts = [(a * sx, h) for a, h in w][::sx]
        k.prism([(a * 1.10, h * 1.14) for a, h in pts], .0070, .0020, 1, m=m, axis='Y', mat=s['gold'])
        k.prism(pts, .0100, .0030, 2, m=m, axis='Y', mat=s['shades'])
        a = m @ V((.034 * sx, .002, .012))
        k.tube(smooth([a, V((.080 * sx, c[1] - .040, c[2] + .036)), V((.093 * sx, c[1] + .010, c[2] + .030)), V((.090 * sx, c[1] + .036, c[2] + .010))], 3), .0036, 6, mat=s['gold'])
    k.tube([V((-.014, c[1] - .0945, c[2] + .040)), V((0, c[1] - .0985, c[2] + .044)), V((.014, c[1] - .0945, c[2] + .040))], .0036, 6, mat=s['gold'])
    # The part that is not for children: a fuse with its lever and its pin.
    m = T(0, c[1] + .012, c[2] + r * .92) @ R(-7, 'X')
    k.lathe([(0, -.012), (.0250, -.012), (.0265, -.004), (.0250, .004), (.0190, .007), (.0190, .026), (.0215, .029), (.0215, .040), (.0170, .045), (0, .046)], 18, m=m, mat=s['army'])
    for a in range(0, 360, 60):
        k.cyl(.0024, .0030, bevel=.0008, seg=6, m=m @ R(a, 'Z') @ T(.0192, 0, .0160) @ R(90, 'Y'), mat=s['bare'])
    lever = smooth([V((0, -.012, .048)), V((0, .016, .0495)), V((0, .046, .036)), V((0, .078, -.002)), V((0, .094, -.048)), V((0, .098, -.074))], 3)
    nr = []
    for i in range(len(lever)):
        d = lever[min(len(lever) - 1, i + 1)] - lever[max(0, i - 1)]
        nr.append(V((0, -d.z, d.y)))
    k.ribbon(lever, nr, .0200, .0034, m=m, mat=s['army'])
    k.cyl(.0024, .062, bevel=.0004, seg=8, m=m @ T(.004, -.002, .0345), axis='X', mat=s['chrome'])
    k.torus(.0215, .0027, 22, 7, m=m @ T(.0560, -.002, .0250) @ R(18, 'Y') @ R(90, 'X'), mat=s['chrome'])
    printed(k, 'NOT A TOY', .0330, 0, .0820, s['ink'], body)


def duckling(k, s):
    """Six of these."""
    k.node = 'duckling'
    e = lambda y, w, up, down, z: ellipse(y, w, up, down, z, 12, 2.1)
    k.loft([e(-.058, .006, .006, .006, .036), e(-.050, .030, .024, .026, .036), e(-.020, .050, .034, .034, .035), e(.018, .050, .032, .034, .036), e(.046, .034, .026, .022, .042), e(.066, .014, .016, .010, .056),
            e(.074, .003, .004, .003, .064)], mat=s['duck'])
    c, r = (0, -.022, .088), .036
    head(k, s, c, r, seg=14)
    x, y, z = c
    q = lambda d, w, up, down, h: ellipse(y - r * d, r * w, r * up, r * down, z + r * h, 8, 2.2)
    k.loft([q(.74, .44, .20, .20, -.16), q(1.10, .48, .12, .12, -.18), q(1.44, .34, .07, .07, -.14), q(1.56, .12, .03, .03, -.12)], mat=s['beak'])
    for sx in (-1, 1):
        k.ball(1, 9, 6, m=T(.0170 * sx, y - .0290, z + .0100) @ S(.0078, .0050, .0092), mat=s['white2'])
        k.ball(1, 7, 5, m=T(.0160 * sx, y - .0335, z + .0092) @ S(.0040, .0024, .0052), mat=s['ink'])
        # They have an idea of what comes next.
        k.box((.0190, .0050, .0044), .0010, 1, m=T(.0170 * sx, y - .0310, z + .0215) @ R(24 * sx, 'Y'), mat=s['ink'])
        k.ball(1, 9, 6, m=T(.0470 * sx, .006, .042) @ S(.0085, .0260, .0150), mat=s['duck'])


def globe(k, s):
    """A souvenir. It is always winter in there, and soon out here."""
    k.node = 'globe'
    k.lathe([(0, 0), (.104, 0), (.112, .006), (.112, .016), (.103, .024), (.099, .030), (.099, .050), (.106, .057), (.106, .066), (.096, .074), (0, .074)], 30, mat=s['walnut'])
    k.lathe([(.1005, .0335), (.1025, .0345), (.1025, .0365), (.1005, .0375)], 30, mat=s['gold'])
    k.lathe([(.0965, .072), (.0985, .074), (.0985, .080), (.0900, .084), (.0860, .083)], 30, mat=s['gold'])
    k.shell([(.1030, .0195), (.1055, .0265), (.1055, .0520), (.1040, .0575)], .004, -50, 50, 12, mat=s['gold'])
    letters(k, 'WISH YOU', .0170, (0, -.1060, .0452), (1, 0, 0), (0, 0, 1), s['ink'], bend=.1058)
    letters(k, 'WERE HERE', .0170, (0, -.1060, .0305), (1, 0, 0), (0, 0, 1), s['ink'], bend=.1058)
    zc, r = .162, .108
    # Snow on the ground, a drift behind.
    k.lathe([(0, .100), (.030, .099), (.056, .094), (.074, .087), (.082, .080), (0, .078)], 24, mat=s['snow'])
    k.ball(1, 14, 8, m=T(.030, .042, .088) @ S(.040, .030, .024), mat=s['snow'])
    # The man of the house.
    at = T(-.012, -.018, 0)
    for z, q in ((.122, .0290), (.1600, .0215), (.1905, .0160)):
        k.ball(1, 18, 12, m=at @ T(0, 0, z) @ S(q, q, q * .94), mat=s['snow'])
    k.torus(.0165, .0052, 18, 7, m=at @ T(0, 0, .1765), squash=.75, mat=s['crimson'])
    k.box((.0095, .0050, .0280), .0012, 1, m=at @ T(.0110, -.0190, .1640) @ R(9, 'Y'), mat=s['crimson'])
    cone(k, s, at @ V((0, -.0135, .1905)), at @ V((.0010, -.0400, .1885)), .0044, 'orange', 7)
    k.lathe([(0, .2020), (.0215, .2020), (.0220, .2045), (.0135, .2055), (.0140, .2280), (.0125, .2300), (0, .2300)], 16, m=at @ R(5, 'Y'), mat=s['coal'])
    k.lathe([(.0138, .2058), (.0146, .2062), (.0146, .2108), (.0138, .2112)], 16, m=at @ R(5, 'Y'), mat=s['crimson'])
    for sx in (-1, 1):
        k.ball(.0026, 7, 5, m=at @ T(.0056 * sx, -.0146, .1955), mat=s['coal'])
        k.box((.0080, .0024, .0020), .0004, 1, m=at @ T(.0058 * sx, -.0152, .2002) @ R(22 * sx, 'Y'), mat=s['coal'])
        arm = [at @ V((.0190 * sx, -.004, .1640)), at @ V((.0360 * sx, -.010, .1740)), at @ V((.0500 * sx, -.012, .1900 if sx > 0 else .1700))]
        k.tube(arm, [.0022, .0018, .0011], 5, mat=s['bark'])
        k.tube([arm[1].lerp(arm[2], .5), arm[1].lerp(arm[2], .5) + V((.0080 * sx, -.004, .0080 * -sx))], [.0014, .0008], 5, mat=s['bark'])
    for z, y in ((.170, -.0205), (.158, -.0218), (.136, -.0262), (.122, -.0290)):
        k.ball(.0025, 7, 5, m=at @ T(0, y, z), mat=s['coal'])
    for i in range(5):
        a = -.62 + i * .31
        k.ball(.0016, 6, 4, m=at @ T(math.sin(a) * .0100, -.0148 + abs(a) * .0020, .1880 - math.cos(a) * .0065), mat=s['coal'])
    # Two firs.
    for x, y, h, q in ((.050, .020, .098, .030), (-.052, .030, .074, .024)):
        k.cyl(.0042, .020, bevel=0, seg=7, m=T(x, y, .096), mat=s['bark'])
        for i in range(3):
            z0, w = .100 + h * .24 * i, q * (1 - .24 * i)
            k.lathe([(0, z0 + .004), (w, z0), (w * .52, z0 + h * .22), (0, z0 + h * .42)], 9, m=T(x, y, 0) @ R(i * 20, 'Z'), mat=s['pine'])
            k.lathe([(w * .66, z0 + h * .135), (w * .55, z0 + h * .225), (0, z0 + h * .43)], 9, m=T(x, y, .0014) @ R(i * 20, 'Z'), mat=s['snow'])
    rng = np.random.default_rng(8)
    n = 0
    while n < 26:
        p = V(rng.uniform(-1, 1, 3)) * r * .86
        if p.length > r * .86 or p.z < -.045:
            continue
        k.ball(rng.uniform(.0018, .0030), 5, 3, m=T(p.x, p.y, p.z + zc), mat=s['snow'])
        n += 1
    k.node = 'globe_glass'
    lo = -math.degrees(math.asin((zc - .080) / r))
    k.ball(r, 30, 18, m=T(0, 0, zc), cut=(lo, 90), mat=s['glass'])


def disco(k, s):
    """It takes off by itself. After that everybody has to."""
    k.node = 'disco'
    r, zc = .165, .165
    k.ball(r - .0030, 26, 15, m=T(0, 0, zc), mat=s['grout'])
    rng = np.random.default_rng(5)
    rows = 15
    bm = bmesh.new()
    for i in range(rows):
        a = math.pi * (i + .5) / rows - math.pi / 2
        n = max(5, round(2 * math.pi * r * math.cos(a) / (math.pi * r / rows)))
        h = math.pi / rows * .46
        for j in range(n):
            b = 2 * math.pi * (j + (i % 2) * .5) / n
            w = math.pi / n * .92
            mid = V((math.cos(a) * math.cos(b), math.cos(a) * math.sin(b), math.sin(a)))
            # No two hang quite straight: that is what sparkles.
            lean = V(rng.normal(size=3)) * .030
            f = (mid + lean).normalized()
            e = V((-math.sin(b), math.cos(b), 0))
            u = f.cross(e).normalized() * r * h
            e = u.cross(f).normalized() * -1 * r * math.cos(a) * w
            c = V((0, 0, zc)) + mid * r
            q = [c - e - u, c + e - u, c + e + u, c - e + u]
            if (q[1] - q[0]).cross(q[2] - q[1]).dot(f) < 0:
                q.reverse()
            bm.faces.new([bm.verts.new(p) for p in q])
    k.add(bm, mat=s['mirror'], smooth=False)
    top = zc + r
    k.lathe([(0, top - .010), (.052, top - .012), (.054, top - .006), (.044, top + .004), (.024, top + .010), (.020, top + .022), (.026, top + .026), (.026, top + .032), (0, top + .032)], 22, mat=s['gold'])
    for a in range(0, 360, 60):
        k.ball(.0050, 8, 5, m=R(a + 30, 'Z') @ T(.047, 0, top - .001), mat=s['crimson'])
    k.lathe([(0, -.0060), (.020, -.0040), (.024, .004), (.018, .010), (0, .011)], 16, m=T(0, 0, 0), mat=s['gold'])
    k.node = 'disco_move'
    z = top + .046
    k.lathe([(0, z - .016), (.0060, z - .016), (.0060, z - .004), (.0130, z - .003), (.0140, z + .003), (.0090, z + .010), (0, z + .012)], 14, mat=s['chrome'])
    for a in (0, 180):
        secs = []
        for t in np.linspace(0, 1, 6):
            x = .010 + t * .185
            w = float(np.interp(t, (0, .2, .8, 1), (.010, .024, .020, .010)))
            lean = math.radians(24 - 14 * t)
            c = V((x, 0, z + .001 + .012 * t * t))
            d, up = V((0, math.cos(lean), math.sin(lean))), V((0, -math.sin(lean), math.cos(lean)))
            secs.append([c - d * w + up * .0004, c - d * w * .3 + up * .0026, c + d * w * .6 + up * .0022, c + d * w, c + d * w * .3 - up * .0010, c - d * w * .6 - up * .0008])
        k.loft(secs, m=R(a, 'Z'), mat=s['crimson'])


def snowman(k, s):
    """Somebody who stood in the wrong weather. Did not have time to put the hands down."""
    k.node = 'snowman'
    for z, r, lo in ((.056, .072, -50), (.146, .054, -60), (.214, .040, -60)):
        k.ball(1, 26, 18, m=T(0, 0, z) @ S(r, r, r * .95), cut=(lo, 90), mat=s['snow'])
    k.lathe([(0, .0005), (.078, .0005), (.083, .004), (.076, .011), (.060, .015)], 26, mat=s['snow'])
    # The scarf, with one end that hangs down.
    k.torus(.0400, .0125, 26, 9, m=T(0, 0, .1830) @ R(4, 'X'), squash=.72, mat=s['crimson'])
    k.box((.0230, .0085, .0560), .0024, 2, m=T(.0270, -.0510, .1530) @ R(9, 'Y') @ R(-14, 'X'), mat=s['crimson'])
    for i in range(4):
        k.box((.0036, .0060, .0110), .0008, 1, m=T(.0270, -.0510, .1530) @ R(9, 'Y') @ R(-14, 'X') @ T(-.0085 + i * .0057, .0005, -.0320), mat=s['crimson'])
    cone(k, s, V((0, -.0350, .2170)), V((.0030, -.0860, .2130)), .0100, 'orange', 9)
    # Wide eyes, and brows that say what the mouth cannot.
    for sx in (-1, 1):
        k.ball(1, 10, 7, m=T(.0145 * sx, -.0355, .2290) @ S(.0068, .0048, .0076), mat=s['coal'])
        k.box((.0190, .0050, .0044), .0010, 1, m=T(.0155 * sx, -.0355, .2425) @ R(20 * sx, 'Y'), mat=s['coal'])
    for i in range(8):
        a = i * math.pi / 4
        k.ball(1, 7, 5, m=T(math.sin(a) * .0074, -.0368 + .0010 * math.cos(a), .1970 + math.cos(a) * .0074) @ S(.0033, .0030, .0033), mat=s['coal'])
    for z, y in ((.1640, -.0510), (.1440, -.0535), (.1240, -.0490)):
        k.ball(1, 9, 6, m=T(0, y, z) @ S(.0062, .0044, .0062), mat=s['coal'])
    # Hands up.
    for sx in (-1, 1):
        arm = smooth([V((.0450 * sx, -.004, .1560)), V((.0780 * sx, -.012, .1700)), V((.0980 * sx, -.016, .2060)), V((.1020 * sx, -.020, .2480))], 3)
        k.tube(arm, np.linspace(.0056, .0032, len(arm)), 6, mat=s['bark'])
        for dx, dz in ((.020, .022), (-.016, .024), (.026, .004)):
            k.tube([arm[-2], arm[-2] + V((dx * sx, -.004, dz))], [.0032, .0016], 5, mat=s['bark'])
    m = T(.0030, .0020, .2475) @ R(9, 'Y') @ R(-5, 'X')
    top_hat(k, s, m)


def top_hat(k, s, m):
    k.lathe([(0, 0), (.0470, 0), (.0480, .0030), (.0300, .0048), (.0310, .0480), (.0290, .0515), (0, .0520)], 24, m=m, mat=s['coal'])
    k.lathe([(.0302, .0052), (.0320, .0058), (.0322, .0150), (.0304, .0158)], 24, m=m, mat=s['crimson'])


def heap(k, s):
    """It was a short winter."""
    k.node = 'heap'
    k.lathe([(0, .0005), (.100, .0005), (.107, .005), (.098, .014), (.074, .024), (.052, .036), (.030, .046), (0, .049)], 26, mat=s['snow'])
    for x, y, r in ((.062, -.030, .030), (-.058, -.036, .026), (-.040, .052, .034), (.052, .046, .024), (.004, -.066, .022)):
        k.ball(1, 14, 9, m=T(x, y, .012) @ S(r, r, r * .78), mat=s['snow'])
    top_hat(k, s, T(-.004, .002, .0440) @ R(-16, 'Y') @ R(8, 'X'))
    cone(k, s, V((.030, -.052, .0340)), V((.052, -.098, .0130)), .0100, 'orange', 9)
    k.torus(.0400, .0110, 24, 8, m=T(.030, .030, .0330) @ R(24, 'Y') @ R(-14, 'X'), squash=.6, mat=s['crimson'])
    # One hand is still up. It would like to complain.
    arm = [V((-.066, .010, .020)), V((-.080, .004, .060)), V((-.078, .000, .098))]
    k.tube(arm, [.0052, .0044, .0032], 6, mat=s['bark'])
    for dx, dz in ((.018, .020), (-.018, .018), (-.024, .002)):
        k.tube([arm[1].lerp(arm[2], .8), arm[1].lerp(arm[2], .8) + V((dx, -.004, dz))], [.0032, .0016], 5, mat=s['bark'])


THINGS = {'banana': (banana,), 'duck': (duck, duckling), 'globe': (globe,), 'disco': (disco,), 'snowman': (snowman, heap)}


# ---------------------------------------------------------------- pictures and files

def layout(sc, k, path, cols=4, W=420):
    """Every model by itself, from the front right and from the back left."""
    from PIL import Image
    bl.studio(sc, ground=False)
    sc.objects['sun'].rotation_euler = (math.radians(52), 0, math.radians(-40))
    full = {}
    for ob in k.parts:
        ob.hide_render = True
        full.setdefault(ob['node'].split('_')[0], []).append(ob)
    sheet = Image.new('RGB', (cols * W, math.ceil(len(full) * 2 / cols) * W))
    n = int(os.environ.get('N', 10))
    i = 0
    for name, obs in full.items():
        at = []
        for ob in obs:
            ob.hide_render = ob['node'].endswith('_glass')
            at += [ob.matrix_world @ V(c) for c in ob.bound_box]
        lo = V([min(p[a] for p in at) for a in range(3)])
        hi = V([max(p[a] for p in at) for a in range(3)])
        c, size = (lo + hi) / 2, (hi - lo).length
        for d in ((.62, -1.15, .55), (-.9, .9, .60)):
            bl.camera(sc, c + V(d).normalized() * 4, c, 50, size * .86)
            bl.render(sc, f'{path}.t.jpg', W, W, n)
            sheet.paste(Image.open(f'{path}.t.jpg'), ((i % cols) * W, (i // cols) * W))
            i += 1
        for ob in obs:
            ob.hide_render = True
    os.remove(f'{path}.t.jpg')
    sheet.save(path, quality=90)


def build(k, out, size, name='gadgets', weights=None):
    trim(k, far=.25)
    names = []
    for ob in k.parts:
        if ob['node'] not in names:
            names.append(ob['node'])
    # Spread out while baking, so that they don't shade one another.
    shift = {n: V((i * 1.5, 0, 0)) for i, n in enumerate(names)}
    for ob in k.parts:
        ob.data.transform(Matrix.Translation(shift[ob['node']]))
    ob, nodes = join(k.parts, name)
    unwrap(ob, .0014, 60, weights or {'clear': .04, 'grout': .4, 'mirror': .45, 'ink': 1.6, 'snow': .8})
    maps = pack_maps(bake(ob, size, 6, ao_dist=.10, ao_samples=24, margin=4), .5)
    geo = geometry(ob)
    f = Out()
    mat = f.material(name, maps, quality=(86, 86, 78))
    for p, a in geo.items():
        d = shift[nodes[p]]
        a['position'] = a['position'] - np.array([d.x, d.z, -d.y], np.float32)
        f.node(nodes[p], None, mesh=f.mesh(nodes[p], [f.prim(a, mat)]))
    os.makedirs(out, exist_ok=True)
    f.save(f'{out}/{name}.raw.glb')
    print('triangles', sum(len(a['index']) // 3 for a in geo.values()), 'bytes', os.path.getsize(f'{out}/{name}.raw.glb'), flush=True)


def main():
    out = sys.argv[1]
    names = sys.argv[2:] or list(THINGS)
    sc = bl.reset()
    s = surfaces()
    s['bark'] = s['walnut']
    os.makedirs(out, exist_ok=True)
    k = Kit()
    for n in names:
        for f in THINGS[n]:
            f(k, s)
    for n, t in tris(k).items():
        print(f'{n:20}{t}', flush=True)
    if os.environ.get('RAW'):
        layout(sc, k, f'{out}/raw.jpg', int(os.environ.get('COLS', 4)), int(os.environ.get('W', 420)))
        return
    build(k, out, int(os.environ.get('SIZE', 1024)))


if __name__ == '__main__':
    main()
