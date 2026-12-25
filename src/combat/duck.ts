import * as THREE from 'three';
import { rnd, turnTo } from '../ai/foe';
import { T } from '../config/tuning';
import { bubbles, quacked } from '../fx/gadgets';
import { Feet } from '../world/fall';
import { Antic, bounce, Threat, Thrown, Touch } from './antic';
import type { Gadgets } from './gadgets';
import { enemies, Target } from './targets';

/** The duck: seconds from its first bounce until it bursts, metres, damage. After `rights` seconds it knows again where up is. */
const DUCK = { fuse: 1.15, rights: 0.25, r: 3.2, damage: 55 };
/**
 * The ducklings: how many, how fast they run, how near they have to get, metres and damage. After so many seconds they
 * burst wherever they are. When nobody is there to run after, they walk behind whoever has thrown them.
 */
const DUCKLING = { n: 5, speed: 5.4, near: 0.6, r: 2.2, damage: 38, chase: 4.5, walk: 9, sees: 16 };
/** Those of rivals are slower, so that one can run away from them, and there are five of them. */
const THEIRS = { speed: 3.5, share: 0.36 };
/** So near a bullet has to pass. */
const POPS = { duck: 0.3, duckling: 0.24 };

interface Duckling {
  who: Target;
  p: THREE.Vector3;
  v: THREE.Vector3;
  feet: Feet;
  yaw: number;
  /** Seconds it still runs, and seconds it still walks along. */
  left: number;
  bored: number;
  step: number;
  goal: Target | null;
  look: number;
  /** Who walks before it when they go in a row. */
  before: Duckling | null;
}

const UP = new THREE.Vector3(0, 1, 0);
const AHEAD = new THREE.Vector3(0, 0, 1);
const c = new THREE.Vector3();
const at = new THREE.Vector3();
const turn = new THREE.Quaternion();
const tilt = new THREE.Quaternion();
const line = new THREE.Line3();

/** Duck and Cover: hops about, bursts, and leaves five children who take it personally. */
export class Duck implements Antic {
  private brood: Duckling[] = [];

  constructor(private g: Gadgets) {}

  public touch(x: Thrown, hit: Touch): boolean {
    const { arena } = this.g;
    const hard = bounce(x, hit.n, 0.58, 0.72);
    // From a head it drops right in front of the feet.
    if (hit.on) x.v.multiplyScalar(0.2).setY(1.8);
    x.spin *= -0.6;
    if (hard > 1.2) {
      arena.sound.play('squeak', x.p, Math.min(1, 0.3 + hard * 0.09), rnd(0.9, 1.25));
      // What was that?
      arena.noise(x.p, 20, x.who, 'thing');
    } else if (hit.floor) x.spin = 0;
    return false;
  }

  public fly(x: Thrown, dt: number): boolean {
    if (x.met > DUCK.rights) {
      // Whatever it has been through, it comes up the right way round, and looks at whoever this is about.
      const to = this.nearest(x.who, x.p) ?? x.who;
      x.spin *= Math.exp(-10 * dt);
      turn.setFromAxisAngle(UP, Math.atan2(to.pos.x - x.p.x, to.pos.z - x.p.z));
      x.turn.slerp(turn, 1 - Math.exp(-11 * dt));
    }
    if (x.met < DUCK.fuse && x.t < 4) return false;
    this.burst(x.p, x.who);
    return true;
  }

  private burst(p: THREE.Vector3, who: Target): void {
    const { arena } = this.g;
    arena.blast(p, DUCK.r, DUCK.damage * this.weight(who), who, 6, false, true);
    quacked(arena.fx, p, 1);
    arena.sound.play('pop', p, 0.8, rnd(1, 1.1));
    arena.sound.play('quack', p, 1, rnd(0.95, 1.05));
    this.hatch(p, who, DUCKLING.n);
  }

  /** So many children of hers, wherever they come from. */
  public hatch(p: THREE.Vector3, who: Target, n: number): void {
    let before: Duckling | null = null;
    const first = rnd(0, 6.283);
    for (let i = 0; i < n; i++) {
      const a = first + (i / n) * 6.283 + rnd(-0.3, 0.3);
      const feet = new Feet();
      feet.toss(rnd(4.5, 7));
      const d: Duckling = { who, p: p.clone(), v: new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(rnd(2, 3.4)), feet, yaw: a, left: DUCKLING.chase + rnd(0, 0.7), bored: DUCKLING.walk, step: Math.random(), goal: null, look: 0, before };
      this.brood.push(d);
      before = d;
    }
  }

  private weight(who: Target): number {
    return who === this.g.me ? T.damage.v : T.foeDamage.v;
  }

  public update(dt: number): void {
    const { arena, cast } = this.g;
    for (let i = this.brood.length - 1; i >= 0; i--) {
      const d = this.brood[i];
      if (this.run(d, dt)) {
        this.brood.splice(i, 1);
        continue;
      }
      // It hops along, and leans from one foot to the other.
      const s = Math.sin(d.step * Math.PI);
      at.copy(d.p).setY(d.p.y + (d.feet.falling ? 0 : 0.13 * Math.abs(s)));
      turn.setFromAxisAngle(UP, d.yaw).multiply(tilt.setFromAxisAngle(AHEAD, 0.2 * Math.cos(d.step * Math.PI)));
      cast.add('duckling', at, turn, 1.9);
      if (Math.random() < dt * 0.9 && d.p.distanceToSquared(arena.player.pos) < 900) arena.sound.play('peep', d.p, 0.7, rnd(0.85, 1.3));
    }
  }

