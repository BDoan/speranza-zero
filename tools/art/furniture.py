"""The free furniture as one light set: one mesh per piece, one picture set for all of them.

    python -I furniture.py <fitout-assets package folder> <out folder>

Source: 35 models by Poly Haven artists (CC0), from the npm package `fitout-assets` 1.2.0. This script takes out
what nobody can see, thins the meshes, packs all their pictures into one, takes the colour out of the seats so a
paint colour can give it back, and adds a little dust. It writes
    furniture.glb        a node per piece: metres, standing at 0, front towards +z
    furniture_c/_n/_d    colour, normal, data (red: takes the paint colour, green: roughness, blue: metal)
    furniture.json       per piece: size, tint (the paint colour of the original), solids [x, y, z, hx, hy, hz, kind, block]

Needs bpy, numpy, scipy, pillow and meshoptimizer (pip).
"""
import base64
import ctypes
import io
import json
import math
import re
import struct
import sys
from concurrent.futures import ProcessPoolExecutor

import bpy  # Comes first: it brings bmesh and mathutils.
import bmesh
import numpy as np
from mathutils.bvhtree import BVHTree
from meshoptimizer._loader import lib
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

W, H = 2048, 1024
CONCRETE, METAL, WOOD, STONE = 0, 1, 2, 3
SHOT, FEET, ALL = 1, 2, 3
FONT = '/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf'


# ------------------------------------------------------------------ reading the package
F, U, B, S = ctypes.POINTER(ctypes.c_float), ctypes.POINTER(ctypes.c_uint), ctypes.c_void_p, ctypes.c_size_t
lib.meshopt_simplifyWithAttributes.restype = S
lib.meshopt_simplifyWithAttributes.argtypes = [U, U, S, F, S, S, F, S, F, S, B, S, ctypes.c_float, ctypes.c_uint, F]
for f in (lib.meshopt_decodeVertexBuffer, lib.meshopt_decodeIndexBuffer):
    f.restype, f.argtypes = ctypes.c_int, [B, S, S, B, S]
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8, 5120: np.int8, 5122: np.int16}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def load(pack, name):
    """Triangles and pictures of one model: a list of parts, each with positions, normals, uv (v up) and pictures."""
    info = json.load(open(f'{pack}/library.json'))['assets'][name]
    text = open(f"{pack}/{info['files']['full']['path']}", encoding='latin1').read()
    b = base64.b64decode(re.fullmatch(r'export default "([A-Za-z0-9+/=]+)";?\s*', text).group(1))
    n = struct.unpack('<I', b[12:16])[0]
    j, bn = json.loads(b[20:20 + n]), b[28 + n:]

    def view(i):
        v = j['bufferViews'][i]
        z = v.get('extensions', {}).get('EXT_meshopt_compression')
        if not z:
            o = v.get('byteOffset', 0)
            return bn[o:o + v['byteLength']], v.get('byteStride')
        src = bn[z.get('byteOffset', 0):z.get('byteOffset', 0) + z['byteLength']]
        out = ctypes.create_string_buffer(z['count'] * z['byteStride'])
        f = lib.meshopt_decodeVertexBuffer if z['mode'] == 'ATTRIBUTES' else lib.meshopt_decodeIndexBuffer
        assert z.get('filter', 'NONE') == 'NONE' and f(out, z['count'], z['byteStride'], src, len(src)) == 0
        return out.raw, z['byteStride'] if z['mode'] == 'ATTRIBUTES' else None

    def acc(i):
        a = j['accessors'][i]
        d, st = view(a['bufferView'])
        t, k = CT[a['componentType']], NC[a['type']]
        size = np.dtype(t).itemsize
        r = np.ndarray((a['count'], k), t, buffer=d, offset=a.get('byteOffset', 0), strides=(st or size * k, size)).copy()
        return np.maximum(r / np.iinfo(t).max, -1) if a.get('normalized') else r

    def picture(t):
        if t is None:
            return None
        t = j['textures'][t['index']]
        return Image.open(io.BytesIO(view(j['images'][t.get('extensions', {}).get('EXT_texture_webp', {}).get('source', t.get('source'))]['bufferView'])[0])).convert('RGB')
    pictures = {}
    parts = []

    def turn(q):
        x, y, z, w = q
        return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                         [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])

    def walk(i, M):
        nd = j['nodes'][i]
        L = np.eye(4)
        if 'matrix' in nd:
            L = np.array(nd['matrix']).reshape(4, 4).T
        else:
            L[:3, :3] = turn(nd.get('rotation', [0, 0, 0, 1])) * np.array(nd.get('scale', [1, 1, 1]))
            L[:3, 3] = nd.get('translation', [0, 0, 0])
        M = M @ L
        for p in j['meshes'][nd['mesh']]['primitives'] if 'mesh' in nd else ():
            at, m = p['attributes'], j['materials'][p['material']]
            pb = m.get('pbrMetallicRoughness', {})
            idx = acc(p['indices']).reshape(-1, 3).astype(np.int64)
            if not len(idx):
                continue
            nor = acc(at['NORMAL']) @ np.linalg.inv(M[:3, :3])
            uv = acc(at['TEXCOORD_0']).astype(float)
            x = pb.get('baseColorTexture', {}).get('extensions', {}).get('KHR_texture_transform', {})
            uv = uv * x.get('scale', [1, 1]) + x.get('offset', [0, 0])
            if m['name'] not in pictures:
                pictures[m['name']] = [picture(t) for t in (pb.get('baseColorTexture'), m.get('normalTexture'), pb.get('metallicRoughnessTexture'))]
            parts.append(dict(node=nd.get('name', ''), mat=m['name'], pos=acc(at['POSITION']) @ M[:3, :3].T + M[:3, 3], nor=nor / (np.linalg.norm(nor, axis=1, keepdims=True) + 1e-9),
                              uv=np.stack([uv[:, 0], 1 - uv[:, 1]], 1), idx=idx, pics=pictures[m['name']], base=pb.get('baseColorFactor', [1, 1, 1, 1])[:3],
                              rough=pb.get('roughnessFactor', 1), metal=pb.get('metallicFactor', 1), alpha=m.get('alphaMode', 'OPAQUE')))
        for c in nd.get('children', []):
            walk(c, M)
    for r in j['scenes'][j.get('scene', 0)]['nodes']:
        walk(r, np.eye(4))
    return parts


