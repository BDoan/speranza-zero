import * as THREE from 'three';
import { entityShading, newEntityLight } from '../world/materials';
import { Household, SHAPES, Thing } from './shapes';

/** How a thing comes down. */
interface Fall {
  /** At most so many of them at a time. */
  most: number;
  /** Metres a second it gains each second, and how much the air holds it. What gains little and is held a lot, sails. */
  gravity: number;
  drag: number;
  /** It swings from side to side on its way down, so many metres a second. */
  sails?: number;
  /** How much of its speed is left when it hops; without it, it stays where it lands. */
  hops?: number;
  /** It rolls on and does not go through walls. */
  rolls?: boolean;
  /** It lands on its feet. */
  stands?: boolean;
  /** It turns its face to the eye and never lands. */
  faces?: boolean;
  /** Its middle is so high over the floor when it lies there, and it lies so many seconds. */
  lies: number;
  stays: number;
}

const FALL: Record<Thing, Fall> = {
  feather: { most: 110, gravity: 2.5, drag: 4.2, sails: 0.75, lies: 0.012, stays: 5 },
  sheet: { most: 56, gravity: 3, drag: 2.7, sails: 1, lies: 0.014, stays: 8 },
  shard: { most: 90, gravity: 12, drag: 0.4, hops: 0.24, lies: 0.008, stays: 4 },
  ball: { most: 26, gravity: 12, drag: 0.1, hops: 0.55, rolls: true, lies: 0.045, stays: 9 },
  sock: { most: 26, gravity: 8, drag: 1.3, lies: 0.012, stays: 11 },
  shorts: { most: 14, gravity: 5.5, drag: 2, sails: 0.4, lies: 0.016, stays: 13 },
  duck: { most: 16, gravity: 11, drag: 0.2, hops: 0.6, rolls: true, stands: true, lies: 0.062, stays: 14 },
  roll: { most: 5, gravity: 11, drag: 0.4, hops: 0.4, rolls: true, lies: 0.055, stays: 12 },
  pan: { most: 12, gravity: 13, drag: 0.2, hops: 0.34, rolls: true, stands: true, lies: 0.02, stays: 8 },
  key: { most: 22, gravity: 13, drag: 0.3, hops: 0.3, lies: 0.01, stays: 8 },
  book: { most: 22, gravity: 10, drag: 0.7, hops: 0.12, stands: true, lies: 0.02, stays: 8 },
  box: { most: 60, gravity: 12, drag: 0.4, hops: 0.32, lies: 0.012, stays: 6 },
  note: { most: 30, gravity: -0.5, drag: 1.3, faces: true, lies: 0, stays: 0 },
  umbrella: { most: 3, gravity: 3.4, drag: 1.1, hops: 0.4, lies: 0.42, stays: 9 },
  balloon: { most: 14, gravity: -1.6, drag: 1.4, lies: 0.2, stays: 6 },
  string: { most: 34, gravity: 4, drag: 2.4, sails: 0.5, lies: 0.01, stays: 5 },
  beachball: { most: 3, gravity: 6, drag: 0.4, hops: 0.74, rolls: true, lies: 0.27, stays: 12 },
  chair: { most: 3, gravity: 11, drag: 0.6, hops: 0.35, lies: 0.34, stays: 9 },
  shirt: { most: 6, gravity: 5, drag: 2, sails: 0.5, lies: 0.02, stays: 12 },
  unicycle: { most: 2, gravity: 11, drag: 0.3, hops: 0.3, lies: 0.1, stays: 9 },
  wheel: { most: 2, gravity: 11, drag: 0.2, hops: 0.4, rolls: true, lies: 0.25, stays: 9 },
  shoe: { most: 4, gravity: 12, drag: 0.3, hops: 0.36, stands: true, lies: 0.01, stays: 14 },
  glove: { most: 4, gravity: 9, drag: 0.8, hops: 0.3, lies: 0.03, stays: 12 },
  hat: { most: 2, gravity: 7, drag: 1, hops: 0.4, stands: true, lies: 0.01, stays: 14 },
  sandwich: { most: 1, gravity: 9, drag: 0.4, hops: 0.2, stands: true, lies: 0.06, stays: 9 },
  tent: { most: 1, gravity: 1, drag: 0.2, lies: 0, stays: 0 }
};
/** What the hotel is full of. */
export const HOUSEHOLD: readonly Household[] = ['feather', 'sheet', 'shard', 'ball', 'sock', 'shorts', 'duck', 'roll', 'pan', 'key', 'book', 'box', 'note'];

