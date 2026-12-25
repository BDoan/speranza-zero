import * as THREE from 'three';
import { angleDiff, Habit, Person } from '../people';
import { Point, Shape, thing, thingPaint } from '../things';

/** What a hobby can do to the world round it. */
export interface Around {
  sound(id: string, at: THREE.Vector3, vol: number, rate: number): void;
  /** A little cloud: something has come out of nowhere, or is gone again. */
  puff(at: THREE.Vector3, size: number): void;
  /** How high the ground is there. */
  floor(at: THREE.Vector3): number;
  /** Where whoever looks at it stands. */
  eye: THREE.Vector3;
}

/** One picture of it: seconds since it began, and since the last one. */
export type Step = (t: number, dt: number) => void;
/** Brings the things along, and says what happens. */
export type Idea = (h: Hobby) => Step;
/** What a hand does: where the middle of its grip is, which way the fingers point, and the palm. All seen from the feet; x is to the left. */
export type Hold = readonly [at: Point, fingers: Point, palm: Point];
/** Where a thing belongs: on the ground, along with the body, in a hand, or on a bone. */
export type Place = 'ground' | 'along' | 'l' | 'r' | (string & {});

export const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
export const ease = (k: number): number => k * k * (3 - 2 * k);
export const mix = THREE.MathUtils.lerp;
/** 0 before `from`, 1 after so many seconds more, and soft in between. */
export const rise = (t: number, from: number, long: number): number => ease(clamp((t - from) / long));
/** There and back again. */
export const bump = (t: number, from: number, long: number): number => Math.sin(clamp((t - from) / long) * Math.PI);
/** The same every time it is asked for the same number. 0..1. */
export const chance = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const damp = (a: number, b: number, k: number, dt: number): number => a + (b - a) * (1 - Math.exp(-k * dt));
const mixed = (a: Point, b: Point, k: number): Point => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];

type Keys<T> = readonly (readonly [second: number, value: T])[];
function key<T>(t: number, keys: Keys<T>, mid: (a: T, b: T, k: number) => T): T {
  let i = 0;
  while (i + 1 < keys.length && t >= keys[i + 1][0]) i++;
  if (i + 1 >= keys.length || t <= keys[i][0]) return keys[i][1];
  const [from, a] = keys[i];
  const [to, b] = keys[i + 1];
  return mid(a, b, ease((t - from) / (to - from)));
}
/** A number that goes from one moment to the next. */
export const curve = (t: number, keys: Keys<number>): number => key(t, keys, mix);
/** A place, or three numbers of any kind. */
export const way = (t: number, keys: Keys<Point>): Point => key(t, keys, mixed);
/** A hand. */
export const moves = (t: number, keys: Keys<Hold>): Hold => key(t, keys, (a, b, k): Hold => [mixed(a[0], b[0], k), mixed(a[1], b[1], k), mixed(a[2], b[2], k)]);
/** A hand that closes round something. `along`: which way the thumb's end of it points; `fingers`: roughly which way they go. */
export function grip(side: 'l' | 'r', at: Point, along: Point, fingers: Point): Hold {
  const y = new THREE.Vector3(...along).normalize();
  const z = new THREE.Vector3(...fingers);
  // Fingers go round it at a right angle.
  z.addScaledVector(y, -z.dot(y)).normalize();
  const palm = side === 'r' ? y.clone().cross(z) : z.clone().cross(y);
  return [at, z.toArray(), palm.toArray()];
}
export const blend = (a: Hold, b: Hold, k: number): Hold => [mixed(a[0], b[0], k), mixed(a[1], b[1], k), mixed(a[2], b[2], k)];
/** Has it been this time since the last picture? `every`: again and again. */
export const now = (t: number, dt: number, at: number, every = 0): boolean => (every ? Math.floor((t - at) / every) > Math.floor((t - dt - at) / every) && t >= at : t >= at && t - dt < at);

