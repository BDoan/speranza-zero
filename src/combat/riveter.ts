import * as THREE from 'three';
import { Foe, rnd } from '../ai/foe';
import { T } from '../config/tuning';
import { ember, Many, rivetPop } from '../fx/household';
import { Tile } from '../fx/sprites';
import { newEntityLight } from '../world/materials';
import type { Arsenal, Gauge } from './arsenal';
import { Damage, enemies, Target } from './targets';
import { Grip, Trick } from './trick';

/** Seconds after the last shot until all rivets go off; sooner while the gun is empty or being loaded. */
const WAIT = 1.5;
const SOON = 0.5;
/** From the first to the last one: seconds at most, and between two of them. */
const ROW = { most: 0.9, gap: 0.075 };
/** What one of them does: metres, damage, and how much more for every one before it in the same body. */
const POP = { r: 2.2, damage: 48, more: 0.1 };
/** A rival's rivets go off by themselves. */
const THEIRS = { r: 2.1, damage: 7, fuse: 1.5 };
const MOST = 48;
/** So many make the ring round the aim full. */
const FULL = 12;
/** Larger than life. */
const SIZE = 2.8;

interface Rivet {
  from: Target;
  grip: Grip;
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  /** Seconds until it goes off; Infinity while it waits for the clock. */
  due: number;
}

const c = new THREE.Vector3();
const way = new THREE.Vector3();
const p0 = new THREE.Vector3();
const DOWN = new THREE.Vector3(0, -1, 0);
const WHITE = new THREE.Color(1, 1, 1);

/** Riveter: a stapler for complaints. Every rivet stays where it hit, and when the shooting stops, the clock runs out for all of them at once. */
export class Riveter implements Trick {
  private list: Rivet[] = [];
  private light = newEntityLight();
  private lightWait = 0;
  private many: Many | null = null;
  /** Seconds since the last shot, and until the next tick of the clock. */
  private idle = 0;
  private tick = 0;
  /** 1 with every tick, then less. */
  private beat = 0;
  /** So long the clock still rings. */
  private rings = 0;
  /** How many have gone off in whom, this time. */
  private before = new Map<Target, number>();

  constructor(private A: Arsenal) {}

  /** The player's rivets that wait. */
  private get waiting(): number {
    let k = 0;
    for (const r of this.list) if (r.due === Infinity) k++;
    return k;
  }

  public get gauge(): Gauge | null {
    const k = this.waiting;
    return k ? { kind: 'charge', v: Math.min(1, k / FULL) } : null;
  }

  /** The clock starts anew with every shot. */
  public fired(): void {
    this.idle = 0;
    this.tick = 0;
  }

  /** A bullet out of this gun has met somebody or something. */
  public stick(from: Target, on: Target | null, at: THREE.Vector3, dir: THREE.Vector3): void {
    const mine = from === this.A.me;
    this.many ??= new Many(this.A.arena.scene, this.A.loose('riveter', 'shot', this.light), MOST);
    if (this.list.length >= MOST) this.list.splice(Math.max(0, this.list.findIndex((r) => r.from !== this.A.me)), 1);
    this.list.push({ from, grip: new Grip(on, at, dir), at: at.clone(), turn: new THREE.Quaternion(), due: mine ? Infinity : THEIRS.fuse + rnd(0, 0.25) });
    if (mine) {
      this.A.once('riveter', 'Rivets go off together, as soon as you stop');
      this.A.word('rivet', 0.4);
    } else if (!on && at.distanceTo(this.A.me.pos) < 14) {
      const { fx, solids } = this.A.arena;
      const floor = solids.height(at.x, at.z, at.y);
      if (at.y - floor < 1.6 && !this.list.some((r) => r.from !== this.A.me && r.at !== this.list[this.list.length - 1].at && r.at.distanceTo(at) < 1.4)) fx.warn(p0.copy(at).setY(floor), THEIRS.r, THEIRS.fuse);
    }
  }

  /** The time is up: one after the other, in the order they were fired. */
  private ring(): void {
    const A = this.A;
    const k = this.waiting;
    const gap = Math.min(ROW.gap, ROW.most / k);
    let i = 0;
    for (const r of this.list) if (r.due === Infinity) r.due = 0.14 + gap * (i++ + rnd(-0.3, 0.3));
    this.rings = 0.2 + gap * k;
    this.before.clear();
    A.arena.sound.play('alarm', null, 0.75);
    A.arena.noise(A.me.pos, 60, A.me, 'blast');
    if (k > 5) A.word('rivets', 0.3 + gap * k);
  }

