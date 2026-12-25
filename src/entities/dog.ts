import * as THREE from 'three';
import { assets } from '../assets/loader';
import { rough, shade } from '../engine/detail';
import { EntityLight, entityShading, newEntityLight } from '../world/materials';

/** Six kinds, made by tools/art/dog.py. */
export type Breed = 'bernard' | 'bernese' | 'golden' | 'husky' | 'corgi' | 'sausage';
export const BREEDS: readonly Breed[] = ['bernard', 'bernese', 'golden', 'husky', 'corgi', 'sausage'];

/** What it is doing. Walking and running come from how fast it is, on top of `stand`. */
export type Doing = 'stand' | 'sit' | 'lie' | 'sleep' | 'beg' | 'bow' | 'scratch' | 'roll' | 'eat' | 'shake';

type Book = Record<Breed, { name: string; bones: [string, string | null, number, number, number][] }>;

/** What each corner is made of (tools/art/dog.py). */
const EYE = 2;

/** Layers of fur, near and far. */
const LAYERS = [14, 8, 4, 1];
const LAYERS_FROM = [3.2, 6, 11];

interface Shape {
  whole: THREE.InstancedBufferGeometry;
  /** Only the skin, for its shadow. */
  plain: THREE.BufferGeometry;
}

const shapes = new Map<Breed, Promise<Shape>>();

/** Unpacks what `write` in dog.py packed. */
function unpack(buf: ArrayBuffer): Shape {
  const [n, triangles, furry] = new Uint32Array(buf, 0, 3);
  let at = 12;
  const next = (bytes: number): number => {
    const o = at;
    at += bytes + (-bytes & 3);
    return o;
  };
  const place = new Int16Array(buf, next(n * 6), n * 3);
  const normal = new Int8Array(buf, next(n * 3), n * 3);
  const bones = new Uint8Array(buf, next(n * 4), n * 4);
  const weights = new Uint8Array(buf, next(n * 4), n * 4);
  const color = new Uint8Array(buf, next(n * 3), n * 3);
  const long = new Uint8Array(buf, next(n), n);
  const way = new Int8Array(buf, next(n * 3), n * 3);
  const kind = new Uint8Array(buf, next(n), n);
  const index = new Uint16Array(buf, next(triangles * 6), triangles * 3);
  const pos = Float32Array.from(place, (v) => v / 10000);
  const plain = new THREE.BufferGeometry();
  plain.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  plain.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
  plain.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
  plain.setIndex(new THREE.BufferAttribute(index, 1));
  // A little thinner than the dog, or it would lie in its own shadow.
  const thin = Float32Array.from(pos, (v, i) => v - (normal[i] / 127) * 0.011);
  const inner = plain.clone();
  inner.setAttribute('position', new THREE.BufferAttribute(thin, 3));
  // Fours are quicker for graphics chips than threes.
  const four = (a: Int8Array | Uint8Array, w: (i: number) => number): Int8Array | Uint8Array => {
    const out = new (a.constructor as typeof Int8Array)(n * 4);
    for (let i = 0; i < n; i++) out.set([a[i * 3], a[i * 3 + 1], a[i * 3 + 2], w(i)], i * 4);
    return out;
  };
  const whole = new THREE.InstancedBufferGeometry();
  for (const k of ['position', 'skinIndex', 'skinWeight']) whole.setAttribute(k, plain.getAttribute(k));
  whole.setAttribute('normal', new THREE.BufferAttribute(four(normal, () => 0), 4, true));
  whole.setAttribute('paint', new THREE.BufferAttribute(four(color, (i) => long[i]), 4, true));
  whole.setAttribute('way', new THREE.BufferAttribute(four(way, (i) => kind[i]), 4, false));
  const layers = new Float32Array(LAYERS[0]).map((_, i) => i / (LAYERS[0] - 1));
  whole.setAttribute('layer', new THREE.InstancedBufferAttribute(layers, 1));
  whole.setIndex(plain.index);
  // The fur comes first, in layers. What is bare needs only one of them, and hides in the others.
  whole.addGroup(0, furry * 3, 0);
  whole.addGroup(furry * 3, (triangles - furry) * 3, 0);
  whole.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.45, 0.05), 1.3);
  return { whole, plain: inner };
}

