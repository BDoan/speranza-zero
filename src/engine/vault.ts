import * as THREE from 'three';
import type { Nav } from '../ai/nav';
import type { Solids } from '../world/solids';

/** A way over something low. */
export interface Vault {
  from: THREE.Vector3;
  to: THREE.Vector3;
  /** Metres the feet are lifted on the way. */
  lift: number;
  secs: number;
}

/** Heights at which a body may pass, in metres above the feet. */
const LIFTS = [0.5, 0.7, 0.9, 1.1, 1.3];
/** Nobody jumps farther than this. */
const FAR = 2.5;
/** What is lower than this at the other side is a drop: the body falls the rest of the way. */
const DOWN = 1.3;

const q = new THREE.Vector3();

/**
 * Looks for a way over what is right ahead of `p`, in the direction (dx, dz): a low wall, a fence, a sofa, or up onto a ledge.
 * `drop`: how many metres down it may end. Null when nothing is in the way, when it is too high, and when there is
 * no place behind it from which one could walk on.
 */
export function findVault(s: Solids, nav: Nav, p: THREE.Vector3, dx: number, dz: number, drop: number): Vault | null {
  if (s.free(p.x + dx * 0.4, p.z + dz * 0.4, 0.32, p.y)) return null;
  for (const lift of LIFTS) {
    const y = p.y + lift;
    for (let d = 0.15; d <= FAR; d += 0.15) {
      const x = p.x + dx * d;
      const z = p.z + dz * d;
      // Over it with the legs drawn in.
      if (!s.free(x, z, 0.28, y, 1.05, 0.02)) break;
      if (d < 0.6) continue;
      const floor = s.height(x, z, y - 0.5);
      if (floor > y || p.y - floor > drop || !s.free(x, z, 0.34, floor) || !nav.leads(q.set(x, floor, z))) continue;
      const to = new THREE.Vector3(x, p.y - floor > DOWN ? p.y : floor, z);
      return { from: p.clone(), to, lift: Math.max(lift, floor - p.y), secs: Math.min(0.6, 0.3 + 0.1 * d + 0.1 * lift) };
    }
  }
  return null;
}

/** Where the feet are at this share of the way, 0 to 1. */
export function onVault(v: Vault, t: number, out: THREE.Vector3): void {
  const up = THREE.MathUtils.smoothstep(t, 0, 0.36);
  const down = THREE.MathUtils.smoothstep(t, 0.6, 1);
  out.lerpVectors(v.from, v.to, t);
  out.y = v.from.y + v.lift * up * (1 - down) + (v.to.y - v.from.y) * down;
}
