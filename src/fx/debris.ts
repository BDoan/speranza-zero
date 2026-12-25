import * as THREE from 'three';

/** What falls out of a machine. */
export const enum Junk {
  Gear = 0,
  Nut = 1,
  Bolt = 2,
  Spring = 3
}

const BITS = 130;
const JUNK = 56;
const FALL = 14;

interface Bit {
  p: THREE.Vector3;
  v: THREE.Vector3;
  q: THREE.Quaternion;
  w: THREE.Vector3;
  s: THREE.Vector3;
  /** Seconds left. */
  t: number;
  /** 1 = glowing hot. */
  hot: number;
  color: THREE.Color;
  still: boolean;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const colour = new THREE.Color();
const mat = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const axis = new THREE.Vector3();
const box = new THREE.Vector3();
const euler = new THREE.Euler();

/** A gear, a nut, a bolt and a spring in one shape; every copy shows only one of them. */
function junkShapes(): THREE.BufferGeometry {
  const solid = (outline: [number, number][], hole: number, thick: number): THREE.BufferGeometry => {
    const s = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    if (hole > 0) s.holes.push(new THREE.Path().absarc(0, 0, hole, 0, Math.PI * 2, true));
    const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 5 });
    return g.translate(0, 0, -thick / 2);
  };
  const round = (n: number, r: number, turn = 0): [number, number][] => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * 6.2832 + turn) * r, Math.sin((i / n) * 6.2832 + turn) * r]);
  const teeth: [number, number][] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.2832;
    for (const [d, r] of [[-0.21, 0.37], [-0.13, 0.5], [0.13, 0.5], [0.21, 0.37]]) teeth.push([Math.cos(a + d) * r, Math.sin(a + d) * r]);
  }
  const coil = Array.from({ length: 33 }, (_, i) => new THREE.Vector3(Math.cos(i * 0.7854) * 0.24, Math.sin(i * 0.7854) * 0.24, (i / 32 - 0.5) * 1.1));
  const shapes = [
    [solid(teeth, 0.16, 0.2)],
    [solid(round(6, 0.42), 0.2, 0.36)],
    [solid(round(6, 0.34), 0, 0.22).translate(0, 0, 0.4), new THREE.CylinderGeometry(0.17, 0.17, 0.8, 7).rotateX(Math.PI / 2).translate(0, 0, -0.1)],
    [new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 32, 0.055, 4)]
  ];
  const pos: number[] = [];
  const nor: number[] = [];
  const which: number[] = [];
  shapes.forEach((parts, i) => {
    for (const part of parts) {
      const g = part.index ? part.toNonIndexed() : part;
      const p = g.getAttribute('position');
      const n = g.getAttribute('normal');
      for (let k = 0; k < p.count; k++) {
        pos.push(p.getX(k), p.getY(k), p.getZ(k));
        nor.push(n.getX(k), n.getY(k), n.getZ(k));
        which.push(i);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aShape', new THREE.Float32BufferAttribute(which, 1));
  return g;
}

let shapes: THREE.BufferGeometry | null = null;
/** Kept between raids, see sprites.ts. */
let plain: THREE.MeshStandardMaterial | null = null;
let metal: THREE.MeshStandardMaterial | null = null;

function junkMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ name: 'junk', roughness: 0.34, metalness: 0.75 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aShape, iShape;')
      .replace('#include <begin_vertex>', 'vec3 transformed = abs( aShape - iShape ) < .5 ? position : vec3( 0.0 );');
  };
  return m;
}

/** Things of one kind that fly, bounce and shrink away. */
class Heap {
  public readonly mesh: THREE.InstancedMesh;
  private bits: Bit[] = [];
  private next = 0;
  private alive = 0;

  constructor(
    g: THREE.BufferGeometry,
    m: THREE.Material,
    private n: number,
    private ground: (x: number, z: number, y?: number) => number
  ) {
    this.mesh = new THREE.InstancedMesh(g, m, n);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    for (let i = 0; i < n; i++) {
      this.mesh.setMatrixAt(i, mat.makeScale(0, 0, 0));
      this.mesh.setColorAt(i, colour.set('#ffffff'));
      this.bits.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: new THREE.Vector3(), t: 0, hot: 0, color: new THREE.Color(), still: false });
    }
  }

  public throw(at: THREE.Vector3, vel: THREE.Vector3, sx: number, sy: number, sz: number, color: THREE.ColorRepresentation, life: number, hot: number): number {
    const i = this.next;
    this.next = (i + 1) % this.n;
    const b = this.bits[i];
    if (b.t <= 0) this.alive++;
    b.p.copy(at);
    b.v.copy(vel);
    b.s.set(sx, sy, sz);
    b.q.setFromEuler(euler.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)));
    b.w.set(rnd(-14, 14), rnd(-14, 14), rnd(-14, 14));
    b.t = life;
    b.hot = hot;
    b.still = false;
    b.color.set(color);
    this.paint(i, b);
    return i;
  }

  private paint(i: number, b: Bit): void {
    // Hot metal is brighter than any light could make it.
    const h = b.hot;
    colour.copy(b.color);
    if (h > 0) colour.setRGB(colour.r + 11 * h * h, colour.g + 4 * h * h * h, colour.b + 0.9 * h ** 5);
    this.mesh.setColorAt(i, colour);
    this.mesh.instanceColor!.needsUpdate = true;
  }

  public update(dt: number): void {
    if (this.alive === 0) return;
    this.mesh.visible = true;
    let moved = false;
    this.bits.forEach((b, i) => {
      if (b.t <= 0) return;
      b.t -= dt;
      if (b.hot > 0) {
        b.hot = Math.max(0, b.hot - dt * 0.7);
        this.paint(i, b);
      }
      if (!b.still) {
        b.v.y -= FALL * dt;
        b.p.addScaledVector(b.v, dt);
        const g = this.ground(b.p.x, b.p.z, b.p.y) + b.s.y * 0.5;
        if (b.p.y < g) {
          b.p.y = g;
          if (b.v.y < -0.6) b.v.y *= -0.36;
          else b.v.y = 0;
          b.v.x *= 0.62;
          b.v.z *= 0.62;
          b.w.multiplyScalar(0.55);
          if (b.v.lengthSq() < 0.01) b.still = true;
        }
        const w = b.w.length();
        if (w > 0.03) b.q.premultiply(quat.setFromAxisAngle(axis.copy(b.w).divideScalar(w), w * dt));
      }
      if (!b.still || b.t < 0.4) {
        moved = true;
        this.mesh.setMatrixAt(i, mat.compose(b.p, b.q, box.copy(b.s).multiplyScalar(Math.max(0, Math.min(1, b.t / 0.4)))));
      }
      if (b.t <= 0) this.alive--;
    });
    if (moved) this.mesh.instanceMatrix.needsUpdate = true;
    if (this.alive === 0) this.mesh.visible = false;
  }

  public clear(): void {
    this.alive = 0;
    this.mesh.visible = false;
    this.bits.forEach((b, i) => {
      b.t = 0;
      this.mesh.setMatrixAt(i, mat.makeScale(0, 0, 0));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}

/** Splinters, shells, scraps of sheet metal, and what machines have inside. */
export class Debris {
  public readonly group = new THREE.Group();
  private bits: Heap;
  private junk: Heap;
  private kind: THREE.InstancedBufferAttribute;

  constructor(ground: (x: number, z: number, y?: number) => number) {
    this.bits = new Heap(new THREE.BoxGeometry(1, 1, 1), (plain ??= new THREE.MeshStandardMaterial({ name: 'bits', roughness: 0.7, metalness: 0.2 })), BITS, ground);
    const g = (shapes ??= junkShapes()).clone();
    this.kind = new THREE.InstancedBufferAttribute(new Float32Array(JUNK), 1);
    g.setAttribute('iShape', this.kind);
    this.junk = new Heap(g, (metal ??= junkMaterial()), JUNK, ground);
    this.group.add(this.bits.mesh, this.junk.mesh);
  }

  public chip(at: THREE.Vector3, vel: THREE.Vector3, sx: number, sy: number, sz: number, color: THREE.ColorRepresentation, life = 2.4, hot = 0): void {
    this.bits.throw(at, vel, sx, sy, sz, color, life, hot);
  }

  public spill(at: THREE.Vector3, vel: THREE.Vector3, size: number, kind: Junk, color: THREE.ColorRepresentation, life = 6, hot = 0): void {
    const i = this.junk.throw(at, vel, size, size, size, color, life, hot);
    this.kind.setX(i, kind);
    this.kind.needsUpdate = true;
  }

  public update(dt: number): void {
    this.bits.update(dt);
    this.junk.update(dt);
  }

  public clear(): void {
    this.bits.clear();
    this.junk.clear();
  }

  public dispose(): void {
    this.bits.dispose();
    this.junk.dispose();
  }
}
