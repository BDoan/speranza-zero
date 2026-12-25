import * as THREE from 'three';

/** What a surface is made of: decides sparks, dust and sounds. */
export const enum Surface {
  Concrete = 0,
  Metal = 1,
  Wood = 2,
  Stone = 3,
  Ground = 4
}

export const BLOCKS_SHOTS = 1;
export const BLOCKS_FEET = 2;
/** Holds the camera back. Everything that stops shots does so too, except posts and bars: it looks past them. */
export const BLOCKS_EYES = 4;
/** Thinner than this (half its width, in metres) is a post or a bar. */
const SLIM = 0.12;

/** The stretch of valley whose ground is known: its north-west corner, and how many metres it goes east and south from there. */
export interface Stretch {
  x0: number;
  z0: number;
  wide: number;
  deep: number;
}

export interface SolidData {
  /** The stretch whose ground is known: x and z of its north-west corner, metres to the east and to the south. */
  area: [number, number, number, number];
  /** How far anyone can walk: least and greatest x, least and greatest z. */
  limit: [number, number, number, number];
  boxes: number[][];
  cyls: number[][];
  /** x, z, half length, half width, yaw, height at the start and at the end; a storey also has its thickness and surface. */
  floors: number[][];
}

interface Box {
  x: number;
  y: number;
  z: number;
  hx: number;
  hy: number;
  hz: number;
  cos: number;
  sin: number;
  kind: Surface;
  block: number;
  reach: number;
  mark: number;
}

interface Cyl {
  x: number;
  y: number;
  z: number;
  r: number;
  h: number;
  kind: Surface;
  block: number;
  mark: number;
}

interface Floor {
  x: number;
  z: number;
  hx: number;
  hz: number;
  cos: number;
  sin: number;
  y0: number;
  y1: number;
  /** False while it is not there, like the floor of a cabin that is away. */
  on?: boolean;
}

/** A floor or a flight of stairs inside a building: people walk on it and under it. */
interface Storey extends Floor {
  thick: number;
  kind: Surface;
  mark: number;
}

/** One place to stand at some spot: the top of a floor, and the underside of what is under the feet. */
export interface Level {
  y: number;
  under: number;
}

/** How many solid things there were at some moment. */
export interface Mark {
  boxes: number;
  cyls: number;
  floors: number;
  storeys: number;
}

export interface RayHit {
  dist: number;
  kind: Surface;
  nx: number;
  ny: number;
  nz: number;
}

const CELL = 4;
/** Buildings may reach this much further than the known ground, into the rock and under the lake. */
const MARGIN = 28;
/** Feet find a floor that is at most this much higher than they are. */
const CLIMB = 0.6;

/**
 * Everything in the valley that is solid. Walls are turned boxes and upright cylinders in a grid of
 * 4 m cells; the ground is a rectangle of heights, one per metre, plus a few raised floors and ramps.
 * Buildings add storeys, one above the other: ask for a height there with the height you are at.
 */
export class Solids {
  private boxes: Box[] = [];
  private cyls: Cyl[] = [];
  private floors: Floor[] = [];
  private storeys: Storey[] = [];
  private boxCells: number[][] = [];
  private cylCells: number[][] = [];
  private floorCells: number[][] = [];
  private storeyCells: number[][] = [];
  private stamp = 1;
  /** One height per metre, row by row from the north-west corner of the stretch: one more each way than it has metres. */
  public readonly heights: Float32Array;
  public readonly area: Stretch;
  /** How far anyone can walk. */
  public readonly limit: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** The grid of cells: its north-west corner, and how many there are each way. */
  private readonly edgeX: number;
  private readonly edgeZ: number;
  private readonly across: number;
  private readonly down: number;

