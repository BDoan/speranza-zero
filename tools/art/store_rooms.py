"""What stands in the department store, floor by floor: clothes, counters, beds, and what can be searched. The walls come from
store.py, the pieces from store_things.py, the hotel and the town. Heights count from the street (`with w.at(0, 0, STREET)`
round everything)."""
import math
import random

import hotel_rooms
import store_plan as plan
import store_things as t
import town_things
from build import WOOD
from store_plan import AXIS, CURB, FIRST, HOUSE, LID, SECOND, SLAB, WALL, WELL

GROUND, HOME, BEDS, BACK, OFFICE = range(1, 6)
W, S, E, N = WALL[1], HOUSE[1], HOUSE[2], HOUSE[3]
WARM, AMBER, NEON = '#ffcf94', '#ffb060', '#8fe0a0'
CLOTHES = ('#c8443c', '#3f7274', '#d9a441', '#4a6c86', '#8a5a86', '#ece3cd', '#4f6f56', '#e07b4a', '#2f3a4a')
BLANKETS = ('#8c3a4a', '#3f6f7c', '#c08a3c', '#5b6f4a', '#7a5a8c', '#b85c3c', '#3c4f86')
DUMMIES = 'abc'
# The beds on the upper floor: x, y, and which way the head lies. The game puts somebody into some of them (src/ai/shoppers.ts).
BED = [(x, -93.55, 0) for x in (-33.4, -30.5, -27.6, -24.7, -21.8)] + [(x, -118.45, 180) for x in (-33.4, -30.0, -26.6, -23.2, -19.8)] + [(-10.25, y, -90) for y in (-97.0, -100.0, -103.0, -109.0, -112.0, -115.0)]
BED += [(-28.6, -97.0, 188), (-23.6, -97.2, 176), (-28.0, -114.9, 4), (-22.6, -114.6, -8), (-14.2, -100.4, 82), (-14.4, -110.6, 97)]


def kit(d):
    hotel_rooms.kit(d)
    town_things.define(d)
    t.kit(d)


def dress(d):
    for part in (hall, ladies, gents, perfume, checkouts, husbands, furniture, porcelain, toys, televisions, complaints, beds, office, goods, stairs, lights):
        part(d)


def loose(d, name):
    """The piece that was put last moves: the game draws it on its own."""
    d.loose[name] = len(d.rows) - 1


# ------------------------------------------------------------------ the ground floor
def hall(d):
    w = d.w
    w.zone, w.room = GROUND, 1.0
    x, y = -20.9, AXIS
    d.put('podium', x, y, CURB)
    d.put('microwave', x, y, CURB + 1.09, 90, solid=False)
    loose(d, 'microwave')
    d.put('bell_jar', x, y, CURB + 1.09, 90, solid=False)
    loose(d, 'jar')
    w.decal('only', 1.05, (x + .62, y, CURB + .72), (1, 0, 0), lift=.03)
    d.put('mattresses', -26.8, AXIS, CURB)
    for wide, up in ((3.6, .40), (2.7, .80), (1.7, 1.20)):
        w.floor((wide, wide), (-26.8, AXIS), CURB + up, yaw=20, thick=up, kind=WOOD)
    for i, (foot, z0, y_) in enumerate(((plan.UPWARD[0][1], CURB, plan.UPWARD[0][0]), (plan.UPWARD[1][1], FIRST, plan.UPWARD[1][0]))):
        w.zone = (GROUND, HOME)[i]
        d.put(f'steps{i}', foot, y_, z0, 180 if i == 0 else 0, solid=False)
        loose(d, f'steps{i}')
    w.zone = BEDS
    d.put('balloon', *plan.MIDDLE, LID + 2.2, 118, solid=False)
    loose(d, 'cow')
    w.zone = HOME
    d.put('banner', plan.MIDDLE[0], AXIS, SECOND - .9, 90, solid=False)
    w.zone = GROUND
    # What says where everything is.
    w.decal('directory', 2.5, (W, -108.6, 2.2), (1, 0, 0))
    w.decal('staff', 1.1, (W, plan.STAIR_DOOR + 1.35, 1.9), (1, 0, 0))
    for y_ in (AXIS - 2.35, AXIS + 2.35):
        d.put('plant_tall', W + .6, y_ + math.copysign(.9, y_ - AXIS), CURB, 30)
    d.wall('bench', 'W', W, -110.6, CURB)
    d.put('trolley_cart', -29.4, -103.2, CURB, 64)
    d.put('trolley_cart', -18.9, -109.4, CURB, -20)
    d.put('trolley_cart', -24.6, -109.2, CURB, 156, tilt=(84, 0), solid=((.9, .7, .6), (0, 0, .3)))
    d.case(-23.4, -102.3, CURB, 12, name='SALE LEFTOVERS')
    d.put('papers0', -24.2, -103.8, CURB, 30, solid=False)
    d.put('papers1', -18.8, -103.4, CURB, 80, solid=False)
    hang(d, 'half', [(-33.6, -101.9), (-13.4, -99.2), (-20.4, -115.2)], FIRST)
    hang(d, 'last', [(-15.6, -108.4), (-29.0, -95.2)], FIRST)
    hang(d, 'ninety', [(-33.4, -112.8), (-22.2, -96.4)], FIRST)


