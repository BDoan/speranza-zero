"""Repeating surfaces for the valley, made with numpy, plus the CC0 photos it uses.

    python -I textures.py <aframe-enviropacks asset folder> <out folder>

Each surface gives <name>_c (colour), <name>_n (normal), <name>_d (red: how much of it takes the
paint colour of the mesh, green: roughness, blue: metal). Everything wraps at the edges.
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

N = 1024


def norm01(a, lo=1, hi=99):
    p, q = np.percentile(a, [lo, hi])
    return np.clip((a - p) / (q - p + 1e-9), 0, 1)


def spec(seed, beta=2.0, lo=1, hi=1e9, aspect=(1, 1), n=N):
    """Wrapping noise from a random spectrum. aspect stretches it along x or y."""
    r = np.random.default_rng(seed)
    fy = np.fft.fftfreq(n, 1 / n)[:, None] * aspect[1]
    fx = np.fft.fftfreq(n, 1 / n)[None, :] * aspect[0]
    f = np.sqrt(fx * fx + fy * fy)
    amp = np.where((f >= lo) & (f <= hi), 1 / np.maximum(f, .5) ** (beta / 2 + .5), 0)
    a = np.fft.ifft2(amp * np.exp(2j * np.pi * r.random((n, n)))).real
    return norm01(a)


def cells(seed, count, warp=0.0, wseed=0, n=N, grid=None):
    """Distance to the nearest and second nearest of some points, and which one. Wraps."""
    r = np.random.default_rng(seed)
    if grid:
        gx, gy = grid
        pts = np.array([[(i + .5 * (j % 2) + .5) / gx, (j + .5) / gy] for j in range(gy) for i in range(gx)])
        pts = (pts + r.uniform(-.28, .28, pts.shape) / [gx, gy]) % 1
    else:
        pts = r.random((count, 2))
    y, x = np.mgrid[0:n, 0:n] / n
    if warp:
        x = x + (spec(wseed + 1, 2.4, 2, n=n) - .5) * warp
        y = y + (spec(wseed + 2, 2.4, 2, n=n) - .5) * warp
    d, i = cKDTree(pts, boxsize=1).query(np.stack([x % 1, y % 1], 2).reshape(-1, 2), 2, workers=4)
    return d[:, 0].reshape(n, n), d[:, 1].reshape(n, n), i[:, 0].reshape(n, n)


def step(v, a, b):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blur(a, s):
    return ndimage.gaussian_filter(a, s, mode='wrap')


def rgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def mix(a, b, t):
    return a * (1 - t[..., None]) + b * t[..., None]


def normal(h, strength):
    """h in texels of height."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * strength
    v = np.stack([-dx, dy, np.ones_like(h)], 2)
    return v / np.linalg.norm(v, axis=2, keepdims=True) * .5 + .5


def solid(h):
    return np.broadcast_to(rgb(h), (N, N, 3)).copy()


def concrete():
    y, x = np.mgrid[0:N, 0:N] / N
    big, mid, fine = spec(1, 2.6, 1), spec(2, 1.8, 6), spec(3, .6, 60)
    streak = spec(4, 1.7, 1, aspect=(1, 14)) * step(spec(5, 2.4, 1), .3, .8)
    # Formwork: panels 1.5 m by 0.75 m on a 3 m tile, with tie holes.
    px, py = x * 2, y * 4
    lx, ly = np.abs(px - np.round(px)) / 2, np.abs(py - np.round(py)) / 4
    seam = np.maximum(1 - step(lx, .0008, .0030), 1 - step(ly, .0008, .0030))
    r = np.random.default_rng(2)
    tone = r.random((4, 2))[np.floor(py).astype(int) % 4, np.floor(px).astype(int) % 2]
    hx, hy = np.abs((px * 2 + .5) % 1 - .5) / 4, np.abs((py + .5) % 1 - .5) / 4
    hole = 1 - step(np.hypot(hx, hy), .0040, .0062)
    # Boards leave faint grain across each panel.
    board = np.abs(((y * 24) % 1) - .5) * 2
    grain = spec(6, 1.2, 8, aspect=(12, 1))
    d1, d2, _ = cells(7, 26, .09, 40)
    crack = (1 - step(d2 - d1, .0004, .0026)) * step(spec(8, 2.2, 2), .56, .68)
    p1, _, _ = cells(9, 2600)
    pit = 1 - step(p1, .0015, .0042)
    h = fine * .8 + mid * 1.6 + grain * .9 - seam * 2.6 - hole * 6 - crack * 4 - pit * 2.4 - (board > .97) * .8
    c = solid('#a8a196')
    c = c * (.86 + .20 * tone)[..., None] * (.80 + .34 * big)[..., None] * (.93 + .14 * fine)[..., None]
    c = mix(c, rgb('#6f6455'), step(mid * .6 + big * .4, .60, .86) * .45)
    c = mix(c, rgb('#4a4238'), step(streak, .62, .95) * .55)
    c = mix(c, rgb('#8d6a45'), step(spec(10, 1.8, 1, aspect=(1, 20)), .80, .98) * .45)
    c = mix(c, rgb('#2f2a24'), np.clip(crack * .85 + hole * .8 + seam * .38 + pit * .35, 0, 1))
    c = mix(c, rgb('#d1cabd'), step(spec(11, 1.4, 5), .74, .92) * .3)
    return c, normal(blur(h, .6), 1.1), np.ones((N, N)) * .35, np.clip(.86 + .10 * mid - .10 * step(big, .7, 1), 0, 1), np.zeros((N, N))


