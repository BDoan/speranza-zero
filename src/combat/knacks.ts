import * as THREE from 'three';
import { Foe, rnd } from '../ai/foe';
import type { About } from '../audio/quips';
import { OWN_GUNS } from '../config/ownguns';
import { T } from '../config/tuning';
import type { Player } from '../engine/player';
import { Comic, Pop } from '../fx/comic';
import { Bits } from '../fx/oddities';
import { ui } from '../ui/scale';
import type { Gauge } from './arsenal';
import { GUNS } from './ballistics';
import type { Ground, Sign } from './kit';
import type { Knack, Make, Strike } from './knack';
import { BILLS } from './own/bills';
import { GRUDGES } from './own/grudges';
import { MOODS } from './own/moods';
import { SCORES } from './own/scores';
import { Damage, enemies, HitResult, Target } from './targets';
import { personOf } from './trick';

/** Whose gun can do what. */
const KNACKS: Record<string, Make> = { ...SCORES, ...BILLS, ...MOODS, ...GRUDGES };

/** What the raid lends to them. */
export interface Lent {
  /** Shows and counts a hit. */
  seen(d: Damage, t: Target, r: HitResult): void;
  /** Puts scrap into the player's pocket. */
  pay(n: number): void;
  tell(text: string): void;
  /** 0..1: how full the backpack is. */
  packed(): number;
  /** Half the height of the picture, one metre away from the camera. */
  wide(): number;
  /** Something they say is written over their head. */
  talks(t: Target): boolean;
}

/** How high that is: pixels of the interface. */
const SAID = 58;
/** How far words go up while they are there: a share of the picture's height. */
const RISE = 0.035;

const c = new THREE.Vector3();
const e = new THREE.Vector3();
const way = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** The tricks of the guns there is only one of, and what all of them need. One for each raid. */
export class Knacks {
  public readonly comic: Comic;
  public readonly bits: Bits;
  private all = new Map<string, Knack>();
  private id = '';
  private now: Knack | null = null;
  /** What the shot that is just leaving the gun has done so far. */
  private struck = new Map<Target, Strike>();
  private met = false;
  private readonly end = new THREE.Vector3();
  private timers: { left: number; fn: () => void }[] = [];
  private last = new Map<string, number>();
  /** Words over the same head do not lie on top of each other: when the last one came, and how high they are by now. */
  private piles = new Map<Target, { at: number; high: number; pops: Pop[] }>();
  private told = new Set<string>();

  constructor(
    public readonly arena: Ground,
    private lent: Lent
  ) {
    this.comic = new Comic(arena.scene);
    this.bits = new Bits(arena.scene);
    this.refit();
  }

  public get me(): Player {
    return this.arena.player as Player;
  }

  /** Another gun is in the player's hands. */
  public refit(): void {
    const id = this.me.loadout.weapon.own ?? '';
    if (id === this.id) return;
    this.now?.rest?.();
    this.struck.clear();
    this.id = id;
    const make = KNACKS[id];
    if (make && !this.all.has(id)) this.all.set(id, make(this));
    this.now = this.all.get(id) ?? null;
    if (!this.now) return;
    this.comic.learn(this.now.cuts ?? []);
    if (!this.told.has(id)) this.lent.tell(OWN_GUNS[id].line);
    this.told.add(id);
  }

  // ------------------------------------------------------------------ a shot

  /** True when it costs nothing. */
  public free(): boolean {
    return this.now?.free?.() ?? false;
  }

  /** The gun is about to hurt somebody. */
  public aim(d: Damage, t: Target): void {
    this.now?.aim?.(d, t);
  }

  /** It has. */
  public hit(d: Damage, t: Target, r: HitResult): void {
    if (!this.now) return;
    this.met = true;
    this.end.copy(d.point);
    const s = this.struck.get(t);
    if (!s) this.struck.set(t, { t, point: d.point.clone(), dir: d.dir.clone(), zone: d.zone, amount: d.amount, dealt: r.dealt, weak: r.feel === 'weak', killed: r.killed });
    else {
      s.amount += d.amount;
      s.dealt += r.dealt;
      s.weak ||= r.feel === 'weak';
      s.killed ||= r.killed;
    }
    // Bullets are told together, once all pellets have landed. Everything else arrives when it likes.
    if (GUNS[this.me.loadout.weapon.platform].fires !== 'bullet') this.report();
  }

