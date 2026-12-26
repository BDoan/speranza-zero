import * as THREE from 'three';
import { Foe, rnd } from '../ai/foe';
import { Rival } from '../ai/rival';
import type { About } from '../audio/quips';
import { OWN_GUNS, PROPPED } from '../config/ownguns';
import { T } from '../config/tuning';
import type { Player } from '../engine/player';
import type { Loose } from '../entities/guns';
import type { MachineKind } from '../entities/robots';
import { Comic, Pop } from '../fx/comic';
import { Cast } from '../fx/gadgets';
import { Ghost } from '../fx/ghost';
import { Bits } from '../fx/oddities';
import { Puddles } from '../fx/puddles';
import { Snaps } from '../fx/snaps';
import { ui } from '../ui/scale';
import type { EntityLight } from '../world/materials';
import type { Gauge } from './arsenal';
import { fits, GUNS } from './ballistics';
import type { Ground, Sign } from './kit';
import type { Knack, Make, Strike } from './knack';
import { LOADS } from './loads';
import { BILLS } from './own/bills';
import { BODIES } from './own/bodies';
import { FREIGHT } from './own/freight';
import { GRUDGES } from './own/grudges';
import { MOODS } from './own/moods';
import { PARTIES } from './own/parties';
import { SCORES } from './own/scores';
import { Damage, enemies, HitResult, Target } from './targets';
import { personOf } from './trick';

/** Whose gun can do what. */
const KNACKS: Record<string, Make> = { ...SCORES, ...BILLS, ...MOODS, ...GRUDGES, ...FREIGHT, ...BODIES, ...PARTIES };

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
  /** What a trick brings along, as soon as its file is here, and what gets that file. */
  loose(name: string, light: EntityLight): Loose | null;
  fetch(): void;
  /** What this camera sees now goes onto the film. */
  photo(camera: THREE.Camera, film: THREE.WebGLRenderTarget): void;
  /** The way to the sun. */
  sun(): THREE.Vector3;
  /** One more machine, wherever it can stand near this place. */
  helper(kind: MachineKind, at: THREE.Vector3): Foe | null;
}

/** How high that is: pixels of the interface. */
const SAID = 62;
/** How far words go up while they are there: a share of the picture's height. */
const RISE = 0.035;
/** Seconds after which the next words begin at the bottom again, and seconds until all of them are gone. */
const PILE = { fresh: 0.6, gone: 1.8 };

const c = new THREE.Vector3();
const e = new THREE.Vector3();
const way = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** The tricks of the guns there is only one of, and what all of them need. One for each raid. */
export class Knacks {
  public readonly comic: Comic;
  public readonly bits: Bits;
  /** Gnomes, parcels, sheep: for every picture anew. */
  public readonly props: Cast;
  private all = new Map<string, Knack>();
  private id = '';
  private now: Knack | null = null;
  /** What the rounds do that are in the gun, besides hurting. */
  private load: Knack | null = null;
  /** What the shot that is just leaving the gun has done so far. */
  private struck = new Map<Target, Strike>();
  private met = false;
  private readonly end = new THREE.Vector3();
  private timers: { left: number; fn: () => void }[] = [];
  private last = new Map<string, number>();
  /** Words over the same head do not lie on top of each other: when the last one came, how high they are by now, and whether they stand above something that is being said. */
  private piles = new Map<Target, { at: number; high: number; said: boolean; pops: Pop[] }>();
  private told = new Set<string>();
  /** What the graphics card is shown behind the loading picture. */
  private show: { sample(at: THREE.Vector3): void; dispose(): void }[] = [];

  constructor(
    public readonly arena: Ground,
    public readonly lent: Lent
  ) {
    this.comic = new Comic(arena.scene);
    this.bits = new Bits(arena.scene);
    this.props = new Cast(arena.scene, arena.fx.eye, (name, light) => lent.loose(name, light), (p, light) => void arena.light(p, light));
    this.refit();
  }

  public get me(): Player {
    return this.arena.player as Player;
  }

  /** Another gun is in the player's hands. */
  public refit(): void {
    this.reload();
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
    if (PROPPED.has(id)) this.lent.fetch();
    if (!this.told.has(id)) this.lent.tell(OWN_GUNS[id].line);
    this.told.add(id);
  }

