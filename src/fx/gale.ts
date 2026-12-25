import * as THREE from 'three';
import type { Effects } from './effects';
import { Thing } from './shapes';
import { One, Room, Stuff } from './stuff';

/** What comes again and again. */
type Act = 'umbrella' | 'ball' | 'chair' | 'post' | 'balloons' | 'washing' | 'clown' | 'tent' | 'lunch';
const OFTEN: readonly Act[] = ['umbrella', 'ball', 'balloons', 'chair', 'post'];
/** What is worth waiting for, and between which seconds out in the storm it comes for the first time. */
const SELDOM: readonly [Act, number, number][] = [['washing', 8, 40], ['clown', 20, 70], ['lunch', 35, 80], ['tent', 45, 110]];

/** One thing or several that fly, ride or hang together. */
interface Troop {
  /** Goes on by one step. False: it is over. */
  step(dt: number): boolean;
  /** A shot goes from one place to another, or an explosion stays where it is and reaches so many metres. True: it has hit. */
  shot(from: THREE.Vector3, to: THREE.Vector3, reach: number): boolean;
}

/** The way the wind blows. Rain and trees lean the same way. */
const AWAY = new THREE.Vector3(0.87, 0, 0.49).normalize();
const ACROSS = new THREE.Vector3(-AWAY.z, 0, AWAY.x);
const HEADING = Math.atan2(AWAY.x, AWAY.z);
const UP = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);

const RED = '#e0262c';
const GAY = [RED, '#f7c531', '#2b62c4', '#ffffff', '#2f9a5a', '#ee7a1c'];
const LEAVES = ['#5d6b2c', '#7b6a2a', '#8a5a26', '#4c5f30'];
const SOCKS = ['#d8323c', '#2f6fc4', '#f0a81e', '#2f9a5a'];

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const a0 = new THREE.Vector3();
const a1 = new THREE.Vector3();
const a2 = new THREE.Vector3();
const a3 = new THREE.Vector3();
const b0 = new THREE.Vector3();
const b1 = new THREE.Vector3();
const b2 = new THREE.Vector3();
const q0 = new THREE.Quaternion();
const q1 = new THREE.Quaternion();
const e0 = new THREE.Euler(0, 0, 0, 'YXZ');
const m0 = new THREE.Matrix4();

/** How far a place is from the way between two others. */
function beside(from: THREE.Vector3, to: THREE.Vector3, p: THREE.Vector3): number {
  b0.copy(to).sub(from);
  const t = THREE.MathUtils.clamp(b1.copy(p).sub(from).dot(b0) / Math.max(1e-6, b0.lengthSq()), 0, 1);
  return b1.copy(from).addScaledVector(b0, t).distanceTo(p);
}

/**
 * A storm takes along whatever is not tied down, and the circus by the station has tied down nothing. Everything crosses the
 * player's view on its way through the valley. None of it is in anybody's way, but it can be shot.
 */
export class Gale {
  private stuff: Stuff;
  private troops: Troop[] = [];
  private deck: Act[] = [];
  private seldom = SELDOM.map(([act, from, to]) => ({ act, at: rnd(from, to) }));
  private clock = 0;
  /** Seconds that the player has spent out in it. */
  private out = 0;
  private wait = rnd(2, 5);
  /** Metres a second, over the ground. */
  private speed = 8;
  private heard = new Map<string, number>();

  constructor(
    private fx: Effects,
    private room: Pick<Room, 'ground' | 'light'>,
    private play: (sound: string, at: THREE.Vector3, volume: number, rate: number) => void,
    /** The lifter misses a sandwich, or sees it go. Gives back how many seconds that takes. */
    private say: (about: 'peckish' | 'farewell') => number,
    /** Lightning, please. */
    private flash: () => void
  ) {
    this.stuff = new Stuff({ ...room, sight: (p, d, max) => fx.sight(p, d, max) }, ['sheet', 'feather', 'sock', 'shorts', 'ball', 'umbrella', 'balloon', 'string', 'beachball', 'chair', 'shirt', 'unicycle', 'wheel', 'shoe', 'glove', 'hat', 'sandwich', 'tent']);
    this.stuff.onHop = (kind, at, speed) => this.hop(kind, at, speed);
    fx.group.add(this.stuff.group);
  }

