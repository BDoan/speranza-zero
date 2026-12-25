"""Everybody who is not the player: clothes, heads, hair and hats in grey, and the shapes that bend them to any body.

    python -I tools/art/folk.py <MakeHuman assets> <Quaternius folder> <out folder>
    node tools/art/folk_pack.mjs <folder with node_modules> <out folder> public/assets/people

All pieces are made on the lifter's body and share one picture. The game picks pieces, dyes and shapes
for every person and joins them into one mesh (`src/entities/wardrobe.ts`, `src/entities/look.ts`).
"""
import json
import multiprocessing
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageDraw
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bl
import folk_clothes
import folk_head
import folk_hotel
from body import top_weights
from folk_body import (HEAD_LOW, Head, Shapes, corner_uv, limb, raster, sample, spread, triangles)
from folk_hair import STYLES, comb, hairstyle
from folk_wear import SLOTS, Cut, Tailor, look_up, picture, slots
from gltf_out import geometry
from kit import SURFACES, Nodes, active, bake, finish, join, pack_maps, to_srgb, unwrap
from people import read, store
from rig import mat_q

TROUSERS = ['jeans', 'cargo', 'breeches', 'slim', 'shorts']
HATS = ['beanie', 'cap', 'brim', 'bucket', 'flyer', 'kerchief', 'balaclava', 'tophat', 'bell', 'pillbox']
SLEEVES = ['jacket', 'shirt', 'tee', 'tank', 'jumper', 'parka', 'coat', 'robe', 'boiler', 'dungarees', 'tails', 'tunic', 'bowtie']
SKIRTS = ['jacket', 'shirt', 'tee', 'tank', 'jumper', 'parka', 'coat', 'robe', 'tails', 'tunic', 'puffer', 'shafts']
HAIR = [*STYLES, 'mohawk']
#: What may lie over a piece. Covered points are drawn in to the skin, so that nothing pokes through. At most 16 each.
UNDER = {**{n: SKIRTS for n in TROUSERS},
         **{n: ['puffer', 'waist'] for n in ('shirt', 'tee', 'tank', 'jumper')},
         **{n: HATS for n in HAIR},
         'breeches': [*SKIRTS, 'boots'],
         'boiler': ['puffer', 'shafts'], 'dungarees': ['puffer', 'shafts'], 'chest': ['coat', 'robe'], 'bowtie': ['tails'],
         **{n: SLEEVES for n in ('head', 'hands', 'forearms', 'shoulders')}, 'legs': ['shorts']}
#: Hard things keep their form: they are only stretched and moved as a whole.
FIT = ['cap', 'brim', 'bucket', 'tophat', 'bell', 'pillbox', 'goggles', 'glasses', 'visor', 'respirator', 'headset', 'bobble']
#: How much larger or smaller than its true size a material's share of the picture is.
SHARE = {**{f'hair_{n}': .55 for n in HAIR}, 'forearm': .45, 'shoulder': .45, 'leg': .4, 'undershirt': .6, 'fur': .7, 'beard': .8,
         'coat_skirt1': .8, 'coat_skirt-1': .8, 'tails_tail1': .8, 'tails_tail-1': .8, 'suitcase': .8, 'cloak': .75, 'poncho': .9, 'goggle_glass': .5, 'glasses_glass': .5,
         'goggle_frame': 1.4, 'filter': 1.3, 'filter_cap': 1.3, 'headset': 1.2, 'palm': 1.1, 'tip': 1.1}
SKINS = ['young_african_female', 'young_african_male', 'young_asian_female', 'young_asian_male', 'young_caucasian_female',
         'young_caucasian_male', 'middleage_african_male', 'middleage_asian_female', 'middleage_caucasian_female',
         'middleage_caucasian_male', 'old_african_female', 'old_african_male', 'old_asian_male', 'old_caucasian_female',
         'old_caucasian_male']
#: Metres per step of the stored numbers.
STEP, TUCK = 1 / 16384, .0006
GUIDES = 900


def say(*a):
    print('%6.0fs' % (time.time() - START), *a, flush=True)


START = time.time()


def together(work, items):
    """Runs work on every item in processes of their own. They know everything this one knows, but must not touch Blender."""
    global _work
    _work = work
    with multiprocessing.get_context('fork').Pool(min(4, os.cpu_count() or 1)) as pool:
        return pool.map(_call, items, chunksize=1)


def _call(item):
    return _work(item)


# ---------------------------------------------------------------- making the pieces

