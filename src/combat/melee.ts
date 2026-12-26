import * as THREE from 'three';
import { angleBetween, Foe, rnd } from '../ai/foe';
import { Warden } from '../ai/wardens';
import { buzz, options, T } from '../config/tuning';
import type { Controls, Player } from '../engine/player';
import { club } from '../entities/clubs';
import type { UpperBody } from '../entities/people';
import { streak, toll } from '../fx/arsenal';
import { Cut, INK } from '../fx/comic';
import { bonk, dizzy } from '../fx/gadgets';
import { LifterLoadout, MeleeId } from '../types/game';
import type { Knacks } from './knacks';
import { Target } from './targets';

type Word = Extract<Cut, readonly unknown[]>;

/** One blow, as the club's own trick sees it. */
interface Blow {
  t: Foe;
  /** The way it goes, length 1. */
  dir: THREE.Vector3;
  /** The third in a row, which is the hard one. */
  big: boolean;
  killed: boolean;
}

interface Spec {
  /** What one blow does, and how much faster than the pan it goes. */
  hurts: number;
  pace: number;
  /** Metres from the eye to somebody's skin. */
  reach: number;
  /** How far they fly over the ground and up, and how long they do not know where they are. The hard blow does more of all of it. */
  push: number;
  up: number;
  stun: number;
  /** From the grip to its tip, and the streak that it leaves in the air. */
  tip: number;
  color: string;
  /** What it sounds like: name, volume, how fast. */
  sounds: [string, number, number][];
  words: Word[];
  /** Said once in a raid. */
  how: string;
  trick?(K: Knacks, b: Blow): void;
}

/** So many metres round whoever was hit with the bell everybody holds their ears, for so many seconds. */
const RING = { r: 6.5, stun: 1.1, rests: 1.4 };
/** A share of the spare rounds: pumped out with each hit, and found on whoever is beaten. */
const PUMPED = 0.045;
const FOUND = 0.14;
/** What the crumbs of one kill heal. */
const CRUMBS = 14;

export const CLUBS: Record<MeleeId, Spec> = {
  pan: {
    hurts: 62, pace: 1, reach: 2.1, push: 3, up: 1.5, stun: 0.6, tip: 0.55, color: '#dfe6f2',
    sounds: [['on-bell', 0.75, 0.52], ['bonk', 0.9, 0.9]],
    words: [['BONG!', INK.boom], ['SUNNY|SIDE DOWN!', INK.gold], ['CLANG!', INK.ice]],
    how: 'Family Pan: the third blow in a row is the hard one'
  },
  bread: {
    hurts: 46, pace: 1.34, reach: 2.9, push: 2.4, up: 1, stun: 0.3, tip: 0.76, color: '#ffd98f',
    sounds: [['on-wood', 0.8, 0.8], ['snap', 0.5, 1.4]],
    words: [['CRUNCH!', INK.gold], ['STALE!', INK.boom], ['USE YOUR|LOAF!', INK.milk]],
    how: 'Daily Bread: every kill is a bite to eat',
    trick(K, b) {
      if (b.killed && K.heal(CRUMBS) > 0) K.play('munch', 0.6);
    }
  },
  trout: {
    hurts: 56, pace: 1.06, reach: 2.4, push: 2, up: 0, stun: 0.2, tip: 0.72, color: '#a9e8e0',
    sounds: [['splat', 0.9, 1.15], ['squash', 0.5, 1.3]],
    words: [['SLAP!', INK.ice], ['FISHY!', INK.mint], ['OFF THE|HOOK!', INK.boom]],
    how: 'Slap of the Day: whoever is slapped slips',
    trick(K, b) {
      if (!b.killed && (b.big || K.may(`trout:${b.t.id}`, 2.4))) K.trip(b.t, b.dir);
    }
  },
  plunger: {
    hurts: 60, pace: 1.04, reach: 2.3, push: 1.4, up: 0, stun: 0.45, tip: 0.6, color: '#ff9b8a',
    sounds: [['pop', 0.9, 0.62], ['blub', 0.5, 1.3]],
    words: [['PLOP!', INK.pink], ['PUMP IT!', INK.boom], ['UNCLOGGED!', INK.mint]],
    how: 'Pump Action: every hit pumps rounds out of them',
    trick(K) {
      K.me.arms.refill(PUMPED);
      K.play('on-ammo', 0.45, 1.2);
    }
  },
  bell: {
    hurts: 64, pace: 0.96, reach: 2.2, push: 2.4, up: 1, stun: 0.7, tip: 0.42, color: '#ffe08a',
    sounds: [['ringer', 0.9, 0.8], ['on-brass', 0.7, 0.7]],
    words: [['DING-|DONG!', INK.boom], ['MOOO!', INK.milk], ['EARLY|BELL!', INK.gold]],
    how: 'Herd Mentality: it rings in the ears of all who stand close',
    trick(K, b) {
      if (!b.big && !K.may('bell', RING.rests)) return;
      const at = b.t.center(new THREE.Vector3());
      toll(K.arena.fx, at, b.big ? 2 : 1);
      if (b.big) K.play('cow', 0.7, rnd(0.95, 1.1), at);
      for (const f of K.near(at, RING.r, b.t)) K.shove(f, b.dir, 0, 0, RING.stun);
    }
  },
  gnome: {
    hurts: 88, pace: 0.8, reach: 2.2, push: 5, up: 8, stun: 0.8, tip: 0.5, color: '#ff8d7a',
    sounds: [['gavel', 1, 0.7], ['bowl', 0.6, 1.1]],
    words: [['OFF MY|LAWN!', INK.boom], ['GNOME|RUN!', INK.gold], ['PLANTED!', INK.mint]],
    how: 'Lawn Order: whoever it meets leaves the ground'
  }
};
const EXTRA: Word[] = [['+ROUNDS', INK.gold], ['SURPRISE!', INK.prize]];

