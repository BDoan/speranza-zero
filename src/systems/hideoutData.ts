import { GadgetId, LootCategory, LootItem, LifterProfile, RaidResultSummary, template, TraderId, WeaponPlatformId } from '../types/game';
import { add, gear, MED_FULL } from './armory';
import { cells } from './stashGrid';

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

/** What goes into something made at home: any thing of a category, or one certain thing. */
export type Need = LootCategory | 'servo_pair' | 'ion_battery' | 'firefly_fuel_cell' | 'leaper_gyro_core' | 'bathrobe' | 'optic_prism';

export const CATEGORY_NAME: Record<Need, string> = {
  arc_core: 'machine parts',
  weapon_part: 'gun and vest parts',
  medical: 'medicine',
  intel: 'papers and radios',
  valuable: 'valuables',
  servo_pair: template('servo_pair').name,
  ion_battery: template('ion_battery').name,
  firefly_fuel_cell: template('firefly_fuel_cell').name,
  leaper_gyro_core: template('leaper_gyro_core').name,
  bathrobe: template('bathrobe').name,
  optic_prism: template('optic_prism').name
};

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

/** Something that can be made at home. */
export interface CraftRecipe {
  id: string;
  station: 'workbench' | 'medstation';
  minLevel: number;
  title: string;
  subtitle: string;
  /** A sign, or what comes out of it: a thing of the valley by its id, or a piece of gear by its key. */
  icon: string;
  costCredits: number;
  /** Things from the stash that go into it. */
  needs: { category: Need; n: number } | null;
  make: (p: LifterProfile) => string;
}

/** An unusual gun, or something silly to throw, out of what the valley leaves lying around: cheaper than at Bram's. */
const build = (id: WeaponPlatformId | GadgetId, minLevel: number, costCredits: number, category: Need, n: number, subtitle: string, kind: 'gun' | 'gadget' = 'gun'): CraftRecipe => {
  const { key, name } = gear(`${kind}:${id}`)!;
  return {
    id: `craft_${id}`,
    station: 'workbench',
    minLevel,
    title: name,
    subtitle,
    icon: kind === 'gun' ? 'gun' : key,
    costCredits,
    needs: { category, n },
    make: (p) => {
      add(p, key);
      return kind === 'gun' ? `The ${name} is in your armory` : `${name} is in your armory`;
    }
  };
};

