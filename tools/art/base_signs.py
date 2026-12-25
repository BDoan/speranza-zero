"""Signs, notices and marks of the base above the valley: one atlas with alpha.

    python -I base_signs.py <folder with cinzel800.ttf, josefin700.ttf and limelight.ttf> <out folder> [preview.jpg]

The fonts are Cinzel, Josefin Sans and Limelight (SIL Open Font License, npm @fontsource/…).
"""
import json
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
from PIL import Image, ImageDraw

import hotel_signs
import power_signs as ps
from decals import CREAM, INK, ORANGE, YELLOW, blot, leak, poster, scrawl, stripes, text
from power_signs import Shelves, plate, write
from town_signs import BOTTLE, CHEESE, GOLD, MILK, MUD, NAVY, TEAL, WINE, board, rust, tin

RED = (176, 36, 30)
CHALK, SLATE, CORK, PAPER = (236, 232, 220), (38, 52, 50), (176, 128, 78), (240, 232, 208)


def days():
    """Somebody keeps count."""
    w, h = 300, 330
    im = Image.new('RGBA', (w, h), (*MILK, 255))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w, 62], fill=(*BOTTLE, 255))
    write(d, 'THIS STATION HAS WORKED', w / 2, 22, 'josefin700', 22, MILK, w - 26)
    d.rectangle([92, 78, w - 93, 206], fill=(*INK, 255))
    write(d, '0', w / 2, 92, 'limelight', 120, CHEESE, 110)
    write(d, 'DAYS WITHOUT AN EXPLOSION', w / 2, 224, 'josefin700', 24, INK, w - 26)
    write(d, 'OUR RECORD: 1 (GRANDMA WAS OUT)', w / 2, 262, 'josefin700', 20, RED, w - 26)
    write(d, 'ASK FOR YOUR FREE HELMET', w / 2, 292, 'josefin700', 18, MUD, w - 26)
    return im


def rules():
    w, h = 330, 420
    im = Image.new('RGBA', (w, h), (*WINE, 255))
    d = ImageDraw.Draw(im)
    d.rectangle([7, 7, w - 8, h - 8], outline=(*GOLD, 255), width=3)
    y = write(d, 'HOUSE RULES', w / 2, 28, 'limelight', 44, CHEESE, w - 40)
    for i, t in enumerate(('NO SHOOTING INDOORS', 'NO ROCKETS INDOORS EITHER', 'ARVID, THIS MEANS YOU', 'THE DOG OUTRANKS YOU', 'EAT THE LAST CHEESE,', 'BUY THE NEXT CHEESE', 'WE ARE NOT LOST. WE LIVE HERE.')):
        n = ('1 · ', '2 · ', '3 · ', '4 · ', '5 · ', '', '6 · ')[i]
        write(d, n + t, w / 2, y + 26 + i * 44 - (12 if i > 4 else 0), 'josefin700', 24, MILK, w - 44)
    return im


def menu():
    """The blackboard in the kitchen."""
    w, h = 270, 330
    im = Image.new('RGBA', (w, h), (*SLATE, 255))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w - 1, h - 1], outline=(120, 84, 50, 255), width=10)
    y = write(d, "GRANDMA'S", w / 2, 28, 'limelight', 34, CHALK, w - 50)
    for i, (t, c) in enumerate((('MONDAY: FONDUE', CHALK), ('TUESDAY: FONDUE', CHALK), ('WEDNESDAY: SURPRISE', CHEESE), ('(IT IS FONDUE)', CHEESE), ('THURSDAY: LEFTOVERS', CHALK), ('OF THE FONDUE', CHALK), ('SECONDS ARE MANDATORY', (240, 150, 120)))):
        write(d, t, w / 2, y + 24 + i * 32, 'josefin700', 21, c, w - 46)
    return im


def jobs():
    """A cork board full of notes: somebody always needs something."""
    w, h = 470, 330
    im = Image.new('RGBA', (w, h), (*CORK, 255))
    d = ImageDraw.Draw(im)
    for i in range(1300):
        x, y = (i * 7919) % w, (i * 104729) % h
        d.point((x, y), fill=(140, 96, 54, 255) if i % 2 else (204, 160, 108, 255))
    d.rectangle([0, 0, w - 1, h - 1], outline=(96, 64, 38, 255), width=12)

    def note(x, y, a, lines, base=PAPER, size=(130, 112)):
        n = Image.new('RGBA', size, (*base, 255))
        q = ImageDraw.Draw(n)
        for i, (t, s, c) in enumerate(lines):
            write(q, t, size[0] / 2, 16 + i * 22, 'josefin700', s, c, size[0] - 14)
        q.ellipse([size[0] / 2 - 5, 3, size[0] / 2 + 5, 13], fill=(*RED, 255))
        n = n.rotate(a, expand=True, resample=Image.BICUBIC)
        im.alpha_composite(n, (x, y))
    note(24, 26, 4, [('WANTED', 24, RED), ('ONE SANDWICH', 17, INK), ('REWARD:', 17, INK), ('A SANDWICH', 17, INK)])
    note(168, 22, -3, [('LOST', 24, RED), ('MY GOOD EYE', 17, INK), ('GREEN. BLINKS.', 16, INK), ('SEVA', 16, NAVY)], MILK)
    note(312, 30, 5, [('NEEDED', 24, RED), ('NUTS', 18, INK), ('ALSO BOLTS', 18, INK), ('BRAM', 16, NAVY)])
    note(40, 176, -4, [('WHO FED', 20, INK), ('THE DOG?', 20, INK), ('EVERYBODY.', 18, RED), ('AGAIN.', 18, RED)], (226, 210, 150))
    note(180, 170, 3, [('TO DO', 24, RED), ('LIVE', 18, INK), ('COME BACK', 18, INK), ('LUNCH', 18, INK)], MILK)
    note(318, 178, -5, [('DANCE CLASS', 19, WINE), ('EVERY ALARM', 17, INK), ('BRING SHOES', 17, INK), ('LUPE', 16, NAVY)])
    return im


