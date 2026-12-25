"""The town of Stillwater below the station: where its streets, squares, water and buildings lie.

Map axes as everywhere in the world tools: x = east, y = north, in metres. The town's level is ground.TOWN.
Rectangles are (x0, y0, x1, y1).
"""

# Streets and squares.
WALL_STREET = (-71, -91.5, 71, -78.5)     # along the foot of the wall
MAIN_STREET = (-9, -199, 9, -91.5)
COW_LANE = (-71, -132, -9, -124)          # between the department store and the cinema
SQUARE = (-25, -162, 25, -132)
FONDUE_LANE = (-71, -170, -9, -162)       # south of the cinema
STATION_SQUARE = (-64, -184, -9, -170)
QUAY = (45, -199, 50, -91.5)              # west bank of the canal
FAR_QUAY = (58, -199, 61, -91.5)          # its east bank
MILL_LANE = (9, -171, 50, -162)           # from the square to the canal
RAILS = (-80, -210.5, 80, -199)           # two tracks from tunnel to tunnel
YARD = (-71, -231, 49, -210.5)            # south of the tracks: freight and the lower lift
LANE = (-71, -199, -63, -91.5)            # behind the houses on the west side

# Building sites.
STORE = (-62, -124, -10, -93)
CINEMA = (-59, -161, -26, -133)
STATION = (-62, -198, -14, -184)
CHURCH = (25, -161, 42, -134)
CHEESE = (10, -198, 42, -172)

# Ways over the canal: middle, half its width (north to south).
BRIDGES = [(-85, 4.5), (-147, 2.2), (-176, 2.0), (-205, 4.5)]
