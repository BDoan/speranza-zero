"""Lists that tell the game about the machine hall: its parts and the ways between them, the names of its rooms, and
where light is measured for people. Rectangles are written in the axes of the tools and turned into those of the game."""
from dam import CONTROL, CREST, DOOR, EAST, GATE, HALL, HOLE, SHAFT, TOWER, UP, WEST

VALLEY = 0
NAVE, CELLAR, CREW, OFFICE, STRONG, STAIRS, LIFT, TUNNEL = range(1, 9)
X0, Y0, X1, Y1 = HALL
DEEP = -6.0
METAL = 1
VAULT = (SHAFT[0], 88, SHAFT[0] + 10, 98)
W = (-56, 79)                                                               # the corner from which the crew's rooms are measured
ROOMS = {'corridor': (0, 5, 19, 8), 'workshop': (0, 0, 12, 5), 'canteen': (0, 8, 8, 19), 'bunks': (8, 8, 14, 14), 'washroom': (14, 8, 19, 14), 'stores': (8, 14, 19, 19)}
ROOMS = {k: (W[0] + a, W[1] + b, W[0] + c, W[1] + d) for k, (a, b, c, d) in ROOMS.items()}
GUARD = (WEST - 3, 79, WEST + 3, 87)


def block(r, z0, z1):
    """Least and greatest x, height and z in the game."""
    x0, y0, x1, y1 = r
    return [round(v, 2) for v in (x0, z0, -y1, x1, z1, -y0)]


def parts():
    """Which part a place belongs to: the first box that holds it. Outside of all of them is the valley."""
    grown = lambda r, d=.5: (r[0] - d, r[1] - d, r[2] + d, r[3] + d)
    return [[k, *block(r, z0, z1)] for k, r, z0, z1 in (
        (STAIRS, grown(TOWER, .45), -1, CREST), (LIFT, (X1 + .6, 78.8, SHAFT[2] + .5, 83.8), -1, CREST), (STRONG, (X1 + .6, 87.5, VAULT[2] + .5, 98.5), -1, 4.4),
        (OFFICE, (CONTROL[0] - 4.4, 73.8, CONTROL[2] + .3, 78.85), 5, 8.8), (TUNNEL, (EAST - GATE / 2 - .2, 71.3, EAST + GATE / 2 + .2, 78.7), -1, 4.8),
        (CREW, (WEST - GATE / 2 - .2, 71.3, WEST + GATE / 2 + .2, 79), -1, 4.8), (CREW, (GUARD[0] - .4, 78.6, X0 - .5, 98.5), -1, 5),
        (CELLAR, (X0 - .4, Y0 - .5, X1 + .4, Y1 + .4), -7, -.25), (NAVE, (X0 - .5, Y0 - .3, X1 + .6, Y1 + .4), -.25, 17.5))]


def ways():
    """Openings through which one part is seen from another: both parts, and the box of the opening, as deep as the wall round it."""
    across = lambda x0, x1, y0, y1, z0, z1: block((x0, y0, x1, y1), z0, z1)
    east = lambda y0, y1, z0, z1: block((X1, y0, SHAFT[0], y1), z0, z1)
    west = lambda y0, y1, z0, z1: block((X0 - 1, y0, X0, y1), z0, z1)
    down = lambda x0, y0, x1, y1, z=0.0: block((x0, y0, x1, y1), z - .6, z)
    g = GATE / 2
    return [
        [VALLEY, TUNNEL, *across(EAST - g, EAST + g, 69.2, 71.8, 0, GATE)], [TUNNEL, NAVE, *across(EAST - g, EAST + g, Y0 - .6, Y0, 0, GATE)],
        [VALLEY, CREW, *across(WEST - g, WEST + g, 69.2, 71.8, 0, GATE)],
        [CREW, NAVE, *west(84, 87, 0, 3.2)], [CREW, NAVE, *west(94.3, 96.7, 0, 2.8)],
        [NAVE, STAIRS, *west(79.85, 81.15, 0, 2.4)], [NAVE, STAIRS, *west(79.85, 81.15, UP, UP + 2.4)],
        [NAVE, LIFT, *east(79.5, 83.1, 0, 3.6)], [NAVE, STRONG, *east(90, 94, 0, 3.6), 'vault'],
        [NAVE, CELLAR, *down(-19.5, 94, -16.5, 101)], [NAVE, CELLAR, *down(16.5, 94, 19.5, 101)], [NAVE, CELLAR, *down(6.1, 90.1, 11.9, 95.9)],
        [NAVE, OFFICE, *across(-33.8, -18.8, Y0 - .3, Y0, UP, 7.9)],
        [VALLEY, OFFICE, *across(-33.6, -18.8, 73, CONTROL[1], 6.2, 7.8)], [VALLEY, OFFICE, *across(DOOR - .65, DOOR + .65, 72.7, CONTROL[1], UP, 7.4)],
        [VALLEY, STAIRS, *down(TOWER[0], TOWER[1], HOLE, TOWER[3], CREST)], [VALLEY, LIFT, *down(*SHAFT, CREST)]]


