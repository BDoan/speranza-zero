"""The odd parts: sights, muzzles, barrels and magazines that nobody should have built.

    python -I oddities.py <out folder> [part …]
    RAW=1 python -I oddities.py <out folder> [part …]      only a picture of the plain models

Same axes as guns.py: muzzle along +Y, up +Z. Every part sits on its own origin: sights on the rail,
muzzles on the end of the barrel, barrels on the front of the gun, magazines in the well. One file and
one picture for all of them, loaded when somebody carries one:

    <kind>_<id>           what never moves
    <kind>_<id>_move      what does: a cock that turns, a slide, a crank, a fish (see `MOVES`)
    <kind>_<id>_pop       a second thing that moves
    <kind>_<id>_glass     what one can see through

The out folder gets oddities.raw.glb for pack.mjs and oddities.json, which goes to public/assets/guns.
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
from gunparts import more, pipe, smooth
from guns import R, T
from kit import Kit, Nodes, bake, cloth, drop_hidden, finish, glow, join, lens, pack_maps, paint, rays_from, srgb, surface_tree, unwrap

V = Vector


def S(x, y=None, z=None):
    return Matrix.Diagonal((x, x if y is None else y, x if z is None else z, 1))


# ---------------------------------------------------------------- surfaces of their own

# Materials that wind round a part's own axis have to know where it lies while everything is baked side by side.
WRAPPED = []


def knit(name, yarns, around=26, row=.0062):
    """Knitted wool: rows of stitches round the Y axis, with a pattern worked in. yarns: four colours."""
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    at = n.new('Mapping', Vector=n.new('TexCoord').outputs['Object'])
    WRAPPED.append(at)
    p = n.new('SeparateXYZ', Vector=at.outputs[0]).outputs
    u = n.math('MULTIPLY', n.math('DIVIDE', n.math('ARCTAN2', p[2], p[0]), 2 * math.pi), around)
    u = n.math('ADD', u, around)
    v = n.math('ADD', n.math('DIVIDE', p[1], row), 40)
    half = n.math('ABSOLUTE', n.math('SUBTRACT', n.math('FRACT', u), .5))
    # Every stitch is a V: two strands that lean towards each other.
    v = n.math('ADD', v, n.math('MULTIPLY', half, 1.1))
    strand = n.math('SINE', n.math('MULTIPLY', n.math('FRACT', n.math('MULTIPLY', u, 2)), math.pi))
    rung = n.math('SINE', n.math('MULTIPLY', n.math('FRACT', v), math.pi))
    h = n.math('POWER', n.math('MULTIPLY', strand, rung), .55)
    # The pattern goes by whole stitches.
    cu, cv = n.math('FLOOR', u), n.math('FLOOR', v)
    ping = n.math('PINGPONG', cu, 3)
    band = n.math('MODULO', cv, 11)
    zig = n.math('COMPARE', n.math('ADD', ping, 1), band, .5)
    zag = n.math('COMPARE', n.math('ADD', ping, 2), band, .5)
    line = n.math('GREATER_THAN', band, 7.5)
    c = n.mix(zig, srgb(yarns[0]), srgb(yarns[1]))
    c = n.mix(zag, c, srgb(yarns[2]))
    c = n.mix(line, c, srgb(yarns[3]))
    c = n.mix(n.math('MULTIPLY', n.math('SUBTRACT', 1, h), .72), c, (.012, .008, .008))
    c = n.mix(n.math('MULTIPLY', n.ramp(n.noise(900, 2), .3, .8), .22), c, (.9, .86, .78))
    c = n.mix(n.math('MULTIPLY', n.ramp(n.noise(40, 4), .5, .8), .3), c, srgb('#3a2f22'))
    b = n.new('Bump', Strength=.9, Distance=.0030, Height=h)
    return finish(m, c, .94, 0.0, b.outputs[0])


def tartan(name, base, dark, light, w=.030):
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    p = n.new('SeparateXYZ', Vector=n.coord()).outputs

    def stripes(v, at, wide):
        f = n.math('FRACT', n.math('ADD', n.math('DIVIDE', v, w), 10 + at))
        return n.math('LESS_THAN', f, wide)
    c = srgb(base)
    for axis in (1, 2):
        c = n.mix(n.math('MULTIPLY', stripes(p[axis], .1, .34), .62), c, srgb(dark))
    for axis in (1, 2):
        c = n.mix(n.math('MULTIPLY', stripes(p[axis], .66, .055), .85), c, srgb(light))
    e = n.edge(.0030)
    e = n.math('MULTIPLY', e, n.ramp(n.noise(110, 5, .7), .42, .55))
    c = n.mix(e, c, srgb('#8d8980'))
    g = n.math('MULTIPLY', n.ramp(n.ao(.03, 8), .95, .35), .55)
    c = n.mix(g, c, srgb('#2b241c'))
    nr = n.new('Bevel', {'samples': 4}, Radius=.0016).outputs[0]
    return finish(m, c, n.lerp(e, n.math('ADD', .36, n.math('MULTIPLY', n.noise(24), .16)), .45), n.lerp(e, 0.0, .7), nr)


def mist(name):
    """The inside of a crystal ball: something violet that never quite takes shape."""
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    a = n.noise(34, 5, .62, n.coord((1, 1, 1.6)), 3.4)
    b = n.noise(60, 4, .6, n.coord((1.5, 1, 1), offset=(3, 1, 2)), 2.2)
    c = n.mix(n.ramp(a, .34, .60), srgb('#1a0b3c'), srgb('#7a2bd8'))
    c = n.mix(n.math('MULTIPLY', n.ramp(b, .50, .70), .8), c, srgb('#3fd6e6'))
    c = n.mix(n.ramp(n.math('MULTIPLY', a, b), .30, .42), c, srgb('#ffd9ff'))
    e = n.mix(1.0, c, (.62, .62, .62), 'MULTIPLY')
    return finish(m, n.mix(1.0, c, (.35, .35, .35), 'MULTIPLY'), .05, 0.0, None, e)


def flame(name):
    """Blue at the wick, white in the middle, orange at the tip."""
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    z = n.new('SeparateXYZ', Vector=n.coord()).outputs[2]
    c = n.mix(n.ramp(z, .0705, .0760), srgb('#3a63ff'), srgb('#fff0b0'))
    c = n.mix(n.ramp(z, .0790, .0930), c, srgb('#ff7a1c'))
    return finish(m, n.mix(1.0, c, (.4, .4, .4), 'MULTIPLY'), .5, 0.0, None, c)


def surfaces():
    s = more()
    fine = dict(grime=.45, grime_dist=.03)
    glossy = dict(chips=.25, under='#e9dcc6', under_metal=0, edge=.0016, bevel=.0016, vary=.10, **fine)
    s['crimson'] = paint('crimson', '#a3171f', .26, 0, chips=.55, under='#8d8980', edge=.0022, bevel=.0014, scale=17, vary=.25, **fine)
    s['ivory'] = paint('ivory', '#e4d6b4', .34, 0, chips=0, vary=.35, grime=.7, grime_color='#5a3c1c', grime_dist=.012, bevel=.0008, scale=60)
    s['pearl'] = paint('pearl', '#e9dfe2', .16, 0, chips=.12, under='#8f7f66', under_metal=0, edge=.0014, bevel=.0014, scale=30, vary=.12, **fine)
    s['redhide'] = cloth('redhide', '#7e1420', .5, fold=.25, vary=.45, grime=.5)
    s['tassel'] = cloth('tassel', '#b3182a', .85, weave=1, vary=.5, grime=.5)
    s['bronze'] = paint('bronze', '#8a6233', .36, .9, chips=.75, under='#e0ab5a', under_metal=1, under_rough=.24, edge=.0026, vary=.55,
                        grime=.95, grime_color='#2c7262', grime_dist=.022, bevel=.0012, scale=30)
    s['patina'] = paint('patina', '#3f8574', .62, .35, chips=.8, under='#c98a4c', under_metal=1, under_rough=.3, edge=.0024, vary=.5,
                        grime=.6, grime_color='#17322b', grime_dist=.016, bevel=.0010, scale=36)
    s['horn'] = paint('horn', '#2a1f1a', .34, 0, chips=.3, under='#a08a6a', under_metal=0, edge=.0016, vary=.6, grime=.3, bevel=.001, scale=50)
    s['silver'] = paint('silver', '#bdb9ae', .24, 1.0, chips=0, vary=.35, grime=.85, grime_color='#1a1a1c', grime_dist=.012, bevel=.0010, scale=30)
    s['wax'] = paint('wax', '#ecdfc0', .42, 0, chips=0, vary=.18, grime=.35, grime_color='#a9803c', grime_dist=.010, bevel=.0012, scale=40)
    s['pig'] = paint('pig', '#e98f9c', .16, 0, scale=14, **glossy)
    s['snout'] = paint('snout', '#d4687c', .2, 0, scale=16, **glossy)
    s['blue'] = paint('blue', '#27509c', .2, 0, chips=.3, under='#e9dcc6', under_metal=0, edge=.0014, bevel=.0010, scale=20, vary=.2, **fine)
    s['yellow'] = paint('yellow', '#e2a81f', .38, 0, chips=.55, under='#6b4a2a', under_metal=0, edge=.0020, bevel=.0014, scale=18, vary=.2, **fine)
    s['white'] = paint('white', '#efe7d8', .3, 0, chips=.2, under='#8f7f66', under_metal=0, edge=.0014, bevel=.0010, scale=20, vary=.12, **fine)
    s['fish'] = paint('fish', '#ff7a14', .3, 0, chips=0, vary=.5, grime=.35, grime_color='#b82a08', grime_dist=.006, bevel=.0010, scale=120)
    s['fin'] = paint('fin', '#ffb04a', .4, 0, chips=0, vary=.5, grime=.4, grime_color='#e04a08', grime_dist=.005, bevel=0, scale=160)
    s['gravel'] = paint('gravel', '#8a6fae', .7, 0, chips=0, vary=1.0, grime=.6, grime_dist=.005, bevel=0, scale=120, bump=1, bump_scale=260)
    s['weed'] = paint('weed', '#3f9a3c', .5, 0, chips=0, vary=.6, grime=.4, grime_dist=.008, bevel=0, scale=60)
    s['coral'] = paint('coral', '#e8836a', .6, 0, chips=0, vary=.4, grime=.6, grime_dist=.006, bevel=.0006, scale=60)
    s['crust'] = paint('crust', '#b9742c', .62, 0, chips=.7, under='#e9cf9a', under_metal=0, under_rough=.8, edge=.0030, vary=.75, grime=.55, grime_color='#4a240a',
                       grime_dist=.01, bevel=.0016, scale=34, bump=.6, bump_scale=240)
    s['cork'] = paint('cork', '#c08e58', .85, 0, chips=0, vary=.7, grime=.5, grime_dist=.01, bevel=.0014, scale=90, bump=.9, bump_scale=320)
    s['tongue'] = paint('tongue', '#a8283a', .3, 0, chips=0, vary=.3, grime=.5, grime_dist=.008, bevel=.0012, scale=50)
    s['apple'] = paint('apple', '#b51f24', .22, 0, chips=0, vary=.6, grime=.3, bevel=.001, scale=26)
    s['wool'] = knit('wool', ('#e9dcc0', '#b3262c', '#1d6f70', '#d99a22'))
    s['cuff'] = knit('cuff', ('#1d6f70', '#1d6f70', '#1d6f70', '#1d6f70'), 30, .0085)
    s['fluff'] = paint('fluff', '#cf2a30', .97, 0, chips=0, vary=.9, scale=170, grime=.7, grime_color='#4a0a10', grime_dist=.008, bevel=0, bump=1, bump_scale=620)
    s['strand'] = cloth('strand', '#d99a22', .95, weave=2, fold=.3, vary=.5)
    s['plaid'] = tartan('plaid', '#b5202a', '#20243a', '#f1dfa8')
    s['mist'] = mist('mist')
    s['flame'] = flame('flame')
    s['throat'] = glow('throat', '#ff5a12')
    s['amber'] = glow('amber', '#ffb21e')
    s['lens'] = lens('violet', '#5b3f9a', .05)
    s['glass'] = paint('clear', '#a9d8e4', .06, 0, chips=0, vary=0, grime=0, bevel=0, scale=5)
    return s


# ---------------------------------------------------------------- shapes

def ellipse(y, w, up, down=None, z=0.0, n=14, p=2.0, x=0.0):
    """A cross-section at `y`. p above 2 is boxier. up and down: how far it goes above and below `z`."""
    down = up if down is None else down
    out = []
    for i in range(n):
        a = 2 * math.pi * i / n
        c, d = math.cos(a), math.sin(a)
        out.append(V((x + w * math.copysign(abs(c) ** (2 / p), c), y, z + (up if d > 0 else down) * math.copysign(abs(d) ** (2 / p), d))))
    return out


def flat(pts, scale=1.0, y=0.0, z=0.0):
    return [(y + a * scale, z + b * scale) for a, b in pts]


def cone(k, s, a, b, r, mat, seg=7, tip=.0004, node=None):
    a, b = V(a), V(b)
    q = (b - a).normalized().to_track_quat('Z', 'Y').to_matrix().to_4x4()
    k.lathe([(0, 0), (r, 0), (r * .72, (b - a).length * .5), (tip, (b - a).length)], seg, m=Matrix.Translation(a) @ q, mat=s[mat], node=node)


def tassel(k, s, at, L=.022, r=.0048, mat='tassel'):
    m = T(*at)
    k.lathe([(0, 0), (r * .5, -.0006), (r * .8, -.003), (r * .55, -.0052)], 10, m=m, mat=s['gold'])
    k.lathe([(r * .55, -.0050), (r * .9, -.0080), (r * 1.05, -L), (0, -L)][::-1], 10, m=m, mat=s[mat])


def neck(k, s, mat='steel', w=.0255, d=.054, h=.034):
    """The piece of an ordinary magazine that goes into the gun."""
    k.box((w, d, h), .0024, 1, m=T(0, 0, .012 - h / 2), mat=s[mat])


# ---------------------------------------------------------------- sights

LETTERS = {
    'N': [(-3.5, -4.5), (-1.9, -4.5), (-1.9, 1.2), (1.9, -4.5), (3.5, -4.5), (3.5, 4.5), (1.9, 4.5), (1.9, -1.2), (-1.9, 4.5), (-3.5, 4.5)],
    'E': [(-3, -4.5), (3, -4.5), (3, -2.9), (-1.2, -2.9), (-1.2, -.8), (2.2, -.8), (2.2, .8), (-1.2, .8), (-1.2, 2.9), (3, 2.9), (3, 4.5), (-3, 4.5)],
    'S': [(-3, -4.5), (3, -4.5), (3, .9), (-1.2, .9), (-1.2, 2.9), (3, 2.9), (3, 4.5), (-3, 4.5), (-3, -.9), (1.2, -.9), (1.2, -2.9), (-3, -2.9)],
    'W': [(-4.5, 4.5), (-2.9, -4.5), (-1.3, -4.5), (0, -.5), (1.3, -4.5), (2.9, -4.5), (4.5, 4.5), (2.9, 4.5), (2.0, -1.0), (.7, 2.8), (-.7, 2.8), (-2.0, -1.0), (-2.9, 4.5)]
}


def weathercock(k, s):
    """Off a church roof. It has stopped caring about the wind."""
    n = 'optic_weathercock'
    k.node = n
    k.box((.030, .036, .009), .002, 1, m=T(0, 0, .0045), mat=s['steel'])
    k.box((.037, .011, .007), .0015, 1, m=T(0, 0, .0045), mat=s['bare'])
    k.lathe([(0, .009), (.0135, .009), (.0140, .0115), (.0108, .0135), (.0062, .0155), (.0044, .0190), (.0044, .0275), (.0068, .0292), (.0068, .0322), (.0032, .0345), (0, .0350)], 18, mat=s['gold'])
    z = .0232
    for a, letter in ((0, 'N'), (-90, 'E'), (180, 'S'), (90, 'W')):
        m = R(a, 'Z')
        k.cyl(.0013, .019, bevel=0, seg=6, m=m @ T(0, .0125, z), axis='Y', mat=s['gold'])
        k.prism(flat(LETTERS[letter], .00115), .0026, .0004, 1, m=m @ T(0, .0265, z), mat=s['gold'])
    # The cock, looking along the arrow.
    k.node = f'{n}_move'
    z = .0395
    k.cyl(.0036, .0100, bevel=.0008, seg=12, m=T(0, 0, z), mat=s['gold'])
    k.cyl(.0016, .098, bevel=.0003, seg=8, m=T(0, .002, z), axis='Y', mat=s['bronze'])
    k.prism([(.044, z - .0085), (.066, z), (.044, z + .0085), (.049, z)], .0042, .0008, 1, mat=s['gold'])
    k.prism([(-.040, z), (-.049, z + .0085), (-.060, z + .0085), (-.052, z), (-.060, z - .0085), (-.049, z - .0085)], .0032, .0006, 1, mat=s['gold'])
    u, z = .0112, z + .0010
    body = [(-1.25, 1.55), (-.65, .92), (.3, .78), (1.1, 1.15), (1.62, 1.95), (1.72, 2.8), (1.78, 3.45), (1.55, 3.88), (1.1, 4.0), (.74, 3.7), (.66, 3.1), (.3, 2.62), (-.35, 2.4), (-1.0, 2.5), (-1.5, 2.3)]
    k.prism(flat(body, u, 0, z), .0112, .0034, 2, mat=s['bronze'])
    for sx in (-1, 1):
        # A wing in three rows of feathers.
        for i, (y, h, w, l) in enumerate(((-.05, 1.92, .62, 1.15), (-.38, 1.72, .5, 1.05), (-.72, 1.5, .36, .9))):
            k.ball(1, 10, 6, m=T((.0050 - i * .0004) * sx, y * u, z + h * u) @ R(24, 'X') @ S(.0024, l * u * .74, w * u), mat=s['gold' if i == 0 else 'patina'])
        k.ball(.0014, 8, 5, m=T(.0056 * sx, 1.28 * u, z + 3.52 * u), mat=s['dark'])
        k.cyl(.0011, .012, bevel=0, seg=6, m=T(.0022 * sx, .0002, z + .45 * u), mat=s['gold'])
    k.prism(flat([(1.68, 3.78), (2.42, 3.42), (1.66, 3.30)], u, 0, z), .0050, .0010, 1, mat=s['gold'])
    k.prism(flat([(.72, 3.72), (.42, 4.25), (.88, 4.22), (.98, 4.85), (1.28, 4.32), (1.62, 4.72), (1.66, 3.98), (1.3, 3.8)], u, 0, z), .0040, .0010, 1, mat=s['crimson'])
    k.prism(flat([(1.52, 3.36), (1.95, 3.1), (1.82, 2.5), (1.5, 2.8)], u, 0, z), .0040, .0010, 1, mat=s['crimson'])
    # Sickle feathers.
    for i, pts in enumerate((((-1.0, 2.3), (-1.55, 3.6), (-2.15, 4.55), (-2.95, 4.75), (-3.45, 4.2)), ((-1.05, 2.1), (-1.9, 3.1), (-2.65, 3.75), (-3.35, 3.55), (-3.65, 2.9)),
                             ((-1.1, 1.9), (-1.9, 2.5), (-2.65, 2.8), (-3.2, 2.45), (-3.35, 1.85)), ((-1.0, 2.4), (-1.1, 3.5), (-1.45, 4.4), (-2.0, 5.0), (-2.6, 5.15)))):
        path = smooth([V((0, a * u, z + b * u)) for a, b in pts], 3)
        k.tube(path, np.interp(range(len(path)), (0, 4, 9, 12), (.0026, .0050, .0046, .0008)), 6, m=T((i % 2 - .5) * .0028, 0, 0), flat=.42, up=(1, 0, 0),
               mat=s[('patina', 'bronze', 'patina', 'gold')[i]])


def seats(k, s):
    """Opera glasses, with the handle one holds with two fingers."""
    k.node = 'optic_seats'
    k.box((.030, .032, .009), .002, 1, m=T(0, 0, .0045), mat=s['steel'])
    k.box((.037, .011, .007), .0015, 1, m=T(0, 0, .0045), mat=s['bare'])
    k.lathe([(0, .008), (.0085, .008), (.0085, .0105), (.0046, .0135), (.0040, .0200), (.0062, .0225), (0, .0225)], 16, mat=s['gold'])
    z = .0365
    for sx in (-1, 1):
        m = T(.0168 * sx, 0, z)
        gold = lambda prof: k.lathe(prof, 22, m=m, axis='Y', mat=s['gold'])
        gold([(.0070, -.0330), (.0104, -.0330), (.0112, -.0315), (.0112, -.0265), (.0092, -.0250)])
        k.lathe([(.0090, -.0255), (.0088, -.0200), (.0094, -.0100)], 22, m=m, axis='Y', mat=s['pearl'])
        gold([(.0098, -.0105), (.0104, -.0100), (.0104, -.0082), (.0098, -.0077)])
        k.lathe([(.0096, -.0080), (.0110, .0020), (.0128, .0130)], 22, m=m, axis='Y', mat=s['redhide'])
        gold([(.0130, .0125), (.0138, .0130), (.0140, .0150), (.0134, .0156)])
        k.lathe([(.0132, .0150), (.0146, .0215)], 22, m=m, axis='Y', mat=s['pearl'])
        gold([(.0144, .0210), (.0164, .0220), (.0168, .0240), (.0168, .0285), (.0158, .0300), (.0142, .0300), (.0138, .0255)])
        k.lathe([(.0139, .0245), (.0110, .0268), (.0060, .0282), (0, .0287)], 20, m=m, axis='Y', mat=s['lens'])
        k.lathe([(0, -.0345), (.0050, -.0342), (.0074, -.0331)], 16, m=m, axis='Y', mat=s['lens'])
        k.torus(.0088, .0014, 18, 6, m=m @ T(0, -.0332, 0) @ R(90, 'X'), mat=s['gold'])
        for a in range(0, 360, 45):
            k.ball(.0014, 6, 4, m=m @ R(a + 22, 'Y') @ T(0, .0262, .0170), mat=s['gold'])
    for y, w in ((-.0215, .017), (.0140, .013)):
        k.box((w, .0052, .0046), .0012, 1, m=T(0, y, z), mat=s['gold'])
    k.cyl(.0022, .040, bevel=.0004, seg=10, m=T(0, -.004, z), axis='Y', mat=s['bare'])
    k.lathe([(0, -.0050), (.0060, -.0050), (.0072, -.0038), (.0072, .0038), (.0060, .0050), (0, .0050)], 14, m=T(0, -.0055, z), axis='Y', mat=s['gold'])
    for a in range(0, 360, 30):
        k.box((.0014, .0070, .0012), .0003, 1, m=T(0, -.0055, z) @ R(a, 'Y') @ T(0, 0, .0073), mat=s['gold'])
    # The handle, folded out to the right.
    m = T(.0340, .002, z - .002) @ R(148, 'Y')
    k.lathe([(0, 0), (.0040, .0004), (.0046, .0030), (.0034, .0060)], 12, m=m, mat=s['gold'])
    k.lathe([(.0034, .0055), (.0040, .0120), (.0050, .0300), (.0056, .0420)], 12, m=m, mat=s['pearl'])
    k.lathe([(.0058, .0415), (.0064, .0430), (.0064, .0450), (.0044, .0475), (.0024, .0500), (0, .0505)], 12, m=m, mat=s['gold'])
    end = m @ V((0, 0, .0505))
    k.torus(.0030, .0008, 12, 5, m=Matrix.Translation(end + V((0, 0, -.0022))) @ R(90, 'X'), mat=s['gold'])
    tassel(k, s, end + V((0, 0, -.0046)), .026, .0052)


def orb(k, s):
    """A crystal ball in a dragon's claw."""
    k.node = 'optic_orb'
    k.box((.030, .034, .009), .002, 1, m=T(0, 0, .0045), mat=s['steel'])
    k.box((.037, .011, .007), .0015, 1, m=T(0, 0, .0045), mat=s['bare'])
    k.lathe([(0, .008), (.0165, .008), (.0170, .0100), (.0140, .0125), (.0095, .0140), (.0100, .0160), (.0130, .0178), (0, .0185)], 20, mat=s['bronze'])
    c, r = .0425, .0275
    for i in range(4):
        m = R(45 + 90 * i, 'Z')
        pts = [V((.0085, 0, .0140)), V((.0205, 0, .0155)), V((.0288, 0, .0240)), V((.0312, 0, .0385)), V((.0278, 0, .0540))]
        path = smooth(pts, 3)
        k.tube(path, np.interp(range(len(path)), (0, 3, 6, 9, 12), (.0042, .0036, .0044, .0032, .0034)), 7, m=m, mat=s['bronze'])
        for a, q in ((pts[1], .0046), (pts[2], .0052), (pts[3], .0046)):
            k.ball(q, 9, 6, m=m @ Matrix.Translation(a), mat=s['bronze'])
        tip = smooth([V((.0276, 0, .0530)), V((.0252, 0, .0600)), V((.0190, 0, .0655)), V((.0112, 0, .0672))], 3)
        k.tube(tip, np.linspace(.0036, .0003, len(tip)), 6, m=m, mat=s['horn'])
    k.node = 'optic_orb_move'
    k.ball(r, 26, 16, m=T(0, 0, c), mat=s['mist'])


