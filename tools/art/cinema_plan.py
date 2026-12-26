"""The cinema LUX from inside: where its walls, floors and doors are, and the lists that tell the game about them.

Rectangles are (x0, y0, x1, y1) in the axes of the tools (x = east, y = north), heights count from the street.
One comes in from the square in the east. The film runs in the west, from the booth over the lobby.
"""
import ground
import town_plan

STREET = ground.TOWN
VALLEY = 0
LOBBY, HALL, BOOTH, STAGE, NORTH, SOUTH, PASSAGE = range(1, 8)      # parts that are hidden one by one

SITE = town_plan.CINEMA
AXIS = (SITE[1] + SITE[3]) / 2          # the middle of the screen, of the lobby and of everything else
CURB = .10                              # the floor of the lobby
HIGH = 1.0                              # the back of the stalls, and what leads there
UP = 5.2                                # the gallery, the back of the balcony and the booth
SOUTHERN, NORTHERN = -153.6, -130.4     # inner faces of the walls of lobby and hall

HOUSE = (-38.0, SOUTHERN, -30.1, NORTHERN)       # the lobby
WALL = (-38.3, -38.0)                            # between lobby and hall
STALLS = (-51.5, SOUTHERN, -38.3, NORTHERN)
PROSCENIUM = (-51.8, -51.5)                      # between hall and stage
BACK = (-56.65, SOUTHERN, -51.8, NORTHERN)
ROOF, LOFT, LID = 9.1, 9.1, 8.7                  # ceilings of hall, stage and lobby

DAIS = -35.6                                     # the high part of the lobby and the gallery over it end here
STEPS = (-35.6, -34.1)                           # five steps up to it
CABIN = (-38.0, AXIS - 3.4, -34.4, AXIS + 3.4)   # the booth hangs over the lobby
FRONT, REAR = -49.4, -39.9                       # the stalls rise between these
BALCONY = -43.4                                  # its front
ROWS = [(-39.8, UP), (-40.8, UP - .35), (-41.8, UP - .70)]      # up to where each step of the balcony goes, and how high it is
WALK = UP - 1.05                                 # along the front of the balcony

STREET_DOORS = (AXIS - 2.35, AXIS + 2.35)        # two of the four doors to the square stand open
STALL_DOORS = BALCONY_DOORS = (-148.5, -135.5)
STAGE_DOORS = (-151.5, -132.5)
EXIT = -50.5                                     # from the front of the stalls to Cow Lane
OUTER_EXIT, STAGE_EXIT = -49.5, -54.0            # doors in the outer walls
SIDE_DOOR = -36.5                                # to the washroom, the cloakroom and the booth

EXITS = (-51.4, -130.1, -47.8, -127.35)          # the passage to Cow Lane
WASH = (-38.0, -130.1, -30.1, -127.35)
CLOAKS = (-38.0, -156.65, -30.1, -153.9)
ALLEY = (-55.2, -156.65, -52.8, SOUTHERN)        # from the stage to Fondue Lane
STAR = (-52.5, -156.65, -46.5, -153.9)           # the star's dressing room
STAR_DOOR = -155.5

SCREEN = (AXIS - 5.6, .85, AXIS + 5.6, 6.75)     # least y and height, greatest y and height …
SHEET = -51.9                                    # … on this line
LENS = (-37.6, AXIS, UP + 1.42)                  # where the light of the film comes from
WINDOWS = ((AXIS, 1.1), (AXIS - 1.9, .7), (AXIS + 1.9, .7))      # from the booth into the hall: middle, width
SILL, HEAD = UP + 1.05, UP + 1.85

STAIR = dict(foot=AXIS + 5.4, turn=-132.4, wide=2.0, land=2.96, edge=-32.1)      # the northern one; the other is its mirror


OUTSIDE = [((HOUSE[2], y - .85, SITE[2] - 2.7, y + .85), 2.5) for y in STREET_DOORS]        # holes in the outer walls, and how high they are
OUTSIDE += [((OUTER_EXIT - .75, EXITS[3], OUTER_EXIT + .75, SITE[3] + .1), 2.3), ((STAGE_EXIT - .75, SITE[1] - .1, STAGE_EXIT + .75, ALLEY[1]), 2.3)]
# Doors to the small rooms, through the thick walls round lobby and hall: their holes, and up to where they go.
DOORS = [((SIDE_DOOR - .65, NORTHERN, SIDE_DOOR + .65, WASH[1]), HIGH + 2.2), ((SIDE_DOOR - .65, CLOAKS[3], SIDE_DOOR + .65, SOUTHERN), HIGH + 2.2),
         ((EXIT - .8, NORTHERN, EXIT + .8, EXITS[1]), CURB + 2.4), ((ALLEY[2], STAR_DOOR - .55, STAR[0], STAR_DOOR + .55), CURB + 2.2)]
HOLLOW = [(BACK[0], SOUTHERN, HOUSE[2], NORTHERN), EXITS, WASH, CLOAKS, ALLEY, STAR, *(r for r, _ in DOORS)]          # what is not wall, seen from the town


def rise(x):
    """The floor of the stalls."""
    return CURB + (HIGH - CURB) * min(1, max(0, (x - FRONT) / (REAR - FRONT)))