  private pop(r: Rivet): void {
    const A = this.A.arena;
    const mine = r.from === this.A.me;
    const spec = mine ? POP : THEIRS;
    const at = r.at;
    const host = r.grip.on;
    const row = (host && this.before.get(host)) || 0;
    if (host) this.before.set(host, row + 1);
    rivetPop(A.fx, at, Math.min(1, row / 8));
    A.sound.play('pop', at, 0.75, rnd(1.05, 1.5) + 0.03 * row);
    A.fx.shake += 0.08 * Math.max(0, 1 - A.player.pos.distanceTo(at) / 14);
    if (mine && row > 3 && !this.list.some((x) => x !== r && x.due < Infinity && x.grip.on === host)) {
      // The last one of many has the last word.
      A.fx.explosion(at, 0.5);
      A.sound.play('boom', at, 0.6, 1.25);
    }
    if (!host) A.fx.hole(at, way.set(0, 0, 1).applyQuaternion(r.turn), 0.5, Tile.Scorch, 1.2, 1.6);
    for (const t of [...A.targets]) {
      if (!t.alive || !enemies(r.from.team, t.team)) continue;
      t.center(c);
      const d = Math.max(0, c.distanceTo(at) - t.reach * 0.4);
      if (t !== host && (d > spec.r || !A.solids.clear(at.x, at.y, at.z, c.x, c.y, c.z))) continue;
      way.subVectors(c, at);
      if (way.lengthSq() < 1e-4) way.set(0, 1, 0);
      way.normalize();
      const k = t === host ? 1 + POP.more * row : 1 - 0.7 * (d / spec.r) ** 1.5;
      const dmg: Damage = { amount: spec.damage * k * (mine ? T.damage : T.foeDamage).v, dir: way.clone(), point: t === host ? at.clone() : c.clone(), zone: 'body', from: r.from, kind: 'blast', pen: 45, shield: 1, armor: 1 };
      this.A.seen(dmg, t, t.hurt(dmg));
      if (t instanceof Foe) t.toss(way, 2.6, 3.4);
    }
  }

  public update(dt: number): void {
    const A = this.A;
    const { sound, fx, solids } = A.arena;
    const p = A.me;
    const quirk = p.person.gun?.quirk;
    if (quirk && this.rings > 0) this.rings -= dt;
    if (!this.many) return;
    // ---- the clock
    const k = this.waiting;
    let up = 0;
    this.beat = Math.max(0, this.beat - dt * 6);
    if (k) {
      this.idle += dt;
      up = this.idle / (p.mag <= 0 || p.isReloading || !p.alive ? SOON : WAIT);
      if (up > 0.2 && (this.tick -= dt) <= 0) {
        this.tick = 0.3 - 0.23 * Math.min(1, up);
        this.beat = 1;
        sound.play('clock', null, 0.4 + 0.35 * up, 0.9 + 0.5 * up);
        if (k > 3) A.word('fuse');
      }
      if (up >= 1) this.ring();
    }
    if (quirk) quirk.fuse = this.rings > 0 ? 1 : Math.min(0.99, up);
    // ---- the rivets
    this.many.begin();
    const rolled = p.rolling;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const r = this.list[i];
      r.grip.place(r.at, r.turn);
      if (rolled && r.grip.on === p) {
        // A roll shakes them off. They still go off, but there.
        r.at.setY(solids.height(p.pos.x, p.pos.z, p.pos.y) + 0.03);
        r.grip = new Grip(null, r.at, DOWN);
        sound.tink(r.at);
      }
      r.due -= dt;
      if (r.due <= 0) {
        this.pop(r);
        this.list.splice(i, 1);
        continue;
      }
      const mine = r.from === p;
      const left = mine ? 1 - Math.min(1, up) : r.due / THEIRS.fuse;
      const beat = mine ? this.beat : 0.5 + 0.5 * Math.sin((1.6 - left) ** 2 * 26);
      ember(fx, way.set(0, 0, 0.03).applyQuaternion(r.turn).add(r.at), 1 - left, beat);
      this.many.add(r.at, r.turn, SIZE, WHITE);
    }
    this.many.end();
    if (this.list.length && (this.lightWait -= dt) <= 0) {
      this.lightWait = 0.1;
      A.arena.light(this.list[this.list.length - 1].at, this.light.uAmb.value);
    }
  }

  public dispose(): void {
    this.many?.dispose();
    this.list.length = 0;
  }
}
