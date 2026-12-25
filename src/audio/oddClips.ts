import { Clip } from './clips';

/** Two odd parts of a gun, until their recordings are here: stand-ins that a recording of the same name replaces. */

/** How far they carry, in metres. */
export const ODD_REACH: Record<string, number> = { toot: 70, cock: 40, 'jack-pop': 60 };

export const ODD_CLIPS: Record<string, () => Float32Array> = {
  // The Piggy Bank: it rings, the drawer jumps, change falls.
  coin: () => new Clip(1).ring(0, [2093, 3140, 5270], 0.05, 0.4).ring(0.075, [2794, 4186, 6640], 0.24, 0.7).noise({ at: 0.02, type: 'bp', f0: 1500, tau: 0.025, g: 0.35 }).tone({ at: 0.02, f0: 190, f1: 90, tau: 0.03, g: 0.4 }).rattle(0.16, 0.45, 9, [3300, 4700, 6100], 0.03, 0.26).done(0.6),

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
  }
};
