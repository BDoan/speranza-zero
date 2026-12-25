"""Loose things of the valley: the lift cabin, loot cases, the supply pod's crate and a dropped bag.

    python -I props.py <out folder> <name|all> [preview.jpg]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

import bl
import machines
from kit import Kit, cloth, glow, paint
from machines import I, R, S, T


def colours(size=1.0):
    s = machines.surfaces(size)
    k = 1 / size
    s['teal'] = paint('teal', '#2f6a6c', .46, 0, chips=.85, under='#8a4a2a', under_metal=.2, under_rough=.8, edge=.010 * size ** .5, grime=.7, bevel=.006, scale=3 * k, grime_dist=.12, streak=.4, dust=.3)
    s['cream'] = paint('cream', '#cfc4a6', .5, 0, chips=.8, under='#7a4426', under_metal=.2, under_rough=.8, edge=.010 * size ** .5, grime=.75, bevel=.006, scale=3 * k, grime_dist=.12, streak=.45, dust=.3)
    s['olive'] = paint('olive', '#59603f', .6, 0, chips=.7, under='#3b3a36', edge=.008 * size ** .5, grime=.7, bevel=.005, scale=4 * k, grime_dist=.08, dust=.35)
    s['foam'] = paint('foam', '#23262a', .95, 0, chips=0, grime=.3, bevel=.003, scale=8 * k, dust=.2)
    s['wood'] = paint('wood', '#7a5a3a', .75, 0, chips=.4, under='#4a3322', grime=.6, bevel=.004, scale=4 * k, grime_dist=.1)
    return s


def text(k, body, size, m, mat, depth=.004):
    c = bpy.data.curves.new('t', 'FONT')
    c.body, c.size, c.extrude, c.align_x, c.align_y, c.resolution_u = body, size, depth, 'CENTER', 'CENTER', 2
    o = bpy.data.objects.new('t', c)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me)
    k.add(bm, mat=mat, m=m, smooth=False)


def cabin():
    """Ten people and their luggage, long ago. The rope runs 4.69 m above the floor (ROPE in src/world/lift.ts).
    Nothing reaches more than .10 below the floor: the cabin comes to rest a hand's breadth above the platform."""
    k, s = Kit(), colours(1.6)
    k.node = 'cabin'
    W, D, H = 2.5, 3.0, 2.42
    U = 4.69
    k.box((W, D, .05), .01, 1, m=T(0, 0, -.05), mat=s['dark'])
    for i in range(14):
        k.box((W - .18, .192, .03), .006, 1, m=T(0, (i - 6.5) * .202, -.015), mat=s['wood'])
    for sx in (-1, 1):
        k.box((.14, D - .5, .04), .01, 1, m=T(sx * .72, 0, -.08), mat=s['steel'])
    for sx in (-1, 1):
        k.box((.16, D + .04, .16), .04, 2, m=T(sx * (W / 2 - .02), 0, -.02), mat=s['orange'])
    for sy in (-1, 1):
        k.box((W + .04, .16, .16), .04, 2, m=T(0, sy * (D / 2 - .02), -.02), mat=s['orange'])
    # Lower walls with pressed ribs, posts, window band, roof edge.
    for sx in (-1, 1):
        k.box((.06, D - .24, .98), .015, 1, m=T(sx * (W / 2 - .04), 0, .52), mat=s['teal'])
        for y in (-1.0, -.5, 0, .5, 1.0):
            k.box((.035, .10, .74), .015, 1, m=T(sx * (W / 2), y, .50), mat=s['teal'])
        k.box((.10, D - .2, .07), .02, 1, m=T(sx * (W / 2 - .03), 0, 1.03), mat=s['cream'])
        k.box((.10, D - .2, .26), .03, 1, m=T(sx * (W / 2 - .04), 0, 2.10), mat=s['teal'])
        k.box((.05, .07, .92), .01, 1, m=T(sx * (W / 2 - .04), 0, 1.52), mat=s['cream'])
        text(k, 'CRESTA', .30, T(sx * (W / 2 + .012), 0, 2.10) @ R(90 * sx, 'Z') @ R(90, 'X'), s['cream'], .006)
        # Handrail inside.
        k.tube([(sx * (W / 2 - .16), -1.1, 1.10), (sx * (W / 2 - .16), 1.1, 1.10)], .018, 8, mat=s['steel'])
        for sy in (-1, 1):
            k.tube([(sx * (W / 2 - .10), sy * (D / 2 - .10), 0), (sx * (W / 2 - .10), sy * (D / 2 - .10), H - .1)], .085, 10, mat=s['cream'])
    k.box((W - .24, .06, .98), .015, 1, m=T(0, D / 2 - .04, .52), mat=s['teal'])
    for x in (-.8, -.4, 0, .4, .8):
        k.box((.10, .035, .74), .015, 1, m=T(x, D / 2, .50), mat=s['teal'])
    k.box((W - .2, .10, .07), .02, 1, m=T(0, D / 2 - .03, 1.03), mat=s['cream'])
    k.box((W - .2, .10, .26), .03, 1, m=T(0, D / 2 - .04, 2.10), mat=s['teal'])
    k.box((.07, .05, .92), .01, 1, m=T(0, D / 2 - .04, 1.52), mat=s['cream'])
    text(k, 'LAST LIFT', .26, T(0, D / 2 + .012, 2.10) @ R(180, 'Z') @ R(90, 'X'), s['cream'], .006)
    # Front: two short wall pieces beside the doorway, and the door rail.
    for sx in (-1, 1):
        k.box((.52, .06, .98), .015, 1, m=T(sx * .89, -D / 2 + .04, .52), mat=s['teal'])
        k.box((.52, .10, .07), .02, 1, m=T(sx * .89, -D / 2 + .03, 1.03), mat=s['cream'])
        k.box((.09, .10, 2.0), .02, 1, m=T(sx * .63, -D / 2 + .04, 1.0), mat=s['cream'])
    k.box((W - .2, .10, .26), .03, 1, m=T(0, -D / 2 + .04, 2.10), mat=s['teal'])
    k.box((2.42, .05, .07), .01, 1, m=T(0, -D / 2 - .035, 2.02), mat=s['steel'])
    text(k, 'LAST LIFT', .20, T(0, -D / 2 - .012, 2.14) @ R(90, 'X'), s['cream'], .006)
    # Roof: a shallow dome with ribs, a lamp under it.
    secs = []
    for t, h in ((1.02, 0), (1.03, .05), (.98, .13), (.80, .22), (.45, .29), (.05, .31)):
        ring = []
        for i in range(28):
            a = 2 * math.pi * i / 28
            c, q = math.cos(a), math.sin(a)
            e = .42
            ring.append(Vector((abs(c) ** e * math.copysign(W / 2 * t, c), abs(q) ** e * math.copysign(D / 2 * t, q), H - .20 + h)))
        secs.append(ring)
    k.loft(secs, mat=s['cream'], sharp=40)
    k.box((1.5, .16, .05), .02, 1, m=T(0, 0, H - .22), mat=s['glow'])
    for x in (-.55, .55):
        k.box((.07, D - .5, .05), .015, 1, m=T(x, 0, H + .07), mat=s['orange'])
    # Bench at the back.
    for y in (0, .16, .32):
        k.box((2.05, .13, .035), .01, 1, m=T(0, D / 2 - .22 - y, .46), mat=s['wood'])
    for x in (-.8, .8):
        k.box((.05, .42, .42), .008, 1, m=T(x, D / 2 - .36, .23), mat=s['steel'])
    # The arm up to the rope, with its running gear.
    for sx in (-1, 1):
        k.tube([(sx * .42, 0, H + .06), (sx * .40, 0, H + .75), (sx * .20, 0, H + 1.45), (sx * .15, 0, U - .22)], .065, 10, mat=s['orange'])
    k.box((.9, .5, .09), .02, 1, m=T(0, 0, H + .12), mat=s['steel'])
    k.box((.50, .12, .10), .02, 1, m=T(0, 0, H + 1.45), mat=s['orange'])
    k.box((.50, .12, .12), .02, 1, m=T(0, 0, U - .24), mat=s['steel'])
    for sx in (-1, 1):
        k.prism([(-.85, U - .16), (-.62, U + .12), (.62, U + .12), (.85, U - .16), (.55, U - .30), (-.55, U - .30)], .03, .006, 1, m=T(sx * .13, 0, 0), mat=s['orange'])
    for y in (-.62, -.22, .22, .62):
        k.lathe([(.04, -.08), (.17, -.08), (.13, -.02), (.13, .02), (.17, .08), (.04, .08)], 18, m=T(0, y, U + .14), axis='X', mat=s['steel'])
    pv = {'cabin': (None, (0, 0, 0))}
    for i, sx in enumerate((-1, 1)):
        k.node = f'door{i}'
        x = sx * .295
        k.box((.57, .045, .98), .012, 1, m=T(x, -D / 2 - .035, .52), mat=s['orange'])
        for dx in (-.255, .255):
            k.box((.06, .045, 1.0), .012, 1, m=T(x + dx, -D / 2 - .035, 1.48), mat=s['orange'])
        k.box((.57, .045, .08), .012, 1, m=T(x, -D / 2 - .035, 1.95), mat=s['orange'])
        k.box((.035, .05, .30), .01, 1, m=T(sx * .07, -D / 2 - .075, 1.10), mat=s['steel'])
        pv[f'door{i}'] = ('cabin', (0, 0, 0))
    return k, pv, 1024, .5


