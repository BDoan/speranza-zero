import * as THREE from 'three';
import { T } from '../config/tuning';
import { MachineKind } from '../entities/robots';
import type { Station } from '../world/lift';
import { Arena } from './arena';
import { Foe, rnd } from './foe';
import { Rival, Somebody, Squad } from './rival';
import { apart } from './senses';
import { Tenants } from './tenants';

/** What the director may do to a raid. */
export interface Stagehand extends Arena {
  readonly foes: Foe[];
  /** Where the player has arrived. Nobody waits there. */
  readonly landing: Landing;
  addWarden(kind: MachineKind, at: THREE.Vector3): Foe | null;
  addSquad(team: 'hostile' | 'neutral', n: number, at: THREE.Vector3): Rival[];
  squad(team: 'hostile' | 'neutral'): Squad;
  addRival(squad: Squad, at: THREE.Vector3, who?: Somebody): Rival;
  notify(text: string): void;
}

/** The station of the first lift, and whether everybody still keeps away from it. */
export interface Landing {
  readonly at: THREE.Vector3;
  readonly quiet: boolean;
}

/** Nobody is this close to the station when the player arrives: metres. */
export const CLEARING = 44;
/** Places in the valley where a group fits, for those whose own is too close to the station. */
const ELSEWHERE: [number, number][] = [[4, 18], [-46, 20], [44, 10], [10, -20], [-26, 6], [26, -4], [-20, 26], [-34, -8]];

type Group = { cost: number; from: number; make: (d: Director, at: THREE.Vector3) => Foe[] };

const wardens = (...kinds: MachineKind[]) => (d: Director, at: THREE.Vector3): Foe[] => kinds.map((k) => d.warden(k, at)).filter((f): f is Foe => !!f);

/** What can turn up, how much of a fight it is, and from which rank on. */
const GROUPS: Record<string, Group> = {
  pack: { cost: 2, from: 1, make: wardens('skitter', 'skitter', 'skitter') },
  duo: { cost: 1, from: 1, make: wardens('skitter', 'skitter') },
  eye: { cost: 3, from: 1, make: wardens('shrike') },
  burner: { cost: 3, from: 1, make: wardens('cinder') },
  roller: { cost: 3, from: 1, make: wardens('wrecker', 'skitter') },
  wing: { cost: 5, from: 3, make: wardens('shrike', 'shrike') },
  rivals: { cost: 5, from: 1, make: (d, at) => d.stage.addSquad('hostile', 2, at) }
};

/** North of this lies the dam. Those who live in it turn up by themselves. */
const DAM = -72;
/** From here on up one is on the road on top of the dam. */
const ROAD = 10;
/** Where they come from up there: the last landing in the stair tower, out of sight from the road. */
const LANDING = new THREE.Vector3(-43, 21.96, -81);

const v0 = new THREE.Vector3();

/**
 * Keeps the raid interesting: places the first groups, sends new ones after quiet times, holds back
 * while the player struggles, and answers a called lift with a last fight.
 */
export class Director {
  /** Seconds since the player last fought. */
  private calm = 0;
  private hot = 0;
  private wait = 45;
  private waves: { at: number; lift: Station; n: number }[] = [];
  private tenants: Tenants;

  constructor(
    public readonly stage: Stagehand,
    house: THREE.Box3,
    private rank: number
  ) {
    this.tenants = new Tenants(stage, house, rank);
  }

  public warden(kind: MachineKind, at: THREE.Vector3): Foe | null {
    v0.set(at.x + rnd(-2.6, 2.6), at.y, at.z + rnd(-2.6, 2.6));
    return this.stage.addWarden(kind, v0);
  }

  private near(x: number, z: number, off = 5): THREE.Vector3 {
    const { at } = this.stage.landing;
    const free = (a: number, b: number): boolean => Math.hypot(a - at.x, b - at.z) > CLEARING + off;
    if (!free(x, z)) {
      const all = ELSEWHERE.filter(([a, b]) => free(a, b));
      [x, z] = all[Math.floor(Math.random() * all.length)] ?? [x, z];
    }
    return this.floor(x + rnd(-off, off), z + rnd(-off, off));
  }

  /** The nearest place with some room, at the foot of buildings. */
  private floor(x: number, z: number): THREE.Vector3 {
    return this.stage.nav.snap(new THREE.Vector3(x, this.stage.solids.height(x, z, 0), z), 1.2);
  }

