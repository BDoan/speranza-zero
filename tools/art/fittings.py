"""One picture for everything furnish.py builds: patches of wood, cloth, porcelain and metal, and printed details.

    python -I fittings.py <fitout-assets package folder> <out folder>

Writes fittings_c (colour), fittings_n (normal), fittings_d (red: how much of it takes the paint colour of the
mesh, green: roughness, blue: metal) and fittings.json (pixel rectangles). Patches are light and grey, so the
paint colour decides what they are: brown wood, red velvet, brass, black lacquer.
"""
import base64
import io
import json
import math
import re
import struct
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage

from textures import mix, rgb, spec, step

N, Q = 1024, 2
FONT = '/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf'

# x, y, width, height, and for patches the pixels per metre.
RECTS = {
    'wood': (0, 0, 256, 512, 250), 'cloth': (256, 0, 256, 256, 330), 'leather': (512, 0, 128, 256, 260), 'marble': (640, 0, 128, 256, 200),
    'paint': (768, 0, 256, 256, 200), 'blanket': (256, 256, 256, 256, 128), 'enamel': (512, 256, 128, 128, 160), 'metal': (640, 256, 128, 128, 200),
    'mirror': (512, 384, 128, 128, 160), 'iron': (640, 384, 128, 128, 200), 'rug': (768, 256, 256, 176, 100), 'hazard': (768, 432, 256, 32, 160),
    'louvre': (768, 464, 256, 48, 160),
    'keys': (0, 512, 512, 48), 'digits': (0, 560, 320, 40), 'labels': (320, 560, 192, 40), 'gauge0': (0, 600, 64, 64), 'gauge1': (64, 600, 64, 64),
    'gauge2': (128, 600, 64, 64), 'gauge3': (192, 600, 64, 64), 'sticker0': (256, 600, 64, 64), 'sticker1': (320, 600, 64, 64),
    'sticker2': (384, 600, 64, 64), 'sticker3': (448, 600, 64, 64), 'page': (0, 664, 128, 96), 'news': (128, 664, 96, 96), 'plate24': (224, 664, 288, 48),
    'desk': (512, 512, 256, 128), 'mimic': (768, 512, 256, 192), 'rack': (512, 640, 128, 256), 'switches': (640, 640, 128, 256),
    'locker': (768, 704, 96, 256), 'screen0': (864, 704, 96, 72), 'screen1': (864, 776, 96, 72), 'badge': (864, 848, 96, 40), 'spines': (224, 712, 288, 48),
    'view0': (0, 768, 168, 120), 'view1': (168, 768, 168, 120), 'view2': (336, 768, 168, 120), 'volt': (864, 888, 64, 64),
}


def surface(pack, name):
    """Colour, normal and roughness of one of the pack's surfaces."""
    lib = json.load(open(f'{pack}/library.json'))['assets'][name]
    text = open(f"{pack}/{lib['files']['full']['path']}", encoding='latin1').read()
    b = base64.b64decode(re.fullmatch(r'export default "([A-Za-z0-9+/=]+)";?\s*', text).group(1))
    n = struct.unpack('<I', b[12:16])[0]
    j, bn = json.loads(b[20:20 + n]), b[28 + n:]
    m = j['materials'][0]

    def tex(t):
        t = j['textures'][t['index']]
        v = j['bufferViews'][j['images'][t.get('extensions', {}).get('EXT_texture_webp', {}).get('source', t.get('source'))]['bufferView']]
        o = v.get('byteOffset', 0)
        return np.asarray(Image.open(io.BytesIO(bn[o:o + v['byteLength']])).convert('RGB').resize((512, 512), Image.LANCZOS)) / 255
    p = m['pbrMetallicRoughness']
    return tex(p['baseColorTexture']), tex(m['normalTexture']), tex(p['metallicRoughnessTexture'])[..., 1]