def hang(d, name, where, up):
    """Prices on strings from the ceiling below that floor."""
    for i, (x, y) in enumerate(where):
        d.put(f'shout_{name}', x, y, up - (SLAB if up != LID else 0), 70 + 47 * i, solid=False)


def dummy(d, name, x, y, z, yaw, i=0):
    """A mannequin the game lets walk when nobody looks. Nothing solid: it does not stay there."""
    d.put(f'mannequin_{DUMMIES[i % 3]}', x, y, z, yaw, CLOTHES[(i * 4 + 1) % 9], solid=False)
    loose(d, name)


def ladies(d):
    w = d.w
    w.zone = GROUND
    d.put('board_ladies', -26.6, -97.4, FIRST - SLAB, 0, solid=False)
    for i, x in enumerate((-31.9, -28.0, -24.1, -20.2)):
        d.put(f'rail{i % 3}', x, N - .5, CURB, 180)
    for i, (x, y) in enumerate(((-30.2, -96.6), (-23.0, -95.8))):
        d.put(f'carousel{i}', x, y, CURB, 20 * i)
    d.put('folded0', -26.6, -95.6, CURB, 6)
    d.wall('mirror', 'W', W, -95.4, CURB)
    for i, x in enumerate((-35.2, -33.95)):
        d.put('cabin', x, N, CURB, 0, ('#8c2f38', '#3f7274')[i])
    d.put('board_fitting', -34.2, -94.9, FIRST - SLAB, 0, solid=False)
    d.put('mannequin_a', -20.4, -96.2, CURB, 160, '#c8443c')
    d.put('mannequin_c', -28.4, -98.0, CURB, 20, '#8a5a86')
    dummy(d, 'dummy0', -31.8, -94.9, CURB, 150, 0)
    dummy(d, 'dummy1', -25.2, -97.9, CURB, 10, 1)
    dummy(d, 'dummy2', -18.4, -95.0, CURB, 220, 2)
    for i, (x, y, a) in enumerate(((-33.0, -97.6, 90), (-21.8, -98.0, 8), (-17.6, -97.6, 84), (-25.6, -93.2, 180))):
        d.put(f'rail{(i + 2) % 3}', x, y, CURB, a)
    d.put('folded1', -29.4, -94.3, CURB, 92)
    w.decal('mind', .95, (-26.0, N, 2.0), (0, -1, 0))
    d.case(-18.6, -93.0, CURB, 176, name='HAT BOXES')
    d.case(-35.4, -98.4, CURB, 88)


