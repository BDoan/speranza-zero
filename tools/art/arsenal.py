"""The unusual guns: each one is a file of its own, loaded when somebody carries it.

    python -I arsenal.py <out folder> [gun …]
    RAW=1 python -I arsenal.py <out folder> [gun …]      only a picture of the plain models

Same axes and same hands as guns.py: muzzle along +Y, up +Z, the origin at the pistol grip. Sights
and muzzles come from guns.glb, so these files hold only what belongs to the gun itself:

    <gun>_body            what never moves
    <gun>_bolt            what moves with every shot (see `move` in the sockets)
    <gun>_<magazine>      what the left hand takes out: mag20, mag30, drum45, or mag when there is one kind
    <gun>_barrel_<length> only where barrels can be swapped
    <gun>_shot            what flies, when it can be seen

The out folder gets <gun>.raw.glb for pack.mjs and arsenal.json, which goes to public/assets/guns as it is.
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
from guns import R, T, grip, guard, rail, surfaces, wood
from kit import Kit, bake, cloth, glow, join, pack_maps, paint, unwrap

SOCKETS = {}


def more():
    """Surfaces the plain guns do not need: enamel, ceramic, copper, leather, rubber."""
    s = surfaces()
    fine = dict(grime=.45, grime_dist=.03)
    s['teal'] = paint('teal', '#1d6f70', .34, 0, chips=.62, under='#8d8980', edge=.0024, bevel=.0016, scale=17, vary=.2, **fine)
    s['cream'] = paint('cream', '#d8ccae', .36, 0, chips=.6, under='#5a5650', edge=.0024, bevel=.0016, scale=17, vary=.12, **fine)
    s['green'] = paint('green', '#3f5748', .46, .1, chips=.6, under='#8d8980', edge=.0024, bevel=.0016, scale=16, vary=.25, bump=.3,
                       bump_scale=420, **fine)
    s['hazard'] = paint('hazard', '#dc8a1c', .5, 0, chips=.55, under='#4b4a47', edge=.0024, bevel=.0014, scale=18,
                        stripes=('#1f1f20', .030, (0, .72, .72)), **fine)
    s['ceramic'] = paint('ceramic', '#cfc6b2', .16, 0, chips=.18, under='#8f7f66', under_metal=0, edge=.0016, bevel=.0014, scale=16, vary=.1, **fine)
    s['copper'] = paint('copper', '#b56a3c', .32, .95, chips=0, vary=.4, grime=.6, grime_color='#23413a', grime_dist=.02, bevel=.0008, scale=34)
    s['gold'] = paint('gold', '#b98f45', .34, .95, chips=0, vary=.35, grime=.55, grime_dist=.03, bevel=.0014, scale=20)
    s['chrome'] = paint('chrome', '#c9c7c0', .16, 1.0, chips=0, vary=.15, grime=.4, grime_dist=.02, bevel=.0010, scale=22)
    s['blade'] = paint('blade', '#a8a59c', .26, 1.0, chips=0, vary=.5, grime=.35, grime_dist=.01, bevel=.0005, scale=26)
    s['rubber'] = paint('rubber', '#1b1b1c', .82, 0, chips=.12, under='#4b4a47', under_metal=0, edge=.0018, bevel=.0014, scale=20, bump=.2,
                        bump_scale=500, **fine)
    s['bakelite'] = paint('bakelite', '#3a1d12', .24, 0, chips=.25, under='#8a5a34', under_metal=0, edge=.0018, bevel=.0014, scale=14, vary=.45, **fine)
    s['leather'] = cloth('leather', '#7a4a26', .58, fold=.25, vary=.45, grime=.6)
    s['tape'] = cloth('tape', '#c9551c', .8, weave=.6, fold=.3, vary=.3, grime=.6)
    s['dark'] = paint('dark', '#101011', .8, 0, chips=0, grime=.2, bevel=.0004)
    s['walnut'] = wood('walnut', '#5a3119')
    s['neon'] = glow('neon', '#4fe6d6')
    s['ember'] = glow('ember', '#ff7a2a')
    return s


def ring(r, y, z=0.0, n=8, turn=.5, x=0.0):
    return [Vector((x + math.sin(2 * math.pi * (i + turn) / n) * r, y, z + math.cos(2 * math.pi * (i + turn) / n) * r)) for i in range(n)]


def smooth(pts, n):
    """A round path through the given points."""
    out = []
    for i in range(len(pts) - 1):
        a, b, c, d = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for j in range(n):
            t = j / n
            out.append((b * 2 + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) * .5)
    return out + [pts[-1]]


def pipe(k, s, r, bore, y0, y1, x=0.0, z=0.0, mat='steel', seg=18, lip=.0012, deep=.05, node=None):
    """A barrel one can look into."""
    L = y1 - y0
    deep = min(deep, L * .8)
    k.lathe([(0, 0), (r - lip, 0), (r, lip), (r, L - lip), (r - lip, L), (bore + .0006, L), (bore, L - .0008), (bore, L - deep), (0, L - deep)], seg,
            m=T(x, y0, z) @ R(-90, 'X'), mat=s[mat], node=node)
    k.cyl(bore * .98, .001, bevel=0, seg=seg, m=T(x, y1 - deep + .001, z), axis='Y', mat=s['dark'], node=node)


def shell(k, s, p, d, r=.0102, L=.062, mat='red'):
    """A shotgun shell: coloured case, brass base. d: which way its mouth points."""
    q = Vector(d).normalized().to_track_quat('Z', 'Y').to_matrix().to_4x4()
    m = Matrix.Translation(p) @ q
    k.cyl(r, L * .74, bevel=.0016, seg=12, m=m @ T(0, 0, L * .13), mat=s[mat])
    k.cyl(r * 1.03, L * .26, bevel=.0008, seg=12, m=m @ T(0, 0, -L * .37), mat=s['brass'])
    k.cyl(r * 1.13, .0022, bevel=.0004, seg=12, m=m @ T(0, 0, -L * .5), mat=s['brass'])


# ---------------------------------------------------------------- Twice Shy

def twiceshy(k, s):
    """A double barrel that has been in the family. Breaks open to load."""
    g = 'twiceshy'
    k.node = f'{g}_body'
    # The action: a breech wall behind the barrels and a bar below them.
    k.prism([(-.072, .050), (-.080, .036), (-.070, .008), (-.034, -.004), (.066, -.008), (.084, .000), (.086, .012), (.030, .014), (.020, .024), (.020, .060),
             (.006, .066), (-.040, .062)], .050, .004, 3, mat=s['bare'])
    for sx in (-1, 1):
        # Side plates with a brass inlay.
        k.prism([(-.062, .040), (-.056, .012), (-.026, .004), (.052, .002), (.060, .008), (.014, .016), (.008, .046), (-.036, .050)], .003, .001, 1, m=T(.0258 * sx, 0, 0), mat=s['steel'])
        k.prism([(-.046, .036), (-.042, .020), (-.022, .012), (.002, .016), (-.002, .036), (-.024, .042)], .003, .001, 1, m=T(.0275 * sx, 0, 0), mat=s['gold'])
        k.bolts([(.0278 * sx, -.054, .028), (.0278 * sx, .046, .006), (.0278 * sx, .004, .042)], (sx, 0, 0), .0032, .0026, 8, mat=s['bare'])
        # Hammers with a cocked spur.
        k.prism([(-.036, .050), (-.018, .050), (-.012, .066), (-.016, .080), (-.032, .092), (-.050, .092), (-.054, .086), (-.038, .080), (-.032, .066)], .0085, .0018, 2, m=T(.0135 * sx, 0, 0), mat=s['bare'])
        k.cyl(.0062, .010, bevel=.001, seg=12, m=T(.0135 * sx, -.027, .056), axis='X', mat=s['gold'])
        k.cyl(.0048, .010, bevel=.001, seg=10, m=T(.0135 * sx, .008, .062) @ R(-60, 'X'), mat=s['gold'])
    k.prism([(-.012, .064), (-.012, .070), (-.052, .076), (-.064, .072), (-.050, .066)], .010, .002, 1, mat=s['bare'])
    guard(k, s, .024, -.006)
    k.tube([Vector((0, .034, -.004)), Vector((0, .030, -.016)), Vector((0, .034, -.027))], [.0033, .0028, .002], 6, mat=s['bare'])
    # Dark walnut, the grip in one piece with the stock, taped and patched.
    k.prism([(-.070, .046), (-.064, .002), (-.038, -.008), (-.028, -.058), (-.038, -.102), (-.076, -.106), (-.088, -.062), (-.120, -.022), (-.262, -.070), (-.284, -.066),
             (-.284, .030), (-.262, .036), (-.140, .030)], .038, .012, 3, mat=s['walnut'])
    k.box((.040, .012, .104), .004, 2, m=T(0, -.289, -.018), mat=s['rubber'])
    for i in range(5):
        k.box((.0395, .034, .0026), .0008, 1, m=T(0, -.056, -.036 - i * .012), mat=s['dark'])
    for y, w in ((-.116, .020), (-.140, .017)):
        k.box((.0415, w, .062), .010, 2, m=T(0, y, .003) @ R(6, 'X'), mat=s['tape'])
    k.box((.043, .072, .082), .012, 2, m=T(0, -.214, -.014) @ R(12, 'X'), mat=s['leather'])
    for i in range(4):
        shell(k, s, Vector((.029, -.240 + i * .0225, -.020 - i * .0046 + .010)), (0, -.2, 1), mat='red' if i != 2 else 'teal')
    k.torus(.010, .002, 14, 6, m=T(0, -.250, -.074) @ R(90, 'Y'), mat=s['bare'])
    # Three pairs of barrels, each with its own wooden fore-end. They hinge on the pin at (.080, .004).
    z = .037
    for name, L in (('compact', .205), ('standard', .335), ('precision', .490)):
        k.node = f'{g}_barrel_{name}'
        y1 = .022 + L
        for sx in (-1, 1):
            x = .0128 * sx
            k.cyl(.0150, .062, r2=.0142, bevel=.001, seg=20, m=T(x, .054, z), axis='Y', mat=s['steel'])
            pipe(k, s, .0132, .0098, .080, y1, x, z, 'steel', 20)
            if name == 'precision':
                k.lathe([(.0132, -.020), (.0146, -.016), (.0146, .016), (.0132, .020)], 18, m=T(x, y1 - .030, z), axis='Y', mat=s['gold'])
        k.box((.0085, L - .012, .006), .001, 1, m=T(0, .024 + L / 2, z + .0135), mat=s['steel'])
        k.box((.0065, L - .030, .006), .001, 1, m=T(0, .030 + L / 2, z - .0125), mat=s['steel'])
        k.ball(.0032, 10, 6, m=T(0, y1 - .008, z + .0185), mat=s['gold'])
        k.box((.030, .020, .018), .003, 1, m=T(0, .070, .016), mat=s['bare'])
        if name == 'compact':
            # Sawn off by hand: a clamp holds the ends together.
            k.box((.058, .013, .032), .006, 2, m=T(0, y1 - .022, z), mat=s['orange'])
            k.cyl(.0035, .012, bevel=.0008, seg=8, m=T(.031, y1 - .022, z), axis='X', mat=s['bare'])
        else:
            k.box((.056, .008, .031), .006, 2, m=T(0, y1 - .055, z), mat=s['gold'])
        fe = min(.225, y1 - .035)
        k.prism([(.090, .024), (.088, .006), (.104, -.004), (fe - .030, .000), (fe, .014), (fe, .026)], .050, .011, 3, mat=s['walnut'])
        for y in np.linspace(.118, fe - .046, 5 if name != 'compact' else 3):
            k.box((.0520, .0042, .024), .004, 1, m=T(0, y, .009), mat=s['cord'])
    k.node = f'{g}_mag'
    for sx in (-1, 1):
        shell(k, s, Vector((.0128 * sx, .054, z)), (0, 1, 0), .0098, .060)
    SOCKETS[g] = dict(barrel=[0, .022, z], lengths={'compact': .205, 'standard': .335, 'precision': .490}, mag=[0, .040, .030], optic=[0, -.010, .072],
                      eject=[.020, .030, .050], left=[0, .155, -.004], right=[0, -.055, -.040], stock=[0, -.289, -.018],
                      move='break', pivot=[0, .080, .004], bolt=36)


# ---------------------------------------------------------------- Bellringer

def bellringer(k, s):
    """A lever rifle in brass and walnut, with a bicycle bell on its side."""
    g = 'bellringer'
    k.node = f'{g}_body'
    k.prism([(-.070, .058), (-.080, .042), (-.062, .004), (.000, -.006), (.118, -.006), (.128, .002), (.128, .060), (.112, .067), (-.036, .067)], .036, .004, 3, mat=s['gold'])
    k.box((.030, .182, .010), .003, 1, m=T(0, .034, .066), mat=s['steel'])
    k.box((.0375, .150, .004), .001, 1, m=T(0, .040, .0025), mat=s['steel'])
    k.box((.003, .062, .020), .0012, 1, m=T(.0180, .056, .046), mat=s['bare'])               # ejection port
    k.prism([(.078, .010), (.104, .008), (.112, .016), (.104, .024), (.078, .024), (.072, .017)], .003, .001, 1, m=T(.0185, 0, 0), mat=s['steel'])
    k.bolts([(.0184, -.060, .034), (.0184, .118, .014), (.0184, .118, .050)], (1, 0, 0), .0036, .003, 8, mat=s['steel'])
    k.bolts([(-.0184, -.060, .034), (-.0184, .118, .014), (-.0184, .118, .050), (-.0184, .020, .014)], (-1, 0, 0), .0036, .003, 8, mat=s['steel'])
    k.prism([(-.046, .024), (.060, .018), (.066, .030), (.050, .046), (-.030, .050), (-.050, .040)], .002, .0008, 1, m=T(-.0184, 0, 0), mat=s['steel'])
    # The bell: dome, base, thumb lever.
    b = T(.018, -.012, .034) @ R(90, 'Y')
    k.cyl(.0225, .005, bevel=.001, seg=26, m=b @ T(0, 0, .0025), mat=s['steel'])
    k.lathe([(.0245, .004), (.0252, .006), (.0246, .010), (.0215, .0155), (.0150, .0200), (.0070, .0220), (0, .0224)], 28, m=b, mat=s['chrome'])
    k.cyl(.0038, .006, bevel=.0012, seg=12, m=b @ T(0, 0, .0245), mat=s['gold'])
    k.prism([(-.004, .020), (.004, .020), (.007, .036), (.004, .042), (-.004, .042), (-.007, .036)], .003, .001, 1, axis='Z', m=b @ T(0, 0, .006) @ R(-60, 'Z'), mat=s['bare'])
    # Hammer.
    k.prism([(-.056, .054), (-.040, .056), (-.036, .072), (-.044, .084), (-.062, .092), (-.074, .090), (-.058, .080), (-.054, .068)], .009, .002, 2, mat=s['bare'])
    # Stock with its own grip, leather cuff with spare rounds, brass butt plate.
    k.prism([(-.066, .052), (-.060, .002), (-.036, -.008), (-.026, -.056), (-.036, -.100), (-.074, -.104), (-.088, -.060), (-.120, -.022), (-.296, -.078), (-.316, -.074),
             (-.316, .034), (-.292, .040), (-.140, .034)], .036, .012, 3, mat=s['wood'])
    k.prism([(-.312, -.082), (-.326, -.078), (-.322, -.020), (-.326, .040), (-.312, .042)], .038, .003, 2, mat=s['gold'])
    k.box((.041, .086, .086), .012, 2, m=T(0, -.232, -.016) @ R(13, 'X'), mat=s['leather'])
    for i in range(5):
        p = Vector((.0255, -.262 + i * .0165, -.022 - i * .0038 + .010))
        q = R(13, 'X')
        k.cyl(.0062, .044, bevel=.0008, seg=10, m=Matrix.Translation(p) @ q @ T(0, 0, -.006), mat=s['brass'])
        k.lathe([(.0056, 0), (.0056, .004), (.0040, .010), (0, .0130)], 10, m=Matrix.Translation(p) @ q @ T(0, 0, .016), mat=s['copper'])
        k.box((.004, .0145, .016), .0015, 1, m=Matrix.Translation(p) @ q @ T(.0050, 0, -.006), mat=s['leather'])
    for i in range(5):
        k.box((.0375, .032, .0024), .0008, 1, m=T(0, -.054, -.036 - i * .0115), mat=s['dark'])
    # Eight-sided barrel over a tube of rounds.
    y1 = .640
    k.loft([ring(.0150, .124, .043), ring(.0150, .180, .043), ring(.0132, .200, .043), ring(.0124, y1, .043)], mat=s['steel'], sharp=30)
    k.cyl(.0070, .002, bevel=0, seg=14, m=T(0, y1 + .0006, .043), axis='Y', mat=s['dark'])
    k.cyl(.0098, .420, bevel=.002, seg=16, m=T(0, .335, .016), axis='Y', mat=s['steel'])
    k.cyl(.0112, .016, bevel=.003, seg=16, m=T(0, .546, .016), axis='Y', mat=s['gold'])
    k.prism([(.130, .030), (.130, .002), (.146, -.004), (.312, .000), (.330, .008), (.330, .034)], .044, .011, 3, mat=s['wood'])
    k.box((.047, .014, .056), .010, 2, m=T(0, .336, .024), mat=s['gold'])
    k.box((.032, .012, .052), .009, 2, m=T(0, .500, .030), mat=s['gold'])
    for y in (.196, .206, .216, .250, .260):
        k.box((.0462, .0062, .036), .009, 2, m=T(0, y, .013), mat=s['cord'])
    # Front sight and a small enamel plate.
    k.prism([(.604, .054), (.632, .054), (.628, .072), (.622, .078), (.614, .072)], .004, .0008, 1, mat=s['gold'])
    k.box((.020, .036, .003), .001, 1, m=T(0, .616, .0555), mat=s['steel'])
    k.box((.0022, .040, .018), .0008, 1, m=T(-.0194, .010, .034), mat=s['cream'])
    k.box((.0026, .034, .005), .0006, 1, m=T(-.0194, .010, .034), mat=s['teal'])
    rail(k, s, -.028, .102, .0735)
    # The lever loop swings down and forward.
    k.node = f'{g}_bolt'
    path = [(.052, .000), (.052, -.020), (.044, -.036), (.022, -.042), (.004, -.036), (-.004, -.030), (-.014, -.040), (-.020, -.072), (-.028, -.108), (-.050, -.120), (-.078, -.118),
            (-.090, -.104), (-.092, -.080), (-.086, -.058), (-.076, -.034), (-.064, -.012)]
    pts = smooth([Vector((0, y, z)) for y, z in path], 2)
    nr = []
    for i, p in enumerate(pts):
        a, c = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
        d = (c - a).normalized()
        nr.append(Vector((0, -d.z, d.y)))
    k.ribbon(pts, nr, .013, .0060, lift=-.003, mat=s['bare'])
    k.box((.012, .022, .014), .003, 1, m=T(0, .050, -.004), mat=s['bare'])
    k.node = f'{g}_mag'
    for i, x in enumerate((-.007, .007)):
        k.cyl(.0062, .040, bevel=.0008, seg=10, m=T(x, .060, .030), axis='Y', mat=s['brass'])
        k.lathe([(.0056, 0), (.0056, .004), (.0040, .010), (0, .0130)], 10, m=T(x, .080, .030) @ R(-90, 'X'), mat=s['copper'])
    SOCKETS[g] = dict(barrel=[0, y1, .043], lengths={}, mag=[0, .060, .010], optic=[0, .036, .0795], eject=[.024, .052, .046], left=[0, .235, -.002], right=[0, -.055, -.040],
                      stock=[0, -.322, -.018], move='lever', pivot=[0, .050, -.002], bolt=58)


# ---------------------------------------------------------------- Sawtooth

def saw(k, s, m, r=.080, hub=True):
    """A circular saw blade, flat in x and y."""
    n = 22
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        for da, q in ((0, .985), (.10, 1.0), (.52, .885), (.80, .865)):
            t = a + 2 * math.pi / n * da
            pts.append((math.cos(t) * r * q, math.sin(t) * r * q))
    k.prism(pts, .0024, 0, 1, axis='Z', m=m, sharp=20, mat=s['blade'])
    for z in (-1, 1):
        k.lathe([(0, 0), (r * .60, 0), (r * .60, .0006), (r * .34, .0007), (0, .0007)], 24, m=m @ T(0, 0, .0012 if z > 0 else -.0012) @ (R(0, 'X') if z > 0 else R(180, 'X')), mat=s['orange'])
        k.cyl(r * .20, .0040, bevel=.001, seg=18, m=m @ T(0, 0, .0022 * z), mat=s['bare'])


def sawtooth(k, s):
    """A chainsaw's motor behind a fork that throws saw blades."""
    g = 'sawtooth'
    k.node = f'{g}_body'
    # Motor housing.
    k.prism([(-.070, .006), (.040, -.006), (.196, -.006), (.212, .006), (.212, .052), (.196, .064), (.060, .074), (-.050, .076), (-.080, .060), (-.084, .024)], .054, .010, 3, mat=s['orange'])
    k.prism([(.096, .000), (.190, .000), (.200, .010), (.200, .046), (.186, .056), (.096, .060)], .057, .003, 1, mat=s['hazard'])
    k.box((.044, .150, .010), .004, 2, m=T(0, .010, .078), mat=s['steel'])
    # The motor lies across: fins, recoil starter, exhaust.
    c = T(0, -.020, .040)
    for i in range(6):
        k.cyl(.0375 - .002 * abs(i - 2.5), .0042, bevel=.001, seg=26, m=c @ T(.031 + i * .0062, 0, 0), axis='X', mat=s['steel'])
    k.cyl(.0300, .044, bevel=.002, seg=22, m=c @ T(.046, 0, 0), axis='X', mat=s['black'])
    k.cyl(.0340, .010, bevel=.004, seg=26, m=c @ T(.072, 0, 0), axis='X', mat=s['cream'])
    k.cyl(.0110, .006, bevel=.002, seg=14, m=c @ T(.079, 0, 0), axis='X', mat=s['bare'])
    for a in range(0, 360, 60):
        k.box((.003, .0045, .013), .001, 1, m=c @ T(.0775, 0, 0) @ R(a, 'X') @ T(0, 0, .0215), mat=s['dark'])
    k.cyl(.0360, .020, bevel=.004, seg=26, m=c @ T(-.034, 0, 0), axis='X', mat=s['steel'])
    k.cyl(.0270, .006, bevel=.002, seg=22, m=c @ T(-.046, 0, 0), axis='X', mat=s['teal'])
    k.box((.012, .010, .036), .003, 1, m=c @ T(-.052, 0, 0) @ R(35, 'X'), mat=s['rubber'])
    k.tube([Vector((-.024, .040, .062)), Vector((-.040, .052, .066)), Vector((-.046, .076, .066)), Vector((-.046, .150, .060)), Vector((-.050, .172, .058))], [.0085, .0085, .0085, .0085, .0095], 12, mat=s['bare'])
    k.lathe([(.0120, -.034), (.0145, -.030), (.0145, .030), (.0120, .034)], 16, m=T(-.046, .112, .064), axis='Y', mat=s['steel'])
    # Fork: two plates with the blade between them.
    zc = .029
    out = [(-.022, .190), (.022, .190), (.025, .250), (.019, .330), (.015, .372), (.008, .386), (-.008, .386), (-.015, .372), (-.019, .330), (-.025, .250)]
    for dz in (-1, 1):
        k.prism(out, .0060, .0016, 1, axis='Z', m=T(0, 0, zc + .0125 * dz), mat=s['steel'])
        k.box((.010, .120, .0024), .001, 1, m=T(0, .285, zc + .0166 * dz), mat=s['black'])
        k.cyl(.0110, .0060, bevel=.0015, seg=6, m=T(0, .372, zc + .0176 * dz), mat=s['gold'])
    for sx in (-1, 1):
        k.box((.008, .044, .019), .002, 1, m=T(.018 * sx, .222, zc), mat=s['black'])
    # The guard bow keeps the hand away from the teeth.
    bow = [Vector((math.sin(math.radians(a)) * .094, .372 - math.cos(math.radians(a)) * .094, zc)) for a in range(-78, 79, 12)]
    k.tube(bow, .0062, 8, mat=s['orange'])
    for sx in (-1, 1):
        k.box((.012, .012, .020), .003, 1, m=T(math.sin(math.radians(78)) * .094 * sx, .372 - math.cos(math.radians(78)) * .094, zc), mat=s['black'])
    grip(k, s, 'rubber', -.020, .000, 12, .100)
    guard(k, s, .022, -.006)
    # Front handle.
    k.box((.038, .030, .016), .004, 1, m=T(0, .240, .008), mat=s['black'])
    k.lathe([(0, -.086), (.0125, -.084), (.0165, -.076), (.0150, -.060), (.0165, -.044), (.0150, -.028), (.0165, -.012), (.0150, 0), (.0150, .008)], 16, m=T(0, .240, .000) @ R(-6, 'X'), mat=s['rubber'])
    # Stock: a bent tube with a pad, half wrapped in tape.
    k.tube([Vector((0, -.070, .050)), Vector((0, -.130, .050)), Vector((0, -.210, .034)), Vector((0, -.284, .030))], .0105, 12, mat=s['steel'])
    k.tube([Vector((0, -.066, .016)), Vector((0, -.120, .006)), Vector((0, -.210, -.030)), Vector((0, -.284, -.044))], .0075, 10, mat=s['steel'])
    k.box((.036, .018, .112), .007, 2, m=T(0, -.293, -.006), mat=s['rubber'])
    k.tube([Vector((0, -.150, .047)), Vector((0, -.200, .036)), Vector((0, -.250, .032))], .0135, 12, mat=s['tape'])
    rail(k, s, -.035, .085, .0855)
    k.node = f'{g}_bolt'
    saw(k, s, T(0, .372, zc))
    k.node = f'{g}_shot'
    saw(k, s, Matrix.Identity(4), .100)
    # Spare blades hang under the housing in a cage.
    for name, n in (('mag20', 4), ('mag30', 6), ('drum45', 9)):
        k.node = f'{g}_{name}'
        y, top = .138, -.010
        deep = .010 + n * .0062
        k.cyl(.046, .006, bevel=.002, seg=26, m=T(0, y, top), mat=s['steel'])
        for i in range(n):
            saw_simple(k, s, T(0, y, top - .008 - i * .0062) @ R(i * 7, 'Z'))
        k.cyl(.048, .006, bevel=.002, seg=26, m=T(0, y, top - deep), mat=s['steel'])
        k.cyl(.0130, .010, bevel=.002, seg=6, m=T(0, y, top - deep - .006), mat=s['orange' if n == 4 else 'gold'])
        for a in (45, 135, 225, 315):
            q = Vector((math.cos(math.radians(a)) * .0800, y + math.sin(math.radians(a)) * .0800, top - deep / 2))
            k.box((.006, .010, deep + .008), .0015, 1, m=Matrix.Translation(q) @ R(a, 'Z'), mat=s['black'])
            for z in (top, top - deep):
                k.box((.036, .008, .0040), .001, 1, m=T(math.cos(math.radians(a)) * .062, y + math.sin(math.radians(a)) * .062, z) @ R(a, 'Z'), mat=s['black'])
    SOCKETS[g] = dict(barrel=[0, .372, zc], lengths={}, mag=[0, .138, -.010], optic=[0, .020, .0915], eject=[.030, .100, .060], left=[0, .243, -.044], right=[0, -.012, -.045],
                      stock=[0, -.293, -.006], move='spinz', pivot=[0, .372, zc], bolt=40, tip=.060)


