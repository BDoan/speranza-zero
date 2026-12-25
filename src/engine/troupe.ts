import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lookOf } from '../entities/look';
import { Habit, Person, under } from '../entities/people';
import { cutAhead } from '../entities/wardrobe';
import { EntityLight, entityShading, newEntityLight } from '../world/materials';
import { Prop } from '../world/props';
import { Valley } from '../world/valley';

/** Where the troupe is seen: at work on the road behind the lifter, or in the station when somebody comes home alive. */
export type Where = 'road' | 'station' | null;

const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const SIDE = V(0, 0, 1);
const TURN = Math.PI * 2;

const v0 = V();
const v1 = V();
const q0 = new THREE.Quaternion();
const q1 = new THREE.Quaternion();
const m0 = new THREE.Matrix4();

const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
const ease = (k: number): number => k * k * (3 - 2 * k);
const mix = THREE.MathUtils.lerp;
const damp = (a: number, b: number, k: number, dt: number): number => a + (b - a) * (1 - Math.exp(-k * dt));

// ------------------------------------------------------------------ their things

/** A thing made of coloured shapes, with a light of its own. */
interface Thing {
  mesh: THREE.Mesh;
  light: EntityLight;
}

type Shape = [THREE.BufferGeometry, string, THREE.Matrix4?];

const at = (x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, turn = 0, axis = UP): THREE.Matrix4 =>
  new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(axis, turn), V(sx, sy, sz));

function thing(shapes: Shape[], light = newEntityLight(), rough = 0.75, metal = 0): Thing {
  const parts = shapes.map(([g, color, place]) => {
    const p = g.index ? g.toNonIndexed() : g;
    if (place) p.applyMatrix4(place);
    const c = new THREE.Color(color);
    const n = p.getAttribute('position').count;
    p.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => c.toArray()[i % 3]), 3));
    return p;
  });
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal });
  m.name = 'thing';
  m.onBeforeCompile = (s) => entityShading(s, light);
  m.customProgramCacheKey = () => 'entity-thing';
  const mesh = new THREE.Mesh(mergeGeometries(parts), m);
  mesh.castShadow = mesh.receiveShadow = true;
  return { mesh, light };
}

/** The lifter's lost sandwich, as long as an arm. */
function sandwich(): Thing {
  const long = (r: number, l: number): THREE.BufferGeometry => new THREE.CapsuleGeometry(r, l, 4, 14).rotateZ(Math.PI / 2);
  const slices: Shape[] = [
    [long(0.07, 0.5), '#b9742f', at(0, -0.045, 0, 1, 0.62, 1.05)],
    [long(0.07, 0.5), '#d0893b', at(0, 0.062, 0, 1.01, 0.8, 1.08)],
    [long(0.074, 0.5), '#eb9a90', at(0, -0.01, 0, 1.01, 0.22, 1.12)]
  ];
  for (let i = 0; i < 9; i++) {
    const x = -0.28 + i * 0.07;
    slices.push([new THREE.BoxGeometry(0.1, 0.012, 0.19), '#6fb52c', at(x, 0.02 + (i % 2) * 0.008, 0, 1, 1, 1, i * 1.3)]);
    if (i % 2) slices.push([new THREE.BoxGeometry(0.12, 0.012, 0.12), '#f6c32f', at(x, 0.008, 0, 1, 1, 1.18, 0.78)]);
    else slices.push([new THREE.CylinderGeometry(0.066, 0.066, 0.016, 10), '#d63a22', at(x, 0.034, 0.02)]);
  }
  return thing(slices);
}

/** Round, black, with a fuse that burns: what Grandma juggles with. */
function bomb(light: EntityLight): Thing {
  const b = thing(
    [
      [new THREE.IcosahedronGeometry(0.088, 3), '#23262f'],
      [new THREE.CylinderGeometry(0.034, 0.038, 0.034, 12), '#3a3f4b', at(0, 0.092, 0)],
      [new THREE.TorusGeometry(0.0885, 0.007, 5, 22).rotateX(Math.PI / 2), '#e8702a'],
      [new THREE.CylinderGeometry(0.008, 0.008, 0.06, 6), '#d8c39a', at(0.012, 0.132, 0, 1, 1, 1, -0.45, SIDE)]
    ],
    light,
    0.32
  );
  const spark = new THREE.Mesh(new THREE.IcosahedronGeometry(0.022, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4.2, 1) }));
  spark.name = 'spark';
  spark.position.set(0.026, 0.166, 0);
  b.mesh.add(spark);
  return b;
}

