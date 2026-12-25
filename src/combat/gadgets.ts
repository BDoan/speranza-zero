import * as THREE from 'three';
import type { Arena } from '../ai/arena';
import { Foe, rnd } from '../ai/foe';
import { T } from '../config/tuning';
import type { Controls, Player } from '../engine/player';
import type { Person } from '../entities/people';
import type { Loose } from '../entities/guns';
import { lob } from '../fx/arsenal';
import { bonk, Cast, Prop, wake } from '../fx/gadgets';
import { GadgetId, LifterLoadout } from '../types/game';
import { EntityLight } from '../world/materials';
import { Antic, Thrown, Threat, Touch } from './antic';
import type { Arsenal } from './arsenal';
import { Banana } from './banana';
import { Dance, Party } from './dance';
import { Duck } from './duck';
import { Snowday } from './snowday';
import { Damage, enemies, firstTarget, missAngle, Target } from './targets';
import { DROP, flight, high, open, timed } from './throws';

interface Spec {
  /** How many go on the belt for one raid. */
  n: number;
  /** Half its height in metres: in the air it turns about its middle. */
  half: number;
  /** How large it looks in the hand and on the belt. In the air it is as large as life, or nobody would see it go. */
  hand: number;
  belt: number;
  /** Its streak in the air, and the ring where it will come down: colour and metres. */
  color: string;
  ring: number;
  /** Said once in a raid. */
  how: string;
}

/** Something to throw, in numbers. What it does then has a file of its own. */
export const GADGETS: Record<GadgetId, Spec> = {
  banana: { n: 3, half: 0.1, hand: 0.6, belt: 0.55, color: '#ffe14a', ring: 0.6, how: 'Whoever steps on it goes flying. Crouch to get past' },
  duck: { n: 3, half: 0.2, hand: 0.45, belt: 0.42, color: '#ffc81f', ring: 3.2, how: 'The ducklings find somebody all by themselves' },
  globe: { n: 2, half: 0.14, hand: 0.6, belt: 0.55, color: '#bfe8ff', ring: 5.5, how: 'Hit a snowman before he thaws' },
  disco: { n: 2, half: 0.165, hand: 0.5, belt: 0.45, color: '#ff8ad6', ring: 2, how: 'They dance as long as the music plays' }
};
const PIECES: Partial<Record<GadgetId, Prop>> = { globe: 'globe_glass', disco: 'disco_move' };

/** So far an arm can throw, in metres. */
const REACH = 22;
/** How thick it is for walls and for heads, and what a hit on the head does. */
const FAT = { wall: 0.09, head: 0.14 };
const BONK = 12;
/** The throw: its seconds, how far the arm is back when it waits, when it lets go, and when the hands are free again. */
const ARM = { long: 0.8, back: 0.36, off: 0.56, done: 0.82 };
/** The button is remembered for so many seconds while the hands have something else to do. */
const PATIENCE = 0.45;

/** What the raid lends to them. */
export interface Toybox {
  loose(name: string, light: EntityLight): Loose | null;
  tell(text: string): void;
}

/** What hangs on the belt with this kit. */
export const gadgetOf = (l: Pick<LifterLoadout, 'gadget'>): GadgetId => l.gadget ?? 'banana';

/** Those who may have something on their belt. */
type Carrier = Target & { person?: Person; gadget?: GadgetId | null };

const UP = new THREE.Vector3(0, 1, 0);
const eye = new THREE.Vector3();
const dir = new THREE.Vector3();
const hand = new THREE.Vector3();
const goal = new THREE.Vector3();
const way = new THREE.Vector3();
const c = new THREE.Vector3();
const at = new THREE.Vector3();
const lies = new THREE.Vector3();
const turn = new THREE.Quaternion();
const q = new THREE.Quaternion();
const touched: Touch = { n: new THREE.Vector3(), on: null, floor: false };

/**
 * Silly things to throw: a banana peel, a duck, a globe full of snow, a disco ball. Reads the button, moves the arm,
 * and lets them fly, for the player and for rivals. One for each raid.
 */
export class Gadgets {
  /** What the player has brought, and how many are left. */
  public readonly kind: GadgetId;
  public left: number;
  public readonly cast: Cast;
  private kinds: { banana: Banana; duck: Duck; globe: Snowday; disco: Dance };
  private flying: Thrown[] = [];
  private arm: 'down' | 'back' | 'off' = 'down';
  /** It has left the hand. */
  private gone = false;
  /** The thumb is on the button; it has been there since the last throw was called off; it has let go. */
  private held = false;
  private spent = false;
  private go = false;
  /** Seconds that a press still counts. */
  private wish = 0;
  /** Whether AIM and FIRE were down before: only a new press calls the throw off. */
  private was = { aim: false, fire: false };
  /** The way it will go. */
  private from = new THREE.Vector3();
  private v = new THREE.Vector3();
  private samples: THREE.Vector3 | null = null;

