import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { assets } from '../assets/loader';
import { EntityLight, entityShading, newEntityLight } from '../world/materials';
import { Gun } from './guns';
import { detailReady, draw, hide, refine, rough, shade } from '../engine/detail';
import { Shape } from './robots';
import { settle, SITS_ON } from './settle';
import { beneath, Dress, fitGear, Figure, folkMaterial, Ground, hemOf, loadWardrobe, skeletonOf, tailor, warmUp } from './wardrobe';
import { bends, covered, Worn, wornNodes } from './worn';

/** What someone looks like: a body with a face and clothes, the gear over them, and the dyes of that gear. See `look.ts`. */
export interface Outfit {
  dress: Dress;
  worn: Worn;
  jacket: string;
  pack: string;
  head: string;
  /** Colour of the armband and its light. */
  mark: string;
  /** Whose clothes these are, if they are borrowed. */
  as?: string;
}

/** The clothes that can be seen under this gear. */
export const under = (o: Outfit): Dress => beneath(o.dress, covered(o.worn), !!o.worn.helmet, !!o.worn.vest, wornNodes(o.worn).includes('pads'));

export type FullBody = 'roll' | 'death' | 'knockback' | 'kneel' | 'getup';
export type UpperBody = 'heal' | 'use' | 'throw' | 'slap' | 'back' | 'smash';
/** What people do who are not in a fight, over and over. */
export type Habit = 'idle' | 'arms' | 'talk' | 'no' | 'rail' | 'call' | 'sit' | 'sit_talk' | 'dance' | 'lantern' | 'water' | 'phone' | 'carry' | 'kneel' | 'fall';

/** Where a hand is taken to: the middle of its grip, which way the fingers point and the palm looks (all seen from the feet), and how much of that. */
export interface Reach {
  at: THREE.Vector3;
  fingers: THREE.Vector3;
  palm: THREE.Vector3;
  w: number;
}

/** Where a foot stands, if not where the clips want it: the sole under the ankle, how far the toes point down and outwards, where the knee looks. */
export interface Stand {
  at: THREE.Vector3;
  down: number;
  out: number;
  knee: THREE.Vector3;
  w: number;
}

/** Metres covered by one turn of each walking clip. */
const STRIDE = { walk: 1.37, jog: 5.7, sprint: 6.15, crouch_walk: 1.46 };
/** Where in its clip the left foot lands, so that blends keep in step. */
const LAND = { walk: 0.22, jog: 0.17, sprint: 0.18, crouch_walk: 0.38 };

const FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb'];
/** The bones that are turned further after the clips have placed them. */
const POSED = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', ...['l', 'r'].flatMap((s) => ['clavicle', 'upperarm', 'lowerarm', 'hand'].map((n) => `${n}_${s}`))];

/** The pieces of gear, close up and with fewer triangles, and the material they share. */
interface Gear {
  fine: Map<string, THREE.SkinnedMesh>;
  light: Map<string, THREE.SkinnedMesh>;
  material: THREE.MeshStandardMaterial;
}

interface Shared {
  scene: THREE.Object3D;
  clips: Map<string, THREE.AnimationClip>;
  gear: Gear;
  /** Local turns of arms and fingers holding something in both hands. */
  hold: Map<string, THREE.Quaternion>;
}

let shared: Shared | null = null;

export async function loadPeople(): Promise<void> {
  if (shared) return;
  const [moves, near, far] = await Promise.all([assets.model('people/moves.glb'), assets.model('gear/worn.glb'), assets.model('gear/worn_lo.glb'), loadWardrobe(), detailReady]);
  const find = (root: THREE.Object3D) => {
    const out = new Map<string, THREE.SkinnedMesh>();
    root.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh) out.set(m.name, m);
    });
    return out;
  };
  const fine = find(near.scene);
  const clips = new Map(moves.animations.map((c) => [c.name, c]));
  const hold = new Map<string, THREE.Quaternion>();
  const pose = moves.scene.clone();
  const mix = new THREE.AnimationMixer(pose);
  mix.clipAction(clips.get('hold')!).play();
  mix.update(0.01);
  pose.traverse((o) => hold.set(o.name, o.quaternion.clone()));
  mix.stopAllAction();
  const light = find(far.scene);
  shared = {
    scene: moves.scene,
    clips,
    gear: { fine, light, material: [...fine.values()][0].material as THREE.MeshStandardMaterial },
    hold
  };
  warmUp([...light.values(), ...fine.values()]);
}

/**
 * A piece of headgear on its own, without anybody under it: its lowest corner is at the height of the origin, and it
 * looks to +z. Whoever takes it gives back the material.
 */
export function headgear(name: string, light: EntityLight): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const { fine, material } = shared!.gear;
  const worn = fine.get(name)!;
  const g = new THREE.BufferGeometry();
  const { position, uv } = worn.geometry.attributes;
  const at = new Float32Array(position.count * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) worn.applyBoneTransform(i, p.fromBufferAttribute(position, i)).toArray(at, i * 3);
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('uv', uv);
  g.setIndex(worn.geometry.index);
  g.computeVertexNormals();
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  g.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2);
  const m = material.clone();
  m.name = 'headgear';
  m.onBeforeCompile = (s) => entityShading(s, light);
  m.customProgramCacheKey = () => 'entity-headgear';
  return new THREE.Mesh(g, m);
}

const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

/** Which way a hand is built: fingers, across the knuckles, out of the palm. */
interface HandFrame {
  inverse: THREE.Matrix4;
  /** Middle of the grip, seen from the wrist. */
  palm: THREE.Vector3;
}

const tq = Q();
/** A gun in a holster: its muzzle points down, its grip backwards. */
const HOLSTERED = new THREE.Quaternion(0, Math.SQRT1_2, Math.SQRT1_2, 0);
const tq2 = Q();
const tv = V();
const tv2 = V();
const tm = new THREE.Matrix4();

function basis(f: THREE.Vector3, a: THREE.Vector3, right: boolean, out: THREE.Matrix4): THREE.Matrix4 {
  const fx = f.clone().normalize();
  const ax = a.clone().addScaledVector(fx, -a.dot(fx)).normalize();
  const n = right ? V().crossVectors(ax, fx) : V().crossVectors(fx, ax);
  // The third column is turned for the right hand so that the matrix stays a pure turn.
  return out.makeBasis(fx, ax, right ? n.negate() : n);
}

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const angleDiff = (a: number, b: number) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

/** The dance: when the knees are bent for the first time, seconds from there to the next time, and between two beats of the music at home. */
const DANCE = { down: 0.25, long: 0.5, beat: 0.6 };

interface GunPose {
  at: THREE.Vector3;
  pitch: number;
  yaw: number;
  roll: number;
}

const pose = (x: number, y: number, z: number, pitch: number, yaw: number, roll: number): GunPose => ({ at: new THREE.Vector3(x, y, z), pitch, yaw, roll });
/** Offsets from the shoulder: towards the middle, up, forward; then turns. */
const POSES = {
  aim: pose(0, 0, 0, 0, 0, 0),
  ready: pose(0.02, -0.1, -0.03, -0.55, 0.42, 0.1),
  crouch: pose(0.02, -0.06, -0.02, -0.3, 0.3, 0.06),
  sprint: pose(-0.13, -0.44, 0.03, 0.62, 0.95, -0.35),
  reload: pose(0.03, -0.05, -0.02, 0.16, 0.16, -0.42)
};

