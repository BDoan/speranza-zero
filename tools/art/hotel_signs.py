"""Signs, railings, pictures, runners and stains of the Grand Hotel: one atlas with alpha.

    python -I hotel_signs.py <folder with cinzel800.ttf and limelight.ttf> <out folder> [preview.jpg]

The fonts are Cinzel and Limelight (SIL Open Font License, npm @fontsource/cinzel and @fontsource/limelight).
"""
import json
import math
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

import decals
from decals import CREAM, INK, ORANGE, Atlas, blot, field, leak, scrawl, step

GOLD, BRASS, DARK, WINE = (206, 164, 84), (172, 132, 66), (30, 27, 25), (122, 30, 34)
FONTS = {}


def font(name, size):
    return ImageFont.truetype(f'{FONTS["at"]}/{name}.ttf', size)


def words(t, name, size, color, pad=8, spacing=0, shade=None):
    f = font(name, size)
    w = int(sum(f.getlength(c) + spacing for c in t) - spacing) + pad * 2
    b = f.getbbox(t)
    im = Image.new('RGBA', (w, b[3] - b[1] + pad * 2), (*color, 0))
    d = ImageDraw.Draw(im)
    for off, c in (((3, 4), shade), ((0, 0), color)):
        if c is None:
            continue
        x = pad
        for q in t:
            d.text((x + off[0], pad - b[1] + off[1]), q, font=f, fill=(*c, 255))
            x += f.getlength(q) + spacing
    return im


def railing(n=256):
    """One metre of wrought iron; both ends fit together."""
    k = 4
    s = n * k
    im = Image.new('L', (s, s), 0)
    d = ImageDraw.Draw(im)
    u = lambda v: v * s
    wide = u(.022)

    def path(pts, w=wide):
        d.line([(u(x), u(y)) for x, y in pts], fill=255, width=int(w), joint='curve')
        for x, y in pts[:1] + pts[-1:]:
            d.ellipse([u(x) - w / 2, u(y) - w / 2, u(x) + w / 2, u(y) + w / 2], fill=255)

    def spiral(cx, cy, r0, r1, a0, a1, w=wide):
        m = 40
        path([(cx + (r0 + (r1 - r0) * i / m) * math.cos(a0 + (a1 - a0) * i / m), cy + (r0 + (r1 - r0) * i / m) * math.sin(a0 + (a1 - a0) * i / m)) for i in range(m + 1)], w)
    for y in (.045, .16, .90):
        d.rectangle([0, u(y - .013), s, u(y + .013)], fill=255)
    for x in (0, .5, 1):
        d.rectangle([u(x - .013), 0, u(x + .013), s], fill=255)
    for x in (.125, .25, .375, .625, .75, .875):
        d.rectangle([u(x - .008), u(.045), u(x + .008), u(.16)], fill=255)
    for c in (.25, .75):
        for m in (-1, 1):
            f = (lambda x: c + m * x)
            for (cx, cy, r0, r1, a0, a1) in ((.115, .32, .025, .10, -1.2, 4.2), (.115, .74, .025, .10, 1.2, -4.2)):
                q = [(cx + (r0 + (r1 - r0) * i / 36) * math.cos(a0 + (a1 - a0) * i / 36), cy + (r0 + (r1 - r0) * i / 36) * math.sin(a0 + (a1 - a0) * i / 36)) for i in range(37)]
                path([(f(x), y) for x, y in q], wide * .8)
            path([(f(.0), .20), (f(.035), .30), (f(.02), .42), (f(.075), .53), (f(.02), .64), (f(.035), .76), (f(.0), .88)], wide * .8)
        for r in (.038,):
            d.ellipse([u(c - r), u(.53 - r), u(c + r), u(.53 + r)], fill=255)
    a = np.asarray(im.resize((n, n), Image.LANCZOS))
    y = np.linspace(0, 1, n)[:, None] * np.ones(n)
    g = field(n, n, 5, 1.3, 6)
    c = np.stack([np.full((n, n), v, float) for v in (38, 36, 34)], 2) * (.8 + .5 * g)[..., None]
    rust = step(field(n, n, 9, 1.5, 4), .62, .85)[..., None]
    c = c * (1 - rust * .7) + np.array([112, 62, 30]) * rust * .7
    return Image.fromarray(np.dstack([c.clip(0, 255).astype(np.uint8), a]))


