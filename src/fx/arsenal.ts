import * as THREE from 'three';
import { Effects } from './effects';

/** What the unusual guns look like when they work. Everything here is drawn with the common sparks and lines. */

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

/**
 * A lightning from a to b, for one picture. It bows out to one side, trembles on the way and throws branches
 * that lead nowhere. The same `shape` always looks the same, so that the eye has time to see it.
 */
export function lightning(fx: Effects, a: THREE.Vector3, b: THREE.Vector3, power = 1, color = '#58a6ff', shape = 1): void {
  way.subVectors(b, a);
  const d = way.length();
  if (d < 0.05) return;
  way.multiplyScalar(1 / d);
  side.crossVectors(way, up.set(0, 1, 0));
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize();
  up.crossVectors(side, way);
  const roll = dice(shape * 7919 + 11);
  roll();
  const n = Math.max(3, Math.min(15, Math.round(d / 0.5)));
  // The bright one, and a thin one that has lost its way.
  for (let strand = 0; strand < 2; strand++) {
    const bow = Math.min(0.55, d * 0.06) * (1 + 0.3 * strand);
    const shiver = Math.min(0.17, 0.05 + d * 0.012) * (1 + 0.4 * strand);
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
      if (strand) fx.line(a0, b0, color, 0.05 * power, 2.6, 0.6, 0);
      else {
        fx.line(a0, b0, color, 0.24 * power, 1.7, 0.42, 0);
        fx.line(b0, a0, '#eaf7ff', 0.05 * power, 7, 1, 0);
        if (i < n && roll() > 0.55) {
          c0.copy(b0).addScaledVector(way, 0.3 + 0.2 * roll()).addScaledVector(side, 0.6 * u * roll()).addScaledVector(up, 0.5 * u * roll() + 0.05);
          fx.line(c0, b0, color, 0.07 * power, 3, 0.7, 0);
          b1.copy(c0).addScaledVector(way, 0.2).addScaledVector(side, 0.35 * roll()).addScaledVector(up, 0.35 * roll());
          fx.line(b1, c0, color, 0.04 * power, 2.4, 0.5, 0);
        }
      }
      a0.copy(b0);
    }
  }
  fx.glow(a, 0.34 * power, color, 2.4, 0);
}

/** Where a lightning strikes. */
export function strike(fx: Effects, at: THREE.Vector3, power = 1): void {
  fx.glow(at, 0.9 * power, '#6db8ff', 2.6, 0.12);
  fx.spark(at, Math.round(4 + 4 * power), '#a8dcff', 4);
}

/** A saw blade in the air: a white-hot rim, and the streak it leaves from `tail` to where it is. */
export function bladeLight(fx: Effects, tail: THREE.Vector3, at: THREE.Vector3, color: string, life = 0): void {
  fx.line(tail, at, color, 0.34, 1.9, 0.5, life);
  fx.line(a0.copy(tail).lerp(at, 0.35), at, '#fff0c8', 0.07, 7, 0.9, life);
  if (life) return;
  // A ring starts with a fifth of its size, and this one has no time to grow.
  fx.ring(at, 2.7, color, 0, 3);
  fx.glow(at, 0.95, color, 1.1, 0);
  if (Math.random() < 0.6) fx.spark(at, 1, '#ffc56a', 2.4);
}

/** A canister in the air. */
export function canisterLight(fx: Effects, tail: THREE.Vector3, at: THREE.Vector3, color: string): void {
  fx.line(tail, at, color, 0.2, 2.4, 0.5, 0);
  fx.glow(at, 0.5, color, 2.2, 0);
  if (Math.random() < 0.7) fx.smoke(at, 0.24, 0.95, 0.3);
}

