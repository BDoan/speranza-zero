import { DOG_NAME_LONG, DOGS, FIRST_DOG } from '../config/dogs';
import { LIFTERS } from '../config/names';
import { WORKS } from '../config/works';
import { createDefaultProfile, DEFAULT_HIDEOUT, LootItem, LOOT_TEMPLATES, LifterProfile, RaidResultSummary } from '../types/game';
import { scrapbookOf, stick } from './scrapbook';
import { add, checkWorn, fillMissing, Gear, gear, gearKey, giveWorn, isGear, loseKit } from './armory';
import { applyRaidSummaryToContracts, sell } from './hideoutData';
import { Mail, owedOf, post } from './mail';
import { goal, STARS } from './stars';
import { findFreePlacement, normalizeGridItems, POUCH_COLS, POUCH_ROWS, STASH_COLS } from './stashGrid';
import type { Errand } from '../config/errands';
import { askAround, askedOf } from './errands';
import { dig, floorOf, levelOf as built, mealOf, stashRows } from './works';

const KEY = 'llo_save_v1';

/** A save on this device. `touched` says whether anything was ever done with it. */
export interface Saved {
  v: 1;
  touched: boolean;
  profile: LifterProfile;
}

const cleanItems = (items: unknown): LootItem[] =>
  (Array.isArray(items) ? (items as LootItem[]) : [])
    .filter((i) => i && typeof i.templateId === 'string' && typeof i.value === 'number')
    .map((i) => {
      // Older saves hold the old names; the worth stays what it was.
      const t = LOOT_TEMPLATES.find((x) => x.templateId === i.templateId);
      return t ? { ...i, name: t.name, description: t.description, category: t.category, rarity: t.rarity, w: t.w, h: t.h } : i;
    });

/** Fills what older saves do not have yet. */
export function repair(p: LifterProfile): LifterProfile {
  const d = createDefaultProfile(p.ownerId);
  const out: LifterProfile = {
    ...d,
    ...p,
    loadout: { ...d.loadout, ...p.loadout, weapon: { ...d.loadout.weapon, ...p.loadout?.weapon }, meds: { ...d.loadout.meds, ...p.loadout?.meds } },
    hideout: { ...DEFAULT_HIDEOUT, ...p.hideout, traderRep: { ...DEFAULT_HIDEOUT.traderRep, ...p.hideout?.traderRep }, contracts: [...(p.hideout?.contracts ?? [])] }
  };
  if (!out.callsign || out.callsign === 'RAIDER-07') out.callsign = d.callsign;
  const had = { ...out.hideout.built };
  out.hideout.built = {};
  for (const w of WORKS) if (!['bench', 'med'].includes(w.id)) out.hideout.built[w.id] = Math.max(0, Math.min(w.steps.length, Math.floor(Number(had[w.id]) || 0)));
  out.hideout.stars = [...new Set(out.hideout.stars ?? [])].filter((id) => goal(out, id)).slice(0, STARS);
  if (!mealOf(out)) delete out.hideout.meal;
  out.stash = normalizeGridItems(cleanItems(p.stash), STASH_COLS, stashRows(out));
  out.securePouch = normalizeGridItems(cleanItems(p.securePouch), POUCH_COLS, POUCH_ROWS);
  out.level = levelOf(out.xp);
  giveWorn(out);
  checkWorn(out);
  out.hideout.kit ??= 'free';
  for (const list of ['met', 'caught'] as const) out.hideout[list] = [...new Set(p.hideout?.[list] ?? [])].filter((n) => LIFTERS.includes(n));
  if (!out.hideout.caught!.includes(out.hideout.outfit ?? '')) delete out.hideout.outfit;
  const pet = p.hideout?.dog;
  out.hideout.dog = pet && Object.hasOwn(DOGS, pet.breed) ? { breed: pet.breed, name: String(pet.name).trim().slice(0, DOG_NAME_LONG) || FIRST_DOG.name } : { ...FIRST_DOG };
  scrapbookOf(out);
  owedOf(out);
  askedOf(out);
  return out;
}

export function loadLocal(): Saved | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    return s?.profile ? { v: 1, touched: !!s.touched, profile: repair(s.profile) } : null;
  } catch {
    return null;
  }
}

/** False when the browser keeps nothing (private window, storage full). */
export function storeLocal(profile: LifterProfile, touched: boolean): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify({ v: 1, touched, profile } satisfies Saved));
    return true;
  } catch {
    return false;
  }
}

export function forgetLocal(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept anyway.
  }
}

/** Experience a level begins at: 1,500 for the second, and every one after it takes 500 more. */
const beginsAt = (level: number): number => (level - 1) * 1500 + (level - 1) * (level - 2) * 250;