def hair_material(name, look, height):
    mat = bpy.data.materials.new('hair_' + name)
    n = Nodes(mat)
    b = n.new('Bump', Strength=1, Distance=1, Height=n.new('SeparateColor', Color=look_up(n, picture(name + '_h', height))).outputs[0])
    finish(mat, look_up(n, picture(name + '_c', look)), .58, 0.0, b.outputs[0])
    return slots(mat, 'hair', pattern=False)


def make(t, skull):
    for f in (*folk_clothes.ALL, *folk_hotel.CLOTHES):
        f(t)
    say('clothes')
    folk_head.everything(t, skull)
    for f in folk_hotel.HEADS:
        f(t, skull)
    say('hats, masks, beards')
    head = t.names.index('Head')
    for name, combed in zip(HAIR, together(lambda n: comb(t, skull, n), HAIR)):
        pos, tr, uv, look, height = hairstyle(name, combed)
        c = Cut(pos, [tuple(int(i) for i in q) for q in tr], (uv * [1, -1] + [0, 1]).reshape(-1, 2), np.zeros((len(pos), len(t.names))))
        # Long hair moves with neck and shoulders where it lies on them.
        c.w = t.bones_at(pos, 40, .03)
        k = np.clip((pos[:, 1] - 1.50) / .06, 0, 1)[:, None]
        stiff = np.zeros_like(c.w)
        stiff[:, head] = 1
        c.w = c.w * (1 - k) + stiff * k
        t.add(name, c, hair_material(name, look, height))
    say('hair')
    for ob in t.kit.parts:
        if 'jo' in ob.data.attributes:
            continue
        # Modelled things move with one bone, or with the skin under them.
        co = points(ob)
        w = np.zeros((len(co), len(t.names)))
        if ob['bone']:
            w[:, t.skel.index[ob['bone']]] = 1
        else:
            w = t.bones_at(co, 24, .03)
        store(ob, *top_weights(w))


def points(ob):
    """Vertex positions in glTF axes."""
    co = np.zeros(len(ob.data.vertices) * 3, np.float32)
    ob.data.vertices.foreach_get('co', co)
    return np.stack([co[0::3], co[2::3], -co[1::3]], 1).astype(float)


def tree_of(obs):
    vs, fs = [], []
    for ob in obs:
        o = len(vs)
        vs += [Vector(p) for p in points(ob)]
        fs += [[o + i for i in p.vertices] for p in ob.data.polygons]
    return BVHTree.FromPolygons(vs, fs)


def covers(t):
    """For every point: which other pieces lie over it, and the way back to the skin."""
    skin = t.metres(t.h.pos)[:13380]
    f = triangles(t.h.faces[t.h.faces.max(1) < 13380].tolist())
    body = BVHTree.FromPolygons([Vector(p) for p in skin], f.tolist())
    by = {}
    for ob in t.kit.parts:
        by.setdefault(ob['node'], []).append(ob)
    trees = {n: tree_of(by[n]) for n in sorted({o for v in UNDER.values() for o in v} - {'waist'})}
    trees['waist'] = tree_of(by['jeans'])
    todo = [(name, points(ob)) for name, obs in by.items() for ob in obs]

    def look(job):
        name, p = job
        # The neck reaches far down under every top, for the widest neckline.
        over, bare = UNDER.get(name, []), {'head': .010, 'hands': .004, 'forearms': .004, 'shoulders': .004, 'legs': .004}.get(name)
        tuck, bits = np.zeros((len(p), 3), np.float32), np.zeros(len(p), np.int32)
        for i, q in enumerate(p if over else ()):
            q = Vector(q)
            s, n, _, d = body.find_nearest(q)
            out = (q - s).normalized() if d > .006 and (q - s).dot(n) > 0 else n
            tuck[i] = -n * bare if bare else s + n * (.0020 if name in HAIR else .0035) - q
            if name in ('hands', 'forearms'):
                ways = [Vector((.010 * np.sign(q.x), -.010, 0))]
            else:
                # Along the skin: up and down, on top of head and shoulders to the front and back, for hair also sideways.
                up = Vector((0, 1, 0)) - n * n.y
                if up.length < .35:
                    up = Vector((0, 0, 1)) - n * n.z
                up = up.normalized() * .014
                ways = [up, n.cross(up)] if name in HAIR else [up]
            # Cloth hides only what lies a bit inside its edges. A hat presses the hair flat, also just beside its rim.
            enough = any if name in HAIR else all
            for k, o in enumerate(over):
                if enough(trees[o].ray_cast(s + e - out * .004, out, .16)[0] is not None for e in (Vector(), *ways, *(-e for e in ways))):
                    bits[i] |= 1 << k
        return tuck, bits
    for ob, (tuck, bits) in zip((ob for obs in by.values() for ob in obs), together(look, todo)):
        a = ob.data.attributes.new('tuck', 'FLOAT_VECTOR', 'POINT')
        a.data.foreach_set('vector', tuck.ravel())
        a = ob.data.attributes.new('cover', 'INT', 'POINT')
        a.data.foreach_set('value', bits)


