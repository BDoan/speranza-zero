import * as THREE from 'three';
import type { Effects } from './effects';
import { Film } from './sheet';
import { Tile } from './sprites';

/** What the odd kinds of rounds look like once they have left the gun: corn, honey, bees, and rubber that comes back. */

const a0 = new THREE.Vector3();
const b0 = new THREE.Vector3();
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const pick = <X>(a: readonly X[]): X => a[Math.floor(Math.random() * a.length)];

const CORN = ['#fffdf2', '#fff6d8', '#ffeebc', '#ffe39a'];

/** Everything pops at once. `k` 0..1: how much corn there was. */
export function popcorn(fx: Effects, at: THREE.Vector3, k: number): void {
  const share = fx.share(at);
  fx.star(at, 0.7 + 1.5 * k, '#fff0b8', 0.2);
  fx.blink(at, '#ffe2a0', 5 + 9 * k, 0.12);
  for (let i = Math.round((8 + 34 * k) * share) + 3; i > 0; i--) {
    b0.set(rnd(-1, 1), rnd(0.3, 1.7), rnd(-1, 1)).normalize().multiplyScalar(rnd(2.2, 4 + 4 * k));
    const s = rnd(0.045, 0.085);
    fx.chip(a0.set(at.x + rnd(-0.2, 0.2), at.y + rnd(-0.2, 0.3), at.z + rnd(-0.2, 0.2)), b0, s, s * rnd(0.7, 1), s * rnd(0.7, 1), pick(CORN), rnd(2.4, 5));
  }
  for (let i = 0; i < 4 + 4 * k; i++) {
    b0.set(rnd(-2, 2), rnd(0.4, 2), rnd(-2, 2));
    fx.put(a0.set(at.x + rnd(-0.3, 0.3), at.y + rnd(-0.2, 0.4), at.z + rnd(-0.3, 0.3)), b0, { life: rnd(0.35, 0.7), size: rnd(0.4, 0.7) * (0.7 + k), grow: 0.7, color: '#fff3d0', alpha: 0.6, film: Film.Puff, from: 0.06, drag: 3 });
  }
}

/** A single one that could not wait. */
export function kernel(fx: Effects, at: THREE.Vector3, wide: number): void {
  a0.set(at.x + rnd(-wide, wide), at.y + rnd(-0.3, 0.5), at.z + rnd(-wide, wide));
  fx.chip(a0, b0.set(rnd(-1.6, 1.6), rnd(1.6, 3.4), rnd(-1.6, 1.6)), 0.055, 0.045, 0.05, pick(CORN), rnd(1.2, 2.2));
  fx.put(a0, null, { life: 0.1, size: 0.22, color: '#fff0c0', bright: 1.6, light: 0.8, tile: Tile.Flash });
}

/** Honey runs down somebody. `wide`: how far from the middle, `low`: where the ground is. */
export function drip(fx: Effects, at: THREE.Vector3, wide: number, low: number): void {
  a0.set(at.x + rnd(-wide, wide), at.y + rnd(-0.5, 0.45), at.z + rnd(-wide, wide));
  fx.put(a0, b0.set(0, -0.2, 0), { life: rnd(0.5, 0.9), size: rnd(0.05, 0.1), color: '#ffa81c', bright: 1.15, light: 0.25, tile: Tile.Lump, streak: 0.09, gravity: 4, floor: low });
}

/** Rubber meets a wall and changes its mind. */
export function bounce(fx: Effects, at: THREE.Vector3): void {
  fx.put(at, null, { life: 0.2, size: 0.12, grow: 1.5, color: '#ff6f8e', bright: 1.4, light: 0.9, tile: Tile.Ring });
}

/** Most bees there are at a time, and how many belong together. */
const BEES = { most: 72, each: 24 };
const UP = new THREE.Vector3(0, 1, 0);
const m4 = new THREE.Matrix4();
const q0 = new THREE.Quaternion();
const s0 = new THREE.Vector3();

/** One bee, 9 cm long so that one sees her from across a street, flying along +Z: three stripes and two wings. */
function bee(): THREE.BufferGeometry {
  const at: number[] = [];
  const color: number[] = [];
  const add = (g: THREE.BufferGeometry, paint: (z: number) => string): void => {
    const flatly = g.toNonIndexed();
    const p = flatly.getAttribute('position');
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i += 3) {
      c.set(paint((p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3));
      for (let j = i; j < i + 3; j++) {
        at.push(p.getX(j), p.getY(j), p.getZ(j));
        color.push(c.r, c.g, c.b);
      }
    }
    g.dispose();
    flatly.dispose();
  };
  add(new THREE.SphereGeometry(0.026, 7, 8).rotateX(Math.PI / 2).scale(1, 1, 1.75), (z) => (z > 0.028 ? '#1d140c' : Math.floor((z + 0.1) / 0.017) % 2 ? '#ffc21e' : '#1d140c'));
  for (const side of [-1, 1]) add(new THREE.CircleGeometry(0.028, 6).scale(1.3, 0.75, 1).rotateX(-Math.PI / 2).translate(side * 0.036, 0.026, 0), () => '#eaf6ff');
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return g;
}

/** Bees round somebody who tastes of honey. Told anew for every picture where each swarm is. */
export class Bees {
  private mesh: THREE.InstancedMesh;
  private n = 0;
  private t = 0;

  constructor(private scene: THREE.Object3D) {
    this.mesh = new THREE.InstancedMesh(bee(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), BEES.most);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  public begin(dt: number): void {
    this.t += dt;
    this.n = 0;
  }

  /** A swarm in the middle of `at`, `wide` metres from side to side. `k` 0..1: how many of them have come. */
  public swarm(at: THREE.Vector3, wide: number, k: number, seed: number): void {
    const all = Math.round(BEES.each * k);
    for (let i = 0; i < all && this.n < BEES.most; i++) {
      const own = i * 2.399 + seed;
      const fast = 4.2 + (i % 5) * 0.9;
      const turn = this.t * fast * (i % 2 ? 1 : -1) + own;
      const r = wide * (0.55 + 0.3 * Math.sin(this.t * 3.1 + own * 3));
      a0.set(at.x + Math.cos(turn) * r, at.y + wide * 0.75 * Math.sin(this.t * (1.7 + (i % 3) * 0.6) + own * 5), at.z + Math.sin(turn) * r);
      q0.setFromAxisAngle(UP, -turn + (i % 2 ? 0 : Math.PI));
      this.mesh.setMatrixAt(this.n++, m4.compose(a0, q0, s0.setScalar(1.35)));
    }
  }

  public end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
