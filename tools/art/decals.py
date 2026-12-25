"""Painted signs, road marks, stains and posters: one atlas with alpha.

    python -I decals.py <out folder>     writes decals_c.webp and decals.json (pixel rectangles)
"""
import json
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 2048, 1024
FONT = '/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf'
CREAM, ORANGE, INK, YELLOW = (236, 228, 208), (226, 112, 38), (28, 26, 24), (232, 178, 42)


def field(w, h, seed, beta=1.8, lo=1, aspect=(1, 1)):
    r = np.random.default_rng(seed)
    fy, fx = np.fft.fftfreq(h, 1 / h)[:, None] * aspect[1] * 512 / h, np.fft.fftfreq(w, 1 / w)[None] * aspect[0] * 512 / w
    f = np.hypot(fx, fy)
    a = np.fft.ifft2(np.where(f >= lo, 1 / np.maximum(f, .5) ** (beta / 2 + .5), 0) * np.exp(2j * np.pi * r.random((h, w)))).real
    p, q = np.percentile(a, [1, 99])
    return np.clip((a - p) / (q - p), 0, 1)


def step(v, a, b):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Atlas:
    def __init__(self):
        self.im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        self.at = {}
        self.x = self.y = self.row = 0

    def put(self, name, im, wear=.35, seed=None):
        w, h = im.size
        if self.x + w > W:
            self.x, self.y, self.row = 0, self.y + self.row + 6, 0
        a = np.asarray(im).copy()
        if wear:
            s = seed or len(self.at) * 7 + 3
            n = field(w, h, s, 1.5, 3) * .6 + field(w, h, s + 1, .7, 24) * .4
            n = np.argsort(np.argsort(n.ravel())).reshape(h, w) / (w * h)
            a[..., 3] = (a[..., 3] * step(n, wear * .8, wear * 1.25 + .02)).astype(np.uint8)
            a[..., :3] = (a[..., :3] * (.82 + .24 * field(w, h, s + 2, 2, 2))[..., None]).clip(0, 255).astype(np.uint8)
        self.im.paste(Image.fromarray(a), (self.x, self.y))
        self.at[name] = [self.x, self.y, w, h]
        self.x += w + 6
        self.row = max(self.row, h)
        assert self.y + h <= H, name


