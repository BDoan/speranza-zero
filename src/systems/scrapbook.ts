import { NEIGHBORS } from '../config/neighbors';
import { BEST_TITLE, DREAMS, Leaf, LOOSE, PAGES } from '../config/scrapbook';
import { LifterProfile, LOOT_TEMPLATES, LootItem, LootRarity, Scrapbook } from '../types/game';

/** Experience for carrying a thing home for the first time. */
const LESSON: Record<LootRarity, number> = { common: 40, rare: 80, epic: 160, mythic: 320 };

const real = (id: string): boolean => LOOT_TEMPLATES.some((t) => t.templateId === id);
const placed = PAGES.flatMap((p) => p.things);
const loose = LOOT_TEMPLATES.map((t) => t.templateId).filter((id) => !placed.includes(id));

/** The pages as the game stands today: only things that exist, and none left out. The people come last. */
export const BOOK: Leaf[] = [...PAGES.map((p) => ({ ...p, things: p.things.filter(real) })), ...(loose.length ? [{ ...LOOSE, things: loose }] : []), NEIGHBORS];
/** Places on a page for things that nobody can find yet. */
export const dreams = (page: Leaf): string[] => PAGES.find((x) => x.id === page.id)?.things.filter((id) => !real(id) && id in DREAMS) ?? [];
/** How many things there are to find, and people to catch. */
export const ALL = BOOK.reduce((n, x) => n + x.things.length, 0);

/** The scrapbook of a save. In an older one it begins with what lies on the shelves. */
export function scrapbookOf(p: LifterProfile): Scrapbook {
  const h = p.hideout;
  if (!h.scrapbook) {
    h.scrapbook = { had: {}, fresh: [], paid: [] };
    for (const i of [...p.stash, ...p.securePouch]) if (real(i.templateId)) h.scrapbook.had[i.templateId] = (h.scrapbook.had[i.templateId] ?? 0) + 1;
  }
  return h.scrapbook;
}

/** Puts in what has come home. Gives back what was never there before, and what the player learned from it. */
export function stick(p: LifterProfile, things: LootItem[]): { fresh: string[]; xp: number } {
  const { had, fresh } = scrapbookOf(p);
  const first: string[] = [];
  let xp = 0;
  for (const { templateId: id } of things) {
    const t = LOOT_TEMPLATES.find((x) => x.templateId === id);
    if (!t) continue;
    if (!had[id]) {
      first.push(id);
      xp += LESSON[t.rarity];
    }
    had[id] = (had[id] ?? 0) + 1;
  }
  fresh.push(...first);
  return { fresh: first, xp };
}

/** Somebody was met or caught for the first time: there is a new picture of them. */
export function pinUp(p: LifterProfile, name: string): void {
  const { fresh } = scrapbookOf(p);
  if (NEIGHBORS.things.includes(name) && !fresh.includes(name)) fresh.push(name);
}

/** Whether the place of something, or of somebody, is filled. */
export const has = (p: LifterProfile, id: string): boolean => !!scrapbookOf(p).had[id] || !!p.hideout.caught?.includes(id);
/** How many places of a page are. */
export const found = (p: LifterProfile, page: Leaf): number => page.things.filter((id) => has(p, id)).length;
export const pageOf = (id: string): Leaf | undefined => BOOK.find((x) => x.things.includes(id));

/** Its prize waits. */
export const waits = (p: LifterProfile, page: Leaf): boolean => found(p, page) >= page.things.length && !scrapbookOf(p).paid.includes(page.id);
/** Something on it was not looked at yet. */
export const isFresh = (p: LifterProfile, page: Leaf): boolean => page.things.some((id) => scrapbookOf(p).fresh.includes(id));
/** There is something to see on it, or to take. */
export const calls = (p: LifterProfile, page: Leaf): boolean => isFresh(p, page) || waits(p, page);

/** The new things of a page, once: with that they are looked at. */
export function lookAt(p: LifterProfile, page: Leaf): string[] {
  const a = scrapbookOf(p);
  const list = page.things.filter((id) => a.fresh.includes(id));
  a.fresh = a.fresh.filter((id) => !list.includes(id));
  return list;
}

export function takePrize(p: LifterProfile, page: Leaf): boolean {
  if (!waits(p, page)) return false;
  scrapbookOf(p).paid.push(page.id);
  p.credits += page.tokens;
  return true;
}

/** What people call the lifter: after the last page that was paid. */
export function titleOf(p: LifterProfile): string | null {
  const { paid } = scrapbookOf(p);
  if (BOOK.every((x) => paid.includes(x.id))) return BEST_TITLE;
  return [...PAGES, LOOSE, NEIGHBORS].find((x) => x.id === paid[paid.length - 1])?.title ?? null;
}
