import * as THREE from 'three';
import { assets } from '../assets/loader';
import { options } from '../config/tuning';
import { WeaponBuild } from '../types/game';
import { Surface } from '../world/solids';
import { CLIPS, RATE } from './clips';
import { Line, Quips } from './quips';
import { Score } from './score';
import { Speech, Voices } from './voices';

/** How far a sound carries, in metres. Everything not listed: 34. */
const REACH: Record<string, number> = {
  boom: 170, bigboom: 300, crash: 130, bigdie: 130, roar: 160, firework: 240, slam: 90, siren: 210, thunder: 400, rocket: 90, pop: 80, gatling: 120, alert: 62, growl: 60, powerdown: 46,
  charge: 48, spinup: 52, lock: 60, vent: 44, zap: 70, snap: 50, stomp: 40, rumble: 30, hover: 26, tick: 12, step: 15, flame: 44, hiss: 40,
  dock: 90, doors: 36, winch: 60, bell: 50, fall: 60, swing: 40, leap: 40, tink: 24, whizz: 20, throw: 24, lid: 20, latch: 16, fire: 12, water: 46, heal: 18, reload: 20,
  'main-switch': 130, 'lamps-on': 70, vault: 70, wake: 50, generator: 26, turbine: 44, drip: 14, groan: 90, 'shift-horn': 400, muzak: 16,
  'millrace-up': 52, 'blade-bounce': 48, 'blade-cut': 34, 'blade-stick': 40, 'zap-jump': 40,
  'on-piano': 60, 'on-toilet': 40, 'on-radio': 40, 'on-safe': 50, 'on-crystal': 46, 'on-ammo': 60, 'on-paper': 18, 'on-clothes': 18, 'on-leaves': 18, 'on-keys': 22,
  'gale-tent': 130, 'gale-pop': 60, 'gale-bell': 50, 'gale-leak': 46, 'gale-ball': 40,
  'land-wood': 26, 'land-metal': 30, 'land-soft': 18, 'land-glass': 24, 'break-wood': 46, 'break-metal': 50, nail: 20, 'picture-falls': 36, 'door-creaks': 30, 'door-falls': 60, 'chain-snaps': 50, 'chandelier-falls': 100, 'takes-off': 60, foam: 50, 'on-sand': 22,
  'sling-snaps': 200, 'rotor-falls': 300,
  till: 40, drum: 80, again: 30, shush: 24, boing: 46, bowl: 60, stamp: 40, shutter: 40, 'chord-1': 90, 'chord-2': 100, 'chord-3': 130, drop: 130, bus: 130, gavel: 130, snore: 30, shrink: 40, like: 20,
  'motor-horn': 120, 'motor-beep': 110, 'motor-bell': 100, 'motor-chime': 44, 'motor-hit': 36, 'motor-boils': 80, 'motor-falls': 120, 'motor-lands': 170, 'motor-tyre': 36,
  'post-creaks': 60, 'post-falls': 100, 'short-circuit': 90,
  'train-rolls': 400, 'train-brakes': 260, 'level-crossing': 120, cow: 130, 'church-bell': 420, 'wheel-rolls': 80, squash: 60, polka: 70,
  toot: 70, cock: 40, 'jack-pop': 60, 'gun-hush': 30, umbrella: 36, carried: 80, clock: 24, alarm: 44, sizzle: 30, mallow: 12, lamp: 64, gull: 60,
  bonk: 40, splat: 26, slip: 46, squeak: 40, quack: 80, peep: 26, freeze: 44, snowman: 40, thaw: 46, scratch: 60, disco: 60,
  inflate: 40, pfft: 60, baa: 24,
  projector: 26, 'film-love': 60, 'film-horror': 60, 'film-slides': 60, popcorn: 24, 'film-tears': 60, 'crowd-aww': 46, 'crowd-boo': 60, 'crowd-scream': 90, 'crowd-claps': 60, 'popcorn-bursts': 80
};
/** Bands, organs and music boxes. Where one of them plays, the raid's own music steps back. */
const BANDS = new Set(['muzak', 'musicbox', 'polka', 'disco', 'film-love', 'film-horror', 'film-slides']);
/** What things say, by the first part of its name, and how far it carries. The band steps back as long as it lasts, and the mountains hardly answer. */
const SPOKEN: Record<string, number> = { gps: 90, car: 160, truck: 160, bus: 160 };
const spoken = (id: string): number | undefined => (id.includes('-') ? SPOKEN[id.slice(0, id.indexOf('-'))] : undefined);
/** Through walls and ceilings these are dull, although they do not carry far. */
const DULLED = new Set(['step', 'stone', 'steel', 'wood', 'snow', 'hover', 'rumble', 'reload', 'heal', 'throw']);
/** Words have to be understood: they carry farther than such a throat would, and are half as loud after so many metres. */
const VOICE_REACH = 95;
const VOICE_HALF = 28;

