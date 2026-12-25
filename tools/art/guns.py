"""The guns and every part that bolts onto them.

    python -I guns.py <out folder> [preview.jpg]

Blender axes: the muzzle points along +Y, up is +Z, the origin is the pistol grip. In the game
that is -Z forward and +Y up. Parts are separate nodes named <gun>_<part>; sockets.json says
where barrels, magazines, sights and muzzles go and where the two hands hold.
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
from kit import Kit, bake, cloth, glow, join, lens, pack_maps, paint, unwrap, xf


def T(x, y, z):
    return Matrix.Translation((x, y, z))


def R(deg, axis):
    return Matrix.Rotation(math.radians(deg), 4, axis)


def surfaces():
    return {
        'steel': paint('steel', '#3b3e42', .40, .85, chips=.75, under='#a9a49a', edge=.0022, grime=.45, bevel=.0012,
                       scale=22, grime_dist=.03, vary=.25),
        'black': paint('black', '#26272a', .50, .55, chips=.55, under='#8d8980', edge=.0018, grime=.4, bevel=.0012,
                       scale=24, grime_dist=.03),
        'bare': paint('bare', '#9a968d', .32, .95, chips=0, vary=.45, grime=.55, bevel=.001, scale=30, grime_dist=.03),
        'poly': paint('poly', '#2f302e', .68, 0, chips=.35, under='#6a675f', under_metal=0, edge=.002, grime=.5,
                      bevel=.0016, scale=20, grime_dist=.03, bump=.25, bump_scale=700),
        'wood': wood('wood', '#8a5226'),
        'wood2': wood('wood2', '#6d3d1c'),
        'olive': paint('olive', '#6c6a4c', .58, .1, chips=.7, under='#3e3d38', edge=.0025, grime=.5, bevel=.0015,
                       scale=18, grime_dist=.03),
        'sand': paint('sand', '#a08e6c', .60, .05, chips=.65, under='#44423c', edge=.0025, grime=.5, bevel=.0015,
                      scale=18, grime_dist=.03),
        'orange': paint('orange', '#dc6a20', .55, 0, chips=.5, under='#4b4a47', edge=.002, grime=.4, bevel=.001,
                        scale=24, grime_dist=.02),
        'red': paint('red', '#a5281d', .5, 0, chips=.2, grime=.4, bevel=.001, scale=24, grime_dist=.02),
        'brass': paint('brass', '#c39a45', .3, .95, chips=0, grime=.4, bevel=.0008, scale=30, grime_dist=.02),
        'cord': cloth('cord', '#4a4335', .9, weave=1, vary=.3),
        'glass': lens('glass', '#2b4f66', .05),
        'dot': glow('dot', '#ff5a26'),
    }


def wood(name, color):
    from kit import Nodes, finish, srgb
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    c0 = srgb(color)
    grain = n.noise(1, 6, .7, n.coord((95, 7, 95)), 1.2)
    ring = n.noise(1, 3, .5, n.coord((22, 2.4, 22)), 2.5)
    c = n.mix(n.ramp(grain, .32, .68), tuple(x * .42 for x in c0), c0)
    c = n.mix(n.math('MULTIPLY', n.ramp(ring, .45, .62), .55), c, tuple(min(1, x * 1.55) for x in c0))
    e = n.edge(.003)
    c = n.mix(n.math('MULTIPLY', e, .55), c, tuple(min(1, x * 2.0 + .03) for x in c0))
    g = n.math('MULTIPLY', n.ramp(n.ao(.03, 8), .95, .3), .6)
    c = n.mix(g, c, srgb('#1d150e'))
    b = n.new('Bump', Strength=.35, Distance=.0012, Height=grain)
    n.link(b.inputs['Normal'], n.new('Bevel', {'samples': 6}, Radius=.0018).outputs[0])
    return finish(m, c, n.lerp(n.ramp(ring, .3, .7), .42, .62), 0.0, b.outputs[0])


SOCKETS = {}


def barrel(k, s, gun, y, z, r, lens_, mat='black', flute=False):
    """Three barrel lengths per gun; each starts at the gun's barrel socket."""
    for name, L in lens_.items():
        k.node = f'{gun}_barrel_{name}'
        k.cyl(r, L, r2=r * .94, bevel=.0008, seg=18, m=T(0, y + L / 2, z), axis='Y', mat=s[mat])
        if name == 'precision':
            for i in range(6):
                a = i * math.pi / 3
                k.box((.0022, L * .62, .0022), .0006, 1, m=T(math.cos(a) * r * .98, y + L * .46, z + math.sin(a) * r * .98), mat=s['bare'])
        elif name == 'compact':
            k.cyl(r * 1.35, L * .5, bevel=.001, seg=18, m=T(0, y + L * .3, z), axis='Y', mat=s[mat])
        k.cyl(r * 1.12, .012, bevel=.001, seg=18, m=T(0, y + L - .008, z), axis='Y', mat=s['bare'])


