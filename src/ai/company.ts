import * as THREE from 'three';
import { MachineKind } from '../entities/robots';
import type { Stagehand } from './director';
import { Area } from './nav';
import { dressed, expect, Somebody, Squad } from './rival';
import { roomFor, Warden } from './wardens';

/** So many metres above and below the player somebody may turn up: the next floor is ready before the player is on the stairs. */
const FLOORS = 8.5;
/** This close to the building those inside get dressed, and this close they come in: metres. */
const DRESS = 46;
const ENTER = 26;

interface Guest {
  floor: number;
  /** People have to be dressed first: who it is, or '' for the next lifter on the list. */
  name?: string;
  /** Where it turns up. */
  where: () => THREE.Vector3;
  enter: (at: THREE.Vector3) => void;
}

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

  /** `sleep`: it dozes, or it is switched off until there is power. */
  protected machine(kind: MachineKind, home: Area, at?: THREE.Vector3, sleep?: 'dozes' | 'off', yaw?: number): void {
    this.due.push({
      floor: home.y,
      where: () => at ?? this.stage.nav.within(home, roomFor(kind)),
      enter: (p) => {
        const f = this.stage.addWarden(kind, p) as Warden | null;
        if (!f) return;
        f.post = home;
        if (yaw !== undefined) f.yaw = yaw;
        if (sleep) f.nap(sleep === 'off');
        this.machines.push(f);
        f.pose();
      }
    });
  }

  protected person(squad: Squad, home: Area, at: THREE.Vector3, who?: Somebody, sit?: { yaw: number; habit: 'sit_talk' | 'arms' }): void {
    this.due.push({
      floor: home.y,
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

  /** Those on this floor are there from the start. */
  protected now(floor: number): void {
    for (const g of this.due.filter((d) => d.floor === floor)) g.enter(g.where());
    this.due = this.due.filter((d) => d.floor !== floor);
  }

  public update(dt: number): void {
    this.wait -= dt;
    if (this.wait > 0 || !this.due.length) return;
    this.wait = 0.25;
    const S = this.stage;
    const p = S.player.pos;
    const way = this.house.distanceToPoint(p);
    if (way > DRESS) return;
    for (const d of this.due) if (d.name) expect(d.name);
    if (way > ENTER) return;
    for (const d of this.due) {
      if (Math.abs(d.floor - p.y) > FLOORS || (d.name !== undefined && !dressed(d.name || undefined))) continue;
      const at = d.where();
      if (S.solids.clear(p.x, p.y + 1.6, p.z, at.x, at.y + 1, at.z)) continue;
      this.due.splice(this.due.indexOf(d), 1);
      d.enter(at);
      return;
    }
  }
}