const GUN_REACH: Record<WeaponBuild['platform'], number> = {
  carbine74: 130, vesper9: 105, ferro308: 190, kestrel12: 150, twiceshy: 180, bellringer: 180, sawtooth: 90, cloudburst: 100, livewire: 70, millrace: 150,
  hush: 30, riveter: 100, stoker: 70, breakwater: 260, clerk9: 100, biscuit45: 100, farmhand30: 200, gatecrash12: 145, postman5: 130, porter60: 160, peashooter: 34, lastword: 170, partypopper: 90, cryforhelp: 110
};
/** The plain guns sound like relatives of theirs, higher or deeper. */
const SOUNDS_LIKE: Partial<Record<WeaponBuild['platform'], [gun: WeaponBuild['platform'], rate: number]>> = {
  clerk9: ['vesper9', 1.22], biscuit45: ['vesper9', 0.74], farmhand30: ['ferro308', 1.12], gatecrash12: ['kestrel12', 1.2], postman5: ['carbine74', 1.18], porter60: ['carbine74', 0.8],
  peashooter: ['hush', 1.7], lastword: ['bellringer', 0.84], partypopper: ['kestrel12', 1.45], cryforhelp: ['cloudburst', 1.25]
};
/** Written by tools/audio/mix.py: where each recorded sound begins in its file, and how long it is. Several places: several takes. */
interface Places {
  clips: Record<string, [number, number][]>;
  /** Long pieces that go round: where the bytes of each begin in rounds.ogg, how many there are, and how many seconds one round is. */
  rounds: Record<string, [number, number, number]>;
  /** What is said: where its bytes begin in voice.ogg, how many there are, and how many seconds that is. */
  lines: Record<Line, [number, number, number]>;
}
/** The band steps back for these: how far, and for how many seconds. */
const DUCK: Record<string, [number, number]> = {
  bigboom: [0.3, 1.5], boom: [0.55, 0.4], roar: [0.35, 1.8], bigdie: [0.5, 1.2], 'ringer-big': [0.4, 1.2], slam: [0.55, 0.4], thunder: [0.6, 1], 'shift-horn': [0.45, 1.8], scratch: [0.05, 5.4], 'chandelier-falls': [0.4, 0.9],
  'sling-snaps': [0.3, 1.9], 'rotor-falls': [0.25, 2.2], 'chord-3': [0.45, 1.2], drop: [0.25, 1.2], gavel: [0.55, 0.5],
  'motor-lands': [0.45, 0.8], 'post-falls': [0.6, 0.4], 'short-circuit': [0.6, 0.6],
  // For a moment nothing is heard but the strip that slaps against the reel.
  'film-tears': [0.05, 2.4], 'popcorn-bursts': [0.6, 0.5]
};
/** So far it steps back for what things say. */
const DUCK_SPOKEN = 0.6;

export interface Loop {
  /** Moves it and sets how loud and how fast it runs. No place: it is everywhere. */
  set(p: THREE.Vector3 | null, volume: number, rate?: number): void;
  stop(): void;
}

/** A stretch of a longer recording, or a whole clip. */
export interface Take {
  b: AudioBuffer;
  at: number;
  long: number;
}

/** A long piece that is only heard in one place. It stays packed until somebody plays it there, and is gone again after that. */
interface Round {
  file: ArrayBuffer;
  long: number;
  /** So many play it at the moment. */
  users: number;
  take?: Take;
  /** Somebody is unpacking it, or has found out that it cannot be done. */
  busy?: boolean;
}
/** Seconds of the rounds before and after that are packed with it, because packing smears both ends. */
const LAP = 0.1;

