"""Stillwater Dam: everything that stands in the valley. See ground.py for the axes.

    python -I level.py <texture folder> <out folder> [preview.jpg [camera names]]

Writes level.raw.blend (geometry, two uv sets, tints) and level.json (solids, places, lift lines).
"""
import json
import math
import os
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import bpy
import numpy as np
from mathutils import Matrix, Vector

import bl
import ground
from build import (BLUE, CREAM, DARK, GREEN, GREY, METAL, OCHRE, ORANGE, RED, ROSE, STONE, TEAL, YELLOW, World, materials, merge, rgb,
                   triangles, write_json)
from kit import xf

G = lambda x, y: float(ground.heights(x, y))
PLACES = {'crates': [], 'trees': [], 'bushes': [], 'lamps': [], 'stations': [], 'braziers': [], 'shelters': [], 'lifts': []}


def crate(w, x, y, yaw=0, z=0.0, kind='case'):
    p = w.space @ Vector((x, y, z))
    a = math.degrees(w.space.to_euler('XYZ').z) + yaw
    PLACES['crates'].append([round(p.x, 2), round(p.z, 2), round(-p.y, 2), round(math.radians(a), 3), kind])
    w.solid((1.0, .62, .62), (x, y, z + .31), yaw, METAL, 3)


def lamp(w, loc, color, power, reach):
    p = w.space @ Vector(loc)
    PLACES['lamps'].append([round(p.x, 2), round(p.z, 2), round(-p.y, 2), color, power, reach])


