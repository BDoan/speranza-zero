"""The clothes themselves. Every function adds one or more pieces to the tailor.

Grey pictures, two colour slots per material: see `folk_wear.py`. Sizes are metres on the lifter's body.
"""
import math

import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

from folk_body import limb
from folk_wear import Cut, Where, band, box_mask, fabric, ribs, seam, sewn, sheet, slots
from kit import SURFACES, cloth, glow, paint
from people import trunk_tree

TOP = lambda lo, hi, n: hi[1] > 1.2
LEGS = lambda lo, hi, n: hi[1] < 1.2
ARMS = ('upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')
#: Round the waist and hips, seen from above.
AXIS = (0, -.018)


def bumpy(p, scale, seed=0, octaves=3):
    """Smooth noise in space, about -1..1."""
    k = Vector((seed * 13.7, seed * 5.1, seed * 9.3))
    return np.array([noise.fractal(Vector(q) * scale + k, 1.0, 2.0, octaves) for q in p])


def grey(light):
    return '#%02x%02x%02x' % ((int(255 * light ** (1 / 2.2)),) * 3)


def leather(name, slot='strap', light=.45, rough=.7, **k):
    return slots(cloth(name, grey(light), rough, fold=.25, vary=.4, grime=.5, grime_color='#1c1916', **k), slot, pattern=False)


def metal(name, slot='metal', rough=.42, light=.5):
    return slots(paint(name, grey(light), rough, .85, chips=.35, under='#d8d8d8', edge=.003, grime=.4, bevel=.002, scale=12), slot, pattern=False)


def plastic(name, slot, light=.5, rough=.5, chips=.3):
    return slots(paint(name, grey(light), rough, 0, chips=chips, under='#6d6a64', under_metal=0, edge=.004, grime=.4, bevel=.003, scale=10),
                 slot, pattern=False)


# ---------------------------------------------------------------- shared shapes

def ring(y, rx, rz, z0, n=40, wave=0.0, seed=0, tilt=0.0):
    """Points round the neck or waist, Blender axes. tilt lowers the front."""
    r = np.random.default_rng(seed)
    a, b, c = r.uniform(0, 6.28, 3)
    out = []
    for i in range(n):
        q = 2 * math.pi * i / n
        k = 1 + wave * (.6 * math.sin(3 * q + a) + .4 * math.sin(5 * q + b))
        x, z = math.sin(q) * rx * k, math.cos(q) * rz * k
        out.append(Vector((x, -(z0 + z), y - tilt * math.cos(q) + wave * .06 * math.sin(4 * q + c))))
    return out


def roll(t, node, mat, rx, rz, r, y, z0=.030, flat=1.25, n=30, wave=.03, seed=1, tilt=.012, sides=7, bone=None):
    """A soft roll of cloth round the neck."""
    k = t.kit
    k.node, k.bone = node, bone
    p = ring(y, rx, rz, z0, n, wave, seed, tilt)
    rs = [r * (1 + .10 * math.sin(i * 1.9 + seed) + .06 * math.sin(i * .7)) for i in range(n)]
    return k.tube(p, rs, sides, closed=True, flat=flat, up=(0, 0, 1), mat=mat)


def around(t, node, y, axis=AXIS, n=40, sag=0.0, smooth=2):
    """Points and directions round the trunk on top of a piece's cloth."""
    arms = {i for i, q in enumerate(t.names) if q.split('_')[0] in ARMS}
    tree = trunk_tree([o for o in t.kit.parts if o['node'] == node and o['bone'] == '*'], arms)
    ps, ns = [], []
    for i in range(n):
        a = 2 * math.pi * i / n
        d = Vector((math.sin(a), -math.cos(a), 0))
        o = Vector((axis[0], -axis[1], y - sag * math.cos(a)))
        q = tree.ray_cast(o + d * .7, -d, .7)[0]
        ps.append(q if q is not None else o + d * .17)
        ns.append(d)
    for _ in range(smooth):
        ps = [(ps[i - 1] + ps[i] * 2 + ps[(i + 1) % n]) / 4 for i in range(n)]
    return ps, ns


def belt(t, node, mat, y, width, thick, lift=.004, sag=.0, buckle=None, on=None):
    """A belt round whatever a piece has at that height."""
    k = t.kit
    ps, ns = around(t, on or node, y, sag=sag)
    k.node, k.bone = node, None
    k.ribbon(ps, ns, width, thick, closed=True, lift=lift, mat=mat)
    if buckle:
        k.box((.052, .010, width + .008), .004, 1, m=Matrix.Translation(ps[0] + Vector((0, -lift - thick - .003, 0))), mat=buckle)


def hull_radius(points, angles, axis):
    """How far the outline of a set of points reaches in every direction, seen from above."""
    d = points[:, [0, 2]] - np.asarray(axis)
    many = np.linspace(-np.pi, np.pi, 180, endpoint=False)
    s = (d @ np.stack([np.sin(many), np.cos(many)])).max(0)
    c = np.cos(angles[:, None] - many[None])
    return np.where(c > .02, s[None] / np.maximum(c, .02), 9).min(1)


