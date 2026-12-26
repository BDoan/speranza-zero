import * as THREE from 'three';
import { Effects } from './effects';
import { Film } from './sheet';
import { Tile } from './sprites';

/** What the unusual guns look like when they work: loud, bright and a little silly. */

const a0 = new THREE.Vector3();
const b0 = new THREE.Vector3();
const b1 = new THREE.Vector3();
const c0 = new THREE.Vector3();
const side = new THREE.Vector3();
const up = new THREE.Vector3();
const way = new THREE.Vector3();
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

/** A dice that falls the same way for the same number. */
function dice(n: number): () => number {
  let x = 1 + (Math.floor(Math.abs(n)) % 2147483646);
  return () => ((x = (x * 16807) % 2147483647) / 2147483647) * 2 - 1;
}

/** Sets `side` and `up` square to a direction. */
function square(dir: THREE.Vector3): void {
  side.crossVectors(dir, up.set(0, 1, 0));
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize();
  up.crossVectors(side, dir);
}

/**
 * A lightning from a to b, for one picture. It bows out to one side, trembles on the way and throws branches
 * that lead nowhere. The same `shape` always looks the same, so that the eye has time to see it.
 */
export function lightning(fx: Effects, a: THREE.Vector3, b: THREE.Vector3, power = 1, color = '#58a6ff', shape = 1): void {
  way.subVectors(b, a);
  const d = way.length();
  if (d < 0.05) return;
  way.multiplyScalar(1 / d);
  square(way);
  const roll = dice(shape * 7919 + 11);
  roll();
  let arms = 4;
  // A thick one, and beside it a thin one that has lost its way.
  for (let strand = 0; strand < 2; strand++) {
    const n = Math.max(3, Math.min(strand ? 8 : 13, Math.round(d / (strand ? 0.9 : 0.5))));
    const bow = Math.min(0.55, d * 0.06) * (1 + 0.6 * strand);
    const shiver = Math.min(0.2, 0.05 + d * 0.014) * (1 + 0.5 * strand);
    const lean = [roll() * bow, roll() * bow, roll() * bow, roll() * bow];
    a0.copy(a);
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      b0.copy(a).addScaledVector(way, d * u);
      if (i < n) {
        // Little at the gun, which is close to the eye, and more and more on the way.
        const k = 2.6 * u * Math.sqrt(1 - u);
        const twice = Math.sin(u * 2 * Math.PI);
        b0.addScaledVector(side, (lean[0] + lean[1] * twice + roll() * shiver) * k).addScaledVector(up, (lean[2] + lean[3] * twice + roll() * shiver) * k);
      }
      const wide = (strand ? 0.1 : 0.22) * power * (0.3 + 0.7 * Math.min(1, u * 2));
      fx.reach(a0, b0, color, wide, 0, 0, strand ? 5 : 10);
      if (!strand && i < n && arms && roll() > 0.1) {
        arms--;
        c0.copy(b0).addScaledVector(way, 0.35 + 0.2 * roll()).addScaledVector(side, 0.8 * u * roll()).addScaledVector(up, 0.7 * u * roll() + 0.05);
        fx.reach(b0, c0, color, wide * 0.5, 0, 0, 6);
        b1.copy(c0).addScaledVector(way, 0.25).addScaledVector(side, 0.5 * roll()).addScaledVector(up, 0.5 * roll());
        fx.reach(c0, b1, color, wide * 0.3, 0, 0, 4);
      }
      a0.copy(b0);
    }
  }
  fx.glow(a, 0.5 * power, color, 2.4, 0);
  fx.glow(b, 1.5 * power, color, 1.8, 0);
  fx.put(b, null, { life: 0, size: 1.1 * power, color, bright: 5, light: 1, tile: Tile.Star, turn: roll() });
  fx.blink(b, color, 7 * power, 0.07);
}

