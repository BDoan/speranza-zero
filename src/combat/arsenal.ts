import * as THREE from 'three';
import { Arena } from '../ai/arena';
import { Foe } from '../ai/foe';
import { About, MOMENTS } from '../audio/quips';
import { Loop } from '../audio/sound';
import { T } from '../config/tuning';
import type { Player } from '../engine/player';
import { Person } from '../entities/people';
import { cloudburst, lightning, lob, steam, strike, thunderclap, toll } from '../fx/arsenal';
import { WeaponPlatformId } from '../types/game';
import { EntityLight } from '../world/materials';
import { CANISTERS, GUNS } from './ballistics';
import { Breakwater } from './breakwater';
import { Hush } from './hush';
import { Riveter } from './riveter';
import { DROP, ShotSpec } from './shots';
import { Stoker } from './stoker';
import { Damage, enemies, HitResult, missAngle, Target } from './targets';
import { Trick } from './trick';

const RAD = Math.PI / 180;
/** Seconds within which the Bellringer has to ring again. */
const RINGS_FOR = 6;
/** Metres a lightning jumps from one to the next, and what is left of it each time. */
const JUMP = 7.5;
const JUMPS = [1, 0.75, 0.6, 0.5];
/** A high throw leaves at this angle. */
const STEEP = 60 * RAD;

/** A lightning that stands between two places for a moment, and follows both. */
interface Arc {
  from: (out: THREE.Vector3) => unknown;
  to: (out: THREE.Vector3) => unknown;
  left: number;
  power: number;
  color: string;
}

export interface Gauge {
  kind: 'spin' | 'charge' | 'rings';
  v: number;
}

const from = new THREE.Vector3();
const to = new THREE.Vector3();
const way = new THREE.Vector3();
const c = new THREE.Vector3();
const e = new THREE.Vector3();
const v = new THREE.Vector3();
const w = new THREE.Vector3();
const q = new THREE.Vector3();

/** The flat throw from a to b at this speed. Returns its seconds, or 0 when b is too far away. */
function flat(a: THREE.Vector3, b: THREE.Vector3, speed: number, out: THREE.Vector3): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const x = Math.max(0.05, Math.hypot(dx, dz));
  const s = speed * speed;
  const root = s * s - DROP * (DROP * x * x + 2 * (b.y - a.y) * s);
  if (root < 0) return 0;
  const tan = (s - Math.sqrt(root)) / (DROP * x);
  const along = speed / Math.sqrt(1 + tan * tan);
  out.set((dx / x) * along, along * tan, (dz / x) * along);
  return x / along;
}

/** The high throw from a to b: always as steep, as fast as it has to be. */
function high(a: THREE.Vector3, b: THREE.Vector3, most: number, out: THREE.Vector3): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const x = Math.max(0.5, Math.hypot(dx, dz));
  const drop = x * Math.tan(STEEP) - (b.y - a.y);
  if (drop <= 0.1) return 0;
  const cos = Math.cos(STEEP);
  const speed = Math.sqrt((DROP * x * x) / (2 * cos * cos * drop));
  if (speed > most) return 0;
  const along = speed * cos;
  out.set((dx / x) * along, speed * Math.sin(STEEP), (dz / x) * along);
  return x / along;
}

/** What the raid lends to the guns. */
export interface Counter {
  /** Shows and counts a hit. */
  seen(d: Damage, t: Target, r: HitResult): void;
  tell(text: string): void;
  /** The shape and the paint of a loose part of a gun, to be seen in numbers. */
  loose(gun: WeaponPlatformId, part: string, light: EntityLight): { shape: THREE.BufferGeometry; paint: THREE.Material } | null;
}

/**
 * What the unusual guns do, in the player's hands and in those of rivals: saw blades, canisters, lightning,
 * the shove of two barrels, the Bellringer's bells. What is a trick of its own has a file of its own. One for each raid.
 */