def skirt(t, top, waist, low, flare, side, folds, seed, over=.16, columns=24, rows=10, ease=.012):
    """Half a coat below the belt. side: 1 = the wearer's left. The halves part behind and overlap in front."""
    body = np.concatenate([top, t.metres(t.h.pos)[:13380]])
    body = body[t.limbs(body)[0] < .3]
    r = np.random.default_rng(seed)
    a = np.linspace(-over if side > 0 else over, math.pi if side > 0 else -math.pi, columns)
    ph, amp = r.uniform(0, 6.28, 4), r.uniform(.6, 1.2, 4)
    P, W = np.zeros((rows, columns, 3)), np.zeros((rows, columns, len(t.names)))
    hip, thigh = t.names.index('pelvis'), t.names.index('thigh_l' if side > 0 else 'thigh_r')
    for i in range(rows):
        f = i / (rows - 1)
        y = waist + (low - waist) * f
        rad = hull_radius(body[np.abs(body[:, 1] - y) < .035], a, AXIS) + ease + flare * f ** 1.2
        wave = folds * min(1, f * 1.6) * sum(amp[k] * np.sin(n * a + ph[k]) for k, n in enumerate((5, 7, 11, 13))) / 2
        rad = rad + wave
        # Both halves have the same radius where they meet behind.
        end = np.clip((np.abs(a) - 2.75) / .39, 0, 1)
        rad = rad * (1 - end) + (rad[-1] - wave[-1]) * end
        rad = rad + np.clip(1 - np.abs(a) / .3, 0, 1) * (.006 if side > 0 else 0)
        P[i] = np.stack([AXIS[0] + np.sin(a) * rad, np.full(columns, y), AXIS[1] + np.cos(a) * rad], 1)
        # Soon with the leg, or the thigh comes through behind.
        k = .95 * smooth_step(f / .42)
        W[i, :, hip], W[i, :, thigh] = 1 - k, k
    if side < 0:
        P, W = P[:, ::-1], W[:, ::-1]
    return sheet(P, W)


def drape(t, over, length, a0=-np.pi, a1=np.pi, columns=40, rows=10, neck=(.080, .072), y0=1.492, z0=.022, ease=.014,
          folds=.012, seed=0, tilt=.022, hang=.10, smooth=3):
    """Cloth laid round the neck that falls over shoulders and arms. length(angles) in metres, angles 0 = front.

    In every direction the cloth follows the outline of the body like a stretched string, then hangs."""
    body = np.concatenate([over, t.metres(t.h.pos)[:13380]])
    body = body[(body[:, 1] > .7) & (body[:, 1] < 1.50)]
    whole = a1 - a0 > 2 * np.pi - 1e-6
    a = np.linspace(a0, a1, columns, endpoint=not whole)
    r = np.random.default_rng(seed)
    ph, amp = r.uniform(0, 6.28, 5), r.uniform(.5, 1.2, 5)
    P = np.zeros((rows, columns, 3))
    L = np.broadcast_to(length(a), a.shape)
    for i, q in enumerate(a):
        d, e = np.array([math.sin(q), math.cos(q)]), np.array([math.cos(q), -math.sin(q)])
        flat = body[:, [0, 2]] - [0, z0]
        out, side = flat @ d, flat @ e
        near = (np.abs(side) < .05) & (out > .02)
        pts = np.stack([out[near] + ease, body[near, 1] + ease * .6], 1)
        line = [np.array([1 / math.hypot(math.sin(q) / neck[0], math.cos(q) / neck[1]), y0 - tilt * math.cos(q)])]
        while True:
            v = pts - line[-1]
            v = v[v[:, 0] > .004]
            if not len(v):
                break
            slope = v[:, 1] / v[:, 0]
            k = slope.argmax()
            if slope[k] < -5:
                break
            line.append(line[-1] + v[k])
        line.append(line[-1] + np.array([hang, -1]) * 1.2)
        line = np.array(line)
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
        at = L[i] * np.linspace(0, 1, rows)
        rad, y = np.interp(at, s, line[:, 0]), np.interp(at, s, line[:, 1])
        wave = sum(amp[k] * np.sin(n * q + ph[k]) for k, n in enumerate((4, 7, 9, 12, 15))) / 2
        rad = rad + folds * wave * np.clip(at / .35, 0, 1)
        P[:, i] = np.stack([d[0] * rad, y, z0 + d[1] * rad], 1)
    c = sheet(P, np.zeros((rows, columns, len(t.names))), wrap=whole)
    pin = np.zeros(len(c.pos), bool)
    pin[:columns] = True
    c.relax(smooth, .5, pin=pin)
    # Loose cloth takes part in what the body under it does, but softly.
    w = t.bones_at(c.pos, 60, .05)
    c.w = c.relax(4, .5, field=w)
    c.w = c.w / c.w.sum(1, keepdims=True)
    return c


# ---------------------------------------------------------------- tops

def jacket(t):
    c = t.cut('outfits', 'male_casualsuit05', TOP)
    tex, nor = t.tex + 'outfit_male_casualsuit05_dye.jpg', t.tex + 'outfit_male_casualsuit05_normal.jpg'
    pockets = [(.17, .10, .26, .17), (.415, .13, .51, .275), (.84, .14, .925, .24), (.25, .345, .29, .545), (.815, .565, .9, .635),
               (.31, .05, .40, .275), (.705, .08, .80, .33)]
    m = [fabric('jacket', 'top', 'trim', tex=tex, normal=nor, light=.9, gamma=1.3, gain=1.1, mask=box_mask(pockets), fold=.35, vary=.2),
         fabric('jacket_shirt', 'under', light=.5, fold=.5, weave=.4)]

    def pick(c, uv):
        u, v = uv[:, 0], 1 - uv[:, 1]
        return ((u > .57) & (u < .69) & (v < .33)) | ((u > .82) & (v > .25) & (v < .58)) | \
            ((u < .21) & (v < .25) & ~((u > .17) & (v > .10))) | ((u > .60) & (u < .80) & (v > .56) & (v < .63))
    t.add('jacket', c, None, 2300, mats=m, pick=pick)


