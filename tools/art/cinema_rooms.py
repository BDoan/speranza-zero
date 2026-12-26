"""What stands in the cinema LUX, room by room: seats, lamps, props, and what can be searched. The walls come from cinema.py,
the pieces from cinema_things.py and the hotel. Heights count from the street (`with w.at(0, 0, STREET)` round everything)."""
import cinema_plan as plan
import cinema_things as t
import hotel_rooms
from build import rgb
from cinema_plan import AXIS, CURB, DAIS, HIGH, LID, NORTHERN, ROWS, SOUTHERN, UP, WALK

LOBBY, HALL, BOOTH, STAGE, NORTH, SOUTH, PASSAGE = range(1, 8)
WARM, HOUSE_LIGHT = '#ffcf94', '#ffcf90'
FIRST, PITCH, LINES = -48.72, 1.36, 7          # the rows of the stalls


def kit(d):
    hotel_rooms.kit(d)
    t.kit(d)


def dress(d):
    for room in (lobby, gallery, booth, stalls, balcony, frame, stage, star, washroom, cloakroom, passages):
        room(d)


def lobby(d):
    w = d.w
    w.zone, w.room = LOBBY, 1.0
    E, W = plan.HOUSE[2], plan.HOUSE[0]
    # Two of the four doors stand open.
    for y in plan.STREET_DOORS:
        for s in (-1, 1):
            d.put('leaf_street', E - .02, y + s * .84, CURB, 180 - s * 9)
    d.put('rings', (DAIS + E) / 2 + .7, AXIS, LID)
    for z, power in ((6.6, 34), (4.6, 20)):
        d.lamp((DAIS + E) / 2 + .7, AXIS, z, WARM, power, 13)
    # The counter under the booth, with the machine that does not stop.
    x = -34.95
    for i, y in enumerate((-2.95, -1.75, 1.75, 2.95)):
        d.put(f'showcase{i % 3}', x, AXIS + y, CURB, 90)
    d.put('popcorn', x + .10, AXIS, CURB, 90)
    d.put('corn_heap', x + 1.15, AXIS + .1, CURB, 40, scale=.62, solid=False)
    d.loose['heap'] = len(d.rows) - 1
    d.put('till', x - .05, AXIS + 1.45, CURB + 1.125, 90)
    d.put('tubs2', x + .02, AXIS - 2.6, CURB + 1.125, 70, scale=.8, solid=False)
    for s in (-1, 1):
        d.lamp(x + .6, AXIS + s * 2.3, 4.2, WARM, 12, 8)
    for i, (px, py, a) in enumerate(((-33.0, -2.9, 90), (-33.0, 2.9, 90))):
        d.put('rope', px, AXIS + py, CURB, a)
        d.put('post', px, AXIS + py + .75, CURB, a)
    # Behind the counter.
    w.decal('prices', 1.9, (W, AXIS + 1.35, 3.0), (1, 0, 0))
    w.decal('today', 1.9, (W, AXIS - 1.35, 3.0), (1, 0, 0))
    d.search('fridge', 'W', W, AXIS + 2.9, CURB, tint='#b9cdc2')
    d.search('safe', 'W', W, AXIS - 3.2, CURB)
    d.wall('steel_table', 'W', W, AXIS + .2, CURB)
    d.case(-36.7, AXIS - 1.4, CURB, 14, name='UNSOLD SWEETS')
    d.lamp(-36.8, AXIS, 4.2, WARM, 9, 7)
    # Films that ran here once, and will again next week.
    for name, side, line, at, z, k in (('tin', 'E', E, 4.42, 1.75, 1), ('magnet', 'E', E, -4.42, 1.75, 1), ('rust', 'W', W, 4.72, 2.75, .92), ('toast', 'W', W, -4.72, 2.75, .92)):
        d.wall(f'poster_{name}', side, line, AXIS + at, z, scale=k)
    for s in (-1, 1):
        d.wall('sconce', 'E', E, AXIS + s * 1.02, 2.2)
        d.lamp(E - .5, AXIS + s * 1.0, 2.5, WARM, 4, 5)
        d.put('ashtray', E - .45, AXIS + s * 3.55, CURB)
        # The lamps where the stairs begin.
        d.put('globe', -32.04, AXIS + s * 5.1, CURB + 1.21, solid=False)
        d.lamp(-32.04, AXIS + s * 5.1, 2.0, WARM, 6, 6)
        w.decal('stalls', 1.5, (W, AXIS + s * 6.5, 4.12), (1, 0, 0))
        w.decal('balcony', 1.35, (-32.105, AXIS + s * 6.9, 1.55), (-1, 0, 0))
        d.wall('sconce', 'W', W, AXIS + s * 8.6, 3.0)
        d.lamp(W + .6, AXIS + s * 8.7, 3.5, WARM, 6, 7)
        d.wall('bucket', 'W', W, AXIS + s * 9.6, 2.2)
    w.decal('washroom', 1.3, (plan.SIDE_DOOR, NORTHERN, HIGH + 2.62), (0, -1, 0))
    w.decal('cloakroom', 1.4, (plan.SIDE_DOOR, SOUTHERN, HIGH + 2.62), (0, 1, 0))
    d.put('tubs0', -36.7, AXIS + 9.3, HIGH, 30, solid=False)
    d.put('tubs1', -31.4, AXIS - 3.9, CURB, 200, solid=False)
    d.put('papers0', -33.4, AXIS - 5.4, CURB, 20, solid=False)
    d.put('plant_tall', -34.6, AXIS + 10.9, CURB, 20)
    d.put('plant_broad', -34.6, AXIS - 10.9, CURB, 80)
    d.case(-33.4, AXIS + 10.9, CURB, 8)


