"""What stands in the machine hall and round it. The works stopped in the middle of a shift: the rotor still hangs
from the crane, the soup is still on the menu, and in the cellar the Wardens sleep on their chargers."""
import math

import furnish as f
import hotel_things as t
import powerhouse_things as p
from build import METAL, rgb
from dam import CONTROL, CREST, DOOR, EAST, HOLE, SHAFT, TOWER, UP, WEST
from hotel_rooms import YAW

RED, AMBER, WARM, MILKY, COLD, NEST = '#ff3a1e', '#ffb070', '#ffcf8f', '#ffdcae', '#dfeaff', '#5fe0d0'
CREW = (-56, 79)                      # the corner from which the crew's rooms are measured


def kit(d):
    """Names for everything that can be placed, with the size of free-standing pieces."""
    M, D = t.MAIN, d.define
    D('generator', lambda w: f.generator(w, rgb('#5f9587'), ''))
    for n in (1, 2, 4):
        D(f'mark{n}', lambda w, n=n: p.marks(w, n))
    D('crane', lambda w: f.crane(w, 23.1, 2.3, 1.35))
    D('rotor', p.rotor)
    D('high_lamp', p.high_lamp)
    D('cage_lamp', p.cage_lamp)
    D('red_lamp', p.red_lamp)
    D('white_lamp', lambda w: p.red_lamp(w, 'mains', p.MILK))
    D('cabinet', f.switch_cabinet, (.90, .46, 2.0))
    D('cabinet_open', lambda w: f.switch_cabinet(w, state='open'), (.90, .46, 2.0))
    D('server_rack', f.server_rack, (.60, .90, 2.0))
    D('control_desk', f.control_desk, (2.0, .86, 1.42))
    D('control_wall', f.control_wall)
    D('switch_off', p.main_switch)
    D('switch_on', lambda w: p.main_switch(w, True))
    D('vault_door', lambda w: f.big_door(w, 'shut', 4.0, 3.6, number_=5))
    D('vault_door_open', lambda w: f.big_door(w, 'open', 4.0, 3.6, number_=5))
    D('flat_car', p.flat_car)
    D('transformer', f.transformer)
    D('drum', p.drum)
    D('drum_flat', lambda w: p.drum(w, False))
    D('tank', f.tank)
    D('pump', f.pump)
    D('workbench', f.workbench, (2.0, .72, .9))
    D('locker', lambda w: f.locker(w, 3, f.GREENISH, -1), (1.26, .5, 1.85))
    D('locker_open', lambda w: f.locker(w, 3, f.GREENISH, 1), (1.26, .5, 1.85))
    D('bunk', f.bunk, (2.06, .92, 1.75))
    D('extinguisher', f.extinguisher)
    D('hat', p.hat)
    D('hat_rack', p.hat_rack)
    D('mess_table', p.mess_table)
    D('plates', p.plates)
    D('shower', p.shower)
    D('washbasin', f.washbasin)
    D('stall', t.stall)
    D('range', f.kitchen_range, (1.8, .86, 2.6))
    D('steel_table', f.steel_table, (1.8, .7, .9))
    D('fridge', f.fridge, (.78, .72, 1.72))
    D('fridge_open', lambda w: f.fridge(w, 'open'), (.78, .72, 1.72))
    D('cradle', p.cradle)
    D('flap', p.flap)
    D('light_bulb', p.light_bulb)
    D('light_bulb_open', lambda w: p.light_bulb(w, False))
    D('fan', p.fan)
    D('hour_hand', p.clock_hand)
    D('minute_hand', lambda w: p.clock_hand(w, .80, .05, .145))
    D('platform', p.platform)
    D('call_box', p.call_box)
    D('gate', p.gate)
    D('gate_open', lambda w: p.gate(w, True))
    D('bars', p.bars)
    for i in range(3):
        D(f'goods{i}', lambda w, i=i: p.goods(w, i + 1), (2.35, .72, 2.31))
    D('safe', t.safe, (.74, .66, 1.15))
    D('safe_open', lambda w: t.safe(w, 'open'), (.74, .66, 1.15))
    D('crates', lambda w: w.crates(0, 0, 0, 0, 4))
    D('crates_low', lambda w: w.crates(0, 0, 0, 0, 2))
    D('barrel', lambda w: w.barrel(0, 0, f.WINE))
    D('barrel_blue', lambda w: w.barrel(0, 0, f.PETROL))
    D('sandbags', t.sandbags, (2.2, .4, .75))
    D('sandbags_low', lambda w: t.sandbags(w, 1.7, 3, 5), (1.7, .4, .56))
    D('sleeping_bag', t.sleeping_bag, (.8, 2.0, .2))
    D('mattress', t.mattress, (.95, 2.0, .2))
    D('jerrycan', t.jerrycan, (.34, .16, .5))
    D('radio', t.radio)
    D('map_table', t.map_table, (2.1, 1.0, .82))
    D('ammo', t.ammo, (.95, .5, .9))
    D('candles', t.candles)
    D('desk', t.desk, (1.7, .8, .78))
    D('coats', t.coats, (1.7, .5, 1.7))
    D('papers0', t.papers)
    D('papers1', lambda w: t.papers(w, 3))
    D('embers', t.embers)
    D('scrap', t.scrap)
    D('scrap_big', lambda w: t.scrap(w, 5, 1.35))
    D('cable', t.cable)
    D('cable_long', lambda w: t.cable(w, 4, 5.5))
    D('parasol', t.parasol)
    D('crate', t.bench_table, (.62, .46, .36))
    D('suitcase', lambda w: f.suitcase(w, 0, M), (.76, .24, .55))
    for name in list(d.make):
        d._piece(name)


