"""The plain guns: nothing about them is special, and that is what they cost.

    python -I plain.py <out folder>
    RAW=1 python -I plain.py <out folder>      only a picture of the plain models
    SOCKETS=1 python -I plain.py <out folder>  only the places for hands and parts

Same axes, same hands and the same names of parts as guns.py. Sights and muzzles come from guns.glb. All of them share one
file and one picture, because rivals carry them in every raid. The out folder gets plain.raw.glb for pack.mjs and plain.json,
which goes to public/assets/guns as it is.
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
import guns
from gltf_out import Out, geometry
from guns import R, SOCKETS, T, barrel, grip, guard, mags, rail
from kit import Kit, bake, join, pack_maps, unwrap


def sides(k, s, pts, x, r=.0036, mat='bare', n=8):
    """The same screws and pins on both sides."""
    for d in (-1, 1):
        k.bolts([(x * d, y, z) for y, z in pts], (d, 0, 0), r, .003, n, mat=s[mat])


def iron(k, s, y, z, h=.018):
    """A fixed post at the front, between two ears."""
    k.box((.016, .014, .008), .0015, 1, m=T(0, y, z + .003), mat=s['black'])
    k.box((.0024, .003, h), .0004, 1, m=T(0, y, z + h / 2 + .004), mat=s['bare'])
    for d in (-1, 1):
        k.box((.0024, .010, h * .9), .0008, 1, m=T(.0068 * d, y, z + h / 2 + .003), mat=s['black'])


def clerk(k, s):
    """A pistol: all slide and grip."""
    g = 'clerk9'
    k.node = f'{g}_body'
    k.prism([(-.062, .034), (-.064, .022), (-.050, .008), (.034, .004), (.044, .010), (.150, .010), (.156, .018), (.156, .036)], .030, .003, 2, mat=s['black'])
    m = R(13, 'X')
    k.prism([(-.030, .012), (.022, .008), (.020, -.020), (.016, -.050), (.017, -.092), (-.034, -.096), (-.036, -.060), (-.030, -.026)], .031, .005, 2, m=m, mat=s['black'])
    for d in (-1, 1):
        k.prism([(-.024, -.008), (.014, -.010), (.011, -.050), (.012, -.084), (-.029, -.087), (-.030, -.056)], .006, .002, 2, m=m @ T(.0155 * d, 0, 0), mat=s['wood2'])
        k.cyl(.0036, .003, bevel=.0006, seg=10, m=m @ T(.0190 * d, -.008, -.046), axis='X', mat=s['brass'])
    guard(k, s, .030, .006)
    k.box((.022, .070, .010), .002, 1, m=T(0, .108, .008), mat=s['steel'])
    k.box((.0030, .026, .008), .001, 1, m=T(-.0162, -.016, .024) @ R(-12, 'X'), mat=s['bare'])
    k.box((.0030, .012, .007), .001, 1, m=T(-.0162, .018, .018), mat=s['bare'])
    sides(k, s, [(.040, .020), (.138, .020)], .0152, .0030)
    k.cyl(.0082, .150, bevel=.0006, seg=16, m=T(0, .080, .050), axis='Y', mat=s['bare'])
    k.node = f'{g}_bolt'     # the slide
    k.prism([(-.066, .037), (.156, .037), (.156, .056), (.150, .066), (-.058, .066), (-.066, .060)], .032, .0035, 2, mat=s['steel'])
    for i in range(6):
        for d in (-1, 1):
            k.box((.0020, .0030, .020), .0006, 1, m=T(.0160 * d, -.054 + i * .0068, .051) @ R(-8, 'X'), mat=s['black'])
    k.box((.0025, .044, .014), .001, 1, m=T(.0155, .048, .056), mat=s['bare'])
    k.box((.010, .012, .014), .003, 1, m=T(0, -.067, .048) @ R(-20, 'X'), mat=s['bare'])
    rail(k, s, -.052, .040, .0675, .018)
    k.box((.0040, .012, .010), .001, 1, m=T(0, .144, .070), mat=s['black'])
    k.box((.0042, .0025, .0045), .0005, 1, m=T(0, .1375, .0715), mat=s['orange'])
    for name, h in (('mag20', .010), ('mag30', .062)):
        k.node = f'{g}_{name}'
        k.prism([(-.026, -.050), (.013, -.050), (.014, -.092 - h), (-.030, -.096 - h)], .020, .002, 1, m=m, mat=s['bare'])
        k.prism([(-.035, -.095 - h), (.019, -.091 - h), (.018, -.103 - h), (-.036, -.107 - h)], .029, .003, 2, m=m, mat=s['orange' if name == 'mag20' else 'black'])
    k.node = f'{g}_drum45'
    k.prism([(-.026, -.050), (.013, -.050), (.014, -.120), (-.030, -.120)], .020, .002, 1, m=m, mat=s['bare'])
    k.lathe([(0, -.026), (.040, -.026), (.050, -.020), (.050, .020), (.040, .026), (0, .026)], 24, m=m @ T(0, -.008, -.152), axis='Y', mat=s['black'])
    k.cyl(.010, .056, seg=14, m=m @ T(0, -.008, -.152), axis='Y', mat=s['orange'])
    barrel(k, s, g, .154, .050, .0088, {'compact': .012, 'standard': .030, 'precision': .085}, mat='bare')
    SOCKETS[g] = dict(barrel=[0, .154, .050], lengths={'compact': .012, 'standard': .030, 'precision': .085}, mag=[0, -.010, -.050],
                      optic=[0, -.004, .0735], eject=[.020, .050, .058], left=[0, .026, -.050], right=[0, -.014, -.042],
                      stock=[0, -.360, -.010], bolt=.034, iron=.019)


def biscuit(k, s):
    """Pressed out of a tin: a tube, a magazine and a coat hanger for a stock."""
    g = 'biscuit45'
    k.node = f'{g}_body'
    k.lathe([(0, -.112), (.018, -.112), (.0245, -.106), (.0245, -.098), (.0225, -.096), (.0225, .150), (.0245, .152), (.0245, .166), (.0200, .172), (0, .172)], 24, m=T(0, .010, .034), axis='Y', mat=s['olive'])
    for y in (-.050, .000, .052, .104):
        k.lathe([(.0215, -.005), (.0238, -.002), (.0238, .002), (.0215, .005)], 24, m=T(0, .010 + y, .034), axis='Y', cap=False, mat=s['olive'])
    k.prism([(-.060, .020), (.020, .016), (.060, .012), (.140, .012), (.140, -.004), (.124, -.010), (.030, -.010), (-.048, -.004)], .030, .003, 2, mat=s['olive'])
    k.prism([(.078, -.004), (.122, -.004), (.120, -.048), (.080, -.048)], .031, .003, 2, mat=s['steel'])
    k.box((.0300, .080, .0040), .001, 1, m=T(.0100, .080, .0545) @ R(24, 'Y'), mat=s['steel'])   # the lid over the port
    k.cyl(.0032, .090, seg=8, m=T(.0225, .080, .0490), axis='Y', mat=s['bare'])
    k.box((.004, .052, .016), .001, 1, m=T(.0215, .080, .036), mat=s['bare'])
    sides(k, s, [(-.040, .006), (.028, .002), (.132, .004)], .0152, .0040, 'bare', 6)
    grip(k, s, 'olive', -.018, .002, 12, .098)
    guard(k, s, .024, -.004)
    # Bent wire, from the grip to the shoulder.
    for d in (-1, 1):
        k.tube([Vector((.0255 * d, .030, .024)), Vector((.0255 * d, -.120, .022)), Vector((.0245 * d, -.262, .006)), Vector((.0235 * d, -.272, -.004)),
                Vector((.0225 * d, -.274, -.060)), Vector((.0200 * d, -.274, -.078))], .0042, 8, mat=s['steel'])
        k.box((.0060, .034, .014), .0015, 1, m=T(.0225 * d, .014, .024), mat=s['steel'])
    k.tube([Vector((-.0205, -.274, -.076)), Vector((-.010, -.275, -.090)), Vector((.010, -.275, -.090)), Vector((.0205, -.274, -.076))], .0042, 8, mat=s['steel'])
    # The barrel nut, and a grip out of a broom handle.
    k.lathe([(.010, -.016), (.0205, -.016), (.0225, -.012), (.0225, .010), (.0180, .016), (.010, .016)], 14, m=T(0, .198, .034), axis='Y', angle=360, mat=s['black'])
    k.cyl(.0105, .070, bevel=.001, seg=16, m=T(0, .244, .034), axis='Y', mat=s['steel'])
    k.lathe([(0, .004), (.0130, .004), (.0150, -.004), (.0140, -.028), (.0165, -.056), (.0155, -.072), (0, -.076)], 16, m=T(0, .158, -.006), mat=s['wood'])
    k.box((.026, .032, .010), .002, 1, m=T(0, .158, -.004), mat=s['steel'])
    iron(k, s, .176, .058, .014)
    rail(k, s, -.060, .060, .0600)
    k.box((.012, .120, .006), .001, 1, m=T(0, .000, .0570), mat=s['steel'])
    k.node = f'{g}_bolt'
    k.cyl(.0046, .024, bevel=.001, seg=12, m=T(.032, .058, .034), axis='X', mat=s['bare'])
    k.ball(.0068, 12, 8, m=T(.045, .058, .034), mat=s['bare'])
    mags(k, s, g, (.024, .036), .100, -.044, curve=0.0, mat='steel')
    barrel(k, s, g, .276, .034, .0086, {'compact': .02, 'standard': .10, 'precision': .19}, mat='steel')
    SOCKETS[g] = dict(barrel=[0, .276, .034], lengths={'compact': .02, 'standard': .10, 'precision': .19}, mag=[0, .100, -.044],
                      optic=[0, .000, .0660], eject=[.024, .080, .044], left=[0, .158, -.040], right=[0, -.010, -.044],
                      stock=[0, -.274, -.010], bolt=.050)


def farmhand(k, s):
    """A hunting rifle: one long piece of wood with a bolt."""
    g = 'farmhand30'
    k.node = f'{g}_body'
    # The stock from butt to nose, in rounded slices: y, half width, bottom, top.
    cuts = [(-.330, .0170, -.088, .026), (-.318, .0190, -.092, .030), (-.230, .0185, -.070, .034), (-.140, .0170, -.050, .034), (-.090, .0155, -.044, .024), (-.040, .0155, -.036, .014),
            (.000, .0180, -.026, .020), (.060, .0215, -.022, .030), (.180, .0215, -.018, .030), (.300, .0195, -.010, .030), (.420, .0170, -.002, .030), (.452, .0150, .004, .029), (.462, .0100, .010, .026)]
    secs = []
    for y, w, a, b in cuts:
        c, h = (a + b) / 2, (b - a) / 2
        secs.append([Vector((math.copysign(abs(math.sin(t)) ** .72, math.sin(t)) * w, y, c + math.copysign(abs(math.cos(t)) ** .8, math.cos(t)) * h)) for t in np.linspace(0, 2 * math.pi, 18, endpoint=False)])
    k.loft(secs, mat=s['wood'], sharp=50)
    # The wrist, where the hand goes round.
    m = R(24, 'X')
    k.prism([(-.026, .012), (.020, .006), (.016, -.040), (.010, -.066), (-.022, -.070), (-.032, -.030)], .029, .011, 3, m=m @ T(0, -.014, -.014), mat=s['wood'])
    k.box((.036, .012, .118), .005, 2, m=T(0, -.336, -.031) @ R(1, 'X'), mat=s['red'])
    k.box((.038, .060, .058), .010, 2, m=T(0, -.232, -.006) @ R(5, 'X'), mat=s['cord'])
    for i in range(3):
        k.cyl(.0062, .050, bevel=.001, seg=10, m=T(.0225, -.250 + i * .018, -.004) @ R(4, 'X'), mat=s['brass'])
    # Receiver and sights.
    k.lathe([(0, -.120), (.0140, -.120), (.0172, -.112), (.0172, .112), (.0150, .124), (0, .124)], 20, m=T(0, .052, .040), axis='Y', mat=s['steel'])
    k.box((.004, .066, .018), .002, 1, m=T(.0150, .062, .046), mat=s['bare'])
    k.lathe([(.0088, -.080), (.0138, -.080), (.0104, .080), (.0088, .080)], 18, m=T(0, .248, .040), axis='Y', mat=s['steel'])
    k.cyl(.0096, .210, bevel=.0006, seg=16, m=T(0, .425, .040), axis='Y', mat=s['steel'])
    for y in (.330, .446):
        k.box((.0385 if y < .4 else .0330, .012, .050 if y < .4 else .038), .010, 2, m=T(0, y, .024), mat=s['steel'])
    iron(k, s, .508, .046, .016)
    k.box((.020, .016, .020), .003, 1, m=T(0, .508, .040), mat=s['steel'])
    k.box((.018, .190, .010), .002, 1, m=T(0, .052, .058), mat=s['steel'])
    rail(k, s, -.030, .135, .0650)
    guard(k, s, .030, -.018)
    k.prism([(.056, -.016), (.128, -.014), (.124, -.034), (.062, -.036)], .030, .003, 2, mat=s['steel'])
    sides(k, s, [(.040, .004), (.150, .006)], .0208, .0042, 'bare', 6)
    k.node = f'{g}_bolt'
    k.cyl(.0070, .050, bevel=.001, seg=14, m=T(0, -.086, .040), axis='Y', mat=s['bare'])
    k.tube([Vector((.012, -.022, .042)), Vector((.030, -.024, .032)), Vector((.044, -.034, .010))], .0046, 8, mat=s['bare'])
    k.ball(.0092, 14, 9, m=T(.047, -.036, .004), mat=s['bare'])
    for name, h in (('mag20', .030), ('mag30', .070)):
        k.node = f'{g}_{name}'
        k.prism([(.064, -.020), (.122, -.018), (.121, -.036 - h), (.067, -.040 - h)], .025, .003, 2, mat=s['black'])
        k.prism([(.063, -.040 - h), (.123, -.036 - h), (.122, -.043 - h), (.064, -.047 - h)], .029, .0025, 1, mat=s['orange' if name == 'mag20' else 'bare'])
    k.node = f'{g}_drum45'
    k.box((.024, .054, .060), .003, 1, m=T(0, .094, -.040), mat=s['black'])
    k.lathe([(0, -.030), (.042, -.030), (.052, -.024), (.052, .024), (.042, .030), (0, .030)], 24, m=T(0, .096, -.104), axis='Y', mat=s['black'])
    k.cyl(.012, .064, seg=14, m=T(0, .096, -.104), axis='Y', mat=s['orange'])
    barrel(k, s, g, .528, .040, .0092, {'compact': .06, 'standard': .16, 'precision': .27}, mat='steel')
    SOCKETS[g] = dict(barrel=[0, .528, .040], lengths={'compact': .06, 'standard': .16, 'precision': .27}, mag=[0, .094, -.024],
                      optic=[0, .045, .0710], eject=[.022, .062, .048], left=[0, .290, -.010], right=[0, -.030, -.040],
                      stock=[0, -.336, -.020], bolt=.085)


def postman(k, s):
    """The black rifle that everybody has seen a thousand times."""
    g = 'postman5'
    k.node = f'{g}_body'
    k.prism([(-.090, .030), (.178, .030), (.186, .036), (.186, .060), (-.082, .060), (-.092, .052)], .036, .004, 2, mat=s['black'])
    k.prism([(-.078, .030), (-.084, .012), (-.050, -.002), (.040, -.004), (.054, -.010), (.056, -.040), (.120, -.044), (.124, -.004), (.160, .006), (.176, .030)], .033, .004, 2, mat=s['black'])
    k.box((.0035, .062, .018), .001, 1, m=T(.0175, .074, .044), mat=s['bare'])
    k.box((.0045, .076, .0050), .001, 1, m=T(.0185, .074, .0320), mat=s['steel'])
    k.cyl(.0070, .012, bevel=.002, seg=12, m=T(.0205, .020, .040) @ R(90, 'Y') @ R(0, 'X'), mat=s['steel'])
    k.box((.0030, .020, .006), .001, 1, m=T(-.0180, -.018, .016) @ R(30, 'X'), mat=s['bare'])
    k.box((.0030, .018, .024), .002, 1, m=T(-.0175, .046, .014), mat=s['steel'])
    sides(k, s, [(-.066, .020), (.160, .020), (-.002, .006)], .0168, .0040, 'steel')
    grip(k, s, 'poly', -.020, .002, 16, .100)
    guard(k, s, .024, -.004)
    # The tube, and the stock that slides on it.
    k.cyl(.0135, .150, bevel=.002, seg=16, m=T(0, -.160, .042), axis='Y', mat=s['steel'])
    k.lathe([(.013, -.007), (.0200, -.007), (.0200, .007), (.013, .007)], 12, m=T(0, -.098, .042), axis='Y', mat=s['steel'])
    k.prism([(-.150, .062), (-.150, .024), (-.196, .018), (-.262, -.050), (-.300, -.062), (-.312, -.060), (-.312, .058), (-.300, .063)], .034, .006, 3, mat=s['poly'])
    k.prism([(-.206, .010), (-.284, .010), (-.284, -.040), (-.262, -.036)], .036, .002, 1, mat=s['black'])
    k.box((.036, .012, .122), .005, 2, m=T(0, -.318, .000), mat=s['black'])
    # A round handguard in two ribbed halves.
    prof = [(.018, .000), (.0290, .004)]
    for i in range(10):
        y = .010 + i * .0175
        q = .0290 - i * .00045
        prof += [(q, y), (q, y + .0110), (q - .0028, y + .0125), (q - .0028, y + .0160)]
    prof += [(.0235, .188), (.0140, .194)]
    k.lathe(prof, 20, m=T(0, .192, .044), axis='Y', mat=s['poly'])
    k.lathe([(.014, -.006), (.0300, -.006), (.0310, .000), (.0290, .006), (.014, .006)], 20, m=T(0, .190, .044), axis='Y', mat=s['steel'])
    k.cyl(.0092, .100, bevel=.0006, seg=16, m=T(0, .424, .044), axis='Y', mat=s['steel'])
    k.prism([(.404, .046), (.442, .046), (.436, .078), (.424, .098), (.416, .098)], .010, .002, 1, mat=s['steel'])
    k.box((.026, .034, .026), .004, 2, m=T(0, .423, .042), mat=s['steel'])
    k.box((.0022, .0022, .016), .0004, 1, m=T(0, .420, .104), mat=s['bare'])
    for d in (-1, 1):
        k.box((.0022, .010, .018), .0008, 1, m=T(.0065 * d, .420, .104), mat=s['steel'])
    k.box((.0365, .030, .010), .002, 1, m=T(0, -.060, .061), mat=s['black'])
    rail(k, s, -.070, .176, .0620)
    # Somebody has put their address on it.
    k.box((.0012, .040, .014), .0004, 1, m=T(-.0184, .100, .044), mat=s['orange'])
    k.node = f'{g}_bolt'
    k.box((.040, .014, .007), .002, 1, m=T(0, -.092, .054), mat=s['bare'])
    k.box((.012, .030, .006), .001, 1, m=T(0, -.084, .054), mat=s['bare'])
    mags(k, s, g, (.023, .058), .088, -.040, curve=.30, mat='bare')
    barrel(k, s, g, .470, .044, .0082, {'compact': .03, 'standard': .10, 'precision': .22}, mat='steel')
    SOCKETS[g] = dict(barrel=[0, .470, .044], lengths={'compact': .03, 'standard': .10, 'precision': .22}, mag=[0, .088, -.040],
                      optic=[0, .040, .0680], eject=[.022, .074, .046], left=[0, .286, .010], right=[0, -.012, -.046],
                      stock=[0, -.322, .0], bolt=.045)


def gatecrasher(k, s):
    """A shotgun with a box under it. The box is the good part."""
    g = 'gatecrash12'
    k.node = f'{g}_body'
    k.prism([(-.092, .054), (-.096, .010), (-.060, -.002), (.044, -.006), (.056, -.012), (.150, -.012), (.160, .000), (.210, .006), (.216, .060), (.190, .072), (-.070, .070)], .042, .005, 2, mat=s['sand'])
    k.box((.0045, .100, .026), .002, 1, m=T(.0205, .096, .046), mat=s['bare'])
    k.box((.0435, .012, .070), .002, 1, m=T(0, .012, .032), mat=s['sand'])
    k.box((.0435, .012, .076), .002, 1, m=T(0, .186, .034), mat=s['sand'])
    sides(k, s, [(-.072, .024), (.030, .008), (.172, .020), (.202, .050)], .0214, .0046, 'black', 6)
    k.box((.0030, .034, .008), .001, 1, m=T(-.0220, -.004, .026) @ R(-24, 'X'), mat=s['orange'])
    grip(k, s, 'poly', -.024, .000, 14, .104)
    guard(k, s, .024, -.006)
    # A skeleton stock with rubber on the end.
    k.tube([Vector((0, -.088, .052)), Vector((0, -.200, .050)), Vector((0, -.300, .044))], .0100, 10, flat=.8, mat=s['black'])
    k.tube([Vector((0, -.092, .014)), Vector((0, -.190, -.020)), Vector((0, -.300, -.070))], .0090, 10, flat=.8, mat=s['black'])
    k.box((.034, .022, .140), .009, 3, m=T(0, -.310, -.012), mat=s['poly'])
    k.box((.036, .086, .020), .008, 2, m=T(0, -.196, .062), mat=s['cord'])
    # Forend, barrel and gas tube.
    k.prism([(.216, .004), (.234, -.010), (.378, -.004), (.388, .006), (.388, .040), (.216, .044)], .050, .011, 3, mat=s['poly'])
    for i in range(6):
        k.box((.0515, .010, .024), .002, 1, m=T(0, .246 + i * .023, .012), mat=s['black'])
    k.cyl(.0135, .230, bevel=.0008, seg=20, m=T(0, .325, .052), axis='Y', mat=s['steel'])
    k.cyl(.0090, .170, bevel=.0008, seg=14, m=T(0, .300, .076), axis='Y', mat=s['black'])
    k.box((.030, .026, .050), .005, 2, m=T(0, .396, .062), mat=s['steel'])
    iron(k, s, .398, .086, .014)
    rail(k, s, -.050, .150, .0730)
    k.node = f'{g}_bolt'
    k.box((.024, .012, .010), .002, 1, m=T(.031, .104, .048), mat=s['bare'])
    k.cyl(.0062, .020, bevel=.002, seg=12, m=T(.047, .104, .048), axis='X', mat=s['orange'])
    for name, h in (('mag20', .090), ('mag30', .150)):
        k.node = f'{g}_{name}'
        n = 7
        secs = []
        for i in range(n):
            t = i / (n - 1)
            c = Vector((0, .096 + .034 * (t * h / .15) ** 2, .000 - (h + .012) * t))
            q = T(*c) @ R(-math.degrees(.42 * t * h / .15) * -1, 'X')
            secs.append([q @ Vector((x * .0148, y * .040, 0)) for x, y in ((-1, 1), (-.4, 1.08), (.4, 1.08), (1, 1), (1, -1), (.4, -1.08), (-.4, -1.08), (-1, -1))])
        k.loft(secs, mat=s['black'], sharp=30)
        for i in range(1, n - 1):
            c = sum(secs[i], Vector()) / 8
            for d in (-1, 1):
                k.cyl(.0085, .0030, bevel=.0006, seg=10, m=T(.0148 * d, c.y, c.z), axis='X', mat=s['red'])
        c = sum(secs[-1], Vector()) / 8
        k.box((.036, .092, .010), .003, 1, m=T(*c) @ R(math.degrees(.42 * h / .15), 'X'), mat=s['orange' if name == 'mag20' else 'black'])
    k.node = f'{g}_drum45'
    k.box((.030, .078, .070), .003, 1, m=T(0, .096, -.022), mat=s['black'])
    k.lathe([(0, -.038), (.060, -.038), (.072, -.030), (.072, .030), (.060, .038), (0, .038)], 28, m=T(0, .098, -.112), axis='Y', mat=s['black'])
    for i in range(10):
        k.cyl(.0098, .080, bevel=.001, seg=10, m=T(0, .098, -.112) @ R(i * 36, 'Y') @ T(0, 0, .054), axis='Y', mat=s['red'])
    barrel(k, s, g, .438, .052, .0132, {'compact': .02, 'standard': .10, 'precision': .20}, mat='steel')
    SOCKETS[g] = dict(barrel=[0, .438, .052], lengths={'compact': .02, 'standard': .10, 'precision': .20}, mag=[0, .096, -.006],
                      optic=[0, .045, .0790], eject=[.026, .096, .050], left=[0, .300, -.004], right=[0, -.014, -.044],
                      stock=[0, -.320, -.010], bolt=.070)


def porter(k, s):
    """A machine gun: heavy, hungry and proud of it."""
    g = 'porter60'
    k.node = f'{g}_body'
    k.prism([(-.120, .066), (-.124, .010), (-.080, -.004), (.040, -.008), (.056, -.014), (.170, -.014), (.180, .000), (.232, .002), (.240, .066)], .050, .004, 2, mat=s['olive'])
    k.prism([(-.100, .066), (.200, .066), (.206, .074), (.196, .092), (-.080, .092), (-.100, .082)], .046, .006, 2, mat=s['steel'])   # the lid
    for i in range(4):
        k.box((.0475, .008, .014), .002, 1, m=T(0, .070 + i * .030, .080), mat=s['olive'])
    k.cyl(.0070, .056, bevel=.001, seg=12, m=T(0, .204, .072), axis='X', mat=s['bare'])
    k.box((.006, .110, .030), .002, 1, m=T(.0250, .100, .044), mat=s['bare'])
    k.box((.020, .092, .008), .002, 1, m=T(-.0320, .100, .058), mat=s['steel'])      # where the belt goes in
    sides(k, s, [(-.100, .030), (-.060, .012), (.190, .016), (.222, .050), (.222, .016)], .0252, .0046, 'bare', 6)
    grip(k, s, 'poly', -.024, .000, 13, .104)
    guard(k, s, .024, -.008)
    k.prism([(-.120, .062), (-.120, .004), (-.180, -.014), (-.290, -.066), (-.320, -.066), (-.326, .056), (-.300, .066)], .040, .010, 3, mat=s['wood2'])
    k.box((.042, .014, .128), .005, 2, m=T(0, -.330, -.004), mat=s['black'])
    k.box((.044, .012, .080), .003, 1, m=T(0, -.180, .024), mat=s['cord'])
    # A jacket full of holes, a barrel in it, and a handle to carry it all.
    k.lathe([(.017, -.120), (.0275, -.120), (.0285, -.114), (.0285, .112), (.0265, .120), (.017, .120)], 24, m=T(0, .360, .038), axis='Y', mat=s['black'])
    for i in range(7):
        for a in range(0, 360, 45):
            k.cyl(.0070, .0018, bevel=.0004, seg=10, m=T(0, .268 + i * .030, .038) @ R(a + (22.5 if i % 2 else 0), 'Y') @ T(0, 0, .0282), mat=s['poly'])
    k.cyl(.0130, .090, bevel=.0008, seg=18, m=T(0, .505, .038), axis='Y', mat=s['steel'])
    k.box((.030, .024, .044), .004, 2, m=T(0, .486, .042), mat=s['steel'])
    k.prism([(.474, .062), (.500, .062), (.494, .104), (.480, .104)], .008, .0015, 1, mat=s['steel'])
    k.tube([Vector((-.012, .236, .070)), Vector((-.034, .240, .098)), Vector((-.040, .250, .112))], .0045, 8, mat=s['steel'])
    k.cyl(.0110, .092, bevel=.003, seg=14, m=T(-.040, .282, .114), axis='Y', mat=s['wood2'])
    for d in (-1, 1):
        k.tube([Vector((.016 * d, .470, .008)), Vector((.024 * d, .340, -.006)), Vector((.023 * d, .262, -.010))], [.0062, .0056, .0050], 8, mat=s['steel'])
        k.box((.012, .030, .012), .003, 1, m=T(.023 * d, .254, -.010), mat=s['black'])
    k.box((.050, .026, .022), .004, 1, m=T(0, .474, .010), mat=s['steel'])
    k.prism([(.206, .004), (.244, .004), (.240, -.072), (.214, -.072)], .030, .008, 2, mat=s['poly'])
    rail(k, s, -.070, .060, .0940)
    k.node = f'{g}_bolt'
    k.cyl(.0052, .030, bevel=.001, seg=12, m=T(.040, .060, .030), axis='X', mat=s['bare'])
    k.ball(.0092, 14, 8, m=T(.058, .060, .030), mat=s['bare'])
    def belt(z0, n):
        # A few rounds climb out of the box into the side of the gun.
        for i in range(n):
            t = i / (n - 1)
            m = T(-.030 - .014 * math.sin(t * math.pi), .100, z0 + (.052 - z0) * t)
            k.cyl(.0052, .046, bevel=.0008, seg=10, m=m, axis='Y', mat=s['brass'])
            k.cyl(.0046, .020, r2=.0010, seg=10, m=m @ T(0, .033, 0), axis='Y', mat=s['bare'])
    for name, h, w in (('mag20', .078, .060), ('mag30', .104, .078)):
        k.node = f'{g}_{name}'
        k.box((w, .120, h), .006, 2, m=T(-.006, .100, -.018 - h / 2), mat=s['olive'])
        k.box((w + .004, .124, .012), .003, 1, m=T(-.006, .100, -.024), mat=s['black'])
        k.box((w + .003, .020, h * .7), .002, 1, m=T(-.006, .100, -.024 - h * .5), mat=s['orange' if name == 'mag20' else 'steel'])
        belt(-.020, 7)
    k.node = f'{g}_drum45'
    k.lathe([(0, -.056), (.066, -.056), (.076, -.046), (.076, .046), (.066, .056), (0, .056)], 28, m=T(-.004, .100, -.090), axis='Y', mat=s['olive'])
    k.cyl(.020, .118, bevel=.003, seg=16, m=T(-.004, .100, -.090), axis='Y', mat=s['orange'])
    for a in range(0, 360, 60):
        k.box((.010, .114, .005), .001, 1, m=T(-.004, .100, -.090) @ R(a, 'Y') @ T(0, 0, .076), mat=s['black'])
    belt(-.020, 7)
    barrel(k, s, g, .550, .038, .0112, {'compact': .04, 'standard': .13, 'precision': .24}, mat='steel')
    SOCKETS[g] = dict(barrel=[0, .550, .038], lengths={'compact': .04, 'standard': .13, 'precision': .24}, mag=[0, .100, -.020],
                      optic=[0, -.005, .1000], eject=[.028, .100, .040], left=[0, .228, -.040], right=[0, -.014, -.044],
                      stock=[0, -.334, .0], bolt=.070)


GUNS = dict(clerk9=clerk, biscuit45=biscuit, farmhand30=farmhand, postman5=postman, gatecrash12=gatecrasher, porter60=porter)
SHOWN = dict(clerk9=('mag20', 'standard'), biscuit45=('mag30', 'standard'), farmhand30=('mag20', 'standard'),
             postman5=('mag30', 'standard'), gatecrash12=('mag30', 'standard'), porter60=('mag30', 'standard'))


def places(path, names):
    gl = lambda v: [round(v[0], 4), round(v[2], 4), round(-v[1], 4)]
    js = {n: {a: (gl(b) if isinstance(b, list) else b) for a, b in SOCKETS[n].items()} for n in names}
    json.dump(js, open(path, 'w'))


def build(file, makers, shown, surfaces, size=2048, lens=50):
    """Makes all guns of one file. sidearms.py uses this too."""
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    sc = bl.reset()
    s = surfaces()
    k = Kit()
    for f in makers.values():
        f(k, s)
    places(f'{out}/{file}.json', makers)
    if os.environ.get('SOCKETS'):
        return
    if os.environ.get('RAW'):
        picture(sc, k, s, f'{out}/raw.jpg', shown, lens)
        return
    # Spread the parts out while baking so they don't shade one another.
    names = list(dict.fromkeys(ob['node'] for ob in k.parts))
    shift = {n: Vector(((i % 7) * 1.5, 0, (i // 7) * 1.5)) for i, n in enumerate(names)}
    for ob in k.parts:
        ob.data.transform(Matrix.Translation(shift[ob['node']]))
    ob, nodes = join(k.parts, file)
    unwrap(ob, .0014, 60)
    maps = pack_maps(bake(ob, int(os.environ.get('SIZE', size)), 6, ao_dist=.06, ao_samples=24, margin=5), .5)
    g = Out()
    mat = g.material(file, maps, quality=(82, 84, 76))
    total = 0
    for p, a in geometry(ob).items():
        d = shift[nodes[p]]
        a['position'] = a['position'] - np.array([d.x, d.z, -d.y], np.float32)
        total += len(a['index']) // 3
        g.node(nodes[p], None, mesh=g.mesh(nodes[p], [g.prim(a, mat)]))
    g.save(f'{out}/{file}.raw.glb')
    print('triangles', total, 'bytes', os.path.getsize(f'{out}/{file}.raw.glb'))


def picture(sc, k, s, path, shown, lens):
    """All of them side by side, with sight and muzzle."""
    guns.extras(k, s)
    close = 50 / lens       # small guns stand closer together, and the camera looks closer
    for i, (g, (mag, bar)) in enumerate(shown.items()):
        so = SOCKETS[g]
        at = T(0, .05 + (-.47 if i % 2 else .47) * close ** 1.6, 1.42 - (i // 2) * .34 * close)
        for ob in list(k.parts):
            n = ob['node']
            if n in (f'{g}_body', f'{g}_bolt', f'{g}_{mag}', f'{g}_barrel_{bar}'):
                m = at
            elif n == 'optic_iron' and so.get('rail', True):
                m = at @ T(*so['optic']) @ T(0, so.get('iron', 0), 0)
            elif n == 'muzzle_flash' and so.get('rail', True):
                m = at @ T(*(Vector(so['barrel']) + Vector((0, so['lengths'][bar], 0))))
            else:
                continue
            c = bpy.data.objects.new('c', ob.data)
            c.matrix_world = m
            sc.collection.objects.link(c)
    for ob in k.parts:
        ob.hide_render = True
    bl.studio(sc, ground=False)
    sc.objects['sun'].rotation_euler = (math.radians(50), 0, math.radians(60))
    bl.camera(sc, (3.2, -.30, 1.45), (0, .14, 1.07) if lens == 50 else (0, .10, 1.32), lens)
    bl.render(sc, path, 1700, 1000, 20)


if __name__ == '__main__':
    build('plain', GUNS, SHOWN, guns.surfaces)