def rail(k, s, y0, y1, z, w=.021):
    n = int((y1 - y0) / .010)
    k.box((w * .8, y1 - y0, .005), .0008, 1, m=T(0, (y0 + y1) / 2, z), mat=s['black'])
    for i in range(n):
        k.box((w, .0056, .0042), .0008, 1, m=T(0, y0 + (i + .5) * (y1 - y0) / n, z + .0042), mat=s['black'])


def grip(k, s, mat, y=0, z=0, lean=14, h=.105):
    m = T(0, y, z) @ R(lean, 'X')
    k.prism([(-.020, .004), (.026, .004), (.022, -.020), (.0185, -.045), (.021, -.075), (.019, -h), (-.026, -h - .004),
             (-.029, -.080), (-.026, -.040), (-.030, -.012)], .030, .006, 2, m=m, mat=s[mat])
    for i in range(5):
        k.box((.0315, .034, .0025), .0008, 1, m=m @ T(0, -.004, -.030 - i * .013), mat=s['black'])


def guard(k, s, y, z):
    k.ribbon([Vector((0, y - .034, z)), Vector((0, y - .034, z - .026)), Vector((0, y - .024, z - .036)), Vector((0, y + .018, z - .036)),
              Vector((0, y + .030, z - .026)), Vector((0, y + .032, z))],
             [Vector((0, -1, 0)), Vector((0, -1, 0)), Vector((0, -.5, -1)), Vector((0, .5, -1)), Vector((0, 1, 0)), Vector((0, 1, 0))],
             .010, .0025, mat=s['steel'])
    k.tube([Vector((0, y + .004, z + .002)), Vector((0, y - .002, z - .012)), Vector((0, y + .003, z - .025))], [.0035, .003, .002], 6, mat=s['bare'])


