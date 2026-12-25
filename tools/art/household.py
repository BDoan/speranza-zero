"""Four unusual guns made out of things from home: Hush, Riveter, Stoker, Breakwater.

arsenal.py builds them; see there for the names of the parts. Beside those each of these has

    <gun>_pop             a second thing that moves: the umbrella that lies ready, the hand of the clock,
                          the marshmallow, the seagull. It turns about `pop` in the sockets.
    hush_open             an umbrella that has popped open. It stands exactly where hush_shot does.
"""
import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

from gunparts import SOCKETS, WRAPPED, decal, letters, pipe, smooth
from guns import R, T, grip, guard, rail, wood
from kit import Nodes, cloth, finish, glow, paint, srgb
from oddities import S, cone, flat
from oddities import surfaces as odd_surfaces

V = Vector
TAU = 2 * math.pi


# ---------------------------------------------------------------- surfaces of their own

def here(n, node):
    """Where a point lies in the gun's own space, also while its parts are spread out for baking."""
    at = n.new('Mapping', Vector=n.new('TexCoord').outputs['Object'])
    WRAPPED.append((at, node))
    return n.new('SeparateXYZ', Vector=at.outputs[0]).outputs


def checks(name, color, w=.011):
    """A tablecloth: white, half, full."""
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    p = n.new('SeparateXYZ', Vector=n.coord()).outputs
    line = lambda v: n.math('GREATER_THAN', n.math('FRACT', n.math('ADD', n.math('DIVIDE', v, w * 2), 40)), .5)
    a = line(n.math('ADD', p[1], n.math('MULTIPLY', p[0], .4)))
    b = line(p[2])
    c = n.mix(n.math('MULTIPLY', n.math('ADD', a, b), .5), srgb('#efe6d6'), srgb(color))
    c = n.mix(n.math('MULTIPLY', n.ramp(n.noise(30, 5, .65), .45, .8), .35), c, srgb('#4a2f1c'))
    g = n.math('MULTIPLY', n.ramp(n.ao(.02, 8), .95, .35), .5)
    c = n.mix(g, c, srgb('#3a2416'))
    b = n.new('Bump', Strength=.6, Distance=.01, Height=n.math('ADD', n.math('MULTIPLY', n.noise(420, 1), .06), n.math('MULTIPLY', n.noise(26, 3), .3)))
    return finish(m, c, .92, 0.0, b.outputs[0])


def coals(name):
    """Grey ash with the fire showing between the lumps."""
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    v = n.voronoi(74, n.coord((1, 1, 1)))
    hot = n.ramp(v, .16, .02)
    deep = n.ramp(n.noise(40, 4, .6), .38, .62)
    c = n.mix(n.ramp(n.noise(160, 4), .3, .7), srgb('#2a2624'), srgb('#8d857b'))
    e = n.mix(hot, (0, 0, 0), srgb('#ff5a12'))
    e = n.mix(n.math('MULTIPLY', n.ramp(v, .07, .0), .8), e, srgb('#ffd060'))
    e = n.mix(1.0, e, n.mix(deep, (.55, .5, .5), (1, 1, 1)), 'MULTIPLY')
    b = n.new('Bump', Strength=.9, Distance=.006, Height=n.ramp(v, .0, .3))
    return finish(m, c, .9, 0.0, b.outputs[0], e)


def paper(name, node, base='#f6f1e6', petal='#c81f3f', heart='#f5b51c', rim='#c81f3f', r0=.054, count=6):
    """A cocktail umbrella from above: blossoms round the middle, a coloured rim. Turned about the Y axis."""
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    p = here(n, node)
    r = n.math('SQRT', n.math('ADD', n.math('MULTIPLY', p[0], p[0]), n.math('MULTIPLY', p[2], p[2])))
    turn = n.math('ADD', n.math('DIVIDE', n.math('ARCTAN2', p[2], p[0]), TAU), 2)
    a = n.math('MULTIPLY', n.math('SUBTRACT', n.math('FRACT', n.math('MULTIPLY', turn, count)), .5), TAU / count)
    x, y = n.math('SUBTRACT', n.math('MULTIPLY', r, n.math('COSINE', a)), r0), n.math('MULTIPLY', r, n.math('SINE', a))
    d = n.math('SQRT', n.math('ADD', n.math('MULTIPLY', x, x), n.math('MULTIPLY', y, y)))
    leaf = n.math('ABSOLUTE', n.math('COSINE', n.math('MULTIPLY', n.math('ARCTAN2', y, x), 2.5)))
    edge = n.math('ADD', .0085, n.math('MULTIPLY', leaf, .0085))
    rib = n.math('ABSOLUTE', n.math('SUBTRACT', n.math('FRACT', n.math('ADD', n.math('MULTIPLY', turn, 10), .5)), .5))
    c = n.mix(n.math('MULTIPLY', n.ramp(rib, .06, .0), .35), srgb(base), srgb('#7a5a3a'))
    c = n.mix(n.ramp(n.math('SUBTRACT', edge, d), .0, .0012), c, srgb(petal))
    c = n.mix(n.ramp(d, .0052, .0044), c, srgb(heart))
    c = n.mix(n.ramp(r, .0775, .0790), c, srgb(rim))
    c = n.mix(n.ramp(r, .0140, .0128), c, srgb(rim))
    c = n.mix(n.math('MULTIPLY', n.ramp(n.noise(90, 4), .5, .8), .18), c, srgb('#6a4a2a'))
    b = n.new('Bump', Strength=.4, Distance=.002, Height=n.ramp(rib, .0, .2))
    return finish(m, c, .8, 0.0, b.outputs[0])


def spots(name, node, base, dot, step=.0125, size=.0042, turn=.73):
    """Printed cotton on the washing line. The line hangs at an angle, so the pattern is laid along it."""
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    p = here(n, node)
    u, w = n.math('DIVIDE', p[0], turn), p[2]
    row = n.math('FLOOR', n.math('ADD', n.math('DIVIDE', w, step), 40))
    u = n.math('ADD', n.math('DIVIDE', u, step), n.math('MULTIPLY', n.math('MODULO', row, 2), .5))
    cx = n.math('MULTIPLY', n.math('SUBTRACT', n.math('FRACT', n.math('ADD', u, 40)), .5), step)
    cz = n.math('MULTIPLY', n.math('SUBTRACT', n.math('FRACT', n.math('ADD', n.math('DIVIDE', w, step), 40)), .5), step)
    # A heart: round above, pointed below.
    ax = n.math('ABSOLUTE', cx)
    hz = n.math('SUBTRACT', cz, n.math('MULTIPLY', n.math('SQRT', n.math('MULTIPLY', ax, size)), .62))
    d = n.math('SQRT', n.math('ADD', n.math('MULTIPLY', ax, ax), n.math('MULTIPLY', hz, hz)))
    c = n.mix(n.ramp(d, size, size * .82), srgb(base), srgb(dot))
    c = n.mix(n.math('MULTIPLY', n.ramp(n.noise(60, 4), .4, .8), .2), c, srgb('#8a7a66'))
    b = n.new('Bump', Strength=.7, Distance=.012, Height=n.math('ADD', n.math('MULTIPLY', n.noise(420, 1), .05), n.math('MULTIPLY', n.noise(34, 3), .3)))
    return finish(m, c, .9, 0.0, b.outputs[0])


def wool(name, a, b, w, axis):
    """Ribbed knitting in two colours."""
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    p = n.coord()
    d = n.new('VectorMath', {'operation': 'DOT_PRODUCT'}, _0=p, _1=axis).outputs['Value']
    f = n.math('GREATER_THAN', n.math('FRACT', n.math('ADD', n.math('DIVIDE', d, w * 2), 40)), .5)
    c = n.mix(f, srgb(a), srgb(b))
    row = n.math('SINE', n.math('MULTIPLY', d, TAU / .0030))
    c = n.mix(n.math('MULTIPLY', n.ramp(row, .2, -.8), .45), c, (.02, .012, .01))
    c = n.mix(n.math('MULTIPLY', n.ramp(n.noise(70, 4), .5, .8), .3), c, srgb('#4a3a2a'))
    g = n.math('MULTIPLY', n.ramp(n.ao(.02, 8), .95, .35), .5)
    c = n.mix(g, c, srgb('#2a1a14'))
    b_ = n.new('Bump', Strength=.7, Distance=.0024, Height=n.math('ADD', row, n.math('MULTIPLY', n.noise(700, 2), 1.2)))
    return finish(m, c, .95, 0.0, b_.outputs[0])


def rock(name):
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    big, fine = n.noise(26, 6, .68, None, .8), n.noise(130, 4, .6)
    crack = n.voronoi(24, n.coord((1, .8, 1.5)))
    c = n.mix(n.ramp(big, .32, .68), srgb('#4d4741'), srgb('#9b9080'))
    c = n.mix(n.math('MULTIPLY', n.ramp(crack, .07, .0), .8), c, srgb('#2a2521'))
    z = n.new('SeparateXYZ', Vector=n.coord()).outputs[2]
    weed = n.math('MULTIPLY', n.ramp(z, .036, .004), n.ramp(n.noise(46, 4), .40, .58))
    c = n.mix(weed, c, srgb('#46622a'))
    c = n.mix(n.math('MULTIPLY', n.ramp(fine, .64, .72), .55), c, srgb('#d9d0bd'))
    b = n.new('Bump', Strength=.8, Distance=.006, Height=n.math('ADD', big, n.math('MULTIPLY', n.ramp(crack, .0, .1), .4)))
    return finish(m, c, .88, 0.0, b.outputs[0])


def water(name):
    """Painted waves: dark below, white where they break."""
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    y = n.new('SeparateXYZ', Vector=n.coord()).outputs[1]
    f = n.math('ADD', y, n.math('MULTIPLY', n.math('SUBTRACT', n.noise(90, 4), .5), .010))
    c = n.mix(n.ramp(f, -.066, -.050), srgb('#0f4a66'), srgb('#2f9fb4'))
    c = n.mix(n.ramp(f, -.0440, -.0422), c, srgb('#f4f1e8'))
    c = n.mix(n.math('MULTIPLY', n.ramp(n.noise(60, 3, .5, n.coord((1, 4, 1))), .60, .66), .5), c, srgb('#9fdce0'))
    return finish(m, c, .3, 0.0, None)


