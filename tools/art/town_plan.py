"""The town of Stillwater below the station: where its streets, squares, water and buildings lie.

Map axes as everywhere in the world tools: x = east, y = north, in metres. The town's level is ground.TOWN.
Rectangles are (x0, y0, x1, y1).
"""

# The wall between the valley and the town: its face, and how far its top reaches back. The promenade runs along it.
WALL, TOP = -79.4, -76.7
STAIRS = (3.2, 13.6, 3.2)                 # half the width of the platform, where the flights end, how far they stand out from the wall
RAMP = (-46, -41, -16, 6.0)               # the road down: end of its platform, where it begins to fall, its foot, its width

# Streets and squares.
WALL_STREET = (-71, -91, 50, WALL)
MAIN_STREET = (-7, -199, 7, -91)
COW_LANE = (-71, -127, 44, -121)
SQUARE = (-27, -157, 27, -127)
FONDUE_LANE = (-71, -163, 44, -157)
STATION_STREET = (-71, -185, -7, -178)
QUAY = (44, -199, 50, -91)                # west bank of the canal
FAR_QUAY = (58, -199, 61, -80)            # its east bank
LANE = (-71, -199, -61, -91)              # behind the houses on the west side
RAILS = (-80, -210.5, 80, -199)           # two tracks from tunnel to tunnel
YARD = (-71, -231, 49, -210.5)            # south of the tracks: freight and the lower lift
STREETS = (WALL_STREET, MAIN_STREET, COW_LANE, SQUARE, FONDUE_LANE, STATION_STREET, QUAY, FAR_QUAY)

# The big buildings.
STORE = (-41, -121, -7, -91)
CINEMA = (-57, -157, -27, -127)
STATION = (-57, -197, -17, -185)
CHURCH = (27, -151, 44, -133)
CHEESE = (10, -197, 42, -165)
MILL = (61, -91, 71, -80)

# Ways over the canal: middle, half its width (north to south).
BRIDGES = [(-102, 3.0), (-142, 2.2), (-174, 2.0), (-204.75, 5.75)]
# The stream comes down from the valley here: where it begins to fall, its height there, where it reaches the canal's bed.
CASCADE = (-78, -3.6, -94)

# The pylons of lift 3 stand astride Main Street: x, y, height of the rope.
TOWERS = [(0, -100, 21), (0, -184, 27)]
