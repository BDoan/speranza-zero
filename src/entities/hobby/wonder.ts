import { again, ball, box, CHROME, GLOSS, glow, hose, letters, lump, METAL, Point, pot, ring, rod, SATIN, Shape, sheet } from '../things';
import { bump, chance, clamp, curve, grip, Hold, Idea, moves, now, rise } from './hobby';
import { star } from './play';

const TAU = Math.PI * 2;
const GOLD = '#e0a92e';
const flip = ([p, f, n]: Hold): Hold => [[-p[0], p[1], p[2]], [-f[0], f[1], f[2]], [-n[0], n[1], n[2]]];

/** Those who live in a world of their own. */
export const WONDER: Record<string, Idea> = {
  /** Has found inner peace, half a metre above the ground. */
  Amaya: (h) => {
    const wax = '#f6eedd';
    const spots = [0, 1, 2, 3, 4, 5].map((i): [number, number, number] => {
      const a = (i / 6) * TAU + 0.5;
      return [Math.sin(a) * 0.82, 0, Math.cos(a) * 0.82 - 0.12];
    });
    h.put([
      pot('#6a3fb0', [0, 0, -0.12], [[0.7, 0], [0.7, 0.03], [0, 0.031]], { sides: 32 }),
      ring('#f0c24a', [0, 0.03, -0.12], 0.62, 0.014),
      ring('#f0c24a', [0, 0.03, -0.12], 0.3, 0.01),
      ...spots.map(([x, , z], i) => rod(wax, [x, 0, z], [x, 0.12 + 0.1 * chance(i), z], 0.035))
    ]);
    const flames = h.put(spots.map(([x, , z], i) => ball(glow('#ff9a2e', 7), [x, 0.17 + 0.1 * chance(i), z], 0.024, { size: [1, 2, 1] })));
    const halo = h.put([ring(glow('#a86bff', 2.4), [0, 0.05, -0.12], 0.46, 0.012)]);
    const stones = h.put(
      [0, 1, 2, 3, 4].map((i) => ball(['#8b8f96', '#6f7277', '#a3a099'][i % 3], [Math.sin((i / 5) * TAU) * 0.86, 0.75 + 0.5 * chance(i * 3), Math.cos((i / 5) * TAU) * 0.86], 0.05 + 0.035 * chance(i), { size: [1.2, 0.7, 1], turn: [i, i, 0] }))
    );
    h.habit('sit');
    h.heights.eye = 1.6;
    h.heights.middle = 1.2;
    return (t) => {
      const u = t % 10;
      // Peeks whether anybody is watching. That costs height.
      const peek = rise(u, 6.4, 0.25) * (1 - rise(u, 7.9, 0.3));
      const y = 0.42 + 0.05 * Math.sin(t * 1.5) - 0.2 * peek;
      h.body(0, y, 0.18, 0.12 * Math.sin(t * 0.7), 0, 0.03 * Math.sin(t * 1.1));
      h.foot('l', [-0.14, 0.36, 0.03], 0.5, -0.9, [1, 0.25, 0.35]);
      h.foot('r', [0.14, 0.42, 0.13], 0.5, -0.9, [-1, 0.25, 0.35]);
      h.hands([[0.4, 0.6, 0.02], [0.45, -0.1, 0.8], [0, 1, 0.1]]);
      h.look(peek * 0.9 * Math.sin((u - 6.4) * 5), 0.05 + 0.08 * Math.sin(t * 0.8));
      stones.rotation.y = t * 0.8;
      stones.position.y = 0.06 * Math.sin(t * 1.9) - 0.5 * peek;
      flames.scale.y = 1 + 0.05 * Math.sin(t * 17) + 0.04 * Math.sin(t * 29);
      halo.scale.set(1 + 0.12 * Math.sin(t * 2.2), 1, 1 + 0.12 * Math.sin(t * 2.2));
      halo.position.z = 0.0144 * Math.sin(t * 2.2);
    };
  },

  /** Sees everything that is coming. Except this. */
  Anselm: (h) => {
    const [night, gold] = ['#3a2268', '#f0c24a'];
    const [y, z] = [0.74, 0.36];
    h.put([
      rod('#6d4422', [0, 0.42, -0.31], [0, 0.46, -0.31], 0.21, { sides: 18 }),
      ...[0, 1, 2].map((i) => rod('#6d4422', [0.13 * Math.sin((i / 3) * TAU + 0.5), 0.42, -0.31 + 0.13 * Math.cos((i / 3) * TAU + 0.5)], [0.2 * Math.sin((i / 3) * TAU + 0.5), 0, -0.31 + 0.2 * Math.cos((i / 3) * TAU + 0.5)], 0.02)),
      sheet(
        (_, j) => (j === 5 ? gold : night),
        (u, v) => {
          const [flat, hang] = [Math.min(v / 0.35, 1), Math.max(0, (v - 0.35) / 0.65)];
          const r = 0.4 * flat + 0.05 * hang + 0.03 * hang * Math.sin(u * TAU * 9);
          return [r * Math.sin(u * TAU), y - 0.62 * hang, z + r * Math.cos(u * TAU)];
        },
        36,
        6
      ),
      ...[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const a = (i / 7) * TAU;
        return star(gold, [0.45 * Math.sin(a), y - 0.2 - 0.16 * (i % 2), z + 0.45 * Math.cos(a)], 0.11, [0, a, 0]);
      }),
      pot(gold, [0, y, z], [[0.09, 0], [0.085, 0.015], [0.045, 0.03], [0.055, 0.05], [0.07, 0.06], [0, 0.055]], { finish: METAL }),
      // The cards say the same as always.
      ...[0, 1, 2].flatMap((i) => [box('#fbf6ea', [0.25 - i * 0.09, y + 0.012 + i * 0.002, z - 0.27 + 0.02 * i], [0.075, 0.004, 0.12], { turn: [0, 0.35 - i * 0.3, 0], round: 0.001 }), box(['#d8262c', '#2f62c4', '#3f8f5a'][i], [0.25 - i * 0.09, y + 0.015 + i * 0.002, z - 0.27 + 0.02 * i], [0.05, 0.004, 0.08], { turn: [0, 0.35 - i * 0.3, 0], round: 0.001 })])
    ]);
    const ball_ = (ink: string, core: string): Shape[] => [ball(glow(ink, 1.25), [0, 0, 0], 0.13, { finish: GLOSS }), ball(glow('#ffffff', 2), [-0.045, 0.06, -0.085], 0.02), ball(glow(core, 2.5), [0.03, -0.02, -0.105], 0.035)];
    const calm = h.put(ball_('#8a5cff', '#6fe8ff'));
    const doom = h.put(ball_('#ff3a22', '#ffd52e'));
    const sparks = h.put([0, 1, 2, 3].map((i) => ball(glow(i % 2 ? '#c9a2ff' : '#7fe8ff', 3), [0.21 * Math.sin((i / 4) * TAU), 0.05 * (i % 2), 0.21 * Math.cos((i / 4) * TAU)], 0.013)));
    for (const b of [calm, doom, sparks]) b.position.set(0, y + 0.18, z);
    h.habit('sit');
    h.heights.eye = 1.3;
    h.heights.middle = 0.9;
    h.p.fist(0.08);
    const no: Hold = [[0.3, 1.32, 0.18], [0.1, 1, 0], [0, 0, 1]];
    const eyes: Hold = [[0.07, 1.29, 0.1], [-0.35, 1, 0], [-0.1, 0, -1]];
    return (t, dt) => {
      const u = t % 11;
      const a = t * 2.4;
      const magic: Hold = [[0.21 + 0.03 * Math.cos(a), y + 0.22 + 0.06 * Math.sin(a), z - 0.06 + 0.07 * Math.cos(a * 0.7)], [-0.25, 0.5, 0.75], [-0.95, 0, 0.1]];
      const b = a + 1.7;
      const other: Hold = [[-0.21 - 0.03 * Math.cos(b), y + 0.22 + 0.06 * Math.sin(b), z - 0.06 + 0.07 * Math.cos(b * 0.7)], [0.25, 0.5, 0.75], [0.95, 0, 0.1]];
      h.left(moves(u, [[0, magic], [5, magic], [5.12, no], [6.3, no], [6.8, eyes], [9.2, eyes], [10, magic]]));
      h.right(moves(u, [[0, other], [5, other], [5.12, flip(no)], [6.3, flip(no)], [6.8, flip(eyes)], [8, flip(eyes)], [8.3, [[-0.16, 1.27, 0.14], [0.35, 1, 0], [0.1, 0, -1]]], [9.2, flip(eyes)], [10, other]]));
      const bad = u > 5 && u < 9.6;
      calm.visible = !bad || (Math.floor(t * 12) % 2 === 0 && u < 5.5);
      doom.visible = !calm.visible;
      const beat = 1 + (bad ? 0.09 : 0.03) * Math.sin(t * (bad ? 19 : 4));
      calm.scale.setScalar(beat);
      doom.scale.setScalar(beat);
      sparks.rotation.y = t * (bad ? 9 : 2.2);
      sparks.position.y = y + 0.18 + 0.05 * Math.sin(t * 1.7);
      const shock = rise(u, 5, 0.12) * (1 - rise(u, 6.5, 0.4));
      const hide = rise(u, 6.7, 0.4) * (1 - rise(u, 9.3, 0.5));
      h.bow(0.12 + 0.12 * rise(u, 2.5, 1.5) * (1 - rise(u, 5, 0.1)) - 0.35 * shock + 0.1 * hide, 0, 0);
      h.look(0.12 * Math.sin(t * 30) * shock + 0.5 * hide, -0.25 * (1 - shock) - 0.05 * hide);
      if (now(u, dt, 5.02)) h.sound('gale-bell', 0.3, 0.6);
      if (now(u, dt, 0.5)) h.sound('on-crystal', 0.1, 0.8);
      if (now(u, dt, 2.6)) h.p.talk(1.5);
    };
  },

  /** Has been looking for this bird for thirty years. */
  Lenz: (h) => {
    const [dark, yellow] = ['#24272c', '#ffd21f'];
    const glass = h.put(
      [
        ...[0.036, -0.036].flatMap((x) => [rod(dark, [x, 0, -0.06], [x, 0, 0.03], 0.026, { finish: SATIN }), rod(dark, [x, 0, 0.03], [x, 0, 0.13], 0.033, { end: 0.043, finish: SATIN }), rod('#5fc8ff', [x, 0, 0.13], [x, 0, 0.134], 0.036, { finish: GLOSS }), ring(GOLD, [x, 0, 0.12], 0.043, 0.004, { turn: [Math.PI / 2, 0, 0], finish: METAL })]),
        box(dark, [0, 0, 0.02], [0.04, 0.025, 0.06])
      ],
      'along'
    );
    const bird = h.put(
      [
        ball(yellow, [0, 0.06, 0], 0.062, { size: [0.95, 0.95, 1.2] }),
        ball(yellow, [0, 0.13, 0.05], 0.046),
        rod('#ff7a1c', [0, 0.128, 0.09], [0, 0.12, 0.13], 0.014, { end: 0.001 }),
        ball('#141414', [0.026, 0.143, 0.08], 0.0095, { finish: GLOSS }),
        ball('#141414', [-0.026, 0.143, 0.08], 0.0095, { finish: GLOSS }),
        box('#e09a10', [0, 0.085, -0.1], [0.05, 0.012, 0.1], { turn: [0.45, 0, 0] }),
        ball('#e09a10', [0.055, 0.07, -0.01], 0.035, { size: [0.35, 0.8, 1.4] }),
        ball('#e09a10', [-0.055, 0.07, -0.01], 0.035, { size: [0.35, 0.8, 1.4] }),
        ...[0.02, -0.02].map((x) => rod('#ff7a1c', [x, 0.015, 0], [x, 0, 0.005], 0.004)),
        hose('#e09a10', [[0, 0.17, 0.045], [0, 0.2, 0.03], [0, 0.205, 0.0]], 0.006)
      ],
      'Head'
    );
    h.put([
      // Bird seed, and no bird.
      rod('#7d5028', [0.8, 0, 0.75], [0.8, 1.0, 0.75], 0.022),
      box('#a5703c', [0.8, 1.02, 0.75], [0.36, 0.025, 0.36]),
      ...[0, 1, 2, 3].map((i) => rod('#7d5028', [0.8 + 0.15 * (i % 2 ? 1 : -1), 1.02, 0.75 + 0.15 * (i > 1 ? 1 : -1)], [0.8 + 0.15 * (i % 2 ? 1 : -1), 1.24, 0.75 + 0.15 * (i > 1 ? 1 : -1)], 0.011)),
      box('#b3202c', [0.8, 1.29, 0.84], [0.44, 0.015, 0.25], { turn: [0.5, 0, 0] }),
      box('#b3202c', [0.8, 1.29, 0.66], [0.44, 0.015, 0.25], { turn: [-0.5, 0, 0] }),
      ball('#c99a5b', [0.8, 1.04, 0.75], 0.07, { size: [1.3, 0.4, 1.3] })
    ]);
    h.p.fist(0.55);
    const eyes: Hold = [[0.085, 1.79, 0.23], [-0.45, 0.6, 0.65], [-0.85, -0.2, -0.4]];
    const chest: Hold = [[0.09, 1.38, 0.28], [-0.45, 0.35, 0.8], [-0.85, 0, -0.3]];
    const shrug: Hold = [[0.45, 1.24, 0.28], [0.6, 0.1, 0.7], [0, 1, 0]];
    const scratch: Hold = [[-0.12, 1.82, 0.0], [0.4, 0.8, 0.1], [0.8, -0.4, 0]];
    return (t, dt) => {
      const u = t % 11;
      const down = rise(u, 5, 0.5) * (1 - rise(u, 9.4, 0.5));
      h.right(moves(u, [[0, flip(eyes)], [5, flip(eyes)], [5.5, flip(chest)], [5.9, flip(chest)], [6.3, scratch], [7.4, scratch], [7.9, flip(chest)], [9.4, flip(chest)], [10, flip(eyes)]]));
      h.left(moves(u, [[0, eyes], [5, eyes], [5.5, chest], [7.6, chest], [8, shrug], [9, shrug], [9.4, chest], [10, eyes]]));
      const pan = curve(u, [[0, -0.55], [2.2, 0.5], [2.7, 0.3], [3.1, 0.6], [5, 0.6], [6.4, 0], [9.6, 0], [11, -0.55]]);
      h.body(0, 0, 0, pan);
      h.bow(0.05 + 0.06 * (1 - down));
      h.look(0.25 * Math.sin(t * 2) * down, -0.04 * (1 - down) - 0.06 * down);
      glass.position.set(0, 1.815 - 0.44 * down, 0.235 + 0.06 * down);
      glass.rotation.x = 0.5 * down;
      // It turns round whenever he turns round.
      const hop = 0.11 * bump(u, 1.3, 0.25) + 0.11 * bump(u, 3.6, 0.25) + 0.24 * bump(u, 6.35, 0.45) + 0.24 * bump(u, 6.9, 0.45);
      bird.position.set(0.02, 0.19 + hop, -0.01);
      bird.rotation.set(0.1 * Math.sin(t * 9), curve(u, [[0, 0.4], [1.3, 0.4], [1.55, 2.6], [3.6, 2.6], [3.85, -0.5], [6.3, -0.5], [6.8, 1.2], [9, 1.2], [9.4, 0.4]]), 0);
      if (now(u, dt, 1.7) || now(u, dt, 4.1) || now(u, dt, 8.2)) h.sound('chirp', 0.3, 1.2);
      h.stand(0.15, 0, 0.25);
    };
  },

  /** He started it. The tree. */
  Corin: (h) => {
    const [green, light, clay] = ['#2f7a3f', '#46a052', '#c9693a'];
    const tree = h.put([
      pot(clay, [0, 0, 0], [[0.13, 0], [0.18, 0.22], [0.2, 0.22], [0.2, 0.28], [0.17, 0.28], [0, 0.25]], { sides: 16 }),
      rod('#6d4422', [0, 0.25, 0], [0, 0.45, 0], 0.04),
      ...[0, 1, 2, 3].map((i) => rod(i % 2 ? light : green, [0, 0.4 + i * 0.2, 0], [0, 0.78 + i * 0.2, 0], 0.34 - i * 0.065, { end: i === 3 ? 0.004 : 0.1 - i * 0.015, sides: 11 })),
      ...[0.075, -0.075].flatMap((x) => [ball('#ffffff', [x, 0.86, -0.19], 0.055, { finish: GLOSS }), ball('#141414', [x * 0.86, 0.855, -0.238], 0.025, { finish: GLOSS })]),
      // It has an opinion.
      box('#1f4a2c', [0.075, 0.94, -0.2], [0.11, 0.022, 0.03], { turn: [0, 0, 0.38] }),
      box('#1f4a2c', [-0.075, 0.94, -0.2], [0.11, 0.022, 0.03], { turn: [0, 0, -0.38] }),
      hose('#1f3a1c', [[-0.06, 0.72, -0.265], [0, 0.745, -0.27], [0.06, 0.72, -0.265]], 0.011),
      ball('#d8262c', [0.18, 0.6, -0.2], 0.035, { finish: GLOSS })
    ]);
    h.put([
      // The other witness.
      rod('#8a5a30', [-0.85, 0, 0.6], [-0.85, 0.34, 0.6], 0.17, { sides: 14 }),
      rod('#e3bd84', [-0.85, 0.34, 0.6], [-0.85, 0.345, 0.6], 0.155, { sides: 14 }),
      rod('#a5703c', [-0.85, 0.36, 0.62], [-0.62, 0.86, 0.4], 0.016),
      box('#8d929b', [-0.86, 0.38, 0.63], [0.13, 0.05, 0.03], { turn: [0, 0.7, 0.5], finish: METAL })
    ]);
    h.p.fist(0.9);
    const jab = (t: number): Hold => [[-0.12, 1.36 + 0.05 * Math.sin(t * 11), 0.52 + 0.06 * Math.sin(t * 11)], [0.1, -0.1, 1], [0.9, -0.3, 0]];
    const hip: Hold = [[0.27, 1.02, 0.03], [-0.35, -0.5, 0.75], [-1, 0, 0]];
    const cross: Hold = [[-0.1, 1.2, 0.24], [-1, 0.1, 0.1], [0, 0, -1]];
    const chin: Hold = [[-0.02, 1.45, 0.2], [0.4, 0.9, 0], [0.3, 0, -1]];
    const push: Hold = [[0.17, 0.95, 0.52], [0, 0.55, 0.85], [0, -0.7, 0.6]];
    return (t, dt) => {
      const u = t % 12;
      const away = rise(u, 3.6, 0.45) * (1 - rise(u, 7.2, 0.18));
      h.right(moves(u, [[0, jab(t)], [3.4, jab(t)], [4, flip(cross)], [7.1, flip(cross)], [7.5, chin], [9.4, chin], [9.9, flip(push)], [10.8, flip(push)], [11.6, jab(t)]]));
      h.left(moves(u, [[0, hip], [3.4, hip], [4, cross], [7.1, cross], [7.5, hip], [9.4, hip], [9.9, push], [10.8, push], [11.6, hip]]));
      h.p.fist(0.9, 'r', u < 3.5 || u > 11 ? 0 : u > 7.3 && u < 9.6 ? 0.2 : 0.9);
      const near = rise(u, 7.6, 0.6) * (1 - rise(u, 9.4, 0.4));
      const shove = rise(u, 9.7, 0.3) * (1 - rise(u, 11, 0.5));
      h.body(0, -0.05 * near - 0.08 * shove, -0.14, Math.PI * away);
      h.bow(0.06 + 0.34 * near + 0.3 * shove + 0.05 * Math.sin(t * 11) * (u < 3.4 ? 1 : 0), 0, 0);
      h.look(0.6 * bump(u, 4.8, 0.5) * -1 + 0.6 * bump(u, 6.2, 0.6), -0.12 * (1 - away) - 0.1 * near);
      h.stand(0.17, 0.0, 0.3);
      // Only when nobody is looking.
      const hops = [4.7, 5.5, 6.3];
      const steps = hops.reduce((n, at) => n + rise(u, at, 0.28), 0);
      const y = hops.reduce((n, at) => n + 0.17 * bump(u, at, 0.28), 0);
      const z = 1.62 - 0.29 * steps + 0.87 * rise(u, 10, 0.75);
      tree.position.set(0, y, u > 7 ? Math.min(1.62, z) : z);
      tree.rotation.set(-0.1 * hops.reduce((n, at) => n + bump(u, at, 0.28), 0) + 0.12 * bump(u, 9.95, 0.8), 0, 0.05 * Math.sin(t * 13) * (steps > 0 && steps < 3 ? 1 : 0));
      for (const at of hops) if (now(u, dt, at + 0.27)) h.sound('on-pots', 0.22, 1.1);
      if (now(u, dt, 10)) h.sound('on-stone', 0.2, 0.8);
      if (now(u, dt, 0.2)) h.p.talk(3);
      if (now(u, dt, 8)) h.p.talk(1);
    };
  },

  /** North is where the X is. Or the other way round. */
  Noor: (h) => {
    const [w, d] = [0.88, 0.64];
    const land = (i: number, j: number): string => {
      const river = Math.abs(i - 4 - 2.2 * Math.sin(j * 0.8)) < 0.6;
      const n = chance(Math.floor(i / 2) * 7 + Math.floor(j / 2) * 13);
      return i === 0 || j === 0 || i === 13 || j === 9 ? '#c98a4a' : river ? '#5fa8d8' : n > 0.72 ? '#7fae5a' : n < 0.16 ? '#b98a5a' : '#f1e3bd';
    };
    const map = h.put(
      [
        sheet(land, (u, v) => [(0.5 - u) * w, (0.5 - v) * d, 0.028 * Math.abs(Math.sin(u * TAU)) + 0.016 * Math.sin(v * 5)], 14, 10, { thick: 0.006 }),
        ...[1, -1].flatMap((s) => [
          ...[0.8, -0.8].map((a) => box('#d8262c', [0.21, 0.13, 0.026 + 0.011 * s], [0.14, 0.03, 0.006], { round: 0.002, turn: [0, 0, a] })),
          ...[0, 1, 2, 3, 4].map((i) => box('#d8262c', [-0.26 + i * 0.09, -0.16 + 0.045 * i + 0.024 * Math.sin(i * 2), 0.024 + 0.013 * s], [0.045, 0.014, 0.006], { round: 0.002, turn: [0, 0, 0.5] }))
        ])
      ],
      'along'
    );
    h.put([
      // Five ways, all of them wrong.
      rod('#8a5a30', [0.95, 0, 0.35], [0.95, 1.75, 0.35], 0.03),
      ...(['HERE', 'THERE', 'HERE?', 'NO'] as const).map((_, i): Shape => box(['#f4efe2', '#e8c98a', '#f4efe2', '#e8c98a'][i], [0.95 + 0.1 * (i % 2 ? 1 : -1), 1.6 - i * 0.2, 0.39], [0.52, 0.15, 0.025], { turn: [0, 0, 0.1 * (i % 2 ? 1 : -1)] })),
      ...(['HERE', 'THERE', 'HERE?', 'NO'] as const).map((s, i): Shape => letters('#5a2f18', s, [0.95 + 0.1 * (i % 2 ? 1 : -1), 1.6 - i * 0.2, 0.405], 0.085, { turn: [0, 0, 0.1 * (i % 2 ? 1 : -1)], thick: 0.2 }))
    ]);
    h.p.fist(0.75);
    return (t, dt) => {
      const u = t % 10;
      // A quarter turn, a look, another quarter.
      const step = 2.5;
      const n = Math.floor(u / step);
      const k = rise(u - n * step, 1.5, 0.75);
      const a = (n + k) * (Math.PI / 2);
      const up = rise(u, 8, 0.5) * (1 - rise(u, 9.4, 0.5));
      const c: Point = [0, 1.14 + 0.3 * up, 0.34 - 0.02 * up];
      const tilt = 0.55 - 0.45 * up;
      map.position.set(...c);
      map.rotation.set(tilt, 0, 0);
      map.rotateZ(a);
      const [ca, sa] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))];
      const x = Math.min(0.36, (w / 2) * ca + (d / 2) * sa - 0.045);
      const slide = 0.12 * Math.sin(k * Math.PI);
      const hold = grip('l', [x, c[1] - slide, c[2] + slide * Math.sin(tilt)], [0, 1, 0.35], [-0.95, 0, 0.35]);
      const hold2 = grip('r', [-x, c[1] + slide, c[2] - slide * Math.sin(tilt)], [0, 1, 0.35], [0.95, 0, 0.35]);
      h.left(hold);
      h.right(hold2);
      // The head turns along with it.
      h.bow(0.05, 0, 0.32 * Math.sin(k * Math.PI) * (n % 2 ? 1 : -1));
      h.look(curve(u - n * step, [[0, 0], [0.3, 0.6], [0.7, 0.6], [1, -0.5], [1.3, 0]]), -0.3 * (1 - up) + 0.1 * up);
      if (now(u - n * step, dt, 1.6)) h.sound('on-paper', 0.25, 0.9);
      if (now(u, dt, 8.1)) h.p.talk(1.4);
      h.stand(0.14, 0, 0.25);
    };
  },

  /** Here lies Gerald. He was a good robot. He still is. */
  Greta: (h) => {
    const [earth, stone] = ['#5a3f28', '#9a9ea0'];
    const z = 1.0;
    h.put([
      ball(earth, [0, 0.0, z], 0.36, { size: [0.95, 0.42, 1.25] }),
      ...Array.from({ length: 9 }, (_, i) => ball(['#4a3320', '#6b4c31'][i % 2], [0.36 * Math.sin(i * 0.7), 0.03, z + 0.47 * Math.cos(i * 0.7)], 0.05 + 0.02 * chance(i))),
      box(stone, [0, 0.32, z + 0.6], [0.66, 0.62, 0.1], { round: 0.02 }),
      again(rod(stone, [0, 0, -0.05], [0, 0, 0.05], 0.33, { sides: 24 }), [0, 0.6, z + 0.6]),
      letters('#33383c', 'GERALD', [0, 0.58, z + 0.548], 0.12, { turn: [0, Math.PI, 0], thick: 0.19 }),
      letters('#33383c', 'GERALD', [0, 0.58, z + 0.652], 0.12, { thick: 0.19 }),
      // A small gear, for eternity.
      ring('#33383c', [0, 0.78, z + 0.545], 0.045, 0.012, { turn: [Math.PI / 2, 0, 0] }),
      ...[0, 1, 2, 3, 4, 5].map((i) => box('#33383c', [0.06 * Math.sin((i / 6) * TAU), 0.78 + 0.06 * Math.cos((i / 6) * TAU), z + 0.545], [0.02, 0.026, 0.012], { turn: [0, 0, -(i / 6) * TAU], round: 0.002 })),
      rod('#5a5e63', [-0.08, 0.12, z + 0.18], [-0.12, 0.42, z + 0.2], 0.008, { finish: METAL }),
      // Flowers from the road side.
      ...[0, 1, 2, 3].flatMap((i) => {
        const [x, y] = [-0.27 + i * 0.075, 0.33 + 0.02 * (i % 2)];
        const c = ['#ff5a8a', '#ffd52e', '#ffffff', '#c98bff'][i];
        return [
          rod('#3f8f3c', [-0.2 + i * 0.045, 0.12, z - 0.22], [x, y, z - 0.16], 0.005, { sides: 5 }),
          ball(c, [x, y + 0.012, z - 0.16], 0.024, { size: [1, 1.1, 1] }),
          ...[0, 1, 2, 3, 4].map((k) => rod(c, [x + 0.012 * Math.cos(k * 1.257), y + 0.012, z - 0.16 + 0.012 * Math.sin(k * 1.257)], [x + 0.025 * Math.cos(k * 1.257), y + 0.062, z - 0.16 + 0.025 * Math.sin(k * 1.257)], 0.014, { end: 0.002, sides: 6 }))
        ];
      })
    ]);
    const lamp = h.put([ball(glow('#ff3322', 7), [-0.123, 0.44, z + 0.202], 0.021)]);
    // One arm has not got the message yet.
    const arm = h.put([
      rod('#aeb4b8', [0, 0, 0], [0, 0.27, 0], 0.026, { finish: METAL }),
      ball('#ee6c2d', [0, 0.28, 0], 0.045, { finish: SATIN }),
      ...[-1, 0, 1].flatMap((i) => [
        rod('#aeb4b8', [0, 0.29, 0], [0.075 * i, 0.38, 0], 0.016, { finish: METAL }),
        rod('#ee6c2d', [0.075 * i, 0.38, 0], [0.06 * i, 0.46, 0.012], 0.014, { end: 0.007, finish: SATIN })
      ])
    ]);
    arm.position.set(0.2, 0.08, z + 0.16);
    const cloth = h.put([sheet((i, j) => ((i + j) % 2 ? '#ffffff' : '#ffd0dc'), (u, v) => [0.02 * Math.sin(v * 8), 0.02 - v * 0.17, (u - 0.5) * 0.16 * (0.5 + v * 0.7) + 0.02], 4, 4, { thick: 0.006 })], 'r');
    h.habit('kneel', 1.6);
    h.heights.eye = 1.0;
    h.heights.middle = 0.7;
    h.p.fist(0.8, 'r');
    h.p.fist(0.2, 'l');
    const eyes: Hold = [[-0.045, 1.04, 0.62], [0.6, 0.75, -0.1], [0.3, 0, -1]];
    const low: Hold = [[-0.2, 0.72, 0.52], [0.4, -0.1, 0.85], [0.7, -0.6, 0]];
    const heart: Hold = [[0.03, 0.84, 0.44], [-0.9, 0.3, 0.2], [0, 0, -1]];
    const pat: Hold = [[0.12, 0.22, 0.68], [-0.2, -0.3, 0.9], [0, -1, -0.3]];
    return (t, dt) => {
      const u = t % 11;
      const listening = rise(u, 5.9, 0.15) * (1 - rise(u, 8.2, 0.4));
      const sob = (1 - listening) * (0.5 + 0.5 * Math.sin(t * 1.3));
      h.right(moves(u, [[0, eyes], [3, eyes], [3.6, low], [5.8, low], [6, low], [8.4, low], [9.2, eyes]]));
      h.left(moves(u, [[0, heart], [3, heart], [3.7, pat], [5.4, pat], [5.95, heart]]));
      h.bow(0.05 + 0.035 * Math.sin(t * 17) * sob + 0.2 * rise(u, 3.2, 0.5) * (1 - rise(u, 5.5, 0.4)) - 0.16 * listening);
      h.look(curve(u, [[6.2, 0], [6.5, 0.8], [7, 0.8], [7.4, -0.8], [7.9, -0.8], [8.3, 0]]), -0.15 + 0.2 * listening);
      // He waves.
      const beep = u % 1.85 < 0.16;
      lamp.visible = beep || (u > 5.7 && u < 6.6 && Math.floor(t * 9) % 2 === 0);
      const hello = rise(u, 6.6, 0.15) * (1 - rise(u, 8, 0.2));
      arm.rotation.set(0, -0.4 * hello, 0.12 + 0.45 * Math.sin(t * 10) * hello);
      cloth.rotation.z = 0.15 * Math.sin(t * 3);
      if (now(u, dt, 0, 1.85)) h.sound('beep', 0.1, 1.5);
      if (now(u, dt, 5.75)) h.sound('beep', 0.25, 1.8);
      if (now(u, dt, 3.9, 0.5) && u < 5.4) h.sound('on-ground', 0.12, 1.2);
    };
  },

  /** Zero points. And that is with the pity bonus. */
  Dalia: (h) => {
    const [wood, a, b, c] = ['#7d5028', '#ff7a1c', '#8a3fd0', '#8fe02e'];
    const z = 1.15;
    const jacket = sheet(
      (i, j) => ((i + j) % 2 ? a : (i + j * 2) % 3 ? b : c),
      (u, v) => {
        const k = 1 - v;
        const r = 0.185 + 0.06 * Math.sin(k * 2.6) + 0.05 * v ** 3;
        return [r * 1.12 * Math.sin(u * TAU), 0.92 + 0.52 * k, z + r * 0.82 * Math.cos(u * TAU)];
      },
      16,
      7,
      { thick: 0.02 }
    );
    h.put([
      rod(wood, [0, 0.1, z], [0, 0.95, z], 0.024),
      ...[0, 1, 2].map((i) => rod(wood, [0, 0.14, z], [0.28 * Math.sin((i / 3) * TAU), 0, z + 0.28 * Math.cos((i / 3) * TAU)], 0.018)),
      jacket,
      // Shoulders for three.
      ...[1, -1].flatMap((s) => [ball(b, [s * 0.27, 1.43, z], 0.12, { size: [1.25, 0.6, 1] }), ...[0, 1, 2, 3, 4].map((i) => rod(c, [s * (0.2 + i * 0.045), 1.5, z], [s * (0.22 + i * 0.055), 1.6, z], 0.012, { end: 0.002 })), hose(s > 0 ? a : c, [[s * 0.33, 1.4, z], [s * 0.43, 1.2, z - 0.02], [s * 0.4, 0.98, z - 0.08]], 0.062, { sides: 8 }), ball('#fbf6ea', [s * 0.4, 0.95, z - 0.085], 0.05)]),
      rod('#e8d9b8', [0, 1.44, z], [0, 1.56, z], 0.055),
      ball(wood, [0, 1.6, z], 0.045),
      // The bow, and something that was a lamp.
      ...[1, -1].map((s) => again(rod('#ff2f92', [0, 0, 0], [s * 0.1, 0, 0], 0.012, { end: 0.075, sides: 4 }), [s * 0.085, 1.45, z - 0.17], [0, 0, 0], [1, 1, 0.45])),
      ball('#ff2f92', [0, 1.45, z - 0.175], 0.03),
      pot('#ffd52e', [0, 1.62, z], [[0.2, 0], [0.11, 0.2], [0.1, 0.2], [0.19, 0]], { sides: 18 }),
      ...Array.from({ length: 9 }, (_, i) => ball('#d8262c', [0.205 * Math.sin((i / 9) * TAU), 1.605, z + 0.205 * Math.cos((i / 9) * TAU)], 0.017)),
      hose('#25b6d5', [[0.02, 1.8, z], [0.08, 2.0, z - 0.02], [0.2, 2.12, z - 0.03], [0.32, 2.08, z - 0.03]], 0.02),
      ...[0, 1, 2, 3].map((i) => ball(GOLD, [0.012, 1.34 - i * 0.11, z - 0.187 + 0.012 * i], 0.024, { finish: METAL }))
    ]);
    const paddle = h.put([rod(wood, [0, -0.08, 0], [0, 0.2, 0], 0.014), rod('#fbf6ea', [0, 0.36, -0.01], [0, 0.36, 0.01], 0.17, { sides: 24 }), ring('#d8262c', [0, 0.36, 0], 0.17, 0.012, { turn: [Math.PI / 2, 0, 0] }), letters('#d8262c', '0', [0, 0.36, 0.014], 0.19, { thick: 0.2 }), letters('#d8262c', '-1', [0, 0.36, -0.014], 0.19, { thick: 0.2, turn: [0, Math.PI, 0] })], 'r');
    h.p.fist(0.92, 'r');
    h.p.fist(0.6, 'l');
    const rest = grip('r', [-0.3, 0.95, 0.16], [0, -0.5, 1], [0.3, -0.8, -0.4]);
    const up = grip('r', [-0.36, 1.55, 0.3], [0, 1, 0], [1, 0, 0.12]);
    const chin: Hold = [[0.03, 1.39, 0.2], [-0.35, 0.95, 0], [-0.3, 0, -1]];
    const no: Hold = [[0.32, 1.32, 0.42], [-0.1, 0.9, 0.4], [-0.2, -0.3, 0.9]];
    const hip: Hold = [[0.27, 1.02, 0.03], [-0.35, -0.5, 0.75], [-1, 0, 0]];
    return (t, dt) => {
      const u = t % 11;
      h.right(moves(u, [[0, rest], [3.2, rest], [3.6, up], [9.2, up], [9.9, rest]]));
      h.left(moves(u, [[0, chin], [3, chin], [3.5, hip], [5.6, hip], [6, chin], [7.2, chin], [7.6, no], [9.2, no], [9.8, chin]]));
      // On second thoughts.
      paddle.rotation.y = Math.PI * rise(u, 7.5, 0.35) * (1 - rise(u, 9.7, 0.3)) + 0.12 * Math.sin(t * 5);
      const circle = curve(u, [[0, 0], [1.4, 0.3], [2.8, -0.25], [3.4, 0]]);
      h.body(circle * 1.1, 0, -0.05, -circle * 0.8);
      h.bow(0.12 * bump(u, 0.3, 2.6) + 0.14 * rise(u, 5.7, 0.4) * (1 - rise(u, 7.3, 0.3)), 0, 0.12 * Math.sin(u * 1.6) * (u < 3 ? 1 : 0));
      const shake = rise(u, 7.8, 0.2) * (1 - rise(u, 9.2, 0.2));
      h.look(0.35 * Math.sin(t * 8) * shake, curve(u, [[0, 0.1], [0.8, 0.12], [1.8, -0.4], [2.6, 0.1], [5.7, 0.05], [6.3, -0.35], [7.2, 0]]));
      if (now(u, dt, 3.5)) h.sound('brass-sad', 0.22, 1.2);
      if (now(u, dt, 7.6)) h.sound('swing', 0.2, 1.4);
      if (now(u, dt, 7.8)) h.p.talk(1.3);
      h.stand(0.13, 0, 0.25);
    };
  },

  /** Nobody here. Only two branches. */
  Suri: (h) => {
    const greens = ['#3f8f3c', '#5aae4a', '#2f7033', '#7fc45a'];
    const branch = (seed: number): Shape[] => [
      hose('#6d4422', [[0, -0.12, 0], [0, 0.1, 0.0], [0.03, 0.34, 0.01], [0.0, 0.6, 0]], 0.014),
      ...Array.from({ length: 22 }, (_, i) => {
        const y = 0.1 + 0.54 * chance(i * 3 + seed);
        const a = chance(i * 7 + seed) * TAU;
        const r = 0.05 + 0.14 * chance(i + seed * 3) * (1.1 - Math.abs(y - 0.36));
        return lump(greens[i % 4], [r * Math.sin(a) * 1.3, y, r * Math.cos(a)], 0.088 + 0.035 * chance(i * 5), i + seed, { size: [1, 0.34, 0.72], rough: 0.2 });
      }),
      ...(seed > 5 ? [ball('#ff5a8a', [0.08, 0.5, 0.1], 0.032), ball('#ffd52e', [0.085, 0.5, 0.13], 0.014)] : [ball('#d8262c', [-0.06, 0.3, 0.13], 0.024, { finish: GLOSS }), ball('#d8262c', [-0.02, 0.27, 0.14], 0.021, { finish: GLOSS })])
    ];
    h.put(branch(2), 'l');
    h.put(branch(9), 'r');
    // On the head, too.
    h.put([...Array.from({ length: 9 }, (_, i) => lump(greens[i % 4], [0.09 * Math.sin(i * 0.7), 0.2 + 0.03 * chance(i), 0.09 * Math.cos(i * 0.7) - 0.01], 0.06, i, { size: [1, 0.4, 0.7], rough: 0.2 })), hose('#6d4422', [[0, 0.2, 0], [0.02, 0.3, 0], [0.06, 0.36, 0]], 0.007), ball(greens[1], [0.07, 0.38, 0], 0.03, { size: [1, 0.4, 0.7] })], 'Head');
    h.p.fist(0.95);
    h.crouch = 1;
    h.heights.eye = 1.05;
    h.heights.middle = 0.7;
    return (t, dt) => {
      const u = t % 10;
      // Bushes only move when nobody is looking.
      const x = curve(u, [[0, -0.4], [2.6, -0.4], [4, 0.4], [7.4, 0.4], [8.8, -0.4]]);
      const going = (u > 2.6 && u < 4) || (u > 7.4 && u < 8.8);
      const step = going ? Math.sin(t * 24) : 0;
      const peek = rise(u, 0.8, 0.25) * (1 - rise(u, 2.2, 0.15)) + rise(u, 5, 0.25) * (1 - rise(u, 6.7, 0.15));
      h.body(x, 0.035 * Math.abs(step), 0, 0, 0, 0.05 * step);
      h.foot('l', [0.13, 0.05 * Math.max(0, step), 0.1], 0, 0.3);
      h.foot('r', [-0.13, 0.05 * Math.max(0, -step), -0.12], 0, 0.3);
      const rustle = 0.02 * Math.sin(t * 19) * (going ? 1 : 0.15);
      h.grasp('l', [0.13 + 0.16 * peek, 0.62 - 0.1 * peek + rustle, 0.36], [-0.08 + 0.3 * peek, 1, 0.05], [-0.7, 0, 0.7]);
      h.grasp('r', [-0.1 - 0.17 * peek, 0.64 - 0.1 * peek - rustle, 0.38], [0.08 - 0.3 * peek, 1, 0.05], [0.7, 0, 0.7]);
      h.look(0.75 * Math.sin((u - 0.8) * 4.4) * peek, 0.1);
      if (now(u, dt, 2.7, 0.35) && going) h.sound('on-leaves', 0.22, 1.1);
      if (now(u, dt, 0.8) || now(u, dt, 5)) h.sound('on-leaves', 0.16, 1.5);
    };
  },

  /** They are listening. So she listens back. */
  Vesna: (h) => {
    const [foil, dark] = ['#dfe6ea', '#2a2c30'];
    h.put([rod(dark, [0, -0.1, 0], [0, 0.66, 0], 0.009, { finish: METAL }), hose('#a5703c', [[0, -0.1, 0], [0, -0.16, 0.0], [0, -0.19, 0.04], [0, -0.16, 0.075]], 0.014)], 'l');
    const n = 8;
    // Foil side out. It can be turned inside out, against rays from above.
    const dome = h.put(
      [
        sheet('#dfe6ea', (u, v) => [0.56 * v * Math.sin(u * TAU), -0.3 * v * v + 0.012 * Math.sin(u * 53 + v * 9) * v - 0.02 * v * Math.abs(Math.sin(u * n * Math.PI)), 0.56 * v * Math.cos(u * TAU)], 24, 5, { finish: [0.16, 0.95], thick: 0.01 }),
        ...Array.from({ length: n }, (_, i) => rod(dark, [0, -0.02, 0], [0.54 * Math.sin((i / n) * TAU), -0.3, 0.54 * Math.cos((i / n) * TAU)], 0.005, { sides: 4 })),
        rod(foil, [0, 0, 0], [0, 0.09, 0], 0.012, { finish: CHROME }),
        ball(glow('#ff3322', 4), [0, 0.1, 0], 0.018)
      ],
      'l'
    );
    dome.position.set(0, 0.62, 0);
    h.put([pot(GOLD, [0, 0, 0], [[0.014, 0], [0.018, 0.1], [0.035, 0.2], [0.075, 0.29], [0.1, 0.31], [0.07, 0.285], [0.02, 0.2]], { turn: [-Math.PI / 2, 0, 0], finish: METAL })], 'Head').position.set(-0.075, 0.075, 0.0);
    h.put([rod(foil, [0, 0.17, -0.015], [0.015, 0.42, -0.04], 0.115, { end: 0.004, sides: 9, finish: [0.16, 0.95] })], 'Head');
    h.put([
      // Her files.
      box('#7d5028', [0.75, 0.2, 0.3], [0.46, 0.4, 0.36]),
      ...[0, 1, 2, 3, 4].map((i) => box(i % 2 ? '#f4efe2' : '#e8d9a8', [0.6 + i * 0.07, 0.43, 0.3], [0.045, 0.16, 0.28], { turn: [0, 0, 0.08 * (i - 2)] })),
      letters('#fbf6ea', 'THEM', [0.75, 0.22, 0.482], 0.14, { thick: 0.2 }),
      box('#3a3f45', [0.75, 0.57, 0.33], [0.3, 0.16, 0.14], { round: 0.02, finish: SATIN }),
      rod('#c9ced3', [0.67, 0.57, 0.4], [0.67, 0.57, 0.41], 0.05),
      ball(glow('#5cff6a', 3), [0.83, 0.6, 0.405], 0.013)
    ]);
    h.p.fist(0.95, 'l');
    h.p.fist(0.5, 'r');
    const horn: Hold = [[-0.2, 1.62, 0.1], [0.55, 0.45, 0.6], [0.85, -0.2, -0.2]];
    const hush: Hold = [[-0.02, 1.42, 0.22], [0.45, 0.9, 0], [0.3, 0, -1]];
    const high = (t: number): Hold => grip('l', [0.3, 1.5, 0.22], [0.1 + 0.12 * Math.sin(t * 1.1), 1, 0.25], [-0.6, 0, 0.8]);
    const over = grip('l', [0.12, 1.02, 0.2], [-0.12, 1, -0.05], [-0.6, 0, 0.8]);
    return (t, dt) => {
      const u = t % 11;
      const scared = rise(u, 5.3, 0.15) * (1 - rise(u, 9, 0.5));
      const peek = bump(u, 7.2, 1.4);
      h.crouch = scared * (1 - 0.35 * peek);
      h.left(moves(u, [[0, high(t)], [5.25, high(t)], [5.5, over], [9, over], [9.6, high(t)]]));
      h.right(moves(u, [[0, horn], [5.2, horn], [5.6, hush], [9, hush], [9.6, horn]]));
      // Dish up, roof down.
      dome.scale.y = curve(u, [[0, -1], [5.25, -1], [5.42, 1], [9.1, 1], [9.3, -1]]) || 0.01;
      dome.position.y = 0.62;
      h.body(0, 0, 0, (0.6 * Math.sin(t * 0.8)) * (1 - scared));
      h.bow(0.04, 0, -0.12 * (1 - scared));
      h.look(-0.25 * (1 - scared) + 0.9 * Math.sin((u - 7.2) * 4.5) * peek, 0.12 * (1 - scared) + 0.1 * peek);
      if (now(u, dt, 5.1)) h.sound('beep', 0.3, 0.7);
      if (now(u, dt, 5.35)) h.sound('umbrella', 0.3, 1.2);
      if (now(u, dt, 9.2)) h.sound('umbrella', 0.2, 1.4);
      if (now(u, dt, 0.6, 1.4) && u < 5) h.sound('radio', 0.07, 1.3);
    };
  },

  /** Two metres tall, and up on a stool. */
  Sven: (h) => {
    const [wood, fur] = ['#a5703c', '#2a2430'];
    const y = 0.5;
    h.put([
      rod(wood, [0, y - 0.05, 0], [0, y, 0], 0.23, { sides: 20 }),
      ...[0, 1, 2].map((i) => rod('#7d5028', [0.14 * Math.sin((i / 3) * TAU), y - 0.05, 0.14 * Math.cos((i / 3) * TAU)], [0.24 * Math.sin((i / 3) * TAU), 0, 0.24 * Math.cos((i / 3) * TAU)], 0.024)),
      ring('#7d5028', [0, 0.2, 0], 0.18, 0.014),
      // One slipper is not enough. The other one has missed.
      ball('#4f7fd0', [-0.95, 0.045, 0.5], 0.06, { size: [0.9, 0.7, 2], turn: [0, 0.8, 0] })
    ]);
    const slipper = (): Shape[] => [box('#f4efe2', [0, 0.16, 0], [0.09, 0.27, 0.02], { round: 0.01 }), ball('#4f7fd0', [0, 0.22, 0.03], 0.06, { size: [0.92, 1.35, 0.75] }), ball('#fbf6ea', [0, 0.25, 0.075], 0.024)];
    h.put(slipper(), 'r');
    const spider = h.put([
      ball(fur, [0, 0.13, -0.03], 0.1, { size: [1, 0.92, 1.1] }),
      ball(fur, [0, 0.13, 0.07], 0.07),
      ...[0.036, -0.036].flatMap((x) => [ball('#ffffff', [x, 0.165, 0.118], 0.034, { finish: GLOSS }), ball('#141414', [x * 0.9, 0.17, 0.147], 0.016, { finish: GLOSS })]),
      hose('#ffffff', [[-0.03, 0.1, 0.135], [0, 0.088, 0.142], [0.03, 0.1, 0.135]], 0.005),
      // Somebody has dressed it up.
      ball('#ff5a8a', [0.022, 0.232, 0.05], 0.022),
      ball('#ff5a8a', [-0.022, 0.232, 0.05], 0.022),
      ball('#ffd52e', [0, 0.232, 0.055], 0.011)
    ]);
    const legs = [0, 1].map((n) =>
      h.put(
        [0, 1, 2, 3].flatMap((i) =>
          [1, -1].flatMap((s) => {
            if ((i + (s > 0 ? 0 : 1)) % 2 !== n) return [];
            const a = -0.75 + i * 0.5;
            const [c, d] = [Math.cos(a) * s, Math.sin(a)];
            return [hose(fur, [[0.06 * c, 0.13, 0.02 + 0.06 * d], [0.17 * c, 0.23, 0.02 + 0.17 * d], [0.23 * c, 0.1, 0.02 + 0.23 * d], [0.26 * c, 0.005, 0.02 + 0.26 * d]], 0.011, { steps: 8, sides: 5 })];
          })
        )
      )
    );
    h.heights.eye = 2.2;
    h.heights.middle = 1.7;
    h.p.fist(0.95, 'r');
    h.p.fist(0.55, 'l');
    const bite: Hold = [[0.05, 1.68, 0.21], [-0.5, 0.8, 0], [-0.1, 0, -1]];
    const hug: Hold = [[-0.05, 1.42, 0.26], [-0.9, 0.35, 0.1], [0, 0, -1]];
    let a = 0.4;
    return (t, dt) => {
      const u = t % 10;
      // Runs a little, stops, looks, runs a little.
      const running = (u > 0.5 && u < 1.7) || (u > 2.4 && u < 3.9) || (u > 6.9 && u < 9.4);
      if (running) a += dt * 2.6;
      const jump = bump(u, 5, 0.45) + 0.6 * bump(u, 5.6, 0.35);
      const r = 0.72 - 0.12 * rise(u, 4.4, 0.4) * (1 - rise(u, 6.5, 0.4));
      const spot: Point = [r * Math.sin(a), 0.42 * jump, r * Math.cos(a)];
      const face = running ? a + Math.PI / 2 : a + Math.PI;
      spider.position.set(...spot);
      spider.rotation.set(running ? 0 : -0.4 * (jump ? 1 : 0.6), face, 0);
      legs.forEach((m, i) => {
        m.position.set(...spot);
        m.rotation.set(running ? 0.1 * Math.sin(t * 38 + i * Math.PI) : 0, face + (running ? 0.16 * Math.sin(t * 38 + i * Math.PI) : 0), 0);
      });
      const panic = rise(u, 4.95, 0.1) * (1 - rise(u, 6.7, 0.5));
      const shiver = 0.008 * Math.sin(t * 43);
      h.body(shiver, y + 0.2 * bump(u, 5.02, 0.32) + 0.12 * bump(u, 5.6, 0.3), 0, 0);
      const tip = 0.35;
      h.foot('l', [0.075, 0.07 * tip + 0.22 * bump(u, 5.02, 0.4), 0], tip, -0.15, [-0.25, 0, 1]);
      h.foot('r', [-0.075, 0.07 * tip + 0.12 * bump(u, 5.6, 0.4), 0], tip, -0.15, [0.25, 0, 1]);
      const up = grip('r', [-0.36, 1.98 + 0.05 * Math.sin(t * 21) * panic, 0.1], [0.05, 0.85, 0.5], [0.4, -0.2, 0.9]);
      h.right(up);
      h.left(moves(u, [[0, bite], [4.9, bite], [5, hug], [6.6, hug], [7.2, bite]]));
      // His eyes never leave it.
      const seen = Math.atan2(Math.sin(a), Math.cos(a));
      h.look(clamp(seen, -1.2, 1.2) * 0.75, -0.45);
      h.bow(0.12 - 0.22 * panic, clamp(seen, -1.2, 1.2) * 0.35, 0);
      if (running && now(t, dt, 0, 0.21)) h.sound('tick', 0.1, 1.8);
      if (now(u, dt, 5)) h.sound('squeak', 0.35, 1.3);
      if (now(u, dt, 5.05)) h.p.talk(1.2);
    };
  }
};
