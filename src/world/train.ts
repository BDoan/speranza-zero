import * as THREE from 'three';
import { Foe, rnd } from '../ai/foe';
import { Rival } from '../ai/rival';
import { Loop } from '../audio/sound';
import type { Target } from '../combat/targets';
import type { HudState } from '../engine/hud';
import { Junk } from '../fx/debris';
import { Film } from '../fx/sheet';
import type { House } from './house';
import type { Ride, Station } from './lift';
import { LootBox } from './loot';
import { BLOCKS_EYES, BLOCKS_SHOTS, Surface } from './solids';
import type { Offer, Yard } from './works';

/** The raid, as far as the railway needs to know it. */
export interface Railway extends Yard {
  /** Off home, in this seat, with the eyes there: both as the thing one rides in measures. */
  board(ride: Ride, seat: THREE.Vector3, eye: THREE.Vector3): void;
  /** Everybody has heard that somebody wants to leave from here. */
  besiege(at: Station, waves: number): void;
}

const NAME = 'NIGHT TRAIN';
/** The parts of the train and half their length. They are models of the town, and stand at platform 1 in its lists. */
const PARTS = { loco: 5.3, sleeper: 6.4, milk: 4.6 } as const;
type Part = keyof typeof PARTS;
/** The middle of the track, the top of its rails, and the street. */
const TRACK = 202;
const RAILS = -5.695;
const STREET = -6;
/** Half as wide as the train, and how high it is over the rails. */
const WIDE = 1.38;
const HIGH = 3.5;
/** The floor of the sleeping car over the rails, half its length between the beds, half its doorway, and how far the doors slide. */
const FLOOR = 0.245;
const ROOM = 4;
const DOOR = 1.2;
const SLIDE = 1.1;
/** Behind this it is dark: the mouths of the tunnels. */
const DARK = 74.5;

/** Metres per second, and how fast it brakes and pulls away. */
const SPEED = 17;
const BRAKE = 1.45;
const PULL = 1.6;
/** Metres before its place at the platform: where it sets out, how far the last wagon has to go beyond, and from where it can still stop. */
const START = 200;
const GONE = -53;
const LAST = (SPEED * SPEED) / (2 * BRAKE);
/** The bell at the crossing rings from here to there. */
const RINGS = [198, 14] as const;
/** Seconds between two trains, until the first, and until the next once somebody has pulled the lever. */
const PAUSE = [62, 95] as const;
const FIRST = 36;
const SOON = 6;
/** Seconds: from the stop until the doors are open, how long it waits, how long the doors need, and the way home through the town. */
const OPENS = 0.9;
const STAY = 24;
const SHUT = 3.5;
const HOME = 7;
/** Where one stands on the way home, and where one looks from. */
const EYE = new THREE.Vector3(0.62, 2.05, 1.0);
/** The lamps of the crossing. */
const LAMPS = [[-7.4, 198.5], [7.4, 211.1]] as const;

const ROBOT = ['Right on time. For once.', 'Robots don’t believe in trains. This one did, briefly.', 'Please stand behind the yellow line.', 'Ticket inspection complete.', 'The night train did not even wake up.'];
const PERSON = ['{} took the 7:15.', '{}: delayed. Forever.', '{} missed the train. It did not miss back.', 'Please collect {} at lost property.'];

const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();

/**
 * The night train. Nobody has told it that the town is gone: every few minutes it comes through, fast asleep, and
 * does not mind what stands on its track. It never stops, unless somebody sets its signal to red. Then it waits at
 * platform 1 for a moment, with other people's luggage in it, and whoever stays inside gets a ride out of the valley.
 */
