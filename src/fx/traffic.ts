import * as THREE from 'three';
import type { Effects } from './effects';
import type { Piece } from './furniture';
import type { Host } from './ruins';
import type { Thing } from './shapes';
import { Speaker } from './speaker';
import { Tile } from './sprites';
import type { Body, Part, Wreck, Wrecks } from './wrecks';
import { Yard } from './yard';

type V3 = readonly [number, number, number];
/** Something a machine says: the name of its recording, and the words. */
type Words = readonly [string, string];

/**
 * What is different from one kind of car to the next. All places are metres from its foot, in its own axes: it looks
 * along -z. They are those of `car`, `truck` and `bus` in tools/art/build.py.
 */
interface Model {
  name: string;
  /** Where its wheels are, how large they are, and how high their middle is. */
  wheels: readonly (readonly [number, number])[];
  round: number;
  axle: number;
  /** Where the fire starts, and where the flames come out of the wreck. */
  engine: V3;
  burns: readonly V3[];
  /** What shines at the front, and what blinks at the corners. */
  lamps: readonly V3[];
  corners: readonly V3[];
  /** Only what lies before this place (z) is thrown up; the rest stays on its frame. */
  cab?: number;
  /** Its signal, and how many seconds lie between two of them. */
  horn: string;
  pace: number;
  /** What it says when somebody shoots at it, one after the other. */
  calls: readonly Words[];
  /** What it says when it burns, how many seconds later it is over, and what it says once it is. */
  fire: readonly Words[];
  fuse: number;
  after: Words;
  chime: string;
  /** The bang: metres, and how much it hurts. */
  reach: number;
  harm: number;
  note: string;
  /** What is in it, by the dozen. */
  load: readonly (readonly [Thing, number, readonly string[]])[];
}

const MODELS: Record<string, Model> = {
  car: {
    name: 'Small car',
    wheels: [[-0.62, -1.02], [0.62, -1.02], [-0.62, 1.02], [0.62, 1.02]], round: 0.27, axle: 0.16,
    engine: [0, 0.76, -1.2],
    burns: [[0, 0.8, -1], [-0.62, 1, 0.1], [0.62, 1, 0.6]],
    lamps: [[-0.42, 0.5, -1.6], [0.42, 0.5, -1.6]],
    corners: [[-0.66, 0.46, -1.5], [0.66, 0.46, -1.5], [-0.66, 0.5, 1.55], [0.66, 0.5, 1.55]],
    horn: 'motor-horn', pace: 0.45,
    calls: [['car-1', 'Please step away from the vehicle.'], ['car-2', 'I said please.'], ['car-3', 'Not the paint.'], ['car-4', 'This car belongs to somebody’s grandma.']],
    fire: [['car-fire', 'Check engine.']], fuse: 2.7,
    after: ['car-after', 'Door ajar.'], chime: 'motor-chime',
    reach: 7.6, harm: 170, note: 'Total loss',
    load: [['shorts', 5, ['#fff6f2', '#ffd9de', '#d8ecff', '#fff3c4']], ['sock', 9, ['#d8323c', '#2f6fc4', '#f0a81e', '#2f9a5a']], ['sheet', 8, ['#ffffff', '#f6efdc']]]
  },
  truck: {
    name: 'Delivery lorry',
    wheels: [[-0.98, -2.1], [0.98, -2.1], [-0.98, 2], [0.98, 2]], round: 0.46, axle: 0.4,
    engine: [0, 1.3, -3.22],
    burns: [[0, 1.5, -3.25], [-0.4, 1.3, 0.2], [0.4, 1.3, 2]],
    lamps: [[-0.78, 1, -3.1], [0.78, 1, -3.1]],
    corners: [[-1.1, 0.9, -3], [1.1, 0.9, -3], [-1.1, 1, 3.2], [1.1, 1, 3.2]],
    cab: -1.24,
    horn: 'motor-beep', pace: 0.6,
    calls: [['truck-1', 'Attention. This vehicle is reversing.'], ['truck-2', 'Attention. This vehicle is being shot.']],
    fire: [['truck-fire', 'Attention. This vehicle is on fire.'], ['truck-bang', 'Attention. This vehicle is expl']], fuse: 5.1,
    after: ['truck-after', 'Attention. This vehicle is parked.'], chime: 'motor-beep',
    reach: 9, harm: 210, note: 'Express delivery',
    load: [['roll', 5, ['#ffffff']], ['book', 7, ['#7c2b2b', '#2c4a6b', '#3d5a35']]]
  },
  bus: {
    name: 'Line 42',
    wheels: [[-1.02, -2.75], [1.02, -2.75], [-1.02, 2.55], [1.02, 2.55]], round: 0.46, axle: 0.36,
    engine: [0, 1.2, 4.5],
    burns: [[0, 1.6, 4.5], [-1.26, 1.9, 1.6], [1.26, 1.9, -0.6]],
    lamps: [[-0.72, 0.98, -4.4], [0.72, 0.98, -4.4]],
    corners: [[-1.1, 0.95, -4.2], [1.1, 0.95, -4.2], [-1.05, 0.95, 4.3], [1.05, 0.95, 4.3]],
    horn: 'motor-bell', pace: 0.8,
    calls: [['bus-1', 'Stop requested.'], ['bus-2', 'Please do not shoot at the driver.']],
    fire: [['bus-fire', 'Next stop: everywhere.']], fuse: 3.6,
    after: ['bus-after', 'This service terminates here.'], chime: 'motor-bell',
    reach: 8.4, harm: 190, note: 'End of the line',
    load: [['duck', 14, ['#ffffff']]]
  }
};

