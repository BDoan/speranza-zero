import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { assets } from '../assets/loader';
import { fits, fitted } from '../combat/ballistics';
import { refine, rough, shade } from '../engine/detail';
import { WeaponBuild, WeaponPlatformId } from '../types/game';
import { EntityLight, entityShading } from '../world/materials';

type V3 = [number, number, number];

/**
 * How a gun's moving part moves: a bolt that slides back, barrels that tip open to load, a lever under the
 * grip, a saw blade that spins flat, a cylinder that turns on by one, a governor that whirls, a bundle of barrels.
 */
export type Motion = 'slide' | 'break' | 'lever' | 'spinz' | 'turn' | 'spin' | 'barrels';

interface SocketData {
  barrel: V3;
  lengths: Record<string, number>;
  mag: V3;
  optic: V3;
  eject: V3;
  left: V3;
  right: V3;
  stock: V3;
  /** How far the moving part goes: metres for a bolt, degrees or turns for the others. */
  bolt: number;
  pump?: boolean;
  move?: Motion;
  /** What the moving part turns about. */
  pivot?: V3;
  /** From the end of the barrel to where shots leave. */
  tip?: number;
}

export interface GunSockets {
  left: THREE.Vector3;
  right: THREE.Vector3;
  stock: THREE.Vector3;
  mag: THREE.Vector3;
  eject: THREE.Vector3;
  sight: THREE.Vector3;
}

/** The unusual guns: each comes in a file of its own, loaded when somebody carries one. */
export const UNUSUAL: readonly WeaponPlatformId[] = ['twiceshy', 'bellringer', 'sawtooth', 'cloudburst', 'livewire', 'millrace'];
/** What is shown when that file could not be loaded. */
const STAND_IN: Partial<Record<WeaponPlatformId, WeaponPlatformId>> = { twiceshy: 'kestrel12', bellringer: 'ferro308' };

const ease = (x: number): number => x * x * (3 - 2 * x);
const share = (x: number, a: number, b: number): number => Math.min(1, Math.max(0, (x - a) / (b - a)));

/** One finished gun. The muzzle points along -Z; the origin is where the grip meets the receiver. */
export class Gun {
  public readonly group = new THREE.Group();
  public readonly muzzle = new THREE.Vector3();
  /** 0..1: how fast the turning parts turn. Whoever holds the gun keeps setting it; left alone it runs out. */
  public spin = 0;
  private kick = 0;
  private since = 9;
  private angle = 0;
  private notch = 0;
  private speed = 0;
  private hinge = new THREE.Group();
  private well = new THREE.Group();

  constructor(
    public readonly build: WeaponBuild,
    public readonly sockets: GunSockets,
    public readonly body: THREE.Mesh,
    public readonly bolt: THREE.Mesh,
    public readonly mag: THREE.Mesh,
    /** Sight and muzzle, when they are not part of the body. */
    public readonly extra: THREE.Mesh | null,
    private motion: Motion,
    private travel: number,
    pivot: THREE.Vector3,
    muzzle: THREE.Vector3
  ) {
    this.muzzle.copy(muzzle);
    this.hinge.position.copy(pivot);
    if (motion === 'turn' || motion === 'break') this.well.position.copy(pivot);
    this.hinge.add(bolt);
    this.well.add(mag);
    this.group.add(body, this.hinge, this.well);
    if (extra) {
      this.group.add(extra);
      // Whoever throws the gun away only knows its body.
      (body.material as THREE.Material).addEventListener('dispose', () => (extra.material as THREE.Material).dispose());
    }
    for (const m of this.meshes) m.receiveShadow = true;
    this.group.add(shade(darkOf(body.geometry)));
  }

  public get meshes(): THREE.Mesh[] {
    return this.extra ? [this.body, this.bolt, this.mag, this.extra] : [this.body, this.bolt, this.mag];
  }

  public fired(): void {
    this.kick = 1;
    this.since = 0;
    this.notch++;
  }

  /** Moves the parts. Runs after the hands have put the magazine where they want it. */
  public update(dt: number): void {
    this.kick = Math.max(0, this.kick - dt * 14);
    this.since += dt;
    this.spin = Math.max(0, this.spin - dt * 1.5);
    const h = this.hinge.rotation;
    switch (this.motion) {
      case 'slide':
        this.bolt.position.z = Math.sin(Math.min(1, this.kick) * Math.PI) * this.travel;
        break;
      case 'lever':
        // Down and forward, then home again.
        h.x = Math.sin(ease(share(this.since, 0.07, 0.46)) * Math.PI) * THREE.MathUtils.degToRad(this.travel);
        break;
      case 'break': {
        // Opens as the hand takes the old shells out, and closes on the new ones.
        const open = this.mag.visible ? Math.min(1, -this.mag.position.y / 0.16) : 1;
        this.speed += (open - this.speed) * (1 - Math.exp(-26 * dt));
        h.x = -this.speed * THREE.MathUtils.degToRad(this.travel);
        this.well.rotation.x = h.x;
        this.mag.position.set(0, 0, open * 0.03);
        break;
      }
      case 'turn': {
        const to = (this.notch * Math.PI) / 3;
        this.angle += (to - this.angle) * (1 - Math.exp(-15 * dt));
        this.well.rotation.z = -this.angle;
        break;
      }
      case 'spinz': {
        // The motor idles, howls after a shot, and brings the next blade forward.
        const fresh = share(this.since, 0.16, 0.42);
        this.speed += ((this.since < 0.9 ? 1 : 0.16 + 0.5 * this.spin) - this.speed) * (1 - Math.exp(-7 * dt));
        h.y -= this.speed * this.travel * dt;
        this.bolt.visible = fresh > 0;
        this.bolt.position.z = (1 - ease(fresh)) * 0.12;
        this.bolt.scale.setScalar(0.4 + 0.6 * ease(fresh));
        break;
      }
      case 'spin':
        this.speed += (0.12 + 0.88 * this.spin - this.speed) * (1 - Math.exp(-5 * dt));
        h.y += this.speed * this.travel * dt;
        break;
      case 'barrels':
        this.speed += (this.spin - this.speed) * (1 - Math.exp(-9 * dt));
        h.z += this.speed * this.travel * dt;
        break;
    }
  }
}

