import * as THREE from 'three';
import { Surface } from '../world/solids';
import { Effects } from './effects';
import { Film } from './sheet';
import { Tile } from './sprites';

/** What the household guns look like when they work: paper umbrellas, rivets that go off, a barbecue, a lighthouse. */

const a0 = new THREE.Vector3();
const b0 = new THREE.Vector3();
const c0 = new THREE.Vector3();
const side = new THREE.Vector3();
const up = new THREE.Vector3();
const m4 = new THREE.Matrix4();
const s0 = new THREE.Vector3();
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const pick = <X>(a: readonly X[]): X => a[Math.floor(Math.random() * a.length)];

/** Sets `side` and `up` square to a direction. */
function square(dir: THREE.Vector3): void {
  side.crossVectors(dir, up.set(0, 1, 0));
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize();
  up.crossVectors(side, dir);
}

/** Many of one small thing, each with its own place, size and colour, drawn in one go. Without a shape it shows nothing. */
export class Many {
  private mesh: THREE.InstancedMesh | null = null;
  private n = 0;

  constructor(
    private scene: THREE.Object3D,
    part: { shape: THREE.BufferGeometry; paint: THREE.Material } | null,
    private most: number,
    shadow = false
  ) {
    if (!part) return;
    const m = (this.mesh = new THREE.InstancedMesh(part.shape, part.paint, most));
    m.setColorAt(0, new THREE.Color(1, 1, 1));
    m.frustumCulled = false;
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.count = 0;
    m.visible = false;
    scene.add(m);
  }

  public begin(): void {
    this.n = 0;
  }

  public add(at: THREE.Vector3, turn: THREE.Quaternion, size: number, color: THREE.Color): void {
    if (!this.mesh || this.n >= this.most || size < 0.01) return;
    this.mesh.setMatrixAt(this.n, m4.compose(at, turn, s0.setScalar(size)));
    this.mesh.setColorAt(this.n++, color);
  }

  public end(): void {
    const m = this.mesh;
    if (!m) return;
    m.count = this.n;
    m.visible = this.n > 0;
    if (!m.visible) return;
    m.instanceMatrix.needsUpdate = true;
    m.instanceColor!.needsUpdate = true;
  }

  public dispose(): void {
    const m = this.mesh;
    if (!m) return;
    this.scene.remove(m);
    // The shape belongs to the gun rack.
    (m.material as THREE.Material).dispose();
    m.dispose();
    this.mesh = null;
  }
}

// ---------------------------------------------------------------- Hush

/** What is left in the air behind a bolt that makes no noise. */
export function ribbon(fx: Effects, tail: THREE.Vector3, at: THREE.Vector3, color: THREE.ColorRepresentation): void {
  fx.line(tail, at, color, 0.035, 1.5, 0.4, 0.14);
  fx.furniture?.shot(tail, at, 1);
}

/** Pop: a little umbrella has opened. */
export function popped(fx: Effects, at: THREE.Vector3, color: THREE.ColorRepresentation): void {
  fx.put(at, null, { life: 0.22, size: 0.12, grow: 0.95, color, bright: 1.7, light: 1, tile: Tile.Shock });
  for (let i = 0; i < 6; i++) fx.chip(at, a0.set(rnd(-1.8, 1.8), rnd(0.5, 2.6), rnd(-1.8, 1.8)), rnd(0.02, 0.045), 0.002, rnd(0.02, 0.045), i % 2 ? color : '#fff2dc', rnd(0.8, 1.5));
}

/** Look, over here: a bolt that one could take back. */
export function glint(fx: Effects, at: THREE.Vector3, color: THREE.ColorRepresentation): void {
  fx.star(at, 0.34, '#fff6de', 0.4);
  fx.put(at, a0.set(0, 0.55, 0), { life: 0.7, size: 0.09, color, bright: 4, light: 1, tile: Tile.Star, spin: rnd(-3, 3) });
}

/** What falls off somebody who is carried away. */
export function farewell(fx: Effects, at: THREE.Vector3): void {
  fx.put(a0.set(at.x + rnd(-0.5, 0.5), at.y + rnd(-0.8, 0.4), at.z + rnd(-0.5, 0.5)), b0.set(rnd(-0.2, 0.2), -0.5, rnd(-0.2, 0.2)), { life: rnd(0.6, 1.2), size: rnd(0.07, 0.15), color: pick(['#ffd9ea', '#fff2c8', '#c8f4ff']), bright: 3.4, light: 1, tile: Tile.Star, spin: rnd(-4, 4) });
}

