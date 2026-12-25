"""What stands in the rooms of the hotel. Every floor tells its own story: the lobby as the guests left it, a
camp of rival lifters, burnt rooms, a nest of machines, and the presidential suite that nobody found yet."""
import math
import random

import furnish as f
import hotel_things as t
from build import rgb
from hotel_inside import HALL, OUT, R1, R2, R3, R4, S, SIDE, TOP, TORN, pic
from rooms import Z

YAW = {'N': 0, 'S': 180, 'E': -90, 'W': 90}
WARM, CAMP, NEST, ALARM, EMBER = '#ffcf8f', '#ffd9a0', '#5fe0d0', '#ff5a3a', '#ff8a40'
HIGH = 3.1                        # from the floor to the ceiling of a guest room


def kit(d):
    """Names for everything that can be placed, with the size of free-standing pieces."""
    M = t.MAIN
    D = d.define
    D('bed', lambda w: f.bed_double(w, M), (1.76, 2.2, 1.1))
    D('bed_bare', lambda w: f.bed_double(w, M, 'bare'), (1.76, 2.2, 1.1))
    D('bed_broken', lambda w: f.bed_double(w, M, 'broken'), (1.76, 2.2, 1.1))
    D('wardrobe', f.wardrobe, (1.38, .64, 2.2))
    D('wardrobe_open', lambda w: f.wardrobe(w, state='open'), (1.38, .64, 2.2))
    D('nightstand', f.nightstand, (.46, .38, .6))
    D('door', f.room_door)
    D('door_fallen', lambda w: f.room_door(w, 'fallen', 118))
    D('leaf', t.leaf)
    D('casing', t.casing)
    D('casing_wide', lambda w: t.casing(w, 1.1, 2.25))
    D('curtain', lambda w: f.curtains(w, M, 1.35, 2.52))
    D('curtain_b', lambda w: f.curtains(w, M, 1.35, 2.52, .8, 4))
    D('curtain_tall', lambda w: f.curtains(w, M, 2.0, 5.65, .7, 2))
    D('curtain_stage', lambda w: f.curtains(w, M, 7.3, 5.45, .32, 6))
    D('rug', f.rug)
    D('rug_flat', lambda w: f.rug(w, (3.2, 2.2), None, False))
    for i in range(3):
        D(f'painting{i}', lambda w, i=i: f.painting(w, i, 1.05))
    D('painting_askew', lambda w: f.painting(w, 0, 1.05, tilt=11))
    D('bathtub', f.bathtub, (1.7, .8, .6))
    D('washbasin', f.washbasin)
    D('toilet', f.toilet)
    D('radiator', f.radiator)
    D('wall_lamp', lambda w: f.wall_lamp(w, True))
    D('wall_lamp_dead', f.wall_lamp)
    D('reception', f.reception)
    D('reception_corner', lambda w: f.reception(w, corner=True))
    D('key_rack', f.key_rack)
    D('piano', f.piano, (1.5, 1.95, 1.7))
    D('chandelier', lambda w: f.chandelier(w, lit=True, drop=1.5))
    D('chandelier_small', lambda w: f.chandelier(w, lit=True, drop=.5))
    D('chandelier_down', lambda w: f.chandelier(w, 'crashed'))
    D('trolley', f.luggage_trolley, (1.1, .62, 1.85))
    D('suitcase', lambda w: f.suitcase(w, 0, M), (.76, .24, .55))
    D('suitcase_mid', lambda w: f.suitcase(w, 1, M), (.60, .20, .42))
    D('suitcase_flat', lambda w: f.suitcase(w, 0, M, True), (.76, .5, .24))
    D('suitcase_small', lambda w: f.suitcase(w, 2, M, True), (.44, .32, .15))
    D('bar', f.bar_counter, (1.0, .66, 1.12))
    D('bottles', f.bottle_shelf)
    D('range', f.kitchen_range, (1.8, .86, 2.6))
    D('steel_table', f.steel_table, (1.8, .7, .9))
    D('fridge', f.fridge, (.78, .72, 1.72))
    D('fridge_open', lambda w: f.fridge(w, 'open'), (.78, .72, 1.72))
    D('sandbags', t.sandbags, (2.2, .4, .75))
    D('sandbags_low', lambda w: t.sandbags(w, 1.7, 3, 5), (1.7, .4, .56))
    D('sleeping_bag', t.sleeping_bag, (.8, 2.0, .2))
    D('mattress', t.mattress, (.95, 2.0, .2))
    D('jerrycan', t.jerrycan, (.34, .16, .5))
    D('radio', t.radio)
    D('map_table', t.map_table, (2.1, 1.0, .82))
    D('ammo', t.ammo, (.95, .5, .9))
    D('candles', t.candles)
    D('locker', lambda w: f.locker(w, 3, f.GREENISH, -1), (1.26, .5, 1.85))
    D('locker_open', lambda w: f.locker(w, 3, f.GREENISH, 1), (1.26, .5, 1.85))
    D('desk', t.desk, (1.7, .8, .78))
    D('safe', t.safe, (.74, .66, 1.15))
    D('safe_open', lambda w: t.safe(w, 'open'), (.74, .66, 1.15))
    D('billiards', t.billiards, (1.45, 2.6, .86))
    for i in range(3):
        D(f'bookcase{i}', lambda w, i=i: t.bookcase(w, i + 1, (.95, .75, .45)[i]))
    D('papers0', t.papers)
    D('papers1', lambda w: t.papers(w, 3))
    D('fireplace', t.fireplace)
    D('coats', t.coats, (1.7, .5, 1.7))
    D('stall', t.stall)
    D('embers', t.embers)
    D('scrap', t.scrap)
    D('scrap_big', lambda w: t.scrap(w, 5, 1.35))
    D('scrap_small', lambda w: t.scrap(w, 9, .62))
    D('cable', t.cable)
    D('cable_long', lambda w: t.cable(w, 4, 5.5))
    D('telescope', t.telescope)
    D('parasol', t.parasol)
    D('crate', t.bench_table, (.62, .46, .36))
    for k in range(1, 5):
        for i in range(1, 15):
            D(f'n{k * 100 + i}', lambda w, n=k * 100 + i: t.plate(w, n))
    # All of them now, while the scene is still empty: joining parts is slow in a full one.
    for name in list(d.make):
        d._piece(name)
    # Flat against the wall: stops shots, but nobody has to walk round it.
    d.boxes['radiator'] = [(*b[:4], 1) for b in d.boxes['radiator']]


class Room:
    """A room in its own terms: u runs from one corner to the east (west if sx is -1), v to the north (south if
    sy is -1). Yaws and sides are those of the room, so mirrored rooms are furnished with the same lines."""

    def __init__(self, d, rect, z, sx=1, sy=1, shade=1.0, seed=0):
        x0, y0, x1, y1 = rect
        self.d, self.z, self.sx, self.sy, self.shade = d, z, sx, sy, shade
        self.x, self.y = (x0 if sx > 0 else x1), (y0 if sy > 0 else y1)
        self.w, self.h = x1 - x0, y1 - y0
        self.r = random.Random(f'{rect} {z:.0f} {seed}')
        a, b = (0 if c in (0, 20) else .1 for c in ((x0, x1) if sx > 0 else (x1, x0)))
        c, e = (0 if q in (0, 36) else .1 for q in ((y0, y1) if sy > 0 else (y1, y0)))
        self.face = {'W': a, 'E': self.w - b, 'S': c, 'N': self.h - e}

    def xy(self, u, v):
        return self.x + self.sx * u, self.y + self.sy * v

    def yaw(self, a):
        a = a if self.sx > 0 else -a
        return a if self.sy > 0 else 180 - a

    def put(self, name, u, v, yaw=0.0, z=0.0, **k):
        k.setdefault('shade', self.shade)
        self.d.put(name, *self.xy(u, v), self.z + z, self.yaw(yaw), **k)

    def wall(self, name, side, at, z=0.0, off=0.0, turn=0, **k):
        """A piece with its back to a wall of the room; at: how far along it."""
        self.d._piece(name)
        s = self.d.size[name][1]
        o = (s / 2 + .015 if s else 0) + off
        c = self.face[side]
        u, v = {'N': (at, c - o), 'S': (at, c + o), 'E': (c - o, at), 'W': (c + o, at)}[side]
        self.put(name, u, v, YAW[side] + turn, z, **k)

    def lamp(self, u, v, z, color=WARM, power=4.0, reach=7):
        self.d.lamp(*self.xy(u, v), self.z + z, color, power, reach)

    def globe(self, u, v, color=WARM, power=4.0, lit=True):
        """A hanging lamp, and its light."""
        self.put('lamp_globe', u, v, 0, HIGH, solid=False)
        if lit:
            self.lamp(u, v, HIGH - .95, color, power)

    def works(self, u, v, yaw=0, color=CAMP, power=6.0):
        self.put('lamp_works', u, v, yaw, HIGH, solid=False)
        self.lamp(u, v, HIGH - 1.55, color, power, 8)

    def fire(self, u, v, k=1.0):
        self.d.fire(*self.xy(u, v), self.z, k)

    def case(self, u, v, yaw=0, kind='case'):
        self.d.case(*self.xy(u, v), self.z, self.yaw(yaw), kind)

    def picture(self, name, width, side, at, z, h=None, tint=None, lift=.014):
        """A picture from the sign atlas on a wall, or on the floor (side 'F') or the ceiling ('C') with at = (u, v)."""
        w = self.d.w
        if side in 'FC':
            x, y = self.xy(*at)
            up = (0, 1, 0)
            w.decal(name, width, (x, y, self.z + (0 if side == 'F' else HIGH) + z), (0, 0, 1 if side == 'F' else -1), up=up, h=h, tint=tint, lift=lift)
            return
        c = self.face[side]
        u, v = {'N': (at, c), 'S': (at, c), 'E': (c, at), 'W': (c, at)}[side]
        n = {'N': (0, -1), 'S': (0, 1), 'E': (-1, 0), 'W': (1, 0)}[side]
        w.decal(name, width, (*self.xy(u, v), self.z + z), (n[0] * self.sx, n[1] * self.sy, 0), h=h, tint=tint, lift=lift)


