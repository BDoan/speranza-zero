"""Writes models from Blender meshes to .glb: static nodes or one skinned figure, with WebP textures."""
import io
import json
import struct

import numpy as np
from PIL import Image


def geometry(ob, parts=None, uv='atlas', color_of=None):
    """Triangles with shared corners per part: {part index: dict of arrays}. glTF axes."""
    me = ob.data
    me.calc_loop_triangles()
    nl, nt = len(me.loops), len(me.loop_triangles)
    co = np.zeros(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    vi = np.zeros(nl, np.int32)
    me.loops.foreach_get('vertex_index', vi)
    nr = np.zeros(nl * 3, np.float32)
    me.corner_normals.foreach_get('vector', nr)
    nr = nr.reshape(-1, 3)
    uvs = np.zeros(nl * 2, np.float32)
    me.uv_layers[uv].data.foreach_get('uv', uvs)
    uvs = uvs.reshape(-1, 2)
    tri = np.zeros(nt * 3, np.int32)
    me.loop_triangles.foreach_get('loops', tri)
    tri = tri.reshape(-1, 3)
    poly = np.zeros(nt, np.int32)
    me.loop_triangles.foreach_get('polygon_index', poly)
    np_ = len(me.polygons)
    part = np.zeros(np_, np.int32)
    if 'part' in me.attributes:
        me.attributes['part'].data.foreach_get('value', part)
    mats = np.zeros(np_, np.int32)
    me.polygons.foreach_get('material_index', mats)
    out = {}
    for p in np.unique(part):
        t = tri[part[poly] == p]
        used = t.ravel()
        v = vi[used]
        pos = co[v][:, [0, 2, 1]] * [1, 1, -1]
        nor = nr[used][:, [0, 2, 1]] * [1, 1, -1]
        tx = np.stack([uvs[used][:, 0], 1 - uvs[used][:, 1]], 1)
        cols = [v[:, None].astype(np.float64), np.round(nor * 127), np.round(tx * 8192)]
        tint = None
        if color_of is not None:
            pm = mats[poly[part[poly] == p]]
            tint = color_of[np.repeat(pm, 3)]
            cols.append(np.round(tint * 255))
        key = np.concatenate(cols, 1).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        g = {'position': pos[first].astype(np.float32), 'normal': nor[first].astype(np.float32),
             'uv': tx[first].astype(np.float32), 'index': inv.reshape(-1).astype(np.uint32), 'vertex': v[first]}
        if tint is not None:
            g['tint'] = tint[first].astype(np.float32)
        out[int(p)] = g
    return out


def level_geometry(ob):
    """Pieces of the valley (face attribute 'part'): two uv sets and a paint colour per corner."""
    me = ob.data
    me.calc_loop_triangles()
    nl, nt = len(me.loops), len(me.loop_triangles)

    def get(coll, name, n, dtype):
        a = np.zeros(n, dtype)
        coll.foreach_get(name, a)
        return a
    co = get(me.vertices, 'co', len(me.vertices) * 3, np.float32).reshape(-1, 3)
    vi = get(me.loops, 'vertex_index', nl, np.int32)
    nr = get(me.corner_normals, 'vector', nl * 3, np.float32).reshape(-1, 3)
    u0 = get(me.uv_layers['tile'].data, 'uv', nl * 2, np.float32).reshape(-1, 2)
    u1 = get(me.uv_layers['light'].data, 'uv', nl * 2, np.float32).reshape(-1, 2)
    col = get(me.attributes['tint'].data, 'color', nl * 4, np.float32).reshape(-1, 4)[:, :3]
    tri = get(me.loop_triangles, 'loops', nt * 3, np.int32).reshape(-1, 3)
    poly = get(me.loop_triangles, 'polygon_index', nt, np.int32)
    part = get(me.attributes['part'].data, 'value', len(me.polygons), np.int32)[poly]
    out = {}
    for p in np.unique(part):
        used = tri[part == p].ravel()
        pos = co[vi[used]][:, [0, 2, 1]] * [1, 1, -1]
        nor = nr[used][:, [0, 2, 1]] * [1, 1, -1]
        a, b = u0[used] * [1, -1] + [0, 1], u1[used] * [1, -1] + [0, 1]
        a = a - np.floor(a.min(0))
        c = np.clip(col[used], 0, 1) ** (1 / 2.2)
        key = np.concatenate([np.round(pos * 2000), np.round(nor * 100), np.round(a * 4096), np.round(b * 16384), np.round(c * 63)], 1).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        out[int(p)] = {'position': pos[first].astype(np.float32), 'normal': nor[first].astype(np.float32), 'uv': a[first].astype(np.float32),
                       'uv1': b[first].astype(np.float32), 'color': c[first].astype(np.float32), 'index': inv.reshape(-1).astype(np.uint32)}
    return out


class Out:
    def __init__(self):
        self.j = {'asset': {'version': '2.0', 'generator': 'last-lift-out art tools'}, 'scene': 0,
                  'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [],
                  'materials': [], 'textures': [], 'images': [], 'samplers': [{'magFilter': 9729, 'minFilter': 9987,
                                                                              'wrapS': 10497, 'wrapT': 10497}]}
        self.bin = bytearray()
        self.used = set()

    def view(self, data, target=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        v = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(data)}
        if target:
            v['target'] = target
        self.bin += data
        self.j['bufferViews'].append(v)
        return len(self.j['bufferViews']) - 1

    def acc(self, a, kind, target=None, normalized=False, bounds=False):
        a = np.ascontiguousarray(a)
        ct = {np.dtype(np.float32): 5126, np.dtype(np.uint32): 5125, np.dtype(np.uint16): 5123,
              np.dtype(np.uint8): 5121, np.dtype(np.int8): 5120, np.dtype(np.int16): 5122}[a.dtype]
        d = {'bufferView': self.view(a.tobytes(), target), 'componentType': ct, 'count': len(a), 'type': kind}
        if normalized:
            d['normalized'] = True
        if bounds:
            f = a.reshape(len(a), -1)
            d['min'], d['max'] = f.min(0).tolist(), f.max(0).tolist()
        self.j['accessors'].append(d)
        return len(self.j['accessors']) - 1

    def texture(self, image, quality=86):
        """image: numpy uint8 (h, w, 3 or 4)."""
        b = io.BytesIO()
        Image.fromarray(image).save(b, 'WEBP', quality=quality, method=5)
        self.j['images'].append({'mimeType': 'image/webp', 'bufferView': self.view(b.getvalue())})
        self.used.add('EXT_texture_webp')
        self.j['textures'].append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(self.j['images']) - 1}}})
        return len(self.j['textures']) - 1

    def material(self, name, maps=None, base=(1, 1, 1, 1), rough=1.0, metal=1.0, emissive=None, quality=(86, 88, 80),
                 double=False, alpha=None):
        m = {'name': name, 'pbrMetallicRoughness': {'baseColorFactor': list(base), 'roughnessFactor': rough,
                                                    'metallicFactor': metal}}
        if maps:
            pbr = m['pbrMetallicRoughness']
            pbr['baseColorTexture'] = {'index': self.texture(maps['color'], quality[0])}
            if 'normal' in maps:
                m['normalTexture'] = {'index': self.texture(maps['normal'], quality[1])}
            if 'orm' in maps:
                t = self.texture(maps['orm'], quality[2])
                pbr['metallicRoughnessTexture'] = {'index': t}
                m['occlusionTexture'] = {'index': t}
            if 'emit' in maps:
                m['emissiveTexture'] = {'index': self.texture(maps['emit'], 82)}
                m['emissiveFactor'] = [1, 1, 1]
        if emissive:
            m['emissiveFactor'] = list(emissive)
        if double:
            m['doubleSided'] = True
        if alpha:
            m['alphaMode'], m['alphaCutoff'] = 'MASK', alpha
        self.j['materials'].append(m)
        return len(self.j['materials']) - 1

    def prim(self, g, material, pivot=(0, 0, 0)):
        at = {'POSITION': self.acc((g['position'] - np.array(pivot, np.float32)).astype(np.float32), 'VEC3', 34962, bounds=True),
              'NORMAL': self.acc(g['normal'], 'VEC3', 34962)}
        if 'uv' in g:
            at['TEXCOORD_0'] = self.acc(g['uv'], 'VEC2', 34962)
        if 'uv1' in g:
            at['TEXCOORD_1'] = self.acc(g['uv1'], 'VEC2', 34962)
        if 'color' in g:
            c = (np.clip(g['color'], 0, 1) * 255 + .5).astype(np.uint8)
            if c.shape[1] == 3:
                c = np.concatenate([c, np.full((len(c), 1), 255, np.uint8)], 1)
            at['COLOR_0'] = self.acc(c, 'VEC4', 34962, True)
        if 'tint' in g:
            # Which player-chosen colour dyes this corner: jacket, pack, helmet.
            c = (np.clip(g['tint'], 0, 1) * 255 + .5).astype(np.uint8)
            at['_TINT'] = self.acc(np.concatenate([c, np.zeros((len(c), 1), np.uint8)], 1), 'VEC4', 34962, True)
        if 'joints' in g:
            at['JOINTS_0'] = self.acc(g['joints'].astype(np.uint8), 'VEC4', 34962)
            w = np.floor(g['weights'] * 255 + .5).astype(np.int32)
            w[np.arange(len(w)), w.argmax(1)] += 255 - w.sum(1)
            at['WEIGHTS_0'] = self.acc(w.astype(np.uint8), 'VEC4', 34962, True)
        ix = g['index']
        ix = ix.astype(np.uint16) if len(g['position']) < 65535 else ix.astype(np.uint32)
        return {'attributes': at, 'indices': self.acc(ix, 'SCALAR', 34963), 'material': material}

    def mesh(self, name, prims):
        self.j['meshes'].append({'name': name, 'primitives': prims})
        return len(self.j['meshes']) - 1

    def node(self, name, parent=None, **k):
        self.j['nodes'].append({'name': name, **{a: (b.tolist() if hasattr(b, 'tolist') else b) for a, b in k.items() if b is not None}})
        i = len(self.j['nodes']) - 1
        if parent is None:
            self.j['scenes'][0]['nodes'].append(i)
        else:
            self.j['nodes'][parent].setdefault('children', []).append(i)
        return i

    def skin(self, skel, bind):
        """Joint nodes in their rest pose plus inverse bind matrices from (rot, pos)."""
        ids = []
        for i, n in enumerate(skel.names):
            p = skel.parent[i]
            ids.append(self.node(n, None if p < 0 else ids[p], translation=np.round(skel.t[i], 6),
                                 rotation=np.round(skel.q[i], 6)))
        inv = np.zeros((len(ids), 16), np.float32)
        for i, (r, p) in enumerate(zip(*bind)):
            m = np.eye(4)
            m[:3, :3] = r.T
            m[:3, 3] = -r.T @ p
            inv[i] = m.T.ravel()
        self.j.setdefault('skins', []).append({'joints': ids, 'skeleton': ids[0], 'inverseBindMatrices': self.acc(inv, 'MAT4')})
        return ids, len(self.j['skins']) - 1

    def clip(self, name, skel, ids, clip, scale, skip=(), start=0, end=None, eps=2e-3):
        """Copies a clip's rotations, and the pelvis height; drops keys a straight line already gives."""
        a = {'name': name, 'channels': [], 'samplers': []}
        end = clip.length if end is None else end
        times = {}

        def put(bone, path, t, v, kind):
            m = (t >= start - 1e-4) & (t <= end + 1e-4)
            t, v = (t[m] - start).astype(np.float32), v[m].astype(np.float32)
            if len(t) > 2:
                keep = thin(t, v, eps)
                t, v = t[keep], v[keep]
            if len(t) == 2 and np.abs(v[0] - v[1]).max() < eps * .5:
                t, v = t[:1], v[:1]
            k = t.tobytes()
            if k not in times:
                times[k] = self.acc(t, 'SCALAR', bounds=True)
            a['samplers'].append({'input': times[k], 'output': self.acc(v, kind), 'interpolation': 'LINEAR'})
            a['channels'].append({'sampler': len(a['samplers']) - 1, 'target': {'node': ids[skel.index[bone]], 'path': path}})
        for bone in skel.names:
            if bone in clip.rot and bone not in skip:
                t, v = clip.rot[bone]
                v = v.copy()
                for i in range(1, len(v)):
                    if np.dot(v[i], v[i - 1]) < 0:
                        v[i] = -v[i]
                put(bone, 'rotation', t, v, 'VEC4')
        if 'pelvis' in clip.pos:
            t, v = clip.pos['pelvis']
            put('pelvis', 'translation', t, v * scale, 'VEC3')
        self.j.setdefault('animations', []).append(a)

    def save(self, path):
        while len(self.bin) % 4:
            self.bin.append(0)
        self.j['buffers'] = [{'byteLength': len(self.bin)}]
        j = {k: v for k, v in self.j.items() if v != []}
        if self.used:
            j['extensionsUsed'] = sorted(self.used)
            j['extensionsRequired'] = sorted(self.used)
        s = json.dumps(j, separators=(',', ':')).encode()
        s += b' ' * (-len(s) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(s) + len(self.bin)))
            f.write(struct.pack('<II', len(s), 0x4E4F534A) + s)
            f.write(struct.pack('<II', len(self.bin), 0x004E4942) + bytes(self.bin))


def thin(t, v, eps):
    """Indices of the keys needed to stay within eps of the original (Ramer-Douglas-Peucker)."""
    keep = {0, len(t) - 1}
    todo = [(0, len(t) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2:
            continue
        f = ((t[a + 1:b] - t[a]) / max(1e-9, t[b] - t[a]))[:, None]
        d = np.abs(v[a] * (1 - f) + v[b] * f - v[a + 1:b]).max(1)
        i = int(d.argmax())
        if d[i] > eps:
            keep.add(a + 1 + i)
            todo += [(a, a + 1 + i), (a + 1 + i, b)]
    return sorted(keep)