  /** `gust`: 0..1. `covered`: whoever is under a roof sees nothing new come by. */
  public update(dt: number, gust: number, covered: boolean): void {
    this.clock += dt;
    this.speed = 5.5 + 6 * gust;
    this.stuff.wind.copy(AWAY).multiplyScalar(this.speed);
    if (!covered) {
      this.out += dt;
      this.wait -= dt * (0.5 + gust);
      // Where there is no room for something, it waits for a better place. The sandwich comes only once: he would not get over it twice.
      const due = this.seldom.find((x) => this.out > x.at);
      if (due) due.at = !this.begin(due.act) ? this.out + 3 : due.act === 'lunch' ? Infinity : this.out + rnd(160, 260);
      else if (this.wait <= 0 && this.troops.length < 4) {
        if (!this.deck.length) this.deck = [...OFTEN].sort(() => Math.random() - 0.5);
        const act = this.deck.shift()!;
        const room = this.begin(act);
        if (!room) this.deck.push(act);
        // After two minutes everybody knows what a storm is like.
        this.wait = room ? rnd(5, 9) * (this.out < 120 ? 1 : 2) : 1.5;
      }
      if (Math.random() < dt * (1 + 7 * gust * gust)) this.leaf();
    }
    for (let i = this.troops.length - 1; i >= 0; i--) if (!this.troops[i].step(dt)) this.troops.splice(i, 1);
    this.stuff.update(dt, this.fx.eye);
  }

  /** Sends something on its way. False: there is no room for it here. */
  public begin(act: Act): boolean {
    const troop = this[act]();
    if (troop) this.troops.push(troop);
    return !!troop;
  }

  /** A shot on its way: does it hit something that flies by? */
  public shot(from: THREE.Vector3, to: THREE.Vector3): void {
    for (const t of this.troops) if (t.shot(from, to, 0)) return;
  }

  public blast(at: THREE.Vector3, size: number): void {
    for (const t of this.troops) t.shot(at, at, 3 * size);
  }

  public clear(): void {
    this.troops.length = 0;
    this.stuff.clear();
  }

  public dispose(): void {
    this.stuff.dispose();
  }

  // ---------------------------------------------------------------- the way through the valley

  /**
   * A place upwind, from where something crosses what the player looks at, `near` to `far` metres away and so many seconds later.
   * Null: something stands in between.
   */
  private upwind(near: number, far: number, high: number, seconds: number): THREE.Vector3 | null {
    const { eye, front } = this.fx;
    const back = this.speed * seconds;
    for (let i = 0; i < 7; i++) {
      a0.copy(front).setY(0).normalize().multiplyScalar(rnd(near, far)).add(eye).addScaledVector(ACROSS, rnd(-3, 3));
      a1.copy(a0).addScaledVector(AWAY, -back);
      const y = this.room.ground(a1.x, a1.z, eye.y + 5);
      if (Math.abs(y - eye.y) > 7) continue;
      a1.y = y + high;
      if (this.fx.sight(a1, AWAY, back + 2) < back + 2) continue;
      return a1.clone();
    }
    return null;
  }

  /** The floor under a place, or the roof, if it is a low one. */
  private floor(p: THREE.Vector3): number {
    return this.room.ground(p.x, p.z, p.y + 0.4);
  }

  /** Flies on at a height over the ground, and up along whatever is in the way. */
  private drift(p: THREE.Vector3, dt: number, pace: number, high: number): void {
    if (this.fx.sight(p, AWAY, 1.6) < 1.6) p.y += 6 * dt;
    else {
      p.addScaledVector(AWAY, this.speed * pace * dt);
      p.y += (this.floor(p) + high - p.y) * (1 - Math.exp(-1.2 * dt));
    }
  }

