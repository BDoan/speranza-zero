"""Puts the pictures of all surfaces into the game's folder, the heavy ones made lighter.

    python shrink.py <tex> <game asset folder>      reads <tex>/<name>_c|n|d.webp, writes tex/ and the signs of the houses
"""
import os
import shutil
import sys

from PIL import Image

OUTDOORS = ('concrete', 'plate', 'corrugated', 'steel', 'stone', 'tiles', 'planks', 'plaster', 'cliff', 'asphalt', 'soil', 'grass', 'gravel')
INDOORS = ('marble', 'carpet', 'paper', 'panel', 'glaze', 'parquet', 'fittings', 'furniture')
HOUSES = ('hotel', 'power')
MOST = 230 * 1024       # bumps, and colours of natural ground, larger than this get saved again
ROUGH = ('soil', 'grass', 'gravel', 'cliff')       # nobody can tell a pebble from the next


def light(path, out, size=None):
    """Fewer dots or a stronger squeeze. Bumps may be blurrier than colours."""
    im = Image.open(path).convert('RGB')
    if size:
        im = im.resize((im.width * size // im.height, size), Image.LANCZOS)
    for q in (84, 76, 68, 60, 52, 44):
        im.save(out, quality=q, method=5)
        if os.path.getsize(out) < MOST * (1 if not size else .45):
            break


def main(tex, game):
    os.makedirs(f'{game}/tex', exist_ok=True)
    total = 0
    for name in OUTDOORS + INDOORS:
        for e in 'cnd':
            a, b = f'{tex}/{name}_{e}.webp', f'{game}/tex/{name}_{e}.webp'
            if e == 'd' and name in ('soil', 'grass', 'gravel'):
                continue
            if e == 'c' and name in ROUGH:
                light(a, b)
            elif e != 'n' or os.path.getsize(a) < 60 * 1024:
                shutil.copyfile(a, b)
            elif name in INDOORS and name not in ('furniture', 'fittings'):
                light(a, b, 512)
            else:
                light(a, b)
            total += os.path.getsize(b)
            if os.path.getsize(b) != os.path.getsize(a):
                print(f'{name + '_' + e:12} {os.path.getsize(a) // 1024:4} -> {os.path.getsize(b) // 1024:4} KB')
    for house in HOUSES:
        os.makedirs(f'{game}/{house}', exist_ok=True)
        shutil.copyfile(f'{tex}/{house}_c.webp', f'{game}/{house}/signs.webp')
    print('all surfaces', total // 1024, 'KB')


if __name__ == '__main__':
    main(*sys.argv[1:3])
