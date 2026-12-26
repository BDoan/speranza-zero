"""The bones of people and all their movements: walking, rolling, falling, using things, and what they do when there is no fight.

    python -I tools/art/moves.py <MakeHuman assets> <Quaternius folder> <out folder>
    node tools/art/pack.mjs <folder with node_modules> <out folder>/moves.raw.glb public/assets/people/moves.glb

A file with bones and movements only. The game hangs bodies, clothes (`folk.py`) and gear (`gear.py`) on these bones.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bl
from gltf_out import Out
from people import Figure
from rig import Clip

#: Name in the game, library, name there.
CLIPS = [('idle', 1, 'Idle_Loop'), ('walk', 1, 'Walk_Loop'), ('jog', 1, 'Jog_Fwd_Loop'), ('sprint', 1, 'Sprint_Loop'), ('crouch_idle', 1, 'Crouch_Idle_Loop'),
         ('crouch_walk', 1, 'Crouch_Fwd_Loop'), ('roll', 1, 'Roll'), ('death', 1, 'Death01'), ('knockback', 2, 'Hit_Knockback'), ('kneel', 1, 'Fixing_Kneeling'),
         ('hold', 1, 'Pistol_Idle_Loop'), ('heal', 2, 'Consume'), ('use', 1, 'Interact'), ('throw', 2, 'OverhandThrow'), ('phone', 2, 'Idle_TalkingPhone_Loop'),
         ('arms', 2, 'Idle_FoldArms_Loop'), ('talk', 1, 'Idle_Talking_Loop'), ('no', 2, 'Idle_No_Loop'), ('rail', 2, 'Idle_Rail_Loop'), ('call', 2, 'Idle_Rail_Call'),
         ('sit', 1, 'Sitting_Idle_Loop'), ('sit_talk', 1, 'Sitting_Talking_Loop'), ('dance', 1, 'Dance_Loop'), ('lantern', 2, 'Idle_Lantern_Loop'),
         ('carry', 2, 'Walk_Carry_Loop'), ('water', 2, 'Farm_Watering'), ('fall', 1, 'Jump_Loop'), ('land', 1, 'Jump_Land'), ('getup', 2, 'LayToIdle'), ('slap', 2, 'Sword_Regular_A'), ('back', 2, 'Sword_Regular_B'), ('smash', 1, 'Sword_Attack')]
FINGERS = ('index', 'middle', 'ring', 'pinky', 'thumb')
#: In all others the game curls the fingers itself.
HANDS = ('hold', 'heal', 'use', 'throw', 'slap', 'back', 'smash')


def main():
    root, quat, out = sys.argv[1:4]
    bl.reset()
    fig = Figure(root, quat)
    g = Out()
    ids, _ = g.skin(fig.skel, fig.bind)
    del g.j['skins']
    still = [n for n in fig.skel.names if n.startswith(FINGERS)]
    for name, lib, clip in CLIPS:
        c = Clip(fig.glb if lib == 1 else fig.glb2, clip)
        g.clip(name, fig.skel, ids, c, fig.ratio, skip=() if name in HANDS else still, eps=2.5e-3)
        print('  %-10s %.2f s' % (name, c.length))
    os.makedirs(out, exist_ok=True)
    g.save(f'{out}/moves.raw.glb')
    print('bytes', os.path.getsize(f'{out}/moves.raw.glb'))


if __name__ == '__main__':
    main()