/** The three blows of a row: seconds of the whole movement, until it lands and until the next may begin, and how hard it is. `turn`: how far the back turns before and after. */
const ROW: { move: UpperBody; long: number; lands: number; over: number; force: number; turn: [number, number] }[] = [
  { move: 'slap', long: 0.43, lands: 0.2, over: 0.4, force: 1, turn: [-0.45, 0.55] },
  { move: 'back', long: 0.53, lands: 0.22, over: 0.43, force: 1, turn: [0.5, -0.5] },
  { move: 'smash', long: 1.53, lands: 0.38, over: 0.74, force: 1.8, turn: [-0.5, 0.35] }
];
/** After so many seconds the row begins again. */
const REST = 0.7;
/** The button is remembered for so many seconds while the hands have something else to do. */
const PATIENCE = 0.4;
/** Half the angle in front in which a blow meets everybody, and the one to whom the player leaps from so many metres. */
const WIDE = 0.95;
const LEAP = { far: 4.4, wide: 0.75, speed: 9.5, stop: 1.25 };
/** How much harder it is for whoever has not seen it coming. */
const SURPRISE = 2.6;
/** What a blow counts for a piece of furniture, in rifle bullets. */
const SMASHES = 3;

const eye = new THREE.Vector3();
const dir = new THREE.Vector3();
const c = new THREE.Vector3();
const to = new THREE.Vector3();
const tip = new THREE.Vector3();
const m = new THREE.Matrix4();

/** What the player hits with. The free one is always there. */
export const meleeOf = (l: Pick<LifterLoadout, 'melee'>): MeleeId => l.melee ?? 'pan';

/**
 * Hits people with a pan, a fish, a gnome. It needs no rounds and is always there: with an empty gun FIRE does it too.
 * One for each raid.
 */
export class Melee {
  public readonly kind: MeleeId;
  private thing: THREE.Mesh | null = null;
  /** Seconds into the blow, which of the row it is, and whether it has landed. -1: the arms are down. */
  private t = -1;
  private nth = 0;
  private landed = false;
  private wish = 0;
  /** Seconds since the last one. */
  private rests = 9;
  private aim: Foe | null = null;
  private tail = new THREE.Vector3();
  /** Who sees stars, until when. */
  private stars = new Map<Foe, number>();
  private told = false;

  constructor(private K: Knacks) {
    this.kind = meleeOf(this.me.loadout);
    K.comic.learn([...this.spec.words, ...EXTRA]);
  }

  private get me(): Player {
    return this.K.me;
  }

  private get spec(): Spec {
    return CLUBS[this.kind];
  }

  /** For the button on the screen. */
  public get key(): string {
    return `melee:${this.kind}`;
  }

  /** The gun is empty, and there is nothing to load it with. */
  public get dry(): boolean {
    const p = this.me;
    return p.mag <= 0 && p.reserve <= 0 && !p.arms.backLeft;
  }

