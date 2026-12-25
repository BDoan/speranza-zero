import * as THREE from 'three';
import { Foe, rnd } from '../ai/foe';
import { T } from '../config/tuning';
import type { Machine } from '../entities/robots';
import { farewell, glint, Many, popped, ribbon } from '../fx/household';
import { newEntityLight } from '../world/materials';
import type { Arsenal } from './arsenal';
import { GUNS } from './ballistics';
import { Damage, enemies, firstTarget, Target } from './targets';
import { Grip, personOf, Trick } from './trick';

/** A bolt hardly falls. Whoever fires it aims a little higher for that. */
const FALL = 3;
/** Metres a second of a rival's bolt: slow enough to step aside. */
const SLOW = 45;
/** How much harder a bolt hits somebody who has no idea that the player is there. */
const SURPRISE = 2.5;
/** Larger than in the hand, or nobody would see them: on their way, open, and above somebody who leaves. */
const SIZE = { flies: 1.5, open: 2.6, lifts: 6.5 };
/** From the middle of a bolt to its point, and its whole length, in metres. */
const POINT = 0.131;
const LONG = 0.268;
/** A bolt comes back to the player from this near. */
const NEAR = 2.4;
/** What sticks higher than this floats down. */
const ARM = 1.9;
/** So many metres up nobody is seen any more. */
const SKY = 46;
/** Under a ceiling: the smallest umbrella that still carries somebody, and seconds until they are gone from there. */
const INDOORS = { size: 3.6, stays: 11 };
/** The player's bolts that may lie about. */
const MOST = 24;
/** The paper is printed already: these only make each of them a little different. */
const PAPER = ['#ffffff', '#ffe2e2', '#e2f2ff', '#eaffe0', '#fff4d0'];
const SOOT = '#5c5560';

type State = 'flies' | 'sticks' | 'floats' | 'stands' | 'comes';

interface Bolt {
  from: Target;
  state: State;
  /** Seconds in this state. */
  t: number;
  /** Where its point is. */
  at: THREE.Vector3;
  v: THREE.Vector3;
  turn: THREE.Quaternion;
  grip: Grip | null;
  damage: number;
  /** 0..1: how far the umbrella is open. */
  open: number;
  color: THREE.Color;
  phase: number;
  near: boolean;
}

/** Somebody on the way up. */
interface Ride {
  foe: Foe;
  t: number;
  /** Where it ends, in metres above the sea; and whether that is a ceiling. */
  end: number;
  roof: boolean;
  size: number;
  color: THREE.Color;
  phase: number;
}

const X = new THREE.Vector3(1, 0, 0);
const AHEAD = new THREE.Vector3(0, 0, -1);
/** Point down. */
const UPRIGHT = new THREE.Quaternion().setFromAxisAngle(X, -Math.PI / 2);
const step = new THREE.Vector3();
const n = new THREE.Vector3();
const c = new THREE.Vector3();
const to = new THREE.Vector3();
const e = new THREE.Euler();
const q = new THREE.Quaternion();
const m4 = new THREE.Matrix4();
const share = (x: number): number => Math.min(1, Math.max(0, x));
/** A little too far first, then back. */
const spring = (x: number): number => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;

/**
 * Hush: a crossbow made of a coat hanger that throws cocktail umbrellas. They make no sound, hit those hardest who
 * suspect nothing, and can be picked up again. Whoever is beaten by one leaves by air.
 */
export class Hush implements Trick {
  private bolts: Bolt[] = [];
  private rides: Ride[] = [];
  private light = newEntityLight();
  private lightWait = 0;
  private closed: Many | null = null;
  private opened: Many | null = null;

  constructor(private A: Arsenal) {}

  public fire(dir: THREE.Vector3, eye: THREE.Vector3, muzzle: THREE.Vector3): void {
    const st = this.A.me.stats;
    this.A.meant(dir, eye, st.velocity, 130, to);
    this.add(this.A.me, muzzle, to, dir, st.velocity, st.fleshDamage * T.damage.v, PAPER[Math.floor(Math.random() * PAPER.length)]);
    const mine = this.bolts.filter((b) => b.from === this.A.me);
    if (mine.length > MOST) this.bolts.splice(this.bolts.indexOf(mine[0]), 1);
  }

  public rival(who: Target, muzzle: THREE.Vector3, at: THREE.Vector3, dir: THREE.Vector3): void {
    // `at` is where the target will be; `dir` has the rival's mistakes in it.
    to.copy(muzzle).addScaledVector(dir, at.distanceTo(muzzle));
    this.add(who, muzzle, to, dir, SLOW, GUNS.hush.foe.hit * T.foeDamage.v, SOOT);
  }