def gallery(d):
    w = d.w
    w.zone = LOBBY
    W = plan.HOUSE[0]
    for s in (-1, 1):
        w.decal('balcony', 1.3, (W, AXIS + s * 6.5, UP + 2.72), (1, 0, 0))
        d.wall('sconce', 'W', W, AXIS + s * 7.75, UP + 2.0)
        d.lamp(W + .6, AXIS + s * 7.75, UP + 2.4, WARM, 10, 8)
    d.wall('poster_plug', 'W', W, AXIS + 4.6, UP + 1.6, scale=.95)
    d.wall('poster_screws', 'W', W, AXIS - 4.6, UP + 1.6, scale=.95)
    d.wall('poster_rust', 'W', W, AXIS + 9.1, UP + 1.6, scale=.95)
    d.wall('poster_tin', 'W', W, AXIS - 9.1, UP + 1.6, scale=.95)
    d.put('sofa_short', W + .62, AXIS + 9.2, UP, 90, '#2f6a70')
    d.put('sofa_short', W + .62, AXIS - 9.2, UP, 90, '#2f6a70')
    d.put('table_side', W + .5, AXIS + 7.9, UP)
    d.put('ashtray', W + .4, AXIS - 7.9, UP)
    d.case(-37.3, AXIS + 10.9, UP, 90)
    d.case(-37.3, AXIS - 10.9, UP, 96)
    d.put('tubs0', -36.4, AXIS - 8.4, UP, 100, solid=False)
    w.decal('booth', 1.15, (plan.SIDE_DOOR, plan.CABIN[3], UP + 2.52), (0, 1, 0))


def booth(d):
    w = d.w
    w.zone, w.room = BOOTH, 1.0
    x0, y0, x1, y1 = plan.CABIN
    d.put('projector', -37.05, AXIS, UP, -90)
    d.loose['projector'] = len(d.rows) - 1
    d.put('reel', -36.93, AXIS - .24, UP + 2.10, -90, solid=False)
    d.loose['reel0'] = len(d.rows) - 1
    d.put('reel_thin', -37.39, AXIS - .24, UP + .66, -90, solid=False)
    d.loose['reel1'] = len(d.rows) - 1
    d.put('projector_dead', -37.05, AXIS + 1.9, UP, -90)
    d.put('slides', -37.1, AXIS - 1.9, UP, -90)
    d.wall('reel_rack', 'E', x1 - .12, AXIS + .35, UP)
    d.wall('splicer', 'S', y0 + .12, -35.75, UP)
    d.put('school_chair', -35.7, AXIS - 2.1, UP, 160)
    w.decal('calendar', .52, (x1 - .12, AXIS - 1.5, UP + 1.65), (-1, 0, 0))
    w.decal('smoking', .75, (-36.2, y0 + .12, UP + 1.85), (0, 1, 0))
    d.put('cans_tall', -37.65, AXIS - 2.95, UP, 0)
    d.put('cans', -37.6, AXIS + 2.95, UP, 40)
    d.put('cans_low', -36.0, AXIS + 1.35, UP, 80, solid=False)
    d.case(-35.05, AXIS + 2.62, UP, 90, name='FILM CANS')
    d.lamp(-36.0, AXIS + .4, UP + 2.45, '#ffc27a', 5, 6)
    d.lamp(-36.9, AXIS + .1, UP + 1.5, '#fff0cf', 2, 3)


