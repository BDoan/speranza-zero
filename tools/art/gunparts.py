"""What the unusual guns are made with: their surfaces, pipes one can look into, paths, letters.

Used by arsenal.py, household.py and oddities.py. Axes and measures as in guns.py.
"""
import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector

from guns import R, T, surfaces, wood
from kit import cloth, glow, paint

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


# Surfaces that wind round an axis of their own have to know where their part lies while all parts are baked side by side:
# (the node that says where, the name of the part).
WRAPPED = []

FONTS = '/usr/share/fonts/truetype/liberation/'


def letters(k, text, size, at, right, up, mat, font='LiberationSans-Bold', bend=0.0, roll=0.0, spacing=1.0, node=None):
    """Printed letters: flat faces a hair above a surface. right, up: the way the writing runs and its upper side.

    bend: the radius of a pipe that they are wrapped round, with its axis along `up`; roll: the same with its axis along `right`.
    Without the font, Blender's own does."""
    c = bpy.data.curves.new('text', 'FONT')
    c.body, c.size, c.align_x, c.align_y = text, size, 'CENTER', 'CENTER'
    c.resolution_u, c.space_character = 2, spacing
    path = f'{FONTS}{font}.ttf'
    if os.path.exists(path):
        c.font = bpy.data.fonts.load(path, check_existing=True)
    ob = bpy.data.objects.new('text', c)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bm = bmesh.new()
    bm.from_mesh(me)
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=size * .002)
    if bend:
        # Flat faces would sink into the pipe: cut them into narrow strips first.
        wide = max(abs(v.co.x) for v in bm.verts)
        for i in range(-int(wide / bend / .28), int(wide / bend / .28) + 1):
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(i * bend * .28, 0, 0), plane_no=(1, 0, 0))
    if roll:
        tall = max(abs(v.co.y) for v in bm.verts)
        for i in range(-int(tall / roll / .2), int(tall / roll / .2) + 1):
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, i * roll * .2, 0), plane_no=(0, 1, 0))
    r, u = Vector(right).normalized(), Vector(up).normalized()
    out = r.cross(u)
    for v in bm.verts:
        x, y = v.co.x, v.co.y
        if bend:
            v.co = Vector(at) + r * (math.sin(x / bend) * bend) + u * y + out * (math.cos(x / bend) * bend - bend)
        elif roll:
            v.co = Vector(at) + r * x + u * (math.sin(y / roll) * roll) + out * (math.cos(y / roll) * roll - roll)
        else:
            v.co = Vector(at) + r * x + u * y
    bm.normal_update()
    for f in bm.faces:
        if f.normal.dot(out) < 0:
            f.normal_flip()
    return k.add(bm, mat=mat, node=node, smooth=False)


def decal(k, corners, mat, node=None):
    """One flat face; its corners run against the clock when one looks at it."""
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(p) for p in corners])
    return k.add(bm, mat=mat, node=node, smooth=False)
