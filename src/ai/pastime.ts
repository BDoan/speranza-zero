import * as THREE from 'three';
import type { Around, Room } from '../entities/hobby';
import type { Effects } from '../fx/effects';
import { Film } from '../fx/sheet';
import { Tile } from '../fx/sprites';
import type { Arena } from './arena';
import { rnd } from './foe';
import type { Area } from './nav';

/**
 * Rivals have time for themselves between two walks, as long as they think that nobody is looking. Here is when, and where
 * there is room for it. What each of them does with it is in `src/entities/hobby`.
 */

/** Seconds until the first time, from then on between two, and how long it lasts. */
const FIRST = [4, 12] as const;
const AGAIN = [20, 42] as const;
const LONG = [28, 44] as const;
/** The time until then goes by so much faster while the player could watch them. */
const HURRY = 4;

/** The clock of a squad. The first of them looks after it for all. */
export class Leisure {
  private wait = rnd(...FIRST);
  private left = 0;
  private look = 0;
  private seen = false;
  /** Which time it is, so that nobody begins twice. */
  public round = 0;

  public get on(): boolean {
    return this.left > 0;
  }

  /** `seen`: whether the player could watch them. Is asked now and then. */
  public update(dt: number, seen: () => boolean): void {
    if (this.on) {
      this.left -= dt;
      if (this.left <= 0) this.end();
      return;
    }
    this.look -= dt;
    if (this.look <= 0) {
      this.look = 0.4;
      this.seen = seen();
    }
    this.wait -= this.seen ? dt * HURRY : dt;
    if (this.wait > 0) return;
    this.left = rnd(...LONG);
    this.round++;
  }

  /** Playtime is over. */
  public end(): void {
    this.left = 0;
    this.wait = rnd(...AGAIN);
  }
}

/** A place for it. */
export interface Nook {
  at: THREE.Vector3;
  yaw: number;
  /** The middle of the room they need there, and half its width. */
  mid: THREE.Vector3;
  r: number;
}

/** Nobody likes a ceiling right above their head: metres. */
const HEADROOM = 2.6;
/** How uneven the ground may be. */
const LEVEL = 0.09;
/** Not under the nose of the player. */
const AWAY = 7;
const TRIES = 6;

const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();

/** Looks a few times for a place near `from`. They turn their side to the player, who sees more of it that way, and is not seen so soon. */
export function nook(A: Arena, from: THREE.Vector3, [ahead, r]: Room, post: Area | null, taken: readonly Nook[]): Nook | null {
  const { solids, nav, player } = A;
  for (let i = 0; i < TRIES; i++) {
    const at = post ? nav.within(post, 0.7) : nav.somewhere(from, 0.5, 9, 0.7);
    if (at.distanceTo(from) > 14 || Math.abs(at.y - from.y) > 1.5) continue;
    const yaw = Math.atan2(player.pos.x - at.x, player.pos.z - at.z) + (Math.random() < 0.5 ? 1 : -1) * rnd(1.25, 1.85);
    const mid = v0.set(at.x + Math.sin(yaw) * ahead, solids.height(at.x, at.z, at.y), at.z + Math.cos(yaw) * ahead).clone();
    if (mid.distanceTo(player.pos) < AWAY + r || taken.some((n) => n.mid.distanceTo(mid) < n.r + r)) continue;
    if (!solids.free(mid.x, mid.z, r, mid.y, HEADROOM, 0.1) || solids.ray(mid.x, mid.y + 0.4, mid.z, 0, 1, 0, HEADROOM)) continue;
    if (!even(A, mid, r)) continue;
    return { at: at.setY(mid.y), yaw, mid, r };
  }
  return null;
}

function even({ solids }: Arena, mid: THREE.Vector3, r: number): boolean {
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4;
    const d = r * (i % 3 === 2 ? 0.5 : 1);
    if (Math.abs(solids.height(mid.x + Math.sin(a) * d, mid.z + Math.cos(a) * d, mid.y + 0.3) - mid.y) > LEVEL) return false;
  }
  return true;
}

/** A little cloud: things come out of it, or are gone when it is. */
export function poof(fx: Pick<Effects, 'put' | 'share'>, at: THREE.Vector3, size: number): void {
  const n = 4 + Math.round(8 * fx.share(at) * Math.min(1, size * 1.4));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rnd(-0.3, 0.3);
    const v = rnd(0.8, 2) * size;
    v0.set(at.x + Math.sin(a) * 0.4 * size, at.y + rnd(0.1, 1.5) * size, at.z + Math.cos(a) * 0.4 * size);
    fx.put(v0, v1.set(Math.sin(a) * v, rnd(0.1, 0.9), Math.cos(a) * v), { life: rnd(0.35, 0.75), size: rnd(0.7, 1.2) * size, grow: 1.1 * size, color: '#fff4e2', bright: 1.1, alpha: 0.75, film: Film.Puff, from: 0.06, drag: 3.4 });
  }
  if (size > 0.5) fx.put(v0.copy(at).setY(at.y + 0.8), null, { life: 0.22, size: 0.3, grow: 2.4 * size, color: '#fff0c8', bright: 1.4, light: 1, tile: Tile.Shock });
}

/** What a hobby can do in a raid. */
export const around = (A: Arena): Around => ({
  sound: (id, at, vol, rate) => A.sound.play(id, at, vol, rate),
  puff: (at, size) => poof(A.fx, at, size),
  floor: (at) => A.solids.height(at.x, at.z, at.y),
  eye: A.fx.eye
});