def runner(w=256, h=256, base=(118, 26, 30)):
    """One metre of a stair runner."""
    y, x = np.mgrid[0:h, 0:w]
    u, v = x / w, y / h
    e = np.minimum(u, 1 - u)
    c = np.ones((h, w, 3)) * base
    gold = np.array(GOLD)
    band = ((e > .045) & (e < .065)) | ((e > .115) & (e < .125))
    key = (e > .068) & (e < .112) & ((np.floor(v * 16) % 2) == 0)
    px, py = (u * 4) % 1 - .5, (v * 4 + .5 * (np.floor(u * 4) % 2)) % 1 - .5
    star = (np.abs(px) + np.abs(py) < .17) & (np.abs(px) + np.abs(py) > .09) & (e > .15)
    c[band | key] = gold * .85
    c[star] = gold * .75
    n = field(w, h, 21, .5, 40)
    wear = step(field(w, h, 23, 2.2, 1) * .5 + (1 - np.abs(u - .5) * 2) * .5, .55, .9)
    c = c * (.72 + .4 * n)[..., None]
    c = c * (1 - .45 * wear[..., None]) + np.array([96, 74, 58]) * .45 * wear[..., None]
    return Image.fromarray(np.dstack([c.clip(0, 255).astype(np.uint8), np.full((h, w), 255, np.uint8)]))


def picture(kind, w, h, seed):
    """An oil painting in the old style: the valley, the lake, a storm."""
    r = np.random.default_rng(seed)
    y, x = np.mgrid[0:h, 0:w]
    u, v = x / w, y / h
    sky = {'day': ((148, 172, 178), (226, 206, 164)), 'dusk': ((74, 78, 104), (222, 142, 88)), 'storm': ((62, 70, 78), (138, 140, 130))}[kind]
    c = np.array(sky[0]) * (1 - v[..., None]) + np.array(sky[1]) * v[..., None]
    c = c * (.86 + .3 * field(w, h, seed, 2.2, 1, aspect=(1, 3)))[..., None]
    if kind != 'storm':
        d = np.hypot(u - .68, (v - .34) * h / w)
        c = c + np.array([90, 70, 30]) * np.exp(-(d / .12) ** 2)[..., None]
    for k in range(4):
        base = .40 + k * .10
        n = sum(a * np.abs(np.sin((f * u[0] * 6.28 + p) / 2)) for a, f, p in zip((.13, .07, .03, .010), (1.1, 2.3, 5.3, 17 + k), r.uniform(0, 6, 4))) - .10
        t = step(v - (base + n * (1 - k * .16)), -.004, .004)[..., None]
        col = np.array([(94, 112, 116), (74, 92, 82), (58, 72, 52), (44, 50, 36)][k]) * (.8 + .4 * field(w, h, seed + 5 + k, 1.4, 6))[..., None]
        c = c * (1 - t) + col * t
    lake = (v > .80).astype(float)[..., None]
    c = c * (1 - lake) + (c[::-1] * .35 + np.array([70, 88, 92]) * .5) * lake
    q = c.clip(0, 255).astype(np.uint8)
    im = Image.fromarray(q).filter(ImageFilter.MedianFilter(5))
    a = np.asarray(im, float) * (.82 + .3 * field(w, h, seed + 20, .8, 20))[..., None]
    a = a * np.array([1.0, .93, .78])
    e = np.minimum(np.minimum(u, 1 - u) * w, np.minimum(v, 1 - v) * h)
    gold = (np.array(GOLD) * (.7 + .5 * np.abs(np.sin(e * .42))[..., None]))
    a = np.where((e < 15)[..., None], gold, np.where((e < 18)[..., None], np.array([30, 22, 16]), a))
    return Image.fromarray(np.dstack([a.clip(0, 255).astype(np.uint8), np.full((h, w), 255, np.uint8)]))


def plate(lines, w, h, base, ink, edge=None, name='limelight'):
    im = Image.new('RGBA', (w, h), (*base, 255))
    d = ImageDraw.Draw(im)
    d.rectangle([7, 7, w - 8, h - 8], outline=(*(edge or ink), 255), width=4)
    tot = sum(int(s * 1.12) for _, s in lines)
    y = (h - tot) / 2
    for t, s in lines:
        f = font(name, s)
        while f.getlength(t) > w - 40:
            s -= 1
            f = font(name, s)
        d.text(((w - f.getlength(t)) / 2, y), t, font=f, fill=(*ink, 255))
        y += int(s * 1.12)
    return im


