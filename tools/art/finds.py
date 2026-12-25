"""What one finds down there: models of all 32 things, and a picture of each.

    python -I finds.py <fonts> <out folder> [thing …]          pictures: <thing>.png for every thing (all: 15 minutes)
    DRAFT=1 python -I finds.py <fonts> <out folder> [thing …]  small and grainy, all on one sheet: sheet.jpg
    python -I finds.py atlas <out folder>                      the pictures into public/assets/finds/finds.webp, and where
                                                               each lies in it into src/ui/finds.json

fonts: a folder with cinzel800.ttf, limelight.ttf, caveat700.ttf and barlow700.ttf (all SIL OFL; npm: @fontsource/…).
Other settings: CELL (pixels for one cell of the bag, 256), N (how often each pixel is looked at, 128), SHEET (a sheet
of what was taken, so many cells wide).

Blender axes: up is +Z, the front looks along -Y, the origin lies on the floor under the middle. They are modelled
as large as they lie in a case, about 0.2 to 0.3 m, whatever they are: a phone is small.

A new thing needs a line in LOOT_TEMPLATES (src/types/game.ts), a function here, and a line in THINGS.
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector, noise

import bl
import finds_paper
from gunparts import letters, smooth
from guns import R, T
from kit import SURFACES, Kit, Nodes, cloth, finish, glow, paint, srgb
from oddities import S, ellipse
from oddities import surfaces as odd_surfaces

V = Vector


# ---------------------------------------------------------------- surfaces

def printed(name, path, rough=.6, bump=0.0):
    """A drawing, laid on by the part's own coordinates."""
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    c = n.image(path)
    nr = n.new('Bump', Strength=bump, Distance=.002, Height=n.noise(120, 3)).outputs[0] if bump else None
    return finish(m, c, rough, 0.0, nr)


def clear(name, color, rough=.02, ior=1.18, thin=1.0):
    """Glass. In the pictures one looks through it."""
    m = paint(name, color, max(.05, rough), 0, chips=0, vary=0, grime=0, bevel=0, scale=5)
    p = SURFACES[name]['shader']
    for l in list(p.inputs['Base Color'].links):
        m.node_tree.links.remove(l)
    p.inputs['Base Color'].default_value = (*srgb(color), 1)
    for l in list(p.inputs['Roughness'].links):
        m.node_tree.links.remove(l)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Transmission Weight'].default_value = thin
    p.inputs['IOR'].default_value = ior
    return m


def shine(name, low, high, z0, z1, strength=1.0):
    """Light that is hottest in the middle of its height."""
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    z = n.new('SeparateXYZ', Vector=n.coord()).outputs[2]
    mid = (z0 + z1) / 2
    t = n.math('DIVIDE', n.math('ABSOLUTE', n.math('SUBTRACT', z, mid)), (z1 - z0) / 2)
    c = n.mix(n.ramp(t, .15, .95), srgb(high), srgb(low))
    w = n.noise(26, 4, .6, n.coord((1, 1, .35)), 1.6)
    c = n.mix(n.math('MULTIPLY', n.ramp(w, .50, .70), .5), c, srgb(high))
    e = n.mix(1.0, c, (strength,) * 3, 'MULTIPLY')
    return finish(m, n.mix(1.0, c, (.4, .4, .4), 'MULTIPLY'), .3, 0.0, None, e)


def weave(name, a, b, size=.0062, rough=.62):
    """Coarse cloth, one thread over and one under."""
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    u = n.new('SeparateXYZ', Vector=n.new('UVMap', {'uv_map': 'UVMap'}).outputs[0]).outputs
    x, y = (n.math('DIVIDE', u[i], size) for i in (0, 1))
    odd = n.math('MODULO', n.math('ADD', n.math('FLOOR', x), n.math('FLOOR', y)), 2)
    sx, sy = (n.math('SINE', n.math('MULTIPLY', n.math('FRACT', v), math.pi)) for v in (x, y))
    h = n.math('POWER', n.lerp(odd, sx, sy), .6)
    c = n.mix(odd, srgb(a), srgb(b))
    c = n.mix(n.math('MULTIPLY', n.math('SUBTRACT', 1, h), .75), c, tuple(q * .25 for q in srgb(b)))
    c = n.mix(n.math('MULTIPLY', n.ramp(n.noise(14, 4), .45, .8), .25), c, srgb('#4a3208'))
    nr = n.new('Bump', Strength=.7, Distance=.0020, Height=h).outputs[0]
    return finish(m, c, rough, 0.0, nr)


def terry(name, color):
    """A towel, seen from near by."""
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    h = n.noise(330, 3, .7)
    c = n.mix(n.math('MULTIPLY', n.ramp(h, .35, .62, 1, 0), .30), srgb(color), tuple(q * .55 for q in srgb(color)))
    c = n.mix(n.math('MULTIPLY', n.ramp(n.ao(.05, 8), .9, .3), .45), c, srgb('#8a7f7a'))
    nr = n.new('Bump', Strength=.9, Distance=.0040, Height=h).outputs[0]
    return finish(m, c, .95, 0.0, nr)


def surfaces(paper):
    s = odd_surfaces()
    clean = dict(chips=0, bevel=.0012, grime_dist=.02)
    for name, path in paper.items():
        s[f'p_{name}'] = printed(f'p_{name}', path, .75, .12)
    s['p_pills'] = printed('p_pills', paper['pills'], .35)
    s['p_tape'] = printed('p_tape', paper['tape'], .5)
    s['p_battery'] = printed('p_battery', paper['battery'], .4)
    s['leaf'] = paint('leaf', '#e6d5ac', .85, 0, vary=.2, grime=.45, grime_color='#7a5a30', scale=30, **clean)
    s['back'] = paint('back', '#d9c79c', .85, 0, vary=.25, grime=.3, scale=30, chips=0, bevel=0)
    s['blueback'] = paint('blueback', '#cfd9e4', .8, 0, vary=.15, grime=.3, scale=30, chips=0, bevel=0)
    s['pages'] = paint('pages', '#efe3c4', .8, 0, vary=.25, grime=.5, grime_color='#8a6a3c', scale=200, chips=0, bevel=0)
    s['tin'] = paint('tin', '#c6c4bd', .27, 1.0, vary=.3, grime=.35, scale=26, **clean)
    s['bean'] = paint('bean', '#7a3420', .3, 0, vary=.6, grime=.5, scale=60, **clean)
    s['bean2'] = paint('bean2', '#e9ddc0', .35, 0, vary=.35, grime=.5, scale=60, **clean)
    s['barley'] = paint('barley', '#dba648', .55, 0, vary=.5, grime=.6, scale=80, **clean)
    s['pin'] = paint('pin', '#d8d4c8', .25, 1.0, vary=.1, grime=.2, scale=40, **clean)
    s['anode'] = paint('anode', '#5b5d60', .5, .7, vary=.3, grime=.4, scale=40, **clean)
    s['getter'] = paint('getter', '#b9bec6', .10, 1.0, vary=.2, grime=0, scale=20, chips=0, bevel=0)
    s['valve'] = clear('valve', '#eaf4f2', .01, 1.12)
    s['wire'] = glow('wire', '#ff8a2a', 1.6)
    s['galv'] = paint('galv', '#a7abab', .42, .9, chips=.5, under='#7b4a2a', under_metal=.3, under_rough=.8, vary=.4, edge=.003, grime=.75, grime_color='#5c3418', grime_dist=.02, scale=22)
    s['cable'] = paint('cable', '#8b8a86', .40, .9, chips=0, vary=.5, grime=.9, grime_color='#2a1a10', grime_dist=.008, bevel=0, scale=40)
    s['copper2'] = paint('copper2', '#e0793a', .24, 1.0, chips=0, vary=.25, grime=.75, grime_color='#4a1c0c', grime_dist=.008, bevel=0, scale=26)
    s['blacktape'] = cloth('blacktape', '#26262a', .7, weave=1, vary=.3, grime=.3)
    s['gauze'] = cloth('gauze', '#f1ece0', .95, weave=2.5, vary=.12, grime=.35)
    s['string'] = cloth('string', '#b98c4e', .9, weave=1.5, vary=.3, grime=.4)
    s['oilcan'] = paint('oilcan', '#2c6fa0', .34, .1, chips=.55, under='#a9a49a', edge=.0024, vary=.2, grime=.4, scale=16, bevel=.0014, grime_dist=.02)
    s['aramid'] = weave('aramid', '#f0b52c', '#d99416')
    s['webbing'] = weave('webbing', '#2f3a2e', '#222b22', .0040, .8)
    s['porcelain'] = paint('porcelain', '#f3f1ea', .12, 0, vary=.05, grime=.35, grime_color='#8f9aa0', scale=18, **clean)
    s['cyan'] = glow('cyan', '#3fe6ff', 1.5)
    s['servo'] = paint('servo', '#d9540f', .42, 0, chips=.4, under='#8d8980', edge=.002, vary=.15, grime=.45, scale=20, bevel=.0014, grime_dist=.02)
    s['casing'] = paint('casing', '#2b2f36', .45, .3, chips=.5, under='#a9a49a', edge=.0022, vary=.2, grime=.4, scale=20, bevel=.0014, grime_dist=.02)
    s['pillglass'] = clear('pillglass', '#ff9a2e', .04, 1.22)
    s['capwhite'] = paint('capwhite', '#f4f2ec', .35, 0, vary=.05, grime=.3, scale=20, **clean)
    s['foil'] = paint('foil', '#c9ccd2', .22, 1.0, vary=.25, grime=.3, scale=30, bump=.5, bump_scale=160, **clean)
    s['pillred'] = paint('pillred', '#d6262e', .16, 0, vary=.05, grime=0, scale=20, chips=0, bevel=0)
    s['pillwhite'] = paint('pillwhite', '#fbfaf6', .16, 0, vary=.03, grime=0, scale=20, chips=0, bevel=0)
    s['pencil'] = paint('pencil', '#f0b21c', .35, 0, vary=.1, grime=.2, scale=30, **clean)
    s['lead'] = paint('lead', '#2a2a2e', .4, .3, vary=.1, grime=0, scale=30, chips=0, bevel=0)
    s['sterling'] = paint('sterling', '#eeeae0', .13, 1.0, vary=.12, grime=.75, grime_color='#2a2624', grime_dist=.009, scale=26, chips=0, bevel=.0008)
    s['napkin'] = cloth('napkin', '#7c1626', .8, weave=1.2, fold=.35, vary=.35, grime=.4)
    s['ribbon'] = cloth('ribbon', '#f2e9d6', .5, weave=.4, vary=.15, grime=.3)
    s['titan'] = heat('titan')
    s['uranium'] = glow('uranium', '#c24dff', 1.5)
    s['vial'] = clear('vial', '#f3ecff', .01, 1.15)
    s['prism'] = clear('prism', '#eef8ff', .0, 1.45)
    s['rainbow'] = rainbow('rainbow')
    s['cinder'] = shine('cinder', '#ff3a08', '#ffd26a', .07, .25, 1.3)
    s['tank'] = clear('tank', '#fff0d8', .02, 1.12)
    s['iris'] = glow('iris', '#ff2204', .95)
    s['pupil'] = glow('pupil', '#ff9a4a', 1.6)
    s['cornea'] = clear('cornea', '#fff0ea', .0, 1.06)
    s['black2'] = paint('black2', '#15171b', .28, .4, chips=.35, under='#8d8980', edge=.0018, vary=.2, grime=.3, scale=24, bevel=.0012, grime_dist=.02)
    s['pure'] = paint('pure', '#ffc02e', .15, 1.0, vary=.10, grime=.55, grime_color='#7a3a06', grime_dist=.014, scale=16, chips=0, bevel=.0016)
    s['dial'] = paint('dial', '#fbf7ea', .25, 0, vary=.03, grime=.2, scale=20, chips=0, bevel=0)
    s['crystal'] = clear('crystal', '#ffffff', .0, 1.08)
    s['recorder'] = paint('recorder', '#e24c0c', .40, 0, chips=.55, under='#b8b2a6', edge=.0026, vary=.15, grime=.5, scale=15, bevel=.0016, grime_dist=.025)
    s['oxide'] = paint('oxide', '#5a3522', .22, .1, vary=.2, grime=.3, scale=140, chips=0, bevel=0)
    s['window'] = clear('window', '#dfe9ee', .02, 1.05)
    s['heart'] = shine('heart', '#ff2a06', '#ffc24a', .06, .24, 1.35)
    s['plasma'] = shine('plasma', '#12b8e8', '#e8ffff', .055, .235, 1.4)
    s['reactorglass'] = clear('reactorglass', '#d8f8ff', .01, 1.10)
    s['soapbar'] = paint('soapbar', '#f7e58c', .38, 0, vary=.08, grime=.35, grime_color='#c09a30', scale=20, chips=0, bevel=.003)
    s['oldbrass'] = paint('oldbrass', '#d6a243', .25, 1.0, vary=.3, grime=.85, grime_color='#3a2408', grime_dist=.012, scale=30, chips=0, bevel=.0010)
    s['tag'] = paint('tag', '#b51d24', .22, 0, chips=.35, under='#e8b8a8', under_metal=0, edge=.0022, vary=.15, grime=.35, scale=18, bevel=.0016, grime_dist=.02)
    s['white3'] = paint('white3', '#fbf6ea', .4, 0, vary=.03, grime=0, scale=20, chips=0, bevel=0)
    s['terry'] = terry('terry', '#f5f1ea')
    s['teal2'] = cloth('teal2', '#1c7a78', .8, weave=1, vary=.2, grime=.3)
    s['goldthread'] = cloth('goldthread', '#e0a02c', .5, weave=1.5, vary=.3, grime=.2)
    s['bell'] = paint('bell', '#f3f1ec', .07, 1.0, vary=.08, grime=.35, grime_dist=.012, scale=16, chips=0, bevel=.0010)
    s['lacquer'] = paint('lacquer', '#1a1416', .16, 0, chips=.2, under='#6d3d1c', under_metal=0, edge=.0018, vary=.15, grime=.3, scale=18, bevel=.0014, grime_dist=.02)
    s['redbook'] = cloth('redbook', '#8c1a26', .42, weave=.3, fold=.12, vary=.35, grime=.5)
    s['blackbook'] = cloth('blackbook', '#1f3230', .42, weave=.3, fold=.12, vary=.4, grime=.4)
    s['greenglass'] = clear('greenglass', '#1f5a2c', .02, 1.28)
    s['wine'] = paint('wine', '#c98a1c', .1, 0, vary=0, grime=0, scale=5, chips=0, bevel=0)
    s['goldfoil'] = paint('goldfoil', '#e2ac38', .26, 1.0, vary=.25, grime=.5, grime_color='#6a3a08', grime_dist=.010, scale=30, bump=1.0, bump_scale=130, chips=0, bevel=0)
    return s