/** How loud the walls answer, wherever they are. */
const HALL = 0.55;

/** What comes back from walls: a few clear answers as (second, how loud), then a tail. */
interface Echo {
  long: number;
  /** How fast it dies away, how fast it gets duller, and how dull it is in the end. */
  fall: number;
  dulls: number;
  dull: number;
  /** How fast the tail sets in after the sound itself. */
  sets: number;
  first: [number, number][];
}
const ECHOES: Record<'valley' | 'room' | 'hall', Echo> = {
  /** Mountains, and a concrete dam at the end. */
  valley: { long: 1.9, fall: 3.1, dulls: 4, dull: 0.07, sets: 14, first: [[0.043, 0.3], [0.097, 0.24], [0.171, 0.2], [0.29, 0.17], [0.44, 0.11]] },
  /** A room with carpets, curtains and a bed. */
  room: { long: 0.55, fall: 11, dulls: 9, dull: 0.16, sets: 260, first: [[0.006, 0.3], [0.011, 0.26], [0.019, 0.2], [0.031, 0.13]] },
  /** Marble from wall to wall. */
  hall: { long: 2.1, fall: 2.9, dulls: 2.2, dull: 0.12, sets: 40, first: [[0.021, 0.28], [0.038, 0.24], [0.061, 0.2], [0.098, 0.15], [0.15, 0.1]] }
};
/** Walls this many metres away make a small room, and a great hall. */
const NEAR_WALLS = 3;
const FAR_WALLS = 9;

const v = new THREE.Vector3();

