import * as THREE from 'three';
import { DOGS } from '../config/dogs';
import { paint, thing, thingPaint } from '../entities/things';
import { Doing, Dog } from '../entities/dog';
import { angleDiff } from '../entities/people';
import { newEntityLight } from '../world/materials';
import { BLOCKS_FEET, Solids } from '../world/solids';

/** It sets off when its human is this far away, and has arrived this close to them. */
const LEASH = { go: 2.3, there: 1.25 };
/** One step of the way its human went is kept every so many metres. */
const CRUMB = 0.4;
/** Seconds with no way forward, after which it takes a short cut nobody sees. */
const LOST = 3;
const BALL = { r: 0.055, throw: 7.5, up: 3.4, gravity: 9.8, bounce: 0.55 };

const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

/** What it does while its human stands about: for how long, and how often. */
const PASTIMES: [Doing, number, number, number][] = [
  ['sit', 4, 9, 5],
  ['scratch', 1.8, 3, 1.3],
  ['lie', 7, 14, 2.4],
  ['bow', 1.6, 2.4, 1],
  ['shake', 1.1, 1.3, 0.8],
  ['roll', 2.6, 4, 0.7],
  ['stand', 1.5, 3, 1]
];
/** Seconds of standing about until it falls asleep. */
const SLEEPY = 45;

export type Trick = 'sit' | 'lie' | 'roll' | 'beg' | 'speak';

/** Its human: where they are, where their face is, and which way they look. */
export interface Human {
  at: THREE.Vector3;
  head: THREE.Vector3;
  turn: number;
}

/** What goes on in the head of the dog at home: it follows, waits, plays, sleeps, and wants to be petted. */
export class Hound {
  public readonly at = new THREE.Vector3();
  public turn = 0;
  /** A squeaky ball, and the light it lies in. */
  public readonly light = newEntityLight();
  public readonly ball = thing([paint(new THREE.IcosahedronGeometry(BALL.r, 3), '#d9412b', [0.45, 0]), paint(new THREE.TorusGeometry(BALL.r * 0.99, 0.006, 5, 24), '#f4e7c4', [0.5, 0])], thingPaint(this.light));
  private fly = new THREE.Vector3();
  private toy: 'lies' | 'flies' | 'mouth' = 'lies';
  /** The way its human went. */
  private trail: THREE.Vector3[] = [];
  private going = false;
  private stuck = 0;
  /** What it does now, and for how many more seconds. */
  private busy = 0;
  private idle = 0;
  /** Told to stay, or being petted: it does not run after anybody. */
  private stays = 0;
  private yapWait = 0;
  private tiltTo = 0;
  private barks: number[] = [];

  constructor(
    public readonly dog: Dog,
    private solids: Solids,
    /** It is heard. */
    private sound: (id: string, at: THREE.Vector3, vol: number, rate: number) => void
  ) {
    dog.keg = dog.breed === 'bernard';
  }

  /** Puts it somewhere. */
  public place(at: THREE.Vector3, turn: number): void {
    this.at.copy(at);
    this.solids.push(this.at, 0.2, 0.7);
    this.turn = turn;
    this.trail.length = 0;
    this.going = false;
    this.stuck = this.stays = this.busy = this.idle = 0;
    this.dog.speed = 0;
    this.dog.doing = 'stand';
  }

  /** The ball lies here. */
  public lay(at: THREE.Vector3): void {
    this.ball.position.copy(at).y += BALL.r;
    this.toy = 'lies';
  }

  /** Its human comes home: it goes wild. */
  public greet(): void {
    this.dog.joy = 1;
    this.stays = 0;
    if (DOGS[this.dog.breed].howls && Math.random() < 0.6) this.howl();
    else this.speak(2 + Math.floor(Math.random() * 2));
  }

  public speak(times = 1): void {
    this.barks.push(...this.dog.bark(times));
  }

  private howl(): void {
    this.dog.joy = 0.6;
    this.sound('howl', this.at, 0.7, 1);
    this.do('sit', 3.4);
    this.tiltTo = 0;
  }

  private do(what: Doing, seconds: number): void {
    this.dog.doing = what;
    this.busy = seconds;
  }

  /** Does what it is told. More or less. */
  public trick(what: Trick): void {
    this.going = false;
    this.stays = 6;
    this.idle = 0;
    this.dog.joy = Math.min(1, this.dog.joy + 0.3);
    if (what === 'speak') {
      this.do('sit', 4);
      if (DOGS[this.dog.breed].howls) this.howl();
      else this.speak(2);
    } else this.do(what, what === 'lie' ? 6 : 4);
  }

  /** Does not run after anybody for now. */
  public wait(): void {
    this.stays = Math.max(this.stays, 0.3);
  }

  /** A hand on its head, for so many seconds. */
  public pet(seconds: number): void {
    this.going = false;
    this.stays = seconds;
    this.idle = 0;
    this.dog.joy = 1;
    this.do(Math.random() < 0.3 ? 'lie' : 'sit', seconds);
    this.sound(Math.random() < 0.5 ? 'whimper' : 'pant', this.at, 0.6, this.dog.breed === 'bernard' ? 0.8 : 1.1);
  }

