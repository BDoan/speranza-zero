"""Building blocks for the valley: walls with openings, beams, rails, rocks, vehicles, and their colliders.

Local axes: x right, y forward (north when not turned), z up. `World.at` moves the local frame.
Every shape gets map-scale texture coordinates ('tile'), a paint colour ('tint'), and most also
a simple solid the game walks into and shoots at.
"""
import json
import math
import random
from contextlib import contextmanager

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise as mnoise

import ground
from kit import Kit, xf

# Metres covered by one repeat of each surface.
TILE = {'concrete': 3.0, 'plate': 2.0, 'corrugated': 2.4, 'steel': 2.0, 'stone': 3.0, 'tiles': 2.0, 'planks': 1.6,
        'plaster': 3.0, 'cliff': 6.0, 'asphalt': 5.0, 'plain': 1.0, 'glass': 1.0, 'lamp': 1.0, 'decal': 1.0, 'iron': 1.0,
        'fittings': 1.0, 'furniture': 1.0}
# Surfaces found only inside houses.
INDOOR = {'marble': 2.0, 'carpet': 1.0, 'paper': 2.0, 'panel': 2.0, 'glaze': 1.5, 'parquet': 1.6}
TILE.update(INDOOR)
# Glass that shines when the mains are on, and panes with a lake behind them.
TILE.update(mains=1.0, water=1.0, brick=1.2)
CONCRETE, METAL, WOOD, STONE = 0, 1, 2, 3
KIND = {'concrete': 0, 'asphalt': 0, 'plaster': 3, 'plate': 1, 'corrugated': 1, 'steel': 1, 'stone': 3, 'tiles': 3,
        'planks': 2, 'cliff': 3, 'plain': 1, 'glass': 1, 'lamp': 1, 'iron': 1, 'fittings': 2, 'furniture': 2, 'marble': 3, 'carpet': 2, 'paper': 3, 'panel': 2, 'glaze': 3, 'parquet': 2, 'mains': 1, 'water': 1, 'brick': 3}
# The order in which the game stacks the surfaces (KINDS in src/world/surfaces.ts). Every corner of a building carries its number.
KINDS = ['concrete', 'plate', 'corrugated', 'steel', 'stone', 'tiles', 'planks', 'plaster', 'cliff', 'asphalt',
         'marble', 'carpet', 'paper', 'panel', 'glaze', 'parquet', 'fittings', 'furniture0', 'furniture1', 'plain', 'lamp', 'glass', 'mains', 'brick']
# Surfaces whose paint colour goes over everything; on the others it follows the red channel of the data picture.
PAINTED = ('stone', 'tiles', 'planks', 'cliff', 'marble', 'panel', 'parquet', 'brick')


def rgb(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))


WHITE, TEAL, ORANGE, GREEN, CREAM, OCHRE, ROSE, BLUE, YELLOW, DARK, RED, GREY = map(rgb, (
    '#ffffff', '#5f9298', '#d9763a', '#6f8a68', '#e6dcc4', '#d9a45e', '#cf8f74', '#5b7f9c', '#dcae44', '#2b2a29', '#a8402f', '#9a9a95'))