const VERTEX = /* glsl */ `
attribute vec4 paint;
attribute vec4 way;
attribute float layer;
uniform float uStep, uKeg;
varying vec4 vPaint;
varying vec3 vRest, vBare;
varying float vLayer, vKind;`;

const FRAGMENT = /* glsl */ `
varying vec4 vPaint;
varying vec3 vRest, vBare;
varying float vLayer, vKind;
uniform float uLid, uCell;
float furHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }`;

function furMaterial(light: EntityLight, own: Record<string, { value: number }>): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (s) => {
    entityShading(s, light);
    Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX}`).replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vPaint = paint; vRest = position; vBare = normal; vKind = way.w; vLayer = layer * uStep;
       float hair = paint.a * .06375;
       // It stands up at its root and lies down towards its end.
       transformed += ( normal * vLayer * ( 1.0 - .42 * vLayer ) + way.xyz / 127.0 * vLayer * vLayer * .95 ) * hair;
       if ( ( way.w > .5 && layer > 0.0 ) || ( way.w > 4.5 && uKeg < .5 ) ) transformed = vec3( 0.0 );`
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT}`)
      .replace(
        '#include <color_fragment>',
        `vec3 paintC = vPaint.rgb * vPaint.rgb * ( vPaint.rgb * .305 + .682 ) + vPaint.rgb * .0125;
         float strand = .5;
         bool eye = vKind > ${EYE - 0.5} && vKind < ${EYE + 0.5};
         if ( vKind < .5 ) {
           vec3 a = abs( vBare );
           vec2 q = a.x > a.y && a.x > a.z ? vRest.yz : a.y > a.z ? vRest.xz : vRest.xy;
           // Rows would look knitted: every strand stands a little out of line.
           q += ( vec2( vnoise( q * 95.0 ), vnoise( q.yx * 95.0 + 5.0 ) ) - .5 ) * .011;
           vec2 g = q / ( uCell * ( vPaint.a < .13 ? .72 : 1.0 ) );
           g.x += floor( g.y ) * .37;
           vec2 cell = floor( g );
           strand = furHash( cell );
           if ( vLayer > 0.0 ) {
             float tuft = furHash( floor( g * .23 + 7.0 ) );
             vec2 d = fract( g ) - .5 - ( vec2( strand, fract( strand * 37.0 ) ) - .5 ) * .5;
             float r = .80 * ( 1.0 - vLayer * ( .62 + .34 * strand + .12 * tuft ) );
             if ( dot( d, d ) > r * r ) discard;
           }
           paintC *= mix( .42, 1.10, pow( vLayer, .7 ) * step( .004, vPaint.a ) + ( 1.0 - step( .004, vPaint.a ) ) ) * ( .84 + .32 * strand );
         }
         if ( eye && vBare.y > mix( 1.05, -1.05, uLid ) ) paintC = vec3( .016, .011, .009 );
         diffuseColor.rgb = paintC;`
      )
      // Hair does not shine like paint.
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nif ( vKind < .5 ) material.specularColor *= .22;')
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = eye ? .06 : vKind > .5 && vKind < 1.5 ? .34 : vKind > 2.5 && vKind < 3.5 ? .3 : vKind > 3.5 ? .5 : .86;`);
  };
  m.customProgramCacheKey = () => 'dog';
  return m;
}

/** Everything that makes up how it holds itself. Angles in radians, lengths as a share of its height. */
const REST = {
  /** How far the rump and the breast come down, and how the back leans: its front up is minus. */
  down: 0, lean: 0, bend: 0, breast: 0, ahead: 0,
  neck: 0, nod: 0,
  /** Where the feet stand against where they do at rest: ahead, off the ground, apart. */
  fz: 0, fy: 0, fx: 0, hz: 0, hy: 0, hx: 0,
  /** How far the lower hind leg lies down, how the paws hang. */
  hock: 0, paw: 0, hang: 0,
  /** Lying on its side or its back. */
  roll: 0, lift: 0,
  tail: 0, wag: 0.25, ears: 0, lid: 0, jaw: 0
};
type Pose = typeof REST;