  /** A bullet has met a wall, or nothing. */
  public missed(at: THREE.Vector3): void {
    if (!this.met) this.end.copy(at);
  }

  /** Everything of one shot has left the gun. */
  public fired(): void {
    this.report();
    this.now?.fired?.(this.met, this.end);
    this.met = false;
  }

  private report(): void {
    if (!this.struck.size) return;
    const all = [...this.struck.values()];
    this.struck.clear();
    for (const s of all) this.now?.hit?.(s);
  }

  public killed(t: Target): void {
    this.now?.killed?.(t);
  }

  public loaded(n: number): void {
    this.now?.loaded?.(n);
  }

  public get gauge(): Gauge | null {
    return this.now?.gauge ?? null;
  }

  public get signs(): Sign[] {
    const v = this.now?.sign ?? null;
    return v === null ? [] : [{ key: `gun:${this.id}`, on: v > 0.995, v }];
  }

  // ------------------------------------------------------------------ what the tricks need

  /** Later in the raid, whatever gun is out then. */
  public after(seconds: number, fn: () => void): void {
    this.timers.push({ left: seconds, fn });
  }

  /** True at most once in so many seconds. */
  public may(what: string, seconds: number): boolean {
    const { time } = this.arena;
    if (time < (this.last.get(what) ?? -99) + seconds) return false;
    this.last.set(what, time);
    return true;
  }

  public pick<X>(list: readonly X[]): X {
    return list[Math.floor(Math.random() * list.length)];
  }

  /** At the player's ear, or somewhere. */
  public play(id: string, volume = 0.6, rate = 1, at: THREE.Vector3 | null = null): void {
    this.arena.sound.play(id, at, volume, rate);
  }

  public word(about: About, after = 0): void {
    this.arena.sound.quips.say(about, after);
  }

  /** Just above somebody's head. */
  public head(t: Target, out: THREE.Vector3): THREE.Vector3 {
    const person = personOf(t);
    if (person) {
      person.head(out);
      out.y += 0.3;
      return out;
    }
    t.center(out);
    out.y += Math.min(2.4, t.reach * 0.55) + 0.2;
    return out;
  }

  /** Writes something over somebody's head. More than one thing at a time goes up in a pile, unless it wants to be `alone`. */
  public over(t: Target, name: string, size = 0.05, long = 0.95, alone = false): void {
    const { comic } = this;
    const { time, fx } = this.arena;
    const tall = comic.tall(name, size);
    this.head(t, c);
    const all = 2 * Math.max(0.6, fx.eye.distanceTo(c)) * this.lent.wide();
    const room = (high: number): boolean => comic.fits(name, e.copy(c).setY(c.y + all * (high + tall / 2 + RISE)), size);
    // Whoever goes down has something to say about that.
    const from = this.lent.talks(t) || (!t.alive && personOf(t)) ? SAID / ui.h : 0;
    let pile = this.piles.get(t);
    const late = !pile || time - pile.at > 0.6;
    if (!pile || alone || late || !room(pile.high)) {
      if (!late) pile!.pops.forEach((p) => comic.hush(p));
      this.piles.set(t, (pile = { at: 0, high: from, pops: [] }));
    }
    // No room up there: beside the head then.
    if (room(from)) c.y += all * (pile.high + tall / 2);
    else this.aside(c, all * (comic.wide(name, size) / 2 + 0.035)).y -= all * 0.05;
    const pop = comic.pop(name, this.aside(c, rnd(-0.6, 0.6) * all * size), size, long, rnd(-0.15, 0.15), all * RISE);
    pile.at = time;
    pile.high += tall * 0.8;
    if (pop) pile.pops.push(pop);
  }

