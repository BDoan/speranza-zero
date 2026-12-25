import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { assets } from '../assets/loader';
import { EntityLight, entityShading, newEntityLight } from '../world/materials';
import { plainGeometry } from './guns';
import { detailReady, draw, hide, refine, rough, shade } from '../engine/detail';

export type MachineKind = 'skitter' | 'shrike' | 'cinder' | 'wrecker' | 'mauler' | 'bulwark';

interface PartsFile {
  parts: [string, string | null, number, number, number][];
  hips?: [number, number, number][];
  up?: number;
  lo?: number;
  foot?: number;
  petals?: [number, number, number][];
  radius?: number;
}

interface Build {
  scale: number;
  /** Height of the body's middle when standing. */
  height: number;
  /** How far the feet stand out from the hips, how long and how high a step is. */
  spread?: number;
  stride?: number;
  lift?: number;
  swing?: number;
  sphere: number;
}

export const MACHINES: Record<MachineKind, Build> = {
  skitter: { scale: 1.55, height: 0.25, spread: 0.19, stride: 0.2, lift: 0.09, swing: 0.09, sphere: 0.9 },
  shrike: { scale: 1.12, height: 0, sphere: 1.3 },
  cinder: { scale: 1.12, height: 0, sphere: 1.6 },
  wrecker: { scale: 0.92, height: 0, sphere: 1.2 },
  mauler: { scale: 1, height: 1.28, spread: 0.42, stride: 0.85, lift: 0.34, swing: 0.2, sphere: 2.3 },
  bulwark: { scale: 1.08, height: 1.95, spread: 0.6, stride: 0.95, lift: 0.42, swing: 0.44, sphere: 3.8 }
};

/** One solid part of a target, in the world: a thick line from a to b. */
export interface Shape {
  a: THREE.Vector3;
  b: THREE.Vector3;
  r: number;
  zone: string;
}

