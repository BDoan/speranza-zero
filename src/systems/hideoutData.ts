import {
  LootCategory,
  LOOT_TEMPLATES,
  LootItem,
  RaiderProfileData,
  RaidResultSummary,
  TraderId
} from '../types/game';

export interface TraderSpec {
  id: TraderId;
  name: string;
  role: string;
  bio: string;
  favoredCategories: LootCategory[];
  payoutBonus: number; // e.g., 1.15 = +15% on favored loot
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

export interface CraftRecipe {
  id: string;
  station: 'workbench' | 'medstation';
  minLevel: number;
  title: string;
  subtitle: string;
  costCredits: number;
  requiredTemplateId?: string;
  requiredCategory?: LootCategory;
  requiredCount: number;
  outputSummary: string;
  applyEffect: (profile: RaiderProfileData) => string;
}

export const TRADERS: Record<TraderId, TraderSpec> = {
  shani: {
    id: 'shani',
    name: 'SHANI',
    role: 'Topside Recon & ARC Telemetry',
    bio: 'Tracks orbital drop patterns across coastal Italy. Pays +20% premium on ARC Cores and Encrypted Telemetry.',
    favoredCategories: ['arc_core', 'intel'],
    payoutBonus: 1.2
  },
  vittore: {
    id: 'vittore',
    name: 'VITTORE',
    role: 'Speranza Armorer & Gunsmith',
    bio: 'Maintains the bunker armory, ballistic plates, and recovery runners. Pays +20% for Weapon Parts & Valuables.',
    favoredCategories: ['weapon_part', 'valuable'],
    payoutBonus: 1.2
  },
  dottore: {
    id: 'dottore',
    name: 'DOTTORE',
    role: 'Subterranean Trauma MedTech',
    bio: 'Keeps Raiders breathing after shield collapse. Pays +25% on Medical Isotopes and rewards Topside truces.',
    favoredCategories: ['medical'],
    payoutBonus: 1.25
  }
};

export const CONTRACTS: ContractDef[] = [
  {
    id: 'shani_sky_sweep',
    trader: 'shani',
    title: 'Sky Sweep: Clip Their Wings',
    objective: 'Destroy 2 ARC Wasp rotors Topside',
    goal: 2,
    rewardCredits: 4200,
    rewardXp: 650,
    rewardRep: 15,
    metric: 'wasp_rotors'
  },
  {
    id: 'shani_apex_hunt',
    trader: 'shani',
    title: 'Apex Predator Takedown',
    objective: 'Eliminate the ARC Leaper at Dam Overlook',
    goal: 1,
    rewardCredits: 8500,
    rewardXp: 1200,
    rewardRep: 30,
    metric: 'leaper_kill'
  },
  {
    id: 'shani_siege_breaker',
    trader: 'shani',
    title: 'Siege Breaker',
    objective: 'Shoot off 2 shoulder Gatling turrets from the ARC Bastion',
    goal: 2,
    rewardCredits: 9500,
    rewardXp: 1450,
    rewardRep: 35,
    metric: 'bastion_turrets'
  },
  {
    id: 'shani_arc_cull',
    trader: 'shani',
    title: 'Rust Belt Attrition',
    objective: 'Destroy 6 ARC machines across any raids',
    goal: 6,
    rewardCredits: 5000,
    rewardXp: 800,
    rewardRep: 20,
    metric: 'arc_kills'
  },
  {
    id: 'vittore_titan_slayer',
    trader: 'vittore',
    title: 'Titan Slayer: Bastion Down',
    objective: 'Destroy the heavy ARC Bastion Hex-Walker Boss',
    goal: 1,
    rewardCredits: 14000,
    rewardXp: 2100,
    rewardRep: 45,
    metric: 'bastion_kill'
  },
  {
    id: 'vittore_silent_work',
    trader: 'vittore',
    title: 'Quiet Operator',
    objective: 'Score 4 eliminations using a Titan Suppressor',
    goal: 4,
    rewardCredits: 5200,
    rewardXp: 850,
    rewardRep: 22,
    metric: 'suppressed_kills'
  },
  {
    id: 'vittore_scav_run',
    trader: 'vittore',
    title: 'Supply Line Reclamation',
    objective: 'Search 6 Topside supply containers',
    goal: 6,
    rewardCredits: 3600,
    rewardXp: 550,
    rewardRep: 15,
    metric: 'crates_searched'
  },
  {
    id: 'vittore_bench_craft',
    trader: 'vittore',
    title: 'Forge & Improvise',
    objective: 'Complete 2 Speranza Hideout Workbench crafts',
    goal: 2,
    rewardCredits: 4400,
    rewardXp: 600,
    rewardRep: 18,
    metric: 'crafts'
  },
  {
    id: 'dottore_storm_runner',
    trader: 'dottore',
    title: 'Storm Runner',
    objective: 'Extract alive during a Cold Snap or Hurricane raid',
    goal: 1,
    rewardCredits: 7500,
    rewardXp: 1300,
    rewardRep: 30,
    metric: 'storm_extract'
  },
  {
    id: 'dottore_peacekeeper',
    trader: 'dottore',
    title: 'Signal of Peace',
    objective: 'Form 1 Truce with a hostile Rival Raider Topside',
    goal: 1,
    rewardCredits: 4800,
    rewardXp: 900,
    rewardRep: 25,
    metric: 'truces'
  },
  {
    id: 'dottore_survivor',
    trader: 'dottore',
    title: 'Home Alive',
    objective: 'Complete 2 successful Ascender Extractions',
    goal: 2,
    rewardCredits: 6000,
    rewardXp: 950,
    rewardRep: 25,
    metric: 'extractions'
  }
];

export const CRAFT_RECIPES: CraftRecipe[] = [
  {
    id: 'craft_emp_pack',
    station: 'workbench',
    minLevel: 1,
    title: 'EMP Ion Charge Kit',
    subtitle: 'Equips EMP-Ion rounds + adds +3 Shield Cells',
    costCredits: 900,
    requiredCategory: 'arc_core',
    requiredCount: 1,
    outputSummary: 'Loads EMP-Ion ammo & +3 Shield Cells',
    applyEffect: (profile) => {
      profile.loadout.weapon.ammo = 'emp_ion';
      profile.loadout.meds.shieldCell = Math.min(8, profile.loadout.meds.shieldCell + 3);
      return 'Forged EMP-Ion Charge Kit (+3 Shield Cells & EMP loaded).';
    }
  },
  {
    id: 'craft_titan_plate',
    station: 'workbench',
    minLevel: 1,
    title: 'Reforge Class 4 Ceramic Carrier',
    subtitle: 'Converts salvaged Weapon Part into Class 4 Armor',
    costCredits: 1100,
    requiredCategory: 'weapon_part',
    requiredCount: 1,
    outputSummary: 'Upgrades active rig to Class 4 Plate',
    applyEffect: (profile) => {
      profile.loadout.armorClass = Math.max(profile.loadout.armorClass, 4) as 2 | 3 | 4 | 5;
      return 'Reforged Class 4 Ceramic Ballistic Plate Carrier!';
    }
  },
  {
    id: 'craft_apex_rig',
    station: 'workbench',
    minLevel: 2,
    title: 'Apex Shield Mk.III + Class 5 Titan',
    subtitle: 'Requires Workbench Lv.2 & 1 ARC Core',
    costCredits: 2800,
    requiredCategory: 'arc_core',
    requiredCount: 1,
    outputSummary: 'Equips Class 5 Titan Plate & Shield Mk.III (125)',
    applyEffect: (profile) => {
      profile.loadout.armorClass = 5;
      profile.loadout.shieldTier = 3;
      return 'Assembled Class 5 Titan Armor + Shield Capacitor Mk.III (125 CAP)!';
    }
  },
  {
    id: 'craft_caravan_module',
    station: 'workbench',
    minLevel: 1,
    title: 'Caravan Expedition Bulkhead',
    subtitle: 'Accelerates voluntary Expedition Caravan progress (+2 Parts)',
    costCredits: 1200,
    requiredCategory: 'arc_core',
    requiredCount: 1,
    outputSummary: '+2 Expedition Caravan Parts & +450 XP',
    applyEffect: (profile) => {
      profile.hideout.caravanParts += 2;
      profile.xp += 450;
      if (profile.hideout.caravanParts >= profile.hideout.caravanGoal) {
        profile.hideout.expeditionsCompleted += 1;
        profile.hideout.caravanParts -= profile.hideout.caravanGoal;
        profile.credits += 12000;
        return 'CARAVAN EXPEDITION COMPLETE! +12,000 CR & Expedition Prestige +1!';
      }
      return 'Installed Caravan Bulkhead (+2 Caravan Parts, +450 XP).';
    }
  },
  {
    id: 'craft_trauma_bundle',
    station: 'medstation',
    minLevel: 1,
    title: 'Speranza Field Trauma Bundle',
    subtitle: 'Full Tarkov medical kit restock at discounted crafting cost',
    costCredits: 750,
    requiredCount: 0,
    outputSummary: '4 Shield Cells, 4 Bandages, 3 TQ, 3 Splints, 3 Medkits',
    applyEffect: (profile) => {
      profile.loadout.meds = {
        shieldCell: Math.max(4, profile.loadout.meds.shieldCell),
        bandage: Math.max(4, profile.loadout.meds.bandage),
        tourniquet: Math.max(3, profile.loadout.meds.tourniquet),
        splint: Math.max(3, profile.loadout.meds.splint),
        medkit: Math.max(3, profile.loadout.meds.medkit)
      };
      return 'Synthesized Full Speranza Field Trauma Bundle!';
    }
  },
  {
    id: 'craft_isotope_synth',
    station: 'medstation',
    minLevel: 2,
    title: 'Synthesize Med-Isotope Vial',
    subtitle: 'Produces high-value 1×1 Isotope for Secure Pouch or Dottore sale',
    costCredits: 1500,
    requiredCount: 0,
    outputSummary: 'Adds 1×1 Speranza Med-Isotope (3,400 CR value) to Stash',
    applyEffect: (profile) => {
      const tpl = LOOT_TEMPLATES.find((t) => t.templateId === 'isotope_vial')!;
      profile.stash.push({ ...tpl, id: `craft_iso_${Date.now()}` });
      return 'Synthesized 1×1 Speranza Med-Isotope into your Grid Stash!';
    }
  }
];

export function getTraderSellPrice(item: LootItem, traderId: TraderId, rep: number): number {
  const t = TRADERS[traderId];
  const favored = t.favoredCategories.includes(item.category) ? t.payoutBonus : 0.92;
  const repBonus = 1 + Math.min(0.25, rep / 200);
  return Math.round(item.value * favored * repBonus);
}

export function getContractState(profile: RaiderProfileData, contractId: string): { progress: number; claimed: boolean } {
  const existing = profile.hideout.contracts?.find((c) => c.id === contractId);
  return existing ? { progress: existing.progress, claimed: existing.claimed } : { progress: 0, claimed: false };
}

export function incrementContractMetric(
  profile: RaiderProfileData,
  metric: ContractDef['metric'],
  delta: number
): string[] {
  if (delta <= 0) return [];
  if (!profile.hideout.contracts) profile.hideout.contracts = [];
  const newlyCompleted: string[] = [];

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
    if (before < def.goal && entry.progress >= def.goal) {
      newlyCompleted.push(`${TRADERS[def.trader].name}: ${def.title}`);
    }
  }
  return newlyCompleted;
}

