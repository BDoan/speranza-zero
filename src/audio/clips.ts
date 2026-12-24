/**
 * Every sound of the game, made from noise, tones and ringing metal when the game loads. Nothing is
 * downloaded. A clip is built from layers the way a sound designer stacks recordings: the crack, the
 * body, the thump, the mechanics, the echo.
 */
export const RATE = 32000;

let state = 0x2f6e2b1;
/** White noise, -1..1. */
const white = (): number => {
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  return state / 2147483648;
};
const between = (a: number, b: number): number => a + (white() * 0.5 + 0.5) * (b - a);

interface Layer {
  /** Starts at this second. */
  at?: number;
  /** Seconds to full loudness. */
  a?: number;
  hold?: number;
  /** Seconds to fall to a third. */
  tau: number;
  g: number;
  /** Frequency at the start and where it goes. */
  f0: number;
  f1?: number;
  /** Seconds it takes to get most of the way. */
  sweep?: number;
  /** Loudness over time on top of the envelope. */
  am?: (t: number) => number;
}

interface NoiseLayer extends Layer {
  type?: 'lp' | 'bp' | 'hp';
  q?: number;
}

interface ToneLayer extends Layer {
  shape?: 'sin' | 'tri' | 'saw' | 'sq';
  /** Second wave that shakes the pitch: ratio, depth. */
  fm?: [number, number];
  /** Softens the edges of saw and square. */
  lp?: number;
  lin?: boolean;
}

export class Clip {
  public readonly out: Float32Array;
  constructor(seconds: number) {
    this.out = new Float32Array(Math.ceil(seconds * RATE));
  }

  public noise(o: NoiseLayer): this {
    const { out } = this;
    const from = Math.floor((o.at ?? 0) * RATE);
    const na = Math.max(1, Math.floor((o.a ?? 0.0008) * RATE));
    const nh = Math.floor((o.hold ?? 0) * RATE);
    const n = Math.min(out.length - from, na + nh + Math.floor(o.tau * 7 * RATE));
    const fall = Math.exp(-1 / (o.tau * RATE));
    const f1 = o.f1 ?? o.f0;
    const sweep = o.sweep ?? o.tau;
    const k = 1 / (o.q ?? 0.7);
    const type = o.type ?? 'lp';
    let s1 = 0;
    let s2 = 0;
    let a1 = 0;
    let a2 = 0;
    let a3 = 0;
    let e = 0;
    let am = 1;
    for (let i = 0; i < n; i++) {
      if ((i & 15) === 0) {
        const t = i / RATE;
        const f = f1 + (o.f0 - f1) * Math.exp(-t / sweep);
        const g = Math.tan((Math.PI * Math.min(f, RATE * 0.45)) / RATE);
        a1 = 1 / (1 + g * (g + k));
        a2 = g * a1;
        a3 = g * a2;
        if (o.am) am = o.am(t);
      }
      const x = white();
      const v3 = x - s2;
      const v1 = a1 * s1 + a2 * v3;
      const v2 = s2 + a2 * s1 + a3 * v3;
      s1 = 2 * v1 - s1;
      s2 = 2 * v2 - s2;
      if (i < na) e = i / na;
      else if (i < na + nh) e = 1;
      else e *= fall;
      out[from + i] += (type === 'lp' ? v2 : type === 'bp' ? v1 * k : x - k * v1 - v2) * e * am * o.g;
    }
    return this;
  }

