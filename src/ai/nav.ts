import * as THREE from 'three';
import { BLOCKS_SHOTS, Solids } from '../world/solids';

const DIRS = 16;
/** The eight neighbours of a square: four beside it, then four across the corners. */
const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DZ = [0, 0, 1, -1, 1, -1, 1, -1];
/** For the way across a corner: the two squares beside it that must be free as well. */
const BESIDE = [[0, 2], [0, 3], [1, 2], [1, 3]];
/** Which way the neighbour at (dx, dz) lies, looked up by (dz + 1) * 3 + dx + 1; 8 = the square itself. */
const WAY = [7, 3, 5, 1, 8, 0, 6, 2, 4];
/** Heights this far apart are different storeys. */
const STOREY = 1.3;
const FAR = 6;
/** The slimmest walkers need this much room. */
const SLIM = 0.6;
/** Ways close to walls count this much longer. */
const NARROW = 1.35;
/** And through a fire. */
const HOT = 8;
/** From how many far corners the ways are measured: enough that every cellar and every top floor has one of its own. */
const CORNERS = 12;
/** A little haste: of many equal ways across open ground the search follows one, not all. */
const HASTE = 1.15;
/** Places it looks at before it gives up. */
const MOST = 12000;
/** Someone standing needs this much room above the floor. */
const TALL = 1.8;
/** Is the middle of a square blocked, one stands a little beside it, where there is most room: doors and lanes need not lie on the grid. */
const ASIDE = [0.2, 0.4].flatMap((r) => DX.map((x, d) => [x * r, DZ[d] * r]));
/** So much room counts there, whatever it is: enough for a person. */
const PINCH = 0.75;

interface Cover {
  /** One bit per direction: something chest-high, or taller than a person, stands there. */
  low: number;
  high: number;
}

/** The way from a narrow corner to the first square with room. */
interface Crawl {
  to: number;
  corners: THREE.Vector3[];
}
/** Its steps, in metres, how many of them at most to each side, and how wide a body it is measured with. */
const STEP = 0.15;
const STEPS = 24;
const BODY = 0.3;

/** What the search needs to know about a place: any vector will do. */
type Spot = { x: number; y: number; z: number };

/** A rectangle on one storey: least and greatest x and z, and the height of its floor. */
export interface Area {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  y: number;
}

/**
 * Where feet can go: one place per square metre, and in buildings one more for every storey, with
 * the distance to the nearest wall. Finds ways round things, up and down stairs, and places to hide
 * behind.
 */
export class Nav {
  /** The grid of squares: its north-west corner, and how many there are each way. */
  private readonly x0: number;
  private readonly z0: number;
  private readonly across: number;
  private readonly down: number;
  /** Places in the order of their squares; those of upper storeys follow after them. */
  private readonly count: number;
  private readonly square: Int32Array;
  private readonly high: Float32Array;
  private readonly room: Float32Array;
  /** Two per place: how far beside the middle of the square one stands. */
  private readonly aside: Float32Array;
  /** Eight per place: the places in the next squares that are nearest in height, or -1 where there is only a drop. */
  private readonly side: Int32Array;
  /** The same, but only where a body can really walk there: thin walls fall between squares. */
  private readonly next: Int32Array;
  /** Squares with several storeys: their places from the ground up. */
  private readonly stacks = new Map<number, number[]>();
  private covers = new Map<number, Cover>();
  /** For every width of walker: the places that hang together with the open valley. */
  private readonly lands = new Map<number, Uint8Array>();
  /** Walking distances from a few far corners to every place. They tell the search how long a way really is, stairs included. */
  private readonly far: Float32Array[] = [];
  private readonly g: Float32Array;
  private readonly from: Int32Array;
  private readonly stamp: Uint32Array;
  private readonly done: Uint32Array;
  private run = 0;
  /** Ways out of narrow corners that have been found already. */
  private readonly crawls = new Map<string, Crawl | null>();
  private heap: number[] = [];
  private readonly key: Float32Array;
  /** Places where something burns. */
  private readonly hot: Uint8Array;
  /** Places behind a door that is shut. */
  private readonly away: Uint8Array;
  /** Places nobody gets through at the moment. */
  private readonly barred: Uint8Array;

