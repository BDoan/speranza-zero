import * as THREE from 'three';
import { Foe, rnd } from '../ai/foe';
import { T } from '../config/tuning';
import { ablaze, splash, torch, yum } from '../fx/household';
import { smoulder } from '../fx/oddities';
import type { Arsenal, Gauge } from './arsenal';
import { GUNS } from './ballistics';
import { Damage, enemies, missAngle, Target } from './targets';
import { personOf, Trick } from './trick';

const RAD = Math.PI / 180;
/** Half the width of the flames, and what is left of them at their end. */
const CONE = 13 * RAD;
const END = 0.55;
/** Whoever has been in the flames burns on: damage a second, seconds. */
const BURNS = { damage: 14, long: 3.5 };
/** Nobody shoots on while their trousers are on fire. They run round in circles instead: seconds, metres a second, turns. */
const PANIC = { long: 1.5, speed: 6, turn: 4.6 };
/** Fire that stays on the ground: metres, damage a second, seconds, how many at most, metres between two. */
const PATCH = { r: 1.15, damage: 16, long: 3.6, most: 14, apart: 1 };
/** Fire bites this often, in seconds. */
const BITE = 0.3;
/** The marshmallow: how much of it is done in a second, from where to where it is golden, and what it is good for. */
const MALLOW = { rate: 0.3, from: 0.48, to: 0.86, heals: 15 };
/** Once it burns, everything burns better. */
const HOTTER = 1.22;
/** The roar is one sound for so many seconds. */
const ROAR = 0.7;

interface Victim {
  t: Target;
  from: Target;
  left: number;
  wait: number;
}

interface Patch {
  from: Target;
  at: THREE.Vector3;
  left: number;
  wait: number;
  phase: number;
}

const from = new THREE.Vector3();
const to = new THREE.Vector3();
const way = new THREE.Vector3();
const c = new THREE.Vector3();
const n = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Stoker: a barbecue with a pistol grip. Short, wide and hot, and there is a marshmallow on it. */
export class Stoker implements Trick {
  private victims = new Map<number, Victim>();
  private patches: Patch[] = [];
  /** Who runs in circles, for how many more seconds, and which way round. */
  private runners = new Map<Foe, { left: number; turn: number }>();
  /** Seconds since the player's last flames, and until the next roar. */
  private since = 9;
  private roar = 0;
  /** The same for rivals. */
  private roars = new Map<Target, number>();
  /** 0 white, 0.6 golden, 1 coal. */
  private roast = 0;
  private clock = 0;

  constructor(private A: Arsenal) {}

  public get gauge(): Gauge | null {
    // Full means: let go now.
    return this.roast > 0.03 && this.roast < 1 ? { kind: 'charge', v: Math.min(1, this.roast / MALLOW.from) } : null;
  }

  public fire(dir: THREE.Vector3, eye: THREE.Vector3, muzzle: THREE.Vector3): void {
    const A = this.A;
    const p = A.me;
    const st = p.stats;
    const { reach } = GUNS.stoker;
    A.begin(p, muzzle, from);
    A.meant(dir, eye, 60, reach + 3, to);
    way.subVectors(to, from);
    if (way.length() > 0.8) way.normalize();
    else way.copy(dir);
    const hot = this.roast >= 1;
    this.breathe(p, reach, hot);
    let toasted = false;
    for (const t of this.inside(p, reach)) {
      t.center(c);
      const d = c.distanceTo(from);
      const dead = this.scorch(p, t, st.fleshDamage * T.damage.v * (hot ? HOTTER : 1) * (1 - (1 - END) * Math.min(1, d / reach)));
      toasted ||= dead;
      if (!dead) this.light(p, t);
    }
    if (toasted) A.word('toasted', 0.5);
    if (this.since > 0.5) this.roar = 0;
    this.since = 0;
    A.word('stoked', 0.8);
    A.once('stoker', 'Let go while the marshmallow is golden. It heals');
  }

