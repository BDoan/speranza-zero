import { Errand, ERRANDS } from '../config/errands';
import { LifterProfile, template, TraderId } from '../types/game';
import { TOWNSFOLK } from '../config/lines';
import { add, gear, Gear, GEAR, owned } from './armory';
import { isCategory, spend, takeFor } from './needs';

/** So many people ask at once: more of them once the player is known in the valley. */
const OPEN = (p: LifterProfile): number => (p.level < 4 ? 3 : 4);
/** Nobody asks for the same again before so many others had their turn. */
const REST = 16;
/** After so many favors everybody puts something together for the lifter. */
export const ROUND = 5;
/** What they give is worth between these. */
const PRESENT = [2600, 6500];

const errand = (id: string): Errand | undefined => ERRANDS.find((e) => e.id === id);

/** What is asked for right now. */
export const errands = (p: LifterProfile): Errand[] => (p.hideout.asks ?? []).map(errand).filter((e): e is Errand => !!e);

/** What a thing somebody asks for is worth to them: a good deal more than in the shop, unless a present comes with it. */
export function pays(e: Errand): { tokens: number; xp: number; gift: Gear | undefined } {
  const worth = e.needs.reduce((sum, [what, n]) => sum + (isCategory(what) ? 0 : template(what).value * n), 0);
  const gift = e.gift ? gear(e.gift) : undefined;
  return { tokens: Math.round((worth * (gift ? 0.5 : 1.6)) / 50) * 50, xp: 150 + Math.round(worth / 80) * 10, gift };
}

/** People who have nothing to ask for think of something. Returns who is new. */
export function askAround(p: LifterProfile): Errand[] {
  const h = p.hideout;
  const open = errands(p);
  const fresh: Errand[] = [];
  while (open.length < OPEN(p)) {
    const free = ERRANDS.filter((e) => e.level <= p.level && !open.some((o) => o.who === e.who) && !h.asked?.includes(e.id));
    if (!free.length) {
      if (!h.asked?.length) break;
      // The oldest wish comes back first.
      h.asked = h.asked.slice(1);
      continue;
    }
    const next = free[Math.floor(Math.random() * free.length)];
    open.push(next);
    fresh.push(next);
  }
  h.asks = open.map((e) => e.id);
  return fresh;
}

function over(p: LifterProfile, id: string): void {
  const h = p.hideout;
  h.asks = h.asks?.filter((x) => x !== id);
  h.asked = [...(h.asked ?? []).filter((x) => x !== id), id].slice(-REST);
}

/** Not this one. Somebody else comes up with something after the next raid. */
export const refuse = over;

export const ready = (p: LifterProfile, e: Errand): boolean => !!takeFor(p, e.needs);

/** The player hands it over. Null when something is missing, otherwise what everybody has put together, if it was time for that. */
export function give(p: LifterProfile, e: Errand): { present: Gear | null } | null {
  if (!spend(p, 0, e.needs)) return null;
  const { tokens, xp, gift } = pays(e);
  const h = p.hideout;
  p.credits += tokens;
  p.xp += xp;
  if (gift) add(p, gift.key, e.n);
  const trader = (Object.keys(TOWNSFOLK) as TraderId[]).find((id) => TOWNSFOLK[id] === e.who);
  if (trader) h.traderRep[trader] = (h.traderRep[trader] ?? 0) + 5;
  over(p, e.id);
  h.favors = (h.favors ?? 0) + 1;
  if (h.favors % ROUND) return { present: null };
  // Something the player does not have, if there is anything left.
  const may = GEAR.filter((g) => !g.own && g.kind !== 'gun' && g.kind !== 'ammo' && g.price >= PRESENT[0] && g.price <= PRESENT[1]);
  const new_ = may.filter((g) => !owned(p, g.key));
  const from = new_.length ? new_ : may;
  const present = from[Math.floor(Math.random() * from.length)];
  add(p, present.key);
  return { present };
}

/** Saves can hold wishes that nobody has any more. */
export function askedOf(p: LifterProfile): void {
  const h = p.hideout;
  const real = (list: unknown): string[] => (Array.isArray(list) ? [...new Set(list)].filter((id): id is string => typeof id === 'string' && !!errand(id)) : []);
  const first = !Array.isArray(h.asks);
  h.asks = real(h.asks);
  h.asked = real(h.asked).slice(-REST);
  h.favors = Math.max(0, Math.floor(Number(h.favors) || 0));
  if (first) askAround(p);
}
