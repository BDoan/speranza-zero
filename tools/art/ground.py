"""The shape of the valley: heights, what the ground is made of, and the mountains around it.

Map axes everywhere in the world tools: x = east, y = north (towards the dam), z = up, in metres.
The game's axes are x = east, y = up, z = south.
"""
import numpy as np

HALF = 80            # the close ground is a square of +-80 m, one height per metre
SUN_ELEVATION = 25.0
SUN = np.array([.80, -.60])  # direction to the sun on the map: south-east
SUN = SUN / np.hypot(*SUN)


def _hash(ix, iy, seed):
    h = (ix.astype(np.int64) * 374761393 + iy.astype(np.int64) * 668265263 + seed * 1442695041) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffff) / 65535 * 2 * np.pi


def noise(x, y, seed=0):
    """Gradient noise, about -0.7..0.7."""
    ix, iy = np.floor(x), np.floor(y)
    fx, fy = x - ix, y - iy
    u, v = fx * fx * fx * (fx * (fx * 6 - 15) + 10), fy * fy * fy * (fy * (fy * 6 - 15) + 10)

    def g(ox, oy):
        a = _hash(ix + ox, iy + oy, seed)
        return np.cos(a) * (fx - ox) + np.sin(a) * (fy - oy)
    return (g(0, 0) * (1 - u) + g(1, 0) * u) * (1 - v) + (g(0, 1) * (1 - u) + g(1, 1) * u) * v


def fbm(x, y, seed=0, octaves=4, gain=.5):
    s, a, t = 0, 1, 0
    for i in range(octaves):
        s = s + noise(x * 2 ** i + 17.3 * i, y * 2 ** i - 9.1 * i, seed + i) * a
        t += a
        a *= gain
    return s / t * 1.4


def ridged(x, y, seed=0, octaves=5):
    s, a, w = 0, .5, 1
    for i in range(octaves):
        n = 1 - np.abs(noise(x * 2 ** i + 5.2 * i, y * 2 ** i + 3.7 * i, seed + i)) * 1.55
        n = np.clip(n, 0, 1) ** 2 * w
        w = np.clip(n * 1.6, 0, 1)
        s = s + n * a
        a *= .5
    return s


def step(v, a, b):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def rect(x, y, cx, cy, hx, hy):
    """Distance outside a rectangle (0 inside)."""
    return np.hypot(np.maximum(np.abs(x - cx) - hx, 0), np.maximum(np.abs(y - cy) - hy, 0))


def creek(y):
    return 50 + 5 * np.sin(y / 15 + .6) + 2 * np.sin(y / 6.2)


# Places the ground must be level: centre, half size, height, how far it blends out.
PADS = [
    (0, -57, 9, 9, .0, 9),            # where you arrive
    (-26, 11, 13, 10, .0, 6),         # turbine hall
    (28, 20, 9, 8, .0, 6),            # relay house
    (46, 54, 9, 9, .0, 7), (-46, 54, 9, 9, .0, 7),      # lift stations
    (-47, -14, 7, 6, 1.6, 6), (-52, -35, 6, 6, 1.9, 6), (-60, -24, 3, 3, 2.3, 4),   # hamlet
    (40, -24, 11, 9, .0, 6),          # container yard
    (0, 62, 34, 5, .0, 5),            # pool
    (-57, 29, 15.5, 20.5, .2, 5),     # hotel and the square before it
    (31, 65, 4, 6, .0, 4), (-60, 65, 4, 6, .0, 4), (-43, 67.5, 8, 4, .0, 3),    # before the dam: two gates and the steel stairs
]
LAKE = 20.3          # height of the water behind the dam
# The machine hall lies under the lake: here the ground makes room for it (centre, half size, height).
PIT = (-8.5, 89.25, 60.5, 17.75, -7.0)


