import * as THREE from 'three';
import { Shape } from '../entities/robots';

/** 'works': a machine that still minds its own business. */
export type Team = 'player' | 'wardens' | 'hostile' | 'neutral' | 'works';

/** Does `a` fight `b`? Wardens fight everyone; hostile lifters fight everyone but each other. Who works fights nobody, and nobody minds him: only the player's shots do not care. */
export function enemies(a: Team, b: Team): boolean {
  if (a === b || a === 'works') return false;
  if (b === 'works') return a === 'player';
  if (a === 'wardens' || b === 'wardens') return true;
  if (a === 'hostile' || b === 'hostile') return true;
  return false;
}

export interface Damage {
  amount: number;
  /** Which way it flew, length 1. */
  dir: THREE.Vector3;
  point: THREE.Vector3;
  zone: string;
  from: Target | null;
  kind: 'bullet' | 'blast' | 'fire' | 'melee' | 'shock';
  /** Out of the player's gun itself, and not something that comes of it. */
  gun?: true;
  /** Against plates, energy shields and machine armor. */
  pen: number;
  shield: number;
  armor: number;
}

export interface HitResult {
  dealt: number;
  /** What the shot sounded and looked like: flesh, plate, shield, weak spot. */
  feel: 'flesh' | 'plate' | 'shield' | 'weak' | 'metal' | 'none';
  killed: boolean;
  broke?: string;
}

/** Anything that can be shot at. */
export interface Target {
  readonly id: number;
  readonly team: Team;
  readonly name: string;
  alive: boolean;
  /** Feet, or the middle of a flying machine. */
  readonly pos: THREE.Vector3;
  readonly vel: THREE.Vector3;
  /** Everything of it lies within this distance of center(). */
  readonly reach: number;
  /** Machines take it for one of theirs. */
  readonly masked?: boolean;
  /** Has only just arrived: nobody has noticed yet. */
  readonly unnoticed?: boolean;
  center(out: THREE.Vector3): THREE.Vector3;
  /** Where to aim: chest, or a weak spot that is in view. */
  aimAt(out: THREE.Vector3): THREE.Vector3;
  shapes(): Shape[];
  hurt(d: Damage): HitResult;
}

const d1 = new THREE.Vector3();
const d2 = new THREE.Vector3();
const r0 = new THREE.Vector3();

/** Distance along a ray (length-1 direction) to a thick line, or -1. */
export function rayShape(o: THREE.Vector3, d: THREE.Vector3, s: Shape, max: number, fat = 0): number {
  const r = s.r + fat;
  if (s.r <= 0) return -1;
  // Closest approach of the ray and the part's middle line.
  d2.subVectors(s.b, s.a);
  r0.subVectors(o, s.a);
  const e = d2.lengthSq();
  const f = d2.dot(r0);
  const c = d.dot(r0);
  let t = 0;
  let u = 0;
  if (e < 1e-8) {
    t = Math.max(0, -c);
  } else {
    const b = d.dot(d2);
    const den = e - b * b;
    t = den > 1e-8 ? Math.max(0, (b * f - c * e) / den) : 0;
    u = (b * t + f) / e;
    if (u < 0) {
      u = 0;
      t = Math.max(0, -c);
    } else if (u > 1) {
      u = 1;
      t = Math.max(0, b - c);
    }
  }
  d1.copy(o).addScaledVector(d, t).sub(s.a).addScaledVector(d2, -u);
  const q = d1.lengthSq();
  if (q > r * r) return -1;
  const at = Math.max(0, t - Math.sqrt(r * r - q));
  return at <= max ? at : -1;
}

/** How far off a ray passes a sphere, as an angle; 0 when it goes through. */
export function missAngle(o: THREE.Vector3, d: THREE.Vector3, p: THREE.Vector3, r: number): number {
  d1.subVectors(p, o);
  const dist = d1.length();
  if (dist < 0.01) return 0;
  const a = Math.acos(THREE.MathUtils.clamp(d1.dot(d) / dist, -1, 1));
  return Math.max(0, a - Math.asin(Math.min(1, r / dist)));
}

const c0 = new THREE.Vector3();

export interface Struck {
  target: Target;
  zone: string;
  dist: number;
}

/** First target along a ray. */
export function firstTarget(list: Iterable<Target>, o: THREE.Vector3, d: THREE.Vector3, max: number, skip: (t: Target) => boolean, fat = 0): Struck | null {
  let best: Struck | null = null;
  let far = max;
  for (const t of list) {
    if (!t.alive || skip(t)) continue;
    t.center(c0).sub(o);
    const along = c0.dot(d);
    if (along < -t.reach || along - t.reach > far) continue;
    if (c0.lengthSq() - along * along > (t.reach + fat) * (t.reach + fat)) continue;
    for (const s of t.shapes()) {
      const at = rayShape(o, d, s, far, fat);
      if (at >= 0 && at < far) {
        far = at;
        best = { target: t, zone: s.zone, dist: at };
      }
    }
  }
  return best;
}