def surfaces():
    s = odd_surfaces()
    fine = dict(grime=.45, grime_dist=.03)
    s['beech'] = wood('beech', '#c08a48')
    s['pine'] = wood('pine', '#d9ab66')
    s['ruler'] = paint('ruler', '#e8b73c', .3, 0, chips=.3, under='#8a5a34', under_metal=0, edge=.0014, bevel=.0010, scale=20, vary=.15, **fine)
    s['line'] = cloth('line', '#ece5d4', .8, weave=1, vary=.25, grime=.4)
    s['burnt'] = paint('burnt', '#2a1509', .8, 0, chips=0, grime=0, bevel=0)
    s['print'] = paint('print', '#f3ecdc', .5, 0, chips=0, vary=.1, grime=.25, bevel=0, scale=60)
    s['ink'] = paint('ink', '#17181c', .6, 0, chips=0, vary=.1, grime=0, bevel=0, scale=60)
    s['sock'] = wool('sock', '#c2242c', '#efe3cb', .0115, (0, 0, 1))
    s['foot'] = wool('foot', '#c2242c', '#efe3cb', .0115, (0, .96, -.28))
    s['heel'] = wool('heel', '#1d6f70', '#1d6f70', .0115, (0, .3, .95))
    s['blossom'] = paper('blossom', 'hush_open')
    # Thin paper: the print can be seen from below as well.
    s['under'] = paper('under', 'hush_open', base='#ecd9b4', petal='#b03048', heart='#dca02c', rim='#b03048')
    s['inside'] = paint('inside', '#d8c7a4', .85, 0, chips=0, vary=.3, grime=.4, bevel=0, scale=60)
    for name, c in (('pink', '#ec4f8c'), ('lemon', '#f2c21c'), ('mint', '#25a38c'), ('mango', '#f07a1c')):
        s[name] = paint(name, c, .75, 0, chips=0, vary=.25, grime=.75, grime_color='#3a1420', grime_dist=.008, bevel=0, scale=60)
    s['shorts'] = spots('shorts', 'hush_bolt', '#f4efe4', '#d3203a')
    s['hanky'] = spots('hanky', 'hush_bolt', '#2a8a86', '#f4efe4', .0105, .0036)
    # The office.
    s['office'] = paint('office', '#c01a1c', .22, 0, chips=.62, under='#a9a49a', edge=.0026, bevel=.0026, scale=16, vary=.2, **fine)
    s['clock'] = paint('clock', '#1f8a84', .24, 0, chips=.5, under='#a9a49a', edge=.0018, bevel=.0014, scale=20, vary=.15, **fine)
    s['dial'] = paint('dial', '#f4ecd6', .4, 0, chips=0, vary=.12, grime=.35, grime_dist=.006, bevel=0, scale=40)
    s['eraser'] = paint('eraser', '#e8788a', .9, 0, chips=.2, under='#b84a5c', under_metal=0, edge=.003, vary=.35, grime=.5, bevel=.003, scale=24, bump=.3, bump_scale=420)
    s['eraser2'] = paint('eraser2', '#3a62a8', .9, 0, chips=.2, under='#1f3a6c', under_metal=0, edge=.003, vary=.35, grime=.5, bevel=.003, scale=24, bump=.3, bump_scale=420)
    s['pencil'] = paint('pencil', '#eba31a', .32, 0, chips=.35, under='#c08e58', under_metal=0, edge=.0010, bevel=.0006, scale=40, vary=.12, **fine)
    s['note'] = paint('note', '#f7dc4a', .85, 0, chips=0, vary=.15, grime=.3, bevel=0, scale=40)
    s['card'] = paint('card', '#b98a56', .9, 0, chips=.3, under='#7a5530', under_metal=0, edge=.002, vary=.3, grime=.5, bevel=.0012, scale=30)
    s['coffee'] = paint('coffee', '#2a1408', .12, 0, chips=0, vary=.3, grime=0, bevel=0, scale=40)
    # The garden.
    s['kettle'] = paint('kettle', '#141518', .18, 0, chips=.35, under='#77746c', edge=.0022, bevel=.0014, scale=15, vary=.2, **fine)
    s['zinc'] = paint('zinc', '#8f9290', .42, .9, chips=.3, under='#c9c7c0', under_metal=1, edge=.002, vary=.55, grime=.7, grime_dist=.02, bevel=.0010, scale=30)
    s['soot'] = paint('soot', '#241d1a', .8, .3, chips=.4, under='#7a4a86', under_metal=.9, under_rough=.3, edge=.0030, vary=.6, grime=.6, bevel=.0010, scale=30)
    s['sausage'] = paint('sausage', '#a8431c', .28, 0, chips=0, vary=.6, grime=.35, grime_dist=.006, bevel=0, scale=60, stripes=('#3a1408', .0135, (.55, .83, 0)))
    s['corn'] = paint('corn', '#f2b928', .4, 0, chips=0, vary=.35, grime=.8, grime_color='#7a4208', grime_dist=.004, bevel=0, scale=60, bump=1, bump_scale=330)
    s['leaf'] = paint('leaf', '#5f9a34', .6, 0, chips=0, vary=.5, grime=.5, bevel=0, scale=50)
    s['coals'] = coals('coals')
    s['checks'] = checks('checks', '#c01f26')
    s['mallow'] = paint('mallow', '#f7f1e6', .85, 0, chips=0, vary=.06, grime=.25, grime_color='#d9b98a', grime_dist=.012, bevel=.002, scale=40)
    s['gasblue'] = paint('gasblue', '#1f5fae', .32, 0, chips=.5, under='#a9a49a', edge=.0020, bevel=.0014, scale=18, vary=.18, **fine)
    s['gasgreen'] = paint('gasgreen', '#2f8a3c', .32, 0, chips=.5, under='#a9a49a', edge=.0020, bevel=.0014, scale=18, vary=.18, **fine)
    s['pilot'] = glow('pilot', '#3a86ff')
    # The coast.
    s['rock'] = rock('rock')
    s['sea'] = water('sea')
    s['wash'] = paint('wash', '#ece6d8', .5, 0, chips=.5, under='#8a5a34', under_metal=.2, edge=.0024, bevel=.0016, scale=17, vary=.14, grime=.5, grime_dist=.02,
                      streak=0, grime_color='#5a3a20')
    s['band'] = paint('band', '#bf1f1c', .45, 0, chips=.55, under='#e6d8c4', under_metal=0, edge=.0024, bevel=.0016, scale=17, vary=.25, grime=.45, grime_dist=.02)
    s['navy'] = paint('navy', '#1a2a52', .7, 0, chips=0, vary=.25, grime=.4, bevel=.0008, scale=50)
    s['down'] = paint('down', '#f4f1ea', .85, 0, chips=0, vary=.12, grime=.45, grime_color='#8a8072', grime_dist=.010, bevel=.0016, scale=60, bump=.3, bump_scale=300)
    s['plume'] = paint('plume', '#8f979c', .8, 0, chips=0, vary=.35, grime=.5, grime_dist=.008, bevel=.0008, scale=60, bump=.4, bump_scale=260)
    s['bill'] = paint('bill', '#f2a51c', .4, 0, chips=0, vary=.25, grime=.35, bevel=.0004, scale=60)
    s['lamp'] = glow('lamp', '#fff2c0')
    s['oil'] = glow('oil', '#ffb347')
    s['door'] = paint('door', '#2f6f9e', .5, 0, chips=.5, under='#c08e58', under_metal=0, edge=.0014, bevel=.0010, scale=30, vary=.2, **fine)
    return s


# ---------------------------------------------------------------- shapes

def board(pts, widths):
    """The outline of a board sawn along a path: (x, y) points with half a width each."""
    p = [V(a) for a in pts]
    left, right = [], []
    for i, a in enumerate(p):
        d = (p[min(len(p) - 1, i + 1)] - p[max(0, i - 1)]).normalized()
        n = V((-d.y, d.x)) * widths[i]
        left.append(a + n)
        right.append(a - n)
    return [tuple(a) for a in left + right[::-1]]


def turned(k, prof, a, b, seg=12, mat=None, node=None):
    """A lathe shape from `a` towards `b`; heights count from `a`."""
    a, b = V(a), V(b)
    q = (b - a).normalized().to_track_quat('Z', 'Y').to_matrix().to_4x4()
    k.lathe(prof, seg, m=Matrix.Translation(a) @ q, mat=mat, node=node)


def stick(k, a, b, r, mat, seg=6, node=None):
    """A plain rod between two points."""
    a, b = V(a), V(b)
    L = (b - a).length
    turned(k, [(0, 0), (r, 0), (r, L), (0, L)], a, b, seg, mat, node)


def peg(k, s, at, along, h=.021):
    """A clothes peg astride a line."""
    a = V(along).normalized()
    side = a.cross(V((0, 0, 1))).normalized()
    q = Matrix((a, side, V((0, 0, 1)))).transposed().to_4x4()
    m = Matrix.Translation(V(at)) @ q
    for d in (-1, 1):
        k.box((.0048, .0030, h), 0, 1, m=m @ T(0, d * .0021, -h * .14) @ R(d * 5, 'X'), mat=s['pine'])
    k.box((.0054, .0082, .0022), 0, 1, m=m @ T(0, 0, h * .06), mat=s['bare'])


def folded(k, s, m, r, L, mat, folds=6, node=None):
    """A closed paper umbrella, its top at the origin, open towards +Y: pleats that hug the stick."""
    secs = []
    for t, f in ((0, .10), (.10, .30), (.42, .66), (.80, 1.0), (.95, .98), (1.0, .80)):
        ring = []
        for i in range(folds * 2):
            a = math.pi * i / folds + t * .5
            q = r * f * (1 if i % 2 else (.50 + .30 * (1 - t)))
            ring.append(V((math.cos(a) * q, t * L, math.sin(a) * q)))
        secs.append(ring)
    k.loft(secs, m=m, mat=s[mat], node=node)


def umbrella(k, s, m, mat, node=None, L=.262):
    """One bolt: a cocktail stick ahead, its little umbrella folded at the back. The middle lies at `m`."""
    k.lathe([(0, -L / 2 + .002), (.0026, -L / 2 + .002), (.0028, L / 2 - .026), (.0004, L / 2)], 7, m=m, axis='Y', mat=s['pine'], node=node)
    k.lathe([(0, -L / 2 - .004), (.0046, -L / 2 - .001), (.0050, -L / 2 + .004), (0, -L / 2 + .008)], 8, m=m, axis='Y', mat=s['gold'], node=node)
    folded(k, s, m @ T(0, -L / 2 + .004, 0), .0165, .118, mat, node=node)
    k.lathe([(.0028, .0), (.0052, .001), (.0052, .010), (.0028, .011)], 8, m=m, axis='Y', mat=s['print'], node=node)


# ---------------------------------------------------------------- Hush