# ------------------------------------------------------------------ meshes
def weld(p):
    """One vertex where position, normal and uv agree."""
    key = np.concatenate([np.round(p['pos'], 5), np.round(p['nor'], 2), np.round(p['uv'], 5)], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    i = inv.reshape(-1)[p['idx']]
    ok = (i[:, 0] != i[:, 1]) & (i[:, 1] != i[:, 2]) & (i[:, 0] != i[:, 2])
    return dict(p, pos=p['pos'][first], nor=p['nor'][first], uv=p['uv'][first], idx=i[ok])


def compact(p, idx):
    used, inv = np.unique(idx, return_inverse=True)
    out = dict(p, idx=inv.reshape(-1, 3))
    for k in ('pos', 'nor', 'uv', 'ao'):
        if k in p:
            out[k] = p[k][used]
    return out


def dome(n):
    """Directions over a half sphere, more of them near its top."""
    k = np.arange(n) + .5
    r, a = np.sqrt(k / n), k * 2.399963
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - k / n)], 1)


def frames(n):
    s = np.where(n[:, 2:] >= 0, 1.0, -1.0)
    a = -1 / (s[:, 0] + n[:, 2])
    b = n[:, 0] * n[:, 1] * a
    return np.stack([1 + s[:, 0] * n[:, 0] ** 2 * a, s[:, 0] * b, -s[:, 0] * n[:, 0]], 1), np.stack([b, s[:, 0] + n[:, 1] ** 2 * a, -n[:, 1]], 1)


def look(parts, floor):
    """Drops triangles nobody can see and gives every vertex its openness (0 to 1)."""
    pos = np.concatenate([p['pos'] for p in parts])
    n = np.cumsum([0] + [len(p['pos']) for p in parts])
    tri = np.concatenate([p['idx'] + a for p, a in zip(parts, n)])
    lo, hi = pos.min(0), pos.max(0)
    v, t = pos, tri
    if floor:
        c = (lo + hi) / 2
        v = np.concatenate([pos, [[c[0] + x, lo[1] - .002, c[2] + z] for x, z in ((-9, -9), (9, -9), (9, 9), (-9, 9))]])
        k = len(pos)
        t = np.concatenate([tri, [[k, k + 1, k + 2], [k, k + 2, k + 3]]])
    tree = BVHTree.FromPolygons(v.tolist(), t.tolist())
    cast = tree.ray_cast
    d = dome(40)
    # Openness of the vertices.
    nor = np.concatenate([p['nor'] for p in parts])
    x, y = frames(nor)
    ways = d[:, None, :1] * x[None] + d[:, None, 1:2] * y[None] + d[:, None, 2:] * nor[None]
    ao = np.zeros(len(pos))
    for i, (o, ws) in enumerate(zip((pos + nor * .004).tolist(), ways.transpose(1, 0, 2).tolist())):
        hit = 0.0
        for w in ws:
            h = cast(o, w, .45)[3]
            if h is not None:
                hit += 1 - h / .45
        ao[i] = 1 - hit / len(ws)
    # Triangles from which no ray gets out.
    a, b, c = (pos[tri[:, k]] for k in range(3))
    fn = np.cross(b - a, c - a)
    area = np.linalg.norm(fn, axis=1, keepdims=True)
    fn /= area + 1e-12
    x, y = frames(fn)
    seen = np.zeros(len(tri), bool)
    ways = (d[:, None, :1] * x[None] + d[:, None, 1:2] * y[None] + d[:, None, 2:] * fn[None]).transpose(1, 0, 2).tolist()
    reach = np.zeros(len(tri))
    for f in ((1 / 3, 1 / 3, 1 / 3), (.8, .1, .1), (.1, .8, .1), (.1, .1, .8)):
        o = (a * f[0] + b * f[1] + c * f[2] + fn * .0015).tolist()
        for i in np.flatnonzero(~seen):
            oi = o[i]
            for w in ways[i]:
                h = cast(oi, w)[3]
                if h is None:
                    seen[i] = True
                    break
                reach[i] = max(reach[i], h)
    # The first strip inside a narrow gap stays, or one could look through the piece there.
    _, spot = np.unique(np.round(pos, 4), axis=0, return_inverse=True)
    spot = spot.reshape(-1)[tri]
    for _ in range(2):
        rim = np.zeros(spot.max() + 1, bool)
        rim[spot[seen].ravel()] = True
        seen |= rim[spot].any(1) & (reach > .012)
    out = []
    for p, s, e in zip(parts, n, n[1:]):
        k = (tri[:, 0] >= s) & (tri[:, 0] < e)
        q = dict(p, ao=ao[s:e])
        if seen[k].any():
            out.append(compact(q, p['idx'][seen[k]]))
    return out


def thin(p, target, limit=.022, wn=.30, wu=.5):
    """Fewer triangles, keeping shape, shading and the edges of the uv islands."""
    if target >= len(p['idx']):
        return p
    size = np.ptp(p['pos'], axis=0).max()
    I = p['idx'].astype(np.uint32).ravel().copy()
    P = np.ascontiguousarray(p['pos'], np.float32)
    A = np.ascontiguousarray(np.concatenate([p['nor'], p['uv'] * 1.0], 1), np.float32)
    K = np.array([wn] * 3 + [wu] * 2, np.float32)
    out = np.zeros(len(I), np.uint32)
    e = ctypes.c_float(0)
    c = lib.meshopt_simplifyWithAttributes(out.ctypes.data_as(U), I.ctypes.data_as(U), len(I), P.ctypes.data_as(F), len(P), 12, A.ctypes.data_as(F), 20,
                                           K.ctypes.data_as(F), 5, None, target * 3, limit, 8, ctypes.byref(e))
    q = compact(p, out[:c].reshape(-1, 3).astype(np.int64))
    q['err'] = e.value * size
    return q


# ------------------------------------------------------------------ the pieces
def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def grey(c):
    return c @ [.3, .59, .11]


# What takes the paint colour: from the colour (0 to 1) and the place of each picture point.
PAINT = {
    'armchair': lambda c, p: smooth(grey(c), .36, .52),
    'easy_chair': lambda c, p: np.ones(len(c)),
    'dining_chair': lambda c, p: smooth(p[:, 1], .36, .39) * smooth(c[:, 0] - c[:, 2], .01, .04),
    'school_chair': lambda c, p: smooth(c[:, 2] - c[:, 0], .06, .14),
    'bar_stool': lambda c, p: smooth(c[:, 1] - c[:, 0], -.015, .02) * (1 - smooth(grey(c), .40, .55)),
    'pouf': lambda c, p: smooth(p[:, 1], .05, .08),
    'sofa_short': lambda c, p: 1 - smooth(c[:, 0] / (c[:, 1] + .02), 1.25, 1.6),
    'bench': lambda c, p: smooth(c[:, 0] / (c[:, 1] + .02), 1.75, 2.4),
    'vase_white': lambda c, p: np.ones(len(c)),
    'vase_tall': lambda c, p: smooth(grey(c), .55, .8),
    'frame_wide': lambda c, p: smooth(grey(c), .6, .8),
    'plant_broad': lambda c, p: smooth(c[:, 0] - c[:, 1], .10, .16),
    'plant_tall': lambda c, p: smooth(c[:, 0] - c[:, 1], .10, .16) * (p[:, 1] < .76),
}


