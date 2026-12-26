import { worn } from '../systems/armory';
import { LifterLoadout } from '../types/game';

/** What the worn gear does for its wearer. Left alone, everything is as it is for everybody. */
export interface Perks {
  /** Share of every hit that the vest takes. */
  plate: number;
  /** What is left of every hit, of blasts, of fire, of a fall. */
  hit: number;
  blast: number;
  fire: number;
  fall: number;
  /** Frost and storm do nothing. */
  dry: boolean;
  /** Speed of a sprint, and what sprints and rolls cost. */
  sprint: number;
  effort: number;
  /** Rolls leave the ground at this many metres per second. */
  leap: number;
  /** Rounds carried, seconds of a reload. */
  spare: number;
  reload: number;
  /** Seconds that medicine takes, and what it gives. */
  treat: number;
  cure: number;
  /** Seconds without a hit until the shield fills up again, and how much of it each second. */
  recharge: number;
  charge: number;
  /** Lightning for enemies this close: metres. */
  coil: number;
  /** The shield goes off when it breaks: metres. */
  burst: number;
  /** Steps are seen through walls up to this many metres; cases that nobody has opened as well. */
  ears: number;
  finds: number;
  /** Seconds that a called lift takes: 1 = as long as ever. */
  lift: number;
  /** Machines take the wearer for one of theirs. */
  mask: boolean;
  /** Something else dies first, once. */
  bird: boolean;
  /** Places across and down: in the bag, and in the inner pocket. */
  bag: readonly [number, number];
  pocket: readonly [number, number];
}

const PLAIN: Perks = {
  plate: 0, hit: 1, blast: 1, fire: 1, fall: 1, dry: false, sprint: 1, effort: 1, leap: 0, spare: 1, reload: 1, treat: 1, cure: 1,
  recharge: 5.5, charge: 13, coil: 0, burst: 0, ears: 0, finds: 0, lift: 1, mask: false, bird: false, bag: [6, 4], pocket: [2, 2]
};
/** These multiply when several pieces touch them. Everything else is said by one piece. */
const FACTORS = new Set<string>(['hit', 'blast', 'fire', 'fall', 'sprint', 'effort', 'spare', 'reload', 'treat', 'cure', 'lift'] satisfies (keyof Perks)[]);

/** By the keys of the armory. A piece that is not in here only looks good. */
export const PERKS: Record<string, Partial<Perks>> = {
  'helmet:hard': { blast: 0.9 },
  'helmet:crag': { fall: 0.5, blast: 0.75 },
  'helmet:slag': { fire: 0, blast: 0.67 },
  'helmet:ears': { ears: 26 },
  'helmet:deep': { hit: 0.88, dry: true, sprint: 0.93 },
  'helmet:borrowed': { mask: true },
  'helmet:canary': { bird: true },
  'armor:2': { plate: 0.1 },
  'armor:3': { plate: 0.18 },
  'armor:4': { plate: 0.26 },
  'armor:5': { plate: 0.34 },
  'armor:doctor': { plate: 0.15, treat: 0.5, cure: 1.4 },
  'armor:band': { plate: 0.1, spare: 2, reload: 0.75 },
  'armor:coils': { plate: 0.12, recharge: 2.5, charge: 26, coil: 4.5 },
  'armor:blast': { plate: 0.18, burst: 6 },
  'pack:trip': { sprint: 1.08, effort: 0.6, bag: [5, 3] },
  'pack:party': { finds: 30, lift: 0.5 },
  'pack:sink': { sprint: 0.94, bag: [7, 5] },
  'pack:rainy': { pocket: [4, 2] },
  'pack:kettle': { leap: 10, fall: 0, bag: [5, 4] }
};

/** `boons`: what comes along from home. Where gear does the same, the gear counts. */
export function perksOf(l: LifterLoadout, boons: Partial<Perks>[] = []): Perks {
  const out = { ...PLAIN } as Record<string, unknown>;
  for (const some of [...boons, ...Object.values(worn(l)).map((key) => PERKS[key] ?? {})])
    for (const [k, v] of Object.entries(some)) out[k] = FACTORS.has(k) ? (out[k] as number) * (v as number) : v;
  return out as unknown as Perks;
}
