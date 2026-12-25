import * as THREE from 'three';
import { talks } from '../ai/chatter';
import { Foe, rnd } from '../ai/foe';
import { isGiant, Warden } from '../ai/wardens';
import { bonk, dizzy, slipped } from '../fx/gadgets';
import { Antic, bounce, Thrown, Touch } from './antic';
import type { Gadgets } from './gadgets';
import type { Target } from './targets';
import { personOf } from './trick';

/** A peel: so many lie about at the most; one slips from this near, in metres, and from this speed on. */
const PEEL = { most: 8, r: 0.62, speed: 0.9 };
/** The player has to step right on it, keeps his feet as long as he creeps, and does not slip on his own peel right after he has thrown it. */
const CAREFUL = { r: 0.42, speed: 1.9, own: 1.2 };
/** Seconds until somebody is up again: the feet fly up, the head comes down, they lie there, they get up. */
const FALL = { bump: 0.42, lies: 1.3, up: 2.4 };
/** Machines whirl about instead. The giants find their feet soon. */
const WHIRL = { long: 1.7, giant: 0.9, turn: 13 };
/** What the floor does to a head: a share of all it can take, and no more than this. */
const HURTS = { share: 0.1, least: 14, most: 42 };

interface Peel {
  who: Target;
  p: THREE.Vector3;
  turn: THREE.Quaternion;
  age: number;
  /** Somebody has stepped on it: it shoots off. */
  v: THREE.Vector3 | null;
  left: number;
}

interface Victim {
  foe: Foe;
  by: Target;
  age: number;
  long: number;
  way: THREE.Vector3;
  round: number;
  bumped: boolean;
  risen: boolean;
  /** It was a peel: they will have something to say about it. */
  peel: boolean;
}

const UP = new THREE.Vector3(0, 1, 0);
const way = new THREE.Vector3();
const c = new THREE.Vector3();
const q = new THREE.Quaternion();

/** Top Banana: lies there and waits. Friend and foe go flying, but only a foe gets hurt. */
export class Banana implements Antic {
  private peels: Peel[] = [];
  private victims: Victim[] = [];
  private clock = 0;

  constructor(private g: Gadgets) {}

  public touch(x: Thrown, hit: Touch): boolean {
    bounce(x, hit.n, 0.22, 0.4);
    if (!hit.floor) return false;
    // It stays where it falls, so that one can aim with it.
    this.lay(x.who, x.p, Math.atan2(x.v.x, x.v.z));
    return true;
  }

  /** From now on it lies here. */
  private lay(who: Target, at: THREE.Vector3, yaw: number): void {
    const { solids, sound } = this.g.arena;
    if (this.peels.length >= PEEL.most) this.peels.shift();
    const p = at.clone().setY(solids.height(at.x, at.z, at.y));
    sound.play('splat', p, 0.7, rnd(0.9, 1.15));
    this.peels.push({ who, p, turn: new THREE.Quaternion().setFromAxisAngle(UP, yaw), age: 0, v: null, left: 0.6 });
  }

  public update(dt: number): void {
    const { cast, arena } = this.g;
    this.clock += dt;
    for (let i = this.peels.length - 1; i >= 0; i--) {
      const x = this.peels[i];
      x.age += dt;
      if (x.v) {
        x.left -= dt;
        x.v.y -= 9 * dt;
        x.p.addScaledVector(x.v, dt);
        x.turn.premultiply(q.setFromAxisAngle(UP, 14 * dt));
        if (x.left <= 0) {
          this.peels.splice(i, 1);
          continue;
        }
      } else {
        const t = arena.targets.find((o) => this.steps(o, x));
        if (t) this.slip(t, x);
      }
      cast.add('banana', x.p, x.turn, x.v ? Math.min(1, x.left * 3) : 1);
    }
    for (let i = this.victims.length - 1; i >= 0; i--) if (this.tumble(this.victims[i], dt)) this.victims.splice(i, 1);
  }

  /** Has somebody just put their foot on it? */
  private steps(t: Target, x: Peel): boolean {
    const dx = t.pos.x - x.p.x;
    const dz = t.pos.z - x.p.z;
    const foe = t instanceof Foe ? t : null;
    const r = foe ? PEEL.r + Math.max(0, foe.spec.radius - 0.4) : CAREFUL.r;
    if (dx * dx + dz * dz > r * r || Math.abs(t.pos.y - x.p.y) > 0.5) return false;
    const speed = Math.hypot(t.vel.x, t.vel.z);
    if (foe) return speed > PEEL.speed && !this.victims.some((v) => v.foe === foe);
    const me = this.g.me;
    return speed > CAREFUL.speed && !me.crouched && !me.rolling && (x.who !== me || x.age > CAREFUL.own);
  }

