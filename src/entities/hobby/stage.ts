import { again, ball, box, CHROME, cutout, GLOSS, glow, hose, METAL, pot, ring, rod, SATIN, Shape, sheet } from '../things';
import { bump, chance, clamp, curve, Hold, Idea, moves, now, rise } from './hobby';

const TAU = Math.PI * 2;
const GOLD = '#e0a92e';

/** Those who need an audience. */
export const STAGE: Record<string, Idea> = {
  /** Practises the entrance in front of a mirror, and the fastest finger in the valley. */
  Mara: (h) => {
    const oval = (s: Shape): Shape => again(s, [0, 1.06, 1.3], [-0.07, 0, 0], [1, 2.05, 1]);
    h.put([
      oval(rod('#e4edf0', [0, 0, -0.012], [0, 0, 0.012], 0.4, { finish: CHROME })),
      oval(ring(GOLD, [0, 0, 0], 0.41, 0.032, { turn: [Math.PI / 2, 0, 0], finish: METAL })),
      rod(GOLD, [0.5, 0, 1.3], [0.5, 1.15, 1.3], 0.022, { finish: METAL }),
      rod(GOLD, [-0.5, 0, 1.3], [-0.5, 1.15, 1.3], 0.022, { finish: METAL }),
      rod(GOLD, [0.5, 0.02, 1.02], [0.5, 0.02, 1.58], 0.024, { finish: METAL }),
      rod(GOLD, [-0.5, 0.02, 1.02], [-0.5, 0.02, 1.58], 0.024, { finish: METAL }),
      ball(GOLD, [0.5, 1.18, 1.3], 0.04, { finish: METAL }),
      ball(GOLD, [-0.5, 1.18, 1.3], 0.04, { finish: METAL })
    ]);
    const low: Hold = [[-0.4, 0.9, 0.1], [-0.1, -1, 0.25], [1, 0, 0]];
    const out: Hold = [[-0.13, 1.37, 0.5], [0.04, 0.02, 1], [1, 0, 0]];
    const kick: Hold = [[-0.13, 1.45, 0.45], [0.04, 0.45, 1], [1, 0, 0]];
    const blow: Hold = [[-0.05, 1.42, 0.27], [0.05, 1, 0.12], [1, 0, 0]];
    const belt: Hold = [[0.3, 0.93, 0.1], [-0.55, -0.6, 0.6], [-0.7, 0, -0.7]];
    const brim: Hold = [[0.17, 1.72, 0.18], [-0.5, 0.35, 0.6], [-0.6, 0, -0.8]];
    return (t, dt) => {
      const u = t % 7;
      h.p.fist(0.95, 'r', u > 1.1 && u < 4 ? 0 : 0.35);
      const twitch = u < 1.6 ? 0.018 * Math.sin(t * 23) * rise(u, 0.5, 0.6) : 0;
      const r = moves(u, [[0, low], [1.6, low], [1.72, out], [1.86, out], [1.92, kick], [2.1, out], [2.16, kick], [2.35, out], [2.7, out], [3.1, blow], [3.9, blow], [4.3, low]]);
      h.right([[r[0][0], r[0][1] + twitch, r[0][2]], r[1], r[2]]);
      h.left(moves(u, [[0, belt], [4.6, belt], [5, brim], [6.1, brim], [6.6, belt]]));
      if (now(u, dt, 1.88) || now(u, dt, 2.12)) h.sound('pop', 0.35, 1.7);
      h.bow(curve(u, [[0, 0.05], [1.6, 0.1], [1.75, -0.06], [2.8, 0], [3.3, 0.1], [4.2, 0], [5, -0.1], [6.4, 0]]), curve(u, [[1.5, 0], [1.72, 0.22], [2.8, 0.2], [3.4, 0], [5, -0.25], [6.4, 0]]), curve(u, [[4.6, 0], [5, -0.12], [6.2, -0.12], [6.7, 0]]));
      h.look(curve(u, [[3, 0], [4.8, 0], [5.1, 0.35], [6.2, 0.35], [6.6, 0]]), curve(u, [[0, -0.12], [1.6, -0.18], [1.75, 0], [3.1, -0.12], [4, 0], [5, 0.1], [6.5, -0.1]]));
      h.stand(0.23, 0.02, 0.35);
    };
  },

  /** The band does not know yet, but the concert has begun. */
  Rike: (h) => {
    h.put([
      box('#26262c', [-0.85, 0.32, -0.1], [0.62, 0.62, 0.34], { round: 0.03 }),
      box('#3c3d46', [-0.85, 0.27, 0.075], [0.52, 0.42, 0.012]),
      ring('#15151a', [-0.85, 0.27, 0.085], 0.15, 0.022, { turn: [Math.PI / 2, 0, 0], finish: SATIN }),
      ball('#15151a', [-0.85, 0.27, 0.07], 0.06, { size: [1, 1, 0.5], finish: SATIN }),
      box(GOLD, [-0.85, 0.53, 0.075], [0.52, 0.07, 0.016], { finish: METAL }),
      ...[0, 1, 2, 3].map((i) => rod('#17171b', [-1.03 + i * 0.09, 0.53, 0.08], [-1.03 + i * 0.09, 0.53, 0.11], 0.018)),
      ball(glow('#ff3322', 5), [-0.64, 0.53, 0.085], 0.014),
      hose('#17171b', [[-0.6, 0.15, 0.05], [-0.3, 0.02, 0.5], [0.3, 0.015, 0.75], [0.12, 0.02, 0.5]], 0.014)
    ]);
    const stand = h.put([
      pot('#2c2c33', [0, 0, 0], [[0.16, 0], [0.15, 0.02], [0.03, 0.035], [0, 0.036]], { finish: SATIN }),
      rod('#b9bec4', [0, 0.02, 0], [0, 1.19, 0], 0.014, { finish: METAL }),
      rod('#26262c', [0, 1.17, 0], [0, 1.31, -0.05], 0.02, { end: 0.025 }),
      ball('#c9ced3', [0, 1.35, -0.063], 0.042, { finish: METAL }),
      ring('#ee429a', [0, 1.31, -0.05], 0.028, 0.008, { turn: [-0.35, 0, 0] })
    ]);
    h.p.fist(0.95, 'l', 0, 0.95);
    return (t) => {
      const beat = t * 2.3;
      const u = beat % 20;
      const long = rise(u, 11, 0.8) * (1 - rise(u, 16.5, 1));
      const bang = (1 - long) * Math.abs(Math.sin(beat * Math.PI)) ** 1.5;
      const tilt = -0.3 * long;
      stand.position.set(0, 0, 0.42);
      stand.rotation.x = tilt + 0.05 * bang;
      h.body(0, -0.05 * bang, -0.13 * long);
      h.stand(0.2, 0.05, 0.3);
      h.bow(0.34 * bang - 0.42 * long, 0.12 * Math.sin(beat * Math.PI * 0.5) * (1 - long), 0);
      h.look(0, -0.25 * bang + 0.3 * long);
      const y = 1.17;
      h.grasp('r', [-0.01, y * Math.cos(tilt), 0.42 + y * Math.sin(tilt) + 0.13 * long], [0, 1, -0.2], [0.7, 0, 0.7]);
      const up = 0.5 + 0.5 * Math.sin(beat * Math.PI);
      const pump: Hold = [[0.36, 1.32 + 0.24 * up, 0.16], [0.1, 1, 0.1], [0, 0, 1]];
      const wide: Hold = [[0.68, 1.45, -0.08], [1, 0.6, 0], [0, 0.4, 1]];
      h.left(moves(long, [[0, pump], [1, wide]]));
    };
  },

  /** Zero viewers, but the light is good. */
  Nico: (h) => {
    h.put([rod('#d9dcdf', [0, -0.02, 0], [0, 0.86, 0], 0.011, { finish: METAL }), rod('#26262c', [0, -0.1, 0], [0, 0.09, 0], 0.021)], 'r');
    const phone = h.put(
      [box('#17171b', [0, 0, 0], [0.18, 0.014, 0.095], { finish: SATIN }), box(glow('#7fd8ff', 1.6), [0, -0.009, 0], [0.16, 0.004, 0.08]), ring(glow('#fff3df', 4), [0, -0.012, 0], 0.15, 0.014), rod('#26262c', [0, 0, 0], [0, 0.02, 0.15], 0.008)],
      'r'
    );
    phone.position.y = 0.88;
    phone.rotation.x = 0.12;
    const wave = (t: number): Hold => [[0.44 + 0.11 * Math.sin(t * 11), 1.6, 0.16], [0.25 * Math.sin(t * 11), 1, 0], [0, 0.05, 1]];
    const peace: Hold = [[0.15, 1.5, 0.21], [-0.45, 1, 0.1], [0, 0.1, 1]];
    h.p.fist(0.95, 'r');
    const there: Hold = [[0.46, 1.42, 0.06], [0.9, 0.2, -0.3], [0, 0, 1]];
    const chin: Hold = [[0.05, 1.36, 0.22], [-0.7, 0.7, 0], [0, 0, -1]];
    return (t, dt) => {
      const u = t % 9;
      const two = u > 2.3 && u < 4.6;
      h.p.fist(two ? 0.95 : 0.1, 'l', 0, 0);
      h.left(moves(u, [[0, wave(t)], [2.1, wave(t)], [2.5, peace], [4.3, peace], [4.7, there], [6.3, there], [6.7, chin], [8.3, chin], [8.8, wave(t)]]));
      const turn = curve(u, [[0, 0], [2.4, -0.25], [4.4, 0.3], [6.4, 0.2], [8.4, 0]]);
      h.body(0, 0, 0, turn);
      const lift = 0.05 * Math.sin(t * 1.7);
      h.grasp('r', [-0.24, 1.18 + lift, 0.36], [-0.12, 0.62 + lift, 0.78], [0.5, -0.6, 0.6]);
      h.look(-0.2, 0.12);
      h.bow(-0.05, 0, curve(u, [[2.2, 0], [2.6, 0.16], [4.4, 0.16], [4.8, -0.12], [6.3, -0.12], [6.8, 0]]));
      if (now(u, dt, 0.1) || now(u, dt, 4.8)) h.p.talk(2);
      if (now(u, dt, 3.4)) h.sound('ui', 0.25, 1.5);
    };
  },

  /** The dance floor is a road, but the bass does not mind. */
  Zuri: (h) => {
    const [pink, cyan, sun] = ['#ff2f92', '#23d5ec', '#ffd52e'];
    const black = '#1b1a22';
    h.put([
      box('#2a2638', [0, 0.92, 0.66], [1.56, 0.06, 0.52]),
      box('#221f2e', [0, 0.45, 0.88], [1.5, 0.88, 0.05]),
      rod('#8d929b', [0.72, 0, 0.46], [0.72, 0.9, 0.46], 0.02, { finish: METAL }),
      rod('#8d929b', [-0.72, 0, 0.46], [-0.72, 0.9, 0.46], 0.02, { finish: METAL }),
      box(black, [0, 0.98, 0.66], [0.3, 0.07, 0.4]),
      ...[0, 1, 2, 3, 4, 5].map((i) => rod([pink, cyan, sun][i % 3], [-0.08 + (i % 3) * 0.08, 1.01, 0.74 - Math.floor(i / 3) * 0.1], [-0.08 + (i % 3) * 0.08, 1.045, 0.74 - Math.floor(i / 3) * 0.1], 0.016)),
      box(black, [0.45, 0.975, 0.66], [0.48, 0.05, 0.44]),
      box(black, [-0.45, 0.975, 0.66], [0.48, 0.05, 0.44]),
      rod('#d9dcdf', [0.65, 1.03, 0.82], [0.55, 1.035, 0.64], 0.008, { finish: METAL }),
      rod('#d9dcdf', [-0.25, 1.03, 0.82], [-0.35, 1.035, 0.64], 0.008, { finish: METAL }),
      box(glow(pink, 1.8), [0, 0.91, 0.915], [1.5, 0.022, 0.012]),
      box(glow(cyan, 1.8), [0, 0.03, 0.915], [1.5, 0.022, 0.012])
    ]);
    const disc = h.put([
      rod('#101014', [0, 0, 0], [0, 0.014, 0], 0.17, { finish: GLOSS }),
      rod(glow(pink, 1.5), [0, 0.012, 0], [0, 0.018, 0], 0.055),
      box('#ffffff', [0.03, 0.02, 0], [0.04, 0.004, 0.02]),
      ring('#3a3a44', [0, 0.012, 0], 0.11, 0.004, { finish: GLOSS })
    ]);
    disc.position.set(0.45, 1.003, 0.63);
    const other = h.same(disc);
    other.position.set(-0.45, 1.003, 0.63);
    // Two loudspeakers that jump.
    const speaker = (x: number): Shape[] => [
      box(black, [x, 0.6, 0.7], [0.46, 1.2, 0.42], { round: 0.03 }),
      ring('#4a4a58', [x, 0.34, 0.915], 0.16, 0.02, { turn: [Math.PI / 2, 0, 0] }),
      ring('#4a4a58', [x, 0.83, 0.915], 0.13, 0.02, { turn: [Math.PI / 2, 0, 0] })
    ];
    h.put([...speaker(1.1), ...speaker(-1.1)]);
    const cones = h.put([1.1, -1.1].flatMap((x) => [ball(glow(cyan, 1.2), [x, 0.34, 0], 0.13, { size: [1, 1, 0.4] }), ball(glow(pink, 1.2), [x, 0.83, 0], 0.1, { size: [1, 1, 0.4] })]));
    const bars = [0, 1, 2].map((k) => h.put([0, 1, 2, 3].map((i) => box(glow([pink, sun, cyan][(i + k) % 3], 1.7), [-0.62 + (i * 3 + k) * 0.113, 0.3, 0], [0.075, 0.6, 0.014]))));
    return (t, dt) => {
      const beat = t * 2.1;
      const kick = Math.abs(Math.cos(beat * Math.PI)) ** 3;
      const u = beat % 16;
      const drop = rise(u, 11.2, 0.6) * (1 - rise(u, 15, 0.8));
      cones.position.z = 0.9 + 0.035 * kick;
      bars.forEach((b, i) => {
        b.position.set(0, 0.12, 0.912);
        b.scale.y = 0.2 + 0.85 * chance(Math.floor(beat * 4) + i * 7);
      });
      const hop = drop * 0.16 * Math.abs(Math.sin(beat * Math.PI));
      h.body(0, -0.06 * kick * (1 - drop) + hop, 0.14, 0.12 * Math.sin(beat * Math.PI * 0.5));
      if (hop < 0.01) h.stand(0.2, 0.14, 0.3);
      const scratch = Math.sin(t * 13) * (Math.sin(t * 2.4) > 0 ? 1 : 0.2);
      disc.rotation.y = scratch * 0.55;
      other.rotation.y = -t * 5;
      h.left(moves(drop, [[0, [[0.38 + 0.05 * scratch, 1.045, 0.44 + 0.03 * scratch], [0, -0.15, 1], [0, -1, 0]]], [1, [[0.42, 1.92, 0.18], [0.1, 1, 0], [0, 0, 1]]]]));
      const ear: Hold = [[-0.17, 1.63, 0.04], [0.1, 0.9, -0.3], [1, 0, 0]];
      h.right(moves(drop, [[0, ear], [1, [[-0.42, 1.92, 0.18], [-0.1, 1, 0], [0, 0, 1]]]]));
      h.bow(0.08 + 0.12 * kick * (1 - drop), 0, 0.1 * Math.sin(beat * Math.PI));
      h.look(0.18 * (1 - drop), (-0.3 + 0.16 * kick) * (1 - drop));
      if (now(beat % 16, dt * 2.1, 8.5)) h.sound('scratch', 0.3);
    };
  },

  /** To rob, or not to rob. The robot has no lines. */
  Idris: (h) => {
    h.put([box('#8a5a30', [-0.1, 0.21, 0.42], [0.52, 0.42, 0.42]), box('#6d4422', [-0.1, 0.36, 0.42], [0.54, 0.05, 0.44]), box('#6d4422', [-0.1, 0.06, 0.42], [0.54, 0.05, 0.44])]);
    const [grey, orange] = ['#aeb4b8', '#e06a24'];
    const skull = h.put(
      [
        box(grey, [0, 0.13, 0], [0.24, 0.2, 0.24], { round: 0.05, finish: METAL }),
        box(orange, [0, 0.245, 0], [0.2, 0.04, 0.2], { round: 0.02, finish: SATIN }),
        box('#2a2c30', [0, 0.15, 0.115], [0.2, 0.075, 0.02]),
        ball(glow('#ff3a22', 4), [0.05, 0.15, 0.125], 0.024),
        ball('#40161a', [-0.05, 0.15, 0.125], 0.024, { finish: GLOSS }),
        box(grey, [0, 0.035, 0.05], [0.16, 0.05, 0.13], { finish: METAL }),
        ...[-0.05, -0.017, 0.017, 0.05].map((x) => box('#2a2c30', [x, 0.045, 0.118], [0.014, 0.045, 0.008])),
        rod('#5a5e63', [0.08, 0.25, 0], [0.13, 0.42, -0.02], 0.007, { finish: METAL }),
        ball(glow('#ff3a22', 3), [0.13, 0.43, -0.02], 0.016),
        hose('#c23a2a', [[0.03, 0.02, -0.06], [0.05, -0.08, -0.08], [0.02, -0.14, -0.05]], 0.009),
        hose('#2f62c4', [[-0.03, 0.02, -0.06], [-0.05, -0.06, -0.1], [-0.08, -0.12, -0.06]], 0.009)
      ],
      'r'
    );
    const breast: Hold = [[0.05, 1.37, 0.26], [-0.8, 0.3, 0], [0, 0, -1]];
    const wide: Hold = [[0.66, 1.5, 0.2], [0.9, 0.35, 0.2], [0, 0.8, 0.5]];
    const brow: Hold = [[0.02, 1.83, 0.2], [-0.9, 0.3, 0], [0, 0, 1]];
    return (t, dt) => {
      const u = t % 11;
      h.foot('r', [-0.1, 0.42, 0.4], 0, 0.1, [-0.2, 0, 1]);
      h.foot('l', [0.16, 0, -0.12], 0, 0.5);
      h.right([[-0.34, 1.28 + 0.02 * Math.sin(t * 1.4), 0.55], [-0.1, 0, 1], [0.1, 1, 0]]);
      // It lies on the open hand and looks back at him.
      skull.position.set(0.02, 0.03, 0.03);
      skull.rotation.set(0, 0, -Math.PI / 2);
      skull.rotateY(Math.PI + 0.35 + 0.12 * Math.sin(t * 1.1));
      h.left(moves(u, [[0, breast], [3, breast], [3.6, wide], [6, wide], [6.5, brow], [8.6, brow], [9.2, breast]]));
      h.look(curve(u, [[0, -0.42], [3.1, -0.42], [3.7, 0.5], [6, 0.5], [6.6, 0], [8.6, 0], [9.3, -0.42]]), curve(u, [[0, 0], [6.2, 0.05], [6.7, 0.5], [8.6, 0.5], [9.2, 0]]));
      h.bow(curve(u, [[0, 0.02], [6.2, 0], [6.7, -0.3], [8.6, -0.3], [9.2, 0.02]]), curve(u, [[3, 0], [3.7, 0.3], [6, 0.3], [6.6, 0]]));
      if (now(u, dt, 0.4) || now(u, dt, 3.6)) h.p.talk(2.2);
    };
  },

  /** Has got the chair and the cat. Now for the laugh. */
  Casimir: (h) => {
    const [red, dark] = ['#a5182a', '#5c0f1c'];
    const arm = (x: number): Shape[] => [
      box(red, [x, 0.42, -0.3], [0.17, 0.52, 0.68], { round: 0.05 }),
      rod(red, [x, 0.68, -0.62], [x, 0.68, 0.05], 0.1),
      ball(GOLD, [x, 0.68, 0.06], 0.085, { size: [1, 1, 0.35], finish: METAL })
    ];
    h.put([
      box(red, [0, 0.4, -0.3], [0.7, 0.18, 0.66], { round: 0.06 }),
      box(dark, [0, 0.21, -0.3], [0.78, 0.22, 0.68], { round: 0.03 }),
      box(red, [0, 0.98, -0.76], [0.92, 1.25, 0.2], { round: 0.09, turn: [-0.12, 0, 0] }),
      again(ball(red, [0, 0, 0], 0.36), [0, 1.6, -0.84], [0, 0, 0], [1.28, 0.62, 0.32]),
      ...[0, 1, 2, 3, 4, 5].map((i) => ball(GOLD, [-0.24 + (i % 3) * 0.24, 1.0 + Math.floor(i / 3) * 0.34, -0.655 - Math.floor(i / 3) * 0.042], 0.022, { finish: METAL })),
      ball(GOLD, [0, 1.86, -0.86], 0.055, { finish: METAL }),
      ...arm(0.47),
      ...arm(-0.47),
      ...[0.4, -0.4].flatMap((x) => [0, -0.62].map((z) => rod(GOLD, [x, 0.12, z], [x * 1.12, 0, z * 1.04], 0.035, { end: 0.02, finish: METAL })))
    ]);
    // The cat has heard better ones.
    const white = '#f7f4ee';
    const cat = h.put([
      ball(white, [0.02, 0.76, 0.02], 0.13, { size: [1.75, 0.95, 1] }),
      ball(white, [0.19, 0.72, 0.09], 0.055),
      ball(white, [0.24, 0.72, -0.02], 0.055),
      ring('#d8262c', [0.215, 0.83, 0.03], 0.055, 0.014, { turn: [0, 0, 0.7] }),
      ball(GOLD, [0.24, 0.79, 0.085], 0.018, { finish: METAL })
    ]);
    const head = h.put([
      ball(white, [0, 0, 0], 0.092, { size: [0.95, 0.9, 1] }),
      rod(white, [0, 0.05, 0.05], [0.01, 0.135, 0.062], 0.035, { end: 0.003 }),
      rod(white, [0, 0.05, -0.05], [0.01, 0.135, -0.062], 0.035, { end: 0.003 }),
      ball(glow('#8dff5a', 1.6), [0.078, 0.02, 0.034], 0.018, { size: [0.6, 0.7, 1] }),
      ball(glow('#8dff5a', 1.6), [0.078, 0.02, -0.034], 0.018, { size: [0.6, 0.7, 1] }),
      ball('#ee8a9a', [0.09, -0.012, 0], 0.01)
    ]);
    const tail = h.put([hose(white, [[0, 0, 0], [-0.1, 0.04, 0.03], [-0.17, 0.14, 0.05], [-0.16, 0.25, 0.04]], 0.024)]);
    h.lap([0.05, -0.14, -0.36], cat, head, tail);
    h.habit('sit');
    h.heights.eye = 1.35;
    h.heights.middle = 0.95;
    const claw: Hold = [[0.5, 1.45, 0.2], [0.1, 1, 0.35], [-0.5, 0.2, 0.6]];
    const rest: Hold = [[0.45, 0.8, 0.0], [0, -0.1, 1], [0, -1, 0]];
    const cough: Hold = [[0.05, 1.27, 0.12], [-0.8, 0.5, 0], [0, 0, -1]];
    return (t, dt) => {
      const u = t % 11;
      const laugh = rise(u, 5, 0.4) * (1 - rise(u, 8, 0.25));
      const choke = rise(u, 8.1, 0.2) * (1 - rise(u, 9.9, 0.4));
      const stroke = (u % 1.5) / 1.5;
      const k = curve(stroke, [[0, 0], [0.65, 1], [0.8, 1], [1, 0]]);
      h.right([[0.14 - 0.3 * k, 0.93 - 0.01 * k + 0.06 * bump(stroke, 0.66, 0.34), 0.07], [0.8, -0.25, 0.3], [0, -1, 0]]);
      h.left(moves(u, [[0, rest], [5, rest], [5.4, claw], [7.9, claw], [8.2, cough], [9.8, cough], [10.3, rest]]));
      h.body(0, 0, -0.04);
      h.bow(0.06 - 0.3 * laugh + 0.05 * Math.sin(t * 26) * laugh + choke * (0.35 + 0.12 * Math.sin(t * 16)), 0, 0);
      h.look(0.12 * (1 - laugh), -0.15 * (1 - laugh) + 0.35 * laugh - 0.3 * choke);
      head.position.set(0.25, 0.89, 0.035);
      head.rotation.set(0, -0.35 + 0.9 * laugh + 0.5 * choke, 0.05 + 0.2 * laugh);
      tail.position.set(-0.18, 0.72, 0.02);
      tail.rotation.set(0.35 * Math.sin(t * 1.9), 0, 0.2 * Math.sin(t * 1.3));
      if (now(u, dt, 5.1)) h.p.talk(2.8);
    };
  },

  /** Nobody has understood a word. Louder, then. */
  Goran: (h) => {
    h.put([box('#a5703c', [0, 0.16, 0], [0.62, 0.32, 0.5]), box('#7d5028', [0, 0.28, 0], [0.64, 0.05, 0.52]), box('#7d5028', [0, 0.05, 0], [0.64, 0.05, 0.52])]);
    const [red, cream] = ['#d8262c', '#fff1d6'];
    h.put(
      [
        pot(red, [0, 0.09, 0.02], [[0.035, -0.1], [0.045, 0.05], [0.07, 0.16], [0.12, 0.27]], { turn: [Math.PI / 2, 0, 0], finish: SATIN }),
        pot(cream, [0, 0.09, 0.02], [[0.12, 0.27], [0.165, 0.34], [0.172, 0.345], [0.12, 0.275]], { turn: [Math.PI / 2, 0, 0], finish: SATIN }),
        pot('#2a2c30', [0, 0.09, 0.02], [[0.115, 0.26], [0.03, 0.1], [0, 0.1]], { turn: [Math.PI / 2, 0, 0] }),
        rod('#2a2c30', [0, 0.09, -0.1], [0, 0.09, -0.13], 0.045, { end: 0.05 }),
        box('#2a2c30', [0, 0, 0.0], [0.034, 0.13, 0.045])
      ],
      'r'
    );
    const wave = h.put([ring(glow('#fff3c8', 1.15), [0, 0, 0], 0.17, 0.011, { turn: [Math.PI / 2, 0, 0] })], 'along');
    const next = h.same(wave, 'along');
    const fist = (t: number): Hold => [[0.45, 1.84 + 0.07 * Math.sin(t * 13), 0.12], [0.05, 1, 0.15], [-0.4, 0, 1]];
    const tap: Hold = [[0.12, 1.44, 0.37], [-0.55, 0.6, 0.35], [-1, -0.2, 0]];
    const shrug: Hold = [[0.58, 1.3, 0.16], [0.8, 0.1, 0.6], [0, 1, 0]];
    h.p.fist(0.95);
    return (t, dt) => {
      const u = t % 9;
      const shout = u < 4.2 ? 1 : 0;
      h.body(0, 0.32, 0);
      h.foot('l', [0.13, 0, 0.05], 0, 0.3);
      h.foot('r', [-0.13, 0, -0.04], 0, 0.3);
      const mouth: Hold = [[-0.1, 1.55, 0.27], [0.12, 0.05, 1], [1, 0, -0.12]];
      // Is it on? He looks into it.
      const peer: Hold = [[-0.05, 1.22, 0.36], [0.03, 1, -0.32], [1, 0, 0]];
      h.right(moves(u, [[0, mouth], [4.3, mouth], [4.8, peer], [7.4, peer], [8, mouth]]));
      h.left(moves(u, [[0, fist(t)], [4.3, fist(t)], [5, tap], [6.6, tap], [7, shrug], [7.8, shrug], [8.5, fist(t)]]));
      // It was on.
      const back = rise(u, 6.7, 0.08) * (1 - rise(u, 7.2, 0.6));
      h.bow(shout * (0.1 + 0.06 * Math.sin(t * 13)) + 0.28 * rise(u, 4.4, 0.5) * (1 - rise(u, 6.7, 0.08)) - 0.35 * back, 0.1 * Math.sin(t * 1.7) * shout);
      h.look(0, 0.05 - 0.4 * rise(u, 4.4, 0.5) * (1 - rise(u, 6.7, 0.08)) + 0.3 * back);
      [wave, next].forEach((w, i) => {
        const k = (t * 1.5 + i / 2) % 1;
        w.visible = shout > 0 && k > 0.05;
        w.position.set(-0.08, 1.65, 0.75 + k * 0.85);
        w.scale.setScalar(clamp(0.8 + k * 1.7, 0, 3));
      });
      if (now(u, dt, 0.05) || now(u, dt, 2.1)) {
        h.sound('toot', 0.22, 0.8);
        h.p.talk(1.8);
      }
      if (now(u, dt, 5.3, 0.35) && u < 6.5) h.sound('on-metal', 0.12, 1.6);
      if (now(u, dt, 6.7)) h.sound('toot', 0.3, 0.6);
    };
  },

  /** The carpet, the rope, the camera. Only the audience is late. */
  Femi: (h) => {
    const [red, rope] = ['#c4122f', '#8c0f26'];
    const posts: [number, number][] = [
      [0.86, -0.75],
      [0.86, 1.25],
      [-0.86, -0.75],
      [-0.86, 1.25]
    ];
    h.put([
      sheet((i) => (i === 0 || i === 5 ? GOLD : red), (u, v) => [0.68 - u * 1.36, 0.018 + 0.006 * Math.sin(v * 21), -1.15 + v * 3], 6, 14),
      ...posts.flatMap(([x, z]) => [
        pot(GOLD, [x, 0, z], [[0.13, 0], [0.12, 0.025], [0.03, 0.05], [0.022, 0.08], [0.022, 0.86], [0.03, 0.88]], { finish: METAL, sides: 12 }),
        ball(GOLD, [x, 0.93, z], 0.05, { finish: METAL })
      ]),
      ...[0.86, -0.86].map((x) => hose(rope, [[x, 0.84, -0.73], [x, 0.62, -0.2], [x, 0.56, 0.25], [x, 0.62, 0.7], [x, 0.84, 1.23]], 0.028)),
      ...[0, 1, 2].map((i) => rod('#2a2c30', [0, 1.3, 2.25], [Math.sin((i / 3) * TAU + 0.5) * 0.42, 0, 2.25 + Math.cos((i / 3) * TAU + 0.5) * 0.42], 0.016)),
      box('#2a2c30', [0, 1.4, 2.25], [0.24, 0.17, 0.14], { round: 0.02 }),
      rod('#17171b', [0, 1.39, 2.2], [0, 1.39, 2.06], 0.055, { finish: SATIN }),
      rod('#8fc7e8', [0, 1.39, 2.06], [0, 1.39, 2.052], 0.045, { finish: GLOSS }),
      box('#d9dcdf', [0, 1.54, 2.22], [0.15, 0.1, 0.05], { finish: METAL })
    ]);
    const flash = h.put([ball(glow('#ffffff', 9), [0, 0, 0], 0.1, { size: [1.5, 1, 0.5] })]);
    flash.position.set(0, 1.54, 2.17);
    const hip: Hold = [[0.3, 1.09, 0.03], [-0.35, -0.5, 0.75], [-1, 0, 0]];
    const neck: Hold = [[0.13, 1.72, -0.1], [-0.8, 0.4, -0.2], [0, 0.1, 1]];
    const sky: Hold = [[0.42, 2.1, 0.22], [0.45, 1, 0.1], [-0.4, 0, 1]];
    const kiss: Hold = [[0.03, 1.62, 0.25], [-0.3, 1, 0.1], [0, 0, -1]];
    const blown: Hold = [[0.22, 1.5, 0.66], [0, 0.5, 1], [0, 1, -0.3]];
    const right = ([p, f, n]: Hold): Hold => [[-p[0], p[1], p[2]], [-f[0], f[1], f[2]], [-n[0], n[1], n[2]]];
    const poses: [Hold, Hold, number, number, number][] = [
      [hip, right(hip), 0.25, 0, 0.1],
      [neck, right(hip), -0.45, -0.16, 0.3],
      [hip, right(sky), 0.35, 0.14, 0.05],
      [neck, right(neck), 0, 0, 0.12],
      [blown, right(hip), 0.1, 0.06, 0]
    ];
    return (t, dt) => {
      const long = 1.35;
      const n = Math.floor(t / long);
      const u = (t % long) / long;
      const [a, b] = [poses[(n + 4) % 5], poses[n % 5]];
      const k = rise(u, 0, 0.3);
      let l = b[0];
      // First to the lips, then out into the world.
      if (n % 5 === 4) l = moves(u, [[0, kiss], [0.35, kiss], [0.55, blown]]);
      h.left(moves(k, [[0, a[0]], [1, l]]));
      h.right(moves(k, [[0, a[1]], [1, b[1]]]));
      h.body(0, 0, 0.25, a[2] + (b[2] - a[2]) * k);
      h.bow(-0.08, 0, a[3] + (b[3] - a[3]) * k);
      h.look(-(a[2] + (b[2] - a[2]) * k) * 0.8, a[4] + (b[4] - a[4]) * k);
      h.p.fist(0.9, 'r', n % 5 === 2 ? 0 : 0.9);
      const lit = bump(u, 0.5, 0.14);
      flash.visible = lit > 0;
      flash.scale.setScalar(0.3 + 1.6 * lit);
      if (now(u, dt / long, 0.5)) h.sound('tink', 0.3, 1.5);
      h.stand(0.17, -0.02, 0.35);
    };
  }
};
