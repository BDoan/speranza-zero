"""Turns a photographed sky (CC0, Poly Haven) into the game's sky.

    python -I sky.py <sky.hdr: upper half of a panorama> <out folder>

The photo is turned so its sun stands where the game's sun is, and stretched near the horizon so that
the sun stands higher. Writes sky.exr (light for Blender, without the sun itself), sky.webp (the
picture: from 6 degrees under the horizon up to the zenith) and env.bin (128 x 64 half floats for reflections).
"""
import math
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import bpy
import numpy as np
from PIL import Image
from scipy import ndimage

import ground

LOW = -6.0           # degrees: lowest row of the picture
PEAK = 5.0           # brightest value the picture can hold
SKY_LIGHT = 1.45     # light from the whole sky on level ground (the sun gives about 4)


def load(path):
    im = bpy.data.images.load(path)
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(h, w, 4)[::-1, :, :3].copy()


def main():
    src, out = sys.argv[1:3]
    a = load(src)
    h, w, _ = a.shape
    per = w / 360
    lum = a @ np.array([.2126, .7152, .0722], np.float32)
    hot = lum > lum.max() * .2
    yy, xx = np.nonzero(hot)
    sx, sy = xx.mean(), yy.mean()
    sun_src = 90 - (sy + .5) / per
    # e_src = 90 (k t + (1 - k) t^2), t = e / 90; k puts the photo's sun at the wanted height.
    t = (ground.SUN_ELEVATION - 1.5) / 90
    k = (sun_src / 90 - t * t) / (t - t * t)
    print('sun in the photo', round(sun_src, 1), 'deg; k', round(k, 3))

    def sample(az, el):
        """az: degrees from the sun, to the right; el: degrees up."""
        u = np.clip(el, 0, 90) / 90
        e = 90 * (k * u + (1 - k) * u * u)
        x = (sx + az * per) % w
        y = np.clip((90 - e) * per - .5, 0, h - 1.001)
        b = np.concatenate([a, a[:, :2]], 1)
        return np.stack([ndimage.map_coordinates(b[..., c], [y, x], order=1) for c in range(3)], -1)
    # Azimuths follow the game: longitude = atan2(x, z) of a direction, z = south.
    gx, gz = ground.SUN[0], -ground.SUN[1]
    sun_lon = math.degrees(math.atan2(gx, gz))

    def picture(W, H, lo, hi):
        lon = (np.arange(W) + .5) / W * 360 - 180
        el = hi - (np.arange(H) + .5) / H * (hi - lo)
        L, E = np.meshgrid(lon, el)
        # Seen from inside, longitudes run to the left when they grow (x east, z south).
        return sample(-(L - sun_lon), E), L, E

    full, L, E = picture(2048, 1024, -90, 90)
    fl = full @ np.array([.2126, .7152, .0722])
    cap = np.percentile(fl[E > 2], 99.2)
    full = full * np.minimum(1, cap / np.maximum(fl, 1e-6))[..., None]
    up = np.clip(np.sin(np.radians(E)), 0, 1)
    da = np.cos(np.radians(E)) * (math.pi / 1024) * (2 * math.pi / 2048)
    light = ((full @ np.array([.2126, .7152, .0722])) * up * da).sum()
    gain = SKY_LIGHT / light
    full *= gain
    print('gain', gain, 'zenith', full[40].mean(0), 'horizon', full[500].mean(0))
    # Below the horizon: haze fading into sunlit ground.
    base = np.array([.40, .34, .25]) * .55
    f = np.clip(-E / 7, 0, 1)[..., None]
    env = full * (1 - f) + base * f
    im = bpy.data.images.new('sky', 2048, 1024, float_buffer=True)
    # Blender looks up environments with +Y at the centre and azimuth growing to the left (x east, y north).
    # Blender: u = -atan2(dir.y, dir.x) / (2 pi) + .5
    W = 2048
    u = (np.arange(W) + .5) / W
    ang = -(u - .5) * 2 * math.pi
    dx, dy = np.cos(ang), np.sin(ang)
    lon = np.degrees(np.arctan2(dx, -dy))
    col = ((lon + 180) / 360 * W - .5) % W
    i0 = np.floor(col).astype(int) % W
    env_b = env[:, i0]
    im.pixels.foreach_set(np.concatenate([env_b[::-1], np.ones((1024, 2048, 1))], 2).astype(np.float32).ravel())
    im.filepath_raw, im.file_format = f'{out}/sky.exr', 'OPEN_EXR'
    im.save()
    # The picture for the background, sun included but capped; the game draws the disc's glow.
    p, L2, E2 = picture(4096, 1092, LOW, 90)
    p = np.clip(p * gain, 0, PEAK)
    p = ndimage.gaussian_filter(p, (.35, .35, 0), mode=('nearest', 'wrap', 'nearest'))
    enc = (p / PEAK) ** (1 / 2.4)
    rng = np.random.default_rng(1)
    enc = enc + (rng.random(enc.shape) - .5) / 255
    Image.fromarray((np.clip(enc, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{out}/sky.webp', quality=90, method=5)
    # Reflections: three.js looks panoramas up with u = atan2(z, x) / 2 pi + .5, first row at the bottom.
    ang = (np.arange(W) + .5) / W * 2 * math.pi - math.pi
    lon = np.degrees(np.arctan2(np.cos(ang), np.sin(ang)))
    env_t = env[:, np.floor((lon + 180) / 360 * W - .5).astype(int) % W][::-1]
    small = env_t.reshape(64, 16, 128, 16, 3).mean((1, 3))
    small.astype('<f2').tofile(f'{out}/env.bin')
    import os
    print('sky.webp', os.path.getsize(f'{out}/sky.webp') // 1024, 'KB')
    t = p[::4, ::4]
    t = np.clip(t * .9 / (1 + t * .35), 0, 1) ** (1 / 2.2)
    Image.fromarray((t * 255).astype(np.uint8)).save(f'{out}/sky_preview.jpg', quality=88)


if __name__ == '__main__':
    main()
