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
    w, h = int(f.getlength(t) + size * .8), int(size * 1.6)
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


def label_lunch(w=512, h=160):
    """A strip of tape with somebody's opinion on it."""
    im = aged(w, h, 64, (238, 226, 188), (196, 172, 118), .18)
    d = ImageDraw.Draw(im)
    text(d, (w / 2 - 6, h / 2 - 4), 'NOT YOURS', 'caveat700', 112, (34, 32, 44), turn=2, im=im)
    return im


def memo(w=640, h=768):
    """The printed zero was not cheerful enough."""
    im = aged(w, h, 65, (244, 238, 220), (196, 164, 110), .22)
    d = ImageDraw.Draw(im)
    d.rectangle([36, 92, w - 37, 186], fill=(236, 170, 30))
    text(d, (w / 2, 140), 'SAFETY FIRST', 'barlow700', 92, (28, 26, 28))
    text(d, (w / 2, 244), 'DAYS SINCE THE', 'barlow700', 72, INK)
    text(d, (w / 2, 316), 'LAST ACCIDENT', 'barlow700', 72, INK)
    d.rounded_rectangle([96, 380, 326, 676], 18, fill=(250, 246, 234), outline=INK, width=9)
    text(d, (211, 528), '0', 'barlow700', 330, RED)
    # The second one came later, with a face.
    pen = (32, 78, 168)
    d.line(ring(452, 530, 92, 126, -84, 60, 24) + ring(450, 532, 95, 130, 60, 292, 36), fill=pen, width=21, joint='curve')
    for x in (420, 484):
        d.ellipse([x - 11, 484, x + 11, 512], fill=pen)
    d.line(ring(452, 540, 46, 48, 16, 160, 16), fill=pen, width=13, joint='curve')
    # And somebody put his coffee down.
    stain = Image.new('L', (w, h), 0)
    e = ImageDraw.Draw(stain)
    e.ellipse([420, 610, 620, 810], outline=130, width=12)
    e.ellipse([426, 614, 616, 804], outline=70, width=20)
    im.paste((140, 92, 46), (0, 0), stain.filter(ImageFilter.GaussianBlur(3)))
    return im


def portrait(w=512, h=720):
    """Employee of the month, in his good bow tie."""
    y, x = np.mgrid[0:h, 0:w]
    cx, cy, r = w / 2, h * .42, w * .43
    back = 1 - np.hypot((x - cx) / w, (y - cy) / h) * 1.15
    c = np.array((226, 200, 156))[None, None] * np.clip(back, .42, 1)[..., None]
    im = Image.fromarray(c.clip(0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    # A curtain, a table, and on it the turbine.
    for i in range(0, w, 46):
        d.rectangle([i, 0, i + 12, h * .80], fill=tuple(int(q * .82) for q in im.getpixel((i, 40))))
    d.rectangle([0, h * .80, w, h], fill=(96, 70, 46))
    d.rectangle([0, h * .80, w, h * .80 + 8], fill=(188, 152, 104))
    dark, mid, light = (70, 54, 40), (150, 122, 86), (238, 218, 180)
    d.polygon([(cx - r * .78, cy + r * .5), (cx + r * .78, cy + r * .5), (cx + r * 1.04, h * .84), (cx - r * 1.04, h * .84)], fill=dark)
    for q, f in ((1.0, dark), (.96, mid), (.84, light), (.80, dark)):
        d.ellipse([cx - r * q, cy - r * q, cx + r * q, cy + r * q], fill=f)
    for i in range(12):
        a = math.radians(i * 30 + 8)
        px, py = cx + math.cos(a) * r * .90, cy + math.sin(a) * r * .90
        d.ellipse([px - 7, py - 7, px + 7, py + 7], fill=dark)
        # Blades, bent.
        b = [(cx + math.cos(a + t * .62) * r * (.24 + t * .53), cy + math.sin(a + t * .62) * r * (.24 + t * .53)) for t in np.linspace(0, 1, 8)]
        e = [(cx + math.cos(a + .30 + t * .50) * r * (.24 + t * .53), cy + math.sin(a + .30 + t * .50) * r * (.24 + t * .53)) for t in np.linspace(1, 0, 8)]
        d.polygon(b + e, fill=light if i % 2 else (212, 186, 144))
        d.line(b, fill=dark, width=4)
    for q, f in ((.30, dark), (.26, light), (.15, mid)):
        d.ellipse([cx - r * q, cy - r * q, cx + r * q, cy + r * q], fill=f)
    # The bow tie.
    ty = cy + r * 1.16
    for q in (-1, 1):
        d.polygon([(cx, ty), (cx + q * 84, ty - 48), (cx + q * 92, ty), (cx + q * 84, ty + 48)], fill=(116, 36, 34))
        d.line([(cx + q * 18, ty), (cx + q * 74, ty - 14)], fill=(70, 20, 22), width=5)
    d.ellipse([cx - 20, ty - 22, cx + 20, ty + 22], fill=(146, 48, 42))
    # Old photographs are pale at the rim.
    a = np.asarray(im).astype(np.float32)
    v = np.clip(np.hypot((x - cx) / (w * .62), (y - h / 2) / (h * .62)) - .62, 0, 1)[..., None]
    a = a * (1 - v * .9) + np.array((222, 204, 168)) * v * .9
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))


