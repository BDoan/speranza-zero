"""Signs, price tags, posters and pictures of the department store: one atlas with alpha.

    python -I store_signs.py <folder with josefin700.ttf and limelight.ttf> <out folder> [preview.jpg]

The fonts are Josefin Sans and Limelight (SIL Open Font License, npm @fontsource/josefin-sans and @fontsource/limelight).
"""
import json
import math
import random
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
from PIL import Image, ImageDraw

import hotel_signs
import power_signs as ps
from decals import INK, ORANGE, blot, leak
from power_signs import Shelves, plate, words, write
from town_signs import CHEESE, GOLD, MILK, NAVY, TEAL, WINE

RED, GREEN, PINK, NIGHT = (186, 36, 32), (30, 78, 62), (226, 120, 140), (20, 20, 26)
FIT = .80


def tag(lines, base=RED, ink=MILK, w=300, h=190):
    """A star-shaped shout of a price."""
    im = Image.new('RGBA', (w, h), (*base, 0))
    d = ImageDraw.Draw(im)
    n = 22
    d.polygon([(w / 2 + (w / 2 - 2) * (1 if i % 2 else .84) * math.cos(math.tau * i / n / 2), h / 2 + (h / 2 - 2) * (1 if i % 2 else .80) * math.sin(math.tau * i / n / 2)) for i in range(n * 2)], fill=(*base, 255))
    y = h * (.26 if len(lines) > 2 else .30)
    for t, s, *c in lines:
        y = write(d, t, w / 2, y, 'limelight', s, c[0] if c else ink, w * .74) + s * .24
    return im


def employee():
    """The best one, month after month."""
    w, h = 240, 300
    im = Image.new('RGBA', (w, h), (*MILK, 255))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w - 1, h - 1], outline=(*GOLD, 255), width=9)
    write(d, 'EMPLOYEE', w / 2, 22, 'limelight', 30, INK, w - 40)
    write(d, 'OF THE MONTH', w / 2, 52, 'josefin700', 20, INK, w - 40)
    d.rectangle([40, 82, w - 41, 226], fill=(*TEAL, 255))
    # It is a till.
    d.rounded_rectangle([72, 150, w - 73, 214], 8, fill=(120, 118, 110, 255), outline=(*INK, 255), width=4)
    d.polygon([(86, 150), (98, 108), (w - 99, 108), (w - 87, 150)], fill=(150, 148, 138, 255), outline=(*INK, 255))
    d.rectangle([104, 116, w - 105, 136], fill=(28, 60, 44, 255))
    for k in (-1, 1):
        d.ellipse([w / 2 + k * 16 - 5, 120, w / 2 + k * 16 + 5, 130], fill=(150, 240, 170, 255))
    d.arc([w / 2 - 16, 164, w / 2 + 16, 194], 20, 160, fill=(*INK, 255), width=5)
    write(d, 'SELF-CHECKOUT 3', w / 2, 238, 'josefin700', 20, RED, w - 40)
    write(d, 'NEVER ILL. NEVER RIGHT.', w / 2, 262, 'josefin700', 15, INK, w - 40)
    return im


def static(kind):
    """What a television shows when nobody is left to be on it."""
    w, h = 200, 140
    r = random.Random(kind)
    im = Image.new('RGBA', (w, h), (24, 34, 42, 255))
    d = ImageDraw.Draw(im)
    if kind == 0:
        for i, c in enumerate(((226, 226, 220), (214, 200, 70), (70, 190, 200), (80, 180, 90), (190, 80, 170), (200, 60, 50), (50, 70, 180))):
            d.rectangle([i * w / 7, 0, (i + 1) * w / 7, h * .74], fill=(*c, 255))
        d.rectangle([0, h * .74, w, h], fill=(*NIGHT, 255))
        write(d, 'PLEASE STAND BY', w / 2, h * .80, 'josefin700', 18, MILK, w - 20)
    elif kind == 1:
        for y in range(0, h, 4):
            for x in range(0, w, 4):
                v = r.randrange(40, 210)
                d.rectangle([x, y, x + 3, y + 3], fill=(v, v, min(255, v + 12), 255))
    else:
        # The shopping channel.
        d.rectangle([0, 0, w, h], fill=(150, 40, 60, 255))
        d.rounded_rectangle([54, 34, 146, 94], 6, fill=(214, 214, 206, 255), outline=(*INK, 255), width=3)
        d.rectangle([62, 42, 116, 86], fill=(40, 46, 52, 255))
        for i in range(4):
            d.ellipse([124, 42 + i * 12, 134, 52 + i * 12], fill=(90, 90, 86, 255))
        write(d, 'ONLY 1 LEFT!', w / 2, 8, 'limelight', 22, CHEESE, w - 20)
        write(d, 'CALL NOW', w / 2, 106, 'josefin700', 26, MILK, w - 20)
    return im