# ------------------------------------------------------------------ guest rooms
def bathroom(r, tub, basin, toilet, z=0):
    """Each: (side of the room's own faces or None, u, v, yaw)."""
    r.put('bathtub', *tub)
    r.put('washbasin', *basin)
    r.put('toilet', *toilet)


def twin(r, bed='bed', blanket='#8e2f33', cloth=None, sash=True, chair='armchair', wardrobe='wardrobe', wall=0):
    """The rooms on both sides of the corridors, 5 x 6 m: windows at u = 0, the bed at v = 0, the bath at the back."""
    j = r.r
    r.put(bed, 1.55, 1.17, 180, tint=blanket, scale=.95)
    r.wall('nightstand', 'S', .38)
    r.wall('nightstand', 'S', 2.68)
    if wall is not None:
        r.wall(f'painting{wall}', 'S', 1.52, z=.28)
    r.wall(wardrobe, 'N', 2.95)
    r.put(chair, .85, 5.05, 40 + j.uniform(-14, 14), tint=cloth or blanket)
    r.put('table_side', 1.72, 5.42, j.uniform(-9, 9))
    r.put('rug', 2.05, 3.35, j.uniform(-7, 7))
    for v in (1.5, 4.5):
        r.wall('curtain' if j.random() < .5 else 'curtain_b', 'W', v, tint=cloth or blanket, solid=False)
        if sash:
            r.wall('radiator', 'W', v)
    bathroom(r, (4.0, .52, 180), (4.9, 2.18, -90), (4.9, 1.38, -90))


def shut(d, letter, k, at, number):
    """The locked door of a room nobody can enter: a leaf in its frame on the corridor's wall."""
    side, x, y = at
    d.w.zone = HALL
    for name, off in (('door', .012), ('casing', 0)):
        n = {'N': (0, -1), 'S': (0, 1), 'E': (-1, 0), 'W': (1, 0)}[side]
        d.put(name, x + n[0] * off, y + n[1] * off, S * k, YAW[side], solid=False)
    numbered(d, k, at, number)


def numbered(d, k, at, number, off=.86):
    side, x, y = at
    dx, dy = {'N': (off, 0), 'S': (off, 0), 'E': (0, off), 'W': (0, off)}[side]
    d.put(f'n{number}', x + dx, y + dy, S * k + 1.62, YAW[side], solid=False)


def doors(d, DOORS, OPENED):
    """Frames, numbers and shut doors along the corridors of the guest floors."""
    for k, letters in OPENED.items():
        for i, (n, (axis, c, at)) in enumerate(sorted(DOORS.items())):
            side = {5: 'W', 13: 'W', 15: 'E'}[c] if axis == 'y' else {30: 'N', 9: 'S'}[c]
            wall = c + {'W': .1, 'E': -.1, 'N': -.1, 'S': .1}[side]
            x, y = (wall, at) if axis == 'y' else (at, wall)
            number = (k - 1) * 100 + i + 1
            if n in letters:
                d.w.zone = HALL
                if n not in 'MN':
                    d.put('casing_wide', x, y, S * k, YAW[side], solid=False)
                numbered(d, k, (side, x, y), number, 1.05 if n == 'M' else .86)
            else:
                shut(d, n, k, (side, x, y), number)


def corridors(d, k, lit, shade=1.0, cloth='#8e2f33'):
    """Runners, lamps, paintings and small furniture in the corridors of a guest floor."""
    w = d.w
    w.zone = HALL
    z = S * k
    red = 'runner' if k % 2 == 0 else 'runner2'
    lane(w, red, (6, 9.6), (6, 29.6), 1.25, z)
    lane(w, red, (14, 9.6), (14, 35.4), 1.25, z)
    lane(w, red, (7.0, 10.5), (13.0, 10.5), 1.25, z + .002)
    lane(w, red, (7.0, 25.0), (13.0, 25.0), 1.25, z + .002)
    r = random.Random(k)
    lamp = 'wall_lamp' if lit else 'wall_lamp_dead'
    for side, x, y, on in (('W', 5.1, 12.05, 1), ('W', 5.1, 20.3, 1), ('W', 5.1, 26.6, 1), ('E', 14.9, 11.5, 1), ('E', 14.9, 17.4, 1), ('E', 14.9, 22.5, 1), ('E', 14.9, 34.6, 1), ('S', 7.6, 9.1, 0), ('S', 12.0, 9.1, 1)):
        d.put(lamp if on or not lit else 'wall_lamp_dead', x, y, z, YAW[side], shade=shade)
        if lit and on:
            n = {'S': (0, .5), 'E': (-.5, 0), 'W': (.5, 0)}[side]
            d.lamp(x + n[0], y + n[1], z + 1.95, WARM, 2.6, 6)
    for i, (side, x, y) in enumerate((('W', 5.1, 15.4), ('W', 5.1, 24.6), ('E', 14.9, 15.2), ('E', 14.9, 21.4), ('E', 14.9, 27.1), ('S', 11.0, 9.1))):
        name = f'painting{(i + k) % 3}' if r.random() > .25 else 'painting_askew'
        d.put(name, x, y, z, YAW[side], shade=shade, solid=False)


def lane(w, name, a, b, width, z):
    """A carpet runner on the floor between two points, along x or along y."""
    k = 1 if a[0] == b[0] else 0
    lo, hi, c, h = min(a[k], b[k]), max(a[k], b[k]), a[1 - k], width / 2
    n = max(1, round((hi - lo) / width))
    for i in range(n):
        p, q = lo + (hi - lo) * i / n, lo + (hi - lo) * (i + 1) / n
        corners = ((c - h, p), (c + h, p), (c + h, q), (c - h, q)) if k else ((p, c + h), (p, c - h), (q, c - h), (q, c + h))
        pic(w, name, *[(x, y, z + .010) for x, y in corners])