# ---------------------------------------------------------------- muzzles

def loud(k, s):
    """The horn of a gramophone, in circus colours."""
    k.node = 'muzzle_loud'
    k.lathe([(.0095, -.012), (.0165, -.012), (.0175, -.009), (.0175, .004), (.0150, .007), (.0150, .012), (.0172, .014), (.0172, .020), (.0130, .024), (.0130, .030)], 20, axis='Y', mat=s['gold'])
    for a in (60, 180, 300):
        k.cyl(.0034, .0060, bevel=.0008, seg=6, m=R(a, 'Y') @ T(0, -.002, .0185), mat=s['bare'])
    prof = [(.0118, .026), (.0142, .050), (.0182, .076), (.0250, .100), (.0360, .121), (.0510, .137), (.0680, .148), (.0820, .153)]
    n, per = 10, 5
    step = 2 * math.pi / n

    def at(i, j, inner=0.0):
        """Petal shape: full in the middle, drawn in where two petals meet, more so towards the rim."""
        r, y = prof[i]
        t = (i / (len(prof) - 1)) ** 1.6
        f = j / (per - 1)
        a = 0
        bow = math.sin(math.pi * f)
        rr = r * (1 + .13 * t * (bow - .55)) - inner
        return a + step * f, rr, y - .0125 * t * (1 - bow) * (1 if i == len(prof) - 1 else .6)
    for p in range(n):
        secs = []
        for i in range(len(prof)):
            ring = []
            for j in range(per):
                a, r, y = at(i, j)
                ring.append(V((math.cos(a + p * step) * r, y, math.sin(a + p * step) * r)))
            for j in range(per)[::-1]:
                a, r, y = at(i, j, .0014)
                ring.append(V((math.cos(a + p * step) * r, y + .0004, math.sin(a + p * step) * r)))
            secs.append(ring)
        k.loft(secs, mat=s['crimson' if p % 2 else 'cream'])
        # Gold where two petals meet.
        seam = []
        for i in range(len(prof)):
            a, r, y = at(i, 0)
            seam.append(V((math.cos(p * step) * (r + .0004), y, math.sin(p * step) * (r + .0004))))
        k.tube(seam, .0011, 4, mat=s['gold'])
    rim = []
    for p in range(n):
        for j in range(per - 1):
            a, r, y = at(len(prof) - 1, j)
            rim.append(V((math.cos(a + p * step) * r, y, math.sin(a + p * step) * r)))
    k.tube(rim, .0021, 5, closed=True, mat=s['gold'])
    # The way down the throat.
    k.lathe([(.0230, .0985), (.0165, .0755), (.0125, .0500), (.0104, .0300), (0, .0300)], 16, axis='Y', mat=s['dark'])


