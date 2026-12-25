"""The ground and mountains as Blender meshes, and the sky, for previews and light baking."""
import math
import os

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
    c = np.where((ground.spots(n)[1] < ground.EDGE)[..., None], lin('#8b8378'), lin('#9c8262'))
    for i, h in enumerate(('#77714a', '#8b7a66', '#665f54', '#857b68')):
        c = c * (1 - w[..., i:i + 1]) + lin(h) * w[..., i:i + 1]
    return c


def photos(m, tex):
    """The photographed surfaces on the close ground, mixed as the game does it (previews only)."""
    n, l = m.node_tree.nodes, m.node_tree.links
    w = ground.layers(1024)
    im = bpy.data.images.new('layers', w.shape[1], w.shape[0], alpha=True, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(w[::-1].astype(np.float32).ravel())
    t = n.new('ShaderNodeTexImage')
    t.image = im
    uv = n.new('ShaderNodeUVMap')
    uv.uv_map = 'map'
    l.new(uv.outputs[0], t.inputs[0])
    sp = n.new('ShaderNodeSeparateColor')
    l.new(t.outputs[0], sp.inputs[0])
    at = n.new('ShaderNodeTexCoord')
    # In the town there are cobbles instead of soil.
    where = n.new('ShaderNodeSeparateXYZ')
    l.new(at.outputs['Object'], where.inputs[0])
    town = n.new('ShaderNodeMath')
    town.operation, town.inputs[1].default_value = 'LESS_THAN', ground.EDGE
    l.new(where.outputs[1], town.inputs[0])
    last = None
    for name, size, k in (('soil', 3.4, None), ('cobble', 3.2, 'town'), ('grass', 4.8, 0), ('gravel', 3, 1), ('asphalt', 5, 2), ('cliff', 6.6, 'a')):
        mp = n.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (1 / size,) * 3
        l.new(at.outputs['Object'], mp.inputs[0])
        q = n.new('ShaderNodeTexImage')
        q.image = bpy.data.images.load(f'{tex}/{name}_c.webp', check_existing=True)
        l.new(mp.outputs[0], q.inputs[0])
        if last is None:
            last = q.outputs[0]
            continue
        x = n.new('ShaderNodeMix')
        x.data_type = 'RGBA'
        l.new(town.outputs[0] if k == 'town' else t.outputs[1] if k == 'a' else sp.outputs[k], x.inputs[0])
        l.new(last, x.inputs[6])
        l.new(q.outputs[0], x.inputs[7])
        last = x.outputs[2]
    l.new(last, n['Principled BSDF'].inputs['Base Color'])


def plants(tex, work):
    """Trees and bushes where the game puts them (previews only)."""
    import json
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{work}/plants.raw.glb')
    new = {o.name: o for o in set(bpy.data.objects) - before}

    def mat(file, holes):
        m = bpy.data.materials.new(file)
        m.use_nodes = True
        n, l = m.node_tree.nodes, m.node_tree.links
        q = n.new('ShaderNodeTexImage')
        q.image = bpy.data.images.load(f'{tex}/{file}_c.webp', check_existing=True)
        b = n['Principled BSDF']
        b.inputs['Roughness'].default_value = .9
        b.inputs['Specular IOR Level'].default_value = .1
        l.new(q.outputs[0], b.inputs['Base Color'])
        if holes:
            l.new(q.outputs[1], b.inputs['Alpha'])
        return m
    leaf, bark = mat('leaves', True), mat('bark', False)
    for o in new.values():
        o.hide_render = True
        o.data.materials.clear()
        o.data.materials.append(leaf if o.name.endswith('leaf') else bark)
    d = json.load(open(f'{work}/level.json'))
    todo = [(k, i, t) for i, (k, *t) in enumerate(d['trees'])] + [('bush', i, t) for i, t in enumerate(d['bushes'])]
    for kind, i, (x, z, y, s, a) in todo:
        v = i % (1 if kind == 'cypress' else 2)
        for part in ('wood', 'leaf'):
            src = new.get(f'{kind}{v}_0_{part}')
            if src:
                c = bpy.data.objects.new('plant', src.data)
                c.location, c.rotation_euler, c.scale = (x, -y, z), (0, 0, a), (s, s, s)
                bpy.context.scene.collection.objects.link(c)


def build(tex, fine=False):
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
    if fine:
        photos(m, tex)
    x, y, h = ground.close()
    p = np.stack([x.ravel(), y.ravel(), h.ravel()], 1)
    i = np.arange(h.size).reshape(h.shape)
    q = np.stack([i[1:, :-1], i[1:, 1:], i[:-1, 1:], i[:-1, :-1]], 2).reshape(-1, 4)
    close = grid_mesh('close', p, q, m)
    lay = close.data.uv_layers.new(name='map')
    vi = np.zeros(len(close.data.loops), np.int32)
    close.data.loops.foreach_get('vertex_index', vi)
    u = ground.place(*p[vi][:, :2].T)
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
    for name, x, y0, y1, z in (('water', 26, 59, 72, -.75), ('lake', 130, 83.6, 300, ground.LAKE)):
        grid_mesh(name, np.array([(-x, y0, z), (x, y0, z), (x, y1, z), (-x, y1, z)], float), np.array([[0, 1, 2, 3]]), w, False)
    return close


def stand(tex, work):
    """The ground with its photographs for previews. It is kept in the work folder, because its heights take a minute."""
    kept = f'{work}/ground.preview.blend'
    if os.path.exists(kept):
        with bpy.data.libraries.load(kept) as (there, here):
            here.objects = there.objects
        for o in here.objects:
            bpy.context.scene.collection.objects.link(o)
        return
    before = set(bpy.data.objects)
    build(tex, True)
    for im in bpy.data.images:
        if im.source == 'GENERATED':
            im.pack()
    bpy.data.libraries.write(kept, set(bpy.data.objects) - before, path_remap='ABSOLUTE')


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
