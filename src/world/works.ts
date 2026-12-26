import * as THREE from 'three';
import type { Stagehand } from '../ai/director';
import { Foe, rnd } from '../ai/foe';
import type { Foreman } from '../ai/foreman';
import { NightShift } from '../ai/nightShift';
import { Loop } from '../audio/sound';
import type { Kit } from '../combat/kit';
import type { Knacks } from '../combat/knacks';
import type { HudState } from '../engine/hud';
import type { Player } from '../engine/player';
import { Hoist } from './hoist';
import type { House } from './house';
import type { Lift } from './lift';
import type { LootBox } from './loot';
import { weatherUniforms } from './materials';
import { Rotor } from './rotor';
import { lakeUniforms } from './surfaces';
import type { Valley } from './valley';

/** Something within reach: where, how far a hand reaches, what kind of sign, what the button says and does, where the sign hangs. */
export type Offer = (at: THREE.Vector3, reach: number, kind: string, label: string, act: () => void, sign?: THREE.Vector3) => void;

/** The raid, as far as the machine hall needs to know it. */
export interface Yard extends Stagehand {
  readonly player: Player;
  readonly boxes: LootBox[];
  readonly kit: Kit;
  readonly knacks: Knacks;
  readonly hud: HudState;
  /** Somebody who is ready takes part from now on. */
  add(f: Foe): void;
  later(seconds: number, fn: () => void): void;
  earn(n: number, text: string): void;
  tell(text: string, kind: 'info' | 'good' | 'bad'): void;
}

/** Seconds from the main switch to the first lamp, and from one to the next. */
const FIRST = 0.9;
const BEAT = 0.52;
/** The big lamps under the ceiling: from west to east, metres. */
const LAMPS = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => -31.5 + 9 * i);
/** They hang this high, along the middle of the hall. */
const HUNG = new THREE.Vector3(0, 13.5, -91);
/** Seconds after the switch: the generators run up, the horn calls to work, The Foreman notices, the strong room opens, the first machine wakes up. */
const RUNS = 3.2;
const HORN = 4.9;
const NOTICED = 6.8;
const OPENS = 9.4;
const WAKES = 10.6;
/** The clock over the end of the hall stopped at six. The Foreman works until seven. */
const STOPPED = 6;
const SEVEN = 7;
/** Seconds from his end until the clock moves on, and until that hour is over. */
const MOVES = [0.3, 1.9] as const;
/** Then his last words come to the light, and it goes out. The horn calls the end of the shift, and soon after the lamps come back. */
const OUT = 5;
const CALLS = 5.7;
const BACK = 8;
/** Those generators that are still there: x of each. The third one hangs on the crane. */
const RUNNING = [-27, -9, 27];
/** Something lives in the lake. It passes over the round windows in the ceiling, or by the portholes. */
const WINDOWS = { row: -91, from: -52, to: 52 };

const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();

/**
 * The machine hall inside the dam. It is dark until somebody finds the main switch in the control room. Then its
 * lamps go on one after the other, and everything that sleeps on the mains wakes up: the machines in their
 * cradles, the freight lift, the lock of the strong room, and the lift station on top of the dam.
 */
export class Works {
  public readonly hoist: Hoist;
  /** Seconds since somebody has pulled the main switch. Below zero nobody has. */
  public since = -1;
  /** Took a hard hat off the rack. */
  public hat = false;
  private readonly house: House;
  private readonly crew: NightShift;
  private readonly rotor: Rotor;
  /** The lamps in the order in which they go on, and how many burn. */
  private readonly order: number[];
  private lit = 0;
  /** The light has got this far from the switch: metres. */
  private front = -99;
  private dip = 0;
  private called = false;
  private open = false;
  private noticed = false;
  /** Seconds since The Foreman has gone. */
  private late = 0;
  /** Seconds since the lamps have power, and from one lamp to the next. */
  private burns = 0;
  private beat = BEAT;
  private robbed = false;
  private seen = false;
  private wait = 0;
  private drip = 3;
  private swim: { x: number; way: number; long: number; row: number } | null = null;
  private swimWait = rnd(12, 30);
  private hums: Loop[] = [];