def label_month(w=768, h=256):
    im = Image.new('RGB', (w, h), (214, 168, 74))
    d = ImageDraw.Draw(im)
    d.rectangle([14, 14, w - 15, h - 15], outline=(92, 62, 22), width=6)
    text(d, (w / 2, 76), 'EMPLOYEE', 'cinzel800', 84, (54, 34, 14))
    text(d, (w / 2, 146), 'OF THE MONTH', 'cinzel800', 50, (54, 34, 14))
    # Eleven years.
    for i in range(11):
        px, py = w / 2 + (i - 5) * 56, 204
        star = [(px + math.sin(math.radians(q * 36)) * (20 if q % 2 == 0 else 8), py - math.cos(math.radians(q * 36)) * (20 if q % 2 == 0 else 8)) for q in range(10)]
        d.polygon(star, fill=(150, 40, 30))
    return im


def tag(n, w=256, h=352):
    """Three people who did not trust each other."""
    im = aged(w, h, 66 + n, ((236, 224, 190), (240, 214, 170), (226, 226, 206))[n], (186, 150, 96), .3)
    d = ImageDraw.Draw(im)
    d.ellipse([w / 2 - 26, 22, w / 2 + 26, 74], fill=(150, 70, 40))
    d.ellipse([w / 2 - 14, 34, w / 2 + 14, 62], fill=(40, 30, 26))
    ink = ((40, 50, 120), (30, 30, 34), (176, 32, 30))[n]
    text(d, (w / 2, 186), ('OK', 'OK?', 'OK!!')[n], 'caveat700', (142, 118, 112)[n], ink, turn=(6, -4, 9)[n], im=im)
    pts = [(36 + i * 15, 288 + math.sin(i * (1.9, 2.6, 1.3)[n]) * (20 - i * .7)) for i in range(13)]
    d.line(pts, fill=ink, width=7, joint='curve')
    return im


def plaster(n, w=768, h=256):
    """One is for grown-ups."""
    base = ((226, 170, 124), (104, 190, 214))[n]
    im = Image.new('RGB', (w, h), base)
    d = ImageDraw.Draw(im)
    for i in range(int(w / 32)):
        for j in range(7):
            px, py = 16 + i * 32 + (j % 2) * 16, 32 + j * 32
            if not w * .32 < px < w * .68:
                d.ellipse([px - 4, py - 4, px + 4, py + 4], fill=tuple(int(q * .74) for q in base))
    d.rounded_rectangle([w * .33, 14, w * .67, h - 15], 14, fill=tuple(int(q * .90 + 25) for q in base), outline=tuple(int(q * .80) for q in base), width=5)
    if n:
        # Ducks.
        for px, py, z in ((w * .5, h * .5, 1.5), (w * .15, h * .5, 1.0), (w * .85, h * .5, 1.0)):
            y = (252, 214, 56)
            d.ellipse([px - 40 * z, py - 8 * z, px + 34 * z, py + 40 * z], fill=y)
            d.polygon([(px - 38 * z, py + 14 * z), (px - 58 * z, py - 10 * z), (px - 16 * z, py + 4 * z)], fill=y)
            d.ellipse([px + 2 * z, py - 44 * z, px + 46 * z, py], fill=y)
            d.polygon([(px + 42 * z, py - 30 * z), (px + 66 * z, py - 20 * z), (px + 42 * z, py - 12 * z)], fill=(240, 120, 30))
            d.ellipse([px + 24 * z, py - 32 * z, px + 33 * z, py - 22 * z], fill=(30, 26, 30))
    return im