export class Arsenal {
  /** Hits on heads and weak spots in a row, 0 to 2: the third one shakes the ground. */
  public rings = 0;
  private ringFor = 0;
  /** What one pull of the trigger did to whom, until all pellets have landed. */
  private struck = new Map<Target, { n: number; near: number; dir: THREE.Vector3 }>();
  private arcs: Arc[] = [];
  private clock = 0;
  private shock = new Map<number, number>();
  private whirr: Loop;
  private hum: Loop;
  private steamFor = 0;
  /** Seconds since the trigger of a gun with lightning was last held, for its hum. */
  private zapped = 9;
  private rivets = new Riveter(this);
  private tricks: Partial<Record<WeaponPlatformId, Trick>> = { hush: new Hush(this), riveter: this.rivets, stoker: new Stoker(this), breakwater: new Breakwater(this) };
  private told = new Set<string>();

  constructor(
    public readonly arena: Arena,
    private counter: Counter
  ) {
    this.whirr = arena.sound.loop('millrace-spin');
    this.hum = arena.sound.loop('livewire-hum');
  }

  public get me(): Player {
    return this.arena.player as Player;
  }

  public seen(d: Damage, t: Target, r: HitResult): void {
    this.counter.seen(d, t, r);
  }

  public loose(...part: Parameters<Counter['loose']>): ReturnType<Counter['loose']> {
    return this.counter.loose(...part);
  }

  /** Says how a gun works, once in a raid. */
  public once(key: string, text: string): void {
    if (this.told.has(key)) return;
    this.told.add(key);
    this.counter.tell(text);
  }

  /** The lifter has something to say about it. */
  public word(about: string, after = 0): void {
    if (about in MOMENTS) this.arena.sound.quips.say(about as About, after);
  }

  private get gun(): WeaponPlatformId {
    return this.me.loadout.weapon.platform;
  }

  // ------------------------------------------------------------------ in the player's hands

  /** How much harder the next bullet hits. */
  public get boost(): number {
    return this.gun === 'bellringer' ? 1 + 0.35 * this.rings : 1;
  }

  /** What the ring round the aim shows. */
  public get gauge(): Gauge | null {
    const p = this.me;
    if (GUNS[this.gun].spinUp) return p.spun > 0.02 ? { kind: 'spin', v: p.spun } : null;
    if (this.gun === 'bellringer') return { kind: 'rings', v: this.rings / 3 };
    return this.tricks[this.gun]?.gauge ?? null;
  }

  /** The player's gun has thrown something that is not a bullet. */
  public fire(dir: THREE.Vector3, eye: THREE.Vector3, muzzle: THREE.Vector3): void {
    const fires = GUNS[this.gun].fires;
    if (fires === 'blade') this.saw(dir, eye, muzzle);
    else if (fires === 'canister') this.canister(dir, eye, muzzle);
    else if (fires === 'arc') this.zap(dir, eye, muzzle);
    else this.tricks[this.gun]?.fire?.(dir, eye, muzzle);
  }

  /** Everything of one shot has left the gun. */
  public fired(dir: THREE.Vector3, muzzle: THREE.Vector3): void {
    const A = this.arena;
    const p = this.me;
    const g = GUNS[this.gun];
    if (g.push) {
      thunderclap(A.fx, muzzle, dir);
      A.fx.shake += 0.16;
      // Two barrels fired at the floor are a jump.
      if (dir.y < -0.8) p.toss(g.push * 0.8);
      if (this.shove(g.push) && g.rolls) p.load();
    }
    if (g.kickback) p.vel.addScaledVector(way.copy(dir).setY(0), -g.kickback);
    if (this.gun === 'riveter') this.rivets.fired();
    if (g.fires === 'blade') {
      A.fx.spark(muzzle, 9, '#ffc56a', 6);
      A.fx.glow(muzzle, 0.5, '#ffb050', 2.6, 0.07);
    } else if (g.fires === 'canister') {
      A.fx.muzzle(muzzle, dir, 0.7, false, 0.9);
      A.fx.smoke(e.copy(muzzle).addScaledVector(dir, 0.25), 0.4, 0.9, 0.3);
    }
  }

