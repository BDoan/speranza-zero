export type WeaponPlatformId = 'carbine74' | 'vesper9' | 'ferro308' | 'kestrel12';
export type OpticId = 'iron' | 'holo' | 'scope4x';
export type MuzzleId = 'flash' | 'comp' | 'suppressor';
export type BarrelId = 'compact' | 'standard' | 'precision';
export type MagId = 'mag20' | 'mag30' | 'drum45';
export type AmmoId = 'hp_flesh' | 'fmj' | 'ap_m' | 'emp_ion';

export type RaidMode = 'pvpve' | 'ceasefire';
export type WeatherCondition = 'clear' | 'cold_snap' | 'hurricane';
export type CommsCommand = 'truce' | 'rally_boss' | 'trade_med' | 'warn_arc';
export type BodyZone = 'head' | 'thorax' | 'stomach' | 'leftArm' | 'rightArm' | 'leftLeg' | 'rightLeg';
export type LootRarity = 'common' | 'rare' | 'epic' | 'mythic';
export type LootCategory = 'arc_core' | 'weapon_part' | 'medical' | 'intel' | 'valuable';
export type TraderId = 'shani' | 'vittore' | 'dottore';

export interface WeaponBuild {
  platform: WeaponPlatformId;
  optic: OpticId;
  muzzle: MuzzleId;
  barrel: BarrelId;
  mag: MagId;
  ammo: AmmoId;
}

export interface ComputedWeaponStats {
  name: string;
  caliber: string;
  rpm: number;
  fireInterval: number;
  pellets: number;
  fleshDamage: number;
  penPower: number;
  shieldMult: number;
  arcArmorMult: number;
  spreadHip: number;
  spreadAds: number;
  recoilKick: number;
  ergonomics: number;
  magCapacity: number;
  reloadSec: number;
  noiseRadius: number;
  suppressed: boolean;
  adsZoom: number;
  velocity: number;
  tracerColor: number;
}

export interface LootItem {
  id: string;
  templateId: string;
  name: string;
  category: LootCategory;
  rarity: LootRarity;
  w: number;
  h: number;
  gx?: number;
  gy?: number;
  rotated?: boolean;
  value: number;
  description: string;
  inSecurePouch?: boolean;
}

export interface MedPouch {
  shieldCell: number;
  bandage: number;
  tourniquet: number;
  splint: number;
  medkit: number;
}

export interface BodyHealthState {
  zones: Record<BodyZone, number>;
  maxZones: Record<BodyZone, number>;
  lightBleed: boolean;
  heavyBleed: boolean;
  fractureLeg: boolean;
  fractureArm: boolean;
}

export interface ShieldState {
  current: number;
  max: number;
  tier: 1 | 2 | 3;
  timeSinceHit: number;
}

export interface RaiderLoadout {
  weapon: WeaponBuild;
  armorClass: 2 | 3 | 4 | 5;
  shieldTier: 1 | 2 | 3;
  meds: MedPouch;
  insured?: boolean;
}

export interface ContractProgress {
  id: string;
  progress: number;
  claimed: boolean;
}

export interface HideoutState {
  workbenchLevel: number;
  medStationLevel: number;
  caravanParts: number;
  caravanGoal: number;
  expeditionsCompleted: number;
  storyStage: number;
  traderRep: Record<TraderId, number>;
  contracts: ContractProgress[];
  craftsCompleted: number;
}

export interface RaiderProfileData {
  ownerId: string;
  callsign: string;
  credits: number;
  xp: number;
  level: number;
  raidsCompleted: number;
  raidsKia: number;
  arcKills: number;
  rivalEncounters: number;
  loadout: RaiderLoadout;
  stash: LootItem[];
  securePouch: LootItem[];
  hideout: HideoutState;
  updatedAt: string;
}

export interface RaidLogEntry {
  id?: string;
  ownerId: string;
  mapId: string;
  mode: RaidMode;
  outcome: 'EXTRACTED' | 'KIA';
  durationSec: number;
  lootValue: number;
  arcKills: number;
  rivalKills: number;
  trucesFormed: number;
  createdAt: string;
}

export interface RaidEventMetrics {
  arcKills: number;
  waspRotorsBroken: number;
  leaperKilled: boolean;
  bastionKilled: boolean;
  bastionTurretsBroken: number;
  rivalKills: number;
  suppressedKills: number;
  trucesFormed: number;
  cratesSearched: number;
  weather: WeatherCondition;
}

export interface RaidResultSummary {
  outcome: 'EXTRACTED' | 'KIA';
  mapId: string;
  mode: RaidMode;
  weather: WeatherCondition;
  durationSec: number;
  extractedLoot: LootItem[];
  securedLoot: LootItem[];
  lootValue: number;
  arcKills: number;
  rivalKills: number;
  trucesFormed: number;
  xpEarned: number;
  insurancePayout: number;
  metrics: RaidEventMetrics;
  causeOfDeath?: string;
  /** Credits from scrap that was carried out. */
  scrap?: number;
  /** Went down with the free kit, so nothing of value was at stake. */
  freeKit?: boolean;
}

export const ZONE_MAX_HP: Record<BodyZone, number> = {
  head: 35,
  thorax: 85,
  stomach: 70,
  leftArm: 60,
  rightArm: 60,
  leftLeg: 65,
  rightLeg: 65
};