def hush(k, s):
    """A crossbow out of a hotel's coat hanger and a washing line. The bolts are cocktail umbrellas."""
    g = 'hush'
    k.node = f'{g}_body'
    zs = .0665                      # where the string runs, and the umbrella lies
    # The tiller: a table leg, once.
    k.prism([(-.102, .012), (-.106, .040), (-.080, .054), (.296, .054), (.302, .0445), (.366, .0445), (.372, .038), (.368, .018), (.330, .010), (.215, .002), (.190, -.004),
             (.066, -.004), (-.060, -.004)], .038, .007, 3, mat=s['wood'])
    k.box((.0095, .286, .003), 0, 1, m=T(0, .150, .0535), mat=s['dark'])
    for sx in (-1, 1):
        k.box((.0050, .280, .0060), .0014, 1, m=T(.0085 * sx, .152, .0560), mat=s['brass'])
        for y in (.030, .272):
            k.cyl(.0040, .002, bevel=.0006, seg=8, m=T(.0085 * sx, y, .0594), mat=s['bare'])
    grip(k, s, 'wood2', -.004, -.002, 13, .100)
    guard(k, s, .036, -.004)
    # Where the string is caught, and a bridge over it for a sight.
    k.box((.026, .030, .012), .003, 1, m=T(0, .044, .0585), mat=s['bare'])
    k.cyl(.0070, .032, bevel=.001, seg=12, m=T(0, .046, .0600), axis='X', mat=s['steel'])
    k.prism([(-.084, .050), (-.076, .074), (-.068, .078), (.004, .078), (.012, .074), (.020, .056), (.008, .056), (.000, .070), (-.064, .070), (-.068, .050)], .022, .002, 1, mat=s['steel'])
    rail(k, s, -.066, .004, .0800)
    # The butt is a clothes iron; its handle is where the hole of a stock would be.
    k.prism([(-.094, .048), (-.094, .012), (-.150, -.002), (-.208, -.004), (-.214, .008), (-.214, .030), (-.206, .040), (-.150, .044)], .032, .008, 2, mat=s['wood'])
    side = [(0, .080), (.013, .061), (.024, .034), (.0315, .004), (.0335, -.026), (.0325, -.052), (.0290, -.060)]
    sole = side + [(-x, z) for x, z in side[:0:-1]]
    k.prism([(x, z) for x, z in sole], .010, .002, 1, m=T(0, -.297, 0), axis='Y', mat=s['bare'])
    secs = []
    for y, f in ((-.292, .97), (-.286, .985), (-.268, .95), (-.262, .88)):
        secs.append([V((x * f, y, (z + .004) * f - .004)) for x, z in sole])
    k.loft(secs, mat=s['kettle'])
    for z in (.030, -.038):
        k.lathe([(.0120, 0), (.0085, .004), (.0060, .010), (.0060, .034), (.0085, .040), (0, .042)], 12, m=T(0, -.264, z), axis='Y', mat=s['bare'])
    k.tube(smooth([V((0, -.222, -.052)), V((0, -.2165, -.036)), V((0, -.2150, -.004)), V((0, -.2165, .028)), V((0, -.222, .044))], 2), [.0080, .0100, .0108, .0112, .0114, .0112, .0108, .0100, .0080],
           10, mat=s['crimson'])
    for x, z in ((0, .052), (.010, .026), (-.010, .026), (.015, -.004), (-.015, -.004), (.016, -.034), (-.016, -.034), (0, -.020)):
        k.cyl(.0024, .0012, bevel=0, seg=6, m=T(x, -.3022, z), axis='Y', mat=s['dark'])
    # The coat hanger. A hotel burns its name into them, so that nobody takes one along.
    half = [(.040, .3505), (.085, .3420), (.130, .3230), (.172, .2960), (.205, .2690), (.2205, .2540)]
    wide = [.0185, .0180, .0168, .0152, .0134, .0088]
    pts = [(-x, y) for x, y in half[::-1]] + [(0, .3520)] + half
    k.prism(board(pts, wide[::-1] + [.0188] + wide), .0140, .0048, 2, m=T(0, 0, .0515), axis='Z', mat=s['beech'])
    top = .0515 + .0070 + .0003
    for sx, text in ((-1, 'PROPERTY OF'), (1, 'GRAND HOTEL')):
        a, b = V((.036 * sx, .3490, 0)), V((.166 * sx, .3010, 0))
        d = (b - a) * sx
        letters(k, text, .0172, ((a.x + b.x) / 2, (a.y + b.y) / 2 + .0015, top), d, V((0, 0, 1)).cross(d), s['burnt'], 'LiberationSerif-Bold')
    hook = [V((0, .366, .0515)), V((0, .386, .0515)), V((.004, .3965, .0515)), V((.0145, .4030, .0515))]
    c = V((0, .4270, .0515))
    hook += [c + V((math.cos(math.radians(a)), math.sin(math.radians(a)), 0)) * .0275 for a in (-32, -4, 24, 52, 80, 108, 136, 164, 190, 210)]
    k.tube(hook, .0031, 8, mat=s['chrome'])
    k.ball(.0044, 8, 6, m=Matrix.Translation(hook[-1]), mat=s['chrome'])
    k.lathe([(0, -.004), (.0062, -.004), (.0068, 0), (.0062, .006), (0, .007)], 10, m=T(0, .372, .0515), axis='Y', mat=s['brass'])
    # Tied on with cord, crosswise.
    for sx in (-1, 1):
        for d in (0, .0062):
            loop = [V((-.0215, .3345 + d, .0085)), V((-.0215, .3345 + d, .0520)), V((-.0170, .3365 + d, .0610)), V((.0170, .3600 + d, .0610)), V((.0215, .3620 + d, .0520)), V((.0215, .3620 + d, .0085))]
            if sx > 0:
                loop = [V((-p.x, p.y, p.z)) for p in loop]
            k.tube(loop, .0032, 6, closed=True, mat=s['line'])
    for sx in (-1, 1):
        # The line's knots at both ends of the hanger.
        k.torus(.0100, .0026, 10, 5, m=T(.2160 * sx, .2580, .0515) @ R(-45 * sx, 'Z') @ R(90, 'Y'), mat=s['line'])
        k.tube([V((.2200 * sx, .2500, .0450)), V((.2230 * sx, .2470, .0300)), V((.2210 * sx, .2470, .0160))], [.0022, .0022, .0034], 5, mat=s['line'])
    for sx, y in ((1, .222), (1, .236), (-1, .226)):
        peg(k, s, (.0205 * sx, y, .0300), (0, 1, 0))
    # The string: a washing line with washing on it.
    k.node = f'{g}_bolt'
    tip, mid = V((.2130, .2560, .0545)), V((.0060, .0560, zs))
    for sx in (-1, 1):
        a, b = V((tip.x * sx, tip.y, tip.z)), V((mid.x * sx, mid.y, mid.z))
        k.tube([a, a.lerp(b, .5) - V((0, 0, .0030)), b], .0021, 6, cap=False, mat=s['line'])
    k.lathe([(.0021, -.0075), (.0036, -.0060), (.0036, .0060), (.0021, .0075)], 8, m=T(0, .0545, zs), axis='X', mat=s['red'])

    def pinned(sx, t, shape, mat, thick=.0036, pegs=(), bulge=.0035):
        """A flat piece of washing hanging from the string at `t` of the way in. shape: (along, down) points."""
        a, b = V((tip.x * sx, tip.y, tip.z)), V((mid.x * sx, mid.y, mid.z))
        u = (b - a).normalized()
        o = a.lerp(b, t) - V((0, 0, .0022))
        n = u.cross(V((0, 0, -1))).normalized()
        secs = []
        for d in (-thick / 2, thick / 2):
            secs.append([o + u * x + V((0, 0, -z)) + n * (d + bulge * math.sin(x * 160) * min(1, z / .03)) for x, z in shape])
        k.loft(secs, mat=s[mat])
        for x in pegs:
            peg(k, s, o + u * x + V((0, 0, .0030)), u)
    # Boxer shorts on the right, a hanky and the sock's lost brother on the left.
    pinned(1, .22, [(0, 0), (.018, .001), (.036, .001), (.054, 0), (.0565, .024), (.0590, .050), (.0325, .053), (.0290, .034), (.0265, .034), (.0225, .053), (-.0045, .050), (-.0025, .024)], 'shorts', .0050, (.006, .048))
    pinned(-1, .16, [(0, 0), (.022, .003), (.044, 0), (.0455, .022), (.0440, .044), (.022, .047), (0, .044), (-.0015, .022)], 'hanky', .0036, (.003, .041))
    pinned(-1, .47, [(0, 0), (.0150, 0), (.0155, .022), (.0165, .036), (.0260, .046), (.0285, .054), (.0230, .060), (.0110, .057), (.0020, .049), (-.0010, .030)], 'sock', .0075, (.0075,), 0)
    # The magazine: a sock full of umbrellas, held by two pegs.
    k.node = f'{g}_mag'
    y = .1180
    k.lathe([(.0300, -.030), (.0345, -.028), (.0350, -.016), (.0345, -.006), (.0320, -.004), (.0270, -.006), (.0250, -.012), (0, -.012)], 16, m=T(0, y, 0), mat=s['heel'])
    k.tube([V((0, y, -.026)), V((0, y - .001, -.050)), V((0, y - .002, -.075)), V((0, y - .001, -.098)), V((0, y + .004, -.114))], [.0320, .0325, .0305, .0290, .0285], 14, mat=s['sock'])
    k.ball(.0292, 14, 8, m=T(0, y - .002, -.114) @ S(.98, .98, 1.0), mat=s['heel'])
    k.tube([V((0, y + .004, -.119)), V((0, y + .026, -.126)), V((0, y + .048, -.132)), V((0, y + .062, -.136))], [.0275, .0285, .0275, .0265], 14, mat=s['foot'])
    k.ball(.0262, 14, 8, m=T(0, y + .064, -.1365) @ R(-16, 'X') @ S(1.0, .92, .96), mat=s['heel'])
    for i, (x, dy, lean, side_, mat) in enumerate(((.0265, -.012, -8, 7, 'pink'), (.0270, .012, 9, 6, 'lemon'), (-.0265, -.013, -9, -7, 'mint'), (-.0275, .011, 7, -7, 'mango'))):
        m = T(x, y + dy, -.022) @ R(side_, 'Y') @ R(lean, 'X') @ R(90, 'X')
        # Their tops look out, pointing up: the paper opens downwards into the sock.
        up = m @ T(0, 0, 0)
        folded(k, s, up @ R(180, 'X') @ T(0, -.082, 0), .0140, .090, mat)
        k.lathe([(0, .080), (.0036, .081), (.0040, .085), (0, .088)], 7, m=up, axis='Y', mat=s['gold'])
    for sx in (-1, 1):
        peg(k, s, (.0350 * sx, y, -.0060), (0, 1, 0), .026)
    # What lies ready, what flies, and what is left where it hits.
    umbrella(k, s, T(0, .0600 + .135, zs + .0040), 'pink', f'{g}_pop')
    k.node = f'{g}_shot'
    umbrella(k, s, T(0, 0, 0), 'inside', f'{g}_shot')
    k.node = f'{g}_open'
    L = .262
    k.lathe([(0, -L / 2 + .002), (.0026, -L / 2 + .002), (.0028, L / 2 - .026), (.0004, L / 2)], 6, axis='Y', mat=s['pine'])
    k.lathe([(0, -L / 2 - .006), (.0050, -L / 2 - .002), (.0054, -L / 2 + .003), (0, -L / 2 + .006)], 8, axis='Y', mat=s['gold'])
    n, top = 10, -L / 2 + .003
    prof = [(.0040, .0), (.0300, .0065), (.0600, .0190), (.0860, .0370)]
    outer, inner = [], []
    for j, (r, h) in enumerate(prof):
        a_, b_ = [], []
        for i in range(n * 2):
            q = r if i % 2 == 0 else r * (.955 if j == 3 else .985)
            a = TAU * i / (n * 2)
            a_.append(V((math.cos(a) * q, top + h + (0 if i % 2 == 0 else .0018 * j), math.sin(a) * q)))
            b_.append(V((math.cos(a) * q * .985, top + h + .0016 + (0 if i % 2 == 0 else .0018 * j), math.sin(a) * q * .985)))
        outer.append(a_)
        inner.append(b_)
    k.loft(outer, cap=False, mat=s['blossom'])
    under = k.loft(inner[::-1], cap=False, mat=s['under'])
    face(under, V((0, 1, 0)))
    for i in range(5):
        a = TAU * i / 5
        d = V((math.cos(a), 0, math.sin(a)))
        k.tube([V((0, top + .050, 0)) + d * .003, V((0, top + .020, 0)) + d * .050], .0011, 4, cap=False, mat=s['pine'])
    face(k.parts[-7], V((0, -1, 0)))
    SOCKETS[g] = dict(barrel=[0, .340, zs + .004], lengths={}, mag=[0, y, -.010], optic=[0, -.030, .0855], eject=[.030, .060, .060], left=[0, .212, -.010], right=[0, -.012, -.045],
                      stock=[0, -.302, .004], move='string', pivot=[0, .2560, zs], bolt=.12, pop=[0, .0600 + .135, zs + .0040], tip=.06, iron=.034)