/** Moves a part out of its packed form into plain metres. */
export function plainGeometry(m: THREE.Mesh, offset?: THREE.Vector3): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const src = m.geometry.getAttribute('position');
  const p = new Float32Array(src.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < src.count; i++) {
    v.fromBufferAttribute(src, i).applyMatrix4(m.matrixWorld);
    if (offset) v.add(offset);
    v.toArray(p, i * 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const n = m.geometry.getAttribute('normal');
  const u = m.geometry.getAttribute('uv');
  const nn = new Float32Array(n.count * 3);
  const q = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
  for (let i = 0; i < n.count; i++) v.fromBufferAttribute(n, i).applyMatrix3(q).normalize().toArray(nn, i * 3);
  g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
  const uu = new Float32Array(u.count * 2);
  for (let i = 0; i < u.count; i++) {
    uu[i * 2] = u.getX(i);
    uu[i * 2 + 1] = u.getY(i);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uu, 2));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(m.geometry.getIndex()!.array), 1));
  return g;
}

/** The parts of one file and the material they share. */
interface Shelf {
  parts: Map<string, THREE.Mesh>;
  base: THREE.MeshStandardMaterial;
}

function shelf(scene: THREE.Object3D): Shelf {
  const parts = new Map<string, THREE.Mesh>();
  let base!: THREE.MeshStandardMaterial;
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    parts.set(m.name || m.parent!.name, m);
    base = m.material as THREE.MeshStandardMaterial;
  });
  return { parts, base };
}

const pictures = (m: THREE.MeshStandardMaterial): THREE.Texture[] => [...new Set([m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap, m.emissiveMap])].filter((t) => t !== null);

/** What throws the shadow of a gun, for every shape that has been put together. */
const darks = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
function darkOf(g: THREE.BufferGeometry): THREE.BufferGeometry {
  let d = darks.get(g);
  if (!d) darks.set(g, (d = rough([g], 400, 0.02)));
  return d;
}

const NONE = new THREE.BufferGeometry();
const vec = (a: V3): THREE.Vector3 => new THREE.Vector3(...a);

/** Puts guns together from their parts, the way the player built them. */
export class GunRack {
  private shelves = new Map<WeaponPlatformId, Shelf>();
  private bodies = new Map<string, { geometry: THREE.BufferGeometry; tip: number }>();
  private singles = new Map<string, THREE.BufferGeometry>();
  /** The unusual guns that rivals bring to the next raid. */
  public around: WeaponPlatformId[] = [];

  private constructor(
    private common: Shelf,
    private sockets: Record<string, SocketData>
  ) {}

  public static async load(): Promise<GunRack> {
    const [gltf, sockets, own] = await Promise.all([
      assets.model('guns/guns.glb'),
      assets.json<Record<string, SocketData>>('guns/sockets.json'),
      assets.json<Record<string, SocketData>>('guns/arsenal.json')
    ]);
    return new GunRack(shelf(gltf.scene), { ...sockets, ...own });
  }

  /**
   * Fetches the files of these guns; the common ones are always there. Never fails: a gun whose file does
   * not come is shown as a plainer one.
   */
  public async need(guns: Iterable<WeaponPlatformId>): Promise<void> {
    await Promise.all(
      [...new Set(guns)].map(async (g) => {
        if (this.has(g)) return;
        try {
          const s = shelf((await assets.model(`guns/${g}.glb`)).scene);
          if (!this.shelves.has(g)) this.shelves.set(g, s);
        } catch (e) {
          console.warn(`${g} did not load`, e);
        }
      })
    );
  }

  /** Puts the pictures of these guns on the graphics card before they are first seen, and takes the other unusual ones off it. */
  public show(guns: Iterable<WeaponPlatformId>, renderer: THREE.WebGLRenderer): void {
    const keep = new Set(guns);
    this.shelves.forEach((s, g) => {
      for (const t of pictures(s.base)) {
        if (keep.has(g)) renderer.initTexture(t);
        // It comes back by itself when it is drawn again.
        else t.dispose();
      }
    });
  }