def breath(k, s):
    """A dragon in bronze, off a fountain. Its lower jaw moves."""
    k.node = 'muzzle_breath'
    b = s['bronze']
    k.lathe([(.0100, -.012), (.0175, -.012), (.0185, -.009), (.0185, .002), (.0160, .005)], 18, axis='Y', mat=s['bare'])
    e = lambda y, w, up, down, z, p=2.3: ellipse(y, w, up, down, z, 16, p)
    # Neck and skull, then the upper jaw.
    k.loft([e(-.002, .0172, .0172, .0172, 0), e(.010, .0205, .0225, .0195, .001), e(.026, .0262, .0300, .0190, .002), e(.040, .0285, .0330, .0060, .004), e(.052, .0272, .0310, .0010, .009),
            e(.064, .0232, .0210, .0020, .013), e(.080, .0190, .0150, .0040, .0165), e(.096, .0172, .0142, .0050, .0175), e(.110, .0166, .0160, .0055, .0180), e(.121, .0140, .0140, .0055, .0185),
            e(.127, .0070, .0070, .0035, .0195)], mat=b)
    # A ridge down the snout.
    k.tube([V((0, .050, .0405)), V((0, .064, .0345)), V((0, .084, .0320)), V((0, .104, .0325)), V((0, .114, .0345))], [.0045, .0035, .0026, .0026, .0012], 6, mat=s['patina'])
    k.cyl(.0112, .030, bevel=0, seg=14, m=T(0, .038, 0), axis='Y', mat=s['throat'])
    pipe(k, s, .0092, .0066, .030, .060, mat='bare', seg=14, deep=.012)
    for sx in (-1, 1):
        # Brow, eye, nostril.
        k.tube([V((.0100 * sx, .067, .0365)), V((.0215 * sx, .064, .0370)), V((.0282 * sx, .052, .0375)), V((.0285 * sx, .036, .0345))], [.0026, .0046, .0050, .0018], 7, mat=s['patina'])
        k.ball(.0058, 12, 8, m=T(.0222 * sx, .0585, .0285), mat=s['amber'])
        k.box((.0014, .0014, .0086), .0004, 1, m=T(.0276 * sx, .0602, .0285), mat=s['dark'])
        k.torus(.0036, .0017, 12, 6, m=T(.0085 * sx, .1175, .0310) @ R(-38, 'X') @ R(24 * sx, 'Y'), mat=b)
        k.ball(.0032, 8, 5, m=T(.0085 * sx, .1170, .0302), mat=s['dark'])
        # Horns that sweep back over the barrel.
        path = smooth([V((.0150 * sx, .034, .0300)), V((.0225 * sx, .014, .0480)), V((.0300 * sx, -.016, .0585)), V((.0330 * sx, -.048, .0560)), V((.0300 * sx, -.072, .0640))], 3)
        k.tube(path, np.interp(range(len(path)), (0, 3, 6, 12), (.0084, .0070, .0052, .0004)), 8, mat=s['horn'])
        k.torus(.0082, .0018, 12, 5, m=Matrix.Translation(path[1]) @ (path[2] - path[0]).to_track_quat('Z', 'Y').to_matrix().to_4x4(), mat=s['gold'])
        # Fins behind the cheeks.
        for a, L, w in ((28, .046, .012), (4, .042, .012), (-22, .034, .010)):
            m = T(.0225 * sx, .024, .004) @ R(-sx * 38, 'Z') @ R(a, 'X')
            k.prism([(.004, -w * .4), (-L * .5, -w * .62), (-L, .001), (-L * .5, w * .5), (.004, w * .4)], .0026, .0008, 1, m=m, mat=s['patina'])
            k.tube([m @ V((0, .004, 0)), m @ V((.0004 * sx, -L * .98, .0008))], [.0024, .0006], 5, mat=b)
        # Teeth of the upper jaw.
        for y, w, L in ((.070, .0180, .0085), (.080, .0158, .0075), (.090, .0146, .0070), (.100, .0145, .0075), (.111, .0128, .0135)):
            cone(k, s, (w * sx, y, .0125), (w * sx * .98, y + .002, .0125 - L), .0028 if L < .012 else .0036, 'ivory', 6)
    for y, z, h in ((.040, .0355, .013), (.028, .0318, .014), (.016, .0262, .012), (.005, .0210, .009)):
        cone(k, s, (0, y, z - .003), (0, y - .008, z + h), .0044, 'patina', 5)
    # The lower jaw hangs open a little, and further with every shot.
    k.node = 'muzzle_breath_move'
    k.loft([e(.030, .0205, .0070, .0110, -.0120), e(.044, .0200, .0040, .0100, -.0145), e(.062, .0172, .0025, .0080, -.0165), e(.084, .0148, .0025, .0068, -.0180), e(.102, .0128, .0028, .0062, -.0180),
            e(.112, .0070, .0025, .0040, -.0178)], mat=b)
    k.loft([e(.040, .0095, .0040, .0010, -.0105, 2), e(.062, .0100, .0032, .0010, -.0140, 2), e(.084, .0085, .0032, .0010, -.0150, 2), e(.100, .0040, .0050, .0010, -.0140, 2)], mat=s['tongue'])
    for sx in (-1, 1):
        for y, w, L in ((.066, .0150, .0070), (.078, .0136, .0070), (.090, .0124, .0075), (.103, .0098, .0120)):
            cone(k, s, (w * sx, y, -.0165), (w * sx, y + .002, -.0165 + L), .0026 if L < .01 else .0034, 'ivory', 6)
    for y, L in ((.060, .016), (.072, .022), (.086, .016)):
        cone(k, s, (0, y, -.0230), (0, y - .012, -.0230 - L), .0040, 'patina', 5)


