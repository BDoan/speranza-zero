"""
Speaks what WRONG TURN says, the gun that turns people round: a navigation voice that has never raised itself in its life.

    WORK/venv/bin/python tools/audio/gps.py WORK

WORK is set up as in `voices.py`, whose speech model this is (Kokoro-82M, hexgrad, Apache 2.0). Writes tools/audio/takes/gps-*.ogg;
`mix.py` makes the sounds `gps-1` to `gps-6` of them. Each has a name of its own, so that the words on the screen are the ones one hears.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np

from voices import RATE, Speech, band, spoken

LINES = ('Recalculating.', 'Make a U turn, when possible.', 'You have arrived. Just not here.', 'Please turn around. And keep going.', 'Your destination is behind you.', 'Wrong way. Again.')
VOICE, SPEED = 'af_heart*.6+bf_emma*.4', 0.98


def keep(name, a, line):
    path = Path(__file__).parent / 'takes' / f'{name}.ogg'
    a = band(a, 'highpass', 120)
    a = 0.9 * a / np.abs(a).max()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-c:a', 'libvorbis', '-q:a', '5', '-map_metadata', '-1', '-fflags', '+bitexact', str(path)], input=a.astype(np.float32).tobytes(), check=True)
    print(f'{path.name}: {len(a) / RATE:.2f} s, "{line}"')


def main(work):
    net = Speech(Path(work).resolve(), 4)
    for i, line in enumerate(LINES, 1):
        keep(f'gps-{i}', spoken(net, line, VOICE, SPEED), line)


if __name__ == '__main__':
    main(sys.argv[1])
