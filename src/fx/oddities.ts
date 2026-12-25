import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { isShade } from '../engine/detail';
import { Effects } from './effects';
import { Film } from './sheet';
import { Tile } from './sprites';

/** What the odd parts of a gun look like when they do their tricks. */

const a0 = new THREE.Vector3();
const b0 = new THREE.Vector3();
const c0 = new THREE.Vector3();
const side = new THREE.Vector3();
const up = new THREE.Vector3();
const m4 = new THREE.Matrix4();
const q0 = new THREE.Quaternion();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const s0 = new THREE.Vector3();
const turn = new THREE.Euler(0, 0, 0, 'YXZ');
const col = new THREE.Color();
const AHEAD = new THREE.Vector3(0, 0, 1);
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

/** Sets `side` and `up` square to a direction. */
function square(dir: THREE.Vector3): void {
  side.crossVectors(dir, up.set(0, 1, 0));
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize();
  up.crossVectors(side, dir);
}

/** One sees what the horn has to say. `power` 0..1: a shot out of many, or one that counts. */
export function toot(fx: Effects, at: THREE.Vector3, dir: THREE.Vector3, power: number): void {
  const n = power > 0.6 ? 3 : 1;
  for (let i = 0; i < n; i++) {
    a0.copy(at).addScaledVector(dir, 0.15 + 0.25 * i);
    fx.put(a0, b0.copy(dir).multiplyScalar(13 - 2 * i), { life: 0.32 + 0.1 * power, wait: 0.05 * i, size: 0.16, grow: 1.6 + 1.6 * power, color: i % 2 ? '#ff5a4a' : '#ffe2a0', bright: 1.5 + 0.8 * power, light: 1, tile: Tile.Shock });
  }
  if (power > 0.6) fx.wave(a0.copy(at).addScaledVector(dir, 1.6), 4 + 3 * power, 0.4 * power, 0.24);
}

/** The dragon breathes out. */
export function breathe(fx: Effects, at: THREE.Vector3, dir: THREE.Vector3, power: number): void {
  const n = Math.max(1, Math.round((2 + 5 * power) * fx.much));
  square(dir);
  for (let i = 0; i < n; i++) {
    a0.copy(at).addScaledVector(dir, rnd(0.05, 0.6));
    b0.copy(dir).multiplyScalar(rnd(8, 15)).addScaledVector(side, rnd(-1.7, 1.7)).addScaledVector(up, rnd(-1.2, 1.4));
    fx.flame(a0, b0, rnd(0.24, 0.42));
  }
  fx.blink(a0.copy(at).addScaledVector(dir, 2), '#ff8a3a', 8 + 6 * power, 0.14);
}

/** Somebody burns a little. */
export function smoulder(fx: Effects, at: THREE.Vector3, size: number): void {
  for (let i = 0; i < 2; i++) fx.flame(a0.set(at.x + rnd(-0.3, 0.3) * size, at.y + rnd(-0.5, 0.4) * size, at.z + rnd(-0.3, 0.3) * size), b0.set(0, rnd(0.6, 1.6), 0), rnd(0.12, 0.22) * size);
}

/** Steam from under the wool, and now and then a bit of the wool. */
export function puff(fx: Effects, at: THREE.Vector3, dir: THREE.Vector3): void {
  fx.put(at, b0.copy(dir).multiplyScalar(1.4).setY(0.7), { life: rnd(0.6, 1), size: 0.18, grow: 0.5, color: '#eef2f4', alpha: 0.34, film: Film.Puff, from: 0.1, drag: 2 });
  if (Math.random() < 0.35) fx.chip(at, b0.copy(dir).multiplyScalar(2).add(c0.set(rnd(-1, 1), rnd(0.8, 2), rnd(-1, 1))), 0.012, 0.012, 0.02, ['#d8433c', '#f0e2c4', '#3f8f8a'][Math.floor(Math.random() * 3)], 1.4);
}

