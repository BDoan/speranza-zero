"""Helmets, vests and backpacks of Last Lift Out, modelled on the lifter's body.

    python -I gear.py <ara3d-data assets> <quaternius folder> <out folder> [piece …]
    RAW=1 python -I gear.py …      only pictures of the plain models

Writes <out>/worn.raw.glb: a node for every piece, bound to the bones of the people, all in one atlas.
`src/entities/worn.ts` says which nodes an item is made of and what it hides.

Rules for a piece. It sits on the bald lifter with a centimetre of room. Helmets move with the head and packs
with the upper back; vests bend with the cloth beneath them. The right shoulder stays flat, because the rifle
rests there. A pack brings its own straps and goes over any vest; behind the vest is where the pack hides it.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image

import bl
from body import top_weights
from gltf_out import Out, geometry
from gunparts import letters
from guns import R, T, wood
from kit import SURFACES, bake, cloth, drop_hidden, glow, join, lens, pack_maps, paint, rays_from, surface_tree, unwrap
from people import Figure, read

ARMS = ('upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')
UP = Vector((0, 0, 1))


def S(x, y, z):
    return Matrix.Diagonal((x, y, z, 1))


# Turns a drawing so that it faces the rear: x to the right of whoever stands behind, y up, z out.
REAR = Matrix(((-1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def frame(p, n, up=UP):
    """A place on a surface: +Z points out of it, +Y as far up as it can."""
    n = Vector(n).normalized()
    y = Vector(up) - n * n.dot(up)
    if y.length < 1e-3:
        y = Vector((0, -1, 0)) - n * -n.y
    y.normalize()
    return Matrix.Translation(p) @ Matrix((y.cross(n), y, n)).transposed().to_4x4()


def on(ball, az, el, out=0.0):
    """A place on a ball (the matrix that turns the unit ball into it). az runs from the front to the figure's left."""
    a, e = math.radians(az), math.radians(el)
    d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    n = (ball.to_3x3().inverted().transposed() @ d).normalized()
    return frame(ball @ d + n * out, n)


def turned(m, prof, az, z, out=0.0):
    """A place on a turned shape with this (radius, height) outline."""
    zs, rs = [q[1] for q in prof], [q[0] for q in prof]
    if zs[0] > zs[-1]:
        zs, rs = zs[::-1], rs[::-1]
    r = lambda h: float(np.interp(h, zs, rs))
    a = math.radians(az)
    d = Vector((math.sin(a), -math.cos(a), 0))
    n = d - UP * ((r(z + .004) - r(z - .004)) / .008)
    return m @ frame(d * r(z) + UP * z + n.normalized() * out, n)


def circle(m, n, r=1.0, z=0.0, a0=0, a1=360):
    """Points on a circle, or on part of one, from the front towards the left."""
    full = a1 - a0 >= 360
    return [m @ Vector((math.sin(t) * r, -math.cos(t) * r, z)) for t in (math.radians(a0 + (a1 - a0) * i / (n if full else n - 1)) for i in range(n))]


def path(pts, n):
    """A round path through the given points."""
    pts, out = [Vector(p) for p in pts], []
    for i in range(len(pts) - 1):
        a, b, c, d = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for j in range(n):
            t = j / n
            out.append((b * 2 + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) * .5)
    return out + [pts[-1]]


class Fit:
    """The clothed lifter, and ways to lay things on the body."""

    def __init__(self, root, quat):
        fig = self.fig = Figure(root, quat)
        t = fig.tex + 'outfit_male_casualsuit05_'
        coat = cloth('coat', '#5f8288', tex=t + 'dye.jpg', gain=1.15, gamma=1.3, normal=t + 'normal.jpg', fold=.35, grime=.4)
        legs = cloth('legs', '#6d6656', tex=t + 'dye.jpg', gain=.95, gamma=1.6, normal=t + 'normal.jpg', grime=.5)
        fig.wear('outfits', 'male_casualsuit05', [coat, legs], lambda c, uv: 1 if uv[0] < .60 and uv[1] < .43 else 0)
        fig.wear('shoes', 'shoes02', [cloth('shoes', '#c9b49a', .7, tex=fig.tex + 'outfit_shoes02.jpg', keep_color=True)], lambda c, uv: 0)
        fig.bare([cloth('gloves', '#3b342c', .72, fold=.3), cloth('head', '#8d7f70', .9, fold=.1)],
                 lambda c, b: 1 if b in ('Head', 'neck_01', 'spine_03', 'clavicle_l', 'clavicle_r') else 0, push=.0025)
        self.k, self.at = fig.kit, fig.at
        self.body = list(fig.kit.parts)
        for ob in self.body:
            ob['node'] = 'body'
        eye = fig.metres(np.array([fig.h.bone('eye.L')[0]]))[0]
        self.H = T(0, fig.at('Head').y - .015, float(eye[1]) + .012)
        self.whole = surface_tree(self.body)
        self.sleeves = self._share('sleeves', all)
        self.still = self._share('trunk', lambda q: not any(q))
        self.trunk = surface_tree([self.still])
        # Without the folds under the arms as well: every movement opens them.
        pits = [fig.at(f'upperarm_{x}') - UP * .06 for x in 'lr']
        self.firm = self._share('firm', lambda q: not any(q), lambda c: min((c - q).length for q in pits) > .17)
        self._girth()

    def _share(self, name, take, near=lambda c: True):
        """The faces of the body for which take(which corners move with the arms) and near(middle) are true."""
        arms = {i for i, n in enumerate(self.fig.skel.names) if n.startswith(ARMS)}
        vs, fs = [], []
        for ob in self.body:
            j = np.zeros(len(ob.data.vertices) * 4, np.float32)
            ob.data.attributes['jo'].data.foreach_get('color', j)
            j = j.reshape(-1, 4)[:, 0].round().astype(int)
            o = len(vs)
            vs += [v.co.copy() for v in ob.data.vertices]
            fs += [[o + i for i in p.vertices] for p in ob.data.polygons if take([int(j[i]) in arms for i in p.vertices]) and near(p.center)]
        me = bpy.data.meshes.new(name)
        me.from_pydata(vs, [], fs)
        return bpy.data.objects.new(name, me)

    # ---- the trunk as a round shape without folds, for things that are stiffer than cloth
    AXIS = -.02
    LOW, HIGH, STEP, TURN = .86, 1.50, .01, 6

    def _girth(self):
        zs = np.arange(self.LOW, self.HIGH + .001, self.STEP)
        az = np.arange(0, 360, self.TURN)
        g = np.full((len(zs), len(az)), np.nan)
        for i, z in enumerate(zs):
            for j, a in enumerate(az):
                d = Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0))
                o = Vector((0, self.AXIS, z))
                p, n, _, _ = self.trunk.ray_cast(o + d * .8, -d, .8)
                if p is not None and n.dot(d) > .05:
                    g[i, j] = (p - o).length
        # Armholes: the last width below them, a little narrower with every centimetre.
        for i in range(len(zs)):
            for j in range(len(az)):
                if np.isnan(g[i, j]):
                    g[i, j] = g[i - 1, j] - .0012 if i else .17
        wide = g.copy()
        for _ in range(2):
            r = np.stack([np.roll(wide, s, 1) for s in (-1, 0, 1)]).max(0)
            wide = np.maximum(r, np.stack([r[np.clip(np.arange(len(zs)) + s, 0, len(zs) - 1)] for s in (-1, 0, 1)]).max(0) - .002)
            for _ in range(3):
                wide = (np.roll(wide, 1, 1) + wide * 2 + np.roll(wide, -1, 1)) / 4
                wide = (wide[np.clip(np.arange(len(zs)) - 1, 0, None)] + wide * 2 + wide[np.clip(np.arange(len(zs)) + 1, None, len(zs) - 1)]) / 4
        self.girth = np.maximum(wide, g)
        for _ in range(2):
            self.girth = (np.roll(self.girth, 1, 1) + self.girth * 2 + np.roll(self.girth, -1, 1)) / 4

    def _r(self, a, z):
        a = (a % 360) / self.TURN
        z = min(max((z - self.LOW) / self.STEP, 0), len(self.girth) - 1.001)
        i, j = int(z), int(a)
        n = self.girth.shape[1]
        u, v = a - j, z - i
        g = self.girth
        return ((g[i, j % n] * (1 - u) + g[i, (j + 1) % n] * u) * (1 - v) + (g[i + 1, j % n] * (1 - u) + g[i + 1, (j + 1) % n] * u) * v)

    def chest(self, a, z):
        """The smoothed trunk at azimuth a (0 = front, 90 = the figure's left) and height z: place and way out."""
        def p(a, z):
            r = self._r(a, z)
            return Vector((math.sin(math.radians(a)) * r, self.AXIS - math.cos(math.radians(a)) * r, z))
        u, v = p(a + 4, z) - p(a - 4, z), p(a, z + .02) - p(a, z - .02)
        return p(a, z), u.cross(v).normalized()

    def stick(self, a, z, out=0.0, tilt=0, level=.35):
        """A frame on the trunk: +Z outward, +Y up. level: how much of the slope it follows."""
        p, q = self.chest(a, z)
        return frame(p + q * out, (q.x, q.y, q.z * level)) @ R(tilt, 'Z')

    # ---- the cloth itself, folds and all
    def ray(self, o, d, tree=None):
        p, n, _, _ = (tree or self.trunk).ray_cast(Vector(o), Vector(d).normalized(), 3)
        return (p, n) if p is not None else (Vector(o) + Vector(d) * .5, -Vector(d))

    def around(self, a, z, axis=(0, 0), r=.9):
        d = Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0))
        return self.ray(Vector((axis[0], axis[1], z)) + d * r, -d)

    @staticmethod
    def smooth(pts, times=2):
        for _ in range(times):
            pts = [pts[0]] + [(a + b * 2 + c) / 4 for a, b, c in zip(pts, pts[1:], pts[2:])] + [pts[-1]]
        return pts

    def belt(self, at, width, thick, mat, lift=.004, n=44, **k):
        """A closed strap round the trunk; at(azimuth) gives its height."""
        q = [self.chest(a, at(a)) for a in np.arange(0, 360, 360 / n)]
        return self.k.ribbon([p for p, _ in q], [Vector((d.x, d.y, d.z * .3)) for _, d in q], width, thick, closed=True, lift=lift, mat=mat, **k)

    def loop(self, z, width, thick, mat, axis, r, n=18, slope=0.0, **k):
        """A closed strap round a leg."""
        q = [self.around(a, z + slope * math.cos(math.radians(a)), axis, r) for a in np.arange(0, 360, 360 / n)]
        ps = [p for p, _ in q]
        ps = self.smooth(ps + ps + ps, 2)[n:2 * n]
        return self.k.ribbon(ps, [Vector((p.x - axis[0], p.y - axis[1], 0)) for p in ps], width, thick, closed=True, lift=.002, mat=mat, **k)

    def over(self, front, back, f0, f1, width, thick, mat, lift=.004, zc=1.33, yc=.02, n=22, tree=None, **k):
        """A strap over a shoulder, from x = front to x = back. 0 degrees = chest height in front, 90 = up, 180 = back."""
        ps, ns = [], []
        for i in range(n + 1):
            t = i / n
            a = math.radians(f0 + (f1 - f0) * t)
            d = Vector((0, -math.cos(a), math.sin(a)))
            p, q = self.ray(Vector((front + (back - front) * t, yc, zc)) + d * .8, -d, tree)
            ps.append(p)
            ns.append(Vector(q))
        ps, ns = self.smooth(ps, 4), self.smooth(ns, 4)
        self.k.ribbon(ps, ns, width, thick, lift=lift, mat=mat, **k)
        return ps, ns

    def panel(self, at, nu, nv, thick, mat, lift=.004, bulge=None, back=False, m=None, **k):
        """A sheet laid over something. at(u, v), both from 0 to 1, gives a place and which way is out.

        bulge(u, v) is added to its thickness. The side that nobody sees stays open unless `back` is set."""
        bm = bmesh.new()
        top, low = [], []
        for i in range(nu + 1):
            a, b = [], []
            for j in range(nv + 1):
                p, q = at(i / nu, j / nv)
                a.append(bm.verts.new(p + q * (lift + thick + (bulge(i / nu, j / nv) if bulge else 0))))
                b.append(bm.verts.new(p + q * lift))
            top.append(a)
            low.append(b)
        p, q = at(.5, .5)
        d = (at(.5 + .5 / nu, .5)[0] - p).cross(at(.5, .5 + .5 / nv)[0] - p).dot(q) > 0
        face = lambda *v: bm.faces.new(v if d else v[::-1])
        for i in range(nu):
            for j in range(nv):
                face(top[i][j], top[i + 1][j], top[i + 1][j + 1], top[i][j + 1])
                if back:
                    face(low[i][j + 1], low[i + 1][j + 1], low[i + 1][j], low[i][j])
        for i in range(nu):
            face(low[i][0], low[i + 1][0], top[i + 1][0], top[i][0])
            face(top[i][nv], top[i + 1][nv], low[i + 1][nv], low[i][nv])
        for j in range(nv):
            face(low[0][j + 1], low[0][j], top[0][j], top[0][j + 1])
            face(top[nu][j + 1], top[nu][j], low[nu][j], low[nu][j + 1])
        return self.k.add(bm, mat=mat, m=m, **k)

    def plate(self, a0, a1, z0, z1, thick, mat, nu=10, nv=6, lift=.006, cut=None, **k):
        """A stiff sheet over the trunk between two azimuths and two heights. cut(u, v) may move u and v."""
        def at(u, v):
            if cut:
                u, v = cut(u, v)
            return self.chest(a0 + (a1 - a0) * u, z0 + (z1 - z0) * v)
        return self.panel(at, nu, nv, thick, mat, lift, **k)


