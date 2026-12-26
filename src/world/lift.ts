import * as THREE from 'three';
import { Arena } from '../ai/arena';
import { Loop } from '../audio/sound';
import { Prop } from './props';
import { BLOCKS_EYES, Surface } from './solids';
import { StationData } from './valley';

export type LiftState = 'away' | 'coming' | 'open' | 'closing' | 'leaving' | 'gone';

/** Seconds from the lever to the open doors. */
export const LIFT_WAIT = 19;
/** Seconds the cabin stays. */
export const LIFT_STAY = 42;
/** Seconds the doors take to close once somebody is in. */
export const LIFT_SHUT = 3.5;
/** Seconds of riding up before the raid is won. */
export const LIFT_RIDE = 6.5;
/** Metres from the floor of the cabin up to the rope. */
export const ROPE = 4.69;
/** The floor of a cabin that has come to rest is this much higher than the platform; what is under it (0.10) stays clear of the concrete. */
export const SILL = 0.13;

const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();

/** What brings the player into the valley, or home. */
export interface Ride {
  /** The player and the view hang on it. */
  readonly car: THREE.Object3D;
  /** Seconds since it has set off, and how many the way home takes. */
  readonly time: number;
  readonly long: number;
  /** Which way one looks back over the valley. */
  readonly back: number;
  /** Metres over its station, if it climbs. */
  readonly climbed: number | null;
}

/** Where a ride starts: the middle of the station, and the place where it stands. */
export type Station = Pick<Lift, 'center' | 'dock'>;

/** One cableway: a station, its cabin, and the rope up the mountain. */
export class Lift implements Ride {
  public readonly car = new THREE.Group();
  public readonly lever = new THREE.Vector3();
  public readonly dock = new THREE.Vector3();
  public readonly center = new THREE.Vector3();
  public readonly beacon = new THREE.Vector3();
  public state: LiftState = 'away';
  /** Seconds in this state. */
  public time = 0;
  /** Seconds from the last call to the open door. */
  public wait = LIFT_WAIT;
  /** Metres from the dock along the rope. */
  public s = 62;
  /** Seconds until this lift can be called again. */
  public rest = 0;
  public passenger = false;
  /** It has brought the player. It does not come back. */
  public arrived = false;
  /** The power is off. */
  public dead = false;
  /** 0 shut, 1 open. */
  public doors = 0;
  private prop = new Prop('cabin');
  private pts: THREE.Vector3[] = [];
  private cum: number[] = [];
  private zero = 0;
  private boxes: number[] = [];
  private glass: number[] = [];
  private door = -1;
  private boards = -1;
  private speed = 0;
  private hum: Loop | null = null;
  private blink = 0;
  private sirens = 0;
  private sway = Math.random() * 6;
  private lightWait = 0;
  private swing = 0;

  constructor(
    public readonly data: StationData,
    path: [number, number, number][],
    private arena: Arena
  ) {
    this.lever.set(...data.lever);
    this.dock.set(...data.dock);
    this.center.set(...data.center);
    this.beacon.set(...data.beacon);
    path.forEach((p, i) => {
      const v = new THREE.Vector3(...p);
      this.pts.push(v);
      this.cum.push(i ? this.cum[i - 1] + v.distanceTo(this.pts[i - 1]) : 0);
    });
    // Where the dock is on the rope.
    let best = Infinity;
    for (let u = 0; u < 24; u += 0.1) {
      const d = Math.hypot(this.along(u, v0).x - this.dock.x, v0.z - this.dock.z);
      if (d < best) {
        best = d;
        this.zero = u;
      }
    }
    this.car.add(this.prop.root);
    this.car.rotation.order = 'YXZ';
    arena.scene.add(this.car);
    this.walls();
    this.move(0);
  }

  public get name(): string {
    return this.data.sign;
  }

  public get long(): number {
    return LIFT_RIDE;
  }

  /** Out through the doors. */
  public get back(): number {
    return this.car.rotation.y + Math.PI;
  }

  public get climbed(): number {
    return this.car.position.y - this.dock.y;
  }

  private along(u: number, out: THREE.Vector3): THREE.Vector3 {
    const c = this.cum;
    let i = 1;
    while (i < c.length - 1 && c[i] < u) i++;
    const k = (u - c[i - 1]) / Math.max(0.001, c[i] - c[i - 1]);
    return out.lerpVectors(this.pts[i - 1], this.pts[i], k);
  }

