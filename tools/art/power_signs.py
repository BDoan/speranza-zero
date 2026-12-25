"""Signs, posters, stains, gratings and wire mesh of the machine hall inside the dam: one atlas with alpha.

    python -I power_signs.py <folder with josefin700.ttf and limelight.ttf> <out folder> [preview.jpg]

The fonts are Josefin Sans and Limelight (SIL Open Font License, npm @fontsource/josefin-sans and @fontsource/limelight).
"""
import json
import math
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from decals import CREAM, INK, ORANGE, YELLOW, Atlas, blot, field, leak, scrawl, step, stripes

GREEN, OXBLOOD, SEA, NIGHT, CHALK = (38, 78, 66), (128, 40, 32), (96, 142, 132), (24, 34, 36), (226, 226, 214)
FONTS = {}


class Shelves(Atlas):
    """Places every picture on the first row that still has room for it."""

    def __init__(self):
        super().__init__()
        self.rows = []

    def put(self, name, im, wear=.35, seed=None):
        w, h = im.size
        row = next((r for r in self.rows if r[2] + w <= self.im.width and h <= r[1]), None)
        if row is None:
            row = [sum(r[1] + 6 for r in self.rows), h, 0]
            self.rows.append(row)
        self.x, self.y, self.row = row[2], row[0], 0
        super().put(name, im, wear, seed)
        row[2] += w + 6


def font(name, size):
    return ImageFont.truetype(f'{FONTS["at"]}/{name}.ttf', size)


def fit(t, name, size, width):
    f = font(name, size)
    while f.getlength(t) > width:
        size -= 1
        f = font(name, size)
    return f, size


def write(d, t, x, y, name, size, ink, width):
    """One line of text, centred on x; returns how far down it reaches."""
    f, s = fit(t, name, size, width)
    b = f.getbbox(t)
    d.text((x - (b[0] + b[2]) / 2, y - b[1]), t, font=f, fill=(*ink, 255))
    return y + b[3] - b[1]


def plate(lines, w, h, base, ink, edge=None, name='josefin700', gap=.30, pad=26):
    """An enamel sign. Every line: text, size and maybe another colour."""
    im = Image.new('RGBA', (w, h), (*base, 255))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([6, 6, w - 7, h - 7], 10, outline=(*(edge or ink), 255), width=5)
    boxes = []
    for t, s, *c in lines:
        f, s = fit(t, name, s, w - pad * 2)
        b = f.getbbox(t)
        boxes.append((t, f, b, c[0] if c else ink, s * gap))
    y = (h - sum(b[3] - b[1] for _, _, b, _, _ in boxes) - sum(g for *_, g in boxes[:-1])) / 2
    for t, f, b, c, g in boxes:
        d.text(((w - b[0] - b[2]) / 2, y - b[1]), t, font=f, fill=(*c, 255))
        y += b[3] - b[1] + g
    for x, yy in ((16, 16), (w - 17, 16), (16, h - 17), (w - 17, h - 17)):
        d.ellipse([x - 4, yy - 4, x + 4, yy + 4], fill=(70, 66, 60, 255))
    return im


def words(t, name, size, color, spacing=0, pad=8):
    f = font(name, size)
    b = f.getbbox(t)
    im = Image.new('RGBA', (int(sum(f.getlength(c) + spacing for c in t) - spacing) + pad * 2, b[3] - b[1] + pad * 2), (*color, 0))
    d, x = ImageDraw.Draw(im), pad
    for c in t:
        d.text((x, pad - b[1]), c, font=f, fill=(*color, 255))
        x += f.getlength(c) + spacing
    return im


def helmet(d, x, y, s, color, ink=INK):
    """A hard hat, seen from the side; (x, y) is the middle of its brim."""
    d.pieslice([x - s * .80, y - s * .92, x + s * .72, y + s * .92], 180, 360, fill=(*color, 255))
    d.rounded_rectangle([x - s * .86, y - s * .10, x + s * 1.12, y + s * .06], s * .07, fill=(*color, 255))
    d.rounded_rectangle([x - s * .18, y - s * 1.0, x + s * .10, y - s * .12], s * .08, fill=tuple(int(c * .84) for c in color) + (255,))
    d.line([(x - s * .80, y - s * .12), (x + s * .72, y - s * .12)], fill=(*ink, 255), width=max(2, int(s * .05)))