/** A person out of the wardrobe: walks, aims, holds a gun with both hands, rolls, falls. */
export class Person {
  public readonly root = new THREE.Group();
  public readonly light: EntityLight = newEntityLight();
  public mesh: THREE.SkinnedMesh;
  /** Helmet, vest and backpack in one piece, or nothing. */
  public gear: THREE.SkinnedMesh;
  public gun: Gun | null = null;

  // What the owner sets every frame.
  public speed = 0;
  /** Direction of movement compared to where the body faces, 0 = forward, positive = to the left. */
  public moveAngle = 0;
  public crouch = 0;
  public aiming = false;
  public sprinting = false;
  /** Up is positive. */
  public pitch = 0;
  public reload = -1;
  public stowed = false;
  /** Where the gun lies while nobody holds it, seen from the feet, if not on the back. */
  public laid: { at: THREE.Vector3; turn: THREE.Quaternion } | null = null;
  /** Hands that hold no gun can be taken somewhere. */
  public readonly reach: { l: Reach; r: Reach } = { l: { at: V(), fingers: V().set(0, 0, 1), palm: V().set(0, 1, 0), w: 0 }, r: { at: V(), fingers: V().set(0, 0, 1), palm: V().set(0, 1, 0), w: 0 } };
  public readonly foot: { l: Stand; r: Stand } = { l: { at: V(), down: 0, out: 0, knee: V().set(0, 0, 1), w: 0 }, r: { at: V(), down: 0, out: 0, knee: V().set(0, 0, 1), w: 0 } };
  /** How far the back bends forward, turns to the left and leans to the left, on top of everything else. */
  public readonly bow = { ahead: 0, left: 0, side: 0 };
  /** Where an arm is too short, the upper body goes along. */
  public stoops = false;
  /** Stays at this moment of what it does to pass the time, in seconds; null = goes on. */
  public frozen: number | null = null;
  /** A place on the belt, at the left side. What hangs there goes along. */
  public readonly hip = new THREE.Object3D();
  /** The same at the right thigh, muzzle down: for a small gun. */
  public readonly holster = new THREE.Object3D();
  /** The same on the back, behind whatever is worn there: for a second gun, with its right side to those who follow. */
  public readonly strap = new THREE.Object3D();
  /** How far the head turns to the left and up, on top of everything else. */
  public readonly gaze = { left: 0, up: 0, side: 0 };
  /** Beats since the music began, for those who dance. Without music they dance as they like. */
  public beat: number | null = null;

  private mixer: THREE.AnimationMixer;
  private act = new Map<string, THREE.AnimationAction>();
  private bones: THREE.Bone[] = [];
  private parent: number[] = [];
  private id = new Map<string, number>();
  private wq: THREE.Quaternion[] = [];
  private wp: THREE.Vector3[] = [];
  private rest: THREE.Quaternion[] = [];
  private phase = Math.random();
  private pastime: Habit | null = null;
  /** The pastime and those before it that still fade away. */
  private pastimes = new Map<Habit, number>();
  /** 1 = nothing but the pastime moves the body. */
  private ease = 0;
  private idleTime = Math.random() * 2;
  private aim = 0;
  private sprint = 0;
  private grip = 1;
  private left = 1;
  private hips = 0;
  private stride = 0;
  private lean = V();
  private flinch = V();
  private flinchSpeed = V();
  private kick = 0;
  private kickUp = 0;
  /** Seconds they go on talking. */
  private words = 0;
  private full: { name: FullBody; time: number; rate: number; hold: boolean; w: number } | null = null;
  private upper: { name: UpperBody; time: number; rate: number; stop: number; w: number } | null = null;
  private hands: { r: HandFrame; l: HandFrame };
  /** The sole under the ankle, seen from the bone of the foot. */
  private soles: { r: THREE.Vector3; l: THREE.Vector3 };
  private gunPos = V();
  private gunRot = Q();
  private at = new THREE.Vector3();
  private turn = new THREE.Vector3();
  private back = 0;
  private figure: Figure;
  /** Length of the legs compared to those the clips were made for. */
  private legs: number;
  /** Where the clips want the hips. */
  private hipsAt = V();
  /** How the clips want the bones that the pose turns afterwards. */
  private clipped: { bone: THREE.Bone; q: THREE.Quaternion }[] = [];
  /** The wind of walking in loose cloth, and the time. */
  private flow = { value: new THREE.Vector4() };
  private flowSpeed = V();
  private markColor = { value: new THREE.Color('#38c070') };
  /** The outside of the clothes, for the gear to lie on. Only kept by people who change their gear. */
  private ground: Ground | undefined;
  /** What the clothes were last cut for. */
  private cut = '';
  /** Pieces of gear that still have to be put on, and those that are ready. */
  private toFit: THREE.SkinnedMesh[] = [];
  private fitted: THREE.BufferGeometry[] = [];
  /** A rough figure that throws the shadow. */
  private shade: THREE.Mesh | null = null;
  private uniforms = { uDyeA: { value: new THREE.Color() }, uDyeB: { value: new THREE.Color() }, uDyeC: { value: new THREE.Color() } };

