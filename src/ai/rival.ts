import * as THREE from 'three';
import { computeWeaponStats, GUNS, ODDITIES } from '../combat/ballistics';
import { T } from '../config/tuning';
import { callName, nextNames } from '../config/names';
import { OWN_GUNS, OwnGun, ownGun } from '../config/ownguns';
import { Damage, HitResult, Target, Team } from '../combat/targets';
import { GunRack, gunsAmong, PLAIN_GUNS, UNUSUAL } from '../entities/guns';
import { HOBBIES, Hobby, roomFor } from '../entities/hobby';
import { lookOf } from '../entities/look';
import { Habit, Outfit, Person, under } from '../entities/people';
import { Shape } from '../entities/robots';
import { cutAhead } from '../entities/wardrobe';
import { ComputedWeaponStats, GadgetId, WeaponBuild, WeaponPlatformId } from '../types/game';
import { EntityLight } from '../world/materials';
import type { Line } from '../config/lines';
import { Arena } from './arena';
import { angleBetween, Foe, Mode, rnd, turnTo } from './foe';
import { Mixup, wave } from './mixup';
import { around, Leisure, Nook, nook } from './pastime';
import { Track } from './senses';

const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const dir = new THREE.Vector3();

const pick = <X>(a: readonly X[]): X => a[Math.floor(Math.random() * a.length)];

/** The light on the arm. */
const MARK = { hostile: '#ff4a24', neutral: '#3fe08a' };
const markOf = (team: Team): string => MARK[team === 'neutral' ? 'neutral' : 'hostile'];

/** Rivals who hunt together. They share what they see and split up to come from two sides. */
export class Squad {
  public members: Rival[] = [];
  public truce = false;
  public betrayed = false;
  /** When they have time for themselves. */
  public readonly leisure = new Leisure();
  /** Whether they take the player for somebody else. */
  public readonly mixup = new Mixup(this);
  constructor(public team: Team) {}

  public alive(): Rival[] {
    return this.members.filter((m) => m.alive);
  }

  public turn(team: Team): void {
    this.team = team;
    for (const m of this.members) {
      m.team = team;
      m.person.mark(markOf(team));
      m.senses.tracks.clear();
    }
  }
}

/** Who comes next: what they will wear, and those who are being dressed or wait for their turn. */
const plans = new Map<string, Outfit>();
const waiting = new Map<string, { person: Person; ready: boolean }>();

function planOf(name: string): Outfit {
  let o = plans.get(name);
  if (!o) plans.set(name, (o = lookOf(name, 2 + Math.floor(Math.random() * 4), MARK.hostile)));
  return o;
}

/** People who come by name, not when it is their turn. */
const called = new Set<string>();
/** Somebody in particular will be needed: they are dressed first. */
export const expect = (name: string): void => void called.add(name);
/** Can this one, or else the next on the list, walk in without holding up the picture? */
export const dressed = (name = nextNames(1)[0]): boolean => !!waiting.get(name)?.ready;

/** Works on the next rivals for a moment in every picture, so that a squad can turn up in the middle of a fight without a stutter. */
export function dressAhead(rack: GunRack): void {
  const soon = [...called, ...nextNames(3)];
  if (soon.some((n) => rack.paint(n))) return;
  const name = soon.find((n) => !waiting.get(n)?.ready);
  if (!name) return;
  const w = waiting.get(name);
  if (w) w.ready = w.person.fit();
  else if (!plans.has(name)) planOf(name);
  else if (cutAhead(under(planOf(name)), 1.5)) waiting.set(name, { person: new Person(planOf(name), false, true), ready: false });
}

function comes(name: string, team: Team): Person {
  const w = waiting.get(name);
  const p = w?.person ?? new Person(planOf(name), false);
  while (w && !p.fit());
  waiting.delete(name);
  plans.delete(name);
  called.delete(name);
  p.mark(markOf(team));
  return p;
}

/** The gun that is this one's alone, or an ordinary one like it if they were robbed, with whatever parts they have found for it. `likes`: what else they would take. */
function gunOf(name: string, rack: GunRack, likes: WeaponPlatformId[] = []): WeaponBuild {
  const special = rack.ready();
  const unusual = gunsAmong(special);
  const here = (g: WeaponPlatformId): boolean => !UNUSUAL.includes(g) || unusual.includes(g);
  const mine = ownGun(name);
  const own = mine && here(mine.gun) ? mine : null;
  const platform = own?.gun ?? likes.find(here) ?? (unusual.length && Math.random() < 0.28 ? pick(unusual) : pick(special.includes('plain') && Math.random() < 0.6 ? PLAIN_GUNS : (['carbine74', 'vesper9', 'ferro308', 'kestrel12'] as const)));
  const gun: WeaponBuild = {
    platform,
    optic: platform === 'ferro308' || platform === 'farmhand30' ? 'scope4x' : pick(['iron', 'holo', 'holo'] as const),
    muzzle: pick(['flash', 'comp', 'suppressor'] as const),
    barrel: pick(['compact', 'standard', 'precision'] as const),
    mag: pick(['mag20', 'mag30', 'drum45'] as const),
    ammo: 'fmj',
    ...(own && !rack.robbed.includes(own.id) && { own: own.id })
  };
  // Now and then somebody has been to the wrong shop.
  const { odd } = GUNS[platform];
  if (odd && special.includes('oddities') && Math.random() < 0.3) {
    const place = pick(odd);
    Object.assign(gun, { [place]: pick(ODDITIES[place]) });
  }
  return gun;
}

