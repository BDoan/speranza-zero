import * as THREE from 'three';
import { T } from '../config/tuning';
import type { Yard } from '../world/works';
import { Company } from './company';
import { rnd } from './foe';
import type { Area } from './nav';
import type { Warden } from './wardens';

/** Heights of the three floors for customers. */
export const STREET_FLOOR = -5.9;
const HOME_FLOOR = -1;
/** The corner behind the sales floors: where husbands wait, and over it where complaints are heard. */
const HUSBANDS: Area = { x0: -39.8, z0: 111, x1: -37.2, z1: 117.6, y: STREET_FLOOR };
const COMPLAINTS: Area = { x0: -39.8, z0: 111, x1: -37.2, z1: 115, y: HOME_FLOOR };
const HOME: Area = { x0: -34, z0: 94, x1: -12, z1: 99, y: HOME_FLOOR };
const PERFUME: Area = { x0: -17, z0: 94, x1: -11, z1: 101, y: STREET_FLOOR };
/** Round the pedestal under the dome. */
const RING: Area = { x0: -23.4, z0: 103, x1: -18.2, z1: 109, y: STREET_FLOOR };
/** So little do they care about anything but the bargain: one can stand among them, as long as nobody touches it. */
const RAPT = 0.02;
/** How they come: the last of them gets up so many seconds after the first, and this much faster than otherwise they run. */
const LAST = 4.5;
const HURRY = 1.4;
/** Seconds after which somebody who is stuck on the way gives up. */
const PATIENCE = 24;
/** The largest bed is too high and too narrow between its posts to climb out of: its springs throw one out, this way and so hard. */
const OUT_OF_BED = new THREE.Vector3(1, 0, 0);
const SPRINGS = { out: 56, up: 19 };
/** Seconds until everybody has understood what has just happened. */
const DAWNS = 1.5;

/** A bed: where one lies in it, and which way the feet point. */
export type Bed = [at: THREE.Vector3, yaw: number];

/**
 * Who has moved into the department store. They sleep in the beds that are for sale, wait for husbands that are
 * never coming back, and complain. When the sale begins there is only one thing on their mind.
 */
export class Shoppers extends Company {
  /** Those who come running when the sale begins. */
  private readonly customers: Warden[] = [];
  /** What everybody wants, as long as nobody has it. */
  private bargain: THREE.Vector3 | null = null;

  constructor(
    private readonly yard: Yard,
    house: THREE.Box3,
    beds: Bed[],
    /** The largest bed. Whoever sleeps in it does not get up for sales. */
    emperor: Bed,
    rank: number
  ) {
    super(yard, house, rank);
    const many = (n: number): number => Math.max(1, Math.round(n * T.foeCount.v));
    const free = [...beds].sort(() => Math.random() - 0.5);
    for (const [at, yaw] of free.slice(0, many(3 + Math.min(4, rank / 2)))) this.customer('skitter', { x0: at.x - 1, z0: at.z - 1, x1: at.x + 1, z1: at.z + 1, y: at.y }, at, yaw);
    this.machine('mauler', { x0: emperor[0].x - 1, z0: emperor[0].z - 1, x1: emperor[0].x + 1, z1: emperor[0].z + 1, y: emperor[0].y }, emperor[0], 'dozes', emperor[1], (f) => {
      f.onWake = () => {
        f.toss(OUT_OF_BED, SPRINGS.out, SPRINGS.up);
        yard.sound.play('boing', f.pos, 1, 0.55);
      };
    });
    this.customer('skitter', COMPLAINTS);
    this.customer(rank >= 2 ? 'wrecker' : 'skitter', HUSBANDS);
    for (let i = 0; i < many(1); i++) this.customer('skitter', HOME);
    if (rank >= 3) this.customer('skitter', PERFUME);
  }

  private customer(kind: 'skitter' | 'wrecker', home: Area, bed?: THREE.Vector3, yaw?: number): void {
    this.machine(kind, home, bed, bed && 'dozes', yaw, (f) => {
      this.customers.push(f);
      if (this.bargain) this.run(f);
    });
  }

  private run(f: Warden): void {
    if (!f.alive || !this.bargain) return;
    f.rouse();
    const spot = this.yard.nav.within(RING, f.spec.wide);
    f.send(spot, PATIENCE, HURRY);
    f.watch(this.bargain, RAPT, spot);
  }

  /** It has begun! Everybody comes, and `others` who have been waiting outside. */
  public rush(bargain: THREE.Vector3, others: Warden[]): void {
    this.bargain = bargain;
    others.forEach((f) => this.run(f));
    const own = this.customers.filter((f) => f.alive);
    this.customers.push(...others);
    own.forEach((f, i) => this.yard.later(0.3 + (LAST * i) / own.length + rnd(0, 0.4), () => this.run(f)));
  }

  /** Those who are still in bed. */
  public get asleep(): Warden[] {
    return this.machines.filter((f) => f.alive && f.dozes);
  }

  /** Somebody has it. It takes them a moment to understand that it is not them. */
  public robbed(): number {
    this.bargain = null;
    const p = this.yard.player;
    const those = this.customers.filter((f) => f.alive);
    for (const f of those)
      this.yard.later(DAWNS + rnd(0, 0.8), () => {
        if (!f.alive) return;
        f.leave();
        f.post = null;
        if (p.alive) f.senses.know(p, p.pos);
      });
    return those.length;
  }
}
