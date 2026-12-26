import * as THREE from 'three';
import type { HouseData } from '../world/house';

/**
 * Furniture that comes apart. A piece in the joined mesh of a room is made of many parts that only happen to stand in
 * one place: legs, boards, cushions, bottles, the glass of a chandelier. When it breaks, every part falls by itself,
 * tumbles, and stays where it comes to rest until the next raid. Nothing new is drawn for it: the corners of the piece
 * are moved where they are, in the mesh of its room.
 */

/** What is shorter than this (metres) is a screw or a knob, and stays with what it sits on. */
const TINY = 0.045;
/** So many may move at a time. When there are more, the oldest lie down at once. */
const MOST = 240;
/** Nothing falls longer than so many seconds. */
const LAST = 6;
const GRAVITY = 11;
/** How much a box may lean (sine of the angle) and still press on the floor with a whole side instead of an edge. */
const SOFT = 0.12;
/** What lies on the floor and is at least this large (square metres) has things come to rest on top of it. */
const SLAB = 0.07;

/** Where pieces come from: a house full of furniture, or whatever stands about outdoors (`Yard`). */
export interface Home {
  name: string;
  data: Pick<HouseData, 'pieces' | 'boxes' | 'rows' | 'cases' | 'loose' | 'swaps'>;
  /** Hands out the corners of a piece for whoever moves them one by one. */
  take(row: number): { shape: THREE.BufferGeometry; first: number; count: number; home: Float32Array } | null;
  /** The pictures that are stuck on a piece. */
  stuck?(row: number): Sheet[];
}

/** A picture on a wall or on a piece of furniture: its corners in a mesh in the axes of the world, and where they belong. */
export interface Sheet {
  shape: THREE.BufferGeometry;
  corners: number[];
  home: Float32Array;
  faces: Float32Array;
}

/** One part of a kind of furniture, in the axes of the piece. */
export interface Part {
  /** Its corners, counted from the first one of the piece. */
  corners: Uint16Array;
  /** The box that fits it best: its middle, how it is turned, and half its size. */
  mid: THREE.Vector3;
  turn: THREE.Quaternion;
  half: THREE.Vector3;
}

/** Something that moves as one: a single part, or all that still hangs together. */
export interface Body {
  wreck: Wreck;
  parts: Part[];
  /** Where its middle belongs, how its box is turned there, and half the size of the box. */
  home: THREE.Vector3;
  axes: THREE.Quaternion;
  half: THREE.Vector3;
  /** Where its middle is, how fast it moves, how far it has turned since, and how fast it turns (radians a second). */
  p: THREE.Vector3;
  v: THREE.Vector3;
  q: THREE.Quaternion;
  w: THREE.Vector3;
  /** How high the floor under it is, and where somebody looked. */
  floor: number;
  seen: THREE.Vector2;
  /** Metres until it meets a wall. */
  free: number;
  /** How much the air holds it: leaves and paper sail. */
  air: number;
  age: number;
  /** For how long it has hardly moved. */
  calm: number;
  /** How often it has touched the floor, and how often it was pushed over because it stood on its edge. */
  hops: number;
  tips: number;
  /** Moves by plan instead of falling. Says whether it goes on; afterwards it falls, or rests if it is told to. */
  act: ((b: Body, dt: number) => boolean) | null;
  rests: boolean;
  /** It belongs where it is: nothing stirs it. */
  stands: boolean;
  /** Is it on the move? */
  on: boolean;
  /** Is called with every blow it takes: how fast it was. */
  onHit: ((b: Body, fast: number) => void) | null;
}

/** A piece whose corners are on the move. */
export interface Wreck {
  shape: THREE.BufferGeometry;
  first: number;
  count: number;
  /** Where its corners belong, and which way they face there. */
  home: Float32Array;
  faces: Int8Array;
  /** Its foot, how it stands, and its size. */
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  size: number;
  /** The pictures on it, and the part each of them is stuck on. */
  signs: { sheet: Sheet; part: Part }[];
  /** What still stands there in one piece. */
  rest: Body;
  touched: boolean;
}

/** What the wrecks need to know about the place they lie in. */
export interface Ground {
  /** How far one can see from a place in a direction, up to so many metres. */
  sight(from: THREE.Vector3, dir: THREE.Vector3, max: number): number;
}

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const low = new THREE.Vector3();
const q0 = new THREE.Quaternion();
const m0 = new THREE.Matrix4();