  /** The cabin's walls are only there while it stands in the station. */
  private walls(): void {
    const S = this.arena.solids;
    this.along(this.zero + 3, v1).sub(this.along(this.zero - 3, v2));
    const yaw = Math.atan2(-v1.x, -v1.z);
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const put = (lx: number, ly: number, lz: number, hx: number, hy: number, hz: number, kind = Surface.Metal): number =>
      S.addBox(this.dock.x + lx * cos + lz * sin, this.dock.y + SILL + ly, this.dock.z - lx * sin + lz * cos, hx, hy, hz, yaw, kind, 0);
    for (const x of [-1, 1]) {
      this.boxes.push(put(x * 1.22, 0.53, 0, 0.07, 0.53, 1.5));
      this.boxes.push(put(x * 0.93, 0.53, 1.47, 0.33, 0.53, 0.07));
      for (const z of [-1, 1]) this.boxes.push(put(x * 1.16, 1.4, z * 1.4, 0.09, 0.9, 0.09));
    }
    this.boxes.push(put(0, 0.53, -1.47, 1.25, 0.53, 0.07));
    this.boxes.push(put(0, 2.32, 0, 1.25, 0.14, 1.5));
    // The camera stays in the cabin with the player.
    for (const x of [-1, 1]) this.glass.push(put(x * 1.24, 1.7, 0, 0.09, 0.7, 1.5));
    this.glass.push(put(0, 1.7, -1.5, 1.25, 0.7, 0.09));
    this.door = put(0, 1.0, 1.52, 0.6, 1.0, 0.05);
    this.boards = S.addFloor([this.dock.x, this.dock.z, 1.28, 1.54, yaw, this.dock.y + SILL, this.dock.y + SILL]);
    S.setFloor(this.boards, false);
  }

  private solid(on: boolean): void {
    for (const b of this.boxes) this.arena.solids.setBox(b, on ? 3 : 0);
    for (const b of this.glass) this.arena.solids.setBox(b, on ? BLOCKS_EYES : 0);
    this.arena.solids.setBox(this.door, on && this.doors < 0.5 ? 3 : 0);
    this.arena.solids.setFloor(this.boards, on);
  }

  /** Is this place inside the cabin? */
  public inside(p: THREE.Vector3): boolean {
    if (Math.abs(p.y - this.dock.y) > 1) return false;
    v0.copy(p);
    this.car.updateMatrixWorld();
    this.car.worldToLocal(v0);
    return Math.abs(v0.x) < 1.08 && v0.z > -1.4 && v0.z < 1.28;
  }

  /** Seconds until the doors open. */
  public eta(): number {
    return this.state === 'coming' ? Math.max(0, LIFT_WAIT - this.time) : 0;
  }

  public canCall(): boolean {
    return !this.dead && this.state === 'away' && this.rest <= 0;
  }

  /** `share`: how much of the usual wait it takes. */
  public call(share = 1): void {
    if (this.state !== 'away') return;
    this.go('coming');
    this.wait = LIFT_WAIT * share;
    this.time = LIFT_WAIT - this.wait;
    this.sirens = share < 0.7 ? 1 : 2;
    this.blink = 0;
    this.arena.sound.play('lever', this.lever, 1);
  }

  private go(s: LiftState): void {
    this.state = s;
    this.time = 0;
  }

  /** Starts the raid: the cabin is already on its way down, with the player in it. */
  public arrive(seconds: number): void {
    this.go('coming');
    this.time = LIFT_WAIT - seconds;
    this.passenger = this.arrived = true;
    this.s = this.place(seconds);
    this.move(0);
  }

  /** Metres to go when the doors open in `r` seconds: steady, then a soft stop. */
  private place(r: number): number {
    const v = 8.5;
    const soft = 4;
    const left = Math.max(0, r - 0.9);
    return left < soft ? (v / soft) * 0.5 * left * left : v * (left - soft) + (v * soft) / 2;
  }

  public leave(passenger: boolean): void {
    this.passenger = passenger;
    this.go('leaving');
    this.speed = 0;
    this.solid(false);
    this.arena.sound.play('bell', this.dock, 0.8);
  }