def mirror(y):
    return 2 * AXIS - y


def block(r, z0, z1):
    """Least and greatest x, height and z in the game."""
    x0, y0, x1, y1 = r
    return [round(v, 2) for v in (x0, z0 + STREET, -y1, x1, z1 + STREET, -y0)]


def parts():
    """Which part a place belongs to: the first box that holds it. Outside of all of them is the town."""
    grown = lambda r, d=.15: (r[0] - d, r[1] - d, r[2] + d, r[3] + d)
    return [[k, *block(r, z0, z1)] for k, r, z0, z1 in (
        (BOOTH, grown(CABIN), UP - .1, UP + 3.2), (NORTH, grown(WASH), HIGH - .5, HIGH + 3), (SOUTH, grown(CLOAKS), HIGH - .5, HIGH + 3),
        (PASSAGE, grown(EXITS), -.3, 3.1), (STAGE, grown(STAR), -.3, 3.1), (STAGE, grown(ALLEY), -.3, 3.1),
        (LOBBY, (HOUSE[0] - .15, HOUSE[1] - .15, HOUSE[2] + .3, HOUSE[3] + .15), -.3, LID + .3),
        (HALL, (STALLS[0] - .2, STALLS[1] - .15, STALLS[2] + .15, STALLS[3] + .15), -.3, ROOF + 1), (STAGE, (BACK[0] - .3, BACK[1] - .15, BACK[2] + .1, BACK[3] + .15), -.3, ROOF + 1))]


def ways():
    """Openings through which one part is seen from another: both parts, and the box of the opening, as deep as the wall round it."""
    west = lambda y, wide, z0, z1, x: block((x[0], y - wide / 2, x[1], y + wide / 2), z0, z1)
    north = lambda x, wide, z0, z1, y: block((x - wide / 2, y[0], x + wide / 2, y[1]), z0, z1)
    out = [[VALLEY, LOBBY, *west(y, 1.7, CURB, CURB + 2.5, (HOUSE[2], HOUSE[2] + .3))] for y in STREET_DOORS]
    out += [[LOBBY, HALL, *west(y, 2.4, HIGH, HIGH + 2.5, WALL)] for y in STALL_DOORS]
    out += [[LOBBY, HALL, *west(y, 1.6, UP, UP + 2.3, WALL)] for y in BALCONY_DOORS]
    out += [[BOOTH, HALL, *west(y, wide, SILL, HEAD, WALL)] for y, wide in WINDOWS]
    out += [[LOBBY, BOOTH, *north(SIDE_DOOR, 1.1, UP, UP + 2.2, (CABIN[3] - .15, CABIN[3] + .1))]]
    out += [[HALL, STAGE, *west(y, 1.4, CURB, CURB + 2.3, PROSCENIUM)] for y in STAGE_DOORS]
    out += [[HALL, PASSAGE, *north(EXIT, 1.6, CURB, CURB + 2.4, (NORTHERN, NORTHERN + .3))], [PASSAGE, VALLEY, *north(OUTER_EXIT, 1.5, CURB, CURB + 2.3, (-127.35, -127))],
            [STAGE, VALLEY, *north(STAGE_EXIT, 1.5, CURB, CURB + 2.3, (-157, -156.65))],
            [LOBBY, NORTH, *north(SIDE_DOOR, 1.3, HIGH, HIGH + 2.2, (NORTHERN, NORTHERN + .3))], [LOBBY, SOUTH, *north(SIDE_DOOR, 1.3, HIGH, HIGH + 2.2, (SOUTHERN - .3, SOUTHERN))]]
    return out


def places():
    """What the screen calls the place somebody is in: least and greatest x and z, height of the floor, name, how high it is. The first that fits counts."""
    out = [(CABIN, UP, 'PROJECTION ROOM', 3.2), (WASH, HIGH, 'WASHROOM', 3.0), (CLOAKS, HIGH, 'CLOAKROOM', 3.0), (STAR, CURB, 'THE STAR\'S ROOM', 3.0),
           ((BALCONY, SOUTHERN, WALL[1], NORTHERN), WALK, 'BALCONY', 6.0), (EXITS, CURB, 'WAY OUT', 3.0), (ALLEY, CURB, 'STAGE DOOR', 3.0),
           ((DAIS - 2.4, SOUTHERN, HOUSE[2], NORTHERN), UP - 1.2, 'GALLERY', 4.4), (HOUSE, CURB, 'LOBBY', 5.0), (BACK, CURB, 'BEHIND THE SCREEN', 9.0), (STALLS, CURB, 'STALLS', 9.0)]
    return [[r[0], -r[3], r[2], -r[1], round(z + STREET, 2), name, tall] for r, z, name, tall in out]


def rooms():
    """Small rooms whose furniture is drawn room by room: least and greatest x and z in the game."""
    return [[r[0], -r[3], r[2], -r[1]] for r in (WASH, CLOAKS, STAR)]


# Where light round people is measured, on squares of so many metres: least x and y, squares along x and y, floors, height of the lowest, from floor to floor, metres.
PEOPLE = [dict(x0=-57, y0=-157, nx=27, ny=30, z0=STREET + CURB, step=2.55, levels=3, wide=1)]