def seat(h, back, thick=.09, kind=WOOD):
    """A chair: seat height, how far the back's middle is from the rear edge."""
    return lambda x, y, z: [[0, h / 2, 0, x / 2, h / 2, z / 2, kind, FEET], [0, (h + y) / 2, -z / 2 + back, x / 2, (y - h) / 2, thick / 2, kind, FEET]]


def couch(h, arm, arm_w, back):
    return lambda x, y, z: [[0, h / 2, 0, x / 2, h / 2, z / 2, WOOD, ALL], [0, (h + y) / 2 - .04, -z / 2 + back / 2, x / 2, (y - h) / 2, back / 2, WOOD, ALL]] + [
        [s * (x / 2 - arm_w / 2), (h + arm) / 2, 0, arm_w / 2, (arm - h) / 2, z / 2, WOOD, ALL] for s in (-1, 1)]


def table(top=.05, kind=WOOD, inset=.06):
    return lambda x, y, z: [[0, y - top / 2, 0, x / 2, top / 2, z / 2, kind, ALL], [0, (y - top) / 2, 0, x / 2 - inset, (y - top) / 2, z / 2 - inset, kind, FEET]]


def block(kind=WOOD, how=ALL):
    return lambda x, y, z: [[0, y / 2, 0, x / 2, y / 2, z / 2, kind, how]]


# source model, turn, triangles, picture detail, what stands on the floor and hides its underside, solids
PIECES = {
    'sofa_long': ('sofa.three-seat', 180, 2300, .85, True, couch(.46, .72, .30, .30)),
    'sofa_short': ('sofa.two-seat', 180, 1400, .95, True, couch(.42, .66, .26, .24)),
    'armchair': ('chair.arm-classic', 180, 1500, 1, False, seat(.44, .10, .16)),
    'easy_chair': ('chair.arm-modern', 180, 1300, 1, False, seat(.44, .22, .16)),
    'lounge_chair': ('chair.lounge-midcentury', 180, 1200, 1, False, seat(.44, .25, .16)),
    'dining_chair': ('chair.dining', 180, 800, 1.05, False, seat(.48, .10)),
    'school_chair': ('chair.shell-stacking', 180, 800, 1, False, seat(.46, .10, .07, METAL)),
    'bar_stool': ('stool.bar-metal', 180, 900, 1.05, False, seat(.70, .05, .06, METAL)),
    'bench': ('bench.painted', 0, 630, .85, False, seat(.45, .06, .06)),
    'pouf': ('ottoman.round', 180, 650, .9, True, block()),
    'table_cafe': ('table.cafe-round', 0, 700, 1, False, table()),
    'table_round': ('table.coffee-round', 0, 550, .9, False, table(.05, STONE)),
    'table_low': ('table.coffee-rect', 90, 450, 1, False, table(.08)),
    'table_side': ('table.side-low', 0, 450, .85, False, block(WOOD, FEET)),
    'table_stand': ('table.side-tall', 0, 650, 1.1, False, block(WOOD, FEET)),
    'garden_chair': ('outdoor.table-set', 0, 950, 1, False, seat(.45, .06, .05)),
    'garden_table': ('outdoor.table-set', 0, 450, 1, False, table(.04)),
    'sideboard': ('cabinet.wood-modern', 0, 300, 1.5, True, block()),
    'shelf_oak': ('shelf.display-oak', 0, 700, .75, True, block(WOOD, FEET)),
    'shelf_tall': ('shelf.steel-frame', 0, 650, .85, True, block(METAL, FEET)),
    'shelf_wide': ('shelf.steel-modern', 0, 1000, .75, True, block(METAL, FEET)),
    'lamp_globe': ('light.pendant-modern', 0, 420, 1, False, None),
    'lamp_works': ('light.pendant-industrial', 0, 1100, 1.1, False, None),
    'frame_wide': ('art.frame-landscape', 180, 110, 1.1, False, None),
    'frame_tall': ('art.frame-portrait', 180, 110, 1.1, False, None),
    'frame_oval': ('art.frame-small', 180, 260, 1.2, False, None),
    'books': ('decor.books', 180, 520, 1.3, False, None),
    'vase_brass': ('decor.vase-brass', 0, 330, 1.2, False, None),
    'vase_white': ('decor.vase-ceramic', 0, 260, 1.1, False, None),
    'vase_tall': ('decor.vase-tall', 0, 90, 1.1, False, None),
    'cushion_a': ('decor.pillows', 0, 220, 1.1, False, None),
    'cushion_b': ('decor.pillows', 0, 220, 1.1, False, None),
    'succulent': ('plant.table', 0, 700, 1.6, False, None),
    'planter_long': ('planter.box-long', 0, 420, .85, True, block()),
    'planter_low': ('planter.box-low', 0, 420, .85, True, block()),
    'plant_broad': ('plant.floor-02', 0, 420, 1, True, lambda x, y, z: [[0, .28, 0, .32, .28, .32, STONE, ALL]]),
    'plant_tall': ('plant.floor-tall', 0, 420, 1, True, lambda x, y, z: [[0, .37, 0, .28, .37, .28, STONE, ALL]]),
}
# How much larger than the model, triangles for a leaf and for a stalk, picture detail of the leaves.
PLANTS = {'plant_broad': (1.7, 20, 10, 3), 'plant_tall': (1.4, 8, 6, 4)}


def poster(w, h):
    """A small travel poster for the tall frame: the lift above the valley."""
    k = 4
    im = Image.new('RGB', (w * k, h * k), '#e9d3a4')
    d = ImageDraw.Draw(im)
    W_, H_ = im.size
    for i in range(H_):
        t = i / H_
        d.line([(0, i), (W_, i)], fill=tuple(int(a + (b - a) * t) for a, b in zip((236, 176, 112), (244, 226, 180))))
    d.ellipse([W_ * .60, H_ * .10, W_ * .84, H_ * .10 + W_ * .24], fill='#f7ead0')
    for y, col, pts in ((.62, '#8fa9b5', (.0, .30, .12, .20, .28, .34, .46, .12, .62, .30, .80, .22, 1, .36)), (.74, '#4f7482', (0, .46, .20, .36, .38, .50, .58, .34, .78, .48, 1, .40)), (.86, '#2d4b52', (0, .62, .3, .56, .6, .66, 1, .58))):
        p = [(x * W_, v * H_) for x, v in zip(pts[::2], pts[1::2])]
        d.polygon(p + [(W_, y * H_), (0, y * H_)], fill=col)
        if y < .7:
            for x, v in ((.12, .20), (.46, .12), (.80, .22)):
                d.polygon([(x * W_, v * H_), ((x - .07) * W_, (v + .055) * H_), (x * W_, (v + .035) * H_), ((x + .07) * W_, (v + .06) * H_)], fill='#fbf6ea')
    d.line([(0, H_ * .30), (W_, H_ * .50)], fill='#2a2320', width=k)
    x, y = W_ * .46, H_ * .392
    d.line([(x, y), (x, y + H_ * .05)], fill='#2a2320', width=k * 2)
    d.rounded_rectangle([x - W_ * .13, y + H_ * .05, x + W_ * .13, y + H_ * .16], W_ * .03, fill='#c23a2b')
    for s in (-1, 0, 1):
        d.rectangle([x + s * W_ * .08 - W_ * .032, y + H_ * .068, x + s * W_ * .08 + W_ * .032, y + H_ * .108], fill='#f5dfae')
    d.rectangle([0, H_ * .80, W_, H_], fill='#f1e3c0')
    for s, y, z, c in (('CRESTA', .865, .115, '#b3322a'), ('TAKE THE LIFT', .945, .052, '#2d4b52')):
        d.text((W_ / 2, H_ * y), s, font=ImageFont.truetype(FONT, int(H_ * z)), fill=c, anchor='mm')
    return im.resize((w, h), Image.LANCZOS)