  private slip(t: Target, x: Peel): void {
    const { arena } = this.g;
    const { fx, sound } = arena;
    way.copy(t.vel).setY(0).normalize();
    slipped(fx, x.p, way);
    sound.play('slip', t === this.g.me ? null : x.p, t === this.g.me ? 0.55 : 1, t instanceof Warden ? 0.7 : rnd(0.92, 1.12));
    // The peel goes the other way.
    x.v = way.clone().multiplyScalar(-rnd(5, 8)).setY(rnd(3, 5));
    arena.noise(x.p, 16, t, 'thing');
    if (!(t instanceof Foe)) {
      this.g.me.slip(way);
      this.g.arsenal.once('slipped', 'Crouch to get past a banana peel');
      return;
    }
    this.trip(t, x.who, way, true);
  }

  /** The feet of somebody fly up, or it whirls about. */
  public trip(foe: Foe, by: Target, along: THREE.Vector3, peel = false): void {
    if (!foe.alive || this.victims.some((v) => v.foe === foe)) return;
    const person = personOf(foe);
    const long = person ? FALL.up : isGiant(foe) ? WHIRL.giant : WHIRL.long;
    foe.daze(long);
    foe.toss(along, 5, 4);
    if (person) person.act_('knockback', 0.8, true, 0.08);
    this.victims.push({ foe, by, age: 0, long, way: along.clone(), round: Math.random() < 0.5 ? -1 : 1, bumped: false, risen: false, peel });
  }

  /** One step of a fall. True when it is over. */
  private tumble(v: Victim, dt: number): boolean {
    const { foe } = v;
    const { fx } = this.g.arena;
    const person = personOf(foe);
    const root = foe instanceof Warden ? foe.machine.root : null;
    v.age += dt;
    if (!foe.alive) {
      // They are on their back already, and stay there.
      if (person && !v.risen) person.act_('knockback', 0.3, true, Math.min(0.9, v.age));
      if (root) root.rotation.z = 0;
      return true;
    }
    if (v.age < v.long) foe.stunned = Math.max(foe.stunned, 0.12);
    if (root) {
      const k = Math.max(0, 1 - v.age / v.long);
      foe.yaw += v.round * WHIRL.turn * k * dt;
      root.rotation.z = 0.32 * Math.sin(v.age * 11) * k;
    }
    if (!v.bumped && v.age >= FALL.bump) this.bump(v);
    if (person && v.age > FALL.bump && v.age < FALL.lies + 0.5) dizzy(fx, person.head(c).setY(c.y + 0.24), this.clock);
    else if (root && foe.alive) dizzy(fx, c.copy(foe.pos).setY(foe.pos.y + 0.2 + foe.spec.tall * 1.1), this.clock, 0.24 + foe.reach * 0.3);
    if (person && !v.risen && v.age >= FALL.lies) {
      v.risen = true;
      person.act_('getup', FALL.up - FALL.lies + 0.1);
    }
    if (v.age < v.long) return false;
    if (root) root.rotation.z = 0;
    return true;
  }

  /** The head meets the floor. */
  private bump(v: Victim): void {
    const { foe, by } = v;
    const { fx, sound } = this.g.arena;
    v.bumped = true;
    const giant = isGiant(foe);
    if (giant) {
      fx.slam(foe.pos, 3);
      sound.play('slam', foe.pos, 0.9);
      fx.shake += 0.3;
    } else {
      const person = personOf(foe);
      bonk(fx, person ? person.head(c) : foe.center(c), '#ffe14a');
      fx.dust(foe.pos, 0.9, 6);
      sound.play('bonk', foe.pos, 1, rnd(0.8, 1));
      if (v.peel && talks(foe)) this.g.arena.say(foe, 'slip');
    }
    if (by.team === foe.team || (by === this.g.me && foe.team === 'neutral')) return;
    this.g.hurt(by, foe, Math.min(HURTS.most, Math.max(HURTS.least, foe.maxHp * HURTS.share)), v.way);
  }

  public clear(): void {
    this.peels.length = 0;
    for (const { foe } of this.victims) if (foe instanceof Warden) foe.machine.root.rotation.z = 0;
    this.victims.length = 0;
  }
}