def heat(name):
    """Titanium that has been hot: straw, violet, blue, along X in every ring."""
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    p = n.new('SeparateXYZ', Vector=n.coord()).outputs
    r = n.math('SQRT', n.math('ADD', n.math('MULTIPLY', p[1], p[1]), n.math('MULTIPLY', n.math('SUBTRACT', p[2], .062), n.math('SUBTRACT', p[2], .062))))
    t = n.math('ADD', n.math('DIVIDE', r, .062), n.math('MULTIPLY', n.math('SUBTRACT', n.noise(20, 3), .5), .22))
    c = n.mix(n.ramp(t, .30, .55), srgb('#4a6cff'), srgb('#a24ad8'))
    c = n.mix(n.ramp(t, .55, .74), c, srgb('#e8a04a'))
    c = n.mix(n.ramp(t, .76, .92), c, srgb('#c9c5bd'))
    return finish(m, c, .24, 1.0, n.new('Bevel', {'samples': 4}, Radius=.0010).outputs[0])


def rainbow(name):
    m = bpy.data.materials.new(name)
    n = Nodes(m)
    u = n.new('SeparateXYZ', Vector=n.new('UVMap', {'uv_map': 'UVMap'}).outputs[0]).outputs
    c = srgb('#ff2a1a')
    for i, h in enumerate(('#ff8a1a', '#ffe23a', '#3adf5a', '#2ac8ff', '#3a5aff', '#a03aff')):
        c = n.mix(n.ramp(u[1], .06 + i * .14, .16 + i * .14), c, srgb(h))
    mat = finish(m, n.mix(1.0, c, (.3, .3, .3), 'MULTIPLY'), .5, 0.0, None, c)
    # It fades with the way, and at both sides.
    p = SURFACES[name]['shader']
    side = n.math('MULTIPLY', n.ramp(u[1], .0, .12), n.ramp(u[1], 1.0, .88))
    n.link(p.inputs['Alpha'], n.math('MULTIPLY', n.math('MULTIPLY', n.ramp(u[0], 1.0, .25), side), .95))
    p.inputs['Emission Strength'].default_value = 1.6
    return mat


# ---------------------------------------------------------------- shapes

