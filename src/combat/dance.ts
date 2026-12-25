import * as THREE from 'three';
import { Foe, rnd } from '../ai/foe';
import { Rival } from '../ai/rival';
import { isGiant, Warden } from '../ai/wardens';
import type { Loop } from '../audio/sound';
import type { Person, Reach } from '../entities/people';
import { mirrors, PARTY, spot, step, thump } from '../fx/gadgets';
import { Antic, Thrown, Touch } from './antic';
import type { Gadgets } from './gadgets';
import type { Target } from './targets';
import { DROP } from './throws';
import { personOf } from './trick';

/** The party: metres from which one hears the call, how high the ball hangs, how long it takes to get there, seconds of music. */
const BALL = { r: 11, high: 2.7, rises: 0.45, long: 5.5, half: 0.165 };
/** The giants leave early. */
const GIANT = 2.6;
/** Beats a second, as in the loop that plays. */
const TEMPO = 2;
/** Beams of light, and how far they reach. */
const BEAMS = 8;
const FAR = 13;

/** What an arm does, seen from the hips: where the hand is, where its fingers and its palm point. For the left side; +X is outwards. */
type Move = [at: THREE.Vector3, fingers: THREE.Vector3, palm: THREE.Vector3];
const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** A finger to the ceiling, a finger to the floor, and the other hand on the hip: that is all anybody needs to know. */
const UPWARDS: Move = [v(0.52, 1.98, 0.22), v(0.5, 0.85, 0.12), v(0, 0, 1)];
const DOWNWARDS: Move = [v(-0.26, 0.98, 0.36), v(-0.62, -0.7, 0.3), v(-0.4, 0.1, -0.9)];
const HIP: Move = [v(0.23, 1.02, 0.05), v(-0.25, -0.45, 0.85), v(-1, 0, 0)];
const STEPS: Move[] = [UPWARDS, DOWNWARDS, UPWARDS, DOWNWARDS, HIP, HIP, HIP, HIP];
/** The share of a beat that an arm needs to get there. */
const SNAP = 0.42;

/** One arm at this beat. The two sides take turns, four beats each. */
function swing(r: Reach, beats: number, out: 1 | -1, w: number): void {
  const n = Math.floor(beats) + (out > 0 ? 4 : 0);
  const a = STEPS[(n + 7) % 8];
  const b = STEPS[n % 8];
  const k = THREE.MathUtils.smoothstep(beats % 1, 0, SNAP);
  [r.at, r.fingers, r.palm].forEach((x, i) => {
    x.lerpVectors(a[i], b[i], k);
    x.x *= out;
  });
  r.w = w;
}

/** The whole dance. `w` 0..1: how much they are into it. */
function groove(p: Person, beats: number, w: number): void {
  p.beat = beats;
  swing(p.reach.l, beats, 1, w);
  swing(p.reach.r, beats, -1, w);
}

/** Takes the gun off the back again. */
function sober(p: Person): void {
  p.habit(null);
  p.beat = null;
  p.reach.l.w = p.reach.r.w = 0;
}

export interface Party {
  who: Target;
  /** Metres from which one hears it, seconds of music, how far its light reaches, and whether a ball hangs there. */
  r: number;
  long: number;
  far: number;
  ball: boolean;
  /** The loop that plays: two beats a second. */
  song: string;
  p: THREE.Vector3;
  /** Where it began, how high it goes, and the floor below. */
  start: number;
  top: number;
  floor: number;
  t: number;
  beat: number;
  look: number;
  fall: number;
  /** Only those dance who were there when it began. */
  bare?: boolean;
  music: Loop;
}

interface Dancer {
  party: Party;
  /** Seconds since they began, and until they have had enough. */
  age: number;
  left: number;
  round: number;
}

const UP = new THREE.Vector3(0, 1, 0);
const c = new THREE.Vector3();
const way = new THREE.Vector3();
const to = new THREE.Vector3();
const turn = new THREE.Quaternion();

/** Last Dance: a mirror ball goes up, the music starts, and nobody who sees it can help themselves. */
export class Dance implements Antic {
  private parties: Party[] = [];
  private dancers = new Map<Foe, Dancer>();
  /** The player dances as well, if there is nothing better to do: since so many seconds. */
  private joins = false;
  private since = 0;

  constructor(private g: Gadgets) {}