def cosy(k, s):
    """Somebody's grandmother knitted it. A silencer sits inside."""
    k.node = 'muzzle_cosy'
    k.lathe([(.0095, -.012), (.0190, -.012), (.0200, -.008), (.0200, .006)], 18, axis='Y', mat=s['steel'])
    k.lathe([(.0205, -.0060), (.0300, -.0080), (.0350, -.0030), (.0362, .0060), (.0362, .0180), (.0350, .0250), (.0310, .0275), (.0290, .0250)], 26, axis='Y', mat=s['cuff'])
    k.lathe([(.0300, .0200), (.0316, .0320), (.0332, .0560), (.0334, .0860), (.0322, .1120), (.0290, .1340), (.0232, .1500), (.0165, .1580), (.0120, .1600), (.0104, .1570)], 26, axis='Y', mat=s['wool'])
    pipe(k, s, .0112, .0070, .146, .1660, mat='black', seg=16, deep=.010)
    k.torus(.0128, .0024, 18, 6, m=T(0, .1600, 0) @ R(90, 'X'), mat=s['strand'])
    # Two ear flaps, their strings, and the bobble.
    rng = np.random.default_rng(4)

    def bobble(at, r, rings=13, seg=20):
        secs = []
        for i, a in enumerate(np.linspace(-80, 80, rings)):
            c, z = math.cos(math.radians(a)), math.sin(math.radians(a))
            turn = [2 * math.pi * (j + i % 2 * .5) / seg for j in range(seg)]
            secs.append([V(at) + V((math.cos(b) * c, math.sin(b) * c, z)) * r * rng.uniform(.90, 1.09) for b in turn])
        k.loft(secs, mat=s['fluff'])
    bobble((0, .1080, .0470), .0205)
    for sx in (-1, 1):
        k.loft([[V((sx * .0335, .008 + w * math.cos(a), z + w * .5 * math.sin(a))) + V((sx * x + .0022 * sx * (1 if math.sin(a) > 0 else -1), 0, 0)) for a in np.linspace(0, 2 * math.pi, 10, endpoint=False)]
                for x, z, w in ((.0000, -.002, .0150), (.0006, -.012, .0150), (.0000, -.022, .0125), (-.0010, -.031, .0070))], mat=s['strand'])
        path = smooth([V((sx * .0330, .008, -.030)), V((sx * .0345, .010, -.045)), V((sx * .0330, .006, -.060)), V((sx * .0350, .009, -.074))], 3)
        k.tube(path, .0021, 5, mat=s['strand'])
        bobble((sx * .0350, .009, -.080), .0088, 7, 11)