def carbine(k, s):
    g = 'carbine74'
    k.node = f'{g}_body'
    k.prism([(-.085, .000), (.040, -.004), (.052, -.012), (.118, -.012), (.126, .000), (.205, .004), (.214, .046), (-.082, .046), (-.092, .036)], .034, .0025, 2, mat=s['steel'])
    # dust cover, ribbed
    prof = [Vector((math.sin(a) * .0168, 0, math.cos(a) * .0150)) for a in np.linspace(-1.75, 1.75, 11)]
    k.loft([[p + Vector((0, y, .049)) for p in prof] for y in (-.080, -.076, .150, .156)], mat=s['steel'])
    for y in (-.05, -.015, .02, .055, .09):
        k.loft([[p * q + Vector((0, y + d, .0492)) for p in prof] for q, d in ((1.0, -.005), (1.065, -.002), (1.065, .002), (1.0, .005))], mat=s['steel'])
    k.box((.004, .070, .017), .0015, 1, m=T(.0165, .060, .044), mat=s['bare'])            # bolt in the port
    k.box((.0025, .150, .010), .001, 1, m=T(.0182, .010, .030), mat=s['black'])           # selector
    k.box((.0030, .018, .018), .001, 1, m=T(.0184, -.055, .026), mat=s['black'])
    k.bolts([(.0172, -.070, .012), (.0172, .196, .018), (.0172, .196, .034), (.0172, .030, .004)], (1, 0, 0), .0036, .003, 8, mat=s['bare'])
    k.bolts([(-.0172, -.070, .012), (-.0172, .196, .018), (-.0172, .196, .034), (-.0172, .030, .004), (-.0172, .085, .030)], (-1, 0, 0), .0036, .003, 8, mat=s['bare'])
    k.box((.0026, .110, .004), .0008, 1, m=T(-.0172, .06, .040), mat=s['black'])
    grip(k, s, 'poly', -.022, .002, 13)
    guard(k, s, .022, -.006)
    # stock
    k.prism([(-.084, .040), (-.084, -.002), (-.135, -.016), (-.300, -.066), (-.322, -.064), (-.322, .034), (-.300, .040), (-.160, .042)], .034, .009, 3, mat=s['wood'])
    k.box((.036, .010, .104), .004, 2, m=T(0, -.327, -.014), mat=s['poly'])
    k.box((.040, .030, .070), .004, 1, m=T(0, -.250, -.006) @ R(4, 'X'), mat=s['cord'])
    k.torus(.012, .0022, 14, 6, m=T(0, -.285, -.062) @ R(90, 'Y'), mat=s['bare'])
    # furniture
    k.prism([(.212, .000), (.232, -.006), (.395, -.002), (.404, .008), (.404, .034), (.212, .036)], .046, .010, 3, mat=s['wood'])
    for y in (.262, .300, .338):
        k.box((.0475, .020, .006), .0025, 1, m=T(0, y, .020), mat=s['poly'])
    k.lathe([(0, -.082), (.0165, -.082), (.0195, -.070), (.0195, .070), (.0165, .082), (0, .082)], 18, m=T(0, .312, .062), axis='Y', mat=s['wood'])
    k.cyl(.0105, .270, bevel=.001, seg=16, m=T(0, .330, .062), axis='Y', mat=s['steel'])
    k.box((.030, .020, .062), .003, 1, m=T(0, .218, .044), mat=s['steel'])                # rear sight base
    k.box((.022, .046, .006), .0015, 1, m=T(0, .222, .080) @ R(4, 'X'), mat=s['black'])
    k.box((.024, .024, .058), .004, 2, m=T(0, .462, .044), mat=s['steel'])                # gas block
    k.box((.050, .030, .012), .003, 1, m=T(0, .404, .018), mat=s['steel'])
    k.prism([(.448, .070), (.476, .070), (.470, .104), (.454, .104)], .008, .0015, 1, mat=s['steel'])
    k.box((.0022, .0022, .020), .0004, 1, m=T(0, .462, .110), mat=s['bare'])
    for sx in (-1, 1):
        k.box((.0025, .012, .020), .001, 1, m=T(.0085 * sx, .462, .110), mat=s['steel'])
    k.cyl(.0088, .270, seg=16, bevel=.0005, m=T(0, .345, .021), axis='Y', mat=s['black'])
    k.box((.048, .018, .037), .009, 2, m=T(0, .385, .016), mat=s['orange'])
    rail(k, s, -.055, .125, .0675)
    k.node = f'{g}_bolt'
    k.cyl(.0042, .026, bevel=.001, seg=12, m=T(.029, .078, .044), axis='X', mat=s['bare'])
    k.ball(.0062, 12, 8, m=T(.043, .078, .044), mat=s['bare'])
    mags(k, s, g, (.0245, .062), .083, -.004, curve=.55, mat='black')
    barrel(k, s, g, .470, .021, .0084, {'compact': .06, 'standard': .15, 'precision': .27})
    SOCKETS[g] = dict(barrel=[0, .470, .021], lengths={'compact': .06, 'standard': .15, 'precision': .27}, mag=[0, .083, -.004],
                      optic=[0, .035, .0735], eject=[.022, .055, .046], left=[0, .300, -.002], right=[0, -.012, -.045],
                      stock=[0, -.327, .0], bolt=.075)


def mags(k, s, g, size, y, z, curve=0.0, mat='black', drum=True):
    """Three magazines: short, long and drum. They hang from the magazine socket."""
    w, d = size
    for name, h in (('mag20', .100), ('mag30', .175)):
        k.node = f'{g}_{name}'
        secs = []
        n = 9
        for i in range(n):
            t = i / (n - 1)
            a = curve * t * (h / .175)
            cy = y + (math.sin(a) * h * .55 if curve else 0) * t * 1.35
            cz = z + .012 - (h + .012) * t
            q = R(math.degrees(a), 'X')
            ring = []
            for x_, y_ in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                for dx, dy in (((0, .82), (.18, 1)) if x_ == y_ else ((.18, 1), (0, .82))):
                    ring.append(T(0, cy, cz) @ q @ Vector((x_ * (w / 2) * (1 - dx * .6), y_ * d / 2 * dy, 0)))
            # This way round, or it is inside out.
            secs.append(ring[::-1])
        k.loft(secs, mat=s[mat])
        for i in (2, 4, 6):
            t = i / (n - 1)
            k.loft([[c + (p - c) * 1.05 for p in secs[i]] if q else secs[i] for q in (1,) for c in [sum(secs[i], Vector()) / len(secs[i])]] +
                   [[c + (p - c) * 1.05 + Vector((0, 0, -.006)) for p in secs[i]] for c in [sum(secs[i], Vector()) / len(secs[i])]], mat=s[mat])
        c = sum(secs[-1], Vector()) / len(secs[-1])
        k.box((w * 1.16, d * 1.10, .010), .002, 1, m=T(*c) @ R(math.degrees(curve * h / .175), 'X'), mat=s['orange' if name == 'mag20' else 'black'])
    k.node = f'{g}_drum45'
    k.box((w * .96, d * .92, .075), .003, 1, m=T(0, y, z - .022), mat=s[mat])
    k.lathe([(0, -.032), (.046, -.032), (.058, -.026), (.061, -.018), (.061, .018), (.058, .026), (.046, .032), (0, .032)], 28, m=T(0, y + .004, z - .098), axis='Y', mat=s[mat])
    for a in range(0, 360, 45):
        k.box((.010, .067, .006), .002, 1, m=T(0, y + .004, z - .098) @ R(a, 'Y') @ T(0, 0, .058), mat=s[mat])
    k.cyl(.012, .070, seg=16, m=T(0, y + .004, z - .098), axis='Y', mat=s['orange'])