function toaster(light: EntityLight): Thing {
  return thing(
    [
      [new RoundedBoxGeometry(0.4, 0.26, 0.24, 3, 0.05), '#8fd0b5', at(0, 0.15, 0)],
      [new THREE.BoxGeometry(0.3, 0.012, 0.045), '#17181b', at(0, 0.279, 0.045)],
      [new THREE.BoxGeometry(0.3, 0.012, 0.045), '#17181b', at(0, 0.279, -0.045)],
      [new RoundedBoxGeometry(0.42, 0.035, 0.26, 2, 0.015), '#d9dcd8', at(0, 0.035, 0)],
      [new RoundedBoxGeometry(0.03, 0.05, 0.07, 2, 0.01), '#e8702a', at(0.21, 0.2, 0)]
    ],
    light,
    0.35
  );
}

const toast = (light: EntityLight): Thing =>
  thing(
    [
      [new RoundedBoxGeometry(0.24, 0.23, 0.034, 2, 0.015), '#a8642a'],
      [new RoundedBoxGeometry(0.2, 0.19, 0.038, 2, 0.015), '#e6b566']
    ],
    light
  );

// ------------------------------------------------------------------ what they do

/** A day on the road. */
abstract class Act {
  protected t = 0;
  /** What they use for it. */
  public readonly things = new THREE.Group();

  constructor(
    protected valley: Valley,
    protected place: THREE.Vector3,
    protected turn: number,
    protected habit: Habit
  ) {}

  /** Back at work. */
  public begin(p: Person): void {
    this.t = 0;
    p.root.position.copy(this.place);
    p.root.rotation.set(0, this.turn, 0);
    p.speed = p.crouch = p.gaze.left = p.gaze.up = 0;
    p.reach.l.w = p.reach.r.w = 0;
    p.habit(this.habit, true);
    this.valley.lightOn(this.place, p.light);
  }

  public step(p: Person, dt: number, watched: number): void {
    this.t += dt;
    this.work(p, dt, watched);
  }

  protected abstract work(p: Person, dt: number, watched: number): void;

  /** A place seen from their feet, in the world. */
  protected world(p: Person, v: THREE.Vector3): THREE.Vector3 {
    return v.applyAxisAngle(UP, p.root.rotation.y).add(p.root.position);
  }
}

/** Where somebody's bone is, seen from their feet. */
function own(p: Person, bone: string, out: THREE.Vector3): THREE.Vector3 {
  return p.bone(bone, out).sub(p.root.position).applyAxisAngle(UP, -p.root.rotation.y);
}

/** Eats the sandwich the lifter is looking for. When the lifter turns round, there is no sandwich. */
class Snack extends Act {
  private meal = sandwich();
  private seat = new Prop('crate');
  private hide = 0;

  constructor(valley: Valley, place: THREE.Vector3, turn: number) {
    super(valley, place, turn, 'sit');
    this.seat.root.position.copy(place).add(v0.set(0, -0.1, -0.42).applyAxisAngle(UP, turn));
    this.seat.root.rotation.y = turn + 0.06;
    valley.lightOn(place, this.seat.light);
    valley.lightOn(place, this.meal.light);
    this.things.add(this.meal.mesh, this.seat.root);
  }

  public begin(p: Person): void {
    super.begin(p);
    p.fist(0.55);
    this.hide = 0;
  }