  /** `slowly`: the gear is put on piece by piece with `fit()`. */
  constructor(
    public outfit: Outfit,
    private fine: boolean,
    slowly = false
  ) {
    const s = shared!;
    const body = s.scene.clone();
    body.name = 'figure';
    // Parents before children.
    const walk = (b: THREE.Object3D, p: number) => {
      const i = this.bones.length;
      this.bones.push(b as THREE.Bone);
      this.parent.push(p);
      this.id.set(b.name, i);
      this.wq.push(Q());
      this.wp.push(V());
      b.children.forEach((c) => walk(c, i));
    };
    walk(body.getObjectByName('root')!, -1);
    const made = tailor(under(outfit));
    this.figure = made.figure;
    this.legs = made.figure.legs;
    this.ground = made.ground;
    const frame = skeletonOf(made.figure, new Map(this.bones.map((b) => [b.name, b])));
    this.fk();
    this.rest = this.wq.map((q) => q.clone());
    const sole = (n: string): THREE.Vector3 => V().set(0, -this.wp[this.i(n)].y, 0).applyQuaternion(this.rest[this.i(n)].clone().invert());
    this.soles = { r: sole('foot_r'), l: sole('foot_l') };

    this.mesh = this.skinned(folkMaterial(this.light, { uFlow: this.flow, uMark: this.markColor }, outfit.dress), frame);
    this.mesh.geometry = made.geometry;
    this.gear = this.skinned(this.makeMaterial(s.gear), frame);
    this.root.add(body, this.mesh, this.gear);
    this.wear(outfit, slowly);

    const pelvis = this.bones[this.i('pelvis')];
    // Placed for somebody who stands up straight.
    const back = this.rest[this.i('pelvis')].clone().invert();
    this.hip.position.set(0.24, 0.875 * this.legs, 0.05).sub(this.wp[this.i('pelvis')]).applyQuaternion(back);
    this.hip.quaternion.copy(back);
    pelvis.add(this.hip);
    const thigh = this.i('thigh_r');
    this.holster.position.set(-0.205, 0.83 * this.legs, 0.02).sub(this.wp[thigh]).applyQuaternion(tq.copy(this.rest[thigh]).invert());
    this.holster.quaternion.copy(tq).multiply(HOLSTERED);
    this.bones[thigh].add(this.holster);
    // Up to the left: the player looks over the right shoulder.
    this.strap.quaternion.set(0.5, 0.5, -0.5, 0.5).premultiply(tq.setFromAxisAngle(Z, -0.62));
    this.bones[this.i('spine_03')].add(this.strap);
    pelvis.position.divideScalar(this.legs);
    this.hipsAt.copy(pelvis.position);
    this.clipped = POSED.map((n) => this.bones[this.i(n)]).map((bone) => ({ bone, q: bone.quaternion.clone() }));
    this.mixer = new THREE.AnimationMixer(body);
    for (const n of ['idle', 'walk', 'jog', 'sprint', 'crouch_idle', 'crouch_walk', 'roll', 'death', 'knockback', 'kneel', 'getup', 'heal', 'use', 'throw', 'slap', 'back', 'smash']) {
      const a = this.mixer.clipAction(s.clips.get(n)!);
      a.play();
      a.paused = true;
      a.setEffectiveWeight(0);
      this.act.set(n, a);
    }
    const hand = (side: 'r' | 'l'): HandFrame => {
      const local = (n: string) => this.bones[this.id.get(`${n}_${side}`)!].position;
      const f = local('middle_01').clone();
      const a = local('index_01').clone().sub(local('pinky_01'));
      const b = basis(f, a, side === 'r', new THREE.Matrix4());
      const n = new THREE.Vector3().setFromMatrixColumn(b, 2).multiplyScalar(side === 'r' ? -1 : 1);
      const palm = f.normalize().multiplyScalar(side === 'r' ? 0.078 : 0.088).addScaledVector(n, side === 'r' ? 0.03 : 0.04);
      return { inverse: b.clone().transpose(), palm };
    };
    this.hands = { r: hand('r'), l: hand('l') };
    // Fingers stay curled round the gun.
    for (const [n, q] of s.hold) if (FINGERS.some((f) => n.startsWith(f))) this.bones[this.id.get(n)!]?.quaternion.copy(q);
  }

