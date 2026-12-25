import * as THREE from 'three';
import { T } from '../config/tuning';
import type { Yard } from '../world/works';
import { Company } from './company';
import { rnd } from './foe';
import { Foreman } from './foreman';
import type { Area } from './nav';

/** Height of the cellar's floor. */
const CELLAR = -6;
/** Where they belong. */
const FLOOR: Area = { x0: -35, z0: -102, x1: 35, z1: -80, y: 0 };
const BELOW: Area = { ...FLOOR, y: CELLAR };
const CORRIDOR: Area = { x0: -55.5, z0: -86.6, x1: -37.5, z1: -84.4, y: 0 };
const CANTEEN: Area = { x0: -55, z0: -97, x1: -49, z1: -88, y: 0 };
const CAMP: Area = { x0: 19.5, z0: -86.5, x1: 33, z1: -72, y: 0 };
/** The cradles in the cellar, where machines hang on the mains to load: x of each. */
const CRADLES = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => -31.5 + 9 * i);
/** Free floor between the generators and the back wall, wide enough for the largest. */
const BAYS: [number, number][] = [[-31, -99], [-5.5, -99.5], [6.5, -99.5]];
/** Heaps of scrap in the cellar. */
const HEAPS: [number, number][] = [[0.2, -92.6], [-14.2, -86.2], [23.6, -88]];

const at = (x: number, z: number, y = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
const shuffled = <X>(list: readonly X[]): X[] => [...list].sort(() => Math.random() - 0.5);

/**
 * Who is in the machine hall. Most of them hang on the mains, folded up and dark, and the longer nobody touches the
 * main switch, the better.
 */
export class NightShift extends Company {
  public readonly foreman: Foreman;

  constructor(
    private readonly yard: Yard,
    house: THREE.Box3,
    rank: number
  ) {
    super(yard, house, rank);
    this.foreman = new Foreman(yard);
    yard.add(this.foreman);
    this.camp();
    this.crew();
    this.nest();
    this.sleepers();
  }

  /** Two lifters have made themselves at home at the east gate, round a fire. */
  private camp(): void {
    const s = this.stage.squad(Math.random() < (this.rank > 1 ? 0.15 : 0.35) ? 'neutral' : 'hostile');
    this.person(s, CAMP, at(22.95, -82.6), undefined, { yaw: 0.98, habit: 'arms' });
    this.person(s, CAMP, at(26.4, -83.2));
    if (this.rank >= 4) this.person(s, CAMP, at(31, -74));
  }

  /** The crew's rooms have other tenants now. */
  private crew(): void {
    for (let i = 0; i < 2; i++) this.machine('skitter', CORRIDOR);
    if (this.rank >= 3) this.machine('wrecker', CANTEEN);
  }

  /** Down in the dark they sleep in the scrap. */
  private nest(): void {
    const n = Math.round((3 + Math.min(3, this.rank / 2)) * T.foeCount.v);
    const heaps = shuffled(HEAPS);
    for (let i = 0; i < n; i++) {
      const [x, z] = heaps[Math.floor(i / 3) % heaps.length];
      const a = (i % 3) * 2.1 + rnd(0, 0.8);
      this.machine('skitter', BELOW, at(x + Math.sin(a) * 1.6, z + Math.cos(a) * 1.6, CELLAR), 'dozes');
    }
  }

  /** Those who wait for the power to come back. */
  private sleepers(): void {
    const bays = shuffled(BAYS);
    const big = (kind: 'mauler' | 'wrecker'): void => {
      const [x, z] = bays.pop()!;
      this.machine(kind, FLOOR, at(x, z), 'off', rnd(-0.5, 0.5));
    };
    big(this.rank > 1 ? 'mauler' : 'wrecker');
    if (this.rank >= 4) big('wrecker');
    if (this.rank >= 7) big('mauler');
    const n = Math.round((3 + Math.min(4, this.rank / 2)) * T.foeCount.v);
    for (const x of shuffled(CRADLES).slice(0, n)) this.machine('skitter', BELOW, at(x, -80.3, CELLAR), 'off', Math.PI);
  }

  /** There is power: the next `n` of them get up, first those closest to the switch, and go to see who has done that. */
  public wake(n: number, by: THREE.Vector3): void {
    const off = this.machines.filter((m) => m.alive && m.off).sort((a, b) => a.pos.distanceTo(by) - b.pos.distanceTo(by));
    for (const m of off.slice(0, n)) {
      m.rouse();
      m.post = null;
      this.stage.sound.play('wake', m.pos, 0.9, m.kind === 'mauler' ? 0.6 : m.kind === 'wrecker' ? 0.8 : 1.2);
      m.senses.hear(by, 250, this.yard.player);
    }
  }
}
