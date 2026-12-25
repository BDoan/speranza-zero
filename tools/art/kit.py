"""Hard-surface modelling, procedural materials and texture baking on top of Blender.

Everything here works in Blender axes: +Z up, models face -Y (glTF: +Y up, facing +Z).
A model is a list of parts. Each part has a material and belongs to a named node
(a joint of a robot, or a bone of a person). `bake` joins them, unwraps everything into one
atlas and bakes colour, normal and occlusion/roughness/metal maps.
"""
import math
import os
import time

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree


def srgb(h):
    """'#rrggbb' -> linear rgb."""
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


def xf(loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    if not hasattr(scale, '__len__'):
        scale = (scale,) * 3
    return Matrix.LocRotScale(Vector(loc), Euler([math.radians(a) for a in rot]), Vector(scale))


# ---------------------------------------------------------------- modelling

class Kit:
    def __init__(self):
        self.parts = []
        self.node = 'root'
        self.bone = None
        self.mat = None
        self.space = Matrix.Identity(4)

    def add(self, bm, mat=None, node=None, m=None, sharp=38, smooth=True, bone=None):
        me = bpy.data.meshes.new('part')
        if m is not None:
            bm.transform(m)
        bm.transform(self.space)
        if self.space.determinant() * (m.determinant() if m is not None else 1) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.normal_update()
        bm.to_mesh(me)
        bm.free()
        me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
        if smooth and sharp:
            me.set_sharp_from_angle(angle=math.radians(sharp))
        ob = bpy.data.objects.new('part', me)
        bpy.context.scene.collection.objects.link(ob)
        me.materials.append(mat or self.mat)
        ob['node'] = node or self.node
        ob['bone'] = bone or self.bone or ''
        self.parts.append(ob)
        return ob

    # Every shape is centred on the origin before `m` places it.
    def box(self, size, bevel=.01, seg=2, m=None, taper=None, **k):
        """taper=(x, y): how much smaller the top (+Z) is."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            tx, ty = taper if taper and v.co.z > 0 else (1, 1)
            v.co = Vector((v.co.x * size[0] * tx, v.co.y * size[1] * ty, v.co.z * size[2]))
        if bevel:
            b = min(bevel, min(size) * .49)
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
        return self.add(bm, m=m, **k)

    def prism(self, pts, depth, bevel=.004, seg=1, m=None, axis='X', **k):
        """Outline in 2D, pushed out along an axis. axis X: points are (y, z); Y: (x, z); Z: (x, y)."""
        bm = bmesh.new()
        h = depth / 2

        def at(p, s):
            return {'X': (s * h, p[0], p[1]), 'Y': (p[0], s * h, p[1]), 'Z': (p[0], p[1], s * h)}[axis]
        a = [bm.verts.new(at(p, -1)) for p in pts]
        b = [bm.verts.new(at(p, 1)) for p in pts]
        n = len(pts)
        bm.faces.new(a)
        bm.faces.new(b[::-1])
        for i in range(n):
            bm.faces.new((a[(i + 1) % n], a[i], b[i], b[(i + 1) % n]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel:
            sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .5]
            bmesh.ops.bevel(bm, geom=sharp, offset=bevel, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
        return self.add(bm, m=m, **k)

    def lathe(self, prof, seg=24, m=None, axis='Z', angle=360, cap=True, **k):
        """prof: (radius, height) pairs from bottom to top. cap: a lid on both ends where they are open."""
        bm = bmesh.new()
        full = angle >= 360
        cols = seg if full else seg + 1
        rings = []
        for r, z in prof:
            if r < 1e-5:
                rings.append([bm.verts.new((0, 0, z))] * cols)
            else:
                rings.append([bm.verts.new((r * math.cos(math.radians(angle) * i / seg),
                                            r * math.sin(math.radians(angle) * i / seg), z)) for i in range(cols)])
        for a, b in zip(rings, rings[1:]):
            for i in range(seg):
                j = (i + 1) % cols
                f = []
                for v in (a[i], a[j], b[j], b[i]):
                    if v not in f:
                        f.append(v)
                if len(f) > 2:
                    bm.faces.new(f)
        for ring, flip in ((rings[0], True), (rings[-1], False)):
            if cap and full and len(set(ring)) > 2:
                bm.faces.new(ring[::-1] if flip else ring)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        turn = {'Z': Matrix.Identity(4), 'X': Matrix.Rotation(math.pi / 2, 4, 'Y'),
                'Y': Matrix.Rotation(-math.pi / 2, 4, 'X')}[axis]
        return self.add(bm, m=(m or Matrix.Identity(4)) @ turn, **k)

    def cyl(self, r, h, r2=None, bevel=.004, seg=20, **k):
        r2 = r if r2 is None else r2
        b = min(bevel, h * .45, min(r, r2) * .9 if min(r, r2) > 0 else h)
        if b <= 0:
            return self.lathe([(0, -h / 2), (r, -h / 2), (r2, h / 2), (0, h / 2)], seg, **k)
        return self.lathe([(0, -h / 2), (r - b, -h / 2), (r, -h / 2 + b), (r2, h / 2 - b), (r2 - b, h / 2), (0, h / 2)], seg, **k)

    def ball(self, r, seg=24, rings=14, m=None, cut=None, **k):
        """cut=(low, high): latitudes in degrees kept, open where cut."""
        lo, hi = cut or (-90, 90)
        prof = []
        for i in range(rings + 1):
            a = math.radians(lo + (hi - lo) * i / rings)
            prof.append((max(0, r * math.cos(a)) if abs(math.degrees(a)) < 89.9 else 0, r * math.sin(a)))
        bm_ob = self.lathe(prof, seg, m=m, **k)
        return bm_ob

    def torus(self, R, r, seg=32, sides=10, m=None, arc=360, squash=1, **k):
        full = arc >= 360
        pts = []
        for i in range(seg if full else seg + 1):
            a = math.radians(arc) * i / seg
            pts.append((R * math.cos(a), R * math.sin(a), 0))
        return self.tube(pts, r, sides, closed=full, m=m, flat=squash, up=(0, 0, 1), **k)

    def tube(self, pts, r, sides=8, closed=False, m=None, flat=1, up=None, cap=True, twist=0, **k):
        """Sweeps an ellipse along a path. r may be a list. flat squashes the axis along `up`."""
        pts = [Vector(p) for p in pts]
        n = len(pts)
        rs = r if hasattr(r, '__len__') else [r] * n
        bm = bmesh.new()
        rings = []
        ref = Vector(up) if up else None
        prev = None
        for i, p in enumerate(pts):
            a = pts[(i - 1) % n] if closed or i > 0 else p
            b = pts[(i + 1) % n] if closed or i < n - 1 else p
            d = (b - a).normalized()
            if ref is not None:
                s = d.cross(ref)
            elif prev is not None:
                s = prev - d * prev.dot(d)
            else:
                s = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0)))
            s.normalize()
            prev = s
            t = s.cross(d).normalized()
            ring = []
            for j in range(sides):
                a2 = 2 * math.pi * j / sides + twist * i / max(1, n - 1) + (math.pi / sides if sides == 4 else 0)
                ring.append(bm.verts.new(p + s * math.cos(a2) * rs[i] + t * math.sin(a2) * rs[i] * flat))
            rings.append(ring)
        for i in range(n if closed else n - 1):
            a, b = rings[i], rings[(i + 1) % n]
            for j in range(sides):
                bm.faces.new((a[j], a[(j + 1) % sides], b[(j + 1) % sides], b[j]))
        if not closed and cap:
            bm.faces.new(rings[0][::-1])
            bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self.add(bm, m=m, **k)

    def ribbon(self, pts, normals, width, thick, m=None, closed=False, lift=0, **k):
        """A strap: a flat band along a path, lying on a surface with these normals."""
        pts, nr = [Vector(p) for p in pts], [Vector(q).normalized() for q in normals]
        n = len(pts)
        ws = width if hasattr(width, '__len__') else [width] * n
        bm = bmesh.new()
        rings = []
        for i, p in enumerate(pts):
            a = pts[(i - 1) % n] if closed or i > 0 else p
            b = pts[(i + 1) % n] if closed or i < n - 1 else p
            d = (b - a).normalized()
            u = nr[i]
            s = d.cross(u).normalized()
            u = s.cross(d).normalized()
            w, t, e = ws[i] / 2, thick, min(thick * .4, ws[i] * .2)
            sec = [(-w, 0), (-w, t - e), (-w + e, t), (w - e, t), (w, t - e), (w, 0)]
            rings.append([bm.verts.new(p + s * x + u * (z + lift)) for x, z in sec])
        for i in range(n if closed else n - 1):
            a, b = rings[i], rings[(i + 1) % n]
            for j in range(6):
                bm.faces.new((a[j], a[(j + 1) % 6], b[(j + 1) % 6], b[j]))
        if not closed:
            bm.faces.new(rings[0][::-1])
            bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self.add(bm, m=m, **k)

    def loft(self, sections, m=None, closed=True, cap=True, **k):
        """sections: lists of 3D points with equal counts, joined in order."""
        bm = bmesh.new()
        rings = [[bm.verts.new(p) for p in s] for s in sections]
        n = len(rings[0])
        for a, b in zip(rings, rings[1:]):
            for j in range(n if closed else n - 1):
                bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
        if cap and closed:
            bm.faces.new(rings[0][::-1])
            bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        # Blender guesses wrong about thin things that bend, like petals.
        if cap and closed and bm.calc_volume(signed=True) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        return self.add(bm, m=m, **k)

    def shell(self, prof, thick, a0, a1, seg=10, m=None, round_=0.0, **k):
        """A curved armour plate: part of a lathe shape with real thickness. Angles from the front (-Y), towards +X."""
        prof = [Vector((r, z)) for r, z in prof]
        inner = []
        for i, p in enumerate(prof):
            a, b = prof[max(0, i - 1)], prof[min(len(prof) - 1, i + 1)]
            d = (b - a).normalized()
            n = Vector((d.y, -d.x))
            if n.dot(p) < 0:
                n = -n
            inner.append(p - n * thick)
        secs = []
        for i in range(seg + 1):
            t = i / seg
            a = math.radians(a0 + (a1 - a0) * t)
            e = round_ * (1 - min(1, min(t, 1 - t) * seg / 1.0)) if round_ else 0
            f = lambda q: Vector((math.sin(a) * q.x, -math.cos(a) * q.x, q.y))
            o = [f(p * (1 - e)) for p in prof]
            secs.append(o + [f(q) for q in inner[::-1]])
        return self.loft(secs, m=m, **k)

    def bolts(self, pts, normal, r=.008, h=.006, sides=6, **k):
        q = Vector(normal).normalized().to_track_quat('Z', 'Y').to_matrix().to_4x4()
        for p in pts:
            self.cyl(r, h, bevel=h * .3, seg=sides, m=Matrix.Translation(Vector(p)) @ q, **k)

    def mirrored(self, since, axis=0, rename=None):
        """Copies the parts added since that index to the other side."""
        s = [1, 1, 1]
        s[axis] = -1
        M = Matrix.Diagonal((*s, 1))
        for ob in self.parts[since:]:
            me = ob.data.copy()
            me.transform(M)
            me.flip_normals()
            c = bpy.data.objects.new('part', me)
            bpy.context.scene.collection.objects.link(c)
            c['node'] = rename(ob['node']) if rename else ob['node']
            c['bone'] = rename(ob['bone']) if rename else ob['bone']
            self.parts.append(c)


def cut(ob, cutters, solver='EXACT'):
    """Boolean difference; the cutters disappear."""
    for c in cutters:
        md = ob.modifiers.new('cut', 'BOOLEAN')
        md.operation, md.object, md.solver = 'DIFFERENCE', c, solver
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear()
    ob.data = me
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(32))
    for c in cutters:
        bpy.data.objects.remove(c)
    return ob


# ---------------------------------------------------------------- materials

class Nodes:
    def __init__(self, mat):
        mat.use_nodes = True
        self.t = mat.node_tree
        self.t.nodes.clear()

    def new(self, kind, _set=None, **inputs):
        n = self.t.nodes.new('ShaderNode' + kind)
        for k, v in (_set or {}).items():
            setattr(n, k, v)
        for k, v in inputs.items():
            self.link(n.inputs[int(k[1:]) if k[0] == '_' else k.replace('_', ' ')], v)
        return n

    def link(self, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, sock)
        elif sock.type == 'RGBA' and hasattr(v, '__len__') and len(v) == 3:
            sock.default_value = (*v, 1)
        else:
            sock.default_value = v

    def math(self, op, a, b=0.0, c=0.0, clamp=False):
        return self.new('Math', {'operation': op, 'use_clamp': clamp}, _0=a, _1=b, _2=c).outputs[0]

    def ramp(self, v, lo, hi, a=0.0, b=1.0):
        n = self.new('MapRange', {'interpolation_type': 'SMOOTHSTEP'}, Value=v)
        for i, x in zip((1, 2, 3, 4), (lo, hi, a, b)):
            n.inputs[i].default_value = x
        return n.outputs[0]

    def mix(self, f, a, b, mode='MIX'):
        n = self.new('Mix', {'data_type': 'RGBA', 'blend_type': mode})
        self.link(n.inputs[0], f)
        self.link(n.inputs[6], a)
        self.link(n.inputs[7], b)
        return n.outputs[2]

    def lerp(self, f, a, b):
        n = self.new('Mix', {'data_type': 'FLOAT'})
        self.link(n.inputs[0], f)
        self.link(n.inputs[2], a)
        self.link(n.inputs[3], b)
        return n.outputs[0]

    def coord(self, scale=(1, 1, 1), kind='Object', offset=(0, 0, 0)):
        c = self.new('TexCoord').outputs[kind]
        m = self.new('Mapping', Vector=c)
        m.inputs['Scale'].default_value = scale
        m.inputs['Location'].default_value = offset
        return m.outputs[0]

    def noise(self, scale, detail=4, rough=.55, vec=None, distort=0):
        n = self.new('TexNoise', Scale=scale, Detail=detail, Roughness=rough, Distortion=distort)
        self.link(n.inputs['Vector'], vec or self.coord())
        return n.outputs[0]

    def voronoi(self, scale, vec=None, feature='DISTANCE_TO_EDGE'):
        n = self.new('TexVoronoi', {'feature': feature}, Scale=scale)
        self.link(n.inputs['Vector'], vec or self.coord())
        return n.outputs[0]

    def ao(self, dist, samples=8, local=False):
        n = self.new('AmbientOcclusion', {'samples': max(2, samples // 3), 'only_local': local}, Distance=dist)
        return n.outputs['AO']

    def edge(self, radius, samples=6):
        """0 on flat ground, 1 on sharp outer edges."""
        b = self.new('Bevel', {'samples': 3}, Radius=radius).outputs[0]
        g = self.new('NewGeometry').outputs['Normal']
        d = self.new('VectorMath', {'operation': 'DOT_PRODUCT'}, _0=b, _1=g).outputs['Value']
        e = self.ramp(self.math('SUBTRACT', 1, d), .004, .12)
        return self.math('MULTIPLY', e, self.ramp(self.ao(radius * 5, 6), .62, .86))

    def image(self, path, data=False, uv='UVMap'):
        n = self.new('TexImage')
        n.image = bpy.data.images.load(path, check_existing=True)
        if data:
            n.image.colorspace_settings.name = 'Non-Color'
        self.link(n.inputs[0], self.new('UVMap', {'uv_map': uv}).outputs[0])
        return n.outputs[0]


SURFACES = {}


def finish(mat, color, rough=.6, metal=0.0, normal=None, emit=None, mask=(0, 0, 0)):
    """Stores the sockets that `bake` needs and wires a normal preview material.

    mask: up to three tint channels (jacket, pack, helmet) written to vertex colours."""
    n = Nodes.__new__(Nodes)
    n.t = mat.node_tree
    p = n.new('BsdfPrincipled')
    n.link(p.inputs['Base Color'], color)
    n.link(p.inputs['Roughness'], rough)
    n.link(p.inputs['Metallic'], metal)
    if normal is not None:
        n.link(p.inputs['Normal'], normal)
    if emit is not None:
        n.link(p.inputs['Emission Color'], emit)
        p.inputs['Emission Strength'].default_value = 3
    out = n.new('OutputMaterial')
    n.link(out.inputs[0], p.outputs[0])
    SURFACES[mat.name] = dict(color=color, rough=rough, metal=metal, normal=normal, emit=emit, mask=mask,
                              shader=p, out=out, nodes=n)
    return mat


def paint(name, color, rough=.55, metal=0.0, *, vary=.12, scale=5, chips=.5, under='#6f6a63', under_metal=.75,
          under_rough=.45, edge=.006, grime=.55, grime_color='#2b241c', grime_dist=.09, bevel=.004, streak=0,
          bump=0.0, bump_scale=60, stripes=None, mask=(0, 0, 0), dust=0, dust_color='#a58c68'):
    """Painted or bare metal, plastic, rubber: chipped edges, dirt in the corners, dust on top."""
    mat = bpy.data.materials.new(name)
    n = Nodes(mat)
    base = srgb(color) if isinstance(color, str) else color
    big = n.noise(scale, 5, .6)
    fine = n.noise(scale * 7, 3, .6)
    c = n.mix(n.math('MULTIPLY', n.ramp(big, .3, .7), vary), base, tuple(x * .35 for x in base))
    c = n.mix(n.math('MULTIPLY', n.ramp(fine, .45, .75), vary * .5), c, tuple(min(1, x * 1.5 + .02) for x in base))
    r, mt = n.math('ADD', rough, n.math('MULTIPLY', n.math('SUBTRACT', big, .5), .35)), metal
    if stripes:
        # Diagonal warning stripes: (colour, width in m, axis vector)
        sc, w, ax = stripes
        co = n.coord()
        d = n.new('VectorMath', {'operation': 'DOT_PRODUCT'}, _0=co, _1=ax).outputs['Value']
        f = n.math('GREATER_THAN', n.math('FRACT', n.math('DIVIDE', d, w)), .5)
        c = n.mix(f, c, srgb(sc))
    if streak:
        s = n.noise(1, 4, .6, n.coord((26, 26, 1.6)))
        c = n.mix(n.math('MULTIPLY', n.ramp(s, .5, .72), streak), c, srgb(grime_color))
    if chips:
        e = n.edge(edge)
        e = n.math('MULTIPLY', e, n.ramp(n.noise(scale * 5, 5, .7), .62 - chips * .4, .70 - chips * .2))
        spots = n.ramp(n.noise(scale * 9, 3, .6), .76 - chips * .05, .79 - chips * .05)
        e = n.math('MAXIMUM', e, n.math('MULTIPLY', spots, chips * .8))
        c = n.mix(e, c, srgb(under))
        r = n.lerp(e, r, under_rough)
        mt = n.lerp(e, mt, under_metal)
    if grime:
        g = n.ramp(n.ao(grime_dist, 10), .95, .35)
        g = n.math('MULTIPLY', g, n.ramp(n.noise(scale * 3, 5, .65), .25, .65))
        g = n.math('MULTIPLY', g, grime)
        c = n.mix(g, c, srgb(grime_color))
        r = n.lerp(g, r, .9)
        mt = n.lerp(g, mt, 0.0)
    if dust:
        up = n.new('SeparateXYZ', Vector=n.new('NewGeometry').outputs['Normal']).outputs[2]
        d = n.math('MULTIPLY', n.ramp(up, .35, .95), n.ramp(n.noise(scale * 2.2, 5, .62), .35, .62))
        c = n.mix(n.math('MULTIPLY', d, dust), c, srgb(dust_color))
        r = n.lerp(n.math('MULTIPLY', d, dust), r, .92)
        mt = n.lerp(n.math('MULTIPLY', d, dust), mt, 0.0)
    nr = n.new('Bevel', {'samples': 4}, Radius=bevel).outputs[0] if bevel else None
    if bump:
        b = n.new('Bump', Strength=bump, Distance=.004, Height=n.noise(bump_scale, 4, .6))
        if nr:
            n.link(b.inputs['Normal'], nr)
        nr = b.outputs[0]
    return finish(mat, c, n.math('MULTIPLY', r, 1, clamp=True), mt, nr, None, mask)


def cloth(name, color, rough=.88, *, tex=None, normal=None, tex_mix=1.0, gain=1.0, gamma=1.0, vary=.18, grime=.5,
          grime_color='#3a2f22', weave=0, fold=0, mask=(0, 0, 0), dirt_low=None, stripe=None, keep_color=False):
    """Fabric and leather. tex: a photo whose light and dark is laid under the dye colour."""
    mat = bpy.data.materials.new(name)
    n = Nodes(mat)
    base = srgb(color) if isinstance(color, str) else color
    c = base
    if tex:
        t = n.image(tex)
        if keep_color:
            c = n.mix(1.0, t, base, 'MULTIPLY')
        else:
            v = n.new('RGBToBW', Color=t).outputs[0]
            v = n.math('MULTIPLY', n.math('POWER', v, gamma), gain, clamp=True)
            c = n.mix(1.0, n.new('CombineColor', Red=v, Green=v, Blue=v).outputs[0], base, 'MULTIPLY')
            c = n.mix(tex_mix, base, c)
    big = n.noise(7, 5, .62)
    c = n.mix(n.math('MULTIPLY', n.ramp(big, .35, .7), vary), c, tuple(x * .45 for x in base))
    c = n.mix(n.math('MULTIPLY', n.ramp(n.noise(16, 4, .6), .5, .75), vary * .55), c,
              tuple(min(1, x * 1.35 + .03) for x in base))
    if stripe:
        sc, w, ax, lo, hi = stripe
        d = n.new('VectorMath', {'operation': 'DOT_PRODUCT'}, _0=n.coord(), _1=ax).outputs['Value']
        f = n.math('MULTIPLY', n.math('GREATER_THAN', d, lo), n.math('LESS_THAN', d, hi))
        c = n.mix(f, c, srgb(sc))
    g = n.ramp(n.ao(.06, 8), .95, .3)
    g = n.math('MULTIPLY', n.math('MULTIPLY', g, n.ramp(n.noise(22, 4), .3, .6)), grime)
    if dirt_low:
        z = n.new('SeparateXYZ', Vector=n.coord()).outputs[2]
        low = n.math('MULTIPLY', n.ramp(z, dirt_low, 0.02), n.ramp(n.noise(14, 5, .65), .28, .6))
        g = n.math('MAXIMUM', g, n.math('MULTIPLY', low, .75))
    c = n.mix(g, c, srgb(grime_color))
    nr = None
    if normal:
        m = n.new('NormalMap', {'uv_map': 'UVMap'}, Color=n.image(normal, True))
        m.inputs['Strength'].default_value = 1.25
        nr = m.outputs[0]
    if weave or fold:
        h = n.math('MULTIPLY', n.noise(9, 3, .5, n.coord((1, 1, 2.6)), .8), fold)
        if weave:
            h = n.math('ADD', h, n.math('MULTIPLY', n.noise(300, 1), weave * .1))
        b = n.new('Bump', Strength=1, Distance=.02, Height=h)
        if nr:
            n.link(b.inputs['Normal'], nr)
        nr = b.outputs[0]
    return finish(mat, c, rough, 0.0, nr, None, mask)


def glow(name, color, strength=1.0, rough=.25):
    mat = bpy.data.materials.new(name)
    n = Nodes(mat)
    e = tuple(min(1, x * strength) for x in (srgb(color) if isinstance(color, str) else color))
    return finish(mat, tuple(x * .4 for x in e), rough, 0.0, None, e)


def lens(name, color='#0a1012', rough=.06):
    mat = bpy.data.materials.new(name)
    Nodes(mat)
    return finish(mat, srgb(color), rough, .9)


# ---------------------------------------------------------------- joining, unwrapping, baking

def active(ob):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def join(parts, name):
    """One mesh; the face attribute `part` remembers each part's node, vertex colours the tint mask."""
    nodes = []
    for ob in parts:
        nd = ob['node']
        if nd not in nodes:
            nodes.append(nd)
        me = ob.data
        a = me.attributes.new('part', 'INT', 'FACE')
        a.data.foreach_set('value', [nodes.index(nd)] * len(me.polygons))
        own = me.attributes.new('own_uv', 'BOOLEAN', 'FACE')
        own.data.foreach_set('value', ['UVMap' in me.uv_layers] * len(me.polygons))
        if 'UVMap' not in me.uv_layers:
            me.uv_layers.new(name='UVMap')
        me.uv_layers.new(name='atlas')
    active(parts[0])
    for ob in parts:
        ob.select_set(True)
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = name
    return ob, nodes


def unwrap(ob, margin=.004, angle=58, weights=None):
    """Photo-textured parts keep their own cut lines; modelled parts are cut by angle."""
    me = ob.data
    me.uv_layers.active = me.uv_layers['atlas']
    src = np.zeros(len(me.loops) * 2, np.float32)
    me.uv_layers['UVMap'].data.foreach_get('uv', src)
    me.uv_layers['atlas'].data.foreach_set('uv', src)
    own = np.zeros(len(me.polygons), bool)
    me.attributes['own_uv'].data.foreach_get('value', own)
    active(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.context.tool_settings.mesh_select_mode = (False, False, True)
    if (~own).any():
        bpy.ops.mesh.select_all(action='DESELECT')
        bpy.ops.object.mode_set(mode='OBJECT')
        me.polygons.foreach_set('select', ~own)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=0.0, area_weight=.3)
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    if weights:
        scale_uv(ob, weights)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.select_all(action='SELECT')
    else:
        bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=margin, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


def scale_uv(ob, weights):
    """weights: material name -> how much larger its islands are in the atlas."""
    me = ob.data
    uv = np.zeros(len(me.loops) * 2, np.float32)
    lay = me.uv_layers['atlas'].data
    lay.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    for p in me.polygons:
        k = weights.get(me.materials[p.material_index].name.split('.')[0], 1)
        if k != 1:
            s = slice(p.loop_start, p.loop_start + p.loop_total)
            uv[s] *= k
    lay.foreach_set('uv', uv.ravel())


def bake(ob, size, samples=6, ao_dist=.35, ao_samples=48, margin=8, ao_ground=False, emit=True):
    """Returns dict of numpy images (float, linear for data; colour in sRGB) of size x size x 3."""
    sc = bpy.context.scene
    me = ob.data
    me.uv_layers.active = me.uv_layers['atlas']
    me.uv_layers['atlas'].active_render = True
    active(ob)
    sc.render.bake.margin = margin
    sc.render.bake.margin_type = 'EXTEND'
    sc.cycles.use_denoising = False
    img = bpy.data.images.new('bake', size, size, float_buffer=True, is_data=True)
    targets, emitters = [], []
    for m in me.materials:
        s = SURFACES[m.name]
        n = s['nodes']
        t = n.new('TexImage')
        t.image = img
        for x in n.t.nodes:
            x.select = False
        t.select = True
        n.t.nodes.active = t
        em = n.new('Emission')
        targets.append(t)
        emitters.append(em)

    def channel(value):
        for m, em in zip(me.materials, emitters):
            f = SURFACES[m.name]
            for l in list(em.inputs[0].links):
                f['nodes'].t.links.remove(l)
            f['nodes'].link(em.inputs[0], value(f))
            f['nodes'].link(f['out'].inputs[0], em.outputs[0])
        return go('EMIT', samples)

    def data(f):
        # Roughness, metal and whether it glows, in one pass.
        c = f['nodes'].new('CombineColor')
        f['nodes'].link(c.inputs[0], f['rough'])
        f['nodes'].link(c.inputs[1], f['metal'])
        c.inputs[2].default_value = 0.0 if f['emit'] is None else 1.0
        return c.outputs[0]

    def go(kind, n, **k):
        t0 = time.time()
        sc.cycles.samples = n
        img.pixels.foreach_set(np.zeros(size * size * 4, np.float32))
        bpy.ops.object.bake(type=kind, use_clear=True, margin=margin, **k)
        a = np.zeros(size * size * 4, np.float32)
        img.pixels.foreach_get(a)
        print(f'  bake {kind} {size}px {time.time() - t0:.0f}s', flush=True)
        return a.reshape(size, size, 4)[::-1, :, :3].copy()

    out = {'color': channel(lambda f: f['color'])}
    d = channel(data)
    out['rough'], out['metal'] = d[:, :, 0], d[:, :, 1]
    if emit and d[:, :, 2].max() > .5:
        out['emit'] = channel(lambda f: f['emit'] if f['emit'] is not None else (0, 0, 0))
    for m in me.materials:
        s = SURFACES[m.name]
        s['nodes'].link(s['out'].inputs[0], s['shader'].outputs[0])
    out['normal'] = go('NORMAL', samples, normal_space='TANGENT')
    w = sc.world or bpy.data.worlds.new('w')
    sc.world = w
    w.light_settings.distance = ao_dist
    out['ao'] = go('AO', ao_samples)[:, :, 0]
    for m, t, em in zip(me.materials, targets, emitters):
        m.node_tree.nodes.remove(t)
        m.node_tree.nodes.remove(em)
    bpy.data.images.remove(img)
    return out


def to_srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)


