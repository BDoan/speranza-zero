import * as THREE from 'three';
import { Foe, rnd } from '../ai/foe';
import type { Rival } from '../ai/rival';
import type { Warden } from '../ai/wardens';
import { T } from '../config/tuning';
import type { Player } from '../engine/player';
import { Person } from '../entities/people';
import { MachineKind } from '../entities/robots';
import { Act, Bits, breathe, crumbs, Curtains, curve, drilled, puff, roses, smoulder, spiral, surprise, toot, Vane } from '../fx/oddities';
import { OddId, WeaponBuild } from '../types/game';
import { Surface } from '../world/solids';
import { computeWeaponStats, GUNS, oddOn } from './ballistics';
import type { Ground, Sign } from './kit';
import { Damage, enemies, firstTarget, HitResult, Target } from './targets';

const RAD = Math.PI / 180;
/** Weathercock: metres within which it smells somebody and within which it crows, seconds between two crows. */
const COCK = { smells: 60, crows: 15, rest: 14 };
/** Good Seats: seconds that somebody stays on the stage, and how much harder shots hit them there. */
const SEATS = { act: 8, star: 1.1 };
/** Crystal Ball: degrees by which it talks a shot round. */
const CHARM = 8;
/** Loudmouth: metres, half the width of its cone, metres a second that one second of shots shoves, the most for one shot. */
const HORN = { far: 8, wide: 35 * RAD, push: 24, most: 9.5 };
/** Bad Breath: metres, half the width, the share of the shot's force, and what burns on: damage a second, seconds. */
const BREATH = { far: 6, wide: 15 * RAD, share: 0.3, burn: 9, long: 3 };
/** Trombone: how much harder each hit in a row makes the next one, how many count, seconds until the tune is forgotten. */
const TUNE = { step: 0.06, top: 12, rest: 6 };
/** Corkscrew: metres of wall, what is left of the force behind somebody and behind a wall, how often. */
const DRILL = { wall: 0.5, body: 0.85, stone: 0.7, times: 5, far: 90 };
/** Goldfish Bowl: how often the fish forgets a shot. */
const FORGETS = 0.25;
/** Piggy Bank: what it pays for whom. */
const PAYS: Record<MachineKind | 'lifter', number> = { skitter: 40, shrike: 90, cinder: 90, wrecker: 90, mauler: 300, bulwark: 300, lifter: 120 };
/** Jack-in-the-box: how far his last round bursts, and how hard. */
const POP = { r: 4.5, damage: 115 };
/** Lunchbox: health in a full one. */
const LUNCH = 12;

/** "Pop! Goes the Weasel", for as many rounds as there are in the box; the last one is the pop. In half tones from C. */
const WEASEL = [0, 0, 2, 2, 4, 7, 4, 0, -5, 0, 0, 2, 2, 4, 0, -5, 0, 0, 2, 2, 4, 7, 4, 0, 9];
/** …and the end of the song, while somebody winds him up again. */
const GOES = [2, 5, 4, 0];
/** The scale that the trombone climbs. */
const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19];
const pitch = (half: number): number => 2 ** (half / 12);

const c = new THREE.Vector3();
const e = new THREE.Vector3();
const way = new THREE.Vector3();
const at = new THREE.Vector3();

/** Hurts somebody whom a bullet has met. `force`: what is left of it. */
export type Land = (point: THREE.Vector3, dir: THREE.Vector3, target: Target, zone: string, far: number, force: number) => void;

/** What the raid lends to the odd parts. */
export interface Hands {
  /** Shows and counts a hit. */
  seen(d: Damage, t: Target, r: HitResult): void;
  /** Puts scrap into the player's pocket. */
  pay(n: number): void;
  tell(text: string): void;
  land: Land;
  /** Blows grenades back where they came from. */
  blow(from: THREE.Vector3, dir: THREE.Vector3, far: number, wide: number): void;
}

/** Somebody who has been seen through the opera glasses. */
interface Star {
  t: Target;
  /** Seconds until the curtain falls, and how far it is open. */
  left: number;
  open: number;
  /** Something stands before them; seconds until the next look. */
  veiled: boolean;
  peek: number;
}

/**
 * What the odd parts of a gun do: the player's, and a little of it for rivals. Everything that only changes a
 * number is in ballistics.ts. One for each raid.
 */
