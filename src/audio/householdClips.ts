import { Clip } from './clips';

/** The guns out of the household, as far as they are not recorded yet: stand-ins that a recording of the same name replaces. */

/** How far they carry, in metres. */
export const HOUSEHOLD_REACH: Record<string, number> = { 'gun-hush': 30, umbrella: 36, carried: 80, clock: 24, alarm: 44, sizzle: 30, mallow: 12, lamp: 64, gull: 60 };

const wave = (hz: number, low: number) => (t: number) => low + (1 - low) * (0.5 + 0.5 * Math.sin(t * 6.283 * hz));

export const HOUSEHOLD_CLIPS: Record<string, () => Float32Array> = {
  // Hush: paper that snaps open, and a slide whistle for whoever goes up.
  umbrella: () => new Clip(0.32).noise({ type: 'bp', f0: 480, f1: 2700, sweep: 0.06, q: 1.1, tau: 0.03, a: 0.01, hold: 0.04, g: 0.7 }).noise({ at: 0.07, f0: 1600, f1: 300, tau: 0.02, g: 1 }).tone({ at: 0.07, f0: 340, f1: 150, tau: 0.03, g: 0.6 }).done(0.7),
  carried: () =>
    new Clip(1.3)
      .tone({ f0: 500, f1: 1950, sweep: 1.05, lin: true, tau: 0.05, a: 0.03, hold: 1.06, g: 0.7, am: wave(6, 0.8) })
      .tone({ f0: 1000, f1: 3900, sweep: 1.05, lin: true, tau: 0.05, a: 0.05, hold: 1.06, g: 0.1 })
      .noise({ type: 'bp', f0: 800, f1: 2600, sweep: 0.8, q: 5, tau: 0.05, a: 0.03, hold: 1.04, g: 0.24 })
      .done(0.55),

  // Riveter: a stapler as big as a dog, and its alarm clock.
  'gun-riveter': () =>
    new Clip(0.34)
      .noise({ f0: 3600, f1: 700, sweep: 0.02, tau: 0.022, g: 1 })
      .tone({ f0: 175, f1: 68, tau: 0.035, g: 1 })
      .ring(0.002, [980, 1730, 2650, 4100], 0.03, 0.4)
      .noise({ at: 0.058, type: 'bp', f0: 2300, tau: 0.014, g: 0.55 })
      .ring(0.06, [1400, 2300, 3700], 0.012, 0.32)
      .drive(1.6)
      .done(0.86),
  alarm: () => {
    const c = new Clip(1.1);
    for (let i = 0; i < 22; i++) c.ring(i * 0.042, i % 2 ? [2350, 3760, 5400] : [2080, 3330, 4790], 0.055, 0.42 * (1 - i * 0.02));
    return c.done(0.62);
  },

  // Stoker: fat that catches fire.
  'gun-stoker': () =>
    new Clip(1.05)
      .noise({ f0: 950, f1: 620, tau: 0.12, a: 0.05, hold: 0.72, g: 1, am: wave(23, 0.62) })
      .noise({ type: 'bp', f0: 230, q: 0.7, tau: 0.12, a: 0.04, hold: 0.74, g: 1 })
      .noise({ type: 'hp', f0: 3800, tau: 0.1, a: 0.05, hold: 0.7, g: 0.13, am: () => Math.random() })
      .drive(1.4)
      .done(0.8),

  // Breakwater: the horn that has warned ships for ninety years, and the captain.
  'gun-breakwater': () =>
    new Clip(2.3)
      .tone({ f0: 83, f1: 79, tau: 0.4, a: 0.02, hold: 0.6, g: 0.75, shape: 'saw', lp: 720 })
      .tone({ f0: 124, f1: 118, tau: 0.4, a: 0.03, hold: 0.6, g: 0.5, shape: 'saw', lp: 900 })
      .noise({ f0: 5200, f1: 300, sweep: 0.1, tau: 0.22, g: 1 })
      .tone({ f0: 1900, f1: 120, sweep: 0.12, tau: 0.16, g: 0.5, shape: 'saw', lp: 5000 })
      .tone({ f0: 62, f1: 34, tau: 0.32, g: 1 })
      .drive(1.7)
      .echo(0.21, 0.25, 1800)
      .done(0.95),
  gull: () => {
    const c = new Clip(1);
    [0, 0.26, 0.5].forEach((at, i) => c.tone({ at, f0: 1050, f1: 1650 - 160 * i, sweep: 0.05, tau: 0.05, a: 0.015, hold: 0.09, g: 0.7, shape: 'saw', lp: 3600, am: wave(64, 0.35) }).noise({ at, type: 'bp', f0: 2100, q: 2, tau: 0.04, a: 0.02, hold: 0.08, g: 0.24 }));
    return c.done(0.5);
  }
};
