"""Dogs. Everything about them is worked out here from round shapes round a skeleton: body, weights, coat, fur.

    python -I dog.py <out folder> [breed ...]      -> <breed>.bin for each, and dogs.json

Axes of the game: y up, z the way it looks, x to its left. The game moves them itself (src/entities/dog.ts), so there are no
movements in the files. Per corner: place, normal, which bones and how much, colour, how long the fur is there and which way
it lies, and what it is made of (fur, nose, eye, mouth, collar).
"""
import json
import os
import sys

import bpy
import numpy as np

STEP = .0052                    # size of the squares the body is cut from
FUR, NOSE, EYE, MOUTH, COLLAR, KEG = range(6)

V = lambda *a: np.array(a, float)
rgb = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


# ------------------------------------------------------------------ shapes
def cone(p, a, b, ra, rb):
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * ab, axis=1) - (ra + (rb - ra) * t)


def frame(z, up=V(0, 1, 0)):
    z = z / np.linalg.norm(z)
    x = np.cross(up, z)
    x /= np.linalg.norm(x)
    return np.stack([x, np.cross(z, x), z])


def egg(p, c, r, M=None):
    q = p - c
    if M is not None:
        q = q @ M.T
    k0 = np.linalg.norm(q / r, axis=1)
    k1 = np.linalg.norm(q / (r * r), axis=1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


def smooth_min(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * .25


def noise(p, size, seed):
    """Soft noise in space, 0 to 1."""
    q = p / size + seed * 17.17
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)

    def h(dx, dy, dz):
        n = (i[:, 0] + dx) * 73856093 ^ (i[:, 1] + dy) * 19349663 ^ (i[:, 2] + dz) * 83492791 ^ seed * 961748927
        n = (n ^ (n >> 13)) * 1274126177
        return ((n ^ (n >> 16)) & 0xffff) / 65535
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out = out + w * h(dx, dy, dz)
    return out


ramp = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


# ------------------------------------------------------------------ breeds
class Breed:
    """Shoulder height, length and girth against a St. Bernard, and what makes it look like itself."""

    def __init__(s, **k):
        s.size, s.legs, s.long, s.girth, s.head, s.snout, s.wide, s.ears, s.tail, s.fur, s.stop = 1, 1, 1, 1, 1, 1, 1, 'drop', 'low', 1, 1
        s.eye, s.keg = '#4a2a14', False
        s.__dict__.update(k)


BREEDS = {
    'bernard': Breed(name='St. Bernard', keg=True, wide=1.12, head=1.06, snout=.90),
    'bernese': Breed(name='Bernese Mountain Dog', size=.93, girth=.97, fur=1.25, snout=.86, stop=1.15, head=1.03),
    'golden': Breed(name='Golden Retriever', size=.83, girth=.92, wide=.92, snout=1.0, fur=1.15, tail='flag', stop=.8, eye='#3a2010'),
    'husky': Breed(name='Husky', size=.82, girth=.88, wide=.86, snout=1.04, ears='up', tail='curl', fur=1.1, stop=.75, eye='#8fd0ea'),
    'corgi': Breed(name='Corgi', size=.68, legs=.42, long=1.08, girth=1.0, head=1.12, wide=.92, snout=.98, ears='large', tail='stub', fur=1.0, stop=.8),
    'sausage': Breed(name='Dachshund', size=.52, legs=.40, long=1.45, girth=.86, head=1.12, wide=.76, snout=1.30, ears='drop', tail='whip', fur=.42, stop=.45),
}


def build(b):
    """Joints and the shapes on each bone. Returns joints {name: (parent, place)} and shapes [(bone, function, softness)]."""
    L, G, B = b.legs, b.girth, b.long
    z = lambda v: v * B
    y0 = .56 * L - .56                             # short legs let everything down
    J, S = {}, []

    def joint(name, parent, *at):
        J[name] = (parent, V(*at))
        return V(*at)

    def put(bone, f, k=.04):
        S.append((bone, f, k))
    pelvis = joint('pelvis', None, 0, .585 + y0, z(-.32))
    joint('spine', 'pelvis', 0, .60 + y0, z(-.10))
    chest = joint('chest', 'spine', 0, .60 + y0, z(.10))
    neck = joint('neck', 'chest', 0, .635 + y0, z(.22) + .02)
    up = .215 if b.ears != 'drop' or b.size > .6 else .17
    head = joint('head', 'neck', 0, neck[1] + up, neck[2] + .15)
    put('chest', lambda p: egg(p, chest + V(0, -.078, .055), V(.150 * G, .190 * G, .20 * B)), .05)
    put('chest', lambda p: egg(p, chest + V(0, -.045, .15), V(.115 * G, .135 * G, .13)), .06)
    put('spine', lambda p: egg(p, V(0, .535 + y0 + (1 - G) * .06, z(-.10)), V(.132 * G, .142 * G, .25 * B)), .06)
    put('pelvis', lambda p: egg(p, pelvis + V(0, -.035, .01), V(.122 * G, .135 * G, .165 * B ** .5)), .06)
    put('neck', lambda p: cone(p, neck + V(0, -.045, -.02), head + V(0, .0, -.03), .122 * G, .088 * b.wide ** .5), .06)
    # ---- head
    H, W, N = b.head, b.wide, b.snout
    h = lambda x, y, zz: head + V(x * W, y, zz) * H
    snout = .135 + .145 * N
    M = frame(V(0, -.10, 1))
    put('head', lambda p: egg(p, h(0, .028, .045), V(.083 * W, .076, .098) * H), .05)
    put('head', lambda p: cone(p, h(0, .012, .10), h(0, -.012, snout - .035), .052 * H * W ** .5, .034 * H * W ** .5), .035 / b.stop ** .5)
    for s in (-1, 1):
        put('head', lambda p, s=s: egg(p, h(s * .052, -.022, .075), V(.042 * W, .046, .062) * H), .035)
        put('head', lambda p, s=s: egg(p, h(s * .036, .070, .108), V(.026, .018, .026) * H), .025)
        put('head', lambda p, s=s: egg(p, h(s * .021, -.030, snout - .055), V(.024 * W, .029 * W, .048 * N) * H), .02)
    put('head', lambda p: egg(p, h(0, .002, snout - .025), V(.026 * W, .020, .024) * H), .02)
    jaw = joint('jaw', 'head', *h(0, -.045, .075))
    put('jaw', lambda p: cone(p, h(0, -.046, .08), h(0, -.056, snout - .055), .030 * H * W, .0165 * H), .004)
    # ---- ears
    for s, side in ((1, 'l'), (-1, 'r')):
        if b.ears == 'drop':
            root, tip = h(s * .070, .066, .030), h(s * (.098 if b.size > .6 else .092), -.068, .058)
            M_ = frame(tip - root, V(1.0 * s, .25, .0))
            joint(f'ear_{side}', 'head', *root)
            c, long = (root + tip) / 2, np.linalg.norm(tip - root) / 2 + .018
            put(f'ear_{side}', lambda p, c=c, long=long, M_=M_: egg(p, c, V(.046 * H, .0105, long), M_), .018)
        else:
            k = 1.45 if b.ears == 'large' else 1.0
            root, tip = h(s * .048, .085, .025), h(s * .064 * (1.1 if k > 1 else 1), .085 + .095 * k, .012)
            joint(f'ear_{side}', 'head', *root)
            F = frame(tip - root, V(-.25 * s, 0, 1))

            def point(p, root=root, tip=tip, F=F, k=k):
                q = (p - root) @ F.T                   # along the ear is z
                t = q[:, 2] / np.linalg.norm(tip - root)
                wide = .036 * k ** .5 * H * np.clip(1 - np.clip(t, 0, 1.05) ** 1.7, .02, 1)
                deep = .010 + .010 * np.clip(1 - t, 0, 1)
                d = (np.hypot(q[:, 0] / wide, (q[:, 1] + .010 * (1 - (q[:, 0] / .036) ** 2)) / deep) - 1) * np.minimum(wide, deep) * .8
                return np.maximum(d, np.maximum(-t - .15, t - 1.0) * .1)
            put(f'ear_{side}', point, .014)
    # ---- legs
    for s, side in ((1, 'l'), (-1, 'r')):
        x = s * .098 * G ** .5
        a, e, w, f = V(x * 1.02, .515 + y0, z(.17)), V(x * 1.06, .345 * L + .01, z(.12)), V(x, .092 * L + .012, z(.12) + .035), V(x, .028, z(.12) + .085)
        r = .82 + .18 * G if L > .6 else 1.02
        joint(f'arm_{side}', 'chest', *a)
        joint(f'fore_{side}', f'arm_{side}', *e)
        joint(f'hand_{side}', f'fore_{side}', *w)
        put(f'arm_{side}', lambda p, a=a, e=e, r=r: cone(p, a, e, .070 * r, .049 * r), .05)
        put(f'fore_{side}', lambda p, e=e, w=w, r=r: cone(p, e, w, .045 * r, .034 * r), .02)
        put(f'hand_{side}', lambda p, w=w, f=f, r=r: cone(p, w, f, .035 * r, .030 * r), .02)
        paws(put, f'hand_{side}', f, r)
        a, k, o, f = V(x * .84, .555 + y0, z(-.32)), V(x * 1.08, .345 * L + .01, z(-.255)), V(x * .98, .168 * L + .008, z(-.32) - .115 * (.55 + .45 * L)), V(x, .028, z(-.32) - .045 * (.5 + .5 * L) + .02)
        joint(f'thigh_{side}', 'pelvis', *a)
        joint(f'shin_{side}', f'thigh_{side}', *k)
        joint(f'hock_{side}', f'shin_{side}', *o)
        joint(f'foot_{side}', f'hock_{side}', *(f + V(0, .03, -.03)))
        put(f'thigh_{side}', lambda p, a=a, k=k, r=r: cone(p, a + V(0, -.02, -.02), k + V(0, .02, -.02), .100 * r, .066 * r), .05)
        put(f'shin_{side}', lambda p, o=o, k=k, r=r: cone(p, k, o, .054 * r, .030 * r), .03)
        put(f'hock_{side}', lambda p, o=o, f=f, r=r: cone(p, o, f + V(0, .012, -.03), .030 * r, .028 * r), .02)
        put(f'foot_{side}', lambda p, f=f, r=r: cone(p, f + V(0, .014, -.03), f, .029 * r, .029 * r), .015)
        paws(put, f'foot_{side}', f, r)
    # ---- tail
    at = pelvis + V(0, .055, -.145 * B ** .5)
    ways = {'low': [(0, -.045, -.10), (0, -.09, -.075), (0, -.10, -.03), (0, -.095, .005)], 'flag': [(0, -.02, -.115), (0, -.045, -.10), (0, -.03, -.095), (0, .0, -.085)],
            'curl': [(0, .085, -.055), (0, .095, .02), (0, .035, .085), (0, -.055, .075)], 'whip': [(0, -.01, -.11), (0, -.02, -.11), (0, .0, -.10), (0, .02, -.09)],
            'stub': [(0, .012, -.028), (0, .008, -.02), (0, .004, -.014), (0, .0, -.012)]}[b.tail]
    thick = {'low': (.036, .034, .034, .030, .012), 'flag': (.034, .030, .030, .026, .010), 'curl': (.036, .040, .042, .038, .016), 'whip': (.034, .027, .021, .015, .007), 'stub': (.034, .032, .028, .024, .018)}[b.tail]
    parent = 'pelvis'
    for i, d in enumerate(ways):
        joint(f'tail{i}', parent, *at)
        parent = f'tail{i}'
        to = at + V(*d) * (1.0 if b.tail != 'whip' else 1.15)
        put(f'tail{i}', lambda p, a=at, c=to, r0=thick[i], r1=thick[i + 1]: cone(p, a, c, r0, r1), .025)
        at = to
    J['tail_end'] = ('tail3', at)
    return J, S, dict(head=h, snout=snout, jaw=jaw, y0=y0)


def paws(put, bone, f, r):
    put(bone, lambda p: egg(p, f + V(0, .006, .012), V(.041, .030, .052) * r), .02)
    for i, (dx, dz) in enumerate(((-.026, .036), (-.0095, .052), (.0095, .052), (.026, .036))):
        put(bone, lambda p, dx=dx, dz=dz: egg(p, f + V(dx, -.004, dz) * r, V(.0125, .0175, .020) * r), .006)


def whole(p, shapes):
    d = None
    for _, f, k in shapes:
        e = f(p)
        d = e if d is None else smooth_min(d, e, k)
    return np.maximum(d, .004 - p[:, 1])           # nobody sinks into the floor


# ------------------------------------------------------------------ a skin over the shapes (surface nets)
def skin(f, lo, hi, step):
    n = np.ceil((hi - lo) / step).astype(int) + 1
    ax = [lo[i] + np.arange(n[i]) * step for i in range(3)]
    d = np.empty(n, np.float32)
    yz = np.stack(np.meshgrid(ax[1], ax[2], indexing='ij'), -1).reshape(-1, 2)
    for i, x in enumerate(ax[0]):
        d[i] = f(np.concatenate([np.full((len(yz), 1), x), yz], 1)).reshape(n[1], n[2])
    s = d < 0
    corner = np.array([(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)])
    c = [d[i:n[0] - 1 + i, j:n[1] - 1 + j, k:n[2] - 1 + k] for i, j, k in corner]
    inside = sum((q < 0).astype(int) for q in c)
    cell = (inside > 0) & (inside < 8)
    idx = np.full(cell.shape, -1)
    idx[cell] = np.arange(cell.sum())
    at = np.argwhere(cell)
    q = np.stack([k[cell] for k in c], 1)
    total, count = np.zeros((len(at), 3)), np.zeros(len(at))
    for a in range(8):
        for b in range(a + 1, 8):
            if np.abs(corner[a] - corner[b]).sum() != 1:
                continue
            cut = (q[:, a] < 0) != (q[:, b] < 0)
            t = np.where(cut, q[:, a] / np.where(cut, q[:, a] - q[:, b], 1), 0)
            total += np.where(cut[:, None], corner[a] + t[:, None] * (corner[b] - corner[a]), 0)
            count += cut
    v = lo + (at + total / count[:, None]) * step
    faces = []
    for a in range(3):
        u, w = [i for i in range(3) if i != a]
        sl0 = [slice(1, -1)] * 3
        sl1 = [slice(1, -1)] * 3
        sl0[a], sl1[a] = slice(0, -1), slice(1, None)
        A, B = s[tuple(sl0)], s[tuple(sl1)]
        e = np.argwhere(A != B)
        first = A[A != B]
        e[:, u] += 1
        e[:, w] += 1

        def of(du, dw):
            g = e.copy()
            g[:, u] -= du
            g[:, w] -= dw
            return idx[g[:, 0], g[:, 1], g[:, 2]]
        f4 = np.stack([of(0, 0), of(1, 0), of(1, 1), of(0, 1)], 1)
        turn = first ^ (a == 1)
        f4[~turn] = f4[~turn][:, ::-1]
        faces.append(f4)
    return v, np.concatenate(faces)


def thinner(v, faces, target):
    """Fewer triangles where the skin is flat."""
    me = bpy.data.meshes.new('dog')
    me.from_pydata(v.tolist(), [], faces.tolist())
    ob = bpy.data.objects.new('dog', me)
    bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new('less', 'DECIMATE')
    m.ratio = target / (len(faces) * 2)
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    e.calc_loop_triangles()
    out = np.zeros(len(e.vertices) * 3)
    e.vertices.foreach_get('co', out)
    tri = np.zeros(len(e.loop_triangles) * 3, np.int32)
    e.loop_triangles.foreach_get('vertices', tri)
    bpy.data.objects.remove(ob)
    return out.reshape(-1, 3), tri.reshape(-1, 3)


def slope(f, p, e=.0015):
    g = np.stack([f(p + d) - f(p - d) for d in np.eye(3) * e], 1)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)