  /** May somebody pick up the ball? */
  public get playful(): boolean {
    return this.toy === 'lies';
  }

  /** Off it flies. `turn`: which way, 0 = south. */
  public fetch(from: THREE.Vector3, turn: number): void {
    this.toy = 'flies';
    this.ball.position.copy(from);
    this.fly.set(Math.sin(turn) * BALL.throw, BALL.up, Math.cos(turn) * BALL.throw);
    this.stays = this.busy = this.idle = 0;
    this.dog.doing = 'stand';
    this.dog.joy = 1;
    this.sound('squeaky', from, 0.8, 1);
    if (Math.random() < 0.6) this.speak(1);
  }

  private roll(dt: number): void {
    const b = this.ball.position;
    if (this.toy === 'mouth') {
      this.dog.mouth(b);
      return;
    }
    if (this.toy !== 'flies') return;
    const { solids, fly } = this;
    const speed = fly.length();
    if (speed > 0.05) {
      v0.copy(fly).divideScalar(speed);
      const h = solids.ray(b.x, b.y, b.z, v0.x, v0.y, v0.z, speed * dt + BALL.r, BLOCKS_FEET, false);
      if (h) {
        const into = fly.x * h.nx + fly.y * h.ny + fly.z * h.nz;
        if (into < 0) fly.addScaledVector(v0.set(h.nx, h.ny, h.nz), -into * (1 + BALL.bounce));
        if (into < -1) this.sound('squeaky', b, Math.min(0.5, -into / 14), 1.3);
      }
    }
    b.addScaledVector(fly, dt);
    fly.y -= BALL.gravity * dt;
    const { minX, maxX, minZ, maxZ } = solids.limit;
    // Nobody throws a ball off the mountain. There is a net. Trust us.
    if (b.x < minX + 0.2 || b.x > maxX - 0.2) fly.x *= -0.5;
    if (b.z < minZ + 0.2 || b.z > maxZ - 0.2) fly.z *= -0.5;
    b.x = THREE.MathUtils.clamp(b.x, minX + 0.2, maxX - 0.2);
    b.z = THREE.MathUtils.clamp(b.z, minZ + 0.2, maxZ - 0.2);
    const floor = solids.height(b.x, b.z, b.y) + BALL.r;
    if (b.y < floor) {
      b.y = floor;
      if (fly.y < -1.2) this.sound('squeaky', b, Math.min(0.4, -fly.y / 14), 1.35);
      fly.y = fly.y < -0.7 ? -fly.y * BALL.bounce : 0;
      fly.x *= Math.exp(-1.6 * dt);
      fly.z *= Math.exp(-1.6 * dt);
    }
    this.ball.rotation.x += fly.z * dt * 8;
    this.ball.rotation.z -= fly.x * dt * 8;
  }

  /** Can it walk straight there? */
  private open(to: THREE.Vector3): boolean {
    const { at } = this;
    if (Math.abs(to.y - at.y) > 0.35) return false;
    v0.subVectors(to, at).setY(0);
    const far = v0.length();
    if (far < 0.3) return true;
    v0.divideScalar(far);
    return !this.solids.ray(at.x, at.y + 0.4, at.z, v0.x, 0, v0.z, far, BLOCKS_FEET, false);
  }

  /** One step closer. Says whether it is there. */
  private run(dt: number, to: THREE.Vector3, close: number, quick: number): boolean {
    const { at, dog } = this;
    let next = to;
    if (!this.open(to)) {
      // The way its human took, as far along as it can see.
      const { trail } = this;
      let i = trail.length - 1;
      while (i > 0 && !this.open(trail[i])) i--;
      // Up and down the stairs one step after the other.
      if (trail.length) next = trail[Math.max(i, this.nearest())];
    }
    v1.subVectors(next, at).setY(0);
    const far = Math.hypot(to.x - at.x, to.z - at.z);
    if (far < close && Math.abs(to.y - at.y) < 0.5) {
      dog.speed += (0 - dog.speed) * (1 - Math.exp(-10 * dt));
      return true;
    }
    const want = Math.min(quick, 0.9 + far * 1.25);
    dog.speed += (want - dog.speed) * (1 - Math.exp(-5 * dt));
    const off = angleDiff(this.turn, Math.atan2(v1.x, v1.z));
    this.turn += off * (1 - Math.exp(-9 * dt));
    v0.copy(at);
    // In a tight bend it slows down.
    const go = dog.speed * Math.max(0.25, Math.cos(off)) * dt;
    at.x += Math.sin(this.turn) * go;
    at.z += Math.cos(this.turn) * go;
    this.solids.push(at, 0.2, 0.7);
    at.y = this.solids.height(at.x, at.z, at.y);
    this.stuck = Math.hypot(at.x - v0.x, at.z - v0.z) < go * 0.3 ? this.stuck + dt : Math.max(0, this.stuck - dt * 2);
    return false;
  }

