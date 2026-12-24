"""Umbrella pines, cypresses, bushes, grass and small stones, with their leaves drawn from scratch.

    python -I plants.py <tex> <out> [preview.jpg]     writes leaves_c.webp and plants.raw.glb

COLOR_0 of the leaves: r = how much sky reaches this leaf, g = how far it sways, b = its own rhythm.
"""
import math
import os
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

import gltf_out

CELL = 512
SS = 4


# ------------------------------------------------------------------ leaves
def shade(c, k):
    return tuple(int(max(0, min(255, v * k))) for v in c)


def mix(a, b, t):
    return tuple(a[i] * (1 - t) + b[i] * t for i in range(3))


def sheet():
    im = Image.new('RGBA', (CELL * SS, CELL * SS), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im), CELL * SS


def needle(d, x, y, a, n, w, c0, c1, bend=0.0):
    """One needle: two pieces, darker at its foot."""
    x1, y1 = x + math.cos(a) * n * .5, y - math.sin(a) * n * .5
    a2 = a + bend
    x2, y2 = x1 + math.cos(a2) * n * .5, y1 - math.sin(a2) * n * .5
    d.line((x, y, x1, y1), fill=c0 + (255,), width=w)
    d.line((x1, y1, x2, y2), fill=c1 + (255,), width=max(2, int(w * .7)))


def pine(r, flat=.62):
    im, d, S = sheet()
    shoots = []
    for i in range(86):
        t = r.uniform(0, 2 * math.pi)
        q = math.sqrt(r.uniform(0, 1)) * .335
        shoots.append((.5 + math.cos(t) * q, .56 + math.sin(t) * q * flat, i))
    # Those behind first, and lower ones first.
    shoots.sort(key=lambda s: s[2] * .006 - s[1] * .9)
    for k, (x, y, _) in enumerate(shoots):
        out = math.atan2(.60 - y, (x - .5) * 1.1)
        up = .5 * math.pi
        a = out * .55 + up * .45 + r.normal(0, .25)
        front = k / len(shoots)
        top = np.clip((.80 - y) / .55, 0, 1)
        b = (.34 + .42 * front + .38 * top) * r.uniform(.85, 1.15)
        warm = r.uniform(0, 1)
        base = mix((58, 82, 34), (92, 100, 40), warm)
        L = r.uniform(.045, .075)
        x0, y0 = x * S, y * S
        x1, y1 = x0 + math.cos(a) * L * S, y0 - math.sin(a) * L * S
        d.line((x0, y0, x1, y1), fill=shade((84, 62, 42), b) + (255,), width=10)
        n = 74
        for i in range(n):
            f = r.uniform(0, 1)
            side = r.choice((-1, 1))
            aa = a + side * (r.uniform(.12, 1.15) * (1 - .55 * f))
            ln = r.uniform(.055, .098) * S * (1 - .15 * f)
            c = shade(base, b * r.uniform(.70, 1.15))
            needle(d, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, aa, ln, 7, shade(c, .62), c, r.normal(0, .14))
    return im


def spray(r):
    """Cypress: upright feathers of tiny scales."""
    im, d, S = sheet()
    twigs = []
    for i in range(54):
        x = .5 + r.normal(0, .155)
        y = r.uniform(.46, .97)
        twigs.append((x, y, i))
    twigs.sort(key=lambda s: -s[1] + s[2] * .004)
    for k, (x, y, _) in enumerate(twigs):
        a = math.pi / 2 + (.5 - x) * -1.5 + r.normal(0, .16)
        L = r.uniform(.20, .36)
        front = k / len(twigs)
        b = .50 + .75 * front
        base = mix((50, 72, 38), (84, 98, 48), r.uniform(0, 1))
        for j in range(30):
            f = j / 30
            px, py = (x + math.cos(a) * L * f) * S, (y - math.sin(a) * L * f) * S
            for side in (-1, 1):
                aa = a + side * r.uniform(.35, .75)
                ln = (.070 * (1 - f) ** .7 + .018) * S * r.uniform(.8, 1.2)
                c = shade(base, b * r.uniform(.72, 1.2) * (.75 + .4 * f))
                needle(d, px, py, aa, ln, 15, shade(c, .66), c, -side * .25)
    return im