def case():
    """A heavy travel case. 1.0 x .62 x .62 with its lid shut; the hinge is at the back."""
    k, s = Kit(), colours(.8)
    k.node = 'body'
    W, D, H = 1.0, .62, .46
    t = .03
    for sy in (-1, 1):
        k.box((W, t, H), .010, 1, m=T(0, sy * (D / 2 - t / 2), H / 2), mat=s['olive'])
    for sx in (-1, 1):
        k.box((t, D - t, H), .010, 1, m=T(sx * (W / 2 - t / 2), 0, H / 2), mat=s['olive'])
    k.box((W - t, D - t, t), .006, 1, m=T(0, 0, .03), mat=s['dark'])
    k.box((W - .08, D - .08, .10), .02, 1, m=T(0, 0, .16), mat=s['foam'])
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box((.11, .11, .11), .022, 2, m=T(sx * (W / 2 - .05), sy * (D / 2 - .05), .05), mat=s['dark'])
            k.box((.05, .05, H - .08), .012, 1, m=T(sx * (W / 2 - .018), sy * (D / 2 - .018), H / 2 + .02), mat=s['steel'])
        k.tube([(sx * (W / 2 + .012), -.13, .30), (sx * (W / 2 + .055), -.10, .30), (sx * (W / 2 + .055), .10, .30), (sx * (W / 2 + .012), .13, .30)], .014, 8, mat=s['steel'])
        k.box((.03, .34, .10), .01, 1, m=T(sx * (W / 2), 0, .30), mat=s['dark'])
    for sx in (-1, 0, 1):
        k.box((.05, .02, H - .1), .008, 1, m=T(sx * .27, -D / 2 - .004, H / 2), mat=s['olive'])
    for sx in (-1, 1):
        k.box((.09, .028, .11), .008, 1, m=T(sx * .30, -D / 2 - .010, H - .06), mat=s['steel'])
        k.box((.04, .03, .05), .006, 1, m=T(sx * .30, -D / 2 - .020, H - .08), mat=s['orange'])
    k.box((.22, .014, .03), .004, 1, m=T(0, -D / 2 - .010, .24), mat=s['glow'])
    k.box((.27, .012, .08), .006, 1, m=T(0, -D / 2 - .004, .24), mat=s['dark'])
    k.node = 'lid'
    k.box((W + .012, D + .012, .13), .028, 2, m=T(0, 0, H + .065), mat=s['olive'])
    k.box((W - .10, D - .10, .03), .01, 1, m=T(0, 0, H + .012), mat=s['foam'])
    for x in (-.30, .30):
        k.box((.09, D + .03, .028), .010, 1, m=T(x, 0, H + .130), mat=s['orange'])
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box((.12, .12, .10), .022, 2, m=T(sx * (W / 2 - .05), sy * (D / 2 - .05), H + .09), mat=s['dark'])
    k.box((.34, .20, .012), .006, 1, m=T(0, 0, H + .134), mat=s['cream'])
    text(k, 'CRESTA', .070, T(0, 0, H + .142), s['dark'], .003)
    return k, {'body': (None, (0, 0, 0)), 'lid': ('body', (0, D / 2 - .01, H))}, 512, .25


