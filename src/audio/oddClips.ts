import { Clip } from './clips';

/** What the odd parts of a gun have to say: a horn, a trombone, a music box, a fish, a pig, lunch. */

/** How far they carry, in metres. */
export const ODD_REACH: Record<string, number> = { toot: 70, cock: 40, 'jack-pop': 60 };

/** One vowel of somebody who eats: the throat, and the crunch of the crust on top. */
const bite = (c: Clip, at: number, f: number, crust: number): Clip =>
  c
    .noise({ at, type: 'bp', f0: 2400, f1: 900, sweep: 0.05, q: 0.9, tau: 0.03, a: 0.006, hold: 0.02, g: 0.8 * crust, am: () => (Math.random() > 0.45 ? 1 : 0.15) })
    .tone({ at: at + 0.05, f0: f, f1: f * 0.8, tau: 0.045, a: 0.02, hold: 0.07, g: 0.5, shape: 'saw', lp: 620 })
    .tone({ at: at + 0.05, f0: f * 2.02, f1: f * 1.5, tau: 0.03, a: 0.03, hold: 0.05, g: 0.2, shape: 'saw', lp: 1500 });

export const ODD_CLIPS: Record<string, () => Float32Array> = {
  // The Loudmouth: a horn off some clown's car.
  toot: () =>
    new Clip(0.3)
      .tone({ f0: 268, f1: 247, sweep: 0.05, tau: 0.03, a: 0.006, hold: 0.1, g: 0.6, shape: 'saw', lp: 2500 })
      .tone({ f0: 338, f1: 311, sweep: 0.05, tau: 0.03, a: 0.008, hold: 0.1, g: 0.5, shape: 'saw', lp: 2900 })
      .tone({ f0: 536, f1: 494, sweep: 0.05, tau: 0.025, a: 0.01, hold: 0.08, g: 0.2, shape: 'sq', lp: 3400 })
      .noise({ type: 'bp', f0: 1500, q: 1, tau: 0.03, a: 0.004, hold: 0.06, g: 0.16 })
      .drive(1.7)
      .echo(0.08, 0.14, 1800)
      .done(0.75),

  // The Trombone: one note, scooped from below. The gun plays it faster for higher ones. And what it says about a miss.
  brass: () =>
    new Clip(0.46)
      .tone({ f0: 208, f1: 233, sweep: 0.018, tau: 0.06, a: 0.012, hold: 0.12, g: 0.6, shape: 'saw', lp: 1500 })
      .tone({ at: 0.008, f0: 210, f1: 233, sweep: 0.018, tau: 0.045, a: 0.03, hold: 0.09, g: 0.5, shape: 'saw', lp: 4200 })
      .tone({ f0: 420, f1: 466, sweep: 0.018, tau: 0.05, a: 0.02, hold: 0.09, g: 0.16, shape: 'tri' })
      .drive(1.7)
      .echo(0.1, 0.16, 2200)
      .done(0.66),
  'brass-sad': () => {
    const c = new Clip(1.5);
    [[0, 220, 208, 0.13], [0.24, 208, 196, 0.13], [0.48, 196, 165, 0.55]].forEach(([at, f0, f1, hold], i) => {
      const wah = (t: number): number => (i < 2 ? 0.35 + 0.65 * Math.sin(Math.min(1, t / 0.2) * Math.PI) : 0.6 + 0.4 * Math.sin(t * 6.28 * 5.6));
      c.tone({ at, f0, f1, sweep: hold, tau: 0.05, a: 0.025, hold, g: 0.6, shape: 'saw', lp: 1300, am: wah }).tone({ at, f0: f0 * 2, f1: f1 * 2, sweep: hold, tau: 0.04, a: 0.03, hold, g: 0.2, shape: 'saw', lp: 2600, am: wah });
    });
    return c.drive(1.4).echo(0.12, 0.16, 1800).done(0.6);
  },

  // The Corkscrew: a squeak on the way in.
  drill: () => new Clip(0.2).tone({ f0: 620, f1: 1500, sweep: 0.05, tau: 0.02, a: 0.004, hold: 0.04, g: 0.5, shape: 'saw', lp: 4200, fm: [0.09, 0.2] }).noise({ type: 'bp', f0: 3200, q: 2, tau: 0.03, g: 0.4, am: (t) => 0.5 + 0.5 * Math.sin(t * 6.28 * 70) }).done(0.55),

  // The Goldfish Bowl.
  blub: () => {
    const c = new Clip(0.62);
    [[0, 240, 900], [0.085, 330, 1250], [0.15, 280, 1500], [0.27, 420, 1700], [0.33, 520, 2100]].forEach(([at, f0, f1], i) => c.tone({ at, f0, f1, sweep: 0.055, lin: true, tau: 0.014, a: 0.006, hold: 0.036, g: 0.8 * (1 - 0.13 * i) }));
    return c.noise({ f0: 900, f1: 300, tau: 0.03, g: 0.2 }).done(0.7);
  },

  // The Piggy Bank: it rings, the drawer jumps, change falls.
  coin: () => new Clip(1).ring(0, [2093, 3140, 5270], 0.05, 0.4).ring(0.075, [2794, 4186, 6640], 0.24, 0.7).noise({ at: 0.02, type: 'bp', f0: 1500, tau: 0.025, g: 0.35 }).tone({ at: 0.02, f0: 190, f1: 90, tau: 0.03, g: 0.4 }).rattle(0.16, 0.45, 9, [3300, 4700, 6100], 0.03, 0.26).done(0.6),

  // The Jack-in-the-box: one tooth of the comb, middle C an octave up; the crank; and he himself.
  'jack-note': () => new Clip(0.9).ring(0, [523.25, 1046.5], 0.24, 0.8).ring(0, [3270, 5100], 0.03, 0.14).noise({ type: 'bp', f0: 3600, tau: 0.004, g: 0.2 }).done(0.6),
  'jack-wind': () => {
    const c = new Clip(0.8);
    for (let i = 0; i < 11; i++) c.ring(i * 0.062, [1500 + 60 * (i % 3), 2650, 4100], 0.008, 0.6).noise({ at: i * 0.062, type: 'bp', f0: 2300, tau: 0.004, g: 0.4 });
    return c.done(0.45);
  },
  'jack-pop': () =>
    new Clip(1.5)
      .tone({ f0: 170, f1: 760, sweep: 0.03, tau: 0.03, g: 1 })
      .noise({ type: 'bp', f0: 1200, tau: 0.02, g: 0.7 })
      .tone({ at: 0.04, f0: 150, f1: 330, sweep: 0.5, lin: true, tau: 0.2, a: 0.01, hold: 0.4, g: 0.55, shape: 'tri', fm: [0.055, 0.32] })
      .tone({ at: 0.04, f0: 300, f1: 660, sweep: 0.5, lin: true, tau: 0.14, a: 0.01, hold: 0.32, g: 0.25, fm: [0.055, 0.32] })
      .tone({ at: 0.16, f0: 520, f1: 780, sweep: 0.3, lin: true, tau: 0.05, a: 0.02, hold: 0.42, g: 0.3, shape: 'sq', lp: 2600, am: (t) => 0.6 + 0.4 * Math.sin(t * 6.28 * 31) })
      .done(0.8),

  // The Lunchbox.
  munch: () => bite(bite(bite(new Clip(0.95), 0, 150, 1), 0.27, 138, 0.7), 0.53, 160, 0.5).done(0.7),

  // The Weathercock has seen somebody.
  cock: () => {
    const c = new Clip(1.7);
    [[0, 560, 700, 0.1], [0.17, 640, 760, 0.08], [0.31, 800, 900, 0.13], [0.52, 1080, 640, 0.62]].forEach(([at, f0, f1, hold], i) =>
      c
        .tone({ at, f0, f1, sweep: hold * (i < 3 ? 0.4 : 0.9), lin: true, tau: 0.035, a: 0.016, hold, g: 0.6, shape: 'saw', lp: 2700, fm: [0.085, 0.05] })
        .tone({ at, f0: f0 * 2, f1: f1 * 2, sweep: hold * (i < 3 ? 0.4 : 0.9), lin: true, tau: 0.03, a: 0.02, hold, g: 0.3, shape: 'saw', lp: 4400, fm: [0.043, 0.05] })
        .noise({ at, type: 'bp', f0: 2500, q: 1.4, tau: 0.03, a: 0.02, hold, g: 0.12 })
    );
    return c.drive(1.5).echo(0.17, 0.16, 2200).done(0.62);
  },

  // Good Seats: the bell before the first act, and what one gets after a good death.
  curtain: () => new Clip(1.1).ring(0, [1174, 2349, 3520, 4990], 0.16, 0.5).ring(0.14, [1568, 3136, 4700, 6640], 0.26, 0.6).done(0.5),
  applause: () => {
    const c = new Clip(1.9);
    for (let i = 0; i < 120; i++) {
      const u = Math.random();
      c.noise({ at: 1.65 * u, type: 'bp', f0: 750 + Math.random() * 1500, q: 1.3, tau: 0.005 + Math.random() * 0.006, g: (0.3 + Math.random() * 0.7) * Math.sin(Math.PI * Math.min(1, 0.1 + u * 1.02)) ** 0.7 });
    }
    return c.tone({ at: 0.25, f0: 1500, f1: 2600, sweep: 0.16, lin: true, tau: 0.03, a: 0.02, hold: 0.16, g: 0.13 }).echo(0.05, 0.2, 2600).done(0.6);
  },

  // The Crystal Ball shows the way.
  orb: () => new Clip(0.7).ring(0, [1318, 1975, 2637], 0.13, 0.4).ring(0.05, [1760, 2637, 3951], 0.16, 0.4).tone({ f0: 900, f1: 2200, sweep: 0.2, tau: 0.06, a: 0.02, hold: 0.05, g: 0.14 }).done(0.42)
};
