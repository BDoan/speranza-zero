import { Clip, RATE } from './clips';

/** What is thrown: stand-ins, as long as nothing recorded has the same name. And two pieces of music that go round. */

/** How far they carry, in metres. */
export const GADGET_REACH: Record<string, number> = { bonk: 40, splat: 26, slip: 46, squeak: 40, quack: 80, peep: 26, freeze: 44, snowman: 40, thaw: 46, scratch: 60, musicbox: 34, disco: 60 };

const wave = (hz: number, low: number) => (t: number) => low + (1 - low) * (0.5 + 0.5 * Math.sin(t * 6.283 * hz));
/** The keys of a piano, 69 is the one everybody tunes to. */
const key = (n: number): number => 440 * 2 ** ((n - 69) / 12);

/** Goes round without a gap: what still rings at the end is laid over the beginning. */
function round(c: Clip, seconds: number, peak: number): Float32Array {
  const n = Math.round(seconds * RATE);
  const res = c.out.slice(0, n);
  for (let i = n; i < c.out.length; i++) res[i - n] += c.out[i];
  let most = 1e-6;
  for (let i = 0; i < n; i++) most = Math.max(most, Math.abs(res[i]));
  for (let i = 0; i < n; i++) res[i] *= peak / most;
  return res;
}

/** A waltz for a small steel comb, as long as a winter under glass: [eighth, key]. */
const WALTZ: [number, number][] = [
  [0, 88], [2, 91], [3, 93], [5, 88], [6, 89], [7, 88], [8, 86], [9, 86], [11, 83],
  [12, 84], [13, 88], [14, 91], [15, 93], [17, 96], [18, 95], [19, 93], [20, 91], [21, 96]
];
/** What the left hand would play, one for each bar. */
const BARS = [60, 57, 53, 55, 60, 57, 55, 60];

/** Two bars of disco at 120 a minute: what the strings play, as [beat, key, beats]. */
const STRINGS: [number, number, number][] = [
  [0, 76, 0.7], [0.75, 79, 0.2], [1, 81, 0.9], [2, 84, 0.45], [2.5, 81, 0.45], [3, 79, 0.8],
  [4, 81, 0.7], [4.75, 84, 0.2], [5, 89, 0.9], [6, 86, 0.45], [6.5, 83, 0.45], [7, 74, 0.2], [7.25, 76, 0.2], [7.5, 78, 0.2], [7.75, 80, 0.2]
];
/** The deep note and the chord for every two beats. */
const HARMONY: [number, number[]][] = [[33, [60, 64, 67]], [33, [60, 64, 69]], [29, [60, 65, 69]], [31, [59, 62, 67]]];

