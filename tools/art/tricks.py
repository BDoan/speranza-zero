"""What the guns there is only one of bring along: a bus, a court of law, the post, an army, a farm.

    python -I tricks.py <out folder> [thing …]
    RAW=1 python -I tricks.py <out folder> [thing …]      only a picture of the plain models

gadgets.py lends its tools. Blender axes: up is +Z, the front looks along -Y, the origin lies on the floor under
the middle. All of them are modelled about 30 cm large, so that each gets its share of the picture; the game makes
them as large as they have to be:

    bus               a ghost. The game leaves only its light and dark, and what shines
    gavel             stands on its face, the handle points back
    parcel, wet       cardboard and plastic
    gnome, gnome_hat  the hat is white: every one of them gets a colour of its own
    sheep             in the middle of a jump
    bush              cardboard, painted on the side that one sees

The out folder gets tricks.raw.glb for pack.mjs.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
import numpy as np
from mathutils import Vector

import gadgets
from gadgets import build, layout
from gunparts import letters, smooth
from guns import R, T
from kit import Kit, glow, paint
from oddities import S, ellipse, tris

V = Vector
ACROSS, BACK, UP = (1, 0, 0), (-1, 0, 0), (0, 0, 1)


def surfaces():
    s = gadgets.surfaces()
    s['bark'] = s['walnut']
    soft = dict(chips=0, bevel=0, grime_dist=.03)
    s['card'] = paint('card', '#b98a55', .86, 0, vary=.35, chips=.35, under='#dcbf92', under_metal=0, under_rough=.9, edge=.0030, bevel=.0012, grime=.45, grime_dist=.02, scale=12, bump=.18, bump_scale=420)
    s['tape'] = paint('tape', '#cfa85e', .20, 0, vary=.12, grime=.1, scale=30, **soft)
    s['paper'] = paint('paper', '#f7f1e2', .62, 0, vary=.05, grime=.2, scale=30, **soft)
    s['stamp'] = paint('stamp', '#c81f19', .6, 0, vary=.5, grime=0, scale=70, chips=0, bevel=0)
    s['felt'] = paint('felt', '#f1ede4', .95, 0, vary=.12, grime=.45, grime_color='#8f877a', scale=30, bump=.5, bump_scale=600, **soft)
    s['coat'] = paint('coat', '#2454b4', .34, 0, vary=.15, chips=.22, under='#e9dcc6', under_metal=0, edge=.0016, bevel=.0012, grime=.5, grime_dist=.02, scale=20)
    s['skin'] = paint('skin', '#efae88', .36, 0, vary=.10, grime=.40, grime_color='#a3482c', scale=30, **soft)
    s['nose'] = paint('nose', '#e36f5c', .30, 0, vary=.15, grime=.30, grime_color='#8f2a1c', scale=40, **soft)
    s['beard'] = paint('beard', '#f6f1e8', .70, 0, vary=.10, grime=.70, grime_color='#9c9184', scale=24, bump=.8, bump_scale=130, **soft)
    s['boot'] = paint('boot', '#2b1a12', .28, 0, vary=.25, chips=.2, under='#8a6a48', under_metal=0, edge=.0016, bevel=.0010, grime=.3, grime_dist=.02, scale=30)
    s['toy'] = paint('toy', '#2c2f36', .38, 0, vary=.15, chips=.3, under='#8a8d92', under_metal=0, edge=.0012, bevel=.0008, grime=.3, grime_dist=.012, scale=40)
    s['sign'] = paint('sign', '#ffcf12', .32, 0, vary=.08, chips=.12, under='#fff0b0', under_metal=0, edge=.0016, bevel=.0012, grime=.35, grime_color='#8a5a08', grime_dist=.02, scale=16)
    s['leaf0'] = paint('leaf0', '#2c6a2b', .8, 0, vary=.4, grime=.3, scale=26, **soft)
    s['leaf1'] = paint('leaf1', '#4e9c33', .8, 0, vary=.35, grime=.35, scale=26, **soft)
    s['leaf2'] = paint('leaf2', '#93cf4b', .8, 0, vary=.25, grime=.25, scale=26, **soft)
    s['wood2'] = paint('wood2', '#d9b98a', .75, 0, vary=.5, grime=.4, scale=60, **soft)
    s['curls'] = paint('curls', '#f3efe6', .92, 0, vary=.10, grime=.80, grime_color='#8c8276', scale=40, bump=1, bump_scale=210, **soft)
    s['face2'] = paint('face2', '#2b2527', .55, 0, vary=.3, grime=.2, scale=40, **soft)
    # A ghost has no colours, only light and dark.
    s['bus'] = paint('bus', '#c9d6d4', .5, 0, vary=.35, chips=.35, under='#5f6b6b', under_metal=0, edge=.0030, bevel=.0014, grime=.8, grime_color='#39484a', grime_dist=.016, scale=16, streak=.45)
    s['trim'] = paint('trim', '#8fa3a2', .4, 0, vary=.2, grime=.6, grime_color='#223033', scale=40, **soft)
    s['hollow'] = paint('hollow', '#10181a', .6, 0, vary=.1, grime=0, scale=40, chips=0, bevel=0)
    s['window'] = glow('window', '#f2e6b8')
    s['lamp'] = glow('lamp', '#ffffff')
    return s


# ---------------------------------------------------------------- shapes

def slab(k, pts, y, thick, mat, m=None):
    """Something flat, painted on: seen from the front, its back at `y`."""
    k.prism(pts, thick, 0, 1, m=(m or T(0, 0, 0)) @ T(0, y - thick / 2, 0), axis='Y', mat=mat)


def disc(r, x=0.0, z=0.0, n=16, flat=1.0):
    return [(x + r * math.cos(2 * math.pi * i / n), z + r * flat * math.sin(2 * math.pi * i / n)) for i in range(n)]


def limb(a, b, r, n=5):
    """A stroke of a thick pen from a to b."""
    a, b = V((*a, 0)), V((*b, 0))
    d = (b - a).normalized()
    w = math.atan2(d.y, d.x)
    end = lambda c, start: [(c.x + r * math.cos(start + math.pi * i / n), c.y + r * math.sin(start + math.pi * i / n)) for i in range(n + 1)]
    return end(b, w - math.pi / 2) + end(a, w + math.pi / 2)


def cloud(circles, c=(0, 0), n=96, floor=None, grow=1.0):
    """The outline of a heap of circles, seen from `c`."""
    out = []
    for i in range(n):
        a = 2 * math.pi * i / n
        d, best = (math.cos(a), math.sin(a)), 0
        for x, z, r in circles:
            ox, oz = c[0] - x, c[1] - z
            b = ox * d[0] + oz * d[1]
            q = b * b - (ox * ox + oz * oz - r * r)
            if q > 0:
                best = max(best, -b + math.sqrt(q))
        x, z = c[0] + d[0] * best * grow, c[1] + d[1] * best * grow
        out.append((x, z if floor is None else max(z, floor)))
    return out


def star(r, n=5, thin=.42, turn=90):
    return [((r if i % 2 == 0 else r * thin) * math.cos(math.radians(turn + i * 180 / n)), (r if i % 2 == 0 else r * thin) * math.sin(math.radians(turn + i * 180 / n))) for i in range(2 * n)]


# ---------------------------------------------------------------- the post

def parcel(k, s):
    """It was there before the doorbell. Whoever it was for will be sorry."""
    k.node = 'parcel'
    w, d, h = .30, .25, .215
    k.box((w, d, h), .0060, 2, m=T(0, 0, h / 2), mat=s['card'])
    # Two flaps that do not quite meet, and tape over that.
    for sy in (-1, 1):
        k.box((w - .010, d / 2 - .006, .0034), .0010, 1, m=T(0, sy * d / 4, h + .0014) @ R(1.4 * sy, 'X'), mat=s['card'])
    k.box((w + .0030, .0480, .0012), 0, 1, m=T(0, 0, h + .0050), mat=s['tape'])
    for sx in (-1, 1):
        k.box((.0012, .0480, .0760), 0, 1, m=T(sx * (w / 2 + .0008), 0, h - .0330), mat=s['tape'])
    y = -d / 2 - .0002
    # The label: who it is for, and where it comes from.
    lean = T(-.058, 0, .150) @ R(-3, 'Y')
    slab(k, [(-.074, -.046), (.074, -.046), (.074, .046), (-.074, .046)], y, .0010, s['paper'], lean)
    ax, up = lean.to_3x3() @ V(ACROSS), lean.to_3x3() @ V(UP)
    letters(k, 'TO: YOU', .0290, lean @ V((-.002, y - .0016, .0250)), ax, up, s['ink'])
    letters(k, 'FROM: ABOVE', .0165, lean @ V((-.002, y - .0016, .0010)), ax, up, s['ink'])
    x = -.062
    for i, (a, b) in enumerate(((3, 2), (1, 2), (2, 1), (1, 3), (4, 1), (1, 1), (2, 3), (3, 1), (1, 2), (1, 1), (3, 2), (2, 2), (1, 1), (4, 2), (1, 1), (2, 2), (3, 1), (1, 2), (2, 1), (3, 1), (1, 1), (2, 1))):
        q = .00155
        slab(k, [(x, -.0380), (x + a * q, -.0380), (x + a * q, -.0160), (x, -.0160)], y - .0010, .0005, s['ink'], lean)
        x += (a + b) * q
    a = math.radians(7)
    letters(k, 'FRAGILE', .0560, (.012, y - .0012, .048), (math.cos(a), 0, math.sin(a)), (-math.sin(a), 0, math.cos(a)), s['stamp'])
    # This way up, it says. Nobody told the sky.
    for x in (.072, .112):
        slab(k, [(x, .112), (x + .0170, .136), (x + .0070, .136), (x + .0070, .166), (x - .0070, .166), (x - .0070, .136), (x - .0170, .136)][::-1], y, .0006, s['ink'])
    slab(k, [(.054, .1720), (.130, .1720), (.130, .1770), (.054, .1770)], y, .0006, s['ink'])
    letters(k, 'UP', .0230, (.092, y - .0010, .1920), ACROSS, UP, s['ink'])
    letters(k, 'DO NOT', .0560, (0, d / 2 + .0010, .1500), BACK, UP, s['stamp'])
    letters(k, 'DROP', .0760, (0, d / 2 + .0010, .0780), BACK, UP, s['stamp'])
    for sx in (-1, 1):
        letters(k, 'EXPRESS', .0420, (sx * (w / 2 + .0008), 0, .0700), (0, sx, 0), UP, s['stamp'])
    letters(k, 'OPEN WITH CARE', .0250, (0, -.0780, h + .0052), ACROSS, (0, 1, 0), s['ink'])
    letters(k, 'OR WITH FACE', .0250, (0, .0780, h + .0052), ACROSS, (0, 1, 0), s['ink'])


# ---------------------------------------------------------------- the court

def gavel(k, s):
    """Silence in the valley."""
    k.node = 'gavel'
    half = [(0, 0), (.064, 0), (.074, .004), (.079, .012), (.079, .022), (.071, .029), (.0655, .034), (.0655, .040), (.073, .045), (.0755, .053), (.0755, .066)]
    k.lathe(half + [(r, .200 - z) for r, z in half[::-1]], 30, mat=s['walnut'])
    k.lathe([(.0750, .0640), (.0795, .0665), (.0795, .0710), (.0780, .0730), (.0780, .1270), (.0795, .1290), (.0795, .1335), (.0750, .1360)], 30, cap=False, mat=s['gold'])
    r = .0787
    for a in (0, 98, -98):
        a = math.radians(a)
        letters(k, 'ORDER', .0400, (math.sin(a) * r, -math.cos(a) * r, .100), (math.cos(a), math.sin(a), 0), UP, s['ink'], bend=r)
    k.lathe([(0, .060), (.030, .070), (.030, .082), (.0240, .086), (.0215, .094), (.0170, .100), (.0165, .108), (.0205, .112), (.0205, .118), (.0160, .124), (.0140, .160), (.0145, .230), (.0175, .310),
             (.0215, .362), (.0245, .392), (.0235, .410), (.0170, .424), (0, .430)], 18, m=T(0, 0, .100), axis='Y', mat=s['walnut'])
    for y in (.126, .372):
        k.lathe([(.0150, -.004), (.0260 if y > .3 else .0185, -.0025), (.0260 if y > .3 else .0185, .0025), (.0150, .004)], 18, m=T(0, y, .100), axis='Y', cap=False, mat=s['gold'])


# ---------------------------------------------------------------- the janitor

def wet(k, s):
    """It is telling the truth."""
    k.node = 'wet'
    w, h = .080, .300
    face = [(-w, 0), (-w * .80, 0), (-w * .70, .020), (w * .70, .020), (w * .80, 0), (w, 0), (w * .98, h * .5), (w * .86, h - .018), (w * .70, h), (-w * .70, h), (-w * .86, h - .018), (-w * .98, h * .5)]
    for side in (0, 180):
        m = R(side, 'Z') @ T(0, -.0780, 0) @ R(-14, 'X')
        k.prism(face, .0080, .0020, 1, m=m, axis='Y', mat=s['sign'])
        y = -.0042
        ax, up = m.to_3x3() @ V(ACROSS), m.to_3x3() @ V(UP)
        word = lambda text, size, z: letters(k, text, size, m @ V((0, y - .0008, z)), ax, up, s['ink'])
        if side:
            word('TOLD', .0540, .210)
            word('YOU', .0640, .150)
            word('SO', .0640, .090)
            continue
        # A warning, and what it warns of.
        tri = lambda q, c=.196: [(q * math.cos(math.radians(a)), c + q * math.sin(math.radians(a))) for a in (90, 210, 330)]
        slab(k, tri(.074), y, .0006, s['ink'], m)
        slab(k, tri(.058), y - .0006, .0006, s['sign'], m)
        man = lambda pts: slab(k, pts, y - .0012, .0006, s['ink'], m)
        man(disc(.0088, -.0170, .2210, 12))
        man(limb((-.0110, .2110), (.0040, .1910), .0062))
        man(limb((.0040, .1910), (.0270, .1990), .0046))
        man(limb((.0060, .1880), (.0260, .1790), .0046))
        man(limb((-.0100, .2070), (-.0250, .1960), .0036))
        man(limb((-.0060, .2070), (.0100, .2160), .0036))
        man(limb((-.0260, .1720), (.0240, .1720), .0020))
        word('WET', .0560, .108)
        word('FLOOR', .0400, .060)
    # The hinge.
    for sx in (-1, 1):
        k.cyl(.0070, .030, bevel=.0014, seg=10, m=T(.034 * sx, 0, .290), axis='X', mat=s['sign'])


# ---------------------------------------------------------------- the army

def gnome(k, s):
    """General of the front lawn. There are twenty-six of them, and every one is a general."""
    k.node = 'gnome'
    for sx in (-1, 1):
        k.ball(1, 14, 9, m=T(.0300 * sx, -.0160, .0165) @ S(.0260, .0430, .0215), cut=(-50, 90), mat=s['boot'])
        k.cyl(.0200, .0320, bevel=.004, seg=12, m=T(.0290 * sx, .0040, .0370), mat=s['boot'])
    coat = [(0, .042), (.060, .042), (.0680, .050), (.0710, .066), (.0700, .084), (.0640, .106), (.0540, .128), (.0400, .144), (0, .148)]
    k.lathe(coat, 26, mat=s['coat'])
    k.torus(.0640, .0088, 26, 8, m=T(0, 0, .0480), squash=.9, mat=s['felt'])
    k.lathe([(.0680, .0770), (.0735, .0780), (.0735, .0920), (.0670, .0935)], 26, cap=False, mat=s['boot'])
    k.box((.0300, .0070, .0220), .0016, 1, m=T(0, -.0735, .0850), mat=s['gold'])
    k.box((.0170, .0080, .0110), .0008, 1, m=T(0, -.0742, .0850), mat=s['boot'])
    for sx in (-1, 1):
        k.ball(.0046, 8, 5, m=T(.0170 * sx, -.0675, .0640), mat=s['gold'])
        # Epaulettes, with a fringe.
        m = T(.0470 * sx, -.0030, .1390) @ R(20 * sx, 'Y')
        k.ball(1, 14, 7, m=m @ S(.0215, .0215, .0070), mat=s['gold'])
        for a in range(-80, 81, 32):
            q = math.radians(a)
            k.cyl(.0030, .0130, bevel=0, seg=6, m=m @ T(math.cos(q) * .0185 * sx, math.sin(q) * .0185, -.0060), mat=s['gold'])
    # Both hands on the gun, which is a toy. Nobody has told him.
    x, z = -.0310, .1080
    right = smooth([V((-.0450, -.0020, .1290)), V((-.0660, -.0180, .1080)), V((-.0520, -.0420, .0980)), V((x - .0060, -.0560, .0990))], 3)
    left = smooth([V((.0450, -.0020, .1290)), V((.0620, -.0380, .1080)), V((.0300, -.0800, .1000)), V((x + .0130, -.0960, .1010))], 3)
    for arm in (right, left):
        k.tube(arm, np.linspace(.0180, .0135, len(arm)), 10, mat=s['coat'])
        k.ball(.0150, 11, 8, m=T(*arm[-1]), mat=s['felt'])
        d = (arm[-1] - arm[-3]).normalized()
        k.lathe([(.0125, -.003), (.0165, -.002), (.0165, .002), (.0125, .003)], 12, m=T(*arm[-2]) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(), cap=False, mat=s['gold'])
    k.box((.0130, .0640, .0200), .0020, 1, m=T(x, -.0680, z + .0050), mat=s['toy'])
    k.box((.0100, .0480, .0160), .0030, 1, m=T(x, -.0180, z), mat=s['toy'])
    k.box((.0090, .0130, .0300), .0016, 1, m=T(x, -.0820, z - .0170) @ R(-12, 'X'), mat=s['toy'])
    k.box((.0060, .0260, .0070), .0014, 1, m=T(x, -.0640, z + .0180), mat=s['toy'])
    k.cyl(.0048, .0480, bevel=.0006, seg=9, m=T(x, -.1200, z + .0060), axis='Y', mat=s['toy'])
    k.cyl(.0078, .0150, bevel=.0016, seg=11, m=T(x, -.1440, z + .0060), axis='Y', mat=s['orange'])
    # The face.
    c = V((0, -.006, .168))
    k.ball(1, 20, 13, m=T(*c) @ S(.0380, .0365, .0350), mat=s['skin'])
    k.ball(1, 13, 9, m=T(0, -.0480, .1660) @ S(.0135, .0135, .0125), mat=s['nose'])
    for sx in (-1, 1):
        k.ball(1, 9, 6, m=T(.0385 * sx, -.0020, .1660) @ S(.0060, .0090, .0120), mat=s['skin'])
        k.ball(1, 10, 7, m=T(.0150 * sx, -.0370, .1800) @ S(.0078, .0060, .0088), mat=s['white2'])
        k.ball(1, 8, 5, m=T(.0135 * sx, -.0425, .1790) @ S(.0040, .0026, .0046), mat=s['ink'])
        brow = [V((.0045 * sx, -.0450, .1835)), V((.0150 * sx, -.0440, .1900)), V((.0270 * sx, -.0340, .1895))]
        k.tube(smooth(brow, 3), [.0036, .0044, .0050, .0052, .0050, .0040, .0026], 7, mat=s['beard'])
        k.ball(1, 13, 8, m=T(.0190 * sx, -.0530, .1550) @ R(20 * sx, 'Y') @ S(.0220, .0095, .0088), mat=s['beard'])
    ring = lambda z, w, d, y, n=18: [V((w * math.cos(2 * math.pi * i / n), y + d * math.sin(2 * math.pi * i / n), z)) for i in range(n)]
    k.loft([ring(.0800, .002, .002, -.0800), ring(.0850, .0090, .0070, -.0780), ring(.1000, .0230, .0150, -.0680), ring(.1180, .0350, .0230, -.0560), ring(.1380, .0430, .0300, -.0420),
            ring(.1560, .0425, .0320, -.0270), ring(.1700, .0400, .0270, -.0170), ring(.1800, .0385, .0180, -.0090)], mat=s['beard'])
    k.ball(1, 10, 6, m=T(0, -.0705, .1415) @ S(.0105, .0050, .0075), mat=s['tongue'])
    # Medals. The coat was full.
    for i, (x, z, mat) in enumerate(((-.0150, .1230, 'crimson'), (.0000, .1210, 'blue'), (.0150, .1230, 'crimson'))):
        y = -.0815 + abs(x) * .30
        k.box((.0092, .0050, .0120), .0006, 1, m=T(x, y, z), mat=s[mat])
        k.prism(star(.0098), .0060, .0008, 1, m=T(x, y - .0030, z - .0135), axis='Y', mat=s['gold'])
    k.prism(star(.0150), .0060, .0012, 1, m=T(0, -.0440, .2130) @ R(-14, 'X'), axis='Y', mat=s['gold'])
    k.node = 'gnome_hat'
    path = smooth([V((0, -.0040, .1880)), V((0, -.0010, .2120)), V((.0010, .0060, .2480)), V((.0080, .0180, .2830)), V((.0240, .0290, .3000))], 4)
    k.tube(path, np.interp(range(len(path)), (0, 4, 8, 12, 16), (.0440, .0370, .0240, .0110, .0020)), 20, mat=s['felt'])
    k.torus(.0430, .0070, 24, 8, m=T(0, -.0035, .1910) @ R(-3, 'X'), mat=s['felt'])


# ---------------------------------------------------------------- the farm

def sheep(k, s):
    """Number three. They always put her third."""
    k.node = 'sheep'
    c, q = V((0, .010, .130)), (.0560, .0860, .0560)
    k.ball(1, 16, 10, m=T(*c) @ S(*q), mat=s['curls'])
    n = 40
    for i in range(n):
        z = 1 - 2 * (i + .5) / n
        a = i * 2.39996
        r = math.sqrt(1 - z * z)
        p = V((r * math.cos(a) * q[0], r * math.sin(a) * q[1], z * q[2]))
        if p.y < -.066:
            continue
        w = .0225 + .0035 * math.sin(i * 7.1)
        k.ball(w, 9, 6, m=T(*(c + p * .93)), mat=s['curls'])
    # A long face about it.
    h = V((0, -.096, .158))
    k.ball(1, 15, 10, m=T(*h) @ R(28, 'X') @ S(.0250, .0300, .0290), mat=s['face2'])
    k.ball(1, 13, 9, m=T(*(h + V((0, -.0240, -.0140)))) @ R(28, 'X') @ S(.0190, .0230, .0180), mat=s['face2'])
    for sx in (-1, 1):
        k.ball(1, 10, 6, m=T(.0360 * sx, h.y + .004, h.z + .0080) @ R(24 * sx, 'Y') @ S(.0170, .0070, .0085), mat=s['face2'])
        k.ball(1, 11, 7, m=T(.0125 * sx, h.y - .0250, h.z + .0130) @ S(.0092, .0070, .0100), mat=s['white2'])
        k.ball(1, 8, 5, m=T(.0115 * sx, h.y - .0310, h.z + .0125) @ S(.0040, .0026, .0046), mat=s['ink'])
        # She has done this before.
        k.ball(1, 11, 7, m=T(.0125 * sx, h.y - .0248, h.z + .0140) @ R(12, 'X') @ S(.0102, .0080, .0106), cut=(16, 90), mat=s['face2'])
        k.ball(1, 6, 4, m=T(.0062 * sx, h.y - .0450, h.z - .0120) @ S(.0024, .0020, .0018), mat=s['ink'])
        for y, z, dy in ((-.0420, .0960, -.0520), (.0600, .0960, .0540)):
            a, b = V((.0290 * sx, y, z)), V((.0300 * sx, y + dy, z - .0420))
            k.tube([a, a.lerp(b, .5) + V((0, 0, -.004)), b], [.0110, .0092, .0085], 8, mat=s['face2'])
            k.ball(1, 8, 5, m=T(*b) @ S(.0100, .0110, .0080), mat=s['ink'])
    for x, y, z, r in ((0, -.0840, .1880, .0180), (.0150, -.0780, .1830, .0140), (-.0150, -.0780, .1830, .0140), (0, .1080, .1420, .0190)):
        k.ball(r, 9, 6, m=T(x, y, z), mat=s['curls'])
    k.torus(.0300, .0040, 20, 6, m=T(0, -.0700, .1290) @ R(60, 'X'), mat=s['crimson'])
    k.lathe([(0, -.0120), (.0110, -.0120), (.0112, -.0095), (.0070, -.0020), (.0040, .0030), (0, .0035)], 12, m=T(0, -.0980, .1120), mat=s['gold'])


# ---------------------------------------------------------------- the garden

def bush(k, s):
    """Nobody here but us bushes."""
    k.node = 'bush'
    heap = [(-.100, .115, .072), (.102, .112, .074), (-.056, .195, .074), (.062, .200, .070), (.002, .240, .066), (0, .120, .110), (-.140, .060, .048), (.142, .058, .050), (-.070, .050, .055), (.070, .050, .055)]
    c = (0, .130)
    k.prism(cloud(heap, c, 110, .004), .0080, 0, 1, m=T(0, .0040, 0), axis='Y', mat=s['card'])
    slab(k, cloud(heap, c, 110, .004), 0, .0008, s['ink'])
    slab(k, cloud(heap, c, 110, .012, .962), -.0008, .0010, s['leaf0'])
    tuft = [(-.5, 0, .45), (.5, 0, .45), (0, .42, .50), (0, -.1, .5)]

    def leaves(x, z, q, mat, y):
        for grow, col, up in ((1.12, 'ink', 0), (1.0, mat, .0009)):
            slab(k, cloud([(a * q, b * q, r * q * grow) for a, b, r in tuft], (0, 0), 26), y - up, .0008, s[col], T(x, 0, z))
    for x, z, q in ((-.108, .150, .044), (.110, .150, .046), (-.060, .232, .040), (.060, .236, .036), (-.128, .064, .036), (.132, .062, .036), (0, .040, .044), (-.066, .058, .030), (.070, .056, .030)):
        leaves(x, z, q, 'leaf1', -.0018)
        leaves(x + .006, z + q * .22, q * .52, 'leaf2', -.0036)
    # Somebody is in there, and would rather not be.
    slab(k, disc(.0330, 0, .2130, 26, .62), -.0018, .0008, s['ink'])
    for sx in (-1, 1):
        slab(k, disc(.0130, .0145 * sx, .2130, 18, 1.05), -.0026, .0008, s['white2'])
        slab(k, disc(.0052, .0145 * sx + .0040, .2140, 12), -.0034, .0008, s['ink'])
    for x, z in ((-.090, .108), (.096, .104), (-.030, .262), (.112, .196), (-.112, .200), (.034, .070), (-.146, .096)):
        slab(k, disc(.0078, x, z, 12), -.0050, .0008, s['ink'])
        slab(k, disc(.0060, x, z, 12), -.0058, .0010, s['crimson'])
    # A sign, to be on the safe side.
    m = T(0, 0, .1360) @ R(2.5, 'Y')
    k.box((.176, .0060, .0900), .0016, 1, m=m @ T(0, -.0080, 0), mat=s['wood2'])
    ax, up = m.to_3x3() @ V(ACROSS), m.to_3x3() @ V(UP)
    letters(k, 'JUST A', .0390, m @ V((0, -.0116, .0210)), ax, up, s['ink'])
    letters(k, 'BUSH', .0500, m @ V((0, -.0116, -.0200)), ax, up, s['ink'])
    for sx in (-1, 1):
        k.ball(1, 8, 4, m=m @ T(.0800 * sx, -.0110, 0) @ S(.0040, .0020, .0040), mat=s['steel'])
    # What one is not meant to see: tape.
    for i, a in enumerate((32, -32)):
        k.box((.200, .0010, .0260), 0, 1, m=T(0, .0086 + .0007 * i, .150) @ R(a, 'Y'), mat=s['tape'])


# ---------------------------------------------------------------- the bus

def bus(k, s):
    """It stopped here for the last time in 1974. Nobody has got off since."""
    k.node = 'bus'
    e = lambda y, w, up, down: ellipse(y, w, up, down, .086, 32, 4.4)
    k.loft([e(-.1800, .0500, .0510, .0440), e(-.1775, .0560, .0575, .0500), e(-.1690, .0605, .0625, .0535), e(-.1500, .0625, .0645, .0550), e(.1500, .0625, .0645, .0550), e(.1690, .0605, .0620, .0535),
            e(.1775, .0555, .0565, .0500), e(.1800, .0490, .0500, .0440)], mat=s['bus'])
    pane = lambda size, m: (k.box((size[0] + .0050, size[1], size[2] + .0050), .0014, 1, m=m, mat=s['hollow']), k.box((size[0], size[1] + .0012, size[2]), .0008, 1, m=m, mat=s['window']))

    def sitter(m, kind, mirror=1):
        """Somebody behind a pane: a dark shape before the light. x along the pane, z up, the front at -y."""
        h = s['hollow']
        lay = m @ S(mirror, 1, 1)
        shape = lambda pts: k.prism(pts, .0016, 0, 1, m=lay, axis='Y', mat=h)
        tilt = .0040 if kind == 'asleep' else 0
        shape(disc(.0078, tilt, .0010, 14, 1.12))
        shape([(-.0150, -.0160), (.0150, -.0160), (.0130, -.0095), (.0050, -.0065), (-.0050, -.0065), (-.0130, -.0095)])
        if kind == 'hat':
            shape([(-.0130, .0060), (.0130, .0060), (.0130, .0080), (.0074, .0084), (.0066, .0140), (-.0066, .0140), (-.0074, .0084), (-.0130, .0080)])
        if kind == 'wave':
            shape(limb((.0110, -.0100), (.0160, .0060), .0022))
            shape(disc(.0040, .0165, .0085, 9))
        if kind == 'paper':
            k.prism([(-.0130, -.0150), (.0130, -.0150), (.0130, -.0010), (-.0130, -.0010)], .0024, 0, 1, m=lay, axis='Y', mat=s['bus'])
        if kind == 'cat':
            shape([(-.0076, .0040), (-.0030, .0080), (-.0072, .0140)])
            shape([(.0030, .0080), (.0076, .0040), (.0072, .0140)])
        if kind == 'driver':
            shape([(-.0092, .0060), (.0092, .0060), (.0092, .0086), (.0072, .0140), (-.0072, .0140), (-.0092, .0086)])
            shape(limb((-.0140, -.0110), (-.0020, -.0140), .0020))
    for sx, kinds in ((1, ('hat', 'wave', None, 'asleep', 'paper')), (-1, ('cat', None, 'paper', 'hat', 'wave'))):
        side = T(.0620 * sx, 0, 0) @ R(90 * sx, 'Z')
        for i, kind in enumerate(kinds):
            m = side @ T((-.092 + i * .0520) * sx, 0, .1110)
            pane((.0430, .0040, .0330), m)
            if kind:
                sitter(m @ T(0, -.0028, 0), kind, sx)
        k.box((.0018, .318, .0050), .0006, 1, m=T(.0628 * sx, .004, .0860), mat=s['trim'])
        letters(k, 'NO REFUNDS', .0250, (.0632 * sx, -.004, .0660), (0, sx, 0), UP, s['ink'])
        for y in (-.1120, .1080):
            k.cyl(.0290, .0060, bevel=.001, seg=22, m=T(.0608 * sx, y, .0300), axis='X', mat=s['hollow'])
            k.cyl(.0225, .0110, bevel=.003, seg=20, m=T(.0610 * sx, y, .0225), axis='X', mat=s['hollow'])
            k.lathe([(0, .006), (.0060, .006), (.0070, .003), (.0120, .002), (.0130, 0)], 14, m=T(.0660 * sx, y, .0225) @ R(0 if sx > 0 else 180, 'Z'), axis='X', cap=False, mat=s['trim'])
        # Lamps with an opinion.
        k.lathe([(0, .0060), (.0095, .0050), (.0112, .0010), (.0112, -.0030)], 16, m=T(.0385 * sx, -.1800, .0620) @ R(180, 'Z'), axis='Y', cap=False, mat=s['lamp'])
        k.lathe([(.0110, .0050), (.0135, .0040), (.0135, -.0030)], 16, m=T(.0385 * sx, -.1800, .0620) @ R(180, 'Z'), axis='Y', cap=False, mat=s['trim'])
        k.box((.0300, .0110, .0060), .0016, 1, m=T(.0375 * sx, -.1830, .0720) @ R(-20 * sx, 'Y'), mat=s['bus'])
        # The windshield.
        m = T(.0255 * sx, -.1800, .1080)
        pane((.0440, .0040, .0340), m)
        if sx < 0:
            sitter(m @ T(0, -.0028, 0), 'driver')
        k.tube([m @ V((-.0080, -.0040, -.0170)), m @ V((.0080, -.0044, .0060))], .0011, 5, mat=s['hollow'])
    # A door, on the side where people used to get in.
    for i in (0, 1):
        k.box((.0040, .0150, .0720), .0008, 1, m=T(.0612, -.1430 + i * .0165, .0780), mat=s['hollow'])
        k.box((.0050, .0110, .0420), .0006, 1, m=T(.0612, -.1430 + i * .0165, .0900), mat=s['window'])
    # What it eats with.
    k.box((.0480, .0060, .0190), .0016, 1, m=T(0, -.1800, .0600), mat=s['hollow'])
    for i in range(7):
        k.prism([(-.0030, .0090), (.0030, .0090), (.0004, -.0060)][::-1], .0040, 0, 1, m=T(-.0195 + i * .0065, -.1830, .0600), axis='Y', mat=s['bus'])
    k.box((.118, .0110, .0100), .0034, 2, m=T(0, -.1810, .0380), mat=s['trim'])
    k.box((.0320, .0030, .0100), .0008, 1, m=T(0, -.1880, .0380), mat=s['hollow'])
    letters(k, 'BOO 1', .0100, (0, -.1898, .0380), ACROSS, UP, s['lamp'])
    # Where it goes.
    k.box((.0900, .0180, .0190), .0040, 2, m=T(0, -.1720, .1440), mat=s['bus'])
    k.box((.0820, .0040, .0140), .0010, 1, m=T(0, -.1800, .1440), mat=s['hollow'])
    letters(k, 'LAST STOP', .0145, (0, -.1824, .1440), ACROSS, UP, s['lamp'])
    # And what one reads when it has gone.
    pane((.0800, .0040, .0300), T(0, .1800, .1120) @ R(180, 'Z'))
    for x, kind in ((-.022, 'cat'), (.020, 'wave')):
        sitter(T(x, .1828, .1130) @ R(180, 'Z'), kind)
    letters(k, "HOW'S MY DRIVING?", .0120, (0, .1808, .0820), BACK, UP, s['ink'])
    letters(k, 'CALL A PRIEST', .0150, (0, .1808, .0660), BACK, UP, s['ink'])
    k.box((.118, .0110, .0100), .0034, 2, m=T(0, .1810, .0380), mat=s['trim'])
    for sx in (-1, 1):
        k.cyl(.0055, .0040, bevel=.001, seg=12, m=T(.0460 * sx, .1812, .0560), axis='Y', mat=s['lamp'])
    for y in (-.070, .050):
        k.box((.0400, .0500, .0080), .0030, 2, m=T(0, y, .1520), mat=s['trim'])


THINGS = {'bus': (bus,), 'gavel': (gavel,), 'parcel': (parcel,), 'gnome': (gnome,), 'wet': (wet,), 'sheep': (sheep,), 'bush': (bush,)}


def main():
    out = sys.argv[1]
    names = sys.argv[2:] or list(THINGS)
    sc = bl.reset()
    s = surfaces()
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
    build(k, out, int(os.environ.get('SIZE', 1024)), 'tricks', {'ink': 1.5, 'stamp': 1.2, 'window': .3, 'lamp': .8, 'hollow': .5, 'leaf0': .8})


if __name__ == '__main__':
    main()