  /** Reads the button and begins a blow. Comes before the player moves. */
  public hands(dt: number, ctl: Controls): void {
    const p = this.me;
    this.rests += dt;
    this.wish = ctl.hit || (this.dry && (ctl.fire || this.eager())) ? PATIENCE : this.wish - dt;
    const free = p.alive && !p.car && !p.frozen && !p.rolling && !p.changing;
    if (this.t < 0) {
      if (this.wish > 0 && free && !p.armful && !ctl.roll) this.begin(ctl.mouse);
      return;
    }
    this.t += dt * this.spec.pace;
    const now = ROW[this.nth];
    if (!free || ctl.roll) {
      this.lower();
      return;
    }
    this.lean(now);
    if (!this.landed && this.t >= now.lands) this.land(now);
    if (this.t < now.over) return;
    this.nth = (this.nth + 1) % ROW.length;
    this.t = -1;
    this.rests = 0;
    if (this.wish > 0) this.begin(ctl.mouse);
    else this.lower();
  }

  /** With an empty gun and auto-fire the hands help themselves. */
  private eager(): boolean {
    return options.autoFire && this.wish <= 0 && !!this.find(this.spec.reach);
  }

  private begin(mouse: boolean): void {
    const p = this.me;
    if (this.rests > REST) this.nth = 0;
    this.wish = 0;
    this.t = 0;
    this.landed = false;
    p.stopTask();
    p.cancelReload();
    p.armful = true;
    p.person.stowed = true;
    p.person.fist(1);
    const now = ROW[this.nth];
    p.person.gesture(now.move, now.long / this.spec.pace);
    this.show(true);
    this.K.play('swing', 0.7, rnd(0.9, 1.1) * (this.nth === 2 ? 0.8 : 1) * this.spec.pace);
    if (!this.told) this.K.lent.tell(this.spec.how);
    this.told = true;
    this.aim = this.find(LEAP.far);
    this.tail.set(0, 0, 0);
    if (!this.aim) return;
    // One step towards whoever is meant.
    to.subVectors(this.aim.pos, p.pos).setY(0);
    const far = to.length() - LEAP.stop - this.aim.reach * 0.35;
    const secs = now.lands / this.spec.pace;
    p.leapTo(to.normalize(), Math.min(LEAP.speed, Math.max(0, far) / secs), secs, !mouse);
  }

  private lower(): void {
    const p = this.me;
    this.t = -1;
    p.armful = false;
    p.person.stowed = false;
    p.person.endGesture();
    p.person.bow.left = 0;
    this.show(false);
  }

  /** The back goes along with the arm. */
  private lean(now: (typeof ROW)[number]): void {
    const { smoothstep, lerp } = THREE.MathUtils;
    const [before, after] = now.turn;
    const wind = smoothstep(this.t, 0, now.lands * 0.55);
    const swing = smoothstep(this.t, now.lands * 0.55, now.lands * 1.25);
    const back = smoothstep(this.t, now.lands * 1.4, now.over);
    this.me.person.bow.left = lerp(before * wind, after, swing) * (1 - back);
  }

  private show(on: boolean): void {
    const { person } = this.me;
    if (on && !this.thing) {
      this.thing = club(this.kind, person.light);
      this.thing.matrixAutoUpdate = false;
      this.thing.frustumCulled = false;
    }
    if (!this.thing) return;
    if (on) person.root.add(this.thing);
    else this.thing.removeFromParent();
  }

  /** Whoever is in front, close by and in the open: the one closest to where the player looks. */
  private find(far: number): Foe | null {
    const p = this.me;
    p.aimRay(eye, dir);
    p.center(eye);
    let best: Foe | null = null;
    let least = Infinity;
    for (const f of this.K.near(eye, far)) {
      const off = this.off(f);
      if (off > LEAP.wide || !this.open(f)) continue;
      const cost = off * 2.2 + f.pos.distanceTo(p.pos);
      if (cost < least) [best, least] = [f, cost];
    }
    return best;
  }

  /** How far somebody is from the middle of the picture, as an angle over the ground. */
  private off(f: Target): number {
    const p = this.me;
    const x = f.pos.x - p.pos.x;
    const z = f.pos.z - p.pos.z;
    return Math.hypot(x, z) < 0.5 ? 0 : Math.abs(angleBetween(Math.atan2(-x, -z), p.yaw));
  }

  /** No wall is between them. */
  private open(f: Target): boolean {
    this.me.center(eye);
    f.center(c);
    to.subVectors(c, eye);
    const far = to.length();
    if (Math.abs(to.y) > 1.7 + f.reach * 0.5) return false;
    to.divideScalar(far || 1);
    const wall = this.K.arena.solids.ray(eye.x, eye.y, eye.z, to.x, to.y, to.z, far);
    return !wall || wall.dist > far - f.reach * 0.6 - 0.1;
  }