def gents(d):
    w = d.w
    w.zone = GROUND
    d.put('board_gents', -26.0, -114.6, FIRST - SLAB, 180, solid=False)
    for i, x in enumerate((-34.0, -31.0)):
        d.put(f'rail{(i + 1) % 3}', x, S + .5, CURB, 0)
    for i, x in enumerate((-28.2, -25.6, -23.0)):
        d.wall(f'shoe_rack{i}', 'S', S, x, CURB)
    d.put('folded1', -27.4, -116.2, CURB, 174)
    d.put('carousel1', -22.6, -115.8, CURB, 80)
    d.put('folded0', -31.6, -115.8, CURB, 90)
    d.put('mannequin_b', -29.6, -114.4, CURB, -20, '#2f3a4a')
    d.put('mannequin_b', -19.4, -117.8, CURB, 80, '#4a6c86', tilt=(-86, 0), solid=((.5, 1.6, .3), (0, 0, .1)))
    dummy(d, 'dummy3', -24.6, -114.2, CURB, 0, 1)
    dummy(d, 'dummy4', -33.2, -113.8, CURB, 60, 1)
    for i, (x, y, a) in enumerate(((-24.8, -116.6, 86), (-19.6, -114.4, 96), (-33.8, -115.2, 90))):
        d.put(f'rail{i}', x, y, CURB, a)
    d.put('folded0', -17.0, -114.0, CURB, 4)
    d.put('mirror', -21.0, -113.4, CURB, 170)
    w.decal('free', .9, (-20.4, S, 2.4), (0, 1, 0))
    d.case(-20.9, S + .55, CURB, 4, name='ODD SHOES')
    d.put('papers1', -16.4, -115.8, CURB, 10, solid=False)
    d.put('scrap_small', -13.7, S + .7, CURB, 60)


def perfume(d):
    w = d.w
    w.zone = GROUND
    d.put('board_perfume', -13.0, -97.8, FIRST - SLAB, 0, solid=False)
    for i, (x, y, a) in enumerate(((-13.0, -97.2, 0), (-13.0, -94.6, 180), (-14.6, -95.9, -90), (-11.4, -95.9, 90))):
        d.put(f'scents{i % 2}', x, y, CURB, a)
    d.put('till', -13.1, -97.15, CURB + 1.02, 0)
    d.put('mannequin_c', -13.0, -95.9, CURB, 0, '#d98a92')
    d.case(-10.0, N - .6, CURB, 178, name='TESTERS')
    d.wall('sideboard', 'E', E, -98.6, CURB)
    d.put('vase_brass', E - .3, -98.0, CURB + .68, 0, solid=False)
    d.lamp(-13.0, -95.9, 2.9, WARM, 6, 7)


def checkouts(d):
    w = d.w
    w.zone = GROUND
    d.put('board_checkout', -11.6, -110.6, FIRST - SLAB, 90, solid=False)
    for i, y in enumerate((-110.4, -112.4, -114.4)):
        d.put('checkout', -12.0, y, CURB, 90 if i != 1 else 74)
    for y in (-110.4, -114.4):
        d.lamp(-12.6, y, 1.7, NEON, .7, 3)
    w.decal('employee', .80, (E, -110.4, 2.1), (-1, 0, 0))
    w.decal('basket', 1.05, (E, -112.6, 2.3), (-1, 0, 0))
    w.decal('camera', 1.05, (E, -102.2, 2.2), (-1, 0, 0))
    d.case(-10.1, -113.4, CURB, 92, name='SELF-CHECKOUT')
    d.put('mannequin_a', -13.4, -112.2, CURB, -70, '#d9a441')
    for i, (x, y, a) in enumerate(((-10.0, -117.0, 12), (-10.1, -118.2, 6), (-11.0, -117.6, 30))):
        d.put('trolley_cart', x, y, CURB, 90 + a)
    d.put('trolley_cart', -13.8, -109.0, CURB, 30)
    d.put('parcels1', -14.6, -103.0, CURB, 40)
    for y in (AXIS - 3.2, AXIS + 3.2):
        d.put('plant_broad', E - .8, y, CURB, y * 40 % 360)