# ------------------------------------------------------------------ lamps
def high(d, x, y, z=11.0):
    d.put('high_lamp', x, y, z, solid=False)
    d.main(x, y, z - .15, MILKY, 30, 22)


def cage(d, x, y, z, power=6, reach=9, color=MILKY):
    """A lamp under a ceiling that needs the mains."""
    d.put('cage_lamp', x, y, z, solid=False)
    d.main(x, y, z - .25, color, power, reach)


def red(d, side, line, at, z, power=4.0, reach=7, color=RED):
    """A battery lamp on a wall: it burns all the time."""
    d.wall('red_lamp', side, line, at, z, solid=False)
    dx, dy = {'N': (0, -1), 'S': (0, 1), 'E': (-1, 0), 'W': (1, 0)}[side]
    x, y = (at, line) if side in 'NS' else (line, at)
    d.lamp(x + dx * .3, y + dy * .3, z, color, power, reach)


# ------------------------------------------------------------------ the hall
def nave(d):
    w = d.w
    w.zone = 1
    for x, n in ((-27, 1), (-9, 2), (27, 4)):
        d.put('generator', x, 93)
        d.put(f'mark{n}', x, 93, solid=False)
        for size in ((5.5, 1.9), (1.9, 5.5), (4.1, 4.1), (4.9, 3.0), (3.0, 4.9)):
            w.floor(size, (x, 93), 2.2, thick=.5, kind=METAL)
        w.floor((2.86, .92), (x, 93 - 4.29), 0, 2.2, 90, thick=.2, kind=METAL)
        w.crawl((x, 93 - 5.72, 0), (x, 93 - 2.86, 2.2), .9)
        w.decal(f'n{n}', 1.5, (x + 2.4, 88.3, 0), (0, 0, 1), up=(0, 1, 0))
    w.decal('n3', 1.5, (9, 88.3, 0), (0, 0, 1), up=(0, 1, 0))
    d.put('crane', 9, 91, 8.45, 90)
    # Whoever shoots at its hook brings it down.
    d.put('rotor', 9, 93, 2.98, 12)
    d.loose['rotor'] = len(d.rows) - 1
    for i in range(8):
        for y in (85.5, 96.5):
            high(d, -31.5 + 9 * i, y)
    for k in range(1, 8):
        red(d, 'N', 102.7, -36 + 9 * k, 3.5)
        if k != 1:
            red(d, 'S', 79.3, -36 + 9 * k, 3.5)
    red(d, 'W', -36, 82.4, 3.4)
    red(d, 'E', 36, 88.6, 3.4)
    red(d, 'E', 36, 101.6, 7.6)
    red(d, 'W', -36, 89.0, 7.6)
    red(d, 'S', 79, 0, 7.6, color=AMBER)
    # Under the gallery: cupboards full of switches.
    for i in range(6):
        d.wall('cabinet_open' if i == 4 else 'cabinet', 'S', 79, -16.7 + i * .92, tint=None)
    for i in range(5):
        d.wall('cabinet', 'S', 79, 10.4 + i * .92)
    d.wall('server_rack', 'S', 79, 15.6)
    d.wall('server_rack', 'S', 79, 16.3)
    d.search('locker', 'S', 79, 2.0)
    d.wall('locker_open', 'S', 79, 3.4)
    d.wall('extinguisher', 'S', 79, 5.4, solid=False)
    # Along the ends.
    d.wall('workbench', 'W', -36, 89.7)
    d.wall('workbench', 'W', -36, 92.1)
    d.search('locker', 'W', -36, 98.6)
    d.put('drum_flat', -34.6, 101.6)
    d.put('tank', 34.5, 96.9)
    d.put('tank', 34.5, 99.3, 0, 30, tint=None)
    d.put('barrel', 33.0, 98.2)
    d.put('barrel_blue', 33.1, 97.4, 0, 60)
    d.put('crates', 34.6, 85.7, 0, 8)
    # A transformer that was to be brought in on the last day.
    d.put('flat_car', EAST, 93.6)
    d.put('transformer', EAST, 93.6, .95, 90)
    # Cover in the middle.
    d.put('transformer', .3, 99.9)
    d.put('drum', -2.6, 90.4, 0, 24)
    d.put('drum_flat', -.7, 91.9)
    d.put('crates', 2.0, 94.6, 0, 20)
    d.put('bars', -3.0, 96.4, 0, 78)
    d.put('barrel', -1.6, 97.0)
    d.put('sandbags', -18.2, 88.4, 0, 180)
    d.put('crates_low', -19.6, 90.2, 0, 15)
    d.put('drum', -16.4, 90.4, 0, 96)
    d.put('crates', 17.0, 89.8, 0, -12)
    d.put('barrel', 18.7, 90.6)
    d.put('barrel_blue', 19.4, 90.0, 0, 40)
    d.put('drum', 13.2, 82.6, 0, 6)
    d.put('crates', -3.2, 82.3, 0, 4)
    d.put('crates_low', 6.8, 82.5, 0, 88)
    d.put('drum_flat', 8.6, 81.5)
    d.put('bars', -31.4, 97.6, 0, 6)
    d.put('crates_low', -23.0, 97.4, 0, 30)
    d.put('crates', 23.0, 98.4, 0, 80)
    d.put('papers0', -6.4, 86.0, solid=False)
    d.put('papers1', 12.0, 85.4, solid=False)
    d.put('hat', -.7, 91.9, .96, 40, solid=False)
    for x, y, yaw in ((-33.4, 94.9, 78), (-11.2, 101.9, 4), (12.8, 101.8, -8)):
        d.case(x, y, 0, yaw)
    d.put('fan', 36.35, 91, 12.6, 0, tilt=(0, -90), solid=False)
    d.loose['fan'] = len(d.rows) - 1
    # A camp beside the tunnel: somebody holds the way in.
    d.put('sandbags', 24.6, 83.4, 0, 180)
    d.put('sandbags', 22.0, 82.0, 0, 90)
    d.put('sleeping_bag', 23.4, 80.2, 0, 86, tint='#7c4a3a')
    d.put('sleeping_bag', 25.9, 80.3, 0, 94, tint='#4d6a5a')
    d.fire(24.3, 81.7, 0, .8)
    d.put('crate', 25.6, 82.2, 0, 24)
    d.put('radio', 25.6, 82.2, .37, 30, solid=False)
    d.put('jerrycan', 22.9, 81.2, 0, 60, tint='#a8402f')
    d.put('ammo', 27.3, 79.9, 0, 180)
    d.wall('coats', 'S', 79, 20.0)
    gallery(d)
    signs(d)