  /** Lets a piece go, with the wind and with a push of its own. */
  private loose(one: One, push: number, life = 8): void {
    if (one.end <= one.age) return;
    this.stuff.letGo(one, a3.copy(AWAY).multiplyScalar(this.speed * 0.5).add(b2.set(rnd(-1, 1), rnd(0, 1.4), rnd(-1, 1)).multiplyScalar(push)), life);
    one.w.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(9);
  }

  private gone(one: One): void {
    one.led = false;
    one.end = one.age;
  }

  /** A piece of string between two places. */
  private rope(one: One, from: THREE.Vector3, to: THREE.Vector3): void {
    one.p.copy(from);
    b0.copy(to).sub(from);
    const long = Math.max(0.01, b0.length());
    one.q.setFromUnitVectors(X, b0.divideScalar(long));
    one.size.set(long, 1, 1);
  }

  /** `rest`: the same sound again only after so many seconds. None: a hit, which is heard in any case. */
  private tell(sound: string, at: THREE.Vector3, volume = 1, rate = 1, rest = 0): void {
    if (this.fx.eye.distanceTo(at) > 45 || (rest && this.clock < (this.heard.get(sound) ?? 0))) return;
    this.heard.set(sound, this.clock + rest);
    this.play(sound, at, volume, rate);
  }

  private hop(kind: Thing, at: THREE.Vector3, speed: number): void {
    const loud = Math.min(1, speed / 6);
    if (kind === 'beachball') this.tell('gale-ball', at, 0.35 + 0.65 * loud, rnd(0.9, 1.15), 0.15);
    else if (kind === 'chair') this.tell('on-wood', at, 0.5 * loud, rnd(1, 1.3), 0.15);
    else if (kind === 'umbrella') this.tell('gale-flap', at, 0.5 * loud, rnd(1.1, 1.4), 0.6);
    else if (kind === 'unicycle' || kind === 'wheel') this.tell('on-pots', at, 0.4 * loud, rnd(1.2, 1.5), 0.15);
    else if (kind === 'shoe') this.tell('on-duck', at, 0.4 * loud, rnd(0.6, 0.8), 0.3);
  }

  // ---------------------------------------------------------------- what comes by

  private leaf(): void {
    const { eye, front } = this.fx;
    a0.copy(front).setY(0).normalize().multiplyScalar(rnd(2, 13)).add(eye).addScaledVector(AWAY, -this.speed * 0.9).addScaledVector(ACROSS, rnd(-5, 5));
    a0.y = this.room.ground(a0.x, a0.z, eye.y + 1) + rnd(0.2, 2.6);
    this.stuff.toss('feather', a0, a1.copy(this.stuff.wind).setY(rnd(-0.5, 1.5)), { size: rnd(0.8, 1.3), color: pick(LEAVES), life: rnd(2.2, 3.4), blown: true });
  }

  /** Something that the storm throws about all by itself. */
  private tumbler(one: One, wide: number, hit: (dir: THREE.Vector3) => void): Troop {
    return {
      step: () => one.age < one.end,
      shot: (from, to, reach) => {
        if (one.led || beside(from, to, one.p) > wide + reach) return false;
        hit(a2.copy(one.p).sub(from).normalize());
        return true;
      }
    };
  }

  private umbrella(): Troop | null {
    const at = this.upwind(6, 14, rnd(1.4, 3), 1.6);
    if (!at) return null;
    const one = this.stuff.toss('umbrella', at, a0.copy(this.stuff.wind).setY(rnd(1, 2.5)), { size: 1.7, life: 13, blown: true });
    one.w.set(rnd(-2, 2), rnd(1, 3), rnd(-2, 2));
    this.tell('gale-flap', at, 0.8, 1, 0.6);
    return this.tumbler(one, 0.95, (dir) => {
      one.v.addScaledVector(dir, 5).setY(4);
      one.w.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(16);
      this.tell('gale-flap', one.p, 1, 1.3);
    });
  }