export class NightTrain implements Ride {
  /** What the player and the view hang on while it takes them home. */
  public readonly car = new THREE.Object3D();
  public readonly long = HOME;
  public readonly back = 0;
  public readonly climbed = null;
  /** Seconds since it stands, or has set off. */
  public time = 0;
  private stage: 'away' | 'runs' | 'stands' | 'leaves' = 'away';
  /** Metres to its place at the platform, and metres per second. */
  private dx = START;
  private speed = 0;
  private wait = FIRST;
  /** The signal is red. */
  private called = false;
  private asked = 1;
  private doors = 0;
  private stops = 0;
  private passenger = false;
  private luggage: LootBox[] = [];
  private robbed = false;
  private readonly home = new Map<string, THREE.Vector3>();
  /** Boxes along the track that stop shots and sight: solid where the train is. */
  private readonly hull: number[] = [];
  private readonly on: boolean[] = [];
  /** The walls of the standing train, what each of them stops, and its floor. */
  private readonly walls: [number, number][] = [];
  private readonly door: number;
  private readonly boards: number[] = [];
  /** Whom it has hit, or who has jumped aside, and until when it leaves them alone. */
  private readonly met = new Map<Target, number>();
  /** Holes in the tank, seen from its middle. */
  private readonly holes: THREE.Vector3[] = [];
  private spilt = false;
  private warned = false;
  private roll: Loop | null = null;
  private ring = 0;
  private side = 0;
  private snore = 1;
  private puff = 0;
  private spark = 0;
  /** What it looks like to somebody who gets hit by it. */
  private readonly self: Target;

  constructor(
    private raid: Railway,
    private town: House
  ) {
    const S = raid.solids;
    const { rows, loose = {} } = town.data;
    for (const name in loose) {
      const [, x, y, z] = rows[loose[name]];
      this.home.set(name, new THREE.Vector3(x, y, z));
    }
    const half = DARK / 50;
    for (let x = half - DARK; x < DARK; x += 2 * half) {
      this.hull.push(S.addBox(x, RAILS + 1.9, TRACK, half, 1.5, 1.3, 0, Surface.Metal, 0));
      this.on.push(false);
    }
    const at = this.place('sleeper');
    const put = (x: number, y: number, z: number, hx: number, hy: number, hz: number, block = 3, kind = Surface.Wood): number => {
      const i = S.addBox(at.x + x, RAILS + y, TRACK + z, hx, hy, hz, 0, kind, 0);
      this.walls.push([i, block]);
      return i;
    };
    // The sleeping car: walls up to the windows, what keeps the camera in, beds with cows, benches, the ceiling.
    put(0, 0.8, 1.35, 6.2, 0.55, 0.06);
    put(0, 2, 1.36, 6.2, 0.68, 0.05, BLOCKS_EYES);
    for (const s of [-1, 1]) {
      put(s * 3.7, 0.8, -1.35, 2.5, 0.55, 0.06);
      put(s * 3.7, 2, -1.36, 2.5, 0.68, 0.05, BLOCKS_EYES);
      put(s * 5.1, 1.1, 0, 1.1, 0.9, 1.34);
      put(s * 2.55, 0.36, 1.06, 1.15, 0.36, 0.26);
    }
    put(0, 2.82, 0, 6.2, 0.1, 1.38, BLOCKS_SHOTS);
    for (const name of ['loco', 'milk'] as const) put(this.place(name).x - at.x, 1.75, 0, PARTS[name], 1.6, 1.36, 3, Surface.Metal);
    this.door = S.addBox(at.x, RAILS + 1.35, TRACK - 1.42, DOOR, 1.1, 0.05, 0, Surface.Wood, 0);
    // From the platform one steps over a gap that one should mind.
    const y = RAILS + FLOOR;
    this.boards.push(S.addFloor([at.x, TRACK - 0.1, ROOM, 1.44, 0, y, y]), S.addFloor([at.x, TRACK - 1.8, DOOR, 0.3, 0, y, y]));
    this.solid(false);

    const pos = new THREE.Vector3();
    const vel = new THREE.Vector3();
    this.self = {
      id: -7, team: 'neutral', name: 'the night train', alive: true, pos, vel, reach: 3,
      center: (out) => out.copy(pos).setY(RAILS + 2),
      aimAt: (out) => out.copy(pos).setY(RAILS + 2),
      shapes: () => [],
      hurt: () => ({ dealt: 0, feel: 'metal', killed: false })
    };
    raid.fx.watchers.push(this);
    this.pose();
  }

