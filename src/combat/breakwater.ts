import * as THREE from 'three';
import { Foe, rnd } from '../ai/foe';
import { T } from '../config/tuning';
import { feathers } from '../fx/arsenal';
import { beam, breached, sweep, threat } from '../fx/household';
import { Surface } from '../world/solids';
import type { Arsenal } from './arsenal';
import { GUNS } from './ballistics';
import { Damage, enemies, firstTarget, rayShape, Target } from './targets';
import { personOf, Trick } from './trick';

/** What is left of the light behind every wall, and how many walls it goes through. */
const WALL = 0.85;
const WALLS = 6;
/** The places on a body, the hardest first. The light goes through all of them, and the softest one counts. */
const SOFT = ['shield', 'leg', 'body', 'rotor', 'head', 'weak'];
const soft = (zone: string): number => SOFT.findIndex((x) => zone.startsWith(x));
/** Whoever stands in it reels: seconds, metres a second along the beam, and up. */
const REELS = { seconds: 0.9, push: 7, up: 4 };
/** A rival's lamp: seconds until it goes off, and how long before that it stops following. */
const THEIRS = { charge: 1.35, locked: 0.4 };
/** Nobody aims well while they look into the lamp: how bright it has to be, how far that works, and how close to its middle. */
const DAZZLES = { from: 0.55, reach: 45, cone: Math.cos(0.45) };
/** So long the sound of the lamp takes to run up, in seconds. It ends with the shot. */
const LAMP = 1.85;

/** A rival who is about to fire. */
interface Aim {
  who: Target;
  target: Target;
  at: THREE.Vector3;
  t: number;
}

const from = new THREE.Vector3();
const to = new THREE.Vector3();
const dir = new THREE.Vector3();
const c = new THREE.Vector3();
const e = new THREE.Vector3();
const n = new THREE.Vector3();

/** Breakwater: ninety years a lighthouse. It takes a while to get going, and then nothing is in its way, not even walls. */
export class Breakwater implements Trick {
  private aims: Aim[] = [];
  /** Where the lamp stands, and what stops its hum. */
  private turn = 0;
  private hum: (() => void) | null = null;
  private was = 0;
  /** Seconds until the gull has something to say about it. */
  private gull = -1;

  constructor(private A: Arsenal) {}

  public fire(way: THREE.Vector3, eye: THREE.Vector3, muzzle: THREE.Vector3): void {
    const A = this.A;
    const p = A.me;
    const st = p.stats;
    A.begin(p, muzzle, from);
    const { reach } = GUNS.breakwater;
    if (!A.meant(way, eye, 1e4, reach, to)) {
      // A wall is no aim for it: whoever stands behind it on the same line is, or else a place some way off.
      const met = firstTarget(A.arena.targets, eye, way, reach, (t) => t === p, 0.1);
      to.copy(eye).addScaledVector(way, met ? met.dist : Math.max(20, to.distanceTo(eye)));
    }
    dir.subVectors(to, from);
    if (dir.length() > 1.5) dir.normalize();
    else dir.copy(way);
    let met = 0;
    let killed = 0;
    let through = false;
    const walls = this.shine(from, dir, reach, p, to, (t, zone, at, force, behind) => {
      const d: Damage = { amount: st.fleshDamage * T.damage.v * force * A.arena.oddities.boost(t), dir: dir.clone(), point: at, zone, from: p, kind: 'bullet', gun: true, pen: st.penPower, shield: st.shieldMult, armor: st.arcArmorMult };
      A.arena.knacks.aim(d, t);
      const r = t.hurt(d);
      A.seen(d, t, r);
      A.daze(t, REELS.seconds, REELS.push, dir, REELS.up);
      met++;
      if (r.killed) killed++;
      through ||= behind;
    });
    beam(A.arena.fx, from, to);
    A.arena.fx.shake += 0.5;
    A.arena.fx.flash = Math.max(A.arena.fx.flash, 0.18);
    this.quiet();
    this.gull = 0.55;
    const gun = p.person.gun?.quirk;
    if (gun) feathers(A.arena.fx, gun.at(c), 5, ['#ffffff', '#e8ecef', '#c9d2d8'], false);
    if (met > 1) A.word('lined', 0.6);
    else if (through) A.word('breached', 0.6);
    else if (killed || walls) A.word('beamed', 0.6);
    A.once('breakwater', 'The light goes through walls, and through everybody behind them');
  }

  /**
   * One straight line of light: everybody in it once, through every wall but not into the ground. Writes its end and
   * returns the number of walls.
   */
  private shine(start: THREE.Vector3, way: THREE.Vector3, far: number, who: Target, end: THREE.Vector3, hit: (t: Target, zone: string, at: THREE.Vector3, force: number, behind: boolean) => void, walls = WALLS): number {
    const { solids, targets, fx, sound } = this.A.arena;
    // Everybody whom the line touches, the nearest first.
    const row: { t: Target; zone: string; d: number }[] = [];
    for (const t of targets) {
      if (!t.alive || t === who || !enemies(who.team, t.team)) continue;
      t.center(c).sub(start);
      const along = c.dot(way);
      if (along < -t.reach || along - t.reach > far || c.lengthSq() - along * along > (t.reach + 0.2) ** 2) continue;
      let best = Infinity;
      let zone = '';
      for (const s of t.shapes()) {
        const d = rayShape(start, way, s, far, 0.16);
        if (d < 0) continue;
        best = Math.min(best, d);
        if (!zone || soft(s.zone) > soft(zone)) zone = s.zone;
      }
      if (best < Infinity) row.push({ t, zone, d: best });
    }
    row.sort((a, b) => a.d - b.d);
    const at = start.clone();
    let gone = 0;
    let force = 1;
    let count = 0;
    let i = 0;
    for (;;) {
      const wall = solids.ray(at.x, at.y, at.z, way.x, way.y, way.z, far - gone);
      const stop = gone + (wall ? wall.dist : far - gone);
      const kind = wall?.kind ?? Surface.Ground;
      if (wall) n.set(wall.nx, wall.ny, wall.nz);
      for (; i < row.length && row[i].d <= stop; i++) hit(row[i].t, row[i].zone, start.clone().addScaledVector(way, row[i].d), force, count > 0);
      end.copy(start).addScaledVector(way, stop);
      if (!wall) return count;
      breached(fx, end, n, way, kind);
      sound.impact(end, kind);
      if (kind === Surface.Ground || count >= walls) return count;
      count++;
      force *= WALL;
      gone = stop + 0.06;
      at.copy(start).addScaledVector(way, gone);
    }
  }