  private chair(): Troop | null {
    const at = this.upwind(5, 11, 0.8, 1.5);
    if (!at) return null;
    const one = this.stuff.toss('chair', at, a0.copy(this.stuff.wind).multiplyScalar(0.8).setY(2), { size: 1.5, life: 12, blown: true });
    return this.tumbler(one, 0.75, (dir) => {
      one.v.addScaledVector(dir, 4).setY(5);
      this.fx.scatter(one.p, 5);
      this.tell('on-wood', one.p);
    });
  }

  private ball(): Troop | null {
    const at = this.upwind(5, 12, 1.2, 1.7);
    if (!at) return null;
    const one = this.stuff.toss('beachball', at, a0.copy(this.stuff.wind).multiplyScalar(0.8).setY(3), { size: 1.35, life: 14, blown: true });
    let leaks = 0;
    const way = new THREE.Vector3();
    const { step, shot } = this.tumbler(one, 0.45, (dir) => {
      // The air rushes out, and the ball does not know where to go.
      leaks = 1.35;
      one.led = true;
      way.copy(dir).setY(0.8);
      this.tell('gale-leak', one.p);
    });
    return {
      shot,
      step: (dt) => {
        if (leaks > 0) {
          leaks -= dt;
          way.add(b0.set(rnd(-1, 1), rnd(-0.7, 0.9), rnd(-1, 1)).multiplyScalar(14 * dt)).normalize();
          if (this.fx.sight(one.p, way, 0.5) < 0.5) way.negate();
          one.p.addScaledVector(way, 9 * dt);
          one.p.y = Math.max(one.p.y, this.floor(one.p) + 0.2);
          one.q.premultiply(q0.setFromAxisAngle(b0.set(way.z, 0.3, -way.x).normalize(), 22 * dt));
          one.size.setScalar(0.35 + 0.75 * Math.max(0, leaks));
          if (leaks <= 0) {
            one.blown = false;
            one.size.set(0.5, 0.12, 0.5);
            this.stuff.letGo(one, b0.set(0, 0, 0), 5);
          }
        }
        return step(dt);
      }
    };
  }

  /** Letters that will never arrive, and some washing. */
  private post(): Troop | null {
    const at = this.upwind(4, 9, 1.2, 1.5);
    if (!at) return null;
    for (let i = 0; i < 11; i++) {
      a0.copy(at).add(b0.set(rnd(-1.6, 1.6), rnd(-0.6, 1.4), rnd(-1.6, 1.6)));
      a1.copy(this.stuff.wind).multiplyScalar(rnd(0.7, 1)).setY(rnd(0, 2));
      if (i < 8) this.stuff.toss('sheet', a0, a1, { size: rnd(1, 1.4), color: pick(['#ffffff', '#fbf3dc', '#ffe9c2']), life: rnd(6, 9), blown: true });
      else if (i < 10) this.stuff.toss('sock', a0, a1, { size: 1.6, color: pick(SOCKS), life: 8, blown: true });
      else this.stuff.toss('shorts', a0, a1, { size: 1.5, color: '#fff6f2', life: 8, blown: true });
    }
    this.tell('on-paper', at, 0.7, 0.9);
    let left = 4;
    return { step: (dt) => (left -= dt) > 0, shot: () => false };
  }