export class Oddities {
  private on: ReadonlySet<OddId> = new Set();
  private readonly bits: Bits;
  private vane: Vane | null = null;
  private curtains: Curtains | null = null;
  /** The shot that is just leaving the gun: whether it has met somebody, and where it has ended. */
  private met = false;
  private readonly end = new THREE.Vector3();
  /** Hits in a row, and how long they still count. */
  private row = 0;
  private rowFor = 0;
  /** Everybody who is on the stage, and everybody who burns. */
  private stage = new Map<number, Star>();
  private burning = new Map<number, { t: Target; left: number; wait: number }>();
  private prey = new THREE.Vector3();
  private crow = 4;
  private roar = 0;
  /** Notes that are still to come. */
  private notes: { in: number; half: number }[] = [];
  private told = new Set<string>();
  /** When a rival's horn may be heard again. */
  private horns = new Map<number, number>();

  constructor(
    private arena: Ground,
    private hands: Hands
  ) {
    this.bits = new Bits(arena.scene);
    this.refit();
  }

  /** The player has a gun in the hands that these parts may not go on. */
  public refit(): void {
    const { scene } = this.arena;
    const p = this.me;
    this.on = oddOn(p.loadout.weapon);
    p.assist.bends = this.on.has('orb') ? CHARM : 0;
    this.vane?.dispose();
    this.vane = this.on.has('weathercock') ? new Vane(scene) : null;
    this.curtains?.dispose();
    this.curtains = this.on.has('seats') ? new Curtains(scene) : null;
    this.stage.clear();
    this.notes.length = 0;
    this.row = 0;
    this.met = false;
  }

  private get me(): Player {
    return this.arena.player as Player;
  }

  /** Says something about a part, once in a raid. */
  private once(key: string, text: string): void {
    if (this.told.has(key)) return;
    this.told.add(key);
    this.hands.tell(text);
  }

  // ------------------------------------------------------------------ a shot, from the trigger to the wall

  /** True when a shot costs nothing: somebody has lost count. */
  public forgets(): boolean {
    if (!this.on.has('bowl') || Math.random() > FORGETS) return false;
    this.arena.sound.play('blub', null, 0.5, rnd(0.9, 1.2));
    this.arena.sound.quips.say('bowl', 0.5);
    this.bits.bubbles(this.magazine(e), 7);
    this.once('bowl', 'The fish forgot to count that one');
    return true;
  }

  /** How much harder a bullet hits somebody. */
  public boost(t: Target): number {
    return (this.on.has('trombone') ? 1 + TUNE.step * this.row : 1) * (this.stage.has(t.id) ? SEATS.star : 1);
  }

  /** The line that a bullet draws. True when it was not a common one. */
  public trace(from: THREE.Vector3, to: THREE.Vector3): boolean {
    const fx = this.arena.fx;
    if (this.on.has('corkscrew')) spiral(fx, from, to);
    if (!this.on.has('orb')) return false;
    const p = this.me;
    p.aimRay(e, way);
    curve(fx, from, way, to);
    if (e.subVectors(to, from).angleTo(way) > 2.5 * RAD) {
      this.arena.sound.play('orb', null, 0.42, rnd(0.92, 1.1));
      this.arena.sound.quips.say('crystal', 0.4);
    }
    return true;
  }

  /** A bullet has met somebody at this place. */
  public hit(point: THREE.Vector3): void {
    this.met = true;
    this.end.copy(point);
  }

  /** A bullet has met a wall, or nothing. */
  public missed(point: THREE.Vector3): void {
    if (!this.met) this.end.copy(point);
  }