# ------------------------------------------------------------------ coats
def coat(kind, b, p, n, w, names, info):
    """Colour and length of the fur at each corner. w: weights per bone."""
    of = lambda *k: sum(w[:, i] for i, name in enumerate(names) if name.startswith(k))
    h, snout = info['head'], info['snout']
    head, ear, tail = of('head', 'jaw'), of('ear'), of('tail')
    arms, legs = of('fore', 'hand'), of('shin', 'hock', 'foot')
    neck, chest = of('neck'), of('chest', 'spine', 'pelvis')
    q = (p - h(0, 0, 0)) / b.head                        # in the head: across, up, ahead
    ax = np.abs(q[:, 0]) / b.wide
    wob = (noise(p, .035, 3) - .5) * .05 + (noise(p, .012, 5) - .5) * .022
    down = np.clip(-n[:, 1], 0, 1)
    low = lambda a, c, k=0.0: 1 - ramp(a, c, p[:, 1] / b.legs + wob * 1.3 + k)
    muzzle = ramp(.115, .150, q[:, 2] + wob * .5) * head
    blaze = (1 - ramp(.010, .021, ax - np.maximum(0, q[:, 1] - .05) * .10 + np.abs(wob) * .25)) * head * ramp(-.02, .03, q[:, 1] + q[:, 2] * .4)
    front = ramp(.02, .55, n[:, 2]) * (1 - head) * (neck + chest * ramp(.12, .22, p[:, 2] / b.long))      # the shirt
    under = ramp(.25, .75, down) * chest
    tip = tail * np.clip(w[:, names.index('tail3')] * 1.6, 0, 1)
    eye = np.exp(-(((ax - .046) / .026) ** 2 + ((q[:, 1] - .036) / .024) ** 2 + ((q[:, 2] - .135) / .045) ** 2)) * head
    brow = np.exp(-(((ax - .036) / .012) ** 2 + ((q[:, 1] - .076) / .011) ** 2)) * head * ramp(.05, .1, q[:, 2])
    C = np.zeros_like(p)

    def lay(color, k):
        nonlocal C
        C = C + (rgb(color) - C) * np.clip(k * np.ones(len(p)), 0, 1)[:, None]
    grain = noise(p, .02, 9)
    if kind == 'bernard':
        lay('#a4552a', 1)
        lay('#c27a3e', ramp(.35, .8, grain) * .6)
        lay('#6d3418', ramp(.55, .9, n[:, 1]) * chest * .55)
        patch = noise(p * V(1, 1, 1.3), .19, 12)
        lay('#f3ece0', ramp(.60, .67, patch + wob * 2) * chest)
        lay('#f3ece0', low(.30, .36) * (arms + legs + of('arm', 'thigh') * .8))
        lay('#f3ece0', np.maximum(front, under))
        lay('#3a1d12', np.clip(eye * 1.7, 0, 1) + ear * .85)
        lay('#f3ece0', np.maximum(muzzle, blaze))
        lay('#f3ece0', tip)
        lay('#f3ece0', ramp(.55, .8, neck * ramp(-.2, -.9, n[:, 2] - n[:, 1] * .3)) * .9)
    elif kind == 'bernese':
        lay('#17130f', 1)
        lay('#2b221b', ramp(.4, .9, grain) * .5)
        lay('#8a4720', low(.36, .46) * (arms + legs) * ramp(.10, .16, p[:, 1]))
        lay('#8a4720', head * ramp(.040, .058, ax + wob * .4) * (1 - ramp(.012, .034, q[:, 1])) * ramp(.03, .07, q[:, 2]))
        lay('#a0561f', np.clip(brow * 1.9 - .25, 0, 1))
        lay('#f4eee4', front * ramp(.0, .05, .085 - np.abs(p[:, 0]) + wob))
        lay('#f4eee4', np.maximum(muzzle * (1 - ramp(.030, .044, ax)), blaze))
        lay('#f4eee4', low(.10, .13) * (of('hand', 'foot') + arms * .5 + legs * .5))
        lay('#f4eee4', tip)
    elif kind == 'golden':
        lay('#c98e4a', 1)
        lay('#dcae6c', ramp(.3, .8, grain) * .7)
        lay('#ecd0a0', np.clip(under + tail * down + front * .7 + (arms + legs) * ramp(.1, -.7, n[:, 2]) * .8, 0, 1))
        lay('#b87a3a', ear * .8 + ramp(.6, 1, n[:, 1]) * chest * .4)
        lay('#e4c08c', muzzle * .55)
    elif kind == 'husky':
        lay('#4b4f57', 1)
        lay('#7d828a', ramp(.3, .8, grain) * .6)
        lay('#23262c', ramp(.45, .9, n[:, 1]) * chest * .8 + ear * .7)
        lay('#f4f4f2', np.clip(low(.42, .50) * (arms + legs + of('arm', 'thigh') + chest) + front, 0, 1))
        lay('#2b2e35', head * ramp(-.01, .03, q[:, 1]))
        mask = head * (1 - ramp(.030, .040, ax + (q[:, 1] - .03) * .55 + wob * .3)) * ramp(-.4, .02, q[:, 2])
        lay('#f4f4f2', np.clip(head * (1 - ramp(.018, .034, q[:, 1] + wob * .3 - ax * .15)) + mask * (1 - ramp(.076, .092, q[:, 1])) * ramp(.020, .028, ax + .012) + np.clip(brow * 2 - .3, 0, 1), 0, 1))
        lay('#2b2e35', blaze * (1 - ramp(.17, .20, q[:, 2])) * .85)
        lay('#f4f4f2', tail * ramp(.1, -.6, n[:, 1] * (1 if b.tail != 'curl' else -1)) * .85)
    elif kind == 'corgi':
        lay('#c5763a', 1)
        lay('#d9945a', ramp(.3, .8, grain) * .6)
        lay('#f6f0e6', np.clip(front * 1.2 + under + neck * ramp(.3, -.4, n[:, 1]) + low(.42, .55) * (arms + legs), 0, 1))
        lay('#f6f0e6', np.maximum(muzzle * (1 - ramp(.034, .05, ax)), blaze))
        lay('#a65a26', ear * .4)
    else:
        lay('#a85a2a', 1)
        lay('#c07038', ramp(.3, .8, grain) * .6)
        lay('#6e3114', ear * .8 + ramp(.6, 1, n[:, 1]) * .35)
        lay('#dba56c', np.clip(under + front * .4 + low(.2, .4) * (arms + legs) * .6, 0, 1))
    # Round the eyes and along the lips the skin shows, dark.
    lay('#120d0b', np.clip(np.exp(-(((ax - .046) / .0135) ** 2 + ((q[:, 1] - .036) / .011) ** 2) ** 1.5) * head * ramp(.10, .125, q[:, 2]) * 1.5, 0, 1))
    lips = head * ramp(.55, .9, down) * ramp(.08, .11, q[:, 2])
    lay('#1a1110', np.clip(lips, 0, 1))
    inner = ear * ramp(.15, .7, n[:, 2]) if b.ears != 'drop' else ear * 0
    lay('#c79a86', inner * .75)
    sole = ramp(.6, .9, down) * of('hand', 'foot')
    lay('#2a2220', sole)
    # How long it is, in metres.
    long = .020 * chest + .032 * neck + .034 * front + .012 * of('arm', 'thigh') + .0075 * (arms + legs) + .010 * ear + .0045 * head
    long = long + (.020 * ramp(.0, -.7, n[:, 2]) * (of('fore', 'thigh') + of('shin') * .6)) + .016 * under
    long = long + head * (.012 * ramp(.03, .075, ax) * ramp(.10, .03, q[:, 2]) + .010 * ramp(.03, -.06, q[:, 2]))
    brush = {'low': .036, 'flag': .044, 'curl': .040, 'whip': .010, 'stub': .022}[b.tail]
    long = long + tail * brush * (.55 + .45 * ramp(.6, -.6, n[:, 1]))
    long = long * b.fur * b.size ** .5
    # Under the collar it lies flat.
    at, axis = info['collar']
    long = long * (1 - .93 * np.exp(-(((p - at) @ axis) / .028) ** 2) * (1 - head))
    long = long * (1 - np.clip(muzzle * .62 + lips + sole + inner * .7, 0, 1)) * (1 - .8 * np.clip(eye * 1.6, 0, 1))
    return C, np.clip(long, .0012, .06)


