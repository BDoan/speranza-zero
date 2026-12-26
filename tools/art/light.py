"""Bakes the light that falls on the valley and its big buildings and writes the files the game loads.

    python -I light.py uv     <tex> <work> <object> [size]     unwrap for the light map -> <object>.uv.blend
    python -I light.py bake   <tex> <work> <part> <pass> [samples]
                              part: level | ground | probe | <house> | <house>_boxes | <house>_people
                              pass: sky | bounce | sun | lamp | main | film
    python -I light.py finish <tex> <work> <game asset folder> [house]     (into <…>/level, <…>/hotel, <…>/power …)
                              house: only this one has changed since the last time

Objects: `level` (level.py) and the houses `hotel` (hotel.py) and `power` (powerhouse.py), in the work folder as
<object>.raw.blend. Passes: `sky` = light of the sky with every bounce, `bounce` = sunlight after its first hit,
`sun` = where the sun itself reaches (the game multiplies its live sun with it), `lamp` = the lamps with every bounce,
`main` = the lamps that burn only when the mains are on, `film` = what the screen of the cinema throws back.
"""
import json
import math
import os
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import bpy
import numpy as np

import bl
import cinema_plan
import ground
import powerhouse_plan
import store_plan
import terrain
from mathutils import Vector

TOP = 2.2          # brightest light the pictures hold
SIZES = {'level': 2048, 'ground': (1024, 2048), 'probe': (160, 320), 'hotel': 2048, 'power': 2048, 'town': 2048, 'base': 1536, 'cinema': 1536, 'store': 2048}
UNLIT = ('lamp', 'glass', 'mains', 'water')
# The big buildings, and where light is measured in them for people: least x and y, squares along x and y, floors,
# height of the lowest, from floor to floor, how wide the squares are. The town lies in the open air: there the light
# near the ground (`probe`) counts, and its lamps shine into the picture of the sky's light.
HOUSES = {'hotel': [dict(x0=-72, y0=10, nx=23, ny=39, z0=.45, step=3.4, levels=7, wide=1)], 'power': powerhouse_plan.PEOPLE, 'town': [],
          'base': [dict(x0=-134, y0=-44, nx=26, ny=30, z0=68, step=3, levels=2, wide=1)], 'cinema': cinema_plan.PEOPLE, 'store': store_plan.PEOPLE}
OPEN = ('town',)
# These stand apart from the valley, high above it: nobody comes there in a raid, and their solids are their own.
APART = ('base',)
LIGHTS = ('sky', 'bounce', 'lamp', 'main', 'film')
LISTS = ('trees', 'stations', 'shelters', 'lifts', 'landmarks')      # these go into the lists of the valley
# What stands round a place while its light is worked out. One sees nothing of the others from there.
ROUND = {'hotel': ('level', 'power'), 'power': ('level',), 'town': ('level',), 'base': (), 'cinema': ('town',), 'store': ('town',)}


def log(*a):
    print(*a, flush=True)