  public rival(who: Target, muzzle: THREE.Vector3, _at: THREE.Vector3, dir: THREE.Vector3): void {
    const A = this.A;
    const { reach, foe } = GUNS.stoker;
    A.begin(who, muzzle, from);
    way.copy(dir);
    this.breathe(who, reach - 1, false);
    for (const t of this.inside(who, reach - 1)) this.scorch(who, t, foe.hit * T.foeDamage.v);
    if ((this.roars.get(who) ?? -9) > this.clock - ROAR) return;
    this.roars.set(who, this.clock);
    A.arena.sound.shot('stoker', false, muzzle.clone());
  }

  /** The flames themselves, from `from` along `way`. */
  private breathe(who: Target, reach: number, hot: boolean): void {
    const { solids, fx } = this.A.arena;
    const wall = solids.ray(from.x, from.y, from.z, way.x, way.y, way.z, reach);
    const far = wall ? wall.dist : reach;
    if (wall) n.set(wall.nx, wall.ny, wall.nz);
    torch(fx, from, way, far, hot);
    c.copy(from).addScaledVector(way, far);
    if (wall) splash(fx, c, n);
    // What drips down burns on.
    if (Math.random() > 0.35) return;
    c.copy(from).addScaledVector(way, Math.max(1.2, far - 0.3) * rnd(0.55, 1));
    const floor = solids.height(c.x, c.z, c.y);
    if (c.y - floor < 2.2) this.spill(who, c.setY(floor));
  }

  private spill(who: Target, at: THREE.Vector3): void {
    const old = this.patches.find((x) => x.from === who && x.at.distanceToSquared(at) < PATCH.apart ** 2);
    if (old) {
      old.left = PATCH.long;
      return;
    }
    if (this.patches.length >= PATCH.most) this.patches.shift();
    this.patches.push({ from: who, at: at.clone(), left: PATCH.long, wait: BITE, phase: Math.random() });
  }

  /** Everybody the flames reach. */
  private inside(who: Target, reach: number): Target[] {
    const { targets, solids } = this.A.arena;
    return targets.filter((t) => {
      if (!t.alive || t === who || !enemies(who.team, t.team)) return false;
      t.center(c);
      if (c.distanceTo(from) > reach + t.reach * 0.4) return false;
      return missAngle(from, way, c, Math.min(1, t.reach * 0.6)) < CONE && solids.clear(from.x, from.y, from.z, c.x, c.y, c.z);
    });
  }

  /** True when somebody has had enough. Fire does not care about shields. */
  private scorch(who: Target, t: Target, amount: number, quiet = false): boolean {
    const d: Damage = { amount, dir: way.clone(), point: t.center(new THREE.Vector3()), zone: 'body', from: who, kind: 'fire', pen: 30, shield: 1, armor: 1 };
    // What burns on afterwards is not the gun any more.
    if (who === this.A.me && !quiet) {
      d.gun = true;
      this.A.arena.knacks.aim(d, t);
    }
    const r = t.hurt(d);
    if (!quiet || r.killed) this.A.seen(d, t, r);
    return r.killed;
  }

  private light(from: Target, t: Target): void {
    const v = this.victims.get(t.id);
    if (v) {
      v.left = BURNS.long;
      return;
    }
    this.victims.set(t.id, { t, from, left: BURNS.long, wait: BITE });
    const person = personOf(t);
    if (!person || !(t instanceof Foe)) return;
    this.A.daze(t, PANIC.long);
    person.stowed = true;
    this.runners.set(t, { left: PANIC.long, turn: Math.random() < 0.5 ? PANIC.turn : -PANIC.turn });
  }