def lies(b, p, n, w, names, info):
    """Which way the fur lies: back and down, along legs and tail."""
    flow = {'pelvis': (0, -.45, -1), 'spine': (0, -.4, -1), 'chest': (0, -.55, -1), 'neck': (0, -1, -.45), 'head': (0, -.1, -1), 'jaw': (0, -.3, -1), 'ear': (0, -1, 0) if b.ears == 'drop' else (0, 1, -.2)}
    d = np.zeros_like(p)
    for i, name in enumerate(names):
        way = flow.get(name.split('_')[0].rstrip('0123'), (0, -1, -.25))
        if name.startswith('tail'):
            way = {'low': (0, -.8, -.5), 'flag': (0, -.6, -1), 'curl': (0, .5, .5), 'whip': (0, 0, -1), 'stub': (0, .3, -1)}[b.tail]
        d += w[:, i:i + 1] * V(*way)
    d = d + (p - p.mean(0)) * V(1.2, 0, 0) + (np.stack([noise(p, .05, s) for s in (21, 22, 23)], 1) - .5) * .7
    d = d - (d * n).sum(1, keepdims=True) * n
    return d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), .25)


# ------------------------------------------------------------------ what is not fur
def ball(c, r, M=None, n=20, m=12):
    t, a = np.meshgrid(np.linspace(0, np.pi, m + 1), np.linspace(0, 2 * np.pi, n + 1)[:-1], indexing='ij')
    u = np.stack([np.sin(t) * np.cos(a), np.cos(t), np.sin(t) * np.sin(a)], -1).reshape(-1, 3)
    v, nor = u * r, u / r
    nor /= np.linalg.norm(nor, axis=1, keepdims=True)
    if M is not None:
        v, nor = v @ M, nor @ M
    f = []
    for i in range(m):
        for j in range(n):
            a0, a1, b0, b1 = i * n + j, i * n + (j + 1) % n, (i + 1) * n + j, (i + 1) * n + (j + 1) % n
            f += [(a0, a1, b0), (a1, b1, b0)]
    return v + c, nor, np.array(f), u


