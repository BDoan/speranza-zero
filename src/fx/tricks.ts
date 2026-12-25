import * as THREE from 'three';
import type { Effects } from './effects';
import { Film } from './sheet';
import { Tile } from './sprites';

/** What the wilder tricks of somebody's own gun look like: wool, packing, water, a chord, somebody who turns pink. */

const a0 = new THREE.Vector3();
const b0 = new THREE.Vector3();
const c0 = new THREE.Vector3();
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const pick = <X>(a: readonly X[]): X => a[Math.floor(Math.random() * a.length)];

// ---------------------------------------------------------------- things that arrive

const CARTON = ['#c79a62', '#b98850', '#d9b27c', '#a87842'];
const PEANUTS = ['#ffffff', '#ffd9e6', '#d6f5e4', '#fff3c4'];

/** A parcel has met the floor: cardboard, tape, and far too much packing. */
export function unpacked(fx: Effects, at: THREE.Vector3): void {
  const share = fx.share(at);
  fx.star(a0.copy(at).setY(at.y + 0.3), 1.5, '#ffe3a8', 0.22);
  for (let i = Math.round(13 * share) + 3; i > 0; i--) fx.chip(a0.copy(at).setY(at.y + 0.2), b0.set(rnd(-5, 5), rnd(2, 6.5), rnd(-5, 5)), rnd(0.1, 0.28), 0.012, rnd(0.08, 0.22), pick(CARTON), rnd(1.8, 3.2));
  for (let i = Math.round(34 * share) + 6; i > 0; i--) {
    b0.set(rnd(-1, 1), rnd(0.5, 1.6), rnd(-1, 1)).normalize().multiplyScalar(rnd(2, 6.5));
    fx.chip(a0.set(at.x + rnd(-0.2, 0.2), at.y + 0.25, at.z + rnd(-0.2, 0.2)), b0, rnd(0.045, 0.075), rnd(0.035, 0.05), rnd(0.035, 0.05), pick(PEANUTS), rnd(2, 4));
  }
  for (let i = 0; i < 7; i++) {
    const w = (i / 7) * 6.283;
    fx.put(a0.set(at.x, at.y + 0.2, at.z), b0.set(Math.cos(w) * 3.6, rnd(0.3, 1), Math.sin(w) * 3.6), { life: rnd(0.5, 0.9), size: rnd(0.7, 1.1), grow: 0.8, color: '#d8c3a0', alpha: 0.5, film: Film.Puff, from: 0.08, drag: 4 });
  }
}

/** On its way down: lines of wind above it. */
export function falling(fx: Effects, at: THREE.Vector3): void {
  for (let i = 0; i < 2; i++) {
    a0.set(at.x + rnd(-0.35, 0.35), at.y + rnd(0.4, 1.4), at.z + rnd(-0.35, 0.35));
    fx.line(a0, b0.copy(a0).setY(a0.y + rnd(0.6, 1.6)), '#ffffff', 0.03, 0.8, 0.35, 0.08);
  }
}

/** Leaves, twigs, and somebody who was never there. */
export function leaves(fx: Effects, at: THREE.Vector3, n: number): void {
  for (let i = 0; i < n; i++) fx.chip(a0.set(at.x + rnd(-0.5, 0.5), at.y + rnd(0.2, 1.4), at.z + rnd(-0.5, 0.5)), b0.set(rnd(-2.6, 2.6), rnd(1, 4.4), rnd(-2.6, 2.6)), rnd(0.05, 0.11), 0.008, rnd(0.03, 0.06), pick(['#4d8a2c', '#6fb03a', '#3a6b24', '#a7c04a', '#b98850']), rnd(1.4, 2.6));
}

/** Gone in a puff, or there in a puff. */
export function puff(fx: Effects, at: THREE.Vector3, size: number, color = '#f4f0ff'): void {
  for (let i = 0; i < 5; i++) fx.put(a0.set(at.x + rnd(-0.12, 0.12), at.y + rnd(0.05, 0.4) * size, at.z + rnd(-0.12, 0.12)), b0.set(rnd(-0.8, 0.8), rnd(0.2, 1), rnd(-0.8, 0.8)), { life: rnd(0.3, 0.6), size: rnd(0.35, 0.6) * size, grow: 0.5 * size, color, alpha: 0.7, film: Film.Puff, from: 0.06, drag: 3 });
  fx.star(a0.copy(at).setY(at.y + 0.25 * size), 0.6 * size, '#fff2c0', 0.18);
}