/** A shot that the crystal ball has talked round: it leaves along `aim`, and ends at `to` all the same. */
export function curve(fx: Effects, from: THREE.Vector3, aim: THREE.Vector3, to: THREE.Vector3): void {
  const d = from.distanceTo(to);
  if (d < 1.5) return;
  const mid = new THREE.Vector3().copy(from).addScaledVector(aim, d * 0.55);
  const at = (u: number, out: THREE.Vector3): THREE.Vector3 => out.copy(from).multiplyScalar((1 - u) ** 2).addScaledVector(mid, 2 * u * (1 - u)).addScaledVector(to, u * u);
  const n = Math.round(THREE.MathUtils.clamp(d / 1.6, 5, 14));
  a0.copy(from);
  for (let i = 1; i <= n; i++) {
    at(i / n, b0);
    fx.reach(a0, b0, i % 2 ? '#b27bff' : '#8f6bff', 0.075, 0.17, 0.012 * i, 5);
    if (Math.random() < 0.45) fx.put(b0, c0.set(rnd(-0.4, 0.4), rnd(0, 0.6), rnd(-0.4, 0.4)), { life: rnd(0.25, 0.6), wait: 0.012 * i, size: rnd(0.07, 0.16), color: i % 3 ? '#d9b8ff' : '#8fe8ff', bright: 6, light: 1, tile: Tile.Star, spin: rnd(-5, 5) });
    a0.copy(b0);
  }
  fx.star(to, 0.55, '#c9a0ff', 0.2);
}

/** A shot that turns on its way, like the thing it came out of. */
export function spiral(fx: Effects, from: THREE.Vector3, to: THREE.Vector3): void {
  side.subVectors(to, from);
  const d = side.length();
  if (d < 1.2) return;
  const dir = side.clone().divideScalar(d);
  square(dir);
  const long = Math.min(d, 19);
  const n = Math.round(long * 3.2 * fx.much) + 4;
  const start = rnd(0, 6.283);
  const at = (u: number, out: THREE.Vector3): THREE.Vector3 => {
    const w = start + u * long * 3;
    const r = 0.03 + 0.1 * Math.min(1, (u * long) / 2.5);
    return out.copy(from).addScaledVector(dir, u * long).addScaledVector(side, Math.cos(w) * r).addScaledVector(up, Math.sin(w) * r);
  };
  at(0, a0);
  for (let i = 1; i <= n; i++) {
    at(i / n, b0);
    fx.reach(a0, b0, '#ffb45a', 0.035, 0.16, 0.05 * (i / n), 4.5 * (1 - 0.6 * (i / n)));
    a0.copy(b0);
  }
}

/** The hole on the far side: everything flies out along the shot. */
export function drilled(fx: Effects, at: THREE.Vector3, dir: THREE.Vector3): void {
  fx.sparks(at, dir, Math.ceil(9 * fx.much), 3, 11, 0.5, '#ffd08a', 9, 0.02, 0.4);
  for (let i = 0; i < 3; i++) fx.chip(at, b0.copy(dir).multiplyScalar(rnd(2, 5)).add(c0.set(rnd(-1, 1), rnd(0, 2), rnd(-1, 1))), rnd(0.02, 0.05), rnd(0.02, 0.04), rnd(0.02, 0.05), '#8d8578', 1.6);
}

/** Paper in all colours, and a star: he is out of his box. */
export function surprise(fx: Effects, at: THREE.Vector3): void {
  fx.star(at, 2.4, '#ffe27a', 0.4);
  const n = Math.round(26 * fx.much) + 6;
  for (let i = 0; i < n; i++) fx.chip(at, a0.set(rnd(-6, 6), rnd(3, 10), rnd(-6, 6)), rnd(0.04, 0.09), 0.004, rnd(0.04, 0.09), ['#ff4a4a', '#ffd23a', '#3ac6b8', '#7a5cff', '#fff4dc'][i % 5], rnd(1.6, 3));
}

/** Bread, mostly. */
export function crumbs(fx: Effects, at: THREE.Vector3): void {
  for (let i = 0; i < 9; i++) fx.chip(at, a0.set(rnd(-1, 1), rnd(0.4, 1.8), rnd(-1, 1)), rnd(0.01, 0.024), rnd(0.008, 0.016), rnd(0.01, 0.024), i % 4 ? '#e0b36a' : i % 8 ? '#e58a8a' : '#6fae4a', rnd(0.9, 1.6));
}