def ring(c, axis, r, thick, tall, n=28):
    """A band round the neck."""
    F = frame(axis, V(0, 0, 1))
    prof = [(0, -tall), (thick, -tall * .8), (thick, tall * .8), (0, tall)]
    v, nn, f = [], [], []
    for i in range(n):
        a = 2 * np.pi * i / n
        d = F[0] * np.cos(a) + F[1] * np.sin(a)
        for k, (o, s) in enumerate(prof):
            v.append(c + d * (r + o) + F[2] * s)
            nn.append(d if k in (1, 2) else F[2] * np.sign(s))
        for k in range(3):
            a0, a1, b0, b1 = i * 4 + k, i * 4 + k + 1, (i + 1) % n * 4 + k, (i + 1) % n * 4 + k + 1
            f += [(a0, b0, a1), (b0, b1, a1)]
    return np.array(v), np.array(nn), np.array(f)


def lathe(c, axis, prof, n=20):
    F = frame(axis, V(0, 1, .01))
    v, nn, f = [], [], []
    m = len(prof)
    for i in range(n):
        a = 2 * np.pi * i / n
        d = F[0] * np.cos(a) + F[1] * np.sin(a)
        for k, (r, s) in enumerate(prof):
            r0, s0 = prof[max(0, k - 1)]
            r1, s1 = prof[min(m - 1, k + 1)]
            t = np.array([s1 - s0, r0 - r1]) + 1e-9
            t /= np.linalg.norm(t)
            v.append(c + d * r + F[2] * s)
            nn.append(d * t[0] + F[2] * t[1])
        for k in range(m - 1):
            a0, a1, b0, b1 = i * m + k, i * m + k + 1, (i + 1) % n * m + k, (i + 1) % n * m + k + 1
            f += [(a0, b0, a1), (b0, b1, a1)]
    return np.array(v), np.array(nn), np.array(f)