  private balloons(): Troop | null {
    const knot = this.upwind(6, 13, 1.1, 2.6);
    if (!knot) return null;
    const colors = [...GAY].sort(() => Math.random() - 0.5).slice(0, 5);
    const bunch = colors.map((color, i) => ({ one: this.stuff.lead('balloon', knot, { color, size: rnd(1.25, 1.5) }), cord: this.stuff.lead('string', knot, { color: '#f4efe4' }), turn: (i / colors.length) * 6.28, long: rnd(1.05, 1.45) }));
    let t = 0;
    return {
      step: (dt) => {
        t += dt;
        const high = 1.1 + t * 0.5;
        this.drift(knot, dt, 0.55, high);
        for (const { one, cord, turn, long } of bunch) {
          // They pull ahead of their strings.
          const lean = 0.5 + 0.14 * Math.sin(t * 2.3 + turn);
          a0.copy(UP).multiplyScalar(Math.cos(lean)).addScaledVector(AWAY, Math.sin(lean)).multiplyScalar(long);
          a0.x += Math.sin(turn) * 0.27 + 0.06 * Math.sin(t * 3.1 + turn * 2);
          a0.z += Math.cos(turn) * 0.27 + 0.06 * Math.cos(t * 2.7 + turn);
          one.p.copy(knot).add(a0);
          one.q.setFromUnitVectors(UP, a0.normalize()).multiply(q0.setFromAxisAngle(UP, turn + t * 0.7));
          this.rope(cord, knot, a1.copy(one.p).addScaledVector(a0, -0.24 * one.size.y));
        }
        if (t < 16 && bunch.length) return true;
        for (const { one, cord } of bunch) {
          this.loose(one, 0.5, 3);
          this.gone(cord);
        }
        return false;
      },
      shot: (from, to, reach) => {
        const hit = bunch.filter(({ one }) => beside(from, to, one.p) < 0.3 + reach);
        // A bullet takes one, an explosion all of them.
        for (const x of reach ? hit : hit.slice(0, 1)) {
          bunch.splice(bunch.indexOf(x), 1);
          this.pop(x.one);
          this.loose(x.cord, 0.6, 3);
        }
        return hit.length > 0;
      }
    };
  }

  private pop(one: One): void {
    this.tell('gale-pop', one.p, 1, rnd(0.9, 1.2));
    this.fx.star(one.p, 0.9, one.color);
    for (let i = 0; i < 7; i++) this.fx.chip(one.p, a0.set(rnd(-1, 1), rnd(-0.5, 1), rnd(-1, 1)).multiplyScalar(4.5), rnd(0.03, 0.07), 0.004, rnd(0.03, 0.06), one.color, 1.6);
    this.gone(one);
  }

  /** The washing of the strong man, on its line. It winds through the air like a dragon. */
  private washing(): Troop | null {
    const head = this.upwind(7, 13, 2.6, 2);
    if (!head) return null;
    const kinds: [Thing, number, string][] = [['shirt', 1.25, '#2b62c4'], ['sock', 1.9, SOCKS[0]], ['sock', 1.9, SOCKS[0]], ['shorts', 1.7, '#fff6f2'], ['shirt', 1.25, RED], ['sock', 1.9, SOCKS[2]], ['shorts', 1.7, '#d8ecff'], ['sock', 1.9, SOCKS[3]]];
    const hung = kinds.map(([kind, size, color]) => ({ one: this.stuff.lead(kind, head, { size, color }), drop: kind === 'shirt' ? 0 : 0.13 * size }));
    const cords = hung.map(() => this.stuff.lead('string', head, { color: '#efe6cf' }));
    const at = kinds.map(() => head.clone());
    let t = 0;
    let flap = 0;
    return {
      step: (dt) => {
        t += dt;
        this.drift(head, dt, 0.75, 2.7);
        at.forEach((p, i) => {
          const s = i * 0.58;
          p.copy(head).addScaledVector(AWAY, -s * 0.95).addScaledVector(ACROSS, 0.7 * Math.sin(1.9 * t - 0.9 * s + 1));
          p.y += 0.55 * Math.sin(2.6 * t - 1.15 * s) + 0.16 * Math.sin(5.3 * t - 2.2 * s);
        });
        hung.forEach(({ one, drop }, i) => {
          a0.copy(at[Math.max(0, i - 1)]).sub(at[Math.min(at.length - 1, i + 1)]).normalize();
          // From the line downwards, and in a gust sideways or up.
          const turn = 1.2 * Math.sin(4.3 * t + 1.7 * i) + 0.5 * Math.sin(9.1 * t + i);
          a1.crossVectors(a0, UP).normalize();
          a2.crossVectors(a1, a0).normalize();
          a1.multiplyScalar(Math.sin(turn)).addScaledVector(a2, -Math.cos(turn));
          a2.crossVectors(a1, a0);
          one.q.setFromRotationMatrix(m0.makeBasis(a0, a2, a1));
          one.p.copy(at[i]).addScaledVector(a1, drop);
          if (i < hung.length) this.rope(cords[i], at[i], i + 1 < at.length ? at[i + 1] : a3.copy(at[i]).addScaledVector(AWAY, -0.5).setY(at[i].y - 0.2 * Math.sin(7 * t)));
        });
        if ((flap -= dt) <= 0) {
          flap = rnd(0.7, 1.1);
          this.tell('gale-flap', head, 0.7, rnd(0.85, 1.1), 0.3);
        }
        if (t < 15 && hung.length) return true;
        for (const { one } of hung) this.loose(one, 1);
        for (const c of cords) this.gone(c);
        return false;
      },
      shot: (from, to, reach) => {
        const i = hung.findIndex(({ one }) => beside(from, to, one.p) < 0.4 + reach);
        if (i < 0) return false;
        // The line is cut, and everything behind the hole is on its own.
        for (const { one } of hung.splice(i)) this.loose(one, 3);
        for (const c of cords.splice(i)) this.loose(c, 1, 3);
        at.length = i;
        this.tell('on-clothes', head);
        return true;
      }
    };
  }

