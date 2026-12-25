import * as THREE from 'three';
import type { GadgetId } from '../types/game';
import type { Target } from './targets';

/** Something in the air. */
export interface Thrown {
  kind: GadgetId;
  who: Target;
  /** Where its middle is. */
  p: THREE.Vector3;
  v: THREE.Vector3;
  turn: THREE.Quaternion;
  axis: THREE.Vector3;
  spin: number;
  /** Seconds in the air, and since it first met something. */
  t: number;
  met: number;
  tail: THREE.Vector3;
  /** Who has already had it on the head. */
  hit: Target[];
}

/** What it has met: somebody, a wall or the floor. `n` points away from it. */
export interface Touch {
  n: THREE.Vector3;
  on: Target | null;
  floor: boolean;
}

export interface Threat {
  p: THREE.Vector3;
  r: number;
  left: number;
  from: Target;
}

/** What one kind of thing does once it has left the hand. One of each for every raid; `Gadgets` keeps them. */
export interface Antic {
  /** True when it flies no more. */
  touch(x: Thrown, hit: Touch): boolean;
  /** One step of its way. True when it is gone. */
  fly?(x: Thrown, dt: number): boolean;
  update(dt: number): void;
  threats?(): Threat[];
  /** The player's bullet has gone from here to there. */
  shot?(from: THREE.Vector3, to: THREE.Vector3): void;
  /** Leaves nothing behind, and nobody in the snow. */
  clear(): void;
}

/** Jumps off what it has met: `spring` is what it keeps of its speed into it, `slide` of that along it. Returns how hard it was. */
export function bounce(x: Thrown, n: THREE.Vector3, spring: number, slide: number): number {
  const k = -x.v.dot(n);
  if (k <= 0) return 0;
  x.v.addScaledVector(n, k).multiplyScalar(slide).addScaledVector(n, k * spring);
  return k;
}
