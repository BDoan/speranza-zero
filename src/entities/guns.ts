import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { assets } from '../assets/loader';
import { fits, fitted, isOdd, oddOn, PartKind, plainly, SIDE_GUNS } from '../combat/ballistics';
import { ownGun, PROPPED } from '../config/ownguns';
import { refine, rough, shade } from '../engine/detail';
import { GadgetId, OddId, PlainGun, WeaponBuild, WeaponPlatformId } from '../types/game';
import { EntityLight, entityShading } from '../world/materials';
import type { Owned } from './coat';
import { OddMoves } from './oddParts';
import { Quirk } from './quirks';

type V3 = [number, number, number];

/**
 * How a gun's moving part moves: a bolt that slides back, barrels that tip open to load, a lever under the
 * grip, a saw blade that spins flat, a cylinder that turns on by one, a governor that whirls, a bundle of barrels,
 * a string that lets go, a stapler that bites, a lamp that goes round. Some have nothing that moves.
 */
export type Motion = 'slide' | 'break' | 'lever' | 'spinz' | 'turn' | 'spin' | 'barrels' | 'string' | 'snap' | 'lamp' | 'none';

interface SocketData {
  barrel: V3;
  lengths: Record<string, number>;
  mag: V3;
  optic: V3;
  eject: V3;
  left: V3;
  right: V3;
  stock: V3;
  /** How far the moving part goes: metres for a bolt, degrees or turns for the others; for a string, what is left of it. */
  bolt: number;
  pump?: boolean;
  move?: Motion;
  /** What the moving part turns about. */
  pivot?: V3;
  /** From the end of the barrel to where shots leave. */
  tip?: number;
  /** Where the second thing that moves is at home. */
  pop?: V3;
  /** How much further forward the open sight sits, in metres, where the rail is a short one. */
  iron?: number;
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
export const UNUSUAL: readonly WeaponPlatformId[] = ['twiceshy', 'bellringer', 'sawtooth', 'cloudburst', 'livewire', 'millrace', 'hush', 'riveter', 'stoker', 'breakwater'];
/** The plain guns lie in one file together, because somebody has one in every raid. */
export const PLAIN_GUNS: readonly WeaponPlatformId[] = ['clerk9', 'biscuit45', 'farmhand30', 'gatecrash12', 'postman5', 'porter60'] satisfies PlainGun[];
/** The file with the shapes of a gun, if they are not in the common one. */
const fileOf = (g: WeaponPlatformId): GunFile | null => (PLAIN_GUNS.includes(g) ? 'plain' : SIDE_GUNS.includes(g) ? 'sidearms' : UNUSUAL.includes(g) ? g : null);
/** What is shown when that file could not be loaded. */
const STAND_IN: Partial<Record<WeaponPlatformId, WeaponPlatformId>> = { twiceshy: 'kestrel12', bellringer: 'ferro308', biscuit45: 'vesper9', farmhand30: 'ferro308', gatecrash12: 'kestrel12', peashooter: 'vesper9', lastword: 'vesper9', partypopper: 'kestrel12', cryforhelp: 'kestrel12' };
/** What is not always there: an unusual gun, all the odd parts together, everything that is thrown, what paints the guns that belong to somebody, or what comes along with their tricks. */
export type GunFile = WeaponPlatformId | 'plain' | 'sidearms' | 'oddities' | 'gadgets' | 'paint' | 'tricks';
const SHARED: readonly GunFile[] = ['plain', 'sidearms', 'oddities', 'gadgets', 'paint', 'tricks'];
/** So many painted guns are kept at the same time. */
const STRIPS = 18;
/** The unusual guns among these files. */
export const gunsAmong = (files: readonly GunFile[]): WeaponPlatformId[] => files.filter((f): f is WeaponPlatformId => !SHARED.includes(f));

/** The files a gun needs besides the common one. */
export function filesOf(b: WeaponBuild): GunFile[] {
  const file = fileOf(b.platform);
  return [...(file ? [file] : []), ...(oddOn(b).size ? (['oddities'] as const) : []), ...(fitted(b).own ? (['paint'] as const) : [])];
}

/** What it needs in a raid on top of that. */
export const propsOf = (b: WeaponBuild): GunFile[] => (PROPPED.has(fitted(b).own ?? '') ? ['tricks'] : []);

/** What stands about the odd parts beside their models: what moves turns about these places, and how long the barrels are. */
interface OddData {
  pivots: Record<string, V3>;
  lengths: Record<string, number>;
}
/** Metres above the rail to look through a sight. */
const SIGHT: Partial<Record<string, number>> = { scope4x: 0.043, weathercock: 0.03, seats: 0.0365, orb: 0.0425 };
/** Too small for a shadow of their own. */
const SMALL = ['optic_orb_move', 'barrel_candles_move', 'mag_bowl_move', 'mag_bowl_glass', 'mag_jack_move', 'mag_jack_pop', 'hush_pop', 'riveter_pop', 'stoker_pop'];

const ease = (x: number): number => x * x * (3 - 2 * x);
const share = (x: number, a: number, b: number): number => Math.min(1, Math.max(0, (x - a) / (b - a)));

/** One finished gun. The muzzle points along -Z; the origin is where the grip meets the receiver. */
export class Gun {
  public readonly group = new THREE.Group();
  /** Everything that is drawn of it. */
  public readonly meshes: THREE.Mesh[] = [];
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
    /** Parts out of other files than the body, each with a material of its own. */
    extras: THREE.Mesh[],
    /** What moves on the odd parts, if it has any. */
    public readonly odd: OddMoves | null,
    /** What else moves on a household gun. */
    public readonly quirk: Quirk | null,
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
    this.group.add(body, this.hinge, this.well, ...extras);
    if (quirk) this.group.add(quirk.part);
    const paints = new Set<THREE.Material>();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.receiveShadow = true;
      if (!m.isMesh) return;
      paints.add(m.material as THREE.Material);
      this.meshes.push(m);
    });
    paints.delete(body.material as THREE.Material);
    // Whoever throws the gun away only knows its body.
    (body.material as THREE.Material).addEventListener('dispose', () => paints.forEach((m) => m.dispose()));
    for (const m of this.meshes) {
      while (!refine(m.geometry));
      if (m !== bolt && m !== mag && m.geometry !== NONE && !SMALL.includes(m.name)) m.add(shade(darkOf(m.geometry)));
    }
  }

  public fired(): void {
    this.kick = 1;
    this.since = 0;
    this.notch++;
    this.odd?.fired();
    this.quirk?.fired();
  }

  /** The middle of the magazine, in the world. */
  public magazine(out: THREE.Vector3): THREE.Vector3 {
    return this.mag.localToWorld(out.copy(this.sockets.mag).setY(this.sockets.mag.y - 0.07));
  }

  /** Moves the parts. Runs after the hands have put the magazine where they want it. */
  public update(dt: number): void {
    this.kick = Math.max(0, this.kick - dt * 14);
    this.since += dt;
    this.spin = Math.max(0, this.spin - dt * 1.5);
    this.odd?.update(dt);
    this.quirk?.update(dt);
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
      case 'lamp':
        // Never stands still: it is on duty.
        this.speed += (Math.max(0.07, this.spin) - this.speed) * (1 - Math.exp(-5 * dt));
        h.z += this.speed * this.travel * dt;
        break;
      case 'string': {
        // Lets go, hums, and is drawn again.
        const d = this.quirk?.drawn ?? 1;
        const hum = Math.exp(-13 * this.since) * Math.cos(75 * this.since);
        this.bolt.scale.z = Math.max(0.02, this.travel + (1 - this.travel) * ease(d) - (d < 1 ? 0.12 * hum : 0));
        break;
      }
      case 'snap':
        h.x = -Math.sin(Math.min(1, this.kick) * Math.PI) * THREE.MathUtils.degToRad(this.travel);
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

/** A shape and its paint, to be drawn many times over. */
export interface Loose {
  shape: THREE.BufferGeometry;
  paint: THREE.MeshStandardMaterial;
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
const NOWHERE = new THREE.Vector3();
const vec = (a: V3): THREE.Vector3 => new THREE.Vector3(...a);

/** The bowl round the fish, a globe full of snow: clear in the middle, bright round the edge. */
function glass(paint: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const m = paint.clone();
  m.onBeforeCompile = (s, r) => {
    paint.onBeforeCompile(s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a = .1 + .75 * pow( 1. - saturate( dot( normal, normalize( vViewPosition ) ) ), 2.2 );');
  };
  m.customProgramCacheKey = () => `${paint.customProgramCacheKey()}-glass`;
  m.map = m.normalMap = m.roughnessMap = m.metalnessMap = m.aoMap = m.emissiveMap = null;
  m.emissive.set(0);
  m.color.set('#8fd0ee');
  m.roughness = 0.05;
  m.metalness = 0;
  m.transparent = true;
  m.depthWrite = false;
  return m;
}

/** Puts guns together from their parts, the way the player built them. */
export class GunRack {
  private shelves = new Map<GunFile, Shelf>();
  private oddData: OddData = { pivots: {}, lengths: {} };
  private bodies = new Map<string, { geometry: THREE.BufferGeometry; tip: number }>();
  private singles = new Map<string, THREE.BufferGeometry>();
  private painter: typeof import('./coat') | null = null;
  /** What guns of somebody's own are painted with, the one used last at the end. */
  private strips = new Map<string, THREE.Texture>();
  /** What rivals bring to the next raid that is not in the common file. */
  public around: GunFile[] = [];
  /** Those whose own gun has been taken off them. They carry an ordinary one of its kind. */
  public robbed: readonly string[] = [];

  private constructor(
    private common: Shelf,
    private sockets: Record<string, SocketData>
  ) {}

  public static async load(): Promise<GunRack> {
    const [gltf, sockets, own, plain, side] = await Promise.all([
      assets.model('guns/guns.glb'),
      assets.json<Record<string, SocketData>>('guns/sockets.json'),
      assets.json<Record<string, SocketData>>('guns/arsenal.json'),
      assets.json<Record<string, SocketData>>('guns/plain.json'),
      assets.json<Record<string, SocketData>>('guns/sidearms.json')
    ]);
    return new GunRack(shelf(gltf.scene), { ...sockets, ...own, ...plain, ...side });
  }

  /** Fetches these files. Never fails: what does not come is shown as something plainer. */
  public async need(files: Iterable<GunFile>): Promise<void> {
    await Promise.all(
      [...new Set(files)].map(async (f) => {
        if (this.has(f)) return;
        try {
          if (f === 'paint') {
            const painter = await import('./coat');
            await painter.lettering();
            this.painter = painter;
            return;
          }
          const [model, data] = await Promise.all([assets.model(`guns/${f}.glb`), f === 'oddities' ? assets.json<OddData>('guns/oddities.json') : null]);
          if (this.shelves.has(f)) return;
          if (data) this.oddData = data;
          this.shelves.set(f, shelf(model.scene));
        } catch (e) {
          console.warn(`${f} did not load`, e);
        }
      })
    );
  }

  /** Puts the pictures of these files on the graphics card before they are first seen, and takes the others off it. */
  public show(files: Iterable<GunFile>, renderer: THREE.WebGLRenderer): void {
    const keep = new Set(files);
    this.shelves.forEach((s, f) => {
      for (const t of pictures(s.base)) {
        if (keep.has(f)) renderer.initTexture(t);
        // It comes back by itself when it is drawn again.
        else t.dispose();
      }
    });
  }

  /** True when this file is here. The common guns need none. */
  public has(f: GunFile): boolean {
    return f === 'paint' ? !!this.painter : this.shelves.has(f) || (!SHARED.includes(f) && !fileOf(f as WeaponPlatformId));
  }

  /** True when this gun can be shown as it is. */
  public complete(b: WeaponBuild): boolean {
    return filesOf(b).every((f) => this.has(f));
  }

  /** What rivals may carry now. */
  public ready(): GunFile[] {
    return this.around.filter((f) => this.has(f));
  }

  /** Forgets the shapes of all the guns that were put together so far. Those still in somebody's hands go on as before. */
  public clear(): void {
    this.bodies.forEach((b) => b.geometry.dispose());
    this.singles.forEach((g) => g !== NONE && g.dispose());
    this.bodies.clear();
    this.singles.clear();
    this.strips.forEach((t) => t.dispose());
    this.strips.clear();
  }

  /** The paint of somebody's own gun, for looking at it from close by if `fine`. */
  private strip(b: Owned, fine = false): THREE.Texture {
    const key = this.painter!.stripKey(b) + (fine ? '/fine' : '');
    const t = this.strips.get(key) ?? this.painter!.stripOf(b, fine ? 16 : 8);
    this.strips.delete(key);
    this.strips.set(key, t);
    for (const [k, old] of this.strips) {
      if (this.strips.size <= STRIPS) break;
      // Should somebody still carry it, it comes back by itself.
      old.dispose();
      this.strips.delete(k);
    }
    return t;
  }

  /** Paints the gun that this one will bring, so that nobody has to wait for that later. Null when it is painted already, or cannot be. */
  public paint(name: string): THREE.Texture | null {
    const mine = ownGun(name);
    if (!this.painter || !mine || this.robbed.includes(mine.id) || !this.has(mine.gun)) return null;
    const b: Owned = { platform: mine.gun, own: mine.id, barrel: 'standard' };
    return this.strips.has(this.painter.stripKey(b)) ? null : this.strip(b);
  }

  private material(light: EntityLight, base = this.common.base): THREE.MeshStandardMaterial {
    const m = base.clone();
    m.name = 'gun';
    m.envMapIntensity = 1;
    m.onBeforeCompile = (s) => entityShading(s, light);
    m.customProgramCacheKey = () => 'entity-gun';
    return m;
  }

  /** One part by itself, with `about` in the middle. The same part may be wanted about different places: then each has a `key`. */
  private single(from: Shelf, name: string, about?: THREE.Vector3, key = name): THREE.BufferGeometry {
    let g = this.singles.get(key);
    if (!g) {
      const part = from.parts.get(name);
      g = part ? plainGeometry(part, about?.clone().negate()) : NONE;
      this.singles.set(key, g);
    }
    return g;
  }

  /** The shape and the paint of a loose part, for things that lie about in numbers: bolts, rivets. They fly along -Z. */
  public loose(g: WeaponPlatformId, part: string, light: EntityLight): Loose | null {
    return this.many(this.shelves.get(g), `${g}_${part}`, light);
  }

  /** The same of something to throw, or of what becomes of it: 'duck', 'snowman'. It stands on the floor and faces +Z. */
  public gadgets(name: string, light: EntityLight): Loose | null {
    return this.many(this.shelves.get('gadgets'), name, light);
  }

  /** The same of what comes along with somebody's trick: 'bus', 'gnome'. */
  public tricks(name: string, light: EntityLight): Loose | null {
    return this.many(this.shelves.get('tricks'), name, light);
  }

  /** Gets one more file in the middle of a raid, and its pictures onto the graphics card. */
  public async bring(file: GunFile, renderer: THREE.WebGLRenderer): Promise<void> {
    await this.need([file]);
    const s = this.shelves.get(file);
    if (s) for (const t of pictures(s.base)) renderer.initTexture(t);
  }

  private many(from: Shelf | undefined, name: string, light: EntityLight): Loose | null {
    if (!from?.parts.has(name)) return null;
    const paint = this.material(light, from.base);
    const lit = paint.onBeforeCompile;
    // Each of them stands somewhere else, and is lit there.
    paint.onBeforeCompile = (s, r) => {
      lit(s, r);
      s.vertexShader = s.vertexShader.replace('vWPos = ( modelMatrix * vec4', 'vWPos = ( modelMatrix * instanceMatrix * vec4');
    };
    paint.customProgramCacheKey = () => 'entity-gun-many';
    return { shape: this.single(from, name), paint: name.endsWith('_glass') ? glass(paint) : paint };
  }

  /** Something to throw as a thing of its own, with everything that belongs to it: for a hand, a belt, a picture. */
  public gadget(id: GadgetId, light: EntityLight): THREE.Mesh | null {
    const from = this.shelves.get('gadgets');
    if (!from?.parts.has(id)) return null;
    const paint = this.material(light, from.base);
    const one = (name: string): THREE.Mesh => new THREE.Mesh(this.single(from, name), name.endsWith('_glass') ? glass(paint) : paint);
    const m = one(id);
    for (const n of [`${id}_move`, `${id}_glass`]) if (from.parts.has(n)) m.add(one(n));
    return m;
  }

  /** What this gun throws, as a thing of its own: a saw blade, a canister. Its flight is along -Z. */
  public thrown(g: WeaponPlatformId, light: EntityLight): THREE.Mesh | null {
    const from = this.shelves.get(g);
    if (!from?.parts.has(`${g}_shot`)) return null;
    const m = new THREE.Mesh(this.single(from, `${g}_shot`), this.material(light, from.base));
    m.castShadow = true;
    return m;
  }

  /** An odd part with its socket in the middle, and on it whatever moves. Every piece is noted by its name. */
  private odd(name: string, paint: THREE.MeshStandardMaterial, pieces?: Map<string, THREE.Mesh>): THREE.Mesh {
    const shelf = this.shelves.get('oddities')!;
    const one = (n: string): THREE.Mesh => {
      const about = this.oddData.pivots[n];
      const turn = about ? vec(about) : NOWHERE;
      const m = new THREE.Mesh(this.single(shelf, n, turn), n.endsWith('_glass') ? glass(paint) : paint);
      m.name = n;
      m.position.copy(turn);
      pieces?.set(n, m);
      return m;
    };
    const part = one(name);
    for (const n of [`${name}_move`, `${name}_pop`, `${name}_glass`]) if (shelf.parts.has(n)) part.add(one(n));
    return part;
  }

  /** The files needed to show this part of a gun. */
  public filesFor(kind: PartKind, id: string, gun: WeaponPlatformId): GunFile[] {
    const file = fileOf(gun);
    return isOdd(kind, id) ? ['oddities'] : file && (kind === 'barrel' || kind === 'mag') ? [file] : [];
  }

  /** One part by itself, as it looks on this gun. Null when there is no such thing, or its file is not here. */
  public part(kind: PartKind, id: string, gun: WeaponPlatformId, light: EntityLight): THREE.Mesh | null {
    if (isOdd(kind, id)) {
      const s = this.shelves.get('oddities');
      return s ? this.odd(`${kind}_${id}`, this.material(light, s.base)) : null;
    }
    const from = kind === 'barrel' || kind === 'mag' ? (this.shelfOf(gun) ?? this.common) : this.common;
    const name = kind === 'barrel' ? `${gun}_barrel_${id}` : kind === 'mag' ? (from.parts.has(`${gun}_${id}`) ? `${gun}_${id}` : `${gun}_mag`) : `${kind}_${id}`;
    const part = from.parts.get(name);
    return part ? new THREE.Mesh(plainGeometry(part), this.material(light, from.base)) : null;
  }

  /** Where the shapes of a gun lie that has a file of its own, or shares one with the other plain guns. */
  private shelfOf(gun: WeaponPlatformId): Shelf | undefined {
    const file = fileOf(gun);
    return file ? this.shelves.get(file) : undefined;
  }

  /** The build as far as its files are here. */
  private loaded(b: WeaponBuild): WeaponBuild {
    const file = fileOf(b.platform);
    const gun = !file || this.has(file) ? b : { ...b, platform: STAND_IN[b.platform] ?? 'carbine74' };
    return this.has('oddities') ? fitted(gun) : plainly(gun);
  }

  /** `fine`: it will be looked at from close by. */
  public assemble(build: WeaponBuild, light: EntityLight, fine = false): Gun {
    const b = this.loaded(build);
    const id = b.platform;
    const s = this.sockets[id];
    const own = this.shelfOf(id);
    const from = own ?? this.common;
    const odd = oddOn(b);
    const end = vec(s.barrel).add(new THREE.Vector3(0, 0, -(s.lengths[b.barrel] ?? this.oddData.lengths[b.barrel] ?? 0)));
    const motion = s.move ?? 'slide';
    const pivot = s.pivot ? vec(s.pivot) : new THREE.Vector3();

    // Sight and muzzle are the same for every gun and lie in the common file, unless they are odd.
    const optic = fits(id, 'optic') && !odd.has(b.optic as OddId) ? `optic_${b.optic}` : '';
    const muzzle = fits(id, 'muzzle') && !odd.has(b.muzzle as OddId) ? `muzzle_${b.muzzle}` : '';
    const outfit = (): THREE.BufferGeometry[] => {
      const list: THREE.BufferGeometry[] = [];
      if (optic) list.push(plainGeometry(this.common.parts.get(optic)!, vec(s.optic).add(new THREE.Vector3(0, 0, b.optic === 'iron' ? -(s.iron ?? 0) : 0))));
      if (muzzle) list.push(plainGeometry(this.common.parts.get(muzzle)!, end));
      return list;
    };
    const tipOf = (g: THREE.BufferGeometry): number => {
      g.computeBoundingBox();
      return g.boundingBox!.min.z;
    };
    const key = `${id}/${b.barrel}/${optic}/${muzzle}`;
    let body = this.bodies.get(key);
    if (!body) {
      const list = [plainGeometry(from.parts.get(`${id}_body`)!)];
      const barrel = from.parts.get(`${id}_barrel_${b.barrel}`);
      if (barrel && motion !== 'break') list.push(plainGeometry(barrel));
      const extras = own ? [] : outfit();
      const tip = extras.length && muzzle ? tipOf(extras[extras.length - 1]) : end.z - (s.tip ?? 0);
      body = { geometry: mergeGeometries([...list, ...extras])!, tip };
      this.bodies.set(key, body);
    }
    let { tip } = body;
    const extras: THREE.Mesh[] = [];
    if (own && (optic || muzzle)) {
      let extra = this.bodies.get(`${key}/extra`);
      if (!extra) {
        const list = outfit();
        extra = { geometry: mergeGeometries(list)!, tip: muzzle ? tipOf(list[list.length - 1]) : tip };
        this.bodies.set(`${key}/extra`, extra);
      }
      tip = extra.tip;
      extras.push(new THREE.Mesh(extra.geometry, this.material(light)));
    }
    const mat = this.material(light, from.base);
    // Somebody's own gun is painted, but not every part of it. What turns has its pivot in the middle and has to be told where that is.
    const P = b.own ? this.painter : null;
    const strip = P && this.strip(b, fine);
    const coat = (about?: THREE.Vector3): THREE.MeshStandardMaterial => P!.coat(this.material(light, from.base), strip!, id, about);
    const skin = P ? coat() : mat;
    const over = P?.takes(id);
    const turned = (on: boolean | undefined): THREE.MeshStandardMaterial => (!on ? mat : pivot.lengthSq() ? coat(pivot) : skin);
    const moving = motion === 'break' ? `${id}_barrel_${b.barrel}` : `${id}_bolt`;
    const bolt = new THREE.Mesh(this.single(from, moving, pivot), turned(over?.bolt));
    bolt.visible = bolt.geometry !== NONE;
    let quirk: Quirk | null = null;
    if (s.pop && from.parts.has(`${id}_pop`)) {
      const at = vec(s.pop);
      // The marshmallow changes its colour, and only the marshmallow.
      const pop = new THREE.Mesh(this.single(from, `${id}_pop`, at), id === 'stoker' ? this.material(light, from.base) : mat);
      pop.name = `${id}_pop`;
      pop.position.copy(at);
      quirk = new Quirk(id, pop);
    }

    // The odd parts, and each thing on them that moves.
    const pieces = new Map<string, THREE.Mesh>();
    let mag: THREE.Mesh | null = null;
    if (odd.size) {
      const paint = this.material(light, this.shelves.get('oddities')!.base);
      const fit = (kind: 'optic' | 'barrel' | 'muzzle' | 'mag', at: THREE.Vector3): THREE.Mesh | null => {
        if (!odd.has(b[kind] as OddId)) return null;
        const m = this.odd(`${kind}_${b[kind]}`, paint, pieces);
        m.position.copy(at);
        return m;
      };
      const horn = fit('muzzle', end);
      if (horn) tip = end.z + tipOf(horn.geometry);
      extras.push(...[fit('optic', vec(s.optic)), fit('barrel', vec(s.barrel)), horn].filter((m) => m !== null));
      const load = fit('mag', vec(s.mag));
      // The hand that changes the magazine moves it from where the gun's own one is: from zero.
      if (load) mag = new THREE.Mesh(NONE, paint).add(load);
    }
    // Magazines can be swapped on some guns and are a fixed part of others.
    const load = from.parts.has(`${id}_${b.mag}`) ? `${id}_${b.mag}` : `${id}_mag`;
    const swings = motion === 'turn' || motion === 'break';
    mag ??= new THREE.Mesh(this.single(from, load, swings ? pivot : undefined), swings ? turned(over?.mag) : over?.mag ? skin : mat);
    const sight = vec(s.optic).add(new THREE.Vector3(0, SIGHT[b.optic] ?? 0.034, 0));
    return new Gun(
      { ...build },
      { left: vec(s.left), right: vec(s.right), stock: vec(s.stock), mag: vec(s.mag), eject: vec(s.eject), sight },
      new THREE.Mesh(body.geometry, skin),
      bolt,
      mag,
      extras,
      pieces.size ? new OddMoves(pieces) : null,
      quirk,
      motion,
      s.bolt,
      pivot,
      new THREE.Vector3(end.x, end.y, tip)
    );
  }
}