  private add(from: Target, muzzle: THREE.Vector3, goal: THREE.Vector3, dir: THREE.Vector3, speed: number, damage: number, color: string): void {
    const { scene, sound } = this.A.arena;
    if (!this.closed) {
      this.closed = new Many(scene, this.A.loose('hush', 'shot', this.light), 40);
      const open = this.A.loose('hush', 'open', this.light);
      // Daylight falls through the paper: whoever is carried off is mostly seen from below.
      open?.paint.setValues({ emissive: '#ffffff', emissiveMap: open.paint.map, emissiveIntensity: 0.3 });
      this.opened = new Many(scene, open, 48, true);
    }
    const at = this.A.begin(from, muzzle, new THREE.Vector3());
    const far = goal.distanceTo(at);
    const v = far > 1.2 ? goal.clone().sub(at).divideScalar(far) : dir.clone();
    v.multiplyScalar(speed);
    v.y += (0.5 * FALL * far) / speed;
    this.bolts.push({ from, state: 'flies', t: 0, at, v, turn: new THREE.Quaternion(), grip: null, damage, open: 0, color: new THREE.Color(color), phase: rnd(0, 6.28), near: from === this.A.me });
    if (from !== this.A.me) sound.play('gun-hush', at, 0.5, 0.9);
  }

  // ------------------------------------------------------------------ a bolt

  private go(b: Bolt, s: State): void {
    b.state = s;
    b.t = 0;
  }

  /** True when it is gone. */
  private fly(b: Bolt, dt: number): boolean {
    const A = this.A.arena;
    b.v.y -= FALL * dt;
    const d = b.v.length() * dt;
    step.copy(b.v).normalize();
    b.turn.setFromUnitVectors(AHEAD, step);
    const wall = A.solids.ray(b.at.x, b.at.y, b.at.z, step.x, step.y, step.z, d);
    const max = wall ? wall.dist : d;
    const kind = wall?.kind;
    if (wall) n.set(wall.nx, wall.ny, wall.nz);
    const hit = firstTarget(A.targets, b.at, step, max, (t) => t === b.from || !enemies(b.from.team, t.team), 0.06);
    c.copy(b.at).addScaledVector(step, -Math.min(2.4, b.t * b.v.length()));
    b.at.addScaledVector(step, hit ? hit.dist : max);
    ribbon(A.fx, c, b.at, b.from === this.A.me ? '#ffd9ec' : '#ff8a6a');
    if (hit) this.strike(b, hit.target, hit.zone);
    else if (wall) {
      b.grip = new Grip(null, b.at, step);
      A.fx.impact(b.at, n, kind!, 0.45);
      A.sound.impact(b.at, kind!);
      this.go(b, 'sticks');
    } else if (!b.near && A.player.center(c).distanceToSquared(b.at) < 3) {
      b.near = true;
      A.sound.play('whizz', b.at, 0.6, rnd(1, 1.3));
    }
    if (b.state !== 'flies' || b.t < 2.2) return false;
    // Nothing in the way: it opens up there.
    this.go(b, 'floats');
    return b.from !== this.A.me;
  }

  private strike(b: Bolt, t: Target, zone: string): void {
    const A = this.A;
    const mine = b.from === A.me;
    const hushed = mine && t instanceof Foe && t.notice() < 1;
    const st = A.me.stats;
    const force = (hushed ? SURPRISE : 1) * (mine ? A.arena.oddities.boost(t) : 1);
    const d: Damage = { amount: b.damage * force, dir: step.clone(), point: b.at.clone(), zone, from: b.from, kind: 'bullet', pen: mine ? st.penPower : 40, shield: mine ? st.shieldMult : 1, armor: mine ? st.arcArmorMult : 1 };
    if (mine) {
      d.gun = true;
      A.arena.knacks.aim(d, t);
    }
    const r = t.hurt(d);
    A.seen(d, t, r);
    b.grip = new Grip(t, b.at, step);
    this.go(b, 'sticks');
    if (!r.killed || !mine) return;
    if (hushed) A.word('hushed', 0.5);
    if (t instanceof Foe) this.lift(t);
  }

