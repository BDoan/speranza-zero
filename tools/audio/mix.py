"""Mixes the recorded sounds of the game: `python tools/audio/mix.py` (needs numpy, scipy and ffmpeg).

Reads tools/audio/takes (made with AI, the prompts are in docs/SOUND.md) and tools/audio/free (CC0), layers them with noise,
tones and ringing metal, and brings each to the loudness it should have on a phone. Writes to public/assets/audio:

  sounds.ogg   every sound, one after another
  voice.ogg    what the player's lifter says, every line packed on its own
  sounds.json  where each one begins and how long it is, in seconds; several places = several takes of the same thing.
               For what is said: the byte it begins with, how many bytes, how many seconds

A phone's speaker gives back next to nothing below 180 Hz. So the bass of every bang also gets overtones that it can play, and
loudness is measured without what it cannot.
"""
import json
import pathlib
import subprocess
from concurrent.futures import ThreadPoolExecutor
from functools import cache

import numpy as np
from scipy.ndimage import gaussian_filter1d, minimum_filter1d, uniform_filter1d
from scipy.signal import butter, fftconvolve, lfilter, resample_poly, sosfilt

from bank import BAND, GAP

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent.parent / 'public/assets/audio'
SR = 48000
rng = np.random.default_rng(7)


# ---------------------------------------------------------------- tools

def load(path):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).astype(np.float64)


