"""The town of Stillwater below the station: where its streets, squares, water and buildings lie.

Map axes as everywhere in the world tools: x = east, y = north, in metres. The town's level is ground.TOWN.
Rectangles are (x0, y0, x1, y1).
"""

# The wall between the valley and the town: its face, and how far its top reaches back. The promenade runs along it.
WALL, TOP = -79.4, -76.7
STAIRS = (3.2, 14.2, 3.2)                 # half the width of the platform, where the flights end, how far they stand out from the wall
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

# The houses: where each stands, how many storeys, colour of its walls and shutters, which way the ridge runs (x, y, hip all
# round, or flat), its style, the sides with an arcade, and what the ground floor of each front is made of, from left to right
# seen from the street. `open:` is a shop one can go into, `passage` leads through the house.
HOUSES = [dict(at=at, high=high, wall=wall, leaves=leaves, roof=roof, style=style, **more) for at, high, wall, leaves, roof, style, more in (
    # Between Main Street and the canal, round a courtyard.
    ((7, -102, 18, -91), 3, 'ochre', 'green', 'hip', 'rich', dict(arcade='WN', W='shop:watches door win', N='shop:travel door')),
    ((18, -102, 27, -91), 2, 'sand', 'red', 'y', 'half', dict(N='open:bakery door', pitch=.95, room=(20.2, -98, 26.7, -91.3))),
    ((27, -102, 35, -91), 2, 'sky', 'blue', 'x', 'plain', dict(N='passage win')),
    ((35, -102, 44, -91), 3, 'terracotta', 'green', 'hip', 'rich', dict(N='shop:barber door', E='win door win win')),
    ((7, -111.5, 18, -102), 3, 'rose', 'teal', 'y', 'plain', dict(arcade='W', W='open:shoes door win', room=(10.3, -108.6, 17.4, -102.3))),
    ((7, -121, 18, -111.5), 4, 'white', 'blue', 'hip', 'rich', dict(arcade='WS', W='shop:pharmacy door', S='shop:flowers door win')),
    ((18, -121, 29, -111), 3, 'mint', 'brown', 'flat', 'plain', dict(S='shop:dentist door shop:lawyer', gap=('N', 2.75, 3.95))),
    ((29, -121, 36, -111), 2, 'ochre', 'brown', 'x', 'half', dict(S='passage win', pitch=.85)),
    ((36, -121, 44, -109), 3, 'cream', 'teal', 'hip', 'plain', dict(S='shop:grave door', E='win win door win')),
    # Behind the department store.
    ((-61, -101, -44, -91), 2, 'white', 'green', 'y', 'chalet', dict(N='win win shop:inn door win win', pitch=.52, up=.5)),
    ((-61, -111, -52, -101), 3, 'olive', 'brown', 'y', 'plain', dict(W='win door win win')),
    ((-52, -111, -44, -101), 3, 'wine', 'grey', 'y', 'plain', dict(E='door win win')),
    ((-61, -121, -44, -111), 3, 'cream', 'red', 'x', 'half', dict(S='shop:butcher door shop:ski win gate')),
    # South of the square.
    ((-57, -178, -47, -163), 3, 'sky', 'blue', 'hip', 'plain', dict(N='open:police door win', S='win door win win', room=(-54.6, -171.4, -47.3, -163.3))),
    ((-47, -178, -38, -163), 3, 'sand', 'green', 'x', 'rich', dict(N='shop:bank door', S='win door win win')),
    ((-38, -178, -27, -163), 3, 'white', 'red', 'y', 'half', dict(N='passage shop:rain', S='gate passage', pitch=.85)),
    ((-27, -178, -17, -163), 3, 'rose', 'grey', 'x', 'plain', dict(N='shop:piano door win', S='win win door win')),
    ((-17, -178, -7, -163), 4, 'ochre', 'teal', 'hip', 'rich', dict(arcade='EN', E='win door open:cafe win', N='open:cafe door', S='win win door win', room=(-16.7, -177.4, -10.3, -166.3))),
    # Along the far side of the canal, with their backs to the cliff.
    ((61, -103, 71, -93), 2, 'white', 'green', 'x', 'chalet', dict(W='win door win win', pitch=.55, up=.4)),
    ((61, -112, 71, -103), 3, 'ochre', 'blue', 'y', 'plain', dict(W='shop:hats door win')),
    ((61, -123, 71, -112), 2, 'rose', 'brown', 'x', 'half', dict(W='open:toys door win win', pitch=.85, room=(61.3, -118.8, 68.4, -112.3))),
    ((61, -138, 71, -128), 3, 'terracotta', 'teal', 'y', 'rich', dict(W='win door win win')),
    ((61, -158, 71, -147), 3, 'mint', 'grey', 'y', 'plain', dict(W='win win door win')),
    ((61, -172, 71, -163), 2, 'white', 'red', 'x', 'chalet', dict(W='win door win', pitch=.55, up=.4)),
    ((61, -183, 71, -172), 3, 'sky', 'blue', 'y', 'rich', dict(W='win door win win')),
    ((61, -194, 71, -183), 2, 'sand', 'green', 'x', 'half', dict(W='gate door win', pitch=.85)),
)]
# The house nobody mended: one can climb what is left of it.
RUIN = (61, -147, 71, -138)

# The last lift out of the town, at the far end of the yard: middle of its station, which way its rope leaves.
LIFT = (-38, -221, 188)

# Trees: kind, x, y, size.
TREES = [('cypress', 28.3, -150.0, .85), ('cypress', 28.4, -133.9, .8), ('cypress', 42.4, -134.2, .9), ('cypress', 34.5, -104.3, .75), ('cypress', -12.2, -188.2, .8), ('cypress', -12.2, -194.0, .85),
         ('pine', -67.0, -96.6, 1.1), ('pine', -66.2, -114.0, .9), ('pine', -67.8, -131.5, 1.2), ('pine', -66.6, -152.0, 1.0), ('pine', -67.6, -172.0, 1.15), ('pine', -66.4, -192.0, .95),
         ('pine', -61.5, -228.6, 1.2), ('pine', -52.4, -229.4, .9), ('pine', -20.4, -228.8, 1.1), ('pine', -7.4, -229.6, .95), ('pine', 4.4, -226.4, 1.0), ('pine', 44.6, -228.4, 1.15), ('pine', 66.4, -210.6, 1.1)]

# Where one has a roof over one's head: name, rectangle. The game keeps rain and drones away from there.
ROOFS = [('LOAF & ORDER', (20.2, -98, 26.7, -91.3)), ('SOLE SURVIVOR', (10.3, -108.6, 17.4, -102.3)), ('POLICE', (-54.6, -171.4, -47.3, -163.3)), ('CAFÉ AU REVOIR', (-16.7, -177.4, -10.3, -166.3)),
         ('TOY SHOP', (61.3, -118.8, 68.4, -112.3)), ('GOODS SHED', (10, -229, 38, -215)), ('SIGNAL BOX', (-67, -217.5, -61, -212.5))]
# What stands there for all to see, without a way in: x and y of its middle, and its name on the map.
LANDMARKS = [(-24, -106, 'GALERIE'), (-42, -142, 'LUX'), (35, -142, 'CHURCH'), (26, -181, 'CHEESE WORKS'), (-37, -191, 'STATION'), (66, -85.5, 'MILL'), (0, -142, 'FONDUE')]
