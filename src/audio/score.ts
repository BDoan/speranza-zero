import { RATE } from './clips';

/**
 * The music: three layers of the same length that always run together. How loud each one is follows
 * the raid: air and slow chords while nothing happens, a pulse when something looks for you, drums in
 * a fight.
 */
const BPM = 92;
const BEAT = 60 / BPM;
const BARS = 8;
const LONG = BARS * 4 * BEAT;
/** Two bars each. */
const CHORDS = [
  [38, 50, 57, 62, 65],
  [34, 46, 53, 58, 65],
  [41, 48, 57, 60, 64],
  [36, 48, 55, 58, 62]
];
const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

type Layer = 'air' | 'pulse' | 'drums';

export class Score {
  private parts = new Map<Layer, AudioBuffer>();
  private gains = new Map<Layer, GainNode>();
  private out: GainNode | null = null;
  private ctx: AudioContext | null = null;
  private vol = 0.6;
  /** 0 = quiet, 0.5 = hunted, 1 = in a fight. */
  public tension = 0;
  private now = 0;
  public on = true;

  public async prepare(tick: () => Promise<void>): Promise<void> {
    const n = Math.floor(LONG * RATE);
    const make = (layer: Layer, l: Float32Array, r: Float32Array, peak: number): void => {
      let m = 1e-6;
      for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(l[i]), Math.abs(r[i]));
      for (let i = 0; i < n; i++) {
        l[i] *= peak / m;
        r[i] *= peak / m;
      }
      const b = new AudioBuffer({ length: n, sampleRate: RATE, numberOfChannels: 2 });
      b.copyToChannel(l as Float32Array<ArrayBuffer>, 0);
      b.copyToChannel(r as Float32Array<ArrayBuffer>, 1);
      this.parts.set(layer, b);
    };

    // Air: soft detuned voices, each chord fades into the next one round the end of the loop.
    {
      const l = new Float32Array(n);
      const r = new Float32Array(n);
      const part = 8 * BEAT;
      for (let c = 0; c < CHORDS.length; c++) {
        for (let k = 0; k < CHORDS[c].length; k++) {
          for (const side of [0, 1]) {
            const f = hz(CHORDS[c][k]) * (side ? 1.0026 : 0.9974);
            const out = side ? r : l;
            const from = Math.floor((c * part - 1.4) * RATE);
            const long = Math.floor((part + 2.8) * RATE);
            const g = 0.5 / (1 + k * 0.45);
            const w = (2 * Math.PI * f) / RATE;
            for (let i = 0; i < long; i++) {
              const t = i / RATE;
              const e = Math.min(1, t / 2.8, (part + 2.8 - t) / 2.8);
              const slow = 0.75 + 0.25 * Math.sin(t * 0.9 + k * 1.7 + side);
              const p = w * i;
              const y = Math.sin(p) + 0.32 * Math.sin(2 * p + 0.6) * slow + 0.12 * Math.sin(3 * p + 1.1) * slow;
              out[(from + i + n) % n] += y * e * e * (3 - 2 * e) * g * slow;
            }
          }
        }
        await tick();
      }
      make('air', l, r, 0.5);
    }

    // Pulse: a low string of eighths that opens and closes.
    {
      const l = new Float32Array(n);
      const r = new Float32Array(n);
      const steps = BARS * 8;
      let a = 0;
      let b = 0;
      for (let s = 0; s < steps; s++) {
        const chord = CHORDS[Math.floor(s / 16) % 4];
        const accent = s % 8 === 0 ? 1 : s % 8 === 3 || s % 8 === 6 ? 0.85 : 0.5;
        const f = hz(chord[0] + (s % 8 === 6 ? 12 : 0));
        const from = Math.floor(s * BEAT * 0.5 * RATE);
        const long = Math.floor(BEAT * 0.62 * RATE);
        const open = 260 + 520 * (0.5 - 0.5 * Math.cos((s / steps) * 4 * Math.PI)) + accent * 160;
        let ph = 0;
        for (let i = 0; i < long; i++) {
          const t = i / RATE;
          ph += f / RATE;
          const p = ph - Math.floor(ph);
          const q = (ph * 1.004) % 1;
          const x = 2 * p - 1 + (2 * q - 1) * 0.6;
          const k = 1 - Math.exp((-2 * Math.PI * (open * Math.exp(-t * 5) + 90)) / RATE);
          a += (x - a) * k;
          b += (a - b) * k;
          const e = Math.min(1, t / 0.006) * Math.exp(-t * 6.5) * Math.min(1, (long - i) / 300);
          const y = b * e * accent;
          const j = (from + i) % n;
          l[j] += y;
          r[j] += y;
        }
        if (s % 16 === 15) await tick();
      }
      // High answers, left and right.
      const line = [4, -1, 3, -1, 4, -1, 2, 3, -1, 4, -1, 3, -1, 2, -1, -1];
      for (let s = 0; s < BARS * 8; s++) {
        const k = line[s % 16];
        if (k < 0) continue;
        const f = hz(CHORDS[Math.floor(s / 16) % 4][k] + 12);
        const from = Math.floor(s * BEAT * 0.5 * RATE);
        for (let e = 0; e < 3; e++) {
          const off = from + Math.floor(e * BEAT * 0.75 * RATE);
          const g = 0.075 * Math.pow(0.5, e);
          const out = (s + e) % 2 ? l : r;
          for (let i = 0; i < RATE * 0.5; i++) out[(off + i) % n] += Math.sin((2 * Math.PI * f * i) / RATE) * Math.exp(-i / (RATE * 0.09)) * Math.min(1, i / 60) * g;
        }
      }
      make('pulse', l, r, 0.6);
    }

