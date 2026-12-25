import * as THREE from 'three';
import { talks } from '../ai/chatter';
import { Foe, rnd } from '../ai/foe';
import { isGiant } from '../ai/wardens';
import type { Loop } from '../audio/sound';
import { flakes, flurry, snowed } from '../fx/gadgets';
import { weatherUniforms } from '../world/materials';
import { Antic, Thrown, Touch } from './antic';
import type { Gadgets } from './gadgets';
import { enemies, Target } from './targets';
import { personOf } from './trick';

/** The winter under the glass: metres, seconds, and how long it takes to come and to go. */
const WINTER = { r: 5.5, long: 6, comes: 0.35, goes: 0.6 };
/** Seconds in the snow until somebody is a snowman, and for how long. The giants only shiver. */
const FROST = { takes: 0.55, lasts: 5, shiver: 1.2 };
/** Nobody catches the same winter twice. */
const ONCE = -99;
/** Whatever hits a snowman breaks him: a share of all he can take, and no more than this. */
const BREAKS = { share: 0.45, most: 130 };
/** What is left of him melts between these seconds. It lies so many metres beside his pack, or nobody would find that. */
const HEAP = { from: 40, to: 58, aside: 0.72 };
/** Radius and middle of the glass ball, and the snowman's height, as they were modelled. */
const BALL = { r: 0.108, y: 0.162 };
const MAN = 0.3;

interface Winter {
  who: Target;
  at: THREE.Vector3;
  t: number;
  /** Seconds that somebody has stood in the snow. */
  cold: Map<Foe, number>;
  music: Loop;
}

interface Snowman {
  by: Target;
  left: number;
  /** What he could still take a moment ago: less of it now means that something has hit him. */
  health: number;
  tall: number;
  falls: number;
}

interface Heap {
  at: THREE.Vector3;
  tall: number;
}

const UP = new THREE.Vector3(0, 1, 0);
const AHEAD = new THREE.Vector3(0, 0, 1);
const c = new THREE.Vector3();
const p = new THREE.Vector3();
const way = new THREE.Vector3();
const turn = new THREE.Quaternion();
const q = new THREE.Quaternion();
const NONE = new THREE.Quaternion();

/** Snow Day: the glass grows into a dome with a winter in it, and whoever stays inside becomes a snowman. */
export class Snowday implements Antic {
  private winters: Winter[] = [];
  private men = new Map<Foe, Snowman>();
  private heaps = new Map<Foe, Heap>();

  constructor(private g: Gadgets) {}

  public touch(x: Thrown, hit: Touch): boolean {
    const { arena } = this.g;
    const at = x.p.clone().setY(arena.solids.height(x.p.x, x.p.z, x.p.y));
    snowed(arena.fx, at, WINTER.r);
    arena.sound.play('on-crystal', x.p, 1, rnd(1.05, 1.2));
    arena.sound.play('freeze', x.p, 1);
    arena.noise(at, 26, x.who, 'thing');
    this.winters.push({ who: x.who, at, t: 0, cold: new Map(), music: arena.sound.loop('musicbox', 0) });
    if (hit.on instanceof Foe && !isGiant(hit.on)) this.freeze(hit.on, x.who, this.winters[this.winters.length - 1]);
    return true;
  }

  public update(dt: number): void {
    const { value: white } = weatherUniforms.uWinter;
    for (const w of white) w.w = 0;
    for (let i = this.winters.length - 1; i >= 0; i--) if (this.snow(this.winters[i], dt, white[i])) this.winters.splice(i, 1);
    this.men.forEach((m, foe) => this.stand(foe, m, dt));
    const { cast } = this.g;
    this.heaps.forEach((h, foe) => {
      const k = 1 - THREE.MathUtils.smoothstep(foe.deadFor, HEAP.from, HEAP.to);
      if (!foe.body.parent || k <= 0.05) {
        this.heaps.delete(foe);
        return;
      }
      foe.body.visible = false;
      cast.add('heap', h.at, turn.setFromAxisAngle(UP, foe.yaw), (k * h.tall) / MAN);
    });
  }