  /** A bullet of the player has met somebody. */
  public hit(d: Damage, t: Target, r: HitResult, far: number): void {
    const g = GUNS[this.gun];
    if (g.push) {
      const s = this.struck.get(t);
      if (s) s.n++;
      else this.struck.set(t, { n: 1, near: Math.max(0, 1 - far / 13), dir: d.dir.clone() });
    }
    if (this.gun === 'riveter') this.rivets.stick(this.me, t, d.point, d.dir);
    if (this.gun !== 'bellringer') return;
    if (r.feel !== 'weak' && !r.killed) {
      this.rings = 0;
      return;
    }
    this.rings++;
    this.ringFor = RINGS_FOR;
    toll(this.arena.fx, d.point, this.rings);
    if (this.rings < 3) {
      this.arena.sound.play('ringer', null, 0.75, [1, 1.26][this.rings - 1]);
      return;
    }
    this.rings = 0;
    this.quake(d.point.clone(), t);
  }

  /** A bullet of the player has met nobody. `at`: the wall it is in. */
  public missed(at: THREE.Vector3 | null, dir: THREE.Vector3): void {
    this.rings = 0;
    if (at && this.gun === 'riveter') this.rivets.stick(this.me, null, at, dir);
  }

  /** Something out of a rival's gun stays where it hit. */
  public stuck(s: ShotSpec, at: THREE.Vector3, dir: THREE.Vector3, on: Target | null): void {
    this.rivets.stick(s.from, on, at, dir);
  }

  /** The third ring: everybody round it reels. */
  private quake(at: THREE.Vector3, first: Target): void {
    const A = this.arena;
    A.sound.play('ringer-big', null, 1);
    A.fx.shake += 0.45;
    A.fx.dust(q.copy(at).setY(A.solids.height(at.x, at.z, at.y)), 1.6, 8);
    for (const t of [...A.targets]) {
      if (!t.alive || !enemies('player', t.team)) continue;
      t.center(c);
      const d = c.distanceTo(at);
      if (d > 6.2 + t.reach * 0.5) continue;
      way.subVectors(c, at).setY(0);
      if (way.lengthSq() < 0.01) way.set(0, 0, 1);
      way.normalize();
      if (t !== first) {
        const dmg: Damage = { amount: 70 * T.damage.v, dir: way.clone(), point: c.clone(), zone: 'body', from: this.me, kind: 'shock', pen: 60, shield: 1, armor: 1 };
        this.seen(dmg, t, t.hurt(dmg));
      }
      this.daze(t, 1.3, t === first ? 1.5 : 4, way, t === first ? 0 : 6);
    }
  }

  /** Throws back whom the pellets have met: the more of them and the closer, the further. True when somebody died of it. */
  private shove(push: number): boolean {
    let died = false;
    this.struck.forEach((s, t) => {
      // The pellets that would still have hit fly through who is dead: count them all.
      const share = (t.alive ? Math.min(1, s.n / 13) : 1) * (0.35 + 0.65 * s.near);
      died ||= !t.alive;
      this.daze(t, share > 0.45 ? 0.75 : 0.25, push * share, s.dir, push * share * 0.7);
    });
    this.struck.clear();
    return died;
  }

  /** Off its feet for `seconds`, thrown along `dir` and into the air. */
  public daze(t: Target, seconds: number, push = 0, dir = way, up = 0): void {
    if (!(t instanceof Foe)) return;
    t.daze(seconds * (t.maxHp > 1000 ? 0.5 : 1));
    if (push || up) t.toss(dir, push * 1.5, up);
    const body = (t as { person?: Person }).person;
    if (t.alive && body && push > 3.6) body.act_('knockback', Math.max(0.7, seconds));
  }

  /** Lightning between two places that may move. Not from a gun: what somebody wears can do it too. */
  public arc(a: Arc['from'], b: Arc['to'], left: number, power: number, color = '#58a6ff'): void {
    this.arcs.push({ from: a, to: b, left, power, color });
  }