def gallery(d):
    w = d.w
    z = UP
    d.put('sandbags_low', .8, 80.75, z, 0)
    d.put('sandbags_low', 2.7, 80.7, z, 6)
    d.put('ammo', 4.4, 79.5, z, 180)
    d.put('mattress', -1.6, 79.7, z, 90, tint='#6a5a45')
    d.put('crate', 19.2, 79.6, z, 10)
    d.search('locker', 'S', 79, 27.6, z)
    d.put('crates_low', -34.8, 98.2, z, 12)
    d.case(-35.2, 93.6, z, 86)
    d.case(35.3, 97.8, z, -90)
    # The staff's beach under the lake: nobody had seen the sun for years.
    d.put('parasol', 34.4, 102.0, z, 20, tint='#c9552e')
    d.put('lounge_chair', 32.6, 101.9, z, -120)
    d.put('table_side', 33.5, 101.4, z, 14)
    d.put('candles', 33.5, 101.4, z + .55, solid=False)
    d.put('plant_tall', 35.4, 100.9, z, 60)
    d.lamp(33.5, 101.4, z + 1.0, WARM, 2.5, 5)
    w.decal('swim', .8, (36, 99.6, z + 1.75), (-1, 0, 0))


def signs(d):
    w = d.w
    S, N, E, W = (0, 1, 0), (0, -1, 0), (-1, 0, 0), (1, 0, 0)          # what a wall on that side looks to
    # Under the painted sun.
    w.decal('light', 13.6, (-36, 91, 8.15), W, tint=None)
    w.decal('terms', 2.6, (-36, 82.9, 7.55), W)
    with w.at(-36, 91, 11.0, 90):
        p.clock(w)
    for name in ('hour', 'minute'):
        d.put(f'{name}_hand', -36, 91, 11.0, 90, solid=False)
        d.loose[name] = len(d.rows) - 1
    for name, wide, x, z in (('accident', 1.7, -25.4, 1.95), ('hat', .92, -23.4, 1.95), ('month', .92, -22.0, 1.95)):
        w.decal(name, wide, (x, 79, z), S)
    w.decal('volts', .7, (-10.9, 79, 1.9), S)
    w.decal('volts', .55, (17.4, 79, 1.9), S)
    w.decal('loud', 1.4, (6.9, 79, 2.0), S)
    w.decal('hall', 3.6, (EAST, 79, 4.9 - .1), S)
    w.decal('hat', .8, (27.7, 79.3, 1.9), S)
    w.decal('hands', 1.3, (-36, 91.0, 2.32), W)
    w.decal('bunks', 1.0, (-36, 83.6 - .3, 2.9), W)
    w.decal('canteen', 1.25, (-36, 87.75, 2.9), W)
    w.decal('stores', 1.1, (-36, 95.5, 3.05), W)
    w.decal('up', .95, (-36, 80.5, 2.62), W)
    w.decal('road', 1.3, (-36, 80.5, UP + 2.62), W)
    w.decal('lift', 1.9, (36, 81.3, 3.92), E)
    w.decal('strong', 2.1, (36, 92, 4.4 + .1), E)
    w.decal('control', 1.7, (-19.5, 79, UP + 2.52), S)
    w.decal('glass', .9, (36, 97.4, UP + 1.75), E)
    for x in (-18, 18):
        w.decal('cellar', 1.9, (x, 103, .62), N)
        w.decal('arrow', 1.0, (x, 102.0, 0), (0, 0, 1), up=(-1, 0, 0))
    for y0, y1, x in ((79.6, 83.0, 35.55), (90, 94, 35.45)):
        w.decal('hazard', y1 - y0, (x, (y0 + y1) / 2, 0), (0, 0, 1), up=(1, 0, 0), h=.36)
    for s in (-1, 1):
        w.decal('hazard', 6.0, (EAST + s * 1.9, 82.6, 0), (0, 0, 1), up=(s, 0, 0), h=.3)
        w.decal('hazard', 6.0, (EAST + s * 1.9, 88.9, 0), (0, 0, 1), up=(s, 0, 0), h=.3)
    w.decal('likehat', 1.9, (2.6, 102.99, .55), N)
    # Water finds its way in.
    for i, (x, y, z, n) in enumerate(((-29.2, 103, 7.4, N), (-11.4, 103, 7.0, N), (15.6, 103, 7.3, N), (33.4, 103, 7.2, N), (-36, 100.4, 6.6, W), (36, 86.8, 6.8, E), (-1.5, 79, 3.6, S), (24.8, 79, 3.4, S), (-36, 96.9, 2.0, W))):
        w.decal(f'leak{i % 3}', 1.5, (x, y, z), n, h=2.6)
    for i, (x, y, s) in enumerate(((-22.6, 86.4, 2.6), (-4.6, 88.4, 2.0), (4.4, 97.8, 2.8), (14.6, 90.8, 2.2), (28.6, 86.0, 2.4), (-31.6, 93.4, 2.4), (21.8, 95.0, 2.0), (31.0, 90.4, 1.8))):
        w.decal(('oil', 'ring')[i % 3 == 2], s, (x, y, 0), (0, 0, 1), up=((0, 1, 0), (1, 0, 0), (-1, 0, 0))[i % 3])