  constructor(private solids: Solids) {
    const L = solids.limit;
    this.x0 = Math.floor(L.minX);
    this.z0 = Math.floor(L.minZ);
    this.across = Math.ceil(L.maxX) - this.x0;
    this.down = Math.ceil(L.maxZ) + 1 - this.z0;
    const square: number[] = [];
    const high: number[] = [];
    const room: number[] = [];
    const upper: number[][] = [];
    for (let k = 0; k < this.across * this.down; k++) {
      const x = this.x0 + (k % this.across) + 0.5;
      const z = this.z0 + Math.floor(k / this.across) + 0.5;
      const levels = solids.levels(x, z);
      levels.forEach((l, i) => {
        const above = levels[i + 1];
        const ok = !(above && above.under - l.y < TALL) && solids.free(x, z, 0.38, l.y);
        if (i > 0) return void upper.push([k, l.y, ok ? FAR : 0]);
        square.push(k);
        high.push(l.y);
        room.push(ok ? FAR : 0);
      });
    }
    for (const [k, y, r] of upper) {
      this.stacks.set(k, [...(this.stacks.get(k) ?? [k]), square.length]);
      square.push(k);
      high.push(y);
      room.push(r);
    }
    const n = (this.count = square.length);
    this.square = Int32Array.from(square);
    this.high = Float32Array.from(high);
    this.room = Float32Array.from(room);
    this.aside = new Float32Array(n * 2);
    this.side = new Int32Array(n * 8).fill(-1);
    this.next = new Int32Array(n * 8).fill(-1);
    this.g = new Float32Array(n);
    this.from = new Int32Array(n);
    this.stamp = new Uint32Array(n);
    this.done = new Uint32Array(n);
    this.key = new Float32Array(n);
    this.hot = new Uint8Array(n);
    this.away = new Uint8Array(n);
    this.barred = new Uint8Array(n);
    this.build();
  }

  /** Something burns there: ways lead round it wherever there is room. */
  public shun(p: THREE.Vector3, r: number): void {
    for (let k = 0; k < this.count; k++) {
      const c = this.square[k];
      const x = this.x0 + (c % this.across) + 0.5 - p.x;
      const z = this.z0 + Math.floor(c / this.across) + 0.5 - p.z;
      if (x * x + z * z < r * r && Math.abs(this.high[k] - p.y) < 1) this.hot[k] = 1;
    }
  }

  /** The door to a room is shut (or open again): until then nobody makes up their mind to go there. */
  public close(r: Area, shut: boolean): void {
    this.mark(this.away, r, shut);
  }

  /** A gate that other ways lead round is shut (or open again): until then no way leads through it. */
  public bar(r: Area, shut: boolean): void {
    this.mark(this.barred, r, shut);
  }

  private mark(what: Uint8Array, r: Area, on: boolean): void {
    const p = Nav.p;
    for (let k = 0; k < this.count; k++) {
      if (Math.abs(this.high[k] - r.y) >= STOREY) continue;
      this.place(k, p);
      if (p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1) what[k] = on ? 1 : 0;
    }
  }

  private inner(k: number): boolean {
    const i = this.square[k] % this.across;
    const j = Math.floor(this.square[k] / this.across);
    return i > 0 && j > 0 && i < this.across - 1 && j < this.down - 1;
  }

  private beside(k: number, d: number): number {
    const o = this.square[k] + DX[d] + DZ[d] * this.across;
    const stack = this.stacks.get(o);
    if (!stack) return k < this.across * this.down || Math.abs(this.high[o] - this.high[k]) < STOREY ? o : -1;
    const best = this.level(stack, this.high[k]);
    return Math.abs(this.high[best] - this.high[k]) < STOREY ? best : -1;
  }

  /** The place in a stack that is nearest in height. Free ones come first: the foot of the stairs, not the floor under them. */
  private level(stack: number[], y: number): number {
    let best = stack[0];
    let near = Infinity;
    for (const o of stack) {
      const d = Math.abs(this.high[o] - y) + (this.room[o] ? 0 : STOREY);
      if (d < near) [near, best] = [d, o];
    }
    return best;
  }

