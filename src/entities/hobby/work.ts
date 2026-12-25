import { again, ball, box, CHROME, GLOSS, glow, hose, letters, lump, METAL, Point, pot, ring, rod, SATIN, Shape, sheet, strip } from '../things';
import { bump, chance, clamp, curve, grip, Hold, Idea, moves, now, rise } from './hobby';

const TAU = Math.PI * 2;
const GOLD = '#e0a92e';

/** Books, one on the other, a little askew. */
const books = (x: number, z: number, n: number, seed: number, wide = 0.34): Shape[] =>
  Array.from({ length: n }, (_, i) => {
    const ink = ['#b3202c', '#2f62c4', '#2f8f7a', '#e0a92e', '#6a3fb0', '#d9702c', '#3c3d46'][Math.floor(chance(i + seed) * 7)];
    const turn: Point = [0, (chance(i * 3 + seed) - 0.5) * 0.7, 0];
    const at: Point = [x + (chance(i * 5 + seed) - 0.5) * 0.04, 0.036 + i * 0.072, z];
    return [box(ink, at, [wide, 0.07, wide * 0.74], { turn }), again(box('#f4efe2', [0.012, 0, 0], [wide - 0.012, 0.052, wide * 0.74 - 0.03], { round: 0.004 }), at, turn)];
  }).flat();