def vesper(k, s):
    g = 'vesper9'
    k.node = f'{g}_body'
    k.prism([(-.072, .004), (.034, -.004), (.056, -.010), (.120, -.010), (.128, .004), (.186, .008), (.196, .020), (.196, .062), (.182, .070), (-.060, .070), (-.072, .058)], .038, .005, 2, mat=s['sand'])
    k.box((.0395, .150, .006), .001, 1, m=T(0, .050, .046), mat=s['black'])
    k.box((.030, .230, .010), .003, 1, m=T(0, .060, .071), mat=s['steel'])
    k.box((.004, .058, .018), .0015, 1, m=T(.0185, .072, .034), mat=s['bare'])
    k.prism([(.060, -.004), (.112, -.004), (.108, -.052), (.064, -.052)], .032, .004, 2, mat=s['sand'])
    k.bolts([(.0192, -.052, .020), (.0192, .164, .030), (.0192, .130, .012), (.0192, .010, .012)], (1, 0, 0), .0034, .003, 6, mat=s['black'])
    k.bolts([(-.0192, -.052, .020), (-.0192, .164, .030), (-.0192, .130, .012), (-.0192, .010, .012)], (-1, 0, 0), .0034, .003, 6, mat=s['black'])
    k.box((.0025, .020, .008), .001, 1, m=T(-.0200, .006, .024) @ R(25, 'X'), mat=s['orange'])
    k.box((.0025, .056, .012), .001, 1, m=T(-.0200, .080, .024), mat=s['orange'])
    grip(k, s, 'poly', -.018, .000, 10, .098)
    guard(k, s, .024, -.006)
    # shroud with cooling holes
    k.lathe([(.013, -.074), (.0215, -.074), (.0225, -.070), (.0225, .068), (.0205, .074), (.013, .074)], 24, m=T(0, .262, .034), axis='Y', mat=s['steel'])
    for i in range(5):
        for a in range(0, 360, 60):
            m = T(0, .206 + i * .026, .034) @ R(a + (30 if i % 2 else 0), 'Y') @ T(0, 0, .0222)
            k.cyl(.0062, .0016, bevel=.0004, seg=10, m=m, mat=s['poly'])
    k.box((.024, .040, .032), .006, 2, m=T(0, .226, .002), mat=s['poly'])
    k.prism([(.212, -.010), (.240, -.010), (.236, -.070), (.218, -.070)], .026, .006, 2, mat=s['poly'])
    # folding wire stock
    for sx in (-1, 1):
        k.tube([Vector((.014 * sx, -.066, .052)), Vector((.014 * sx, -.180, .050)), Vector((.013 * sx, -.268, .040))], .0046, 8, mat=s['steel'])
        k.tube([Vector((.013 * sx, -.266, .040)), Vector((.012 * sx, -.274, -.020)), Vector((.011 * sx, -.262, -.052))], .0046, 8, mat=s['steel'])
    k.box((.036, .014, .108), .005, 2, m=T(0, -.274, -.006) @ R(4, 'X'), mat=s['poly'])
    k.box((.034, .022, .030), .004, 1, m=T(0, -.070, .044), mat=s['steel'])
    k.prism([(-.040, .072), (-.026, .072), (-.028, .092), (-.036, .092)], .018, .0015, 1, mat=s['black'])
    k.prism([(.162, .072), (.180, .072), (.172, .094), (.166, .094)], .006, .001, 1, mat=s['black'])
    rail(k, s, -.015, .135, .0785)
    k.node = f'{g}_bolt'
    k.cyl(.0050, .020, bevel=.001, seg=12, m=T(-.027, .110, .056), axis='X', mat=s['bare'])
    mags(k, s, g, (.021, .034), .086, -.050, curve=0.0, mat='steel')
    barrel(k, s, g, .336, .034, .0088, {'compact': .02, 'standard': .07, 'precision': .15})
    SOCKETS[g] = dict(barrel=[0, .336, .034], lengths={'compact': .02, 'standard': .07, 'precision': .15}, mag=[0, .086, -.050],
                      optic=[0, .060, .0845], eject=[.022, .070, .036], left=[0, .226, -.030], right=[0, -.010, -.044],
                      stock=[0, -.274, .0], bolt=.060)