const POSES: Record<Doing, Partial<Pose>> = {
  stand: {},
  sit: { down: 0.52, lean: -0.60, bend: -0.14, breast: 0.20, ahead: 0.02, neck: 0.26, nod: 0.24, fz: -0.02, hz: 0.42, hx: 0.05, hock: 1.32, tail: 0.75 },
  lie: { down: 0.68, lean: -0.05, bend: 0.03, breast: 0.02, neck: -0.05, nod: 0.05, fz: 0.40, fx: 0.01, hz: 0.40, hx: 0.07, hock: 1.4, tail: 0.55, paw: 0 },
  sleep: { down: 0.72, lean: 0.02, bend: 0.06, neck: 1.02, nod: -0.80, fz: 0.44, fx: 0.03, hz: 0.40, hx: 0.08, hock: 1.42, tail: 0.6, lid: 1, wag: 0, ears: 0.1 },
  beg: { down: 0.55, lean: -1.14, bend: -0.10, breast: 0.12, ahead: 0.10, neck: 0.80, nod: 0.42, fz: 0.20, fy: 0.66, hz: 0.46, hx: 0.06, hock: 1.34, hang: 1.25, tail: 0.95, wag: 0.8 },
  bow: { down: 0.02, lean: 0.46, bend: 0.10, neck: -0.62, nod: -0.12, fz: 0.34, hz: -0.06, tail: -0.9, wag: 1 },
  scratch: { down: 0.52, lean: -0.58, bend: -0.12, breast: 0.18, ahead: 0.02, neck: 0.42, nod: 0.4, hz: 0.42, hx: 0.05, hock: 1.32, tail: 0.75, wag: 0, lid: 0.55 },
  roll: { down: 0.12, lean: 0, neck: 0.85, nod: 0.15, fz: 0.02, fy: 0.42, hz: 0.10, hy: 0.36, hx: 0.12, hang: 1.0, roll: Math.PI * 0.94, tail: 0.3, wag: 0.8, jaw: 0.4, lid: 0.35 },
  eat: { neck: 1.15, nod: 0.05, lean: 0.10, tail: 0.2, wag: 0.5 },
  shake: { neck: 0.5, nod: 0.1, wag: 0, lid: 0.7 }
};

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const v = (): THREE.Vector3 => new THREE.Vector3();
const [a0, a1, a2, a3, a4, a5] = [v(), v(), v(), v(), v(), v()];
const q0 = new THREE.Quaternion();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const m0 = new THREE.Matrix4();

const near = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const clamp = THREE.MathUtils.clamp;

interface Leg {
  front: boolean;
  side: number;
  /** Upper joint, middle, lower, and behind a hind leg's lower joint the foot. */
  bones: THREE.Bone[];
  rest: THREE.Vector3[];
  /** When in the round of steps it lands: walking, trotting, running. */
  beat: [number, number, number];
}

/** Somebody with four legs who is glad that you are here. */
export class Dog {
  public readonly root = new THREE.Group();
  public readonly light: EntityLight = newEntityLight();
  public name = '';
  /** Metres a second. */
  public speed = 0;
  public doing: Doing = 'stand';
  /** 0 calm … 1 beside itself: how much the tail wags, whether it pants. */
  public joy = 0.3;
  /** What it looks at, in the world. */
  public gaze: THREE.Vector3 | null = null;
  /** The head held to one side, as they do when somebody talks to them. */
  public tilt = 0;
  /** How tall it is at the shoulder. */
  public readonly tall: number;
  /** From its middle to the tip of its nose, and to its tail: what it needs to turn. */
  public readonly nose: number;
  private body = new THREE.Group();
  private bones = new Map<string, THREE.Bone>();
  private rest = new Map<string, THREE.Vector3>();
  private legs: Leg[] = [];
  private mesh: THREE.SkinnedMesh;
  private pose: Pose = { ...REST };
  private own = { uStep: { value: 1 }, uLid: { value: 0 }, uCell: { value: 0.0052 }, uKeg: { value: 1 } };
  private time = Math.random() * 10;
  private round = 0;
  private barks: number[] = [];
  private look = { yaw: 0, pitch: 0, tilt: 0 };
  private flop = 0;
  private flopSpeed = 0;
  private blink = 2;
  private gait = 0;