  protected work(p: Person, dt: number, watched: number): void {
    this.hide = clamp(this.hide + (watched > 0.45 ? 2.6 : -1.1) * dt);
    const h = ease(this.hide);
    const t = this.t % 5.4;
    // Up, a bite with his eyes just over the bun, down, and a lot of chewing.
    const up = ease(clamp(t / 0.55)) * (1 - ease(clamp((t - 1.35) / 0.6))) * (1 - h);
    const chew = clamp((t - 0.7) * 3) * (1 - clamp((t - 4.6) * 2)) * (1 - h);
    own(p, 'Head', v0);
    const s = this.meal.mesh;
    const lap = v1.set(0, 0.8, 0.13);
    s.position.lerpVectors(lap, v0.add(V(0, -0.105, 0.165)), up);
    s.position.z += Math.sin(up * Math.PI) * 0.07;
    // Behind the back, round the right side.
    const back = V(0, 0.96, -0.66);
    s.position.lerp(back, h).add(V(-0.62 * Math.sin(h * Math.PI), 0.1 * Math.sin(h * Math.PI), 0));
    s.rotation.set(0.25 * up, this.turn + 0.14 * Math.sin(up * Math.PI) + h * 0.2, 0.05 * (1 - up) + h * 0.16);
    const hold = (right: boolean): void => {
      const r = right ? p.reach.r : p.reach.l;
      const o = right ? -1 : 1;
      r.at.copy(s.position).add(v0.set(o * 0.17, -0.055, 0));
      r.fingers.set(-o * 0.5, 0.2, 0.84);
      r.palm.set(-o * 0.25, 0.95, -0.2);
      r.w = 1;
    };
    hold(false);
    hold(true);
    if (h > 0) {
      const r = p.reach.r;
      r.at.x += 0.1 * h;
      r.fingers.lerp(v0.set(0.75, -0.3, -0.2), h);
      r.palm.lerp(v0.set(0.1, 0.2, -1), h);
      // The other hand says hello, as if nothing was the matter.
      const l = p.reach.l;
      const wave = Math.sin(this.t * 9) * 0.32;
      l.at.lerp(v0.set(0.44 + wave * 0.12, 1.36, -0.05), h);
      l.fingers.lerp(v0.set(wave, 1, 0.05), h);
      l.palm.lerp(v0.set(0, 0.05, 1), h);
    }
    p.gaze.up = 0.08 * up + 0.05 * Math.sin(this.t * 7.4) * chew + 0.62 * h;
    p.gaze.left = 0.5 * h + 0.06 * Math.sin(this.t * 0.9) * (1 - h);
    this.world(p, s.position);
  }
}

/** Carries a crate from one side of the road to the other, and back again. Nobody has told him where to put it. */
class Porter extends Act {
  private crate = new Prop('crate');
  private way: number;
  /** He turns in half a circle at both ends. */
  private static readonly BEND = 0.75;
  private static readonly PACE = 0.72;

  constructor(
    valley: Valley,
    place: THREE.Vector3,
    /** How far it is, in metres along the road. */
    private far: number
  ) {
    super(valley, place, Math.PI / 2, 'carry');
    this.things.add(this.crate.root);
    this.way = far * 0.4;
  }

  protected work(p: Person, dt: number): void {
    const { BEND, PACE } = Porter;
    const { far } = this;
    const bow = Math.PI * BEND;
    this.way = (this.way + dt * PACE) % (2 * (far + bow));
    // There, round the bend, back, and round the other one.
    const back = this.way >= far + bow;
    const s = back ? this.way - far - bow : this.way;
    const a = Math.max(0, s - far) / BEND;
    const o = back ? -1 : 1;
    const x = o * (Math.min(s, far) - far / 2 + BEND * Math.sin(a));
    const at = p.root.position.set(this.place.x + far / 2 + x, 0, this.place.z + o * BEND * Math.cos(a));
    at.y = this.valley.solids.height(at.x, at.z);
    p.root.rotation.y = o * (Math.PI / 2) + a;
    this.valley.lightOn(at, p.light);
    this.valley.lightOn(at, this.crate.light);
    own(p, 'spine_03', v0);
    const c = this.crate.root;
    const swing = Math.sin(this.t * Math.PI * 2) * 0.03;
    c.position.set(swing, v0.y - 0.42, v0.z + 0.56);
    for (const [r, side] of [[p.reach.l, 1], [p.reach.r, -1]] as const) {
      r.at.copy(c.position).add(v1.set(side * 0.42, 0.02, -0.12));
      r.fingers.set(0, 0.05, 1);
      r.palm.set(0, 1, 0);
      r.w = 1;
    }
    this.world(p, c.position);
    c.rotation.set(-0.12, p.root.rotation.y, swing, 'YXZ');
  }
}