def surfaces():
    fine = dict(grime=.5, grime_dist=.05)
    s = {
        # What the owner's dyes colour: masks are jacket, pack, headwear.
        'hat': paint('hat', '#d9d3c5', .42, chips=.45, under='#4b4a47', under_metal=.1, under_rough=.7, edge=.004, grime=.5, bevel=.003, scale=9, mask=(0, 0, 1)),
        'hatcloth': cloth('hatcloth', '#c9c2b6', .95, fold=.7, weave=.4, mask=(0, 0, 1), grime=.4),
        'pack': cloth('pack', '#c8c0b0', .9, fold=.55, weave=.4, mask=(0, 1, 0), grime=.6, vary=.25),
        'packpaint': paint('packpaint', '#cfc8ba', .45, chips=.5, under='#4b4a47', edge=.004, grime=.5, bevel=.003, scale=9, mask=(0, 1, 0)),
        # Metals.
        'steel': paint('steel', '#8b8a86', .38, .95, chips=0, vary=.35, bevel=.002, scale=14, **fine),
        'dark': paint('dark', '#2a2b2c', .55, .25, chips=.35, under='#77736c', edge=.003, bevel=.002, scale=12, **fine),
        'black': paint('black', '#0e0e0f', .85, 0, chips=0, grime=.2, bevel=.001),
        'brass': paint('brass', '#c2974a', .30, .95, chips=0, vary=.35, bevel=.002, scale=14, grime=.7, grime_dist=.05, grime_color='#2f2413'),
        'copper': paint('copper', '#b8683c', .33, .95, chips=0, vary=.4, bevel=.002, scale=10, grime=.75, grime_dist=.06, grime_color='#355e52'),
        'iron': paint('iron', '#3d3b39', .62, .6, chips=.4, under='#8b8781', edge=.005, vary=.4, bevel=.003, scale=9, **fine),
        # Paint, enamel, rubber.
        'orange': paint('orange', '#d9641e', .5, 0, chips=.4, under='#8c8375', edge=.004, bevel=.003, scale=10, **fine),
        'red': paint('red', '#a8322a', .45, 0, chips=.45, under='#5a5650', edge=.004, bevel=.003, scale=10, **fine),
        'cream': paint('cream', '#e2d9c0', .42, 0, chips=.5, under='#5a5650', edge=.004, bevel=.003, scale=10, **fine),
        'enamel': paint('enamel', '#ece9df', .16, 0, chips=.28, under='#26231f', under_metal=.2, under_rough=.7, edge=.005, vary=.06, bevel=.005, scale=7, **fine),
        'green': paint('green', '#2f5547', .42, .05, chips=.45, under='#9a8c5e', edge=.004, bevel=.003, scale=9, **fine),
        'hazard': paint('hazard', '#e0911e', .5, 0, chips=.5, under='#35332f', edge=.004, bevel=.003, scale=10, stripes=('#1c1c1c', .034, (.72, 0, .72)), **fine),
        'rubber': paint('rubber', '#1f1f20', .84, 0, chips=.1, under='#4b4a47', under_metal=0, edge=.003, bevel=.002, scale=14, **fine),
        'sign': paint('sign', '#b3201c', .38, 0, chips=.35, under='#8f8d88', edge=.004, bevel=.003, scale=8, **fine),
        'white': paint('white', '#e9e6dc', .40, 0, chips=.35, under='#8f8d88', edge=.004, bevel=.003, scale=8, **fine),
        'tile': paint('tile', '#ece9df', .14, 0, chips=.22, under='#b9a58c', under_metal=0, under_rough=.8, edge=.003, vary=.05, bevel=.004, scale=7, grime=.35, grime_dist=.02),
        'tileblue': paint('tileblue', '#2f6fa8', .14, 0, chips=.22, under='#b9a58c', under_metal=0, under_rough=.8, edge=.003, vary=.10, bevel=.004, scale=7, grime=.35, grime_dist=.02),
        'grout': paint('grout', '#8f8a7d', .92, 0, chips=0, vary=.35, bevel=.002, scale=9, **fine),
        'duck': paint('duck', '#f3bd12', .32, 0, chips=.12, under='#fff0b0', under_metal=0, edge=.003, bevel=.004, scale=9, vary=.06, grime=.4, grime_dist=.03),
        'warden': paint('warden', '#c6cbc8', .42, 0, chips=.75, under='#3a3a38', under_metal=.6, under_rough=.55, edge=.0055, grime=.7, grime_dist=.05, bevel=.004,
                        scale=8, streak=.35, dust=.3, vary=.18),
        'site': paint('site', '#f2a81c', .36, 0, chips=.5, under='#f7dfa8', under_metal=0, under_rough=.7, edge=.0045, vary=.10, bevel=.003, scale=7, dust=.18, **fine),
        'paper': paint('paper', '#f4f0e2', .62, 0, chips=.10, under='#b9ab8c', under_metal=0, edge=.002, vary=.10, bevel=.0005, scale=14, grime=.25, grime_dist=.01),
        'print': paint('print', '#1a1816', .60, 0, chips=0, vary=.1, bevel=0, scale=30, grime=0),
        'tape': cloth('tape', '#9aa0a2', .5, weave=.5, vary=.2, grime=.5),
        'bakelite': paint('bakelite', '#4a2415', .24, 0, chips=.2, under='#8a5a34', under_metal=0, edge=.003, bevel=.002, scale=12, vary=.45, **fine),
        # Cloth, leather, rope, wood.
        'strap': cloth('strap', '#2d2a25', .85, weave=.8, vary=.3),
        'leather': cloth('leather', '#6b4325', .58, fold=.3, vary=.45, grime=.6),
        'tan': cloth('tan', '#9a6a3c', .62, fold=.3, vary=.4, grime=.6),
        'pouch': cloth('pouch', '#5a5444', .88, fold=.5, weave=.5, vary=.25),
        'felt': cloth('felt', '#8e2b24', .95, fold=.2, weave=.5),
        'rope': cloth('rope', '#e8782a', .85, weave=1.0, vary=.4, grime=.5),
        'roll': cloth('roll', '#7a7666', .95, fold=.9, weave=.5, vary=.3),
        'canvas': cloth('canvas', '#cfc3a6', .92, fold=.5, weave=.5, vary=.25, grime=.7),
        'feather': cloth('feather', '#f2c51f', .8, fold=.4, weave=.6, vary=.25, grime=.1),
        'wood': wood('wood', '#7a5230'),
        # Glass and light.
        'glass': lens('glass', '#10181a', .05),
        'lens': lens('lens', '#b5561b', .07),
        'lamp': glow('lamp', '#ffe2ad'),
        'screen': glow('screen', '#5fd8c4'),
        'visor': glow('visor', '#7ef09a', .5),
        'eye': glow('eye', '#eaf6ff'),
        'ember': glow('ember', '#ff7a2a'),
        'spark': glow('spark', '#6fb8ff'),
    }
    return s


# ---------------------------------------------------------------- helmets

PIECES = {}


def piece(bone=None):
    def keep(fn):
        PIECES[fn.__name__] = (fn, bone)
        return fn
    return keep


def stud(k, m, r, h, mat, seg=6):
    """A rivet or a bolt's head: few triangles, no underside."""
    k.lathe([(r, -h * .2), (r * .92, h * .8), (r * .7, h), (0, h)], seg, m=m, mat=mat)


def bit(k, size, m, mat):
    """A small block. Its edges are rounded in the picture, not in the shape."""
    k.box(size, 0, m=m, mat=mat)


def words(k, text, size, m, ball, out, mat, spacing=1.0):
    """A line of print on a dome (the matrix that turns the unit ball into it). m: a frame on it, x the way the line runs."""
    ob = letters(k, text, size, m.translation, m.col[0].to_3d(), m.col[1].to_3d(), mat, spacing=spacing)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    back = m.inverted()
    wide = max(abs((back @ v.co).x) for v in bm.verts)
    step = size * .3
    for i in range(-int(wide / step) - 1, int(wide / step) + 2):
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=m @ Vector((i * step, 0, 0)), plane_no=m.col[0].to_3d())
    flat = ball.inverted()
    for v in bm.verts:
        d = (flat @ v.co).normalized()
        v.co = ball @ d + (ball.to_3x3().inverted().transposed() @ d).normalized() * out
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()


def sticker(f, k, ball, az, el, w, h, mat, out=.0006, n=6):
    """A sheet of paper stuck onto a dome, with round corners cut off. Returns the frame it is printed in."""
    m = on(ball, az, el)
    flat = ball.inverted()

    def at(u, v):
        x, y = (u - .5) * w, (v - .5) * h
        # Its corners are cut off.
        r = min(w, h) * .22
        over = abs(x) - (w / 2 - r)
        if over > 0:
            y = max(-h / 2 + r - math.sqrt(max(0, r * r - over * over)), min(h / 2 - r + math.sqrt(max(0, r * r - over * over)), y))
        d = (flat @ (m @ Vector((x, y, 0)))).normalized()
        return ball @ d, (ball.to_3x3().inverted().transposed() @ d).normalized()
    f.panel(at, n, max(2, round(n * h / w)), out, mat, 0)
    return m


def chin(f, k, s, x=.105, z=.0, mat='strap'):
    for sx in (-1, 1):
        k.ribbon([f.H @ Vector(p) for p in ((x * sx, -.012, z), (.097 * sx, -.020, -.05), (.073 * sx, -.047, -.115), (.02 * sx, -.077, -.142))],
                 [Vector(q) for q in ((sx, 0, 0), (sx, 0, 0), (sx, -.5, -.3), (0, -.6, -1))], .014, .003, mat=s[mat])


@piece('Head')
def crag(f, k, s):
    """A climbing helmet with a lamp."""
    H = f.H
    dome = H @ T(0, .015, .040) @ R(8, 'X') @ S(.117, .139, .108)
    k.ball(1, 28, 10, m=dome, cut=(-12, 90), mat=s['hat'])
    k.ball(.965, 24, 4, m=dome, cut=(-13, 30), mat=s['dark'])
    k.tube(circle(dome, 36, .985, -.215), .0078, 7, closed=True, mat=s['dark'])
    for x in (-.42, 0, .42):
        ridge = []
        for i in range(13):
            a = math.radians(26 + 118 * i / 12)
            ridge.append(dome @ Vector((x * (1 - .25 * abs(math.cos(a))), -math.cos(a) * math.sqrt(1 - x * x), math.sin(a) * math.sqrt(1 - x * x))))
        k.tube(ridge, [.004 + .010 * math.sin(math.pi * i / 12) for i in range(13)], 7, flat=.7, mat=s['hat'])
    for sx in (-1, 1):
        for a in (52, 78, 104):
            r, x = math.radians(a), .68 * sx
            p = dome @ Vector((x, -math.cos(r) * math.sqrt(1 - x * x), math.sin(r) * math.sqrt(1 - x * x)))
            k.box((.015, .036, .006), .003, 1, m=frame(p, p - dome.translation, (0, 1, 0)), mat=s['dark'])
    chin(f, k, s, .110, .010)
    k.ribbon(band := circle(dome, 36, 1.0, .06), [p - H.translation for p in band], .017, .003, closed=True, mat=s['strap'])
    lamp = on(dome, 0, 14, .010)
    k.box((.064, .042, .024), .008, 2, m=lamp, mat=s['dark'])
    k.cyl(.0215, .016, seg=18, m=lamp @ T(0, 0, .015), mat=s['steel'])
    k.cyl(.0172, .004, seg=18, m=lamp @ T(0, 0, .0235), mat=s['lamp'])


@piece('Head')
def slag(f, k, s):
    """A welder's mask with a painted grin."""
    H = f.H
    cap = H @ T(0, .012, .014) @ S(.113, .136, .114)
    k.ball(1, 26, 8, m=cap, cut=(4, 90), mat=s['tan'])
    for a0 in (0, 90):
        ps = [on(cap, a0, 6 + 14 * i) for i in range(6)] + [on(cap, a0 + 180, 90 - 14 * i) for i in range(7)]
        k.ribbon([m.translation for m in ps], [m.col[2].to_3d() for m in ps], .026, .004, mat=s['steel'])
        k.bolts([ps[i].translation for i in (2, 4, 8, 10)], UP, .005, .005, 6, mat=s['dark'])
    k.ribbon(band := circle(cap, 32, .995, .10), [p - cap.translation for p in band], .030, .005, closed=True, mat=s['dark'])
    k.cyl(.021, .020, bevel=.004, seg=10, m=on(cap, 180, 8, .012), mat=s['orange'])
    # The shield, bent round the face, with a rim.
    prof = [(.098, -.152), (.121, -.120), (.136, -.062), (.141, .0), (.140, .052), (.132, .088), (.120, .106)]
    m = H @ T(0, -.002, 0)
    k.shell(prof, .005, -80, 80, 16, m=m, mat=s['iron'])
    rim = [turned(m, prof, a, .104).translation for a in range(-80, 81, 16)] + [turned(m, prof, 80, z).translation for z in (.07, .02, -.04, -.10)] + \
          [turned(m, prof, a, -.150).translation for a in range(80, -81, -16)] + [turned(m, prof, -80, z).translation for z in (-.10, -.04, .02, .07)]
    k.tube(rim, .0052, 6, closed=True, mat=s['steel'])
    # Window: a frame with four screws and green glass.
    w = turned(m, prof, 0, .020, .006)
    k.box((.118, .058, .020), .006, 2, m=w, mat=s['steel'])
    k.box((.098, .038, .004), .0015, 1, m=w @ T(0, 0, .0100), mat=s['visor'])
    k.box((.104, .044, .003), .001, 1, m=w @ T(0, 0, .0088), mat=s['black'])
    k.bolts([w @ Vector((x, y, .011)) for x in (-.053, .053) for y in (-.023, .023)], w.col[2].to_3d(), .0042, .004, 6, mat=s['dark'])
    # The grin.
    lip = [(r + .0012, z) for r, z in ((float(np.interp(z, [q[1] for q in prof], [q[0] for q in prof])), z) for z in (-.112, -.095, -.078, -.060, -.043))]
    k.shell(lip, .001, -54, 54, 14, m=m, mat=s['red'])
    for i in range(9):
        q = turned(m, prof, -48 + i * 12, -.045, .0022)
        k.prism([(-.0135, 0), (.0135, 0), (.002, -.030)], .0022, 0, m=q, axis='Z', mat=s['cream'])
        if i < 8:
            q = turned(m, prof, -42 + i * 12, -.110, .0022)
            k.prism([(-.0125, 0), (.0125, 0), (-.001, .028)], .0022, 0, m=q, axis='Z', mat=s['cream'])
    for sx in (-1, 1):
        # Angry brows, and the hinges the shield turns on.
        q = turned(m, prof, 15 * sx, .070, .002)
        k.prism([(-.030 * sx, -.008), (.030 * sx, .010), (.034 * sx, .022), (-.028 * sx, .002)][::sx], .0024, 0, m=q, axis='Z', mat=s['cream'])
        k.box((.010, .060, .030), .004, 2, m=H @ T(.131 * sx, -.006, .040), mat=s['steel'])
        k.cyl(.025, .020, bevel=.004, seg=16, axis='X', m=H @ T(.137 * sx, .012, .040), mat=s['orange'])
        k.box((.006, .034, .007), .001, 1, m=H @ T(.147 * sx, .012, .040) @ R(35, 'X'), mat=s['dark'])

    def cape(u, v):
        a = math.radians(84 + 192 * u)
        t = 1 - v
        x, y = .112 + .026 * t ** 1.5, .134 + .018 * t ** 1.5
        w = 1 + .035 * t * math.sin(u * 40)
        p = H @ Vector((math.sin(a) * x * w, .012 - math.cos(a) * y * w, .028 - .180 * t))
        return p, Vector((math.sin(a) / x, -math.cos(a) / y, .1)).normalized()
    f.panel(cape, 22, 4, .005, s['tan'], 0, back=True)


@piece('Head')
def ears(f, k, s):
    """A flying cap with two brass horns that hear everything."""
    H = f.H
    cap = H @ T(0, .010, .014) @ R(-11, 'X') @ S(.110, .134, .116)
    k.ball(1, 26, 10, m=cap, cut=(-13, 90), mat=s['leather'])
    seam = [on(cap, 0, 12 + 13 * i).translation for i in range(6)] + [on(cap, 180, 90 - 13 * i).translation for i in range(8)]
    k.tube(seam, .0055, 6, flat=.6, mat=s['tan'])
    for sx in (-1, 1):
        k.tube([on(cap, 62 * sx + (56 * sx) * math.sin(math.radians(-90 + 180 * i / 9)), -10 + 88 * (1 - (i / 4.5 - 1) ** 2)).translation for i in range(10)], .0040, 6, flat=.6, mat=s['tan'])
        # Flap, chin strap, cup.
        k.box((.012, .076, .098), .006, 2, m=H @ T(.100 * sx, .000, -.056) @ R(7 * sx, 'Y'), taper=(1, 1.15), mat=s['leather'])
        cup = H @ T(.113 * sx, .004, -.004)
        k.cyl(.040, .022, r2=.040, bevel=.006, seg=20, axis='X', m=cup, mat=s['dark'])
        k.torus(.034, .0055, 20, 6, m=cup @ T(.011 * sx, 0, 0) @ R(90, 'Y'), mat=s['brass'])
        # The horn winds out, up and forward and opens like a flower.
        q = path([(.118 * sx, .004, -.004), (.156 * sx, .018, -.002), (.186 * sx, .030, .030), (.194 * sx, .018, .070), (.194 * sx, -.012, .096)], 3)
        n = len(q)
        rs = [.0125 + .011 * (i / (n - 1)) ** 1.4 for i in range(n)]
        k.tube([H @ p for p in q], rs, 12, cap=False, mat=s['brass'])
        for i in (3, 8):
            k.torus(rs[i] + .0018, .0032, 14, 5, m=H @ frame(q[i], q[i + 1] - q[i - 1]), mat=s['copper'])
        bell = H @ frame(q[-1], (q[-1] - q[-2]).normalized() + Vector((.12 * sx, -.40, .04)))
        k.lathe([(.0232, -.006), (.0270, .018), (.0350, .038), (.0500, .055), (.0735, .067), (.0775, .067), (.0770, .0635), (.0435, .0500), (.0305, .0330), (.0240, .0150)], 22, m=bell, mat=s['brass'])
        k.lathe([(.0296, .0325), (.0236, .0150), (.0200, .0040), (0, .0030)], 16, m=bell, mat=s['felt'])
    chin(f, k, s, .108, -.03, 'tan')
    # Valves that make it louder, on the crown.
    c = on(cap, 180, 74, .004)
    k.box((.074, .056, .028), .006, 2, m=c @ T(0, 0, .010), mat=s['bakelite'])
    for x in (-.018, .018):
        k.lathe([(0, 0), (.0105, 0), (.0118, .010), (.0118, .026), (.007, .035), (0, .037)], 12, m=c @ T(x, .004, .024), mat=s['ember'])
        k.cyl(.0135, .008, bevel=.002, seg=12, m=c @ T(x, .004, .026), mat=s['brass'])
    for sx in (-1, 1):
        k.tube([c @ Vector((.036 * sx, 0, .012)), on(cap, 118 * sx, 62, .012).translation, on(cap, 104 * sx, 32, .012).translation, H @ Vector((.120 * sx, .020, .030))], .0042, 6, mat=s['copper'])