# ------------------------------------------------------------------ the lobby and the rooms round it
def ground(d):
    w = d.w
    w.zone = HALL
    p = d.put
    # Reception: a counter with a way behind it at both ends, keys, a sign.
    for i in range(4):
        p('reception', 14.66 + i, 27.2)
    p('reception_corner', 18.52, 27.2, 0, 90)
    p('reception', 18.52, 28.06, 0, 90)
    p('key_rack', 15.55, 29.9)
    p('books', 14.6, 27.15, 1.1, 14, solid=False)
    p('vase_brass', 16.9, 27.05, 1.1, solid=False)
    p('papers0', 16.2, 28.6)
    p('papers1', 15.6, 25.6)
    p('suitcase', 17.7, 26.45, 0, 12, tint='#6b4a35')
    p('suitcase_mid', 18.35, 26.3, 0, -20, tint='#2f4a55')
    p('wall_lamp', 13.1, 28.4, 0, 90)
    d.lamp(13.7, 28.4, 1.95, WARM, 4.0)
    p('wall_lamp', 18.9, 29.9)
    d.lamp(18.9, 29.3, 1.95, WARM, 3.0)
    hanging_sign(w, 'reception', 16.4, 24.6, 2.62, 2.3)
    lane(w, 'runner', (19.9, 18), (11.05, 18), 2.4, 0)
    # A place to wait, in front of the shut gate.
    p('rug_flat', 16.6, 14.5, 0, 4)
    p('sofa_long', 16.5, 12.75, 0, 178)
    p('sofa_short', 16.8, 16.35, 0, 6, tint='#8e2f33')
    p('lounge_chair', 14.35, 14.4, 0, 74)
    p('armchair', 18.85, 14.6, 0, -82, tint='#2f6468')
    p('table_round', 16.6, 14.55, 0, 20)
    p('vase_white', 16.8, 14.7, .492, solid=False, tint='#e9e1cf')
    p('books', 16.35, 14.4, .492, 40, solid=False)
    p('plant_tall', 19.4, 15.0, 0, 30)
    p('plant_tall', 19.4, 21.0, 0, 200)
    p('plant_broad', 12.42, 12.62, 0, 110)
    p('plant_broad', 12.42, 23.4, 0, 20)
    # Luggage that nobody came back for.
    p('trolley', 17.9, 21.6, 0, 32)
    p('suitcase', 17.9, 21.6, .30, 32, tint='#7a4a30', solid=False)
    p('suitcase_flat', 16.8, 22.3, 0, 70, tint='#8e2f33')
    p('suitcase_mid', 17.0, 21.1, 0, 110, tint='#a08a62')
    p('suitcase_small', 16.82, 22.32, .25, 40, tint='#2f4a55', solid=False)
    p('suitcase', 18.8, 22.6, 0, -40, tint='#4f573f')
    p('bench', 14.0, 21.9, 0, -90, tint='#843731')
    p('chandelier', 16.5, 18, 6.5)
    d.lamp(16.5, 18, 4.4, WARM, 13, 12)
    # West of the stairs.
    p('sofa_short', 7.4, 13.0, 0, 180, tint='#c9943c')
    p('armchair', 9.6, 13.3, 0, 210, tint='#8e2f33')
    p('table_low', 8.4, 14.5, 0, 6)
    p('table_stand', 5.45, 15.4)
    p('vase_brass', 5.45, 15.4, .76, solid=False)
    p('painting1', 5.1, 12.45, 0, 90)
    p('frame_oval', 5.1, 20.7, 1.7, 90, solid=False)
    p('bench', 5.45, 20.9, 0, 90, tint='#5b3d2a')
    p('planter_long', 9.2, 23.6, 0, 0)
    p('wall_lamp', 5.1, 14.6, 0, 90)
    d.lamp(5.7, 14.6, 1.95, WARM, 4.0)
    p('wall_lamp', 5.1, 21.6, 0, 90)
    d.lamp(5.7, 21.6, 1.95, WARM, 4.0)
    p('sideboard', 11.8, 9.36, 0, 180)
    p('vase_tall', 11.0, 9.4, .68, solid=False, tint='#2f6468')
    p('vase_tall', 11.3, 9.36, .68, 30, solid=False, tint='#c9943c')
    p('painting2', 12.6, 9.1, 0, 180)
    p('wall_lamp', 6.6, 9.1, 0, 180)
    d.lamp(6.6, 9.7, 1.95, WARM, 4.0)
    p('wall_lamp', 13.6, 9.1, 0, 180)
    d.lamp(13.6, 9.7, 1.95, WARM, 4.0)
    # Signs.
    w.decal('ballroom', 1.7, (6.5, 9.1, 2.62), (0, 1, 0))
    hanging_sign(w, 'bar', 17.85, 9.75, 2.45, .95, yaw=90)
    board(w, 'order', .62, 10, 26.0, 1.45)
    board(w, 'floor0', .66, 10, 25.9, 2.58)
    w.decal('acqua', 3.3, (16.6, 29.9, 2.62), (0, -1, 0))
    # Under the stairs somebody hid what they could not carry.
    d.case(7.75, 29.3, 0, -24)
    p('crate', 9.3, 29.35, 0, 8)
    p('jerrycan', 9.25, 28.8, 0, 30, tint='#4f573f')
    w.decal('staff', .8, (5.1, 25.4, 1.9), (1, 0, 0))
    w.decal('leak1', 1.2, (5.1, 18.6, 1.9), (1, 0, 0), h=2.2)
    w.decal('leak0', 1.4, (15.0, 9.1, 1.9), (0, 1, 0), h=2.2)
    barricade(w, 13.5)

    w.zone = SIDE
    office = Room(d, (15, 30, 20, 36), 0)
    office.put('desk', 2.3, 3.3, 180)
    office.put('easy_chair', 2.3, 4.3, 14, tint='#6e2a26')
    office.put('school_chair', 1.5, 1.9, 170, tint='#273b5b')
    office.wall('safe', 'N', 4.2, off=.05)
    office.case(4.2, 5.3, 0, 'safe')
    office.wall('bookcase1', 'W', 1.6)
    office.wall('locker', 'W', 5.1)
    office.put('papers0', 2.6, 2.2, 30)
    office.put('papers1', 3.4, 4.3)
    office.wall('painting0', 'E', 3.0)
    office.wall('curtain', 'E', 1.5, tint='#66744c', solid=False)
    office.wall('curtain_b', 'E', 4.5, tint='#66744c', solid=False)
    office.put('lamp_globe', 2.3, 3.0, 0, HIGH)
    office.lamp(2.3, 3.0, 2.1, WARM, 6)

    cloak = Room(d, (0, 12, 5, 18), 0)
    cloak.put('coats', 2.6, 4.6, 0)
    cloak.put('coats', 2.6, 3.4, 4)
    cloak.wall('shelf_wide', 'N', 1.6)
    cloak.wall('shelf_oak', 'S', 3.6)
    cloak.put('suitcase', .9, 3.0, 80, tint='#7a4a30')
    cloak.put('suitcase_flat', .8, 2.2, 10, tint='#2f4a55')
    cloak.put('suitcase_mid', 1.5, 5.4, .0, 1.15, tint='#8e2f33', solid=False)
    cloak.put('suitcase_small', .9, 5.5, 0, .86, tint='#a08a62', solid=False)
    cloak.put('suitcase', 1.6, .55, 170, tint='#4f573f')
    cloak.case(.75, .75, 20)
    cloak.globe(2.4, 2.2, power=4)

    wash = Room(d, (0, 18, 5, 24), 0)
    for i in range(3):
        wash.wall('stall', 'S', .62 + i * 1.09)
    for u in (1.1, 2.2, 3.3):
        wash.wall('washbasin', 'N', u)
    wash.picture('leak2', 1.6, 'E', 2.0, 2.0, h=2.2)
    wash.picture('oil', 1.5, 'F', (2.4, 3.1), 0)
    wash.globe(2.4, 3.6, color='#e8f2df', power=4)

    pantry = Room(d, (0, 24, 5, 30), 0)
    pantry.wall('shelf_wide', 'W', 4.0)
    pantry.wall('shelf_wide', 'S', 1.7)
    pantry.wall('shelf_tall', 'N', 4.3)
    pantry.wall('shelf_tall', 'S', 3.6)
    pantry.put('ammo', 4.2, 4.6, 80)
    pantry.put('crate', 1.9, 3.0, 20)
    pantry.put('crate', 1.7, 3.5, 70, z=0)
    pantry.put('crate', 1.85, 3.2, 40, z=.36, solid=False)
    pantry.case(.7, 2.0, 90)
    pantry.works(2.6, 2.8, power=5)

    cook = Room(d, (0, 30, 13, 36), 0)
    for u in (4.4, 6.25, 8.1):
        cook.put('range', u, 3.05, 180)
    for u in (4.4, 8.1):
        cook.put('steel_table', u, 2.2, 0)
    cook.wall('fridge', 'W', .75)
    cook.wall('fridge_open', 'W', 1.75)
    cook.case(.45, .75, 90, 'fridge')
    cook.wall('steel_table', 'N', 4.0)
    cook.wall('steel_table', 'N', 7.5)
    cook.wall('steel_table', 'S', 10.6)
    cook.wall('shelf_wide', 'S', 7.2)
    cook.put('ammo', 11.9, 5.3, 12)
    cook.put('crate', 10.6, 4.4, 30)
    cook.picture('oil', 2.0, 'F', (6.2, 4.2), 0)
    cook.picture('soot', 2.2, 'N', 9.5, 1.6, h=2.6)
    cook.globe(3.0, 4.4, power=5)
    cook.globe(9.4, 4.4, power=5)

    # The ballroom: the big lamp came down in the middle of the dance.
    ball = Room(d, (0, 0, 13, 9), 0)
    ball.put('piano', 1.5, 6.75, 112, z=.55)
    ball.put('curtain_stage', 3.32, 4.5, 90, tint='#7a1f26', solid=False)
    ball.put('chandelier_down', 8.3, 4.3, 25)
    ball.put('chandelier', 10.9, 4.6, 0, z=6.5)
    ball.lamp(10.9, 4.6, 4.4, WARM, 12, 12)
    for u in (1.5, 4.5, 8.5, 11.5):
        ball.wall('curtain_tall', 'S', u, tint='#7a1f26', solid=False)
    for u, v, seats, on in ((7.1, 7.2, (60, 170, 290), 1), (11.9, 6.2, (20, 140, 250), 1), (6.0, 1.6, (110, 230), 1), (11.7, 1.5, (0, 95, 200), 1)):
        party(ball, u, v, seats)
    ball.put('dining_chair', 5.2, 6.4, 0, .24, tilt=(90, 0), tint='#6e2a26', solid=False)
    ball.put('dining_chair', 9.2, 1.9, 60, .24, tilt=(-90, 0), tint='#6e2a26', solid=False)
    ball.put('radio', 2.5, 2.0, 70, z=.55)
    ball.case(1.0, 1.6, 90)
    ball.put('wall_lamp', 6.5, 8.9, 0)
    ball.lamp(6.5, 8.4, 1.95, WARM, 4)
    ball.picture('ring0', 3.0, 'F', (8.6, 4.2), .001)
    ball.lamp(1.6, 4.5, 3.6, '#ffb070', 8, 9)

    # The bar next to the corner that fell.
    w.zone = TORN
    bar = Room(d, (13, 0, 20, 9), 0)
    bar.wall('bottles', 'W', 7.45)
    bar.wall('bottles', 'W', 1.9)
    for v in (6.05, 7.05, 8.05):
        bar.put('bar', 1.72, v, 90)
    for v in (6.0, 6.8, 7.9):
        bar.put('bar_stool', 2.55, v, -90 + bar.r.uniform(-30, 30))
    bar.put('table_cafe', 4.4, 7.4, 10)
    bar.put('dining_chair', 4.2, 6.6, 165, tint='#66744c')
    bar.put('dining_chair', 5.25, 7.6, -80, tint='#66744c')
    bar.put('table_cafe', 2.4, 2.8, 40)
    bar.put('dining_chair', 2.3, 3.7, 0, tint='#66744c')
    bar.put('dining_chair', 3.2, 2.4, 0, .24, tilt=(90, 0), tint='#66744c', solid=False)
    bar.put('candles', 4.4, 7.4, 0, z=.75, solid=False)
    bar.lamp(4.4, 7.4, 1.25, EMBER, 1.6, 4)
    bar.put('lamp_globe', 1.75, 6.5, 0, HIGH)
    bar.put('lamp_globe', 1.75, 7.6, 0, HIGH)
    bar.lamp(1.9, 7.0, 2.1, '#ffb870', 6, 8)
    bar.wall('frame_tall', 'S', 1.4, z=1.7)


