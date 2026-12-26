import type * as THREE from 'three';
import type { Cut } from '../fx/comic';
import type { Gauge } from './arsenal';
import type { Knacks } from './knacks';
import type { Damage, Target } from './targets';

/** What one pull of the trigger has done to one enemy, all pellets together. */
export interface Strike {
  t: Target;
  /** Where the first of them met, and which way it flew. */
  point: THREE.Vector3;
  dir: THREE.Vector3;
  zone: string;
  /** How much was meant for them, and how much they took. */
  amount: number;
  dealt: number;
  /** A head, or another weak spot. */
  weak: boolean;
  killed: boolean;
}

/**
 * What only one gun in the valley can do: the trick of a gun that belongs to somebody. Some kinds of rounds have one as well. In the player's hands only. It is made
 * when the gun first comes into them, and lives as long as the raid, so that it remembers things while another gun is out.
 */
export interface Knack {
  /** What it may have to say, to be written down in time. */
  readonly cuts?: Cut[];
  /** What the ring round the aim shows, if the gun has nothing of its own to show there. */
  readonly gauge?: Gauge | null;
  /** 0..1 for the sign beside the life bar: how far it is. At 1 it does all it can. */
  readonly sign?: number | null;
  /** A shot is about to hurt somebody: now is the time to change its mind. */
  aim?(d: Damage, t: Target): void;
  hit?(s: Strike): void;
  /** Everything of one shot has left the gun, and its hits have been told. `met`: somebody. `end`: where it has ended. */
  fired?(met: boolean, end: THREE.Vector3): void;
  /** A bullet has met a wall there, flying along `dir`. Comes before `fired`. */
  wall?(at: THREE.Vector3, dir: THREE.Vector3, normal: THREE.Vector3): void;
  /** The player has beaten somebody while this gun was in the hands. Comes before `hit`. */
  killed?(t: Target): void;
  /** True when this shot costs nothing. */
  free?(): boolean;
  /** So many rounds have gone in. */
  loaded?(n: number): void;
  /** Every picture. `held`: the gun is in the hands. */
  update?(dt: number, held: boolean): void;
  /** The gun goes on the back. */
  rest?(): void;
  /** The raid is over. */
  dispose?(): void;
}

export type Make = (K: Knacks) => Knack;
