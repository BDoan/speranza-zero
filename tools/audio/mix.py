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

import numpy as np
from scipy.ndimage import minimum_filter1d, uniform_filter1d
from scipy.signal import butter, lfilter, resample_poly, sosfilt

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
    """A recording from where it begins to sound, played faster or slower, no longer than `long` seconds."""
    x = load(HERE / 'takes' / f'{name}.ogg')
    return cut(x, long, start, rate, out)


def free(name, long=9.0, start=None, rate=1.0, out=0.08):
    return cut(load(next((HERE / 'free').glob(f'{name}.*'))), long, start, rate, out)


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


def sound(name, want, *versions, out=0.06):
    S[name] = [finish(v, want, out) for v in versions]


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


def defeat():
    # The record stops.
    sound('backspin', -11.0, free('backspin', 1.06, 0.05))
    # Wah, wah, wah, waaah.
    def note(name, rate, long, wobble=0.0):
        x = free(name, 3.0, 0.02, rate)
        t = t_(long)
        x = np.interp(np.cumsum(1 + wobble * np.minimum(1, t / 0.25) * np.sin(2 * np.pi * 5.6 * t) - 0.05 * np.exp(-t / 0.03)), np.arange(len(x)), x)
        # A plunger mute opens and closes.
        n = 128
        y = np.empty_like(x)
        zi = np.zeros(2)
        for i in range(0, len(x), n):
            s = i / SR
            f = 420 + 1500 * np.exp(-((s - 0.13) / 0.11) ** 2) + (700 * (0.5 + 0.5 * np.sin(2 * np.pi * 5.6 * s)) if wobble else 0)
            b, a = butter(2, f, fs=SR)
            y[i:i + n], zi = lfilter(b, a, x[i:i + n], zi=zi)
        return fade(y / np.abs(y).max(), 0.09 if not wobble else 0.4, 0.012)
    sad = stack((note('trombone-ds', 293.7 / 310.6, 0.4), 1, 0), (note('trombone-cs', 277.2 / 277.4, 0.4), 1, 0.46), (note('trombone-c', 261.6 / 260.9, 0.4), 1, 0.92), (note('trombone-c', 246.9 / 260.9, 1.7, 0.012), 1, 1.38))
    sound('lose', -11.0, echo(sad, (0.11, 0.2), (0.23, 0.13), dark=2200), out=0.3)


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
    }
}
# He is talking to himself here.
LOW = {'happened', 'subtle', *LINES['jokes-d'], *LINES['jokes-k']}


def voice():
    out = {}
    for name, lines in LINES.items():
        x = load(HERE / f'takes/{name}.ogg')
        for id, (a, b) in lines.items():
            y = x[max(0, int((a - 0.025) * SR)):int((b + 0.09) * SR)]
            y = band(y, 110, None)
            # Dry and right at your ear. No echo here: with one, nobody could tell who is talking.
            y = y + 0.35 * band(y, 1800, 6500)
            y = dense(y / np.abs(y).max(), 0.7, 0.03)
            out[id] = finish(fade(y, 0.06, 0.004), -9.0 if id in LOW else -7.5)
    return out


# ---------------------------------------------------------------- one file

def opus(x, rate):
    """Packs a sound. Gives back the bytes of the file."""
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libopus', '-b:a', rate, '-map_metadata', '-1', '-fflags', '+bitexact', '-f', 'ogg', '-'], input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout


def write(path, parts, rate):
    """One sound after another with a little silence between, and where each one is."""
    where = []
    all_ = [np.zeros(int(0.05 * SR))]
    at = len(all_[0])
    for x in parts:
        where.append([round(at / SR, 4), round(len(x) / SR, 4)])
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


def main():
    for f in (guns, rewards, bangs, machines, lifts, defeat):
        f()
    OUT.mkdir(parents=True, exist_ok=True)
    places = write(OUT / 'sounds.ogg', [v for vs in S.values() for v in vs], '40k')
    it = iter(places)
    clips = {k: [next(it) for _ in vs] for k, vs in S.items()}
    lines = voice()
    said = dict(zip(lines, chain(OUT / 'voice.ogg', list(lines.values()), '24k')))
    (OUT / 'sounds.json').write_text(json.dumps({'clips': clips, 'lines': said}, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    main()