/** Plays the clips from where they happen, with the valley's echo. */
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private world!: GainNode;
  /** Steps back while somebody speaks. */
  private behind!: GainNode;
  /** What people say out there. */
  private words!: GainNode;
  private dull!: BiquadFilterNode;
  private hall!: GainNode;
  /** How much of each kind of walls there is around the ear. */
  private walls!: Record<keyof typeof ECHOES, GainNode>;
  private roofed = false;
  /** Everything outside lies under snow. */
  public snow = false;
  private bank = new Map<string, Take[]>();
  private rounds = new Map<string, Round>();
  /** Which take of a sound was heard last. */
  private heard = new Map<string, number>();
  private voices: { gain: number; end: number; src: AudioBufferSourceNode }[] = [];
  private ear = new THREE.Vector3();
  private right = new THREE.Vector3(1, 0, 0);
  private front = new THREE.Vector3(0, 0, -1);
  private loops = new Set<{ update(): void }>();
  /** How loud somebody else's music is where the ear is. */
  private guest = 0;
  private muffle = 0;
  private last = new Map<string, number>();
  public readonly score = new Score();
  public readonly quips = new Quips(this.score);
  /** What everybody else says. */
  public readonly cast = new Voices(this);
  /** Tells whether something solid is between the ear and a place. */
  public blocked: ((p: THREE.Vector3) => boolean) | null = null;
  private muted = false;

  /** Unpacks the recorded sounds and makes the others, a few at a time so that the loading screen keeps moving. */
  public async prepare(tick: () => Promise<void>, progress?: (k: number) => void): Promise<void> {
    if (typeof AudioBuffer === 'undefined') return;
    const recorded = this.recorded().catch((e: unknown) => console.warn('No recorded sounds', e));
    const names = Object.keys(CLIPS);
    let t = performance.now();
    for (let i = 0; i < names.length; i++) {
      this.make(names[i], CLIPS[names[i]]());
      if (performance.now() - t > 24) {
        progress?.(i / names.length);
        await tick();
        t = performance.now();
      }
    }
    // Last, because a recorded sound takes the place of a made one with the same name.
    for (const [id, all] of (await recorded) ?? []) this.bank.set(id, all);
  }

  private async recorded(): Promise<[string, Take[]][]> {
    const [places, file] = await Promise.all([assets.json<Places>('audio/sounds.json'), assets.binary('audio/sounds.ogg')]);
    const b = await unpack(file);
    return Object.entries(places.clips).map(([id, all]) => [id, all.map(([at, long]) => ({ b, at, long }))]);
  }

  /** What may come later: the music, what the player's lifter says, and what is only heard in one place. */
  public async fetch(): Promise<void> {
    await Promise.all([this.score.fetch(), this.voice().catch((e: unknown) => console.warn('No voice', e)), this.places().catch((e: unknown) => console.warn('No long sounds', e))]);
  }

  private async places(): Promise<void> {
    const [places, file] = await Promise.all([assets.json<Places>('audio/sounds.json'), assets.sound('audio/rounds.ogg')]);
    for (const [id, [at, n, long]] of Object.entries(places.rounds)) this.rounds.set(id, { file: file.slice(at, at + n), long, users: 0 });
  }

  private async voice(): Promise<void> {
    const [places, file] = await Promise.all([assets.json<Places>('audio/sounds.json'), assets.sound('audio/voice.ogg')]);
    for (const [id, [at, n, long]] of Object.entries(places.lines)) this.quips.learn(id as Line, long, () => unpack(file.slice(at, at + n)));
  }

  /** Clips named `step-0`, `step-1`... are takes of the same sound. */
  private make(name: string, data: Float32Array): void {
    const b = new AudioBuffer({ length: data.length, sampleRate: RATE, numberOfChannels: 1 });
    b.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
    const id = name.replace(/-\d$/, '');
    const all = this.bank.get(id) ?? [];
    all.push({ b, at: 0, long: b.duration });
    this.bank.set(id, all);
  }

  /** Never the same take twice in a row, if there are several. */
  private pick(id: string): Take | undefined {
    const all = this.bank.get(id);
    if (!all || all.length < 2) return all?.[0];
    const i = ((this.heard.get(id) ?? 0) + 1 + Math.floor(Math.random() * (all.length - 1))) % all.length;
    this.heard.set(id, i);
    return all[i];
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
      this.behind = c.createGain();
      this.world.connect(this.behind).connect(this.dull).connect(this.master);
      this.words = c.createGain();
      this.words.connect(this.dull);
      const top = c.createWaveShaper();
      top.curve = soft();
      const half = c.createGain();
      half.gain.value = 0.5;
      this.master.connect(limit).connect(half).connect(top).connect(c.destination);
      this.hall = c.createGain();
      this.hall.gain.value = HALL;
      const walls = (id: keyof typeof ECHOES): GainNode => {
        const share = c.createGain();
        share.gain.value = id === 'valley' ? 1 : 0;
        const answer = c.createConvolver();
        answer.buffer = echo(c, ECHOES[id]);
        this.hall.connect(share).connect(answer).connect(this.dull);
        return share;
      };
      this.walls = { valley: walls('valley'), room: walls('room'), hall: walls('hall') };
      this.score.start(c, this.master);
      this.quips.start(c, this.master);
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
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(options.volume, t, 0.04);
    this.world.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.04);
    this.words.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.04);
    this.hall.gain.setTargetAtTime(this.muted ? 0 : HALL, t, 0.04);
    this.score.volume(options.music);
    this.score.aside(this.muted);
  }

  /** The game waits: the valley falls silent, the band plays on next door. */
  public mute(on: boolean): void {
    this.muted = on;
    this.apply();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /** Where the ear is: under the sky (null), or under a roof with walls so many metres away. */
  public around(walls: number | null): void {
    this.roofed = walls !== null;
    if (!this.ctx) return;
    const wide = THREE.MathUtils.smoothstep(walls ?? 0, NEAR_WALLS, FAR_WALLS);
    const t = this.ctx.currentTime;
    this.walls.valley.gain.setTargetAtTime(walls === null ? 1 : 0, t, 0.15);
    this.walls.room.gain.setTargetAtTime(walls === null ? 0 : 1.5 * (1 - wide), t, 0.15);
    this.walls.hall.gain.setTargetAtTime(walls === null ? 0 : 1.5 * wide, t, 0.15);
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
    this.guest = 0;
    this.loops.forEach((l) => l.update());
    this.quips.update();
    this.score.deaf = Math.min(1, this.muffle) * 0.6;
    this.score.guest = Math.min(1, this.guest * 1.5);
    this.score.update();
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

  /** Gives back what ends it early, if it is heard at all. */
  public play(id: string, p?: THREE.Vector3 | null, vol = 1, rate = 1): (() => void) | null {
    const c = this.ctx;
    if (!c || c.state !== 'running') return null;
    if (id === 'step') return this.start(id, p, vol, rate, REACH.step);
    // The same sound ten times in one moment is only louder, not better.
    const now = c.currentTime;
    if (now - (this.last.get(id) ?? -1) < 0.028) return null;
    this.last.set(id, now);
    return this.start(id, p, vol, rate, REACH[id] ?? spoken(id) ?? 34);
  }

  /** Something of your own that can be cut short. `from`: the seconds of it that are over already. */
  public begin(id: string, vol = 1, from = 0): () => void {
    return this.start(id, null, vol, 1, 1, 0, from) ?? (() => {});
  }

  /** `send`: how much of it the walls get. Gives back what ends it early, if it is heard at all. */
  private start(clip: string, p: THREE.Vector3 | null | undefined, vol: number, rate: number, reach: number, send = p ? 0.16 : 0, from = 0): (() => void) | null {
    const c = this.ctx;
    if (!c || c.state !== 'running' || !this.bank.has(clip)) return null;
    const now = c.currentTime;
    let g = vol;
    let pan = 0;
    let tone = 20000;
    if (p) {
      const a = this.place(p, reach);
      g *= a.g;
      pan = a.pan;
      tone = a.tone;
      send = spoken(clip) ? a.far * 0.12 : send + a.far * 0.7;
      if (g > 0.03 && (reach > 30 || DULLED.has(clip)) && this.blocked?.(p)) {
        tone *= 0.32;
        g *= 0.72;
        send += 0.25;
      }
    }
    if (g < 0.006) return null;
    this.voices = this.voices.filter((x) => x.end > now);
    if (this.voices.length >= 26) {
      let low = this.voices[0];
      for (const x of this.voices) if (x.gain < low.gain) low = x;
      if (low.gain > g) return null;
      low.src.stop();
      this.voices.splice(this.voices.indexOf(low), 1);
    }
    const take = this.pick(clip)!;
    const duck = DUCK[clip] ?? (spoken(clip) ? [DUCK_SPOKEN, take.long] : null);
    if (duck && g > 0.25) this.score.duck(1 - (1 - duck[0]) * Math.min(1, g), duck[1]);
    const src = c.createBufferSource();
    src.buffer = take.b;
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
    // While the game waits, only its buttons make a sound.
    node.connect(this.muted ? this.master : this.world);
    if (send > 0.02) {
      const e = c.createGain();
      e.gain.value = send;
      gain.connect(e).connect(this.hall);
    }
    const long = Math.max(0, take.long - from);
    src.start(0, take.at + from, long);
    this.voices.push({ gain: g, end: now + long / rate, src });
    return () => {
      gain.gain.setTargetAtTime(0, c.currentTime, 0.05);
      src.stop(c.currentTime + 0.3);
    };
  }

  /** Somebody says something. The voice goes along with `p`, which may move; without a place they are right beside you. */
  public speak(b: AudioBuffer, p: THREE.Vector3 | null, volume: number, pitch = 1): Speech | null {
    const c = this.ctx;
    if (!c || c.state !== 'running') return null;
    const src = c.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = pitch;
    const tone = c.createBiquadFilter();
    tone.type = 'lowpass';
    tone.Q.value = 0.4;
    // More of what makes words clear, so that they get through a band and a gunfight.
    const clear = c.createBiquadFilter();
    clear.type = 'peaking';
    clear.frequency.value = 2600;
    clear.Q.value = 0.8;
    clear.gain.value = p ? 5 : 0;
    const gain = c.createGain();
    const pan = c.createStereoPanner();
    const air = c.createGain();
    src.connect(clear).connect(tone).connect(gain).connect(pan).connect(p ? this.words : this.master);
    gain.connect(air).connect(this.hall);
    let soon = 0;
    const me = {
      update: (): void => {
        const a = p ? this.place(p, VOICE_REACH) : { pan: 0, tone: 20000, far: 0 };
        const g = p ? 1 / (1 + (p.distanceTo(this.ear) / VOICE_HALF) ** 2) : 1;
        const wall = !!p && !!this.blocked?.(p);
        const to = (x: AudioParam, v: number): unknown => (soon ? x.setTargetAtTime(v, c.currentTime, soon) : x.setValueAtTime(v, c.currentTime));
        to(gain.gain, volume * g * (wall ? 0.75 : 1));
        to(tone.frequency, Math.max(900, a.tone * (wall ? 0.3 : 1)));
        to(pan.pan, a.pan);
        // Hardly any answer from the mountains, or nobody would understand a word.
        to(air.gain, a.far * 0.12 + (wall ? 0.08 : 0));
        soon = 0.12;
      }
    };
    me.update();
    this.loops.add(me);
    src.onended = () => this.loops.delete(me);
    src.start();
    // The band and the valley step back, the nearer the more.
    const near = Math.min(1, gain.gain.value);
    this.score.duck(1 - 0.7 * near, b.duration - 0.1);
    this.behind.gain.cancelScheduledValues(c.currentTime);
    this.behind.gain.setTargetAtTime(1 - 0.35 * near, c.currentTime, 0.03);
    this.behind.gain.setTargetAtTime(1, c.currentTime + b.duration - 0.1, 0.2);
    return {
      stop: () => {
        gain.gain.cancelScheduledValues(c.currentTime);
        gain.gain.setTargetAtTime(0, c.currentTime, 0.03);
        src.stop(c.currentTime + 0.15);
        this.loops.delete(me);
      }
    };
  }

  /** Many voices at once and on the beat, so the band plays on as loud as before. `when`: on the clock of the sound; now, without a number. */
  public shout(b: AudioBuffer, volume: number, when = 0): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const src = c.createBufferSource();
    src.buffer = b;
    const gain = c.createGain();
    gain.gain.value = volume;
    src.connect(gain).connect(this.master);
    // Whatever is late begins a little further on.
    const late = when ? Math.max(0, c.currentTime - when) : 0;
    src.start(when, late);
  }

  /** The clock that `shout` goes by. */
  public get now(): number {
    return this.ctx?.currentTime ?? 0;
  }

  /** Recordings are unpacked without a running player, because that needs a touch first. */
  public unpack(file: ArrayBuffer): Promise<AudioBuffer> {
    return unpack(file);
  }

  /** A gunshot. Without a place it is your own: full, close, with the valley's answer. */
  public shot(gun: WeaponBuild['platform'], quiet: boolean, p?: THREE.Vector3): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const [name, pitch] = SOUNDS_LIKE[gun] ?? [gun, 1];
    const clip = quiet && this.bank.has(`quiet-${name}`) ? `quiet-${name}` : `gun-${name}`;
    const rate = pitch * (0.97 + Math.random() * 0.06);
    if (p) {
      this.start(clip, p, 1, rate, quiet ? 32 : GUN_REACH[gun]);
      return;
    }
    this.start(clip, null, quiet ? 0.5 : 0.62, rate, 1);
    const take = quiet ? undefined : this.pick(clip);
    if (!take) return;
    const s = c.createBufferSource();
    s.buffer = take.b;
    s.playbackRate.value = rate * 0.94;
    const e = c.createGain();
    e.gain.value = 0.3;
    s.connect(e).connect(this.hall);
    s.start(0, take.at, take.long);
  }

  /** A foot, by what it stands on. Without a place it is your own: indoors one hears it come back from the walls. */
  public foot(kind: Surface, vol: number, p: THREE.Vector3 | null = null): void {
    const id = kind === Surface.Metal ? 'steel' : this.snow && !this.roofed ? 'snow' : kind === Surface.Ground ? 'step' : kind === Surface.Wood ? 'wood' : 'stone';
    this.start(id, p, vol, 0.92 + Math.random() * 0.14, REACH.step, p || this.roofed ? 0.16 : 0);
  }

  /** A bullet that hits a wall. */
  public impact(p: THREE.Vector3, kind: Surface): void {
    const now = this.ctx?.currentTime ?? 0;
    if (now - (this.last.get('impact') ?? -1) < 0.035) return;
    this.last.set('impact', now);
    const id = kind === Surface.Metal ? 'on-metal' : kind === Surface.Wood ? 'on-wood' : kind === Surface.Ground ? 'on-ground' : 'on-stone';
    this.start(id, p, 0.5, 0.9 + Math.random() * 0.25, 30);
  }

  /** Small hard things that bounce. */
  public tink(p: THREE.Vector3): void {
    this.start('tink', p, 0.6, 0.9 + Math.random() * 0.2, 24);
  }

  /**
   * Goes round until it is stopped. Begins anywhere, or at this share of the clip. Out of earshot it rests, and whoever comes
   * back hears it where it would be by then.
   */
  public loop(id: string, from = Math.random()): Loop {
    let src: AudioBufferSourceNode | null = null;
    let gain: GainNode;
    let pan: StereoPannerNode;
    let tone: BiquadFilterNode;
    const at = new THREE.Vector3();
    const reach = REACH[id] ?? 34;
    const since = this.now;
    let everywhere = true;
    let vol = 0;
    let rate = 1;
    const rest = (): void => {
      if (!src || !this.ctx) return;
      gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
      src.stop(this.ctx.currentTime + 0.8);
      src = null;
      const r = this.rounds.get(id);
      if (r && !--r.users) r.take = undefined;
    };
    const me = {
      update: (): void => {
        const c = this.ctx;
        if (!c) return;
        if (!everywhere && at.distanceTo(this.ear) > reach * (src ? 1.15 : 1)) return rest();
        if (!src) {
          if (vol <= 0) return;
          const take = this.bank.get(id)?.[0] ?? this.unroll(id);
          if (!take) return;
          src = c.createBufferSource();
          src.buffer = take.b;
          src.loop = true;
          src.loopStart = take.at;
          src.loopEnd = take.at + take.long;
          tone = c.createBiquadFilter();
          tone.type = 'lowpass';
          tone.Q.value = 0.4;
          gain = c.createGain();
          gain.gain.value = 0;
          pan = c.createStereoPanner();
          src.connect(tone).connect(gain).connect(pan).connect(this.world);
          src.start(0, take.at + ((from * take.long + c.currentTime - since) % take.long));
          const r = this.rounds.get(id);
          if (r) r.users++;
        }
        const t = c.currentTime;
        let g = vol;
        let f = 20000;
        let s = 0;
        if (!everywhere) {
          const a = this.place(at, reach);
          g *= a.g;
          f = a.tone;
          s = a.pan;
        }
        if (BANDS.has(id)) this.guest = Math.max(this.guest, g);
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
        rest();
      }
    };
  }

  /** Unpacks a long piece for whoever plays it. Gives back nothing as long as that takes. */
  private unroll(id: string): Take | undefined {
    const r = this.rounds.get(id);
    if (r && !r.take && !r.busy) {
      r.busy = true;
      unpack(r.file).then(
        (b) => {
          r.take = { b, at: LAP, long: r.long };
          r.busy = false;
        },
        (e: unknown) => console.warn(`No ${id}`, e)
      );
    }
    return r?.take;
  }
}