def party(r, u, v, seats, name='table_cafe', chair='dining_chair', tint='#6e2a26'):
    """A table with chairs at the given angles."""
    r.put(name, u, v, r.r.uniform(0, 90))
    for a in seats:
        q = a + r.r.uniform(-9, 9)
        s = .84 + r.r.uniform(0, .16)
        r.put(chair, u + s * math.sin(math.radians(q)), v - s * math.cos(math.radians(q)), q + 180 + r.r.uniform(-16, 16), tint=tint)


def hanging_sign(w, name, x, y, z, width, yaw=0):
    """A board on two rods, written on both sides."""
    x0, y0, pw, ph = w.atlas[name]
    h = width * ph / pw
    with w.at(x, y, z, yaw):
        w.b('plain', (width + .06, .05, h + .06), (0, 0, 0), tint=rgb('#1c1a19'), bevel=0, solid=False)
        for s in (-1, 1):
            w.decal(name, width, (0, s * .025, 0), (0, s, 0), lift=.006)
            w.b('steel', (.02, .02, .5), (s * width * .4, 0, h / 2 + .27), bevel=0, solid=False)


def board(w, name, width, x, y, z):
    """A sign on a dark board that looks south."""
    x0, y0, pw, ph = w.atlas[name]
    w.b('plain', (width + .05, .03, width * ph / pw + .05), (x, y - .03, z), tint=rgb('#1c1a19'), bevel=0, solid=False)
    w.decal(name, width, (x, y - .045, z), (0, -1, 0), lift=.006)


def barricade(w, y):
    """Planks and a door nailed over one of the gates."""
    r = random.Random(3)
    zone, w.zone = w.zone, HALL
    for i, (z, a) in enumerate(((.35, 3), (.85, -5), (1.30, 7), (1.78, -3), (2.25, 5))):
        w.b('planks', (.045, 2.7 + r.uniform(-.2, .3), .24), (19.93 - .02 * (i % 2), y + r.uniform(-.1, .1), z), rot=(a, 0, 0), tint=(.72, .58, .46), bevel=0, solid=False)
    w.b('planks', (.045, .24, 2.6), (19.86, y - .5, 1.3), rot=(4, 0, 0), tint=(.62, .5, .4), bevel=0, solid=False)
    w.solid((.3, 2.3, 2.6), (19.95, y, 1.3), 0, 2)
    w.zone = zone


