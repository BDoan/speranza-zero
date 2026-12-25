"""Movements for people who are not in a fight: folded arms, leaning on a rail, sitting, talking, dancing, getting up.

    python -I tools/art/moves.py <MakeHuman assets> <Quaternius folder> <out folder>
    node tools/art/pack.mjs <folder with node_modules> <out folder>/moves.raw.glb public/assets/people/moves.glb

A file with bones and movements only. The bones have the same names as the lifter's (`people.py`).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bl
from gltf_out import Out
from people import Figure
from rig import Clip

#: Name in the game, library, name there.
CLIPS = [('arms', 2, 'Idle_FoldArms_Loop'), ('talk', 1, 'Idle_Talking_Loop'), ('no', 2, 'Idle_No_Loop'), ('rail', 2, 'Idle_Rail_Loop'), ('call', 2, 'Idle_Rail_Call'),
         ('sit', 1, 'Sitting_Idle_Loop'), ('sit_talk', 1, 'Sitting_Talking_Loop'), ('dance', 1, 'Dance_Loop'), ('lantern', 2, 'Idle_Lantern_Loop'),
         ('carry', 2, 'Walk_Carry_Loop'), ('water', 2, 'Farm_Watering'), ('fall', 1, 'Jump_Loop'), ('land', 1, 'Jump_Land'), ('getup', 2, 'LayToIdle')]
FINGERS = ('index', 'middle', 'ring', 'pinky', 'thumb')


def main():
    root, quat, out = sys.argv[1:4]
    bl.reset()
    fig = Figure(root, quat)
    g = Out()
    ids, _ = g.skin(fig.skel, fig.bind)
    del g.j['skins']
    # The game curls the fingers itself.
    still = [n for n in fig.skel.names if n.startswith(FINGERS)]
    for name, lib, clip in CLIPS:
        c = Clip(fig.glb if lib == 1 else fig.glb2, clip)
        g.clip(name, fig.skel, ids, c, fig.ratio, skip=still, eps=3e-3)
        print('  %-10s %.2f s' % (name, c.length))
    os.makedirs(out, exist_ok=True)
    g.save(f'{out}/moves.raw.glb')
    print('bytes', os.path.getsize(f'{out}/moves.raw.glb'))


if __name__ == '__main__':
    main()
