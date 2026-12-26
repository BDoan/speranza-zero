"""The town of Stillwater below the station: walls, stairs, streets, houses, a canal and a railway.

    python -I town.py <texture folder> <work folder> [preview.jpg [camera ...]]

Writes town.raw.blend (everything that does not repeat, with two uv sets, tints and zones) and town.json (solids, the list of
furniture, lamps, loot, roofs over one's head, trees). The town is open to the sky: it is lit like the ground around it.
Where things lie is in town_plan.py. Heights here count from the street.
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import bpy
from mathutils import Vector
from shapely.geometry import box

import bl
import ground
import hotel_rooms
import level
import town_big as big
import town_houses as houses
import town_plan as plan
import town_rooms as rooms
import town_square as square
import town_things
import town_train as train
import town_works as works
from build import World, materials, merge, triangles, write_json
from dressing import Dressing

WALLS, NORTH, INN, SQUARE, SOUTH, WORKS, CANAL, RAILS = range(8)      # parts that are hidden one by one


def zone_of(r):
    x, y = (r[0] + r[2]) / 2, (r[1] + r[3]) / 2
    return CANAL if x > 58 else INN if x < -7 and y > -121 else NORTH if y > -121 else SOUTH if x < 7 else WORKS


def build(tex, mats):
    atlas = json.load(open(f'{tex}/town.json'))
    atlas['rustleak'] = atlas['leak0']
    w = World(atlas, 31)
    w.trim = None
    w.fonts = os.path.join(os.path.dirname(os.path.abspath(tex)), 'fonts')
    d = Dressing(w, mats, tex)
    hotel_rooms.kit(d)
    town_things.define(d)
    big.define(d)
    train.define(d)
    d.define('track', works.track)
    for state in ('up', 'down', 'broken'):
        d.define(f'boom_{state}', lambda w, k=state: works.boom(w, state=k))
    d.define('crossbuck', works.crossbuck)
    rows = [houses.House(**q) for q in plan.HOUSES]
    heights = [(h.r, h.eaves) for h in rows]
    with w.at(0, 0, ground.TOWN):
        for h in rows:
            w.zone = zone_of(h.r)
            _, bays = houses.build(w, d, h, [q for q in heights if q[0] != h.r])
            if h.room:
                rooms.inside(w, d, h, bays)
        w.zone = NORTH
        rooms.courtyard(w, d)
        w.zone = CANAL
        rooms.ruin(w, d)
        w.zone, w.room = WALLS, .8
        works.wall(w, d)
        works.stairs(w)
        works.ramp(w)
        works.millstairs(w)
        works.towers(w, d)
        works.marks(w)
        big.race(w, d)
        for name, shape in works.pavements(w):
            w.zone, w.room = {'north': NORTH, 'inn': INN, 'south': SOUTH, 'works': WORKS, 'far': CANAL}[name], .6
            houses.floors(w, shape, houses.CURB, 'concrete', works.SLAB)
            houses.curbs(w, shape)
        for name, make in big.BUILDINGS.items():
            w.zone = zone_of(getattr(plan, name))
            make(w, d)
        w.zone, w.room = CANAL, .8
        works.canal(w, d)
        works.bridges(w)
        w.zone = RAILS
        works.portals(w)
        works.rails(w, d)
        works.shed(w, d)
        works.signalbox(w, d)
        works.watertower(w, -66, -225)
        w.room = .4
        works.rocks(w)
        works.gardens(w, d)
        w.zone, w.room = SQUARE, .8
        square.pot(w, d)
        square.market(w, d)
        square.stage(w, d)
        square.garlands(w)
        square.street(w, d)
        square.cows(w, d)
        square.traffic(w, d)
        square.notices(w)
        square.loot(d)
        w.zone = RAILS
        square.freight(w, d)
        train.train(w, d)
    w.zone, w.room = RAILS, 1.0
    level.lift(w, *plan.LIFT, 'l5', [(-80, -227, 14), (-150, -240, 14), (-262, -262, 14)], base=ground.TOWN)
    w.flush()
    return w, d


T = ground.TOWN
CAMERAS = {
    'north': ((-4, -86, T + 1.8), (14, -104, T + 6), 20), 'main': ((-5, -126, T + 2), (12, -104, T + 6), 20), 'cow': ((14, -125.5, T + 1.8), (36, -119, T + 4), 20),
    'south': ((2, -152, T + 2), (-28, -168, T + 5), 20), 'far': ((46, -116, T + 2.5), (66, -108, T + 4), 20), 'far2': ((47, -160, T + 2.5), (66, -176, T + 4), 20),
    'inn': ((-52, -90, T + 2), (-52, -100, T + 5), 14), 'stairs': ((6, -99, T + 2.0), (-1, -80, T + 3), 18), 'ramp': ((-8, -89.5, T + 1.8), (-46, -81, T + 3), 20), 'arches': ((14, -89.5, T + 1.8), (40, -80, T + 3), 18),
    'canal': ((54, -117, T - 1.0), (54, -90, T + 1), 18), 'canal2': ((46, -128, T + 2.6), (56, -104, T - 1), 18), 'rails': ((-3, -195, T + 2), (-60, -208, T + 2), 18), 'yard2': ((-10, -214, T + 2), (24, -214, T + 3), 18),
    'title': ((0, -150, 24), (0, -80, -2), 22), 'title0': ((0, -170, 24), (0, -138, -4), 20), 'pot': ((-17, -127.5, T + 1.8), (0, -142, T + 3.2), 20), 'cheese': ((-3.6, -139.0, T + 5.3), (2, -143, T + 3.6), 16),
    'bakery': ((23.3, -91.7, T + 1.75), (22.6, -97.5, T + 1.2), 17), 'shoes': ((10.6, -105.4, T + 1.75), (16, -105.6, T + 1.2), 16), 'police': ((-49.6, -163.8, T + 1.75), (-52.4, -170, T + 1.2), 16),
    'cafe': ((-10.8, -167.0, T + 1.75), (-15, -174, T + 1.2), 16), 'toys': ((61.7, -115.4, T + 1.75), (67, -116, T + 1.1), 16), 'court': ((35.4, -103.0, T + 1.8), (22, -110, T + 4), 17), 'ruin': ((56.4, -139.6, T + 1.8), (66, -144, T + 3), 20),
    'roof': ((28.2, -112.2, T + 12.1), (6, -138, T + 1), 20), 'stage': ((11, -144, T + 1.9), (17.5, -131.5, T + 2.4), 24), 'market': ((22, -155.4, T + 1.8), (-6, -138, T + 2.4), 20), 'signal': ((-46, -206, T + 2), (-66, -216, T + 3), 20), 'promenade': ((-24, -74.5, 1.8), (30, -80, 0), 20), 'air': ((24, -160, T + 34), (18, -106, T + 2), 26), 'yard': ((22, -108, T + 1.8), (30, -101, T + 4), 18),
    'store': ((4.5, -124, T + 1.8), (-16, -106, T + 8), 16), 'queue': ((-3.2, -119.6, T + 1.7), (-7.2, -108, T + 2.2), 20), 'display': ((-15, -87.6, T + 1.8), (-15.6, -92, T + 2.2), 20), 'top': ((16, -150, T + 27), (-24, -106, T + 12), 24), 'window': ((-12.6, -126, T + 1.8), (-15.8, -120.6, T + 1.7), 20), 'goods': ((-42.8, -96.0, T + 1.8), (-41.2, -105.6, T + 1.6), 20),
    'cinema': ((-4, -150.5, T + 1.8), (-27, -141, T + 7), 18), 'foyer': ((-22.6, -138.4, T + 1.7), (-29.6, -143, T + 1.6), 16), 'mural': ((-34, -159.6, T + 1.8), (-44, -157, T + 5), 14),
    'church': ((-2, -152, T + 1.8), (34, -141, T + 13), 18), 'works': ((-2.5, -190, T + 1.8), (14, -178, T + 8), 16), 'silos': ((46.5, -160, T + 1.8), (36, -172, T + 5), 18), 'station': ((-22, -180, T + 1.8), (-42, -188, T + 7), 16),
    'lift5': ((-16, -214, T + 1.9), (-38, -221, T + 3), 18), 'freight': ((9, -204.6, T + 2.2), (26, -207.5, T + 1.6), 18), 'lane': ((-65.5, -93, T + 1.8), (-66, -130, T + 3), 18),
    'prize': ((-48.4, -80.6, 1.9), (-41, -84, 1.6), 18), 'prize2': ((-24, -87.4, T + 1.8), (-41, -83.6, 2.2), 26),
    'platform': ((-9.5, -203.8, T + 2.2), (-30, -197, T + 2.4), 18), 'mill': ((51.6, -99, T + 2.2), (59, -85, T + 3), 20), 'south2': ((0, -236, T + 34), (4, -170, T + 4), 24),
}


def trees():
    """Kind, place, size and turn of each, in the axes of the game."""
    return [[kind, x, ground.TOWN - .05, -y, size, round((x * 7 + y * 3) % 6.28, 2)] for kind, x, y, size in plan.TREES]


def main():
    tex, out = (os.path.abspath(p) for p in sys.argv[1:3])
    s = bl.reset()
    mats = materials(tex, 'town')
    w, d = build(tex, mats)
    n = len(w.parts)
    ob = merge(w.parts, mats)
    ob.name = 'town'
    names, rows = d.table()
    size = {k: sum(len(p.vertices) - 2 for p in d.kit[k].polygons) for k in names}
    print('parts', n, 'triangles', triangles(ob), 'boxes', len(w.boxes), 'cylinders', len(w.cyls), 'floors', len(w.floors), flush=True)
    print('kit', len(names), 'pieces', sum(size.values()), 'triangles;', len(rows), 'copies', sum(size[names[r[0]]] for r in rows), 'triangles', flush=True)
    write_json(f'{out}/town.json', {**w.solids(), 'pieces': names, 'boxes_of': d.frames(names), 'rows': rows, 'lamps': d.lamps, 'fires': d.fires,
                                     'cases': d.cases, 'loose': d.loose, 'swaps': d.swaps, 'places': [], 'rooms': [], 'trees': trees(), 'stations': level.PLACES['stations'], 'lifts': level.PLACES['lifts'],
                                     'landmarks': [[x, -y, name] for x, y, name in plan.LANDMARKS],
                                     'shelters': [[round((r[0] + r[2]) / 2, 2), round(-(r[1] + r[3]) / 2, 2), round((r[2] - r[0]) / 2, 2), round((r[3] - r[1]) / 2, 2), name] for name, r in plan.ROOFS]})
    d.show()
    bpy.ops.wm.save_as_mainfile(filepath=f'{out}/town.raw.blend', compress=False, relative_remap=False)
    if len(sys.argv) > 3:
        scene(s, tex, out)
        for name in (sys.argv[4:] or CAMERAS):
            loc, tgt, lens = CAMERAS[name]
            bl.camera(s, loc, tgt, lens)
            bl.render(s, sys.argv[3].replace('.jpg', f'_{name}.jpg'), 800, 600, 10)


def scene(s, tex, work):
    """The ground, the station above the town if it is built already, sun and sky for quick looks."""
    import light
    import terrain
    light.lamps(f'{work}/town.json')
    terrain.stand(tex, work)
    if os.path.exists(f'{work}/level.raw.blend'):
        with bpy.data.libraries.load(f'{work}/level.raw.blend') as (there, here):
            here.objects = [n for n in there.objects if n == 'level']
        for o in here.objects:
            s.collection.objects.link(o)
    terrain.sky(s, f'{work}/sky.exr' if os.path.exists(f'{work}/sky.exr') else None)


if __name__ == '__main__':
    main()