  private build(): void {
    const s = this.solids;
    const r = this.room;
    const side = this.side;
    for (let k = 0; k < this.count; k++) {
      if (this.inner(k)) for (let d = 0; d < 8; d++) side[k * 8 + d] = this.beside(k, d);
      else r[k] = 0;
    }
    this.squeeze();
    // Steep steps count as walls.
    for (let k = 0; k < this.count; k++) {
      if (!r[k]) continue;
      let lone = true;
      for (let d = 0; d < 4; d++) {
        const o = side[k * 8 + d];
        if (o >= 0 && Math.abs(this.high[o] - this.high[k]) < 0.7 && r[o]) lone = false;
      }
      if (lone) r[k] = 0;
    }
    // Can a body walk from square to square?
    const body = 0.36;
    for (let k = 0; k < this.count; k++) {
      if (!r[k]) continue;
      const { x, z } = this.place(k, Nav.p);
      const wideOpen = k < this.across * this.down && !this.stacks.has(this.square[k]) && s.free(x, z, 1.75, this.high[k]);
      for (let d = 0; d < 8; d++) {
        const o = side[k * 8 + d];
        if (o < 0 || !r[o]) continue;
        let ok = Math.abs(this.high[o] - this.high[k]) < (d > 3 ? 0.95 : 0.7);
        if (ok && !(wideOpen && !this.stacks.has(this.square[o]))) {
          let y = this.high[k];
          const to = this.place(o, Nav.q);
          const N = this.off(k) || this.off(o) ? 6 : 4;
          for (let n = 1; ok && n <= N; n++) {
            const px = x + ((to.x - x) * n) / N;
            const pz = z + ((to.z - z) * n) / N;
            ok = s.free(px, pz, body, y);
            const h = s.height(px, pz, y);
            if (h > y + 0.42 || h < y - 0.75) ok = false;
            y = h;
          }
          if (Math.abs(y - this.high[o]) > 0.3) ok = false;
        }
        if (ok) this.next[k * 8 + d] = o;
      }
    }
    // Beside a thin wall there is room for a person, not for a big machine.
    for (let k = 0; k < this.count; k++) {
      if (!r[k]) continue;
      for (let d = 0; d < 4; d++) {
        const o = side[k * 8 + d];
        if (this.next[k * 8 + d] < 0 && (o < 0 || (r[o] && !this.off(o)))) r[k] = Math.min(r[k], PINCH);
      }
    }
    // Places nobody can walk to are no places at all.
    const seen = new Uint8Array(this.count);
    const start = this.at({ x: 0, y: 0, z: 50 });
    const todo = [start];
    seen[start] = 1;
    while (todo.length) {
      const k = todo.pop()!;
      for (let d = 0; d < 8; d++) {
        const o = this.next[k * 8 + d];
        if (o < 0 || seen[o]) continue;
        seen[o] = 1;
        todo.push(o);
      }
    }
    for (let k = 0; k < this.count; k++) if (!seen[k]) r[k] = 0;
    this.measure();
    this.survey(start);
  }

  /** Finds a place to stand beside the middle of squares where something is in the way: next to free ones, and from there on up narrow stairs. */
  private squeeze(): void {
    const flat = this.high.slice();
    let left: number[] = [];
    for (let k = 0; k < this.count; k++) if (!this.room[k] && this.inner(k)) left.push(k);
    for (let more = true; more; ) {
      const [found, rest] = this.beyond(left, flat);
      left = rest;
      more = found.length > 0;
      // Whoever came up the stairs goes on along them, not on the floor under them.
      for (const k of found) for (let d = 0; d < 8; d++) for (const o of this.stacks.get(this.square[k] + DX[d] + DZ[d] * this.across) ?? [this.side[k * 8 + d]]) if (o >= 0 && this.inner(o)) for (let e = 0; e < 8; e++) this.side[o * 8 + e] = this.beside(o, e);
    }
  }

