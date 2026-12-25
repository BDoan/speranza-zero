import * as THREE from 'three';
import { weatherUniforms } from '../world/materials';
import { Surface } from '../world/solids';
import { Debris, Junk } from './debris';
import type { Furniture } from './furniture';
import type { Gale } from './gale';
import { Marks } from './marks';
import { Rain } from './rain';
import { Film } from './sheet';
import { flight, Sprite, Sprites, Tile } from './sprites';
import { Warnings } from './warnings';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const colour = new THREE.Color();
const up = new THREE.Vector3(0, 1, 0);
const t0 = new THREE.Vector3();
const t1 = new THREE.Vector3();
const t2 = new THREE.Vector3();
const t3 = new THREE.Vector3();
const t4 = new THREE.Vector3();
const t5 = new THREE.Vector3();

/** Burning fuel. The green and blue parts say how fast those colours die down, see the fragment shader in sprites.ts. */
const FIRE = '#ffbe55';
/** What is inside the machines. */
const PLASMA = '#6fc6ff';

const DUST: Record<number, string> = {
  [Surface.Concrete]: '#b9b0a0',
  [Surface.Metal]: '#8d8a84',
  [Surface.Wood]: '#a58763',
  [Surface.Stone]: '#b3a68f',
  [Surface.Ground]: '#a08a68'
};

/** The fireworks over a fallen giant, and on the way home. */
export const CHEERS = ['#ff6644', '#ffc845', '#59d9ff', '#a5e35a', '#ff6fc4'];

const METAL = ['#c9ccd0', '#c9ccd0', '#d6a24a', '#b9703c', '#6d7278', '#e07a2e'];

/** Air squeezed together by a blast. The picture bends where it passes, see `Stage`. */
export interface Wave {
  at: THREE.Vector3;
  age: number;
  /** Seconds it takes to reach `reach` metres. */
  long: number;
  reach: number;
  power: number;
}

/** Something that wants to know where shots pass and where it blows up. */
export interface Watcher {
  shot(from: THREE.Vector3, to: THREE.Vector3): void;
  blast(at: THREE.Vector3, size: number): void;
}

/** Everything that flashes, burns, smokes, sparks and flies about. */
export class Effects {
  public readonly group = new THREE.Group();
  /** Camera shake asked for this frame; the camera reads and clears it. */
  public shake = 0;
  /** 0..1: the picture is blown out for a moment, and its colours come apart at the edges. */
  public flash = 0;
  public punch = 0;
  public readonly waves: Wave[] = [];
  /** 1 = everything, less on a phone that cannot keep up. */
  public much = 1;
  /** Where the camera is. What is far away gets by with less. */
  public readonly eye = new THREE.Vector3();
  /** And where it looks. */
  public readonly front = new THREE.Vector3(0, 0, -1);
  /** How far one can see from a place in a direction, up to so many metres. */
  public sight: (from: THREE.Vector3, dir: THREE.Vector3, max: number) => number = (_from, _dir, max) => max;
  /** What stands about and answers when it is hit. */
  public furniture: Furniture | null = null;
  /** What a storm carries by. */
  public gale: Gale | null = null;
  /** Other things of this raid that want to know about every shot and every blast. */
  public readonly watchers: Watcher[] = [];
  private sprites = new Sprites();
  private marks = new Marks();
  private debris: Debris;
  private warnings: Warnings;
  private rain: Rain | null = null;
  private lit = { power: 0, left: 0, long: 1, color: new THREE.Color() };
  private now = 0;
  private later: { at: number; fn: () => void }[] = [];
  private last = { at: new THREE.Vector3(), time: -1, size: 0 };
  private light = 1;
  /** Seconds between this picture and the last one. */
  private step = 0.016;

  constructor(private ground: (x: number, z: number, y?: number) => number) {
    this.warnings = new Warnings(ground);
    this.debris = new Debris(ground);
    this.group.add(this.sprites.mesh, this.marks.mesh, this.debris.group, this.warnings.group);
    this.ambient = 1;
  }

  /** Brightness of smoke and dust, set by the weather: the less light, the less of it comes from the sun. */
  public set ambient(v: number) {
    this.light = v;
    this.sprites.sun.setRGB(1.12, 0.96, 0.76).multiplyScalar(v * v);
    this.sprites.shade.setRGB(0.27, 0.31, 0.37).multiplyScalar(0.45 + 0.55 * v);
    // Storms carry the smoke off.
    this.sprites.wind.set(0.42, 0.18).multiplyScalar(v < 0.7 ? 6 : 1);
  }

  public get ambient(): number {
    return this.light;
  }

  private add(x: number, y: number, z: number, vx: number, vy: number, vz: number, s: Sprite): void {
    if (s.film === undefined && !s.light) s.bright = (s.bright ?? 1) * this.light;
    // Life 0: there for one picture, however long that picture takes.
    if (s.life > 0) this.sprites.add(x, y, z, vx, vy, vz, s);
    else this.sprites.show(x, y, z, vx, vy, vz, { ...s, life: 1 });
  }

  /** One picture that is not in this file's repertoire. `v` = metres a second. */
  public put(at: THREE.Vector3, v: THREE.Vector3 | null, s: Sprite): void {
    this.add(at.x, at.y, at.z, v?.x ?? 0, v?.y ?? 0, v?.z ?? 0, s);
  }

  /** How much of an effect to draw at this distance. */
  public share(at: THREE.Vector3): number {
    return this.much * THREE.MathUtils.clamp(1.25 - this.eye.distanceTo(at) / 70, 0.3, 1);
  }

  /** The height of the floor under a place. */
  public floor(at: THREE.Vector3): number {
    return this.ground(at.x, at.z, at.y);
  }

  public soon(seconds: number, fn: () => void): void {
    this.later.push({ at: this.now + seconds, fn });
  }

  /** Marks the ground where something is about to land. */
  public warn(at: THREE.Vector3, radius: number, seconds: number, color?: string): void {
    this.warnings.show(at, radius, seconds, color);
  }

  /** Lights the surroundings for a moment. The strongest light wins. */
  public blink(at: THREE.Vector3, color: THREE.ColorRepresentation, power: number, seconds: number): void {
    if (this.lit.power * Math.max(0, this.lit.left / this.lit.long) > power) return;
    Object.assign(this.lit, { power, left: seconds, long: seconds });
    this.lit.color.set(color);
    weatherUniforms.uBlinkAt.value.copy(at);
  }

  /** A wave of pressure that bends the picture. Three at a time; the weakest gives way. */
  public wave(at: THREE.Vector3, reach: number, power: number, seconds = 0.45): void {
    const w = { at: at.clone(), age: 0, long: seconds, reach, power };
    if (this.waves.length < 3) this.waves.push(w);
    else {
      const left = (x: Wave) => x.power * (1 - x.age / x.long);
      const weak = this.waves.reduce((a, b, i, all) => (left(b) < left(all[a]) ? i : a), 0);
      if (left(this.waves[weak]) < power) this.waves[weak] = w;
    }
  }