# ------------------------------------------------------------------ the gallery
def gallery(d):
    w = d.w
    w.zone = HALL
    p = d.put
    z = S
    for y in (13.6, 22.4):
        p('sofa_short', 1.0, y, z, 90, tint='#2f6468')
        p('table_low', 2.4, y, z, 90)
        p('easy_chair', 3.7, y, z, -86, tint='#c9943c')
    p('books', 2.4, 13.4, z + .39, 70, solid=False)
    p('vase_white', 2.4, 22.6, z + .39, solid=False, tint='#cfd8d2')
    p('rug_flat', 2.4, 18, z, 90)
    for y in (16.0, 20.0):
        p('wall_lamp', 0, y, z, 90)
        d.lamp(.6, y, z + 1.95, WARM, 4.0)
    p('painting0', 5.1, 25.6, z, 90)
    p('table_stand', 6.64, 28.9, z)
    p('succulent', 6.64, 28.9, z + .76, solid=False)
    p('sofa_long', 18.6, 26.6, z, -90)
    p('table_low', 16.9, 26.7, z, 90)
    p('armchair', 15.3, 26.1, z, 70, tint='#8e2f33')
    p('armchair', 15.4, 27.6, z, 112, tint='#8e2f33')
    p('plant_broad', 19.2, 24.7, z, 60)
    p('plant_tall', 14.1, 24.42, z, 10)
    p('plant_broad', .8, 11.0, z, 200)
    p('wall_lamp', 13.1, 28.6, z, 90)
    d.lamp(13.7, 28.6, z + 1.95, WARM, 4.0)
    p('wall_lamp', 19.2, 29.9, z)
    d.lamp(19.2, 29.3, z + 1.95, WARM, 3.0)
    p('bench', 14.6, 9.4, z, 180, tint='#5b3d2a')
    p('table_stand', 18.6, 9.4, z)
    p('vase_brass', 18.6, 9.4, z + .76, solid=False)
    p('wall_lamp', 13.6, 9.1, z, 180)
    d.lamp(13.6, 9.7, z + 1.95, WARM, 4.0)
    p('wall_lamp', 19.2, 9.1, z, 180)
    w.decal('restaurant', 1.7, (6.0, 29.9, z + 2.72), (0, -1, 0))
    w.decal('cards', 1.6, (17.5, 29.9, z + 2.60), (0, -1, 0))
    w.decal('up', .7, (13.1, 26.7, z + 1.6), (1, 0, 0))

    w.zone = SIDE
    lib = Room(d, (0, 24, 5, 30), z)
    for i, u in enumerate((.72, 1.95, 3.18, 4.25)):
        lib.wall(f'bookcase{i % 3}', 'S', u)
    for i, u in enumerate((.72, 1.95, 3.18)):
        lib.wall(f'bookcase{(i + 1) % 3}', 'N', u)
    lib.put('easy_chair', 1.2, 3.0, 70, tint='#66744c')
    lib.put('lounge_chair', 3.1, 2.4, -120)
    lib.put('table_side', 2.1, 3.6, 12)
    lib.put('candles', 2.1, 3.6, 0, z=.551, solid=False)
    lib.lamp(2.1, 3.6, 1.05, EMBER, 1.6, 4)
    lib.put('books', 2.6, 1.4, 35, solid=False)
    lib.put('books', 1.6, 4.5, -60, solid=False)
    lib.put('papers1', 2.6, 3.0)
    lib.put('rug', 2.3, 2.9, 4)
    lib.wall('curtain', 'W', 1.5, tint='#66744c', solid=False)
    lib.wall('curtain_b', 'W', 4.5, tint='#66744c', solid=False)
    lib.globe(2.5, 3.0, power=4)
    lib.case(4.4, 5.2, -80)

    dine = Room(d, (0, 30, 13, 36), z)
    for u, v, seats in ((2.4, 1.8, (0, 90, 180, 270)), (2.4, 4.4, (100, 180, 280)), (5.4, 4.5, (0, 100, 200)), (8.4, 4.5, (80, 150, 215)), (8.6, 1.7, (95, 300)), (11.4, 4.4, (0, 115))):
        party(dine, u, v, seats, tint='#2f4a55')
    dine.wall('sideboard', 'S', 10.9)
    dine.put('vase_white', 10.4, .4, 0, z=.68, solid=False, tint='#e9e1cf')
    dine.put('books', 11.4, .38, 0, z=.68, solid=False)
    dine.put('dining_chair', 6.9, 3.0, 40, .24, tilt=(90, 0), tint='#2f4a55', solid=False)
    for u in (2.5, 5.5, 9.5):
        dine.wall('curtain', 'N', u, tint='#a08a62', solid=False)
    for v in (1.5, 4.5):
        dine.wall('curtain_b', 'W', v, tint='#a08a62', solid=False)
    dine.put('chandelier_small', 5.4, 2.9, 0, z=HIGH)
    dine.lamp(5.4, 2.9, 1.9, WARM, 7, 8)
    dine.globe(10.6, 3.0, power=5)
    dine.wall('painting2', 'S', 8.2)
    dine.case(12.3, 5.3, 0)

    cards = Room(d, (15, 30, 20, 36), z)
    cards.put('billiards', 2.6, 3.4, 86)
    cards.put('lamp_globe', 2.0, 3.4, 0, HIGH)
    cards.put('lamp_globe', 3.2, 3.4, 0, HIGH)
    cards.lamp(2.6, 3.4, 2.05, '#ffe0a0', 7, 7)
    cards.put('table_cafe', 4.1, 5.2, 10)
    cards.put('dining_chair', 3.3, 5.35, 90, tint='#66744c')
    cards.put('lounge_chair', .95, 5.2, 130)
    cards.wall('bookcase2', 'W', 4.1)
    cards.put('bar_stool', 4.55, 2.6, -100)
    cards.wall('frame_tall', 'S', 4.1, z=1.7)
    cards.wall('curtain', 'E', 1.5, tint='#2f5a40', solid=False)
    cards.wall('curtain_b', 'E', 4.5, tint='#2f5a40', solid=False)

    # The smoking room lost its wall: two chairs still look at the valley.
    w.zone = TORN
    smoke = Room(d, (13, 0, 20, 9), z)
    smoke.put('lounge_chair', 5.95, 7.7, 58)
    smoke.put('easy_chair', 4.4, 8.05, 24, tint='#6e2a26')
    smoke.put('table_side', 5.3, 8.35, 5)
    smoke.put('candles', 5.3, 8.35, 0, z=.551, solid=False)
    smoke.lamp(5.3, 8.3, 1.1, EMBER, 1.6, 4)
    smoke.wall('bottles', 'W', 7.6)
    smoke.wall('painting_askew', 'N', 1.4)
    smoke.picture('up', .8, 'W', 5.9, 1.7)


# ------------------------------------------------------------------ floor 1: the camp of the rivals
def camp(d, ROOMS):
    w, z = d.w, S * 2
    corridors(d, 2, True)
    board(w, 'floor1', .66, 10, 25.9, z + 2.58)
    w.decal('eye', 1.3, (5.1, 17.4, z + 1.7), (1, 0, 0))
    p = d.put
    p('sandbags_low', 13.3, 20.4, z, 90)
    p('sandbags_low', 6.7, 15.2, z, 90)
    p('ammo', 5.55, 24.0, z, 90)
    p('jerrycan', 5.45, 23.2, z, 80, tint='#8a3a2c')
    p('crate', 14.5, 12.3, z, 15)
    p('candles', 14.5, 12.3, z + .36, solid=False)

    w.zone = R1
    hq = Room(d, ROOMS['M'], z)
    hq.put('map_table', 3.5, 3.0, 6)
    hq.put('radio', 4.2, 3.15, -14, z=.815, solid=False)
    hq.put('school_chair', 2.6, 1.9, 200, tint='#273b5b')
    hq.put('school_chair', 3.6, 4.1, -10, tint='#273b5b')
    hq.works(3.5, 3.0, power=8)
    hq.put('sleeping_bag', 1.25, 6.4, 90, tint='#4f573f')
    hq.put('sleeping_bag', 1.25, 5.3, 84, tint='#8a5a2c')
    hq.put('sleeping_bag', 1.2, .75, 90, tint='#2f4a55')
    hq.put('sofa_long', 6.3, 3.0, -90)
    hq.put('ammo', 6.3, 5.2, 90)
    hq.put('ammo', 5.35, .5, 4)
    hq.put('jerrycan', 6.55, .4, 20, tint='#8a3a2c')
    hq.put('jerrycan', 6.55, .75, -10, tint='#4f573f')
    hq.case(.8, 8.2, 20)
    hq.picture('tally', 1.1, 'W', 5.9, 1.55)
    hq.picture('eye', 1.6, 'W', 3.0, 1.75)
    hq.wall('curtain', 'S', 1.5, tint='#6b4a35', solid=False)
    hq.wall('curtain_b', 'S', 4.5, tint='#6b4a35', solid=False)
    bathroom(hq, (5.5, 8.42, 0), (4.1, 7.3, 90), (6.9, 7.1, -90))

    w.zone = TORN
    post = Room(d, ROOMS['N'], z)
    post.put('sandbags', 2.6, 6.75, 0)
    post.put('bed_bare', 4.55, 7.62, -84, tint='#6b4a35')
    post.picture('up', .8, 'W', 7.6, 1.7)
    post.wall('painting_askew', 'N', 3.6)

    w.zone = R1
    post = Room(d, ROOMS['J'], z, -1, 1)
    twin(post, 'bed_bare', '#6b5a3a', sash=False, chair='easy_chair', wardrobe='wardrobe_open')
    post.case(4.45, 5.4, -90)
    post.globe(2.3, 3.4, power=4)

    nest = Room(d, ROOMS['H'], z, -1, 1)
    nest.put('sandbags_low', 1.35, 5.4, 0)
    nest.put('bed_bare', 1.55, 1.17, 180, tint='#4f573f', scale=.95)
    nest.put('ammo', 2.9, .42, 180)
    nest.put('sleeping_bag', 2.9, 4.9, 84, tint='#8a5a2c')
    nest.put('jerrycan', 3.9, 5.6, 0, tint='#8a3a2c')
    nest.put('papers1', 2.6, 3.0)
    for v in (1.5, 4.5):
        nest.wall('curtain', 'W', v, tint='#6b4a35', solid=False)
    bathroom(nest, (4.0, .52, 180), (4.9, 2.18, -90), (4.9, 1.38, -90))
    nest.works(2.4, 3.2, power=5)

    chief = Room(d, ROOMS['F'], z, -1, 1)
    twin(chief, 'bed', '#8e2f33', sash=False, chair='lounge_chair', wall=1)
    chief.put('suitcase_flat', 1.5, 2.75, 5, tint='#7a4a30')
    chief.globe(2.4, 3.3, power=4.5)
    chief.case(2.95, 5.45, 0, 'wardrobe')

    store = Room(d, ROOMS['I'], z, 1, -1)
    store.wall('shelf_wide', 'S', 1.4)
    store.put('ammo', .7, 5.3, 0)
    store.put('ammo', .75, 4.6, 8)
    store.put('ammo', 1.9, 5.4, 88)
    store.put('jerrycan', 2.6, 5.6, 0, tint='#8a3a2c')
    store.put('jerrycan', 2.98, 5.62, 8, tint='#8a3a2c')
    store.put('jerrycan', 2.75, 5.3, -6, tint='#4f573f')
    store.put('mattress', 2.2, 2.8, 86, tint='#8a5a2c')
    store.put('crate', 1.0, 2.6, 25)
    store.put('candles', 1.0, 2.6, 0, z=.36, solid=False)
    store.case(3.6, 5.5, 180)
    store.works(2.2, 3.4, power=5)
    bathroom(store, (4.0, .52, 180), (4.9, 2.18, -90), (4.9, 1.38, -90))

    cache = Room(d, ROOMS['K'], z)
    cache.wall('locker', 'W', 1.5)
    cache.case(.25, 1.5, 90, 'locker')
    cache.wall('safe', 'N', 1.75)
    cache.case(1.75, 2.5, 0, 'safe')
    cache.wall('shelf_tall', 'S', 1.2)
    cache.wall('shelf_oak', 'S', 2.3)
    cache.put('ammo', 3.4, 2.5, 4)
    cache.case(3.4, .55, 180)
    cache.put('candles', 2.3, .3, 0, z=1.56, solid=False)
    cache.lamp(2.4, 1.0, 1.9, EMBER, 3, 5)

    look = Room(d, ROOMS['B'], z)
    look.put('bed_bare', 1.22, 1.55, 90, tint='#4f573f')
    look.put('table_cafe', 4.0, 4.3, 0)
    look.put('dining_chair', 3.2, 4.4, 80, tint='#6e2a26')
    look.put('dining_chair', 4.8, 4.0, -70, tint='#6e2a26')
    look.put('candles', 4.0, 4.3, 0, z=.747, solid=False)
    look.lamp(4.0, 4.3, 1.4, EMBER, 2.4, 5)
    look.wall('sandbags_low', 'N', 1.5, off=.08)
    look.put('ammo', .5, 4.4, 90)
    for u in (1.5, 4.5):
        look.wall('curtain', 'N', u, tint='#6b4a35', solid=False)
    look.case(2.6, .55, 180)
    bathroom(look, (4.0, .52, 180), (3.1, 1.3, 90), (5.9, 1.2, -90))