def drop(ob, test):
    """Removes faces nobody can see."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if test(f.normal, f.calc_center_median())], context='FACES')
    bm.to_mesh(ob.data)
    bm.free()


# ------------------------------------------------------------------ the dam
def dam(w):
    w.room, w.tile = .34, 2.6
    prof = [(83, 24), (78.6, 24), (78.6, 20.6), (70.8, 0), (70.0, -3.2), (84, -3.2)]
    n = 15
    edges = [-86 + 172 * i / n for i in range(n + 1)]
    for a, b in zip(edges, edges[1:]):
        c = (a + b) / 2
        j = w.rng.uniform(-.09, .09)
        if abs(c) < 17.5:
            p = [(83, 19.4), (80.6, 20.0), (78.6, 19.0), (76.0, 14.5), (71.2, 2.6), (69.4, .1), (67.6, -.75), (67.4, -3.2), (84, -3.2)]
        else:
            p = [(q[0] + j, q[1]) for q in prof]
        o = w.prism(p, b - a - .05, bevel=.06, m=xf((c, 0, 0)), mat='concrete', tint=rgb('#e9e2d4'))
        drop(o, lambda n, c: n.y > .8 or n.z < -.8)
    # Buttresses on the east wing; the name of the place is painted on the west wing.
    for x in (25.5, 36.5, 47.5, 58.5, 69.5):
        w.prism([(78.7, 23), (77.4, 23), (76.7, 20.0), (69.2, 0), (69.2, -3), (74, -3)], 1.5, bevel=.05, m=xf((x, 0, 0)), mat='concrete')
    # Piers and gates of the spillway.
    for x in (-17.3, -5.8, 5.8, 17.3):
        w.prism([(84, 27.6), (79.6, 27.6), (77.4, 24), (76.6, 19.5), (73.4, 11.0), (74.8, 10), (79, 10), (84, 10)], 1.5, bevel=.06, m=xf((x, 0, 0)), mat='concrete')
    for x in (-11.5, 0, 11.5):
        up = 1.5 if x == 0 else 0
        w.lathe([(3.9, -4.9), (3.9, 4.9)], 26, m=xf((x, 81.8, 21.0 + up), (0, 0, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ xf(rot=(0, 0, 137)), angle=86, mat='plate', tint=TEAL)
        for s in (-1, 1):
            for z in (19.2, 22.2):
                w.beam('steel', (x + s * 4.2, 78.2, z + up), (x + s * 4.7, 82.4, 21.4 + up), .22, .28)
        for z in (19.0, 20.4, 21.8, 23.2):
            w.b('plate', (9.7, .16, .18), (x, 81.8 - math.sqrt(max(.1, 3.98 ** 2 - (z - 21.0) ** 2)), z + up), tint=TEAL, bevel=0, solid=False)
    w.tile = 1.0
    # Crest: road slab, parapets, gantry, lamp posts, gate houses.
    w.b('concrete', (172, 5.2, .5), (0, 81.0, 24.1), bevel=.04, solid=False)
    for y in (78.5, 83.4):
        for i in range(29):
            x = -84 + i * 6
            w.b('concrete', (5.7, .22, 1.05), (x, y, 24.85), bevel=.03, solid=False)
    for x in (-23.5, 23.5):
        with w.at(x, 80.6, 24.2):
            w.b('plaster', (6.4, 4.8, 5.6), (0, 0, 2.8), tint=OCHRE, bevel=.05, solid=False)
            w.b('concrete', (6.9, 5.3, .32), (0, 0, 5.55), bevel=.04, solid=False)
            w.lathe([(5.2, 0), (0, 2.5)], 4, m=xf((0, 0, 5.7), (0, 0, 45), (1, .82, 1)), mat='tiles', sharp=20)
            for u in (-1.9, 0, 1.9):
                w.b('plain', (1.0, .12, 2.1), (u, -2.38, 3.0), tint=DARK, bevel=0, solid=False)
                w.frame(u, 1.95, 1.0, 2.1, y=-2.46, nx=2, nz=3, t=.07, miss=0)
                w.b('concrete', (1.3, .3, .16), (u, -2.45, 1.86), bevel=.02, solid=False)
    w.b('plate', (36, 1.3, .8), (0, 80.6, 27.9), tint=YELLOW, bevel=.03, solid=False)
    for x in (-11.5, 0, 11.5):
        w.b('plate', (2.2, 2.0, 1.4), (x, 80.6, 28.9), tint=CREAM, bevel=.05, solid=False)
        for s in (-1, 1):
            w.beam('steel', (x + s * 2.6, 79.6, 27.8), (x + s * 2.6, 78.3, 22.2), .05)
    for x in (-68, -50, -34, 34, 50, 68):
        w.tube([(x, 78.7, 24.4), (x, 78.7, 28.6), (x, 77.7, 29.3)], .07, 6, mat='steel')
        w.b('plate', (.36, .8, .16), (x, 77.4, 29.3), tint=CREAM, bevel=.03, solid=False)
    # Painted name, height marks and water stains down the face.
    nrm = Vector((0, -20.6, 7.8)).normalized()
    up = Vector((0, 7.8, 20.6)).normalized()

    def face(x, z):
        return (x, 70.8 + 7.8 * z / 20.6, z)
    w.decal('stillwater', 38, face(-45.5, 13.6), nrm, up, lift=.14)
    w.decal('four', 5.6, face(-22.6, 13.6), nrm, up, lift=.14)
    for i in range(34):
        x = -82 + i * 5 + w.rng.uniform(-1.6, 1.6)
        if abs(x) < 18.5 or any(abs(x - q) < 1.6 for q in (25.5, 36.5, 47.5, 58.5, 69.5)):
            continue
        h = w.rng.uniform(7, 17)
        w.decal(w.rng.choice(['leak0', 'leak1', 'leak2', 'leak2']), w.rng.uniform(2.6, 5.5), face(x, 20.6 - h / 2 - .1), nrm, up, h=h, lift=.12 + .004 * (i % 4))
    w.room, w.tile = 1.0, 1.0
    # Doors into the wall, with lamps.
    for x in (31, -64):
        w.b('concrete', (4.6, 2.4, 4.0), (x, 70.6, 2.0), bevel=.08)
        w.b('plate', (2.6, .14, 2.9), (x, 69.42, 1.45), tint=ORANGE, bevel=.03, solid=False)
        w.b('plate', (.08, .2, 2.9), (x, 69.40, 1.45), tint=DARK, bevel=0, solid=False)
        w.b('lamp', (.5, .16, .16), (x, 69.3, 3.4), tint=(1, .78, .45), bevel=.02, solid=False)
        lamp(w, (x, 68.4, 3.2), '#ffb45e', 7, 9)
        w.decal('danger', .8, (x + 1.85, 69.4, 1.9), (0, -1, 0))
    w.solid((172, 16, 40), (0, 77.6, 17), 0, 0)
    # Basin walls around the pool.
    for x in (-26.4, 26.4):
        w.b('concrete', (.8, 14.2, 4.0), (x, 65.6, -1.1), bevel=.05)
    for a, b in ((-26.8, -9), (-6.4, 6.4), (9, 26.8)):
        w.b('concrete', (b - a, .7, 4.0), ((a + b) / 2, 58.6, -1.1), bevel=.05)
    for a in (-7.7, 7.7):
        w.rail([(a - 1.3, 58.6, .02), (a + 1.3, 58.6, .02)], tint=YELLOW)
    for x in (-22, -14, 14, 22):
        w.tube([(x, 59.1, .92), (x, 59.5, .86), (x, 59.5, -2.4)], .03, 5, mat='steel')
        w.tube([(x + .5, 59.1, .92), (x + .5, 59.5, .86), (x + .5, 59.5, -2.4)], .03, 5, mat='steel')
        for i in range(8):
            w.beam('steel', (x, 59.5, .5 - i * .35), (x + .5, 59.5, .5 - i * .35), .03)


# ------------------------------------------------------------------ the broken road bridge
def bridge(w):
    y, top = -12, 7.3
    with w.at(0, y, 0):
        prof = [(-3.7, 0), (-3.7, -.28), (-2.2, -.95), (2.2, -.95), (3.7, -.28), (3.7, 0)]

        def span(L, m, tint=None):
            w.prism(prof, L, bevel=.03, m=m, mat='concrete', tint=tint)
            w.box((L, 6.9, .05), 0, 1, m=m @ xf((0, 0, .03)), mat='asphalt')
            for s in (-1, 1):
                w.box((L, .26, .95), .04, 1, m=m @ xf((0, s * 3.55, .46)), mat='concrete')
        for a, b in ((-27.0, -10), (-10, 10), (10, 21.6)):
            span(b - a - .06, xf(((a + b) / 2, 0, top)))
        w.solid((48.6, 7.4, 1.0), (-2.7, 0, top - .5), 0, 0)
        for s in (-1, 1):
            w.solid((48.6, .3, 1.0), (-2.7, s * 3.55, top + .5), 0, 0)
        for x in (-21.5, -9.2, 9.2, 21.0):
            for s in (-1, 1):
                w.cyl(.62, top + .5, seg=18, bevel=0, m=xf((x, s * 2.1, (top - .5) / 2 - .6)), mat='concrete')
                w.round(.62, top, (x, s * 2.1, -.5), 0)
                w.b('concrete', (1.9, 1.9, .5), (x, s * 2.1, .02), bevel=.05, solid=False)
            w.b('concrete', (1.5, 6.6, .9), (x, 0, top - 1.35), bevel=.05, solid=False)
            if abs(x) < 10:
                for s in (-1, 1):
                    w.decal('hazard', 1.1, (x, s * 2.1 - .63, 1.2), (0, -1, 0), h=.36)
        # The east span has come down.
        ang = 23.5
        L = 17.4
        c = Vector((22.2 + math.cos(math.radians(ang)) * L / 2 + .3, 0, top - .55 - math.sin(math.radians(ang)) * L / 2))
        span(L, xf(c, (3, ang, 0)))
        for i in range(8):
            t = (i + .5) / 8
            px, pz = 22.4 + t * 16.2, (top - .3) * (1 - t) + .25
            w.solid((2.05, 7.3, .95), (px, 0, pz - .35), 0, 0)
            if pz > 1.2:
                w.solid((2.05, .3, .95), (px, 3.5, pz + .5), 0, 0, 1)
                w.solid((2.05, .3, .95), (px, -3.5, pz + .5), 0, 0, 1)
        w.rods((21.7, 0, top - .45), (1, 0, -.25), 16, (.1, 3.2, .25), 1.3)
        w.rods((-27.1, 0, top - .45), (-1, 0, -.25), 16, (.1, 3.2, .25), 1.2)
        w.rubble(37.2, .4, 4.6, 26, z=None, big=1.1)
        w.rubble(-29.5, 0, 4.2, 22, z=None, big=1.0)
        w.b('concrete', (3.2, 2.2, 1.0), (-30.2, 1.2, .3), rot=(10, 14, 24), bevel=.06, solid=False)
        w.solid((3.0, 2.2, 1.1), (-30.2, 1.2, .45), 24, 0)
        w.b('concrete', (2.4, 1.8, .9), (-28.2, -2.3, .3), rot=(-12, 8, -30), bevel=.06, solid=False)
        w.solid((2.3, 1.8, 1.0), (-28.2, -2.3, .4), -30, 0)
        w.decal('lastlift', 7.0, (0, -3.72, top - .14), (0, -1, 0), h=.0 or 1.0, lift=.03)
        w.decal('arrow', 1.5, (5.0, -3.72, top - .16), (0, -1, 0), lift=.03)
        for x in (-14, -3, 13):
            w.decal('leak1', 1.6, (x, -3.72, top + .1), (0, -1, 0), h=1.5, lift=.02)


# ------------------------------------------------------------------ turbine hall
def hall(w):
    with w.at(-26, 11, 0):
        X, Y, H, T = 11.0, 8.0, 7.2, .5
        w.b('concrete', (2 * X + 1.4, 2 * Y + 1.4, .5), (0, 0, -.13), bevel=.04, solid=False)
        w.floor((2 * X + 1.4, 2 * Y + 1.4), (0, 0), .12)
        win = [(-8.2, 2.3, 2.2, 3.7), (-4.1, 2.3, 2.2, 3.7), (4.1, 2.3, 2.2, 3.7), (8.2, 2.3, 2.2, 3.7)]
        ws = dict(mat='concrete', tint=rgb('#ede4d2'))
        w.wall(2 * X, H, T, (0, -Y, 0), 0, win + [(0, .12, 2.6, 3.1)], **ws)
        fall = lambda x: 7.2 if x < -3.5 else 7.2 - (x + 3.5) * 1.05 if x < 1.6 else 1.0 + .5 * math.sin(x * 2.2) if x < 7.4 else 1.2 + (x - 7.4) * 1.9
        w.wall(2 * X, H, T, (0, Y, 0), 0, [win[0], win[1]], top=fall, **ws)
        w.wall(2 * Y, H, T, (X, 0, 0), 90, [(-.6, .12, 4.4, 4.6)], **ws)
        w.wall(2 * Y, H, T, (-X, 0, 0), 90, [(3.6, 2.3, 2.2, 3.7), (-.2, 2.3, 2.2, 3.7), (-5.0, .12, 1.5, 2.4)], **ws)
        for c, s, a, h in win:
            w.frame(c, s, a, h, nx=4, nz=6, t=.05, loc=(0, -Y, 0))
            w.b('concrete', (a + .4, .22, .18), (c, -Y - .3, s - .1), bevel=.02, solid=False)
        for c, s, a, h in win[:2]:
            w.frame(c, s, a, h, nx=4, nz=6, t=.05, loc=(0, Y, 0), miss=.35)
        for x in (-11, -6.15, -2.05, 2.05, 6.15, 11):
            w.b('concrete', (.75, .5, H + .3), (x, -Y - .42, H / 2), bevel=.04, solid=False)
            if x < -2:
                w.b('concrete', (.75, .5, H + .3), (x, Y + .42, H / 2), bevel=.04, solid=False)
        w.b('concrete', (2 * X + 1.0, .9, .35), (0, -Y - .1, H + .12), bevel=.04, solid=False)
        w.b('concrete', (.9, 2 * Y + .4, .35), (-X - .1, 0, H + .12), bevel=.04, solid=False)
        w.b('concrete', (.9, 2 * Y + .4, .35), (X + .1, 0, H + .12), bevel=.04, solid=False)
        w.b('concrete', (8.2, .9, .35), (-7.0, Y + .1, H + .12), bevel=.04, solid=False)
        # Roof: trusses with some of the sheets left.
        for i, x in enumerate((-8.6, -4.6, -.4, 4.0, 8.4)):
            if i == 3:
                a, b = (x, -Y + .3, H + .2), (x + .8, 4.6, 1.0)
                w.beam('steel', a, b, .16, .2)
                w.beam('steel', (x, -Y + .3, H + 1.0), (x + .7, 1.6, 4.4), .12, .16)
                continue
            for z, t in ((H + .2, .18), (H + 1.35, .14)):
                w.beam('steel', (x, -Y + .2, z if t > .15 else H + .3), (x, 0, z + (.5 if t < .15 else 0)), t)
                w.beam('steel', (x, 0, z + (.5 if t < .15 else 0)), (x, Y - .2, z if t > .15 else H + .3), t)
            for k in range(-3, 4):
                y = k * 2.0
                zt = H + .3 + (1.55) * (1 - abs(y) / (Y - .2))
                w.beam('steel', (x, y, H + .2), (x, y, zt), .07)
                if k < 3:
                    y2 = (k + 1) * 2.0
                    w.beam('steel', (x, y, H + .2), (x, y2, H + .3 + 1.55 * (1 - abs(y2) / (Y - .2))), .06)
        sl = math.degrees(math.atan2(1.55, Y - .2))
        for ix in range(10):
            for s in (-1, 1):
                for k in range(2):
                    x = -X + 1.1 + ix * 2.2
                    gone = (s > 0 and ix > 3) or (ix in (5, 6) and k == 1) or w.rng.random() < .2
                    if gone:
                        continue
                    y = s * (2.0 + 4.0 * k)
                    z = H + .52 + 1.55 * (1 - abs(y) / (Y - .2))
                    w.b('corrugated', (2.2, 4.15, .04), (x, y, z), rot=(-s * sl + w.rng.uniform(-2, 2), 0, w.rng.uniform(-1.2, 1.2)),
                        tint=rgb('#b9a48c'), bevel=0, solid=False)
        # Two generators, the crane, switchboards and pipes.
        for x, tint in ((-5.6, GREEN), (3.4, GREEN)):
            with w.at(x, -.6, .12):
                w.lathe([(0, 0), (2.25, 0), (2.25, .30), (1.95, .34), (1.95, 1.18), (2.02, 1.22), (2.02, 1.40), (1.7, 1.52), (.72, 1.62), (.72, 2.05), (.50, 2.15), (.50, 2.42), (0, 2.46)], 32, mat='plate', tint=tint)
                for i in range(12):
                    a = math.tau * i / 12
                    w.box((.12, .34, .84), .02, 1, m=xf((1.98 * math.cos(a), 1.98 * math.sin(a), .76), (0, 0, math.degrees(a))), mat='plate', tint=tint)
                    w.cyl(.05, .1, bevel=0, seg=6, m=xf((2.12 * math.cos(a + .2), 2.12 * math.sin(a + .2), .33)), mat='steel')
                w.torus(1.2, .035, 24, 5, m=xf((0, 0, 2.0)), mat='plate', tint=YELLOW)
                for i in range(6):
                    a = math.tau * i / 6
                    w.beam('plate', (1.2 * math.cos(a), 1.2 * math.sin(a), 1.55), (1.2 * math.cos(a), 1.2 * math.sin(a), 2.0), .04, tint=YELLOW)
                w.round(2.08, 1.55, (0, 0, 0), METAL)
                w.round(.75, 2.45, (0, 0, 0), METAL)
        for y in (-Y + .75, Y - .75):
            w.girder((-X + .3, y, 6.1), (X - .3 if y < 0 else -1.2, y, 6.1), .42, .22, YELLOW)
        w.girder((-2.2, -Y + .7, 6.55), (-2.2, Y - .7, 6.55), .5, .3, YELLOW)
        w.b('plate', (1.1, 1.3, .7), (-2.2, 2.2, 6.3), tint=YELLOW, bevel=.04, solid=False)
        w.tube([(-2.2, 2.2, 6.0), (-2.2, 2.2, 3.4)], .03, 5, mat='steel')
        w.tube([(-2.2, 2.2, 3.4), (-2.2, 2.35, 3.2), (-2.2, 2.2, 3.0), (-2.2, 2.0, 3.12)], .05, 6, mat='plate', tint=RED)
        for i in range(5):
            w.b('plate', (.62, .95, 2.15), (-X + .72, -2.6 + i * 1.0, 1.2), tint=rgb('#8fa39a'), bevel=.02, solid=False)
            w.b('plain', (.02, .55, .34), (-X + 1.04, -2.6 + i * 1.0, 1.85), tint=DARK, bevel=0, solid=False)
            for k in range(3):
                w.b('lamp' if (i + k) % 4 == 0 else 'plain', (.03, .06, .06), (-X + 1.045, -2.78 + i * 1.0 + k * .16, 1.42), tint=(1, .55, .2) if (i + k) % 4 == 0 else DARK, bevel=0, solid=False)
        w.solid((.62, 5.0, 2.2), (-X + .72, -.6, 1.2), 0, METAL)
        w.pipe([(8.0, -Y + .5, 3.0), (8.0, -Y + .9, 3.0), (8.0, -Y + .9, .5), (8.0, -3.0, .5), (5.5, -2.0, .5)], .24, TEAL, flange=2)
        w.pipe([(-9.6, Y - .9, 0), (-9.6, Y - .9, 5.2), (-3.4, Y - .9, 5.2)], .20, ORANGE, flange=2.4)
        w.rubble(4.6, Y + 1.4, 4.0, 30, z=.0, big=1.15)
        w.rubble(5.2, Y - 2.0, 3.0, 20, z=.1, big=.9)
        w.solid((4.2, 1.6, .85), (4.2, Y + 1.2, .4), 8, 0)
        w.crates(8.6, 4.6, 12, .12, 3)
        w.crates(-8.4, -6.2, -8, .12, 2)
        w.barrel(-6.9, -6.7, ORANGE, .12)
        w.barrel(-6.2, -6.4, BLUE, .12)
        crate(w, -9.0, 4.4, 90, .12)
        crate(w, 9.2, -5.6, 200, .12)
        w.b('lamp', (.12, 1.1, .10), (-X + .36, 5.0, 3.4), tint=(1, .8, .5), bevel=.02, solid=False)
        lamp(w, (-X + 1.0, 5.0, 3.0), '#ffb866', 9, 11)
        w.b('lamp', (1.1, .12, .10), (0, -Y + .36, 3.9), tint=(1, .8, .5), bevel=.02, solid=False)
        lamp(w, (0, -Y + 1.2, 3.4), '#ffb866', 7, 10)
        w.decal('four', 2.3, (X + .26, -5.7, 4.6), (1, 0, 0))
        w.decal('spray', 2.1, (X + .26, 5.4, 1.5), (1, 0, 0))
        w.decal('arrow', 1.4, (X + .26, 5.4, .75), (1, 0, 0))
        w.decal('danger', .85, (2.05, -Y - .69, 1.9), (0, -1, 0))
        w.decal('eyeout', 1.5, (-6.1, -Y - .27, 1.3), (0, -1, 0))
        w.decal('noentry', .8, (-X + 1.05, -2.1, 1.5), (1, 0, 0), h=.5)
        for x in (-9.4, -3.0, 5.6, 9.6):
            w.decal('leak2', 1.7, (x, -Y - .26, H - 1.5), (0, -1, 0), h=2.9)
        PLACES['shelters'].append([-26, -11, 10.6, 7.6, 'TURBINE HALL'])


# ------------------------------------------------------------------ relay house with its dish
def relay(w):
    with w.at(28, 20, 0):
        X, Y, H, T = 7.0, 5.6, 4.0, .42
        w.b('concrete', (2 * X + 1.2, 2 * Y + 1.2, .5), (0, 0, -.13), bevel=.04, solid=False)
        w.floor((2 * X + 1.2, 2 * Y + 1.2), (0, 0), .12)
        s_ = dict(mat='plaster', tint=rgb('#d8b98a'))
        w.wall(2 * X, H, T, (0, -Y, 0), 0, [(-3.6, 1.1, 2.2, 1.5), (1.2, .12, 1.7, 2.5), (4.6, 1.1, 2.0, 1.5)], **s_)
        w.wall(2 * X, H, T, (0, Y, 0), 0, [(-3.4, 1.1, 2.4, 1.5), (3.2, 1.1, 2.4, 1.5)], **s_)
        w.wall(2 * Y, H, T, (-X, 0, 0), 90, [(.8, .12, 1.8, 2.5), (-3.4, 1.1, 1.8, 1.5)], **s_)
        w.wall(2 * Y, H, T, (X, 0, 0), 90, [(-1.4, .12, 1.6, 2.5), (2.8, 1.1, 1.8, 1.5)], **s_)
        w.wall(6.2, H, .24, (1.0, 1.2, 0), 90, [(1.6, .12, 1.4, 2.4)], **s_)
        w.b('concrete', (2 * X + 1.2, 2 * Y + 1.2, .36), (0, 0, H + .18), bevel=.05)
        w.b('concrete', (2 * X + 1.2, .2, .4), (0, -Y - .5, H + .5), bevel=.03, solid=False)
        w.b('concrete', (2 * X + 1.2, .2, .4), (0, Y + .5, H + .5), bevel=.03, solid=False)
        for c, a in ((-3.6, 2.2), (4.6, 2.0)):
            w.frame(c, 1.1, a, 1.5, nx=3, nz=2, t=.05, loc=(0, -Y, 0))
            for s in (-1, 1):
                w.b('planks', (a / 2 - .04, .05, 1.56), (c + s * (a * .75 + .05), -Y - .25, 1.85), tint=rgb('#6f8f7a'), bevel=.006, solid=False)
        for c in (-3.4, 3.2):
            w.frame(c, 1.1, 2.4, 1.5, nx=3, nz=2, t=.05, loc=(0, Y, 0))
        # Things inside: racks, desk, bunk.
        for i in range(4):
            x = -5.9 + i * .82
            w.b('plate', (.70, .72, 2.0), (x, Y - .75, 1.12), tint=rgb('#6c7f86'), bevel=.015, solid=False)
            for k in range(6):
                w.b('plain', (.58, .02, .20), (x, Y - 1.12, .45 + k * .27), tint=DARK, bevel=0, solid=False)
                if (i * 3 + k) % 4 == 0:
                    w.b('lamp', (.10, .025, .05), (x - .16, Y - 1.13, .45 + k * .27), tint=(.3, .9, .8), bevel=0, solid=False)
        w.solid((3.4, .74, 2.1), (-4.67, Y - .75, 1.12), 0, METAL)
        w.b('planks', (2.4, .9, .08), (-4.6, -3.4, .92), bevel=.01, solid=False)
        for s in (-1, 1):
            w.b('steel', (.06, .8, .8), (-4.6 + s * 1.1, -3.4, .5), bevel=0, solid=False)
        w.solid((2.4, .9, .9), (-4.6, -3.4, .5), 0, 2)
        w.b('plate', (.55, .42, .44), (-5.1, -3.3, 1.18), tint=CREAM, bevel=.03, solid=False)
        w.b('lamp', (.40, .02, .30), (-5.1, -3.08, 1.20), tint=(.3, .85, .8), bevel=0, solid=False)
        w.crates(5.4, 4.0, 7, .12, 2)
        w.barrel(5.9, -4.6, TEAL, .12)
        crate(w, 4.6, 1.2, 12, .12)
        crate(w, -1.0, 4.2, 180, .12)
        w.b('lamp', (.9, .12, .08), (-3.4, 0, H - .06), tint=(1, .84, .6), bevel=.02, solid=False)
        lamp(w, (-3.4, 0, H - .5), '#ffc078', 8, 9)
        w.b('lamp', (.9, .12, .08), (4.2, 0, H - .06), tint=(1, .84, .6), bevel=.02, solid=False)
        lamp(w, (4.2, 0, H - .5), '#ffc078', 6, 8)
        # Dish on the roof.
        with w.at(1.0, .3, H + .36, 24):
            w.lathe([(0, 0), (1.25, 0), (1.05, .5), (.46, .7), (.40, 1.9), (0, 1.9)], 20, mat='concrete')
            w.b('plate', (1.0, .8, .9), (0, .1, 2.2), tint=CREAM, bevel=.05, solid=False)
            tilt = xf((0, -.55, 2.9), (52, 0, 0))
            prof = [(.25, .02), (1.0, .15), (1.8, .47), (2.5, .92), (2.95, 1.30)]
            w.lathe(prof + [(r, z - .06) for r, z in prof[::-1]], 40, m=tilt, mat='plate', tint=CREAM)
            for i in range(12):
                a = math.tau * i / 12
                q = [Vector((r * math.cos(a), r * math.sin(a), z - .10 - .13 * (1 - r / 3.2))) for r, z in prof]
                w.tube([tilt @ p for p in q], .035, 4, mat='steel', cap=False)
            for i in range(3):
                a = math.tau * i / 3 + .5
                w.beam('steel', tilt @ Vector((2.0 * math.cos(a), 2.0 * math.sin(a), .6)), tilt @ Vector((0, 0, 2.3)), .05)
            w.cyl(.16, .42, seg=12, bevel=.02, m=tilt @ xf((0, 0, 2.25)), mat='plate', tint=ORANGE)
        # Lattice mast beside it.
        with w.at(9.6, -3.4, 0):
            s, Ht = .55, 17.0
            for i in range(4):
                sx, sy = ((-1, -1), (1, -1), (1, 1), (-1, 1))[i]
                w.beam('plate', (sx * s, sy * s, 0), (sx * s * .32, sy * s * .32, Ht), .08, tint=RED)
            for k in range(14):
                z0, z1 = Ht * k / 14, Ht * (k + 1) / 14
                a0, a1 = s * (1 - .68 * k / 14), s * (1 - .68 * (k + 1) / 14)
                t = RED if (k // 2) % 2 == 0 else CREAM
                for i in range(4):
                    p, q = [((-1, -1), (1, -1), (1, 1), (-1, 1))[(i + j) % 4] for j in (0, 1)]
                    w.beam('plate', (p[0] * a0, p[1] * a0, z0), (q[0] * a1, q[1] * a1, z1), .035, tint=t)
                    w.beam('plate', (p[0] * a0, p[1] * a0, z0), (q[0] * a0, q[1] * a0, z0), .035, tint=t)
            w.b('lamp', (.2, .2, .26), (0, 0, Ht + .2), tint=(1, .2, .12), bevel=.04, solid=False)
            w.solid((1.2, 1.2, 9), (0, 0, 4.5), 0, METAL, 2)
            for z in (11.5, 13.6):
                w.lathe([(0, 0), (.62, .06), (.66, .22), (0, .16)], 18, m=xf((-.5, -.2, z), (0, -90, 20)), mat='plate', tint=CREAM)
        w.sandbags(-9.4, -1.6, 90, 5, 5, z=0)
        w.sandbags(-1.8, -7.6, 0, 6, 5, z=0)
        w.decal('l1', .9, (-X - .22, -1.0, 3.1), (-1, 0, 0))
        w.decal('eyeout', 1.2, (-1.2, -Y - .22, 1.9), (0, -1, 0))
        w.decal('noentry', .7, (2.6, -Y - .22, 1.9), (0, -1, 0))
        w.decal('poster2', .62, (-X - .22, 2.9, 1.7), (-1, 0, 0))
        PLACES['shelters'].append([28, -20, 6.7, 5.3, 'RELAY HOUSE'])


# ------------------------------------------------------------------ the old hamlet
def shutters(w, c, sill, a, h, y, tint, loc=(0, 0, 0), yaw=0, n=-1):
    old = w.space
    w.space = w.space @ xf(loc, (0, 0, yaw))
    for s in (-1, 1):
        if w.rng.random() < .2:
            continue
        w.b('planks', (a / 2 - .02, .05, h), (c + s * (a * .75 + .03), y, sill + h / 2), rot=(0, w.rng.uniform(-3, 3), 0), tint=tint, bevel=.006, solid=False)
    w.b('concrete', (a + .36, .16, .12), (c, y, sill - .06), bevel=.015, solid=False)
    w.space = old


def hamlet(w):
    with w.at(-47, -14, 1.6, 6):
        X, Y, H = 4.8, 3.9, 6.0
        s_ = dict(mat='plaster', tint=OCHRE)
        w.b('concrete', (2 * X + .9, 2 * Y + .9, .5), (0, 0, -.15), bevel=.03, solid=False)
        w.floor((2 * X + .9, 2 * Y + .9), (0, 0), .10)
        fr = [(-2.8, 1.0, 1.0, 1.35), (.2, .1, 1.3, 2.3), (3.0, 1.0, 1.0, 1.35), (-2.8, 3.8, .95, 1.3), (.2, 3.8, .95, 1.3)]
        w.wall(2 * X, H, .45, (0, -Y, 0), 0, fr, top=lambda x: 6.0 if x < 1.4 else 6.0 - (x - 1.4) * .85, **s_)
        w.wall(2 * X, H, .45, (0, Y, 0), 0, [(-1.6, .1, 1.3, 2.3), (2.6, 1.0, 1.0, 1.35)], top=lambda x: 3.4 + 1.6 * math.sin(x * .9 + 1), **s_)
        w.wall(2 * Y, H, .45, (-X, 0, 0), 90, [(.9, 1.0, 1.0, 1.35), (.9, 3.8, .95, 1.3)], top=lambda x: 5.7 - .45 * abs(x + .6), **s_)
        w.wall(2 * Y, H, .45, (X, 0, 0), 90, [(-.6, .1, 1.4, 2.4)], top=lambda x: 2.5 + .7 * math.sin(x * 1.7) + max(0, x) * .1, **s_)
        for q in (fr[0], fr[2], fr[3], fr[4]):
            shutters(w, *q, -Y - .25, rgb('#5f8a78'))
        for x in (-3.6, -2.2, -.8, .7):
            w.beam('planks', (x, -Y + .1, 3.25), (x + .1, Y - .1 if x < -1 else .6, 3.25 if x < -1 else 1.2), .16, .20, tint=(.7, .62, .55))
        w.b('planks', (2.4, 3.0, .05), (-2.9, 2.2, 3.38), bevel=0, solid=False, turn=True)
        w.rubble(2.8, .4, 2.6, 24, 'plaster', rgb('#cfae7c'), .65, rebar=False, z=.08)
        w.solid((1.8, 1.4, .7), (3.2, 1.4, .4), 20, STONE)
        w.crates(-3.6, 2.4, 4, .1, 2)
        crate(w, -3.4, -2.6, 100, .10)
        w.decal('poster1', .62, (1.5, -Y - .23, 1.7), (0, -1, 0))
        PLACES['shelters'].append([-47, 14, 4.6, 3.7, 'OLD HOUSE'])
    with w.at(-52, -35, 1.9, -8):
        X, Y, H = 4.2, 3.6, 3.3
        s_ = dict(mat='plaster', tint=ROSE)
        w.b('concrete', (2 * X + .9, 2 * Y + .9, .5), (0, 0, -.15), bevel=.03, solid=False)
        w.floor((2 * X + .9, 2 * Y + .9), (0, 0), .10)
        a_ = [(-2.0, 1.0, 1.0, 1.3), (1.6, .1, 1.3, 2.3)]
        w.wall(2 * X, H, .42, (0, -Y, 0), 0, a_, **s_)
        w.wall(2 * X, H, .42, (0, Y, 0), 0, [(-1.4, 1.0, 1.0, 1.3), (2.2, .1, 1.2, 2.3)], **s_)
        for x in (-X, X):
            w.wall(2 * Y, H + 1.75, .42, (x, 0, 0), 90, [(0, .1, 1.3, 2.3)] if x > 0 else [(0, 1.0, 1.0, 1.3)], top=lambda u: H + 1.75 * (1 - abs(u) / Y), jag=0, grid=9, **s_)
        ang = math.degrees(math.atan2(1.75, Y))
        L = math.hypot(1.75, Y) + .62
        for s in (-1, 1):
            c = Vector((0, s * (Y + .5) / 2, H + 1.75 - (Y + .5) / 2 * 1.75 / Y + .10))
            w.b('tiles', (2 * X + 1.0, L, .10), c, rot=(-s * ang, 0, 0), bevel=0, solid=False)
            w.b('planks', (2 * X + .9, L - .05, .05), c - Vector((0, 0, .09)), rot=(-s * ang, 0, 0), bevel=0, solid=False)
        w.cyl(.13, 2 * X + 1.0, seg=8, bevel=0, m=xf((0, 0, H + 1.86), (0, 90, 0)), mat='tiles')
        w.solid((2 * X, 2 * Y, .3), (0, 0, H + .2), 0, STONE)
        shutters(w, *a_[0], -Y - .24, rgb('#7a5a48'))
        w.b('stone', (.8, .8, 2.0), (-2.6, 1.6, H + 1.6), bevel=.03, solid=False)
        w.b('planks', (1.8, .8, .07), (-1.6, 1.2, .82), bevel=.01, solid=False)
        w.solid((1.8, .8, .8), (-1.6, 1.2, .5), 0, 2)
        crate(w, 2.6, 1.4, 90, .10)
        PLACES['shelters'].append([-52, 35, 3.9, 3.3, 'SHEPHERD\'S HOUSE'])
    # Bell tower.
    with w.at(-60, -24, 2.3, 6):
        w.wall(3.4, 11.2, .5, (0, -1.45, 0), 0, [(0, 0, 1.2, 2.3), (0, 8.4, 1.3, 2.0)], mat='stone')
        w.wall(3.4, 11.2, .5, (0, 1.45, 0), 0, [(0, 8.4, 1.3, 2.0)], mat='stone')
        for x in (-1.45, 1.45):
            w.wall(2.4, 11.2, .5, (x, 0, 0), 90, [(0, 8.4, 1.1, 2.0)], mat='stone')
        for z in (7.8, 11.2):
            w.b('stone', (3.9, 3.9, .25), (0, 0, z), bevel=.03, solid=False)
        w.lathe([(2.85, 0), (0, 2.3)], 4, m=xf((0, 0, 11.3), (0, 0, 45)), mat='tiles', sharp=20)
        w.lathe([(0, .9), (.12, .88), (.22, .7), (.30, .3), (.42, .04), (.40, 0), (.3, .05)], 16, m=xf((0, 0, 9.0)), mat='plate', tint=rgb('#8f7a48'))
        w.beam('planks', (-1.3, 0, 9.95), (1.3, 0, 9.95), .14)
        w.floor((2.4, 2.4), (0, 0), .06)
    # Dry-stone garden walls.
    for x, y, yaw, L in ((-38.6, -21, 88, 9), (-39.4, -34, 96, 10), (-45.5, -25.6, 4, 9), (-57.5, -45.5, 8, 12), (-44, -45, -6, 8),
                         (-36, -48, 60, 7), (-62, -8, 80, 9), (-54, -4.5, -3, 8), (-35.5, -9, 85, 5)):
        n = max(1, round(L / 3))
        for i in range(n):
            u = (i - (n - 1) / 2) * L / n
            px, py = x + u * math.cos(math.radians(yaw)), y + u * math.sin(math.radians(yaw))
            with w.at(px, py, None, yaw):
                w.wall(L / n + .5, 1.45, .46, (0, .03 * (i % 2), -.42), 0, top=lambda q: 1.36 + .10 * math.sin(q * 3 + i), mat='stone', jag=.07, grid=.8, solid=False)
                w.solid((L / n + .3, .46, 1.3), (0, 0, .32), 0, STONE)


# ------------------------------------------------------------------ lift stations
def station(w, x, y, yaw, sign, exit_=True):
    """A cableway station. Local +x is where the cable goes."""
    F = .80
    with w.at(x, y, 0, yaw):
        w.b('concrete', (13.0, 9.6, F + .6), (.3, 0, F / 2 - .3), bevel=.05, solid=False)
        w.floor((13.0, 9.6), (.3, 0), F)
        # Ramp towards the road, steps on both sides.
        w.prism([(-9.6, -.4), (-6.18, -.4), (-6.18, F), (-9.6, .02)], 4.4, bevel=.02, axis='Y', mat='concrete')
        w.floor((3.5, 4.4), (-7.95, 0), .0, F)
        for s in (-1, 1):
            for i in range(4):
                w.b('concrete', (2.6, .42, .2), (-3.6, s * (4.8 + .21 + .40 * (3 - i)), F - .1 - .2 * (3 - i)), bevel=.012, solid=False)
            w.floor((1.75, 2.6), (-3.6, s * 5.62), .0, F, yaw=-90 * s)
            w.decal('hazard', 12.6, (.3, s * 4.62, F), (0, 0, 1), up=(0, s, 0), h=.26)
        # Parapets.
        for s in (-1, 1):
            for a, b in ((-6.1, -5.0), (-2.2, 6.8)):
                w.b('concrete', (b - a, .28, 1.0), ((a + b) / 2, s * 4.62, F + .5), bevel=.03)
            w.b('concrete', (.28, 2.3, 1.0), (-6.05, s * 3.45, F + .5), bevel=.03)
        # Steel frame and curved roof.
        R = 6.15
        for px in (-5.2, -.4, 5.6):
            for s in (-1, 1):
                w.girder((px, s * 4.05, F), (px, s * 4.05, R), .26, .22, ORANGE)
                w.round(.20, R - F, (px, s * 4.05, F), METAL)
                w.b('concrete', (.6, .6, .22), (px, s * 4.05, F + .1), bevel=.03, solid=False)
                w.beam('plate', (px, s * 4.05, R - 1.2), (px, s * 2.7, R + .1), .12, tint=ORANGE)
            w.girder((px, -4.7, R + .15), (px, 4.7, R + .15), .34, .2, ORANGE)
        for s in (-1, 1):
            w.girder((-6.6, s * 4.05, R + .02), (7.4, s * 4.05, R + .02), .26, .18, ORANGE)
        n = 9
        arc = [(-5.0 + 10.0 * i / n, R + .42 + 1.05 * (1 - ((i / n) * 2 - 1) ** 2)) for i in range(n + 1)]
        for i in range(n):
            a, b = arc[i], arc[i + 1]
            ang = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
            w.b('corrugated', (14.4, math.hypot(b[0] - a[0], b[1] - a[1]) + .03, .05), (.4, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2), rot=(ang, 0, 0),
                tint=CREAM, bevel=0, solid=False)
        w.solid((14.4, 9.6, .5), (.4, 0, R + .9), 0, METAL)
        for px in (-6.8, 7.6):
            w.prism([(p[0], p[1] - .03) for p in arc] + [(5.0, R + .02), (-5.0, R + .02)], .08, bevel=0, m=xf((px, 0, 0)), mat='plate', tint=TEAL)
        w.decal(sign, 1.0, (-6.85, -2.75, R + .66), (-1, 0, 0), lift=.03)
        w.decal('cresta', 4.4, (-6.85, .7, R + .76), (-1, 0, 0), lift=.03)
        w.decal(sign, 1.0, (7.65, 2.75, R + .66), (1, 0, 0), lift=.03)
        w.decal('lastlift', 3.6, (7.65, -.6, R + .78), (1, 0, 0), lift=.03)
        # Bull wheel, motor, rollers.
        with w.at(-3.2, 0, 5.05):
            w.lathe([(1.18, -.10), (1.42, -.12), (1.36, 0), (1.42, .12), (1.18, .10)], 36, mat='plate', tint=ORANGE)
            for i in range(6):
                a = math.tau * i / 6
                w.beam('plate', (.1 * math.cos(a), .1 * math.sin(a), 0), (1.24 * math.cos(a), 1.24 * math.sin(a), 0), .16, .12, tint=ORANGE)
            w.cyl(.30, .5, seg=18, bevel=.03, mat='steel')
            w.cyl(.12, 1.3, seg=10, bevel=0, m=xf((0, 0, .5)), mat='steel')
            w.b('plate', (1.3, .9, .6), (-1.0, 0, .86), tint=GREEN, bevel=.05, solid=False)
        for s in (-1, 1):
            w.rope((-3.2, s * 1.38, 5.05), (7.4, s * 1.15, 5.45), .05, .018, 6)
            for i in range(4):
                w.cyl(.16, .10, seg=12, bevel=.01, m=xf((6.4 + i * .36, s * 1.15, 5.24 + i * .03), (90, 0, 0)), mat='plate', tint=YELLOW)
            w.beam('plate', (6.2, s * 1.15, 5.10), (7.7, s * 1.15, 5.22), .08, .12, tint=YELLOW)
            w.beam('plate', (6.95, s * 1.15, 5.16), (6.95, s * 1.15, R + .1), .10, tint=ORANGE)
        # Hut with a poster, the control stand, benches.
        w.b('plate', (2.1, 2.0, 2.35), (-4.9, -3.05, F + 1.18), tint=TEAL, bevel=.04)
        w.b('glass', (.03, 1.3, .8), (-3.84, -3.05, F + 1.55), bevel=0, solid=False)
        w.b('plate', (2.4, 2.3, .10), (-4.9, -3.05, F + 2.42), tint=CREAM, bevel=.02, solid=False)
        w.decal('poster2' if exit_ else 'poster1', .72, (-5.4, -2.04, F + 1.45), (0, 1, 0))
        w.decal('poster1', .72, (-4.4, -2.04, F + 1.45), (0, 1, 0))
        w.b('planks', (1.7, .42, .06), (-4.6, 3.9, F + .45), bevel=.01, solid=False)
        for s in (-1, 1):
            w.b('steel', (.06, .36, .42), (-4.6 + s * .7, 3.9, F + .22), bevel=0, solid=False)
        w.solid((1.7, .42, .5), (-4.6, 3.9, F + .25), 0, 2)
        w.b('plate', (.62, .46, .92), (.9, 2.9, F + .46), tint=YELLOW, bevel=.03, solid=False)
        w.b('plate', (.62, .50, .10), (.9, 2.86, F + .96), rot=(-24, 0, 0), tint=DARK, bevel=.02, solid=False)
        w.solid((.62, .46, 1.0), (.9, 2.9, F + .5), 0, METAL)
        # Dock guides around the cabin.
        for s in (-1, 1):
            w.b('plate', (3.6, .14, .50), (4.6, s * 1.62, F + .25), tint=YELLOW, bevel=.03, solid=False)
            w.solid((3.6, .14, .5), (4.6, s * 1.62, F + .25), 0, METAL)
        w.b('lamp', (1.2, .14, .08), (-.4, 2.0, R - .05), tint=(1, .85, .6), bevel=.02, solid=False)
        w.b('lamp', (1.2, .14, .08), (-.4, -2.0, R - .05), tint=(1, .85, .6), bevel=.02, solid=False)
        lamp(w, (0, 0, R - 1.0), '#ffc27a', 9, 11)
        # Siren horns.
        for s in (-1, 1):
            w.lathe([(.05, 0), (.08, .2), (.24, .52), (.22, .52), (.06, .2)], 14, m=xf((-6.9, s * 3.6, R + .3), (0, -90, 0)), mat='plate', tint=GREY)
        q = lambda *p: [round(c, 3) for c in ((lambda v: (v.x, v.z, -v.y))(w.space @ Vector(p)))]
        PLACES['stations'].append({'sign': sign.upper(), 'exit': exit_, 'center': q(0, 0, F), 'yaw': round(math.radians(yaw), 4), 'lever': q(.9, 2.72, F + 1.0),
                                   'dock': q(4.6, 0, F), 'beacon': q(-6.8, 0, R + 1.72), 'rope': q(4.6, 0, 5.62)})
        return w.space @ Vector((7.7, 0, 5.62)), w.space @ Vector((-6.4, 0, 5.62))


ASIDE = 2.7        # metres from the rope to the mast of a pylon


def pylon(w, x, y, h, yaw):
    """The mast stands beside the rope so that the cabin gets past it; a long arm carries the rollers."""
    z = G(x, y)
    a = math.radians(yaw)
    g = G(x - math.sin(a) * ASIDE, y + math.cos(a) * ASIDE) - z     # the ground at the foot of the mast
    w.room = .4
    with w.at(x, y, z, yaw):
        w.b('concrete', (2.6, 2.6, 1.6), (0, ASIDE, g + .2), bevel=.08, solid=False)
        w.lathe([(.52, g), (.34, h)], 12, m=xf((0, ASIDE, 0)), mat='plate', tint=CREAM)
        w.b('plate', (.6, ASIDE + 2.55, .4), (0, (ASIDE - 1.45) / 2, h), tint=ORANGE, bevel=.04, solid=False)
        for s in (-1, 1):
            w.b('plate', (2.2, .16, .26), (0, s * 1.15, h + .36), tint=ORANGE, bevel=.02, solid=False)
        for out, foot in ((-1.9, -.2), (.5, .2)):
            w.beam('plate', (0, ASIDE + out, h), (0, ASIDE + foot, h - 1.6), .14, tint=ORANGE)
        w.b('plate', (2.6, .3, .34), (0, 0, h + .55), tint=ORANGE, bevel=.03, solid=False)
        for i in range(int((h - g) / .9)):
            w.beam('steel', (-.8, ASIDE - .2, g + 1 + i * .9), (-.8, ASIDE + .2, g + 1 + i * .9), .03)
        for s in (-1, 1):
            w.beam('steel', (-.8, ASIDE + s * .2, g + .8), (-.8, ASIDE + s * .2, h - .2), .03)
    w.room = 1.0
    return Vector((x, y, z + h + .74))


def lift(w, x, y, yaw, sign, line, exit_=True):
    a, back = station(w, x, y, yaw, sign, exit_)
    pts = [back, a]
    for px, py, h in line:
        d = Vector((px, py)) - Vector(pts[-1][:2])
        pts.append(pylon(w, px, py, h, math.degrees(math.atan2(d.y, d.x))))
    path = []
    for i, (p, q) in enumerate(zip(pts, pts[1:])):
        L = (q - p).length
        sag = 0 if i == 0 else L * .022
        w.rope(p, q, sag, .042 if i < 3 else .07, 4 if i == 0 else 14, sides=5)
        for s in (-1, 1):
            d = (q - p).normalized()
            o = Vector((-d.y, d.x, 0)).normalized() * 1.15 * s
            if i:
                w.rope(p + o - Vector((0, 0, .17)), q + o - Vector((0, 0, .17)), sag * 1.25, .022 if i < 3 else .045, 12)
        for k in range(9):
            t = k / 8
            if i and k == 0:
                continue
            c = p.lerp(q, t)
            path.append([round(c.x, 2), round(c.z - sag * 4 * t * (1 - t), 2), round(-c.y, 2)])
    PLACES['lifts'].append({'sign': sign.upper(), 'path': path})


# ------------------------------------------------------------------ aqueduct along the east side
def aqueduct(w):
    x0 = 63.5
    ys = [-58, -44, -30, -16, -2, 12, 26, 40]
    for i, y in enumerate(ys):
        z = G(x0, y) - 1.0
        with w.at(x0, y, z):
            h = 11.5 - z
            broken = i in (4, 5)
            top = 6.6 if i == 4 else h
            w.b('stone', (3.0, 2.8, 1.8), (0, 0, .8), bevel=.06, solid=False)
            w.b('stone', (2.3, 2.1, top), (0, 0, top / 2), bevel=.04)
            if not broken:
                w.b('stone', (2.7, 2.6, .36), (0, 0, h - 4.0), bevel=.04, solid=False)
    for i in range(len(ys) - 1):
        if i in (3, 4):
            continue
        a, b = ys[i] + 1.05, ys[i + 1] - 1.05
        c, r = (a + b) / 2, (b - a) / 2
        n = 12
        pts = [(a, 7.6)]
        pts += [(c - r * math.cos(math.pi * k / n), 7.6 + r * .62 * math.sin(math.pi * k / n)) for k in range(n + 1)]
        pts += [(b, 7.6), (b, 12.6), (a, 12.6)]
        w.prism(pts[1:-3] + [(b, 12.6), (a, 12.6)], 2.0, bevel=.03, m=xf((x0, 0, 0)), axis='X', mat='stone')
    for a, b in ((-60, -13.4), (10.6, 42)):
        for s in (-1, 1):
            w.b('stone', (.5, b - a, 1.0), (x0 + s * .95, (a + b) / 2, 13.0), bevel=.04, solid=False)
        w.b('stone', (2.5, b - a, .3), (x0, (a + b) / 2, 12.6), bevel=.04, solid=False)
    for y in ys:
        if y not in (-2, 12):
            w.b('stone', (2.3, 2.1, 1.3), (x0, y, 12.0), bevel=.04, solid=False)
    with w.at(x0, 2.5):
        w.rubble(-.5, 0, 5.5, 30, 'stone', None, 1.2, rebar=False, z=None)
        for q in ((-1.8, 1.4, 1.5, 20), (1.2, -2.2, 1.3, -14), (.4, 4.0, 1.1, 40)):
            w.b('stone', (q[2] * 1.5, q[2], q[2]), (q[0], q[1], .35), rot=(10, 8, q[3]), bevel=.05, solid=False)
            w.solid((q[2] * 1.5, q[2], q[2]), (q[0], q[1], .4), q[3], STONE)


# ------------------------------------------------------------------ yard, pod, road, cover
def yard(w):
    w.container(33.5, -19.5, 88, tint=TEAL, tag='l2')
    w.container(41, -29.5, 6, tint=ORANGE, tag='lastlift')
    w.container(40.4, -29.2, 9, tint=BLUE, base=2.6)
    w.container(46.5, -17.5, -24, tint=RED, open_=True)
    with w.at(46.5, -17.5, None, -24):
        crate(w, -1.9, 0, 90, .16)
    w.truck(38.4, -21.6, 200, GREEN)
    with w.at(48.5, -27, 0, 4):
        for sx in (-4.4, 0, 4.4):
            for sy in (-3, 3):
                w.b('steel', (.18, .18, 4.0 if sy < 0 else 4.7), (sx, sy, 2.0 if sy < 0 else 2.35), bevel=0, solid=False)
                w.round(.16, 4.0, (sx, sy, 0), METAL)
        w.b('corrugated', (9.8, 7.4, .05), (0, 0, 4.45), rot=(6.7, 0, 0), tint=rgb('#a98f74'), bevel=0, solid=False)
        w.b('corrugated', (9.6, .05, 3.9), (0, -3.1, 1.95), tint=rgb('#a98f74'), bevel=0)
        w.b('corrugated', (.05, 6.2, 3.9), (4.5, 0, 1.95), tint=rgb('#a98f74'), bevel=0, solid=False)
        w.solid((.12, 6.2, 3.9), (4.5, 0, 1.95), 0, METAL)
        w.solid((9.8, 7.2, .2), (0, 0, 4.4), 0, METAL)
        w.crates(-2.6, -1.8, 5, 0, 3)
        w.b('planks', (2.6, .9, .08), (2.4, -2.4, .92), bevel=.01, solid=False)
        w.solid((2.6, .9, .92), (2.4, -2.4, .46), 0, 2)
        for s in (-1, 1):
            w.b('steel', (.08, .8, .88), (2.4 + s * 1.2, -2.4, .44), bevel=0, solid=False)
        crate(w, 1.0, -1.0, 180, 0)
        w.b('lamp', (1.2, .14, .08), (0, 0, 4.2), tint=(1, .85, .6), bevel=.02, solid=False)
        lamp(w, (0, 0, 3.7), '#ffc27a', 7, 9)
    for x, y, t in ((36.6, -32.6, ORANGE), (37.4, -32.9, ORANGE), (36.9, -33.5, BLUE), (31.2, -24.6, RED)):
        with w.at(x, y):
            w.barrel(0, 0, t)
    with w.at(44.2, -23.2, None, 12):
        for i in range(4):
            w.pallet(0, 0, i * .19, w.rng.uniform(-6, 6))
        w.solid((1.2, 1.1, .8), (0, 0, .4), 0, 2)


def pod(w):
    """The supply pod that made the crater."""
    with w.at(10, 30, G(10, 30) + .35, 18):
        old = w.space
        w.space = w.space @ xf(rot=(9, -7, 0))
        w.lathe([(0, -.9), (.95, -.85), (1.30, -.45), (1.36, .2), (1.30, .95), (1.18, 1.05), (1.18, 1.18), (1.26, 1.24), (1.22, 1.95), (.98, 2.5), (.55, 2.78), (0, 2.85)], 28, mat='plate', tint=CREAM)
        for i in range(3):
            a = 120 * i + 30
            m = xf(rot=(0, 0, a))
            w.box((.30, .14, 2.3), .03, 1, m=m @ xf((1.33, 0, .8)), mat='plate', tint=ORANGE)
            w.box((1.5, .10, .5), .03, 1, m=m @ xf((1.9, 0, -.35), (0, 24, 0)), mat='plate', tint=ORANGE)
        w.b('plain', (1.0, .5, 1.1), (0, -1.05, .5), tint=DARK, bevel=.05, solid=False)
        w.box((1.1, .08, 1.2), .03, 1, m=xf((0, -1.55, -.32), (62, 0, 0)), mat='plate', tint=CREAM)
        w.decal('l3', .8, (0, -1.27, 1.6), (0, -1, 0), lift=.02)
        w.space = old
        w.round(1.35, 2.9, (0, 0, -.7), METAL)
        PLACES['pod'] = [10, round(G(10, 30) + 3.2, 2), -30]
    with w.at(10, 30, G(10, 30)):
        crate(w, -.4, -2.3, 14, float(ground.heights(9.6, 27.7)) - G(10, 30), 'pod')


def road(w):
    # Lane marks, zebra crossings, oil.
    y = -76
    while y < 47:
        if not -3 < y < 15:
            w.decal('dash', .17, (0, y + 1.4, .035), (0, 0, 1), up=(0, 1, 0), h=2.8)
        y += 5.6
    x = -70
    while x < 70:
        if abs(x + 1.4) > 9:
            w.decal('dash', .17, (x + 1.4, 6, .035), (0, 0, 1), up=(1, 0, 0), h=2.8)
        x += 5.6
    for i in range(6):
        w.decal('zebra', .5, (-3.1 + i * 1.24, -1.2, .035), (0, 0, 1), up=(0, 1, 0), h=2.3)
        w.decal('zebra', .5, (-3.1 + i * 1.24, 13.2, .035), (0, 0, 1), up=(0, 1, 0), h=2.3)
    w.decal('arrow', 2.6, (-1.9, -36, .035), (0, 0, 1), up=(-1, 0, 0))
    w.decal('spray', 2.6, (1.9, 38, .035), (0, 0, 1), up=(0, 1, 0))
    for x, y, s in ((2.0, -21, 2.4), (-2.6, 27.4, 2.0), (-14, 5, 3.4), (17, 7, 2.8), (38, -24, 3)):
        w.decal('oil', s, (x, y, G(x, y) + .02), (0, 0, 1), up=(0, 1, 0))
    w.decal('scorch', 9, (10, 30, G(10, 30) + .05), (0, 0, 1), up=(0, 1, 0)) if False else None
    # Wrecks.
    w.bus(-14.5, 5.2, 66, OCHRE)
    w.car(3.1, -23.5, 158, ROSE)
    w.car(-2.9, 26.8, 24, TEAL, wheels=(1, 0, 1, 1))
    w.car(26.5, 4.6, 98, CREAM)
    w.truck(17.5, 7.4, -72, rgb('#7d6a8a') if False else BLUE, load=False)
    # Lamp posts along the road, some bent.
    for i, (x, y) in enumerate(((-6.6, -40), (6.6, -30), (-6.6, -20), (6.6, 20), (-6.6, 29), (6.6, 42), (-30, 1.0), (30, 11), (-40.6, 10.9), (46, 1.2))):
        s = -1 if x > 0 else 1
        lean = (0, 0) if i not in (1, 4) else (1.6 * s, .7)
        with w.at(x, y):
            w.b('concrete', (.5, .5, .5), (0, 0, .1), bevel=.03, solid=False)
            w.tube([(0, 0, .2), (lean[0] * .2, lean[1] * .2, 3.0), (lean[0], lean[1], 6.2), (lean[0] + s * .5, lean[1], 6.9), (lean[0] + s * 1.7, lean[1], 7.0)], .075, 7, mat='plate', tint=GREEN)
            w.b('plate', (.8, .30, .14), (lean[0] + s * 1.9, lean[1], 6.98), tint=GREEN, bevel=.03, solid=False)
            w.round(.14, 6, (0, 0, 0), METAL)
    # Power poles with wires to the relay house and the hall.
    poles = [(-11, -58), (-10.4, -30), (-10.6, -3.5), (-11.4, 26), (-11, 46)]
    tops = []
    for x, y in poles:
        with w.at(x, y):
            w.lathe([(.17, 0), (.11, 8.4)], 9, mat='planks', tint=(.72, .66, .6), turn=True)
            for z in (7.4, 8.0):
                w.b('planks', (1.9, .12, .14), (0, 0, z), tint=(.72, .66, .6), bevel=0, solid=False)
                for u in (-.85, -.4, .4, .85):
                    w.cyl(.045, .16, seg=7, bevel=0, m=xf((u, 0, z + .15)), mat='plate', tint=CREAM)
            w.round(.18, 8, (0, 0, 0), 2)
            tops.append(w.space @ Vector((0, 0, 8.2)))
    for a, b in zip(tops, tops[1:]):
        for u in (-.85, .85, .4):
            w.rope(a + Vector((u, 0, 0)), b + Vector((u, 0, 0)), .8, .012, 9)
    w.rope(tops[2] + Vector((-.4, 0, -.6)), (-15.0, 3.4, 7.2), .3, .012, 6)
    w.rope(tops[3] + Vector((.85, 0, 0)), (21.2, 20, 4.4), 1.4, .012, 12)


def cover(w):
    for a in ((-5.8, -4, 4, 2), (6.6, 15.6, -7, 2), (-2.6, 35.5, 78, 2), (15.6, -2.4, 10, 2), (2.2, -37.5, -5, 2), (-14, 47.2, 0, 3),
              (12.5, 48, 6, 2), (25, 46.4, -14, 2), (-26.5, 47.4, 12, 2), (35.0, 47.0, 70, 2), (-35.0, 47.0, -70, 2), (-7.4, 41.2, 24, 1),
              (0, 49.6, 0, 2), (22.6, -5.4, -24, 1), (-8.4, 16.4, 86, 1), (9.4, -8.0, 30, 1), (-3.0, -46.6, 20, 1)):
        w.barrier(*a)
    w.container(14, -28.5, 12, tint=ORANGE, tag='l1')
    w.container(-15.5, -30, -4, tint=TEAL, open_=True)
    with w.at(-15.5, -30, None, -4):
        crate(w, -1.6, .2, 80, .16)

    w.container(-41.5, 38.5, 24, tint=RED, tag='cresta')
    w.container(41, 37.5, -30, tint=BLUE, tag='l1')
    # Concrete pipes.
    for x, y, yaw, n in ((-3.8, 53.2, 84, 3), (19.4, 38.6, 30, 1), (-20.8, 35.4, 64, 1), (52.5, -8.5, 20, 1)):
        with w.at(x, y, None, yaw):
            for i, (py, pz) in enumerate(((-1.0, .92), (1.0, .92), (0, 2.62))[:n]):
                if n == 1:
                    py = 0
                R, r = .95, .76
                w.lathe([(r, -1.5), (R, -1.5), (R, 1.35), (R + .10, 1.38), (R + .10, 1.62), (r, 1.62), (r, -1.5)], 22, m=xf((0, py, pz)), axis='X', mat='concrete')
                w.solid((3.1, 1.75, 1.8), (0, py, pz), 0, 0)
    # A small valve house between the lifts.
    with w.at(-24.5, 50.8, 0, 0):
        w.wall(5.6, 3.3, .35, (0, -2.1, 0), 0, [(1.0, 0, 1.3, 2.3)], mat='concrete')
        w.wall(5.6, 3.3, .35, (0, 2.1, 0), 0, [(-1.2, 1.1, 1.4, 1.1)], mat='concrete')
        for x in (-2.63, 2.63):
            w.wall(3.9, 3.3, .35, (x, 0, 0), 90, [(0, 1.1, 1.2, 1.1)] if x > 0 else [], mat='concrete')
        w.b('concrete', (6.2, 5.0, .28), (0, 0, 3.42), bevel=.04)
        w.pipe([(-2.0, -1.2, 0), (-2.0, -1.2, 1.1), (-2.0, 1.4, 1.1), (-2.0, 1.4, 0)], .22, TEAL, flange=1)
        w.torus(.34, .035, 18, 5, m=xf((-2.0, 0, 1.62)), mat='plate', tint=RED)
        w.cyl(.05, .5, seg=8, bevel=0, m=xf((-2.0, 0, 1.4)), mat='steel')
        w.solid((.6, 3.0, 1.4), (-2.0, .1, .7), 0, METAL)
        crate(w, 1.4, 1.2, 180, 0)
        w.decal('danger', .8, (-1.0, -2.29, 1.7), (0, -1, 0))
        PLACES['shelters'].append([-24.5, -50.8, 2.6, 1.9, 'VALVE HOUSE'])
    # Solar panels on frames.
    for x, y, yaw in ((22, 37, 6), (28.4, 37.4, 3), (34.8, 36.8, -4), (25, 42.5, 6), (-22, -40, 10), (-28.5, -39.2, 14)):
        with w.at(x, y, None, yaw):
            t = 28
            broken = w.rng.random() < .3
            w.b('plate', (4.4, 2.5, .07), (0, 0, 1.25), rot=(t, 0, 0), tint=CREAM, bevel=0, solid=False)
            for i in range(4):
                for k in range(2):
                    if broken and i == 2:
                        continue
                    q = xf((0, 0, 1.25), (t, 0, 0)) @ xf((-1.62 + i * 1.08, -.6 + k * 1.2, .05))
                    w.box((1.0, 1.12, .02), 0, 1, m=q, mat='glass')
            for s in (-1, 1):
                w.beam('steel', (s * 1.7, .9, 0), (s * 1.7, .9, 1.7), .09)
                w.beam('steel', (s * 1.7, -.9, 0), (s * 1.7, -.9, .78), .09)
            w.solid((4.4, .5, 1.9), (0, .75, .95), 0, METAL)
            w.solid((4.4, 1.6, 1.0), (0, -.3, .6), 0, METAL)
    # Boulders.
    for i, (x, y, sx, sy, sz, yaw) in enumerate((
            (-12.8, -45.6, 3.4, 2.4, 1.9, 20), (-15.6, -47.2, 1.8, 1.5, 1.0, 70), (12.8, -50.4, 3.0, 2.6, 1.7, -30), (15.2, -48.6, 1.7, 1.4, .9, 10),
            (-24.5, -24, 3.6, 2.6, 2.1, 35), (-27.0, -22.0, 1.9, 1.6, 1.1, 0), (22.5, -34.5, 2.8, 2.2, 1.6, 50), (49.4, -40, 2.6, 2.0, 1.4, 0),
            (52.6, 13.2, 3.4, 2.5, 1.9, -20), (46.0, 14.8, 2.0, 1.8, 1.2, 40), (54.4, 22.8, 2.6, 2.2, 1.5, 10), (-35.5, 17.6, 4.2, 3.0, 2.6, 60),
            (-37.6, 19.6, 2.2, 1.8, 1.3, 20), (-35.4, 27.5, 2.6, 2.0, 1.4, -40), (-68.6, -3.2, 3.8, 3.0, 2.3, 10), (-32, 31.5, 2.2, 2.0, 1.2, 0),
            (-29, -52, 3.2, 2.6, 1.8, -15), (-44, -58, 4.4, 3.2, 2.6, 30), (33, -48, 3.4, 2.6, 2.0, 70), (36.2, -46.4, 1.8, 1.6, 1.0, 0), (27, -58, 4.0, 3.0, 2.2, 10),
            (-20.5, 27.2, 2.2, 1.7, 1.2, 15), (12, -17.5, 1.9, 1.5, 1.0, 0), (58, -33, 3.2, 2.4, 1.8, 25), (57, 47, 3.0, 2.4, 1.7, 0), (-60, 57.5, 3.6, 2.6, 2.0, 0))):
        w.rock((sx, sy, sz), (x, y, G(x, y) - sz * .16), 100 + i, yaw)
    # Cliff blocks along the valley sides.
    g = w.rng
    w.room = .28
    for s in (-1, 1):
        y = -76
        while y < 66:
            if not (s < 0 and 50 < y < 58) and not (s > 0 and 50 < y < 60):
                x = s * (74.6 + g.uniform(-.8, 2.6))
                if s < 0 and 2 < y < 56:
                    x -= 5.5                # the hotel stands here
                sz = g.uniform(3.5, 8.0)
                w.rock((g.uniform(4, 7), g.uniform(7, 12), sz), (x, y, G(x, y) - sz * .34), 300 + int(y * 7) + s, g.uniform(-25, 25), solid=False, detail=2)
                w.rock((g.uniform(4, 8), g.uniform(5, 9), sz * .8), (x + s * 5, y + 3, G(x + s * 5, y + 3) - sz * .2), 700 + int(y * 7) + s, g.uniform(-25, 25), solid=False, detail=2)
            y += g.uniform(5, 9)
    for x in range(-70, 72, 9):
        if abs(x) > 12:
            y = -74.5 + g.uniform(-1.5, 1.5)
            sz = g.uniform(1.6, 3.4)
            w.rock((g.uniform(4, 7), g.uniform(3, 5), sz), (x, y, G(x, y) - sz * .25), 500 + x, g.uniform(-25, 25), solid=False, detail=2)
    w.room = 1.0


def green():
    """Where trees and bushes stand."""
    r = np.random.default_rng(8)
    keep = [(-26, 11, 14), (28, 20, 11), (46, 54, 12), (-46, 54, 12), (-47, -14, 7.5), (-52, -35, 7), (-60, -24, 4), (41, -24, 14), (10, 30, 9),
            (0, -60, 14), (-24.5, 50.8, 6), (28, 38, 10), (-25, -40, 6)]
    fixed = [(-15.5, -22, 1.0), (-19.5, -52, 1.15), (19, -20, .9), (23, -47, 1.1), (-34, -30, 1.1), (-43, -39, 1.2), (-56, -16, 1.1), (-41, -4, .95),
             (-39.4, 14.2, 1.2), (-38.4, 32.6, 1.0), (-68.4, 1.0, 1.25), (-34, 44, .9), (16, 14, .85), (45, 24, 1.0), (56, 32, 1.15), (38, -5, .9), (56, -20, 1.1),
             (43, -46, 1.1), (54, -56, 1.2), (-31, -62, 1.2), (31, -64, 1.0), (-56, -60, 1.2), (-9, -66, .9), (57, 2, .9)]
    for x, y, s in fixed:
        PLACES['trees'].append(['pine', x, round(G(x, y) - .1, 2), -y, s, round(float(r.uniform(0, 6.28)), 2)])
    for x, y, s in ((-56.6, -28.4, 1.0), (-56.0, -20.6, .9), (-63.6, -26.0, 1.1), (-42, -18.6, .85), (-46.2, -31, 1.0), (-46.0, -39.6, .9), (-58.2, -39, 1.05), (-40.8, -10, .8)):
        PLACES['trees'].append(['cypress', x, round(G(x, y) - .1, 2), -y, s, round(float(r.uniform(0, 6.28)), 2)])
    # Woods climbing the valley sides.
    n = 0
    while n < 190:
        x, y = r.uniform(-250, 250), r.uniform(-240, 200)
        ax = abs(x)
        if ax < 77 and y > -80:
            continue
        if y > 70 and ax < 100 or ax < 20:
            continue
        if any(abs(y - q) < 7 and ax < 200 for q in (60, 66)):
            continue
        s = float(ground.slope(np.array(x), np.array(y), 2.0))
        if s > .95 or r.random() < s * .7 or ground.noise(x / 40, y / 40, 7) < -.12:
            continue
        PLACES['trees'].append(['pine', round(x, 1), round(G(x, y) - .4, 2), round(-y, 1), round(float(r.uniform(.95, 1.7)), 2), round(float(r.uniform(0, 6.28)), 2)])
        n += 1
    n = 0
    while n < 150:
        x, y = r.uniform(-72, 72), r.uniform(-74, 54)
        if abs(x) < 8.5 or abs(y - 6) < 7 or any(math.hypot(x - a, y - b) < c + 1 for a, b, c in keep):
            continue
        if ground.noise(x / 9, y / 9, 33) < .02:
            continue
        PLACES['bushes'].append([round(x, 1), round(G(x, y) - .05, 2), round(-y, 1), round(float(r.uniform(.6, 1.35)), 2), round(float(r.uniform(0, 6.28)), 2)])
        n += 1


def extras(w):
    """Loot cases outdoors, fires, spawn points and patrol points for the game."""
    for x, y, yaw in ((19.0, 34.6, 40), (-37.2, 24.6, 120), (52.4, -11.2, 200), (-19.0, -43.0, 20)):
        with w.at(x, y):
            crate(w, 0, 0, yaw)
    PLACES['braziers'] = [[-31.5, 1.6, .12], [22.6, 15.8, 0], [-41.0, -28.6, 1.8]]
    for x, y, z in PLACES['braziers']:
        with w.at(x, y, z if z else None):
            w.lathe([(.26, 0), (.29, .02), (.29, .60), (.31, .62), (.29, .64), (.29, .82), (.25, .80), (.25, .1), (0, .1)], 14, mat='steel')
            w.round(.32, .85, (0, 0, 0), METAL)
    PLACES['braziers'] = [[x, round((z or G(x, y)) + .8, 2), -y] for x, y, z in PLACES['braziers']]
    PLACES['spawn'] = [0, 0, 55]


def build(tex):
    atlas = json.load(open(f'{tex}/decals.json'))
    w = World(atlas)
    for f in (dam, bridge, hall, relay, hamlet, aqueduct, yard, pod, road, cover, extras):
        n = len(w.parts)
        f(w)
        print(f'  {f.__name__:10} {len(w.parts) - n:5} parts  {sum(triangles(o) for o in w.parts[n:]):7} triangles', flush=True)
    lift(w, 46, 54, 9, 'l1', [(84, 60, 13), (150, 78, 14), (262, 118, 14)])
    lift(w, -46, 54, 171, 'l2', [(-84, 60, 13), (-150, 78, 14), (-262, 118, 14)])
    lift(w, 0, -66, -90, 'l3', [(3, -104, 13), (22, -176, 14), (60, -300, 14)], exit_=False)
    green()
    return w


CAMERAS = {
    'spawn': ((1.2, -58.5, 2.4), (0, 0, 4.0), 24), 'road': ((-3, -30, 1.9), (2, 20, 4), 24), 'hall': ((-6, -1, 1.8), (-26, 11, 3), 22),
    'inhall': ((-18.2, 5.0, 1.8), (-33, 14, 2.0), 17), 'relay': ((14, 8, 1.8), (29, 21, 3.5), 22), 'station': ((31, 45, 2.4), (47, 54, 3), 22),
    'hamlet': ((-34, -26, 3.0), (-52, -20, 4), 22), 'yard': ((26, -13, 1.9), (42, -26, 1.8), 22), 'dam': ((9, 34, 2.2), (-22, 80, 12), 20),
    'crater': ((2, 22, 2.2), (12, 31, 1), 22), 'aqueduct': ((40, -8, 2), (64, 4, 6), 20), 'air': ((-70, -95, 62), (0, 10, 0), 28),
}


def main():
    tex, out = (os.path.abspath(p) for p in sys.argv[1:3])
    s = bl.reset()
    w = build(tex)
    mats = materials(tex)
    ob = merge(w.parts, mats)
    ob.name = 'level'
    print('triangles', triangles(ob), 'boxes', len(w.boxes), 'cylinders', len(w.cyls), 'floors', len(w.floors), 'crates', len(PLACES['crates']),
          'trees', len(PLACES['trees']), flush=True)
    d = w.solids()
    d.update(PLACES)
    write_json(f'{out}/level.json', d)
    bpy.ops.wm.save_as_mainfile(filepath=f'{out}/level.raw.blend', compress=False, relative_remap=False)
    if len(sys.argv) > 3:
        scene(s, tex, f'{out}/sky.exr')
        for name in (sys.argv[4:] or CAMERAS):
            loc, tgt, lens = CAMERAS[name]
            bl.camera(s, (loc[0], loc[1], loc[2] + (G(loc[0], loc[1]) if loc[2] < 10 else 0)), tgt, lens)
            bl.render(s, sys.argv[3].replace('.jpg', f'_{name}.jpg'), 1200, 900, 24)


def scene(s, tex, hdr=None):
    """Ground, mountains, sun and sky around the level, for previews and light baking."""
    import terrain
    terrain.build(tex, True)
    if hdr:
        terrain.plants(tex, os.path.dirname(hdr))
    terrain.sky(s, hdr)


if __name__ == '__main__':
    main()
