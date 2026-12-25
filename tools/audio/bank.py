"""Takes single notes out of a free sound bank and puts them into tools/audio/free, one file for each instrument:

    python tools/audio/bank.py path/to/FluidR3_GM.sf2 [names]

The bank is Fluid R3 GM by Frank Wen and friends (MIT licence), a whole orchestra in 148 MB, and that is why it is not in here.
Ubuntu has it as the package `fluid-soundfont-gm`: fetch the .deb from archive.ubuntu.com and unpack it with `dpkg-deb -x`.
`mix.py` finds the notes with the same table.
"""
import pathlib
import struct
import subprocess
import sys

import numpy as np
from scipy.signal import butter, sosfilt

SR = 48000
FREE = pathlib.Path(__file__).parent / 'free'

# Each instrument: where it is in the bank as (bank, program, how loud), several are played together; how long a note is held and
# how long it may ring, in seconds; and which notes. 60 is the middle C. For drums a note is a drum.
BAND = {
    'strings': ([(0, 48, 1.0), (8, 50, 0.8)], 0.5, 0.12, (62, 64, 66, 67, 68, 69, 71, 72, 74, 76, 77, 78, 79, 80, 81, 83, 84, 86, 89)),
    'brass': ([(0, 61, 1.0)], 0.22, 0.08, (69, 71, 72, 74, 76, 77, 79, 81)),
    'bass': ([(0, 33, 1.0), (0, 36, 0.65)], 0.22, 0.05, (29, 31, 33, 41, 43, 45)),
    'guitar': ([(8, 28, 1.0)], 0.1, 0.03, (71, 72, 74, 76, 77, 79, 81)),
    'music-box': ([(0, 10, 1.0)], 1.5, 0.5, (67, 72, 76, 83, 88, 93)),
    'drums': ([(128, 0, 1.0)], 0.4, 0.05, (29, 30, 36, 38, 39, 42, 46, 54, 62, 63, 64, 83)),
    'big-kick': ([(128, 16, 1.0)], 0.3, 0.05, (36,)),
    'harp': ([(0, 46, 1.0)], 0.9, 0.3, (72, 76, 79, 84)),
    'celesta': ([(0, 8, 1.0)], 0.6, 0.3, (88, 93, 95, 100)),
    'power-guitar': ([(0, 30, 1.0), (0, 27, 0.5)], 1.5, 0.3, (34, 40, 43, 46, 47, 50, 52, 53, 55, 58, 59, 70, 77)),
    'recorder': ([(0, 74, 1.0)], 3.6, 0.1, (72,)),
    'accordion': ([(0, 21, 1.0)], 0.4, 0.1, (62, 64, 65, 67, 69, 71, 72, 73, 74, 76, 77, 79)),
    'tuba': ([(0, 58, 1.0)], 0.3, 0.12, (43, 48, 50)),
    # For the cinema: a piano that nobody has tuned for years, an organ, and a small band for the mayor's holidays.
    'tired-piano': ([(0, 3, 1.0)], 1.25, 0.3, (34, 36, 38, 41, 43, 45, 53, 54, 55, 57, 58, 60, 61, 62, 64, 65, 72, 74, 76, 77, 78, 79, 81, 82, 84, 85, 86, 89)),
    'organ': ([(0, 19, 1.0)], 1.8, 0.35, (33, 34, 35, 36, 37, 38, 49, 50, 52, 53, 54, 56, 57, 58, 59, 61, 62, 65, 68, 69)),
    'vibraphone': ([(0, 11, 1.0)], 1.5, 0.5, (66, 67, 69, 71, 72, 74, 76, 79)),
    'ukulele': ([(0, 24, 1.0)], 0.4, 0.15, (59, 60, 62, 64, 66, 67, 69)),
    'double-bass': ([(0, 32, 1.0)], 0.7, 0.15, (40, 43, 45, 48, 50))
}
# Silence between two notes.
GAP = 0.05


