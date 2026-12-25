import * as THREE from 'three';
import type { Loose } from '../entities/guns';
import { EntityLight, newEntityLight } from '../world/materials';
import { Effects } from './effects';
import { Many } from './household';
import { Film } from './sheet';
import { Tile } from './sprites';

/** What is thrown, what becomes of it, and what it looks like when it works. */

/** Everything there is a model of. The second line comes along with somebody's gun. */
export type Prop =
  | 'banana' | 'duck' | 'duckling' | 'globe' | 'globe_glass' | 'disco' | 'disco_move' | 'snowman' | 'heap' | 'dome'
  | 'gavel' | 'parcel' | 'gnome' | 'gnome_hat' | 'wet' | 'sheep' | 'bush';
/** How many of each at the most. The dome is the globe's glass once more, with somebody inside. */
const MOST: Record<Prop, number> = {
  banana: 16, duck: 6, duckling: 40, globe: 4, globe_glass: 4, disco: 4, disco_move: 4, snowman: 16, heap: 16, dome: 4,
  gavel: 4, parcel: 8, gnome: 8, gnome_hat: 8, wet: 8, sheep: 24, bush: 2
};
const CLEAR: Prop[] = ['globe_glass', 'dome'];

const WHITE = new THREE.Color(1, 1, 1);
const a0 = new THREE.Vector3();
const b0 = new THREE.Vector3();
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const pick = <X>(a: readonly X[]): X => a[Math.floor(Math.random() * a.length)];

interface Shown {
  many: Many;
  light: EntityLight;
  /** The one that is nearest to the camera: all of its kind are lit like it. */
  near: number;
  at: THREE.Vector3;
}

/** Draws all of them, every kind in one go. Tell it each picture anew who stands where. */
export class Cast {
  private shown = new Map<Prop, Shown>();
  private wait = 0;

  constructor(
    private scene: THREE.Object3D,
    private eye: THREE.Vector3,
    private make: (name: string, light: EntityLight) => Loose | null,
    private lit: (at: THREE.Vector3, light: EntityLight) => void
  ) {}

  public begin(): void {
    this.shown.forEach((s) => {
      s.many.begin();
      s.near = Infinity;
    });
  }

  public add(name: Prop, at: THREE.Vector3, turn: THREE.Quaternion, size: number, color = WHITE): void {
    const s = this.shown.get(name) ?? this.first(name);
    if (!s) return;
    s.many.add(at, turn, size, color);
    const d = at.distanceToSquared(this.eye);
    if (d >= s.near) return;
    s.near = d;
    s.at.copy(at);
  }

  /** Null as long as its file is not here. */
  private first(name: Prop): Shown | null {
    const light = newEntityLight();
    const part = this.make(name === 'dome' ? 'globe_glass' : name, light);
    if (!part) return null;
    // One stands inside it, too.
    if (name === 'dome') part.paint.side = THREE.DoubleSide;
    const s: Shown = { many: new Many(this.scene, part, MOST[name], !CLEAR.includes(name)), light, near: Infinity, at: new THREE.Vector3() };
    this.shown.set(name, s);
    this.wait = 0;
    return s;
  }

  public end(dt: number): void {
    this.wait -= dt;
    this.shown.forEach((s) => {
      s.many.end();
      if (this.wait <= 0 && s.near < Infinity) this.lit(s.at, s.light);
    });
    if (this.wait <= 0) this.wait = 0.12;
  }

  public dispose(): void {
    this.shown.forEach((s) => s.many.dispose());
    this.shown.clear();
  }
}

// ---------------------------------------------------------------- in the air

/** What it leaves behind on its way. */
export function wake(fx: Effects, tail: THREE.Vector3, at: THREE.Vector3, color: string): void {
  fx.line(tail, at, color, 0.13, 1.1, 0.45, 0.16);
}

/** Bonk: something soft and silly has met a head. */
export function bonk(fx: Effects, at: THREE.Vector3, color: string): void {
  fx.star(at, 1.1, '#fff2c0', 0.22);
  fx.put(at, null, { life: 0.2, size: 0.2, grow: 1.5, color, bright: 1.8, light: 1, tile: Tile.Shock });
  for (let i = 0; i < 5; i++) fx.put(at, a0.set(rnd(-3, 3), rnd(0.5, 3.4), rnd(-3, 3)), { life: rnd(0.4, 0.7), size: rnd(0.1, 0.17), color: '#ffe27a', bright: 4, light: 1, tile: Tile.Star, spin: rnd(-7, 7), drag: 2.4, gravity: 5 });
}

