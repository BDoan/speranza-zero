"""Posters, signs, labels and ornaments of the cinema: one atlas with alpha.

    python -I cinema_signs.py <folder with josefin700.ttf and limelight.ttf> <out folder> [preview.jpg]

The fonts are Josefin Sans and Limelight (SIL Open Font License, npm @fontsource/josefin-sans and @fontsource/limelight).
"""
import json
import math
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
from PIL import Image, ImageDraw

import hotel_signs
import power_signs as ps
from decals import INK, ORANGE, blot, leak
from power_signs import Shelves, plate, words, write
from town_signs import CHEESE, GOLD, MILK, NAVY, TEAL, WINE, rust, tin

RED, LEAF, PLUM, DUSK = (176, 36, 30), (24, 92, 66), (62, 34, 66), (24, 26, 48)
W, H = 230, 330


def bill(base):
    im = Image.new('RGBA', (W, H), (*base, 255))
    return im, ImageDraw.Draw(im)


def framed(im, d):
    d.rectangle([0, 0, W - 1, H - 1], outline=(*GOLD, 255), width=6)
    return im


def machine(d, x, y, s, ink=INK, eye=(250, 90, 60), arms=0.0, lean=0.0):
    """A small robot of two boxes; (x, y) is where it stands. arms: how far it throws them up, 0 to 1."""
    q = lambda a, b: (x + (a + lean * b) * s, y - b * s)
    d.polygon([q(-.5, 0), q(.5, 0), q(.5, 1.5), q(-.5, 1.5)], fill=(*ink, 255))
    d.polygon([q(-.4, 1.62), q(.4, 1.62), q(.4, 2.35), q(-.4, 2.35)], fill=(*ink, 255))
    for k in (-1, 1):
        d.line([q(k * .5, 1.3), q(k * (.95 + .1 * arms), 1.0 + .9 * arms), q(k * (1.05 + .15 * arms), .5 + 1.9 * arms)], fill=(*ink, 255), width=max(2, int(s * .2)), joint='curve')
        d.ellipse([q(k * .2, 2.0)[0] - s * .11, q(k * .2, 2.0)[1] - s * .11, q(k * .2, 2.0)[0] + s * .11, q(k * .2, 2.0)[1] + s * .11], fill=(*eye, 255))
    d.line([q(0, 2.35), q(.1, 2.8)], fill=(*ink, 255), width=max(2, int(s * .1)))


def magnet():
    """The most dreadful thing a machine can imagine."""
    im, d = bill(DUSK)
    d.ellipse([28, 58, W - 29, 230], fill=(178, 200, 96, 255))
    cx, cy = W / 2, 156
    d.pieslice([cx - 66, cy - 72, cx + 66, cy + 60], 180, 360, fill=(*RED, 255))
    for k in (-1, 1):
        x = cx + k * 47
        d.rectangle([x - 19, cy - 8, x + 19, cy + 34], fill=(*RED, 255))
        d.rectangle([x - 19, cy + 34, x + 19, cy + 56], fill=(226, 226, 218, 255))
        for i in range(3):
            d.line([(x - 12 + i * 12, cy + 62), (x - 16 + i * 16, cy + 78)], fill=(*MILK, 255), width=2)
    d.ellipse([cx - 28, cy - 34, cx + 28, cy + 24], fill=(178, 200, 96, 255))
    d.rectangle([cx - 28, cy - 6, cx + 28, cy + 34], fill=(178, 200, 96, 255))
    for k in (-1, 1):       # It looks at you.
        d.polygon([(cx + k * 8, cy - 46), (cx + k * 36, cy - 56), (cx + k * 28, cy - 36)], fill=(255, 226, 120, 255))
    machine(d, 62, 250, 15, arms=1, lean=.35)
    machine(d, W - 62, 252, 13, arms=1, lean=-.4)
    write(d, 'MAGNET', W / 2, 20, 'limelight', 44, CHEESE, W - 26)
    write(d, 'IT DRAWS YOU IN', W / 2, 292, 'josefin700', 24, MILK, W - 28)
    return framed(im, d)