export class Wrecks {
  private kinds = new Map<Home, Map<number, Part[]>>();
  private all = new Map<Home, Map<number, Wreck>>();
  private moving: Body[] = [];
  private lying: Body[] = [];
  /** Lying things so large that others come to rest on them. */
  private slabs: Body[] = [];
  /** How large the meshes were before parts flew out of them. */
  private sizes = new Map<THREE.BufferGeometry, { box: THREE.Box3; ball: THREE.Sphere }>();

  constructor(private ground: Ground) {}

  /** How many things are on the move. */
  public get busy(): number {
    return this.moving.length;
  }

  /** The piece in this row, ready to be moved. Null while its room has not been built yet. */
  public take(house: Home, row: number): Wreck | null {
    const known = this.all.get(house)?.get(row);
    if (known) return known;
    const t = house.take(row);
    if (!t) return null;
    const [kind, x, y, z, qx, qy, qz, qw, size] = house.data.rows[row];
    const at = new THREE.Vector3(x, y, z);
    const turn = new THREE.Quaternion(qx, qy, qz, qw);
    let kinds = this.kinds.get(house);
    if (!kinds) this.kinds.set(house, (kinds = new Map()));
    let parts = kinds.get(kind);
    if (!parts) kinds.set(kind, (parts = takeApart(t, at, turn, size)));
    const normals = t.shape.getAttribute('normal').array as Int8Array;
    const wreck: Wreck = { ...t, faces: normals.slice(t.first * 4, (t.first + t.count) * 4), at, turn, size, signs: [], rest: null!, touched: false };
    for (const sheet of house.stuck?.(row) ?? []) wreck.signs.push({ sheet, part: bearer(sheet, parts, wreck) });
    wreck.rest = this.body(wreck, parts);
    if (!this.all.has(house)) this.all.set(house, new Map());
    this.all.get(house)!.set(row, wreck);
    if (!this.sizes.has(t.shape)) this.sizes.set(t.shape, { box: t.shape.boundingBox!.clone(), ball: t.shape.boundingSphere!.clone() });
    return wreck;
  }

