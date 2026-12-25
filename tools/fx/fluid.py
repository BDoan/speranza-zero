"""Hot gas in a box: the solver behind the pictures of fire and smoke (sheets.py).

Arrays are [z][y][x], y up. Speeds are in cells per unit of time. The box has no walls: what leaves on
one side would come back on the other, so nothing may get that far.
"""
import numba as nb
import numpy as np
import scipy.fft as sf


@nb.njit(parallel=True, fastmath=True, cache=True)
def _trace(out, lo, hi, f, u, v, w, dt):
    nz, ny, nx = f.shape
    for k in nb.prange(nz):
        for j in range(ny):
            for i in range(nx):
                x = min(max(i - dt * u[k, j, i], 0.0), nx - 1.001)
                y = min(max(j - dt * v[k, j, i], 0.0), ny - 1.001)
                z = min(max(k - dt * w[k, j, i], 0.0), nz - 1.001)
                a, b, c = int(x), int(y), int(z)
                fx, fy, fz = x - a, y - b, z - c
                p = f[c, b, a]; q = f[c, b, a + 1]; r = f[c, b + 1, a]; s = f[c, b + 1, a + 1]
                P = f[c + 1, b, a]; Q = f[c + 1, b, a + 1]; R = f[c + 1, b + 1, a]; S = f[c + 1, b + 1, a + 1]
                near = (p * (1 - fx) + q * fx) * (1 - fy) + (r * (1 - fx) + s * fx) * fy
                far = (P * (1 - fx) + Q * fx) * (1 - fy) + (R * (1 - fx) + S * fx) * fy
                out[k, j, i] = near * (1 - fz) + far * fz
                lo[k, j, i] = min(p, q, r, s, P, Q, R, S)
                hi[k, j, i] = max(p, q, r, s, P, Q, R, S)


@nb.njit(parallel=True, fastmath=True, cache=True)
def _sharpen(out, f, there, back, lo, hi):
    nz, ny, nx = f.shape
    for k in nb.prange(nz):
        for j in range(ny):
            for i in range(nx):
                out[k, j, i] = min(max(there[k, j, i] + 0.5 * (f[k, j, i] - back[k, j, i]), lo[k, j, i]), hi[k, j, i])


@nb.njit(parallel=True, fastmath=True, cache=True)
def _curl(u, v, w, push):
    nz, ny, nx = u.shape
    ox = np.zeros_like(u); oy = np.zeros_like(u); oz = np.zeros_like(u); m = np.zeros_like(u)
    for k in nb.prange(1, nz - 1):
        for j in range(1, ny - 1):
            for i in range(1, nx - 1):
                a = (w[k, j + 1, i] - w[k, j - 1, i] - v[k + 1, j, i] + v[k - 1, j, i]) * .5
                b = (u[k + 1, j, i] - u[k - 1, j, i] - w[k, j, i + 1] + w[k, j, i - 1]) * .5
                c = (v[k, j, i + 1] - v[k, j, i - 1] - u[k, j + 1, i] + u[k, j - 1, i]) * .5
                ox[k, j, i] = a; oy[k, j, i] = b; oz[k, j, i] = c
                m[k, j, i] = np.sqrt(a * a + b * b + c * c)
    for k in nb.prange(2, nz - 2):
        for j in range(2, ny - 2):
            for i in range(2, nx - 2):
                gx = m[k, j, i + 1] - m[k, j, i - 1]
                gy = m[k, j + 1, i] - m[k, j - 1, i]
                gz = m[k + 1, j, i] - m[k - 1, j, i]
                n = push / (np.sqrt(gx * gx + gy * gy + gz * gz) + 1e-5)
                u[k, j, i] += n * (gy * oz[k, j, i] - gz * oy[k, j, i])
                v[k, j, i] += n * (gz * ox[k, j, i] - gx * oz[k, j, i])
                w[k, j, i] += n * (gx * oy[k, j, i] - gy * ox[k, j, i])