/** Stars that go round somebody's head. Call it for every picture. */
export function dizzy(fx: Effects, head: THREE.Vector3, time: number, wide = 0.34): void {
  for (let i = 0; i < 4; i++) {
    const w = time * 5 + (i * Math.PI) / 2;
    a0.set(head.x + Math.sin(w) * wide, head.y + 0.05 * Math.sin(time * 7 + i), head.z + Math.cos(w) * wide);
    fx.put(a0, null, { life: 0, size: wide * 0.42, color: i % 2 ? '#fff2c0' : '#ffd24a', bright: 4, light: 1, tile: Tile.Star, turn: w * 0.7 });
  }
}

// ---------------------------------------------------------------- the banana

/** Whoosh, and up go the feet. */
export function slipped(fx: Effects, at: THREE.Vector3, dir: THREE.Vector3): void {
  for (let i = 0; i < 7; i++) {
    const w = rnd(-0.5, 0.5);
    b0.set(dir.x * Math.cos(w) - dir.z * Math.sin(w), 0, dir.x * Math.sin(w) + dir.z * Math.cos(w)).multiplyScalar(rnd(4, 9)).setY(rnd(0.5, 4));
    fx.put(a0.copy(at).setY(at.y + 0.1), b0, { life: rnd(0.25, 0.45), size: 0.05, color: '#fff0a8', bright: 3, light: 1, tile: Tile.Streak, streak: 0.09, drag: 2, gravity: 6 });
  }
  fx.ring(a0.copy(at).setY(at.y + 0.1), 0.8, '#ffe46a', 0.26, 1.2);
  fx.dust(at, 0.6, 4);
}

// ---------------------------------------------------------------- the duck

const DUCK = ['#ffc81f', '#ffd84a', '#ffc81f', '#ff8a1f', '#fff0a0'];
const FOAM = ['#ffffff', '#f2fbff', '#fff6e0', '#e8f4ff'];

/** A bath goes off: foam, soap bubbles, and rubber that flies about. `size` 1 is the duck herself. */
export function quacked(fx: Effects, at: THREE.Vector3, size: number): void {
  const share = fx.share(at);
  const S = Math.sqrt(size);
  const floor = fx.floor(at);
  fx.furniture?.blast(at, 0.5 * size);
  fx.gale?.blast(at, 0.5 * size);
  fx.blink(a0.copy(at).setY(at.y + 0.5), '#ffe6a0', 11 * S, 0.35);
  fx.wave(at, 3 + 4 * size, 0.7 * S, 0.32);
  fx.put(at, null, { life: 0.1, size: 2.6 * size + 0.3, grow: 1.8 * size, color: '#fff0b8', bright: 10, light: 1, tile: Tile.Burst, floor });
  fx.star(a0.copy(at).setY(at.y + 0.3), 2.2 * S, '#ffe27a', 0.3);
  fx.ring(at, 2.3 * size + 0.4, '#ffd84a', 0.36, 2.2);
  const foam = Math.round(13 * S * share) + 2;
  for (let i = 0; i < foam; i++) {
    const w = (i / foam) * 6.283 + rnd(-0.3, 0.3);
    const v = rnd(2.4, 6) * S;
    fx.put(a0.set(at.x + 0.2 * Math.cos(w), at.y + rnd(0, 0.3), at.z + 0.2 * Math.sin(w)), b0.set(Math.cos(w) * v, rnd(0.4, 4) * S, Math.sin(w) * v), {
      life: rnd(0.5, 1), size: rnd(0.8, 1.3) * S, grow: 0.7 * S, color: pick(FOAM), alpha: 0.8, film: Film.Puff, from: 0.06, drag: 4, gravity: 2, floor
    });
  }
  for (let i = Math.round(12 * S * share); i > 0; i--) fx.put(at, a0.set(rnd(-5, 5), rnd(2, 7), rnd(-5, 5)).multiplyScalar(S), { life: rnd(0.4, 0.8), size: 0.05, color: '#dff4ff', bright: 2.4, light: 1, tile: Tile.Streak, streak: 0.07, drag: 0.8, gravity: 11, floor });
  const n = Math.round(16 * size * share) + 3;
  for (let i = 0; i < n; i++) fx.chip(at, a0.set(rnd(-5, 5), rnd(2, 8), rnd(-5, 5)).multiplyScalar(0.5 + 0.5 * size), rnd(0.05, 0.13), rnd(0.01, 0.03), rnd(0.05, 0.13), pick(DUCK), rnd(1.6, 2.8));
  bubbles(fx, at, Math.round(16 * S * share) + 2, 0.4 + size);
}

