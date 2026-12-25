"""Shop signs, posters, street names, railings and marks of the town: one atlas with alpha.

    python -I town_signs.py <folder with cinzel800.ttf, josefin700.ttf and limelight.ttf> <out folder> [preview.jpg]

The fonts are Cinzel, Josefin Sans and Limelight (SIL Open Font License, npm @fontsource/…).
"""
import json
import math
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import numpy as np
from PIL import Image, ImageDraw

import hotel_signs
import power_signs as ps
from decals import CREAM, INK, ORANGE, YELLOW, blot, field, leak, poster, scrawl, step, stripes, text
from power_signs import Shelves, fit, font, plate, words, write

WINE, BOTTLE, NAVY, TEAL, GOLD, ROSE, SKY, MUD, CHEESE, MILK = ((122, 32, 38), (30, 70, 56), (28, 46, 84), (44, 104, 108), (214, 172, 88), (206, 112, 110),
                                                               (112, 158, 178), (92, 66, 46), (240, 196, 74), (246, 240, 222))

SCALE = .8


def board(name, what, base, ink, face='limelight', w=372, h=80, edge=None):
    """A shop's board: its name, and small below what one gets there."""
    im = Image.new('RGBA', (w, h), (*base, 255))
    d = ImageDraw.Draw(im)
    d.rectangle([4, 4, w - 5, h - 5], outline=(*(edge or ink), 255), width=3)
    big, small = fit(name, face, h * .54, w - 34)[0].getbbox(name), fit(what, 'josefin700', h * .22, w - 50)[0].getbbox(what)
    gap = h * .10
    y = (h - (big[3] - big[1]) - (small[3] - small[1]) - gap) / 2
    y = write(d, name, w / 2, y, face, h * .54, ink, w - 34)
    write(d, what, w / 2, y + gap, 'josefin700', h * .22, ink, w - 50)
    return im


def street(name):
    im = Image.new('RGBA', (252, 58), (*NAVY, 255))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([4, 4, 247, 53], 7, outline=(*MILK, 255), width=3)
    write(d, name, 126, 17, 'josefin700', 27, MILK, 224)
    return im


def sale():
    """What hangs in every window of the department store."""
    w, h = 200, 290
    im = Image.new('RGBA', (w, h), (20, 19, 20, 255))
    d = ImageDraw.Draw(im)
    y = write(d, 'BLACK', w / 2, 24, 'limelight', 52, CHEESE, w - 24)
    y = write(d, 'FRIDAY', w / 2, y + 10, 'limelight', 52, CHEESE, w - 24)
    d.rectangle([20, y + 14, w - 21, y + 17], fill=(*CHEESE, 255))
    y = write(d, 'EVERYTHING', w / 2, y + 34, 'josefin700', 28, MILK, w - 30)
    y = write(d, 'MUST GO.', w / 2, y + 9, 'josefin700', 28, MILK, w - 30)
    y = write(d, 'SO DID WE.', w / 2, y + 26, 'josefin700', 24, ORANGE, w - 30)
    return im


def tin():
    """The film that has been on for forty years: two machines and a very small heart."""
    w, h = 230, 330
    im = Image.new('RGBA', (w, h), (*WINE, 255))
    d = ImageDraw.Draw(im)
    d.ellipse([34, 74, w - 35, 236], fill=(232, 176, 96, 255))
    for s in (-1, 1):
        x = w / 2 + s * 40
        d.rounded_rectangle([x - 27, 150, x + 27, 238], 8, fill=(*INK, 255))
        d.rounded_rectangle([x - 21, 110, x + 21, 146], 9, fill=(*INK, 255))
        d.ellipse([x - s * 9 - 5, 122, x - s * 9 + 5, 132], fill=(250, 90, 60, 255))
        d.line([(x, 110), (x + s * 6, 92)], fill=(*INK, 255), width=3)
    x, y = w / 2, 100
    d.ellipse([x - 9, y - 8, x, y + 1], fill=(200, 30, 40, 255))
    d.ellipse([x, y - 8, x + 9, y + 1], fill=(200, 30, 40, 255))
    d.polygon([(x - 9, y - 2), (x + 9, y - 2), (x, y + 10)], fill=(200, 30, 40, 255))
    write(d, 'HEARTS OF TIN', w / 2, 24, 'limelight', 34, MILK, w - 26)
    write(d, 'A LOVE STORY IN', w / 2, 256, 'josefin700', 22, MILK, w - 30)
    write(d, 'THREE VOLTS', w / 2, 284, 'limelight', 30, CHEESE, w - 30)
    d.rectangle([0, 0, w - 1, h - 1], outline=(*GOLD, 255), width=6)
    return im