def shirt(t):
    c = t.cut('outfits', 'male_casualsuit03', TOP)
    m = sewn(t, c, 'shirt', 'top', 'trim', lambda w: (
        seam(np.abs(w.x), .022, .001, .0008) * (w.z > .05) + seam(w.arm, .497), (w.arm > .497) * 1.0,
        1 - .25 * band(np.abs(w.x), .020, .023) * (w.z > .05) * (w.y < 1.40)),
        normal=t.tex + 'outfit_male_casualsuit03_normal.jpg', light=.55, fold=.25)
    s = SURFACES['shirt']
    collar = box_mask([(.04, .25, .15, .53), (.435, .28, .475, .56)])
    s['second'] = s['nodes'].math('MAXIMUM', s['second'], collar(s['nodes']))
    t.add('shirt', c, m, 1700)


def neckline(p, front=1.375, wide=.092):
    """Above 0 inside a wide neck hole that is deeper in front."""
    low = np.where(p[:, 2] > .02, front, 1.452)
    return np.minimum(p[:, 1] - low - 1.2 * np.maximum(np.abs(p[:, 0]) - .05, 0), wide - np.abs(p[:, 0]))


def tee(t):
    c = t.cut('outfits', 'male_casualsuit06', TOP)
    nor = t.tex + 'outfit_male_casualsuit06_normal.jpg'
    m = sewn(t, c, 'tee', 'top', 'trim', lambda w: (
        seam(w.hem, .022) + seam(w.cuff, .020) + seam(w.neck, .021), np.maximum(w.neck < .021, w.arm > .03) * 1.0, 1.0),
        normal=nor, light=.6, fold=.3, weave=.2)
    t.add('tee', c, m, 1300)
    # The same without sleeves.
    k = c.clip(np.maximum(t.limbs(c.pos)[0] - .28, neckline(c.pos)))
    m = sewn(t, k, 'tank', 'top', 'trim', lambda w: (
        seam(w.hem, .02) + seam(np.minimum(w.neck, w.cuff), .013), (np.minimum(w.neck, w.cuff) < .013) * 1.0, 1.0),
        normal=nor, light=.6, fold=.35, weave=.2)
    t.add('tank', k, m, 900)


def jumper(t):
    c = t.cut('outfits', 'male_casualsuit02', TOP).fine(1)
    c.relax(3)
    w = Where(t, c.pos)
    # Thick wool: loose at belly and elbows, gathered at hem and cuffs.
    c.grow(.006 + .010 * band(w.y, .97, 1.25, .12) * (1 - w.sleeve) + .008 * band(w.arm, .12, .50, .12)
           + .004 * bumpy(c.pos * [1, 1.8, 1], 9, 1))

    def fn(w):
        end = (np.minimum(w.cuff, w.hem) < .055) * 1.0
        rib = np.where(w.sleeve > .5, ribs(w.arm_a, .055, .0022), ribs(w.round, .018, .0022))
        knit = .0009 * np.abs(np.sin(np.where(w.sleeve > .5, w.arm, w.y) * 420)) * (1 - end)
        return end * rib + knit, end, 1 - .2 * end
    m = sewn(t, c, 'jumper', 'top', 'trim', fn, light=.55, fold=.45, weave=.9, rough=.96)
    t.add('jumper', c, m, 1700)
    roll(t, 'jumper', m, .066, .060, .021, 1.512)


def parka(t):
    """A padded jacket with a fur collar, and the same without sleeves to wear over other tops."""
    base = t.cut('outfits', 'male_casualsuit02', TOP).fine(1)
    base.relax(8)
    step, arm_step = .078, .072

    def lines(w):
        """Distance to the next quilt line, and the way through the padding between two of them."""
        s = np.where(w.sleeve > .5, (w.arm - .02) / arm_step, (w.y - .93) / step)
        return np.abs((s + .5) % 1 - .5) * np.where(w.sleeve > .5, arm_step, step), np.abs(np.sin(np.pi * s)) ** .55

    def fn(w):
        d, _ = lines(w)
        line = np.exp(-(d / .004) ** 2)
        pucker = np.exp(-d / .016) * .0028 * np.sin(np.where(w.sleeve > .5, w.arm_a * 70, w.round * 90) + 3 * np.sin(w.y * 40))
        zipper = band(np.abs(w.x), -1, .011, .002) * (w.z > .05) * (w.sleeve < .5)
        end = (np.minimum(w.cuff, w.hem) < .030) * 1.0
        return (-.003 * line + pucker) * (1 - end) + .003 * zipper, np.maximum(zipper, end), 1 - .35 * line * (1 - end)

    mats = {}
    for name, first, cut in (('parka', 'top', base),
                             ('puffer', 'over', base.clip(t.limbs(base.pos)[0] - .42))):
        c = Cut(cut.pos.copy(), cut.faces, cut.uv, cut.w)
        w = Where(t, c.pos, c)
        # Straps and vests of the lifters are made for a field jacket: no thicker than that under them.
        thick = .019 + .007 * w.sleeve + .010 * band(w.y, .98, 1.16, .1) * (1 - w.sleeve) + (.004 if name == 'puffer' else 0)
        gather = band(np.minimum(w.hem, w.cuff), -1, .035, .02)
        c.grow(thick * (.45 + .55 * lines(w)[1]) * (1 - .6 * gather) + .004)
        mats[name] = sewn(t, c, name, first, 'trim' if name == 'parka' else 'edge', fn, light=.55, fold=.2, weave=.05, rough=.62)
        t.add(name, c, mats[name], 2500 if name == 'parka' else 1500)
    fur = fabric('fur', 'trim', light=.55, fold=1.4, weave=3.0, rough=1, vary=.5, pattern=False)
    # The hood lies on the back, edged with fur.
    roll(t, 'parka', mats['parka'], .098, .088, .034, 1.478, z0=.012, seed=4, tilt=.030, wave=.05)
    roll(t, 'parka', fur, .088, .080, .026, 1.505, z0=.026, seed=7, tilt=.034, wave=.08)
    roll(t, 'puffer', mats['puffer'], .080, .074, .023, 1.488, z0=.024, seed=5, tilt=.016, wave=.02)