  /** Other rounds may be in it as well. */
  private reload(): void {
    const { weapon } = this.me.loadout;
    const make = fits(weapon.platform, 'ammo') ? LOADS[weapon.ammo] : undefined;
    const id = `load:${weapon.ammo}`;
    if (make && !this.all.has(id)) this.all.set(id, make(this));
    const next = make ? this.all.get(id)! : null;
    if (next === this.load) return;
    this.struck.clear();
    this.load = next;
    this.comic.learn(next?.cuts ?? []);
  }

  /** The trick of another gun, for one that cannot make up its mind. It has to see to the words itself. */
  public borrow(id: string): Knack {
    return KNACKS[id](this);
  }

  // ------------------------------------------------------------------ a shot

  /** True when it costs nothing. */
  public free(): boolean {
    return this.now?.free?.() ?? false;
  }

  /** The gun is about to hurt somebody. */
  public aim(d: Damage, t: Target): void {
    this.now?.aim?.(d, t);
    this.load?.aim?.(d, t);
  }

  /** It has. */
  public hit(d: Damage, t: Target, r: HitResult): void {
    if (!this.now && !this.load) return;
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

  /** A bullet has met a wall, flying along `dir`. */
  public wall(at: THREE.Vector3, dir: THREE.Vector3, normal: THREE.Vector3): void {
    this.now?.wall?.(at, dir, normal);
    this.load?.wall?.(at, dir, normal);
  }

  /** Everything of one shot has left the gun. */
  public fired(): void {
    this.report();
    this.now?.fired?.(this.met, this.end);
    this.load?.fired?.(this.met, this.end);
    this.met = false;
  }

  private report(): void {
    if (!this.struck.size) return;
    const all = [...this.struck.values()];
    this.struck.clear();
    for (const s of all) {
      this.now?.hit?.(s);
      this.load?.hit?.(s);
    }
  }

  public killed(t: Target): void {
    // Last words are written where the words of the hits still are.
    if (personOf(t)) this.wipe(t);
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
      out.y += 0.1 + 0.2 * person.swell * person.root.scale.y;
      return out;
    }
    t.center(out);
    out.y += Math.min(2.4, t.reach * 0.55) + 0.2;
    return out;
  }

  /** Writes something over somebody's head. More than one thing at a time goes up in a pile, unless it wants to be `alone`. */
  public over(t: Target, name: string, size = 0.05, long = 0.95, alone = false): void {
    const { comic } = this;
    const { time } = this.arena;
    const tall = comic.tall(name, size);
    const all = this.span(this.head(t, c));
    const room = (high: number): boolean => comic.fits(e.copy(c).setY(c.y + all * (high + tall / 2 + RISE)), tall);
    // Whoever goes down has something to say about that.
    const said = this.lent.talks(t) || (!t.alive && !!personOf(t));
    let pile = this.piles.get(t);
    if (!pile || alone || time - pile.at > PILE.fresh || !room(pile.high)) {
      this.wipe(t);
      this.piles.set(t, (pile = { at: 0, high: said ? SAID / ui.h : 0, said, pops: [] }));
    }
    if (room(pile.high)) c.y += all * (pile.high + tall / 2);
    else this.beside(c, all, comic.wide(name, size), said ? tall : 0);
    const pop = comic.pop(name, this.aside(c, rnd(-0.6, 0.6) * all * size), size, long, rnd(-0.15, 0.15), all * RISE);
    pile.at = time;
    pile.high += tall * 0.8;
    if (pop) pile.pops.push(pop);
  }

  /** Something that stays over somebody's head: in every picture. */
  public badge(t: Target, name: string, size = 0.04, tilt = 0): void {
    this.comic.mark(name, this.above(t, c), size, tilt);
  }

  /** Over somebody's head, and over what they are saying. */
  private above(t: Target, out: THREE.Vector3): THREE.Vector3 {
    this.head(t, out);
    if (this.lent.talks(t)) out.y += (this.span(out) * (SAID + 16)) / ui.h;
    return out;
  }