# ------------------------------------------------------------------ floor 2: burnt out
def burnt(d, ROOMS):
    w, z = d.w, S * 3
    dark = .52
    corridors(d, 3, False, dark)
    board(w, 'floor2', .66, 10, 25.9, z + 2.58)
    for x, y, n in ((5.1, 22.5, (1, 0, 0)), (14.9, 25.5, (-1, 0, 0)), (14.9, 19.5, (-1, 0, 0)), (5.1, 28.5, (1, 0, 0))):
        w.decal('soot', 2.0, (x, y, z + 2.25), n, h=1.7, lift=.02)
    for x, y in ((6, 21.5), (14, 23), (14, 18.6), (9.2, 25.1), (6.1, 27.8)):
        w.decal('oil', 2.0, (x, y, z), (0, 0, 1), up=(0, 1, 0), lift=.018)
    d.put('door_fallen', 5.1, 22.5, z, 90, shade=dark, solid=False)
    d.put('lamp_works', 6.0, 20.6, z + HIGH, shade=.6)
    d.lamp(6.0, 20.6, z + 1.6, ALARM, 7, 11)
    d.put('lamp_works', 14.0, 27.6, z + HIGH, 40, shade=.6)
    d.lamp(14.0, 27.6, z + 1.6, ALARM, 7, 11)
    d.fire(9.4, 10.6, z)

    w.zone = R2
    for n, sx, sy, bed, extra in (('D', 1, 1, 'bed_broken', 0), ('G', 1, 1, 'bed_broken', 1), ('F', -1, 1, 'bed_broken', 2), ('H', -1, 1, None, 3)):
        r = Room(d, ROOMS[n], z, sx, sy, dark)
        for v in (1.5, 4.5):
            if r.r.random() < .7:
                r.wall('curtain_b', 'W', v, tint='#5a4a3a', solid=False)
            r.wall('radiator', 'W', v)
            r.picture('soot', 1.9, 'W', v, 2.75, h=1.4, lift=.02)
        r.picture('soot', 2.6, 'S', 1.5, 1.7, h=2.9, lift=.02)
        r.picture('soot', 2.2, 'N', 3.0, 1.6, h=2.8, lift=.02)
        r.picture('oil', 3.2, 'F', (1.8, 2.6), 0, lift=.018)
        r.picture('oil', 3.0, 'C', (2.0, 2.4), 0, lift=.018)
        if bed:
            r.put(bed, 1.58, 1.2, 180 + r.r.uniform(-4, 4), tint='#5a3a2a', scale=.95)
            r.wall('nightstand', 'S', 2.72)
        if extra == 1:
            r.wall('wardrobe_open', 'N', 2.95)
        elif extra == 2:
            r.put('wardrobe', 1.2, 5.15, 94, .32, tilt=(84, 0), solid=((1.4, 2.1, .7), (0, -1.0, .1)))
        elif extra == 0:
            r.wall('wardrobe', 'N', 2.95)
            r.case(2.95, 5.45, 0, 'wardrobe')
        if extra == 3:
            r.put('armchair', .9, 5.0, 30, .3, tilt=(-90, 10), tint='#6a5a48', solid=False)
        elif extra != 2:
            r.put('armchair', .8, 5.2, 52, tint='#6a5a48')
        r.put('papers0', 2.9, 3.6)
        bathroom(r, (4.0, .52, 180), (4.9, 2.18, -90), (4.9, 1.38, -90))
    # Fires that never went out.
    ember = Room(d, ROOMS['G'], z, 1, 1, dark)
    ember.fire(2.3, 3.9)
    ember.case(.65, 3.2, 90)
    back = Room(d, ROOMS['F'], z, -1, 1, dark)
    back.fire(.95, 3.35, .85)
    back.case(4.4, 5.4, -90)
    for n, sx, u, v in (('D', 1, 2.3, 3.9), ('H', -1, 2.2, 2.6)):
        Room(d, ROOMS[n], z, sx, 1, dark).fire(u, v, .8)

    salon = Room(d, ROOMS['M'], z, shade=dark)
    salon.put('sofa_long', 3.6, .75, 172)
    salon.put('table_low', 3.5, 2.2, 10)
    salon.put('armchair', 1.2, 2.6, 80, tint='#6a5a48')
    salon.wall('bookcase2', 'W', 4.6)
    salon.wall('bookcase1', 'W', 5.9)
    salon.put('wardrobe', 5.4, 4.0, -98, .32, tilt=(84, 0), solid=((1.4, 2.1, .7), (0, -1.0, .1)))
    salon.picture('soot', 3.0, 'S', 3.0, 1.7, h=3.0, lift=.02)
    salon.picture('soot', 3.0, 'W', 5.2, 1.7, h=3.0, lift=.02)
    salon.picture('soot', 2.6, 'E', 3.0, 1.7, h=3.0, lift=.02)
    salon.picture('oil', 4.0, 'F', (3.4, 3.6), 0, lift=.018)
    salon.picture('oil', 3.6, 'C', (3.4, 3.0), 0, lift=.018)
    salon.fire(4.4, 5.6, 1.25)
    salon.lamp(2.0, 2.0, 1.7, EMBER, 3, 7)
    salon.case(6.3, 1.0, -90)
    salon.put('papers1', 2.2, 5.0)
    bathroom(salon, (5.5, 8.42, 0), (4.1, 7.3, 90), (6.9, 7.1, -90))
    w.zone = TORN
    end = Room(d, ROOMS['N'], z, shade=dark)
    end.put('bed_broken', 3.6, 7.4, -96, tint='#5a3a2a')
    end.picture('soot', 2.6, 'N', 3.4, 1.7, h=3.0, lift=.02)
    end.picture('oil', 2.6, 'F', (2.4, 7.3), 0, lift=.018)
    end.wall('radiator', 'W', 7.4)