  /** One step. True when it is gone. */
  private run(d: Duckling, dt: number): boolean {
    const { arena } = this.g;
    const { solids } = arena;
    if ((d.look -= dt) <= 0 || (d.goal && !d.goal.alive)) {
      d.look = rnd(0.25, 0.4);
      d.goal = this.nearest(d.who, d.p, d.goal);
    }
    if (!d.feet.falling) {
      const { goal } = d;
      let speed = 0;
      if (goal) {
        d.left -= dt;
        c.subVectors(goal.pos, d.p).setY(0);
        speed = d.who === this.g.me ? DUCKLING.speed : THEIRS.speed;
        if (d.left <= 0 || (c.length() < DUCKLING.near + goal.reach * 0.3 && Math.abs(goal.pos.y - d.p.y) < 1.4)) return this.pop(d, true);
      } else {
        // Nobody there. Then they go for a walk with the one they know.
        d.bored -= dt;
        if (d.bored <= 0 || !d.who.alive) return this.pop(d, false);
        const first = !d.before || !this.brood.includes(d.before);
        const lead = first ? d.who.pos : d.before!.p;
        c.subVectors(lead, d.p).setY(0);
        const gap = c.length() - (first ? 1.5 : 0.42);
        speed = Math.max(0, Math.min(7.5, gap * 4));
      }
      if (c.lengthSq() > 1e-4) {
        c.normalize();
        if (speed > 0.2) d.yaw = turnTo(d.yaw, Math.atan2(c.x, c.z), 14 * dt);
      }
      const k = 1 - Math.exp(-9 * dt);
      d.v.x += (c.x * speed - d.v.x) * k;
      d.v.z += (c.z * speed - d.v.z) * k;
    }
    d.p.x += d.v.x * dt;
    d.p.z += d.v.z * dt;
    d.step += (0.6 + 2.1 * Math.hypot(d.v.x, d.v.z)) * dt;
    solids.push(d.p, 0.12, 0.25);
    d.feet.step(d.p, solids.height(d.p.x, d.p.z, d.p.y), dt, 20);
    return false;
  }

  /** Whom something of `who` goes after from here. `goal`: whom it is after already. */
  private nearest(who: Target, p: THREE.Vector3, goal: Target | null = null): Target | null {
    const { targets, solids } = this.g.arena;
    let best: Target | null = null;
    let near = DUCKLING.sees;
    for (const t of targets) {
      if (!t.alive || !enemies(who.team, t.team) || t.pos.y - p.y > 1.8) continue;
      // Whoever it is after already does not get rid of it so easily.
      const far = t.pos.distanceTo(p) - (t === goal ? 3 : 0);
      if (far > near) continue;
      t.center(c);
      if (t !== goal && !solids.clear(p.x, p.y + 0.3, p.z, c.x, c.y, c.z)) continue;
      near = far;
      best = t;
    }
    return best;
  }

  /** `hard`: with a bang. Otherwise it was only a bubble all along. */
  private pop(d: Duckling, hard: boolean): true {
    const { arena } = this.g;
    c.copy(d.p).setY(d.p.y + 0.15);
    if (hard) {
      arena.blast(c, DUCKLING.r, DUCKLING.damage * this.weight(d.who) * (d.who === this.g.me ? 1 : THEIRS.share), d.who, 5, false, true);
      quacked(arena.fx, c, 0.4);
      arena.sound.play('pop', c, 0.5, rnd(1.3, 1.5));
      arena.sound.play('squeak', d.p, 0.8, rnd(1.4, 1.8));
    } else {
      bubbles(arena.fx, c, 7, 0.2);
      arena.sound.play('peep', d.p, 0.8, 0.7);
    }
    return true;
  }

  public threats(): Threat[] {
    const { me, air } = this.g;
    const all: Threat[] = [];
    for (const x of air) if (x.kind === 'duck' && x.who !== me) all.push({ p: x.p, r: DUCK.r, left: x.met < 0 ? 2 : DUCK.fuse - x.met, from: x.who });
    for (const d of this.brood) if (d.goal === me) all.push({ p: d.p, r: DUCKLING.r, left: d.left, from: d.who });
    return all;
  }

  /** Bullets set them off, and then they are the player's. */
  public shot(from: THREE.Vector3, to: THREE.Vector3): void {
    const { me, air } = this.g;
    line.set(from, to);
    const met = (p: THREE.Vector3, r: number): boolean => line.closestPointToPoint(p, true, c).distanceToSquared(p) < r * r;
    for (const x of air) {
      if (x.kind !== 'duck' || !met(x.p, POPS.duck)) continue;
      x.who = me;
      x.t = 9;
    }
    for (let i = this.brood.length - 1; i >= 0; i--) {
      const d = this.brood[i];
      if (!met(at.copy(d.p).setY(d.p.y + 0.12), POPS.duckling)) continue;
      d.who = me;
      this.brood.splice(i, 1);
      this.pop(d, true);
    }
  }

  public clear(): void {
    this.brood.length = 0;
  }
}