def saw_simple(k, s, m, r=.074):
    n = 16
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        for da, q in ((0, 1.0), (.55, .88)):
            t = a + 2 * math.pi / n * da
            pts.append((math.cos(t) * r * q, math.sin(t) * r * q))
    k.prism(pts, .0022, 0, 1, axis='Z', m=m, sharp=20, mat=s['blade'])


# ---------------------------------------------------------------- Cloudburst

def canister(k, s, m, r=.0190, L=.066, cap='orange'):
    """What it lobs: a cream tin with a coloured nose. Points along +Y."""
    k.lathe([(0, -L / 2), (r * .86, -L / 2), (r * .94, -L / 2 + .002), (r * .94, -L * .30), (r, -L * .27), (r, L * .20), (r * .95, L * .23)], 16, m=m @ R(-90, 'X'), mat=s['cream'])
    k.lathe([(r * .97, 0), (r * .97, .004), (r * .80, .012), (r * .42, .018), (0, .020)], 16, m=m @ T(0, L * .22, 0) @ R(-90, 'X'), mat=s[cap])
    k.cyl(r * 1.02, .005, bevel=.0008, seg=16, m=m @ T(0, -.004, 0), axis='Y', mat=s['teal'])
    k.cyl(r * .5, .002, bevel=.0004, seg=10, m=m @ T(0, -L / 2 - .0006, 0), axis='Y', mat=s['brass'])