def places():
    """What the screen calls the place somebody is in: rectangle, height of the floor, name, how high the room is. The first that fits counts."""
    out = [((CONTROL[0] - 4.2, 74, CONTROL[2], 79), UP, 'CONTROL ROOM', 3.4), ((X0, Y0, X1, Y1), DEEP, 'TURBINE CELLAR', 5.4), (VAULT, 0, 'STRONG ROOM', 4),
           ((X1, SHAFT[1], SHAFT[2], SHAFT[3]), 0, 'FREIGHT LIFT', CREST - .6), (TOWER, 0, 'STAIR TOWER', CREST - .6), ((WEST - 3, 71, WEST + 3, 87), 0, 'WEST GATE', 4.6),
           ((EAST - GATE / 2, 71, EAST + GATE / 2, 79), 0, 'EAST GATE', 4.4)]
    out += [(ROOMS[k], 0, name, 3.2) for k, name in (('workshop', 'WORKSHOP'), ('canteen', 'CANTEEN'), ('bunks', "CREW'S BUNKS"), ('washroom', 'WASHROOM'), ('stores', 'STORES'), ('corridor', "CREW'S CORRIDOR"))]
    out += [((X0, Y0, X1, Y1), 0, 'MACHINE HALL', 16)]
    return [[r[0], -r[3], r[2], -r[1], z, name, tall] for r, z, name, tall in out]


def tops():
    """What one can walk on over the rooms. Only the map asks for it."""
    return [[HOLE, -TOWER[3], SHAFT[0], -78.4, CREST, 'ROAD ON THE DAM']]


def rooms():
    """The crew's rooms, whose furniture is drawn room by room: least and greatest x and z in the game."""
    return [[r[0], -r[3], r[2], -r[1]] for r in (*ROOMS.values(), (GUARD[0], 71, GUARD[2], 87))]


def shut():
    """What stands in the way while a door is shut: a box as in the list of the solid things (middle, half sizes, turn, surface, blocks).
    Shots go through the bars of the lift's gates."""
    lift = (SHAFT[1] + SHAFT[3]) / 2
    return {'below': [36.6, 1.8, -lift, .12, 1.8, 1.8, 0, METAL, 2], 'above': [37.0, CREST + 1.1, -lift + .3, .12, 1.1, 1.8, 0, METAL, 2], 'vault': [36.1, 1.8, -92, .15, 1.8, 2.0, 0, METAL, 3]}


# Where light round people is measured, on squares of so many metres: least x and y, squares along x and y, floors, height of the lowest, from floor to floor, metres.
# The last one is the road on top of the dam.
PEOPLE = [dict(x0=-64, y0=71, nx=56, ny=17, z0=-6.0, step=5.6, levels=3, wide=2), dict(x0=-44, y0=79, nx=7, ny=5, z0=0.0, step=2.4, levels=10, wide=1),
          dict(x0=37, y0=79, nx=5, ny=5, z0=0.0, step=4.8, levels=6, wide=1), dict(x0=-46, y0=73, nx=46, ny=6, z0=CREST, step=4, levels=1, wide=2)]


def lakes():
    """The round windows in the vault: middle and radius."""
    return [(X0 + 9 * (k + .5), (Y0 + Y1) / 2, 16.2, 1.44) for k in range(8)]