  constructor(
    private raid: Yard,
    private valley: Valley,
    /** The station on top of the dam. */
    private lift: Lift,
    rank: number
  ) {
    const h = (this.house = valley.works);
    this.hoist = new Hoist(raid, h, valley.gates, () => [raid.player, ...raid.foes, ...raid.boxes.filter((b) => b.kind === 'bag')]);
    lift.dead = true;
    this.vault(false);
    this.clock(STOPPED);
    this.order = [...LAMPS].sort((a, b) => Math.abs(a - this.switch.x) - Math.abs(b - this.switch.x));
    this.mains(-99, 1);
    this.crew = new NightShift(raid, h.bounds, rank);
    this.rotor = new Rotor(raid, h, this);
    lakeUniforms.uSwim.value.z = 0;
  }

  /** Do its lamps burn? */
  public get on(): boolean {
    return this.since >= 0;
  }

  private piece(row: number, out: THREE.Vector3): THREE.Vector3 {
    const [, x, y, z] = this.house.data.rows[row];
    return out.set(x, y, z);
  }

  public get foreman(): Foreman {
    return this.crew.foreman;
  }

  private get switch(): THREE.Vector3 {
    return this.piece(this.house.data.swaps!.switch[0], v1);
  }

  private mains(reach: number, power: number): void {
    weatherUniforms.uMains.value.set(reach, this.switch.x, power);
  }

  private vault(open: boolean): void {
    const h = this.house;
    h.turn('vault', open);
    this.raid.solids.setBox(this.valley.gates.vault, open ? 0 : 3);
    const [x0, z0, x1, z1, y] = h.data.places.find((p) => p[5] === 'STRONG ROOM')!;
    this.raid.nav.close({ x0: x0 - 1.2, z0, x1, z1, y }, !open);
    if (open) h.sight!.shut.delete('vault');
    else h.sight!.shut.add('vault');
  }

  /** Sets the big clock over the end of the hall. It looks to the east. */
  private clock(hours: number): void {
    const { loose } = this.house;
    for (const [hand, turns] of [['hour', hours / 12], ['minute', hours]] as const) loose.get(hand)?.rotation.set(-2 * Math.PI * turns, 0, 0);
  }

  /** His shift is over at last. */
  private seven(dt: number): void {
    const { sound } = this.raid;
    const before = this.late;
    this.late += dt;
    const now = (second: number): boolean => before < second && this.late >= second;
    const share = (t: number): number => THREE.MathUtils.clamp((t - MOVES[0]) / (MOVES[1] - MOVES[0]), 0, 1);
    const k = share(this.late);
    if (k > share(before)) {
      this.clock(STOPPED + (SEVEN - STOPPED) * k * k * (3 - 2 * k));
      if (Math.floor(k * 6) > Math.floor(share(before) * 6)) sound.play('clock', v0.set(-35.5, 11, -91), 1, 0.6);
    }
    if (now(CALLS)) sound.play('shift-horn', HUNG, 0.9);
    if (!this.on || !now(OUT)) return;
    this.lit = 0;
    this.burns = OUT - BACK;
    this.beat = 0.14;
    sound.play('powerdown', HUNG, 1, 0.6);
  }

  // ------------------------------------------------------------------ what hands can do here

  public offers(offer: Offer): void {
    const p = this.raid.player;
    const { hoist, house } = this;
    if (!this.on) {
      const s = this.switch.clone();
      offer(s, 2, 'power', 'PULL IT ANYWAY', () => this.pull(s), s.clone().setY(s.y + 1.5));
    }
    // The freight lift: a lever on the platform, and a box with two buttons beside each gate.
    if (!hoist.moving) {
      const dead = (at: THREE.Vector3): void => offer(at, 1.9, 'lift', 'NO POWER', () => this.dead(), at.clone().setY(at.y + 1.3));
      if (hoist.under(p.pos)) {
        const lever = hoist.at.clone().add(v0.set(1.3, 0, 1.35));
        offer(lever, 2.4, 'lift', hoist.end ? 'RIDE DOWN' : 'RIDE UP', () => this.send(1 - hoist.end), lever.clone().setY(lever.y + 1.3));
      }
      for (const [kind, x, y, z] of house.data.rows) {
        if (house.data.pieces[kind] !== 'call_box') continue;
        const at = new THREE.Vector3(x, y - 1.35, z);
        const end = hoist.heights.findIndex((h) => Math.abs(h - at.y) < 2);
        if (!this.on) dead(at);
        else if (end !== hoist.end) offer(at, 1.9, 'lift', 'CALL IT', () => this.send(end), at.clone().setY(y));
      }
    }
    if (!this.on) offer(this.lift.lever, 2.2, 'lift', 'NO POWER', () => this.dead());
    // No hat, no entry.
    const bare = !p.loadout.helmet || p.loadout.helmet === 'none';
    if (bare)
      for (const [kind, x, y, z] of house.data.rows) {
        if (house.data.pieces[kind] !== 'hat_rack') continue;
        const at = new THREE.Vector3(x, y, z);
        offer(at, 2, 'hat', 'TAKE A HARD HAT', () => this.take(), at.clone().setY(y + 1.6));
      }
  }