def plug():
    im, d = bill((206, 188, 150))
    d.rectangle([0, 210, W, H], fill=(*INK, 255))
    d.rounded_rectangle([64, 74, W - 65, 188], 14, fill=(*MILK, 255), outline=(*INK, 255), width=4)
    for k in (-1, 1):
        d.ellipse([W / 2 + k * 24 - 10, 106, W / 2 + k * 24 + 10, 126], fill=(*INK, 255))
    d.ellipse([W / 2 - 13, 142, W / 2 + 13, 172], fill=(*INK, 255))
    d.line([(20, 250), (70, 226), (110, 262), (150, 232), (W - 12, 262)], fill=(*ORANGE, 255), width=7, joint='curve')
    write(d, 'UNPLUGGED', W / 2, 24, 'limelight', 38, RED, W - 26)
    write(d, 'WHO PULLED THE CORD?', W / 2, 288, 'josefin700', 22, MILK, W - 26)
    return framed(im, d)


def toaster():
    im, d = bill(TEAL)
    for i in range(18):
        a = math.tau * i / 18
        d.polygon([(W / 2, 170), (W / 2 + 260 * math.cos(a), 170 + 260 * math.sin(a)), (W / 2 + 260 * math.cos(a + .17), 170 + 260 * math.sin(a + .17))], fill=(70, 134, 134, 255))
    for k in (-1, 1):
        d.rounded_rectangle([W / 2 + k * 28 - 22, 92 - k * 10, W / 2 + k * 28 + 22, 170], 9, fill=(214, 160, 92, 255), outline=(150, 96, 48, 255), width=5)
    d.rounded_rectangle([46, 144, W - 47, 238], 20, fill=(216, 218, 214, 255), outline=(*INK, 255), width=4)
    for k in (-1, 1):
        d.ellipse([W / 2 + k * 30 - 9, 174, W / 2 + k * 30 + 9, 192], fill=(*INK, 255))
        d.line([(W / 2 + k * 42, 164), (W / 2 + k * 18, 172)], fill=(*INK, 255), width=5)
        d.ellipse([W / 2 + k * 92 - 24, 186, W / 2 + k * 92 + 24, 230], fill=(*RED, 255))
    write(d, 'BREAD WILL RISE', W / 2, 26, 'limelight', 34, CHEESE, W - 26)
    write(d, 'THE TOASTER IS BACK', W / 2, 262, 'josefin700', 22, MILK, W - 26)
    write(d, 'IN THE RING', W / 2, 288, 'josefin700', 22, MILK, W - 26)
    return framed(im, d)


def screws():
    im, d = bill((224, 146, 70))
    for x, y, s, a in ((70, 150, 30, -.5), (150, 130, 40, .3), (112, 206, 26, 1.1)):
        c, n = math.cos(a), math.sin(a)
        p = lambda u, v: (x + (u * c - v * n) * s, y + (u * n + v * c) * s)
        d.polygon([p(-.3, .6), p(.3, .6), p(0, 2.0)], fill=(96, 98, 96, 255))
        d.ellipse([x - s, y - s, x + s, y + s], fill=(196, 198, 190, 255), outline=(*INK, 255), width=3)
        for k in (-1, 1):
            e = p(k * .36, -.12)
            d.ellipse([e[0] - s * .12, e[1] - s * .12, e[0] + s * .12, e[1] + s * .12], fill=(*INK, 255))
        d.arc([x - s * .5, y - s * .4, x + s * .5, y + s * .6], 20 + math.degrees(a), 160 + math.degrees(a), fill=(*INK, 255), width=4)
    write(d, 'THREE LOOSE', W / 2, 22, 'limelight', 32, WINE, W - 26)
    write(d, 'SCREWS', W / 2, 56, 'limelight', 40, WINE, W - 26)
    write(d, 'YOU WILL FALL APART', W / 2, 286, 'josefin700', 23, WINE, W - 26)
    return framed(im, d)