def rusted(seed, amount, streaky=True):
    """Where paint has gone: patches that start at edges and run downwards."""
    a = spec(seed, 1.9, 2) * .6 + spec(seed + 1, 1.2, 14) * .4
    if streaky:
        a = a * .62 + spec(seed + 2, 1.6, 1, aspect=(1, 9)) * .38
    a = norm01(a)
    return step(a, 1 - amount, 1 - amount * .62)


def rust_color(seed):
    c = mix(solid('#5a2f18'), rgb('#9a5526'), spec(seed, 1.4, 6))
    c = mix(c, rgb('#33201a'), step(spec(seed + 1, 1.5, 8), .55, .9) * .8)
    return mix(c, rgb('#c07a38'), step(spec(seed + 2, 1.0, 20), .70, .95) * .6)


def painted(name_seed, base_h, seams, amount):
    """Paint over steel: light grey so the mesh can colour it, rust where it has worn off."""
    wear = np.clip(rusted(name_seed, amount) + seams * step(spec(name_seed + 9, 1.6, 4), .35, .7) * .9, 0, 1)
    scr = 1 - step(np.abs(spec(name_seed + 5, 2.4, 2, aspect=(9, 1)) - .5), .0, .006)
    c = solid('#d9d7d0') * (.80 + .24 * spec(name_seed + 6, 2.0, 1))[..., None]
    dirt = step(spec(name_seed + 7, 1.7, 1, aspect=(1, 10)), .55, .95)
    c = mix(c, rgb('#7c6f5c'), dirt * .5)
    c = mix(c, rgb('#8a8780'), scr * .5)
    c = mix(c, rust_color(name_seed + 20), wear)
    fine = spec(name_seed + 8, 1.0, 40)
    h = base_h + (1 - wear) * 1.1 + fine * wear * 1.8 + fine * .2
    tint = np.clip(1 - wear * 1.15 - scr * .5, 0, 1)
    rough = .50 + wear * .38 + dirt * .16 + .08 * fine
    return c, normal(blur(h, .5), 1.0), tint, rough, wear * .15


def plate():
    y, x = np.mgrid[0:N, 0:N] / N
    lx, ly = np.abs(x * 2 - np.round(x * 2)) / 2, np.abs(y * 2 - np.round(y * 2)) / 2
    seam = np.maximum(1 - step(lx, .0012, .0034), 1 - step(ly, .0012, .0034))
    rx, ry = np.abs((x * 16 + .5) % 1 - .5) / 16, np.abs((y * 16 + .5) % 1 - .5) / 16
    near = np.minimum(np.abs(lx - .014), np.abs(ly - .014)) < .010
    riv = (1 - step(np.hypot(rx, ry), .0030, .0052)) * near
    h = -seam * 5 + riv * 4 + spec(60, 2.8, 1) * 6
    return painted(30, h, np.clip(blur(seam, 5) * 3 + blur(riv, 3) * 2, 0, 1), .30)


def corrugated():
    y, x = np.mgrid[0:N, 0:N] / N
    p = np.abs(((x * 12) % 1) - .5) * 2
    rib = step(p, .30, .55)
    band = 1 - step(np.abs(y - .5), .002, .006)
    h = rib * 17 + spec(61, 2.6, 1) * 5 - band * 3
    c, n, t, r, m = painted(45, h, np.clip(blur(band, 6) * 2 + (rib < .1) * .25, 0, 1), .34)
    c = c * (.80 + .20 * rib)[..., None]
    return c, n, t, r, m