  public update(dt: number): void {
    this.now += dt;
    this.step = dt;
    for (let i = this.later.length - 1; i >= 0; i--) if (this.now >= this.later[i].at) this.later.splice(i, 1)[0].fn();
    this.warnings.update(dt);
    const b = this.lit;
    const k = b.left > 0 ? b.power * (b.left / b.long) ** 1.5 : 0;
    weatherUniforms.uBlinkCol.value.copy(b.color).multiplyScalar(k);
    b.left -= dt;
    this.flash = Math.max(0, this.flash - dt * 5);
    this.punch = Math.max(0, this.punch - dt * 2.6);
    for (let i = this.waves.length - 1; i >= 0; i--) {
      this.waves[i].age += dt;
      if (this.waves[i].age >= this.waves[i].long) this.waves.splice(i, 1);
    }
    // Before the sprites: what it shows for one frame only is sent with them.
    this.furniture?.update(dt);
    this.sprites.update(dt);
    this.marks.update(dt);
    this.debris.update(dt);
  }

  /** A shot on its way from one place to another: up to so many pieces that it goes through answer. `worth`: see `Furniture.shot`. */
  public shot(from: THREE.Vector3, to: THREE.Vector3, most = 2, worth = 0): void {
    this.furniture?.shot(from, to, most, worth);
    this.gale?.shot(from, to);
    for (const w of this.watchers) w.shot(from, to);
  }

  public chip(at: THREE.Vector3, vel: THREE.Vector3, sx: number, sy: number, sz: number, color: THREE.ColorRepresentation, life = 2.4, hot = 0): void {
    this.debris.chip(at, vel, sx, sy, sz, color, life, hot);
  }

  public spill(at: THREE.Vector3, vel: THREE.Vector3, size: number, kind: Junk, color: THREE.ColorRepresentation, life = 6): void {
    this.debris.spill(at, vel, size, kind, color, life);
  }

  public hole(at: THREE.Vector3, normal: THREE.Vector3, size: number, tile: Tile = Tile.Hole, heat = 0, cool = 1): void {
    this.marks.add(at, normal, size, tile, heat, cool);
  }

  /** What stood here is gone, and the holes in it with it. */
  public wipe(at: THREE.Vector3, reach: number): void {
    this.marks.wipe(at, reach);
  }

  public clear(): void {
    this.warnings.clear();
    this.lit.left = 0;
    this.later.length = this.waves.length = 0;
    this.flash = this.punch = 0;
    weatherUniforms.uBlinkCol.value.setRGB(0, 0, 0);
    this.sprites.clear();
    this.marks.clear();
    this.debris.clear();
    this.furniture?.clear();
    this.gale?.clear();
  }

  // ---------------------------------------------------------------- building blocks

  /** Sparks that shoot out round a direction, long while they are fast, and bounce. */
  public sparks(at: THREE.Vector3, dir: THREE.Vector3, n: number, slow: number, fast: number, spread: number, color: THREE.ColorRepresentation, bright: number, size = 0.022, life = 0.5): void {
    const floor = this.ground(at.x, at.z, at.y) + 0.015;
    for (let i = 0; i < n; i++) {
      const s = rnd(slow, fast);
      t0.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(spread).add(dir).normalize().multiplyScalar(s);
      this.add(at.x, at.y, at.z, t0.x, t0.y, t0.z, {
        life: rnd(0.3, 1) * life, size: size * rnd(0.7, 1.4), color, bright: bright * rnd(0.5, 1.2), light: 1, tile: Tile.Streak, streak: 0.045, gravity: 10, drag: 1.5, floor
      });
    }
  }

  /** A jagged line of light from one point to another that strikes three times, each time another way. */
  public arc(from: THREE.Vector3, to: THREE.Vector3, color: THREE.ColorRepresentation = PLASMA, width = 0.16, life = 0.2, wait = 0): void {
    for (let k = 0; k < 3; k++) this.strike(from, to, color, width * (1 - 0.22 * k), life * 0.5, wait + k * life * 0.3, true);
    this.add(from.x, from.y, from.z, 0, 0, 0, { life: life * 0.8, wait, size: width * 5, color, bright: 2.4, light: 1, tile: Tile.Dot });
    this.add(to.x, to.y, to.z, 0, 0, 0, { life: life * 0.8, wait, size: width * 6, color, bright: 3, light: 1, tile: Tile.Star });
  }

  /** One way through the air. Every half of it is bent once more, so it has long bends and short ones. */
  private strike(from: THREE.Vector3, to: THREE.Vector3, color: THREE.ColorRepresentation, width: number, life: number, wait: number, forks: boolean): void {
    const d = from.distanceTo(to);
    const n = d < 1.6 ? 4 : d < 5 ? 8 : d < 30 ? 16 : 32;
    const way: THREE.Vector3[] = [];
    way[0] = from.clone();
    way[n] = to.clone();
    for (let gap = n; gap > 1; gap /= 2) {
      const bend = (d * gap * 0.17) / n;
      for (let i = 0; i < n; i += gap) way[i + gap / 2] = way[i].clone().lerp(way[i + gap], 0.5).add(t0.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(bend));
    }
    for (let i = 0; i < n; i++) {
      this.reach(way[i], way[i + 1], color, width, life, wait, 9);
      if (!forks || !i || Math.random() > (n > 16 ? 0.16 : 0.3)) continue;
      // A side arm that leads nowhere.
      const a = way[i].clone();
      const arm = d * rnd(0.05, 0.11);
      for (let k = 0; k < 3; k++) {
        const b = a.clone().addScaledVector(t0.subVectors(to, from).divideScalar(d || 1), arm * 0.7).add(t0.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(arm * 0.7));
        this.reach(a, b, color, width * (0.55 - 0.13 * k), life * 0.8, wait, 6);
        a.copy(b);
      }
    }
  }