/** Where a machine can be hit: [part, from, to, thickness, zone]. */
const SHAPES: Record<MachineKind, [string, [number, number, number], [number, number, number], number, string][]> = {
  skitter: [['body', [0, 0.07, -0.05], [0, 0.07, 0.1], 0.22, 'body']],
  shrike: [
    ['body', [0, 0.0, -0.5], [0, 0.02, 0.28], 0.25, 'body'],
    ['rotor0', [0, 0, 0], [0, 0, 0], 0.25, 'rotor0'],
    ['rotor1', [0, 0, 0], [0, 0, 0], 0.25, 'rotor1'],
    ['rotor2', [0, 0, 0], [0, 0, 0], 0.25, 'rotor2'],
    ['rotor3', [0, 0, 0], [0, 0, 0], 0.25, 'rotor3']
  ],
  cinder: [
    ['body', [0, 0.16, -0.28], [0, 0.16, 0.3], 0.34, 'body'],
    ['tank', [0, -0.04, -0.26], [0, -0.04, 0.22], 0.27, 'weak'],
    ['rotor0', [-0.12, 0, 0], [0.12, 0, 0], 0.3, 'body'],
    ['rotor1', [-0.12, 0, 0], [0.12, 0, 0], 0.3, 'body']
  ],
  wrecker: [['core', [0, 0, 0], [0, 0, 0], 0.64, 'body']],
  mauler: [
    ['core', [0, 0, -0.02], [0, 0, 0], 0.25, 'weak'],
    ['head', [0, 0.02, 0.2], [0, 0, 0.6], 0.3, 'head'],
    ['body', [0, 0.12, -0.42], [0, 0.14, 0.55], 0.44, 'body'],
    ['leg_up0', [0, 0, 0], [0, -0.7, 0], 0.17, 'leg'],
    ['leg_up1', [0, 0, 0], [0, -0.7, 0], 0.17, 'leg'],
    ['leg_up2', [0, 0, 0], [0, -0.7, 0], 0.17, 'leg'],
    ['leg_up3', [0, 0, 0], [0, -0.7, 0], 0.17, 'leg'],
    ['leg_lo0', [0, 0, 0], [0, -0.85, 0], 0.13, 'leg'],
    ['leg_lo1', [0, 0, 0], [0, -0.85, 0], 0.13, 'leg'],
    ['leg_lo2', [0, 0, 0], [0, -0.85, 0], 0.13, 'leg'],
    ['leg_lo3', [0, 0, 0], [0, -0.85, 0], 0.13, 'leg']
  ],
  bulwark: [
    ['reactor', [0, -0.2, -0.22], [0, 0.22, -0.22], 0.34, 'weak'],
    ['shield', [-0.55, 0.3, 0.12], [-0.02, 0.3, 0.3], 0.42, 'shield'],
    ['shield', [-0.55, -0.55, 0.12], [-0.02, -0.55, 0.3], 0.42, 'shield'],
    ['pod0', [0, 0.1, 0], [0, 0.1, 0.05], 0.22, 'pod0'],
    ['pod1', [0, 0.1, 0], [0, 0.1, 0.05], 0.22, 'pod1'],
    ['gun', [0.3, -0.1, -0.2], [0.3, -0.1, 0.5], 0.3, 'body'],
    ['turret', [-0.5, 0.45, 0], [0.5, 0.45, 0], 0.62, 'body'],
    ['turret', [0, 0.95, 0.2], [0, 0.95, 0.4], 0.36, 'head'],
    ['body', [-0.5, 0, 0], [0.5, 0, 0], 0.62, 'body'],
    ['leg_up0', [0, 0, 0], [0, -1, 0], 0.27, 'leg'],
    ['leg_up1', [0, 0, 0], [0, -1, 0], 0.27, 'leg'],
    ['leg_up2', [0, 0, 0], [0, -1, 0], 0.27, 'leg'],
    ['leg_up3', [0, 0, 0], [0, -1, 0], 0.27, 'leg'],
    ['leg_lo0', [0, 0, 0], [0, -1.3, 0], 0.22, 'leg'],
    ['leg_lo1', [0, 0, 0], [0, -1.3, 0], 0.22, 'leg'],
    ['leg_lo2', [0, 0, 0], [0, -1.3, 0], 0.22, 'leg'],
    ['leg_lo3', [0, 0, 0], [0, -1.3, 0], 0.22, 'leg']
  ]
};

interface Ready {
  geometry: THREE.BufferGeometry;
  /** What throws the shadow. */
  shade: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  file: PartsFile;
  /** Bone names in the order the geometry counts them, with parent and place. */
  bones: { name: string; parent: string | null; at: THREE.Vector3 }[];
}

const ready = new Map<MachineKind, Ready>();

export async function loadMachines(): Promise<void> {
  if (ready.size) return;
  const kinds = Object.keys(MACHINES) as MachineKind[];
  const [files, ...models] = await Promise.all([assets.json<Record<MachineKind, PartsFile>>('robots/robots.json'), ...kinds.map((k) => assets.model(`robots/${k}.glb`))]);
  await detailReady;
  kinds.forEach((kind, n) => {
    const file = files[kind];
    const scene = models[n].scene;
    scene.updateMatrixWorld(true);
    const meshes = new Map<string, THREE.Mesh>();
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) meshes.set(file.parts.some((p) => p[0] === m.name) ? m.name : m.parent!.name, m);
    });
    const place = new Map<string, THREE.Vector3>();
    const bones: Ready['bones'] = [];
    const list: THREE.BufferGeometry[] = [];
    const add = (name: string, parent: string | null, at: THREE.Vector3, src: THREE.BufferGeometry) => {
      const i = bones.length;
      bones.push({ name, parent, at });
      const count = src.getAttribute('position').count;
      const g = src.clone();
      const si = new Uint8Array(count * 4);
      const sw = new Uint8Array(count * 4);
      for (let k = 0; k < count; k++) {
        si[k * 4] = i;
        sw[k * 4] = 255;
      }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
      list.push(g);
    };
    for (const [name, parent, x, y, z] of file.parts) {
      const at = new THREE.Vector3(x, y, z);
      const world = at.clone().add(parent ? place.get(parent)! : new THREE.Vector3());
      place.set(name, world);
      const g = plainGeometry(meshes.get(name)!, world.clone().negate());
      if (name.startsWith('leg')) for (let k = 0; k < 4; k++) add(`${name}${k}`, null, new THREE.Vector3(), g);
      else add(name, parent, at, g);
    }
    const material = (meshes.values().next().value as THREE.Mesh).material as THREE.MeshStandardMaterial;
    const geometry = mergeGeometries(list)!;
    geometry.userData.parts = true;
    while (!refine(geometry));
    ready.set(kind, { geometry, shade: rough([geometry], 2200, 0.03), material, file, bones });
  });
}

