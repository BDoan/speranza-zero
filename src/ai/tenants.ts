import * as THREE from 'three';
import { T } from '../config/tuning';
import { Company } from './company';
import type { Stagehand } from './director';
import { rnd } from './foe';
import { Area } from './nav';

/** The storeys of the hotel, from the hall to the roof garden: height of the lowest, and from one to the next. */
const LOBBY = 0.45;
const STOREY = 3.4;
const [HALL, GALLERY, CAMP, BURNT, NEST, SUITES, ROOF] = [0, 1, 2, 3, 4, 5, 6].map((n) => LOBBY + STOREY * n);

/** The builders' measure: metres from the south-west corner, x towards the front door, y to the north. */
const spot = (x: number, y: number, floor: number): THREE.Vector3 => new THREE.Vector3(x - 71, floor, -(y + 11));
const area = (x0: number, y0: number, x1: number, y1: number, floor: number): Area => ({ x0: x0 - 71, z0: -(y1 + 11), x1: x1 - 71, z1: -(y0 + 11), y: floor });
const whole = (floor: number): Area => area(0.6, 0.6, 19.4, 35.4, floor);
const turned = (degrees: number): number => (degrees * Math.PI) / 180;

/** Between the pillars, under the glass roof. */
const COURT = area(6, 11, 14, 25, HALL);
/** Heaps of scrap on the third floor: they sleep round them. */
const HEAPS: [number, number][] = [[9.6, 11.4], [5.2, 32.6], [9.6, 33], [3.4, 5], [3.4, 16], [16.8, 4]];

/** He never left, and has not noticed that everybody else did. */
const CONCIERGE = 'The Concierge';
const BELLHOP = 'Bellhop';

/** Who lives in the grand hotel this time. Every floor has its own company, and the higher, the worse. */
export class Tenants extends Company {
  constructor(stage: Stagehand, house: THREE.Box3, rank: number) {
    super(stage, house, rank);
    this.hall();
    this.camp();
    this.burnt();
    this.nest();
    this.suites();
    this.roof();
  }

  /** The hall: something big sleeps beside the grand stairs, or somebody waits on the gallery, or it only seems empty. */
  private hall(): void {
    const dice = Math.random();
    if (dice < 0.4) this.machine('mauler', COURT, spot(8.6, 21.7, HALL), 'dozes');
    else if (dice < 0.65) {
      this.machine('wrecker', COURT);
      this.machine('skitter', COURT);
      this.machine('skitter', COURT);
    } else if (dice < 0.85 && this.rank > 1) {
      // Not for beginners: together with the camp upstairs it is a lot of guns.
      const s = this.stage.squad('hostile');
      for (let i = 0; i < 2; i++) this.person(s, whole(GALLERY), spot(9 + i * 2, 10.6, GALLERY));
    } else for (let i = 0; i < 4; i++) this.machine('skitter', i < 2 ? area(0, 30, 13, 36, HALL) : area(0, 0, 13, 9, HALL));
  }

  /** Lifters who have stayed: two sit over the map, one stands guard, and later one makes the rounds. */
  private camp(): void {
    const s = this.stage.squad(Math.random() < (this.rank > 1 ? 0.15 : 0.3) ? 'neutral' : 'hostile');
    const floor = whole(CAMP);
    this.person(s, floor, spot(9.55, 2.04, CAMP), undefined, { yaw: turned(200), habit: 'sit_talk' });
    this.person(s, floor, spot(10.57, 3.95, CAMP), undefined, { yaw: turned(-10), habit: 'sit_talk' });
    if (this.rank > 1) this.person(s, floor, spot(14.2, 21.6, CAMP), undefined, { yaw: turned(180), habit: 'arms' });
    if (this.rank >= 5) this.person(s, floor, spot(6, 21, CAMP));
  }

  /** Fire keeps the machines that love it. */
  private burnt(): void {
    const floor = whole(BURNT);
    this.machine('cinder', floor, spot(10, 10.6, BURNT));
    if (this.rank >= 4) this.machine('cinder', floor, spot(14, 28, BURNT));
    for (let i = 0; i < 2; i++) this.machine('skitter', floor);
  }

  /** They sleep in heaps. Tread softly. */
  private nest(): void {
    const floor = whole(NEST);
    const heaps = [...HEAPS].sort(() => Math.random() - 0.5);
    const n = Math.round((5 + Math.min(4, this.rank / 2)) * T.foeCount.v);
    for (let i = 0; i < n; i++) {
      const [x, y] = heaps[Math.floor(i / 3) % heaps.length];
      const a = (i % 3) * 2.1 + rnd(0, 0.8);
      this.machine('skitter', floor, spot(x + Math.sin(a) * 1.3, y + Math.cos(a) * 1.3, NEST), 'dozes');
    }
  }

  /** The best rooms, and those who look after them. */
  private suites(): void {
    const s = this.stage.squad('hostile');
    const floor = whole(SUITES);
    const more = this.rank - 1;
    this.person(s, floor, spot(9.4, 4.4, SUITES), {
      name: CONCIERGE,
      hp: 380 + 30 * more,
      shield: 190 + 20 * more,
      guns: ['bellringer', 'twiceshy', 'kestrel12'],
      carries: ['ledger', 'hotel_bell']
    });
    this.person(s, floor, spot(13.8, 13, SUITES), { name: BELLHOP, hp: 170, shield: 90, guns: ['hush', 'vesper9'], carries: ['room_key'] });
  }

  /** Whatever flies over the hotel can be seen from the lift. */
  private roof(): void {
    const floor = whole(ROOF);
    this.machine('shrike', floor);
    if (this.rank >= 3) this.machine('shrike', floor);
    this.now(ROOF);
  }
}