/** Soap. `wide`: metres round the place. */
export function bubbles(fx: Effects, at: THREE.Vector3, n: number, wide = 0.5): void {
  for (let i = 0; i < n; i++) {
    a0.set(at.x + rnd(-1, 1) * wide, at.y + rnd(0, 0.8) * wide, at.z + rnd(-1, 1) * wide);
    fx.put(a0, b0.set(rnd(-0.4, 0.4), rnd(0.5, 1.5), rnd(-0.4, 0.4)), { life: rnd(0.8, 2), wait: rnd(0, 0.25), size: rnd(0.08, 0.24), color: pick(['#d8f4ff', '#ffe0f4', '#e6ffe8']), bright: 1.5, light: 1, tile: Tile.Ring, drag: 0.7, gravity: -0.4, drift: 1.2 });
  }
}

// ---------------------------------------------------------------- the snow globe

const SNOW = ['#ffffff', '#eaf4ff', '#dcecff'];

/** Glass, water and a whole winter. */
export function snowed(fx: Effects, at: THREE.Vector3, r: number): void {
  fx.shatter(at, 1.3);
  fx.wave(at, r * 1.5, 0.8, 0.4);
  fx.put(at, null, { life: 0.4, size: 1, grow: r * 2.2, color: '#eef8ff', bright: 1.5, light: 1, tile: Tile.Shock });
  const n = Math.round(12 * fx.share(at)) + 4;
  for (let i = 0; i < n; i++) {
    const w = (i / n) * 6.283 + rnd(-0.2, 0.2);
    const v = rnd(1.4, 2.4) * r;
    fx.put(a0.set(at.x, at.y + 0.3, at.z), b0.set(Math.cos(w) * v, rnd(0.6, 3), Math.sin(w) * v), { life: rnd(0.9, 1.6), size: rnd(1.2, 2), grow: 1.6, color: '#f2f8ff', bright: 1.15, alpha: 0.6, film: Film.Puff, from: 0.06, drag: 2.6 });
  }
}

/** Snow that goes round and round inside. `k` 0..1: how much of it. Call it for every picture. */
export function flurry(fx: Effects, at: THREE.Vector3, r: number, k: number, dt: number): void {
  const n = 130 * fx.much * k * dt;
  for (let i = n > Math.random() ? Math.max(1, Math.round(n)) : 0; i > 0; i--) {
    const w = rnd(0, 6.283);
    const d = r * Math.sqrt(Math.random()) * 0.94;
    const top = Math.sqrt(Math.max(0.05, 1 - (d / r) ** 2)) * r * 0.8;
    a0.set(at.x + Math.sin(w) * d, at.y + rnd(0.1, 1) * top, at.z + Math.cos(w) * d);
    const v = 1.2 + d * 0.8;
    fx.put(a0, b0.set(Math.cos(w) * v, rnd(-1.5, 0.3), -Math.sin(w) * v), { life: rnd(0.7, 1.3), size: rnd(0.05, 0.12), color: pick(SNOW), bright: 1.7, light: 0.7, tile: Tile.Dot, drag: 0.4, drift: 0 });
  }
  if (Math.random() < 7 * k * dt) {
    const w = rnd(0, 6.283);
    a0.set(at.x + Math.sin(w) * r * 0.6, at.y + rnd(0.4, 1.8), at.z + Math.cos(w) * r * 0.6);
    fx.put(a0, b0.set(Math.cos(w) * 3, 0.2, -Math.sin(w) * 3), { life: rnd(1, 1.7), size: rnd(1.4, 2.4), grow: 1.2, color: '#eef5ff', bright: 1.1, alpha: 0.24, film: Film.Puff, from: 0.1, drag: 0.8, fadeIn: 0.2 });
  }
}

