"""Fits the animation library's skeleton to a MakeHuman body and maps its skin weights."""
import numpy as np

from rig import frame, norm

LEAVES = tuple(f'{f}_04_leaf_{s}' for f in ('index', 'middle', 'pinky', 'ring', 'thumb') for s in 'lr') + \
    ('ball_leaf_l', 'ball_leaf_r')

FINGERS = {'thumb': 1, 'index': 2, 'middle': 3, 'ring': 4, 'pinky': 5}


def bone_map():
    """MakeHuman bone -> library bone."""
    m = {'root': 'pelvis', 'spine05': 'pelvis', 'spine04': 'spine_01', 'spine03': 'spine_01',
         'spine02': 'spine_02', 'spine01': 'spine_03', 'neck01': 'neck_01', 'neck02': 'neck_01',
         'neck03': 'neck_01', 'head': 'Head'}
    for S, s in (('L', 'l'), ('R', 'r')):
        m.update({f'pelvis.{S}': 'pelvis', f'breast.{S}': 'spine_03', f'clavicle.{S}': f'clavicle_{s}',
                  f'shoulder01.{S}': f'clavicle_{s}', f'upperarm01.{S}': f'upperarm_{s}',
                  f'upperarm02.{S}': f'upperarm_{s}', f'lowerarm01.{S}': f'lowerarm_{s}',
                  f'lowerarm02.{S}': f'lowerarm_{s}', f'wrist.{S}': f'hand_{s}',
                  f'upperleg01.{S}': f'thigh_{s}', f'upperleg02.{S}': f'thigh_{s}',
                  f'lowerleg01.{S}': f'calf_{s}', f'lowerleg02.{S}': f'calf_{s}', f'foot.{S}': f'foot_{s}'})
        for k in range(1, 5):
            m[f'metacarpal{k}.{S}'] = f'hand_{s}'
        for t in range(1, 6):
            for k in range(1, 4):
                m[f'toe{t}-{k}.{S}'] = f'ball_{s}'
        for f, n in FINGERS.items():
            for k in range(1, 4):
                m[f'finger{n}-{k}.{S}'] = f'{f}_0{k}_{s}'
    return m