# ------------------------------------------------------------------ floor 3: the nest
def nest(d, ROOMS):
    w, z = d.w, S * 4
    corridors(d, 4, False)
    board(w, 'floor3', .66, 10, 25.9, z + 2.58)
    p = d.put
    w.decal('nest', 1.9, (5.1, 17.6, z + 1.6), (1, 0, 0))
    w.decal('nest', 1.6, (13.1, 26.6, z + 1.6), (1, 0, 0))
    p('scrap_small', 5.45, 19.4, z, 0)
    p('scrap_small', 14.6, 29.9, z, 180)
    p('scrap', 9.6, 10.1, z, 10, scale=.8)
    d.lamp(9.6, 10.6, z + 1.0, NEST, 5, 8)
    p('cable', 6.0, 14.2, z + HIGH, solid=False)
    p('cable', 14.0, 21.0, z + HIGH, 70, solid=False)
    p('cable', 10.0, 25.0, z + HIGH, 140, solid=False)
    d.lamp(6.0, 14.2, z + 1.5, NEST, 4, 7)
    d.lamp(14.0, 21.0, z + 1.5, NEST, 4, 7)
    d.lamp(10.0, 24.8, z + 1.5, NEST, 4, 7)
    # Cables run down the hall from here.
    for x, y, a in ((7.05, 15.0, 0), (12.95, 20.4, 90), (12.95, 14.2, 200)):
        p('cable_long', x, y, z - .1, a, solid=False)

    w.zone = R3
    a = Room(d, ROOMS['A'], z)
    a.put('scrap_big', 5.35, 4.4, 0)
    a.lamp(5.0, 4.2, 1.6, NEST, 7, 9)
    a.put('bed_bare', 1.35, 5.0, 90, tint='#4f6b45')
    a.put('cable', 3.4, 4.6, 0, HIGH, solid=False)
    a.wall('wardrobe_open', 'S', 3.85)
    a.case(3.5, 5.45, 0)
    for u in (2.5, 5.5):
        a.wall('curtain_b', 'N', u, tint='#4f6b45', solid=False)
    bathroom(a, (1.3, .52, 180), (.02, 1.7, 90), (2.9, 1.9, -90))

    b = Room(d, ROOMS['B'], z)
    b.put('scrap', 2.6, 4.9, 0)
    b.lamp(2.7, 4.6, 1.5, NEST, 6, 8)
    b.put('armchair', 1.0, 5.2, 50, tint='#4f6b45')
    b.wall('wardrobe', 'S', 1.9)
    b.case(1.9, .45, 180, 'wardrobe')
    b.wall('curtain', 'N', 1.5, tint='#4f6b45', solid=False)
    bathroom(b, (4.0, .52, 180), (3.1, 1.3, 90), (5.9, 1.2, -90))

    c = Room(d, ROOMS['C'], z)
    c.put('bed', 2.9, 1.14, 180, tint='#4f6b45', scale=.95)
    c.wall('nightstand', 'S', 1.75)
    c.wall('nightstand', 'S', 4.1)
    c.wall('wardrobe', 'W', 4.5)
    c.put('scrap_small', 1.5, 5.45, 0)
    c.lamp(1.6, 5.2, 1.0, NEST, 4, 6)
    c.wall('curtain', 'E', 1.5, tint='#4f6b45', solid=False)
    c.wall('radiator', 'E', 1.5)
    c.wall('curtain_b', 'N', 1.75, tint='#4f6b45', solid=False)
    c.put('rug', 2.4, 3.2, 90)
    bathroom(c, (4.0, 5.55, 0), (3.9, 3.1, 180), (5.0, 3.75, -90))

    for n, sy in (('G', 1), ('I', -1)):
        r = Room(d, ROOMS[n], z, 1, sy)
        r.wall('curtain', 'W', 1.5, tint='#4f6b45', solid=False)
        r.wall('curtain_b', 'W', 4.5, tint='#4f6b45', solid=False)
        r.wall('radiator', 'W', 4.5)
        bathroom(r, (4.0, .52, 180), (4.9, 2.18, -90), (4.9, 1.38, -90))
        if n == 'I':
            r.put('scrap', 1.15, 4.7, 0)
            r.lamp(1.4, 4.4, 1.6, NEST, 7, 9)
            r.put('cable', 1.4, 2.6, 0, HIGH, solid=False)
        else:
            r.put('mattress', 3.4, 4.0, 10, .25, tilt=(16, 0), tint='#4f6b45', solid=False)
            r.wall('wardrobe', 'N', 1.6)
            r.case(1.6, 5.45, 0, 'wardrobe')

    suite = Room(d, ROOMS['L'], z)
    suite.put('scrap', 3.6, 2.7, 0, scale=1.15)
    suite.lamp(3.6, 2.7, 1.6, NEST, 7, 9)
    suite.put('bed_bare', 1.2, 3.9, 90, tint='#4f6b45')
    suite.put('sofa_short', 6.2, 5.2, -82, tint='#66744c')
    suite.put('cable', 5.2, 6.5, 0, HIGH, solid=False)
    suite.wall('bookcase2', 'E', 1.2)
    suite.case(.45, 1.55, 90)
    for u in (1.5, 4.5):
        suite.wall('curtain', 'S', u, tint='#4f6b45', solid=False)
    bathroom(suite, (1.25, 8.42, 0), (.02, 7.2, 90), (2.9, 7.6, -90))
    w.zone = TORN
    end = Room(d, ROOMS['N'], z)
    end.put('scrap_small', 1.4, 6.6, 0)
    end.lamp(1.4, 6.8, 1.0, NEST, 4, 6)
    end.put('sofa_long', 4.4, 8.3, 0)
    end.wall('painting0', 'N', 4.4)
    end.wall('curtain', 'W', 7.5, tint='#4f6b45', solid=False)


# ------------------------------------------------------------------ floor 4: nobody was here since
def suite(d, ROOMS):
    w, z = d.w, S * 5
    corridors(d, 5, True)
    board(w, 'floor4', .66, 10, 25.9, z + 2.58)
    p = d.put
    w.decal('suite', 1.0, (7.75, 9.1, z + 1.75), (0, 1, 0))
    p('table_stand', 5.45, 17.3, z)
    p('vase_brass', 5.45, 17.3, z + .76, solid=False)
    p('armchair', 14.45, 16.4, z, -84, tint='#c9a24a')
    p('plant_tall', 14.55, 23.6, z, -90)
    p('armchair', 5.6, 27.0, z, 84, tint='#c9a24a')
    p('table_stand', 5.42, 25.9, z)
    p('vase_white', 5.42, 25.9, z + .76, solid=False, tint='#e9e1cf')

    # Bedroom and salon of the presidential suite.
    w.zone = R4
    l = Room(d, ROOMS['L'], z)
    l.wall('bed', 'W', 3.0, tint='#274f86')
    l.wall('nightstand', 'W', 1.75)
    l.wall('nightstand', 'W', 4.25)
    l.wall('painting0', 'W', 3.0, z=.3)
    l.put('rug_flat', 3.6, 3.0, 90)
    l.put('pouf', 2.65, 3.0, 90, tint='#c9a24a')
    l.wall('wardrobe', 'N', 3.9)
    l.case(3.9, 8.5, 0, 'wardrobe')
    l.wall('sideboard', 'E', 1.45)
    l.put('frame_oval', 6.89, 1.45, -90, 1.5, solid=False)
    l.put('vase_tall', 6.6, .8, 0, .68, tint='#274f86', solid=False)
    for u in (1.5, 4.5):
        l.wall('curtain', 'S', u, tint='#274f86', solid=False)
    for v in (1.5, 4.5):
        l.wall('curtain_b', 'W', v, tint='#274f86', solid=False)
    l.put('chandelier_small', 3.6, 3.2, 0, HIGH)
    l.lamp(3.6, 3.2, 1.9, WARM, 9, 9)
    l.globe(4.9, 7.4, power=5)
    bathroom(l, (1.25, 8.42, 0), (.02, 7.2, 90), (2.9, 7.6, -90))
    l.globe(1.6, 7.3, power=3)

    m = Room(d, ROOMS['M'], z)
    m.wall('fireplace', 'E', 3.2)
    m.lamp(6.4, 3.2, .7, EMBER, 4, 6)
    m.wall('painting2', 'E', 3.2, z=.35)
    m.put('rug_flat', 4.2, 2.9, 90)
    m.put('sofa_long', 2.6, 2.9, 90)
    m.put('lounge_chair', 4.4, 4.2, 8)
    m.put('armchair', 4.4, 1.15, 165, tint='#c9a24a')
    m.put('table_round', 4.3, 2.9, 0)
    m.put('vase_white', 4.45, 3.05, 0, .492, tint='#e9e1cf', solid=False)
    m.put('books', 4.1, 2.7, 25, .492, solid=False)
    m.put('desk', 1.0, 5.6, 90)
    m.wall('safe', 'N', .75, off=.03)
    m.case(.75, 8.55, 0, 'safe')
    m.case(6.35, 5.25, -90)
    for u in (1.5, 4.5):
        m.wall('curtain', 'S', u, tint='#274f86', solid=False)
    m.put('chandelier_small', 4.2, 3.2, 0, HIGH)
    m.lamp(4.2, 3.2, 1.9, WARM, 10, 10)
    m.globe(2.3, 6.9, power=5)
    bathroom(m, (5.5, 8.42, 0), (4.1, 7.3, 90), (6.9, 7.1, -90))
    m.globe(5.3, 7.4, power=3)

    j = Room(d, ROOMS['J'], z, -1, 1)
    twin(j, 'bed', '#274f86', '#c9a24a', sash=False, wall=1)
    j.globe(2.4, 3.3, power=4.5)
    j.case(2.95, 5.5, 0, 'wardrobe')
    j.put('suitcase_flat', 1.5, 2.8, 4, tint='#6b4a35')
    q = Room(d, ROOMS['F'], z, -1, 1)
    twin(q, 'bed', '#8a6a2c', '#274f86', sash=False, chair='lounge_chair', wardrobe='wardrobe_open', wall=2)
    q.globe(2.4, 3.3, power=4.5)
    q.case(4.45, 5.4, -90)

    a = Room(d, ROOMS['A'], z)
    a.put('bed', 5.78, 3.7, -90, tint='#274f86')
    a.wall('nightstand', 'E', 2.45)
    a.wall('nightstand', 'E', 4.95)
    a.wall('painting1', 'E', 3.7, z=.28)
    a.wall('wardrobe', 'S', 3.85)
    a.case(3.85, .45, 180, 'wardrobe')
    a.put('rug', 3.3, 3.9, 90)
    a.put('sofa_short', 1.0, 4.95, 90, tint='#c9a24a')
    a.put('table_low', 2.15, 4.95, 90)
    a.put('telescope', 5.6, 5.45, 180)
    for u in (2.5, 5.5):
        a.wall('curtain', 'N', u, tint='#274f86', solid=False)
    a.wall('curtain_b', 'W', 4.5, tint='#274f86', solid=False)
    a.globe(3.6, 4.0, power=5)
    bathroom(a, (1.3, .52, 180), (.02, 1.7, 90), (2.9, 1.9, -90))

    w.zone = TORN
    n = Room(d, ROOMS['N'], z)
    n.put('sofa_short', 3.0, 8.4, 0, tint='#c9a24a')
    n.wall('painting_askew', 'N', 3.0, z=.2)
    n.put('table_low', 2.9, 7.2, 8)
    n.wall('curtain', 'W', 7.6, tint='#274f86', solid=False)