def fade(x, out=0.05, into=0.0):
    x = x.copy()
    n = min(len(x), int(out * SR))
    x[len(x) - n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    m = min(len(x), int(into * SR))
    if m:
        x[:m] *= np.linspace(0, 1, m)
    return x


def take(name, long=9.0, start=None, rate=1.0, out=0.08):
    """A recording from where it begins to sound, played faster or slower, no longer than `long` seconds.
    One that is not here yet is not a number, and neither is anything made from it: `sound` leaves that out."""
    path = HERE / 'takes' / f'{name}.ogg'
    x = load(path) if path.exists() else np.full(30 * SR, np.nan)
    return cut(x, long, start, rate, out)


def free(name, long=9.0, start=None, rate=1.0, out=0.08):
    return cut(load(next((HERE / 'free').glob(f'{name}.*'))), long, start, rate, out)


@cache
def band_of(instrument):
    return load(HERE / 'free' / f'band-{instrument}.ogg')


def played(instrument, key, long=9.0, out=0.03):
    """A note of the band that `bank.py` has brought: 60 is the middle C. For drums, which drum it is."""
    _, held, ring_, keys = BAND[instrument]
    at = keys.index(key) * (held + ring_ + GAP)
    return cut(band_of(instrument)[int(at * SR):int((at + held + ring_) * SR)], long, 0, 1, out)


def cut(x, long, start, rate, out):
    x = x / max(1e-9, np.abs(x).max())
    if start is None:
        w = 96
        e = np.abs(x[:len(x) // w * w]).reshape(-1, w).max(1)
        start = max(0, np.argmax(e > 0.1) * w / SR - 0.002)
    x = x[int(start * SR):]
    if rate != 1:
        x = resample_poly(x, 200, round(200 * rate))
    return fade(x[:int(long * SR)], out)


def band(x, lo, hi, order=2):
    if lo:
        x = sosfilt(butter(order, lo, 'hp', fs=SR, output='sos'), x)
    if hi:
        x = sosfilt(butter(order, hi, 'lp', fs=SR, output='sos'), x)
    return x


def stack(*layers):
    """Layers as (sound, gain, second)."""
    end = max(int(a * SR) + len(x) for x, _, a in layers)
    y = np.zeros(end)
    for x, g, a in layers:
        i = int(a * SR)
        y[i:i + len(x)] += g * x
    return y


def t_(long):
    return np.arange(int(long * SR)) / SR


def noise(long, f0, f1=None, sweep=0.1, tau=0.1, kind='lp', attack=0.0005):
    """Noise through a filter that closes (or opens) while it dies away."""
    n = int(long * SR)
    x = rng.standard_normal(n)
    f1 = f1 or f0
    y = np.empty(n)
    size = 64
    zi = np.zeros(2)
    for i in range(0, n, size):
        f = f1 + (f0 - f1) * np.exp(-i / SR / sweep)
        b, a = butter(2, min(f, SR * 0.45), 'hp' if kind == 'hp' else 'lp', fs=SR)
        y[i:i + size], zi = lfilter(b, a, x[i:i + size], zi=zi)
    t = t_(long)[:n]
    y *= np.minimum(1, t / attack) * np.exp(-t / tau)
    return y / np.abs(y).max()


def tone(long, f0, f1=None, sweep=0.05, tau=0.1, attack=0.001, shape='sin', line=False):
    t = t_(long)
    f1 = f1 or f0
    f = f0 + (f1 - f0) * np.minimum(1, t / sweep) if line else f1 + (f0 - f1) * np.exp(-t / sweep)
    p = np.cumsum(f) / SR
    y = np.sin(2 * np.pi * p) if shape == 'sin' else 2 * (p % 1) - 1 if shape == 'saw' else np.sign(np.sin(2 * np.pi * p))
    return y * np.minimum(1, t / attack) * np.exp(-t / tau)


def ring(freqs, tau=0.1, long=None):
    long = long or min(3, tau * 7)
    t = t_(long)
    return sum(np.sin(2 * np.pi * f * t + i) * np.exp(-t / (tau / (1 + 0.35 * i))) / (1 + 0.5 * i) for i, f in enumerate(freqs))


def pluck(f, long, tau, dull=0.5, sag=0.0, taut=0.03):
    """A taut wire that is let go: noise goes round and round in a loop and gets softer. `sag`: how much higher it begins."""
    n = max(2, round(SR / f))
    lap = rng.uniform(-1, 1, n)
    keep = np.exp(-1 / (f * tau))
    laps = []
    for _ in range(int(long * (1 + sag) * f) + 2):
        laps.append(lap)
        lap = keep * ((1 - dull) * lap + dull * np.roll(lap, -1))
    y = np.concatenate(laps)
    return np.interp(np.cumsum(1 + sag * np.exp(-t_(long) / taut)), np.arange(len(y)), y)


def glide(x, long, path):
    """Plays a steady note at a changing speed, so that it slides. `path`: (moment from 0 to 1, speed)."""
    t = t_(long)
    speed = np.interp(t / long, [k for k, _ in path], [np.log(v) for _, v in path])
    speed = np.exp(uniform_filter1d(speed, int(0.09 * SR), mode='nearest'))
    return np.interp(np.cumsum(speed), np.arange(len(x)), x, right=0) * np.minimum(1, t / 0.02) * np.minimum(1, (long - t) / 0.05)


def bell(f):
    return [f * k for k in (1, 2.0, 2.4, 3.0, 4.07, 5.33)]


def drive(x, k):
    return np.tanh(x * k) / np.tanh(k)


def warm(x, k=1.0):
    """Adds the overtones of the bass, for speakers that cannot play the bass itself."""
    low = band(x, 40, 170)
    peak = np.abs(low).max() + 1e-9
    return x + k * band(drive(low / peak, 7) * peak, 190, 1100)


def echo(x, *taps, dark=1400):
    """A few answers from walls, each darker than the sound itself. Taps as (second, gain)."""
    d = band(x, 120, dark)
    return stack((x, 1, 0), *[(d, g, a) for a, g in taps])


def dense(x, ratio=0.5, slow=0.05):
    """Brings up what is quiet: the tail of a bang, the body of a roar."""
    e = np.sqrt(np.maximum(0, uniform_filter1d(x * x, int(slow * SR)))) + 1e-4
    top = e.max()
    return x * (e / top) ** (ratio - 1) * (e > 2e-3 * top)


def loud(x):
    """How loud the loudest 60 ms are on a phone, in dB."""
    h = band(x, 180, None)
    n = int(0.06 * SR)
    c = np.cumsum(np.r_[0, np.r_[h, np.zeros(n)] ** 2])
    return 10 * np.log10((c[n:] - c[:-n]).max() / n + 1e-12)


def limit(x, top=0.97):
    """Holds down the peaks. The gain moves within a few thousandths of a second, before the peak is there."""
    n = int(0.002 * SR)
    g = np.minimum(1, top / np.maximum(np.abs(x), 1e-9))
    g = minimum_filter1d(g, 2 * n + 1)
    g = minimum_filter1d(g, int(0.012 * SR), origin=-int(0.005 * SR))
    return x * uniform_filter1d(g, 2 * n + 1)


def finish(x, want, out=0.06):
    """To this loudness, with no peak above full scale."""
    x = band(x, 32, None)
    x = fade(x, out)
    x = x / np.abs(x).max()
    y = x
    gain = 1.0
    for _ in range(10):
        y = limit(np.tanh(x * gain * 0.8) / 0.8)
        d = want - loud(y)
        if abs(d) < 0.2:
            break
        gain *= 10 ** (np.clip(d, -6, 6) / 20)
        if gain > 12:
            break
    return y


# ---------------------------------------------------------------- the sounds

CRACK = lambda g=1.0: (noise(0.05, 2600, tau=0.004, kind='hp', attack=0.0002), g, 0.001)
S = {}
# These go round and round.
ENDLESS = set()
# Of these the longest, which are only heard in one place. They are packed one by one, and the game unpacks them on the spot.
ROUNDS = ('muzak', 'musicbox', 'polka', 'film-love', 'film-horror', 'film-slides', 'projector', 'popcorn')


def sound(name, want, *versions, out=0.06):
    if any(np.isnan(v).any() for v in versions):
        print(f'{name}: waits for a recording')
        return
    S[name] = [finish(v, want, out) for v in versions]


def endless(name, want, x, fold):
    """Its last `fold` seconds are laid over its beginning, so that one round leads into the next. Music that fits already has 0.
    `want`: how loud it is on a phone all in all, in dB."""
    n = int(fold * SR)
    u = np.linspace(0, 1, n)
    x = x / np.abs(x).max()
    y = x[:len(x) - n].copy()
    y[:n] = y[:n] * np.sqrt(u) + x[len(x) - n:] * np.sqrt(1 - u)
    gain = 1.0
    for _ in range(12):
        z = limit(np.tanh(y * gain * 0.8) / 0.8)
        d = want - 10 * np.log10((band(z, 180, None) ** 2).mean())
        if abs(d) < 0.1:
            break
        gain *= 10 ** (np.clip(d, -6, 6) / 20)
    S[name] = [z]
    ENDLESS.add(name)


def guns():
    sound('gun-carbine74', -8.2, *[
        warm(dense(stack((take(f'gun-carbine-{i}', 0.62), 1, 0), CRACK(0.6), (tone(0.4, 190, 58, 0.017, 0.07), 0.55, 0)), 0.8)) for i in range(3)])
    sound('gun-vesper9', -9.4, *[
        warm(dense(stack((take(f'gun-smg-{i}', 0.42), 1, 0), CRACK(0.6), (tone(0.3, 260, 80, 0.014, 0.05), 0.5, 0)), 0.8)) for i in range(3)])
    sound('gun-ferro308', -7.4, *[
        echo(warm(dense(stack((take(f'gun-rifle-{i}', 1.7), 1, 0), CRACK(1.1), (noise(0.5, 8000, 420, 0.045, 0.08), 0.7, 0), (tone(0.6, 150, 42, 0.02, 0.13), 0.8, 0)), 0.72)), (0.19, 0.3), (0.41, 0.22), (0.7, 0.13)) for i in range(2)])
    sound('gun-kestrel12', -7.8, *[
        warm(dense(stack((take(f'gun-pump-{i}', 1.0), 1, 0), CRACK(0.7), (tone(0.5, 160, 46, 0.02, 0.12), 0.7, 0)), 0.78)) for i in range(2)])
    sound('gun-twiceshy', -7.2, *[
        echo(warm(dense(stack((take(f'gun-double-{i}', 1.4), 1, 0), CRACK(0.9), (noise(0.03, 2100, tau=0.005, kind='hp'), 0.8, 0.007), (tone(0.8, 150, 31, 0.03, 0.2), 1.0, 0)), 0.72)), (0.12, 0.26), (0.29, 0.18)) for i in range(2)])
    lever = [(ring([1350, 2240, 3600], 0.02), 0.13, 0.2), (ring([980, 1720, 2900, 4400], 0.022), 0.17, 0.42), (ring(bell(311), 0.2), 0.06, 0.004)]
    sound('gun-bellringer', -8.4, *[
        warm(dense(stack((take(f'gun-lever-{i}', 1.2), 1, 0), CRACK(0.8), (tone(0.4, 170, 44, 0.016, 0.09), 0.6, 0), *lever), 0.78)) for i in range(2)])
    whirr = noise(0.7, 5200, 2400, 0.3, 0.2) * (0.55 + 0.45 * np.sin(2 * np.pi * 63 * t_(0.7)))
    sound('gun-sawtooth', -9.0, *[
        warm(dense(stack((take(f'saw-shot-{i}', 0.95), 1, 0), (tone(0.4, 260, 70, 0.02, 0.07), 0.7, 0), (free('spring-5', 0.7, rate=0.8), 0.3, 0.02), (whirr, 0.16, 0.05)), 0.7)) for i in range(2)])
    zing = ring([1240, 2050, 3180, 4760, 6300], 0.13, 0.7)
    sound('blade-bounce', -11.0, stack((take('saw-bounce-0', 0.5, 0.36, 0.8), 0.6, 0), (zing, 0.5, 0), CRACK(0.8)), stack((take('saw-bounce-1', 0.5, 0.3, 0.72), 0.6, 0), (ring([1380, 2230, 3420, 5010], 0.12, 0.7), 0.5, 0), CRACK(0.8)))
    sound('gun-cloudburst', -8.0, *[
        warm(dense(stack((take(f'lob-{i}', 0.7), 1, 0), (tone(0.5, 330, 92, 0.03, 0.1), 0.6, 0), (free('spring-1', 0.6, rate=0.7), 0.16, 0.08)), 0.75)) for i in range(2)])
    sound('gun-livewire', -10.4, take('zap-gun-0', 0.34, 0.01, 1.1), take('zap-gun-1', 0.34, 0.1, 1.1), take('zap-gun-0', 0.34, 0.2, 1.1))
    sound('gun-millrace', -11.4, *[warm(stack((take(f'gun-mini-{i}', 0.34), 1, 0), CRACK(0.7), (ring([1180, 1990, 3200], 0.014), 0.12, 0.018))) for i in range(2)])


def rewards():
    sound('ringer', -10.5, stack((take('bell-1', 1.7), 1, 0), (ring(bell(523), 0.4, 1.7), 0.35, 0)), out=0.4)
    big = stack((take('bell-0', 2.2, rate=0.52), 1, 0), (take('bell-1', 2.0, rate=0.74), 0.6, 0.004), (ring(bell(196), 0.9, 2.4), 0.35, 0), (take('boom-mid-1', 1.2), 0.7, 0))
    sound('ringer-big', -8.4, warm(dense(big, 0.7)), out=0.4)
    sound('weak', -13.5, stack((take('crit-1', 0.34), 1, 0), (ring([2350, 3525], 0.03), 0.4, 0)), stack((take('crit-1', 0.34, rate=1.12), 1, 0), (ring([2640, 3960], 0.03), 0.4, 0)))
    # A machine is worth money: thump, then the till.
    sound('kill', -11.6, *[warm(stack((take(f'kill-{i}', 0.6), 1, 0), (free('cash-1', 0.95, 0.018, 1 + 0.06 * i, 0.4), 0.62, 0.05))) for i in range(2)], out=0.3)
    sound('shieldbreak', -10.5, *[warm(dense(take(f'shield-break-{i}', 1.1), 0.75)) for i in range(2)])
    sound('take', -14.0, *[take(f'grab-{i}', 0.4) for i in range(2)])
    pour = free('coins-pour', 1.1)
    sound('scrap', -15.0, stack((take('grab-1', 0.25), 0.7, 0), (pour[int(0.1 * SR):int(0.42 * SR)], 1.4, 0.02)), stack((take('grab-0', 0.25), 0.7, 0), (pour[int(0.42 * SR):int(0.78 * SR)], 1.4, 0.02)))
    chime = stack(*[(ring([f, 2 * f, 3.01 * f], 0.22), 0.4, 0.075 * i) for i, f in enumerate((659, 831, 988, 1319, 1661, 1976))])
    sound('rare', -11.0, stack((chime, 1, 0), (take('jackpot-0', 1.8, rate=0.55), 0.5, 0.1), (pour, 1.3, 0.35), (pour, 1.0, 0.75)), out=0.3)
    sound('win', -11.5, stack((take('cheer-0', 3.2), 1, 0), (free('fireworks', 2.2, 0.95), 0.5, 0.25), (free('fireworks', 2.0, 0.95, 1.2), 0.35, 0.95)), out=0.6)


def bangs():
    debris = take('boom-huge-0', 2.0, 1.2)
    crumbs = band(take('small-break-1', 0.9, 0.35), 500, None)
    body = lambda s: (noise(1.6 * s, 4200, 95, 0.12 * s, 0.3 * s), 0.8, 0)
    sound('boom', -7.6,
          echo(warm(dense(stack((take('boom-mid-0', 2.0), 1, 0), CRACK(1), body(1), (debris, 0.35, 0.3), (crumbs, 0.3, 0.5)), 0.7)), (0.17, 0.26), (0.39, 0.2)),
          echo(warm(dense(stack((take('boom-mid-1', 2.0), 1, 0), CRACK(1), body(0.8), (crumbs, 0.35, 0.35)), 0.7)), (0.15, 0.26), (0.35, 0.2)),
          echo(warm(dense(stack((take('firework-1', 1.6, rate=0.7), 1, 0), (take('boom-mid-1', 1.8, 0.05, 0.85), 0.8, 0), CRACK(1), body(1.1), (debris, 0.35, 0.25)), 0.7)), (0.19, 0.24), (0.43, 0.2)), out=0.5)
    sound('bigboom', -6.6, *[
        echo(warm(dense(stack((take(f'boom-huge-{i}', 3.4), 1, 0), CRACK(1.2), (noise(2.4, 4800, 80, 0.2, 0.5), 0.9, 0), (tone(1.6, 110, 26, 0.12, 0.5), 0.9, 0), (crumbs, 0.4, 0.8), (crumbs, 0.3, 1.4)), 0.68)), (0.23, 0.28), (0.52, 0.22)) for i in range(2)], out=0.9)
    sound('pop', -9.0, *[warm(dense(stack((take(f'boom-mid-{i}', 0.8, rate=1.45), 1, 0), CRACK(1), (noise(0.5, 5200, 230, 0.04, 0.08), 0.7, 0)), 0.75)) for i in range(2)], out=0.2)
    # Small machines go with a boing.
    sound('powerdown', -8.8,
          warm(dense(stack((take('small-break-0', 1.15), 1, 0), (free('spring-5', 0.8), 0.7, 0.16), (tone(0.9, 780, 60, 0.25, 0.3, shape='saw'), 0.16, 0.03)), 0.72)),
          warm(dense(stack((take('small-break-1', 1.15), 1, 0), (free('spring-1', 0.8, rate=0.9), 0.5, 0.2), (tone(0.9, 640, 50, 0.25, 0.3, shape='saw'), 0.16, 0.03)), 0.72)))
    sound('snap', -8.4,
          warm(stack((take('small-break-1', 0.7), 1, 0), (ring([520, 870, 1390, 2210], 0.14), 0.3, 0), (free('spring-5', 0.7, rate=1.25), 0.6, 0.05))),
          warm(stack((take('small-break-0', 0.7), 1, 0), (ring([470, 810, 1310, 2060], 0.14), 0.3, 0), (free('spring-1', 0.6, rate=1.2), 0.5, 0.05))))
    sound('crash', -8.8, *[warm(dense(stack((take(f'big-die-{i}', 2.4, [0, 0.7][i]), 1, 0), (take('boom-mid-0', 1.2), 0.7, 0), CRACK(0.8)), 0.75)) for i in range(2)], out=0.4)
    sound('bigdie', -8.0, *[echo(warm(dense(take(f'big-die-{i}', 2.6), 0.7)), (0.21, 0.25), (0.47, 0.18)) for i in range(2)], out=0.6)
    sound('stomp', -11.6, *[warm(dense(take(f'stomp-{i}', 0.95), 0.8)) for i in range(2)], out=0.2)
    sound('slam', -7.8, warm(dense(stack((take('stomp-1', 1.4), 1, 0), (take('boom-mid-0', 1.4), 0.8, 0), CRACK(0.7), (ring([187, 263, 412, 655], 0.2), 0.16, 0)), 0.7)), out=0.3)
    sound('thunder', -8.0, warm(dense(stack((take('thunder-0', 3.5, 0), 1, 0), (noise(0.4, 1800, tau=0.05, kind='hp'), 0.35, 0.03)), 0.7)), out=1.0)
    sound('firework', -11.0, stack((free('fireworks', 3.3, 0.45), 1, 0), (take('firework-1', 1.6), 0.5, 0.505)), stack((free('fireworks', 2.3, 0.95, 0.86), 1, 0), (take('firework-0', 1.6), 0.5, 0)), out=0.5)


def machines():
    honk = lambda i, a, b: fade(take(f'klaxon-{i}', b, a, out=0.02), 0.02, 0.006)
    sound('alert', -8.0,
          stack((honk(1, 0.05, 0.17), 1, 0), (honk(1, 0.3, 0.36), 1, 0.23)),
          stack((honk(1, 0.05, 0.13), 1, 0), (honk(1, 0.2, 0.13), 1, 0.17), (honk(1, 0.4, 0.3), 1, 0.34)))
    chatter = take('skitter-chirp-0', 0.8, rate=0.42)
    sound('chirp', -10.5,
          stack((chatter, 1, 0), (tone(0.16, 620, 1650, 0.04, 0.07, shape='saw'), 0.12, 0), (tone(0.2, 1500, 560, 0.05, 0.08, shape='saw'), 0.12, 0.11)),
          stack((chatter[int(0.35 * SR):], 1, 0), (tone(0.12, 900, 1900, 0.03, 0.05, shape='saw'), 0.12, 0), (tone(0.12, 1100, 2100, 0.03, 0.05, shape='saw'), 0.12, 0.1), (tone(0.2, 1900, 600, 0.05, 0.07, shape='saw'), 0.12, 0.2)))
    sound('leap', -10.0, stack((take('skitter-leap-0', 0.7, rate=0.5), 1, 0), (free('spring-5', 0.6, rate=1.1), 0.6, 0), (noise(0.4, 500, 2600, 0.2, 0.16), 0.3, 0)))
    lock = tone(1.05, 620, 1500, 0.95, 9, 0.02, 'saw', True) * (np.sin(2 * np.pi * (8 * t_(1.05) + 11 * t_(1.05) ** 2)) > -0.1)
    sound('lock', -11.0, stack((take('hornet-0', 1.05), 1, 0), (band(lock, 300, 3000), 0.3, 0)))
    whine = band(tone(1.42, 90, 760, 1.35, 9, 0.05, 'saw', True), 120, 2600)
    sound('charge', -8.2, warm(dense(stack((take('ball-rev-1', 1.45), 1, 0), (whine, 0.35, 0)), 0.65)))
    sound('growl', -8.4, *[warm(dense(take(f'panther-{i}', 1.5), 0.75)) for i in range(2)], out=0.2)
    sound('roar', -6.8, *[echo(warm(dense(take(f'giant-horn-{i}', 2.7), 0.6), 1.6), (0.25, 0.3), (0.55, 0.22)) for i in range(2)], out=0.7)
    sound('rocket', -9.6, warm(dense(take('rocket-0', 1.3), 0.6)), out=0.3)
    sound('gatling', -11.6, *[warm(stack((take(f'gun-mini-{i}', 0.3, rate=0.86), 1, 0), CRACK(0.8), (ring([920, 1610, 2700], 0.016), 0.14, 0.02))) for i in range(2)])
    sound('zap', -10.0, warm(take('zap-gun-1', 0.42, 0.12, 1.25)), warm(take('zap-gun-0', 0.42, 0.02, 1.2)))


def lifts():
    horn = take('lift-horn-1', 1.9, 0.02)
    low = resample_poly(horn, 4, 3)
    blast = lambda n: fade(stack((horn[:n], 1, 0), (low[:n], 0.7, 0)), 0.05)
    sound('siren', -8.8, echo(stack((blast(int(0.42 * SR)), 1, 0), (fade(stack((horn, 1, 0), (low[:len(horn)], 0.7, 0)), 0.3), 1, 0.6)), (0.31, 0.34), (0.67, 0.26), (1.1, 0.16), dark=2600), out=0.6)


def wah(name, rate, long, wobble=0.0):
    """A trombone with a plunger in front of it: the note sags as it begins, and the mute opens and closes."""
    x = free(name, 3.0, 0.02, rate)
    t = t_(long)
    x = np.interp(np.cumsum(1 + wobble * np.minimum(1, t / 0.25) * np.sin(2 * np.pi * 5.6 * t) - 0.05 * np.exp(-t / 0.03)), np.arange(len(x)), x)
    n = 128
    y = np.empty_like(x)
    zi = np.zeros(2)
    for i in range(0, len(x), n):
        s = i / SR
        f = 420 + 1500 * np.exp(-((s - 0.13) / 0.11) ** 2) + (700 * (0.5 + 0.5 * np.sin(2 * np.pi * 5.6 * s)) if wobble else 0)
        b, a = butter(2, f, fs=SR)
        y[i:i + n], zi = lfilter(b, a, x[i:i + n], zi=zi)
    return fade(y / np.abs(y).max(), 0.09 if not wobble else 0.4, 0.012)


def defeat():
    # The record stops.
    sound('backspin', -11.0, free('backspin', 1.06, 0.05))
    # Wah, wah, wah, waaah.
    sad = stack((wah('trombone-ds', 293.7 / 310.6, 0.4), 1, 0), (wah('trombone-cs', 277.2 / 277.4, 0.4), 1, 0.46), (wah('trombone-c', 261.6 / 260.9, 0.4), 1, 0.92), (wah('trombone-c', 246.9 / 260.9, 1.7, 0.012), 1, 1.38))
    sound('lose', -11.0, echo(sad, (0.11, 0.2), (0.23, 0.13), dark=2200), out=0.3)


def household():
    """The odd parts of a gun, and the guns that were something else in a house before."""
    squeeze = lambda a, rate: fade(free('bicycle_horn-1', 0.27, a, rate, 0.04), 0.04, 0.003)
    sound('toot', -8.4, squeeze(0, 0.96), squeeze(0.31, 0.92), out=0.04)
    sound('cock', -10.5, *[echo(take(f'rooster-{i}', 1.95, 0, 1.12, 0.3), (0.17, 0.14)) for i in range(3)], out=0.3)
    sound('applause', -15.0, *[stack((fade(free('applause', 2.7, a), 1.3, 0.12), 1, 0), (fade(take('cheer-0', 1.8, b), 1.1), 0.26, 0.15)) for a, b in ((0.1, 0), (5.3, 0.8))], out=0.6)
    bite = lambda n, rate=1.0: band(free(f'eat-{n}', 0.5, None, rate), 160, None)
    sound('munch', -13.0, stack((bite(1), 1, 0), (bite(3), 0.9, 0.36), (bite(5), 0.8, 0.72)), stack((bite(3, 0.93), 1, 0), (bite(4), 0.9, 0.38), (bite(1, 1.06), 0.7, 0.75)), out=0.1)
    plop = lambda rate: free('bubbles-3', 0.25, 0, rate)
    sound('blub', -9.0, stack((plop(0.9), 1, 0), (plop(1.15), 0.8, 0.13), (plop(1.45), 0.7, 0.23), (plop(1.8), 0.5, 0.36)), stack((free('bubbles-2', 0.5, 0), 1, 0), (plop(1.3), 0.8, 0.28), (plop(1.7), 0.6, 0.41)))
    # The pig says thank you.
    pour = free('coins-pour', 1.1)
    sound('coin', -12.5, *[stack((take(f'pig-{i}', 0.75, None, rate), 1, 0), (ring([2093, 3140, 5270], 0.07), 0.14, 0.3), (ring([2794, 4186, 6640], 0.2), 0.14, 0.38), (pour, 0.9, 0.36)) for i, rate in ((1, 1.34), (0, 1.34), (1, 1.5))], out=0.25)
    boing = stack((tone(0.12, 170, 760, 0.03, 0.03), 0.8, 0), (free('spring-5', 0.8, rate=0.8), 0.9, 0.02), (free('spring-1', 0.7, rate=1.1), 0.4, 0.05))
    sound('jack-pop', -10.5, stack((boing, 1, 0), (band(free('laugh-1', 1.4, 0, 1.35), 260, None), 0.8, 0.45)), out=0.2)

    # Riveter: an office stapler for giants, a clock that ticks, and its two bells.
    sound('gun-riveter', -9.0, *[
        warm(dense(stack((take(f'stapler-{i}', 0.42, None, 0.82), 1, 0), CRACK(0.6), (tone(0.3, 210, 62, 0.018, 0.06), 0.7, 0), (ring([1130, 1870, 2950], 0.018), 0.2, 0.012), (free('spring-5', 0.3, rate=1.7), 0.14, 0.05)), 0.78)) for i in range(3)])
    sound('clock', -16.0, free('clock_tick-3', 0.14, 0), free('clock_tick-4', 0.14, 0), out=0.03)
    sound('alarm', -10.0, stack((take('alarm-clock-1', 1.3), 1, 0), (take('alarm-clock-0', 1.3), 1, 0)), out=0.25)

    # Stoker: a barbecue that spits.
    fry = lambda a, long, lo: fade(band(free('frying', long, a), lo, None), 0.3, 0.05)
    sound('gun-stoker', -9.5, *[warm(dense(stack((take(f'flare-{i}', 0.95, None, 0.9), 1, 0), (noise(0.95, 2600, 500, 0.3, 0.42, attack=0.05), 0.4, 0), (fry(1 + i, 0.9, 900), 0.25, 0.05)), 0.7)) for i in range(2)], out=0.25)
    sound('sizzle', -17.0, fry(0.1, 1.2, 300), fry(5.1, 1.2, 300), out=0.3)
    sound('mallow', -13.0, stack((bite(4, 1.1), 1, 0), (free('squish-2', 0.4, rate=0.85), 0.5, 0.05)), out=0.08)

    # Breakwater: the lamp that turns faster and faster, the foghorn, and the Captain.
    t = t_(1.85)
    beam = 0.5 + 0.5 * np.sin(2 * np.pi * (2.2 * t + 4.1 * t ** 2))
    motor = band(tone(1.85, 62, 330, 1.8, 9, 0.05, 'saw', True), 90, 1500)
    glass = tone(1.85, 392, 1180, 1.8, 9, 0.3, line=True) + 0.4 * tone(1.85, 588, 1770, 1.8, 9, 0.3, line=True)
    sound('lamp', -11.5, warm((0.55 * motor * (0.5 + 0.5 * beam) + 0.3 * glass * beam) * (0.25 + 0.75 * t / 1.85)), out=0.08)
    zap = stack((noise(0.22, 7000, 900, 0.05, 0.05), 0.6, 0), (tone(0.25, 2600, 240, 0.05, 0.07, shape='saw'), 0.25, 0))
    sound('gun-breakwater', -7.0, *[echo(warm(stack((take(f'foghorn-{i}', 1.9, 0), 1, 0.05), CRACK(0.4), (zap, 0.5, 0)), 0.4), (0.3, 0.16)) for i in (1, 0)], out=0.5)
    sound('gull', -11.0, take('gull-2', 1.3), take('gull-0', 1.3), free('seagull-4', 0.85), out=0.12)

    # Hush: a coat hanger, some washing line and a cocktail umbrella.
    def hush(f):
        t = t_(0.5)
        dart = np.sin(2 * np.pi * np.cumsum(1500 + 1500 * np.exp(-t / 0.16)) / SR) * np.minimum(1, t / 0.03) * np.exp(-t / 0.13)
        return stack((pluck(f, 0.6, 0.16, 0.35, 0.5), 1, 0), (pluck(f * 1.504, 0.4, 0.1, 0.4, 0.5), 0.5, 0.004), (noise(0.05, 3000, 700, 0.01, 0.012), 0.6, 0), (dart, 0.16, 0.03), (noise(0.4, 6500, 1800, 0.12, 0.1, 'hp', 0.03), 0.1, 0.02))
    sound('gun-hush', -14.5, hush(147), hush(165), hush(139), out=0.15)
    sound('umbrella', -13.0, *[stack((ring([2900, 4300, 6100], 0.012), 0.4, 0), (take(f'umbrella-{i}', 0.4), 1, 0.03), (noise(0.3, 1100, 260, 0.05, 0.07, attack=0.012), 0.8, 0.05), (free('wing_flap-2', 0.3), 0.4, 0.1)) for i in range(2)], out=0.1)
    whistle = take('slide-whistle-0', 1.5, 0.05)
    sound('carried', -12.0, glide(whistle, 1.3, [(0, 0.5), (0.12, 0.52), (0.9, 1.5), (1, 1.75)]), glide(whistle, 1.4, [(0, 0.5), (0.32, 1.0), (0.46, 0.72), (0.94, 1.5), (1, 1.7)]))


def everyday():
    """What is heard all the time: feet, hands on a gun, doors, falls, machines, weather."""
    five = range(5)
    of = lambda n, i, long=0.4, rate=1.0: free(f'{n}-{i}', long, None, rate)

    # Feet, by what they walk on: dry grass and gravel, stone, a steel stair, floorboards, snow.
    sound('step', -18.3, *[warm(stack((of('step-grass', i), 1, 0), (of('gravel', i % 2), 0.2, 0.012)), 0.5) for i in five])
    sound('stone', -18.2, *[(lambda x: x + 2 * band(x, 700, None))(of('step-concrete', i)) for i in five])
    sound('steel', -19.2, *[stack((of('step-metal', i), 1, 0), (of('step-concrete', i), 0.5, 0)) for i in range(3)])
    sound('wood', -18.0, *[stack((of('chop', i % 3), 1, 0), (warm(of('step-wood', i), 1.5), 0.6, 0)) for i in five])
    sound('snow', -19.0, *[stack((band(of('step-snow', i), 200, None), 1, 0), (of('grit', i % 3), 0.1, 0.02)) for i in five])

    # The body: a jump that ends, a roll, a dive over something, a blow, somebody who falls down with all they carry.
    thud = lambda i, g, at: (warm(of('soft-heavy', i, 0.5), 1.2), g, at)
    gear = lambda g, at: (free('gear', 0.6), g, at)
    sound('land', -18.5, *[stack(thud(i, 1, 0), (of('step-concrete', i), 0.8, 0), (free('cloth-3', 0.3), 0.35, 0.02)) for i in (0, 2)])
    sound('roll', -15.5, *[stack((free(cloth, 0.6), 1, 0), thud(i, 1, 0.19), gear(0.2, 0.18), (of('step-grass', i), 0.5, 0.37)) for cloth, i in (('cloth-1', 1), ('cloth-3', 3))])
    sound('dive', -15.0, *[stack((free('breath-2', 0.3, None, rate), 0.7, 0), (free('cloth-1', 0.6), 0.6, 0.06), thud(i, 1, 0.42), (of('step-grass', i), 0.5, 0.42), gear(0.3, 0.44)) for i, rate in ((1, 1), (3, 0.92))], out=0.12)
    sound('hurt', -14.8, *[stack((of('punch-heavy', i), 1, 0), (free('cloth-2', 0.36), 0.4, 0.02), (tone(0.3, 150, 58, 0.03, 0.07), 0.5, 0)) for i in (0, 2, 4)])
    sound('fallen', -16.5, *[stack((free('cloth-3', 0.5), 0.6, 0), (of('step-concrete', i), 0.5, 0.16), thud(i, 1.2, 0.36), thud(i + 1, 0.6, 0.52), (free('leather-drop', 0.4), 0.5, 0.4), gear(0.45, 0.42)) for i in (0, 2)])
    sound('throw', -17.0, stack((free('click-metal', 0.4), 0.5, 0), (free('cloth-4', 0.38), 1, 0.12)))
    sound('whizz', -21.0, *[stack((noise(0.05, 3000, tau=0.004, kind='hp', attack=0.0002), 0.8, 0), (free('whoosh-fast', 0.3, None, rate), 1, 0.01)) for rate in (1.3, 1.5, 1.7)])

    # Hands on a gun, and on what one wears.
    out_ = stack((free('typewriter-3', 0.3), 1, 0), (free('leather', 0.3), 0.5, 0.03))
    in_ = stack((free('leather-2', 0.2), 0.4, 0), (free('typewriter-4', 0.25), 1, 0.07), (of('generic-light', 1), 0.35, 0.075), (free('latch-metal', 0.2), 0.3, 0.08))
    back = free('reload-1', 0.5)
    sound('magout', -20.0, out_)
    sound('magin', -18.0, in_)
    sound('rack', -16.5, back)
    sound('reload', -17.0, stack((out_, 0.8, 0.05), (in_, 1, 0.8), (back, 0.9, 1.15)))
    sound('equip', -19.0, *[stack((free('click-metal', 0.3, None, rate), 0.7, 0), (free('cloth-4', 0.38), 0.6, 0.02), (free('latch-metal', 0.2), 0.5, 0.1)) for rate in (1, 0.9)])

    # A silencer takes the crack out of a shot. What is left: a thump, some gas, and the gun that works.
    def hush(gun, i, long, dull, gas, *parts):
        return stack((band(take(f'gun-{gun}-{i}', long), 60, dull), 1, 0), (noise(0.2, gas, 380, 0.03, 0.035), 0.8, 0), *[(free(n, 0.2), g, at) for n, g, at in parts])
    sound('quiet-carbine74', -17.0, *[hush('carbine', i, 0.3, 1200, 2600, ('typewriter-4', 0.5, 0.045)) for i in range(2)])
    sound('quiet-vesper9', -16.5, *[hush('smg', i, 0.25, 1200, 3200, ('reload-3', 0.6, 0.04)) for i in range(2)])
    sound('quiet-ferro308', -17.0, *[hush('rifle', i, 0.4, 900, 2000, ('latch-metal', 0.5, 0.08)) for i in range(2)])
    sound('quiet-kestrel12', -17.5, *[hush('pump', i, 0.4, 900, 2200, ('reload-3', 0.4, 0.09)) for i in range(2)])
    brass = lambda: (ring(bell(311), 0.14), 0.07, 0.004)
    sound('quiet-bellringer', -17.0, *[stack((hush('lever', i, 0.4, 1000, 2200, ('typewriter-4', 0.35, 0.2), ('latch-metal', 0.45, 0.42)), 1, 0), brass()) for i in range(2)])

    # Things that open. The lift comes to rest, and its bell.
    slam = lambda i, g, at: (stack((of('plate-heavy', i, 0.5), 1, 0), (warm(of('soft-heavy', i), 1.5), 0.7, 0)), g, at)
    sound('latch', -18.0, free('click-metal', 0.4), free('unlock', 0.6))
    sound('lid', -18.0, stack((free('creak-3', 0.3), 0.6, 0.02), (free('door-open', 0.8), 1, 0.1)), stack((free('creak-1', 0.6), 0.35, 0), (free('door-open', 0.8, None, 0.9), 1, 0.2)))
    sound('lever', -14.5, stack((free('creak-3', 0.3), 0.4, 0), (free('unlock', 0.6), 0.6, 0.02), slam(4, 1, 0.3)))
    sound('doors', -14.0, stack((free('door-slide', 0.55, None, 0.55), 0.8, 0), slam(4, 1, 0.95)))
    sound('dock', -15.0, stack((of('plate-heavy', 4, 0.7, 0.7), 1, 0), (free('crash', 1.2, None, 0.9), 0.5, 0.02), (free('chain', 0.4), 0.3, 0.2)), out=0.3)
    ding = take('bell-1', 1.3, None, 1.35)
    sound('bell', -14.0, stack((ding, 1, 0), (ding, 0.8, 0.27)), out=0.5)

    # What a bullet does to it.
    crumbs = lambda i, g: (of('grit', i % 3), g, 0.04)
    sound('on-stone', -21.0, *[stack((free('shatter', 0.3, None, rate), 1, 0), crumbs(i, 0.4)) for i, rate in enumerate((1.2, 1.4, 1.6))])
    sound('on-metal', -16.0, *[stack((of('metal-light', i), 0.7, 0), (of('plate-light', i), 1, 0), (noise(0.05, 2600, tau=0.006, kind='hp'), 0.3, 0)) for i in (0, 2, 4)])
    sound('on-wood', -16.0, *[stack((of('wood-medium', i, 0.3), 1, 0), (of('chop', i, 0.28, 1.2), 0.5, 0)) for i in range(2)])
    sound('on-ground', -19.5, *[stack((of('gravel', i), 1, 0), (of('step-grass', i), 0.8, 0), crumbs(i, 0.3)) for i in range(2)])

    # First aid: tape off the roll, and a pouch that is zipped shut.
    sound('heal', -17.0, stack((free('tape', 0.6), 0.7, 0), (free('cloth-2', 0.36), 0.5, 0.42), (free('zip', 0.6, 2.05), 0.8, 0.7)))

    # Machines: steam, a motor that speeds up, the blades of a drone, a heavy wheel, a short circuit, a jet of fire.
    steam = free('steam', 1.9, None, 0.8)
    sound('hiss', -16.6, stack((fade(steam[:int(0.8 * SR)], 0.12, 0.06), 1, 0), (free('chain', 0.3), 0.2, 0.2)))
    sound('vent', -12.6, stack((fade(steam, 1.1, 0.02), 1, 0), (of('plate-heavy', 0, 0.5), 0.5, 0)), out=0.3)
    sound('spinup', -15.0, glide(dense(free('drill', 1.6, 0.2), 0.35, 0.03), 1.3, [(0, 0.35), (1, 1.5)]) * np.linspace(0.35, 1, int(1.3 * SR)))
    swell = lambda x: x * np.sin(np.pi * np.arange(len(x)) / len(x)) ** 2
    sound('hover', -18.5, *[swell(free('blades', 1.0, a, 1.6)) for a in (1, 5, 9)], out=0.02)
    sound('rumble', -19.0, *[swell(free('motor', 0.62, a, 0.5)) for a in (0.2, 0.8, 1.3)], out=0.02)
    sound('stagger', -9.5, stack((take('zap-gun-0', 0.8, None, 0.8), 1, 0), slam(0, 0.5, 0)))
    sound('flame', -13.5, stack((free('gust', 2.1, None, 0.6), 0.8, 0), (noise(2.1, 900, 500, 1, 9, attack=0.06), 0.4, 0), (dense(free('fireplace', 2.1, 0), 0.6, 0.02), 0.8, 0)), out=0.2)

    # What goes on and on: a gale, rain, a fire, the motor of the lift.
    gale = band(free('wind', 9.5, 4), 100, None)
    endless('wind', -12.5, dense(gale + 0.6 * band(gale, 900, None), 0.7, 0.4), 1.5)
    drops = free('rain-3', 3.9, 0)
    endless('rain', -14.0, np.r_[drops, drops][:7 * SR] + 0.5 * free('rain-2', 7, 0), 1.0)
    logs = stack((free('campfire-3', 2.87, 0), 1, 0), (free('campfire-2', 3.55, 0), 1, 2.7))
    endless('fire', -20.0, dense(stack((logs, 1, 0), (free('fireplace', len(logs) / SR, 0), 0.8, 0)), 0.8, 0.03), 0.5)
    endless('winch', -20.0, free('motor', 3.4, 0.2, 0.8), 0.6)


def hall():
    """The machine hall in the dam: a switch as tall as a man, lamps, machines that wake up, water behind the wall."""
    even = lambda x: x / 10 ** (loud(x) / 20)
    slam = lambda rate: (even(free('plate-heavy-4', 1.2, None, rate)), 1)
    trunk = lambda rate: even(free('trunk', 0.9, None, rate))
    bolt = lambda rate: even(free('unlock', 0.7, None, rate))
    drum = free('drum', 2.7, 3.05)
    # It creaks, it falls shut, the floor shakes, and something far below begins to turn.
    creak = even(stack((free('creak-3', 0.3, None, 0.55), 1, 0), (free('unlock', 0.6, None, 0.7), 0.5, 0.05)))
    begins = even(glide(np.tile(drum, 3), 2.2, [(0, 0.2), (0.8, 0.75), (1, 0.75)])) * np.sin(np.pi * np.linspace(0, 1, int(2.2 * SR))) ** 0.8
    sound('main-switch', -8.0, warm(stack((creak, 0.3, 0), (*slam(0.6), 0.62), (trunk(0.7), 0.8, 0.62), (even(free('anvil', 2.4, None, 0.45, 0.6)), 0.4, 0.62), (tone(1.0, 120, 36, 0.05, 0.25), 1, 0.62), (begins, 0.12, 0.9)), 0.5), out=0.4)
    sound('lamps-on', -13.5, *[stack((*slam(rate), 0), (even(free('switch', 0.5, None, rate)), 0.2, 0)) for rate in (0.9, 1.0, 1.1)])
    sound('vault', -11.0, stack((bolt(0.8), 0.7, 0), (bolt(0.72), 0.7, 0.5), (even(free('roller-door', 1.5, 1.0, 0.7, 0.2)), 0.3, 0.9), (*slam(0.6), 2.3), (trunk(0.7), 0.7, 2.3)), out=0.2)

    # A machine that has slept for years, then two that run: they are the same one at the same speed, so that one leads into the other.
    sound('wake', -16.0, stack((even(free('plate-heavy-0', 0.6, None, 0.8)), 0.5, 0), (even(glide(np.tile(drum, 3), 3.0, [(0, 0.2), (0.8, 0.7), (1, 0.7)])) * np.minimum(1, np.linspace(0.2, 1.4, 3 * SR)), 1, 0.12)), out=0.6)
    endless('generator', -20.0, free('drum', 3.8, 3.05, 0.7), 0.7)
    rush = free('workshop', 5.3, 0.3, 0.5)
    endless('turbine', -19.0, even(free('drum', 5.3, 3.05, 0.5)) + 0.5 * even(rush), 0.8)

    # The lake is on the other side.
    sound('drip', -21.0, *[free(f'drip-{i}', 0.4) for i in range(1, 6)], out=0.03)
    sound('groan', -17.0, free('door-creak', 4.0, None, 0.3), free('tyres', 3.6, None, 0.45), out=1.2)

    # The shift begins. The whole valley hears it, and the valley answers.
    sound('shift-horn', -8.0, echo(stack((even(free('ship-horn', 2.4, None, 1.5, 0.3)), 1, 0), (even(free('steam', 1.6, None, 1, 1.0)), 0.15, 0)), (0.31, 0.34), (0.62, 0.22), (1.05, 0.13), (1.5, 0.07), dark=1700), out=0.6)


def furniture():
    """What a grand hotel says when somebody shoots at it."""
    even = lambda x: x / 10 ** (loud(x) / 20)
    of = lambda name, long=0.8, rate=1.0, start=None: even(free(name, long, start, rate))
    # Feathers, and the springs under them: a buzzing tone that wobbles faster and faster.
    def boing(f):
        t = t_(0.55)
        turn = 2 * np.pi * np.cumsum(f * (1 + 0.12 * np.sin(2 * np.pi * 14 * (t + t * t)) * np.exp(-t / 0.4))) / SR
        return even(sum(np.sin(k * turn) * np.exp(-((k - 6) / 4) ** 2 - t * k / 1.6) / k ** 0.6 for k in range(1, 13)) * np.exp(-t / 0.16) * np.minimum(1, t / 0.002))
    sound('on-bed', -15.0, *[stack((of(f'soft-heavy-{i}', 0.4), 0.56, 0), (of(f'cloth-{i % 4 + 1}', 0.5), 0.56, 0.01), (boing(f), gain, 0.04), (of('bed', 0.45, start=3.55), 0.12, 0.03)) for i, f, gain in ((0, 290, 0.35), (1, 330, 0.3), (2, 260, 0.7), (3, 310, 0.4))])
    # Glass in four sizes: bottles, a chandelier, a lamp, and grandmother's best plates.
    sound('on-glass', -14.0, of('bottle-1'), of('bottle-2'), of('bottle-1', rate=1.15), stack((of('bottle-3', rate=1.1), 1, 0), (of('bottle-2', rate=0.9), 0.6, 0)))
    jingle = lambda *notes: [(of('tinkle', 0.7, rate), gain, at) for rate, gain, at in notes]
    sound('on-crystal', -13.5, stack((of('bottle-1', rate=1.25), 0.7, 0), *jingle((1, 0.7, 0.04), (1.2, 0.6, 0.22), (0.9, 0.5, 0.45), (1.35, 0.4, 0.7))), stack((of('bottle-3', rate=1.2), 0.7, 0), *jingle((1.1, 0.7, 0.05), (0.85, 0.6, 0.3), (1.3, 0.4, 0.55))), out=0.2)
    sound('on-bulb', -14.0, *[stack((of('bulb', 0.6, rate), 1, 0), (of('balloon', 0.2, 1.3 * rate), 0.4, 0)) for rate in (1, 1.12)])
    sound('on-china', -14.0, *[of('plate', 1.0, rate) for rate in (1, 1.12, 0.92)])
    # Water where it belongs, and where it does not.
    sound('on-toilet', -13.0, stack((of('plate', 0.5, 1.1), 0.35, 0), (of('flush', 3.4), 1, 0.05)), out=0.8)
    sound('on-water', -16.0, *[stack((of('splash', 0.8, rate), 0.8, 0), (fade(of('tap', 1.5, 1, a), 0.9), 0.9, 0.06)) for rate, a in ((1, 0.6), (0.9, 1.6))], out=0.5)
    sound('on-pipes', -13.0, *[stack((of('clang', 0.9, rate), 0.8, 0), (of('plate-heavy-0', 0.4), 0.5, 0), (fade(of('steam', 1.7), 1.1, 0.03), 0.8, 0.04)) for rate in (0.7, 0.8)], out=0.3)
    # Paper, clothes, leaves, picture frames.
    sound('on-paper', -16.5, of('paper-1', 0.6), of('paper-2', 0.6), of('paper-3', 0.7))
    sound('on-clothes', -15.5, *[stack((of(zipper, 0.5, rate), 1, 0), (of(f'cloth-{i}', 0.5), 0.3, 0.2)) for zipper, rate, i in (('zip-2', 1, 1), ('zip-3', 1, 2), ('zip-3', 1.2, 4))])
    sound('on-leaves', -17.0, of('leaves-1', 0.6), of('leaves-2', 0.6), of('leaves-3', 0.6))
    sound('on-canvas', -16.0, of('crate', 0.6), stack((of('crate', 0.5, 1.15), 1, 0), (of('paper-1', 0.5), 0.7, 0.05)))
    # Everything that rings.
    sound('on-bell', -13.5, of('desk-bell', 1.3), out=0.4)
    sound('on-safe', -12.0, *[stack((of('gong', 1.8, rate), 1, 0), (of('plate-heavy-0', 0.4), 0.7, 0)) for rate in (1, 1.12)], out=0.7)
    sound('on-brass', -15.0, *[stack((of(name, 0.9, rate), 1, 0), (of('metal-light-2', 0.2), 0.5, 0)) for name, rate in (('hand-bell', 1), ('tubular-bell', 1.5), ('cowbell', 1.2))], out=0.3)
    sound('on-pots', -13.0, *[stack((of(a, 0.7, rate), 1, 0), (of('dishes-3', 0.6, rate), 0.8, 0.12), (of(b, 0.8, rate), 0.7, 0.26)) for a, b, rate in (('pot', 'pot-lid', 1), ('pot-lid', 'pot', 1.1), ('clang', 'pot-lid', 0.95))])
    sound('on-keys', -15.0, stack((of('coins', 0.8), 1, 0), (of('keys-2', 0.5), 0.3, 0.2)), stack((of('keys-1', 0.8, start=1.8), 1, 0), (of('nail'), 0.2, 0.25)))
    knock = lambda *hits: stack(*[(of(name, 0.12, rate), gain, at) for name, rate, gain, at in hits])
    sound('on-balls', -14.0, *[knock(('clave', rate, 1, 0), ('tock', 1.3 * rate, 0.9, 0.08), ('clave', 1.12 * rate, 0.6, 0.15), ('tock', 1.5 * rate, 0.5, 0.27), ('clave', 0.94 * rate, 0.35, 0.4)) for rate in (1, 1.1)])
    # Somebody has dropped a piano.
    chord = lambda *keys: stack(*[(of('piano', 2.0, 2 ** (k / 12)), 0.5, 0.012 * i) for i, k in enumerate(keys)], (of('wood-medium-0', 0.3), 0.25, 0), (of('spring-1', 0.5, 0.7), 0.12, 0.02))
    sound('on-piano', -11.5, chord(-9, -8, -4, 1, 2, 7), chord(-14, -12, -7, -6, -1, 0), chord(-2, -1, 3, 4, 9, 11), out=0.7)
    sound('on-duck', -13.5, of('squeak', 0.6), of('squeak', 0.6, 1.12))
    sound('on-ammo', -12.5, stack(*[(of('popper', 0.3, rate), gain, at) for rate, gain, at in ((1.1, 1, 0), (1.4, 0.7, 0.09), (1.25, 0.9, 0.2), (1.5, 0.6, 0.27), (1.2, 0.8, 0.42), (1.4, 0.5, 0.58))]), out=0.2)
    # The radio plays what the whole valley listens to.
    tin = lambda name, at, long: stack((fade(warm(3 * even(band(load(OUT / f'{name}.ogg')[int(at * SR):int((at + long) * SR)], 420, 3300)) * 0.12, 1.6), 0.12, 0.03), 1, 0.1), (band(noise(long + 0.2, 3000, tau=9), 500, 3500), 0.02, 0), (noise(0.12, 2600, tau=0.06, kind='hp'), 0.2, 0))
    sound('on-radio', -13.5, tin('song', 32 * 2.4, 2.4), tin('circus-drop', 0, 1.72), tin('brass-drop', 0, 2.4), out=0.15)


def storm():
    """What a storm takes along from the circus."""
    even = lambda x: x / 10 ** (loud(x) / 20)
    of = lambda name, long=0.8, rate=1.0, start=None: even(free(name, long, start, rate))
    # A slap on rubber, and the air in the ball hums.
    def bounce(slap, f):
        t = t_(0.5)
        hum = sum(gain * np.sin(2 * np.pi * np.cumsum(k * f * (1 + 0.5 * np.exp(-t / 0.02))) / SR) * np.exp(-t * k ** 0.7 / 0.11) for k, gain in ((1, 1), (2.02, 0.55), (3.05, 0.35), (4.6, 0.25), (6.9, 0.12)))
        return stack((of(slap, 0.25), 0.7, 0), (even(hum), 1, 0.002))
    sound('gale-ball', -13.0, bounce('ball-kick', 190), bounce('ball-bounce', 215), bounce('ball-kick', 172))
    # It loses its air: lips of rubber that flutter in little puffs, faster and slower as it whirls about.
    def leak(long, f0, f1):
        t = t_(long)
        dots = int(long * 90)
        whirl = np.sin(2 * np.pi * (3.5 * t + 3.5 * t * t))
        f = f0 * (f1 / f0) ** ((t / long) ** 1.4) * np.exp(0.22 * whirl) * (1 + np.interp(t, np.linspace(0, long, dots), rng.normal(0, 0.09, dots)))
        turn = np.cumsum(f) / SR
        puff = np.exp(-6 * (turn % 1)) * np.minimum(1, (turn % 1) / 0.04) * rng.uniform(0.6, 1, int(turn[-1]) + 1)[turn.astype(int)]
        x = puff * (0.55 + 0.9 * rng.standard_normal(len(t)))
        x = band(x, 260, 700) + 0.8 * band(x, 900, 1700) + 0.5 * band(x, 2200, 5200)
        return stack((even(x * (0.72 + 0.28 * whirl) * np.minimum(1, t / 0.01)), 1, 0), (fade(of('steam', long, 1.3), 0.6), 0.2, 0))
    sound('gale-leak', -12.5, leak(1.3, 110, 240), leak(1.5, 95, 270), out=0.12)
    # Cloth, and cloth as big as a house.
    def flap(rate):
        return stack(*[(of(name, 0.4 / rate, k * rate), gain, at / rate) for name, k, gain, at in (('swipe-cloth', 1, 0.8, 0), ('whoosh-cloth', 1.2, 0.9, 0.16), ('swipe-cloth', 1.2, 0.6, 0.3), ('whoosh-cloth', 1, 0.7, 0.42))])
    sound('gale-flap', -17.0, flap(1), flap(1.12), flap(0.9))
    sound('gale-tent', -14.5, stack((fade(of('whoosh-gust', 3.0, 0.55), 1.0, 0.2), 0.8, 0), (flap(0.55), 0.8, 0.5), (flap(0.45), 0.7, 1.3), (flap(0.6), 0.4, 2.1), (of('creak-1', 0.7, 0.6), 0.12, 0.9)), out=0.8)
    # The clown's unicycle, and a balloon.
    sound('gale-bell', -14.0, stack((of('bicycle-bell', 1.2), 1, 0), (of('bicycle-bell', 1.2, 1.01), 0.9, 0.42)), out=0.3)
    sound('gale-squeak', -18.0, *[of('squeak', 0.42, rate) for rate in (1.25, 1.4)])
    sound('gale-pop', -10.5, *[stack((of('balloon', 0.3, rate), 1, 0), CRACK(1.5)) for rate in (1, 1.15, 0.9)])


def lounge():
    """The horns of the rap song, played by a tired band for whoever has to wait: they go 3 and 3 and 2, which happens to be a bossa nova.
    Eight bars, 120 beats a minute, and what still rings at the end rings on at the beginning."""
    even = lambda x: x / 10 ** (loud(x) / 20)
    hz = lambda key: 440 * 2 ** ((key - 69) / 12)
    beat = int(0.25 * SR)
    whole = 64 * beat
    y = np.zeros(whole)
    def put(x, gain, at):
        np.add.at(y, (int(at * beat) + np.arange(len(x))) % whole, gain * x)
    def note(name, own, key, long):
        return even(free(name, long, None, hz(key) / own, 0.1))
    tune = [(0, 76), (3, 76), (6, 78), (8, 71), (10, 76), (16, 76), (19, 76), (22, 78), (24, 83), (26, 81), (29, 78), (32, 79), (35, 79), (38, 81), (40, 83), (42, 79), (45, 76), (48, 81), (51, 81), (54, 83), (56, 78), (59, 75), (62, 71)]
    for at, key in tune:
        x = note('vibraphone', 349.2, key, 1.6)
        put(x * (0.72 + 0.28 * np.sin(2 * np.pi * 5.4 * t_(2)[:len(x)])), 0.8, at)
    chords = [(40, (64, 67, 71, 74)), (45, (61, 67, 71, 78)), (45, (60, 64, 67, 71)), (38, (60, 66, 69, 76)), (43, (59, 62, 64, 69)), (36, (59, 64, 67, 74)), (42, (60, 64, 69, 76)), (47, (57, 61, 63, 66))]
    for bar, (root, keys) in enumerate(chords):
        at = bar * 8
        fifth = root + (7 if root < 45 else -5)
        for when, key, long in ((0, root, 0.6), (3, fifth, 0.3), (4, fifth, 0.6), (7, root, 0.3)):
            put(note('upright-bass', 146.8, key, long), 0.7, at + when)
        for when, long in ((1.5, 0.35), (4, 0.7)) if bar % 2 else ((0, 0.8), (3, 0.3), (6, 0.4)):
            for key in keys:
                put(note('electric-piano', 261.6, key, long), 0.2, at + when)
        for when in range(8):
            put(even(free('shaker', 0.12)), 0.16 if when % 2 else 0.26, at + when)
        for when in (2, 4) if bar % 2 else (0, 3, 6):
            put(even(free('rim', 0.12)), 0.35, at + when)
        put(even(free('brush', 0.35)), 0.3, at + 4)
    # The tape has been running since the opening. It sways, and once a round it nearly falls asleep.
    t = np.arange(whole) / SR
    speed = 0.006 * np.sin(2 * np.pi * 9 * t / t[-1]) + 0.0025 * np.sin(2 * np.pi * 71 * t / t[-1]) - 0.09 * np.exp(-((t - 7.5) / 0.4) ** 2)
    y = np.interp(np.cumsum(1 + speed - speed.mean()) % whole, np.arange(whole + 1), np.r_[y, y[0]])
    # The loudspeaker is small and broken: on the loud notes its cone touches the frame.
    x = band(np.tile(y, 2), 330, 3600, 3)
    x /= np.abs(x).max()
    x = band(np.tanh(2.6 * x) + 0.25 * np.tanh(6 * x) ** 2, 330, 4200)[whole:]
    endless('muzak', -25.0, x, 0)


def gadgets():
    """What is thrown: a banana peel, a rubber duck, a winter under glass, a mirror ball. And what it does to people."""
    even = lambda x: x / 10 ** (loud(x) / 20)
    of = lambda name, long=0.8, rate=1.0, start=None, out=0.08: even(free(name, long, start, rate, out))
    turn = lambda f: np.cumsum(f) / SR

    # A head is hollow, and it sinks a little when it is hit.
    sound('bonk', -14.0, *[stack((of('knock-hollow', 0.25, k), 1, 0), (of('wood-block', 0.2, 0.6 * k), 0.8, 0), (even(tone(0.34, 1000 * k, 330 * k, 0.05, 0.06) + 0.4 * tone(0.34, 2760 * k, 910 * k, 0.05, 0.03)), 0.7, 0.002), (of('soft-heavy-1', 0.15, 1.2), 0.5, 0)) for k in (1, 1.12, 0.9)])

    # Top Banana. A real slide whistle would do the same: up, all the way down, and a little breath with it.
    sound('splat', -16.5, stack((of('squish-2', 0.4), 0.7, 0), (of('squish-3', 0.4, 0.6), 0.9, 0.024), (of('squish-5', 0.4, 0.8), 0.6, 0.072)), stack((of('soft-heavy-2', 0.4, 0.5), 0.7, 0), (of('squish-5', 0.4, 0.77), 0.9, 0.12)), stack((of('splash', 0.4, 0.92), 0.6, 0), (of('squish-4', 0.4, 0.65), 0.8, 0.11)))
    def slide(top, low):
        t = t_(0.86)
        f = np.exp(uniform_filter1d(np.interp(t, (0, 0.15, 0.19, 0.8, 0.86), np.log([640, top, top, low, 0.9 * low])), int(0.02 * SR), mode='nearest'))
        p = 2 * np.pi * turn(f)
        shake = 1 - 0.3 * (0.5 - 0.5 * np.cos(2 * np.pi * 8.5 * np.maximum(0, t - 0.2)))
        breath = np.interp(turn(f) * SR / 1000, np.arange(2 * SR), band(rng.standard_normal(2 * SR), 850, 1200))
        return stack((even((np.sin(p) + 0.13 * np.sin(2 * p) + 0.05 * np.sin(3 * p)) * shake), 1, 0), (even(breath * shake), 0.3, 0)) * np.interp(t, (0, 0.02, 0.15, 0.6, 0.8, 0.86), (0, 1, 1, 0.9, 0.75, 0))
    sound('slip', -11.0, *[stack((slide(top, low), 1, 0.03), (of('swipe-cloth', 0.35, 1.2), 0.5, 0), (of('squeak', 0.12, 0.8), 0.25, 0)) for top, low in ((2100, 380), (1900, 330))])

    # Duck and Cover.
    sound('squeak', -12.0, of('squeak', 0.6), of('squeak', 0.25), of('squeak', 0.3, 1.0, 0.225))
    def duck(size, long, seed):
        """A reed that buzzes in a short throat. Every second beat of it is a little weaker."""
        r = np.random.default_rng(seed)
        t = t_(long)
        f = 300 * size * np.interp(t / long, (0, 0.12, 0.45, 1), (0.95, 1.1, 1.0, 0.69)) * (1 + 0.02 * uniform_filter1d(r.standard_normal(len(t)), 300) * 17)
        beat, at = np.divmod(turn(f), 1)
        beat = beat.astype(int)
        x = np.exp(-at / 0.08) * np.where(beat % 2, 0.92, 1) * (1 + 0.15 * r.standard_normal(beat[-1] + 1)[beat]) + 0.12 * r.standard_normal(len(t)) * np.exp(-at / 0.4)
        x -= uniform_filter1d(x, int(SR / 300 / size))
        rings = lambda hz, wide: sosfilt(butter(1, [(0.5 + 0.5 * size) * hz - wide / 2, (0.5 + 0.5 * size) * hz + wide / 2], 'bp', fs=SR, output='sos'), x)
        y = 1.1 * rings(1830, 180) + 0.75 * rings(2020, 200) + 0.2 * rings(3700, 500)
        return even(fade(y * np.interp(t / long, (0, 0.05, 0.2, 0.75, 1), (0, 1, 0.95, 0.8, 0)), 0.015))
    def quack(*ducks):
        at = 0
        layers = []
        for i, size in enumerate(ducks):
            long = 0.27 if i == 0 else 0.21
            layers += [(duck(size, long, 11 + i), 0.82 ** i, at), (of('duck-quack', 0.3, 0.8 * size), 0.45 * 0.82 ** i, at)]
            at += long + 0.08
        y = stack(*layers)
        return drive(y / np.abs(y).max(), 1.6)
    sound('quack', -8.5, quack(0.6, 0.95, 0.9, 0.86), quack(0.66, 1.05, 0.98, 0.93, 0.88))
    chirp = lambda *parts: stack(*[(even(cut(load(HERE / 'free/chirp-robin.mp3')[int(a * SR):int(b * SR)], 0.2, 0, rate, 0.03)), gain, at) for a, b, rate, gain, at in parts])
    sound('peep', -14.0, chirp((0.02, 0.2, 1, 1, 0)), chirp((1.18, 1.31, 0.9, 1, 0), (1.33, 1.44, 0.9, 0.8, 0.13)), chirp((0.4, 0.5, 0.85, 1, 0), (0.4, 0.5, 0.94, 0.8, 0.12)))

    # Snow Day. The frost climbs up, a snowman stands there with bells on, and at last it all falls off him.
    glint = lambda f: even(tone(0.5, f, tau=0.12, attack=0.002) + 0.3 * tone(0.5, 2.76 * f, tau=0.05))
    sound('freeze', -13.0, *[stack((of(f'ice-{i}', 1.1), 0.9, 0.04), (of('ice-crack', 0.8, 0.9), 0.7, 0), (of('tinkle', 0.6, 1.5), 0.35, 0.18), *[(glint(f), 0.3 * 0.93 ** k, 0.03 + 0.045 * k) for k, f in enumerate((1568, 1865, 2093, 2489, 2794, 3136, 3729, 4186, 4978))]) for i in (1, 2)])
    bells = even(played('drums', 83))
    sound('snowman', -10.5, *[stack((of(f'step-snow-{i}', 0.4, 0.62 * k), 1, 0), (of('step-powder', 0.6, 0.8 * k), 0.7, 0), (of('soft-heavy-3', 0.25, 0.75), 0.8, 0.01), (of('cork-pop', 0.25, 1.15 * k), 0.75, 0.31), (of('pop-mouth', 0.14, 1.3 * k), 0.5, 0.31), (bells, 0.75, 0.3), (bells, 0.55, 0.43)) for i, k in ((0, 1), (2, 1.06), (3, 0.95))], out=0.12)
    sound('thaw', -13.0, *[stack((of('bottle-3', 0.7, 1.25 * k), 0.6, 0), (of(f'ice-{i}', 0.8, 1.2 * k), 0.9, 0), (of('ice-cubes', 0.44, k), 0.5, 0.12), (of('ice-cubes', 0.44, 1.2 * k), 0.35, 0.3), (of('step-snow-1', 0.4, 0.8), 0.7, 0.02), (of('tinkle', 0.5, 1.6), 0.25, 0.2)) for i, k in ((4, 1), (3, 1.08))])

    # Under the glass a music box plays a waltz: (eighth, note). The left hand goes once and twice softly.
    r = np.random.default_rng(2)
    y = np.zeros(6 * SR)
    def put(x, gain, at):
        np.add.at(y, (int(round(at * SR)) + np.arange(len(x))) % len(y), gain * x)
    def comb(key, gain, at):
        near = min(BAND['music-box'][3], key=lambda k: abs(k - key))
        put(cut(played('music-box', near), 9, 0, 2 ** ((key - near) / 12), 0.4), gain, at + r.uniform(-0.004, 0.008))
    for at, key in ((0, 88), (2, 91), (3, 93), (5, 88), (6, 89), (7, 88), (8, 86), (9, 86), (11, 83), (12, 84), (13, 88), (14, 91), (15, 93), (17, 96), (18, 95), (19, 93), (20, 91), (21, 96)):
        comb(key, 0.7 if at % 3 == 0 else 0.62, at * 0.25)
    for bar, key in enumerate((60, 57, 53, 55, 60, 57, 55, 60)):
        for at, up, gain in ((0, 12, 0.46), (0.25, 19, 0.24), (0.5, 19, 0.24)):
            comb(key + up, gain, bar * 0.75 + at)
    # One hears the teeth of the little cylinder.
    for i in range(48):
        put(free('wood-block', 0.03, None, 2.6, 0.02), 0.012 if i % 4 else 0.018, i * 0.125)
    endless('musicbox', -19.0, y, 0)


def disco():
    """Last Dance: the needle goes from our record to another one, and on that one plays a band. Two bars, 120 beats a minute."""
    even = lambda x: x / 10 ** (loud(x) / 20)

    # A hand pushes the record back and forth: (second, speed). The game's own music is on it.
    def scratch(record, at, path, *hands):
        x = load(OUT / f'{record}.ogg')[int(at * SR):int((at + 4) * SR)]
        t = t_(0.52)
        speed = uniform_filter1d(np.interp(t, *zip(*path)), int(0.012 * SR), mode='nearest')
        y = np.interp(1.5 * SR + np.cumsum(speed), np.arange(len(x)), x / np.abs(x).max()) * np.sqrt(np.minimum(1, np.abs(speed) / 0.4))
        dust = band(rng.standard_normal(len(t)), 700, 7000) * np.minimum(1, np.abs(speed) / 3) ** 1.5
        return stack((even(drive(band(y + 0.1 * dust, 260, 7500), 1.6)), 1, 0), *[(even(cut(played('drums', key), 0.16, 0, rate, 0.03)), 0.8, when) for key, rate, when in hands])
    push, pull = 29, 30
    sound('scratch', -9.5, scratch('brass-fight', 2.65, ((0, 1), (0.03, 0), (0.1, -5), (0.17, 0), (0.23, 6), (0.3, 0), (0.36, -7), (0.45, -1), (0.5, 0)), (pull, 1, 0.03), (push, 1, 0.17), (pull, 1.15, 0.3)), scratch('brass-drop', 0.25, ((0, 0), (0.05, 4), (0.11, 0), (0.17, -5), (0.23, 0), (0.29, 6), (0.35, 0), (0.42, -9), (0.5, 0)), (push, 1, 0), (pull, 1, 0.11), (push, 1.2, 0.23), (pull, 0.9, 0.35)))

    whole = 4 * SR
    tracks = {}
    def put(track, x, gain, beat):
        y = tracks.setdefault(track, np.zeros(whole))
        np.add.at(y, (int(round(beat * 0.5 * SR)) + np.arange(len(x))) % whole, gain * x)
    drum = lambda key, long, rate=1.0: cut(played('drums', key), long, 0, rate, 0.03)
    kick = stack((drum(36, 0.24), 0.8, 0), (played('big-kick', 36), 0.45, 0), (tone(0.2, 140, 50, 0.028, 0.075), 0.7, 0))
    kick = warm(kick, 0.9) + 0.5 * band(kick, 1800, 6000)
    snare = stack((drum(38, 0.24), 0.8, 0), (drum(39, 0.3), 1, 0.003), (free('clap-group', 0.3), 0.6, 0.006))
    for b in range(8):
        put('kick', kick, 1, b)
        for at, x, gain in ((0, drum(42, 0.07), 0.7), (0.25, drum(42, 0.07), 0.4), (0.5, drum(46, 0.21), 1), (0.75, drum(42, 0.07), 0.45)):
            put('hats', x, gain, b + at)
            put('tambourine', drum(54, 0.07), 0.3, b + at)
        if b % 2:
            put('snare', snare, 1, b)
            put('tambourine', drum(54, 0.16), 1, b)
    for b, key, gain in ((0.75, 62, 0.6), (1.5, 63, 0.9), (1.75, 63, 0.7), (2.75, 62, 0.6), (3.5, 64, 1), (3.75, 64, 0.8), (4.75, 62, 0.6), (5.5, 63, 0.9), (5.75, 63, 0.7), (6.25, 62, 0.5), (6.75, 63, 0.7), (7.25, 63, 0.7), (7.5, 64, 1), (7.75, 64, 0.8)):
        put('congas', drum(key, 0.3), gain, b)
    # The bass jumps up and down an octave, that is what makes them move. The guitar only scratches at its chords.
    for i, (low, chord) in enumerate(((33, (72, 76, 81)), (33, (72, 76, 79)), (29, (72, 77, 81)), (31, (71, 74, 79)))):
        for b in (2 * i, 2 * i + 1):
            put('bass', played('bass', low, 0.25), 1, b)
            put('bass', played('bass', low + 12, 0.2), 0.85, b + 0.5)
            if b in (1, 3, 5):
                put('bass', played('bass', low + (10 if b == 3 else 12), 0.12), 0.6, b + 0.75)
            for at, gain in ((0.25, 0.8), (0.5, 0.5), (0.75, 1)) if b % 2 else ((0, 0.5), (0.25, 1), (0.75, 0.9)):
                for j, key in enumerate(chord if at != 0.5 else chord[::-1]):
                    put('guitar', played('guitar', key, 0.12 if at == 0.75 else 0.085), gain, b + at + 0.01 * j)
    # The strings begin a little early, as they need a moment. The brass answers.
    for b, key, long in ((0, 76, 0.7), (0.75, 79, 0.2), (1, 81, 0.9), (2, 84, 0.45), (2.5, 81, 0.45), (3, 79, 0.8), (4, 81, 0.7), (4.75, 84, 0.2), (5, 89, 0.9), (6, 86, 0.45), (6.5, 83, 0.45), (7, 74, 0.2), (7.25, 76, 0.2), (7.5, 78, 0.2), (7.75, 80, 0.2)):
        for down, gain in ((0, 1), (12, 0.8)):
            put('strings', played('strings', key - down, long * 0.5 + 0.12, 0.09), gain, b - 0.06)
    for b, keys, long in ((3, (69, 72, 76), 0.18), (3.5, (69, 72, 76, 81), 0.26), (5.5, (69, 72, 77), 0.26), (6.75, (71, 74, 79), 0.16)):
        for key in keys:
            put('brass', played('brass', key, long, 0.06), 1, b - 0.02)
    # Somebody treads the guitar's pedal up and down.
    t = t_(4)
    tread = 0.5 + 0.5 * np.sin(2 * np.pi * 2 * t - 1.2)
    x = tracks['guitar']
    tracks['guitar'] = 0.35 * band(x, 350, None) + 1.3 * (1 - tread) * band(x, 600, 1500) + 1.3 * tread * band(x, 1500, 4000)
    # How loud each is, in dB. Bass, guitar and strings make room for every kick.
    room = 1 - 0.3 * np.exp(-(t % 0.5) / 0.08)
    y = np.zeros(whole)
    for track, db in (('kick', -4.5), ('snare', -8.5), ('hats', -12.5), ('tambourine', -20), ('congas', -17), ('bass', -6), ('guitar', -13.5), ('strings', -8), ('brass', -10)):
        x = tracks[track]
        y += x / np.sqrt((band(x, 60, None) ** 2).mean()) * 10 ** (db / 20) * (room if track in ('bass', 'guitar', 'strings') else 1)
    endless('disco', -13.5, drive(1.4 * y / np.abs(y).max(), 1.5), 0)


def leftovers():
    """What the game made up while it loaded, for want of a recording: shells, plates, a heart, a stream, gear, and two instruments."""
    even = lambda x: x / 10 ** (loud(x) / 20)
    of = lambda name, long=0.8, rate=1.0, start=None, out=0.05: even(free(name, long, start, rate, out))

    # A gun that is empty, a shot that a plate stops, and small hard things that fall.
    sound('empty', -23.0, stack((of('reload-3', 0.08, 0.8, out=0.03), 1, 0), (of('tock', 0.05, 1.6, out=0.03), 0.5, 0.004)), out=0.02)
    sound('plate', -20.5, *[stack((of(f'metal-light-{i}', 0.17, k), 1, 0), (of('anvil', 0.17, 0.7 * k, out=0.12), 0.35, 0), (of(f'plate-light-{i}', 0.12), 0.5, 0)) for i, k in ((0, 0.62), (2, 0.58), (4, 0.7))], out=0.08)
    sound('tink', -17.0, *[stack((of(f'metal-light-{i}', 0.2, k), 1, 0), (of('nail', 0.2, 0.8 * k, out=0.1), 0.6, 0), (of(f'metal-light-{i}', 0.12, 1.1 * k), 0.3, 0.07 + 0.01 * i)) for i, k in ((0, 1.15), (2, 1.05), (4, 1.3))])

    # Little machines on little steel feet: nothing is heard more often.
    sound('tick', -22.5, *[stack((of(f'metal-light-{i}', 0.055, k, out=0.04), 1, 0), (of(f'step-concrete-{j}', 0.05, 2.1, out=0.04), 0.8, 0.002)) for j, (i, k) in enumerate(((0, 1.5), (2, 1.25), (4, 1.7), (0, 1.2), (2, 1.6)))], out=0.02)

    # An arm as thick as a tree. A machine that falls out of the sky: its blades run down, and somebody has to whistle.
    sound('swing', -13.0, *[stack((of('whoosh-spin', 0.5, k, a, 0.15) * np.minimum(1, t_(0.5) / 0.06), 1, 0), (of('whoosh-low', 0.5, 1.5 * k, 0.12, 0.2), 0.7, 0)) for k, a in ((0.9, 0.3), (0.8, 0.9))])
    t = t_(1.2)
    down = np.exp(np.interp(t, (0, 0.12, 1.2), np.log((1500, 1650, 240))))
    p = 2 * np.pi * np.cumsum(down) / SR
    whistle = (np.sin(p) + 0.12 * np.sin(2 * p) + 0.05 * np.sin(3 * p)) * (1 - 0.35 * (0.5 - 0.5 * np.cos(2 * np.pi * np.cumsum(np.interp(t, (0, 1.2), (24, 9))) / SR))) * np.interp(t, (0, 0.03, 1.0, 1.2), (0, 1, 0.8, 0))
    motor = dense(free('vacuum-cleaner', 2.6, 1.6), 0.5, 0.05)
    sound('fall', -12.5, stack((even(whistle), 1, 0), (even(band(glide(motor, 1.2, [(0, 1.3), (1, 0.3)]), 200, 5000)) * (0.6 + 0.4 * np.sin(2 * np.pi * np.cumsum(np.interp(t, (0, 1.2), (44, 11))) / SR)), 0.55, 0)), out=0.1)

    # A phone cannot play a heart: it plays the overtones of one.
    beat = lambda a: free('heart-beat', 0.62, a, 1.05, 0.1)
    sound('heart', -18.5, *[warm(drive(beat(a), 1.5), 3) for a in (0.92, 1.8, 2.68)], out=0.1)
    endless('water', -15.2, free('stream', 6, 0), 1.0)

    # Somebody who is well again hears a harp.
    sound('healed', -15.5, stack(*[(even(played('harp', key, 0.9 - 0.06 * i, 0.4)), 0.7 + 0.1 * i, 0.06 * i) for i, key in enumerate((72, 76, 79, 84))]), out=0.3)

    # Sawtooth: teeth that go through sheet metal, and a blade that stays in the wall and trembles.
    sound('blade-cut', -10.5, *[stack((band(of('chainsaw', 0.38, k, a, 0.14), 400, None), 1, 0), (of('grinder', 0.3, 1.1 * k, 2.05, 0.12), 0.3, 0.01), (warm(of('soft-heavy-1', 0.2)), 0.35, 0)) for k, a in ((1, 1.62), (1.15, 1.9), (1.3, 1.9))])
    tremble = lambda f: pluck(f, 0.95, 0.3, 0.35, 0.25, 0.08) * (0.6 + 0.4 * np.cos(2 * np.pi * np.cumsum(17 + 14 * t_(0.95)) / SR))
    sound('blade-stick', -12.5, *[stack((of('chop-1', 0.25, 0.9 * k), 1, 0), (of('clang', 0.3, 1.5 * k, 0.05, 0.2), 0.4, 0), (even(tremble(210 * k)), 0.8, 0.015), (of('spring-5', 0.7, 0.55 * k), 0.4, 0.02)) for k in (1, 1.1)], out=0.2)

    # Live Wire: a spark that jumps on, and what hums while it waits.
    sound('zap-jump', -17.5, *[band(take(f'zap-gun-{i}', 0.2, a, k), 350, 9000) for i, a, k in ((1, 0.14, 1.5), (0, 0.05, 1.4), (1, 0.3, 1.45))], out=0.1)
    crackle = band(dense(take('zap-gun-1', 1.7, 0.1, 0.7), 0.4, 0.02), 1800, None)
    crackle = np.resize(crackle, 2 * SR) * (uniform_filter1d((np.repeat(rng.random(2 * SR // 960 + 1), 960)[:2 * SR] > 0.6).astype(float), 240))
    endless('livewire-hum', -15.0, stack((even(band(drive(band(free('fridge-hum', 2, 1, 1.02), 80, 900), 5), 95, 4000, 4)), 1, 0), (even(crackle), 0.35, 0)), 0.4)

    # Millrace: a big electric motor that takes a moment, then turns and turns.
    flutter = lambda long, f: 0.72 + 0.28 * np.sin(2 * np.pi * np.cumsum(f(t_(long))) / SR)
    wind_up = lambda t, a, b: np.interp(t, (0, 0.66), (a, b))
    whine = lambda long, f: even(band(2 * (np.cumsum(f(t_(long))) / SR % 1) - 1, 150, 2600))
    sound('millrace-up', -10.0, stack((even(band(glide(motor, 1.0, [(0, 0.16), (0.66, 0.9), (1, 0.9)]), 100, 5000)), 1, 0), (whine(1.0, lambda t: wind_up(t, 70, 540)), 0.4, 0), (of('gear', 0.3), 0.25, 0)) * np.interp(t_(1.0), (0, 0.6, 1), (0.3, 1, 1)) * flutter(1.0, lambda t: wind_up(t, 8, 45)), out=0.3)
    steady = even(band(cut(motor, 1.9, 0, 0.9, 0.001), 100, 5000)) + 0.4 * whine(1.9, lambda t: 540 + 0 * t)
    endless('millrace-spin', -12.5, steady * flutter(len(steady) / SR, lambda t: 45 + 0 * t), 0.4)

    # Gerald, the canary in the cage on somebody's head. How he sings, and how he leaves.
    song = lambda name, a, long, k: even(dense(band(free(name, long, a, k, 0.06), 1500, None), 1.7, 0.02))
    sound('canary', -13.5, stack((song('bird-1', 1.4, 0.45, 1.15), 0.9, 0), (song('bird-1', 2.3, 0.9, 1.45), 1, 0.46)), song('bird-5', 0.5, 0.52, 0.95), song('bird-5', 1.76, 0.6, 1.0), stack((song('bird-1', 1.88, 0.2, 1.3), 1, 0), (song('bird-1', 1.04, 0.2, 1.3), 0.9, 0.17), (song('bird-5', 2.02, 0.34, 1.1), 1, 0.36)))
    alarm = [(song('bird-5', 1.82, 0.16, 1.2 + 0.06 * (i % 2)), 1 - 0.07 * i, 0.02 + 0.14 * i) for i in range(9)]
    away = even(band(dense(free('wings-flap', 1.6, 0.1, 1.25, 0.8), 0.5, 0.006), 250, 4500))
    sound('canary-out', -11.0, stack((of('tinkle', 0.5, 0.8), 0.5, 0), (of('metal-light-2', 0.2, 0.7), 0.4, 0), *alarm, (away * np.linspace(1, 0.4, len(away)), 0.35, 0.1)), out=0.5)

    # The Kettle whistles, and then it goes.
    puff = free('steam', 1.1, None, 1, 0.8)
    sound('kettle', -12.0, *[stack((even(glide(free('kettle-whistle', 1.2, 4.6), 0.5, [(0, 0.5 * k), (0.4, 0.75 * k), (1, 0.8 * k)])), 0.7, 0), (even(puff * np.exp(-t_(len(puff) / SR) / 0.4)), 1, 0.2), (warm(of('soft-heavy-4', 0.4, 0.9)), 0.6, 0.2), (of('pot-lid', 0.5, 1.2), 0.35, 0.3)) for k in (1, 1.1)], out=0.3)

    # The Trombone: a short B flat, which the gun plays higher and higher. A miss: three notes and a plunger.
    stab = glide(free('trombone-c', 1.0, 1.3), 0.4, [(0, 0.8934 * 0.93), (0.13, 0.8934), (1, 0.8934)]) * np.interp(t_(0.4), (0, 0.012, 0.1, 0.24, 0.4), (0, 1, 0.75, 0.7, 0))
    sound('brass', -10.0, echo(drive(stab / np.abs(stab).max(), 1.8), (0.1, 0.14), dark=2200))
    sound('brass-sad', -11.0, echo(stack((wah('trombone-c', 207.7 / 260.9, 0.22), 1, 0), (wah('trombone-c', 196 / 260.9, 0.22), 1, 0.24), (wah('trombone-c', 164.8 / 260.9, 0.95, 0.012), 1, 0.48)), (0.12, 0.14), dark=1800), out=0.2)

    # The Corkscrew squeaks. The Jack-in-the-box: one tooth of his comb, and the crank.
    sound('drill', -13.5, *[band(stack((of('squeak', 0.18, 1.05 * k), 1, 0), (even(glide(free('drill', 1.0, 0.15), 0.2, [(0, 0.4 * k), (1, 1.1 * k)])), 0.5, 0)), 200, 5000) for k in (1, 1.15)])
    sound('jack-note', -12.0, played('music-box', 72, 1.2, 0.4), out=0.3)
    sound('jack-wind', -19.0, stack((of('freewheel', 0.72, 0.9, 0.1, 0.05), 1, 0), (of('spring-1', 0.4, 0.8), 0.25, 0.5)))

    # The bell before the first act. And glass that knows what will be.
    sound('curtain', -15.5, stack((of('tubular-bell', 1.0, 1174.7 / 1046.5, out=0.7), 0.85, 0), (of('tubular-bell', 1.3, 1568 / 1046.5, out=0.9), 1, 0.16)), out=0.4)
    sound('orb', -18.0, stack(*[(even(played('celesta', key, 0.8, 0.5)), g, at) for key, g, at in ((88, 0.7, 0), (95, 0.8, 0.05), (93, 0.6, 0.1), (100, 1, 0.15))]), out=0.3)


# What is said, and where it is in the recordings, in seconds.
LINES = {
    'voice': {
        'shopping': (0.44, 1.70), 'double': (2.45, 3.48), 'triple': (3.98, 5.44), 'party': (5.93, 7.05), 'mechanic': (7.57, 9.17), 'warranty': (9.61, 11.03),
        'timber': (11.39, 12.68), 'bigone': (12.74, 14.66), 'shiny': (15.37, 17.42), 'keepers': (17.93, 19.28), 'jackpot': (19.65, 20.59), 'leaking': (21.20, 22.65),
        'weather': (23.43, 24.91), 'lastlift': (25.47, 28.76), 'goingup': (29.47, 30.57), 'dam': (30.95, 32.81), 'happened': (33.91, 35.60)
    },
    'jokes-a': {
        'browsing': (0.22, 1.46), 'awake': (1.95, 3.43), 'insides': (4.10, 6.85), 'spider': (7.40, 9.39), 'grounded': (9.90, 10.78), 'strike': (11.34, 12.19),
        'kitty': (12.77, 13.89), 'trips': (14.24, 15.81), 'inwarranty': (16.28, 17.59), 'assembly': (17.81, 19.36), 'dropped': (19.58, 21.49),
        'stayscrap': (21.77, 22.98), 'recycled': (23.33, 24.28), 'catch': (24.81, 25.28), 'delivery': (25.84, 27.42)
    },
    'jokes-b': {
        'dinner': (0.47, 2.04), 'slices': (3.68, 5.48), 'bill': (7.12, 9.42), 'subtle': (10.75, 11.34), 'backpack': (12.92, 14.50), 'hat': (16.18, 19.57),
        'hobby': (21.37, 23.31), 'gunongun': (24.72, 26.86), 'lotofrobot': (28.63, 30.51), 'sky': (32.03, 33.75), 'wait': (34.83, 36.13), 'ride': (37.68, 38.98),
        'stars': (40.52, 43.80), 'toasters': (44.32, 46.57)
    },
    'jokes-c': {
        'thought': (0.47, 1.17), 'commercial': (2.64, 5.00), 'refill': (7.41, 8.64), 'designed': (9.93, 11.88), 'throwit': (12.12, 14.25), 'click': (14.76, 16.38),
        'kidney': (17.37, 21.92), 'blood': (22.52, 25.40), 'medic': (25.94, 28.81), 'red': (29.25, 32.42), 'paidoff': (32.83, 35.12), 'floor': (35.85, 36.70),
        'stairs': (37.07, 39.49)
    },
    'jokes-d': {
        'used': (0.46, 1.84), 'expired': (3.07, 5.82), 'junk': (7.02, 9.43), 'outfit': (10.68, 13.35), 'notsandwich': (14.59, 18.40), 'grandma': (18.98, 20.41),
        'bagno': (21.01, 25.04), 'lostsandwich': (25.88, 27.98), 'lost': (28.44, 31.83), 'curtains': (32.63, 37.42), 'hide': (38.72, 41.25), 'snacks': (42.17, 44.94),
        'stove': (46.19, 49.88), 'soap': (50.42, 51.88)
    },
    'jokes-e': {
        'morning': (0.48, 3.06), 'nobody': (4.41, 7.33), 'dreams': (8.87, 11.15), 'inout': (12.53, 16.64), 'eyebrows': (17.97, 21.60), 'thanks': (23.43, 25.21),
        'tomorrow': (27.70, 28.89), 'loved': (30.60, 32.65), 'regret': (34.28, 38.10), 'manager': (39.73, 41.88)
    },
    'jokes-f': {
        'easy': (0.49, 3.00), 'close': (4.20, 6.49), 'allergic': (7.15, 9.40), 'friends': (9.98, 13.17), 'taxi': (13.80, 14.91), 'knock': (15.78, 16.72),
        'coming': (17.38, 19.16), 'rent': (19.78, 23.22), 'breakfast': (23.99, 25.20), 'service': (25.86, 27.22)
    },
    'jokes-g': {
        'toes': (0.42, 2.82), 'charge': (3.40, 4.97), 'wearit': (5.63, 7.43), 'tea': (8.04, 8.81), 'birdie': (9.38, 10.09), 'beep': (10.65, 13.13),
        'hair': (13.88, 16.77), 'back': (17.26, 19.70), 'nothing': (20.25, 22.66)
    },
    'jokes-h': {
        'smell': (0.49, 2.05), 'table': (2.77, 4.30), 'dance': (6.15, 7.76), 'having': (9.70, 11.50), 'library': (13.09, 15.62), 'view': (17.33, 20.31),
        'fancy': (22.34, 25.89), 'lefton': (27.82, 29.22), 'pets': (31.18, 33.09), 'myroom': (35.22, 37.95)
    },
    'jokes-i': {
        'allin': (0.47, 2.42), 'ding': (2.93, 4.62), 'safe': (5.09, 7.78), 'heavy': (8.26, 11.52), 'bubbles': (12.08, 14.06), 'robe': (14.54, 17.61),
        'guestbook': (18.11, 22.32), 'smoking': (22.81, 24.62), 'job': (25.11, 27.95), 'camping': (28.46, 31.18)
    },
    'jokes-j': {
        'next': (0.37, 0.79), 'boop': (2.95, 3.29), 'nap': (5.40, 6.31), 'reset': (8.27, 9.48), 'off': (11.72, 13.99), 'unplugged': (15.83, 16.66),
        'slow': (18.76, 19.82), 'sneaking': (21.42, 23.16), 'robbing': (25.01, 27.62), 'except': (29.40, 32.22), 'deposit': (35.51, 37.21), 'missed': (39.31, 40.68),
        'toasternow': (42.59, 44.06), 'pop': (45.81, 47.43), 'tada': (48.27, 50.92), 'honk': (51.57, 53.92), 'future': (55.64, 57.59), 'cheers': (58.13, 58.85)
    },
    'jokes-k': {
        'treat': (0.37, 2.11), 'newtoy': (3.24, 5.53), 'look': (6.10, 8.31), 'fashion': (8.71, 11.69), 'tape': (12.10, 14.31), 'junkout': (14.81, 17.03),
        'onemore': (17.47, 20.65), 'taller': (21.05, 23.48), 'imhome': (23.94, 26.24), 'discount': (26.63, 28.57), 'bomb': (29.18, 32.24), 'echo': (32.67, 36.36),
        'horoscope': (36.77, 39.07), 'twosandwiches': (39.50, 40.85)
    },
    'jokes-l': {
        'kaching': (0.46, 1.32), 'donation': (1.86, 3.47), 'boat': (3.97, 5.98), 'askfish': (6.61, 9.25), 'forgot': (9.77, 11.68), 'goodfish': (12.29, 14.50),
        'quietbird': (15.39, 19.07), 'toosoon': (19.70, 21.91), 'doodle': (22.49, 23.46), 'breakaleg': (25.31, 29.05), 'bravo': (29.68, 32.14), 'review': (33.42, 37.38),
        'garlic': (38.19, 39.67), 'morningbreath': (40.28, 41.33), 'honest': (42.18, 45.37)
    },
    'jokes-m': {
        'wish': (0.47, 1.42), 'fallforme': (3.25, 6.26), 'seconddate': (7.90, 10.15), 'space': (11.93, 13.54), 'requests': (15.43, 16.53), 'clowns': (18.15, 20.78),
        'sawthat': (22.69, 25.45), 'breathe': (27.16, 28.33), 'whee': (29.90, 31.99), 'notempty': (33.59, 34.86), 'farcall': (37.25, 38.84), 'sign': (40.44, 42.81),
        'dressed': (43.28, 45.93)
    },
    'jokes-n': {
        'complaint': (0.48, 2.49), 'another': (3.55, 4.79), 'waitforit': (5.32, 6.90), 'email': (7.65, 9.12), 'meeting': (9.60, 10.96), 'riveting': (11.50, 14.14),
        'cook': (14.61, 15.70), 'welldone': (16.26, 20.03), 'hotinhere': (20.51, 22.85), 'stopdrop': (23.38, 27.20), 'toasted': (27.56, 29.37),
        'marshmallow': (29.87, 32.25), 'thelight': (32.78, 33.91), 'captain': (34.14, 35.46), 'lightsout': (35.95, 36.67), 'lineup': (37.18, 38.14), 'wall': (38.71, 39.77)
    },
    'jokes-o': {
        'grandmahi': (1.48, 4.94), 'nobodyheard': (6.28, 9.31), 'knit': (13.98, 18.94), 'lullaby': (20.33, 25.56), 'carried': (26.98, 29.06), 'postcard': (30.39, 34.24),
        'umbrella': (35.16, 38.56), 'neverknow': (39.98, 42.54), 'sock': (43.39, 47.49)
    },
    'jokes-p': {'eating': (0.48, 2.29), 'mustard': (3.03, 6.87), 'contract': (7.57, 10.12), 'crispy': (10.64, 14.49)},
    'jokes-q': {
        'piggy': (0.46, 2.46), 'mysandwich': (3.74, 6.99), 'glass': (8.35, 9.98), 'looking': (11.50, 12.85), 'earlybird': (14.48, 16.31), 'frontrow': (18.14, 21.89),
        'blurry': (22.45, 27.03), 'higrandma': (27.48, 31.38), 'louder': (33.28, 35.84), 'mint': (37.18, 38.34), 'lessons': (40.37, 44.05), 'redorwhite': (45.52, 46.35),
        'mood': (47.66, 51.36)
    },
    'jokes-r': {
        'oldfaithful': (0.50, 3.05), 'relate': (6.15, 9.47), 'onesize': (10.66, 11.74), 'shy': (13.90, 15.96), 'shoulder': (16.98, 19.74), 'dingdong': (21.18, 23.41),
        'fingers': (23.99, 27.74), 'forecast': (31.52, 33.61), 'lick': (40.68, 42.88), 'itsastart': (44.50, 47.76), 'office': (48.95, 51.89), 'barbecue': (52.79, 54.27),
        'oceanfront': (54.91, 58.45)
    },
    'jokes-s': {
        'gravity': (0.39, 2.30), 'cantsee': (3.12, 4.96), 'hearsnacks': (6.02, 8.59), 'blub': (9.34, 10.82), 'borrowed': (11.71, 15.31), 'gerald': (16.07, 17.66),
        'pajamas': (18.08, 19.50), 'itsasign': (19.99, 20.97), 'bathroom': (21.86, 24.85), 'castiron': (25.77, 28.73), 'andaone': (29.66, 31.53), 'donttouch': (31.97, 33.76),
        'duck': (34.51, 35.77), 'onions': (36.22, 38.44), 'lightbag': (39.16, 42.64), 'robbery': (43.57, 46.10), 'sink': (46.46, 48.62), 'rainyday': (49.46, 52.16),
        'whistle': (53.06, 55.07)
    }
}
# He is talking to himself here, or whispers.
LOW = {'happened', 'subtle', *(x for k in 'dkoqrs' for x in LINES[f'jokes-{k}'])}
# In these he takes his time between two sentences: more than a gun fight allows.
SLOW = {f'jokes-{k}' for k in 'lmnopqrs'}


def ruins():
    """What the furniture says when it has had enough, and how its parts land."""
    even = lambda x: x / 10 ** (loud(x) / 20)
    of = lambda name, long=0.8, rate=1.0, start=None: even(free(name, long, start, rate))
    rain = lambda names, *hits: [(of(names[k % len(names)], 0.25, rate), gain, at) for k, (rate, gain, at) in enumerate(hits)]
    # A board, a rail, a leg. Nothing lands only once.
    wood = ('land-wood', 'hit-wood', 'knock-table', 'step-floorboard', 'hammer-hit')
    sound('land-wood', -16.0, *[stack((of(wood[i], 0.3, rate), 1, 0), (of(wood[(i + 2) % 5], 0.2, 1.25 * rate), 0.3, gap)) for i, rate, gap in ((0, 1, 0.1), (1, 0.9, 0.13), (2, 1, 0.08), (3, 0.94, 0.12), (4, 0.85, 0.11))])
    sound('land-metal', -16.0, *[stack((of(a, 0.5, rate), 1, 0), (of(b, 0.3, 1.1 * rate), 0.45, gap)) for a, b, rate, gap in (('metal-drop', 'tin-0', 1.1, 0.12), ('tin-1', 'plate-light-2', 0.9, 0.09), ('metal-light-4', 'tin-2', 0.85, 0.11), ('hammer-drop', 'metal-light-0', 0.9, 0.13))])
    sound('land-soft', -18.0, *[stack((of(a, 0.35, rate), 1, 0), (of(f'cloth-{i}', 0.4), 0.4, 0.02)) for a, rate, i in (('drop-sack', 1, 1), ('land-soft', 0.9, 2), ('soft-heavy-2', 0.9, 4))])
    sound('land-glass', -17.0, *[stack((of(f'glass-light-{i}', 0.25, rate), 1, 0), (of(f'glass-light-{1 + i % 3}', 0.25, 1.2 * rate), 0.55, gap), (of('tinkle', 0.4, 1.3 * rate), 0.35, 0.03)) for i, rate, gap in ((1, 1.15, 0.08), (2, 1.1, 0.1), (3, 1.05, 0.06), (2, 0.95, 0.12))])
    # It cracks, it gives way, and all of it comes down.
    boards = ((1.1, 0.5, 0.2), (0.8, 0.6, 0.28), (1.25, 0.4, 0.36), (0.9, 0.45, 0.45), (1.35, 0.3, 0.55), (1.05, 0.25, 0.68), (1.2, 0.15, 0.82))
    sound('break-wood', -11.0, *[dense(stack((of('crate', 0.6, rate), 1.1, 0), (of('break-rock', 0.7, 0.8 * rate), 0.8, 0.02), (of('hammer-crack', 0.2, 0.7), 0.6, 0), (of('crate', 0.45, 1.35 * rate), 0.45, 0.15), *rain(wood[skip:] + wood[:skip], *[(r * rate, g, t / rate) for r, g, t in boards])), 0.65) for rate, skip in ((1, 0), (0.85, 1), (1.14, 3))], out=0.12)
    sound('break-metal', -11.5, *[dense(stack((of('metal-drop', 0.7, 0.85 * rate), 1, 0), (of('clang', 0.9, 0.9 * rate), 0.45, 0), (of('spring-5', 0.6, 0.8 * rate), 0.2, 0.08), (of('dishes-3', 0.6, 0.8 * rate), 0.8, 0.12), (of('hammer-drop', 0.7, 0.9 * rate), 0.6, 0.3), (of('pot-lid', 0.5, rate), 0.4, 0.5)), 0.65) for rate in (1.02, 1.16)], out=0.2)
    # A nail lets go: a string of one note, and then it hops about on the floor.
    sound('nail', -17.0, *[stack((of('spring-1', 0.3, 1.9 * rate), 0.6, 0), (of('nail-drop', 0.7, rate), 0.6, 0.07)) for rate in (1, 1.15)], out=0.2)
    sound('picture-falls', -13.0, *[stack((of('land-wood', 0.4, 0.85 * rate), 1, 0), (of(f'glass-heavy-{i}', 0.35, 0.85), 0.5, 0.01), (of('hit-wood', 0.3, 0.9 * rate), 0.6, 0.16), (of(f'glass-light-{i}', 0.25), 0.3, 0.19), (of('knock-table', 0.2, 1.1 * rate), 0.3, 0.27)) for i, rate in ((0, 1), (1, 0.88))])
    # Two metres of oak: the hinges first, then the floor.
    sound('door-creaks', -15.0, *[stack((of('hammer-crack', 0.2, 0.7), 0.7, 0), *creaks) for creaks in ([(fade(of('door-creak', 1.0, 1, 1.65), 0.25, 0.02), 1, 0.06)], [(of('floor-creak', 1.2, 0.7), 1, 0.03), (fade(of('door-creak', 0.9, 0.9, 0.55), 0.25, 0.02), 0.7, 0.15)])], out=0.2)
    sound('door-falls', -9.0, *[warm(dense(stack((of('impact-slam', 0.6, 0.8 * rate), 1, 0), (of('slam-door', 0.5, 0.75 * rate, 0.05), 1, 0), (of('land-wood', 0.4, 0.6 * rate), 0.8, 0), (noise(0.5, 900, 90, 0.08, 0.12), 0.3, 0), (of('hit-wood', 0.3, 0.7), 0.4, 0.14), (of('step-floorboard', 0.3, 0.8), 0.3, 0.24)), 0.6), 0.6) for rate in (1, 0.88)], out=0.15)
    # What went up in 1912 comes down in one evening.
    sound('chain-snaps', -11.0, stack((of('trap-snap', 0.5, 0.9, 0.18), 1, 0), (ring([1240, 2130, 3310, 4720], 0.12), 0.4, 0), (of('chain', 0.6, 1.1), 0.9, 0.05), (of('whoosh-fast', 0.4), 0.25, 0.02), (of('creak-3', 0.6, 0.7), 0.35, 0.12)), out=0.2)
    shower = [(of(f'glass-{size}-{k}', 0.3, rate), gain, at) for size, k, rate, gain, at in (('heavy', 0, 1.1, 0.7, 0.12), ('light', 1, 1.3, 0.6, 0.2), ('heavy', 1, 1.25, 0.6, 0.29), ('light', 2, 1, 0.55, 0.38), ('light', 0, 1.35, 0.5, 0.49), ('heavy', 2, 1.35, 0.4, 0.61), ('light', 3, 1.15, 0.4, 0.75), ('light', 1, 1.5, 0.3, 0.93), ('light', 2, 1.3, 0.25, 1.16), ('light', 0, 1.6, 0.18, 1.43))]
    burst = [(of('smash-1', 0.5), 1, 0), (of('smash-2', 0.5, 0.9), 0.9, 0.05), (of('break-glass', 1.1), 0.9, 0), (of('plate-break', 1.3, 0.9), 0.7, 0.1), (of('bottle-3', 0.8, 0.85), 0.5, 0.05), (of('impact-slam', 0.6, 0.7), 0.6, 0), (of('step-floorboard', 0.4, 0.5), 0.6, 0)]
    sound('chandelier-falls', -7.6, echo(dense(stack(*burst, *shower, *[(of('tinkle', 0.8, rate), gain, at) for rate, gain, at in ((1, 0.4, 0.4), (1.25, 0.35, 0.85), (0.9, 0.25, 1.3))]), 0.6), (0.13, 0.2), (0.29, 0.12)), out=0.5)
    # Nobody has looked after the extinguisher since the machines took over. It flies like a balloon.
    def jet(long):
        t = t_(long)
        wild = 1 + 0.16 * np.sin(2 * np.pi * (1.7 * t + 0.9 * t ** 1.7))
        steam = np.tile(fade(free('steam', 1.6, 0.15), 0.02, 0.02), 4)
        return even(np.interp(np.cumsum(1.25 * wild), np.arange(len(steam)), steam) * wild ** 3 * np.minimum(1, t / 0.02))
    sound('takes-off', -10.0, stack((of('clang', 0.5, 1.3), 0.4, 0), (of('cork-pop', 0.3, 0.8), 0.9, 0), (fade(jet(2.9), 1.1), 1, 0.02), (fade(of('rocket-launch', 2.6, 0.9, 1.5), 1.4), 0.2, 0.02)), out=0.5)
    # Forty litres of bubble bath want out.
    sound('foam', -11.5, stack((of('cork-pop', 0.3, 0.6), 0.8, 0), (fade(of('steam', 1.8, 0.8), 0.9), 0.5, 0.02), (fade(of('drink-pour', 1.8, 0.85, 0.5), 0.6), 1, 0.03), (of('drain-gurgle', 1.7, 1, 0.8), 0.6, 0.1), (of('splash', 0.8, 0.8), 0.5, 0.05)), out=0.5)
    # Something is in the sand now that was not there before.
    sound('on-sand', -17.5, *[stack((of('drop-sack', 0.25, rate), 1, 0), (of('dig', 0.5, rate), 0.7, 0.01), (fade(band(of('waves-sand', 0.9, 1.6, 2.6), 1800, 9000), 0.7, 0.04), 0.3, 0.05)) for rate in (1, 0.88, 1.1)], out=0.3)


def rotor():
    """The inside of a generator, on a hook that is not up to code."""
    even = lambda x: x / 10 ** (loud(x) / 20)
    of = lambda name, long=0.8, rate=1.0, start=None: even(free(name, long, start, rate))
    # A sling lets go: a steel rope as thick as an arm. The high notes run along it faster than the low ones, so it goes pew, and again from its other end.
    def lets_go(k):
        pew = stack(*[(tone(0.45, 8200 * k, 160 * k, 0.045, 0.12, attack=0.0008), gain, at) for gain, at in ((1, 0), (0.45, 0.1), (0.2, 0.2))])
        rope = band(pluck(58 * k, 1.5, 0.3, dull=0.1, sag=0.6, taut=0.2), 160, 5200)
        return stack((of('trap-snap', 0.6, 0.6 * k, 0.18), 1.2, 0), (of('smash-1', 0.6, 0.8 * k), 0.8, 0), (of('hammer-crack', 0.3, 0.55 * k), 0.8, 0), (of('slapstick', 0.2, 0.6 * k), 0.6, 0), (CRACK()[0], 0.9, 0), (even(pew), 0.8, 0.004), (even(rope), 0.2, 0.01))
    whips = ((of('whoosh-fast', 0.4, 0.8), 0.22, 0.14), (of('whoosh-spin', 0.5, 1.2), 0.18, 0.44), (of('chain', 0.9, 0.75), 0.27, 0.3), (of('crash', 1.2, 0.8), 0.14, 0.34))
    # It hangs askew for 1.05 seconds, as in the game (`LURCH` in rotor.ts). Then the other sling goes, and 0.93 seconds later it is down: until then one hears the air.
    snaps = stack((lets_go(1), 1, 0), *whips, (lets_go(0.84), 1.05, 1.05), (of('chain', 0.7, 0.6), 0.25, 1.15))[:int(1.96 * SR)]
    air = band(noise(0.86, 260, 2600, 0.9, 9), 180, None) * np.linspace(0, 1, int(0.86 * SR)) ** 1.6
    sound('sling-snaps', -8.5, stack((echo(dense(snaps, 0.75), (0.17, 0.25), (0.38, 0.14)), 1, 0), (even(air), 0.45, 1.1))[:int(2.1 * SR)], out=0.12)
    # Forty tons go through the pit onto the turbine, and rock there until they have settled.
    blow = lambda k: stack((of('impact-slam', 1.2, 0.45 * k), 1, 0), (of('smash-1', 1, 0.5 * k), 0.9, 0), (of('crash', 2, 0.55 * k), 0.8, 0.01), (of('slam-door', 1, 0.45 * k), 0.8, 0), (of('anvil', 1.4, 0.33 * k), 0.2, 0), (of('roller-door', 1.1, 0.75 * k), 0.55, 0.05))
    crumbs = [(of(name, 0.9, rate), gain, at) for name, rate, gain, at in (('break-rock', 0.6, 0.6, 0.3), ('gravel-0', 0.8, 0.4, 0.7), ('break-rock', 0.8, 0.4, 0.95), ('gravel-1', 0.9, 0.35, 1.25), ('hammer-drop', 0.7, 0.3, 1.45), ('break-rock', 1, 0.25, 1.7), ('grit-0', 1, 0.22, 2.0), ('gravel-0', 1.1, 0.18, 2.3), ('tin-1', 0.8, 0.14, 2.55), ('grit-2', 1, 0.1, 2.8))]
    down = stack((blow(1), 1, 0), (even(noise(2.2, 2800, 170, 0.4, 0.55)), 0.9, 0), (blow(1.15), 0.42, 0.42), (blow(1.3), 0.18, 0.84), *crumbs)
    sound('rotor-falls', -5.8, echo(warm(dense(down, 0.62)), (0.15, 0.3), (0.33, 0.22), (0.56, 0.15), (0.85, 0.1)), out=1.2)


def ownguns():
    """The guns there is only one of: what is heard when one of them does what only it can do."""
    even = lambda x: x / 10 ** (loud(x) / 20)
    of = lambda name, long=0.8, rate=1.0, start=None, out=0.08: even(free(name, long, start, rate, out))
    turn = lambda f: 2 * np.pi * np.cumsum(f) / SR

    # The till opens. A drum, once. And a blow played backwards: it swells, and stops where it began.
    sound('till', -11.0, *[stack((of('cash-register', 0.3, k, 0, 0.05), 1, 0), (of('desk-bell', 1.1, 1.1 * k), 0.6, 0.14), (of('cash-register', 0.8, k, 1.2, 0.05), 1, 0.2)) for k in (1, 1.06)], out=0.3)
    sound('drum', -10.0, *[stack((of('bass-drum', 0.85, k, out=0.6), 1, 0), (of('tom-floor', 0.5, 0.9 * k, out=0.4), 0.45, 0), (of('frame-drum', 0.6, 0.8 * k, out=0.4), 0.4, 0)) for k in (1, 0.92, 1.08)], out=0.4)
    def backwards(a, b):
        x = dense(stack((of(*a), 1, 0), (of(*b), 0.6, 0)), 0.45, 0.02)[::-1]
        x = x * np.linspace(0, 1, len(x)) ** 1.2
        end = len(x) / SR
        return stack((x, 1, 0), (of('whoosh-fast', 0.3, 0.9)[::-1], 0.5, end - 0.33), (of('tock', 0.05, 0.8), 0.5, end - 0.004))
    sound('again', -12.5, backwards(('punch-heavy-2', 0.35, 0.8), ('smash-1', 0.35, 0.9)), backwards(('impact-slam', 0.4, 0.8), ('glass-heavy-1', 0.3, 0.8)), backwards(('punch-heavy-4', 0.35, 0.75), ('hammer-crack', 0.3, 0.6)), out=0.02)

    # A librarian. What the teeth and the lips make of the breath, in dB.
    lips = ((0, -60), (400, -28), (1000, -30), (1400, -28), (1800, -22), (2200, -17), (2600, -12), (3000, -3), (3500, 0), (4000, -2), (5000, -6), (6000, -3), (7000, -9), (8000, -14), (9500, -18), (11500, -26), (24000, -60))
    def shush(long, k, seed):
        r = np.random.default_rng(seed)
        x = np.fft.rfft(r.standard_normal(int(long * SR)))
        f = np.fft.rfftfreq(int(long * SR), k / SR)
        x = np.fft.irfft(x * 10 ** (np.interp(f, *zip(*lips)) / 20), int(long * SR))
        return x * np.interp(t_(long) / long, (0, 0.07, 0.22, 0.55, 0.85, 1), (0, 0.55, 1, 0.8, 0.3, 0)) * (1 + 0.15 * 49 * uniform_filter1d(r.standard_normal(len(x)), 2400))
    sound('shush', -14.0, shush(0.75, 1, 50), shush(0.62, 1.08, 51), shush(0.85, 0.93, 52), out=0.1)

    # A spring that lets go of somebody, and a bowl in which nothing has any hurry.
    def twang(f):
        x = pluck(f, 0.9, 0.22, 0.25, 0.9, 0.05)
        return x * (0.55 + 0.45 * np.cos(turn(np.interp(np.arange(len(x)) / SR, (0, 0.9), (26, 11)))))
    sound('boing', -11.5, *[stack((even(twang(130 * k)), 1, 0), (of('jump-spring', 0.7, k), 0.6, 0)) for k in (1, 1.2, 0.87)], out=0.2)
    sound('bowl', -13.0, free('singing-bowl', 4.2, None, 1, 2.0), out=1.6)

    # Rubber on paper on a desk. An old camera, and the bulb that does not survive it.
    sound('stamp', -11.0, *[warm(stack((of('card', 0.12, 1.2 * k), 0.25, 0), (of('knock-table', 0.3, 0.75 * k), 1, 0.09), (of('soft-heavy-2', 0.2, 0.9 * k), 0.8, 0.088), (of('stamp', 0.35, k), 0.8, 0.09), (of('squish-2', 0.12, 1.6), 0.12, 0.2)), 0.6) for k in (1, 0.92)], out=0.1)
    sound('shutter', -12.5, *[stack((of('typewriter-3', 0.4, k), 1, 0), (of('typewriter-4', 0.36, 0.9 * k), 0.6, 0.2), (even(noise(0.3, 5200, 500, 0.06, 0.07)), 0.3, 0.01)) for k in (0.92, 1)], out=0.1)

    # Three chords, and the guitar is angrier each time. The last one bends its neck and squeals.
    def chord(keys, long, dirt, ring_=0.12, bend=None):
        x = stack(*[(played('power-guitar', key, long + ring_, ring_), 1 - 0.06 * i, 0.012 * i) for i, key in enumerate(keys)])
        x = band(glide(np.r_[x, np.zeros(SR)], len(x) / SR, bend) if bend else x, 110, None)
        return even(band(drive(x / np.abs(x).max(), dirt), 90, 5200, 4))
    sound('chord-1', -10.0, chord((40, 47, 52), 0.5, 4), out=0.12)
    sound('chord-2', -9.0, chord((43, 50, 55, 59), 0.6, 8), out=0.15)
    shaken = [(0, 0.94), (0.05, 1), (0.55, 1), (0.6, 1.03), (0.66, 0.98), (0.72, 1.03), (0.78, 0.98), (1, 0.7)]
    sound('chord-3', -8.0, stack((chord((46, 53, 58), 1.5, 15, 0.3, shaken), 1, 0), (chord((34, 46), 1.4, 9, 0.3), 0.4, 0), (chord((70, 77), 1.1, 9, 0.2), 0.35, 0.4)), out=0.4)

    # The bass drops: a breath in, a kick, and a filter that opens and shuts, first in three, then in five, then hardly at all.
    def wub(long, f, beats):
        t = t_(long)
        lap = np.cumsum(np.full(len(t), f)) / SR
        saws = sum(2 * ((lap * k + at) % 1) - 1 for k, at in ((1, 0), (1.007, 0.3), (0.993, 0.6), (2.01, 0.2), (0.5, 0))) / 3
        shut = 180 * (3200 / 180) ** ((0.5 - 0.5 * np.cos(turn(np.interp(t, *zip(*beats))))) ** 1.3)
        low, edge = np.empty(len(t)), np.empty(len(t))
        a, b = np.zeros(2), np.zeros(2)
        for i in range(0, len(t), 64):
            low[i:i + 64], a = lfilter(*butter(2, shut[i], fs=SR), saws[i:i + 64], zi=a)
            edge[i:i + 64], b = lfilter(*butter(1, (0.8 * shut[i], 1.2 * shut[i]), 'bp', fs=SR), low[i:i + 64] + 0.3 * saws[i:i + 64], zi=b)
        y = low + 1.6 * edge
        return drive(y / np.abs(y).max(), 3.5)
    t = t_(0.35)
    breath = noise(0.35, 900, 9000, 0.12, 5, 'hp', 0.3) * np.linspace(0, 1, len(t)) ** 2
    rise = np.sin(turn(np.interp(t, (0, 0.35), (300, 1500)))) * np.linspace(0, 1, len(t)) ** 2
    kick = stack((played('big-kick', 36), 1, 0), (tone(0.4, 170, 42, 0.03, 0.16), 1, 0))
    snare = stack((cut(played('drums', 38), 0.25, 0, 0.9, 0.05), 1, 0), (played('drums', 39, 0.3), 0.8, 0), (free('clap-group', 0.3), 0.5, 0.004))
    bass = fade(wub(1.25, 55, ((0, 6.67), (0.3, 6.67), (0.301, 10), (0.6, 10), (0.601, 3.33), (1.25, 3.33))), 0.1)
    sound('drop', -7.6, warm(stack((even(breath), 0.6, 0), (even(rise), 0.35, 0), (even(kick), 1.1, 0.35), (even(snare), 0.8, 0.95), (even(bass) * (1 - 0.7 * np.exp(-t_(1.25) / 0.09)), 1, 0.35), (tone(1.25, 110, 46, 0.08, 0.7), 0.5, 0.35)), 0.7), out=0.2)

    # The last night bus. It is late, and it does not stop. Louder and then softer, higher and then lower.
    t = t_(2.3)
    def passes(x, wide, bends):
        k = (t - 1) / wide
        return np.interp(np.cumsum(1 - bends * k / np.sqrt(1 + k * k)), np.arange(len(x)), x, right=0) / np.sqrt(1 + k * k)
    again = lambda x, times: np.tile(fade(x, 0.03, 0.03), times)
    engine = stack((even(passes(again(free('tractor', 3, 1.6), 2), 0.32, 0.12)), 1, 0), (even(passes(again(free('motor', 1.6), 4), 0.32, 0.12)), 0.4, 0), (even(passes(again(free('car-passes', 3, 2.2), 2), 0.3, 0.12)), 0.6, 0))
    one = free('car-horn', 0.5, 0.1)[int(0.03 * SR):int(0.42 * SR)]
    n = int(0.05 * SR)
    u = np.linspace(0, 1, n)
    held = one
    for _ in range(9):
        held = np.r_[held[:-n], held[-n:] * (1 - u) + one[:n] * u, one[n:]]
    honks = np.maximum(*[np.clip(np.minimum((t - a) / 0.015, (b - t) / 0.05), 0, 1) for a, b in ((0.3, 0.52), (0.62, 1.45))])
    horn = even(passes(cut(held, 9, 0, 0.72, 0.01), 0.45, 0.1) * honks) + 0.9 * even(passes(cut(held, 9, 0, 0.9, 0.01), 0.45, 0.1) * honks)
    sound('bus', -8.5, dense(stack((even(warm(engine)), 0.8, 0), (horn, 0.9, 0), (of('gust', 0.9, 0.8, out=0.5), 0.35, 1)), 0.85), out=0.5)

    # Order! The hammer of a judge, as big as a car, in a hall that agrees.
    sound('gavel', -7.8, *[echo(warm(dense(stack((of('gavel', 0.3, 0.55 * k), 1.2, 0), (of('knock-table', 0.3, 0.45 * k), 0.8, 0), (of('impact-slam', 0.8, 0.6 * k), 0.8, 0), (of('hammer-hit', 0.3, 0.6 * k), 0.7, 0), (tone(0.7, 130 * k, 42, 0.03, 0.16), 0.6, 0)), 0.7)), (0.13, 0.32), (0.29, 0.24), (0.52, 0.15), (0.8, 0.08)) for k in (1, 0.92)], out=0.5)

    # He sleeps, and whistles through his teeth.
    t = t_(0.6)
    whistle = np.sin(turn(np.interp(t, (0, 0.12, 0.6), (1350, 1900, 1150)) * (1 + 0.012 * np.sin(2 * np.pi * 11 * t)))) * np.interp(t, (0, 0.08, 0.3, 0.6), (0, 1, 0.7, 0)) + 0.1 * band(rng.standard_normal(len(t)), 900, 3000) * np.interp(t, (0, 0.1, 0.6), (0, 1, 0))
    sound('snore', -12.5, *[stack((of('snore', 1.3, k, 0, 0.1), 1, 0), (even(whistle), 0.16, 1.22 / k)) for k in (1, 1.08)], out=0.1)

    # Somebody gets smaller, and so does his voice. A card is slapped on the table. A stranger likes your picture.
    def smaller(k, long=0.42):
        t = t_(long)
        f = np.exp(np.interp(t / long, (0, 0.08, 1), np.log((1170 * k, 1300 * k, 330 * k)))) * (1 + 0.2 * np.sin(2 * np.pi * 30 * t))
        return sum(np.sin(j * turn(f)) * gain for j, gain in ((1, 1), (2, 0.35), (3, 0.2))) * np.interp(t / long, (0, 0.05, 0.8, 1), (0, 1, 0.7, 0))
    sound('shrink', -12.0, *[stack((even(smaller(k)), 1, 0), (of('whoosh-low', 0.4, 1.8, 0.1, 0.1), 0.4, 0), (of('squeak', 0.13, 2.1 * k), 0.6, 0.4), (of('pop-mouth', 0.1, 1.7 * k), 0.6, 0.4)) for k in (1, 1.12)], out=0.04)
    sound('card', -12.5, *[stack((of('whoosh-fast', 0.1, 1.5, out=0.05), 0.12, 0), (of('slapstick', 0.25, 0.95 * k), 1, 0.05), (of('card', 0.25, k), 0.25, 0.045), (of('knock-table', 0.15, 1.2 * k), 0.3, 0.05)) for k in (1.1, 1, 1.18)], out=0.05)
    sound('like', -15.0, *[stack((of(name, 0.25, k), 1, 0), (of('pop-mouth', 0.12, 1.3 * k), 0.3, 0)) for name, k in (('drip-3', 1.35), ('bubbles-3', 1.7), ('drip-3', 1.7))])

    # The voice in the gun that turns people round. It has all the time in the world and a very small loudspeaker.
    small = lambda x: dense(drive(band(x / np.abs(x).max(), 330, 5200, 3), 1.6), 0.8)
    tail = lambda x: x[:np.flatnonzero(np.abs(x) > 0.02 * np.abs(x).max())[-1] + int(0.05 * SR)]
    for i in range(1, 7):
        sound(f'gps-{i}', -10.5, tail(small(take(f'gps-{i}', 3))))


def brisk(x):
    """Shortens the pauses in what he says."""
    w = int(0.01 * SR)
    e = np.sqrt((x[:len(x) // w * w].reshape(-1, w) ** 2).mean(1))
    quiet = np.r_[0, e < 0.012 * e.max(), 0]
    edges = np.flatnonzero(np.diff(quiet)).reshape(-1, 2) * w
    out = []
    at = 0
    for a, b in edges:
        long = (b - a) / SR
        if long <= 0.35 or a == 0 or b > len(x) - 2 * w:
            continue
        keep = int(min(0.7, 0.35 + 0.35 * (long - 0.35)) * SR / 2)
        # From one end of the pause to the other, softly.
        n = w
        k = np.linspace(0, 1, n)
        out += [x[at:a + keep], x[a + keep:a + keep + n] * (1 - k) + x[b - keep - n:b - keep] * k]
        at = b - keep
    return np.concatenate([*out, x[at:]])


def voice():
    out = {}
    for name, lines in LINES.items():
        path = HERE / f'takes/{name}.ogg'
        if not path.exists():
            print(f'{name}: {len(lines)} lines wait for the recording')
            continue
        x = load(path)
        for id, (a, b) in lines.items():
            y = x[max(0, int((a - 0.025) * SR)):int((b + 0.09) * SR)]
            y = band(brisk(y) if name in SLOW else y, 110, None)
            # Dry and right at your ear. No echo here: with one, nobody could tell who is talking.
            y = y + 0.35 * band(y, 1800, 6500)
            y = dense(y / np.abs(y).max(), 0.7, 0.03)
            out[id] = finish(fade(y, 0.06, 0.004), -9.0 if id in LOW else -7.5)
    return out


# ---------------------------------------------------------------- one file

def opus(x, rate):
    """Packs a sound. Gives back the bytes of the file."""
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libopus', '-b:a', rate, '-map_metadata', '-1', '-fflags', '+bitexact', '-f', 'ogg', '-'], input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout


LAP = 0.1


def lapped(x):
    """What goes round, with the round before and the one after for a tenth of a second: packing smears a little at both ends."""
    n = int(LAP * SR)
    return np.r_[fade(x[-n:][::-1], 0.05)[::-1], x, fade(x[:n], 0.05)]


def write(path, parts, rate):
    """One sound after another with a little silence between, and where each one is. `parts`: (sound, whether it goes round and round)."""
    where = []
    all_ = [np.zeros(int(0.05 * SR))]
    at = len(all_[0])
    for x, round_ in parts:
        where.append([round(at / SR + (LAP if round_ else 0), 4), round(len(x) / SR, 4)])
        if round_:
            x = lapped(x)
        gap = np.zeros(int(0.06 * SR) + (-(at + len(x)) % 48))
        all_ += [x, gap]
        at += len(x) + len(gap)
    path.write_bytes(opus(np.concatenate(all_), rate))
    print(f'{path.name}: {len(parts)} sounds, {at / SR:.1f} s, {path.stat().st_size / 1024:.0f} KB')
    return where


def chain(path, parts, rate):
    """Every sound packed on its own and put one behind the other, so that the game unpacks only the one it needs. Where the bytes of each begin, and how long it is."""
    with ThreadPoolExecutor() as pool:
        packed = list(pool.map(lambda x: opus(x, rate), parts))
    where = []
    at = 0
    for x, p in zip(parts, packed):
        where.append([at, len(p), round(len(x) / SR, 3)])
        at += len(p)
    path.write_bytes(b''.join(packed))
    print(f'{path.name}: {len(parts)} lines, {sum(map(len, parts)) / SR:.1f} s, {at / 1024:.0f} KB')
    return where


def found():
    """Nine sounds that `household` still waits for, made of free recordings. Each one steps aside as soon as its own recording is in `takes`."""
    even = lambda x: x / 10 ** (loud(x) / 20)
    of = lambda name, long=0.8, rate=1.0, start=None, out=0.08: even(free(name, long, start, rate, out))
    def spare(name, *rest, **more):
        if name not in S:
            sound(name, *rest, **more)

    # The Weathercock, and the pig that says thank you.
    spare('cock', -10.5, *[echo(free('rooster', 1.95, 0, k, 0.3), (0.17, 0.14)) for k in (1.05, 1.16, 0.97)], out=0.3)
    pour = even(free('coins-pour', 1.1))
    spare('coin', -12.5, *[stack((of('pig', 0.6, k), 1, 0), (ring([2093, 3140, 5270], 0.07), 0.04, 0.34), (ring([2794, 4186, 6640], 0.2), 0.04, 0.42), (of('coins-floor', 0.9), 0.8, 0.4), (pour, 0.6, 0.44)) for k in (1.25, 1.4, 1.12)], out=0.25)

    # Riveter: an office stapler, slower and with a hammer in it. Its alarm clock is the bell of a front door.
    spare('gun-riveter', -9.0, *[warm(dense(stack((of('stapler', 0.28, 0.8 * k), 1, 0), (of('typewriter-4', 0.2, 0.55 * k), 0.6, 0), (of('hammer-hit', 0.2, 0.7 * k), 0.8, 0), CRACK(crack), (even(tone(0.3, 210, 62, 0.018, 0.06)), 0.9, 0), (of('latch-metal', 0.2, 0.8 * k), 0.35, 0.075), (free('spring-5', 0.3, rate=1.7), 0.12, 0.05)), 0.78)) for k, crack in ((0.8, 0.67), (0.74, 0.5), (0.87, 0.6))])
    spare('alarm', -10.0, *[of('doorbell', 1.3, k) for k in (1.1, 1.26)], out=0.25)

    # Stoker: a flame, a little rocket and hot fat.
    spit = lambda a: even(fade(band(free('frying', 0.9, a), 900, None), 0.3, 0.05))
    spare('gun-stoker', -9.5, *[warm(dense(stack((of('fire-whoosh', 0.95, 0.85 * k, None, 0.4), 1, 0), (of('rocket-launch', 0.8, 1.2 * k, 1.5, 0.4), roar, 0), (spit(a), 0.3, 0.05)), 0.7)) for a, k, roar in ((1, 1, 0.3), (2, 0.88, 0.5))], out=0.25)

    # Breakwater: the horn of a real ship, and a real gull.
    zap = stack((noise(0.22, 7000, 900, 0.05, 0.05), 0.6, 0), (tone(0.25, 2600, 240, 0.05, 0.07, shape='saw'), 0.25, 0))
    spare('gun-breakwater', -7.0, *[echo(warm(stack((of('ship-horn', 1.9, 0.92, a, 0.4), 1, 0.05), (of('impact-slam', 0.6, 0.7), 0.5, 0), CRACK(0.6), (zap, 0.5, 0)), 0.4), (0.3, 0.16)) for a in (0.3, 1.2)], out=0.5)
    gull = lambda k, long=0.95: free('seagull-4', long, None, k)
    spare('gull', -11.0, gull(1), gull(0.9), stack((gull(1.05, 0.85), 1, 0), (gull(0.95, 0.85), 0.8, 0.5)), out=0.12)

    # Hush: an umbrella that opens, and a slide whistle for whoever goes up with it, which is one note of a recorder.
    spare('umbrella', -13.0, *[stack((ring([2900, 4300, 6100], 0.012), 0.4, 0), (of('flag', 0.4, 1.2 * k), 1, 0.03), (noise(0.3, 1100, 260, 0.05, 0.07, attack=0.012), 0.8, 0.05), (free('wing_flap-2', 0.3), 0.4, 0.1)) for k in (1, 1.12)], out=0.1)
    spare('carried', -12.0, *[glide(played('recorder', 72, 3.7), 1.3, path) for path in ([(0, 1), (0.08, 1), (0.8, 4.4), (1, 4.4)], [(0, 0.82), (0.32, 1.9), (0.46, 1.35), (0.94, 3.7), (1, 4)])], out=0.06)


def traffic():
    """What stands about in the valley, and does not like to be shot."""
    even = lambda x: x / 10 ** (loud(x) / 20)
    of = lambda name, long=0.8, rate=1.0, start=None, out=0.08: even(free(name, long, start, rate, out))
    # The alarm of a small car, the beep of a lorry that comes backwards, the bell of a bus, and the chime of an open door.
    sound('motor-horn', -9.0, *[stack((of('car-horn', 0.34, k, None, 0.05), 1, 0), (of('car-horn', 0.34, 1.26 * k, None, 0.05), 0.6, 0.004)) for k in (1.1, 1.09)], out=0.05)
    sound('motor-beep', -10.0, of('truck-reverse', 0.4, 1, 1.88, 0.06), out=0.05)
    sound('motor-bell', -11.5, of('elevator-ding', 1.3, 1.5, None, 0.4), out=0.3)
    sound('motor-chime', -12.0, played('celesta', 93, 0.9, 0.3), out=0.2)
    # Bullets in a car door, in a bonnet, in a wing.
    sound('motor-hit', -10.5, *[stack((of('trunk', 0.3, 1.5 * k), 1, 0), (of(tin, 0.35, 0.9 * k), 0.6, 0.002), (of(steel, 0.3, 1.1 * k), 0.35, 0), (CRACK()[0], 0.3, 0)) for tin, steel, k in (('tin-0', 'step-metal-0', 1), ('tin-1', 'metal-light-0', 1.12), ('tin-1', 'step-metal-0', 0.88), ('tin-2', 'metal-light-4', 1.05))])
    # The radiator boils like a kettle: higher and higher until it is over.
    boils = of('kettle-whistle', 2.65, 1, 3, 0.03)
    up = np.linspace(0.3, 1, len(boils))
    hiss = even(np.resize(free('steam', 1.7, 0.1), len(up)))
    sound('motor-boils', -11.5, stack((boils, 1, 0), (hiss * up, 0.35, 0), (of('drain-gurgle', 1.6, 1.4), 0.2, 0.2)), out=0.03)
    # What goes up comes down again, and whistles as it does.
    sound('motor-falls', -13.5, glide(played('recorder', 72, 3.7), 1.05, [(0, 2.6), (1, 0.7)]), out=0.05)
    # A small car from five metres up. A nut rolls away last.
    blow = lambda k: stack((of('impact-car', 0.5, 0.8 * k), 1, 0), (of('impact-slam', 1, 0.6 * k), 1, 0), (of('smash-1', 1, 0.8 * k), 0.7, 0.01), (of('trunk', 0.5, 0.7 * k), 0.8, 0))
    bits = ((of('shatter', 1.2, 0.9), 0.55, 0.03), (of('crash', 1.6, 1.1), 0.35, 0.02), (of('metal-drop', 0.8), 0.4, 0.42), (of('tin-1', 0.5), 0.3, 0.62), (of('metal-light-4', 0.5), 0.25, 0.8), (of('gear', 0.7, 0.8), 0.25, 0.8), (of('gear', 0.7), 0.15, 1.1))
    sound('motor-lands', -6.5, *[echo(warm(dense(stack((blow(k), 1, 0), (blow(1.2 * k), 0.4, 0.34), *bits), 0.7)), (0.14, 0.2), (0.31, 0.12)) for k in (1, 0.88)], out=0.4)
    # Rubber on the road, with a rim in it.
    sound('motor-tyre', -13.0, *[warm(stack((of('ball-bounce', 0.3, 0.62 * k), 1, 0), (of('drop-sack', 0.25, 0.8 * k), 0.7, 0), (of('brake-drum', 0.5, 0.9 * k), 0.12, 0.004))) for k in (1, 1.1, 0.92)])
    # A post that has stood there for sixty years gives up, and comes down.
    creak = lambda k: of('floor-creak', 0.36 / k, k, 0, 0.12)
    sound('post-creaks', -11.0, stack((of('clang', 0.4, 0.8), 0.35, 0), (creak(0.35), 1, 0.03), (creak(0.4), 1.1, 0.85), (creak(0.47), 1.2, 1.5)), out=0.1)
    pole = lambda k: stack((of('brake-drum', 1.2, 0.5 * k), 0.8, 0), (of('clang', 1.2, 0.7 * k), 0.8, 0), (of('impact-slam', 0.8, 0.75 * k), 0.9, 0))
    sound('post-falls', -7.5, *[echo(warm(stack((pole(k), 1, 0), (pole(1.12 * k), 0.4, 0.3), (pole(1.2 * k), 0.16, 0.52), (of('bulb', 0.5), 0.5, 0.02), (of('glass-heavy-1', 0.6), 0.3, 0.05))), (0.13, 0.18), (0.3, 0.1)) for k in (1, 0.9)], out=0.3)
    # A sunny afternoon, all at once: hot fat, a hundred times a second, and a fly in it.
    arcs = np.concatenate([np.full(int(n * SR), g) for n, g in ((0.07, 1), (0.03, 0.1), (0.1, 0.9), (0.05, 0.05), (0.16, 1), (0.06, 0.1), (0.05, 0.8), (0.09, 0), (0.2, 1), (0.05, 0.1), (0.12, 0.7), (0.1, 0), (0.06, 0.8), (0.11, 0))])
    arcs = uniform_filter1d(arcs, 90)
    saws = np.abs(np.sin(np.pi * 100 * np.arange(len(arcs)) / SR)) ** 5
    fat = even(np.resize(band(free('frying', 1.2, 1), 900, None), len(arcs)) * saws)
    fly = even(drive(np.resize(free('fly', 1.2, 0.4), len(arcs)), 4))
    snaps = ((of('hammer-crack', 0.2, 1.1), 0.7, 0), (of('slapstick', 0.2, 1.2), 0.6, 0.33), (of('popper', 0.3), 0.5, 0.62), (of('bulb', 0.4, 0.8), 0.6, 1.02))
    sound('short-circuit', -8.0, stack((fat * arcs, 1, 0), (fly * arcs, 0.25, 0), *snaps), out=0.1)
    # What they have to say, each out of its own loudspeaker: one in the dashboard, one behind the grille, one over the seats. `tools/audio/machines.py` speaks it.
    tail = lambda x: x[:np.flatnonzero(np.abs(x) > 0.02 * np.abs(x).max())[-1] + int(0.02 * SR)]
    for kind, low, high, hard, ids in (('car', 380, 4600, 1.7, ('1', '2', '3', '4', 'fire', 'after')), ('truck', 300, 3300, 2.6, ('1', '2', 'fire', 'bang', 'after')), ('bus', 260, 4800, 1.5, ('1', '2', 'fire', 'after'))):
        for i in ids:
            x = take(f'{kind}-{i}', 4, out=0.01)
            sound(f'{kind}-{i}', -10.0, tail(dense(drive(band(x / np.abs(x).max(), low, high, 3), hard), 0.8)), out=0.01)


def town():
    """Stillwater: its night train, its bells, its cows, and what they play."""
    even = lambda x: x / 10 ** (loud(x) / 20)
    of = lambda name, long=0.8, rate=1.0, start=None, out=0.08: even(free(name, long, start, rate, out))
    # Wheels over the ends of the rails, two by two, and a great weight behind them.
    pair = stack((of('trunk', 0.2, 0.7), 0.8, 0), (of('step-metal-0', 0.2, 0.7), 0.8, 0), (of('trunk', 0.2, 0.75), 0.7, 0.14), (of('step-metal-1', 0.2, 0.7), 0.7, 0.14))
    roll = stack((of('train-passes', 3, 1, 1.5, 0.05), 1, 0), (of('quake', 3, 0.9, 1, 0.05), 0.3, 0))
    endless('train-rolls', -17.0, stack((roll, 1, 0), *[(pair, 0.45, at) for at in (0.1, 0.72, 1.35, 1.97)])[:int(2.9 * SR)], 0.4)
    # Iron on iron, slower and slower, a jolt through all the wagons, and the air goes out of the brakes.
    scream = band(of('tyres', 2.5, 0.8, None, 0.7), 1500, None)
    jolts = [(of('trunk', 0.4, 0.6 + 0.05 * i), 0.7 - 0.1 * i, 2.2 + 0.13 * i) for i in range(5)]
    sound('train-brakes', -10.0, echo(stack((of('subway', 2.6, 1, 0.8, 0.6), 0.9, 0), (even(scream), 0.3, 0.1), *jolts, (of('steam', 1.3, 0.8), 0.7, 2.5)), (0.2, 0.18), (0.45, 0.1)), out=0.6)
    # A little hammer between two bells.
    strokes = [(of('desk-bell', 1.1, k), 1, 0.34 * i) for i, k in enumerate((0.8, 0.71) * 5)]
    endless('level-crossing', -15.0, stack(*strokes)[int(0.68 * SR):int((0.68 + 4 * 0.34 + 0.05) * SR)], 0.05)
    sound('cow', -9.5, *[warm(free('cow', 3, 0, k, 0.2)) for k in (1, 1.06, 1.14)], out=0.2)
    sound('church-bell', -8.0, echo(warm(stack((of('tubular-bell', 4.4, 0.8, None, 2), 1, 0), (of('anvil', 0.6, 0.5), 0.12, 0))), (0.35, 0.22), (0.8, 0.12)), out=1.6)
    # Stone on cobbles, a little out of round, and what a ton of cheese does to whoever does not step aside.
    knocks = [(of(f'step-concrete-{i % 5}', 0.18, 0.5 + 0.03 * (i % 4)), 0.2 + 0.1 * (i % 3), 0.105 * i) for i in range(20)]
    turns = [(of('drop-sack', 0.4, 0.5), 1.1, at) for at in (0.05, 1.0)]
    endless('wheel-rolls', -15.0, stack((of('quake', 2.2, 1, 1, 0.05), 1, 0), (of('skateboard', 2.2, 0.8, 2.9, 0.05), 0.4, 0), *knocks, *turns)[:int(2.15 * SR)], 0.25)
    wet = lambda name, k: of(name, 0.7, k)
    sound('squash', -7.5, *[warm(dense(stack((wet('splash-plunge', 0.6 * k), 1, 0), (wet('squish-2', 0.55 * k), 1, 0.01), (wet('squish-4', 0.5 * k), 0.9, 0.09), (of('drop-sack', 0.4, 0.5 * k), 1, 0), (wet('squish-5', 0.6 * k), 0.6, 0.27), (of('water-plop', 0.9, 0.8 * k), 0.5, 0.42)), 0.7)) for k in (1, 1.15)], out=0.2)
    polka()


def polka():
    """Eight bars for a wheezy accordion, a tuba and a cow. A sixteenth takes an eighth of a second."""
    even = lambda x: x / 10 ** (loud(x) / 20)
    six = 0.125
    long = 8 * 8 * six
    y = np.zeros(int((long + 0.6) * SR))

    def put(x, gain, at):
        i = int(at * SR)
        y[i:i + len(x)] += gain * x[:len(y) - i]

    # Whoever plays it squeezes: every note begins a little too low, and there is air between the notes.
    def squeeze(key, n, k=1.0):
        x = even(played('accordion', key, 0.5, 0.04))
        x = x[:int((n * six - 0.012) * SR)]
        t = np.arange(len(x)) / SR
        bent = np.interp(np.cumsum(k * (1 - 0.035 * np.exp(-t / 0.03)) + 0.006 * np.sin(2 * np.pi * 5.6 * t)), np.arange(len(x)), x, right=0)
        return fade(bent, 0.03, 0.006)

    tune = ((67, 1), (69, 1), (71, 1), (72, 1), (76, 2), (74, 1), (72, 1)), ((79, 1), (77, 1), (76, 2), (72, 2), (None, 2)), \
           ((77, 2), (74, 1), (73, 1), (74, 2), (69, 2)), ((71, 1), (72, 1), (74, 2), (67, 2), (None, 2)), \
           ((67, 1), (69, 1), (71, 1), (74, 1), (77, 2), (76, 1), (74, 1)), ((79, 2), (77, 1), (76, 1), (74, 2), (71, 2)), \
           ((72, 1), (71, 1), (72, 1), (74, 1), (76, 1), (74, 1), (76, 1), (77, 1)), ((79, 2), (71, 2), (72, 2), (None, 2))
    for i, bar in enumerate(tune):
        at = i * 8
        for key, n in bar:
            if key:
                put(squeeze(key, n), 0.9 if n > 1 else 0.75, at * six + 0.004 * (at % 3))
            at += n
    home, away = (48, 43, (64, 67, 72)), (50, 43, (65, 67, 71))
    for i, (low, other, chord) in enumerate((home, home, away, away, away, away, home, home)):
        for beat, root in enumerate((low, other)):
            at = (i * 8 + beat * 4) * six
            put(even(played('tuba', root, 0.34, 0.06)), 0.95, at)
            put(played('drums', 36, 0.3), 0.35, at)
            for key in chord:
                put(squeeze(key, 1.3), 0.3, at + 2 * six)
            put(played('drums', 38, 0.12, 0.08), 0.12, at + 2 * six)
            put(even(free('cowbell', 0.2, None, 1.1 if beat else 0.95)), 0.13, at + (3 if beat else 2) * six)
    # She comes in two sixteenths before the end, as rehearsed.
    put(even(free('cow', 0.62, 1.75, 1.05, 0.2)), 0.75, long - 2.4 * six)
    n = int(long * SR)
    y[:len(y) - n] += y[n:]
    endless('polka', -15.5, warm(y[:n], 0.6), 0)


def lips(long, path, seed, restless=0.1, uneven=0.4, breath=0.6, throat=((650, 3.0), (1500, 2.2), (2900, 1.0))):
    """Rubber, or lips, that air has to push open: every opening is a little burst, and no two of them are the same.
    `path`: (second, openings a second). `restless`: how much that wavers. `throat`: what rings along, as (pitch, gain)."""
    r = np.random.default_rng(seed)
    t = t_(long)
    waver = gaussian_filter1d(r.standard_normal(len(t)), 0.012 * SR)
    pace = np.exp(np.interp(t, [a for a, _ in path], [np.log(f) for _, f in path]) + restless * waver / waver.std())
    turns = np.cumsum(pace) / SR
    n = turns.astype(int)
    strong = np.clip(1 + uneven * r.standard_normal(n.max() + 1), 0.15, 2)[n]
    wide = np.clip(0.42 + 0.12 * r.standard_normal(n.max() + 1), 0.2, 0.75)[n]
    # They open slowly and shut with a snap.
    k = (turns - n) / wide
    gap = np.where(k < 1, np.sin(np.pi * np.clip(k, 0, 1) ** 1.7), 0) * strong
    snap = np.diff(gap, prepend=0)
    air = np.resize(free('steam', 1.6, 0.2), len(t))
    y = 0.55 * snap / np.abs(snap).max() + breath * band(air / np.abs(air).max(), 500, 7000) * gap
    return 0.25 * y + sum(g * band(y, 0.8 * f, 1.25 * f, 1) for f, g in throat)


def balloons():
    """A head that fills with air, the air that leaves it again, and something to count."""
    even = lambda x: x / 10 ** (loud(x) / 20)
    toy = free('squeak', 0.6, 0)
    # A toy's own squeak, laid end to end, so that it lasts, and at a changing speed.
    piece = toy[int(0.255 * SR):int(0.345 * SR)]
    m = int(0.012 * SR)
    seam = np.linspace(0, np.pi / 2, m)
    held = piece
    while len(held) < 2 * SR:
        held = np.concatenate([held[:-m], held[-m:] * np.cos(seam) + piece[:m] * np.sin(seam), piece[m:]])
    slide = lambda x, speed: np.interp(np.cumsum(speed), np.arange(len(x)), x, right=0)
    way = lambda long, *path: np.exp(np.interp(t_(long), [a for a, _ in path], [np.log(v) for _, v in path]))

    # Air goes in, the rubber groans higher and higher, and squeals when there is no more room.
    long = 0.47
    t = t_(long)
    u = t / long
    air = np.resize(even(free('steam', 1.6, 0.2)), len(t))
    blow = even(band(air, 220, 900)) * (1 - u) + even(band(air, 900, 3200)) * np.sin(np.pi * np.clip(1.15 * u, 0, 1)) + 0.7 * even(band(air, 3200, 9000)) * u ** 1.5
    skin = lips(long, ((0, 85), (0.12, 130), (0.3, 330), (long, 620)), 7, 0.03, 0.2, 0.15, ((500, 2.5), (1100, 2.4), (2300, 1.0)))
    k = np.linspace(0, 1, int(0.17 * SR))
    squeal = fade(slide(even(toy[int(0.2 * SR):int(0.42 * SR)]), 1.35 * (0.86 + 0.5 * k ** 1.4)), 0.02, 0.006)
    sound('inflate', -18.0, stack((blow * np.interp(t, (0, 0.02, 0.26, 0.36, long), (0, 1, 0.9, 0.35, 0)), 0.32, 0), (even(skin * np.interp(t, (0, 0.03, 0.3, 0.35, long), (0, 0.7, 1, 0.6, 0))), 1, 0), (squeal, 1, long - 0.17)), out=0.02)

    # Out it goes, round the room, lower and lower, and then there is not enough left for a tune.
    def flutter(seed, restless, uneven, breath, squeak):
        long = 1.3
        t = t_(long)
        path = ((0, 336), (0.07, 420), (0.2, 258), (0.34, 384), (0.5, 198), (0.62, 282), (0.76, 138), (0.9, 90), (1.05, 49), (1.18, 31), (long, 30))
        fades = np.interp(t / long, (0, 0.02, 0.45, 0.75, 0.93, 1), (0, 1, 0.9, 0.8, 0.55, 0))
        hiss = band(np.resize(even(free('steam', 1.6, 0.2)), len(t)), 1500, 8000) * np.interp(t / long, (0, 0.6, 0.9), (1, 0.6, 0))
        whine = slide(even(held), way(0.34, (0, 1.5), (0.06, 1.75), (0.2, 1.1), (0.34, 1.35))) * np.minimum(1, t_(0.34) / 0.01) * np.minimum(1, (0.34 - t_(0.34)) / 0.3)
        return stack((even(dense(even(lips(long, path, seed, restless, uneven, breath)) * fades, 0.7, 0.02)), 1, 0), (hiss * fades, 0.1, 0), (whine, squeak, 0))
    sound('pfft', -14.0, flutter(38, 0.08, 0.5, 0.58, 0.3), flutter(30, 0.13, 0.55, 0.64, 0.5))

    # Over the fence. They have done this before.
    sound('baa', -19.0, *[fade(band(free(name, long / rate, at, rate), 240, 4200), 0.16, 0.012) for name, at, long, rate in (('sheep-2', 0.24, 0.6, 1), ('sheep-1', 0.1, 0.66, 1.06), ('sheep', 0.09, 0.61, 0.96))], out=0.16)


# ---------------------------------------------------------------- the cinema

def score(notes, long, wrap=True):
    """Notes as (instrument, key, second, seconds, gain). What still rings at the end goes on at the beginning."""
    y = np.zeros(int((long + 3) * SR))
    for instrument, key, at, held, gain in notes:
        x = fade(played(instrument, key, held), min(0.16, 0.4 * held), 0.002)
        x = gain * x / 10 ** (loud(x) / 20)
        i = int(at * SR)
        y[i:i + len(x)] += x[:len(y) - i]
    n = int(long * SR)
    if wrap:
        y[:len(y) - n] += y[n:]
    return y[:n]


def worn(x, path):
    """The same music from a machine that does not turn evenly. `path`: (second, how fast), the same at both ends."""
    t = np.arange(len(x)) / SR
    pace = np.interp(t, [a for a, _ in path], [k for _, k in path])
    at = np.cumsum(pace)
    # As long as before, or it would not fit its pictures.
    return np.interp(at * (len(x) - 1) / at[-1], np.arange(len(x)), x)


def love():
    """Sixteen bars of waltz for two people on a balcony, on a piano that nobody has tuned since. In bar 12 there is a wrong note, every time."""
    q = 0.585
    tune = ((81, 2), (79, 1)), ((77, 2), (72, 1)), ((74, 2), (76, 1)), ((79, 3),), ((82, 2), (81, 1)), ((79, 2), (74, 1)), ((81, 3),), ((79, 1), (78, 1), (79, 1)), \
           ((81, 2), (79, 1)), ((85, 2), (81, 1)), ((86, 3),), ((84, 1), (82, 1), (81, 1)), ((82, 2), (79, 1)), ((85, 2), (82, 1)), ((81, 1), (77, 1), (79, 1)), ((77, 2), (72, 1))
    f, gm, c7, a7, dm, d7, bbm = (41, (57, 60, 65)), (43, (55, 58, 62)), (36, (55, 58, 64)), (45, (55, 61, 64)), (38, (53, 57, 62)), (38, (54, 57, 60)), (34, (55, 61, 65))
    left = f, f, gm, c7, gm, c7, f, c7, f, a7, dm, d7, gm, bbm, (36, (57, 60, 65)), f
    notes = []
    for i, (bar, (low, chord)) in enumerate(zip(tune, left)):
        # He takes his time where it gets sad.
        late = 0.05 if i in (9, 13) else 0
        at = i * 3 * q
        notes.append(('tired-piano', low, at, 1.3, 0.62))
        for beat in (1, 2):
            for k, key in enumerate(chord):
                notes.append(('tired-piano', key, at + beat * q + 0.012 * k, 0.42, 0.24))
        t = at + late
        for key, n in bar:
            if key == 86:
                # Up there two fingers tremble.
                for k in range(11):
                    notes.append(('tired-piano', (86, 81)[k % 2], t + k * 3 * q / 11, 0.24, 0.62 - 0.02 * k))
            else:
                if i == 11 and key == 82:
                    notes.append(('tired-piano', 84 + 1, t, 0.11, 0.7))
                    t += 0.13
                notes.append(('tired-piano', key, t, min(1.5, n * q + 0.1), 0.9 if n > 1 else 0.74))
                if n == 3 and i != 10:
                    # What the right hand does while it waits.
                    notes += [('tired-piano', k, t + (1.5 + 0.5 * j) * q, 0.4, 0.3) for j, k in enumerate((72, 76, 79) if i == 3 else (72, 77, 81))]
            t = at + sum(m for _, m in bar[:bar.index((key, n)) + 1]) * q
    return score(notes, 48 * q)


def horror():
    """An organ, a saw that somebody bends, and a monster that is a giant magnet: whatever is made of metal flies to it."""
    r = np.random.default_rng(31)
    long = 16.0
    chords = (38, 50, 53, 57, 62), (37, 50, 53, 57, 62), (36, 50, 54, 57, 62), (35, 50, 53, 56, 62), (34, 50, 53, 58, 62), (33, 49, 52, 57, 61)
    notes = [('organ', key, 2 * i, 2.02, 0.75 if key < 40 else 0.34) for i, c in enumerate(chords) for key in c]
    # Dun, dun, duuun.
    for at, held in ((12.0, 0.34), (12.5, 0.34), (13.0, 1.7)):
        notes += [('organ', key, at, held, g) for key, g in ((38, 0.9), (50, 0.5), (56, 0.5), (59, 0.5), (65, 0.6), (68, 0.5))]
    y = score(notes, long)
    t = t_(long)
    up = lambda k: 440 * 2 ** ((k - 69) / 12)
    way = (0, 81), (1.4, 81), (1.8, 80), (2.3, 80), (2.6, 81), (3.6, 81), (4.3, 86), (5.7, 86), (6.6, 83), (7.6, 83), (8.0, 82), (9.2, 82), (9.7, 77), (10.6, 76), (11.2, 85), (11.95, 85), (14.6, 69), (15.7, 88), (16, 81)
    f = np.interp(t, [a for a, _ in way], [np.log(up(k)) for _, k in way])
    f = np.exp(gaussian_filter1d(f, 0.05 * SR, mode='nearest'))
    shake = np.interp(t, (0, 1.4, 4.4, 5.7, 11.2, 11.9, 14.6, 16), (0.012, 0.024, 0.01, 0.03, 0.02, 0.034, 0.012, 0.03))
    turns = 2 * np.pi * np.cumsum(f * (1 + shake * np.sin(2 * np.pi * np.cumsum(5.4 + 0.6 * np.sin(0.7 * t)) / SR))) / SR
    bow = band(r.standard_normal(len(t)), 1500, 5000) * 0.03
    saw = (np.sin(turns) + 0.16 * np.sin(2 * turns) + 0.05 * np.sin(3 * turns) + bow) * np.interp(t, (0, 0.2, 11.8, 12.0, 14.5, 14.8, 15.8, 16), (0.75, 1, 1, 0, 0, 1, 0.9, 0.75))
    y = y / 10 ** (loud(y) / 20) + 0.5 * saw / 10 ** (loud(saw) / 20)
    for name, at, rate, gain in (('can-drop', 12.02, 1.2, 0.5), ('saucepan-hit', 12.53, 0.9, 0.6), ('hit-metal', 13.03, 0.8, 0.7), ('can-drop', 13.3, 1.4, 0.4), ('saucepan-hit', 13.47, 1.3, 0.4), ('tin-1', 13.6, 1.1, 0.4), ('can-drop', 13.75, 0.9, 0.35)):
        x = free(name, 0.9, None, rate)
        i = int(at * SR)
        y[i:i + len(x)] += gain * x / 10 ** (loud(x) / 20)
    return y


def slides():
    """The mayor on holiday: eight slow bars. The machine that plays them runs down, and every fourth second a new picture wakes it up."""
    q = 2 / 3
    tune = ((74, 2), (71, 1)), ((76, 2), (74, 1)), ((72, 2), (69, 1)), ((71, 3),), ((69, 2), (72, 1)), ((71, 2), (67, 1)), ((69, 1), (66, 1), (69, 1)), ((67, 3),)
    g, c, am, d7, em = (43, (59, 62, 67)), (48, (60, 64, 67)), (45, (60, 64, 69)), (50, (60, 62, 66)), (40, (59, 64, 67))
    notes = []
    for i, (bar, (low, chord)) in enumerate(zip(tune, (g, c, am, g, d7, em, d7, g))):
        at = i * 3 * q
        notes.append(('double-bass', low, at + 0.02, 0.8, 0.7))
        # The third beat comes when it comes.
        for beat, late in ((1, 0.02), (2, 0.07)):
            notes += [('ukulele', key, at + beat * q + late + 0.022 * k, 0.5, 0.26) for k, key in enumerate(chord)]
        t = at
        for key, n in bar:
            notes.append(('vibraphone', key, t + 0.03, min(1.9, n * q + 0.35), 0.8))
            t += n * q
    y = worn(score(notes, 24 * q), [p for k in range(4) for p in ((4 * k + 0.12, 1.012), (4 * k + 2.4, 1.0), (4 * k + 3.96, 0.955))] + [(16, 1.012)])
    clack = stack((free('shutter-film', 0.33, 0, 0.8), 1, 0), (free('switch', 0.2, None, 0.7), 0.7, 0.05), (free('latch-metal', 0.3, None, 0.8), 0.6, 0.16))
    for k in range(4):
        i = int(4 * k * SR)
        x = clack / 10 ** (loud(clack) / 20)
        y[i:i + len(x)] += 0.75 * x[:len(y) - i]
    # Somebody has seen them before.
    x = free('yawn-person', 2.4, None, 1.1, 0.4)
    i = int(13.1 * SR)
    y[i:i + len(x)] += 0.35 * x / 10 ** (loud(x) / 20)
    return y


def machine(r, f, long, path, kind, throat):
    """The voice of one small machine: f = how high, `path` = (part of its time, how much higher), `throat` = (part of its time, low and high pitch of the vowel)."""
    t = t_(long)
    k = t / long
    high = np.exp(np.interp(k, [a for a, _ in path], [np.log(v) for _, v in path])) * f
    if kind == 'whistle':
        turns = np.cumsum(high * (1 + 0.012 * np.sin(2 * np.pi * r.uniform(6, 9) * t))) / SR
        y = np.sin(2 * np.pi * turns) + 0.12 * np.sin(4 * np.pi * turns)
    else:
        # In steps, like everything a cheap chip does.
        high = np.exp(np.round(np.log(high) * 24) / 24)
        turns = np.cumsum(high) / SR
        y = np.tanh(6 * np.sin(2 * np.pi * turns)) * (0.8 + 0.2 * np.sign(np.sin(2 * np.pi * r.uniform(28, 44) * t)))
        steps = 6
        out = np.zeros(len(t))
        for j in range(steps):
            # The mouth moves from one vowel to the next.
            here = np.clip(1 - np.abs(k * (steps - 1) - j), 0, 1)
            low, over = (np.interp(j / (steps - 1), [a for a, *_ in throat], [v[n] for v in throat]) for n in (1, 2))
            out += here * (band(y, 0.8 * low, 1.25 * low) + 0.55 * band(y, 0.85 * over, 1.18 * over))
        y = out + 0.05 * y
    y = fade(y, 0.3 * long, 0.04)
    return y / 10 ** (loud(y) / 20)


def cinema():
    """A machine full of film, what it plays, and who watches."""
    even = lambda x: x / 10 ** (loud(x) / 20)
    r = np.random.default_rng(53)

    # Sixteen pictures a second, each pulled down by a claw, and the shutter that hides that.
    n = 48
    long = n / 16
    y = np.zeros(int((long + 0.3) * SR))
    grains = [free('shutter-quick', 0.05, 0.0, 1.5), free('tick-metal', 0.04, None, 1.2), free('shutter-film', 0.05, 0.0, 1.4), free('tick-metal', 0.05, None, 0.9), free('switch', 0.05, None, 1.6)]
    for k in range(n):
        at = k / 16 + r.uniform(-0.0015, 0.0015)
        for part, late, gain in ((grains[k % 3], 0, 1.0 if k % 4 else 1.35), (grains[3 + k % 2], 0.026, 0.5)):
            x = gain * r.uniform(0.8, 1.15) * part
            i = max(0, int((at + late) * SR))
            y[i:i + len(x)] += x
    i = int(long * SR)
    y[:len(y) - i] += y[i:]
    hum = np.resize(free('washing_machine-spin', 3.0, 1.5, 1.6), i + int(0.3 * SR))
    m = int(0.3 * SR)
    hum[:m] = hum[:m] * np.sin(np.linspace(0, np.pi / 2, m)) + hum[i:i + m] * np.cos(np.linspace(0, np.pi / 2, m))
    endless('projector', -23, warm(even(band(y[:i], 300, 9000)) + 0.16 * even(band(hum[:i], 120, 2500)), 0.8), 0)

    # An old print: thin, and a little worn.
    old = lambda x: band(x, 190, 6200)
    endless('film-love', -19, warm(old(worn(love(), [(0, 1.004), (5, 0.997), (11, 1.004), (17, 0.996), (24, 1.004), (28.08, 1.004)])), 0.5), 0)
    endless('film-horror', -17, warm(old(horror()), 0.6), 0)
    endless('film-slides', -20, warm(old(slides()), 0.5), 0)

    # Corn in a kettle: no two of them alike, and all of them in the same pot, which rings after each for a tenth of a second.
    long = 4.0
    y = np.zeros(int((long + 0.5) * SR))
    corn = [free(name, 0.05, None) for name in ('bubblewrap-pop', 'popper', 'pop-soft')]

    def popping(y, times, loudness):
        for at, gain in zip(times, loudness):
            x = band(resample_poly(corn[r.integers(len(corn))], 100, int(100 * r.uniform(0.7, 1.6))), 350, None)
            i = int(at * SR)
            x = gain * (x / np.abs(x).max())[:len(y) - i]
            y[i:i + len(x)] += x

    ringing = sum(np.exp(-t_(0.16) * d) * np.sin(2 * np.pi * f * t_(0.16)) for f, d in ((880, 60), (1340, 45), (2190, 35), (3260, 30)))

    def pot(y):
        z = fftconvolve(y, ringing)[:len(y)]
        return y + 0.5 * z * np.sqrt((y ** 2).mean() / (z ** 2).mean())

    popping(y, np.sort(r.uniform(0, long, 88)), r.uniform(0.08, 1, 88) ** 1.8)
    y = pot(y)
    i = int(long * SR)
    y[:len(y) - i] += y[i:]
    oil = np.resize(free('pan-sizzle', 4.0, 0.0), i + m)
    oil[:m] = oil[:m] * np.sin(np.linspace(0, np.pi / 2, m)) + oil[i:i + m] * np.cos(np.linspace(0, np.pi / 2, m))
    endless('popcorn', -23, even(y[:i]) + 0.45 * even(oil[:i]), 0)

    # The strip rips. The reel does not know that yet, and goes on slapping it round.
    flap = np.cumsum(np.interp(np.linspace(0, 1, 26), (0, 0.35, 1), (0.062, 0.07, 0.19)))
    y = [(even(free('paper-rip', 0.34, None, 1.3)), 1.0, 0)]
    for k, at in enumerate(flap):
        y.append((even(fade(free('flick-paper', 0.1, None, r.uniform(0.9, 1.2)), 0.05, 0.008)), 0.9 * (1 - 0.7 * k / 26) * r.uniform(0.8, 1.1), 0.3 + at))
        y.append((even(free('tick-metal', 0.04, None, r.uniform(0.8, 1.1))), 0.12 * (1 - 0.7 * k / 26), 0.325 + at))
    sound('film-tears', -14, stack(*y), out=0.05)

    # Ten small machines: some whistle, some buzz, and one of them has a loose contact.
    seats = [('whistle', 880), ('whistle', 1174), ('whistle', 1480), ('buzz', 196), ('buzz', 247), ('buzz', 294), ('buzz', 330), ('buzz', 392), ('buzz', 147), ('buzz', 494)]

    def all_of(path, throat, long, spread, wild=0.06, whistles=0.4):
        out = []
        for k, (kind, f) in enumerate(seats):
            bent = [(a, v * r.uniform(1 - wild, 1 + wild)) for a, v in path]
            x = machine(r, f * r.uniform(0.97, 1.03), long * r.uniform(0.8, 1.15), bent, kind, throat)
            if k == 9:
                x = x * (np.sin(2 * np.pi * 11 * t_(len(x) / SR + 1)[:len(x)]) > -0.55)
            out.append((x, (whistles if kind == 'whistle' else 0.75) * r.uniform(0.8, 1.1), r.uniform(0, spread)))
        return out

    clank = [('tin-0', 1.3), ('can-drop', 1.5), ('saucepan-hit', 1.4), ('tin-1', 1.1), ('hit-metal', 1.7), ('tick-metal', 0.8), ('tin-2', 1.2), ('saucepan-hit', 1.9)]
    sound('crowd-aww', -17, *[stack(*all_of(((0, 0.94), (0.22, 1.12), (0.5, 1.0), (1, 0.7)), ((0, 780, 1250), (0.45, 720, 1100), (1, 330, 720)), 1.35, 0.3)) for _ in range(2)], out=0.15)
    stamps = [(even(free(name, 0.25, None, 0.7 * rate)), 0.5, 0.25 + 0.42 * j + r.uniform(0, 0.05)) for j in range(4) for name, rate in clank[:3]]
    sound('crowd-boo', -15, stack(*all_of(((0, 0.75), (0.15, 0.8), (0.7, 0.74), (1, 0.55)), ((0, 300, 720), (1, 290, 640)), 1.7, 0.22, whistles=0.14), *stamps), out=0.15)
    run = [(even(free('tick-metal', 0.05, None, r.uniform(0.9, 1.7))), 0.5 * (1 - 0.8 * a / 1.6), 1.0 + a) for a in np.sort(r.uniform(0, 1.6, 64))]
    sound('crowd-scream', -13, stack(*all_of(((0, 1.0), (0.12, 2.1), (0.3, 1.8), (0.45, 2.5), (0.62, 2.0), (0.8, 2.7), (1, 1.6)), ((0, 700, 1900), (0.4, 850, 2300), (1, 600, 2000)), 1.25, 0.35, wild=0.16), *run), out=0.2)
    hands = []
    for k, (name, rate) in enumerate(clank + clank[1:3]):
        at, pace = r.uniform(0, 0.25), r.uniform(0.14, 0.2)
        while at < r.uniform(1.9, 2.7):
            hands.append((even(free(name, 0.12, None, rate * r.uniform(0.96, 1.04), 0.06)), r.uniform(0.6, 1) * min(1, 0.4 + 2 * at), at))
            at += pace * r.uniform(0.9, 1.12)
    glad = machine(r, 1175, 0.55, ((0, 0.9), (0.3, 1.5), (0.6, 1.0), (1, 1.7)), 'whistle', ())
    sound('crowd-claps', -15, stack(*hands, (glad, 0.8, 0.7), (machine(r, 330, 0.3, ((0, 1), (1, 1.5)), 'buzz', ((0, 700, 1800), (1, 900, 2200))), 0.6, 1.5)), out=0.25)

    # First it hums, then the lid goes, and then there is popcorn everywhere.
    y = np.zeros(int(2.3 * SR))
    late = 0.42 + np.sort(r.exponential(0.32, 95))
    popping(y, late[late < 2.1], r.uniform(0.4, 1, 95))
    lid = free('pot_lid-set', 1.1, None, 0.85)
    sound('popcorn-bursts', -12, stack((even(glide(free('kettle-whistle', 1.0, 0.8), 0.45, ((0, 0.8), (0.45, 1.5)))) * np.linspace(0.2, 1, int(0.45 * SR))[:int(0.45 * SR)], 0.4, 0),
                                       (even(free('impact-slam', 0.7)), 1.1, 0.42), (even(free('hit-metal', 0.8, None, 0.7)), 0.8, 0.42), (even(pot(y)), 0.9, 0), (even(lid), 0.75, 1.05)), out=0.2)


def letters():
    """A bill is torn in two, across all its creases."""
    even = lambda x: x / 10 ** (loud(x) / 20)
    sound('rip', -14, *[stack((even(free('paper-rip', 0.5, 0.1, k)), 1, 0), (even(free('paper-ball', 0.62, a, k)), 0.7, 0.02)) for k, a in ((1, 0.02), (1.12, 0.45), (1.06, 0.25))], out=0.08)


def dogs():
    """Whoever lives in the basket by the hearth. How large they are is up to the game: it plays all of this faster or slower."""
    even = lambda x: x / 10 ** (loud(x) / 20)
    of = lambda name, long=0.8, rate=1.0, start=None, out=0.06: even(free(name, long, start, rate, out))
    sound('bark', -9.0, *[warm(of('dog-bark', 0.5, k)) for k in (1, 1.06, 0.94)], out=0.08)
    sound('yap', -11.0, of('dog-small', 0.3, 1, 0), of('dog-small', 0.32, 1, 0.28), of('dog-small', 0.3, 1.1, 0), out=0.05)
    sound('pant', -21.0, of('breath-pant', 2.6, 1, 0.0, 0.3), of('breath-pant', 2.5, 1.05, 2.9, 0.3), out=0.3)
    sound('whimper', -18.0, of('puppy-whimper', 0.45, 1), of('puppy-whimper', 0.45, 0.88), out=0.12)
    sound('howl', -13.0, echo(of('wolf-howl', 3.6, 1.12, None, 0.8), (0.31, 0.16)), out=0.8)
    # The ball is one of those.
    sound('squeaky', -15.0, of('toy-squeak', 0.3, 1.1, 0.12), of('toy-squeak', 0.35, 0.95), of('toy-squeak', 0.3, 1.25, 0.1), out=0.05)


def main():
    for f in (guns, rewards, bangs, machines, lifts, defeat, household, everyday, hall, furniture, storm, lounge, gadgets, disco, leftovers, ruins, rotor, ownguns, found, traffic, town, balloons, cinema, letters, dogs):
        f()
    OUT.mkdir(parents=True, exist_ok=True)
    near = {k: vs for k, vs in S.items() if k not in ROUNDS}
    it = iter(write(OUT / 'sounds.ogg', [(v, k in ENDLESS) for k, vs in near.items() for v in vs], '40k'))
    clips = {k: [next(it) for _ in vs] for k, vs in near.items()}
    rounds = {k: S[k][0] for k in ROUNDS}
    packed = chain(OUT / 'rounds.ogg', [lapped(x) for x in rounds.values()], '40k')
    rounds = {k: [at, n, round(len(x) / SR, 4)] for (k, x), (at, n, _) in zip(rounds.items(), packed)}
    lines = voice()
    said = dict(zip(lines, chain(OUT / 'voice.ogg', list(lines.values()), '24k')))
    (OUT / 'sounds.json').write_text(json.dumps({'clips': clips, 'rounds': rounds, 'lines': said}, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    main()