  /** Some parts of a piece as one thing that moves. */
  private body(wreck: Wreck, parts: Part[]): Body {
    const { at, turn, size } = wreck;
    const home = new THREE.Vector3();
    const half = new THREE.Vector3();
    const axes = turn.clone();
    if (parts.length === 1) {
      home.copy(parts[0].mid);
      half.copy(parts[0].half);
      axes.multiply(parts[0].turn);
    } else {
      // The box round all of them, along the axes of the piece.
      v0.setScalar(Infinity);
      v1.setScalar(-Infinity);
      for (const p of parts) {
        reach(p, v2);
        v0.min(home.copy(p.mid).sub(v2));
        v1.max(home.copy(p.mid).add(v2));
      }
      home.copy(v0).lerp(v1, 0.5);
      half.subVectors(v1, v0).multiplyScalar(0.5);
    }
    home.multiplyScalar(size).applyQuaternion(turn).add(at);
    half.multiplyScalar(size);
    return {
      wreck, parts, home, axes, half,
      p: home.clone(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(),
      floor: NaN, seen: new THREE.Vector2(), free: Infinity, air: 0, age: 0, calm: 0, hops: 0, tips: 0, act: null, rests: false, stands: false, on: false, onHit: null
    };
  }

  /** It moves by a plan of its own. `stands`: then it is back where it belongs, and nothing stirs it. */
  public plan(b: Body, act: Body['act'], rests = true, stands = false): Body {
    this.release(b);
    return Object.assign(b, { act, rests, stands });
  }

  /** From now on it falls. */
  public release(b: Body): Body {
    const at = this.lying.indexOf(b);
    if (at >= 0) {
      this.lying.splice(at, 1);
      b.floor = NaN;
    }
    const slab = this.slabs.indexOf(b);
    if (slab >= 0) this.slabs.splice(slab, 1);
    if (!b.on) this.moving.push(b);
    b.on = true;
    b.age = b.calm = b.hops = b.tips = 0;
    b.act = null;
    b.rests = b.stands = false;
    // It is free as far as the next wall.
    v0.set(b.v.x, 0, b.v.z);
    const fast = v0.length();
    b.free = Infinity;
    if (fast > 0.3) {
      const far = this.ground.sight(b.p, v0.divideScalar(fast), 4);
      if (far < 4) b.free = far - 0.8 * width(b, v0);
    }
    while (this.moving.length > MOST) this.settle(this.moving[0]);
    return b;
  }

  /** Stops it where it is. */
  public halt(b: Body): void {
    if (!b.on) return;
    b.on = false;
    this.moving.splice(this.moving.indexOf(b), 1);
  }

  /** Some of its parts come off and are a thing of their own. */
  public loosen(b: Body, parts: Part[]): Body {
    b.parts = b.parts.filter((p) => !parts.includes(p));
    return this.follow(b, this.body(b.wreck, parts));
  }

  /** Some of its parts are gone for good: a new box for what is left. Only while it stands where it belongs. */
  public refit(b: Body): void {
    const { home, axes, half } = this.body(b.wreck, b.parts);
    b.home.copy(home);
    b.p.copy(home);
    b.axes.copy(axes);
    b.half.copy(half);
  }

  /** It comes apart: every part goes its own way, as fast as it was. */
  public split(b: Body): Body[] {
    this.halt(b);
    const out = b.parts.map((p) => this.follow(b, this.body(b.wreck, [p])));
    b.parts = [];
    return out;
  }

  /** What has just come off something moves as it did. */
  private follow(b: Body, one: Body): Body {
    v0.subVectors(one.home, b.home).applyQuaternion(b.q);
    one.p.copy(b.p).add(v0);
    one.q.copy(b.q);
    one.v.crossVectors(b.w, v0).add(b.v);
    one.w.copy(b.w);
    one.air = b.air;
    return one;
  }

  /** It is no more: all its corners go to one spot, so there is nothing left to draw. */
  public vanish(b: Body): void {
    this.halt(b);
    const { first, shape } = b.wreck;
    const at = shape.getAttribute('position').array as Float32Array;
    for (const { corners } of b.parts) for (const k of corners) b.home.toArray(at, (first + k) * 3);
    for (const { sheet, part } of b.wreck.signs) if (b.parts.includes(part)) hide(sheet);
    b.parts = [];
    this.touch(b.wreck);
  }

  /** Everything that lies about near a place gets a push: `power` metres a second in the middle. At most so many. */
  public stir(at: THREE.Vector3, radius: number, power: number, most: number): void {
    let n = 0;
    for (const b of [...this.lying]) {
      const d = b.p.distanceTo(at) - Math.min(b.half.x, b.half.y, b.half.z);
      if (d > radius) continue;
      const k = power * (1 - Math.max(0, d) / radius);
      if (k < 0.6) continue;
      b.v.subVectors(b.p, at).setY(0).normalize().multiplyScalar(k * rnd(0.3, 0.8)).setY(k * rnd(0.5, 1));
      b.w.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(3 * k);
      b.p.y += 0.02;
      this.release(b);
      if (++n >= most) return;
    }
  }

  /** What lies in a place falls on: whatever carried it is gone. */
  public rouse(there: (p: THREE.Vector3) => boolean): void {
    for (const b of this.moving) if (there(b.p)) b.floor = NaN;
    for (const b of this.lying.filter((one) => there(one.p))) {
      b.v.set(rnd(-0.3, 0.3), rnd(0, 0.3), rnd(-0.3, 0.3));
      b.w.set(rnd(-2, 2), rnd(-1, 1), rnd(-2, 2));
      this.release(b);
    }
  }

  public update(dt: number): void {
    if (this.moving.length) {
      // Small steps, or things fall through each other when a phone gets slow.
      const n = Math.min(4, Math.ceil(dt / 0.017));
      for (const b of [...this.moving]) {
        let goes = true;
        for (let i = 0; i < n && goes && b.on; i++) goes = this.step(b, Math.min(dt / n, 0.02));
        // It may have come apart with the last blow.
        if (!b.on) continue;
        if (!goes) this.lie(b);
        this.write(b);
      }
    }
    for (const list of this.all.values()) for (const w of list.values()) if (w.touched) this.send(w);
  }

  /** One step of the way. False: it has come to rest. */
  private step(b: Body, dt: number): boolean {
    const { p, v, q, w } = b;
    b.age += dt;
    if (b.act) {
      if (b.act(b, dt)) return true;
      b.act = null;
      return !b.rests;
    }
    if (b.air) {
      const slow = Math.exp(-b.air * dt);
      v.multiplyScalar(slow);
      w.multiplyScalar(Math.sqrt(slow));
    }
    v.y -= GRAVITY * dt;
    const far = Math.hypot(v.x, v.z) * dt;
    b.free -= far;
    if (b.free < 0 && far > 0) {
      b.free = Infinity;
      const fast = far / dt;
      v.x *= -0.35;
      v.z *= -0.35;
      if (fast > 1) b.onHit?.(b, fast);
      if (!b.on) return true;
    }
    p.addScaledVector(v, dt);
    const spin = w.length();
    if (spin > 25) w.multiplyScalar(25 / spin);
    if (spin > 0.01) q.premultiply(q0.setFromAxisAngle(v0.copy(w).divideScalar(spin), Math.min(25, spin) * dt)).normalize();
    const deep = lowest(b, low);
    const level = flat > 0.985;
    // A board on its edge is no friend of peace.
    const narrow = Math.min(b.half.getComponent((side + 1) % 3), b.half.getComponent((side + 2) % 3));
    const tall = deep > 1.3 * narrow;
    // Where it flies over a table or an edge, the floor is somewhere else.
    if (Number.isNaN(b.floor) || (v.y < 0 && Math.hypot(p.x - b.seen.x, p.z - b.seen.y) > 0.3)) this.look(b);
    if (p.y - deep > b.floor) return true;
    p.y = b.floor + deep;
    // The corner that touches the floor pushes back, and rubs.
    const k2 = Math.max(4e-4, (b.half.x ** 2 + b.half.y ** 2 + b.half.z ** 2) / 3);
    v1.crossVectors(w, low).add(v);
    if (v1.y < 0) {
      const hard = -v1.y;
      if (hard > 1.1) {
        b.hops++;
        b.onHit?.(b, hard);
        if (!b.on) return true;
      }
      const push = ((hard > 0.7 && b.hops < 4 ? 1.28 : 1) * hard) / (1 + (low.x * low.x + low.z * low.z) / k2);
      v.y += push;
      w.x -= (low.z * push) / k2;
      w.z += (low.x * push) / k2;
      v1.crossVectors(w, low).add(v).setY(0);
      const slides = v1.length();
      if (slides > 1e-4) {
        v1.divideScalar(slides);
        v2.crossVectors(low, v1);
        const hold = Math.min(0.55 * push, slides / (1 + v2.lengthSq() / k2));
        v.addScaledVector(v1, -hold);
        w.addScaledVector(v2, -hold / k2);
      }
    }
    // It rolls and topples freely, and calms down once it lies on a side.
    const rub = Math.exp(-(level && !tall ? 7 : 1.2) * dt);
    v.x *= rub;
    v.z *= rub;
    w.multiplyScalar(rub);
    b.calm = v.lengthSq() < 0.03 && w.lengthSq() < 0.12 ? b.calm + dt : 0;
    if (b.calm < 0.2 && b.age < LAST) return true;
    if (!level || !tall || narrow > 0.3 || b.tips > 2) return false;
    this.tip(b, deep, narrow);
    return true;
  }

  /** It stands on its edge. Not for long: over it goes, to the side where there is room. */
  private tip(b: Body, tall: number, narrow: number): void {
    b.tips++;
    b.calm = 0;
    b.age = Math.min(b.age, LAST - 1.5);
    const k = b.half.getComponent((side + 1) % 3) === narrow ? (side + 1) % 3 : (side + 2) % 3;
    const e = m0.makeRotationFromQuaternion(q0.multiplyQuaternions(b.q, b.axes)).elements;
    const to = v0.set(e[k * 4], 0, e[k * 4 + 2]).normalize();
    if (Math.random() < 0.5) to.negate();
    if (this.ground.sight(b.p, to, 1.6 * tall) < 1.5 * tall) to.negate();
    this.push(b, v1.copy(to), 1.15);
  }

  /** Gives it so much of a push that its middle just gets over its lower edge: `hard` 1 = barely. */
  public push(b: Body, to: THREE.Vector3, hard: number): void {
    const tall = lowest(b, low);
    const wide = width(b, to);
    const r2 = tall * tall + wide * wide;
    const k2 = (b.half.x ** 2 + b.half.y ** 2 + b.half.z ** 2) / 3;
    const fast = hard * Math.sqrt((2 * GRAVITY * (Math.sqrt(r2) - tall)) / (r2 + k2)) + 0.25;
    b.w.crossVectors(UP, to).multiplyScalar(fast);
    b.v.copy(to).multiplyScalar(fast * tall);
  }

  /** How high the floor is under a thing, or whatever solid stands or lies there. */
  private look(b: Body): void {
    const { p } = b;
    b.seen.set(p.x, p.z);
    const from = v0.set(p.x, Math.max(p.y, Number.isNaN(b.floor) ? -Infinity : Math.min(b.floor, p.y + 0.5)) + 0.05, p.z);
    b.floor = from.y - this.ground.sight(from, DOWN, 40);
    for (const s of this.slabs) {
      const top = s.p.y + lowest(s, v1);
      if (top <= b.floor || top > p.y + 0.1 || s === b) continue;
      // Is its middle over that one?
      v1.subVectors(p, s.p).applyQuaternion(q0.multiplyQuaternions(s.q, s.axes).invert());
      if (over(v1.x, s.half.x, v1.y, s.half.y, v1.z, s.half.z)) b.floor = top;
    }
  }

  /** It has come to rest: flat on one of its sides if it nearly is. */
  private lie(b: Body): void {
    this.halt(b);
    if (!b.parts.length) return;
    if (!b.rests) {
      flatten(b);
      b.p.y = b.floor + lowest(b, low);
      // No two lie at quite the same height, or their sides would flicker through each other.
      b.p.y += rnd(0, 0.008);
      const { x, y, z } = b.half;
      if (4 * Math.max(x * y, y * z, z * x) > SLAB && Math.min(x, y, z) < 0.12) this.slabs.push(b);
    }
    b.v.set(0, 0, 0);
    b.w.set(0, 0, 0);
    if (!b.stands) this.lying.push(b);
  }

  /** Puts something down that is still on its way. */
  private settle(b: Body): void {
    this.look(b);
    flatten(b, true);
    this.lie(b);
    this.write(b);
  }

  /** Moves the corners of a thing to where it is now. */
  public write(b: Body): void {
    const { wreck } = b;
    const { first, home, faces, shape } = wreck;
    const at = shape.getAttribute('position').array as Float32Array;
    const normal = shape.getAttribute('normal').array as Int8Array;
    const e = m0.makeRotationFromQuaternion(b.q).elements;
    const { x, y, z } = b.home;
    const px = b.p.x - e[0] * x - e[4] * y - e[8] * z;
    const py = b.p.y - e[1] * x - e[5] * y - e[9] * z;
    const pz = b.p.z - e[2] * x - e[6] * y - e[10] * z;
    for (const { corners } of b.parts) {
      for (let i = 0; i < corners.length; i++) {
        const k = corners[i];
        const hx = home[k * 3];
        const hy = home[k * 3 + 1];
        const hz = home[k * 3 + 2];
        const o = (first + k) * 3;
        at[o] = e[0] * hx + e[4] * hy + e[8] * hz + px;
        at[o + 1] = e[1] * hx + e[5] * hy + e[9] * hz + py;
        at[o + 2] = e[2] * hx + e[6] * hy + e[10] * hz + pz;
        const nx = faces[k * 4];
        const ny = faces[k * 4 + 1];
        const nz = faces[k * 4 + 2];
        const u = (first + k) * 4;
        normal[u] = e[0] * nx + e[4] * ny + e[8] * nz;
        normal[u + 1] = e[1] * nx + e[5] * ny + e[9] * nz;
        normal[u + 2] = e[2] * nx + e[6] * ny + e[10] * nz;
      }
    }
    for (const { sheet, part } of wreck.signs) if (b.parts.includes(part)) carry(sheet, m0, px, py, pz);
    // What has left its room is still drawn with it.
    const r = b.half.length();
    const ball = shape.boundingSphere!;
    ball.radius = Math.max(ball.radius, ball.center.distanceTo(b.p) + r);
    const box = shape.boundingBox!;
    box.min.min(v0.copy(b.p).subScalar(r));
    box.max.max(v0.copy(b.p).addScalar(r));
    this.touch(wreck);
  }

  private touch(w: Wreck): void {
    w.touched = true;
  }

  /** Hands the graphics chip what has changed. */
  private send(w: Wreck): void {
    w.touched = false;
    for (const [name, n] of [['position', 3], ['normal', 4]] as const) {
      const a = w.shape.getAttribute(name) as THREE.BufferAttribute;
      a.addUpdateRange(w.first * n, w.count * n);
      a.needsUpdate = true;
    }
  }

  /** Everything is whole again. */
  public clear(): void {
    for (const list of this.all.values()) {
      for (const w of list.values()) {
        (w.shape.getAttribute('position').array as Float32Array).set(w.home, w.first * 3);
        (w.shape.getAttribute('normal').array as Int8Array).set(w.faces, w.first * 4);
        this.send(w);
        for (const { sheet } of w.signs) carry(sheet, m0.identity(), 0, 0, 0);
      }
      list.clear();
    }
    for (const [g, { box, ball }] of this.sizes) {
      g.boundingBox!.copy(box);
      g.boundingSphere!.copy(ball);
    }
    this.sizes.clear();
    this.moving.length = this.lying.length = this.slabs.length = 0;
  }
}

/** Is a point over a thing that lies on one of its sides? The thinnest way through it does not count. */
function over(x: number, hx: number, y: number, hy: number, z: number, hz: number): boolean {
  const thin = Math.min(hx, hy, hz);
  return (hx === thin || Math.abs(x) < hx) && (hy === thin || Math.abs(y) < hy) && (hz === thin || Math.abs(z) < hz);
}

/** How far it reaches from its middle in some direction. */
function width(b: Body, d: THREE.Vector3): number {
  const e = m0.makeRotationFromQuaternion(q0.multiplyQuaternions(b.q, b.axes)).elements;
  let sum = 0;
  for (let k = 0; k < 3; k++) sum += b.half.getComponent(k) * Math.abs(e[k * 4] * d.x + e[k * 4 + 1] * d.y + e[k * 4 + 2] * d.z);
  return sum;
}

/** How well the thing that `lowest` was asked about stands on one of its sides: 1 = quite straight. And which way that is through its box. */
let flat = 0;
let side = 0;

/** The way from its middle to the corner that is lowest, and how much lower that is. Lying nearly flat, it is the middle of that side. */
function lowest(b: Body, out: THREE.Vector3): number {
  const e = m0.makeRotationFromQuaternion(q0.multiplyQuaternions(b.q, b.axes)).elements;
  out.set(0, 0, 0);
  let deep = 0;
  flat = 0;
  for (let k = 0; k < 3; k++) {
    const h = b.half.getComponent(k);
    const y = e[k * 4 + 1];
    if (Math.abs(y) > flat) {
      flat = Math.abs(y);
      side = k;
    }
    const s = -h * Math.max(-1, Math.min(1, y / SOFT));
    out.x += e[k * 4] * s;
    out.y += y * s;
    out.z += e[k * 4 + 2] * s;
    deep += Math.abs(y) * h;
  }
  return deep;
}

/** Turns a thing the last bit until one of its sides lies on the floor, or all the way. */
function flatten(b: Body, all = false): void {
  const e = m0.makeRotationFromQuaternion(q0.multiplyQuaternions(b.q, b.axes)).elements;
  let best = 0;
  for (let k = 1; k < 3; k++) if (Math.abs(e[k * 4 + 1]) > Math.abs(e[best * 4 + 1])) best = k;
  v0.set(e[best * 4], e[best * 4 + 1], e[best * 4 + 2]);
  if (v0.y < 0) v0.negate();
  if (all || v0.y > 0.95) b.q.premultiply(q0.setFromUnitVectors(v0, UP)).normalize();
}

/** Half the size of the box along the axes of the piece that holds a turned part. */
function reach(p: Part, out: THREE.Vector3): THREE.Vector3 {
  const e = m0.makeRotationFromQuaternion(p.turn).elements;
  const { x, y, z } = p.half;
  return out.set(
    Math.abs(e[0]) * x + Math.abs(e[4]) * y + Math.abs(e[8]) * z,
    Math.abs(e[1]) * x + Math.abs(e[5]) * y + Math.abs(e[9]) * z,
    Math.abs(e[2]) * x + Math.abs(e[6]) * y + Math.abs(e[10]) * z
  );
}

// ---------------------------------------------------------------- the pictures on it

/** The part a picture is stuck on: the nearest one. */
function bearer(sheet: Sheet, parts: Part[], { at, turn, size }: Wreck): Part {
  const mid = new THREE.Vector3();
  const n = sheet.home.length;
  for (let i = 0; i < n; i += 3) mid.add(v0.fromArray(sheet.home, i));
  mid.multiplyScalar(3 / n).sub(at).applyQuaternion(turn.clone().invert()).divideScalar(size);
  let best = parts[0];
  let near = Infinity;
  for (const p of parts) {
    const d = v0.subVectors(mid, p.mid).applyQuaternion(q0.copy(p.turn).invert());
    const gap = Math.hypot(Math.max(0, Math.abs(d.x) - p.half.x), Math.max(0, Math.abs(d.y) - p.half.y), Math.max(0, Math.abs(d.z) - p.half.z));
    if (gap >= near) continue;
    near = gap;
    best = p;
  }
  return best;
}

/** A picture goes where its part went: turned by `turn`, then moved. */
function carry({ shape, corners, home, faces }: Sheet, turn: THREE.Matrix4, x: number, y: number, z: number): void {
  const at = shape.getAttribute('position');
  const normal = shape.getAttribute('normal');
  corners.forEach((k, i) => {
    v0.fromArray(home, i * 3).applyMatrix4(turn);
    at.setXYZ(k, v0.x + x, v0.y + y, v0.z + z);
    v0.fromArray(faces, i * 3).applyMatrix4(turn);
    normal.setXYZ(k, v0.x, v0.y, v0.z);
  });
  at.needsUpdate = normal.needsUpdate = true;
}

function hide({ shape, corners, home }: Sheet): void {
  const at = shape.getAttribute('position');
  for (const k of corners) at.setXYZ(k, home[0], home[1], home[2]);
  at.needsUpdate = true;
}

// ---------------------------------------------------------------- what a piece is made of

/** Finds the parts of a piece: what hangs together through its triangles, or meets in one corner. */
function takeApart({ shape, first, count, home }: { shape: THREE.BufferGeometry; first: number; count: number; home: Float32Array }, at: THREE.Vector3, turn: THREE.Quaternion, size: number): Part[] {
  const up = new Uint16Array(count);
  for (let i = 0; i < count; i++) up[i] = i;
  const root = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  // Where two pictures meet on it, corners lie there twice.
  const met = new Map<number, number>();
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [0, 1, 2].map((k) => Math.round((home[i * 3 + k] - at.getComponent(k)) * 2000) + 16384);
    const key = (x * 32768 + y) * 32768 + z;
    const j = met.get(key);
    if (j === undefined) met.set(key, i);
    else up[root(i)] = root(j);
  }
  const index = shape.index!.array;
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] - first;
    if (a < 0 || a >= count) continue;
    const r = root(a);
    up[root(index[t + 1] - first)] = r;
    up[root(index[t + 2] - first)] = root(r);
  }
  const lists = new Map<number, number[]>();
  for (let i = 0; i < count; i++) {
    const r = root(i);
    const list = lists.get(r);
    if (list) list.push(i);
    else lists.set(r, [i]);
  }
  // In the axes of the piece.
  const own = new Float32Array(count * 3);
  const back = turn.clone().invert();
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) v.fromArray(home, i * 3).sub(at).applyQuaternion(back).divideScalar(size).toArray(own, i * 3);
  const parts = [...lists.values()].map((list) => ({ list, ...fit(own, list) }));
  // Screws, knobs and what is only painted on: they stay with whatever they touch.
  const small = (p: (typeof parts)[number]): boolean => Math.max(p.half.x, p.half.y, p.half.z) * 2 < TINY || p.list.length <= 4;
  const large = parts.filter((p) => !small(p));
  const stay = new Set(parts);
  for (const p of parts) {
    if (!small(p)) continue;
    let near = 0.03;
    let best: (typeof parts)[number] | null = null;
    for (const o of large) {
      const d = v.subVectors(p.mid, o.mid).applyQuaternion(o.turn.clone().invert());
      const gap = Math.hypot(Math.max(0, Math.abs(d.x) - o.half.x), Math.max(0, Math.abs(d.y) - o.half.y), Math.max(0, Math.abs(d.z) - o.half.z));
      if (gap >= near) continue;
      near = gap;
      best = o;
    }
    if (!best) continue;
    best.list.push(...p.list);
    stay.delete(p);
  }
  // The brim of a hat, the label of a bottle: what sits inside something that is not large itself.
  const long = (p: (typeof parts)[number]): number => 2 * Math.max(p.half.x, p.half.y, p.half.z);
  for (const p of large.sort((a, b) => a.half.x * a.half.y * a.half.z - b.half.x * b.half.y * b.half.z)) {
    if (long(p) > 0.36) continue;
    const o = large.find((o) => {
      if (o === p || !stay.has(o) || long(o) > 0.5 || o.half.x * o.half.y * o.half.z < p.half.x * p.half.y * p.half.z) return false;
      v.subVectors(p.mid, o.mid).applyQuaternion(o.turn.clone().invert());
      return Math.abs(v.x) < o.half.x + 0.025 && Math.abs(v.y) < o.half.y + 0.025 && Math.abs(v.z) < o.half.z + 0.025;
    });
    if (!o) continue;
    o.list.push(...p.list);
    Object.assign(o, fit(own, o.list));
    stay.delete(p);
  }
  return [...stay].map(({ list, mid, turn, half }) => ({ corners: Uint16Array.from(list.sort((a, b) => a - b)), mid, turn, half }));
}