class World(Kit):
    def __init__(self, atlas, seed=5):
        super().__init__()
        self.atlas = atlas
        self.boxes, self.cyls, self.floors = [], [], []
        self.rng = random.Random(seed)
        self.lit = True
        self.trim = lambda c: c.z < 1.0 and c.z < float(ground.heights(c.x, c.y)) + .06
        self.room = 1.0      # how much of the light map a part gets, per metre
        self.tile = 1.0      # makes the surface pictures larger on huge things
        self.zone = 0        # which part of a building this belongs to, for hiding what cannot be seen
        self.pictures = None    # a piece of furniture only lists its signs here: they are stuck on where it stands
        self.flats = {}

    # ------------------------------------------------------------ frames and solids
    @contextmanager
    def at(self, x, y, z=None, yaw=0):
        old = self.space
        if z is None:
            z = float(ground.heights(x, y))
        self.space = old @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z')
        yield self
        self.space = old

    def solid(self, size, loc, yaw=0, kind=CONCRETE, block=3):
        """A box the game collides with. block: 1 stops bullets and sight, 2 stops feet, 3 both."""
        p = self.space @ Vector(loc)
        a = self.space.to_euler('XYZ').z + math.radians(yaw)
        self.boxes.append([p.x, p.y, p.z, size[0] / 2, size[1] / 2, size[2] / 2, a, kind, block])

    def round(self, r, h, loc, kind=STONE, block=3):
        """An upright cylinder; loc is the middle of its foot."""
        p = self.space @ Vector(loc)
        self.cyls.append([p.x, p.y, p.z, r, h, kind, block])

    def floor(self, size, loc, z0, z1=None, yaw=0, thick=None, kind=CONCRETE):
        """A raised floor you can walk on; it climbs along local x from z0 to z1. With a thickness
        it is a storey: people also walk under it."""
        p = self.space @ Vector((loc[0], loc[1], 0))
        a = self.space.to_euler('XYZ').z + math.radians(yaw)
        self.floors.append([p.x, p.y, size[0] / 2, size[1] / 2, a, p.z + z0, p.z + (z0 if z1 is None else z1)] + ([] if thick is None else [thick, kind]))

    def crawl(self, a, b, width, kind=METAL, tall=1.8):
        """Keeps feet out from under the low end of open stairs from a up to b: standing up there would put a head through the steps."""
        a, b = Vector(a), Vector(b)
        d, up = b - a, b.z - a.z
        k = max(3, round(up / .4))
        for i in range(1, k):
            high = up * i / k - .12
            if high < tall:
                p = a.lerp(b, (i + .5) / k)
                self.solid((math.hypot(d.x, d.y) / k, width, high), (p.x, p.y, a.z + high / 2), math.degrees(math.atan2(d.y, d.x)), kind, 2)

    # ------------------------------------------------------------ meshes
    def add(self, bm, mat=None, node=None, m=None, sharp=38, smooth=True, bone=None, tint=None, uv=None, turn=False, lit=None):
        mat = mat or self.mat
        bm.normal_update()
        off = m.translation if m is not None else Vector((0, 0, 0))
        k = 1 / TILE[mat] / (1 if mat == 'decal' else self.tile)
        lay = bm.loops.layers.uv.new('tile')
        for f in bm.faces:
            n = f.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            for lp in f.loops:
                if uv is not None:
                    lp[lay].uv = uv(lp.vert.co)
                    continue
                c = lp.vert.co + off
                a, b = (c.y, c.z) if ax == 0 else (c.x, c.z) if ax == 1 else (c.x, c.y)
                lp[lay].uv = (b * k, a * k) if turn else (a * k, b * k)
        if m is not None:
            bm.transform(m)
        bm.transform(self.space)
        if (m.determinant() if m is not None else 1) * self.space.determinant() < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.normal_update()
        if self.trim is not None:
            # Undersides that lie on the ground are never seen.
            low = [f for f in bm.faces if f.normal.z < -.9 and self.trim(f.calc_center_median())]
            if low:
                bmesh.ops.delete(bm, geom=low, context='FACES')
        me = bpy.data.meshes.new('part')
        bm.to_mesh(me)
        bm.free()
        me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
        if smooth and sharp:
            me.set_sharp_from_angle(angle=math.radians(sharp))
        ob = bpy.data.objects.new('part', me)
        bpy.context.scene.collection.objects.link(ob)
        ob['mat'], ob['tint'] = mat, tint or (1, 1, 1)
        ob['lit'] = self.lit if lit is None else lit
        ob['room'], ob['zone'] = self.room, self.zone
        self.parts.append(ob)
        return ob

    def flat(self, pts, faces, uvs, mat, tint=None, lit=None):
        """Flat faces with their own picture coordinates. They wait in one heap per look until `flush`,
        because a building has far too many of them for an object each."""
        key = (mat, tuple(tint or (1, 1, 1)), self.lit if lit is None else lit, self.room, self.zone)
        v, f, u = self.flats.setdefault(key, ([], [], []))
        n = len(v)
        v += [tuple(self.space @ Vector(p)) for p in pts]
        f += [[i + n for i in q] for q in faces]
        u += [uvs[i] for q in faces for i in q]

    def flush(self):
        for (mat, tint, lit, room, zone), (v, f, u) in self.flats.items():
            me = bpy.data.meshes.new('flat')
            me.from_pydata(v, [], f)
            me.uv_layers.new(name='tile').data.foreach_set('uv', np.array(u, np.float32).ravel())
            me.polygons.foreach_set('use_smooth', [False] * len(me.polygons))
            ob = bpy.data.objects.new('flat', me)
            bpy.context.scene.collection.objects.link(ob)
            ob['mat'], ob['tint'], ob['lit'], ob['room'], ob['zone'] = mat, tint, lit, room, zone
            self.parts.append(ob)
        self.flats = {}

    def b(self, mat, size, loc, yaw=0, rot=None, tint=None, bevel=.03, solid=None, **k):
        """A box. solid=False leaves out the collider."""
        m = xf(loc, rot or (0, 0, yaw))
        o = self.box(size, bevel, 1, m=m, mat=mat, tint=tint, **k)
        if solid is None:
            solid = min(size) > .12 and max(size) > .45 and rot is None
        if solid:
            self.solid(size, loc, yaw, KIND[mat])
        return o

    def beam(self, mat, a, b, w, h=None, tint=None, bevel=0, solid=False, up=(0, 0, 1), **k):
        """A bar between two points."""
        a, b = Vector(a), Vector(b)
        d = b - a
        x = d.normalized()
        u = Vector(up)
        if abs(x.dot(u)) > .98:
            u = Vector((0, 1, 0))
        y = u.cross(x).normalized()
        z = x.cross(y)
        m = Matrix((x, y, z)).transposed().to_4x4()
        m.translation = (a + b) / 2
        self.box((d.length, w, h or w), bevel, 1, m=m, mat=mat, tint=tint, **k)
        if solid:
            self.solid((d.length, w, h or w), (a + b) / 2, math.degrees(math.atan2(d.y, d.x)), KIND[mat])

    def girder(self, a, b, h=.4, w=.24, tint=None, mat='plate'):
        """An I-beam."""
        a, b = Vector(a), Vector(b)
        x = (b - a).normalized()
        u = Vector((0, 0, 1)) if abs(x.z) < .9 else Vector((0, 1, 0))
        z = x.cross(u.cross(x)).normalized()
        for s in (-1, 1):
            self.beam(mat, a + z * s * h / 2, b + z * s * h / 2, w, .03, tint, up=u)
        self.beam(mat, a, b, .03, h, tint, up=u)

    def wall(self, L, H, T, loc=(0, 0, 0), yaw=0, holes=(), top=None, mat=None, tint=None, grid=1.1, solid=True, jag=.16):
        """A wall along x standing on loc. holes: (centre x, sill, width, height). top(x): height where it is broken."""
        mat = mat or self.mat
        r = self.rng
        xs, zs = {-L / 2, L / 2}, {0.0, H}
        for c, s, w, h in holes:
            xs |= {round(c - w / 2, 4), round(c + w / 2, 4)}
            zs |= {round(s, 4), round(min(H, s + h), 4)}
        if top:
            n = max(2, round(L / grid))
            for i in range(1, n):
                x = -L / 2 + L * i / n + r.uniform(-.25, .25) * grid
                if all(abs(x - q) > .22 for q in xs):
                    xs.add(x)
        xs, zs = sorted(xs), sorted(zs)
        prof = [[min(H, max(0, top(x) + r.uniform(-jag, jag))) if top else H for x in xs] for _ in range(2)]
        tops = [max(prof[0][i], prof[1][i]) for i in range(len(xs))]

        def full(i, k):
            if not (0 <= i < len(xs) - 1 and 0 <= k < len(zs) - 1):
                return False
            cx, cz = (xs[i] + xs[i + 1]) / 2, (zs[k] + zs[k + 1]) / 2
            if any(abs(cx - c) < w / 2 and s < cz < s + h for c, s, w, h in holes):
                return False
            return max(tops[i], tops[i + 1]) > zs[k] + .01
        bm, seen = bmesh.new(), {}

        def v(i, k, s):
            z = min(zs[k], prof[s][i])
            key = (i, round(z, 4), s)
            if key not in seen:
                seen[key] = bm.verts.new((xs[i], (s - .5) * T, z))
            return seen[key]

        def face(*q):
            u = []
            for p in q:
                if p not in u:
                    u.append(p)
            if len(u) > 2 and not bm.faces.get(u):
                bm.faces.new(u)
        cols = []
        for i in range(len(xs) - 1):
            run = []
            for k in range(len(zs) - 1):
                if not full(i, k):
                    continue
                face(v(i, k, 0), v(i + 1, k, 0), v(i + 1, k + 1, 0), v(i, k + 1, 0))
                face(v(i + 1, k, 1), v(i, k, 1), v(i, k + 1, 1), v(i + 1, k + 1, 1))
                if not full(i, k + 1):
                    face(v(i, k + 1, 0), v(i + 1, k + 1, 0), v(i + 1, k + 1, 1), v(i, k + 1, 1))
                if k > 0 and not full(i, k - 1):
                    face(v(i, k, 1), v(i + 1, k, 1), v(i + 1, k, 0), v(i, k, 0))
                if not full(i - 1, k):
                    face(v(i, k, 1), v(i, k, 0), v(i, k + 1, 0), v(i, k + 1, 1))
                if not full(i + 1, k):
                    face(v(i + 1, k, 0), v(i + 1, k, 1), v(i + 1, k + 1, 1), v(i + 1, k + 1, 0))
                hi = min(zs[k + 1], (tops[i] + tops[i + 1]) / 2)
                if run and abs(run[-1][1] - zs[k]) < .01:
                    run[-1][1] = hi
                else:
                    run.append([zs[k], hi])
            cols.append([xs[i], xs[i + 1], run])
        m = xf(loc, (0, 0, yaw))
        self.add(bm, mat, m=m, tint=tint, sharp=30)
        if solid:
            q = Matrix.Rotation(math.radians(yaw), 3, 'Z')
            out = []
            for a, b, run in cols:
                p = out[-1] if out else None
                if p and len(p[2]) == len(run) and all(abs(u[0] - w[0]) < .05 and abs(u[1] - w[1]) < .4 for u, w in zip(p[2], run)):
                    t = (b - a) / (b - p[0])
                    for u, w in zip(p[2], run):
                        u[1] = u[1] * (1 - t) + w[1] * t
                    p[1] = b
                else:
                    out.append([a, b, [list(u) for u in run]])
            for a, b, run in out:
                for z0, z1 in run:
                    if z1 - z0 > .12:
                        c = q @ Vector(((a + b) / 2, 0, 0)) + Vector(loc) + Vector((0, 0, (z0 + z1) / 2))
                        self.solid((b - a, T, z1 - z0), c, yaw, KIND[mat])

    def frame(self, c, sill, w, h, y=0, nx=2, nz=3, t=.06, tint=None, mat='steel', loc=(0, 0, 0), yaw=0, miss=.15):
        """Steel window bars inside a wall opening."""
        old = self.space
        self.space = self.space @ xf(loc, (0, 0, yaw))
        for i in range(nx + 1):
            if 0 < i < nx and self.rng.random() < miss:
                continue
            self.b(mat, (t, t, h), (c - w / 2 + w * i / nx, y, sill + h / 2), tint=tint, bevel=0, solid=False)
        for k in range(nz + 1):
            if 0 < k < nz and self.rng.random() < miss:
                continue
            self.b(mat, (w, t, t), (c, y, sill + h * k / nz), tint=tint, bevel=0, solid=False)
        self.space = old

    def rail(self, pts, h=1.05, gap=1.7, tint=None, mat='steel', solid=True, r=.024):
        """A handrail along a path."""
        for k, (a, b) in enumerate(zip(pts, pts[1:])):
            a, b = Vector(a), Vector(b)
            n = max(1, round((b - a).length / gap))
            for i in range(min(k, 1), n + 1):      # corners have one post, not two
                p = a.lerp(b, i / n)
                self.tube([p, p + Vector((0, 0, h))], r, 4, mat=mat, tint=tint, cap=False)
            for z in (h, h * .52):
                self.tube([a + Vector((0, 0, z)), b + Vector((0, 0, z))], r, 4, mat=mat, tint=tint, cap=False)
            d = b - a
            flat, n = math.hypot(d.x, d.y), max(1, math.ceil(abs(d.z) / .6))
            if solid and flat > .05:                # on stairs in short pieces, each at its own height
                for i in range(n):
                    self.solid((flat / n, .08, h), a.lerp(b, (i + .5) / n) + Vector((0, 0, h / 2)), math.degrees(math.atan2(d.y, d.x)), METAL, 2)

    def rope(self, a, b, sag=.3, r=.02, n=10, mat='plain', tint=DARK, sides=4):
        a, b = Vector(a), Vector(b)
        pts = []
        for i in range(n + 1):
            t = i / n
            p = a.lerp(b, t)
            p.z -= sag * 4 * t * (1 - t)
            pts.append(p)
        self.tube(pts, r, sides, mat=mat, tint=tint, cap=False, lit=False)

    def pipe(self, pts, r, tint=None, mat='plate', flange=0, sides=12, solid=False):
        """A pipe with rounded corners through these points."""
        pts = [Vector(p) for p in pts]
        path = [pts[0]]
        for a, b, c in zip(pts, pts[1:], pts[2:]):
            q = min(r * 2.2, (b - a).length / 2, (c - b).length / 2)
            u, w = b + (a - b).normalized() * q, b + (c - b).normalized() * q
            path += [u.lerp(b, t).lerp(b.lerp(w, t), t) for t in (0, .33, .67, 1)]
        path.append(pts[-1])
        self.tube(path, r, sides, mat=mat, tint=tint)
        for a, b in zip(pts, pts[1:]):
            d = b - a
            if flange:
                n = max(1, int(d.length / flange))
                q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
                for i in range(n):
                    m = Matrix.Translation(a.lerp(b, (i + .5) / n)) @ q
                    self.cyl(r * 1.32, r * .34, seg=sides, bevel=0, m=m, mat=mat, tint=tint)
            if solid and d.length > .3:
                if abs(d.z) > d.length * .7:
                    self.round(r, abs(d.z), (a.x, a.y, min(a.z, b.z)), METAL)
                else:
                    self.solid((d.length, r * 2, r * 2), (a + b) / 2, math.degrees(math.atan2(d.y, d.x)), METAL)

    def decal(self, name, w, loc, face, up=(0, 0, 1), h=None, lift=.014, tint=None):
        """A picture from the sign atlas on a surface that looks along `face`."""
        x0, y0, pw, ph = self.atlas[name]
        h = h or w * ph / pw
        n, u = Vector(face).normalized(), Vector(up)
        r = u.cross(n).normalized()
        u = n.cross(r)
        bm = bmesh.new()
        c = Vector(loc) + n * lift
        q = [bm.verts.new(c + r * sx * w / 2 + u * sz * h / 2) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        bm.faces.new(q)
        W, H = 2048, 1024
        corner = {0: (x0, y0 + ph), 1: (x0 + pw, y0 + ph), 2: (x0 + pw, y0), 3: (x0, y0)}
        bm.verts.index_update()
        at = {v.co.copy().freeze(): corner[i] for i, v in enumerate(q)}
        self.add(bm, 'decal', uv=lambda co: (at[co.copy().freeze()][0] / W, 1 - at[co.copy().freeze()][1] / H), tint=tint, smooth=False)

    # ------------------------------------------------------------ natural and broken things
    def rock(self, size, loc, seed, yaw=0, mat='cliff', tint=None, detail=3, solid=True, cuts=15):
        r = random.Random(seed)
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1)
        planes = []
        for _ in range(cuts):
            n = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, .8))).normalized()
            planes.append((n, r.uniform(.46, .84)))
        o = Vector((r.uniform(0, 99), r.uniform(0, 99), r.uniform(0, 99)))
        for v in bm.verts:
            for n, d in planes:
                e = v.co.dot(n) - d
                if e > 0:
                    v.co -= n * e * .96
            v.co *= 1.22 + .13 * mnoise.noise(v.co * 1.7 + o) + .07 * mnoise.noise(v.co * 4.3 + o)
            v.co = Vector((v.co.x * size[0] / 2, v.co.y * size[1] / 2, v.co.z * size[2]))
        self.add(bm, mat, m=xf(loc, (0, 0, yaw)), tint=tint or tuple([r.uniform(.86, 1.08)] * 3), sharp=34)
        if solid and size[2] > .5:
            p = Vector(loc)
            h = size[2] * .82
            if max(size[0], size[1]) / min(size[0], size[1]) < 1.35:
                self.round((size[0] + size[1]) / 4 * .86, h + .4, (p.x, p.y, p.z - .4), STONE)
            else:
                self.solid((size[0] * .82, size[1] * .82, h + .4), (p.x, p.y, p.z + h / 2 - .2), yaw, STONE)

    def rubble(self, x, y, r, n, mat='concrete', tint=None, big=.7, rebar=True, solid=0, z=0.0):
        g = self.rng
        for i in range(n):
            a, d = g.uniform(0, math.tau), r * g.random() ** .7
            s = big * (.25 + .75 * g.random() ** 2.2) * (1.1 - .5 * d / r)
            px, py = x + math.cos(a) * d, y + math.sin(a) * d
            w = self.space @ Vector((px, py, 0))
            gz = float(ground.heights(w.x, w.y)) - self.space.translation.z if z is None else z
            bm = bmesh.new()
            bmesh.ops.create_cube(bm, size=1)
            for v in bm.verts:
                v.co = Vector((v.co.x * s * g.uniform(.8, 1.7), v.co.y * s * g.uniform(.6, 1.2), v.co.z * s * g.uniform(.35, .75)))
                v.co += Vector((g.uniform(-1, 1), g.uniform(-1, 1), g.uniform(-1, 1))) * s * .14
            q = xf((px, py, gz + s * .10), (g.uniform(-28, 28), g.uniform(-28, 28), g.uniform(0, 360)))
            self.add(bm, mat, m=q, tint=tint, smooth=False)
            if rebar and s > big * .55 and g.random() < .5:
                p = Vector((px, py, gz + s * .3))
                e = Vector((g.uniform(-1, 1), g.uniform(-1, 1), g.uniform(.2, 1))).normalized()
                self.tube([p, p + e * s * .8, p + e * s * 1.2 + Vector((g.uniform(-.2, .2), g.uniform(-.2, .2), .05))], .013, 4,
                          mat='steel', cap=False, lit=False)
        if solid:
            self.round(r * .62, solid, (x, y, z or 0), CONCRETE)

    def rods(self, at, d, n=8, spread=.5, length=.9):
        """Bent bars sticking out of broken concrete."""
        g = self.rng
        for i in range(n):
            p = Vector(at) + Vector([g.uniform(-1, 1) * s for s in (spread if hasattr(spread, '__len__') else [spread] * 3)])
            e = (Vector(d) + Vector((g.uniform(-.3, .3), g.uniform(-.3, .3), g.uniform(-.5, .15)))).normalized()
            L = length * g.uniform(.5, 1.2)
            self.tube([p, p + e * L * .6, p + e * L + Vector((0, 0, g.uniform(-.3, .1)))], .014, 4, mat='steel', cap=False, lit=False)

    # ------------------------------------------------------------ man-made cover
    def barrier(self, x, y, yaw=0, n=1, tint=None, z=None):
        """Concrete road barriers in a row, 2.5 m each."""
        with self.at(x, y, z, yaw):
            for i in range(n):
                u = (i - (n - 1) / 2) * 2.56
                j = self.rng.uniform(-3, 3)
                self.prism([(-.31, 0), (.31, 0), (.31, .10), (.17, .34), (.10, .92), (-.10, .92), (-.17, .34), (-.31, .10)], 2.5,
                           bevel=.02, m=xf((u, self.rng.uniform(-.05, .05), -.02), (0, 0, j)), mat='concrete', tint=tint)
                if (i + int(x)) % 2 == 0:
                    for s in (-1, 1):
                        self.decal('hazard', 1.6, (u, s * .148, .66), (0, s, .12), h=.13, lift=.02)
            self.solid((2.56 * n, .42, .92), (0, 0, .46), 0, CONCRETE)

    def container(self, x, y, yaw=0, z=None, tint=TEAL, open_=False, base=0.0, tag=None):
        L, W, H = 6.06, 2.44, 2.59
        with self.at(x, y, z, yaw):
            Z = base
            for sx in (-1, 1):
                for sy in (-1, 1):
                    self.b('plate', (.16, .16, H), (sx * (L / 2 - .08), sy * (W / 2 - .08), Z + H / 2), tint=tint, bevel=.012, solid=False)
            for sy in (-1, 1):
                for zz in (.08, H - .06):
                    self.b('plate', (L - .3, .12, .16 if zz < 1 else .12), (0, sy * (W / 2 - .06), Z + zz), tint=tint, bevel=.01, solid=False)
                self.b('corrugated', (L - .3, .05, H - .26), (0, sy * (W / 2 - .075), Z + H / 2), tint=tint, bevel=0, solid=False)
                if tag:
                    self.decal(tag, 1.9, (-1.1, sy * (W / 2 - .05), Z + 1.62), (0, sy, 0))
                self.decal('rustleak', 1.2, (self.rng.uniform(-2, 2), sy * (W / 2 - .05), Z + H - 1.0), (0, sy, 0), h=1.7)
            self.b('corrugated', (L - .1, W - .1, .05), (0, 0, Z + H - .035), tint=tint, bevel=0, solid=False, turn=True)
            self.b('planks', (L - .1, W - .1, .12), (0, 0, Z + .10), bevel=0, solid=False)
            self.b('corrugated', (.05, W - .3, H - .2), (-L / 2 + .07, 0, Z + H / 2), tint=tint, bevel=0, solid=False)
            for sx in (-1, 1):
                self.b('plate', (.14, W - .3, .16), (sx * (L / 2 - .07), 0, Z + .08), tint=tint, bevel=.01, solid=False)
                self.b('plate', (.14, W - .3, .12), (sx * (L / 2 - .07), 0, Z + H - .06), tint=tint, bevel=.01, solid=False)
            for s, a in ((-1, 104), (1, -118)):
                hinge = Matrix.Translation((L / 2 - .05, s * (W / 2 - .14), 0)) @ Matrix.Rotation(math.radians(a if open_ else 0), 4, 'Z')
                w = W / 2 - .15
                old, self.space = self.space, self.space @ hinge
                self.b('plate', (.05, w, H - .3), (0, -s * w / 2, Z + H / 2), tint=tint, bevel=.008, solid=False)
                for q in (.28, .72):
                    self.tube([(.05, -s * w * q, Z + .2), (.05, -s * w * q, Z + H - .2)], .02, 6, mat='steel')
                    self.b('steel', (.05, .05, .16), (.06, -s * w * q, Z + 1.05), bevel=0, solid=False)
                    self.b('steel', (.03, .30, .04), (.08, -s * w * q + .1, Z + 1.12), bevel=0, solid=False)
                self.space = old
            if open_:
                for s in (-1, 1):
                    self.solid((L, .12, H), (0, s * (W / 2 - .06), Z + H / 2), 0, METAL)
                self.solid((.12, W, H), (-L / 2 + .06, 0, Z + H / 2), 0, METAL)
                self.solid((L, W, .1), (0, 0, Z + H), 0, METAL)
                self.floor((L - .1, W - .3), (0, 0), Z + .16)
                self.floor((1.0, W - .3), (L / 2 + .4, 0), Z + .16, Z)
            else:
                self.solid((L, W, H), (0, 0, Z + H / 2), 0, METAL)

    def barrel(self, x, y, tint=BLUE, z=0.0, lying=None):
        prof = [(0, 0), (.27, 0), (.29, .02), (.285, .28), (.30, .30), (.285, .32), (.285, .57), (.30, .59), (.285, .61), (.29, .86), (.27, .88), (.26, .85), (0, .85)]
        if lying is None:
            self.lathe(prof, 14, m=xf((x, y, z), (0, 0, self.rng.uniform(0, 360))), mat='plate', tint=tint)
            self.round(.3, .88, (x, y, z), METAL)
        else:
            self.lathe(prof, 14, m=xf((x, y, z + .29), (90, 0, lying)), mat='plate', tint=tint)

    def pallet(self, x, y, z=0.0, yaw=0):
        old = self.space
        self.space = self.space @ xf((x, y, z), (0, 0, yaw))
        for i in range(6):
            self.b('planks', (1.2, .11, .022), (0, -.45 + i * .18, .13), bevel=0, solid=False)
        for i in (-.52, 0, .52):
            self.b('planks', (.1, 1.0, .10), (i, 0, .06), bevel=0, solid=False)
        self.space = old

    def crates(self, x, y, yaw=0, z=0.0, n=3, tint=None):
        """A stack of wooden boxes."""
        old = self.space
        self.space = self.space @ xf((x, y, z), (0, 0, yaw))
        g = self.rng
        spots = [(-.55, 0, 0), (.55, .05, 0), (-.1, .02, .92)][:n]
        for px, py, pz in spots:
            a = g.uniform(-9, 9)
            m = xf((px, py, pz + .46), (0, 0, a))
            self.box((1.0, 1.0, .90), .012, 1, m=m, mat='planks', tint=tint)
            for sx in (-1, 1):
                for sy in (-1, 1):
                    self.box((.09, .09, .92), .008, 1, m=m @ xf((sx * .47, sy * .47, 0)), mat='planks', tint=(.8, .75, .7))
            self.solid((1, 1, .92), (px, py, pz + .46), a, WOOD)
        self.space = old

    def sandbags(self, x, y, yaw=0, n=5, rows=4, z=0.0, curve=0.0):
        old = self.space
        self.space = self.space @ xf((x, y, z), (0, 0, yaw))
        for k in range(rows):
            for i in range(n - (k % 2)):
                u = (i - (n - 1 - (k % 2)) / 2) * .62
                m = xf((u, curve * u * u, .10 + k * .185), (self.rng.uniform(-4, 4), 0, self.rng.uniform(-6, 6) + math.degrees(math.atan(2 * curve * u))))
                self.box((.60, .36, .20), .085, 2, m=m, mat='plain', tint=rgb('#8c7a58') if (i + k) % 3 else rgb('#7a6c50'))
        self.solid((n * .62, .42, rows * .185), (0, 0, rows * .0925), 0, STONE)
        self.space = old

    # ------------------------------------------------------------ vehicles
    def wheel(self, loc, r=.42, w=.26, side=1, flat=0.0, axis='X'):
        m = Matrix.Translation(Vector(loc) - Vector((0, 0, flat))) @ Matrix.Rotation(0 if side > 0 else math.pi, 4, 'Z')
        self.lathe([(r * .55, -w / 2), (r * .9, -w / 2), (r, -w * .3), (r, w * .3), (r * .9, w / 2), (r * .55, w / 2)], 16, m=m, axis=axis,
                   mat='plain', tint=rgb('#211f1d'))
        self.lathe([(0, -w * .3), (r * .56, -w * .42), (r * .56, w * .40), (r * .42, w * .22), (r * .16, w * .26), (0, w * .30)], 12, m=m, axis=axis, mat='steel')

    def hull(self, secs, mat, tint, m=None, sharp=30):
        """A body skin through cross sections (lists of points)."""
        self.loft(secs, m=m, mat=mat, tint=tint, sharp=sharp)

    def car(self, x, y, yaw=0, tint=ROSE, z=None, wheels=(1, 1, 0, 1)):
        """A small round car from before, rusted through. Front is +y."""
        with self.at(x, y, z, yaw):
            lift = -.10

            def sec(yy, w, lo, mid, hi, wt):
                return [(-w, yy, lo), (-w * 1.03, yy, mid), (-w * .97, yy, mid + .06), (-wt, yy, hi - .05), (-wt * .7, yy, hi),
                        (wt * .7, yy, hi), (wt, yy, hi - .05), (w * .97, yy, mid + .06), (w * 1.03, yy, mid), (w, yy, lo)]
            S = [sec(-1.62, .50, .42, .62, .72, .44), sec(-1.52, .64, .30, .72, .86, .56), sec(-1.15, .69, .26, .80, 1.16, .54),
                 sec(-.72, .70, .26, .80, 1.36, .56), sec(-.10, .71, .26, .78, 1.38, .55), sec(.42, .70, .26, .78, 1.28, .52),
                 sec(.78, .69, .26, .76, .90, .54), sec(1.22, .67, .28, .72, .82, .52), sec(1.52, .60, .32, .64, .70, .46), sec(1.60, .48, .42, .58, .62, .40)]
            m = xf((0, 0, lift))
            self.hull(S, 'plate', tint, m)
            k = dict(bevel=.004, solid=False)
            for s in (-1, 1):
                self.b('glass', (.02, .62, .32), (s * .628, -.02, 1.10 + lift), rot=(0, s * 14, 0), **k)
                self.b('glass', (.02, .40, .26), (s * .625, -.62, 1.10 + lift), rot=(0, s * 14, 0), **k)
                for yy in (-1.02, 1.02):
                    self.torus(.35, .045, 14, 5, m=xf((s * .70, yy, .31 + lift), (0, 90, 0)), mat='plate', tint=tint)
                self.b('steel', (.02, .10, .03), (s * .72, -.30, .84 + lift), **k)
                self.ball(.10, 12, 6, m=xf((s * .42, 1.545, .60 + lift), (90, 0, 0), (1, 1, .5)), mat='glass')
            self.b('glass', (.94, .02, .36), (0, .62, 1.08 + lift), rot=(-38, 0, 0), **k)
            self.b('glass', (.90, .02, .30), (0, -1.02, 1.12 + lift), rot=(36, 0, 0), **k)
            for yy in (1.63, -1.65):
                self.tube([(-.62, yy - .05 * (1 if yy > 0 else -1), .42 + lift), (0, yy, .40 + lift), (.62, yy - .05 * (1 if yy > 0 else -1), .42 + lift)], .045, 6, mat='steel')
            for i, (sx, yy) in enumerate(((-1, 1.02), (1, 1.02), (-1, -1.02), (1, -1.02))):
                if wheels[i]:
                    self.wheel((sx * .62, yy, .28 + lift), .27, .17, sx, .02)
            self.solid((1.44, 3.2, .82), (0, 0, .38), 0, METAL)
            self.solid((1.2, 1.7, .5), (0, -.25, 1.02), 0, METAL)

    def truck(self, x, y, yaw=0, tint=GREEN, z=None, load=True):
        """A cab-over lorry with a flat bed. Front is +y."""
        with self.at(x, y, z, yaw):
            c = dict(mat='plate', tint=tint)
            cab = [[(-w, yy, a), (-w, yy, 1.45), (-w * .94, yy + d, hi - .10), (-w * .86, yy + d, hi), (w * .86, yy + d, hi), (w * .94, yy + d, hi - .10), (w, yy, 1.45), (w, yy, a)]
                   for yy, w, a, hi, d in ((1.30, 1.10, .62, 2.36, 0), (1.42, 1.13, .60, 2.44, 0), (2.62, 1.13, .60, 2.44, -.12), (2.92, 1.10, .62, 2.34, -.34), (3.02, 1.02, .70, 2.22, -.42))]
            self.hull(cab, 'plate', tint)
            k = dict(bevel=.004, solid=False)
            self.b('glass', (1.86, .03, .74), (0, 2.80, 1.86), rot=(-20, 0, 0), **k)
            self.b('plate', (.06, .05, .80), (0, 2.83, 1.86), rot=(-20, 0, 0), tint=tint, **k)
            for s in (-1, 1):
                self.b('glass', (.03, .80, .62), (s * 1.115, 2.02, 1.84), rot=(0, -s * 3, 0), **k)
                self.b('steel', (.03, .12, .04), (s * 1.15, 1.62, 1.34), **k)
                self.lathe([(0, 0), (.13, 0), (.13, .05), (0, .07)], 14, m=xf((s * .78, 3.0, 1.0), (-90, 0, 0)), mat='lamp', tint=(.8, .76, .66))
                self.tube([(s * 1.12, 2.7, 1.5), (s * 1.34, 2.78, 1.5), (s * 1.34, 2.78, 2.1)], .014, 4, mat='steel')
                self.b('plain', (.04, .18, .30), (s * 1.34, 2.76, 1.95), tint=DARK, **k)
                self.prism([(-.62, 0), (-.46, .34), (.46, .34), (.62, 0), (.50, 0), (.40, .24), (-.40, .24), (-.50, 0)], .34, bevel=.006,
                           m=xf((s * .98, 2.1, .60)), **c)
            self.b('steel', (2.0, .10, .24), (0, 3.04, .70), **k)
            for i in range(6):
                self.b('plain', (1.2, .02, .05), (0, 3.045, 1.02 + i * .075), tint=DARK, **k)
            for s in (-1, 1):
                self.b('steel', (.14, 5.6, .20), (s * .42, -.10, .74), **k)
            self.b('planks', (2.3, 4.3, .10), (0, -.95, 1.02), bevel=.01, solid=False, turn=True)
            for s in (-1, 1):
                self.b('plate', (.05, 4.3, .46), (s * 1.15, -.95, 1.30), tint=tint, bevel=.008, solid=False)
                for i in range(4):
                    self.b('steel', (.08, .08, .56), (s * 1.18, -2.9 + i * 1.3, 1.26), **k)
            self.b('plate', (2.3, .05, .46), (0, 1.18, 1.30), tint=tint, bevel=.008, solid=False)
            self.b('plate', (2.3, .05, .46), (0, -3.14, .84), rot=(8, 0, 0), tint=tint, bevel=.008, solid=False)
            for yy in (2.1, -2.0):
                for s in (-1, 1):
                    self.wheel((s * .98, yy, .43), .46, .30, s, .03)
            if load:
                self.barrel(-.6, .5, RED, 1.07)
                self.crates(.35, -.9, 6, 1.07, 2)
            self.solid((2.3, 1.75, 2.4), (0, 2.15, 1.2), 0, METAL)
            self.solid((2.34, 4.5, 1.1), (0, -.95, .98), 0, METAL)

    def bus(self, x, y, yaw=0, tint=OCHRE, z=None):
        """An old coach. Front is +y."""
        with self.at(x, y, z, yaw):
            def sec(yy, w, lo, hi, r):
                return [(-w, yy, lo), (-w, yy, 1.30), (-w * .985, yy, hi - r), (-w + r, yy, hi - r * .25), (-w * .5, yy, hi),
                        (w * .5, yy, hi), (w - r, yy, hi - r * .25), (w * .985, yy, hi - r), (w, yy, 1.30), (w, yy, lo)]
            S = [sec(-4.2, 1.05, .55, 2.66, .30), sec(-4.08, 1.20, .46, 2.80, .30), sec(4.0, 1.20, .46, 2.80, .30), sec(4.22, 1.10, .52, 2.66, .30), sec(4.30, .98, .62, 2.50, .30)]
            self.hull(S, 'plate', tint)
            k = dict(bevel=.004, solid=False)
            for s in (-1, 1):
                self.b('plate', (.03, 8.0, .40), (s * 1.205, 0, .80), tint=CREAM, bevel=0, solid=False)
                for i in range(6):
                    if (s, i) == (1, 5):
                        continue
                    if self.rng.random() < .8:
                        self.b('glass', (.02, 1.10, .74), (s * 1.195, -3.3 + i * 1.28, 1.84), **k)
                    self.b('steel', (.035, .07, .82), (s * 1.20, -3.94 + i * 1.28, 1.84), **k)
                for yy in (2.75, -2.55):
                    self.wheel((s * 1.02, yy, .42), .46, .28, s, .06)
                    self.torus(.54, .05, 16, 5, m=xf((s * 1.20, yy, .46), (0, 90, 0)), mat='plate', tint=tint)
                self.lathe([(0, 0), (.13, 0), (.13, .04), (0, .06)], 14, m=xf((s * .72, 4.28, .98), (-90, 0, 0)), mat='lamp', tint=(.8, .76, .66))
            self.b('plain', (.05, .95, 1.72), (1.19, 3.12, 1.34), tint=DARK, **k)
            self.b('glass', (1.86, .03, .92), (0, 4.245, 1.82), rot=(-6, 0, 0), **k)
            self.b('glass', (1.74, .06, .78), (0, -4.19, 1.90), rot=(-2, 0, 0), **k)
            self.b('steel', (.06, .08, .82), (0, -4.21, 1.90), rot=(-2, 0, 0), **k)
            self.b('steel', (2.2, .14, .20), (0, -4.26, .60), **k)
            self.b('plain', (1.1, .03, .42), (0, -4.215, 1.02), tint=DARK, **k)
            for s in (-1, 1):
                self.b('plain', (.16, .04, .34), (s * .88, -4.215, 1.06), tint=(.45, .06, .04), **k)
            self.decal('rustleak', .9, (.5, -4.215, 1.1), (0, -1, 0), h=.9, lift=.03)
            self.b('steel', (2.1, .12, .22), (0, 4.32, .56), **k)
            self.decal('cresta', 1.5, (0, 4.32, 2.40), (0, 1, .2), lift=.02)
            self.b('plate', (1.5, 3.4, .10), (0, -.6, 2.84), tint=CREAM, bevel=.02, solid=False)
            self.solid((2.42, 8.5, 2.6), (0, 0, 1.42), 0, METAL)

    # ------------------------------------------------------------ output
    def solids(self):
        """Colliders in the game's axes: y up, z south."""
        R = lambda v: [round(float(q), 3) for q in v]
        return {
            'boxes': [R([x, z, -y, hx, hz, hy, a]) + [kind, block] for x, y, z, hx, hy, hz, a, kind, block in self.boxes],
            'cyls': [R([x, z, -y, r, h]) + [kind, block] for x, y, z, r, h, kind, block in self.cyls],
            'floors': [R([x, -y, *q]) for x, y, *q in self.floors],
        }


