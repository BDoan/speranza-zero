import type { Recipe } from '../config/recipes';
import { LifterProfile, MedPouch, template } from '../types/game';
import { add, fillMissing } from './armory';
import { incrementContractMetric } from './hideoutData';
import { spend } from './needs';
import { normalizeGridItems, STASH_COLS } from './stashGrid';
import { levelOf, stashRows } from './works';

/** So many of a medicine go into the pouch. */
const MOST = 8;

/** How far whatever the recipe is made with has been built. */
export const levelFor = (p: LifterProfile, r: Recipe): number => levelOf(p, r.shelf === 'sick' ? 'med' : 'bench');

/** There is no room for what would come out of it. */
export function useless(p: LifterProfile, r: Recipe): boolean {
  const [kind, id] = r.id.split(':');
  return kind === 'med' && p.loadout.meds[id as keyof MedPouch] >= MOST;
}

/** Makes it. Says what has become of it, or null when something is missing. */
export function make(p: LifterProfile, r: Recipe): string | null {
  if (levelFor(p, r) < r.level || useless(p, r)) return null;
  if (r.id === 'bag' && !fillMissing({ ...p, loadout: { ...p.loadout, meds: { ...p.loadout.meds } } })) return null;
  if (!spend(p, r.tokens, r.needs)) return null;
  p.hideout.craftsCompleted++;
  incrementContractMetric(p, 'crafts', 1);
  const [kind, id] = r.id.split(':');
  if (r.id === 'bag') {
    fillMissing(p);
    return 'Your medicine is full';
  }
  if (kind === 'med') {
    const m = p.loadout.meds;
    m[id as keyof MedPouch] = Math.min(MOST, m[id as keyof MedPouch] + r.n);
    return `${r.name[0]}${r.name.slice(1).toLowerCase()} are in your pouch`;
  }
  if (kind === 'thing') {
    p.stash = normalizeGridItems([...p.stash, { ...template(id), id: `made_${Date.now().toString(36)}` }], STASH_COLS, stashRows(p));
    return `${template(id).name} is in your stash`;
  }
  add(p, r.id, r.n);
  return `${r.name} is in your armory`;
}