def rust():
    w, h = 230, 330
    im = Image.new('RGBA', (w, h), (26, 54, 62, 255))
    d = ImageDraw.Draw(im)
    for i in range(46):
        x = (i * 53) % w
        y = (i * 97) % 220
        d.line([(x, y), (x - 9, y + 26)], fill=(96, 140, 150, 255), width=2)
    d.pieslice([54, 120, w - 55, 232], 180, 360, fill=(*ORANGE, 255))
    d.line([(w / 2, 172), (w / 2, 246)], fill=(*MILK, 255), width=6)
    d.rounded_rectangle([w / 2 - 24, 206, w / 2 + 24, 250], 7, fill=(*INK, 255))
    d.ellipse([w / 2 - 6, 216, w / 2 + 6, 228], fill=(250, 90, 60, 255))
    write(d, 'RUST', w / 2, 26, 'limelight', 66, MILK, w - 30)
    write(d, 'HE FORGOT', w / 2, 262, 'josefin700', 24, MILK, w - 30)
    write(d, 'HIS UMBRELLA', w / 2, 290, 'josefin700', 24, MILK, w - 30)
    d.rectangle([0, 0, w - 1, h - 1], outline=(*GOLD, 255), width=6)
    return im


def marquee():
    """Loose letters on a white board. Some have fallen off."""
    w, h = 560, 128
    im = Image.new('RGBA', (w, h), (*MILK, 255))
    d = ImageDraw.Draw(im)
    for y in (43, 86):
        d.line([(0, y), (w, y)], fill=(190, 182, 160, 255), width=2)
    for t, y, s in (('N0W SH0WING', 9, 30), ('HEARTS OF TIN', 51, 34), ('TODAY · TOMORROW · FOREVER', 95, 28)):
        write(d, t, w / 2, y, 'josefin700', s, (30, 28, 28) if y != 51 else (170, 34, 34), w - 30)
    d.rectangle([0, 0, w - 1, h - 1], outline=(*INK, 255), width=5)
    return im


def departures():
    w, h = 430, 250
    im = Image.new('RGBA', (w, h), (22, 26, 30, 255))
    d = ImageDraw.Draw(im)
    write(d, 'DEPARTURES', w / 2, 14, 'josefin700', 30, CHEESE, w - 40)
    for i, (at, to, how) in enumerate((('05:15', 'CRESTA', 'LATE'), ('06:15', 'MILAN', 'VERY LATE'), ('07:15', 'PARIS', 'IN A DITCH'), ('NEVER', 'NIGHT TRAIN', 'WON\'T STOP'))):
        y = 60 + i * 45
        d.rectangle([12, y, w - 13, y + 38], fill=(34, 40, 46, 255))
        f = font('josefin700', 22)
        d.text((22, y + 9), at, font=f, fill=(*MILK, 255))
        d.text((112, y + 9), to, font=f, fill=(*MILK, 255))
        g, _ = fit(how, 'josefin700', 22, 142)
        d.text((w - 22 - g.getlength(how), y + 9), how, font=g, fill=(*ORANGE, 255))
    d.rectangle([0, 0, w - 1, h - 1], outline=(110, 112, 110, 255), width=6)
    return im


def cow():
    w, h = 176, 236
    im = Image.new('RGBA', (w, h), (*MILK, 255))
    d = ImageDraw.Draw(im)
    write(d, 'LOST', w / 2, 14, 'limelight', 46, INK, w - 30)
    # A cow, badly drawn by somebody who misses her.
    d.rounded_rectangle([44, 90, 128, 134], 14, outline=(*INK, 255), width=4)
    d.ellipse([22, 78, 56, 108], outline=(*INK, 255), width=4)
    for x in (54, 72, 100, 118):
        d.line([(x, 132), (x, 162)], fill=(*INK, 255), width=4)
    d.ellipse([66, 96, 88, 114], fill=(*INK, 255))
    d.ellipse([98, 108, 114, 124], fill=(*INK, 255))
    d.line([(128, 98), (146, 86), (142, 116)], fill=(*INK, 255), width=3)
    write(d, 'ANSWERS TO', w / 2, 178, 'josefin700', 20, INK, w - 30)
    write(d, '"MOO"', w / 2, 200, 'josefin700', 26, WINE, w - 30)
    return im