// ---------------------------------------------------------------- Riveter

/** A rivet that waits. `k` 0..1: how soon it goes off; `beat` 0..1: how bright it is just now. */
export function ember(fx: Effects, at: THREE.Vector3, k: number, beat: number): void {
  fx.glow(at, 0.1 + 0.16 * k + 0.12 * beat, k > 0.6 ? '#ff4a24' : '#ff9a3a', 1.4 + 3.4 * beat, 0);
}

/** One rivet goes off. Many of them jump apart like popcorn: the more there have been (`k` 0..1), the wider. */
export function rivetPop(fx: Effects, at: THREE.Vector3, k: number): void {
  const wide = 0.12 + 0.5 * k;
  side.set(rnd(-1, 1), rnd(-0.5, 1), rnd(-1, 1)).normalize();
  a0.copy(at).addScaledVector(side, wide * rnd(0.4, 1));
  fx.put(a0, null, { life: 0.07, size: rnd(0.7, 1), color: '#ffdca8', bright: 5, light: 1, tile: Tile.Burst });
  fx.put(a0, b0.copy(side).multiplyScalar(rnd(1, 3)), { life: rnd(0.34, 0.55), size: rnd(0.55, 0.85), grow: 0.5, color: '#ffbe55', bright: 6, film: Film.Boom, from: 0.03, till: rnd(0.75, 1), drag: 3.4 });
  if (Math.random() < 0.3) fx.put(a0, null, { life: 0.22, size: 0.2, grow: 1.7, color: '#ffb45a', bright: 1.3, light: 1, tile: Tile.Shock });
  fx.sparks(a0, side, Math.round(7 * fx.much) + 2, 4, 14, 0.9, '#ffc56a', 10, 0.024, 0.55);
  if (Math.random() < 0.4) fx.put(a0, b0.set(rnd(-0.4, 0.4), 1.1, rnd(-0.4, 0.4)), { life: rnd(0.8, 1.4), wait: 0.12, size: 0.7, grow: 0.9, color: '#5a5652', alpha: 0.4, film: Film.Puff, from: 0.1, drag: 1.2 });
  // Office supplies.
  if (Math.random() < 0.5) fx.chip(a0, b0.set(rnd(-3, 3), rnd(2, 6), rnd(-3, 3)), rnd(0.06, 0.11), 0.003, rnd(0.08, 0.14), pick(['#fff6e2', '#ffe25a', '#ffb3c6']), rnd(1.4, 2.6), 0.3);
  fx.blink(a0, '#ff9a50', 8, 0.12);
}

// ---------------------------------------------------------------- Stoker

/** One breath of the barbecue, `far` metres long at the most. `hot`: something has gone wrong with the marshmallow. */
export function torch(fx: Effects, at: THREE.Vector3, dir: THREE.Vector3, far: number, hot: boolean): void {
  const n = Math.max(2, Math.round(3.6 * fx.much));
  const drag = 1.2;
  square(dir);
  for (let i = 0; i < n; i++) {
    const v = rnd(20, 26);
    // It ends where the wall is.
    const long = Math.min(0.7, -Math.log(1 - Math.min(0.96, (Math.max(0.7, far) * drag) / v)) / drag) * rnd(0.86, 1);
    a0.copy(at).addScaledVector(dir, rnd(0, 0.5));
    b0.copy(dir).multiplyScalar(v).addScaledVector(side, rnd(-1.5, 1.5)).addScaledVector(up, rnd(-0.9, 1.3));
    fx.put(a0, b0, { life: long, wait: (0.1 * i) / n, size: 0.24, grow: 0.5 + 2.1 * long, color: hot ? '#ffe0b0' : '#ffbe55', bright: hot ? 10 : 7.5, alpha: 0.75, film: Film.Boom, from: 0.03, till: rnd(0.55, 0.78), drag, gravity: -1.8 });
  }
  // Blue where it leaves the pipe.
  fx.line(at, a0.copy(at).addScaledVector(dir, 0.42), hot ? '#ff9ad0' : '#6fb4ff', 0.1, 4.5, 0.8, 0.09);
  if (Math.random() < 0.7) fx.sparks(a0.copy(at).addScaledVector(dir, 0.5), dir, 1, 9, 19, 0.22, '#ffb050', 10, 0.022, 0.8);
  fx.blink(a0.copy(at).addScaledVector(dir, Math.min(3, far * 0.6)), '#ff8a3a', 9, 0.16);
  if (Math.random() < 0.3) fx.furniture?.shot(at, a0.copy(at).addScaledVector(dir, far), 1);
}