  private skinned(material: THREE.Material, skeleton: THREE.Skeleton): THREE.SkinnedMesh {
    const m = new THREE.SkinnedMesh(undefined, material);
    m.bind(skeleton, new THREE.Matrix4());
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.5);
    m.receiveShadow = true;
    return m;
  }

  private makeMaterial(w: Gear): THREE.MeshStandardMaterial {
    const m = w.material.clone();
    m.name = 'person';
    m.onBeforeCompile = (sh) => {
      entityShading(sh, this.light);
      Object.assign(sh.uniforms, this.uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 _tint; varying vec3 vDye;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vDye = _tint.rgb;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uDyeA, uDyeB, uDyeC; varying vec3 vDye;')
        .replace(
          '#include <color_fragment>',
          'diffuseColor.rgb *= mix( vec3( 1.0 ), uDyeA, vDye.r ) * mix( vec3( 1.0 ), uDyeB, vDye.g ) * mix( vec3( 1.0 ), uDyeC, vDye.b );'
        );
    };
    m.customProgramCacheKey = () => 'entity-person';
    return m;
  }

  private dye(): void {
    this.mark(this.outfit.mark);
    this.uniforms.uDyeA.value.set(this.outfit.jacket);
    this.uniforms.uDyeB.value.set(this.outfit.pack);
    this.uniforms.uDyeC.value.set(this.outfit.head);
  }

  /**
   * Bends the next piece of gear to this body and lays it over these clothes. Then makes what is drawn of others from
   * far away, and what throws the shadow. Says whether everything is ready.
   */
  public fit(): boolean {
    const next = this.toFit.shift();
    if (next) {
      const made = fitGear(next, this.figure, !bends(next.name), this.ground, hemOf(this.outfit.dress));
      made.name = next.name;
      const on = this.fitted.find((g) => g.name === SITS_ON[next.name]);
      if (on) settle(made, on);
      this.fitted.push(made);
      return false;
    }
    if (this.fitted.length) {
      this.gear.geometry?.dispose();
      this.gear.geometry = this.fitted.length > 1 ? mergeGeometries(this.fitted) : this.fitted[0];
      this.gear.visible = true;
      this.fitted = [];
    }
    if (!this.fine) {
      this.ground = undefined;
      if (!refine(this.mesh.geometry) || !refine(this.gear.geometry)) return false;
    }
    if (!this.shade) {
      this.shade = shade(rough([this.mesh.geometry, this.gear.geometry], 2200, 0.02), this.mesh.skeleton);
      (this.shade as THREE.SkinnedMesh).boundingSphere = this.mesh.boundingSphere;
      this.root.add(this.shade);
    }
    return true;
  }

  private unshade(): void {
    this.shade?.geometry.dispose();
    this.shade?.removeFromParent();
    this.shade = null;
  }

  /** How they are drawn: 0 with every triangle, higher steps with fewer; `hidden` leaves out all but their shadow. */
  public detail(step: number, hidden = false): void {
    for (const m of [this.mesh, this.gear, ...(this.gun?.meshes ?? [])]) {
      draw(m, step);
      hide(m, hidden);
    }
  }

  /** Changes the gear. Body, face and clothes stay as they were made, but hair and hats make room for a helmet. */
  public wear(o: Outfit, slowly = false): void {
    const cut = JSON.stringify(under(o));
    if (this.cut && this.cut !== cut) {
      const made = tailor(under(o));
      this.mesh.geometry.dispose();
      this.mesh.geometry = made.geometry;
      this.ground = made.ground;
    }
    this.cut = cut;
    this.outfit = o;
    const { fine, light } = shared!.gear;
    this.toFit = wornNodes(o.worn)
      .map((n) => (this.fine ? fine.get(n) : light.get(n) ?? fine.get(n)))
      .filter((m): m is THREE.SkinnedMesh => !!m);
    this.fitted = [];
    this.gear.visible = false;
    this.unshade();
    while (!slowly && !this.fit());
    this.dye();
  }

  /** The colour on the arm that tells friend from foe. */
  public mark(color: string): void {
    this.markColor.value.set(color);
  }

  public hold(g: Gun | null): void {
    if (this.gun) this.gun.group.removeFromParent();
    this.gun = g;
    if (g) this.root.add(g.group);
  }

  /** How far behind the chest a gun lies: close to the back, or behind what hangs there already. */
  public get behind(): number {
    return this.outfit.worn.pack || ['bedroll', 'suitcase'].some((n) => this.outfit.dress.pieces.includes(n)) ? 0.42 : 0.23;
  }

  /** A move of the whole body: a roll, a fall. `seconds` stretches or squeezes it. */
  public act_(name: FullBody, seconds?: number, stay = false, from = 0): void {
    const d = shared!.clips.get(name)!.duration;
    if (this.full && this.full.name !== name) this.act.get(this.full.name)!.setEffectiveWeight(0);
    this.full = { name, time: from * d, rate: seconds ? (d * (1 - from)) / seconds : 1, hold: stay, w: this.full ? this.full.w : 0 };
  }

  public stand(): void {
    if (this.full) this.full.hold = false;
    this.full = null;
    for (const n of ['roll', 'death', 'knockback', 'kneel', 'getup']) this.act.get(n)!.setEffectiveWeight(0);
  }

  /** What somebody does while they stand or sit around; null = on their guard, with both hands on the gun. `now`: nobody saw how it began. */
  public habit(name: Habit | null, now = false): void {
    this.pastime = name;
    if (now) {
      for (const n of this.pastimes.keys()) this.act.get(n)!.setEffectiveWeight(0);
      this.pastimes.clear();
      this.ease = name ? 1 : 0;
      this.idleTime = 0;
    }
    if (!name) return;
    if (!this.pastimes.has(name)) this.pastimes.set(name, this.pastimes.size ? 0 : 1);
    if (!this.act.has(name)) {
      const a = this.mixer.clipAction(shared!.clips.get(name)!);
      a.play();
      a.paused = true;
      a.setEffectiveWeight(0);
      this.act.set(name, a);
    }
    // Hands that hold nothing hang half open.
    this.fist(0.3);
  }

  /** 0 = open hands, 1 = closed round something. `side`: only this one. `index`, `middle`: these two fingers do something else. */
  public fist(k: number, side?: 'l' | 'r', index = k, middle = k): void {
    for (const [n, q] of shared!.hold) {
      if (!FINGERS.some((f) => n.startsWith(f)) || (side && !n.endsWith(side))) continue;
      this.bones[this.id.get(n)!]?.quaternion.copy(shared!.scene.getObjectByName(n)!.quaternion).slerp(q, n.startsWith('index') ? index : n.startsWith('middle') ? middle : k);
    }
  }

  /** Something the arms do while the legs go on. `till`, 0..1: there they wait until somebody says `carryOn()`. */
  public gesture(name: UpperBody, seconds: number, till = 1): void {
    const d = shared!.clips.get(name)!.duration;
    // Blow after blow the arms stay up.
    this.upper = { name, time: 0, rate: d / seconds, stop: till < 1 ? till * d : Infinity, w: this.upper?.w ?? 0 };
  }

  public carryOn(): void {
    if (this.upper) this.upper.stop = Infinity;
  }

  /** How far the arms are with it, 0..1. */
  public get gestured(): number {
    return this.upper ? Math.min(1, this.upper.time / shared!.clips.get(this.upper.name)!.duration) : 1;
  }

  public endGesture(): void {
    this.carryOn();
    if (this.upper) this.upper.time = 1e9;
  }

  /** Nobody talks without moving their head. 0 = done. */
  public talk(seconds: number): void {
    this.words = seconds;
  }

  public recoil(strength: number): void {
    this.kick = Math.min(1.6, this.kick + 0.75 * strength);
    this.kickUp = Math.min(1.4, this.kickUp + 0.5 * strength);
    this.gun?.fired();
  }

  /** Being hit pushes the upper body; `dir` is the way the shot flew, in the world. */
  public hit(dir: THREE.Vector3, strength: number): void {
    const yaw = this.root.rotation.y;
    const x = dir.x * Math.cos(yaw) - dir.z * Math.sin(yaw);
    const z = dir.x * Math.sin(yaw) + dir.z * Math.cos(yaw);
    this.flinchSpeed.x += z * 7 * strength;
    this.flinchSpeed.z -= x * 7 * strength;
    this.flinchSpeed.y += (Math.random() - 0.5) * 6 * strength;
  }

  /** A dancer goes down in the knees with every beat: a little faster or slower until that is so. */
  private tempo(beat: number): number {
    const own = (this.idleTime - DANCE.down) / DANCE.long;
    const late = THREE.MathUtils.euclideanModulo(beat - own + 1, 2) - 1;
    return (DANCE.long / DANCE.beat) * (1 + clamp(late * 0.5, -0.25, 0.25));
  }

  // ------------------------------------------------------------------ pose

  private fk(from = 0): void {
    for (let i = from; i < this.bones.length; i++) {
      const b = this.bones[i];
      const p = this.parent[i];
      if (p < 0) {
        this.wq[i].copy(b.quaternion);
        this.wp[i].copy(b.position);
      } else {
        this.wq[i].multiplyQuaternions(this.wq[p], b.quaternion);
        this.wp[i].copy(b.position).applyQuaternion(this.wq[p]).add(this.wp[p]);
      }
    }
  }

  private i(n: string): number {
    return this.id.get(n)!;
  }

  /** Gives a bone a new turn in the figure's space and moves everything that hangs on it. */
  private set(i: number, q: THREE.Quaternion, weight = 1): void {
    const p = this.parent[i];
    tq.copy(this.wq[p]).invert().multiply(q);
    if (weight < 1) this.bones[i].quaternion.slerp(tq, weight);
    else this.bones[i].quaternion.copy(tq);
    this.wq[i].multiplyQuaternions(this.wq[p], this.bones[i].quaternion);
  }

  private place(i: number): void {
    const p = this.parent[i];
    this.wp[i].copy(this.bones[i].position).applyQuaternion(this.wq[p]).add(this.wp[p]);
  }

  private weights(dt: number): void {
    const c = this.crouch;
    const v = this.speed;
    // Walking, jogging and sprinting blend by speed and stay in step.
    const wJog = clamp((v - 1.5) / 2.0, 0, 1);
    const wSprint = clamp((v - 6.0) / 1.4, 0, 1);
    const move = clamp(v / 0.7, 0, 1);
    const w: Record<string, number> = {
      idle: (1 - move) * (1 - c),
      walk: move * (1 - wJog) * (1 - c),
      jog: move * wJog * (1 - wSprint) * (1 - c),
      sprint: move * wSprint * (1 - c),
      crouch_idle: (1 - move) * c,
      crouch_walk: move * c
    };
    this.ease = damp(this.ease, this.pastime && move < 0.1 ? 1 : 0, 5, dt);
    // From one pastime to the next they go over softly.
    let all = 0;
    for (const [n, k] of this.pastimes) {
      const v = damp(k, n === this.pastime ? 1 : 0, 6, dt);
      if (v < 0.01 && n !== this.pastime && (this.pastime || this.ease < 0.01)) {
        this.pastimes.delete(n);
        this.act.get(n)!.setEffectiveWeight(0);
      } else {
        this.pastimes.set(n, v);
        all += v;
      }
    }
    const still = w.idle;
    if (all > 0) w.idle *= 1 - this.ease;
    for (const [n, v] of this.pastimes) w[n] = (w[n] ?? 0) + (still * this.ease * v) / all;
    const strideUp = STRIDE.walk + (STRIDE.jog - STRIDE.walk) * wJog + (STRIDE.sprint - STRIDE.jog) * wSprint;
    this.stride = (strideUp * (1 - c) + STRIDE.crouch_walk * 1.35 * c) * this.legs;
    const back = Math.abs(this.moveAngle) > 1.75 ? 1 : 0;
    this.back = damp(this.back, back, 14, dt);
    this.phase = (this.phase + ((v * dt) / this.stride) * (this.back > 0.5 ? -1 : 1) + 1) % 1;
    this.idleTime += dt * (this.pastime === 'dance' && this.beat !== null ? this.tempo(this.beat) : 1);
    const f = this.full;
    if (f) {
      f.time += dt * f.rate;
      const clip = shared!.clips.get(f.name)!;
      const left = (clip.duration - f.time) / f.rate;
      f.w = f.hold ? damp(f.w, 1, 18, dt) : left < 0.16 ? clamp(left / 0.16, 0, 1) : Math.min(1, f.w + dt / 0.07);
      const a = this.act.get(f.name)!;
      a.time = Math.min(clip.duration - 0.001, f.time);
      a.setEffectiveWeight(f.w);
      if (!f.hold && f.time >= clip.duration) {
        a.setEffectiveWeight(0);
        this.full = null;
      }
    }
    const rest = 1 - (this.full?.w ?? 0);
    const u = this.upper;
    if (u) {
      u.time = Math.min(u.stop, u.time + dt * u.rate);
      const clip = shared!.clips.get(u.name)!;
      u.w = damp(u.w, u.time < clip.duration * 0.92 ? 1 : 0, 12, dt);
      this.act.get(u.name)!.time = Math.min(clip.duration - 0.001, u.time);
      if (u.time > clip.duration && u.w < 0.04) {
        this.act.get(u.name)!.setEffectiveWeight(0);
        this.upper = null;
      }
    }
    for (const [n, a] of this.act) {
      if (!(n in w)) continue;
      a.setEffectiveWeight(w[n] * rest);
      const d = a.getClip().duration;
      if (this.frozen !== null && n === this.pastime) a.time = Math.min(this.frozen, d - 0.001);
      else if (n === 'idle' || n === 'crouch_idle' || this.pastimes.has(n as Habit)) a.time = this.idleTime % d;
      else a.time = ((this.phase + LAND[n as keyof typeof LAND]) % 1) * d;
    }
  }

  /** Lets the clips move the bones. The mixer only writes what has changed, so it must find what it wrote last. */
  private animate(): void {
    const p = this.bones[this.i('pelvis')].position;
    p.copy(this.hipsAt);
    for (const c of this.clipped) c.bone.quaternion.copy(c.q);
    this.mixer.update(0);
    for (const c of this.clipped) c.q.copy(c.bone.quaternion);
    this.hipsAt.copy(p);
    p.multiplyScalar(this.legs);
  }

  public update(dt: number): void {
    this.weights(dt);
    this.words = Math.max(0, this.words - dt);
    const f = this.full;
    // Arm gestures only take over the arms: they are read first and laid on top of the legs' pose.
    const u = this.upper;
    let arms: Map<number, THREE.Quaternion> | null = null;
    if (u) {
      const keep = [...this.act].map(([, a]) => a.getEffectiveWeight());
      this.act.forEach((a, n) => a.setEffectiveWeight(n === u.name ? 1 : 0));
      this.animate();
      arms = new Map();
      for (const n of ['clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'neck_01', 'Head']) arms.set(this.i(n), this.bones[this.i(n)].quaternion.clone());
      let k = 0;
      this.act.forEach((a) => a.setEffectiveWeight(keep[k++]));
    }
    this.animate();

    const body = 1 - (f ? f.w : 0);
    this.aim = damp(this.aim, this.aiming && body > 0.5 ? 1 : 0, 16, dt);
    this.sprint = damp(this.sprint, this.sprinting && !this.aiming ? 1 : 0, 9, dt);
    this.grip = damp(this.grip, body < 0.5 || this.stowed || !this.gun || (u !== null && u.w > 0.3) ? 0 : 1, 14, dt);
    this.kick = Math.max(0, this.kick - this.kick * 11 * dt - dt * 0.4);
    this.kickUp = Math.max(0, this.kickUp - this.kickUp * 8 * dt - dt * 0.2);
    // Flinch: a spring that is pushed by every hit.
    for (const a of ['x', 'y', 'z'] as const) {
      this.flinchSpeed[a] += (-this.flinch[a] * 190 - this.flinchSpeed[a] * 17) * dt;
      this.flinch[a] = clamp(this.flinch[a] + this.flinchSpeed[a] * dt, -0.55, 0.55);
    }

    this.fk();
    const I = (n: string) => this.i(n);
    if (body > 0.02) {
      // Hips point where the feet go; the back turns the chest to where the eyes look.
      let hips = this.moveAngle;
      if (Math.abs(hips) > 1.75) hips -= Math.sign(hips) * Math.PI;
      hips = clamp(hips, -1.15, 1.15) * clamp(this.speed / 1.2, 0, 1);
      this.hips += angleDiff(this.hips, hips) * (1 - Math.exp(-10 * dt));
      const pelvis = I('pelvis');
      tq2.setFromAxisAngle(Y, this.hips * body);
      const chest = this.wq[I('spine_03')].clone();
      const low = this.wq[I('spine_01')].clone();
      const mid = this.wq[I('spine_02')].clone();
      const neck = this.wq[I('neck_01')].clone();
      const head = this.wq[I('Head')].clone();
      this.set(pelvis, tq2.clone().multiply(this.wq[pelvis]));

      const steady = body * (0.55 + 0.3 * this.aim - 0.25 * this.sprint) * (1 - this.ease);
      const run = clamp(this.speed / 7, 0, 1) * (1 - this.crouch * 0.5);
      const blade = 0.42 * this.aim - 0.1 * this.sprint;
      const forward = 0.05 + run * 0.16 + this.sprint * 0.12 + this.crouch * 0.34 + this.aim * 0.07;
      const aimPitch = this.pitch * (0.25 + 0.75 * this.aim) * (1 - this.sprint);
      const { ahead, left: round, side: aslant } = this.bow;
      const bent = (share: number): THREE.Quaternion => Q().setFromEuler(new THREE.Euler(ahead * share * body, round * share * body, -aslant * share * body, 'YXZ'));
      const spine = (name: string, from: THREE.Quaternion, share: number, hips: number) => {
        const i = I(name);
        this.place(i);
        const e = new THREE.Euler(
          forward * (0.45 + 0.55 * share) - aimPitch * share * 0.72 + this.flinch.x * share - this.kickUp * 0.045 * share,
          -blade * share + this.hips * hips + this.flinch.y * share,
          this.flinch.z * share + this.lean.x * share,
          'YXZ'
        );
        const goal = Q().setFromEuler(e).multiply(this.rest[i]);
        this.set(i, bent(share).multiply(from.clone().slerp(goal, steady)));
      };
      spine('spine_01', low, 0.35, 0.35);
      spine('spine_02', mid, 0.7, 0.12);
      spine('spine_03', chest, 1, 0);
      const s = clamp(this.words * 4, 0, 1);
      const t = this.idleTime;
      const look = Q().setFromEuler(
        new THREE.Euler(
          -this.pitch * 0.8 + 0.06 + this.flinch.x * 0.5 + s * (0.07 * Math.sin(t * 11.3) * Math.sin(t * 2.9) + 0.035 * Math.sin(t * 5.1)),
          -0.05 * this.aim + s * 0.08 * Math.sin(t * 3.7 + 1),
          -0.16 * this.aim * this.grip + s * 0.05 * Math.sin(t * 4.3),
          'YXZ'
        )
      );
      const nk = I('neck_01');
      this.place(nk);
      const hd = I('Head');
      const headGoal = look.clone().multiply(this.rest[hd]);
      const neckGoal = look.clone().slerp(Q().setFromEuler(new THREE.Euler(forward, -blade, 0, 'YXZ')), 0.5).multiply(this.rest[nk]);
      // The head goes along only a little: whoever bends down still looks ahead.
      this.set(nk, bent(0.6).multiply(neck.slerp(neckGoal, 0.8 * body * (1 - this.ease))));
      this.place(hd);
      this.set(hd, bent(0.25).multiply(head.slerp(headGoal, 0.85 * body * (1 - 0.6 * this.ease))));
      const { left, up, side } = this.gaze;
      if (left || up || side) {
        // The neck does a part of it.
        const half = Q().setFromEuler(new THREE.Euler(-up * 0.5, left * 0.5, side * 0.5, 'ZYX'));
        this.set(nk, half.clone().multiply(this.wq[nk]));
        this.place(hd);
        this.set(hd, half.multiply(half).multiply(this.wq[hd]));
      }
      for (const n of ['clavicle_l', 'clavicle_r']) {
        const i = I(n);
        const h = shared!.hold.get(n)!;
        this.bones[i].quaternion.slerp(h, 0.75 * this.grip);
        this.wq[i].multiplyQuaternions(this.wq[this.parent[i]], this.bones[i].quaternion);
        this.place(i);
        this.place(I(n.replace('clavicle', 'upperarm')));
      }
    }
    if (this.stoops) this.stoop();
    this.poseGun(dt, body);
    if (arms && u) {
      for (const [i, q] of arms) {
        this.bones[i].quaternion.slerp(q, u.w * body);
      }
      this.fk();
    }
    this.take(false, this.reach.l);
    this.take(true, this.reach.r);
    this.tread(false, this.foot.l);
    this.tread(true, this.foot.r);
    // Somebody may want to know where a hand is that holds no gun.
    if (this.pastime) this.fk();
    this.blow(dt);
    this.root.updateMatrix();
    this.root.matrixWorld.copy(this.root.matrix);
  }

  /** Capes and skirts trail behind and swing on when somebody stops. */
  private blow(dt: number): void {
    const f = this.flow.value;
    const v = Math.min(this.speed, 7) * 0.075;
    const k = Math.min(dt, 0.05);
    const s = this.flowSpeed;
    s.x += ((-Math.sin(this.moveAngle) * v - f.x) * 55 - s.x * 7) * k;
    s.z += ((-Math.cos(this.moveAngle) * v - f.z) * 55 - s.z * 7) * k;
    f.x = clamp(f.x + s.x * k, -0.35, 0.35);
    // Never forward through the legs.
    f.z = clamp(f.z + s.z * k, -0.6, 0.04);
    f.w = (f.w + k) % 1000;
  }

  /** Puts the gun where it belongs and the hands on the gun. */
  private poseGun(dt: number, body: number): void {
    const g = this.gun;
    const I = (n: string) => this.i(n);
    if (!g) return;
    const k = 1 - Math.exp(-13 * dt);
    const re = this.reload >= 0 ? Math.sin(clamp(this.reload, 0, 1) * Math.PI) ** 0.4 : 0;
    const at = tv.set(0, 0, 0);
    const turn = tv2.set(0, 0, 0);
    const add = (p: GunPose, w: number) => {
      at.addScaledVector(p.at, w);
      turn.x += p.pitch * w;
      turn.y += p.yaw * w;
      turn.z += p.roll * w;
    };
    const low = (1 - this.aim) * (1 - this.sprint);
    add(POSES.aim, this.aim * (1 - re));
    add(POSES.ready, low * (1 - this.crouch) * (1 - re));
    add(POSES.crouch, low * this.crouch * (1 - re));
    add(POSES.sprint, this.sprint * (1 - re));
    add(POSES.reload, re);
    this.at.lerp(at, k);
    this.turn.lerp(turn, k);
    const sh = this.wp[I('upperarm_r')];
    const pitch = this.pitch * (0.35 + 0.65 * this.aim) * (1 - this.sprint);
    // Up to 2 cm of sway from breathing.
    const breath = Math.sin(this.idleTime * 1.7) * 0.006 * (1 - this.aim * 0.7);
    const bob = Math.sin(this.phase * Math.PI * 4) * 0.012 * clamp(this.speed / 5, 0, 1);
    const frame = Q().setFromEuler(new THREE.Euler(-pitch, 0, 0, 'YXZ'));
    const rot = Q()
      .setFromEuler(new THREE.Euler(-(pitch + this.turn.x + this.kickUp * 0.055) + this.flinch.x * 0.6, this.turn.y + this.flinch.y * 0.5, this.turn.z, 'YXZ'))
      .multiply(Q().setFromAxisAngle(Y, Math.PI));
    const pocket = V()
      .set(0.052 + this.at.x, 0.052 + this.at.y + breath + bob, 0.062 + this.at.z - this.kick * 0.03)
      .applyQuaternion(frame)
      .add(sh);
    const pos = pocket.sub(g.sockets.stock.clone().applyQuaternion(rot));
    const own = this.grip * body;
    // While rolling or falling, the gun simply stays in the right hand.
    const hr = I('hand_r');
    const lr = I('lowerarm_r');
    const ur = I('upperarm_r');
    if (own > 0.02) {
      const gripR = g.sockets.right.clone().applyQuaternion(rot).add(pos);
      this.arm(ur, lr, hr, gripR, this.target(true, rot), this.hands.r.palm, tv.set(-0.75, -0.8, -0.35), own);
      this.left = damp(this.left, 1, 12, dt);
      const spot = g.sockets.left.clone();
      if (this.reload >= 0) {
        // Down to the belt for a new magazine and back up.
        const t = clamp(this.reload, 0, 1);
        const belt = V().set(0.1, 0.98 * this.legs, 0.1).sub(pos).applyQuaternion(rot.clone().invert());
        const mag = g.sockets.mag.clone().add(new THREE.Vector3(0, -0.12, 0));
        const s = (a: number, b: number) => clamp((t - a) / (b - a), 0, 1);
        const ease = (x: number) => x * x * (3 - 2 * x);
        spot.lerp(mag, ease(s(0.02, 0.14)));
        spot.lerp(belt, ease(s(0.2, 0.4)));
        spot.lerp(mag, ease(s(0.46, 0.66)));
        spot.lerp(g.sockets.left, ease(s(0.8, 0.96)));
        g.mag.visible = t < 0.24 || t > 0.5;
        const pull = t < 0.24 ? ease(s(0.12, 0.24)) : 1 - ease(s(0.5, 0.66));
        g.mag.position.set(0, -0.16 * pull, 0.02 * pull);
      } else if (!g.mag.visible || g.mag.position.y !== 0) {
        g.mag.visible = true;
        g.mag.position.set(0, 0, 0);
      }
      const gripL = spot.applyQuaternion(rot).add(pos);
      this.arm(I('upperarm_l'), I('lowerarm_l'), I('hand_l'), gripL, this.target(false, rot), this.hands.l.palm, tv.set(0.45, -0.95, -0.2), own);
    }
    if (own < 0.98) {
      // The gun in the right hand alone.
      this.bones[ur].updateMatrix();
      for (const i of [ur, lr, hr]) {
        this.wq[i].multiplyQuaternions(this.wq[this.parent[i]], this.bones[i].quaternion);
        this.place(i);
      }
      const h = new THREE.Matrix4().makeRotationFromQuaternion(this.wq[hr]).multiply(this.hands.r.inverse.clone().transpose());
      const t = this.target(true, new THREE.Quaternion(), true);
      const r = Q().setFromRotationMatrix(h.multiply(t.transpose()));
      const p = this.hands.r.palm.clone().applyQuaternion(this.wq[hr]).add(this.wp[hr]).sub(g.sockets.right.clone().applyQuaternion(r));
      if (this.stowed && this.laid) {
        p.copy(this.laid.at);
        r.copy(this.laid.turn);
      } else if (this.stowed) {
        const c = I('spine_03');
        r.setFromEuler(new THREE.Euler(0.15, 0, 0.62)).multiply(Q().setFromAxisAngle(X, Math.PI / 2)).premultiply(this.wq[c]);
        p.set(-0.06, 0.02, -this.behind).applyQuaternion(this.wq[c]).add(this.wp[c]);
      }
      rot.slerp(r, 1 - own);
      pos.lerp(p, 1 - own);
    }
    this.gunPos.copy(pos);
    this.gunRot.copy(rot);
    g.group.position.copy(pos);
    g.group.quaternion.copy(rot);
    g.update(dt);
  }

  /** How a hand must be turned to hold the gun. */
  private target(right: boolean, gun: THREE.Quaternion, matrix: true): THREE.Matrix4;
  private target(right: boolean, gun: THREE.Quaternion, matrix?: false): THREE.Quaternion;
  private target(right: boolean, gun: THREE.Quaternion, matrix = false): THREE.Quaternion | THREE.Matrix4 {
    const f = right ? tv2.set(-0.22, -0.26, -0.94) : tv2.set(0.72, 0.16, -0.67);
    const a = right ? V().set(0, 0.956, -0.29) : V().set(-0.67, 0.1, -0.74);
    const b = basis(f, a, right, new THREE.Matrix4());
    if (matrix) return b;
    const h = right ? this.hands.r : this.hands.l;
    return Q()
      .setFromRotationMatrix(b.multiply(h.inverse))
      .premultiply(gun);
  }

  /** Takes a hand to where it should be. */
  private take(right: boolean, to: Reach): void {
    if (to.w < 0.01) return;
    const s = right ? 'r' : 'l';
    const out = right ? -1 : 1;
    // The shoulder goes along when the arm is raised.
    const c = this.i(`clavicle_${s}`);
    const u = this.i(`upperarm_${s}`);
    this.wq[c].multiplyQuaternions(this.wq[this.parent[c]], this.bones[c].quaternion);
    this.place(c);
    this.place(u);
    const high = clamp((to.at.y - this.wp[u].y) / 0.5, 0, 1);
    if (high) this.set(c, Q().setFromAxisAngle(tv.set(0, 0, 1), out * 0.4 * high * to.w).multiply(this.wq[c]));
    this.arm(u, this.i(`lowerarm_${s}`), this.i(`hand_${s}`), to.at, this.held(right, to), (right ? this.hands.r : this.hands.l).palm, V().set(out * 0.8, -0.6, -0.15), to.w);
  }

  /** How the hand is turned there. */
  private held(right: boolean, to: Reach): THREE.Quaternion {
    const across = right ? V().crossVectors(to.fingers, to.palm) : V().crossVectors(to.palm, to.fingers);
    return Q().setFromRotationMatrix(basis(to.fingers, across, right, new THREE.Matrix4()).multiply((right ? this.hands.r : this.hands.l).inverse));
  }

  /** Bends the back until both hands get where they should be, as far as a back bends. */
  private stoop(): void {
    const arms = (['l', 'r'] as const)
      .filter((s) => this.reach[s].w > 0.01)
      .map((s) => {
        const to = this.reach[s];
        const right = s === 'r';
        return {
          shoulder: this.wp[this.i(`upperarm_${s}`)].clone(),
          wrist: (right ? this.hands.r : this.hands.l).palm.clone().applyQuaternion(this.held(right, to)).negate().add(to.at),
          // Nobody likes to stretch an arm all the way.
          long: 0.97 * (this.bones[this.i(`lowerarm_${s}`)].position.length() + this.bones[this.i(`hand_${s}`)].position.length()),
          w: to.w
        };
      });
    const far = (a: (typeof arms)[number]): number => tv.subVectors(a.wrist, a.shoulder).length() - a.long;
    if (!arms.some((a) => far(a) > 0)) return;
    const spine = ['spine_01', 'spine_02', 'spine_03'].map((n) => this.i(n));
    const at = spine.map((i) => this.wp[i].clone());
    const turn = spine.map(() => Q());
    for (let n = 0; n < 9; n++) {
      const j = n % 3;
      const pull = V();
      for (const a of arms) {
        const more = far(a);
        if (more <= 0) continue;
        const e = tv.normalize().multiplyScalar(more * a.w);
        const r = tv2.subVectors(a.shoulder, at[j]);
        const l = r.lengthSq();
        pull.addScaledVector(r.cross(e), 1 / l);
      }
      const angle = pull.length();
      if (angle < 0.001) continue;
      const q = tq2.setFromAxisAngle(pull.divideScalar(angle), Math.min(angle * 0.8, 0.3));
      for (let k = j; k < 3; k++) {
        turn[k].premultiply(q);
        if (k > j) at[k].sub(at[j]).applyQuaternion(q).add(at[j]);
      }
      for (const a of arms) a.shoulder.sub(at[j]).applyQuaternion(q).add(at[j]);
    }
    const [nk, hd] = [this.i('neck_01'), this.i('Head')];
    const [neck, head] = [this.wq[nk].clone(), this.wq[hd].clone()];
    spine.forEach((i, k) => {
      const angle = 2 * Math.acos(Math.min(1, Math.abs(turn[k].w)));
      if (angle > 0.95) turn[k].slerp(tq2.identity(), 1 - 0.95 / angle);
      this.set(i, turn[k].multiply(this.wq[i]));
    });
    this.fk();
    // The eyes stay where they were.
    this.set(nk, this.wq[nk].clone().slerp(neck, 0.5));
    this.place(hd);
    this.set(hd, this.wq[hd].multiplyQuaternions(this.wq[nk], this.bones[hd].quaternion).clone().slerp(head, 0.75));
  }

  /** Puts a foot where it should stand. */
  private tread(right: boolean, to: Stand): void {
    if (to.w < 0.01) return;
    const s = right ? 'r' : 'l';
    const out = right ? -1 : 1;
    const f = this.i(`foot_${s}`);
    const turn = Q().setFromEuler(new THREE.Euler(to.down, out * to.out, 0, 'YXZ')).multiply(this.rest[f]);
    this.arm(this.i(`thigh_${s}`), this.i(`calf_${s}`), f, to.at, turn, right ? this.soles.r : this.soles.l, to.knee, to.w);
  }

  /** Bends shoulder and elbow, or hip and knee, so that the palm lands on `grip`. */
  private arm(u: number, l: number, h: number, grip: THREE.Vector3, hand: THREE.Quaternion, palm: THREE.Vector3, pole: THREE.Vector3, w: number): void {
    const wrist = palm.clone().applyQuaternion(hand).negate().add(grip);
    this.place(u);
    const s = this.wp[u];
    const a = this.bones[l].position.length();
    const b = this.bones[h].position.length();
    const to = V().subVectors(wrist, s);
    const d = clamp(to.length(), Math.abs(a - b) + 0.02, a + b - 0.004);
    to.normalize();
    const x = (a * a - b * b + d * d) / (2 * d);
    const y = Math.sqrt(Math.max(0, a * a - x * x));
    const side = pole.clone().addScaledVector(to, -pole.dot(to)).normalize();
    const elbow = s.clone().addScaledVector(to, x).addScaledVector(side, y);
    const end = s.clone().addScaledVector(to, d);
    const aim = (i: number, child: number, goal: THREE.Vector3) => {
      const name = this.bones[i].name;
      const q = Q().multiplyQuaternions(this.wq[this.parent[i]], shared!.hold.get(name)!);
      const now = this.bones[child].position.clone().applyQuaternion(q).normalize();
      return Q().setFromUnitVectors(now, goal.normalize()).multiply(q);
    };
    this.set(u, aim(u, l, V().subVectors(elbow, s)), w);
    this.place(l);
    const fore = aim(l, h, V().subVectors(end, this.wp[l]));
    // Half of the wrist's twist happens in the forearm.
    const axis = this.bones[h].position.clone().normalize();
    const rel = fore.clone().invert().multiply(hand);
    const natural = shared!.hold.get(this.bones[h].name)!;
    rel.multiply(natural.clone().invert());
    const tw = 2 * Math.atan2(rel.x * axis.x + rel.y * axis.y + rel.z * axis.z, rel.w);
    const twist = Math.atan2(Math.sin(tw), Math.cos(tw));
    fore.multiply(Q().setFromAxisAngle(axis, clamp(twist * 0.55, -1.2, 1.2)));
    this.set(l, fore, w);
    this.place(h);
    this.set(h, hand, w);
  }

  /** Muzzle and shooting direction in the world. */
  public muzzle(out: THREE.Vector3): THREE.Vector3 {
    if (!this.gun) return this.root.getWorldPosition(out).add(tv.set(0, 1.4, 0));
    out.copy(this.gun.muzzle).applyQuaternion(this.gunRot).add(this.gunPos);
    return out.applyMatrix4(this.root.matrixWorld);
  }

  public ejector(out: THREE.Vector3): THREE.Vector3 {
    if (!this.gun) return this.muzzle(out);
    return out.copy(this.gun.sockets.eject).applyQuaternion(this.gunRot).add(this.gunPos).applyMatrix4(this.root.matrixWorld);
  }

  /** How large the head is, with everything on it: 1 as it grew. */
  public set swell(k: number) {
    this.swollen = k;
    this.bones[this.i('Head')].scale.setScalar(k);
    this.solid[0].r = 0.165 * k;
  }

  public get swell(): number {
    return this.swollen;
  }

  private swollen = 1;

  /** Middle of the head in the world. */
  public head(out: THREE.Vector3): THREE.Vector3 {
    out.copy(this.wp[this.i('Head')]);
    out.y += 0.09 * this.swollen;
    return out.applyMatrix4(this.root.matrixWorld);
  }

  public bone(name: string, out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.wp[this.i(name)]).applyMatrix4(this.root.matrixWorld);
  }

  /** How a hand is, seen from the feet: the middle of its grip, y along the thumb, z along the fingers. */
  public handle(right: boolean, out: THREE.Matrix4): THREE.Matrix4 {
    const i = this.i(right ? 'hand_r' : 'hand_l');
    const h = right ? this.hands.r : this.hands.l;
    out.makeRotationFromQuaternion(this.wq[i]).multiply(tm.copy(h.inverse).transpose());
    // From fingers, thumb and back of the hand to z, y and x.
    const [e, f] = [out.elements, tv];
    f.set(e[0], e[1], e[2]);
    for (let k = 0; k < 3; k++) {
      e[k] = -e[8 + k];
      e[8 + k] = f.getComponent(k);
    }
    return out.setPosition(tv.copy(h.palm).applyQuaternion(this.wq[i]).add(this.wp[i]));
  }

  /** Where a bone is and how far it has turned since they stood up straight, seen from the feet. */
  public frame(bone: string, out: THREE.Matrix4): THREE.Matrix4 {
    const i = this.i(bone);
    return out.makeRotationFromQuaternion(tq.copy(this.wq[i]).multiply(tq2.copy(this.rest[i]).invert())).setPosition(this.wp[i]);
  }

  /** The middle of something as thick as this in the right hand, which holds it from above. It faces where the fingers point. */
  public palm(at: THREE.Vector3, turn: THREE.Quaternion, thick: number): void {
    const i = this.i('hand_r');
    turn.copy(this.wq[i]).multiply(tq.setFromRotationMatrix(tm.copy(this.hands.r.inverse).transpose())).multiply(tq.set(0.5, 0.5, 0.5, 0.5));
    at.set(0, -thick / 2, 0).applyQuaternion(turn);
    at.add(tv.copy(this.hands.r.palm).applyQuaternion(this.wq[i])).add(this.wp[i]).applyMatrix4(this.root.matrixWorld);
    turn.premultiply(this.root.getWorldQuaternion(tq));
  }

  private solid: Shape[] = [
    { a: V(), b: V(), r: 0.165, zone: 'head' },
    { a: V(), b: V(), r: 0.23, zone: 'body' },
    { a: V(), b: V(), r: 0.13, zone: 'leg' },
    { a: V(), b: V(), r: 0.13, zone: 'leg' },
    { a: V(), b: V(), r: 0.11, zone: 'leg' },
    { a: V(), b: V(), r: 0.11, zone: 'leg' }
  ];

  /** Where shots land. */
  public shapes(): Shape[] {
    const s = this.solid;
    this.head(s[0].a);
    s[0].b.copy(s[0].a).setY(s[0].a.y + 0.06 * this.swollen);
    this.bone('pelvis', s[1].a);
    this.bone('spine_03', s[1].b);
    s[1].b.y += 0.1;
    this.bone('thigh_l', s[2].a);
    this.bone('calf_l', s[2].b);
    this.bone('thigh_r', s[3].a);
    this.bone('calf_r', s[3].b);
    s[4].a.copy(s[2].b);
    this.bone('foot_l', s[4].b);
    s[5].a.copy(s[3].b);
    this.bone('foot_r', s[5].b);
    return s;
  }

  public dispose(): void {
    this.root.removeFromParent();
    this.unshade();
    this.mesh.geometry.dispose();
    this.gear.geometry?.dispose();
    (this.mesh.material as THREE.Material).dispose();
    (this.gear.material as THREE.Material).dispose();
    if (this.gun) (this.gun.body.material as THREE.Material).dispose();
    this.mesh.skeleton.dispose();
    this.mixer.stopAllAction();
  }
}

