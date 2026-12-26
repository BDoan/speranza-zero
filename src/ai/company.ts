import * as THREE from 'three';
import { MachineKind } from '../entities/robots';
import { CLEARING, type Stagehand } from './director';
import { Area } from './nav';
import { dressed, expect, Somebody, Squad } from './rival';
import { roomFor, Warden } from './wardens';

/** So many metres above and below the player somebody may turn up: the next floor is ready before the player is on the stairs. */
const FLOORS = 8.5;
/** This close to the building those inside get dressed, and this close they come in: metres. */
const DRESS = 46;
const ENTER = 26;

interface Guest {
  /** About where it lives. */
  home: THREE.Vector3;
  /** People have to be dressed first: who it is, or '' for the next lifter on the list. */
  name?: string;
  /** Where it turns up. */
  where: () => THREE.Vector3;
  enter: (at: THREE.Vector3) => void;
}

const middle = (a: Area): THREE.Vector3 => new THREE.Vector3((a.x0 + a.x1) / 2, a.y, (a.z0 + a.z1) / 2);

/**
 * Those who live in a big building this time. They turn up one after the other while the player walks
 * towards them, always out of sight.
 */
export abstract class Company {
  /** The machines among them that have turned up so far. */
  protected readonly machines: Warden[] = [];
  private due: Guest[] = [];
  private wait = 0;

  constructor(
    protected readonly stage: Stagehand,
    private readonly house: THREE.Box3,
    protected readonly rank: number
  ) {}

  /** `sleep`: it dozes, or it is switched off until there is power. `then`: what else it has in mind. */
  protected machine(kind: MachineKind, home: Area, at?: THREE.Vector3, sleep?: 'dozes' | 'off', yaw?: number, then?: (f: Warden) => void): void {
    this.due.push({
      home: at ?? middle(home),
      where: () => at ?? this.stage.nav.within(home, roomFor(kind)),
      enter: (p) => {
        const f = this.stage.addWarden(kind, p) as Warden | null;
        if (!f) return;
        f.post = home;
        if (yaw !== undefined) f.yaw = yaw;
        if (sleep) f.nap(sleep === 'off');
        then?.(f);
        this.machines.push(f);
        f.pose();
      }
    });
  }

  protected person(squad: Squad, home: Area, at: THREE.Vector3, who?: Somebody, sit?: { yaw: number; habit: 'sit_talk' | 'arms' }): void {
    this.due.push({
      home: at,
      name: who?.name ?? '',
      where: () => at,
      enter: () => {
        const r = this.stage.addRival(squad, at, who);
        r.post = home;
        if (sit) r.settle(at, sit.yaw, sit.habit);
        r.pose();
      }
    });
  }

  /** Those who live at this height are there from the start. */
  protected now(floor: number): void {
    this.admit((g) => g.home.y === floor);
  }

  /** Lets some of them in at once. */
  protected admit(which: (g: Guest) => boolean): void {
    const now = (g: Guest): boolean => which(g) && !this.tooSoon(g.home);
    const [early, late] = [this.due.filter(now), this.due.filter((g) => !now(g))];
    this.due = late;
    for (const g of early) g.enter(g.where());
  }

  /** How close the player is to somebody's home: 0 = far away, 1 = time to get dressed, 2 = time to turn up. */
  protected call(home: THREE.Vector3): 0 | 1 | 2 {
    const p = this.stage.player.pos;
    const way = this.house.distanceToPoint(p);
    return way > DRESS ? 0 : way > ENTER || Math.abs(home.y - p.y) > FLOORS ? 1 : 2;
  }

  /** Whoever lives beside the lift that the player has come with turns up later. */
  private tooSoon(home: THREE.Vector3): boolean {
    const { at, quiet } = this.stage.landing;
    return quiet && home.distanceTo(at) < CLEARING;
  }

  /** Nobody may see anybody turn up out of nothing. */
  protected unseen(at: THREE.Vector3): boolean {
    const { player, solids } = this.stage;
    const p = player.pos;
    return !solids.clear(p.x, p.y + 1.6, p.z, at.x, at.y + 1, at.z);
  }

  public update(dt: number): void {
    this.wait -= dt;
    if (this.wait > 0 || !this.due.length) return;
    this.wait = 0.25;
    const near = this.due.map((g) => ({ g, call: this.call(g.home) })).filter((x) => x.call);
    for (const { g } of near) if (g.name) expect(g.name);
    for (const { g, call } of near) {
      if (call < 2 || (g.name !== undefined && !dressed(g.name || undefined))) continue;
      if (this.tooSoon(g.home)) continue;
      const at = g.where();
      if (!this.unseen(at)) continue;
      this.due.splice(this.due.indexOf(g), 1);
      g.enter(at);
      return;
    }
  }
}