def cloudburst(k, s):
    """A six-chamber launcher, enamelled like a station sign."""
    g = 'cloudburst'
    cz, cy = .018, .104
    k.node = f'{g}_body'
    # Frame round the cylinder.
    k.prism([(-.072, .066), (-.082, .050), (-.066, .008), (-.030, -.004), (.034, -.008), (.038, -.030), (.046, -.034), (.046, .088), (.020, .092), (-.050, .082)], .044, .006, 3, mat=s['teal'])
    k.lathe([(0, -.006), (.050, -.006), (.054, -.002), (.054, .004), (.048, .007), (0, .007)], 30, m=T(0, .042, cz), axis='Y', mat=s['steel'])
    k.lathe([(0, -.006), (.048, -.006), (.054, -.002), (.054, .004), (.050, .007), (0, .007)], 30, m=T(0, cy + .062, cz), axis='Y', mat=s['steel'])
    k.box((.034, .156, .014), .004, 2, m=T(0, .100, .082), mat=s['teal'])
    k.box((.030, .150, .010), .003, 1, m=T(0, .104, -.045), mat=s['steel'])
    k.box((.046, .024, .004), .001, 1, m=T(0, .010, .0905), mat=s['cream'])
    for sx in (-1, 1):
        k.box((.003, .062, .022), .0012, 1, m=T(.0226 * sx, -.012, .058), mat=s['cream'])
        k.box((.0034, .050, .005), .0006, 1, m=T(.0228 * sx, -.012, .058), mat=s['orange'])
        k.bolts([(.0226 * sx, -.060, .038), (.0226 * sx, .030, .020), (.0226 * sx, .030, -.012), (.0226 * sx, -.012, .016)], (sx, 0, 0), .0038, .003, 8, mat=s['bare'])
    # The barrel sits before the top chamber.
    bz = cz + .034
    pipe(k, s, .0265, .0215, cy + .066, .340, 0, bz, 'teal', 26, .002, .11)
    k.cyl(.0285, .020, bevel=.003, seg=26, m=T(0, .196, bz), axis='Y', mat=s['steel'])
    k.lathe([(.0266, -.013), (.0280, -.012), (.0280, .012), (.0266, .013)], 26, m=T(0, .262, bz), axis='Y', mat=s['cream'])
    k.lathe([(.0220, -.010), (.0290, -.010), (.0300, -.006), (.0300, .006), (.0290, .010), (.0220, .010)], 26, m=T(0, .334, bz), axis='Y', mat=s['orange'])
    k.box((.020, .150, .012), .003, 1, m=T(0, .246, bz - .029), mat=s['steel'])
    # Folding ladder sight on the left.
    for dx in (-.007, .007):
        k.box((.0022, .004, .036), .0006, 1, m=T(-.0215 + dx, .176, bz + .040), mat=s['steel'])
    for dz in (.024, .034, .044, .057):
        k.box((.0150, .003, .0020), .0005, 1, m=T(-.0215, .176, bz + dz), mat=s['orange' if dz > .05 else 'steel'])
    k.box((.020, .014, .008), .002, 1, m=T(-.0200, .176, bz + .022), mat=s['steel'])
    # Front grip.
    k.prism([(.222, .020), (.262, .020), (.258, -.014), (.254, -.066), (.246, -.078), (.232, -.078), (.224, -.066), (.226, -.014)], .030, .008, 3, mat=s['rubber'])
    k.box((.032, .046, .010), .003, 1, m=T(0, .242, .018), mat=s['steel'])
    grip(k, s, 'rubber', -.022, .000, 13, .102)
    guard(k, s, .018, -.008)
    # Tube stock with two spare canisters strapped on.
    for sx in (-1, 1):
        k.tube([Vector((.013 * sx, -.070, .058)), Vector((.013 * sx, -.180, .050)), Vector((.012 * sx, -.292, .040))], .0062, 10, mat=s['steel'])
    k.tube([Vector((0, -.074, .020)), Vector((0, -.190, -.018)), Vector((0, -.292, -.046))], .0062, 10, mat=s['steel'])
    k.box((.038, .018, .116), .007, 2, m=T(0, -.300, -.004), mat=s['rubber'])
    k.box((.036, .086, .016), .007, 2, m=T(0, -.228, .056), mat=s['leather'])
    for y, col in ((-.146, 'orange'), (-.196, 'red')):
        canister(k, s, T(0, y, .012 - (abs(y) - .146) * .34) @ R(90, 'X'), .0170, .060, col)
        k.torus(.0185, .0030, 20, 6, m=T(0, y, .012 - (abs(y) - .146) * .34), squash=1.5, mat=s['leather'])
    rail(k, s, -.040, .150, .0935)
    k.node = f'{g}_mag'
    # The cylinder, fluted, with the noses of the canisters looking out.
    secs = []
    for y in (-.050, -.046, .046, .050):
        r0 = .0545 if abs(y) < .05 else .0520
        rr = []
        for i in range(48):
            a = 2 * math.pi * i / 48
            flute = max(0.0, math.cos(a * 6 + math.pi)) ** 3 * .0085
            rr.append(Vector((math.sin(a) * (r0 - flute), cy + y, cz + math.cos(a) * (r0 - flute))))
        secs.append(rr)
    k.loft(secs, mat=s['steel'], sharp=50)
    for i in range(6):
        m = T(0, cy, cz) @ R(i * 60, 'Y') @ T(0, 0, .034)
        k.cyl(.0168, .003, bevel=.0008, seg=18, m=m @ T(0, .0505, 0), axis='Y', mat=s['dark'])
        k.lathe([(.0145, 0), (.0135, .004), (.0080, .009), (0, .010)], 14, m=m @ T(0, .0500, 0) @ R(-90, 'X'), mat=s['orange' if i % 3 else 'red'])
        k.cyl(.0150, .003, bevel=.0008, seg=14, m=m @ T(0, -.0505, 0), axis='Y', mat=s['brass'])
    k.node = f'{g}_shot'
    canister(k, s, Matrix.Identity(4), .024, .084)
    SOCKETS[g] = dict(barrel=[0, .344, bz], lengths={}, mag=[0, cy, cz], optic=[0, .044, .0995], eject=[.040, .060, .030], left=[0, .242, -.030], right=[0, -.012, -.045],
                      stock=[0, -.300, -.004], move='turn', pivot=[0, cy, cz], bolt=60)