  constructor(heights: Float32Array, data: SolidData) {
    this.heights = heights;
    const [x0, z0, wide, deep] = data.area;
    this.area = { x0, z0, wide, deep };
    const [minX, maxX, minZ, maxZ] = data.limit;
    this.limit = { minX, maxX, minZ, maxZ };
    this.edgeX = x0 - MARGIN;
    this.edgeZ = z0 - MARGIN;
    this.across = Math.ceil((wide + MARGIN * 2) / CELL);
    this.down = Math.ceil((deep + MARGIN * 2) / CELL);
    for (let i = 0; i < this.across * this.down; i++) {
      this.boxCells.push([]);
      this.cylCells.push([]);
      this.floorCells.push([]);
      this.storeyCells.push([]);
    }
    data.boxes.forEach((b) => this.addBox(b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8]));
    data.cyls.forEach((c) => this.addCylinder(c[0], c[1], c[2], c[3], c[4], c[5], c[6]));
    data.floors.forEach((f) => this.addFloor(f));
  }

  /** Adds a raised floor or ramp or, when the row also tells how thick it is, a storey. Returns the number of the floor. */
  public addFloor([x, z, hx, hz, yaw, y0, y1, thick, kind]: number[]): number {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const floor: Floor = { x, z, hx, hz, cos, sin, y0, y1 };
    const storey = thick !== undefined;
    const i = storey ? this.storeys.push({ ...floor, thick, kind: kind ?? Surface.Concrete, mark: 0 }) - 1 : this.floors.push(floor) - 1;
    const cells = storey ? this.storeyCells : this.floorCells;
    const ex = Math.abs(cos) * hx + Math.abs(sin) * hz;
    const ez = Math.abs(sin) * hx + Math.abs(cos) * hz;
    this.cover(x - ex, x + ex, z - ez, z + ez, (c) => cells[c].push(i));
    return i;
  }

  /** Lays or lifts a raised floor (not a storey). */
  public setFloor(index: number, on: boolean): void {
    if (this.floors[index]) this.floors[index].on = on;
  }

  /** Lifts or lowers a storey: the platform of a freight lift. */
  public moveStorey(index: number, y: number): void {
    const s = this.storeys[index];
    if (s) s.y0 = s.y1 = y;
  }

  /** The upright cylinder of this radius at a place, or -1. */
  public cylinder(x: number, z: number, r: number): number {
    return this.cyls.findIndex((c) => Math.hypot(c.x - x, c.z - z) < 0.05 && Math.abs(c.r - r) < 0.05);
  }

  /** Lifts or lowers a cylinder: something heavy on a crane. */
  public moveCylinder(index: number, y: number): void {
    const c = this.cyls[index];
    if (c) c.y = y;
  }

  private cover(x0: number, x1: number, z0: number, z1: number, put: (cell: number) => void): void {
    const a = Math.max(0, Math.floor((x0 - this.edgeX) / CELL));
    const b = Math.min(this.across - 1, Math.floor((x1 - this.edgeX) / CELL));
    const c = Math.max(0, Math.floor((z0 - this.edgeZ) / CELL));
    const d = Math.min(this.down - 1, Math.floor((z1 - this.edgeZ) / CELL));
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) put(j * this.across + i);
  }

  private cellAt(x: number, z: number): number {
    const i = Math.floor((x - this.edgeX) / CELL);
    const j = Math.floor((z - this.edgeZ) / CELL);
    return i < 0 || j < 0 || i >= this.across || j >= this.down ? -1 : j * this.across + i;
  }

  public addBox(x: number, y: number, z: number, hx: number, hy: number, hz: number, yaw: number, kind: Surface, block = 3): number {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const i = this.boxes.length;
    this.boxes.push({ x, y, z, hx, hy, hz, cos, sin, kind, block: Solids.eyes(block, hx, hy, hz), reach: Math.hypot(hx, hz), mark: 0 });
    const ex = Math.abs(cos) * hx + Math.abs(sin) * hz + 0.05;
    const ez = Math.abs(sin) * hx + Math.abs(cos) * hz + 0.05;
    this.cover(x - ex, x + ex, z - ez, z + ez, (c) => this.boxCells[c].push(i));
    return i;
  }

  public addCylinder(x: number, y: number, z: number, r: number, h: number, kind: Surface, block = 3): number {
    const i = this.cyls.length;
    this.cyls.push({ x, y, z, r, h, kind, block: Solids.eyes(block, r, h, r), mark: 0 });
    this.cover(x - r, x + r, z - r, z + r, (c) => this.cylCells[c].push(i));
    return i;
  }

  /** Adds the camera to what a thing blocks, unless it is slim both ways. */
  private static eyes(block: number, a: number, b: number, c: number): number {
    const slim = Number(a < SLIM) + Number(b < SLIM) + Number(c < SLIM) > 1;
    return block & BLOCKS_SHOTS && !slim ? block | BLOCKS_EYES : block;
  }

  /** Remembers what is solid now, so that a raid can take its own things away again. */
  public mark(): Mark {
    return { boxes: this.boxes.length, cyls: this.cyls.length, floors: this.floors.length, storeys: this.storeys.length };
  }

  public release(m: Mark): void {
    this.boxes.length = Math.min(this.boxes.length, m.boxes);
    this.cyls.length = Math.min(this.cyls.length, m.cyls);
    this.floors.length = Math.min(this.floors.length, m.floors);
    this.storeys.length = Math.min(this.storeys.length, m.storeys);
    for (let i = 0; i < this.boxCells.length; i++) {
      this.boxCells[i] = this.boxCells[i].filter((b) => b < m.boxes);
      this.cylCells[i] = this.cylCells[i].filter((b) => b < m.cyls);
      this.floorCells[i] = this.floorCells[i].filter((b) => b < m.floors);
      this.storeyCells[i] = this.storeyCells[i].filter((b) => b < m.storeys);
    }
  }

  /** The boxes whose middles lie this close to a place. */
  public boxesAt(x: number, z: number, r: number): number[] {
    return this.boxes.flatMap((b, i) => (Math.hypot(b.x - x, b.z - z) < r ? [i] : []));
  }

  /** Opens or closes a box: a door, a cabin that arrives. */
  public setBox(index: number, block: number): void {
    const b = this.boxes[index];
    if (b) b.block = Solids.eyes(block, b.hx, b.hy, b.hz);
  }

  /** Height of the bare ground. */
  public ground(x: number, z: number): number {
    const { x0, z0, wide, deep } = this.area;
    const u = Math.min(wide - 0.001, Math.max(0, x - x0));
    const v = Math.min(deep - 0.001, Math.max(0, z - z0));
    const i = Math.floor(u);
    const j = Math.floor(v);
    const a = u - i;
    const b = v - j;
    const n = wide + 1;
    const h = this.heights;
    const o = j * n + i;
    // The drawn mesh splits each square the same way, so feet touch what you see.
    return a + b < 1
      ? h[o] + (h[o + 1] - h[o]) * a + (h[o + n] - h[o]) * b
      : h[o + n + 1] + (h[o + n] - h[o + n + 1]) * (1 - a) + (h[o + 1] - h[o + n + 1]) * (1 - b);
  }

  /** Height of a floor at a spot, or minus infinity beside it. */
  private static over(f: Floor, x: number, z: number): number {
    if (f.on === false) return -Infinity;
    const dx = x - f.x;
    const dz = z - f.z;
    const u = dx * f.cos - dz * f.sin;
    if (Math.abs(u) > f.hx || Math.abs(dx * f.sin + dz * f.cos) > f.hz) return -Infinity;
    return f.y0 + (f.y1 - f.y0) * ((u + f.hx) / (2 * f.hx));
  }

  /** Height under the open sky: ground, raised floors and ramps, but not the storeys of buildings. */
  private open(x: number, z: number, cell = this.cellAt(x, z)): number {
    let y = this.ground(x, z);
    if (cell >= 0) for (const i of this.floorCells[cell]) y = Math.max(y, Solids.over(this.floors[i], x, z));
    return y;
  }

  /**
   * Height that people and machines stand on. In buildings that is the floor below someone who is
   * at `y`; without it, the topmost floor.
   */
  public height(x: number, z: number, y = Infinity, climb = CLIMB): number {
    const c = this.cellAt(x, z);
    let top = this.open(x, z, c);
    if (c < 0) return top;
    for (const i of this.storeyCells[c]) {
      const h = Solids.over(this.storeys[i], x, z);
      if (h > top && h <= y + climb) top = h;
    }
    return top;
  }

  /** What someone who stands at `y` has under the feet. */
  public underfoot(x: number, z: number, y: number): Surface {
    const c = this.cellAt(x, z);
    let kind = Surface.Ground;
    let top = this.ground(x, z) + 0.06;
    if (c < 0) return kind;
    for (const i of this.floorCells[c]) {
      const h = Solids.over(this.floors[i], x, z);
      if (h > top) [top, kind] = [h, Surface.Concrete];
    }
    for (const i of this.storeyCells[c]) {
      const h = Solids.over(this.storeys[i], x, z);
      if (h > top && h <= y + CLIMB) [top, kind] = [h, this.storeys[i].kind];
    }
    return kind;
  }

  /** Every place to stand at a spot, from the ground up. */
  public levels(x: number, z: number): Level[] {
    const c = this.cellAt(x, z);
    const all: Level[] = [{ y: this.open(x, z, c), under: -Infinity }];
    if (c < 0) return all;
    for (const i of this.storeyCells[c]) {
      const y = Solids.over(this.storeys[i], x, z);
      if (y > -Infinity) all.push({ y, under: y - this.storeys[i].thick });
    }
    all.sort((a, b) => a.y - b.y);
    // Pieces of one floor that overlap count once; a floor right on the ground hides the ground.
    return all.filter((l, i) => i === all.length - 1 || all[i + 1].y - l.y > 0.3);
  }

  private normal(x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const e = 0.4;
    return out.set(this.open(x - e, z) - this.open(x + e, z), 2 * e, this.open(x, z - e) - this.open(x, z + e)).normalize();
  }

  /**
   * Pushes a standing body out of walls. `step` is how high it can climb without noticing.
   * Returns true when something was in the way.
   */
  public push(p: THREE.Vector3, r: number, tall = 1.75, step = 0.42): boolean {
    let hit = false;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      this.stamp++;
      this.cover(p.x - r, p.x + r, p.z - r, p.z + r, (c) => {
        for (const i of this.boxCells[c]) {
          const b = this.boxes[i];
          if (b.mark === this.stamp) continue;
          b.mark = this.stamp;
          if (!(b.block & BLOCKS_FEET) || b.y + b.hy < p.y + step || b.y - b.hy > p.y + tall) continue;
          const dx = p.x - b.x;
          const dz = p.z - b.z;
          if (dx * dx + dz * dz > (b.reach + r) * (b.reach + r)) continue;
          const u = dx * b.cos - dz * b.sin;
          const w = dx * b.sin + dz * b.cos;
          const cu = Math.max(-b.hx, Math.min(b.hx, u));
          const cw = Math.max(-b.hz, Math.min(b.hz, w));
          let ou = u - cu;
          let ow = w - cw;
          let d = Math.hypot(ou, ow);
          let far: number;
          if (d > 1e-5) {
            if (d >= r) continue;
            far = r - d;
            ou /= d;
            ow /= d;
          } else {
            const pu = b.hx - Math.abs(u);
            const pw = b.hz - Math.abs(w);
            if (pu < pw) {
              ou = u < 0 ? -1 : 1;
              ow = 0;
              far = pu + r;
            } else {
              ou = 0;
              ow = w < 0 ? -1 : 1;
              far = pw + r;
            }
          }
          p.x += (ou * b.cos + ow * b.sin) * far;
          p.z += (-ou * b.sin + ow * b.cos) * far;
          moved = hit = true;
        }
        for (const i of this.cylCells[c]) {
          const q = this.cyls[i];
          if (q.mark === this.stamp) continue;
          q.mark = this.stamp;
          if (!(q.block & BLOCKS_FEET) || q.y + q.h < p.y + step || q.y > p.y + tall) continue;
          const dx = p.x - q.x;
          const dz = p.z - q.z;
          const d = Math.hypot(dx, dz);
          if (d >= q.r + r) continue;
          const k = d > 1e-5 ? (q.r + r - d) / d : 0;
          p.x += dx * k;
          p.z += dz * k;
          moved = hit = true;
        }
      });
      if (!moved) break;
    }
    const L = this.limit;
    p.x = Math.max(L.minX + r, Math.min(L.maxX - r, p.x));
    p.z = Math.max(L.minZ + r, Math.min(L.maxZ - r, p.z));
    return hit;
  }

  /** True when a body of this size fits here. */
  public free(x: number, z: number, r: number, y = this.height(x, z), tall = 1.75, step = 0.42): boolean {
    const L = this.limit;
    if (x < L.minX + r || x > L.maxX - r || z < L.minZ + r || z > L.maxZ - r) return false;
    let ok = true;
    this.cover(x - r, x + r, z - r, z + r, (c) => {
      if (!ok) return;
      for (const i of this.boxCells[c]) {
        const b = this.boxes[i];
        if (!(b.block & BLOCKS_FEET) || b.y + b.hy < y + step || b.y - b.hy > y + tall) continue;
        const dx = x - b.x;
        const dz = z - b.z;
        const u = Math.max(0, Math.abs(dx * b.cos - dz * b.sin) - b.hx);
        const w = Math.max(0, Math.abs(dx * b.sin + dz * b.cos) - b.hz);
        if (u * u + w * w < r * r) {
          ok = false;
          return;
        }
      }
      for (const i of this.cylCells[c]) {
        const q = this.cyls[i];
        if (!(q.block & BLOCKS_FEET) || q.y + q.h < y + step || q.y > y + tall) continue;
        if (Math.hypot(x - q.x, z - q.z) < q.r + r) {
          ok = false;
          return;
        }
      }
    });
    return ok;
  }

  private static hit: RayHit = { dist: 0, kind: Surface.Concrete, nx: 0, ny: 1, nz: 0 };

  /**
   * First solid thing along a line. (dx, dy, dz) must have length 1. `mask` picks what counts:
   * things that stop shots (and sight) by default. The returned object is reused.
   */
  public ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, mask = BLOCKS_SHOTS, ground = true): RayHit | null {
    let best = max;
    const hit = Solids.hit;
    let found = false;
    const stamp = ++this.stamp;
    // Walk the grid cells under the line.
    const { edgeX, edgeZ, across, down } = this;
    let x = Math.floor((ox - edgeX) / CELL);
    let z = Math.floor((oz - edgeZ) / CELL);
    const sx = dx > 0 ? 1 : -1;
    const sz = dz > 0 ? 1 : -1;
    const tdx = Math.abs(dx) > 1e-9 ? CELL / Math.abs(dx) : Infinity;
    const tdz = Math.abs(dz) > 1e-9 ? CELL / Math.abs(dz) : Infinity;
    let tx = Math.abs(dx) > 1e-9 ? ((x + (dx > 0 ? 1 : 0)) * CELL + edgeX - ox) / dx : Infinity;
    let tz = Math.abs(dz) > 1e-9 ? ((z + (dz > 0 ? 1 : 0)) * CELL + edgeZ - oz) / dz : Infinity;
    let from = 0;
    for (let guard = 0; guard < 120; guard++) {
      if (x >= 0 && z >= 0 && x < across && z < down) {
        const c = z * across + x;
        for (const i of this.boxCells[c]) {
          const b = this.boxes[i];
          if (b.mark === stamp || !(b.block & mask)) continue;
          b.mark = stamp;
          const px = ox - b.x;
          const pz = oz - b.z;
          const u = px * b.cos - pz * b.sin;
          const w = px * b.sin + pz * b.cos;
          const du = dx * b.cos - dz * b.sin;
          const dw = dx * b.sin + dz * b.cos;
          const py = oy - b.y;
          let t0 = 0;
          let t1 = best;
          let axis = -1;
          let sign = 0;
          // Three slabs.
          for (let k = 0; k < 3; k++) {
            const o = k === 0 ? u : k === 1 ? py : w;
            const d = k === 0 ? du : k === 1 ? dy : dw;
            const h = k === 0 ? b.hx : k === 1 ? b.hy : b.hz;
            if (Math.abs(d) < 1e-9) {
              if (Math.abs(o) > h) {
                t1 = -1;
                break;
              }
              continue;
            }
            let a = (-h - o) / d;
            let e = (h - o) / d;
            let s = -1;
            if (a > e) {
              const q = a;
              a = e;
              e = q;
              s = 1;
            }
            if (a > t0) {
              t0 = a;
              axis = k;
              sign = s;
            }
            if (e < t1) t1 = e;
            if (t0 > t1) break;
          }
          if (t0 > t1 || axis < 0 || t0 >= best) continue;
          best = t0;
          found = true;
          hit.kind = b.kind;
          if (axis === 1) {
            hit.nx = 0;
            hit.ny = sign;
            hit.nz = 0;
          } else {
            const nu = axis === 0 ? sign : 0;
            const nw = axis === 2 ? sign : 0;
            hit.nx = nu * b.cos + nw * b.sin;
            hit.ny = 0;
            hit.nz = -nu * b.sin + nw * b.cos;
          }
        }
        for (const i of this.storeyCells[c]) {
          const f = this.storeys[i];
          if (f.mark === stamp) continue;
          f.mark = stamp;
          const px = ox - f.x;
          const pz = oz - f.z;
          const u = px * f.cos - pz * f.sin;
          const du = dx * f.cos - dz * f.sin;
          const slope = (f.y1 - f.y0) / (2 * f.hx);
          // How high the line is above the floor, and how fast that changes. From below it meets the underside.
          const rate = dy - slope * du;
          const above = oy - (f.y0 + f.y1) / 2 - slope * u + (rate > 0 ? f.thick : 0);
          if (Math.abs(rate) < 1e-9 || above * rate > 0) continue;
          const t = -above / rate;
          if (t >= best || Math.abs(u + du * t) > f.hx || Math.abs(px * f.sin + pz * f.cos + (dx * f.sin + dz * f.cos) * t) > f.hz) continue;
          best = t;
          found = true;
          const n = (rate > 0 ? -1 : 1) / Math.hypot(1, slope);
          hit.kind = f.kind;
          hit.nx = -slope * f.cos * n;
          hit.ny = n;
          hit.nz = slope * f.sin * n;
        }
        for (const i of this.cylCells[c]) {
          const q = this.cyls[i];
          if (q.mark === stamp || !(q.block & mask)) continue;
          q.mark = stamp;
          const px = ox - q.x;
          const pz = oz - q.z;
          const a = dx * dx + dz * dz;
          if (a < 1e-9) continue;
          const b = px * dx + pz * dz;
          const cc = px * px + pz * pz - q.r * q.r;
          const disc = b * b - a * cc;
          if (disc < 0) continue;
          const t = (-b - Math.sqrt(disc)) / a;
          const y = oy + dy * t;
          if (t > 0 && t < best && y >= q.y && y <= q.y + q.h) {
            best = t;
            found = true;
            hit.kind = q.kind;
            hit.nx = (px + dx * t) / q.r;
            hit.ny = 0;
            hit.nz = (pz + dz * t) / q.r;
          } else if (dy < 0 && oy > q.y + q.h) {
            const e = (q.y + q.h - oy) / dy;
            if (e < best && Math.hypot(px + dx * e, pz + dz * e) < q.r) {
              best = e;
              found = true;
              hit.kind = q.kind;
              hit.nx = 0;
              hit.ny = 1;
              hit.nz = 0;
            }
          }
        }
      }
      from = Math.min(tx, tz);
      if (from >= best || from === Infinity) break;
      if (tx < tz) {
        x += sx;
        tx += tdx;
      } else {
        z += sz;
        tz += tdz;
      }
    }
    if (ground) {
      const g = this.groundRay(ox, oy, oz, dx, dy, dz, best);
      if (g >= 0 && g < best) {
        best = g;
        found = true;
        hit.kind = Surface.Ground;
        const n = this.normal(ox + dx * g, oz + dz * g, Solids.n);
        hit.nx = n.x;
        hit.ny = n.y;
        hit.nz = n.z;
      }
    }
    if (!found) return null;
    hit.dist = best;
    return hit;
  }

  private static n = new THREE.Vector3();

  private groundRay(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
    if (dy >= 0 && oy > 16) return -1;
    let t = 0;
    let prev = oy - this.open(ox, oz);
    if (prev < 0) return -1;
    while (t < max) {
      const n = Math.min(max, t + Math.max(0.5, Math.min(4, prev * 0.7)));
      const h = oy + dy * n - this.open(ox + dx * n, oz + dz * n);
      if (h < 0) {
        let a = t;
        let b = n;
        for (let i = 0; i < 7; i++) {
          const m = (a + b) / 2;
          if (oy + dy * m - this.open(ox + dx * m, oz + dz * m) < 0) b = m;
          else a = m;
        }
        return b;
      }
      if (n >= max) break;
      prev = h;
      t = n;
    }
    return -1;
  }

  /** Can something at a see something at b? */
  public clear(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const d = Math.hypot(dx, dy, dz);
    if (d < 0.05) return true;
    return this.ray(ax, ay, az, dx / d, dy / d, dz / d, d - 0.04) === null;
  }
}