def stalls(d):
    w = d.w
    w.zone, w.room = HALL, 1.0
    z = plan.rise
    for k in range(LINES):
        x = FIRST + PITCH * k
        for s in (-1, 1):
            for j, y in enumerate((7.26, 8.94)):
                if (k, s, j) in ((3, 1, 0), (5, -1, 1)):
                    continue            # Somebody needed the room.
                d.put('seats3_down' if (k * 3 + j + s) % 5 == 0 else 'seats3', x, AXIS + s * y, z(x) - .02, -90)
        if k in (1, 2, 3, 4):
            # From here one saw best. Something big thought so too.
            if k != 3:
                d.put('seats4_right', x, AXIS - 3.36, z(x) - .02, -90)
            if k != 2:
                d.put('seats4_left', x, AXIS + 3.36, z(x) - .02, -90)
            continue
        for y in (-3.36, -1.12, 1.12, 3.36):
            d.put('seats4', x, AXIS + y, z(x) - .02, -90)
    d.put('seat_heap0', -43.0, AXIS + 1.9, z(-43.0), 20)
    for i, (x, y) in enumerate(((-45.4, -1.4), (-44.6, 1.2), (-48.0, 1.6), (-46.0, 5.4), (-41.2, -5.5), (-49.9, -3.0), (-43.3, 8.0))):
        d.put(f'tubs{i % 3}', x, AXIS + y, z(x), i * 77, solid=False)
    # The light of the house: hidden steps along the ceiling, fans on the walls.
    x0 = plan.STALLS[0]
    for i, x in enumerate((x0 + 3.4, x0 + 6.4, x0 + 9.6)):
        for s, side, line in ((1, 'N', NORTHERN), (-1, 'S', SOUTHERN)):
            d.wall('sconce_house', side, line, x, 3.35)
            d.main(x, line - s * .7, 3.8, HOUSE_LIGHT, 9, 8)
    for i in range(3):
        for s in (-1, 1):
            d.main(-49.5 + i * 4.6, AXIS + s * 9.6, 8.3, HOUSE_LIGHT, 34, 13)
    for x in (-39.4, -41.4):
        for y in (-7.2, 0, 7.2):
            d.main(x, AXIS + y, 3.4, HOUSE_LIGHT, 7, 7)
    # Doors, and where they lead.
    for y in plan.STALL_DOORS:
        for s in (-1, 1):
            d.put('leaf_wide', plan.WALL[0] - .06, y + s * 1.22, HIGH, s * 94)
        d.wall('way_out', 'E', plan.WALL[0], y, HIGH + 2.86)
        d.lamp(plan.WALL[0] - .7, y, HIGH + 2.5, '#5dff9c', .8, 4)
    d.wall('way_out', 'N', NORTHERN, plan.EXIT, CURB + 2.88)
    d.lamp(plan.EXIT, NORTHERN - .7, CURB + 2.6, '#5dff9c', .8, 4)
    # Small lamps at the ends of the rows show feet the way.
    for k in range(1, LINES, 2):
        for s in (-1, 1):
            d.lamp(FIRST + PITCH * k, AXIS + s * 5.6, z(FIRST + PITCH * k) + .3, '#ffb46a', .35, 2.5)
    w.decal('smoking', 1.3, (x0 + 3.4, NORTHERN, 1.72), (0, -1, 0))
    w.decal('machines', 1.5, (x0 + 6.4, SOUTHERN, 1.72), (0, 1, 0))
    for s in (-1, 1):
        w.decal('duck', .98, (x0, AXIS + s * 8.19, 1.75), (1, 0, 0))
    d.case(-50.6, AXIS - 10.9, CURB, 4)
    d.case(-39.0, AXIS + 10.95, HIGH, 88)
    d.case(-39.0, AXIS - 10.95, HIGH, 92)
    d.case(-43.9, AXIS + .2, z(-43.9), 60, name='BAG UNDER A SEAT')
    d.case(-39.05, AXIS, HIGH, 90)


