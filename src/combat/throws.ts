import * as THREE from 'three';
import type { Solids } from '../world/solids';

/** Ways through the air for things that are thrown: canisters, peels, ducks. */

/** How fast thrown things fall: a little heavier than real, so that they land where the thumb expects them. */
export const DROP = 13;
/** A high throw leaves at this angle. */
const STEEP = Math.PI / 3;

/** The flat throw from a to b at this speed. Returns its seconds, or 0 when b is too far away. */
export function flat(a: THREE.Vector3, b: THREE.Vector3, speed: number, out: THREE.Vector3): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const x = Math.max(0.05, Math.hypot(dx, dz));
  const s = speed * speed;
  const root = s * s - DROP * (DROP * x * x + 2 * (b.y - a.y) * s);
  if (root < 0) return 0;
  const tan = (s - Math.sqrt(root)) / (DROP * x);
  const along = speed / Math.sqrt(1 + tan * tan);
  out.set((dx / x) * along, along * tan, (dz / x) * along);
  return x / along;
}

/** The high throw from a to b: always as steep, as fast as it has to be. */
export function high(a: THREE.Vector3, b: THREE.Vector3, most: number, out: THREE.Vector3): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const x = Math.max(0.5, Math.hypot(dx, dz));
  const drop = x * Math.tan(STEEP) - (b.y - a.y);
  if (drop <= 0.1) return 0;
  const cos = Math.cos(STEEP);
  const speed = Math.sqrt((DROP * x * x) / (2 * cos * cos * drop));
  if (speed > most) return 0;
  const along = speed * cos;
  out.set((dx / x) * along, speed * Math.sin(STEEP), (dz / x) * along);
  return x / along;
}

/** The throw from a to b that takes so many seconds. */
export function timed(a: THREE.Vector3, b: THREE.Vector3, seconds: number, out: THREE.Vector3): number {
  out.subVectors(b, a).divideScalar(seconds);
  out.y += 0.5 * DROP * seconds;
  return seconds;
}

/** True when nothing is in the way of a throw until just before its end. */
export function open(S: Solids, a: THREE.Vector3, go: THREE.Vector3, time: number): boolean {
  const n = 9;
  const end = Math.max(0, time - 0.5 / go.length());
  let x = a.x;
  let y = a.y;
  let z = a.z;
  for (let i = 1; i <= n; i++) {
    const t = (end * i) / n;
    const nx = a.x + go.x * t;
    const ny = a.y + go.y * t - 0.5 * DROP * t * t;
    const nz = a.z + go.z * t;
    if (!S.clear(x, y, z, nx, ny, nz)) return false;
    x = nx;
    y = ny;
    z = nz;
  }
  return true;
}

/** Seconds until something thrown like this meets a wall or the ground. */
export function flight(S: Solids, a: THREE.Vector3, go: THREE.Vector3): number {
  let x = a.x;
  let y = a.y;
  let z = a.z;
  for (let t = 0.09; t < 6; t += 0.09) {
    const nx = a.x + go.x * t;
    const ny = a.y + go.y * t - 0.5 * DROP * t * t;
    const nz = a.z + go.z * t;
    const d = Math.hypot(nx - x, ny - y, nz - z);
    const h = S.ray(x, y, z, (nx - x) / d, (ny - y) / d, (nz - z) / d, d);
    if (h) return t - 0.09 + (0.09 * h.dist) / d;
    x = nx;
    y = ny;
    z = nz;
  }
  return 6;
}