def steel():
    c = rust_color(70)
    old = step(spec(74, 1.8, 3), .50, .62)
    c = mix(c, rgb('#4b4d4e'), old * .85)
    h = spec(75, 1.1, 20) * 2.4 + spec(76, 2.0, 4) * 2 + old * 1.4
    return c, normal(blur(h, .5), 1.0), old * .4, .84 - old * .28 + .08 * spec(77, 1, 30), old * .55


def asphalt():
    agg, fine = spec(80, .2, 90), spec(81, 1.0, 30)
    d1, d2, _ = cells(82, 34, .10, 60)
    crack = (1 - step(d2 - d1, .0006, .0040)) * step(spec(83, 2.2, 2), .42, .60)
    net1, net2, _ = cells(84, 420, .03, 70)
    net = (1 - step(net2 - net1, .0004, .0022)) * step(spec(85, 2.4, 2), .66, .78)
    crack = np.clip(crack + net, 0, 1)
    c = solid('#5b5852') * (.80 + .36 * spec(86, 2.2, 1))[..., None]
    c = mix(c, rgb('#8f8a80'), step(agg, .72, .90) * .55)
    c = mix(c, rgb('#33312e'), step(agg, .28, .08) * .5)
    dust = step(spec(87, 2.4, 1) * .7 + fine * .3, .48, .78)
    c = mix(c, rgb('#a08a68'), dust * .55)
    c = mix(c, rgb('#2b2620'), crack * .85)
    h = agg * 1.8 + fine * .8 - crack * 5
    return c, normal(blur(h, .55), 1.0), np.zeros((N, N)), .92 - .06 * agg, np.zeros((N, N))


def stone():
    d1, d2, i = cells(90, 0, .035, 90, grid=(6, 11))
    edge = d2 - d1
    m = 1 - step(edge, .006, .020)
    r = np.random.default_rng(9)
    tone, hue = r.random(400)[i], r.random(400)[i]
    c = mix(solid('#a39479'), rgb('#7d7466'), hue) * (.68 + .46 * tone)[..., None]
    c = c * (.84 + .28 * spec(91, 1.6, 5))[..., None]
    c = mix(c, rgb('#b8a98c') * .9, m * .85)
    c = mix(c, rgb('#5d6338'), step(spec(92, 1.8, 3), .68, .88) * .35)
    h = step(edge, .004, .045) * 9 * (.7 + .5 * tone) + spec(93, 1.4, 10) * 3
    return c, normal(blur(h, .8), 1.0), np.zeros((N, N)), .90 + .06 * spec(94, 1, 10), np.zeros((N, N))


def tiles():
    y, x = np.mgrid[0:N, 0:N] / N
    cols, rows = 10, 7
    row = np.floor(y * rows).astype(int)
    fx, fy = (x * cols) % 1, (y * rows) % 1
    col = np.floor(x * cols).astype(int)
    r = np.random.default_rng(5)
    tone, hue = r.random((rows, cols))[row, col], r.random((rows, cols))[row, col[::-1, :]]
    arch = np.sqrt(np.clip(1 - ((fx - .5) * 2.15) ** 2, 0, 1))
    gap = 1 - step(arch, .0, .35)
    lip = step(fy, .90, .97)
    h = arch * 26 + fy * 14
    c = mix(solid('#b4653c'), rgb('#cf9364'), hue) * (.62 + .50 * tone)[..., None]
    c = mix(c, rgb('#5a4636'), step(spec(95, 1.6, 4), .55, .85) * .55)
    c = mix(c, rgb('#767a4c'), step(spec(96, 1.6, 5), .74, .92) * .45)
    c = mix(c, rgb('#2a1c14'), np.clip(gap * .85 + lip * .35, 0, 1))
    return c, normal(blur(h + spec(97, 1.2, 20) * 2, .9), .8), np.zeros((N, N)), .88 + .08 * tone, np.zeros((N, N))