def longhand(k, s):
    g = 'ferro308'
    k.node = f'{g}_body'
    k.prism([(-.095, .000), (.040, -.004), (.052, -.014), (.134, -.014), (.142, .000), (.226, .004), (.236, .016), (.236, .058), (.226, .066), (-.082, .066), (-.098, .050)], .040, .004, 2, mat=s['olive'])
    k.box((.034, .320, .012), .003, 1, m=T(0, .070, .068), mat=s['steel'])
    k.box((.004, .086, .020), .0015, 1, m=T(.0196, .088, .044), mat=s['bare'])
    k.box((.0415, .020, .058), .003, 1, m=T(0, .160, .030), mat=s['olive'])
    k.bolts([(.0204, -.078, .022), (.0204, .190, .020), (.0204, .190, .048), (.0204, .034, .010)], (1, 0, 0), .004, .003, 6, mat=s['black'])
    k.bolts([(-.0204, -.078, .022), (-.0204, .190, .020), (-.0204, .190, .048), (-.0204, .034, .010), (-.0204, .100, .034)], (-1, 0, 0), .004, .003, 6, mat=s['black'])
    k.box((.0025, .024, .008), .001, 1, m=T(-.0212, .008, .028) @ R(-20, 'X'), mat=s['orange'])
    grip(k, s, 'poly', -.022, .000, 15, .108)
    guard(k, s, .024, -.006)
    # eight-sided handguard with slots
    n = 8
    ring = lambda r, y: [Vector((math.sin(2 * math.pi * (i + .5) / n) * r, y, .036 + math.cos(2 * math.pi * (i + .5) / n) * r)) for i in range(n)]
    k.loft([ring(.024, .232), ring(.0275, .238), ring(.0275, .536), ring(.0235, .544)], mat=s['olive'], sharp=30)
    for i in range(7):
        for a in (-90, 90, -45, 45, 180):
            k.box((.009, .026, .003), .0012, 1, m=T(0, .262 + i * .040, .036) @ R(a, 'Y') @ T(0, 0, .0252), mat=s['poly'])
    rail(k, s, -.075, .520, .0745, .020)
    # chassis stock with cheek rest
    k.prism([(-.094, .058), (-.094, .022), (-.150, .010), (-.235, -.010), (-.262, -.066), (-.330, -.074), (-.330, .058), (-.300, .062)], .030, .005, 2, mat=s['olive'])
    k.prism([(-.150, .040), (-.236, .030), (-.250, -.006), (-.170, .010)], .032, .002, 1, mat=s['poly'])
    k.box((.036, .130, .018), .007, 2, m=T(0, -.215, .068), mat=s['cord'])
    k.box((.038, .016, .138), .006, 2, m=T(0, -.336, -.008), mat=s['poly'])
    k.cyl(.007, .030, seg=12, m=T(0, -.262, .058), mat=s['bare'])
    # folded bipod
    for sx in (-1, 1):
        k.tube([Vector((.014 * sx, .510, .004)), Vector((.018 * sx, .380, .000)), Vector((.017 * sx, .330, -.002))], [.0052, .0048, .0042], 8, mat=s['steel'])
        k.box((.010, .026, .010), .003, 1, m=T(.017 * sx, .322, -.002), mat=s['poly'])
    k.box((.044, .024, .020), .004, 1, m=T(0, .516, .006), mat=s['steel'])
    k.box((.057, .014, .060), .010, 2, m=T(0, .486, .036), mat=s['orange'])
    k.node = f'{g}_bolt'
    k.cyl(.0046, .030, bevel=.001, seg=12, m=T(.032, .108, .050), axis='X', mat=s['bare'])
    k.ball(.0088, 14, 8, m=T(.050, .108, .046), mat=s['bare'])
    mags(k, s, g, (.027, .076), .096, -.008, curve=.12, mat='steel')
    barrel(k, s, g, .540, .036, .0104, {'compact': .08, 'standard': .18, 'precision': .30})
    SOCKETS[g] = dict(barrel=[0, .540, .036], lengths={'compact': .08, 'standard': .18, 'precision': .30}, mag=[0, .096, -.008],
                      optic=[0, .055, .0805], eject=[.024, .088, .048], left=[0, .345, .004], right=[0, -.012, -.046],
                      stock=[0, -.336, -.008], bolt=.080)