/** Somebody in the audience throws roses. */
export function roses(fx: Effects, at: THREE.Vector3): void {
  for (let i = 0; i < 14; i++) fx.chip(a0.set(at.x + rnd(-1.4, 1.4), at.y + rnd(1.6, 2.6), at.z + rnd(-1.4, 1.4)), b0.set(rnd(-0.8, 0.8), rnd(-0.5, 0.8), rnd(-0.8, 0.8)), rnd(0.04, 0.07), 0.008, rnd(0.04, 0.07), i % 5 ? '#d81f3a' : '#3f9a4a', rnd(1.6, 2.6));
}

function tint(g: THREE.BufferGeometry, color: string, bright = 1): THREE.BufferGeometry {
  const c = new THREE.Color(color).multiplyScalar(bright);
  const n = g.getAttribute('position').count;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(out, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return g;
}

export type BitKind = 'note' | 'coin' | 'bubble' | 'heart';

interface Bit {
  kind: BitKind;
  p: THREE.Vector3;
  v: THREE.Vector3;
  age: number;
  life: number;
  size: number;
  color: THREE.Color;
  gravity: number;
  drag: number;
  /** Radians a second, and the axis of what tumbles. */
  spin: number;
  axis: THREE.Vector3;
  phase: number;
}

const MOST = 40;

/** An eighth note, 1 high, its head at the origin. */
function noteShape(): THREE.BufferGeometry {
  const head = new THREE.Shape().absellipse(0, 0, 0.21, 0.155, 0, Math.PI * 2, false, 0.35);
  const stem = new THREE.Shape().moveTo(0.145, 0.03).lineTo(0.2, 0.03).lineTo(0.2, 0.86).lineTo(0.145, 0.86);
  const flag = new THREE.Shape().moveTo(0.145, 0.86).bezierCurveTo(0.22, 0.66, 0.5, 0.62, 0.38, 0.26).bezierCurveTo(0.42, 0.48, 0.26, 0.52, 0.145, 0.6);
  return tint(new THREE.ShapeGeometry([head, stem, flag], 7), '#ffffff');
}

function coinShape(): THREE.BufferGeometry {
  const face = (z: number): THREE.BufferGeometry[] => [tint(new THREE.CircleGeometry(0.5, 14).translate(0, 0, z), '#b8791c'), tint(new THREE.CircleGeometry(0.38, 14).translate(0, 0, z * 1.4), '#ffd257', 1.2)];
  return mergeGeometries([...face(0.02), ...face(-0.02)])!;
}

function bubbleShape(): THREE.BufferGeometry {
  return mergeGeometries([tint(new THREE.RingGeometry(0.42, 0.5, 18), '#bfeaff', 1.3), tint(new THREE.CircleGeometry(0.42, 14).translate(0, 0, -0.01), '#5fb8e8', 0.45), tint(new THREE.CircleGeometry(0.09, 8).translate(-0.17, 0.18, 0.01), '#ffffff', 1.6)])!;
}

/** As one sees them on every telephone. */
function heartShape(): THREE.BufferGeometry {
  const heart = (k: number): THREE.Shape => new THREE.Shape().moveTo(0, -0.5 * k).bezierCurveTo(-0.62 * k, -0.06 * k, -0.6 * k, 0.5 * k, -0.27 * k, 0.5 * k).bezierCurveTo(-0.1 * k, 0.5 * k, 0, 0.38 * k, 0, 0.26 * k).bezierCurveTo(0, 0.38 * k, 0.1 * k, 0.5 * k, 0.27 * k, 0.5 * k).bezierCurveTo(0.6 * k, 0.5 * k, 0.62 * k, -0.06 * k, 0, -0.5 * k);
  return mergeGeometries([tint(new THREE.ShapeGeometry(heart(1.22), 8), '#ffffff', 1.3), tint(new THREE.ShapeGeometry(heart(1), 8).translate(0, 0, 0.01), '#ff2f6e', 1.5)])!;
}

/** Small things that fly about: notes, coins, bubbles, hearts. Coins tumble, everything else faces the eye. */
export class Bits {
  private list: Bit[] = [];
  private meshes = new Map<BitKind, THREE.InstancedMesh>();

  constructor(private scene: THREE.Object3D) {}

  private mesh(kind: BitKind): THREE.InstancedMesh {
    let m = this.meshes.get(kind);
    if (m) return m;
    const paint = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: kind === 'bubble', opacity: kind === 'bubble' ? 0.75 : 1, depthWrite: kind !== 'bubble' });
    m = new THREE.InstancedMesh({ note: noteShape, coin: coinShape, bubble: bubbleShape, heart: heartShape }[kind](), paint, MOST);
    m.setColorAt(0, col.set('#fff'));
    m.frustumCulled = false;
    m.count = 0;
    m.visible = false;
    this.scene.add(m);
    this.meshes.set(kind, m);
    return m;
  }

  private add(b: Omit<Bit, 'age' | 'axis' | 'phase'>): void {
    if (this.list.length > 90) this.list.shift();
    this.list.push({ ...b, age: 0, axis: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), phase: rnd(0, 6.283) });
  }

  /** `k` 0..1: how high it is. */
  public note(at: THREE.Vector3, k: number, size = 0.24): void {
    this.add({ kind: 'note', p: at.clone(), v: new THREE.Vector3(rnd(-0.7, 0.7), rnd(1.1, 1.9), rnd(-0.7, 0.7)), life: rnd(0.8, 1.2), size: size * (0.8 + 0.5 * k), color: new THREE.Color().setHSL(0.15 - 0.15 * k, 1, 0.55).multiplyScalar(1.5), gravity: -0.4, drag: 1.2, spin: rnd(4, 7) });
  }

  public coins(at: THREE.Vector3, n: number): void {
    for (let i = 0; i < n; i++) this.add({ kind: 'coin', p: at.clone(), v: new THREE.Vector3(rnd(-1.6, 1.6), rnd(2.4, 4.6), rnd(-1.6, 1.6)), life: rnd(0.8, 1.3), size: rnd(0.07, 0.11), color: new THREE.Color(1.15, 1.1, 1), gravity: 11, drag: 0.4, spin: rnd(9, 18) });
  }

  public bubbles(at: THREE.Vector3, n: number): void {
    for (let i = 0; i < n; i++) this.add({ kind: 'bubble', p: at.clone().add(a0.set(rnd(-0.05, 0.05), 0, rnd(-0.05, 0.05))), v: new THREE.Vector3(rnd(-0.6, 0.6), rnd(0.7, 1.6), rnd(-0.6, 0.6)), life: rnd(0.7, 1.4), size: rnd(0.035, 0.1), color: new THREE.Color(1, 1, 1), gravity: -0.5, drag: 1.4, spin: 0 });
  }

  /** `wide`: metres round the place. */
  public hearts(at: THREE.Vector3, n: number, wide = 0.15): void {
    for (let i = 0; i < n; i++) this.add({ kind: 'heart', p: at.clone().add(a0.set(rnd(-wide, wide), rnd(-wide, wide) * 0.6, rnd(-wide, wide))), v: new THREE.Vector3(rnd(-0.5, 0.5), rnd(1, 2.4), rnd(-0.5, 0.5)), life: rnd(0.8, 1.4), size: rnd(0.12, 0.24), color: new THREE.Color(1, 1, 1), gravity: -0.6, drag: 1.1, spin: rnd(3, 6) });
  }

  /** `eye`: how the camera is turned. */
  public update(dt: number, yaw: number, pitch: number): void {
    if (!this.list.length && !this.meshes.size) return;
    const eye = q0.setFromEuler(turn.set(pitch, yaw, 0));
    const n: Record<BitKind, number> = { note: 0, coin: 0, bubble: 0, heart: 0 };
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      if ((b.age += dt) >= b.life) {
        this.list.splice(i, 1);
        continue;
      }
      if (n[b.kind] >= MOST) continue;
      b.v.multiplyScalar(Math.exp(-b.drag * dt));
      b.v.y -= b.gravity * dt;
      b.p.addScaledVector(b.v, dt);
      const k = b.age / b.life;
      // Pops up, stays, and is gone.
      const size = b.size * Math.min(1, b.age * 14) * (b.kind === 'bubble' ? (k > 0.92 ? 1.35 : 1) : Math.min(1, (1 - k) * 5));
      if (b.kind === 'coin') q1.setFromAxisAngle(b.axis, b.phase + b.spin * b.age);
      else q1.copy(eye).multiply(q2.setFromAxisAngle(AHEAD, b.kind === 'note' || b.kind === 'heart' ? 0.3 * Math.sin(b.phase + b.spin * b.age) : 0));
      const m = this.mesh(b.kind);
      m.setMatrixAt(n[b.kind], m4.compose(b.p, q1, s0.setScalar(size)));
      m.setColorAt(n[b.kind]++, b.color);
    }
    this.meshes.forEach((m, kind) => {
      m.count = n[kind];
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor!.needsUpdate = true;
    });
  }

  public dispose(): void {
    this.meshes.forEach((m) => {
      this.scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.dispose();
    });
  }
}