def pack_maps(maps, ao_in_color=.35):
    """Three 8-bit textures the game loads: colour, normal, and occlusion/roughness/metal."""
    ao = np.clip(maps['ao'], 0, 1)
    c = maps['color'] * (1 - ao_in_color + ao_in_color * ao)[:, :, None]
    u8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
    out = {'color': u8(to_srgb(c)), 'normal': u8(maps['normal']),
           'orm': u8(np.stack([ao, np.clip(maps['rough'], .04, 1), maps['metal']], 2))}
    if 'emit' in maps:
        out['emit'] = u8(to_srgb(maps['emit']))
    return out


def surface_tree(obs):
    """A search tree over the given meshes, to lay straps and pouches on them."""
    vs, fs = [], []
    for ob in obs:
        o = len(vs)
        vs += [v.co.copy() for v in ob.data.vertices]
        fs += [[o + i for i in p.vertices] for p in ob.data.polygons]
    return BVHTree.FromPolygons(vs, fs)


def rays_from(rng, n):
    """Directions all round, to look for the open air with."""
    d = rng.normal(size=(n, 3))
    return d / np.linalg.norm(d, axis=1)[:, None]


def drop_hidden(ob, tree, rng, d, rays=14, far=.25):
    """Takes away the faces that `tree` hides from everybody further than `far` away. Returns how many."""
    me = ob.data
    drop = []
    for p in me.polygons:
        n = p.normal
        c = p.center
        # A big board with things stuck on it peeps out between them somewhere: look in more places there.
        many = 2 if len(p.vertices) < 40 else 14
        spots = [c] + [c.lerp(me.vertices[i].co, .7) for i in p.vertices[::max(1, len(p.vertices) // many)]][:many]
        free = 0
        for q in spots:
            q = q + n * .0008
            for v in d[int(rng.integers(0, len(d) - rays)):][:rays]:
                v = Vector(v)
                if v.dot(n) < 0:
                    v = -v
                if tree.ray_cast(q, v, far)[0] is None:
                    free += 1
                    if free > 1:
                        break
            if free > 1:
                break
        if free < 2:
            drop.append(p.index)
    if drop:
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[i] for i in drop], context='FACES')
        bm.to_mesh(me)
        bm.free()
    return len(drop)