/** Kept between raids, see sprites.ts. */
const shapes = new Map<Thing, THREE.BufferGeometry>();
let look: THREE.MeshStandardMaterial | null = null;

function shape(kind: Thing): THREE.BufferGeometry {
  let g = shapes.get(kind);
  if (!g) shapes.set(kind, (g = SHAPES[kind]()));
  return g.clone();
}

/** Lit like people and machines, but each thing by the light of the place it flies through. */
function material(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ name: 'stuff', roughness: 0.6, metalness: 0, vertexColors: true, side: THREE.DoubleSide });
  const light = newEntityLight();
  m.onBeforeCompile = (s) => {
    entityShading(s, light);
    s.fragmentShader = s.fragmentShader.replace('uniform vec3 uAmb, uGlow, uFlash;', 'varying vec3 uAmb, uGlow; uniform vec3 uFlash;');
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aDye; attribute vec3 iAmb, iGlow; varying vec3 uAmb, uGlow;')
      .replace('#include <color_vertex>', 'vColor.xyz = color.xyz * mix( vec3( 1.0 ), instanceColor.xyz, aDye );\n uAmb = iAmb; uGlow = iGlow;')
      .replace('modelMatrix * vec4( transformed, 1.0 )', 'modelMatrix * instanceMatrix * vec4( transformed, 1.0 )');
  };
  return m;
}

// ---------------------------------------------------------------- flight

export interface One {
  kind: Thing;
  p: THREE.Vector3;
  v: THREE.Vector3;
  q: THREE.Quaternion;
  /** Radians a second. */
  w: THREE.Vector3;
  size: THREE.Vector3;
  color: THREE.Color;
  amb: THREE.Color;
  glow: THREE.Color;
  age: number;
  /** When it is gone. */
  end: number;
  lies: boolean;
  hops: number;
  /** Where it is in its swing, and how fast it swings. */
  phase: number;
  beat: number;
  /** A storm takes it along and never lets it lie. */
  blown: boolean;
  /** Somebody else moves it. */
  led: boolean;
}

interface Pile {
  mesh: THREE.InstancedMesh;
  amb: THREE.InstancedBufferAttribute;
  glow: THREE.InstancedBufferAttribute;
  list: One[];
}

export interface Toss {
  size?: number | THREE.Vector3;
  color?: THREE.ColorRepresentation;
  /** Seconds until it shrinks away, if it does not land. */
  life?: number;
  /** The storm has got it. */
  blown?: boolean;
}

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const UP = new THREE.Vector3(0, 1, 0);
const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const q0 = new THREE.Quaternion();
const e0 = new THREE.Euler(0, 0, 0, 'YXZ');
const m0 = new THREE.Matrix4();

export interface Room {
  ground(x: number, z: number, y: number): number;
  /** How far one can see from a place in a direction, up to so many metres. */
  sight(from: THREE.Vector3, dir: THREE.Vector3, max: number): number;
  /** Light of the sky and of lamps. */
  light(at: THREE.Vector3, amb: THREE.Color, glow: THREE.Color): void;
}

/** Everything that has flown out of something and is on its way to the floor, or lies there for a while. */
export class Stuff {
  public readonly group = new THREE.Group();
  /** Something hard has touched the floor or a wall, so fast. */
  public onHop: ((kind: Thing, at: THREE.Vector3, speed: number, times: number) => void) | null = null;
  /** How fast the storm blows, metres a second. Only what was tossed into it feels it. */
  public readonly wind = new THREE.Vector3();
  private piles = {} as Record<Thing, Pile>;