/** The box round some corners: along the axes of the piece, or along their own where that one is much smaller, as for a slanted leg. */
function fit(at: Float32Array, list: number[]): Omit<Part, 'corners'> {
  const straight = box(at, list, new THREE.Matrix4());
  const bulk = (p: Omit<Part, 'corners'>): number => p.half.x * p.half.y * p.half.z;
  if (list.length < 8) return straight;
  const own = box(at, list, main(at, list));
  return bulk(own) < 0.5 * bulk(straight) ? own : straight;
}

/** The box round some corners along the axes of a rotation. */
function box(at: Float32Array, list: number[], axes: THREE.Matrix4): Omit<Part, 'corners'> {
  const e = axes.elements;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const i of list) {
    for (let k = 0; k < 3; k++) {
      const d = at[i * 3] * e[k * 4] + at[i * 3 + 1] * e[k * 4 + 1] + at[i * 3 + 2] * e[k * 4 + 2];
      if (d < min[k]) min[k] = d;
      if (d > max[k]) max[k] = d;
    }
  }
  const mid = new THREE.Vector3(...min).add(new THREE.Vector3(...max)).multiplyScalar(0.5);
  // Even a sheet of paper has two sides.
  const half = new THREE.Vector3(...max).sub(new THREE.Vector3(...min)).multiplyScalar(0.5).max(new THREE.Vector3(0.003, 0.003, 0.003));
  return { mid: mid.applyMatrix4(axes), turn: new THREE.Quaternion().setFromRotationMatrix(axes), half };
}