/** The arrow of a weathercock, golden, on the ground in front of somebody's feet. It points along -Z. */
export class Vane {
  private mesh: THREE.Mesh;
  private size = 0;
  private yaw = 0;
  private clock = 0;

  constructor(private scene: THREE.Object3D) {
    const arrow = (grow: number): THREE.BufferGeometry => {
      const w = grow;
      const s = new THREE.Shape()
        .moveTo(0, 0.52 + 1.7 * w).lineTo(0.2 + w, 0.14 - w).lineTo(0.05 + w, 0.2 - w)
        .lineTo(0.05 + w, -0.2 + w).lineTo(0.19 + w, -0.34 + w).lineTo(0.19 + w, -0.54 - w).lineTo(0, -0.38 - w)
        .lineTo(-0.19 - w, -0.54 - w).lineTo(-0.19 - w, -0.34 + w).lineTo(-0.05 - w, -0.2 + w)
        .lineTo(-0.05 - w, 0.2 - w).lineTo(-0.2 - w, 0.14 - w);
      return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
    };
    const g = mergeGeometries([tint(arrow(0.035), '#3a2408'), tint(arrow(0).translate(0, 0.004, 0), '#ffffff')])!;
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** `prey`: whom it shows, or nobody. `near` 0..1: how close they are. */
  public update(dt: number, feet: THREE.Vector3, prey: THREE.Vector3 | null, near: number, ground: (x: number, z: number, y: number) => number): void {
    this.clock += dt * (1 + 9 * near);
    this.size += ((prey ? 1 : 0) - this.size) * (1 - Math.exp(-9 * dt));
    this.mesh.visible = this.size > 0.03;
    if (!this.mesh.visible) return;
    if (prey) {
      const goal = Math.atan2(-(prey.x - feet.x), -(prey.z - feet.z));
      this.yaw += Math.atan2(Math.sin(goal - this.yaw), Math.cos(goal - this.yaw)) * (1 - Math.exp(-12 * dt));
    }
    // It lies on the slope in front of the feet.
    const x = -Math.sin(this.yaw);
    const z = -Math.cos(this.yaw);
    const high = (far: number): number => {
      const y = ground(feet.x + x * far, feet.z + z * far, feet.y + 0.5);
      return Math.abs(y - feet.y) > 0.55 ? feet.y : y;
    };
    const y0 = high(0.7);
    const y1 = high(1.5);
    this.mesh.position.set(feet.x + x * 1.1, (y0 + y1) / 2 + 0.05, feet.z + z * 1.1);
    this.mesh.rotation.set(Math.atan2(y1 - y0, 0.8), this.yaw, 0, 'YXZ');
    this.mesh.scale.setScalar(this.size * (0.8 + 0.35 * near) * (1 + 0.07 * Math.sin(this.clock * 3)));
    (this.mesh.material as THREE.MeshBasicMaterial).color.set('#ffc22e').lerp(col.set('#ff3a1a'), near).multiplyScalar(1.35);
  }

  public dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/** A golden frame with red curtains, 2 wide and 2 high. */
function stage(): THREE.BufferGeometry {
  const gold = new THREE.Shape().moveTo(-1.06, -1.04).lineTo(1.06, -1.04).lineTo(1.06, 1.04).lineTo(-1.06, 1.04);
  gold.holes.push(new THREE.Path().moveTo(-0.95, -0.97).lineTo(-0.95, 0.96).lineTo(0.95, 0.96).lineTo(0.95, -0.97));
  const crest = new THREE.Shape().moveTo(-0.34, 1.04).quadraticCurveTo(0, 1.26, 0.34, 1.04);
  const drape = (k: number): THREE.Shape => new THREE.Shape().moveTo(0.95 * k, 0.96).lineTo(0.28 * k, 0.96).bezierCurveTo(0.42 * k, 0.5, 0.74 * k, 0.2, 0.83 * k, -0.08).bezierCurveTo(0.76 * k, -0.4, 0.72 * k, -0.7, 0.68 * k, -0.97).lineTo(0.95 * k, -0.97);
  const cord = (k: number): THREE.Shape => new THREE.Shape().moveTo(0.95 * k, -0.02).lineTo(0.8 * k, -0.05).lineTo(0.8 * k, -0.12).lineTo(0.95 * k, -0.09);
  const top = new THREE.Shape().moveTo(-0.95, 0.96);
  for (let i = 0; i < 5; i++) top.quadraticCurveTo(-0.95 + 0.38 * (i + 0.5), 0.5, -0.95 + 0.38 * (i + 1), 0.8);
  top.lineTo(0.95, 0.96);
  return mergeGeometries([
    tint(new THREE.ShapeGeometry([drape(-1), drape(1)], 8), '#a80f22', 1.25),
    tint(new THREE.ShapeGeometry(top, 6).translate(0, 0, 0.004), '#d8203a', 1.25),
    tint(new THREE.ShapeGeometry([cord(-1), cord(1)]).translate(0, 0, 0.008), '#ffd257', 1.5),
    tint(new THREE.ShapeGeometry([gold, crest], 6).translate(0, 0, 0.012), '#ffc23a', 1.6)
  ])!;
}

const HOUSES = 8;

/** Polished gold, as a ball of it looks from any side. */
function gilt(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const glow = (x: number, y: number, r: number, stops: [number, string][]): void => {
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach(([at, tone]) => f.addColorStop(at, tone));
    g.fillStyle = f;
    g.fillRect(0, 0, 128, 128);
  };
  glow(54, 46, 92, [[0, '#ffd873'], [0.35, '#eaa42c'], [0.7, '#a45f12'], [1, '#4d2506']]);
  glow(46, 34, 26, [[0, 'rgba(255,250,225,1)'], [0.35, 'rgba(255,240,190,0.75)'], [1, 'rgba(255,230,160,0)']]);
  glow(98, 96, 34, [[0, 'rgba(255,196,104,0.85)'], [1, 'rgba(255,190,90,0)']]);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Somebody on a stage. */
export interface Act {
  id: number;
  at: THREE.Vector3;
  /** Half its width and height. */
  w: number;
  h: number;
  /** 0..1: how far the curtain is open. */
  open: number;
  /** What there is to see, and how deep it is: whatever stands farther before it than this hides it. */
  body: THREE.Object3D;
  deep: number;
  /** Some of it is behind a wall. */
  veiled: boolean;
}

/** Whoever was seen through the opera glasses stands on a stage that shows through walls, until the curtain falls. */
export class Curtains {
  private mesh: THREE.InstancedMesh;
  /** The dark behind the actors. It only covers what hides them. */
  private dark: THREE.InstancedMesh;
  /** The actors once more, all in gold like the prize they will never win: also only seen where something hides them. */
  private gold = new Map<number, { of: THREE.Mesh; is: THREE.Mesh }[]>();
  private paint = new Map<number, THREE.MeshMatcapMaterial>();
  private leaf = gilt();

  constructor(private scene: THREE.Object3D) {
    const set = (g: THREE.BufferGeometry, m: THREE.MeshBasicMaterial, order: number): THREE.InstancedMesh => {
      const i = new THREE.InstancedMesh(g, m, HOUSES);
      i.count = 0;
      i.frustumCulled = false;
      i.renderOrder = order;
      scene.add(i);
      return i;
    };
    this.dark = set(new THREE.PlaneGeometry(1.9, 1.93), new THREE.MeshBasicMaterial({ color: '#170a1c', transparent: true, opacity: 0.72, depthFunc: THREE.GreaterDepth, depthWrite: false }), 39);
    this.mesh = set(stage(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, side: THREE.DoubleSide }), 41);
  }

  /** `eye` is where the camera is, and `yaw` which way it looks. */
  public show(all: Act[], eye: THREE.Vector3, yaw: number): void {
    q0.setFromEuler(turn.set(0, yaw, 0));
    const n = Math.min(HOUSES, all.length);
    let dim = 0;
    for (let i = 0; i < n; i++) {
      const { at, w, h, open, deep, veiled } = all[i];
      s0.set(Math.max(0.01, w * open), h * (0.7 + 0.3 * open), 1);
      this.mesh.setMatrixAt(i, m4.compose(at, q0, s0));
      if (!veiled) continue;
      // Nearer than the actor, and smaller by as much: one sees no difference.
      const near = 1 - Math.min(0.9, deep / Math.max(0.1, eye.distanceTo(at)));
      this.dark.setMatrixAt(dim++, m4.compose(a0.lerpVectors(eye, at, near), q0, s0.multiplyScalar(near)));
    }
    for (const [m, count] of [[this.mesh, n], [this.dark, dim]] as const) {
      m.count = count;
      m.visible = count > 0;
      m.instanceMatrix.needsUpdate = true;
    }
    this.gold.forEach((_, id) => all.some((x) => x.id === id && x.open > 0.3) || this.exit(id));
    for (const x of all) if (x.open > 0.3) this.enter(x);
  }

  private enter(x: Act): void {
    // Whoever is out of sight is not drawn: on this stage they are.
    x.body.visible = true;
    let list = this.gold.get(x.id);
    if (!list) {
      const found: THREE.Mesh[] = [];
      x.body.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && !isShade(m) && !Array.isArray(m.material) && !m.material.transparent) found.push(m);
      });
      const paint = this.shine(x.deep);
      list = found.map((of) => {
        let is: THREE.Mesh;
        if (of instanceof THREE.SkinnedMesh) {
          const body = (is = new THREE.SkinnedMesh(of.geometry, paint));
          body.bind(of.skeleton, of.bindMatrix);
          body.boundingSphere = of.boundingSphere;
        } else is = new THREE.Mesh(of.geometry, paint);
        is.renderOrder = 40;
        is.frustumCulled = of.frustumCulled;
        of.add(is);
        return { of, is };
      });
      this.gold.set(x.id, list);
    }
    for (const { of, is } of list) {
      // Gear and clothes may have been changed meanwhile.
      is.geometry = of.geometry;
      is.visible = x.veiled;
    }
  }

  private exit(id: number): void {
    this.gold.get(id)?.forEach(({ is }) => is.removeFromParent());
    this.gold.delete(id);
  }

  /** Gold that is only seen behind something. A body is not hidden by its own arms: it counts as a little nearer than it is. */
  private shine(deep: number): THREE.MeshMatcapMaterial {
    let m = this.paint.get(deep);
    if (!m) {
      m = new THREE.MeshMatcapMaterial({ matcap: this.leaf, transparent: true, depthFunc: THREE.GreaterDepth, depthWrite: false });
      m.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n vec4 nearer = projectionMatrix * ( mvPosition + vec4( 0., 0., ${deep.toFixed(2)}, 0. ) );\n gl_Position.z = nearer.z / nearer.w * gl_Position.w;`);
      };
      m.customProgramCacheKey = () => `curtains-${deep.toFixed(2)}`;
      this.paint.set(deep, m);
    }
    return m;
  }

  public dispose(): void {
    [...this.gold.keys()].forEach((id) => this.exit(id));
    this.paint.forEach((m) => m.dispose());
    this.leaf.dispose();
    for (const m of [this.mesh, this.dark]) {
      this.scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.dispose();
    }
  }
}
