"""
Speaks what the cars, the lorries and the bus of the valley have to say to whoever shoots at them.

    WORK/venv/bin/python tools/audio/machines.py WORK [names...]

WORK is set up as in `voices.py`, whose speech model this is (Kokoro-82M, hexgrad, Apache 2.0). Writes tools/audio/takes/<name>.ogg;
`traffic()` in `mix.py` puts each into the loudspeaker it comes from. The names are those in src/fx/traffic.ts, where the words on the
screen are.
"""
import sys
from pathlib import Path

import numpy as np

from gps import keep
from voices import RATE, Speech, spoken

# A car that is brought up better than its owner, a lorry that has never seen a reason to hurry, and a bus from another country.
WHO = {'car': ('af_nova*.6+af_sarah*.4', 1.04), 'truck': ('am_onyx*.55+bm_george*.45', 0.92), 'bus': ('bf_isabella*.55+bf_emma*.45', 0.96)}
LINES = {
    'car-1': 'Please step away from the vehicle.', 'car-2': 'I said, please.', 'car-3': 'Not the paint!', 'car-4': "This car belongs to somebody's grandma.",
    'car-fire': 'Check engine.', 'car-after': 'Door ajar.',
    'truck-1': 'Attention. This vehicle is reversing.', 'truck-2': 'Attention. This vehicle is being shot.', 'truck-fire': 'Attention. This vehicle is on fire.',
    'truck-bang': 'Attention. This vehicle is exploding.', 'truck-after': 'Attention. This vehicle is parked.',
    'bus-1': 'Stop requested.', 'bus-2': 'Please do not shoot at the driver.', 'bus-fire': 'Next stop: everywhere.', 'bus-after': 'This service terminates here.',
}
# Seconds into this sentence, in the middle of its last word, the lorry is no longer there.
CUT = {'truck-bang': 2.46}


def main(work, *names):
    net = Speech(Path(work).resolve(), 4)
    for name, line in LINES.items():
        if names and name not in names:
            continue
        a = spoken(net, line, *WHO[name.split('-')[0]])
        if name in CUT:
            a = a[:int(CUT[name] * RATE)]
            n = int(0.012 * RATE)
            a[-n:] *= np.linspace(1, 0, n)
        keep(name, a, line)


if __name__ == '__main__':
    main(*sys.argv[1:])
