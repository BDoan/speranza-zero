/**
 * The shapes of everything that is saved or handed around. Several ids and field names come from the first
 * version of the game and stay as they are, so that old saves still load; the player never sees them. The names
 * on the screen are in `config/names.ts`, `systems/armory.ts` and in the item list below.
 */
import type { Pet } from '../config/dogs';
import type { Part } from '../world/base';

export type WeaponPlatformId =
  | 'carbine74'
  | 'vesper9'
  | 'ferro308'
  | 'kestrel12'
  | 'twiceshy'
  | 'bellringer'
  | 'sawtooth'
  | 'cloudburst'
  | 'livewire'
  | 'millrace'
  | 'hush'
  | 'riveter'
  | 'stoker'
  | 'breakwater'
  | PlainGun
  | SideGun;
/** Nothing about them is special, and they cost accordingly. */
export type PlainGun = 'clerk9' | 'biscuit45' | 'farmhand30' | 'gatecrash12' | 'postman5' | 'porter60';
/** Small enough for the hip, and good for nothing else. The first one is free and never runs dry. */
export type SideGun = 'peashooter' | 'lastword' | 'partypopper' | 'cryforhelp';
/** The last ones in each line are the odd parts: they do something no other part does (`combat/oddities.ts`). */
export type OpticId = 'iron' | 'holo' | 'scope4x' | OddOptic;
export type MuzzleId = 'flash' | 'comp' | 'suppressor' | OddMuzzle;
export type BarrelId = 'compact' | 'standard' | 'precision' | OddBarrel;
export type MagId = 'mag20' | 'mag30' | 'drum45' | OddMag;
export type OddOptic = 'weathercock' | 'seats' | 'orb';
export type OddMuzzle = 'loud' | 'breath' | 'cosy';
export type OddBarrel = 'trombone' | 'corkscrew' | 'candles';
export type OddMag = 'bowl' | 'pig' | 'jack' | 'lunch';
export type OddId = OddOptic | OddMuzzle | OddBarrel | OddMag;
/** The last four do something besides hurting (`combat/loads.ts`). */
export type AmmoId = 'hp_flesh' | 'fmj' | 'ap_m' | 'emp_ion' | 'hot' | 'rubber' | 'honey' | 'popcorn';
export type HelmetId = 'none' | 'hard' | 'crag' | 'slag' | 'ears' | 'deep' | 'borrowed' | 'canary';
/** Vests with a trick of their own. The plain ones go by their armor class. */
export type VestId = 'doctor' | 'band' | 'coils' | 'blast';
export type PackId = 'ruck' | 'trip' | 'party' | 'sink' | 'rainy' | 'kettle';
/** Silly things to throw. */
export type GadgetId = 'banana' | 'duck' | 'globe' | 'disco';
/** What one hits with when shooting is no use. */
export type MeleeId = 'pan' | 'bread' | 'trout' | 'plunger' | 'bell' | 'gnome';

export type RaidMode = 'pvpve' | 'ceasefire';
export type WeatherCondition = 'clear' | 'cold_snap' | 'hurricane';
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
  /** One of a kind: whose gun it is, by its id in `src/config/ownguns.ts`. */
  own?: string;
}