/** Seconds until it is all there, until the body is back where it belongs, and that what has been dropped lies around. */
const COMES = 0.4;
const GOES = 0.24;
const LIES = 24;
/** How high above the ground people look at each other. */
const EYES = 1.6;
/** Whoever is startled has both arms in the air: for so many seconds, and how long it takes until they come down. */
const FRIGHT = { long: 0.34, down: 0.22 };

const v0 = new THREE.Vector3();
const q0 = new THREE.Quaternion();
const e0 = new THREE.Euler(0, 0, 0, 'YXZ');
const m0 = new THREE.Matrix4();

/** Something that has been dropped. */
interface Fallen {
  mesh: THREE.Mesh;
  v: THREE.Vector3;
  axis: THREE.Vector3;
  spin: number;
  floor: number;
  size: THREE.Vector3;
  /** How often it has hit the ground. */
  hits: number;
  still: boolean;
}

/** Comes out of nowhere with a bounce. */
const spring = (k: number): number => (k >= 1 ? 1 : 1 - Math.cos(k * Math.PI * 1.35) * (1 - k) ** 1.6);

/**
 * What somebody does when they think that nobody is looking: what they need for it, and what they do with it. The ideas
 * are in the files next to this one. It takes over the body; whoever owns the body says how long.
 */
export class Hobby {
  /** Stands on the ground. The middle is where they stand, z is where they look, x is to their left. */
  public readonly ground = new THREE.Group();
  /** Goes along with the body. */
  public readonly along = new THREE.Group();
  /** How far the body is from where it would stand, and how it is turned. */
  public readonly off = { x: 0, y: 0, z: 0, turn: 0, pitch: 0, roll: 0 };
  /** They walk this fast without getting anywhere. */
  public speed = 0;
  /** Down in the knees, 0..1. */
  public crouch = 0;
  /** How high up the head and the middle of the body are, for those who aim or look. */
  public readonly heights = { eye: 1.62, middle: 1.15 };

  private readonly step: Step;
  private readonly paint: THREE.Material;
  private readonly sockets = new Map<string, THREE.Group>();
  private readonly all: THREE.Mesh[] = [];
  private readonly loose = new Set<THREE.Mesh>();
  private readonly fallen: Fallen[] = [];
  /** What lies on the lap, and where it lies when there is no lap any more. */
  private readonly lapped: { mesh: THREE.Mesh; to: THREE.Vector3 }[] = [];
  private readonly want = { l: 0, r: 0, fl: 0, fr: 0 };
  private readonly back = { ahead: 0, left: 0, side: 0 };
  private readonly gaze = { left: 0, up: 0 };
  private t = 0;
  /** How much they are into it. */
  private k = 0;
  private state: 'on' | 'dropped' | 'packed' = 'on';
  private since = 0;
  /** The body is its owner's again, down to the last finger. Something may still lie around. */
  public over = false;
  /** Nothing of it is left. */
  public gone = false;
  /** They have stopped in the middle of it, and stare at this. */
  private stare: THREE.Vector3 | null = null;
  private startled = false;

  constructor(
    public readonly p: Person,
    idea: Idea,
    private readonly around: Around
  ) {
    this.paint = thingPaint(p.light);
    this.along.name = this.ground.name = 'hobby';
    p.fist(0.3);
    p.stowed = p.stoops = true;
    p.habit('idle');
    this.step = idea(this);
  }

  /** They are at it, and not on the way out of it. */
  public get on(): boolean {
    return this.state === 'on';
  }

  /** The way they look as long as they are at it. */
  public get yaw(): number {
    return this.ground.rotation.y;
  }

  /** How large they are compared to the lifter. */
  public get size(): number {
    return this.p.outfit.dress.size ?? 1;
  }

  // ------------------------------------------------------------------ for the ideas