  constructor(private room: Room, private kinds: readonly Thing[]) {
    look ??= material();
    for (const kind of kinds) {
      const n = FALL[kind].most;
      const g = shape(kind);
      const numbers = (): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
      const amb = numbers();
      const glow = numbers();
      g.setAttribute('iAmb', amb);
      g.setAttribute('iGlow', glow);
      const mesh = new THREE.InstancedMesh(g, look, n);
      mesh.name = `stuff_${kind}`;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, new THREE.Color());
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      // One of them is always there, with nothing to draw: so the shader is ready before the first shot.
      mesh.visible = kind === 'box';
      this.group.add(mesh);
      this.piles[kind] = { mesh, amb, glow, list: [] };
    }
  }

  public toss(kind: Thing, at: THREE.Vector3, vel: THREE.Vector3, { size = 1, color = '#ffffff', life = 9, blown = false }: Toss = {}): One {
    const { list } = this.piles[kind];
    const f = FALL[kind];
    const one: One = list.length >= f.most ? list.shift()! : { kind, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), size: new THREE.Vector3(), color: new THREE.Color(), amb: new THREE.Color(), glow: new THREE.Color(), age: 0, end: 0, lies: false, hops: 0, phase: 0, beat: 0, blown, led: false };
    one.p.copy(at);
    one.v.copy(vel);
    one.q.setFromEuler(e0.set(rnd(0, 6.28), rnd(0, 6.28), rnd(0, 6.28)));
    one.w.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(f.stands ? 9 : 14);
    if (typeof size === 'number') one.size.setScalar(size);
    else one.size.copy(size);
    // No two are alike.
    if (kind === 'shard') one.size.multiply(v0.set(rnd(0.5, 1.5), 1, rnd(0.35, 1.1)));
    one.color.set(color);
    one.age = one.hops = 0;
    one.end = life;
    one.lies = one.led = false;
    one.blown = blown;
    one.phase = rnd(0, 6.28);
    one.beat = rnd(3.2, 5.2);
    this.lit(one);
    list.push(one);
    return one;
  }

  /** One that goes where somebody else puts it, until it is let go. */
  public lead(kind: Thing, at: THREE.Vector3, how: Toss = {}): One {
    const one = this.toss(kind, at, v1.set(0, 0, 0), { ...how, life: Infinity });
    one.led = true;
    this.lit(one);
    return one;
  }

  public letGo(one: One, vel: THREE.Vector3, life = 9): void {
    one.led = false;
    one.v.copy(vel);
    one.end = one.age + life;
  }

  private lit(o: One): void {
    this.room.light(o.p, o.amb, o.glow);
    // Glass catches some light everywhere, and music is not from this world.
    if (o.kind === 'shard') o.amb.addScalar(0.3);
    // A circus is never quite in the dark.
    else if (o.led || o.blown) o.amb.multiplyScalar(1.35).addScalar(0.09);
    else if (o.kind === 'note') {
      o.amb.setScalar(0.42);
      o.glow.setScalar(0.3);
    }
  }

  public update(dt: number, eye: THREE.Vector3): void {
    for (const kind of this.kinds) {
      const { mesh, amb, glow, list } = this.piles[kind];
      if (!list.length) {
        if (mesh.count) {
          mesh.count = 0;
          mesh.visible = kind === 'box';
        }
        continue;
      }
      let moved = mesh.count !== list.length;
      for (let i = list.length - 1; i >= 0; i--) {
        const o = list[i];
        o.age += dt;
        if (o.age < o.end && (o.lies || this.move(o, dt, eye))) continue;
        moved = true;
        if (o.age >= o.end) list.splice(i, 1);
      }
      for (const o of list) if (!o.lies || o.end - o.age < 0.5) moved = true;
      mesh.count = list.length;
      mesh.visible = kind === 'box' || list.length > 0;
      if (!moved) continue;
      list.forEach((o, i) => {
        // Pops out, shrinks away in the end, and does not fly into anybody's eye.
        const k = Math.min(1, 0.35 + o.age * 9, (o.end - o.age) / 0.45, (o.p.distanceTo(eye) - 0.4) / 0.5);
        mesh.setMatrixAt(i, m0.compose(o.p, o.q, v0.copy(o.size).multiplyScalar(Math.max(0.001, k))));
        mesh.setColorAt(i, o.color);
        amb.setXYZ(i, o.amb.r, o.amb.g, o.amb.b);
        glow.setXYZ(i, o.glow.r, o.glow.g, o.glow.b);
      });
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = amb.needsUpdate = glow.needsUpdate = true;
    }
  }

  /** One step of the way. False: it has come to rest. */
  private move(o: One, dt: number, eye: THREE.Vector3): boolean {
    const f = FALL[o.kind];
    const { p, v, q } = o;
    if (Math.floor(o.age * 3) !== Math.floor((o.age - dt) * 3)) this.lit(o);
    if (o.led) return true;
    const slow = Math.exp(-f.drag * dt);
    if (o.blown) v.sub(this.wind).multiplyScalar(slow).add(this.wind);
    else v.multiplyScalar(slow);
    v.y -= f.gravity * dt;
    if (f.rolls || o.blown) this.bounce(o, dt);
    p.addScaledVector(v, dt);
    if (f.faces) {
      q.setFromEuler(e0.set(0, Math.atan2(eye.x - p.x, eye.z - p.z), 0.35 * Math.sin(o.phase + o.beat * o.age)));
      return true;
    }
    const swing = o.phase + o.beat * o.age;
    if (f.sails) {
      // Like a leaf: it slides to one side, stops, and slides back.
      const s = f.sails * Math.min(1, o.age * 2.5) * Math.cos(swing) * dt;
      p.x += Math.cos(o.phase * 3) * s;
      p.z += Math.sin(o.phase * 3) * s;
      const wild = Math.min(1, v.length() / 3);
      q.setFromEuler(e0.set(0.55 * Math.sin(swing) + wild * o.phase, o.phase * 3 + o.age * (0.8 + 5 * wild), 0.35 * Math.cos(swing * 0.7) + wild * 2 * Math.sin(swing)));
    } else {
      const w = o.w.length();
      if (w > 0.03) q.premultiply(q0.setFromAxisAngle(v1.copy(o.w).divideScalar(w), w * dt));
    }
    const floor = this.room.ground(p.x, p.z, p.y) + f.lies * (o.kind === 'box' ? 1 : o.size.y);
    if (p.y > floor) return true;
    p.y = floor;
    const fast = -v.y;
    if (o.blown) {
      if (fast > 0.9) this.onHop?.(o.kind, p, fast, ++o.hops);
      // The next gust gets under it, and it turns head over heels.
      v.y = Math.max(fast * (f.hops ?? 0), rnd(0.12, 0.34) * Math.hypot(this.wind.x, this.wind.z));
      o.w.set(v.z, rnd(-1, 1), -v.x).multiplyScalar(rnd(0.5, 1));
      return true;
    }
    if (f.hops && (fast > 0.9 || (f.rolls && !f.stands && Math.hypot(v.x, v.z) > 0.12))) {
      if (fast > 0.9) {
        this.onHop?.(o.kind, p, fast, ++o.hops);
        v.y = fast * f.hops;
        v.x *= 0.7;
        v.z *= 0.7;
        o.w.multiplyScalar(0.7);
        // A duck always lands the right way up, sooner or later.
        if (f.stands) q.slerp(this.upright(o, q0), 0.6);
      } else {
        v.y = 0;
        const rubs = Math.exp(-0.9 * dt);
        v.x *= rubs;
        v.z *= rubs;
        o.w.set(v.z, 0, -v.x).divideScalar(f.lies);
      }
      return true;
    }
    o.lies = true;
    o.end = Math.min(o.end + 30, o.age + f.stays * rnd(0.7, 1.2));
    p.y += rnd(0, 0.004);
    if (!f.rolls || f.stands) q.copy(this.upright(o, q0));
    this.lit(o);
    return false;
  }

  /** Lying flat, or standing on its feet. */
  private upright(o: One, out: THREE.Quaternion): THREE.Quaternion {
    return out.setFromAxisAngle(UP, o.phase * 5);
  }

  /** What rolls comes back from walls. */
  private bounce(o: One, dt: number): void {
    const fast = Math.hypot(o.v.x, o.v.z);
    if (fast < 0.4) return;
    v1.set(o.v.x / fast, 0, o.v.z / fast);
    const far = fast * dt + Math.max(0.09, FALL[o.kind].lies * o.size.x);
    if (this.room.sight(v0.set(o.p.x, o.p.y + 0.03, o.p.z), v1, far) >= far) return;
    if (fast > 1.2) this.onHop?.(o.kind, o.p, fast, ++o.hops);
    const turn = Math.atan2(o.v.z, o.v.x) + Math.PI + rnd(-0.9, 0.9);
    o.v.x = Math.cos(turn) * fast * 0.5;
    o.v.z = Math.sin(turn) * fast * 0.5;
  }

  public clear(): void {
    for (const kind of this.kinds) this.piles[kind].list.length = 0;
  }

  public dispose(): void {
    this.group.removeFromParent();
    for (const kind of this.kinds) {
      this.piles[kind].mesh.geometry.dispose();
      this.piles[kind].mesh.dispose();
    }
  }
}