# ---------------------------------------------------------------- pictures

def bake_one(ob, size, value, samples=6, margin=6):
    """One more picture: value(surface) as light."""
    img = bpy.data.images.new('one', size, size, float_buffer=True, is_data=True)
    done = []
    for m in ob.data.materials:
        s = SURFACES[m.name]
        n = s['nodes']
        t, e = n.new('TexImage'), n.new('Emission')
        t.image = img
        for x in n.t.nodes:
            x.select = False
        t.select = True
        n.t.nodes.active = t
        v = value(s)
        n.link(e.inputs[0], (v, v, v) if isinstance(v, (int, float)) else v)
        n.link(s['out'].inputs[0], e.outputs[0])
        done.append((s, t, e))
    active(ob)
    ob.data.uv_layers.active = ob.data.uv_layers['atlas']
    ob.data.uv_layers['atlas'].active_render = True
    scene = bpy.context.scene
    scene.cycles.samples, scene.cycles.use_denoising = samples, False
    scene.render.bake.margin, scene.render.bake.margin_type = margin, 'EXTEND'
    bpy.ops.object.bake(type='EMIT', use_clear=True, margin=margin)
    a = np.zeros(size * size * 4, np.float32)
    img.pixels.foreach_get(a)
    for s, t, e in done:
        s['nodes'].link(s['out'].inputs[0], s['shader'].outputs[0])
        s['nodes'].t.nodes.remove(t)
        s['nodes'].t.nodes.remove(e)
    bpy.data.images.remove(img)
    return a.reshape(size, size, 4)[::-1, :, :3].copy()


def owners(ob, size):
    """Which material every pixel belongs to, -1 = none."""
    im = Image.new('I', (size, size), -1)
    d = ImageDraw.Draw(im)
    me = ob.data
    uv = np.zeros(len(me.loops) * 2, np.float32)
    me.uv_layers['atlas'].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2) * [size, -size] + [0, size]
    for p in me.polygons:
        d.polygon([tuple(q) for q in uv[p.loop_start:p.loop_start + p.loop_total]], fill=p.material_index)
    return np.asarray(im).copy()


def fill(a, has):
    """Paints the empty parts with the colours around them, coarse to fine, so that small copies of the picture keep clean edges."""
    a, w = a.astype(np.float32), has.astype(np.float32)[:, :, None]
    if a.shape[0] <= 1:
        return a
    n = a.shape[0] // 2
    half = lambda x: x.reshape(n, 2, n, 2, -1).mean((1, 3))
    k = half(w)
    down = fill(half(a * w) / np.maximum(k, 1e-6), k[:, :, 0] > 0)
    return a * w + np.repeat(np.repeat(down, 2, 0), 2, 1) * (1 - w)


def even(color, own, mats):
    """Brings every dyeable material to the same middle grey, so that a dye comes out as chosen."""
    far, ix = nd.distance_transform_edt(own < 0, return_indices=True)
    near = np.where(far < 10, own[tuple(ix)], -1)
    for i, m in enumerate(mats):
        a = own == i
        if not a.any():
            continue
        lum = np.median(color[a].mean(1))
        color[near == i] *= np.clip(.42 / max(lum, .02), .3, 6)
    return np.clip(color, 0, 1)


# ---------------------------------------------------------------- faces