def calendar():
    """What hangs in every projection room."""
    im, d = bill(MILK)
    d.rectangle([0, 0, W, 188], fill=(222, 150, 150, 255))
    d.rounded_rectangle([56, 76, W - 57, 150], 16, fill=(230, 232, 228, 255), outline=(*INK, 255), width=3)
    for k in (-1, 1):
        d.rounded_rectangle([W / 2 + k * 24 - 17, 52, W / 2 + k * 24 + 17, 84], 6, fill=(214, 160, 92, 255), outline=(150, 96, 48, 255), width=3)
        d.arc([W / 2 + k * 24 - 9, 98, W / 2 + k * 24 + 9, 112], 0, 180, fill=(*INK, 255), width=3)
    d.line([(W - 57, 120), (W - 30, 150), (W - 54, 176), (W - 20, 186)], fill=(*INK, 255), width=4, joint='curve')
    d.ellipse([W / 2 - 10, 118, W / 2 + 10, 134], fill=(200, 30, 50, 255))
    write(d, 'TOASTER OF THE MONTH', W / 2, 16, 'josefin700', 21, WINE, W - 20)
    write(d, 'JUNE', W / 2, 200, 'limelight', 30, RED, W - 26)
    f = ps.font('josefin700', 15)
    for i in range(30):
        x, y = 20 + (i % 7) * 29, 238 + (i // 7) * 18
        d.text((x, y), str(i + 1), font=f, fill=(*INK, 255))
        if i < 17:
            d.line([(x - 1, y + 13), (x + 14, y)], fill=(*RED, 255), width=2)
    return im


def today():
    """The programme in the lobby."""
    w, h = 330, 250
    im = Image.new('RGBA', (w, h), (22, 24, 26, 255))
    d = ImageDraw.Draw(im)
    for i in range(14):
        d.line([(8, 12 + i * 17), (w - 9, 12 + i * 17)], fill=(36, 39, 42, 255), width=2)
    for t, y, s, c, face in (('TODAY', 20, 18, CHEESE, 'josefin700'), ('HEARTS OF TIN', 42, 32, MILK, 'limelight'), ('TOMORROW', 92, 18, CHEESE, 'josefin700'),
                             ('HEARTS OF TIN', 114, 32, MILK, 'limelight'), ('NEXT WEEK: A SURPRISE', 164, 18, CHEESE, 'josefin700'), ('(HEARTS OF TIN)', 188, 28, MILK, 'limelight')):
        write(d, t, w / 2, y, face, s, c, w - 36)
    d.rectangle([0, 0, w - 1, h - 1], outline=(*GOLD, 255), width=7)
    return im


def prices():
    w, h = 330, 300
    im = Image.new('RGBA', (w, h), (*WINE, 255))
    d = ImageDraw.Draw(im)
    write(d, 'REFRESHMENTS', w / 2, 20, 'limelight', 34, CHEESE, w - 36)
    f = ps.font('josefin700', 21)
    for i, (what, cost) in enumerate((('POPCORN', '3'), ('POPCORN, OILED', '4'), ('OIL, NO POPCORN', '2'), ('BOLTS, SALTED', '2'), ('COLD BATTERY', '5'), ('SILENCE', 'FREE'))):
        y = 74 + i * 35
        d.text((26, y), what, font=f, fill=(*MILK, 255))
        n = f.getlength(cost)
        d.text((w - 26 - n, y), cost, font=f, fill=(*(CHEESE if cost != 'FREE' else (150, 220, 150)), 255))
        d.line([(32 + f.getlength(what), y + 17), (w - 32 - n, y + 17)], fill=(170, 90, 80, 255), width=2)
    d.rectangle([0, 0, w - 1, h - 1], outline=(*GOLD, 255), width=6)
    return im


def fan(n=256):
    """Rays and scales, as on every radiator and every front of that time: gold, the rest is air."""
    k = 3
    s = n * k
    im = Image.new('L', (s, s), 0)
    d = ImageDraw.Draw(im)
    for r in (1.0, .80, .60, .40):
        d.arc([s / 2 - r * s / 2, s - r * s / 2 * 2, s / 2 + r * s / 2, s + r * s / 2 * 0], 180, 360, fill=255, width=int(s * .022))
    for i in range(11):
        a = math.pi * i / 10
        d.line([(s / 2, s / 2), (s / 2 - math.cos(a) * s * .49, s / 2 - math.sin(a) * s * .49)], fill=255, width=int(s * .016))
    d.rectangle([0, s / 2 - s * .02, s, s / 2 + s * .02], fill=255)
    for i in range(9):
        x = s * (i + .5) / 9
        d.line([(x, s / 2), (x, s)], fill=255, width=int(s * .016))
    d.rectangle([0, s * .97, s, s], fill=255)
    d.rectangle([0, s * .74, s, s * .76], fill=255)
    a = im.resize((n, n), Image.LANCZOS)
    out = Image.new('RGBA', (n, n), (*GOLD, 255))
    out.putalpha(a)
    return out


def star(n=150, colour=GOLD):
    k = 4
    im = Image.new('RGBA', (n * k, n * k), (*colour, 0))
    d = ImageDraw.Draw(im)
    r = [.49 if i % 2 == 0 else .20 for i in range(10)]
    d.polygon([(n * k * (.5 + q * math.sin(math.tau * i / 10)), n * k * (.52 - q * math.cos(math.tau * i / 10))) for i, q in enumerate(r)], fill=(*colour, 255))
    return im.resize((n, n), Image.LANCZOS)


def label(lines, base, ink):
    """The paper round a film can."""
    return plate(lines, 330, 78, base, ink, gap=.22, pad=16)


def main():
    ps.FONTS['at'] = hotel_signs.FONTS['at'] = sys.argv[1]
    out = sys.argv[2]
    sheets = []
    A = lambda name, im, wear=.015: sheets.append((name, im, wear))
    for name, im in (('film_tin', tin()), ('film_rust', rust()), ('film_magnet', magnet()), ('film_plug', plug()), ('film_toast', toaster()), ('film_screws', screws()), ('calendar', calendar())):
        A(name, im)
    A('today', today())
    A('prices', prices())
    A('popcorn', words('POPCORN', 'limelight', 104, CHEESE, 6), .02)
    A('lux', words('LUX', 'limelight', 120, GOLD, 16), .02)
    A('stalls', plate([('STALLS', 58)], 280, 88, WINE, CHEESE, name='limelight'))
    A('balcony', plate([('BALCONY', 58)], 310, 88, WINE, CHEESE, name='limelight'))
    A('washroom', plate([('WASHROOM', 40), ('LADIES · GENTLEMEN · APPLIANCES', 21)], 380, 104, WINE, CHEESE))
    A('cloakroom', plate([('CLOAKROOM', 40), ('WE NEVER MIX UP ANYTHING, SIR OR MADAM', 21)], 400, 104, WINE, CHEESE))
    A('booth', plate([('PROJECTION ROOM', 34), ('PLEASE DO NOT FEED THE OPERATOR', 21)], 380, 100, NAVY, MILK))
    A('duck', plate([('PLEASE DUCK', 44, RED), ('WHEN YOU PASS THE SCREEN.', 24), ('THEY WANT TO SEE THE END', 24)], 390, 150, MILK, INK))
    A('machines', plate([('SWITCH OFF ALL MACHINES', 32, RED), ('BEFORE THE FILM BEGINS', 26)], 420, 108, MILK, INK))
    A('smoking', plate([('NO SMOKING', 42, RED), ('NO BURNING EITHER', 27)], 330, 116, MILK, INK))
    A('exit', plate([('WAY OUT', 58)], 300, 90, LEAF, (226, 250, 226)), .02)
    A('stage', plate([('STAGE DOOR', 40), ('AUTOGRAPHS ON MONDAYS', 22)], 340, 104, WINE, CHEESE))
    A('steel', plate([('STELLA STEEL', 44)], 340, 76, PLUM, GOLD, name='limelight'))
    A('lost', plate([('LOST PROPERTY', 34), ('FINDERS, KEEP QUIET', 23)], 320, 100, TEAL, MILK))
    A('smell', plate([('SHE LEFT THROUGH THE WINDOW.', 23), ('THERE IS NO WINDOW.', 23, RED)], 380, 92, MILK, INK))
    A('reel_tin', label([('HEARTS OF TIN', 28, RED), ('TO BE SHOWN FOREVER', 17)], MILK, INK))
    A('reel_magnet', label([('MAGNET', 28, CHEESE), ('NOT IN FRONT OF THE MACHINES!', 17)], DUSK, MILK))
    A('reel_slides', label([("THE MAYOR'S HOLIDAY", 27), ('PART 9 OF 40', 18)], TEAL, MILK))
    A('fan', fan(), 0)
    A('star', star(), .03)
    A('star_pale', star(64, MILK), .1)
    A('railing', hotel_signs.railing(224), 0)
    A('oil', blot(190, 70, (20, 18, 16)), 0)
    for i in range(2):
        A(f'leak{i}', leak(130, 270, 60 + i * 3), 0)
    pile = Shelves()
    for name, im, wear in sorted(sheets, key=lambda s: -s[1].height):
        pile.put(name, im, wear)
    pile.im.save(f'{out}/cinema_c.webp', quality=70, method=6)
    json.dump(pile.at, open(f'{out}/cinema.json', 'w'))
    print(len(pile.at), 'signs, used height', max(r[0] + r[1] for r in pile.rows), 'of', pile.im.height)
    if len(sys.argv) > 3:
        bg = Image.new('RGBA', pile.im.size, (120, 112, 104, 255))
        bg.alpha_composite(pile.im)
        bg.convert('RGB').save(sys.argv[3], quality=88)


if __name__ == '__main__':
    main()