  /** The player's gear has struck somebody. */
  public struckBy(d: Damage, t: Target): void {
    this.seen(d, t, t.hurt(d));
    this.shake(t);
  }

  /** What the player means to hit: writes the place into `out`. */
  public meant(dir: THREE.Vector3, eye: THREE.Vector3, speed: number, max: number, out = to): Target | null {
    const A = this.arena;
    const f = this.me.assist.focus;
    if (f && f.alive) {
      f.aimAt(c);
      if (missAngle(eye, dir, c, Math.min(0.8, f.reach * 0.5)) < 1.2 * RAD) {
        // Moved ahead while it runs.
        const t = c.distanceTo(eye) / speed;
        out.copy(eye).addScaledVector(dir, c.distanceTo(eye)).lerp(c, 0.35).addScaledVector(f.vel, t);
        return f;
      }
    }
    const wall = A.solids.ray(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, max);
    out.copy(eye).addScaledVector(dir, wall ? wall.dist : max);
    return null;
  }

  /** Where something may start: at the muzzle, or before the wall that the barrel pokes through. */
  public begin(who: Target, muzzle: THREE.Vector3, out = from): THREE.Vector3 {
    who.center(c);
    way.subVectors(muzzle, c);
    const d = way.length() || 1;
    way.divideScalar(d);
    const h = this.arena.solids.ray(c.x, c.y, c.z, way.x, way.y, way.z, d);
    out.copy(muzzle);
    return h ? out.copy(c).addScaledVector(way, Math.max(0, h.dist - 0.1)) : out;
  }

  private saw(dir: THREE.Vector3, eye: THREE.Vector3, muzzle: THREE.Vector3): void {
    const p = this.me;
    const st = p.stats;
    this.meant(dir, eye, st.velocity, 90);
    this.begin(p, muzzle);
    const at = to.sub(from);
    // Something right at the barrel: straight ahead then.
    const go = at.length() > 1.2 ? at.normalize() : dir;
    this.arena.shoot({
      from: p, gun: 'sawtooth', kind: 'blade', at: from, dir: go, speed: st.velocity, damage: st.fleshDamage * T.damage.v,
      pen: st.penPower, shield: st.shieldMult, armor: st.arcArmorMult, color: '#ffb84a', size: 0.1, bounces: 5, seeks: true
    });
  }

  // ---- canisters

  /** True when nothing is in the way of a throw until just before its end. */
  private open(a: THREE.Vector3, go: THREE.Vector3, time: number): boolean {
    const S = this.arena.solids;
    const n = 9;
    const end = Math.max(0, time - 0.5 / go.length());
    let x = a.x;
    let y = a.y;
    let z = a.z;
    for (let i = 1; i <= n; i++) {
      const t = (end * i) / n;
      const nx = a.x + go.x * t;
      const ny = a.y + go.y * t - 0.5 * DROP * t * t;
      const nz = a.z + go.z * t;
      if (!S.clear(x, y, z, nx, ny, nz)) return false;
      x = nx;
      y = ny;
      z = nz;
    }
    return true;
  }

  /** Seconds until something thrown like this meets a wall or the ground. */
  private flight(a: THREE.Vector3, go: THREE.Vector3): number {
    const S = this.arena.solids;
    let x = a.x;
    let y = a.y;
    let z = a.z;
    for (let t = 0.09; t < 6; t += 0.09) {
      const nx = a.x + go.x * t;
      const ny = a.y + go.y * t - 0.5 * DROP * t * t;
      const nz = a.z + go.z * t;
      const d = Math.hypot(nx - x, ny - y, nz - z);
      const h = S.ray(x, y, z, (nx - x) / d, (ny - y) / d, (nz - z) / d, d);
      if (h) return t - 0.09 + (0.09 * h.dist) / d;
      x = nx;
      y = ny;
      z = nz;
    }
    return 6;
  }

