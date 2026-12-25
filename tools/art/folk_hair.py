"""Hair as closed shells: MakeHuman's hair cards, looked at from outside and turned into one surface.

Cards need see-through edges, which cost a phone dear. Seen from the middle of the head every hairstyle
is a height field: how far out is the first strand in this direction? Rows run from the crown down to the
middle of the head like circles of latitude, and further down like rings round the neck.
"""
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image

from folk_body import decimate, sample, triangles

CENTRE = np.array([0, 1.640, .050])


class Field:
    """Directions round the head: (across, down) in 0..1. Behind the head lies the seam."""

    def __init__(self, low):
        self.low = low
        self.long = max(0.0, CENTRE[1] - low)
        # The cap takes its true share of the height: a quarter circle against the straight part.
        arc = np.pi / 2 * .11
        self.cap = arc / (arc + self.long) if self.long else 1.0

    def rays(self, u, v):
        """Where each ray aims and which way is out."""
        a = (u - .5) * 2 * np.pi
        cap = v < self.cap
        up = np.where(cap, (1 - v / self.cap) * np.pi / 2, 0)
        y = np.where(cap, CENTRE[1], CENTRE[1] - (v - self.cap) / max(1e-9, 1 - self.cap) * self.long)
        out = np.stack([np.sin(a) * np.cos(up), np.sin(up), np.cos(a) * np.cos(up)], -1)
        # The neck leans back a little under the skull.
        z = CENTRE[2] - np.clip(CENTRE[1] - y, 0, .14) * .22
        return np.stack([np.zeros_like(y), y, z], -1), out

    def place(self, p):
        """The (across, down) of points on such a surface."""
        cap = p[:, 1] >= CENTRE[1]
        z = CENTRE[2] - np.clip(CENTRE[1] - p[:, 1], 0, .14) * .22
        d = p - np.stack([np.zeros(len(p)), np.where(cap, CENTRE[1], p[:, 1]), np.where(cap, CENTRE[2], z)], 1)
        u = np.arctan2(d[:, 0], d[:, 2]) / (2 * np.pi) + .5
        up = np.arcsin(np.clip(d[:, 1] / (np.linalg.norm(d, axis=1) + 1e-9), 0, 1))
        v = np.where(cap, (1 - up / (np.pi / 2)) * self.cap, self.cap + (CENTRE[1] - p[:, 1]) / max(1e-9, self.long) * (1 - self.cap))
        return np.stack([u, v], 1)