  /** True when this gun can be shown as it is. */
  public has(g: WeaponPlatformId): boolean {
    return !UNUSUAL.includes(g) || this.shelves.has(g);
  }

  /** Those that rivals may carry now. */
  public ready(): WeaponPlatformId[] {
    return this.around.filter((g) => this.has(g));
  }

  private material(light: EntityLight, base = this.common.base): THREE.MeshStandardMaterial {
    const m = base.clone();
    m.name = 'gun';
    m.envMapIntensity = 1;
    m.onBeforeCompile = (s) => entityShading(s, light);
    m.customProgramCacheKey = () => 'entity-gun';
    return m;
  }

  private single(from: Shelf, name: string, about?: THREE.Vector3): THREE.BufferGeometry {
    let g = this.singles.get(name);
    if (!g) {
      const part = from.parts.get(name);
      g = part ? plainGeometry(part, about?.clone().negate()) : NONE;
      this.singles.set(name, g);
    }
    return g;
  }

  /** What this gun throws, as a thing of its own: a saw blade, a canister. Its flight is along -Z. */
  public thrown(g: WeaponPlatformId, light: EntityLight): THREE.Mesh | null {
    const from = this.shelves.get(g);
    if (!from?.parts.has(`${g}_shot`)) return null;
    const m = new THREE.Mesh(this.single(from, `${g}_shot`), this.material(light, from.base));
    m.castShadow = true;
    return m;
  }

  public assemble(build: WeaponBuild, light: EntityLight): Gun {
    const b = fitted(this.has(build.platform) ? build : { ...build, platform: STAND_IN[build.platform] ?? 'carbine74' });
    const id = b.platform;
    const s = this.sockets[id];
    const own = this.shelves.get(id);
    const from = own ?? this.common;
    const end = vec(s.barrel).add(new THREE.Vector3(0, 0, -(s.lengths[b.barrel] ?? 0)));
    const motion = s.move ?? 'slide';
    const pivot = s.pivot ? vec(s.pivot) : new THREE.Vector3();

    // Sight and muzzle are the same for every gun and lie in the common file.
    const outfit = (): THREE.BufferGeometry[] => {
      const list: THREE.BufferGeometry[] = [];
      if (fits(id, 'optic')) list.push(plainGeometry(this.common.parts.get(`optic_${b.optic}`)!, vec(s.optic)));
      if (fits(id, 'muzzle')) list.push(plainGeometry(this.common.parts.get(`muzzle_${b.muzzle}`)!, end));
      return list;
    };
    const tipOf = (g: THREE.BufferGeometry): number => {
      g.computeBoundingBox();
      return g.boundingBox!.min.z;
    };
    const key = `${id}/${b.barrel}/${b.optic}/${b.muzzle}`;
    let body = this.bodies.get(key);
    if (!body) {
      const list = [plainGeometry(from.parts.get(`${id}_body`)!)];
      const barrel = from.parts.get(`${id}_barrel_${b.barrel}`);
      if (barrel && motion !== 'break') list.push(plainGeometry(barrel));
      const extras = own ? [] : outfit();
      const tip = extras.length && fits(id, 'muzzle') ? tipOf(extras[extras.length - 1]) : end.z - (s.tip ?? 0);
      body = { geometry: mergeGeometries([...list, ...extras])!, tip };
      while (!refine(body.geometry));
      this.bodies.set(key, body);
    }
    let extra: { geometry: THREE.BufferGeometry; tip: number } | undefined;
    if (own && (fits(id, 'optic') || fits(id, 'muzzle'))) {
      extra = this.bodies.get(`${key}/extra`);
      if (!extra) {
        const list = outfit();
        extra = { geometry: mergeGeometries(list)!, tip: fits(id, 'muzzle') ? tipOf(list[list.length - 1]) : body.tip };
        while (!refine(extra.geometry));
        this.bodies.set(`${key}/extra`, extra);
      }
    }
    const mat = this.material(light, from.base);
    const sight = vec(s.optic).add(new THREE.Vector3(0, b.optic === 'scope4x' ? 0.043 : 0.034, 0));
    const moving = motion === 'break' ? `${id}_barrel_${b.barrel}` : `${id}_bolt`;
    const bolt = new THREE.Mesh(this.single(from, moving, pivot), mat);
    bolt.visible = bolt.geometry !== NONE;
    // Magazines can be swapped on some guns and are a fixed part of others.
    const load = from.parts.has(`${id}_${b.mag}`) ? `${id}_${b.mag}` : `${id}_mag`;
    return new Gun(
      { ...build },
      { left: vec(s.left), right: vec(s.right), stock: vec(s.stock), mag: vec(s.mag), eject: vec(s.eject), sight },
      new THREE.Mesh(body.geometry, mat),
      bolt,
      new THREE.Mesh(this.single(from, load, motion === 'turn' || motion === 'break' ? pivot : undefined), mat),
      extra ? new THREE.Mesh(extra.geometry, this.material(light)) : null,
      motion,
      s.bolt,
      pivot,
      new THREE.Vector3(end.x, end.y, extra?.tip ?? body.tip)
    );
  }
}