  /** The gun goes on the back, and round they go. */
  private panic(dt: number): void {
    this.runners.forEach((r, foe) => {
      r.left -= dt;
      if (r.left <= 0 || !foe.alive) {
        this.runners.delete(foe);
        personOf(foe)!.stowed = false;
        return;
      }
      foe.yaw += r.turn * dt;
      way.set(Math.sin(foe.yaw), 0, Math.cos(foe.yaw));
      foe.vel.x = way.x * PANIC.speed;
      foe.vel.z = way.z * PANIC.speed;
      this.A.arena.fx.fire(c.copy(foe.pos).addScaledVector(way, -0.24).setY(foe.pos.y + 0.85), 0.6, 0.3, dt);
    });
  }

  public update(dt: number): void {
    const A = this.A;
    const p = A.me;
    this.clock += dt;
    this.since += dt;
    // ---- one sound for all of it
    if (this.since < 0.2 && (this.roar -= dt) <= 0) {
      this.roar = ROAR;
      A.arena.sound.shot('stoker', false);
    }
    this.marshmallow(dt);
    this.panic(dt);
    // ---- who burns, and what burns
    way.copy(UP);
    this.victims.forEach((v, id) => {
      v.left -= dt;
      if (!v.t.alive || v.left <= 0) {
        this.victims.delete(id);
        return;
      }
      if ((v.wait -= dt) > 0) return;
      v.wait = BITE;
      smoulder(A.arena.fx, v.t.center(c), Math.min(2.2, 0.6 + v.t.reach * 0.45));
      if (this.scorch(v.from, v.t, BURNS.damage * BITE * T.damage.v, true) && v.from === p) A.word('toasted', 0.5);
    });
    for (let i = this.patches.length - 1; i >= 0; i--) {
      const x = this.patches[i];
      x.left -= dt;
      if (x.left <= 0) {
        this.patches.splice(i, 1);
        continue;
      }
      if (x.at.distanceTo(p.pos) < 45) A.arena.fx.fire(x.at, 0.62 * Math.min(1, x.left * 1.4, (PATCH.long - x.left) * 5 + 0.3), x.phase, dt);
      if ((x.wait -= dt) > 0) continue;
      x.wait = BITE;
      for (const t of [...A.arena.targets]) {
        if (!t.alive || !enemies(x.from.team, t.team)) continue;
        if (Math.hypot(t.pos.x - x.at.x, t.pos.z - x.at.z) > PATCH.r + t.reach * 0.25 || Math.abs(t.pos.y - x.at.y) > 1) continue;
        this.scorch(x.from, t, PATCH.damage * BITE * (x.from === p ? T.damage.v : T.foeDamage.v * 0.35), true);
        if (x.from === p) this.light(p, t);
      }
    }
  }

  private marshmallow(dt: number): void {
    const A = this.A;
    const p = A.me;
    const quirk = p.person.gun?.quirk;
    if (!quirk || p.loadout.weapon.platform !== 'stoker') return;
    const { sound, fx } = A.arena;
    const was = this.roast;
    if (this.since < 0.2) {
      this.roast = Math.min(1, this.roast + MALLOW.rate * dt);
      if (this.roast >= MALLOW.from && was < MALLOW.from) sound.play('sizzle', null, 0.6);
      if (this.roast >= 1 && was < 1) {
        sound.play('flame', null, 0.6, 1.3);
        A.word('burnt', 0.2);
      }
    } else if (this.roast >= MALLOW.from && p.alive) {
      const good = this.roast < MALLOW.to;
      this.roast = 0;
      quirk.at(c);
      quirk.eat();
      if (good) {
        p.hp = Math.min(p.maxHp, p.hp + MALLOW.heals);
        sound.play('mallow', null, 0.8, rnd(0.95, 1.06));
        yum(fx, c);
        A.word('mallow', 0.5);
      } else fx.smoke(c, 0.12, 0.6, 0.5);
      return;
    } else this.roast = Math.max(0, this.roast - 0.12 * dt);
    quirk.roast = this.roast;
    if (this.roast >= 1) ablaze(fx, quirk.at(c));
  }

  public dispose(): void {
    this.victims.clear();
    this.runners.clear();
    this.patches.length = 0;
  }
}