# ------------------------------------------------------------------ the cellar
def cellar(d):
    w = d.w
    w.zone = 2
    z = -6.0
    for i in range(8):
        x = -31.5 + 9 * i
        d.put('cradle', x, 79, z, 180)
        d.lamp(x, 80.6, z + 1.5, AMBER if i % 3 else RED, 2.6, 5)
        if i % 3 == 1:
            d.put('flap', x + .2, 80.3, z + .12, 30 * i, solid=False)
    for x in (-31.4, -13.4, 3.6, 21.4):
        d.put('pump', x, 101.2, z, 0)
    d.put('tank', 34.6, 97.4, z)
    d.put('tank', 34.6, 100.0, z, 40)
    d.put('transformer', -34.4, 90.6, z, 90)
    d.put('transformer', 34.4, 84.6, z, 90)
    d.wall('server_rack', 'W', -36, 95.6, z)
    d.wall('server_rack', 'W', -36, 96.3, z)
    d.wall('cabinet', 'W', -36, 97.4, z)
    d.wall('cabinet_open', 'W', -36, 98.4, z)
    d.put('scrap_big', 0.2, 92.6, z, 20)
    d.lamp(.2, 92.6, z + 1.2, NEST, 6, 8)
    d.put('scrap', -14.2, 86.2, z, 70)
    d.lamp(-14.2, 86.2, z + 1.0, NEST, 4, 6)
    d.put('scrap', 23.6, 88.0, z, 130)
    d.lamp(23.6, 88.0, z + 1.0, NEST, 4, 6)
    for i, (x, y) in enumerate(((-4.0, 86.0), (4.6, 97.0), (-22.6, 90.2), (13.6, 86.4), (30.8, 88.4), (-30.6, 86.2))):
        d.put('cable', x, y, -.5, 50 * i, solid=False)
        d.lamp(x, y, -2.6, NEST, 1.6, 5)
    d.put('crates', -21.6, 82.6, z, 10)
    d.put('crates', 5.0, 83.4, z, 84)
    d.put('drum', 14.0, 83.2, z, 30)
    d.put('barrel', -5.0, 83.2, z)
    d.put('barrel', -4.3, 82.8, z)
    d.put('barrel_blue', -4.6, 83.7, z)
    d.put('crates_low', 27.0, 83.6, z, 40)
    for x, y, yaw in ((-25.2, 101.9, 0), (8.7, 82.4, 160), (30.4, 101.6, 12)):
        d.case(x, y, z, yaw)
    for x, y in ((-31.5, 85), (-22.5, 88.6), (-13.5, 89), (-4.5, 90), (4.5, 88.5), (13.5, 89), (22.5, 85), (31.5, 88.6), (-4.5, 100), (22.5, 99)):
        cage(d, x, y, -.5, 17, 13, COLD)
    for x, y, side, line in ((-36, 92.8, 'W', -36), (36, 92.4, 'E', 36)):
        red(d, side, line, y, z + 3.4, 5, 9)
    for x in (-18, 18):
        red(d, 'S', 79, x + 4.4, z + 3.2, 5, 9)
    # Pipes under the ceiling.
    for y, r, c in ((88.9, .22, f.PETROL), (89.6, .14, f.WINE), (100.8, .26, f.PETROL)):
        w.room = .5
        w.pipe([(-35.9, y, -1.35), (35.9, y, -1.35)], r, c, flange=6, sides=9)
        w.room = 1.0
    for i, (x, y, s) in enumerate(((-8.4, 85.4, 3.0), (10.6, 88.0, 3.4), (28.2, 86.6, 2.6), (-26.4, 86.8, 3.2), (2.4, 95.6, 2.8))):
        w.decal(('oil', 'ring')[i % 2], s, (x, y, z), (0, 0, 1), up=((0, 1, 0), (1, 0, 0))[i % 2])
    for i, x in enumerate((-28.6, -10.2, 8.4, 26.2, 0.6)):
        w.decal(f'leak{i % 3}', 1.8, (x, 103, z + 3.9), (0, -1, 0), h=3.0)
    w.decal('algae', 2.0, (-20.6, 103, z + 3.9), (0, -1, 0), h=3.2)
    w.decal('algae', 2.2, (15.8, 103, z + 3.9), (0, -1, 0), h=3.2)