# ---------------------------------------------------------------- Live Wire

def livewire(k, s):
    """An electrician's bad idea: insulators, copper and a valve that never stops glowing."""
    g = 'livewire'
    z = .036
    k.node = f'{g}_body'
    k.prism([(-.078, .052), (-.086, .036), (-.066, .004), (-.020, -.006), (.110, -.008), (.122, .002), (.122, .058), (.108, .068), (-.040, .070)], .046, .007, 3, mat=s['green'])
    k.prism([(-.056, .044), (-.050, .014), (-.020, .008), (.020, .008), (.020, .046), (-.020, .052)], .0500, .002, 1, mat=s['bakelite'])
    k.bolts([(.0236, .104, .006), (.0236, .104, .054), (.0236, .032, .054)], (1, 0, 0), .0036, .003, 8, mat=s['gold'])
    k.bolts([(-.0236, .104, .006), (-.0236, .104, .054), (-.0236, .032, .054), (-.0236, .032, .008)], (-1, 0, 0), .0036, .003, 8, mat=s['gold'])
    # A round gauge on the right.
    d = T(.0250, .066, .030) @ R(90, 'Y')
    k.lathe([(.0205, 0), (.0225, .002), (.0225, .008), (.0200, .010), (.0190, .008), (0, .008)], 26, m=d, mat=s['gold'])
    k.cyl(.0186, .002, bevel=.0003, seg=24, m=d @ T(0, 0, .0084), mat=s['cream'])
    for a in range(-120, 121, 40):
        k.box((.0014, .0042, .0010), .0002, 1, m=d @ R(a, 'Z') @ T(0, .0150, .0096), mat=s['dark'])
    k.prism([(-.0014, -.004), (.0014, -.004), (.0004, .0140), (-.0004, .0140)], .0012, 0, 1, axis='Z', m=d @ T(0, 0, .0102) @ R(-52, 'Z'), mat=s['orange'])
    k.cyl(.0026, .0030, bevel=.0006, seg=10, m=d @ T(0, 0, .0104), mat=s['gold'])
    # The valve on top: glass that glows, between copper caps, behind wires.
    vz = .092
    k.cyl(.0135, .092, bevel=.006, seg=20, m=T(0, .046, vz), axis='Y', mat=s['neon'])
    for y in (-.006, .098):
        k.cyl(.0165, .016, bevel=.003, seg=20, m=T(0, y, vz), axis='Y', mat=s['copper'])
        k.box((.018, .014, .028), .003, 1, m=T(0, y, .078), mat=s['steel'])
    for a in (-62, 0, 62):
        k.tube([T(0, 0, vz) @ R(a, 'Y') @ Vector((0, y, q)) for y, q in ((-.004, .0165), (.004, .0200), (.088, .0200), (.096, .0165))], .0016, 6, mat=s['bare'])
    # Copper windings, then the ceramic stack.
    k.cyl(.0230, .070, bevel=.002, seg=22, m=T(0, .156, z), axis='Y', mat=s['bakelite'])
    for i in range(8):
        k.torus(.0262, .0038, 20, 5, m=T(0, .1285 + i * .0078, z) @ R(90, 'X'), mat=s['copper'])
    k.cyl(.0320, .008, bevel=.002, seg=24, m=T(0, .195, z), axis='Y', mat=s['gold'])
    prof = [(0, .199), (.0180, .199)]
    for i in range(5):
        y = .204 + i * .026
        r = .0370 - i * .0024
        prof += [(.0175, y), (r - .004, y + .003), (r, y + .006), (r - .001, y + .009), (.0205, y + .014), (.0170, y + .020)]
    prof += [(.0150, .334), (0, .334)]
    k.lathe(prof, 24, m=T(0, 0, z) @ R(-90, 'X'), mat=s['ceramic'])
    k.cyl(.0190, .012, bevel=.003, seg=22, m=T(0, .338, z), axis='Y', mat=s['copper'])
    # Three horns round a glowing ball.
    for a in (0, 120, 240):
        m = T(0, 0, z) @ R(a, 'Y')
        k.tube([m @ Vector((0, y, r)) for y, r in ((.336, .014), (.352, .030), (.376, .043), (.404, .046), (.432, .038), (.448, .028))], [.0060, .0056, .0050, .0044, .0038, .0026], 8, mat=s['copper'])
        k.ball(.0052, 10, 8, m=m @ T(0, .450, .0265), mat=s['neon'])
        k.box((.010, .012, .014), .002, 1, m=m @ T(0, .342, .017), mat=s['gold'])
    k.cyl(.0050, .044, bevel=.001, seg=12, m=T(0, .364, z), axis='Y', mat=s['copper'])
    k.ball(.0115, 16, 10, m=T(0, .394, z), mat=s['neon'])
    # Cloth-covered leads.
    for sx, top in ((-1, .060), (1, .050)):
        k.tube([Vector((.016 * sx, .092, -.012)), Vector((.034 * sx, .104, -.006)), Vector((.040 * sx, .126, .010)), Vector((.034 * sx, .164, .016)), Vector((.028 * sx, .190, z - .004))], .0042, 8, mat=s['tape' if sx > 0 else 'cord'])
    k.tube([Vector((-.018, -.004, vz + .004)), Vector((-.030, -.020, .080)), Vector((-.030, -.040, .062)), Vector((-.022, -.048, .048))], .0036, 8, mat=s['tape'])
    grip(k, s, 'bakelite', -.022, .000, 13, .102)
    guard(k, s, .020, -.006)
    # Front handle under the coil.
    k.box((.030, .040, .014), .004, 1, m=T(0, .172, .004), mat=s['steel'])
    k.lathe([(0, -.082), (.0130, -.080), (.0160, -.070), (.0140, -.050), (.0155, -.030), (.0140, -.010), (.0150, .004)], 16, m=T(0, .176, .000) @ R(-6, 'X'), mat=s['bakelite'])
    # Wooden stock, bound with cloth.
    k.prism([(-.072, .050), (-.074, .012), (-.130, -.004), (-.270, -.056), (-.290, -.054), (-.290, .034), (-.268, .040), (-.150, .044)], .032, .009, 3, mat=s['wood2'])
    k.box((.036, .012, .100), .004, 2, m=T(0, -.295, -.010), mat=s['rubber'])
    for y in (-.176, -.190, -.204):
        k.box((.0350, .0085, .074), .010, 2, m=T(0, y, .008) @ R(8, 'X'), mat=s['cord'])
    # A governor with two brass balls spins behind the valve.
    k.cyl(.0030, .030, bevel=.0006, seg=8, m=T(0, -.050, .080), mat=s['bare'])
    k.node = f'{g}_bolt'
    k.cyl(.0058, .006, bevel=.001, seg=12, m=T(0, -.050, .096), mat=s['gold'])
    for sx in (-1, 1):
        k.tube([Vector((.003 * sx, -.050, .097)), Vector((.017 * sx, -.050, .086))], .0016, 6, mat=s['bare'])
        k.ball(.0066, 14, 9, m=T(.0205 * sx, -.050, .083), mat=s['gold'])
    # Batteries in three sizes.
    for name, h in (('mag20', .070), ('mag30', .105), ('drum45', .135)):
        k.node = f'{g}_{name}'
        w = .044 if name != 'drum45' else .060
        k.box((w, .066, h), .005, 2, m=T(0, .096, -.012 - h / 2), mat=s['black'])
        k.box((w + .002, .068, .016), .003, 1, m=T(0, .096, -.012 - h + .018), mat=s['orange' if name == 'mag20' else 'cream'])
        k.box((w + .0016, .040, .022), .001, 1, m=T(0, .096, -.012 - h * .45), mat=s['hazard'])
        for sx in (-1, 1):
            k.cyl(.0052, .012, bevel=.001, seg=10, m=T(.012 * sx, .084 + .024 * (sx > 0), -.010), mat=s['copper'])
        k.box((w * .6, .070, .008), .002, 1, m=T(0, .096, -.012 - h - .001), mat=s['steel'])
    SOCKETS[g] = dict(barrel=[0, .394, z], lengths={}, mag=[0, .096, -.012], optic=[0, .046, .110], eject=[.030, .070, .040], left=[0, .178, -.036], right=[0, -.012, -.045],
                      stock=[0, -.295, -.008], move='spin', pivot=[0, -.050, .090], bolt=30, tip=.060)