def grid(k, f, nu, nv, mat, solid=0.0, back=None, node=None, sharp=60, inner=1.0):
    """A sheet: f(u, v) gives a point for u and v from 0 to 1. The drawing on it runs the same way, over the inner part
    of the width. solid: how thick."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    P = [[V(f(i / nu, j / nv)) for j in range(nv + 1)] for i in range(nu + 1)]
    vs = [[bm.verts.new(p) for p in row] for row in P]
    for i in range(nu):
        for j in range(nv):
            q = bm.faces.new((vs[i][j], vs[i + 1][j], vs[i + 1][j + 1], vs[i][j + 1]))
            for l, (a, b) in zip(q.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                l[uv].uv = (min(1, max(0, (a / nu - .5) / inner + .5)), b / nv)
    ob = k.add(bm, mat=mat, node=node, sharp=sharp)
    if solid:
        # The other side and the rim, in plain paper.
        nr = [[V((0, 0, 0)) for _ in range(nv + 1)] for _ in range(nu + 1)]
        for i in range(nu + 1):
            for j in range(nv + 1):
                a = P[min(nu, i + 1)][j] - P[max(0, i - 1)][j]
                b = P[i][min(nv, j + 1)] - P[i][max(0, j - 1)]
                c = a.cross(b)
                nr[i][j] = c.normalized() if c.length > 1e-12 else V((0, 0, 1))
        bm = bmesh.new()
        lo = [[bm.verts.new(P[i][j] - nr[i][j] * solid) for j in range(nv + 1)] for i in range(nu + 1)]
        up = [[bm.verts.new(P[i][j] - nr[i][j] * solid * .04) for j in range(nv + 1)] for i in range(nu + 1)]
        for i in range(nu):
            for j in range(nv):
                bm.faces.new((lo[i][j + 1], lo[i + 1][j + 1], lo[i + 1][j], lo[i][j]))
        for j in range(nv):
            bm.faces.new((up[0][j], up[0][j + 1], lo[0][j + 1], lo[0][j]))
            bm.faces.new((up[nu][j + 1], up[nu][j], lo[nu][j], lo[nu][j + 1]))
        for i in range(nu):
            bm.faces.new((up[i + 1][0], up[i][0], lo[i][0], lo[i + 1][0]))
            bm.faces.new((up[i][nv], up[i + 1][nv], lo[i + 1][nv], lo[i][nv]))
        k.add(bm, mat=back or mat, node=node, sharp=50)
    return ob


def wrap(k, r, z0, z1, a0, a1, mat, m=None, seg=24, node=None, r1=None):
    """A label round something upright. Angles in degrees from the front, towards +X."""
    m = m or Matrix.Identity(4)
    r1 = r if r1 is None else r1

    def f(u, v):
        a, q = math.radians(a0 + (a1 - a0) * u), r + (r1 - r) * v
        return m @ V((math.sin(a) * q, -math.cos(a) * q, z0 + (z1 - z0) * v))
    return grid(k, f, seg, 1, mat, node=node, sharp=80)


def panel(k, w, h, mat, m, node=None):
    """A flat label that looks along -Y before m places it."""
    return grid(k, lambda u, v: m @ V(((u - .5) * w, 0, (v - .5) * h)), 1, 1, mat, node=node)


def wobble(p, size, scale, seed):
    q = V(p) * scale + V((seed * 7.3, seed * 3.1, seed * 5.7))
    return V(p) + V(noise.noise_vector(q)) * size


def slab(k, path, thick, x0, x1, mat, nx=8, soft=.35, wob=0.0, seed=1, m=None, uv=True, node=None):
    """Something thick and folded: a path in (y, z), pushed out along X."""
    m = m or Matrix.Identity(4)
    path = [V((0, a, b)) for a, b in path]
    n = len(path)
    side = []
    for i, p in enumerate(path):
        d = (path[min(n - 1, i + 1)] - path[max(0, i - 1)]).normalized()
        side.append(V((0, -d.z, d.y)))
    cap = [(math.sin(a), math.cos(a)) for a in np.linspace(0, math.pi, 5)][1:-1]
    first, last = (path[0] - path[1]).normalized(), (path[-1] - path[-2]).normalized()
    t = thick / 2
    out = [p + q * t for p, q in zip(path, side)] + [path[-1] + last * t * a * .8 + side[-1] * t * b for a, b in cap]
    out += [p - q * t for p, q in zip(path[::-1], side[::-1])] + [path[0] + first * t * a * .8 - side[0] * t * b for a, b in cap]
    mid = path[:] + [path[-1]] * 3 + path[::-1] + [path[0]] * 3
    bm = bmesh.new()
    lay = bm.loops.layers.uv.new('UVMap')
    run = [0.0]
    for a, b in zip(out, out[1:] + out[:1]):
        run.append(run[-1] + (b - a).length)
    xs = [(0, 1 - soft)] + [(1e-9 + i / nx, 1.0) for i in range(nx + 1)] + [(1, 1 - soft)]
    rings = []
    for j, (u, e) in enumerate(xs):
        x = x0 + (x1 - x0) * u + (0 if 0 < j < len(xs) - 1 else math.copysign(t * .7, u - .5) * (1 if x1 > x0 else -1))
        rings.append([bm.verts.new(m @ wobble(c + (p - c) * e + V((x, 0, 0)), wob, 14, seed)) for p, c in zip(out, mid)])
    N = len(out)
    for j, (a, b) in enumerate(zip(rings, rings[1:])):
        ua, ub = (x0 + (x1 - x0) * xs[q][0] for q in (j, j + 1))
        for i in range(N):
            f = bm.faces.new((a[i], b[i], b[(i + 1) % N], a[(i + 1) % N]))
            for l, w in zip(f.loops, ((ua, run[i]), (ub, run[i]), (ub, run[i + 1]), (ua, run[i + 1]))):
                l[lay].uv = w
    # The ends: strips across, because the outline is anything but convex.
    M = len(path)
    for ring, turn in ((rings[0], 1), (rings[-1], -1)):
        up, lo = ring[:M], ring[M + 3:2 * M + 3][::-1]
        for i in range(M - 1):
            q = (up[i], up[i + 1], lo[i + 1], lo[i])
            bm.faces.new(q[::turn])
        bm.faces.new((up[M - 1], ring[M], ring[M + 1], ring[M + 2], lo[M - 1])[::turn])
        bm.faces.new((lo[0], ring[-3], ring[-2], ring[-1], up[0])[::turn])
    bm.normal_update()
    if bm.calc_volume(signed=True) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return k.add(bm, mat=mat, node=node, sharp=0)


def bend(cy, cz, r, a0, a1, n=8):
    return [(cy + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def rope(k, path, r, mat, strands=6, turns=5, core=True, node=None):
    """Steel cable: strands that wind round a path."""
    path = [V(p) for p in path]
    n = len(path)
    ref = V((.13, .31, .94)).normalized()
    fr = []
    for i, p in enumerate(path):
        d = (path[min(n - 1, i + 1)] - path[max(0, i - 1)]).normalized()
        a = d.cross(ref).normalized()
        fr.append((a, a.cross(d).normalized()))
    for q in range(strands):
        pts = []
        for i, p in enumerate(path):
            a = 2 * math.pi * (q / strands + turns * i / (n - 1))
            pts.append(p + (fr[i][0] * math.cos(a) + fr[i][1] * math.sin(a)) * r * .62)
        k.tube(pts, r * .40, 9, mat=mat, node=node)


def nut(k, s, m, r, h, mat='galv'):
    k.cyl(r, h, bevel=h * .12, seg=6, m=m, mat=s[mat], sharp=30)


def screw(k, s, m, r, h, mat='bare'):
    k.cyl(r, h, bevel=h * .3, seg=12, m=m, mat=s[mat])
    k.box((r * 1.5, r * .3, h * .3), 0, 1, m=m @ T(0, 0, h * .45), mat=s['dark'])


def helix(r, z0, z1, turns, n=20, a0=0.0):
    N = int(turns * n)
    return [V((r * math.cos(a0 + 2 * math.pi * turns * i / N), r * math.sin(a0 + 2 * math.pi * turns * i / N), z0 + (z1 - z0) * i / N)) for i in range(N + 1)]


# ---------------------------------------------------------------- things out of the valley

def seed_tin(k, s):
    """Barley and beans. Worth more in Cresta than any coin."""
    m = T(-.020, .020, 0)
    k.lathe([(0, 0), (.083, 0), (.088, .003), (.088, .010), (.084, .014), (.084, .152), (.088, .156), (.088, .163), (.084, .166), (.080, .164), (.080, .148), (0, .146)], 40, m=m, mat=s['tin'])
    wrap(k, .0848, .020, .146, -212, 148, s['p_seed'], m, 40)
    rng = np.random.default_rng(4)

    def seed(c, r, which):
        q = m if which else Matrix.Identity(4)
        k.ball(1, 10, 7, m=q @ T(*c) @ R(rng.uniform(0, 360), 'Z') @ R(rng.uniform(-30, 30), 'X') @ S(r * 1.5, r, r * .86), mat=s[('bean', 'bean2', 'barley')[int(rng.integers(0, 3))]])
    for _ in range(70):
        a, d = rng.uniform(0, 6.283), math.sqrt(rng.random()) * .070
        seed((math.cos(a) * d, math.sin(a) * d, .154 + (.070 - d) * .34), .0105, True)
    for x, y in ((.070, -.074), (.094, -.050), (.050, -.092), (.104, -.080), (.080, -.104), (.020, -.106)):
        seed((x, y, .009), .0115, False)
    # Its lid leans on it.
    q = T(.098, -.012, .070) @ R(24, 'Z') @ R(66, 'Y')
    k.lathe([(0, 0), (.084, 0), (.089, .003), (.089, .018), (.085, .018), (.084, .005), (0, .004)], 36, m=q, mat=s['tin'])
    for r in (.070, .056):
        k.torus(r, .0016, 32, 6, m=q @ T(0, 0, -.0004), mat=s['tin'])


def valve(k, s, m, r, h, hot):
    """r and h of the glass."""
    b = r * .82
    k.lathe([(0, 0), (b * .9, 0), (b, .003), (b, .036), (b * 1.04, .039), (b * 1.04, .046), (b * .96, .049), (0, .049)], 28, m=m, mat=s['bakelite'])
    for i in range(8):
        a = i * math.pi / 4 + .2
        k.cyl(.0030, .020, bevel=.001, seg=8, m=m @ T(math.cos(a) * b * .66, math.sin(a) * b * .66, -.009), mat=s['pin'])
    z = .046
    k.lathe([(b * .92, z), (b * .95, z + .010), (r, z + .036), (r, z + h * .62), (r * .92, z + h * .78), (r * .60, z + h * .92), (r * .16, z + h * .985), (0, z + h)], 28, m=m, cap=False, mat=s['valve'], node=k.node + '_glass')
    k.ball(1, 16, 8, m=m @ T(0, 0, z + h * .74) @ S(r * .80, r * .80, h * .20), cut=(5, 88), mat=s['getter'])
    top = z + h * .66
    k.box((r * 1.02, r * .56, h * .42), .003, 2, m=m @ T(0, 0, z + h * .36), mat=s['anode'])
    for x in (-1, 1):
        k.box((r * .10, r * .66, h * .42), .001, 1, m=m @ T(x * r * .30, 0, z + h * .36), mat=s['anode'])
        k.cyl(.0016, h * .60, bevel=0, seg=6, m=m @ T(x * r * .62, 0, z + h * .33), mat=s['pin'])
    for zz in (z + h * .12, top - h * .04):
        k.cyl(r * .74, .0024, bevel=.0004, seg=22, m=m @ T(0, 0, zz), mat=s['ivory'])
    if hot:
        for x in (-.18, .18):
            k.cyl(r * .09, h * .09, bevel=.0008, seg=8, m=m @ T(r * x, -r * .02, z + h * .605), mat=s['wire'])
            k.cyl(r * .09, h * .10, bevel=.0008, seg=8, m=m @ T(r * x, -r * .02, z + h * .095), mat=s['wire'])
        k.box((r * .60, .0016, h * .24), .0004, 1, m=m @ T(0, -r * .285, z + h * .36), mat=s['wire'])


def radio_valve(k, s):
    """Two still glow."""
    valve(k, s, T(-.046, .022, .018), .044, .142, True)
    valve(k, s, T(.050, .030, .018), .034, .108, True)
    valve(k, s, T(.074, -.052, .036) @ R(38, 'Z') @ R(-90, 'Y'), .030, .098, False)


def cable_clamp(k, s):
    """Forged for the old line."""
    m = T(0, 0, .012)
    # The U with its two threads, standing.
    pts = [V((-.052, 0, .012)), V((-.052, 0, .070))] + [V((-math.cos(a) * .052, 0, .112 + math.sin(a) * .052)) for a in np.linspace(0, math.pi, 13)] + [V((.052, 0, .070)), V((.052, 0, .012))]
    k.tube([m @ p for p in pts], .0145, 14, mat=s['galv'])
    for x in (-1, 1):
        for i in range(8):
            k.torus(.0146, .0016, 16, 5, m=m @ T(.052 * x, 0, .006 + i * .0062), mat=s['bare'])
        nut(k, s, m @ T(.052 * x, 0, .020), .0270, .022)
        k.cyl(.0255, .005, bevel=.001, seg=22, m=m @ T(.052 * x, 0, .0345), mat=s['galv'])
    k.prism([(-.090, .036), (.090, .036), (.092, .048), (.080, .062), (.040, .062), (.028, .052), (-.028, .052), (-.040, .062), (-.080, .062), (-.092, .048)], .064, .005, 3, m=m, axis='Y', mat=s['galv'])
    # Two runs of cable through it.
    for z, dx in ((.080, .004), (.122, -.004)):
        rope(k, [(dx, y, z + .012 + (.010 * math.sin(y * 9) if z > .1 else 0)) for y in np.linspace(-.100, .100, 36)], .0225, s['cable'], 7, 1.3)


def copper_coil(k, s):
    """Copper wound by hand for the dam, heavy as a loaf of lead."""
    m = T(0, .010, .092) @ R(-62, 'X')
    n = 0
    for z in np.linspace(-.034, .034, 7):
        for r in np.linspace(.062, .096, 4):
            if abs(z) > .030 and r in (.062, .096):
                continue
            k.torus(r + (n % 2) * .0008, .0062, 44, 7, m=m @ T(0, 0, z), mat=s['copper2'])
            n += 1
    for a in (28, 118, 208, 298):
        c = m @ R(a, 'Z') @ T(.079, 0, 0) @ R(90, 'X')
        k.lathe([(.0335, -.012), (.0355, -.010), (.0355, .010), (.0335, .012)], 20, m=c @ S(.82, 1.32, 1), cap=False, mat=s['blacktape'])
    for x, a in ((-.020, -10), (.020, 10)):
        p = [m @ V((x, -.096, .020)), m @ V((x * 1.4, -.118, .026)), m @ V((x * 2.0, -.136, .040)), m @ V((x * 2.2, -.150, .062))]
        k.tube(smooth(p, 4), .0062, 8, mat=s['blacktape'])
        d = (p[-1] - p[-2]).normalized()
        k.tube([p[-1], p[-1] + d * .020], .0050, 8, mat=s['copper2'])


def field_dressing(k, s):
    """Clean, dry and still in their paper."""
    # The packet, tied up with string.
    q = T(-.006, .034, .086) @ R(-14, 'X') @ R(-6, 'Z')
    k.box((.160, .050, .160), .012, 3, m=q, mat=s['leaf'])
    panel(k, .112, .112, s['p_dressing'], q @ T(0, -.0256, .002))
    c = .0262
    k.tube([q @ V((x, y, z)) for x, y, z in ((-.0805, -c, .062), (.0805, -c, .062), (.0805, c, .062), (-.0805, c, .062))], .0030, 6, closed=True, mat=s['string'])
    k.tube([q @ V((x, y, z)) for x, y, z in ((.062, -c, -.0805), (.062, -c, .0805), (.062, c, .0805), (.062, c, -.0805))], .0030, 6, closed=True, mat=s['string'])
    for sx in (-1, 1):
        a = q @ V((.062, -.029, .062))
        k.tube(smooth([a, q @ V((.062 + .018 * sx, -.036, .074)), q @ V((.062 + .030 * sx, -.036, .060)), a], 5), .0024, 6, mat=s['string'])
    # Two rolls in front.
    for x, y, w, r, turn in ((-.052, -.060, .078, .034, 18), (.060, -.058, .070, .030, -24)):
        m = T(x, y, r) @ R(turn, 'Z') @ R(90, 'Y')
        k.cyl(r, w, bevel=.003, seg=30, m=m, mat=s['gauze'])
        for e in (-1, 1):
            sp = [m @ V((r * (.14 + .80 * t) * math.cos(t * 27), r * (.14 + .80 * t) * math.sin(t * 27), e * (w / 2 + .0002))) for t in np.linspace(0, 1, 100)]
            k.tube(sp, .0013, 4, mat=s['string'])
        k.lathe([(r + .0006, -w * .20), (r + .0012, -w * .19), (r + .0012, w * .19), (r + .0006, w * .20)], 30, m=m, cap=False, mat=s['green'])


def lamp_oil(k, s):
    """A winter of light for one house."""
    h = .262
    k.box((.150, .098, h), .014, 4, m=T(0, 0, h / 2 + .002), mat=s['oilcan'])
    for z in (.006, h - .002):
        k.box((.156, .104, .010), .005, 2, m=T(0, 0, z), mat=s['oilcan'])
    for z in (.026, h - .022):
        k.box((.1512, .0992, .008), .002, 1, m=T(0, 0, z), mat=s['orange'])
    panel(k, .126, .168, s['p_oil'], T(0, -.0496, h / 2 + .002))
    # Neck, cap, and the spout on its side.
    k.lathe([(0, 0), (.024, 0), (.024, .008), (.018, .014), (.018, .024), (0, .024)], 22, m=T(.038, 0, h + .002), mat=s['tin'])
    k.lathe([(0, .020), (.0235, .020), (.0250, .023), (.0250, .042), (.0225, .046), (0, .047)], 22, m=T(.038, 0, h + .002), mat=s['brass'])
    for i in range(12):
        k.box((.0024, .0040, .016), .0006, 1, m=T(.038, 0, h + .034) @ R(i * 30, 'Z') @ T(.0250, 0, 0), mat=s['brass'])
    k.tube(smooth([V((-.062, 0, h)), V((-.058, 0, h + .042)), V((-.040, 0, h + .064)), V((-.008, 0, h + .064)), V((.006, 0, h + .042)), V((.008, 0, h + .002))], 5), .0072, 10, flat=.6, up=(0, 1, 0), mat=s['tin'])


def polymer_plates(k, s):
    """Layers for vests. Bram stitches them in himself."""
    t, W = .0165, .150
    z = .012
    for i in range(4):
        # Every layer is folded once, with the fold in front.
        r = .0100
        y0, y1 = -.100 + (i % 2) * .008, .118 - (i % 3) * .008
        low = [(y1, z)] + [(y, z) for y in np.linspace(y1 - .03, y0 + r, 5)]
        path = low + bend(y0 + r, z + r, r, 270, 90, 7)[1:-1] + [(y, z + 2 * r) for y in np.linspace(y0 + r, y1 - .012, 6)]
        slab(k, path, t, -W + (i % 2) * .006, W - ((i + 1) % 2) * .007, s['aramid'], 10, .4, .0026, i + 1)
        z += 2 * r + t * .98
    top = z - .0060
    # The top one is not folded properly.
    slab(k, [(y, top + .006 + max(0, (-.02 - y)) ** 2 * 5) for y in np.linspace(.112, -.108, 10)], t * .8, -W * .96, W * .94, s['aramid'], 10, .4, .0050, 9)
    # A strap with its buckle.
    h = top + .0155
    path = [V((-.076, .132, .004)), V((-.076, .134, h * .5)), V((-.076, .124, h)), V((-.076, .06, h + .0040)), V((-.076, -.02, h + .0045)), V((-.076, -.100, h + .012)), V((-.076, -.126, h * .62)), V((-.076, -.126, h * .3)), V((-.076, -.118, .002))]
    path = smooth(path, 5)
    nr = []
    for i in range(len(path)):
        d = path[min(len(path) - 1, i + 1)] - path[max(0, i - 1)]
        nr.append(V((0, d.z, -d.y)))
    k.ribbon(path, nr, .040, .0034, mat=s['webbing'])
    b = T(-.076, -.1310, h * .55) @ R(2, 'X')
    k.box((.060, .010, .042), .004, 2, m=b, mat=s['casing'])
    k.box((.034, .012, .012), .002, 1, m=b @ T(0, 0, .004), mat=s['bare'])


def arc_alloy_cell(k, s):
    """White, warm, and it never quite stops humming."""
    r = .058
    k.lathe([(0, 0), (.044, 0), (.050, .004), (.050, .020), (.046, .024), (0, .024)], 32, mat=s['casing'])
    k.lathe([(0, .022), (r - .008, .022), (r, .030), (r, .078), (r - .006, .083), (0, .083)], 36, mat=s['porcelain'])
    k.lathe([(0, .080), (r - .009, .080), (r - .009, .098), (0, .098)], 36, mat=s['cyan'])
    k.lathe([(0, .095), (r - .006, .095), (r, .100), (r, .156), (r - .008, .164), (0, .164)], 36, mat=s['porcelain'])
    for i in range(3):
        a = R(i * 120 + 18, 'Z')
        k.box((.018, .010, .150), .004, 2, m=a @ T(0, -r - .001, .092), mat=s['casing'])
        k.box((.006, .004, .040), .001, 1, m=a @ T(0, -r - .0055, .118), mat=s['cyan'])
        for z in (.030, .154):
            screw(k, s, a @ T(0, -r - .006, z) @ R(90, 'X'), .0050, .004)
    k.lathe([(0, .160), (.040, .160), (.044, .164), (.044, .176), (.036, .182), (.018, .182), (.018, .192), (.013, .196), (0, .196)], 30, mat=s['casing'])
    k.torus(.030, .0026, 28, 7, m=T(0, 0, .182), mat=s['cyan'])


def servo(k, s, m, L=.120):
    k.box((.062, .058, L), .008, 3, m=m @ T(0, 0, L / 2), mat=s['servo'])
    k.box((.064, .060, .012), .003, 2, m=m @ T(0, 0, L * .30), mat=s['casing'])
    k.cyl(.036, .070, bevel=.004, seg=28, m=m @ T(0, 0, L + .012), axis='Y', mat=s['casing'])
    k.cyl(.026, .080, bevel=.003, seg=24, m=m @ T(0, 0, L + .012), axis='Y', mat=s['bare'])
    for i in range(6):
        a = i * math.pi / 3
        k.cyl(.0036, .084, bevel=.001, seg=6, m=m @ T(math.cos(a) * .0175, 0, L + .012 + math.sin(a) * .0175), axis='Y', mat=s['dark'])
    k.prism([(-.012, 0), (.012, 0), (.009, .046), (0, .054), (-.009, .046)], .008, .002, 2, m=m @ T(0, -.042, L + .012), axis='Y', mat=s['bare'])
    for x in (-1, 1):
        for z in (.014, L - .012):
            screw(k, s, m @ T(.022 * x, -.0296, z) @ R(90, 'X'), .0044, .003)


def servo_pair(k, s):
    """Out of a leg. Twitches when you hold it near a radio."""
    servo(k, s, T(-.038, .030, 0) @ R(-7, 'Y'))
    servo(k, s, T(.040, -.004, .031) @ R(24, 'Z') @ R(86, 'Y') @ R(14, 'Z') @ T(0, 0, -.046), .100)
    for i, (mat, dx) in enumerate((('crimson', 0), ('blacktape', .010), ('yellow', .020))):
        k.tube(smooth([V((-.070 + dx * .6, .056, .030)), V((-.096 + dx, .044, .060)), V((-.108 + dx, .006, .070 + i * .004)), V((-.098 + dx * 1.2, -.046, .034)), V((-.066 + dx, -.072, .008)), V((-.016 + dx * 1.4, -.078 + i * .008, .006)), V((.022, -.062 + i * .008, .012))], 5), .0042, 7,
               mat=s[mat])


def antibiotics(k, s):
    """Six months past their date. Dr. Seva will take them."""
    m = T(-.028, .026, 0)
    k.lathe([(0, 0), (.050, 0), (.055, .005), (.055, .118), (.050, .126), (.044, .130), (.044, .140)], 32, m=m, cap=False, mat=s['pillglass'], node=k.node + '_glass')
    k.lathe([(0, .138), (.051, .138), (.054, .141), (.054, .174), (.050, .178), (0, .178)], 32, m=m, mat=s['capwhite'])
    for i in range(30):
        k.box((.0036, .0036, .030), .001, 1, m=m @ R(i * 12, 'Z') @ T(.0545, 0, .157), mat=s['capwhite'])
    wrap(k, .0556, .022, .098, -78, 78, s['p_pills'], m, 22)
    rng = np.random.default_rng(7)

    def pill(q, k2=1.0):
        a, r = .0105 * k2, .0075 * k2
        for sg, mat in ((-1, 'pillred'), (1, 'pillwhite')):
            k.lathe([(r, 0), (r, a * .7), (r * .92, a * 1.05), (r * .6, a * 1.32), (0, a * 1.45)], 12, m=q @ R(90 * sg, 'Y'), cap=False, mat=s[mat])
    for _ in range(26):
        a, d = rng.uniform(0, 6.283), math.sqrt(rng.random()) * .036
        pill(m @ T(math.cos(a) * d, math.sin(a) * d, rng.uniform(.012, .066)) @ R(rng.uniform(0, 360), 'Z') @ R(rng.uniform(-50, 50), 'Y'), .95)
    # A strip in front, with one missing.
    q = T(.054, -.054, .008) @ R(-24, 'Z') @ R(-10, 'X')
    k.box((.120, .056, .0030), .0012, 1, m=q, mat=s['foil'])
    for i in range(4):
        for j in range(2):
            c = q @ T(-.045 + i * .030, -.013 + j * .026, .0015)
            if (i, j) == (3, 0):
                k.cyl(.0088, .0006, bevel=0, seg=14, m=c @ T(0, 0, .0004), mat=s['dark'])
                continue
            pill(c @ T(0, 0, .0052) @ R(90, 'Z'), .86)
    pill(T(.098, -.100, .008) @ R(30, 'Z'))


def survey_map(k, s):
    """The valley before the water, with pencil marks in the margin."""
    n, W, D = 6, .330, .168

    def f(u, v):
        x = (u - .5) * W
        q = u * n
        up = abs((q % 2) - 1) if q < n else 1.0
        return V((x, -D / 2 + v * D, .010 + .026 * (1 - up) + .012 * (u - .5) ** 2 * 4 + .004 * math.sin(v * 5 + u * 9)))
    grid(k, f, n * 4, 8, s['p_survey'], .0016, s['back'], sharp=20)
    m = T(-.082, .044, .046) @ R(16, 'Z') @ R(3, 'Y')
    k.cyl(.0072, .118, bevel=.0006, seg=6, m=m, axis='X', mat=s['pencil'], sharp=30)
    k.lathe([(.0070, 0), (.0024, .0200)], 12, m=m @ T(.059, 0, 0) @ R(90, 'Y'), mat=s['leaf'])
    k.lathe([(.0026, .0190), (0, .0280)], 10, m=m @ T(.059, 0, 0) @ R(90, 'Y'), mat=s['lead'])
    k.cyl(.0076, .012, bevel=.0008, seg=14, m=m @ T(-.064, 0, 0), axis='X', mat=s['brass'])
    k.cyl(.0070, .014, bevel=.0024, seg=14, m=m @ T(-.076, 0, 0), axis='X', mat=s['pig'])


def cutlery(k, s, kind, m):
    """Lies on its back, the handle towards -X. All three are 0.30 long."""
    mat = s['sterling']
    # The handle: narrow at the neck, wide and round at the end.
    sec = lambda x, w, h, z: [V((x, w * math.cos(a), z + h * math.sin(a))) for a in np.linspace(0, 2 * math.pi, 12, endpoint=False)]
    hs = [(-.150, .002, .002, .004), (-.147, .0085, .0035, .0045), (-.138, .0125, .0045, .005), (-.118, .0125, .0045, .0052), (-.080, .0085, .0042, .006), (-.030, .0056, .0040, .0085), (.030, .0046, .0040, .0105), (.052, .0050, .0040, .0100)]
    k.loft([sec(*q) for q in hs], m=m, mat=mat)
    k.lathe([(.0070, 0), (.0096, .0022), (.0070, .0044)], 14, m=m @ T(-.132, 0, .0084), mat=mat)
    if kind == 'knife':
        k.lathe([(.0050, 0), (.0078, .004), (.0050, .008)], 14, m=m @ T(.046, 0, .0100) @ R(90, 'Y'), mat=mat)
        pts = [(.050, -.0075), (.140, -.0095), (.150, -.004), (.146, .006), (.128, .0125), (.080, .0130), (.052, .0070)]
        k.prism(pts, .0030, .0010, 2, m=m @ T(0, 0, .0100), axis='Z', mat=mat)
        return
    if kind == 'spoon':
        def f(u, v):
            a, r = 2 * math.pi * u, v
            x, y = .100 + .046 * r * math.cos(a), .0265 * r * math.sin(a) * (1 - .12 * math.cos(a))
            return V((x, y, .0030 + .0110 * r * r))
        g = lambda u, v: m @ f(u, v)
        grid(k, g, 26, 6, mat, .0022, mat, sharp=0)
        return
    # The fork: a shoulder and four prongs.
    k.loft([sec(x, w, .0022, z) for x, w, z in ((.050, .005, .010), (.062, .0120, .0075), (.076, .0200, .0055), (.092, .0215, .0048), (.100, .0210, .0050))], m=m, mat=mat)
    for i in range(4):
        y = -.0162 + i * .0108
        p = [V((.096, y, .0050)), V((.118, y * .98, .0056)), V((.138, y * .94, .0085)), V((.150, y * .92, .0125))]
        k.tube([m @ q for q in smooth(p, 3)], [.0040] * 6 + [.0034, .0028, .0020, .0010], 7, flat=.7, up=(0, 0, 1), mat=mat)


def silver_set(k, s):
    """Somebody packed for a wedding."""
    def f(u, v):
        x, y = (u - .5) * .300, (v - .5) * .170
        return V((x + .006 * math.sin(v * 7), y + .004 * math.sin(u * 9), .006 + .0030 * math.sin(u * 13 + v * 4) + .0024 * math.sin(v * 11)))
    grid(k, f, 24, 14, s['napkin'], .005, s['napkin'], sharp=0)
    for kind, y, a in (('fork', .044, 3), ('knife', .002, -1), ('spoon', -.042, -4)):
        cutlery(k, s, kind, T(.004, y, .014) @ R(a, 'Z') @ S(1.0, 1.25, 1.3))
    # A white ribbon round their necks.
    x = -.020
    band = [V((x + .003 * math.sin(i), y, z)) for i, (y, z) in enumerate(((-.080, .008), (-.066, .026), (-.042, .031), (.002, .032), (.044, .031), (.066, .026), (.080, .008)))]
    band = smooth(band, 4)
    k.ribbon(band, [V((0, p.y * 2.0, 1)) for p in band], .022, .0022, mat=s['ribbon'])
    for sg in (-1, 1):
        c = V((x, 0, .034))
        lp = smooth([c, c + V((.012 * sg, .030 * sg, .022)), c + V((.020 * sg, .054 * sg, .020)), c + V((.030 * sg, .046 * sg, .006)), c + V((.014 * sg, .016 * sg, .002)), c], 5)
        nr = [V((0, -(p - c).z, (p - c).y * sg)) + V((0, 0, .02)) for p in lp]
        k.ribbon(lp, nr, .020, .0018, mat=s['ribbon'])
        tl = smooth([c, c + V((.026 * sg, -.014, -.002)), c + V((.050 * sg, -.034, -.010)), c + V((.064 * sg, -.056, -.006))], 4)
        k.ribbon(tl, [V((0, 0, 1))] * len(tl), .018, .0018, mat=s['ribbon'])
    k.ball(1, 12, 8, m=T(x, 0, .037) @ S(.011, .010, .008), mat=s['ribbon'])


def ion_battery(k, s):
    """Runs a shield for a week or a kettle for a year."""
    k.box((.150, .100, .236), .016, 4, m=T(0, 0, .126), mat=s['casing'])
    for z in (.022, .230):
        k.box((.160, .110, .030), .010, 3, m=T(0, 0, z), mat=s['servo'])
    # A window with bars of light.
    k.box((.060, .012, .130), .005, 2, m=T(.028, -.0480, .126), mat=s['black2'])
    for i in range(5):
        if i < 4:
            k.box((.044, .010, .017), .003, 2, m=T(.028, -.0520, .078 + i * .024), mat=s['cyan'])
        else:
            k.box((.044, .010, .017), .003, 2, m=T(.028, -.0510, .078 + i * .024), mat=s['casing'])
    panel(k, .046, .046, s['p_battery'], T(-.038, -.0506, .160))
    for i in range(3):
        k.box((.046, .006, .006), .002, 1, m=T(-.038, -.0510, .118 - i * .014), mat=s['black2'])
    for sx in (-1, 1):
        k.box((.012, .070, .150), .004, 2, m=T(.078 * sx, 0, .126), mat=s['bare'])
        for z in (.066, .186):
            screw(k, s, T(.085 * sx, 0, z) @ R(90 * sx, 'Y'), .0060, .004)
        k.lathe([(0, 0), (.014, 0), (.014, .010), (.010, .012), (.010, .024), (0, .025)], 16, m=T(.044 * sx, .010, .244), mat=s['brass' if sx > 0 else 'bare'])
    k.tube(smooth([V((-.056, -.026, .242)), V((-.052, -.026, .276)), V((-.036, -.026, .288)), V((.036, -.026, .288)), V((.052, -.026, .276)), V((.056, -.026, .242))], 5), .0088, 10, mat=s['rubber'])


def suppressor_baffle(k, s):
    """What makes a loud gun a quiet one."""
    z, r = .062, .056
    cone = [(.0125, .000), (.0150, .000), (r - .010, .033), (r - .001, .034), (r, .035), (r, .047), (r - .001, .048), (r - .006, .048), (r - .006, .040), (r - .014, .038), (.0125, .003)]
    turn = lambda x, y=0, a=0: T(x, y, z) @ R(a, 'Z') @ R(90, 'Y')
    # A tube, cut open, with its cones in a row.
    k.shell([(r + .0080, -.082), (r + .0080, .082)], .0070, 78, 282, 28, m=turn(.066) @ R(-90, 'Z'), mat=s['casing'])
    for i in range(3):
        k.lathe(cone, 44, m=turn(-.012 + i * .047), cap=False, mat=s['titan'], sharp=24)
    k.lathe([(.013, 0), (r - .002, 0), (r + .010, .004), (r + .010, .018), (.030, .020), (.026, .034), (.013, .034)], 40, m=turn(.140), cap=False, mat=s['casing'])
    for i in range(16):
        k.box((.007, .004, .014), .001, 1, m=turn(.151) @ R(i * 22.5, 'Z') @ T(r + .0100, 0, 0) @ R(90, 'Y'), mat=s['black2'])
    # Two that came out.
    k.lathe(cone, 44, m=turn(-.098, -.004, 8), cap=False, mat=s['titan'], sharp=24)
    k.lathe(cone, 44, m=T(-.142, -.040, r) @ R(-52, 'Z') @ R(90, 'Y'), cap=False, mat=s['titan'], sharp=24)


def isotope_vial(k, s):
    """Stops the worst bleeding there is. Small enough for a pocket."""
    # A cradle of dark metal with two yellow bands, and the vial that glows in it.
    k.lathe([(0, 0), (.046, 0), (.050, .004), (.050, .022), (.044, .028), (.032, .030), (0, .030)], 32, mat=s['casing'])
    k.lathe([(.0502, .008), (.0512, .010), (.0512, .016), (.0502, .018)], 32, cap=False, mat=s['yellow'])
    for i in range(3):
        a = R(i * 120 + 60, 'Z')
        k.tube([a @ V((0, -.042, .020)), a @ V((0, -.044, .060)), a @ V((0, -.044, .130)), a @ V((0, -.036, .150))], .0052, 8, mat=s['bare'])
    k.torus(.044, .0050, 32, 8, m=T(0, 0, .104), mat=s['casing'])
    k.lathe([(0, .030), (.024, .030), (.027, .034), (.027, .100), (0, .100)], 28, mat=s['uranium'])
    k.lathe([(.0300, .030), (.0310, .036), (.0310, .118), (.026, .130), (.017, .138), (.017, .146)], 28, cap=False, mat=s['vial'], node=k.node + '_glass')
    k.lathe([(0, .142), (.0205, .142), (.0215, .144), (.0215, .164), (.0190, .168), (0, .168)], 24, mat=s['yellow'])
    k.lathe([(0, .167), (.010, .167), (.010, .170), (0, .170)], 16, mat=s['bare'])
    for x, y, z, r in ((.006, -.026, .060, .0020), (-.010, -.0255, .076, .0014), (.002, -.0262, .088, .0024), (.014, -.0235, .046, .0016)):
        k.ball(r, 8, 6, m=T(x, y, z), mat=s['pillwhite'])


def optic_prism(k, s):
    """Glass ground before everything stopped. No one can make it now."""
    L, h = .150, .112
    tri = [(-.065, 0), (.065, 0), (0, h)]
    m = T(-.050, .010, .018) @ R(-30, 'Z')
    k.prism(tri, L, .003, 2, m=m, axis='Y', mat=s['prism'], node=k.node + '_glass')
    for y in (-1, 1):
        k.prism([(-.076, -.018), (.076, -.018), (.076, .006), (.058, .010), (0, .012), (-.058, .010), (-.076, .006)], .016, .003, 2, m=m @ T(0, .060 * y, 0), axis='Y', mat=s['oldbrass'])
        for x in (-1, 1):
            k.cyl(.0070, .008, bevel=.0018, seg=14, m=m @ T(.066 * x, .060 * y, .008), mat=s['oldbrass'])
    k.box((.150, .128, .006), .002, 1, m=m @ T(0, 0, -.015), mat=s['walnut'])

    def fan(u, v):
        a = math.radians(-34 + 40 * v)
        r = .050 + .170 * u
        return V((-.022 + math.cos(a) * r, -.004 + math.sin(a) * r, .0016))
    grid(k, fan, 8, 16, s['rainbow'])


def firefly_fuel_cell(k, s):
    """Still under pressure. Do not drop."""
    k.lathe([(0, 0), (.066, 0), (.074, .006), (.074, .046), (.068, .054), (.056, .058), (0, .058)], 36, mat=s['servo'])
    k.lathe([(0, .056), (.046, .056), (.050, .062), (.050, .258), (.046, .264), (0, .264)], 32, mat=s['cinder'])
    k.lathe([(.0585, .056), (.0585, .264)], 32, cap=False, mat=s['tank'], node=k.node + '_glass')
    k.lathe([(0, .262), (.056, .262), (.068, .266), (.074, .274), (.074, .306), (.066, .314), (.036, .324), (0, .324)], 36, mat=s['servo'])
    for i in range(4):
        a = R(i * 90 + 45, 'Z')
        k.box((.014, .010, .216), .004, 2, m=a @ T(0, -.0640, .160), mat=s['casing'])
    for z in (.112, .160, .208):
        k.torus(.0625, .0040, 36, 7, m=T(0, 0, z), mat=s['casing'])
    k.lathe([(.0746, .014), (.0756, .016), (.0756, .036), (.0746, .038)], 36, cap=False, mat=s['hazard2'])
    # The valve, and the wheel nobody should turn.
    k.lathe([(0, .322), (.018, .322), (.018, .336), (.012, .340), (.012, .352), (0, .352)], 18, mat=s['brass'])
    k.torus(.026, .0046, 24, 8, m=T(0, 0, .354), mat=s['crimson'])
    for a in (0, 60, 120):
        k.box((.050, .0050, .0050), .001, 1, m=T(0, 0, .354) @ R(a, 'Z'), mat=s['crimson'])


def scroll(k, s, r, L, m, front, back, turns=2.6, out=0.0, wide=1.0):
    """A sheet rolled up along Z; `out` metres of it hang open to the side."""
    def f(u, v):
        t = u
        a = -2 * math.pi * turns * t + math.radians(200)
        q = r * (.62 + .38 * t)
        return m @ V((math.cos(a) * q, math.sin(a) * q, (v - .5) * L))
    grid(k, f, int(turns * 26), 1, front, .0012, back, sharp=0)


def gate_plans(k, s):
    """Shows a door in the dam that is on no other drawing."""
    L = .300
    # Two rolls behind, and one plan that hangs open in front of them.
    for x, y, r, tilt, mat in ((.052, .050, .026, 9, 'blueback'), (-.050, .056, .022, -11, 'blueback')):
        m = T(x, y, L / 2 + .004) @ R(tilt, 'Y') @ R(-5, 'X')
        k.lathe([(r, -L / 2), (r, L / 2)], 26, m=m, cap=False, mat=s[mat])
        k.lathe([(r * .80, -L / 2), (r * .80, L / 2)], 26, m=m, cap=False, mat=s['p_plans2'])
        for z in (-L / 2, L / 2):
            k.lathe([(r * .80, z), (r, z)], 26, m=m, cap=False, mat=s[mat])
        k.torus(r + .001, .0030, 24, 7, m=m @ T(0, 0, -L * .22), mat=s['crimson'])
        k.torus(r + .001, .0030, 24, 7, m=m @ T(0, 0, L * .22), mat=s['crimson'])
    W, flat = .148, .80

    def f(u, v):
        # Rolled at its two long sides.
        x = (u - .5) * 2
        a = max(0, abs(x) - flat) / (1 - flat) * 4.6
        rr = .0100
        px = math.copysign(min(abs(x), flat) / flat * W / 2 + rr * math.sin(a), x)
        return V((px, -.022 - rr * (1 - math.cos(a)) - .012 * (1 - v) + .010 * v * v, .004 + v * L * .98))
    grid(k, f, 50, 8, s['p_plans'], .0014, s['blueback'], sharp=0, inner=flat)


def warden_eye(k, s):
    """It keeps looking at the largest thing in the room."""
    c = T(0, 0, .088) @ R(-10, 'X')
    q = c @ R(90, 'X') @ T(0, 0, .018)
    r = .050
    k.ball(.084, 34, 20, m=c, cut=(-90, 90), mat=s['black2'])
    k.lathe([(r * 1.30, .022), (r * 1.52, .060), (r * 1.50, .076), (r * 1.34, .086), (r * 1.16, .084), (r * 1.10, .068), (0, .062)], 36, m=q, mat=s['casing'])
    k.torus(r * 1.27, .0052, 36, 8, m=q @ T(0, 0, .085), mat=s['bare'])
    k.lathe([(0, .064), (r * 1.08, .064), (r * 1.06, .068), (0, .070)], 34, m=q, mat=s['dark'])
    k.torus(r * .78, r * .15, 44, 10, m=q @ T(0, 0, .068), squash=.6, mat=s['iris'])
    k.torus(r * .46, r * .035, 36, 7, m=q @ T(0, 0, .0700), mat=s['iris'])
    k.ball(r * .20, 24, 12, m=q @ T(0, 0, .0700) @ S(1, 1, .6), mat=s['pupil'])
    for i in range(12):
        k.box((.0036, r * .11, .0030), .0008, 1, m=q @ R(i * 30, 'Z') @ T(0, r * .575, .0700), mat=s['casing'])
    k.ball(1, 32, 9, m=q @ T(0, 0, .050) @ S(r * 1.12, r * 1.12, .046), cut=(20, 90), mat=s['cornea'], node=k.node + '_glass')
    for a in (38, 90, 142, 218, 270, 322):
        k.box((.022, .010, .030), .003, 2, m=q @ R(a, 'Z') @ T(0, r * 1.60, .040), mat=s['servo' if a in (38, 142, 270) else 'casing'])
    # What it hung on.
    for i, (x, y, mat) in enumerate(((-.020, .010, 'crimson'), (.004, .020, 'blacktape'), (.024, .006, 'yellow'), (.010, -.006, 'blacktape'))):
        p = smooth([V((x * .7 + .02, .050, .130 + y)), V((.050 + x, .078, .148 + y)), V((.090 + x * .6, .062, .120 + y)), V((.100 + x * .5, .030, .062)), V((.092 + x * .8, -.020 - i * .006, .010 + i * .002)), V((.070 + x * .9, -.062 + i * .004, .008))], 5)
        k.tube(p, .0056, 8, mat=s[mat])
        k.tube([p[-1], p[-1] + (p[-1] - p[-3]).normalized() * .010], .0030, 6, mat=s['copper2'])


def gold_chronograph(k, s):
    """Runs eleven minutes slow. Nobody has the heart to set it."""
    m = T(-.010, .030, .098) @ R(-22, 'X') @ R(-8, 'Z')
    q = m @ R(90, 'X')
    r = .078
    k.lathe([(0, -.020), (r * .70, -.019), (r * .94, -.012), (r, -.002), (r, .006), (r * .96, .013), (r * .88, .016), (r * .86, .012), (0, .011)], 44, m=q, mat=s['pure'])
    for i in range(60):
        k.box((.0024, .0030, .007), .0004, 1, m=q @ R(i * 6, 'Z') @ T(0, r * 1.002, .002), mat=s['pure'])
    k.cyl(r * .86, .003, bevel=0, seg=44, m=q @ T(0, 0, .0105), mat=s['dial'])
    f = lambda a, d, z=.0126: q @ V((math.sin(math.radians(a)) * d, math.cos(math.radians(a)) * d, z))
    for i in range(12):
        a = i * 30
        k.box((.0050 if i % 3 == 0 else .0028, r * (.17 if i % 3 == 0 else .12), .0010), 0, 1, m=q @ R(-a, 'Z') @ T(0, r * .70, .0126), mat=s['lead'])
    for a in (90, 180, 270):
        c = q @ T(math.sin(math.radians(a)) * r * .36, math.cos(math.radians(a)) * r * .36, .0126)
        k.torus(r * .17, .0011, 26, 5, m=c, mat=s['pure'])
        k.box((.0014, r * .14, .0010), 0, 1, m=c @ R(a * 1.7, 'Z') @ T(0, r * .06, .0006), mat=s['crimson'])
    for a, d, w in ((-54, .44, .0060), (54, .66, .0044)):
        k.prism([(-w / 2, -.010), (w / 2, -.010), (w * .8, r * d * .6), (0, r * d), (-w * .8, r * d * .6)], .0014, .0003, 1, m=q @ T(0, 0, .0142) @ R(-a, 'Z'), axis='Z', mat=s['blue'])
    k.box((.0012, r * .92, .0010), 0, 1, m=q @ T(0, 0, .0156) @ R(-160, 'Z') @ T(0, r * .24, 0), mat=s['crimson'])
    k.cyl(.0052, .0050, bevel=.001, seg=14, m=q @ T(0, 0, .0152), mat=s['pure'])
    k.ball(1, 34, 6, m=q @ T(0, 0, .0075) @ S(r * .87, r * .87, .0130), cut=(10, 90), mat=s['crystal'], node=k.node + '_glass')
    # Crown and bow.
    up = m @ T(0, 0, r)
    k.lathe([(0, -.002), (.010, -.002), (.010, .006), (.015, .008), (.015, .022), (.011, .026), (0, .026)], 20, m=up, mat=s['pure'])
    k.torus(.019, .0040, 26, 8, m=up @ T(0, 0, .030) @ R(90, 'X'), mat=s['pure'])
    # The chain runs down and round the front.
    path = smooth([up @ V((.018, 0, .036)), V((.056, .052, .168)), V((.084, .040, .110)), V((.090, .004, .040)), V((.074, -.044, .007)), V((.022, -.072, .006)), V((-.046, -.074, .006)), V((-.082, -.052, .006))], 9)
    run = [0.0]
    for a, b in zip(path, path[1:]):
        run.append(run[-1] + (b - a).length)
    n = int(run[-1] / .0118)
    for i in range(n):
        t = (i + .5) / n * run[-1]
        j = min(len(path) - 2, int(np.searchsorted(run, t)) - 1)
        p = path[j].lerp(path[j + 1], (t - run[j]) / max(1e-6, run[j + 1] - run[j]))
        d = (path[j + 1] - path[j]).normalized()
        mm = Matrix.Translation(p) @ d.to_track_quat('X', 'Z').to_matrix().to_4x4() @ R(90 * (i % 2) + 20, 'X') @ S(1.5, 1, 1)
        k.torus(.0060, .0021, 12, 6, m=mm, mat=s['pure'])


def orbital_blackbox(k, s):
    """Where the machines come down, and when."""
    m = R(0, 'Z')
    k.box((.190, .070, .290), .016, 4, m=m @ T(0, 0, .155), mat=s['recorder'])
    for x in (-1, 1):
        for z in (.018, .292):
            k.box((.036, .080, .036), .008, 3, m=T(.082 * x, 0, z), mat=s['casing'])
    # Two reels behind a window.
    k.box((.150, .008, .170), .004, 2, m=T(0, -.0345, .196), mat=s['black2'])
    for z, full in ((.236, .034), (.156, .040)):
        c = T(0, -.0395, z) @ R(90, 'X')
        k.cyl(full, .006, bevel=.001, seg=34, m=c, mat=s['oxide'])
        k.cyl(.016, .010, bevel=.002, seg=20, m=c, mat=s['white3'])
        for i in range(6):
            k.box((.0032, .0060, .012), .0005, 1, m=c @ R(i * 60, 'Z') @ T(0, .0100, 0), mat=s['dark'])
    k.tube([V((.041, -.040, .160)), V((.060, -.040, .196)), V((.036, -.040, .240))], .0012, 5, mat=s['oxide'])
    k.box((.142, .0020, .162), .003, 1, m=T(0, -.0455, .196), mat=s['window'], node=k.node + '_glass')
    panel(k, .150, .075, s['p_tape'], T(0, -.0356, .064))
    # A loop of tape that came out at the bottom, and a handle.
    lp = smooth([V((-.060, -.036, .108)), V((-.074, -.074, .092)), V((-.092, -.098, .040)), V((-.060, -.108, .006)), V((.010, -.104, .012)), V((.064, -.092, .006)), V((.108, -.066, .010)), V((.128, -.026, .004))], 6)
    nr = [V((.3, -1, .6))] * len(lp)
    k.ribbon(lp, nr, .013, .0010, mat=s['oxide'])
    k.tube(smooth([V((-.056, 0, .296)), V((-.052, 0, .326)), V((-.034, 0, .338)), V((.034, 0, .338)), V((.052, 0, .326)), V((.056, 0, .296))], 5), .0090, 10, mat=s['rubber'])
    for x in (-1, 1):
        k.box((.030, .040, .012), .003, 2, m=T(.056 * x, 0, .300), mat=s['casing'])


def line_drawings(k, s):
    """How the first cable was hung. Cresta would build a second one."""
    W, H, flat = .300, .150, .86

    def f(u, v):
        x = (u - .5) * 2
        a = max(0, abs(x) - flat) / (1 - flat) * 5.2
        rr = .0120
        px = math.copysign(min(abs(x), flat) / flat * W / 2 + rr * math.sin(a), x)
        lean = math.radians(58)
        z = v * H
        lift = rr * (1 - math.cos(a)) + .010 * (1 - x * x * .8)
        return V((px, -.050 + z * math.cos(lean) - lift * math.sin(lean), .006 + z * math.sin(lean) + lift * math.cos(lean)))
    grid(k, f, 58, 6, s['p_cableway'], .0016, s['leaf'], sharp=0, inner=flat)
    # The board it is pinned on, with four brass pins.
    lean = R(58 - 90, 'X')
    b = T(0, -.050, .004) @ lean
    k.box((W + .046, .012, H + .024), .004, 2, m=b @ T(0, .012, H / 2), mat=s['walnut'])
    for x in (-1, 1):
        for z in (.012, H - .012):
            k.lathe([(0, 0), (.0066, 0), (.0070, .002), (.0040, .0050), (0, .0056)], 14, m=b @ T(x * W * .455, -.0060, z) @ R(90, 'X'), mat=s['oldbrass'])
    k.box((.060, .006, .150), .002, 1, m=T(0, .066, .070) @ R(24, 'X'), mat=s['walnut'])


def leaper_gyro_core(k, s):
    """Leans into every turn, even on a table."""
    c = T(0, 0, .152)
    k.ball(.050, 30, 18, m=c, mat=s['heart'])
    # Its shell has cracked open.
    for a0, a1, lo, hi in ((-30, 50, -38, 8), (62, 128, -30, 40), (140, 205, -40, 12), (216, 318, -32, 36), (-24, 46, 20, 62), (150, 200, 26, 66)):
        prof = [(.0560 * math.cos(math.radians(t)), .0560 * math.sin(math.radians(t))) for t in np.linspace(lo, hi, 6)]
        k.shell(prof, .0060, a0, a1, 8, m=c, mat=s['black2'])
    for R0, w, mat, tilt, pin in ((.076, .0080, 'pure', R(28, 'X') @ R(16, 'Y'), 0), (.100, .0090, 'chrome', R(-34, 'Y') @ R(70, 'X'), 90), (.126, .0110, 'recorder', R(90, 'X') @ R(8, 'Y'), 0)):
        m = c @ tilt
        k.lathe([(R0 - w * .5, -w), (R0 + w * .42, -w), (R0 + w * .60, -w * .6), (R0 + w * .60, w * .6), (R0 + w * .42, w), (R0 - w * .5, w), (R0 - w * .62, w * .5), (R0 - w * .62, -w * .5), (R0 - w * .5, -w)], 56, m=m, cap=False, mat=s[mat])
        for sg in (0, 180):
            p = m @ R(pin + sg, 'Z')
            k.cyl(.0075, .024, bevel=.002, seg=14, m=p @ T(R0 - w * 1.2, 0, 0), axis='X', mat=s['bare'])
        for i in range(12):
            k.cyl(.0030, .0030, bevel=.0008, seg=8, m=m @ R(i * 30 + 15, 'Z') @ T(R0 + w * .62, 0, 0) @ R(90, 'Y'), mat=s['bare'])
    # The foot it was torn out with.
    k.lathe([(0, 0), (.080, 0), (.088, .005), (.088, .014), (.070, .020), (.040, .024), (.030, .036), (0, .036)], 34, mat=s['casing'])
    for i in range(6):
        screw(k, s, R(i * 60, 'Z') @ T(.076, 0, .0165), .0060, .005)
    for i, (a, mat) in enumerate(((200, 'crimson'), (232, 'blacktape'), (320, 'yellow'))):
        q = R(a, 'Z')
        p = smooth([q @ V((.030, 0, .024)), q @ V((.074, 0, .042)), q @ V((.112, .012, .026)), q @ V((.136, .030, .006))], 5)
        k.tube(p, .0052, 8, mat=s[mat])
        k.tube([p[-1], p[-1] + (p[-1] - p[-3]).normalized() * .010], .0030, 6, mat=s['copper2'])


def bastion_reactor(k, s):
    """Would light Cresta until your grandchildren are old."""
    k.lathe([(0, 0), (.104, 0), (.116, .008), (.116, .040), (.104, .050), (.084, .056), (0, .056)], 44, mat=s['casing'])
    k.lathe([(.1164, .012), (.1180, .015), (.1180, .033), (.1164, .036)], 44, cap=False, mat=s['hazard2'])
    k.lathe([(0, .054), (.052, .054), (.056, .060), (.056, .232), (.052, .238), (0, .238)], 36, mat=s['plasma'])
    k.lathe([(.072, .054), (.072, .238)], 40, cap=False, mat=s['reactorglass'], node=k.node + '_glass')
    k.lathe([(0, .236), (.084, .236), (.104, .242), (.116, .252), (.116, .276), (.100, .290), (.060, .298), (.052, .308), (0, .308)], 44, mat=s['recorder'])
    for i in range(24):
        k.box((.0060, .018, .020), .001, 1, m=R(i * 15, 'Z') @ T(0, -.112, .264), mat=s['casing'])
    # Four ribs of armour, one of them bent.
    for i in range(4):
        a = R(i * 90 + 45, 'Z') @ (R(5, 'Y') if i == 3 else Matrix.Identity(4))
        k.prism([(-.082, .046), (-.112, .046), (-.124, .076), (-.124, .218), (-.112, .246), (-.082, .246), (-.090, .214), (-.090, .080)], .034, .006, 3, m=a, mat=s['recorder'])
        k.box((.014, .006, .110), .002, 1, m=a @ T(0, -.1245, .148), mat=s['casing'])
        for z in (.070, .226):
            screw(k, s, a @ T(0, -.1190 if z > .1 else -.1190, z) @ R(90, 'X'), .0070, .006)
    for z in (.090, .146, .202):
        k.torus(.0760, .0044, 40, 7, m=T(0, 0, z), mat=s['bare'])
    # Pipes from the lid to the foot.
    for a, mat in ((14, 'copper'), (-14, 'copper'), (192, 'copper')):
        q = R(a, 'Z')
        k.tube([q @ p for p in smooth([V((0, -.084, .286)), V((0, -.126, .290)), V((0, -.146, .258)), V((0, -.146, .150)), V((0, -.146, .052)), V((0, -.128, .026)), V((0, -.108, .024))], 5)], .0088, 10, mat=s[mat])
        for z in (.090, .212):
            k.cyl(.0130, .014, bevel=.002, seg=14, m=q @ T(0, -.146, z), mat=s['brass'])
    k.lathe([(0, .306), (.030, .306), (.030, .318), (.022, .324), (0, .324)], 28, mat=s['bare'])
    k.torus(.024, .0030, 28, 7, m=T(0, 0, .3225), mat=s['cyan'])
    k.tube(smooth([V((-.074, .010, .286)), V((-.070, .010, .326)), V((-.050, .010, .344)), V((.050, .010, .344)), V((.070, .010, .326)), V((.074, .010, .286))], 5), .0088, 10, mat=s['rubber'])


# ---------------------------------------------------------------- things out of the Grand Hotel

def guest_soap(k, s):
    """Never opened. Smells of lemon and other people's holidays."""
    m = T(0, .010, .078) @ R(-24, 'X') @ R(-10, 'Z') @ R(-5, 'Y')
    k.box((.196, .056, .128), .024, 6, m=m, mat=s['soapbar'])

    def f(u, v):
        # A paper sleeve round its middle.
        a = 2 * math.pi * u
        p = 5.0
        y = math.copysign(abs(math.cos(a)) ** (2 / p), -math.cos(a)) * .0292
        z = math.copysign(abs(math.sin(a)) ** (2 / p), math.sin(a)) * .0652
        return m @ V(((v - .5) * .128, y, z))
    grid(k, f, 48, 1, s['sleeve'], sharp=50)
    panel(k, .127, .104, s['p_soap'], m @ T(0, -.0297, 0))
    for x, y, r in ((.086, -.052, .021), (.058, -.066, .013), (.108, -.030, .012), (.108, -.060, .009), (.078, -.078, .008), (-.092, -.050, .015), (-.070, -.062, .009), (-.108, -.034, .008), (.040, -.074, .006)):
        k.ball(r, 20, 12, m=T(x, y, r), mat=s['foam'])