def husbands(d):
    w = d.w
    w.zone = GROUND
    x0, y0, x1, y1 = plan.CORNER
    d.wall('sofa_long', 'W', x0, -113.0, CURB, tint='#5f6f4c')
    d.put('waiting0', x0 + .72, -112.4, CURB, 90, '#6f6a58', solid=False)
    d.put('waiting1', x0 + .72, -113.6, CURB, 90, '#7a4a34', solid=False)
    for i, (x, y, a, who, c) in enumerate(((-39.6, -117.6, 60, 'waiting1', '#4a5a6a'), (-37.4, -118.6, 160, 'waiting0', '#8a7a4a'), (-37.6, -110.9, 20, None, None))):
        d.put('armchair', x, y, CURB, a, ('#8c4a34', '#5b6b6a', '#8c4a34')[i])
        if who:
            k = math.radians(a)
            d.put(who, x + .10 * math.sin(k), y - .10 * math.cos(k), CURB, a, c, solid=False)
    d.put('table_low', -38.4, -115.2, CURB, 90)
    d.put('papers1', -38.4, -115.2, CURB + .5, 20, solid=False)
    d.put('papers0', -37.8, -116.6, CURB, 70, solid=False)
    d.put('plant_broad', x0 + .7, y1 - .7, CURB)
    w.decal('forgotten', 1.3, (x0, -115.6, 2.3), (1, 0, 0))
    w.decal('husbands', 2.6, (W, -114.7, CURB + 3.52), (1, 0, 0))
    d.case(-39.6, y0 + .55, CURB, 4, name="HUSBAND'S SECRET")
    d.lamp(-38.4, -114.6, 2.8, AMBER, 4, 6)
    d.put('lamp_globe', -38.4, -114.6, FIRST - SLAB - .7, 0, solid=False)


# ------------------------------------------------------------------ the first floor
def furniture(d):
    w = d.w
    w.zone = HOME
    d.put('board_furniture', -13.2, -106, SECOND - SLAB, 90, solid=False)
    z = FIRST
    d.put('rug_flat', -13.0, -103.4, z, 90, '#8c3a34', solid=False)
    d.put('sofa_long', -10.2, -103.4, z, -90, '#3f6f7c')
    d.put('armchair', -13.4, -101.6, z, 20, '#b98a3a')
    d.put('table_low', -12.5, -103.6, z, 90)
    d.put('lounge_chair', -13.8, -105.6, z, 150, '#7a4a5a')
    d.put('waiting0', -10.35, -103.9, z, -90, '#4f6f56', solid=False)
    d.put('rug_flat', -13.2, -110.4, z, 90, '#3f5f5a', solid=False)
    d.put('sofa_long', -10.2, -110.2, z, -90, '#8a4a3a')
    d.put('sofa_short', -13.4, -112.4, z, 180, '#8a4a3a')
    d.put('table_round', -12.7, -110.2, z, 0)
    d.put('easy_chair', -14.2, -108.6, z, 30, '#6b7a4a')
    d.wall('shelf_wide', 'E', E, -106.8, z)
    d.wall('shelf_tall', 'E', E, -100.8, z)
    d.wall('sideboard', 'E', E, -99.0, z)
    for i, y in enumerate((-113.6, -114.6, -115.6)):
        d.wall('shelf_oak', 'E', E, y - .1 * i, z)
    d.put('plant_tall', E - .6, -98.0, z)
    for x, y, a, c in ((-13.6, -115.4, 0, '#c9b48a'), (-15.4, -97.6, 90, '#8a5a3c')):
        d.put('table_cafe', x, y, z, a)
        for k in (0, 90, 180, 270):
            u = math.radians(k + a + 8)
            d.put('dining_chair', x + .95 * math.sin(u), y - .95 * math.cos(u), z, k + a + 180)
    d.wall('sofa_short', 'E', E, -111.9, z, tint='#5b6b6a')
    d.search('wardrobe', 'E', E, -117.6, z, tint='#c9b48a')
    d.case(-15.8, -100.0, z, 90, name='FLAT PACK, 1 SCREW MISSING')
    d.case(-10.1, -108.4, z, 88)