def number(t, w=200):
    """The number of a floor in a painted ring."""
    im = Image.new('RGBA', (w * 2, w * 2), (*CREAM, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([10, 10, w * 2 - 10, w * 2 - 10], outline=(*CREAM, 255), width=16)
    d.ellipse([38, 38, w * 2 - 38, w * 2 - 38], outline=(*CREAM, 255), width=5)
    f = font('limelight', int(w * 1.25))
    b = f.getbbox(t)
    d.text((w - (b[0] + b[2]) / 2, w - (b[1] + b[3]) / 2), t, font=f, fill=(*CREAM, 255))
    return im.resize((w, w), Image.LANCZOS)


def ring(w, seed):
    """A water stain on a ceiling."""
    y, x = np.mgrid[0:w, 0:w] / w - .5
    d = np.hypot(x, y) * 2 + (field(w, w, seed, 2.3, 1) - .5) * .8
    a = np.exp(-((d - .55) / .05) ** 2) * .8 + np.exp(-((d - .38) / .04) ** 2) * .5 + (d < .55) * .30
    c = np.ones((w, w, 3)) * (104, 78, 44)
    return Image.fromarray(np.dstack([c.astype(np.uint8), (np.clip(a, 0, 1) * 200).astype(np.uint8)]))


def soot(w, h, seed):
    """Black above a door that a fire came through."""
    y, x = np.mgrid[0:h, 0:w]
    u, v = x / w - .5, y / h
    a = np.exp(-(u / (.22 + .20 * (1 - v))) ** 2) * step(v, 0, .25) * (.6 + .6 * field(w, h, seed, 1.8, 2))
    return Image.fromarray(np.dstack([np.full((h, w, 3), (14, 12, 11), np.uint8), (np.clip(a, 0, 1) * 235).astype(np.uint8)]))


def main():
    FONTS['at'], out = sys.argv[1:3]
    A, todo = Atlas(), []
    put = lambda name, im, wear=.35: todo.append((name, im, wear))
    put('railing', railing(), 0)
    put('runner', runner(), 0)
    put('runner2', runner(256, 256, (30, 62, 66)), 0)
    put('grand', words('GRAND HOTEL', 'cinzel800', 92, (90, 62, 40), spacing=20), .16)
    put('acqua', words('ACQUAFERMA', 'cinzel800', 92, (90, 62, 40), spacing=20), .16)
    for i, t in enumerate(('G', '1', '2', '3', '4', 'R')):
        put(f'floor{i}', number(t, 168), .14)
    put('reception', plate([('RECEPTION', 64)], 420, 96, DARK, GOLD), .04)
    put('ballroom', plate([('BALLROOM', 64)], 400, 96, DARK, GOLD), .04)
    put('bar', plate([('BAR', 80)], 240, 110, WINE, GOLD), .05)
    put('restaurant', plate([('RESTAURANT', 60)], 430, 96, DARK, GOLD), .04)
    put('cards', plate([('CARD ROOM', 60)], 400, 96, DARK, GOLD), .04)
    put('suite', plate([('PRESIDENTIAL', 38), ('SUITE', 38)], 330, 120, DARK, GOLD), .04)
    put('staff', plate([('STAFF ONLY', 40)], 300, 80, CREAM, (120, 30, 26), name='cinzel800'), .10)
    put('order', plate([('OUT OF', 46), ('ORDER', 46)], 220, 150, CREAM, (120, 30, 26), name='cinzel800'), .08)
    put('exit', plate([('EXIT', 66)], 200, 92, (24, 92, 58), CREAM, name='cinzel800'), .04)
    put('roof', plate([('ROOF GARDEN', 46)], 330, 84, DARK, GOLD), .05)
    put('dusk', picture('dusk', 300, 220, 4), 0)
    put('day', picture('day', 300, 220, 11), 0)
    put('storm', picture('storm', 220, 280, 19), 0)
    put('valley', picture('day', 220, 280, 27), 0)
    put('up', scrawl([[(70, 170), (70, 20)], [(20, 74), (70, 18), (120, 74)]], 142, 190, ORANGE, 17), .1)
    put('nest', scrawl([[(20, 110), (20, 30), (80, 110), (80, 30)], [(160, 30), (108, 30), (108, 110), (160, 110)], [(108, 70), (148, 70)],
                          [(232, 40), (206, 28), (184, 48), (232, 88), (208, 112), (180, 98)], [(250, 30), (310, 30)], [(280, 30), (280, 110)]], 330, 140, (190, 40, 30), 14), .1)
    put('eye', scrawl([[(30, 70), (70, 32), (120, 22), (170, 34), (206, 70), (166, 108), (118, 118), (70, 106), (30, 70)], [(104, 70), (118, 56), (134, 70), (118, 84), (104, 70)]], 236, 140, (190, 40, 30), 12), .1)
    put('tally', scrawl([[(20 + 26 * i, 20), (18 + 26 * i, 112)] for i in range(4)] + [[(8, 92), (112, 34)]] + [[(146 + 26 * i, 20), (144 + 26 * i, 112)] for i in range(3)], 226, 130, (40, 38, 36), 8), .08)
    put('ring0', ring(230, 31), 0)
    put('ring1', ring(230, 47), 0)
    put('soot', soot(256, 256, 51), 0)
    for i in range(3):
        put(f'leak{i}', leak(140, 256, 80 + i * 3, (58, 44, 28)), 0)
    put('oil', blot(200, 70, (24, 20, 16)), 0)
    # Tall ones first, so that the rows fill up.
    for name, im, wear in sorted(todo, key=lambda t: -t[1].height):
        A.put(name, im, wear)
    A.im.save(f'{out}/hotel_c.webp', quality=84, method=5)
    json.dump(A.at, open(f'{out}/hotel.json', 'w'))
    print(len(A.at), 'pictures, used height', A.y + A.row)
    return A.im


if __name__ == '__main__':
    im = main()
    if len(sys.argv) > 3:
        bg = Image.new('RGBA', im.size, (120, 112, 104, 255))
        bg.alpha_composite(im)
        bg.convert('RGB').save(sys.argv[3], quality=88)
