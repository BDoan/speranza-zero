"""The two faces of the letters that the hotel sends: its letterhead, and its typewriter.

    python -I letters_mail.py <folder with the npm packages limelight and special-elite of @fontsource> <out folder>

Needs fonttools and brotli. A cut-down font may not keep a reserved name, so both get one of our own.
Sources and licences: public/licences.txt.
"""
import os
import string
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

# Our name: package, what is written with it.
FACES = {
    'mail-head': ('limelight', string.ascii_uppercase + string.digits + " .,!?&'’-–/()·"),
    'mail-typed': ('special-elite', string.ascii_letters + string.digits + ' .,:;!?&\'"’“”-–/()+×·…#%'),
}


def main():
    src, out = sys.argv[1:3]
    for name, (package, text) in FACES.items():
        o = subset.Options()
        o.flavor = 'woff2'
        o.hinting = False
        o.layout_features = ['kern']
        o.name_IDs = []
        o.notdef_outline = False
        font = subset.load_font(f'{src}/{package}/files/{package}-latin-400-normal.woff2', o)
        s = subset.Subsetter(o)
        s.populate(text=text)
        s.subset(font)
        ours = 'Lift' + ''.join(w.capitalize() for w in name.split('-'))
        for i in (1, 4, 6):
            font['name'].setName(ours, i, 3, 1, 0x409)
        font['name'].setName('Regular', 2, 3, 1, 0x409)
        to = f'{out}/{name}.woff2'
        subset.save_font(font, to, o)
        missing = [c for c in text if ord(c) not in TTFont(to).getBestCmap()]
        print(f'{name:11}', os.path.getsize(to), 'bytes', 'without ' + ' '.join(missing) if missing else '')


if __name__ == '__main__':
    main()