def artwork(name):
    from fittings import view
    if name == 'frame_wide':
        return view(2, 340, 200).convert('RGB')
    if name == 'frame_tall':
        return poster(256, 380)
    im = view(0, 256, 366).convert('L')
    return Image.merge('RGB', [im.point(lambda v, a=a, b=b: int(a + (b - a) * v / 255)) for a, b in ((38, 236), (26, 214), (18, 176))])


SIDES = {'front': (2, 1), 'back': (2, -1), 'right': (0, 1), 'left': (0, -1), 'top': (1, 1)}


def photo(parts, lo, hi, side, dens):
    """What the parts look like from one side of a box: colour, normal and data pictures."""
    axis, sign = SIDES[side]
    out = np.zeros(3)
    out[axis] = sign
    up = np.array([0, 0, -1.0]) if axis == 1 else np.array([0, 1.0, 0])
    right = np.cross(up, out)
    mid, half = (lo + hi) / 2, (hi - lo) / 2
    a, b = abs(right @ half), abs(up @ half)
    w, h = max(8, round(2 * a * dens)), max(8, round(2 * b * dens))
    n = np.cumsum([0] + [len(p['pos']) for p in parts])
    tri = np.concatenate([p['idx'] + k for p, k in zip(parts, n)])
    own = np.concatenate([np.full(len(p['idx']), i) for i, p in enumerate(parts)])
    pos, nor, uv = (np.concatenate([p[k] for p in parts]) for k in ('pos', 'nor', 'uv'))
    cast = BVHTree.FromPolygons(pos.tolist(), tri.tolist()).ray_cast
    start = mid + out * (half + .05)
    gx, gy = np.meshgrid((np.arange(w) + .5) / w * 2 - 1, 1 - (np.arange(h) + .5) / h * 2)
    o = start + gx.reshape(-1, 1) * a * right + gy.reshape(-1, 1) * b * up
    down = (-out).tolist()
    hits = [cast(q, down, .05 + 2 * half[axis]) for q in o.tolist()]
    ok = np.array([q[0] is not None for q in hits])
    k = np.array([q[2] for q in hits if q[0] is not None])
    at = np.array([tuple(q[0]) for q in hits if q[0] is not None])
    A, B_, C = (pos[tri[k, i]] for i in range(3))
    e1, e2, r = B_ - A, C - A, at - A
    d11, d12, d22 = (e1 * e1).sum(1), (e1 * e2).sum(1), (e2 * e2).sum(1)
    r1, r2 = (r * e1).sum(1), (r * e2).sum(1)
    det = d11 * d22 - d12 * d12 + 1e-20
    w1, w2 = (d22 * r1 - d12 * r2) / det, (d11 * r2 - d12 * r1) / det
    ws = np.stack([1 - w1 - w2, w1, w2], 1)[..., None]
    t = (uv[tri[k]] * ws).sum(1)
    N_ = (nor[tri[k]] * ws).sum(1)
    N_ /= np.linalg.norm(N_, axis=1, keepdims=True) + 1e-9
    u1, u2 = uv[tri[k, 1]] - uv[tri[k, 0]], uv[tri[k, 2]] - uv[tri[k, 0]]
    q = (u1[:, 0] * u2[:, 1] - u1[:, 1] * u2[:, 0])[:, None] + 1e-20
    T, S_ = (e1 * u2[:, 1:] - e2 * u1[:, 1:]) / q, (e2 * u1[:, :1] - e1 * u2[:, :1]) / q
    T, S_ = (v / (np.linalg.norm(v, axis=1, keepdims=True) + 1e-9) for v in (T, S_))
    c, m, d = np.zeros((len(k), 3), np.float32), np.zeros((len(k), 3), np.float32), np.ones((len(k), 3), np.float32)
    for i in np.unique(own[k]):
        p, z = parts[i], own[k] == i
        for to, im, plain in zip((c, m, d), p['pics'], (p['base'], (.5, .5, 1), (1, 1, 1))):
            to[z] = bilinear(np.asarray(im), t[z, 0], 1 - t[z, 1]) / 255 if im is not None else plain
        d[z] *= [1, p['rough'], p['metal']]
    m = m * 2 - 1
    g = T * m[:, :1] + S_ * m[:, 1:2] + N_ * m[:, 2:]
    g = np.stack([g @ right, g @ up, np.maximum(g @ out, .15)], 1)
    g /= np.linalg.norm(g, axis=1, keepdims=True)
    # Deep places are darker.
    deep = np.clip(1 - ((mid + out * half - at) @ out) * 9, .35, 1)[:, None]

    def full(v, f):
        z = np.full((len(ok), 3), f, np.float32)
        z[ok] = v
        return z
    im = lambda v: Image.fromarray((np.clip(v, 0, 1) * 255 + .5).astype(np.uint8).reshape(h, w, 3))
    pics = [im(full(c * deep, .03)), im(full(g * .5 + .5, .5)), im(full(d, .8))]
    quad = [mid + out * half + x * a * right + y * b * up for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return dict(pos=np.array(quad), nor=np.tile(out, (4, 1)), uv=np.array([[0, 0], [1, 0], [1, 1], [0, 1.0]]), idx=np.array([[0, 1, 2], [0, 2, 3]]), pics=pics, base=[1, 1, 1], rough=1, metal=1, mat=side)


def cabinet(parts, feet=.13):
    """The sideboard: a box with a photo of the real doors on it, on its own legs."""
    pos = np.concatenate([p['pos'] for p in parts])
    lo, hi = pos.min(0), pos.max(0)
    legs = [compact(p, p['idx'][(p['pos'][p['idx']][..., 1].max(1) < lo[1] + feet + .01)]) for p in parts]
    for i, p in enumerate(legs):  # Only what stands on the floor.
        if len(p['idx']):
            lab = islands(p)
            low = np.full(lab.max() + 1, 9.0)
            np.minimum.at(low, lab, p['pos'][:, 1])
            legs[i] = compact(p, p['idx'][low[lab[p['idx'][:, 0]]] < lo[1] + .03])
    lo = np.array([lo[0], lo[1] + feet, lo[2]])
    out = [photo(parts, lo, hi, s, 500) for s in ('front', 'top', 'left', 'right')]
    c, h = (lo + hi) / 2, (hi - lo) / 2
    back = np.array([c + h * v for v in ((1, -1, -1), (-1, -1, -1), (-1, 1, -1), (1, 1, -1))])
    return out + [dict(out[1], pos=back, nor=np.tile([0, 0, -1.0], (4, 1)))] + [p for p in legs if len(p['idx'])]


def row_of_books(parts):
    """Every book a box, with its own piece of one photo of the row. Some stand a little further out."""
    r = np.random.default_rng(5)
    pos = np.concatenate([p['pos'] for p in parts])
    lo, hi = pos.min(0), pos.max(0)
    all_ = {s: photo(parts, lo, hi, s, 900) for s in SIDES}
    out = []
    for p in parts:
        if not p['mat'].endswith('_cover'):
            continue
        a, b = p['pos'].min(0), p['pos'].max(0)
        out_ = r.uniform(-.006, .006) + (.03 if r.random() < .12 else 0)
        for s, f in all_.items():
            q = dict(f, pos=np.where(f['pos'] > (lo + hi) / 2, b, a), uv=f['uv'].copy())
            if s in ('front', 'top', 'back'):
                x = (q['pos'][:, 0] - lo[0]) / (hi[0] - lo[0])
                q['uv'][:, 0] = 1 - x if s == 'back' else x
            q['pos'] = q['pos'] + [0, 0, out_]
            out.append(q)
    return out


def plant(parts, size, leaf, stalk, fine):
    """A potted plant without see-through pictures: leaves cut along their outline and seen from both sides, and a
    photo of the soil on a flat disc."""
    pot = next(p for p in parts if p['node'].endswith('_pot'))
    lo, hi = pot['pos'].min(0), pot['pos'].max(0)
    mid = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])
    out = []
    for p in parts:
        p['pos'] = (p['pos'] - mid) * size
        if p['node'].endswith(('_dirt', '_pebbles')):
            a, b = p['pos'].min(0), p['pos'].max(0)
            f = photo([p], a, b, 'top', 400)
            ring = np.array([[0, 0]] + [[math.cos(t), math.sin(t)] for t in np.arange(12) * math.pi / 6])
            c, r = (a + b) / 2, (b - a) / 2 * 1.01
            y = np.median(p['pos'][:, 1])
            f['pos'] = np.stack([c[0] + ring[:, 0] * r[0], y + .02 * (np.arange(13) == 0), c[2] - ring[:, 1] * r[2]], 1)
            f.update(nor=np.tile([0, 1.0, 0], (13, 1)), uv=ring * .47 + .5, idx=np.array([[0, k + 1, (k + 1) % 12 + 1] for k in range(12)]), mat='soil', want=99)
            out.append(f)
        elif p['alpha'] == 'MASK':
            # Their picture is black round the leaves: let the green run on.
            im = np.asarray(p['pics'][0])
            i = ndimage.distance_transform_edt(im.max(2) < 22, return_distances=False, return_indices=True)
            pics = [Image.fromarray(im[i[0], i[1]])] + p['pics'][1:]
            lab = islands(p)
            all_ = [compact(p, p['idx'][lab[p['idx'][:, 0]] == k]) for k in range(lab.max() + 1)]
            wide = [np.linalg.norm(np.ptp(q['pos'], axis=0)) for q in all_]
            small = np.quantile(wide, .32) if len(all_) > 60 else 0
            for q in [q for q, d in zip(all_, wide) if d > small and q['pos'][:, 1].min() < 1.29 * size]:
                w, h = np.ptp(q['uv'], axis=0)
                slim = max(w, h) > 4 * min(w, h)
                q.update(pics=pics, mat='stalk' if slim else 'leaf', want=stalk if slim else leaf, limit=.2, both=not slim, fine=1 if slim else fine)
                out.append(q)
        else:
            p.update(want=460 if p is pot else 150, limit=.012 if p is pot else .2)
            out.append(p)
    return out