# ------------------------------------------------------------------ the control room
def office(d):
    w = d.w
    w.zone = 4
    z = UP
    y = 78.7 - .52
    for i, x in enumerate((-32.35, -29.2, -25.0, -21.95)):
        d.put('control_desk', x, y, z, 0)
        d.put('school_chair', x + (.3, -.2, .1, -.4)[i], y - .95, z, (170, 200, 150, 186)[i], tint='#6f7f63')
    d.wall('control_wall', 'E', -18, 76.9, z)
    d.wall('server_rack', 'S', 75, -25.8, z)
    d.wall('server_rack', 'S', 75, -23.4, z)
    d.wall('cabinet', 'S', 75, -20.9 + .1, z, tint=None)
    d.wall('switch_off', 'S', 75, -28.65, z)
    d.swaps['switch'] = d.swap(len(d.rows) - 1, 'switch_on')
    d.search('locker', 'W', -34, 78.0, z)
    d.put('plant_broad', -19.0, 75.7, z, 40, shade=.8)
    d.put('papers0', -26.6, 76.6, z, solid=False)
    d.put('papers1', -31.6, 76.4, z, 90, solid=False)
    d.put('hat', -25.4, 77.95, z + .84, 60, solid=False)
    red(d, 'S', 75, -31.45, z + 2.55, 4, 7)
    red(d, 'S', 75, -21.0, z + 2.75, 3, 7)
    for x in (-31.4, -26.0, -20.6):
        cage(d, x, 76.8, 8.4, 6, 8, WARM)
    w.decal('switch', 1.3, (-28.65, 75, z + 2.72), (0, 1, 0))
    # The way in from the steel stairs: hats for everybody.
    d.wall('hat_rack', 'E', CONTROL[0] - .2, 78.0 - .1, z, solid=False)
    d.wall('coats', 'N', 78.7, -36.6, z)
    red(d, 'N', 78.7, -35.2, z + 2.5, 3.5, 6, AMBER)
    cage(d, -36.0, 76.8, 8.4, 4, 6)
    w.decal('hat', .80, (CONTROL[0] - 3.9, 77.0, z + 1.75), (1, 0, 0))
    w.decal('control', 1.15, (CONTROL[0] - .2, 76.5, z + 2.42), (-1, 0, 0))
    w.decal('hall', 1.5, (DOOR + 1.7, 75, z + 2.3), (0, 1, 0))