def porcelain(d):
    w = d.w
    w.zone = HOME
    z = FIRST
    d.put('board_porcelain', -25.4, -97.0, SECOND - SLAB, 0, solid=False)
    for i, x in enumerate((-33.6, -31.4, -29.2, -24.9, -22.7, -20.5)):
        d.wall(f'crockery{i % 2}', 'N', N, x, z)
    for x, y in ((-31.0, -96.0), (-27.2, -95.4), (-23.4, -96.4), (-19.6, -95.6)):
        d.put('tower', x, y, z, x * 37 % 360)
    w.decal('china', 1.25, (-27.05, N, z + 2.0), (0, -1, 0))
    # A kitchen that has everything, except a microwave.
    d.wall('range', 'N', N, -15.6, z)
    d.search('fridge', 'N', N, -13.9, z, tint='#c9625a')
    d.wall('steel_table', 'N', N, -11.9, z)
    d.put('table_cafe', -13.2, -95.4, z)
    d.put('dining_chair', -14.0, -95.6, z, 100)
    d.put('dining_chair', -12.4, -95.2, z, -80)
    for i, (x, y) in enumerate(((-33.6, -97.4), (-29.2, -98.0), (-21.4, -98.2))):
        d.put('table_round', x, y, z, i * 40)
        d.put('vase_brass', x, y, z + .74, 0, solid=False)
    d.case(-35.3, -95.0, z, 90, name='WEDDING LIST')


def toys(d):
    w = d.w
    w.zone = HOME
    z = FIRST
    d.put('board_toys', -23.4, -115.0, SECOND - SLAB, 180, solid=False)
    for i, x in enumerate((-33.6, -31.1, -17.4)):
        d.wall(f'toy_rack{i}', 'S', S, x, z)
    d.put('teddy', -24.0, S + .9, z, 180)
    d.put('ball_pit', -28.0, S + 1.75, z)
    d.put('cubes', -20.6, S + .9, z, 186)
    d.put('big_robot', -15.0, S + .8, z, 188, '#c8443c')
    for x, y, a, c in ((-22.0, -115.6, 200, '#ece3cd'), (-20.6, -115.9, 160, '#8a5a4a'), (-19.2, -115.4, 215, '#ece3cd')):
        d.put('rocking_cow', x, y, z, a, c)
    d.put('duck', -33.6, -114.6, z, 235)
    dummy(d, 'dummy5', -30.4, -114.2, z, 190, 2)
    d.case(-12.9, S + .6, z, 4, name='TOY CHEST')
    d.case(-35.4, -117.4, z, 92, name='BATTERIES NOT INCLUDED')


def televisions(d):
    w = d.w
    w.zone = HOME
    z = FIRST
    x0 = HOUSE[0]
    d.put('board_tv', -35.4, AXIS, SECOND - SLAB, 90, solid=False)
    d.wall('tellies', 'W', x0, AXIS, z)
    for i, (x, y, a) in enumerate(((-39.0, -109.1, 180), (-37.6, -109.1, 180), (-39.0, -102.9, 0), (-37.6, -102.9, 0))):
        d.put(f'telly{i % 3}', x, y, z, a)
    d.put('sofa_long', -37.0, AXIS, z, -90, '#6a5a7a')
    d.put('waiting1', -37.15, AXIS - .6, z, -90, '#a8443c', solid=False)
    d.put('waiting0', -37.15, AXIS + .5, z, -90, '#3f7274', solid=False)
    d.lamp(-39.6, AXIS, z + 1.4, '#9fc4ff', 5, 6)
    d.case(-35.3, -108.4, z, 85, name='REMOTE CONTROLS')