/** The radiator whistles for so many seconds, and what comes down again for so many. */
const BOILS = 2.65;
const FALLS = 1.05;
/** What a lorry has to say when it burns takes so long, sentence by sentence. */
const SENTENCE = 2.6;
/** Three signals, a sentence, and again: so many times, unless somebody goes on shooting. */
const BARS = 3;
/** Smoke comes out from this part of what it can take. */
const SMOKES = 0.45;
/** Seconds that a wreck burns, and smokes. */
const BURNS = 15;
const SMOULDERS = 50;
const GRAVITY = 11;

/** A car that somebody has shot at. */
interface Ride {
  p: Piece;
  m: Model;
  yard: Yard;
  w: Wreck;
  /** What is thrown up in the end, and the wheels that are still on. */
  hull: Body;
  wheels: Body[];
  /** Glass that is still whole. */
  panes: Part[];
  voice: Speaker;
  mine: boolean;
  state: 'calls' | 'still' | 'burns' | 'flies' | 'wreck';
  /** Signals that are still to come, and how many things it has said. */
  bars: number;
  said: number;
  /** Seconds until something else happens to it. */
  next: number;
  /** What ends its sentence, and the whistle of its radiator, before their time. */
  hush: ((() => void) | null)[];
  /** It lies on its roof, or on its belly: so much lower than before. */
  over: boolean;
  sunk: number;
  /** How long it has been a wreck, and the last time that smoke came out. */
  age: number;
  puffed: number;
}

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const UP = new THREE.Vector3(0, 1, 0);
const a0 = new THREE.Vector3();
const a1 = new THREE.Vector3();
const a2 = new THREE.Vector3();
const q0 = new THREE.Quaternion();
const q1 = new THREE.Quaternion();

/** Cars, lorries and a bus. They call for help, they burn, they blow up, and even then they have something to say. */
export class Traffic {
  private rides = new Map<Piece, Ride>();

  constructor(private fx: Effects, private host: Host, private wrecks: Wrecks) {}

  public static knows(kind: string): boolean {
    return kind in MODELS;
  }

  public clear(): void {
    for (const { yard, hush } of this.rides.values()) {
      yard.whole();
      hush.forEach((end) => end?.());
    }
    this.rides.clear();
  }

  // ---------------------------------------------------------------- what happens to it

  /** A bullet: `worn` tells how much of it is left, from 0 to 1. */
  public hit(p: Piece, worn: number, from: THREE.Vector3, way: THREE.Vector3, mine: boolean): void {
    const r = this.ride(p);
    if (!r || r.state === 'flies' || r.state === 'wreck') return;
    r.mine = mine;
    this.crack(r, (at) => {
      const t = a1.subVectors(at, from).dot(way);
      return a1.addScaledVector(way, -t).length();
    }, 0.42, 1, way);
    if (r.state === 'burns') {
      // Every bullet brings it a little closer.
      r.next -= 0.12;
      return;
    }
    if (worn >= 1) this.ignite(r, r.m.fuse);
    else {
      this.wake(r);
      this.hop(r, 0.035, way);
    }
  }

