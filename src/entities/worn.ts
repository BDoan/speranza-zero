/**
 * Gear that is worn over the clothes: helmets, vests, backpacks. Every item is made of named pieces
 * of the gear file, modelled once on the lifter's body (`tools/art`); `people.ts` puts them on.
 */
export type WornSlot = 'helmet' | 'vest' | 'pack';

/** What an item hides of the person beneath it. */
export type Cover = 'hair' | 'hat' | 'hood' | 'goggles' | 'mask' | 'scarf' | 'face';

export interface WornItem {
  slot: WornSlot;
  /** Lowest armor class that gives this item. */
  armor: number;
  /** Pieces of the gear file; the item's own id when left out. */
  nodes?: string[];
  covers?: Cover[];
}

export const WORN: Record<string, WornItem> = {
  helmet: { slot: 'helmet', armor: 4 },
  harness: { slot: 'vest', armor: 0 },
  pads: { slot: 'vest', armor: 3, nodes: ['harness', 'pads'] },
  pack: { slot: 'pack', armor: 0 }
};

/** The item in each slot, by its id in `WORN`. An empty slot is left out. */
export type Worn = Partial<Record<WornSlot, string>>;

/** The best item of every slot that this armor class gives. */
export function wornFor(armorClass: number): Worn {
  const out: Worn = {};
  for (const [id, it] of Object.entries(WORN)) {
    if (it.armor > armorClass) continue;
    const now = out[it.slot];
    if (!now || WORN[now].armor < it.armor) out[it.slot] = id;
  }
  return out;
}

/** The pieces to draw, always in the same order so that equal sets can share one mesh. */
export function wornNodes(w: Worn): string[] {
  const out = new Set<string>();
  for (const id of Object.values(w)) for (const n of WORN[id]?.nodes ?? (id in WORN ? [id] : [])) out.add(n);
  return [...out].sort();
}

export function covered(w: Worn): Set<Cover> {
  const out = new Set<Cover>();
  for (const id of Object.values(w)) for (const c of WORN[id]?.covers ?? []) out.add(c);
  return out;
}