class Cards:
    """A hairstyle's cards with their picture."""

    def __init__(self, fig, ident):
        cat = next(q for q in fig.catalog['hair'] if q['id'] == ident)
        f = fig.h.fit(f"{fig.root}/{cat['file']}")
        self.pos = fig.metres(f['pos'])
        self.tris = triangles(f['faces'])
        self.uv = f['uvs'][triangles(f['face_uvs'])]
        im = Image.open(fig.tex + cat['material']['dye'])
        cut = cat['material'].get('alpha') == 'mask' and im.mode in ('RGBA', 'LA', 'P')
        im = im.convert('RGBA')
        if max(im.size) > 1024:
            im = im.resize((im.width * 1024 // max(im.size), im.height * 1024 // max(im.size)), Image.BOX)
        self.im = np.asarray(im).astype(np.float32) / 255
        if not cut:
            self.im[:, :, 3] = 1
        self.tree = BVHTree.FromPolygons([Vector(p) for p in self.pos], self.tris.tolist())

    def look(self, at, out, far=.6, solid=.45):
        """First strand from outside: distance from `at`, brightness, or nothing."""
        d = Vector(-out)
        o = Vector(at + out * far)
        left = far
        for _ in range(24):
            q, _, k, t = self.tree.ray_cast(o, d, left)
            if q is None:
                return None
            a, b, c = self.pos[self.tris[k]]
            v0, v1, v2 = b - a, c - a, np.array(q) - a
            d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
            m = d00 * d11 - d01 * d01 + 1e-18
            s, r = (d11 * d20 - d01 * d21) / m, (d00 * d21 - d01 * d20) / m
            uv = self.uv[k][0] * (1 - s - r) + self.uv[k][1] * s + self.uv[k][2] * r
            px = sample(self.im, (uv % 1.0)[None])[0]
            if px[3] > solid:
                return float((np.array(q) - at) @ out), float(px[:3].mean())
            left -= t + 1e-4
            o = q + d * 1e-4
        return None


def scan(look, field, w, h):
    """Distance and brightness of the outermost surface over the whole field. Nothing there: 0."""
    u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
    at, out = field.rays(u, v)
    r, g = np.zeros((h, w)), np.zeros((h, w))
    for y in range(h):
        for x in range(w):
            q = look(at[y, x], out[y, x])
            if q:
                r[y, x], g[y, x] = q
    return r, g


def around(a, n):
    """The picture with its left and right ends repeated, because the field is a ring."""
    return np.concatenate([a[:, -n:], a, a[:, :n]], 1)


def shell(r, g, skin, field, rim=.006, close=2, smooth=.8, soft=1.6, ragged=.0012, dip=.0045, far=None, loose=.035, face=None):
    """One clean surface from a scan: small gaps closed, edges led down to the skin and a bit under it, so that
    what one sees of an edge is the line where it dives into the skin, and not the steps of the grid.

    skin: distance of the bare head in the same directions. soft: how round the edge gets, in cells. ragged: how
    uneven, in metres. far: metres to the edge, if they are known. loose: hair further off the skin than this hangs
    free. face: how far to both sides, in degrees, no hair hangs in front of the face.
    Returns (distance, brightness, metres to where the surface ends, metres to the edge); below 0 is outside."""
    from scipy import ndimage as nd
    h, w = r.shape
    n = 12
    R, G, S, M = around(r, n), around(g, n), around(skin, n), around(r, n) > 0
    M = nd.binary_closing(np.pad(M, 4, mode='edge'), np.ones((3, 3)), close)[4:-4, 4:-4] | M
    lab, k = nd.label(M)
    if k > 1:
        size = nd.sum(M, lab, range(1, k + 1))
        M = np.isin(lab, 1 + np.flatnonzero(size > size.max() * .02))
    known = (R > 0) & M
    ix = nd.distance_transform_edt(~known, return_distances=False, return_indices=True)
    R, G = R[tuple(ix)], G[tuple(ix)]
    # Single strands that stick out or in.
    R = np.where(M, nd.median_filter(R, 3), R)
    blur = lambda a, s: nd.gaussian_filter(np.where(M, a, 0), s) / np.maximum(nd.gaussian_filter(M.astype(float), s), 1e-3)
    # Below the chin hair hangs straight down: no steps along a tail.
    hangs = np.clip((1.53 - field.rays(np.full(h, .5), (np.arange(h) + .5) / h)[0][:, 1:2]) / .05, 0, 1)
    R = np.where(M, blur(R, smooth) * (1 - hangs) + blur(R, (6, 1.4)) * hangs, R)
    ix = nd.distance_transform_edt(~M, return_distances=False, return_indices=True)
    R = R[tuple(ix)]
    R = np.maximum(R, np.where(S > 0, S + .0025, 0))
    # Metres to the edge, as a round line; below 0 outside.
    if far is None:
        cell = ((np.pi / 2 * .11 + field.long) / h, 2 * np.pi * .085 / w)
        far = nd.distance_transform_edt(M, cell) - nd.distance_transform_edt(~M, cell)
        far = nd.gaussian_filter(far, soft, mode='nearest') * (1 - hangs) + nd.gaussian_filter(far, (7, .7), mode='nearest') * hangs
    else:
        far = around(far, n)
    if face:
        a = (np.arange(-n, w + n) + .5) / w * 360 - 180
        y = field.rays(np.full(h, .5), (np.arange(h) + .5) / h)[0][:, 1:2] + np.sin(np.clip((field.cap - (np.arange(h) + .5) / h) / field.cap, 0, 1) * np.pi / 2)[:, None] * .10
        far = np.minimum(far, (np.hypot(a / face, (y - 1.597) / .066) - 1) * .066)
    if ragged:
        t = nd.gaussian_filter(np.random.default_rng(4).normal(size=far.shape), (2.2, 1.1))
        far = far + ragged * t / t.std()
    # Where hair ends on the skin it gets thin and dives under it; where it hangs free it keeps its edge.
    lift = np.where(M & (S > 0), R - S, 0)
    near = tuple(nd.distance_transform_edt(~M, return_distances=False, return_indices=True))
    lift = lift[near]
    on = np.clip((loose - lift) / (loose * .3), 0, 1) * (S > 0)
    on = np.minimum(on, nd.gaussian_filter(on, 1.2))
    k = np.clip(far / rim, 0, 1)
    k = k * k * (3 - 2 * k)
    led = S + lift * k - (dip + np.clip(-far, 0, .012)) * (1 - k)
    R = np.where(S > 0, R + (led - R) * on, R)
    # Out of sight it goes on for a few millimetres more; what hangs free ends right at the edge.
    seen = (far < 0) & ((S <= 0) | (R > S - .0035))
    ends = far + .0045 * ~nd.binary_dilation(seen, np.ones((3, 3)))
    return R[:, n:-n], G[:, n:-n], ends[:, n:-n], far[:, n:-n]


def surface(R, ends, field, step=2, extra=None):
    """Triangles over every `step`-th cell of a shell, cut where `ends` gets to 0, so that no edge shows the steps
    of the grid. extra: one more number per cell, given back per point."""
    h, w = R.shape
    ys = np.unique(np.r_[np.arange(0, h, step), h - 1])
    xs = np.arange(0, w, step)
    U, V = np.meshgrid((xs + .5) / w, (ys + .5) / h)
    at, out = field.rays(U, V)
    P = at + out * R[np.ix_(ys, xs)][..., None]
    E = ends[np.ix_(ys, xs)].ravel()
    more = (E if extra is None else extra[np.ix_(ys, xs)].ravel()).tolist()
    n = len(xs)
    pos, cuts, tris = list(P.reshape(-1, 3)), {}, []

    def crossing(i, j):
        """The point between two corners where the surface ends."""
        i, j = min(i, j), max(i, j)
        if (i, j) not in cuts:
            t = np.clip(E[i] / (E[i] - E[j]), .02, .98)
            cuts[i, j] = len(pos)
            pos.append(pos[i] * (1 - t) + pos[j] * t)
            more.append(more[i] * (1 - t) + more[j] * t)
        return cuts[i, j]

    def add(corners):
        c = []
        for i, j in zip(corners, corners[1:] + corners[:1]):
            if E[i] > 0:
                c.append(i)
            if (E[i] > 0) != (E[j] > 0):
                c.append(crossing(i, j))
        tris.extend((c[0], c[k], c[k + 1]) for k in range(1, len(c) - 1))

    for y in range(len(ys) - 1):
        for x in range(n):
            x1 = (x + 1) % n
            add([y * n + x, (y + 1) * n + x, (y + 1) * n + x1, y * n + x1])
    # The crown is one point.
    if (E[:n] > 0).any():
        pos.append(np.array([0, CENTRE[1] + R[0, ends[0] > 0].mean(), CENTRE[2]]))
        more.append(float(np.mean(more[:n])))
        tris += [(len(pos) - 1, x, (x + 1) % n) for x in range(n) if E[x] > 0 and E[(x + 1) % n] > 0]
    pos, tris, more = np.array(pos), np.array(tris), np.array(more)
    used, inv = np.unique(tris, return_inverse=True)
    return (pos[used], inv.reshape(-1, 3)) if extra is None else (pos[used], inv.reshape(-1, 3), more[used])


#: Name in the game -> MakeHuman's hairstyle.
STYLES = {'crop': 'culturalibre_hair_02', 'quiff': 'short01', 'mop': 'short02', 'slick': 'short04',
          'curly': 'culturalibre_hair_05', 'afro': 'afro01', 'bob': 'toigo_blunt_bob', 'fringe': 'toigo_blunt_bob_with_bangs',
          'waves': 'bob01', 'pageboy': 'bob02', 'long': 'culturalibre_hair_01', 'pony': 'ponytail01',
          'bun': 'rehmanpolanski_hair_bun_brown', 'braid': 'elvs_double_mh_braid'}


def strands(w, h, seed, fine=1.0):
    """Streaks that run down the head, about -1..1, closed round the back."""
    from scipy import ndimage as nd
    r = np.random.default_rng(seed)
    out = np.zeros((h, w))
    for sx, sy, a in ((.7, h / 5, .5), (1.6, h / 4, .7), (4.5, h / 3, .6)):
        n = nd.gaussian_filter(r.normal(size=(h, w)), (sy, sx * fine), mode=('nearest', 'wrap'))
        out += a * n / n.std()
    return out / 1.1


def comb(t, S, name, size=(160, 144)):
    """The slow part, without Blender: (lowest point, distance, brightness, distance of the bare head)."""
    w, h = size
    if name != 'mohawk':
        c = Cards(t, STYLES[name])
        f = Field(min(1.62, c.pos[:, 1].min()))
        r, g = scan(c.look, f, w, h)
        half = scan(S.look, f, w // 2, h // 2)[0]
        return f.low, r, g, np.repeat(np.repeat(half, 2, 0), 2, 1)
    f = Field(1.56)
    u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
    at, out = f.rays(u, v)
    skin = scan(S.look, f, w, h)[0]
    x, y = out[..., 0] * .1, np.clip(out[..., 1], -1, 1)
    along = np.where(np.abs(u - .5) > .25, np.pi - np.arcsin(y), np.arcsin(y))
    tall = np.interp(along, [.62, .80, 1.3, 2.2, 3.0, 3.5], [0, .045, .078, .080, .055, .018])
    spikes = 1 + .22 * np.sin(along * 26) * np.clip((along - .7) * 3, 0, 1)
    half = np.interp(tall, [0, .08], [.010, .021])
    low = at[..., 1] + out[..., 1] * skin
    r = np.where((np.abs(x) < half) & (tall > .004) & (low > 1.565), skin + .012 + tall * spikes * np.sqrt(np.clip(1 - (x / half) ** 2, 0, 1)), 0)
    return f.low, r, np.full((h, w), .5), skin


def hairstyle(name, combed, tris=1080):
    """One hairstyle as (position, triangles, uv corners, brightness picture, strand height picture)."""
    low, r, g, skin = combed
    f = Field(low)
    h, w = r.shape
    # Tails are only a few cells wide, and a crest stands on the skin with walls of its own.
    own = {'waves': dict(face=46), 'pageboy': dict(face=46), 'curly': dict(face=36), 'mohawk': dict(loose=9.0, rim=.003, soft=.7, ragged=0), 'pony': dict(soft=.8, ragged=.0006), 'braid': dict(soft=.8, ragged=.0006)}
    R, G, ends, edge = shell(r, g, skin, f, **own.get(name, {}))
    M = ends > 0
    if name == 'afro':
        # A ball round the head, as thick at the sides as on top, with an edge that rolls in.
        from scipy import ndimage as nd
        r = np.random.default_rng(5)
        tuft = nd.gaussian_filter(r.normal(size=R.shape), (4, 2.2), mode=('nearest', 'wrap'))
        ball = .148 + .016 * np.linspace(1, 0, h)[:, None] + .0035 * tuft / tuft.std()
        k = np.clip((edge + .001) / .038, 0, 1)
        R = np.where(M & (skin > 0), skin - .004 + (.004 + np.maximum(ball - skin, .02)) * np.sqrt(1 - (1 - k) ** 2), R)
    if name == 'bun':
        # The knot is as big as a fist, not as a head.
        from scipy import ndimage as nd
        knot = np.pad(M & (skin > 0) & (R - skin > .035), ((0, 0), (12, 12)), mode='wrap')
        t = nd.gaussian_filter(nd.distance_transform_edt(knot, (.0017, .0045)), 1.0)[:, 12:-12]
        t = np.clip(t / t.max(), 0, 1)
        R = np.where(knot[:, 12:-12], skin + .030 + .062 * np.sqrt(1 - (1 - t) ** 2), R)
    pos, tr, edge = surface(R, ends, f, 1, edge)
    pos, tr = decimate(pos, tr.tolist(), tris, .55 * np.exp(-(edge / .008) ** 2), False)
    uv = f.place(pos)[tr]
    side = np.sign(pos[tr][:, :, 0].mean(1))[:, None]
    a = uv[:, :, 0]
    wrong = (np.sign(a - .5) != side) & (np.abs(a - .5) > .3)
    a[wrong] = np.where(np.broadcast_to(side, a.shape)[wrong] > 0, 1, 0)
    # Light and dark of the picture without its overall tone.
    from scipy import ndimage as nd
    G = np.where(M, G, np.median(G[M]))
    soft = nd.gaussian_filter(G, 14, mode=('nearest', 'wrap'))
    look = np.clip(1 + 1.3 * (G / np.maximum(soft, .02) - 1), .55, 1.5)
    big = np.repeat(np.repeat(look, 3, 0), 3, 1)
    big = nd.gaussian_filter(big, 1.2, mode=('nearest', 'wrap'))
    line = strands(w * 3, h * 3, len(name) * 7 + ord(name[0]), 1.3)
    curl = name in ('afro', 'curly')
    if curl:
        r = np.random.default_rng(3)
        line = nd.gaussian_filter(r.normal(size=big.shape), 2.2, mode=('nearest', 'wrap'))
        line /= line.std()
    return pos, tr, uv, np.clip(.5 * big * (1 + .16 * line), .12, .95), (.0032 if curl else .0011) * line