  /** The lower edge of something that hangs at somebody's head: over it, or next to it if the picture ends there. `tall`, `wide`: 1 is the height of the picture. */
  public hang(t: Target, tall: number, wide: number, out: THREE.Vector3): THREE.Vector3 {
    const all = this.span(this.above(t, out));
    if (this.comic.fits(e.copy(out).setY(out.y + (all * tall) / 2), tall)) return out;
    this.aside(this.head(t, out), all * (wide / 2 + 0.07)).y -= all * tall * 0.7;
    return out;
  }

  /** What is over somebody's head makes room. */
  private wipe(t: Target): void {
    this.piles.get(t)?.pops.forEach((p) => this.comic.hush(p));
    this.piles.delete(t);
  }

  /** Whoever begins to talk gets that place: the words go up, or the last of them to the side. */
  private makeWay(): void {
    this.piles.forEach((pile, t) => {
      if (this.arena.time - pile.at > PILE.gone) return void this.piles.delete(t);
      if (pile.said || !this.lent.talks(t)) return;
      pile.said = true;
      const all = this.span(this.head(t, c));
      const up = (all * SAID) / ui.h;
      const top = pile.pops[pile.pops.length - 1];
      if (!top) return;
      if (this.comic.fits(e.copy(top.at).setY(top.at.y + up + all * RISE), top.cell.h * top.size)) for (const p of pile.pops) p.to = p.at.clone().setY(p.at.y + up);
      else {
        for (const p of pile.pops) if (p !== top) this.comic.hush(p);
        top.to = this.beside(c, all, top.cell.w * top.size, top.cell.h * top.size).clone();
      }
      pile.high += SAID / ui.h;
    });
  }

  /** Writes something beside the gun, out of the way of whoever one aims at. */
  public gun(name: string, size = 0.034, long = 0.8): void {
    const p = this.me;
    p.person.muzzle(c);
    p.person.gun?.magazine(e);
    c.lerp(e, 0.4);
    const all = this.span(c);
    const pop = this.comic.pop(name, this.aside(c, all * (this.comic.wide(name, size) / 2 + 0.03)), size, long, rnd(-0.08, 0.08), all * 0.017);
    if (pop) pop.low = true;
  }

  /** How much of the world is in the picture there, from top to bottom. */
  private span(at: THREE.Vector3): number {
    return 2 * Math.max(0.6, this.arena.fx.eye.distanceTo(at)) * this.lent.wide();
  }

  /** Where something so wide goes when there is no room above a head: next to it. If it is so high, it stays below what is being said. */
  private beside(head: THREE.Vector3, all: number, wide: number, tall: number): THREE.Vector3 {
    this.aside(head, all * (wide / 2 + 0.035)).y -= all * Math.max(0.05, tall / 2 + 0.01);
    return head;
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

  /** For so many seconds they walk there, whatever they were doing, and forget what it was. */
  public send(t: Target, to: THREE.Vector3, seconds: number, hurry = 1): void {
    if (t instanceof Rival) t.getUp();
    if (t instanceof Foe) t.send(to, seconds, hurry);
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
    this.show = [new Ghost(this.arena.scene, null), new Puddles(this.arena.scene), new Snaps(this.arena.scene, this.lent.photo)];
    for (const x of this.show) x.sample(at);
  }

  public update(dt: number): void {
    const p = this.me;
    for (let i = this.timers.length - 1; i >= 0; i--) if ((this.timers[i].left -= dt) <= 0) this.timers.splice(i, 1)[0].fn();
    this.props.begin();
    for (const k of this.all.values()) k.update?.(dt, (k === this.now || k === this.load) && p.alive && !p.car);
    this.props.end(dt);
    this.makeWay();
    this.bits.update(dt, p.yaw, p.pitch);
    this.comic.update(dt, this.arena.fx.eye, p.yaw, p.pitch, this.lent.wide());
  }

  public dispose(): void {
    this.now?.rest?.();
    this.timers.length = 0;
    for (const k of this.all.values()) k.dispose?.();
    for (const x of this.show) x.dispose();
    this.comic.dispose();
    this.bits.dispose();
    this.props.dispose();
  }
}