  public update(dt: number): void {
    const A = this.arena;
    this.time += dt;
    if (this.rest > 0) this.rest -= dt;
    const S = A.sound;
    let run = 0;
    if (this.state === 'coming') {
      const r = LIFT_WAIT - this.time;
      const before = this.s;
      this.s = this.place(r);
      this.speed = dt > 0 ? (before - this.s) / dt : 0;
      run = Math.min(1, Math.abs(this.speed) / 6);
      if (this.sirens > 0 && this.time > (this.sirens === 2 ? 0.7 : 7.2) && !this.passenger) {
        this.sirens--;
        S.play('siren', this.beacon, 1);
      }
      if (before > 0.02 && this.s <= 0.02) {
        this.s = 0;
        S.play('dock', this.dock, 1);
        this.swing = 1;
        A.fx.shake += this.passenger ? 0.45 : Math.max(0, 0.4 - A.player.pos.distanceTo(this.dock) * 0.02);
        if (!this.passenger) this.solid(true);
      }
      if (r <= 0) {
        this.go('open');
        this.solid(true);
        S.play('doors', this.dock, 0.9);
        S.play('bell', this.dock, 0.7);
      }
    } else if (this.state === 'open') {
      this.doors = Math.min(1, this.doors + dt * 1.15);
      if (this.doors > 0.5) A.solids.setBox(this.door, 0);
    } else if (this.state === 'closing') {
      if (this.time > LIFT_SHUT - 1) {
        this.doors = Math.max(0, this.doors - dt * 1.15);
        A.solids.setBox(this.door, 3);
      }
    } else if (this.state === 'leaving') {
      this.doors = Math.max(0, this.doors - dt * 1.6);
      this.speed = Math.min(9, this.speed + dt * 2.6);
      this.s += this.speed * dt;
      run = Math.min(1, this.speed / 6);
      if (!this.passenger && this.s > 62) {
        this.go('away');
        this.rest = 14;
        this.s = 62;
      }
    }
    if (run > 0.05) {
      this.hum = this.hum ?? S.loop('winch');
      this.hum.set(this.passenger ? null : this.car.position, this.passenger ? 0.2 : 0.55 * run, 0.7 + run * 0.5);
    } else if (this.hum) {
      this.hum.stop();
      this.hum = null;
    }
    // The orange lamp on the roof turns while the lift is on its way or waits.
    if (!this.arrived && this.state !== 'away' && this.state !== 'gone') {
      this.blink -= dt;
      if (this.blink <= 0) {
        this.blink = 0.62;
        A.fx.glow(this.beacon, 2.6, '#ff8a2a', 2.4, 0.3);
        A.fx.star(this.beacon, 1.5, '#ffb060', 0.24);
      }
    }
    this.move(dt);
  }

  private move(dt: number): void {
    const u = this.zero + this.s;
    this.along(u, v0);
    this.along(u + 2.5, v1).sub(this.along(u - 2.5, v2));
    this.sway += dt;
    this.swing *= Math.exp(-1.1 * dt);
    // Near the platform it hangs almost still, or a corner would dip into the concrete.
    const w = Math.min(1, this.s / 12) * 0.012 + this.swing * 0.006;
    this.car.position.set(v0.x, v0.y - ROPE, v0.z);
    this.car.rotation.set(Math.sin(this.sway * 1.5) * w, Math.atan2(-v1.x, -v1.z), Math.sin(this.sway * 1.1 + 1) * w * 1.4);
    // Hangs from the rope, so it swings round that point.
    v2.set(0, ROPE, 0).applyEuler(this.car.rotation);
    this.car.position.add(v2.set(-v2.x, ROPE - v2.y, -v2.z));
    const d0 = this.prop.parts.get('door0')!;
    const d1 = this.prop.parts.get('door1')!;
    const o = this.doors * this.doors * (3 - 2 * this.doors);
    d0.position.x = -0.57 * o;
    d1.position.x = 0.57 * o;
    this.lightWait -= dt;
    if (this.lightWait <= 0) {
      this.lightWait = 0.2;
      // Out on the rope the cabin hangs in the open; in the station it stands under a roof with lamps.
      if (this.s > 8) this.prop.light.uAmb.value.setRGB(1, 1, 1);
      else this.arena.light(this.dock, this.prop.light);
    }
  }

  public dispose(): void {
    this.hum?.stop();
    this.prop.dispose();
    this.car.removeFromParent();
  }
}