  /** One step further into the narrow places: those found, and those nobody has come to yet. */
  private beyond(left: number[], flat: Float32Array): [number[], number[]] {
    const s = this.solids;
    const r = this.room;
    const found: [number, number, number, number][] = [];
    const rest: number[] = [];
    for (const k of left) {
      const y = this.high[k];
      let near = false;
      for (let d = 0; d < 4 && !near; d++) {
        const o = this.side[k * 8 + d];
        near = o >= 0 && r[o] > 0 && Math.abs(this.high[o] - y) < 0.7;
      }
      if (!near) {
        rest.push(k);
        continue;
      }
      const m = this.place(k, Nav.p);
      let best: [number, number, number, number] | null = null;
      for (const [dx, dz] of ASIDE) {
        const x = m.x + dx;
        const z = m.z + dz;
        if (!s.free(x, z, 0.38, y)) continue;
        const levels = s.levels(x, z);
        const i = levels.findIndex((l) => Math.abs(l.y - y) < 0.3);
        if (i < 0 || (levels[i + 1] && levels[i + 1].under - levels[i].y < TALL)) continue;
        // The first steps of a flight of stairs are not the floor beside it.
        if (this.stacks.has(this.square[k]) && this.stacks.get(this.square[k])!.some((o) => o !== k && Math.abs(s.height(m.x, m.z, levels[i].y) - flat[o]) < 0.05)) continue;
        const wide = s.free(x, z, SLIM, y);
        if (!best || wide) best = [k, dx, dz, levels[i].y];
        if (wide) break;
      }
      if (best) found.push(best);
    }
    for (const [k, dx, dz, y] of found) {
      this.aside[k * 2] = dx;
      this.aside[k * 2 + 1] = dz;
      this.high[k] = y;
      r[k] = PINCH;
    }
    return [found.map((f) => f[0]), rest];
  }

  /** One stands beside its middle. */
  private off(k: number): boolean {
    return this.aside[k * 2] !== 0 || this.aside[k * 2 + 1] !== 0;
  }

  /** Picks far corners, each as far as possible from those before it, and measures the ways from there. */
  private survey(start: number): void {
    let near = this.distances(start);
    for (let n = 0; n < CORNERS; n++) {
      let corner = start;
      for (let k = 0; k < this.count; k++) if (this.room[k] && near[k] < Infinity && near[k] > near[corner]) corner = k;
      const far = this.distances(corner);
      this.far.push(far);
      near = n ? near.map((d, k) => Math.min(d, far[k])) : far.slice();
    }
  }

  /** How far it is to walk from one place to all others. */
  private distances(from: number): Float32Array {
    const out = new Float32Array(this.count).fill(Infinity);
    const run = ++this.run;
    this.heap.length = 0;
    out[from] = 0;
    this.pushHeap(from, 0);
    while (this.heap.length) {
      const k = this.popHeap();
      if (this.done[k] === run) continue;
      this.done[k] = run;
      for (let d = 0; d < 8; d++) {
        const o = this.next[k * 8 + d];
        if (o < 0 || this.done[o] === run) continue;
        const g = out[k] + (d > 3 ? 1.414 : 1) * (this.room[o] < SLIM + 0.8 ? NARROW : 1);
        if (g >= out[o]) continue;
        out[o] = g;
        this.pushHeap(o, g);
      }
    }
    return out;
  }

  /** The places a walker of this width can get to: 1 on the largest piece of land, 0 elsewhere. */
  private land(wide: number): Uint8Array {
    let land = this.lands.get(wide);
    if (land) return land;
    land = new Uint8Array(this.count);
    const piece = new Int32Array(this.count);
    let most = 0;
    let largest = 0;
    let id = 0;
    for (let k = 0; k < this.count; k++) {
      if (piece[k] || this.room[k] < wide) continue;
      piece[k] = ++id;
      const todo = [k];
      let size = 0;
      while (todo.length) {
        const a = todo.pop()!;
        size++;
        for (let d = 0; d < 4; d++) {
          const o = this.next[a * 8 + d];
          if (o < 0 || piece[o] || this.room[o] < wide) continue;
          piece[o] = id;
          todo.push(o);
        }
      }
      if (size > most) [most, largest] = [size, id];
    }
    for (let k = 0; k < this.count; k++) land[k] = most && piece[k] === largest ? 1 : 0;
    this.lands.set(wide, land);
    return land;
  }

