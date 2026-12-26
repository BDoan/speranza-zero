import { LootItem } from '../types/game';

export const STASH_COLS = 8;
export const STASH_ROWS = 6;
export const POUCH_COLS = 2;
export const POUCH_ROWS = 2;

export function getItemDims(item: Pick<LootItem, 'w' | 'h' | 'rotated'>): { w: number; h: number } {
  return item.rotated ? { w: item.h, h: item.w } : { w: item.w, h: item.h };
}

export function buildOccupancy(
  items: LootItem[],
  cols: number,
  rows: number,
  excludeId?: string
): (string | null)[][] {
  const grid: (string | null)[][] = Array.from({ length: rows }, () => Array(cols).fill(null));
  for (const item of items) {
    if (item.id === excludeId) continue;
    if (item.gx === undefined || item.gy === undefined) continue;
    const { w, h } = getItemDims(item);
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const cx = item.gx + dx;
        const cy = item.gy + dy;
        if (cx >= 0 && cx < cols && cy >= 0 && cy < rows) {
          grid[cy][cx] = item.id;
        }
      }
    }
  }
  return grid;
}

export function canPlaceAt(
  items: LootItem[],
  cols: number,
  rows: number,
  w: number,
  h: number,
  gx: number,
  gy: number,
  excludeId?: string
): boolean {
  if (gx < 0 || gy < 0 || gx + w > cols || gy + h > rows) return false;
  const occ = buildOccupancy(items, cols, rows, excludeId);
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      if (occ[gy + dy][gx + dx] !== null) return false;
    }
  }
  return true;
}

export function findFreePlacement(
  items: LootItem[],
  cols: number,
  rows: number,
  w: number,
  h: number,
  excludeId?: string
): { gx: number; gy: number; rotated: boolean } | null {
  // Try normal orientation first
  for (let y = 0; y <= rows - h; y++) {
    for (let x = 0; x <= cols - w; x++) {
      if (canPlaceAt(items, cols, rows, w, h, x, y, excludeId)) {
        return { gx: x, gy: y, rotated: false };
      }
    }
  }
  // Try rotated orientation if rectangular
  if (w !== h) {
    for (let y = 0; y <= rows - w; y++) {
      for (let x = 0; x <= cols - h; x++) {
        if (canPlaceAt(items, cols, rows, h, w, x, y, excludeId)) {
          return { gx: x, gy: y, rotated: true };
        }
      }
    }
  }
  return null;
}

/** Rows of floor in front of the shelves. Nobody has ever needed that many. */
const FLOOR = 40;
/** It did not fit on the shelves and lies in front of them. */
export const onFloor = (i: LootItem, rows: number): boolean => (i.gy ?? 0) >= rows;

/**
 * Ensures every item in an array has valid non-overlapping (gx, gy, rotated) coordinates.
 * Automatically repairs legacy M1 items without grid positions. What does not fit lies on the floor: in the rows below.
 */
export function normalizeGridItems(items: LootItem[], cols: number, rows: number): LootItem[] {
  const placed: LootItem[] = [];
  for (const raw of items) {
    const item = { ...raw };
    const dims = getItemDims(item);
    if (
      item.gx !== undefined &&
      item.gy !== undefined &&
      canPlaceAt(placed, cols, rows, dims.w, dims.h, item.gx, item.gy)
    ) {
      placed.push(item);
    } else {
      const slot = findFreePlacement(placed, cols, rows, item.w, item.h);
      if (slot) {
        item.gx = slot.gx;
        item.gy = slot.gy;
        item.rotated = slot.rotated;
        placed.push(item);
      } else {
        const floor = placed.filter((i) => onFloor(i, rows)).map((i) => ({ ...i, gy: i.gy! - rows }));
        const free = findFreePlacement(floor, cols, FLOOR, item.w, item.h) ?? { gx: 0, gy: FLOOR, rotated: false };
        placed.push({ ...item, ...free, gy: free.gy + rows });
      }
    }
  }
  return placed;
}

/** Puts everything on the shelves as well as it goes, the biggest and dearest first. The rest lies on the floor. */
export const tidy = (items: LootItem[], cols: number, rows: number): LootItem[] =>
  normalizeGridItems([...items].sort((a, b) => b.w * b.h - a.w * a.h || b.value - a.value).map((i) => ({ ...i, gx: undefined, gy: undefined, rotated: false })), cols, rows);

/** Puts everything in its place, the biggest first. Null when it does not fit. */
export function pack(items: LootItem[], cols: number, rows: number): LootItem[] | null {
  const out: LootItem[] = [];
  for (const raw of [...items].sort((a, b) => b.w * b.h - a.w * a.h || b.value - a.value)) {
    const spot = findFreePlacement(out, cols, rows, raw.w, raw.h);
    if (!spot) return null;
    out.push({ ...raw, ...spot });
  }
  return out;
}

export const cells = (items: LootItem[]): number => items.reduce((a, i) => a + i.w * i.h, 0);