def fit_skeleton(skel, human, scale=.1):
    """Bone lengths and a bind pose that put the library's joints on the body's joints."""
    floor = human.pos[:13380, 1].min()

    def J(name):
        a, _ = human.bone(name)
        return (a - [0, floor, 0]) * scale

    want = {}
    for S, s in (('L', 'l'), ('R', 'r')):
        want[f'thigh_{s}'] = J(f'upperleg01.{S}')
        want[f'calf_{s}'] = J(f'lowerleg01.{S}')
        want[f'foot_{s}'] = J(f'foot.{S}')
        want[f'ball_{s}'] = np.mean([J(f'toe{k}-1.{S}') for k in range(1, 5)], 0)
        want[f'clavicle_{s}'] = J(f'clavicle.{S}')
        want[f'upperarm_{s}'] = J(f'upperarm01.{S}')
        want[f'lowerarm_{s}'] = J(f'lowerarm01.{S}')
        want[f'hand_{s}'] = J(f'wrist.{S}')
        for f, n in FINGERS.items():
            for k in range(1, 4):
                want[f'{f}_0{k}_{s}'] = J(f'finger{n}-{k}.{S}')
    want['neck_01'], want['Head'] = J('neck01'), J('head')

    rot0, pos0 = skel.world()
    ix = skel.index
    hips0 = (pos0[ix['thigh_l']] + pos0[ix['thigh_r']]) / 2
    hips1 = (want['thigh_l'] + want['thigh_r']) / 2
    up0, up1 = pos0[ix['neck_01']] - hips0, want['neck_01'] - hips1
    k = np.linalg.norm(up1) / np.linalg.norm(up0)
    for n in ('pelvis', 'spine_01', 'spine_02', 'spine_03'):
        want[n] = hips1 + (pos0[ix[n]] - hips0) * k
    want['root'] = np.zeros(3)

    # World rotation of every joint in the bind pose.
    turn = {n: np.eye(3) for n in skel.names}

    def align(bone, d0, s0, d1, s1):
        turn[bone] = frame(d1, s1) @ frame(d0, s0).T

    for s, sx in (('l', 1), ('r', -1)):
        P0 = lambda n: pos0[ix[f'{n}_{s}']]
        P1 = lambda n: want[f'{n}_{s}']
        up, lo = P1('lowerarm') - P1('upperarm'), P1('hand') - P1('lowerarm')
        hinge1 = np.cross(up, lo) * sx
        hinge0 = np.array([0, -1.0, 0])
        align(f'clavicle_{s}', P0('upperarm') - P0('clavicle'), [0, 1, 0], P1('upperarm') - P1('clavicle'), [0, 1, 0])
        align(f'upperarm_{s}', P0('lowerarm') - P0('upperarm'), hinge0, up, hinge1)
        align(f'lowerarm_{s}', P0('hand') - P0('lowerarm'), hinge0, lo, hinge1)
        across0, across1 = P0('index_01') - P0('pinky_01'), P1('index_01') - P1('pinky_01')
        align(f'hand_{s}', P0('middle_01') - P0('hand'), across0, P1('middle_01') - P1('hand'), across1)
        for f in FINGERS:
            for a, b in ((1, 2), (2, 3), (3, 3)):
                n0, n1 = f'{f}_0{a}', f'{f}_0{b}'
                if a == b:
                    turn[f'{n0}_{s}'] = turn[f'{f}_02_{s}']
                else:
                    align(f'{n0}_{s}', P0(n1) - P0(n0), across0, P1(n1) - P1(n0), across1)
        fwd1 = P1('ball') - P1('foot')
        fwd1 = norm([fwd1[0], 0, fwd1[2]])
        knee = norm(fwd1 + [0, 0, 1.0])
        align(f'thigh_{s}', P0('calf') - P0('thigh'), [0, 0, 1], P1('calf') - P1('thigh'), knee)
        align(f'calf_{s}', P0('foot') - P0('calf'), [0, 0, 1], P1('foot') - P1('calf'), fwd1)
        # The shoe's sole stays flat: only turn the foot about the vertical.
        turn[f'foot_{s}'] = frame(fwd1, [0, 1, 0]) @ frame([0, 0, 1], [0, 1, 0]).T
        turn[f'ball_{s}'] = turn[f'foot_{s}']
    rot1 = [turn[n] @ rot0[i] for i, n in enumerate(skel.names)]

    # New bone lengths, measured in each parent's own axes.
    for i, p in enumerate(skel.parent):
        n = skel.names[i]
        if p >= 0 and n in want:
            old = skel.t[i]
            length = np.linalg.norm(want[n] - want[skel.names[p]])
            skel.t[i] = old * length / max(1e-6, np.linalg.norm(old)) if np.linalg.norm(old) > 1e-6 else old
    pos1 = [np.zeros(3) for _ in skel.names]
    for i, n in enumerate(skel.names):
        pos1[i] = want[n].copy()
    ratio = want['pelvis'][1] / pos0[ix['pelvis']][1]
    return (rot1, pos1), ratio


def map_weights(human, skel, refs=None, ref_w=None, count=4):
    """Skin weights on the library's joints: for the body, or for clothes hung on it."""
    m = bone_map()
    head = skel.index['Head']
    names = [b['name'] for b in human.bones]
    to = np.array([skel.index.get(m.get(n, 'Head'), head) for n in names])
    nv = len(human.pos)
    body = np.zeros((nv, len(skel.names)), np.float32)
    for v in range(nv):
        s, e = int(human.w_off[v]), int(human.w_off[v + 1])
        np.add.at(body[v], to[human.w_bone[s:e]], human.w_val[s:e])
    full = body if refs is None else (body[refs] * np.clip(ref_w, 0, None)[:, :, None]).sum(1)
    return top_weights(full, count)


def top_weights(full, count=4):
    j = np.argsort(-full, axis=1)[:, :count]
    w = np.take_along_axis(full, j, 1)
    w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)
    j = np.where(w > 0, j, 0)
    return j.astype(np.int32), w.astype(np.float32)
