import * as THREE from 'three';
import type { MeleeId } from '../types/game';
import type { EntityLight } from '../world/materials';
import { again, ball, box, CHROME, cutout, GLOSS, hose, METAL, Point, pot, ring, rod, SATIN, Shape, thing, thingPaint } from './things';

/** On its back: what stood up on the lathe lies with its foot to the front. */
const FLAT: Point = [-Math.PI / 2, 0, 0];

/**
 * What the player hits people with, made of simple shapes like the things of the circus. The hand closes round the
 * middle of it: up is where the thumb points, and +z is the side that meets a face first.
 */
const CLUBS: Record<MeleeId, () => Shape[]> = {
  pan: () => [
    rod('#1b1a1d', [0, -0.11, 0], [0, 0.1, 0], 0.017, { end: 0.014, finish: SATIN }),
    rod('#55575e', [0, 0.1, 0], [0, 0.25, 0], 0.012, { finish: METAL }),
    ring('#55575e', [0, -0.125, 0], 0.014, 0.005, { turn: [Math.PI / 2, 0, 0], finish: METAL }),
    pot('#2a2b30', [0, 0.41, 0], [[0, -0.02], [0.135, -0.02], [0.152, -0.008], [0.176, 0.045], [0.171, 0.047], [0.14, -0.004], [0, -0.006]], { turn: FLAT, finish: METAL, sides: 28 }),
    // Where it has met foreheads before.
    pot('#484a52', [0.03, 0.44, 0.0212], [[0.045, 0], [0, 0.001]], { turn: [Math.PI / 2, 0, 0], finish: CHROME }),
    pot('#484a52', [-0.05, 0.36, 0.0212], [[0.028, 0], [0, 0.001]], { turn: [Math.PI / 2, 0, 0], finish: CHROME })
  ],
  trout: () => {
    const fin = (at: Point, turn: Point, k: number): Shape => cutout('#c97a5a', at, [[-0.05 * k, 0], [0.05 * k, 0], [0.02 * k, 0.075 * k], [-0.06 * k, 0.06 * k]], 0.008, { turn, finish: GLOSS });
    const eye = (z: number): Shape[] => [ball('#f3e6a8', [0.03, 0.665, z * 0.042], 0.019, { size: [1, 1, 0.5], finish: GLOSS }), ball('#0d0c10', [0.031, 0.667, z * 0.05], 0.011, { size: [1, 1, 0.5], finish: GLOSS })];
    const spots = [[0.03, 0.56], [0.055, 0.47], [0.02, 0.43], [0.06, 0.36], [0.03, 0.3], [0.045, 0.22], [0.01, 0.52], [0.015, 0.34]];
    return [
      ball('#6f8f7c', [0.012, 0.41, 0], 0.115, { size: [0.82, 2.85, 0.45], finish: GLOSS }),
      ball('#e9e2cf', [-0.022, 0.42, 0], 0.105, { size: [0.72, 2.75, 0.44], finish: GLOSS }),
      ball('#e58f8a', [0.0, 0.41, 0], 0.1, { size: [0.3, 2.9, 0.56], finish: GLOSS }),
      rod('#7f9a86', [0, -0.07, 0], [0, 0.17, 0], 0.019, { end: 0.034, finish: GLOSS }),
      cutout('#c97a5a', [0, -0.06, 0], [[-0.02, 0.02], [0.02, 0.02], [0.095, -0.12], [0, -0.075], [-0.095, -0.12]], 0.01, { finish: GLOSS }),
      fin([0.09, 0.42, 0], [0, 0, -Math.PI / 2], 1),
      fin([-0.085, 0.3, 0], [0, 0, Math.PI / 2], 0.8),
      ring('#5a3b38', [-0.005, 0.722, 0], 0.024, 0.008, { turn: [0, 0, 0.35], finish: GLOSS }),
      ...[1, -1].flatMap(eye),
      ...spots.flatMap(([x, y]) => [1, -1].map((z) => ball('#37463c', [x, y, z * 0.044], 0.009, { size: [1, 1, 0.8] })))
    ];
  },
  bread: () => [
    ball('#c4822f', [0, 0.32, 0], 0.052, { size: [1.05, 8.6, 1] }),
    ball('#a5641f', [-0.006, 0.32, -0.008], 0.05, { size: [1, 8.4, 1] }),
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => ball('#f0cf8f', [0, 0.02 + i * 0.1, 0.034], 0.028, { size: [1.15, 0.5, 0.75], turn: [0, 0, 0.62] })),
    // Whoever carries it is wearing gloves: a sheet of the paper round its foot.
    rod('#efe7d6', [0, -0.075, 0], [0, 0.06, 0], 0.046, { end: 0.058 }),
    rod('#c8402c', [0, -0.02, 0], [0, 0.0, 0], 0.053, { end: 0.0545 })
  ],
  plunger: () => [
    rod('#b8854c', [0, -0.13, 0], [0, 0.47, 0], 0.016, { finish: SATIN }),
    ball('#b8854c', [0, -0.13, 0], 0.02, { finish: SATIN }),
    rod('#ffd23f', [0, -0.02, 0], [0, 0.03, 0], 0.0175),
    pot('#b3261c', [0, 0.45, 0], [[0, 0], [0.03, 0], [0.034, 0.03], [0.075, 0.06], [0.105, 0.115], [0.11, 0.16], [0.1, 0.16], [0.092, 0.12], [0.06, 0.075], [0, 0.06]], { finish: SATIN, sides: 24 }),
    ring('#8d1c14', [0, 0.61, 0], 0.105, 0.009, { finish: SATIN })
  ],
  bell: () => {
    const wall = pot('#e0a22c', [0, 0, 0], [[0, 0], [0.05, 0.004], [0.082, 0.025], [0.098, 0.07], [0.106, 0.16], [0.122, 0.225], [0.152, 0.27], [0.158, 0.285], [0.146, 0.285], [0.112, 0.23], [0.095, 0.16], [0, 0.03]], { finish: METAL, sides: 26 });
    const petal = (i: number): Shape => ball('#fbfaf2', [Math.cos(i * 1.047) * 0.03, 0.245 + Math.sin(i * 1.047) * 0.03, 0.082], 0.02, { size: [1, 1, 0.35] });
    return [
      hose('#a3271d', [[0, 0.13, 0.03], [0.045, 0.06, 0.02], [0.012, -0.035, 0], [-0.045, 0.06, 0.02], [0, 0.13, 0.03]], 0.016, { steps: 24 }),
      rod('#a3271d', [0, -0.08, 0], [0, 0.09, 0], 0.017, { finish: SATIN }),
      again(wall, [0, 0.13, 0], [0, 0, 0], [1.05, 1, 0.74]),
      again(ring('#b9781a', [0, 0, 0], 0.128, 0.008, { finish: METAL }), [0, 0.355, 0], [0, 0, 0], [1.05, 1, 0.74]),
      ...[0, 1, 2, 3, 4, 5].map(petal),
      ball('#ffcf2e', [0, 0.245, 0.088], 0.015, { size: [1, 1, 0.6] }),
      rod('#3a3b40', [0, 0.2, 0], [0.01, 0.39, 0], 0.008, { finish: METAL }),
      ball('#3a3b40', [0.01, 0.41, 0], 0.032, { finish: METAL })
    ];
  },
  gnome: () => [
    box('#4a2d1b', [0.045, 0.0, 0.012], [0.07, 0.07, 0.12], { round: 0.02 }),
    box('#4a2d1b', [-0.045, 0.0, 0.012], [0.07, 0.07, 0.12], { round: 0.02 }),
    rod('#6b4a2c', [0, -0.07, 0], [0, 0.1, 0], 0.03),
    pot('#2f62b8', [0, 0.04, 0], [[0, 0], [0.095, 0], [0.115, 0.05], [0.105, 0.14], [0.07, 0.21], [0, 0.22]], { finish: GLOSS }),
    ring('#17151a', [0, 0.11, 0], 0.112, 0.012, { finish: GLOSS }),
    box('#ffcf2e', [0, 0.11, 0.118], [0.045, 0.036, 0.014], { finish: METAL, round: 0.004 }),
    ball('#e9b48c', [0, 0.29, 0], 0.078, { finish: GLOSS }),
    ball('#f7f4ec', [0, 0.235, 0.045], 0.072, { size: [1.05, 1.25, 0.7], finish: GLOSS }),
    ball('#e2745c', [0, 0.287, 0.085], 0.026, { finish: GLOSS }),
    ...[1, -1].flatMap((s) => [
      ball('#ffffff', [s * 0.03, 0.315, 0.066], 0.014, { finish: GLOSS }),
      ball('#120f12', [s * 0.028, 0.314, 0.077], 0.007, { finish: GLOSS }),
      rod('#f7f4ec', [s * 0.014, 0.336, 0.074], [s * 0.05, 0.345, 0.06], 0.008),
      hose('#2f62b8', [[s * 0.09, 0.2, 0.01], [s * 0.13, 0.14, 0.05], [s * 0.05, 0.12, 0.115]], 0.026, { finish: GLOSS }),
      ball('#e9b48c', [s * 0.04, 0.125, 0.12], 0.024, { finish: GLOSS })
    ]),
    rod('#d3271f', [0, 0.325, -0.005], [0.015, 0.45, -0.015], 0.088, { end: 0.045, finish: GLOSS }),
    rod('#d3271f', [0.015, 0.45, -0.015], [0.05, 0.56, -0.02], 0.045, { end: 0.004, finish: GLOSS })
  ]
};

/** One of them, for a hand or for its picture. */
export const club = (id: MeleeId, light: EntityLight): THREE.Mesh => thing(CLUBS[id](), thingPaint(light));