  private land(now: (typeof ROW)[number]): void {
    this.landed = true;
    const { K, spec } = this;
    const p = this.me;
    const { fx, sound } = K.arena;
    const big = this.nth === 2;
    p.center(eye);
    const met = K.near(eye, spec.reach).filter((f) => (f === this.aim || this.off(f) < WIDE) && this.open(f));
    p.aimRay(c, dir);
    // Whatever stands there as well: chairs, china, lamps.
    to.copy(eye).addScaledVector(dir, spec.reach);
    fx.shot(eye, to, 3, SMASHES * now.force);
    if (!met.length) {
      const wall = K.arena.solids.ray(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, spec.reach * 0.8);
      if (!wall) return;
      c.copy(eye).addScaledVector(dir, wall.dist);
      fx.impact(c, to.set(wall.nx, wall.ny, wall.nz), wall.kind, 0.7);
      sound.impact(c, wall.kind);
      fx.shake += 0.12;
      return;
    }
    for (const f of met.slice(0, big ? 5 : 3)) this.strike(f, now.force, big, f === met[0]);
    p.jolt(0.5 * now.force);
    fx.shake += 0.16 * now.force;
    buzz(big ? 45 : 22);
    K.arena.noise(p.pos, this.kind === 'bell' ? 30 : 13, p, 'thing');
  }

  private strike(t: Foe, force: number, big: boolean, first: boolean): void {
    const { K, spec } = this;
    const { fx } = K.arena;
    const p = this.me;
    const way = new THREE.Vector3().subVectors(t.pos, p.pos).setY(0);
    if (way.lengthSq() < 0.01) way.copy(dir).setY(0);
    way.normalize();
    // On the side of them where the player stands.
    const point = t.center(new THREE.Vector3()).addScaledVector(way, -Math.min(0.5, t.reach * 0.4));
    const asleep = t.mode !== 'fight' && t.notice() < 0.5;
    const amount = spec.hurts * force * (asleep ? SURPRISE : 1) * T.damage.v;
    const r = K.pass({ amount, dir: way, point, zone: 'body', from: p, kind: 'melee', pen: 60, shield: 1.2, armor: 1 }, t);
    bonk(fx, point, spec.color);
    if (t instanceof Warden) fx.clang(point, way, big);
    if (first) for (const [id, volume, rate] of spec.sounds) K.play(id, volume, rate * rnd(0.94, 1.06), point);
    const giant = t.maxHp > 1000;
    const more = big ? 1.7 : 1;
    // The largest only shake their heads at the third.
    if (!giant || big) {
      K.shove(t, way, spec.push * more, spec.up * (big ? 1.25 : 0.7), spec.stun * more);
      if (!r.killed) this.stars.set(t, K.arena.time + spec.stun * more + 0.4);
    }
    spec.trick?.(K, { t, dir: way, big, killed: r.killed });
    if (asleep) K.over(t, 'SURPRISE!', 0.055, 1);
    else if (first && (big || r.killed || Math.random() < 0.45)) K.over(t, K.pick(spec.words)[0], big ? 0.066 : 0.048, 0.9);
    if (!r.killed) return;
    p.arms.refill(FOUND);
    K.gun('+ROUNDS', 0.034, 1);
    K.play('on-ammo', 0.6);
  }

  /** After the player has moved: the thing is where the hand is. */
  public update(): void {
    const { K } = this;
    const p = this.me;
    for (const [f, till] of this.stars) {
      if (!f.alive || K.arena.time > till) this.stars.delete(f);
      else dizzy(K.arena.fx, K.head(f, c), K.arena.time);
    }
    if (this.t < 0 || !this.thing) return;
    p.person.handle(true, this.thing.matrix);
    this.thing.matrixWorldNeedsUpdate = true;
    m.multiplyMatrices(p.person.root.matrixWorld, this.thing.matrix);
    tip.set(0, this.spec.tip, 0).applyMatrix4(m);
    if (this.tail.lengthSq() === 0) this.tail.copy(tip);
    const now = ROW[this.nth];
    if (this.t > now.lands * 0.4 && this.t < now.lands * 1.5) streak(K.arena.fx, this.tail, tip, this.spec.color);
    this.tail.copy(tip);
  }

  public dispose(): void {
    this.show(false);
    this.thing?.geometry.dispose();
    (this.thing?.material as THREE.Material | undefined)?.dispose();
  }
}