  constructor(
    public readonly arena: Arena,
    public readonly arsenal: Arsenal,
    private box: Toybox
  ) {
    this.kind = gadgetOf(this.me.loadout);
    this.left = GADGETS[this.kind].n;
    this.cast = new Cast(arena.scene, arena.fx.eye, (name, light) => box.loose(name, light), (p, light) => void arena.light(p, light));
    this.kinds = { banana: new Banana(this), duck: new Duck(this), globe: new Snowday(this), disco: new Dance(this) };
  }

  public get me(): Player {
    return this.arena.player as Player;
  }

  private get antics(): Antic[] {
    return Object.values(this.kinds);
  }

  /** For the button on the screen. */
  public get button(): { key: string; n: number } {
    return { key: `gadget:${this.kind}`, n: this.left };
  }

  /** Both hands are busy with a throw. */
  public get throwing(): boolean {
    return this.arm !== 'down';
  }

  // ------------------------------------------------------------------ in the player's hands

  /** Held: the arm goes back, and one sees where it will land. Let go: off it flies. Comes before the player moves. */
  public hands(dt: number, ctl: Controls): void {
    const p = this.me;
    const held = ctl.toss === true;
    if (!held) this.spent = false;
    this.wish = held && !this.held && !this.spent ? PATIENCE : this.wish - dt;
    this.held = held;
    const free = p.alive && !p.car && !p.frozen && !p.rolling && !p.changing;
    const other = ctl.toss === null || ctl.reload || ctl.heal || !!ctl.med || ctl.use || (ctl.aim && !this.was.aim) || (ctl.fire && !this.was.fire);
    this.was.aim = ctl.aim;
    this.was.fire = ctl.fire;
    if (this.arm === 'down') {
      if (this.wish > 0 && free && !other) this.raise();
      return;
    }
    if (!free || (other && !this.gone)) {
      this.lower();
      return;
    }
    const k = p.person.gestured;
    if (this.arm === 'back') {
      this.plan();
      if (!held) this.go = true;
      if (!this.go || k < ARM.back - 0.01) return;
      this.arm = 'off';
      p.person.carryOn();
      return;
    }
    if (!this.gone && k >= ARM.off) {
      this.gone = true;
      this.left--;
      this.toss(p, this.kind, this.from, this.v);
      this.arsenal.once(this.kind, GADGETS[this.kind].how);
    }
    if (k >= ARM.done) this.lower();
  }

  private raise(): void {
    const p = this.me;
    this.wish = 0;
    if (!this.left) {
      this.arena.sound.play('empty', null, 0.6, 0.8);
      this.box.tell('Nothing left to throw but insults');
      return;
    }
    p.stopTask();
    p.cancelReload();
    p.armful = true;
    p.person.stowed = true;
    p.person.fist(0.4);
    p.person.gesture('throw', ARM.long, ARM.back);
    this.arena.sound.play('take', null, 0.4);
    this.arm = 'back';
    this.go = !this.held;
    this.gone = false;
  }

  private lower(): void {
    const p = this.me;
    p.armful = false;
    p.person.stowed = false;
    p.person.fist(1);
    p.person.endGesture();
    this.arm = 'down';
    this.spent = this.held;
  }

  /** Works out the way to where the player looks, and draws it. */
  private plan(): void {
    const { solids, fx } = this.arena;
    const p = this.me;
    const spec = GADGETS[this.kind];
    p.aimRay(eye, dir);
    // Where the hand will let go of it, or before the wall that is there.
    const s = Math.sin(p.yaw);
    const k = Math.cos(p.yaw);
    this.arsenal.begin(p, hand.set(p.pos.x + 0.28 * k - 0.35 * s, p.pos.y + (p.crouched ? 1.2 : 1.7), p.pos.z - 0.28 * s - 0.35 * k), this.from);
    const wall = solids.ray(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, 70);
    goal.copy(eye).addScaledVector(dir, wall ? Math.max(0, wall.dist - 0.05) : 70);
    way.subVectors(goal, this.from);
    const far = Math.hypot(way.x, way.z);
    if (far > REACH) {
      // Too far for an arm: it comes down on the way there.
      goal.copy(this.from).addScaledVector(way, REACH / far);
      goal.y = solids.height(goal.x, goal.z, goal.y);
    }
    const t = p.assist.focus;
    if (t?.alive && missAngle(eye, dir, t.center(c), t.reach * 0.5) < 0.04 && c.distanceTo(this.from) < REACH + 4) this.lead(t);
    const long = timed(this.from, goal, 0.36 + 0.036 * this.from.distanceTo(goal), this.v);
    if (!open(solids, this.from, this.v, long)) {
      const steep = high(this.from, goal, 20, way);
      if (steep && open(solids, this.from, way, steep)) this.v.copy(way);
    }
    lob(fx, this.from, this.v, DROP, flight(solids, this.from, this.v), spec.ring, spec.color, (x, z, y) => solids.height(x, z, y));
  }