class Fluid:
    """`u v w`: speed. `heat`: 1 = burning white. `smoke`: how thick it is."""

    def __init__(self, nz, ny, nx):
        self.n = (nz, ny, nx)
        self.u, self.v, self.w, self.heat, self.smoke = (np.zeros(self.n, np.float32) for _ in range(5))
        self._t = [np.zeros(self.n, np.float32) for _ in range(6)]
        kz = sf.fftfreq(nz).astype(np.float32)[:, None, None] * 2 * np.pi
        ky = sf.fftfreq(ny).astype(np.float32)[None, :, None] * 2 * np.pi
        kx = sf.rfftfreq(nx).astype(np.float32)[None, None, :] * 2 * np.pi
        # The slope as neighbouring cells see it; the exact one would leave a chequerboard behind.
        self.k = np.sin(kx), np.sin(ky), np.sin(kz)
        k2 = sum(k * k for k in self.k)
        k2[k2 < 1e-9] = 1e9
        self.ik2 = 1 / k2
        self.soft = np.exp(-((kx * kx + ky * ky + kz * kz) / 7) ** 4)

    def _move(self, f, dt, u, v, w):
        a, b, lo, hi, l2, h2 = self._t
        _trace(a, lo, hi, f, u, v, w, dt)
        _trace(b, l2, h2, a, u, v, w, -dt)
        out = np.empty_like(f)
        _sharpen(out, f, a, b, lo, hi)
        return out

    def settle(self, swell=None):
        """Makes the gas flow around itself instead of piling up. `swell`: where it grows, as burning gas does."""
        F = [sf.rfftn(a, workers=-1) for a in (self.u, self.v, self.w)]
        p = sum(k * f for k, f in zip(self.k, F))
        if swell is not None:
            p = p + 1j * sf.rfftn(swell.astype(np.float32), workers=-1)
        p = p * self.ik2
        self.u, self.v, self.w = (sf.irfftn((f - k * p) * self.soft, s=self.n, workers=-1).astype(np.float32) for k, f in zip(self.k, F))

    def step(self, dt, curl, drag, swell=None):
        """One step: small whirls are kept alive (`curl`), then everything is carried along."""
        _curl(self.u, self.v, self.w, curl * dt)
        self.settle(swell)
        u, v, w = self.u, self.v, self.w
        k = np.float32(np.exp(-dt * drag))
        self.u, self.v, self.w = (self._move(a, dt, u, v, w) * k for a in (u, v, w))
        self.heat = self._move(self.heat, dt, u, v, w)
        self.smoke = self._move(self.smoke, dt, u, v, w)

    @property
    def fastest(self):
        return max(float(np.abs(a).max()) for a in (self.u, self.v, self.w))


def clouds(n, seed, fall, first):
    """A random field, soft at large sizes and weaker the smaller they get."""
    F = sf.rfftn(np.random.default_rng(seed).standard_normal(n).astype(np.float32), workers=-1)
    k = np.sqrt((sf.fftfreq(n[0])[:, None, None] * n[0]) ** 2 + (sf.fftfreq(n[1])[None, :, None] * n[1]) ** 2 + (sf.rfftfreq(n[2])[None, None, :] * n[2]) ** 2)
    f = sf.irfftn(F * np.where(k < first, 0, 1 / np.maximum(k, 1) ** fall), s=n, workers=-1)
    return (f / f.std()).astype(np.float32)


def photograph(heat, smoke, thick):
    """Looks along z. Returns three pictures, top row first: how much is there, how much light from above it gets, how hot it is."""
    hot = np.clip(heat, 0, 1.2)
    above = np.cumsum(smoke[:, ::-1], axis=1)[:, ::-1] - smoke
    beside = np.cumsum(smoke[:, :, ::-1], axis=2)[:, :, ::-1] - smoke
    light = .62 * np.exp(-.42 * thick * above) + .25 * np.exp(-.42 * thick * beside) + .13
    a = 1 - np.exp(-thick * (smoke + 1.3 * hot))
    left = np.cumprod(np.concatenate([np.ones_like(a[:1]), 1 - a[:-1]]), axis=0) * a
    much = left.sum(0)
    each = np.maximum(much, 1e-4)
    return much[::-1], ((left * light).sum(0) / each)[::-1], ((left * hot).sum(0) / each)[::-1]