  private stick(b: Bolt, dt: number): boolean {
    const A = this.A.arena;
    const mine = b.from === this.A.me;
    b.grip!.place(b.at, b.turn);
    if (b.t > 0.1) {
      if (!b.open) {
        popped(A.fx, c.copy(b.at).addScaledVector(step.copy(AHEAD).applyQuaternion(b.turn), -LONG * SIZE.open), mine ? '#ffb3d6' : '#8a7f8c');
        A.sound.play('umbrella', b.at, mine ? 0.7 : 0.5, rnd(0.92, 1.12));
      }
      b.open = Math.min(1, b.open + dt / 0.2);
    }
    if (!mine) return b.t > 5;
    const on = b.grip!.on;
    // Nobody holds it any more, or nobody would reach it: down it floats.
    const high = !on && b.at.y - A.solids.height(b.at.x, b.at.z, b.at.y) > ARM;
    if (on ? !on.alive && b.t > 0.45 : high && b.t > 1.1) this.go(b, 'floats');
    return false;
  }

  private float(b: Bolt, dt: number): void {
    const S = this.A.arena.solids;
    b.open = Math.min(1, b.open + dt / 0.2);
    const t = b.t;
    b.at.x += Math.sin(t * 1.7 + b.phase) * 0.4 * dt;
    b.at.z += Math.cos(t * 1.3 + b.phase) * 0.4 * dt;
    b.at.y -= Math.min(1.7, 0.4 + 3 * t) * dt;
    q.setFromEuler(e.set(0.24 * Math.sin(t * 1.9 + b.phase), b.phase + t * 0.6, 0.24 * Math.cos(t * 1.6 + b.phase))).multiply(UPRIGHT);
    b.turn.slerp(q, 1 - Math.exp(-5 * dt));
    const floor = S.height(b.at.x, b.at.z, b.at.y + 0.4);
    if (b.at.y > floor) return;
    b.at.y = floor;
    this.go(b, 'stands');
  }

  private stand(b: Bolt, dt: number): void {
    const { fx, player } = this.A.arena;
    q.setFromEuler(e.set(0.16 * Math.sin(b.phase * 3), b.phase, 0.16 * Math.cos(b.phase * 5))).multiply(UPRIGHT);
    b.turn.slerp(q, 1 - Math.exp(-8 * dt));
    if (Math.floor((b.t + dt + b.phase) / 2.4) > Math.floor((b.t + b.phase) / 2.4) && player.pos.distanceTo(b.at) < 45) glint(fx, c.copy(b.at).setY(b.at.y + LONG * SIZE.open), '#ffb3d6');
  }

  /** Back into the hand. True when it is there. */
  private come(b: Bolt, dt: number): boolean {
    const p = this.A.me;
    b.open = Math.max(0, b.open - dt / 0.16);
    p.person.bone('hand_l', to);
    b.at.lerp(to, share(b.t / 0.3) ** 2);
    b.turn.multiply(q.setFromAxisAngle(X, -14 * dt));
    if (b.t < 0.3) return false;
    p.arms.load('hush', 1);
    this.A.arena.sound.play('take', null, 0.4, rnd(1.25, 1.45));
    this.A.arena.fx.star(to, 0.3, '#ffd9ea', 0.2);
    this.A.word('plucked');
    return true;
  }

  // ------------------------------------------------------------------ leaving by air

  /** People and small machines go up, to the ceiling if there is one. What is too heavy stays. */
  private lift(foe: Foe): void {
    const A = this.A.arena;
    const person = personOf(foe);
    const kind = (foe as { machine?: Machine }).machine?.kind;
    if (!person && kind !== 'skitter' && kind !== 'wrecker') return;
    const neck = person ? 1.5 : 0.7;
    const roof = A.solids.ray(foe.pos.x, foe.pos.y + 0.9, foe.pos.z, 0, 1, 0, SKY);
    const high = roof ? 0.9 + roof.dist : SKY;
    // In a room it is a smaller one, so that there is some way up.
    const size = Math.max(INDOORS.size, Math.min(SIZE.lifts, (high - neck - 0.7) / LONG));
    const room = roof ? high - neck - LONG * size : SKY;
    if (room < 0.3) return;
    foe.carried = true;
    foe.vel.set(0, 0, 0);
    // The gun goes on the back: one needs both hands now, and the legs run on for a while.
    person?.stand();
    if (person) person.stowed = true;
    this.rides.push({ foe, t: 0, end: foe.pos.y + room, roof: !!roof, size, color: new THREE.Color(PAPER[Math.floor(Math.random() * PAPER.length)]), phase: rnd(0, 6.28) });
    A.sound.play('carried', foe.pos, 0.9, rnd(0.94, 1.06));
    this.A.word('carried', 0.7);
  }