  /** To somebody instead of to a place: a peel goes under their next step, a duck bounces up to them. */
  private lead(t: Target): void {
    const { solids } = this.arena;
    // The hand needs a moment to let go of it, too.
    const long = 0.36 + 0.036 * c.distanceTo(this.from) + Math.max(0, ARM.off - this.me.person.gestured) * ARM.long;
    // Those who fly get it on the nose.
    if (t.pos.y - solids.height(t.pos.x, t.pos.z, t.pos.y) > 1.2) {
      goal.copy(c).addScaledVector(t.vel, long);
      return;
    }
    goal.copy(t.pos).addScaledVector(t.vel, long);
    if (this.kind === 'duck') goal.addScaledVector(way.subVectors(this.from, t.pos).setY(0).normalize(), 1);
    if (this.kind !== 'banana') return;
    if (way.copy(t.vel).setY(0).lengthSq() < 0.3) way.subVectors(this.from, t.pos).setY(0);
    goal.addScaledVector(way.normalize(), 0.8);
  }

  /** Somebody goes down as if on a peel, because of something the player has done. */
  public trip(foe: Foe, along: THREE.Vector3): void {
    this.kinds.banana.trip(foe, this.me, along);
  }

  /** The same for the other three: somebody is a snowman, everybody here has to dance for so many seconds, ducklings look for somebody. */
  public freeze(foe: Foe): void {
    this.kinds.globe.freeze(foe, this.me);
  }

  public party(at: THREE.Vector3, who: Foe[], seconds: number): void {
    this.kinds.disco.throw(at, who, seconds);
  }

  public hatch(at: THREE.Vector3, n: number): void {
    this.kinds.duck.hatch(at, this.me, n);
  }

  // ------------------------------------------------------------------ in the hands of rivals

  /** Somebody else throws one, from their hand to about there. */
  public rival(who: Target, kind: GadgetId, from: THREE.Vector3, to: THREE.Vector3): void {
    this.arsenal.begin(who, from, hand);
    goal.set(to.x + rnd(-1, 1), to.y + 0.1, to.z + rnd(-1, 1));
    timed(hand, goal, 0.6 + 0.035 * hand.distanceTo(goal), way);
    this.toss(who, kind, hand, way);
  }

  // ------------------------------------------------------------------ in the air

