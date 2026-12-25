"""Small helpers around Blender's Python module (pip install bpy)."""
import math

import bpy
import numpy as np
from mathutils import Matrix, Vector


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module='cycles')
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = 24
    s.cycles.use_denoising = True
    s.view_settings.view_transform = 'AgX'
    return s


def mesh(name, verts, faces, mats=(), face_mats=None, uvs=None, face_uvs=None, smooth=True):
    """verts are glTF style (+Y up, facing +Z); Blender wants +Z up."""
    v = np.asarray(verts, float)
    v = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
    me = bpy.data.meshes.new(name)
    me.from_pydata(v.tolist(), [], [list(f) for f in faces])
    if uvs is not None:
        lay = me.uv_layers.new(name='UVMap')
        flat = np.array([uvs[i] for f in face_uvs for i in f], np.float32)
        lay.data.foreach_set('uv', flat.ravel())
    for m in mats:
        me.materials.append(m)
    if face_mats is not None:
        me.polygons.foreach_set('material_index', face_mats)
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def image_material(name, path, normal=None, rough=.8, metal=0.0, tint=None, alpha=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if path:
        t = n.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(path, check_existing=True)
        if tint:
            mix = n.new('ShaderNodeMix')
            mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
            mix.inputs[0].default_value = 1
            l.new(t.outputs['Color'], mix.inputs[6])
            mix.inputs[7].default_value = (*tint, 1)
            l.new(mix.outputs[2], b.inputs['Base Color'])
        else:
            l.new(t.outputs['Color'], b.inputs['Base Color'])
        if alpha:
            l.new(t.outputs['Alpha'], b.inputs['Alpha'])
    elif tint:
        b.inputs['Base Color'].default_value = (*tint, 1)
    if normal:
        t = n.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(normal, check_existing=True)
        t.image.colorspace_settings.name = 'Non-Color'
        k = n.new('ShaderNodeNormalMap')
        l.new(t.outputs['Color'], k.inputs['Color'])
        l.new(k.outputs['Normal'], b.inputs['Normal'])
    return m


def look_at(ob, target):
    d = Vector(target) - ob.location
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def studio(scene, sun=3.0, sky=.7, ground=True):
    w = bpy.data.worlds.new('w')
    scene.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.62, .72, .85, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = sky
    s = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    s.data.energy, s.data.angle = sun, .02
    s.data.color = (1, .9, .75)
    s.rotation_euler = (math.radians(48), math.radians(8), math.radians(-38))
    scene.collection.objects.link(s)
    if ground:
        me = bpy.data.meshes.new('ground')
        me.from_pydata([(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [], [(0, 1, 2, 3)])
        g = bpy.data.objects.new('ground', me)
        scene.collection.objects.link(g)
        m = bpy.data.materials.new('g')
        m.use_nodes = True
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.32, .27, .2, 1)
        me.materials.append(m)


def camera(scene, loc, target, lens=50, ortho=None):
    c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(c)
    c.location = loc
    look_at(c, target)
    c.data.lens = lens
    if ortho:
        c.data.type, c.data.ortho_scale = 'ORTHO', ortho
    scene.camera = c
    return c


def render(scene, path, w=640, h=640, samples=24):
    scene.cycles.samples = samples
    r = scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100
    r.image_settings.file_format = 'JPEG'
    r.image_settings.quality = 88
    r.filepath = path
    bpy.ops.render.render(write_still=True)