export function levelOf(xp: number): number {
  let l = 1;
  while (xp >= beginsAt(l + 1)) l++;
  return l;
}

/** How much of the way to the next level is done, 0..1. */
export function levelShare(xp: number): number {
  const l = levelOf(xp);
  return (xp - beginsAt(l)) / (beginsAt(l + 1) - beginsAt(l));
}

/** What a raid changed at home, for the page after it. */
export interface Homecoming {
  summary: RaidResultSummary;
  won: boolean;
  own: boolean;
  loot: LootItem[];
  gear: Gear[];
  lost: Gear[];
  /** Guns there is only one of that are with their owners again. */
  back: Gear[];
  insured: boolean;
  jobs: string[];
  /** Who has thought of something they want in the meantime. */
  asks: Errand[];
  /** Things that were never carried home before, by their id. */
  fresh: string[];
  /** Who was met or caught for the first time: there is a new picture of them. */
  people: string[];
  /** What the dog has dug up in the meantime. */
  dug: LootItem | null;
  /** What lay on the floor of the stash, and what Henk got for it. */
  swept: { n: number; tokens: number } | null;
  /** Dr. Seva has filled the medicine up. */
  refilled: boolean;
  /** What the owners of broken furniture have to say. */
  mail: Mail[];
  xpBefore: number;
  xpAfter: number;
}

/** What did not fit on the shelves is cleared away while the lifter is down there. */
function sweep(p: LifterProfile): Homecoming['swept'] {
  const lying = floorOf(p).map((i) => i.id);
  return lying.length ? { n: lying.length, tokens: sell(p, lying, 0.5) } : null;
}

export function comeHome(p: LifterProfile, s: RaidResultSummary, people: string[] = []): Homecoming {
  const won = s.outcome === 'EXTRACTED';
  const own = !s.freeKit;
  const insured = own && !!p.loadout.insured;
  const xpBefore = p.xp;
  // What was in the inner pocket before does not come home a second time.
  const old = new Set(p.securePouch.map((i) => i.id));
  const swept = sweep(p);
  const dug = dig(p);
  const { fresh, xp } = stick(p, [...(dug ? [dug] : []), ...(won ? s.extractedLoot : []), ...s.securedLoot].filter((i) => !old.has(i.id)));
  p.xp += s.xpEarned + xp;
  p.level = levelOf(p.xp);
  p.arcKills += s.arcKills;
  p.rivalEncounters += s.rivalKills + s.trucesFormed;
  const loot = s.extractedLoot.filter((i) => !isGear(i));
  const found: Gear[] = [];
  const shelve = (things: LootItem[]): void => {
    p.stash = normalizeGridItems([...p.stash, ...things.map((i) => ({ ...i, gx: undefined, gy: undefined, rotated: false }))], STASH_COLS, stashRows(p));
  };
  const keep = (i: LootItem): boolean => {
    if (!isGear(i)) return true;
    const g = gear(gearKey(i));
    if (g) {
      add(p, g.key);
      found.push(g);
    }
    return false;
  };
  let lost: Gear[] = [];
  if (won) {
    p.raidsCompleted += 1;
    p.credits += s.scrap ?? 0;
    s.extractedLoot.forEach(keep);
    for (const key of s.found ?? []) {
      const g = gear(key);
      if (!g) continue;
      add(p, key);
      found.push(g);
    }
    shelve(loot);
    if (own && s.medsLeft) p.loadout.meds = { ...s.medsLeft };
  } else {
    p.raidsKia += 1;
    if (own) lost = loseKit(p);
  }
  p.loadout.insured = false;
  // The inner pocket always comes home. Gear in it goes to the armory, and what only fitted into a
  // larger pocket (the Rainy Day has one) goes to the stash.
  p.securePouch = [];
  for (const i of s.securedLoot.filter(keep).sort((a, b) => b.value - a.value)) {
    const spot = findFreePlacement(p.securePouch, POUCH_COLS, POUCH_ROWS, i.w, i.h);
    if (spot) p.securePouch.push({ ...i, ...spot, inSecurePouch: true });
    else shelve([{ ...i, inSecurePouch: false }]);
  }
  if (dug) shelve([dug]);
  delete p.hideout.meal;
  const refilled = built(p, 'med') >= 3 && fillMissing(p);
  const back = [...lost, ...(s.slipped ?? []).map((key) => gear(key)!)].filter((g) => g?.own);
  const jobs = applyRaidSummaryToContracts(p, s);
  const asks = askAround(p);
  checkWorn(p);
  p.updatedAt = new Date().toISOString();
  return { summary: s, won, own, loot, gear: found, lost, back, insured, jobs, asks, fresh, people, dug, swept, refilled, mail: post(p, s.bill ?? [], won), xpBefore, xpAfter: p.xp };
}