  private toss(who: Target, kind: GadgetId, from: THREE.Vector3, v: THREE.Vector3): void {
    this.arena.sound.play('throw', who === this.me ? null : from, 0.8, rnd(0.95, 1.1));
    this.flying.push({
      kind,
      who,
      p: from.clone(),
      v: v.clone(),
      turn: new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(v.x, v.z)),
      axis: new THREE.Vector3(v.z, 0, -v.x).normalize(),
      spin: rnd(6, 9),
      t: 0,
      met: -1,
      tail: from.clone(),
      hit: []
    });
  }

  /** One step of its way. True when it flies no more. */
  private fly(x: Thrown, dt: number): boolean {
    const { solids, targets, fx } = this.arena;
    const kind: Antic = this.kinds[x.kind];
    x.t += dt;
    if (x.met >= 0) x.met += dt;
    if (kind.fly?.(x, dt) || x.t > 9) return true;
    x.v.y -= DROP * dt;
    const far = x.v.length() * dt;
    way.copy(x.v).normalize();
    const wall = solids.ray(x.p.x, x.p.y, x.p.z, way.x, way.y, way.z, far + FAT.wall);
    const max = wall ? Math.max(0, wall.dist - FAT.wall) : far;
    const hit = firstTarget(targets, x.p, way, max, (t) => t === x.who || !enemies(x.who.team, t.team) || x.hit.includes(t), FAT.head);
    x.p.addScaledVector(way, hit ? hit.dist : max);
    x.turn.premultiply(q.setFromAxisAngle(x.axis, x.spin * dt));
    if (x.met < 0) wake(fx, x.tail, x.p, GADGETS[x.kind].color);
    x.tail.lerp(x.p, 1 - Math.exp(-16 * dt));
    if (!hit && !wall) return false;
    if (hit) {
      x.hit.push(hit.target);
      touched.n.copy(way).negate();
      this.bonk(x, hit.target);
    } else touched.n.set(wall!.nx, wall!.ny, wall!.nz);
    touched.on = hit?.target ?? null;
    touched.floor = !hit && touched.n.y > 0.6;
    if (x.met < 0) x.met = 0;
    return kind.touch(x, touched);
  }

  private bonk(x: Thrown, t: Target): void {
    const { fx, sound } = this.arena;
    bonk(fx, x.p, GADGETS[x.kind].color);
    sound.play('bonk', x.p, 1, rnd(0.9, 1.15));
    this.hurt(x.who, t, BONK, way);
    if (t instanceof Foe) t.daze(0.35);
  }

  /** Hurts somebody for whoever has thrown it. */
  public hurt(by: Target, t: Target, amount: number, along: THREE.Vector3, kind: Damage['kind'] = 'melee'): void {
    const k = by === this.me ? T.damage.v : T.foeDamage.v;
    const d: Damage = { amount: amount * k, dir: along.clone().normalize(), point: t.center(new THREE.Vector3()), zone: 'body', from: by, kind, pen: 60, shield: 1, armor: 1 };
    this.arsenal.seen(d, t, t.hurt(d));
  }

  /** Draws one of them with everything that belongs to it. `p` is its middle. In the hand the rotor of the ball is folded away. */
  public show(kind: GadgetId, p: THREE.Vector3, how: THREE.Quaternion, size: number, held = false): void {
    at.set(0, -GADGETS[kind].half * size, 0).applyQuaternion(how).add(p);
    this.cast.add(kind, at, how, size);
    const piece = PIECES[kind];
    if (piece && !(held && piece === 'disco_move')) this.cast.add(piece, at, how, size);
  }

  // ------------------------------------------------------------------ every frame

  public update(dt: number): void {
    const { cast } = this;
    const { solids } = this.arena;
    cast.begin();
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const x = this.flying[i];
      if (this.fly(x, dt)) this.flying.splice(i, 1);
      else {
        // It flies as something thin, but what one sees lies on the floor and not in it.
        const { half, hand } = GADGETS[x.kind];
        lies.copy(x.p).setY(Math.max(x.p.y, solids.height(x.p.x, x.p.z, x.p.y) + half));
        this.show(x.kind, lies, x.turn, Math.min(1, hand + x.t * 3));
      }
    }
    for (const k of this.antics) k.update(dt);
    this.carried();
    if (this.samples) this.sample(this.samples);
    cast.end(dt);
  }

  /** What people have on their belts, and the player in the hand. */
  private carried(): void {
    const p = this.me;
    const inHand = this.throwing && !this.gone;
    for (const t of this.arena.targets as Carrier[]) {
      const id = t === p ? (this.left > (inHand ? 1 : 0) ? this.kind : null) : t.gadget;
      if (!id || !t.person?.root.visible || t.pos.distanceToSquared(this.arena.fx.eye) > 28 * 28) continue;
      t.person.hip.updateWorldMatrix(true, false);
      const size = GADGETS[id].belt;
      this.show(id, t.person.hip.getWorldPosition(c), t.person.hip.getWorldQuaternion(turn), size);
    }
    if (!inHand || !p.person.root.visible) return;
    const { hand: size, half } = GADGETS[this.kind];
    p.person.palm(c, turn, 2 * half * size - 0.03);
    this.show(this.kind, c, turn, size, true);
  }

  // ------------------------------------------------------------------ the raid

  public threats(): Threat[] {
    return this.antics.flatMap((k) => k.threats?.() ?? []);
  }

  /** The player's bullet has gone from here to there. */
  public shot(from: THREE.Vector3, to: THREE.Vector3): void {
    for (const k of this.antics) k.shot?.(from, to);
  }

  /** All that is in the air now, for those who look after what is still flying. */
  public get air(): readonly Thrown[] {
    return this.flying;
  }

  /** Shows one of everything at this place from now on, so that the graphics card has seen it before it matters. */
  public sample(p: THREE.Vector3): void {
    this.samples = p;
    turn.identity();
    for (const name of ['banana', 'duck', 'duckling', 'globe', 'globe_glass', 'disco', 'disco_move', 'snowman', 'heap', 'dome'] as Prop[]) this.cast.add(name, p, turn, 1);
  }

  /** A band plays: everybody this near has to dance for so many seconds. */
  public band(song: string, at: THREE.Vector3, floor: number, who: Target, r: number, long: number): Party {
    return this.kinds.disco.band(song, at, floor, who, r, long);
  }

  public clear(): void {
    if (this.throwing) this.lower();
    this.flying.length = 0;
    for (const k of this.antics) k.clear();
  }

  public dispose(): void {
    this.clear();
    this.cast.dispose();
  }
}