/** Snow flies off a snowman: when he appears, when he is hit (`hard`), and when he thaws. */
export function flakes(fx: Effects, at: THREE.Vector3, tall: number, hard: boolean): void {
  const n = Math.round((hard ? 20 : 9) * fx.share(at)) + 2;
  for (let i = 0; i < n; i++) {
    a0.set(at.x + rnd(-0.2, 0.2) * tall, at.y + rnd(0.15, 0.9) * tall, at.z + rnd(-0.2, 0.2) * tall);
    b0.set(rnd(-1, 1), rnd(0.1, 1.4), rnd(-1, 1)).multiplyScalar(hard ? 4.4 : 1.8);
    if (hard && i % 2) fx.chip(a0, b0.clone(), rnd(0.07, 0.2), rnd(0.06, 0.15), rnd(0.07, 0.18), pick(SNOW), rnd(1.4, 2.4));
    else fx.put(a0, b0, { life: rnd(0.4, 0.9), size: rnd(0.4, 0.8) * (hard ? 1.2 : 0.8), grow: 0.6, color: '#f4f9ff', bright: 1.15, alpha: 0.6, film: Film.Puff, from: 0.08, drag: 3 });
  }
  if (hard) fx.put(a0.copy(at).setY(at.y + tall * 0.5), null, { life: 0.16, size: 0.5 * tall, grow: tall, color: '#dff0ff', bright: 2, light: 1, tile: Tile.Burst });
}

// ---------------------------------------------------------------- the disco ball

export const PARTY = ['#ff4fa3', '#ffc93f', '#3fc8ff', '#8cff5a', '#b46aff', '#ff7a3f'];

/** One beam of coloured light from the ball to where it ends. For one picture. */
export function spot(fx: Effects, ball: THREE.Vector3, to: THREE.Vector3, color: string, k: number, hit: boolean): void {
  fx.line(ball, to, color, 0.16, 1.5 * k, 0.34, 0);
  if (hit) fx.put(to, null, { life: 0, size: 0.75, color, bright: 2.1 * k, light: 1, tile: Tile.Dot });
}

/** The beat: light jumps through the room, and a ring runs over the floor. */
export function thump(fx: Effects, ball: THREE.Vector3, floor: number, color: string): void {
  fx.blink(ball, color, 8, 0.42);
  fx.put(a0.set(ball.x, floor + 0.07, ball.z), null, { life: 0.5, size: 0.6, grow: 7, color, bright: 1.5, light: 1, tile: Tile.Shock, flat: true });
}

/** Under the feet of whoever dances, on every beat. */
export function step(fx: Effects, feet: THREE.Vector3, tall: number, color: string): void {
  fx.put(a0.copy(feet).setY(feet.y + 0.06), null, { life: 0.4, size: 0.4, grow: 1.7, color, bright: 2.2, light: 1, tile: Tile.Shock, flat: true });
  for (let i = 0; i < 2; i++) fx.put(a0.set(feet.x + rnd(-0.5, 0.5), feet.y + tall + rnd(0, 0.3), feet.z + rnd(-0.5, 0.5)), b0.set(rnd(-0.3, 0.3), rnd(0.7, 1.3), rnd(-0.3, 0.3)), { life: rnd(0.5, 0.9), size: rnd(0.12, 0.2), color, bright: 3.4, light: 1, tile: Tile.Star, spin: rnd(-3, 3), drag: 1 });
}

/** The party is over: a hundred little mirrors. */
export function mirrors(fx: Effects, at: THREE.Vector3): void {
  const n = Math.round(30 * fx.share(at)) + 6;
  for (let i = 0; i < n; i++) {
    a0.set(rnd(-1, 1), rnd(-0.2, 1.2), rnd(-1, 1)).normalize().multiplyScalar(rnd(2, 6));
    if (i % 3) fx.chip(at, a0, 0.05, 0.006, 0.05, i % 2 ? '#eef2f8' : pick(PARTY), rnd(1.6, 3), 0.3);
    else fx.put(at, a0, { life: rnd(0.5, 1), size: rnd(0.12, 0.24), color: pick(PARTY), bright: 5, light: 1, tile: Tile.Star, spin: rnd(-8, 8), gravity: 9, drag: 1 });
  }
  fx.put(at, null, { life: 0.14, size: 1.6, grow: 1, color: '#ffffff', bright: 5, light: 1, tile: Tile.Burst });
}