/** Has her stage at last, and dances on it. Now and then she shows the world to the audience. */
class Dancer extends Act {
  protected work(p: Person): void {
    const t = this.t % 11;
    const show = ease(clamp((t - 7) / 0.35)) * (1 - ease(clamp((t - 9.4) / 0.5)));
    for (const [r, o] of [[p.reach.l, 1], [p.reach.r, -1]] as const) {
      r.w = show;
      own(p, o > 0 ? 'upperarm_l' : 'upperarm_r', r.at).add(v0.set(o * 0.42, 0.26 + 0.03 * Math.sin(this.t * 10), 0.14));
      r.fingers.set(o * 0.8, 0.6, 0.1);
      r.palm.set(-o * 0.3, 0.5, 0.8);
    }
    p.gaze.up = 0.22 * show;
  }
}

/** Three bombs in the air, and a hand has never more than one of them. */
class Juggler extends Act {
  private bombs: Thing[];
  /** Seconds between two throws of the same hand, and how long a bomb rests in it. */
  private static readonly ROUND = 0.84;
  private static readonly REST = 0.4;

  constructor(valley: Valley, place: THREE.Vector3, turn: number) {
    super(valley, place, turn, 'idle');
    const light = newEntityLight();
    valley.lightOn(place, light);
    this.bombs = [0, 1, 2].map(() => bomb(light));
    this.things.add(...this.bombs.map((b) => b.mesh));
  }

  public begin(p: Person): void {
    super.begin(p);
    p.fist(0.35);
  }

  /** Where a hand is: throws near the middle, catches further out. */
  private hand(o: number, s: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const free = Juggler.ROUND - Juggler.REST;
    const held = s > free;
    const k = held ? (s - free) / Juggler.REST : s / free;
    const x = held ? mix(0.34, 0.13, ease(k)) : mix(0.13, 0.34, ease(k));
    return out.set(o * x, y - (held ? Math.sin(k * Math.PI) * 0.12 : Math.sin(k * Math.PI) * -0.02), z);
  }

  protected work(p: Person, dt: number): void {
    const { ROUND, REST } = Juggler;
    own(p, 'upperarm_l', v0);
    const y = v0.y - 0.3;
    const z = 0.36;
    const right = this.t % ROUND;
    const left = (this.t + ROUND / 2) % ROUND;
    for (const [r, o, s] of [[p.reach.l, 1, left], [p.reach.r, -1, right]] as const) {
      this.hand(o, s, y, z, r.at);
      r.fingers.set(-o * 0.25, 0.1, 1);
      r.palm.set(-o * 0.1, 1, 0);
      r.w = 1;
    }
    const fly = ROUND * 1.5 - REST;
    this.bombs.forEach((b, i) => {
      const t = (this.t + i * ROUND) % (ROUND * 3);
      const half = ROUND * 1.5;
      const o = t < half ? -1 : 1;
      const s = t % half;
      const m = b.mesh;
      if (s < fly) {
        const k = s / fly;
        m.position.set(o * mix(0.13, -0.34, k), y + 0.09 + 4 * ((9.81 * fly * fly) / 8) * k * (1 - k), z);
      } else {
        this.hand(-o, ROUND - REST + s - fly, y, z, m.position);
        m.position.y += 0.09;
      }
      this.world(p, m.position);
      m.rotation.set(this.t * 3 + i, this.t * 1.3, i);
      const spark = m.children[0];
      spark.scale.setScalar(0.7 + Math.random() * 0.9);
    });
    p.crouch = damp(p.crouch, 0.1 + 0.06 * Math.sin((this.t / ROUND) * TURN * 2), 12, dt);
    p.gaze.up = 0.26 + 0.05 * Math.sin((this.t / ROUND) * TURN * 2);
    p.gaze.left = 0.1 * Math.sin((this.t / ROUND) * TURN);
  }
}

/** Repairs a toaster that is not broken. As soon as Kit has come close enough, it fires. */
class Fixer extends Act {
  /** Seconds from one time Kit kneels down to the next. */
  private static readonly ROUND = 5.2;
  private toast: Thing[];
  private box: THREE.Vector3;