def boiler(t):
    """One suit from neck to ankle, with a belt."""
    c = t.cut('outfits', 'male_casualsuit01')
    def fn(w):
        bands = np.maximum(np.maximum(band(w.arm, .15, .20), band(w.y, 1.225, 1.275) * (w.sleeve < .5)), band(w.leg, .56, .61) * (w.y < .8))
        zipper = band(np.abs(w.x), -1, .009) * (w.z > .03) * (w.y > 1.02) * (w.y < 1.42)
        return .0012 * bands + .0018 * zipper, bands, 1 - .5 * zipper
    t.add('boiler', c, sewn(t, c, 'boiler', 'top', 'trim', fn, normal=t.tex + 'outfit_male_casualsuit01_normal.jpg', light=.5, fold=.3, size=1024), 3200)
    # Its own belt lies half inside the cloth: this one goes over it.
    belt(t, 'boiler', leather('boiler_belt'), 1.005, .044, .005, lift=.007, buckle=metal('boiler_buckle'))


def coat(t):
    """A long duster, belted, that parts behind, with a cape over the shoulders."""
    c = t.cut('outfits', 'toigo_male_double-breasted_suit', lambda lo, hi, n: hi[1] > 1.35 and n > 500)
    c = c.clip(1.035 - c.pos[:, 1])
    c.grow(.004)

    def fn(w):
        cuff = (w.arm > .455) * 1.0
        return seam(w.arm, .455, .003) + .0015 * cuff, cuff, 1.0
    t.add('coat', c, sewn(t, c, 'coat', 'top', 'trim', fn, normal=t.tex + 'outfit_toigo_male_double-breasted_suit_normal.jpg',
                          light=.5, fold=.55, weave=.3, rough=.8), 1700)
    for side in (1, -1):
        q = skirt(t, c.pos, 1.05, .47, .075, side, .013, 5 + side)
        t.add('coat', q, sewn(t, q, f'coat_skirt{side}', 'top', 'trim', lambda w: (
            seam(w.y, .50, .003), (w.y < .50) * 1.0, 1 - .35 * band(w.y, .4, .62, .15)), light=.5, fold=.45, weave=.3, rough=.8, size=512))
    belt(t, 'coat', leather('coat_belt'), 1.045, .050, .006, buckle=metal('coat_buckle'))
    q = drape(t, c.pos, lambda a: .27 + .02 * np.cos(2 * a), .045, 2 * np.pi - .045, 34, 6, y0=1.480, ease=.010, folds=.004, seed=3, hang=.25)
    t.add('coat', q, sewn(t, q, 'coat_cape', 'trim', 'top', lambda w: (seam(np.minimum(w.hem, w.front), .014, .002), 0.0, 1.0),
                          light=.5, fold=.5, weave=.3, rough=.8, size=512))
    roll(t, 'coat', bpy.data.materials['coat_cape'], .074, .066, .015, 1.498, z0=.026, seed=6, tilt=.020, wave=.02, flat=1.9)


def gown(t, top, waist, low, flare, folds, seed, over=.30, columns=46, rows=11, ease=.014):
    """A skirt in one piece, wrapped round the hips with its end on the wearer's left over its beginning."""
    body = np.concatenate([top, t.metres(t.h.pos)[:13380]])
    body = body[t.limbs(body)[0] < .3]
    r = np.random.default_rng(seed)
    a = np.linspace(-over, 2 * np.pi + over, columns)
    ph, amp = r.uniform(0, 6.28, 4), r.uniform(.6, 1.2, 4)
    P, W = np.zeros((rows, columns, 3)), np.zeros((rows, columns, len(t.names)))
    left = smooth_step(.5 + .75 * np.sin(a))
    for i in range(rows):
        f = i / (rows - 1)
        y = waist + (low - waist) * f
        rad = hull_radius(body[np.abs(body[:, 1] - y) < .035], a, AXIS) + ease * min(1, .2 + 4 * f) + flare * f ** 1.15
        rad = rad + folds * min(1, f * 1.6) * sum(amp[k] * np.sin(n * a + ph[k]) for k, n in enumerate((4, 6, 9, 13))) / 2
        rad = rad + .012 * smooth_step((a - 1.7 * np.pi) / .6)
        P[i] = np.stack([AXIS[0] + np.sin(a) * rad, np.full(columns, y), AXIS[1] + np.cos(a) * rad], 1)
        k = .95 * smooth_step(f / .42)
        W[i, :, t.names.index('pelvis')] = 1 - k
        W[i, :, t.names.index('thigh_l')], W[i, :, t.names.index('thigh_r')] = k * left, k * (1 - left)
    return sheet(P, W)