def knocker(k, s):
    g = 'kestrel12'
    k.node = f'{g}_body'
    k.prism([(-.080, .006), (.030, -.006), (.150, -.010), (.166, .000), (.168, .054), (.150, .066), (-.040, .064), (-.080, .046)], .042, .007, 3, mat=s['steel'])
    k.box((.004, .074, .024), .002, 1, m=T(.0204, .084, .040), mat=s['bare'])
    k.box((.024, .080, .006), .002, 1, m=T(0, .100, -.0085), mat=s['black'])
    k.bolts([(.0214, -.020, .016), (.0214, .130, .008), (.0214, .040, .004)], (1, 0, 0), .004, .003, 8, mat=s['bare'])
    k.bolts([(-.0214, -.020, .016), (-.0214, .130, .008), (-.0214, .040, .004)], (-1, 0, 0), .004, .003, 8, mat=s['bare'])
    guard(k, s, .024, -.006)
    # wooden stock with its grip in one piece
    k.prism([(-.072, .050), (-.066, .002), (-.040, -.006), (-.030, -.060), (-.040, -.104), (-.078, -.108), (-.088, -.060), (-.118, -.024),
             (-.300, -.078), (-.318, -.074), (-.318, .034), (-.296, .040), (-.150, .032)], .036, .011, 3, mat=s['wood2'])
    k.box((.038, .014, .114), .005, 2, m=T(0, -.324, -.020), mat=s['poly'])
    for i in range(5):
        k.box((.0375, .030, .0024), .0008, 1, m=T(0, -.058, -.040 - i * .012), mat=s['poly'])
    k.box((.042, .050, .078), .006, 1, m=T(0, -.235, -.014) @ R(12, 'X'), mat=s['cord'])
    for i in range(4):
        k.cyl(.0098, .052, bevel=.002, seg=12, m=T(-.029, -.258 + i * .0215, -.018 - i * .0048 + .012) @ R(12, 'X'), mat=s['red'])
        k.cyl(.0101, .012, bevel=.001, seg=12, m=T(-.029, -.258 + i * .0215, -.044 - i * .0048 + .014) @ R(12, 'X'), mat=s['brass'])
    # heat shield over the barrel
    prof = [Vector((math.sin(a) * .0190, 0, math.cos(a) * .0190)) for a in np.linspace(-1.9, 1.9, 13)]
    k.loft([[p + Vector((0, y, .040)) for p in prof] for y in (.166, .440)], closed=False, cap=False, mat=s['black'])
    for i in range(7):
        for a in (-58, 0, 58):
            k.box((.0070, .022, .002), .001, 1, m=T(0, .196 + i * .036, .040) @ R(a, 'Y') @ T(0, 0, .0188), mat=s['poly'])
    k.cyl(.0130, .300, bevel=.0005, seg=18, m=T(0, .310, .040), axis='Y', mat=s['steel'])
    k.box((.034, .016, .058), .006, 2, m=T(0, .452, .026), mat=s['steel'])
    k.box((.006, .010, .012), .0015, 1, m=T(0, .452, .064), mat=s['brass'])
    rail(k, s, -.025, .120, .0695)
    k.node = f'{g}_bolt'     # the pump
    k.lathe([(.0140, -.074), (.0250, -.074), (.0285, -.066), (.0285, .062), (.0255, .074), (.0140, .074)], 22, m=T(0, .330, .010), axis='Y', mat=s['wood2'])
    for i in range(7):
        k.torus(.0284, .0016, 22, 5, m=T(0, .282 + i * .016, .010) @ R(90, 'X'), mat=s['poly'])
    for name, L in (('mag20', .10), ('mag30', .20)):
        k.node = f'{g}_{name}'
        k.cyl(.0128, .230 + L * .8, bevel=.002, seg=18, m=T(0, .165 + (.230 + L * .8) / 2, .010), axis='Y', mat=s['black'])
        k.cyl(.0145, .022, bevel=.004, seg=18, m=T(0, .165 + .230 + L * .8, .010), axis='Y', mat=s['orange' if L < .15 else 'bare'])
    k.node = f'{g}_drum45'
    k.cyl(.0128, .240, bevel=.002, seg=18, m=T(0, .285, .010), axis='Y', mat=s['black'])
    k.lathe([(0, -.036), (.052, -.036), (.064, -.028), (.064, .028), (.052, .036), (0, .036)], 26, m=T(0, .098, -.070), axis='Y', mat=s['black'])
    for i in range(8):
        k.cyl(.0105, .076, bevel=.001, seg=10, m=T(0, .098, -.070) @ R(i * 45, 'Y') @ T(0, 0, .046), axis='Y', mat=s['red'])
    barrel(k, s, g, .455, .040, .0130, {'compact': .02, 'standard': .10, 'precision': .20}, mat='steel')
    SOCKETS[g] = dict(barrel=[0, .455, .040], lengths={'compact': .02, 'standard': .10, 'precision': .20}, mag=[0, .098, -.010],
                      optic=[0, .045, .0755], eject=[.024, .080, .042], left=[0, .330, -.014], right=[0, -.055, -.040],
                      stock=[0, -.324, -.02], bolt=.085, pump=True)