def heights(x, y):
    """Ground height at map positions. Works for the close ground and the mountains."""
    x, y = np.asarray(x, float), np.asarray(y, float)
    ax = np.abs(x)
    h = fbm(x / 34, y / 34, 3, 3) * 1.9 + fbm(x / 9, y / 9, 11, 3) * .42
    # A hill with the old hamlet on the west side, a dry stream bed on the east.
    h = h + 2.3 * step(-x, 34, 52) * step(-y, -34, -14) * (1 - step(-y, 52, 74) * .5)
    d = np.abs(x - creek(y))
    h = h - 1.75 * (1 - step(d, 1.6, 6.0)) * (1 - step(y, 28, 42))
    h = h + 1.0 * np.exp(-((x + 14) ** 2 + (y + 45) ** 2) / 60) + 1.2 * np.exp(-((x - 17) ** 2 + (y + 48) ** 2) / 70)
    # Roads lie flat.
    road = np.minimum(np.where(y < 60, ax, np.hypot(ax, y - 60)), np.abs(y - 6))
    k = step(road, 5.0, 12.0)
    h = h * k + .03 * (1 - k)
    for cx, cy, hx, hy, z, r in PADS:
        t = 1 - step(rect(x, y, cx, cy, hx, hy), 0, r)
        h = h * (1 - t) + z * t
    # The crater of the fallen supply pod.
    c = np.hypot(x - 10, y - 30)
    h = h - 1.35 * (1 - step(c, 1.2, 5.2)) + .55 * np.exp(-((c - 6.1) / 1.25) ** 2) * (.75 + .5 * noise(x / 2, y / 2, 5))
    # Water basin below the dam, and its banks beside it.
    inside = 1 - step(rect(x, y, 0, 65.5, 25.4, 6.4), 0, .8)
    h = h * (1 - inside) - 2.6 * inside
    # Valley sides. Behind the dam they step back in bays.
    bays = step(y, 90, 125) * (1 - step(y, 215, 300)) * (15 + 30 * noise(y / 37 + 40, x / 170, 52) + 10 * noise(x / 21, y / 21, 53))
    side = np.maximum(ax - 71 - np.maximum(bays, 0), 0)
    south = np.maximum(-y - 72, 0)
    big = ridged(x / 420, y / 420, 40)
    mid = ridged(x / 120, y / 120, 60, 4)
    rough = fbm(x / 26, y / 26, 80, 4)
    wall = 30 * step(side, 0, 34) + 210 * (1 - np.exp(-side / 520)) * (.5 + 1.1 * big) + 34 * mid * step(side, 6, 90)
    # The east side stays low enough to let the sun in.
    wall = wall * (1 - .58 * step(x, 74, 120)) + rough * 5.5 * step(side, 1.5, 16)
    hill = 7 * step(south, 0, 26) + south * .055 + 26 * mid * step(south, 20, 200)
    far = np.hypot(x * .8, y)
    peak = 560 * np.exp(-((x + 190) ** 2 / 300 ** 2 + (y - 1180) ** 2 / 330 ** 2)) * (.5 + .9 * ridged(x / 300, y / 300, 90, 6))
    peak = peak + 330 * np.exp(-((x - 430) ** 2 / 280 ** 2 + (y - 1000) ** 2 / 260 ** 2)) * (.55 + .8 * ridged(x / 250, y / 250, 93, 6))
    ranges = 150 * step(far, 420, 1100) * big
    # Behind the dam lies the lake: its bed, the far shore, and the rock that holds the ends of the dam.
    lake = step(y, 76, 84) * (1 - step(y, 215, 330))
    shore = (22 + .05 * y) * step(y, 215, 330)
    ends = 7 * step(ax, 72, 82) * np.exp(-((y - 84) / 12) ** 2) * step(y, 72, 80)
    out = h * (1 - lake) + 12 * lake + wall + hill + shore + ends + peak + ranges
    cx, cy, hx, hy, z = PIT
    return np.where(rect(x, y, cx, cy, hx, hy) > 0, out, z)


def close():
    """The 161 x 161 heights of the close ground. Row 0 is the north edge, as in the game (z = -80)."""
    n = HALF * 2 + 1
    a = np.linspace(-HALF, HALF, n)
    x, y = np.meshgrid(a, -a)
    return x, y, heights(x, y)


def slope(x, y, e=.5):
    dx = (heights(x + e, y) - heights(x - e, y)) / (2 * e)
    dy = (heights(x, y + e) - heights(x, y - e)) / (2 * e)
    return np.hypot(dx, dy)