class FaceCells:
    """All skins unrolled the same way, four in a row; the last cell is an eye.

    The fourth channel says where hair can grow: brows, a shaved scalp, a beard's shadow."""

    def __init__(self, t, shapes, size):
        self.t, self.size = t, size
        h, pos = t.h, shapes.pos
        n = size * 2
        main = np.array(shapes.names)[shapes.j[h.faces[:, 0], 0]]
        c = pos[h.faces].mean(1)
        pick = (h.faces.max(1) < 13380) & (c[:, 1] > HEAD_LOW - .02) & np.isin(main, ['Head', 'neck_01', 'spine_03', 'clavicle_l', 'clavicle_r'])
        P = pos[h.faces[pick]].reshape(-1, 3)
        uv = corner_uv(P, np.arange(len(P)).reshape(-1, 4)).reshape(-1, 2)
        q = np.arange(len(P) // 4)[:, None] * 4
        tr = np.concatenate([q + [0, 1, 2], q + [0, 2, 3]])
        far = np.hypot(P[:, 0], P[:, 2] - .045)
        v, ok = raster(uv, far, np.concatenate([h.uvs[h.face_uvs[pick]].reshape(-1, 2), P], 1), n, tr)
        ix = nd.distance_transform_edt(~ok, return_distances=False, return_indices=True)
        self.v, self.n = v[tuple(ix)], n
        self.grow = self._hair()

    def _hair(self):
        """Where the shaved head and the jaw are dark. The game adds the single stubbles: noise packs badly."""
        p = self.v[:, :, 2:5].reshape(-1, 3)
        n = self.n
        r = np.random.default_rng(5)
        a = np.degrees(np.arctan2(p[:, 0], p[:, 2] - .050)).reshape(n, n)
        y, z = p[:, 1].reshape(n, n), p[:, 2].reshape(n, n)
        b = np.abs(a)
        wave = nd.gaussian_filter(r.normal(size=(n, n)), 5)
        wave *= 1.6 / wave.std() * .001
        # The hairline: over the forehead, round the temples, in front of the ears, low at the back.
        line = np.interp(b, [0, 20, 34, 46, 58, 74, 88, 100, 118, 180], [1.704, 1.703, 1.708, 1.694, 1.676, 1.636, 1.628, 1.662, 1.606, 1.584]) + wave
        scalp = np.clip((y - line) / .006 + .5, 0, 1)
        cheek = np.interp(b, [0, 16, 24, 45, 66, 84], [1.552, 1.556, 1.588, 1.592, 1.614, 1.640]) + wave
        low = np.interp(b, [0, 30, 60, 85], [1.503, 1.513, 1.533, 1.560])
        jaw = np.clip((cheek - y) / .008 + .5, 0, 1) * np.clip((88 - b) / 16, 0, 1) * np.clip((y - low) / .02, 0, 1)
        tash = np.clip((26 - b) / 4, 0, 1) * np.clip((1.5925 - y) / .004, 0, 1) * np.clip((y - 1.5735) / .003, 0, 1)
        lips = np.sqrt((a / 17) ** 2 + ((y - 1.5665) / .0095) ** 2) < 1
        beard = np.maximum(jaw, tash) * ~lips
        return np.maximum(scalp * .92, beard * .85)

    def brows(self, ident):
        """A pair of brows from MakeHuman's cards, as coverage."""
        t = self.t
        c = next(q for q in t.catalog['eyebrows'] if q['id'] == ident)
        f = t.h.fit(f"{t.root}/{c['file']}")
        p = t.metres(f['pos'])
        tri = triangles(f['faces'])
        uv = corner_uv(p, tri).reshape(-1, 2)
        im = np.asarray(Image.open(t.tex + c['material']['diffuse']).convert('RGBA')).astype(np.float32) / 255
        if im.shape[0] > 512:
            im = np.asarray(Image.fromarray((im * 255).astype(np.uint8)).resize((512, 512), Image.BOX)).astype(np.float32) / 255
        flat = p[tri].reshape(-1, 3)
        # Many small cards lie over one another: draw them all and keep the darkest.
        out = np.zeros((self.n, self.n))
        layers = 6
        order = np.arange(len(tri))
        cu = f['uvs'][triangles(f['face_uvs'])].reshape(-1, 2)
        for k in range(layers):
            part = order[k::layers]
            v, ok = raster(uv, np.hypot(flat[:, 0], flat[:, 2]), cu, self.n, np.arange(len(uv)).reshape(-1, 3)[part])
            out = np.maximum(out, np.where(ok, sample(im, v % 1.0)[:, :, 3], 0))
        return out

    def cell(self, skin, brow):
        t = self.t
        im = Image.open(t.tex + f'skin_{skin}_bare.jpg').convert('RGB').resize((1024, 1024), Image.BOX)
        rgb = sample(np.asarray(im).astype(np.float32), self.v[:, :, :2])
        # The pictures are lit from all sides and very pale: bring out lips, lids and wrinkles.
        soft = np.stack([nd.gaussian_filter(rgb[..., k], self.n * .012) for k in range(3)], 2)
        rgb = 255 * (.84 * np.clip((soft + 1.6 * (rgb - soft)) / 255, 0, 1) ** 2.5) ** (1 / 2.2)
        # That turns lips into lipstick: take them most of the way back to the colour of the skin.
        p = self.v[:, :, 2:5]
        near = np.clip(2.6 - 2 * np.hypot(p[..., 0] / .029, (p[..., 1] - 1.5665) / .0125), 0, 1) * (p[..., 2] > .08) * (.5 if skin.endswith('_male') else .35)
        tone = np.median(rgb[(np.abs(p[..., 0]) < .06) & (p[..., 2] > .08) & (np.abs(p[..., 1] - 1.60) < .02)], 0)
        rgb = rgb + near[..., None] * (rgb.mean(2, keepdims=True) * tone / tone.mean() - rgb)
        a = np.maximum(self.grow, np.clip(self.brows(brow) * 1.15, 0, 1))
        out = np.concatenate([rgb, a[:, :, None] * 255], 2)
        s = self.size
        return out.reshape(s, 2, s, 2, 4).mean((1, 3))

    def eye(self):
        """An eye from the front: iris in the dye's grey, marked in the fourth channel."""
        s = self.size * 2
        x, y = np.meshgrid((np.arange(s) + .5) / s * 2 - 1, 1 - (np.arange(s) + .5) / s * 2)
        r, a = np.hypot(x, y), np.arctan2(y, x)
        g = np.random.default_rng(9)
        ray = nd.gaussian_filter1d(g.normal(size=720), 2.0, mode='wrap')
        ray /= ray.std()
        fibre = ray[((a / np.pi + 1) * 360).astype(int) % 720]
        R = .47
        white = np.stack([.80 - .10 * r ** 4, .77 - .18 * r ** 4, .74 - .20 * r ** 4], 2) * 255
        k = r / R
        iris = np.clip((.62 + .10 * fibre) * (.75 + .55 * np.exp(-((k - .55) / .22) ** 2)) * (1 - .75 * np.clip((k - .82) / .18, 0, 1)), .05, 1)
        iris = iris * np.clip((k - .36) / .06, .02, 1)
        inside = np.clip((1 - k) / .05 + .5, 0, 1)
        rgb = white * (1 - inside[..., None]) + np.repeat((iris * 255)[..., None], 3, 2) * inside[..., None]
        # The upper lid throws a shadow, and light catches in the eye.
        rgb *= (1 - .55 * np.clip((y - .08) / .5, 0, 1))[..., None]
        out = np.concatenate([rgb, inside[..., None] * 255], 2)
        out = out.reshape(self.size, 2, self.size, 2, 4).mean((1, 3))
        return out


def webp(a, path, quality):
    """exact: colours under a dark fourth channel count too, because it is a mask and no transparency."""
    Image.fromarray(a).save(path, 'WEBP', quality=quality, alpha_quality=88, method=6, exact=True)


def faces(t, shapes, size, out):
    cells = FaceCells(t, shapes, size)
    sheet = np.zeros((size * 4, size * 4, 4), np.float32)
    tones = []
    men = ['eyebrow001', 'eyebrow004', 'eyebrow007', 'eyebrow009', 'eyebrow011', 'eyebrow005', 'eyebrow002', 'eyebrow012']
    women = ['eyebrow003', 'eyebrow006', 'eyebrow008', 'eyebrow010', 'eyebrow012', 'eyebrow002', 'eyebrow005']
    p = cells.v[::2, ::2, 2:5]
    cheek = (np.abs(p[..., 0]) < .07) & (p[..., 2] > .08) & (p[..., 1] > 1.40) & (p[..., 1] < 1.62)
    drawn = together(lambda i: cells.cell(SKINS[i], (women if SKINS[i].endswith('female') else men)[i % 7]), range(len(SKINS)))
    # Towards the shoulders a face ends in the plain colour that arms and legs have.
    edge = np.clip(np.maximum((1.440 - p[..., 1]) / .050, (np.abs(p[..., 0]) - .095) / .040 * (p[..., 1] < 1.50)), 0, 1)
    edge = (edge * edge * (3 - 2 * edge))[..., None]
    for i, c in enumerate(drawn):
        tone = np.median((c[cheek][:, :3] / 255) ** 2.2, 0)
        c[..., :3] = c[..., :3] * (1 - edge) + 255 * tone ** (1 / 2.2) * edge
        sheet[i // 4 * size:(i // 4 + 1) * size, i % 4 * size:(i % 4 + 1) * size] = c
        tones.append([round(float(x), 4) for x in tone])
    sheet[3 * size:, 3 * size:] = cells.eye()
    webp(np.clip(sheet + .5, 0, 255).astype(np.uint8), f'{out}/faces.webp', 84)
    return tones


# ---------------------------------------------------------------- numbers for the game

class Streams:
    """Tables of numbers in one file, each with a row length that is a multiple of four bytes."""

    def __init__(self):
        self.data, self.info = bytearray(), {}

    def add(self, name, a, kind):
        a = np.ascontiguousarray(a, kind)
        self.info[name] = {'at': len(self.data), 'rows': len(a), 'stride': a.itemsize * a.shape[1], 'type': np.dtype(kind).name, 'columns': a.shape[1]}
        self.data += a.tobytes()


def whole(w):
    """Weights as bytes that add up to 255."""
    k = np.floor(np.asarray(w) * 255 + .5).astype(np.int32)
    k[np.arange(len(k)), k.argmax(1)] += 255 - k.sum(1)
    return k


def smooth_normals(pos, tris):
    a, b, c = pos[tris[:, 0]], pos[tris[:, 1]], pos[tris[:, 2]]
    n = np.cross(b - a, c - a)
    out = np.zeros_like(pos)
    for k in range(3):
        np.add.at(out, tris[:, k], n)
    return out / (np.linalg.norm(out, axis=1, keepdims=True) + 1e-12)


def head_weights(t, shapes, head):
    full = np.zeros((len(head.pos), len(t.names)))
    for k in range(3):
        for m in range(4):
            np.add.at(full, (np.arange(len(head.pos)), shapes.j[head.ids[:, k], m]), head.w[:, k] * shapes.w[head.ids[:, k], m])
    return top_weights(full)


def head_pieces(t, shapes, head):
    """Head and eyes as arrays like those of the clothes; their uv lies in a face cell."""
    out = []
    pos, tris = head.pos, head.tris
    uv = head.uv.reshape(-1, 2)
    key = np.concatenate([tris.reshape(-1, 1), np.round(uv * 8192)], 1).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    v = tris.reshape(-1)[first]
    j, w = head_weights(t, shapes, head)
    n = smooth_normals(pos, tris)
    # Where the lips meet they are lit from the front, although they turn inwards.
    lips = (np.abs(pos[:, 0]) < .045) & (np.abs(pos[:, 1] - 1.567) < .013) & (pos[:, 2] > .10) & (n[:, 2] < .65)
    n[lips] = n[lips] * [.45, .45, 0] + [0, 0, 1]
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    z = SLOTS.index
    slot = np.zeros((len(v), 4), int)
    # The game decides by height which hair a point can have: scalp, brows or beard.
    q = pos[v]
    hairy = np.where(q[:, 1] > 1.6765, z('scalp'), np.where(q[:, 1] > 1.622, z('brow'), z('jaw')))
    side = (np.abs(np.degrees(np.arctan2(q[:, 0], q[:, 2] - .05))) > 62) & (q[:, 1] > 1.612)
    slot[:, 0], slot[:, 1] = z('skin'), np.where(side, z('scalp'), hairy)
    out.append(('head', dict(position=q, normal=n[v], uv=uv[first] * [1, -1] + [0, 1], index=inv.reshape(-1), joints=j[v], weights=w[v], slot=slot, guide=v)))
    ep, et = head.eyes
    mid = np.array([[ep[ep[:, 0] * s > 0][:, 0].mean(), 0, 0] for s in (1, -1)])
    en = smooth_normals(ep, et)
    euv = np.zeros((len(ep), 2))
    for s in (1, -1):
        m = ep[:, 0] * s > 0
        # Centre and size of the ball from its normals: p = c + r n.
        A = np.concatenate([np.eye(3)[None].repeat(m.sum(), 0), en[m][:, :, None]], 2).reshape(-1, 4)
        c = np.linalg.lstsq(A, ep[m].reshape(-1), rcond=None)[0]
        euv[m] = (ep[m][:, :2] - c[:2]) / c[3] * .5 + .5
        print('eye', c.round(4))
    slot = np.zeros((len(ep), 4), int)
    slot[:, 0], slot[:, 1] = z('plain'), z('eye')
    j = np.zeros((len(ep), 4), int)
    j[:, 0] = t.names.index('Head')
    out.append(('eyes', dict(position=ep, normal=en, uv=np.clip(euv, .02, .98) * [1, -1] + [0, 1], index=et.reshape(-1), joints=j,
                             weights=np.tile([1.0, 0, 0, 0], (len(ep), 1)), slot=slot, guide=np.arange(len(ep)) + len(pos))))
    return out


def shape_streams(st, t, shapes, head):
    """Guides on skin and face, and how far every shape moves guides and joints."""
    pos = shapes.pos[:13380]
    names = np.array(t.names)
    main = names[shapes.j[:13380, 0]]
    used = np.zeros(len(pos), bool)
    used[t.h.faces[t.h.faces.max(1) < 13380].ravel()] = True
    body = used & ~((pos[:, 1] > 1.43) & np.isin(main, ['Head', 'neck_01', 'spine_03']))
    ids = spread(pos, body, GUIDES)

    def at(dv):
        """A shape's shift of all guides: body points, head points, eye points."""
        h, keep = t.h, t.h.pos
        h.pos = keep + dv * 10
        eye = h.fit(t.root + '/proxies/eyes_low-poly.pack')['pos'][head.eye_used]
        h.pos = keep
        return np.concatenate([dv[ids], (dv[head.ids] * head.w[:, :, None]).sum(1), t.metres(eye) - head.eyes[0]])
    hj, hw = head_weights(t, shapes, head)
    ej = np.zeros((len(head.eyes[0]), 4), int)
    ej[:, 0] = t.names.index('Head')
    joint = np.concatenate([shapes.j[ids], hj, ej])
    weight = np.concatenate([shapes.w[ids], hw, np.tile([1.0, 0, 0, 0], (len(ej), 1))])
    place = np.concatenate([pos[ids], head.pos, head.eyes[0]])
    limbs = np.array([limb(n) for n in names[shapes.j[ids, 0]]] + [0] * (len(place) - len(ids)))
    st.add('guide', np.concatenate([np.round(place / STEP), limbs[:, None]], 1), 'int16')
    st.add('guide_joint', joint, 'uint8')
    st.add('guide_weight', whole(weight), 'uint8')
    rows, shifts, info = [], [], {'basis': [], 'details': []}
    worst = 0
    for name, (dj, dv) in shapes.basis.items():
        left = at(dv) - (dj[joint] * weight[:, :, None]).sum(1)
        k = max(np.abs(left).max() / 127, 1e-6)
        worst = max(worst, k)
        rows.append(np.round(left / k))
        shifts.append(np.round(dj / STEP))
        info['basis'].append([name, float('%.4g' % k)])
    say('shapes: coarsest step %.2f mm' % (worst * 1000))
    st.add('basis', np.pad(np.concatenate(rows), ((0, 0), (0, 1))), 'int8')
    st.add('shift', np.pad(np.concatenate(shifts), ((0, 0), (0, 1))), 'int16')
    rows = []
    for name, (_, dv) in shapes.details.items():
        d = at(dv)[len(ids):]
        k = max(np.abs(d).max() / 127, 1e-7)
        rows.append(np.round(d / k))
        info['details'].append([name, float('%.4g' % k)])
    st.add('detail', np.pad(np.concatenate(rows), ((0, 0), (0, 1))), 'int8')
    info.update(body=len(ids), head=len(head.pos), eyes=len(head.eyes[0]))
    return info


def main():
    root, quat, out = sys.argv[1:4]
    size, cell = int(os.environ.get('SIZE', 2048)), int(os.environ.get('CELL', 384))
    os.makedirs(out, exist_ok=True)
    bl.reset()
    t = Tailor(root, quat)
    skull = folk_head.Skull(t)
    shapes = Shapes(t)
    head = Head(t, shapes)
    say('shapes and head')
    tones = faces(t, shapes, cell, out)
    say('faces')
    st = Streams()
    info = shape_streams(st, t, shapes, head)
    if os.environ.get('FACES'):
        return
    make(t, skull)
    covers(t)
    say('covers')
    names = []
    for ob in t.kit.parts:
        if ob['node'] not in names:
            names.append(ob['node'])
        # Side by side, so that no piece throws a shadow on another.
        x = names.index(ob['node']) * 2.0
        co = np.zeros(len(ob.data.vertices) * 3, np.float32)
        ob.data.vertices.foreach_get('co', co)
        co[0::3] += x
        ob.data.vertices.foreach_set('co', co)
        ob.data.update()
    ob, names = join(t.kit.parts, 'folk')
    say('joined', len(ob.data.polygons), 'faces,', len(ob.data.materials), 'materials')
    unwrap(ob, .0012, weights=SHARE)
    say('unwrapped')
    second = bake_one(ob, size, lambda s: s['second'] if s['second'] is not None else (0, 0, 0))[:, :, 0]
    raw = bake(ob, size, 6, ao_dist=.16, ao_samples=12, margin=6)
    own = owners(ob, size)
    raw['color'] = even(raw['color'], own, ob.data.materials)
    say('baked, %.0f%% of the picture used' % (100 * (own >= 0).mean()))
    maps = pack_maps(raw, .5)
    has = nd.distance_transform_edt(own < 0) < 3
    color = np.concatenate([maps['color'], (np.clip(second, 0, 1) * 255 + .5).astype(np.uint8)[:, :, None]], 2)
    webp(np.clip(fill(color, has) + .5, 0, 255).astype(np.uint8), f'{out}/folk.webp', 82)
    maps['orm'] = np.clip(fill(maps['orm'], has) + .5, 0, 255).astype(np.uint8)
    nm = fill(maps['normal'], has) / 127.5 - 1
    nm = nm.reshape(size // 2, 2, size // 2, 2, 3).mean((1, 3))
    nm /= np.linalg.norm(nm, axis=2, keepdims=True) + 1e-9
    webp(np.clip(nm * 127.5 + 128, 0, 255).astype(np.uint8), f'{out}/folk_n.webp', 86)
    webp(np.asarray(Image.fromarray(maps['orm']).resize((size // 2, size // 2), Image.BOX)), f'{out}/folk_orm.webp', 80)

    slot = np.array([SURFACES[m.name]['slots'] for m in ob.data.materials], np.float32)
    geo = geometry(ob, color_of=slot / 255)
    j, w = read(ob)
    n = len(ob.data.vertices)
    tuck, cover = np.zeros(n * 3, np.float32), np.zeros(n, np.int32)
    ob.data.attributes['tuck'].data.foreach_get('vector', tuck)
    ob.data.attributes['cover'].data.foreach_get('value', cover)
    tuck = tuck.reshape(-1, 3)
    pieces, rows, index, first, start = [], [], [], 0, 0

    def put(name, g, tuck_, cover_, **k):
        nonlocal first, start
        c = len(g['position'])
        place = np.round(g['position'] / STEP)
        assert np.abs(place).max() < 32767, name
        rows.append((np.concatenate([place, np.where(cover_ > 32767, cover_ - 65536, cover_)[:, None]], 1), np.pad(np.round(g['normal'] * 127), ((0, 0), (0, 1))),
                     np.round(np.clip(g['uv'], 0, 1) * 65535), g['joints'], whole(g['weights']),
                     np.pad(np.clip(np.round(tuck_ / TUCK), -127, 127), ((0, 0), (0, 1))), g['slot']))
        index.append(g['index'].reshape(-1, 3))
        pieces.append({'name': name, 'first': first, 'count': c, 'start': start, 'triangles': len(g['index']) // 3, **k})
        first, start = first + c, start + len(g['index']) // 3
    for name, g in head_pieces(t, shapes, head):
        g['index'] = np.asarray(g['index'])
        put(name, g, np.zeros((len(g['position']), 3)), np.zeros(len(g['position']), int), guide=int(info['body'] + (0 if name == 'head' else info['head'])))
        info[name + '_follow'] = [int(x) for x in g['guide']]
    for p, g in sorted(geo.items()):
        name, v = names[p], g['vertex']
        g['position'] = g['position'].astype(float) - [names.index(name) * 2.0, 0, 0]
        g['joints'], g['weights'], g['slot'] = j[v], w[v], np.round(g['tint'] * 255)
        k = {'under': UNDER[name]} if name in UNDER else {}
        if name in FIT:
            k['fit'] = 1
        put(name, g, tuck[v], cover[v], **k)
    for i, (n_, kind) in enumerate((('place', 'int16'), ('normal', 'int8'), ('uv', 'uint16'), ('joint', 'uint8'), ('weight', 'uint8'), ('tuck', 'int8'), ('slot', 'uint8'))):
        st.add(n_, np.concatenate([r[i] for r in rows]), kind)
    st.add('index', np.concatenate(index), 'uint32')
    meta = {'step': STEP, 'tuck': TUCK, 'slots': SLOTS, 'skins': SKINS, 'tones': tones, 'hair': HAIR, 'joints': list(t.names),
            'bind': [[round(float(x), 6) for x in p] for p in t.bind[1]],
            'turns': [[round(float(x), 6) for x in mat_q(r)] for r in t.bind[0]], 'parents': [int(p) for p in t.skel.parent], 'shapes': info, 'pieces': pieces, 'streams': st.info}
    json.dump(meta, open(f'{out}/folk.json', 'w'))
    open(f'{out}/folk.raw', 'wb').write(st.data)
    for p in pieces:
        print('  %-12s %6d triangles %6d points' % (p['name'], p['triangles'], p['count']))
    say('pieces', len(pieces), 'triangles', start, 'points', first, 'bytes', len(st.data))


if __name__ == '__main__':
    main()