def face(ob, d):
    """Turns a thin open shape so that it is seen from the side `d` points to."""
    me = ob.data
    if sum(p.normal.dot(d) * p.area for p in me.polygons) < 0:
        me.flip_normals()


# ---------------------------------------------------------------- Riveter

def pencil(k, s, a, b, r=.0062, node=None):
    """A yellow pencil from its rubber at `a` to its point at `b`."""
    a, b = V(a), V(b)
    L = (b - a).length
    turned(k, [(0, 0), (r * .86, .0008), (r * .90, .010), (0, .010)], a, b, 8, s['eraser'], node)
    turned(k, [(0, .009), (r * 1.02, .009), (r * 1.02, .020), (0, .020)], a, b, 8, s['bare'], node)
    turned(k, [(0, .019), (r, .019), (r, L - .020), (0, L - .020)], a, b, 6, s['pencil'], node)
    turned(k, [(r * .96, L - .020), (.0016, L - .0045), (0, L - .0045)], a, b, 6, s['pine'], node)
    turned(k, [(.0017, L - .0050), (0, L)], a, b, 6, s['ink'], node)


def rivet(k, s, m, node=None, seg=9):
    """Head behind, point ahead, along +Y."""
    k.lathe([(0, -.0125), (.0050, -.0118), (.0082, -.0085), (.0088, -.0050), (.0086, -.0042), (.0044, -.0040), (.0042, .0100), (.0010, .0150), (0, .0150)], seg, m=m, axis='Y', mat=s['copper'], node=node)
    k.lathe([(.0089, -.0066), (.0096, -.0058), (.0096, -.0048), (.0086, -.0042)], seg, m=m, axis='Y', mat=s['ember'], node=node)


def riveter(k, s):
    """An office stapler that got a deadline."""
    g = 'riveter'
    k.node = f'{g}_body'
    zb = .0320                       # the row of rivets, and the hole they leave by
    # The lower jaw, with the little plate that bends the ends.
    k.prism([(-.086, .006), (-.078, -.006), (.350, -.006), (.364, .000), (.366, .008), (.354, .0125), (-.080, .0150)], .048, .0045, 2, mat=s['steel'])
    k.box((.041, .046, .0030), .001, 1, m=T(0, .334, .0130), mat=s['chrome'])
    for sx in (-1, 1):
        k.torus(.0062, .0014, 8, 4, m=T(.0075 * sx, .334, .0146), arc=180, mat=s['dark'])
        k.prism([(-.096, .000), (-.060, .000), (-.050, .030), (-.056, .062), (-.072, .070), (-.092, .062), (-.100, .034)], .0042, .0012, 1, m=T(.0275 * sx, 0, 0), mat=s['bare'])
        k.cyl(.0085, .0060, bevel=.0012, seg=12, m=T(.0310 * sx, -.072, .0420), axis='X', mat=s['brass'])
        k.bolts([(.0246 * sx, .020, .004), (.0246 * sx, .180, .004), (.0246 * sx, .300, .004)], (sx, 0, 0), .0034, .0024, 7, mat=s['bare'])
    k.box((.0600, .010, .030), .002, 1, m=T(0, -.092, .034), mat=s['bare'])
    # The bright rail with the rivets in it, and where they leave.
    k.box((.0265, .398, .0200), .003, 1, m=T(0, .136, zb - .0015), mat=s['chrome'])
    pipe(k, s, .0135, .0080, .334, .4100, 0, zb, 'steel', 16)
    k.lathe([(.0130, -.006), (.0166, -.005), (.0166, .005), (.0130, .006)], 16, m=T(0, .372, zb), axis='Y', mat=s['office'])
    k.lathe([(.0120, -.0040), (.0156, -.0030), (.0156, .0030), (.0120, .0040)], 16, m=T(0, .4060, zb), axis='Y', mat=s['bare'])
    # The grip: a handful of pencils and two rubber bands.
    lean = R(13, 'X')
    for x, y, d in ((-.0088, .0100, 0), (.0088, .0100, .004), (-.0088, -.0075, .002), (.0088, -.0075, -.002), (0, -.0230, .001), (0, .0010, -.005)):
        a, b = lean @ V((x, y, -.112 + d)), lean @ V((x, y, .004))
        r = .0088
        turned(k, [(0, 0), (r * .84, .0010), (r * .88, .012), (0, .012)], a, b, 8, s['eraser'])
        turned(k, [(0, .011), (r * 1.0, .011), (r * 1.0, .024), (0, .024)], a, b, 8, s['bare'])
        turned(k, [(0, .023), (r, .023), (r, (b - a).length), (0, (b - a).length)], a, b, 6, s['pencil'])
    for h, mat in ((-.030, 'gasblue'), (-.074, 'red')):
        loop = [lean @ V(p) for p in ((-.0180, .0145, h), (-.0100, .0200, h), (.0100, .0200, h), (.0180, .0145, h), (.0184, -.0080, h), (.0080, -.0320, h), (-.0080, -.0320, h), (-.0184, -.0080, h))]
        k.tube(loop, .0026, 5, closed=True, mat=s[mat])
    guard(k, s, .036, -.006)
    # In front one holds a rubber stamp.
    k.box((.044, .070, .0100), .003, 2, m=T(0, .2350, -.0110), mat=s['pine'])
    k.box((.039, .064, .0050), .0014, 1, m=T(0, .2350, -.0040), mat=s['eraser'])
    k.lathe([(0, -.0900), (.0120, -.0885), (.0168, -.0800), (.0172, -.0680), (.0140, -.0540), (.0108, -.0380), (.0104, -.0260), (.0128, -.0190), (.0140, -.0155), (0, -.0150)], 16, m=T(0, .2350, 0), mat=s['crimson'])
    # The stock: a set square with an eraser for the shoulder.
    A, B, C = V((-.092, .0560)), V((-.2860, .0560)), V((-.2860, -.0860))
    a, b, c = V((-.1500, .0370)), V((-.2660, .0370)), V((-.2660, -.0470))
    for q in ((A, B, b, a), (B, C, c, b), (C, A, a, c)):
        k.prism([tuple(p) for p in q], .0090, 0, m=T(0, 0, 0), mat=s['ruler'])
    for sx in (-1, 1):
        x = .0047 * sx
        for i in range(17):
            y = -.106 - i * .0105
            h = .0095 if i % 5 == 0 else .0058
            q = [(x, y - .0006, .0560), (x, y + .0006, .0560), (x, y + .0006, .0560 - h), (x, y - .0006, .0560 - h)]
            decal(k, q if sx < 0 else q[::-1], s['ink'])
        for i, t in enumerate(('1', '2', '3')):
            letters(k, t, .0105, (x, -.1585 - i * .0525, .0415), (0, sx, 0), (0, 0, 1), s['ink'])
    k.box((.0170, .040, .0180), .003, 1, m=T(0, -.112, .0480), mat=s['steel'])
    k.prism([(-.2800, .0100), (-.2800, .0640), (-.2860, .0700), (-.3060, .0660), (-.3110, .0600), (-.3110, .0100)], .0330, .0050, 2, mat=s['eraser2'])
    k.prism([(-.2800, .0100), (-.3110, .0100), (-.3110, -.0800), (-.3060, -.0890), (-.2860, -.0930), (-.2800, -.0870)], .0330, .0050, 2, mat=s['eraser'])
    # An alarm clock on top of it all: it is always one minute to five.
    cy, cz = -.0790, .1130
    m = T(0, cy, cz)
    k.lathe([(0, .0180), (.0200, .0175), (.0330, .0120), (.0372, .0040), (.0372, -.0130)], 26, m=m, axis='Y', mat=s['clock'])
    k.lathe([(.0368, -.0190), (.0392, -.0178), (.0392, -.0138), (.0372, -.0120)], 26, m=m, axis='Y', cap=False, mat=s['brass'])
    face(k.lathe([(.0368, -.0190), (.0344, -.0176), (.0338, -.0150)], 26, m=m, axis='Y', cap=False, mat=s['brass']), V((0, -1, 0)))
    face(k.lathe([(.0345, -.0150), (0, -.0150)], 26, m=m, axis='Y', cap=False, mat=s['dial']), V((0, -1, 0)))
    f = cy - .0152
    for i in range(12):
        a_ = TAU * i / 12
        if i % 3:
            d, w = V((math.sin(a_), 0, math.cos(a_))), V((math.cos(a_), 0, -math.sin(a_)))
            o = V((0, f, cz))
            decal(k, [o + d * .0325 - w * .0010, o + d * .0270 - w * .0010, o + d * .0270 + w * .0010, o + d * .0325 + w * .0010], s['ink'])
    for t, x, z in (('12', 0, .0255), ('3', .0265, 0), ('6', 0, -.0255), ('9', -.0265, 0)):
        letters(k, t, .0125, (x, f, cz + z), (1, 0, 0), (0, 0, 1), s['ink'])
    # The short hand on five.
    d = V((math.sin(TAU * 5 / 12), 0, math.cos(TAU * 5 / 12)))
    w = V((d.z, 0, -d.x))
    o = V((0, f - .0006, cz))
    decal(k, [o + d * .0175, o + d * .0110 - w * .0024, o - d * .0030, o + d * .0110 + w * .0024], s['ink'])
    for sx in (-1, 1):
        # Bells, feet.
        t = T(.0215 * sx, cy, cz + .0350) @ R(33 * sx, 'Y')
        k.cyl(.0022, .012, bevel=0, seg=6, m=t @ T(0, 0, .0020), mat=s['bare'])
        k.lathe([(.0172, .0060), (.0176, .0074), (.0158, .0140), (.0105, .0190), (0, .0212)], 16, m=t, mat=s['brass'])
        k.lathe([(0, .0085), (.0160, .0062), (.0172, .0060)], 16, m=t, mat=s['dark'])
        k.ball(.0026, 7, 5, m=t @ T(0, 0, .0222), mat=s['bare'])
        turned(k, [(0, 0), (.0040, 0), (.0030, .0130), (.0044, .0170), (0, .0180)], (.0190 * sx, cy, cz - .0290), (.0270 * sx, cy, cz - .0450), 8, s['brass'])
    k.tube([V((-.0250, cy, cz + .0560)), V((-.0220, cy, cz + .0660)), V((-.0100, cy, cz + .0730)), V((.0100, cy, cz + .0730)), V((.0220, cy, cz + .0660)), V((.0250, cy, cz + .0560))], .0021, 7, mat=s['bare'])
    k.tube([V((0, cy, cz + .0350)), V((0, cy, cz + .0560))], .0014, 6, mat=s['bare'])
    k.cyl(.0036, .0110, bevel=.0010, seg=8, m=T(0, cy, cz + .0560), axis='X', mat=s['bare'])
    k.cyl(.0030, .0120, bevel=.0004, seg=8, m=T(0, cy + .0220, cz), axis='Y', mat=s['brass'])
    k.box((.0220, .0030, .0090), .0014, 1, m=T(0, cy + .0290, cz), mat=s['brass'])
    # The upper jaw: red, chipped, a black pad where the fist lands. It stands a little open.
    k.node = f'{g}_bolt'
    hinge = T(0, -.0720, .0420) @ R(3.2, 'X') @ T(0, .0720, -.0420)
    k.prism([(-.0820, .0420), (-.0800, .0560), (-.0640, .0650), (.1000, .0720), (.2700, .0800), (.3300, .0800), (.3560, .0720), (.3680, .0560), (.3640, .0440), (.3400, .0420)], .0500, .0100, 3,
            m=hinge, mat=s['office'])
    k.prism([(.2380, .0790), (.2460, .0860), (.3300, .0862), (.3480, .0800), (.3560, .0725)], .0350, .0040, 2, m=hinge, mat=s['rubber'])
    for sx in (-1, 1):
        k.box((.0012, .3700, .0032), 0, 1, m=hinge @ T(.0252 * sx, .1500, .0480), mat=s['chrome'])
        letters(k, 'COMPLAINTS', .0210, hinge @ V((.0254 * sx, .1550, .0612)), (0, sx, 0), (0, 0, 1), s['print'], spacing=1.12)
    # A note, so that nothing is forgotten.
    top = lambda y: .0650 + (y + .0640) * .0427 + .0008
    q = [(-.0070, .0225), (.0170, .0210), (.0185, .0540), (-.0135, .0555), (-.0147, .0300)]
    decal(k, [hinge @ V((x, y, top(y) + .0008)) for x, y in q], s['note'])
    decal(k, [hinge @ V((x, y, top(y) + z)) for x, y, z in ((-.0147, .0300, .0008), (-.0128, .0232, .0062), (-.0070, .0225, .0008))], s['note'])
    at = lambda x, y: hinge @ V((x, y, top(y) + .0014))
    letters(k, 'TO DO', .0085, at(.0020, .0485), (1, 0, 0), (0, 1, .0427), s['ink'])
    for i, t in enumerate(('YOU', 'THEM')):
        letters(k, t, .0068, at(.0040, .0390 - i * .0085), (1, 0, 0), (0, 1, .0427), s['burnt'])
        x, y = -.0085, .0390 - i * .0085
        decal(k, [at(x - .0020, y - .0020), at(x + .0020, y - .0020), at(x + .0020, y + .0020), at(x - .0020, y + .0020)], s['office'])
    # The long hand: it stands on twelve and runs once round while the rivets wait.
    k.node = f'{g}_pop'
    o = V((0, f - .0014, cz))
    k.prism([(-.0012, -.0060), (.0012, -.0060), (.0017, .0180), (0, .0290), (-.0017, .0180)], .0012, 0, m=Matrix.Translation(o), axis='Y', mat=s['red'])
    k.cyl(.0032, .0026, bevel=.0006, seg=10, m=Matrix.Translation(o), axis='Y', mat=s['brass'])
    # Three ways to carry rivets: a box, a bigger box, a coffee mug.
    y = .1080
    for name, h, mat in (('mag20', .056, 'card'), ('mag30', .092, 'gasblue')):
        k.node = f'{g}_{name}'
        k.box((.0340, .0500, .0160), .002, 1, m=T(0, y, -.0120), mat=s['steel'])
        k.box((.0400, .0580, h), .0022, 1, m=T(0, y, -.0170 - h / 2), mat=s[mat])
        k.box((.0410, .0590, .0140), .0022, 1, m=T(0, y, -.0170 - h + .0060), mat=s['cream' if name == 'mag30' else 'office'])
        for sx in (-1, 1):
            letters(k, 'RIVETS', .0145, (.0202 * sx, y, -.0170 - h * .40), (0, sx, 0), (0, 0, 1), s['print' if name == 'mag30' else 'ink'], spacing=1.05)
            if name == 'mag30':
                letters(k, 'NOW ANGRIER', .0068, (.0202 * sx, y, -.0170 - h * .60), (0, sx, 0), (0, 0, 1), s['print'])
            rivet(k, s, T(.0225 * sx, y - .018, -.0220 - h) @ R(90, 'X') @ T(0, -.0120, 0))
    k.node = f'{g}_drum45'
    c, r = -.0660, .0425
    k.box((.0340, .0500, .0160), .002, 1, m=T(0, y, -.0120), mat=s['steel'])
    k.lathe([(0, -.0460), (.0360, -.0460), (.0410, -.0430), (r, -.0370), (r, .0400), (r - .0014, .0424), (r - .0036, .0424), (r - .0046, .0400), (r - .0046, .0330)], 26, m=T(0, y, c), mat=s['wash'])
    k.lathe([(r - .0044, .0335), (.0200, .0350), (0, .0355)], 20, m=T(0, y, c), mat=s['coffee'])
    k.tube(smooth([V((0, y + r - .003, c + .0260)), V((0, y + r + .0200, c + .0250)), V((0, y + r + .0290, c + .0020)), V((0, y + r + .0190, c - .0220)), V((0, y + r - .003, c - .0260))], 3), .0052, 8,
           up=(1, 0, 0), flat=.75, mat=s['wash'])
    for sx in (-1, 1):
        letters(k, 'MEH.', .0310, (r * 1.010 * sx, y, c - .0040), (0, sx, 0), (0, 0, 1), s['ink'], bend=r * 1.010)
    for i in range(9):
        a_ = TAU * i / 9 + .3
        m = T(math.cos(a_) * .0300, y + math.sin(a_) * .0300, c + .0420) @ R(math.degrees(a_), 'Z') @ R(-50 - 12 * (i % 3), 'Y') @ R(90, 'X')
        rivet(k, s, m, seg=7)
    k.node = f'{g}_shot'
    rivet(k, s, T(0, 0, 0))
    SOCKETS[g] = dict(barrel=[0, .4100, zb], lengths={}, mag=[0, y, -.0100], optic=[0, -.0400, .1000], eject=[.030, .040, .040], left=[0, .2350, -.0560], right=[0, -.012, -.046],
                      stock=[0, -.3110, -.0080], move='snap', pivot=[0, -.0720, .0420], bolt=3.4, pop=[0, f - .0014, cz], tip=.04)