  /** Something has gone off near it, `near` 0 to 1. */
  public blast(p: Piece, worn: number, from: THREE.Vector3, near: number, mine: boolean): void {
    const r = this.ride(p);
    if (!r || r.state === 'flies' || r.state === 'wreck') return;
    if (r.state !== 'burns') r.mine = mine;
    const way = a0.subVectors(p.mid, from).setY(0).normalize().clone();
    this.crack(r, (at) => at.distanceTo(from) / (0.8 + 5 * near), 1, 9, way);
    if (r.state === 'burns') r.next = Math.min(r.next, rnd(0.3, 0.8));
    else if (worn >= 1) this.ignite(r, rnd(0.7, 1.4));
    else {
      this.wake(r);
      this.hop(r, 0.05 + 0.2 * near, way);
    }
  }

  private ride(p: Piece): Ride | null {
    const known = this.rides.get(p);
    if (known) return known;
    const m = MODELS[p.kind];
    const w = p.house instanceof Yard ? this.wrecks.take(p.house, p.row) : null;
    if (!m || !w) return null;
    const yard = p.house as Yard;
    // Tyre and hub of each wheel. What is larger there is the body round it.
    const wheels = m.wheels.flatMap(([x, z]) => {
      const parts = w.rest.parts.filter(({ mid, half }) => a0.set(x, m.axle, z).distanceTo(mid) < 0.2 && Math.max(half.x, half.y, half.z) < m.round + 0.05);
      return parts.length ? [this.wrecks.loosen(w.rest, parts)] : [];
    });
    const { cab } = m;
    const hull = cab === undefined ? w.rest : this.wrecks.loosen(w.rest, w.rest.parts.filter((q) => q.mid.z < cab));
    if (cab === undefined) this.wrecks.refit(hull);
    const panes = [...new Set([...hull.parts, ...w.rest.parts])].filter((q) => yard.made(p.row, q.corners[0], 'glass'));
    const voice = new Speaker(m.name, p.at.clone(), p.max.y);
    const r: Ride = { p, m, yard, w, hull, wheels, panes, voice, mine: false, state: 'still', bars: 0, said: 0, next: 0, hush: [], over: false, sunk: 0, age: 0, puffed: 0 };
    this.rides.set(p, r);
    return r;
  }

  /** A place on it, in the world. */
  private spot(p: Piece, [x, y, z]: V3): THREE.Vector3 {
    return new THREE.Vector3(x, y, z).applyQuaternion(p.turn).add(p.at);
  }

  /** The nearest panes burst. Behind them it is dark. */
  private crack(r: Ride, far: (at: THREE.Vector3) => number, most: number, n: number, way: THREE.Vector3): void {
    const { p } = r;
    const near = r.panes
      .map((q) => {
        const at = q.mid.clone().applyQuaternion(p.turn).add(p.at);
        return { q, at, d: far(at) - 0.35 * Math.max(q.half.x, q.half.y, q.half.z) };
      })
      .filter((o) => o.d < most)
      .sort((a, b) => a.d - b.d)
      .slice(0, n);
    for (const { q, at } of near) {
      r.panes.splice(r.panes.indexOf(q), 1);
      r.yard.burn(p.row, q.corners, 0.02, 'plain');
      const share = this.fx.share(at);
      const out = a2.subVectors(at, p.mid).setY(0.25).normalize().clone();
      const big = Math.max(q.half.x, q.half.y, q.half.z);
      for (let i = 0; i < (6 + 14 * big) * share; i++) {
        a1.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiply(q.half).applyQuaternion(q.turn).applyQuaternion(p.turn).add(at);
        this.host.stuff.toss('shard', a1, a0.copy(out).multiplyScalar(rnd(0.8, 3.4)).addScaledVector(way, rnd(-1.4, 1)).add(a2.set(rnd(-0.9, 0.9), rnd(0.2, 2.2), rnd(-0.9, 0.9))), { color: pick(['#dff3f1', '#bfe3df', '#ffffff']), size: rnd(1, 1.9) });
      }
      this.fx.sparks(at, out, Math.ceil(7 * share), 1, 6, 1, '#eafffb', 7, 0.02, 0.4);
      this.host.say('on-glass', at, 0.9, rnd(0.85, 1.05), 0.06);
    }
  }