def mural():
    """An old advertisement painted on a whole wall. The rain has had most of it."""
    w, h = 500, 330
    im = Image.new('RGBA', (w, h), (*NAVY, 255))
    d = ImageDraw.Draw(im)
    d.pieslice([24, 52, 224, 252], 32, 328, fill=(*CHEESE, 255))
    for x, y, r in ((96, 112, 17), (138, 190, 21), (70, 178, 12), (150, 88, 10), (104, 218, 9)):
        d.ellipse([x - r, y - r, x + r, y + r], fill=(206, 158, 44, 255))
    y = write(d, 'STILLWATER', 362, 52, 'limelight', 50, MILK, 256)
    y = write(d, 'CHEESE', 362, y + 14, 'limelight', 76, CHEESE, 256)
    write(d, 'EAT IT BEFORE', 362, y + 26, 'josefin700', 34, MILK, 250)
    write(d, 'IT EATS YOU', 362, y + 66, 'josefin700', 34, MILK, 250)
    d.rectangle([8, 8, w - 9, h - 9], outline=(*MILK, 255), width=6)
    a = np.asarray(im).copy()
    n = field(w, h, 31, 1.4, 2) + .5 * (field(w, h, 77, 1.2, 9) - .5)
    a[..., 3] = (255 * (.30 + .62 * step(n, .30, .62))).astype(np.uint8)
    return Image.fromarray(a)


def clock(w=190):
    k = 2
    s = w * k
    im = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([3, 3, s - 4, s - 4], fill=(*MILK, 255), outline=(*INK, 255), width=18)
    c = s / 2
    for i in range(12):
        a = math.tau * i / 12
        wide = 15 if i % 3 == 0 else 8
        d.line([(c + c * .66 * math.sin(a), c - c * .66 * math.cos(a)), (c + c * .84 * math.sin(a), c - c * .84 * math.cos(a))], fill=(*INK, 255), width=wide)
    for a, r, wide in ((math.radians(157.5), .50, 20), (math.radians(90), .74, 13)):      # a quarter past five
        d.line([(c - c * .12 * math.sin(a), c + c * .12 * math.cos(a)), (c + c * r * math.sin(a), c - c * r * math.cos(a))], fill=(*INK, 255), width=wide)
    d.ellipse([c - 14, c - 14, c + 14, c + 14], fill=(*INK, 255))
    return im.resize((w, w), Image.LANCZOS)


def lux():
    """Three tall letters for the tower over the cinema's door."""
    w, h = 150, 460
    im = Image.new('RGBA', (w, h), (*WINE, 255))
    d = ImageDraw.Draw(im)
    for i, c in enumerate('LUX'):
        f = font('limelight', 138)
        b = f.getbbox(c)
        d.text(((w - b[0] - b[2]) / 2, 22 + i * 144 - b[1]), c, font=f, fill=(*MILK, 255))
    d.rectangle([5, 5, w - 6, h - 6], outline=(*CHEESE, 255), width=7)
    return im.resize((108, 330), Image.LANCZOS)


SHOPS = {
    'bakery': ('LOAF & ORDER', 'BAKERY', MUD, CHEESE), 'barber': ('SHEAR PANIC', 'BARBER', MILK, WINE), 'shoes': ('SOLE SURVIVOR', 'SHOES', BOTTLE, MILK),
    'cafe': ('CAFÉ AU REVOIR', 'COFFEE · CAKE · GOODBYE', WINE, MILK), 'watches': ('SECOND HAND', 'NEW WATCHES ONLY', NAVY, GOLD), 'toys': ('BATTERIES', 'NOT INCLUDED · TOYS', ORANGE, MILK),
    'pharmacy': ('SIDE EFFECTS', 'PHARMACY', MILK, BOTTLE), 'dentist': ('THE TOOTH HURTS', 'DENTIST', SKY, INK), 'travel': ('GET LOST', 'TRAVEL AGENCY', TEAL, MILK),
    'lawyer': ('LOOPHOLE & SONS', 'LAWYERS', INK, GOLD), 'ski': ('DOWNHILL FROM HERE', 'SKIS', SKY, NAVY), 'flowers': ('LATE BLOOMERS', 'FLOWERS', ROSE, MILK),
    'hats': ('HATTITUDE', 'HATS', NAVY, CHEESE), 'bank': ('BANK OF STILLWATER', 'YOUR MONEY WAS SAFE WITH US', MILK, INK), 'police': ('POLICE', 'BACK IN FIVE MINUTES', NAVY, MILK),
    'inn': ('THE LAST COW', 'INN', BOTTLE, CHEESE), 'grave': ('LAST IN LINE', 'UNDERTAKER', INK, MILK), 'rain': ('DRY HUMOUR', 'UMBRELLAS', TEAL, CHEESE),
    'piano': ('SCALES', 'PIANOS & FISH', WINE, CHEESE), 'butcher': ('NICE TO MEAT YOU', 'BUTCHER', MILK, WINE),
}
STREETS = {'main_street': 'MAIN STREET', 'wall_street': 'WALL STREET', 'cow_lane': 'COW LANE', 'the_square': 'THE SQUARE', 'fondue_lane': 'FONDUE LANE', 'mill_lane': 'THE QUAY'}


