import { Clip } from './clips';

/** What the unusual guns sound like between their shots, made from layers of noise, tones and ringing metal. The shots are recordings. */

const PARTIALS = [1, 2.0, 2.4, 3.0, 4.07, 5.33];
/** A bell of this pitch: the hum below, the strike note, the bright partials that die first. */
const bell = (f: number): number[] => PARTIALS.map((k) => f * k);

/** How far they carry, in metres. */
export const ARSENAL_REACH: Record<string, number> = { 'millrace-up': 52, 'blade-bounce': 48, 'blade-cut': 34, 'blade-stick': 40, 'zap-jump': 40 };

export const ARSENAL_CLIPS: Record<string, () => Float32Array> = {
  // Bellringer with a silencer: the lever, and brass that rings along.
  'quiet-bellringer': () =>
    new Clip(0.8)
      .noise({ f0: 2100, f1: 320, sweep: 0.02, tau: 0.03, g: 0.9, q: 0.9 })
      .tone({ f0: 190, f1: 60, sweep: 0.012, tau: 0.05, g: 0.6 })
      .drive(1.4)
      .ring(0.004, bell(311), 0.14, 0.07)
      .ring(0.2, [1350, 2240, 3600], 0.02, 0.28)
      .ring(0.42, [980, 1720, 2900, 4400], 0.022, 0.36)
      .done(0.72),

  // Sawtooth: the blade eats its way through, or stays where it hit.
  'blade-cut': () =>
    new Clip(0.4)
      .noise({ type: 'bp', f0: 3400, f1: 1500, q: 1.6, tau: 0.05, a: 0.004, hold: 0.04, g: 0.9, am: (t) => 0.4 + 0.6 * Math.abs(Math.sin(t * 6.28 * 41)) })
      .tone({ f0: 1900, f1: 820, sweep: 0.09, tau: 0.05, hold: 0.03, g: 0.5, shape: 'saw', lp: 4600, am: (t) => 0.4 + 0.6 * Math.abs(Math.sin(t * 6.28 * 41)) })
      .tone({ f0: 180, f1: 70, tau: 0.04, g: 0.7 })
      .drive(1.8)
      .done(0.82),
  'blade-stick': () => new Clip(1).ring(0, [410, 760, 1320, 2140, 3500], 0.12, 0.7).tone({ f0: 240, f1: 90, tau: 0.04, g: 0.9 }).noise({ type: 'bp', f0: 2600, tau: 0.02, g: 0.7 }).tone({ at: 0.02, f0: 92, tau: 0.2, g: 0.4, shape: 'saw', lp: 900, am: (t) => 0.5 + 0.5 * Math.sin(t * 6.28 * (34 - 16 * t)) }).done(0.8),

  // Live Wire: a crackle when it jumps on, a hum below.
  'zap-jump': () => new Clip(0.22).tone({ f0: 3100, f1: 700, sweep: 0.03, tau: 0.03, g: 0.6, shape: 'saw', lp: 6400, fm: [0.4, 0.3] }).crackle(0, 0.14, 8, 5200, 0.7).done(0.6),
  'livewire-hum': () =>
    new Clip(1.6)
      .tone({ f0: 100, tau: 99, g: 0.6, shape: 'saw', lp: 1500, am: (t) => 0.8 + 0.2 * Math.sin(t * 6.28 * 50) })
      .tone({ f0: 201, tau: 99, g: 0.3, shape: 'sq', lp: 2600 })
      .noise({ type: 'bp', f0: 3600, q: 1.2, tau: 99, g: 0.3, am: () => (Math.random() > 0.55 ? 1 : 0.1) })
      .loop(0.3),

  // Millrace: the turbine winds up and turns.
  'millrace-up': () => new Clip(1).tone({ f0: 70, f1: 540, sweep: 0.66, lin: true, tau: 0.09, hold: 0.62, a: 0.05, g: 0.6, shape: 'saw', lp: 2300 }).tone({ f0: 140, f1: 1090, sweep: 0.66, lin: true, tau: 0.09, hold: 0.62, a: 0.2, g: 0.22, shape: 'tri' }).noise({ type: 'bp', f0: 900, f1: 3000, sweep: 0.5, q: 1.4, tau: 0.09, hold: 0.55, a: 0.2, g: 0.22 }).rattle(0, 0.5, 9, [900, 1700, 2900], 0.012, 0.25).done(0.72),
  'millrace-spin': () => new Clip(1.6).tone({ f0: 540, tau: 99, g: 0.42, shape: 'saw', lp: 2300, am: (t) => 0.75 + 0.25 * Math.sin(t * 6.28 * 45) }).tone({ f0: 1084, tau: 99, g: 0.2, shape: 'tri' }).noise({ type: 'bp', f0: 2600, q: 1, tau: 99, g: 0.3, am: (t) => 0.7 + 0.3 * Math.sin(t * 6.28 * 45) }).loop(0.3)
};