# ------------------------------------------------------------------ the crew's rooms
def crew(d):
    w = d.w
    w.zone = 3
    X, Y = CREW
    P = lambda name, u, v, yaw=0, z=0.0, **k: d.put(name, X + u, Y + v, z, yaw, **k)
    A = lambda name, side, line, at, z=0.0, put=d.wall, **k: put(name, side, (Y if side in 'NS' else X) + line, (X if side in 'NS' else Y) + at, z, **k)
    H = 3.2
    # The guard's room behind the west gate.
    P('desk', -2.6, 1.5, 90)
    P('school_chair', -1.75, 1.4, 80, tint='#6f7f63')
    P('radio', -2.55, 1.2, 90, .78, solid=False)
    P('sandbags', -4.6, 6.8, 90)
    d.wall('hat_rack', 'W', WEST - 3, Y + 5.0, solid=False)
    d.search('locker', 'W', WEST - 3, Y + 2.6)
    P('crates_low', -5.6, 7.1, 20)
    red(d, 'W', WEST - 3, Y + 3.9, 3.0, 5, 8)
    cage(d, WEST, Y + 4.2, 4.6, 8, 10)
    w.decal('hat', .8, (WEST - 3, Y + 6.6, 1.9), (1, 0, 0))
    w.decal('hall', 2.6, (-57, Y + 6.5, 3.35), (-1, 0, 0))
    for y in (74.6, 78.0):
        red(d, 'W', WEST - 2.2, y, 3.0, 3, 6)
    cage(d, WEST, 76.2, 4.22, 6, 9)
    w.zone = 8
    for y in (74.6, 78.0):
        red(d, 'W', EAST - 2.2, y, 3.0, 3, 6)
    cage(d, EAST, 76.2, 4.22, 6, 9)
    d.wall('hat_rack', 'W', EAST - 2.2, 76.3, solid=False)
    w.decal('hat', .8, (EAST - 2.2, 76.3, 2.42), (1, 0, 0))
    w.zone = 3
    # Corridor.
    for u in (3.5, 9.5, 15.5):
        cage(d, X + u, Y + 6.5, H, 4, 7)
    red(d, 'S', Y + 5.1, X + 6.2, 2.5, 3, 6)
    red(d, 'N', Y + 7.9, X + 14.0, 2.5, 3, 6)
    P('papers0', 6.0, 6.4, solid=False)
    P('suitcase', 12.6, 7.55, 12, tint='#7c5a3c')
    # Workshop.
    for u in (1.4, 3.8):
        A('workbench', 'S', 0, u)
    A('locker', 'W', 0, 3.6, put=d.search)
    d.case(X + 8.0, Y + 4.5, 0, 0)
    P('drum', 6.4, 1.2, 80)
    P('drum_flat', 8.4, 1.4)
    A('shelf_wide', 'S', 0, 10.6)
    A('goods0', 'S', 0, 10.6, solid=False)
    P('barrel', 11.4, 3.9)
    P('barrel_blue', 11.3, 3.2)
    P('crate', 5.4, 3.6, 30)
    P('jerrycan', 7.4, 4.5, 10, tint='#4d6a5a')
    red(d, 'E', X + 11.9, Y + 2.2, 2.5, 3.5, 7)
    for u in (3.0, 8.6):
        cage(d, X + u, Y + 2.5, H, 6, 8)
    # Canteen: soup.
    for u, v in ((2.2, 12.0), (5.6, 10.6), (5.6, 13.4)):
        P('mess_table', u, v, 90 if u < 3 else 0)
    P('plates', 5.6, 10.6, solid=False)
    P('plates', 5.6, 13.4, 180, solid=False)
    for u in (1.2, 3.1):
        P('steel_table', u, 16.0, 180)
    A('range', 'N', 19, 1.6)
    A('fridge', 'N', 19, 3.4, put=d.search)
    A('fridge', 'N', 19, 4.3, put=d.search, tint='#b9c7bd')
    P('crate', 5.6, 18.3, 12)
    P('barrel', 6.7, 18.4)
    P('candles', 5.2, 13.3, 0, .78, solid=False)
    d.lamp(X + 5.2, Y + 13.3, 1.25, WARM, 5, 7)
    for u, v in ((2.2, 11.6), (5.6, 12.0), (2.4, 17.0)):
        cage(d, X + u, Y + v, H, 6, 8, WARM)
    red(d, 'W', X, Y + 14.2, 2.5, 3, 6)
    # Bunks.
    for v in (9.15, 12.9):
        P('bunk', 9.25, v, 0 if v > 11 else 180, tint=None)
    P('bunk', 12.75, 13.1, 0)
    A('locker', 'E', 13.9, 9.1, put=d.search)
    d.case(X + 8.6, Y + 10.9, 0, 90)
    P('mattress', 11.6, 10.9, 14, tint='#5b6f8a')
    P('crate', 10.6, 13.3, 8)
    P('radio', 10.6, 13.3, -8, .37, solid=False)
    P('suitcase', 8.5, 11.2, 84, tint='#8a5a3a')
    P('candles', 11.0, 9.0, 0, 0, solid=False)
    d.lamp(X + 11.0, Y + 9.2, .5, WARM, 4, 6)
    cage(d, X + 11, Y + 11, H, 6, 8, WARM)
    red(d, 'N', Y + 13.9, X + 11.0, 2.5, 3, 6)
    # Lockers and showers.
    A('locker', 'N', 13.9, 14.87)
    A('locker', 'N', 13.9, 16.18, put=d.search)
    for v in (9.0, 10.05, 11.1):
        A('shower', 'E', 19, v)
    A('washbasin', 'S', 8.1, 18.2)
    P('bench', 16.4, 11.6, 90, tint='#7c5a3c')
    cage(d, X + 16.5, Y + 11, H, 5, 7, COLD)
    red(d, 'S', Y + 8.1, X + 15.0, 2.5, 3, 6)
    # Stores: boxes up to the ceiling.
    for i, u in enumerate((9.6, 12.2, 14.8)):
        A('shelf_wide', 'N', 19, u)
        A(f'goods{i}', 'N', 19, u, solid=False)
    P('crates', 17.6, 14.9 + .1, 6)
    P('crates_low', 13.6, 15.2, 40)
    P('crates_low', 10.2, 14.9, 4)
    P('ammo', 17.9, 18.2, -20)
    d.case(X + 9.0, Y + 16.9, 0, 86)
    d.case(X + 12.3, Y + 14.7, 0, 176)
    P('jerrycan', 16.6, 18.4, 80, tint='#a8402f')
    P('jerrycan', 16.2, 18.5, 96, tint='#5d7f78')
    for u in (10.5, 15.5):
        cage(d, X + u, Y + 16.6, H, 6, 8)
    red(d, 'E', X + 19, Y + 14.8, 2.5, 3, 6)
    # Signs.
    N, S, E, W = (0, -1, 0), (0, 1, 0), (-1, 0, 0), (1, 0, 0)
    for name, wide, x, y, z, n in (('workshop', 1.15, 3.5, 5.1, 2.52, S), ('workshop', 1.15, 9.5, 5.1, 2.52, S), ('canteen', 1.2, 3.0, 7.9, 2.72, N), ('bunks', .9, 10.5, 7.9, 2.52, N),
                                   ('lockers', 1.1, 16.5, 7.9, 2.52, N), ('stores', 1.0, 16.5, 13.9, 2.52, N), ('menu', .75, 6.6, 18.9 + .1, 1.7, N), ('hands', 1.2, 2.5, 5.0 - .1, 2.35, N),
                                   ('accident', 1.1, 14.6, 5.1, 1.75, S), ('month', .7, 7.6, 5.1, 1.7, S), ('hat', .7, 13.0, 7.9, 1.7, N), ('likehat', 1.2, 10.4, 13.9, 1.45, N)):
        w.decal(name, wide, (X + x, Y + y, z), n)


