"""The lettering on guns that belong to somebody: free fonts, cut down to the letters that are painted.

    python -I letters.py <folder with the npm packages @fontsource/...> <out folder>

Needs fonttools and brotli. A cut-down font may not keep a reserved name, so each gets one of our own.
Sources and licences: public/licences.txt.
"""
import os
import string
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

CAPS = string.ascii_uppercase + string.digits + " !?+-%.,:'&/"

# Our name: package, file, letters.
LETTERS = {
    'saloon': ('rye', 'rye-latin-400-normal', 'UNPAID TAB HOUSE RULES PLUS ONE RENT IS DUE PAY UP'),
    'marker': ('permanent-marker', 'permanent-marker-latin-400-normal', 'LEG DAY GOING VIRAL HOLD MY SOUP BUG SPRAY SEE ME!? ICE SMILE BLINKED WISH YOU WERE HERE MY BAD SIDE NO FILTER 0123456789.-/+'),
    'comic': ('bangers', 'bangers-latin-400-normal', CAPS),
    'pixel': ('press-start-2p', 'press-start-2p-latin-400-normal', 'LAG NOWHERE 0123456789%'),
    'typed': ('special-elite', 'special-elite-latin-400-normal', 'EXHIBIT A FINAL NOTICE EXCESS BAGGAGE 0123456789 NOPAID'),
    'script': ('lobster', 'lobster-latin-400-normal', 'Holiday Snaps Makeover Late Checkout Inner Peace Heat Wave'),
    'stencil': ('black-ops-one', 'black-ops-one-latin-400-normal', 'THE WHOLE SQUAD EXPRESS DELIVERY ROUGH LANDING WET FLOOR MMMF NOBODY HERE FRAGILE THIS WAY UP'),
    'gothic': ('unifrakturcook', 'unifrakturcook-latin-700-normal', 'Monologue'),
    'neon': ('monoton', 'monoton-latin-400-normal', 'BASS DROP POWER CHORD'),
    'theatre': ('limelight', 'limelight-latin-400-normal', 'CLIFFHANGER DÉJÀ VU DO NOT DISTURB ZERO STARS'),
    'creepy': ('creepster', 'creepster-latin-400-normal', 'SLOW COOKER'),
    'wet': ('rubik-wet-paint', 'rubik-wet-paint-latin-400-normal', 'DRIPPING TAP'),
    'crayon': ('gochi-hand', 'gochi-hand-latin-400-normal', 'From One to Ten Five More Minutes Small Business Count to Three 1234567890/!?'),
    'slab': ('alfa-slab-one', 'alfa-slab-one-latin-400-normal', 'CONTEMPT OF COURT TIMBER! PERSONAL BEST LONG STORY CALL-OUT FEE WRONG TURN SECOND CHANCE 0123456789.-+'),
}


def main():
    src, out = sys.argv[1:3]
    os.makedirs(out, exist_ok=True)
    whole = 0
    for name, (package, file, text) in LETTERS.items():
        path = next(p for p in (f'{src}/{package}/package/files/{file}.woff2', f'{src}/{package}/files/{file}.woff2') if os.path.exists(p))
        o = subset.Options()
        o.flavor = 'woff2'
        o.hinting = False
        o.layout_features = ['kern']
        o.name_IDs = []
        o.notdef_outline = False
        font = subset.load_font(path, o)
        s = subset.Subsetter(o)
        s.populate(text=text)
        s.subset(font)
        for i in (1, 4, 6):
            font['name'].setName(f'Lift{name.capitalize()}', i, 3, 1, 0x409)
        font['name'].setName('Regular', 2, 3, 1, 0x409)
        to = f'{out}/{name}.woff2'
        subset.save_font(font, to, o)
        whole += os.path.getsize(to)
        print(f'{name:9}', len(TTFont(to).getGlyphOrder()), 'letters', os.path.getsize(to), 'bytes')
    print('together', whole)


if __name__ == '__main__':
    main()