@piece('Head')
def deep(f, k, s):
    """An old brass diving helmet with four windows."""
    H = f.H
    ball = H @ T(0, .004, .004) @ S(.156, .160, .160)
    k.ball(1, 30, 12, m=ball, cut=(-46, 90), mat=s['copper'])
    seam = [on(ball, 90, -30 + 15 * i, -.001).translation for i in range(9)] + [on(ball, 270, 90 - 15 * i, -.001).translation for i in range(9)]
    k.tube(seam, .0050, 5, flat=.5, mat=s['copper'])

    def window(az, el, r, guard):
        w = on(ball, az, el, -.010)
        k.lathe([(r * 1.36, -.022), (r * 1.34, .010), (r * 1.22, .022), (r * 1.04, .024), (r * .98, .018), (r * .98, .006)], 20, m=w, mat=s['brass'])
        k.ball(r * 1.02, 18, 3, m=w @ S(1, 1, .32), cut=(12, 90), mat=s['glass'])
        n = 8 if r > .05 else 6
        for i in range(n):
            a = 2 * math.pi * (i + .5) / n
            stud(k, w @ T(math.cos(a) * r * 1.20, math.sin(a) * r * 1.20, .021), r * .10, .008, s['copper'])
        if guard:
            for t in (-.42, .42):
                for q in (0, 90):
                    k.tube([w @ R(q, 'Z') @ Vector((t * r, y * r * 1.02, .030 + .016 * (1 - y * y))) for y in (-.95, -.4, .4, .95)], .0036, 4, cap=False, mat=s['brass'])
    window(0, -2, .056, False)
    window(68, 0, .042, True)
    window(-68, 0, .042, True)
    window(0, 52, .034, False)
    # Neck ring with lugs, then the breastplate on the shoulders.
    neck = H @ T(0, .006, -.118)
    k.lathe([(.108, .012), (.130, .010), (.137, .002), (.137, -.012), (.128, -.020)], 28, m=neck, mat=s['brass'])
    for i in range(8):
        bit(k, (.026, .016, .020), neck @ R(45 * i + 22, 'Z') @ T(0, -.139, -.004), s['copper'])
    n = 28
    low = np.zeros((n, 5))
    for i in range(n):
        a = 2 * math.pi * i / n
        for j in range(5):
            r = .116 + (.070 + .012 * abs(math.sin(a))) * j / 4
            p, _ = f.ray((math.sin(a) * r, neck.translation.y - math.cos(a) * r, 1.62), (0, 0, -1), f.whole)
            low[i, j] = max(neck.translation.z - .016 - .030 * j / 4 - .036 * (j / 4) ** 2, p.z + .009 if p.z > 1.3 else 0)
    low[:, 0] = neck.translation.z - .014
    for _ in range(3):
        low = np.maximum(low, (np.roll(low, 1, 0) + low * 2 + np.roll(low, -1, 0)) / 4)

    def collar(u, v):
        a = 2 * math.pi * u
        r = .116 + (.070 + .012 * abs(math.sin(a))) * v
        d = Vector((math.sin(a), -math.cos(a), 0))
        return neck.translation * Vector((1, 1, 0)) + d * r + UP * float(np.interp(v * 4, range(5), low[round(u * n) % n])), (d * .55 + UP).normalized()
    f.panel(collar, n, 4, .006, s['copper'], 0, back=True, bone='spine_03')
    k.tube([collar(i / n, 1)[0] + Vector((0, 0, .003)) for i in range(n)], .0075, 6, closed=True, mat=s['brass'], bone='spine_03')
    for i in range(14):
        p, q = collar(i / 14, .75)
        k.lathe([(.0075, 0), (.0066, .010), (0, .011)], 6, m=frame(p + q * .006, q), mat=s['brass'], bone='spine_03')
    # Air hose, valve, lamp.
    v = on(ball, 146, 18, .004)
    k.cyl(.020, .026, bevel=.003, seg=12, m=v @ T(0, 0, .008), mat=s['brass'])
    k.tube(path([v @ Vector((0, 0, .02)), v @ Vector((.006, .0, .052)), H @ Vector((.142, .176, -.02)), H @ Vector((.120, .160, -.105)), H @ Vector((.096, .118, -.150))], 4), .0115, 8, mat=s['rubber'])
    v = on(ball, 212, 24, .004)
    k.cyl(.015, .022, bevel=.003, seg=10, m=v @ T(0, 0, .008), mat=s['brass'])
    k.torus(.017, .0040, 12, 5, m=v @ T(0, 0, .026), mat=s['red'])
    t = on(ball, 0, 90, 0)
    k.torus(.024, .0055, 16, 6, m=t @ T(0, 0, .018) @ R(90, 'Y'), mat=s['brass'])
    k.cyl(.016, .010, bevel=.002, seg=12, m=t, mat=s['brass'])
    k.cyl(.024, .046, r2=.030, bevel=.004, seg=16, m=H @ T(-.098, -.092, .142) @ R(84, 'X'), mat=s['brass'])
    k.cyl(.0245, .004, bevel=0, seg=16, m=H @ T(-.098, -.1155, .1445) @ R(84, 'X'), mat=s['lamp'])
    bit(k, (.012, .030, .034), on(ball, -36, 44, .010), s['copper'])


@piece('Head')
def borrowed(f, k, s):
    """The face of a machine, worn like a mask, its cables for hair."""
    H = f.H
    # Brow and crown: flat panels like the machines'.
    k.prism([(-.150, -.034), (-.158, .020), (-.140, .078), (-.088, .124), (-.010, .142), (.066, .130), (.120, .086), (.140, .024), (.126, .018), (.104, .070), (.050, .108),
             (-.012, .116), (-.078, .102), (-.120, .060), (-.134, .012), (-.130, -.030)], .104, .009, 2, m=H, mat=s['warden'])
    for sx in (-1, 1):
        q = H @ T(.066 * sx, 0, 0) @ R(-9 * sx, 'Y')
        k.prism([(-.112, -.058), (-.142, .012), (-.122, .070), (-.074, .106), (-.006, .118), (.058, .106), (.108, .070), (.124, .014), (.108, -.014), (.030, -.026), (-.040, -.034)],
                .070, .010, 2, m=q, mat=s['warden'])
        k.prism([(-.090, -.012), (-.104, .022), (-.090, .052), (-.030, .060), (-.018, .026), (-.040, -.006)], .010, .003, 1, m=H @ T(.110 * sx, 0, 0) @ R(-9 * sx, 'Y'), mat=s['orange' if sx < 0 else 'dark'])
        k.cyl(.026, .022, bevel=.004, seg=16, axis='X', m=H @ T(.111 * sx, .042, .022), mat=s['steel'])
        k.cyl(.012, .030, bevel=.003, seg=6, axis='X', m=H @ T(.111 * sx, .042, .022), mat=s['dark'])
        # Feelers with lights at their tips.
        a = path([H @ Vector((.058 * sx, .052, .120)), H @ Vector((.078 * sx, .092, .200)), H @ Vector((.108 * sx, .112, .286))], 4)
        k.tube(a, [.0052 - .0004 * i for i in range(len(a))], 6, mat=s['dark'])
        k.ball(.0095, 10, 6, m=Matrix.Translation(a[-1]), mat=s['eye'])
    k.box((.030, .010, .064), .003, 1, m=H @ T(0, -.144, .088) @ R(-40, 'X'), mat=s['orange'])
    # The eye.
    r = .043
    q = H @ T(0, -.146, .010) @ R(86, 'X')
    k.lathe([(r * 1.36, -r * .9), (r * 1.50, -r * .2), (r * 1.42, r * .35), (r * 1.18, r * .45), (r * 1.10, r * .15), (0, r * .10)], 26, m=q, mat=s['dark'])
    k.torus(r * 1.22, r * .11, 26, 6, m=q @ T(0, 0, r * .42), mat=s['steel'])
    k.ball(r * 1.06, 22, 5, m=q @ T(0, 0, -r * .42), cut=(32, 90), mat=s['eye'])
    k.torus(r * .52, r * .07, 18, 6, m=q @ T(0, 0, r * .52), mat=s['dark'])
    k.shell([(r * 1.60, -r * .8), (r * 1.68, r * .8)], r * .16, 128, 232, 8, m=q, mat=s['warden'])
    # Cables down the back of the head.
    rng = np.random.default_rng(5)
    for i in range(13):
        a = math.radians(180 + (i - 6) * 17)
        x, y = math.sin(a), -math.cos(a)
        L = rng.uniform(.85, 1.1)
        w = rng.uniform(-.012, .012)
        c = path([H @ Vector((x * .080, .010 + y * .092, .078)), H @ Vector((x * .116, .010 + y * .142, .034)), H @ Vector((x * .122 + w, .010 + y * .146, -.050)),
                  H @ Vector((x * .124 + w * 2, .010 + y * .138, -.150 * L))], 3)
        r = rng.uniform(.0070, .0100)
        k.tube(c, r, 6, mat=s[('rubber', 'dark', 'rubber', 'copper', 'orange')[int(rng.integers(0, 5))]])
        k.cyl(r * 1.5, .022, bevel=.002, seg=8, m=frame(c[-1], c[-1] - c[-2]), mat=s['steel'])


@piece('Head')
def canary(f, k, s):
    """A miner's cap with a lamp and a birdcage."""
    H = f.H
    cap = H @ T(0, .014, .030) @ R(3, 'X') @ S(.118, .140, .112)
    k.ball(1, 28, 9, m=cap, cut=(-4, 90), mat=s['hat'])

    def brim(u, v):
        a = 360 * u
        front = max(0, math.cos(math.radians(a))) ** 3
        w = .020 + .030 * front
        d = Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0))
        p = cap @ (d * .985 + Vector((0, 0, -.05)))
        return p + d * (w * v) + Vector((0, 0, -.010 * v - .014 * front * v)), UP
    f.panel(brim, 32, 2, .005, s['hat'], 0, back=True)
    k.ribbon(band := circle(cap, 32, 1.0, .06), [p - cap.translation for p in band], .022, .003, closed=True, mat=s['leather'])
    chin(f, k, s, .112, .0, 'leather')
    # Carbide lamp.
    l = on(cap, 0, 22, .004)
    k.cyl(.013, .040, bevel=.003, seg=12, m=l @ T(0, -.012, .018), mat=s['brass'])
    k.lathe([(.006, .024), (.018, .028), (.036, .044), (.039, .044), (.039, .041), (.020, .022), (.006, .018)], 22, m=l @ T(0, .010, .004), mat=s['brass'])
    k.cyl(.010, .010, bevel=.003, seg=10, m=l @ T(0, .010, .036), mat=s['lamp'])
    # The cage.
    b = on(cap, 0, 90, .002)
    b = Matrix.Translation(b.translation)
    k.cyl(.066, .010, bevel=.003, seg=24, m=b @ T(0, 0, .004), mat=s['brass'])
    k.cyl(.058, .004, bevel=0, seg=20, m=b @ T(0, 0, .010), mat=s['canvas'])
    for i in range(12):
        a = 2 * math.pi * i / 12
        d = Vector((math.cos(a), math.sin(a), 0))
        k.tube([b @ (d * r + UP * z) for r, z in ((.060, .008), (.061, .060), (.059, .096), (.046, .126), (.024, .144), (.004, .150))], .0021, 4, cap=False, mat=s['brass'])
    for r, z in ((.0615, .052), (.0590, .096)):
        k.torus(r, .0026, 24, 5, m=b @ T(0, 0, z), mat=s['brass'])
    k.ball(.0085, 10, 6, m=b @ T(0, 0, .154), mat=s['brass'])
    k.torus(.013, .0026, 14, 5, m=b @ T(0, 0, .172) @ R(90, 'X'), mat=s['brass'])
    k.tube([b @ Vector((-.048, 0, .050)), b @ Vector((.048, 0, .050))], .0026, 5, mat=s['wood'])


@piece('Head')
def canary_bird(f, k, s):
    """The bird. It has a node of its own because it can fly away."""
    cap = f.H @ T(0, .014, .030) @ R(3, 'X') @ S(.118, .140, .112)
    b = Matrix.Translation(on(cap, 0, 90, .002).translation) @ T(0, 0, .072) @ R(24, 'Z')
    k.ball(1, 14, 8, m=b @ R(-28, 'X') @ S(.0205, .0310, .0225), mat=s['feather'])
    k.ball(.0155, 12, 7, m=b @ T(0, -.021, .025), mat=s['feather'])
    k.cyl(.0052, .013, r2=.0004, bevel=0, seg=6, m=b @ T(0, -.041, .024) @ R(94, 'X'), mat=s['orange'])
    k.prism([(.020, -.002), (.026, -.012), (.064, -.030), (.066, -.026), (.030, .002)], .014, .002, 1, m=b, mat=s['feather'])
    for sx in (-1, 1):
        k.ball(1, 10, 5, m=b @ T(.0185 * sx, .006, .002) @ R(-24, 'X') @ S(.0055, .0270, .0145), mat=s['feather'])
        k.ball(.0027, 6, 4, m=b @ T(.0128 * sx, -.028, .029), mat=s['black'])
        k.tube([b @ Vector((.007 * sx, 0, -.018)), b @ Vector((.007 * sx, -.002, -.026))], .0016, 4, mat=s['orange'])


@piece('Head')
def hard(f, k, s):
    """A site helmet, scuffed, with stickers. Whoever runs behind it can read how it is running."""
    H = f.H
    dome = H @ T(0, .016, .044) @ R(-3, 'X') @ S(.120, .143, .116)
    k.ball(1, 30, 9, m=dome, cut=(-6, 90), mat=s['site'])

    def brim(u, v):
        a = 360 * u
        front = max(0, math.cos(math.radians(a))) ** 2.2
        d = Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0))
        p = dome @ (d * .985 + Vector((0, 0, -.07)))
        return p + d * ((.014 + .034 * front) * v) + UP * ((-.006 - .012 * front) * v), UP
    f.panel(brim, 36, 2, .0045, s['site'], 0, back=True)
    k.tube([brim(i / 36, 1)[0] + UP * .0022 for i in range(36)], .0036, 5, closed=True, mat=s['site'])
    # Three ribs over the crown, the middle one wide; they end above the stickers.
    for x, r, lo, hi in ((0, .0125, 50, 126), (-.34, .0062, 44, 132), (.34, .0062, 44, 132)):
        rib = []
        for i in range(11):
            a = math.radians(lo + (hi - lo) * i / 10)
            rib.append(dome @ Vector((x * (.8 + .2 * math.sin(a)), -math.cos(a) * math.sqrt(1 - x * x), math.sin(a) * math.sqrt(1 - x * x))))
        k.tube(rib, [r * (.35 + .65 * min(1, math.sin(math.pi * i / 10) * 2.2)) for i in range(11)], 7, flat=.62, mat=s['site'])
    # A sweatband that has seen things.
    k.ribbon(band := circle(dome, 32, .955, -.10), [p - dome.translation for p in band], .030, .003, closed=True, mat=s['leather'])
    # In front: an arrow and what everybody should know about a helmet.
    m = sticker(f, k, dome, 0, 25, .100, .050, s['paper'])
    words(k, 'THIS SIDE UP', .0132, m @ T(0, -.0120, 0), dome, .0011, s['print'])
    for sx in (-1, 0, 1):
        words(k, '\u25b2', .032, m @ T(sx * .029, .0085, 0), dome, .0011, s['sign'])
    # Behind: a question for everybody who has to keep up.
    m = sticker(f, k, dome, 180, 24, .136, .068, s['paper'], n=8)
    words(k, "HOW'S MY", .0215, m @ T(0, .0150, 0), dome, .0011, s['print'])
    words(k, 'RUNNING?', .0255, m @ T(0, -.0125, 0), dome, .0011, s['sign'])
    # A strip of tape over a crack, and a mark that somebody burnt into it.
    p = on(dome, 74, 30)
    f.panel(lambda u, v: (lambda d: (dome @ d, (dome.to_3x3().inverted().transposed() @ d).normalized()))((dome.inverted() @ (p @ R(24, 'Z') @ Vector(((u - .5) * .074, (v - .5) * .021, 0)))).normalized()), 5, 1, .0008, s['tape'], 0)
    p = on(dome, 78, 34)
    f.panel(lambda u, v: (lambda d: (dome @ d, (dome.to_3x3().inverted().transposed() @ d).normalized()))((dome.inverted() @ (p @ R(-52, 'Z') @ Vector(((u - .5) * .066, (v - .5) * .021, 0)))).normalized()), 5, 1, .0014, s['tape'], 0)