  private dead(): void {
    this.raid.sound.play('deny', null, 0.6);
    this.raid.tell('No power. The main switch is up in the control room.', 'info');
  }

  private pull(at: THREE.Vector3): void {
    const p = this.raid.player;
    p.start('PULLING THE MAIN SWITCH', 1.5, () => {
      this.since = 0;
      this.house.turn('switch', true);
      this.raid.sound.play('main-switch', at, 1);
      this.raid.fx.sparks(at.clone().setY(at.y + 1.7), v0.set(0, 0.4, -1), 26, 2, 7, 0.7, '#9fe4ff', 5);
      this.raid.fx.blink(at.clone().setY(at.y + 1.7), '#bfe9ff', 5, 0.3);
      this.raid.fx.shake += 0.45;
      this.raid.earn(250, 'Let there be light');
      this.raid.noise(at, 150, p, 'lift');
    }, 1.2);
    p.person.gesture('use', 1.5);
  }

  private send(end: number): void {
    this.raid.player.person.gesture('use', 0.5);
    this.hoist.send(end);
    this.raid.noise(this.hoist.at, 26, this.raid.player, 'thing');
  }

  private take(): void {
    this.hat = true;
    this.raid.kit.dress('helmet:hard');
    this.raid.player.person.gesture('use', 0.6);
    this.raid.sound.play('take', null, 0.8);
    this.raid.tell('Thick Skull: a hard hat, yours to keep if you get it home.', 'good');
  }

  /** Something in here has been opened. In the strong room that rings a bell. */
  public opened(box: LootBox): void {
    if (this.robbed || this.house.place(box.pos) !== 'STRONG ROOM') return;
    this.robbed = true;
    this.raid.tell('ALARM: the strong room. The Foreman has heard it.', 'bad');
    for (let i = 0; i < 3; i++) this.raid.later(0.2 + i * 2.6, () => this.raid.sound.play('siren', v0.set(36, 3, -92), 0.9, 1.25));
    this.foreman.provoke('vault');
    this.crew.wake(Infinity, box.pos);
  }

  /** Forty tons of copper have come down from the crane. The lamps flicker, some machines wonder what that was, and The Foreman has seen it before. */
  public fallen(at: THREE.Vector3): void {
    this.dip = 2.4;
    this.crew.wake(3, at);
    this.raid.later(2.4, () => this.foreman.calm && this.foreman.say('idle1'));
  }

  // ------------------------------------------------------------------ every frame

  /** Call before the player moves: the platform carries whoever stands on it. */
  public update(dt: number): void {
    this.hoist.update(dt);
    this.crew.update(dt);
    this.rotor.update(dt);
    const { raid } = this;
    const p = raid.player.pos;
    const inside = this.house.bounds.containsPoint(p) && this.house.place(p) !== null;
    if (inside && !this.seen) {
      this.seen = true;
      if (!this.on) raid.later(1.2, () => this.on || raid.tell('Dark in here. The main switch is upstairs, in the control room.', 'info'));
    }
    this.noises(dt, inside);
    if (!this.foreman.alive && this.late < BACK) this.seven(dt);
    if (!this.on) return;
    this.since += dt;
    this.lamps(dt);
    const run = THREE.MathUtils.clamp((this.since - RUNS) / 5, 0, 1);
    const fan = this.house.loose.get('fan');
    if (fan) fan.rotation.x += dt * 7 * run;
    if (!this.called && this.since > HORN) {
      this.called = true;
      raid.sound.play('shift-horn', HUNG, 1);
    }
    if (!this.noticed && this.since > NOTICED) {
      this.noticed = true;
      this.foreman.please();
    }
    if (!this.open && this.since > OPENS) {
      this.open = true;
      this.vault(true);
      raid.sound.play('vault', v0.set(36, 1.8, -92), 1);
      raid.fx.dust(v0.set(35.2, 0.1, -92), 1.6, 8);
      raid.fx.shake += 0.3 * Math.max(0, 1 - p.distanceTo(v0) / 70);
      this.hoist.start();
      this.lift.dead = false;
      raid.tell('The dam has power: the strong room is open, and lift 4 runs, up on the road.', 'good');
    }
    this.wait -= dt;
    if (this.since > WAKES && this.wait <= 0) {
      this.wait = rnd(0.9, 1.7);
      this.crew.wake(1, this.switch);
    }
  }