  constructor(valley: Valley, place: THREE.Vector3, turn: number) {
    super(valley, place, turn, 'kneel');
    const light = newEntityLight();
    valley.lightOn(place, light);
    this.box = v0.set(0.02, 0.02, 0.62).applyAxisAngle(UP, turn).add(place).clone();
    const t = toaster(light);
    const stand = thing([[new RoundedBoxGeometry(0.56, 0.22, 0.42, 2, 0.02), '#8a5a32', at(0, 0.11, 0)], [new RoundedBoxGeometry(0.58, 0.05, 0.1, 2, 0.01), '#5a3a24', at(0, 0.12, 0.18)]], light);
    this.toast = [toast(light), toast(light)];
    stand.mesh.position.copy(this.box);
    t.mesh.position.copy(this.box).setY(this.box.y + 0.22);
    stand.mesh.rotation.y = t.mesh.rotation.y = turn + 0.35;
    this.things.add(t.mesh, stand.mesh, ...this.toast.map((x) => x.mesh));
  }

  protected work(p: Person, dt: number): void {
    const t = this.t % Fixer.ROUND;
    // Out they shoot, one a little later than the other.
    let high = 0;
    this.toast.forEach((x, i) => {
      const s = clamp((t - 2.9 - i * 0.11) / 1.05);
      const y = 4 * (1.32 - i * 0.2) * s * (1 - s);
      high = Math.max(high, y);
      x.mesh.position.set(0, 0.22 + 0.2 + y, i ? -0.045 : 0.045).applyAxisAngle(UP, this.turn + 0.35).add(this.box);
      x.mesh.rotation.set(s * TURN * (i ? 2 : 1), this.turn + 0.35, 0, 'YXZ');
    });
    p.gaze.up = damp(p.gaze.up, high > 0.2 ? 0.95 : 0, 9, dt);
  }
}

// ------------------------------------------------------------------ home alive

/** Beats of the song from one throw to the next, how high, and how often the lifter turns over on the way. */
const THROWS: [number, number, number][] = [
  [2, 0.75, 0],
  [2, 0.75, 0],
  [4, 1.95, 1]
];
/** Seconds of a beat (100 a minute), and how long the hands are on the lifter. */
const BEAT = 0.6;
const HOLD = 0.42;
/** How high the hands reach, and where over the floor of the station that is. */
const REACH = 1.78;
const MIDDLE = V(-0.1, 0, 66.6);

/** Where they stand round the lifter, which way they look, how far it is to him, and how high they jump after a throw. */
const RING: Record<string, [number, number, number, number, number]> = {
  Arvid: [0.06, 0.42, Math.PI, 0.34, 0.03],
  Grandma: [0.68, 0.36, Math.PI + 0.2, 0.32, 0.17],
  Henk: [-0.58, 0.4, Math.PI - 0.15, 0.34, 0.05],
  Lupe: [1.18, -0.02, -Math.PI / 2, 0.36, 0.08],
  Kit: [-1.18, 0, Math.PI / 2, 0.36, 0.08]
};

/** They throw the lifter into the air, again and again. */
class Toss {
  private n = 0;
  private t = 0;
  private time = 0;
  private fast = 0;
  /** How high the lifter lies over the floor, and how deep the hands go down with him. */
  private y = REACH;
  private dip = 0;
  /** 0..1 on the way through the air. */
  private air = 0;
  private body = new THREE.Quaternion();

  public begin(): void {
    this.n = 0;
    this.t = 0.2;
    this.fast = 3;
  }