/** …and how it splashes at a wall. */
export function splash(fx: Effects, at: THREE.Vector3, n: THREE.Vector3): void {
  for (let i = 0; i < 2; i++) {
    b0.set(rnd(-1, 1), rnd(0, 1.6), rnd(-1, 1));
    b0.addScaledVector(n, -b0.dot(n)).multiplyScalar(2.6).addScaledVector(n, 0.7);
    fx.put(a0.copy(at).addScaledVector(n, 0.15), b0, { life: rnd(0.3, 0.5), size: 0.9, grow: 0.9, color: '#ffbe55', bright: 7, alpha: 0.7, film: Film.Boom, from: 0.12, till: 0.9, drag: 2.4, gravity: -2 });
  }
}

/** Somebody has eaten the marshmallow. */
export function yum(fx: Effects, at: THREE.Vector3): void {
  fx.star(at, 0.55, '#ffe9b8', 0.35);
  for (let i = 0; i < 8; i++) fx.put(at, a0.set(rnd(-0.8, 0.8), rnd(0.5, 1.8), rnd(-0.8, 0.8)), { life: rnd(0.5, 0.9), size: rnd(0.05, 0.12), color: i % 2 ? '#7dff9a' : '#fff0c8', bright: 5, light: 1, tile: Tile.Star, gravity: -0.4, drag: 1.4, spin: rnd(-5, 5) });
}

/** The marshmallow has caught fire. Call it for every picture. */
export function ablaze(fx: Effects, at: THREE.Vector3): void {
  fx.fire(a0.copy(at).setY(at.y + 0.03), 0.07, 0.3, 0);
}

// ---------------------------------------------------------------- Breakwater

/**
 * The lamp goes round, in two arms of light across the barrel. Call it for every picture. `k` 0..1: how bright;
 * `turn`: where the lamp stands.
 */
export function sweep(fx: Effects, at: THREE.Vector3, dir: THREE.Vector3, k: number, turn: number, dt: number): void {
  square(dir);
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  c0.set(0, 0, 0).addScaledVector(side, c).addScaledVector(up, s);
  const long = 0.34 + 1.7 * k * k;
  // Short arms over long ones, so that the light gets lost in the air instead of ending in an edge.
  for (const x of [1, -1])
    for (const l of [1, 0.74, 0.5, 0.28]) fx.line(a0.copy(at).addScaledVector(c0, long * l * x), at, '#ffe3a0', (0.1 + 0.2 * k) * (0.6 + 0.4 * l), 0.8 + 2.6 * k, (0.14 + 0.16 * k) * (1.5 - l), 0);
  fx.glow(at, 0.24 + 0.62 * k, '#ffdc90', 1.2 + 2.4 * k, 0);
  if (k < 0.05) return;
  // It drinks up the light round it.
  if (Math.random() < dt * 60 * k) {
    b0.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize();
    const far = rnd(0.7, 1.5);
    fx.put(a0.copy(at).addScaledVector(b0, far), c0.copy(b0).multiplyScalar(-far / 0.3), { life: 0.3, size: rnd(0.04, 0.09), color: '#fff0c4', bright: 8, light: 1, tile: Tile.Streak, streak: 0.05 });
  }
  if (k > 0.55) fx.blink(at, '#ffdc90', 7 * k, 0.08);
}