  /** One lamp after the other, and with each the others dip. */
  private lamps(dt: number): void {
    this.burns += dt;
    while (this.lit < this.order.length && this.burns > FIRST + this.lit * this.beat) {
      const x = this.order[this.lit++];
      this.front = Math.abs(x - this.switch.x) + 4.5;
      this.raid.sound.play('lamps-on', v0.copy(HUNG).setX(x), 1, 0.97 + 0.012 * this.lit);
      this.dip = 1;
    }
    // Strong room, freight lift and the tunnel at last.
    if (this.lit === this.order.length && this.burns > FIRST + this.lit * this.beat) this.front = 160;
    const m = weatherUniforms.uMains.value;
    const far = m.x < 0 ? 0 : m.x;
    this.dip = Math.max(0, this.dip - dt * 3.2);
    this.mains(this.lit ? Math.min(this.front, far + 70 * dt) : -99, Math.max(0.06, 1 - 0.45 * this.dip * (0.4 + 0.6 * Math.random())));
  }

  /** Turbines and generators, drops of water, and whatever it is that lives in the lake. */
  private noises(dt: number, inside: boolean): void {
    const { sound } = this.raid;
    const p = this.raid.player.pos;
    const near = this.house.bounds.distanceToPoint(p) < 40;
    if (near && this.on && this.since > RUNS) {
      if (!this.hums.length) this.hums = [sound.loop('generator'), sound.loop('turbine')];
      const run = THREE.MathUtils.clamp((this.since - RUNS) / 5, 0, 1);
      const x = RUNNING.reduce((a, b) => (Math.abs(b - p.x) < Math.abs(a - p.x) ? b : a));
      this.hums[0].set(v0.set(x, 1.4, -93), 0.75 * run, 0.35 + 0.65 * run);
      this.hums[1].set(v0.set(x, -4, -93), 0.8 * run, 0.4 + 0.6 * run);
    } else if (this.hums.length) {
      this.hums.forEach((l) => l.stop());
      this.hums = [];
    }
    if (inside && (this.drip -= dt) < 0) {
      this.drip = rnd(1.5, 6);
      sound.play('drip', v0.set(p.x + rnd(-8, 8), p.y, p.z + rnd(-8, 8)), 0.8, rnd(0.8, 1.2));
    }
    this.swimmer(dt, inside);
  }

  private swimmer(dt: number, inside: boolean): void {
    const u = lakeUniforms.uSwim.value;
    if (!this.swim) {
      if (!inside || (this.swimWait -= dt) > 0) return;
      const way = Math.random() < 0.5 ? 1 : -1;
      this.swim = { x: way > 0 ? WINDOWS.from : WINDOWS.to, way, long: rnd(6.5, 10), row: WINDOWS.row + rnd(-0.6, 0.6) };
      return;
    }
    const s = this.swim;
    const before = s.x;
    s.x += s.way * 4.2 * dt;
    u.set(s.x, s.row, s.long, s.way);
    // It says something when it is over the middle.
    if (before * s.x <= 0) this.raid.sound.play('groan', v0.set(0, 19, WINDOWS.row), 0.9, rnd(0.85, 1.1));
    if (s.x > WINDOWS.from - 12 && s.x < WINDOWS.to + 12) return;
    u.z = 0;
    this.swim = null;
    this.swimWait = rnd(35, 80);
  }

  public dispose(): void {
    this.hoist.dispose();
    this.hums.forEach((l) => l.stop());
    this.mains(-99, 1);
    lakeUniforms.uSwim.value.z = 0;
  }
}
