"""Writes a big building for the game: the shell in pieces that can be hidden, and every kind of furniture once.

    python -I house_out.py <work> <name> <out folder>     -> shell.raw.glb, kit.raw.glb (both for pack.mjs)

Reads <name>.uv.blend and <name>.json from the work folder (`hotel` and `power` so far).
"""
import json
import math
import os
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

import gltf_out
from build import KINDS

STICKERS = ('decal', 'iron')        # drawn after the walls, from the sheet of signs
ALONE = ('water',)                  # surfaces with a look of their own in the game


def get(coll, name, n, dtype):
    a = np.zeros(n, dtype)
    coll.foreach_get(name, a)
    return a


def corners(ob, uv1=None):
    """Every triangle corner of a mesh: arrays in the axes of the game, the surface's name per triangle, the polygon per triangle."""
    me = ob if isinstance(ob, bpy.types.Mesh) else ob.data
    me.calc_loop_triangles()
    nl, nt = len(me.loops), len(me.loop_triangles)
    tri = get(me.loop_triangles, 'loops', nt * 3, np.int32)
    poly = get(me.loop_triangles, 'polygon_index', nt, np.int32)
    vi = get(me.loops, 'vertex_index', nl, np.int32)[tri]
    turn = lambda a: a[:, [0, 2, 1]] * (1, 1, -1)
    flip = lambda a: a * (1, -1) + (0, 1)
    c = {'position': turn(get(me.vertices, 'co', len(me.vertices) * 3, np.float32).reshape(-1, 3)[vi]),
         'normal': turn(get(me.corner_normals, 'vector', nl * 3, np.float32).reshape(-1, 3)[tri]),
         'uv': flip(get(me.uv_layers['tile'].data, 'uv', nl * 2, np.float32).reshape(-1, 2)[tri]),
         'color': np.clip(get(me.attributes['tint'].data, 'color', nl * 4, np.float32).reshape(-1, 4)[tri][:, :3], 0, 1) ** (1 / 2.2)}
    if uv1:
        c['uv1'] = flip(get(me.uv_layers[uv1].data, 'uv', nl * 2, np.float32).reshape(-1, 2)[tri])
    names = np.array([m.name.split('.')[0] for m in me.materials])
    return c, names[get(me.polygons, 'material_index', len(me.polygons), np.int32)[poly]], poly


STEPS = {'position': 2000, 'normal': 100, 'uv': 1, 'uv1': 16384, 'color': 127, 'open': 63}


def welded(c, pick):
    """Shared corners of the picked triangles."""
    at = (np.flatnonzero(pick)[:, None] * 3 + np.arange(3)).ravel()
    key = np.concatenate([np.round(c[k][at] * s) for k, s in STEPS.items() if k in c], 1).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    g = {k: v[at][first].astype(np.float32) for k, v in c.items()}
    g['index'] = inv.reshape(-1).astype(np.uint32)
    return g


SHEETS = ('fittings', 'furniture0', 'furniture1', *STICKERS)     # pictures where every spot is a different thing


def numbered(c, name):
    """Puts the number of the surface into the fourth part of the colour, and the place on its picture into short
    numbers: 512 steps for a tile (TILE_STEP in src/world/surfaces.ts), 16384 for a sheet of different things."""
    name = np.repeat(name, 3).astype(object)
    uv = c['uv'].astype(float)
    f = name == 'furniture'
    # A piece keeps to one half of the sheet, and its texels may touch the middle.
    half = np.repeat(uv[:, 0].reshape(-1, 3).mean(1) >= .5, 3)
    name[f & ~half], name[f & half] = 'furniture0', 'furniture1'
    uv[f, 0] = uv[f, 0] * 2 - half[f]
    sheet = np.isin(name, SHEETS)
    # A tile looks the same any whole number further on. Sixteens, so that slow changes over many tiles fit too.
    mid = np.repeat(uv.reshape(-1, 3, 2).mean(1), 3, 0)
    uv -= np.where(sheet[:, None], 0, np.round(mid / 16) * 16)
    uv[np.isin(name, ('plain', 'lamp', 'glass', 'mains'))] = 0
    c['uv'] = np.round(uv * np.where(sheet[:, None], 16384, 512))
    assert np.abs(c['uv']).max() < 32768, np.abs(c['uv']).max()
    k = np.array([KINDS.index(n) if n in KINDS else 0 for n in name])
    c['color'] = np.concatenate([c['color'], k[:, None] / 255], 1)
    return name


