"""The department store GALERIE STILLWATER from inside: where its walls, floors and doors are, and the lists that tell the game
about them.

Rectangles are (x0, y0, x1, y1) in the axes of the tools (x = east, y = north), heights count from the street.
Three floors lie round a well under the dome. Customers come from the east, those who can not wait through a broken window in
the south, and goods from the west.
"""
import math

import ground
import town_plan

STREET = ground.TOWN
VALLEY = 0
GROUND, HOME, BEDS, BACK, OFFICE = range(1, 6)      # parts that are hidden one by one

SITE = town_plan.STORE
AXIS = (SITE[1] + SITE[3]) / 2                      # the middle of the well, of the entrance and of the goods gate
CURB, FIRST, SECOND, LID = .10, 5.0, 9.9, 14.9      # the three floors, and the ceiling over the upper one
SLAB = .42
FLOORS = (CURB, FIRST, SECOND)

HOUSE = (-40.6, -119.7, -9.0, -92.3)                # inside of the outer walls
WALL = (-36.3, -36.0)                               # between the sales floors and what lies behind them
WELL = (-30.5, -112.5, -17.5, -99.5)
MIDDLE = (-24.0, AXIS)
EYE = 6.3                                           # radius of the opening under the dome
DRUM, TOP = 19.0, 24.75                             # where the glass of the dome begins, and where it ends

ALCOVE = (-109.5, -102.5)                           # here the upper floors reach back to the outer wall
GOODS = (HOUSE[0], ALCOVE[0], WALL[0], ALCOVE[1])
STAIRS = (HOUSE[0], ALCOVE[1] + .25, WALL[0], HOUSE[3])
CORNER = (HOUSE[0], HOUSE[1], WALL[0], ALCOVE[0] - .25)      # husbands, complaints, and the manager on top of them

GATE = (AXIS + .9, 1.7, 3.0)                        # the goods gate: middle, width and height of the part that is broken open
FRONT = (AXIS, 5.0, 3.5)                            # the great door
WINDOW = (-15.5, 2.4, .62, 2.5)                     # the broken shop window: x, width, sill and height
STAIR_DOOR = -100.9                                 # from the stairs to every floor
YARD_DOOR = -39.4                                   # from the goods to the stairs
STOCK_DOOR = AXIS                                   # from the goods to the ground floor
OFFICE_DOOR = -111.3

# The moving stairs, each from its foot to its top: y of the middle, x of both ends, heights.
UPWARD = ((-100.35, -18.7, -27.2, CURB, FIRST), (-111.65, -29.3, -20.8, FIRST, SECOND))
TREAD = 1.7                                         # their width with both sides

# How the back stairs turn: x of the middle of both flights, their width, y of the foot and of the turn, steps in a flight.
BACK_STAIR = dict(up=-39.5, on=-37.4, wide=1.9, foot=-98.6, turn=-94.3, steps=14)

OUTSIDE = [((SITE[0] - .1, GATE[0] - GATE[1] / 2, HOUSE[0], GATE[0] + GATE[1] / 2), CURB + GATE[2]), ((HOUSE[2], FRONT[0] - FRONT[1] / 2, SITE[2] - 1.6, FRONT[0] + FRONT[1] / 2), CURB + FRONT[2]),
           ((WINDOW[0] - WINDOW[1] / 2, SITE[1] - .1, WINDOW[0] + WINDOW[1] / 2, HOUSE[1]), WINDOW[2] + WINDOW[3])]      # holes in the outer walls, and where they end above the street


def block(r, z0, z1):
    """Least and greatest x, height and z in the game."""
    x0, y0, x1, y1 = r
    return [round(v, 2) for v in (x0, z0 + STREET, -y1, x1, z1 + STREET, -y0)]


def grown(r, d=.15):
    return r[0] - d, r[1] - d, r[2] + d, r[3] + d


def parts():
    """Which part a place belongs to: the first box that holds it. Outside of all of them is the town."""
    out = [(BACK, grown(STAIRS, .12), -.3, LID + .3), (BACK, grown(GOODS, .12), -.3, FIRST - SLAB), (OFFICE, grown(CORNER, .12), SECOND - .1, LID + .3)]
    house = (HOUSE[0] - .3, HOUSE[1] - .3, HOUSE[2] + .3, HOUSE[3] + .3)
    out += [(GROUND, house, -.3, FIRST - SLAB / 2), (HOME, house, FIRST - SLAB / 2, SECOND - SLAB / 2), (BEDS, house, SECOND - SLAB / 2, LID + .4)]
    x, y = MIDDLE
    out += [(BEDS, (x - EYE - .5, y - EYE - .5, x + EYE + .5, y + EYE + .5), LID, TOP)]
    return [[k, *block(r, z0, z1)] for k, r, z0, z1 in out]