# ---------------------------------------------------------------- Stoker

def bottle(k, s, y, r, h, top, mat, band, ring_=False):
    """A gas bottle standing upright, its valve at `top`."""
    z = top - .026
    k.lathe([(0, z - h), (r * .80, z - h), (r * .84, z - h + .0040), (r * .80, z - h + .0080), (r * .96, z - h + .0110), (r, z - h + .0190), (r, z - r * .52), (r * .93, z - r * .26),
             (r * .72, z - r * .08), (r * .34, z), (0, z)], 22, m=T(0, y, 0), mat=s[mat])
    k.lathe([(r * 1.004, z - h * .72), (r * 1.012, z - h * .71), (r * 1.012, z - h * .40), (r * 1.004, z - h * .39)], 22, m=T(0, y, 0), mat=s[band])
    k.lathe([(.0125, z - .002), (.0125, z + .008), (.0085, z + .010), (.0085, top - .004), (0, top - .003)], 12, m=T(0, y, 0), mat=s['brass'])
    k.cyl(.0060, .020, bevel=.001, seg=8, m=T(.0120, y, z + .0130), axis='X', mat=s['brass'])
    k.cyl(.0105, .0070, bevel=.0014, seg=10, m=T(.0250, y, z + .0130), axis='X', mat=s['office'])
    if ring_:
        k.lathe([(r * .60, z - r * .10), (r * .62, z + .012), (r * .58, z + .012), (r * .56, z - r * .10)], 18, m=T(0, y, 0), mat=s[mat], angle=250)


def flame_sign(k, at, sx, size, mat):
    """A little fire, printed."""
    pts = [(0, -.5), (.34, -.40), (.44, -.05), (.26, .28), (.20, .05), (.06, .62), (-.16, .18), (-.22, .32), (-.42, -.05), (-.32, -.40)]
    o = V(at)
    decal(k, [o + V((0, a * size * sx, b * size)) for a, b in pts], mat)
    f = k.parts[-1].data
    if f.polygons[0].normal.x * sx < 0:
        f.flip_normals()