# ---------------------------------------------------------------- Millrace

def millrace(k, s):
    """A turbine that found six barrels."""
    g = 'millrace'
    z = .042
    k.node = f'{g}_body'
    # Turbine housing: a drum, a snail on its left, a flange with bolts.
    k.lathe([(0, -.078), (.030, -.078), (.046, -.070), (.058, -.052), (.0630, -.030), (.0630, .070), (.058, .080), (.040, .084), (0, .084)], 34, m=T(0, .036, z), axis='Y', mat=s['teal'])
    k.lathe([(.0632, -.009), (.0648, -.008), (.0648, .008), (.0632, .009)], 34, m=T(0, .050, z), axis='Y', mat=s['cream'])
    for y in (.006, .098):
        k.lathe([(.0620, -.005), (.0680, -.005), (.0680, .005), (.0620, .005)], 34, m=T(0, y, z), axis='Y', mat=s['steel'])
        for i in range(12):
            a = i * 30 + 15
            k.cyl(.0036, .013, bevel=.001, seg=6, m=T(0, y, z) @ R(a, 'Y') @ T(0, 0, .0655), axis='Y', mat=s['bare'])
    snail = []
    for i in range(15):
        a = math.radians(-150 + i * 20)
        r = .058 - i * .0006
        w = .0120 + .0011 * i
        snail.append((Vector((math.sin(a) * (r + w * .4), .050, z + math.cos(a) * (r + w * .4))), w))
    k.tube([p for p, _ in snail[4:]], [w for _, w in snail[4:]], 12, up=(0, 1, 0), mat=s['teal'])
    # Rear: cooling slots, a brass plate, the switch.
    for i in range(8):
        k.box((.004, .008, .016), .001, 1, m=T(0, -.030, z) @ R(i * 45, 'Y') @ T(0, 0, .040) @ R(35, 'X'), mat=s['dark'])
    k.cyl(.0200, .008, bevel=.002, seg=24, m=T(0, -.044, z), axis='Y', mat=s['gold'])
    k.box((.034, .022, .003), .001, 1, m=T(0, .030, z + .0640), mat=s['gold'])
    # Lower frame carries grip, stock and front handle.
    k.prism([(-.070, .002), (.010, -.010), (.250, -.022), (.258, -.012), (.258, -.002), (.120, -.004), (.060, .004), (-.066, .020)], .030, .004, 2, mat=s['steel'])
    grip(k, s, 'rubber', -.020, -.004, 13, .100)
    guard(k, s, .022, -.010)
    k.box((.022, .030, .030), .004, 1, m=T(0, .246, -.024), mat=s['steel'])
    k.lathe([(0, -.092), (.0130, -.090), (.0165, -.080), (.0150, -.064), (.0165, -.048), (.0150, -.032), (.0165, -.016), (.0150, 0)], 16, m=T(0, .246, -.034) @ R(-8, 'X'), mat=s['rubber'])
    k.tube([Vector((0, .250, -.012)), Vector((0, .250, z - .056))], .0070, 10, mat=s['steel'])
    k.lathe([(.0470, -.007), (.0535, -.007), (.0535, .007), (.0470, .007)], 30, m=T(0, .250, z), axis='Y', mat=s['steel'])
    # Carrying handle.
    k.tube([Vector((0, -.018, z + .058)), Vector((0, -.012, z + .084)), Vector((0, .010, z + .096)), Vector((0, .080, z + .096)), Vector((0, .102, z + .084)), Vector((0, .108, z + .058))], .0058, 10, mat=s['steel'])
    k.tube([Vector((0, .014, z + .096)), Vector((0, .046, z + .0965)), Vector((0, .076, z + .096))], .0092, 12, mat=s['leather'])
    # Shoulder brace.
    for sx in (-1, 1):
        k.tube([Vector((.020 * sx, -.040, z + .020)), Vector((.018 * sx, -.140, z + .018)), Vector((.014 * sx, -.262, .040))], .0072, 10, mat=s['steel'])
    k.tube([Vector((0, -.060, .006)), Vector((0, -.160, -.022)), Vector((0, -.262, -.040))], .0072, 10, mat=s['steel'])
    k.box((.044, .022, .124), .009, 2, m=T(0, -.272, .000), mat=s['rubber'])
    k.box((.050, .090, .020), .008, 2, m=T(0, -.196, .058), mat=s['cord'])
    # The belt runs from the box to the drum.
    sp = [Vector((-.024, .134, -.034)), Vector((-.046, .130, -.016)), Vector((-.066, .118, .008)), Vector((-.072, .106, .030)), Vector((-.066, .098, .052))]
    for i in range(13):
        t = i / 12 * (len(sp) - 1)
        j = min(int(t), len(sp) - 2)
        p = sp[j].lerp(sp[j + 1], t - j)
        d = (sp[j + 1] - sp[j]).normalized()
        q = Matrix((d.cross(Vector((0, 1, 0))).normalized(), Vector((0, 1, 0)), d)).transposed().to_4x4()
        k.cyl(.0044, .044, bevel=.0006, seg=8, m=Matrix.Translation(p) @ q, axis='Y', mat=s['brass'])
        k.box((.012, .016, .0070), .0016, 1, m=Matrix.Translation(p) @ q @ T(0, -.008, 0), mat=s['black'])
    # Ring sight.
    k.torus(.0085, .0012, 18, 6, m=T(0, .118, z + .104) @ R(90, 'X'), mat=s['black'])
    k.box((.004, .006, .030), .0010, 1, m=T(0, .112, z + .082), mat=s['black'])
    k.box((.010, .014, .008), .002, 1, m=T(0, .108, z + .068), mat=s['black'])
    k.node = f'{g}_bolt'
    y1 = .540
    for i in range(6):
        a = math.radians(i * 60)
        x, dz = math.sin(a) * .0280, math.cos(a) * .0280
        pipe(k, s, .0088, .0054, .118, y1, x, z + dz, 'steel', 12, .0008, .03)
    k.cyl(.0090, .400, bevel=.001, seg=12, m=T(0, .316, z), axis='Y', mat=s['bare'])
    for y, r, h, m_ in ((.146, .0440, .012, 'gold'), (.250, .0455, .012, 'bare'), (.380, .0420, .010, 'bare'), (.500, .0420, .016, 'orange')):
        k.lathe([(0, -h / 2), (r - .0016, -h / 2), (r, -h / 2 + .0016), (r, h / 2 - .0016), (r - .0016, h / 2), (0, h / 2)], 26, m=T(0, y, z), axis='Y', mat=s[m_])
        for i in range(6):
            k.box((.007, h + .001, .012), .002, 1, m=T(0, y, z) @ R(i * 60 + 30, 'Y') @ T(0, 0, r - .004), mat=s['dark'])
    k.node = f'{g}_mag'
    # A big box for a long belt.
    k.box((.078, .118, .104), .008, 2, m=T(-.008, .140, -.092), mat=s['olive'])
    k.box((.082, .122, .016), .005, 2, m=T(-.008, .140, -.044), mat=s['olive'])
    k.box((.0790, .070, .030), .002, 1, m=T(-.008, .140, -.096), mat=s['cream'])
    k.box((.0796, .056, .006), .001, 1, m=T(-.008, .140, -.096), mat=s['orange'])
    for y in (.100, .180):
        k.box((.0800, .010, .100), .003, 1, m=T(-.008, y, -.094), mat=s['black'])
    k.box((.012, .030, .034), .003, 1, m=T(.036, .140, -.050), mat=s['bare'])
    k.tube([Vector((-.040, .204, -.052)), Vector((-.036, .212, -.052)), Vector((.020, .212, -.052)), Vector((.024, .204, -.052))], .0034, 8, mat=s['bare'])
    SOCKETS[g] = dict(barrel=[0, y1, z + .028], lengths={}, mag=[0, .140, -.050], optic=[0, .060, .150], eject=[.050, .060, .020], left=[0, .250, -.078], right=[0, -.012, -.049],
                      stock=[0, -.272, .000], move='barrels', pivot=[0, .250, z], bolt=34)