def materials(tex, signs='decals'):
    """Blender materials for baking and previews, with the same pictures the game uses."""
    out = {}
    for name in TILE:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        n, l = m.node_tree.nodes, m.node_tree.links
        p = n['Principled BSDF']
        col = n.new('ShaderNodeAttribute')
        col.attribute_name = 'tint'
        if name in ('plain', 'glass', 'lamp', 'mains', 'water'):
            l.new(col.outputs['Color'], p.inputs['Base Color'])
            p.inputs['Roughness'].default_value = {'plain': .85, 'glass': .12, 'lamp': .5, 'mains': .4, 'water': .2}[name]
            if name == 'glass':
                p.inputs['Base Color'].default_value = (.03, .04, .045, 1)
                for k in list(p.inputs['Base Color'].links):
                    l.remove(k)
            out[name] = m
            continue
        uv = n.new('ShaderNodeUVMap')
        uv.uv_map = 'tile'

        def img(kind, data):
            t = n.new('ShaderNodeTexImage')
            t.image = bpy.data.images.load(f'{tex}/{signs if name in ("decal", "iron") else name}_{kind}.webp', check_existing=True)
            if data:
                t.image.colorspace_settings.name = 'Non-Color'
            l.new(uv.outputs[0], t.inputs[0])
            return t
        c = img('c', False)
        mix = n.new('ShaderNodeMix')
        mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
        l.new(c.outputs['Color'], mix.inputs[6])
        l.new(col.outputs['Color'], mix.inputs[7])
        l.new(mix.outputs[2], p.inputs['Base Color'])
        if name in ('decal', 'iron'):
            mix.inputs[0].default_value = 1
            l.new(c.outputs['Alpha'], p.inputs['Alpha'])
            p.inputs['Roughness'].default_value = .85
        else:
            d = img('d', True)
            s = n.new('ShaderNodeSeparateColor')
            l.new(d.outputs['Color'], s.inputs[0])
            l.new(s.outputs[0], mix.inputs[0])
            if name in PAINTED:
                for k in list(mix.inputs[0].links):
                    l.remove(k)
                mix.inputs[0].default_value = 1
            l.new(s.outputs[1], p.inputs['Roughness'])
            l.new(s.outputs[2], p.inputs['Metallic'])
            nm = n.new('ShaderNodeNormalMap')
            nm.uv_map = 'tile'
            l.new(img('n', True).outputs['Color'], nm.inputs['Color'])
            l.new(nm.outputs[0], p.inputs['Normal'])
        out[name] = m
    return out