/** A canister bursts: a wave as wide as it reaches, and petals of fire in its own colour. */
export function cloudburst(fx: Effects, at: THREE.Vector3, r: number, color: string): void {
  fx.ring(at, r * 1.1, color, 0.36, 2.6);
  fx.star(at, r * 0.85, color, 0.24);
  fx.spark(at, 34, color, 11);
  for (let i = 0; i < 13; i++) {
    const w = (i / 13) * 6.283 + rnd(-0.2, 0.2);
    a0.set(Math.sin(w) * r * 1.9, rnd(1.5, 5.5), Math.cos(w) * r * 1.9);
    fx.flame(at, a0, rnd(0.6, 1.1));
  }
}

/** The Bellringer: a wave of sound that can be seen. `level` 1 to 3. */
export function toll(fx: Effects, at: THREE.Vector3, level: number): void {
  const big = level >= 3;
  fx.ring(at, big ? 5.6 : 0.9 + 0.5 * level, big ? '#ffe2a0' : '#ffcf7a', big ? 0.55 : 0.3, big ? 3 : 2.2);
  if (big) fx.ring(at, 3.2, '#fff3d0', 0.4, 2.4);
  fx.star(at, big ? 2.6 : 0.7 + 0.35 * level, '#ffe9b8', big ? 0.32 : 0.2);
  fx.spark(at, big ? 16 : 5, '#ffd98a', big ? 8 : 4);
  if (big) fx.blink(at, '#ffd98a', 5, 0.16);
}

/** A saw blade meets a wall. */
export function screech(fx: Effects, at: THREE.Vector3, n: THREE.Vector3, along: THREE.Vector3): void {
  fx.spark(at, 12, '#ffc56a', 7);
  a0.copy(at).addScaledVector(n, 0.05);
  fx.glow(a0, 0.8, '#ffb050', 2.4, 0.1);
  fx.muzzle(a0, along, 0.5, true);
}

/** Dots along the way a canister would take, and a ring where it would burst. */
export function lob(fx: Effects, from: THREE.Vector3, v: THREE.Vector3, drop: number, time: number, radius: number, color: string, ground: (x: number, z: number, y: number) => number): void {
  const n = 15;
  for (let i = 1; i <= n; i++) {
    const t = (time * i) / n;
    a0.set(from.x + v.x * t, from.y + v.y * t - 0.5 * drop * t * t, from.z + v.z * t);
    fx.glow(a0, 0.07 + 0.09 * (i / n), color, 2.6, 0);
  }
  const m = 22;
  for (let i = 0; i < m; i++) {
    const w = (i / m) * 6.283;
    b0.set(a0.x + Math.sin(w) * radius, 0, a0.z + Math.cos(w) * radius);
    b0.y = ground(b0.x, b0.z, a0.y + 0.6) + 0.06;
    if (Math.abs(b0.y - a0.y) < 2.2) fx.glow(b0, 0.17, color, 1.9, 0);
  }
}

/** Fire, smoke and torn paper from two barrels at once. */
export function thunderclap(fx: Effects, at: THREE.Vector3, dir: THREE.Vector3): void {
  fx.muzzle(at, dir, 1.9, false, 2.3);
  for (let i = 0; i < 5; i++) {
    a0.copy(dir).multiplyScalar(rnd(2.5, 6));
    fx.flame(at, a0, rnd(0.3, 0.55));
  }
  for (let i = 0; i < 3; i++) {
    a0.copy(at).addScaledVector(dir, 0.3 + 0.35 * i);
    fx.smoke(a0, 0.5 + 0.2 * i, 0.75, 0.26);
  }
}

/** Hot barrels smoke when they come to rest. */
export function steam(fx: Effects, at: THREE.Vector3): void {
  fx.smoke(at, 0.22, 0.85, 0.2);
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
export function feathers(fx: Effects, at: THREE.Vector3): void {
  for (let i = 0; i < 12; i++) fx.chip(at, a0.set(rnd(-2.6, 2.6), rnd(1.4, 5), rnd(-2.6, 2.6)), rnd(0.05, 0.09), 0.006, rnd(0.018, 0.03), i % 4 ? '#ffd21f' : '#fff0a0', rnd(1.2, 2));
  fx.star(at, 1.3, '#ffe27a', 0.35);
}