def robe(t):
    """A heavy robe with wide sleeves, wrapped in front and tied with a sash."""
    c = t.cut('outfits', 'male_casualsuit02', TOP).fine(1)
    c.relax(6)
    w = Where(t, c.pos)
    # Open in front down to the breastbone, and short enough for the hands.
    vee = np.where(c.pos[:, 2] > .02, (c.pos[:, 1] - 1.235) * .42 - np.abs(c.pos[:, 0]), -1)
    c = c.clip(np.maximum(np.maximum(1.045 - c.pos[:, 1], vee), np.where(w.sleeve > .5, w.arm - .475, -1)))
    w = Where(t, c.pos)
    wide = smooth_step((w.arm - .08) / .38) * (w.sleeve > .5)
    # The sleeves hang down on the side of the elbow.
    c.grow(.010 + .006 * bumpy(c.pos * [1, .6, 1], 11, 2) - .010 * band(w.y, .9, 1.09, .05) + .024 * wide + .060 * wide * (.5 - .5 * np.cos(np.pi * w.arm_a)))

    def fn(w):
        edge = np.minimum(np.minimum(w.neck, w.front), np.minimum(w.cuff, w.hem))
        # The left side goes on over the right one down to the sash.
        lap = np.where((w.y < 1.24) & (w.z > 0) & (w.sleeve < .5), np.abs(w.x + .016 - (1.235 - w.y) * .42), 9)
        return seam(edge, .042, .003) + seam(lap, .019, .003), np.maximum(edge < .042, lap < .019) * 1.0, 1.0
    t.add('robe', c, sewn(t, c, 'robe', 'top', 'trim', fn, light=.52, fold=.7, weave=.5, rough=.92), 2000)
    q = gown(t, c.pos, 1.06, .40, .085, .012, 21)
    t.add('robe', q, sewn(t, q, 'robe_skirt', 'top', 'trim', lambda w: (
        seam(np.where(w.x > 0, w.front, 9), .042, .003), (np.minimum(np.where(w.y < .7, w.hem, 9), np.where(w.x > 0, w.front, 9)) < .042) * 1.0,
        1 - .3 * band(w.y, .3, .6, .15)), light=.52, fold=.6, weave=.5, rough=.92))
    # A broad sash with a knot on one hip.
    m = fabric('sash', 'strap', light=.5, fold=.8, weave=.4, pattern=False)
    belt(t, 'robe', m, 1.050, .082, .009, lift=.001)
    ps, _ = around(t, 'robe', 1.050)
    k = t.kit
    k.node, k.bone = 'robe', None
    at = ps[4]
    out = Vector((at.x, at.y - AXIS[1], 0)).normalized()
    k.ball(.027, 8, 6, m=Matrix.Translation(at + out * .022) @ Matrix.Diagonal((1.15, .8, 1, 1)), mat=m)
    for side, long in ((-1, .30), (1, .23)):
        way = [at + out * (.024 + .012 * f) + Vector((side * .035 * f, 0, -long * f)) for f in (0, .3, .65, 1)]
        k.ribbon(way, [out] * 4, .046, .005, mat=m)


def smooth_step(k):
    k = np.clip(k, 0, 1)
    return k * k * (3 - 2 * k)


def trunk_only(t, pos, w, low, high):
    """Cloth that hangs down the back does not follow the arms: below `low` it hangs on the trunk, and a bit on the thighs."""
    kind = np.array([limb(n) for n in t.names])
    arm = np.isin(kind, (1, 2))
    keep = smooth_step((pos[:, 1] - low) / (high - low))[:, None]
    at = np.zeros_like(w)
    spine = ['pelvis', 'spine_01', 'spine_02', 'spine_03']
    x = np.clip(np.interp(pos[:, 1], [.95, 1.08, 1.20, 1.34], [0, 1, 2, 3]), 0, 2.999)
    i = x.astype(int)
    ids = np.array([t.skel.index[n] for n in spine])
    row = np.arange(len(w))
    at[row, ids[i]] += 1 - (x - i)
    at[row, ids[i + 1]] += x - i
    swing = .30 * smooth_step((.95 - pos[:, 1]) / .4)[:, None]
    side = np.clip(pos[:, 0] / .2 * .5 + .5, 0, 1)
    legs = np.zeros_like(w)
    legs[row, t.skel.index['thigh_l']], legs[row, t.skel.index['thigh_r']] = side, 1 - side
    at = at * (1 - swing) + legs * swing
    own = w * ~arm
    own = np.where(own.sum(1, keepdims=True) > .05, own / np.maximum(own.sum(1, keepdims=True), 1e-6), at)
    hang = own * keep + at * (1 - keep)
    share = (w * arm).sum(1, keepdims=True) * keep * .8
    return hang * (1 - share) + w * arm * keep * .8


def poncho(t):
    """Loose cloth over the shoulders: a poncho, and a long cloak for the back."""
    over = t.cut('outfits', 'male_casualsuit05', TOP).pos
    c = drape(t, over, lambda a: .60 + .05 * np.cos(2 * a) + .03 * np.cos(4 * a), columns=44, rows=11, ease=.020, folds=.016, seed=2, hang=.12)

    def fn(w):
        k = w.hem
        fringe = band(k, -1, .030) * np.abs(np.sin(w.round * 420))
        stripe = np.maximum(band(k, .055, .085), band(k, .105, .118))
        return .0015 * stripe - .002 * fringe, stripe, 1 - .45 * fringe
    m = sewn(t, c, 'poncho', 'over', 'edge', fn, light=.52, fold=.6, weave=.9, rough=.95, size=1024)
    t.add('poncho', c, m)
    roll(t, 'poncho', m, .086, .078, .026, 1.494, z0=.022, seed=11, tilt=.030, wave=.07, flat=1.5)

    # Short over the arms so that they stay free, long down the back.
    c = drape(t, over, lambda a: .34 + .72 * smooth_step((1.12 - np.abs(a - np.pi)) / .5), .62, 2 * np.pi - .62, 38, 14, ease=.026, folds=.024, seed=8, hang=.10)
    c.w = trunk_only(t, c.pos, c.w, 1.16, 1.34)
    m = sewn(t, c, 'cloak', 'over', 'edge', lambda w: (
        seam(np.minimum(w.hem, w.front), .035, .003), (np.minimum(w.hem, w.front) < .035) * 1.0, 1 - .3 * band(w.y, .2, .62, .2)),
        light=.5, fold=.7, weave=.5, rough=.94, size=1024)
    t.add('cloak', c, m)
    roll(t, 'cloak', m, .090, .080, .030, 1.490, z0=.018, seed=12, tilt=.034, wave=.08, flat=1.4)
    k = t.kit
    k.node, k.bone = 'cloak', None
    k.cyl(.021, .010, seg=12, m=Matrix.Translation((0, -.112, 1.448)) @ Matrix.Rotation(math.radians(70), 4, 'X'), mat=metal('cloak_clasp', 'accent'))