class Bank:
    """A sound bank in the format SoundFont 2: recordings, instruments made from them, and programs made from those."""

    def __init__(self, path):
        b = np.memmap(path, np.uint8, 'r')
        chunk = {}
        at = 12
        while at < len(b) - 8:
            size = struct.unpack('<I', b[at + 4:at + 8])[0]
            if bytes(b[at:at + 4]) == b'LIST':
                k = at + 12
                while k < at + 8 + size - 7:
                    n = struct.unpack('<I', b[k + 4:k + 8])[0]
                    chunk[bytes(b[k:k + 4])] = (k + 8, n)
                    k += 8 + n + n % 2
            at += 8 + size + size % 2
        table = lambda name, form: list(struct.iter_unpack(form, bytes(b[chunk[name][0]:sum(chunk[name])])))
        self.programs = table(b'phdr', '<20sHHHIII')
        self.instruments = table(b'inst', '<20sH')
        self.recordings = table(b'shdr', '<20sIIIIIBbHH')
        self.zones = {k: (table(k + b'bag', '<HH'), table(k + b'gen', '<Hh')) for k in (b'p', b'i')}
        at, n = chunk[b'smpl']
        self.sound = np.memmap(path, '<i2', 'r', at, n // 2)

    def parts(self, kind, first, last, key, vel):
        """The settings of every zone that answers to this key. The first one may hold what all the others have in common."""
        bags, gens = self.zones[kind]
        points = 41 if kind == b'p' else 53
        common = {}
        for i in range(first, last):
            z = dict(gens[bags[i][0]:bags[i + 1][0]])
            if points not in z:
                common = z if i == first else common
                continue
            z = {**common, **z}
            if all((z.get(k, 32512) & 255) <= v <= (z.get(k, 32512) >> 8 & 255) for k, v in ((43, key), (44, vel))):
                yield z

    def note(self, bank, program, key, held, ring, vel=100):
        """One note, both sides together: held for a while, then let go."""
        t = np.arange(int((held + ring) * SR)) / SR
        y = np.zeros(len(t))
        i = next(i for i, p in enumerate(self.programs) if p[1:3] == (program, bank))
        for p in self.parts(b'p', self.programs[i][3], self.programs[i + 1][3], key, vel):
            j = p[41]
            for z in self.parts(b'i', self.instruments[j][1], self.instruments[j + 1][1], key, vel):
                # What an instrument leaves open, and what the program adds to it.
                of = lambda k, usual: z.get(k, usual) + p.get(k, 0)
                time = lambda k: 2 ** (of(k, -12000) / 1200)
                _, a, b, from_, to, rate, root, fine, *_ = self.recordings[z[53]]
                if z.get(58, -1) >= 0:
                    root = z[58]
                cents = (key - root) * z.get(56, 100) + 100 * of(51, 0) + of(52, 0) + fine
                a += z.get(0, 0) + 32768 * z.get(4, 0)
                from_ += z.get(2, 0) + 32768 * z.get(45, 0) - a
                to += z.get(3, 0) + 32768 * z.get(50, 0) - a
                x = self.sound[a:max(b, a + to) + 1] / 32768
                at = np.arange(len(t)) * 2 ** (cents / 1200) * rate / SR
                if z.get(54, 0) & 1:
                    at = np.where(at < to, at, from_ + (at - from_) % (to - from_))
                x = np.interp(at, np.arange(len(x)), x, right=0)
                if of(8, 13500) < 13300:
                    x = sosfilt(butter(1, 8.176 * 2 ** (of(8, 13500) / 1200), fs=SR, output='sos'), x)
                attack, hold, decay, release = (time(k) for k in (34, 35, 36, 38))
                falls = 10 ** (-5 * np.maximum(0, t - attack - hold) / decay)
                x *= np.minimum(1, t / attack) * np.maximum(falls, 10 ** (-of(37, 0) / 200)) * 10 ** (-5 * np.maximum(0, t - held) / max(release, 0.02))
                y += x * 10 ** (-0.4 * of(48, 0) / 200)
        return y


def main(path, *names):
    bank = Bank(path)
    for name, (layers, held, ring, keys) in BAND.items():
        if names and name not in names:
            continue
        out = []
        for key in keys:
            y = 0
            for where, program, gain in layers:
                x = bank.note(where, program, key, held, ring)
                y = y + gain * x / np.abs(x).max()
            n = int(0.012 * SR)
            y[-n:] *= np.linspace(1, 0, n)
            out += [0.9 * y / np.abs(y).max(), np.zeros(int(GAP * SR))]
        file = FREE / f'band-{name}.ogg'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libvorbis', '-q:a', '5', '-map_metadata', '-1', '-fflags', '+bitexact', str(file)], input=np.concatenate(out).astype(np.float32).tobytes(), check=True)
        print(f'{file.name}: {len(keys)} notes, {file.stat().st_size / 1024:.0f} KB')


if __name__ == '__main__':
    main(*sys.argv[1:])