def main():
    ps.FONTS['at'] = hotel_signs.FONTS['at'] = sys.argv[1]
    out = sys.argv[2]
    sheets = []

    class Pile:
        @staticmethod
        def put(name, im, wear=.35):
            if name != 'rail':      # Drawn large, kept smaller: all of it has to fit on one sheet.
                im = im.resize((round(im.width * SCALE), round(im.height * SCALE)), Image.LANCZOS)
            sheets.append((name, im, wear))
    A = Pile
    # What a lift station wears (level.py).
    A.put('hazard', stripes(700, 50), .26)
    A.put('l5', text('L5', 104, CREAM, True), .24)
    A.put('lastlift', text('LAST LIFT', 104, CREAM), .22)
    A.put('cresta', text('CRESTA 2140 M', 64, CREAM), .2)
    # The big ones.
    A.put('lux', lux(), .06)
    A.put('mural', mural(), 0)
    A.put('festival', board('87TH STILLWATER CHEESE FESTIVAL', 'NOBODY LEAVES HUNGRY · NOBODY LEAVES', WINE, CHEESE, w=640, h=112), .05)
    A.put('stillwater', plate([('STILLWATER', 90)], 470, 112, NAVY, MILK), .06)
    A.put('works', board('STILLWATER CHEESE WORKS', 'SINCE 1871 · FULL OF HOLES', CHEESE, MUD, w=560, h=112), .07)
    A.put('marquee', marquee(), .08)
    A.put('galerie', words('GALERIE STILLWATER', 'limelight', 84, GOLD, 3), .03)
    A.put('departures', departures(), .08)
    A.put('film1', tin(), .04)
    A.put('film2', rust(), .05)
    A.put('poster1', poster('CRESTA', 'WHERE THE AIR IS CLEAR', (92, 150, 152), [(58, 110, 118), (44, 84, 84), (34, 58, 56)], 1), .07)
    A.put('poster2', poster('LAST LIFT 18:00', 'DO NOT BE LATE', (214, 140, 82), [(166, 88, 60), (112, 62, 52), (66, 44, 44)], 2), .09)
    A.put('sale', sale(), .04)
    A.put('cow', cow(), .10)
    A.put('danger', ps.plate([('KEEP OUT', 40), ('WARDENS ACTIVE', 24), ('PERICOLO', 22)], 220, 150, YELLOW, INK), .10)
    A.put('rail', hotel_signs.railing(224), 0)
    A.put('clock', clock(), .05)
    A.put('fondue', plate([('THE WORLD\'S LARGEST FONDUE', 34), ('SERVES 4000 · PLEASE DO NOT SWIM', 24, WINE)], 420, 112, MILK, INK), .05)
    A.put('crossing', plate([('THE TRAIN DOES NOT STOP', 30, (176, 36, 30)), ('NOT EVEN FOR YOU', 26)], 380, 104, MILK, INK), .05)
    A.put('ask', plate([('TRAIN WON\'T STOP?', 34, (176, 36, 30)), ('COMPLAIN AT THE SIGNAL BOX', 25)], 390, 104, MILK, INK), .05)
    A.put('lever', plate([('SIGNAL ON RED: TRAIN STOPS', 26, (176, 36, 30)), ('DRIVER GETS GRUMPY', 25)], 380, 100, YELLOW, INK), .06)
    A.put('arches', plate([('THE ARCHES', 44)], 320, 76, BOTTLE, MILK), .07)
    A.put('closed', plate([('TUNNEL CLOSED', 34), ('MOUNTAIN INSIDE', 28)], 320, 116, YELLOW, INK), .10)
    for k, (name, what, base, ink) in SHOPS.items():
        A.put(k, board(name, what, base, ink), .05)
    for k, name in STREETS.items():
        A.put(k, street(name), .08)
    A.put('arrow', scrawl([[(20, 80), (210, 74)], [(150, 24), (214, 74), (156, 128)]], 236, 150, ORANGE), .1)
    A.put('zebra', Image.new('RGBA', (90, 270), (*CREAM, 235)), .46)
    A.put('dash', Image.new('RGBA', (44, 270), (*CREAM, 235)), .42)
    A.put('oil', blot(190, 70, (20, 18, 16)), 0)
    for i in range(3):
        A.put(f'leak{i}', leak(130, 270, 40 + i * 3), 0)
    A = Shelves()
    for name, im, wear in sorted(sheets, key=lambda s: -s[1].height):
        A.put(name, im, wear)
    A.im.save(f'{out}/town_c.webp', quality=62, method=6)
    json.dump(A.at, open(f'{out}/town.json', 'w'))
    print(len(A.at), 'signs, used height', max(r[0] + r[1] for r in A.rows), 'of', A.im.height)
    if len(sys.argv) > 3:
        bg = Image.new('RGBA', A.im.size, (120, 112, 104, 255))
        bg.alpha_composite(A.im)
        bg.convert('RGB').save(sys.argv[3], quality=88)


if __name__ == '__main__':
    main()