/** Somebody in particular, who is not one of the lifters that come and go. */
export interface Somebody {
  /** Clothes, voice and face are found by it. */
  name: string;
  hp: number;
  shield: number;
  /** What they take when their own gun is not there: the first of these that is around in this raid. */
  guns: WeaponPlatformId[];
  /** Things that are certainly in their pack. */
  carries: string[];
}

/** How much of their attention is left for everything else while they do what they like best. */
const ABSORBED = 0.45;
/** Those who mean no harm let nobody come nearer unseen, or as near as this in front of them: metres. For so many seconds they stare. */
const COMPANY = { near: 3, ahead: 8, stare: 0.9 };
/** Seconds until somebody who has been caught remembers that there is a gun. */
const FRIGHT = 0.65;
/** Whoever sees them from farther away than this has not seen what they were doing. */
const PLAIN = 34;
/** How far a shout carries: metres. */
const SHOUTED = 46;
/** Whoever was robbed of their gun comes looking for the player: after so many seconds, and how near they come at first (metres). */
const HUNT = { after: 60, near: 12, far: 22 };

type Act = 'none' | 'cover' | 'hide' | 'peek' | 'flank' | 'push' | 'retreat' | 'heal' | 'throw';

/** Another lifter with a gun, a pack and a plan. */
export class Rival extends Foe {
  public readonly person: Person;
  public readonly reach = 1.25;
  public readonly call: string;
  /** The gun there is only one of, unless it was taken off them. */
  public readonly own: OwnGun | null;
  /** How high their voice is: 1 as it was recorded. */
  public pitch = 1;
  /** Some have something silly on their belt. Once it is thrown, it is gone. */
  public gadget: GadgetId | null = null;
  /** Sits or stands where it was put, until something disturbs it. */
  public settled = false;
  private stats: ComputedWeaponStats;
  private act: Act = 'none';
  private actTime = 0;
  private spot = new THREE.Vector3();
  private stand = new THREE.Vector3();
  private high = false;
  private mag: number;
  private reloading = 0;
  private shotWait = 0;
  private burst = 0;
  private pause = 0;
  private crouch = 0;
  private aim = false;
  private healed = 0;
  private grenadeWait = rnd(5, 11);
  private scared = 0;
  private aimPitch = 0;
  private steps = 0;
  private goalSpot: THREE.Vector3 | null = null;
  private skill = rnd(0.9, 1.25);
  /** Getting up: seconds left, and the free place next to the chair. */
  private rising = 0;
  private free = new THREE.Vector3();
  /** What they do when they think nobody is looking, the place for it, and what still lies around from the last time. */
  private hobby: Hobby | null = null;
  private nook: Nook | null = null;
  private litter: Hobby[] = [];
  /** The last time for themselves they made use of, and seconds until they look for a place again, or give up the one they have found. */
  private round = 0;
  private seek = 0;
  /** Seconds left to stare at somebody who should not have seen this. */
  private stare = 0;
  /** Has been caught before. Nobody makes the same excuse twice. */
  private excused = false;
  /** Seconds that they still need for what they are saying, and how far the hand is up that says hello. */
  public speaks = 0;
  private hello = 0;

  constructor(
    arena: Arena,
    rack: GunRack,
    public readonly squad: Squad,
    public readonly who?: Somebody
  ) {
    super(
      { name: who?.name ?? 'Lifter', hp: who?.hp ?? 170, shield: who?.shield ?? 90, radius: 0.36, tall: 1.75, wide: 0.6, senses: { sight: 48, cone: 1.0, near: 3.5, quick: 0.5, ears: 1 } },
      squad.team,
      arena
    );
    squad.members.push(this);
    this.call = who?.name ?? callName();
    this.person = comes(this.call, squad.team);
    const build = gunOf(this.call, rack, who?.guns);
    this.own = OWN_GUNS[build.own ?? ''] ?? null;
    this.stats = computeWeaponStats(build);
    this.mag = this.stats.magCapacity;
    this.person.hold(rack.assemble(build, this.person.light));
    if (!who && rack.has('gadgets') && Math.random() < 0.38) this.gadget = pick(['banana', 'duck']);
    this.roam = 40;
    arena.scene.add(this.person.root);
  }

  public get name(): string {
    return this.call ?? 'Lifter';
  }

  protected entityLight(): EntityLight {
    return this.person.light;
  }

  public center(out: THREE.Vector3): THREE.Vector3 {
    const h = this.hobby;
    return h?.on ? h.above(this.pos, h.heights.middle, out) : out.copy(this.pos).setY(this.pos.y + (1.15 - 0.4 * this.crouch) * this.body.scale.y);
  }

  public aimAt(out: THREE.Vector3): THREE.Vector3 {
    return this.center(out);
  }