  /** True when they are out of sight. */
  private ride(r: Ride, dt: number): boolean {
    const A = this.A.arena;
    const f = r.foe;
    const person = personOf(f);
    const root = person?.root ?? (f as unknown as { machine: Machine }).machine.root;
    // Cleared away while it was on its way.
    if (!root.parent) return true;
    r.t += dt;
    if (f.pos.y < r.end) {
      f.pos.y = Math.min(r.end, f.pos.y + 3.8 * share((r.t - 0.25) / 1.4) * dt);
      f.pos.x += Math.sin(r.t * 0.8 + r.phase) * 0.45 * share(r.t - 0.5) * dt;
      f.pos.z += Math.cos(r.t * 0.63 + r.phase) * 0.45 * share(r.t - 0.5) * dt;
      A.solids.push(f.pos, 0.4, 1.8);
    } else if (!r.roof || r.t > INDOORS.stays) {
      f.center(c);
      A.fx.star(c, r.roof ? 1.6 : 3.4, '#fff6de', 0.7);
      A.sound.play('tink', r.roof ? c : null, r.roof ? 0.7 : 0.35, 1.7);
      f.deadFor = 99;
      return true;
    }
    // Hangs by the collar, and swings.
    if (person) person.bone('neck_01', c).applyMatrix4(m4.copy(root.matrixWorld).invert());
    else c.set(0, 0.62, 0);
    const swing = share(r.t);
    const a = 0.17 * swing * Math.sin(r.t * 2.1 + r.phase);
    const b = 0.2 * swing * Math.sin(r.t * 1.6 + r.phase * 2);
    to.copy(f.pos).setY(f.pos.y + c.y);
    root.rotation.x = a;
    root.rotation.z = b;
    root.position.copy(to).sub(c.applyEuler(root.rotation));
    const open = spring(share((r.t - 0.04) / 0.28));
    q.setFromEuler(e.set(a * 1.3, r.phase + r.t * 0.5, b * 1.3)).multiply(UPRIGHT);
    this.show(to, q, r.size * open, 1, r.color);
    if (Math.random() < dt * 7) farewell(A.fx, to);
    return false;
  }

  // ------------------------------------------------------------------ every frame

  /** Draws one: `at` is its point. */
  private show(at: THREE.Vector3, turn: THREE.Quaternion, size: number, open: number, color: THREE.Color): void {
    c.copy(AHEAD).applyQuaternion(turn).multiplyScalar(-POINT * size * 0.82).add(at);
    (open > 0 ? this.opened : this.closed)?.add(c, turn, size, color);
  }

  public update(dt: number): void {
    if (!this.closed || !this.opened) return;
    const A = this.A.arena;
    const p = this.A.me;
    this.closed.begin();
    this.opened.begin();
    p.center(to);
    let near = Infinity;
    const free = p.alive && !p.car;
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.t += dt;
      let gone = false;
      if (b.state === 'flies') gone = this.fly(b, dt);
      else if (b.state === 'sticks') gone = this.stick(b, dt);
      else if (b.state === 'floats') this.float(b, dt);
      else if (b.state === 'stands') this.stand(b, dt);
      else gone = this.come(b, dt);
      if (gone) {
        this.bolts.splice(i, 1);
        continue;
      }
      const d = p.center(to).distanceTo(b.at);
      if (free && b.from === p && b.state !== 'flies' && b.state !== 'comes' && d < NEAR && (b.state !== 'sticks' || b.t > 0.8)) this.go(b, 'comes');
      if (d < near) {
        near = d;
        n.copy(b.at);
      }
      const out = b.from !== p && b.state === 'sticks' ? share((5 - b.t) / 0.3) : 1;
      this.show(b.at, b.turn, THREE.MathUtils.lerp(SIZE.flies, SIZE.open, spring(b.open)) * out, b.open, b.color);
    }
    for (let i = this.rides.length - 1; i >= 0; i--) if (this.ride(this.rides[i], dt)) this.rides.splice(i, 1);
    this.closed.end();
    this.opened.end();
    if (near < Infinity && (this.lightWait -= dt) <= 0) {
      this.lightWait = 0.1;
      A.light(n, this.light);
    }
  }

  public dispose(): void {
    this.closed?.dispose();
    this.opened?.dispose();
    this.bolts.length = this.rides.length = 0;
  }
}
