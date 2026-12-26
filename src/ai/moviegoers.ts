import * as THREE from 'three';
import { T } from '../config/tuning';
import type { MachineKind } from '../entities/robots';
import type { Reel } from '../world/reels';
import type { Yard } from '../world/works';
import { Company } from './company';
import { rnd } from './foe';
import type { Area } from './nav';
import type { Warden } from './wardens';

/** Heights: the street outside, the lobby and the front of the stalls, their back, and the walk along the front of the balcony. */
const STREET = -6;
const FLOOR = -5.9;
const HIGH = -5;
const WALK = -1.85;

const at = (x: number, z: number, y = FLOOR): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** The middle of the screen. */
const SCREEN = at(-51.9, 142, -2.2);
/** The hall from the front row to the last, and the balcony. */
const STALLS: Area = { x0: -51, z0: 131, x1: -38.8, z1: 153, y: FLOOR };
const BALCONY: Area = { x0: -43.2, z0: 131, x1: -42.2, z1: 153, y: WALK };
const LOBBY: Area = { x0: -33.8, z0: 137, x1: -30.6, z1: 147, y: FLOOR };
/** Good seats: where the rows have been cleared away, and at the front. */
const SEATS: [number, number][] = [[-45.2, 141.2], [-46.4, 143.4], [-49.9, 139.2], [-50, 144.9], [-44.3, 143.1], [-49.8, 142.2], [-46.6, 140.4]];
/** The one that needs room for two. */
const BIG: [number, number] = [-44.6, 142.1];
/** They come out of the doors and stop somewhere on the square. */
const OUTSIDE: Area = { x0: -25, z0: 131, x1: -13, z1: 153, y: STREET };
const DOORS = at(-30, 142, STREET);
/** So little do they care for anything but the film. */
const RAPT = 0.1;

/** The audience of the cinema LUX. As long as the film runs, nothing else matters. */
export class Moviegoers extends Company {
  /** Those with a ticket, and where they sit. */
  private readonly seats = new Map<Warden, THREE.Vector3>();
  private reel: Reel | null = 'love';

  constructor(
    private readonly yard: Yard,
    house: THREE.Box3,
    rank: number
  ) {
    super(yard, house, rank);
    const n = Math.min(SEATS.length, Math.max(2, Math.round((3 + Math.min(3, rank / 2)) * T.foeCount.v)));
    for (const [x, z] of SEATS.slice(0, n)) this.guest('skitter', STALLS, at(x, z));
    this.guest('wrecker', STALLS, at(...BIG));
    this.guest('skitter', BALCONY, at(-42.7, 146.5, WALK));
    // This one has come for the popcorn, and watches that.
    this.machine('skitter', LOBBY, at(-33, 142.6), undefined, undefined, (f) => f.watch(at(-34.8, 142), 0.3));
  }

  private guest(kind: MachineKind, home: Area, seat: THREE.Vector3): void {
    this.machine(kind, home, seat, undefined, undefined, (f) => {
      this.seats.set(f, seat);
      this.take(f, seat);
    });
  }

  /** What somebody who has just come in finds is what the others are doing. */
  private take(f: Warden, seat: THREE.Vector3): void {
    if (this.reel) f.watch(SCREEN, RAPT, seat);
    else f.leave();
  }

  private get all(): Warden[] {
    return [...this.seats.keys()].filter((f) => f.alive);
  }

  /** Those who sit there in peace. */
  public get rapt(): Warden[] {
    return this.all.filter((f) => f.waiting);
  }

  /** Another film. Everybody sits down again, except those who are angry. */
  public show(reel: Reel): void {
    this.reel = reel;
    for (const f of this.all) {
      f.rouse();
      this.take(f, this.seats.get(f)!);
    }
  }

  /** Who has stopped the film? */
  public stop(): void {
    this.reel = null;
    for (const f of this.all) {
      f.rouse();
      f.leave();
    }
    this.blame();
  }

  /** They turn round to the one who did it. */
  public blame(): void {
    const p = this.yard.player;
    if (p.alive) for (const f of this.all) f.senses.know(p, p.pos);
  }

  /** Out of here! They wait on the square until it is over. */
  public flee(): number {
    const those = this.rapt;
    for (const f of those) {
      const to = this.yard.nav.within(OUTSIDE, f.spec.wide);
      f.send(to, 14, 1.5);
      f.watch(DOORS, 0.4, to);
    }
    return those.length;
  }

  /** The next few fall asleep. */
  public nod(share: number): void {
    const awake = this.rapt.filter((f) => !f.dozes);
    for (const f of awake.slice(0, Math.ceil(awake.length * share))) this.yard.later(rnd(0.2, 1.8), () => this.reel === 'slides' && f.waiting && f.nap());
  }
}