  /** The way of the next canister: flat when it can, over the wall when it must. Writes `from` and `v`, returns its seconds. */
  private lobWay(dir: THREE.Vector3, eye: THREE.Vector3, muzzle: THREE.Vector3): number {
    const p = this.me;
    const speed = p.stats.velocity;
    this.begin(p, muzzle);
    const lost = p.assist.lost();
    let known = !!lost;
    if (lost) to.copy(lost);
    else {
      const t = this.meant(dir, eye, speed * 0.8, 70);
      if (t) {
        known = true;
        // Bursts at the feet of whoever could step aside.
        if (t.reach < 1.6) to.y = Math.max(to.y - 0.7, t.pos.y + 0.15);
      }
    }
    const long = flat(from, to, speed, v);
    if (long && (!known || this.open(from, v, long))) return this.flight(from, v);
    const steep = high(from, to, speed * 1.05, w);
    if (steep && this.open(from, w, steep)) {
      v.copy(w);
      return steep;
    }
    if (!long) {
      // Too far: as far as it goes.
      way.subVectors(to, from).setY(0).normalize();
      const up = Math.max(Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1)), 35 * RAD);
      v.copy(way).multiplyScalar(Math.cos(up) * speed).setY(Math.sin(up) * speed);
    }
    return this.flight(from, v);
  }

  private canister(dir: THREE.Vector3, eye: THREE.Vector3, muzzle: THREE.Vector3): void {
    const p = this.me;
    const st = p.stats;
    const load = CANISTERS[p.loadout.weapon.ammo];
    this.lobWay(dir, eye, muzzle);
    const speed = v.length();
    this.arena.shoot({
      from: p, gun: 'cloudburst', kind: 'canister', at: from, dir: v.divideScalar(speed), speed, damage: 0, pen: 45, shield: 1, armor: 1,
      color: load.color, size: 0.1, burst: { r: load.radius, damage: st.fleshDamage * T.damage.v }, stun: load.stun
    });
  }

  /** Something thrown has burst: canisters with sparks stop machines. */
  public burst(s: ShotSpec, at: THREE.Vector3): void {
    if (s.kind !== 'canister') return;
    const A = this.arena;
    cloudburst(A.fx, at, s.burst!.r, s.color);
    if (!s.stun) return;
    A.sound.play('zap', at, 1, 0.7);
    A.fx.ring(at, s.burst!.r * 0.8, '#7fdcff', 0.4, 2.4);
    let n = 0;
    for (const t of A.targets) {
      if (!t.alive || t === s.from || !enemies(s.from.team, t.team)) continue;
      t.center(c);
      if (c.distanceTo(at) > s.burst!.r + t.reach * 0.4) continue;
      if (t instanceof Foe && t.team === 'wardens') this.daze(t, s.stun);
      if (n++ < 5) {
        const start = at.clone();
        this.arcs.push({ from: (o) => o.copy(start), to: (o) => t.center(o), left: 0.35, power: 1, color: '#58a6ff' });
      }
    }
  }

  // ---- lightning

  private zap(dir: THREE.Vector3, eye: THREE.Vector3, muzzle: THREE.Vector3): void {
    const A = this.arena;
    const p = this.me;
    const st = p.stats;
    const reach = GUNS.livewire.reach;
    this.zapped = 0;
    this.begin(p, muzzle);
    const start = from.clone();
    const gunEnd = (o: THREE.Vector3): unknown => p.person.muzzle(o);
    let first: Target | null = null;
    let top = Infinity;
    for (const t of A.targets) {
      if (!t.alive || !enemies('player', t.team)) continue;
      t.aimAt(c);
      const d = c.distanceTo(start);
      if (d > reach + t.reach * 0.4) continue;
      const off = missAngle(eye, dir, c, Math.min(0.9, t.reach * 0.6));
      if (off > 15 * RAD || off + d * 0.006 > top || !A.solids.clear(start.x, start.y, start.z, c.x, c.y, c.z)) continue;
      top = off + d * 0.006;
      first = t;
    }
    if (!first) {
      // Nobody there: it licks at the next wall, or at the air.
      way.copy(dir).addScaledVector(e.set(Math.random() - 0.5, Math.random() - 0.6, Math.random() - 0.5), 0.35).normalize();
      const wall = A.solids.ray(start.x, start.y, start.z, way.x, way.y, way.z, 7);
      const end = start.clone().addScaledVector(way, wall ? wall.dist : 2.2 + Math.random() * 1.6);
      if (wall) strike(A.fx, end, 0.7);
      this.arcs.push({ from: gunEnd, to: (o) => o.copy(end), left: 0.1, power: wall ? 0.8 : 0.45, color: '#58a6ff' });
      return;
    }
    const chain = [first];
    while (chain.length < JUMPS.length) {
      const last = chain[chain.length - 1];
      last.aimAt(e);
      let next: Target | null = null;
      let near = JUMP;
      for (const t of A.targets) {
        if (!t.alive || chain.includes(t) || !enemies('player', t.team)) continue;
        t.aimAt(c);
        const d = c.distanceTo(e) - t.reach * 0.3;
        if (d > near || !A.solids.clear(e.x, e.y, e.z, c.x, c.y, c.z)) continue;
        near = d;
        next = t;
      }
      if (!next) break;
      chain.push(next);
    }
    chain.forEach((t, i) => {
      const before = i ? chain[i - 1] : null;
      this.arcs.push({ from: before ? (o) => before.aimAt(o) : gunEnd, to: (o) => t.aimAt(o), left: 0.17, power: 1 - 0.17 * i, color: '#58a6ff' });
      t.aimAt(c);
      strike(A.fx, c, 1 - 0.2 * i);
      way.subVectors(c, start).normalize();
      const d: Damage = { amount: st.fleshDamage * T.damage.v * JUMPS[i], dir: way.clone(), point: c.clone(), zone: 'body', from: p, kind: 'shock', pen: st.penPower, shield: st.shieldMult, armor: st.arcArmorMult };
      const r = t.hurt(d);
      if (!i || r.killed) this.seen(d, t, r);
      if (i) A.sound.play('zap-jump', c, 0.5, 0.85 + Math.random() * 0.4);
      // Some of it crawls over whoever was struck.
      if (Math.random() < 0.6) {
        const half = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(Math.min(1.3, 0.25 + t.reach * 0.35));
        this.arcs.push({ from: (o) => t.aimAt(o).add(half), to: (o) => t.aimAt(o).sub(half), left: 0.28, power: 0.5, color: '#7db9ff' });
      }
      this.shake(t);
    });
  }

  /** People twitch as soon as it bites. Machines lose their thread when they have had enough of it. */
  private shake(t: Target): void {
    if (!(t instanceof Foe) || !t.alive) return;
    const n = (this.shock.get(t.id) ?? 0) + (t.team !== 'wardens' ? 1 : t.maxHp > 1000 ? 0.05 : 0.14);
    if (n >= 1) this.daze(t, t.team !== 'wardens' ? 0.45 : 1.1);
    this.shock.set(t.id, n >= 1 ? -0.8 : n);
  }

  // ------------------------------------------------------------------ in the hands of rivals

  /**
   * A rival fires an unusual gun at a place. Saw blades are slower than the player's and look for nobody,
   * canisters show where they come down, lightning only reaches those who are close.
   */
  public rival(who: Target, gun: WeaponPlatformId, muzzle: THREE.Vector3, at: THREE.Vector3, dir: THREE.Vector3, target: Target): void {
    const A = this.arena;
    const g = GUNS[gun];
    const damage = g.foe.hit * T.foeDamage.v;
    if (g.fires === 'blade') {
      A.shoot({ from: who, gun, kind: 'blade', at: muzzle, dir, speed: 25, damage, pen: 40, shield: 1, armor: 1, color: '#ff6a3a', size: 0.1, bounces: 2 });
      A.fx.spark(muzzle, 7, '#ffb05a', 5);
    } else if (g.fires === 'canister') {
      to.copy(target.pos).lerp(at.setY(target.pos.y), 0.5);
      to.x += (Math.random() - 0.5) * 2.4;
      to.z += (Math.random() - 0.5) * 2.4;
      to.y = A.solids.height(to.x, to.z, target.pos.y + 0.4) + 0.1;
      const long = high(muzzle, to, 40, v);
      if (!long) return;
      const speed = v.length();
      A.shoot({
        from: who, gun, kind: 'canister', at: muzzle, dir: v.divideScalar(speed), speed, damage: 0, pen: 40, shield: 1, armor: 1, color: '#ff7a3a', size: 0.1,
        goal: to.clone(), fuse: long, burst: { r: 3.7, damage }
      });
      A.fx.warn(to.clone(), 3.7, long);
      A.fx.muzzle(muzzle, dir, 0.6, false);
    } else if (g.fires === 'arc') {
      target.aimAt(c);
      if (c.distanceTo(muzzle) > g.reach + 1) return;
      const body = (who as { person?: Person }).person;
      this.arcs.push({ from: (o) => (body ? body.muzzle(o) : o.copy(muzzle)), to: (o) => target.aimAt(o), left: 0.15, power: 0.9, color: '#b06aff' });
      strike(A.fx, c, 0.6);
      const d: Damage = { amount: damage, dir: dir.clone(), point: c.clone(), zone: 'body', from: who, kind: 'shock', pen: 40, shield: 1.6, armor: 1 };
      this.seen(d, target, target.hurt(d));
    } else this.tricks[gun]?.rival?.(who, muzzle, at, dir, target);
    if (g.push && target === this.me && target.pos.distanceTo(muzzle) < 7) this.me.vel.addScaledVector(way.copy(dir).setY(0), g.push * 0.6);
  }

  // ------------------------------------------------------------------ every frame

  public update(dt: number): void {
    const A = this.arena;
    const p = this.me;
    const g = GUNS[this.gun];
    if (this.rings && (this.ringFor -= dt) <= 0) this.rings = 0;
    this.shock.forEach((n, id) => this.shock.set(id, n > 0 ? Math.max(0, n - 0.3 * dt) : Math.min(0, n + 0.35 * dt)));
    this.clock += dt;
    // Each lightning keeps its shape for a few pictures.
    const beat = Math.floor(this.clock / 0.045);
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i];
      a.from(from);
      a.to(to);
      lightning(A.fx, from, to, a.power, a.color, beat * 31 + i);
      if ((a.left -= dt) <= 0) this.arcs.splice(i, 1);
    }
    // Barrels that turn, a wire that hums.
    const turns = p.alive && g.up ? p.spun : 0;
    this.whirr.set(null, turns > 0.03 ? 0.42 * turns : 0, 0.35 + 0.85 * turns);
    this.zapped += dt;
    this.hum.set(null, p.alive && g.fires === 'arc' ? (this.zapped < 0.2 ? 0.5 : 0.1 * p.aimK) : 0, this.zapped < 0.2 ? 1.1 : 0.8);
    if (turns > 0.98 && p.quiet < 0.1) this.steamFor = Math.min(1.4, this.steamFor + dt);
    else if (this.steamFor > 0 && p.quiet > 0.25) {
      this.steamFor -= dt;
      if (Math.random() < dt * 14) steam(A.fx, p.person.muzzle(e));
    }
    if (g.fires === 'canister' && p.alive && p.aimK > 0.4 && p.mag > 0 && !p.isReloading) {
      p.person.muzzle(q);
      p.aimRay(e, w);
      const dir = w.clone();
      const time = this.lobWay(dir, e.clone(), q);
      const load = CANISTERS[p.loadout.weapon.ammo];
      lob(A.fx, from, v, DROP, time, load.radius, load.color, (x, z, y) => A.solids.height(x, z, y));
    }
    for (const t of Object.values(this.tricks)) t.update(dt);
  }

  public dispose(): void {
    this.whirr.stop();
    this.hum.stop();
    this.arcs.length = 0;
    for (const t of Object.values(this.tricks)) t.dispose();
  }
}