/** Recordings are unpacked without a running player, because that needs a touch first. */
function unpack(file: ArrayBuffer): Promise<AudioBuffer> {
  return new OfflineAudioContext(1, 1, 48000).decodeAudioData(file.slice(0));
}

/** The sound of an echo itself: what one hears after a clap. */
function echo(c: AudioContext, e: Echo): AudioBuffer {
  const n = Math.floor(e.long * c.sampleRate);
  const b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let y = 0;
    for (let i = 0; i < n; i++) {
      const t = i / c.sampleRate;
      const k = 0.5 * Math.exp(-t * e.dulls) + e.dull;
      y += ((Math.random() * 2 - 1) * Math.exp(-t * e.fall) - y) * k;
      d[i] = y * Math.min(1, t * e.sets) * 0.6;
    }
    for (const [at, g] of e.first) {
      const from = Math.floor(at * (1 + ch * 0.06) * c.sampleRate);
      for (let i = 0; i < 180; i++) d[from + i] += (Math.random() * 2 - 1) * g * Math.exp(-i / 45);
    }
  }
  return b;
}

/** For whatever is still too loud after the limiter: it is pressed together instead of cut off. For half the signal, so up to 2. */
function soft(): Float32Array<ArrayBuffer> {
  const n = 1025;
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 4 - 2;
    const a = Math.abs(x);
    y[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.39 * Math.tanh((a - 0.6) / 0.39));
  }
  return y;
}