    // Drums: big low drums and a dry metal tick.
    {
      const l = new Float32Array(n);
      const r = new Float32Array(n);
      const hit = (at: number, f: number, tau: number, g: number, pan: number, snap: number): void => {
        const from = Math.floor(at * RATE);
        let ph = 0;
        let y = 0;
        const long = Math.floor(tau * 6 * RATE);
        for (let i = 0; i < long; i++) {
          const t = i / RATE;
          ph += (f * (1 + 1.9 * Math.exp(-t / 0.016))) / RATE;
          y += (Math.random() * 2 - 1 - y) * 0.35;
          const x = Math.tanh((Math.sin(6.28318 * ph) * Math.exp(-t / tau) + y * snap * Math.exp(-t / 0.03)) * 1.6) * g;
          const j = (from + i) % n;
          l[j] += x * (1 - pan);
          r[j] += x * (1 + pan);
        }
      };
      const tick2 = (at: number, g: number, pan: number): void => {
        const from = Math.floor(at * RATE);
        let y = 0;
        for (let i = 0; i < RATE * 0.05; i++) {
          const w = Math.random() * 2 - 1;
          y += (w - y) * 0.6;
          const x = (w - y) * Math.exp(-i / (RATE * 0.009)) * g;
          const j = (from + i) % n;
          l[j] += x * (1 - pan);
          r[j] += x * (1 + pan);
        }
      };
      for (let bar = 0; bar < BARS; bar++) {
        const at = bar * 4 * BEAT;
        for (const [b, g] of [[0, 1], [0.75, 0.6], [1.5, 0.8], [2.5, 0.95], [3.25, 0.55]]) hit(at + b * BEAT, 47, 0.16, g * 0.8, 0, 0.35);
        for (const [b, g] of [[1, 0.7], [3, 0.75]]) hit(at + b * BEAT, 118, 0.09, g * 0.6, 0.15, 1.2);
        if (bar % 2) for (const [b, f, p] of [[3.5, 98, -0.35], [3.66, 82, -0.1], [3.83, 70, 0.25]]) hit(at + b * BEAT, f, 0.11, 0.5, p, 0.4);
        for (let s = 0; s < 16; s++) tick2(at + s * 0.25 * BEAT, (s % 4 === 2 ? 0.3 : 0.14) * (0.8 + Math.random() * 0.3), s % 2 ? 0.4 : -0.4);
        await tick();
      }
      make('drums', l, r, 0.75);
    }
  }

  public start(ctx: AudioContext, to: AudioNode): void {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = this.vol * 0.55;
    this.out.connect(to);
    const at = ctx.currentTime + 0.1;
    this.parts.forEach((buffer, layer) => {
      const s = ctx.createBufferSource();
      s.buffer = buffer;
      s.loop = true;
      const g = ctx.createGain();
      g.gain.value = 0;
      s.connect(g).connect(this.out!);
      s.start(at);
      this.gains.set(layer, g);
    });
  }

  public volume(v: number): void {
    this.vol = v;
    this.out?.gain.setTargetAtTime(v * 0.55, this.ctx!.currentTime, 0.1);
  }

  public update(dt: number): void {
    if (!this.ctx) return;
    // Rises at once, calms down slowly.
    const k = this.tension > this.now ? 1.4 : 0.22;
    this.now += (this.tension - this.now) * (1 - Math.exp(-k * dt));
    const t = this.ctx.currentTime;
    const on = this.on ? 1 : 0;
    const x = this.now;
    this.gains.get('air')?.gain.setTargetAtTime(on * (0.75 - 0.35 * x), t, 0.3);
    this.gains.get('pulse')?.gain.setTargetAtTime(on * Math.min(1, Math.max(0, (x - 0.18) * 2.2)) * 0.8, t, 0.3);
    this.gains.get('drums')?.gain.setTargetAtTime(on * Math.min(1, Math.max(0, (x - 0.6) * 3)) * 0.9, t, 0.2);
  }
}