def room_key(k, s):
    """The room fell off the building. The deposit still stands."""
    lean = T(0, .020, .012) @ R(-20, 'X')
    # The tag: a red lozenge with rounded corners.
    m = lean @ T(-.040, 0, .078) @ R(12, 'Y')
    k.prism([(0, -.074), (.050, -.030), (.050, .030), (0, .074), (-.050, .030), (-.050, -.030)], .016, .006, 4, m=m, axis='Y', mat=s['tag'])
    k.prism([(0, -.064), (.043, -.027), (.043, .027), (0, .064), (-.043, .027), (-.043, -.027)], .0168, .0012, 1, m=m, axis='Y', mat=s['white3'])
    k.prism([(0, -.061), (.041, -.0255), (.041, .0255), (0, .061), (-.041, .0255), (-.041, -.0255)], .0174, .0012, 1, m=m, axis='Y', mat=s['tag'])
    letters(k, '407', .046, m @ V((0, -.0092, -.002)), m.to_3x3() @ V((1, 0, 0)), m.to_3x3() @ V((0, 0, 1)), s['white3'])
    k.torus(.0085, .0024, 18, 7, m=m @ T(0, 0, .060) @ R(90, 'X'), mat=s['oldbrass'])
    ring = lean @ T(-.006, -.004, .152)
    k.torus(.021, .0030, 28, 7, m=ring @ R(80, 'X') @ R(20, 'Y'), mat=s['oldbrass'])
    # An old key with a proper bit.
    q = lean @ T(.048, -.010, .064) @ R(-24, 'Y')
    k.torus(.024, .0062, 28, 8, m=q @ T(0, 0, .070) @ R(90, 'X'), squash=.8, mat=s['oldbrass'])
    k.torus(.011, .0036, 18, 7, m=q @ T(0, 0, .070) @ R(90, 'X'), squash=.8, mat=s['oldbrass'])
    k.lathe([(0, -.074), (.0062, -.074), (.0068, -.070), (.0068, .030), (.0105, .032), (.0105, .040), (.0072, .042), (.0105, .044), (.0072, .048), (0, .050)], 16, m=q, mat=s['oldbrass'])
    k.prism([(.004, -.066), (.036, -.066), (.036, -.054), (.026, -.054), (.026, -.048), (.036, -.048), (.036, -.030), (.022, -.030), (.022, -.038), (.004, -.038)], .0070, .0010, 1, m=q, axis='Y', mat=s['oldbrass'])