/** It has warned them for ninety years. */
export function beam(fx: Effects, from: THREE.Vector3, to: THREE.Vector3, bad = false): void {
  const d = from.distanceTo(to);
  if (d < 0.1) return;
  // It goes through whole rooms, and everything in them answers.
  fx.furniture?.shot(from, to, 8);
  const dir = c0.subVectors(to, from).divideScalar(d).clone();
  const [warm, glow] = bad ? ['#ff9a6a', '#ff3a1a'] : ['#fff0c0', '#ffae42'];
  fx.line(from, to, '#fffdf4', 0.36, 9, 1, 0.2);
  fx.line(from, to, warm, 0.95, 3, 0.75, 0.38);
  fx.line(from, to, glow, 2.2, 1, 0.5, 0.55);
  // The flash at the lamp stays small: whoever fires wants to see what became of it.
  fx.put(from, null, { life: 0.12, size: 1, grow: 0.7, color: warm, bright: 3.4, light: 1, tile: Tile.Burst });
  fx.put(from, null, { life: 0.3, size: 0.4, grow: 1.5, color: glow, bright: 1.6, light: 1, tile: Tile.Shock });
  fx.put(from, null, { life: 0.34, size: 5, color: glow, bright: 1.7, light: 1, tile: Tile.Flare, turn: 0 });
  // Rings of light run after it, and dust shines where it went.
  const near = Math.min(d, 48);
  const rings = Math.round(4 + 8 * fx.much);
  for (let i = 0; i < rings; i++) {
    const u = (i + 0.6) / rings;
    a0.copy(from).addScaledVector(dir, near * u * u);
    fx.put(a0, null, { life: 0.32, wait: 0.05 * u, size: 0.35, grow: 1.7 + u, color: warm, bright: 2.2 * (1 - 0.5 * u), light: 1, tile: Tile.Shock });
  }
  const motes = Math.round(20 + 60 * fx.much);
  for (let i = 0; i < motes; i++) {
    a0.copy(from).addScaledVector(dir, near * Math.random() ** 1.6);
    a0.x += rnd(-0.35, 0.35);
    a0.y += rnd(-0.35, 0.35);
    a0.z += rnd(-0.35, 0.35);
    fx.put(a0, b0.set(rnd(-0.5, 0.5), rnd(-0.1, 0.9), rnd(-0.5, 0.5)), { life: rnd(0.5, 1.7), size: rnd(0.02, 0.06), color: i % 3 ? warm : glow, bright: 8, light: 1, tile: Tile.Dot, drag: 1, drift: 1 });
  }
  fx.blink(a0.copy(from).addScaledVector(dir, Math.min(4, d * 0.5)), warm, 30, 0.4);
  fx.blink(a0.copy(to).addScaledVector(dir, -0.4), warm, 16, 0.4);
  fx.wave(a0.copy(from).addScaledVector(dir, 1.5), 9, 0.9, 0.3);
}

/** A wall that was in the way. */
export function breached(fx: Effects, at: THREE.Vector3, n: THREE.Vector3, dir: THREE.Vector3, kind: Surface): void {
  fx.impact(at, n, kind, 1.7);
  fx.hole(a0.copy(at).addScaledVector(n, 0.01), n, 1.1, Tile.Crack, 1.4, 3);
  fx.hole(at, n, 0.6, Tile.Scorch, 1.6, 2.4);
  fx.put(b0.copy(at).addScaledVector(n, 0.1), null, { life: 0.3, size: 0.4, grow: 2.6, color: '#fff0c0', bright: 2.6, light: 1, tile: Tile.Shock });
  for (let i = 0; i < 7; i++) fx.chip(b0, a0.copy(dir).multiplyScalar(rnd(-4, 7)).add(c0.set(rnd(-2, 2), rnd(0.5, 4), rnd(-2, 2))), rnd(0.04, 0.13), rnd(0.03, 0.08), rnd(0.04, 0.12), '#a39a8c', 2.4, 0.6);
}

/** Where a beam is about to go. Call it for every picture. `k` 0..1: how soon. */
export function threat(fx: Effects, from: THREE.Vector3, to: THREE.Vector3, k: number): void {
  const beat = k > 0.72 ? 0.5 + 0.5 * Math.sin(k * 190) : 0;
  fx.line(from, to, k > 0.72 ? '#ffd0a0' : '#ff4a2a', 0.025 + 0.05 * k, 2.4 + 5 * beat, 0.5 + 0.35 * k, 0);
  fx.glow(to, 0.24 + 0.3 * k, '#ff4a2a', 2 + 3 * beat, 0);
}
