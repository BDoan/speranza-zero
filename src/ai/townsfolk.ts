import * as THREE from 'three';
import { T } from '../config/tuning';
import { MachineKind } from '../entities/robots';
import type { Yard } from '../world/works';
import { Company } from './company';
import { rnd } from './foe';
import type { Area } from './nav';
import type { Warden } from './wardens';

/** Heights: the streets, the platform of the station, the bed of the canal, the goods shed, and the one roof with stairs. */
const STREET = -6;
const PLATFORM = -5.62;
const BED = -9;
const SHED = -5.05;
const ROOF = 4.4;

const area = (x0: number, z0: number, x1: number, z1: number, y = STREET): Area => ({ x0, z0, x1, z1, y });
const at = (x: number, z: number, y = STREET): THREE.Vector3 => new THREE.Vector3(x, y, z);

const WALL_STREET = area(-60, 80.5, 42, 90);
const COW_LANE = area(-58, 121.5, 42, 126.5);
const FONDUE_LANE = area(-58, 157.5, 42, 162.5);
const SQUARE = area(-26, 128, 26, 156);
const TRACKS = area(-62, 199.5, 62, 209.5);
const CANAL = area(51.5, 98, 56, 196, BED);
const UNDER_BRIDGE = area(51.5, 128, 56, 156, BED);
const TOWER = area(18, 124, 44, 158);
const HOF = area(20, 112, 28, 120, ROOF);
const GOODS = area(11, 212, 47, 229, SHED);

/** Where the queue of mannequins ends: robots have joined it since. The first in line, and what they are waiting for. */
const TAIL: [number, number][] = [[-6, 120], [-6.1, 121.4], [-5.9, 122.8], [-6, 124.6]];
const DOOR = at(-7.5, 106);
/** Whoever stands here has jumped the queue. */
const FRONT = area(-9, 101.6, -3.6, 109.2);
/** So little do they care about anything but the sale. */
const PATIENT = 0.12;

/** Those before the stage, and what they are looking at. */
const SEATS: [number, number][] = [[14.8, 137], [17.3, 137.6], [19.9, 136.9]];
const STAGE = at(17.8, 131);

/** Metres: they turn up when the player is this close, in time to be dressed at this distance, and beyond that nobody can make them out. */
const NEAR = 66;
const DRESS = 92;
const FAR = 58;

const v0 = new THREE.Vector3();

/** Who is in the town of Stillwater this time. The robots have found out what people used to do here, and do it. */
export class Townsfolk extends Company {
  private readonly queue: Warden[] = [];
  private seen = false;
  private jumped = false;
  private look = 0;

  constructor(
    private readonly yard: Yard,
    house: THREE.Box3,
    rank: number
  ) {
    super(yard, house, rank);
    this.shoppers();
    this.fans();
    this.strollers();
    this.giants();
    this.railway();
    this.canal();
    this.people();
    // One can see the north end of the town from the lift.
    this.admit((g) => g.name === undefined && g.home.y === STREET && g.home.z < 125);
  }

  /** They wait for Black Friday, and nothing else matters to them. */
  private shoppers(): void {
    const n = 3 + (this.rank >= 3 ? 1 : 0);
    TAIL.slice(0, n).forEach(([x, z], i) => {
      const kind: MachineKind = i === 3 ? 'wrecker' : 'skitter';
      this.machine(kind, area(-8, 109, -3, 126), at(x, z), undefined, undefined, (f) => {
        this.queue.push(f);
        if (!this.jumped) f.watch(DOOR, PATIENT);
      });
    });
  }

  /** They have come for the cow. */
  private fans(): void {
    for (const [x, z] of SEATS) this.fan('skitter', x, z);
    this.fan('wrecker', 17.2, 140.2);
  }

  private fan(kind: MachineKind, x: number, z: number): void {
    this.machine(kind, SQUARE, at(x, z), undefined, undefined, (f) => f.watch(STAGE, 0.3));
  }

  private many(n: number): number {
    return Math.max(1, Math.round(n * T.foeCount.v));
  }