  /** Makes a thing and puts it in its place. `loose`: it falls down when it is dropped. */
  public put(shapes: Shape[], place: Place = 'ground', loose = place !== 'ground'): THREE.Mesh {
    const mesh = thing(shapes, this.paint);
    this.all.push(mesh);
    if (loose) this.loose.add(mesh);
    this.at(place).add(mesh);
    return mesh;
  }

  /** These lie on the lap. When somebody jumps up they sink down on the seat, so far away. */
  public lap(by: Point, ...meshes: THREE.Mesh[]): void {
    for (const mesh of meshes) this.lapped.push({ mesh, to: new THREE.Vector3(...by) });
  }

  /** The same thing once more. */
  public same(mesh: THREE.Mesh, place: Place = 'ground', loose = place !== 'ground'): THREE.Mesh {
    const m = mesh.clone();
    this.all.push(m);
    if (loose) this.loose.add(m);
    this.at(place).add(m);
    return m;
  }

  public at(place: Place): THREE.Group {
    if (place === 'ground') return this.ground;
    if (place === 'along') return this.along;
    let s = this.sockets.get(place);
    if (!s) {
      this.sockets.set(place, (s = new THREE.Group()));
      s.matrixAutoUpdate = false;
      this.along.add(s);
    }
    return s;
  }

  /** What the body does by itself while hands and feet are busy. `frozen`: stays at this second of it. */
  public habit(name: Habit, frozen: number | null = null): void {
    this.p.habit(name);
    this.p.frozen = frozen;
  }

  public left(h: Hold, w = 1): void {
    this.reach('l', h, w);
  }

  public right(h: Hold, w = 1): void {
    this.reach('r', h, w);
  }

  /** Both hands do the same. Given for the left one. */
  public hands([at, fingers, palm]: Hold, w = 1): void {
    this.left([at, fingers, palm], w);
    this.right([[-at[0], at[1], at[2]], [-fingers[0], fingers[1], fingers[2]], [-palm[0], palm[1], palm[2]]], w);
  }

  /** A hand closes round something, see `grip`. */
  public grasp(side: 'l' | 'r', at: Point, along: Point, fingers: Point, w = 1): void {
    this.reach(side, grip(side, at, along, fingers), w);
  }

  private reach(side: 'l' | 'r', [at, fingers, palm]: Hold, w: number): void {
    const r = this.p.reach[side];
    r.at.set(...at);
    r.fingers.set(...fingers);
    r.palm.set(...palm);
    this.want[side] = w;
  }

  /** Where the sole is, how far the toes point down and outwards, and where the knee looks. */
  public foot(side: 'l' | 'r', at: Point, down = 0, out = 0.15, knee: Point = [side === 'l' ? 0.15 : -0.15, 0, 1]): void {
    const f = this.p.foot[side];
    f.at.set(...at);
    f.down = down;
    f.out = out;
    f.knee.set(...knee);
    this.want[side === 'l' ? 'fl' : 'fr'] = 1;
  }

  /** Feet stay on the ground, this far apart and ahead, however low the body goes. */
  public stand(wide = 0.14, ahead = 0, out = 0.2): void {
    const { x, y, z } = this.off;
    this.foot('l', [wide - x, -y, ahead - z], 0, out);
    this.foot('r', [-wide - x, -y, ahead - z], 0, out);
  }

  /** The back bends forward, turns to the left, leans to the left. */
  public bow(ahead: number, left = 0, side = 0): void {
    Object.assign(this.back, { ahead, left, side });
  }

  public look(left: number, up = 0): void {
    Object.assign(this.gaze, { left, up });
  }

  /** The body is somewhere else than where it stood. */
  public body(x: number, y: number, z: number, turn = 0, pitch = 0, roll = 0): void {
    Object.assign(this.off, { x, y, z, turn, pitch, roll });
  }