export function applyRaidSummaryToContracts(profile: RaiderProfileData, summary: RaidResultSummary): string[] {
  const done: string[] = [];
  done.push(...incrementContractMetric(profile, 'arc_kills', summary.metrics.arcKills));
  done.push(...incrementContractMetric(profile, 'wasp_rotors', summary.metrics.waspRotorsBroken));
  if (summary.metrics.leaperKilled) done.push(...incrementContractMetric(profile, 'leaper_kill', 1));
  done.push(...incrementContractMetric(profile, 'bastion_turrets', summary.metrics.bastionTurretsBroken || 0));
  if (summary.metrics.bastionKilled) done.push(...incrementContractMetric(profile, 'bastion_kill', 1));
  done.push(...incrementContractMetric(profile, 'suppressed_kills', summary.metrics.suppressedKills));
  done.push(...incrementContractMetric(profile, 'truces', summary.metrics.trucesFormed));
  done.push(...incrementContractMetric(profile, 'crates_searched', summary.metrics.cratesSearched));
  if (summary.outcome === 'EXTRACTED') {
    done.push(...incrementContractMetric(profile, 'extractions', 1));
    if (summary.weather && summary.weather !== 'clear') {
      done.push(...incrementContractMetric(profile, 'storm_extract', 1));
    }
  }
  return done;
}