  /** Nobody rides by on a unicycle: a hat, a nose, two gloves and two shoes. */
  private clown(): Troop | null {
    const p = this.upwind(5, 9, 0.1, 1.7);
    if (!p) return null;
    const s = this.stuff;
    const unit = s.lead('unicycle', p);
    const wheel = s.lead('wheel', p);
    const shoes = [s.lead('shoe', p), s.lead('shoe', p)];
    const gloves = [s.lead('glove', p, { size: 1.5 }), s.lead('glove', p, { size: 1.5 })];
    const hat = s.lead('hat', p, { size: 1.25 });
    const nose = s.lead('ball', p, { color: '#f0202c', size: 1.35 });
    const all = [unit, wheel, ...shoes, ...gloves, hat, nose];
    let t = 0;
    let far = 0;
    let heading = HEADING;
    let turns = 0;
    let greets = -1;
    let rides = true;
    const fall = (push: number): void => {
      rides = false;
      for (const one of all) this.loose(one, push);
      this.tell('on-pots', p);
      this.tell('toot', p, 1, 1.1);
    };
    const spot = (out: THREE.Vector3, x: number, y: number, z: number): THREE.Vector3 => out.set(x, y, z).applyQuaternion(q1).add(p);
    const clear = (turn: number, max: number): number => this.fx.sight(a1.copy(p).setY(p.y + 0.55), a0.set(Math.sin(heading + turn), 0, Math.cos(heading + turn)), max);
    return {
      step: (dt) => {
        if (!rides) return false;
        t += dt;
        const v = Math.min(6.5, 2.4 + this.speed * 0.32);
        // With the wind, and round whatever is in the way.
        if (clear(0, 3.5) >= 3.5) {
          turns = 0;
          heading += (HEADING + 0.32 * Math.sin(t * 0.9) - heading) * (1 - Math.exp(-1.6 * dt));
        } else {
          turns ||= clear(0.7, 6) > clear(-0.7, 6) ? 1 : -1;
          heading += turns * 3.2 * dt;
        }
        const ahead = clear(0, 0.6);
        const floor = this.room.ground(p.x + a0.x * v * dt, p.z + a0.z * v * dt, p.y + 0.3);
        if (t > 26 || floor < p.y - 1.4 || ahead < 0.6) {
          fall(t > 26 ? 1 : 2.5);
          return false;
        }
        p.addScaledVector(a0, v * dt);
        p.y += THREE.MathUtils.clamp(floor - p.y, -5 * dt, 5 * dt);
        far += v * dt;
        const sway = 0.17 * Math.sin(t * 2.7);
        q1.setFromEuler(e0.set(0.1 + 0.06 * Math.sin(t * 3.9), heading, sway));
        unit.p.copy(p);
        unit.q.copy(q1);
        const a = far / 0.25;
        spot(wheel.p, 0, 0.25, 0);
        wheel.q.copy(q1).multiply(q0.setFromAxisAngle(X, a));
        shoes.forEach((one, i) => {
          const side = i ? 1 : -1;
          const k = a + (i ? Math.PI : 0);
          spot(one.p, side * 0.15, 0.25 + 0.1 * Math.cos(k) + 0.01, 0.1 * Math.sin(k) - 0.08);
          one.q.copy(q1).multiply(q0.setFromAxisAngle(X, 0.25 * Math.sin(k)));
        });
        // Close by, nobody lifts the hat.
        const near = this.fx.eye.distanceTo(p);
        if (greets < 0 && near < 9 && t > 1) {
          greets = 0;
          this.tell('gale-bell', p);
        }
        if (greets >= 0) greets += dt;
        const lift = greets > 0 && greets < 1.5 ? Math.sin((greets / 1.5) * Math.PI) : 0;
        spot(hat.p, 0.05 * Math.sin(t * 2.7 + 0.6) + 0.12 * lift, 1.66 + 0.02 * Math.sin(a) + 0.24 * lift, 0);
        hat.q.copy(q1).multiply(q0.setFromEuler(e0.set(-0.15, 0, 0.12 * Math.sin(t * 3.3) - 0.5 * lift)));
        spot(nose.p, 0, 1.5 + 0.015 * Math.sin(a), 0.13);
        gloves.forEach((one, i) => {
          const side = i ? 1 : -1;
          const wave = Math.sin(t * 3.4 + i * 2.4);
          if (i && lift) spot(one.p, 0.12 * lift + 0.3 * (1 - lift) + 0.1, 1.28 + 0.5 * lift, 0.05);
          else spot(one.p, side * (0.5 + 0.05 * wave), 1.18 + 0.2 * wave - side * sway, 0.06);
          one.q.copy(q1).multiply(q0.setFromEuler(e0.set(0, 0, -side * (0.95 + 0.45 * wave) * (i && lift ? 0.2 : 1))));
        });
        if (Math.floor(a / 6.28) !== Math.floor((a - (v * dt) / 0.25) / 6.28)) this.tell('gale-squeak', p, 0.55, rnd(0.95, 1.05), 0.1);
        return true;
      },
      shot: (from, to, reach) => {
        if (!rides || (!all.some((one, i) => beside(from, to, one.p) < reach + (i < 2 ? 0.3 : 0.2)) && beside(from, to, spot(a3, 0, 1, 0)) > 0.35)) return false;
        fall(reach ? 7 : 4);
        return true;
      }
    };
  }

