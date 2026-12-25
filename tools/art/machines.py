"""The Wardens: the dam's old service machines, still guarding it.

    python -I machines.py <out folder> <name|all> [preview.jpg]

Blender axes: machines face -Y, up is +Z. Each named node has a pivot; the game turns nodes
about their pivots. Legs are modelled once, hanging down from their joint, and copied in game.
The glowing parts are white here: the game colours them by mood (calm, curious, attacking).
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Matrix, Vector

import bl
from gltf_out import Out, geometry
from kit import Kit, bake, cloth, glow, join, lens, pack_maps, paint, unwrap


def T(x, y, z):
    return Matrix.Translation((x, y, z))


def R(deg, axis):
    return Matrix.Rotation(math.radians(deg), 4, axis)


def S(x, y, z):
    return Matrix.Diagonal((x, y, z, 1))


I = Matrix.Identity(4)


def surfaces(size=1.0):
    """size: how big the machine is, so chips and dirt keep their scale."""
    k = 1 / size
    return {
        'shell': paint('shell', '#c6cbc8', .42, .0, chips=.75, under='#3a3a38', under_metal=.6, under_rough=.55, edge=.010 * size ** .5,
                       grime=.75, bevel=.006, scale=3.2 * k, grime_dist=.10, streak=.35, dust=.35, vary=.18),
        'grey': paint('grey', '#737c80', .5, .1, chips=.7, under='#2f2f2e', edge=.008 * size ** .5, grime=.7, bevel=.005, scale=3.5 * k,
                      grime_dist=.10, streak=.3, dust=.3),
        'dark': paint('dark', '#2b2e31', .55, .5, chips=.5, under='#8a8780', edge=.005 * size ** .5, grime=.5, bevel=.004, scale=5 * k,
                      grime_dist=.08, dust=.25),
        'steel': paint('steel', '#8d8c88', .34, .95, chips=0, grime=.6, bevel=.003, scale=6 * k, grime_dist=.08, vary=.4),
        'rubber': paint('rubber', '#1b1b1b', .86, 0, chips=0, grime=.4, bevel=.004, scale=7 * k, dust=.4),
        'orange': paint('orange', '#d9641d', .48, 0, chips=.8, under='#35332f', edge=.008 * size ** .5, grime=.6, bevel=.004, scale=4 * k,
                        grime_dist=.08, streak=.25, dust=.25),
        'hazard': paint('hazard', '#d9871d', .5, 0, chips=.8, under='#35332f', edge=.008 * size ** .5, grime=.6, bevel=.004, scale=4 * k,
                        grime_dist=.08, stripes=('#1d1d1c', .085 * size ** .6, (.7, .1, .7))),
        'copper': paint('copper', '#a5603a', .38, .95, chips=0, grime=.7, bevel=.002, scale=8 * k, grime_dist=.05, vary=.4),
        'lens': lens('lens', '#0d1114', .05),
        'glow': glow('glow', '#ffffff'),
    }


def eye(k, s, m, r, node='body', hood=True):
    """A round camera eye looking along -Y."""
    q = m @ R(90, 'X')
    k.lathe([(r * 1.42, -r * .9), (r * 1.50, -r * .2), (r * 1.42, r * .35), (r * 1.18, r * .45), (r * 1.10, r * .15), (0, r * .10)], 28, m=q, mat=s['dark'], node=node)
    k.torus(r * 1.22, r * .11, 28, 8, m=q @ T(0, 0, r * .42), mat=s['steel'], node=node)
    k.ball(r * 1.06, 24, 6, m=q @ T(0, 0, -r * .42), cut=(32, 90), mat=s['glow'], node=node)
    k.torus(r * .52, r * .07, 20, 6, m=q @ T(0, 0, r * .52), mat=s['dark'], node=node)
    if hood:
        k.shell([(r * 1.62, -r * .8), (r * 1.68, r * .9)], r * .16, 128, 232, 10, m=q, mat=s['shell'], node=node)


# ---------------------------------------------------------------- the six machines

def skitter():
    """Small crawler: a lentil shell on four sharp legs. Leaps at ankles."""
    k, s = Kit(), surfaces(.35)
    dome = [(.205, .000), (.192, .040), (.150, .078), (.092, .102), (.030, .110)]
    k.node = 'body'
    k.lathe([(0, -.050), (.110, -.052), (.165, -.030), (.188, -.004), (.180, .030), (.142, .066), (.088, .088), (.028, .096), (0, .097)], 32, mat=s['dark'])
    for i, (a0, a1, mat) in enumerate(((-34, 34, 'shell'), (42, 128, 'shell'), (136, 224, 'orange'), (232, 318, 'shell'))):
        k.shell(dome, .012, a0, a1, 8, mat=s[mat])
    k.cyl(.030, .030, r2=.024, seg=20, m=T(0, 0, .112), mat=s['steel'])
    k.cyl(.012, .012, seg=12, m=T(0, 0, .130), mat=s['glow'])
    for a in (62, 85, 108, 252, 275, 298):
        m = R(a, 'Z') @ T(0, -.150, .070) @ R(-52, 'X')
        k.box((.030, .008, .012), .003, 1, m=m, mat=s['dark'])
    eye(k, s, T(0, -.196, .020), .046)
    for sx in (-1, 1):
        k.prism([(-.150, -.034), (-.235, -.044), (-.292, -.062), (-.300, -.074), (-.246, -.070), (-.150, -.060)], .012, .003, 1, m=T(.045 * sx, 0, 0) @ R(9 * sx, 'Z'), mat=s['steel'])
        k.tube([Vector((.060 * sx, .120, .070)), Vector((.085 * sx, .190, .150)), Vector((.105 * sx, .215, .235))], [.0052, .0036, .0020], 6, mat=s['dark'])
        k.ball(.008, 8, 6, m=T(.105 * sx, .215, .235), mat=s['glow'])
    for i in range(4):
        m = R(45 + 90 * i, 'Z')
        k.cyl(.034, .052, seg=18, m=m @ T(0, -.150, -.022), mat=s['steel'])
        k.tube([m @ Vector((0, -.06, -.050)), m @ Vector((.02, -.10, -.062)), m @ Vector((.02, -.145, -.040))], .007, 6, mat=s['copper'])
    k.node = 'leg_up'
    k.prism([(-.030, .024), (.026, .026), (.024, -.080), (.017, -.150), (-.016, -.152), (-.034, -.070)], .034, .006, 2, mat=s['shell'])
    k.cyl(.024, .046, seg=16, m=I, axis='X', mat=s['dark'])
    k.tube([Vector((0, .020, -.016)), Vector((0, .022, -.120))], [.008, .008], 8, mat=s['steel'])
    k.node = 'leg_lo'
    k.cyl(.021, .044, seg=16, axis='X', mat=s['dark'])
    k.box((.030, .026, .040), .006, 2, m=T(0, -.014, -.012), mat=s['orange'])
    k.prism([(-.020, .010), (.016, .010), (.014, -.080), (.004, -.225), (-.004, -.232), (-.010, -.150), (-.022, -.070)], .020, .004, 1, mat=s['steel'])
    pivots = {'body': (None, (0, 0, 0)), 'leg_up': (None, (0, 0, 0)), 'leg_lo': (None, (0, 0, 0))}
    return k, pivots, 1024, .10


def rotor(k, s, i, c, r, deep, blades=3, arm_from=None, body='body'):
    """A ducted fan. rotorN breaks off, bladeN spins."""
    k.node = f'rotor{i}'
    q = T(*c)
    k.lathe([(r, -deep / 2), (r * 1.09, -deep * .35), (r * 1.11, 0), (r * 1.06, deep * .42), (r * 1.01, deep / 2), (r * .97, deep * .30), (r * .97, -deep * .35)], 36, m=q, mat=s['shell'])
    k.shell([(r * 1.10, -deep * .20), (r * 1.125, 0), (r * 1.10, deep * .22)], deep * .10, 150, 210, 8, m=q, mat=s['orange'])
    for a in (0, 120, 240):
        k.box((r * 1.0, r * .055, deep * .22), .004, 1, m=q @ R(a + 30, 'Z') @ T(r * .5, 0, -deep * .30), mat=s['dark'])
    k.cyl(r * .20, deep * .62, r2=r * .15, seg=18, m=q @ T(0, 0, -deep * .10), mat=s['dark'])
    k.node = f'blade{i}'
    k.cyl(r * .13, deep * .34, r2=r * .07, seg=16, m=q @ T(0, 0, deep * .22), mat=s['steel'])
    for b in range(blades):
        m = q @ R(b * 360 / blades, 'Z') @ T(0, 0, deep * .16)
        secs = []
        for t in np.linspace(.10, .945, 6):
            w, tw = r * (.24 - .10 * t), math.radians(34 - 20 * t)
            ring = []
            for u, v in ((-.5, 0), (-.2, .10), (.2, .09), (.5, 0), (.2, -.03), (-.2, -.03)):
                ring.append(m @ Vector((t * r, u * w * math.cos(tw), v * w + u * w * math.sin(tw))))
            secs.append(ring)
        k.loft(secs, mat=s['rubber'])


def shrike():
    """Gun drone: a thin body between four fans, twin barrels under its chin."""
    k, s = Kit(), surfaces(.7)
    k.node = 'body'

    def hull(secs, mat, sharp=40):
        out = []
        for y, w, h, z, p in secs:
            ring = []
            for j in range(16):
                a = 2 * math.pi * j / 16
                c, q = math.cos(a), math.sin(a)
                ring.append(Vector((abs(c) ** p * math.copysign(w, c), y, z + abs(q) ** p * math.copysign(h, q))))
            out.append(ring)
        k.loft(out, mat=s[mat], sharp=sharp)
    hull([(-.36, .075, .060, .00, .8), (-.30, .115, .092, .00, .7), (-.10, .135, .112, .01, .6), (.16, .115, .100, .02, .6), (.38, .060, .060, .05, .7), (.52, .026, .034, .07, .8)], 'dark')
    # white back plates
    for y0, y1, w0, w1, mat in ((-.335, -.140, .110, .148, 'shell'), (-.125, .110, .150, .134, 'shell'), (.125, .330, .130, .086, 'shell')):
        secs = []
        for y in np.linspace(y0, y1, 4):
            t = (y - y0) / (y1 - y0)
            w = w0 + (w1 - w0) * t
            o = [Vector((math.sin(a) * w, y, .012 + math.cos(a) * w * .86)) for a in np.linspace(-1.55, 1.55, 11)]
            i_ = [Vector((math.sin(a) * (w - .016), y, .012 + math.cos(a) * (w - .016) * .86)) for a in np.linspace(1.55, -1.55, 11)]
            secs.append(o + i_)
        k.loft(secs, mat=s[mat], sharp=30)
    for y in (-.05, .00, .05):
        k.box((.090, .014, .012), .004, 1, m=T(0, y, .143), mat=s['dark'])
    k.box((.060, .150, .016), .005, 1, m=T(0, .215, .122) @ R(-9, 'X'), mat=s['orange'])
    k.prism([(.30, .09), (.52, .10), (.60, .30), (.52, .31), (.42, .16)], .012, .004, 1, mat=s['shell'])
    k.prism([(.44, .185), (.50, .19), (.575, .285), (.535, .29)], .016, .003, 1, mat=s['orange'])
    k.tube([Vector((0, .53, .07)), Vector((0, .74, .075))], [.010, .004], 6, mat=s['dark'])
    eye(k, s, T(0, -.372, .008), .062)
    for sx in (-1, 1):
        k.cyl(.013, .02, seg=12, m=T(.074 * sx, -.345, -.050) @ R(90, 'X'), mat=s['glow'])
        k.tube([Vector((.09 * sx, -.16, .02)), Vector((.30 * sx, -.26, .055)), Vector((.40 * sx, -.30, .06))], [.040, .030, .026], 8, flat=.62, up=(0, 0, 1), mat=s['shell'])
        k.tube([Vector((.09 * sx, .15, .03)), Vector((.28 * sx, .28, .085)), Vector((.37 * sx, .34, .10))], [.036, .028, .024], 8, flat=.62, up=(0, 0, 1), mat=s['shell'])
        k.tube([Vector((.10 * sx, -.13, .05)), Vector((.29 * sx, -.23, .085)), Vector((.40 * sx, -.28, .085))], .007, 6, mat=s['copper'])
        # landing claws
        k.tube([Vector((.07 * sx, .05, -.08)), Vector((.13 * sx, .07, -.22)), Vector((.10 * sx, .02, -.31))], [.013, .010, .006], 7, mat=s['steel'])
    k.node = 'gun'
    k.box((.086, .200, .078), .012, 2, m=T(0, -.060, -.135), mat=s['grey'])
    k.box((.100, .090, .096), .012, 2, m=T(0, .055, -.150), mat=s['dark'])
    k.cyl(.034, .05, seg=18, m=T(0, -.030, -.095), mat=s['steel'])
    for sx in (-1, 1):
        k.cyl(.0135, .400, seg=14, m=T(.021 * sx, -.330, -.138), axis='Y', mat=s['dark'])
        k.cyl(.0195, .150, seg=14, m=T(.021 * sx, -.230, -.138), axis='Y', mat=s['steel'])
        k.cyl(.0190, .045, seg=14, m=T(.021 * sx, -.520, -.138), axis='Y', mat=s['steel'])
    k.box((.078, .020, .044), .005, 1, m=T(0, -.330, -.138), mat=s['orange'])
    for i, c in enumerate(((-.55, -.36, .06), (.55, -.36, .06), (-.50, .40, .11), (.50, .40, .11))):
        rotor(k, s, i, c, .205, .085)
    pv = {'body': (None, (0, 0, 0)), 'gun': ('body', (0, -.03, -.095))}
    for i, c in enumerate(((-.55, -.36, .06), (.55, -.36, .06), (-.50, .40, .11), (.50, .40, .11))):
        pv[f'rotor{i}'] = ('body', c)
        pv[f'blade{i}'] = (f'rotor{i}', c)
    return k, pv, 1024, .2


def cinder():
    """Fire drone: two big fans carrying a tank of burning fuel."""
    k, s = Kit(), surfaces(.9)
    k.node = 'body'
    k.box((.34, .62, .20), .050, 3, m=T(0, .02, .22), taper=(.8, .86), mat=s['shell'])
    k.box((.40, .30, .13), .03, 2, m=T(0, .06, .18), mat=s['dark'])
    k.box((.20, .66, .05), .015, 2, m=T(0, .02, .325), mat=s['orange'])
    for y in (-.16, -.09, -.02, .05, .12):
        k.box((.13, .026, .022), .006, 1, m=T(0, y, .352), mat=s['dark'])
    k.box((.26, .22, .20), .05, 3, m=T(0, -.36, .14), mat=s['shell'])
    eye(k, s, T(0, -.470, .150), .070)
    for sx in (-1, 1):
        k.tube([Vector((.14 * sx, .02, .20)), Vector((.30 * sx, .02, .26)), Vector((.44 * sx, .02, .28))], [.075, .058, .050], 10, flat=.55, up=(0, 0, 1), mat=s['shell'])
        k.tube([Vector((.14 * sx, -.09, .16)), Vector((.34 * sx, -.07, .21)), Vector((.46 * sx, -.05, .24))], .016, 8, mat=s['steel'])
        k.tube([Vector((.10 * sx, .30, .22)), Vector((.13 * sx, .44, .30)), Vector((.13 * sx, .50, .42))], [.045, .042, .036], 12, mat=s['copper'])
        k.cyl(.028, .012, seg=16, m=T(.13 * sx, .503, .428) @ R(-12, 'X'), mat=s['glow'])
        # cradle round the tank
        k.tube([Vector((.17 * sx, -.18, .15)), Vector((.275 * sx, -.18, -.02)), Vector((.22 * sx, -.18, -.24)), Vector((.0, -.18, -.31))], .017, 8, mat=s['dark'])
        k.tube([Vector((.17 * sx, .24, .15)), Vector((.275 * sx, .24, -.02)), Vector((.22 * sx, .24, -.24)), Vector((.0, .24, -.31))], .017, 8, mat=s['dark'])
        k.tube([Vector((.22 * sx, -.26, -.25)), Vector((.22 * sx, .34, -.25))], .014, 8, mat=s['steel'])
        k.box((.05, .10, .10), .015, 2, m=T(.105 * sx, -.42, .03), mat=s['grey'])
    k.node = 'tank'
    k.lathe([(0, -.36), (.10, -.355), (.180, -.315), (.212, -.255), (.218, 0), (.212, .255), (.180, .315), (.10, .355), (0, .36)], 32, m=T(0, .03, -.05), axis='Y', mat=s['hazard'])
    for y in (-.20, .26):
        k.torus(.219, .013, 32, 8, m=T(0, y, -.05) @ R(90, 'X'), mat=s['steel'])
    for a in (60, 120, 240, 300, 0, 180):
        m = T(0, .03, -.05) @ R(a, 'Y') @ T(0, 0, .216)
        k.box((.044, .22, .016), .007, 2, m=m, mat=s['dark'])
        k.box((.022, .18, .020), .006, 1, m=m, mat=s['glow'])
    k.cyl(.05, .05, seg=18, m=T(0, .40, -.05), axis='Y', mat=s['steel'])
    k.torus(.045, .010, 20, 8, m=T(0, .43, -.05) @ R(90, 'X'), mat=s['orange'])
    k.node = 'nozzle'
    k.ball(.062, 18, 12, m=T(0, -.42, -.06), mat=s['dark'])
    k.cyl(.034, .22, seg=18, m=T(0, -.53, -.06), axis='Y', mat=s['steel'])
    k.lathe([(.030, -.09), (.040, -.085), (.062, .05), (.066, .06), (.056, .062), (.036, -.04)], 24, m=T(0, -.68, -.06) @ R(180, 'Z'), axis='Y', mat=s['dark'])
    for a in range(0, 360, 60):
        k.box((.008, .10, .016), .002, 1, m=T(0, -.68, -.06) @ R(a, 'Y') @ T(0, 0, .056), mat=s['steel'])
    k.cyl(.012, .02, seg=10, m=T(0, -.735, -.115), axis='Y', mat=s['glow'])
    k.tube([Vector((0, -.42, -.10)), Vector((0, -.58, -.12)), Vector((0, -.73, -.115))], .009, 6, mat=s['copper'])
    pv = {'body': (None, (0, 0, 0)), 'tank': ('body', (0, .03, -.05)), 'nozzle': ('body', (0, -.42, -.06))}
    for i, c in enumerate(((-.80, .02, .29), (.80, .02, .29))):
        rotor(k, s, i, c, .36, .14, 4)
        pv[f'rotor{i}'] = ('body', c)
        pv[f'blade{i}'] = (f'rotor{i}', c)
    return k, pv, 1024, .3


def wrecker():
    """Rolling charge: eight armour petals round a hot core. It opens before it blows."""
    k, s = Kit(), surfaces(1.0)
    r = .62
    k.node = 'core'
    k.ball(.44, 32, 18, mat=s['dark'])
    for a in range(0, 180, 30):
        k.torus(.445, .016, 40, 6, m=R(a, 'Z') @ R(90, 'X'), mat=s['copper'])
    for lat in (-52, -26, 0, 26, 52):
        n = max(5, int(14 * math.cos(math.radians(lat))))
        for i in range(n):
            m = R(360 * (i + .5 * (abs(lat) == 26)) / n + 15, 'Z') @ R(lat, 'X') @ T(0, -.438, 0)
            k.box((.075, .022, .075), .014, 2, m=m, mat=s['glow'])
    dirs = []
    idx = 0
    for up in (1, -1):
        for q in range(4):
            k.node = f'petal{idx}'
            a0, a1 = q * 90 + 4, q * 90 + 86
            prof = [(r * math.cos(math.radians(l)), up * r * math.sin(math.radians(l))) for l in (4, 14, 26, 38, 50, 62, 74)]
            k.shell(prof if up > 0 else prof[::-1], .055, a0, a1, 10, mat=s['shell' if (q + (up < 0)) % 2 else 'grey'])
            mid = (a0 + a1) / 2
            # ribs, a hazard band by the equator and a stud that bites the ground
            band = [(r * 1.012 * math.cos(math.radians(l)), up * r * 1.012 * math.sin(math.radians(l))) for l in (5, 9, 13)]
            k.shell(band if up > 0 else band[::-1], .02, a0 + 1, a1 - 1, 10, mat=s['hazard'])
            for da in (-24, 0, 24):
                ribs = []
                for l in np.linspace(20, 68, 7):
                    w = math.radians(l)
                    x = r * 1.02
                    p = Vector((math.sin(math.radians(mid + da)) * x * math.cos(w), -math.cos(math.radians(mid + da)) * x * math.cos(w), up * x * math.sin(w)))
                    ribs.append(p)
                k.ribbon(ribs, [p.normalized() for p in ribs], .042, .022, mat=s['dark'])
            for l, da in ((22, -34), (22, 34), (58, 0)):
                m = R(mid + da, 'Z') @ R(-up * l, 'X') @ T(0, -r * 1.0, 0) @ R(90, 'X')
                k.cyl(.034, .075, r2=.016, seg=10, m=m @ T(0, 0, .03), mat=s['steel'])
            d = R(mid, 'Z') @ R(-up * 36, 'X') @ Vector((0, -1, 0))
            dirs.append([round(d.x, 4), round(d.z, 4), round(-d.y, 4)])
            idx += 1
    k.node = 'ring'
    k.torus(.575, .040, 48, 10, mat=s['rubber'])
    for i in range(20):
        k.box((.070, .050, .095), .012, 1, m=R(i * 18, 'Z') @ T(0, -.600, 0), mat=s['rubber'])
    pv = {'core': (None, (0, 0, 0)), 'ring': ('core', (0, 0, 0))}
    for i in range(8):
        pv[f'petal{i}'] = ('core', (0, 0, 0))
    return k, pv, 1024, .3, {'petals': dirs, 'radius': r}


def leg(k, s, up, lo, w, claws=3, foot=.2, armour='shell'):
    """A walking leg in three parts: hangs down from its joint, knee armour forwards (-Y)."""
    k.node = 'leg_up'
    k.cyl(w * .62, w * 1.5, bevel=w * .08, seg=22, axis='X', mat=s['dark'])
    k.cyl(w * .36, w * 1.7, bevel=w * .05, seg=18, axis='X', mat=s['steel'])
    k.prism([(-w * .55, w * .42), (w * .50, w * .46), (w * .52, -up * .45), (w * .34, -up * .92), (-w * .36, -up * .94), (-w * .62, -up * .5)], w * .86, w * .14, 2, mat=s[armour])
    k.prism([(-w * .66, w * .10), (-w * .40, w * .20), (-w * .44, -up * .66), (-w * .56, -up * .70), (-w * .74, -up * .44)], w * .70, w * .08, 2, mat=s['orange'])
    for sx in (-1, 1):
        k.box((w * .10, w * .40, up * .36), w * .04, 1, m=T(w * .45 * sx, 0, -up * .42), mat=s['dark'])
        k.bolts([(w * .455 * sx, y * w, z * up) for y, z in ((-.26, -.10), (.30, -.10), (-.20, -.80), (.18, -.80))], (sx, 0, 0), w * .07, w * .05, 8, mat=s['steel'])
    k.tube([Vector((0, w * .62, -up * .06)), Vector((0, w * .70, -up * .55))], w * .17, 12, mat=s['dark'])
    k.tube([Vector((0, w * .70, -up * .50)), Vector((0, w * .52, -up * .98))], w * .10, 10, mat=s['steel'])
    k.node = 'leg_lo'
    k.cyl(w * .52, w * 1.22, bevel=w * .07, seg=20, axis='X', mat=s['dark'])
    k.ball(1, 20, 8, m=T(0, -w * .12, 0) @ R(90, 'X') @ S(w * .56, w * .66, w * .56), cut=(5, 90), mat=s['orange'])
    k.prism([(-w * .46, w * .10), (w * .38, w * .10), (w * .42, -lo * .30), (w * .20, -lo * .90), (-w * .20, -lo * .92), (-w * .34, -lo * .55), (-w * .54, -lo * .25)], w * .62, w * .11, 2, mat=s[armour])
    for sx in (-1, 1):
        k.tube([Vector((w * .34 * sx, w * .20, -lo * .14)), Vector((w * .30 * sx, w * .30, -lo * .52)), Vector((w * .18 * sx, w * .12, -lo * .94))], w * .085, 8, mat=s['copper' if sx > 0 else 'dark'])
    k.box((w * .68, w * .20, lo * .10), w * .04, 1, m=T(0, -w * .33, -lo * .60), mat=s['dark'])
    k.node = 'leg_ft'
    k.cyl(w * .30, w * .80, bevel=w * .05, seg=18, axis='X', mat=s['steel'])
    k.lathe([(0, -foot * .02), (foot * .44, 0), (foot * .52, foot * .08), (foot * .40, foot * .26), (foot * .20, foot * .42), (0, foot * .44)], 24, m=T(0, 0, -foot * .44), mat=s['dark'])
    for i in range(claws):
        m = R(i * 360 / claws, 'Z')
        k.prism([(-foot * .30, foot * .26), (-foot * .66, foot * .20), (-foot * 1.02, foot * .02), (-foot * 1.04, -foot * .01), (-foot * .60, -foot * .01), (-foot * .30, foot * .02)], foot * .30, foot * .05, 2, m=T(0, 0, -foot * .44) @ m, mat=s['steel'])


def mauler():
    """The pouncer: a ram-headed walker that jumps, then has to catch its breath."""
    k, s = Kit(), surfaces(1.7)
    k.node = 'body'
    hexa = lambda y, w, h, z, c=.32: [Vector((x * w, y, z + q * h)) for x, q in ((-1, -c), (-1, c), (-1 + c, 1), (1 - c, 1), (1, c), (1, -c), (1 - c, -1), (-1 + c, -1))]
    k.loft([hexa(-.62, .26, .22, .02), hexa(-.52, .37, .30, .02), hexa(-.10, .46, .36, .06), hexa(.34, .44, .34, .08), hexa(.64, .32, .25, .10), hexa(.72, .22, .17, .10)], mat=s['dark'], sharp=30)
    # armour
    k.loft([[p + Vector((0, 0, .02)) for p in q] for q in ([Vector((x, y, z)) for x, z in ((-.30, .34), (-.16, .44), (.16, .44), (.30, .34), (.26, .30), (-.26, .30))] for y in (-.50, -.40, .10, .16))], mat=s['shell'], sharp=30)
    k.loft([[Vector((x * w, y, z + dz)) for x, z in ((-.30, .36), (-.15, .455), (.15, .455), (.30, .36), (.24, .31), (-.24, .31))] for y, w, dz in ((.19, 1, 0.02), (.30, 1, .02), (.52, .82, -.02), (.60, .70, -.05))], mat=s['shell'], sharp=30)
    for sx in (-1, 1):
        k.prism([(-.46, -.12), (-.38, .20), (.02, .30), (.22, .26), (.24, -.10), (.02, -.18)], .06, .02, 2, m=T(.485 * sx, 0, .06) @ R(-9 * sx, 'Y'), mat=s['shell'])
        k.prism([(-.30, -.03), (-.26, .10), (-.06, .15), (-.06, -.05)], .07, .008, 1, m=T(.492 * sx, 0, .06) @ R(-9 * sx, 'Y'), mat=s['orange'])
        k.prism([(.28, -.10), (.28, .24), (.50, .22), (.62, .10), (.60, -.06)], .05, .018, 2, m=T(.425 * sx, 0, .08) @ R(8 * sx, 'Z'), mat=s['grey'])
        for i in range(4):
            k.box((.03, .030, .20), .008, 1, m=T(.462 * sx, .33 + i * .062, .15) @ R(18, 'X') @ R(8 * sx, 'Z'), mat=s['dark'])
        k.cyl(.17, .16, bevel=.02, seg=24, m=T(.40 * sx, -.42, -.06), axis='X', mat=s['steel'])
        k.cyl(.17, .16, bevel=.02, seg=24, m=T(.40 * sx, .46, -.02), axis='X', mat=s['steel'])
        k.tube([Vector((.20 * sx, .60, .30)), Vector((.24 * sx, .74, .44)), Vector((.22 * sx, .78, .62))], [.055, .052, .044], 12, mat=s['copper'])
    k.tube([Vector((-.30, -.52, -.16)), Vector((-.12, -.60, -.24)), Vector((.12, -.60, -.24)), Vector((.30, -.52, -.16))], .03, 8, mat=s['copper'])
    k.node = 'head'
    k.loft([hexa(-1.06, .17, .15, -.02), hexa(-1.00, .24, .21, -.01), hexa(-.78, .29, .25, .00), hexa(-.60, .24, .21, .02)], mat=s['shell'], sharp=30)
    k.box((.36, .22, .06), .02, 2, m=T(0, -.88, .245) @ R(-5, 'X'), mat=s['orange'])
    k.box((.12, .30, .05), .015, 2, m=T(0, -.80, .275) @ R(-4, 'X'), mat=s['dark'])
    eye(k, s, T(0, -1.085, .000), .110)
    for sx in (-1, 1):
        k.ball(.030, 14, 8, m=T(.155 * sx, -1.035, .125), mat=s['glow'])
        k.loft([[Vector((.27 * sx, -.78, -.06)) + Vector((.05 * math.cos(a), 0, .06 * math.sin(a))) for a in np.linspace(0, 2 * math.pi, 9)[:-1]],
                [Vector((.33 * sx, -1.02, -.10)) + Vector((.05 * math.cos(a), 0, .06 * math.sin(a))) for a in np.linspace(0, 2 * math.pi, 9)[:-1]],
                [Vector((.29 * sx, -1.26, -.12)) + Vector((.034 * math.cos(a), 0, .042 * math.sin(a))) for a in np.linspace(0, 2 * math.pi, 9)[:-1]],
                [Vector((.21 * sx, -1.43, -.09)) + Vector((.006 * math.cos(a), 0, .008 * math.sin(a))) for a in np.linspace(0, 2 * math.pi, 9)[:-1]]], mat=s['steel'])
        k.torus(.062, .018, 18, 8, m=T(.325 * sx, -.97, -.095) @ R(90, 'X'), mat=s['orange'])
    k.node = 'core'
    k.lathe([(0, -.05), (.17, -.05), (.19, -.02), (.19, .03), (.165, .05), (0, .05)], 28, m=T(0, .74, .10), axis='Y', mat=s['steel'])
    k.lathe([(0, .0), (.13, .0), (.10, .055), (0, .075)], 24, m=T(0, .78, .10), axis='Y', mat=s['glow'])
    for a in range(0, 180, 45):
        k.box((.30, .022, .022), .005, 1, m=T(0, .855, .10) @ R(a, 'Y'), mat=s['dark'])
    leg(k, s, .74, .92, .21, 3, .24)
    pv = {'body': (None, (0, 0, 0)), 'head': ('body', (0, -.60, .02)), 'core': ('body', (0, .74, .10)),
          'leg_up': (None, (0, 0, 0)), 'leg_lo': (None, (0, 0, 0)), 'leg_ft': (None, (0, 0, 0))}
    return k, pv, 2048, .5, {'hips': [[.49, -.06, .42], [-.49, -.06, .42], [.49, -.02, -.46], [-.49, -.02, -.46]], 'up': .74, 'lo': .92, 'foot': .106}


def bulwark():
    """The gate guard: a slow walking fort with a spinning gun. Its reactor hangs out at the back."""
    k, s = Kit(), surfaces(2.6)
    oct_ = lambda r, z, sx=1, sy=1: [Vector((math.sin(2 * math.pi * (i + .5) / 8) * r * sx, -math.cos(2 * math.pi * (i + .5) / 8) * r * sy, z)) for i in range(8)]
    k.node = 'body'
    k.loft([oct_(.55, -.52), oct_(.86, -.40), oct_(1.06, -.12), oct_(1.06, .12), oct_(.86, .30), oct_(.70, .36)], mat=s['dark'], sharp=30)
    for i in range(8):
        a = i * 45
        m = R(a, 'Z') @ T(0, -.995, 0)
        k.prism([(-.02, -.20), (-.10, -.14), (-.10, .14), (-.02, .20), (.03, .20), (.03, -.20)], .66, .025, 2, m=m, mat=s['shell' if i % 2 == 0 else 'grey'])
        if i % 2 == 0:
            k.box((.40, .03, .10), .012, 1, m=m @ T(0, -.105, -.02), mat=s['hazard'])
        else:
            k.cyl(.26, .20, bevel=.03, seg=26, m=m @ T(0, .06, -.16), axis='Y', mat=s['steel'])
    for a in (0, 90, 180, 270):
        k.tube([R(a, 'Z') @ Vector((-.22, -.80, -.36)), R(a, 'Z') @ Vector((0, -.94, -.44)), R(a, 'Z') @ Vector((.22, -.80, -.36))], .045, 8, mat=s['copper'])
    k.cyl(.62, .16, bevel=.02, seg=36, m=T(0, 0, .40), mat=s['steel'])
    k.node = 'turret'
    z0 = .48
    k.loft([oct_(.70, z0, 1.05), oct_(.86, z0 + .10, 1.05), oct_(.88, z0 + .46, 1.05), oct_(.72, z0 + .74, 1.02, .95), oct_(.46, z0 + .86, 1.0, .9)], mat=s['dark'], sharp=30)
    k.loft([[Vector((x, -.86 + dy, z)) for x, z in ((-.46, z0 + .10), (-.52, z0 + .34), (-.40, z0 + .62), (.40, z0 + .62), (.52, z0 + .34), (.46, z0 + .10))] for dy in (.12, .0, -.05)], mat=s['shell'], sharp=30)
    k.loft([[Vector((x * w, y, z0 + .80 + dz)) for x, dz in ((-.50, -.02), (-.40, .10), (.40, .10), (.50, -.02), (.42, -.08), (-.42, -.08))] for y, w in ((-.62, .84), (-.50, 1), (.30, 1), (.42, .9))], mat=s['shell'], sharp=30)
    k.box((.30, .70, .05), .015, 2, m=T(0, -.10, z0 + .92), mat=s['orange'])
    k.cyl(.17, .12, bevel=.02, seg=24, m=T(.0, .26, z0 + .92), mat=s['dark'])
    k.cyl(.10, .16, bevel=.03, seg=20, m=T(.0, .26, z0 + .98), mat=s['glow'])
    k.box((.66, .10, .15), .03, 2, m=T(0, -.905, z0 + .42), mat=s['dark'])
    k.box((.52, .06, .065), .02, 2, m=T(0, -.945, z0 + .42), mat=s['glow'])
    for sx in (-1, 1):
        k.box((.05, .05, .11), .01, 1, m=T(.18 * sx, -.965, z0 + .42), mat=s['steel'])
        k.prism([(-.42, .10), (-.34, .56), (.06, .66), (.32, .50), (.36, .12)], .08, .02, 2, m=T(.90 * sx, 0, z0), mat=s['shell'])
        k.cyl(.23, .22, bevel=.03, seg=26, m=T(.98 * sx, -.05, z0 + .36), axis='X', mat=s['steel'])
        k.tube([Vector((.40 * sx, .62, z0 + .70)), Vector((.46 * sx, .82, z0 + .98)), Vector((.44 * sx, .86, z0 + 1.30))], [.085, .080, .070], 14, mat=s['copper'])
        k.torus(.072, .016, 18, 8, m=T(.44 * sx, .86, z0 + 1.30), mat=s['dark'])
    k.node = 'gun'
    g = T(1.28, -.05, z0 + .36)
    k.box((.40, .86, .44), .07, 3, m=g @ T(0, -.06, 0), mat=s['shell'])
    k.box((.43, .30, .10), .02, 2, m=g @ T(0, -.02, .20), mat=s['orange'])
    k.box((.34, .44, .42), .05, 2, m=g @ T(0, .16, -.34), mat=s['grey'])
    k.box((.36, .10, .44), .02, 1, m=g @ T(0, .16, -.34), mat=s['hazard'])
    k.cyl(.20, .16, bevel=.02, seg=28, m=g @ T(0, -.54, 0), axis='Y', mat=s['dark'])
    k.tube([g @ Vector((.10, .28, -.40)), g @ Vector((.26, .02, -.32)), g @ Vector((.20, -.24, -.12))], .055, 8, flat=.5, mat=s['copper'])
    k.node = 'barrels'
    c = g @ Vector((0, -.60, 0))
    k.cyl(.055, 1.10, seg=14, m=T(c.x, c.y - .50, c.z), axis='Y', mat=s['dark'])
    for i in range(6):
        a = i * math.pi / 3
        p = T(c.x + math.cos(a) * .110, c.y - .58, c.z + math.sin(a) * .110)
        k.cyl(.033, 1.26, bevel=.004, seg=12, m=p, axis='Y', mat=s['steel'])
        k.cyl(.040, .10, bevel=.006, seg=12, m=p @ T(0, -.60, 0), axis='Y', mat=s['dark'])
    for y in (-.20, -.62, -1.02):
        k.lathe([(.06, -.03), (.160, -.03), (.172, -.02), (.172, .02), (.160, .03), (.06, .03)], 26, m=T(c.x, c.y + y, c.z), axis='Y', mat=s['dark' if y != -.62 else 'orange'])
    k.node = 'shield'
    m = T(-1.30, -.52, z0 + .20)
    k.box((.16, .56, .16), .03, 2, m=T(-1.18, -.24, z0 + .34), mat=s['steel'])
    k.prism([(-.44, -.72), (.36, -.86), (.44, -.60), (.44, .56), (.30, .78), (-.36, .74), (-.50, .52), (-.50, -.52)], .11, .03, 2, axis='Y', m=m @ R(10, 'Z'), mat=s['shell'])
    k.prism([(-.34, -.54), (.28, -.64), (.32, -.48), (.32, -.18), (-.38, -.12), (-.38, -.42)], .15, .02, 1, axis='Y', m=m @ R(10, 'Z') @ T(0, -.01, 0), mat=s['hazard'])
    k.prism([(-.32, .10), (.30, .06), (.30, .52), (.20, .62), (-.26, .60), (-.34, .46)], .145, .02, 1, axis='Y', m=m @ R(10, 'Z') @ T(0, -.005, 0), mat=s['grey'])
    k.bolts([m @ R(10, 'Z') @ Vector((x, -.06, z)) for x, z in ((-.42, -.60), (.36, -.70), (.36, .60), (-.42, .60), (-.44, 0), (.38, 0))], (0, -1, 0), .035, .03, 8, mat=s['steel'])
    for i, sx in enumerate((-1, 1)):
        k.node = f'pod{i}'
        q = T(.56 * sx, -.30, z0 + 1.02)
        k.cyl(.07, .16, seg=16, m=q @ T(0, 0, -.10), mat=s['steel'])
        k.box((.26, .36, .20), .04, 2, m=q @ T(0, 0, .06), mat=s['grey'])
        for x in (-.06, .06):
            for zz in (.02, .11):
                k.cyl(.034, .05, bevel=.006, seg=14, m=q @ T(x, -.185, zz), axis='Y', mat=s['dark'])
                k.cyl(.022, .012, bevel=.002, seg=12, m=q @ T(x, -.212, zz), axis='Y', mat=s['glow'])
        k.box((.28, .12, .06), .015, 1, m=q @ T(0, .06, .165), mat=s['orange'])
    k.node = 'reactor'
    k.lathe([(0, -.46), (.18, -.46), (.24, -.40), (.24, -.30), (.20, -.28), (.20, .28), (.24, .30), (.24, .40), (.18, .46), (0, .46)], 30, m=T(0, 1.05, z0 + .34), mat=s['dark'])
    k.cyl(.205, .50, bevel=.01, seg=30, m=T(0, 1.05, z0 + .34), mat=s['glow'])
    for i in range(7):
        a = math.radians(i * 40 - 30)
        k.tube([T(0, 1.05, z0 + .34) @ Vector((math.cos(a) * .27, math.sin(a) * .27, z)) for z in (-.38, 0, .38)], .024, 8, mat=s['steel'])
    for z in (-.36, .36):
        k.torus(.26, .034, 30, 8, m=T(0, 1.05, z0 + .34 + z), mat=s['orange'])
    k.box((.30, .26, .30), .04, 2, m=T(0, .84, z0 + .34), mat=s['grey'])
    leg(k, s, 1.02, 1.42, .36, 4, .42, 'shell')
    pv = {'body': (None, (0, 0, 0)), 'turret': ('body', (0, 0, z0)), 'gun': ('turret', (1.0, -.05, z0 + .36)),
          'barrels': ('gun', (1.28, -.65, z0 + .36)), 'shield': ('turret', (-1.0, -.20, z0 + .34)),
          'pod0': ('turret', (-.56, -.30, z0 + .92)), 'pod1': ('turret', (.56, -.30, z0 + .92)),
          'reactor': ('turret', (0, .84, z0 + .34)),
          'leg_up': (None, (0, 0, 0)), 'leg_lo': (None, (0, 0, 0)), 'leg_ft': (None, (0, 0, 0))}
    return k, pv, 2048, .8, {'hips': [[.76, -.16, .76], [-.76, -.16, .76], [.76, -.16, -.76], [-.76, -.16, -.76]], 'up': 1.02, 'lo': 1.42, 'foot': .185}


ALL = {'skitter': skitter, 'shrike': shrike, 'cinder': cinder, 'wrecker': wrecker, 'mauler': mauler, 'bulwark': bulwark}


def gl(v):
    return np.array([v[0], v[2], -v[1]], float)


def build(name, out):
    bl.reset()
    res = ALL[name]()
    k, pivots, size, ao, info = (*res, {})[:5]
    size = int(os.environ.get('SIZE', size))
    # Legs and other loose parts are shaded on their own, away from the body.
    shift = {}
    for i, n in enumerate(n for n, (p, _) in pivots.items() if p is None):
        shift[n] = Vector((i * 8.0, 0, 0))
    for ob in k.parts:
        if ob['node'] in shift:
            ob.data.transform(Matrix.Translation(shift[ob['node']]))
    ob, nodes = join(k.parts, name)
    unwrap(ob, .003 if size >= 1024 else .005, 62)
    maps = pack_maps(bake(ob, size, 6, ao_dist=ao, ao_samples=24, margin=6), .5)
    geo = geometry(ob)
    g = Out()
    mat = g.material(name, maps, quality=(84, 86, 78))
    ids, total = {}, 0
    for n, (parent, pv) in pivots.items():
        i = nodes.index(n)
        a = geo[i]
        a['position'] = a['position'] - gl(shift.get(n, (0, 0, 0))).astype(np.float32)
        at = gl(pv) - (gl(pivots[parent][1]) if parent else 0)
        total += len(a['index']) // 3
        ids[n] = g.node(n, ids[parent] if parent else None, translation=np.round(at, 5),
                        mesh=g.mesh(n, [g.prim(a, mat, gl(pv))]))
    os.makedirs(out, exist_ok=True)
    g.save(f'{out}/{name}.raw.glb')
    json.dump(info, open(f'{out}/{name}.json', 'w'))
    print(name, 'triangles', total, 'bytes', os.path.getsize(f'{out}/{name}.raw.glb'), flush=True)


def stand(k, info, at, spread, height, sc):
    """Preview only: poses legs with two-bone maths."""
    for ob in list(k.parts):
        n = ob['node']
        if not n.startswith('leg'):
            ob.matrix_world = at @ T(0, 0, height)
            continue
        ob.hide_render = True
        for h in info['hips']:
            hip = Vector((h[0], -h[2], h[1] + height))
            d = Vector((math.copysign(1, h[0]), math.copysign(1, -h[2]), 0)).normalized()
            foot = Vector((hip.x, hip.y, info['foot'])) + d * spread
            v = foot - hip
            u, l = info['up'], info['lo']
            L = min(v.length, u + l - .001)
            a = math.acos(max(-1, min(1, (u * u + L * L - l * l) / (2 * u * L))))
            ax = v.normalized().cross(d).normalized()
            knee = hip + (Matrix.Rotation(a, 3, ax) @ v.normalized()) * u
            if (Matrix.Rotation(-a, 3, ax) @ v.normalized()).z > (Matrix.Rotation(a, 3, ax) @ v.normalized()).z:
                knee = hip + (Matrix.Rotation(-a, 3, ax) @ v.normalized()) * u

            def frame(p, q):
                z = (p - q).normalized()
                y = -(d - z * d.dot(z)).normalized()
                x = y.cross(z)
                m = Matrix((x, y, z)).transposed().to_4x4()
                m.translation = p
                return m
            m = {'leg_up': frame(hip, knee), 'leg_lo': frame(knee, foot), 'leg_ft': T(*foot) @ Matrix.Rotation(math.atan2(d.x, -d.y), 4, 'Z')}[n]
            c = bpy.data.objects.new('c', ob.data)
            c.matrix_world = at @ m
            sc.collection.objects.link(c)


def preview(path, names):
    sc = bl.reset()
    x = 0
    place = {'skitter': (-3.3, .32, 1.0), 'shrike': (-2.2, 1.7, 1), 'cinder': (-.55, 1.9, 1), 'wrecker': (-1.55, .62, 1), 'mauler': (1.3, 1.30, 1), 'bulwark': (4.4, 1.95, 1)}
    for n in names:
        res = ALL[n]()
        k, pv, _, _, info = (*res, {})[:5]
        px, h, sc_ = place[n]
        at = T(px, -.8 if n in ('skitter', 'wrecker') else 0, 0) @ R(-24, 'Z')
        if n == 'skitter':
            info = {'hips': [[.106, -.02, .106], [-.106, -.02, .106], [.106, -.02, -.106], [-.106, -.02, -.106]], 'up': .15, 'lo': .235, 'foot': 0}
        if 'hips' in info:
            stand(k, info, at, {'skitter': .17, 'mauler': .42, 'bulwark': .55}[n], h if n != 'skitter' else .24, sc)
        else:
            for ob in k.parts:
                ob.matrix_world = at @ T(0, 0, h)
    bl.studio(sc)
    bl.camera(sc, (1.2, -14.6, 2.9), (1.2, 0, 1.62), 42)
    bl.render(sc, path, 1800, 800, 24)


if __name__ == '__main__':
    out, which = sys.argv[1], sys.argv[2]
    names = list(ALL) if which == 'all' else which.split(',')
    if len(sys.argv) > 3:
        preview(sys.argv[3], names)
    else:
        for n in names:
            build(n, out)