# ------------------------------------------------------------------ the roof garden
def garden(d):
    w = d.w
    w.zone = OUT
    p = d.put
    z = TOP
    for x, y, a in ((16.6, 14.6, 0), (16.4, 20.4, 40), (16.9, 27.2, 10), (3.4, 16.6, 20), (3.4, 25.2, 0)):
        p('garden_table', x, y, z, a)
        for q in (a + 90, a + 270):
            u = math.radians(q)
            p('garden_chair', x + .72 * math.sin(u), y - .72 * math.cos(u), z, q + 180 + 12)
    p('parasol', 16.6, 15.6, z, tint='#a8402f')
    p('parasol', 16.9, 28.3, z, 20, tint='#a8402f')
    p('parasol', 3.4, 17.6, z, 50, tint='#2f6468')
    # Round the pool.
    for x, y, a in ((3.4, 8.4, 170), (5.2, 8.5, 186), (12.5, 3.2, 80), (12.6, 5.0, 96)):
        p('lounge_chair' if x < 5 and y > 8.4 else 'garden_chair', x, y, z, a)
    p('parasol', 4.3, 8.9, z, 10, tint='#c9943c')
    p('garden_table', 6.4, 8.6, z, 20)
    for x, y, a in ((17.2, 12.2, 0), (15.4, 12.2, 0), (14.6, 17.6, 90), (14.6, 23.0, 90), (5.4, 13.6, 90), (5.4, 20.6, 90), (2.6, 12.0, 0)):
        p('planter_long', x, y, z, a)
    for x, y in ((18.2, 24.4), (18.2, 30.6), (1.4, 28.4)):
        p('planter_low', x, y, z, 90)
    p('bench', 17.9, 17.4, z, -90, tint='#5b3d2a')
    p('bench', 17.9, 22.6, z, -90, tint='#5b3d2a')
    p('telescope', 18.4, 20.0, z, 90)
    p('bar', 8.6, 32.6, z)
    p('bar', 9.6, 32.6, z)
    p('bar', 10.6, 32.6, z)
    p('bar_stool', 8.4, 31.8, z, 170)
    p('bar_stool', 9.6, 31.8, z, 190)
    p('bar_stool', 10.9, 31.7, z, 150)
    d.case(9.6, 34.6, z, 180)
    w.decal('roof', 1.2, (13.1, 27.6, z + 2.2), (1, 0, 0))
    board(w, 'floor5', .66, 10, 25.98, z + 1.75)
    # Strings of bulbs from pole to pole.
    old, w.room = w.room, .4
    poles = [(14.4, 13.2), (18.3, 13.2), (18.3, 31.4), (14.4, 31.4), (5.6, 13.2), (1.6, 13.2)]
    for x, y in poles:
        w.b('steel', (.07, .07, 3.0), (x, y, z + 1.5), bevel=0, solid=False)
        w.solid((.14, .14, 3.0), (x, y, z + 1.5), 0, 1)
    for a, b in ((poles[0], poles[1]), (poles[1], (18.3, 22.3)), ((18.3, 22.3), poles[2]), (poles[2], poles[3]), (poles[0], (13.3, 24.0)), (poles[4], poles[5]), (poles[4], (6.7, 24.0))):
        n = max(4, round(((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** .5 / .9))
        pts = [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, z + 2.95 - .55 * 4 * (i / n) * (1 - i / n)) for i in range(n + 1)]
        w.tube(pts, .008, 3, mat='plain', tint=rgb('#1c1a19'), cap=False)
        for q in pts[1:-1]:
            w.lathe([(0, -.11), (.035, -.07), (.028, -.02), (.012, 0)], 5, m=f.T(*q), mat='lamp', tint=rgb('#ffcf8f'))
    w.b('steel', (.07, .07, 3.0), (18.3, 22.3, z + 1.5), bevel=0, solid=False)
    w.solid((.14, .14, 3.0), (18.3, 22.3, z + 1.5), 0, 1)
    w.room = old
    for x, y in ((16.4, 13.2), (18.0, 18), (18.0, 27), (16.4, 31.2), (3.6, 13.4), (6.0, 18.5)):
        d.lamp(x, y, z + 2.3, '#ffc27a', 2.2, 6)


def traces(d):
    """The way out, and what fifty winters of rain left on walls and ceilings."""
    w = d.w
    w.zone = HALL
    for k in range(6):
        w.decal('exit', .52, (14, 36.0, S * k + 2.56), (0, -1, 0))
    for i, (k, x, y) in enumerate(((1, 2.2, 16.4), (1, 16.2, 25.6), (2, 14.1, 28.9), (2, 6.0, 18.2), (4, 14.0, 16.4), (4, 9.6, 10.4), (5, 6.1, 14.0), (5, 14.1, 29.6), (5, 9.7, 25.0), (2, 10.4, 10.6))):
        w.decal(f'ring{i % 2}', 1.5 + .22 * (i % 4), (x, y, S * k + 3.1), (0, 0, -1), up=((0, 1, 0), (1, 0, 0), (0, -1, 0))[i % 3])
    for i, (k, x, y, n) in enumerate(((1, 0, 12.75, 1), (1, 0, 23.2, 1), (2, 14.9, 29.4, -1), (4, 14.9, 13.2, -1), (4, 5.1, 28.8, 1), (5, 14.9, 19.4, -1), (5, 5.1, 13.7, 1), (1, 7.1, 28.7, 1), (3, 7.1, 28.4, 1), (5, 7.1, 28.8, 1),
                                      (2, 12.9, 28.8, -1), (4, 12.9, 28.5, -1), (0, 5.1, 22.6, 1), (2, 5.1, 21.4, 1))):
        w.decal(f'leak{i % 3}', 1.3 + .2 * (i % 2), (x, y, S * k + 1.98), (n, 0, 0), h=2.2)


def dress(d, ROOMS, DOORS, OPENED):
    ground(d)
    gallery(d)
    doors(d, DOORS, OPENED)
    camp(d, ROOMS)
    burnt(d, ROOMS)
    nest(d, ROOMS)
    suite(d, ROOMS)
    garden(d)
    traces(d)