/** The directions in which some corners are spread the most and the least. */
function main(at: Float32Array, list: number[]): THREE.Matrix4 {
  const m = [0, 0, 0];
  for (const i of list) for (let k = 0; k < 3; k++) m[k] += at[i * 3 + k] / list.length;
  // How they vary together: a symmetric 3 by 3 table, turned until only its diagonal is left (Jacobi).
  const a = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const i of list) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) a[r][c] += (at[i * 3 + r] - m[r]) * (at[i * 3 + c] - m[c]);
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let round = 0; round < 8; round++) {
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(a[p][q]) < 1e-12) continue;
      const t = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]);
      const c = Math.cos(t);
      const s = Math.sin(t);
      for (let k = 0; k < 3; k++) [a[k][p], a[k][q]] = [c * a[k][p] - s * a[k][q], s * a[k][p] + c * a[k][q]];
      for (let k = 0; k < 3; k++) [a[p][k], a[q][k]] = [c * a[p][k] - s * a[q][k], s * a[p][k] + c * a[q][k]];
      for (let k = 0; k < 3; k++) [v[k][p], v[k][q]] = [c * v[k][p] - s * v[k][q], s * v[k][p] + c * v[k][q]];
    }
  }
  const x = new THREE.Vector3(v[0][0], v[1][0], v[2][0]).normalize();
  const y = new THREE.Vector3(v[0][1], v[1][1], v[2][1]).normalize();
  return new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y));
}