interface Leg {
  hip: THREE.Vector3;
  out: THREE.Vector3;
  foot: THREE.Vector3;
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  bones: THREE.Object3D[];
}

const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const m0 = new THREE.Matrix4();
const q0 = new THREE.Quaternion();
const e0 = new THREE.Euler(0, 0, 0, 'YXZ');
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

/** One machine: drawn in a single call, moved part by part. */
export class Machine {
  public readonly root = new THREE.Group();
  public readonly light: EntityLight = newEntityLight();
  public readonly mesh: THREE.SkinnedMesh;
  public readonly build: Build;
  /** Set by the owner: speed over ground, in the world. */
  public readonly velocity = new THREE.Vector3();
  /** Where turret, head or gun should point, compared to the body. */
  public aimYaw = 0;
  public aimPitch = 0;
  /** Lowers the body before a jump; tucks the legs in the air. */
  public crouch = 0;
  public air = 0;
  /** Opens the wrecker's shell. */
  public open = 0;
  /** Flyers tuck in their fans to fit through doors: 0..1. */
  public fold = 0;
  public spin = 0;
  /** 0..1 how much the glow has woken up; colour is set with mood(). */
  public glow = 1;
  public down = 0;
  /** Called when a foot lands. */
  public onStep: ((at: THREE.Vector3) => void) | null = null;
  private bones = new Map<string, THREE.Bone>();
  private legs: Leg[] = [];
  private file: PartsFile;
  private material: THREE.MeshStandardMaterial;
  private colour = new THREE.Color('#5fd8ff');
  private goal = new THREE.Color('#5fd8ff');
  private turret = 0;
  private tilt = new THREE.Vector3();
  private shove = new THREE.Vector3();
  private shoveSpeed = new THREE.Vector3();
  private blades = 0;
  private folded = 0;
  /** Where the fans sit when they are spread. */
  private fans: THREE.Vector3[] = [];
  private roll = new THREE.Quaternion();
  private side = 0;
  private time = Math.random() * 10;
  private flick = 0;
  private broken = new Set<string>();
  private shapes: Shape[];
  private lifted = 0;