def bones():
    """The dog's own flag."""
    w, h = 260, 170
    im = Image.new('RGBA', (w, h), (*WINE, 255))
    d = ImageDraw.Draw(im)
    x, y = w / 2, h / 2
    d.rounded_rectangle([x - 62, y - 13, x + 62, y + 13], 8, fill=(*MILK, 255))
    for sx in (-1, 1):
        for sy in (-1, 1):
            d.ellipse([x + sx * 66 - 20, y + sy * 15 - 19, x + sx * 66 + 20, y + sy * 15 + 19], fill=(*MILK, 255))
    d.rectangle([0, 0, w - 1, h - 1], outline=(*GOLD, 255), width=7)
    return im


def main():
    ps.FONTS['at'] = hotel_signs.FONTS['at'] = sys.argv[1]
    out = sys.argv[2]
    sheets = []

    def put(name, im, wear=.05):
        # Drawn large, kept smaller: all of it has to fit on one sheet.
        sheets.append((name, im.resize((round(im.width * .86), round(im.height * .86)), Image.LANCZOS), wear))
    put('hazard', stripes(700, 50), .26)
    put('station', board('CRESTA TOP STATION', '2140 M · NEXT STOP: TROUBLE', NAVY, MILK, w=760, h=128))
    put('l3', text('L3', 104, CREAM, True), .24)
    put('lift', plate([('LIFT 3 · GOING DOWN', 34), ('PLEASE COME BACK', 26)], 400, 104, BOTTLE, MILK))
    put('stash', board('LOST PROPERTY', 'FOUND BY US', CHEESE, MUD, w=400, h=92))
    put('bram', board("BRAM'S WORKSHOP", 'GUNS · VESTS · REGRETS', MUD, CHEESE, w=400, h=92))
    put('seva', board('DR. SEVA', 'IT ONLY HURTS IF YOU LOOK', MILK, (30, 96, 92), w=400, h=92))
    put('odile', board('RADIO ODILE', 'ALL ROBOTS · ALL THE TIME', WINE, MILK, w=400, h=92))
    put('kitchen', board("GRANDMA'S KITCHEN", 'WIPE YOUR FEET AND YOUR GUNS', TEAL, MILK, w=400, h=92))
    put('dog', plate([('BEWARE OF THE DOG', 34, RED), ('SIDE EFFECTS: LOVE', 28)], 380, 108, MILK, INK))
    put('crew', plate([('CREW ONLY', 36), ('YOU ARE THE CREW', 26)], 300, 104, YELLOW, INK))
    put('jump', plate([('IT IS 40 METRES DOWN', 28, RED), ('WE MEASURED IT WITH ARVID', 23)], 380, 100, MILK, INK))
    put('days', days())
    put('rules', rules())
    put('menu', menu(), .02)
    put('jobs', jobs(), 0)
    put('bones', bones(), .06)
    put('poster1', poster('STILLWATER', 'COME FOR THE CHEESE', (226, 164, 96), [(150, 92, 70), (110, 66, 60), (70, 48, 52)], 3), .07)
    put('poster2', poster('CRESTA', 'WHERE THE AIR IS CLEAR', (92, 150, 152), [(58, 110, 118), (44, 84, 84), (34, 58, 56)], 1), .07)
    put('film1', tin(), .04)
    put('film2', rust(), .05)
    put('arrow', scrawl([[(20, 80), (210, 74)], [(150, 24), (214, 74), (156, 128)]], 236, 150, ORANGE), .1)
    put('oil', blot(190, 70, (20, 18, 16)), 0)
    for i in range(3):
        put(f'leak{i}', leak(120, 250, 60 + i * 3), 0)
    A = Shelves()
    for name, im, wear in sorted(sheets, key=lambda s: -s[1].height):
        A.put(name, im, wear)
    A.im.save(f'{out}/base_c.webp', quality=66, method=6)
    json.dump(A.at, open(f'{out}/base.json', 'w'))
    print(len(A.at), 'signs, used height', max(r[0] + r[1] for r in A.rows), 'of', A.im.height)
    if len(sys.argv) > 3:
        bg = Image.new('RGBA', A.im.size, (120, 112, 104, 255))
        bg.alpha_composite(A.im)
        bg.convert('RGB').save(sys.argv[3], quality=88)


if __name__ == '__main__':
    main()