  /** The one he has been looking for. First he asks whether anybody has seen it. */
  private lunch(): Troop | null {
    let wait = this.say('peckish');
    let one: One | null = null;
    let tries = 0;
    let t = 0;
    let said = false;
    let crumbs = 0;
    const p = new THREE.Vector3();
    wait = wait ? wait + 0.25 : 1;
    return {
      step: (dt) => {
        if (!one) {
          wait -= dt;
          if (wait > 0) return true;
          const at = this.upwind(4, 6.5, 1.7, 1.3);
          if (!at) {
            wait = 0.4;
            return ++tries < 30;
          }
          p.copy(at);
          one = this.stuff.lead('sandwich', at, { size: 2.3 });
          return true;
        }
        t += dt;
        // In front of his nose it takes its time.
        this.drift(p, dt, this.fx.eye.distanceTo(p) < 8.5 ? 0.27 : 0.8, 1.75 + 0.4 * Math.sin(t * 2.1));
        one.p.copy(p);
        one.q.setFromEuler(e0.set(0.35 + 0.35 * Math.sin(t * 1.7), 1.9 * t, 0.4 * Math.sin(t * 2.3)));
        if ((crumbs -= dt) <= 0) {
          crumbs = 0.16;
          this.stuff.toss('feather', p, a0.copy(AWAY).multiplyScalar(this.speed * 0.4).setY(rnd(0, 1)), { size: 0.8, color: '#6cc22e', life: 2.5, blown: true });
        }
        if (!said && t > 1.5) {
          said = true;
          this.say('farewell');
        }
        if (t < 13) return true;
        this.loose(one, 1, 2);
        return false;
      },
      shot: (from, to, reach) => {
        if (!one || one.end <= one.age || beside(from, to, one.p) > 0.45 + reach) return false;
        for (let i = 0; i < 16; i++) {
          a0.set(rnd(-1, 1), rnd(0, 1.4), rnd(-1, 1)).multiplyScalar(4);
          if (i < 9) this.stuff.toss('feather', one.p, a0, { size: 1.5, color: '#6cc22e', life: 5 });
          else if (i < 12) this.stuff.toss('ball', one.p, a0, { size: 1.5, color: '#e2261f' });
          else this.fx.chip(one.p, a0, 0.16, 0.02, 0.14, i % 2 ? '#ffc21f' : '#e9c98f', 4);
        }
        this.tell('munch', one.p);
        this.gone(one);
        if (!said) this.say('farewell');
        said = true;
        t = 99;
        return true;
      }
    };
  }