/** Somebody has found the puddle. */
export function splash(fx: Effects, at: THREE.Vector3, size = 1): void {
  const n = Math.round(16 * fx.share(at) * size) + 4;
  for (let i = 0; i < n; i++) {
    const w = rnd(0, 6.283);
    const v = rnd(1.2, 3.6) * size;
    fx.put(a0.set(at.x + Math.cos(w) * 0.25, at.y + 0.05, at.z + Math.sin(w) * 0.25), b0.set(Math.cos(w) * v, rnd(2, 5) * size, Math.sin(w) * v), { life: rnd(0.35, 0.65), size: rnd(0.045, 0.09), color: '#cfeeff', bright: 1.5, light: 0.8, tile: Tile.Streak, streak: 0.05, gravity: 12, drag: 0.4, floor: at.y });
  }
  for (let i = 0; i < 2; i++) fx.put(a0.copy(at).setY(at.y + 0.04), null, { life: 0.5 + 0.2 * i, wait: i * 0.1, size: 0.3, grow: 1.9 * size, color: '#dff4ff', bright: 0.9, light: 1, tile: Tile.Shock, flat: true });
}

// ---------------------------------------------------------------- wool

const WOOL = ['#d8222e', '#f04a3a'];
const loops = 3;

/** One stretch of it, solid and lit by the sun. For one picture. */
function strand(fx: Effects, a: THREE.Vector3, b: THREE.Vector3, color: string, thick: number): void {
  c0.subVectors(b, a);
  const long = c0.length();
  if (long < 1e-3) return;
  fx.put(b0.copy(a).add(b).multiplyScalar(0.5), c0.multiplyScalar(1e-3 / long), { life: 0, size: thick, color, bright: 1.25, light: 0.25, alpha: 1, tile: Tile.Arc, stretch: (long * 1.12) / thick });
}

const last = new THREE.Vector3();
const next = new THREE.Vector3();

/** Red wool from one to the other. It hangs through as long as they stand close together. `tug` 0..1: somebody has just pulled. */
export function wool(fx: Effects, a: THREE.Vector3, b: THREE.Vector3, long: number, tug: number, time: number): void {
  const far = a.distanceTo(b);
  const sag = Math.sqrt(Math.max(0, long * long - far * far)) * 0.42 * (1 - tug);
  const N = 12;
  last.copy(a);
  for (let i = 1; i <= N; i++) {
    const k = i / N;
    next.lerpVectors(a, b, k);
    next.y += -4 * sag * k * (1 - k) + tug * 0.09 * Math.sin(k * 21 + time * 60);
    strand(fx, last, next, WOOL[i % 2], 0.055);
    last.copy(next);
  }
}

/** Three times round somebody's middle. */
export function wound(fx: Effects, at: THREE.Vector3, r: number, time: number): void {
  const N = 9;
  for (let l = 0; l < loops; l++) {
    const y = at.y + (l - 1) * r * 0.42;
    for (let i = 0; i <= N; i++) {
      const w = (i / N) * 6.283 + l;
      next.set(at.x + Math.cos(w) * r, y + 0.09 * r * Math.sin(w * 2 + l * 2 + time), at.z + Math.sin(w) * r);
      if (i) strand(fx, last, next, WOOL[(i + l) % 2], 0.05);
      last.copy(next);
    }
  }
}

// ---------------------------------------------------------------- music

const CHORD = ['#59e0ff', '#b06bff', '#ff3d6e'];

/** A chord goes through somebody: rings along its way, one for each string. `n` 0..2; the third is murder. */
export function chord(fx: Effects, at: THREE.Vector3, dir: THREE.Vector3, n: number): void {
  const color = CHORD[n];
  const big = 1 + 0.75 * n;
  fx.star(at, 1.3 * big, color, 0.24);
  for (let i = 0; i <= n + 1; i++) {
    a0.copy(at).addScaledVector(dir, i * 0.7);
    fx.put(a0, b0.copy(dir).multiplyScalar(5), { life: 0.4, wait: i * 0.05, size: 0.4, grow: 2.3 * big, color, bright: 2.4, light: 1, tile: Tile.Shock, drag: 2 });
  }
  fx.wave(at, 2.5 * big, 0.45 + 0.25 * n, 0.35);
  fx.blink(at, color, 6 + 4 * n, 0.3);
  if (n < 2) return;
  fx.ring(at, 4, color, 0.45, 2.6);
  fx.ring(at, 2.6, '#ffffff', 0.3, 2);
  for (let i = 0; i < 18; i++) {
    const w = (i / 18) * 6.283;
    fx.put(at, b0.set(Math.cos(w) * 9, rnd(-0.6, 1.6), Math.sin(w) * 9), { life: rnd(0.35, 0.6), size: 0.09, color: i % 2 ? color : '#ffe27a', bright: 5, light: 1, tile: Tile.Streak, streak: 0.09, drag: 2.4 });
  }
  fx.shake += 0.35;
}