def dungarees(t):
    """With a tee under them, because the two are cut as one."""
    c = t.cut('outfits', 'male_worksuit01')
    tex, nor = t.tex + 'outfit_male_worksuit01_dye.jpg', t.tex + 'outfit_male_worksuit01_normal.jpg'
    m = [fabric('denim', 'bottom', 'patch', tex=tex, normal=nor, light=.85, gamma=1.2, gain=1.1, fold=.3,
                mask=box_mask([(.09, .42, .19, .60), (.27, .42, .37, .60)])),
         fabric('denim_tee', 'top', light=.55, normal=nor, fold=.6, weave=.2), metal('denim_buckle')]

    def pick(q, uv):
        u, v = uv[:, 0], 1 - uv[:, 1]
        inner = (u > .31) & (u < .69) & (v > .04) & (v < .34)
        hard = ((u < .29) & (v < .19)) | ((u > .40) & (u < .54) & (v > .82))
        return np.where(inner, 1, np.where(hard, 2, 0))
    t.add('dungarees', c, None, 3300, mats=m, pick=pick)


# ---------------------------------------------------------------- legs

def trousers(t):
    c = t.cut('outfits', 'male_casualsuit06', LEGS)
    tex, nor = t.tex + 'outfit_male_casualsuit06_dye.jpg', t.tex + 'outfit_male_casualsuit06_normal.jpg'
    t.add('jeans', c, fabric('jeans', 'bottom', tex=tex, normal=nor, light=.8, gamma=1.5, gain=.95, fold=.15, dirt_low=.55), 1000)

    # Work trousers: wider, with knee patches and big side pockets.
    c = c.fine(1).relax(2)
    w = Where(t, c.pos)
    c.grow(.006 + .010 * band(w.leg, .06, .70, .1) + .005 * bumpy(c.pos * [1, 1.6, 1], 8, 3))

    def fn(w):
        knee = band(w.leg, .33, .57) * (np.abs(w.leg_a) < .36) * (w.y < .75)
        edge = knee * (1 - band(w.leg, .337, .563) * (np.abs(w.leg_a) < .34))
        return .0022 * knee - .0015 * edge + seam(w.leg_a, .5, .012, .001), knee, 1 - .3 * edge
    t.add('cargo', c, sewn(t, c, 'cargo', 'bottom', 'patch', fn, normal=nor, light=.55, fold=.35, dirt_low=.6), 1300)
    tree = trunk_tree([o for o in t.kit.parts if o['node'] == 'cargo'], set())
    pocket = fabric('cargo_pocket', 'patch', light=.5, fold=.4)
    k = t.kit
    k.node, k.bone = 'cargo', None
    for sx, s in ((1, 'l'), (-1, 'r')):
        a, b = t.at(f'thigh_{s}'), t.at(f'calf_{s}')
        q = a.lerp(b, .60)
        out = Vector((sx, .10, .02)).normalized()
        hit, n = tree.ray_cast(q + out * .4, -out, .5)[:2]
        n = (n if n.dot(out) > 0 else -n) if n is not None else out
        down = (b - a).normalized()
        across = down.cross(n).normalized()
        face = Matrix((across, n.cross(across).normalized(), n)).transposed().to_4x4()
        face.translation = (hit if hit is not None else q + out * .09) + n * .006
        k.box((.115, .150, .026), .008, 1, m=face, mat=pocket)
        k.box((.121, .046, .032), .006, 1, m=face @ Matrix.Translation((0, -.054, 0)), mat=pocket)

    # Breeches: full at the thigh, bound with cloth below the knee.
    c = t.cut('outfits', 'male_casualsuit06', LEGS).fine(1).relax(3)
    w = Where(t, c.pos)
    full = band(w.leg, .02, .44, .16)
    c.grow(.004 + .025 * full + .008 * full * bumpy(c.pos * [1.4, .8, 1.4], 11, 5) - .012 * band(w.leg, .47, 1, .05))

    def fn(w):
        bound = band(w.leg, .475, 1.2)
        turn = ((w.leg + .030 * w.leg_a) / .048) % 1
        return bound * .0035 * turn + .003 * band(w.leg, .455, .478), bound, 1 - bound * .35 * (turn < .09)
    t.add('breeches', c, sewn(t, c, 'breeches', 'bottom', 'patch', fn, light=.55, fold=.5), 1300)

    c = t.cut('outfits', 'female_casualsuit01', LEGS)
    t.add('slim', c, sewn(t, c, 'slim', 'bottom', 'patch', lambda w: (
        seam(w.leg_a, .36, .012) + seam(w.leg_a, .64, .012), band(w.leg_a, .36, .64, .01), 1.0), light=.5, fold=.25, rough=.75,
        normal=t.tex + 'outfit_female_casualsuit01_normal.jpg'), 900)

    c = t.cut('outfits', 'female_casualsuit02', LEGS)
    c.grow(.004)
    t.add('shorts', c, fabric('shorts', 'bottom', tex=t.tex + 'outfit_female_casualsuit02_dye.jpg',
                              normal=t.tex + 'outfit_female_casualsuit02_normal.jpg', light=.8, gamma=1.3, fold=.3), 700)


