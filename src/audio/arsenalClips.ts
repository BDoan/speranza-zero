import { Clip } from './clips';

/** The sounds of the unusual guns and gear, made the same way as all others: layers of noise, tones and ringing metal. */

const PARTIALS = [1, 2.0, 2.4, 3.0, 4.07, 5.33];
/** A bell of this pitch: the hum below, the strike note, the bright partials that die first. */
const bell = (f: number): number[] => PARTIALS.map((k) => f * k);

/** How far they carry, in metres. */
export const ARSENAL_REACH: Record<string, number> = { 'millrace-up': 52, 'blade-bounce': 48, 'blade-cut': 34, 'blade-stick': 40, 'zap-jump': 40 };

export const ARSENAL_CLIPS: Record<string, () => Float32Array> = {
  // Twice Shy: both barrels at once, a boom one feels in the chest.
  'gun-twiceshy': () =>
    new Clip(1.7)
      .noise({ type: 'hp', f0: 1800, tau: 0.005, a: 0.0002, g: 1.2 })
      .noise({ at: 0.006, type: 'hp', f0: 2100, tau: 0.005, a: 0.0002, g: 1 })
      .noise({ f0: 5200, f1: 240, sweep: 0.06, tau: 0.13, g: 1.4, q: 0.6 })
      .tone({ f0: 150, f1: 31, sweep: 0.03, tau: 0.2, g: 1.7 })
      .drive(3.2)
      .noise({ at: 0.03, f0: 900, f1: 150, sweep: 0.25, tau: 0.34, g: 0.34, a: 0.03 })
      .rattle(0.09, 0.4, 7, [1700, 2900, 4300], 0.02, 0.09)
      .echo(0.12, 0.24, 1000)
      .echo(0.29, 0.18, 650)
      .done(0.98),

  // Bellringer: a dry crack, the lever, and brass that rings along.
  'gun-bellringer': () =>
    new Clip(1.5)
      .noise({ type: 'hp', f0: 2500, tau: 0.004, a: 0.0002, g: 1.3 })
      .noise({ f0: 7400, f1: 380, sweep: 0.04, tau: 0.07, g: 1.1, q: 0.6 })
      .tone({ f0: 170, f1: 44, sweep: 0.016, tau: 0.09, g: 1.1 })
      .drive(2.5)
      .ring(0.004, bell(311), 0.2, 0.1)
      .ring(0.2, [1350, 2240, 3600], 0.02, 0.24)
      .noise({ at: 0.21, type: 'bp', f0: 1700, f1: 2600, q: 1.5, tau: 0.03, a: 0.02, g: 0.12 })
      .ring(0.42, [980, 1720, 2900, 4400], 0.022, 0.32)
      .noise({ f0: 1500, f1: 260, sweep: 0.15, tau: 0.3, g: 0.17, a: 0.02 })
      .echo(0.11, 0.14, 1000)
      .echo(0.26, 0.11, 700)
      .done(),
  'quiet-bellringer': () =>
    new Clip(0.8)
      .noise({ f0: 2100, f1: 320, sweep: 0.02, tau: 0.03, g: 0.9, q: 0.9 })
      .tone({ f0: 190, f1: 60, sweep: 0.012, tau: 0.05, g: 0.6 })
      .drive(1.4)
      .ring(0.004, bell(311), 0.14, 0.07)
      .ring(0.2, [1350, 2240, 3600], 0.02, 0.28)
      .ring(0.42, [980, 1720, 2900, 4400], 0.022, 0.36)
      .done(0.72),
  ringer: () => new Clip(1.7).ring(0, bell(523), 0.4, 0.8).tone({ f0: 523, tau: 0.34, g: 0.3 }).noise({ type: 'hp', f0: 5000, tau: 0.004, g: 0.4 }).echo(0.13, 0.16, 2200).done(0.72),
  'ringer-big': () =>
    new Clip(3.2)
      .noise({ f0: 3200, f1: 120, sweep: 0.05, tau: 0.16, g: 1 })
      .tone({ f0: 98, f1: 49, sweep: 0.1, tau: 0.5, g: 1.2 })
      .drive(2)
      .ring(0, bell(196), 0.9, 0.62)
      .ring(0.004, bell(261), 0.7, 0.4)
      .ring(0.008, bell(392), 0.5, 0.32)
      .echo(0.17, 0.26, 1500)
      .echo(0.39, 0.2, 900)
      .done(0.96),

  // Sawtooth: the motor throws the blade with a metal cough and a rising whirr.
  'gun-sawtooth': () =>
    new Clip(1.1)
      .noise({ type: 'bp', f0: 2600, f1: 900, sweep: 0.03, q: 0.9, tau: 0.04, g: 1 })
      .tone({ f0: 260, f1: 70, sweep: 0.02, tau: 0.06, g: 1.1 })
      .ring(0, [640, 1180, 2060, 3330], 0.05, 0.6)
      .drive(2)
      .tone({ at: 0.01, f0: 1500, f1: 640, sweep: 0.3, tau: 0.16, a: 0.004, g: 0.4, shape: 'saw', lp: 5200, fm: [0.031, 0.05] })
      .noise({ at: 0.01, type: 'bp', f0: 5200, f1: 2400, sweep: 0.3, q: 3, tau: 0.17, g: 0.45, am: (t) => 0.55 + 0.45 * Math.sin(t * 6.28 * 63) })
      .ring(0.34, [900, 1600, 2700], 0.02, 0.22)
      .tone({ at: 0.36, f0: 180, f1: 420, sweep: 0.3, tau: 0.12, a: 0.05, hold: 0.12, g: 0.16, shape: 'saw', lp: 1800 })
      .done(0.9),
  'blade-bounce': () =>
    new Clip(0.75)
      .ring(0, [1240, 2050, 3180, 4760, 6300], 0.11, 0.8)
      .noise({ type: 'hp', f0: 3800, tau: 0.02, g: 0.8 })
      .tone({ at: 0.004, f0: 3600, f1: 1500, sweep: 0.16, tau: 0.12, g: 0.34, fm: [0.02, 0.05] })
      .crackle(0.01, 0.3, 12, 5200, 0.3)
      .echo(0.11, 0.2, 2600)
      .done(0.8),
  'blade-cut': () =>
    new Clip(0.4)
      .noise({ type: 'bp', f0: 3400, f1: 1500, q: 1.6, tau: 0.05, a: 0.004, hold: 0.04, g: 0.9, am: (t) => 0.4 + 0.6 * Math.abs(Math.sin(t * 6.28 * 41)) })
      .tone({ f0: 1900, f1: 820, sweep: 0.09, tau: 0.05, hold: 0.03, g: 0.5, shape: 'saw', lp: 4600, am: (t) => 0.4 + 0.6 * Math.abs(Math.sin(t * 6.28 * 41)) })
      .tone({ f0: 180, f1: 70, tau: 0.04, g: 0.7 })
      .drive(1.8)
      .done(0.82),
  'blade-stick': () => new Clip(1).ring(0, [410, 760, 1320, 2140, 3500], 0.12, 0.7).tone({ f0: 240, f1: 90, tau: 0.04, g: 0.9 }).noise({ type: 'bp', f0: 2600, tau: 0.02, g: 0.7 }).tone({ at: 0.02, f0: 92, tau: 0.2, g: 0.4, shape: 'saw', lp: 900, am: (t) => 0.5 + 0.5 * Math.sin(t * 6.28 * (34 - 16 * t)) }).done(0.8),

  // Cloudburst: a hollow cough out of a wide tube, the cylinder turns on.
  'gun-cloudburst': () =>
    new Clip(1)
      .tone({ f0: 330, f1: 92, sweep: 0.03, tau: 0.09, g: 1.3 })
      .noise({ type: 'bp', f0: 720, f1: 260, sweep: 0.05, q: 1.6, tau: 0.08, g: 1.2 })
      .noise({ type: 'hp', f0: 2800, tau: 0.006, g: 0.4 })
      .drive(1.9)
      .noise({ at: 0.03, type: 'bp', f0: 1200, f1: 500, sweep: 0.2, q: 0.8, tau: 0.14, a: 0.03, g: 0.24 })
      .ring(0.3, [720, 1330, 2300], 0.026, 0.34)
      .ring(0.38, [980, 1810, 3100], 0.018, 0.3)
      .echo(0.12, 0.2, 800)
      .done(0.92),

  // Live Wire: a crackle for each pulse, a hum below.
  'gun-livewire': () =>
    new Clip(0.34)
      .noise({ type: 'bp', f0: 4400, f1: 1500, sweep: 0.04, q: 0.8, tau: 0.03, g: 1 })
      .tone({ f0: 2300, f1: 320, sweep: 0.02, tau: 0.05, g: 0.7, shape: 'saw', lp: 6200, fm: [0.37, 0.3] })
      .tone({ f0: 140, f1: 62, tau: 0.04, g: 0.6 })
      .crackle(0.01, 0.2, 12, 4600, 0.7)
      .drive(2)
      .done(0.78),
  'zap-jump': () => new Clip(0.22).tone({ f0: 3100, f1: 700, sweep: 0.03, tau: 0.03, g: 0.6, shape: 'saw', lp: 6400, fm: [0.4, 0.3] }).crackle(0, 0.14, 8, 5200, 0.7).done(0.6),
  'livewire-hum': () =>
    new Clip(1.6)
      .tone({ f0: 100, tau: 99, g: 0.6, shape: 'saw', lp: 1500, am: (t) => 0.8 + 0.2 * Math.sin(t * 6.28 * 50) })
      .tone({ f0: 201, tau: 99, g: 0.3, shape: 'sq', lp: 2600 })
      .noise({ type: 'bp', f0: 3600, q: 1.2, tau: 99, g: 0.3, am: () => (Math.random() > 0.55 ? 1 : 0.1) })
      .loop(0.3),

  // Millrace: the turbine winds up, turns, and every shot is one link of a roar.
  'gun-millrace': () =>
    new Clip(0.42)
      .noise({ type: 'hp', f0: 2400, tau: 0.003, a: 0.0002, g: 0.9 })
      .noise({ f0: 5600, f1: 420, sweep: 0.016, tau: 0.028, g: 1.1 })
      .tone({ f0: 230, f1: 62, sweep: 0.012, tau: 0.045, g: 1 })
      .drive(2.4)
      .ring(0.018, [1180, 1990, 3200], 0.012, 0.12)
      .echo(0.08, 0.16, 1000)
      .done(0.86),
  'millrace-up': () => new Clip(1).tone({ f0: 70, f1: 540, sweep: 0.66, lin: true, tau: 0.09, hold: 0.62, a: 0.05, g: 0.6, shape: 'saw', lp: 2300 }).tone({ f0: 140, f1: 1090, sweep: 0.66, lin: true, tau: 0.09, hold: 0.62, a: 0.2, g: 0.22, shape: 'tri' }).noise({ type: 'bp', f0: 900, f1: 3000, sweep: 0.5, q: 1.4, tau: 0.09, hold: 0.55, a: 0.2, g: 0.22 }).rattle(0, 0.5, 9, [900, 1700, 2900], 0.012, 0.25).done(0.72),
  'millrace-spin': () => new Clip(1.6).tone({ f0: 540, tau: 99, g: 0.42, shape: 'saw', lp: 2300, am: (t) => 0.75 + 0.25 * Math.sin(t * 6.28 * 45) }).tone({ f0: 1084, tau: 99, g: 0.2, shape: 'tri' }).noise({ type: 'bp', f0: 2600, q: 1, tau: 99, g: 0.3, am: (t) => 0.7 + 0.3 * Math.sin(t * 6.28 * 45) }).loop(0.3),

  // The gear. The canary: a trill that runs up and down.
  canary: () => {
    const c = new Clip(1.5);
    let at = 0.02;
    [3300, 3300, 3900, 3900, 3900, 4500, 4500, 4500, 4500, 4100, 3700, 5200].forEach((f, i) => {
      c.tone({ at, f0: f, f1: f * 1.22, sweep: 0.03, tau: 0.02, a: 0.006, hold: 0.026, g: 0.55 }).tone({ at, f0: f * 2, f1: f * 2.4, sweep: 0.03, tau: 0.014, a: 0.006, hold: 0.018, g: 0.1 });
      at += i === 1 || i === 4 ? 0.15 : i > 8 ? 0.13 : 0.066;
    });
    return c.echo(0.13, 0.12, 3000).done(0.5);
  },
  // …and how it leaves: a shriek, wings.
  'canary-out': () => {
    const c = new Clip(2.2);
    for (let i = 0; i < 7; i++) c.tone({ at: i * 0.115, f0: 5400 - 180 * i, f1: 3300, sweep: 0.05, tau: 0.04, a: 0.004, hold: 0.03, g: 0.6 * (1 - 0.08 * i), fm: [0.02, 0.06] });
    c.noise({ at: 0.02, type: 'bp', f0: 1300, f1: 2100, sweep: 1, q: 0.8, tau: 0.5, a: 0.02, hold: 0.5, g: 0.5, am: (t) => Math.max(0, Math.sin(t * 6.28 * 21)) ** 2 });
    return c.ring(0, [1900, 2720, 4100], 0.05, 0.3).echo(0.16, 0.2, 2400).done(0.8);
  },
  // The Kettle: a whistle that is cut off by its own steam.
  kettle: () =>
    new Clip(1.3)
      .tone({ f0: 1250, f1: 2850, sweep: 0.05, tau: 0.09, a: 0.004, hold: 0.09, g: 0.45, fm: [0.012, 0.03] })
      .tone({ f0: 1880, f1: 4270, sweep: 0.05, tau: 0.07, a: 0.004, hold: 0.07, g: 0.16 })
      .noise({ at: 0.015, type: 'hp', f0: 2600, f1: 4800, sweep: 0.2, tau: 0.22, a: 0.012, hold: 0.09, g: 0.75 })
      .noise({ at: 0.01, f0: 700, f1: 180, sweep: 0.06, tau: 0.09, g: 1 })
      .tone({ f0: 160, f1: 52, sweep: 0.05, tau: 0.09, g: 0.9 })
      .rattle(0.18, 0.4, 6, [1500, 2600, 4100], 0.014, 0.16)
      .done(0.85),
  // The Borrowed Face: how machines say hello, and how they take it back.
  'mask-on': () => new Clip(0.9).tone({ f0: 420, f1: 840, sweep: 0.05, tau: 0.05, hold: 0.05, g: 0.4, shape: 'sq', lp: 2600 }).tone({ at: 0.15, f0: 630, f1: 1260, sweep: 0.05, tau: 0.05, hold: 0.05, g: 0.4, shape: 'sq', lp: 3000 }).tone({ at: 0.3, f0: 1260, tau: 0.13, hold: 0.06, g: 0.34, shape: 'tri', fm: [0.5, 0.02] }).echo(0.11, 0.2, 2200).done(0.5),
  'mask-off': () => new Clip(0.9).tone({ f0: 1260, f1: 300, sweep: 0.16, tau: 0.1, hold: 0.1, g: 0.42, shape: 'sq', lp: 2600, fm: [0.25, 0.1] }).noise({ at: 0.02, type: 'bp', f0: 2600, f1: 900, q: 1.4, tau: 0.1, g: 0.35 }).tone({ at: 0.26, f0: 210, tau: 0.1, hold: 0.12, g: 0.4, shape: 'saw', lp: 1200 }).done(0.55)
};
