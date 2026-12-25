import { again, ball, box, CHROME, GLOSS, glow, hose, letters, METAL, Point, pot, ring, rod, SATIN, Shape, sheet, strip } from '../things';
import { bump, chance, clamp, curve, grip, Hold, Idea, moves, now, rise } from './hobby';

const TAU = Math.PI * 2;
const GOLD = '#e0a92e';

/** A chair of planks. `y`: how high one sits. */
const chair = (wood: string, y: number): Shape[] => [
  box(wood, [0, y - 0.025, -0.3], [0.46, 0.05, 0.46]),
  ...[0.19, -0.19].flatMap((x) => [
    rod(wood, [x, 0, -0.1], [x, y - 0.03, -0.12], 0.022),
    rod(wood, [x, 0, -0.52], [x, y + 0.56, -0.58], 0.022),
  ]),
  box(wood, [0, y + 0.48, -0.572], [0.44, 0.12, 0.025]),
  box(wood, [0, y + 0.28, -0.555], [0.44, 0.09, 0.025])
];

/** Flames that lick upwards from a place; `tall` and `wide` in metres. The mesh dances when it is stretched. */
const flames = (at: Point, tall: number, wide: number, n: number): Shape[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU;
    const r = i ? wide * 0.55 : 0;
    const k = i ? 0.55 + 0.35 * chance(i) : 1;
    return pot(glow(i % 3 === 1 ? '#ffc13a' : i % 3 ? '#ff5a14' : '#ff8a1e', 4), [at[0] + r * Math.sin(a), at[1], at[2] + r * Math.cos(a)], [[wide * 0.24 * k, 0], [wide * 0.42 * k, tall * 0.22 * k], [wide * 0.24 * k, tall * 0.55 * k], [0.002, tall * k]], { sides: 7, turn: [0.12 * Math.cos(a), 0, -0.12 * Math.sin(a)] });
  });