def hat_poster():
    w, h = 230, 330
    im = Image.new('RGBA', (w, h), (*GREEN, 255))
    d = ImageDraw.Draw(im)
    for i in range(16):
        a, b = math.tau * i / 16, math.tau * (i + .5) / 16
        d.polygon([(w / 2, 172), (w / 2 + 300 * math.cos(a), 172 + 300 * math.sin(a)), (w / 2 + 300 * math.cos(b), 172 + 300 * math.sin(b))], fill=(48, 94, 80, 255))
    y = write(d, 'WEAR', w / 2, 24, 'limelight', 62, CREAM, w - 30)
    write(d, 'THE HAT', w / 2, y + 10, 'limelight', 62, YELLOW, w - 30)
    helmet(d, w / 2 - 6, 226, 66, YELLOW)
    write(d, 'IT IS THE ONLY THING', w / 2, 262, 'josefin700', 20, CREAM, w - 34)
    write(d, 'HE RESPECTS', w / 2, 288, 'josefin700', 24, CREAM, w - 34)
    d.rectangle([0, 0, w - 1, h - 1], outline=(*CREAM, 255), width=6)
    return im


def month_poster():
    """The employee of the month: something very large with a very small hat."""
    w, h = 230, 330
    im = Image.new('RGBA', (w, h), (*CREAM, 255))
    d = ImageDraw.Draw(im)
    y = write(d, 'EMPLOYEE', w / 2, 20, 'josefin700', 38, OXBLOOD, w - 36)
    write(d, 'OF THE MONTH', w / 2, y + 8, 'josefin700', 30, OXBLOOD, w - 36)
    d.rectangle([26, 88, w - 27, 262], fill=(*SEA, 255), outline=(*INK, 255), width=4)
    # Shoulders, a head without a neck, one red eye, and the hat.
    d.rounded_rectangle([44, 172, w - 45, 260], 26, fill=(74, 80, 74, 255))
    d.rounded_rectangle([82, 138, w - 83, 196], 14, fill=(92, 98, 90, 255))
    d.ellipse([104, 156, 126, 178], fill=(196, 44, 30, 255))
    d.ellipse([111, 162, 118, 169], fill=(255, 190, 160, 255))
    helmet(d, w / 2 - 2, 140, 25, YELLOW)
    for s in (-1, 1):
        d.rounded_rectangle([w / 2 + s * 74 - 17, 180, w / 2 + s * 74 + 17, 258], 8, fill=(60, 66, 60, 255))
    write(d, 'EVERY MONTH SINCE', w / 2, 274, 'josefin700', 20, INK, w - 34)
    write(d, 'HE LET THE OTHERS GO', w / 2, 298, 'josefin700', 20, INK, w - 34)
    d.rectangle([0, 0, w - 1, h - 1], outline=(*OXBLOOD, 255), width=6)
    return im


def accident():
    w, h = 340, 236
    im = Image.new('RGBA', (w, h), (*CREAM, 255))
    d = ImageDraw.Draw(im)
    d.rectangle([7, 7, w - 8, h - 8], outline=(*GREEN, 255), width=6)
    y = write(d, 'DAYS WITHOUT', w / 2, 26, 'josefin700', 36, GREEN, w - 50)
    write(d, 'AN ACCIDENT', w / 2, y + 8, 'josefin700', 36, GREEN, w - 50)
    d.rectangle([w / 2 - 44, 98, w / 2 + 44, 192], fill=(*INK, 255))
    write(d, '0', w / 2, 112, 'josefin700', 90, (224, 70, 44), 80)
    write(d, 'OUR RECORD: 1', w / 2, 203, 'josefin700', 20, GREEN, w - 60)
    return im


def swim():
    w = 210
    im = Image.new('RGBA', (w, w), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([4, 4, w - 5, w - 5], fill=(*CREAM, 255), outline=(176, 40, 30, 255), width=16)
    for k in range(3):
        d.line([(x, 138 + k * 18 + 6 * math.sin(x / 9 + k)) for x in range(44, 178, 3)], fill=(60, 110, 124, 255), width=6)
    d.ellipse([128, 86, 154, 112], fill=(*INK, 255))
    d.line([(124, 122), (78, 118), (52, 130)], fill=(*INK, 255), width=14, joint='curve')
    d.line([(118, 116), (96, 84), (66, 96)], fill=(*INK, 255), width=9, joint='curve')
    d.line([(38, 38), (w - 39, w - 39)], fill=(176, 40, 30, 255), width=14)
    return im


def volts():
    w, h = 226, 236
    im = Image.new('RGBA', (w, h), (*YELLOW, 255))
    d = ImageDraw.Draw(im)
    d.rectangle([7, 7, w - 8, h - 8], outline=(*INK, 255), width=6)
    d.polygon([(124, 24), (74, 92), (108, 92), (92, 142), (158, 68), (118, 68), (140, 24)], fill=(*INK, 255))
    y = write(d, '60 000 VOLTS', w / 2, 152, 'josefin700', 32, INK, w - 40)
    y = write(d, 'NOT A TOY', w / 2, y + 12, 'josefin700', 24, OXBLOOD, w - 40)
    return im


def menu():
    w, h = 240, 320
    im = Image.new('RGBA', (w, h), (*NIGHT, 255))
    a = np.asarray(im).copy()
    a[..., :3] = (a[..., :3] * (.8 + .7 * field(w, h, 77, 1.6, 2))[..., None]).clip(0, 255).astype(np.uint8)
    im = Image.fromarray(a)
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w - 1, h - 1], outline=(112, 78, 50, 255), width=12)
    y = write(d, 'MENU', w / 2, 30, 'limelight', 46, CHALK, w - 50)
    for i, (day, food) in enumerate((('MON', 'SOUP'), ('TUE', 'SOUP'), ('WED', 'MONDAY\'S SOUP'), ('THU', 'CHEF IS ILL'), ('FRI', 'CHEF IS SOUP'))):
        f = font('josefin700', 20)
        d.text((28, y + 22 + i * 42), day, font=f, fill=(236, 190, 90, 255))
        g, _ = fit(food, 'josefin700', 20, w - 116)
        d.text((90, y + 22 + i * 42), food, font=g, fill=(*CHALK, 255))
    return im