  public touch(x: Thrown, _hit: Touch): boolean {
    const { arena } = this.g;
    const { solids, sound } = arena;
    const floor = solids.height(x.p.x, x.p.z, x.p.y);
    const roof = solids.ray(x.p.x, x.p.y, x.p.z, 0, 1, 0, BALL.high + 1);
    const top = Math.max(x.p.y, Math.min(floor + BALL.high, roof ? x.p.y + roof.dist - 0.3 : Infinity));
    sound.play('scratch', x.p, 1);
    arena.noise(x.p, 30, x.who, 'thing');
    this.begin({ who: x.who, r: BALL.r, long: BALL.long, far: FAR, ball: true, song: 'disco', p: x.p.clone(), start: x.p.y, top, floor });
    return true;
  }

  /** Music from loudspeakers at this place, high over this floor. */
  public band(song: string, at: THREE.Vector3, floor: number, who: Target, r: number, long: number): Party {
    return this.begin({ who, r, long, far: r, ball: false, song, p: at.clone(), start: at.y, top: at.y, floor });
  }

  /** Music for these here: they have to dance for so many seconds, and nobody else. */
  public throw(at: THREE.Vector3, guests: Foe[], seconds: number): void {
    const floor = this.g.arena.solids.height(at.x, at.z, at.y);
    const p = at.clone().setY(floor + 1.6);
    const x = this.begin({ who: this.g.me, r: BALL.r, long: seconds, far: 0, ball: false, bare: true, song: 'disco', p, start: p.y, top: p.y, floor });
    for (const t of guests) if (t.alive && !this.dancers.has(t)) this.start(t, x);
  }

  private begin(x: Omit<Party, 't' | 'beat' | 'look' | 'fall' | 'music'>): Party {
    const party = { ...x, t: 0, beat: -1, look: 0, fall: 0, music: this.g.arena.sound.loop(x.song, 0) };
    this.parties.push(party);
    return party;
  }

  public update(dt: number): void {
    for (let i = this.parties.length - 1; i >= 0; i--) if (this.play(this.parties[i], dt)) this.parties.splice(i, 1);
    this.dancers.forEach((d, foe) => this.move(foe, d, dt));
    this.join(dt);
  }

  /** One step of a party. True when it is over. */
  private play(x: Party, dt: number): boolean {
    const { arena, cast } = this.g;
    const { fx, sound } = arena;
    x.t += dt;
    const beats = x.t * TEMPO;
    const over = x.t > x.long;
    if (x.bare) {
      // Whatever has set them off is still to be heard. Then the band takes over.
      x.music.set(x.p, over ? 0 : THREE.MathUtils.smoothstep(x.t, 0.9, 1.5));
      if (over) x.music.stop();
      else if (Math.floor(beats) > x.beat) this.beat(x, Math.floor(beats));
      return over;
    }
    if (!over) {
      const k = Math.min(1, x.t / BALL.rises);
      x.p.y = x.start + (x.top - x.start) * k * (2 - k);
      x.music.set(x.p, 1);
      if (Math.floor(beats) > x.beat) this.beat(x, Math.floor(beats));
      if ((x.look -= dt) <= 0) {
        x.look = 0.2;
        for (const t of arena.targets) if (t instanceof Foe && this.sees(t, x)) this.start(t, x);
      }
      this.light(x, beats, k);
    } else {
      // The music stops, and it comes down.
      x.music.set(x.p, 0);
      if (!x.ball) {
        x.music.stop();
        return true;
      }
      x.fall += DROP * dt;
      x.p.y -= x.fall * dt;
      if (x.p.y <= x.floor + BALL.half) {
        mirrors(fx, x.p);
        sound.play('on-crystal', x.p, 1, rnd(0.95, 1.1));
        x.music.stop();
        return true;
      }
    }
    if (!x.ball) return false;
    turn.setFromAxisAngle(UP, x.t * 2.2);
    c.copy(x.p).setY(x.p.y - BALL.half);
    cast.add('disco', c, turn, 1);
    cast.add('disco_move', c, turn.setFromAxisAngle(UP, x.t * 19), 1);
    return false;
  }

  private beat(x: Party, n: number): void {
    const { fx } = this.g.arena;
    x.beat = n;
    thump(fx, x.p, x.floor, PARTY[n % PARTY.length]);
    let i = n;
    this.dancers.forEach((d, foe) => {
      if (d.party !== x) return;
      const color = PARTY[++i % PARTY.length];
      step(fx, foe.pos, personOf(foe) ? 1.9 : foe.spec.tall * 1.1, color);
      if (!isGiant(foe)) return;
      fx.dust(foe.pos, 1.4, 5);
      fx.shake += 0.12;
      this.g.arena.sound.play('stomp', foe.pos, 0.8);
    });
    if (this.joins) step(fx, this.g.me.pos, 1.9, PARTY[n % PARTY.length]);
  }