def gather(pack, name):
    """The thinned parts of one piece, and the glass of a lamp."""
    parts, glass = [], {}
    for name, (src, deg, tris, px, floor, _) in {name: PIECES[name]}.items():
        ps = [p for p in load(pack, src) if p['alpha'] != 'BLEND']
        if name.startswith('garden'):
            ps = [p for p in ps if ('chair_0' in p['node']) == (name == 'garden_chair')][:1]
        if name.startswith('cushion'):
            ps = [p for p in ps if p['node'].endswith('2' if name == 'cushion_a' else '1')]
        ps = [weld(p) for p in ps]
        if name == 'garden_chair':  # It stands askew at its table: turn its back straight to -z.
            q = ps[0]['pos']
            x, _, z = q[(q[:, 1] > .3) & (q[:, 1] < .5)].mean(0) - q[q[:, 1] > .6].mean(0)
            deg = -math.degrees(math.atan2(x, z))
        if name.startswith('lamp'):
            g = [p for p in ps if 'globe' in p['mat'] or p['mat'].endswith('lamp_glass') or (name == 'lamp_globe' and p is ps[0])]
            ps = [p for p in ps if not any(p is q for q in g)]
            glass[name] = [q for q in g if 'globe' not in q['mat']]
        for p in ps + glass.get(name, []):
            c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
            R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
            p['pos'], p['nor'] = p['pos'] @ R.T, p['nor'] @ R.T
        if name in PLANTS:
            ps = plant(ps, *PLANTS[name])
        a = np.concatenate([p['pos'] for p in ps + glass.get(name, []) if name not in PLANTS or p.get('node', '').endswith('_pot')])
        lo, hi = a.min(0), a.max(0)
        mid = [(lo[0] + hi[0]) / 2, hi[1] if name.startswith('lamp') else lo[1], (lo[2] + hi[2]) / 2]
        if name.startswith('frame'):
            mid[1:] = (lo[1] + hi[1]) / 2, lo[2]
        for p in ps + glass.get(name, []):
            p['pos'] = p['pos'] - mid
        if name == 'sideboard':
            ps = cabinet(ps)
        elif name == 'books':
            ps = row_of_books(ps)
        ps = look(ps, floor)
        n = sum(len(p['idx']) for p in ps)
        for p in ps:
            if p['mat'].endswith('_artwork'):
                q = p['pos']
                p['uv'] = (q[:, :2] - q[:, :2].min(0)) / np.ptp(q[:, :2], axis=0)
                p['pics'], p['rough'], p['metal'], t = [artwork(name), None, None], .5, 0, 99
            elif name == 'books' or p['mat'] in SIDES:
                t = 99
            else:
                t = p.get('want') or max(8, round(tris * len(p['idx']) / n))
            q = thin(p, t, p.get('limit') or {'succulent': .08, 'planter_long': .010, 'planter_low': .012, 'table_cafe': .014}.get(name, .02))
            q.update(piece=name, px=px * (2 if p['mat'].endswith('_artwork') else p.get('fine', 1)))
            parts.append(q)
        if name in glass:
            glass[name] = [thin(q, 160) for q in look(glass[name], False)]
    return parts, glass