  public tone(o: ToneLayer): this {
    const { out } = this;
    const from = Math.floor((o.at ?? 0) * RATE);
    const na = Math.max(1, Math.floor((o.a ?? 0.001) * RATE));
    const nh = Math.floor((o.hold ?? 0) * RATE);
    const n = Math.min(out.length - from, na + nh + Math.floor(o.tau * 7 * RATE));
    const fall = Math.exp(-1 / (o.tau * RATE));
    const f1 = o.f1 ?? o.f0;
    const sweep = o.sweep ?? o.tau;
    const shape = o.shape ?? 'sin';
    const soft = o.lp ? 1 - Math.exp((-2 * Math.PI * o.lp) / RATE) : 1;
    let phase = 0;
    let mod = 0;
    let e = 0;
    let am = 1;
    let f = o.f0;
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < n; i++) {
      if ((i & 15) === 0) {
        const t = i / RATE;
        f = o.lin ? o.f0 + (f1 - o.f0) * Math.min(1, t / sweep) : f1 + (o.f0 - f1) * Math.exp(-t / sweep);
        if (o.am) am = o.am(t);
      }
      let ff = f;
      if (o.fm) {
        mod += (f * o.fm[0]) / RATE;
        ff += f * o.fm[1] * Math.sin(mod * 6.28318);
      }
      phase += ff / RATE;
      const p = phase - Math.floor(phase);
      let y = shape === 'sin' ? Math.sin(p * 6.28318) : shape === 'tri' ? 1 - 4 * Math.abs(p - 0.5) : shape === 'saw' ? 2 * p - 1 : p < 0.5 ? 0.8 : -0.8;
      if (o.lp) {
        y1 += (y - y1) * soft;
        y2 += (y1 - y2) * soft;
        y = y2;
      }
      if (i < na) e = i / na;
      else if (i < na + nh) e = 1;
      else e *= fall;
      out[from + i] += y * e * am * o.g;
    }
    return this;
  }

  /** Struck metal: a handful of ringing frequencies that die away, the high ones first. */
  public ring(at: number, freqs: number[], tau: number, g: number): this {
    const { out } = this;
    const from = Math.floor(at * RATE);
    freqs.forEach((f0, j) => {
      const f = f0 * between(0.99, 1.01);
      const w = (2 * Math.PI * f) / RATE;
      const t = tau * Math.pow(freqs[0] / f0, 0.6);
      const r = Math.exp(-1 / (t * RATE));
      const c = 2 * r * Math.cos(w);
      const r2 = r * r;
      const n = Math.min(out.length - from, Math.floor(t * 7 * RATE));
      let a = 0;
      let b = (Math.sin(w) * g) / Math.sqrt(1 + j * 0.8);
      for (let i = 0; i < n; i++) {
        out[from + i] += a;
        const y = c * b - r2 * a;
        a = b;
        b = y;
      }
    });
    return this;
  }

  /** Many small hits spread over a time: rubble, sparks, loose parts. */
  public rattle(at: number, long: number, count: number, freqs: number[], tau: number, g: number): this {
    for (let i = 0; i < count; i++) {
      const u = (i + between(0, 1)) / count;
      const k = between(0.7, 1.5);
      this.ring(at + long * u * u, freqs.map((f) => f * k), tau * between(0.6, 1.3), g * (1 - u * 0.8) * between(0.4, 1));
    }
    return this;
  }

  public crackle(at: number, long: number, count: number, f: number, g: number): this {
    for (let i = 0; i < count; i++) {
      const u = (i + between(0, 1)) / count;
      this.noise({ at: at + long * Math.pow(u, 1.5), type: 'bp', f0: f * between(0.5, 1.6), q: 1.4, tau: between(0.003, 0.012), g: g * (1 - u * 0.7) * between(0.3, 1) });
    }
    return this;
  }

  /** The valley answers: a duller copy a little later. */
  public echo(after: number, g: number, dull: number): this {
    const { out } = this;
    const d = Math.floor(after * RATE);
    const k = 1 - Math.exp((-2 * Math.PI * dull) / RATE);
    let y = 0;
    const src = out.slice(0, Math.max(0, out.length - d));
    for (let i = 0; i < src.length; i++) {
      y += (src[i] - y) * k;
      out[i + d] += y * g;
    }
    return this;
  }

  public drive(k: number): this {
    const { out } = this;
    const n = 1 / Math.tanh(k);
    for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * k) * n;
    return this;
  }

  /** Swells in and out over the whole clip, so that copies laid over each other sound like one. */
  public swell(): this {
    const { out } = this;
    for (let i = 0; i < out.length; i++) out[i] *= Math.sin((Math.PI * i) / out.length) ** 2;
    return this;
  }

  /** Folds the last bit over the start, so that the clip can repeat without a gap. */
  public loop(fold: number): Float32Array {
    const n = Math.floor(fold * RATE);
    const keep = this.out.length - n;
    const res = this.out.slice(0, keep);
    for (let i = 0; i < n; i++) {
      const u = i / n;
      res[i] = this.out[i] * Math.sqrt(u) + this.out[keep + i] * Math.sqrt(1 - u);
    }
    return level(res, 0.8);
  }

  public done(peak = 0.92): Float32Array {
    const { out } = this;
    const n = Math.min(out.length, Math.floor(0.012 * RATE));
    for (let i = 0; i < n; i++) out[out.length - 1 - i] *= i / n;
    return level(out, peak);
  }
}

function level(x: Float32Array, peak: number): Float32Array {
  let m = 1e-6;
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
  const k = peak / m;
  for (let i = 0; i < x.length; i++) x[i] *= k;
  return x;
}

interface GunSound {
  crack: number;
  bright: number;
  long: number;
  body: number;
  low: number;
  thump: number;
  action: number;
  tail: number;
}

function gun(o: GunSound): Float32Array {
  return new Clip(0.95)
    .noise({ type: 'hp', f0: 2600, tau: 0.0035, a: 0.0002, g: 1.2 * o.crack })
    .noise({ f0: o.bright, f1: 420, sweep: o.long * 0.6, tau: o.long, g: 1.1, q: 0.6 })
    .drive(2.4)
    .noise({ type: 'bp', f0: o.low * 5, f1: o.low * 2.4, sweep: 0.03, q: 1, tau: o.long * 1.5, g: o.body })
    .tone({ f0: o.low * 3.4, f1: o.low, sweep: 0.017, tau: 0.07, g: o.thump })
    .drive(1.5)
    .ring(0.034, [2140, 3310, 4870, 6150], 0.018, 0.16 * o.action)
    .ring(0.068, [1780, 2900, 4300], 0.013, 0.13 * o.action)
    .noise({ f0: 1700, f1: 260, sweep: 0.15, tau: o.tail, g: 0.17, a: 0.02 })
    .echo(0.105, 0.13, 1100)
    .echo(0.24, 0.1, 700)
    .done();
}

function quietGun(low: number, action: number): Float32Array {
  return new Clip(0.42)
    .noise({ f0: 2100, f1: 320, sweep: 0.02, tau: 0.026, g: 0.9, q: 0.9 })
    .tone({ f0: low * 3.2, f1: low, sweep: 0.012, tau: 0.04, g: 0.6 })
    .noise({ type: 'hp', f0: 4200, tau: 0.01, g: 0.14 })
    .drive(1.4)
    .ring(0.03, [1900, 3050, 4500], 0.016, 0.24 * action)
    .ring(0.062, [1620, 2700, 3900], 0.013, 0.2 * action)
    .noise({ f0: 700, f1: 240, tau: 0.09, g: 0.06, a: 0.01 })
    .done(0.75);
}

const boom = (size: number): Clip =>
  new Clip(1.3 + size)
    .noise({ type: 'hp', f0: 1800, tau: 0.006, g: 0.9 })
    .noise({ f0: 4200, f1: 95, sweep: 0.12 * size, tau: 0.32 * size, g: 1.4, q: 0.6 })
    .tone({ f0: 120, f1: 30, sweep: 0.09, tau: 0.34 * size, g: 1.2 })
    .drive(2.8)
    .crackle(0.12, 1.1 * size, 26, 1900, 0.16)
    .echo(0.17, 0.26, 900)
    .echo(0.39, 0.2, 600);