def bathrobe(k, s):
    """With a monogram. Not yours, but whose was it ever."""
    W = .140
    z, t = .020, .030
    for i in range(3):
        r = .0170
        y0, y1 = -.112 + (i % 2) * .006, .118
        path = [(y, z) for y in np.linspace(y1, y0 + r, 6)] + bend(y0 + r, z + r, r, 270, 90, 8)[1:-1] + [(y, z + 2 * r) for y in np.linspace(y0 + r, y1 - .010, 7)]
        slab(k, path, t, -W + .004 * (i % 2), W - .004 * ((i + 1) % 2), s['terry'], 12, .5, .0060, i + 1)
        z += 2 * r + t * .92
    top = z - .0128
    # A shawl collar: from the neck at the back to the belt.
    for sx in (-1, 1):
        p = smooth([V((.004 * sx, .110, top + .004)), V((.044 * sx, .092, top + .013)), V((.066 * sx, .046, top + .014)), V((.046 * sx, -.012, top + .013)), V((.010 * sx, -.066, top + .012)), V((-.006 * sx, -.098, top + .002))], 8)
        n = len(p)
        k.tube(p, [.010 + .021 * math.sin(math.pi * min(1, .12 + .88 * i / (n - 1))) ** .7 for i in range(n)], 18, flat=.50, up=(0, 0, 1), mat=s['terry'], sharp=0)
    # The belt goes round everything, and ends in a bow.
    y = -.030
    p = smooth([V((-.150, y + .03, .012)), V((-.160, y + .02, top * .5)), V((-.150, y + .01, top * .94)), V((-.110, y, top + .010)), V((-.050, y, top + .027)), V((.050, y, top + .027)), V((.110, y, top + .010)), V((.150, y + .01, top * .94)), V((.160, y + .02, top * .5)), V((.150, y + .03, .012))], 7)
    c = V((0, 0, top * .55))
    k.ribbon(p, [V(((q - c).x * .55, 0, (q - c).z)) for q in p], .036, .008, mat=s['teal2'])
    b = V((0, y - .002, top + .040))
    for sx in (-1, 1):
        lp = smooth([b, b + V((.030 * sx, .008, .030)), b + V((.068 * sx, .012, .036)), b + V((.088 * sx, .008, .014)), b + V((.066 * sx, .000, -.004)), b + V((.028 * sx, -.002, -.004)), b], 7)
        mid = sum(lp, V()) / len(lp)
        n = len(lp)
        k.ribbon(lp, [(q - mid) * -1 for q in lp], [.020 + .016 * math.sin(math.pi * i / (n - 1)) for i in range(n)], .006, mat=s['teal2'])
    k.ball(1, 20, 12, m=T(b.x, b.y - .004, b.z) @ S(.021, .021, .016), mat=s['teal2'])
    for sx, L in ((-1, .050), (1, .074)):
        e = smooth([b + V((.004 * sx, -.012, -.004)), b + V((.022 * sx, -.046, -.010)), b + V((.036 * sx, -.080, -.026)), b + V((.043 * sx, -.0985, -.062)), b + V((.046 * sx, -.1015, -.078 - L))], 6)
        n = len(e)
        k.ribbon(e, [V((0, -min(1, i / n * 1.6), 1 - min(1, i / n * 1.6) + .05)) for i in range(n)], .030, .007, mat=s['teal2'])
    letters(k, 'GA', .050, V((.092, -.1300, top * .52)), V((1, 0, 0)), V((0, .05, 1)), s['goldthread'], font='LiberationSerif-BoldItalic')