/** Those who make themselves at home. */
export const HOME: Record<string, Idea> = {
  /** Tea time, wherever that may be. The sugar pot has a pin. */
  Ilse: (h) => {
    const [wood, light, china, blue] = ['#7d4a26', '#a5673a', '#f7f4ee', '#2f62c4'];
    const runner = (x: number): Shape =>
      hose(
        wood,
        [-0.55, -0.28, 0, 0.28, 0.55].map((a): Point => [x, 1.142 - 1.12 * Math.cos(a), -0.28 + 1.12 * Math.sin(a)]),
        0.022
      );
    h.put(
      [
        runner(0.25),
        runner(-0.25),
        box(light, [0, 0.385, -0.27], [0.54, 0.04, 0.5]),
        box('#c4322a', [0, 0.415, -0.27], [0.46, 0.05, 0.42], { round: 0.025 }),
        ...[0.25, -0.25].flatMap((x) => [
          rod(wood, [x, 0.05, -0.07], [x * 1.08, 0.64, -0.06], 0.022),
          rod(wood, [x, 0.05, -0.47], [x * 1.04, 1.2, -0.72], 0.024),
          box(light, [x * 1.12, 0.655, -0.29], [0.075, 0.03, 0.54])
        ]),
        ...[-2, -1, 0, 1, 2].map((i) => rod(light, [i * 0.09, 0.42, -0.54], [i * 0.09, 1.14, -0.7], 0.014)),
        box(wood, [0, 1.18, -0.715], [0.58, 0.15, 0.04], { turn: [-0.2, 0, 0] })
      ],
      'along',
      false
    );
    const [x, z] = [0.78, 0.05];
    h.put([
      pot(light, [x, 0, z], [[0.15, 0], [0.13, 0.03], [0.03, 0.06], [0.03, 0.5], [0.05, 0.53]]),
      rod(light, [x, 0.53, z], [x, 0.555, z], 0.27, { sides: 24 }),
      ring(china, [x, 0.557, z], 0.18, 0.02),
      // The pot, with roses.
      ball(china, [x - 0.02, 0.67, z], 0.11, { size: [1, 0.92, 1], finish: GLOSS }),
      ball(china, [x - 0.02, 0.775, z], 0.05, { size: [1, 0.5, 1], finish: GLOSS }),
      ball(GOLD, [x - 0.02, 0.81, z], 0.016, { finish: METAL }),
      hose(china, [[x - 0.1, 0.65, z + 0.03], [x - 0.17, 0.7, z + 0.06], [x - 0.2, 0.77, z + 0.075]], 0.018, { finish: GLOSS }),
      ring(china, [x + 0.1, 0.68, z - 0.04], 0.05, 0.012, { turn: [Math.PI / 2, 0, 0], finish: GLOSS }),
      ...[0, 1, 2, 3, 4, 5].map((i) => ball(i % 2 ? '#d8262c' : blue, [x - 0.02 + 0.108 * Math.sin(i * 1.05), 0.68 + 0.03 * (i % 3) - 0.03, z + 0.108 * Math.cos(i * 1.05)], 0.016)),
      // One lump or two?
      ball('#4c5b34', [x + 0.09, 0.6, z + 0.15], 0.045, { size: [1, 1.15, 1], finish: SATIN }),
      ...[-0.02, 0.0, 0.02].map((y) => ring('#33401f', [x + 0.09, 0.6 + y, z + 0.15], 0.045, 0.004)),
      rod('#8d929b', [x + 0.09, 0.64, z + 0.15], [x + 0.09, 0.675, z + 0.15], 0.016, { finish: METAL }),
      ring(GOLD, [x + 0.12, 0.665, z + 0.15], 0.018, 0.003, { turn: [Math.PI / 2, 0, 0], finish: METAL }),
      ...[0, 1, 2].map((i) => rod('#b9772f', [x - 0.13 + i * 0.035, 0.565 + i * 0.012, z + 0.17 - i * 0.01], [x - 0.13 + i * 0.035, 0.577 + i * 0.012, z + 0.17 - i * 0.01], 0.032))
    ]);
    h.put([pot(china, [0.035, -0.03, 0.045], [[0.022, 0], [0.034, 0.012], [0.045, 0.045], [0.048, 0.062], [0.044, 0.06], [0, 0.05]], { finish: GLOSS }), ring('#8a4a1c', [0.035, 0.021, 0.045], 0.02, 0.021), ring(china, [0.005, 0.0, 0.03], 0.018, 0.005, { turn: [Math.PI / 2, 0.9, 0], finish: GLOSS }), ring(blue, [0.035, 0.022, 0.045], 0.046, 0.003)], 'r');
    h.put([pot(china, [-0.035, 0, 0.05], [[0, 0], [0.05, 0.004], [0.085, 0.018], [0.082, 0.022], [0, 0.01]], { turn: [0, 0, Math.PI / 2], finish: GLOSS }), ring(blue, [-0.054, 0, 0.05], 0.078, 0.003, { turn: [0, 0, Math.PI / 2] })], 'l');
    h.habit('sit');
    h.heights.eye = 1.15;
    h.heights.middle = 0.8;
    h.p.fist(0.8, 'r', 0.6);
    h.p.fist(0.1, 'l');
    h.gun([0.05, 0.62, -0.02], [-1, 0, 0], [0, 0, 1]);
    const rest = grip('r', [-0.13, 0.83, 0.07], [0, 1, 0], [0.5, 0, 0.85]);
    const sip = grip('r', [-0.075, 1.08, 0.035], [0.05, 0.85, -0.5], [0.75, 0.2, 0.5]);
    return (t, dt) => {
      const u = t % 8;
      h.rock(-0.1 + 0.1 * Math.sin(t * 2.1), 1.12, -0.28);
      h.right(moves(u, [[0, rest], [2.6, rest], [3.4, sip], [4.8, sip], [5.5, rest]]));
      h.left([[0.16, 0.76, 0.07], [-0.45, 0, 0.9], [0, 1, 0]]);
      const sipping = rise(u, 2.8, 0.6) * (1 - rise(u, 4.7, 0.5));
      h.look(curve(u, [[0, 0.35], [2.4, 0.35], [3, 0], [5.2, 0], [6, -0.3], [7.4, -0.3], [8, 0.35]]), 0.12 * sipping);
      h.bow(-0.05 + 0.05 * sipping);
      if (now(u, dt, 5.6)) h.sound('on-china', 0.12, 1.2);
    };
  },

  /** The bathroom has no walls. It has a mirror, though. */
  Haru: (h) => {
    const [white, blue] = ['#f4f6f5', '#7cc7de'];
    const z = 0.62;
    h.put([
      pot(white, [0, 0, z], [[0.16, 0], [0.13, 0.05], [0.085, 0.2], [0.085, 0.62], [0.16, 0.72]], { finish: GLOSS }),
      pot(white, [0, 0.7, z], [[0.16, 0], [0.27, 0.06], [0.31, 0.14], [0.32, 0.17], [0.3, 0.175], [0.25, 0.1], [0, 0.06]], { finish: GLOSS, sides: 28 }),
      pot(blue, [0, 0.775, z], [[0.255, 0.03], [0, 0.031]], { finish: GLOSS, sides: 24 }),
      hose('#c9ced3', [[0, 0.84, z + 0.27], [0, 0.99, z + 0.27], [0, 1.02, z + 0.2], [0, 0.97, z + 0.14]], 0.017, { finish: CHROME }),
      rod('#c9ced3', [0.09, 0.88, z + 0.27], [0.09, 0.93, z + 0.27], 0.022, { finish: CHROME }),
      rod('#c9ced3', [-0.09, 0.88, z + 0.27], [-0.09, 0.93, z + 0.27], 0.022, { finish: CHROME }),
      // The mirror, with bulbs, like the stars have.
      rod('#8d929b', [0, 0, z + 0.36], [0, 1.4, z + 0.36], 0.018, { finish: METAL }),
      rod('#e4edf0', [0, 1.62, z + 0.36], [0, 1.62, z + 0.335], 0.25, { finish: CHROME, sides: 28 }),
      ring('#d2506e', [0, 1.62, z + 0.345], 0.265, 0.028, { turn: [Math.PI / 2, 0, 0], finish: GLOSS }),
      ...Array.from({ length: 10 }, (_, i) => ball(glow('#ffe2a8', 3), [0.265 * Math.sin((i / 10) * TAU), 1.62 + 0.265 * Math.cos((i / 10) * TAU), z + 0.315], 0.02)),
      // Always bring a friend.
      ball('#ffd21f', [0.15, 0.845, z - 0.02], 0.05, { size: [1.2, 0.8, 1], finish: GLOSS }),
      ball('#ffd21f', [0.185, 0.9, z - 0.02], 0.034, { finish: GLOSS }),
      ball('#ff7a1c', [0.222, 0.896, z - 0.02], 0.014, { size: [1.4, 0.5, 1], finish: GLOSS })
    ]);
    h.put([rod('#2f8f7a', [0, -0.05, 0], [0, 0.13, 0], 0.008, { finish: GLOSS }), box(white, [0, 0.12, 0.016], [0.014, 0.045, 0.02])], 'r');
    h.put([pot('#d2506e', [0, -0.045, 0.01], [[0.036, 0], [0.038, 0.09], [0.034, 0.09], [0.032, 0.02], [0, 0.02]], { finish: GLOSS })], 'l');
    const foam = h.put([ball(white, [0, 0.01, 0.112], 0.026), ball(white, [0.03, 0.0, 0.106], 0.021), ball(white, [-0.028, -0.004, 0.106], 0.023), ball(white, [0.008, -0.024, 0.108], 0.022), ball(white, [-0.012, -0.044, 0.102], 0.013)], 'Head');
    const spray = h.put(Array.from({ length: 12 }, (_, i) => ball('#e6f7fb', [(chance(i) - 0.5) * 0.06, -0.4 * (i / 12) ** 2 - 0.02, 0.36 * (i / 12)], 0.011 + 0.008 * chance(i * 3), { finish: GLOSS })), 'along', false);
    h.p.fist(0.95);
    const low = grip('l', [0.24, 1.08, 0.3], [0, 1, 0], [-0.4, 0, 0.9]);
    const drink = grip('l', [0.045, 1.53, 0.2], [-0.1, 0.55, -0.85], [-0.8, 0.3, 0.3]);
    return (t, dt) => {
      const u = t % 11;
      const brush = u < 5.6 ? 1 : 0;
      const s = Math.sin(t * 27) * 0.022 * brush;
      const scrub = grip('r', [-0.15 + s, 1.44 + 0.015 * Math.sin(t * 2.6), 0.22], [0.86, 0.3, -0.35], [0.1, 0.75, 0.65]);
      const down = grip('r', [-0.3, 1.05, 0.3], [0.2, 1, 0.2], [0.4, 0, 0.9]);
      h.right(moves(u, [[0, scrub], [5.6, scrub], [6.1, down], [10.4, down], [11, scrub]]));
      h.left(moves(u, [[0, low], [5.8, low], [6.3, drink], [6.8, drink], [7.2, low]]));
      // Head back, and the whole valley can hear it.
      const gargle = rise(u, 6.9, 0.3) * (1 - rise(u, 8.2, 0.2));
      const spit = rise(u, 8.25, 0.25) * (1 - rise(u, 9.2, 0.4));
      h.bow(0.05 - 0.12 * gargle + 0.75 * spit, 0, 0);
      h.look(0.05 * Math.sin(t * 27) * gargle + 0.3 * Math.sin(u * 2.2) * rise(u, 9.5, 0.3), 0.5 * gargle - 0.25 * spit + 0.06 * Math.sin(t * 34) * gargle);
      foam.visible = u > 0.8 && u < 8.5;
      foam.scale.setScalar(0.6 + 0.5 * rise(u, 0.8, 4) + 0.06 * Math.sin(t * 27) * brush);
      spray.visible = u > 8.45 && u < 9.05;
      spray.position.set(0, 1.27, 0.36);
      spray.scale.setScalar(clamp((u - 8.4) * 6));
      if (now(u, dt, 7)) h.sound('blub', 0.35, 1.3);
      if (now(u, dt, 7.6)) h.sound('blub', 0.35, 1.5);
      if (now(u, dt, 8.5)) h.sound('splat', 0.18, 1.5);
      h.stand(0.13, 0, 0.25);
    };
  },

  /** Knits a scarf. It has been finished for a while. */
  Vik: (h) => {
    const [pink, rose] = ['#ff6fae', '#c92f73'];
    h.put([
      pot('#6e4a2c', [0, 0, -0.38], [[0.36, 0], [0.3, 0.1], [0.27, 0.5]], { sides: 14 }),
      pot('#d9b27a', [0, 0.5, -0.38], [[0.268, 0], [0.262, 0.035], [0, 0.036]], { sides: 14 }),
      ring('#a87c48', [0, 0.534, -0.38], 0.17, 0.006),
      ring('#a87c48', [0, 0.534, -0.38], 0.09, 0.006),
      strip([pink, pink, rose], [[0, 0.68, 0.24], [0, 0.64, 0.42], [0, 0.44, 0.62], [0, 0.1, 0.72], [0.02, 0.03, 0.95], [0.25, 0.03, 1.25], [0.05, 0.04, 1.6], [-0.4, 0.03, 1.5], [-0.62, 0.03, 1.1], [-0.95, 0.03, 0.9]], 0.26, 0.03)
    ]);
    // Between the needles and the lap.
    const cloth = h.put([strip([pink, pink, rose], [[0, 0, 0.02], [0, -0.35, 0.05], [0, -0.75, -0.02], [0, -1, -0.12]], 0.25, 0.028, 0.18)], 'along');
    const wool = h.put([ball(pink, [0, 0, 0], 0.13), ring(rose, [0, 0, 0], 0.128, 0.008, { turn: [0.4, 0, 0.3] }), ring(rose, [0, 0, 0], 0.128, 0.008, { turn: [1.3, 0.4, 0] }), ring(rose, [0, 0, 0], 0.128, 0.008, { turn: [0.2, 0, 1.4] })]);
    const thread = h.put([rod(rose, [0, 0, 0], [0, 1, 0], 0.005, { sides: 4 })]);
    h.put([rod('#e9e2cf', [0, -0.08, 0], [0, 0.34, 0], 0.011), ball('#e0442c', [0, -0.09, 0], 0.022)], 'l');
    h.put([rod('#e9e2cf', [0, -0.08, 0], [0, 0.34, 0], 0.011), ball('#e0442c', [0, -0.09, 0], 0.022)], 'r');
    h.p.fist(0.95);
    h.habit('sit');
    h.heights.eye = 1.4;
    h.heights.middle = 0.95;
    return (t) => {
      const u = t % 9;
      // One stitch was wrong. It will be sorry.
      const cross = rise(u, 6, 0.25) * (1 - rise(u, 7.6, 0.4));
      const k = t * 15 * (1 - cross);
      const y = 1.06 + 0.12 * cross;
      const shake = cross * 0.05 * Math.sin(t * 38);
      h.grasp('l', [0.13 + 0.012 * Math.sin(k), y + 0.03 * Math.sin(k) + shake, 0.27], [-0.62, 0.55 + 0.12 * Math.sin(k), 0.45], [-0.5, -0.4, 0.5]);
      h.grasp('r', [-0.13 - 0.012 * Math.sin(k), y - 0.03 * Math.sin(k) + shake, 0.27], [0.62, 0.55 - 0.12 * Math.sin(k), 0.45], [0.5, -0.4, 0.5]);
      cloth.position.set(0, y + 0.03 + shake, 0.34);
      cloth.scale.y = y + 0.03 + shake - 0.66;
      h.look(0, -0.42 + 0.1 * cross);
      h.bow(0.12 + 0.2 * cross, 0, 0.05 * Math.sin(t * 38) * cross);
      wool.position.set(0.72 + 0.05 * Math.sin(t * 1.3), 0.115, 0.75);
      wool.rotation.set(0, 0.4, -Math.sin(t * 1.3) * 0.5);
      h.stretch(thread, [wool.position.x, 0.23, 0.75], [0.12, y, 0.36]);
    };
  },

  /** Happy birthday to somebody. These candles were very cheap. */
  Dario: (h) => {
    const [pink, cream, mint] = ['#ff7eb0', '#fff4df', '#5fd0b4'];
    const z = 0.66;
    const spots = [0, 1, 2, 3, 4].map((i): Point => [0.12 * Math.sin((i / 5) * TAU), 1.135, z + 0.12 * Math.cos((i / 5) * TAU)]);
    h.put([
      rod('#7d4a26', [0, 0, z], [0, 0.74, z], 0.05),
      pot('#7d4a26', [0, 0, z], [[0.24, 0], [0.22, 0.03], [0.05, 0.06]]),
      pot(mint, [0, 0.46, z], [[0.47, 0], [0.42, 0.14], [0.4, 0.3], [0, 0.305]], { sides: 18 }),
      ...Array.from({ length: 9 }, (_, i) => ball(i % 2 ? '#ffd52e' : '#ff4f58', [0.435 * Math.sin(i * 0.7), 0.6, z + 0.435 * Math.cos(i * 0.7)], 0.03)),
      rod('#d9dcdf', [0, 0.768, z], [0, 0.78, z], 0.3, { finish: METAL, sides: 24 }),
      rod(pink, [0, 0.78, z], [0, 0.92, z], 0.25, { sides: 24 }),
      rod(cream, [0, 0.915, z], [0, 0.94, z], 0.255, { sides: 24 }),
      ...Array.from({ length: 14 }, (_, i) => ball(cream, [0.25 * Math.sin((i / 14) * TAU), 0.905 - 0.03 * (i % 2), z + 0.25 * Math.cos((i / 14) * TAU)], 0.03, { size: [0.9, 1.3, 0.9] })),
      rod(pink, [0, 0.94, z], [0, 1.04, z], 0.165, { sides: 20 }),
      rod(cream, [0, 1.035, z], [0, 1.055, z], 0.17, { sides: 20 }),
      ball('#d8262c', [0, 1.075, z], 0.03, { finish: GLOSS }),
      ...spots.map(([x, y, zz], i) => rod(['#ffd52e', '#5fa8ff', '#ff4f58', '#7be05a', '#c98bff'][i], [x, 1.05, zz], [x, y - 0.012, zz], 0.011)),
      // Balloons.
      ...([[0.5, 1.95, z + 0.1, '#ff4f58'], [0.72, 1.72, z - 0.05, '#ffd52e'], [0.42, 1.62, z + 0.22, '#5fa8ff']] as [number, number, number, string][]).flatMap(([x, y, zz, ink]) => [
        ball(ink, [x, y, zz], 0.16, { size: [1, 1.2, 1], finish: GLOSS }),
        rod(ink, [x, y - 0.2, zz], [x, y - 0.23, zz], 0.012, { end: 0.024 }),
        rod('#f4efe2', [x, y - 0.23, zz], [0.38, 0.75, z + 0.05], 0.004, { sides: 4 })
      ])
    ]);
    const flame = h.put([ball(glow('#ff9a2e', 7), [0, 0.02, 0], 0.017, { size: [1, 1.9, 1] })]);
    const fire = [flame, ...[1, 2, 3, 4].map(() => h.same(flame))];
    fire.forEach((f, i) => f.position.set(...spots[i]));
    const cheeks: Hold = [[0.09, 1.55, 0.2], [-0.2, 1, 0], [-0.8, 0, -0.6]];
    const knees: Hold = [[0.27, 0.95, 0.16], [-0.3, -1, 0.3], [-1, 0, -0.2]];
    const cheer: Hold = [[0.42, 1.95, 0.1], [0.25, 1, 0.1], [0, 0, 1]];
    return (t, dt) => {
      const u = t % 8;
      const blow = rise(u, 1.3, 0.2) * (1 - rise(u, 2.5, 0.2));
      const deep = rise(u, 0.4, 0.7) * (1 - rise(u, 1.25, 0.12));
      fire.forEach((f, i) => {
        // One after the other goes out, and one after the other is back.
        const out = u > 1.6 + i * 0.17 && u < 4.4 + i * 0.28;
        f.visible = !out;
        f.scale.set(1, (0.9 + 0.25 * Math.sin(t * 23 + i * 2)) * (1 - 0.6 * blow), 1);
        f.rotation.x = 0.9 * blow;
        if (now(u, dt, 4.4 + i * 0.28)) h.sound('tink', 0.25, 1 + i * 0.12);
      });
      h.hands(moves(u, [[0, knees], [2.6, knees], [2.95, cheer], [4.3, cheer], [4.9, cheeks], [7, cheeks], [7.6, knees]]));
      h.bow(-0.22 * deep + 0.38 * blow + 0.12 * rise(u, 4.7, 0.3) * (1 - rise(u, 7, 0.5)), 0, 0);
      h.look(0.28 * Math.sin((u - 1.6) * 5) * blow, -0.12 - 0.15 * rise(u, 4.4, 0.2) * (1 - rise(u, 7, 0.4)));
      const hop = u > 2.9 && u < 4.2 ? 0.09 * Math.abs(Math.sin((u - 2.9) * 9)) : 0;
      h.body(0, hop, 0);
      if (!hop) h.stand(0.15, 0, 0.25);
      if (now(u, dt, 1.45)) h.sound('swing', 0.3, 0.7);
      if (now(u, dt, 3)) h.p.talk(1.2);
    };
  },

  /** Dinner for one. The cook is not here either. */
  Tadeo: (h) => {
    const [linen, red] = ['#f8f4ea', '#b3202c'];
    const [y, z] = [0.7, 0.42];
    h.put([
      ...chair('#6d4422', 0.42),
      // A tablecloth down to the shins.
      box(linen, [0, y, z], [0.92, 0.03, 0.62], { round: 0.01 }),
      ...[1, -1].map((s) => sheet(linen, (u, v) => [s * (0.46 + 0.05 * v + 0.012 * Math.sin(u * 25) * v), y - v * 0.42, z + (u - 0.5) * 0.62], 10, 2)),
      sheet((i, j) => (j === 2 ? red : linen), (u, v) => [(0.5 - u) * 0.92, y - v * 0.42, z + 0.31 + 0.05 * v + 0.012 * Math.sin(u * 32) * v], 14, 4),
      // By candle light.
      pot(GOLD, [0.3, y + 0.01, z + 0.12], [[0.055, 0], [0.05, 0.01], [0.012, 0.03], [0.012, 0.14], [0.03, 0.16]], { finish: METAL, sides: 12 }),
      rod('#fff4df', [0.3, y + 0.17, z + 0.12], [0.3, y + 0.36, z + 0.12], 0.014),
      pot('#1f4a2c', [-0.32, y + 0.01, z + 0.16], [[0.04, 0], [0.042, 0.17], [0.015, 0.23], [0.015, 0.29], [0, 0.29]], { finish: GLOSS, sides: 12 }),
      box('#efe6cf', [-0.32, y + 0.1, z + 0.115], [0.05, 0.07, 0.012]),
      rod('#ffffff', [0, y + 0.016, z - 0.04], [0, y + 0.03, z - 0.04], 0.15, { finish: GLOSS, sides: 24 }),
      ring(GOLD, [0, y + 0.03, z - 0.04], 0.14, 0.004),
      // The chef recommends.
      rod('#c9ced3', [0, y + 0.03, z - 0.04], [0, y + 0.16, z - 0.04], 0.05, { finish: METAL }),
      rod('#d8432e', [0, y + 0.055, z - 0.04], [0, y + 0.135, z - 0.04], 0.0515),
      ...[0, 1, 2, 3, 4].map((i) => ball('#c96a2a', [0.024 * Math.sin(i * 1.3), y + 0.16, z - 0.04 + 0.024 * Math.cos(i * 1.3)], 0.015, { finish: GLOSS }))
    ]);
    const light = h.put([ball(glow('#ff9a2e', 7), [0.3, y + 0.39, z + 0.12], 0.015, { size: [1, 2, 1] })]);
    const lid = h.put([pot('#dfe4e8', [0, 0, 0], [[0.145, 0], [0.14, 0.02], [0.125, 0.09], [0.075, 0.145], [0, 0.155]], { finish: CHROME, sides: 24 }), ball('#dfe4e8', [0, 0.175, 0], 0.018, { finish: CHROME })], 'along');
    h.put([rod('#dfe4e8', [0, -0.05, 0], [0, 0.1, 0], 0.006, { finish: CHROME }), box('#dfe4e8', [0, 0.13, 0], [0.026, 0.06, 0.005], { finish: CHROME }), ball('#c96a2a', [0, 0.155, 0.01], 0.016, { finish: GLOSS })], 'r');
    h.habit('sit');
    h.heights.eye = 1.2;
    h.heights.middle = 0.85;
    h.p.fist(0.9);
    const onLid: Hold = [[0.05, y + 0.2, z - 0.06], [-0.3, -0.35, 0.9], [-0.2, -1, -0.2]];
    const lifted: Hold = [[0.38, 1.1, 0.26], [0.2, -0.35, 0.9], [0.1, -1, -0.2]];
    const snap: Hold = [[0.42, 1.4, 0.0], [0.05, 1, 0.1], [-0.6, 0, 0.8]];
    const fork = grip('r', [-0.22, 0.84, 0.2], [0.1, 1, 0.2], [0.4, 0, 0.9]);
    const stab = grip('r', [-0.1, 0.98, z - 0.14], [0.45, -0.85, 0.2], [0.3, 0, 0.9]);
    const bite = grip('r', [-0.13, 1.02, 0.1], [0.75, 0.65, -0.1], [0.3, 0.2, 0.9]);
    return (t, dt) => {
      const u = t % 12;
      const l = moves(u, [[0, onLid], [0.8, onLid], [1.6, lifted], [7.2, lifted], [7.6, snap], [9.6, snap], [10.2, lifted], [11.2, onLid]]);
      h.left(l);
      h.p.fist(u > 7.4 && u < 9.8 ? 0.4 : 0.9, 'l', u > 7.4 && u < 9.8 ? 0 : 0.9);
      // The lid stays in the air of the table while he waves for the waiter.
      const held = u < 7.2 || u > 10.2;
      const at = held ? l[0] : lifted[0];
      if (held) lid.position.set(at[0], at[1] - 0.18, at[2] + 0.02);
      else lid.position.set(0.4, 0.72, z - 0.06);
      lid.rotation.z = held ? -0.35 * rise(u, 0.9, 0.6) * (1 - rise(u, 10.4, 0.7)) : 0;
      h.right(moves(u, [[0, fork], [3.4, fork], [3.9, stab], [4.3, stab], [4.9, bite], [5.8, bite], [6.4, fork]]));
      const shock = rise(u, 1.6, 0.2) * (1 - rise(u, 3, 0.5));
      const yuck = rise(u, 5.4, 0.3) * (1 - rise(u, 7, 0.4));
      h.bow(0.1 - 0.22 * shock + 0.18 * rise(u, 2.6, 0.4) * (1 - rise(u, 4, 0.4)) - 0.12 * yuck);
      h.look(0.45 * Math.sin(t * 13) * yuck + curve(u, [[7.4, 0], [7.9, 0.7], [9, 0.7], [9.5, -0.6], [10.4, -0.6], [11, 0]]), -0.28 * (1 - rise(u, 7.2, 0.4)));
      light.position.x = 0.002 * Math.sin(t * 31);
      if (now(u, dt, 1.2)) h.sound('tink', 0.25, 0.8);
      if (now(u, dt, 7.9) || now(u, dt, 8.5)) h.sound('tick', 0.3, 1.4);
      if (now(u, dt, 8)) h.p.talk(1.6);
    };
  },

  /** An old family recipe. Whose family is not known. */
  Hedda: (h) => {
    const [iron, slime] = ['#2a2c30', '#7fd61e'];
    const z = 0.68;
    h.put([
      pot(iron, [0, 0.24, z], [[0, 0], [0.18, 0.02], [0.32, 0.14], [0.36, 0.3], [0.32, 0.44], [0.35, 0.48], [0.32, 0.485], [0.3, 0.42], [0, 0.415]], { sides: 22, finish: SATIN }),
      ring(iron, [0.36, 0.6, z], 0.06, 0.014, { turn: [Math.PI / 2, 0, 0] }),
      ring(iron, [-0.36, 0.6, z], 0.06, 0.014, { turn: [Math.PI / 2, 0, 0] }),
      pot(glow(slime, 1.15), [0, 0.655, z], [[0.305, 0], [0, 0.002]], { finish: GLOSS, sides: 22 }),
      ...[0, 1, 2, 3, 4, 5, 6].map((i) => ball(['#77736c', '#918b80', '#625f5a'][i % 3], [0.45 * Math.sin((i / 7) * TAU), 0.07, z + 0.45 * Math.cos((i / 7) * TAU)], 0.105, { size: [1.15, 0.8, 1], turn: [0, i, 0] })),
      rod('#5a3a1f', [-0.3, 0.04, z - 0.2], [0.28, 0.1, z + 0.22], 0.04),
      rod('#5a3a1f', [0.3, 0.04, z - 0.2], [-0.28, 0.1, z + 0.22], 0.04),
      // What goes in.
      pot('#b98a4e', [0.72, 0, 0.35], [[0.14, 0], [0.19, 0.2], [0.17, 0.2], [0, 0.12]], { sides: 12 }),
      ball('#d8432e', [0.68, 0.2, 0.32], 0.06),
      ball('#e8e2d0', [0.78, 0.2, 0.37], 0.05),
      hose('#c97a4e', [[0.7, 0.19, 0.42], [0.72, 0.3, 0.46], [0.66, 0.36, 0.5], [0.62, 0.3, 0.52]], 0.014)
    ]);
    const fire = h.put(flames([0, 0.03, z], 0.36, 0.42, 7));
    const bubbles = [0, 1, 2, 3].map((i) => (i ? null : h.put([ball(glow('#a5f23c', 1.2), [0, 0, 0], 0.055, { finish: GLOSS })])));
    for (let i = 1; i < 4; i++) bubbles[i] = h.same(bubbles[0]!);
    // One metre long, and then stretched to what is needed.
    const spoon = h.put([rod('#b98a4e', [0, 0.06, 0], [0, 1.16, 0], 0.019, { end: 0.015 }), ball('#b98a4e', [0, 0.02, 0], 0.065, { size: [1, 1.2, 0.5] })], 'along');
    const boot = h.put([
      rod('#7a4a24', [0, 0.02, 0], [0, 0.24, 0], 0.055, { end: 0.062 }),
      ball('#7a4a24', [0, 0.02, 0.05], 0.062, { size: [0.95, 0.85, 1.9] }),
      box('#2a1c10', [0, -0.045, 0.045], [0.11, 0.03, 0.24]),
      ...[0, 1, 2].map((i) => rod('#f2e2b8', [-0.03, 0.08 + i * 0.045, 0.062 - i * 0.004], [0.03, 0.08 + i * 0.045, 0.062 - i * 0.004], 0.007)),
      ball(glow(slime, 1.1), [0.02, 0.0, 0.14], 0.03, { size: [1, 0.6, 1] }),
      ball(glow(slime, 1.1), [-0.03, 0.2, 0.05], 0.022)
    ]);
    h.p.fist(0.95);
    return (t, dt) => {
      const u = t % 13;
      const a = u * 2.6;
      const lift = rise(u, 5.6, 0.7) * (1 - rise(u, 8, 0.6));
      const taste = rise(u, 9.2, 0.6) * (1 - rise(u, 11, 0.6));
      const stir = (1 - lift) * (1 - taste);
      // Where the spoon's end is, and where the hands hold it.
      const low: Point = [0.17 * Math.sin(a) * stir + 0.05 * lift + 0.02 * taste, 0.6 + 0.62 * lift + 0.81 * taste, z + 0.16 * Math.cos(a) * stir - 0.12 * lift - 0.56 * taste];
      const top: Point = [low[0] * 0.45 - 0.02 - 0.3 * lift - 0.36 * taste, low[1] + 0.56 - 0.38 * lift - 0.62 * taste, low[2] - 0.34 - 0.18 * lift + 0.28 * taste];
      const way: Point = [top[0] - low[0], top[1] - low[1], top[2] - low[2]];
      const long = Math.hypot(...way);
      h.stretch(spoon, low, [low[0] + way[0] / long, low[1] + way[1] / long, low[2] + way[2] / long]);
      h.grasp('r', top, way, [0.7, 0, 0.7]);
      const rub: Hold = [[0.12, 0.98 + 0.05 * Math.sin(t * 7), 0.2 + 0.02 * Math.cos(t * 7)], [-0.9, 0.1, 0.2], [0, 0, -1]];
      const oh: Hold = [[0.08, 1.4, 0.22], [-0.6, 0.8, 0], [0, 0, -1]];
      const help = grip('l', [low[0] + way[0] * 0.66, low[1] + way[1] * 0.66, low[2] + way[2] * 0.66], way, [-0.7, 0, 0.7]);
      h.left(moves(u, [[0, help], [6, help], [6.6, oh], [7.8, oh], [8.6, help], [9.4, help], [10, rub], [12, rub], [12.7, help]]));
      boot.visible = u > 5.6 && u < 8.6;
      boot.position.set(low[0], low[1] - 0.17, low[2] + 0.02);
      boot.rotation.set(0.12 * Math.sin(t * 3), 0.7 + 0.4 * Math.sin(t * 1.4), 0.18 * Math.sin(t * 3.7));
      fire.scale.y = 0.9 + 0.16 * Math.sin(t * 17) + 0.1 * Math.sin(t * 27);
      fire.position.x = 0.012 * Math.sin(t * 21);
      bubbles.forEach((b, i) => {
        const k = (t * 0.8 + i * 0.27) % 1;
        const n = Math.floor(t * 0.8 + i * 0.27) * 4 + i;
        b!.position.set((chance(n) - 0.5) * 0.4, 0.655 + 0.05 * k, z + (chance(n + 50) - 0.5) * 0.4);
        b!.scale.setScalar(k > 0.92 ? 0.01 : 0.2 + k);
      });
      h.bow(0.2 * stir + 0.08, 0.1 * Math.sin(a) * stir, 0);
      h.look(0, -0.3 * stir - 0.1 * lift + 0.2 * rise(u, 10.2, 0.4) * taste);
      h.stand(0.17, 0, 0.3);
      if (now(u, dt, 1.2, 1.7)) h.sound('blub', 0.3, 0.8);
      if (now(u, dt, 5.9)) h.sound('slip', 0.25, 0.7);
      if (now(u, dt, 8.4)) h.sound('splat', 0.25, 0.8);
      if (now(u, dt, 9.9)) h.sound('munch', 0.3);
    };
  },

  /** The line has been dead for eleven years. That does not stop her. */
  Carla: (h) => {
    const [red, dark] = ['#d8262c', '#8f1720'];
    const [x, z] = [-0.68, 0.12];
    h.put([
      ...[0, 1, 2].map((i) => rod('#7d4a26', [x, 0.7, z], [x + 0.19 * Math.sin((i / 3) * TAU), 0, z + 0.19 * Math.cos((i / 3) * TAU)], 0.017)),
      rod('#a5673a', [x, 0.7, z], [x, 0.73, z], 0.21, { sides: 20 }),
      sheet(
        (_, j) => (j === 3 ? '#e9b3c0' : '#f8f4ea'),
        (u, v) => {
          const [flat, hang] = [Math.min(v / 0.5, 1), Math.max(0, (v - 0.5) / 0.5)];
          const r = 0.215 * flat + 0.02 * hang * (1 + 1.2 * Math.sin(u * TAU * 8));
          return [x + r * Math.sin(u * TAU), 0.738 - 0.2 * hang, z + r * Math.cos(u * TAU)];
        },
        32,
        4
      ),
      // An old one, with a dial.
      box(red, [x, 0.765, z], [0.23, 0.05, 0.19], { round: 0.02, finish: GLOSS }),
      pot(red, [x, 0.785, z - 0.01], [[0.095, 0], [0.06, 0.07], [0, 0.072]], { finish: GLOSS, sides: 4, turn: [0, Math.PI / 4, 0] }),
      again(rod('#f4f6f5', [0, 0, 0], [0, 0.014, 0], 0.052, { finish: GLOSS }), [x, 0.82, z + 0.045], [0.75, 0, 0]),
      ...Array.from({ length: 8 }, (_, i) => again(ball('#141414', [0.035 * Math.sin(i * 0.7), 0.015, 0.035 * Math.cos(i * 0.7)], 0.008), [x, 0.82, z + 0.045], [0.75, 0, 0])),
      ...[0.06, -0.06].map((d) => box(dark, [x + d, 0.875, z - 0.01], [0.02, 0.05, 0.05], { finish: GLOSS })),
      // Secrets, volume one to three.
      box('#2f62c4', [x + 0.02, 0.025, z], [0.2, 0.05, 0.15]),
      box('#e0a92e', [x, 0.075, z + 0.01], [0.19, 0.05, 0.15], { turn: [0, 0.3, 0] })
    ]);
    const cord = h.put([
      hose(
        dark,
        Array.from({ length: 97 }, (_, i): Point => [0.022 * Math.sin((i / 8) * TAU), i / 96, 0.022 * Math.cos((i / 8) * TAU)]),
        0.006,
        { steps: 96, sides: 4 }
      )
    ]);
    h.put([rod(red, [0, -0.085, 0.012], [0, 0.085, 0.012], 0.018, { finish: GLOSS }), rod(red, [0.0, 0.085, 0.012], [0.035, 0.095, 0.0], 0.034, { finish: GLOSS }), rod(red, [0, -0.085, 0.012], [0.035, -0.095, 0.0], 0.034, { finish: GLOSS })], 'r');
    h.p.fist(0.9, 'r');
    h.p.fist(0.15, 'l');
    const ear = grip('r', [-0.135, 1.53, 0.05], [0.1, 0.93, -0.3], [0.35, 0.3, 0.9]);
    const hip: Hold = [[0.27, 0.98, 0.05], [-0.4, -0.55, 0.7], [-1, 0, 0]];
    const mouth: Hold = [[0.05, 1.43, 0.2], [-0.65, 0.75, 0.05], [0, 0, -1]];
    const secret: Hold = [[0.1, 1.47, 0.18], [-0.35, 0.9, 0.3], [-0.85, 0, 0.5]];
    const wave: Hold = [[0.42, 1.38, 0.22], [0.5, 0.5, 0.7], [0, 1, 0]];
    return (t, dt) => {
      const u = t % 12;
      h.right(ear);
      h.left(moves(u, [[0, hip], [2.4, hip], [2.6, mouth], [4.6, mouth], [5.1, secret], [8, secret], [8.5, wave], [10.6, wave], [11.4, hip]]));
      const gasp = rise(u, 2.4, 0.15) * (1 - rise(u, 4.4, 0.5));
      const hush = rise(u, 5, 0.3) * (1 - rise(u, 8, 0.4));
      const laugh = rise(u, 8.6, 0.3) * (1 - rise(u, 10.8, 0.4));
      h.bow(-0.2 * gasp + 0.16 * hush + (0.14 + 0.1 * Math.sin(t * 15)) * laugh, 0.12 * hush, 0.06);
      h.look(curve(u, [[4.8, 0], [5.2, 0.85], [5.9, 0.85], [6.2, -0.85], [6.9, -0.85], [7.2, 0]]), 0.1 * gasp + 0.06 * Math.sin(t * 6) * (1 - gasp) * (1 - hush) + 0.2 * laugh);
      h.body(0, 0.06 * bump(u, 2.4, 0.25), 0);
      h.stretch(cord, [x + 0.05, 0.78, z + 0.05], [-0.17, 1.42, 0.09]);
      if (now(u, dt, 0.3) || now(u, dt, 5.4)) h.p.talk(2);
      if (now(u, dt, 8.6)) h.p.talk(2);
      h.stand(0.15, 0, 0.3);
    };
  },

  /** It was THIS big. The stones have heard it before. */
  Otto: (h) => {
    const [bark, wood] = ['#5a3a1f', '#d9b27a'];
    const z = 1.05;
    const stone = (x: number, zz: number, r: number, ink: string): Shape[] => {
      const a = Math.atan2(x, zz);
      const turn: Point = [0, a + Math.PI, 0];
      const face = [ball('#ffffff', [0.36, 0.3, 0.82], 0.2), ball('#ffffff', [-0.36, 0.3, 0.82], 0.2), ball('#141414', [0.34, 0.3, 0.98], 0.1), ball('#141414', [-0.34, 0.3, 0.98], 0.1)];
      return [ball(ink, [x, r * 0.75, zz], r, { size: [1.05, 0.95, 0.95] }), ...face.map((g) => again(g, [x, r * 0.75, zz], turn, r))];
    };
    h.put([
      rod(bark, [-0.72, 0.21, -0.31], [0.72, 0.21, -0.31], 0.2, { sides: 14 }),
      ...[0.721, -0.721].flatMap((x) => [rod(wood, [x, 0.21, -0.31], [x * 1.004, 0.21, -0.31], 0.175, { sides: 14 }), ring('#a87c48', [x * 1.004, 0.21, -0.31], 0.1, 0.006, { turn: [0, 0, Math.PI / 2] })]),
      ...Array.from({ length: 9 }, (_, i) => ball(['#77736c', '#918b80', '#625f5a'][i % 3], [0.31 * Math.sin((i / 9) * TAU), 0.04, z + 0.31 * Math.cos((i / 9) * TAU)], 0.075, { size: [1.1, 0.8, 1] })),
      rod(bark, [-0.2, 0.04, z - 0.1], [0.12, 0.2, z + 0.02], 0.035),
      rod(bark, [0.2, 0.04, z - 0.08], [-0.1, 0.2, z + 0.02], 0.035),
      rod(bark, [0, 0.04, z + 0.22], [0.02, 0.2, z - 0.02], 0.035),
      // The audience. One of them has fallen asleep, but with stones you never know.
      ...stone(-0.62, 1.75, 0.16, '#8f8a82'),
      ...stone(0.02, 1.98, 0.2, '#a39d92'),
      ...stone(0.66, 1.72, 0.14, '#7a766f'),
      ball('#d8262c', [0.02, 0.35, 1.99], 0.14, { size: [1, 0.55, 1] }),
      ball('#f4efe2', [0.02, 0.45, 1.99], 0.045),
      rod('#2f62c4', [-0.62, 0.25, 1.76], [-0.62, 0.36, 1.77], 0.09, { end: 0.004 })
    ]);
    const fire = h.put(flames([0, 0.03, z], 0.62, 0.36, 7));
    h.habit('sit');
    h.gun([0.56, 0.42, 0.0], [0.04, 1, -0.3], [-1, 0, 0]);
    h.heights.eye = 1.25;
    h.heights.middle = 0.85;
    h.p.fist(0.12);
    return (t, dt) => {
      const u = t % 11;
      const wide = curve(u, [[0, 0.09], [0.8, 0.09], [1.1, 0.2], [2.4, 0.2], [2.7, 0.34], [4.2, 0.34], [4.5, 0.46], [6, 0.46], [6.3, 0.62], [8.4, 0.62], [9.4, 0.09]]);
      const k = (wide - 0.09) / 0.53;
      h.hands([[wide, 0.98 + 0.12 * k, 0.24 - 0.22 * k], [0.25 * k, 0.45, 0.9 - 0.35 * k], [-1, 0, 0.35 * k]]);
      const more = [1, 2.6, 4.4, 6.2].reduce((n, at) => n + bump(u, at, 0.35), 0);
      h.bow(0.12 - 0.12 * k + 0.12 * more, 0, 0);
      h.look(0.45 * Math.sin(u * 1.1), 0.05 + 0.12 * k);
      fire.scale.y = 0.9 + 0.16 * Math.sin(t * 15) + 0.1 * Math.sin(t * 26);
      fire.position.x = 0.012 * Math.sin(t * 19);
      if (now(u, dt, 0.9) || now(u, dt, 4.4)) h.p.talk(2.6);
      if (now(u, dt, 0.4, 0.9)) h.sound('sizzle', 0.06, 0.8);
    };
  },

  /** Beach weather. It is minus two, but the chair does not know that. */
  Runa: (h) => {
    const [a, b, wood] = ['#ff5a3c', '#fff4df', '#c99a5b'];
    const lean = -0.42;
    const lift: Point = [0, 0.13, 0.16];
    const cloth = strip([a, b], [[0, 1.2, -0.62], [0, 0.95, -0.55], [0, 0.62, -0.5], [0, 0.41, -0.4], [0, 0.375, -0.22], [0, 0.42, 0.04]], 0.5, 0.012, 0.085);
    h.put([
      again(cloth, lift, [lean, 0, 0]),
      ...[0.27, -0.27].flatMap((x) => [
        again(rod(wood, [x, 1.25, -0.64], [x, 0.14, -0.38], 0.02), lift, [lean, 0, 0]),
        rod(wood, [x, 0.02, 0.42], [x, 0.66, -0.66], 0.02),
        rod(wood, [x, 0.02, -0.75], [x, 0.56, -0.36], 0.018)
      ]),
      again(rod(wood, [-0.28, 1.23, -0.635], [0.28, 1.23, -0.635], 0.02), lift, [lean, 0, 0]),
      again(rod(wood, [-0.28, 0.42, 0.05], [0.28, 0.42, 0.05], 0.02), lift, [lean, 0, 0]),
      rod(wood, [-0.27, 0.03, -0.74], [0.27, 0.03, -0.74], 0.016),
      // A bucket for sand castles, and the castle.
      pot('#2f8fe0', [0.62, 0, 0.35], [[0.075, 0], [0.1, 0.17], [0.092, 0.17], [0, 0.03]], { sides: 14, finish: GLOSS }),
      ring('#ffd52e', [0.62, 0.17, 0.35], 0.1, 0.007),
      ...[0, 1, 2].map((i) => pot('#e3c88f', [0.55 + 0.16 * (i % 2), 0, 0.68 + i * 0.12], [[0.1, 0], [0.075, 0.16], [0, 0.161]], { sides: 10 })),
      rod('#7a5530', [0.55, 0.15, 0.68], [0.55, 0.32, 0.68], 0.004),
      box('#ff5a3c', [0.585, 0.295, 0.68], [0.07, 0.045, 0.004])
    ]);
    // The parasol against all that sun.
    const n = 16;
    h.put([
      rod('#f4efe2', [-0.72, 0, -0.62], [-0.5, 2.1, -0.5], 0.02),
      again(
        sheet((i) => (i % 2 ? a : b), (u, v) => [1.05 * v * Math.sin(u * TAU), 0.36 * (1 - v ** 1.7) - (v > 0.97 ? 0.03 * Math.abs(Math.sin(u * n * Math.PI)) : 0), 1.05 * v * Math.cos(u * TAU)], n, 4, { thick: 0.012 }),
        [-0.5, 1.78, -0.5],
        [0.06, 0, -0.1]
      ),
      ball('#ffd52e', [-0.46, 2.17, -0.48], 0.035)
    ]);
    h.put(
      [
        rod('#d9963e', [0, -0.09, 0], [0, 0.1, 0], 0.012, { end: 0.052 }),
        ball('#ff8ab8', [0, 0.14, 0], 0.062),
        ball('#fff4df', [0, 0.215, 0], 0.056),
        ball('#7a4a24', [0, 0.285, 0], 0.05),
        ball('#ff8ab8', [0, 0.345, 0], 0.044),
        ball('#d8262c', [0, 0.395, 0], 0.02, { finish: GLOSS }),
        rod('#fff4df', [0, 0.3, 0.02], [0.06, 0.42, 0.03], 0.008)
      ],
      'r'
    );
    const fan = h.put([rod('#7a4a24', [0, -0.05, 0], [0, 0.08, 0], 0.009), sheet((i) => (i % 2 ? '#2f8f7a' : '#7be0c8'), (u, v) => [(0.05 + 0.19 * v) * Math.sin((u - 0.5) * 2.3), 0.04 + (0.05 + 0.19 * v) * Math.cos((u - 0.5) * 2.3), 0.012 * (Math.round(u * 8) % 2)], 8, 1, { thick: 0.005 })], 'l');
    // She keeps forgetting the mask.
    const dab = h.put([ball('#ff8ab8', [0.0, 0.03, 0.155], 0.026, { size: [1.2, 1, 0.6] }), ball('#ff8ab8', [0.02, 0.0, 0.155], 0.014)], 'Head');
    h.habit('sit');
    h.heights.eye = 1.1;
    h.heights.middle = 0.75;
    h.p.fist(0.95);
    h.gun([0.36, 0.42, -0.12], [0, 1, -0.05], [0.3, 0, 1]);
    const rest = grip('r', [-0.32, 0.7, 0.14], [-0.1, 1, 0.15], [0.5, 0, 0.85]);
    const lick = grip('r', [-0.1, 0.92, 0.17], [0.15, 0.95, -0.35], [0.7, 0, 0.6]);
    return (t, dt) => {
      const u = t % 9;
      h.body(...lift, 0, lean);
      h.foot('l', [0.1, 0.1, 0.42], -0.5, 0.2);
      h.foot('r', [-0.14 - 0.02 * Math.sin(t * 2.2), 0.13, 0.4], -0.5, 0.3);
      h.right(moves(u, [[0, rest], [2, rest], [2.7, lick], [3.1, lick], [3.8, rest], [5.6, rest], [6.3, lick], [6.8, lick], [7.5, rest]]));
      const f = Math.sin(t * 9);
      h.grasp('l', [0.27, 1.0, 0.16], [-0.25 + 0.25 * f, 1, 0.05], [-0.2, 0, 1]);
      fan.rotation.y = 1.2;
      dab.visible = u > 2.8;
      dab.scale.setScalar(u > 6.5 ? 1.5 : 1);
      h.look(0.15 * Math.sin(t * 0.8), 0.18);
      h.bow(0.1 * (rise(u, 2.3, 0.4) * (1 - rise(u, 3.1, 0.5)) + rise(u, 5.9, 0.4) * (1 - rise(u, 6.8, 0.5))));
      if (now(u, dt, 2.8) || now(u, dt, 6.4)) h.sound('splat', 0.1, 1.9);
    };
  },

  /** The bed goes where he goes. */
  Mato: (h) => {
    const s = h.size;
    h.put([
      box('#3f6fb5', [0, 0.09, 0], [0.86, 0.16, 2.05], { round: 0.05 }),
      ...[-0.8, -0.4, 0, 0.4, 0.8].map((z) => box('#f1ede2', [0, 0.095, z], [0.87, 0.162, 0.07], { round: 0.05 })),
      box('#ffffff', [0, 0.235, -0.76], [0.66, 0.15, 0.4], { round: 0.07, turn: [0.12, 0, 0] })
    ]);
    const quilt = ['#d8433a', '#f2b632', '#2f8f7a', '#e8dfcc'];
    // Lies over him, and hangs down at the sides.
    const cover = h.put([
      sheet(
        (i, j) => quilt[(i + j * 3) % 4],
        (u, v) => {
          const x = 0.5 - u;
          const wide = Math.abs(x) * 2;
          const over = Math.cos(clamp((wide - 0.28) / 0.5) * Math.PI) * 0.5 + 0.5;
          const high = 0.36 - 0.1 * Math.sin(clamp((v - 0.15) / 0.62) * Math.PI) - 0.33 * rise(v, 0.86, 0.14);
          return [x * 1.12, 0.17 + high * over - 0.14 * clamp((wide - 0.8) / 0.2), -0.36 + v * 1.44];
        },
        10,
        12,
        { thick: 0.03 }
      )
    ]);
    // His bear.
    const fur = '#a8703c';
    h.put(
      [
        ball(fur, [0.25, 1.2 * s, 0.24], 0.1),
        ball(fur, [0.25, 1.35 * s, 0.25], 0.078),
        ball(fur, [0.19, 1.41 * s, 0.24], 0.03),
        ball(fur, [0.31, 1.41 * s, 0.24], 0.03),
        ball('#e3bd8a', [0.25, 1.33 * s, 0.315], 0.034),
        ball('#141414', [0.225, 1.37 * s, 0.322], 0.011, { finish: GLOSS }),
        ball('#141414', [0.275, 1.37 * s, 0.322], 0.011, { finish: GLOSS }),
        ball(fur, [0.19, 1.13 * s, 0.31], 0.042),
        ball(fur, [0.31, 1.13 * s, 0.31], 0.042)
      ],
      'along'
    );
    const zs = [0, 1, 2].map(() => h.put([letters(glow('#ffffff', 1.3), 'Z', [0, 0, 0], 0.3, { thick: 0.2, deep: 0.05 })]));
    const bubble = h.put([ball('#bfe6f5', [0, 0, 0], 0.07, { finish: GLOSS }), ball('#ffffff', [0.03, 0.035, 0.035], 0.016)], 'Head');
    h.heights.eye = 0.5;
    h.heights.middle = 0.35;
    h.gun([-0.34, 0.85, -0.1], [0, 1, 0], [-1, 0, 0]);
    return (t) => {
      const breath = Math.sin(t * 1.9);
      const u = t % 11;
      // Something tickles in the dream.
      const roll = 0.22 * bump(u, 7, 2);
      h.body(0, 0.31, 0.93 * s, 0, -Math.PI / 2, roll);
      cover.scale.y = 1 + 0.05 * breath;
      h.foot('l', [0.1, 0.02, 0.0], 0.3, 0.25);
      h.foot('r', [-0.1, 0.02, 0.0], 0.3, 0.25);
      h.left([[0.3, 1.17 * s, 0.36], [-0.8, 0.3, 0.1], [-0.1, 0, -1]]);
      const itch = bump(u, 7.2, 1.6);
      h.right([[-0.12 + 0.05 * itch, (1.05 + 0.42 * itch) * s, 0.3 + 0.02 * Math.sin(t * 20) * itch], [0.8, 0.4, -0.1], [0, -0.1, -1]]);
      h.look(0.25 + 0.2 * roll, 0);
      zs.forEach((z, i) => {
        const k = (t * 0.34 + i / 3) % 1;
        z.position.set(0.18 * Math.sin(k * 7 + i) + 0.25 * k, 0.7 + k * 1.3, -0.95 * s + 0.1 - 0.3 * k);
        z.scale.setScalar((0.35 + 0.75 * k) * clamp((1 - k) * 6) * clamp(k * 8));
        h.face(z);
      });
      bubble.position.set(0.0, 0.06, 0.2 * s);
      bubble.scale.setScalar(0.25 + 0.75 * (0.5 - 0.5 * breath));
    };
  }
};