  /** `spin`: how far the player has turned him with a finger. */
  public step(dt: number, floor: number, folk: Map<string, Person>, rider: Person, spin: number): void {
    this.t += dt;
    let [beats, rise, over] = THROWS[this.n % THROWS.length];
    if (this.t > beats * BEAT) {
      this.t -= beats * BEAT;
      this.fast = (4 * rise) / (beats * BEAT - HOLD);
      this.n++;
      [beats, rise, over] = THROWS[this.n % THROWS.length];
    }
    const fly = beats * BEAT - HOLD;
    const off = (4 * rise) / fly;
    if (this.t < HOLD) {
      // Caught, down, and up again without a jolt.
      const s = this.t / HOLD;
      this.y = REACH - (s * s * s - 2 * s * s + s) * this.fast * HOLD + (s * s * s - s * s) * off * HOLD;
      this.air = 0;
    } else {
      const s = (this.t - HOLD) / fly;
      this.air = s;
      this.y = REACH + 4 * rise * s * (1 - s);
    }
    this.dip = clamp((REACH - this.y) / 0.45);
    const flying = Math.sin(this.air * Math.PI);

    // The lifter: on his back, his face a little towards us.
    const wobble = (this.n % 2 ? 1 : -1) * 0.13 * flying;
    this.body.setFromAxisAngle(SIDE, wobble + ease(this.air) * TURN * over);
    this.body.multiply(q0.setFromAxisAngle(UP, spin));
    this.body.multiply(q0.setFromAxisAngle(V(1, 0, 0), -0.32));
    this.body.multiply(q0.setFromAxisAngle(UP, -Math.PI / 2)).multiply(q1.setFromAxisAngle(V(1, 0, 0), -Math.PI / 2));
    const r = rider.root;
    r.quaternion.copy(this.body);
    v0.set(0, 0.93, 0).applyQuaternion(this.body);
    r.position.copy(MIDDLE).add(v1.set(0, floor + this.y + 0.17, 0)).sub(v0);
    // Whee!
    this.time += dt;
    for (const [hand, o] of [[rider.reach.l, 1], [rider.reach.r, -1]] as const) {
      const paddle = this.time * 7 + o * 1.4;
      hand.at.set(o * (0.42 + 0.1 * Math.sin(paddle)), 1.62 + 0.14 * Math.cos(paddle), 0.42 + 0.1 * Math.sin(paddle * 0.7));
      hand.fingers.set(o * 0.25, 0.75, 0.6);
      hand.palm.set(-o * 0.6, -0.3, 0.7);
      hand.w = 0.85;
    }
    rider.gaze.up = 0.15;
    rider.gaze.left = 0.3 * Math.sin(this.time * 2.3);

    for (const [name, [x, z, turn, far, jump]] of Object.entries(RING)) {
      const p = folk.get(name);
      if (!p) continue;
      const hop = this.air > 0 && this.t - HOLD < 0.32 ? Math.sin(((this.t - HOLD) / 0.32) * Math.PI) * jump : 0;
      p.root.position.set(MIDDLE.x + x, floor + hop, MIDDLE.z + z);
      p.root.rotation.set(0, turn, 0);
      p.crouch = damp(p.crouch, this.dip * 0.42, 24, dt);
      // Hands on him, and up again while he flies.
      const high = this.air > 0 ? REACH + 0.02 - 0.1 * flying : this.y;
      for (const [hand, o] of [[p.reach.l, 1], [p.reach.r, -1]] as const) {
        hand.at.set(o * 0.19, high - hop - 0.02, far);
        hand.fingers.set(0, 0.45 + 0.3 * flying, 0.85);
        hand.palm.set(0, 0.9, -0.4 * flying);
        hand.w = damp(hand.w, 1, 12, dt);
      }
      p.gaze.up = damp(p.gaze.up, clamp(Math.atan2(this.y - 1.55, 0.5) * 0.75, 0.1, 0.95), 10, dt);
    }
  }
}

// ------------------------------------------------------------------ all of them

/** Milliseconds of every picture that may go into dressing the next of them. */
const DRESSING = 4;

/**
 * A circus that missed the last lift and has lived round the station of Cresta ever since. While the player gets ready,
 * they go about their day on the road; whoever comes home alive is thrown into the air by all of them.
 */
export class Troupe {
  private folk = new Map<string, Person>();
  private acts = new Map<string, Act>();
  private next: Person | null = null;
  private toss = new Toss();
  private where: Where = null;
  /** Dressed, and waiting for a moment when nobody sees them come. */
  private ready = new Map<string, Person>();
  private things = new THREE.Group();
  private turn = 0;
  private sight = new THREE.Frustum();
  private ball = new THREE.Sphere(V(), 1.6);