GUNS = dict(twiceshy=twiceshy, bellringer=bellringer, sawtooth=sawtooth, cloudburst=cloudburst, livewire=livewire, millrace=millrace)


# ---------------------------------------------------------------- pictures and files

def show(sc, k, g, at, bar='standard', mag='mag30'):
    names = {f'{g}_body', f'{g}_bolt', f'{g}_mag', f'{g}_{mag}', f'{g}_barrel_{bar}'}
    for ob in k.parts:
        if ob['node'] in names:
            c = bpy.data.objects.new('c', ob.data)
            c.matrix_world = at
            sc.collection.objects.link(c)


def tris(k, g):
    out = {}
    for ob in k.parts:
        if ob['node'].startswith(g):
            out[ob['node'][len(g) + 1:]] = out.get(ob['node'][len(g) + 1:], 0) + sum(len(p.vertices) - 2 for p in ob.data.polygons)
    return out


def layout(sc, k, guns, path):
    """The guns under each other, from the right side, then one more from behind and above."""
    from PIL import Image
    n = len(guns)
    for i, g in enumerate(guns):
        show(sc, k, g, Matrix.Translation((0, 0, -i * .30)))
    for ob in k.parts:
        ob.hide_render = True
    bl.studio(sc, ground=False)
    sc.objects['sun'].rotation_euler = (math.radians(50), 0, math.radians(60))
    W = 1100
    H = int(W * n * .30 / 1.08)
    bl.camera(sc, (3, .10, -(n - 1) * .15 + .10), (0, .13, -(n - 1) * .15), 50, 1.08 if W >= H else 1.08 * H / W)
    bl.render(sc, f'{path}.0.jpg', W, H, int(os.environ.get('N', 12)))
    ims = [Image.open(f'{path}.0.jpg')]
    bl.camera(sc, (1.25, -1.5, 1.05 - (n - 1) * .15), (0, .10, -(n - 1) * .15), 50, 1.0 if W >= H else 1.08 * H / W)
    bl.render(sc, f'{path}.1.jpg', W, H, int(os.environ.get('N', 12)))
    ims.append(Image.open(f'{path}.1.jpg'))
    im = Image.new('RGB', (W * 2, H))
    for i, a in enumerate(ims):
        im.paste(a, (W * i, 0))
        os.remove(f'{path}.{i}.jpg')
    im.save(path, quality=88)