# ------------------------------------------------------------------ one picture for all
def islands(p):
    n = len(p['pos'])
    e = np.concatenate([p['idx'][:, [0, 1]], p['idx'][:, [1, 2]]])
    return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), directed=False)[1]


def spread(parts):
    """New uv for every part, packed by Blender into two squares side by side. Returns pixel positions (y down)."""
    kinds = {}
    for p in parts:
        lab = islands(p)
        for k in np.unique(lab):
            q = lab == k
            p['uv'][q] -= np.floor(p['uv'][q].mean(0))
        kinds.setdefault((p['piece'], p['mat']), []).append(p)
    size = {}
    for i, (key, ps) in enumerate(kinds.items()):
        tri = np.concatenate([p['pos'][p['idx']] for p in ps])
        t2 = np.concatenate([p['uv'][p['idx']] for p in ps])
        area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1).sum()
        e, f = t2[:, 1] - t2[:, 0], t2[:, 2] - t2[:, 0]
        s = ps[0]['px'] / math.sqrt(np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]).sum() / area)
        im = Image.new('1', (400, 400))
        d = ImageDraw.Draw(im)
        for t in t2:
            d.polygon([tuple(c) for c in (t * 300 + 40).tolist()], fill=1)
        size[key] = np.asarray(im).sum() / 9e4 * s * s
        for p in ps:
            p['flat'] = p['uv'] * s + [i * 12.0, 0]
    # Two halves of about the same size; a piece stays in one half.
    half, load_ = {}, [0, 0]
    for key in sorted(size, key=size.get, reverse=True):
        if key[0] not in half:
            half[key[0]] = int(load_[0] > load_[1])
        load_[half[key[0]]] += size[key]
    print('picture area', [round(x, 2) for x in load_])
    for side in (0, 1):
        ps = [p for p in parts if half[p['piece']] == side]
        if not ps:
            continue
        n = np.cumsum([0] + [len(p['pos']) for p in ps])
        me = bpy.data.meshes.new('flat')
        idx = np.concatenate([p['idx'] + a for p, a in zip(ps, n)])
        flat = np.concatenate([p['flat'] for p in ps])
        me.from_pydata(np.concatenate([flat, np.zeros((len(flat), 1))], 1).tolist(), [], idx.tolist())
        layer = me.uv_layers.new(name='uv')
        layer.data.foreach_set('uv', flat[idx.ravel()].astype(np.float32).ravel())
        ob = bpy.data.objects.new('flat', me)
        bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.pack_islands(udim_source='ACTIVE_UDIM', rotate=True, rotate_method='AXIS_ALIGNED', scale=True, merge_overlap=True, margin_method='FRACTION', margin=2.2 / H, shape_method='CONCAVE')
        bpy.ops.object.mode_set(mode='OBJECT')
        uv = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers['uv'].data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)
        xy = np.stack([uv[:, 0] * H + side * H, (1 - uv[:, 1]) * H], 1)
        k = 0
        for p in ps:  # Islands that only touched in a corner have parted: such a corner becomes two.
            c, at = p['idx'].ravel(), xy[k:k + p['idx'].size]
            k += p['idx'].size
            _, first, inv = np.unique(np.concatenate([c[:, None], np.round(at * 16)], 1), axis=0, return_index=True, return_inverse=True)
            for q in ('pos', 'nor', 'uv', 'ao'):
                p[q] = p[q][c[first]]
            p['xy'], p['idx'] = at[first], inv.reshape(-1, 3)
        bpy.data.objects.remove(ob)


def bilinear(a, x, y):
    h, w = a.shape[:2]
    x, y = (x % 1) * w - .5, (y % 1) * h - .5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[:, None], (y - y0)[:, None]
    g = lambda i, j: a[(y0 + j) % h, (x0 + i) % w].astype(np.float32)
    return (g(0, 0) * (1 - fx) + g(1, 0) * fx) * (1 - fy) + (g(0, 1) * (1 - fx) + g(1, 1) * fx) * fy


def openness(tree, pos, nor, far=.45, n=28):
    """How much sky each point sees, 0 to 1."""
    d = dome(n)
    x, y = frames(nor)
    ways = (d[:, None, :1] * x[None] + d[:, None, 1:2] * y[None] + d[:, None, 2:] * nor[None]).transpose(1, 0, 2).tolist()
    out = np.empty(len(pos))
    for i, (o, ws) in enumerate(zip((pos + nor * .005).tolist(), ways)):
        out[i] = sum(1 - h / far for h in (tree.ray_cast(o, w, far)[3] for w in ws) if h is not None)
    return 1 - out / n