  constructor(
    private valley: Valley,
    private group: THREE.Group,
    private floor: number,
    /** Where the lifter stands. */
    private you: THREE.Vector3
  ) {
    const on = (x: number, z: number, y = 0): THREE.Vector3 => V(x, valley.solids.height(x, z) + y, z);
    const acts: [string, Act][] = [
      ['Henk', new Snack(valley, on(-0.68, 52.2), 0.12)],
      ['Lupe', new Dancer(valley, on(-2.35, 46.84, 0.92), 0.2, 'dance')],
      ['Grandma', new Juggler(valley, on(-3.75, 51.4), 0.42)],
      ['Arvid', new Porter(valley, on(-8.5, 44.1), 11.5)],
      ['Kit', new Fixer(valley, on(1.0, 49.6), -0.5)]
    ];
    for (const [name, act] of acts) {
      this.acts.set(name, act);
      this.things.add(act.things);
      act.things.visible = false;
    }
    this.things.visible = false;
    group.add(this.things);
  }

  /** Dresses the next of them, a little in every picture. Says whether everybody is ready. */
  public dress(ms = DRESSING): boolean {
    const name = [...this.acts.keys()].find((n) => !this.folk.has(n) && !this.ready.has(n));
    if (!name) return true;
    if (!this.next) {
      const look = lookOf(name);
      if (cutAhead(under(look), ms)) this.next = new Person(look, false, true);
    } else if (this.next.fit()) {
      const p = this.next;
      this.next = null;
      this.ready.set(name, p);
      if (!this.where) this.come();
    }
    return false;
  }

  /** Those who are dressed join the others: when the camera goes somewhere else, or as long as it is far away. */
  private come(): void {
    for (const [name, p] of this.ready) {
      p.root.visible = false;
      this.group.add(p.root);
      this.folk.set(name, p);
      this.place(name, p);
    }
    this.ready.clear();
  }

  /** Everybody, whatever it takes. Only when nobody is looking. */
  public hurry(): void {
    while (!this.dress(1000));
    this.come();
  }

  private place(name: string, p: Person): void {
    if (this.where === 'road') this.acts.get(name)!.begin(p);
    else if (this.where === 'station') {
      const [x, z, turn] = RING[name];
      p.root.position.set(MIDDLE.x + x, this.floor, MIDDLE.z + z);
      p.root.rotation.set(0, turn, 0);
      p.speed = p.gaze.left = 0;
      p.habit('idle', true);
      p.fist(0.12);
    }
  }

  /** Everybody at work. Who can't be seen goes on without moving a finger. */
  private day(dt: number, camera: THREE.PerspectiveCamera, spin: number): void {
    this.sight.setFromProjectionMatrix(m0.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let i = 0;
    for (const [name, p] of this.folk) {
      const act = this.acts.get(name)!;
      act.things.visible = true;
      const at = p.root.position;
      // How much the lifter looks their way.
      v0.copy(at).sub(this.you).setY(0).normalize();
      act.step(p, dt, Math.sin(spin) * v0.x + Math.cos(spin) * v0.z);
      this.ball.center.copy(at).setY(at.y + 1);
      if (!this.sight.intersectsSphere(this.ball)) continue;
      // From far away nobody sees more than every second movement.
      const far = at.distanceTo(camera.position) > 9;
      p.detail(far ? 1 : 0);
      if (!far) p.update(dt);
      else if ((this.turn + i++) % 2) p.update(dt * 2);
    }
  }

  /**
   * `where`: what the camera sees of them. `spin`: how far the player has turned the lifter, who stands on the road or, in
   * the station, flies through the air.
   */
  public update(dt: number, where: Where, camera: THREE.PerspectiveCamera, spin: number, rider: Person): void {
    if (where !== this.where) {
      this.where = where;
      this.come();
      if (where === 'station') this.toss.begin();
      for (const [name, p] of this.folk) this.place(name, p);
    } else if (this.ready.size && camera.position.distanceTo(this.you) > 30) this.come();
    this.things.visible = where === 'road';
    this.turn++;
    if (where === 'road') this.day(dt, camera, spin);
    for (const [, p] of this.folk) p.root.visible = !!where;
    if (where !== 'station') return;
    this.toss.step(dt, this.floor, this.folk, rider, spin);
    for (const [, p] of this.folk) {
      this.valley.lightAt(p.root.position, p.light.uAmb.value).multiplyScalar(2.2);
      p.detail(0);
      p.update(dt);
    }
  }
}
