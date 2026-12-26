import * as THREE from 'three';
import { GadgetId, WeaponBuild } from '../types/game';
import { Sound } from '../audio/sound';
import type { Arsenal } from '../combat/arsenal';
import type { Gadgets } from '../combat/gadgets';
import type { Knacks } from '../combat/knacks';
import type { Oddities } from '../combat/oddities';
import { ShotSpec } from '../combat/shots';
import { Target } from '../combat/targets';
import type { Line } from '../config/lines';
import type { Worn } from '../entities/worn';
import { Effects } from '../fx/effects';
import type { EntityLight } from '../world/materials';
import { Solids } from '../world/solids';
import type { Talker } from './chatter';
import { Nav } from './nav';

export type NoiseKind = 'shot' | 'quiet' | 'steps' | 'blast' | 'lift' | 'thing';

/** Keeps a fight fair: only a few enemies may attack the player at the same moment. */
export class Tokens {
  private held = new Map<string, Map<number, number>>();
  constructor(private limit: Record<string, number>) {}

  public take(kind: string, id: number, seconds: number, now: number): boolean {
    let m = this.held.get(kind);
    if (!m) this.held.set(kind, (m = new Map()));
    for (const [k, end] of m) if (end < now) m.delete(k);
    if (m.has(id)) {
      m.set(id, now + seconds);
      return true;
    }
    if (m.size >= (this.limit[kind] ?? 2)) return false;
    m.set(id, now + seconds);
    return true;
  }

  public give(kind: string, id: number): void {
    this.held.get(kind)?.delete(id);
  }

  public drop(id: number): void {
    this.held.forEach((m) => m.delete(id));
  }
}

/** What enemies know about the raid they are in. */
export interface Arena {
  readonly solids: Solids;
  readonly nav: Nav;
  readonly fx: Effects;
  readonly sound: Sound;
  readonly scene: THREE.Object3D;
  readonly tokens: Tokens;
  readonly player: Target;
  /** What the unusual guns do: blades, canisters, lightning. */
  readonly arsenal: Arsenal;
  /** What the odd parts on guns do: horns, dragons, music. */
  readonly oddities: Oddities;
  /** What is thrown: bananas, ducks. */
  readonly gadgets: Gadgets;
  /** What only one gun in the valley can do, in the player's hands. */
  readonly knacks: Knacks;
  /** Everyone who is still standing, the player included. */
  readonly targets: Target[];
  time: number;
  /** How far anyone can see in this weather, 1 = clear. */
  sight: number;
  /** How well enemies shoot, 1 = as at the start. */
  readonly skill: number;
  noise(p: THREE.Vector3, radius: number, from: Target | null, kind: NoiseKind): void;
  shoot(s: ShotSpec): void;
  blast(p: THREE.Vector3, radius: number, damage: number, from: Target | null, push?: number, hop?: boolean, bare?: boolean): void;
  /** So many are after the player already that this one keeps its distance. */
  crowded(by: Target, grudge: number): boolean;
  /** Tells friends nearby where the enemy is. */
  alarm(from: Target, about: Target, at: THREE.Vector3, radius: number): void;
  /** Somebody has something to say. Whether they get a word in, `Chatter` decides. */
  say(who: Talker, line: Line): void;
  /** The player walks about with the gun that is this one's alone. */
  owes(name: string): boolean;
  /** Whose clothes the player wears, if not their own. */
  readonly guise: string | null;
  /** A squad falls for it, from far away or close by, or does not any more. */
  mistaken(from: 'far' | 'near' | null): void;
  /** The player has seen what somebody does when they think that nobody is looking. */
  busted(who: Talker): void;
  /** Rations the search for ways, which is the most work an enemy makes. */
  mayPath(): boolean;
  killed(who: Target, by: Target | null): void;
  salvage(p: THREE.Vector3, n: number, kind: string): void;
  /** Leaves someone's pack on the ground: some of what they carried and wore is in it, and all of `also`. */
  bagAt(p: THREE.Vector3, owner: string, gun: WeaponBuild, worn?: Worn, also?: string[], gadget?: GadgetId | null): void;
  /** Puts something into the light of the place it is at. Returns how bright it is there: 1 like open ground. */
  light(p: THREE.Vector3, out: EntityLight): number;
}