def balcony(d):
    w = d.w
    w.zone = HALL
    for k, ((x, _), (_, z)) in enumerate(zip(ROWS, ROWS[1:])):
        for y in (-8.94, -7.26, -3.36, -1.12, 1.12, 3.36, 7.26, 8.94):
            if (k, y) in ((1, -3.36), (0, 7.26)):
                continue
            d.put('seats4' if abs(y) < 5 else 'seats3', x - .42, AXIS + y, z - .01, -90)
    for y in plan.BALCONY_DOORS:
        for s in (-1, 1):
            d.put('leaf_narrow', plan.WALL[0] - .06, y + s * .82, UP, s * 94)
        d.wall('way_out', 'E', plan.WALL[0], y, UP + 2.62)
        d.lamp(plan.WALL[0] - .7, y, UP + 2.3, '#5dff9c', .8, 4)
    d.case(-42.8, AXIS + 10.95, WALK, 90)
    d.case(-42.8, AXIS - 10.95, WALK, 88)
    d.put('tubs1', -42.6, AXIS + 5.5, WALK, 10, solid=False)
    d.put('tubs2', -42.5, AXIS - 4.4, WALK, 130, solid=False)
    for y in (-8.0, 0, 8.0):
        d.main(-40.6, AXIS + y, 8.2, HOUSE_LIGHT, 12, 9)


def frame(d):
    """Curtains round the screen."""
    d.w.zone = HALL
    x = plan.SHEET + .03
    d.put('curtain_l', x, AXIS - 6.34, CURB, 90)
    d.put('curtain_r', x, AXIS + 6.34, CURB, 90)
    d.put('pelmet', x + .06, AXIS, 7.78, 90)


def stage(d):
    w = d.w
    w.zone, w.room = STAGE, .7
    x0, y0, x1, y1 = plan.BACK
    d.put('horns', -53.35, AXIS, CURB, 90)
    d.put('tin_heart', -55.6, AXIS + 5.6, CURB, 78)
    d.put('magnet', -55.55, AXIS - 5.0, CURB, 96)
    d.put('moon', -54.6, AXIS + 2.0, 7.86, 90, solid=False)
    d.put('cloud', -53.6, AXIS + 6.4, 7.86, 80, solid=False)
    d.put('cloud', -54.9, AXIS - 7.6, 7.86, 100, solid=False)
    d.wall('weights', 'W', x0, AXIS + 9.6, CURB)
    d.wall('weights', 'W', x0, AXIS - 8.7, CURB)
    d.put('costumes', -54.0, AXIS + 9.9, CURB, 8)
    d.put('crate', -52.6, AXIS + 7.6, CURB, 12)
    d.put('crate', -52.7, AXIS + 7.5, CURB + .36, 40, solid=False)
    d.put('scrap_small', -56.0, AXIS + .6, CURB, 0)
    d.put('cable_long', -54.4, AXIS - 1.8, 7.9, 80, solid=False)
    d.put('mattress', -55.7, AXIS + 2.4, CURB, 4)
    d.case(-56.1, AXIS + 7.8, CURB, 82, name='PROPS')
    d.case(-52.6, AXIS - 6.3, CURB, 6)
    d.case(-55.9, AXIS - 1.4, CURB, 94, name='SPARE THUNDER')
    for x, y, z, p in ((-54.6, 8.4, 6.0, 12), (-54.6, -8.4, 6.0, 12), (-54.9, 1.0, 7.9, 9)):
        d.put('lamp_works', x, AXIS + y, z, 0, solid=False)
        d.lamp(x, AXIS + y, z - 1.5, '#ffb872', p, 9)
    w.decal('exit', .9, (-54.0, SOUTHERN - .001, 3.35), (0, 1, 0))
    d.lamp(-54.0, SOUTHERN + .6, 3.2, '#5dff9c', .8, 4)