  /** Distance to the nearest wall or edge, in sweeps to and fro until nothing changes. */
  private measure(): void {
    const r = this.room;
    const pull = (k: number): boolean => {
      if (!r[k]) return false;
      let low = r[k];
      for (let d = 0; d < 8; d++) {
        const o = this.side[k * 8 + d];
        low = Math.min(low, (o < 0 || this.off(o) ? 0 : r[o]) + (d > 3 ? Math.SQRT2 : 1));
      }
      if (low >= r[k]) return false;
      r[k] = low;
      return true;
    };
    for (let pass = 0, more = true; more && pass < 8; pass++) {
      more = false;
      for (let k = 0; k < this.count; k++) more = pull(k) || more;
      for (let k = this.count - 1; k >= 0; k--) more = pull(k) || more;
    }
  }

  /** The place someone at p stands on. */
  private at(p: Spot): number {
    const i = Math.max(0, Math.min(this.across - 1, Math.floor(p.x - this.x0)));
    const j = Math.max(0, Math.min(this.down - 1, Math.floor(p.z - this.z0)));
    const c = j * this.across + i;
    const stack = this.stacks.get(c);
    if (!stack) return c;
    // The floor below, not the nearer ceiling.
    let best = stack[0];
    for (const o of stack) if (this.high[o] < p.y + 0.7) best = o;
    return best;
  }

  private place(k: number, out: THREE.Vector3): THREE.Vector3 {
    const c = this.square[k];
    return out.set(this.x0 + (c % this.across) + 0.5 + this.aside[k * 2], this.high[k], this.z0 + Math.floor(c / this.across) + 0.5 + this.aside[k * 2 + 1]);
  }

  /** Room around a place, in metres; 0 inside walls. */
  public space(p: Spot): number {
    return this.room[this.at(p)];
  }

  /** Looks at every square round p, ring by ring; `use` gets the place that is on p's storey. */
  private around(p: Spot, rings: number, use: (k: number, dx: number, dz: number) => void, enough?: () => boolean): void {
    const ci = Math.floor(p.x - this.x0);
    const cj = Math.floor(p.z - this.z0);
    for (let r = 0; r <= rings; r++) {
      for (let j = cj - r; j <= cj + r; j++) {
        if (j < 0 || j >= this.down) continue;
        const edge = j === cj - r || j === cj + r;
        for (let i = ci - r; i <= ci + r; i += edge || !r ? 1 : 2 * r) {
          if (i < 0 || i >= this.across) continue;
          const c = j * this.across + i;
          const stack = this.stacks.get(c);
          const k = stack ? this.level(stack, p.y) : c;
          use(k, i - ci, j - cj);
        }
      }
      if (enough?.()) return;
    }
  }

  /** The nearest square with enough room, on the same storey if there is one. */
  private nearest(p: Spot, wide: number): number {
    const k = this.at(p);
    const land = this.land(wide);
    if (land[k]) return k;
    for (const tall of [STOREY * 1.6, Infinity]) {
      let best = -1;
      let near = Infinity;
      this.around(
        p,
        13,
        (o, dx, dz) => {
          if (!land[o] || Math.abs(this.high[o] - p.y) > tall) return;
          const d = dx * dx + dz * dz;
          if (d < near) {
            near = d;
            best = o;
          }
        },
        () => best >= 0
      );
      if (best >= 0) return best;
    }
    return k;
  }