  /** A straight stretch of lightning. `life` 0: for one picture. */
  public reach(a: THREE.Vector3, b: THREE.Vector3, color: THREE.ColorRepresentation, width: number, life: number, wait: number, bright: number): void {
    const long = a.distanceTo(b) + 1e-4;
    const k = 1e-3 / long;
    this.add((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, (b.x - a.x) * k, (b.y - a.y) * k, (b.z - a.z) * k, { life, wait, size: width, color, bright, light: 1, tile: Tile.Arc, stretch: (long * 1.04) / width });
  }

  /** Lightning from the clouds to the mountains. */
  public skyBolt(from: THREE.Vector3, to: THREE.Vector3): void {
    const w = 0.35 + this.eye.distanceTo(to) * 0.016;
    for (let k = 0; k < 3; k++) this.strike(from, to, '#a9c8ff', w * (1 - 0.2 * k), 0.1, [0, 0.09, 0.18][k], k < 2);
  }

  /** A pillar of light that stands over something worth walking to. */
  public pillar(at: THREE.Vector3, color: THREE.ColorRepresentation, height = 16, seconds = 3, width = 1.1): void {
    this.add(at.x, at.y + height / 2, at.z, 0, 1e-3, 0, { life: seconds, size: width, color, bright: 1.5, light: 1, tile: Tile.Arc, stretch: height / width });
    this.add(at.x, at.y + height * 0.32, at.z, 0, 1e-3, 0, { life: seconds * 0.35, size: width * 2.4, grow: -width * 1.6, color, bright: 2.2, light: 1, tile: Tile.Arc, stretch: (height * 0.64) / (width * 2.4) });
    for (let i = 0; i < 3; i++) this.add(at.x, at.y + 0.12, at.z, 0, 0, 0, { life: 0.8, wait: i * 0.28, size: 0.3, grow: 3.4 * width, color, bright: 1.6, light: 1, tile: Tile.Shock, flat: true });
    const n = Math.round(26 * this.much);
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 6.283);
      const r = rnd(0.1, 0.6) * width;
      this.add(at.x + Math.cos(a) * r, at.y + rnd(0, 0.6), at.z + Math.sin(a) * r, 0, rnd(1.5, 6), 0, { life: rnd(0.6, 1.6), wait: rnd(0, seconds * 0.5), size: rnd(0.03, 0.07), color, bright: 6, light: 1, tile: Tile.Star, drag: 0.6, spin: rnd(-3, 3) });
    }
  }

  // ---------------------------------------------------------------- bullets

  /** Where a bullet meets a wall or the ground. */
  public impact(at: THREE.Vector3, n: THREE.Vector3, kind: Surface, strong = 1): void {
    // What stands before the wall has been hit as well.
    this.shot(t4.copy(at).addScaledVector(n, 1.1), at);
    const metal = kind === Surface.Metal;
    const share = this.share(at) * strong;
    this.sparks(at, n, Math.ceil((metal ? 13 : 5) * share), 3, metal ? 13 : 7, 0.8, '#ffb45a', metal ? 9 : 5, 0.018, metal ? 0.6 : 0.35);
    this.add(at.x + n.x * 0.05, at.y + n.y * 0.05, at.z + n.z * 0.05, 0, 0, 0, { life: 0.07, size: (metal ? 0.5 : 0.34) * strong, color: '#ffd9a0', bright: metal ? 5 : 2, light: 1, tile: Tile.Burst });
    if (!metal) {
      const color = DUST[kind];
      // A jet straight out of the wall, then a cloud that hangs there.
      const s = 0.42 * Math.sqrt(strong);
      for (let i = 0; i < Math.ceil(2 * share); i++) {
        const v = rnd(2.4, 4.5);
        this.add(at.x, at.y, at.z, n.x * v + rnd(-0.5, 0.5), n.y * v + rnd(0, 0.5), n.z * v + rnd(-0.5, 0.5), { life: rnd(0.55, 1.1), size: rnd(1.1, 1.7) * s, grow: 0.7 * s, color, alpha: 0.62, film: Film.Puff, from: 0.12, drag: 6.5 });
      }
      for (let i = 0; i < Math.ceil(3 * share); i++) {
        const v = rnd(5, 11);
        this.add(at.x, at.y, at.z, n.x * v + rnd(-1, 1), n.y * v + rnd(-0.5, 1.5), n.z * v + rnd(-1, 1), { life: rnd(0.2, 0.4), size: 0.06, grow: 0.22, color, bright: 0.8, alpha: 0.6, tile: Tile.Lump, streak: 0.03, drag: 7, gravity: 4 });
      }
      const chips = Math.ceil(3 * share);
      for (let i = 0; i < chips; i++) {
        t2.set(n.x * rnd(1, 4.5) + rnd(-1.4, 1.4), n.y * rnd(1, 4.5) + rnd(0.8, 3.2), n.z * rnd(1, 4.5) + rnd(-1.4, 1.4));
        if (kind === Surface.Wood) this.chip(at, t2, 0.012, rnd(0.06, 0.16), 0.02, '#c39a68', 1.6);
        else this.chip(at, t2, rnd(0.02, 0.07), rnd(0.02, 0.05), rnd(0.02, 0.06), color, 1.6);
      }
    }
    if (!this.furniture?.away(at)) this.hole(at, n, metal ? 0.14 : kind === Surface.Ground ? 0.17 : 0.2, Tile.Hole, metal ? 1.1 : 0.35, metal ? 0.9 : 0.35);
  }

  /** Bullets on machine shells. */
  public clang(at: THREE.Vector3, dir: THREE.Vector3, weak: boolean): void {
    const share = this.share(at);
    t5.set(-dir.x, -dir.y + 0.25, -dir.z);
    const x = at.x - dir.x * 0.08;
    const y = at.y - dir.y * 0.08;
    const z = at.z - dir.z * 0.08;
    if (weak) {
      // Straight into its works.
      this.add(x, y, z, 0, 0, 0, { life: 0.1, size: 0.9, grow: 0.5, color: '#ff8a3a', bright: 9, light: 1, tile: Tile.Burst });
      this.add(x, y, z, 0, 0, 0, { life: 0.2, size: 0.3, grow: 1.5, color: '#ffc27a', bright: 2.4, light: 1, tile: Tile.Shock });
      this.add(x, y, z, rnd(-0.6, 0.6), 0.6, rnd(-0.6, 0.6), { life: 0.5, size: 1.05, color: FIRE, bright: 8, film: Film.Boom, from: 0.06, till: 0.85, drag: 2 });
      this.sparks(at, t5, Math.ceil(24 * share), 4, 15, 0.9, '#ff9a40', 11, 0.024, 0.8);
      for (let i = 0; i < 2; i++) this.chip(at, t2.set(-dir.x * 4 + rnd(-3, 3), rnd(2, 5), -dir.z * 4 + rnd(-3, 3)), rnd(0.03, 0.1), 0.015, rnd(0.03, 0.08), '#8a8c90', 1.9, 1);
      if (Math.random() < 0.4) this.debris.spill(at, t2.set(-dir.x * 3 + rnd(-2, 2), rnd(2, 4), -dir.z * 3 + rnd(-2, 2)), rnd(0.06, 0.1), Math.floor(rnd(0, 4)) as Junk, pick(METAL), 3);
    } else {
      this.add(x, y, z, 0, 0, 0, { life: 0.07, size: 0.5, color: '#ffe0b0', bright: 5, light: 1, tile: Tile.Burst });
      this.sparks(at, t5, Math.ceil(10 * share), 3, 12, 0.85, '#ffd08a', 8, 0.018, 0.5);
      if (Math.random() < 0.4) this.chip(at, t2.set(-dir.x * 2 + rnd(-2, 2), rnd(1, 3), -dir.z * 2 + rnd(-2, 2)), rnd(0.03, 0.08), 0.015, rnd(0.03, 0.07), '#d9d4c8', 1.6);
    }
  }

  /** Bullets on people: dust off the cloth and a little red. */
  public thud(at: THREE.Vector3, dir: THREE.Vector3, shield: boolean): void {
    if (shield) {
      this.add(at.x, at.y, at.z, 0, 0, 0, { life: 0.26, size: 0.25, grow: 1.1, color: '#6fd6ff', bright: 3.4, light: 1, tile: Tile.Shock });
      this.add(at.x, at.y, at.z, 0, 0, 0, { life: 0.09, size: 0.7, color: '#8fe2ff', bright: 4, light: 1, tile: Tile.Burst });
      t5.set(-dir.x, -dir.y + 0.3, -dir.z);
      this.sparks(at, t5, 9, 2, 8, 1, '#8fe2ff', 8, 0.018, 0.4);
      return;
    }
    for (let i = 0; i < 3; i++) this.add(at.x, at.y, at.z, dir.x * rnd(0.4, 2) + rnd(-0.8, 0.8), rnd(-0.2, 1.2), dir.z * rnd(0.4, 2) + rnd(-0.8, 0.8), { life: rnd(0.25, 0.6), size: rnd(0.08, 0.16), grow: 0.35, color: '#5e1410', bright: 0.8, alpha: 0.55, tile: Tile.Lump, drag: 4, gravity: 2 });
    this.add(at.x, at.y, at.z, dir.x * 0.8, 0.3, dir.z * 0.8, { life: 0.6, size: 0.55, grow: 0.3, color: '#9a8c78', alpha: 0.5, film: Film.Puff, from: 0.1, drag: 3 });
  }

  public muzzle(at: THREE.Vector3, dir: THREE.Vector3, power: number, quiet: boolean, size = power): void {
    if (!quiet) {
      this.blink(at, '#ffa860', 5.5 * power, 0.08);
      const x = at.x + dir.x * 0.1;
      const y = at.y + dir.y * 0.1;
      const z = at.z + dir.z * 0.1;
      this.add(x, y, z, 0, 0, 0, { life: 0.05, size: 0.6 * size, color: '#ffcf86', bright: 8, light: 1, tile: Tile.Flash });
      this.add(x, y, z, 0, 0, 0, { life: 0.07, size: 1.5 * size, color: '#ff9a4a', bright: 0.9, light: 1, tile: Tile.Dot });
      // Tongues of fire: one ahead, two to the sides.
      this.add(x + dir.x * 0.2 * size, y + dir.y * 0.2 * size, z + dir.z * 0.2 * size, dir.x * 3, dir.y * 3, dir.z * 3, { life: 0.05, size: 0.2 * size, color: '#ffb35c', bright: 11, light: 1, tile: Tile.Flame, stretch: 3.6 });
      t0.crossVectors(dir, up).normalize();
      for (const s of [-1, 1]) this.add(x + t0.x * s * 0.09 * size, y, z + t0.z * s * 0.09 * size, t0.x * s + dir.x * 0.6, 0.2, t0.z * s + dir.z * 0.6, { life: 0.045, size: 0.09 * size, color: '#ffb35c', bright: 8, light: 1, tile: Tile.Flame, stretch: 3 });
      if (power > 0.8) this.add(at.x + dir.x * 0.25, at.y + dir.y * 0.25, at.z + dir.z * 0.25, dir.x * 5, dir.y * 5, dir.z * 5, { life: 0.3, size: 0.75 * size, color: FIRE, bright: 9, alpha: 0.5, film: Film.Boom, from: 0.05, till: 0.75, drag: 9 });
      this.sparks(at, dir, Math.ceil(5 * power * this.much), 8, 20, 0.28, '#ffc070', 9, 0.013, 0.2);
    }
    this.add(at.x + dir.x * 0.15, at.y + dir.y * 0.15, at.z + dir.z * 0.15, dir.x * 1.6 + rnd(-0.2, 0.2), dir.y * 1.6 + 0.35, dir.z * 1.6 + rnd(-0.2, 0.2), { life: rnd(0.5, 0.9), size: 0.55, grow: 0.2, color: '#c9c2b6', alpha: quiet ? 0.16 : 0.24, film: Film.Puff, from: 0.2, drag: 3 });
  }

  /** A line of light that races from the gun to where the bullet lands, and the thin trail it leaves for a blink. */
  public tracer(from: THREE.Vector3, to: THREE.Vector3, color: THREE.ColorRepresentation, bright = 5): void {
    t0.subVectors(to, from);
    const d = t0.length();
    if (d < 2) return;
    t0.multiplyScalar(1 / d);
    // Its tail leaves the gun, its tip ends where the bullet does.
    const long = Math.min(6, d * 0.42);
    const speed = Math.max(170, d / 0.12);
    this.add(from.x + t0.x * long * 0.5, from.y + t0.y * long * 0.5, from.z + t0.z * long * 0.5, t0.x * speed, t0.y * speed, t0.z * speed, { life: (d - long) / speed, size: 0.032, color, bright: bright * 1.5, light: 1, tile: Tile.Beam, stretch: long / 0.032, alpha: 0.95 });
    const mid = d * 0.5 + 0.2;
    this.add(from.x + t0.x * mid, from.y + t0.y * mid, from.z + t0.z * mid, t0.x * 1e-3, t0.y * 1e-3, t0.z * 1e-3, { life: 0.11, size: 0.008, color, bright: bright * 0.8, light: 1, tile: Tile.Beam, stretch: (d - 0.4) / 0.008, alpha: 0.6 });
  }

  /** A thin beam: a sight laser, a locked-on eye. `life` 0 = for exactly one picture, at full strength. */
  public line(from: THREE.Vector3, to: THREE.Vector3, color: THREE.ColorRepresentation, width = 0.02, bright = 2, alpha = 0.6, life = 0.02): void {
    t0.subVectors(to, from);
    const d = t0.length();
    if (d < 0.02) return;
    // What is only there for a blink is one soft picture.
    const blink = life > 0 && life < 0.03;
    this.add((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2, t0.x * 1e-4, t0.y * 1e-4, t0.z * 1e-4, { life: blink ? 0 : life, size: width * 0.5, color, bright, light: 1, tile: Tile.Beam, stretch: (d * 1.04) / (width * 0.5), alpha: blink ? alpha * 0.4 : alpha });
  }

  public shell(at: THREE.Vector3, vel: THREE.Vector3, big: boolean): void {
    this.chip(at, vel, big ? 0.022 : 0.012, big ? 0.022 : 0.012, big ? 0.06 : 0.04, big ? '#a8402f' : '#d9a94e', 1.8, 0.35);
  }

  /** A shot that can be seen coming: drawn anew every frame while it flies. */
  public bolt(at: THREE.Vector3, vel: THREE.Vector3, color: THREE.ColorRepresentation, size: number): void {
    this.shot(t4.copy(at).addScaledVector(vel, -this.step), at);
    this.sprites.show(at.x, at.y, at.z, vel.x, vel.y, vel.z, { life: 1, size: size * 0.6, color, bright: 7, light: 1, tile: Tile.Beam, stretch: 26 });
    this.sprites.show(at.x, at.y, at.z, 0, 0, 0, { life: 1, size: size * 5, color, bright: 1.1, light: 1, tile: Tile.Dot });
  }

  // ---------------------------------------------------------------- dust, smoke, fire

  public dust(at: THREE.Vector3, size: number, n = 3, color = '#a8936f'): void {
    const count = Math.max(1, Math.round(n * 0.7 * this.share(at)));
    const floor = at.y - 0.02;
    for (let i = 0; i < count; i++) {
      const a = rnd(0, 6.283);
      const v = rnd(0.5, 1.6) * size;
      this.add(at.x + Math.cos(a) * 0.1 * size, at.y + 0.14 * size, at.z + Math.sin(a) * 0.1 * size, Math.cos(a) * v, rnd(0.1, 0.5), Math.sin(a) * v, { life: rnd(0.6, 1.2), size: rnd(0.9, 1.3) * size, grow: 0.5 * size, color, alpha: 0.5, film: Film.Puff, from: 0.12, drag: 2.6, floor });
    }
  }

  public smoke(at: THREE.Vector3, size: number, dark = 0.3, alpha = 0.34): void {
    this.add(at.x + rnd(-0.1, 0.1), at.y, at.z + rnd(-0.1, 0.1), rnd(-0.25, 0.25), rnd(0.8, 1.6), rnd(-0.25, 0.25), {
      life: rnd(1.3, 2.6), size: 1.3 * size, grow: 0.9 * size, color: colour.set('#8d8a86').multiplyScalar(dark), alpha: Math.min(1, alpha * 1.6), film: Film.Puff, from: 0.05, drag: 0.6, fadeIn: 0.12
    });
  }

  public spark(at: THREE.Vector3, n = 6, color = '#9fe4ff', speed = 4): void {
    this.sparks(at, up, Math.ceil(n * this.much), speed * 0.4, speed * 1.8, 1.4, color, 9, 0.02, 0.55);
    this.add(at.x, at.y, at.z, 0, 0, 0, { life: 0.09, size: 0.09 * speed, color, bright: 4, light: 1, tile: Tile.Burst });
  }

  public glow(at: THREE.Vector3, size: number, color: THREE.ColorRepresentation, bright = 1.5, life = 0.09): void {
    this.add(at.x, at.y, at.z, 0, 0, 0, { life, size, color, bright, light: 1, tile: Tile.Dot });
  }

  public star(at: THREE.Vector3, size: number, color: THREE.ColorRepresentation, life = 0.25): void {
    this.add(at.x, at.y, at.z, 0, 0, 0, { life, size, color, bright: 5, light: 1, tile: Tile.Star, turn: rnd(-0.3, 0.3) });
  }

  /** A gulp of burning fuel: bright at first, soot at the end. */
  public flame(at: THREE.Vector3, vel: THREE.Vector3, size: number): void {
    const fast = vel.length();
    this.add(at.x, at.y, at.z, vel.x + rnd(-1, 1), vel.y + rnd(-0.6, 1), vel.z + rnd(-1, 1), {
      life: rnd(0.45, 0.75), size: size * 2.2, grow: size, color: FIRE, bright: 7.5, alpha: 0.72, film: Film.Boom, from: 0.03, till: rnd(0.62, 0.85), drag: 2.2, gravity: -2.4
    });
    if (fast > 8 && Math.random() < 0.6) this.sparks(at, vel, 1, fast * 0.8, fast * 1.4, 1.6, '#ffb050', 9, 0.022, 0.9);
  }

  /** Fire that stands and burns; call it every frame. `phase` keeps neighbours from burning in step. */
  public fire(at: THREE.Vector3, size: number, phase = 0, dt = 0.016): void {
    this.sprites.show(at.x, at.y, at.z, 0, 0, 0, { life: 1, size, color: FIRE, bright: 7, alpha: 0.95, film: Film.Flame, from: phase, till: 1.05, turn: 1 });
    this.sprites.show(at.x, at.y, at.z, 0, 0, 0, { life: 1, size: size * 0.8, color: FIRE, bright: 7, alpha: 0.95, film: Film.Flame, from: phase + 0.45, till: 1.25, turn: -1 });
    this.sprites.show(at.x, at.y + size * 0.6, at.z, 0, 0, 0, { life: 1, size: size * 4.4, color: '#ff8a30', bright: 0.2 + 0.05 * Math.sin(this.now * 17 + phase * 9) * Math.sin(this.now * 11 + phase * 5), light: 1, tile: Tile.Dot, turn: 0 });
    if (Math.random() < dt * 5) this.add(at.x + rnd(-0.2, 0.2) * size, at.y + size * 0.5, at.z + rnd(-0.2, 0.2) * size, rnd(-0.3, 0.3), rnd(0.8, 2), rnd(-0.3, 0.3), { life: rnd(0.8, 2), size: rnd(0.014, 0.03), color: '#ff9a40', bright: 9, light: 1, tile: Tile.Dot, gravity: -0.8, drag: 0.8, drift: 1.4 });
    if (Math.random() < dt * 1.1) this.smoke(t0.set(at.x, at.y + size * 1.3, at.z), 0.9 * size, 0.35, 0.16);
  }

  /** The front of a pressure wave: along the ground if there is one near, else round. */
  public ring(at: THREE.Vector3, size: number, color: THREE.ColorRepresentation, life = 0.35, bright = 1.6): void {
    const g = this.ground(at.x, at.z, at.y);
    if (at.y - g < 1.6) this.add(at.x, g + 0.12, at.z, 0, 0, 0, { life: life * 1.2, size: size * 0.3, grow: size * 1.9, color, bright: bright * 1.6, light: 1, tile: Tile.Shock, flat: true });
    else this.add(at.x, at.y, at.z, 0, 0, 0, { life, size: size * 0.2, grow: size * 1.8, color, bright, light: 1, tile: Tile.Shock });
  }

  /** A line of smoke, or fire and smoke, along the way of something thrown. All of it is made now and shows itself in time. */
  private trail(from: THREE.Vector3, v: THREE.Vector3, drag: number, gravity: number, seconds: number, size: number, burning: boolean, floor: number, wait = 0): void {
    const n = Math.max(4, Math.round(seconds / 0.05));
    for (let i = 1; i < n; i++) {
      const t = (i / n) * seconds;
      const k = i / n;
      flight(from, v, drag, gravity, t, t4);
      if (t4.y < floor) break;
      const w = size * (1 - 0.55 * k) * rnd(0.8, 1.2);
      if (burning) this.add(t4.x, t4.y, t4.z, rnd(-0.3, 0.3), rnd(0.1, 0.7), rnd(-0.3, 0.3), { life: rnd(0.5, 0.95), wait: wait + t, size: w, color: FIRE, bright: 7.5 * (1 - 0.5 * k), alpha: 0.8 - 0.35 * k, film: Film.Boom, from: 0.12, till: 0.95, drag: 1 });
      else this.add(t4.x, t4.y, t4.z, rnd(-0.2, 0.2), rnd(0, 0.4), rnd(-0.2, 0.2), { life: rnd(0.6, 1.2), wait: wait + t, size: w, color: '#5a5652', alpha: 0.4 * (1 - k), film: Film.Puff, from: 0.15, drag: 1 });
    }
  }

  // ---------------------------------------------------------------- big things

  /** The scar a blast leaves. It lies on the slope, and its cracks go on glowing. */
  private scar(at: THREE.Vector3, floor: number, size: number): void {
    // In a dark room a wide glow that lasts would look like red paint.
    this.drape(at, floor, 5.2 * size, Tile.Scorch, 0.7, 1.3);
    this.drape(at, floor, 3.6 * size, Tile.Crack, 1.15, 6);
  }

  /** A mark that follows the slope and the bumps of the ground. It does not climb walls, and does not hang over edges. */
  private drape(at: THREE.Vector3, floor: number, size: number, tile: Tile, heat: number, cool: number): void {
    this.marks.drape(t1.set(at.x, floor, at.z), size, tile, heat, cool, (x, z) => {
      const g = this.ground(x, z, at.y);
      return Math.abs(g - floor) > 0.6 * Math.hypot(x - at.x, z - at.z) + 0.1 ? floor : g;
    });
  }

  /**
   * Boom. `size` 1 is a blast of five metres. A second one at the same place and moment is the same blast and is not
   * drawn twice.
   */
  public explosion(at: THREE.Vector3, size: number, color: THREE.ColorRepresentation = FIRE): void {
    const L = this.last;
    if (this.now - L.time < 0.09 && L.at.distanceTo(at) < 1.6 && size <= L.size * 1.35) return;
    L.at.copy(at);
    L.time = this.now;
    L.size = size;
    this.furniture?.blast(at, size);
    this.gale?.blast(at, size);
    for (const w of this.watchers) w.blast(at, size);
    const S = Math.sqrt(size);
    const share = this.share(at);
    const floor = this.ground(at.x, at.z, at.y);
    const low = at.y - floor < 1.7 * size + 0.3;
    const x = at.x;
    const y = Math.max(at.y, floor + 0.3 * size);
    const z = at.z;
    const from = t5.set(x, y, z).clone();
    const away = this.eye.distanceTo(at);
    // From inside, a ball of fire is nothing but a white picture. Right in front of the lens it bursts open, so that one sees what is going on.
    const inside = 1 - THREE.MathUtils.smoothstep(away, 3.5, 10);

    // The flash: light on everything round it, a star, a streak through the lens.
    this.blink(t2.set(x, y + 0.6 * size, z), '#ff9a50', 19 * S, 0.5);
    const close = THREE.MathUtils.clamp(1 - away / (16 * S + 4), 0, 1);
    this.flash = Math.max(this.flash, close * Math.min(1, 0.55 * S + 0.1) * (1 - 0.45 * inside));
    this.punch = Math.max(this.punch, close * Math.min(1, 0.9 * S));
    this.wave(from, 7 * size + 3, Math.min(1.4, 0.55 + 0.5 * S), 0.34 + 0.14 * S);
    this.add(x, y, z, 0, 0, 0, { life: 0.1, size: 4.2 * size + 0.6, grow: 2.4 * size, color: '#ffdca8', bright: 13 * (1 - 0.7 * inside), light: 1, tile: Tile.Burst, floor });
    this.add(x, y, z, 0, 0, 0, { life: 0.34, size: 8.5 * size + 1, color: '#ff8a3a', bright: 1.7 * (1 - 0.6 * inside), light: 1, tile: Tile.Dot, floor });
    if (size > 0.45) this.add(x, y, z, 0, 0, 0, { life: 0.17, size: 15 * size, grow: 5 * size, color: '#ffb070', bright: 3, light: 1, tile: Tile.Flare, turn: 0 });

    // The fireball: one big one that turns to smoke, smaller ones bursting out of it.
    const long = 1.55 * size ** 0.3;
    this.add(x, y, z, 0, 0.9 * S, 0, { life: long * (1 - 0.4 * inside), size: 6.6 * size + 0.5, color, bright: 9 * (1 - 0.55 * inside), alpha: 1 - 0.6 * inside, film: Film.Boom, from: 0.03, drag: 1.4, floor });
    const more = Math.round(3.4 * share);
    for (let i = 0; i < more; i++) {
      const a = rnd(0, 6.283);
      const r = rnd(0.5, 1.15) * size * (1 + inside);
      const v = 2.4 * S * (1 + 1.6 * inside);
      this.add(x + Math.cos(a) * r, y + rnd(-0.1, 0.9) * size, z + Math.sin(a) * r, Math.cos(a) * v, rnd(0.4, 2) * S, Math.sin(a) * v, { life: long * rnd(0.55, 0.85), wait: rnd(0.02, 0.13) * S, size: rnd(3, 4.6) * size, color, bright: 9 * (1 - 0.4 * inside), alpha: 1 - 0.3 * inside, film: Film.Boom, from: 0.03, drag: 2.4, floor });
    }

    // Dust pressed out along the ground.
    if (low) {
      this.add(x, floor + 0.15, z, 0, 0, 0, { life: 0.42 * S + 0.05, size: 1.2 * size, grow: 11 * size, color: '#ffc890', bright: 2.4, light: 1, tile: Tile.Shock, flat: true });
      const n = Math.round(13 * share);
      const turn = rnd(0, 6.283);
      for (let i = 0; i < n; i++) {
        const a = turn + (i / n) * 6.283 + rnd(-0.15, 0.15);
        const v = rnd(9, 13) * S;
        this.add(x + Math.cos(a) * 0.5 * size, floor + 0.42 * size, z + Math.sin(a) * 0.5 * size, Math.cos(a) * v, rnd(0.2, 1) * S, Math.sin(a) * v, { life: rnd(0.9, 1.6) * S + 0.2, size: rnd(1.9, 2.8) * size, grow: 1.5 * size, color: '#ab9a80', alpha: 0.7, film: Film.Puff, from: 0.08, drag: 4.4, floor });
      }
      if (size > 0.25) this.scar(t2.set(x, at.y, z).clone(), floor, size);
    }

    // Sparks, embers, and burning pieces that draw smoke behind them.
    t1.set(0, 0.55, 0);
    this.sparks(from, t1, Math.round(54 * share), 5 * S, 24 * S, 1, '#ffb050', 12, 0.045 * (0.6 + 0.4 * S), 1.2);
    const embers = Math.round(20 * share * S);
    for (let i = 0; i < embers; i++) this.add(x + rnd(-1, 1) * size, y + rnd(0, 1.4) * size, z + rnd(-1, 1) * size, rnd(-2.4, 2.4) * S, rnd(1, 5) * S, rnd(-2.4, 2.4) * S, { life: rnd(1.4, 3.4), wait: rnd(0, 0.3), size: rnd(0.02, 0.05), color: '#ff8a30', bright: 10, light: 1, tile: Tile.Dot, drag: 1.3, gravity: -0.35, drift: 1.5 });
    const pieces = Math.round(6.5 * share * S);
    for (let i = 0; i < pieces; i++) {
      const a = rnd(0, 6.283);
      const s = rnd(5, 12) * S;
      const e = rnd(0.35, 1.25);
      const v = new THREE.Vector3(Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s, Math.sin(a) * Math.cos(e) * s);
      const t = rnd(0.7, 1.3) * S ** 0.5;
      this.trail(from, v, 0.35, 11, t, 1.15 * size ** 0.6, i % 3 !== 0, floor - 0.1);
      this.add(x, y, z, v.x, v.y, v.z, { life: t * 1.15, size: 0.14 * S, color: '#ffb060', bright: 12, light: 1, tile: Tile.Dot, drag: 0.35, gravity: 11, floor: floor + 0.05 });
    }

    // What is left: a dark cloud that climbs away.
    const clouds = Math.round(4.4 * share);
    for (let i = 0; i < clouds; i++) this.add(x + rnd(-0.8, 0.8) * size, y + rnd(0.2, 1.2) * size, z + rnd(-0.8, 0.8) * size, rnd(-0.4, 0.4), rnd(0.9, 2) * S, rnd(-0.4, 0.4), { life: rnd(2.2, 3.8) * S ** 0.4, wait: rnd(0.3, 0.8) * S, size: rnd(2.8, 4.2) * size, grow: 1.8 * size, color: colour.set('#6a645e').multiplyScalar(rnd(0.35, 0.7)), alpha: 0.8, film: Film.Puff, from: 0.04, drag: 0.5, fadeIn: 0.35, floor });
    const chips = Math.round(12 * share);
    for (let i = 0; i < chips; i++) this.chip(from, t2.set(rnd(-7, 7), rnd(2, 9), rnd(-7, 7)).multiplyScalar(S), rnd(0.05, 0.2), rnd(0.03, 0.09), rnd(0.05, 0.18), i % 3 ? '#cfcabd' : '#3a3835', 3.2, i % 2 ? rnd(0.4, 1) : 0);
  }

  /** A machine comes apart: its cell bursts blue, lightning jumps about, and gears, nuts and springs fly everywhere. */
  public wreck(at: THREE.Vector3, size: number): void {
    const S = Math.sqrt(size);
    const share = this.share(at);
    const floor = this.ground(at.x, at.z, at.y);
    this.add(at.x, at.y, at.z, 0, 1, 0, { life: 0.75 * S, size: 3.6 * size + 0.4, color: '#a9e6ff', bright: 11, film: Film.Boom, from: 0.02, till: 0.8, drag: 1 });
    this.add(at.x, at.y, at.z, 0, 0, 0, { life: 0.13, size: 3.4 * size + 0.6, grow: 2 * size, color: '#a8dcff', bright: 11, light: 1, tile: Tile.Burst });
    const n = Math.round(3 + 4 * S * share);
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 6.283);
      const r = rnd(1, 2.6) * S + 0.4;
      t1.set(at.x + Math.cos(a) * r, Math.max(floor + 0.05, at.y + rnd(-1.4, 1.1) * S), at.z + Math.sin(a) * r);
      this.arc(t2.copy(at).clone(), t1.clone(), PLASMA, 0.13 + 0.06 * S, 0.22, i < 2 ? 0 : rnd(0.05, 0.9));
    }
    t1.set(0, 0.4, 0);
    this.sparks(at, t1, Math.round(26 * share * S), 4, 15 * S, 1.2, '#a8e4ff', 12, 0.026, 0.9);
    const junk = Math.round((7 + 9 * size) * share);
    for (let i = 0; i < junk; i++) this.debris.spill(at, t2.set(rnd(-1, 1), rnd(0.5, 1.8), rnd(-1, 1)).multiplyScalar(rnd(3, 6.5) * S), rnd(0.09, 0.2) * (0.7 + 0.4 * S), Math.floor(rnd(0, 4)) as Junk, pick(METAL), rnd(5, 9), Math.random() < 0.35 ? rnd(0.5, 1) : 0);
  }

  /** The end of something huge: blast after blast, a beam into the sky, and fireworks beyond it. `heard` plays the sounds. */
  public finale(at: THREE.Vector3, size: number, heard?: (what: 'pop' | 'bigboom' | 'firework', p: THREE.Vector3) => void): void {
    const c = at.clone();
    this.wreck(c, size);
    this.explosion(c, size);
    for (let i = 0; i < 6; i++) {
      this.soon(0.16 + i * 0.17, () => {
        const p = c.clone().add(t0.set(rnd(-1.5, 1.5), rnd(-0.8, 1.6), rnd(-1.5, 1.5)));
        this.explosion(p, rnd(0.45, 0.8) * size * 0.6);
        heard?.('pop', p);
      });
    }
    this.soon(1.3, () => {
      const g = c.clone().setY(this.ground(c.x, c.z, c.y) + 0.1);
      this.pillar(g, '#9fd8ff', 46, 2.6, 2.6);
      this.wreck(c, size);
      this.wave(c, 30, 1.6, 0.9);
      this.ring(c, 14, '#bfe6ff', 0.8, 3);
      this.blink(c, '#8fd0ff', 40, 0.9);
      this.shake += 0.9 * Math.max(0, 1 - this.eye.distanceTo(c) / 45);
      this.flash = Math.max(this.flash, 0.7);
      this.punch = 1;
      heard?.('bigboom', c);
    });
    CHEERS.forEach((color, i) =>
      this.soon(1.75 + i * 0.36, () => {
        const p = this.beyond(c);
        this.firework(p, color, rnd(0.8, 1.15));
        heard?.('firework', p);
      })
    );
  }

  /** Somewhere in the sky behind a place, as seen from the camera, and not behind a wall if that can be helped. `low` and `high`: how steeply one looks up at it. */
  public beyond(at: THREE.Vector3, low = 0.2, high = 0.42): THREE.Vector3 {
    const { eye } = this;
    const a = Math.atan2(at.x - eye.x, at.z - eye.z);
    const r = Math.hypot(at.x - eye.x, at.z - eye.z) + rnd(26, 44);
    const best = eye.clone();
    let top = 0;
    for (let i = 0; i < 5 && top < r; i++) {
      const b = a + rnd(-0.45, 0.45);
      const e = rnd(low, high);
      t0.set(Math.sin(b) * Math.cos(e), Math.sin(e), Math.cos(b) * Math.cos(e));
      const free = this.sight(eye, t0, r + 10);
      const far = free > r + 9 ? r : free * 0.7;
      if (far <= top) continue;
      top = far;
      best.copy(eye).addScaledVector(t0, far);
    }
    return best;
  }

  /** A giant roars: it pushes the air away three times, and the dust with it. */
  public roar(mouth: THREE.Vector3, reach: number): void {
    const c = mouth.clone();
    for (let i = 0; i < 3; i++) {
      this.soon(0.05 + i * 0.26, () => {
        this.wave(c, reach, 0.85 - 0.2 * i, 0.55);
        this.add(c.x, c.y, c.z, 0, 0, 0, { life: 0.5, size: 0.6, grow: reach * 0.55, color: '#ffb48a', bright: 0.9, light: 1, tile: Tile.Shock });
      });
    }
    const g = this.ground(c.x, c.z, c.y);
    const n = Math.round(14 * this.share(c));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + rnd(-0.2, 0.2);
      const v = rnd(0.5, 0.8) * reach;
      this.add(c.x + Math.cos(a) * 1.4, g + 0.3, c.z + Math.sin(a) * 1.4, Math.cos(a) * v, rnd(0.2, 0.9), Math.sin(a) * v, { life: rnd(0.8, 1.4), wait: rnd(0, 0.3), size: rnd(1, 1.7), grow: 1, color: '#ab9a80', alpha: 0.5, film: Film.Puff, from: 0.1, drag: 2.6, floor: g });
    }
  }

  /** Small change: nuts, gears and springs hop out of somebody's pockets. */
  public scatter(at: THREE.Vector3, n = 6): void {
    for (let i = 0; i < n * this.share(at); i++) this.debris.spill(at, t2.set(rnd(-2.4, 2.4), rnd(2.5, 5.5), rnd(-2.4, 2.4)), rnd(0.06, 0.13), Math.floor(rnd(0, 4)) as Junk, pick(METAL), rnd(3, 6));
  }

  /** A shield bursts like a pane of blue glass. */
  public shatter(at: THREE.Vector3, size = 1): void {
    this.blink(at, '#7fdcff', 7 * size, 0.25);
    this.add(at.x, at.y, at.z, 0, 0, 0, { life: 0.12, size: 1.6 * size, grow: size, color: '#a8ecff', bright: 6, light: 1, tile: Tile.Burst });
    this.add(at.x, at.y, at.z, 0, 0, 0, { life: 0.3, size: 0.6 * size, grow: 1.5 * size, color: '#7fdcff', bright: 2.6, light: 1, tile: Tile.Shock });
    const n = Math.round(18 * this.share(at));
    for (let i = 0; i < n; i++) {
      t0.set(rnd(-1, 1), rnd(-0.4, 1.2), rnd(-1, 1)).normalize().multiplyScalar(rnd(2.5, 7));
      this.add(at.x + t0.x * 0.06, at.y + t0.y * 0.06, at.z + t0.z * 0.06, t0.x, t0.y, t0.z, { life: rnd(0.35, 0.8), size: rnd(0.05, 0.13) * size, color: '#9fe8ff', bright: 5, light: 1, tile: Tile.Star, spin: rnd(-9, 9), gravity: 9, drag: 1.2 });
    }
  }

  /** Something heavy comes down: no fire, but the ground jumps. */
  public slam(at: THREE.Vector3, radius: number, dust = 1): void {
    const g = this.ground(at.x, at.z, at.y);
    const L = this.last;
    // The blow that goes with it is not an explosion.
    L.at.copy(at);
    L.time = this.now;
    L.size = radius;
    const share = this.share(at);
    this.add(at.x, g + 0.15, at.z, 0, 0, 0, { life: 0.5, size: radius * 0.3, grow: radius * 2.1, color: '#ffd0a0', bright: 2.6, light: 1, tile: Tile.Shock, flat: true });
    this.add(at.x, g + 0.15, at.z, 0, 0, 0, { life: 0.36, wait: 0.07, size: radius * 0.2, grow: radius * 1.5, color: '#ffb070', bright: 1.6, light: 1, tile: Tile.Shock, flat: true });
    this.wave(t2.set(at.x, g + 0.4, at.z), radius * 1.7, 1, 0.42);
    const n = Math.round(18 * share * Math.sqrt(dust));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + rnd(-0.1, 0.1);
      const v = rnd(1.7, 2.6) * radius;
      this.add(at.x + Math.cos(a) * 0.4, g + 0.35, at.z + Math.sin(a) * 0.4, Math.cos(a) * v, rnd(0.4, 1.8), Math.sin(a) * v, { life: rnd(0.9, 1.6), size: rnd(1.5, 2.3) * Math.sqrt(dust), grow: 1.1, color: '#ab9a80', alpha: 0.75 * dust, film: Film.Puff, from: 0.06, drag: 3.4, floor: g });
    }
    for (let i = 0; i < 16 * share; i++) {
      const a = rnd(0, 6.283);
      const r = rnd(0.3, 0.8) * radius;
      this.chip(t2.set(at.x + Math.cos(a) * r, g + 0.05, at.z + Math.sin(a) * r), t1.set(Math.cos(a) * rnd(0.5, 3), rnd(3, 8), Math.sin(a) * rnd(0.5, 3)), rnd(0.05, 0.2), rnd(0.04, 0.12), rnd(0.05, 0.2), pick(['#9a8c74', '#7d7466', '#b8ad98']), 2.6);
    }
    this.drape(at, g, radius * 0.9, Tile.Crack, 0.55, 2.5);
    this.furniture?.blast(at, radius / 6);
  }

  /** A rocket for the fun of it, high up: arms of coloured smoke, which is what one sees by day, with a glowing tip on each. */
  public firework(at: THREE.Vector3, color: THREE.ColorRepresentation, size = 1): void {
    // One that has to go off close by must not swallow the whole picture.
    size *= THREE.MathUtils.clamp(this.eye.distanceTo(at) / 45, 0.3, 1);
    this.blink(at, color, 30 * size, 0.7);
    this.add(at.x, at.y, at.z, 0, 0, 0, { life: 0.16, size: 9 * size, color, bright: 12, light: 1, tile: Tile.Burst });
    this.add(at.x, at.y, at.z, 0, 0, 0, { life: 0.8, size: 26 * size, color, bright: 0.5, light: 1, tile: Tile.Dot });
    const arms = Math.round(16 + 14 * this.much);
    const turn = rnd(0, 6.283);
    for (let i = 0; i < arms; i++) {
      // Evenly all round, like the seeds of a dandelion.
      const y = 1 - (2 * (i + 0.5)) / arms;
      const r = Math.sqrt(1 - y * y);
      const a = turn + i * 2.4;
      t0.set(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(17 * size * rnd(0.92, 1.08));
      const last = rnd(1.7, 2.3);
      this.add(at.x, at.y, at.z, t0.x, t0.y, t0.z, { life: last, size: 0.5 * size, color, bright: 7, light: 0.55, tile: Tile.Streak, streak: 0.16, drag: 1.7, gravity: 3 });
      this.add(at.x, at.y, at.z, t0.x, t0.y, t0.z, { life: last, size: 1.3 * size, color, bright: 5, light: 0.8, tile: Tile.Dot, drag: 1.7, gravity: 3 });
      for (let k = 1; k <= 4; k++) {
        const t = 0.03 + k * 0.12;
        flight(at, t0, 1.7, 3, t, t4);
        this.add(t4.x, t4.y, t4.z, t0.x * 0.08, t0.y * 0.08, t0.z * 0.08, { life: rnd(1.1, 1.8), wait: t, size: (0.5 + 0.4 * k) * size, grow: 1.3 * size, color, bright: 1.5, alpha: 0.95 - 0.1 * k, film: Film.Puff, from: 0.08, till: 0.8, drag: 1, gravity: 0.5 });
      }
      // Crackle: here and there on the way down, and at the end of every other arm.
      for (let k = i % 2; k < 3; k++) {
        const t = k === 2 ? last * rnd(0.85, 1) : rnd(0.35, last);
        flight(at, t0, 1.7, 3, t, t4);
        const off = k === 2 ? 0 : 1.4 * size;
        this.add(t4.x + rnd(-off, off), t4.y + rnd(-off, off), t4.z + rnd(-off, off), 0, -0.6, 0, { life: rnd(0.1, 0.28), wait: t, size: rnd(0.7, 1.5) * size, color: '#fff2d0', bright: 9, light: 0.9, tile: Tile.Star });
      }
    }
  }

  // ---------------------------------------------------------------- weather

  /** Rain or snow around the camera; call it every frame. `wind`: metres to the side for each metre a drop falls. */
  public weather(kind: 'rain' | 'snow' | 'none', camera: THREE.Vector3, wind: THREE.Vector2, dt: number, covered = false): void {
    if (kind === 'none') return;
    if (kind === 'rain') {
      if (!this.rain) this.group.add((this.rain = new Rain()).group);
      this.rain.update(dt, camera, wind, covered);
      if (covered) return;
      // Drops burst on the ground.
      const n = Math.min(8, 300 * dt);
      for (let i = 0; i < n; i++) {
        const a = rnd(0, 6.283);
        const d = 1.5 + 11 * Math.sqrt(Math.random());
        const x = camera.x + Math.cos(a) * d;
        const z = camera.z + Math.sin(a) * d;
        this.add(x, this.ground(x, z) + 0.02, z, rnd(-0.3, 0.3), rnd(0.5, 1.1), rnd(-0.3, 0.3), { life: rnd(0.08, 0.16), size: 0.014, grow: 0.03, color: '#b9cad6', bright: 0.8, alpha: 0.5, light: 0.4, tile: Tile.Dot, gravity: 9 });
      }
      return;
    }
    if (covered) return;
    const n = Math.min(14, 150 * dt);
    for (let i = 0; i < n; i++) {
      const x = camera.x + rnd(-13, 13);
      const z = camera.z + rnd(-13, 13);
      const y = camera.y + rnd(1, 7);
      this.add(x, y, z, wind.x * 11 + rnd(-0.5, 0.5), rnd(-2.2, -1.1), wind.y * 11 + rnd(-0.5, 0.5), { life: 3, size: rnd(0.02, 0.05), color: '#ffffff', bright: 1, alpha: 0.85, tile: Tile.Dot });
    }
  }

  public dispose(): void {
    this.rain?.dispose();
    this.group.removeFromParent();
    this.sprites.dispose();
    this.marks.dispose();
    this.debris.dispose();
    this.furniture?.dispose();
    this.gale?.dispose();
    this.later.length = this.waves.length = 0;
  }
}