# ---------------------------------------------------------------- barrels

def trombone(k, s):
    """Slide and bell, and a barrel through the middle of it all."""
    L = .26
    k.node = 'barrel_trombone'
    k.lathe([(0, -.004), (.0165, -.004), (.0172, -.001), (.0172, .016), (.0150, .020), (.0110, .026), (0, .026)], 20, axis='Y', mat=s['gold'])
    pipe(k, s, .0086, .0062, .020, L, mat='steel', seg=18)
    for y in (.060, .150, .236):
        k.lathe([(.0086, -.005), (.0106, -.004), (.0106, .004), (.0086, .005)], 16, m=T(0, y, 0), axis='Y', mat=s['gold'])
    za, zb = -.0235, -.0535
    for z in (za, zb):
        k.cyl(.0050, .150, bevel=.0006, seg=12, m=T(0, .097, z), axis='Y', mat=s['chrome'])
        k.lathe([(.0052, -.008), (.0076, -.007), (.0076, .007), (.0052, .008)], 14, m=T(0, .034, z), axis='Y', mat=s['gold'])
    for y in (.034, .060):
        k.cyl(.0022, abs(za) - .004, bevel=0, seg=8, m=T(0, y, za / 2), mat=s['gold'])
    k.cyl(.0022, za - zb - .008, bevel=0, seg=8, m=T(0, .034, (za + zb) / 2), mat=s['gold'])
    # The bow at the back, and the bell on the left.
    bx, bz = -.0600, .0060
    path = smooth([V((0, .024, zb)), V((-.004, .004, zb)), V((-.022, -.008, zb + .006)), V((-.046, -.006, -.026)), V((bx, .014, bz - .006)), V((bx, .040, bz))], 5)
    k.tube(path, .0060, 10, mat=s['gold'])
    k.lathe([(.0064, -.004), (.0078, -.003), (.0078, .003), (.0064, .004)], 14, m=T(bx, .042, bz), axis='Y', mat=s['chrome'])
    bell = [(.0060, .038), (.0066, .070), (.0082, .100), (.0110, .125), (.0160, .146), (.0240, .162), (.0350, .173), (.0445, .178)]
    k.lathe(bell + [(.0455, .1790), (.0440, .1802), (.0345, .1752), (.0232, .1640), (.0148, .1480), (.0095, .1260), (0, .1240)], 28, m=T(bx, 0, bz), axis='Y', mat=s['gold'])
    k.torus(.0448, .0017, 30, 6, m=T(bx, .1792, bz) @ R(90, 'X'), mat=s['chrome'])
    k.tube([V((bx + .008, .100, bz)), V((-.030, .098, .002)), V((-.0090, .096, .001))], .0022, 7, mat=s['gold'])
    k.tube([V((bx + .010, .070, bz - .002)), V((-.032, .068, -.012)), V((-.0040, .066, za + .001))], .0022, 7, mat=s['gold'])
    # What slides.
    k.node = 'barrel_trombone_move'
    for z in (za, zb):
        k.cyl(.0066, .118, bevel=.0006, seg=12, m=T(0, .158, z), axis='Y', mat=s['gold'])
        for y in (.104, .204):
            k.lathe([(.0066, -.005), (.0084, -.004), (.0084, .004), (.0066, .005)], 14, m=T(0, y, z), axis='Y', mat=s['chrome'])
    r, zc = (za - zb) / 2, (za + zb) / 2
    k.tube([V((0, .214 + r * math.sin(a), zc + r * math.cos(a))) for a in np.linspace(0, math.pi, 13)], .0066, 12, mat=s['gold'])
    k.cyl(.0024, za - zb - .010, bevel=0, seg=8, m=T(0, .118, zc), mat=s['gold'])
    k.ball(.0040, 10, 7, m=T(0, .214 + r + .0062, zc), mat=s['chrome'])


def corkscrew(k, s):
    """It turns with every shot, and it goes in."""
    L = .245
    k.node = 'barrel_corkscrew'
    k.lathe([(0, -.004), (.0160, -.004), (.0168, -.001), (.0168, .006), (.0120, .010), (.0120, .034), (.0150, .037), (.0150, .043), (.0086, .047), (0, .047)], 20, axis='Y', mat=s['gold'])
    pipe(k, s, .0072, .0052, .040, L, mat='steel', seg=16)
    # A turned handle across, as on the one in the kitchen drawer.
    k.lathe([(0, -.0560), (.0062, -.0555), (.0098, -.0530), (.0112, -.0460), (.0104, -.0370), (.0080, -.0250), (.0096, -.0180), (.0096, .0180), (.0080, .0250), (.0104, .0370), (.0112, .0460), (.0098, .0530),
             (.0062, .0555), (0, .0560)], 16, m=T(0, .0225, 0), axis='X', mat=s['walnut'])
    for sx in (-1, 1):
        k.lathe([(.0082, -.0022), (.0100, -.0016), (.0100, .0016), (.0082, .0022)], 16, m=T(.0250 * sx, .0225, 0), axis='X', mat=s['gold'])
        k.cyl(.0042, .0040, bevel=.0010, seg=10, m=T(.0565 * sx, .0225, 0), axis='X', mat=s['gold'])
    # A cork from a better year, still on it.
    k.lathe([(.0080, .1900), (.0150, .1900), (.0164, .1915), (.0170, .2050), (.0166, .2210), (.0150, .2225), (.0080, .2225)], 18, axis='Y', mat=s['cork'])
    k.lathe([(.0168, .1985), (.0174, .1990), (.0174, .2070), (.0168, .2075)], 18, axis='Y', mat=s['crimson'])
    k.node = 'barrel_corkscrew_move'
    turns, n = 6.0, 78
    path, radii = [], []
    for i in range(n + 1):
        t = i / n
        a = t * turns * 2 * math.pi
        r = .0138 * min(1, .55 + t * 3)
        path.append(V((math.cos(a) * r, .052 + t * .150, math.sin(a) * r)))
        radii.append(.0038 * min(1, .4 + t * 8))
    k.tube(path, radii, 7, mat=s['chrome'])


def candles(k, s):
    """Three arms, three candles, three shots."""
    L = .175
    k.node = 'barrel_candles'
    k.lathe([(0, -.004), (.0165, -.004), (.0172, -.001), (.0172, .008), (.0130, .013), (.0100, .022), (.0112, .034), (.0175, .044), (.0205, .054), (.0190, .064), (.0125, .072), (.0098, .082), (.0118, .088), (.0118, .094),
             (.0092, .100), (0, .100)], 22, axis='Y', mat=s['silver'])
    pipe(k, s, .0090, .0064, .096, L, mat='silver', seg=18)
    k.lathe([(.0090, -.006), (.0112, -.004), (.0112, .004), (.0090, .006)], 16, m=T(0, L - .010, 0), axis='Y', mat=s['gold'])
    top = .0705
    cup = .0190
    for x in (-.064, 0, .064):
        y = .054
        z = cup if x else cup + .004
        if x:
            sx = math.copysign(1, x)
            path = smooth([V((.012 * sx, y, -.002)), V((.028 * sx, y - .006, -.016)), V((.048 * sx, y - .004, -.017)), V((.062 * sx, y, -.004)), V((x, y, .012))], 4)
            k.tube(path, np.interp(range(len(path)), (0, 6, 16), (.0062, .0046, .0050)), 9, mat=s['silver'])
            # A scroll where the arm leaves, and the mouth that shoots.
            curl = [V((sx * (.030 + math.cos(a) * r), y - .006, -.022 - .004 + math.sin(a) * r)) for a, r in zip(np.linspace(1.6, 7.6, 16), np.linspace(.0100, .0024, 16))]
            k.tube(curl, np.linspace(.0032, .0020, 16), 6, mat=s['silver'])
            k.ball(.0098, 14, 9, m=T(x, y, .002), mat=s['silver'])
            pipe(k, s, .0076, .0054, y + .004, L - .040, x, .002, 'silver', 14, deep=.03)
            k.lathe([(.0076, -.005), (.0094, -.004), (.0094, .004), (.0076, .005)], 14, m=T(x, L - .050, .002), axis='Y', mat=s['gold'])
        else:
            k.cyl(.0062, .014, bevel=.001, seg=12, m=T(0, y, .0185), mat=s['silver'])
        k.lathe([(0, z - .004), (.0060, z - .004), (.0150, z), (.0166, z + .0024), (.0158, z + .0030), (.0100, z + .0012), (.0092, z + .0030), (.0100, z + .0100), (.0092, z + .0108), (0, z + .0108)], 18, m=T(x, y, 0), mat=s['silver'])
        h = top - z
        k.lathe([(0, z + .008), (.0074, z + .008), (.0070, z + h * .6), (.0074, top - .0030), (.0066, top - .0004), (.0040, top - .0022), (0, top - .0026)], 14, m=T(x, y, 0), mat=s['wax'])
        rng = np.random.default_rng(int(abs(x) * 1000) + (x > 0))
        for a in rng.uniform(0, 6.28, 5):
            d = rng.uniform(.010, h * .62)
            q = [V((x + math.cos(a) * .0070, y + math.sin(a) * .0070, top - .0020)), V((x + math.cos(a) * .0078, y + math.sin(a) * .0078, top - d * .6)), V((x + math.cos(a) * .0080, y + math.sin(a) * .0080, top - d))]
            k.tube(q, [.0014, .0014, .0025], 6, mat=s['wax'])
        k.cyl(.0008, .0060, bevel=0, seg=5, m=T(x, y, top + .0006), mat=s['dark'])
    k.node = 'barrel_candles_move'
    for x in (-.064, 0, .064):
        k.lathe([(0, top), (.0030, top + .0022), (.0048, top + .0070), (.0044, top + .0115), (.0026, top + .0180), (.0010, top + .0245), (0, top + .0280)], 10, m=T(x, .054, 0), mat=s['flame'])


