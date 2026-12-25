import { again, ball, box, CHROME, cutout, GLOSS, glow, hose, Ink, join, letters, lump, METAL, Point, ring, rod, SATIN, Shape, sheet } from '../things';
import { bump, chance, clamp, curve, grip, Hold, Idea, mix, moves, now, rise } from './hobby';

const TAU = Math.PI * 2;
const GOLD = '#e0a92e';

/** A star with five points, one metre from tip to tip. */
export const star = (ink: Ink, at: Point, size: number, turn: Point = [0, 0, 0]): Shape =>
  cutout(
    ink,
    at,
    Array.from({ length: 10 }, (_, i): [number, number] => {
      const r = (i % 2 ? 0.21 : 0.5) * size;
      return [r * Math.sin((i / 10) * TAU), r * Math.cos((i / 10) * TAU)];
    }),
    0.12 * size,
    { turn }
  );

/** Those who play. */
export const PLAY: Record<string, Idea> = {
  /** A horse on a stick, and a lasso. */
  Joss: (h) => {
    const brown = '#7b4a26';
    h.put(
      [
        rod('#c99a5b', [0, 0.66, -0.62], [0, 1.24, 0.46], 0.019),
        ring('#e0442c', [0.05, 0.6, -0.66], 0.075, 0.018, { turn: [0, 0, Math.PI / 2] }),
        ring('#e0442c', [-0.05, 0.6, -0.66], 0.075, 0.018, { turn: [0, 0, Math.PI / 2] }),
        rod(brown, [0, 1.16, 0.4], [0, 1.47, 0.6], 0.085, { end: 0.07 }),
        ball(brown, [0, 1.52, 0.72], 0.1, { size: [0.8, 0.9, 1.75], turn: [0.45, 0, 0] }),
        ball('#c58f5e', [0, 1.45, 0.86], 0.072, { size: [0.95, 0.9, 1] }),
        rod(brown, [0.045, 1.6, 0.6], [0.07, 1.73, 0.57], 0.032, { end: 0.004 }),
        rod(brown, [-0.045, 1.6, 0.6], [-0.07, 1.73, 0.57], 0.032, { end: 0.004 }),
        ...[0, 1, 2, 3, 4].map((i) => ball('#f2b632', [0, 1.62 - i * 0.085, 0.555 - i * 0.045], 0.055, { size: [0.5, 1, 0.9] })),
        ball('#ffffff', [0.066, 1.56, 0.735], 0.032, { finish: GLOSS }),
        ball('#ffffff', [-0.066, 1.56, 0.735], 0.032, { finish: GLOSS }),
        ball('#141414', [0.088, 1.565, 0.752], 0.017, { finish: GLOSS }),
        ball('#141414', [-0.088, 1.565, 0.752], 0.017, { finish: GLOSS }),
        ring('#d8262c', [0, 1.475, 0.82], 0.082, 0.009, { turn: [1.05, 0, 0] })
      ],
      'along'
    );
    const rope = '#e8cf9a';
    const lasso = h.put([ring(rope, [0.3, 0.42, 0], 0.42, 0.014, { turn: [0, 0, 0.28] }), hose(rope, [[0, 0, 0], [0.02, 0.14, 0], [-0.04, 0.25, 0], [-0.1, 0.31, 0]], 0.012)], 'along');
    h.speed = 2.6;
    return (t, dt) => {
      const a = t * 2.3;
      const r = 1.05;
      const leap = t * 8.2;
      h.body(-r * Math.cos(a), 0.13 * Math.abs(Math.sin(leap)), r * Math.sin(a), a, 0.09 * Math.cos(leap * 2), -0.1);
      h.grasp('l', [0.02, 1.13, 0.27], [0, 0.48, 0.88], [0, -0.88, 0.48]);
      const s = t * 8;
      const hand = [-0.3 + 0.07 * Math.cos(s), 2.02, 0.12 + 0.07 * Math.sin(s)] as const;
      h.right([hand, [0.2, 1, 0], [1, 0, 0.3]]);
      lasso.position.set(hand[0], hand[1] + 0.03, hand[2]);
      lasso.rotation.y = -s;
      h.look(0.1, 0.12);
      if (now(t, dt, 0, 0.38)) h.sound('on-wood', 0.12, 1.7);
    };
  },

  /** Swims where there is no water. */
  Ludo: (h) => {
    const yellow = '#ffd21f';
    const duck = join(
      ball(yellow, [0, 0.46, 0.47], 0.13, { finish: GLOSS }),
      rod(yellow, [0, 0.2, 0.42], [0, 0.42, 0.46], 0.09, { finish: GLOSS }),
      ball('#ff7a1c', [0, 0.45, 0.61], 0.06, { size: [1.1, 0.45, 1.3], finish: GLOSS }),
      ball('#141414', [0.075, 0.51, 0.565], 0.02, { finish: GLOSS }),
      ball('#141414', [-0.075, 0.51, 0.565], 0.02, { finish: GLOSS })
    );
    h.put([
      ...[0, 1, 2, 3, 4, 5, 6].map((i) => box(i % 2 ? '#ffffff' : '#ef4f7a', [0, 0.012, -0.96 + i * 0.32], [0.96, 0.022, 0.32])),
      ring(yellow, [0, 0.16, 0], 0.32, 0.15, { finish: GLOSS }),
      // It looks to the side, so that both of them can see something.
      again(duck, [0, 0, 0], [0, 1.75, 0])
    ]);
    h.heights.eye = 0.7;
    h.heights.middle = 0.5;
    return (t, dt) => {
      const a = t * 3.6;
      h.body(0, 0.47 + 0.02 * Math.sin(a * 2), -1.06, 0, Math.PI / 2, 0.16 * Math.sin(a));
      for (const side of ['l', 'r'] as const) {
        const f = a + (side === 'l' ? 0 : Math.PI);
        const x = side === 'l' ? 0.3 : -0.3;
        const c = Math.cos(f);
        const s = Math.sin(f);
        h[side === 'l' ? 'left' : 'right']([[x, 1.48 + 0.46 * c, 0.44 * s], [0, c, s], [0, -s, c]]);
        h.foot(side, [x * 0.38, 0.05, 0.17 * Math.sin(t * 11 + (side === 'l' ? 0 : Math.PI))], 1.15, 0);
      }
      h.bow(-0.34);
      h.look(0, 1.2);
      if (now(a, dt * 3.6, 0, Math.PI)) h.sound('gale-squeak', 0.18, 1.3);
    };
  },

  /** Eight, nine, ... seven? */
  Tove: (h) => {
    const discs = (s: number): Shape[] => [
      rod('#d8262c', [s * 0.66, 0, 0], [s * 0.72, 0, 0], 0.225, { sides: 26, finish: SATIN }),
      rod('#ffd21f', [s * 0.725, 0, 0], [s * 0.77, 0, 0], 0.18, { sides: 24, finish: SATIN }),
      rod('#2f8fe0', [s * 0.775, 0, 0], [s * 0.81, 0, 0], 0.13, { sides: 20, finish: SATIN }),
      rod('#8d929b', [s * 0.62, 0, 0], [s * 0.95, 0, 0], 0.026, { finish: METAL }),
      ring('#f4efe2', [s * 0.721, 0, 0], 0.16, 0.006, { turn: [0, 0, Math.PI / 2] })
    ];
    const bar = h.put([rod('#d5dadf', [-0.95, 0, 0], [0.95, 0, 0], 0.014, { finish: CHROME }), ...discs(1), ...discs(-1)], 'along');
    h.put([
      // What has been counted so far.
      box('#7d5028', [0.95, 0.78, 0.55], [0.66, 0.5, 0.03], { turn: [-0.15, -0.35, 0] }),
      box('#22352c', [0.946, 0.781, 0.565], [0.6, 0.44, 0.02], { turn: [-0.15, -0.35, 0] }),
      letters('#f4f6f5', '7 8 8', [0.94, 0.88, 0.565], 0.14, { turn: [-0.15, -0.35, 0], thick: 0.14 }),
      letters('#ffd52e', '8 9 7?', [0.94, 0.69, 0.592], 0.14, { turn: [-0.15, -0.35, 0], thick: 0.14 }),
      rod('#7d5028', [0.72, 0, 0.62], [0.74, 1.0, 0.44], 0.018),
      rod('#7d5028', [1.2, 0, 0.8], [1.18, 1.0, 0.62], 0.018),
      rod('#7d5028', [1.02, 0, 0.1], [0.98, 0.98, 0.52], 0.018),
      // For the other hand.
      ball('#2a2c30', [-0.75, 0.13, 0.35], 0.13, { finish: SATIN }),
      ring('#2a2c30', [-0.75, 0.29, 0.35], 0.07, 0.02, { turn: [Math.PI / 2, 0.5, 0], finish: SATIN })
    ]);
    h.p.fist(0.95);
    const low = (s: 'l' | 'r', x: number): Hold => grip(s, [s === 'l' ? x : -x, 1.47, 0.17], [s === 'l' ? -1 : 1, 0, 0], [0, 1, -0.1]);
    const high = (s: 'l' | 'r', x: number): Hold => grip(s, [s === 'l' ? x : -x, 1.91, 0.05], [s === 'l' ? -1 : 1, 0, 0], [0, 0.35, -0.9]);
    const count: Hold = [[0.14, 1.5, 0.36], [-0.25, 1, 0.1], [0, 0, -1]];
    return (t, dt) => {
      const u = t % 11;
      const rep = (u % 1.35) / 1.35;
      const k = u < 5.4 ? curve(rep, [[0, 0], [0.35, 1], [0.6, 1], [1, 0]]) : curve(u, [[5.4, 0], [6, 1], [9.6, 1], [10.6, 0]]);
      // Where was I?
      const one = rise(u, 6.1, 0.4) * (1 - rise(u, 9, 0.4));
      const y = mix(1.47, 1.91, k);
      const wob = one * 0.09 * Math.sin(t * 2.7);
      bar.position.set(wob * 0.3, y, mix(0.17, 0.05, k));
      bar.rotation.set(0, wob * 0.8, wob);
      const both = (s: 'l' | 'r', x: number): Hold => {
        const [a, b] = [low(s, x), high(s, x)];
        return moves(k, [[0, a], [1, b]]);
      };
      h.right(both('r', mix(0.4, 0.04, one)));
      h.left(moves(one, [[0, both('l', 0.4)], [1, count]]));
      h.p.fist(0.95, 'l', one > 0.5 ? (Math.floor(u * 2.2) % 3 ? 0 : 0.95) : 0.95, one > 0.5 ? (Math.floor(u * 2.2) % 3 > 1 ? 0 : 0.95) : 0.95);
      h.body(0, -0.05 * bump(rep, 0.85, 0.3) * (u < 5.4 ? 1 : 0), 0);
      h.stand(0.24, 0, 0.35);
      h.bow(-0.06 * k, 0, 0.05 * one);
      h.look(0.12 * one, -0.28 * one);
      if (u < 5.4 && now(rep, dt / 1.35, 0.35)) h.sound('on-metal', 0.12, 0.8);
      if (now(u, dt, 0.2)) h.p.talk(5);
    };
  },

  /** Captain of a cardboard box. */
  Sanna: (h) => {
    const [card, red, white] = ['#c79a62', '#d8262c', '#fbf6ea'];
    const y = 0.93;
    h.put(
      [
        ...[0.215, -0.215].map((x) => box(card, [x, y, 0], [0.014, 0.28, 1.08])),
        box(card, [0, y, 0.54], [0.444, 0.28, 0.014]),
        box(card, [0, y, -0.54], [0.444, 0.28, 0.014]),
        box(card, [0, y + 0.02, -0.82], [0.24, 0.2, 0.56]),
        box(red, [0, y + 0.22, -1.02], [0.016, 0.3, 0.2]),
        box(red, [0, y + 0.08, -1.0], [0.72, 0.016, 0.2]),
        // Wings, with stripes for speed.
        ...[1, -1].flatMap((s) => [
          box(card, [s * 0.68, y - 0.02, 0.1], [0.92, 0.018, 0.36]),
          box(red, [s * 0.95, y - 0.02, 0.1], [0.09, 0.022, 0.364]),
          box(white, [s * 0.84, y - 0.02, 0.1], [0.09, 0.022, 0.364]),
          star(white, [s * 0.52, y - 0.008, 0.1], 0.26, [-Math.PI / 2, 0, 0]),
          star(white, [s * 0.52, y - 0.034, 0.1], 0.26, [Math.PI / 2, 0, 0]),
          rod('#8a6236', [s * 0.22, y + 0.12, 0.1], [s * 0.75, y - 0.01, 0.1], 0.01),
          hose('#5a3a1f', [[s * 0.15, y + 0.13, 0.2], [s * 0.15, 1.34, 0.1], [s * 0.15, 1.36, -0.05], [s * 0.15, y + 0.13, -0.24]], 0.016),
          // It smiles. It has teeth.
          ball('#ffffff', [s * 0.13, y + 0.1, 0.55], 0.055, { finish: GLOSS }),
          ball('#141414', [s * 0.125, y + 0.1, 0.598], 0.026, { finish: GLOSS }),
          ...[0, 1, 2, 3].map((i) => cutout('#ffffff', [s * 0.224, y - 0.05 - 0.01 * i, 0.46 - i * 0.065], [[-0.03, 0], [0.03, 0], [0, -0.055]], 0.008, { turn: [0, Math.PI / 2, 0] })),
          box(red, [s * 0.223, y - 0.05, 0.37], [0.008, 0.03, 0.3], { round: 0.003 })
        ]),
        rod(red, [0, y - 0.03, 0.54], [0, y - 0.03, 0.62], 0.12, { end: 0.07 }),
        letters('#2f62c4', '7', [0.224, y + 0.02, -0.2], 0.2, { turn: [0, Math.PI / 2, 0], thick: 0.2 }),
        letters('#2f62c4', '7', [-0.224, y + 0.02, -0.2], 0.2, { turn: [0, -Math.PI / 2, 0], thick: 0.2 })
      ],
      'along'
    );
    const prop = h.put([box(white, [0, 0.17, 0], [0.065, 0.3, 0.014], { turn: [0, 0.4, 0] }), box(white, [0, -0.17, 0], [0.065, 0.3, 0.014], { turn: [0, -0.4, 0] }), box(red, [0, 0.31, 0], [0.066, 0.05, 0.016], { turn: [0, 0.4, 0] }), box(red, [0, -0.31, 0], [0.066, 0.05, 0.016], { turn: [0, -0.4, 0] }), ball(red, [0, 0, 0.01], 0.05, { finish: GLOSS })], 'along');
    prop.position.set(0, y - 0.03, 0.64);
    h.speed = 3.1;
    h.p.fist(0.85, 'l');
    h.p.fist(0.1, 'r');
    const hold = grip('l', [0.15, 1.08, 0.5], [-1, 0, 0], [0, 0.3, 1]);
    const steer = grip('r', [-0.15, 1.08, 0.5], [1, 0, 0], [0, 0.3, 1]);
    const salute: Hold = [[-0.13, 1.56, 0.13], [0.75, 0.5, 0.05], [0.1, -0.5, 0.85]];
    return (t, dt) => {
      const u = t % 8;
      const a = -t * 2.15;
      const r = 1.3;
      // Up and down, as if the air had holes.
      const dive = Math.sin(t * 2.7);
      h.body(r * Math.cos(a), 0.05 * Math.abs(Math.sin(t * 9)), -r * Math.sin(a), a, 0.1 * dive, 0.24 + 0.06 * Math.sin(t * 1.9));
      prop.rotation.z = t * 31;
      h.left(hold);
      h.right(moves(u, [[0, steer], [4, steer], [4.4, salute], [6.2, salute], [6.6, steer]]));
      h.look(-0.3, 0.05);
      if (now(t, dt, 0.4, 1.6)) h.sound('gale-flap', 0.2, 1.4);
    };
  },

  /** Bows, breathes, breaks. Then there is a new stack. */
  Yun: (h) => {
    const [wood, light, stone] = ['#c99a5b', '#e3bd84', '#9a958c'];
    const z = 0.44;
    h.put([
      ...[0.27, -0.27].flatMap((x) => [0, 1, 2].map((i) => box(i % 2 ? '#aaa59b' : stone, [x, 0.1 + i * 0.2, z], [0.17, 0.2, 0.34]))),
      // Yesterday's work.
      ...Array.from({ length: 7 }, (_, i) => box(i % 2 ? wood : light, [0.75 + 0.16 * (chance(i) - 0.5), 0.02 + i * 0.024, 0.1 + 0.2 * (chance(i + 4) - 0.5)], [0.3, 0.024, 0.2], { turn: [0.05 * (chance(i) - 0.5), i * 1.3, 0.05] }))
    ]);
    const halves = [1, -1].map((s) =>
      h.put(
        [0, 1, 2, 3, 4].flatMap((i) => [
          box(i % 2 ? wood : light, [s * -0.095, 0.015 + i * 0.032, 0], [0.35, 0.025, 0.24], { round: 0.004 }),
          // The end that breaks.
          ...[0, 1, 2].map((k) => box('#f3dcb0', [s * (-0.27 - 0.012 * chance(i * 3 + k)), 0.015 + i * 0.032, -0.08 + k * 0.08], [0.014, 0.024, 0.05], { round: 0.003 }))
        ])
      )
    );
    halves.forEach((m, i) => m.position.set(i ? -0.27 : 0.27, 0.6, z));
    h.p.fist(0.05);
    const side: Hold = [[0.22, 0.74, 0.05], [0, -1, 0.1], [-1, 0, 0]];
    const flip = ([p, f, n]: Hold): Hold => [[-p[0], p[1], p[2]], [-f[0], f[1], f[2]], [-n[0], n[1], n[2]]];
    const aim: Hold = [[-0.04, 0.86, 0.42], [0.1, -0.3, 1], [0.95, 0, 0]];
    const up: Hold = [[-0.2, 1.5, 0.02], [0.05, 1, -0.25], [1, 0, 0.1]];
    const through: Hold = [[0.0, 0.64, 0.42], [0.05, -0.25, 1], [1, 0, 0]];
    const guard: Hold = [[0.14, 0.92, 0.3], [-0.35, 0.9, 0.3], [-0.9, -0.2, 0.2]];
    const blow: Hold = [[-0.03, 1.2, 0.24], [0.5, 0.85, 0], [0.2, 0, -1]];
    return (t, dt) => {
      const u = t % 9;
      const bowed = bump(u, 0.1, 1.3) + bump(u, 6.1, 1.2);
      const down = rise(u, 3.3, 0.1) * (1 - rise(u, 4.2, 0.4));
      h.right(moves(u, [[0, flip(side)], [1.5, flip(side)], [2, aim], [2.3, aim], [2.8, up], [3.3, up], [3.42, through], [4.1, through], [4.8, blow], [5.8, blow], [6.2, flip(side)]]));
      h.left(moves(u, [[0, side], [1.5, side], [2, guard], [4.2, guard], [4.9, side]]));
      h.body(0, -0.05 * rise(u, 1.6, 0.5) * (1 - rise(u, 4.2, 0.5)) - 0.13 * down, 0);
      h.stand(0.21, 0.02, 0.4);
      h.bow(0.65 * bowed + 0.42 * down - 0.1 * rise(u, 2.3, 0.5) * (1 - rise(u, 3.3, 0.05)), 0, 0);
      h.look(0, 0.1 * bowed - 0.2 * rise(u, 1.7, 0.4) * (1 - rise(u, 4.3, 0.4)));
      const broken = rise(u, 3.38, 0.09);
      const fresh = u < 7.6 ? 1 : 0;
      const k = u < 7.6 ? 1 : clamp((u - 7.6) / 0.25) * (1 + 0.25 * bump(u, 7.75, 0.2));
      halves.forEach((m, i) => {
        m.rotation.z = (i ? -1 : 1) * 0.95 * broken * fresh;
        m.position.y = 0.6 + 0.02 * bump(u, 3.4, 0.2);
        m.scale.setScalar(Math.max(0.01, k));
      });
      if (now(u, dt, 3.4)) {
        h.sound('snap', 0.5, 1);
        h.sound('on-wood', 0.5, 0.8);
        h.puff([0, 0.65, z], 0.35);
      }
      if (now(u, dt, 0.6)) h.sound('bell', 0.12, 0.6);
      if (now(u, dt, 7.6)) h.sound('pop', 0.3, 1.2);
    };
  },

  /** No hill, no snow, no plan. A tray. */
  Tamsin: (h) => {
    const [silver, sun] = ['#dfe4e8', '#ffd52e'];
    const tray = h.put([rod(silver, [0, 0.0, 0], [0, 0.014, 0], 0.32, { finish: CHROME, sides: 28 }), ring(silver, [0, 0.02, 0], 0.32, 0.014, { finish: CHROME }), ...[1, -1].map((s) => ring(silver, [s * 0.35, 0.025, 0], 0.055, 0.011, { finish: CHROME }))]);
    h.put([
      // Ideas for later.
      rod('#d8262c', [-0.9, 0.17, -0.35], [-0.9, 0.17, 0.2], 0.09, { finish: SATIN }),
      rod('#fbf6ea', [-0.9, 0.17, -0.12], [-0.9, 0.17, 0.0], 0.092, { finish: SATIN }),
      rod('#d8262c', [-0.9, 0.17, 0.2], [-0.9, 0.17, 0.38], 0.09, { end: 0.004, finish: SATIN }),
      ...[0, 1, 2].map((i) => box(sun, [-0.9 + 0.13 * Math.sin(i * 2.1), 0.17 + 0.13 * Math.cos(i * 2.1), -0.3], [0.012, 0.16, 0.14], { turn: [0, 0, -i * 2.1] })),
      box('#7d5028', [-0.9, 0.04, 0], [0.24, 0.08, 0.5])
    ]);
    const stars = h.put([0, 1, 2, 3, 4].map((i) => star(glow(sun, 1.8), [0.24 * Math.sin((i / 5) * TAU), 0, 0.24 * Math.cos((i / 5) * TAU)], 0.11, [0, (i / 5) * TAU, 0])));
    h.p.fist(0.1);
    const fall: Hold = [[0.5, 1.65, 0.25], [0.4, 0.9, 0.2], [0, -0.2, 1]];
    const flat: Hold = [[0.72, 1.3, -0.08], [0.95, 0.2, 0], [0, 0, 1]];
    const ta: Hold = [[0.42, 1.85, 0.12], [0.35, 1, 0.1], [0, 0, 1]];
    return (t, dt) => {
      const u = t % 9;
      const w = Math.sin(t * 5.3);
      const wild = rise(u, 0.4, 2);
      const out: Hold = [[0.66, 1.3 + 0.26 * w * wild, 0.05], [1, 0.3 * w * wild, 0], [0, -1, 0]];
      const other: Hold = [[-0.66, 1.3 - 0.26 * w * wild, 0.05], [-1, -0.3 * w * wild, 0], [0, -1, 0]];
      const flip = ([p, f, n]: Hold): Hold => [[-p[0], p[1], p[2]], [-f[0], f[1], f[2]], [-n[0], n[1], n[2]]];
      const plan = (a: Hold, m: (x: Hold) => Hold): Hold => moves(u, [[0, a], [2.8, a], [2.95, m(fall)], [3.2, m(fall)], [3.4, m(flat)], [5.5, m(flat)], [5.8, m(ta)], [7.2, m(ta)], [7.8, a]]);
      h.left(plan(out, (x) => x));
      h.right(plan(other, flip));
      // Off it goes, and she comes down where it was. Then back on her feet with one jump.
      const down = rise(u, 2.82, 0.34) * (1 - rise(u, 5.5, 0.32));
      const air = 0.42 * bump(u, 2.82, 0.4) + 0.5 * bump(u, 5.45, 0.42);
      h.body(0.05 * w * wild * (1 - down), 0.02 * (1 - down) + 0.13 * down + air, 0.78 * down, 0, -Math.PI * 0.5 * down, 0.12 * w * wild * (u < 2.8 ? 1 : 0));
      if (down < 0.05 && air < 0.05) h.stand(0.17, 0, 0.6);
      h.look(0, (0.3 * w * wild - 0.2) * (1 - down) * (u < 2.8 ? 1 : 0.2));
      tray.position.set(0, 0.004, curve(u, [[2.8, 0], [3.15, 1.35], [6.3, 1.35], [6.9, 0]]));
      tray.rotation.set(u < 2.8 ? 0.02 * w : 0, 0, u < 2.8 ? 0.05 * w * wild : 0);
      const dazed = u > 3.3 && u < 5.45;
      stars.visible = dazed;
      stars.position.set(0, 0.5, -0.86);
      stars.rotation.y = t * 4;
      stars.scale.setScalar(clamp((u - 3.3) * 5, 0.01, 1));
      if (now(u, dt, 2.85)) h.sound('slip', 0.5, 1);
      if (now(u, dt, 3.18)) {
        h.sound('bonk', 0.4, 0.8);
        h.puff([0, 0.1, 0], 0.5);
      }
      if (now(u, dt, 5.5)) h.sound('leap', 0.3, 1.2);
      if (now(u, dt, 5.85)) h.p.talk(1.2);
    };
  },

  /** Has already run to the coast this way. He has not seen it yet. */
  Kofi: (h) => {
    const [wood, dark, neon] = ['#a5703c', '#2a2c30', '#c8ff2e'];
    h.put([
      ...[0.36, -0.36].map((x) => box(wood, [x, 0.13, 0], [0.07, 0.16, 1.9])),
      ...[0.88, -0.88].map((z) => rod('#8d929b', [-0.34, 0.12, z], [0.34, 0.12, z], 0.06, { finish: METAL })),
      ...[0.36, -0.36].flatMap((x) => [rod(wood, [x, 0.18, 0.8], [x, 1.3, 0.92], 0.026), rod('#d8262c', [x, 1.12, 0.9], [x, 1.08, 0.18], 0.02, { finish: SATIN }), rod(wood, [x, 0.2, 0.15], [x, 1.09, 0.2], 0.02)]),
      box(dark, [0, 1.36, 0.94], [0.8, 0.26, 0.06], { round: 0.02, turn: [-0.3, 0, 0] }),
      // Tape is a tool.
      box('#aeb4b8', [0.34, 1.3, 0.93], [0.05, 0.09, 0.09]),
      rod('#5fd0f0', [-0.3, 1.24, 0.82], [-0.3, 1.42, 0.8], 0.035, { finish: GLOSS }),
      rod('#d8262c', [-0.3, 1.42, 0.8], [-0.3, 1.46, 0.795], 0.018)
    ]);
    const slats = h.put(Array.from({ length: 15 }, (_, i) => box('#6d4422', [0, 0.17, -0.78 + i * 0.12], [0.64, 0.022, 0.1])));
    // Three of them can be told from the others.
    const bright = [h.put([box('#ffd52e', [0, 0.171, 0], [0.644, 0.024, 0.104])])];
    bright.push(h.same(bright[0]), h.same(bright[0]));
    const wheels = [0.45, -0.45].map((x) => {
      const m = h.put([ring(dark, [0, 0, 0], 0.3, 0.018, { turn: [0, 0, Math.PI / 2] }), ...[0, 1, 2, 3].map((i) => rod('#c9ced3', [0, 0.3 * Math.sin((i / 4) * Math.PI), 0.3 * Math.cos((i / 4) * Math.PI)], [0, -0.3 * Math.sin((i / 4) * Math.PI), -0.3 * Math.cos((i / 4) * Math.PI)], 0.004, { sides: 4 }))]);
      m.position.set(x, 0.32, -0.62);
      return m;
    });
    const at: Point = [0, 1.37, 0.905];
    const says = [letters(glow(neon, 1.8), '12', at, 0.15, { turn: [0.3, Math.PI, 0], thick: 0.2 }), letters(glow('#ff4a2e', 2.4), '99', at, 0.15, { turn: [0.3, Math.PI, 0], thick: 0.2 })].map((s) => h.put([s]));
    h.p.fist(0.7);
    const button: Hold = [[-0.1, 1.38, 0.8], [0.1, 0.1, 1], [0, -1, 0.1]];
    const watch: Hold = [[0.05, 1.46, 0.36], [-0.95, 0.1, 0.2], [0, -1, 0.2]];
    const rail = grip('l', [0.36, 1.12, 0.45], [0, 0.05, 1], [0.3, -1, 0]);
    const rail2 = grip('r', [-0.36, 1.12, 0.45], [0, 0.05, 1], [-0.3, -1, 0]);
    let gone = 0;
    return (t, dt) => {
      const u = t % 13;
      const v = curve(u, [[0, 3], [3.4, 3], [5, 6.4], [9.6, 6.4], [11, 3]]);
      h.speed = v;
      gone += dt * v;
      slats.position.z = -(gone % 0.12);
      bright.forEach((b, i) => (b.position.z = 0.9 - ((gone + i * 0.6) % 1.8)));
      for (const w of wheels) w.rotation.x = gone * 3.2;
      const lost = rise(u, 7.2, 1) * (1 - rise(u, 9.2, 0.5));
      h.body(0.03 * Math.sin(t * 9) * lost, 0.18, -0.02 - 0.42 * lost, 0, 0.1 * lost);
      says[0].visible = u < 3.9 || u > 10.4;
      says[1].visible = !says[0].visible;
      // The arms swing by themselves, unless there is something to look at.
      const w = curve(u, [[0, 0], [0.6, 0], [0.9, 1], [2.1, 1], [2.4, 0]]);
      const b = curve(u, [[3.2, 0], [3.5, 1], [3.9, 1], [4.2, 0]]);
      const r = curve(u, [[7.9, 0], [8.4, 1], [10.6, 1], [11, 0]]);
      h.left(w > 0.02 ? watch : rail, Math.max(w, r));
      h.right(b > 0.02 ? button : rail2, Math.max(b, r));
      h.look(0.1 * w, -0.35 * w + 0.12 * lost);
      h.bow(0.08 * lost, 0, 0);
      if (now(u, dt, 3.6)) h.sound('beep', 0.25, 1.3);
      if (now(u, dt, 5, 0.32) && u < 9.6) h.sound('step', 0.25, 1.2);
      if (now(u, dt, 7.6)) h.p.talk(1.2);
    };
  },

  /** Level 48. Sometimes the picture gets stuck, and so does he. */
  Jin: (h) => {
    const [pink, cyan, lime] = ['#ff2fd0', '#25e6ff', '#b6ff2e'];
    const game = h.put(
      [
        box('#3a3f55', [0, 0, 0], [0.24, 0.11, 0.026], { round: 0.012, finish: SATIN }),
        box(glow('#7dffb0', 1.8), [0, 0.004, -0.0145], [0.12, 0.082, 0.003], { round: 0.002 }),
        ...[1, -1].map((s) => ball(s > 0 ? '#ff4f58' : '#ffd52e', [s * 0.088, 0.015, -0.014], 0.013)),
        rod('#22252a', [0.05, 0.05, 0.01], [0.08, 0.11, 0.03], 0.004)
      ],
      'along'
    );
    const inks = [glow(pink, 2.2), glow(cyan, 2.2), glow(lime, 2.2)];
    const blocks = [0, 1].map((n) =>
      h.put(
        Array.from({ length: 11 }, (_, i) => {
          const s = 0.05 + 0.11 * chance(i * 7 + n);
          return box(inks[(i + n) % 3], [(chance(i + n * 40) - 0.5) * 1.7, 0.3 + 1.7 * chance(i * 3 + n * 9), (chance(i * 5 + n) - 0.5) * 0.7], [s * (1 + 2.2 * chance(i + 70)), s * 0.55, 0.02], { round: 0.001 });
        }),
        'along',
        false
      )
    );
    const pause = h.put([-1, 1].map((s) => box(glow('#ffffff', 2.2), [s * 0.075, 0, 0], [0.085, 0.3, 0.02], { round: 0.002 })));
    h.p.fist(0.6);
    return (t, dt) => {
      const u = t % 5.4;
      const stuck = u > 3.7;
      const n = Math.floor(t * 13);
      const mash = Math.sin(t * 24) * 0.006;
      if (stuck) {
        // Everything lets go of him at once.
        const f = n % 7;
        h.left([[0.7, 1.36, -0.03], [1, 0, 0], [0, -1, 0]]);
        h.right([[-0.7, 1.36, -0.03], [-1, 0, 0], [0, -1, 0]]);
        h.foot('l', [0.09, 0, 0], 0.7, 0.05);
        h.foot('r', [-0.09, 0, 0], 0.7, 0.05);
        h.body((chance(n) - 0.5) * 0.16, 0.16 + 0.1 * chance(n + 5) - (f === 3 ? 0.42 : 0), (chance(n + 9) - 0.5) * 0.12, Math.floor(chance(Math.floor(t * 4)) * 4) * (Math.PI / 2), 0, f === 5 ? 0.5 : 0);
        h.bow(0);
        h.look(0, 0);
      } else {
        const lean = Math.sin(t * 2.1);
        h.left([[0.115, 1.17 + mash, 0.34], [-0.35, 0.35, 0.85], [-0.75, 0, -0.3]]);
        h.right([[-0.115, 1.17 - mash, 0.34], [0.35, 0.35, 0.85], [0.75, 0, -0.3]]);
        // He goes round the corner too.
        h.body(0, -0.02, 0, 0.12 * lean);
        h.stand(0.16, 0, 0.3);
        h.bow(0.12, 0, 0.24 * lean);
        h.look(0, -0.35);
      }
      game.position.set(0, stuck ? 1.25 : 1.19, stuck ? 0.42 : 0.4);
      game.rotation.set(-0.7, 0, stuck ? n * 0.7 : -0.24 * Math.sin(t * 2.1));
      blocks[0].visible = stuck && n % 2 === 0;
      blocks[1].visible = stuck && n % 3 === 1;
      pause.visible = stuck && u > 3.9;
      pause.position.set(0, 2.25, 0);
      h.face(pause);
      if (now(u, dt, 3.72)) h.sound('zap-jump', 0.25, 1.5);
      if (!stuck && now(t, dt, 0, 0.27)) h.sound('ui', 0.07, 1.4 + chance(Math.floor(t * 4)));
    };
  },

  /** Bubbles. The big one is called Barbara. */
  Oona: (h) => {
    const ink = ['#bfe6f5', '#ffd0ea', '#d8f5c8'];
    const bubble = (k: number): Shape[] => [
      ring(glow(ink[k], 1.15), [0, 0, 0], 0.5, 0.016, { turn: [Math.PI / 2, 0, 0] }),
      ring(glow('#ffffff', 1.5), [0, 0, 0.01], 0.39, 0.022, { turn: [Math.PI / 2, 0, 0], arc: 1.1 }),
      ball(glow('#ffffff', 1.6), [-0.2, 0.32, 0.01], 0.045),
      ring(glow(ink[(k + 1) % 3], 1.1), [0, 0, 0], 0.42, 0.01, { turn: [Math.PI / 2, 0, Math.PI * 1.15], arc: 0.8 })
    ];
    const kinds = [0, 1, 2].map((k) => h.put(bubble(k)));
    const all = [...kinds, ...[0, 1, 2, 0].map((k) => h.same(kinds[k]))];
    const big = h.same(kinds[1]);
    h.put([rod('#ff7eb0', [0, -0.05, 0], [0, 0.15, 0], 0.007), ring('#ff7eb0', [0, 0.19, 0], 0.036, 0.006, { turn: [Math.PI / 2, 0, 0] })], 'r');
    h.put([rod('#5fa8ff', [0, -0.06, 0], [0, 0.07, 0], 0.036, { finish: GLOSS }), rod('#ffd52e', [0, 0.07, 0], [0, 0.085, 0], 0.03), box('#fbf6ea', [0, 0, 0.036], [0.04, 0.05, 0.01])], 'l');
    h.p.fist(0.85, 'r', 0.6);
    h.p.fist(0.75, 'l');
    const low = grip('l', [0.2, 1.02, 0.26], [0.05, 1, 0.1], [-0.4, 0, 0.9]);
    const mouth = grip('r', [-0.075, 1.27, 0.27], [0.18, 1, 0.12], [0.75, 0, 0.5]);
    const dip = grip('r', [0.09, 1.25, 0.27], [0.45, -0.95, 0.0], [0.6, 0.2, 0.7]);
    const point: Hold = [[-0.3, 1.45, 0.42], [-0.1, 0.8, 0.6], [0.8, 0, 0]];
    const from: Point = [0.0, 1.45, 0.36];
    return (t, dt) => {
      const u = t % 10;
      h.left(low);
      h.right(moves(u, [[0, dip], [0.5, dip], [0.9, mouth], [2.6, mouth], [3, dip], [3.5, dip], [3.9, mouth], [6, mouth], [6.6, point], [8.8, point], [9.6, dip]]));
      const puff = (u > 1 && u < 2.6) || (u > 4 && u < 6) ? 1 : 0;
      h.bow(0.06 + 0.05 * puff - 0.08 * rise(u, 6.4, 0.5) * (1 - rise(u, 9, 0.5)));
      h.look(0.1 * Math.sin(t * 0.9) * (1 - puff), 0.1 * puff + 0.45 * rise(u, 6.3, 0.6) * (1 - rise(u, 9.1, 0.4)));
      // The small ones come one after the other, and each goes its own way.
      all.forEach((b, i) => {
        const born = 1.05 + i * 0.22 + 0.1 * chance(i);
        const k = (((t - born) % 10) + 10) % 10;
        const alive = t > born && k < 4.6 + 2 * chance(i);
        b.visible = alive;
        if (!alive) return;
        const way = (i * 2.4) % TAU;
        const far = 0.62 * (1 - Math.exp(-k * 0.8)) * (0.6 + 0.6 * chance(i + 11));
        b.position.set(from[0] + far * Math.sin(way) + 0.08 * Math.sin(k * 1.7 + i), from[1] + (0.07 + 0.2 * chance(i + 5)) * k + 0.05 * Math.sin(k * 2.3 + i), from[2] + 0.45 * (1 - Math.exp(-k * 2)) + far * Math.cos(way) * 0.7);
        const s = (0.12 + 0.13 * chance(i + 2)) * clamp(k * 5, 0.05, 1);
        b.scale.set(s * (1 + 0.06 * Math.sin(k * 6 + i)), s * (1 - 0.06 * Math.sin(k * 6 + i)), s);
        h.face(b);
      });
      const g = clamp((u - 4.1) / 1.9);
      big.visible = u > 4.1 && u < 9.2;
      const free = Math.max(0, u - 6);
      const size = 0.06 + 0.62 * g;
      big.position.set(from[0] + 0.05 * Math.sin(free * 1.5), from[1] + size * 0.12 + 0.27 * free, from[2] + size * 0.48 + 0.16 * (1 - Math.exp(-free)));
      const wob = 0.05 * Math.sin(t * 5);
      big.scale.set(size * (1 + wob), size * (1 - wob), size);
      h.face(big);
      if (now(u, dt, 9.2)) {
        h.sound('pop', 0.35, 1.5);
        h.puff([from[0], from[1] + 0.95, from[2] + 0.45], 0.22);
      }
      if (now(u, dt, 1.1) || now(u, dt, 4.1)) h.sound('blub', 0.12, 1.8);
      h.stand(0.12, 0, -0.05);
    };
  }
};