def star(d):
    w = d.w
    w.zone, w.room = STAGE, .8
    x0, y0, x1, y1 = plan.STAR
    d.wall('star_table', 'N', y1, -48.9, CURB)
    d.wall('sofa_short', 'S', y0, -48.4, CURB, tint='#b0566a')
    d.search('wardrobe', 'E', x1, y0 + 1.0, CURB, tint='#e6d8c8')
    d.put('costumes', -50.7, y0 + .38, CURB, 0)
    d.put('mail', -50.8, y1 - .42, CURB, 0)
    d.put('vase_tall', x1 - .4, y1 - .4, CURB)
    d.wall('poster_tin', 'S', y0, -48.4, 2.05, scale=.75)
    d.case(-47.0, y1 - 1.35, CURB, 90, name='HAT BOX')
    d.lamp(-48.9, y1 - .8, 1.6, '#ffe2bc', 5, 5)
    d.lamp(-50.8, (y0 + y1) / 2, 2.6, WARM, 2.5, 5)
    # What the door says.
    w.decal('star', .34, (x0 - .30, plan.STAR_DOOR + .95, 2.02), (-1, 0, 0))
    w.decal('steel', .72, (x0 - .30, plan.STAR_DOOR + 1.05, 1.62), (-1, 0, 0))
    w.decal('smell', .72, (x0 - .30, plan.STAR_DOOR + 1.05, 1.32), (-1, 0, 0))
    d.put('leaf_plain', x0 + .06, plan.STAR_DOOR + .56, CURB, 88)


def washroom(d):
    w = d.w
    w.zone, w.room = NORTH, .9
    x0, y0, x1, y1 = plan.WASH
    for i in range(3):
        d.wall('washbasin', 'N', y1, -36.9 + i * 1.05, HIGH)
    for i in range(3):
        d.wall('stall', 'N', y1, x1 - .62 - i * 1.09, HIGH)
    d.wall('radiator', 'S', y0, -33.6, HIGH)
    d.case(-32.5, y1 - .5, HIGH, 3)
    d.put('papers1', -32.2, y0 + 1.1, HIGH, 40, solid=False)
    d.lamp(-34.6, (y0 + y1) / 2, HIGH + 2.4, '#ffe6bd', 7, 7)
    d.put('lamp_globe', -34.6, (y0 + y1) / 2, HIGH + 2.45, 0, solid=False)


def cloakroom(d):
    w = d.w
    w.zone, w.room = SOUTH, .9
    x0, y0, x1, y1 = plan.CLOAKS
    d.wall('lost', 'S', y0, -36.4, HIGH)
    d.put('coats', -33.2, y0 + .55, HIGH, 0)
    d.put('coats', -31.4, y0 + .55, HIGH, 0)
    d.put('suitcase', -34.6, y0 + .4, HIGH, 8, '#7a4a34')
    d.put('suitcase_mid', -34.75, y0 + .9, HIGH, 70, '#2f6a70')
    d.case(-31.0, y1 - .5, HIGH, 4, name='LOST PROPERTY')
    d.case(-37.4, y1 - .55, HIGH, 92)
    d.lamp(-34.4, (y0 + y1) / 2, HIGH + 2.4, WARM, 7, 7)
    d.put('lamp_globe', -34.4, (y0 + y1) / 2, HIGH + 2.45, 0, solid=False)


def passages(d):
    w = d.w
    w.zone, w.room = PASSAGE, .9
    x0, y0, x1, y1 = plan.EXITS
    for s in (-1, 1):
        d.put('leaf_half', plan.OUTER_EXIT + s * .76, y1 - .06, CURB, 184 if s < 0 else -4)
    d.wall('bucket', 'E', x1, y0 + 1.0, 1.55)
    d.put('tubs0', x0 + .6, y1 - .7, CURB, 10, solid=False)
    d.lamp((x0 + x1) / 2, (y0 + y1) / 2, 2.5, '#ffe6bd', 4, 6)
    w.zone = STAGE
    x0, y0, x1, y1 = plan.ALLEY
    d.put('leaf_half', plan.STAGE_EXIT - .76, y0 + .02, CURB, 94)
    d.lamp((x0 + x1) / 2, (y0 + y1) / 2, 2.5, '#ffe6bd', 4, 6)
    d.wall('bucket', 'W', x0, y1 - .8, 1.55)