  /** It jumps where it stands, and rocks on its springs. The wheels stay on the road. */
  private hop(r: Ride, high: number, way: THREE.Vector3 | null = null): void {
    const { hull: b, p } = r;
    if (b.act && b.age < 0.05) return;
    const along = a0.set(0, 0, 1).applyQuaternion(p.turn).clone();
    // Pushed from the side it leans over, pushed from the front it nods.
    const tilt = way ? new THREE.Vector3().crossVectors(UP, way).multiplyScalar(high * 0.55) : along.multiplyScalar((Math.random() < 0.5 ? -1 : 1) * high * 0.5);
    const lean = tilt.length();
    if (lean < 1e-4) return;
    tilt.divideScalar(lean);
    this.wrecks.plan(b, () => {
      const t = b.age / 0.42;
      const k = t < 1 ? Math.exp(-3 * t) * (1 - t) : 0;
      b.q.setFromAxisAngle(tilt, lean * k * Math.sin(t * 13));
      b.p.copy(b.home).setY(b.home.y + high * k * Math.abs(Math.sin(t * 9.4)) * 2);
      return t < 1;
    }, true, true);
  }

  // ---------------------------------------------------------------- the alarm

  private wake(r: Ride): void {
    if (r.bars <= 0) r.next = 0.05;
    r.bars = Math.max(r.bars, BARS);
    r.state = 'calls';
  }

  /** Three signals, and then it says what it thinks of all this. */
  private bar(r: Ride): void {
    const { m, p } = r;
    const on = (): boolean => r.state === 'calls';
    for (let i = 0; i < 3; i++) this.fx.soon(i * m.pace, () => on() && this.signal(r));
    const words = m.calls[r.said % m.calls.length];
    this.fx.soon(3 * m.pace + 0.05, () => on() && this.speak(r, words));
    r.said++;
    r.bars--;
    r.next = 3 * m.pace + 2.7;
    this.host.lure(p.mid, 62, r.mine);
  }

  private signal(r: Ride): void {
    const { m, p } = r;
    this.host.say(m.horn, p.mid, 1, 1, 0.1);
    this.hop(r, 0.05);
    const day = this.fx.share(p.mid);
    for (const at of m.corners) {
      const c = this.spot(p, at);
      this.fx.put(c, null, { life: 0.26, size: 0.95, color: '#ff9a1e', bright: 5 * day, light: 1, tile: Tile.Dot });
      this.fx.put(c, null, { life: 0.22, size: 0.5, color: '#ffc05a', bright: 8, light: 1, tile: Tile.Star });
    }
    for (const at of m.lamps) this.fx.put(this.spot(p, at), null, { life: 0.2, size: 1.7, color: '#fff2cf', bright: 4, light: 1, tile: Tile.Flare, turn: 0 });
    this.fx.blink(a0.copy(p.mid).setY(p.mid.y + 0.6), '#ffb04a', 5, 0.24);
  }

  private speak(r: Ride, [id, text]: Words): void {
    r.hush.push(this.host.speak(r.voice, id, text));
  }

  // ---------------------------------------------------------------- the end

  /** It burns, and one had better run. */
  private ignite(r: Ride, fuse: number): void {
    r.state = 'burns';
    r.next = fuse;
    r.bars = 0;
    const { m, p } = r;
    const at = this.spot(p, m.engine);
    this.host.say('flame', at, 1, 0.8, 0.3);
    this.fx.blink(at, '#ff9a4a', 12, 0.6);
    for (let i = 0; i < 14; i++) this.fx.soon(i * 0.04, () => this.fx.flame(at, a1.set(rnd(-1.5, 1.5), rnd(2, 5.5), rnd(-1.5, 1.5)), rnd(0.25, 0.45)));
    this.fx.warn(p.mid, m.reach * 0.8, fuse, '#ff7a3a');
    // There is only time for all of it when nothing helps.
    if (fuse < m.fuse - 0.2) return;
    m.fire.forEach((words, i) => this.fx.soon(0.35 + i * SENTENCE, () => r.state === 'burns' && this.speak(r, words)));
    // The radiator boils like a kettle, and is done when everything is.
    const wait = Math.max(0, fuse - BOILS * 1.1);
    this.fx.soon(wait, () => {
      if (r.state === 'burns') r.hush.push(this.host.say('motor-boils', at, 0.9, BOILS / (fuse - wait), 0.5));
    });
  }