# ---------------------------------------------------------------- backpacks

def back(f):
    """Where a pack rests: x to the figure's left, y away from the back, z up."""
    y = max(f.ray((0, 1, z), (0, -1, 0))[0].y for z in (1.15, 1.25, 1.35))
    return T(0, y + .004, 1.245) @ R(-3, 'X')


def around_box(P, x, y0, y1, z0, z1):
    """A strap's way over the outside of a box, from the top of the back down behind it."""
    pts = [(x, y0, z1), (x, (y0 + y1) / 2, z1 + .004), (x, y1 - .02, z1), (x, y1, z1 - .02), (x, y1 + .002, (z0 + z1) / 2), (x, y1, z0)]
    ns = [(0, -.3, 1), (0, 0, 1), (0, .4, 1), (0, 1, .4), (0, 1, 0), (0, 1, 0)]
    return [P @ Vector(q) for q in pts], [P.to_3x3() @ Vector(q) for q in ns]


@piece('cloth')
def straps(f, k, s):
    """What holds any pack: over the shoulders, back under the arms, one clip across the chest."""
    P = back(f)
    for sx in (-1, 1):
        f.over(.118 * sx, .098 * sx, -20, 170, .048, .009, s['pack'], lift=.005, n=20)
        ps, ns = f.over(.118 * sx, .098 * sx, -20, 170, .022, .003, s['strap'], lift=.0142, n=20)
        side = [P @ Vector((.115 * sx, .02, -.15))]
        ways = [Vector((sx, .6, 0))]
        for a, z in ((128, 1.12), (104, 1.15), (80, 1.185), (58, 1.215)):
            p, q = f.chest(a * sx, z)
            side.append(p + q * .004)
            ways.append(q)
        side.append(ps[0] + Vector((0, -.004, .012)))
        ways.append(ns[0])
        k.ribbon(side, ways, .024, .004, mat=s['strap'])
        bit(k, (.030, .036, .008), frame(ps[1], ns[1]) @ T(0, 0, .017), s['dark'])
    ps, qs = zip(*(f.chest(a, 1.315) for a in range(-34, 35, 9)))
    k.ribbon(ps, qs, .018, .003, lift=.008, mat=s['strap'])
    bit(k, (.034, .024, .009), frame(*f.chest(0, 1.315)) @ T(0, 0, .012), s['orange'])