# ------------------------------------------------------------------ stairs, lift, strong room
def shafts(d):
    w = d.w
    w.zone = 6
    x0, y0, x1, y1 = TOWER
    step = (CREST - UP) / 4
    for i in range(5):
        z = 0 if i == 0 else UP + step * (i - 1)
        red(d, 'S', y0, x1 - .6, z + 2.5, 3.5, 7)
        if i:
            red(d, 'N', y1, x0 + 1.9, z - 2.4 + 2.4, 2.5, 6)
        cage(d, x1 - .65, (y0 + y1) / 2, min(CREST - .3, z + (UP if i == 0 else step) - .22), 5, 8)
    w.zone = 7
    x0, y0, x1, y1 = SHAFT
    red(d, 'E', x1, (y0 + y1) / 2, 3.2, 3.5, 7)
    red(d, 'E', x1, (y0 + y1) / 2, 11.5, 3, 7)
    red(d, 'E', x1, (y0 + y1) / 2, 19.5, 3, 7)
    d.put('platform', (x0 + x1) / 2, (y0 + y1) / 2, 0, 0, solid=False)
    d.loose['platform'] = len(d.rows) - 1
    # The upper gate stands on the road, in the open.
    for name, x, y, z, w.zone in (('below', 36.62, 81.3, 0, 7), ('above', 36.98, 81.0, CREST, 0)):
        d.put('gate', x, y, z, 90, solid=False)
        d.swaps[name] = d.swap(len(d.rows) - 1, 'gate_open')
    d.wall('call_box', 'E', x0 - .4, 83.2, CREST + 1.35, solid=False)
    w.zone = 7
    for z in (6.4, 15.6, CREST - 1.2):
        d.wall('white_lamp', 'E', x1, (y0 + y1) / 2 - 1, z, solid=False)
        d.main(x1 - 1.1, (y0 + y1) / 2 - 1, z, MILKY, 9, 12)
    w.zone = 1
    d.wall('call_box', 'E', 36, 83.7, 1.35, solid=False)
    # The door slides along the wall of the hall: it is part of that, or it would vanish with the room that it hides.
    # The solids are those of the open door; the game shuts it.
    d.wall('vault_door', 'E', 36, 92, solid=False)
    d.swaps['vault'] = d.swap(len(d.rows) - 1, 'vault_door_open')
    for loc, size, yaw, kind, block in d.boxes['vault_door_open']:
        with w.at(36, 92, 0, YAW['E']):
            w.solid(size, loc, yaw, kind, block)
    w.zone = 5
    x0, y0, x1, y1 = SHAFT[0], 88, SHAFT[0] + 10, 98
    for y in (90.0, 91.2, 95.0):
        d.search('safe', 'E', x1, y)
    d.put('light_bulb', x1 - 2.2, 93.0, 0, -90)
    d.case(x1 - 2.2, 93.0, 0, -90, 'light_bulb')
    d.lamp(x1 - 2.2, 93.0, 1.45, WARM, 5, 7)
    for i, x in enumerate((x0 + 3.0, x0 + 6.0)):
        d.wall('shelf_wide', 'N', y1, x)
        d.wall(f'goods{i + 1}', 'N', y1, x, solid=False)
    d.wall('shelf_tall', 'S', y0, x0 + 7.6)
    for x, y, a in ((x0 + 3.2, 89.2, 4), (x0 + 5.0, 89.0, -6), (x0 + 3.9, 91.0, 84)):
        d.put('bars', x, y, 0, a)
    d.put('crates_low', x0 + 8.4, 97.0, 0, 10)
    for x, y in ((x0 + 3.0, 93), (x0 + 7.4, 93)):
        cage(d, x, y, 3.42, 11, 10, WARM)


def dress(d):
    nave(d)
    cellar(d)
    office(d)
    crew(d)
    shafts(d)