/** The bass: the floor jumps, and so does the light. */
export function bass(fx: Effects, at: THREE.Vector3, r: number): void {
  a0.copy(at).setY(fx.floor(at) + 0.08);
  for (let i = 0; i < 4; i++) fx.put(a0, null, { life: 0.55, wait: i * 0.09, size: 0.5, grow: r * 2.2, color: ['#ff4fd0', '#5a6bff', '#28e0ff', '#ffe24a'][i], bright: 2.6 - 0.4 * i, light: 1, tile: Tile.Shock, flat: true });
  fx.wave(a0, r * 1.7, 1, 0.5);
  fx.blink(at, '#c86bff', 14, 0.5);
  fx.dust(at, 1.6, 9);
  fx.shake += 0.4;
}

// ---------------------------------------------------------------- bodies

/** Pink powder, and what falls out of a make-up bag. */
export function powdered(fx: Effects, at: THREE.Vector3, k: number): void {
  const n = 2 + Math.round(4 * k);
  for (let i = 0; i < n; i++) fx.put(a0.set(at.x + rnd(-0.25, 0.25), at.y + rnd(-0.3, 0.4), at.z + rnd(-0.25, 0.25)), b0.set(rnd(-0.9, 0.9), rnd(0, 1.1), rnd(-0.9, 0.9)), { life: rnd(0.4, 0.8), size: rnd(0.3, 0.6), grow: 0.5, color: pick(['#ff9fd0', '#ffc4e2', '#ff7fbd']), bright: 1.2, alpha: 0.55, film: Film.Puff, from: 0.08, drag: 3 });
  for (let i = 0; i < 2; i++) fx.put(at, b0.set(rnd(-1.6, 1.6), rnd(0.6, 2.4), rnd(-1.6, 1.6)), { life: rnd(0.4, 0.8), size: rnd(0.08, 0.17), color: pick(['#fff0f8', '#ff8ad0', '#ffe27a']), bright: 4, light: 1, tile: Tile.Star, spin: rnd(-5, 5), drag: 1.6 });
}

/** It is suddenly very cold about them. `k` 0..1. */
export function chilled(fx: Effects, at: THREE.Vector3, k: number): void {
  for (let i = 0; i < 3 + 5 * k; i++) fx.put(a0.set(at.x + rnd(-0.35, 0.35), at.y + rnd(-0.5, 0.6), at.z + rnd(-0.35, 0.35)), b0.set(rnd(-0.8, 0.8), rnd(-0.4, 0.6), rnd(-0.8, 0.8)), { life: rnd(0.5, 1), size: rnd(0.05, 0.12), color: pick(['#ffffff', '#d8f0ff', '#a8dcff']), bright: 2.2, light: 0.8, tile: i % 3 ? Tile.Dot : Tile.Star, drag: 1.5, gravity: 1.4, spin: rnd(-3, 3) });
  fx.put(at, b0.set(0, 0.3, 0), { life: 0.6, size: 0.7, grow: 0.8, color: '#e6f5ff', bright: 1.1, alpha: 0.4 + 0.2 * k, film: Film.Puff, from: 0.08, drag: 2 });
}

/** They lose a size: rings that run together. */
export function shrunk(fx: Effects, at: THREE.Vector3, wide: number): void {
  for (let i = 0; i < 3; i++) fx.put(at, null, { life: 0.3, wait: i * 0.06, size: wide * 2.6, grow: -wide * 2.3, color: ['#8cff5a', '#d8ff8a', '#5affc8'][i], bright: 2, light: 1, tile: Tile.Shock });
  for (let i = 0; i < 7; i++) {
    const w = (i / 7) * 6.283 + rnd(-0.2, 0.2);
    a0.set(at.x + Math.cos(w) * wide * 1.3, at.y + rnd(-0.6, 0.7), at.z + Math.sin(w) * wide * 1.3);
    fx.put(a0, b0.subVectors(at, a0).multiplyScalar(3.4), { life: 0.28, size: 0.05, color: '#c8ff9a', bright: 3.4, light: 1, tile: Tile.Streak, streak: 0.09 });
  }
}

/** Air comes out of a big head, all of it at once. `dir`: the way it goes. */
export function deflated(fx: Effects, at: THREE.Vector3, dir: THREE.Vector3): void {
  for (let i = 0; i < 3; i++) fx.put(at, b0.copy(dir).multiplyScalar(-rnd(3, 6)).add(a0.set(rnd(-0.8, 0.8), rnd(-0.4, 0.8), rnd(-0.8, 0.8))), { life: rnd(0.25, 0.5), size: rnd(0.16, 0.3), grow: 0.7, color: '#ffffff', alpha: 0.5, film: Film.Puff, from: 0.06, drag: 3 });
}