def make(key, out):
    b = BREEDS[key]
    J, shapes, info = build(b)
    names = [k for k in J if k != 'tail_end']
    f = lambda p: whole(p, shapes)
    pts = np.array([at for _, at in J.values()])
    lo, hi = pts.min(0) - V(.12, .0, .12), pts.max(0) + V(.12, .16, .24)
    lo[0], hi[0] = -.26, .26
    lo[1] = -.012
    v, q = skin(f, lo, hi, STEP)
    v, tri = thinner(v, q, 8600)
    for _ in range(2):                                    # back onto the shape after thinning
        v -= slope(f, v) * f(v)[:, None] * .9
    n = slope(f, v)
    # Weights: how near each bone's own shapes are.
    near = np.full((len(v), len(names)), 9.0)
    for bone, g, _ in shapes:
        i = names.index(bone)
        near[:, i] = np.minimum(near[:, i], g(v))
    w = np.exp(-np.maximum(near - near.min(1, keepdims=True), 0) / .016)
    # The jaw moves on its own, and no fur of the head goes with it.
    j = names.index('jaw')
    w[:, j] = np.where(near[:, j] <= near.min(1) + .0015, 1, 0)
    w[w[:, j] > 0] = np.eye(len(names))[j]
    w /= w.sum(1, keepdims=True)
    # Neighbours share their weights, so that nothing creases.
    for _ in range(3):
        s, c = w.copy(), np.ones(len(v))
        for a, d in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2)):
            np.add.at(s, tri[:, a], w[tri[:, d]])
            np.add.at(c, tri[:, a], 1)
        w = np.where(w[:, j:j + 1] > .5, w, s / c[:, None])
    neck, head = J['neck'][1], J['head'][1]
    axis = head - neck
    at = neck + axis * .34 + V(0, -.02, 0)
    info['collar'] = at, axis / np.linalg.norm(axis)
    color, long = coat(key, b, v, n, w, names, info)
    way = lies(b, v, n, w, names, info)
    parts = [dict(v=v, n=n, w=w, c=color, long=long, way=way, f=tri, kind=np.full(len(v), FUR))]

    def add(v, n, f, bone, color, kind):
        k = np.zeros((len(v), len(names)))
        k[:, names.index(bone)] = 1
        c = np.broadcast_to(rgb(color) if isinstance(color, str) else color, v.shape).copy()
        parts.append(dict(v=v, n=n, w=k, c=c, long=np.zeros(len(v)), way=np.zeros_like(v), f=np.asarray(f), kind=np.full(len(v), kind)))
    h, snout, H = info['head'], info['snout'], b.head
    # Eyes look a little outwards.
    for s in (-1, 1):
        look = V(s * .34, .05, 1)
        F = frame(look)
        r = .0172 * H * (.9 + .1 * b.wide)
        c = h(s * .0455, .036, .125)
        # Out to where they just show between the lids.
        t = np.linspace(-.02, .04, 61)
        line = c + F[2] * t[:, None]
        c = line[np.argmin(np.abs(f(line)))] - F[2] * r * .66
        bv, bn, bf, u = ball(c, np.full(3, r), F, 24, 18)
        a = np.degrees(np.arccos(np.clip(u[:, 2], -1, 1)))
        iris = rgb(b.eye)
        col = np.where((a < 27)[:, None], rgb('#050404'), np.where((a < 58)[:, None], iris * (.75 + .5 * ramp(27, 50, a))[:, None], np.where((a < 65)[:, None], iris * .3, rgb('#d8cfc4'))))
        add(bv, bn, bf, 'head', col, EYE)
    c = h(0, .006, snout + .002)
    bv, bn, bf, u = ball(c, V(.0225 * b.wide ** .5, .0165, .0150) * H, None, 22, 14)
    hole = np.exp(-(((np.abs(u[:, 0]) - .48) / .20) ** 2 + ((u[:, 1] + .12) / .26) ** 2)) * (u[:, 2] > 0)
    bv -= bn * hole[:, None] * .0065 * H
    bv[:, 1] += np.where(np.abs(u[:, 0]) < .10, -.0018, 0) * (u[:, 2] > .5)
    add(bv, bn, bf, 'head', rgb('#1a1516') * (1 - .85 * hole)[:, None], NOSE)
    # Tongue and the inside of the mouth ride on the jaw.
    m0, m1 = h(0, -.034, .10), h(0, -.043, snout - .055)
    M = frame(m1 - m0)
    bv, bn, bf, _ = ball((m0 + m1) / 2, V(.021 * b.wide * H, .0055, np.linalg.norm(m1 - m0) / 2), M, 16, 10)
    add(bv, bn, bf, 'jaw', '#d4737a', MOUTH)
    for s in (-1, 1):                                      # two teeth, for character
        t = h(s * .017, -.040, snout - .062)
        cv, cn, cf = lathe(t, V(0, 1, .1), [(0, .014), (.0018, .006), (.0036, 0)], 7)
        add(cv, cn, cf, 'jaw', '#f2ead8', MOUTH)
    # Collar, and the little barrel.
    F = frame(axis, V(0, 0, 1))
    a = np.linspace(0, 2 * np.pi, 24, endpoint=False)
    rays = (np.cos(a)[:, None] * F[0] + np.sin(a)[:, None] * F[1])
    t = np.linspace(.03, .22, 80)
    d = np.array([f(at + r * t[:, None]) for r in rays])
    reach = t[np.argmax(d > 0, 1)]
    cv, cn, cf = ring(at, axis, 1.0, .006, .013, 48)
    rel = cv - at
    side = rel - (rel @ F[2])[:, None] * F[2]
    long_ = np.linalg.norm(side, axis=1, keepdims=True)
    ang = np.arctan2(side @ F[1], side @ F[0]) % (2 * np.pi)
    need = np.interp(ang, np.append(a, 2 * np.pi), np.append(reach, reach[0]))[:, None] + .013
    cv = at + (rel - side) + side / long_ * (need + long_ - 1)
    add(cv, cn, cf, 'neck', '#a5271f', COLLAR)
    front = at + F[1] * 0
    dirs = rays[np.argmin(rays[:, 1] - rays[:, 2] * 1.2)]
    low = at + dirs * (reach[np.argmin(rays[:, 1] - rays[:, 2] * 1.2)] + .013)
    if b.keg:
        r, half = .046, .068
        c = low + dirs * (r + .004) + V(0, -.012, 0)
        k = [(0, -half), (r * .80, -half), (r * .86, -half * .98), (r * 1.0, -half * .4), (r * 1.02, 0), (r * 1.0, half * .4), (r * .86, half * .98), (r * .80, half), (0, half)]
        kv, kn, kf = lathe(c, V(1, 0, 0), k, 22)
        stripe = np.where((np.floor(np.arctan2(kv[:, 1] - c[1], kv[:, 2] - c[2]) * 22 / 6.2832) % 2 == 0)[:, None], rgb('#a8713c'), rgb('#8d5a2c'))
        add(kv, kn, kf, 'neck', stripe, KEG)
        for z_ in (-.72, -.30, .30, .72):
            rr = r * (1.03 - .16 * abs(z_) ** 2)
            gv, gn, gf = ring(c + V(z_ * half, 0, 0), V(1, 0, 0), rr, .0025, .006, 22)
            add(gv, gn, gf, 'neck', '#c9a24a', KEG)
    else:
        gv, gn, gf = lathe(low + V(0, -.018, .002), V(0, 0, 1), [(0, -.002), (.016, -.002), (.016, .002), (0, .002)], 16)
        add(gv, gn, gf, 'neck', '#d9b04c', KEG)
    write(key, b, J, names, parts, out)
    return key


