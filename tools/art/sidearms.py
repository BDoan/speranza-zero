"""The small guns for the hip: a pea shooter, a revolver, a party popper, a flare pistol.

    python -I sidearms.py <out folder>
    RAW=1 python -I sidearms.py <out folder>      only a picture of the plain models
    SOCKETS=1 python -I sidearms.py <out folder>  only the places for hands and parts

Same axes, same hands and the same names of parts as guns.py. They take no sights and no muzzles, and share one file and one
picture. The out folder gets sidearms.raw.glb for pack.mjs and sidearms.json, which goes to public/assets/guns as it is.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Vector

import gunparts
from gunparts import letters, pipe, smooth
from guns import R, SOCKETS, T, guard
from kit import paint
from plain import build, sides


def surfaces():
    s = gunparts.more()
    fine = dict(grime=.35, grime_dist=.02)
    s['pod'] = paint('pod', '#4c8a2e', .42, 0, chips=.12, under='#9fc05a', under_metal=0, edge=.0022, bevel=.0016, scale=26, vary=.4, **fine)
    s['pea'] = paint('pea', '#8fce3c', .28, 0, chips=0, bevel=.0008, scale=30, vary=.18, grime=.2, grime_dist=.01)
    s['leaf'] = paint('leaf', '#2f6b26', .55, 0, chips=.1, under='#7fae3f', under_metal=0, edge=.0016, bevel=.0008, scale=30, vary=.45, **fine)
    s['bone'] = paint('bone', '#e2d6b8', .3, 0, chips=.25, under='#a08a62', under_metal=0, edge=.0016, bevel=.0014, scale=22, vary=.22, **fine)
    s['safety'] = paint('safety', '#e8541a', .4, 0, chips=.5, under='#ffb27a', under_metal=0, edge=.0020, bevel=.0016, scale=20, vary=.12, **fine)
    s['pink'] = paint('pink', '#e8458f', .3, 0, chips=.2, under='#f4d6e2', under_metal=0, edge=.0018, bevel=.0014, scale=22, vary=.1, **fine)
    s['party'] = paint('party', '#ffd23a', .3, 0, chips=.15, under='#ffffff', under_metal=0, edge=.0018, bevel=.0014, scale=22, vary=.08,
                       stripes=('#2f9fd8', .036, (0, .62, .78)), **fine)
    s['foil'] = paint('foil', '#4fd0c4', .2, .8, chips=0, bevel=.0006, scale=40, vary=.4, grime=.2, grime_dist=.01)
    s['paper'] = paint('paper', '#f4efe0', .8, 0, chips=0, bevel=.0006, scale=30, vary=.1, **fine)
    return s


def peashooter(k, s):
    """A pea pod with a brass pipe in its mouth. The peas are in the tin."""
    g = 'peashooter'
    k.node = f'{g}_body'
    at = lambda y: Vector((0, y, .046 + .9 * (y - .045) ** 2))
    fat = lambda y: max(.12, math.sin(math.pi * min(1, max(0, (y + .098) / .262))) ** .55)
    # The pod: open along its upper side.
    secs = []
    for y in np.linspace(-.096, .160, 19):
        c, f = at(y), fat(y)
        gap = 52 + 50 * (1 - f)
        a = np.radians(np.linspace(gap * .9, 360 - gap * .9, 17))
        out = [c + Vector((math.sin(t) * .0200 * f, 0, math.cos(t) * .0265 * f)) for t in a]
        inner = [c + Vector((math.sin(t) * .0165 * f, 0, math.cos(t) * .0230 * f)) for t in a[::-1]]
        secs.append(out + inner)
    k.loft(secs, mat=s['pod'], sharp=50)
    # The seam under it.
    k.tube([at(y) - Vector((0, 0, .0262 * fat(y))) for y in np.linspace(-.094, .158, 14)], [.0012 + .0012 * fat(y) for y in np.linspace(-.094, .158, 14)], 6, mat=s['leaf'])
    for i, r in enumerate((.0112, .0136, .0146, .0142, .0122)):
        c = at(-.054 + i * .0275)
        k.ball(r, 18, 11, m=T(0, c.y, c.z + .0105) @ R(20 * i, 'X'), mat=s['pea'])
    # What it hung on: a star of small leaves and a stalk.
    e = at(-.096)
    for i in range(6):
        m = T(*e) @ R(i * 60 + 12, 'Y')
        k.loft([[m @ Vector((x * w, y, z + d)) for x, d in ((-1, 0), (0, .0018), (1, 0), (0, -.0008))] for y, z, w in
                ((-.002, .002, .0040), (.012, .013, .0068), (.026, .0195, .0050), (.040, .026, .0006))], mat=s['leaf'])
    k.tube(smooth([e + Vector((0, .004, 0)), e + Vector((0, -.016, .003)), e + Vector((.004, -.030, .014)), e + Vector((.010, -.036, .028))], 4), .0036, 8, mat=s['leaf'])
    # The pipe, with a hose clamp round the mouth of the pod.
    pipe(k, s, .0092, .0062, .118, .262, 0, .057, 'brass', 20, .0012, .06)
    k.lathe([(.0092, 0), (.0118, .002), (.0126, .007), (.0118, .010), (.0062, .010)], 20, m=T(0, .254, .057), axis='Y', mat=s['brass'])
    k.cyl(.0135, .010, bevel=.0015, seg=22, m=T(0, .154, .057), axis='Y', mat=s['bare'])
    k.box((.007, .012, .007), .001, 1, m=T(.0150, .154, .057), mat=s['bare'])
    k.cyl(.0038, .008, bevel=.001, seg=8, m=T(.0205, .154, .057), axis='X', mat=s['bare'])
    # A bamboo grip with string round it.
    m = R(13, 'X')
    for z0, z1 in ((-.006, -.040), (-.041, -.074), (-.075, -.103)):
        k.lathe([(.0150, z1), (.0166, z1 + .002), (.0150, z1 + .006), (.0148, z0 - .006), (.0164, z0 - .002), (.0150, z0)], 16, m=m @ T(0, -.006, .014), mat=s['wood'])
    k.box((.028, .062, .018), .006, 2, m=T(0, .004, .016), mat=s['wood2'])
    for i in range(6):
        k.torus(.0156, .0022, 18, 6, m=m @ T(0, -.006, -.034 - i * .0036), mat=s['cord'])
    # A tendril goes round the trigger and curls up in the end.
    curl = [Vector((0, .072 + math.cos(t) * r, -.010 + math.sin(t) * r)) for t, r in zip(np.linspace(-1.9, 7.6, 22), np.linspace(.016, .003, 22))]
    k.tube([Vector((0, .010, -.012)), Vector((0, .012, -.026)), Vector((0, .024, -.036)), Vector((0, .044, -.036))] + curl, [.0030] * 6 + list(np.linspace(.0030, .0014, 20)), 7, mat=s['leaf'])
    k.tube([Vector((0, .034, .012)), Vector((0, .028, -.006)), Vector((0, .034, -.022))], [.0036, .0030, .0020], 7, mat=s['brass'])
    k.box((.005, .050, .016), .002, 1, m=T(0, .058, .012), mat=s['wood2'])
    k.node = f'{g}_bolt'     # a little plunger at the back, it pumps
    k.cyl(.0044, .050, bevel=.001, seg=12, m=T(0, -.092, .078), axis='Y', mat=s['brass'])
    k.ball(.0092, 16, 10, m=T(0, -.122, .078), mat=s['red'])
    k.cyl(.0070, .008, bevel=.0014, seg=14, m=T(0, -.068, .078), axis='Y', mat=s['brass'])
    k.node = f'{g}_mag'      # a tin of peas
    k.lathe([(0, -.074), (.0225, -.074), (.0240, -.072), (.0225, -.069), (.0220, -.066), (.0220, -.014), (.0225, -.011), (.0240, -.008), (.0225, -.006), (0, -.006)], 26, m=T(0, .100, .024), mat=s['bare'])
    k.lathe([(.0226, -.062), (.0226, -.018)], 26, m=T(0, .100, .024), cap=False, mat=s['paper'])
    for x, r in ((1, (0, 1, 0)), (-1, (0, -1, 0))):
        letters(k, 'PEAS', .0160, (x * .0231, .100, -.012), r, (0, 0, 1), s['red'], bend=.0231)
        k.ball(.0042, 10, 7, m=T(x * .0216, .100, -.0285), mat=s['pea'])
    SOCKETS[g] = dict(barrel=[0, .264, .057], lengths={'standard': 0}, mag=[0, .100, -.012], optic=[0, -.004, .082], eject=[.022, .050, .066],
                      left=[0, .022, -.050], right=[0, -.014, -.042], stock=[0, -.360, -.010], bolt=.026, rail=False)


def lastword(k, s):
    """A revolver that ends conversations. The quotation marks close on its grip."""
    g = 'lastword'
    k.node = f'{g}_body'
    # Frame: a top strap over the cylinder, a wall behind it, a bridge below.
    k.prism([(-.040, .010), (-.052, .030), (-.050, .058), (-.034, .074), (-.012, .082), (.092, .082), (.096, .076), (.096, .004), (.082, -.006), (.020, -.008), (-.010, -.002)], .017, .003, 2, mat=s['chrome'])
    k.prism([(-.016, .004), (-.016, .072), (-.006, .078), (.000, .078), (.000, .004)], .042, .004, 2, mat=s['chrome'])
    k.prism([(.074, .006), (.074, .070), (.080, .078), (.096, .078), (.096, .000), (.082, -.004)], .034, .004, 2, mat=s['chrome'])
    # A fat barrel, eight-sided, with a rib of holes on top.
    n = 8
    ring = lambda y, r: [Vector((math.sin(math.pi / 8 + i * math.pi / 4) * r, y, .055 + math.cos(math.pi / 8 + i * math.pi / 4) * r)) for i in range(n)]
    k.loft([ring(.090, .0215), ring(.100, .0225), ring(.196, .0210), ring(.202, .0195)], mat=s['chrome'], sharp=30)
    k.cyl(.0165, .012, bevel=.003, seg=22, m=T(0, .204, .055), axis='Y', mat=s['gold'])
    k.lathe([(.0118, 0), (.0150, 0), (.0150, .0014), (.0118, .0014)], 22, m=T(0, .210, .055), axis='Y', mat=s['steel'], cap=False)
    k.cyl(.0118, .001, bevel=0, seg=20, m=T(0, .2112, .055), axis='Y', mat=s['dark'])
    k.prism([(.088, .074), (.088, .087), (.186, .087), (.196, .078), (.196, .074)], .011, .0015, 1, mat=s['chrome'])
    for i in range(5):
        k.box((.0116, .009, .0045), .0015, 1, m=T(0, .104 + i * .0165, .0805), mat=s['dark'])
    k.prism([(.176, .086), (.192, .086), (.190, .098), (.184, .099)], .0036, .0006, 1, mat=s['red'])
    k.prism([(.098, .034), (.098, .022), (.184, .024), (.190, .030), (.188, .038)], .017, .004, 2, mat=s['chrome'])
    k.cyl(.0050, .076, bevel=.0016, seg=12, m=T(0, .150, .030), axis='Y', mat=s['bare'])
    for d in (-1, 1):
        letters(k, 'LAST WORD', .0118, (d * .0210, .147, .055), (0, d, 0), (0, 0, 1), s['dark'], font='LiberationSerif-Bold')
    # Hammer and trigger.
    k.prism([(-.044, .058), (-.030, .060), (-.024, .076), (-.034, .088), (-.056, .098), (-.066, .095), (-.052, .084), (-.050, .070)], .0095, .002, 2, mat=s['gold'])
    guard(k, s, .038, -.004)
    # A bird's head grip of bone with a quotation mark in brass on each side.
    m = R(17, 'X')
    k.prism([(-.036, .036), (.012, .010), (.008, -.014), (.000, -.044), (.004, -.076), (-.004, -.096), (-.030, -.102), (-.052, -.088), (-.050, -.060), (-.040, -.030), (-.044, -.004)], .013, .003, 2, m=m, mat=s['chrome'])
    for d in (-1, 1):
        k.prism([(-.030, .012), (.004, .004), (.002, -.018), (-.005, -.044), (-.001, -.074), (-.008, -.090), (-.029, -.095), (-.046, -.084), (-.045, -.060), (-.035, -.030), (-.037, -.008)], .013, .005, 3, m=m @ T(.0115 * d, 0, 0), mat=s['bone'])
        letters(k, '”' if d > 0 else '“', .052, tuple(m @ Vector((d * .0186, -.022, -.058))), tuple((m.to_3x3() @ Vector((0, d, 0)))), tuple(m.to_3x3() @ Vector((0, 0, 1))), s['gold'], font='LiberationSerif-Bold')
        k.cyl(.0032, .003, bevel=.0006, seg=10, m=m @ T(.0186 * d, -.020, -.006), axis='X', mat=s['gold'])
    sides(k, s, [(-.008, .016), (.088, .012)], .0205, .0030, 'gold')
    k.node = f'{g}_mag'      # the cylinder: it turns on by one, and comes out to be loaded
    c = T(0, .037, .046)
    k.lathe([(0, -.036), (.0235, -.036), (.0262, -.033), (.0262, .028), (.0235, .034), (.008, .036), (0, .036)], 36, m=c, axis='Y', mat=s['chrome'])
    for i in range(6):
        q = c @ R(i * 60 + 30, 'Y')
        k.cyl(.0052, .040, bevel=.002, seg=10, m=q @ T(0, .014, .0268), axis='Y', mat=s['steel'])
        q = c @ R(i * 60, 'Y')
        k.cyl(.0070, .001, bevel=0, seg=14, m=q @ T(0, .0352, .0155), axis='Y', mat=s['dark'])
        k.cyl(.0078, .003, bevel=.0008, seg=14, m=q @ T(0, -.0372, .0155), axis='Y', mat=s['brass'])
        k.lathe([(.0056, 0), (.0050, .003), (.0026, .0056), (0, .0062)], 12, m=q @ T(0, .0335, .0155), axis='Y', mat=s['copper'])
    SOCKETS[g] = dict(barrel=[0, .211, .055], lengths={'standard': 0}, mag=[0, .037, .046], optic=[0, -.010, .092], eject=[.026, .020, .060],
                      left=[0, .022, -.050], right=[0, -.018, -.042], stock=[0, -.360, -.010], bolt=0, move='turn', pivot=[0, .037, .046], rail=False)


def partypopper(k, s):
    """Pull the string. Everybody is surprised, some of them for good."""
    g = 'partypopper'
    k.node = f'{g}_body'
    # A cannon of card: narrow behind, wide in front.
    prof = [(0, -.066), (.0140, -.066), (.0190, -.062), (.0215, -.050), (.0225, -.030), (.0330, .040), (.0400, .120)]
    k.lathe(prof + [(.0425, .124), (.0425, .130), (.0380, .131), (.0355, .124), (.0300, .070), (0, .068)], 32, m=T(0, .010, .046), axis='Y', mat=s['party'])
    for y, r in ((-.050, .0232), (.074, .0388)):
        k.lathe([(r - .003, -.005), (r + .0012, -.005), (r + .0020, 0), (r + .0012, .005), (r - .003, .005)], 32, m=T(0, .010 + y, .046), axis='Y', cap=False, mat=s['pink'])
    # A crown of cut foil round the muzzle.
    for i in range(16):
        m = T(0, .134, .046) @ R(i * 22.5, 'Y')
        lean = .010 + .006 * (i % 2)
        k.loft([[m @ Vector((x * w, y, z + d)) for x, d in ((-1, 0), (0, .0010), (1, 0), (0, -.0010))] for y, z, w in
                ((0, .0395 + .0022 * (i % 2), .0076), (.016, .0430 + lean * .5, .0080), (.034, .0480 + lean, .0010))], mat=s['foil' if i % 2 else 'pink'])
    for d in (-1, 1):
        letters(k, 'POP!', .034, (d * .0345, .046, .046), (.115, d, 0), (0, 0, 1), s['red'], font='LiberationSans-BoldItalic', roll=.0338)
    # Grip like a bottle, and the string with its ring where a trigger would be.
    m = R(13, 'X')
    k.prism([(-.026, .024), (.020, .024), (.018, -.020), (.013, -.050), (.016, -.092), (-.031, -.096), (-.034, -.060), (-.026, -.026)], .030, .010, 3, m=m, mat=s['pink'])
    for i in range(4):
        k.box((.0315, .034, .0030), .001, 1, m=m @ T(0, -.008, -.036 - i * .014), mat=s['cream'])
    k.cyl(.0055, .014, bevel=.0014, seg=12, m=T(0, .040, .012), mat=s['brass'])
    k.tube(smooth([Vector((0, .040, .008)), Vector((.001, .041, -.004)), Vector((-.001, .039, -.014))], 3), .0016, 6, mat=s['paper'])
    k.torus(.0125, .0022, 22, 8, m=T(0, .038, -.028) @ R(90, 'Y'), mat=s['brass'])
    k.torus(.006, .0016, 14, 7, m=m @ T(0, -.012, -.104) @ R(90, 'Y'), mat=s['brass'])
    k.node = f'{g}_mag'      # the load: a paper lid with streamers behind it
    q = T(0, .098, .046)
    k.lathe([(0, .010), (.012, .0115), (.0310, .008), (.0322, .004), (.0305, -.016), (0, -.018)], 28, m=q, axis='Y', mat=s['paper'])
    r = np.random.default_rng(4)
    for i in range(9):
        a, d = i * 2.4, .007 + .0024 * i
        c = Vector((math.sin(a) * d, .112, .046 + math.cos(a) * d))
        pts = [c + Vector((math.cos(t * 5.2 + a) * .0036, .010 * t * (.7 + .5 * r.random()), math.sin(t * 5.2 + a) * .0036)) for t in np.linspace(-.6, 1.6, 12)]
        k.tube(pts, .0017, 5, flat=.4, mat=s[('pink', 'foil', 'party', 'pea', 'safety')[i % 5]])
    k.node = f'{g}_bolt'     # the knob behind
    k.lathe([(0, -.018), (.0080, -.017), (.0104, -.010), (.0080, -.003), (.0050, .002), (0, .002)], 18, m=T(0, -.054, .046), axis='Y', mat=s['pink'])
    SOCKETS[g] = dict(barrel=[0, .142, .046], lengths={'standard': 0}, mag=[0, .105, .040], optic=[0, -.010, .094], eject=[.030, .060, .060],
                      left=[0, .080, .006], right=[0, -.014, -.042], stock=[0, -.360, -.010], bolt=.030, rail=False)


def cryforhelp(k, s):
    """A flare pistol from a lifeboat. The nearest lake is very small."""
    g = 'cryforhelp'
    k.node = f'{g}_body'
    k.prism([(-.058, .062), (-.066, .046), (-.054, .012), (-.012, .002), (.052, -.002), (.074, .004), (.076, .020), (.022, .024), (.012, .030), (.012, .078), (-.004, .084), (-.040, .080)], .040, .005, 3, mat=s['safety'])
    sides(k, s, [(-.044, .052), (-.020, .018), (.058, .010)], .0202, .0042, 'black', 6)
    k.prism([(-.060, .060), (-.046, .062), (-.040, .080), (-.050, .094), (-.070, .098), (-.066, .084)], .010, .002, 2, mat=s['black'])
    m = R(14, 'X')
    k.prism([(-.026, .012), (.022, .008), (.018, -.020), (.014, -.052), (.017, -.096), (-.034, -.100), (-.036, -.062), (-.028, -.026)], .032, .007, 2, m=m, mat=s['safety'])
    for i in range(5):
        k.box((.0332, .036, .0040), .0012, 1, m=m @ T(0, -.009, -.030 - i * .0135), mat=s['rubber'])
    k.box((.036, .056, .010), .004, 2, m=m @ T(0, -.009, -.103), mat=s['rubber'])
    k.torus(.0085, .0018, 16, 7, m=m @ T(0, -.012, -.114) @ R(90, 'Y'), mat=s['bare'])
    k.tube(smooth([m @ Vector((0, -.012, -.122)), m @ Vector((.010, -.030, -.140)), m @ Vector((.004, -.050, -.122)), m @ Vector((-.008, -.046, -.100)), m @ Vector((-.010, -.036, -.112))], 4), .0024, 6, mat=s['cord'])
    guard(k, s, .034, .002)
    # The barrel tips open on its hinge.
    k.node = f'{g}_barrel_standard'
    k.lathe([(.0170, 0), (.0250, 0), (.0270, .003), (.0270, .118), (.0300, .124), (.0310, .140), (.0290, .144), (.0178, .144), (.0170, .140)], 30, m=T(0, .016, .053), axis='Y', cap=False, mat=s['safety'])
    k.lathe([(.0172, .143), (.0172, .002)], 26, m=T(0, .016, .053), axis='Y', cap=False, mat=s['dark'])
    k.lathe([(0, .050), (.0172, .050)], 26, m=T(0, .016, .053), axis='Y', cap=False, mat=s['dark'])
    for y in (.030, .118):
        k.lathe([(.0262, -.004), (.0286, -.004), (.0286, .004), (.0262, .004)], 30, m=T(0, .016 + y, .053), axis='Y', cap=False, mat=s['black'])
    k.prism([(.020, .028), (.062, .028), (.082, .018), (.082, .008), (.060, .004), (.040, .014), (.020, .020)], .026, .004, 2, mat=s['black'])
    k.cyl(.0060, .042, bevel=.0012, seg=14, m=T(0, .060, .012), axis='X', mat=s['bare'])
    k.box((.006, .014, .010), .002, 1, m=T(0, .150, .085), mat=s['black'])
    for d in (-1, 1):
        letters(k, 'HELP', .0260, (d * .0274, .090, .053), (0, d, 0), (0, 0, 1), s['cream'], roll=.0274)
    k.node = f'{g}_mag'      # the flare: a fat shell with a brass foot
    k.cyl(.0160, .046, bevel=.001, seg=22, m=T(0, .042, .053), axis='Y', mat=s['red'])
    k.lathe([(0, -.004), (.0180, -.004), (.0180, 0), (.0162, .002), (.0162, .012), (0, .012)], 22, m=T(0, .017, .053), axis='Y', mat=s['brass'])
    SOCKETS[g] = dict(barrel=[0, .016, .053], lengths={'standard': .146}, mag=[0, .036, .053], optic=[0, -.010, .092], eject=[.028, .010, .060],
                      left=[0, .022, -.050], right=[0, -.014, -.042], stock=[0, -.360, -.010], bolt=48, move='break', pivot=[0, .060, .012], rail=False)


GUNS = dict(peashooter=peashooter, lastword=lastword, partypopper=partypopper, cryforhelp=cryforhelp)
SHOWN = {g: ('mag', 'standard') for g in GUNS}

if __name__ == '__main__':
    build('sidearms', GUNS, SHOWN, surfaces, 1024, 90)