def build(g, out, size):
    k = Kit()
    GUNS[g](k, MATS)
    names = []
    for ob in k.parts:
        if ob['node'] not in names:
            names.append(ob['node'])
    # Spread the parts out while baking so they don't shade one another.
    shift = {n: Vector((i * 1.5, 0, 0)) for i, n in enumerate(names)}
    for ob in k.parts:
        ob.data.transform(Matrix.Translation(shift[ob['node']]))
    ob, nodes = join(k.parts, g)
    unwrap(ob, .0024, 60)
    raw = bake(ob, size, 6, ao_dist=.06, ao_samples=24, margin=4)
    if 'emit' not in raw:
        # Every gun has the same kinds of pictures, so that the phone builds one shader for all.
        raw['emit'] = np.zeros((8, 8, 3), np.float32)
    maps = pack_maps(raw, .5)
    geo = geometry(ob)
    f = Out()
    mat = f.material(g, maps, quality=(84, 86, 78))
    for p, a in geo.items():
        d = shift[nodes[p]]
        a['position'] = a['position'] - np.array([d.x, d.z, -d.y], np.float32)
        f.node(nodes[p], None, mesh=f.mesh(nodes[p], [f.prim(a, mat)]))
    os.makedirs(out, exist_ok=True)
    f.save(f'{out}/{g}.raw.glb')
    # arsenal.json holds the sockets of all of them: a gun built again takes its old place.
    gl = lambda v: [round(v[0], 4), round(v[2], 4), round(-v[1], 4)]
    path = f'{out}/arsenal.json'
    known = json.load(open(path)) if os.path.exists(path) else {}
    known[g] = {a: (gl(b) if isinstance(b, list) else b) for a, b in SOCKETS[g].items()}
    with open(path, 'w') as h:
        json.dump({n: known[n] for n in GUNS if n in known}, h, separators=(',', ':'))
    print(g, 'triangles', sum(len(a['index']) // 3 for a in geo.values()), 'bytes', os.path.getsize(f'{out}/{g}.raw.glb'), flush=True)
    bpy.data.objects.remove(ob)


MATS = {}


def main():
    out = sys.argv[1]
    guns = sys.argv[2:] or list(GUNS)
    sc = bl.reset()
    MATS.update(more())
    os.makedirs(out, exist_ok=True)
    if os.environ.get('RAW'):
        k = Kit()
        for g in guns:
            GUNS[g](k, MATS)
            print(g, tris(k, g), flush=True)
        layout(sc, k, guns, f'{out}/raw.jpg')
        return
    for g in guns:
        build(g, out, int(os.environ.get('SIZE', 1024)))


if __name__ == '__main__':
    main()