  private bang(r: Ride): void {
    const { m, p, yard, w, hull } = r;
    r.state = 'flies';
    r.age = 0;
    r.hush.splice(0).forEach((end) => end?.());
    p.over = true;
    this.host.broke(p);
    this.fx.wipe(p.mid, p.reach);
    this.crack(r, () => 0, 1, 40, a0.set(0, 0, 0));
    yard.burn(p.row, [...hull.parts, ...w.rest.parts].flatMap((q) => [...q.corners]).filter((i) => !yard.made(p.row, i, 'glass')), 0.12);
    this.scatter(r);
    // Without its wheels it lies on its belly.
    this.wrecks.refit(w.rest);
    if (hull !== w.rest) this.wrecks.refit(hull);
    r.sunk = Math.max(0, w.rest.home.y - w.rest.half.y - p.at.y - 0.03);
    const { mid } = p;
    const long = p.max.z - p.min.z;
    const paint = yard.paint(p.row);
    // Whoever took cover behind it did not ask for this.
    const harm = r.mine ? m.harm : 0.6 * m.harm;
    if (long > 7) {
      // From the driver's seat to the engine, one after the other.
      for (let i = 0; i < 3; i++) {
        const at = this.spot(p, [0, 1.3, m.engine[2] * (0.75 * i - 0.75)]);
        this.fx.soon(i * 0.24, () => this.host.hurt(at, m.reach * (i === 2 ? 1 : 0.8), harm * 0.6, r.mine, false, m.note));
      }
      this.fx.soon(0.5, () => this.buck(r));
    } else {
      this.host.hurt(mid.clone(), m.reach, harm, r.mine, false, m.note);
      this.fly(r);
      if (hull !== w.rest) this.drop(r);
    }
    // A pillar of fire, so that the whole valley knows.
    for (let i = 0; i < 26; i++) this.fx.soon(i * 0.03, () => this.fx.flame(a0.copy(mid), a1.set(rnd(-3, 3), rnd(6, 15), rnd(-3, 3)), rnd(0.5, 1.1)));
    // Doors, the lid of the boot, the bonnet: sheets of its own colour.
    const n = Math.ceil((long > 7 ? 9 : 6) * this.fx.share(mid));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + rnd(-0.4, 0.4);
      this.fx.chip(a0.copy(mid).setY(mid.y + 0.5), a1.set(Math.cos(a) * rnd(3, 8), rnd(6, 12), Math.sin(a) * rnd(3, 8)), rnd(0.6, 0.95), 0.035, rnd(0.5, 0.8), i % 3 ? paint : '#2a2624', 5, i % 3 ? 0.35 : 0.9);
    }
    this.unpack(r);
    r.wheels.forEach((b, i) => this.roll(r, b, i));
    r.wheels.length = 0;
  }

  /** Bumpers, mirrors, boards: what is not part of the body flies off. */
  private scatter(r: Ride): void {
    const { p, hull, w, yard } = r;
    const small = (q: Part): boolean => {
      const { x, y, z } = q.half;
      // What lies flat on the body is only painted on it.
      return Math.max(x, y, z) * 2 < 4.4 && x * y * z < 0.03 && Math.max(x, y, z) > 0.05 && !yard.made(p.row, q.corners[0], 'plain') && !yard.made(p.row, q.corners[0], 'glass');
    };
    for (const from of new Set([hull, w.rest])) {
      for (const q of from.parts.filter(small)) {
        const b = this.wrecks.loosen(from, [q]);
        const out = a0.subVectors(b.home, p.mid).setY(0);
        if (out.lengthSq() < 0.01) out.set(rnd(-1, 1), 0, rnd(-1, 1));
        out.normalize();
        // Up first: its solid box is still there.
        b.p.y = Math.max(b.p.y, p.at.y + p.max.y);
        b.v.copy(out).multiplyScalar(rnd(2, 6)).setY(rnd(4, 9));
        b.w.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9));
        b.onHit = (_, fast) => {
          if (b.hops < 4 && fast > 1) this.host.say('land-metal', b.p, Math.min(1, fast / 5), rnd(0.8, 1.2), 0.07);
        };
        this.wrecks.release(b);
      }
    }
  }

  /** Whatever somebody has packed for a holiday that did not happen. */
  private unpack(r: Ride): void {
    const { m, p } = r;
    const [kind, n, colors] = m.load[p.row % m.load.length];
    const long = 0.4 * (p.max.z - p.min.z);
    for (let i = 0; i < n; i++) {
      this.fx.soon(rnd(0.02, 0.4), () => {
        const at = this.spot(p, [rnd(-0.5, 0.5), p.max.y + 0.2, rnd(-long, long)]);
        this.host.stuff.toss(kind, at, a1.set(rnd(-4, 4), rnd(5, 10), rnd(-4, 4)), { color: pick(colors), size: rnd(1.2, 1.6), life: 16 });
      });
    }
  }

  /** Up it goes, once round its own axis, and down again on the same spot. Now and then it lands on its roof. */
  private fly(r: Ride): void {
    const { hull: b, p, m } = r;
    const roof = m.cab === undefined && Math.random() < 0.4;
    r.over = roof;
    const axis = a0.set(0, 0, 1).applyQuaternion(p.turn).multiplyScalar(Math.random() < 0.5 ? -1 : 1).clone();
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(p.turn);
    const up = m.cab === undefined ? rnd(10, 11.5) : rnd(8, 9);
    // A cab comes down on its frame again, but not quite as it was.
    const low = roof ? p.at.y + b.half.y - 0.02 : b.home.y - r.sunk;
    const long = (up + Math.sqrt(up * up + 2 * GRAVITY * (b.home.y - low))) / GRAVITY;
    const turn = roof ? Math.PI * 3 : Math.PI * 2;
    const yaw = rnd(0.06, 0.16) * (Math.random() < 0.5 ? -1 : 1);
    const nod = rnd(-0.5, 0.5);
    let lands = 0;
    let fell = 0;
    this.fx.warn(p.mid, 2.6, long, '#ff5a3a');
    this.fx.soon(Math.max(0, long - FALLS - 0.05), () => r.state === 'flies' && void this.host.say('motor-falls', b.p, 1, 1, 0.3));
    this.wrecks.plan(b, (_, dt) => {
      const t = Math.min(1, b.age / long);
      if (t < 1) {
        // It turns fast at first, and is done just before it comes down.
        const k = 1 - (1 - Math.min(1, t / 0.96)) ** 1.6;
        b.q.setFromAxisAngle(axis, turn * k).premultiply(q0.setFromAxisAngle(side, nod * Math.sin(Math.PI * t))).premultiply(q1.setFromAxisAngle(UP, yaw * k));
        b.p.copy(b.home).setY(b.home.y + up * b.age - (GRAVITY / 2) * b.age * b.age);
        if (Math.random() < 34 * dt * this.fx.share(b.p)) this.fx.flame(b.p, a1.set(rnd(-1, 1), rnd(0, 2), rnd(-1, 1)), rnd(0.35, 0.7));
        return true;
      }
      if (!lands++) {
        this.lands(r, a0.copy(b.home).setY(low));
        fell = b.age;
      }
      // It rocks from side to side until it has had enough.
      const s = b.age - fell;
      const calm = Math.exp(-3.4 * s);
      b.q.setFromAxisAngle(axis, turn + 0.13 * calm * Math.sin(11 * s)).premultiply(q1.setFromAxisAngle(UP, yaw));
      b.p.copy(b.home).setY(low + 0.32 * calm * Math.abs(Math.sin(8 * s)));
      return s < 1.5;
    }, true, true);
  }

  /** What carried the cab only drops to the ground, now that it has no wheels. */
  private drop(r: Ride): void {
    const b = r.w.rest;
    this.wrecks.plan(b, () => {
      const fallen = Math.min(r.sunk, (GRAVITY / 2) * b.age * b.age);
      b.q.identity();
      b.p.copy(b.home).setY(b.home.y - fallen);
      return fallen < r.sunk;
    }, true, true);
  }

  /** A bus is too long for that. It kicks up its heels like a horse, because its engine is there, and sits down hard. */
  private buck(r: Ride): void {
    const { hull: b, p, m } = r;
    const side = new THREE.Vector3(-1, 0, 0).applyQuaternion(p.turn);
    const front = this.spot(p, [0, 0.4, -0.8 * m.engine[2]]);
    const arm = b.home.clone().sub(front);
    let lean = 0;
    let fast = 1.4;
    let hops = 0;
    this.wrecks.plan(b, (_, dt) => {
      fast -= 1.7 * dt;
      lean += fast * dt;
      if (lean < 0 && fast < 0) {
        lean = 0;
        if (!hops) this.lands(r, this.spot(p, [0, 0, 0.75 * m.engine[2]]));
        else this.host.say('land-metal', p.mid, 1, 0.6, 0.1);
        fast *= -0.36;
        hops++;
      }
      b.q.setFromAxisAngle(side, lean);
      b.p.copy(arm).applyQuaternion(b.q).add(front);
      b.p.y -= Math.min(r.sunk, r.sunk * b.age * 2.4);
      return hops < 4;
    }, true, true);
  }

  private lands(r: Ride, at: THREE.Vector3): void {
    const { p, m } = r;
    const { fx } = this;
    r.state = 'wreck';
    r.age = 0;
    const c = at.clone().setY(p.at.y + 0.15);
    this.host.say('motor-lands', c, 1, rnd(0.94, 1.06), 0.2);
    fx.slam(c, 3, 1);
    fx.shake += 0.8 * Math.max(0, 1 - fx.eye.distanceTo(c) / 26);
    fx.sparks(c, UP, Math.ceil(40 * fx.share(c)), 3, 13, 1.3, '#ffb45a', 10, 0.03, 0.9);
    this.host.hurt(c.setY(p.at.y + 0.7), 2.7, 150, r.mine, true, 'Parallel parking');
    // Silence. And then this.
    this.fx.soon(3.4, () => {
      if (r.state !== 'wreck') return;
      for (let i = 0; i < 3; i++) this.fx.soon(i * 0.42, () => this.host.say(m.chime, r.hull.p, 0.8, 0.94 - 0.04 * i, 0.1));
      this.fx.soon(1.5, () => this.speak(r, m.after));
    });
  }

  // ---------------------------------------------------------------- the wheels

  /** A burning wheel goes its own way: it hops, it rolls down slopes, it comes back from walls, and then it falls over like a coin. */
  private roll(r: Ride, b: Body, i: number): void {
    const { p, m } = r;
    const axle = a0.set(1, 0, 0).applyQuaternion(p.turn).clone();
    const wide = 0.32 * m.round;
    const long = Math.hypot(b.home.x - p.at.x, b.home.z - p.at.z);
    // Away from the car, each its own way.
    let to = Math.atan2(b.home.x - p.at.x, b.home.z - p.at.z) + rnd(-0.5, 0.5) + (long < 0.1 ? i * 1.6 : 0);
    let v = rnd(5.5, 9.5);
    let up = rnd(3.5, 7);
    let spun = 0;
    let lean = 0;
    let tips = 0;
    let looked = 0;
    let struck = 0;
    const d = new THREE.Vector3();
    const from = Math.atan2(axle.x, axle.z);
    b.p.copy(b.home);
    this.wrecks.plan(b, (_, dt) => {
      d.set(Math.sin(to), 0, Math.cos(to));
      const age = b.age;
      // The road goes up and down, and the wheel goes along.
      const floor = this.fx.floor(b.p);
      const high = floor + m.round * Math.cos(lean) + wide * Math.sin(lean);
      up -= GRAVITY * dt;
      b.p.y += up * dt;
      if (b.p.y < high) {
        if (up < -1.4 && !tips) {
          this.host.say('motor-tyre', b.p, Math.min(1, -up / 7), rnd(0.9, 1.15) * (0.27 / m.round) ** 0.5, 0.08);
          this.fx.dust(a1.copy(b.p).setY(floor + 0.03), 0.5, 2);
          up *= -0.52;
        } else up = 0;
        // A step up is a step up.
        b.p.y = high;
        const ahead = this.fx.floor(a1.copy(b.p).addScaledVector(d, 0.6).setY(floor + 0.3)) - floor;
        v -= (0.55 + 5 * THREE.MathUtils.clamp(ahead, -0.3, 0.6)) * dt;
      }
      if (age > 0.3 && (looked += dt) > 0.05 && v > 0.4) {
        looked = 0;
        if (this.fx.sight(b.p, d, m.round + 0.12 + v * 0.06) < m.round + 0.1 + v * 0.05) {
          to += Math.PI + rnd(-0.8, 0.8);
          v *= 0.6;
          this.host.say('motor-tyre', b.p, Math.min(1, v / 5), rnd(0.8, 1), 0.08);
        }
      }
      if (v > 0.9) {
        // The slower it gets, the more it sways.
        const sway = 0.5 / Math.max(1, v);
        lean = sway * 0.7 * Math.sin(age * 4 + i);
        to += lean * 1.6 * dt;
      } else {
        tips += dt;
        lean += (Math.PI / 2 - lean) * Math.min(1, tips * 7 * dt) + 0.4 * dt;
        v *= Math.exp(-2.5 * dt);
        to += 5 * (1 - Math.min(1, tips)) * dt;
      }
      b.p.x += d.x * v * dt;
      b.p.z += d.z * v * dt;
      spun += (v * dt) / m.round;
      // The axle across the way it goes; then the roll; then it leans.
      const across = a1.set(d.z, 0, -d.x);
      b.q.setFromAxisAngle(UP, Math.atan2(across.x, across.z) - from);
      b.q.premultiply(q0.setFromAxisAngle(across, spun));
      b.q.premultiply(q0.setFromAxisAngle(d, lean));
      const hot = 1 - age / 7;
      if (hot > 0 && Math.random() < 30 * dt * this.fx.share(b.p)) this.fx.flame(b.p, a2.set(0, rnd(0.4, 1.4), 0), (0.1 + 0.16 * hot) * (m.round / 0.27) ** 0.5);
      if (v > 2 && age > 0.5 && age - struck > 0.5 && this.host.near(b.p, 1)) {
        struck = age;
        v *= 0.7;
        up = Math.max(up, 2.4);
        this.host.hurt(b.p.clone(), 1.5, 60, r.mine, true, 'Hit and run');
      }
      return age < 12 && !(tips && lean > 1.54);
    });
  }

  // ---------------------------------------------------------------- from moment to moment

  public update(dt: number, worn: (p: Piece) => number): void {
    for (const r of this.rides.values()) {
      const { m, p } = r;
      r.next -= dt;
      if (r.state === 'calls' && r.next <= 0) {
        if (r.bars > 0) this.bar(r);
        else r.state = 'still';
      }
      if (r.state === 'calls' || r.state === 'still') {
        if (worn(p) > SMOKES && (r.puffed += dt) > 0.13) {
          r.puffed = 0;
          this.fx.smoke(this.spot(p, m.engine), 0.7, 0.5, 0.3);
        }
      } else if (r.state === 'burns') {
        const k = 1 - Math.max(0, r.next) / m.fuse;
        const at = this.spot(p, m.engine);
        this.fx.fire(at, 0.9 + 1.5 * k, 0.1, dt);
        if (Math.random() < 14 * dt) this.fx.flame(at, a1.set(rnd(-1, 1), rnd(2, 5), rnd(-1, 1)), rnd(0.2, 0.5));
        if ((r.puffed += dt) > 0.1) {
          r.puffed = 0;
          this.fx.smoke(at.setY(at.y + 1.4), 1.1, 0.14, 0.4);
        }
        if (r.next <= 0) this.bang(r);
      } else if (r.state === 'wreck') this.smoulder(r, dt);
    }
  }

  /** What is left burns for a while, and smokes for a while longer. */
  private smoulder(r: Ride, dt: number): void {
    const { m, p } = r;
    r.age += dt;
    if (r.age > SMOULDERS || this.fx.eye.distanceTo(p.mid) > 90) return;
    const k = 1 - r.age / BURNS;
    // Out of the windows and the engine, or through the floor when that is on top.
    const high = (y: number): number => (r.over ? 1.05 : y - r.sunk);
    if (k > 0) m.burns.forEach(([x, y, z], i) => this.fx.fire(this.spot(p, [x, high(y), z]), (1.5 - 0.3 * i) * k ** 0.6, i * 0.31, dt));
    if ((r.puffed += dt) < 0.22) return;
    r.puffed = 0;
    const thin = 1 - r.age / SMOULDERS;
    this.fx.smoke(this.spot(p, [0, high(m.burns[0][1]) + 0.9, 0.6 * m.engine[2]]), 1.3 + 0.5 * thin, 0.12 + 0.2 * (1 - thin), 0.42 * thin);
  }
}