# ---------------------------------------------------------------- feet

def shoes(t):
    low = lambda n: n.math('LESS_THAN', n.new('SeparateXYZ', Vector=n.coord()).outputs[2], .022)
    for name, ident, tris, keep in (('boots', 'shoes02', 760, None), ('sneakers', 'shoes05', 560, lambda lo, hi, n: hi[1] < .14)):
        c = t.cut('shoes', ident, keep)
        m = fabric(name, 'shoe', 'sole', tex=f'{t.tex}outfit_{ident}.jpg', light=.85, gamma=1.1, gain=1.2 if name == 'boots' else 1.0,
                   fold=.15, rough=.62, weave=.1, mask=low, pattern=False)
        t.add(name, c, m, tris)
    # Shafts turn the boots into high boots.
    k = t.kit
    hide = fabric('shaft', 'shoe', 'sole', light=.5, fold=.5, rough=.58, weave=.1, pattern=False)
    strap, steel = leather('shaft_strap'), metal('shaft_buckle')
    for sx, s in ((1, 'l'), (-1, 'r')):
        kn, ft = t.at(f'calf_{s}'), t.at(f'foot_{s}')
        k.node, k.bone = 'shafts', None
        rows = []
        for i in range(6):
            f = i / 5
            z = .075 + .265 * f
            c = ft.lerp(kn, (z - ft.z) / (kn.z - ft.z))
            r = .050 + .022 * f ** .8 - .004 * math.sin(f * 9)
            rows.append([Vector((c.x + math.cos(a) * r, c.y + .010 + math.sin(a) * r * (1.12 - .06 * f), z + .012 * math.cos(a) * f))
                         for a in [2 * math.pi * j / 12 for j in range(12)]])
        k.loft(rows, cap=False, mat=hide)
        k.tube(rows[-1], .0065, 5, closed=True, mat=hide)
        for row in (1, 4):
            c = sum(rows[row], Vector()) / 12
            k.ribbon(rows[row], [Vector((p.x - c.x, p.y - c.y, 0)) for p in rows[row]], .022, .004, closed=True, lift=.002, mat=strap)
            k.box((.007, .026, .028), .002, 1, m=Matrix.Translation(rows[row][0 if sx > 0 else 6] + Vector((.006 * sx, 0, 0))), mat=steel)


# ---------------------------------------------------------------- bare skin

def bare(t):
    """Hands, forearms, shoulders and legs, for whatever the clothes leave open."""
    hand = ('hand', 'index', 'middle', 'ring', 'pinky', 'thumb')
    is_a = lambda b, kinds: np.array([q.split('_')[0] in kinds for q in b])

    def skin(name, first='limb'):
        return fabric(name, first, tex=t.tex + 'skin_young_caucasian_male_bare.jpg', light=.8, gamma=.9, fold=0, weave=0, vary=.06,
                      grime=.15, rough=.62, pattern=False)
    whole = t.skin(lambda p, b: is_a(b, hand + ('upperarm', 'lowerarm', 'clavicle')) | (b == 'spine_03'))
    along = lambda c: Where(t, c.pos)
    beyond = lambda at: np.where(along(whole).sleeve > .5, at - along(whole).arm, 1)
    ends, heads = ([np.array(t.bind[1][t.skel.index[f'{f}_0{i}_{s}']]) for f in hand[1:] for s in 'lr'] for i in (2, 3))
    ends, heads = np.array(ends), np.array(heads)

    def tip(q, uv):
        k = ((q[:, None] - ends[None]) ** 2).sum(2).argmin(1)
        return ((q - ends[k]) * (heads - ends)[k]).sum(1) > 0
    # Two colours, so that gloves can leave the fingertips free.
    t.add('hands', whole.clip(beyond(.462)), None, 1100, mats=[skin('palm', 'palm'), skin('tip', 'tip')], pick=tip)
    c = whole.clip(beyond(.075))
    t.add('forearms', c.clip(along(c).arm - .485), skin('forearm'), 420)
    c = whole.clip(along(whole).arm - .10)
    c = c.clip(1.17 - c.pos[:, 1])
    # Neck and collarbones belong to the head: this skin ends just below theirs.
    inside = lambda q: np.minimum(.146 - np.abs(q[:, 0]), q[:, 1] - 1.378)
    c = c.clip(inside(c.pos) - .022)
    c.grow(-.0045 * smooth_step((inside(c.pos) + .004) / .010))
    t.add('shoulders', c, skin('shoulder'), 520)
    c = t.skin(lambda p, b: is_a(b, ('thigh', 'calf', 'foot', 'pelvis')))
    c = c.clip(.03 - along(c).leg)
    t.add('legs', c.clip(.10 - c.pos[:, 1]), skin('leg'), 460)


def chest(t):
    """A bit of undershirt for open collars."""
    c = t.skin(lambda p, b: (p[:, 2] > .02) & (np.abs(p[:, 0]) < .12) & (p[:, 1] > 1.14) & (p[:, 1] < 1.47))
    c = c.clip(neckline(c.pos, 1.405, .105))
    c.grow(.004)
    t.add('chest', c, fabric('undershirt', 'under', light=.55, fold=.5, weave=.4), 170)


# ---------------------------------------------------------------- things carried