def stoker(k, s):
    """A barbecue that was told to go outside, and did."""
    g = 'stoker'
    k.node = f'{g}_body'
    cy, cz, r = .0900, .0560, .0680          # the kettle
    # Under the bowl runs a bar that carries everything.
    k.prism([(-.052, .028), (-.056, .010), (-.040, -.004), (.066, -.006), (.110, -.022), (.236, -.022), (.246, -.012), (.240, -.004), (.130, .000), (.070, .016), (.030, .030)], .030, .004, 2, mat=s['steel'])
    grip(k, s, 'bakelite', -.004, -.002, 13, .102)
    guard(k, s, .034, -.006)
    # The bowl, open above.
    lat = [math.radians(a) for a in (-90, -76, -60, -44, -28, -12, 2)]
    prof = [(max(0, r * math.cos(a)) if a > -1.57 else 0, r * math.sin(a)) for a in lat]
    k.lathe(prof + [(r + .0022, .0040), (r + .0022, .0072), (r - .0034, .0072), (r - .0060, -.0160)], 28, m=T(0, cy, cz), mat=s['kettle'])
    k.lathe([(r - .0050, -.0150), (r * .55, -.0095), (0, -.0080)], 24, m=T(0, cy, cz), mat=s['coals'])
    rng = np.random.default_rng(4)
    for i in range(9):
        a, q = TAU * i / 9 + .4, r * (.42 + .32 * (i % 2))
        k.ball(1, 6, 4, m=T(math.cos(a) * q, cy + math.sin(a) * q, cz - .0060) @ R(rng.uniform(0, 180), 'Z') @ R(rng.uniform(-30, 30), 'X') @ S(.0125, .0098, .0076), mat=s['coals'])
    # The grate and what lies on it.
    zg = cz + .0085
    k.torus(r - .0026, .0022, 26, 5, m=T(0, cy, zg), mat=s['chrome'])
    for i in range(9):
        x = -.0520 + i * .0130
        L = math.sqrt(max(0, (r - .004) ** 2 - x * x))
        k.box((.0026, 2 * L, .0026), 0, 1, m=T(x, cy, zg), mat=s['chrome'])
    for x, dy, bend, mat in ((-.0290, .002, .0035, 'sausage'), (-.0020, -.004, -.0040, 'sausage')):
        path = [V((x + bend * (1 - (t * 2 - 1) ** 2) * 1.6, cy + dy + (t - .5) * .0880, zg + .0135)) for t in (0, .05, .16, .38, .62, .84, .95, 1)]
        k.tube(path, [.0040, .0090, .0118, .0124, .0124, .0118, .0090, .0040], 10, up=(0, 0, 1), mat=s[mat])
        for q in (path[0], path[-1]):
            k.ball(.0028, 6, 4, m=Matrix.Translation(q), mat=s['burnt'])
    k.lathe([(0, -.0400), (.0078, -.0380), (.0118, -.0240), (.0122, .0060), (.0104, .0280), (.0056, .0390), (0, .0410)], 12, m=T(.0290, cy - .002, zg + .0130) @ R(8, 'Z'), axis='Y', mat=s['corn'])
    for a in (-46, 0, 46):
        k.tube([V((.0310, cy - .036, zg + .010)), V((.0310 + a * .00016, cy - .054, zg + .0125 + abs(a) * .00008)), V((.0310 + a * .00040, cy - .070, zg + .0105))], [.0070, .0056, .0006], 5, flat=.35, up=(0, 0, 1), mat=s['leaf'])
    # The lid stands open on the left.
    hinge = T(-(r + .0010), cy, cz + .0070) @ R(-104, 'Y') @ T(r + .0010, 0, .0020)
    q = r + .0016
    lat = [math.radians(a) for a in (0, 14, 30, 46, 62, 78, 90)]
    cap = [(q * math.cos(a) if a < 1.57 else 0, q * math.sin(a) * .74) for a in lat]
    k.lathe([(q - .0050, .0030), (q - .0022, -.0032), (q + .0010, -.0032), (q + .0010, .0004)] + cap[1:], 28, m=hinge, cap=False, mat=s['office'])
    face(k.lathe([(a * .965, b * .95 + .0010) for a, b in cap], 24, m=hinge, cap=False, mat=s['zinc']), hinge.to_3x3() @ V((0, 0, -1)))
    for d in (-.0200, .0200):
        k.cyl(.0032, .0220, bevel=.0004, seg=7, m=hinge @ T(0, d, q * .74 + .0060), mat=s['bare'])
    k.lathe([(0, -.0310), (.0066, -.0300), (.0084, -.0160), (.0088, 0), (.0084, .0160), (.0066, .0300), (0, .0310)], 12, m=hinge @ T(0, 0, q * .74 + .0170), axis='Y', mat=s['beech'])
    k.cyl(.0135, .0030, bevel=.0006, seg=14, m=hinge @ T(.0330, 0, q * .655) @ R(28, 'Y'), mat=s['bare'])
    for i in range(3):
        k.cyl(.0026, .0010, bevel=0, seg=6, m=hinge @ T(.0330, 0, q * .655) @ R(28, 'Y') @ R(i * 120, 'Z') @ T(.0075, 0, .0018), mat=s['dark'])
    k.box((.0160, .0340, .0080), .002, 1, m=T(-(r + .0030), cy, cz + .0050), mat=s['bare'])
    # How hot is it? A dial that looks at the cook.
    m = T(.0060, cy - r * .955, cz - .0180) @ R(16, 'X')
    k.lathe([(0, .0060), (.0150, .0060), (.0162, .0020), (.0162, -.0040), (.0142, -.0052), (.0136, -.0036), (0, -.0036)], 18, m=m, axis='Y', mat=s['brass'])
    face(k.lathe([(.0137, -.0040), (0, -.0040)], 18, m=m, axis='Y', cap=False, mat=s['dial']), V((0, -1, 0)))
    for i in range(7):
        a = math.radians(-120 + i * 40)
        d, w = V((math.sin(a), 0, math.cos(a))), V((math.cos(a), 0, -math.sin(a)))
        decal(k, [m @ (d * .0125 - w * .0007 + V((0, -.0043, 0))), m @ (d * .0092 - w * .0007 + V((0, -.0043, 0))), m @ (d * .0092 + w * .0007 + V((0, -.0043, 0))), m @ (d * .0125 + w * .0007 + V((0, -.0043, 0)))],
              s['office' if i > 4 else 'ink'])
    d = V((math.sin(2.0), 0, math.cos(2.0)))
    w = V((d.z, 0, -d.x))
    decal(k, [m @ (d * .0110 + V((0, -.0047, 0))), m @ (-w * .0014 + V((0, -.0047, 0))), m @ (-d * .0030 + V((0, -.0047, 0))), m @ (w * .0014 + V((0, -.0047, 0)))], s['office'])
    # The stove pipe the fire leaves by.
    zp, y0, y1 = .0500, cy + r * .86, .4180
    k.lathe([(.0200, 0), (.0232, .001), (.0232, .010), (.0215, .012), (.0215, .118), (.0232, .120), (.0232, .128), (.0212, .130), (.0212, y1 - y0 - .072)], 20, m=T(0, y0, zp), axis='Y', mat=s['zinc'])
    k.lathe([(.0212, 0), (.0230, .001), (.0230, .012), (.0218, .014), (.0226, .034), (.0282, .062), (.0300, .072), (.0286, .0735), (.0262, .066), (.0190, .030), (.0180, .004), (0, .003)], 20,
            m=T(0, y1 - .0730, zp), axis='Y', mat=s['soot'])
    face(k.lathe([(.0186, 0), (0, .001)], 16, m=T(0, y1 - .0660, zp), axis='Y', cap=False, mat=s['throat']), V((0, 1, 0)))
    for i in range(3):
        k.box((.0056, .0300, .0040), .0010, 1, m=T(0, y1 - .1000, zp) @ R(60 + i * 120, 'Y') @ T(0, 0, .0210), mat=s['dark'])
    # Gas for the little blue flame that never goes out.
    k.tube(smooth([V((.0120, cy + .036, -.0060)), V((.0180, .170, .0160)), V((.0140, .220, .0235)), V((.0060, .320, .0245)), V((.0000, .392, .0190))], 3), .0030, 6, mat=s['copper'])
    k.lathe([(0, .388), (.0052, .388), (.0060, .398), (.0040, .404), (0, .404)], 9, m=T(0, 0, .0180), axis='Y', mat=s['brass'])
    k.lathe([(0, .403), (.0036, .406), (.0040, .412), (.0022, .421), (0, .430)], 8, m=T(0, 0, .0180), axis='Y', mat=s['pilot'])
    # One holds it by the handle that belongs to the lid.
    for y in (.1900, .2920):
        k.cyl(.0040, .0320, bevel=.0004, seg=7, m=T(0, y, .0160), mat=s['bare'])
        k.lathe([(.0216, -.0050), (.0244, -.0040), (.0244, .0040), (.0216, .0050)], 18, m=T(0, y, zp), axis='Y', mat=s['bare'])
    k.lathe([(0, -.0640), (.0110, -.0625), (.0140, -.0480), (.0148, 0), (.0140, .0480), (.0110, .0625), (0, .0640)], 14, m=T(0, .2410, -.0020), axis='Y', mat=s['beech'])
    # Hot sauce, within reach.
    m = T(.0385, .2050, zp + .0040)
    k.lathe([(0, -.0420), (.0125, -.0415), (.0145, -.0385), (.0145, .0180), (.0120, .0250), (.0085, .0275), (.0085, .0320), (.0070, .0330), (.0016, .0550), (0, .0550)], 14, m=m, axis='Y', mat=s['red'])
    k.lathe([(.0147, -.0300), (.0150, -.0295), (.0150, .0080), (.0147, .0085)], 14, m=m, axis='Y', mat=s['print'])
    letters(k, 'HOT', .0165, m @ V((.0153, -.0108, 0)), (0, 1, 0), (0, 0, 1), s['office'])
    k.lathe([(.0149, -.0030), (.0162, -.0025), (.0162, .0025), (.0149, .0030)], 14, m=m @ T(0, .0140, 0), axis='Y', mat=s['steel'])
    k.box((.0100, .0060, .0120), .001, 1, m=T(.0230, .2190, zp + .0020), mat=s['steel'])
    # A long fork along the top, for the marshmallow.
    zf = zp + .0370
    for y in (.1780, .3080):
        k.box((.0110, .0090, .0180), .0020, 1, m=T(0, y, zp + .0280), mat=s['steel'])
    k.lathe([(0, .160), (.0052, .161), (.0072, .172), (.0068, .200), (.0080, .232), (.0062, .246), (.0040, .250), (0, .250)], 10, m=T(0, 0, zf), axis='Y', mat=s['clock'])
    k.tube([V((0, .246, zf)), V((0, .400, zf + .0010)), V((0, .438, zf + .0010))], .0026, 6, mat=s['chrome'])
    for sx in (-1, 1):
        k.tube([V((0, .434, zf + .0010)), V((.0078 * sx, .447, zf + .0010)), V((.0078 * sx, .500, zf + .0010)), V((.0070 * sx, .532, zf + .0010))], [.0025, .0022, .0019, .0003], 6, mat=s['chrome'])
    # The stock is a turner for burgers, with a towel over it.
    k.tube([V((0, -.036, .020)), V((0, -.082, .0150)), V((0, -.136, .0080))], [.0110, .0140, .0120], 12, up=(1, 0, 0), flat=1.0, mat=s['beech'])
    k.lathe([(.0120, -.004), (.0142, -.003), (.0142, .003), (.0120, .004)], 12, m=T(0, -.0420, .0193) @ R(6, 'X'), axis='Y', mat=s['bare'])
    k.prism([(-.128, .0160), (-.128, .0010), (-.196, -.0120), (-.196, .0060)], .0066, .0010, 1, mat=s['chrome'])
    blade = lambda pts, d=.0052: k.prism(pts, d, .0008, 1, mat=s['chrome'])
    blade([(-.190, .0220), (-.190, -.0300), (-.212, -.0440), (-.212, .0360)])
    blade([(-.272, .0520), (-.272, -.0600), (-.292, -.0560), (-.292, .0480)])
    for i in range(5):
        a0, a1 = .0360 - i * .0168, .0520 - i * .0232
        blade([(-.208, a0), (-.208, a0 - .0098), (-.276, a1 - .0148), (-.276, a1)], .0040)
    k.box((.0300, .0240, .1240), .0100, 3, m=T(0, -.2960, -.0040), mat=s['checks'])
    # The towel, folded over the handle.
    for sx in (-1, 1):
        secs = []
        for i, z in enumerate((.0356, .0310, .0170, -.0080, -.0460)):
            x = (.0040, .0120, .0172, .0190, .0180)[i] * sx
            row = [V((x + math.sin(j * 1.9 + i) * .0016 * i * .5, -.0580 - j * .0125 - i * .0008, z - .0008 * (j - 2) ** 2 * (1 if i == 4 else 0) - j * .0018)) for j in range(5)]
            secs.append(row + [p + V((-.0028 * sx, 0, -.0012 if i == 0 else 0)) for p in row[::-1]])
        k.loft(secs, mat=s['checks'])
    # The marshmallow. It starts out white.
    k.node = f'{g}_pop'
    ym = .5120
    k.lathe([(0, -.0165), (.0130, -.0160), (.0172, -.0130), (.0184, -.0060), (.0184, .0060), (.0172, .0130), (.0130, .0160), (0, .0165)], 16, m=T(0, ym, zf + .0010), axis='Y', mat=s['mallow'])
    # Gas: for camping, for the garden, for the whole street.
    top = -.0220
    for name, rr, h, mat, band in (('mag20', .0390, .0560, 'gasblue', 'print'), ('mag30', .0360, .1080, 'gasgreen', 'print'), ('drum45', .0520, .1240, 'wash', 'band')):
        k.node = f'{g}_{name}'
        bottle(k, s, cy, rr, h, top, mat, band, name == 'drum45')
        z = top - .026 - h * .555
        for sx in (-1, 1):
            if name == 'drum45':
                letters(k, 'BIG GAS', .0180, (rr * 1.022 * sx, cy, z), (0, sx, 0), (0, 0, 1), s['print'], bend=rr * 1.022)
            else:
                flame_sign(k, (rr * 1.016 * sx, cy, z), sx, .0200 if name == 'mag30' else .0130, s['orange'])
    SOCKETS[g] = dict(barrel=[0, y1, zp], lengths={}, mag=[0, cy, -.0300], optic=[0, 0, .1000], eject=[.030, .040, .040], left=[0, .2410, -.0120], right=[0, -.012, -.046],
                      stock=[0, -.3080, -.0040], move='none', pivot=[0, cy, cz], bolt=0, pop=[0, ym, zf + .0010], tip=.02)