  /** Behind somebody or a thin wall the Corkscrew goes on. Moves `out`, where the bullet was stopped, to where it ends. */
  public drill(out: THREE.Vector3, dir: THREE.Vector3, first: Target | null, kind: Surface, far: number): void {
    if (!this.on.has('corkscrew')) return;
    const { solids, fx, sound, targets } = this.arena;
    const p = this.me;
    const been = new Set<Target>(first ? [first] : []);
    let wall = !first;
    let force = 1;
    for (let n = 0; n < DRILL.times; n++) {
      if (wall) {
        // Is there air again within half a metre? Then it is that thick.
        if (kind === Surface.Ground) break;
        e.copy(out).addScaledVector(dir, DRILL.wall);
        const back = solids.ray(e.x, e.y, e.z, -dir.x, -dir.y, -dir.z, DRILL.wall);
        if (!back) break;
        out.copy(e).addScaledVector(dir, -back.dist + 0.01);
        fx.hole(at.copy(out).addScaledVector(dir, 0.01), dir, 0.16);
        drilled(fx, out, dir);
        sound.play('drill', out, 0.8, rnd(0.85, 1.15));
        force *= DRILL.stone;
      } else force *= DRILL.body;
      const next = solids.ray(out.x, out.y, out.z, dir.x, dir.y, dir.z, DRILL.far);
      const max = next ? next.dist : DRILL.far;
      if (next) {
        kind = next.kind;
        c.set(next.nx, next.ny, next.nz);
      }
      const hit = firstTarget(targets, out, dir, max, (t) => t === p || been.has(t), 0.035);
      far += hit ? hit.dist : max;
      out.addScaledVector(dir, hit ? hit.dist : max);
      if (hit) {
        been.add(hit.target);
        this.hands.land(out.clone(), dir, hit.target, hit.zone, far, force);
        sound.quips.say('cork', 0.5);
        wall = false;
      } else {
        if (next) fx.impact(out, c, kind, 0.7);
        if (!next) break;
        wall = true;
      }
    }
  }

  /** Everything of one shot has left the gun. */
  public fired(dir: THREE.Vector3, muzzle: THREE.Vector3): void {
    if (!this.on.size) return;
    const p = this.me;
    const { fx, sound } = this.arena;
    const st = p.stats;
    /** 0..1: a shot out of a burst, or one that counts. */
    const weight = Math.min(1, st.fireInterval / 0.32);
    if (this.on.has('loud')) {
      sound.play('toot', null, 0.34 + 0.3 * weight, (1.32 - 0.5 * weight) * rnd(0.97, 1.03));
      toot(fx, muzzle, dir, weight);
      this.shove(p, muzzle, dir, Math.min(HORN.most, HORN.push * st.fireInterval));
      this.hands.blow(muzzle, dir, HORN.far, HORN.wide);
    }
    if (this.on.has('breath')) {
      breathe(fx, muzzle, dir, weight);
      if (this.roar <= 0) sound.play('flame', null, 0.4, 1.35);
      this.roar = 0.9;
      this.scorch(dir, muzzle);
    }
    if (this.on.has('cosy')) puff(fx, muzzle, dir);
    if (this.on.has('candles') && this.met) sound.quips.say('candles', 0.4);
    if (this.on.has('trombone')) this.play(muzzle);
    if (this.on.has('jack')) this.wind(p.mag);
    this.met = false;
  }

  // ------------------------------------------------------------------ the Loudmouth and Bad Breath

  /** Everybody whom `who` does not like and who stands before the horn. */
  private *before(who: Target, muzzle: THREE.Vector3, dir: THREE.Vector3, far: number, wide: number): Generator<{ t: Target; d: number }> {
    for (const t of [...this.arena.targets]) {
      if (!t.alive || t === who || !enemies(who.team, t.team)) continue;
      t.center(c);
      way.subVectors(c, muzzle);
      const middle = way.length();
      const d = Math.max(0, middle - t.reach * 0.5);
      if (d > far) continue;
      way.divideScalar(middle || 1);
      if (Math.acos(THREE.MathUtils.clamp(way.dot(dir), -1, 1)) > wide + Math.atan2(t.reach * 0.4, middle)) continue;
      if (!this.arena.solids.clear(muzzle.x, muzzle.y, muzzle.z, c.x, c.y, c.z)) continue;
      yield { t, d };
    }
  }

  private shove(who: Target, muzzle: THREE.Vector3, dir: THREE.Vector3, push: number): void {
    for (const { t, d } of this.before(who, muzzle, dir, HORN.far, HORN.wide)) {
      const k = push * (1 - (d / HORN.far) ** 2);
      if (!(t instanceof Foe)) {
        t.vel.addScaledVector(way.setY(0), Math.min(3, k * 0.6));
        continue;
      }
      t.toss(way, k * 1.5, k > 5 ? k * 0.55 : 0);
      if (who === this.me && k > 2) this.arena.sound.quips.say('honk', 0.5);
      const body = (t as { person?: Person }).person;
      if (body && k > 4.5) body.act_('knockback', 0.6);
    }
  }