# ------------------------------------------------------------------ unwrapping
def uv(tex, work, name, size=0):
    size = size or SIZES[name]
    bpy.ops.wm.open_mainfile(filepath=f'{work}/{name}.raw.blend')
    ob = bpy.data.objects[name]
    for o in bpy.context.selected_objects:
        o.select_set(False)
    me = ob.data
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    lm = me.uv_layers.new(name='light')
    me.uv_layers.active = lm
    lm.active_render = True
    n = len(me.polygons)
    lit = np.zeros(n, np.int32)
    me.attributes['lit'].data.foreach_get('value', lit)
    mat = np.zeros(n, np.int32)
    me.polygons.foreach_get('material_index', mat)
    names = [m.name for m in me.materials]
    lit[np.isin(mat, [names.index(x) for x in UNLIT if x in names])] = 0
    # Unlit faces (ropes, lamps, glass) keep out of the way: all in one corner that is always open sky.
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_mode(type='FACE')
    bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.object.mode_set(mode='OBJECT')
    me.polygons.foreach_set('select', lit.astype(bool))
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    # Less room for what is far away or only a sticker.
    scale = np.zeros(n, np.float32)
    me.attributes['room'].data.foreach_get('value', scale)
    scale[mat == names.index('decal')] = .30
    if 'iron' in names:
        scale[mat == names.index('iron')] = .35
    start = np.zeros(n, np.int32)
    me.polygons.foreach_get('loop_start', start)
    total = np.zeros(n, np.int32)
    me.polygons.foreach_get('loop_total', total)
    pol = np.repeat(np.arange(n), total)
    u = np.zeros(len(me.loops) * 2, np.float32)
    me.uv_layers['light'].data.foreach_get('uv', u)
    u = u.reshape(-1, 2)
    u = u * scale[pol][:, None]      # islands get packed again below, so only their size matters
    me.uv_layers['light'].data.foreach_set('uv', u.ravel())
    log('projected')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, rotate_method='AXIS_ALIGNED', margin_method='ADD', margin=1.6 / size, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    v = np.zeros(len(me.loops) * 2, np.float32)
    me.uv_layers['light'].data.foreach_get('uv', v)
    v = v.reshape(-1, 2)
    keep = lit[pol].astype(bool)
    k = 1 - 10 / size
    v = v * k + 8 / size
    v[~keep] = 3.5 / size
    me.uv_layers['light'].data.foreach_set('uv', v.ravel())
    a = v[keep]
    log('light uv bounds', a.min(0), a.max(0))
    # How many texels a metre gets.
    area3 = np.zeros(n, np.float32)
    me.polygons.foreach_get('area', area3)
    x, y = v[:, 0], v[:, 1]
    nx = np.arange(len(x)) + 1
    nx[start + total - 1] = start
    tw = np.bincount(pol, (x * y[nx] - x[nx] * y) / 2, n)
    big = (lit > 0) & (area3 > .2) & (scale > .9)
    log('texels per metre', np.sqrt(np.abs(tw[big]).sum() / area3[big].sum()) * size, 'used', np.abs(tw[lit > 0]).sum())
    bpy.ops.wm.save_as_mainfile(filepath=f'{work}/{name}.uv.blend', compress=False, relative_remap=False)


# ------------------------------------------------------------------ baking
def trees(work):
    """Those that stand in the streets of the town."""
    return json.load(open(f'{work}/town.json')).get('trees', []) if os.path.exists(f'{work}/town.json') else []


def tree_shades(work):
    """Rough crowns, so that trees shade the ground and the walls."""
    d = json.load(open(f'{work}/level.json'))
    m = bpy.data.materials.new('crown')
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    b.inputs['Base Color'].default_value = (.05, .08, .03, 1)
    t = n.new('ShaderNodeTexNoise')
    t.inputs['Scale'].default_value = 3.2
    r = n.new('ShaderNodeMapRange')
    r.inputs[1].default_value, r.inputs[2].default_value = .40, .50
    c = n.new('ShaderNodeTexCoord')
    l.new(c.outputs['Object'], t.inputs[0])
    l.new(t.outputs[0], r.inputs[0])
    l.new(r.outputs[0], b.inputs['Alpha'])
    import bmesh
    for kind, x, z, y, s, a in d['trees'] + trees(work):
        if ground.rect(x, -y, (ground.WEST + ground.EAST) / 2, (ground.SOUTH + ground.NORTH) / 2, (ground.EAST - ground.WEST) / 2, (ground.NORTH - ground.SOUTH) / 2) > 30:
            continue
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
        me = bpy.data.meshes.new('crown')
        bm.to_mesh(me)
        bm.free()
        me.materials.append(m)
        o = bpy.data.objects.new('crown', me)
        o.location, o.scale = ((x, -y, z + 7.2 * s), (3.7 * s, 3.7 * s, 1.35 * s)) if kind == 'pine' else ((x, -y, z + 4.4 * s), (.9 * s, .9 * s, 4.0 * s))
        bpy.context.scene.collection.objects.link(o)


