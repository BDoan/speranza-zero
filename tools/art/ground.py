"""The shape of the valley: heights, what the ground is made of, and the mountains around it.

Map axes everywhere in the world tools: x = east, y = north (towards the dam), z = up, in metres.
The game's axes are x = east, y = up, z = south.
"""
import hashlib
import os
import tempfile

import numpy as np

import town_plan as town

# The close ground: a rectangle with one height per metre. The upper valley lies between y = -78 and the dam, the town south of it.
WEST, EAST, SOUTH, NORTH = -80, 80, -240, 80
LIMIT = (-71.5, 71.5, -104, 231)    # how far anyone can walk, in the axes of the game: least and greatest x and z
EDGE = -78           # here the upper valley ends at a wall, with the town at its foot
TOWN = -6.0          # height of the town's streets
AROUND = 300         # points in each ring of the mountains
CANAL = (54, 4, -9)  # the stream goes on through the town between two walls: middle, half its width, height of its bed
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
    (0, -75, 71, 3.6, .0, 5),         # the promenade on top of the wall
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
    # Towards the wall the stream cuts deeper, so that one can walk under the promenade.
    cx, wide, bed = CANAL
    fall, lip, foot = town.CASCADE
    mid = creek(y) + (cx - creek(y)) * (1 - step(y, -74, -60))
    gorge = (1 - step(np.abs(x - mid), wide - 1, wide + 1.2 + 2 * step(y, -72, -60))) * (1 - step(y, -72, -52))
    h = h * (1 - gorge) + np.minimum(h, lip) * gorge
    # The town lies at the foot of a wall: level streets, and the bed of the canal, into which the stream falls in steps.
    low = TOWN + .02 * fbm(x / 9, y / 9, 31, 3) * step(ax, 3, 12)
    bed = bed + (lip - bed) * np.clip((y - foot) / (fall - foot), 0, 1)
    low = low + (bed - low) * (1 - step(np.abs(x - cx), wide - 1, wide)) * step(y, -236, -235)
    h = np.where(y < EDGE + 1, low + (h - low) * step(y, EDGE, EDGE + 1), h)
    # Valley sides. Behind the dam they step back in bays.
    bays = step(y, 90, 125) * (1 - step(y, 215, 300)) * (15 + 30 * noise(y / 37 + 40, x / 170, 52) + 10 * noise(x / 21, y / 21, 53))
    # Where the railway goes into the mountain it is hollow.
    bays = np.maximum(np.maximum(bays, 0), 6 * (1 - step(np.abs(y + 204.75), 6.2, 8.2)))
    side = np.maximum(ax - 71 - bays, 0)
    south = np.maximum(-y - 232, 0)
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
    # Rock over the two mouths of the railway tunnel.
    ends = ends + 9 * step(ax, 72.4, 75) * np.exp(-((y + 204.75) / 10) ** 2)
    out = h * (1 - lake) + 12 * lake + wall + hill + shore + ends + peak + ranges
    cx, cy, hx, hy, z = PIT
    return np.where(rect(x, y, cx, cy, hx, hy) > 0, out, z)


def close():
    """The heights of the close ground, one per metre. Row 0 is the north edge, as in the game."""
    x, y = np.meshgrid(np.arange(WEST, EAST + 1.0), np.arange(NORTH, SOUTH - 1.0, -1))
    return x, y, heights(x, y)


def slope(x, y, e=.5):
    dx = (heights(x + e, y) - heights(x - e, y)) / (2 * e)
    dy = (heights(x, y + e) - heights(x, y - e)) / (2 * e)
    return np.hypot(dx, dy)


def spots(n):
    """The middles of the dots of a picture of the close ground that is n dots wide. Row 0 is the north edge."""
    k = (EAST - WEST) / n
    return np.meshgrid(WEST + (np.arange(n) + .5) * k, NORTH - (np.arange(round((NORTH - SOUTH) / k)) + .5) * k)


def place(x, y):
    """Where a spot lies on such a picture: 0..1 from the west and from the south."""
    return np.stack([(x - WEST) / (EAST - WEST), (y - SOUTH) / (NORTH - SOUTH)], -1)


def layers(n=1024):
    """What `cover` works out in a minute, kept for the next script that asks, for as long as this file and the plan of the town stay the same."""
    key = hashlib.sha1(b''.join(open(f, 'rb').read() for f in (__file__, town.__file__))).hexdigest()[:12]
    kept = os.path.join(tempfile.gettempdir(), f'ground-cover-{key}-{n}.npy')
    if os.path.exists(kept):
        return np.load(kept)
    w = cover(n)
    new = f'{kept}.{os.getpid()}.npy'
    np.save(new, w)
    os.replace(new, kept)
    return w