  private nearest(): number {
    let best = 0;
    let least = Infinity;
    this.trail.forEach((p, i) => {
      const d = p.distanceToSquared(this.at);
      if (d <= least) [best, least] = [i, d];
    });
    return Math.min(this.trail.length - 1, best + 1);
  }

  public update(dt: number, you: Human): void {
    const { dog, at, trail } = this;
    const last = trail[trail.length - 1];
    if (!last || last.distanceTo(you.at) > CRUMB) trail.push(you.at.clone());
    if (trail.length > 160) trail.shift();
    this.roll(dt);
    this.barks = this.barks.map((t) => t - dt);
    for (; this.barks[0] <= 0; this.barks.shift()) {
      const { bark, pitch } = DOGS[dog.breed];
      this.sound(bark, at, 0.75, pitch * rnd(0.96, 1.04));
    }
    const far = Math.hypot(you.at.x - at.x, you.at.z - at.z);
    const apart = far > LEASH.go || Math.abs(you.at.y - at.y) > 0.6;
    this.stays -= dt;
    this.busy -= dt;
    this.yapWait -= dt;
    const { quick } = DOGS[dog.breed];
    dog.joy += ((this.toy === 'lies' ? 0.35 : 0.9) - dog.joy) * (1 - Math.exp(-0.25 * dt));
    dog.gaze = you.head;

    if (this.toy === 'flies') {
      dog.doing = 'stand';
      dog.gaze = this.ball.position;
      const b = this.ball.position;
      v0.set(b.x, this.solids.height(b.x, b.z, b.y), b.z);
      if (this.run(dt, v0.clone(), 0.32, quick) && b.y - at.y < 0.6) {
        this.toy = 'mouth';
        this.sound('squeaky', at, 0.7, 1.15);
      }
      if (this.stuck > LOST) this.toy = 'mouth';
    } else if (this.toy === 'mouth') {
      dog.doing = 'stand';
      // Right in front of the feet.
      const p = v0.set(you.at.x + Math.sin(you.turn) * 0.8, you.at.y, you.at.z + Math.cos(you.turn) * 0.8).clone();
      if (!this.solids.free(p.x, p.z, 0.2, p.y, 0.7)) p.copy(you.at);
      if (this.run(dt, p, 0.75, quick * 0.85)) {
        this.toy = 'lies';
        dog.mouth(v0);
        this.ball.position.set(v0.x, this.solids.height(v0.x, v0.z, at.y + 0.3) + BALL.r, v0.z);
        this.sound('squeaky', at, 0.4, 0.9);
        this.stays = 2.5;
        this.do('sit', 6);
      }
    } else if (this.stays <= 0 && (apart || this.going)) {
      dog.doing = 'stand';
      this.busy = this.idle = 0;
      this.going = !this.run(dt, you.at, LEASH.there, quick);
    } else {
      this.going = false;
      dog.speed += (0 - dog.speed) * (1 - Math.exp(-8 * dt));
      this.rest(dt, you);
    }
    if (this.stuck > LOST && trail.length > 4) {
      at.copy(trail[trail.length - 4]);
      this.stuck = 0;
    }
    if (dog.speed < 0.06) dog.speed = 0;
    dog.tilt += (this.tiltTo - dog.tilt) * (1 - Math.exp(-6 * dt));
    dog.root.position.copy(at);
    dog.root.rotation.y = this.turn;
    dog.update(dt);
  }

  /** Nothing to do. */
  private rest(dt: number, you: Human): void {
    const { dog } = this;
    this.idle += dt;
    const { doing } = dog;
    if (doing === 'sleep') {
      dog.gaze = null;
      this.tiltTo = 0;
      if (this.yapWait <= 0) {
        this.yapWait = 4.5;
        this.sound('snore', this.at, 0.3, 1.25);
      }
      return;
    }
    // Sitting down it looks at its human, or at the food.
    if (doing === 'stand' || (doing === 'sit' && this.idle < 3)) this.turn += angleDiff(this.turn, Math.atan2(you.head.x - this.at.x, you.head.z - this.at.z)) * (1 - Math.exp(-3 * dt));
    if (this.busy > 0) return;
    if (this.idle > SLEEPY) {
      this.do('sleep', 1e9);
      return;
    }
    let sum = PASTIMES.reduce((a, p) => a + p[3], 0) * Math.random();
    const next = this.idle < 1.5 ? PASTIMES[0] : (PASTIMES.find((p) => (sum -= p[3]) <= 0) ?? PASTIMES[0]);
    this.do(next[0], rnd(next[1], next[2]));
    this.tiltTo = next[0] === 'sit' && Math.random() < 0.6 ? (Math.random() < 0.5 ? 0.4 : -0.4) : 0;
    if (next[0] === 'bow' && this.yapWait <= 0) {
      this.yapWait = 20;
      this.speak(1);
    }
    if (next[0] === 'shake') this.sound('on-clothes', this.at, 0.4, 1.2);
    else if (next[0] === 'sit' && Math.random() < 0.3) this.sound('pant', this.at, 0.35, 1.3);
  }

  public dispose(): void {
    this.dog.dispose();
    this.ball.removeFromParent();
    this.ball.geometry.dispose();
  }
}