def merge(parts, mats):
    """One object from many parts, with material slots and a tint per corner. (Blender's own way to join objects takes
    minutes for the thousands of parts of a town.)"""
    bm, slots = bmesh.new(), []
    for ob in parts:
        me, mat = ob.data, mats[ob['mat']]
        if mat not in slots:
            slots.append(mat)
        a = me.attributes.new('tint', 'FLOAT_COLOR', 'CORNER')
        t = np.ones((len(me.loops), 4), np.float32)
        t[:, :3] = np.array(ob['tint'], np.float32) ** 2.2
        a.data.foreach_set('color', t.ravel())
        n = len(me.polygons)
        for name, kind, value in (('lit', 'INT', int(ob['lit'])), ('room', 'FLOAT', ob['room']), ('zone', 'INT', int(ob['zone']))):
            me.attributes.new(name, kind, 'FACE').data.foreach_set('value', np.full(n, value, np.float32 if kind == 'FLOAT' else np.int32))
        me.polygons.foreach_set('material_index', np.full(n, slots.index(mat), np.int32))
        bm.from_mesh(me)
    one = parts[0]
    old = [ob.data for ob in parts]
    one.data = bpy.data.meshes.new(one.name)
    bm.to_mesh(one.data)
    bm.free()
    for m in slots:
        one.data.materials.append(m)
    bpy.data.batch_remove(parts[1:] + old)
    return one


def triangles(ob):
    ob.data.calc_loop_triangles()
    return len(ob.data.loop_triangles)


def write_json(path, d):
    json.dump(d, open(path, 'w'), separators=(',', ':'))