  /** Where a part of it stands when it has stopped. */
  private place(name: string): THREE.Vector3 {
    return this.home.get(name)!;
  }

  private get nose(): number {
    return this.place('loco').x - PARTS.loco + this.dx;
  }

  private get tail(): number {
    return this.place('milk').x + PARTS.milk + this.dx;
  }

  // ------------------------------------------------------------------ for the raid

  /** Seconds until its doors are open, if somebody has asked for that. Infinity if not. */
  public get eta(): number {
    if (!this.called || this.stage === 'leaves') return Infinity;
    if (this.stage === 'stands') return Math.max(0, OPENS - this.time);
    const stop = (dx: number): number => Math.max(0, dx - LAST) / SPEED + Math.sqrt((2 * Math.min(dx, LAST)) / BRAKE) + OPENS;
    if (this.stage === 'away') return this.wait + stop(START);
    return this.stopping ? stop(this.dx) : (this.dx - GONE) / SPEED + SOON + stop(START);
  }

  /** This time it will stop. */
  private get stopping(): boolean {
    return this.called && this.stage === 'runs' && this.asked > 0;
  }

  /** What the screen says about it. */
  public get goal(): HudState['goal'] {
    if (this.stage === 'stands' && this.time > OPENS) {
      const left = STAY - this.time;
      const shuts = left < SHUT && this.inside(this.raid.player.pos);
      return { state: shuts ? 'closing' : 'open', lift: NAME, left: Math.max(0, left), share: shuts ? 1 - left / SHUT : left / STAY };
    }
    const left = this.eta;
    return left < Infinity ? { state: 'coming', lift: NAME, left, share: THREE.MathUtils.clamp(1 - left / this.asked, 0, 1) } : null;
  }

  /** The sign over its door, while it matters. */
  public get sign(): { open: boolean; text: string; at: THREE.Vector3 } | null {
    const { goal } = this;
    return goal && { open: goal.state !== 'coming', text: goal.state === 'coming' ? `${Math.ceil(goal.left)} s` : 'HERE', at: this.step(new THREE.Vector3()) };
  }

  public get name(): string {
    return NAME;
  }

