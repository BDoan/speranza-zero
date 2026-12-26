import { LootCategory, LootItem, LifterProfile, RaidResultSummary, TraderId } from '../types/game';
import { Needs, spend } from './needs';

/** People in Cresta who buy things and hand out jobs. Ids are from the first version and stay for old saves. */
export interface TraderSpec {
  id: TraderId;
  name: string;
  role: string;
  bio: string;
  likes: LootCategory[];
  /** What they pay on top for things they like: 1.2 = a fifth more. */
  bonus: number;
}

export interface ContractDef {
  id: string;
  trader: TraderId;
  title: string;
  objective: string;
  goal: number;
  rewardCredits: number;
  rewardXp: number;
  rewardRep: number;
  metric:
    | 'arc_kills'
    | 'wasp_rotors'
    | 'leaper_kill'
    | 'bastion_turrets'
    | 'bastion_kill'
    | 'storm_extract'
    | 'extractions'
    | 'suppressed_kills'
    | 'truces'
    | 'crates_searched'
    | 'crafts';
}

export const TRADERS: Record<TraderId, TraderSpec> = {
  shani: {
    id: 'shani',
    name: 'ODILE',
    role: 'Radio and maps',
    bio: 'Listens to the machines at night and marks where they walk. Pays a fifth more for machine parts, papers and radios.',
    likes: ['arc_core', 'intel'],
    bonus: 1.2
  },
  vittore: {
    id: 'vittore',
    name: 'BRAM',
    role: 'Guns and vests',
    bio: 'Has kept every gun in Cresta alive for thirty years. Pays a fifth more for gun parts and valuables.',
    likes: ['weapon_part', 'valuable'],
    bonus: 1.2
  },
  dottore: {
    id: 'dottore',
    name: 'DR. SEVA',
    role: 'Doctor',
    bio: 'Would rather see lifters talk than bleed. Pays a quarter more for medicine.',
    likes: ['medical'],
    bonus: 1.25
  }
};

const job = (id: string, trader: TraderId, title: string, objective: string, goal: number, metric: ContractDef['metric'], rewardCredits: number, rewardXp: number, rewardRep: number): ContractDef => ({ id, trader, title, objective, goal, metric, rewardCredits, rewardXp, rewardRep });

export const CONTRACTS: ContractDef[] = [
  job('shani_sky_sweep', 'shani', 'Clipped wings', 'Shoot 2 rotors off Shrikes', 2, 'wasp_rotors', 1600, 500, 15),
  job('shani_arc_cull', 'shani', 'Fewer of them', 'Destroy 6 Wardens', 6, 'arc_kills', 1800, 600, 20),
  job('shani_apex_hunt', 'shani', 'The thing by the dam', 'Destroy a Mauler', 1, 'leaper_kill', 4200, 1100, 30),
  job('shani_siege_breaker', 'shani', 'Pull its teeth', 'Shoot 2 gun pods off a Bulwark', 2, 'bastion_turrets', 4600, 1300, 35),
  job('vittore_scav_run', 'vittore', 'Open everything', 'Search 6 cases', 6, 'crates_searched', 1300, 450, 15),
  job('vittore_silent_work', 'vittore', 'Quiet hands', 'Win 4 fights with a suppressed gun', 4, 'suppressed_kills', 2400, 750, 22),
  job('vittore_bench_craft', 'vittore', 'Learn the bench', 'Make 2 things at the workbench', 2, 'crafts', 1500, 500, 18),
  job('vittore_titan_slayer', 'vittore', 'Bring down the Bulwark', 'Destroy a Bulwark', 1, 'bastion_kill', 7500, 2000, 45),
  job('dottore_survivor', 'dottore', 'Twice home', 'Come home alive 2 times', 2, 'extractions', 1800, 700, 25),
  job('dottore_peacekeeper', 'dottore', 'Put it down', 'Make a truce with another lifter', 1, 'truces', 1700, 700, 25),
  job('dottore_storm_runner', 'dottore', 'Bad weather', 'Come home alive in frost or storm', 1, 'storm_extract', 2600, 900, 30)
];

/** The second cable line: what everybody in Cresta is saving parts for. */
export const LINE = { partCredits: 900, needs: [['weapon_part', 1]] as Needs, reward: 9000, xp: 450 };