def crate():
    """What the supply pod carried: smooth, bright and sealed."""
    k, s = Kit(), colours(.8)
    k.node = 'body'
    W, D, H = 1.02, .64, .40
    k.box((W, D, .10), .03, 2, m=T(0, 0, .05), mat=s['dark'])
    for sy in (-1, 1):
        k.box((W - .02, .045, H - .06), .014, 2, m=T(0, sy * (D / 2 - .03), H / 2 + .03), mat=s['shell'])
    for sx in (-1, 1):
        k.box((.045, D - .06, H - .06), .014, 2, m=T(sx * (W / 2 - .03), 0, H / 2 + .03), mat=s['shell'])
        k.box((.06, .30, .10), .02, 2, m=T(sx * (W / 2), 0, .24), mat=s['orange'])
    k.box((W - .1, D - .1, .10), .02, 1, m=T(0, 0, .16), mat=s['foam'])
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.tube([(sx * (W / 2 - .04), sy * (D / 2 - .04), .03), (sx * (W / 2 - .04), sy * (D / 2 - .04), H - .01)], .045, 10, mat=s['grey'])
    k.box((.60, .016, .030), .006, 1, m=T(0, -D / 2 - .002, .26), mat=s['glow'])
    k.box((.68, .014, .09), .008, 1, m=T(0, -D / 2 + .002, .26), mat=s['dark'])
    k.node = 'lid'
    k.box((W, D, .16), .055, 3, m=T(0, 0, H + .08), mat=s['shell'], taper=(.92, .88))
    k.box((W - .1, D - .1, .03), .01, 1, m=T(0, 0, H + .01), mat=s['foam'])
    k.box((.16, D * .84, .02), .008, 1, m=T(-.22, 0, H + .162), mat=s['orange'])
    k.box((.05, D * .84, .02), .006, 1, m=T(-.08, 0, H + .162), mat=s['orange'])
    k.box((.30, .10, .024), .008, 1, m=T(.20, 0, H + .160), mat=s['dark'])
    for sx in (-1, 1):
        k.box((.10, .05, .12), .012, 1, m=T(sx * .30, -D / 2 - .004, H + .02), mat=s['steel'])
    return k, {'body': (None, (0, 0, 0)), 'lid': ('body', (0, D / 2 - .02, H))}, 512, .25