  /** Who is in the valley when the lift comes down. */
  public begin(): void {
    const S = this.stage;
    const more = T.foeCount.v;
    const flip = Math.random() < 0.5 ? 1 : -1;
    // The first fight waits on the road, small and close.
    GROUPS.duo.make(this, this.near(4, 20, 3));
    GROUPS.pack.make(this, this.near(-10, 2));
    GROUPS.eye.make(this, this.near(44, 16));
    GROUPS.burner.make(this, this.near(10, -26));
    GROUPS.roller.make(this, this.near(-30, 10));
    if (this.rank >= 2 || more > 1.2) GROUPS.eye.make(this, this.near(-34, -32));
    if (more > 0.7) GROUPS.pack.make(this, this.near(-46, 25));
    // The big ones.
    // They doze until somebody comes close or shoots at them.
    const giants = [this.warden('mauler', this.near(16 * flip, -12, 6)), this.rank >= 2 ? this.warden('bulwark', this.near(0, -44, 6)) : null];
    for (const f of giants) if (f) f.senses.keen = 0.5;
    // Other lifters.
    S.addSquad('hostile', 2, this.near(32 * flip, -4));
    S.addSquad('neutral', 2, this.near(-34 * flip, 32));
    if (this.rank >= 3) GROUPS.eye.make(this, this.near(0, 34));
    if (this.rank >= 4) S.addSquad('hostile', 2, this.near(-22 * flip, -30));
    if (this.rank >= 6) this.warden('mauler', this.near(-40 * flip, 4, 6));
  }

  /** A place out of the player's sight, at about this distance from a point. */
  private hiddenPlace(near: THREE.Vector3, min: number, max: number): THREE.Vector3 | null {
    const S = this.stage;
    const p = S.player.pos;
    let spare: THREE.Vector3 | null = null;
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * 6.283;
      const d = rnd(min, max);
      const x = near.x + Math.sin(a) * d;
      const z = near.z + Math.cos(a) * d;
      const L = S.solids.limit;
      if (x < L.minX + 3 || x > L.maxX - 3 || z < DAM || z > L.maxZ - 8) continue;
      const q = this.floor(x, z);
      if (q.distanceTo(p) < 27) continue;
      if (S.solids.clear(p.x, p.y + 1.6, p.z, q.x, q.y + 1.5, q.z)) {
        spare = q;
        continue;
      }
      return q;
    }
    return spare;
  }

  public update(dt: number): void {
    const S = this.stage;
    const pl = S.player;
    if (!pl.alive) return;
    this.tenants.update(dt);
    let close = 0;
    let fighting = false;
    for (const f of S.foes) {
      if (!f.alive) continue;
      const d = apart(f.pos, pl.pos);
      if (d < 55) close++;
      if (f.mode === 'fight' && f.track?.target === pl && d < 60) fighting = true;
    }
    if (fighting) {
      this.hot += dt;
      this.calm = 0;
    } else {
      this.calm += dt;
      this.hot = Math.max(0, this.hot - dt * 2);
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      if (S.time < w.at) continue;
      this.waves.splice(i, 1);
      this.wave(w.lift, w.n);
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 6;
    const alive = S.foes.filter((f) => f.alive && !f.post).length;
    if (alive >= 17 || this.calm < 22 || close > 3) return;
    // Quiet for a while: something comes this way.
    const budget = 2 + Math.min(3, S.time / 170) + Math.min(3, (this.rank - 1) * 0.5);
    const names = Object.keys(GROUPS).filter((k) => GROUPS[k].cost <= budget && GROUPS[k].from <= this.rank);
    const g = GROUPS[names[Math.floor(Math.random() * names.length)]];
    const at = this.hiddenPlace(pl.pos, 34, 52);
    if (!at) return;
    for (const f of g.make(this, at)) f.home.copy(pl.pos).lerp(f.pos, 0.35);
    this.wait = rnd(34, 58) / Math.max(0.5, T.foeCount.v);
  }

  /** The siren has been heard by everyone. */
  public onLift(lift: Station, waves = 2): void {
    this.waves.push(...[3, 15].slice(0, waves).map((after, n) => ({ at: this.stage.time + after, lift, n })));
  }

  private wave(lift: Station, n: number): void {
    const S = this.stage;
    const near = this.hiddenPlace(lift.center, 22, 40);
    // What flies comes up over the railing.
    const at = lift.dock.y > ROAD ? LANDING : near;
    if (!at) return;
    const come = (...kinds: MachineKind[]): Foe[] => kinds.map((k) => this.warden(k, k === 'shrike' ? (near ?? at) : at)).filter((f): f is Foe => !!f);
    const extra = this.rank >= 2 || S.time > 420;
    let list: Foe[];
    if (n === 0) list = come('skitter', 'skitter', 'skitter', ...(extra ? (['shrike'] as const) : []));
    else if (Math.random() < 0.5) list = S.addSquad('hostile', 2, at);
    else list = come(Math.random() < 0.5 ? 'wrecker' : 'shrike', 'skitter');
    for (const f of list) {
      f.home.copy(lift.center);
      f.senses.hear(lift.center, 200, S.player);
    }
  }
}