def prim(G, g, mat):
    p = G.prim({k: v for k, v in g.items() if k != 'uv'}, mat)
    p['attributes']['TEXCOORD_0'] = G.acc(g['uv'].astype(np.int16), 'VEC2', 34962)
    return p


def write(c, name, zone, path):
    """A building in pieces that can be hidden: the walls of each zone (`solid_0` …), and what is stuck on them."""
    numbered(c, name)
    G = gltf_out.Out()
    mat = G.material('building', rough=1, metal=0)
    n = 0
    parts = {f'solid_{z}': (zone == z) & ~np.isin(name, STICKERS + ALONE) for z in np.unique(zone)}
    parts.update({k: name == k for k in STICKERS + ALONE})
    for k, pick in parts.items():
        if pick.any():
            G.node(k, None, mesh=G.mesh(k, [prim(G, welded(c, pick), mat)]))
            n += int(pick.sum())
    G.save(path)
    print(path, n, 'triangles', os.path.getsize(path) // 1024, 'KB', flush=True)


def shell(house, out):
    ob = bpy.data.objects[house]
    c, name, poly = corners(ob, 'light')
    write(c, name, get(ob.data.attributes['zone'].data, 'value', len(ob.data.polygons), np.int32)[poly], f'{out}/shell.raw.glb')


def dome(n):
    """Directions over a half sphere, more of them where light counts more."""
    i = np.arange(n) + .5
    r, a = np.sqrt(i / n), i * math.pi * (3 - 5 ** .5)
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)


def openness(c, rays=40, reach=.45):
    """How open each corner lies, 0 to 1: pieces shade themselves, and the floor they stand on shades their feet."""
    p, n = c['position'], c['normal']
    v, t = p, np.arange(len(p)).reshape(-1, 3)
    if abs(p[:, 1].min()) < .03:
        k = len(p)
        v = np.concatenate([p, [(-9, -.002, -9), (9, -.002, -9), (9, -.002, 9), (-9, -.002, 9)]])
        t = np.concatenate([t, [(k, k + 1, k + 2), (k, k + 2, k + 3)]])
    cast = BVHTree.FromPolygons(v.tolist(), t.tolist()).ray_cast
    _, first, inv = np.unique(np.round(np.concatenate([p * 1000, n * 20], 1)).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    P, N = p[first], n[first]
    side = np.where(np.abs(N[:, :1]) > .9, [[0, 1.0, 0]], [[1.0, 0, 0]])
    x = np.cross(side, N)
    x /= np.linalg.norm(x, axis=1, keepdims=True) + 1e-9
    y = np.cross(N, x)
    d = dome(rays)
    ways = (d[:, None, :1] * x[None] + d[:, None, 1:2] * y[None] + d[:, None, 2:] * N[None]).transpose(1, 0, 2).tolist()
    ao = np.empty(len(P))
    for i, (o, ws) in enumerate(zip((P + N * .004).tolist(), ways)):
        hit = 0.0
        for w in ws:
            h = cast(o, w, reach)[3]
            if h is not None:
                hit += 1 - h / reach
        ao[i] = 1 - hit / rays
    return ao[inv.reshape(-1)][:, None]


def kit(names, out):
    G = gltf_out.Out()
    mat = G.material('kit', rough=1, metal=0)
    n = 0
    for k in names:
        c, name, _ = corners(bpy.data.meshes['kit_' + k])
        numbered(c, name)
        c['open'] = openness(c)
        g = welded(c, np.ones(len(name), bool))
        one = prim(G, g, mat)
        o = (np.clip(g['open'], 0, 1) * 255 + .5).astype(np.uint8)
        one['attributes']['_OPEN'] = G.acc(np.concatenate([o, np.zeros((len(o), 3), np.uint8)], 1), 'VEC4', 34962, True)
        G.node(k, None, mesh=G.mesh(k, [one]))
        n += len(name)
    G.save(f'{out}/kit.raw.glb')
    print('kit', len(names), 'pieces', n, 'triangles', os.path.getsize(f'{out}/kit.raw.glb') // 1024, 'KB', flush=True)


def main():
    work, house, out = os.path.abspath(sys.argv[1]), sys.argv[2], os.path.abspath(sys.argv[3])
    os.makedirs(out, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=f'{work}/{house}.uv.blend')
    d = json.load(open(f'{work}/{house}.json'))
    shell(house, out)
    kit(d['pieces'], out)


if __name__ == '__main__':
    main()