  // ------------------------------------------------------------------ in the hands of rivals

  /** One sees where it will go, and it does not go through walls. */
  public rival(who: Target, _muzzle: THREE.Vector3, _at: THREE.Vector3, _dir: THREE.Vector3, target: Target): void {
    if (this.aims.some((a) => a.who === who)) return;
    this.aims.push({ who, target, at: target.center(new THREE.Vector3()), t: 0 });
    this.A.arena.sound.play('lamp', who.pos, 0.9, LAMP / THEIRS.charge);
  }

  /** True when it is over. */
  private threaten(a: Aim, dt: number): boolean {
    const A = this.A.arena;
    const person = personOf(a.who);
    if (!a.who.alive || !person || (a.who instanceof Foe && a.who.stunned > 0.3)) return true;
    a.t += dt;
    if (a.t < THEIRS.charge - THEIRS.locked) a.at.lerp(a.target.center(c), 1 - Math.exp(-7 * dt));
    const muzzle = person.muzzle(e);
    dir.subVectors(a.at, muzzle).normalize();
    const { reach, foe } = GUNS.breakwater;
    if (a.t < THEIRS.charge) {
      const wall = A.solids.ray(muzzle.x, muzzle.y, muzzle.z, dir.x, dir.y, dir.z, reach);
      // It ends at whom it follows. Once it stands still it shows all of the way.
      const far = Math.min(wall ? wall.dist : reach, a.t < THEIRS.charge - THEIRS.locked ? muzzle.distanceTo(a.at) : reach);
      threat(A.fx, muzzle, to.copy(muzzle).addScaledVector(dir, far), a.t / THEIRS.charge);
      sweep(A.fx, muzzle, dir, a.t / THEIRS.charge, a.t * 11, dt);
      return false;
    }
    from.copy(muzzle);
    this.shine(from, dir, reach, a.who, to, (t, zone, at) => {
      const d: Damage = { amount: foe.hit * T.foeDamage.v, dir: dir.clone(), point: at, zone, from: a.who, kind: 'bullet', pen: 50, shield: 1, armor: 1 };
      this.A.seen(d, t, t.hurt(d));
      if (t === A.player) t.vel.addScaledVector(c.copy(dir).setY(0), 5);
    }, 0);
    beam(A.fx, from, to, true);
    person.recoil(1.4);
    A.sound.shot('breakwater', false, from.clone());
    A.noise(a.who.pos, GUNS.breakwater.noise! * 0.75, a.who, 'shot');
    return true;
  }

  // ------------------------------------------------------------------ every frame

  private quiet(): void {
    this.hum?.();
    this.hum = null;
  }

  /** Whoever sees the player in this light has to find their aim anew. */
  private dazzle(): void {
    const A = this.A;
    for (const t of A.arena.targets) {
      const track = t instanceof Foe && t.alive ? t.senses.tracks.get(A.me.id) : undefined;
      if (!track?.visible) continue;
      const d = t.center(c).sub(from).length();
      if (d > DAZZLES.reach || c.dot(dir) < d * DAZZLES.cone) continue;
      track.watched = 0;
      if (enemies(t.team, A.me.team)) A.once('dazzled', 'Whoever looks into the lamp shoots wide');
    }
  }

  public update(dt: number): void {
    const A = this.A;
    const { fx, sound } = A.arena;
    const p = A.me;
    for (let i = this.aims.length - 1; i >= 0; i--) if (this.threaten(this.aims[i], dt)) this.aims.splice(i, 1);
    if (this.gull > 0 && (this.gull -= dt) <= 0) sound.play('gull', null, 0.55, rnd(0.94, 1.08));
    if (p.loadout.weapon.platform !== 'breakwater') {
      this.quiet();
      return;
    }
    const k = p.alive ? p.spun : 0;
    // The hum runs up with the lamp as long as the trigger is held, and breaks off when it is let go.
    const rising = k > this.was && p.quiet < 0.06;
    if (rising && !this.hum) {
      this.hum = sound.begin('lamp', 0.75, LAMP - (1 - k) * GUNS.breakwater.spinUp!);
      if (k < 0.3) A.word('surge', 0.2);
    } else if (this.hum && !rising && k < 1) this.quiet();
    this.was = k;
    const quirk = p.person.gun?.quirk;
    if (quirk) quirk.charge = k;
    if (k < 0.02) return;
    this.turn += (3 + 13 * k * k) * dt;
    p.person.muzzle(from);
    p.aimRay(e, dir);
    sweep(fx, from, dir, k, this.turn, dt);
    if (k > DAZZLES.from) this.dazzle();
  }

  public dispose(): void {
    this.quiet();
    this.aims.length = 0;
  }
}