export interface ComputedWeaponStats {
  name: string;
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
  /** Shots carried besides the ones in the gun. Infinity: it never runs dry. */
  spare: number;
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

export interface LifterLoadout {
  weapon: WeaponBuild;
  /** Another gun for the back. Nothing, or left out: none. */
  second?: WeaponBuild | null;
  /** The small one at the hip. Left out: the pea shooter. */
  side?: WeaponBuild;
  armorClass: 2 | 3 | 4 | 5;
  shieldTier: 1 | 2 | 3;
  meds: MedPouch;
  insured?: boolean;
  /** Left out: a bare head, the vest of the armor class, the rucksack, bananas, the frying pan. */
  helmet?: HelmetId;
  vest?: VestId;
  pack?: PackId;
  gadget?: GadgetId;
  melee?: MeleeId;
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
  /** Gear at home, worn or not: "optic:holo" -> how many. Kept in here so that saves in the cloud keep their form. */
  armory?: Record<string, number>;
  /** Goes down with the free kit or with own gear. */
  kit?: 'free' | 'own';
  /** The kit that was lost last, as text, to buy it again in one go. */
  lastKit?: string;
  /** Hints that have been shown. */
  told?: string[];
  /** Names of the rivals who have been met so far, and of those who were caught at what they do when nobody is looking. */
  met?: string[];
  caught?: string[];
  /** Whose clothes the lifter wears: somebody who was caught. Own ones when there is nothing here. */
  outfit?: string;
  /** Who waits at home: `config/dogs.ts`. */
  dog?: Pet;
  scrapbook?: Scrapbook;
  /** How far the other parts of the base are built, besides the workbench and the sick bay: `config/works.ts`. */
  built?: Partial<Record<Part, number>>;
  /** What the player is saving things for, by its id: a part of the base, a recipe, a meal. */
  stars?: string[];
  /** What people in the base ask for right now, what they asked for last, and how often the player has helped: `config/errands.ts`. */
  asks?: string[];
  asked?: string[];
  favors?: number;
  /** Dinner before the next raid: `config/meals.ts`. */
  meal?: string;
  /** What is open for broken furniture, by who wrote: how many letters came, and what they add up to. */
  owed?: Record<string, [letters: number, sum: number]>;
}

/** What was ever carried home: see `systems/scrapbook.ts`. */
export interface Scrapbook {
  /** How many of each thing, by its id. */
  had: Record<string, number>;
  /** Found for the first time and not looked at in there yet. */
  fresh: string[];
  /** Pages whose prize was taken, the last one at the end. */
  paid: string[];
}

export interface LifterProfile {
  ownerId: string;
  callsign: string;
  credits: number;
  xp: number;
  level: number;
  raidsCompleted: number;
  raidsKia: number;
  arcKills: number;
  rivalEncounters: number;
  loadout: LifterLoadout;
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

/** One line of the bill for furniture. */
export interface Charge {
  /** The house it stood in: its folder in the game's files. */
  house: string;
  what: string;
  n: number;
  /** What one of them costs. */
  price: number;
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
  /** Gear that was put on during the raid and came home on somebody's head: its keys in the armory. */
  found?: string[];
  /** Guns there is only one of that the player had just taken off somebody and died with: their keys in the armory. */
  slipped?: string[];
  /** Went down with the free kit, so nothing of value was at stake. */
  freeKit?: boolean;
  /** Medicine that was not used. */
  medsLeft?: MedPouch;
  /** All furniture that went to pieces around the player, the dearest first. It costs nothing. */
  bill?: Charge[];
}

export const LOOT_TEMPLATES: Omit<LootItem, 'id'>[] = [
  { templateId: 'seed_tin', name: 'Seed Tin', category: 'valuable', rarity: 'common', w: 1, h: 1, value: 170, description: "Barley and beans. Worth more in Cresta than any coin." },
  { templateId: 'radio_valve', name: 'Radio Valves', category: 'intel', rarity: 'common', w: 1, h: 1, value: 230, description: "Two still glow. Odile keeps a radio alive with these." },
  { templateId: 'cable_clamp', name: 'Cable Clamp', category: 'weapon_part', rarity: 'common', w: 1, h: 1, value: 210, description: "Forged for the old line. The new one needs hundreds." },
  { templateId: 'copper_coil', name: 'Turbine Coil', category: 'valuable', rarity: 'common', w: 1, h: 1, value: 260, description: "Copper wound by hand for the dam, heavy as a loaf of lead." },
  { templateId: 'field_dressing', name: 'Field Dressings', category: 'medical', rarity: 'common', w: 1, h: 1, value: 190, description: "Clean, dry and still in their paper." },
  { templateId: 'lamp_oil', name: 'Lamp Oil', category: 'valuable', rarity: 'common', w: 1, h: 2, value: 320, description: "A winter of light for one house." },
  { templateId: 'polymer_plates', name: 'Aramid Weave', category: 'weapon_part', rarity: 'common', w: 2, h: 2, value: 560, description: "Layers for vests. Bram stitches them in himself." },
  { templateId: 'arc_alloy_cell', name: 'Ceramic Cell', category: 'arc_core', rarity: 'rare', w: 1, h: 1, value: 620, description: "White, warm, and it never quite stops humming." },
  { templateId: 'servo_pair', name: 'Servo Pair', category: 'arc_core', rarity: 'rare', w: 1, h: 1, value: 660, description: "Out of a leg. Twitches when you hold it near a radio." },
  { templateId: 'antibiotics', name: 'Antibiotics', category: 'medical', rarity: 'rare', w: 1, h: 1, value: 760, description: "Six months past their date. Dr. Seva will take them." },
  { templateId: 'survey_map', name: 'Survey Map', category: 'intel', rarity: 'rare', w: 2, h: 1, value: 720, description: "The valley before the water, with pencil marks in the margin." },
  { templateId: 'silver_set', name: 'Silver Cutlery', category: 'valuable', rarity: 'rare', w: 2, h: 1, value: 780, description: "Somebody packed for a wedding." },
  { templateId: 'ion_battery', name: 'Ion Pack', category: 'arc_core', rarity: 'rare', w: 1, h: 2, value: 840, description: "Runs a shield for a week or a kettle for a year." },
  { templateId: 'suppressor_baffle', name: 'Titanium Baffles', category: 'weapon_part', rarity: 'rare', w: 2, h: 1, value: 880, description: "What makes a loud gun a quiet one." },
  { templateId: 'isotope_vial', name: 'Isotope Vial', category: 'medical', rarity: 'epic', w: 1, h: 1, value: 1450, description: "Stops the worst bleeding there is. Small enough for a pocket." },
  { templateId: 'optic_prism', name: 'Optic Prism', category: 'weapon_part', rarity: 'epic', w: 2, h: 1, value: 1600, description: "Glass ground before everything stopped. No one can make it now." },
  { templateId: 'firefly_fuel_cell', name: 'Cinder Fuel Cell', category: 'arc_core', rarity: 'epic', w: 1, h: 2, value: 1700, description: "Still under pressure. Do not drop." },
  { templateId: 'gate_plans', name: 'Sluice Gate Plans', category: 'intel', rarity: 'epic', w: 1, h: 2, value: 1750, description: "Shows a door in the dam that is on no other drawing." },
  { templateId: 'warden_eye', name: 'Warden Eye', category: 'arc_core', rarity: 'epic', w: 1, h: 1, value: 1850, description: "It keeps looking at the largest thing in the room." },
  { templateId: 'gold_chronograph', name: 'Gold Chronograph', category: 'valuable', rarity: 'epic', w: 1, h: 1, value: 1950, description: "Runs eleven minutes slow. Nobody has the heart to set it." },
  { templateId: 'orbital_blackbox', name: 'Telemetry Tape', category: 'intel', rarity: 'mythic', w: 1, h: 2, value: 3600, description: "Where the machines come down, and when." },
  { templateId: 'line_drawings', name: 'First Line Drawings', category: 'intel', rarity: 'mythic', w: 2, h: 1, value: 4200, description: "How the first cable was hung. Cresta would build a second one." },
  { templateId: 'leaper_gyro_core', name: 'Mauler Heart', category: 'arc_core', rarity: 'mythic', w: 2, h: 2, value: 3800, description: "Leans into every turn, even on a table." },
  { templateId: 'bastion_reactor', name: 'Bulwark Reactor', category: 'arc_core', rarity: 'mythic', w: 2, h: 2, value: 9500, description: "Would light Cresta until your grandchildren are old." },
  // Out of the Grand Hotel.
  { templateId: 'guest_soap', name: 'Guest Soap', category: 'valuable', rarity: 'common', w: 1, h: 1, value: 150, description: "Never opened. Smells of lemon and other people's holidays." },
  { templateId: 'room_key', name: 'Key to Room 407', category: 'intel', rarity: 'common', w: 1, h: 1, value: 210, description: "The room fell off the building. The deposit still stands." },
  { templateId: 'bathrobe', name: 'Hotel Bathrobe', category: 'valuable', rarity: 'common', w: 2, h: 2, value: 580, description: "With a monogram. Not yours, but whose was it ever." },
  { templateId: 'hotel_bell', name: 'Reception Bell', category: 'valuable', rarity: 'rare', w: 1, h: 1, value: 680, description: "Ring once for service, twice for a complaint. The machines hate both." },
  { templateId: 'guest_book', name: 'Guest Book', category: 'intel', rarity: 'rare', w: 2, h: 1, value: 740, description: "Last entry: \"Lovely view! Should the dam be making that noise?\"" },
  { templateId: 'champagne', name: 'Champagne', category: 'valuable', rarity: 'rare', w: 1, h: 2, value: 860, description: "Older than the war, and in a much better mood." },
  { templateId: 'gold_bar', name: 'Gold Bar', category: 'valuable', rarity: 'epic', w: 2, h: 1, value: 2300, description: "You can't eat it, burn it or shoot it. Everybody wants it anyway." },
  { templateId: 'ledger', name: "Concierge's Ledger", category: 'intel', rarity: 'mythic', w: 1, h: 2, value: 4100, description: "Who stayed, who paid, and who left by the kitchen. Half of Cresta would like it burnt." },
  // These only lie inside the dam.
  { templateId: 'lunch_box', name: 'Lunch Box', category: 'valuable', rarity: 'common', w: 1, h: 1, value: 160, description: "The sandwich has outlived its owner. It looks better than most of us." },
  { templateId: 'safety_memo', name: 'Safety Memo', category: 'intel', rarity: 'common', w: 1, h: 1, value: 200, description: "\"Days since the last accident: 0.\" Somebody has added a second zero, to cheer us up." },
  { templateId: 'foreman_whistle', name: "Foreman's Whistle", category: 'valuable', rarity: 'rare', w: 1, h: 1, value: 700, description: "One blast: back to work. Two blasts: run. Three: too late." },
  { templateId: 'crew_photo', name: 'Employee of the Month', category: 'intel', rarity: 'rare', w: 1, h: 2, value: 760, description: "Framed. It is the same turbine, eleven years running." },
  { templateId: 'copper_bar', name: 'Copper Bar', category: 'valuable', rarity: 'rare', w: 2, h: 1, value: 840, description: "Stamped, weighed and signed for by three people who did not trust each other." },
  { templateId: 'last_bulb', name: 'The Last Bulb', category: 'valuable', rarity: 'mythic', w: 1, h: 1, value: 4400, description: "Has burned since the day the dam was opened. Nobody ever found out what it is plugged into." },
  // Out of the town of Stillwater, below the station.
  { templateId: 'popcorn', name: 'Popcorn', category: 'valuable', rarity: 'common', w: 1, h: 1, value: 140, description: "From the Lux. It is still warm, and that is the worst thing about it." },
  { templateId: 'odd_shoe', name: 'Left Shoe', category: 'valuable', rarity: 'common', w: 1, h: 1, value: 180, description: "The shop only had left ones. The right ones have walked out." },
  { templateId: 'mannequin_hand', name: "Mannequin's Hand", category: 'valuable', rarity: 'common', w: 1, h: 2, value: 340, description: "Second in line since that Friday. It will not let go of the ticket." },
  { templateId: 'fondue_fork', name: 'Fondue Fork', category: 'valuable', rarity: 'rare', w: 2, h: 1, value: 720, description: "Whoever loses the bread does the dishes. Somebody has held on for forty years." },
  { templateId: 'police_badge', name: 'Police Badge', category: 'intel', rarity: 'rare', w: 1, h: 1, value: 740, description: "The police of Stillwater lost it. They never solved the case." },
  { templateId: 'perfume', name: 'Eau de Stillwater', category: 'valuable', rarity: 'rare', w: 1, h: 1, value: 790, description: "Notes of lake, diesel and regret." },
  { templateId: 'film_reel', name: 'The Last Reel', category: 'intel', rarity: 'epic', w: 1, h: 1, value: 1650, description: "The end of \"Hearts of Tin\". Everybody who knows it is sworn to silence, or tin." },
  { templateId: 'tin_robot', name: 'Tin Robot', category: 'valuable', rarity: 'epic', w: 1, h: 2, value: 1750, description: "Wind it up and it walks. It also walks when nobody has wound it up." },
  { templateId: 'cuckoo_clock', name: 'Cuckoo Clock', category: 'valuable', rarity: 'epic', w: 1, h: 2, value: 1800, description: "The cuckoo has moved out. Cozy, one room, loud every hour." },
  { templateId: 'cow_bell', name: "Soloist's Bell", category: 'valuable', rarity: 'epic', w: 1, h: 2, value: 1900, description: "She played the last festival. Her solo ended when the power did." },
  { templateId: 'station_watch', name: 'Railway Watch', category: 'valuable', rarity: 'epic', w: 1, h: 1, value: 2000, description: "Always on time. That is easy if you never move." },
  { templateId: 'festival_cheese', name: 'Festival Cheese', category: 'valuable', rarity: 'epic', w: 1, h: 1, value: 2100, description: "Forty years old. It counts as a weapon in three valleys." },
  { templateId: 'train_ticket', name: 'Night Train Ticket', category: 'intel', rarity: 'mythic', w: 2, h: 1, value: 3900, description: "One way. The conductor punched it right where it said where to." },
  { templateId: 'microwave', name: 'The Microwave', category: 'valuable', rarity: 'mythic', w: 2, h: 2, value: 4600, description: "The last one there is. A line of robots and one grandmother want it." },
  { templateId: 'rolling_trophy', name: 'Cheese Rolling Cup', category: 'valuable', rarity: 'mythic', w: 2, h: 2, value: 5200, description: "For whoever is down the hill before the cheese. A goat won it, twice." }
];

export const template = (id: string): Omit<LootItem, 'id'> => LOOT_TEMPLATES.find((t) => t.templateId === id) ?? LOOT_TEMPLATES[0];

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

export function createDefaultProfile(ownerId = 'local_session'): LifterProfile {
  return {
    ownerId,
    callsign: 'LIFTER-07',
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
      { ...template('arc_alloy_cell'), id: 'init_1', gx: 0, gy: 0, rotated: false },
      { ...template('optic_prism'), id: 'init_2', gx: 1, gy: 0, rotated: false },
      { ...template('copper_coil'), id: 'init_3', gx: 3, gy: 0, rotated: false },
      { ...template('ion_battery'), id: 'init_4', gx: 4, gy: 0, rotated: false }
    ],
    securePouch: [
      { ...template('isotope_vial'), id: 'pouch_1', gx: 0, gy: 0, rotated: false, inSecurePouch: true }
    ],
    hideout: { ...DEFAULT_HIDEOUT, traderRep: { ...DEFAULT_HIDEOUT.traderRep }, contracts: [] },
    updatedAt: new Date().toISOString()
  };
}