def hotel_bell(k, s):
    """Ring once for service, twice for a complaint. The machines hate both."""
    k.lathe([(0, 0), (.094, 0), (.100, .004), (.100, .016), (.092, .024), (.080, .028), (0, .028)], 44, mat=s['lacquer'])
    k.lathe([(.0915, .0242), (.0945, .0232), (.0945, .0262), (.0890, .0282)], 44, cap=False, mat=s['oldbrass'])
    prof = [(.084, .036), (.087, .034), (.088, .040), (.085, .052)] + [(.084 * math.cos(math.radians(a)), .046 + .080 * math.sin(math.radians(a))) for a in np.linspace(10, 88, 12)] + [(0, .1262)]
    k.lathe([(.082, .036)] + prof, 48, cap=False, mat=s['bell'])
    k.lathe([(0, .026), (.014, .026), (.014, .060), (0, .060)], 16, mat=s['oldbrass'])
    k.lathe([(0, .1240), (.017, .1246), (.017, .1290), (.0085, .1300), (.0085, .1440), (.0150, .1460), (.0170, .1500), (.0150, .1545), (.0080, .1570), (0, .1575)], 24, mat=s['oldbrass'])


def guest_book(k, s):
    """Last entry: "Lovely view! Should the dam be making that noise?" """
    W, D = .162, .176
    k.box((W * 2 + .016, D + .014, .008), .003, 2, m=T(0, 0, .006), mat=s['redbook'])
    for sx in (-1, 1):
        def f(u, v, up=0.0):
            x = u if sx > 0 else 1 - u
            z = .012 + .030 * math.sin(min(1, x * 1.15 + .03) * math.pi) ** .55 * (1 - x * .42) * 1.0
            return V((sx * (.002 + x * (W - .004)), (v - .5) * D, z - up))
        grid(k, f, 22, 1, s['p_page0' if sx < 0 else 'p_page1'], sharp=0)
        # The edges of all the other pages.
        for v in (0, 1):
            e = lambda u, w, v=v, f=f: V((f(u, v).x, f(u, v).y, .010 + (f(u, v).z - .0102) * (w if (v == 0) == (sx > 0) or True else 1 - w)))
            g = (lambda u, w, e=e: e(u, w)) if v == 0 else (lambda u, w, e=e: e(1 - u, w))
            grid(k, g, 22, 1, s['pages'], sharp=0)
        g = lambda u, w, f=f: (lambda p: V((p.x + sx * .0002, p.y, .010 + (p.z - .0102) * w)))(f(1 if sx > 0 else 0, u if sx > 0 else 1 - u))
        grid(k, g, 1, 1, s['pages'])
    # A ribbon, and the pen of somebody who left in a hurry.
    p = smooth([V((.004, D / 2 - .004, .030)), V((.006, .040, .0200)), V((.004, -.040, .0190)), V((.008, -D / 2, .022)), V((.014, -D / 2 - .022, .006)), V((.024, -D / 2 - .040, .003))], 5)
    k.ribbon(p, [V((0, -.2, 1))] * len(p), .011, .0014, mat=s['crimson'])
    m = T(-.070, -.114, .0070) @ R(-7, 'Z')
    k.cyl(.0064, .090, bevel=.001, seg=16, m=m, axis='X', mat=s['lacquer'])
    k.cyl(.0070, .006, bevel=.001, seg=16, m=m @ T(-.020, 0, 0), axis='X', mat=s['pure'])
    k.lathe([(.0060, 0), (.0040, .016), (.0012, .030), (0, .032)], 14, m=m @ T(-.045, 0, 0) @ R(-90, 'Y'), mat=s['pure'])