  private scorch(dir: THREE.Vector3, muzzle: THREE.Vector3): void {
    const st = this.me.stats;
    for (const { t, d } of this.before(this.me, muzzle, dir, BREATH.far, BREATH.wide)) {
      this.burn(t, st.fleshDamage * GUNS[this.me.loadout.weapon.platform].pellets * BREATH.share * (1 - 0.4 * (d / BREATH.far)), way);
      this.arena.sound.quips.say('breath', 0.5);
      if (t.alive) this.burning.set(t.id, { t, left: BREATH.long, wait: 0.3 });
    }
  }

  /** Fire does not care about shields. */
  private burn(t: Target, damage: number, dir: THREE.Vector3): void {
    const d: Damage = { amount: damage * T.damage.v, dir: dir.clone(), point: t.center(new THREE.Vector3()), zone: 'body', from: this.me, kind: 'fire', pen: 30, shield: 1, armor: 1 };
    const r = t.hurt(d);
    this.met = true;
    this.hands.seen(d, t, r);
  }

  private flames(dt: number): void {
    this.burning.forEach((b, id) => {
      b.left -= dt;
      if (!b.t.alive || b.left <= 0) {
        this.burning.delete(id);
        return;
      }
      if ((b.wait -= dt) > 0) return;
      b.wait = 0.3;
      b.t.center(e);
      smoulder(this.arena.fx, e, Math.min(2, 0.5 + b.t.reach * 0.4));
      const d: Damage = { amount: BREATH.burn * 0.3 * T.damage.v, dir: new THREE.Vector3(0, 1, 0), point: e.clone(), zone: 'body', from: this.me, kind: 'fire', pen: 30, shield: 1, armor: 1 };
      b.t.hurt(d);
    });
  }

  // ------------------------------------------------------------------ the Trombone and the Jack-in-the-box

  /** One more note up the scale, or the sad one. */
  private play(muzzle: THREE.Vector3): void {
    const { sound } = this.arena;
    const odd = this.me.person.gun?.odd;
    if (this.met) {
      const k = this.row / (TUNE.top - 1);
      sound.play('brass', null, 0.52, pitch(SCALE[Math.min(this.row, TUNE.top - 1)]));
      this.bits.note(muzzle, Math.min(1, k));
      if (this.row < TUNE.top && ++this.row === TUNE.top) {
        this.once('trombone', 'Top of the scale: every shot hits as hard as it gets');
        sound.quips.say('tada', 0.35);
      }
      this.rowFor = TUNE.rest;
    } else {
      if (this.row > 2) sound.play('brass-sad', null, 0.5);
      this.row = 0;
    }
    if (odd) odd.tone = this.row / TUNE.top;
  }

  /** `left` rounds are still in the box: the song always ends with the last one. */
  private wind(left: number): void {
    const { sound, fx } = this.arena;
    const i = WEASEL.length - 1 - left;
    if (left > 0) {
      sound.play('jack-note', null, 0.5, pitch(WEASEL[((i % WEASEL.length) + WEASEL.length) % WEASEL.length]));
      if (left === 1) this.once('jack', 'You know what comes now');
      return;
    }
    const p = this.me;
    p.person.gun?.odd?.pop();
    sound.play('jack-note', null, 0.5, pitch(9));
    sound.play('jack-pop', null, 0.75);
    sound.quips.say('pop', 0.6);
    const where = this.end.clone();
    surprise(fx, where);
    // Whoever fires it at their own feet flies, and lives.
    this.arena.blast(where, POP.r, POP.damage * T.damage.v, p, 8, true);
  }

  // ------------------------------------------------------------------ hands on the magazine

  private magazine(out: THREE.Vector3): THREE.Vector3 {
    const p = this.me;
    return p.person.gun?.magazine(out) ?? p.center(out);
  }

  /** The hands have begun to load the gun. */
  public loading(): void {
    if (!this.on.has('jack')) return;
    const { sound } = this.arena;
    sound.play('jack-wind', null, 0.9);
    // The end of the song, if he has just been out.
    if (this.me.mag === 0) GOES.forEach((half, i) => this.notes.push({ in: 0.25 + 0.24 * i + (i > 1 ? 0.12 : 0), half }));
  }