  public eye(out: THREE.Vector3): THREE.Vector3 {
    const h = this.hobby;
    return h?.on ? h.above(this.pos, h.heights.eye, out) : out.copy(this.pos).setY(this.pos.y + (1.62 - 0.55 * this.crouch) * this.body.scale.y);
  }

  public shapes(): Shape[] {
    return this.person.shapes();
  }

  protected pace(): number {
    return 4.4;
  }

  protected accel(): number {
    return 11;
  }

  /** Puts it on a chair, or anywhere else, with something to do. */
  public settle(at: THREE.Vector3, yaw: number, habit: Habit): void {
    this.place(at, yaw);
    this.settled = true;
    this.person.stowed = true;
    this.person.habit(habit);
  }

  /** Off the chair, if there is one, and away from whatever they were doing. */
  public getUp(): void {
    this.startle();
    if (!this.settled) return;
    this.settled = false;
    this.person.stowed = false;
    this.person.habit(null);
    this.arena.nav.snap(this.free.copy(this.pos), this.spec.wide);
    this.rising = 0.4;
    this.stunned = Math.max(this.stunned, this.rising);
  }

  /** Does what only they do when nobody is looking. */
  public get absorbed(): boolean {
    return !!this.hobby?.on;
  }

  /** Lets go of everything, and reaches for the gun. */
  private startle(): void {
    if (!this.hobby?.on) return;
    this.hobby.drop(this.alive);
    this.part();
    this.stunned = Math.max(this.stunned, FRIGHT);
  }

  private part(): void {
    this.nook = null;
    this.stare = 0;
    this.senses.keen = 1;
  }

  public daze(seconds: number): void {
    this.startle();
    super.daze(seconds);
  }

  public toss(dir: THREE.Vector3, push: number, up = 0): void {
    this.startle();
    super.toss(dir, push, up);
  }

  protected search(dt: number, t: Track, hurry?: number): void {
    // It is worth a look. Everything is put away first.
    if (this.hobby?.on) {
      this.hobby.pack();
      this.part();
    }
    super.search(dt, t, hurry);
  }

  protected move(dt: number): void {
    if (this.settled) return;
    if (this.absorbed) {
      this.vel.set(0, 0, 0);
      return;
    }
    if (this.rising > 0) {
      this.pos.lerp(this.free, Math.min(1, dt / this.rising));
      this.rising -= dt;
      this.vel.set(0, 0, 0);
      return;
    }
    super.move(dt);
  }

  private setAct(a: Act): void {
    this.act = a;
    this.actTime = 0;
    this.stop();
  }

  private say(line: Line): void {
    this.arena.say(this, line);
  }

  public talk(seconds: number): void {
    this.speaks = seconds;
    this.person.talk(seconds);
  }

  /** On the way through the valley, without a care. */
  public get idle(): boolean {
    return this.alive && this.mode === 'patrol';
  }

  /** Those are the clothes of somebody they know. Nobody who has just been caught at something says hello, though. */
  protected mistakes(t: Track): boolean {
    const { arena, squad } = this;
    return t.target === arena.player && squad.mixup.begin(arena, t.visible && t.grudge < 1 && !this.absorbed && !this.who);
  }

  protected onMode(to: Mode, from: Mode): void {
    this.setAct('none');
    const h = this.hobby;
    if (!h && to !== 'patrol') this.nook = null;
    if (h?.on && (to === 'look' || to === 'patrol')) {
      // They freeze in the middle of it and stare. Perhaps it was nothing: then they carry on.
      h.stop(to === 'look' ? this.track!.last : null);
      if (to === 'look') this.arena.sound.play('scratch', this.pos, 0.7, 0.85);
      return;
    }
    // Nobody has a joke left when they are hit, or when their friend has just gone down.
    const well = this.hp + this.shield > this.maxHp + this.maxShield - 1 && this.squad.members.every((m) => m.alive || m.deadFor > 4);
    const busted = !!h?.on && !this.excused && well && this.pos.distanceTo(this.arena.player.pos) < PLAIN;
    this.getUp();
    this.aim = to === 'fight';
    if (to === 'fight') this.squad.leisure.end();
    if (to === 'fight' && from !== 'search') {
      const about = this.track?.target;
      if (about === this.arena.player && busted) this.excuse();
      else this.say(about?.team === 'wardens' ? 'robot' : about === this.arena.player ? 'meet' : 'fight');
    } else if (to === 'look') this.say('look');
    else if (to === 'search') this.say('lost');
    if (to !== 'fight') {
      this.crouch = 0;
      this.arena.tokens.drop(this.id);
    }
  }

  private excuse(): void {
    if (this.excused) return;
    this.excused = true;
    this.say('caught');
    this.arena.busted(this);
    // And then there is this gun.
    if (this.arena.owes(this.call)) this.say('meet');
  }

  /** The player has their gun. Whoever meant no harm until now thinks again. */
  public claim(): void {
    if (!this.alive || this.team !== 'neutral') return;
    const { player } = this.arena;
    this.squad.turn('hostile');
    for (const m of this.squad.alive()) m.senses.know(player, player.pos, 40);
  }