def extras(k, s):
    """Sights and muzzles sit on their own origin."""
    k.node = 'optic_iron'
    k.box((.020, .016, .005), .001, 1, m=T(0, -.060, .002), mat=s['black'])
    for sx in (-1, 1):
        k.box((.0035, .006, .018), .0012, 1, m=T(.0070 * sx, -.060, .013), mat=s['black'])
    k.box((.012, .006, .0045), .001, 1, m=T(0, -.060, .0055), mat=s['orange'])
    k.node = 'optic_holo'
    k.box((.030, .064, .012), .003, 2, m=T(0, 0, .007), mat=s['black'])
    k.box((.034, .018, .014), .003, 1, m=T(0, -.020, .012), mat=s['black'])
    for sx in (-1, 1):
        k.box((.0045, .044, .036), .002, 1, m=T(.0165 * sx, .004, .029), mat=s['black'])
        k.box((.0065, .012, .010), .002, 1, m=T(.0190 * sx, -.016, .014), mat=s['orange'])
    k.box((.0375, .046, .0045), .002, 1, m=T(0, .004, .0480), mat=s['black'])
    k.box((.0285, .0015, .0330), .0004, 1, m=T(0, .008, .0300) @ R(-10, 'X'), mat=s['glass'])
    k.torus(.0042, .0006, 16, 5, m=T(0, .0062, .0310) @ R(80, 'X'), mat=s['dot'])
    k.ball(.0010, 8, 6, m=T(0, .0062, .0310), mat=s['dot'])
    k.node = 'optic_scope4x'
    z = .032
    k.lathe([(.0150, -.106), (.0185, -.106), (.0190, -.098), (.0190, -.070), (.0128, -.048), (.0128, .044), (.0200, .076), (.0215, .082), (.0215, .118), (.0175, .119)], 26, m=T(0, .010, z), axis='Y', mat=s['black'])
    k.cyl(.0168, .003, bevel=.0008, seg=22, m=T(0, .010 - .100, z), axis='Y', mat=s['glass'])
    k.cyl(.0195, .003, bevel=.0008, seg=22, m=T(0, .010 + .112, z), axis='Y', mat=s['glass'])
    k.box((.022, .024, .022), .005, 2, m=T(0, .008, z), mat=s['black'])
    k.cyl(.0085, .016, bevel=.002, seg=16, m=T(0, .008, z + .018), mat=s['bare'])
    k.cyl(.0085, .016, bevel=.002, seg=16, m=T(.018, .008, z), axis='X', mat=s['bare'])
    k.torus(.0195, .0022, 24, 6, m=T(0, -.074, z) @ R(90, 'X'), mat=s['orange'])
    for y in (-.030, .040):
        k.torus(.0140, .0040, 20, 8, m=T(0, y, z) @ R(90, 'X'), mat=s['steel'])
        k.box((.018, .014, .020), .003, 1, m=T(0, y, .010), mat=s['steel'])
        k.box((.030, .010, .008), .002, 1, m=T(0, y, .004), mat=s['steel'])
    k.node = 'muzzle_flash'
    k.cyl(.0125, .018, seg=16, bevel=.0015, m=T(0, .006, 0), axis='Y', mat=s['steel'])
    for i in range(4):
        k.box((.0072, .046, .0048), .0014, 1, m=T(0, .036, 0) @ R(45 + i * 90, 'Y') @ T(0, 0, .0102), mat=s['steel'])
    k.cyl(.0060, .044, seg=12, bevel=.0004, m=T(0, .032, 0), axis='Y', mat=s['poly'])
    k.node = 'muzzle_comp'
    k.prism([(-.006, -.014), (.066, -.016), (.072, -.010), (.072, .012), (.066, .016), (-.006, .014)], .030, .003, 2, mat=s['steel'])
    for i in range(3):
        k.box((.0315, .008, .014), .002, 1, m=T(0, .014 + i * .018, .001), mat=s['poly'])
    k.cyl(.0062, .004, seg=12, bevel=.0004, m=T(0, .0725, 0), axis='Y', mat=s['poly'])
    k.node = 'muzzle_suppressor'
    k.lathe([(.0080, -.010), (.0185, -.010), (.0205, -.004), (.0205, .040), (.0192, .042), (.0192, .046), (.0205, .048), (.0205, .150), (.0192, .152), (.0192, .156), (.0205, .158), (.0205, .186), (.0180, .192), (.0070, .192)], 26, m=Matrix.Identity(4), axis='Y', mat=s['black'])
    k.cyl(.0068, .003, seg=12, bevel=.0004, m=T(0, .1915, 0), axis='Y', mat=s['poly'])
    k.box((.012, .060, .0014), .0005, 1, m=T(0, .100, .0204), mat=s['orange'])