def write(key, b, J, names, parts, out):
    """All of one dog in one file, whole numbers. The fur comes first: it is drawn in layers."""
    base, faces = 0, []
    for p in parts:
        faces.append(p['f'] + base)
        base += len(p['v'])
    cat = lambda k: np.concatenate([p[k] for p in parts])
    v, n, w, c, long, way, kind = (cat(k) for k in ('v', 'n', 'w', 'c', 'long', 'way', 'kind'))
    v, long = v * b.size, long
    top = np.argsort(-w, 1)[:, :4]
    k = np.take_along_axis(w, top, 1)
    k = np.round(k / k.sum(1, keepdims=True) * 255)
    k[:, 0] += 255 - k.sum(1)
    head = np.array([len(v), sum(len(f) for f in faces), len(faces[0])], '<u4')
    data = [head.tobytes(), np.round(v * 10000).astype('<i2').tobytes(), np.round(n * 127).astype('i1').tobytes(), top.astype('u1').tobytes(), k.astype('u1').tobytes(),
            np.round(np.clip(c, 0, 1) * 255).astype('u1').tobytes(), np.round(long * 4000).astype('u1').tobytes(), np.round(way * 127).astype('i1').tobytes(), kind.astype('u1').tobytes(),
            np.concatenate(faces).astype('<u2').tobytes()]
    with open(f'{out}/{key}.bin', 'wb') as f:
        for d in data:
            f.write(d + b'\0' * (-len(d) % 4))
    print(key, len(v), 'corners', int(head[1]), 'triangles', os.path.getsize(f'{out}/{key}.bin') // 1024, 'KB', flush=True)


def main():
    out = os.path.abspath(sys.argv[1])
    os.makedirs(out, exist_ok=True)
    for key in sys.argv[2:] or BREEDS:
        make(key, out)
    book = {}
    for key, b in BREEDS.items():
        J, _, _ = build(b)
        book[key] = {'name': b.name, 'bones': [[k, a, *[round(float(x) * b.size, 4) for x in at]] for k, (a, at) in J.items()]}
    json.dump(book, open(f'{out}/dogs.json', 'w'), separators=(',', ':'))


if __name__ == '__main__':
    main()