def champagne(k, s):
    """Older than the war, and in a much better mood."""
    r = .060
    k.lathe([(0, .012), (r * .60, .006), (r * .86, 0), (r, .008), (r, .150), (r * .96, .176), (r * .74, .212), (r * .44, .244), (r * .33, .268), (r * .31, .316), (r * .36, .320), (r * .36, .330), (0, .330)], 40, mat=s['greenglass'])
    wrap(k, r + .0010, .042, .138, -58, 78, s['p_bottle'], None, 26)
    # Foil over neck and cork, with a wire basket.
    k.lathe([(r * .90, .190), (r * .765, .211), (r * .475, .243), (r * .365, .268), (r * .345, .312), (r * .44, .318), (r * .47, .330), (r * .46, .344), (r * .50, .352), (r * .46, .366), (r * .30, .374), (0, .376)], 34, cap=False, mat=s['goldfoil'])
    k.lathe([(r * .735, .2165), (r * .75, .2175), (r * .575, .2345), (r * .560, .2355)], 34, cap=False, mat=s['p_neck'])
    k.torus(r * .46, .0020, 26, 6, m=T(0, 0, .322), mat=s['bare'])
    k.lathe([(0, .3755), (r * .26, .3750), (r * .24, .3775), (0, .3780)], 22, mat=s['crimson'])


def gold_bar(k, s):
    """You can't eat it, burn it or shoot it. Everybody wants it anyway."""
    for m in (T(.012, .044, 0) @ R(5, 'Z'),):
        ingot(k, s, m, None)
    ingot(k, s, T(-.014, -.030, .0005) @ R(-4, 'Z'), 'CRESTA')
    ingot(k, s, T(.016, .012, .0535) @ R(9, 'Z'), '999.9')


def ingot(k, s, m, t):
    L, w, h = .220, .078, .052
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        q = .76 if v.co.z > 0 else 1.0
        v.co = V((v.co.x * (L - (.022 if v.co.z > 0 else 0)), v.co.y * w * q, (v.co.z + .5) * h))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=.0050, segments=3, profile=.5, affect='EDGES', clamp_overlap=True)
    k.add(bm, m=m, mat=s['pure'])
    # Sunk into the top, and stamped into the long side.
    top = m @ T(0, 0, h)
    k.prism([(-.082, -.0195), (.082, -.0195), (.082, .0195), (-.082, .0195)], .0010, .0004, 1, m=top @ T(0, 0, .0001), axis='Z', mat=s['pure2'])
    if t:
        lean = m @ T(0, -w / 2 * .88, h / 2) @ R(-math.degrees(math.atan2(w * .12, h)), 'X')
        letters(k, t, .030, lean @ V((0, -.0004, .0002)), lean.to_3x3() @ V((1, 0, 0)), lean.to_3x3() @ V((0, 0, 1)), s['stamp'])
        letters(k, t, .022, top @ V((0, 0, .0009)), m.to_3x3() @ V((1, 0, 0)), m.to_3x3() @ V((0, 1, 0)), s['stamp'])


def ledger(k, s):
    """Who stayed, who paid, and who left by the kitchen. Half of Cresta would like it burnt."""
    W, H, D = .186, .300, .054
    m = T(0, 0, .004) @ R(0, 'Z')
    k.box((W - .010, D - .012, H - .014), .002, 1, m=m @ T(.004, 0, H / 2), mat=s['pages'])
    for y in (-1, 1):
        k.box((W, .0080, H), .003, 2, m=m @ T(0, y * (D / 2 - .003), H / 2), mat=s['blackbook'])
    k.box((.012, D - .002, H), .005, 3, m=m @ T(-W / 2 + .003, 0, H / 2), mat=s['blackbook'])
    f = -D / 2 - .0012
    for x in (-1, 1):
        for z in (0, 1):
            c = m @ T(x * (W / 2 - .018), f - .0002, H * z + (.018 if z == 0 else -.018))
            q = 2 * z - 1
            k.prism([(x * .0200, q * .0200), (x * .0200, q * -.0200), (x * -.0200, q * .0200)][::x * q], .0046, .0010, 2, m=c, axis='Y', mat=s['oldbrass'])
    # A frame in gold, and what it says.
    for x in (-1, 1):
        k.box((.0022, .0012, H * .72), 0, 1, m=m @ T(x * W * .36, f - .0002, H / 2), mat=s['gilt'])
    for z in (-1, 1):
        k.box((W * .73, .0012, .0022), 0, 1, m=m @ T(0, f - .0002, H / 2 + z * H * .36), mat=s['gilt'])
    up, right = V((0, 0, 1)), V((1, 0, 0))
    letters(k, 'LEDGER', .0330, m @ V((0, f - .0010, H * .74)), right, up, s['gilt'], font='LiberationSerif-Bold')
    letters(k, 'NOTHING TO', .0175, m @ V((0, f - .0010, H * .30)), right, up, s['gilt'], font='LiberationSerif-Bold')
    letters(k, 'SEE HERE', .0175, m @ V((0, f - .0010, H * .23)), right, up, s['gilt'], font='LiberationSerif-Bold')
    # A strap with a lock.
    k.box((W + .006, D + .008, .026), .003, 2, m=m @ T(.004, 0, H * .52), mat=s['redhide'])
    q = m @ T(.026, -D / 2 - .0070, H * .52)
    k.box((.050, .012, .056), .005, 3, m=q, mat=s['oldbrass'])
    k.cyl(.0070, .0020, bevel=0, seg=16, m=q @ T(0, -.0062, .006), axis='Y', mat=s['dark'])
    k.box((.0060, .0020, .018), 0, 1, m=q @ T(0, -.0062, -.006), mat=s['dark'])
    k.ribbon(smooth([m @ V((.030, .004, .004)), m @ V((.034, -.020, .000)), m @ V((.040, -.050, .001)), m @ V((.052, -.080, .003))], 4), [V((0, 0, 1))] * 13, .012, .0012, mat=s['crimson'])


# ---------------------------------------------------------------- how each is looked at

# name: (function, cells wide, cells high, turned to the right, seen from above, both in degrees)
THINGS = {
    'seed_tin': (seed_tin, 1, 1, -14, 26), 'radio_valve': (radio_valve, 1, 1, -12, 18), 'cable_clamp': (cable_clamp, 1, 1, -28, 22),
    'copper_coil': (copper_coil, 1, 1, -24, 18), 'field_dressing': (field_dressing, 1, 1, -16, 24), 'lamp_oil': (lamp_oil, 1, 2, -24, 16),
    'polymer_plates': (polymer_plates, 2, 2, -30, 30), 'arc_alloy_cell': (arc_alloy_cell, 1, 1, -20, 20), 'servo_pair': (servo_pair, 1, 1, -16, 24),
    'antibiotics': (antibiotics, 1, 1, -10, 24), 'survey_map': (survey_map, 2, 1, -10, 52), 'silver_set': (silver_set, 2, 1, -10, 50),
    'ion_battery': (ion_battery, 1, 2, -26, 18), 'suppressor_baffle': (suppressor_baffle, 2, 1, -28, 18), 'isotope_vial': (isotope_vial, 1, 1, -10, 16),
    'optic_prism': (optic_prism, 2, 1, 0, 30), 'firefly_fuel_cell': (firefly_fuel_cell, 1, 2, -10, 14), 'gate_plans': (gate_plans, 1, 2, -12, 12),
    'warden_eye': (warden_eye, 1, 1, -26, 14), 'gold_chronograph': (gold_chronograph, 1, 1, -12, 18), 'orbital_blackbox': (orbital_blackbox, 1, 2, -24, 14),
    'line_drawings': (line_drawings, 2, 1, -10, 20), 'leaper_gyro_core': (leaper_gyro_core, 2, 2, -20, 16), 'bastion_reactor': (bastion_reactor, 2, 2, -22, 18),
    'guest_soap': (guest_soap, 1, 1, -12, 22), 'room_key': (room_key, 1, 1, -8, 16), 'bathrobe': (bathrobe, 2, 2, -16, 34), 'hotel_bell': (hotel_bell, 1, 1, -14, 22),
    'guest_book': (guest_book, 2, 1, -10, 46), 'champagne': (champagne, 1, 2, -10, 10), 'gold_bar': (gold_bar, 2, 1, -26, 24), 'ledger': (ledger, 1, 2, -22, 14)
}