/** Puts one part into the new line. True when that was the last one, null when there is none. */
export function giveLinePart(p: LifterProfile): boolean | null {
  if (!spend(p, LINE.partCredits, LINE.needs)) return null;
  p.hideout.caravanParts += 1;
  p.xp += LINE.xp;
  if (p.hideout.caravanParts < p.hideout.caravanGoal) return false;
  p.hideout.caravanParts = 0;
  p.hideout.expeditionsCompleted += 1;
  p.credits += LINE.reward;
  return true;
}

const pays = (item: LootItem, t: TraderSpec, rep: number): number => Math.round(item.value * (t.likes.includes(item.category) ? t.bonus : 0.92) * (1 + Math.min(0.25, rep / 200)));

/** Who pays the most for something, and how much. */
export function bestOffer(p: LifterProfile, item: LootItem): { trader: TraderSpec; price: number } {
  return Object.values(TRADERS)
    .map((trader) => ({ trader, price: pays(item, trader, p.hideout.traderRep[trader.id] ?? 0) }))
    .sort((a, b) => b.price - a.price)[0];
}

export const offerFor = (p: LifterProfile, items: LootItem[]): number => items.reduce((a, i) => a + bestOffer(p, i).price, 0);

/** Sells things out of the stash or the pocket. `share`: how much of the price there is for them. */
export function sell(p: LifterProfile, ids: string[], share = 1): number {
  let sum = 0;
  const go = (list: LootItem[]): LootItem[] =>
    list.filter((i) => {
      if (!ids.includes(i.id)) return true;
      sum += Math.round(bestOffer(p, i).price * share);
      return false;
    });
  p.stash = go(p.stash);
  p.securePouch = go(p.securePouch);
  p.credits += sum;
  return sum;
}

export function getContractState(profile: LifterProfile, contractId: string): { progress: number; claimed: boolean } {
  const existing = profile.hideout.contracts?.find((c) => c.id === contractId);
  return existing ? { progress: existing.progress, claimed: existing.claimed } : { progress: 0, claimed: false };
}

export function claim(p: LifterProfile, def: ContractDef): boolean {
  const c = p.hideout.contracts.find((x) => x.id === def.id);
  if (!c || c.claimed || c.progress < def.goal) return false;
  c.claimed = true;
  p.credits += def.rewardCredits;
  p.xp += def.rewardXp;
  p.hideout.traderRep[def.trader] = (p.hideout.traderRep[def.trader] ?? 0) + def.rewardRep;
  return true;
}

export function incrementContractMetric(profile: LifterProfile, metric: ContractDef['metric'], delta: number): string[] {
  if (delta <= 0) return [];
  const done: string[] = [];
  for (const def of CONTRACTS) {
    if (def.metric !== metric) continue;
    let entry = profile.hideout.contracts.find((c) => c.id === def.id);
    if (!entry) {
      entry = { id: def.id, progress: 0, claimed: false };
      profile.hideout.contracts.push(entry);
    }
    if (entry.claimed) continue;
    const before = entry.progress;
    entry.progress = Math.min(def.goal, entry.progress + delta);
    if (before < def.goal && entry.progress >= def.goal) done.push(def.title);
  }
  return done;
}

export function applyRaidSummaryToContracts(profile: LifterProfile, summary: RaidResultSummary): string[] {
  const m = summary.metrics;
  const home = summary.outcome === 'EXTRACTED';
  const up = (metric: ContractDef['metric'], n: number): string[] => incrementContractMetric(profile, metric, n);
  return [
    ...up('arc_kills', m.arcKills),
    ...up('wasp_rotors', m.waspRotorsBroken),
    ...up('leaper_kill', m.leaperKilled ? 1 : 0),
    ...up('bastion_turrets', m.bastionTurretsBroken || 0),
    ...up('bastion_kill', m.bastionKilled ? 1 : 0),
    ...up('suppressed_kills', m.suppressedKills),
    ...up('truces', m.trucesFormed),
    ...up('crates_searched', m.cratesSearched),
    ...up('extractions', home ? 1 : 0),
    ...up('storm_extract', home && summary.weather !== 'clear' ? 1 : 0)
  ];
}
