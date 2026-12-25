/**
 * What no recording can say: signals, shields, the beeps of machines and buttons. Made from noise, tones and ringing
 * metal when the game loads. Everything that exists out there is a recording, mixed by tools/audio/mix.py. A clip is
 * built from layers the way a sound designer stacks recordings: the crack, the body, the thump, the mechanics, the echo.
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

/** How to make each sound. Values are functions so that they are only built when the game loads. */
export const CLIPS: Record<string, () => Float32Array> = {
  // Guns
  empty: () => new Clip(0.08).ring(0, [1900, 2740, 4100], 0.006, 0.6).noise({ type: 'hp', f0: 3000, tau: 0.004, g: 0.2 }).done(0.5),

  // What a hit tells you
  hit: () => new Clip(0.07).tone({ f0: 1750, f1: 1500, tau: 0.009, g: 0.8 }).noise({ type: 'hp', f0: 5200, tau: 0.005, g: 0.35 }).done(0.55),
  plate: () => new Clip(0.14).ring(0, [690, 1130, 1840, 2700], 0.02, 0.7).noise({ type: 'bp', f0: 2400, tau: 0.006, g: 0.3 }).done(0.5),
  shieldhit: () => new Clip(0.14).tone({ f0: 1500, f1: 640, sweep: 0.02, tau: 0.024, g: 0.5, shape: 'sq', lp: 3800 }).noise({ type: 'bp', f0: 3600, tau: 0.014, g: 0.35 }).done(0.5),

  // You
  shieldhurt: () => new Clip(0.3).noise({ type: 'bp', f0: 2600, f1: 1100, q: 1.2, tau: 0.05, g: 0.7 }).tone({ f0: 900, f1: 210, sweep: 0.04, tau: 0.06, g: 0.5, shape: 'sq', lp: 2600 }).crackle(0.02, 0.2, 9, 3600, 0.5).done(0.68),
  shieldup: () => new Clip(0.8).tone({ f0: 260, f1: 720, sweep: 0.35, lin: true, tau: 0.16, a: 0.2, hold: 0.12, g: 0.5, shape: 'tri' }).tone({ at: 0.32, f0: 1440, tau: 0.12, g: 0.24 }).done(0.45),
  heart: () => new Clip(0.6).tone({ f0: 74, f1: 44, tau: 0.045, a: 0.008, g: 1 }).tone({ at: 0.22, f0: 66, f1: 40, tau: 0.055, a: 0.008, g: 0.75 }).done(0.8),
  healed: () => new Clip(0.7).tone({ f0: 523, tau: 0.12, a: 0.01, g: 0.4, shape: 'tri' }).tone({ at: 0.09, f0: 784, tau: 0.16, a: 0.01, g: 0.4, shape: 'tri' }).done(0.42),

  // Shots that hit things
  tink: () => new Clip(0.24).ring(0, [1980, 3120, 4630], 0.04, 0.8).ring(0.05, [2100, 3300], 0.02, 0.2).done(0.6),

  // Machines
  notice: () =>
    new Clip(0.62)
      .tone({ f0: 430, f1: 820, sweep: 0.08, tau: 0.035, hold: 0.05, a: 0.01, g: 0.6, shape: 'tri', fm: [2, 0.05] })
      .tone({ at: 0.2, f0: 640, f1: 990, sweep: 0.08, tau: 0.06, hold: 0.06, a: 0.01, g: 0.6, shape: 'tri', fm: [2, 0.05] })
      .noise({ at: 0.02, type: 'bp', f0: 1600, f1: 2200, q: 5, tau: 0.12, a: 0.05, hold: 0.2, g: 0.16 })
      .done(0.6),
  calm: () => new Clip(0.6).tone({ f0: 760, f1: 520, sweep: 0.08, tau: 0.05, hold: 0.04, a: 0.01, g: 0.5, shape: 'tri' }).tone({ at: 0.2, f0: 500, f1: 320, sweep: 0.1, tau: 0.08, hold: 0.05, a: 0.01, g: 0.5, shape: 'tri' }).done(0.5),
  tick: () => new Clip(0.06).ring(0, [2700, 4300, 6700], 0.007, 0.8).noise({ type: 'hp', f0: 4000, tau: 0.003, g: 0.4 }).done(0.6),
  fall: () => new Clip(1.2).tone({ f0: 1050, f1: 170, sweep: 0.9, lin: true, tau: 0.09, hold: 0.95, g: 0.45, shape: 'saw', lp: 2400, am: (t) => 0.6 + 0.4 * Math.sin(6.28 * (26 * t - 7 * t * t)) }).noise({ type: 'bp', f0: 1700, f1: 700, sweep: 0.8, q: 0.9, tau: 0.1, hold: 0.9, a: 0.05, g: 0.35 }).done(0.75),
  swing: () => new Clip(0.46).noise({ type: 'bp', f0: 260, f1: 1300, sweep: 0.12, q: 1, tau: 0.07, a: 0.1, g: 1 }).tone({ f0: 170, f1: 90, tau: 0.1, a: 0.06, g: 0.25, shape: 'saw', lp: 700 }).done(0.8),

  // People
  radio: () => new Clip(0.16).noise({ type: 'bp', f0: 1900, q: 1.2, tau: 0.02, hold: 0.03, a: 0.002, g: 0.5 }).tone({ at: 0.045, f0: 1180, tau: 0.012, hold: 0.02, g: 0.3 }).done(0.32),

  // Weather
  water: () => new Clip(5).noise({ type: 'bp', f0: 520, q: 0.6, tau: 99, g: 0.8, am: (t) => 0.8 + 0.2 * Math.sin((t * 6.28) / 2) }).noise({ type: 'bp', f0: 1900, q: 0.7, tau: 99, g: 0.3 }).loop(1),

  // Screens
  ui: () => new Clip(0.07).tone({ f0: 940, f1: 1180, sweep: 0.02, tau: 0.012, g: 0.6, shape: 'tri' }).noise({ type: 'hp', f0: 5000, tau: 0.003, g: 0.2 }).done(0.32),
  back: () => new Clip(0.09).tone({ f0: 760, f1: 540, sweep: 0.02, tau: 0.016, g: 0.6, shape: 'tri' }).done(0.32),
  deny: () => new Clip(0.22).tone({ f0: 210, tau: 0.03, hold: 0.04, g: 0.5, shape: 'sq', lp: 1300 }).tone({ at: 0.09, f0: 170, tau: 0.03, hold: 0.04, g: 0.5, shape: 'sq', lp: 1300 }).done(0.4),
  beep: () => new Clip(0.12).tone({ f0: 1320, tau: 0.014, hold: 0.04, g: 0.5, shape: 'tri' }).done(0.4),
};