# ---------------------------------------------------------------- Breakwater

def gull(k, s, m, node):
    """Captain. He looks back at whoever holds the gun, and has seen better."""
    A = lambda *a, **b: None
    ball = lambda size, at, rot, mat, seg=12, rings=8: k.ball(1, seg, rings, m=m @ T(*at) @ rot @ S(*size), mat=s[mat], node=node)
    I = Matrix.Identity(4)
    # Body, breast, wings, tail. He faces -Y.
    k.loft([[V((math.cos(a) * w, y, z + math.sin(a) * (h if math.sin(a) > 0 else h * 1.1))) for a in [TAU * i / 12 for i in range(12)]]
            for y, w, h, z in ((-.0235, .0010, .0010, .0420), (-.0220, .0085, .0095, .0410), (-.0140, .0150, .0150, .0365), (.0020, .0172, .0160, .0335), (.0180, .0135, .0120, .0340), (.0300, .0070, .0065, .0365), (.0350, .0010, .0010, .0375))],
           m=m, mat=s['down'], node=node)
    for sx in (-1, 1):
        ball((.0046, .0265, .0125), (.0150 * sx, .0060, .0370), R(-9, 'X') @ R(-7 * sx, 'Z'), 'plume', 10, 7)
        k.prism([(.0200, .0350), (.0460, .0400), (.0520, .0440), (.0420, .0450), (.0180, .0430)], .0030, .0006, 1, m=m @ T(.0085 * sx, 0, 0) @ R(-5 * sx, 'Z'), mat=s['ink'], node=node)
        # Legs and feet.
        k.tube([m @ V((.0072 * sx, .0040, .0210)), m @ V((.0076 * sx, .0060, .0100)), m @ V((.0076 * sx, .0030, .0014))], .0013, 5, mat=s['bill'], node=node)
        k.prism([(.0076 * sx - .0010, .0060), (.0076 * sx + .0010, .0060), (.0076 * sx + .0062, -.0085), (.0076 * sx + .0020, -.0070), (.0076 * sx, -.0100), (.0076 * sx - .0020, -.0070), (.0076 * sx - .0062, -.0085)],
                .0014, 0, m=m @ T(0, 0, .0010), axis='Z', mat=s['bill'], node=node)
    k.prism([(-.0060, .0280), (.0060, .0280), (.0085, .0500), (-.0085, .0500)], .0026, .0006, 1, m=m @ T(0, 0, .0370), axis='Z', mat=s['down'], node=node)
    # Neck and head.
    k.tube([m @ V((0, -.0130, .0400)), m @ V((0, -.0185, .0520)), m @ V((0, -.0190, .0620))], [.0120, .0098, .0098], 10, mat=s['down'], node=node)
    ball((.0118, .0130, .0112), (0, -.0200, .0640), I, 'down', 14, 9)
    # Beak: long, with a hook and a red spot.
    k.loft([[m @ V((math.cos(a) * w, y, z + math.sin(a) * h)) for a in [TAU * i / 8 for i in range(8)]]
            for y, w, h, z in ((-.0290, .0046, .0046, .0625), (-.0390, .0036, .0038, .0622), (-.0480, .0028, .0030, .0612), (-.0525, .0016, .0024, .0590), (-.0535, .0005, .0006, .0560))], mat=s['bill'], node=node)
    ball((.0026, .0032, .0016), (0, -.0455, .0590), I, 'office', 7, 5)
    k.box((.0078, .0160, .0007), 0, 1, m=m @ T(0, -.0400, .0608) @ R(4, 'X'), mat=s['burnt'], node=node)
    for sx in (-1, 1):
        ball((.0030, .0030, .0030), (.0088 * sx, -.0262, .0668), I, 'lemon', 9, 6)
        ball((.0017, .0018, .0018), (.0104 * sx, -.0282, .0668), I, 'ink', 7, 5)
        # The lid that says what he thinks of it.
        k.box((.0062, .0058, .0016), .0005, 1, m=m @ T(.0098 * sx, -.0270, .0692) @ R(16 * sx, 'Y') @ R(14, 'X') @ R(-18 * sx, 'Z'), mat=s['down'], node=node)
    # His cap.
    c = m @ T(0, -.0185, .0730) @ R(-7, 'X')
    k.lathe([(0, -.0010), (.0108, -.0010), (.0110, .0040), (0, .0045)], 14, m=c, mat=s['navy'], node=node)
    k.lathe([(0, .0038), (.0112, .0040), (.0150, .0072), (.0146, .0096), (.0090, .0112), (0, .0116)], 14, m=c, mat=s['print'], node=node)
    k.loft([[c @ V((math.sin(a) * q, -math.cos(a) * q - d, z)) for a in np.linspace(-1.15, 1.15, 7)] for q, d, z in ((.0108, 0, .0014), (.0108, .0072, -.0014), (.0108, .0072, -.0024), (.0108, 0, .0000))],
           closed=False, cap=False, mat=s['ink'], node=node)
    k.cyl(.0032, .0014, bevel=.0004, seg=8, m=c @ T(0, -.0142, .0060) @ R(28, 'X'), axis='Y', mat=s['gold'], node=node)