def plaster():
    y, x = np.mgrid[0:N, 0:N] / N
    # Brick under the stucco: running bond, 12 by 40 on a 3 m tile.
    row = np.floor(y * 40).astype(int)
    bx, by = (x * 12 + .5 * (row % 2)) % 1, (y * 40) % 1
    bi = np.floor(x * 12 + .5 * (row % 2)).astype(int) % 12
    r = np.random.default_rng(12)
    tone = r.random((40, 12))[row, bi]
    joint = np.maximum(1 - step(np.minimum(bx, 1 - bx), .015, .05), 1 - step(np.minimum(by, 1 - by), .06, .17))
    brick = mix(solid('#9a5a3c'), rgb('#b98256'), tone) * (.70 + .4 * tone)[..., None]
    brick = mix(brick, rgb('#a99a84'), joint * .9)
    a = norm01(spec(100, 2.3, 2) * .75 + spec(101, 1.4, 10) * .25)
    bare = step(a, .83, .842)
    lip = step(a, .79, .83) * (1 - bare)
    c = solid('#dcd6c8') * (.80 + .26 * spec(102, 2.2, 1))[..., None] * (.94 + .1 * spec(103, .8, 40))[..., None]
    damp = step(spec(104, 1.8, 1, aspect=(1, 9)), .60, .95)
    c = mix(c, rgb('#8b806c'), damp * .5)
    c = mix(c, rgb('#efeadd'), lip * .55)
    d1, d2, _ = cells(105, 60, .08, 110)
    crack = (1 - step(d2 - d1, .0004, .0020)) * step(spec(106, 2.2, 2), .5, .66) * (1 - bare)
    c = mix(c, rgb('#5a5044'), crack * .8)
    c = mix(c, brick, bare)
    h = (1 - bare) * 9 + spec(107, 1.6, 8) * 2.4 - crack * 3 + bare * ((1 - joint) * 3 + tone)
    return c, normal(blur(h, .7), .9), (1 - bare) * (1 - crack * .6) * (1 - damp * .3), .93 - .05 * tone, np.zeros((N, N))


def photo(folder, name, ext, size=N, tone=None, sat=1.0):
    """A CC0 photo surface: colour, normal and roughness."""
    d = f'{folder}/{name}_2k_jpg/{name}'
    load = lambda k: np.asarray(Image.open(f'{d}_{k}_2k.jpg').convert('RGB').resize((size, size), Image.LANCZOS), float) / 255
    c, n = load('diff'), load('nor')
    r = load('rough')[:, :, 0]
    try:
        ao = load('ao' if os.path.exists(f'{d}_ao_2k.jpg') else 'AO')[:, :, 0]
        c = c * (.55 + .45 * ao)[..., None]
    except FileNotFoundError:
        pass
    g = c.mean(2, keepdims=True)
    c = g + (c - g) * sat
    if tone is not None:
        c = c * (np.array(rgb(tone)) / c.reshape(-1, 3).mean(0))
    return np.clip(c, 0, 1), n, np.zeros((size, size)), r, np.zeros((size, size))


def save(out, name, maps, q=(82, 86, 78), small=512):
    c, n, t, r, m = maps
    u8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
    Image.fromarray(u8(c)).save(f'{out}/{name}_c.webp', quality=q[0], method=5)
    Image.fromarray(u8(n)).save(f'{out}/{name}_n.webp', quality=q[1], method=5)
    d = Image.fromarray(u8(np.stack([t, r, m], 2)))
    d.resize((small, small), Image.LANCZOS).save(f'{out}/{name}_d.webp', quality=q[2], method=5)
    print(name, [os.path.getsize(f'{out}/{name}_{k}.webp') // 1024 for k in 'cnd'], 'KB  average',
          '#%02x%02x%02x' % tuple(int(x) for x in u8(c).reshape(-1, 3).mean(0)), flush=True)


def main():
    src, out = sys.argv[1:3]
    os.makedirs(out, exist_ok=True)
    if len(sys.argv) > 3:
        for name in sys.argv[3:]:
            save(out, name, globals()[name]())
        return
    for f in (concrete, plate, corrugated, steel, asphalt, stone, tiles, plaster):
        save(out, f.__name__, f())
    save(out, 'soil', photo(src, 'forrest_ground_03', 'jpg', tone='#9c8262', sat=.9))
    save(out, 'grass', photo(src, 'aerial_grass_rock', 'jpg', tone='#77714a', sat=.62))
    save(out, 'gravel', photo(src, 'rock_05', 'jpg', tone='#8b7a66', sat=.8))
    save(out, 'cracked', photo(src, 'sandstone_cracks', 'jpg', tone='#b0946c', sat=.75))
    save(out, 'cliff', photo(src, 'mossy_rock', 'jpg', tone='#857b68', sat=.55))
    save(out, 'planks', photo(src, 'brown_planks_04', 'jpg', tone='#8d755a', sat=.8))
    save(out, 'bark', photo(src, 'bark_brown_02', 'jpg', size=512, tone='#6d5846', sat=.6))


if __name__ == '__main__':
    main()