def bush(r):
    im, d, S = sheet()
    twigs = []
    for i in range(120):
        t, q = r.uniform(0, 2 * math.pi), math.sqrt(r.uniform(0, 1)) * .37
        twigs.append((.5 + math.cos(t) * q, .54 + math.sin(t) * q * .86, i))
    twigs.sort(key=lambda s: s[2] * .005 - s[1] * .8)
    for k, (x, y, _) in enumerate(twigs):
        a = math.atan2(.72 - y, x - .5) * .6 + math.pi / 2 * .4 + r.normal(0, .4)
        front, top = k / len(twigs), np.clip((.92 - y) / .8, 0, 1)
        b = .40 + .44 * front + .46 * top
        base = mix((70, 88, 48), (112, 116, 66), r.uniform(0, 1) ** 1.6)
        L = .085
        for j in range(9):
            f = j / 9
            px, py = (x + math.cos(a) * L * f) * S, (y - math.sin(a) * L * f) * S
            for side in (-1, 1):
                aa = a + side * r.uniform(.4, 1.1)
                ln = r.uniform(.030, .048) * S
                c = shade(base, b * r.uniform(.72, 1.22))
                ex, ey = px + math.cos(aa) * ln, py - math.sin(aa) * ln
                nx, ny = math.sin(aa) * ln * .24, math.cos(aa) * ln * .24
                mx, my = (px + ex) / 2, (py + ey) / 2
                d.polygon([(px, py), (mx + nx, my + ny), (ex, ey), (mx - nx, my - ny)], fill=c + (255,))
                d.line((px, py, ex, ey), fill=shade(c, .72) + (255,), width=3)
    return im


def blades(r, kind):
    """A quarter cell of grass standing on its lower edge."""
    S = CELL * SS // 2
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    n = {'green': 62, 'dry': 58, 'seed': 34, 'weed': 16}[kind]
    for i in range(n):
        front = i / n
        x = .5 + r.uniform(-1, 1) * .24
        h = r.uniform(.45, .93) if kind != 'weed' else r.uniform(.35, .7)
        lean = (x - .5) * r.uniform(.7, 2.4) + r.normal(0, .10)
        if kind == 'green':
            c = mix((84, 104, 42), (132, 134, 62), r.uniform(0, 1))
        elif kind == 'dry':
            c = mix((150, 130, 74), (186, 164, 106), r.uniform(0, 1))
        elif kind == 'seed':
            c = mix((128, 122, 62), (176, 152, 92), r.uniform(0, 1))
        else:
            c = mix((74, 98, 44), (104, 122, 56), r.uniform(0, 1))
        b = .55 + .5 * front
        w0 = r.uniform(.010, .017) * S * (1.4 if kind == 'green' else 1)
        pts = []
        for j in range(8):
            t = j / 7
            px = x + lean * t ** 1.7 * .5
            py = .995 - h * t * (1 - .16 * abs(lean) * t)
            pts.append((px * S, py * S))
        for j in range(7):
            t = j / 7
            w = max(2, w0 * (1 - t * .86))
            col = shade(c, b * (.42 + .72 * t))
            d.line((*pts[j], *pts[j + 1]), fill=col + (255,), width=int(w) + 1)
        if kind == 'seed':
            for q in range(26):
                t = r.uniform(.74, 1.0)
                k = min(6, int(t * 7))
                f = t * 7 - k
                px, py = pts[k][0] * (1 - f) + pts[k + 1][0] * f, pts[k][1] * (1 - f) + pts[k + 1][1] * f
                a = math.pi / 2 + r.choice((-1, 1)) * r.uniform(.2, .8)
                needle(d, px, py, a, .035 * S, 6, shade(c, b * .9), shade((206, 180, 120), b))
        if kind == 'weed':
            for q in range(12):
                t = r.uniform(.15, 1.0)
                k = min(6, int(t * 7))
                a = math.pi / 2 + r.choice((-1, 1)) * r.uniform(.5, 1.3)
                px, py = pts[k]
                ln = .075 * S * r.uniform(.7, 1.2)
                ex, ey = px + math.cos(a) * ln, py - math.sin(a) * ln
                nx, ny = math.sin(a) * ln * .22, math.cos(a) * ln * .22
                cc = shade(c, b * r.uniform(.7, 1.2))
                d.polygon([(px, py), ((px + ex) / 2 + nx, (py + ey) / 2 + ny), (ex, ey), ((px + ex) / 2 - nx, (py + ey) / 2 - ny)], fill=cc + (255,))
            if r.random() < .55:
                px, py = pts[-1]
                col = [(232, 214, 120), (226, 226, 220), (176, 142, 196)][i % 3]
                for q in range(9):
                    a = q / 9 * 6.283
                    d.ellipse((px + math.cos(a) * 14 - 9, py + math.sin(a) * 12 - 9, px + math.cos(a) * 14 + 9, py + math.sin(a) * 12 + 9), fill=shade(col, .9) + (255,))
                d.ellipse((px - 8, py - 8, px + 8, py + 8), fill=(176, 128, 48, 255))
    return im