  constructor(
    public readonly kind: MachineKind,
    private ground: (x: number, z: number, y: number) => number,
    tint = '#ffffff'
  ) {
    const r = ready.get(kind)!;
    this.file = r.file;
    this.build = MACHINES[kind];
    const m = r.material.clone();
    m.name = 'machine';
    m.color.set(tint);
    m.emissiveIntensity = 1;
    m.onBeforeCompile = (s) => entityShading(s, this.light);
    m.customProgramCacheKey = () => 'entity-machine';
    this.material = m;
    const list = r.bones.map((b) => {
      const o = new THREE.Bone();
      o.name = b.name;
      o.position.copy(b.at);
      this.bones.set(b.name, o);
      if (b.name.startsWith('rotor')) this.fans.push(b.at);
      return o;
    });
    const inner = new THREE.Group();
    inner.scale.setScalar(this.build.scale);
    r.bones.forEach((b, i) => (b.parent ? this.bones.get(b.parent)! : inner).add(list[i]));
    this.mesh = new THREE.SkinnedMesh(r.geometry, m);
    this.mesh.bind(new THREE.Skeleton(list, list.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, this.build.height * 0.7, 0), this.build.sphere);
    this.mesh.receiveShadow = true;
    const dark = shade(r.shade, this.mesh.skeleton) as THREE.SkinnedMesh;
    dark.boundingSphere = this.mesh.boundingSphere;
    this.root.add(inner, this.mesh, dark);
    this.root.rotation.order = 'YXZ';
    if (r.file.hips) {
      r.file.hips.forEach((h, i) => {
        const hip = new THREE.Vector3(...h);
        this.legs.push({
          hip,
          out: new THREE.Vector3(Math.sign(h[0]), 0, Math.sign(h[2])).normalize(),
          foot: new THREE.Vector3(NaN, 0, 0),
          from: new THREE.Vector3(),
          to: new THREE.Vector3(),
          t: -1,
          bones: ['leg_up', 'leg_lo', 'leg_ft'].map((n) => this.bones.get(n + i)!).filter(Boolean)
        });
      });
    }
    this.shapes = SHAPES[kind].map((s) => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), r: s[3] * this.build.scale, zone: s[4] }));
  }

  public mood(color: string, now = false): void {
    this.goal.set(color);
    if (now) this.colour.copy(this.goal);
  }

  /** Pushed by a hit; `dir` in the world. */
  public hit(dir: THREE.Vector3, strength: number): void {
    const yaw = this.root.rotation.y;
    const x = dir.x * Math.cos(yaw) - dir.z * Math.sin(yaw);
    const z = dir.x * Math.sin(yaw) + dir.z * Math.cos(yaw);
    this.shoveSpeed.x += z * 9 * strength;
    this.shoveSpeed.z -= x * 9 * strength;
    this.flick = Math.min(1, this.flick + 0.4 * strength);
  }

  /** Fastens something to one of its parts. */
  public hang(part: string, thing: THREE.Object3D): void {
    this.bones.get(part)!.add(thing);
  }

  /** A part flies off or goes dark. Returns where it was. */
  public breakPart(name: string, out: THREE.Vector3): THREE.Vector3 {
    const b = this.bones.get(name);
    if (!b) return this.root.getWorldPosition(out);
    b.getWorldPosition(out);
    b.scale.setScalar(0.0001);
    this.broken.add(name);
    return out;
  }

  public isBroken(name: string): boolean {
    return this.broken.has(name);
  }

  public update(dt: number): void {
    this.time += dt;
    const t = this.time;
    for (const a of ['x', 'y', 'z'] as const) {
      this.shoveSpeed[a] += (-this.shove[a] * 150 - this.shoveSpeed[a] * 14) * dt;
      this.shove[a] = Math.max(-0.5, Math.min(0.5, this.shove[a] + this.shoveSpeed[a] * dt));
    }
    this.flick = Math.max(0, this.flick - dt * 4);
    this.colour.lerp(this.goal, 1 - Math.exp(-9 * dt));
    const alive = 1 - this.down;
    const pulse = 0.88 + 0.12 * Math.sin(t * 5);
    this.material.emissive.copy(this.colour).multiplyScalar((this.glow * pulse * alive + (this.down > 0 && this.down < 1 && Math.random() < 0.3 ? 0.8 : 0)) * 2.6);
    this.light.uFlash.value.setScalar(this.flick * 0.55);
    const yaw = this.root.rotation.y;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    // Speed as the machine feels it: x to its left, z ahead.
    const vx = this.velocity.x * c - this.velocity.z * s;
    const vz = this.velocity.x * s + this.velocity.z * c;
    if (this.legs.length) this.walk(dt, vx, vz);
    else if (this.kind === 'wrecker') this.rollBall(dt, vx, vz);
    else this.fly(dt, vx, vz);
  }

  private fly(dt: number, vx: number, vz: number): void {
    const b = this.bones.get('body')!;
    const alive = 1 - this.down;
    this.tilt.x = damp(this.tilt.x, THREE.MathUtils.clamp(vz * 0.055, -0.45, 0.45), 5, dt);
    this.tilt.z = damp(this.tilt.z, THREE.MathUtils.clamp(-vx * 0.06, -0.5, 0.5), 5, dt);
    e0.set(this.tilt.x * alive + this.shove.x, 0, this.tilt.z * alive + this.shove.z);
    b.quaternion.setFromEuler(e0);
    b.position.y = Math.sin(this.time * 2.1) * 0.05 * alive;
    this.blades += dt * 46 * alive * (0.4 + 0.6 * this.glow);
    this.folded = damp(this.folded, this.fold, 6, dt);
    for (let i = 0; i < 4; i++) {
      const r = this.bones.get(`rotor${i}`);
      if (!r) break;
      const at = this.fans[i];
      r.position.set(at.x * (1 - 0.36 * this.folded), at.y + 0.06 * this.folded, at.z);
      if (!this.broken.has(`rotor${i}`)) {
        e0.set(this.tilt.x * 0.9, 0, this.tilt.z * 0.9 + Math.sign(at.x) * 1.05 * this.folded);
        r.quaternion.setFromEuler(e0);
      }
      this.bones.get(`blade${i}`)!.rotation.y = this.blades * (i % 2 ? -1 : 1) + i;
    }
    const g = this.bones.get('gun') ?? this.bones.get('nozzle');
    if (g) {
      this.turret = damp(this.turret, this.aimYaw, 12, dt);
      e0.set(-this.aimPitch * alive - this.tilt.x + 0.5 * this.down, this.turret, 0);
      g.quaternion.slerp(q0.setFromEuler(e0), 1 - Math.exp(-12 * dt));
    }
  }

  private rollBall(dt: number, vx: number, vz: number): void {
    const b = this.bones.get('core')!;
    const v = Math.hypot(vx, vz);
    const open = this.open;
    if (v > 0.05) {
      v0.set(vz / v, 0, -vx / v);
      this.roll.premultiply(q0.setFromAxisAngle(v0, (v / (0.62 * this.build.scale)) * dt));
    }
    // Opening up, it turns its ring level.
    if (open > 0.2) this.roll.slerp(q0.identity(), 1 - Math.exp(-4 * dt * open));
    b.quaternion.copy(this.roll);
    e0.set(this.shove.x, 0, this.shove.z);
    b.quaternion.premultiply(q0.setFromEuler(e0));
    this.bones.get('ring')!.rotation.y += dt * (0.6 + open * 22);
    this.file.petals!.forEach((p, i) => {
      const o = this.bones.get(`petal${i}`)!;
      const wob = open > 0.05 ? Math.sin(this.time * 40 + i) * 0.012 * open : 0;
      o.position.set(p[0], p[1], p[2]).multiplyScalar(open * 0.2 + wob + this.down * (0.12 + 0.05 * (i % 3)));
      o.rotation.set(this.down * ((i % 3) - 1) * 0.5, 0, this.down * ((i % 2) - 0.5) * 0.7);
    });
  }

  private walk(dt: number, vx: number, vz: number): void {
    const B = this.build;
    const k = B.scale;
    const F = this.file;
    const root = this.root.position;
    const yaw = this.root.rotation.y;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    const foot = (F.foot ?? 0) * k;
    const swing = Math.max(B.swing! * 0.55, Math.min(B.swing!, (B.stride! * 0.55) / Math.max(0.1, speed)));
    const toWorld = (x: number, z: number, out: THREE.Vector3) => out.set(root.x + (x * c + z * s), 0, root.z + (-x * s + z * c));
    let sum = 0;
    let front = 0;
    let left = 0;
    const flying = this.air > 0.02 || this.lifted > 0.02;
    this.lifted = damp(this.lifted, this.air, 14, dt);
    const busy = [this.legs[0].t >= 0 || this.legs[3].t >= 0, this.legs[1].t >= 0 || this.legs[2].t >= 0];
    this.legs.forEach((l, i) => {
      const spread = B.spread! * (1 + this.crouch * 0.35 + this.down * 0.5) * k;
      const want = toWorld(l.hip.x * k + l.out.x * spread, l.hip.z * k + l.out.z * spread, v0);
      const lead = speed > 0.05 ? swing * 0.9 : 0;
      want.x += this.velocity.x * lead;
      want.z += this.velocity.z * lead;
      want.y = this.ground(want.x, want.z, root.y) + foot;
      // Legs do not reach down over an edge.
      if (want.y < root.y - B.height * k) want.y = root.y + foot;
      if (Number.isNaN(l.foot.x)) l.foot.copy(want);
      if (flying) {
        l.foot.lerp(want.setY(root.y + (B.height * 0.32 + foot) * (0.4 + this.lifted * 0.6)), 1 - Math.exp(-16 * dt));
        l.t = -1;
      } else if (l.t < 0) {
        const pair = i === 0 || i === 3 ? 0 : 1;
        const err = Math.hypot(want.x - l.foot.x, want.z - l.foot.z);
        const limit = B.stride! * 0.42 * k;
        if (this.down < 0.5 && ((err > limit && !busy[1 - pair]) || err > limit * 2.6)) {
          l.t = 0;
          l.from.copy(l.foot);
          busy[pair] = true;
        }
      }
      if (l.t >= 0) {
        l.t += dt / swing;
        const t = Math.min(1, l.t);
        const e = t * t * (3 - 2 * t);
        l.to.copy(want);
        l.foot.lerpVectors(l.from, l.to, e);
        l.foot.y += Math.sin(t * Math.PI) * B.lift! * k * Math.min(1, 0.45 + speed * 0.2);
        if (l.t >= 1) {
          l.t = -1;
          l.foot.copy(want);
          this.onStep?.(l.foot);
        }
      }
      const y = (l.t >= 0 ? Math.max(root.y - B.height * k, this.ground(l.foot.x, l.foot.z, root.y)) + foot : l.foot.y) - root.y;
      sum += y;
      front += l.out.z > 0 ? y : -y;
      left += l.out.x > 0 ? y : -y;
    });
    // The body rides on the feet.
    const base = sum / 4 - foot;
    const high = B.height * k * (1 - this.crouch * 0.38) * (1 - this.down * 0.78);
    const bob = Math.sin(this.time * (speed > 0.2 ? (Math.PI * 2) / (swing * 2) : 1.6)) * (speed > 0.2 ? 0.02 : 0.008) * B.height * (1 - this.down);
    const body = this.bones.get('body')!;
    const by = flying ? (B.height * 0.82) * k : base + high + bob;
    const near = Math.abs(this.legs[0].hip.z) * k * 2 + B.spread! * k * 1.4;
    const pitch = Math.atan2(-front / 2, near) * 0.75;
    const lean = Math.atan2(left / 2, near) * 0.75;
    this.tilt.x = damp(this.tilt.x, flying ? THREE.MathUtils.clamp(-this.velocity.y * 0.045, -0.5, 0.6) : pitch + THREE.MathUtils.clamp(vz * 0.012, -0.08, 0.1) - this.crouch * 0.12, 9, dt);
    this.tilt.z = damp(this.tilt.z, flying ? 0 : lean - THREE.MathUtils.clamp(vx * 0.012, -0.1, 0.1) + this.down * 0.16, 9, dt);
    e0.set(this.tilt.x + this.shove.x * 0.5, 0, this.tilt.z + this.shove.z * 0.5);
    body.quaternion.setFromEuler(e0);
    body.position.y = damp(body.position.y || by / k, by / k, 20, dt);
    if (this.kind === 'mauler') {
      const h = this.bones.get('head')!;
      this.turret = damp(this.turret, THREE.MathUtils.clamp(this.aimYaw, -0.7, 0.7), 8, dt);
      e0.set(THREE.MathUtils.clamp(-this.aimPitch, -0.5, 0.6) + this.down * 0.5, this.turret, 0);
      h.quaternion.slerp(q0.setFromEuler(e0), 1 - Math.exp(-10 * dt));
    } else if (this.kind === 'bulwark') {
      const tu = this.bones.get('turret')!;
      this.turret += THREE.MathUtils.clamp(this.aimYaw - this.turret, -1.7 * dt, 1.7 * dt);
      e0.set(0, this.turret, 0);
      tu.quaternion.setFromEuler(e0);
      const g = this.bones.get('gun')!;
      e0.set(THREE.MathUtils.clamp(-this.aimPitch, -0.6, 0.5) + this.down * 0.4, 0, 0);
      g.quaternion.slerp(q0.setFromEuler(e0), 1 - Math.exp(-7 * dt));
      this.side += this.spin * 30 * dt;
      this.bones.get('barrels')!.rotation.z = this.side;
    }
    // Two-bone legs, bent outwards and up.
    const inv = 1 / k;
    for (const l of this.legs) {
      v1.copy(l.hip).applyQuaternion(body.quaternion);
      v1.y += body.position.y;
      const dx = l.foot.x - root.x;
      const dz = l.foot.z - root.z;
      v2.set((dx * c - dz * s) * inv, (l.foot.y - root.y) * inv, (dx * s + dz * c) * inv);
      const u = F.up!;
      const w = F.lo!;
      v3.subVectors(v2, v1);
      const far = v3.length();
      const d = Math.min(far, u + w - 0.002);
      v3.divideScalar(far || 1);
      const end = v2.copy(v1).addScaledVector(v3, d);
      const x = (u * u - w * w + d * d) / (2 * d);
      const h = Math.sqrt(Math.max(0, u * u - x * x));
      const pole = v0.set(l.out.x, 0.55, l.out.z);
      pole.addScaledVector(v3, -pole.dot(v3)).normalize();
      const knee = pole.multiplyScalar(h).addScaledVector(v3, x).add(v1);
      this.segment(l.bones[0], v1, knee, l.out);
      this.segment(l.bones[1], knee, end, l.out);
      if (l.bones[2]) {
        l.bones[2].position.copy(end);
        l.bones[2].rotation.set(l.t >= 0 ? 0.35 : 0, Math.atan2(l.out.x, l.out.z), 0);
      }
    }
  }

  /** Hangs a leg part from p so that it ends at q, its armour facing outwards. */
  private segment(o: THREE.Object3D, p: THREE.Vector3, q: THREE.Vector3, out: THREE.Vector3): void {
    const y = Machine.y.subVectors(p, q).normalize();
    const z = Machine.z.copy(out).addScaledVector(y, -out.dot(y)).normalize();
    const x = Machine.x.crossVectors(y, z);
    o.quaternion.setFromRotationMatrix(m0.makeBasis(x, y, z));
    o.position.copy(p);
  }

  private static x = new THREE.Vector3();
  private static y = new THREE.Vector3();
  private static z = new THREE.Vector3();

  /** A place on one part, in the world. */
  public at(part: string, x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    return out.set(x, y, z).applyMatrix4(this.bones.get(part)!.matrixWorld);
  }

  /** Where shots land. World matrices must be up to date. One that has shrunk stays as thick as it was: nobody could hit it otherwise. */
  public solids(): Shape[] {
    const S = SHAPES[this.kind];
    const thick = this.build.scale * Math.max(1, this.root.scale.x);
    for (let i = 0; i < S.length; i++) {
      const [part, a, b] = S[i];
      const m = this.bones.get(part)!.matrixWorld;
      const o = this.shapes[i];
      o.a.set(a[0], a[1], a[2]).applyMatrix4(m);
      o.b.set(b[0], b[1], b[2]).applyMatrix4(m);
      o.r = this.broken.has(part) ? 0 : S[i][3] * thick;
    }
    return this.shapes;
  }

  /** How it is drawn: 0 with every triangle, higher steps with fewer; `hidden` leaves out all but its shadow. */
  public detail(step: number, hidden = false): void {
    draw(this.mesh, step);
    hide(this.mesh, hidden);
  }

  public dispose(): void {
    this.root.removeFromParent();
    this.material.dispose();
    this.mesh.skeleton.dispose();
  }
}