  /** The gun is not on the back, but there: which way its muzzle points, and its upper side. */
  public gun(at: Point, muzzle: Point, up: Point): void {
    const z = new THREE.Vector3(...muzzle).normalize().negate();
    const x = new THREE.Vector3(...up).cross(z).normalize();
    this.p.laid = { at: new THREE.Vector3(...at), turn: new THREE.Quaternion().setFromRotationMatrix(m0.makeBasis(x, z.clone().cross(x), z)) };
  }

  /** Rocks to and fro on a round bottom, forward is positive. `r`: how round it is, `z`: where it touches the ground when it is still. */
  public rock(angle: number, r: number, z: number): void {
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    this.body(0, r - r * c + z * s, z + r * angle - r * s - z * c, 0, angle);
  }

  public sound(id: string, vol = 0.5, rate = 1): void {
    this.around.sound(id, v0.copy(this.p.root.position).setY(this.p.root.position.y + 1), vol, rate);
  }

  /** A puff of dust at a place on the ground group. */
  public puff(at: Point, size = 0.3): void {
    this.around.puff(this.ground.localToWorld(v0.set(...at)), size);
  }

  /** Pulls a thing that is one metre high from one place to another. */
  public stretch(mesh: THREE.Object3D, from: Point, to: Point): void {
    mesh.position.set(...from);
    v0.set(...to).sub(mesh.position);
    mesh.scale.y = Math.max(0.001, v0.length());
    mesh.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, v0.normalize());
  }

  /** Turns something flat towards whoever looks on. */
  public face(mesh: THREE.Object3D): void {
    mesh.parent!.updateWorldMatrix(true, false);
    mesh.parent!.getWorldQuaternion(q0).invert();
    m0.lookAt(this.around.eye, mesh.getWorldPosition(v0), THREE.Object3D.DEFAULT_UP);
    mesh.quaternion.setFromRotationMatrix(m0).premultiply(q0);
  }

  // ------------------------------------------------------------------ for the owner

  /** Everything is brought along. The body must be in the scene and in its place. */
  public begin(): void {
    const { root } = this.p;
    root.add(this.along);
    this.ground.position.copy(root.position);
    this.ground.rotation.y = root.rotation.y;
    root.parent!.add(this.ground);
    this.around.puff(v0.copy(root.position), 0.7);
    this.around.sound('pop', v0, 0.5, 0.8);
  }

  /** Holds still and stares at something. Without it they carry on as if nothing had happened. */
  public stop(at: THREE.Vector3 | null): void {
    this.stare = at;
  }

  /** Lets go of everything: `startled`, with a jump. */
  public drop(startled = true): void {
    if (this.state !== 'on') return;
    this.state = 'dropped';
    this.since = 0;
    this.startled = startled;
    const scene = this.ground.parent;
    if (!scene) return;
    scene.updateMatrixWorld();
    for (const mesh of this.loose) {
      if (!mesh.visible) continue;
      scene.attach(mesh);
      mesh.geometry.computeBoundingBox();
      const s = mesh.geometry.boundingBox!.getSize(v0);
      const low = Math.min(s.x, s.y, s.z) / 2;
      const n = this.fallen.length + this.t;
      this.fallen.push({
        mesh,
        v: new THREE.Vector3((chance(n) - 0.5) * 2.2, 1.6 + chance(n + 1) * 1.2, (chance(n + 2) - 0.5) * 2.2),
        axis: new THREE.Vector3(chance(n + 3) - 0.5, chance(n + 4) - 0.5, chance(n + 5) - 0.5).normalize(),
        spin: 4 + chance(n + 6) * 6,
        floor: this.around.floor(mesh.position) + low,
        size: mesh.scale.clone(),
        hits: 0,
        still: false
      });
    }
    // A chair stays where it was.
    for (const mesh of [...this.along.children]) if (mesh instanceof THREE.Mesh) this.ground.attach(mesh);
    for (const l of this.lapped) l.to.add(l.mesh.position);
    this.along.visible = false;
    this.release();
  }

  /** Puts everything away, because it is time to go on. */
  public pack(): void {
    if (this.state !== 'on') return;
    this.state = 'packed';
    this.since = 0;
    this.around.puff(v0.copy(this.p.root.position), 0.7);
    this.around.sound('pop', v0, 0.4, 1.1);
    this.release();
  }

  /** The body belongs to itself again. The gun comes last. */
  private release(): void {
    const { p } = this;
    p.frozen = null;
    p.habit(null);
    p.laid = null;
    p.fist(1);
  }

  /** Before the body moves. It stands at `pos`, or would. As long as they are at it they look where they looked at the beginning, whatever `yaw` says. */
  public before(dt: number, pos: THREE.Vector3, yaw: number): void {
    const { p, off, want, back, stare } = this;
    if (this.over) return;
    const on = this.state === 'on';
    this.k = clamp(this.k + (on ? dt / COMES : -dt / GOES));
    const k = ease(this.k);
    yaw += angleDiff(yaw, this.yaw) * (on ? 1 : k);
    if (!on || !stare) want.l = want.r = want.fl = want.fr = 0;
    if (on && !stare) {
      this.t += dt;
      this.step(this.t, dt);
    }
    // Both arms up in the air, and the feet off the ground.
    if (!on && this.startled && p.beat === null) this.hands([[0.42, 1.75 * this.size, 0.1], [0.2, 1, 0], [0, 0, 1]], 1);
    const hop = !on && this.startled ? 0.2 * bump(this.since, 0, 0.34) : 0;
    p.root.position.set(off.x * k, 0, off.z * k).applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw).add(pos);
    p.root.position.y += off.y * k + hop;
    p.root.quaternion.setFromEuler(e0.set(off.pitch * k, yaw + off.turn * k, off.roll * k));
    let { ahead, left: round } = back;
    let { left, up } = this.gaze;
    let side = 0;
    if (!on) left = up = 0;
    else if (stare) {
      // Up from the work, and round to whoever is there. Seen from the body, for it may lie on its belly.
      const lies = Math.abs(off.pitch) > 0.8;
      v0.copy(stare).setY(stare.y + EYES).sub(p.root.position).applyQuaternion(q0.copy(p.root.quaternion).invert());
      v0.y -= lies ? EYES * this.size : this.heights.eye - off.y;
      ahead *= 0.5;
      if (lies) {
        // The head goes back, or the chin down on the chest. What is a turn for the others is here a turn round the way the chest looks.
        const s = v0.y < 0 ? -1 : 1;
        up = clamp(s * Math.atan2(Math.hypot(v0.x, v0.y), v0.z), -0.5, 1.35);
        side = clamp(-Math.atan2(v0.x * s, v0.y * s), -0.9, 0.9);
        left = round = 0;
      } else {
        const to = clamp(Math.atan2(v0.x, v0.z), -2, 2);
        round = to * 0.3;
        left = clamp(to * 0.7, -1.2, 1.2);
        up = clamp(Math.atan2(v0.y, Math.hypot(v0.x, v0.z)) + ahead * 0.25, -0.5, 0.8);
      }
    }
    // How firmly the hands do what they are told.
    const hold = on ? (this.k >= 1 ? 1 : k) : this.startled ? 1 - rise(this.since, FRIGHT.long, FRIGHT.down) : k;
    p.speed = Math.max(p.speed, on && !stare ? this.speed : 0);
    p.crouch = Math.max(p.crouch, this.crouch * k);
    // Whoever has to dance needs their hands for that.
    if (p.beat === null) {
      p.reach.l.w = damp(p.reach.l.w, want.l, 14, dt) * hold;
      p.reach.r.w = damp(p.reach.r.w, want.r, 14, dt) * hold;
    }
    p.foot.l.w = damp(p.foot.l.w, want.fl, 14, dt) * (this.k >= 1 ? 1 : k);
    p.foot.r.w = damp(p.foot.r.w, want.fr, 14, dt) * (this.k >= 1 ? 1 : k);
    p.bow.ahead = damp(p.bow.ahead, ahead * k, 11, dt);
    p.bow.left = damp(p.bow.left, round * k, 11, dt);
    p.bow.side = damp(p.bow.side, back.side * k, 11, dt);
    p.gaze.left = damp(p.gaze.left, left * k, stare ? 16 : 9, dt);
    p.gaze.up = damp(p.gaze.up, up * k, stare ? 16 : 9, dt);
    p.gaze.side = damp(p.gaze.side, side * k, stare ? 16 : 9, dt);
    if (!on && this.k <= 0 && (!this.startled || this.since >= FRIGHT.long + FRIGHT.down)) {
      this.over = true;
      p.root.rotation.set(0, yaw, 0);
      p.bow.ahead = p.bow.left = p.bow.side = p.gaze.left = p.gaze.up = p.gaze.side = 0;
      p.foot.l.w = p.foot.r.w = 0;
      p.stoops = false;
      if (p.beat === null) {
        p.reach.l.w = p.reach.r.w = 0;
        p.stowed = false;
      }
    }
  }

  /** So high above the ground, where the body is while they are at it. `pos`: where it would stand. */
  public above(pos: THREE.Vector3, high: number, out: THREE.Vector3): THREE.Vector3 {
    const { x, z } = this.off;
    const [s, c] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    return out.set(pos.x + x * c + z * s, pos.y + high, pos.z + z * c - x * s);
  }

  /** After the body has moved: what is in the hands goes along. When it is over, this alone looks after what still lies around. */
  public after(dt: number): void {
    this.since += dt;
    const s = this.state === 'on' ? spring(clamp(this.t / 0.45)) : 1;
    if (this.state === 'on') {
      this.ground.scale.setScalar(Math.max(0.001, s));
      for (const [name, g] of this.sockets) {
        if (name === 'l' || name === 'r') this.p.handle(name === 'r', g.matrix);
        else this.p.frame(name, g.matrix);
        g.matrixWorldNeedsUpdate = true;
      }
      this.along.scale.setScalar(1);
      this.along.visible = this.t > 0.12;
      return;
    }
    this.fall(dt);
    const left = this.state === 'packed' ? 1 - this.since / 0.22 : (LIES - this.since) / 0.35;
    if (left < 1) {
      const size = Math.max(0.001, left);
      this.ground.scale.setScalar(size);
      if (this.state === 'packed') this.along.scale.setScalar(size);
      for (const f of this.fallen) f.mesh.scale.copy(f.size).multiplyScalar(size);
      if (left <= 0) this.dispose();
    }
  }

  private fall(dt: number): void {
    if (this.state === 'dropped') for (const l of this.lapped) l.mesh.position.lerp(l.to, 1 - Math.exp(-dt * 12));
    for (const f of this.fallen) {
      if (f.still) continue;
      f.v.y -= 11 * dt;
      f.mesh.position.addScaledVector(f.v, dt);
      f.mesh.quaternion.premultiply(q0.setFromAxisAngle(f.axis, f.spin * dt));
      if (f.mesh.position.y > f.floor) continue;
      f.mesh.position.y = f.floor;
      if (!f.hits++) this.around.sound(f.floor % 0.02 < 0.01 ? 'on-wood' : 'tink', f.mesh.position, 0.4, 0.8 + 0.5 * chance(f.spin));
      if (f.v.y > -1.2) f.still = true;
      f.v.set(f.v.x * 0.45, -f.v.y * 0.32, f.v.z * 0.45);
      f.spin *= 0.4;
    }
  }

  public dispose(): void {
    if (this.gone) return;
    this.gone = true;
    if (this.state === 'on') {
      this.release();
      this.p.stowed = false;
    }
    for (const m of this.all) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    this.ground.removeFromParent();
    this.along.removeFromParent();
    this.paint.dispose();
  }
}