  /** The whole big top, far away and in one piece. */
  private tent(): Troop | null {
    const { eye, front } = this.fx;
    a0.copy(front).setY(0).normalize().multiplyScalar(46).add(eye).addScaledVector(AWAY, -34);
    const p = a0.clone();
    p.y = this.room.ground(p.x, p.z, eye.y + 60) + 17;
    // It has to be seen, or it is not worth the trouble.
    for (const k of [0.35, 0.65, 1]) {
      a1.copy(p).addScaledVector(AWAY, 34 * k).sub(eye);
      const far = a1.length();
      if (this.fx.sight(eye, a1.divideScalar(far), far) < far - 6) return null;
    }
    const one = this.stuff.lead('tent', p, { size: 1.3 });
    let t = 0;
    let flap = 0;
    let lit = false;
    return {
      step: (dt) => {
        t += dt;
        p.addScaledVector(AWAY, (6 + this.speed * 0.5) * dt);
        one.p.copy(p);
        one.p.y += 2.6 * Math.sin(t * 0.9) + 0.5 * t;
        // It leans over to whoever looks up at it, or it would be nothing but a round piece of cloth from below.
        a1.copy(eye).sub(p).setY(0).normalize();
        one.q.setFromAxisAngle(a2.crossVectors(UP, a1).normalize(), 0.75 + 0.3 * Math.sin(t * 1.15));
        one.q.premultiply(q0.setFromAxisAngle(a1, 0.4 * Math.sin(t * 0.8 + 0.5))).multiply(q0.setFromAxisAngle(UP, t * 0.55));
        const puff = Math.sin(t * 7);
        one.size.set(1.3 - 0.07 * puff, 1.3 + 0.2 * puff, 1.3 - 0.07 * puff);
        if (!lit && t > 1.1) {
          lit = true;
          this.flash();
          this.play('toot', a0.copy(eye).lerp(one.p, 0.35), 0.8, 0.75);
        }
        if ((flap -= dt) <= 0) {
          flap = 2.4;
          // From where it is, but loud enough for its size.
          this.play('gale-tent', a0.copy(eye).lerp(one.p, 0.4), 1, rnd(0.9, 1.05));
        }
        if (t < 11) return true;
        this.gone(one);
        return false;
      },
      shot: (from, to, reach) => {
        if (beside(from, to, one.p) > 5 + reach) return false;
        this.play('on-canvas', a0.copy(eye).lerp(one.p, 0.4), 0.8, 0.6);
        return true;
      }
    };
  }
}
