import * as THREE from 'three';
import { BLOCKS_FEET, BLOCKS_SHOTS, Solids } from '../world/solids';

const X0 = -72;
const Z0 = -60;
const W = 144;
const H = 132;
const DIRS = 16;
/** The eight neighbours of a square: four beside it, then four across the corners. */
const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DZ = [0, 0, 1, -1, 1, -1, 1, -1];
/** Bit of the neighbour at (dx, dz), looked up by (dz + 1) * 3 + dx + 1. */
const LINK = [7, 3, 5, 1, 8, 0, 6, 2, 4].map((d) => (d < 8 ? 1 << d : 255));

interface Cover {
  /** One bit per direction: something chest-high, or taller than a person, stands there. */
  low: number;
  high: number;
}

/**
 * Where feet can go: one square per metre, with the distance to the nearest wall. Finds ways round
 * things, and places to hide behind.
 */
export class Nav {
  private room = new Float32Array(W * H);
  private high = new Float32Array(W * H);
  private covers = new Map<number, Cover>();
  private g = new Float32Array(W * H);
  private from = new Int32Array(W * H);
  private stamp = new Uint32Array(W * H);
  private done = new Uint32Array(W * H);
  private run = 0;
  private heap: number[] = [];
  private key = new Float32Array(W * H);
  /** One bit for each of the eight neighbours that can really be walked to: thin walls fall between squares. */
  private links = new Uint8Array(W * H);

  constructor(private solids: Solids) {
    this.build();
  }