def layers(n=1024):
    """What covers the close ground: grass, gravel, asphalt, rock (the rest is soil). (n, n, 4), row 0 north."""
    a = (np.arange(n) + .5) / n * 2 * HALF - HALF
    x, y = np.meshgrid(a, -a)
    ax = np.abs(x)
    n1, n2, n3 = fbm(x / 11, y / 11, 21, 4), fbm(x / 2.6, y / 2.6, 25, 4), fbm(x / .8, y / .8, 29, 3)
    edge = n1 * 1.1 + n2 * .8 + n3 * .35
    ns = np.where(y < 48, ax, 99)
    road = np.minimum(ns - 4.3, np.abs(y - 6) - 3.7)
    corner = np.hypot(np.maximum(8.2 - ax, 0) * (ax > 4), np.maximum(7.6 - np.abs(y - 6), 0) * (np.abs(y - 6) > 3))
    asphalt = 1 - step(road + edge * .55, -.10, .16)
    apron = np.minimum.reduce([rect(x, y, 0, 53, 22, 4.5), rect(x, y, 40, -24, 10.5, 8), rect(x, y, -13.2, 12, 3.0, 7),
                               rect(x, y, 17, 20, 4, 5), rect(x, y, -45.6, 28, 4.4, 14.5),
                               rect(x, y, 31, 67, 3.6, 4), rect(x, y, -60, 67, 3.6, 4)])
    worn = 1 - step(apron + edge * 1.5, .0, .5)
    paths = np.minimum.reduce([np.abs(y - 50 - 1.5 * np.sin(x / 9)) + np.maximum(ax - 48, 0) - 1.6,
                               np.hypot(x - 10, y - 30) - 7.2,
                               np.abs(x - creek(y)) + 60 * step(y, 30, 42) - 3.4,
                               rect(x, y, 28, 20, 9, 8) - .5, rect(x, y, -26, 11, 12, 9) - 1.0,
                               np.maximum(np.abs(y + 14 - (x + 47) * .10) - 1.3, np.maximum(-x - 47, x + 4)),
                               rect(x, y, -46, 28, 5.5, 18) - .5,
                               np.abs(x - 31 - 1.2 * np.sin(y / 3)) - 1.7 + 60 * step(-y, -51, -49), np.abs(x + 60 + 1.5 * np.sin(y / 4)) - 1.7 + 60 * step(-y, -51, -49),
                               np.maximum(np.abs(y - 68.8) - 1.3, np.abs(x + 53) - 7)])
    gravel = np.maximum(1 - step(road + edge * 1.3, .5, 2.1), 1 - step(paths + edge * 1.4, .0, 1.4))
    gravel = np.maximum(gravel, worn)
    s = slope(x, y)
    rock = step(s + n2 * .28, .62, .95)
    grass = step(n1 * 1.25 + n2 * .55 + .22 + .25 * step(-x, 30, 50) - .5 * step(rect(x, y, 0, 60, 60, 6), 6, 0), .02, .42)
    grass = grass * (1 - gravel) * (1 - rock)
    gravel = gravel * (1 - rock * .6)
    w = np.stack([grass, gravel, asphalt, rock], 2)
    w[..., 0] *= 1 - w[..., 2]
    w[..., 1] *= 1 - w[..., 2]
    return np.clip(w, 0, 1)


def backdrop(rings=76, around=232, far=1500):
    """Rings from the edge of the close ground to the horizon, square at first and round further out:
    vertices (ring by ring), quads. The mountains in the north get more of the points."""
    t = np.linspace(0, 1, rings)
    r = 79 * (far / 79) ** t
    # Same step round the edge, a little closer together towards the north.
    a = np.linspace(0, 2 * np.pi, around, endpoint=False)
    a = a - .42 * np.sin(a - np.pi / 2)
    c, s = np.cos(a), np.sin(a)
    box = 1 / np.maximum(np.abs(c), np.abs(s))
    k = step(r, 90, 330)[:, None]
    rad = r[:, None] * (box * (1 - k) + k)
    x, y = rad * c, rad * s
    # What is finer than the grid would turn into streaks: average over the size of a cell.
    size = np.maximum(r * 2 * np.pi / around, np.gradient(r))[:, None] * np.ones(around)
    z = np.zeros_like(x)
    for dx, dy in ((0, 0), (.2, .12), (-.2, -.12), (.12, -.2), (-.12, .2)):
        z += heights(x + dx * size, y + dy * size) / 5
    near = step(r, 79, 100)[:, None]
    z = heights(x, y) * (1 - near) + z * near
    z[0] -= .35
    q = []
    for j in range(rings - 1):
        for i in range(around):
            n = (i + 1) % around
            q.append((j * around + i, (j + 1) * around + i, (j + 1) * around + n, j * around + n))
    return np.stack([x.ravel(), y.ravel(), z.ravel()], 1), np.array(q)


def sunlit(p, reach=700, steps=70):
    """1 where the mountains let the sun through, softly."""
    t = np.linspace(4, reach ** .5, steps) ** 2
    slope_ = np.tan(np.radians(SUN_ELEVATION))
    low = np.full(len(p), 9.0)
    for s in t:
        h = heights(p[:, 0] + SUN[0] * s, p[:, 1] + SUN[1] * s)
        low = np.minimum(low, (p[:, 2] + 1 + s * slope_ - h) / (s * .05 + 1))
    return step(low, -.4, .6)


if __name__ == '__main__':
    import sys
    from PIL import Image
    x, y, h = close()
    print('close', h.min(), h.max())
    w = layers(640)
    col = np.array([[.35, .42, .18], [.55, .5, .42], [.28, .28, .28], [.5, .45, .4]])
    base = np.ones((640, 640, 3)) * [.6, .5, .36]
    for i in range(4):
        base = base * (1 - w[..., i:i + 1]) + col[i] * w[..., i:i + 1]
    from scipy import ndimage
    hh = ndimage.zoom(h, 640 / 161, order=1)
    gy, gx = np.gradient(hh, .25)
    sh = np.clip(1 + (-gx * SUN[0] + gy * SUN[1]) * .9, .3, 1.7)
    Image.fromarray((np.clip(base * sh[..., None], 0, 1) * 255).astype(np.uint8)).save(sys.argv[1])
    p, q = backdrop()
    print('backdrop', len(p), len(q) * 2, 'triangles; top', p[:, 2].max(), 'at', p[p[:, 2].argmax()])
    for a in ((84, 60), (150, 80), (260, 120), (-84, 60), (-150, 80), (0, -84), (-30, -110)):
        print(a, round(float(heights(*a)), 1))