def paint(parts):
    """Draws every triangle's part of the old pictures at its new place, and adds shade, dust and dirt."""
    color, normal, data = np.full((H, W, 3), .4, np.float32), np.zeros((H, W, 3), np.float32), np.zeros((H, W, 3), np.float32)
    normal[..., 2] = 1
    near = np.full((H, W), 9.0, np.float32)
    rng = np.random.default_rng(3)
    noise = sum(ndimage.zoom(rng.random((H // s + 2, W // s + 2)), s, order=1)[:H, :W] * k for s, k in ((64, .5), (16, .3), (4, .2)))
    tints, trees = {}, {}
    for name in {p['piece'] for p in parts}:
        ps = [p for p in parts if p['piece'] == name]
        n = np.cumsum([0] + [len(p['pos']) for p in ps])
        trees[name] = BVHTree.FromPolygons(np.concatenate([p['pos'] for p in ps]).tolist(), np.concatenate([p['idx'] + a for p, a in zip(ps, n)]).tolist())
    groups = {}
    for p in parts:
        groups.setdefault((p['piece'], p['mat']), []).append(p)
    for (piece, mat), ps in groups.items():
        rows = []
        for p in ps:
            xy, uv = p['xy'][p['idx']], p['uv'][p['idx']]
            tn = p['nor'][p['idx']]
            for k in range(len(xy)):
                a, b, c = xy[k]
                det = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
                if abs(det) < 1e-3:
                    continue
                x0, y0 = np.maximum(np.floor(xy[k].min(0) - 1.2).astype(int), 0)
                x1, y1 = np.ceil(xy[k].max(0) + 1.2).astype(int)
                x1, y1 = min(x1, W), min(y1, H)
                if x1 <= x0 or y1 <= y0:
                    continue
                gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
                w1 = ((gx - a[0]) * (c[1] - a[1]) - (gy - a[1]) * (c[0] - a[0])) / det
                w2 = ((b[0] - a[0]) * (gy - a[1]) - (b[1] - a[1]) * (gx - a[0])) / det
                w0 = 1 - w1 - w2
                # How far outside the triangle, in pixels.
                l0, l1, l2 = (math.hypot(*(q - r)) + 1e-6 for q, r in ((b, c), (c, a), (a, b)))
                out = np.maximum.reduce([-w0 * abs(det) / l0, -w1 * abs(det) / l1, -w2 * abs(det) / l2])
                out = np.maximum(out, 0)
                m = (out < 1.1) & (out < near[y0:y1, x0:x1] - 1e-3)
                if not m.any():
                    continue
                near[y0:y1, x0:x1][m] = out[m]
                ws = np.stack([w0[m], w1[m], w2[m]], 1)
                yy, xx = np.nonzero(m)
                # Turn of the picture between old and new place (v up on both sides).
                e1, e2 = uv[k][1] - uv[k][0], uv[k][2] - uv[k][0]
                f1, f2 = (b - a) * [1, -1], (c - a) * [1, -1]
                D = e1[0] * e2[1] - e1[1] * e2[0]
                if abs(D) < 1e-12:
                    co, si = 1.0, 0.0
                else:
                    du = (f1 * e2[1] - f2 * e1[1]) / D
                    co, si = du / (np.hypot(*du) + 1e-9)
                    if D * -det < 0:
                        si = -si  # not reached: the packer never mirrors
                n_ = len(xx)
                t = np.empty((n_, 14), np.float32)
                t[:, 0], t[:, 1] = xx + x0, yy + y0
                t[:, 2:4] = ws @ uv[k]
                t[:, 4], t[:, 5] = co, si
                t[:, 6:9] = ws @ p['pos'][p['idx'][k]]
                t[:, 9:12] = ws @ tn[k]
                t[:, 12] = out[m]
                rows.append(t)
        if not rows:
            continue
        t = np.concatenate(rows)
        # Later rows win where two triangles meet; keep the one that is really inside.
        order = np.argsort(-t[:, 12], kind='stable')
        t = t[order]
        X, Y = t[:, 0].astype(int), t[:, 1].astype(int)
        p = ps[0]
        e = p['uv'][p['idx']]
        f = p['xy'][p['idx']]
        ea, fa = (np.abs((q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 1, 1] - q[:, 0, 1]) * (q[:, 2, 0] - q[:, 0, 0])).sum() for q in (e, f))
        want = math.sqrt(fa / ea) * 1.15  # pixels that the whole old picture would get

        def take(im, plain):
            if im is None:
                return np.tile(np.array(plain, np.float32), (len(t), 1))
            k = min(1, want / max(im.size))
            im = im.resize((max(8, round(im.size[0] * k)), max(8, round(im.size[1] * k))), Image.LANCZOS)
            return bilinear(np.asarray(im), t[:, 2], 1 - t[:, 3]) / 255
        c = take(p['pics'][0], p['base']).clip(0, 1)
        n = take(p['pics'][1], (.5, .5, 1)) * 2 - 1
        d = take(p['pics'][2], (1, 1, 1))
        rough, metal = d[:, 1] * p['rough'], d[:, 2] * p['metal']
        up = t[:, 9:12] / (np.linalg.norm(t[:, 9:12], axis=1, keepdims=True) + 1e-9)
        some = np.flatnonzero((X % 4 == 1) & (Y % 4 == 1) & (t[:, 12] <= 0))
        if len(some) < 40:
            some = np.arange(len(t))[::max(1, len(t) // 200)]
        place = np.concatenate([t[:, 6:9], up * .06], 1)
        far, who = cKDTree(place[some]).query(place, k=min(4, len(some)))
        share = 1 / (far + .004)
        see = (openness(trees[piece], place[some, :3].astype(float), up[some].astype(float))[who] * share).sum(1) / share.sum(1)
        own = p['pics'][2] is not None and np.abs(d[:, 0] - d[:, 1]).mean() > .04 and d[:, 0].mean() > .25
        ao = np.clip(d[:, 0], .3, 1) ** .6 if own else np.ones(len(t))
        ao = ao * (np.clip(see * 1.2, .3, 1) ** .8 if not mat.endswith('_artwork') else 1)
        mask = PAINT[piece](c, t[:, 6:9]) if piece in PAINT and not mat.endswith('_artwork') and not (piece == 'easy_chair' and 'legs' in mat) and mat not in ('leaf', 'stalk', 'soil') else np.zeros(len(t))
        if mask.max() > .5:
            g = grey(c)
            mean = np.average(g, weights=mask + 1e-6)
            lin = np.average(c ** 2.2, axis=0, weights=mask + 1e-6)
            # Small marks stay, large light and dark patches mostly go.
            old = np.asarray(p['pics'][0].convert('L'), np.float32) / 255 + .02
            wide = ndimage.gaussian_filter(old, 36)
            both = bilinear(np.stack([ndimage.gaussian_filter(old, .6 / min(1, want / 1024)) / wide, wide], 2), t[:, 2], 1 - t[:, 3])
            new = np.clip(.74 * (1 + .6 * (both[:, 0] - 1) + .10 * np.tanh(both[:, 1] / (mean + .02) - 1)), .34, .96)
            tints[piece] = np.clip((lin / np.average(new ** 2.2, weights=mask + 1e-6)) ** (1 / 2.2), 0, 1)
            # With the original's paint colour it must look like the original, also where paint is half worn off.
            m, T = mask[:, None], tints[piece] ** 2.2
            c = ((c ** 2.2 * (1 - m) + new[:, None] ** 2.2 * T * m) / (1 - m + T * m)).clip(0, 1) ** (1 / 2.2)
        if mat in ('leaf', 'stalk'):  # Many leaves share one spot in the picture.
            ao = np.ones(len(t))
        c = c * ao[:, None]
        if not piece.startswith(('frame', 'cushion', 'lamp', 'succulent')):
            dust = smooth(up[:, 1], .55, .95) * (.06 + .15 * smooth(noise[Y, X], .42, .62)) * smooth(see, .3, .7)
            foot = smooth(.16 - t[:, 7], 0, .16) * (.15 + .4 * smooth(noise[Y, X], .4, .6))
            c = c * (1 - dust[:, None]) + np.array([.62, .57, .50]) * dust[:, None]
            c = c * (1 - .5 * foot[:, None])
            rough = np.clip(rough + dust * .5, 0, 1)
            metal, mask = metal * (1 - dust), mask * (1 - .8 * dust)
        color[Y, X] = c
        co, si = t[:, 4], t[:, 5]
        normal[Y, X] = np.stack([n[:, 0] * co - n[:, 1] * si, n[:, 0] * si + n[:, 1] * co, np.maximum(n[:, 2], .2)], 1)
        data[Y, X] = np.stack([mask, rough, metal], 1)
    Y, X = np.nonzero(near < 8)
    return tints, X, Y, color[Y, X], normal[Y, X], data[Y, X], near[Y, X]


# ------------------------------------------------------------------ writing
def glb(path, nodes):
    """nodes: {name: (material, [parts])}. One mesh per node, one vertex where all agree."""
    blob, views, accs, meshes, out = b'', [], [], [], []
    mats = ['furniture', 'lamp']

    def put(a, kind, target, comp):
        nonlocal blob
        blob += b'\0' * (-len(blob) % 4)
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target))
        blob += a.tobytes()
        x = dict(bufferView=len(views) - 1, componentType=comp, count=len(a) if a.ndim > 1 else a.size, type=kind)
        if kind == 'VEC3' and target == 34962:
            x.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        accs.append(x)
        return len(accs) - 1
    count = {}
    for name, (mat, ps) in nodes.items():
        ps = ps + [dict(p, nor=-p['nor'], idx=p['idx'][:, ::-1]) for p in ps if p.get('both')]
        n = np.cumsum([0] + [len(p['pos']) for p in ps])
        v = np.concatenate([np.concatenate([p['pos'], p['nor'], p['xy'] / [W, H] if 'xy' in p else p['uv'] * 0], 1) for p in ps])
        idx = np.concatenate([p['idx'] + a for p, a in zip(ps, n)])
        _, first, inv = np.unique(np.round(v, 4), axis=0, return_index=True, return_inverse=True)
        idx = inv.reshape(-1)[idx]
        idx = idx[(idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])]
        used, idx = np.unique(idx, return_inverse=True)
        v = v[first][used].astype(np.float32)
        count[name] = (len(idx.reshape(-1, 3)), len(v))
        at = dict(POSITION=put(v[:, :3].copy(), 'VEC3', 34962, 5126), NORMAL=put(v[:, 3:6].copy(), 'VEC3', 34962, 5126), TEXCOORD_0=put(v[:, 6:8].copy(), 'VEC2', 34962, 5126))
        meshes.append(dict(name=name, primitives=[dict(attributes=at, indices=put(idx.astype(np.uint16).ravel(), 'SCALAR', 34963, 5123), material=mats.index(mat))]))
        out.append(dict(name=name, mesh=len(meshes) - 1))
    blob += b'\0' * (-len(blob) % 4)
    j = json.dumps(dict(asset=dict(version='2.0', generator='tools/art/furniture.py'), scene=0, scenes=[dict(nodes=list(range(len(out))))], nodes=out, meshes=meshes,
                        materials=[dict(name=m, pbrMetallicRoughness=dict(metallicFactor=0)) for m in mats], accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(blob))]), separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(blob)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
    return count


def main(pack, out, names=None):
    names = [n for n in PIECES if not names or n in names]
    heavy = sorted(names, key=lambda n: n not in ('sofa_long', 'shelf_wide', 'planter_long', 'planter_low', 'sideboard', 'lamp_works', 'books'))
    with ProcessPoolExecutor(4) as pool:
        done = dict(zip(heavy, pool.map(gather, [pack] * len(heavy), heavy)))
        parts = [p for n in names for p in done[n][0]]
        glass = {k: v for n in names for k, v in done[n][1].items()}
        spread(parts)
        color, normal, data = np.full((H, W, 3), .4, np.float32), np.zeros((H, W, 3), np.float32), np.zeros((H, W, 3), np.float32)
        near, tints = np.full((H, W), 9.0, np.float32), {}
        order = sorted(names, key=lambda k: -sum(len(p['idx']) for p in parts if p['piece'] == k))
        for new, X, Y, c, m, d, far in pool.map(paint, [[p for p in parts if p['piece'] == k] for k in order]):
            tints.update(new)
            q = far < near[Y, X]
            X, Y = X[q], Y[q]
            near[Y, X], color[Y, X], normal[Y, X], data[Y, X] = far[q], c[q], m[q], d[q]
    # Gaps take the nearest colour.
    i = ndimage.distance_transform_edt(near > 8, return_distances=False, return_indices=True)
    print('picture filled', round((near < 8).mean(), 3))
    color, normal, data = (a[i[0], i[1]] for a in (color, normal, data))
    img = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    img(color).save(f'{out}/furniture_c.webp', quality=84, method=6)
    img(normal / np.linalg.norm(normal, axis=2, keepdims=True) * .5 + .5).save(f'{out}/furniture_n.webp', quality=82, method=6)
    img(data).resize((W // 2, H // 2), Image.BOX).save(f'{out}/furniture_d.webp', quality=82, method=6)
    nodes = {}
    for p in parts:
        nodes.setdefault(p['piece'], ('furniture', []))[1].append(p)
    for k, ps in glass.items():
        nodes[k + '_glass'] = ('lamp', ps)
    count = glb(f'{out}/furniture.glb', nodes)
    info = {}
    for name in PIECES:
        if name not in nodes:
            continue
        a = np.concatenate([p['pos'] for p in nodes[name][1]])
        lo, hi = a.min(0), a.max(0)
        f = PIECES[name][5]
        info[name] = dict(size=[round(float(v), 3) for v in hi - lo], triangles=count[name][0], vertices=count[name][1],
                          tint='#%02x%02x%02x' % tuple(int(v * 255 + .5) for v in tints[name]) if name in tints else None,
                          solids=[[round(float(v), 3) for v in s[:6]] + list(s[6:]) for s in f(*(hi - lo))] if f else [])
    json.dump(info, open(f'{out}/furniture.json', 'w'), indent=0)
    err = {}
    for p in parts:
        err[p['piece']] = max(err.get(p['piece'], 0), p.get('err', 0))
    for k, v in info.items():
        print(k.ljust(14), v['triangles'], 'triangles', v['vertices'], 'vertices, off by', round(err[k] * 1000, 1), 'mm, tint', v['tint'], v['size'])
    print('all', sum(c[0] for c in count.values()), 'triangles', sum(c[1] for c in count.values()), 'vertices')


if __name__ == '__main__':
    main(*sys.argv[1:3], names=sys.argv[3].split(',') if len(sys.argv) > 3 else None)
