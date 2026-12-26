import { LifterProfile, LootCategory, LootItem, template } from '../types/game';
import { cells } from './stashGrid';

/** What goes into something that is built, made or cooked: things by their id, or anything of a category, and how many of it. */
export type Needs = readonly (readonly [what: string, n: number])[];

const CATEGORIES: Record<LootCategory, string> = {
  arc_core: 'machine parts',
  weapon_part: 'gun and vest parts',
  medical: 'medicine',
  intel: 'papers and radios',
  valuable: 'valuables'
};

export const isCategory = (what: string): what is LootCategory => what in CATEGORIES;
export const needName = (what: string): string => (isCategory(what) ? CATEGORIES[what] : template(what).name);

export const fits = (what: string, i: LootItem): boolean => i.templateId === what || i.category === what;
/** What is on the shelves and in the inner pocket. */
export const atHome = (p: LifterProfile): LootItem[] => [...p.stash, ...p.securePouch];

export const have = (p: LifterProfile, what: string): number => atHome(p).filter((i) => fits(what, i)).length;

/** Which things would go into it. What is asked for by name goes first, then the cheapest of each category. Whatever is missing is left out. */
export function choose(from: LootItem[], needs: Needs): { items: LootItem[]; enough: boolean } {
  const items: LootItem[] = [];
  let enough = true;
  for (const [what, n] of [...needs].sort((a, b) => Number(isCategory(a[0])) - Number(isCategory(b[0])))) {
    const fit = from.filter((i) => fits(what, i) && !items.includes(i)).sort((a, b) => a.value - b.value || cells([b]) - cells([a]));
    if (fit.length < n) enough = false;
    items.push(...fit.slice(0, n));
  }
  return { items, enough };
}

/** The things that a list of needs would take, or null when something is missing. */
export function takeFor(p: LifterProfile, needs: Needs): LootItem[] | null {
  const { items, enough } = choose(atHome(p), needs);
  return enough ? items : null;
}

/** Takes them off the shelves and out of the pocket, and pays. False, and nothing happens, when something is missing. */
export function spend(p: LifterProfile, tokens: number, needs: Needs): boolean {
  const items = takeFor(p, needs);
  if (!items || p.credits < tokens) return false;
  p.credits -= tokens;
  p.stash = p.stash.filter((i) => !items.includes(i));
  p.securePouch = p.securePouch.filter((i) => !items.includes(i));
  return true;
}