/** Those who are at work. More or less. */
export const WORK: Record<string, Idea> = {
  /** It was only dripping. */
  Bruno: (h) => {
    const [pipe, edge] = ['#3f8f5a', '#2c6a42'];
    const z = 0.84;
    h.put([
      rod(pipe, [0, 0, z], [0, 0.78, z], 0.08, { finish: SATIN }),
      ball(pipe, [0, 0.8, z], 0.085, { finish: SATIN }),
      rod(pipe, [0, 0.8, z], [0.55, 0.8, z], 0.08, { finish: SATIN }),
      rod(edge, [0, 0.36, z], [0, 0.46, z], 0.115, { finish: SATIN, sides: 8 }),
      rod(edge, [0.42, 0.8, z], [0.5, 0.8, z], 0.115, { finish: SATIN, sides: 8 }),
      rod(edge, [0, 0, z], [0, 0.05, z], 0.14, { finish: SATIN, sides: 8 }),
      rod(pipe, [0.55, 0.8, z], [0.55, 0, z], 0.08, { finish: SATIN }),
      ball(pipe, [0.55, 0.8, z], 0.085, { finish: SATIN }),
      rod('#8d929b', [0.27, 0.87, z], [0.27, 0.98, z], 0.016, { finish: METAL }),
      ring('#d8262c', [0.27, 0.99, z], 0.085, 0.016, { finish: SATIN }),
      rod('#d8262c', [0.19, 0.99, z], [0.35, 0.99, z], 0.011),
      rod('#d8262c', [0.27, 0.99, z - 0.08], [0.27, 0.99, z + 0.08], 0.011),
      // His box.
      box('#d8262c', [-0.72, 0.12, 0.45], [0.26, 0.22, 0.5], { finish: SATIN }),
      rod('#2a2c30', [-0.72, 0.3, 0.28], [-0.72, 0.3, 0.62], 0.016),
      rod('#8d929b', [-0.66, 0.2, 0.5], [-0.56, 0.42, 0.55], 0.014, { finish: METAL }),
      rod('#8d929b', [-0.76, 0.2, 0.36], [-0.8, 0.4, 0.3], 0.014, { finish: METAL })
    ]);
    const water = '#a9e4fa';
    const jet = (points: Point[]): Shape[] => [
      hose(water, points, 0.024, { finish: GLOSS, steps: 16 }),
      ...points.slice(1).flatMap((p, i) => [0, 1, 2].map((k) => ball('#e8f8ff', [p[0] + (chance(i * 7 + k) - 0.5) * 0.12, p[1] + (chance(i * 5 + k) - 0.5) * 0.12, p[2] + (chance(i * 3 + k) - 0.5) * 0.12], 0.012 + 0.012 * chance(i + k), { finish: GLOSS })))
    ];
    // First to the side, and then the pipe finds out where he is.
    const side = h.put(jet([[0, 0, 0], [-0.25, 0.22, -0.03], [-0.5, 0.26, -0.05], [-0.75, 0.05, -0.07], [-0.92, -0.38, -0.08]]));
    const face = h.put(jet([[0, 0, 0], [0, 0.17, -0.07], [0, 0.36, -0.14], [0, 0.45, -0.2]]));
    const burst = h.put(Array.from({ length: 9 }, (_, i) => ball('#e8f8ff', [0.13 * Math.sin(i * 0.7), 0.13 * Math.cos(i * 0.7), 0.03 * (i % 3)], 0.026, { size: [0.7, 1.4, 0.7], turn: [0, 0, -i * 0.7], finish: GLOSS })));
    const pool = h.put([pot(water, [0, 0, 0], [[0.5, 0.004], [0.46, 0.012], [0, 0.013]], { finish: GLOSS, sides: 22 })]);
    for (const w of [side, face]) w.position.set(0, 0.41, z - 0.06);
    burst.position.set(0, 0.87, z - 0.21);
    pool.position.set(-0.45, 0, 0.7);
    h.put([rod('#8d929b', [0, -0.09, 0], [0, 0.2, 0], 0.016, { finish: METAL }), box('#d8262c', [0, -0.05, 0], [0.036, 0.15, 0.026]), box('#8d929b', [0, 0.23, 0.012], [0.03, 0.07, 0.075], { finish: METAL }), box('#8d929b', [0, 0.29, 0.02], [0.03, 0.022, 0.09], { finish: METAL })], 'r');
    h.habit('kneel', 1.6);
    h.heights.eye = 1.0;
    h.heights.middle = 0.7;
    h.p.fist(0.95, 'r');
    h.p.fist(0.75, 'l');
    const wipe: Hold = [[0.06, 1.06, 0.6], [-0.95, 0.25, 0.1], [0, 0, -1]];
    const hold = grip('l', [0.07, 0.62, z - 0.05], [0, 1, 0], [-0.75, 0, 0.65]);
    const help: Hold = [[0.38, 1.12, 0.5], [0.2, 1, 0.1], [0, 0, 1]];
    return (t, dt) => {
      const u = t % 10;
      const turn = u < 4.6 ? Math.max(0, Math.sin(u * 4.6)) : 0;
      const a = 0.9 - 0.75 * turn;
      const work = grip('r', [-0.24 * Math.cos(a - 0.5), 0.41 + 0.2 * Math.sin(a - 0.5), z - 0.2], [Math.cos(a - 0.5), -Math.sin(a - 0.5), 0.35], [0.2, 0.5, 0.8]);
      const proud: Hold = [[-0.36, 0.95, 0.5], [0.1, 1, 0.1], [1, 0, 0]];
      const right: Hold = [[-0.38, 1.12, 0.5], [-0.2, 1, 0.1], [0, 0, 1]];
      h.right(moves(u, [[0, work], [4.7, work], [5.1, proud], [6.6, proud], [6.75, right], [8.8, right], [9.6, work]]));
      h.left(moves(u, [[0, hold], [4.7, hold], [5.2, wipe], [6.2, wipe], [6.6, hold], [6.75, help], [8.8, help], [9.6, hold]]));
      side.visible = u < 4.5;
      side.rotation.z = 0.06 * Math.sin(t * 31) + 0.35 * Math.max(0, Math.sin(u * 4.6)) * 0.4;
      side.scale.setScalar(clamp(1 - (u - 4.1) * 3, 0.05, 1));
      const hit = u > 6.6 && u < 9;
      face.visible = burst.visible = hit;
      face.scale.setScalar(clamp((u - 6.6) * 9, 0.05, 1) * (1 + 0.05 * Math.sin(t * 43)));
      face.rotation.x = 0.05 * Math.sin(t * 37);
      burst.scale.setScalar(clamp((u - 6.7) * 9, 0.05, 1) * (0.8 + 0.35 * Math.abs(Math.sin(t * 29))));
      burst.rotation.z = t * 9;
      pool.scale.set(0.5 + 0.5 * clamp(t / 12), 1, 0.4 + 0.4 * clamp(t / 12));
      const k = hit ? 1 : 0;
      h.bow(-0.05 - 0.22 * rise(u, 6.6, 0.12) * (1 - rise(u, 9, 0.4)), 0, 0.12 * Math.sin(t * 17) * k);
      h.look(0.5 * Math.sin(t * 17) * k, 0.2 * rise(u, 4.8, 0.3) * (1 - rise(u, 6.4, 0.2)));
      if (now(u, dt, 0.3, 1.37) && u < 4.5) h.sound('on-pipes', 0.14, 1.3);
      if (now(u, dt, 6.6)) h.sound('gale-leak', 0.3, 1.1);
      if (now(u, dt, 6.7)) h.sound('splat', 0.3, 1.1);
    };
  },

  /** Danger! Trip hazard! It is four centimetres high. */
  Osk: (h) => {
    const [orange, white, red] = ['#ff6a1c', '#fff4ea', '#d8262c'];
    const z = 1.0;
    const cones = [0, 1, 2].map((i): [number, number] => [0.62 * Math.sin((i / 3) * TAU + Math.PI), z + 0.62 * Math.cos((i / 3) * TAU + Math.PI) + 0.12]);
    h.put([
      ball('#8f8a82', [0, 0.03, z + 0.1], 0.055, { size: [1.2, 0.75, 1] }),
      ...cones.flatMap(([x, zz]) => [
        box(orange, [x, 0.015, zz], [0.3, 0.03, 0.3]),
        rod(orange, [x, 0.03, zz], [x, 0.56, zz], 0.11, { end: 0.026, sides: 16 }),
        rod(white, [x, 0.2, zz], [x, 0.31, zz], 0.0845, { end: 0.067, sides: 16 }),
        rod(white, [x, 0.4, zz], [x, 0.46, zz], 0.0525, { end: 0.043, sides: 16 })
      ]),
      ...cones.map(([x, zz], i): Shape => {
        const [u, w] = cones[(i + 1) % 3];
        return sheet((k) => (k % 2 ? white : red), (a, b) => [x + (u - x) * a, 0.55 - 0.09 * Math.sin(a * Math.PI) - 0.07 * b, zz + (w - zz) * a], 11, 1, { thick: 0.004 });
      }),
      // The sign is bigger than what it warns of.
      rod('#8d929b', [0.62, 0, z + 0.62], [0.62, 1.1, z + 0.62], 0.02, { finish: METAL }),
      again(box('#ffd21f', [0, 0, 0], [0.5, 0.5, 0.02], { round: 0.03, turn: [0, 0, Math.PI / 4] }), [0.62, 1.32, z + 0.62]),
      ...[1, -1].map((s) => letters('#141414', '!', [0.62, 1.32, z + 0.62 + s * 0.014], 0.34, { thick: 0.2, turn: [0, s > 0 ? 0 : Math.PI, 0] }))
    ]);
    h.put([box('#7a4a24', [-0.03, 0.04, 0.05], [0.014, 0.24, 0.32]), box('#ffffff', [-0.039, 0.04, 0.05], [0.006, 0.2, 0.26], { round: 0.003 }), ...[0, 1, 2, 3, 4].map((i) => box('#3c3d46', [-0.043, 0.04, 0.14 - i * 0.045], [0.003, 0.15 - 0.05 * chance(i), 0.008], { round: 0.001 })), box('#c9ced3', [-0.045, 0.04, 0.2], [0.02, 0.09, 0.03], { finish: METAL })], 'l');
    h.put([rod('#d8262c', [0, -0.07, 0.03], [0, 0.09, 0.03], 0.007), rod('#141414', [0, -0.09, 0.03], [0, -0.07, 0.03], 0.002, { end: 0.007 })], 'r');
    h.p.fist(0.8, 'r', 0.55);
    h.p.fist(0.25, 'l');
    const board: Hold = [[0.13, 1.1, 0.34], [-0.75, 0.25, 0.62], [0, 1, -0.35]];
    const stop: Hold = [[-0.24, 1.42, 0.6], [0.05, 1, 0.12], [0, -0.1, 1]];
    const measure: Hold = [[-0.2, 1.05, 0.5], [0.1, -0.4, 1], [0.9, -0.2, 0]];
    return (t, dt) => {
      const u = t % 11;
      const w = Math.sin(t * 19) * 0.02;
      const write = grip('r', [0.02 + w, 1.19 + 0.01 * Math.sin(t * 27), 0.33 - 0.012 * (u % 3)], [-0.35, 0.8, -0.45], [0.6, -0.3, 0.7]);
      h.left(board);
      h.right(moves(u, [[0, write], [3.4, write], [3.9, measure], [6, measure], [6.4, write], [8.2, write], [8.6, stop], [10.3, stop], [10.8, write]]));
      const down = rise(u, 3.5, 0.6) * (1 - rise(u, 5.9, 0.6));
      h.body(0, -0.32 * down, 0);
      h.stand(0.17, 0, 0.3);
      h.bow(0.1 + 0.3 * down - 0.1 * rise(u, 8.4, 0.3) * (1 - rise(u, 10.4, 0.4)), 0, 0);
      const shake = rise(u, 6.4, 0.3) * (1 - rise(u, 8, 0.3));
      h.look(0.4 * Math.sin(t * 8) * shake + curve(u, [[8.4, 0], [8.8, 0.6], [9.5, -0.6], [10.4, 0]]), -0.38 * (1 - rise(u, 8.3, 0.3) * (1 - rise(u, 10.4, 0.4))));
      if (now(u, dt, 0.4, 0.55) && (u < 3.4 || (u > 6.4 && u < 8.2))) h.sound('on-paper', 0.1, 1.6);
      if (now(u, dt, 8.6)) h.sound('peep', 0.35);
    };
  },

  /** Next stop: nowhere. All aboard, please move along the bus. */
  Petra: (h) => {
    const [yellow, dark, orange] = ['#ffc21f', '#2a2c30', '#ee7a1c'];
    const s = 0.45;
    const parts = (x: number, z: number, y: number, k: number, hat: string): Shape[] => {
      const r = 0.155;
      return [
        box('#a5703c', [x, y / 2, z], [0.36, y, 0.32]),
        box('#7d5028', [x, y - 0.04, z], [0.38, 0.05, 0.34]),
        ...Array.from({ length: 6 }, (_, i) => ball(orange, [x + 0.055 * Math.sin((i / 6) * TAU), y + 0.135, z + 0.055 * Math.cos((i / 6) * TAU)], r * 0.72, { size: [1, 1.12, 1] })),
        rod('#3f6b2c', [x, y + 0.24, z], [x + 0.02, y + 0.31, z], 0.018),
        // Faces, each with an opinion on the ride.
        ball(dark, [x + 0.055, y + 0.17, z + 0.145], 0.028, { size: [1, 1.2, 0.5] }),
        ball(dark, [x - 0.055, y + 0.17, z + 0.145], 0.028, { size: [1, 1.2, 0.5] }),
        k === 1 ? ball(dark, [x, y + 0.09, z + 0.155], 0.035, { size: [0.9, 1.2, 0.4] }) : hose(dark, [[x - 0.06, y + (k ? 0.075 : 0.11), z + 0.143], [x, y + (k ? 0.115 : 0.075), z + 0.162], [x + 0.06, y + (k ? 0.075 : 0.11), z + 0.143]], 0.012),
        rod(hat, [x, y + 0.255, z], [x, y + 0.27, z], 0.14),
        rod(hat, [x, y + 0.27, z], [x, y + 0.38, z], 0.085, { end: 0.075 })
      ];
    };
    h.put(
      [
        ...parts(0.3, -0.98, 0.34, 0, '#2f62c4'),
        ...parts(-0.3, -0.98, 0.34, 1, '#b3202c'),
        ...parts(0.02, -1.52, 0.52, 2, '#2f8f7a'),
        box('#6d4422', [0, s / 2, -0.3], [0.44, s, 0.4]),
        box('#b3202c', [0, s + 0.02, -0.3], [0.42, 0.05, 0.38], { round: 0.02 })
      ],
      'along',
      false
    );
    const [front, w] = [0.74, 0.14];
    h.put(
      [
        box(yellow, [0, 0.44, front], [1.35, 0.58, 0.05], { round: 0.05, finish: SATIN }),
        box(dark, [0, 0.27, front + 0.03], [0.62, 0.13, 0.03]),
        ...[0.48, -0.48].flatMap((x) => [rod('#c9ced3', [x, 0.42, front + 0.02], [x, 0.42, front + 0.05], 0.105, { finish: CHROME }), rod(glow('#fff1c4', 3), [x, 0.42, front + 0.05], [x, 0.42, front + 0.06], 0.082)]),
        box('#c9ced3', [0, 0.13, front + 0.03], [1.4, 0.075, 0.06], { finish: METAL }),
        rod(yellow, [0.62, 0.7, front], [0.6, 1.72, front], 0.024, { finish: SATIN }),
        rod(yellow, [-0.62, 0.7, front], [-0.6, 1.72, front], 0.024, { finish: SATIN }),
        box(dark, [0, 1.83, front], [1.3, 0.24, 0.07], { round: 0.02 }),
        letters(glow('#ffb020', 2.6), 'NOWHERE', [0, 1.83, front + 0.038], 0.15, { thick: 0.17 }),
        letters(glow('#ffb020', 2.6), 'NOWHERE', [0, 1.83, front - 0.038], 0.15, { thick: 0.17, turn: [0, Math.PI, 0] }),
        rod(dark, [0, 0.45, front - 0.03], [0, 0.78, w + 0.02], 0.026)
      ],
      'along',
      false
    );
    const wheel = h.put([ring(dark, [0, 0, 0], 0.2, 0.017, { finish: SATIN }), rod(dark, [-0.2, 0, 0], [0.2, 0, 0], 0.012), rod(dark, [0, 0, 0], [0, 0, 0.2], 0.012), rod('#b3202c', [0, -0.01, 0], [0, 0.018, 0], 0.045, { finish: GLOSS })], 'along', false);
    wheel.position.set(0, 0.8, w);
    h.habit('sit');
    h.heights.eye = 1.2;
    h.heights.middle = 0.85;
    h.p.fist(0.85);
    return (t, dt) => {
      const u = t % 12;
      // Left, right, and a pothole.
      const a = curve(u, [[0, 0], [1.2, 0.85], [2.6, 0.85], [3.8, -0.8], [5.2, -0.8], [6.2, 0], [12, 0]]);
      const hole = bump(u, 6.9, 0.3) + 0.5 * bump(u, 7.25, 0.22);
      h.body(0, 0.11 * hole + 0.006 * Math.abs(Math.sin(t * 21)), 0, 0, -0.03 * hole, -0.1 * a);
      const tilt = 0.75;
      wheel.rotation.set(-tilt, 0, 0);
      wheel.rotateY(a * 1.3);
      const at = (k: number): Point => {
        const b = k + a * 0.55;
        return [0.2 * Math.cos(b), 0.8 + 0.2 * Math.sin(b) * Math.sin(tilt), w + 0.2 * Math.sin(b) * Math.cos(tilt)];
      };
      const l = at(0.35);
      const r = at(Math.PI - 0.35);
      const back = rise(u, 8.2, 0.4) * (1 - rise(u, 10.4, 0.5));
      const honk: Hold = [[0, 0.83, w - 0.04], [0, 0.35, 1], [0, -1, 0.35]];
      const point: Hold = [[-0.45, 1.12, -0.42], [-0.35, 0.35, -0.9], [0.4, -0.9, 0]];
      h.left(grip('l', l, [0.25, 0.7, 0.6], [-0.4, -0.5, 0.75]));
      const hold = grip('r', r, [-0.25, 0.7, 0.6], [0.4, -0.5, 0.75]);
      h.right(moves(u, [[0, hold], [5.9, hold], [6.2, honk], [6.7, honk], [7, hold], [8.2, hold], [8.7, point], [10.3, point], [10.9, hold]]));
      h.p.fist(0.9, 'r', u > 8.4 && u < 10.6 ? 0 : 0.9);
      h.bow(0.04, -0.6 * back, 0.1 * a);
      h.look(0.3 * a - 0.95 * back, 0.05);
      if (now(u, dt, 6.3)) h.sound('toot', 0.4, 0.7);
      if (now(u, dt, 7)) h.sound('on-wood', 0.2, 0.7);
      if (now(u, dt, 8.6)) h.p.talk(1.8);
    };
  },

  /** Sunny, quiet, cardboard. */
  Wanda: (h) => {
    const [wood, white, red, card] = ['#a5703c', '#fbf6ea', '#c4322a', '#c79a62'];
    const sign = h.put([
      box(wood, [0, 0.62, 0], [0.075, 1.3, 0.05]),
      box(white, [0, 1.12, 0.035], [0.72, 0.46, 0.025]),
      box(red, [0, 1.33, 0.05], [0.72, 0.045, 0.012]),
      box(red, [0, 0.91, 0.05], [0.72, 0.045, 0.012]),
      letters(red, 'FOR', [0, 1.215, 0.05], 0.125, { thick: 0.2 }),
      letters(red, 'RENT', [0, 1.03, 0.05], 0.15, { thick: 0.2 }),
      box(white, [0, 1.12, -0.035], [0.72, 0.46, 0.02]),
      letters(red, 'RENT', [0, 1.12, -0.047], 0.19, { thick: 0.2, turn: [0, Math.PI, 0] })
    ]);
    // It stands so close that she can hold on to it.
    const z0 = 0.42;
    sign.position.set(-0.08, 0, z0);
    // The property.
    const [x, z] = [0.98, 0.9];
    h.put([
      box(card, [x, 0.3, z], [0.72, 0.6, 0.6], { round: 0.006 }),
      box('#8a6236', [x - 0.12, 0.2, z + 0.302], [0.2, 0.38, 0.008], { round: 0.003 }),
      ball(GOLD, [x - 0.05, 0.2, z + 0.31], 0.014, { finish: METAL }),
      box('#9fd8ee', [x + 0.17, 0.33, z + 0.302], [0.18, 0.18, 0.008], { finish: GLOSS, round: 0.003 }),
      box(white, [x + 0.17, 0.33, z + 0.307], [0.18, 0.014, 0.008], { round: 0.003 }),
      box(white, [x + 0.17, 0.33, z + 0.307], [0.014, 0.18, 0.008], { round: 0.003 }),
      box(card, [x, 0.66, z + 0.18], [0.76, 0.012, 0.42], { turn: [0.35, 0, 0] }),
      box(card, [x, 0.66, z - 0.18], [0.76, 0.012, 0.42], { turn: [-0.35, 0, 0] }),
      box('#8a4a3c', [x + 0.2, 0.78, z + 0.02], [0.08, 0.2, 0.08]),
      box('#5f8f3c', [x - 0.12, 0.012, z + 0.42], [0.24, 0.02, 0.14], { round: 0.004 }),
      ...[0, 1, 2].map((i) => ball(['#ff5a8a', '#ffd52e', '#ff8a3c'][i], [x + 0.09 + i * 0.08, 0.235, z + 0.32], 0.024))
    ]);
    h.put([rod(wood, [0, -0.08, 0], [0, 0.26, 0], 0.014, { end: 0.012 }), rod('#5a5e63', [0, 0.27, -0.055], [0, 0.27, 0.07], 0.026, { finish: METAL }), ball('#5a5e63', [0, 0.27, -0.07], 0.022, { size: [0.5, 1, 1.4], finish: METAL })], 'r');
    h.p.fist(0.95, 'r');
    h.p.fist(0.5, 'l');
    return (t, dt) => {
      const u = t % 10;
      const beat = u < 5.5 ? (u % 0.9) / 0.9 : 0;
      const hit = u < 5.5 ? curve(beat, [[0, 0], [0.55, 1], [0.72, 0], [1, 0]]) : 0;
      const n = Math.min(6, Math.floor(u / 0.9 + 0.3));
      // Every blow makes it worse. At the end she straightens it, and goes on.
      const tilt = u < 5.6 ? 0.055 * n : 0.33 * (1 - rise(u, 7.2, 0.7));
      sign.rotation.z = tilt + 0.03 * bump(beat, 0.72, 0.25) * (u < 5.5 ? 1 : 0);
      sign.position.y = -0.02 * n * (1 - rise(u, 7.2, 0.7));
      const top: Point = [-0.08 - 1.27 * Math.sin(tilt), sign.position.y + 1.27 * Math.cos(tilt), z0];
      const blow = grip('r', [top[0] - 0.04, top[1] + 0.06 + 0.4 * hit, top[2] - 0.27 - 0.1 * hit], [0.2, 0.25 + 0.75 * hit, 1 - 0.6 * hit], [0.5, 0.2, 0.6]);
      const hang = grip('r', [-0.3, 0.86, 0.12], [0, 0.35, 1], [0.1, -1, 0]);
      const wipe = grip('r', [-0.24, 1.5, 0.12], [0.3, 1, 0], [0.8, 0, 0.3]);
      h.right(moves(u, [[0, blow], [5.4, blow], [6, wipe], [6.9, hang], [9.2, hang], [9.8, blow]]));
      // The edge of the board, which moves.
      const edge = grip('l', [0.35 * Math.cos(tilt) - 0.08 - 1.08 * Math.sin(tilt), sign.position.y + 1.08 * Math.cos(tilt) + 0.35 * Math.sin(tilt), z0 - 0.02], [-Math.sin(tilt), Math.cos(tilt), 0], [-0.7, 0, 0.7]);
      const ta: Hold = [[0.52, 1.25, 0.32], [0.7, 0.2, 0.6], [0, 1, 0]];
      h.left(moves(u, [[0, edge], [7.9, edge], [8.3, ta], [9.3, ta], [9.9, edge]]));
      h.bow(0.1 - 0.12 * hit, 0, 0.35 * tilt);
      h.look(curve(u, [[8, 0], [8.4, 0.7], [9.2, 0.7], [9.7, 0]]), -0.05);
      h.stand(0.16, 0, 0.3);
      if (now(beat, dt / 0.9, 0.72) && u < 5.4) h.sound('on-wood', 0.42, 0.85 + 0.05 * n);
    };
  },

  /** Six parcels, two arms. */
  Mei: (h) => {
    const [card, string] = ['#c79a62', '#f4efe2'];
    const bound = (ink: string, at: Point, size: Point, cord: string): Shape[] => [box(ink, at, size), box(cord, at, [size[0] + 0.006, size[1] + 0.006, 0.022], { round: 0.002 }), box(cord, at, [0.022, size[1] + 0.006, size[2] + 0.006], { round: 0.002 })];
    const stack = [
      h.put([...bound(card, [0, 0.12, 0], [0.5, 0.24, 0.38], '#8a5a30'), ...bound('#d8262c', [0.03, 0.32, 0], [0.38, 0.16, 0.32], GOLD)], 'along'),
      h.put([...bound(card, [0, 0.1, 0], [0.42, 0.2, 0.34], string), rod('#141414', [0.12, 0.1, 0.17], [0.12, 0.1, 0.176], 0.032), rod('#141414', [0.02, 0.1, 0.17], [0.02, 0.1, 0.176], 0.032), ball(glow('#c8ff5a', 1.4), [0.13, 0.105, 0.178], 0.011), ball(glow('#c8ff5a', 1.4), [0.03, 0.105, 0.178], 0.011)], 'along'),
      h.put([...bound('#2f8fe0', [0.02, 0.07, 0], [0.36, 0.14, 0.3], string), ...bound(card, [-0.03, 0.22, 0], [0.26, 0.16, 0.26], '#8a5a30')], 'along'),
      // This one ticks.
      h.put([...bound('#3f8f5a', [0, 0.09, 0], [0.24, 0.18, 0.22], GOLD), rod('#f4f6f5', [0, 0.09, 0.11], [0, 0.09, 0.125], 0.06, { finish: GLOSS }), rod('#141414', [0, 0.09, 0.126], [0, 0.13, 0.126], 0.004), rod('#141414', [0, 0.09, 0.126], [0.026, 0.09, 0.126], 0.004), rod(string, [0, 0.18, 0], [0, 0.26, 0], 0.005), ball(glow('#ff8a1e', 6), [0, 0.27, 0], 0.012)], 'along')
    ];
    const tall = [0.4, 0.2, 0.3, 0.18];
    h.p.fist(0.1);
    h.heights.middle = 1;
    return (t, dt) => {
      const u = t % 9;
      const wild = 0.35 + 0.65 * bump(u, 3, 4);
      const lean = (0.8 * Math.sin(t * 2.3) + 0.35 * Math.sin(t * 3.9)) * wild;
      // She runs after it.
      const x = -0.22 * lean;
      h.body(x, -0.05 - 0.05 * wild, 0);
      const step = Math.sin(t * 9);
      h.foot('l', [0.15 + 0.4 * -x * 0.5, 0.05 + 0.07 * Math.max(0, step) * wild, 0.04], 0, 0.3);
      h.foot('r', [-0.15 + 0.4 * -x * 0.5, 0.05 + 0.07 * Math.max(0, -step) * wild, 0], 0, 0.3);
      let y = 0.945;
      stack.forEach((s, i) => {
        const k = lean * 0.055 * i;
        s.position.set(k * (1 + 0.35 * i), y + (i === 1 ? 0.022 * Math.abs(Math.sin(t * 11)) * (Math.sin(t * 1.3) > 0.5 ? 1 : 0) : 0), 0.34);
        s.rotation.z = -lean * 0.06 * (i + 0.6);
        y += tall[i];
      });
      h.hands([[0.17, 0.93, 0.29], [-0.12, 0.1, 1], [0, 1, 0]]);
      h.bow(-0.08, 0, 0.12 * lean);
      h.look(0.45 * Math.sin(t * 1.1), 0.1);
      if (now(t, dt, 0.5, 1)) h.sound('clock', 0.16, 1.2);
      if (now(u, dt, 4.5)) h.sound('on-wood', 0.12, 1.5);
    };
  },

  /** Every bullet has to be accounted for. In triplicate. */
  Signe: (h) => {
    const [wood, green, paper] = ['#6d4422', '#2f5f4a', '#fbf8ee'];
    const [y, z] = [0.76, 0.36];
    h.put([
      box('#8a5a30', [0, 0.48, -0.3], [0.46, 0.05, 0.44]),
      ...[0.19, -0.19].flatMap((x) => [rod('#8a5a30', [x, 0, -0.1], [x, 0.46, -0.12], 0.022), rod('#8a5a30', [x, 0, -0.52], [x, 1.1, -0.6], 0.022)]),
      box('#8a5a30', [0, 1.02, -0.59], [0.44, 0.13, 0.025]),
      box(wood, [0, y - 0.02, z], [1.15, 0.045, 0.62]),
      box(green, [0, y + 0.005, z], [0.96, 0.012, 0.5]),
      ...[0.52, -0.52].flatMap((x) => [0.27, -0.27].map((d) => rod(wood, [x, 0, z + d], [x, y - 0.03, z + d], 0.026))),
      box(wood, [0.36, 0.55, z], [0.34, 0.36, 0.56]),
      // The machine.
      box(green, [-0.06, y + 0.07, z + 0.06], [0.34, 0.12, 0.34], { round: 0.03, finish: SATIN }),
      box(green, [-0.06, y + 0.16, z + 0.16], [0.34, 0.12, 0.16], { round: 0.03, finish: SATIN }),
      ...Array.from({ length: 12 }, (_, i) => rod(i % 4 === 3 ? '#d8262c' : '#f4efe2', [-0.165 + (i % 4) * 0.07, y + 0.13, z - 0.06 + Math.floor(i / 4) * 0.055], [-0.165 + (i % 4) * 0.07, y + 0.15, z - 0.06 + Math.floor(i / 4) * 0.055], 0.021)),
      // What it has printed since this morning.
      strip([paper, paper, paper, '#f1c7c0'], [[-0.06, y + 0.2, z + 0.13], [-0.06, y + 0.4, z + 0.09], [-0.06, y + 0.44, z + 0.18], [-0.05, y + 0.12, z + 0.35], [-0.03, 0.4, z + 0.42], [0, 0.03, z + 0.55], [0.3, 0.02, z + 0.85], [0.72, 0.02, z + 0.6], [0.95, 0.02, z + 0.05], [0.8, 0.03, -0.35], [1.15, 0.02, -0.62], [0.9, 0.02, -1.0], [0.3, 0.02, -1.05], [-0.4, 0.02, -0.95], [-0.85, 0.02, -0.55]], 0.11, 0.004, 0.09),
      // What is left of the tax payers.
      pot('#141414', [0.4, y + 0.01, z + 0.1], [[0.04, 0], [0.045, 0.05], [0.02, 0.06], [0, 0.06]], { finish: GLOSS, sides: 12 }),
      rod('#fbf8ee', [0.4, y + 0.05, z + 0.1], [0.46, y + 0.28, z + 0.05], 0.004, { end: 0.018 }),
      ...[0, 1, 2, 3].map((i) => rod(GOLD, [0.28, y + 0.012 + i * 0.012, z - 0.08], [0.28, y + 0.022 + i * 0.012, z - 0.08], 0.03, { finish: METAL }))
    ]);
    const lever = h.put([rod('#c9ced3', [0, 0, 0], [0, 0.2, 0], 0.011, { finish: METAL }), ball('#d8262c', [0, 0.22, 0], 0.028, { finish: GLOSS })]);
    lever.position.set(-0.25, y + 0.1, z + 0.08);
    h.habit('sit');
    h.gun([0.62, 0.42, 0.24], [0, 1, 0.12], [-1, 0, 0]);
    h.heights.eye = 1.35;
    h.heights.middle = 0.95;
    h.p.fist(0.35);
    const slip: Hold = [[0.01, y + 0.33, z + 0.08], [-0.6, 0.35, 0.7], [-0.5, 0, -0.85]];
    const nose: Hold = [[0.04, 1.32, 0.12], [-0.3, 1, 0], [-0.4, 0, -1]];
    return (t, dt) => {
      const u = t % 9;
      const key = (n: number, x: number): Hold => {
        const k = Math.floor(t * 7 + n);
        const tap = Math.abs(Math.sin((t * 7 + n) * Math.PI));
        return [[x + (chance(k) - 0.5) * 0.08, y + 0.19 + 0.035 * tap, z - 0.06 + (chance(k + 9) - 0.5) * 0.08], [0, -0.35, 1], [0, -1, -0.35]];
      };
      const pull = bump(u, 4.3, 0.7);
      lever.rotation.x = -0.95 * pull;
      const a = lever.rotation.x;
      const grab = grip('r', [-0.25, y + 0.1 + 0.22 * Math.cos(a), z + 0.08 + 0.22 * Math.sin(a)], [0, Math.cos(a), Math.sin(a)], [0.5, 0, 0.85]);
      h.right(moves(u, [[0, key(0, -0.12)], [3.8, key(0, -0.12)], [4.2, grab], [5.1, grab], [5.6, nose], [8, nose], [8.6, key(0, -0.12)]].map(([at, v]) => (v === nose ? [at, [[-0.04, 1.32, 0.12], [0.3, 1, 0], [0.4, 0, -1]]] : [at, v]) as [number, Hold])));
      h.left(moves(u, [[0, key(0.5, 0.0)], [3.8, key(0.5, 0.0)], [4.4, slip], [8, slip], [8.6, key(0.5, 0.0)]]));
      const read = rise(u, 5.2, 0.4) * (1 - rise(u, 8, 0.4));
      const no = rise(u, 6.3, 0.2) * (1 - rise(u, 7.7, 0.3));
      h.bow(0.12 + 0.22 * read);
      h.look(0.4 * Math.sin(t * 9) * no, -0.32);
      if (u < 3.8 && now(t, dt, 0, 0.15)) h.sound('tick', 0.12, 1.5 + chance(Math.floor(t * 7)));
      if (now(u, dt, 4.65)) h.sound('coin', 0.25, 0.9);
    };
  },

  /** The cactus denies everything. */
  Ngozi: (h) => {
    const [wood, light, green] = ['#5c3218', '#8a5230', '#4f9a4a'];
    const z = 0.52;
    h.put([
      box(wood, [0, 0.47, z], [1.4, 0.94, 0.42], { round: 0.02 }),
      box(light, [0, 0.96, z], [1.52, 0.07, 0.52], { round: 0.02 }),
      box(light, [0, 0.05, z + 0.02], [1.5, 0.1, 0.5], { round: 0.02 }),
      ...[-0.45, 0, 0.45].map((x) => box(light, [x, 0.5, z + 0.215], [0.36, 0.62, 0.02])),
      // Scales. They always lean to her side.
      rod(GOLD, [0, 0.36, z + 0.24], [0, 0.66, z + 0.24], 0.012, { finish: METAL }),
      rod(GOLD, [-0.13, 0.67, z + 0.24], [0.13, 0.59, z + 0.24], 0.01, { finish: METAL }),
      ball(GOLD, [-0.13, 0.5, z + 0.24], 0.05, { size: [1, 0.4, 0.4], finish: METAL }),
      ball(GOLD, [0.13, 0.42, z + 0.24], 0.05, { size: [1, 0.4, 0.4], finish: METAL }),
      rod(GOLD, [-0.13, 0.67, z + 0.24], [-0.13, 0.5, z + 0.24], 0.004, { finish: METAL }),
      rod(GOLD, [0.13, 0.59, z + 0.24], [0.13, 0.42, z + 0.24], 0.004, { finish: METAL }),
      rod(light, [-0.32, 0.995, z], [-0.32, 1.025, z], 0.08),
      // The files.
      ...[0, 1, 2, 3].map((i) => box(['#e8d9a8', '#d9b98a', '#efe6cf', '#c9a86a'][i], [0.48, 1.01 + i * 0.03, z], [0.26, 0.028, 0.34], { turn: [0, (chance(i) - 0.5) * 0.4, 0] }))
    ]);
    // The accused, with a ball and a chain.
    const accused = h.put([
      rod('#7d4a26', [0, 0.42, 0], [0, 0.46, 0], 0.19, { sides: 18 }),
      ...[0, 1, 2].map((i) => rod('#7d4a26', [0.12 * Math.sin((i / 3) * TAU), 0.42, 0.12 * Math.cos((i / 3) * TAU)], [0.18 * Math.sin((i / 3) * TAU), 0, 0.18 * Math.cos((i / 3) * TAU)], 0.018)),
      pot('#c9693a', [0, 0.46, 0], [[0.1, 0], [0.135, 0.16], [0.145, 0.16], [0.145, 0.19], [0.12, 0.19], [0, 0.17]], { sides: 16 }),
      rod(green, [0, 0.62, 0], [0, 0.96, 0], 0.1, { sides: 10 }),
      ball(green, [0, 0.96, 0], 0.1),
      hose(green, [[0.08, 0.78, 0], [0.2, 0.78, 0], [0.22, 0.86, 0], [0.22, 0.96, 0]], 0.04),
      hose(green, [[-0.08, 0.72, 0], [-0.19, 0.72, 0], [-0.21, 0.79, 0], [-0.21, 0.86, 0]], 0.036),
      ...Array.from({ length: 14 }, (_, i) => rod('#f4efe2', [0.095 * Math.sin(i * 2.4), 0.66 + i * 0.022, 0.095 * Math.cos(i * 2.4)], [0.125 * Math.sin(i * 2.4), 0.67 + i * 0.022, 0.125 * Math.cos(i * 2.4)], 0.004, { end: 0.001, sides: 4 })),
      ball('#ffffff', [0.04, 0.92, -0.085], 0.034, { finish: GLOSS }),
      ball('#ffffff', [-0.04, 0.92, -0.085], 0.034, { finish: GLOSS }),
      ball('#141414', [0.036, 0.925, -0.113], 0.015, { finish: GLOSS }),
      ball('#141414', [-0.036, 0.925, -0.113], 0.015, { finish: GLOSS }),
      hose('#1f3a1c', [[-0.03, 0.83, -0.098], [0, 0.845, -0.103], [0.03, 0.83, -0.098]], 0.006),
      ball('#ff5a8a', [0.02, 1.065, 0], 0.032),
      ball('#2a2c30', [0.36, 0.09, -0.12], 0.09, { finish: SATIN }),
      ...[0, 1, 2, 3, 4].map((i) => ring('#8d929b', [0.27 - i * 0.035, 0.06 + i * 0.09, -0.11 + i * 0.01], 0.024, 0.006, { turn: [i % 2 ? 0 : 1.57, 0, 0.6], finish: METAL }))
    ]);
    accused.position.set(0, 0, 1.55);
    h.put([rod(light, [0, -0.06, 0], [0, 0.24, 0], 0.013), rod(wood, [0, 0.26, -0.075], [0, 0.26, 0.075], 0.043, { finish: SATIN }), ring(GOLD, [0, 0.26, -0.045], 0.044, 0.005, { turn: [Math.PI / 2, 0, 0], finish: METAL }), ring(GOLD, [0, 0.26, 0.045], 0.044, 0.005, { turn: [Math.PI / 2, 0, 0], finish: METAL })], 'r');
    h.p.fist(0.95);
    const rest = grip('r', [-0.32, 1.1, 0.27], [0, 0.35, 1], [0.1, -1, 0.3]);
    const up = grip('r', [-0.36, 1.62, 0.1], [0, 1, -0.35], [0.1, 0.2, 1]);
    const point: Hold = [[0.16, 1.3, 0.56], [-0.15, -0.12, 1], [-0.6, -0.8, 0]];
    const lean: Hold = [[0.3, 1.03, 0.36], [-0.4, 0, 0.9], [0, -1, 0]];
    const ear: Hold = [[0.15, 1.45, 0.02], [0, 1, 0.1], [0, 0, 1]];
    return (t, dt) => {
      const u = t % 11;
      const knock: [number, Hold][] = [0, 0.55, 1.1].flatMap((at): [number, Hold][] => [
        [at, up],
        [at + 0.18, rest],
        [at + 0.28, rest]
      ]);
      h.right(moves(u, [...knock, [6.9, rest], [7.4, up], [7.55, rest], [10.4, rest], [11, up]]));
      h.left(moves(u, [[0, lean], [1.8, lean], [2.2, point], [4.2, point], [4.7, ear], [6.6, ear], [7.1, point], [8.6, point], [9.2, lean]]));
      const accuse = rise(u, 2, 0.3) * (1 - rise(u, 4.3, 0.4));
      h.p.fist(0.95, 'l', (u > 2 && u < 4.4) || (u > 6.9 && u < 8.9) ? 0 : 0.95);
      const listen = rise(u, 4.6, 0.3) * (1 - rise(u, 6.7, 0.3));
      h.bow(0.08 + 0.2 * accuse + 0.2 * listen, 0, -0.1 * listen);
      h.look(-0.35 * listen, -0.05);
      // It shivers when the gavel comes down.
      const fear = [0.18, 0.73, 1.28, 7.55].reduce((n, at) => n + bump(u, at, 0.35), 0) + 0.25 * accuse;
      accused.position.x = 0.012 * Math.sin(t * 47) * fear;
      accused.rotation.z = 0.05 * Math.sin(t * 39) * fear;
      for (const at of [0.18, 0.73, 1.28, 7.55]) if (now(u, dt, at)) h.sound('on-wood', 0.5, 0.7);
      if (now(u, dt, 2.2)) h.p.talk(1.9);
      h.stand(0.15, -0.02, 0.25);
    };
  },

  /** Chapter one. Again. */
  Emil: (h) => {
    const [mint, dark, paper] = ['#3f9a8f', '#22252a', '#fbf8ee'];
    const [y, z] = [0.66, 0.38];
    h.put([
      ...books(0, -0.31, 6, 3, 0.42),
      ...books(0, z, 9, 11, 0.46),
      ...books(-0.62, 0.3, 4, 23),
      box(mint, [0, y + 0.035, z + 0.02], [0.36, 0.06, 0.32], { round: 0.02, finish: SATIN }),
      box(mint, [0, y + 0.09, z + 0.1], [0.36, 0.08, 0.15], { round: 0.03, finish: SATIN }),
      ...Array.from({ length: 21 }, (_, i) => rod('#f4efe2', [-0.126 + (i % 7) * 0.042, y + 0.062 + Math.floor(i / 7) * 0.012, z - 0.105 + Math.floor(i / 7) * 0.04], [-0.126 + (i % 7) * 0.042, y + 0.078 + Math.floor(i / 7) * 0.012, z - 0.105 + Math.floor(i / 7) * 0.04], 0.015, { sides: 8 })),
      // What was not good enough.
      ...Array.from({ length: 11 }, (_, i) => lump(paper, [0.75 * Math.sin(i * 1.9) * (0.7 + 0.5 * chance(i)), 0.045, -0.75 + 0.42 * Math.cos(i * 1.9) - 0.15 * chance(i + 3)], 0.07, i, { rough: 0.42 })),
      // It gets cold every time.
      pot('#b3202c', [0.4, 0, 0.35], [[0.036, 0], [0.04, 0.09], [0.034, 0.09], [0, 0.075]], { finish: GLOSS })
    ]);
    const roller = h.put([rod(dark, [-0.23, 0, 0], [0.23, 0, 0], 0.03), rod('#c9ced3', [-0.25, 0, 0], [-0.23, 0, 0], 0.036, { finish: METAL }), rod('#c9ced3', [0.23, 0, 0], [0.25, 0, 0], 0.036, { finish: METAL }), rod('#c9ced3', [0.24, 0, 0], [0.27, 0.05, -0.07], 0.007, { finish: METAL })]);
    const sheetOf = h.put([sheet(paper, (u, v) => [(0.5 - u) * 0.22, 0.02 + v * 0.27, 0.03 + 0.05 * v * v], 1, 4, { thick: 0.003 }), ...[0, 1, 2, 3].map((i) => box(dark, [0.02 * chance(i), 0.24 - i * 0.045, 0.027 - 0.001 * i + 0.05 * ((0.22 - i * 0.045) / 0.27) ** 2], [0.15 - 0.04 * chance(i + 2), 0.007, 0.003], { round: 0.001 }))]);
    const crumb = h.put([lump(paper, [0, 0, 0], 0.07, 3, { rough: 0.42 })]);
    h.habit('sit');
    h.heights.eye = 1.25;
    h.heights.middle = 0.85;
    h.p.fist(0.3);
    h.gun([0.5, 0.4, -0.32], [0.12, 1, 0], [0, 0, 1]);
    return (t, dt) => {
      const u = t % 10;
      const typing = u < 5.2;
      // Three lines, each ending with a bell.
      const line = typing ? (u % 1.73) / 1.73 : 0;
      const run = clamp(line / 0.82);
      const back = clamp((line - 0.86) / 0.12);
      roller.position.set(0.1 - 0.2 * run + 0.2 * back, y + 0.155, z + 0.1);
      const torn = u > 6.1;
      sheetOf.visible = !torn || u > 9.5;
      const key = (n: number, x: number): Hold => {
        const k = Math.floor(t * 8 + n);
        const tap = Math.abs(Math.sin((t * 8 + n) * Math.PI));
        return [[x + (chance(k) - 0.5) * 0.07, y + 0.135 + 0.045 * tap, z - 0.1 + (chance(k + 5) - 0.5) * 0.05], [0, -0.35, 1], [0, -1, -0.35]];
      };
      const [l, r] = [key(0, 0.08), key(0.5, -0.08)];
      const ret: Hold = [[roller.position.x + 0.29, y + 0.23, z + 0.04], [-0.3, -0.2, 0.9], [-1, 0, 0]];
      const grab: Hold = [[0.08, y + 0.4, z + 0.06], [-0.3, -0.1, 0.95], [-0.9, 0, -0.3]];
      const pulled: Hold = [[0.1, 1.2, 0.32], [-0.4, 0.3, 0.8], [-0.8, 0, -0.5]];
      const squash: Hold = [[0.05, 1.1, 0.24], [-0.6, 0.2, 0.7], [-0.8, 0, -0.5]];
      const press: Hold = [[-0.05, 1.1, 0.24], [0.6, 0.2, 0.7], [0.8, 0, -0.5]];
      const wind: Hold = [[-0.24, 1.32, 0.12], [0.1, 1, 0.1], [0.3, 0, 1]];
      const thrown: Hold = [[-0.2, 1.5, -0.28], [0, 0.5, -1], [0, -1, -0.4]];
      const think: Hold = [[-0.05, 1.08, 0.08], [0.6, 0.8, 0], [0.4, 0, -1]];
      const left = moves(u, [[0, line > 0.84 && typing ? ret : l], [5.2, l], [5.6, grab], [5.85, grab], [6.1, pulled], [6.4, squash], [7.1, squash], [7.5, l], [9.6, l]]);
      h.left(left);
      // Out of the machine it comes, along with the hand.
      if (u > 5.85 && !torn) sheetOf.position.set(left[0][0] + 0.02, left[0][1] - 0.185, left[0][2] + 0.03);
      else sheetOf.position.set(roller.position.x, y + 0.155 + 0.02 * Math.floor(Math.min(u, 5.8) / 1.73) * (u < 9 ? 1 : 0), z + 0.09);
      h.right(moves(u, [[0, r], [5.6, r], [6.2, press], [7.1, press], [7.4, wind], [7.6, thrown], [8, thrown], [8.5, think], [9.4, think], [9.9, r]]));
      crumb.visible = u > 6.15 && u < 9;
      if (u < 7.58) {
        const m = 0.02 * Math.sin(t * 40);
        const at = u < 7.1 ? [0, 1.1 + m, 0.26] : [-0.24 * rise(u, 7.1, 0.3), 1.1 + 0.26 * rise(u, 7.1, 0.3), 0.26 - 0.12 * rise(u, 7.1, 0.3)];
        crumb.position.set(at[0], at[1], at[2]);
        crumb.scale.set(1 + 14 * m, 1.6 - rise(u, 6.2, 0.8) * 0.6 - 14 * m, 1);
      } else {
        const f = u - 7.58;
        crumb.position.set(-0.22 - 0.25 * f, Math.max(0.05, 1.5 + 1.9 * f - 5.5 * f * f), -0.3 - 1.5 * Math.min(f, 0.72));
        crumb.rotation.x = -f * 9;
      }
      h.bow(0.14 + 0.05 * Math.sin(t * 8) * (typing ? 1 : 0), 0, 0);
      h.look(0, -0.28 + 0.5 * rise(u, 8.4, 0.4) * (1 - rise(u, 9.5, 0.3)));
      if (typing && line < 0.82 && now(t, dt, 0, 0.125)) h.sound('on-keys', 0.13, 0.9 + 0.3 * chance(Math.floor(t * 8)));
      if (typing && now(line, dt / 1.73, 0.83)) h.sound('tink', 0.22, 1.3);
      if (now(u, dt, 5.95)) h.sound('on-paper', 0.4, 0.9);
      if (now(u, dt, 6.5)) h.sound('on-paper', 0.3, 1.4);
    };
  },

  /** Real gold. Nearly. */
  Baptiste: (h) => {
    const [leather, silk] = ['#7a3f1c', '#5a1f3c'];
    const watch = (ink: string, band: string): Shape[] => [
      box(band, [0, 0.062, 0], [0.032, 0.08, 0.008], { round: 0.003 }),
      box(band, [0, -0.062, 0], [0.032, 0.08, 0.008], { round: 0.003 }),
      rod(ink, [0, 0, -0.008], [0, 0, 0.01], 0.036, { finish: METAL, sides: 14 }),
      rod('#fbf8ee', [0, 0, 0.01], [0, 0, 0.012], 0.028, { sides: 14 }),
      rod('#141414', [0, 0, 0.014], [0, 0.02, 0.014], 0.0025, { sides: 4 }),
      rod('#141414', [0, 0, 0.014], [0.014, 0.004, 0.014], 0.0025, { sides: 4 })
    ];
    const [y, z] = [0.6, 0.6];
    const inks = [GOLD, '#d9dcdf', '#e8c04a', '#c98a5a'];
    // The goods look at the customer.
    const lid = (s: Shape): Shape => again(s, [0, y + 0.03, z - 0.25], [-0.2, 0, 0]);
    h.put([
      ...[0.34, -0.34].flatMap((x) => [rod('#8a5a30', [x, 0, z - 0.26], [x, y - 0.02, z + 0.2], 0.018), rod('#8a5a30', [x, 0, z + 0.26], [x, y - 0.02, z - 0.2], 0.018)]),
      rod('#8a5a30', [-0.34, y / 2, z], [0.34, y / 2, z], 0.014),
      box(leather, [0, y + 0.02, z], [0.86, 0.05, 0.52], { round: 0.03 }),
      ...[0.42, -0.42].map((x) => box(leather, [x, y + 0.06, z], [0.03, 0.12, 0.52])),
      box(leather, [0, y + 0.06, z + 0.25], [0.86, 0.12, 0.03]),
      box(silk, [0, y + 0.055, z], [0.8, 0.02, 0.46]),
      lid(box(leather, [0, 0.27, -0.03], [0.86, 0.54, 0.06], { round: 0.03 })),
      lid(box(silk, [0, 0.27, 0.004], [0.8, 0.48, 0.02])),
      ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => watch(inks[i % 4], i % 3 ? '#3a2418' : '#141414').map((g) => lid(again(g, [-0.29 + (i % 4) * 0.19, 0.38 - Math.floor(i / 4) * 0.2, 0.02], [0, 0, 0])))),
      ...[0, 1, 2, 3, 4].flatMap((i) => watch(inks[(i + 1) % 4], i % 2 ? '#3a2418' : '#141414').map((g) => again(g, [-0.3 + i * 0.15, y + 0.075, z + 0.06 * (i % 2)], [-Math.PI / 2 + 0.25, 0, 0.25 * (i - 2)]))),
      ...[0.36, -0.36].map((x) => ball(GOLD, [x, y + 0.06, z + 0.27], 0.016, { finish: METAL })),
      box('#fbf6ea', [0, y - 0.13, z + 0.25], [0.6, 0.2, 0.012], { turn: [-0.1, 0, 0] }),
      letters('#b3202c', 'NEW! NOT HOT', [0, y - 0.13, z + 0.26], 0.062, { turn: [-0.1, 0, 0], thick: 0.2 })
    ]);
    // One size fits nobody.
    const prize = h.put([...watch(GOLD, GOLD).map((g) => again(g, [0.01, 0.07, 0.075], [-0.25, 0, 0], 1.75)), ball(glow('#fff6d0', 5), [0.05, 0.115, 0.1], 0.007)], 'r');
    const cloth = h.put([sheet('#ff7eb0', (u, v) => [-0.02, (0.5 - u) * 0.14, 0.02 + v * 0.13 + 0.012 * Math.sin(u * 9)], 4, 4, { thick: 0.005 })], 'l');
    h.p.fist(0.85, 'r', 0.5);
    h.p.fist(0.2, 'l');
    const show: Hold = [[-0.3, 1.5, 0.5], [0.15, 0.55, 0.85], [0.95, 0, -0.2]];
    const near: Hold = [[-0.08, 1.32, 0.3], [0.45, 0.45, 0.75], [0.8, -0.2, -0.5]];
    const ear: Hold = [[-0.15, 1.69, 0.08], [0.2, 0.9, 0.3], [0.9, 0, 0.3]];
    const wide: Hold = [[0.55, 1.25, 0.38], [0.6, 0.1, 0.8], [0, 1, 0]];
    return (t, dt) => {
      const u = t % 10;
      const rub: Hold = [[0.05 + 0.03 * Math.sin(t * 15), 1.36 + 0.02 * Math.cos(t * 15), 0.34], [-0.55, 0.3, 0.6], [-0.7, 0, -0.5]];
      h.right(moves(u, [[0, show], [2.8, show], [3.3, near], [5.8, near], [6.3, ear], [7.6, ear], [8.2, show]]));
      h.left(moves(u, [[0, wide], [2.8, wide], [3.4, rub], [5.8, rub], [6.4, wide]]));
      cloth.visible = u > 3 && u < 6.2;
      // It has stopped. A shake helps.
      const shake = rise(u, 7, 0.15) * (1 - rise(u, 7.6, 0.2));
      prize.rotation.z = 0.25 * Math.sin(t * 24) * shake;
      h.bow(0.05 + 0.12 * rise(u, 3, 0.4) * (1 - rise(u, 5.9, 0.4)), curve(u, [[0, 0.25], [1.4, -0.25], [2.8, 0]]), 0.12 * rise(u, 6.2, 0.3) * (1 - rise(u, 7.7, 0.3)));
      h.look(curve(u, [[0, 0.3], [1.4, -0.3], [2.9, -0.05], [5.9, -0.05], [6.4, -0.3], [7.6, -0.3], [8.3, 0.3]]), -0.2 * rise(u, 3, 0.4) * (1 - rise(u, 5.9, 0.4)));
      if (now(u, dt, 0.2) || now(u, dt, 8.3)) h.p.talk(2.2);
      if (now(t, dt, 0.3, 1)) h.sound('clock', 0.1, 1.5);
      h.stand(0.15, 0, 0.3);
    };
  },

  /** The only shop for ice in a valley full of snow. */
  Ulf: (h) => {
    const [wood, dark, ice] = ['#a5703c', '#7d5028', '#bfe9fb'];
    const z = 0.6;
    h.put([
      box(wood, [0, 0.42, z], [1.5, 0.84, 0.44]),
      ...[-0.6, -0.36, -0.12, 0.12, 0.36, 0.6].map((x) => box(dark, [x, 0.42, z + 0.222], [0.012, 0.82, 0.008], { round: 0.002 })),
      box(dark, [0, 0.87, z], [1.62, 0.06, 0.56]),
      box('#f4fbff', [-0.1, 0.45, z + 0.24], [0.78, 0.42, 0.02]),
      letters(glow('#2fb4ee', 1.3), 'ICE', [-0.1, 0.45, z + 0.258], 0.3, { thick: 0.2 }),
      // Today: ice.
      box(ice, [0.38, 1.06, z], [0.44, 0.32, 0.36], { round: 0.03, finish: GLOSS }),
      box('#e9f8ff', [0.36, 1.1, z + 0.02], [0.34, 0.2, 0.26], { round: 0.05, finish: GLOSS }),
      box(ice, [-0.02, 0.96, z + 0.05], [0.14, 0.12, 0.13], { finish: GLOSS, turn: [0, 0.4, 0] }),
      box(ice, [0.03, 0.95, z - 0.12], [0.11, 0.1, 0.11], { finish: GLOSS, turn: [0, 1, 0] }),
      ball('#ff7a3c', [0.35, 1.08, z + 0.12], 0.05, { size: [1.6, 0.8, 0.5] }),
      rod('#ff7a3c', [0.29, 1.08, z + 0.12], [0.22, 1.08, z + 0.12], 0.012, { end: 0.045 }),
      ball('#141414', [0.4, 1.095, z + 0.146], 0.008),
      // Sales of the week.
      box('#efe6cf', [-0.72, 1.2, z + 0.1], [0.3, 0.4, 0.014]),
      hose('#d8262c', [[-0.84, 1.32, z + 0.111], [-0.76, 1.24, z + 0.111], [-0.7, 1.22, z + 0.111], [-0.6, 1.06, z + 0.111]], 0.01),
      rod(dark, [-0.72, 0.9, z + 0.09], [-0.72, 1.36, z + 0.09], 0.012),
      ...[0.76, -0.76].map((x) => rod(dark, [x, 0.88, z - 0.2], [x, 2.05, z - 0.2], 0.022)),
      sheet((i) => (i % 2 ? '#2fb4ee' : '#f4fbff'), (u, v) => [(0.5 - u) * 1.7, 2.12 - 0.3 * v * v - 0.05 * v - (v > 0.95 ? 0.04 * Math.abs(Math.sin(u * 5 * Math.PI)) : 0), z - 0.22 + v * 0.78], 10, 5, { thick: 0.014 })
    ]);
    h.put([pot(GOLD, [0, -0.2, 0], [[0.085, 0], [0.07, 0.03], [0.05, 0.1], [0.02, 0.13], [0, 0.13]], { finish: METAL }), rod(dark, [0, -0.07, 0], [0, 0.06, 0], 0.017), ball('#8d929b', [0, -0.2, 0], 0.022, { finish: METAL })], 'r');
    h.p.fist(0.9, 'r');
    h.p.fist(0.2, 'l');
    const call: Hold = [[0.13, 1.6, 0.2], [-0.35, 0.75, 0.5], [-0.6, 0, -0.8]];
    const table: Hold = [[0.12, 0.94, 0.42], [-0.6, 0, 0.8], [0, -1, 0]];
    const chin: Hold = [[0.05, 1.37, 0.36], [-0.3, 1, 0], [0, 0, -1]];
    return (t, dt) => {
      const u = t % 11;
      const ringing = u < 2.4 || (u > 4.6 && u < 5.6);
      const swing = ringing ? Math.sin(t * 17) : 0;
      const bell = grip('r', [-0.42, 1.62 + 0.03 * swing, 0.24], [0.55 * swing, 1, 0.1], [0.4, 0.1, 0.9]);
      const rest = grip('r', [-0.3, 1.12, 0.4], [0, 1, 0], [0.4, 0, 0.9]);
      h.right(moves(u, [[0, bell], [2.4, bell], [3, rest], [4.3, rest], [4.7, bell], [5.6, bell], [6.4, rest], [10.3, rest], [10.9, bell]]));
      h.left(moves(u, [[0, call], [2.6, call], [3.2, table], [6.4, table], [7, chin], [10, chin], [10.8, call]]));
      const sad = rise(u, 6.4, 0.9) * (1 - rise(u, 10, 0.6));
      h.body(0, -0.06 * sad, 0);
      h.bow(0.05 + 0.26 * sad, 0, 0.1 * sad);
      h.look(curve(u, [[2.6, 0], [3, 0.9], [3.7, 0.9], [4, -0.9], [4.6, -0.9], [5, 0]]), -0.12 * sad);
      if (ringing && now(t, dt, 0, 0.37)) h.sound('bell', 0.16, 1.5);
      if (now(u, dt, 0.4)) h.p.talk(1.8);
      if (now(u, dt, 7)) h.sound('hiss', 0.1, 0.6);
      h.stand(0.17, 0, 0.3);
    };
  },

  /** Two of them can stand still. One is a disgrace. */
  Imani: (h) => {
    const [red, blue, skin, white] = ['#d8262c', '#2f62c4', '#f0b48c', '#fbf8f2'];
    const gnome = (hat: string, coat: string): Shape[] => [
      rod(coat, [0, 0.06, 0], [0, 0.24, 0], 0.11, { end: 0.085, sides: 14 }),
      box('#3a2418', [0.045, 0.03, 0.02], [0.075, 0.06, 0.13], { round: 0.025 }),
      box('#3a2418', [-0.045, 0.03, 0.02], [0.075, 0.06, 0.13], { round: 0.025 }),
      ring('#141414', [0, 0.13, 0], 0.1, 0.014),
      box(GOLD, [0, 0.13, 0.105], [0.04, 0.03, 0.012], { finish: METAL }),
      ball(skin, [0, 0.3, 0], 0.082),
      ball(white, [0, 0.25, 0.05], 0.072, { size: [1, 1.35, 0.7] }),
      ball(skin, [0, 0.305, 0.088], 0.022),
      ball('#141414', [0.03, 0.33, 0.07], 0.011, { finish: GLOSS }),
      ball('#141414', [-0.03, 0.33, 0.07], 0.011, { finish: GLOSS }),
      rod(hat, [0, 0.345, 0], [0, 0.56, -0.02], 0.09, { end: 0.004, sides: 14 }),
      rod(coat, [0.09, 0.22, 0], [0.115, 0.11, 0.03], 0.026),
      rod(coat, [-0.09, 0.22, 0], [-0.115, 0.11, 0.03], 0.026)
    ];
    const men = [h.put(gnome(red, blue)), h.put(gnome(red, '#3f8f5a')), h.put(gnome(red, '#d9702c'))];
    const z = 1.3;
    const yaw = [Math.PI, Math.PI, Math.PI];
    h.put([rod('#7a4a24', [0, -0.12, 0], [0, 0.5, 0], 0.012), ball(GOLD, [0, 0.51, 0], 0.02, { finish: METAL }), rod(GOLD, [0, -0.13, 0], [0, -0.1, 0], 0.016, { finish: METAL })], 'l');
    h.p.fist(0.95, 'l');
    h.p.fist(0.15, 'r');
    const salute: Hold = [[-0.13, 1.76, 0.13], [0.75, 0.5, 0.05], [0.1, -0.5, 0.85]];
    const side: Hold = [[-0.3, 0.88, 0.02], [0, -1, 0.05], [1, 0, 0]];
    const command: Hold = [[-0.46, 1.98, 0.2], [-0.15, 1, 0.1], [0.4, 0, 1]];
    const slap: Hold = [[-0.02, 1.69, 0.21], [0.5, 0.85, 0], [0, 0, -1]];
    return (t, dt) => {
      const u = t % 11;
      h.right(moves(u, [[0, salute], [1.7, salute], [2, side], [2.7, side], [3, command], [3.5, side], [3.9, side], [4.2, command], [4.6, command], [5.3, side], [6.1, side], [6.5, slap], [8.3, slap], [8.9, side], [10.3, side], [10.7, salute]]));
      const under = grip('l', [0.3, 1.13, 0.06], [-0.05, 0.05, 1], [-0.7, -0.6, 0]);
      const shake = u > 8.6 && u < 10.2 ? 1 : 0;
      const point = grip('l', [0.24, 1.32, 0.42], [-0.18, 0.1 + 0.15 * Math.sin(t * 13), 1], [-0.7, -0.6, 0]);
      h.left(moves(u, [[0, under], [8.4, under], [8.8, point], [10.2, point], [10.8, under]]));
      men.forEach((m, i) => {
        // Jump! And jump! The left one is not a morning person.
        const late = i === 0 ? 0.34 : 0;
        const y = 0.2 * bump(u, 3.05, 0.32) * (i ? 1 : 0) + 0.2 * bump(u, 4.25 + late, 0.32);
        const down = i === 0 ? rise(u, 4.85, 0.35) * (1 - rise(u, 9.9, 0.25)) : 0;
        m.position.set((1 - i) * 0.44, y + 0.09 * down + 0.16 * (i ? 0 : bump(u, 9.9, 0.3)), z);
        m.rotation.set(0, yaw[i], 1.5 * down + 0.06 * Math.sin(t * 40) * (i ? shake : 0));
      });
      h.bow(-0.04 + 0.16 * rise(u, 6.3, 0.3) * (1 - rise(u, 8.4, 0.4)) + 0.14 * shake, 0, 0);
      h.look(0.3 * rise(u, 5, 0.3) * (1 - rise(u, 6.3, 0.2)) + 0.35 * Math.sin(t * 9) * rise(u, 6.6, 0.2) * (1 - rise(u, 8, 0.3)) + 0.3 * shake, -0.22);
      h.stand(0.13 + 0.05 * shake, 0, 0.3);
      if (now(u, dt, 3) || now(u, dt, 4.2)) h.sound('peep', 0.4);
      if (now(u, dt, 3.35) || now(u, dt, 4.55) || now(u, dt, 4.9)) h.sound('on-china', 0.2, 0.9);
      if (now(u, dt, 0.2) || now(u, dt, 8.7)) h.p.talk(1.6);
    };
  }
};
