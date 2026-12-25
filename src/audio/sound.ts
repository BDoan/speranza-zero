import * as THREE from 'three';
import { options } from '../config/tuning';
import { WeaponBuild } from '../types/game';
import { Surface } from '../world/solids';
import { ARSENAL_CLIPS, ARSENAL_REACH } from './arsenalClips';
import { CLIPS, RATE } from './clips';
import { Score } from './score';

/** How far a sound carries, in metres. Everything not listed: 34. */
const REACH: Record<string, number> = {
  ...ARSENAL_REACH,
  boom: 170, crash: 130, slam: 90, siren: 210, thunder: 400, rocket: 90, pop: 80, gatling: 120, alert: 62, growl: 60, powerdown: 46,
  charge: 48, spinup: 52, lock: 60, vent: 44, zap: 70, snap: 50, stomp: 40, rumble: 30, hover: 26, tick: 12, step: 15, flame: 44, hiss: 40,
  dock: 90, doors: 36, winch: 60, bell: 50, fall: 60, swing: 40, leap: 40, tink: 24, whizz: 20, throw: 24, lid: 20, latch: 16, fire: 12, water: 46, heal: 18, reload: 20
};

const GUN_REACH: Record<WeaponBuild['platform'], number> = {
  carbine74: 130, vesper9: 105, ferro308: 190, kestrel12: 150, twiceshy: 180, bellringer: 180, sawtooth: 90, cloudburst: 100, livewire: 70, millrace: 150
};
/** Every sound of the game; those of the unusual guns have a file of their own. */
const ALL = { ...CLIPS, ...ARSENAL_CLIPS };

export interface Loop {
  /** Moves it and sets how loud and how fast it runs. No place: it is everywhere. */
  set(p: THREE.Vector3 | null, volume: number, rate?: number): void;
  stop(): void;
}

const v = new THREE.Vector3();