export const GADGET_CLIPS: Record<string, () => Float32Array> = {
  // On the head
  bonk: () => new Clip(0.3).ring(0, [760, 1210, 2290], 0.03, 0.8).tone({ f0: 420, f1: 270, sweep: 0.03, tau: 0.05, g: 0.8, shape: 'tri' }).noise({ f0: 1900, tau: 0.004, g: 0.6 }).done(0.72),

  // Top Banana
  splat: () =>
    new Clip(0.34)
      .noise({ f0: 2800, f1: 380, sweep: 0.03, tau: 0.035, g: 1 })
      .tone({ f0: 200, f1: 70, tau: 0.03, g: 0.7 })
      .noise({ at: 0.05, type: 'bp', f0: 1100, f1: 330, sweep: 0.05, q: 2.4, tau: 0.045, a: 0.02, g: 0.8 })
      .done(0.7),
  slip: () =>
    new Clip(1)
      .tone({ f0: 620, f1: 2050, sweep: 0.13, lin: true, tau: 0.004, a: 0.012, hold: 0.12, g: 0.8 })
      .tone({ at: 0.13, f0: 2050, f1: 390, sweep: 0.62, lin: true, tau: 0.05, a: 0.004, hold: 0.58, g: 0.8, am: wave(7, 0.72) })
      .tone({ at: 0.13, f0: 4100, f1: 780, sweep: 0.62, lin: true, tau: 0.05, a: 0.004, hold: 0.56, g: 0.12 })
      .noise({ type: 'bp', f0: 1800, f1: 700, sweep: 0.5, q: 4, tau: 0.05, a: 0.02, hold: 0.68, g: 0.2 })
      .done(0.62),

  // Duck and Cover
  squeak: () =>
    new Clip(0.34)
      .tone({ f0: 720, f1: 1540, sweep: 0.028, tau: 0.014, a: 0.006, hold: 0.075, g: 0.8, shape: 'saw', lp: 5200, am: wave(94, 0.66) })
      .tone({ at: 0.13, f0: 1330, f1: 860, sweep: 0.05, tau: 0.03, a: 0.01, hold: 0.05, g: 0.5, shape: 'saw', lp: 4200, am: wave(80, 0.6) })
      .noise({ type: 'bp', f0: 2600, q: 1.4, tau: 0.03, a: 0.005, hold: 0.12, g: 0.18 })
      .drive(1.3)
      .done(0.6),
  quack: () => {
    const c = new Clip(0.95);
    [0, 0.23, 0.41, 0.57].forEach((at, i) => {
      const g = [1, 0.62, 0.42, 0.28][i];
      const f = 1 - i * 0.07;
      c.tone({ at, f0: 330 * f, f1: 205 * f, sweep: 0.06, tau: 0.03, a: 0.008, hold: 0.09 - i * 0.012, g: 0.8 * g, shape: 'saw', lp: 2300, am: wave(58, 0.42) });
      c.tone({ at, f0: 990 * f, f1: 615 * f, sweep: 0.06, tau: 0.028, a: 0.01, hold: 0.08 - i * 0.012, g: 0.4 * g, shape: 'saw', lp: 3200, am: wave(58, 0.3) });
      c.noise({ at, type: 'bp', f0: 1350, q: 3.4, tau: 0.03, a: 0.01, hold: 0.08, g: 0.5 * g, am: wave(116, 0.2) });
    });
    return c.drive(1.7).done(0.8);
  },
  peep: () => new Clip(0.22).tone({ f0: 2500, f1: 3900, sweep: 0.03, tau: 0.01, a: 0.005, hold: 0.035, g: 0.7 }).tone({ at: 0.095, f0: 2900, f1: 4300, sweep: 0.025, tau: 0.012, a: 0.005, hold: 0.03, g: 0.6 }).done(0.34),

  // Snow Day
  freeze: () =>
    new Clip(1)
      .noise({ type: 'hp', f0: 2400, f1: 5200, sweep: 0.3, tau: 0.16, a: 0.03, hold: 0.1, g: 0.45 })
      .crackle(0, 0.7, 34, 4400, 0.8)
      .ring(0.02, [2110, 3170, 4730], 0.14, 0.32)
      .ring(0.11, [2640, 3960, 5290], 0.14, 0.3)
      .ring(0.2, [3150, 4710, 6320], 0.16, 0.28)
      .done(0.6),
  snowman: () =>
    new Clip(0.6)
      .noise({ f0: 1700, f1: 320, sweep: 0.06, tau: 0.07, a: 0.008, hold: 0.05, g: 1 })
      .crackle(0.02, 0.24, 20, 2300, 0.7)
      // The carrot goes in.
      .tone({ at: 0.3, f0: 330, f1: 1050, sweep: 0.035, tau: 0.018, a: 0.004, hold: 0.025, g: 0.75 })
      .done(0.66),
  thaw: () =>
    new Clip(0.7)
      .noise({ f0: 4200, f1: 600, sweep: 0.03, tau: 0.05, g: 0.8 })
      .rattle(0, 0.42, 14, [2480, 3910, 6070], 0.035, 0.62)
      .crackle(0, 0.36, 18, 3600, 0.6)
      .done(0.68),
  musicbox: () => {
    const c = new Clip(6.9);
    const note = (at: number, n: number, g: number): void => {
      const f = key(n);
      c.ring(at, [f, f * 2.003, f * 5.4], 0.22 + 26 / f, g);
    };
    for (const [i, n] of WALTZ) note(i * 0.25, n, 0.5);
    BARS.forEach((n, i) => {
      note(i * 0.75, n + 12, 0.34);
      for (const k of [0.25, 0.5]) note(i * 0.75 + k, n + 19, 0.16);
    });
    return round(c, 6, 0.5);
  },

  // Last Dance: the needle goes off one record and on to another.
  scratch: () => {
    const c = new Clip(0.5);
    c.noise({ type: 'bp', f0: 500, f1: 3400, sweep: 0.05, q: 2.6, tau: 0.01, a: 0.006, hold: 0.1, g: 1 }).noise({ at: 0.13, type: 'bp', f0: 3400, f1: 420, sweep: 0.08, q: 2.6, tau: 0.03, a: 0.006, hold: 0.16, g: 1 });
    c.tone({ f0: 160, f1: 900, sweep: 0.05, tau: 0.01, a: 0.006, hold: 0.1, g: 0.5, shape: 'saw', lp: 2600 }).tone({ at: 0.13, f0: 900, f1: 110, sweep: 0.08, tau: 0.03, a: 0.006, hold: 0.16, g: 0.5, shape: 'saw', lp: 2600 });
    return c.drive(1.5).done(0.7);
  },
  disco: () => {
    const c = new Clip(4.5);
    for (let b = 0; b < 8; b++) {
      const at = b * 0.5;
      const [low, chord] = HARMONY[b >> 1];
      c.tone({ at, f0: 128, f1: 46, sweep: 0.03, tau: 0.07, g: 1 }).noise({ at, f0: 3200, tau: 0.003, g: 0.4 });
      c.noise({ at: at + 0.25, type: 'hp', f0: 7200, tau: 0.045, a: 0.002, hold: 0.03, g: 0.3 });
      if (b % 2) for (const k of [0, 0.011, 0.024]) c.noise({ at: at + k, type: 'bp', f0: 1500, q: 0.9, tau: k === 0.024 ? 0.055 : 0.006, g: 0.5 });
      // The bass jumps up and down an octave, that is what makes them move.
      for (const k of [0, 1]) c.tone({ at: at + k * 0.25, f0: key(low + 12 * k), tau: 0.035, a: 0.004, hold: 0.13, g: 0.62, shape: 'saw', lp: 640 });
      for (const k of b % 2 ? [0.25] : [0.125, 0.375]) for (const n of chord) c.tone({ at: at + k, f0: key(n), tau: 0.03, a: 0.004, hold: 0.05, g: 0.17, shape: 'saw', lp: 2600 });
    }
    for (const [b, n, long] of STRINGS) for (const k of [0.997, 1.004]) c.tone({ at: b * 0.5, f0: key(n) * k, tau: 0.05, a: 0.02, hold: long * 0.5 - 0.03, g: 0.13, shape: 'saw', lp: 3600, am: wave(6, 0.8) });
    return round(c.drive(1.2), 4, 0.8);
  }
};