  /** On the platform, in front of its door. */
  private step(out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.place('sleeper').x, RAILS + FLOOR, TRACK - 3);
  }

  public offers(offer: Offer): void {
    const { data } = this.town;
    if (!this.called && (this.stage === 'away' || this.stage === 'runs')) {
      const [, x, y, z] = data.rows[data.swaps!.levers[0]];
      const at = new THREE.Vector3(x + 0.4, y, z);
      offer(at, 2, 'power', 'STOP THE TRAIN', () => this.pull(at), at.clone().setY(y + 1.4));
    }
    if (this.stage === 'stands' && this.time > OPENS && STAY - this.time > SHUT && this.inside(this.raid.player.pos)) {
      const cord = this.place('sleeper').clone().add(v0.set(0, FLOOR, 0.6));
      offer(cord, 4.4, 'lift', 'TAKE IT HOME', () => this.go(), cord.clone().setY(cord.y + 1.7));
    }
  }

  private pull(at: THREE.Vector3): void {
    const p = this.raid.player;
    p.start('PULLING THE RED LEVER', 1.2, () => {
      const { raid, town } = this;
      this.called = true;
      town.turn('levers', true);
      town.turn('signal', true);
      raid.sound.play('lever', at, 1, 0.8);
      raid.fx.spark(v0.copy(at).setY(at.y + 1.1), 10, '#ffc060');
      // Too late for this one? Then the next one, and that comes soon.
      const late = this.stage === 'runs' && this.dx < LAST + 3;
      if (this.stage === 'away') this.wait = Math.min(this.wait, SOON);
      this.asked = 0;
      this.asked = late ? 0 : this.eta;
      raid.earn(120, 'Signal on red');
      raid.tell(late ? 'That one is through. The next one stops at platform 1.' : 'The night train will stop at platform 1. It is not happy about it.', 'good');
      raid.noise(at, 40, p, 'thing');
      const dock = this.step(new THREE.Vector3());
      raid.besiege({ center: dock.clone(), dock }, 1);
    }, 1.2);
    p.person.gesture('use', 1.2);
  }

  /** The cord under the ceiling: off it goes. */
  private go(): void {
    this.time = STAY - SHUT;
    this.raid.sound.play('bell', null, 0.8, 1.4);
    this.raid.player.person.gesture('use', 0.5);
  }

  /** Something has been opened: is it somebody's luggage? */
  public opened(box: LootBox): void {
    if (this.robbed || !this.luggage.includes(box)) return;
    this.robbed = true;
    this.raid.earn(150, 'Train robbery');
  }

  /** Is this place in the sleeping car, while that stands at the platform? */
  private inside(p: THREE.Vector3): boolean {
    return Math.abs(p.x - this.place('sleeper').x) < ROOM + 0.2 && Math.abs(p.z - TRACK) < 1.5 && Math.abs(p.y - RAILS - FLOOR) < 1;
  }

  // ------------------------------------------------------------------ every frame

  public update(dt: number): void {
    const { raid } = this;
    const { player } = raid;
    for (const [who, until] of this.met) if (until < raid.time) this.met.delete(who);
    switch (this.stage) {
      case 'away':
        // Not while the player is still on the rope.
        if (!player.car && (this.wait -= dt) <= 0) this.start();
        break;
      case 'runs': {
        this.speed = this.stopping ? Math.min(SPEED, Math.sqrt(2 * BRAKE * Math.max(0, this.dx))) : SPEED;
        this.drive(dt);
        if (this.stopping && this.dx < 0.03) this.halt();
        else if (this.dx < GONE) this.vanish();
        break;
      }
      case 'stands':
        this.stand(dt);
        break;
      case 'leaves':
        this.time += dt;
        this.speed = Math.min(SPEED, this.speed + PULL * dt);
        if (!this.passenger) this.doors = Math.max(0, this.doors - dt * 0.8);
        this.drive(dt);
        if (this.dx < GONE) this.vanish();
    }
    this.pose();
    this.crossing(dt);
    this.noises(dt);
    this.leak(dt);
  }

  /** It sets out in the tunnel in the east. */
  private start(): void {
    this.stage = 'runs';
    this.dx = START;
    this.speed = SPEED;
    this.warned = false;
    if (!this.called) return;
    this.asked = Math.max(1, this.asked || this.eta);
    this.load();
  }

  /** What passengers have left behind. There is more of it the first time. */
  private load(): void {
    const n = this.stops ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const at = this.place('sleeper').clone().add(v0.set((i ? 1 : -1) * 3.35 + this.dx, FLOOR, -0.8));
      const box = new LootBox('case', 'LOST LUGGAGE', at, (i ? -0.35 : 0.3) * Math.PI, this.raid, this.stops ? 1.1 : 1.7, null, 'town');
      this.luggage.push(box);
      this.raid.boxes.push(box);
    }
  }

  private drive(dt: number): void {
    const from = this.nose;
    const by = Math.max(-this.speed * dt, this.stopping ? -this.dx : -Infinity);
    this.dx += by;
    for (const b of this.luggage) b.slide(by);
    this.self.pos.set(this.nose, STREET, TRACK);
    this.self.vel.set(-this.speed, 0, 0);
    this.cover(true);
    this.meet(from);
    if (this.stopping && this.dx < LAST && this.dx > 1) this.screech(dt);
  }

  /** Shots and looks end where the train is. */
  private cover(moving: boolean): void {
    const S = this.raid.solids;
    const a = this.nose;
    const b = this.tail;
    const half = DARK / 50;
    this.hull.forEach((i, k) => {
      const x = half - DARK + 2 * half * k;
      const on = moving && x > a && x < b;
      if (on === this.on[k]) return;
      this.on[k] = on;
      S.setBox(i, on ? BLOCKS_SHOTS : 0);
    });
  }

  private solid(on: boolean): void {
    const { solids: S, nav } = this.raid;
    for (const [i, block] of this.walls) S.setBox(i, on ? block : 0);
    for (const i of this.boards) S.setFloor(i, on);
    S.setBox(this.door, on && this.doors < 0.5 ? 3 : 0);
    nav.close({ x0: -55.4, z0: TRACK - 1.6, x1: -21.7, z1: TRACK + 1.7, y: STREET }, on);
  }

  private halt(): void {
    const { raid } = this;
    this.stage = 'stands';
    this.time = 0;
    this.dx = 0;
    this.speed = 0;
    this.cover(false);
    this.solid(true);
    raid.sound.play('dock', this.step(v0), 1, 0.8);
    raid.sound.play('hiss', this.place('loco'), 1, 0.7);
    for (let i = 0; i < 10; i++) raid.fx.smoke(v0.set(rnd(-55, -24), STREET + 0.3, TRACK - rnd(1, 1.7)), rnd(1, 1.9), 1.5, 0.4);
    raid.noise(this.step(v0), 60, raid.player, 'lift');
    raid.tell('NIGHT TRAIN at platform 1. Mind the gap.', 'good');
  }

  private stand(dt: number): void {
    const { raid } = this;
    const { sound, player } = raid;
    const before = this.time;
    this.time += dt;
    const passed = (t: number): boolean => before < t && this.time >= t;
    if (passed(OPENS - 0.6)) sound.play('doors', this.step(v0), 1, 0.9);
    const within = player.alive && this.inside(player.pos);
    const wants = this.time > OPENS - 0.6 && (this.time < STAY - 1.4 || within) ? 1 : 0;
    this.doors = THREE.MathUtils.clamp(this.doors + Math.sign(wants - this.doors) * dt * 1.7, 0, 1);
    raid.solids.setBox(this.door, this.doors < 0.5 ? 3 : 0);
    for (let k = 0; k < Math.ceil(SHUT); k++) if (within && passed(STAY - SHUT + k)) sound.play('beep', null, 0.65);
    if (!within && passed(STAY - 1.4)) sound.play('doors', this.step(v0), 1, 1.05);
    if (this.time < STAY) return;
    this.leave(within);
  }

  private leave(passenger: boolean): void {
    const { raid, town } = this;
    this.stage = 'leaves';
    this.time = 0;
    this.stops++;
    this.passenger = passenger;
    this.solid(false);
    town.turn('levers', false);
    town.turn('signal', false);
    raid.sound.play('shift-horn', this.place('loco'), 0.7, 1.5);
    // Everybody else has to get off.
    for (const f of raid.foes) {
      if (!f.alive || !this.inside(f.pos)) continue;
      f.pos.z = TRACK - 2.6;
      f.toss(v0.set(0, 0, -1), 9, 4);
      raid.tell(`${f.name}: no ticket.`, 'info');
    }
    if (!passenger) {
      this.called = false;
      return;
    }
    this.pose();
    const seat = raid.player.pos.clone().sub(this.car.position);
    raid.board(this, seat.set(THREE.MathUtils.clamp(seat.x, -0.75, -0.1), FLOOR, THREE.MathUtils.clamp(seat.z, -0.6, -0.15)), EYE);
    raid.tell('The door does not shut. Enjoy the view.', 'info');
  }

  /** Into the dark. Until the next time. */
  private vanish(): void {
    this.stage = 'away';
    this.speed = 0;
    this.wait = this.called ? SOON : rnd(...PAUSE);
    this.cover(false);
    for (const b of this.luggage) {
      const i = this.raid.boxes.indexOf(b);
      if (i >= 0) this.raid.boxes.splice(i, 1);
      b.dispose();
    }
    this.luggage = [];
    this.holes.length = 0;
  }

  /** Puts the models where it is. It breathes in its sleep, and rocks a little on its way. */
  private pose(): void {
    const t = this.raid.time;
    const rocks = Math.min(1, this.speed / SPEED);
    const at = this.place('sleeper');
    this.car.position.set(at.x + this.dx, RAILS + 0.012 * rocks * Math.sin(t * 13), TRACK);
    this.car.rotation.x = 0.006 * rocks * Math.sin(t * 5.1);
    const seen = (x: number, half: number): boolean => this.stage !== 'away' && Math.abs(x) < DARK + half;
    for (const [name, home] of this.home) {
      const m = this.town.loose.get(name);
      if (!m) continue;
      m.castShadow = true;
      const half = PARTS[name as Part];
      const own = half ? 1 : 0;
      // Its doors belong to the sleeping car.
      const slid = own ? 0 : Math.sign(home.x - at.x) * SLIDE * this.doors;
      m.position.set(home.x + this.dx + slid, home.y + 0.012 * rocks * Math.sin(t * 13 + (name === 'loco' ? 1 : name === 'milk' ? 2 : 0)), home.z);
      m.rotation.x = 0.006 * rocks * Math.sin(t * 5.1 + (name === 'loco' ? 0.8 : name === 'milk' ? 2.1 : 0));
      if (name === 'loco') m.scale.y = 1 + 0.014 * Math.sin(t * 1.7);
      m.visible = seen(m.position.x, half || PARTS.sleeper);
    }
  }

  // ------------------------------------------------------------------ who is on the track

  private meet(from: number): void {
    const { raid } = this;
    const { player } = raid;
    const to = this.nose;
    const end = this.tail;
    for (const f of raid.foes) {
      const off = f.pos.z - TRACK;
      if (Math.abs(off) > WIDE + 0.5 || f.pos.y > RAILS + HIGH || f.pos.x < to - 24 || f.pos.x > end + 1 || this.met.has(f)) continue;
      const r = f.spec.radius * 0.6;
      if (f.pos.x + r >= to && f.pos.x - r < from + 0.5) this.hit(f, off);
      else if (!f.alive) continue;
      else if (f.pos.x > to) this.shove(f, off, f.spec.radius);
      else if (f instanceof Rival && f.pos.x > to - 21 && this.speed > 6) this.aside(f, off);
    }
    if (!player.alive || player.car || player.pos.y > RAILS + HIGH) return;
    const off = player.pos.z - TRACK;
    const ahead = to - player.pos.x;
    if (!this.warned && this.speed > 6 && Math.abs(off) < 3 && ahead > 0 && ahead < 55) {
      this.warned = true;
      raid.tell('MIND THE TRAIN.', 'bad');
      raid.sound.play('shift-horn', this.self.pos, 0.8, 1.6);
    }
    if (Math.abs(off) > WIDE + 0.24 || this.met.has(player)) return;
    if (-ahead + 0.3 >= 0 && player.pos.x - 0.3 < from + 0.5) this.strike(off);
    else if (player.pos.x > to && player.pos.x < end) this.shove(player, off, 0.34);
  }

  /** Most people hear it coming. */
  private aside(f: Rival, off: number): void {
    this.met.set(f, this.raid.time + (Math.random() < 0.75 ? 4 : 0.2));
    if (this.met.get(f)! - this.raid.time < 1) return;
    f.toss(v0.set(0, 0, off < 0 ? -1 : 1), 11, 4);
  }

  private hit(f: Foe, off: number): void {
    const { raid } = this;
    const { fx, sound, player } = raid;
    const k = this.speed / SPEED;
    const side = Math.sign(off) || (Math.random() < 0.5 ? 1 : -1);
    this.met.set(f, raid.time + 1.2);
    const was = f.alive;
    // Whoever was after the player has been lured here.
    const lured = f.mode === 'fight' && f.track?.target === player;
    f.center(v0);
    if (was && k > 0.06)
      f.hurt({ amount: 24000 * k * k, dir: v1.set(-0.9, 0.15, side * 0.4).normalize().clone(), point: v0.clone(), zone: 'body', from: lured ? player : null, kind: 'blast', pen: 100, shield: 1, armor: 1 });
    f.toss(v1.set(-1, 0, side * 0.62), 34 * k, 15 * k);
    if (!was && k < 0.5) return;
    const near = Math.max(0, 1 - player.pos.distanceTo(v0) / 70);
    fx.shake += 0.7 * near * k;
    sound.play(f instanceof Rival ? 'slam' : 'crash', v0, k, rnd(0.9, 1.1));
    if (f instanceof Rival) fx.dust(v0, 1.4, 6);
    else {
      fx.sparks(v0, v1.set(-0.8, 0.5, side * 0.5), 46, 5, 19, 0.8, '#ffc060', 11, 0.035, 1);
      fx.blink(v0.clone(), '#ffb060', 9, 0.2);
      for (let i = 0; i < 9; i++) fx.spill(v0, v1.set(rnd(-15, -4), rnd(3, 9), side * rnd(0, 7)), rnd(0.07, 0.2), Math.floor(rnd(0, 4)) as Junk, i % 2 ? '#8f8a80' : '#b8653a', rnd(5, 9));
    }
    if (!was || f.alive) return;
    if (lured) raid.earn(150, f.maxHp > 1500 ? 'A very big one, on the night train' : 'Lured onto the track');
    if (near > 0) raid.tell(f instanceof Rival ? PERSON[Math.floor(rnd(0, PERSON.length))].replace('{}', f.name) : ROBOT[Math.floor(rnd(0, ROBOT.length))], 'good');
  }

  private strike(off: number): void {
    const { raid } = this;
    const p = raid.player;
    const k = this.speed / SPEED;
    const side = Math.sign(off) || 1;
    this.met.set(p, raid.time + 0.9);
    p.hurt({ amount: 150 * k ** 1.2, dir: v1.set(-0.85, 0, side * 0.5).normalize().clone(), point: p.pos.clone().setY(p.pos.y + 1), zone: 'body', from: this.self, kind: 'blast', pen: 45, shield: 1, armor: 1 });
    p.vel.set(-13 * k, p.vel.y, side * 9.5 * k);
    p.toss(8 * k);
    raid.fx.shake += 1.1 * k;
    raid.sound.play('slam', null, k);
    if (p.alive && k > 0.5) raid.later(1, () => p.alive && raid.tell('Next time: the yellow line.', 'info'));
  }

  /** Beside a train that moves there is no room. */
  private shove(who: Foe | Target, off: number, r: number): void {
    const side = Math.sign(off) || 1;
    who.pos.z = TRACK + side * (WIDE + r + 0.02);
    if (this.speed < 2) return;
    who.vel.z = side * 3;
    who.vel.x -= 2;
  }

  // ------------------------------------------------------------------ what one hears and sees of it

  /** A shot into the tank: warm milk runs out. */
  public shot(_from: THREE.Vector3, to: THREE.Vector3): void {
    if (this.stage === 'away' || this.holes.length > 5) return;
    const x = to.x - this.place('milk').x - this.dx;
    const y = to.y - RAILS;
    if (Math.abs(x) > PARTS.milk - 0.5 || y < 1 || y > 3.1 || Math.abs(to.z - TRACK) > 1.6) return;
    this.holes.push(new THREE.Vector3(x, y, to.z - TRACK));
    if (this.spilt) return;
    this.spilt = true;
    this.raid.tell('No use crying over it.', 'info');
  }

  public blast(at: THREE.Vector3, size: number): void {
    v0.set(this.place('milk').x + this.dx, RAILS + 2, TRACK).sub(at);
    if (v0.length() < 5 + 3 * size) for (let i = 0; i < 3; i++) this.shot(at, v1.copy(at).set(at.x + v0.x + rnd(-3, 3), RAILS + rnd(1.3, 2.8), TRACK - Math.sign(v0.z || 1) * 1.3));
  }

  private leak(dt: number): void {
    if (!this.holes.length || Math.random() > dt * 40) return;
    const { fx } = this.raid;
    for (const h of this.holes) {
      v0.set(this.place('milk').x + this.dx + h.x, RAILS + h.y, TRACK + h.z);
      fx.put(v0, v1.set(-this.speed * 0.8 + rnd(-0.2, 0.2), rnd(0, 0.5), Math.sign(h.z || 1) * rnd(1.4, 2.2)), { life: 0.9, size: rnd(0.05, 0.1), color: '#f6f1e6', alpha: 0.95, gravity: 9, stretch: 2.2, floor: STREET });
    }
  }

  /** Lamps and a bell at the crossing on Main Street. */
  private crossing(dt: number): void {
    const { fx, sound } = this.raid;
    if (this.stage !== 'runs' || this.dx > RINGS[0] || this.dx < RINGS[1]) return;
    if ((this.ring -= dt) > 0) return;
    this.ring = 0.46;
    this.side = 1 - this.side;
    LAMPS.forEach(([x, z], i) => {
      v0.set(x + (this.side ? 0.22 : -0.22), STREET + 2.15, z + (i ? 0.02 : -0.02));
      fx.glow(v0, 0.5, '#ff3a22', 4, 0.44);
      fx.glow(v0, 1.7, '#ff3a22', 0.7, 0.44);
      if (!i) sound.play('bell', v0, 0.8, this.side ? 1.7 : 1.62);
    });
  }

  /** Wheels, breath, and what comes out of the chimney. */
  private noises(dt: number): void {
    const { sound, player, fx } = this.raid;
    if (this.stage === 'away') {
      this.roll?.stop();
      this.roll = null;
      return;
    }
    const k = this.speed / SPEED;
    // The part that is nearest to the player. It is so heavy that one hears it from far away.
    const x = THREE.MathUtils.clamp(player.pos.x, this.nose, this.tail);
    v0.set(x, RAILS + 0.5, TRACK).sub(player.pos).multiplyScalar(0.3).add(player.pos);
    this.roll ??= sound.loop('rumble');
    this.roll.set(v0, 1.1 * Math.min(1, k * 1.6), 0.55 + 0.6 * k);
    const far = Math.abs(x - player.pos.x) + Math.abs(TRACK - player.pos.z);
    if (far < 16) fx.shake = Math.max(fx.shake, 0.32 * k * (1 - far / 16));
    // It snores.
    const loco = v1.set(this.place('loco').x + this.dx, RAILS + 2.4, TRACK);
    if ((this.snore -= dt) < 0) {
      this.snore = 2.9;
      sound.play('growl', loco, 0.9, 0.5);
    }
    if (loco.x > DARK || loco.x < -DARK || far > 120) return;
    if ((this.puff -= dt) < 0) {
      this.puff = k > 0.2 ? 0.09 : 0.55;
      fx.put(v0.set(loco.x - 3.4, RAILS + 3.9, TRACK), new THREE.Vector3(-this.speed * 0.35, rnd(1.4, 2.4), rnd(-0.3, 0.3)), { life: rnd(1.6, 2.8), size: rnd(0.7, 1.1), grow: 1.5, color: '#d8d5cf', alpha: 0.5, film: Film.Puff, from: 0.05, drag: 1.1, drift: 1, fadeIn: 0.1 });
      if (k > 0.5) fx.dust(v0.set(this.tail, STREET + 0.05, TRACK + rnd(-1, 1)), 1.5, 2);
    }
  }

  /** Red-hot brakes. */
  private screech(dt: number): void {
    const { fx, sound } = this.raid;
    if (this.dx > LAST - this.speed * dt * 1.5) sound.play('groan', this.self.pos, 1, 1.75);
    if ((this.spark -= dt) > 0) return;
    this.spark = 0.07;
    for (const s of [-1, 1]) {
      v0.set(rnd(this.nose + 1, this.tail - 1), RAILS + 0.06, TRACK + s * 0.76);
      if (Math.abs(v0.x) < DARK) fx.sparks(v0, v1.set(-1, 0.35, s * 0.3), 5, 3, 9, 0.5, '#ffb050', 8, 0.025, 0.5);
    }
  }

  public dispose(): void {
    this.roll?.stop();
    this.dx = 0;
    this.speed = 0;
    this.doors = 0;
    this.stage = 'stands';
    this.pose();
    this.raid.nav.close({ x0: -55.4, z0: TRACK - 1.6, x1: -21.7, z1: TRACK + 1.7, y: STREET }, false);
  }
}