def extras(t):
    """Bags and bands over the clothes, laid on a field jacket."""
    k = t.kit
    hide, steel, canvas = leather('bag_strap'), metal('bag_buckle'), fabric('bag', 'patch', light=.5, fold=.4, weave=.5, pattern=False)
    jacket_ = trunk_tree([o for o in k.parts if o['node'] == 'jacket' and o['bone'] == '*'], {i for i, q in enumerate(t.names) if q.split('_')[0] in ARMS})

    def lay(a, y, tilt=0.0):
        """A point on the jacket: angle in degrees from the front, height."""
        d = Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0))
        o = Vector((0, .018, y))
        q = jacket_.ray_cast(o + d * .7, -d, .7)[0]
        return (q if q is not None else o + d * .16), d

    # A bag at the right hip on a strap over the left shoulder.
    k.node, k.bone = 'satchel', None
    front = [lay(a, y) for a, y in [(-82, 1.03), (-62, 1.09), (-42, 1.16), (-20, 1.24), (4, 1.32), (24, 1.39), (40, 1.44)]]
    back = [lay(a, y) for a, y in [(140, 1.44), (158, 1.38), (180, 1.29), (204, 1.20), (228, 1.12), (252, 1.05), (270, 1.01)]]
    top = [(Vector((.112, -.035, 1.492)), Vector((.1, -.3, 1))), (Vector((.118, .015, 1.505)), Vector((.1, .1, 1))), (Vector((.105, .062, 1.486)), Vector((.1, .5, 1)))]
    line = front + top + back
    k.ribbon([p for p, _ in line], [d for _, d in line], .034, .004, lift=.003, mat=hide)
    k.box((.030, .010, .046), .003, 1, m=Matrix.Translation(front[3][0] + front[3][1] * .010) @ Matrix.Rotation(math.radians(-50), 4, 'Y'), mat=steel)
    q, d = lay(-97, .935)
    face = Matrix.Translation(q + d * .045) @ Matrix.Rotation(math.radians(-97), 4, 'Z')
    k.box((.205, .070, .165), .020, 1, m=face, mat=canvas)
    k.box((.215, .078, .085), .018, 1, m=face @ Matrix.Translation((0, -.003, .046)), mat=canvas)
    for sx in (-.055, .055):
        k.box((.022, .010, .095), .003, 1, m=face @ Matrix.Translation((sx, -.043, .020)), mat=hide)
        k.box((.026, .010, .018), .003, 1, m=face @ Matrix.Translation((sx, -.047, .000)), mat=steel)

    # A belt with pouches.
    k.node = 'pouches'
    ring_ = [lay(360 * i / 36, .965) for i in range(36)]
    k.ribbon([p for p, _ in ring_], [d for _, d in ring_], .042, .005, closed=True, lift=.004, mat=hide)
    k.box((.050, .010, .048), .004, 1, m=Matrix.Translation(ring_[0][0] + ring_[0][1] * .012), mat=steel)
    for a, w, h in ((36, .075, .095), (62, .060, .080), (-44, .090, .085), (-150, .110, .090), (128, .070, .110)):
        q, d = lay(a, .950)
        face = Matrix.Translation(q + d * .026) @ Matrix.Rotation(math.radians(a), 4, 'Z')
        k.box((w, .042, h), .009, 1, m=face, mat=canvas)
        k.box((w + .006, .046, h * .42), .008, 1, m=face @ Matrix.Translation((0, -.001, h * .32)), mat=canvas)
        k.cyl(.007, .004, seg=8, bevel=0, m=face @ Matrix.Translation((0, -.026, h * .16)) @ Matrix.Rotation(math.radians(90), 4, 'X'), mat=steel)

    # A blanket roll across the small of the back.
    k.node = 'bedroll'
    q, d = lay(180, 1.045)
    c = q + Vector((0, .062, 0))
    roll_ = fabric('blanket', 'over', 'edge', light=.52, fold=.6, weave=1.0, rough=.96, mask=lambda n: n.math('GREATER_THAN', n.math('ABSOLUTE', n.new('SeparateXYZ', Vector=n.coord()).outputs[0]), .165))
    k.tube([c + Vector((x, .004 * math.sin(x * 20), 0)) for x in (-.225, -.215, -.1, 0, .1, .215, .225)], [.040, .058, .060, .062, .060, .058, .040], 12, mat=roll_)
    for x in (-.115, .115):
        k.tube([c + Vector((x, math.cos(a) * .066, math.sin(a) * .066)) for a in [2 * math.pi * i / 12 for i in range(12)]], .010, 4, closed=True, flat=.35, up=(1, 0, 0), mat=hide)

    # A coloured band round the left upper arm, with a small light.
    k.node = 'armband'
    a, b = t.at('upperarm_l'), t.at('lowerarm_l')
    ax = (b - a).normalized()
    u = ax.cross(Vector((0, 1, 0))).normalized()
    v = ax.cross(u)
    c = a.lerp(b, .52)
    k.ribbon([c + (u * math.cos(q) + v * math.sin(q)) * .066 for q in [2 * math.pi * i / 16 for i in range(16)]],
             [u * math.cos(q) + v * math.sin(q) for q in [2 * math.pi * i / 16 for i in range(16)]], .062, .004, closed=True, mat=fabric('armband', 'accent', light=.55, fold=.3, weave=.5, pattern=False))
    lit = slots(glow('armband_light', '#ffffff', 1), 'glow', pattern=False, glow=True)
    out = (Vector((1, 0, .9)) - ax * ax.dot(Vector((1, 0, .9)))).normalized()
    m = Matrix((out.cross(ax), ax, out)).transposed().to_4x4()
    m.translation = c + out * .072
    k.box((.030, .040, .008), .003, 1, m=m, mat=plastic('armband_box', 'metal', light=.4))
    m.translation = c + out * .077
    k.box((.018, .026, .004), .001, 1, m=m, mat=lit)


ALL = (jacket, shirt, tee, jumper, parka, boiler, coat, robe, poncho, dungarees, trousers, shoes, bare, chest, extras)