export const LOOT_TEMPLATES: Omit<LootItem, 'id'>[] = [
  {
    templateId: 'arc_alloy_cell',
    name: 'ARC Ceramic Cell',
    category: 'arc_core',
    rarity: 'rare',
    w: 1,
    h: 1,
    value: 1450,
    description: 'Salvaged white-oxide power capacitor from orbital drones.'
  },
  {
    templateId: 'leaper_gyro_core',
    name: 'Leaper Servo Core',
    category: 'arc_core',
    rarity: 'mythic',
    w: 2,
    h: 2,
    value: 6800,
    description: 'Reinforcement-trained hydraulic balance core. Prized by Speranza engineers.'
  },
  {
    templateId: 'optic_prism',
    name: 'Valday Prism Assembly',
    category: 'weapon_part',
    rarity: 'epic',
    w: 2,
    h: 1,
    value: 3200,
    description: 'Pre-collapse tactical glass lens for precision optics.'
  },
  {
    templateId: 'suppressor_baffle',
    name: 'Titanium Baffle Stack',
    category: 'weapon_part',
    rarity: 'rare',
    w: 2,
    h: 1,
    value: 2150,
    description: 'High-heat baffle core used to forge low-signature suppressors.'
  },
  {
    templateId: 'isotope_vial',
    name: 'Speranza Med-Isotope',
    category: 'medical',
    rarity: 'epic',
    w: 1,
    h: 1,
    value: 3400,
    description: 'Compact trauma coagulant & cellular stabilizer. Ideal for Secure Pouch.'
  },
  {
    templateId: 'orbital_blackbox',
    name: 'Encrypted Telemetry Tape',
    category: 'intel',
    rarity: 'mythic',
    w: 1,
    h: 2,
    value: 5400,
    description: 'Cassette-encoded ARC drop-pod trajectory log for Terminal decryption.'
  },
  {
    templateId: 'copper_coil',
    name: 'Dam Turbine Coil',
    category: 'valuable',
    rarity: 'common',
    w: 1,
    h: 1,
    value: 650,
    description: 'Heavy wound copper salvaged from Italian hydroelectric relays.'
  },
  {
    templateId: 'ion_battery',
    name: 'High-Discharge Ion Pack',
    category: 'arc_core',
    rarity: 'rare',
    w: 1,
    h: 2,
    value: 1900,
    description: 'Powers Raider Energy Shields and EMP munitions.'
  },
  {
    templateId: 'gold_chronograph',
    name: 'Milano Chronograph',
    category: 'valuable',
    rarity: 'epic',
    w: 1,
    h: 1,
    value: 4100,
    description: 'Pre-Collapse mechanical watch tucked inside bunker lockers.'
  },
  {
    templateId: 'polymer_plates',
    name: 'Ballistic Aramid Weave',
    category: 'weapon_part',
    rarity: 'common',
    w: 2,
    h: 2,
    value: 1100,
    description: 'Layered armor insert stock for Speranza plate carriers.'
  },
  {
    templateId: 'bastion_reactor',
    name: 'Bastion Reactor Matrix',
    category: 'arc_core',
    rarity: 'mythic',
    w: 2,
    h: 2,
    value: 11500,
    description: 'Siege-grade hex-walker fusion core ripped from an ARC Bastion.'
  },
  {
    templateId: 'firefly_fuel_cell',
    name: 'Volatile Incendiary Cell',
    category: 'arc_core',
    rarity: 'epic',
    w: 1,
    h: 2,
    value: 3900,
    description: 'Pressurized thermal plasma canister salvaged from an ARC Firefly.'
  }
];

export const DEFAULT_HIDEOUT: HideoutState = {
  workbenchLevel: 1,
  medStationLevel: 1,
  caravanParts: 2,
  caravanGoal: 12,
  expeditionsCompleted: 0,
  storyStage: 1,
  traderRep: { shani: 0, vittore: 0, dottore: 0 },
  contracts: [],
  craftsCompleted: 0
};

export function createDefaultProfile(ownerId = 'local_session'): RaiderProfileData {
  return {
    ownerId,
    callsign: 'RAIDER-07',
    credits: 14500,
    xp: 0,
    level: 1,
    raidsCompleted: 0,
    raidsKia: 0,
    arcKills: 0,
    rivalEncounters: 0,
    loadout: {
      weapon: {
        platform: 'carbine74',
        optic: 'holo',
        muzzle: 'comp',
        barrel: 'standard',
        mag: 'mag30',
        ammo: 'fmj'
      },
      armorClass: 3,
      shieldTier: 2,
      meds: {
        shieldCell: 3,
        bandage: 3,
        tourniquet: 2,
        splint: 2,
        medkit: 2
      },
      insured: false
    },
    stash: [
      { ...LOOT_TEMPLATES[0], id: 'init_1', gx: 0, gy: 0, rotated: false },
      { ...LOOT_TEMPLATES[2], id: 'init_2', gx: 1, gy: 0, rotated: false },
      { ...LOOT_TEMPLATES[6], id: 'init_3', gx: 3, gy: 0, rotated: false },
      { ...LOOT_TEMPLATES[7], id: 'init_4', gx: 4, gy: 0, rotated: false }
    ],
    securePouch: [
      { ...LOOT_TEMPLATES[4], id: 'pouch_1', gx: 0, gy: 0, rotated: false, inSecurePouch: true }
    ],
    hideout: { ...DEFAULT_HIDEOUT, traderRep: { ...DEFAULT_HIDEOUT.traderRep }, contracts: [] },
    updatedAt: new Date().toISOString()
  };
}