def complaints(d):
    w = d.w
    w.zone = HOME
    z = FIRST
    x0, y0, x1, y1 = plan.CORNER
    w.decal('complaints', 2.4, (W, -115.6, z + 2.78), (1, 0, 0))
    w.decal('shred', 1.2, (W, -118.3, z + 1.6), (1, 0, 0))
    d.put('desk', -38.6, -115.6, z, -90)
    d.put('desk_lamp', -38.5, -116.2, z + .78, 0, solid=False)
    d.put('shredder', -37.3, -117.6, z, 90)
    w.decal('serving', .85, (x0, -115.4, z + 2.3), (1, 0, 0))
    d.search('locker', 'S', y0, -39.0, z)
    d.wall('bookcase1', 'N', y1, -39.3, z)
    d.put('school_chair', -39.6, -115.4, z, 80)
    d.case(-39.9, -118.0, z, 86, name='UNREAD LETTERS')
    for y in (-113.6, -117.2):
        d.put('bench', W + .65, y - .2, z, 90)
    d.put('waiting1', W + .75, -113.7, z, 90, '#d9a441', solid=False)
    d.lamp(-38.5, -115.6, z + 2.6, AMBER, 4, 6)
    d.put('lamp_globe', -38.5, -115.6, SECOND - SLAB - .7, 0, solid=False)


# ------------------------------------------------------------------ the top floor
def beds(d):
    w = d.w
    w.zone = BEDS
    z = SECOND
    r = random.Random(9)
    for i, (x, y, a) in enumerate(BED):
        d.put('bed_low', x, y, z, a, BLANKETS[(i * 3) % 7])
        w.floor((1.62, 2.0), (x, y), z + .46, a, .46, WOOD)
        k = math.radians(a)
        d.put('nightstand', x + 1.22 * math.cos(k) - .8 * math.sin(k), y + 1.22 * math.sin(k) + .8 * math.cos(k), z, a)
        if r.random() < .5:
            d.put('desk_lamp', x + 1.22 * math.cos(k) - .8 * math.sin(k), y + 1.22 * math.sin(k) + .8 * math.cos(k), z + .6, 0, solid=False)
    # The emperor.
    x = HOUSE[0] + 2.05
    d.put('emperor', x, AXIS, z, 90)
    w.floor((4.6, 5.6), (x + .2, AXIS), z + .18, thick=.2, kind=WOOD)
    w.floor((3.7, 4.3), (x, AXIS), z + .60, thick=.6, kind=WOOD)
    w.decal('emperor', 1.9, (W, plan.ALCOVE[0] - .125 - 1.3, z + 3.2), (1, 0, 0))
    d.put('board_beds', -24.0, -97.6, LID, 0, solid=False)
    d.put('board_beds', -24.0, -114.4, LID, 180, solid=False)
    w.decal('quiet', 1.25, (W, -98.6, z + 1.9), (1, 0, 0))
    w.decal('jump', 1.5, (WELL[0] - .11, -106.0, z + .62), (-1, 0, 0))
    for x, y, a in ((-26.2, -96.4, 0), (-20.6, -97.6, 40), (-31.0, -115.4, 90)):
        d.put('pouf', x, y, z, a, '#8c4a5a')
    d.search('wardrobe', 'E', E, -94.2, z, tint='#b98a5c')
    d.search('wardrobe', 'S', S, -16.2, z, tint='#8a5a3c')
    d.wall('wardrobe', 'S', S, -14.6, z, tint='#8a5a3c')
    d.put('mattress', -16.0, -96.4, z, 60, '#7a5a8c')
    d.put('mattress', -13.7, -95.6, z, 12, '#5b6f4a')
    d.put('curtain', -18.2, N, z + .1, 0, '#8c2f38')
    d.case(-35.2, -96.6, z, 90, name='PYJAMAS')
    d.case(-12.0, S + .6, z, 2, name='UNDER THE MATTRESS')
    d.case(-34.9, -111.9, z, 91)
    for x, y in ((-31.6, -98.4), (-14.4, -113.6)):
        d.lamp(x, y, z + 1.6, AMBER, 3, 6)
    for i, y in enumerate((-96.9, -112.9)):
        d.wall('night_light', 'W', W, y, z + 1.9)
        d.lamp(W + .4, y, z + 1.9, AMBER, 2.5, 6)