  private constructor(public readonly breed: Breed, shape: Shape, bones: Book[Breed]['bones']) {
    const list: THREE.Bone[] = [];
    for (const [name, parent, x, y, z] of bones) {
      const at = new THREE.Vector3(x, y, z);
      this.rest.set(name, at);
      if (name === 'tail_end') continue;
      const b = new THREE.Bone();
      b.name = name;
      b.position.copy(at);
      if (parent) {
        b.position.sub(this.rest.get(parent)!);
        this.bones.get(parent)!.add(b);
      } else this.body.add(b);
      this.bones.set(name, b);
      list.push(b);
    }
    this.root.add(this.body);
    this.body.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(list);
    this.mesh = new THREE.SkinnedMesh(shape.whole.clone().copy(shape.whole) as THREE.BufferGeometry, [furMaterial(this.light, this.own)]);
    this.mesh.bind(skeleton, new THREE.Matrix4());
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.body.add(this.mesh, shade(rough([shape.plain], 1600, 0.012), skeleton));
    this.tall = this.rest.get('chest')!.y + 0.1;
    this.nose = this.rest.get('head')!.z + 0.25;
    for (const [side, s] of [['l', 1], ['r', -1]] as const) {
      this.legs.push(this.leg(['arm', 'fore', 'hand'], side, s, [side === 'l' ? 0.25 : 0.75, side === 'l' ? 0.5 : 0, side === 'l' ? 0.5 : 0.62]));
      this.legs.push(this.leg(['thigh', 'shin', 'hock', 'foot'], side, s, [side === 'l' ? 0 : 0.5, side === 'l' ? 0 : 0.5, side === 'l' ? 0 : 0.12]));
    }
  }

  private leg(names: string[], side: string, s: number, beat: Leg['beat']): Leg {
    const all = names.map((k) => `${k}_${side}`);
    return { front: names.length === 3, side: s, bones: all.map((k) => this.bones.get(k)!), rest: all.map((k) => this.rest.get(k)!), beat };
  }

  public static async load(breed: Breed): Promise<Dog> {
    const book = assets.json<Book>('dogs/dogs.json');
    if (!shapes.has(breed)) shapes.set(breed, assets.binary(`dogs/${breed}.bin`).then(unpack));
    return new Dog(breed, await shapes.get(breed)!, (await book)[breed].bones);
  }

  /** A little barrel under the chin, or whatever else hangs on the collar. */
  public set keg(on: boolean) {
    this.own.uKeg.value = on ? 1 : 0;
  }

  /** Barks so many times. Returns when each of them is heard, in seconds from now. */
  public bark(times = 1): number[] {
    const out = Array.from({ length: times }, (_, i) => 0.05 + i * 0.34 + Math.random() * 0.05);
    this.barks.push(...out.map((t) => this.time + t));
    return out;
  }

  /** Where a bone is, in the world. */
  public at(bone: string, out: THREE.Vector3): THREE.Vector3 {
    return this.bones.get(bone)!.getWorldPosition(out);
  }

  /** Where the mouth is. */
  public mouth(out: THREE.Vector3): THREE.Vector3 {
    const h = this.bones.get('head')!;
    return h.localToWorld(out.set(0, -0.05, 0.2).multiplyScalar(this.tall / 0.7));
  }

  /** Fewer layers of fur for eyes that are far away. */
  public detail(distance: number): void {
    const n = LAYERS[LAYERS_FROM.filter((d) => distance > d).length];
    const g = this.mesh.geometry as THREE.InstancedBufferGeometry;
    g.instanceCount = n;
    // The layers are fourteen steps apart: with fewer of them each step is a larger one.
    this.own.uStep.value = n > 1 ? (LAYERS[0] - 1) / (n - 1) : 0;
    this.own.uCell.value = 0.0052 * (n >= LAYERS[0] ? 1 : n === LAYERS[1] ? 1.35 : 1.9);
  }