def text(t, size, color, stencil=False, pad=8, spacing=0):
    f = ImageFont.truetype(FONT, size)
    if spacing:
        w = sum(f.getlength(c) + spacing for c in t)
        im = Image.new('RGBA', (int(w) + pad * 2, int(size * .80) + pad * 2), (*color, 0))
        d, x = ImageDraw.Draw(im), pad
        for c in t:
            d.text((x, pad - size * .22), c, font=f, fill=(*color, 255))
            x += f.getlength(c) + spacing
    else:
        b = f.getbbox(t)
        im = Image.new('RGBA', (b[2] - b[0] + pad * 2, b[3] - b[1] + pad * 2), (*color, 0))
        ImageDraw.Draw(im).text((pad - b[0], pad - b[1]), t, font=f, fill=(*color, 255))
    if stencil:
        a = np.asarray(im).copy()
        x = 0
        for i in range(int(im.width / (size * .62)) + 1):
            c = int(pad + (i + .5) * size * .655)
            a[:, max(0, c - max(2, size // 34)):c + max(2, size // 34), 3] = 0
        im = Image.fromarray(a)
    return im


def stripes(w, h, a=YELLOW, b=INK, p=64):
    y, x = np.mgrid[0:h, 0:w]
    m = ((x + y) // (p // 2)) % 2 == 0
    c = np.where(m[..., None], a, b).astype(np.uint8)
    return Image.fromarray(np.dstack([c, np.full((h, w), 255, np.uint8)]))


def sign(lines, w, h, base, ink, icon=None):
    im = Image.new('RGBA', (w, h), (*base, 255))
    d = ImageDraw.Draw(im)
    d.rectangle([8, 8, w - 9, h - 9], outline=(*ink, 255), width=6)
    y = 26
    if icon == 'eye':
        c = (w // 2, y + 74)
        d.polygon([(c[0], c[1] - 72), (c[0] - 84, c[1] + 66), (c[0] + 84, c[1] + 66)], fill=(*ink, 255))
        d.ellipse([c[0] - 30, c[1] - 8, c[0] + 30, c[1] + 52], fill=(*base, 255))
        d.ellipse([c[0] - 13, c[1] + 9, c[0] + 13, c[1] + 35], fill=(*ink, 255))
        y += 160
    for t, s in lines:
        f = ImageFont.truetype(FONT, s)
        while f.getlength(t) > w - 44:
            s -= 1
            f = ImageFont.truetype(FONT, s)
        d.text(((w - f.getlength(t)) / 2, y), t, font=f, fill=(*ink, 255))
        y += int(s * 1.22)
    return im


def poster(top, bottom, sky, hills, seed):
    w, h = 230, 330
    im = Image.new('RGBA', (w, h), (*sky, 255))
    d = ImageDraw.Draw(im)
    r = np.random.default_rng(seed)
    d.ellipse([w - 104, 62, w - 34, 132], fill=(250, 214, 140, 255))
    for k, c in enumerate(hills):
        base = 150 + k * 44
        pts = [(0, h)] + [(x, base + 46 * abs(((x + 60 * k) / 78) % 1 - .5) * 2 + r.uniform(-5, 5)) for x in range(0, w + 13, 13)] + [(w, h)]
        d.polygon(pts, fill=(*c, 255))
    d.line([(0, 236), (w, 96)], fill=(*INK, 255), width=3)
    x, y = 122, 164
    d.line([(x, y - 3), (x, y + 18)], fill=(*INK, 255), width=4)
    d.rounded_rectangle([x - 28, y + 18, x + 28, y + 58], 9, fill=(*ORANGE, 255))
    d.rectangle([x - 21, y + 25, x + 21, y + 39], fill=(*CREAM, 255))
    for t, yy, s in ((top, 10, 40), (bottom, h - 52, 26)):
        f = ImageFont.truetype(FONT, s)
        while f.getlength(t) > w - 20:
            s -= 1
            f = ImageFont.truetype(FONT, s)
        d.text(((w - f.getlength(t)) / 2, yy), t, font=f, fill=(*CREAM, 255))
    d.rectangle([0, 0, w - 1, h - 1], outline=(*CREAM, 255), width=5)
    return im


def scrawl(paths, w, h, color, width=17):
    """Spray paint: thick soft strokes."""
    im = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(im)
    for p in paths:
        d.line(p, fill=255, width=width, joint='curve')
        for q in p:
            d.ellipse([q[0] - width / 2, q[1] - width / 2, q[0] + width / 2, q[1] + width / 2], fill=255)
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(3)))
    return Image.fromarray(np.dstack([np.full((h, w, 3), color, np.uint8), a]))


def leak(w, h, seed, color=(46, 34, 24)):
    y, x = np.mgrid[0:h, 0:w]
    n = field(w, h, seed, 1.7, 1, aspect=(1, 16))
    edge = np.clip(1 - np.abs(x / w - .5) * 2.1, 0, 1) ** .7
    a = step(n, .34, .85) * edge * np.clip(1 - y / h, 0, 1) ** .8 * step(y / h, 0, .015)
    return Image.fromarray(np.dstack([np.full((h, w, 3), color, np.uint8), (a * 215).astype(np.uint8)]))


def blot(w, seed, color, soft=.5):
    y, x = np.mgrid[0:w, 0:w] / w - .5
    d = np.hypot(x, y) * 2 + (field(w, w, seed, 2.2, 1) - .5) * .9
    a = 1 - step(d, soft - .25, soft + .3)
    a = a * (.55 + .45 * field(w, w, seed + 1, 1, 8))
    return Image.fromarray(np.dstack([np.full((w, w, 3), color, np.uint8), (a * 220).astype(np.uint8)]))


def main():
    out = sys.argv[1]
    A = Atlas()
    A.put('stillwater', text('STILLWATER', 240, CREAM, True), .30)
    A.put('four', text('4', 240, CREAM, True), .30)
    A.put('hazard', stripes(1024, 72), .26)
    A.put('lastlift', text('LAST LIFT', 128, CREAM), .22)
    for i in (1, 2, 3):
        A.put(f'l{i}', text(f'L{i}', 128, CREAM, True), .24)
    A.put('cresta', text('CRESTA 2140 M', 78, CREAM), .2)
    A.put('danger', sign([('KEEP OUT', 44), ('WARDENS ACTIVE', 27), ('PERICOLO', 24)], 240, 330, YELLOW, INK, 'eye'), .10)
    A.put('noentry', sign([('4 kV', 70), ('DO NOT TOUCH', 27)], 230, 170, CREAM, (170, 40, 28)), .12)
    A.put('poster1', poster('CRESTA', 'WHERE THE AIR IS CLEAR', (92, 150, 152), [(58, 110, 118), (44, 84, 84), (34, 58, 56)], 1), .07)
    A.put('poster2', poster('LAST LIFT 18:00', 'DO NOT BE LATE', (214, 140, 82), [(166, 88, 60), (112, 62, 52), (66, 44, 44)], 2), .09)
    q = np.array
    A.put('arrow', scrawl([[(20, 80), (210, 74)], [(150, 24), (214, 74), (156, 128)]], 236, 150, ORANGE), .1)
    A.put('spray', scrawl([[(20, 20), (20, 118), (70, 118)], [(98, 20), (98, 118)], [(134, 118), (134, 20), (186, 20)],
                           [(134, 68), (176, 68)], [(202, 20), (262, 20)], [(232, 20), (232, 118)]], 284, 140, ORANGE, 15), .1)
    A.put('eyeout', scrawl([[(30, 70), (70, 32), (120, 22), (170, 34), (206, 70), (166, 108), (118, 118), (70, 106), (30, 70)],
                            [(24, 126), (212, 14)]], 236, 140, (190, 40, 30), 12), .1)
    for i in range(3):
        A.put(f'leak{i}', leak(150, 330, 40 + i * 3), 0)
    A.put('rustleak', leak(150, 330, 60, (124, 62, 26)), 0)
    A.put('dash', Image.new('RGBA', (48, 300), (*CREAM, 235)), .42)
    A.put('oil', blot(230, 70, (20, 18, 16)), 0)
    A.put('scorch', blot(230, 74, (14, 12, 10), .55), 0)
    A.put('zebra', Image.new('RGBA', (90, 300), (*CREAM, 235)), .46)
    A.put('l4', text('L4', 128, CREAM, True), .24)
    A.im.save(f'{out}/decals_c.webp', quality=84, method=5)
    json.dump(A.at, open(f'{out}/decals.json', 'w'))
    print(len(A.at), 'decals, used height', A.y + A.row)
    return A.im


if __name__ == '__main__':
    im = main()
    if len(sys.argv) > 2:
        bg = Image.new('RGBA', im.size, (120, 112, 104, 255))
        bg.alpha_composite(im)
        bg.convert('RGB').save(sys.argv[2], quality=88)