  /** One step of a winter; there is snow on everything in it. True when it is over. */
  private snow(w: Winter, dt: number, white?: THREE.Vector4): boolean {
    const { arena, cast } = this.g;
    w.t += dt;
    const come = Math.min(1, w.t / WINTER.comes);
    const go = THREE.MathUtils.clamp((WINTER.long - w.t) / WINTER.goes, 0, 1);
    if (go <= 0) {
      w.music.stop();
      return true;
    }
    const r = WINTER.r * (1 - (1 - come) ** 3) * go ** 0.5;
    const size = r / BALL.r;
    cast.add('dome', p.copy(w.at).setY(w.at.y + 0.3 - BALL.y * size), NONE, size);
    white?.set(w.at.x, w.at.y + 0.3, w.at.z, r);
    flurry(arena.fx, w.at, r, come * go, dt);
    w.music.set(w.at, come * go);
    for (const t of arena.targets) {
      if (!(t instanceof Foe) || !t.alive || this.men.has(t) || !enemies(w.who.team, t.team) || !this.inside(w, t, r)) continue;
      const cold = (w.cold.get(t) ?? 0) + dt;
      w.cold.set(t, cold);
      if (cold < FROST.takes) continue;
      if (!isGiant(t)) this.freeze(t, w.who, w);
      else {
        w.cold.set(t, ONCE);
        t.daze(FROST.shiver);
        flakes(arena.fx, t.pos, 2.2, true);
        arena.sound.play('freeze', t.pos, 0.8, 0.7);
      }
    }
    return false;
  }

  private inside(w: Winter, t: Target, r: number): boolean {
    t.center(c);
    if (Math.hypot(c.x - w.at.x, c.z - w.at.z) > r || c.y < w.at.y - 1 || c.y > w.at.y + r) return false;
    return this.g.arena.solids.clear(w.at.x, w.at.y + 1.1, w.at.z, c.x, c.y, c.z);
  }

  /** From now on he is a snowman, with a winter round him or without. */
  public freeze(foe: Foe, by: Target, w?: Winter): void {
    if (!foe.alive || this.men.has(foe)) return;
    w?.cold.set(foe, ONCE);
    const { fx, sound } = this.g.arena;
    const tall = personOf(foe) ? 1.85 : 0.45 + foe.spec.tall * 0.85;
    this.men.set(foe, { by, left: FROST.lasts, health: foe.hp + foe.shield, tall, falls: 0 });
    flakes(fx, foe.pos, tall, false);
    sound.play('snowman', foe.pos, 0.9, rnd(0.92, 1.1));
  }

  private stand(foe: Foe, m: Snowman, dt: number): void {
    const { solids } = this.g.arena;
    m.left -= dt;
    const hit = foe.hp + foe.shield < m.health - 0.5;
    if (!foe.alive || hit || m.left <= 0) {
      this.thaw(foe, m, hit || !foe.alive);
      return;
    }
    foe.stunned = Math.max(foe.stunned, 0.15);
    foe.vel.set(0, 0, 0);
    foe.body.visible = false;
    // Snowmen do not fly.
    const floor = solids.height(foe.pos.x, foe.pos.z, foe.pos.y);
    if (foe.pos.y > floor + 0.02) foe.pos.y = Math.max(floor, foe.pos.y - (m.falls += 18 * dt) * dt);
    else m.falls = 0;
    // He gets the shivers before he is himself again.
    turn.setFromAxisAngle(UP, foe.yaw);
    if (m.left < 0.9) turn.multiply(q.setFromAxisAngle(AHEAD, 0.05 * Math.sin(m.left * 46)));
    this.g.cast.add('snowman', foe.pos, turn, m.tall / MAN);
  }

  private thaw(foe: Foe, m: Snowman, broken: boolean): void {
    const { fx, sound } = this.g.arena;
    const person = personOf(foe);
    this.men.delete(foe);
    foe.body.visible = true;
    flakes(fx, foe.pos, m.tall, broken);
    sound.play('thaw', foe.pos, 1, broken ? rnd(0.9, 1) : rnd(1.15, 1.3));
    if (broken && foe.alive) this.g.hurt(m.by, foe, Math.min(BREAKS.most, foe.maxHp * BREAKS.share), way.subVectors(foe.pos, m.by.pos).setY(0), 'shock');
    if (foe.alive) {
      foe.stunned = Math.max(foe.stunned, 0.4);
      if (talks(foe)) this.g.arena.say(foe, 'thaw');
    } else if (person) this.heaps.set(foe, { at: this.beside(foe), tall: m.tall });
  }

  /** Where the snow goes: to his left, or to his right when there is a wall. */
  private beside(foe: Foe): THREE.Vector3 {
    const { solids } = this.g.arena;
    const { x, y, z } = foe.pos;
    const at = foe.pos.clone();
    for (const side of [1, -1]) {
      at.set(x + side * HEAP.aside * Math.cos(foe.yaw), y, z - side * HEAP.aside * Math.sin(foe.yaw));
      if (solids.clear(x, y + 0.4, z, at.x, y + 0.4, at.z)) break;
    }
    return at.setY(solids.height(at.x, at.z, y));
  }

  public clear(): void {
    for (const w of this.winters) w.music.stop();
    this.winters.length = 0;
    for (const foe of [...this.men.keys(), ...this.heaps.keys()]) foe.body.visible = true;
    this.men.clear();
    this.heaps.clear();
    for (const w of weatherUniforms.uWinter.value) w.w = 0;
  }
}