  public update(dt: number): void {
    this.time += dt;
    const { time: t, pose: p, tall } = this;
    const moving = this.speed > 0.05;
    const goal: Pose = { ...REST, ...POSES[moving && this.doing !== 'eat' ? 'stand' : this.doing] };
    const quick = near(this.doing === 'roll' || goal.roll !== 0 || p.roll > 0.1 ? 5 : 6.5, dt);
    for (const k in goal) p[k as keyof Pose] = mix(p[k as keyof Pose], goal[k as keyof Pose], quick);
    // Steps. Short legs make many of them.
    const leg = this.rest.get('arm_l')!.y;
    const pace = this.speed / Math.sqrt(9.8 * leg);
    this.gait = mix(this.gait, pace < 0.62 ? 0 : pace < 1.45 ? 1 : 2, near(5, dt));
    const often = (0.62 + pace * 0.36) * Math.sqrt(9.8 / leg) * 0.36;
    if (moving) this.round = (this.round + often * dt) % 1;
    const go = clamp(this.speed / 0.5, 0, 1);
    const run = clamp(this.gait - 1, 0, 1);
    const trot = 1 - Math.abs(this.gait - 1);
    const beat = this.round * Math.PI * 2;
    const breath = Math.sin(t * (this.doing === 'sleep' ? 1.6 : 2.6 + this.joy * 2));
    const pant = !moving && this.joy < 0.45 ? 0 : this.doing === 'sleep' ? 0 : clamp(this.joy * 1.2 - 0.3 + run * 0.6, 0, 1);

    // ---- the back
    const hip = this.bones.get('pelvis')!;
    const hipRest = this.rest.get('pelvis')!;
    const bob = go * (Math.sin(beat * 2 + 0.6) * 0.012 * (1 + trot) * (1 - run) + run * Math.sin(beat + 0.4) * 0.05);
    const scratching = this.doing === 'scratch' && !moving ? 1 : 0;
    hip.position.set(0, hipRest.y * (1 - p.down) + bob * tall + 0.003 * breath, hipRest.z + p.ahead * tall);
    // While it shakes itself everything goes round, from the nose to the tail.
    const shaking = this.doing === 'shake' && !moving ? 1 : 0;
    const wild = shaking * Math.sin(t * 34);
    hip.quaternion.setFromEuler(E.set(p.lean + run * go * Math.sin(beat + 2.2) * 0.16, Math.sin(beat) * 0.05 * go, wild * 0.20));
    this.turn('spine', p.bend + run * go * Math.sin(beat + 0.8) * 0.14, Math.sin(beat + 0.5) * -0.04 * go, wild * 0.12 + scratching * Math.sin(t * 40) * 0.015);
    this.turn('chest', p.breast + run * go * Math.sin(beat + 0.2) * -0.10, 0, wild * -0.10);

    // ---- where it looks
    const barking = this.barks.length ? Math.max(0, ...this.barks.map((b) => Math.max(0, 1 - Math.abs(t - b - 0.05) / 0.11))) : 0;
    this.barks = this.barks.filter((b) => t - b < 0.4);
    let yaw = 0;
    let pitch = 0;
    if (this.gaze && this.doing !== 'sleep' && this.doing !== 'eat' && this.doing !== 'roll') {
      const at = this.root.worldToLocal(a0.copy(this.gaze));
      const head = this.rest.get('head')!;
      at.sub(a1.set(0, head.y * (1 - p.down * 0.35), head.z * 0.9));
      yaw = clamp(Math.atan2(at.x, at.z), -1.25, 1.25);
      if (Math.abs(Math.atan2(at.x, at.z)) > 2.4) yaw = 0;
      pitch = clamp(-Math.atan2(at.y, Math.hypot(at.x, at.z)), -0.95, 0.6);
    }
    const turnK = near(7, dt);
    const before = this.look.pitch + this.look.yaw;
    this.look.yaw = mix(this.look.yaw, yaw, turnK);
    this.look.pitch = mix(this.look.pitch, pitch, turnK);
    this.look.tilt = mix(this.look.tilt, this.tilt, near(9, dt));
    const nod = go * (Math.sin(beat * 2 + 1.6) * 0.035 * (1 - run) + run * Math.sin(beat + 1.0) * 0.12);
    const low = go * (0.10 + run * 0.28);
    this.turn('neck', p.neck + low + this.look.pitch * 0.4 + nod - barking * 0.10, this.look.yaw * 0.5, wild * 0.35 - scratching * 0.25);
    this.turn('head', p.nod - low * 0.8 + this.look.pitch * 0.6 - nod - barking * 0.18 + pant * Math.sin(t * 9) * 0.012, this.look.yaw * 0.5, this.look.tilt + wild * 0.75 - scratching * 0.35);
    this.turn('jaw', Math.max(barking * 0.62, pant * (0.30 + 0.07 * Math.sin(t * 19)), p.jaw * 0.6), 0, 0);

    // ---- ears follow a moment later
    const push = (this.look.pitch + this.look.yaw - before) * 9 + (bob * tall - this.flop * 0.0) * go * 14;
    this.flopSpeed += (-this.flop * 160 - this.flopSpeed * 13 + push * 60) * dt;
    this.flop = clamp(this.flop + this.flopSpeed * dt, -0.7, 0.7);
    const up = this.breed === 'husky' || this.breed === 'corgi';
    for (const [side, s] of [['l', 1], ['r', -1]] as const) {
      const twitch = Math.max(0, Math.sin(t * 0.9 + s * 1.7) - 0.985) * 40;
      const wide = up ? -(this.joy * 0.25 + run * go * 0.5 + p.lid * 0.3) : Math.abs(wild) * 1.2 + run * go * 0.35 + Math.abs(this.flop) * 0.5;
      this.turn(`ear_${side}`, (up ? -run * go * 0.7 - twitch * 0.3 : this.flop * 0.6), 0, s * wide + (up ? 0 : wild * 0.9));
    }

    // ---- the tail
    const joy = clamp(p.wag * (0.35 + this.joy), 0, 1);
    const curl = this.breed === 'husky';
    for (let i = 0; i < 4; i++) {
      const wag = Math.sin(t * (7 + joy * 9) - i * 0.62) * joy * (curl ? 0.16 : 0.34 + i * 0.03);
      const raise = curl ? 0 : (i ? 0.45 : 1) * (p.tail - joy * 0.75 - run * go * 0.5) * (this.breed === 'bernard' || this.breed === 'bernese' ? 0.62 : 0.34);
      this.turn(`tail${i}`, i ? raise * 0.5 : raise, wag, 0);
    }
    if (joy > 0.55 && !moving) hip.quaternion.multiply(q0.setFromAxisAngle(Y, Math.sin(t * (7 + joy * 9) + 2.6) * 0.055 * joy));

    // ---- legs
    this.body.updateMatrixWorld(true);
    m0.copy(this.body.matrixWorld).invert();
    const near_ = clamp(this.gait, 0, 2);
    for (const l of this.legs) {
      const k = Math.min(1, Math.floor(near_));
      let b0 = l.beat[k];
      const b1 = l.beat[k + 1];
      const back = l.side < 0 && b1 - b0 > 0.5;
      if (back) b0 += 1;
      const phase = (((this.round + mix(b0, b1, near_ - k)) % 1) + 1) % 1;
      const down = mix(0.66, 0.36, near_ / 2);
      const wide = Math.min(moving ? (this.speed * down) / often : 0, leg * 1.35);
      let ahead: number;
      let high = 0;
      if (phase < down) ahead = wide * (0.5 - phase / down);
      else {
        const s = (phase - down) / (1 - down);
        ahead = wide * (-0.5 + s * s * (3 - 2 * s));
        high = Math.sin(s * Math.PI) * leg * (0.13 + 0.07 * near_);
      }
      ahead *= go;
      high *= go;
      const curlUp = go * Math.max(0, high / (leg * 0.2)) * (l.front ? 1.0 : 0.6);
      const low_ = l.rest[l.rest.length - 1];
      const foot = a0.set(low_.x + l.side * (l.front ? p.fx : p.hx) * tall, low_.y + (l.front ? p.fy : p.hy) * tall + high, low_.z + (l.front ? p.fz : p.hz) * tall + ahead);
      let hang = (l.front ? p.hang : p.hang * 0.6) + curlUp;
      if (l.front && this.doing === 'roll') foot.x += Math.sin(t * 5 + l.side) * 0.03 * tall;
      if (l.front && this.doing === 'beg') foot.y += Math.sin(t * 7 + l.side * 1.5) * 0.03 * tall * this.joy;
      if (!l.front && scratching && l.side > 0) {
        const head = this.at('neck', a5).applyMatrix4(m0);
        foot.set(head.x + 0.13 * tall, head.y + 0.02 * tall + Math.sin(t * 40) * 0.028 * tall, head.z - 0.02 * tall);
        hang = 0.6;
      }
      if (this.doing === 'sit' || this.doing === 'beg' || this.doing === 'scratch') if (l.front && !p.fy) foot.z = mix(foot.z, this.at('chest', a5).applyMatrix4(m0).z + low_.z - this.rest.get('chest')!.z + p.fz * tall, 0.6);
      if (l.front) this.reach(l, foot, -1, hang);
      else {
        // The lower hind leg leans back more the farther the foot stays behind.
        const lean = p.hock + clamp(-ahead * 0.9, -0.35, 0.5) * go + (scratching && l.side > 0 ? -1.1 : 0);
        const bone = l.rest[2].clone().sub(l.rest[3]).applyAxisAngle(X, -lean);
        const hock = bone.clone().add(foot);
        this.reach(l, hock, 1, 0);
        this.aim(l.bones[2], a3.copy(l.rest[3]).sub(l.rest[2]), a2.copy(bone).negate());
        this.level(l.bones[3], hang);
      }
    }

    // ---- lying on its back, eyes
    const mid = tall * 0.42;
    this.body.rotation.z = p.roll + (this.doing === 'roll' ? Math.sin(t * 4.5) * 0.16 * (p.roll / 3) : 0);
    const over = Math.sin(p.roll / 2) ** 2;
    this.body.position.set(Math.sin(this.body.rotation.z) * mid, mid * (1 - Math.cos(this.body.rotation.z)) + over * tall * 0.10, 0);
    this.blink -= dt;
    if (this.blink < -0.16) this.blink = 1.6 + Math.random() * 4;
    this.own.uLid.value = clamp(Math.max(p.lid, this.blink < 0 ? 1 - Math.abs(this.blink + 0.08) / 0.08 : 0, barking * 0.5, 0.12), 0, 1);
  }