  /** Coloured light that wanders over walls and floors. */
  private light(x: Party, beats: number, k: number): void {
    const { solids, fx } = this.g.arena;
    const bright = k * (1.25 - 0.5 * (beats % 1));
    for (let i = 0; i < BEAMS; i++) {
      const a = x.t * 1.1 + i * 2.4;
      const e = -0.15 - 0.55 * (0.5 + 0.5 * Math.sin(x.t * 1.3 + i * 1.9));
      way.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
      const hit = solids.ray(x.p.x, x.p.y, x.p.z, way.x, way.y, way.z, x.far);
      to.copy(x.p).addScaledVector(way, hit ? hit.dist - 0.03 : x.far);
      spot(fx, x.p, to, PARTY[(i + Math.floor(beats / 2)) % PARTY.length], bright, !!hit);
    }
  }

  private sees(t: Foe, x: Party): boolean {
    if (!t.alive || this.dancers.has(t) || t === x.who) return false;
    t.center(c);
    if (Math.hypot(c.x - x.p.x, c.z - x.p.z) > x.r + t.reach * 0.3 || Math.abs(c.y - x.p.y) > 5) return false;
    return this.g.arena.solids.clear(x.p.x, x.p.y - 0.1, x.p.z, c.x, c.y, c.z);
  }

  private start(foe: Foe, party: Party): void {
    if (foe instanceof Rival) {
      foe.getUp();
      foe.person.habit('dance');
      foe.person.stowed = true;
      this.g.arena.say(foe, 'dance');
    }
    foe.daze(0.3);
    this.dancers.set(foe, { party, age: 0, left: isGiant(foe) ? GIANT : 99, round: Math.random() < 0.5 ? -1 : 1 });
  }

  /** Keeps dancing, whatever happens to them. */
  private move(foe: Foe, d: Dancer, dt: number): void {
    d.age += dt;
    d.left -= dt;
    if (!foe.alive || d.left <= 0 || d.party.t > d.party.long) {
      this.leave(foe);
      this.dancers.delete(foe);
      return;
    }
    foe.stunned = Math.max(foe.stunned, 0.2);
    const beats = d.party.t * TEMPO;
    if (foe instanceof Rival) {
      groove(foe.person, beats, Math.min(1, d.age * 4));
      foe.yaw += 0.7 * d.round * Math.sin((beats * Math.PI) / 4) * dt;
      return;
    }
    if (!(foe instanceof Warden)) return;
    // Up on every beat, and from one side to the other.
    const { root } = foe.machine;
    root.position.y += (isGiant(foe) ? 0.45 : 0.3) * Math.abs(Math.sin(beats * Math.PI));
    root.rotation.z = (isGiant(foe) ? 0.12 : 0.26) * Math.sin(beats * Math.PI);
    foe.yaw += d.round * (isGiant(foe) ? 1.2 : 3) * dt;
  }

  private leave(foe: Foe): void {
    if (foe instanceof Rival) {
      sober(foe.person);
      foe.person.stowed = false;
      foe.person.fist(1);
    } else if (foe instanceof Warden) foe.machine.root.rotation.z = 0;
  }

  /** Nobody can just stand there. */
  private join(dt: number): void {
    const p = this.g.me;
    const near = this.parties.some((x) => x.t < x.long && Math.hypot(p.pos.x - x.p.x, p.pos.z - x.p.z) < x.r && Math.abs(p.pos.y - x.floor) < 3);
    const free = near && p.alive && !p.changing && !this.g.throwing && !p.busy && !p.rolling && !p.crouched && p.quiet > 1.2 && p.aimK < 0.05 && Math.hypot(p.vel.x, p.vel.z) < 0.1;
    this.since += dt;
    if (free) groove(p.person, this.parties[0].t * TEMPO, this.joins ? Math.min(1, this.since * 4) : 0);
    if (free === this.joins) return;
    this.joins = free;
    this.since = 0;
    if (free) p.person.habit('dance');
    else sober(p.person);
    // A throw has its own idea of what the hands do, and so has whoever changes guns.
    if (this.g.throwing || p.changing) return;
    p.person.stowed = free;
    if (!free) p.person.fist(1);
  }

  public clear(): void {
    for (const x of this.parties) x.music.stop();
    this.parties.length = 0;
    this.dancers.forEach((_, foe) => this.leave(foe));
    this.dancers.clear();
    this.join(0);
  }
}