  private build(): void {
    const s = this.solids;
    const far = 6;
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const k = j * W + i;
        const x = X0 + i + 0.5;
        const z = Z0 + j + 0.5;
        this.high[k] = s.height(x, z);
        this.room[k] = s.free(x, z, 0.38) ? far : 0;
      }
    }
    // Steep steps count as walls.
    for (let j = 1; j < H - 1; j++) {
      for (let i = 1; i < W - 1; i++) {
        const k = j * W + i;
        if (!this.room[k]) continue;
        const h = this.high[k];
        let lone = true;
        for (const d of [1, -1, W, -W]) if (Math.abs(this.high[k + d] - h) < 0.6 && this.room[k + d]) lone = false;
        if (lone) this.room[k] = 0;
      }
    }
    // Can a body walk from square to square?
    const body = 0.36;
    for (let j = 1; j < H - 1; j++) {
      for (let i = 1; i < W - 1; i++) {
        const k = j * W + i;
        if (!this.room[k]) continue;
        const x = X0 + i + 0.5;
        const z = Z0 + j + 0.5;
        const wideOpen = s.free(x, z, 1.75);
        for (let d = 0; d < 8; d++) {
          const o = k + DX[d] + DZ[d] * W;
          if (!this.room[o]) continue;
          let ok = Math.abs(this.high[o] - this.high[k]) < (d > 3 ? 0.95 : 0.7);
          if (ok && !wideOpen) {
            let y = this.high[k];
            for (let n = 1; ok && n <= 4; n++) {
              const px = x + (DX[d] * n) / 4;
              const pz = z + (DZ[d] * n) / 4;
              ok = s.free(px, pz, body, y);
              const h = s.height(px, pz);
              if (h > y + 0.42) ok = false;
              y = h;
            }
          }
          if (ok) this.links[k] |= 1 << d;
        }
      }
    }
    for (let j = 1; j < H - 1; j++) {
      for (let i = 1; i < W - 1; i++) {
        const k = j * W + i;
        // Beside a thin wall there is room for a person, not for a big machine.
        if (this.room[k]) for (let d = 0; d < 4; d++) if (!(this.links[k] & (1 << d)) && this.room[k + DX[d] + DZ[d] * W]) this.room[k] = Math.min(this.room[k], 0.75);
      }
    }
    // Places nobody can walk to are no places at all.
    const seen = new Uint8Array(W * H);
    const todo = [this.index(0, 50)];
    seen[todo[0]] = 1;
    while (todo.length) {
      const k = todo.pop()!;
      for (let d = 0; d < 8; d++) {
        const o = k + DX[d] + DZ[d] * W;
        if (!(this.links[k] & (1 << d)) || seen[o]) continue;
        seen[o] = 1;
        todo.push(o);
      }
    }
    for (let k = 0; k < W * H; k++) if (!seen[k]) this.room[k] = 0;
    // Distance to the nearest wall, in two sweeps.
    const r = this.room;
    const q = Math.SQRT2;
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const k = j * W + i;
        if (i === 0 || j === 0 || i === W - 1 || j === H - 1) {
          r[k] = 0;
          continue;
        }
        r[k] = Math.min(r[k], r[k - 1] + 1, r[k - W] + 1, r[k - W - 1] + q, r[k - W + 1] + q);
      }
    }
    for (let j = H - 2; j > 0; j--) {
      for (let i = W - 2; i > 0; i--) {
        const k = j * W + i;
        r[k] = Math.min(r[k], r[k + 1] + 1, r[k + W] + 1, r[k + W + 1] + q, r[k + W - 1] + q);
      }
    }
  }

  private index(x: number, z: number): number {
    const i = Math.max(0, Math.min(W - 1, Math.floor(x - X0)));
    const j = Math.max(0, Math.min(H - 1, Math.floor(z - Z0)));
    return j * W + i;
  }

  private place(k: number, out: THREE.Vector3): THREE.Vector3 {
    return out.set(X0 + (k % W) + 0.5, this.high[k], Z0 + Math.floor(k / W) + 0.5);
  }

  /** Room around a place, in metres; 0 inside walls. */
  public space(x: number, z: number): number {
    return this.room[this.index(x, z)];
  }

  /** The nearest square with enough room. */
  public nearest(x: number, z: number, wide = 0.7): number {
    const k = this.index(x, z);
    if (this.room[k] >= wide) return k;
    const ci = k % W;
    const cj = Math.floor(k / W);
    for (let r = 1; r < 14; r++) {
      let best = -1;
      let near = Infinity;
      for (let j = Math.max(0, cj - r); j <= Math.min(H - 1, cj + r); j++) {
        for (let i = Math.max(0, ci - r); i <= Math.min(W - 1, ci + r); i++) {
          if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
          const o = j * W + i;
          if (this.room[o] < wide) continue;
          const d = (i - ci) ** 2 + (j - cj) ** 2;
          if (d < near) {
            near = d;
            best = o;
          }
        }
      }
      if (best >= 0) return best;
    }
    return k;
  }

  /** The square to set out from: the nearest one that is not behind a wall. */
  private stand(p: THREE.Vector3, wide: number): number {
    const k = this.index(p.x, p.z);
    if (this.room[k] >= wide) return k;
    const ci = k % W;
    const cj = Math.floor(k / W);
    let best = -1;
    let near = Infinity;
    for (let j = Math.max(0, cj - 4); j <= Math.min(H - 1, cj + 4); j++) {
      for (let i = Math.max(0, ci - 4); i <= Math.min(W - 1, ci + 4); i++) {
        const o = j * W + i;
        if (this.room[o] < wide) continue;
        const d = (X0 + i + 0.5 - p.x) ** 2 + (Z0 + j + 0.5 - p.z) ** 2;
        if (d >= near || !this.reach(p, this.place(o, Nav.q), 0.15)) continue;
        near = d;
        best = o;
      }
    }
    return best >= 0 ? best : this.nearest(p.x, p.z, wide);
  }

  public snap(p: THREE.Vector3, wide = 0.7): THREE.Vector3 {
    return this.place(this.nearest(p.x, p.z, wide), p);
  }

  private pushHeap(k: number, f: number): void {
    const h = this.heap;
    this.key[k] = f;
    let i = h.length;
    h.push(k);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.key[h[p]] <= f) break;
      h[i] = h[p];
      i = p;
    }
    h[i] = k;
  }

  private popHeap(): number {
    const h = this.heap;
    const top = h[0];
    const last = h.pop()!;
    if (h.length) {
      const f = this.key[last];
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= h.length) break;
        if (c + 1 < h.length && this.key[h[c + 1]] < this.key[h[c]]) c++;
        if (this.key[h[c]] >= f) break;
        h[i] = h[c];
        i = c;
      }
      h[i] = last;
    }
    return top;
  }

  /**
   * The way from a to b as a list of corners. `wide` is how much room the walker needs; `avoid`
   * makes places near a point costly (to come round the side). Returns false when there is no way;
   * `out` then leads as near as possible.
   */
  public path(a: THREE.Vector3, b: THREE.Vector3, wide: number, out: THREE.Vector3[], avoid?: { p: THREE.Vector3; r: number; cost: number }): boolean {
    out.length = 0;
    const start = this.stand(a, wide);
    const goal = this.nearest(b.x, b.z, wide);
    const run = ++this.run;
    const gi = goal % W;
    const gj = Math.floor(goal / W);
    const guess = (k: number) => {
      const dx = Math.abs((k % W) - gi);
      const dz = Math.abs(Math.floor(k / W) - gj);
      return Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
    };
    this.heap.length = 0;
    this.g[start] = 0;
    this.from[start] = -1;
    this.stamp[start] = run;
    this.pushHeap(start, guess(start));
    let best = start;
    let bestLeft = guess(start);
    let steps = 0;
    while (this.heap.length && steps++ < 7000) {
      const k = this.popHeap();
      if (this.done[k] === run) continue;
      this.done[k] = run;
      if (k === goal) {
        best = goal;
        break;
      }
      const left = guess(k);
      if (left < bestLeft) {
        bestLeft = left;
        best = k;
      }
      const links = this.links[k];
      for (let d = 0; d < 8; d++) {
        if (!(links & (1 << d))) continue;
        const di = DX[d];
        const dj = DZ[d];
        const o = k + di + dj * W;
        if (this.done[o] === run) continue;
        const room = this.room[o];
        if (room < wide) continue;
        // No cutting across corners.
        if (di && dj && (this.room[k + di] < wide * 0.7 || this.room[k + dj * W] < wide * 0.7)) continue;
        let cost = di && dj ? 1.414 : 1;
        if (room < wide + 0.8) cost *= 1.35;
        if (avoid) {
          const dx = X0 + (o % W) + 0.5 - avoid.p.x;
          const dz = Z0 + Math.floor(o / W) + 0.5 - avoid.p.z;
          const r = Math.hypot(dx, dz);
          if (r < avoid.r) cost *= 1 + avoid.cost * (1 - r / avoid.r);
        }
        const g = this.g[k] + cost;
        if (this.stamp[o] === run && g >= this.g[o]) continue;
        this.stamp[o] = run;
        this.g[o] = g;
        this.from[o] = k;
        this.pushHeap(o, g + guess(o));
      }
    }
    const cells: number[] = [];
    for (let k = best; k >= 0; k = this.from[k]) cells.push(k);
    cells.reverse();
    // Keep only the corners that matter.
    let i = 0;
    while (i < cells.length - 1) {
      let j = Math.min(cells.length - 1, i + 24);
      while (j > i + 1 && !(this.straight(cells[i], cells[j], wide) && this.sweep(cells[i], cells[j]))) j--;
      out.push(this.place(cells[j], new THREE.Vector3()));
      i = j;
    }
    if (best === goal && out.length && this.space(b.x, b.z) >= wide * 0.8) out[out.length - 1].set(b.x, this.solids.height(b.x, b.z), b.z);
    if (!out.length) out.push(this.place(best, new THREE.Vector3()));
    // Whoever stands beside the first square steps into it before turning a corner.
    if (cells.length > 1 && !this.reach(a, out[0])) out.unshift(this.place(cells[0], new THREE.Vector3()));
    return best === goal;
  }

  private straight(a: number, b: number, wide: number): boolean {
    const ax = a % W;
    const az = Math.floor(a / W);
    const bx = b % W;
    const bz = Math.floor(b / W);
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) * 1.6);
    let x = ax;
    let z = az;
    for (let i = 1; i <= n; i++) {
      const nx = Math.round(ax + ((bx - ax) * i) / n);
      const nz = Math.round(az + ((bz - az) * i) / n);
      if (nx === x && nz === z) continue;
      if (this.room[nz * W + nx] < wide || !(this.links[z * W + x] & LINK[(nz - z + 1) * 3 + nx - x + 1])) return false;
      x = nx;
      z = nz;
    }
    return true;
  }

  /** The same, measured exactly with a body. */
  private sweep(a: number, b: number): boolean {
    return this.reach(this.place(a, Nav.p), this.place(b, Nav.q));
  }

  /** Does a body get from p to q without touching anything? */
  public reach(p: THREE.Vector3, q: THREE.Vector3, body = 0.36): boolean {
    const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) * 2.5);
    let y = p.y;
    for (let i = 1; i < n; i++) {
      const x = p.x + ((q.x - p.x) * i) / n;
      const z = p.z + ((q.z - p.z) * i) / n;
      if (!this.solids.free(x, z, body, y)) return false;
      const h = this.solids.height(x, z);
      if (h > y + 0.45) return false;
      y = h;
    }
    return true;
  }

  /** Can someone walk from a to b in a straight line? */
  public open(a: THREE.Vector3, b: THREE.Vector3, wide: number): boolean {
    return this.straight(this.index(a.x, a.z), this.index(b.x, b.z), wide);
  }

  private cover(k: number): Cover {
    let c = this.covers.get(k);
    if (c) return c;
    c = { low: 0, high: 0 };
    const p = this.place(k, Nav.p);
    for (let d = 0; d < DIRS; d++) {
      const a = (d / DIRS) * Math.PI * 2;
      const dx = Math.sin(a);
      const dz = Math.cos(a);
      if (this.solids.ray(p.x, p.y + 0.72, p.z, dx, 0, dz, 1.5, BLOCKS_SHOTS, false)) c.low |= 1 << d;
      if (this.solids.ray(p.x, p.y + 1.55, p.z, dx, 0, dz, 1.5, BLOCKS_SHOTS, false)) c.high |= 1 << d;
    }
    this.covers.set(k, c);
    return c;
  }

  private static p = new THREE.Vector3();
  private static q = new THREE.Vector3();

  /** Is this place covered from the threat? 0 = open, 1 = chest-high, 2 = taller than a person. */
  public covered(x: number, z: number, threat: THREE.Vector3): 0 | 1 | 2 {
    const k = this.index(x, z);
    const c = this.cover(k);
    const d = Math.round((Math.atan2(threat.x - x, threat.z - z) / (Math.PI * 2)) * DIRS + DIRS) % DIRS;
    const bit = 1 << d;
    return c.high & bit ? 2 : c.low & bit ? 1 : 0;
  }

  /**
   * A place to hide from `threat` within `reach` metres of `near`. `score` can add wishes:
   * lower is better. Skips places in `taken`.
   */
  public findCover(near: THREE.Vector3, threat: THREE.Vector3, reach: number, keep: number, taken: THREE.Vector3[], score?: (p: THREE.Vector3) => number): THREE.Vector3 | null {
    const c = this.index(near.x, near.z);
    const ci = c % W;
    const cj = Math.floor(c / W);
    const R = Math.ceil(reach);
    let best: THREE.Vector3 | null = null;
    let low = Infinity;
    for (let j = Math.max(1, cj - R); j <= Math.min(H - 2, cj + R); j++) {
      for (let i = Math.max(1, ci - R); i <= Math.min(W - 2, ci + R); i++) {
        const k = j * W + i;
        // Only squares right beside something.
        const r = this.room[k];
        if (r < 0.7 || r > 1.5) continue;
        const p = this.place(k, Nav.q);
        const d = Math.hypot(p.x - near.x, p.z - near.z);
        if (d > reach) continue;
        const t = Math.hypot(p.x - threat.x, p.z - threat.z);
        if (t < keep) continue;
        let s = d + (score ? score(p) : 0);
        if (s >= low) continue;
        if (taken.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1.8)) continue;
        const cv = this.covered(p.x, p.z, threat);
        if (!cv) continue;
        s += cv === 2 ? 1.5 : 0;
        if (s < low) {
          low = s;
          best = (best ?? new THREE.Vector3()).copy(p);
        }
      }
    }
    return best;
  }

  /** A random place to walk to. */
  public somewhere(near: THREE.Vector3, min: number, max: number, wide: number): THREE.Vector3 {
    const p = new THREE.Vector3();
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = min + Math.random() * (max - min);
      p.set(near.x + Math.sin(a) * d, 0, near.z + Math.cos(a) * d);
      const L = this.solids.limit;
      if (p.x < L.minX + 3 || p.x > L.maxX - 3 || p.z < L.minZ + 3 || p.z > L.maxZ - 3) continue;
      if (this.space(p.x, p.z) >= wide) return this.place(this.index(p.x, p.z), p);
    }
    return this.snap(p.copy(near), wide);
  }
}

void BLOCKS_FEET;