/** Plays the clips from where they happen, with the valley's echo. */
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private world!: GainNode;
  private dull!: BiquadFilterNode;
  private hall!: GainNode;
  private bank = new Map<string, AudioBuffer>();
  private voices: { gain: number; end: number; src: AudioBufferSourceNode }[] = [];
  private ear = new THREE.Vector3();
  private right = new THREE.Vector3(1, 0, 0);
  private front = new THREE.Vector3(0, 0, -1);
  private loops = new Set<{ update(): void }>();
  private muffle = 0;
  private stepTurn = 0;
  private last = new Map<string, number>();
  public readonly score = new Score();
  /** Tells whether something solid is between the ear and a place. */
  public blocked: ((p: THREE.Vector3) => boolean) | null = null;
  private muted = false;

  /** Makes every clip, a few at a time so that the loading screen keeps moving. */
  public async prepare(tick: () => Promise<void>, progress?: (k: number) => void): Promise<void> {
    if (typeof AudioBuffer === 'undefined') return;
    const names = Object.keys(ALL);
    let t = performance.now();
    for (let i = 0; i < names.length; i++) {
      if (!this.bank.has(names[i])) this.keep(names[i], ALL[names[i]]());
      if (performance.now() - t > 24) {
        progress?.(i / names.length);
        await tick();
        t = performance.now();
      }
    }
    await this.score.prepare(tick);
  }

  private keep(name: string, data: Float32Array): void {
    const b = new AudioBuffer({ length: data.length, sampleRate: RATE, numberOfChannels: 1 });
    b.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
    this.bank.set(name, b);
  }

  /** Browsers only start sound after a touch: call this from one. */
  public unlock(): void {
    if (typeof AudioContext === 'undefined') return;
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
      this.master = c.createGain();
      const limit = c.createDynamicsCompressor();
      limit.threshold.value = -13;
      limit.knee.value = 9;
      limit.ratio.value = 7;
      limit.attack.value = 0.002;
      limit.release.value = 0.16;
      this.dull = c.createBiquadFilter();
      this.dull.type = 'lowpass';
      this.dull.frequency.value = 20000;
      this.world = c.createGain();
      this.world.connect(this.dull).connect(this.master);
      this.master.connect(limit).connect(c.destination);
      this.hall = c.createGain();
      this.hall.gain.value = 0.55;
      const room = c.createConvolver();
      room.buffer = this.valley(c);
      this.hall.connect(room).connect(this.dull);
      this.score.start(c, this.master);
      this.apply();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  public pause(on: boolean): void {
    if (!this.ctx) return;
    if (on) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  public apply(): void {
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(this.muted ? 0 : options.volume, this.ctx.currentTime, 0.04);
    this.score.volume(options.music);
  }

  public mute(on: boolean): void {
    this.muted = on;
    this.apply();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /** The echo of a valley with a concrete dam at its end: a few clear answers, then a soft tail. */
  private valley(c: AudioContext): AudioBuffer {
    const long = 1.9;
    const n = Math.floor(long * c.sampleRate);
    const b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let y = 0;
      for (let i = 0; i < n; i++) {
        const t = i / c.sampleRate;
        const k = 0.5 * Math.exp(-t * 4) + 0.07;
        y += ((Math.random() * 2 - 1) * Math.exp(-t * 3.1) - y) * k;
        d[i] = y * Math.min(1, t * 14) * 0.6;
      }
      for (const [at, g] of [[0.043, 0.3], [0.097, 0.24], [0.171, 0.2], [0.29, 0.17], [0.44, 0.11]]) {
        const from = Math.floor((at + ch * 0.006) * c.sampleRate);
        for (let i = 0; i < 180; i++) d[from + i] += (Math.random() * 2 - 1) * g * Math.exp(-i / 45);
      }
    }
    return b;
  }

  public listener(p: THREE.Vector3, front: THREE.Vector3): void {
    this.ear.copy(p);
    this.front.copy(front).setY(0).normalize();
    this.right.set(-this.front.z, 0, this.front.x);
  }

  public update(dt: number): void {
    if (!this.ctx) return;
    this.muffle = Math.max(0, this.muffle - dt);
    const f = 20000 * Math.pow(0.028, Math.min(1, this.muffle));
    this.dull.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.05);
    this.loops.forEach((l) => l.update());
    this.score.update(dt);
  }

  /** After a blast close by the world goes quiet for a moment. */
  public stun(seconds: number): void {
    this.muffle = Math.max(this.muffle, seconds);
  }

  private place(p: THREE.Vector3, reach: number): { g: number; pan: number; tone: number; far: number } {
    v.subVectors(p, this.ear);
    const d = v.length();
    const near = 2.2 + reach * 0.05;
    const u = Math.max(0, d - near);
    const g = (near / (near + u * 1.25)) * Math.max(0, 1 - (d / reach) ** 2);
    v.y = 0;
    const flat = v.length() || 1;
    const side = v.dot(this.right) / flat;
    const back = Math.max(0, -v.dot(this.front) / flat);
    return { g, pan: side * Math.min(0.85, d / 5), tone: 18000 * Math.exp(-d / (30 + reach * 0.35)) * (1 - back * 0.45), far: Math.min(1, d / 45) };
  }

  public play(id: string, p?: THREE.Vector3 | null, vol = 1, rate = 1): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    if (id === 'step') {
      this.stepTurn = (this.stepTurn + 1) % 3;
      this.start(`step-${this.stepTurn}`, p, vol, rate, REACH.step);
      return;
    }
    // The same sound ten times in one moment is only louder, not better.
    const now = c.currentTime;
    if (now - (this.last.get(id) ?? -1) < 0.028) return;
    this.last.set(id, now);
    this.start(id, p, vol, rate, REACH[id] ?? 34);
  }

  private start(clip: string, p: THREE.Vector3 | null | undefined, vol: number, rate: number, reach: number): void {
    const c = this.ctx;
    const buffer = this.bank.get(clip);
    if (!c || c.state !== 'running' || !buffer) return;
    const now = c.currentTime;
    let g = vol;
    let pan = 0;
    let tone = 20000;
    let send = p ? 0.16 : 0;
    if (p) {
      const a = this.place(p, reach);
      g *= a.g;
      pan = a.pan;
      tone = a.tone;
      send += a.far * 0.7;
      if (g > 0.03 && reach > 30 && this.blocked?.(p)) {
        tone *= 0.32;
        g *= 0.72;
        send += 0.25;
      }
    }
    if (g < 0.006) return;
    this.voices = this.voices.filter((x) => x.end > now);
    if (this.voices.length >= 26) {
      let low = this.voices[0];
      for (const x of this.voices) if (x.gain < low.gain) low = x;
      if (low.gain > g) return;
      low.src.stop();
      this.voices.splice(this.voices.indexOf(low), 1);
    }
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const gain = c.createGain();
    gain.gain.value = g;
    let node: AudioNode = src;
    if (tone < 15000) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = Math.max(260, tone);
      f.Q.value = 0.4;
      node = node.connect(f);
    }
    node = node.connect(gain);
    if (pan) {
      const s = c.createStereoPanner();
      s.pan.value = pan;
      node = node.connect(s);
    }
    node.connect(this.world);
    if (send > 0.02) {
      const e = c.createGain();
      e.gain.value = send;
      gain.connect(e).connect(this.hall);
    }
    src.start();
    this.voices.push({ gain: g, end: now + buffer.duration / rate, src });
  }

  /** A gunshot. Without a place it is your own: full, close, with the valley's answer. */
  public shot(gun: WeaponBuild['platform'], quiet: boolean, p?: THREE.Vector3): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const clip = `${quiet ? 'quiet' : 'gun'}-${gun}`;
    const rate = 0.97 + Math.random() * 0.06;
    if (p) {
      this.start(clip, p, 1, rate, quiet ? 32 : GUN_REACH[gun]);
      return;
    }
    this.start(clip, null, quiet ? 0.5 : 0.62, rate, 1);
    const b = this.bank.get(clip);
    if (!b || quiet) return;
    const s = c.createBufferSource();
    s.buffer = b;
    s.playbackRate.value = rate * 0.94;
    const e = c.createGain();
    e.gain.value = 0.3;
    s.connect(e).connect(this.hall);
    s.start();
  }

  /** Your own feet, by what you stand on. */
  public foot(kind: Surface, vol: number): void {
    this.stepTurn++;
    const id = kind === Surface.Ground ? `step-${this.stepTurn % 3}` : kind === Surface.Metal ? `steel-${this.stepTurn % 2}` : `stone-${this.stepTurn % 2}`;
    this.start(id, null, vol, 0.92 + Math.random() * 0.14, 1);
  }

  /** A bullet that hits a wall. */
  public impact(p: THREE.Vector3, kind: Surface): void {
    const now = this.ctx?.currentTime ?? 0;
    if (now - (this.last.get('impact') ?? -1) < 0.035) return;
    this.last.set('impact', now);
    const two = Math.random() < 0.5 ? 0 : 1;
    const id = kind === Surface.Metal ? `on-metal-${two}` : kind === Surface.Wood ? 'on-wood' : kind === Surface.Ground ? 'on-ground' : `on-stone-${two}`;
    this.start(id, p, 0.5, 0.9 + Math.random() * 0.25, 30);
  }

  /** Small hard things that bounce. */
  public tink(p: THREE.Vector3): void {
    this.start('tink', p, 0.6, 0.9 + Math.random() * 0.2, 24);
  }

  public loop(id: string): Loop {
    let src: AudioBufferSourceNode | null = null;
    let gain: GainNode;
    let pan: StereoPannerNode;
    let tone: BiquadFilterNode;
    const at = new THREE.Vector3();
    let everywhere = true;
    let vol = 0;
    let rate = 1;
    const me = {
      update: (): void => {
        const c = this.ctx;
        const buffer = this.bank.get(id);
        if (!c || !buffer) return;
        if (!src) {
          if (vol <= 0) return;
          src = c.createBufferSource();
          src.buffer = buffer;
          src.loop = true;
          tone = c.createBiquadFilter();
          tone.type = 'lowpass';
          tone.Q.value = 0.4;
          gain = c.createGain();
          gain.gain.value = 0;
          pan = c.createStereoPanner();
          src.connect(tone).connect(gain).connect(pan).connect(this.world);
          src.start(0, Math.random() * buffer.duration);
        }
        const t = c.currentTime;
        let g = vol;
        let f = 20000;
        let s = 0;
        if (!everywhere) {
          const a = this.place(at, REACH[id] ?? 34);
          g *= a.g;
          f = a.tone;
          s = a.pan;
        }
        gain.gain.setTargetAtTime(g, t, 0.12);
        tone.frequency.setTargetAtTime(Math.max(260, f), t, 0.12);
        pan.pan.setTargetAtTime(s, t, 0.08);
        src.playbackRate.setTargetAtTime(rate, t, 0.1);
      }
    };
    this.loops.add(me);
    return {
      set: (p, volume, r = 1) => {
        everywhere = !p;
        if (p) at.copy(p);
        vol = volume;
        rate = r;
      },
      stop: () => {
        this.loops.delete(me);
        if (!src || !this.ctx) return;
        gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
        src.stop(this.ctx.currentTime + 0.8);
        src = null;
      }
    };
  }
}