  /** The square to set out from: the nearest one that is not behind a wall, or -1. */
  private stand(p: THREE.Vector3, wide: number): number {
    const k = this.at(p);
    const land = this.land(wide);
    if (land[k]) return k;
    // Things to search are in the way themselves: it is enough to get close.
    const close = this.solids.free(p.x, p.z, 0.15, p.y) ? 0 : 0.75;
    let best = -1;
    let near = Infinity;
    this.around(p, 4, (o) => {
      if (!land[o]) return;
      const q = this.place(o, Nav.q);
      const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2 + (q.y - p.y) ** 2;
      if (d >= near || !this.reach(q, p, 0.15, close)) return;
      near = d;
      best = o;
    });
    return best;
  }

  /** Bathrooms and the corners behind sofas are too narrow for squares of a metre: out of them it goes in small steps. */
  private crawl(p: THREE.Vector3, wide: number): Crawl | null {
    const key = `${Math.round(p.x * 2)},${Math.round(p.y)},${Math.round(p.z * 2)},${wide}`;
    const known = this.crawls.get(key);
    if (known !== undefined) return known;
    const s = this.solids;
    const land = this.land(wide);
    const N = STEPS * 2 + 1;
    const from = new Int16Array(N * N).fill(-1);
    const high = new Float32Array(N * N);
    const spot = (k: number, out: THREE.Vector3) => out.set(p.x + ((k % N) - STEPS) * STEP, high[k], p.z + (Math.floor(k / N) - STEPS) * STEP);
    const queue = [STEPS * N + STEPS];
    from[queue[0]] = queue[0];
    high[queue[0]] = p.y;
    // Whoever has squeezed into a gap that is too narrow has to get out of there first.
    const squeezed = new Set<number>(s.free(p.x, p.z, BODY, p.y) ? [] : queue);
    let found: Crawl | null = null;
    for (let q = 0; q < queue.length && !found; q++) {
      const k = queue[q];
      const here = spot(k, Nav.p);
      const o = this.at(here);
      if (land[o] && this.reach(here, this.place(o, Nav.q), BODY)) {
        const steps = [this.place(o, new THREE.Vector3())];
        for (let c = k; from[c] !== c; c = from[c]) steps.push(spot(c, new THREE.Vector3()));
        steps.push(p.clone());
        steps.reverse();
        // Only the corners that matter.
        const corners: THREE.Vector3[] = [];
        for (let i = 0; i < steps.length - 1; ) {
          let j = steps.length - 1;
          while (j > i + 1 && !this.reach(steps[i], steps[j], BODY)) j--;
          corners.push(steps[j]);
          i = j;
        }
        found = { to: o, corners };
        break;
      }
      for (let d = 0; d < 4; d++) {
        const i = (k % N) + DX[d];
        const j = Math.floor(k / N) + DZ[d];
        const n = j * N + i;
        if (i < 0 || j < 0 || i >= N || j >= N || from[n] >= 0) continue;
        const x = here.x + DX[d] * STEP;
        const z = here.z + DZ[d] * STEP;
        const y = s.height(x, z, here.y);
        if (Math.abs(y - here.y) > 0.45) continue;
        if (!s.free(x, z, BODY, here.y)) {
          if (!squeezed.has(k) || Math.hypot(x - p.x, z - p.z) > 0.9 || !s.free(x, z, 0.12, here.y)) continue;
          squeezed.add(n);
        }
        from[n] = k;
        high[n] = y;
        queue.push(n);
      }
    }
    this.crawls.set(key, found);
    return found;
  }

  /** Whoever stands there can walk on, to the rest of the valley. */
  public leads(p: THREE.Vector3): boolean {
    return this.stand(p, SLIM) >= 0;
  }