def ways():
    """Openings through which one part is seen from another: both parts, and the box of the opening, as deep as the wall round it."""
    west = lambda y, wide, z0, z1, x: block((x[0], y - wide / 2, x[1], y + wide / 2), z0, z1)
    north = lambda x, wide, z0, z1, y: block((x - wide / 2, y[0], x + wide / 2, y[1]), z0, z1)
    out = [[VALLEY, GROUND, *west(FRONT[0], FRONT[1], CURB, CURB + FRONT[2], (HOUSE[2], HOUSE[2] + .3)), 'front'],
           [VALLEY, GROUND, *north(WINDOW[0], WINDOW[1], WINDOW[2], WINDOW[2] + WINDOW[3], (SITE[1], HOUSE[1]))],
           [VALLEY, BACK, *west(GATE[0], GATE[1], CURB, CURB + GATE[2], (SITE[0], HOUSE[0]))],
           [BACK, GROUND, *west(STOCK_DOOR, 2.0, CURB, CURB + 2.5, WALL)]]
    out += [[BACK, k, *west(STAIR_DOOR, 1.3, z, z + 2.3, WALL)] for k, z in zip((GROUND, HOME, BEDS), FLOORS)]
    out += [[k, k + 1, *block(WELL, z - SLAB, z)] for k, z in ((GROUND, FIRST), (HOME, SECOND))]
    out += [[OFFICE, BEDS, *west(OFFICE_DOOR, 1.1, SECOND, SECOND + 2.2, WALL)], [OFFICE, BEDS, *west(-115.6, 3.6, SECOND + .95, SECOND + 2.5, WALL)]]
    return out


def places():
    """What the screen calls the place somebody is in: least and greatest x and z, height of the floor, name, how high it is. The first that fits counts."""
    x, y = MIDDLE
    out = [(CORNER, SECOND, "MANAGER'S OFFICE", 4.0), (CORNER, FIRST, 'COMPLAINTS', 4.0), (CORNER, CURB, 'HUSBANDS', 4.0), (GOODS, CURB, 'GOODS IN', 4.0)]
    out += [(STAIRS, z, 'STAFF STAIRS', 4.6) for z in FLOORS]
    out += [((x - 4.5, y - 4.2, x + 4.5, y + 4.2), CURB, 'UNDER THE DOME', 4.6), (HOUSE, SECOND, 'BEDS', 5.4), (HOUSE, FIRST, 'HOME AND TOYS', 4.6), (HOUSE, CURB, 'FASHION', 4.6)]
    return [[r[0], -r[3], r[2], -r[1], round(z + STREET, 2), name, tall] for r, z, name, tall in out]


def rooms():
    """Small rooms whose furniture is drawn room by room: least and greatest x and z in the game."""
    return [[r[0], -r[3], r[2], -r[1]] for r in (GOODS, STAIRS, CORNER)]


# Where light round people is measured, on squares of so many metres: least x and y, squares along x and y, floors, height of the lowest, from floor to floor, metres.
PEOPLE = [dict(x0=-42, y0=-121, nx=34, ny=30, z0=STREET + CURB, step=2.45, levels=5, wide=1)]


PANE = 3.5                                          # how wide the windows of the upper floors are


def panes(z, top):
    """The great windows of an upper floor: where the middle of each one's foot is, which way it runs and which way it looks into the house, and heights of its lower and upper edge."""
    out = []
    for i in range(6):
        x = SITE[0] + 34 / 6 * (i + .5)
        if x > WALL[1] + 1.5:
            out += [((x, HOUSE[3]), (1, 0), (0, -1)), ((x, HOUSE[1]), (1, 0), (0, 1))]
    out += [((HOUSE[2], SITE[1] + 6.0 * (i + .5)), (0, 1), (-1, 0)) for i in range(5)]
    return [(at, along, way, z + 1.3, top - .75) for at, along, way in out]


def eye(n=40, r=EYE):
    """The outline of the opening under the dome."""
    x, y = MIDDLE
    return [(x + r * math.cos(math.tau * i / n), y + r * math.sin(math.tau * i / n)) for i in range(n)]
