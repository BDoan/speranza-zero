import { LifterLoadout } from '../types/game';

/**
 * Gear that is worn over the clothes: helmets, vests, backpacks. Every item is made of named pieces
 * of the gear file, modelled once on the lifter's body (`tools/art/gear.py`); `people.ts` puts them on.
 * What an item does in a raid is in `combat/perks.ts`, what it costs in `systems/armory.ts`.
 */
export type WornSlot = 'helmet' | 'vest' | 'pack';

/** What an item hides of the person beneath it. */
export type Cover = 'hair' | 'hat' | 'hood' | 'goggles' | 'mask' | 'scarf' | 'face';

export interface WornItem {
  slot: WornSlot;
  /** Pieces of the gear file; the item's own id when left out. */
  nodes?: string[];
  covers?: Cover[];
}

export const WORN = {
  hard: { slot: 'helmet', covers: ['hair', 'hat', 'hood'] },
  crag: { slot: 'helmet', covers: ['hair', 'hat', 'hood'] },
  slag: { slot: 'helmet', covers: ['hair', 'hat', 'hood', 'goggles', 'mask', 'face'] },
  ears: { slot: 'helmet', covers: ['hair', 'hat', 'hood'] },
  deep: { slot: 'helmet', covers: ['hair', 'hat', 'hood', 'goggles', 'mask', 'scarf', 'face'] },
  borrowed: { slot: 'helmet', covers: ['hair', 'hat', 'hood', 'goggles'] },
  canary: { slot: 'helmet', nodes: ['canary', 'canary_bird'], covers: ['hair', 'hat', 'hood'] },
  /** The Canary once its bird has flown. */
  cage: { slot: 'helmet', nodes: ['canary'], covers: ['hair', 'hat', 'hood'] },
  padded: { slot: 'vest', nodes: ['belt', 'padded'] },
  plates: { slot: 'vest', nodes: ['belt', 'plates', 'sign', 'pads', 'cap'] },
  ceramic: { slot: 'vest', nodes: ['belt', 'ceramic', 'pads'] },
  plated: { slot: 'vest', nodes: ['belt', 'plated', 'pads'], covers: ['scarf'] },
  doctor: { slot: 'vest', nodes: ['belt', 'doctor'] },
  band: { slot: 'vest', nodes: ['belt', 'band'] },
  coils: { slot: 'vest', nodes: ['belt', 'coils'] },
  blast: { slot: 'vest', nodes: ['belt', 'blast'] },
  ruck: { slot: 'pack', nodes: ['pack', 'straps'] },
  trip: { slot: 'pack', nodes: ['trip', 'straps'] },
  sink: { slot: 'pack', nodes: ['sink', 'straps'] },
  rainy: { slot: 'pack', nodes: ['rainy', 'straps'] },
  kettle: { slot: 'pack', nodes: ['kettle', 'straps'] },
  party: { slot: 'pack', nodes: ['party', 'straps'] }
} satisfies Record<string, WornItem>;
export type WornId = keyof typeof WORN;
const item = (id: string): WornItem | undefined => (WORN as Record<string, WornItem>)[id];

/** Pieces that bend with the body: vests, and what holds a backpack. Helmets, packs and a road sign keep their form. */
const SOFT = new Set(['straps', ...Object.values(WORN).filter((it) => it.slot === 'vest').flatMap((it) => it.nodes)]);
export const bends = (piece: string): boolean => piece !== 'sign' && SOFT.has(piece);

/** The item in each slot, by its id in `WORN`. An empty slot is left out. */
export type Worn = Partial<Record<WornSlot, WornId>>;

/** The plain vests, by armor class. */
export const PLAIN = { 2: 'padded', 3: 'plates', 4: 'ceramic', 5: 'plated' } as const;

/** What somebody with this armor class wears who has not chosen it. */
export function wornFor(armorClass: number): Worn {
  const vest = PLAIN[Math.max(2, Math.min(5, armorClass)) as keyof typeof PLAIN];
  return armorClass >= 4 ? { helmet: armorClass >= 5 ? 'slag' : 'crag', vest, pack: 'ruck' } : { vest, pack: 'ruck' };
}

/** What this kit looks like on somebody. */
export function wornOf(l: Pick<LifterLoadout, 'armorClass' | 'helmet' | 'vest' | 'pack'>): Worn {
  const w: Worn = { vest: l.vest ?? PLAIN[l.armorClass], pack: l.pack ?? 'ruck' };
  if (l.helmet && l.helmet !== 'none') w.helmet = l.helmet;
  return w;
}

/** The pieces to draw, always in the same order so that equal sets can share one mesh. */
export function wornNodes(w: Worn): string[] {
  const out = new Set<string>();
  for (const id of Object.values(w)) for (const n of item(id)?.nodes ?? (item(id) ? [id] : [])) out.add(n);
  return [...out].sort();
}

export function covered(w: Worn): Set<Cover> {
  const out = new Set<Cover>();
  for (const id of Object.values(w)) for (const c of item(id)?.covers ?? []) out.add(c);
  return out;
}