def bag():
    """A dropped pack: what someone carried."""
    k, s = Kit(), colours(.6)
    a = cloth('canvas', '#6b5a3c', .92, vary=.25, grime=.6)
    b = cloth('strap', '#2d2b28', .85, vary=.2, grime=.4)
    k.node = 'body'
    secs = []
    for i in range(13):
        t = i / 12
        x = -.33 + .66 * t
        r = .155 * math.sin(math.pi * (.10 + .80 * t)) ** .35 * (1 + .05 * math.sin(i * 2.4))
        ring = []
        for j in range(18):
            q = 2 * math.pi * j / 18
            c, w = math.cos(q), math.sin(q)
            y = r * 1.12 * abs(c) ** .85 * math.copysign(1, c)
            z = .145 + r * (.95 if w > 0 else .90) * abs(w) ** .8 * math.copysign(1, w) + (.018 * math.sin(i * 1.3 + j) if w > 0 else 0)
            ring.append(Vector((x, y, max(z, .004))))
        secs.append(ring)
    k.loft(secs, mat=a, sharp=60)
    for x in (-.17, .17):
        k.tube([Vector((x + .02 * math.sin(q * 3), math.cos(q) * .185, .145 + math.sin(q) * .158)) for q in [2 * math.pi * i / 16 for i in range(16)]], .016, 6, closed=True, flat=.5, mat=b)
        k.box((.05, .022, .035), .006, 1, m=T(x, -.185, .20), mat=s['steel'])
    k.tube([(-.15, -.10, .27), (-.10, -.05, .37), (.10, .03, .38), (.16, .08, .28)], .013, 6, mat=b)
    k.box((.22, .06, .13), .03, 2, m=T(0, -.185, .12), mat=a)
    k.box((.10, .012, .018), .004, 1, m=T(0, -.219, .15), mat=s['glow'])
    return k, {'body': (None, (0, 0, 0))}, 512, .2


ALL = {'cabin': cabin, 'case': case, 'crate': crate, 'bag': bag}
machines.ALL.update(ALL)


def preview(path, names):
    sc = bl.reset()
    x = -2.6
    for n in names:
        k, pv, *_ = ALL[n]()
        for ob in k.parts:
            m = I
            if ob['node'] == 'lid':
                p = Vector(pv['lid'][1])
                m = T(*p) @ R(-62, 'X') @ T(*-p)
            if ob['node'].startswith('door'):
                m = T(.5 if ob['node'] == 'door1' else -.5, 0, 0)
            ob.matrix_world = T(x, 0, 0) @ R(-28, 'Z') @ m
        x += 3.0 if n == 'cabin' else 1.5
    bl.studio(sc)
    bl.camera(sc, (.2, -11, 3.2), (.2, 0, 1.6), 42)
    bl.render(sc, path, 1500, 900, 24)


if __name__ == '__main__':
    out, which = sys.argv[1], sys.argv[2]
    names = list(ALL) if which == 'all' else which.split(',')
    if len(sys.argv) > 3:
        preview(sys.argv[3], names)
    else:
        for n in names:
            machines.build(n, out)
