"""The ground and mountains as Blender meshes, and the sky, for previews and light baking."""
import math

import bpy
import numpy as np

import ground


def grid_mesh(name, p, q, mat, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata(p.tolist(), [], q.tolist())
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
    me.materials.append(mat)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def albedo(n=1024):
    """Average ground colours, for light bouncing off the ground and for previews."""
    lin = lambda h: np.array([(int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)])
    w = ground.layers(n)
    c = np.ones((n, n, 3)) * lin('#9c8262')
    for i, h in enumerate(('#77714a', '#8b7a66', '#665f54', '#857b68')):
        c = c * (1 - w[..., i:i + 1]) + lin(h) * w[..., i:i + 1]
    return c


def build(tex):
    m = bpy.data.materials.new('close')
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    c = albedo()
    im = bpy.data.images.new('ground', c.shape[1], c.shape[0], alpha=False, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.concatenate([c[::-1], np.ones((*c.shape[:2], 1))], 2).astype(np.float32).ravel())
    t = n.new('ShaderNodeTexImage')
    t.image = im
    uv = n.new('ShaderNodeUVMap')
    uv.uv_map = 'map'
    l.new(uv.outputs[0], t.inputs[0])
    l.new(t.outputs[0], n['Principled BSDF'].inputs['Base Color'])
    n['Principled BSDF'].inputs['Roughness'].default_value = .95
    x, y, h = ground.close()
    k = x.shape[0]
    p = np.stack([x.ravel(), y.ravel(), h.ravel()], 1)
    i = np.arange(k * k).reshape(k, k)
    q = np.stack([i[1:, :-1], i[1:, 1:], i[:-1, 1:], i[:-1, :-1]], 2).reshape(-1, 4)
    close = grid_mesh('close', p, q, m)
    lay = close.data.uv_layers.new(name='map')
    vi = np.zeros(len(close.data.loops), np.int32)
    close.data.loops.foreach_get('vertex_index', vi)
    u = (p[vi][:, :2] + ground.HALF) / (2 * ground.HALF)
    lay.data.foreach_set('uv', u.astype(np.float32).ravel())
    f = bpy.data.materials.new('far')
    f.use_nodes = True
    f.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.16, .155, .10, 1)
    f.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .95
    fp, fq = ground.backdrop()
    grid_mesh('far', fp, fq, f)
    w = bpy.data.materials.new('water')
    w.use_nodes = True
    b = w.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value = (.03, .07, .06, 1), .06
    grid_mesh('water', np.array([(-26, 59, -.75), (26, 59, -.75), (26, 72, -.75), (-26, 72, -.75)], float), np.array([[0, 1, 2, 3]]), w, False)
    return close


def sun_vector():
    e = math.radians(ground.SUN_ELEVATION)
    return np.array([ground.SUN[0] * math.cos(e), ground.SUN[1] * math.cos(e), math.sin(e)])


def sky(s, hdr=None, sun=4.2, strength=1.0, haze=False):
    """The sky picture (sky.exr from sky.py) and a sun lamp."""
    from mathutils import Vector
    wd = bpy.data.worlds.new('sky')
    s.world = wd
    wd.use_nodes = True
    n, l = wd.node_tree.nodes, wd.node_tree.links
    bg = n['Background']
    bg.inputs[1].default_value = strength
    if hdr:
        e = n.new('ShaderNodeTexEnvironment')
        e.image = bpy.data.images.load(hdr)
        l.new(e.outputs[0], bg.inputs[0])
    else:
        bg.inputs[0].default_value = (.42, .58, .85, 1)
    if sun:
        o = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
        o.data.energy, o.data.angle = sun, math.radians(1.1)
        o.data.color = (1, .83, .62)
        o.rotation_euler = Vector(sun_vector()).to_track_quat('Z', 'Y').to_euler()
        s.collection.objects.link(o)