  private turn(name: string, pitch: number, yaw: number, roll: number): void {
    this.bones.get(name)!.quaternion.setFromEuler(E.set(pitch, yaw, roll));
  }

  /** Puts the end of the second bone of a leg to a place in the body's own axes. `bend`: which way the middle joint goes. */
  private reach(l: Leg, to: THREE.Vector3, bend: number, hang: number): void {
    const [upper, lower, end] = l.bones;
    const [r0, r1, r2] = l.rest;
    const from = upper.getWorldPosition(a1).applyMatrix4(m0);
    const l0 = r0.distanceTo(r1);
    const l1 = r1.distanceTo(r2);
    const way = a2.copy(to).sub(from);
    const d = clamp(way.length(), Math.abs(l0 - l1) + 0.004, l0 + l1 - 0.002);
    way.normalize();
    const c = clamp((l0 * l0 + d * d - l1 * l1) / (2 * l0 * d), -1, 1);
    const pole = a3.set(0, bend < 0 ? 0.15 : -0.1, bend);
    // The chest and the hips carry the bend with them.
    pole.applyQuaternion(upper.parent!.getWorldQuaternion(q0).premultiply(q1.setFromRotationMatrix(m0)));
    pole.addScaledVector(way, -pole.dot(way)).normalize();
    const knee = a5.copy(from).addScaledVector(way, l0 * c).addScaledVector(pole, l0 * Math.sqrt(1 - c * c));
    this.aim(upper, a3.copy(r1).sub(r0), a4.copy(knee).sub(from));
    this.aim(lower, a3.copy(r2).sub(r1), a4.copy(from).addScaledVector(way, d).sub(knee));
    if (l.front) this.level(end, hang);
  }

  /** Turns a bone so that what lay along `rest` lies along `now`. */
  private aim(bone: THREE.Bone, rest: THREE.Vector3, now: THREE.Vector3): void {
    q0.setFromUnitVectors(rest.normalize(), now.normalize());
    bone.parent!.getWorldQuaternion(q2).premultiply(q1.setFromRotationMatrix(m0)).invert();
    bone.quaternion.copy(q2).multiply(q0);
    bone.updateWorldMatrix(false, true);
  }

  /** Keeps a paw flat on the ground, or lets it hang. */
  private level(bone: THREE.Bone, hang: number): void {
    bone.parent!.getWorldQuaternion(q2).premultiply(q1.setFromRotationMatrix(m0)).invert();
    bone.quaternion.copy(q2).multiply(q0.setFromAxisAngle(X, hang));
  }

  public dispose(): void {
    this.root.removeFromParent();
    this.mesh.skeleton.dispose();
    for (const m of this.mesh.material as THREE.Material[]) m.dispose();
  }
}

const E = new THREE.Euler(0, 0, 0, 'YXZ');