def bleed(a):
    """Colour behind the holes, so that smaller mip levels do not get dark edges."""
    rgb, al = a[..., :3].astype(np.float32), a[..., 3].astype(np.float32) / 255
    out, w = rgb * al[..., None], al.copy()
    acc, wa = out.copy(), w.copy()
    for s in (2, 4, 8, 16, 32, 64):
        im = np.dstack([out, w[..., None] * 255])
        b = np.stack([ndimage.uniform_filter(im[..., i], s * 2 + 1) for i in range(4)], 2)
        k = wa < .02
        acc[k] = (b[..., :3] / np.maximum(b[..., 3:] / 255, 1e-4))[k]
        wa[k] = np.where(b[..., 3][k] > .5, 1, wa[k])
        acc[~k & (al < .999) & (wa == al)] = (out / np.maximum(w[..., None], 1e-4))[~k & (al < .999) & (wa == al)]
    acc[al > .02] = (out / np.maximum(w[..., None], 1e-4))[al > .02]
    return np.dstack([np.clip(acc, 0, 255), al * 255]).astype(np.uint8)


def atlas(path):
    r = np.random.default_rng(12)

    def small(im, n):
        # Premultiplied while shrinking, or holes darken the edges.
        a = np.asarray(im).astype(np.float32)
        a[..., :3] *= a[..., 3:] / 255
        k = a.shape[0] // n
        a = a.reshape(n, k, n, k, 4).mean((1, 3))
        a[..., :3] /= np.maximum(a[..., 3:] / 255, 1e-3)
        return np.clip(a, 0, 255).astype(np.uint8)
    out = np.zeros((CELL * 2, CELL * 2, 4), np.uint8)
    out[:CELL, :CELL] = small(pine(r), CELL)
    out[:CELL, CELL:] = small(spray(r), CELL)
    out[CELL:, :CELL] = small(bush(r), CELL)
    h = CELL // 2
    for i, k in enumerate(('green', 'dry', 'seed', 'weed')):
        y, x = CELL + h * (i // 2), CELL + h * (i % 2)
        out[y:y + h, x:x + h] = small(blades(r, k), h)
    out = bleed(out)
    Image.fromarray(out).save(path, quality=86, alpha_quality=92, method=5, exact=True)
    return out


# ------------------------------------------------------------------ shapes (y up, metres)
class Mesh:
    def __init__(self):
        self.p, self.n, self.u, self.c, self.i = [], [], [], [], []

    def add(self, p, n, u, c, i):
        base = sum(len(q) for q in self.p)
        self.p.append(np.asarray(p, np.float32))
        self.n.append(np.asarray(n, np.float32))
        self.u.append(np.asarray(u, np.float32))
        self.c.append(np.asarray(c, np.float32))
        self.i.append(np.asarray(i, np.uint32) + base)

    def out(self):
        n = np.concatenate(self.n)
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
        return {'position': np.concatenate(self.p), 'normal': n, 'uv': np.concatenate(self.u), 'color': np.concatenate(self.c), 'index': np.concatenate(self.i).ravel()}


def tube(m, path, radii, sides, sway=0.0, dark=1.0):
    path = np.asarray(path, float)
    k = len(path)
    t = np.gradient(path, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    ref = np.array([1.0, 0, 0]) if abs(t[0][1]) > .7 else np.array([0, 1.0, 0])
    P, N, U, C, I = [], [], [], [], []
    run = 0
    for j in range(k):
        a = np.cross(t[j], ref)
        a /= np.linalg.norm(a)
        b = np.cross(t[j], a)
        if j:
            run += np.linalg.norm(path[j] - path[j - 1])
        for s in range(sides + 1):
            q = 2 * math.pi * s / sides
            n = a * math.cos(q) + b * math.sin(q)
            P.append(path[j] + n * radii[j])
            N.append(n)
            U.append((s / sides * max(1, round(radii[0] * 6.28 / .8)), run / .8))
            C.append((dark, sway * (path[j][1] / 8) ** 2, 0))
    for j in range(k - 1):
        for s in range(sides):
            a = j * (sides + 1) + s
            I += [(a, a + 1, a + sides + 1), (a + 1, a + sides + 2, a + sides + 1)]
    m.add(P, N, U, C, I)


UV = {'pine': (0, 0, .5, .5), 'spray': (.5, 0, 1, .5), 'bush': (0, .5, .5, 1), 'green': (.5, .5, .75, .75), 'dry': (.75, .5, 1, .75),
      'seed': (.5, .75, .75, 1), 'weed': (.75, .75, 1, 1)}


def card(m, mid, right, up, cell, normal_from, sky, sway, beat, bow=.0):
    """A flat piece of leaves, bent once so that it does not vanish edge-on."""
    mid, right, up = (np.asarray(v, float) for v in (mid, right, up))
    u0, v0, u1, v1 = UV[cell]
    f = np.cross(right, up)
    f /= max(np.linalg.norm(f), 1e-6)
    P, N, U, C = [], [], [], []
    for j, y in enumerate((-1, 1)):
        for i, x in enumerate((-1, 0, 1)):
            p = mid + right * x + up * y + f * (bow * (0 if x == 0 else -1) * np.linalg.norm(right))
            P.append(p)
            N.append(np.asarray(normal_from(p)))
            U.append((u0 + (u1 - u0) * (x + 1) / 2, v1 - (v1 - v0) * (y + 1) / 2))
            C.append((sky(p), sway, beat))
    m.add(P, N, U, C, [(0, 1, 4), (0, 4, 3), (1, 2, 5), (1, 5, 4)])


def make_pine(seed, detail):
    r = np.random.default_rng(seed)
    wood, leaf = Mesh(), Mesh()
    H = 6.3
    sway = .12
    bx, bz = r.uniform(-.5, .5), r.uniform(-.5, .5)
    ts = np.linspace(0, 1, 8 if detail else 4)
    trunk = [(bx * math.sin(t * 2.2) * .8, H * t - .3, bz * math.sin(t * 2.6) * .8) for t in ts]
    rad = [.25 * (1 - .52 * t) + (.10 if t == 0 else 0) for t in ts]
    tube(wood, trunk, rad, 9 if detail else 5, sway)
    top = np.array(trunk[-1])
    centre = top + (0, .75, 0)
    tips = []
    n = 8 if detail else 4
    for i in range(n):
        a = 2 * math.pi * i / n + r.uniform(-.3, .3)
        reach = r.uniform(1.9, 3.0)
        s = top - (0, r.uniform(.2, 1.3), 0)
        e = np.array([top[0] + math.cos(a) * reach, H + r.uniform(.55, 1.25), top[2] + math.sin(a) * reach])
        mid = s * .45 + e * .55 + (0, -.28, 0)
        tube(wood, [s, mid, e], [.11, .075, .03], 5 if detail else 3, sway, .8)
        tips.append(e)
    # The crown: an umbrella of leaf clumps, denser at its rim.
    R, T = 3.55, 1.35
    if detail:
        spots = []
        for k in range(64):
            q = math.sqrt((k + .5) / 64)
            a = k * 2.39996 + r.uniform(-.2, .2)
            y = T * math.sqrt(max(0, 1 - (q * .93) ** 2)) * r.uniform(.62, 1.0)
            spots.append((q * R * .93 * math.cos(a), y, q * R * .93 * math.sin(a), r.uniform(.72, 1.05)))
        for k in range(16):
            a = k * 2 * math.pi / 16 + r.uniform(-.2, .2)
            q = r.uniform(.45, .95)
            spots.append((q * R * .9 * math.cos(a), -.05 + r.uniform(-.12, .12), q * R * .9 * math.sin(a), r.uniform(.7, .95)))
    else:
        spots = [(q * R * .72 * math.cos(a), y, q * R * .72 * math.sin(a), s) for q, a, y, s in
                 [(0, 0, 1.0, 1.75)] + [(1, i * 2 * math.pi / 7, .35, 1.75) for i in range(7)]]

    def nrm(p):
        d = (np.asarray(p) - centre) / (R, T * 1.05, R)
        return d + (0, .38, 0)

    def sky(p):
        d = (np.asarray(p) - centre) / (R, T, R)
        k = np.clip(np.linalg.norm(d), 0, 1.15) / 1.15
        return float(np.clip(.30 + .30 * np.clip(d[1] + .35, 0, 1) + .42 * k ** 2, 0, 1))
    for x, y, z, s in spots:
        c = centre + (x, y - .15, z)
        yaw = r.uniform(0, math.pi)
        beat = r.uniform(0, 1)
        # One nearly level piece seen from above and below, and two upright ones seen from the side.
        tilt = r.uniform(-.35, .35)
        f = np.array([math.cos(yaw), 0, math.sin(yaw)])
        g = np.array([-math.sin(yaw) * math.cos(tilt), math.sin(tilt), math.cos(yaw) * math.cos(tilt)])
        card(leaf, c, f * s, g * s, 'pine', nrm, sky, .55, beat)
        for q in (0, 1) if detail else (0,):
            a = yaw + .4 + q * math.pi / 2
            f = np.array([math.cos(a), r.uniform(-.12, .12), math.sin(a)])
            card(leaf, c + (0, .08, 0), f * s, np.array([0, .80 * s, 0]), 'pine', nrm, sky, .55, beat, .16)
    return wood, leaf


def make_cypress(seed, detail):
    r = np.random.default_rng(seed)
    wood, leaf = Mesh(), Mesh()
    H = 8.4
    tube(wood, [(0, -.3, 0), (0, .8, 0), (0, 2.2, 0)], [.17, .13, .08], 7 if detail else 4, .05)

    def width(y):
        t = y / H
        return .78 * math.sin(math.pi * min(1, .16 + t * .92)) ** .62 * (1 - .32 * t)

    def nrm(p):
        return (p[0], .22, p[2])

    def sky(p):
        return float(np.clip(.42 + .42 * math.hypot(p[0], p[2]) / .8 + .16 * p[1] / H, 0, 1))
    rows = 11 if detail else 5
    for j in range(rows):
        y = .55 + (H - 1.5) * j / (rows - 1)
        s = H / rows * 1.05
        n = (5 if detail else 3)
        w = width(y + s * .3)
        for i in range(n):
            a = 2 * math.pi * i / n + j * .7 + r.uniform(-.15, .15)
            f = np.array([-math.sin(a), 0, math.cos(a)])
            o = np.array([math.cos(a), 0, math.sin(a)])
            wide = max(.42, w * 1.02)
            card(leaf, o * w * .52 + (0, y + s * .42, 0), f * wide, np.array([0, s * .80, 0]) - o * .10, 'spray', nrm, sky, .20 * (y / H) ** 1.5 + .03, r.uniform(0, 1), .22)
        if detail:
            for q in (0, 1):
                a = j * 1.1 + q * math.pi / 2
                f = np.array([math.cos(a), 0, math.sin(a)])
                card(leaf, (0, y + s * .45, 0), f * w * 1.15, (0, s * .82, 0), 'spray', nrm, sky, .20 * (y / H) ** 1.5 + .03, r.uniform(0, 1))
    return wood, leaf


def make_bush(seed, detail):
    r = np.random.default_rng(seed)
    leaf = Mesh()
    R, T = .68, .62

    def nrm(p):
        return (p[0] / R, p[1] / T * .8 + .25, p[2] / R)

    def sky(p):
        return float(np.clip(.22 + .55 * p[1] / T * .8 + .25 * math.hypot(p[0], p[2]) / R, 0, 1))
    for k in range(13 if detail else 4):
        q = math.sqrt((k + .5) / (13 if detail else 4)) * .62
        a = k * 2.39996
        s = r.uniform(.40, .52) if detail else .72
        y = T * math.sqrt(max(.0, 1 - q * q)) * .52 + .06
        yaw = r.uniform(0, math.pi)
        c = np.array([q * R * math.cos(a), y, q * R * math.sin(a)])
        f = np.array([math.cos(yaw), 0, math.sin(yaw)])
        g = np.array([-math.sin(yaw) * .35, .92, math.cos(yaw) * .35])
        card(leaf, c, f * s, g * s, 'bush', nrm, sky, .16, r.uniform(0, 1), .15)
    return None, leaf


def make_stone(seed):
    r = np.random.default_rng(seed)
    m = Mesh()
    t = (1 + 5 ** .5) / 2
    v = np.array([(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)])
    v /= np.linalg.norm(v[0])
    f = np.array([(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9),
                  (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)])
    v = v * r.uniform(.62, 1.15, (12, 1)) * (1, .62, .82)
    P = v[f].reshape(-1, 3)
    n = np.cross(P[1::3] - P[0::3], P[2::3] - P[0::3])
    n = n / np.linalg.norm(n, axis=1, keepdims=True)
    soft = P / np.linalg.norm(P, axis=1, keepdims=True)
    N = np.repeat(n, 3, 0) * .7 + soft * .3
    k = np.clip(.55 + P[:, 1:2] * .6, .3, 1)
    m.add(P, N, P[:, [0, 2]] * .5 + .5, np.concatenate([k, k * 0, k * 0], 1), np.arange(60).reshape(-1, 3))
    return m


def main(tex, out, preview=None):
    im = atlas(f'{tex}/leaves_c.webp')
    if preview:
        bg = np.zeros((CELL * 2, CELL * 2, 3)) + (150, 158, 164)
        a = im[..., 3:] / 255
        Image.fromarray((im[..., :3] * a + bg * (1 - a)).astype(np.uint8)).save(preview, quality=88)
    o = gltf_out.Out()
    bark, leaves, stone = (o.material(n, rough=1, metal=0) for n in ('bark', 'leaves', 'stone'))
    total = {}
    for name, f, seeds in (('pine', make_pine, (3, 9)), ('cypress', make_cypress, (4,)), ('bush', make_bush, (5, 8))):
        for v, seed in enumerate(seeds):
            for lod in (0, 1):
                wood, leaf = f(seed, lod == 0)
                for part, m, mat in (('wood', wood, bark), ('leaf', leaf, leaves)):
                    if m is None:
                        continue
                    g = m.out()
                    key = f'{name}{v}_{lod}_{part}'
                    o.node(key, None, mesh=o.mesh(key, [o.prim(g, mat)]))
                    total[key] = len(g['index']) // 3
    for v in range(3):
        g = make_stone(20 + v).out()
        o.node(f'stone{v}', None, mesh=o.mesh(f'stone{v}', [o.prim(g, stone)]))
    o.save(f'{out}/plants.raw.glb')
    print(total, os.path.getsize(f'{out}/plants.raw.glb') // 1024, 'KB', os.path.getsize(f'{tex}/leaves_c.webp') // 1024, 'KB')


if __name__ == '__main__':
    main(*sys.argv[1:])