# ---------------------------------------------------------------- magazines

def bowl(k, s):
    """One round in four stays in the gun. The fish knows why."""
    k.node = 'mag_bowl'
    neck(k, s)
    c, r = -.0720, .0480
    k.lathe([(0, -.0200), (.0230, -.0200), (.0300, -.0215), (.0315, -.0235), (.0315, -.0290), (.0290, -.0310), (.0262, -.0310), (.0262, -.0240), (0, -.0240)][::-1], 24, mat=s['gold'])
    for a in range(0, 360, 60):
        k.cyl(.0024, .0040, bevel=.0008, seg=8, m=R(a, 'Z') @ T(.0320, 0, -.0262), axis='X', mat=s['bare'])
    # Gravel, a castle and two plants.
    k.lathe([(0, c - .0455), (.0180, c - .0415), (.0300, c - .0345), (.0372, c - .0265), (.0300, c - .0245), (.0120, c - .0225), (0, c - .0230)], 18, mat=s['gravel'])
    rng = np.random.default_rng(3)
    for _ in range(16):
        a, d = rng.uniform(0, 6.28), rng.uniform(.004, .031)
        k.ball(rng.uniform(.0018, .0034), 6, 4, m=T(math.cos(a) * d, math.sin(a) * d, c - .0232), mat=s[('gravel', 'coral', 'white')[rng.integers(3)]])
    m = T(-.0130, -.0110, c - .0240)
    for x, y, q, h in ((0, 0, .0062, .0210), (.0110, .0040, .0044, .0140), (-.0050, .0120, .0040, .0115)):
        k.lathe([(0, 0), (q, 0), (q * .9, h * .8), (q * 1.12, h * .84), (q * 1.12, h), (0, h)], 10, m=m @ T(x, y, 0), mat=s['cream'])
        k.lathe([(q * 1.2, h), (0, h + q * 1.9)], 10, m=m @ T(x, y, 0), mat=s['coral'])
    k.prism([(-.0018, 0), (.0018, 0), (.0018, .0040), (0, .0058), (-.0018, .0040)], .0126, 0, 1, m=m @ T(0, 0, .0022), mat=s['dark'])
    for x, y, h, b in ((.0180, -.0060, .036, .006), (.0150, .0020, .028, -.005), (.0210, .0010, .030, .004), (-.0040, .0200, .026, .004)):
        path = smooth([V((x, y, c - .024)), V((x + b, y + .002, c - .024 + h * .4)), V((x - b * .6, y, c - .024 + h * .75)), V((x + b * .4, y - .002, c - .024 + h))], 3)
        k.tube(path, np.interp(range(len(path)), (0, 4, 9), (.0022, .0030, .0004)), 5, flat=.25, up=(0, 1, .01), mat=s['weed'])
    # The fish swims round the middle of the bowl.
    k.node = 'mag_bowl_move'
    f = lambda y, w, h, z=0.0: ellipse(y, w, h, None, z, 12)
    m = T(.0215, 0, c + .0040) @ S(1.12)
    k.loft([f(.0165, .0010, .0010), f(.0150, .0036, .0040), f(.0110, .0068, .0082), f(.0050, .0086, .0112), f(-.0020, .0080, .0105), f(-.0085, .0052, .0068), f(-.0130, .0026, .0036), f(-.0150, .0014, .0030)], m=m, mat=s['fish'])
    k.loft([f(.0120, .0056, .0040, -.0046), f(.0060, .0074, .0048, -.0066), f(-.0010, .0068, .0044, -.0064), f(-.0070, .0040, .0026, -.0042)], m=m, mat=s['white'])
    for up in (1, -1):
        k.prism([(-.0135, 0), (-.0190, .0100 * up), (-.0290, .0150 * up), (-.0262, .0060 * up), (-.0215, .0004 * up)], .0018, .0004, 1, m=m, mat=s['fin'])
    k.prism([(.0060, .0100), (.0010, .0190), (-.0080, .0160), (-.0075, .0070)], .0016, .0004, 1, m=m, mat=s['fin'])
    for sx in (-1, 1):
        k.prism([(.0030, .0010), (-.0050, .0052), (-.0085, -.0010), (-.0040, -.0050)], .0014, .0004, 1, m=m @ T(.0080 * sx, .0010, -.0030) @ R(38 * sx, 'Z'), mat=s['fin'])
        k.ball(.0034, 10, 7, m=m @ T(.0052 * sx, .0112, .0030), mat=s['white'])
        k.ball(.0021, 8, 5, m=m @ T(.0074 * sx, .0122, .0032), mat=s['dark'])
    k.torus(.0020, .0010, 10, 5, m=m @ T(0, .0166, -.0010) @ R(90, 'X'), mat=s['coral'])
    k.node = 'mag_bowl_glass'
    hi = math.degrees(math.asin((.0420) / r))
    k.ball(r, 26, 14, m=T(0, 0, c), cut=(-90, hi), mat=s['glass'])


def pig(k, s):
    """Pays for every enemy that goes down."""
    k.node = 'mag_pig'
    neck(k, s, 'bare', .0215, .046, .040)
    k.box((.0300, .0580, .0030), .0012, 1, m=T(0, 0, -.0205), mat=s['gold'])
    p, z = s['pig'], -.0575
    k.ball(1, 26, 16, m=T(0, 0, z) @ S(.0385, .0520, .0375), mat=p)
    k.ball(1, 20, 12, m=T(0, .0400, z + .0040) @ S(.0275, .0270, .0265), mat=p)
    k.lathe([(0, .0560), (.0120, .0560), (.0130, .0640), (.0142, .0725), (.0136, .0752), (.0115, .0760), (0, .0752)], 18, m=T(0, 0, z + .0010) @ S(1.08, 1, .92), axis='Y', mat=s['snout'])
    for sx in (-1, 1):
        k.ball(1, 8, 5, m=T(.0048 * sx, .0752, z + .0010) @ S(.0022, .0016, .0036), mat=s['dark'])
        k.ball(.0036, 10, 7, m=T(.0142 * sx, .0612, z + .0125), mat=s['dark'])
        k.ball(.0012, 6, 4, m=T(.0150 * sx, .0643, z + .0142), mat=s['white'])
        # Ears that flop forward.
        k.loft([[V((sx * (x + w * math.cos(a)), y, h + t * math.sin(a))) for a in np.linspace(0, 2 * math.pi, 8, endpoint=False)]
                for x, y, h, w, t in ((.0150, .0390, z + .0245, .0090, .0030), (.0172, .0470, z + .0285, .0094, .0026), (.0192, .0550, z + .0262, .0070, .0022), (.0204, .0610, z + .0205, .0022, .0014))], mat=s['snout'])
        for y in (-.0270, .0230):
            k.lathe([(0, -.0420), (.0092, -.0420), (.0104, -.0405), (.0112, -.0290), (.0120, -.0180)], 14, m=T(.0200 * sx, y, z), mat=p)
            k.lathe([(0, -.0434), (.0094, -.0434), (.0100, -.0420), (.0100, -.0390), (.0094, -.0380)], 14, m=T(.0200 * sx, y, z), mat=s['snout'])
        # Painted flowers.
        for y, h, q in ((-.0120, .0060, 1.0), (.0130, -.0060, .75), (-.0330, -.0060, .6)):
            n = V((.0385 * math.sqrt(max(0, 1 - (y / .052) ** 2 - (h / .0375) ** 2)), y, h))
            d = V((n.x / .0385 ** 2, n.y / .052 ** 2, n.z / .0375 ** 2)).normalized()
            m = Matrix.Translation(V((n.x * sx, n.y, z + n.z))) @ V((d.x * sx, d.y, d.z)).to_track_quat('Z', 'Y').to_matrix().to_4x4() @ S(q)
            for a in range(0, 360, 72):
                k.ball(1, 8, 5, m=m @ R(a, 'Z') @ T(0, .0052, 0) @ S(.0034, .0044, .0010), mat=s['blue'])
            k.ball(1, 8, 5, m=m @ S(.0028, .0028, .0016), mat=s['yellow'])
    tail = [V((math.cos(a) * .0052, -.0505 - t * .0125, z + .0070 + math.sin(a) * .0052)) for t, a in zip(np.linspace(0, 1, 20), np.linspace(0, 11.5, 20))]
    k.tube(tail, np.linspace(.0026, .0012, 20), 6, mat=s['snout'])
    # Two coins that did not go in, and the cork underneath.
    k.cyl(.0110, .0020, bevel=.0004, seg=18, m=T(.0060, .0310, -.0165) @ R(68, 'Y') @ R(14, 'X'), mat=s['gold'])
    k.cyl(.0110, .0020, bevel=.0004, seg=18, m=T(-.0070, .0290, -.0175) @ R(-60, 'Y') @ R(-10, 'X'), mat=s['gold'])
    k.cyl(.0070, .0040, bevel=.0010, seg=12, m=T(0, 0, z - .0378), mat=s['cork'])


