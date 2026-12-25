"""Fire and smoke for the game: three small simulations, photographed into one picture.

    python3 -m venv venv && venv/bin/pip install numpy scipy numba pillow
    venv/bin/python tools/fx/sheets.py            all of it, about three minutes on four cores
    venv/bin/python tools/fx/sheets.py look.png   and a page to look at

public/assets/fx/fire.webp holds three grey planes one below the other: how much is there, how lit it is from
above, how hot it is. src/fx/sheet.ts puts them together and knows the same numbers as the table below.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

from fluid import Fluid, clouds, photograph

OUT = Path(__file__).resolve().parents[2] / 'public/assets/fx/fire.webp'
WIDE = 1280
# name: first row, frames, tile width, tile height
SHEET = {'boom': (0, 48, 160, 160), 'puff': (960, 16, 160, 160), 'flame': (1280, 32, 80, 160)}
TALL = 1600
# A fireball grows a lot, so the camera backs off: at x = 0..1 of its life it shows ZOOM + (1 - ZOOM) * (1 - exp(-BACK * x))
# of the last picture's size. The middle of the blast stays at the same place, ANCHOR from the bottom.
ZOOM, BACK, ANCHOR = .42, 3.4, .40


def shown(x):
    return (ZOOM + (1 - ZOOM) * (1 - np.exp(-BACK * x))) / (ZOOM + (1 - ZOOM) * (1 - np.exp(-BACK)))


def burst(n, frames, long, seed, swell, push, cool, curl, lift, hot=True, calm=24., puff=1.):
    """A ball that flies apart. Hot: fuel that burns to soot; cold: a puff of smoke."""
    f = Fluid(n, n, n)
    g = n / 96
    z, y, x = np.meshgrid(*(np.arange(n, dtype=np.float32),) * 3, indexing='ij')
    x, y, z = x - n * .5, y - n * ANCHOR, z - n * .5
    r = np.sqrt(x * x + y * y + z * z) + 1e-3
    big, small = clouds(f.n, seed, 1.9, 2), clouds(f.n, seed + 1, 1.5, 5)
    size = .125 * n * puff
    ball = np.clip((size * (1 + .22 * big + .10 * small) - r) / (1.5 * g) + .5, 0, 1).astype(np.float32)
    f.smoke[:] = ball * .9
    if hot:
        f.heat[:] = ball * np.clip(1 + .12 * small, .7, 1.2)
    out = push * g * ball * r / size * np.clip(1 + .75 * big + .4 * small, .1, 3)
    for a, d, s in ((f.u, x, 11), (f.v, y, 12), (f.w, z, 13)):
        a[:] = out * d / r + .55 * g * ball * clouds(f.n, seed + s, 1.4, 6)
    f.settle()
    t = 0.
    for i in range(frames):
        k = i / (frames - 1)
        goal = long * (.86 * k ** 1.35 + .14 * k)
        while t < goal - 1e-6:
            dt = min(1.3, 3.5 * g / max(f.fastest, .2), goal - t)
            f.v += dt * lift * g * (f.heat if hot else .25 * f.smoke)
            grow = np.clip(f.heat * 2.2 - .5, 0, 1) if hot else np.clip(f.smoke, 0, 1)
            f.step(dt, curl * np.exp(-t / calm), .010, swell * np.exp(-t / 9) * grow)
            lost = np.minimum(f.heat, dt * cool * (1 + 1.6 * t / long) * (.35 + .9 * f.heat))
            f.heat -= lost
            f.smoke = (f.smoke + 1.5 * lost) * np.float32(np.exp(-dt * .0045))
            t += dt
        yield k, f.heat, f.smoke


def cut(plane, k, n, tile):
    """The part of a photograph the camera shows at that moment."""
    half = n * .5 * shown(k)
    mid, low = n * .5, n * (1 - ANCHOR)
    box = (mid - half, low - 2 * half * (1 - ANCHOR), mid + half, low + 2 * half * ANCHOR)
    return np.asarray(Image.fromarray(plane.astype(np.float32)).resize((tile, tile), Image.BOX if 2 * half > 2 * tile else Image.BICUBIC, box=box, reducing_gap=None))


def flames(n, frames, every, seed, warm=64., over=10):
    """A fire that goes on burning. Its last pictures fade into the first ones, so that it can go round."""
    h = 2 * n
    f = Fluid(n, h, n)
    g = n / 64
    y = np.arange(h, dtype=np.float32)[None, :, None]
    x = np.arange(n, dtype=np.float32)
    r = np.sqrt((x[None, None, :] - n * .5) ** 2 + (x[:, None, None] - n * .5) ** 2)
    bed = np.clip((n * .19 - r) / (n * .05), 0, 1) * np.exp(-((y - n * .10) / (n * .045)) ** 2)
    top = np.clip((h - 6 - y) / 8, 0, 1)
    flicker = clouds((64, n, n), seed, 1.6, 2)
    got = []
    t = 0.
    for i in range(frames + over):
        goal = warm + every * i
        while t < goal - 1e-6:
            dt = min(.75, 3 * g / max(f.fastest, .2), goal - t)
            f.heat = np.maximum(f.heat, (bed * np.clip(.75 + .28 * (flicker[int(t * 1.7) % 64] + flicker[int(t * .8 + 20) % 64])[:, None, :], 0, 1.6)).astype(np.float32))
            f.v += dt * .42 * g * f.heat
            f.u += dt * g * np.float32(.035 * np.sin(t * .23) + .025 * np.sin(t * .51 + 1)) * (f.heat > .05)
            f.step(dt, .22, .05)
            lost = np.minimum(f.heat, dt * .030 * (.25 + .7 * f.heat))
            f.heat = (f.heat - lost) * top
            f.smoke = (f.smoke + .25 * lost) * np.float32(np.exp(-dt * .05)) * top
            t += dt
        got.append(photograph(f.heat, f.smoke * .25, .5 / g))
    for i in range(frames):
        if i < over:
            k = (i + .5) / over
            a, b = got[frames + i], got[i]
            yield tuple(p * (1 - k) + q * k for p, q in zip(a, b))
        else:
            yield got[i]


def main():
    sheet = np.zeros((3, TALL, WIDE), np.float32)

    def put(name, i, planes):
        top, _, w, h = SHEET[name]
        per = WIDE // w
        x, y = (i % per) * w, top + (i // per) * h
        edge = max(float(planes[0][:2].max()), float(planes[0][-2:].max()), float(planes[0][:, :2].max()), float(planes[0][:, -2:].max()))
        if edge > .30:
            print(f'{name} {i}: touches the edge of its tile ({edge:.2f})')
        # Nothing may reach the edge of a tile, or its neighbour would show.
        rim = np.minimum(np.minimum.outer(np.arange(h), np.arange(w) + 0), np.minimum.outer(np.arange(h)[::-1], np.arange(w)[::-1]))
        planes[0][:] *= np.clip((rim - 1) / 6, 0, 1)
        for p in range(3):
            sheet[p, y:y + h, x:x + w] = planes[p]

    n = 176
    for i, (k, heat, smoke) in enumerate(burst(n, 48, 66., 5, .30, 1.6, .026, .40, .035, puff=.80)):
        put('boom', i, [cut(p, k, n, 160).copy() for p in photograph(heat, smoke, .16 * 96 / n)])
    n = 144
    for i, (k, heat, smoke) in enumerate(burst(n, 16, 58., 21, .24, 1.2, 0., .42, .03, hot=False, puff=.92)):
        put('puff', i, [cut(p, k, n, 160).copy() for p in photograph(heat, smoke, .15 * 96 / n)])
    for i, planes in enumerate(flames(84, 32, 1.5, 3)):
        put('flame', i, [np.asarray(Image.fromarray(p.astype(np.float32)).resize((80, 160), Image.BICUBIC)).copy() for p in planes])

    much, light, heat = sheet
    # Where there is nothing, light and heat run on a little, so that edges do not turn dark.
    grey = np.concatenate([much, light, heat / 1.2])
    im = Image.fromarray((np.clip(grey, 0, 1) * 255 + .5).astype(np.uint8))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    im.save(OUT, quality=62, method=6)
    print(OUT, im.size, OUT.stat().st_size // 1024, 'KB')
    if len(sys.argv) > 1:
        im.save(sys.argv[1])


if __name__ == '__main__':
    main()