# ---------------------------------------------------------------- the photographer

def light(sc):
    """Everything hangs on the camera, so that all things are lit alike. For something one metre large."""
    w = bpy.data.worlds.new('w')
    sc.world = w
    n = Nodes.__new__(Nodes)
    w.use_nodes = True
    n.t = w.node_tree
    n.t.nodes.clear()
    d = n.new('NewGeometry').outputs['Incoming']
    z = n.new('SeparateXYZ', Vector=d).outputs[2]
    c = n.mix(n.ramp(z, -.2, -1.0), (.04, .042, .05), (.45, .50, .56))
    # Metal sees more: a dark floor, a bright horizon, and a sky that fades upwards.
    sky = n.mix(n.ramp(z, -.05, -.85), (1.05, 1.10, 1.18), (.26, .30, .36))
    sky = n.mix(n.ramp(z, .02, -.03), n.mix(n.ramp(z, .02, .8), (.17, .14, .12), (.05, .045, .04)), sky)
    c = n.mix(n.new('LightPath').outputs['Is Glossy Ray'], c, sky)
    b = n.new('Background', Color=c, Strength=.75)
    o = n.new('OutputWorld')
    n.link(o.inputs[0], b.outputs[0])
    rig = bpy.data.objects.new('rig', None)
    sc.collection.objects.link(rig)

    def area(at, size, power, color, long=1.0):
        L = bpy.data.lights.new('l', 'AREA')
        L.shape, L.size, L.size_y, L.energy, L.color = 'RECTANGLE', size, size * long, power, color
        ob = bpy.data.objects.new('l', L)
        sc.collection.objects.link(ob)
        ob.parent = rig
        ob.location = at
        ob.rotation_euler = (-V(at)).to_track_quat('-Z', 'Y').to_euler()
    # In the camera's axes: x right, y up, z towards the one who looks.
    area((-1.7, 1.9, 1.7), 1.3, 150, (1.0, .93, .84))
    area((2.3, .4, 1.6), 1.6, 34, (.78, .88, 1.0), 1.6)
    area((1.5, 1.6, -2.1), 1.0, 190, (.80, .90, 1.0), 1.5)
    area((-2.2, .2, -1.4), .9, 90, (1.0, .80, .62), 1.8)
    area((0, 2.6, -.3), 1.6, 60, (1, 1, 1), .6)
    return rig


def points(obs):
    out = []
    for ob in obs:
        a = np.zeros(len(ob.data.vertices) * 3, np.float32)
        ob.data.vertices.foreach_get('co', a)
        out.append(a.reshape(-1, 3))
    return np.concatenate(out)


def aim(sc, rig, pts, turn, above, w, h, room=.90):
    """Puts the camera where the thing fills its tile."""
    a, b = math.radians(turn), math.radians(above)
    look = np.array([math.sin(a) * math.cos(b), math.cos(a) * math.cos(b), -math.sin(b)])
    right = np.array([math.cos(a), -math.sin(a), 0])
    up = np.cross(right, look)
    half = math.tan(math.radians(10))
    ta, tb = (half, half * h / w) if w >= h else (half * w / h, half)
    c, D = (pts.min(0) + pts.max(0)) / 2, 1.5
    for _ in range(12):
        q = pts - c
        depth = D + q @ look
        x, y = (q @ right) / depth / ta, (q @ up) / depth / tb
        c = c + right * (x.min() + x.max()) / 2 * ta * D + up * (y.min() + y.max()) / 2 * tb * D
        D *= max((x.max() - x.min()) / 2, (y.max() - y.min()) / 2) / room
    cam = sc.camera
    M = Matrix((right, up, -look)).transposed().to_4x4()
    M.translation = V(c - look * D)
    cam.matrix_world = M
    cam.data.sensor_fit = 'HORIZONTAL' if w >= h else 'VERTICAL'
    cam.data.angle = math.radians(20)
    size = np.linalg.norm(pts.max(0) - pts.min(0)) * .62
    rig.matrix_world = Matrix.Translation(V(c)) @ M.to_3x3().to_4x4() @ Matrix.Scale(size, 4)
    for l in rig.children:
        l.data['e'] = l.data.get('e', l.data.energy)
        l.data.energy = l.data['e'] * size * size


def shoot(sc, path, w, h, samples):
    sc.cycles.samples = samples
    r = sc.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100
    r.image_settings.file_format = 'OPEN_EXR'
    r.image_settings.color_mode = 'RGBA'
    r.image_settings.color_depth = '32'
    r.filepath = path
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path)
    a = np.zeros(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    os.remove(path)
    return a.reshape(h, w, 4)[::-1].copy()


def develop(a, shade, exposure=.86):
    """From light to a picture: a glow round what shines, then colours that stay colours."""
    from scipy.ndimage import gaussian_filter
    h, w = a.shape[:2]
    rgb, al = a[..., :3] * exposure, np.clip(a[..., 3], 0, 1)
    hot = np.clip(rgb - 1.1, 0, 6)
    e = max(w, h)
    halo = sum(np.stack([gaussian_filter(hot[..., i], e * q) for i in range(3)], 2) * k for q, k in ((.010, .30), (.035, .22), (.09, .12)))
    rgb = rgb + halo
    # Khronos PBR Neutral.
    x = rgb.min(2, keepdims=True)
    rgb = rgb - np.where(x < .08, x - 6.25 * x * x, .04)
    peak = rgb.max(2, keepdims=True)
    start, desat = .8 - .04, .15
    d = 1 - start
    new = 1 - d * d / (peak + d - start)
    s = np.where(peak < start, 1, new / np.maximum(peak, 1e-6))
    g = np.where(peak < start, 0, 1 - 1 / (desat * (peak - new) + 1))
    rgb = rgb * s * (1 - g) + np.where(peak < start, 0, new) * g
    # Light round a lamp has to be seen in front of nothing as well.
    al2 = np.clip(np.maximum(al, np.clip(halo.max(2) * .9, 0, .75)), 0, 1)
    col = np.clip(rgb / np.maximum(al2, 1e-3)[..., None], 0, 1)
    if shade is not None:
        y, x = np.mgrid[0:h, 0:w]
        edge = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y)) / (min(w, h) * .10)
        sh = np.clip(shade, 0, 1) * .62 * np.clip(edge, 0, 1)
        total = al2 + sh * (1 - al2)
        col = col * (al2 / np.maximum(total, 1e-3))[..., None]
        al2 = total
    col = np.where(col <= .0031308, col * 12.92, 1.055 * np.maximum(col, 1e-9) ** (1 / 2.4) - .055)
    return (np.dstack([col, al2]).clip(0, 1) * 255 + .5).astype(np.uint8)


def main():
    from PIL import Image
    fonts, out = sys.argv[1:3]
    if fonts == 'atlas':
        root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
        os.makedirs(f'{root}/public/assets/finds', exist_ok=True)
        return atlas(out, f'{root}/public/assets/finds/finds.webp', f'{root}/src/ui/finds.json')
    names = sys.argv[3:] or list(THINGS)
    draft = bool(os.environ.get('DRAFT'))
    cell, samples = (150, 24) if draft else (int(os.environ.get('CELL', 256)), int(os.environ.get('N', 128)))
    os.makedirs(f'{out}/paper', exist_ok=True)
    sc = bl.reset()
    sc.view_settings.view_transform = 'Standard'
    sc.render.film_transparent = True
    sc.cycles.film_transparent_glass = True
    sc.cycles.film_transparent_roughness = .3
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = .02
    sc.cycles.max_bounces, sc.cycles.transmission_bounces, sc.cycles.transparent_max_bounces = 12, 12, 16
    sc.cycles.caustics_refractive = sc.cycles.caustics_reflective = True
    paper = finds_paper.draw_all(fonts, f'{out}/paper')
    s = surfaces(paper)
    s['hazard2'] = paint('hazard2', '#f0a81c', .42, 0, chips=.35, under='#4b4a47', edge=.0020, bevel=.0010, scale=18, stripes=('#1f1f20', .034, (.8, 0, .6)), grime=.3, grime_dist=.02)
    s['p_plans2'] = paint('p_plans2', '#1d4f95', .7, 0, chips=0, bevel=0, vary=.2, grime=.4, scale=20)
    s['sleeve'] = paint('sleeve', '#fbf3d8', .7, 0, chips=0, bevel=0, vary=.06, grime=.2, scale=20)
    s['foam'] = paint('foam', '#e8f6ff', .06, 0, chips=0, bevel=0, vary=.04, grime=.25, grime_color='#7fb8d8', grime_dist=.01, scale=10)
    s['gilt'] = paint('gilt', '#ffc23a', .34, .55, chips=0, bevel=0, vary=.1, grime=0, scale=30)
    s['p_neck'] = paint('p_neck', '#7a1e22', .5, 0, chips=0, bevel=0, vary=.1, grime=.3, scale=20)
    s['stamp'] = paint('stamp', '#7a3f04', .5, .4, chips=0, bevel=0, vary=.1, grime=0, scale=20)
    s['pure2'] = paint('pure2', '#e89a1c', .42, 1.0, chips=0, bevel=0, vary=.2, grime=0, scale=60)
    rig = light(sc)
    bl.camera(sc, (0, -2, 1), (0, 0, 0))
    floor = bpy.data.objects.new('floor', bpy.data.meshes.new('floor'))
    floor.data.from_pydata([(-4, -4, 0), (4, -4, 0), (4, 4, 0), (-4, 4, 0)], [], [(0, 1, 2, 3)])
    sc.collection.objects.link(floor)
    floor.is_shadow_catcher = True
    done = {}
    for name in names:
        f, w, h, turn, above = THINGS[name]
        k = Kit()
        k.node = name
        f(k, s)
        pts = points(k.parts)
        floor.location.z = float(pts[:, 2].min()) - .0004
        aim(sc, rig, pts, turn, above, w, h)
        floor.hide_render = True
        a = shoot(sc, f'{out}/t.exr', w * cell, h * cell, samples)
        shade = None
        if not draft:
            floor.hide_render = False
            for ob in k.parts:
                ob.visible_camera = False
            shade = shoot(sc, f'{out}/t.exr', w * cell, h * cell, samples // 3)[..., 3]
        im = Image.fromarray(develop(a, shade))
        im.save(f'{out}/{name}.png')
        done[name] = im
        print(name, sum(len(p.vertices) - 2 for ob in k.parts for p in ob.data.polygons), 'triangles', flush=True)
        for ob in k.parts:
            me = ob.data
            bpy.data.objects.remove(ob)
            bpy.data.meshes.remove(me)
    if os.environ.get('SHEET') or draft:
        sheet(done, f'{out}/sheet.jpg', cell, int(os.environ.get('SHEET') or 8))


def atlas(out, picture, places, cell=256, cols=8, rows=8):
    """Everything in one picture, and where each thing lies in it: column, row, cells wide, cells high."""
    from PIL import Image
    im, use, spots = Image.new('RGBA', (cols * cell, rows * cell)), set(), {}
    for n in sorted(THINGS, key=lambda n: (-THINGS[n][1] * THINGS[n][2], -THINGS[n][2], list(THINGS).index(n))):
        w, h = THINGS[n][1:3]
        x, y = next((x, y) for y in range(rows - h + 1) for x in range(cols - w + 1)
                    if not any((x + i, y + j) in use for i in range(w) for j in range(h)))
        use |= {(x + i, y + j) for i in range(w) for j in range(h)}
        t = Image.open(f'{out}/{n}.png')
        im.paste(t if t.size == (w * cell, h * cell) else t.resize((w * cell, h * cell), Image.LANCZOS), (x * cell, y * cell))
        spots[n] = [x, y, w, h]
    im.save(picture, quality=82, alpha_quality=88, method=6)
    lines = ',\n'.join(f'    "{n}": {json.dumps(spots[n])}' for n in THINGS)
    with open(places, 'w') as f:
        f.write(f'{{\n  "cols": {cols},\n  "rows": {rows},\n  "at": {{\n{lines}\n  }}\n}}\n')
    print(picture, os.path.getsize(picture) // 1024, 'KB')


def sheet(done, path, cell, cols=8):
    """All of them on tiles as dark as those of the game."""
    from PIL import Image
    use, spots, rows = [], {}, 0
    for n, im in done.items():
        w, h = im.width // cell, im.height // cell
        y = 0
        while n not in spots:
            while len(use) < y + h:
                use.append([False] * cols)
            for x in range(cols - w + 1):
                if not any(use[y + j][x + i] for i in range(w) for j in range(h)):
                    spots[n] = (x, y)
                    for i in range(w):
                        for j in range(h):
                            use[y + j][x + i] = True
                    break
            y += 1
    rows = len(use)
    g = 6
    out = Image.new('RGB', (cols * (cell + g), rows * (cell + g)), (14, 18, 22))
    for n, im in done.items():
        x, y = spots[n]
        t = Image.new('RGBA', (im.width + g * (im.width // cell - 1), im.height + g * (im.height // cell - 1)), (44, 54, 62, 255))
        t.alpha_composite(im, ((t.width - im.width) // 2, (t.height - im.height) // 2))
        out.paste(t.convert('RGB'), (x * (cell + g), y * (cell + g)))
    out.save(path, quality=90)


if __name__ == '__main__':
    main()
