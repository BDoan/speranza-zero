import type { Perks } from '../combat/perks';
import { MEALS, Meal } from '../config/meals';
import { WORKS } from '../config/works';
import { LifterProfile, LOOT_TEMPLATES, LootItem, LootRarity } from '../types/game';
import type { Part } from '../world/base';
import { fillMissing, fillPrice } from './armory';
import { spend } from './needs';
import { onFloor, STASH_ROWS } from './stashGrid';

/** How far a part of the base has been built. The first two are older than the others and have a place of their own in the save. */
export function levelOf(p: LifterProfile, part: Part): number {
  const h = p.hideout;
  if (part === 'bench') return h.workbenchLevel;
  if (part === 'med') return h.medStationLevel;
  return h.built?.[part] ?? 0;
}

/** Builds the next step of it. False when something is missing. */
export function build(p: LifterProfile, part: Part): boolean {
  const work = WORKS.find((w) => w.id === part)!;
  const now = levelOf(p, part);
  const step = work.steps[now - work.from];
  if (!step || !spend(p, step.tokens, step.needs)) return false;
  const h = p.hideout;
  if (part === 'bench') h.workbenchLevel++;
  else if (part === 'med') h.medStationLevel++;
  else h.built = { ...h.built, [part]: now + 1 };
  if (now + 1 - work.from >= work.steps.length) h.stars = h.stars?.filter((x) => x !== part);
  return true;
}

// ------------------------------------------------------------------ the stash

/** Rows of shelves, 8 wide. */
export const stashRows = (p: LifterProfile): number => STASH_ROWS + 2 * levelOf(p, 'stash');

/** What does not fit on the shelves any more. */
export const floorOf = (p: LifterProfile): LootItem[] => p.stash.filter((i) => onFloor(i, stashRows(p)));

// ------------------------------------------------------------------ the sick bay

/** The share of the price that filling up the medicine costs. */
const cut = (p: LifterProfile): number => [1, 0.5, 0][Math.min(2, levelOf(p, 'med') - 1)];
export const refillPrice = (p: LifterProfile): number => Math.round(fillPrice(p.loadout.meds) * cut(p));

export function refill(p: LifterProfile): boolean {
  const cost = refillPrice(p);
  if (p.credits < cost || !fillMissing(p)) return false;
  p.credits -= cost;
  return true;
}

// ------------------------------------------------------------------ the kennel

/** How often a dog with a kennel of this step digs up what. */
const DIGS: Record<LootRarity, number>[] = [
  { common: 1, rare: 0, epic: 0, mythic: 0 },
  { common: 0.25, rare: 0.62, epic: 0.13, mythic: 0 }
];

/** What the dog has dug up while nobody was looking. */
export function dig(p: LifterProfile): LootItem | null {
  const odds = DIGS[levelOf(p, 'kennel') - 1];
  if (!odds) return null;
  let r = Math.random();
  const rarity = (Object.keys(odds) as LootRarity[]).find((k) => (r -= odds[k]) <= 0) ?? 'common';
  const pool = LOOT_TEMPLATES.filter((t) => t.rarity === rarity);
  return { ...pool[Math.floor(Math.random() * pool.length)], id: `dug_${Date.now().toString(36)}` };
}

// ------------------------------------------------------------------ the kitchen and the radio

export const mealOf = (p: LifterProfile): Meal | undefined => MEALS.find((m) => m.id === p.hideout.meal);

export function cook(p: LifterProfile, m: Meal): boolean {
  if (p.hideout.meal || levelOf(p, 'kitchen') < m.level || !spend(p, m.tokens, m.needs)) return false;
  p.hideout.meal = m.id;
  return true;
}

/** What Odile does for whoever is down there, one step of her radio after the other. */
const RADIO: Partial<Perks>[] = [{ lift: 0.75 }, { finds: 14 }, { ears: 14 }];

/** What comes along from home into the next raid: dinner, and Odile at the radio. */
export const boons = (p: LifterProfile): Partial<Perks>[] => [...RADIO.slice(0, levelOf(p, 'radio')), ...(mealOf(p) ? [mealOf(p)!.perks] : [])];