def main():
    ps.FONTS['at'] = hotel_signs.FONTS['at'] = sys.argv[1]
    out = sys.argv[2]
    sheets = []
    A = lambda name, im, wear=.015: sheets.append((name, im, wear))
    board = lambda t, sub='', w=420, h=96: plate([(t, 50), *([(sub, 22)] if sub else [])], w, h + (18 if sub else 0), GREEN, CHEESE, name='limelight' if not sub else 'josefin700')
    for i, t in enumerate(('FASHION', 'PATIENCE', 'BUTTER', 'BARGAINS')):
        A(f'good{i}', words(t, 'limelight', 70, GOLD, 10), .02)
    A('directory', plate([('3  BEDS · THE MANAGER', 30), ('2  HOME · TOYS · COMPLAINTS', 30), ('1  FASHION · PERFUME · HUSBANDS', 30), ('MOVING STAIRS MOVE WHEN BUSINESS DOES', 22, CHEESE)], 520, 210, GREEN, MILK, gap=.5))
    A('floor0', words('1', 'limelight', 110, WINE), .06)
    A('floor1', words('2', 'limelight', 110, WINE), .06)
    A('floor2', words('3', 'limelight', 110, WINE), .06)
    A('ladies', board('LADIES'))
    A('gents', board('GENTLEMEN'))
    A('perfume', board('PERFUME', 'YOU WILL NEED IT'))
    A('husbands', board('HUSBANDS', 'PLEASE COLLECT YOURS BEFORE 6 P.M.', 460))
    A('forgotten', plate([('HUSBANDS NOT COLLECTED', 27), ('GO INTO THE SALE', 27, RED)], 380, 96, MILK, INK))
    A('furniture', board('FURNITURE', 'SITTING COSTS EXTRA'))
    A('china', plate([('YOU BREAK IT,', 38), ('YOU EAT OFF IT', 38, RED)], 360, 116, MILK, INK))
    A('porcelain', board('PORCELAIN', 'NO BULLS'))
    A('toys', board('TOYS', 'CHILDREN AT THEIR OWN RISK'))
    A('tv', board('TELEVISION', 'NOTHING ON. AS ALWAYS'))
    A('beds', board('BEDS'))
    A('quiet', plate([('QUIET, PLEASE!', 42, RED), ('CUSTOMERS ARE TESTING', 25), ('THE MATTRESSES', 25)], 380, 150, MILK, INK))
    A('emperor', plate([('THE EMPEROR', 42), ('SLEEPS SIX. OR ONE, IF HE SNORES', 21)], 420, 108, WINE, CHEESE, name='josefin700'))
    A('jump', plate([('MATTRESSES TESTED', 32), ('FROM THE THIRD FLOOR', 32), ('IT WORKED TWICE', 24, RED)], 420, 140, MILK, INK))
    A('complaints', board('COMPLAINTS', 'YOU ARE NUMBER 9 412', 440))
    A('serving', plate([('NOW SERVING', 28, CHEESE), ('4', 84, ORANGE)], 230, 150, NIGHT, MILK))
    A('shred', plate([('PUT YOUR LETTER HERE', 25), ('IT WILL BE HANDLED', 25, RED)], 340, 88, MILK, INK))
    A('manager', plate([('THE MANAGER', 40), ('IS ALWAYS IN A MEETING', 22)], 360, 104, WINE, CHEESE))
    A('switch', plate([('BLACK FRIDAY', 48, CHEESE), ('DO NOT PULL BEFORE FRIDAY', 24)], 440, 118, NIGHT, MILK))
    A('staff', plate([('STAFF ONLY', 40, RED), ('SMILE BEFORE YOU LEAVE', 22)], 340, 104, MILK, INK))
    A('goods', plate([('GOODS IN', 44), ('EXCUSES OUT', 24)], 300, 108, GREEN, MILK))
    A('camera', plate([('SMILE!', 40, RED), ('THE CAMERA IS THE ONLY ONE', 21), ('WHO STILL WATCHES YOU', 21)], 380, 122, MILK, INK))
    A('checkout', board('CHECKOUT', 'UNEXPECTED ITEMS WELCOME'))
    A('basket', plate([('10 ITEMS OR FEWER', 34), ('MACHINES CAN COUNT', 22, RED)], 360, 96, MILK, INK))
    A('fitting', board('FITTING ROOMS', 'THE MIRROR IS NOT TO BLAME'))
    A('mind', plate([('DO NOT FEED', 32, RED), ('THE MANNEQUINS', 32), ('THEY REMEMBER YOU', 22)], 330, 136, MILK, INK))
    A('only', plate([('THE LAST ONE', 40, RED), ('IN THE WHOLE VALLEY', 26), ('SALE BEGINS WHEN THE BELL RINGS', 20)], 420, 136, MILK, INK))
    A('banner', words('BLACK FRIDAY', 'limelight', 104, MILK, 6), .02)
    A('sale', words('SALE', 'limelight', 120, MILK, 8), .02)
    A('half', tag([('HALF', 54), ('PRICE', 44)]))
    A('ninety', tag([('-90 %', 62), ('OF THE QUALITY', 25)], CHEESE, INK))
    A('last', tag([('LAST', 48), ('CHANCE', 40), ('EVER', 34, CHEESE)], NAVY))
    A('free', tag([('BUY 2,', 44), ('CARRY 2', 44)], PINK, INK))
    A('employee', employee())
    for i in range(3):
        A(f'tv{i}', static(i), 0)
    A('railing', hotel_signs.railing(224), 0)
    A('oil', blot(190, 70, (20, 18, 16)), 0)
    for i in range(2):
        A(f'leak{i}', leak(130, 270, 80 + i * 3), 0)
    # All of it has to fit on one sheet.
    sheets = [(name, im if name == 'railing' else im.resize((round(im.width * FIT), round(im.height * FIT)), Image.LANCZOS), wear) for name, im, wear in sheets]
    pile = Shelves()
    for name, im, wear in sorted(sheets, key=lambda s: -s[1].height):
        pile.put(name, im, wear)
    pile.im.save(f'{out}/store_c.webp', quality=70, method=6)
    json.dump(pile.at, open(f'{out}/store.json', 'w'))
    print(len(pile.at), 'signs, used height', max(r[0] + r[1] for r in pile.rows), 'of', pile.im.height)
    if len(sys.argv) > 3:
        bg = Image.new('RGBA', pile.im.size, (120, 112, 104, 255))
        bg.alpha_composite(pile.im)
        bg.convert('RGB').save(sys.argv[3], quality=88)


if __name__ == '__main__':
    main()