/** Where a lightning strikes. */
export function strike(fx: Effects, at: THREE.Vector3, power = 1): void {
  fx.put(at, null, { life: 0.1, size: 1.3 * power, grow: 0.7 * power, color: '#8fd0ff', bright: 6, light: 1, tile: Tile.Burst });
  fx.spark(at, Math.round(5 + 5 * power), '#a8dcff', 6);
  // A short one jumps off to the side.
  if (Math.random() < 0.6) fx.arc(at, a0.set(rnd(-1, 1), rnd(-0.5, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(0.5, 1.2) * power).add(at), '#7cc4ff', 0.07 * power, 0.15);
}

/** A saw blade in the air: a white-hot rim, and the streak it leaves from `tail` to where it is. */
export function bladeLight(fx: Effects, tail: THREE.Vector3, at: THREE.Vector3, color: string, life = 0): void {
  fx.line(tail, at, color, 0.62, 2.6, 0.6, life);
  fx.line(a0.copy(tail).lerp(at, 0.3), at, '#fff0c8', 0.12, 9, 1, life);
  if (life) return;
  fx.put(at, null, { life: 0, size: 0.78, color, bright: 5, light: 1, tile: Tile.Shock });
  fx.put(at, null, { life: 0, size: 0.95, color: '#fff0c8', bright: 4, light: 1, tile: Tile.Star });
  fx.glow(at, 1.7, color, 1.5, 0);
  if (Math.random() < 0.7) fx.spark(at, 2, '#ffc56a', 3);
}

/** What a swing leaves in the air, a piece of it for every picture. */
export function streak(fx: Effects, tail: THREE.Vector3, at: THREE.Vector3, color: string): void {
  fx.line(tail, at, color, 0.2, 0.85, 0.3, 0.13);
  fx.line(tail, at, '#ffffff', 0.05, 1.5, 0.5, 0.08);
}

/** A canister in the air: a little comet. */
export function canisterLight(fx: Effects, tail: THREE.Vector3, at: THREE.Vector3, color: string): void {
  fx.line(tail, at, color, 0.36, 3, 0.6, 0);
  fx.glow(at, 1, color, 2.2, 0);
  fx.put(at, null, { life: 0, size: 0.7, color: '#fff2d8', bright: 4, light: 1, tile: Tile.Star });
  if (Math.random() < 0.8) fx.put(at, null, { life: rnd(0.4, 0.8), size: 0.34, grow: 0.5, color, bright: 1.2, alpha: 0.55, film: Film.Puff, from: 0.1, drag: 1 });
  if (Math.random() < 0.6) fx.put(at, a0.set(rnd(-1, 1), rnd(-0.5, 1), rnd(-1, 1)), { life: rnd(0.3, 0.6), size: 0.13, color, bright: 7, light: 1, tile: Tile.Star, spin: rnd(-8, 8), gravity: 4 });
}

/** A canister bursts: a dome in its own colour, small bursts all round, and a flower of sparks that comes down again. */
export function cloudburst(fx: Effects, at: THREE.Vector3, r: number, color: string): void {
  fx.ring(at, r * 1.3, color, 0.5, 2.6);
  fx.put(at, null, { life: 0.34, size: r * 0.5, grow: r * 1.9, color, bright: 2.2, light: 1, tile: Tile.Shock });
  fx.blink(at, color, 16, 0.4);
  const n = Math.round(9 * fx.much) + 2;
  const turn = rnd(0, 6.283);
  for (let i = 0; i < n; i++) {
    const w = turn + (i / n) * 6.283;
    const wait = 0.12 + 0.035 * i;
    a0.set(at.x + Math.sin(w) * r * 0.62, at.y + rnd(0.3, 1.5), at.z + Math.cos(w) * r * 0.62);
    fx.put(a0, null, { life: 0.1, wait, size: 1.5, grow: 1, color, bright: 9, light: 1, tile: Tile.Burst });
    fx.put(a0, null, { life: 0.26, wait, size: 0.3, grow: 1.9, color, bright: 2, light: 1, tile: Tile.Shock });
    fx.put(a0, b0.set(Math.sin(w), 0.8, Math.cos(w)), { life: rnd(0.5, 0.8), wait, size: rnd(1.4, 2), grow: 0.8, color, bright: 9, film: Film.Boom, from: 0.03, drag: 2 });
  }
  const m = Math.round(34 * fx.much);
  for (let i = 0; i < m; i++) {
    const w = rnd(0, 6.283);
    const v = rnd(0.6, 1.5) * r;
    fx.put(at, a0.set(Math.sin(w) * v, rnd(5, 12), Math.cos(w) * v), { life: rnd(0.7, 1.5), size: 0.055, color: i % 3 ? color : '#fff2d8', bright: 11, light: 1, tile: Tile.Streak, streak: 0.06, drag: 0.7, gravity: 12 });
  }
}

/** The Bellringer: a bell of light swings over whoever was hit. `level` 1 to 3; the third is as big as a church's. */
export function toll(fx: Effects, at: THREE.Vector3, level: number): void {
  const big = level >= 3;
  const size = big ? 3 : 0.5 + 0.35 * level;
  const swings = big ? 4 : 1;
  a0.set(at.x, at.y + (big ? 1.7 : 0.45), at.z);
  for (let i = 0; i < swings; i++) {
    const way = i % 2 ? 1 : -1;
    const wide = 0.5 - 0.08 * i;
    const long = big ? 0.3 : 0.32;
    fx.put(a0, null, { life: long + 0.05, wait: i * long, size, color: '#ffc648', bright: 2.6 - 0.45 * i, light: 1, tile: Tile.Bell, turn: way * wide, spin: (-2 * way * wide) / long });
  }
  fx.spark(at, big ? 26 : 6, '#ffd98a', big ? 10 : 4);
  if (!big) {
    fx.ring(at, 0.9 + 0.5 * level, '#ffcf7a', 0.3, 2.2);
    fx.star(at, 0.7 + 0.35 * level, '#ffe9b8', 0.2);
    return;
  }
  // DONG. One sees the sound go by.
  for (let i = 0; i < 3; i++) fx.put(at, null, { life: 0.5, wait: i * 0.13, size: 0.6, grow: 13 - 2.5 * i, color: i ? '#ffd070' : '#fff0c0', bright: 2.2 - 0.5 * i, light: 1, tile: Tile.Shock });
  fx.ring(at, 7, '#ffe2a0', 0.6, 3);
  fx.wave(at, 15, 1.3, 0.55);
  fx.star(at, 3.4, '#ffe9b8', 0.32);
  fx.blink(at, '#ffd070', 20, 0.45);
  fx.punch = Math.max(fx.punch, 0.35);
}

/** A saw blade meets a wall. */
export function screech(fx: Effects, at: THREE.Vector3, n: THREE.Vector3, along: THREE.Vector3): void {
  a0.copy(along).normalize().addScaledVector(n, 0.8);
  fx.sparks(at, a0, Math.round(30 * fx.much), 5, 19, 0.55, '#ffc56a', 12, 0.028, 0.75);
  a0.copy(at).addScaledVector(n, 0.05);
  fx.put(a0, null, { life: 0.1, size: 1.3, grow: 0.5, color: '#ffc880', bright: 7, light: 1, tile: Tile.Burst });
  fx.glow(a0, 1.6, '#ffb050', 2, 0.14);
  fx.blink(a0, '#ffb050', 8, 0.12);
  fx.hole(at, n, 0.42, Tile.Crack, 1.3, 1.6);
}

/** Dots along the way a canister would take, and a ring where it would burst. */
export function lob(fx: Effects, from: THREE.Vector3, v: THREE.Vector3, drop: number, time: number, radius: number, color: string, ground: (x: number, z: number, y: number) => number): void {
  const n = 15;
  for (let i = 1; i <= n; i++) {
    const t = (time * i) / n;
    a0.set(from.x + v.x * t, from.y + v.y * t - 0.5 * drop * t * t, from.z + v.z * t);
    fx.glow(a0, 0.09 + 0.11 * (i / n), color, 3, 0);
  }
  const m = 22;
  for (let i = 0; i < m; i++) {
    const w = (i / m) * 6.283;
    b0.set(a0.x + Math.sin(w) * radius, 0, a0.z + Math.cos(w) * radius);
    b0.y = ground(b0.x, b0.z, a0.y + 0.6) + 0.06;
    if (Math.abs(b0.y - a0.y) < 2.2) fx.glow(b0, 0.2, color, 2.2, 0);
  }
}

/** Two barrels at once: fire rolls out ahead, a ring of smoke jumps off, and burning paper flies about. */
export function thunderclap(fx: Effects, at: THREE.Vector3, dir: THREE.Vector3): void {
  fx.muzzle(at, dir, 1.9, false, 2.3);
  for (let i = 0; i < 3; i++) {
    a0.copy(at).addScaledVector(dir, 0.6 + 0.6 * i);
    b0.copy(dir).multiplyScalar(9 - 2 * i);
    fx.put(a0, b0, { life: 0.4 + 0.1 * i, size: 0.9 + 0.4 * i, grow: 0.9, color: '#ffbe55', bright: 9, alpha: 0.8, film: Film.Boom, from: 0.03, till: 0.9, drag: 5 });
  }
  square(dir);
  a0.copy(at).addScaledVector(dir, 0.4);
  const n = 11;
  for (let i = 0; i < n; i++) {
    const w = (i / n) * 6.283;
    b0.copy(dir).multiplyScalar(5).addScaledVector(side, Math.cos(w) * 5.5).addScaledVector(up, Math.sin(w) * 5.5);
    fx.put(a0, b0, { life: rnd(0.5, 0.8), size: 0.4, grow: 0.8, color: '#c4bbab', alpha: 0.5, film: Film.Puff, from: 0.08, drag: 5 });
  }
  fx.wave(a0.addScaledVector(dir, 1), 6, 0.6, 0.26);
  for (let i = 0; i < 7; i++) {
    b0.copy(dir).multiplyScalar(rnd(3, 9)).addScaledVector(side, rnd(-2.5, 2.5)).addScaledVector(up, rnd(-1, 3));
    fx.chip(at, b0, rnd(0.03, 0.06), 0.005, rnd(0.03, 0.07), i % 2 ? '#e8dcc0' : '#c23b2a', 1.6, 0.8);
  }
}

/** Hot barrels smoke when they come to rest. */
export function steam(fx: Effects, at: THREE.Vector3): void {
  fx.smoke(at, 0.26, 0.85, 0.24);
}

/** A kettle lets go: a bang of steam where the feet were. */
export function vent(fx: Effects, at: THREE.Vector3, feet: THREE.Vector3): void {
  fx.glow(at, 0.9, '#dff2ff', 1.2, 0.1);
  for (let i = 0; i < 9; i++) {
    const w = (i / 9) * 6.283;
    a0.set(feet.x + Math.sin(w) * 0.4, feet.y + rnd(0.1, 0.4), feet.z + Math.cos(w) * 0.4);
    fx.smoke(a0, rnd(1.1, 1.7), 1.5, 0.55);
  }
  fx.ring(b0.copy(feet).setY(feet.y + 0.12), 1.4, '#e6f4ff', 0.32, 0.8);
  fx.dust(feet, 1.3, 7, '#c9c4ba');
}

/** …and what comes out of one of its nozzles on the way up. Call it for every picture. */
export function jet(fx: Effects, at: THREE.Vector3, down: THREE.Vector3): void {
  fx.line(at, b0.copy(at).addScaledVector(down, rnd(0.35, 0.5)), '#eaf6ff', 0.09, 2.2, 0.6, 0);
  for (let i = 0; i < 3; i++) {
    const far = rnd(0.05, 0.95);
    a0.copy(at).addScaledVector(down, far);
    a0.x += rnd(-0.12, 0.12) * far;
    a0.z += rnd(-0.12, 0.12) * far;
    fx.glow(a0, 0.16 + 0.3 * far, '#dcecf8', 0.55 - 0.3 * far, 0.16);
  }
  fx.smoke(a0, rnd(0.7, 1.2), 1.5, 0.4);
}

/** Yellow ones. */
export function feathers(fx: Effects, at: THREE.Vector3, n = 12, colors = ['#ffd21f', '#ffd21f', '#ffd21f', '#fff0a0'], star = true): void {
  for (let i = 0; i < n; i++) fx.chip(at, a0.set(rnd(-2.6, 2.6), rnd(1.4, 5), rnd(-2.6, 2.6)), rnd(0.05, 0.09), 0.006, rnd(0.018, 0.03), colors[i % colors.length], rnd(1.2, 2));
  if (star) fx.star(at, 1.3, '#ffe27a', 0.35);
}