def jack(k, s):
    """Every shot turns the handle by one note. The last one is not a note."""
    k.node = 'mag_jack'
    neck(k, s)
    c, X, Y, Z = -.0570, .0600, .0660, .0600
    k.box((X * .7, Y * .84, .0060), .0014, 1, m=T(0, 0, c + Z / 2 + .0030), mat=s['gold'])
    k.box((X, Y, Z), .0010, 1, m=T(0, 0, c), mat=s['crimson'])
    # Harlequin on the sides, a star behind.
    for sx in (-1, 1):
        m = T(sx * (X / 2 + .0004), 0, c)
        for y in (-1, 0, 1):
            for z in (-1, 0, 1):
                if (y + z) % 2:
                    continue
                q = .0098
                k.prism([(y * q * 1.02 - q * .98, z * q * 1.02), (y * q * 1.02, z * q * 1.02 - q * .98), (y * q * 1.02 + q * .98, z * q * 1.02), (y * q * 1.02, z * q * 1.02 + q * .98)], .0014, .0002, 1, m=m,
                        mat=s['yellow' if (y == 0 and z == 0) else 'teal'])
    star = [(math.sin(i * math.pi / 5) * (.0200 if i % 2 == 0 else .0088), math.cos(i * math.pi / 5) * (.0200 if i % 2 == 0 else .0088)) for i in range(10)]
    k.prism(star, .0016, .0003, 1, m=T(0, -Y / 2 - .0004, c), axis='Y', mat=s['yellow'])
    # Brass on every edge and corner.
    e = .0052
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.box((e, Y + .0024, e), .0010, 1, m=T(sx * (X / 2 - e * .32), 0, c + sz * (Z / 2 - e * .32)), mat=s['gold'])
        for sy in (-1, 1):
            k.box((e, e, Z + .0024), .0010, 1, m=T(sx * (X / 2 - e * .32), sy * (Y / 2 - e * .32), c), mat=s['gold'])
    for sy in (-1, 1):
        for sz in (-1, 1):
            k.box((X + .0024, e, e), .0010, 1, m=T(0, sy * (Y / 2 - e * .32), c + sz * (Z / 2 - e * .32)), mat=s['gold'])
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                k.ball(.0046, 8, 6, m=T(sx * X / 2, sy * Y / 2, c + sz * Z / 2), mat=s['gold'])
    # The hole in front that he looks out of.
    k.torus(.0222, .0032, 26, 8, m=T(0, Y / 2 + .0002, c) @ R(90, 'X'), mat=s['gold'])
    k.cyl(.0210, .0012, bevel=0, seg=22, m=T(0, Y / 2 + .0002, c), axis='Y', mat=s['dark'])
    k.cyl(.0070, .0050, bevel=.0010, seg=14, m=T(X / 2 + .0024, 0, c), axis='X', mat=s['gold'])
    k.node = 'mag_jack_move'
    x = X / 2 + .0070
    k.cyl(.0030, .0110, bevel=.0006, seg=10, m=T(x - .0010, 0, c), axis='X', mat=s['bare'])
    k.prism([(-.0034, -.0030), (.0034, -.0030), (.0028, .0215), (0, .0240), (-.0028, .0215)], .0032, .0008, 1, m=T(x + .0030, 0, c), mat=s['bare'])
    k.cyl(.0018, .0140, bevel=0, seg=8, m=T(x + .0100, 0, c + .0205), axis='X', mat=s['bare'])
    k.lathe([(0, -.0090), (.0040, -.0085), (.0062, -.0040), (.0058, .0030), (.0044, .0070), (0, .0080)], 14, m=T(x + .0130, 0, c + .0205), axis='X', mat=s['crimson'])
    # The one inside. At home he is squeezed flat; the game stretches him when he jumps.
    k.node = 'mag_jack_pop'
    turns, n = 5, 46
    spring = [V((math.cos(t * turns * 6.283) * .0105, -.074 + t * .066, c + math.sin(t * turns * 6.283) * .0105)) for t in np.linspace(0, 1, n)]
    k.tube(spring, .0014, 5, mat=s['chrome'])
    k.ball(1, 18, 12, m=T(0, 0, c - .0010) @ S(.0158, .0150, .0172), mat=s['white'])
    k.ball(.0050, 12, 8, m=T(0, .0160, c - .0010), mat=s['crimson'])
    for sx in (-1, 1):
        k.ball(1, 8, 6, m=T(.0062 * sx, .0128, c + .0050) @ S(.0024, .0016, .0036), mat=s['dark'])
        k.prism([(-.0030, 0), (0, -.0056), (.0030, 0), (0, .0056)], .0008, 0, 1, m=T(.0062 * sx, .0122, c + .0050) @ R(90, 'Z'), mat=s['blue'])
        k.ball(1, 8, 5, m=T(.0098 * sx, .0112, c - .0040) @ S(.0030, .0014, .0030), mat=s['snout'])
        cap = smooth([V((.0050 * sx, 0, c + .0120)), V((.0150 * sx, .001, c + .0200)), V((.0228 * sx, .003, c + .0170)), V((.0244 * sx, .005, c + .0080))], 3)
        k.tube(cap, np.linspace(.0092, .0020, len(cap)), 8, mat=s['teal' if sx > 0 else 'crimson'])
        k.ball(.0034, 8, 6, m=T(.0246 * sx, .0052, c + .0052), mat=s['gold'])
    smile = [V((math.sin(a) * .0090, .0132 - abs(math.sin(a)) * .0022, c - .0052 - math.cos(a) * .0036)) for a in np.linspace(-1.25, 1.25, 9)]
    k.tube(smile, .0011, 5, mat=s['crimson'])
    top = smooth([V((0, 0, c + .0130)), V((0, .002, c + .0220)), V((.002, .007, c + .0270)), V((.003, .013, c + .0250))], 3)
    k.tube(top, np.linspace(.0100, .0020, len(top)), 8, mat=s['yellow'])
    k.ball(.0034, 8, 6, m=T(.003, .0150, c + .0232), mat=s['gold'])
    for i in range(9):
        a = i * 2 * math.pi / 9
        cone(k, s, (math.sin(a) * .0110, -.0070, c + math.cos(a) * .0110), (math.sin(a) * .0205, -.0040, c + math.cos(a) * .0205), .0046, 'yellow' if i % 2 else 'teal', 5)