  /** So many rounds have gone in. */
  public loaded(n: number): void {
    if (!this.on.has('lunch')) return;
    const p = this.me;
    const bite = (LUNCH * n) / p.stats.magCapacity;
    const before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + bite);
    p.person.gun?.odd?.feed();
    this.arena.sound.play('munch', null, 0.5, rnd(0.95, 1.08));
    this.arena.sound.quips.say('lunch', 0.5);
    crumbs(this.arena.fx, p.person.head(e));
    if (p.hp > before) this.once('lunch', 'Lunch is served: a reload heals you a little');
  }

  // ------------------------------------------------------------------ somebody is down

  public killed(t: Target): void {
    if (this.on.has('pig')) {
      const worth = PAYS[t.team === 'wardens' ? (t as Target as Warden).kind : 'lifter'];
      this.hands.pay(worth);
      this.arena.sound.play('coin', null, 0.55, rnd(0.96, 1.05));
      this.bits.coins(this.magazine(e), worth > 200 ? 14 : 6);
      this.me.person.gun?.odd?.feed();
      this.once('pig', 'The pig pays for every kill');
      this.arena.sound.quips.say('pig', 0.6);
    }
    if (this.stage.has(t.id)) {
      this.arena.sound.play('applause', null, 0.55);
      roses(this.arena.fx, t.center(e));
      this.arena.sound.quips.say('bravo', 0.8);
    }
    if (this.on.has('cosy')) this.arena.sound.quips.say('cosy', 0.5);
  }

  // ------------------------------------------------------------------ the Weathercock and Good Seats

  /** The cock turns to whoever is closest, and says so when nobody else can know. */
  private smell(dt: number): void {
    const A = this.arena;
    const p = this.me;
    const odd = p.person.gun?.odd;
    let best: Foe | null = null;
    let near = COCK.smells;
    for (const f of A.foes) {
      if (!f.alive || !enemies('player', f.team)) continue;
      const d = f.pos.distanceTo(p.pos);
      if (d < near) {
        near = d;
        best = f;
      }
    }
    if (best) best.center(this.prey);
    const prey = best && p.alive && !p.car ? this.prey : null;
    if (odd) odd.prey = prey;
    this.vane!.update(dt, p.pos, prey, Math.max(0, 1 - near / 24), (x, z, y) => A.solids.height(x, z, y));
    this.crow -= dt;
    if (!prey || near > COCK.crows || this.crow > 0 || p.quiet < 3 || p.calm < 3) return;
    // Behind a wall, or behind the back.
    way.subVectors(this.prey, p.pos).setY(0).normalize();
    const ahead = -Math.sin(p.yaw) * way.x - Math.cos(p.yaw) * way.z;
    p.person.head(e);
    if (ahead > 0.5 && A.solids.clear(e.x, e.y, e.z, this.prey.x, this.prey.y, this.prey.z)) return;
    this.crow = COCK.rest;
    A.sound.play('cock', null, 0.42, rnd(0.95, 1.06));
    A.sound.quips.say('cock', 1.5);
    this.once('cock', 'The cock crows: somebody is close, and you cannot see them');
  }

  /** One look through the glasses, and somebody is on the stage. */
  private watch(dt: number): void {
    const p = this.me;
    const f = p.assist.focus;
    if (f && p.alive && p.aimK > 0.6 && p.assist.on) {
      const s = this.stage.get(f.id);
      if (s) s.left = SEATS.act;
      else {
        this.stage.set(f.id, { t: f, left: SEATS.act, open: 0, veiled: false, peek: 0 });
        this.arena.sound.play('curtain', null, 0.4);
        this.once('seats', 'On stage: you see them through walls now, and they take more');
      }
    }
    const all: Act[] = [];
    this.stage.forEach((s, id) => {
      s.left -= dt;
      const shut = s.left <= 0 || !s.t.alive;
      s.open += ((shut ? 0 : 1) - s.open) * (1 - Math.exp(-(shut ? 14 : 9) * dt));
      if (shut && s.open < 0.04) {
        this.stage.delete(id);
        return;
      }
      const at = s.t.center(new THREE.Vector3());
      const man = s.t.team !== 'wardens';
      const { reach } = s.t;
      if ((s.peek -= dt) <= 0) {
        s.peek = 0.12;
        s.veiled = this.veiled(at, man ? 0.75 : reach * 0.45);
      }
      const { open, veiled } = s;
      if (man) all.push({ id, at, w: 0.7, h: 1.15, open, veiled, body: (s.t as Target as Rival).person.root, deep: 0.45 });
      else all.push({ id, at, w: reach * 0.8, h: reach * 0.75, open, veiled, body: (s.t as Target as Warden).machine.root, deep: Math.max(0.5, reach * 0.7) });
    });
    this.curtains!.show(all, this.arena.fx.eye, p.yaw);
  }

  /** Is there a wall before the head, the middle or the feet? */
  private veiled(at: THREE.Vector3, half: number): boolean {
    const { fx, solids } = this.arena;
    for (let i = -1; i < 2; i++) if (!solids.clear(fx.eye.x, fx.eye.y, fx.eye.z, at.x, at.y + half * i, at.z)) return true;
    return false;
  }

  // ------------------------------------------------------------------ in the hands of rivals

  /** A rival fires a gun with odd parts: one hears, sees and feels some of them. */
  public rival(who: Target, gun: WeaponBuild, muzzle: THREE.Vector3, dir: THREE.Vector3): void {
    const { fx, sound } = this.arena;
    if (gun.muzzle !== 'loud' && gun.muzzle !== 'breath') return;
    if (!oddOn(gun).has(gun.muzzle)) return;
    const weight = Math.min(1, computeWeaponStats(gun).fireInterval / 0.32);
    if (gun.muzzle === 'loud') {
      if ((this.horns.get(who.id) ?? 0) < this.arena.time) {
        this.horns.set(who.id, this.arena.time + 0.09);
        sound.play('toot', muzzle, 1, 1.1 - 0.35 * weight);
      }
      toot(fx, muzzle, dir, weight);
      this.shove(who, muzzle, dir, 3 + 4 * weight);
      return;
    }
    breathe(fx, muzzle, dir, weight * 0.6);
    if ((this.horns.get(who.id) ?? 0) < this.arena.time) {
      this.horns.set(who.id, this.arena.time + 0.9);
      sound.play('flame', muzzle, 0.9, 1.35);
    }
    for (const { t, d } of this.before(who, muzzle, dir, BREATH.far * 0.85, BREATH.wide)) {
      if (d > 5) continue;
      t.hurt({ amount: 3 * T.foeDamage.v * (0.5 + weight), dir: dir.clone(), point: t.center(new THREE.Vector3()), zone: 'body', from: who, kind: 'fire', pen: 30, shield: 1, armor: 1 });
    }
  }

  // ------------------------------------------------------------------ every frame

  /** What the ring round the aim shows: how far up the scale the trombone is. */
  public get gauge(): { kind: 'charge'; v: number } | null {
    return this.on.has('trombone') && this.row ? { kind: 'charge', v: this.row / TUNE.top } : null;
  }

  /** Small signs for the raid screen: how far up the scale the trombone is, and how much of its song the box has played. */
  public get signs(): Sign[] {
    const { mag, stats } = this.me;
    const out: Sign[] = [];
    if (this.on.has('trombone')) out.push({ key: 'barrel:trombone', on: this.row >= TUNE.top, v: this.row / TUNE.top });
    if (this.on.has('jack')) out.push({ key: 'mag:jack', on: mag === 1, v: mag ? 1 - mag / stats.magCapacity : 0 });
    return out;
  }

  public update(dt: number): void {
    const p = this.me;
    if (this.row && (this.rowFor -= dt) <= 0) {
      this.row = 0;
      const odd = p.person.gun?.odd;
      if (odd) odd.tone = 0;
    }
    this.roar -= dt;
    if (this.vane) this.smell(dt);
    if (this.curtains) this.watch(dt);
    if (this.burning.size) this.flames(dt);
    for (let i = this.notes.length - 1; i >= 0; i--) {
      if ((this.notes[i].in -= dt) > 0) continue;
      const [n] = this.notes.splice(i, 1);
      this.arena.sound.play('jack-note', null, 0.45, pitch(n.half));
    }
    this.bits.update(dt, p.yaw, p.pitch);
  }

  public dispose(): void {
    this.bits.dispose();
    this.vane?.dispose();
    this.curtains?.dispose();
  }
}