  /** Writes something beside the gun, out of the way of whoever one aims at. */
  public gun(name: string, size = 0.034, long = 0.8): void {
    const p = this.me;
    p.person.muzzle(c);
    p.person.gun?.magazine(e);
    c.lerp(e, 0.4);
    const all = 2 * Math.max(0.6, this.arena.fx.eye.distanceTo(c)) * this.lent.wide();
    const pop = this.comic.pop(name, this.aside(c, all * (this.comic.wide(name, size) / 2 + 0.03)), size, long, rnd(-0.08, 0.08), all * 0.017);
    if (pop) pop.low = true;
  }

  /** So far to the right in the picture. */
  private aside(at: THREE.Vector3, far: number): THREE.Vector3 {
    const { yaw } = this.me;
    at.x += Math.cos(yaw) * far;
    at.z -= Math.sin(yaw) * far;
    return at;
  }

  /** Hurts somebody besides the shot itself, as hard as a gun of this strength would. */
  public deal(t: Target, strength: number, dir: THREE.Vector3 = UP, kind: Damage['kind'] = 'melee', quiet = false): HitResult {
    return this.pass({ amount: strength * T.damage.v, dir: dir.clone().normalize(), point: t.center(new THREE.Vector3()), zone: 'body', from: this.me, kind, pen: 60, shield: 1, armor: 1 }, t, quiet);
  }

  /** The same for a blow that somebody has already weighed. */
  public pass(d: Damage, t: Target, quiet = false): HitResult {
    const r = t.hurt(d);
    if (!quiet || r.killed) this.lent.seen(d, t, r);
    return r;
  }

  /** Every enemy within so many metres of a place, the nearest first. */
  public near(at: THREE.Vector3, far: number, not?: Target): Foe[] {
    return this.arena.foes
      .filter((f) => f.alive && f !== not && enemies('player', f.team) && f.center(c).distanceTo(at) < far + f.reach * 0.4)
      .sort((a, b) => a.pos.distanceToSquared(at) - b.pos.distanceToSquared(at));
  }

  /** Off their feet for so many seconds, thrown along `dir` and up. */
  public shove(t: Target, dir: THREE.Vector3, push: number, up: number, seconds: number): void {
    this.arena.arsenal.daze(t, seconds, push, dir, up);
  }

  /** The feet fly up, and down they go. */
  public trip(t: Target, dir: THREE.Vector3): void {
    if (t instanceof Foe) this.arena.gadgets.trip(t, way.copy(dir));
  }

  public pay(n: number, at: THREE.Vector3): void {
    this.lent.pay(n);
    this.bits.coins(at, Math.min(12, 2 + Math.round(n / 8)));
  }

  /** Returns how much of it was any use. */
  public heal(n: number): number {
    const p = this.me;
    const was = p.hp;
    if (p.alive) p.hp = Math.min(p.maxHp, p.hp + n);
    return p.hp - was;
  }

  /** The same for the shield. */
  public guard(n: number): number {
    const p = this.me;
    const was = p.shield;
    if (p.alive) p.shield = Math.min(p.maxShield, p.shield + n);
    return p.shield - was;
  }

  public get packed(): number {
    return this.lent.packed();
  }

  // ------------------------------------------------------------------ every frame

  /** One of everything, behind the loading picture. */
  public sample(at: THREE.Vector3): void {
    this.comic.sample();
    this.bits.hearts(at, 1);
    this.bits.coins(at, 1);
  }

  public update(dt: number): void {
    const p = this.me;
    for (let i = this.timers.length - 1; i >= 0; i--) if ((this.timers[i].left -= dt) <= 0) this.timers.splice(i, 1)[0].fn();
    for (const k of this.all.values()) k.update?.(dt, k === this.now && p.alive && !p.car);
    if (this.piles.size > 40) this.piles.clear();
    this.bits.update(dt, p.yaw, p.pitch);
    this.comic.update(dt, this.arena.fx.eye, p.yaw, p.pitch, this.lent.wide());
  }

  public dispose(): void {
    this.now?.rest?.();
    this.timers.length = 0;
    this.comic.dispose();
    this.bits.dispose();
  }
}