def clock(w=210):
    k = 2
    s = w * k
    im = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([4, 4, s - 5, s - 5], fill=(*CREAM, 255), outline=(*GREEN, 255), width=22)
    c = s / 2
    for i in range(60):
        a = math.tau * i / 60
        r0, wd = (.70, 12) if i % 5 == 0 else (.78, 4)
        d.line([(c + c * r0 * math.sin(a), c - c * r0 * math.cos(a)), (c + c * .84 * math.sin(a), c - c * .84 * math.cos(a))], fill=(*INK, 255), width=wd)
    # It stopped at the time of the last lift.
    for a, r, wd in ((math.tau * (6 / 12), .46, 18), (0.0, .70, 11)):
        d.line([(c - c * .12 * math.sin(a), c + c * .12 * math.cos(a)), (c + c * r * math.sin(a), c - c * r * math.cos(a))], fill=(*INK, 255), width=wd)
    d.ellipse([c - 14, c - 14, c + 14, c + 14], fill=(*OXBLOOD, 255))
    return im.resize((w, w), Image.LANCZOS)


def metal(alpha, w, seed, base=(120, 118, 112)):
    """Bare bars with rust, cut out by a mask."""
    c = np.ones((w, w, 3)) * base * (.72 + .5 * field(w, w, seed, 1.3, 6))[..., None]
    rust = step(field(w, w, seed + 1, 1.6, 4), .55, .85)[..., None]
    c = c * (1 - rust * .75) + np.array([122, 66, 32]) * rust * .75
    return Image.fromarray(np.dstack([c.clip(0, 255).astype(np.uint8), alpha]))


def grating(w=256):
    """One metre of walkway grating; all edges fit together."""
    k = 4
    im = Image.new('L', (w * k, w * k), 0)
    d = ImageDraw.Draw(im)
    s = w * k
    for i in range(26):
        x = s * i / 25
        d.rectangle([x - 6, 0, x + 6, s], fill=255)
    for i in range(6):
        y = s * i / 5
        d.rectangle([0, y - 9, s, y + 9], fill=255)
    return metal(np.asarray(im.resize((w, w), Image.LANCZOS)), w, 11, (132, 130, 124))


def mesh(w=256):
    """One metre of chain-link fence."""
    k = 4
    s = w * k
    im = Image.new('L', (s, s), 0)
    d = ImageDraw.Draw(im)
    n = 8
    for i in range(-n, n * 2 + 1):
        a = s * i / n
        d.line([(a, 0), (a + s, s)], fill=255, width=15)
        d.line([(a, 0), (a - s, s)], fill=255, width=15)
    return metal(np.asarray(im.resize((w, w), Image.LANCZOS)), w, 13, (150, 150, 144))


def ring(w, seed):
    y, x = np.mgrid[0:w, 0:w] / w - .5
    d = np.hypot(x, y) * 2 + (field(w, w, seed, 2.3, 1) - .5) * .8
    a = np.exp(-((d - .55) / .05) ** 2) * .8 + np.exp(-((d - .38) / .04) ** 2) * .5 + (d < .55) * .30
    return Image.fromarray(np.dstack([(np.ones((w, w, 3)) * (92, 78, 54)).astype(np.uint8), (np.clip(a, 0, 1) * 200).astype(np.uint8)]))


