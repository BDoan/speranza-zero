"""Furniture for a building. Every kind of piece is kept once (the kit); a list says where copies of it stand,
in which colour, and in which part of the building. The game joins the copies when it loads."""
import json
import math

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector

from build import WOOD, World, merge
from hotel_inside import pic
from kit import xf

MAIN = (1.0, 0.0, 1.0)      # corners with this colour take the colour of the copy
YAW = {'N': 0, 'S': 180, 'E': -90, 'W': 90}      # a piece with its back to that wall


def hexa(c):
    return c if c is None or isinstance(c, str) else '#' + ''.join(f'{round(max(0, min(1, v)) * 255):02x}' for v in c)


def joined(a, b):
    """One mesh of two, with the materials of both."""
    me = a.copy()
    bm = bmesh.new()
    bm.from_mesh(a)
    n, k = len(bm.faces), len(a.materials)
    bm.from_mesh(b)
    bm.faces.ensure_lookup_table()
    for f in bm.faces[n:]:
        f.material_index += k
    bm.to_mesh(me)
    bm.free()
    for m in b.materials:
        me.materials.append(m)
    return me


class Dressing:
    def __init__(self, w, mats, tex):
        self.w, self.mats = w, mats
        self.rows, self.lamps, self.cases, self.fires = [], [], [], []
        self.mains = []          # lamps that burn only when somebody has switched the power on
        self.spare = set()       # rows that only show once somebody has opened what stands in their place
        self.loose = {}          # names of rows that move: they are drawn on their own
        self.swaps = {}          # names of rows that take turns with a second one, such as a door shut and open
        self.kit, self.boxes, self.default, self.size = {}, {}, {}, {}
        self.rounds = {}         # solids of large round pieces; those of small ones are boxes
        self.pictures = {}       # signs on pieces. Only what belongs to the building itself can carry them
        self.make = {}
        info = json.load(open(f'{tex}/furniture.json'))
        old = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=f'{tex}/furniture.glb')
        for ob in set(bpy.data.objects) - old:
            if ob.type != 'MESH':
                continue
            name = ob.name
            me = ob.data
            me.name, me.use_fake_user = 'kit_' + name, True
            me.transform(ob.matrix_world)
            me.uv_layers[0].name = 'tile'
            glass = name.endswith('_glass')
            i = info.get(name.replace('_glass', ''), {})
            paint = i.get('tint')
            a = me.attributes.new('tint', 'FLOAT_COLOR', 'CORNER')
            c = np.ones((len(me.loops), 4), np.float32)
            if paint and not glass:
                c[:, :3] = MAIN
            if glass:
                c[:, :3] = np.array((1, .86, .66)) ** 2.2
            a.data.foreach_set('color', c.ravel())
            me.materials.clear()
            me.materials.append(mats['lamp' if glass else 'furniture'])
            self.kit[name] = me
            self.default[name] = paint
            if not glass:
                s = i['size']
                self.size[name] = (s[0], s[2], s[1])
                self.boxes[name] = [((b[0], -b[2], b[1]), (b[3] * 2, b[5] * 2, b[4] * 2), 0, b[6], b[7]) for b in i['solids']]
            bpy.data.objects.remove(ob)
        for ob in set(bpy.data.objects) - old:
            bpy.data.objects.remove(ob)
        # A lamp's glass belongs to the lamp; without it the lamp is dead.
        for name in [n for n in self.kit if n.endswith('_glass')]:
            glass, lamp = self.kit.pop(name), name[:-6]
            self.default.pop(name)
            dead = lamp + '_dead'
            self.kit[dead], self.size[dead], self.boxes[dead], self.default[dead] = self.kit[lamp], self.size[lamp], self.boxes[lamp], self.default[lamp]
            self.kit[lamp] = joined(self.kit[lamp], glass)
            for k in (dead, lamp):
                self.kit[k].name, self.kit[k].use_fake_user = 'kit_' + k, True

    def define(self, name, build, size=(0, 0, 0)):
        """A piece made by a function of tools/art/furnish.py or one like it."""
        self.make[name], self.size[name] = build, size

    def _piece(self, name):
        if name in self.kit:
            return
        k = World(self.w.atlas, 3)
        k.trim, k.fonts, k.pictures = None, self.w.fonts, []
        self.make[name](k)
        self.pictures[name] = k.pictures
        k.flush()
        ob = merge(k.parts, self.mats)
        ob.data.name, ob.data.use_fake_user = 'kit_' + name, True
        ob.data.transform(ob.matrix_world)
        self.kit[name] = ob.data
        self.boxes[name] = [((b[0], b[1], b[2]), (b[3] * 2, b[4] * 2, b[5] * 2), math.degrees(b[6]), b[7], b[8]) for b in k.boxes]
        self.boxes[name] += [((c[0], c[1], c[2] + c[4] / 2), (c[3] * 1.7, c[3] * 1.7, c[4]), 0, c[5], c[6]) for c in k.cyls if c[3] <= 1]
        self.rounds[name] = [c for c in k.cyls if c[3] > 1]
        self.default[name] = None
        bpy.data.objects.remove(ob)

    def put(self, name, x, y, z=0.0, yaw=0.0, tint=None, tilt=None, scale=1.0, solid=None, shade=1.0):
        """A copy of a piece. tilt: degrees about its own x and y, for what fell over; solid: False for nothing in the
        way, or a (size, place) of its own; shade: below 1 for what the fire blackened."""
        self._piece(name)
        w = self.w
        m = w.space @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z')
        if tilt:
            m = m @ xf((0, 0, 0), (tilt[0], tilt[1], 0))
        if scale != 1:
            m = m @ Matrix.Scale(scale, 4)
        self.rows.append((name, m, w.zone, hexa(tint) or self.default[name], shade))
        old, w.space = w.space, m
        for sign in self.pictures.get(name, ()):
            pic(w, *sign)
        w.space = old
        if solid is False:
            return
        with w.at(x, y, z, yaw):
            if not tilt:
                for loc, size, a, kind, block in self.boxes[name]:
                    w.solid([s * scale for s in size], [c * scale for c in loc], a, kind, block)
                for u, v, h, r, high, kind, block in self.rounds.get(name, ()):
                    w.round(r * scale, high * scale, (u * scale, v * scale, h * scale), kind, block)
            elif solid:
                w.solid(*solid, 0, WOOD, 2)

    def wall(self, name, side, line, at, z=0.0, off=0.0, **k):
        """A piece with its back to a wall: side N, S, E or W of the room, the wall's line, and where along it."""
        t = self.size.get(name, (0, 0, 0))[1] / 2 + (.015 if name in self.size and self.size[name][1] else 0) + off
        x, y = {'N': (at, line - t), 'S': (at, line + t), 'E': (line - t, at), 'W': (line + t, at)}[side]
        self.put(name, x, y, z, YAW[side] + k.pop('turn', 0), **k)

    def lamp(self, x, y, z, color='#ffc98a', power=4.0, reach=7):
        p = self.w.space @ Vector((x, y, z))
        self.lamps.append([round(p.x, 2), round(p.z, 2), round(-p.y, 2), color, power, reach])

    def main(self, x, y, z, color='#ffdcae', power=6.0, reach=9):
        p = self.w.space @ Vector((x, y, z))
        self.mains.append([round(p.x, 2), round(p.z, 2), round(-p.y, 2), color, power, reach])

    def fire(self, x, y, z=0.0, k=1.0):
        """Embers with flames over them (the flames are the game's) and the light they give."""
        self.put('embers', x, y, z, x * 90 % 360, scale=k)
        self.lamp(x, y, z + .75 * k, '#ff8a40', 7 * k, 8)
        p = self.w.space @ Vector((x, y, z))
        self.fires.append([round(p.x, 2), round(p.z + .12 * k, 2), round(-p.y, 2), k])

    def case(self, x, y, z=0.0, yaw=0.0, kind='case', name=None):
        """Something to search. 'case' is a loose box, with a name if it is a special one; other kinds are furniture that
        stands there already: the piece of that name next to the spot, with its open form waiting in the same place."""
        p = self.w.space @ Vector((x, y, z))
        a = self.w.space.to_euler('XYZ').z + math.radians(yaw)
        row = [round(p.x, 2), round(p.z, 2), round(-p.y, 2), round(a, 3), kind] + ([name] if name else [])
        self.cases.append(row)
        if kind == 'case':
            self.w.solid((1.0, .62, .62), (x, y, z + .31), yaw, 1, 3)
            return
        near = [((r[1].translation - p).length, i) for i, r in enumerate(self.rows) if r[0] == kind]
        d, i = min(near)
        assert d < .6, (kind, x, y, z, d)
        row += self.swap(i, f'{kind}_open')

    def swap(self, i, other):
        """Another piece that can take the place of row i. Returns both rows."""
        _, m, zone, tint, shade = self.rows[i]
        self._piece(other)
        self.spare.add(len(self.rows))
        self.rows.append((other, m, zone, tint, shade))
        return [i, len(self.rows) - 1]

    def search(self, name, side, line, at, z=0.0, **k):
        """Furniture with its back to a wall that can be opened and searched."""
        self.wall(name, side, line, at, z, **k)
        p = self.w.space.inverted() @ self.rows[-1][1].translation
        self.case(p.x, p.y, p.z, YAW[side], name)

    # ------------------------------------------------------------ for pictures and for the game
    def painted(self, name, tint, shade):
        key = f'{name}|{tint}|{shade}'
        me = bpy.data.meshes.get(key)
        if me:
            return me
        me = self.kit[name].copy()
        me.name, me.use_fake_user = key, False
        if tint or shade != 1:
            a = me.attributes['tint'].data
            c = np.zeros(len(me.loops) * 4, np.float32)
            a.foreach_get('color', c)
            c = c.reshape(-1, 4)
            if tint:
                hit = (c[:, 0] > .9) & (c[:, 1] < .1) & (c[:, 2] > .9)
                c[hit, :3] = np.array([int(tint[i:i + 2], 16) / 255 for i in (1, 3, 5)]) ** 2.2
            c[:, :3] *= shade
            a.foreach_set('color', c.ravel())
        return me

    def show(self):
        """All copies as objects, for pictures and for baking."""
        out = []
        for i, (name, m, zone, tint, shade) in enumerate(self.rows):
            if i in self.spare:
                continue
            ob = bpy.data.objects.new(f'prop_{i}', self.painted(name, tint, shade))
            ob.matrix_world = m
            bpy.context.scene.collection.objects.link(ob)
            out.append(ob)
        return out

    def frames(self, names):
        """The box round each piece, in the axes of the game: least and greatest x, y, z."""
        out = []
        for n in names:
            me = self.kit[n]
            p = np.zeros(len(me.vertices) * 3, np.float32)
            me.vertices.foreach_get('co', p)
            p = p.reshape(-1, 3)[:, [0, 2, 1]] * (1, 1, -1)
            out.append([round(float(v), 3) for v in (*p.min(0), *p.max(0))])
        return out

    def table(self):
        """Rows for the game: [piece, x, y, z, qx, qy, qz, qw, scale, zone, colour, shade]."""
        names = sorted({r[0] for r in self.rows})
        out = []
        for name, m, zone, tint, shade in self.rows:
            p, q, s = m.decompose()
            out.append([names.index(name), round(p.x, 3), round(p.z, 3), round(-p.y, 3), round(q.x, 4), round(q.z, 4), round(-q.y, 4), round(q.w, 4), round(s.x, 3), zone, tint, shade])
        return names, out