@piece('spine_03')
def pack(f, k, s):
    """The lifter's rucksack: blanket, rope, ice axe, and the pulley that rides the cable."""
    P = back(f)
    at = lambda x, y, z: P @ T(x, y, z)
    k.box((.250, .034, .400), .014, 1, m=at(0, .016, .01), mat=s['strap'])
    k.box((.292, .162, .400), .046, 3, m=at(0, .112, 0), taper=(.94, .92), mat=s['pack'])
    k.box((.318, .200, .080), .034, 3, m=at(0, .110, .222) @ R(-7, 'X'), mat=s['pack'])
    k.box((.206, .058, .200), .024, 2, m=at(0, .205, -.075), mat=s['pack'])
    k.box((.212, .064, .062), .018, 2, m=at(0, .207, .018), mat=s['leather'])
    for sx in (-1, 1):
        k.box((.060, .112, .190), .024, 2, m=at(.163 * sx, .100, -.095), mat=s['pouch'])
        k.box((.064, .116, .050), .016, 1, m=at(.163 * sx, .100, -.010), mat=s['pouch'])
        ps = [P @ Vector((.082 * sx, y, z)) for y, z in ((.012, .262), (.08, .272), (.16, .268), (.213, .222), (.208, .15), (.197, .06))]
        ns = [P.to_3x3() @ Vector(v) for v in ((0, -.4, 1), (0, 0, 1), (0, .3, 1), (0, 1, .5), (0, 1, 0), (0, 1, 0))]
        k.ribbon(ps, ns, .022, .004, lift=.003, mat=s['strap'])
        bit(k, (.030, .010, .024), at(.082 * sx, .212, .128), s['steel'])
    q = at(0, .118, -.262)
    k.lathe([(0, -.215), (.045, -.212), (.062, -.200), (.0655, 0), (.062, .200), (.045, .212), (0, .215)], 18, m=q, axis='X', mat=s['roll'])
    for sx in (-1, 1):
        k.torus(.067, .010, 20, 5, m=q @ T(.112 * sx, 0, 0) @ R(90, 'Y'), squash=.4, mat=s['leather'])
        k.tube([q @ Vector((.2165 * sx, math.cos(j * .62) * (.008 + j * .0024), math.sin(j * .62) * (.008 + j * .0024))) for j in range(19)], .0045, 4, mat=s['strap'])
    rng = np.random.default_rng(3)
    for c in range(5):
        a0 = rng.uniform(0, 6)
        rx, rz = .058 + .008 * (c % 3), .100 + .010 * ((c * 2) % 3)
        k.tube([P @ Vector((-.075 + .004 * math.sin(3 * t + a0) + math.cos(t) * rx, .218 + .012 * (c // 2) + .004 * math.sin(2 * t + a0), .125 - .008 * c + math.sin(t) * rz))
                for t in (2 * math.pi * j / 24 for j in range(24))], .0086, 6, closed=True, mat=s['rope'])
    for j in range(5):
        k.torus(.027, .0085, 12, 6, m=at(-.075, .230, .205 + j * .0135), mat=s['rope'])
    u = at(.098, .232, .105)
    k.lathe([(.012, -.012), (.040, -.013), (.046, -.010), (.036, -.003), (.036, .003), (.046, .010), (.040, .013), (.012, .012)], 22, m=u, axis='Y', mat=s['steel'])
    k.cyl(.012, .038, seg=12, m=u, axis='Y', mat=s['dark'])
    k.prism([(-.020, .012), (-.030, -.060), (-.014, -.110), (.014, -.110), (.030, -.060), (.020, .012), (.012, .030), (-.012, .030)], .007, .002, axis='Y', m=u @ T(0, .020, 0), mat=s['orange'])
    k.tube([u @ Vector((math.sin(t) * .024, .020, -.104 - math.cos(t) * .024)) for t in np.linspace(-2.7, 2.2, 10)], .0065, 6, mat=s['steel'])
    a, b = P @ Vector((-.205, .075, -.265)), P @ Vector((-.180, .125, .265))
    k.tube([a, a.lerp(b, .5), b], [.010, .0105, .011], 7, flat=.7, mat=s['steel'])
    k.tube([a, a.lerp(b, .30)], .0135, 7, flat=.8, mat=s['orange'])
    k.prism([(-.13, -.030), (-.075, .002), (-.02, .016), (.03, .014), (.085, .026), (.092, .006), (.085, -.016), (.03, -.012), (-.02, -.014), (-.07, -.018)], .009, .002, axis='X',
            m=Matrix.Translation(b) @ P.to_3x3().to_4x4(), mat=s['steel'])
    k.cyl(.034, .15, bevel=.012, seg=16, m=at(.166, .100, .045), mat=s['orange'])
    k.cyl(.017, .022, bevel=.004, seg=12, m=at(.166, .100, .130), mat=s['dark'])


def slab(P, w, h, r, y, n=5):
    """The outline of a rounded rectangle, standing at distance y from the back."""
    out = []
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(n):
            a = math.radians(a0 + 90 * i / (n - 1))
            out.append(P @ Vector((cx + math.cos(a) * r, y, cz + math.sin(a) * r)))
    return out


@piece('spine_03')
def trip(f, k, s):
    """A light day bag with a tin mug."""
    P = back(f) @ T(0, 0, .035)
    at = lambda x, y, z: P @ T(x, y, z)
    k.loft([slab(P, w, h, r, y) for w, h, r, y in ((.225, .315, .06, 0), (.255, .345, .085, .025), (.262, .350, .09, .060), (.250, .330, .09, .092), (.205, .270, .08, .116), (.120, .170, .055, .126))],
           mat=s['pack'])
    zip_ = path([(-.105, .092, -.070), (-.110, .092, .060), (-.050, .102, .134), (.050, .102, .134), (.110, .092, .060), (.105, .092, -.070)], 3)
    k.tube([P @ p for p in zip_], .0050, 5, mat=s['strap'])
    bit(k, (.010, .010, .036), at(.104, .098, -.090) @ R(12, 'Y'), s['orange'])
    k.box((.165, .040, .120), .020, 2, m=at(0, .122, -.075), mat=s['pouch'])
    k.box((.172, .046, .036), .012, 1, m=at(0, .122, -.024), mat=s['leather'])
    bit(k, (.026, .008, .022), at(0, .146, -.040), s['brass'])
    # Bungee cord over a map.
    for a, b in (((-.070, .075), (.070, .015)), ((.070, .075), (-.070, .015))):
        k.tube([P @ Vector((a[0], .118, a[1])), P @ Vector((0, .134, (a[1] + b[1]) / 2)), P @ Vector((b[0], .122, b[1]))], .0036, 5, mat=s['orange'])
    k.cyl(.015, .200, bevel=.002, seg=10, axis='X', m=at(0, .124, .045) @ R(8, 'Y'), mat=s['canvas'])
    # Handle and mug.
    k.tube(path([P @ Vector(q) for q in ((-.030, .040, .172), (-.024, .044, .200), (.024, .044, .200), (.030, .040, .172))], 2), .0060, 5, mat=s['strap'])
    c = at(-.112, .108, -.150) @ R(-14, 'Y')
    k.lathe([(0, -.034), (.030, -.034), (.033, -.030), (.0345, .034), (.0365, .037), (.0335, .036), (.0315, -.026), (0, -.027)], 16, m=c, mat=s['enamel'])
    k.torus(.0355, .0022, 16, 4, m=c @ T(0, 0, .036), mat=s['dark'])
    k.tube(path([c @ Vector(q) for q in ((0, .033, .022), (0, .054, .016), (0, .054, -.010), (0, .032, -.020))], 2), .0042, 5, mat=s['enamel'])
    k.torus(.012, .0028, 12, 4, m=at(-.112, .112, -.096) @ R(90, 'X'), mat=s['steel'])


@piece('spine_03')
def sink(f, k, s):
    """Everything there is, and the kitchen sink on top."""
    P = back(f)
    at = lambda x, y, z: P @ T(x, y, z)
    # A carrying frame of wood.
    for sx in (-1, 1):
        k.tube([P @ Vector((.150 * sx, .020, -.330)), P @ Vector((.140 * sx, .020, .060)), P @ Vector((.126 * sx, .024, .390))], .0125, 6, mat=s['wood'])
    for z, w in ((-.285, .320), (.360, .280)):
        k.tube([P @ Vector((-w / 2, .034, z)), P @ Vector((w / 2, .034, z))], .0105, 6, mat=s['wood'])
    k.box((.310, .180, .018), .003, 1, m=at(0, .118, -.292), mat=s['wood'])
    # The bale.
    k.box((.370, .175, .480), .065, 3, m=at(0, .112, -.035), taper=(.93, .95), mat=s['pack'])
    for x in (-.125, .125):
        ps, ns = around_box(P, x, .010, .203, -.270, .205)
        k.ribbon(ps, ns, .026, .005, mat=s['leather'])
    # A rolled carpet and a mattress across the top.
    q = at(0, .112, .268)
    k.lathe([(0, -.245), (.060, -.243), (.066, -.236), (.066, .236), (.060, .243), (0, .245)], 16, m=q, axis='X', mat=s['felt'])
    for sx in (-1, 1):
        k.lathe([(.0672, -.012), (.0685, -.010), (.0685, .010), (.0672, .012)], 16, m=q @ T(.200 * sx, 0, 0), axis='X', mat=s['canvas'])
        k.tube([q @ Vector((.2465 * sx, math.cos(j * .7) * (.006 + j * .0032), math.sin(j * .7) * (.006 + j * .0032))) for j in range(17)], .0042, 4, mat=s['canvas'])
        k.torus(.0685, .0075, 16, 5, m=q @ T(.110 * sx, 0, 0) @ R(90, 'Y'), mat=s['rope'])
    # The sink itself, its bowl to the rear.
    w = at(0, .206, -.050)
    rings = [(.340, .300, .034, .000), (.344, .304, .036, .070), (.344, .304, .036, .086), (.330, .290, .032, .092), (.292, .252, .040, .090), (.276, .236, .045, .060), (.250, .210, .050, .022),
             (.120, .100, .040, .014)]
    k.loft([slab(w, a, b, r, y, 4) for a, b, r, y in rings], mat=s['enamel'])
    k.cyl(.022, .006, bevel=.002, seg=14, m=w @ T(0, .016, 0), axis='Y', mat=s['steel'])
    k.torus(.013, .0020, 10, 4, m=w @ T(0, .020, 0) @ R(90, 'X'), mat=s['black'])
    # Taps: one cold, one hot, both dry.
    t = w @ T(0, .070, .152)
    k.box((.150, .026, .024), .008, 2, m=t, mat=s['brass'])
    k.tube(path([t @ Vector(q) for q in ((0, 0, .008), (0, .004, .050), (0, .040, .066), (0, .070, .048), (0, .074, .022))], 3), .0088, 8, mat=s['brass'])
    for sx in (-1, 1):
        c = t @ T(.056 * sx, 0, .026)
        k.cyl(.0065, .032, bevel=0, seg=8, m=c, mat=s['brass'])
        for a in (0, 90):
            k.tube([c @ R(a, 'Z') @ Vector((-.021, 0, .018)), c @ R(a, 'Z') @ Vector((.021, 0, .018))], .0052, 6, mat=s['brass'])
        k.cyl(.0072, .006, bevel=0, seg=8, m=c @ T(0, 0, .024), mat=s['red' if sx < 0 else 'screen'])
    chain = path([w @ Vector((.060, .092, .118)), w @ Vector((.080, .070, .060)), w @ Vector((.072, .040, -.020)), w @ Vector((.050, .030, -.052))], 4)
    k.tube(chain, .0026, 4, mat=s['steel'])
    k.cyl(.015, .012, r2=.018, bevel=0, seg=10, m=w @ T(.046, .030, -.058), axis='Y', mat=s['rubber'])
    # A pan on one side, a pot and a lantern on the other.
    c = at(-.205, .120, -.060) @ R(-8, 'X') @ R(-90, 'Y')
    k.lathe([(0, -.016), (.066, -.016), (.080, .012), (.082, .013), (.078, .013), (.064, -.011), (0, -.011)], 18, m=c, mat=s['iron'])
    k.tube([c @ Vector((.078, 0, .006)), c @ Vector((.130, 0, .012)), c @ Vector((.205, 0, .012))], [.0075, .0060, .0080], 6, flat=.6, mat=s['iron'])
    c = at(.212, .130, -.170)
    k.lathe([(0, -.050), (.046, -.050), (.054, -.042), (.054, .046), (.058, .050), (.051, .050), (.050, -.038), (0, -.040)], 16, m=c @ R(8, 'Y'), mat=s['copper'])
    k.tube(circle(c @ R(8, 'Y') @ T(0, 0, .048) @ R(90, 'Y'), 9, .054, 0, 90, 270), .0036, 5, mat=s['iron'])
    c = at(.206, .110, .050)
    k.cyl(.030, .018, bevel=.004, seg=12, m=c @ T(0, 0, -.044), mat=s['green'])
    k.cyl(.019, .056, bevel=.004, seg=10, m=c @ T(0, 0, -.006), mat=s['lamp'])
    k.cyl(.028, .020, r2=.012, bevel=.002, seg=12, m=c @ T(0, 0, .032), mat=s['green'])
    for a in range(4):
        k.tube([c @ R(90 * a + 45, 'Z') @ Vector((.026, 0, z)) for z in (-.038, .026)], .0024, 4, cap=False, mat=s['steel'])
    k.torus(.020, .0026, 12, 4, m=c @ T(0, 0, .058) @ R(90, 'Y'), mat=s['steel'])


@piece('spine_03')
def rainy(f, k, s):
    """A strongbox for a rainy day, and the umbrella for it."""
    P = back(f)
    at = lambda x, y, z: P @ T(x, y, z)
    k.box((.250, .030, .330), .012, 1, m=at(0, .015, 0), mat=s['strap'])
    c = at(0, .118, 0)
    k.box((.292, .172, .372), .012, 2, m=c, mat=s['green'])
    # Door with gilt lines, hinges, bolts.
    d = c @ T(0, .086, 0) @ REAR
    k.box((.246, .326, .022), .007, 2, m=d, mat=s['green'])
    for (x, z, w, h) in ((0, .148, .222, .0040), (0, -.148, .222, .0040), (.109, 0, .0040, .300), (-.109, 0, .0040, .300)):
        bit(k, (w, h, .003), d @ T(x, z, .0115), s['brass'])
    for x in (-1, 1):
        for z in (-1, 1):
            k.torus(.018, .0022, 10, 4, m=d @ T(.096 * x, .135 * z, .0115), mat=s['brass'])
            stud(k, d @ T(.132 * x, .172 * z, -.004), .0085, .008, s['brass'])
    for z in (-.105, .105):
        k.cyl(.0105, .062, bevel=.002, seg=10, m=c @ T(.130, .092, z), mat=s['brass'])
    # The dial and the wheel.
    q = d @ T(0, .046, .012)
    k.lathe([(.043, 0), (.043, .008), (.037, .012), (.026, .013), (.024, .026), (.020, .030), (0, .030)], 24, m=q, mat=s['steel'])
    for i in range(12):
        bit(k, (.0022, .0075, .002), q @ R(30 * i, 'Z') @ T(0, .0395, .0098), s['black'])
    bit(k, (.003, .014, .003), q @ T(0, .012, .031), s['red'])
    q = d @ T(0, -.064, .012)
    k.cyl(.020, .026, bevel=.003, seg=14, m=q @ T(0, 0, .010), mat=s['brass'])
    for i in range(3):
        g = q @ R(120 * i + 15, 'Z')
        k.tube([g @ Vector((0, .010, .018)), g @ Vector((0, .056, .021))], [.0068, .0052], 6, mat=s['steel'])
        k.ball(.0100, 10, 6, m=g @ T(0, .060, .021), mat=s['brass'])
    k.box((.088, .024, .003), .001, 1, m=d @ T(0, .121, .0115), mat=s['brass'])
    # Straps, feet, handle.
    for x in (-.118, .118):
        ps, ns = around_box(P, x, .010, .204, -.186, .186)
        k.ribbon(ps, ns, .024, .004, mat=s['leather'])
        bit(k, (.032, .006, .026), at(x, .213, .120), s['brass'])
        for y in (.060, .180):
            k.cyl(.016, .018, bevel=.004, seg=10, m=at(x, y, -.193), mat=s['rubber'])
    k.tube(path([P @ Vector(q) for q in ((-.052, .118, .186), (-.048, .118, .214), (.048, .118, .214), (.052, .118, .186))], 3), .0088, 7, mat=s['brass'])
    # The umbrella.
    u = at(-.182, .120, -.010) @ R(-5, 'X')
    pleat = []
    for z, r in ((-.235, .007), (-.200, .015), (-.080, .031), (.060, .039), (.135, .036), (.150, .020)):
        pleat.append([u @ Vector((math.cos(a) * r * (1 if i % 2 else .74), math.sin(a) * r * (1 if i % 2 else .74), z)) for i, a in ((i, 2 * math.pi * i / 16 + z * 3) for i in range(16))])
    k.loft(pleat, mat=s['felt'])
    k.ribbon(circle(u @ T(0, 0, .040), 14, .040), [u.to_3x3() @ Vector((math.sin(a), -math.cos(a), 0)) for a in (2 * math.pi * i / 14 for i in range(14))], .016, .003, closed=True, mat=s['strap'])
    k.tube([u @ Vector((0, 0, z)) for z in (-.292, -.230)], [.0030, .0050], 6, mat=s['steel'])
    k.tube(path([u @ Vector(q) for q in ((0, 0, .145), (0, 0, .225), (0, .012, .254), (0, .036, .262), (0, .056, .246), (0, .058, .220))], 3), .0088, 7, mat=s['wood'])


@piece('spine_03')
def kettle(f, k, s):
    """A steam boiler with two nozzles. Rolls become leaps."""
    P = back(f)
    at = lambda x, y, z: P @ T(x, y, z)
    k.box((.240, .034, .400), .014, 1, m=at(0, .017, 0), mat=s['leather'])
    c = at(0, .160, .010)
    r = .118
    k.lathe([(.060, -.215), (r * .94, -.205), (r, -.190), (r, .130), (r * .97, .155), (r * .82, .188), (r * .52, .212), (.030, .222), (0, .223)], 28, m=c, mat=s['copper'])
    for z in (-.110, .020, .128):
        k.lathe([(r, -.011), (r + .0060, -.009), (r + .0060, .009), (r, .011)], 28, m=c @ T(0, 0, z), mat=s['brass'])
        for i in range(9):
            stud(k, c @ T(0, 0, z) @ R(i * 22 - 88, 'Z') @ T(0, r + .0055, 0) @ REAR, .0052, .005, s['copper'], 5)
    # Firebox: a door with a grate that glows.
    q = c @ T(0, r - .008, -.158) @ REAR
    k.box((.128, .078, .038), .008, 2, m=q @ T(0, 0, .004), mat=s['iron'])
    k.box((.100, .052, .006), 0, m=q @ T(0, 0, .0225), mat=s['ember'])
    for i in range(6):
        bit(k, (.0075, .056, .008), q @ T(-.044 + .0176 * i, 0, .0270), s['iron'])
    # Gauge and whistle.
    g = c @ T(0, r + .004, .072) @ REAR
    k.lathe([(.040, -.010), (.043, .010), (.043, .020), (.038, .023), (.036, .018), (0, .018)], 24, m=g, mat=s['brass'])
    k.cyl(.0362, .002, bevel=0, seg=20, m=g @ T(0, 0, .0185), mat=s['enamel'])
    for i in range(9):
        bit(k, (.0026, .0075, .0012), g @ R(120 - 30 * i, 'Z') @ T(0, .0295, .0200), s['red' if i > 6 else 'black'])
    k.prism([(-.0034, -.008), (.0034, -.008), (.0010, .027), (-.0010, .027)], .0016, 0, m=g @ R(-62, 'Z') @ T(0, 0, .0212), axis='Z', mat=s['red'])
    stud(k, g @ T(0, 0, .0205), .0055, .004, s['brass'], 8)
    t = c @ T(.030, 0, .205)
    k.lathe([(.014, 0), (.014, .030), (.010, .034), (.010, .042), (.017, .046), (.017, .082), (.008, .092), (0, .093)], 14, m=t, mat=s['brass'])
    k.torus(.012, .0030, 10, 5, m=t @ T(0, 0, .100) @ R(90, 'X'), mat=s['steel'])
    v = c @ T(-.040, .012, .196)
    k.cyl(.012, .034, bevel=.002, seg=10, m=v @ T(0, 0, .012), mat=s['brass'])
    k.torus(.024, .0048, 16, 6, m=v @ T(0, 0, .032), mat=s['red'])
    for a in (0, 90):
        k.tube([v @ R(a, 'Z') @ Vector((-.022, 0, .032)), v @ R(a, 'Z') @ Vector((.022, 0, .032))], .0030, 4, cap=False, mat=s['red'])
    # Chimney.
    h = path([c @ Vector(q) for q in ((.060, -.030, .176), (.092, -.036, .222), (.098, -.036, .280), (.098, -.036, .350))], 3)
    k.tube(h, .0195, 10, mat=s['iron'])
    k.lathe([(.0205, -.008), (.026, -.006), (.026, .006), (.0205, .010)], 14, m=Matrix.Translation(h[-1]), mat=s['iron'])
    k.lathe([(.034, 0), (.030, .006), (0, .024)], 12, m=Matrix.Translation(h[-1]) @ T(0, 0, .024), mat=s['iron'])
    for i in range(3):
        k.tube([h[-1] + Vector((math.cos(i * 2.1) * .022, math.sin(i * 2.1) * .022, z)) for z in (0, .028)], .0024, 4, cap=False, mat=s['iron'])
    # Nozzles with their pipes: this is what throws you.
    for sx in (-1, 1):
        b = [c @ Vector(q) for q in ((.070 * sx, .070, -.196), (.112 * sx, .066, -.214), (.150 * sx, .030, -.196), (.158 * sx, .020, -.226))]
        k.tube(path(b, 3), .0150, 8, mat=s['copper'])
        n = c @ T(.158 * sx, .024, -.232) @ R(-26, 'X') @ R(180, 'X')
        k.lathe([(.018, -.012), (.027, -.006), (.027, .006), (.019, .016), (.021, .036), (.033, .070), (.038, .086), (.0345, .086), (.029, .068), (.017, .036), (0, .030)], 18, m=n, mat=s['steel'])
        k.cyl(.0165, .002, bevel=0, seg=12, m=n @ T(0, 0, .0395), mat=s['ember'])
        k.tube(path([c @ Vector(q) for q in ((.118 * sx, .020, .070), (.146 * sx, .018, .050), (.150 * sx, .020, -.060), (.152 * sx, .024, -.176))], 3), .0072, 6, mat=s['brass'])
        for z in (.060, -.120):
            bit(k, (.040, .018, .016), c @ T(.132 * sx, .018, z), s['iron'])
    # A little coal shovel.
    a, b = c @ Vector((-.128, .056, .100)), c @ Vector((-.146, .066, -.062))
    k.tube([a, b], .0062, 6, mat=s['wood'])
    k.prism([(-.026, 0), (.026, 0), (.030, -.058), (.018, -.076), (-.018, -.076), (-.030, -.058)], .005, 0, axis='X', m=Matrix.Translation(b) @ R(-90, 'Z') @ R(6, 'Y') @ R(90, 'Z'), mat=s['iron'])


@piece('spine_03')
def party(f, k, s):
    """A field telephone that everybody listens to."""
    P = back(f)
    at = lambda x, y, z: P @ T(x, y, z)
    k.box((.250, .034, .390), .014, 1, m=at(0, .017, 0), mat=s['strap'])
    c = at(0, .105, .020)
    k.box((.300, .146, .330), .022, 3, m=c, mat=s['wood'])
    # Front plate with a round loudspeaker and a dial.
    d = c @ T(0, .074, 0) @ REAR
    k.box((.262, .290, .010), .006, 1, m=d, mat=s['cream'])
    q = d @ T(-.052, -.052, .005)
    k.lathe([(.068, 0), (.066, .009), (.058, .009), (.056, .003), (0, .002)], 26, m=q, mat=s['bakelite'])
    k.cyl(.0560, .002, bevel=0, seg=22, m=q @ T(0, 0, .0035), mat=s['canvas'])
    for x in (-.028, 0, .028):
        w = math.sqrt(.056 ** 2 - x * x)
        bit(k, (.0075, w * 2, .006), q @ T(x, 0, .0060), s['bakelite'])
    q = d @ T(.012, .082, .005)
    k.box((.176, .074, .008), .006, 1, m=q, mat=s['bakelite'])
    k.box((.160, .058, .003), 0, m=q @ T(0, 0, .0045), mat=s['ember'])
    for i in range(9):
        bit(k, (.0022, .010 if i % 2 else .018, .0012), q @ T(-.064 + .016 * i, .012, .0066), s['black'])
    bit(k, (.0030, .050, .0016), q @ T(.022, 0, .0068), s['red'])
    for x, z, r in ((.056, -.012, .021), (.098, -.012, .013), (.056, -.062, .015), (.098, -.062, .015), (.056, -.104, .010), (.098, -.104, .010)):
        k.cyl(r, .018, r2=r * .86, bevel=.003, seg=14, m=d @ T(x, z, .012), mat=s['bakelite'])
        bit(k, (.0024, r * .8, .002), d @ T(x, z + r * .4, .0216), s['cream'])
    for x in (-1, 1):
        for z in (-1, 1):
            stud(k, d @ T(.121 * x, .135 * z, .005), .0052, .004, s['brass'], 6)
    # The receiver on its hooks.
    h = c @ T(-.178, .010, .010)
    k.tube(path([h @ Vector(q) for q in ((0, 0, -.076), (-.012, .002, -.040), (-.016, .002, 0), (-.012, .002, .040), (0, 0, .076))], 3), [.0125] * 4 + [.0105] * 5 + [.0125] * 4, 8, mat=s['bakelite'])
    for z in (-.082, .082):
        k.cyl(.026, .030, r2=.021, bevel=.005, seg=14, axis='X', m=h @ T(.006, 0, z), mat=s['bakelite'])
    for z in (-.044, .044):
        k.tube(path([c @ Vector(q) for q in ((-.148, .010, z), (-.186, -.004, z), (-.198, .002, z + .016))], 2), .0050, 5, mat=s['brass'])
    coil = [c @ Vector((-.170 + math.cos(t) * .011 + .012 * math.sin(t / 34), .030 + math.sin(t) * .011, -.082 - t * .0021)) for t in (i * .9 for i in range(46))]
    k.tube(coil, .0034, 4, mat=s['black'])
    # A reel of wire below, a loop aerial and a whip above.
    w = at(0, .112, -.222)
    k.cyl(.047, .200, bevel=0, seg=18, axis='X', m=w, mat=s['rope'])
    for sx in (-1, 1):
        k.cyl(.064, .010, bevel=.003, seg=20, axis='X', m=w @ T(.105 * sx, 0, 0), mat=s['steel'])
        k.box((.012, .040, .110), .003, 1, m=at(.122 * sx, .100, -.182), mat=s['steel'])
    k.tube(path([w @ Vector(q) for q in ((.120, 0, 0), (.146, 0, .010), (.146, .040, .022), (.170, .042, .022))], 2), .0058, 6, mat=s['steel'])
    l = c @ T(.052, -.010, .300)
    k.tube(circle(l @ R(90, 'X') @ R(180, 'Z'), 22, .108, 0), .0068, 7, closed=True, mat=s['brass'])
    k.tube(circle(l @ R(90, 'X') @ R(180, 'Z'), 20, .088, 0), .0032, 5, closed=True, mat=s['copper'])
    k.tube([l @ Vector((0, 0, -.134)), l @ Vector((0, 0, .118))], .0052, 6, mat=s['steel'])
    k.cyl(.018, .030, bevel=.004, seg=12, m=c @ T(.052, -.010, .176), mat=s['bakelite'])
    a = c @ T(-.112, -.030, .165)
    k.cyl(.012, .034, bevel=.003, seg=10, m=a @ T(0, 0, .010), mat=s['rubber'])
    k.tube([a @ Vector(q) for q in ((0, 0, .020), (-.004, .002, .180), (-.016, .012, .340), (-.040, .034, .480))], [.0040, .0030, .0024, .0016], 5, mat=s['dark'])
    stud(k, Matrix.Translation(a @ Vector((-.040, .034, .478))), .0062, .010, s['orange'], 8)


# ---------------------------------------------------------------- vests

@piece('cloth')
def belt(f, k, s):
    """Belt, leg loops, pouches and hooks. Every vest has it."""
    f.belt(lambda a: 1.015 - .012 * math.cos(math.radians(a)), .060, .007, s['pouch'])
    f.belt(lambda a: 1.015 - .012 * math.cos(math.radians(a)), .034, .004, s['strap'], lift=.011)
    for sx in (-1, 1):
        th = f.at('thigh_l') * .45 + f.at('calf_l') * .55
        gives(f.loop(.765, .040, .005, s['strap'], (th.x * sx, th.y), .12, slope=.025))
    for a, z, w, h, d in ((68, .975, .10, .12, .05), (-72, .985, .085, .10, .05), (118, .98, .11, .095, .05), (-122, .975, .12, .11, .055)):
        m = f.stick(a, z, .024)
        k.box((w, h, d), .014, 2, m=m, mat=s['pouch'])
        k.box((w + .006, h * .4, d + .006), .012, 1, m=m @ T(0, h * .32, 0), mat=s['leather'] if a > 0 else s['pouch'])
        bit(k, (.016, .03, .006), m @ T(0, h * .08, d / 2 + .003), s['strap'])
    for i, (a, col) in enumerate(((40, 'steel'), (48, 'orange'), (-46, 'steel'), (-53, 'orange'))):
        m = f.stick(a, .955, .026, tilt=6 * (i % 3) - 6)
        k.tube([m @ Vector((math.cos(t) * .017, math.sin(t) * .033, 0)) for t in (2 * math.pi * j / 14 for j in range(14))], .0042, 5, closed=True, mat=s[col])
    b = f.stick(0, 1.005, .018)
    k.box((.056, .044, .012), .005, 1, m=b, mat=s['steel'])
    k.torus(.022, .006, 16, 6, m=b @ T(0, -.036, .004), mat=s['orange'])


@piece('cloth')
def pads(f, k, s):
    """Knee pads, gaiters and a computer on the left arm."""
    for sx, S_ in ((1, 'l'), (-1, 'r')):
        kn, ft = f.at(f'calf_{S_}'), f.at(f'foot_{S_}')
        ax = (kn.x, kn.y)
        # A hard shell on rubber, with two grooves so that it doesn't look like an eye.
        p, _ = f.around(8 * sx, kn.z + .005, ax, .3)
        m = Matrix.Translation(p + Vector((0, .006, 0))) @ R(8 * sx, 'Z') @ R(90, 'X')
        dome = m @ T(0, 0, .009) @ S(.050, .066, .030)
        k.ball(1, 12, 2, m=m @ S(.064, .082, .026), cut=(0, 90), mat=s['rubber'], bone=f'calf_{S_}')
        k.ball(1, 12, 3, m=dome, cut=(14, 90), mat=s['hat'], bone=f'calf_{S_}')
        for y in (-.34, .34):
            x = math.sqrt(.93 - y * y)
            k.tube([dome @ Vector((x * t, y, math.sqrt(max(0, 1 - y * y - (x * t) ** 2)))) for t in (-1, -.5, 0, .5, 1)], .0045, 4, mat=s['dark'], bone=f'calf_{S_}')
        for dz in (.045, -.045):
            rough = np.array([(f.around(a, kn.z + dz, ax, .14)[0] - Vector((*ax, kn.z + dz))).length for a in range(0, 360, 30)])
            r = np.maximum(rough, (np.roll(rough, 1) + rough * 2 + np.roll(rough, -1)) / 4) + .004
            out = [Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0)) for a in range(0, 360, 30)]
            gives(k.ribbon([Vector((*ax, kn.z + dz)) + d * q for d, q in zip(out, r)], out, .022, .004, closed=True, lift=.002, mat=s['strap']), f'calf_{S_}')
        # The gaiter: rounds down the leg, so many that wide trousers don't bulge out between two of them. The last one lies on the shoe in front.
        ahead = f.at(f'ball_{S_}') - ft
        ahead = Vector((ahead.x, ahead.y, 0)).normalized()

        def width(a, z, c):
            # From close by, or it finds the other shoe.
            return (f.around(a, z, (c.x, c.y), .16 if z > .15 else .11)[0] - Vector((c.x, c.y, z))).length
        secs = []
        last = 9
        for i in range(last + 1):
            u, z = i / last, .385 - i * .325 / last
            c = kn.lerp(ft, (kn.z - z) / (kn.z - ft.z))
            ring = []
            for j in range(14):
                a = math.radians(j * 360 / 14)
                q = Vector((math.sin(a), -math.cos(a), 0)) * (max(width(math.degrees(a), z, c), .052 + .012 * u) + .012 + .003 * math.sin(j * 2.1 + i * .95))
                h = z
                if i == last and math.cos(a) > .4:
                    q = ahead * .098 * math.cos(a) + ahead.cross(UP) * -.046 * math.sin(a)
                    h = max(z, f.ray((c.x + q.x, c.y + q.y, .115), -UP, f.whole)[0].z + .008)
                if z < .16:
                    # Outside the hem of the trousers, wherever that hangs.
                    b = math.degrees(math.atan2(q.x, -q.y))
                    q *= max(1, (max(width(b, y, c) for y in (.090, .102, .114, .126)) + .008) / q.length)
                ring.append(Vector((c.x + q.x, c.y + q.y, h)))
            secs.append(ring)
        k.loft(secs, cap=False, mat=s['pack'])
        gives(k.tube(secs[0], .006, 4, closed=True, mat=s['strap']))
        for i in (2, 5):
            c = sum(secs[i], Vector()) / 14
            gives(k.ribbon(secs[i], [p - c for p in secs[i]], .020, .004, closed=True, lift=.002, mat=s['leather']))
    el, wr = f.at('lowerarm_l'), f.at('hand_l')
    d = (wr - el).normalized()
    up = Vector((.55, -.1, .8))
    up = (up - d * up.dot(d)).normalized()
    m = Matrix.Translation(el.lerp(wr, .60)) @ Matrix((d.cross(up), d, up)).transposed().to_4x4()
    p, _ = f.ray(m @ Vector((0, 0, .3)), -up, f.whole)
    h = (m.inverted() @ p).z
    k.box((.062, .098, .022), .006, 1, m=m @ T(0, 0, h + .010), mat=s['dark'], bone='lowerarm_l')
    k.box((.044, .060, .004), 0, m=m @ T(0, .006, h + .022), mat=s['screen'], bone='lowerarm_l')
    k.cyl(.007, .010, seg=10, m=m @ T(.018, -.036, h + .024), mat=s['orange'], bone='lowerarm_l')


def shoulder(f, sx, grow=1.0, out=0.0):
    """The matrix of a dome over a shoulder, and the arm it moves with."""
    j = f.at('upperarm_l')
    return Matrix.Translation(Vector(((j.x + .022 + out) * sx, j.y, j.z - .012))) @ R(38 * sx, 'Y') @ S(.092 * grow, .088 * grow, .074 * grow), 'upperarm_l' if sx > 0 else 'upperarm_r'


@piece('cloth')
def cap(f, k, s):
    """A shoulder cap on the left, where the rifle doesn't sit."""
    m, bone = shoulder(f, 1)
    k.ball(1, 22, 7, m=m, cut=(-8, 90), mat=s['hat'], bone=bone)
    k.tube(circle(m, 22, .99, -.13), .006, 5, closed=True, mat=s['dark'], bone=bone)
    k.box((.030, .062, .006), .002, 1, m=on(m, 0, 90, .001), mat=s['orange'], bone=bone)


def brink(a, top=1.262, deep=.080):
    """The upper edge of a vest's round part at this azimuth: it dips under the arms."""
    a = abs((a + 180) % 360 - 180)
    return top - deep * max(0, 1 - ((a - 92) / 30) ** 2) ** .75


def bodice(f, k, mat, thick, rows=0, puff=.012, gap=13, z0=1.045, lift=.003, high=1.415, wide=1.0, edge=None):
    """The cloth of a vest: a round part with deep armholes, a chest open down the middle, a back."""
    wave = (lambda n: lambda u, v: puff * abs(math.sin(math.pi * n * v)) ** .55 * min(1, 12 * min(u, 1 - u))) if rows else lambda n: None
    # Closer together where the edge bends.
    half = sorted({gap, *np.arange(24, 60, 12), *np.arange(60, 125, 5.4), *np.arange(136, 180, 12), 180})
    az = half + [360 - a for a in half[-2::-1]]
    turn = lambda u: float(np.interp(u, np.linspace(0, 1, len(az)), az))
    f.panel(lambda u, v: f.chest(turn(u), z0 + (brink(turn(u)) - z0) * v), len(az) - 1, max(3, rows * 3), thick, mat, lift, bulge=wave(rows))
    top = max(2, round(rows * .75))
    trim = lambda u, v: (u * (1 - .30 * v ** 2), v)
    for flip in (False, True):
        f.plate(360 - gap if flip else gap, 360 - 62 * wide if flip else 62 * wide, 1.262, high, thick, mat, 7, max(3, top * 3), lift, cut=trim, bulge=wave(top))
    f.plate(122, 238, 1.262, high + .015, thick, mat, 12, max(3, top * 3), lift, cut=lambda u, v: (.5 + (u - .5) * (1 - .22 * v ** 2), v), bulge=wave(top))
    # A rolled edge round each armhole, from the chest down under the arm and up the back.
    front = [((gap + (62 * wide - gap) * (1 - .30 * v * v)), 1.262 + (high - 1.262) * v) for v in (.96, .72, .48, .24)]
    rear = [(180 - 58 * (1 - .22 * v * v), 1.262 + (high + .015 - 1.262) * v) for v in (.24, .48, .72, .96)]
    under = [(a, brink(a)) for a in np.arange(62, 123, 6)]
    for sx in (-1, 1):
        line = [(lambda q: q[0] + q[1] * (lift + thick * .6))(f.chest(a * sx, z)) for a, z in front + under + rear]
        k.tube(f.smooth(line, 1), .0052, 5, mat=edge or mat)


@piece('cloth')
def padded(f, k, s):
    """The free vest: quilted cloth, three pouches, a radio."""
    bodice(f, k, s['pouch'], .007, 5)
    for sx in (-1, 1):
        f.over(.098 * sx, .092 * sx, 10, 165, .062, .012, s['pouch'], lift=.003, n=14)
    f.belt(lambda a: brink(a, 1.250, .062), .042, .006, s['strap'], lift=.018)
    rig(f, k, s, .036)


def rig(f, k, s, out, radio=True):
    """Pouches on a chest strap."""
    for a, w, h in ((-31, .078, .125), (-1, .078, .125), (29, .078, .125)):
        m = f.stick(a, 1.185, out)
        k.box((w, h, .036), .010, 2, m=m, mat=s['leather'])
        k.box((w + .005, h * .38, .041), .010, 1, m=m @ T(0, h * .33, 0), mat=s['leather'])
        bit(k, (.018, .034, .006), m @ T(0, h * .10, .021), s['strap'])
    if radio:
        m = f.stick(34, 1.375, out + .004, tilt=-8)
        k.box((.050, .088, .030), .006, 1, m=m, mat=s['dark'])
        k.box((.034, .022, .004), 0, m=m @ T(0, .016, .016), mat=s['screen'])
        k.cyl(.006, .012, seg=8, m=m @ T(.014, .050, 0) @ R(90, 'X'), mat=s['steel'])
        k.tube([m @ Vector((-.016, .040, 0)), m @ Vector((-.018, .14, -.004)), m @ Vector((-.024, .24, -.016))], [.0036, .0026, .0016], 5, mat=s['dark'])


def rim(f, k, ring, r, mat, **o):
    k.tube(ring, r, 6, closed=True, mat=mat, **o)


def breast(f, k, s, mat, edge, lift, z0=1.12, z1=1.415, half=52, thick=.010, ridge=.010, rear=False):
    """A stiff plate shaped like a chest, with a rolled rim."""
    mid = 180 if rear else 0

    def cut(u, v):
        # Room for neck and arms.
        x = 2 * u - 1
        return .5 + x / 2 * (1 - .34 * max(0, v - .45) ** 1.5 / .41), v - .16 * v ** 6 * (1 - x * x) ** 2 + .05 * (1 - v) ** 4 * (1 - x * x)
    at = lambda u, v: f.chest(mid - half + 2 * half * cut(u, v)[0], z0 + (z1 - z0) * cut(u, v)[1])
    lump = lambda u, v: ridge * (1 - abs(2 * u - 1)) ** 2
    f.panel(at, 14, 7, thick, mat, lift, bulge=lump)
    border = [(i / 14, 0) for i in range(14)] + [(1, j / 7) for j in range(7)] + [(1 - i / 14, 1) for i in range(14)] + [(0, 1 - j / 7) for j in range(7)]
    rim(f, k, [(lambda q: q[0] + q[1] * (lift + thick * .55 + lump(u, v)))(at(u, v)) for u, v in border], .0066, edge)
    return at


@piece('cloth')
def plates(f, k, s):
    """What holds the road sign, and a steel plate behind."""
    bodice(f, k, s['pouch'], .006)
    breast(f, k, s, s['steel'], s['dark'], .012, rear=True)
    for sx in (-1, 1):
        f.over(.092 * sx, .088 * sx, 6, 168, .050, .010, s['strap'], lift=.006, n=14)
        for z in (1.095, 1.152):
            ps, qs = zip(*(f.chest(a * sx, z) for a in range(48, 136, 11)))
            k.ribbon(ps, qs, .032, .005, lift=.012, mat=s['strap'])
            bit(k, (.022, .040, .010), f.stick(74 * sx, z, .019), s['steel'])


@piece('spine_03')
def sign(f, k, s):
    """A road sign, bent to fit: no entry. It moves as a whole, a chest beneath it or not."""
    zc, r = 1.262, .148

    def disc(u, v, grow=1.0):
        # u runs round the sign, v from its middle to its rim.
        t, q = 2 * math.pi * u, r * grow * (.02 + .98 * v)
        x, z = math.sin(t) * q, zc + math.cos(t) * q
        a = math.degrees(x / .158)
        p, n = f.chest(a, z)
        # Stiffer than a chest: it bends round it but not into it.
        flat, _ = f.chest(a, zc)
        p = Vector((p.x, min(p.y, flat.y + .006), p.z))
        return p, Vector((n.x, n.y, n.z * .35)).normalized()
    dent = lambda u, v: .004 * math.sin(u * 19) * v * v
    f.panel(disc, 30, 4, .006, s['sign'], .016, bulge=dent)
    rim(f, k, [(lambda q: q[0] + q[1] * (.021 + dent(i / 30, 1)))(disc(i / 30, 1)) for i in range(30)], .0062, s['steel'])
    f.panel(lambda u, v: disc(u, .905 + .055 * v), 30, 1, .0014, s['white'], .0215)

    def bar(u, v):
        x, z = (u - .5) * .205, zc + (v - .5) * .052
        q = math.hypot(x, z - zc)
        return disc((math.atan2(x, z - zc) / (2 * math.pi)) % 1, max(0, (q / r - .02) / .98))
    f.panel(bar, 12, 2, .0016, s['white'], .0218)
    # Two bolts, and three holes somebody else paid for.
    for x, z in ((0, .100), (0, -.100)):
        p, q = disc((math.atan2(x, z) / (2 * math.pi)) % 1, math.hypot(x, z) / r)
        stud(k, frame(p + q * .021, q), .0095, .007, s['steel'])
    for x, z in ((-.072, .058), (.050, -.070), (.086, .046)):
        p, q = disc((math.atan2(x, z) / (2 * math.pi)) % 1, math.hypot(x, z) / r)
        m = frame(p + q * .0222, q)
        k.torus(.0072, .0024, 9, 4, m=m, mat=s['steel'])
        k.cyl(.0066, .0012, bevel=0, seg=8, m=m, mat=s['black'])


def breast_at(f, z0=1.12, z1=1.415, half=52):
    """Places on the front plate, as `breast` shapes it."""
    return lambda u, v: f.chest(-half + 2 * half * (.5 + (u - .5) * (1 - .34 * max(0, v - .45) ** 1.5 / .41)), z0 + (z1 - z0) * v)


@piece('cloth')
def ceramic(f, k, s):
    """A bathroom wall: white tiles in grout, a blue row, and the duck."""
    bodice(f, k, s['grout'], .011, gap=.4, z0=1.050, high=1.396)
    for sx in (-1, 1):
        f.over(.094 * sx, .090 * sx, 4, 170, .056, .010, s['strap'], lift=.004, n=14)
    wide, tall, joint = .066, .046, .0045

    def row(i, z, lo, hi):
        """Tiles from one azimuth to the other, cut where the wall ends."""
        az = np.linspace(lo, hi, 91)
        ps = [f.chest(a, z)[0] for a in az]
        run = np.concatenate([[0], np.cumsum([(q - p).length for p, q in zip(ps, ps[1:])])])
        mid = run[-1] / 2 + (wide / 2 if i % 2 else 0)
        j = -math.ceil(mid / wide) - 1
        while mid + j * wide < run[-1]:
            a, b = max(0, mid + j * wide), min(run[-1], mid + (j + 1) * wide)
            j += 1
            at = float(np.interp((a + b) / 2, run, az))
            if b - a < .020 or (i, j) in ((1, -1), (3, 3)) or z < 1.27 and z + tall / 2 > brink(at) + .03:
                continue
            m = f.stick(at, z, .0140, level=.85)
            blue = i == 4 and j % 2 == 0
            # Further out than the wall they are measured on, so a little wider.
            k.box(((b - a) * 1.09 - joint, tall - joint, .010), 0, m=m, mat=s['duck' if (i, j) == (2, 2) else 'tileblue' if blue else 'tile'])
    for i in range(7):
        z = 1.076 + tall * i
        if z < 1.27:
            row(i, z, -180, 180)
        else:
            t = (z - 1.27) / .1
            row(i, z, -55 + 13 * t, 55 - 13 * t)
            row(i, z, 128 + 9 * t, 232 - 9 * t)
    for sx in (-1, 1):
        g, bone = shoulder(f, sx, 1.02)
        k.ball(1, 18, 5, m=g, cut=(-14, 90), mat=s['grout'], bone=bone)
        for i, (el, n) in enumerate(((64, 6), (35, 10), (5, 12))):
            for j in range(n):
                a = 360 * (j + .5 * (i % 2)) / n
                k.box((.046 - .004 * (i == 0), .042, .010), 0, m=on(g, a, el, .004), mat=s['tileblue' if i == 1 and j % 2 else 'tile'], bone=bone)
    # The duck, strapped to the left shoulder.
    b = T(.158, .004, 1.492) @ R(14, 'Z') @ R(5, 'Y')
    o = dict(mat=s['duck'], bone='clavicle_l')
    k.ball(1, 18, 9, m=b @ T(0, .004, .022) @ S(.034, .046, .029), **o)
    k.ball(.0245, 16, 10, m=b @ T(0, -.026, .062), **o)
    k.prism([(.028, .020), (.052, .044), (.058, .052), (.040, .050), (.020, .042)], .026, .006, 1, m=b, **o)
    for sx in (-1, 1):
        k.ball(1, 10, 6, m=b @ T(.031 * sx, .010, .026) @ R(-14, 'X') @ S(.008, .025, .015), **o)
        k.ball(.0042, 8, 5, m=b @ T(.0145 * sx, -.0445, .069), mat=s['black'], bone='clavicle_l')
    k.ball(1, 12, 6, m=b @ T(0, -.050, .058) @ S(.013, .016, .0055), mat=s['orange'], bone='clavicle_l')
    k.ribbon([b @ Vector((math.sin(t) * .0375, .006, .022 + math.cos(t) * .0325)) for t in (math.radians(a) for a in range(-125, 126, 25))],
             [b.to_3x3() @ Vector((math.sin(math.radians(a)), 0, math.cos(math.radians(a)))) for a in range(-125, 126, 25)], .013, .0025, mat=s['strap'], bone='clavicle_l')


@piece('cloth')
def plated(f, k, s):
    """A cast iron stove, worn: chest, belly with its door, shoulders, thighs and collar."""
    bodice(f, k, s['rubber'], .006)
    breast(f, k, s, s['iron'], s['brass'], .016, z0=1.165, half=58, ridge=.024)
    breast(f, k, s, s['iron'], s['brass'], .014, z0=1.165, half=56, rear=True)
    at = breast_at(f, 1.165, half=58)
    # Belly in bands that slide over each other.
    for i in range(4):
        z = 1.178 - .044 * i
        for mid in (0, 180):
            f.plate(mid - 64, mid + 64, z - .054, z, .007, s['iron'], 14, 2, .010 + .0025 * (3 - i), bulge=lambda u, v: .012 * (1 - abs(2 * u - 1)) ** 2 + .003 * (1 - v))
            for a in (-52, 52):
                stud(k, f.stick(mid + a, z - .030, .021 + .0025 * (3 - i)), .0062, .005, s['brass'])
    # The stove's door, still warm.
    m = f.stick(0, 1.094, .038, level=.6)
    k.box((.118, .084, .014), .006, 1, m=m, mat=s['iron'])
    k.box((.092, .056, .006), 0, m=m @ T(0, 0, .0060), mat=s['ember'])
    for i in range(6):
        bit(k, (.0070, .062, .008), m @ T(-.0385 + .0154 * i, 0, .0100), s['iron'])
    for y in (-.033, .033):
        bit(k, (.106, .0080, .010), m @ T(0, y, .0100), s['brass'])
    for y in (-.022, .022):
        k.cyl(.0062, .020, bevel=.001, seg=8, axis='Y', m=m @ T(-.062, y, .006), mat=s['brass'])
    k.tube(path([m @ Vector(q) for q in ((.052, -.014, .010), (.054, -.014, .026), (.054, .014, .026), (.052, .014, .010))], 2), .0046, 5, mat=s['brass'])
    # A lift's wheel in brass on the heart.
    p, q = at(.70, .56)
    m = frame(p + q * .034, q)
    k.torus(.030, .0045, 20, 5, m=m, mat=s['brass'])
    k.cyl(.010, .008, bevel=0, seg=10, m=m, mat=s['brass'])
    for i in range(5):
        k.tube([m @ R(72 * i, 'Z') @ Vector((.008, 0, 0)), m @ R(72 * i, 'Z') @ Vector((.030, 0, 0))], .0034, 4, cap=False, mat=s['brass'])
    # Collar.
    n = f.at('neck_01')

    def gorget(u, v):
        a = 2 * math.pi * u
        r = 1.28 - .42 * v + .10 * v * v
        front = .5 + .5 * math.cos(a)
        return Vector((math.sin(a) * .102 * r, n.y - .004 - math.cos(a) * .098 * r, 1.448 - .020 * front * (1 - v) + (.066 - .018 * front) * v)), Vector((math.sin(a), -math.cos(a), .5)).normalized()
    f.panel(gorget, 24, 3, .006, s['iron'], 0, back=True)
    k.tube([gorget(i / 24, 1)[0] + Vector((0, 0, .002)) for i in range(24)], .0062, 5, closed=True, mat=s['brass'])
    for sx in (-1, 1):
        g, bone = shoulder(f, sx, 1.16, .004)
        k.ball(1, 22, 7, m=g, cut=(-4, 90), mat=s['iron'], bone=bone)
        k.tube(circle(g, 22, 1.0, -.06), .0070, 6, closed=True, mat=s['brass'], bone=bone)
        k.tube([on(g, 90 * sx, 4 + 14 * i, .001).translation for i in range(7)] + [on(g, -90 * sx, 88 - 14 * i, .001).translation for i in range(4)], .0060, 5, mat=s['brass'], bone=bone)
        for i in (1, 2):
            q = g @ T(0, 0, -.30 * i) @ S(1 - .05 * i, 1 - .05 * i, 1)
            k.lathe([(.97, -.24), (1.0, -.05), (.96, .12)], 22, m=q, mat=s['iron'], bone=bone)
            k.tube(circle(q, 22, .975, -.24), .0052, 5, closed=True, mat=s['brass'], bone=bone)
        # Plates on the thighs.
        h, c = f.at('thigh_l'), f.at('calf_l')
        side = 'thigh_l' if sx > 0 else 'thigh_r'
        for i in range(3):
            z = .935 - .068 * i
            ax = h.lerp(c, (h.z - z) / (h.z - c.z))
            r = .118 - .004 * i

            def tasset(u, v, z=z, ax=ax, r=r):
                a = math.radians((8 + (-46 + 104 * u)) * sx)
                w = r + .008 * (1 - v)
                return Vector((ax.x * sx + math.sin(a) * w, ax.y - .010 - math.cos(a) * w * 1.06, z - .080 + .084 * v)), Vector((math.sin(a), -math.cos(a), .1)).normalized()
            f.panel(tasset, 8, 2, .006, s['iron'], .004 + .003 * (2 - i), back=True, bone=side)
            k.tube([(lambda q: q[0] + q[1] * (.008 + .003 * (2 - i)))(tasset(j / 8, 0)) for j in range(9)], .0050, 5, mat=s['brass'], bone=side)


@piece('cloth')
def doctor(f, k, s):
    """The vest of Dr. Seva's helpers: canvas, glowing vials, a stethoscope, a leather bag."""
    # Far enough out to hide the straps of a rucksack: they go under a coat.
    bodice(f, k, s['canvas'], .009, high=1.42, lift=.008)
    # Lapels in green, brass buttons.
    for sx in (-1, 1):
        f.over(.098 * sx, .092 * sx, 8, 165, .066, .012, s['canvas'], lift=.008, n=14)
        f.plate(12 * sx, 23 * sx, 1.05, 1.40, .004, s['green'], 2, 9, .017)
    for z in (1.08, 1.15, 1.22, 1.29):
        stud(k, f.stick(-17, z, .021), .0080, .004, s['brass'], 8)
    # A green cross on the heart, one on the left arm.
    m = f.stick(41, 1.355, .019, level=.7)
    k.box((.062, .062, .004), .010, 1, m=m, mat=s['cream'])
    for w, h in ((.046, .016), (.016, .046)):
        bit(k, (w, h, .0045), m @ T(0, 0, .0022), s['green'])
    g, bone = shoulder(f, 1, 1.05)
    k.ball(1, 20, 6, m=g, cut=(-4, 90), mat=s['canvas'], bone=bone)
    k.tube(circle(g, 20, 1.0, -.07), .0060, 5, closed=True, mat=s['green'], bone=bone)
    for w, h in ((.062, .021), (.021, .062)):
        bit(k, (w, h, .005), on(g, 90, 58, .002), s['green'])
    # Vials in a belt across the chest.
    way = [(-46, 1.385), (-30, 1.335), (-12, 1.275), (8, 1.210), (28, 1.150), (48, 1.105), (70, 1.075)]
    line = path([Vector((a, z, 0)) for a, z in way], 4)
    ps, qs = zip(*(f.chest(q.x, q.y) for q in line))
    k.ribbon(ps, qs, .058, .006, lift=.020, mat=s['leather'])
    colours = ('ember', 'visor', 'spark', 'lamp', 'screen', 'ember', 'visor', 'spark')
    for i in range(8):
        j = 2 + round(i * 2.75)
        p, q = ps[j], qs[j]
        m = frame(p + q * .034, q, (ps[j + 1] - ps[j - 1]).cross(q) * -1)
        if m.col[1].z < 0:
            m = m @ R(180, 'Z')
        k.lathe([(0, -.040), (.0080, -.039), (.0112, -.033), (.0112, .022), (0, .022)], 10, m=m @ R(-90, 'X'), mat=s[colours[i]])
        k.cyl(.0095, .014, bevel=0, seg=8, axis='Y', m=m @ T(0, .029, 0), mat=s['steel'])
        k.torus(.0128, .0030, 10, 4, m=m @ T(0, -.004, 0) @ R(90, 'X'), mat=s['strap'])
    # Stethoscope.
    hang = [(26, 1.300), (24, 1.350), (28, 1.400)]
    left = [(lambda q: q[0] + q[1] * .022)(f.chest(a, z)) for a, z in hang]
    neck = f.at('neck_01')
    ring = [Vector((math.sin(a) * .098, neck.y + .004 - math.cos(a) * .094, 1.476 + .016 * -math.cos(a))) for a in (math.radians(q) for q in (52, 90, 135, 180, 225, 270, 308))]
    right = [(lambda q: q[0] + q[1] * .022)(f.chest(a, z)) for a, z in ((-28, 1.400), (-23, 1.345), (-20, 1.290), (-14, 1.245), (-6, 1.262), (-4, 1.300))]
    k.tube(path(left + ring + right, 3), .0062, 6, mat=s['black'])
    p, q = f.chest(-4, 1.312)
    k.cyl(.0190, .010, r2=.016, bevel=.002, seg=16, m=frame(p + q * .024, q), mat=s['steel'])
    # The bag on the left hip, rolls of bandage on the right.
    m = f.stick(92, .940, .052)
    k.box((.150, .110, .085), .022, 2, m=m, taper=(1, .9), mat=s['leather'])
    k.box((.154, .020, .030), .006, 1, m=m @ T(0, .056, 0), mat=s['brass'])
    k.tube(path([m @ Vector(q) for q in ((-.034, .062, 0), (-.030, .092, 0), (.030, .092, 0), (.034, .062, 0))], 2), .0062, 6, mat=s['leather'])
    for w, h in ((.040, .014), (.014, .040)):
        bit(k, (w, h, .004), m @ T(0, -.012, .044), s['cream'])
    for a in (-32, -20):
        m = f.stick(a, .985, .044)
        k.cyl(.024, .056, bevel=.004, seg=14, axis='X', m=m, mat=s['canvas'])
        k.cyl(.0085, .057, bevel=0, seg=8, axis='X', m=m, mat=s['black'])


def cartridge(k, s, m, r=.0092, L=.074):
    """A round, its tip along +Y."""
    k.lathe([(r, -L * .5), (r, L * .16), (r * .72, L * .26), (0, L * .5)], 6, m=m @ R(-90, 'X'), mat=s['brass'])


@piece('cloth')
def band(f, k, s):
    """Two cartridge belts crossed over the chest, a third round the waist, and a bugle."""
    bodice(f, k, s['leather'], .007, gap=16)
    for sx in (-1, 1):
        f.over(.094 * sx, .090 * sx, 6, 168, .048, .010, s['leather'], lift=.004, n=14)
    for sx in (-1, 1):
        way = [(-58, 1.415), (-44, 1.375), (-24, 1.300), (0, 1.225), (24, 1.155), (48, 1.100), (76, 1.070), (104, 1.075), (128, 1.10)]
        line = path([Vector((a * sx, z, 0)) for a, z in way], 5)
        ps, qs = zip(*(f.chest(q.x, q.y) for q in line))
        up = .014 + .012 * (sx > 0)
        k.ribbon(ps, qs, .070, .006, lift=up, mat=s['tan'])
        # A round every two centimetres.
        run, last = 0.0, -1.0
        for j in range(1, len(ps) - 1):
            run += (ps[j] - ps[j - 1]).length
            steps = int(run / .0215) - int(max(last, 0) / .0215)
            for t in range(max(0, steps)):
                g = (int(max(last, 0) / .0215) + 1 + t) * .0215
                u = 1 - (run - g) / max(1e-6, (ps[j] - ps[j - 1]).length)
                p, q = ps[j - 1].lerp(ps[j], u), qs[j - 1].lerp(qs[j], u).normalized()
                along = (ps[j + 1] - ps[j - 1]).normalized()
                m = frame(p + q * (up + .0145), q, along.cross(q) * (1 if sx < 0 else -1))
                if m.col[1].z < 0:
                    m = m @ R(180, 'Z')
                cartridge(k, s, m)
            last = run
        k.ribbon(ps, qs, .020, .003, lift=up + .0215, mat=s['tan'])
    for a in list(range(-78, -14, 6)) + list(range(18, 58, 6)):
        cartridge(k, s, f.stick(a, 1.018, .030), .0088, .066)
    # A medal where the belts cross.
    m = f.stick(0, 1.228, .054, level=.6)
    k.lathe([(.044, -.012), (.047, 0), (.043, .006), (.036, .004), (0, .005)], 24, m=m, mat=s['brass'])
    star = [(math.sin(math.pi * i / 5) * (.030 if i % 2 == 0 else .0125), math.cos(math.pi * i / 5) * (.030 if i % 2 == 0 else .0125)) for i in range(10)]
    k.prism(star, .006, 0, m=m @ T(0, 0, .006), axis='Z', mat=s['copper'])
    # The bugle on the left hip.
    b = f.stick(98, .955, .046) @ R(-28, 'Z')
    loop = [(-.105, .012, 0), (-.050, .020, .006), (.050, .022, .010), (.082, .004, .006), (.050, -.018, 0), (-.045, -.018, -.004), (-.066, .000, .000), (-.040, .018, -.008), (.060, .020, -.010), (.120, .020, -.010)]
    q = path([b @ Vector(v) for v in loop], 3)
    k.tube(q, [.0068 + .0065 * max(0, (i / (len(q) - 1)) - .55) for i in range(len(q))], 7, mat=s['brass'])
    d = (q[-1] - q[-2]).normalized()
    k.lathe([(.0095, -.004), (.0130, .020), (.0230, .040), (.0430, .054), (.0450, .054), (.0445, .051), (.0225, .035), (.0110, .016), (0, .010)], 18, m=frame(q[-1], d), mat=s['brass'])
    k.lathe([(.0040, 0), (.0100, .010), (.0110, .016), (.0060, .012), (0, .008)], 10, m=frame(q[0], q[0] - q[1]), mat=s['steel'])
    k.tube(path([q[6], b @ Vector((.030, .068, .010)), q[14]], 4), .0050, 5, mat=s['felt'])


@piece('cloth')
def coils(f, k, s):
    """Copper wound round a rubber vest, and a spark coil on either shoulder."""
    bodice(f, k, s['rubber'], .010, 4, .006)
    for sx in (-1, 1):
        f.over(.096 * sx, .092 * sx, 6, 168, .060, .012, s['rubber'], lift=.004, n=14)
    # One long winding.
    turns, n = 7, 32
    way = []
    for i in range(turns * n + 1):
        a = 360 * (i % n) / n
        p, q = f.chest(a, 1.075 + (brink(a, 1.226) - 1.075) * i / (turns * n))
        way.append(p + q * .0255)
    k.tube(way, .0088, 5, mat=s['copper'])
    for at in (lambda a: 1.056, lambda a: brink(a, 1.246)):
        f.belt(at, .026, .010, s['bakelite'], lift=.012, n=48)
    for a in (-52, 52, 128, -128):
        k.box((.024, .200, .016), .005, 1, m=f.stick(a, 1.151, .032), mat=s['bakelite'])
    # A meter on the chest.
    m = f.stick(0, 1.345, .022, level=.6)
    k.cyl(.036, .022, bevel=.004, seg=20, m=m, mat=s['bakelite'])
    k.cyl(.029, .002, bevel=0, seg=18, m=m @ T(0, 0, .0115), mat=s['screen'])
    k.prism([(-.0026, -.006), (.0026, -.006), (.0008, .024), (-.0008, .024)], .0016, 0, m=m @ T(0, 0, .0132) @ R(-38, 'Z'), axis='Z', mat=s['red'])
    k.lathe([(.0290, .0110), (.0330, .0120), (.0320, .0155), (.0280, .0150)], 20, m=m, mat=s['brass'])
    for sx in (-1, 1):
        bone = 'clavicle_l' if sx > 0 else 'clavicle_r'
        g = T(.150 * sx, -.004, 1.462) @ R(16 * sx, 'Y')
        k.cyl(.036, .018, bevel=.004, seg=16, m=g, mat=s['bakelite'], bone=bone)
        k.lathe([(.0210, .008), (.0210, .082)], 14, m=g, mat=s['copper'], bone=bone)
        for i in range(9):
            k.torus(.0215, .0040, 12, 4, m=g @ T(0, 0, .014 + .0078 * i), mat=s['copper'], bone=bone)
        k.torus(.0290, .0125, 20, 8, m=g @ T(0, 0, .096), mat=s['steel'], bone=bone)
        k.ball(.0135, 12, 7, m=g @ T(0, 0, .112), mat=s['spark'], bone=bone)
        p, q = f.chest(26 * sx, 1.36)
        k.tube(path([m @ Vector((.030 * sx, .004, 0)), p + q * .020, g @ Vector((-.012 * sx, -.036, .000))], 4), .0060, 6, mat=s['red' if sx < 0 else 'black'])
        k.tube(path([g @ Vector((0, .030, .004)), T(.150 * sx, .092, 1.40).translation, f.chest(128 * sx, 1.27)[0] + f.chest(128 * sx, 1.27)[1] * .024], 4), .0060, 6, mat=s['copper'])


@piece('cloth')
def blast(f, k, s):
    """Bricks that go off outwards when the shield breaks."""
    bodice(f, k, s['pouch'], .007)
    for sx in (-1, 1):
        f.over(.094 * sx, .090 * sx, 6, 168, .056, .010, s['strap'], lift=.004, n=14)
    heads = []

    def brick(m, w=.088, h=.062, d=.040, bone=None):
        o = dict(bone=bone) if bone else {}
        k.box((w, h, d), .006, 1, m=m, mat=s['hazard'], **o)
        k.box((w * .30, h + .004, d + .002), .004, 1, m=m, mat=s['dark'], **o)
        k.lathe([(.0135, 0), (.0135, .008), (.0105, .011), (0, .011)], 10, m=m @ T(0, 0, d / 2), mat=s['red'], **o)
        k.lathe([(.0060, 0), (.0060, .004), (0, .005)], 8, m=m @ T(0, 0, d / 2 + .010), mat=s['ember'], **o)
        return m @ Vector((0, h * .3, d / 2 + .004))
    for z, ways in ((1.092, (-56, -19, 19, 56, 92, -92)), (1.166, (-56, -19, 19, 56, 92, -92)), (1.240, (-54, -18, 18, 54))):
        heads.append([brick(f.stick(a, min(z, brink(a) - .034), .034, level=.5)) for a in sorted(ways)])
    heads.append([brick(f.stick(a, 1.318, .032, level=.7) @ R(6 if a > 0 else -6, 'Z')) for a in (-36, 36)])
    for sx in (-1, 1):
        g, bone = shoulder(f, sx, .96)
        k.ball(1, 18, 5, m=g, cut=(6, 90), mat=s['pouch'], bone=bone)
        for a, el in ((90 * sx, 28), (90 * sx, 80)):
            brick(on(g, a, el, .016), .078, .054, .034, bone)
    # Wires from brick to brick, and the box that sets them off.
    for row, col in zip(heads, ('red', 'black', 'red', 'black')):
        for a, b in zip(row, row[1:]):
            c = (a + b) / 2
            out = Vector((c.x, c.y - f.AXIS, 0)).normalized()
            k.tube(path([a, c + out * .022 - UP * .012, b], 3), .0032, 5, mat=s[col])
    m = f.stick(0, 1.345, .024, level=.6)
    k.box((.062, .046, .030), .006, 1, m=m, mat=s['dark'])
    k.cyl(.0110, .012, bevel=.002, seg=12, m=m @ T(-.014, 0, .020), mat=s['red'])
    k.box((.016, .016, .003), 0, m=m @ T(.014, 0, .0160), mat=s['ember'])
    for sx in (-1, 1):
        k.tube(path([m @ Vector((.028 * sx, -.016, .004)), m @ Vector((.044 * sx, -.050, .010)), heads[2][1 if sx < 0 else 2]], 3), .0036, 5, mat=s['red' if sx < 0 else 'black'])


# ---------------------------------------------------------------- pictures

def tris(k):
    out = {}
    for ob in k.parts:
        if ob['node'] != 'body':
            out[ob['node']] = out.get(ob['node'], 0) + sum(len(p.vertices) - 2 for p in ob.data.polygons)
    return out


def layout(sc, f, sets, path, views, size=(420, 520), samples=10):
    """Every set of pieces on a lifter of its own; one row of pictures for every view."""
    n, w, h = len(sets), size[0], size[1]
    step = 1.6
    for i, names in enumerate(sets):
        for ob in f.k.parts:
            if ob['node'] == 'body' or ob['node'] in names:
                c = bpy.data.objects.new('c', ob.data)
                c.matrix_world = T(i * step, 0, 0)
                sc.collection.objects.link(c)
    for ob in f.k.parts:
        ob.hide_render = True
    bl.studio(sc)
    im = Image.new('RGB', (w * n, h * len(views)))
    for r, (loc, at, lens_) in enumerate(views):
        for i in range(n):
            x = Vector((i * step, 0, 0))
            bl.camera(sc, Vector(loc) + x, Vector(at) + x, lens_)
            bl.render(sc, f'{path}.tmp.jpg', w, h, samples)
            im.paste(Image.open(f'{path}.tmp.jpg'), (w * i, h * r))
    os.remove(f'{path}.tmp.jpg')
    im.save(path, quality=88)


HEAD_VIEWS = [((.55, -1.25, 1.80), (0, -.03, 1.66), 78), ((-.62, 1.25, 1.95), (0, -.03, 1.66), 78)]
BODY_VIEWS = [((1.1, -2.3, 1.62), (0, 0, 1.18), 62), ((-1.15, 2.3, 1.75), (0, 0, 1.18), 62)]


# ---------------------------------------------------------------- from shapes to a file

def trim(f, names, rays=14, far=.25):
    """Throws away what nobody can see: faces that lie on the body or inside the piece itself.

    What an arm or a fold under it hides comes to light as soon as it moves: arms only count for what they carry."""
    rng = np.random.default_rng(1)
    d = rays_from(rng, rays * 8)
    gone = kept = 0
    for name in names:
        parts = [ob for ob in f.k.parts if ob['node'] == name]
        # What sits on an arm moves against the rest, so neither hides the other.
        own = lambda ob: ob['bone'].startswith(ARMS)
        trees = {a: surface_tree([f.sleeves if a else f.firm] + [ob for ob in parts if own(ob) == a]) for a in {own(ob) for ob in parts}}
        for ob in parts:
            # A strap that goes under this lifter's pocket lies open on other trousers.
            if 'gives' not in ob:
                gone += drop_hidden(ob, trees[own(ob)], rng, d, rays, far)
            kept += len(ob.data.polygons)
    f.k.parts = [ob for ob in f.k.parts if len(ob.data.polygons)]
    print(f'faces nobody sees: {gone} of {gone + kept}', flush=True)


def apart(sc, f, names, step=2.0):
    """Moves every piece onto a lifter of its own, so that pieces that share a place don't shade each other."""
    side = math.ceil(math.sqrt(len(names)))
    where = {n: Vector(((i % side) * step, (i // side) * step, 0)) for i, n in enumerate(names)}
    for ob in f.k.parts:
        if ob['node'] in where:
            ob.data.transform(Matrix.Translation(where[ob['node']]))
    for ob in f.body:
        ob.hide_render = True
    for p in where.values():
        c = bpy.data.objects.new('shade', f.still.data)
        c.matrix_world = Matrix.Translation(p)
        sc.collection.objects.link(c)
    return where


def stiffen(f, size=.13):
    """Small things on a vest move as a whole, so that no tile or cartridge is pulled out of shape."""
    nb = len(f.fig.skel.names)
    for ob in f.k.parts:
        if ob['bone']:
            continue
        me = ob.data
        n = len(me.vertices)
        co = np.array([v.co for v in me.vertices])
        near = list(range(n))

        def root(i):
            while near[i] != i:
                near[i] = near[near[i]]
                i = near[i]
            return i
        for e in me.edges:
            a, b = (root(i) for i in e.vertices)
            near[a] = b
        own = np.array([root(i) for i in range(n)])
        j, w = read(ob)
        full = np.zeros((n, nb))
        for k in range(4):
            np.add.at(full, (np.arange(n), j[:, k]), w[:, k])
        for r in np.unique(own):
            m = own == r
            if np.linalg.norm(np.ptp(co[m], axis=0)) < size:
                full[m] = full[m].mean(0)
        for name, a in zip(('jo', 'we'), top_weights(full)):
            me.attributes[name].data.foreach_set('color', np.asarray(a, np.float32).ravel())


def gives(ob, holds=''):
    """A strap round a leg: it widens with the trousers beneath it. What it holds in front moves with the bone `holds`."""
    ob['gives'] = holds or '-'
    return ob


def loosen(f):
    """The game keeps everything stiff that moves with one bone only, so straps get a little of a second one."""
    nb = len(f.fig.skel.names)
    for ob in f.k.parts:
        if 'gives' not in ob:
            continue
        me = ob.data
        n = len(me.vertices)
        j, w = read(ob)
        full = np.zeros((n, nb))
        for k in range(4):
            np.add.at(full, (np.arange(n), j[:, k]), w[:, k])
        if ob['gives'] != '-':
            t = np.clip((f.at(ob['gives']).y + .01 - np.array([v.co.y for v in me.vertices])) / .05, 0, 1)
            t = t * t * (3 - 2 * t)
            full *= 1 - t[:, None]
            full[:, f.fig.skel.index[ob['gives']]] += t
        full *= .96
        full[:, f.fig.skel.index['pelvis']] += .04
        for name, a in zip(('jo', 'we'), top_weights(full)):
            me.attributes[name].data.foreach_set('color', np.asarray(a, np.float32).ravel())


def write(sc, f, names, out, size):
    """Bakes all pieces into one atlas and writes them with the bones of the people."""
    for ob in f.k.parts:
        if ob['bone'] == 'cloth':
            ob['bone'] = ''
    f.fig.finish_weights()
    stiffen(f)
    loosen(f)
    where = apart(sc, f, names)
    ob, nodes = join([o for o in f.k.parts if o['node'] in where], 'worn')
    unwrap(ob, .0012, weights={'strap': .7, 'black': .6, 'rubber': .75, 'roll': .7, 'rope': .8, 'felt': .8, 'pouch': .8, 'grout': .5, 'canvas': .85})
    a = np.zeros(len(ob.data.polygons))
    ob.data.polygons.foreach_get('area', a)
    print(f'{a.sum():.1f} square metres on {size} px', flush=True)
    raw = bake(ob, size, 6, ao_dist=.22, ao_samples=24, margin=4)
    maps = pack_maps(raw, .45)
    half = lambda im: np.asarray(Image.fromarray(im).resize((size // 2, size // 2), Image.BOX))
    maps = {n: half(im) if n in ('orm', 'emit') else im for n, im in maps.items()}
    geo = geometry(ob, color_of=np.array([SURFACES[m.name]['mask'] for m in ob.data.materials], np.float32))
    j, w = read(ob)
    g = Out()
    mat = g.material('worn', maps, quality=(78, 74, 62))
    _, sk = g.skin(f.fig.skel, f.fig.bind)
    total = 0
    for p, a in geo.items():
        n = nodes[p]
        c = where[n]
        a['position'] = a['position'] - np.array([c.x, c.z, -c.y], np.float32)
        a['joints'], a['weights'] = j[a['vertex']], w[a['vertex']]
        total += len(a['index']) // 3
        g.node(n, None, mesh=g.mesh(n, [g.prim(a, mat)]), skin=sk)
    g.save(f'{out}/worn.raw.glb')
    for n, im in maps.items():
        Image.fromarray(im).save(f'{out}/worn_{n}.png')
    print('triangles', total, 'bytes', os.path.getsize(f'{out}/worn.raw.glb'))


def main():
    root, quat, out = sys.argv[1:4]
    want = sys.argv[4:]
    sc = bl.reset()
    f = Fit(root, quat)
    s = surfaces()
    names = [n for n in PIECES if not want or any(n == w or n.startswith(w + '_') for w in want)]
    if any(PIECES[n][1] == 'spine_03' for n in names) and 'straps' not in names:
        names.append('straps')
    for n in names:
        f.k.node, f.k.bone = n, PIECES[n][1]
        PIECES[n][0](f, f.k, s)
    os.makedirs(out, exist_ok=True)
    print(tris(f.k), flush=True)
    if not os.environ.get('RAW'):
        trim(f, names)
        print(tris(f.k), flush=True)
        write(sc, f, names, out, int(os.environ.get('SIZE', 2048)))
        return
    sets = {}
    for n in names:
        sets.setdefault(n.split('_')[0], []).append(n)
    vests = [n for n in names if PIECES[n][1] == 'cloth' and n not in ('straps', 'belt')]
    heads = [v for v in sets.values() if PIECES[v[0]][1] == 'Head']
    rest = [v + ['straps'] * (PIECES[v[0]][1] == 'spine_03') + ['belt'] * (v[0] in vests) for v in sets.values() if PIECES[v[0]][1] != 'Head' and v != ['straps']]
    if heads:
        layout(sc, f, heads, f'{out}/raw_head.jpg', HEAD_VIEWS)
    if rest:
        layout(sc, f, rest, f'{out}/raw_body.jpg', BODY_VIEWS)


if __name__ == '__main__':
    main()