class Sheet:
    """Colour, height and data, drawn together at twice the size."""

    def __init__(self):
        s = N * Q
        self.c = np.full((s, s, 3), .5)
        self.n = np.dstack([np.full((s, s), .5)] * 2 + [np.ones((s, s))])
        self.h = np.zeros((s, s))
        self.d = np.zeros((s, s, 3))
        self.d[..., 1] = .8

    def box(self, name):
        x, y, w, h = (v * Q for v in RECTS[name][:4])
        return np.s_[y:y + h, x:x + w], w, h

    def patch(self, name, color, normal=None, rough=.6, metal=0.0, paint=1.0, height=None):
        at, w, h = self.box(name)

        def fit(a):
            a = np.asarray(a, float)
            return a if a.ndim < 2 or a.shape[:2] == (h, w) else np.stack([ndimage.zoom(a[..., i], (h / a.shape[0], w / a.shape[1]), order=1) for i in range(a.shape[2])], 2) if a.ndim == 3 else ndimage.zoom(a, (h / a.shape[0], w / a.shape[1]), order=1)
        self.c[at] = fit(color)
        if normal is not None:
            self.n[at] = fit(normal)
        if height is not None:
            self.h[at] = fit(height)
        for i, v in enumerate((paint, rough, metal)):
            self.d[at + (i,)] = fit(v)

    def draw(self, name, base, rough=.6, metal=0.0, paint=0.0):
        return Draw(self, name, base, rough, metal, paint)

    def save(self, out):
        gx = (np.roll(self.h, -1, 1) - np.roll(self.h, 1, 1)) * .5
        gy = (np.roll(self.h, -1, 0) - np.roll(self.h, 1, 0)) * .5
        n = self.n * 2 - 1
        n = n / np.maximum(1e-4, n[..., 2:])
        n[..., 0] -= gx
        n[..., 1] += gy
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        im = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
        im(self.c).resize((N, N), Image.LANCZOS).save(f'{out}/fittings_c.webp', quality=84, method=6)
        im(n * .5 + .5).resize((N, N), Image.LANCZOS).save(f'{out}/fittings_n.webp', quality=82, method=6)
        im(self.d).resize((N // 2, N // 2), Image.LANCZOS).save(f'{out}/fittings_d.webp', quality=84, method=6)
        json.dump({k: list(v) for k, v in RECTS.items()}, open(f'{out}/fittings.json', 'w'))


class Draw:
    """Draws one printed detail. Coordinates are the rectangle's own pixels."""

    def __init__(self, sheet, name, base, rough, metal, paint):
        self.s, self.name = sheet, name
        _, self.w, self.h = sheet.box(name)
        z = (self.w, self.h)
        self.c = Image.new('RGB', z, base)
        self.z = Image.new('F', z, 0)
        self.a = [Image.new('F', z, v) for v in (paint, rough, metal)]

    def _all(self, f, color, z, rough, metal, paint):
        if color is not None:
            f(ImageDraw.Draw(self.c), color)
        for im, v in zip([self.z] + self.a, (z, paint, rough, metal)):
            if v is not None:
                f(ImageDraw.Draw(im), v)

    def rect(self, x, y, w, h, color=None, z=None, r=0, rough=None, metal=None, paint=None):
        q = [x * Q, y * Q, (x + w) * Q - 1, (y + h) * Q - 1]
        self._all(lambda d, v: d.rounded_rectangle(q, r * Q, fill=v) if r else d.rectangle(q, fill=v), color, z, rough, metal, paint)

    def disc(self, x, y, r, color=None, z=None, rough=None, metal=None, paint=None):
        q = [(x - r) * Q, (y - r) * Q, (x + r) * Q, (y + r) * Q]
        self._all(lambda d, v: d.ellipse(q, fill=v), color, z, rough, metal, paint)

    def line(self, pts, color=None, width=1.0, z=None, rough=None, metal=None):
        self._all(lambda d, v: d.line([(x * Q, y * Q) for x, y in pts], fill=v, width=max(1, round(width * Q)), joint='curve'), color, z, rough, metal, None)

    def text(self, x, y, s, size, color, anchor='mm', z=None):
        f = ImageFont.truetype(FONT, round(size * Q))
        self._all(lambda d, v: d.text((x * Q, y * Q), s, v, f, anchor), color, z, None, None, None)

    def paste(self, im, x, y, w, h):
        self.c.paste(im.resize((w * Q, h * Q), Image.LANCZOS), (x * Q, y * Q))

    def done(self, dirt=.25, seed=0, blur=.6, tone='#4a3a28'):
        c = np.asarray(self.c) / 255
        g = spec(900 + seed, 1.9, 2, n=512)[:self.h, :self.w] if max(self.w, self.h) <= 512 else ndimage.zoom(spec(900 + seed, 1.9, 2, n=512), 2, order=1)[:self.h, :self.w]
        c = mix(c, rgb(tone), step(g, .45, .95) * dirt)
        z = ndimage.gaussian_filter(np.asarray(self.z), blur)
        p, r, m = (np.asarray(a) for a in self.a)
        self.s.patch(self.name, c, rough=np.clip(r + step(g, .5, .95) * dirt * .3, 0, 1), metal=m, paint=p, height=z)


def grey(c, mean=.82, keep=.35):
    """Takes the colour out of a surface and makes it light, so paint can colour it. keep: how much hue stays."""
    m = c.reshape(-1, 3).mean(0)
    a = c / m
    g = a.mean(2, keepdims=True)
    return np.clip((g * (1 - keep) + a * keep) * mean, 0, 1)


def patches(s, pack):
    c, n, r = surface(pack, 'wall.walnut')
    two = lambda a: np.concatenate([a, a[::-1] if a.ndim == 2 else a], 0)
    c2 = grey(c, .80, .5) ** 1.25 * 1.06
    s.patch('wood', two(c2)[:1024, :512], two(n)[:1024, :512], np.clip(two(r) * .55 + .08, .2, .8))
    c, n, r = surface(pack, 'fabric.linen')
    fold = spec(41, 2.6, 1, n=512)
    s.patch('cloth', grey(c, .84, .1) * (.86 + .22 * fold)[..., None], n, .92, height=spec(43, 2.8, 1, n=512) * 9)
    c, n, r = surface(pack, 'fabric.leather')
    w = spec(44, 1.8, 2, n=512)
    s.patch('leather', (grey(c, .80, .3) * (.80 + .3 * w)[..., None])[:, :256], n[:, :256], (.42 + .25 * w)[:, :256])
    # Marble: soft grey clouds with thin dark veins.
    a = spec(50, 2.4, 1, n=512)
    v = np.minimum(np.abs(spec(51, 2.7, 1, n=512) - .5), np.abs(spec(52, 2.5, 2, n=512) - .47) * 1.6)
    m = mix(np.broadcast_to(rgb('#e9e5dc'), (512, 512, 3)), rgb('#b9b4aa'), a * .55)
    m = mix(m, rgb('#6b675f'), (1 - step(v, .0, .020)) * .75)
    s.patch('marble', m[:, :256], None, .20 + .10 * a[:, :256], paint=.6)
    # Machine paint, a little scratched, with dirt running down.
    dirt = step(spec(61, 1.8, 1, aspect=(1, 9), n=512), .52, .98)
    scr = 1 - step(np.abs(spec(62, 2.3, 3, aspect=(7, 1), n=512) - .5), 0, .005)
    chip = step(spec(63, 1.3, 9, n=512), .86, .90)
    p = np.full((512, 512, 3), .86) * (.90 + .14 * spec(64, 2, 1, n=512))[..., None]
    p = mix(mix(mix(p, rgb('#6a5a45'), dirt * .55), rgb('#75706a'), scr * .5), rgb('#5a3a26'), chip * .9)
    s.patch('paint', p, None, .46 + dirt * .28 + chip * .3, .0, np.clip(1 - chip - scr * .4, 0, 1), height=-chip * 1.2 + spec(65, 1.2, 20, n=512) * .5)
    # Porcelain and enamel: glossy, yellowed in places.
    e = spec(70, 2.2, 1, n=256)
    s.patch('enamel', mix(np.full((256, 256, 3), .93), rgb('#c9b48c'), step(e, .55, 1) * .35), None, .14 + .22 * step(e, .5, 1))
    k = spec(72, 1.9, 2, n=256)
    s.patch('metal', np.full((256, 256, 3), .90) * (.90 + .12 * k)[..., None], None, .24 + .30 * step(k, .45, 1), 1.0)
    q = spec(74, 1.7, 2, n=256)
    y, x = np.mgrid[0:256, 0:256] / 255
    edge = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y))
    t = np.clip(step(q * .6 + (1 - step(edge, 0, .20)) * .55, .62, .92), 0, 1)
    s.patch('mirror', mix(np.full((256, 256, 3), .88), rgb('#3a3026'), t), None, .05 + .6 * t, 1 - t * .8, 0.0)
    i = spec(76, 1.3, 6, n=256)
    s.patch('iron', np.full((256, 256, 3), .62) * (.78 + .36 * i)[..., None], None, .52 + .22 * i, .55, 1.0, height=spec(77, .8, 24, n=256) * 1.6)
    # Woven blanket: bands of small diamonds on a ground that takes the paint colour.
    y, x = np.mgrid[0:512, 0:512]
    band = (y // 8) % 32
    zig = np.abs((x // 4) % 16 - 8)
    g = np.full((512, 512, 3), .84)
    white = ((band == 2) | (band == 29) | ((band >= 6) & (band <= 25) & (np.abs(np.abs(band - 15.5) - zig * 1.2) < 1.3)))
    dark = ((band == 4) | (band == 27) | ((band >= 10) & (band <= 21) & (np.abs(np.abs(band - 15.5) - (8 - zig) * .8) < .9)))
    g[white], g[dark] = rgb('#e8dcc2'), rgb('#33302e')
    weave = .90 + .10 * ((x // 2 + y // 2) % 2)
    s.patch('blanket', g * weave[..., None] * (.86 + .2 * spec(78, 2.2, 1, n=512))[..., None], None, .95, 0, (~(white | dark)).astype(float), height=((x // 2 + y // 2) % 2) * .8 + spec(79, 2.6, 1, n=512) * 6)
    # A worn carpet with a border.
    h, w = 352, 512
    y, x = np.mgrid[0:h, 0:w]
    b = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y))
    r = np.broadcast_to(rgb('#8c3626'), (h, w, 3)).copy()
    cx, cy = np.abs(x - w / 2), np.abs(y - h / 2)
    med = cx / 190 + cy / 118
    for lo, hi, col in ((.0, .22, '#d8b26a'), (.22, .34, '#2d3b3d'), (.62, .70, '#d8b26a'), (.70, .76, '#2d3b3d'), (.92, .95, '#e6d3a8')):
        r[(med >= lo) & (med < hi)] = rgb(col)
    dots = ((x // 14 + y // 14) % 2 == 0) & ((x % 14 - 7) ** 2 + (y % 14 - 7) ** 2 < 9) & (med > .36) & (med < .60)
    r[dots] = rgb('#d8b26a')
    for lo, hi, col in ((0, 8, '#2d3b3d'), (8, 12, '#d8b26a'), (12, 38, '#38605e'), (38, 42, '#d8b26a'), (42, 47, '#2d3b3d')):
        r[(b >= lo) & (b < hi)] = rgb(col)
    f = (b >= 17) & (b < 33) & (((np.where(np.minimum(y, h - 1 - y) == b, x, y) // 12) % 2) == 0) & (np.abs(b - 25) < 5)
    r[f] = rgb('#d9a45e')
    old = spec(80, 1.9, 2, n=512)[:h, :w]
    r = mix(r * (.80 + .24 * spec(81, .7, 60, n=512)[:h, :w])[..., None], rgb('#7d6a52'), step(old, .5, 1) * .55)
    s.patch('rug', r, None, .97, 0, 0.0, height=spec(82, .5, 80, n=512)[:h, :w] * 1.4)
    d = s.draw('hazard', '#d9a92e', .55)
    for i in range(-2, 18):
        d._all(lambda g, v, i=i: g.polygon([(i * 32 * Q, 64 * Q), ((i * 32 + 16) * Q, 64 * Q), ((i * 32 + 48) * Q, 0), ((i * 32 + 32) * Q, 0)], fill=v), '#25221f', None, None, None, None)
    d.done(.5, 1)
    d = s.draw('louvre', '#dcdad4', .5, 0, 1)
    for i in range(6):
        d.rect(3, 3 + i * 7.4, 250, 4.2, '#4a4946', -3)
        d.rect(3, 6.4 + i * 7.4, 250, 1.6, '#f4f2ec', 2.5)
    d.done(.4, 2, 1.0)


def details(s, pack):
    # Piano: 52 white keys, black ones in twos and threes, a few missing.
    d = s.draw('keys', '#14110f', .3)
    r = np.random.default_rng(3)
    for i in range(52):
        gone = i in (9, 10, 33, 47)
        d.rect(i * 512 / 52 + .5, 1, 512 / 52 - 1.1, 46, '#5a4a38' if gone else ['#efe6d0', '#e9dfc6', '#e2d6ba'][int(r.integers(3))], -3 if gone else 2, .8, rough=.7 if gone else .22)
    for i in range(51):
        if (i + 5) % 7 in (0, 1, 3, 4, 5) and i not in (21, 40):
            d.rect((i + 1) * 512 / 52 - 2.9, 0, 5.8, 30, '#171412', 7, .8, rough=.25)
    d.done(.35, 3, .8)
    d = s.draw('digits', '#ffffff', .35, .9, 1)
    for i in range(10):
        d.text(i * 32 + 16, 21, str(i), 34, '#1c1a18', z=-2)
    d.done(.2, 4)
    d = s.draw('labels', '#e8dcc0', .7)
    for i, (a, b, t) in enumerate((('#f0e4c8', '#8c2f22', 'ENZIAN'), ('#2f4b3c', '#d8b26a', 'KRÄUTER'), ('#f2ead6', '#2d3b5a', 'CRESTA'), ('#8c2f22', '#f0e4c8', 'KIRSCH'), ('#e6d09a', '#3a2a1c', 'RUM'), ('#ddd6c6', '#4a4a4a', 'GIN'))):
        d.rect(i * 32, 0, 32, 40, a)
        d.rect(i * 32 + 2, 2, 28, 36, None)
        d.line([(i * 32 + 3, 4), (i * 32 + 29, 4)], b, 1.4)
        d.line([(i * 32 + 3, 35), (i * 32 + 29, 35)], b, 1.4)
        d.disc(i * 32 + 16, 14, 6.5, b)
        d.disc(i * 32 + 16, 14, 4.2, a)
        d.text(i * 32 + 16, 27, t, 6.4, b)
    d.done(.45, 5)
    for i, (t, lo, hi, val) in enumerate((('bar', 0, 16, .62), ('m³/s', 0, 80, .08), ('°C', 0, 120, .83), ('MW', 0, 24, .02))):
        d = s.draw(f'gauge{i}', '#1d1c1a', .3, .5)
        d.disc(32, 32, 30, '#efe8d6', -3, .25, 0)
        for k in range(21):
            a = math.radians(225 - 270 * k / 20)
            q = 21 if k % 5 == 0 else 24
            d.line([(32 + math.cos(a) * q, 32 - math.sin(a) * q), (32 + math.cos(a) * 27, 32 - math.sin(a) * 27)], '#b8321e' if k > 15 else '#1d1c1a', 1.6 if k % 5 == 0 else .9)
        for k in range(5):
            a = math.radians(225 - 270 * k / 4)
            d.text(32 + math.cos(a) * 15.5, 32 - math.sin(a) * 15.5, str(round(lo + (hi - lo) * k / 4)), 6.5, '#1d1c1a')
        d.text(32, 44, t, 7, '#5a5148')
        a = math.radians(225 - 270 * val)
        d.line([(32 - math.cos(a) * 6, 32 + math.sin(a) * 6), (32 + math.cos(a) * 23, 32 - math.sin(a) * 23)], '#b8321e', 1.8, 1.5)
        d.disc(32, 32, 3.4, '#1d1c1a', 2)
        d.done(.4, 6 + i)
    d = s.draw('sticker0', '#c8452c', .7)
    d.disc(32, 32, 30, '#f0e4c8')
    d.disc(32, 32, 27, '#2f6a6c')
    d._all(lambda g, v: g.polygon([(q * Q, u * Q) for q, u in ((8, 44), (24, 20), (32, 31), (42, 16), (56, 44))], fill=v), '#f0e4c8', None, None, None, None)
    d.rect(4, 42, 56, 11, '#c8452c')
    d.text(32, 48, 'CRESTA', 9.5, '#f0e4c8')
    d.done(.4, 10)
    d = s.draw('sticker1', '#e0a030', .7)
    d.rect(3, 3, 58, 58, '#f3e6c4')
    d.rect(6, 6, 52, 30, '#7fb0b8')
    d.rect(6, 28, 52, 9, '#8c8674')
    for i in range(5):
        d.rect(9 + i * 10, 24, 5, 13, '#a49c86')
    d.text(32, 47, 'STILLWATER', 8.6, '#8c2f22')
    d.text(32, 55, 'DAM TOUR', 6.4, '#3a2a1c')
    d.done(.4, 11)
    d = s.draw('sticker2', '#22344a', .7)
    d.rect(3, 3, 58, 58, '#e9dfc6')
    d.text(32, 17, 'GRAND', 12, '#22344a')
    d.text(32, 31, 'HOTEL', 14, '#8c2f22')
    d.rect(8, 41, 48, 1.6, '#22344a')
    d.text(32, 51, 'ROOM 214', 8.4, '#22344a')
    d.done(.45, 12)
    d = s.draw('sticker3', '#e8dcc0', .7)
    d.disc(32, 32, 29, '#6f8a68')
    d.disc(32, 32, 24, '#e8dcc0')
    for i in range(8):
        a = i * math.pi / 4
        d.disc(32 + 13 * math.cos(a), 32 + 13 * math.sin(a), 6.5, '#ece7dc')
        d.line([(32, 32), (32 + 19 * math.cos(a), 32 + 19 * math.sin(a))], '#c9c1ad', 1.2)
    d.disc(32, 32, 7, '#d8a838')
    d.done(.35, 13)
    d = s.draw('page', '#ece2c8', .9)
    d.rect(63, 0, 2, 96, '#8a7a5c', -3)
    for side in (0, 65):
        for i in range(13):
            d.line([(side + 5, 12 + i * 6.3), (side + 58, 12 + i * 6.3)], '#a9b4b8', .5)
            if i < 9 or side == 0:
                q = np.cumsum(np.r_[side + 7, r.uniform(2, 5, 9)])
                d.line([(a, 10.6 + i * 6.3 + r.uniform(-1.5, 1.2)) for a in q], '#2d3b5a', .9)
        d.line([(side + 42, 6), (side + 42, 92)], '#b8604a', .6)
    d.done(.4, 14)
    d = s.draw('news', '#d9cfb6', .95)
    d.text(48, 9, 'DER GRAT', 13, '#26221e')
    d.rect(5, 17, 86, 1, '#26221e')
    d.text(48, 25, 'LIFTS STOP AT NOON', 8.4, '#26221e')
    d.rect(5, 32, 40, 28, '#7d786c')
    d.rect(5, 48, 40, 12, '#57534a')
    for i in range(12):
        for x in (50, 72):
            d.rect(x, 33 + i * 5, r.uniform(14, 19), 1.4, '#6b6558')
        if i > 5:
            for x in (5, 27):
                d.rect(x, 33 + i * 5, r.uniform(14, 19), 1.4, '#6b6558')
    d.done(.4, 15)
    d = s.draw('plate24', '#ffffff', .5, 0, 1)
    d.text(144, 25, 'CRESTA   24 t', 40, '#211e1b')
    d.done(.45, 16)
    d = s.draw('spines', '#241d17', .7)
    x = 0
    while x < 288:
        w = float(r.uniform(6, 13))
        h = float(r.uniform(36, 47))
        col = ['#7a2f24', '#2f4b3c', '#2d3b5a', '#8a6a3a', '#5a3a28', '#c9b88e', '#6b6f5a', '#3c3632'][int(r.integers(8))]
        if r.random() > .06:
            d.rect(x, 48 - h, w - .8, h, col, 3)
            d.rect(x, 48 - h + 5, w - .8, 1.6, '#d8b26a')
            d.rect(x + 1.5, 48 - h + 12, w - 3.6, 9, '#d9cba4' if r.random() > .5 else None)
            d.rect(x, 43, w - .8, 1.2, '#d8b26a')
        x += w
    d.done(.4, 17, .8)
    # The control desk's top: buttons, key switches, meters and label strips.
    d = s.draw('desk', '#8f9a94', .45, .2)
    for i in range(4):
        x = 4 + i * 63
        d.rect(x, 4, 59, 120, '#a3ada6', 2, 2)
        d.rect(x + 3, 7, 53, 7, '#1f2322', 2.5)
        d.text(x + 29, 10.6, ['TURBINE 1', 'TURBINE 2', 'SPILL GATES', 'HALL POWER'][i], 6.2, '#e8dcc0')
        for k in range(2):
            d.rect(x + 5 + k * 26, 18, 23, 21, '#1d1c1a', 3, 2)
            d.rect(x + 7 + k * 26, 20, 19, 13, '#efe8d6', 1)
            d.line([(x + 16.5 + k * 26, 33), (x + 11 + k * 26 + r.uniform(0, 11), 22)], '#b8321e', 1)
        for v in range(4):
            for u in range(5):
                lit = r.random()
                d.disc(x + 8 + u * 10.6, 49 + v * 11.5, 4.1, '#2b2d2c', 3)
                d.disc(x + 8 + u * 10.6, 49 + v * 11.5, 3.0, '#c8452c' if lit > .82 else '#4f9a5c' if lit > .62 else '#d8a838' if lit > .5 else '#cfc8b8', 5)
        for u in range(3):
            d.disc(x + 12 + u * 18, 104, 6.2, '#1d1c1a', 4)
            d.rect(x + 11 + u * 18, 98.5, 2.4, 11, '#d9d4c6', 7)
            d.rect(x + 5 + u * 18, 114, 14, 5, '#e8dcc0', 1)
    d.done(.4, 18, .9)
    # Mimic board: how the water runs through the dam, in lines and lamps.
    d = s.draw('mimic', '#46605c', .6)
    d.rect(3, 3, 250, 186, '#3d5652', -1, 2)
    d.text(128, 12, 'STILLWATER  POWER  STATION', 9.5, '#e8dcc0')
    d.rect(8, 24, 240, 15, '#4f8fa8', 1.5)
    d.text(30, 31.5, 'LAKE', 8, '#e8f0f0')
    for i in range(4):
        x = 34 + i * 60
        col = '#7fc0d8' if i != 2 else '#c8452c'
        d.line([(x, 39), (x, 62)], col, 3, 2)
        d._all(lambda g, v, x=x: g.polygon([((x - 6) * Q, 62 * Q), ((x + 6) * Q, 62 * Q), ((x - 6) * Q, 74 * Q), ((x + 6) * Q, 74 * Q)], fill=v), '#e8dcc0', 2, None, None, None)
        d.line([(x, 74), (x, 92)], col, 3, 2)
        d.disc(x, 104, 13, '#e8dcc0', 2)
        d.disc(x, 104, 10.5, '#46605c', 2)
        d.text(x, 104.5, f'T{i + 1}', 10, '#e8dcc0')
        d.line([(x, 117), (x, 134)], '#d8a838', 2, 2)
        d.disc(x + 18, 92, 3.4, '#4f9a5c' if i != 2 else '#c8452c', 3)
        d.disc(x + 18, 104, 3.4, '#5a4a30' if i != 1 else '#e0b040', 3)
        d.rect(x - 14, 134, 28, 12, '#1d1c1a', 1)
        d.text(x, 140, ['5.8', '0.0', '---', '6.1'][i], 9, '#e0a040')
    d.line([(14, 156), (242, 156)], '#d8a838', 2.5, 2)
    for i in range(4):
        d.line([(34 + i * 60, 146), (34 + i * 60, 156)], '#d8a838', 2, 2)
    for i in range(7):
        d.rect(12 + i * 34, 164, 28, 9, '#1d1c1a', 1)
        d.disc(26 + i * 34, 181, 3.6, ['#c8452c', '#cfc8b8', '#4f9a5c'][int(r.integers(3))], 3)
    d.done(.45, 19, .9)
    # Rack of computers.
    d = s.draw('rack', '#26292a', .5, .3)
    y = 4
    while y < 246:
        h = [10, 10, 20, 30][int(r.integers(4))]
        h = min(h, 250 - y)
        kind = int(r.integers(4))
        d.rect(6, y, 116, h - 1.5, ['#3a3f41', '#2f3335', '#4a4f50', '#34393b'][kind], 3, 1)
        if kind in (0, 3) and h > 9:
            for u in range(6):
                d.rect(10 + u * 13, y + 2, 11, h - 5.5, '#1c1f20', 1)
                d.rect(11 + u * 13, y + h - 5.5, 2.2, 1.4, '#6fd08a' if r.random() > .4 else '#1c1f20')
        else:
            for u in range(18):
                d.rect(10 + u * 4, y + 2, 2, h - 5.5, '#141617', 0)
        for u in range(3):
            d.rect(97 + u * 6, y + 3, 3, 2, ['#6fd08a', '#e0a040', '#3c4244'][int(r.integers(3))])
        d.disc(8, y + h / 2 - .7, 1.1, '#a8aaa8', 1)
        d.disc(120, y + h / 2 - .7, 1.1, '#a8aaa8', 1)
        y += h
    d.done(.25, 20, .8)
    # Doors of an electrical cabinet.
    d = s.draw('switches', '#d6d4cc', .5, .1, 1)
    d.rect(3, 3, 122, 250, None, 2, 1)
    d.rect(63, 3, 1.6, 250, '#4a4946', -3)
    for x in (10, 73):
        for i in range(5):
            d.rect(x, 16 + i * 5, 45, 2.4, '#4a4946', -2)
            d.rect(x, 226 + i * 5, 45, 2.4, '#4a4946', -2)
        d.rect(x + 6, 56, 33, 24, '#1d1c1a', 3, 1.5, paint=0)
        d.rect(x + 8, 58, 29, 16, '#efe8d6', 1, paint=0, rough=.2)
        d.line([(x + 22, 74), (x + 14, 62)], '#b8321e', 1)
        for i, col in enumerate(('#c8452c', '#4f9a5c', '#e0b040')):
            d.disc(x + 11 + i * 11.5, 92, 4.2, '#2b2d2c', 3, paint=0)
            d.disc(x + 11 + i * 11.5, 92, 3, col, 5, paint=0)
    d.rect(55, 118, 6, 30, '#26292a', 6, 2, paint=0)
    d.rect(67, 118, 6, 30, '#26292a', 6, 2, paint=0)
    d._all(lambda g, v: g.polygon([(q * Q, u * Q) for q, u in ((32, 160), (46, 184), (18, 184))], fill=v), '#e0b030', 1, .6, 0, 0)
    d._all(lambda g, v: g.polygon([(q * Q, u * Q) for q, u in ((33, 166), (28, 176), (32, 176), (30, 182), (36, 173), (32, 173))], fill=v), '#1d1c1a', None, None, None, None)
    d.rect(82, 164, 30, 18, '#e8dcc0', 1, 1, paint=0)
    d.text(97, 170, '+ E 07', 7, '#1d1c1a')
    d.text(97, 178, '400 V', 6.4, '#8c2f22')
    d.done(.45, 21, .9)
    d = s.draw('locker', '#dcdad4', .5, .1, 1)
    d.rect(2, 2, 92, 252, None, 2, 1)
    for y in (16, 214):
        for i in range(5):
            d.rect(20, y + i * 6, 56, 2.8, '#403f3c', -3)
    d.rect(70, 118, 13, 30, '#8a8780', 2, 2, rough=.35, metal=.8, paint=0)
    d.disc(76.5, 127, 3.4, '#26292a', 4, paint=0)
    d.rect(74, 135, 5, 9, '#26292a', 6, 2, paint=0)
    d.rect(26, 60, 34, 14, '#e8dcc0', 1, paint=0)
    d.text(43, 67.4, 'LIFTER', 8, '#3a2a1c')
    d.done(.5, 22, .9)
    d = s.draw('screen0', '#10201a', .12)
    for i in range(9):
        d.rect(8, 8 + i * 6.6, float(r.uniform(20, 78)), 2.6, '#58c088')
    d.done(.1, 23)
    d = s.draw('screen1', '#101a20', .12)
    for i in range(5):
        d.line([(8, 12 + i * 12), (88, 12 + i * 12)], '#28444c', .6)
    d.line([(8 + i * 8, 44 + 16 * math.sin(i * .9) * (1 if i < 7 else .1)) for i in range(11)], '#e0a040', 1.8)
    d.done(.1, 24)
    d = s.draw('badge', '#d8d4c8', .25, 1.0)
    d.rect(2, 2, 92, 36, '#c8c4b8', 2, 6)
    d.text(48, 20, 'Alpina', 24, '#7a2f24', z=5)
    d.done(.2, 25, .8)
    d = s.draw('volt', '#e0b030', .6)
    d._all(lambda g, v: g.polygon([(q * Q, u * Q) for q, u in ((36, 8), (18, 36), (31, 36), (26, 56), (47, 27), (34, 27))], fill=v), '#1d1c1a', None, None, None, None)
    d.done(.4, 26)
    # Pictures for the walls: the valley long ago.
    for i in range(3):
        d = s.draw(f'view{i}', '#000000', .55)
        d.c.paste(view(i, d.w, d.h))
        d.done(.35, 30 + i, tone='#5a4426')


def view(kind, w, h):
    """A small landscape in oil: mountains, water and what people were proud of."""
    y, x = np.mgrid[0:h, 0:w] / [[[h]], [[w]]]
    r = np.random.default_rng(60 + kind)
    sky = {0: ('#e8c890', '#8fb0b8'), 1: ('#d8a070', '#5a6a86'), 2: ('#e4dcc0', '#7fa0a8')}[kind]
    a = mix(np.broadcast_to(rgb(sky[0]), (h, w, 3)), rgb(sky[1]), np.clip(1 - y * 2.0, 0, 1))
    for i, (base, amp, col) in enumerate(((.46, .30, '#a8b0b0'), (.56, .20, '#78877f'), (.66, .10, '#5a6a4e'))):
        ph = r.uniform(0, 9, 5)
        ridge = base - amp * np.abs(sum(np.sin(x[0] * f * 6.283 + p) / (k + 1.4) for k, (f, p) in enumerate(zip((.9, 2.1, 4.3, 8.7, 17), ph)))) * .55
        m = y > ridge[None]
        c = mix(np.broadcast_to(rgb(col), (h, w, 3)), rgb('#f0ece0'), (np.clip(1 - (y - ridge[None]) * 9, 0, 1) * (i == 0) * .9))
        a = np.where(m[..., None], c * (1 - .25 * np.clip((y - ridge[None]) * 2, 0, 1))[..., None], a)
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    P = lambda *q: [(u * w, v * h) for u, v in q]
    if kind == 0:   # the dam
        d.polygon(P((.12, .60), (.88, .60), (.80, .92), (.20, .92)), fill='#c9bfa6')
        for i in range(9):
            d.line(P((.16 + i * .085, .60), (.22 + i * .07, .92)), fill='#a59a80', width=2)
        d.rectangle(P((.10, .57), (.90, .61)), fill='#ddd2b6')
        d.rectangle(P((.42, .62), (.58, .90)), fill='#e8efec')
        d.rectangle(P((0, .92), (1, 1)), fill='#6d8f94')
    elif kind == 1:   # the lift
        d.line(P((0, .22), (1, .46)), fill='#2b2a28', width=3)
        d.rectangle(P((.40, .43), (.58, .68)), fill='#b8482c')
        d.rectangle(P((.42, .47), (.56, .56)), fill='#e8dcc0')
        d.line(P((.49, .33), (.49, .43)), fill='#2b2a28', width=4)
        d.polygon(P((0, .86), (.35, .78), (1, .90), (1, 1), (0, 1)), fill='#43523a')
    else:   # the hotel
        d.rectangle(P((.30, .34), (.72, .82)), fill='#e0c08a')
        d.polygon(P((.27, .35), (.34, .22), (.68, .22), (.75, .35)), fill='#8c4a34')
        for i in range(6):
            for k in range(5):
                d.rectangle(P((.335 + i * .064, .39 + k * .083), (.365 + i * .064, .44 + k * .083)), fill='#3f4a48')
        d.polygon(P((0, .80), (1, .78), (1, 1), (0, 1)), fill='#6f7f52')
    im = im.filter(ImageFilter.GaussianBlur(1.0)).filter(ImageFilter.ModeFilter(5))
    return im


if __name__ == '__main__':
    pack, out = sys.argv[1:3]
    s = Sheet()
    patches(s, pack)
    details(s, pack)
    s.save(out)