  public snap(p: THREE.Vector3, wide = 0.7): THREE.Vector3 {
    return this.place(this.nearest(p, wide), p);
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
    const slim = wide <= SLIM;
    let start = this.stand(a, wide);
    const first = start < 0 && slim ? this.crawl(a, wide) : null;
    if (start < 0) start = first ? first.to : this.nearest(a, wide);
    // Whoever hides in a narrow corner is not looked for on the other side of its wall.
    let goal = slim ? this.stand(b, wide) : this.nearest(b, wide);
    const last = goal < 0 ? this.crawl(b, wide) : null;
    if (goal < 0) goal = last ? last.to : this.nearest(b, wide);
    const run = ++this.run;
    const gi = this.square[goal] % this.across;
    const gj = Math.floor(this.square[goal] / this.across);
    const gy = this.high[goal];
    const guess = (k: number) => {
      const c = this.square[k];
      const dx = Math.abs((c % this.across) - gi);
      const dz = Math.abs(Math.floor(c / this.across) - gj);
      let left = Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
      // Seen from a far corner, the way between two places is at least as long as they lie apart.
      for (const far of this.far) {
        const apart = Math.abs(far[goal] - far[k]);
        if (apart > left && apart < Infinity) left = apart;
      }
      return left;
    };
    this.heap.length = 0;
    this.g[start] = 0;
    this.from[start] = -1;
    this.stamp[start] = run;
    this.pushHeap(start, guess(start));
    let best = start;
    let bestLeft = guess(start);
    let steps = 0;
    while (this.heap.length && steps++ < MOST) {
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
      for (let d = 0; d < 8; d++) {
        const o = this.next[k * 8 + d];
        if (o < 0 || this.done[o] === run || this.barred[o]) continue;
        const room = this.room[o];
        if (room < wide) continue;
        // No cutting across corners.
        if (d > 3 && (this.roomBeside(k, BESIDE[d - 4][0]) < wide * 0.7 || this.roomBeside(k, BESIDE[d - 4][1]) < wide * 0.7)) continue;
        let cost = d > 3 ? 1.414 : 1;
        if (room < wide + 0.8) cost *= NARROW;
        if (this.hot[o]) cost *= HOT;
        if (avoid) {
          const p = this.place(o, Nav.p);
          const r = Math.hypot(p.x - avoid.p.x, p.z - avoid.p.z);
          if (r < avoid.r) cost *= 1 + avoid.cost * (1 - r / avoid.r);
        }
        const g = this.g[k] + cost;
        if (this.stamp[o] === run && g >= this.g[o]) continue;
        this.stamp[o] = run;
        this.g[o] = g;
        this.from[o] = k;
        this.pushHeap(o, g + guess(o) * HASTE);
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
    if (best === goal && out.length && this.at(b) === goal) out[out.length - 1].set(b.x, this.solids.height(b.x, b.z, gy), b.z);
    if (!out.length) out.push(this.place(best, new THREE.Vector3()));
    // Whoever stands beside the first square steps into it before turning a corner.
    if (first) out.unshift(...first.corners.map((c) => c.clone()));
    else if (cells.length > 1 && !this.reach(a, out[0])) out.unshift(this.place(cells[0], new THREE.Vector3()));
    if (last && best === goal) {
      for (let k = last.corners.length - 2; k >= 0; k--) out.push(last.corners[k].clone());
      out.push(new THREE.Vector3(b.x, b.y, b.z));
    }
    return best === goal;
  }

  private roomBeside(k: number, d: number): number {
    const o = this.side[k * 8 + d];
    return o < 0 ? 0 : this.room[o];
  }

  private straight(a: number, b: number, wide: number): boolean {
    const ax = this.square[a] % this.across;
    const az = Math.floor(this.square[a] / this.across);
    const bx = this.square[b] % this.across;
    const bz = Math.floor(this.square[b] / this.across);
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) * 1.6);
    let x = ax;
    let z = az;
    let k = a;
    for (let i = 1; i <= n; i++) {
      const nx = Math.round(ax + ((bx - ax) * i) / n);
      const nz = Math.round(az + ((bz - az) * i) / n);
      const d = WAY[(nz - z + 1) * 3 + nx - x + 1];
      if (d === 8) continue;
      k = this.next[k * 8 + d];
      if (k < 0 || this.room[k] < wide || this.barred[k] || (this.hot[k] && !this.hot[a] && !this.hot[b])) return false;
      x = nx;
      z = nz;
    }
    return k === b;
  }

  /** The same, measured exactly with a body. */
  private sweep(a: number, b: number): boolean {
    return this.reach(this.place(a, Nav.p), this.place(b, Nav.q));
  }

