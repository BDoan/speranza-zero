"""Everything written or drawn on the things one finds: maps, plans, pages, labels. Used by finds.py.

All of it is drawn here, line by line. The fonts are Cinzel, Limelight, Caveat and Barlow Condensed (SIL Open Font
License, npm @fontsource/…), as .ttf files in one folder: cinzel800, limelight, caveat700, barlow700.
"""
import math

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONTS = {}
INK, PAPER, RED, GOLD, GREEN = (38, 34, 44), (236, 222, 186), (190, 40, 34), (176, 132, 52), (52, 104, 62)


def font(name, size):
    return ImageFont.truetype(f'{FONTS["at"]}/{name}.ttf', size)


def field(w, h, scale, seed, octaves=4):
    """Soft hills between 0 and 1."""
    rng = np.random.default_rng(seed)
    out, amp = np.zeros((h, w)), 1.0
    for o in range(octaves):
        n = max(2, int(scale * 2 ** o))
        a = Image.fromarray(rng.random((max(2, n * h // w) + 2, n + 2)).astype(np.float32))
        out += np.asarray(a.resize((w, h), Image.BICUBIC)) * amp
        amp *= .5
    return (out - out.min()) / (out.max() - out.min())


def aged(w, h, seed, base=PAPER, dark=(168, 132, 82), rim=.5):
    """Paper that has been somewhere: spots, and brown edges."""
    a = field(w, h, 5, seed, 6)
    y, x = np.mgrid[0:h, 0:w]
    edge = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y)) / (min(w, h) * .16)
    t = np.clip((a - .45) * .55, 0, .3) + np.clip(1 - edge - (a - .5) * 1.2, 0, 1) * rim
    c = np.array(base)[None, None] * (1 - t[..., None]) + np.array(dark)[None, None] * t[..., None]
    c += np.random.default_rng(seed + 1).normal(0, 2.2, (h, w))[..., None]
    return Image.fromarray(c.clip(0, 255).astype(np.uint8))


def text(d, at, t, name, size, fill, anchor='mm', turn=0, im=None):
    if not turn:
        d.text(at, t, font=font(name, size), fill=fill, anchor=anchor)
        return
    f = font(name, size)
    w, h = int(f.getlength(t)) + 20, int(size * 1.6)
    layer = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(layer).text((w / 2, h / 2), t, font=f, fill=(*fill[:3], 255), anchor='mm')
    layer = layer.rotate(turn, expand=True, resample=Image.BICUBIC)
    im.paste(layer, (int(at[0] - layer.width / 2), int(at[1] - layer.height / 2)), layer)


def shaky(pts, seed, amount=1.5):
    """A line drawn by hand."""
    rng = np.random.default_rng(seed)
    out = []
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        n = max(2, int(math.dist((x0, y0), (x1, y1)) / 14))
        for i in range(n):
            t = i / n
            out.append((x0 + (x1 - x0) * t + rng.normal(0, amount), y0 + (y1 - y0) * t + rng.normal(0, amount)))
    return out + [pts[-1]]


def ring(cx, cy, rx, ry=None, a0=0, a1=360, n=48):
    ry = rx if ry is None else ry
    return [(cx + rx * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + ry * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def survey(w=1024, h=512):
    """The valley before the water, with pencil marks in the margin."""
    z = field(w, h, 3, 12, 4)
    y, x = np.mgrid[0:h, 0:w]
    river = h * .52 + np.sin(x / w * 7.2) * h * .13 + np.sin(x / w * 15) * h * .03
    z = np.clip(z * .75 + np.clip(np.abs(y - river) / h * 1.1, 0, .5), 0, 1.2)
    low, mid, high = np.array((176, 200, 138)), np.array((232, 222, 168)), np.array((206, 170, 120))
    t = z[..., None]
    c = np.where(t < .55, low + (mid - low) * np.clip(t / .55, 0, 1), mid + (high - mid) * np.clip((t - .55) / .5, 0, 1))
    lv = z * 17
    f = np.abs(lv - np.round(lv)) / (np.hypot(*np.gradient(lv)) + 1e-6)
    thick = np.where(np.round(lv) % 4 == 0, 1.5, .8)
    line = np.clip(thick + .5 - f, 0, 1)[..., None]
    c = c * (1 - line * .62) + np.array((120, 74, 40)) * line * .62
    im = Image.fromarray(c.clip(0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    pts = [(i, float(h * .52 + math.sin(i / w * 7.2) * h * .13 + math.sin(i / w * 15) * h * .03)) for i in range(0, w + 8, 8)]
    d.line(pts, fill=(64, 128, 176), width=15, joint='curve')
    d.line(pts, fill=(126, 184, 214), width=8, joint='curve')
    road = [(60, 60), (180, 150), (330, 170), (470, 120), (640, 150), (780, 110), (980, 170)]
    d.line(road, fill=(120, 40, 30), width=9, joint='curve')
    d.line(road, fill=(236, 226, 196), width=4, joint='curve')
    for i in range(1, 8):
        d.line([(w * i / 8, 0), (w * i / 8, h)], fill=(120, 140, 150), width=1)
    for i in range(1, 4):
        d.line([(0, h * i / 4), (w, h * i / 4)], fill=(120, 140, 150), width=1)
    rng = np.random.default_rng(3)
    for cx, cy in ((250, 200), (620, 210), (700, 90)):
        for _ in range(9):
            a, b = cx + rng.integers(-34, 34), cy + rng.integers(-24, 24)
            d.rectangle([a, b, a + 9, b + 6], fill=(60, 50, 46))
    d.line(shaky(ring(560, 330, 92, 66, -20, 350), 4, 2), fill=RED, width=8, joint='curve')
    d.line(shaky([(520, 296), (602, 366)], 5), fill=RED, width=8)
    d.line(shaky([(602, 294), (522, 366)], 6), fill=RED, width=8)
    text(d, (812, 336), 'HERE. DRY!', 'caveat700', 74, (52, 48, 70), turn=8, im=im)
    text(d, (210, 420), 'not here', 'caveat700', 58, (52, 48, 70), turn=-6, im=im)
    d.rectangle([5, 5, w - 6, h - 6], outline=(90, 80, 70), width=3)
    return im


def plans(w=512, h=1024):
    """A door in the dam that is on no other drawing."""
    b = field(w, h, 6, 5, 5)[..., None]
    im = Image.fromarray((np.array((24, 74, 138)) * (.82 + .3 * b)).clip(0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    W, soft = (232, 242, 250), (120, 164, 208)
    for i in range(0, w, 32):
        d.line([(i, 0), (i, h)], fill=(44, 98, 164), width=1)
    for i in range(0, h, 32):
        d.line([(0, i), (w, i)], fill=(44, 98, 164), width=1)
    d.rectangle([18, 18, w - 19, h - 19], outline=W, width=5)
    cx, cy = w / 2, 330
    for r, q in ((178, 6), (160, 3), (62, 5), (24, 5)):
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=W, width=q)
    for i in range(8):
        a = math.pi * i / 4 + .2
        d.line([(cx + 24 * math.cos(a), cy + 24 * math.sin(a)), (cx + 160 * math.cos(a), cy + 160 * math.sin(a))], fill=W, width=4)
        x, y = cx + 169 * math.cos(a + .39), cy + 169 * math.sin(a + .39)
        d.ellipse([x - 6, y - 6, x + 6, y + 6], fill=W)
    d.line([(cx - 205, cy), (cx + 205, cy)], fill=soft, width=2)
    d.line([(cx, cy - 205), (cx, cy + 205)], fill=soft, width=2)
    d.line([(70, 560), (w - 70, 560)], fill=W, width=3)
    for x in (70, w - 70):
        d.line([(x, 546), (x, 574)], fill=W, width=3)
    text(d, (cx, 592), '4.20 m', 'barlow700', 40, W)
    d.rectangle([66, 650, w - 66, 800], outline=W, width=4)
    for i in range(1, 7):
        d.line([(66 + i * 54, 650), (66 + i * 54, 800)], fill=soft, width=2)
    d.line([(66, 725), (w - 66, 725)], fill=W, width=3)
    d.rectangle([48, 850, w - 48, 975], outline=W, width=4)
    text(d, (cx, 886), 'SLUICE GATE 7', 'barlow700', 56, W)
    text(d, (cx, 940), 'THERE ARE ONLY SIX', 'barlow700', 38, W)
    return im


def cableway(w=1024, h=512):
    """How the first cable was hung."""
    im = aged(w, h, 21, (232, 212, 168), (150, 104, 58), .75)
    d = ImageDraw.Draw(im)
    ink = (62, 40, 26)
    ground = [(0, 380), (90, 352), (190, 330), (260, 372), (380, 446), (520, 462), (660, 440), (770, 352), (850, 312), (940, 330), (w, 318)]
    d.line(shaky(ground, 1, 2), fill=ink, width=6, joint='curve')
    for i, (x, y) in enumerate(ground[1:-1]):
        for j in range(5):
            d.line([(x - 26 + j * 12, y + 10 + j * 2), (x - 38 + j * 12, y + 30 + j * 2)], fill=(120, 88, 58), width=3)

    def tower(x, y, t):
        for sx in (-1, 1):
            d.line([(x + sx * 34, y), (x + sx * 10, y - t)], fill=ink, width=6)
        for i in range(5):
            a, b = i / 5, (i + 1) / 5
            q = lambda s, v: (x + s * (34 - 24 * v), y - t * v)
            d.line([q(-1, a), q(1, b)], fill=ink, width=3)
            d.line([q(1, a), q(-1, b)], fill=ink, width=3)
        d.line([(x - 36, y - t), (x + 36, y - t)], fill=ink, width=8)
    tower(190, 334, 190)
    tower(850, 316, 190)
    rope = [(x, 144 + (-(((x - 520) / 330) ** 2) + 1) * 86 - (x - 190) / 660 * 18) for x in range(190, 851, 20)]
    d.line(rope, fill=ink, width=6, joint='curve')
    d.line([(0, 214), (190, 144)], fill=ink, width=5)
    d.line([(850, 126), (w, 186)], fill=ink, width=5)
    # The cabin, and somebody who looks out of it.
    x, y = 520, 220
    d.line([(x, y), (x, y + 34)], fill=ink, width=6)
    d.rounded_rectangle([x - 64, y + 34, x + 64, y + 120], 14, fill=(206, 104, 56), outline=ink, width=6)
    for i in (-1, 1):
        d.rounded_rectangle([x + i * 30 - 22, y + 48, x + i * 30 + 22, y + 82], 5, fill=(240, 226, 190), outline=ink, width=4)
    d.ellipse([x + 20, y + 56, x + 40, y + 78], fill=ink)
    d.line([(190, 96), (850, 96)], fill=(140, 48, 34), width=3)
    for q in (190, 850):
        d.line([(q, 84), (q, 108)], fill=(140, 48, 34), width=3)
    text(d, (520, 64), '660 m', 'caveat700', 54, (140, 48, 34))
    text(d, (524, 392), 'hold on tight', 'caveat700', 56, (62, 58, 92), turn=3, im=im)
    text(d, (800, 456), 'LINE No. 1', 'cinzel800', 50, ink)
    d.rectangle([16, 16, w - 17, h - 17], outline=ink, width=4)
    return im


def page(side, w=512, h=512):
    """Guests who had something to say."""
    im = aged(w, h, 40 + side, (242, 232, 206), (190, 160, 112), .35)
    d = ImageDraw.Draw(im)
    for i in range(1, 9):
        d.line([(34, 40 + i * 50), (w - 34, 40 + i * 50)], fill=(158, 176, 192), width=2)
    d.line([(96, 20), (96, h - 20)], fill=(206, 120, 110), width=3)
    lines = (['Divine! The soup.', 'Too many stairs', 'He snores. - Ada', 'Great towels.', 'I took two.', 'We found a duck', 'Best echo ever', '4 stars (1 fell)'],
             ['Bed: soft. Bread: no', 'The piano is ill', 'More cake please', 'Ghost was polite', 'Lovely view!', 'Should the dam', 'be making', 'that noise?'])[side]
    ink = ((44, 52, 110), (30, 30, 36), (120, 34, 40), (34, 80, 70))
    for i, t in enumerate(lines):
        c = ink[2] if side and i > 3 else ink[(i * 7 + side) % 4]
        if not side or i < 5:
            text(d, (66, 74 + i * 50), str(3 + i * 3 + side * 4 if i < 4 or not side else 30), 'caveat700', 38, c)
        d.text((112, 88 + i * 50), t, font=font('caveat700', 50), fill=c, anchor='ls')
    return im


def label_seed(w=768, h=256):
    im = aged(w, h, 60, (238, 226, 186), (196, 164, 100), .3)
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w, 30], fill=GREEN)
    d.rectangle([0, h - 30, w, h], fill=GREEN)
    for i in range(4):
        x, y = 96 + i * 192, 150
        d.line([(x, y + 50), (x, y - 10)], fill=GREEN, width=12)
        d.polygon(ring(x - 32, y - 34, 40, 22, 0, 360), fill=(86, 150, 70))
        d.polygon(ring(x + 32, y - 46, 40, 22, 0, 360), fill=(112, 174, 80))
        d.ellipse([x - 44, y + 34, x + 44, y + 62], fill=(110, 72, 44))
    return im


def label_oil(w=384, h=512):
    im = aged(w, h, 61, (240, 226, 184), (204, 164, 96), .25)
    d = ImageDraw.Draw(im)
    d.rectangle([10, 10, w - 11, h - 11], outline=RED, width=12)
    big = [(192, 60), (150, 150), (112, 210), (112, 262), (150, 316), (192, 330), (234, 316), (272, 262), (268, 206), (232, 176), (222, 120)]
    d.polygon(big, fill=(226, 92, 28))
    d.polygon([(190, 168), (158, 236), (160, 286), (192, 312), (224, 286), (226, 240)], fill=(252, 196, 66))
    text(d, (w / 2, 388), 'LAMP OIL', 'limelight', 66, INK)
    text(d, (w / 2, 452), 'DO NOT DRINK. AGAIN.', 'barlow700', 34, RED)
    return im


def label_bottle(w=512, h=384):
    im = aged(w, h, 62, (244, 236, 212), (210, 184, 134), .2)
    d = ImageDraw.Draw(im)
    d.rectangle([12, 12, w - 13, h - 13], outline=GOLD, width=10)
    d.rectangle([30, 30, w - 31, h - 31], outline=GOLD, width=3)
    # A crown over the name.
    x, y = w / 2, 112
    d.polygon([(x - 62, y + 26), (x - 74, y - 34), (x - 36, y - 2), (x, y - 50), (x + 36, y - 2), (x + 74, y - 34), (x + 62, y + 26)], fill=GOLD)
    text(d, (x, 198), 'ACQUAFERMA', 'limelight', 58, INK)
    text(d, (x, 262), 'EXTRA BRUT', 'cinzel800', 44, (122, 30, 34))
    text(d, (x, 322), 'FOR BAD DAYS ONLY', 'barlow700', 34, INK)
    return im


def label_pills(w=512, h=256):
    im = Image.new('RGB', (w, h), (244, 242, 234))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w, 58], fill=(38, 132, 104))
    text(d, (w / 2, 29), 'ANTIBIOTICS', 'barlow700', 54, (244, 242, 234))
    d.rectangle([48, 116, 148, 146], fill=(38, 132, 104))
    d.rectangle([83, 81, 113, 181], fill=(38, 132, 104))
    for i in range(4):
        d.rectangle([180, 84 + i * 28, 470 - i * 42, 98 + i * 28], fill=(120, 124, 128))
    text(d, (w / 2, 220), 'BEST BEFORE: YES', 'barlow700', 40, RED)
    return im


def label_soap(w=512, h=512):
    im = Image.new('RGB', (w, h), (250, 244, 222))
    d = ImageDraw.Draw(im)
    for i in range(0, w, 64):
        d.rectangle([i, 0, i + 31, h], fill=(246, 220, 116))
    d.rectangle([0, 120, w, 392], fill=(250, 244, 222))
    d.rectangle([0, 112, w, 124], fill=GOLD)
    d.rectangle([0, 388, w, 400], fill=GOLD)
    text(d, (w / 2, 232), 'SOAP', 'limelight', 170, (34, 84, 92))
    text(d, (w / 2, 344), 'GRAND HOTEL', 'cinzel800', 50, GOLD)
    return im


def label_tape(w=512, h=256):
    im = Image.new('RGB', (w, h), (238, 230, 208))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w, 66], fill=(30, 34, 40))
    text(d, (w / 2, 34), 'TELEMETRY 07', 'barlow700', 56, (240, 232, 210))
    text(d, (w / 2, 116), 'DO NOT TAPE OVER', 'barlow700', 50, RED)
    text(d, (w / 2, 196), '(sorry)', 'caveat700', 74, (44, 52, 110), turn=5, im=im)
    return im


def label_dressing(w=384, h=384):
    im = aged(w, h, 63, (226, 208, 166), (188, 156, 104), .3)
    d = ImageDraw.Draw(im)
    g = (44, 128, 92)
    d.ellipse([92, 62, 292, 262], fill=g)
    d.rectangle([128, 144, 256, 180], fill=(244, 240, 226))
    d.rectangle([174, 98, 210, 226], fill=(244, 240, 226))
    text(d, (w / 2, 316), 'STERILE', 'barlow700', 62, INK)
    return im


def label_battery(w=256, h=256):
    im = Image.new('RGB', (w, h), (236, 178, 38))
    d = ImageDraw.Draw(im)
    d.rectangle([8, 8, w - 9, h - 9], outline=(24, 24, 26), width=12)
    d.polygon([(148, 34), (66, 142), (122, 142), (104, 222), (190, 108), (132, 108)], fill=(24, 24, 26))
    return im


DRAWN = {
    'survey': survey, 'plans': plans, 'cableway': cableway, 'page0': lambda: page(0), 'page1': lambda: page(1), 'seed': label_seed, 'oil': label_oil,
    'bottle': label_bottle, 'pills': label_pills, 'soap': label_soap, 'tape': label_tape, 'dressing': label_dressing, 'battery': label_battery
}


def draw_all(fonts, out):
    """name -> file"""
    FONTS['at'] = fonts
    files = {}
    for name, f in DRAWN.items():
        files[name] = f'{out}/paper_{name}.png'
        im = f()
        # Print is never quite sharp.
        im.filter(ImageFilter.GaussianBlur(.6)).save(files[name])
    return files


if __name__ == '__main__':
    import os
    import sys
    os.makedirs(sys.argv[2], exist_ok=True)
    print(draw_all(sys.argv[1], sys.argv[2]))