export const CRAFT_RECIPES: CraftRecipe[] = [
  {
    id: 'craft_emp_pack',
    station: 'workbench',
    minLevel: 1,
    title: 'Spark rounds',
    subtitle: 'Rounds that burn shields, and 2 shield cells',
    icon: 'fire',
    costCredits: 350,
    needs: { category: 'arc_core', n: 1 },
    make: (p) => {
      add(p, 'ammo:emp_ion');
      p.loadout.meds.shieldCell = Math.min(8, p.loadout.meds.shieldCell + 2);
      return 'Spark rounds are in your armory';
    }
  },
  {
    id: 'craft_titan_plate',
    station: 'workbench',
    minLevel: 1,
    title: 'Ceramic vest',
    subtitle: 'Takes a quarter of every hit',
    icon: 'armor:4',
    costCredits: 1300,
    needs: { category: 'weapon_part', n: 2 },
    make: (p) => {
      add(p, 'armor:4');
      return 'A ceramic vest is in your armory';
    }
  },
  {
    id: 'craft_apex_rig',
    station: 'workbench',
    minLevel: 2,
    title: 'Shield pack III',
    subtitle: 'Holds 125',
    icon: 'shield:3',
    costCredits: 2600,
    needs: { category: 'arc_core', n: 3 },
    make: (p) => {
      add(p, 'shield:3');
      return 'A shield pack III is in your armory';
    }
  },
  build('twiceshy', 1, 500, 'weapon_part', 2, 'Two barrels, one kick'),
  build('bellringer', 1, 2600, 'weapon_part', 3, 'A lever rifle that rings on weak spots'),
  build('sawtooth', 2, 3900, 'servo_pair', 1, 'Throws saw blades'),
  build('cloudburst', 2, 3600, 'firefly_fuel_cell', 1, 'Lobs canisters over walls'),
  build('livewire', 2, 4600, 'ion_battery', 2, 'Lightning that jumps'),
  build('millrace', 3, 3400, 'leaper_gyro_core', 1, 'Six barrels round a machine heart'),
  build('hush', 1, 1900, 'bathrobe', 1, 'A coat hanger that shoots little umbrellas'),
  build('riveter', 2, 3300, 'weapon_part', 3, 'A desk stapler with an alarm clock'),
  build('stoker', 2, 3900, 'firefly_fuel_cell', 1, 'A barbecue you can point at people'),
  build('breakwater', 3, 7200, 'optic_prism', 2, 'A lighthouse, gull included'),
  build('duck', 1, 900, 'arc_core', 1, 'A bath duck with a short fuse', 'gadget'),
  build('disco', 2, 2500, 'optic_prism', 1, 'A mirror ball that nobody can resist', 'gadget'),
  {
    id: 'craft_trauma_bundle',
    station: 'medstation',
    minLevel: 1,
    title: "Doctor's bag",
    subtitle: 'Fills your medicine up',
    icon: 'medkit',
    costCredits: 450,
    needs: { category: 'medical', n: 1 },
    make: (p) => {
      for (const k of Object.keys(MED_FULL) as (keyof typeof MED_FULL)[]) p.loadout.meds[k] = Math.max(MED_FULL[k], p.loadout.meds[k]);
      return 'Your medicine is full';
    }
  },
  {
    id: 'craft_isotope_synth',
    station: 'medstation',
    minLevel: 2,
    title: 'Isotope vial',
    subtitle: 'Small and worth 1,450',
    icon: 'isotope_vial',
    costCredits: 600,
    needs: { category: 'medical', n: 1 },
    make: (p) => {
      p.stash.push({ ...template('isotope_vial'), id: `craft_iso_${Date.now().toString(36)}` });
      return 'An isotope vial is in your stash';
    }
  }
];

/** The second cable line: what everybody in Cresta is saving parts for. */
export const LINE = { partCredits: 900, needs: 'weapon_part' as LootCategory, reward: 9000, xp: 450 };

/** Puts one part into the new line. True when that was the last one. */
export function giveLinePart(p: LifterProfile): boolean {
  p.hideout.caravanParts += 1;
  p.xp += LINE.xp;
  if (p.hideout.caravanParts < p.hideout.caravanGoal) return false;
  p.hideout.caravanParts = 0;
  p.hideout.expeditionsCompleted += 1;
  p.credits += LINE.reward;
  return true;
}

export const stationPrice = (level: number): number => level * 3200;
export const STATION_TOP = 3;

const pays = (item: LootItem, t: TraderSpec, rep: number): number => Math.round(item.value * (t.likes.includes(item.category) ? t.bonus : 0.92) * (1 + Math.min(0.25, rep / 200)));

/** Who pays the most for something, and how much. */
export function bestOffer(p: LifterProfile, item: LootItem): { trader: TraderSpec; price: number } {
  return Object.values(TRADERS)
    .map((trader) => ({ trader, price: pays(item, trader, p.hideout.traderRep[trader.id] ?? 0) }))
    .sort((a, b) => b.price - a.price)[0];
}

export const offerFor = (p: LifterProfile, items: LootItem[]): number => items.reduce((a, i) => a + bestOffer(p, i).price, 0);

/** Sells things out of the stash or the pocket. */
export function sell(p: LifterProfile, ids: string[]): number {
  let sum = 0;
  const go = (list: LootItem[]): LootItem[] =>
    list.filter((i) => {
      if (!ids.includes(i.id)) return true;
      sum += bestOffer(p, i).price;
      return false;
    });
  p.stash = go(p.stash);
  p.securePouch = go(p.securePouch);
  p.credits += sum;
  return sum;
}

/** The cheapest things in the stash that a recipe would take, or null. */
export function takeFor(p: LifterProfile, category: Need, n: number): LootItem[] | null {
  const fit = p.stash.filter((i) => i.category === category || i.templateId === category).sort((a, b) => a.value - b.value || cells([b]) - cells([a]));
  return fit.length >= n ? fit.slice(0, n) : null;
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