  /** Does a body get from p to q, or as close as this, without touching anything or falling? */
  public reach(p: THREE.Vector3, q: THREE.Vector3, body = 0.36, close = 0): boolean {
    const s = this.solids;
    const far = Math.hypot(q.x - p.x, q.z - p.z);
    const n = Math.ceil(far * (close ? 5 : 2.5));
    const dx = (q.x - p.x) / n;
    const dz = (q.z - p.z) / n;
    // A little to the left and right, to stay clear of edges.
    const ex = (-dz * n * 0.3) / far;
    const ez = (dx * n * 0.3) / far;
    let y = p.y;
    for (let i = 1; i < n && far * (1 - i / n) >= close; i++) {
      const x = p.x + dx * i;
      const z = p.z + dz * i;
      if (!s.free(x, z, body, y)) return false;
      const h = s.height(x, z, y);
      if (h > y + 0.45 || h < y - 1) return false;
      y = h;
      if (s.height(x + ex, z + ez, y) < y - 1 || s.height(x - ex, z - ez, y) < y - 1) return false;
    }
    return Math.abs(q.y - y) < 1;
  }

  /** Can someone walk from a to b in a straight line? */
  public open(a: Spot, b: Spot, wide: number): boolean {
    return this.straight(this.at(a), this.at(b), wide);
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
  public covered(p: Spot, threat: THREE.Vector3): 0 | 1 | 2 {
    return this.shield(this.at(p), p.x, p.z, threat);
  }

  private shield(k: number, x: number, z: number, threat: THREE.Vector3): 0 | 1 | 2 {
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
    let best: THREE.Vector3 | null = null;
    let low = Infinity;
    const p = new THREE.Vector3();
    this.around(near, Math.ceil(reach), (k) => {
      // Only squares right beside something, on this storey.
      const r = this.room[k];
      if (r < 0.7 || r > 1.5 || this.away[k]) return;
      this.place(k, p);
      if (Math.abs(p.y - near.y) > STOREY * 1.6) return;
      const d = Math.hypot(p.x - near.x, p.z - near.z);
      if (d > reach) return;
      const t = Math.hypot(p.x - threat.x, p.z - threat.z);
      if (t < keep) return;
      let s = d + (score ? score(p) : 0);
      if (s >= low) return;
      if (taken.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1.8 && Math.abs(q.y - p.y) < STOREY)) return;
      const cv = this.shield(k, p.x, p.z, threat);
      if (!cv) return;
      s += cv === 2 ? 1.5 : 0;
      if (s < low) {
        low = s;
        best = (best ?? new THREE.Vector3()).copy(p);
      }
    });
    return best;
  }

  /** A random place to walk to inside a rectangle, on its own storey. */
  public within(r: Area, wide: number): THREE.Vector3 {
    const p = new THREE.Vector3();
    const land = this.land(wide);
    for (let i = 0; i < 24; i++) {
      p.set(r.x0 + Math.random() * (r.x1 - r.x0), r.y, r.z0 + Math.random() * (r.z1 - r.z0));
      const k = this.at(p);
      if (land[k] && !this.away[k] && Math.abs(this.high[k] - r.y) < STOREY) return this.place(k, p);
    }
    return this.snap(p.set((r.x0 + r.x1) / 2, r.y, (r.z0 + r.z1) / 2), wide);
  }

  /** A random place to walk to: in buildings now and then on another storey. */
  public somewhere(near: THREE.Vector3, min: number, max: number, wide: number): THREE.Vector3 {
    const p = new THREE.Vector3();
    const L = this.solids.limit;
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = min + Math.random() * (max - min);
      p.set(near.x + Math.sin(a) * d, near.y, near.z + Math.cos(a) * d);
      if (p.x < L.minX + 2 || p.x > L.maxX - 2 || p.z < L.minZ + 2 || p.z > L.maxZ - 2) continue;
      let k = this.at(p);
      const stack = this.stacks.get(this.square[k]);
      if (stack && Math.random() < 0.2) k = stack[Math.floor(Math.random() * stack.length)];
      if (this.land(wide)[k] && !this.away[k]) return this.place(k, p);
    }
    return this.snap(p.copy(near), wide);
  }
}