def breakwater(k, s):
    """A lighthouse. It warned ships for ninety years and is done warning."""
    g = 'breakwater'
    k.node = f'{g}_body'
    z0 = .0460
    # The rock it stands on, and the sea around that.
    rng = np.random.default_rng(12)
    secs, seg = [], 16
    for i, (y, r) in enumerate(((-.0900, .012), (-.0840, .036), (-.0660, .0520), (-.0400, .0585), (-.0140, .0600), (.0120, .0585), (.0360, .0560), (.0520, .0500))):
        ring = []
        for j in range(seg):
            a = TAU * j / seg
            q = r * (1 + rng.uniform(-.09, .09))
            ring.append(V((math.sin(a) * q, y + rng.uniform(-.003, .003), z0 + math.cos(a) * q * .94)))
        secs.append(ring)
    k.loft(secs, mat=s['rock'])
    waves, n = [], 54
    for r, y, dr, dy in ((.0500, -.0480, 0, 0), (.0580, -.0630, 0, 0), (.0672, -.0660, .0020, .0010), (.0712, -.0560, .0052, .0080), (.0690, -.0480, .0060, .0150), (.0655, -.0470, .0020, .0110),
                         (.0590, -.0440, 0, .0010), (.0500, -.0430, 0, 0)):
        ring = []
        for j in range(n):
            a = TAU * j / n
            c = (.5 + .5 * math.cos(9 * a)) ** 1.6 * (.75 + .25 * math.sin(2 * a + 1))
            # The crests lean over to one side, as if the sea ran round the rock.
            b_ = a + .07 * c
            ring.append(V((math.sin(b_) * (r + dr * c), y + dy * c, z0 + math.cos(b_) * (r + dr * c) * .95)))
        waves.append(ring)
    k.loft(waves, mat=s['sea'])
    grip(k, s, 'rubber', -.004, -.006, 13, .098)
    guard(k, s, .034, -.008)
    # The tower: red and white, a little narrower with every ring.
    y0, y1, r0, r1 = .0440, .4040, .0480, .0335
    R_ = lambda y: r0 + (r1 - r0) * (y - y0) / (y1 - y0) + .0030 * math.exp(-(y - y0) / .03)
    n = 6
    for i in range(n):
        a, b = y0 + (y1 - y0) * i / n, y0 + (y1 - y0) * (i + 1) / n
        k.lathe([(R_(a), a), (R_((a + b) / 2), (a + b) / 2), (R_(b), b)], 28, m=T(0, 0, z0), axis='Y', mat=s['band' if i % 2 == 0 else 'wash'])
    k.lathe([(.0470, -.0060), (.0540, -.0050), (.0555, .0000), (.0535, .0060), (.0500, .0075)], 28, m=T(0, y0 + .0030, z0), axis='Y', mat=s['wash'])
    for y in (y0 + (y1 - y0) * 2 / n, y0 + (y1 - y0) * 4 / n):
        q = R_(y)
        k.lathe([(q - .001, -.0024), (q + .0014, -.0018), (q + .0014, .0018), (q - .001, .0024)], 28, m=T(0, y, z0), axis='Y', mat=s['bare'])

    def on_tower(y, deg, lift=0.0):
        """A place on the wall: x across, y towards the lamp, z outwards."""
        return T(0, y, z0) @ R(deg, 'Y') @ T(0, 0, R_(y) + lift) @ R(-math.degrees(math.atan((r0 - r1) / (y1 - y0))), 'X')
    # A door and lit windows.
    for deg in (90, -90):
        m = on_tower(.0730, deg, -.0010)
        k.prism([(-.0100, -.0170), (.0100, -.0170), (.0100, .0060), (.0070, .0130), (0, .0160), (-.0070, .0130), (-.0100, .0060)], .0050, .0008, 1, m=m, axis='Z', mat=s['cream'])
        k.prism([(-.0074, -.0170), (.0074, -.0170), (.0074, .0056), (.0052, .0108), (0, .0130), (-.0052, .0108), (-.0074, .0056)], .0070, .0008, 1, m=m, axis='Z', mat=s['door'])
        k.ball(.0014, 6, 4, m=m @ T(.0046, -.0040, .0040), mat=s['gold'])
    for y, deg in ((.1400, 64), (.2000, 100), (.2620, 66), (.3240, 102), (.3700, 68), (.1400, -64), (.2000, -100), (.2620, -66), (.3240, -102), (.3700, -68), (.3050, 8)):
        m = on_tower(y, deg, -.0006)
        k.box((.0110, .0140, .0036), .0008, 1, m=m, mat=s['cream'])
        k.box((.0076, .0104, .0046), 0, 1, m=m, mat=s['oil'])
        k.box((.0012, .0106, .0052), 0, 1, m=m, mat=s['cream'])
        k.box((.0078, .0012, .0052), 0, 1, m=m, mat=s['cream'])
    # The gallery with its railing.
    k.lathe([(.0330, -.0140), (.0440, -.0030), (.0520, -.0010), (.0520, .0040), (0, .0040)], 28, m=T(0, y1, z0), axis='Y', mat=s['wash'])
    k.lathe([(.0516, -.0016), (.0536, -.0010), (.0536, .0044), (.0516, .0050)], 28, m=T(0, y1, z0), axis='Y', mat=s['band'])
    for i in range(14):
        a = TAU * i / 14
        p = V((math.sin(a) * .0505, y1 + .0040, z0 + math.cos(a) * .0505))
        k.tube([p, p + V((0, .0240, 0))], .0013, 4, mat=s['ink'])
    for y in (.0155, .0275):
        k.torus(.0505, .0016 if y > .02 else .0011, 28, 4, m=T(0, y1 + y, z0) @ R(90, 'X'), mat=s['ink'])
    # The lamp room: bars instead of glass.
    ya, yb = y1 + .0040, y1 + .0640
    k.lathe([(0, 0), (.0350, 0), (.0350, .0070), (.0325, .0090), (0, .0090)], 24, m=T(0, ya, z0), axis='Y', mat=s['band'])
    for i in range(8):
        a = i * 45 + 22.5
        k.box((.0030, yb - ya, .0030), 0, 1, m=T(0, (ya + yb) / 2, z0) @ R(a, 'Y') @ T(0, 0, .0318), mat=s['ink'])
    k.torus(.0318, .0014, 24, 4, m=T(0, (ya + yb) / 2 + .003, z0) @ R(90, 'X'), mat=s['ink'])
    # The dome, and in the middle of it the hole that the light leaves by.
    k.lathe([(.0300, -.0020), (.0400, -.0020), (.0410, .0020), (.0390, .0050), (.0372, .0140), (.0318, .0236), (.0240, .0300), (.0210, .0320)], 28, m=T(0, yb, z0), axis='Y', mat=s['band'])
    k.lathe([(.0200, .0290), (.0236, .0300), (.0240, .0420), (.0216, .0450), (.0186, .0450), (.0176, .0420), (.0176, .0330)], 24, m=T(0, yb, z0), axis='Y', mat=s['gold'])
    k.lathe([(.0178, .0350), (.0120, .0385), (.0060, .0402), (0, .0406)], 20, m=T(0, yb, z0), axis='Y', mat=s['lamp'])
    ym = yb + .0450
    # A lifeboat for the front hand.
    yc, L, zb = .2300, .1720, -.0100
    secs = []
    for i, t in enumerate((-1, -.90, -.70, -.40, 0, .40, .70, .88, 1)):
        w = .0270 * (1 - abs(t) ** 2.6 * (.55 if t < 0 else .97))
        h = .0300 * (1 - .22 * abs(t) ** 2)
        rise = .0085 * t * t
        half = [(1.00, 0), (.99, -.26), (.90, -.60), (.60, -.88), (.12, -1.0)]
        o = [V((x * w, yc + t * L / 2 * (1 if q else 1), zb + rise + q * h)) for x, q in half]
        o += [V((-p.x, p.y, p.z)) for p in o[::-1]]
        inner = [V((p.x * .88, p.y - math.copysign(.0020 * abs(t) ** 4, t), p.z + .0024)) for p in o[::-1]]
        for p in (inner[0], inner[-1]):
            p.z = zb + rise
        secs.append(o + inner)
    k.loft(secs, mat=s['door'])
    for sx in (-1, 1):
        path = []
        for t in np.linspace(-1, 1, 13):
            w = .0276 * (1 - abs(t) ** 2.6 * (.55 if t < 0 else .97))
            path.append(V((w * sx, yc + t * L / 2, zb + .0085 * t * t - .0002)))
        k.tube(path, .0024, 5, mat=s['print'])
        letters(k, 'UNSINKABLE II', .0112, (.0274 * sx, yc - .0040, zb - .0105), (0, sx, 0), (0, 0, 1), s['print'], 'LiberationSerif-Bold')
        # Ropes up to the tower.
        for y in (yc - .0560, yc + .0560):
            k.tube([V((.0200 * sx, y, zb + .0020)), V((.0300 * sx, y, z0 - .0230))], .0017, 5, cap=False, mat=s['line'])
    for y in (yc - .0340, yc + .0220):
        k.box((.0480, .0110, .0030), .0008, 1, m=T(0, y, zb - .0050), mat=s['pine'])
    k.tube([V((0, yc - .0800, zb - .0220)), V((0, yc - .0300, zb - .0310)), V((0, yc + .0300, zb - .0310)), V((0, yc + .0740, zb - .0220))], .0030, 6, mat=s['print'])
    # A lifebelt by the door.
    m = on_tower(.1190, 90, .0040)
    for i in range(4):
        for j, (a0, a1, mat) in enumerate(((0, 62, 'print'), (62, 90, 'band'))):
            pts = [m @ (R(i * 90 + a0 + (a1 - a0) * q, 'Z') @ V((.0180, 0, 0))) for q in (0, .34, .67, 1)]
            k.tube(pts, .0056 if j == 0 else .0060, 7, mat=s[mat])
    # The foghorn on the left.
    m = T(-.0480, .1240, z0 + .0300) @ R(-4, 'Z')
    k.lathe([(0, -.0520), (.0110, -.0510), (.0120, -.0480), (.0120, -.0240), (.0100, -.0210), (.0052, -.0190), (.0050, .0060), (.0074, .0250), (.0130, .0400), (.0225, .0500), (.0240, .0508), (.0220, .0512), (.0118, .0420),
             (.0060, .0260), (0, .0240)], 18, m=m, axis='Y', mat=s['brass'])
    for y in (-.0360, .0060):
        k.box((.0200, .0070, .0070), .0014, 1, m=m @ T(.0120, y, -.0050) @ R(28, 'Y'), mat=s['bare'])
    # The anchor for the shoulder, and its rope.
    zs = .0180
    k.tube([V((0, -.0700, .0350)), V((0, -.1600, .0270)), V((0, -.2820, zs - .0020))], [.0096, .0088, .0104], 10, mat=s['kettle'])
    crown = V((0, -.2900, zs - .0030))
    arc = [crown + V((0, .0920 - math.cos(a) * .0920, math.sin(a) * .0880)) for a in np.radians((-74, -60, -45, -30, -15, 0, 15, 30, 45, 60, 74))]
    k.tube(arc, [.0050, .0068, .0082, .0096, .0110, .0122, .0110, .0096, .0082, .0068, .0050], 10, up=(1, 0, 0), flat=1.0, mat=s['kettle'])
    for i, j in ((0, 1), (-1, -2)):
        tip, back = arc[i], arc[j]
        d = (tip - back).normalized()
        w = V((1, 0, 0))
        f = tip + d * .0060
        pts = [f + d * .0160, f - d * .0100 + w * .0170, f - d * .0060, f - d * .0100 - w * .0170]
        nrm = d.cross(w).normalized() * .0026
        k.loft([[p - nrm for p in pts], [p + nrm for p in pts]], mat=s['kettle'])
    k.box((.0300, .0150, .0700), .0060, 3, m=T(0, -.2990, zs - .0030), mat=s['rubber'])
    k.lathe([(0, -.0420), (.0040, -.0420), (.0062, -.0300), (.0066, 0), (.0062, .0300), (.0040, .0420), (0, .0420)], 10, m=T(0, -.1080, .0315), axis='X', mat=s['wood2'])
    for sx in (-1, 1):
        k.ball(.0064, 8, 6, m=T(.0420 * sx, -.1080, .0315), mat=s['kettle'])
    coil = []
    for i in range(46):
        a = i * TAU / 9
        y = -.1460 - i * .00122
        coil.append(V((math.sin(a) * .0118, y, .0270 - (y + .16) * -.0740 + math.cos(a) * .0118)))
    k.tube(coil, .0031, 5, mat=s['line'])
    k.tube(smooth([coil[-1], V((.0140, -.2080, .0080)), V((.0100, -.1900, -.0240)), V((.0040, -.1500, -.0360)), V((-.0040, -.1120, -.0240)), V((-.0060, -.0860, .0040))], 3), .0031, 5, mat=s['line'])
    k.box((.0200, .0580, .0120), .003, 1, m=T(0, -.0260, z0 + .0560), mat=s['steel'])
    rail(k, s, -.0560, .0060, z0 + .0620)
    # The lamp itself turns: a glass beehive between two brass shields.
    k.node = f'{g}_bolt'
    yl = (ya + yb) / 2 + .004
    prof = [(0, -.0240), (.0120, -.0240)]
    for i in range(6):
        y = -.0230 + i * .0077
        q = .0190 - abs(i - 2.5) * .0016
        prof += [(q - .0030, y), (q, y + .0022), (q - .0016, y + .0070)]
    prof += [(.0120, .0240), (0, .0240)]
    k.lathe(prof, 18, m=T(0, yl, z0), axis='Y', mat=s['lamp'])
    for a in (0, 180):
        k.lathe([(.0236, -.0220), (.0246, -.0220), (.0262, 0), (.0246, .0220), (.0236, .0220), (.0252, 0), (.0236, -.0220)], 6, m=T(0, yl, z0) @ R(a, 'Y'), axis='Y', angle=84, mat=s['gold'])
    for d in (-1, 1):
        k.lathe([(0, -.0016), (.0250, -.0016), (.0250, .0016), (0, .0016)], 20, m=T(0, yl + d * .0244, z0), axis='Y', mat=s['gold'])
    # Its battery is a storm lantern.
    k.node = f'{g}_mag'
    m = T(0, .0960, 0)
    k.lathe([(0, .0060), (.0150, .0060), (.0160, .0040), (.0160, -.0060), (.0230, -.0100), (.0250, -.0160), (.0236, -.0190)], 18, m=m, mat=s['office'])
    k.lathe([(.0200, -.0185), (.0236, -.0300), (.0262, -.0480), (.0250, -.0640), (.0216, -.0745)][::-1], 16, m=m, mat=s['oil'])
    k.lathe([(0, -.1120), (.0300, -.1120), (.0318, -.1090), (.0318, -.0900), (.0270, -.0800), (.0232, -.0760), (.0232, -.0730), (.0200, -.0725)], 18, m=m, mat=s['office'])
    k.lathe([(.0320, -.1040), (.0332, -.1034), (.0332, -.0966), (.0320, -.0960)], 18, m=m, mat=s['brass'])
    for i in range(4):
        a = i * 90 + 45
        q = lambda r_, z: m @ (R(a, 'Z') @ V((r_, 0, z)))
        k.tube([q(.0240, -.0170), q(.0290, -.0340), q(.0300, -.0520), q(.0284, -.0700), q(.0262, -.0800)], .0014, 4, mat=s['bare'])
    k.torus(.0286, .0013, 20, 4, m=m @ T(0, 0, -.0420), mat=s['bare'])
    for sx in (-1, 1):
        k.tube([m @ V((.0250 * sx, 0, -.0140)), m @ V((.0370 * sx, 0, -.0300)), m @ V((.0390 * sx, 0, -.0600)), m @ V((.0330 * sx, 0, -.0880))], .0022, 6, mat=s['office'])
    k.cyl(.0060, .0110, bevel=.001, seg=9, m=m @ T(.0340, 0, -.0980), axis='X', mat=s['brass'])
    # And on top of everything: Captain.
    yg = .1820
    zg = z0 + R_(yg)
    gull(k, s, T(0, yg, zg - .0006), f'{g}_pop')
    SOCKETS[g] = dict(barrel=[0, ym, z0], lengths={}, mag=[0, .0960, -.0120], optic=[0, -.0250, z0 + .0680], eject=[.030, .040, .040], left=[0, yc, zb - .0320], right=[0, -.012, -.050],
                      stock=[0, -.3060, .0150], move='lamp', pivot=[0, yl, z0], bolt=14, pop=[0, yg, zg], tip=.03, iron=.062)


GUNS = dict(hush=hush, riveter=riveter, stoker=stoker, breakwater=breakwater)