const step = (f: number, thump: number, grit: number, seed: number): Float32Array => {
  const c = new Clip(0.2);
  c.noise({ type: 'bp', f0: f, f1: f * 0.55, q: 0.9, tau: 0.018, a: 0.003, g: 0.8 });
  c.noise({ at: 0.03 + 0.008 * seed, type: 'bp', f0: f * 1.7, q: 0.8, tau: 0.024, a: 0.006, g: grit });
  c.tone({ f0: 130 + seed * 7, f1: 62, sweep: 0.012, tau: 0.022, g: thump });
  return c.done(0.7);
};

/** How to make each sound. Values are functions so that they are only built when the game loads. */
export const CLIPS: Record<string, () => Float32Array> = {
  // Guns
  'gun-carbine74': () => gun({ crack: 1, bright: 7200, long: 0.042, body: 0.6, low: 58, thump: 0.75, action: 1, tail: 0.2 }),
  'gun-vesper9': () => gun({ crack: 0.8, bright: 6200, long: 0.026, body: 0.45, low: 82, thump: 0.5, action: 1.3, tail: 0.12 }),
  'gun-ferro308': () => gun({ crack: 1.3, bright: 8200, long: 0.075, body: 0.9, low: 42, thump: 1.1, action: 0.7, tail: 0.32 }),
  'gun-kestrel12': () => gun({ crack: 0.7, bright: 4300, long: 0.085, body: 1, low: 46, thump: 1.2, action: 0.6, tail: 0.26 }),
  'quiet-carbine74': () => quietGun(76, 1),
  'quiet-vesper9': () => quietGun(98, 1.1),
  'quiet-ferro308': () => quietGun(56, 0.8),
  'quiet-kestrel12': () => quietGun(60, 0.7),
  empty: () => new Clip(0.08).ring(0, [1900, 2740, 4100], 0.006, 0.6).noise({ type: 'hp', f0: 3000, tau: 0.004, g: 0.2 }).done(0.5),
  magout: () => new Clip(0.3).ring(0, [1450, 2300, 3700], 0.012, 0.5).noise({ at: 0.03, type: 'bp', f0: 1500, f1: 800, q: 1.2, tau: 0.045, a: 0.02, g: 0.4 }).ring(0.13, [880, 1500], 0.014, 0.25).done(0.6),
  magin: () => new Clip(0.3).noise({ type: 'bp', f0: 900, f1: 1700, q: 1.2, tau: 0.03, a: 0.02, g: 0.35 }).ring(0.075, [620, 1180, 2050, 3300], 0.018, 0.8).tone({ at: 0.075, f0: 210, f1: 110, tau: 0.02, g: 0.5 }).done(0.75),
  rack: () => new Clip(0.34).ring(0, [1700, 2600, 3900], 0.012, 0.5).noise({ at: 0.01, type: 'bp', f0: 2300, f1: 1500, q: 1.6, tau: 0.03, g: 0.3 }).ring(0.13, [1250, 2150, 3400, 5000], 0.02, 0.9).done(0.72),
  reload: () =>
    new Clip(1.5)
      .ring(0.08, [1450, 2300, 3700], 0.012, 0.5)
      .noise({ at: 0.1, type: 'bp', f0: 1500, f1: 800, q: 1.2, tau: 0.045, a: 0.02, g: 0.4 })
      .ring(0.85, [620, 1180, 2050, 3300], 0.018, 0.8)
      .ring(1.18, [1700, 2600, 3900], 0.012, 0.5)
      .ring(1.3, [1250, 2150, 3400, 5000], 0.02, 0.9)
      .done(0.7),

  // What a hit tells you
  hit: () => new Clip(0.07).tone({ f0: 1750, f1: 1500, tau: 0.009, g: 0.8 }).noise({ type: 'hp', f0: 5200, tau: 0.005, g: 0.35 }).done(0.55),
  weak: () => new Clip(0.2).tone({ f0: 2350, tau: 0.022, g: 0.8 }).tone({ f0: 3525, tau: 0.034, g: 0.5 }).noise({ type: 'hp', f0: 5200, tau: 0.004, g: 0.4 }).done(0.62),
  plate: () => new Clip(0.14).ring(0, [690, 1130, 1840, 2700], 0.02, 0.7).noise({ type: 'bp', f0: 2400, tau: 0.006, g: 0.3 }).done(0.5),
  shieldhit: () => new Clip(0.14).tone({ f0: 1500, f1: 640, sweep: 0.02, tau: 0.024, g: 0.5, shape: 'sq', lp: 3800 }).noise({ type: 'bp', f0: 3600, tau: 0.014, g: 0.35 }).done(0.5),
  kill: () => new Clip(0.6).tone({ f0: 260, f1: 92, sweep: 0.02, tau: 0.06, g: 0.9 }).tone({ at: 0.015, f0: 1318, tau: 0.09, g: 0.32 }).tone({ at: 0.07, f0: 1976, tau: 0.13, g: 0.34 }).noise({ type: 'hp', f0: 4800, tau: 0.006, g: 0.4 }).done(0.75),
  whizz: () => new Clip(0.3).noise({ type: 'hp', f0: 3200, tau: 0.004, g: 1 }).noise({ type: 'bp', f0: 3400, f1: 700, sweep: 0.05, q: 2.4, tau: 0.06, a: 0.003, g: 0.7 }).done(0.6),

  // You
  hurt: () => new Clip(0.34).noise({ f0: 1300, f1: 260, sweep: 0.03, tau: 0.05, g: 1 }).tone({ f0: 150, f1: 58, sweep: 0.03, tau: 0.07, g: 1 }).drive(1.8).noise({ at: 0.03, type: 'bp', f0: 760, f1: 520, q: 2.2, tau: 0.07, a: 0.02, g: 0.3 }).done(0.8),
  shieldhurt: () => new Clip(0.3).noise({ type: 'bp', f0: 2600, f1: 1100, q: 1.2, tau: 0.05, g: 0.7 }).tone({ f0: 900, f1: 210, sweep: 0.04, tau: 0.06, g: 0.5, shape: 'sq', lp: 2600 }).crackle(0.02, 0.2, 9, 3600, 0.5).done(0.68),
  shieldbreak: () => new Clip(0.95).noise({ type: 'hp', f0: 3000, tau: 0.09, g: 0.6 }).tone({ f0: 1300, f1: 90, sweep: 0.13, tau: 0.2, g: 0.6, shape: 'saw', lp: 2600 }).rattle(0, 0.5, 22, [2400, 3650, 5200], 0.05, 0.4).tone({ f0: 160, f1: 50, tau: 0.09, g: 0.8 }).done(0.85),
  shieldup: () => new Clip(0.8).tone({ f0: 260, f1: 720, sweep: 0.35, lin: true, tau: 0.16, a: 0.2, hold: 0.12, g: 0.5, shape: 'tri' }).tone({ at: 0.32, f0: 1440, tau: 0.12, g: 0.24 }).done(0.45),
  heart: () => new Clip(0.6).tone({ f0: 74, f1: 44, tau: 0.045, a: 0.008, g: 1 }).tone({ at: 0.22, f0: 66, f1: 40, tau: 0.055, a: 0.008, g: 0.75 }).done(0.8),
  roll: () => new Clip(0.6).noise({ type: 'bp', f0: 520, f1: 1200, q: 0.8, tau: 0.09, a: 0.07, g: 0.7 }).tone({ at: 0.2, f0: 120, f1: 55, tau: 0.04, g: 0.7 }).noise({ at: 0.2, f0: 900, f1: 240, tau: 0.05, g: 0.5 }).rattle(0.16, 0.26, 5, [1500, 2600], 0.012, 0.12).done(0.7),
  land: () => new Clip(0.3).tone({ f0: 130, f1: 50, tau: 0.045, g: 1 }).noise({ f0: 1000, f1: 240, tau: 0.04, g: 0.6 }).done(0.7),
  heal: () => new Clip(1.1).noise({ type: 'bp', f0: 1900, f1: 2600, q: 1.1, tau: 0.05, a: 0.05, g: 0.4 }).noise({ at: 0.28, type: 'bp', f0: 1500, f1: 3200, q: 1.4, tau: 0.04, a: 0.07, hold: 0.05, g: 0.5 }).noise({ at: 0.68, type: 'hp', f0: 4200, tau: 0.08, a: 0.02, g: 0.35 }).ring(0.66, [1250, 2300], 0.012, 0.3).done(0.55),
  healed: () => new Clip(0.7).tone({ f0: 523, tau: 0.12, a: 0.01, g: 0.4, shape: 'tri' }).tone({ at: 0.09, f0: 784, tau: 0.16, a: 0.01, g: 0.4, shape: 'tri' }).done(0.42),
  'step-0': () => step(1150, 0.9, 0.5, 0),
  'step-1': () => step(980, 0.8, 0.65, 1),
  'step-2': () => step(1300, 0.9, 0.4, 2),
  'stone-0': () => step(1900, 0.7, 0.2, 0),
  'stone-1': () => step(1650, 0.8, 0.24, 1),
  'steel-0': () => new Clip(0.3).ring(0, [240, 415, 690, 1130], 0.05, 0.5).noise({ type: 'bp', f0: 1500, tau: 0.012, g: 0.5 }).done(0.6),
  'steel-1': () => new Clip(0.3).ring(0, [212, 380, 742, 1010], 0.045, 0.5).noise({ type: 'bp', f0: 1300, tau: 0.014, g: 0.5 }).done(0.6),

  // Shots that hit things
  'on-stone-0': () => new Clip(0.32).noise({ type: 'hp', f0: 2300, tau: 0.007, g: 0.9 }).noise({ type: 'bp', f0: 1700, f1: 600, q: 0.8, tau: 0.03, g: 0.7 }).crackle(0.03, 0.22, 7, 2600, 0.3).done(0.6),
  'on-stone-1': () => new Clip(0.42).noise({ type: 'hp', f0: 2600, tau: 0.006, g: 0.9 }).tone({ at: 0.004, f0: 3300, f1: 1700, sweep: 0.12, tau: 0.08, g: 0.24 }).crackle(0.02, 0.25, 6, 2900, 0.3).done(0.6),
  'on-metal-0': () => new Clip(0.5).ring(0, [930, 1610, 2540, 3870, 5200], 0.09, 0.7).noise({ type: 'hp', f0: 3000, tau: 0.005, g: 0.7 }).done(0.6),
  'on-metal-1': () => new Clip(0.55).ring(0, [710, 1390, 2210, 3420], 0.12, 0.6).tone({ at: 0.006, f0: 4200, f1: 1900, sweep: 0.15, tau: 0.09, g: 0.2 }).noise({ type: 'hp', f0: 3000, tau: 0.005, g: 0.7 }).done(0.6),
  'on-wood': () => new Clip(0.2).ring(0, [410, 690, 1130], 0.018, 0.9).noise({ type: 'bp', f0: 1400, tau: 0.01, g: 0.6 }).done(0.6),
  'on-ground': () => new Clip(0.24).noise({ f0: 1500, f1: 380, sweep: 0.02, tau: 0.03, g: 1 }).crackle(0.02, 0.14, 5, 1700, 0.3).done(0.55),
  tink: () => new Clip(0.24).ring(0, [1980, 3120, 4630], 0.04, 0.8).ring(0.05, [2100, 3300], 0.02, 0.2).done(0.6),

  // Machines
  alert: () =>
    new Clip(0.85)
      .tone({ f0: 250, f1: 520, sweep: 0.12, tau: 0.05, hold: 0.1, a: 0.01, g: 0.7, shape: 'saw', lp: 3000, fm: [0.5, 0.05] })
      .tone({ at: 0.17, f0: 560, f1: 430, sweep: 0.3, tau: 0.13, hold: 0.24, a: 0.008, g: 0.9, shape: 'saw', lp: 2800, fm: [0.25, 0.06], am: (t) => 0.55 + 0.45 * Math.sign(Math.sin(t * 6.28 * 34)) })
      .tone({ at: 0.17, f0: 281, f1: 215, sweep: 0.3, tau: 0.13, hold: 0.24, g: 0.5, shape: 'sq', lp: 1600 })
      .drive(1.8)
      .echo(0.13, 0.16, 1200)
      .done(0.85),
  notice: () =>
    new Clip(0.62)
      .tone({ f0: 430, f1: 820, sweep: 0.08, tau: 0.035, hold: 0.05, a: 0.01, g: 0.6, shape: 'tri', fm: [2, 0.05] })
      .tone({ at: 0.2, f0: 640, f1: 990, sweep: 0.08, tau: 0.06, hold: 0.06, a: 0.01, g: 0.6, shape: 'tri', fm: [2, 0.05] })
      .noise({ at: 0.02, type: 'bp', f0: 1600, f1: 2200, q: 5, tau: 0.12, a: 0.05, hold: 0.2, g: 0.16 })
      .done(0.6),
  calm: () => new Clip(0.6).tone({ f0: 760, f1: 520, sweep: 0.08, tau: 0.05, hold: 0.04, a: 0.01, g: 0.5, shape: 'tri' }).tone({ at: 0.2, f0: 500, f1: 320, sweep: 0.1, tau: 0.08, hold: 0.05, a: 0.01, g: 0.5, shape: 'tri' }).done(0.5),
  chirp: () => new Clip(0.32).tone({ f0: 620, f1: 1650, sweep: 0.04, tau: 0.03, hold: 0.04, g: 0.6, shape: 'saw', lp: 4200, fm: [1.5, 0.12] }).tone({ at: 0.11, f0: 1500, f1: 560, sweep: 0.05, tau: 0.05, g: 0.6, shape: 'saw', lp: 4200, fm: [1.5, 0.12] }).done(0.65),
  tick: () => new Clip(0.06).ring(0, [2700, 4300, 6700], 0.007, 0.8).noise({ type: 'hp', f0: 4000, tau: 0.003, g: 0.4 }).done(0.6),
  leap: () => new Clip(0.6).tone({ f0: 150, f1: 720, sweep: 0.18, lin: true, tau: 0.09, a: 0.03, hold: 0.1, g: 0.5, shape: 'saw', lp: 2600 }).noise({ type: 'bp', f0: 500, f1: 2600, sweep: 0.2, q: 1.2, tau: 0.12, a: 0.07, g: 0.7 }).tone({ f0: 120, f1: 60, tau: 0.05, g: 0.5 }).done(0.8),
  hover: () => new Clip(1).tone({ f0: 92, tau: 9, g: 0.6, shape: 'saw', lp: 780, am: (t) => 0.72 + 0.28 * Math.sin(t * 6.28 * 23) }).tone({ f0: 139, tau: 9, g: 0.35, shape: 'saw', lp: 1100, am: (t) => 0.7 + 0.3 * Math.sin(t * 6.28 * 31) }).tone({ f0: 1130, tau: 9, g: 0.05 }).noise({ type: 'bp', f0: 900, q: 0.8, tau: 9, g: 0.22, am: (t) => 0.6 + 0.4 * Math.sin(t * 6.28 * 23) }).swell().done(0.7),
  zap: () => new Clip(0.36).tone({ f0: 1700, f1: 190, sweep: 0.026, tau: 0.045, g: 0.7, shape: 'saw', lp: 5200 }).noise({ type: 'bp', f0: 3300, f1: 620, sweep: 0.03, q: 0.9, tau: 0.03, g: 0.8 }).tone({ f0: 210, f1: 66, sweep: 0.015, tau: 0.045, g: 0.8 }).drive(1.9).echo(0.1, 0.14, 1200).done(0.8),
  lock: () => new Clip(1.05).tone({ f0: 620, f1: 1500, sweep: 0.95, lin: true, tau: 0.03, hold: 0.9, a: 0.02, g: 0.6, shape: 'tri', am: (t) => (Math.sin(6.28 * (8 * t + 11 * t * t)) > -0.1 ? 1 : 0.12) }).tone({ f0: 310, f1: 750, sweep: 0.95, lin: true, tau: 0.03, hold: 0.9, a: 0.02, g: 0.2, shape: 'sq', lp: 1800 }).done(0.6),
  snap: () => new Clip(0.8).ring(0, [520, 870, 1390, 2210, 3300], 0.16, 0.7).noise({ type: 'bp', f0: 2100, f1: 800, tau: 0.04, g: 0.9 }).crackle(0.03, 0.5, 14, 3400, 0.4).drive(1.5).done(0.85),
  stagger: () => new Clip(0.8).noise({ type: 'bp', f0: 2900, f1: 1500, q: 1.1, tau: 0.16, g: 0.8, am: () => (white() > 0.1 ? 1 : 0.05) }).tone({ f0: 260, f1: 80, sweep: 0.2, tau: 0.16, g: 0.6, shape: 'saw', lp: 1900, am: (t) => 0.6 + 0.4 * Math.sin(t * 6.28 * 41) }).ring(0, [430, 760, 1320], 0.09, 0.5).drive(1.5).done(0.8),
  powerdown: () => new Clip(1.7).tone({ f0: 520, f1: 34, sweep: 0.36, tau: 0.42, g: 0.7, shape: 'saw', lp: 1700, fm: [0.5, 0.06] }).tone({ f0: 780, f1: 50, sweep: 0.42, tau: 0.4, g: 0.25, shape: 'tri' }).rattle(0.45, 0.8, 11, [540, 930, 1620, 2700], 0.05, 0.35).tone({ at: 0.62, f0: 110, f1: 42, tau: 0.09, g: 0.9 }).noise({ at: 0.62, f0: 900, f1: 180, tau: 0.09, g: 0.5 }).drive(1.3).done(0.85),
  fall: () => new Clip(1.2).tone({ f0: 1050, f1: 170, sweep: 0.9, lin: true, tau: 0.09, hold: 0.95, g: 0.45, shape: 'saw', lp: 2400, am: (t) => 0.6 + 0.4 * Math.sin(6.28 * (26 * t - 7 * t * t)) }).noise({ type: 'bp', f0: 1700, f1: 700, sweep: 0.8, q: 0.9, tau: 0.1, hold: 0.9, a: 0.05, g: 0.35 }).done(0.75),
  crash: () => boom(0.7).rattle(0.05, 1, 16, [360, 610, 1040, 1760, 2900], 0.09, 0.4).done(),
  flame: () => new Clip(2.15).noise({ f0: 1500, f1: 900, tau: 0.1, a: 0.07, hold: 1.8, g: 1, q: 0.8, am: () => 0.7 + 0.3 * white() }).noise({ type: 'bp', f0: 190, q: 0.9, tau: 0.1, a: 0.05, hold: 1.8, g: 1, am: () => 0.65 + 0.35 * white() }).crackle(0.1, 1.9, 26, 2600, 0.4).drive(1.4).done(0.85),
  hiss: () => new Clip(0.85).noise({ type: 'hp', f0: 3300, tau: 0.05, a: 0.08, hold: 0.62, g: 0.6 }).ring(0.16, [2300, 3900], 0.01, 0.5).ring(0.34, [2300, 3900], 0.01, 0.5).ring(0.52, [2300, 3900], 0.01, 0.6).noise({ at: 0.56, f0: 1500, f1: 500, tau: 0.09, a: 0.03, g: 0.7 }).done(0.65),
  charge: () => new Clip(1.45).tone({ f0: 90, f1: 760, sweep: 1.35, lin: true, tau: 0.025, hold: 1.34, a: 0.05, g: 0.6, shape: 'saw', lp: 2600, am: (t) => 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(6.28 * (5 * t + 9 * t * t))) }).tone({ f0: 45, f1: 190, sweep: 1.35, lin: true, tau: 0.025, hold: 1.34, a: 0.1, g: 0.5, shape: 'sq', lp: 700 }).noise({ type: 'bp', f0: 700, f1: 2600, sweep: 1, q: 2, tau: 0.03, hold: 1.25, a: 0.4, g: 0.2 }).drive(1.5).done(0.85),
  rumble: () => new Clip(0.62).noise({ f0: 240, f1: 120, tau: 0.16, a: 0.13, hold: 0.06, g: 1.1 }).ring(0.05, [92, 148, 236], 0.16, 0.5).noise({ type: 'bp', f0: 1500, q: 0.8, tau: 0.09, a: 0.12, g: 0.13 }).done(0.8),
  stomp: () => new Clip(0.62).tone({ f0: 110, f1: 36, sweep: 0.03, tau: 0.1, g: 1.2 }).noise({ f0: 1300, f1: 170, sweep: 0.04, tau: 0.08, g: 0.8 }).ring(0.004, [210, 345, 590, 980], 0.09, 0.35).drive(1.6).done(0.85),
  slam: () => new Clip(1.25).tone({ f0: 130, f1: 29, sweep: 0.05, tau: 0.22, g: 1.4 }).noise({ f0: 2700, f1: 130, sweep: 0.07, tau: 0.16, g: 1.1 }).ring(0.003, [187, 263, 412, 655, 910], 0.2, 0.4).drive(2.2).crackle(0.08, 0.7, 16, 1700, 0.18).echo(0.16, 0.2, 700).done(),
  swing: () => new Clip(0.46).noise({ type: 'bp', f0: 260, f1: 1300, sweep: 0.12, q: 1, tau: 0.07, a: 0.1, g: 1 }).tone({ f0: 170, f1: 90, tau: 0.1, a: 0.06, g: 0.25, shape: 'saw', lp: 700 }).done(0.8),
  growl: () => new Clip(1.25).tone({ f0: 96, f1: 58, sweep: 0.6, tau: 0.22, a: 0.09, hold: 0.45, g: 0.9, shape: 'saw', lp: 1500, fm: [0.31, 0.12], am: (t) => 0.55 + 0.45 * Math.sin(t * 6.28 * 27) }).tone({ f0: 143, f1: 82, sweep: 0.6, tau: 0.2, a: 0.09, hold: 0.45, g: 0.5, shape: 'sq', lp: 900, fm: [0.5, 0.08] }).noise({ type: 'bp', f0: 620, f1: 360, sweep: 0.5, q: 2.6, tau: 0.2, a: 0.1, hold: 0.4, g: 0.5, am: (t) => 0.55 + 0.45 * Math.sin(t * 6.28 * 27) }).drive(2.4).echo(0.15, 0.16, 800).done(0.9),
  gatling: () => new Clip(0.3).noise({ type: 'hp', f0: 2200, tau: 0.003, g: 0.8 }).noise({ f0: 5200, f1: 380, sweep: 0.018, tau: 0.03, g: 1.1 }).tone({ f0: 210, f1: 56, sweep: 0.014, tau: 0.05, g: 1 }).drive(2.3).ring(0.02, [920, 1610, 2700], 0.014, 0.14).echo(0.09, 0.14, 900).done(0.88),
  vent: () => new Clip(1.9).noise({ type: 'hp', f0: 2600, f1: 3600, sweep: 1, tau: 0.5, a: 0.02, hold: 0.3, g: 0.6 }).noise({ type: 'bp', f0: 800, tau: 0.4, a: 0.02, hold: 0.2, g: 0.4 }).ring(0, [620, 1480, 2350], 0.2, 0.3).ring(0.5, [580, 1390], 0.16, 0.2).ring(1.1, [545, 1310], 0.14, 0.15).done(0.75),
  spinup: () => {
    const c = new Clip(1.3).tone({ f0: 50, f1: 360, sweep: 1.1, lin: true, tau: 0.03, hold: 1.18, a: 0.08, g: 0.5, shape: 'saw', lp: 1500 }).tone({ f0: 100, f1: 720, sweep: 1.1, lin: true, tau: 0.03, hold: 1.18, a: 0.2, g: 0.14, shape: 'saw', lp: 2600 });
    for (let t = 0.05, gap = 0.13; t < 1.18; t += gap, gap = Math.max(0.03, gap * 0.87)) c.ring(t, [780, 1390, 2300], 0.012, 0.4);
    return c.done(0.8);
  },
  rocket: () => new Clip(1.15).noise({ type: 'bp', f0: 700, f1: 2700, sweep: 0.3, q: 0.7, tau: 0.26, a: 0.008, g: 1 }).tone({ f0: 150, f1: 48, sweep: 0.05, tau: 0.13, g: 1 }).noise({ type: 'hp', f0: 2500, tau: 0.3, a: 0.03, g: 0.3 }).drive(1.6).done(0.85),
  pop: () => new Clip(0.7).noise({ f0: 5200, f1: 230, sweep: 0.04, tau: 0.08, g: 1.2 }).tone({ f0: 200, f1: 52, sweep: 0.03, tau: 0.09, g: 1 }).drive(2.1).crackle(0.05, 0.45, 12, 3000, 0.25).echo(0.13, 0.15, 900).done(0.85),
  boom: () => boom(1).done(0.98),

  // People
  throw: () => new Clip(0.4).ring(0, [2600, 4100], 0.02, 0.4).noise({ at: 0.05, type: 'bp', f0: 500, f1: 1500, q: 0.9, tau: 0.05, a: 0.05, g: 0.7 }).done(0.55),
  fallen: () => new Clip(0.95).noise({ at: 0.05, type: 'bp', f0: 640, f1: 420, q: 2.6, tau: 0.09, a: 0.04, g: 0.6 }).tone({ at: 0.42, f0: 120, f1: 46, tau: 0.07, g: 1.1 }).noise({ at: 0.42, f0: 900, f1: 200, tau: 0.07, g: 0.7 }).rattle(0.42, 0.35, 7, [1300, 2200, 3400], 0.016, 0.22).done(0.75),
  radio: () => new Clip(0.16).noise({ type: 'bp', f0: 1900, q: 1.2, tau: 0.02, hold: 0.03, a: 0.002, g: 0.5 }).tone({ at: 0.045, f0: 1180, tau: 0.012, hold: 0.02, g: 0.3 }).done(0.32),

  // Things to find
  latch: () => new Clip(0.3).ring(0, [980, 1720, 2900], 0.02, 0.8).ring(0.12, [740, 1330, 2500], 0.026, 0.8).noise({ at: 0.12, type: 'bp', f0: 1200, tau: 0.02, g: 0.4 }).done(0.65),
  lid: () => new Clip(0.75).tone({ f0: 160, f1: 340, sweep: 0.4, lin: true, tau: 0.05, a: 0.05, hold: 0.36, g: 0.35, shape: 'saw', lp: 1200 }).noise({ type: 'hp', f0: 3300, tau: 0.09, a: 0.03, hold: 0.1, g: 0.3 }).ring(0.48, [310, 560, 940], 0.05, 0.6).done(0.62),
  take: () => new Clip(0.24).noise({ type: 'bp', f0: 1300, f1: 2400, q: 0.9, tau: 0.025, a: 0.012, g: 0.7 }).tone({ at: 0.03, f0: 620, f1: 930, sweep: 0.03, tau: 0.03, g: 0.5, shape: 'tri' }).done(0.5),
  scrap: () => new Clip(0.42).rattle(0, 0.2, 6, [1900, 3100, 4700], 0.03, 0.5).tone({ at: 0.04, f0: 880, tau: 0.05, g: 0.2, shape: 'tri' }).done(0.5),
  rare: () => new Clip(1).tone({ f0: 659, tau: 0.16, a: 0.005, g: 0.35, shape: 'tri' }).tone({ at: 0.08, f0: 988, tau: 0.2, a: 0.005, g: 0.35, shape: 'tri' }).tone({ at: 0.16, f0: 1319, tau: 0.26, a: 0.005, g: 0.3, shape: 'tri' }).done(0.5),

  // The lift
  lever: () => new Clip(0.7).noise({ type: 'bp', f0: 420, f1: 900, q: 2, tau: 0.09, a: 0.06, g: 0.5 }).ring(0.2, [330, 610, 1080, 1900], 0.05, 0.9).tone({ at: 0.2, f0: 150, f1: 70, tau: 0.04, g: 0.8 }).done(0.8),
  siren: () => new Clip(5.2).tone({ f0: 210, f1: 468, sweep: 0.55, tau: 0.5, a: 0.25, hold: 2.9, g: 0.6, shape: 'saw', lp: 2100 }).tone({ f0: 262, f1: 585, sweep: 0.6, tau: 0.5, a: 0.25, hold: 2.9, g: 0.4, shape: 'saw', lp: 1900 }).drive(1.6).echo(0.21, 0.3, 1300).echo(0.47, 0.22, 900).done(0.85),
  bell: () => new Clip(1.6).ring(0, [932, 1865, 2570, 3890], 0.36, 0.8).ring(0.24, [932, 1865, 2570], 0.42, 0.6).done(0.6),
  winch: () => new Clip(1).tone({ f0: 74, tau: 9, g: 0.5, shape: 'saw', lp: 520 }).tone({ f0: 148.6, tau: 9, g: 0.22, shape: 'sq', lp: 800 }).noise({ type: 'bp', f0: 640, q: 1.4, tau: 9, g: 0.2, am: (t) => 0.5 + 0.5 * Math.sin(t * 6.28 * 9) }).ring(0.1, [520, 930], 0.03, 0.12).ring(0.6, [480, 890], 0.03, 0.12).swell().done(0.7),
  doors: () => new Clip(1.5).noise({ type: 'hp', f0: 2500, tau: 0.16, a: 0.02, g: 0.5 }).tone({ at: 0.1, f0: 95, f1: 130, tau: 0.09, a: 0.08, hold: 0.75, g: 0.45, shape: 'saw', lp: 700 }).noise({ at: 0.1, type: 'bp', f0: 480, q: 1.2, tau: 0.09, a: 0.08, hold: 0.75, g: 0.3 }).ring(1.02, [240, 430, 760, 1290], 0.09, 0.9).tone({ at: 1.02, f0: 130, f1: 48, tau: 0.07, g: 0.9 }).done(0.8),
  dock: () => new Clip(1.4).tone({ f0: 110, f1: 34, tau: 0.15, g: 1.2 }).ring(0, [172, 288, 497, 830, 1370], 0.26, 0.7).noise({ f0: 1500, f1: 200, tau: 0.09, g: 0.7 }).ring(0.27, [205, 350, 640], 0.16, 0.35).echo(0.2, 0.2, 700).done(0.88),

  // Weather
  thunder: () => new Clip(4.4).noise({ type: 'hp', f0: 1400, tau: 0.05, g: 0.5, am: () => (white() > 0 ? 1 : 0.2) }).noise({ f0: 900, f1: 80, sweep: 0.4, tau: 0.7, a: 0.03, g: 1.2, q: 0.6 }).noise({ at: 0.7, f0: 260, f1: 60, sweep: 0.8, tau: 0.6, a: 0.25, g: 1 }).noise({ at: 1.7, f0: 190, f1: 55, sweep: 0.8, tau: 0.6, a: 0.35, g: 0.8 }).drive(1.5).done(0.95),
  wind: () => {
    const c = new Clip(7);
    c.noise({ type: 'bp', f0: 320, q: 0.9, tau: 99, g: 1, am: (t) => 0.55 + 0.3 * Math.sin((t * 6.28) / 5) + 0.15 * Math.sin((t * 6.28) / 1.7) });
    c.noise({ type: 'bp', f0: 760, q: 3.4, tau: 99, g: 0.3, am: (t) => Math.max(0, Math.sin((t * 6.28) / 3.1 + 1)) ** 2 });
    return c.loop(1.5);
  },
  rain: () => new Clip(4).noise({ type: 'hp', f0: 2300, tau: 99, g: 0.6 }).noise({ type: 'bp', f0: 900, q: 0.6, tau: 99, g: 0.4 }).crackle(0, 4, 120, 3200, 0.35).loop(0.6),
  water: () => new Clip(5).noise({ type: 'bp', f0: 520, q: 0.6, tau: 99, g: 0.8, am: (t) => 0.8 + 0.2 * Math.sin((t * 6.28) / 2) }).noise({ type: 'bp', f0: 1900, q: 0.7, tau: 99, g: 0.3 }).loop(1),
  fire: () => new Clip(3.4).noise({ type: 'bp', f0: 260, q: 0.7, tau: 99, g: 0.6, am: () => 0.8 + 0.2 * white() }).crackle(0, 3.4, 46, 2300, 1).loop(0.4),

  // Screens
  ui: () => new Clip(0.07).tone({ f0: 940, f1: 1180, sweep: 0.02, tau: 0.012, g: 0.6, shape: 'tri' }).noise({ type: 'hp', f0: 5000, tau: 0.003, g: 0.2 }).done(0.32),
  back: () => new Clip(0.09).tone({ f0: 760, f1: 540, sweep: 0.02, tau: 0.016, g: 0.6, shape: 'tri' }).done(0.32),
  deny: () => new Clip(0.22).tone({ f0: 210, tau: 0.03, hold: 0.04, g: 0.5, shape: 'sq', lp: 1300 }).tone({ at: 0.09, f0: 170, tau: 0.03, hold: 0.04, g: 0.5, shape: 'sq', lp: 1300 }).done(0.4),
  equip: () => new Clip(0.3).ring(0, [1100, 1900, 3100], 0.014, 0.5).ring(0.075, [720, 1290, 2300], 0.022, 0.7).noise({ at: 0.03, type: 'bp', f0: 1500, tau: 0.02, g: 0.3 }).done(0.55),
  beep: () => new Clip(0.12).tone({ f0: 1320, tau: 0.014, hold: 0.04, g: 0.5, shape: 'tri' }).done(0.4),
  win: () => new Clip(2.6).tone({ f0: 293.7, tau: 0.6, a: 0.02, hold: 0.3, g: 0.3, shape: 'tri' }).tone({ at: 0.18, f0: 440, tau: 0.6, a: 0.02, hold: 0.3, g: 0.3, shape: 'tri' }).tone({ at: 0.36, f0: 587.3, tau: 0.7, a: 0.02, hold: 0.4, g: 0.32, shape: 'tri' }).tone({ at: 0.36, f0: 740, tau: 0.7, a: 0.02, hold: 0.4, g: 0.2, shape: 'tri' }).tone({ f0: 73.4, tau: 0.8, a: 0.03, hold: 0.5, g: 0.5 }).echo(0.27, 0.25, 2400).done(0.6),
  lose: () => new Clip(2.6).tone({ f0: 220, f1: 207, tau: 0.5, a: 0.05, hold: 0.3, g: 0.35, shape: 'tri' }).tone({ at: 0.4, f0: 174.6, f1: 164, tau: 0.7, a: 0.05, hold: 0.3, g: 0.35, shape: 'tri' }).tone({ f0: 55, f1: 49, tau: 0.9, a: 0.05, hold: 0.5, g: 0.6 }).noise({ f0: 400, f1: 120, tau: 0.6, a: 0.1, g: 0.2 }).echo(0.3, 0.25, 1500).done(0.6)
};