def main():
    out = sys.argv[1]
    preview = sys.argv[2] if len(sys.argv) > 2 else None
    sc = bl.reset()
    s = surfaces()
    k = Kit()
    for f in (carbine, vesper, longhand, knocker, extras):
        f(k, s)
    if os.environ.get('RAW'):
        layout(sc, k, preview)
        return
    # Spread the parts out while baking so they don't shade one another.
    names = []
    for ob in k.parts:
        if ob['node'] not in names:
            names.append(ob['node'])
    shift = {n: Vector(((i % 7) * 1.5, 0, (i // 7) * 1.5)) for i, n in enumerate(names)}
    for ob in k.parts:
        ob.data.transform(Matrix.Translation(shift[ob['node']]))
    ob, nodes = join(k.parts, 'guns')
    unwrap(ob, .0016, 60)
    maps = pack_maps(bake(ob, int(os.environ.get('SIZE', 2048)), 6, ao_dist=.06, ao_samples=24, margin=5), .5)
    geo = geometry(ob)
    g = Out()
    mat = g.material('guns', maps, quality=(84, 86, 78))
    total = 0
    for p, a in geo.items():
        d = shift[nodes[p]]
        a['position'] = a['position'] - np.array([d.x, d.z, -d.y], np.float32)
        total += len(a['index']) // 3
        g.node(nodes[p], None, mesh=g.mesh(nodes[p], [g.prim(a, mat)]))
    os.makedirs(out, exist_ok=True)
    g.save(f'{out}/guns.raw.glb')
    gl = lambda v: [round(v[0], 4), round(v[2], 4), round(-v[1], 4)]
    js = {n: {a: (gl(b) if isinstance(b, list) else b) for a, b in d.items()} for n, d in SOCKETS.items()}
    json.dump(js, open(f'{out}/guns.sockets.json', 'w'), indent=1)
    print('triangles', total, 'bytes', os.path.getsize(f'{out}/guns.raw.glb'))


def layout(sc, k, path):
    """Four finished guns side by side."""
    builds = [('carbine74', 'mag30', 'standard', 'holo', 'comp'), ('vesper9', 'mag30', 'standard', 'iron', 'suppressor'),
              ('ferro308', 'mag20', 'precision', 'scope4x', 'flash'), ('kestrel12', 'mag30', 'standard', 'holo', 'flash')]
    for i, (g, mag, bar, opt, muz) in enumerate(builds):
        so = SOCKETS[g]
        at = Matrix.Translation((0, 0, 1.43 - i * .285))
        for ob in k.parts:
            n = ob['node']
            m = None
            if n in (f'{g}_body', f'{g}_bolt', f'{g}_{mag}', f'{g}_barrel_{bar}'):
                m = at
            elif n == f'optic_{opt}':
                m = at @ Matrix.Translation(so['optic'])
            elif n == f'muzzle_{muz}':
                m = at @ Matrix.Translation(Vector(so['barrel']) + Vector((0, so['lengths'][bar], 0)))
            if m:
                c = bpy.data.objects.new('c', ob.data)
                c.matrix_world = m
                sc.collection.objects.link(c)
    for ob in k.parts:
        ob.hide_render = True
    bl.studio(sc, ground=False)
    sc.objects['sun'].rotation_euler = (math.radians(50), 0, math.radians(60))
    bl.camera(sc, (2.5, -.22, 1.25), (0, .175, .985), 63)
    bl.render(sc, path, 1500, 1300, 24)


if __name__ == '__main__':
    main()