def main():
    FONTS['at'], out = sys.argv[1:3]
    A, todo = Shelves(), []
    put = lambda name, im, wear=.35: todo.append((name, im, wear))
    put('light', words('LIGHT FOR EVERYONE', 'limelight', 84, OXBLOOD, 11), .20)
    put('terms', words('* EXCEPT ON TUESDAYS', 'josefin700', 44, OXBLOOD, 4), .16)
    put('hall', plate([('MACHINE HALL', 72)], 560, 100, GREEN, CREAM), .05)
    put('control', plate([('CONTROL ROOM', 50)], 400, 78, GREEN, CREAM), .05)
    put('canteen', plate([('CANTEEN', 50)], 290, 78, GREEN, CREAM), .05)
    put('bunks', plate([('BUNKS', 50)], 230, 78, GREEN, CREAM), .05)
    put('lockers', plate([('LOCKERS', 50)], 280, 78, GREEN, CREAM), .05)
    put('stores', plate([('STORES', 50)], 260, 78, GREEN, CREAM), .05)
    put('workshop', plate([('WORKSHOP', 50)], 320, 78, GREEN, CREAM), .05)
    put('strong', plate([('STRONG ROOM', 54), ('NO ADMITTANCE. NOT EVEN YOU, BRAM.', 22)], 420, 116, OXBLOOD, CREAM), .05)
    put('cellar', plate([('TURBINE CELLAR', 50)], 420, 78, GREEN, CREAM), .06)
    put('lift', plate([('FREIGHT LIFT', 56), ('12 TONS, OR ONE BULWARK', 26)], 420, 118, YELLOW, INK), .06)
    put('road', plate([('UP TO THE ROAD', 50), ('104 STEPS. WE COUNTED.', 26)], 420, 118, GREEN, CREAM), .06)
    put('hands', plate([('EMPLOYEES MUST', 34), ('WASH THEIR WRENCHES', 34)], 380, 116, CREAM, GREEN), .08)
    put('switch', plate([('MAIN SWITCH', 58), ('DO NOT PULL. THIS MEANS YOU.', 26)], 420, 118, OXBLOOD, CREAM), .06)
    put('glass', plate([('DO NOT TAP', 34), ('ON THE LAKE', 34)], 250, 116, CREAM, OXBLOOD), .08)
    put('up', plate([('LOOK UP', 60), ('NO. HIGHER.', 28)], 280, 118, YELLOW, INK), .08)
    put('loud', plate([('SILENCE', 48), ('OR SHOUT, WE CAN\'T TELL', 24)], 330, 116, CREAM, GREEN), .08)
    put('accident', accident(), .05)
    small = lambda im: im.resize((im.width * 300 // im.height, 300), Image.LANCZOS)
    put('hat', small(hat_poster()), .06)
    put('month', small(month_poster()), .06)
    put('swim', swim(), .06)
    put('volts', volts(), .06)
    put('menu', small(menu()), .04)
    put('clock', clock(), .04)
    for i in (1, 2, 3, 4):
        put(f'n{i}', words(str(i), 'limelight', 148, CREAM), .22)
    for i, t in enumerate(('0 M', '5 M', '10 M', '15 M', '20 M', '24 M')):
        put(f'm{i}', words(t, 'josefin700', 76, CREAM), .20)
    put('likehat', scrawl([[(20, 24), (20, 110)], [(66, 24), (66, 110)], [(20, 68), (66, 68)], [(86, 110), (112, 24), (138, 110)], [(96, 80), (128, 80)], [(152, 24), (206, 24)], [(179, 24), (179, 110)],
                           [(238, 70), (300, 70)], [(238, 92), (300, 92)],
                           [(330, 52), (330, 48)], [(382, 52), (382, 48)], [(318, 80), (336, 100), (376, 100), (394, 80)]], 420, 118, ORANGE, 13), .08)
    put('arrow', scrawl([[(20, 66), (196, 60)], [(140, 18), (200, 60), (146, 106)]], 226, 114, ORANGE, 15), .08)
    put('hazard', stripes(640, 56, p=56), .22)
    put('grating', grating(236), 0)
    put('mesh', mesh(236), 0)
    for i in range(3):
        put(f'leak{i}', leak(130, 216, 110 + i * 3, (52, 46, 34)), 0)
    put('algae', leak(130, 216, 121, (44, 62, 40)), 0)
    put('oil', blot(200, 91, (20, 18, 16)), 0)
    put('ring', ring(200, 67), 0)
    # Tall ones first, so that the rows fill up.
    for name, im, wear in sorted(todo, key=lambda t: -t[1].height):
        A.put(name, im, wear)
    A.im.save(f'{out}/power_c.webp', quality=84, method=5)
    json.dump(A.at, open(f'{out}/power.json', 'w'))
    print(len(A.at), 'pictures, used height', A.rows[-1][0] + A.rows[-1][1])
    return A.im


if __name__ == '__main__':
    im = main()
    if len(sys.argv) > 3:
        bg = Image.new('RGBA', im.size, (120, 112, 104, 255))
        bg.alpha_composite(im)
        bg.convert('RGB').save(sys.argv[3], quality=88)