def office(d):
    w = d.w
    w.zone = OFFICE
    z = SECOND
    x0, y0, x1, y1 = plan.CORNER
    w.zone = BEDS
    w.decal('manager', 1.3, (W, plan.OFFICE_DOOR, z + 2.62), (1, 0, 0))
    w.zone = OFFICE
    d.wall('sale_switch', 'S', y0, -38.4, z)
    d.swaps['sale'] = d.swap(len(d.rows) - 1, 'sale_switch_on')
    w.decal('switch', 1.7, (-38.4, y0, z + 2.25), (0, 1, 0))
    d.put('desk', -38.6, -114.4, z, 180)
    d.put('desk_lamp', -39.2, -114.4, z + .78, 0, solid=False)
    d.put('easy_chair', -38.5, -115.6, z, 180, '#5a2a2a')
    d.wall('bookcase0', 'W', x0, -112.6, z)
    d.search('safe', 'W', x0, -117.4, z)
    d.wall('painting0', 'W', x0, -115.2, z + 2.2)
    d.put('rug_flat', -38.4, -116.9, z, 90, '#3a3a5a', solid=False)
    d.put('radio', -38.0, -114.5, z + .78, 170)
    d.put('plant_tall', x1 - .5, y1 - .5, z)
    d.case(-36.95, -118.6, z, 268, name='PETTY CASH')
    d.lamp(-38.6, -114.6, z + 2.2, WARM, 7, 7)
    d.lamp(-38.4, y0 + .8, z + 2.0, '#ff6a4a', 2, 4)


# ------------------------------------------------------------------ what customers do not see
def goods(d):
    w = d.w
    w.zone = BACK
    z = CURB
    x0, y0, x1, y1 = plan.GOODS
    w.decal('goods', 1.4, (W, plan.STOCK_DOOR, z + 2.95), (1, 0, 0))
    d.put('parcels0', -37.2, -103.4, z, 90)
    d.put('parcels1', x0 + .75, y0 + 1.0, z, 100)
    d.put('parcels0', -38.4, y0 + .7, z, 184)
    d.put('trolley_cart', -37.0, -108.4, z, 40)
    d.search('locker', 'N', y1, -37.9 - .2, z)
    d.case(-36.9, -104.6, z, 268, name='RETURNED GOODS')
    d.put('papers0', -38.6, -106.2, z, 0, solid=False)
    d.lamp(-38.4, AXIS, 3.6, '#ffe6bd', 6, 7)
    d.put('lamp_works', -38.4, AXIS, FIRST - SLAB, 0, solid=False)


def stairs(d):
    w = d.w
    w.zone = BACK
    for z in (CURB, FIRST, SECOND):
        d.lamp(-38.4, -100.6, z + 3.2, '#ffe6bd', 4, 7)
        d.wall('night_light', 'S', plan.STAIRS[1], -37.4, z + 2.5)
    d.case(-40.1, -101.6, FIRST, 92)


def lights(d):
    """The lamps that wait for Black Friday, and a few that have waited long enough."""
    w = d.w
    for zone, z, up in ((GROUND, CURB, FIRST - SLAB), (HOME, FIRST, SECOND - SLAB), (BEDS, SECOND, LID)):
        w.zone = zone
        for x, y in ((-33.2, -96.0), (-27.2, -96.0), (-20.8, -96.0), (-13.4, -96.4), (-13.4, -106.0), (-13.4, -115.6), (-20.8, -116.0), (-27.2, -116.0), (-33.2, -116.0), (-33.2, -106.0)):
            d.put('lustre', x, y, up, 0, solid=False)
            d.main(x, y, up - 1.6, '#ffdcae', 15, 9)
    w.zone = GROUND
    for x, y in ((-31.4, -98.6), (-17.0, -113.6)):
        d.lamp(x, y, 3.2, AMBER, 3, 7)
    for side, line, at in (('W', W, -103.4), ('E', E, -100.6), ('E', E, -116.4)):
        d.wall('night_light', side, line, at, 2.5)
        d.lamp(line + (.5 if side == 'W' else -.5), at, 2.5, AMBER, 2.5, 6)
    w.zone = HOME
    for x, y in ((-31.4, -98.4), (-15.8, -114.2)):
        d.lamp(x, y, FIRST + 2.6, AMBER, 3, 7)