def lamps(path, key='lamps', watts=14):
    d = json.load(open(path))
    for x, z, y, col, power, reach in d[key]:
        o = bpy.data.objects.new('lamp', bpy.data.lights.new('lamp', 'POINT'))
        o.data.energy, o.data.shadow_soft_size = power * watts, .25
        o.data.color = tuple((int(col[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5))
        o.location = (x, -y, z)
        bpy.context.scene.collection.objects.link(o)


def shine(what):
    """Round windows with the lake behind them, and glass with the mains behind it."""
    for name, power in (('water', 3.0 if what == 'sky' else 0), ('mains', 1.5 if what == 'main' else 0)):
        m = bpy.data.materials.get(name)
        if not m or not power:
            continue
        p = m.node_tree.nodes['Principled BSDF']
        tint = next(n for n in m.node_tree.nodes if n.type == 'ATTRIBUTE')
        m.node_tree.links.new(tint.outputs['Color'], p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = power
    if what == 'sky' and 'power' in bpy.data.objects:
        for x, y, z, r in powerhouse_plan.lakes():
            o = bpy.data.objects.new('lake', bpy.data.lights.new('lake', 'AREA'))
            o.data.shape, o.data.size, o.data.energy, o.data.color = 'DISK', r * 1.8, 190, (.16, .72, .66)
            o.location = (x, y, z)
            bpy.context.scene.collection.objects.link(o)


def film(k=1.0):
    """What the screen of the cinema throws back into the hall while a film runs, and what comes through to the stage."""
    y0, z0, y1, z1 = cinema_plan.SCREEN
    for way, power in ((1, 1500), (-1, 220)):
        o = bpy.data.objects.new('film', bpy.data.lights.new('film', 'AREA'))
        o.data.shape, o.data.size, o.data.size_y, o.data.energy, o.data.color = 'RECTANGLE', y1 - y0 - .2, z1 - z0 - .2, power * k, (1, 1, 1)
        o.location = (cinema_plan.SHEET + way * .06, (y0 + y1) / 2, cinema_plan.STREET + (z0 + z1) / 2)
        o.rotation_euler = (math.pi / 2, 0, -way * math.pi / 2)
        bpy.context.scene.collection.objects.link(o)


def papered():
    """Daylight that comes through the paper over the windows of the department store."""
    for z, top in ((store_plan.FIRST, store_plan.SECOND - store_plan.SLAB), (store_plan.SECOND, store_plan.LID)):
        for (x, y), _, (u, v), lo, hi in store_plan.panes(z, top):
            o = bpy.data.objects.new('pane', bpy.data.lights.new('pane', 'AREA'))
            o.data.shape, o.data.size, o.data.size_y, o.data.energy, o.data.color = 'RECTANGLE', store_plan.PANE, hi - lo, 180, (1, .93, .80)
            o.location = (x + u * .12, y + v * .12, store_plan.STREET + (lo + hi) / 2)
            o.rotation_euler = Vector((-u, -v, 0)).to_track_quat('Z', 'Y').to_euler()
            bpy.context.scene.collection.objects.link(o)


def clear():
    """Glass that lets everything through. One hall has a roof of it."""
    for m in bpy.data.materials:
        if m.name.split('.')[0] == 'glass':
            p = m.node_tree.nodes['Principled BSDF']
            for ln in list(p.inputs['Alpha'].links):
                m.node_tree.links.remove(ln)
            p.inputs['Alpha'].default_value = 0


def scene(work, part):
    """A house with its furniture and what stands round it. From the valley one sees the furniture of the hotel, and
    only the bare walls of the others."""
    house = part.split('_')[0]
    home = house if house in HOUSES else 'hotel'
    bpy.ops.wm.open_mainfile(filepath=f'{work}/{home}.uv.blend')
    for name in ROUND.get(house, ('level', 'power', 'town')):
        with bpy.data.libraries.load(f'{work}/{name}.uv.blend') as (src, dst):
            dst.objects = [name]
        bpy.context.scene.collection.objects.link(dst.objects[0])


def bake(tex, work, part, what, samples=0):
    house, _, of = part.partition('_')
    scene(work, part)
    shine(what)
    if house == 'store':
        clear()
    bpy.ops.preferences.addon_enable(module='cycles')
    s = bpy.context.scene
    s.render.engine, s.cycles.device = 'CYCLES', 'CPU'
    close = terrain.build(tex)
    tree_shades(work)
    sky, sun = what == 'sky', what in ('bounce', 'sun')
    terrain.sky(s, f'{work}/sky.exr' if sky else None, sun=4.2 if sun else 0)
    if not sky:
        s.world.node_tree.nodes['Background'].inputs[1].default_value = 0
    # The lamps of the valley and the town shine into their sky pictures, those of the houses have pictures of their own.
    if sky and (house not in HOUSES or house in OPEN):
        for name in ('level', *OPEN):
            lamps(f'{work}/{name}.json')
    if what == 'lamp':
        lamps(f'{work}/{house}.json')
    if what == 'main':
        lamps(f'{work}/{house}.json', 'mains', 24)
    if what == 'film':
        film()
    if sky and house == 'store':
        papered()
    s.cycles.samples = samples or {'sun': 24}.get(what, 144)
    s.cycles.use_adaptive_sampling = False
    s.cycles.max_bounces, s.cycles.diffuse_bounces = 5, 5
    s.cycles.glossy_bounces, s.cycles.transparent_max_bounces = 0, 6
    s.cycles.sample_clamp_indirect = 3.0
    s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    # Glossy reflections do not matter here and only add noise.
    for m in bpy.data.materials:
        if m.use_nodes and 'Principled BSDF' in m.node_tree.nodes:
            b = m.node_tree.nodes['Principled BSDF']
            for k in ('Metallic', 'Roughness', 'Normal'):
                for ln in list(b.inputs[k].links):
                    m.node_tree.links.remove(ln)
            b.inputs['Metallic'].default_value, b.inputs['Roughness'].default_value = 0, 1
            b.inputs['Specular IOR Level'].default_value = 0
    if part in ('level', *HOUSES):
        ob, layer, size = bpy.data.objects[part], 'light', (SIZES[part],) * 2
    elif part == 'ground':
        ob, layer, size = close, 'map', SIZES[part]
    elif part == 'probe':
        ob, layer, size = probe_plane(), 'map', SIZES[part]
    else:
        ob, size = {'boxes': boxes, 'people': people}[of](work, house)
        layer = 'map'
    im = bpy.data.images.new('bake', *size, alpha=True, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    for m in ob.data.materials:
        n = m.node_tree.nodes
        t = n.new('ShaderNodeTexImage')
        t.image = im
        n.active = t
        t.select = True
    ob.data.uv_layers.active = ob.data.uv_layers[layer]
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    import time
    t0 = time.time()
    f = {'bounce': {'INDIRECT'}, 'sun': {'DIRECT'}}.get(what, {'DIRECT', 'INDIRECT'})
    bpy.ops.object.bake(type='DIFFUSE', pass_filter=f, uv_layer=layer, margin=0, use_clear=True)
    a = np.empty(size[0] * size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    np.save(f'{work}/bake_{part}_{what}.npy', a.reshape(size[1], size[0], 4)[::-1].astype(np.float16))
    log('bake', part, what, s.cycles.samples, 'samples', round(time.time() - t0), 's')
    if what == 'sun' and part in ('level', 'ground', *HOUSES):
        # Facing of each texel, to turn sunlight into "sun reaches here".
        s.cycles.samples = 1
        s.render.bake.normal_space = 'OBJECT'
        bpy.ops.object.bake(type='NORMAL', uv_layer=layer, margin=0, use_clear=True, normal_space='OBJECT')
        im.pixels.foreach_get(a)
        np.save(f'{work}/bake_{part}_normal.npy', a.reshape(size[1], size[0], 4)[::-1].astype(np.float16))


def patches(name, centre, normal, half=.02, width=512):
    """Tiny squares that only feel light, two by two texels each in rows of a picture. Returns the object and the size."""
    n = len(centre)
    k = width // 2
    size = (width, math.ceil(n / k) * 2)
    side = np.where(np.abs(normal[:, 2:]) > .9, [[1.0, 0, 0]], [[0, 0, 1.0]])
    u = np.cross(side, normal)
    u /= np.linalg.norm(u, axis=1, keepdims=True)
    v = np.cross(normal, u)
    p = np.stack([centre + (u * a + v * b) * half for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 1).reshape(-1, 3)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    ob = terrain.grid_mesh(name, p, np.arange(n * 4).reshape(-1, 4), m)
    at = np.stack([np.arange(n) % k, np.arange(n) // k], 1)[:, None] + np.array([(0, 0), (1, 0), (1, 1), (0, 1)])[None]
    uvs = at * 2.0 / np.array(size)
    uvs[..., 1] = 1 - uvs[..., 1]
    lay = ob.data.uv_layers.new(name='map')
    vi = np.zeros(len(ob.data.loops), np.int32)
    ob.data.loops.foreach_get('vertex_index', vi)
    lay.data.foreach_set('uv', uvs.reshape(-1, 2)[vi].astype(np.float32).ravel())
    ob.visible_diffuse = ob.visible_glossy = ob.visible_shadow = ob.visible_transmission = ob.visible_camera = False
    return ob, size


def felt(work, part, what, n):
    """The light on the first n patches of a part."""
    a = np.load(f'{work}/bake_{part}_{what}.npy').astype(np.float32)[..., :3]
    h, w = a.shape[:2]
    return a.reshape(h // 2, 2, w // 2, 2, 3).mean((1, 3)).reshape(-1, 3)[:n]


def turned(q):
    """Rotation matrices of quaternions (x, y, z, w)."""
    x, y, z, w = q.T
    return np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
                     2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
                     2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], 1).reshape(-1, 3, 3)


SIDES = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, 0, 1), (0, 0, -1)], float)     # game axes: y is up


def box_points(work, house):
    """For each piece of furniture four points on five sides of its box, in the axes of the game: centre, normal."""
    d = json.load(open(f'{work}/{house}.json'))
    rows = np.array([r[:9] for r in d['rows']], float)
    box = np.array(d['boxes_of'], float)[rows[:, 0].astype(int)]
    lo, hi = box[:, :3], box[:, 3:]
    R = turned(rows[:, 4:8])
    C, N = [], []
    for n in SIDES:
        ax = int(np.abs(n).argmax())
        a, b = [i for i in range(3) if i != ax]
        for s, t in ((.12, .12), (.88, .12), (.12, .88), (.88, .88)):
            p = np.empty_like(lo)
            p[:, ax] = (hi if n[ax] > 0 else lo)[:, ax] + n[ax] * .008 / rows[:, 8]
            p[:, a] = lo[:, a] + (hi - lo)[:, a] * s
            p[:, b] = lo[:, b] + (hi - lo)[:, b] * t
            C.append(rows[:, 1:4] + rows[:, 8:9] * np.einsum('nij,nj->ni', R, p))
            N.append(np.einsum('nij,j->ni', R, n))
    return np.stack(C, 1).reshape(-1, 3), np.stack(N, 1).reshape(-1, 3)


def tools_axes(p):
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)


def boxes(work, house):
    c, n = box_points(work, house)
    return patches('boxes', tools_axes(c), tools_axes(n))


LOOK = np.array([(0, 0, 1), (.94, 0, -.33), (-.47, .82, -.33), (-.47, -.82, -.33)])


def people_points(g):
    z, y, x = np.meshgrid(np.arange(g['levels']) * g['step'] + g['z0'] + 1.15, (np.arange(g['ny']) + .5) * g['wide'] + g['y0'], (np.arange(g['nx']) + .5) * g['wide'] + g['x0'], indexing='ij')
    return np.stack([x, y, z], -1).reshape(-1, 3)


def people(work, house):
    p = np.concatenate([people_points(g) for g in HOUSES[house]])
    return patches('people', np.repeat(p, 4, 0), np.tile(LOOK, (len(p), 1)))


def probe_plane():
    """A sheet at chest height that feels the light people stand in, without casting any shadow."""
    x, y = np.meshgrid(np.arange(ground.WEST, ground.EAST + 1.0, 2), np.arange(ground.NORTH, ground.SOUTH - 1.0, -2))
    p = np.stack([x.ravel(), y.ravel(), ground.heights(x, y).ravel() + 1.15], 1)
    i = np.arange(x.size).reshape(x.shape)
    q = np.stack([i[1:, :-1], i[1:, 1:], i[:-1, 1:], i[:-1, :-1]], 2).reshape(-1, 4)
    m = bpy.data.materials.new('probe')
    m.use_nodes = True
    ob = terrain.grid_mesh('probe', p, q, m)
    lay = ob.data.uv_layers.new(name='map')
    vi = np.zeros(len(ob.data.loops), np.int32)
    ob.data.loops.foreach_get('vertex_index', vi)
    lay.data.foreach_set('uv', ground.place(*p[vi][:, :2].T).astype(np.float32).ravel())
    ob.visible_diffuse = ob.visible_glossy = ob.visible_shadow = ob.visible_transmission = ob.visible_camera = False
    return ob


# ------------------------------------------------------------------ pictures and geometry for the game
def spread(a, mask, n=6):
    """Grows the light past the edges of its islands."""
    a, m = a.copy(), mask.copy()
    for _ in range(n):
        s, c = np.zeros_like(a), np.zeros(m.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            q = np.roll(m, (dy, dx), (0, 1))
            s += np.roll(a, (dy, dx), (0, 1)) * q[..., None]
            c += q
        new = ~m & (c > 0)
        a[new] = s[new] / c[new][:, None]
        m |= new
    return a, m


def denoise(a):
    import pyoidn
    return pyoidn.denoise(np.ascontiguousarray(a.astype(np.float32)), hdr=True, filter_type='RTLightmap')


def light(work, part):
    b = {k: np.load(f'{work}/bake_{part}_{k}.npy').astype(np.float32) for k in (*LIGHTS, 'sun', 'normal') if os.path.exists(f'{work}/bake_{part}_{k}.npy')}
    mask = b['sky'][..., 3] > .5
    out = {}
    for k in LIGHTS:
        if k not in b:
            continue
        a, m = spread(b[k][..., :3], mask, 10)
        a[~m] = np.median(a[mask], 0)
        out[k] = np.clip(denoise(a), 0, None)
    if 'normal' in b:
        n = b['normal'][..., :3] * 2 - 1
        n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-4)
        f = (n * terrain.sun_vector()).sum(2)
        lum = b['sun'][..., :3].mean(2) / (4.2 * np.mean((1, .83, .62)) / math.pi)
        v = np.clip(lum / np.maximum(f, .06), 0, 1)
        v = np.where(f < .06, 0, v)
        v, _ = spread(v[..., None], mask & (f > .06), 6)
        out['sun'] = v[..., 0]
    out['mask'] = mask
    return out


def save_light(a, path, q=90):
    from PIL import Image
    e = np.clip(a / TOP, 0, 1)
    e = np.where(e < .0031308, e * 12.92, 1.055 * np.maximum(e, 1e-9) ** (1 / 2.4) - .055)   # sRGB, undone by the GPU
    Image.fromarray((e * 255 + .5).astype(np.uint8)).save(path, quality=q, method=5)


def grey(v, path, q):
    from PIL import Image
    Image.fromarray((np.clip(v, 0, 1) * 255 + .5).astype(np.uint8)).save(path, quality=q, method=5)


SHADE = .4


def lift(c, white, where=1.0):
    """What the screen can show between sun and shade is less than what eyes can see. Streets between high walls would be too
    dark to play in: their shade gets light back, the deeper the more, and stays as uneven as it was."""
    k = np.clip(c.mean(-1, keepdims=True) / white.mean(), 1e-3, 1) ** (SHADE - 1)
    return c * (1 + (np.minimum(k, 5.5) - 1) * where)


def town_part(a):
    """1 for the rows of a picture of the ground that show the town, 0 for the valley above it."""
    v = (np.arange(a.shape[0]) + .5) / a.shape[0]
    return (ground.NORTH - v * (ground.NORTH - ground.SOUTH) < ground.EDGE - 1.4).astype(float)[:, None, None]


def finish(work, game, only=None):
    level = f'{game}/level'
    os.makedirs(level, exist_ok=True)
    white = np.load(f'{work}/white.npy') if only else valley(work, level)
    for house in [only] if only else HOUSES:
        indoors(work, house, f'{game}/{house}', white)
    solids(work, level)


def valley(work, level):
    """All that belongs to the valley itself. Returns the light on open ground."""
    from scipy import ndimage
    L = light(work, 'ground')
    c = L['sky'] + L['bounce']
    open_ = np.percentile(c.mean(2), 85)
    white = c[np.abs(c.mean(2) - open_) < .02].mean(0)
    log('open ground light', white)
    np.save(f'{work}/white.npy', white)
    # The town begins behind its wall.
    c = lift(c, white, town_part(c))
    save_light(c, f'{level}/ground_light.webp')
    grey(L['sun'], f'{level}/ground_sun.webp', 82)
    L = light(work, 'level')
    c, v = L['sky'] + L['bounce'], L['sun']
    c[-8:, :8], v[-8:, :8] = white, 1
    save_light(c, f'{level}/level_light.webp')
    grey(v, f'{level}/level_sun.webp', 84)
    # Light around people: skip what was measured inside solid things.
    p = np.load(f'{work}/bake_probe_sky.npy').astype(np.float32)[..., :3] + np.load(f'{work}/bake_probe_bounce.npy').astype(np.float32)[..., :3]
    bad = p.mean(2) < .02
    p, _ = spread(p, ~bad, 12)
    p = ndimage.gaussian_filter(p, (.8, .8, 0))
    p = lift(p, white, town_part(p))
    save_light(p, f'{level}/probe.png')
    ground_files(level)
    mountains(level)
    geometry(work)
    return white


def indoors(work, house, out, white):
    """The light in a house, on its furniture and round people in it."""
    os.makedirs(out, exist_ok=True)
    L = light(work, house)
    c, v = L['sky'] + L['bounce'], L['sun']
    if house in OPEN:
        c = lift(c, white)
    c[-8:, :8], v[-8:, :8] = white, 1
    save_light(c, f'{out}/light.webp', 88)
    grey(half(v), f'{out}/sun.webp', 80)
    # Few and dim lamps get by with half the size where the mains have a picture of their own.
    if 'lamp' in L:
        save_light(half(L['lamp']) if 'main' in L else L['lamp'], f'{out}/lamp.webp', 88)
    if 'main' in L:
        save_light(L['main'], f'{out}/main.webp', 88)
    if 'film' in L:
        save_light(half(L['film']), f'{out}/film.webp', 88)
    dressed(work, house, out, white)


def half(a):
    return a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2, *a.shape[2:]).mean((1, 3))


def dressed(work, house, out, white):
    """The light on the furniture (four points on five sides of every piece) and round people on each floor."""
    d = json.load(open(f'{work}/{house}.json'))
    n = len(d['rows'])
    main, screen = 'mains' in d, house == 'cinema'
    on = lambda k: felt(work, f'{house}_boxes', k, n * 20)
    sky, sun = on('sky') + on('bounce'), on('sun')
    lamp = np.zeros_like(sky) if house in OPEN else on('lamp')
    kinds = [sky, lamp] + ([on('main')] if main else []) + ([on('film')] if screen else [])
    both = sum(kinds).mean(1).reshape(n, 20)
    # Points that ended up inside a wall or a neighbour feel nothing: they take half of what the others feel.
    dark = both < .04 * np.median(np.sort(both, 1)[:, 10:], 1)[:, None]
    for a in kinds:
        a = a.reshape(n, 20, 3)
        w = (~dark)[..., None]
        mean = (a * w).sum(1, keepdims=True) / np.maximum(1, w.sum(1, keepdims=True))
        a[:] = np.where(w, a, mean * .5)
    sun = np.repeat((sun.reshape(n, 20, 3).max((1, 2)) > .02)[:, None, None], 20, 1).repeat(3, 2) * TOP
    kinds = [k.reshape(n, 20, 3) for k in kinds]
    if house in OPEN:
        kinds[0] = lift(kinds[0], white)
    save_light(np.concatenate([*kinds[:2], sun, *kinds[2:]], 0), f'{out}/pieces.png')
    if HOUSES[house]:
        around(work, house, d, len(kinds), out)
    out_ = {k: d[k] for k in ('pieces', 'rows', 'lamps', 'fires', 'cases', 'places', 'tops', 'rooms', 'loose', 'swaps', 'shut', 'parts', 'ways') if k in d}
    if house in APART:
        out_.update({k: d[k] for k in ('stages', 'spots')}, alone={k: d[k] for k in ('floor', 'area', 'limit', 'boxes', 'cyls', 'floors')})
    json.dump({**out_, **({'open': True} if house in OPEN else {}), **({'film': True} if screen else {}), **({'sale': True} if house == 'store' else {}), 'boxes': d['boxes_of'], 'main': main, 'people': [[g['x0'], -g['y0'] - g['ny'] * g['wide'], g['nx'], g['ny'], g['levels'], g['z0'], g['step'], g['wide']] for g in HOUSES[house]]},
              open(f'{out}/house.json', 'w'), separators=(',', ':'))
    log('furniture', house, n, 'dark points', int(dark.sum()))


def around(work, house, d, kinds, out):
    """The light round people on each floor of a house."""
    b = np.array([r[:9] for r in d['boxes']], float)
    lit, start, walled = [[] for _ in range(kinds)], 0, 0
    for g in HOUSES[house]:
        shape = (g['levels'], g['ny'], g['nx'])
        q = people_points(g)
        # Points inside walls and wardrobes take the light next to them on the same floor.
        inside = np.zeros(len(q), bool)
        for x, y, z, hx, hy, hz, yaw, *_ in b:
            r = q - (x, -z, y)
            c, s = math.cos(yaw), math.sin(yaw)
            u, v = r[:, 0] * c - r[:, 1] * s, r[:, 0] * s + r[:, 1] * c
            inside |= (np.abs(u) < hx + .12) & (np.abs(v) < hz + .12) & (np.abs(r[:, 2]) < hy + .1)
        ok = ~inside.reshape(shape)
        for k, part in enumerate((('sky', 'bounce'), ('lamp',), ('main',), ('film',))[:kinds]):
            a = sum(felt(work, f'{house}_people', w, (start + len(q)) * 4) for w in part)[start * 4:].reshape(-1, 4, 3)
            a = (a[:, 0] * .5 + a[:, 1:].mean(1) * .5).reshape(*shape, 3)
            lit[k] += [spread(e, f, 30)[0].reshape(-1, 3) for e, f in zip(a, ok)]
        start, walled = start + len(q), walled + int(inside.sum())
    # One light after the other, in rows of 128 points.
    flat = [np.concatenate(k) for k in lit]
    flat = [np.pad(k, ((0, -len(k) % 128), (0, 0))).reshape(-1, 128, 3) for k in flat]
    save_light(np.concatenate(flat, 0), f'{out}/people.png')
    log('people', house, start, 'inside walls', walled)


def openness(p):
    """How much of the sky a point above the ground sees, 0..1."""
    s = np.zeros(len(p))
    for k in range(10):
        t = 2 * math.pi * k / 10
        top = np.zeros(len(p))
        for d in (12, 30, 70, 150, 300):
            top = np.maximum(top, (ground.heights(p[:, 0] + math.cos(t) * d, p[:, 1] + math.sin(t) * d) - p[:, 2]) / d)
        s += 1 - np.sin(np.arctan(top))
    return s / 10


def solids(work, level):
    """What one cannot walk through in all places together, and the light on each plant."""
    d = json.load(open(f'{work}/level.json'))
    for name in (h for h in HOUSES if h not in APART):
        house = json.load(open(f'{work}/{name}.json'))
        for k in ('boxes', 'cyls', 'floors', *(LISTS if name in OPEN else ())):
            d[k] = d.get(k, []) + house.get(k, [])
    for key, up in (('trees', 6.0), ('bushes', .8)):
        q = np.array([t[-5:] for t in d[key]], float)
        at = np.stack([q[:, 0], -q[:, 2], q[:, 1] + up * q[:, 3]], 1)
        sun, sky = ground.sunlit(at), openness(at)
        for t, a, b in zip(d[key], sun, sky):
            t += [round(float(a), 2), round(float(min(1, b * 1.12)), 2)]
    json.dump(d, open(f'{level}/level.json', 'w'), separators=(',', ':'))


def ground_files(level):
    """Heights of the ground, and what covers it."""
    from PIL import Image
    _, _, h = ground.close()
    np.round(h * 100).astype('<i2').tofile(f'{level}/ground.bin')
    w = ground.layers(1024)
    Image.fromarray((w[..., :3] * 255 + .5).astype(np.uint8)).save(f'{level}/splat.webp', quality=88, method=5)


def mountains(level):
    """The land beyond the valley floor: rings of points, with sun and openness for each."""
    p, _ = ground.backdrop()
    around = ground.AROUND
    sun, open_ = ground.sunlit(p), openness(p)
    with open(f'{level}/far.bin', 'wb') as f:
        np.array([len(p) // around, around], '<u4').tofile(f)
        (p[:, :2] * 20).round().astype('<i2').tofile(f)
        np.round(p[:, 2] * 20).astype('<i2').tofile(f)
        (np.clip(sun, 0, 1) * 255).astype(np.uint8).tofile(f)
        (np.clip(open_, 0, 1) * 255).astype(np.uint8).tofile(f)
    log('far', len(p))


def geometry(work):
    """The valley's own buildings: the dam, four quarters of the valley, and what stands far away."""
    import house_out
    bpy.ops.wm.open_mainfile(filepath=f'{work}/level.uv.blend')
    c, name, _ = house_out.corners(bpy.data.objects['level'], 'light')
    at = c['position'].reshape(-1, 3, 3).mean(1)
    x, z = at[:, 0], at[:, 2]
    zone = np.where(z < -68, 4, (x > 0).astype(int) + 2 * (z < 2).astype(int))
    zone = np.where((np.abs(x) > 78) | (z > 78), 5, zone)
    house_out.write(c, name, zone, f'{work}/level.raw.glb')


if __name__ == '__main__':
    a = sys.argv[1:]
    P = [os.path.abspath(a[1]), os.path.abspath(a[2])]
    if a[0] == 'uv':
        uv(*P, a[3], *[int(x) for x in a[4:]])
    elif a[0] == 'bake':
        bake(*P, a[3], a[4], *[int(x) for x in a[5:]])
    else:
        finish(P[1], os.path.abspath(a[3]), *a[4:])