  /** The player calls out to them. So they have been seen, and those who mean harm know where to look. */
  public hail(): void {
    if (this.squad.truce) return;
    this.startle();
    const { player } = this.arena;
    this.senses.hear(player.pos, SHOUTED, player);
  }

  /** On the way through the valley: with the others, or for a moment on their own. */
  protected patrol(dt: number): void {
    this.aim = false;
    if (this.settled) return;
    const { leisure, members } = this.squad;
    if (this.squad.alive()[0] === this && (leisure.on || members.every((m) => !m.alive || (m.idle && !m.settled)))) leisure.update(dt, () => this.inView());
    // Whoever is taken for a friend is looked at, unless there is something better to do.
    if (this.squad.mixup.near && !this.absorbed) this.face(this.arena.player.pos, 6, dt);
    else if (!this.play(dt)) this.wander(dt);
    // Patches up in quiet moments.
    if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + 4 * dt);
    this.shield = Math.min(this.maxShield, this.shield + 9 * dt);
    if (this.mag < this.stats.magCapacity && this.reloading <= 0 && !this.absorbed) this.startReload();
  }

  /** Could the player see them now? */
  public inView(): boolean {
    const { player, solids } = this.arena;
    const { x, y, z } = player.pos;
    this.eye(v0);
    return player.alive && v0.distanceTo(player.pos) < 60 && solids.clear(x, y + 1.6, z, v0.x, v0.y, v0.z);
  }

  /** When they have time for themselves. True while that keeps them busy. */
  private play(dt: number): boolean {
    const h = this.hobby;
    const { leisure, members } = this.squad;
    if (h) {
      if (!h.on) return true;
      this.yaw = turnTo(this.yaw, h.yaw, 3 * dt);
      this.company(h, dt);
      // Time to go on. If the other one is in a fight, there will be a call in a moment.
      if (h.on && !leisure.on && members.every((m) => m.mode !== 'fight')) {
        h.pack();
        this.part();
      }
      return true;
    }
    if (!leisure.on || this.round === leisure.round || !HOBBIES[this.call]) {
      this.nook = null;
      return false;
    }
    this.seek -= dt;
    if (this.seek <= 0) {
      // Nothing found, or they never got there.
      this.nook = this.nook ? null : nook(this.arena, this.pos, roomFor(this.call), this.post, members.flatMap((m) => m.nook ?? []));
      this.seek = this.nook ? 12 : 0.4;
    }
    const n = this.nook;
    if (!n) return false;
    v0.subVectors(n.at, this.pos).setY(0);
    const far = v0.length();
    if (far > 0.75) this.walkTo(dt, n.at, 2.3);
    else {
      this.want.copy(v0.multiplyScalar(Math.min(5, 1.4 / (far + 0.01))));
      this.yaw = turnTo(this.yaw, n.yaw, 5 * dt);
      if (far < 0.07 && Math.abs(angleBetween(this.yaw, n.yaw)) < 0.04 && this.reloading <= 0) this.begin(n);
    }
    return true;
  }

  private begin(n: Nook): void {
    const { root } = this.person;
    this.round = this.squad.leisure.round;
    this.stop();
    this.vel.set(0, 0, 0);
    this.yaw = n.yaw;
    root.position.copy(this.pos);
    root.rotation.set(0, n.yaw, 0);
    this.hobby = new Hobby(this.person, HOBBIES[this.call], around(this.arena));
    this.hobby.begin();
    this.senses.keen = ABSORBED;
  }

  /** Those who mean no harm to the player do not look out for them. But at some point they notice. Friends may watch. */
  private company(h: Hobby, dt: number): void {
    const { player, solids, sound } = this.arena;
    if (this.stare > 0) {
      this.stare -= dt;
      if (this.stare > 0) return;
      this.startle();
      this.excuse();
      return;
    }
    if (this.team !== 'neutral' || this.squad.truce) return;
    const { x, y, z } = player.pos;
    const d = this.pos.distanceTo(player.pos);
    if (!player.alive || d > COMPANY.ahead) return;
    if (d > COMPANY.near && Math.abs(angleBetween(h.yaw, Math.atan2(x - this.pos.x, z - this.pos.z))) > 0.9) return;
    this.eye(v0);
    if (!solids.clear(x, y + 1.6, z, v0.x, v0.y, v0.z)) return;
    this.stare = COMPANY.stare;
    h.stop(player.pos);
    sound.play('scratch', this.pos, 0.7, 0.85);
  }

  /** Walks from place to place, looks into cases, waits for the others. */
  private wander(dt: number): void {
    const lead = this.squad.alive()[0];
    const mate = this.squad.members.find((m) => m !== this && m.alive && m.nook);
    if (lead === this && mate) {
      // Watches what the others are up to.
      this.face(mate.pos, 2, dt);
    } else if (lead && lead !== this) {
      const side = this.id % 2 ? 1 : -1;
      v0.set(lead.pos.x - Math.sin(lead.yaw) * 2.6 + Math.cos(lead.yaw) * 1.8 * side, lead.pos.y, lead.pos.z - Math.cos(lead.yaw) * 2.6 - Math.sin(lead.yaw) * 1.8 * side);
      const d = Math.hypot(v0.x - this.pos.x, v0.y - this.pos.y, v0.z - this.pos.z);
      if (d > 2.2) this.walkTo(dt, v0, d > 7 ? 4.6 : 2.4);
      else this.yaw = turnTo(this.yaw, lead.yaw + side * 0.8 * Math.sin(this.modeTime * 0.5), 1.4 * dt);
    } else {
      if (!this.goalSpot) {
        this.timer -= dt;
        this.yaw += Math.sin(this.modeTime * 0.8 + this.id) * 0.7 * dt;
        if (this.timer <= 0) {
          const { time, player } = this.arena;
          const hunts = time > HUNT.after && player.alive && this.squad.alive().some((m) => this.arena.owes(m.call));
          this.goalSpot = hunts ? this.stroll(player.pos, HUNT.near, HUNT.far, 0.8) : this.stroll(this.pos, 14, this.roam, this.post ? 0.6 : 0.8);
          this.timer = rnd(2, 6);
        }
      } else if (this.walkTo(dt, this.goalSpot, 2.3)) this.goalSpot = null;
    }
  }

  private startReload(): void {
    if (this.reloading > 0) return;
    this.reloading = this.stats.reloadSec * 1.15;
    this.arena.sound.play('reload', this.pos, 0.5);
    if (this.mode === 'fight') this.say('load');
  }

  /** How near it comes when it pushes. A flame does not reach far. */
  private get close(): number {
    const g = GUNS[this.gunId()];
    return g.fires === 'flame' ? g.reach * 0.65 : 11;
  }

  private decide(t: Track): void {
    const A = this.arena;
    const nav = A.nav;
    const mates = this.squad.alive().filter((m) => m !== this);
    const health = (this.hp + this.shield) / (this.maxHp + this.maxShield);
    const d = this.pos.distanceTo(t.last);
    const taken = mates.map((m) => m.spot);
    if (health < 0.42 && this.healed < 2) {
      const c = nav.findCover(this.pos, t.last, 20, Math.min(26, d + 3), taken);
      if (c) {
        this.spot.copy(c);
        this.say('hurt');
        this.setAct('retreat');
        return;
      }
    }
    if (this.grenadeWait <= 0 && !t.visible && t.unseen > 0.8 && t.unseen < 7 && d > 8 && d < 26 && (t.target !== A.player || A.tokens.take('grenade', this.id, 6, A.time))) {
      this.setAct('throw');
      this.say('boom');
      return;
    }
    const holding = mates.some((m) => m.act === 'peek' || m.act === 'hide');
    const weak = t.target === A.player && (A.player as Target & { busy?: boolean }).busy;
    if ((this.close < 11 && d > this.close) || (weak && d < 24 && Math.random() < 0.7) || (t.unseen > 2.4 && Math.random() < 0.6)) {
      this.say('push');
      this.setAct('push');
      return;
    }
    if (holding && Math.random() < 0.65 && t.target.team !== 'wardens') {
      const a = Math.atan2(this.pos.x - t.last.x, this.pos.z - t.last.z) + (this.id % 2 ? 1 : -1) * rnd(1.2, 1.9);
      const r = Math.min(15, Math.max(8, d));
      this.spot.set(t.last.x + Math.sin(a) * r, t.last.y, t.last.z + Math.cos(a) * r);
      nav.snap(this.spot, 0.7);
      this.say('flank');
      this.setAct('flank');
      return;
    }
    const like = GUNS[this.gunId()].foe.like;
    const c = nav.findCover(this.pos, t.last, 13, 5, taken, (p) => Math.abs(Math.hypot(p.x - t.last.x, p.z - t.last.z) - like) * 0.45);
    if (c) {
      this.spot.copy(c);
      this.setAct('cover');
      return;
    }
    // Nothing to hide behind: strafe.
    const a = Math.atan2(this.pos.x - t.last.x, this.pos.z - t.last.z) + rnd(-0.8, 0.8);
    this.spot.set(t.last.x + Math.sin(a) * like, t.last.y, t.last.z + Math.cos(a) * like);
    nav.snap(this.spot, 0.7);
    this.setAct('peek');
    this.stand.copy(this.spot);
    this.high = true;
  }

  protected fight(dt: number, t: Track): void {
    const A = this.arena;
    this.actTime += dt;
    this.grenadeWait -= dt;
    this.scared = Math.max(0, this.scared - dt);
    if (this.reloading <= 0 && this.mag <= 0) this.startReload();
    const d = this.pos.distanceTo(t.last);
    let crouch = 0;
    let sprint = false;
    this.aim = true;
    switch (this.act) {
      case 'none':
        this.decide(t);
        break;
      case 'cover': {
        const left = Math.hypot(this.spot.x - this.pos.x, this.spot.z - this.pos.z);
        sprint = left > 6;
        if (this.walkTo(dt, this.spot, sprint ? 6.4 : 4.8, !t.visible || sprint)) this.arrive(t);
        else if (!sprint) this.face(t.last, 8, dt);
        this.aim = !sprint;
        if (!sprint && t.visible) this.shoot(dt, t, 2.2);
        if (this.actTime > 6) this.setAct('none');
        break;
      }
      case 'hide':
        crouch = 1;
        this.face(t.last, 6, dt);
        if (this.mag < this.stats.magCapacity * 0.45) this.startReload();
        if (this.reloading <= 0 && this.actTime > this.pause) {
          const c = A.nav.covered(this.pos, t.last);
          if (!c || this.scared > 1.4) {
            this.setAct('none');
            break;
          }
          this.high = c === 2;
          this.stand.copy(this.pos);
          if (this.high) this.sideStep(t);
          this.setAct('peek');
          this.burst = 0;
          this.shotWait = rnd(0.25, 0.5);
        }
        break;
      case 'peek': {
        const off = Math.hypot(this.stand.x - this.pos.x, this.stand.z - this.pos.z);
        if (off > 0.5) this.walkTo(dt, this.stand, 3.4, false);
        this.face(t.last, 9, dt);
        this.shoot(dt, t, 1);
        if (this.scared > 1.2 || this.mag <= 0 || this.actTime > rnd(2.2, 3.4)) {
          this.pause = rnd(0.5, 1.5);
          // Back behind it, or on to the next place.
          if (Math.random() < 0.55) this.setAct('none');
          else {
            this.setAct('cover');
          }
        }
        break;
      }
      case 'flank':
      case 'push': {
        const to = this.act === 'push' ? t.last : this.spot;
        const there = this.walkTo(dt, to, this.act === 'push' ? 4.6 : 6.2, !t.visible, this.act === 'flank' ? { p: t.last, r: 13, cost: 4 } : undefined);
        sprint = this.act === 'flank' && !t.visible;
        this.aim = !sprint;
        if (t.visible) {
          this.face(t.last, 8, dt);
          this.shoot(dt, t, 1.5);
        }
        if (there || (t.visible && d < (this.act === 'push' ? this.close : 11) && this.actTime > 1.2) || this.actTime > 7) {
          this.stand.copy(this.pos);
          this.setAct(t.visible ? 'peek' : 'none');
        }
        break;
      }
      case 'retreat':
        sprint = true;
        this.aim = false;
        // Whoever comes after them had better look where they step.
        if (this.gadget === 'banana' && this.actTime > 0.35 && d < 18) {
          this.gadget = null;
          v2.subVectors(t.last, this.pos).setY(0).normalize();
          A.gadgets.rival(this, 'banana', v1.copy(this.pos).setY(this.pos.y + 1), v2.multiplyScalar(1.6).add(this.pos));
        }
        if (this.walkTo(dt, this.spot, 6.6) || this.actTime > 7) {
          this.setAct('heal');
          this.person.gesture('heal', 2.8);
          A.sound.play('heal', this.pos, 0.6);
        }
        break;
      case 'heal':
        crouch = 1;
        this.aim = false;
        if (this.actTime > 2.8) {
          this.healed++;
          this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.6);
          this.shield = Math.min(this.maxShield, this.shield + this.maxShield * 0.6);
          this.setAct('none');
        }
        break;
      case 'throw':
        this.aim = false;
        this.face(t.last, 9, dt);
        if (this.actTime < dt * 1.5) this.person.gesture('throw', 1.1);
        if (this.actTime > 0.62 && this.grenadeWait <= 0) {
          this.grenadeWait = rnd(13, 20);
          if (this.gadget === 'duck') {
            this.gadget = null;
            A.gadgets.rival(this, 'duck', this.person.bone('hand_r', v1), t.last);
          } else this.throwAt(t.last);
        }
        if (this.actTime > 1.15) this.setAct('none');
        break;
    }
    this.crouch += (crouch - this.crouch) * (1 - Math.exp(-9 * dt));
    this.person.sprinting = sprint;
  }

  private arrive(t: Track): void {
    this.pause = rnd(0.2, 0.7);
    this.setAct(this.arena.nav.covered(this.pos, t.last) ? 'hide' : 'peek');
    this.stand.copy(this.pos);
  }

  /** From behind something tall: one step out, to whichever side has a view. */
  private sideStep(t: Track): void {
    const s = this.arena.solids;
    v0.set(t.last.x - this.pos.x, 0, t.last.z - this.pos.z).normalize();
    const first = Math.random() < 0.5 ? 1 : -1;
    for (const k of [first, -first]) {
      for (const far of [0.9, 1.5]) {
        const x = this.pos.x + v0.z * k * far;
        const z = this.pos.z - v0.x * k * far;
        const y = s.height(x, z, this.pos.y) + 1.5;
        if (y < this.pos.y + 0.7 || !s.free(x, z, 0.35, y - 1.5)) continue;
        if (s.clear(x, y, z, t.last.x, t.last.y + 1.2, t.last.z)) {
          this.stand.set(x, y - 1.5, z);
          return;
        }
      }
    }
  }

  private throwAt(p: THREE.Vector3): void {
    this.person.bone('hand_r', v1);
    const long = 0.95 + this.pos.distanceTo(p) * 0.018;
    v2.set(p.x + rnd(-1, 1), p.y + 0.2, p.z + rnd(-1, 1)).sub(v1).divideScalar(long);
    v2.y += 0.5 * 13 * long;
    const speed = v2.length();
    this.arena.shoot({ from: this, at: v1, dir: v2.divideScalar(speed), speed, damage: 0, pen: 40, shield: 1, armor: 1, color: '#ffb060', size: 0.06, kind: 'grenade', fuse: 2.5, burst: { r: 5, damage: 62 * T.foeDamage.v } });
    this.arena.sound.play('throw', this.pos, 0.7);
  }

  /** Short bursts. The first shots miss; staying in the open makes them better. */
  private shoot(dt: number, t: Track, loose: number): void {
    this.shotWait -= dt;
    const id = this.gunId();
    const g = GUNS[id];
    if (this.burst > 0) this.person.gun!.spin = 1;
    if (!t.visible || this.reloading > 0 || this.mag <= 0 || this.shotWait > 0) return;
    const A = this.arena;
    if (Math.abs(angleBetween(this.yaw, Math.atan2(t.last.x - this.pos.x, t.last.z - this.pos.z))) > 0.3) return;
    if (this.burst <= 0) {
      const short = g.fires === 'arc' || g.fires === 'flame';
      if (short && this.pos.distanceTo(t.last) > g.reach) return;
      if (t.target === A.player && !A.tokens.take('ranged', this.id, 1.3, A.time)) {
        this.shotWait = 0.35;
        return;
      }
      this.burst = g.foe.burst[0] + Math.floor(Math.random() * (g.foe.burst[1] - g.foe.burst[0] + 1));
      if (g.up || short) {
        // One hears it coming.
        this.shotWait = g.spinUp ?? 0.4;
        A.sound.play(g.up ?? (g.fires === 'arc' ? 'zap-jump' : 'sizzle'), this.pos, 1, g.fires === 'arc' ? 0.6 : 1);
        return;
      }
    }
    this.burst--;
    this.mag -= g.volley ?? 1;
    this.shotWait = this.burst > 0 ? Math.max(g.spinUp ? 0.06 : 0.085, this.stats.fireInterval) : rnd(0.45, 1.1) * g.foe.rest;
    this.person.muzzle(v1);
    const speed = g.fires === 'blade' ? 25 : g.fires === 'dart' ? 45 : 125;
    this.lead(t, speed, v1, v2, 0.85);
    const v = Math.hypot(t.target.vel.x, t.target.vel.z);
    const miss = ((0.022 + 0.085 * Math.exp(-t.watched / 0.8) + v * 0.0034 + this.scared * 0.03) * loose) / (T.foeAim.v * this.skill * A.skill);
    const k = miss + (g.pellets > 1 ? 0.045 : 0);
    // A barrel that makes three shots out of one round makes weaker ones.
    const split = this.stats.pellets / (g.pellets * (g.volley ?? 1));
    for (let i = 0; i < this.stats.pellets; i++) {
      dir.subVectors(v2, v1).normalize();
      dir.x += rnd(-k, k);
      dir.y += rnd(-k, k) * 0.7;
      dir.z += rnd(-k, k);
      dir.normalize();
      if (g.fires === 'bullet') A.shoot({ from: this, at: v1, dir, speed, damage: (g.foe.hit * T.foeDamage.v) / split ** 0.75, pen: this.stats.penPower, shield: 1, armor: 1, color: '#ffd27a', size: 0.05, sticks: id === 'riveter' });
    }
    if (g.fires === 'beam') {
      // It takes its time, and does the rest by itself.
      A.arsenal.rival(this, id, v1, v2, dir, t.target);
      return;
    }
    this.person.recoil(g.fires === 'flame' ? 0.05 : 0.8);
    if (g.fires !== 'flame') A.sound.shot(id, this.stats.suppressed, v1);
    A.noise(this.pos, this.stats.noiseRadius * 0.75, this, this.stats.suppressed ? 'quiet' : 'shot');
    if (g.fires !== 'bullet' || g.volley) A.arsenal.rival(this, id, v1, v2, dir, t.target);
    A.oddities.rival(this, this.person.gun!.build, v1, dir);
    if (g.fires !== 'bullet') return;
    A.fx.muzzle(v1, dir, g.volley ? 1.8 : 0.9, this.stats.suppressed);
    if (!g.volley && !g.caseless) A.fx.shell(this.person.ejector(v3), v0.set(Math.cos(this.yaw) * -2, 1.6, Math.sin(this.yaw) * 2), g.pellets > 1);
  }

  private gunId(): WeaponBuild['platform'] {
    return this.person.gun!.build.platform;
  }

  protected zoneFactor(d: Damage): { k: number; feel: HitResult['feel'] } {
    if (d.kind === 'fire') return { k: 1, feel: 'flesh' };
    const plate = d.pen >= 28 ? 1 : 0.6;
    if (d.zone === 'head') return { k: 2.1 * plate, feel: 'weak' };
    if (d.zone === 'leg') return { k: 0.75, feel: 'flesh' };
    return { k: plate, feel: plate < 1 ? 'plate' : 'flesh' };
  }

  protected onZone(d: Damage, dealt: number): string | undefined {
    const A = this.arena;
    this.scared = Math.min(2.5, this.scared + 0.5 + dealt * 0.012);
    this.person.hit(d.dir, Math.min(1.2, 0.3 + dealt * 0.012));
    // Whoever wears the reception's bell gets rung.
    if (d.zone === 'head' && this.person.outfit.dress.pieces.includes('bell')) A.sound.play('bell', this.pos, 0.9, 2.2);
    if (d.from === A.player && this.team === 'neutral') {
      this.squad.betrayed = this.squad.truce || this.squad.mixup.on;
      this.squad.turn('hostile');
      this.say(this.squad.betrayed ? 'cross' : 'fight');
      for (const m of this.squad.members) m.senses.know(A.player, A.player.pos, 40);
    }
    for (const m of this.squad.alive()) if (d.from && m !== this) m.senses.know(d.from, d.from.pos, 5);
    return undefined;
  }

  protected stagger(): void {
    this.stunned = 0.3;
    this.shotWait = Math.max(this.shotWait, 0.5);
  }

  /** The gun is taken out of their hands. */
  public disarm(): void {
    const g = this.person.gun;
    this.person.hold(null);
    (g?.body.material as THREE.Material | undefined)?.dispose();
  }

  protected onDeath(by: Target | null): void {
    const A = this.arena;
    this.startle();
    this.person.act_('death', undefined, true);
    A.sound.play('fallen', this.pos, 0.8);
    A.bagAt(this.pos.clone(), this.call, this.person.gun!.build, this.person.outfit.worn, this.who?.carries, this.gadget);
    const mate = this.squad.alive()[0];
    this.say('last');
    mate?.say('mate');
    void by;
  }

  public update(dt: number): void {
    if (this.alive && this.reloading > 0) {
      this.reloading -= dt;
      this.person.reload = Math.max(0, 1 - this.reloading / (this.stats.reloadSec * 1.15));
      if (this.reloading <= 0) {
        this.person.reload = -1;
        this.mag = this.stats.magCapacity;
      }
    }
    if (this.mode !== 'fight') this.person.sprinting = false;
    this.speaks -= dt;
    if (this.squad.mixup.on && this.squad.alive()[0] === this) this.squad.mixup.update(dt, this.arena);
    // Whatever stops them ends it: a snowman does not knit.
    if (this.stunned > 0) this.startle();
    super.update(dt);
  }

  public draw(dt: number): void {
    const p = this.person;
    const h = this.hobby;
    // Too far away for anything to move.
    if (h && !dt) return;
    const v = Math.hypot(this.vel.x, this.vel.z);
    p.root.position.copy(this.pos);
    p.root.rotation.y = this.yaw;
    // Whoever is carried off into the sky still tries to run.
    p.speed = this.alive ? v : this.carried ? 2.8 : 0;
    p.moveAngle = v > 0.2 ? angleBetween(this.yaw, Math.atan2(this.vel.x, this.vel.z)) : 0;
    p.crouch = this.crouch;
    p.aiming = this.alive && this.aim && this.reloading <= 0;
    const t = this.track;
    let pitch = 0;
    if (t && this.aim) pitch = Math.atan2(t.last.y - this.pos.y + (t.target.team === 'wardens' ? 0 : 0.1), Math.max(1, Math.hypot(t.last.x - this.pos.x, t.last.z - this.pos.z)));
    this.aimPitch += (pitch - this.aimPitch) * (1 - Math.exp(-8 * dt));
    p.pitch = this.aimPitch;
    h?.before(dt, this.pos, this.yaw);
    const hi = !h && this.alive && this.stunned <= 0 && this.squad.mixup.greets(this) ? 1 : 0;
    if (hi || this.hello) {
      this.hello = hi || this.hello > 0.02 ? this.hello + (hi - this.hello) * (1 - Math.exp(-8 * dt)) : 0;
      wave(p, this.modeTime, this.hello);
    }
    p.update(dt);
    h?.after(dt);
    if (h?.over) {
      this.hobby = null;
      this.litter.push(h);
    }
    if (this.litter.length) {
      for (const x of this.litter) if (x !== h) x.after(dt);
      this.litter = this.litter.filter((x) => !x.gone);
    }
    if (this.alive && v > 0.6) {
      this.steps -= dt * v;
      if (this.steps <= 0) {
        this.steps = p.sprinting ? 2.4 : v > 3 ? 1.9 : 1;
        const loud = p.sprinting ? 16 : v > 3 ? 10 : 5;
        if (this.pos.distanceTo(this.arena.player.pos) < 22) this.arena.sound.foot(this.arena.solids.underfoot(this.pos.x, this.pos.z, this.pos.y), v > 3 ? 0.5 : 0.25, this.pos);
        this.arena.noise(this.pos, loud, this, 'steps');
      }
    }
  }

  public get body(): THREE.Object3D {
    return this.person.root;
  }

  public detail(step: number, hidden: boolean): void {
    this.person.detail(step, hidden);
    if (this.hobby) this.hobby.ground.visible = this.body.visible;
  }

  public dispose(): void {
    for (const x of [this.hobby, ...this.litter]) x?.dispose();
    this.person.dispose();
  }
}