def cover(n):
    """What covers the close ground: grass, gravel, asphalt, rock (the rest is soil, in the town cobbles). (rows, n, 4), row 0 north."""
    x, y = spots(n)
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
    # The town: cobbles, asphalt where the traffic went, ballast under the rails.
    low = y < EDGE + .5

    def inside(r):
        return np.maximum(np.maximum(r[0] - x, x - r[2]), np.maximum(r[1] - y, y - r[3]))
    drive = np.minimum.reduce([np.maximum(inside(town.WALL_STREET), np.abs(y + 88.2) - 2.4), np.maximum(inside(town.QUAY), x - 47.6),
                               np.maximum(inside(town.MAIN_STREET), np.maximum(ax - 4.3, np.where(np.abs(y + 142) < 15.6, 99, -99))), inside((-4.3, -232, 4.3, -199)),
                               np.maximum(inside(town.YARD), np.abs(y + 216) - 3.0)])
    asphalt = np.where(low, 1 - step(drive + edge * .55, -.10, .16), asphalt)
    bed = np.minimum(inside(town.RAILS), inside(town.YARD) + 1.5 * n1)
    dirt = np.maximum(1 - step(bed + edge * .8, -.2, .6), .9 * step(n1 * 1.2 + n2 * .7, .50, .85))
    gravel = np.where(low, dirt, gravel)
    rock = step(s + n2 * .28, .62, .95)
    grass = step(n1 * 1.25 + n2 * .55 + .22 + .25 * step(-x, 30, 50) - .5 * step(rect(x, y, 0, 60, 60, 6), 6, 0), .02, .42)
    # Between the cobbles it grows where nobody walks: along the cliffs, behind the houses, in patches.
    walked = np.minimum.reduce([inside(r) for r in town.STREETS])
    wild = step(n1 * 1.3 + n2 * .7 - .45 + .75 * step(ax, 60, 71) + .35 * step(walked, 0, 5) + .5 * step(-y, 222, 234), .02, .42)
    grass = np.where(low, wild * (1 - .7 * asphalt), grass)
    grass = grass * (1 - gravel) * (1 - rock)
    gravel = gravel * (1 - rock * .6)
    w = np.stack([grass, gravel, asphalt, rock], 2)
    w[..., 0] *= 1 - w[..., 2]
    w[..., 1] *= 1 - w[..., 2]
    return np.clip(w, 0, 1)


def rim(around):
    """Points round the close ground, a metre inside its edge, counter-clockwise from the east. A little closer together in the north."""
    a, b, c, d = WEST + 1, EAST - 1, SOUTH + 1, NORTH - 1
    corners = np.array([(b, (c + d) / 2), (b, d), (a, d), (a, c), (b, c), (b, (c + d) / 2)], float)
    way = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(corners, axis=0).T))])
    fine = np.linspace(0, way[-1], 4000)
    p = np.stack([np.interp(fine, way, corners[:, i]) for i in (0, 1)], 1)
    dense = np.cumsum(1 + .9 * step(p[:, 1], d - 60, d))
    at = np.interp(np.arange(around) / around * (dense[-1] - dense[0]) + dense[0], dense, fine)
    return np.stack([np.interp(at, way, corners[:, i]) for i in (0, 1)], 1)


def backdrop(rings=76, around=AROUND, far=1500):
    """Rings from the edge of the close ground to the horizon, a rectangle at first and round further out:
    vertices (ring by ring), quads. The mountains in the north get more of the points."""
    mid = np.array([(WEST + EAST) / 2, (SOUTH + NORTH) / 2])
    p = rim(around) - mid
    near = np.hypot(*p.T)
    t = np.linspace(0, 1, rings)[:, None]
    r = near * (far / near) ** t
    x, y = mid[0] + p[:, 0] / near * r, mid[1] + p[:, 1] / near * r
    # What is finer than the grid would turn into streaks: average over the size of a cell.
    side = np.hypot(np.roll(x, -1, 1) - x, np.roll(y, -1, 1) - y)
    size = np.maximum(side, np.gradient(r, axis=0))
    z = np.zeros_like(x)
    for dx, dy in ((0, 0), (.2, .12), (-.2, -.12), (.12, -.2), (-.12, .2)):
        z += heights(x + dx * size, y + dy * size) / 5
    away = step(r - near, 0, 21)
    z = heights(x, y) * (1 - away) + z * away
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
    from scipy import ndimage
    x, y, h = close()
    print('close', h.shape, h.min(), h.max())
    w = layers(640)
    rows, cols = w.shape[:2]
    col = np.array([[.35, .42, .18], [.55, .5, .42], [.28, .28, .28], [.5, .45, .4]])
    base = np.ones((rows, cols, 3)) * [.6, .5, .36]
    for i in range(4):
        base = base * (1 - w[..., i:i + 1]) + col[i] * w[..., i:i + 1]
    hh = ndimage.zoom(h, (rows / h.shape[0], cols / h.shape[1]), order=1)
    gy, gx = np.gradient(hh, .25)
    sh = np.clip(1 + (-gx * SUN[0] + gy * SUN[1]) * .9, .3, 1.7)
    Image.fromarray((np.clip(base * sh[..., None], 0, 1) * 255).astype(np.uint8)).save(sys.argv[1])
    p, q = backdrop()
    print('backdrop', len(p), len(q) * 2, 'triangles; top', p[:, 2].max(), 'at', p[p[:, 2].argmax()])
    for a in ((84, 60), (150, 80), (260, 120), (-84, 60), (-150, 80), (84, -160), (-84, -160), (0, -244), (-30, -270), (0, -320)):
        print(a, round(float(heights(*a)), 1))