  /** Window-shopping. */
  private strollers(): void {
    for (let i = 0; i < this.many(3); i++) this.machine('skitter', WALL_STREET, at(-12 + rnd(-3, 3), 85 + rnd(-2, 2)));
    for (let i = 0; i < this.many(2); i++) this.machine('skitter', COW_LANE, at(rnd(-50, 30), 124));
    for (let i = 0; i < this.many(2); i++) this.machine('skitter', FONDUE_LANE, at(rnd(-50, 30), 160));
    if (this.rank >= 2) this.machine('wrecker', FONDUE_LANE, at(rnd(-40, 20), 160));
    if (this.rank >= 4) this.machine('cinder', COW_LANE, at(rnd(-40, 20), 124));
    // It has a nest somewhere up in the tower.
    this.machine('shrike', TOWER, at(26, 142));
    if (this.rank >= 5) this.machine('shrike', TOWER, at(24, 154));
  }

  /** One has eaten too much fondue. The other one guards the cheese. */
  private giants(): void {
    this.machine('mauler', SQUARE, at(-10, 149), 'dozes', rnd(0, 6));
    if (this.rank >= 3) this.machine('bulwark', area(30, 164, 44, 176), at(38.6, 168.6), 'dozes', 0.6);
  }

  private railway(): void {
    // It has waited for its train since that morning.
    this.machine('wrecker', area(-56, 197.4, -10, 199.6, PLATFORM), at(-20, 198.3, PLATFORM), undefined, undefined, (f) => f.watch(at(-20, 206, PLATFORM), 0.4));
    for (let i = 0; i < this.many(3); i++) this.machine('skitter', TRACKS, at(rnd(-55, 55), 204));
  }

  private canal(): void {
    for (let i = 0; i < 2; i++) this.machine('skitter', CANAL, at(54, 112 + i * 60, BED));
    this.machine('cinder', UNDER_BRIDGE, at(54, 142, BED));
  }

  /** Lifters: some have found the roof over the courtyard, others go through the freight. */
  private people(): void {
    const up = this.stage.squad('hostile');
    this.person(up, HOF, at(22, 118.6, ROOF), undefined, { yaw: 0, habit: 'arms' });
    this.person(up, HOF, at(26, 114.5, ROOF));
    const down = this.stage.squad(Math.random() < (this.rank > 1 ? 0.25 : 0.5) ? 'neutral' : 'hostile');
    this.person(down, GOODS, at(20, 222, SHED));
    this.person(down, GOODS, at(24, 219, SHED));
    if (this.rank >= 4) this.person(down, GOODS, at(30, 224, SHED));
  }

  protected call(home: THREE.Vector3): 0 | 1 | 2 {
    const p = this.stage.player.pos;
    const way = Math.hypot(home.x - p.x, home.z - p.z);
    return way > DRESS ? 0 : way > NEAR ? 1 : 2;
  }

  /** Too far away, behind the lifter's back, or behind a house. */
  protected unseen(p: THREE.Vector3): boolean {
    const { eye, front } = this.stage.fx;
    v0.subVectors(p, eye);
    const way = v0.length();
    return way > FAR || v0.dot(front) < 0.25 * way || super.unseen(p);
  }

  public update(dt: number): void {
    super.update(dt);
    this.look -= dt;
    if (this.look > 0 || this.jumped) return;
    this.look = 0.2;
    this.mind();
  }

  /** The doors open: there is no queue any more. Returns everybody who has been standing in it. */
  public scatter(): Warden[] {
    this.jumped = true;
    return this.queue.filter((f) => f.alive);
  }

  /** The queue keeps the peace as long as everybody else does. */
  private mind(): void {
    const { player, solids, sound } = this.stage;
    const line = this.queue.filter((f) => f.waiting);
    if (!line.length) return;
    const p = player.pos;
    if (p.x > FRONT.x0 && p.x < FRONT.x1 && p.z > FRONT.z0 && p.z < FRONT.z1 && Math.abs(p.y - STREET) < 1.5 && player.alive) {
      this.jumped = true;
      this.yard.tell('NOBODY JUMPS THE QUEUE.', 'bad');
      sound.play('shift-horn', line[0].pos, 0.6, 1.6);
      for (const f of line) f.senses.know(player, p);
      return;
    }
    if (this.seen) return;
    const first = line[0].pos;
    if (first.distanceTo(p) > 17 || !solids.clear(p.x, p.y + 1.6, p.z, first.x, first.y + 0.8, first.z)) return;
    this.seen = true;
    this.yard.tell('They have been queuing for Black Friday for years. Do not jump the queue.', 'info');
  }
}