def lunch(k, s):
    """Reload, and have a bite."""
    k.node = 'mag_lunch'
    neck(k, s)
    c, X, Y, Z = -.0560, .0500, .0880, .0600
    k.box((X * .66, Y * .74, .0060), .0014, 1, m=T(0, 0, c + Z / 2 + .0020), mat=s['steel'])
    k.box((X, Y, Z), .0095, 3, m=T(0, 0, c), mat=s['plaid'])
    for z, w in ((c + .0100, .0034), (c + .0060, .0024)):
        k.box((X + .0020, Y + .0020, w), .0008, 1, m=T(0, 0, z), mat=s['bare'])
    for y in (-.024, .024):
        for sx in (-1, 1):
            k.box((.0032, .0120, .0170), .0010, 1, m=T(sx * (X / 2 + .0012), y, c + .0080), mat=s['bare'])
            k.box((.0040, .0070, .0050), .0010, 1, m=T(sx * (X / 2 + .0020), y, c + .0020), mat=s['gold'])
    # A handle in front.
    path = smooth([V((-.0130, Y / 2, c + .0010)), V((-.0130, Y / 2 + .0110, c - .0010)), V((0, Y / 2 + .0150, c - .0020)), V((.0130, Y / 2 + .0110, c - .0010)), V((.0130, Y / 2, c + .0010))], 4)
    k.tube(path, .0030, 7, mat=s['bakelite'])
    for sx in (-1, 1):
        k.box((.0080, .0040, .0090), .0012, 1, m=T(.0130 * sx, Y / 2 + .0006, c + .0010), mat=s['bare'])
    # Bread on the right, a flask on the left, an apple with one bite gone behind.
    m = T(X / 2 + .0165, .0080, c - .0060) @ R(7, 'X')
    prof = [(0, -.0720), (.0070, -.0690), (.0122, -.0580), (.0146, -.0350), (.0150, 0), (.0146, .0350), (.0122, .0580), (.0070, .0690), (0, .0720)]
    k.lathe(prof, 16, m=m @ S(1, 1, .86), axis='Y', mat=s['crust'])
    for i in range(6):
        y = -.0480 + i * .0190
        cut = [m @ V((math.sin(a) * .0148, y + a * .0110, math.cos(a) * .0132)) for a in np.linspace(-.85, .85, 6)]
        k.tube(cut, [.0004, .0018, .0024, .0024, .0018, .0004], 5, mat=s['crust'])
    for y in (-.0220, .0260):
        ring = [V((X / 2 - .002 + .0180 + math.cos(a) * .0172, y, c - .0060 + math.sin(a) * .0150)) for a in np.linspace(-2.5, 2.5, 12)]
        k.tube(ring, .0020, 5, flat=2.2, up=(0, 1, 0), mat=s['leather'])
    m = T(-X / 2 - .0142, -.0020, c - .0040)
    k.lathe([(0, -.0420), (.0112, -.0420), (.0126, -.0405), (.0126, .0220), (.0112, .0240)], 18, m=m, axis='Y', mat=s['green'])
    k.lathe([(.0118, .0215), (.0130, .0225), (.0130, .0390), (.0118, .0420), (0, .0425)], 18, m=m, axis='Y', mat=s['bare'])
    for y in (-.0250, .0120):
        ring = [V((-X / 2 - .0142 + .002 + math.cos(a) * .0140, y - .002, c - .0040 + math.sin(a) * .0136)) for a in np.linspace(.7, 5.6, 12)]
        k.tube(ring, .0018, 5, flat=2.2, up=(0, 1, 0), mat=s['leather'])
    # The napkin that would not go in.
    k.loft([[V((x, Y / 2 - .010 - d, c + .0090 + .0012 * math.sin(x * 420 + d * 90) - d * .1)) for x in np.linspace(-.017, .017, 9)] +
            [V((x, Y / 2 - .010 - d, c + .0078 + .0012 * math.sin(x * 420 + d * 90) - d * .1)) for x in np.linspace(.017, -.017, 9)] for d in (0, -.008, -.0135)], mat=s['white'])


PARTS = {
    'weathercock': weathercock, 'seats': seats, 'orb': orb,
    'loud': loud, 'breath': breath, 'cosy': cosy,
    'trombone': trombone, 'corkscrew': corkscrew, 'candles': candles,
    'bowl': bowl, 'pig': pig, 'jack': jack, 'lunch': lunch
}
KIND = {'weathercock': 'optic', 'seats': 'optic', 'orb': 'optic', 'loud': 'muzzle', 'breath': 'muzzle', 'cosy': 'muzzle',
        'trombone': 'barrel', 'corkscrew': 'barrel', 'candles': 'barrel', 'bowl': 'mag', 'pig': 'mag', 'jack': 'mag', 'lunch': 'mag'}
# What the moving parts turn about, in the part's own space; and how long a barrel is.
PIVOTS = {'optic_weathercock_move': (0, 0, .0395), 'optic_orb_move': (0, 0, .0425), 'muzzle_breath_move': (0, .034, -.008), 'barrel_corkscrew_move': (0, 0, 0),
          'barrel_trombone_move': (0, 0, 0), 'barrel_candles_move': (0, .054, .0705), 'mag_bowl_move': (0, 0, -.072), 'mag_jack_move': (0, 0, -.057), 'mag_jack_pop': (0, 0, -.057)}
LENGTHS = {'trombone': .26, 'corkscrew': .245, 'candles': .175}


# ---------------------------------------------------------------- pictures and files

def tris(k):
    out = {}
    for ob in k.parts:
        out[ob['node']] = out.get(ob['node'], 0) + sum(len(p.vertices) - 2 for p in ob.data.polygons)
    return out


def layout(sc, k, names, path, cols=5, W=300):
    """Every part by itself, seen from the front right and from the back left."""
    from PIL import Image
    for ob in k.parts:
        ob.hide_render = True
    bl.studio(sc, ground=False)
    sc.objects['sun'].rotation_euler = (math.radians(50), 0, math.radians(60))
    rows = math.ceil(len(names) / cols)
    sheet = Image.new('RGB', (cols * W * 2, rows * W))
    n = int(os.environ.get('N', 8))
    for i, name in enumerate(names):
        full = f'{KIND[name]}_{name}'
        obs = [ob for ob in k.parts if ob['node'].startswith(full)]
        for ob in obs:
            if ob['node'].endswith('_pop'):
                ob.data.transform(T(0, .062, 0))
        at = []
        for ob in obs:
            ob.hide_render = ob['node'].endswith('_glass')
            at += [ob.matrix_world @ V(c) for c in ob.bound_box]
        lo = V([min(p[a] for p in at) for a in range(3)])
        hi = V([max(p[a] for p in at) for a in range(3)])
        c, size = (lo + hi) / 2, (hi - lo).length
        for j, d in enumerate(((1.0, 1.15, .55), (-1.0, -1.05, .60))):
            bl.camera(sc, c + V(d).normalized() * 3, c, 50, size * .80)
            bl.render(sc, f'{path}.t.jpg', W, W, n)
            sheet.paste(Image.open(f'{path}.t.jpg'), ((i % cols) * W * 2 + j * W, (i // cols) * W))
        for ob in obs:
            ob.hide_render = True
    os.remove(f'{path}.t.jpg')
    sheet.save(path, quality=90)


def trim(k, rays=14, far=.12):
    """Throws away the faces that nobody can see. What moves hides nothing for long, so it counts only for itself."""
    rng = np.random.default_rng(1)
    d = rays_from(rng, rays * 8)
    gone = 0
    for node in {ob['node'] for ob in k.parts}:
        parts = [ob for ob in k.parts if ob['node'] == node]
        tree = surface_tree(parts)
        gone += sum(drop_hidden(ob, tree, rng, d, rays, far) for ob in parts)
    k.parts = [ob for ob in k.parts if len(ob.data.polygons)]
    print('faces nobody sees:', gone, flush=True)


def build(k, out, size):
    trim(k)
    names = []
    for ob in k.parts:
        if ob['node'] not in names:
            names.append(ob['node'])
    # Spread the parts out while baking so they don't shade one another.
    shift = {n: V((i * 1.5, 0, 0)) for i, n in enumerate(names)}
    for ob in k.parts:
        ob.data.transform(Matrix.Translation(shift[ob['node']]))
    if 'muzzle_cosy' in shift:
        for at in WRAPPED:
            at.inputs['Location'].default_value = -shift['muzzle_cosy']
    ob, nodes = join(k.parts, 'oddities')
    unwrap(ob, .0014, 60, {'clear': .04, 'dark': .4, 'steel': .8})
    maps = pack_maps(bake(ob, size, 6, ao_dist=.05, ao_samples=24, margin=4), .5)
    geo = geometry(ob)
    f = Out()
    mat = f.material('oddities', maps, quality=(84, 86, 78))
    for p, a in geo.items():
        d = shift[nodes[p]]
        a['position'] = a['position'] - np.array([d.x, d.z, -d.y], np.float32)
        f.node(nodes[p], None, mesh=f.mesh(nodes[p], [f.prim(a, mat)]))
    os.makedirs(out, exist_ok=True)
    f.save(f'{out}/oddities.raw.glb')
    gl = lambda v: [round(v[0], 4), round(v[2], 4), round(-v[1], 4)]
    with open(f'{out}/oddities.json', 'w') as h:
        json.dump({'pivots': {a: gl(b) for a, b in PIVOTS.items()}, 'lengths': LENGTHS}, h, separators=(',', ':'))
    print('triangles', sum(len(a['index']) // 3 for a in geo.values()), 'bytes', os.path.getsize(f'{out}/oddities.raw.glb'), flush=True)


def main():
    out = sys.argv[1]
    names = sys.argv[2:] or list(PARTS)
    sc = bl.reset()
    s = surfaces()
    os.makedirs(out, exist_ok=True)
    k = Kit()
    for n in names:
        PARTS[n](k, s)
    for n, t in tris(k).items():
        print(f'{n:28}{t}', flush=True)
    if os.environ.get('RAW'):
        layout(sc, k, names, f'{out}/raw.jpg', int(os.environ.get('COLS', 3)), int(os.environ.get('W', 300)))
        return
    build(k, out, int(os.environ.get('SIZE', 1024)))


if __name__ == '__main__':
    main()