def label_time(w=256, h=192):
    im = Image.new('RGB', (w, h), (246, 244, 236))
    d = ImageDraw.Draw(im)
    text(d, (w / 2, 46), 'TIME:', 'barlow700', 66, INK)
    text(d, (w / 2, 128), 'NOW!', 'caveat700', 104, RED, turn=5, im=im)
    return im


def ruler(w=128, h=1024):
    im = aged(w, h, 70, (232, 184, 92), (180, 122, 48), .2)
    d = ImageDraw.Draw(im)
    for i in range(1, 41):
        y = i * h / 41
        d.line([(0, y), ((62, 30, 30, 30, 44, 30, 30, 30)[i % 8], y)], fill=INK, width=5)
        if i % 8 == 0:
            text(d, (92, y), str(i // 8), 'barlow700', 62, INK)
    return im


def label_kit(w=512, h=128):
    im = aged(w, h, 71, (242, 234, 208), (196, 172, 118), .15)
    d = ImageDraw.Draw(im)
    text(d, (w / 2, h / 2 - 2), 'MOSTLY PLASTERS', 'barlow700', 72, INK)
    return im


def label_forks(w=512, h=256):
    im = aged(w, h, 72, (250, 206, 62), (196, 140, 40), .10)
    d = ImageDraw.Draw(im)
    d.rectangle((12, 12, w - 13, h - 13), outline=INK, width=9)
    text(d, (w / 2, h * .40), 'NO FORKS!', 'barlow700', 122, INK)
    text(d, (w / 2, h * .76), 'WE KNOW IT WAS YOU.', 'barlow700', 47, INK)
    return im


# ---------------------------------------------------------------- the town below the station

def around(im, at, r, t, name, size, fill, middle=90, inside=False, gap=0.0):
    """Letters on a circle, `middle` degrees from the right, counted up. inside: their feet point outwards, for the lower half."""
    f = font(name, size)
    wide = [f.getlength(c) + gap for c in t]
    a = sum(wide) / 2 / r
    big = int(size * 2.2)
    for c, w in zip(t, wide):
        q = a - w / 2 / r
        a -= w / r
        deg = math.radians(middle) + (q if not inside else -q)
        layer = Image.new('RGBA', (big, big), (*fill[:3], 0))
        ImageDraw.Draw(layer).text((big / 2, big / 2), c, font=f, fill=(*fill[:3], 255), anchor='mm')
        layer = layer.rotate(math.degrees(deg) + (90 if inside else -90), resample=Image.BICUBIC)
        im.paste(layer, (round(at[0] + math.cos(deg) * r - big / 2), round(at[1] - math.sin(deg) * r - big / 2)), layer)


def star(d, cx, cy, r, inner, n, fill, turn=0):
    d.polygon([(cx + math.sin(math.radians(turn + q * 180 / n)) * (inner if q % 2 else r), cy - math.cos(math.radians(turn + q * 180 / n)) * (inner if q % 2 else r)) for q in range(2 * n)], fill=fill)


def carton(w=512, h=640):
    """The cinema's popcorn. It promises a lot."""
    red, cream = (204, 32, 30), (252, 244, 224)
    im = Image.new('RGB', (w, h), cream)
    d = ImageDraw.Draw(im)
    for i in range(0, 7, 2):
        d.rectangle([w * i / 7, 0, w * (i + 1) / 7 - 1, h], fill=red)
    c, y = w / 2, h * .46
    for r, f in ((178, (40, 24, 40)), (168, (250, 196, 52)), (150, (40, 24, 40))):
        d.ellipse([c - r, y - r, c + r, y + r], fill=f)
    for i in range(20):
        a = math.radians(i * 18)
        px, py = c + math.cos(a) * 159, y + math.sin(a) * 159
        d.ellipse([px - 6, py - 6, px + 6, py + 6], fill=(255, 250, 220))
    text(d, (c, y - 22), 'LUX', 'limelight', 138, (255, 214, 84))
    text(d, (c, y + 72), 'POPCORN', 'barlow700', 58, cream)
    d.rectangle([0, h * .80, w, h * .93], fill=(40, 24, 40))
    text(d, (c, h * .865), 'STILL WARM. WHY?', 'barlow700', 62, (255, 214, 84))
    return im


def tag_half(w=256, h=352):
    """A pair costs twice as much. There are no pairs."""
    im = aged(w, h, 81, (252, 244, 220), (206, 176, 120), .2)
    d = ImageDraw.Draw(im)
    d.ellipse([w / 2 - 26, 18, w / 2 + 26, 70], fill=(188, 56, 40))
    d.ellipse([w / 2 - 13, 31, w / 2 + 13, 57], fill=(40, 30, 26))
    text(d, (w / 2, 134), 'HALF', 'barlow700', 104, RED)
    text(d, (w / 2, 222), 'PRICE', 'barlow700', 92, RED)
    text(d, (w / 2, 302), '(half a pair)', 'caveat700', 48, (40, 50, 120), turn=3, im=im)
    return im


def queue(w=256, h=352):
    """Whoever is number two still hopes."""
    im = aged(w, h, 82, (252, 206, 66), (206, 150, 40), .12)
    d = ImageDraw.Draw(im)
    text(d, (w / 2, 46), 'BLACK FRIDAY', 'barlow700', 46, INK)
    d.rectangle([20, 76, w - 21, 84], fill=INK)
    text(d, (w / 2, 178), '2', 'barlow700', 220, INK)
    d.rectangle([20, 268, w - 21, 276], fill=INK)
    text(d, (w / 2, 314), 'PLEASE WAIT', 'barlow700', 50, INK)
    return im


def label_perfume(w=384, h=288):
    im = Image.new('RGB', (w, h), (250, 240, 216))
    d = ImageDraw.Draw(im)
    d.rectangle([12, 12, w - 13, h - 13], outline=GOLD, width=7)
    text(d, (w / 2, 70), 'EAU DE', 'cinzel800', 44, (36, 74, 86))
    text(d, (w / 2, 142), 'Stillwater', 'caveat700', 84, (20, 60, 78))
    d.line([(90, 196), (w - 90, 196)], fill=GOLD, width=4)
    text(d, (w / 2, 236), 'PARFUM DU LAC', 'cinzel800', 28, (36, 74, 86))
    return im


def enamel(w=512, h=512):
    """The middle of the badge."""
    im = Image.new('RGB', (w, h), (226, 170, 60))
    d = ImageDraw.Draw(im)
    c = w / 2
    d.ellipse([10, 10, w - 11, h - 11], fill=(24, 62, 128))
    d.ellipse([104, 104, w - 105, h - 105], fill=(226, 170, 60))
    d.ellipse([116, 116, w - 117, h - 117], fill=(246, 240, 222))
    around(im, (c, c), 196, 'STILLWATER', 'barlow700', 74, (255, 236, 176), 90, gap=5)
    around(im, (c, c), 200, 'POLICE', 'barlow700', 74, (255, 236, 176), 270, True, gap=9)
    for q in (-1, 1):
        star(d, c + q * 199, c + 10, 21, 9, 5, (255, 236, 176))
    # Their case so far: a question mark.
    text(d, (c, c + 4), '?', 'cinzel800', 236, (24, 62, 128))
    return im


def label_reel(w=512, h=512):
    im = aged(w, h, 84, (246, 232, 196), (196, 156, 96), .15)
    d = ImageDraw.Draw(im)
    c = w / 2
    d.ellipse([22, 22, w - 23, h - 23], outline=(150, 34, 30), width=10)
    # The pin of the reel goes through the middle.
    around(im, (c, c), 176, 'HEARTS OF TIN', 'limelight', 70, (150, 34, 30), 90, gap=3)
    text(d, (c, 340), 'LAST REEL', 'barlow700', 74, INK)
    text(d, (c, 412), 'the end?', 'caveat700', 72, (40, 50, 120), turn=4, im=im)
    return im


def film(w=2048, h=144):
    """He loves her. He is made of tin."""
    im = Image.new('RGB', (w, h), (34, 22, 20))
    d = ImageDraw.Draw(im)
    n = 14
    for i in range(n):
        x0, x1 = w * i / n + 6, w * (i + 1) / n - 6
        cx, cy = (x0 + x1) / 2, h / 2
        d.rectangle([x0, 26, x1, h - 27], fill=(232, 190, 118) if i % 3 else (214, 162, 96))
        dark = (62, 36, 28)
        near = i / (n - 1)
        # He comes closer in every picture.
        a, b = cx - 40 + near * 14, cx + 40 - near * 14
        d.rounded_rectangle([a - 15, cy - 20, a + 15, cy + 6], 4, fill=dark)
        d.line([(a, cy - 20), (a, cy - 32)], fill=dark, width=4)
        d.rectangle([a - 11, cy + 9, a + 11, cy + 40], fill=dark)
        for q in (-6, 6):
            d.ellipse([a + q - 4, cy - 12, a + q + 4, cy - 4], fill=(255, 236, 180))
        d.ellipse([b - 13, cy - 22, b + 13, cy + 6], fill=dark)
        d.polygon([(b, cy), (b + 20, cy + 40), (b - 20, cy + 40)], fill=dark)
        if i > n * .55:
            for q in (-1, 1):
                d.ellipse([cx + q * 6 - 7, 34, cx + q * 6 + 7, 48], fill=RED)
            d.polygon([(cx - 13, 43), (cx + 13, 43), (cx, 58)], fill=RED)
    for i in range(w // 32):
        for y in (12, h - 13):
            d.rounded_rectangle([i * 32 + 8, y - 6, i * 32 + 24, y + 6], 3, fill=(244, 238, 224))
    return im


def dial_cuckoo(w=512, h=512):
    im = Image.new('RGB', (w, h), (58, 32, 20))
    d = ImageDraw.Draw(im)
    c = w / 2
    d.ellipse([8, 8, w - 9, h - 9], fill=(92, 52, 28), outline=(230, 196, 130), width=8)
    d.ellipse([128, 128, w - 129, h - 129], fill=(72, 40, 24), outline=(230, 196, 130), width=5)
    for i, t in enumerate(('XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI')):
        a = math.radians(90 - i * 30)
        text(d, (c + math.cos(a) * 184, c - math.sin(a) * 184), t, 'cinzel800', 54, (252, 238, 206), turn=-i * 30 if i not in (4, 5, 6, 7, 8) else 180 - i * 30, im=im)
    return im


def rent(w=320, h=192):
    im = Image.new('RGB', (w, h), (252, 246, 230))
    d = ImageDraw.Draw(im)
    d.rectangle([8, 8, w - 9, h - 9], outline=RED, width=10)
    text(d, (w / 2, 66), 'FOR', 'barlow700', 84, RED)
    text(d, (w / 2, 134), 'RENT', 'barlow700', 96, RED)
    return im


def dial_station(w=640, h=640):
    """The station's own time."""
    im = Image.new('RGB', (w, h), (252, 251, 246))
    d = ImageDraw.Draw(im)
    c = w / 2
    for i in range(60):
        a = math.radians(i * 6)
        big = i % 5 == 0
        x0, x1 = (.60 if big else .82) * c, .92 * c
        d.line([(c + math.sin(a) * x0, c - math.cos(a) * x0), (c + math.sin(a) * x1, c - math.cos(a) * x1)], fill=(20, 22, 28), width=17 if big else 6)
    text(d, (c, c + 74), 'NIGHT TRAIN', 'barlow700', 42, (150, 34, 30))
    return im


def belt(w=1280, h=160):
    """Embroidered for the festival: a flower for each year she won."""
    im = Image.new('RGB', (w, h), (182, 28, 34))
    d = ImageDraw.Draw(im)
    for y in (12, h - 13):
        d.line([(0, y), (w, y)], fill=(250, 200, 70), width=9)
    zig = [(i * 20, 34 if i % 2 else 24) for i in range(w // 20 + 1)]
    d.line(zig, fill=(250, 240, 214), width=5)
    d.line([(x, h - y) for x, y in zig], fill=(250, 240, 214), width=5)
    n = 9
    for i in range(n):
        x, y = w * (i + .5) / n, h / 2
        for q in (-1, 1):
            d.polygon([(x + q * 30, y), (x + q * 54, y - 17), (x + q * 68, y), (x + q * 54, y + 17)], fill=(56, 142, 66))
        star(d, x, y, 36, 15, 7, (252, 250, 240), i * 9)
        for a in range(6):
            px, py = x + math.cos(a * 1.047) * 8, y + math.sin(a * 1.047) * 8
            d.ellipse([px - 4, py - 4, px + 4, py + 4], fill=(246, 190, 44))
    return im


def label_cheese(w=512, h=512):
    im = aged(w, h, 88, (252, 240, 206), (214, 176, 112), .1)
    d = ImageDraw.Draw(im)
    c, red = w / 2, (182, 28, 34)
    d.ellipse([6, 6, w - 7, h - 7], fill=red)
    d.ellipse([110, 110, w - 111, h - 111], fill=(252, 240, 206))
    around(im, (c, c), 194, 'CHEESE FESTIVAL', 'barlow700', 72, (255, 240, 200), 90, gap=3)
    around(im, (c, c), 200, 'STILLWATER', 'barlow700', 62, (255, 214, 96), 270, True, gap=5)
    text(d, (c, c - 24), '87th', 'cinzel800', 94, red)
    text(d, (c, c + 62), 'AND LAST', 'barlow700', 52, INK)
    return im


def ticket(w=1024, h=512):
    """Somebody has punched it exactly where it said where to."""
    im = aged(w, h, 89, (240, 206, 140), (176, 120, 62), .22)
    d = ImageDraw.Draw(im)
    green = (24, 84, 74)
    d.rectangle([22, 22, w - 23, h - 23], outline=green, width=9)
    d.rectangle([22, 22, w - 23, 130], fill=green)
    text(d, (w / 2, 78), 'NIGHT TRAIN', 'limelight', 92, (252, 236, 196))
    text(d, (70, 178), 'FROM', 'barlow700', 40, green, 'lm')
    text(d, (70, 238), 'STILLWATER', 'barlow700', 84, INK, 'lm')
    text(d, (560, 178), 'TO', 'barlow700', 40, green, 'lm')
    d.line([(560, 268), (w - 70, 268)], fill=INK, width=4)
    d.rectangle([22, 300, w - 23, 308], fill=green)
    text(d, (70, 390), 'ONE WAY', 'barlow700', 146, RED, 'lm')
    text(d, (w - 66, 356), 'No. 00042', 'barlow700', 54, INK, 'rm')
    text(d, (w - 66, 428), 'NO QUESTIONS', 'barlow700', 46, green, 'rm')
    # What is left of the place: a bit of its first letter and a bit of its last.
    text(d, (612, 232), 'S', 'barlow700', 84, INK)
    text(d, (906, 232), 'E', 'barlow700', 84, INK)
    for x, y in ((676, 228), (760, 214), (842, 230)):
        d.ellipse([x - 51, y - 51, x + 51, y + 51], fill=(126, 84, 44))
        d.ellipse([x - 46, y - 46, x + 46, y + 46], fill=(26, 20, 20))
    return im


DRAWN = {
    'survey': survey, 'plans': plans, 'cableway': cableway, 'page0': lambda: page(0), 'page1': lambda: page(1), 'seed': label_seed, 'oil': label_oil,
    'bottle': label_bottle, 'pills': label_pills, 'soap': label_soap, 'tape': label_tape, 'dressing': label_dressing, 'battery': label_battery,
    'lunch': label_lunch, 'memo': memo, 'portrait': portrait, 'month': label_month, 'tag0': lambda: tag(0), 'tag1': lambda: tag(1), 'tag2': lambda: tag(2),
    'plaster0': lambda: plaster(0), 'plaster1': lambda: plaster(1), 'time': label_time, 'ruler': ruler, 'kit': label_kit,
    'forks': label_forks,
    'carton': carton, 'half': tag_half, 'queue': queue, 'perfume': label_perfume, 'enamel': enamel, 'reel': label_reel, 'film': film,
    'cuckoo': dial_cuckoo, 'rent': rent, 'station': dial_station, 'belt': belt, 'cheese': label_cheese, 'ticket': ticket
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
