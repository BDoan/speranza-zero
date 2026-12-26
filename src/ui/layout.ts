import { options } from '../config/tuning';

/** The buttons of the raid screen that can be moved and resized. */
export type PadId = 'fire' | 'aim' | 'hit' | 'reload' | 'crouch' | 'roll' | 'heal' | 'toss' | 'swap' | 'use' | 'talk' | 'map' | 'bag' | 'menu';
export const PADS: PadId[] = ['fire', 'aim', 'hit', 'reload', 'crouch', 'roll', 'heal', 'toss', 'swap', 'use', 'talk', 'map', 'bag', 'menu'];
export const PAD_NAME: Record<PadId, string> = { fire: 'FIRE', aim: 'AIM', hit: 'HIT', reload: 'RELOAD', crouch: 'CROUCH', roll: 'ROLL', heal: 'HEAL', toss: 'THROW', swap: 'OTHER GUN', use: 'USE', talk: 'TALK', map: 'MAP', bag: 'BAG', menu: 'MENU' };

/** The Fold's inner screen, a phone held wide, a phone held upright. Each keeps its own places. */
export type Shape = 'inner' | 'wide' | 'tall';
export const shapeOf = (w: number, h: number): Shape => (Math.min(w, h) >= 520 ? 'inner' : w > h ? 'wide' : 'tall');

interface Spot {
  /** Middle of the button as a share of the screen. */
  x: number;
  y: number;
  /** Size against the normal one. */
  s: number;
}

export interface Pads {
  spots: Record<PadId, Spot>;
  /** How solid the buttons are, 0.2..1. */
  solid: number;
}

/** Diameter in CSS pixels; for USE the height of the pill. */
export const SIZE: Record<PadId, number> = { fire: 94, aim: 70, hit: 60, reload: 64, crouch: 58, roll: 64, heal: 62, toss: 58, swap: 54, use: 56, talk: 54, map: 46, bag: 54, menu: 46 };

/** From the right edge and the bottom edge; a negative second number counts from the top. */
const PLACES: Record<Shape, Record<PadId, [number, number, number]>> = {
  inner: { fire: [86, 158, 1], aim: [196, 128, 1], reload: [184, 218, 1], roll: [64, 264, 1], hit: [130, 80, 0.96], crouch: [62, 62, 1], heal: [280, 104, 1], toss: [266, 184, 1], swap: [279, 256, 1], use: [156, 314, 1], talk: [62, 374, 1], map: [160, -36, 1], bag: [98, -36, 1], menu: [36, -36, 1] },
  wide: { fire: [92, 98, 0.92], aim: [196, 64, 0.92], reload: [188, 146, 0.9], roll: [62, 192, 0.9], hit: [120, 32, 0.8], crouch: [44, 36, 0.8], heal: [276, 44, 0.88], toss: [276, 190, 0.86], swap: [207, 221, 0.86], use: [298, 112, 0.9], talk: [130, 210, 0.85], map: [148, -30, 0.9], bag: [92, -30, 0.86], menu: [34, -30, 0.9] },
  tall: { fire: [70, 208, 0.9], aim: [66, 312, 0.94], reload: [152, 268, 0.88], roll: [58, 112, 0.92], hit: [108, 66, 0.82], crouch: [138, 132, 0.9], heal: [58, 398, 0.9], toss: [152, 198, 0.86], swap: [150, 414, 0.86], use: [104, 474, 0.94], talk: [146, 356, 0.86], map: [32, -152, 0.9], bag: [88, -34, 0.86], menu: [32, -34, 0.9] }
};

const PRESET_SCALE = { normal: 1, big: 1.22 } as const;
export type Preset = 'normal' | 'big' | 'claw';

export function standard(shape: Shape, w: number, h: number, preset: Preset = 'normal'): Pads {
  const spots = {} as Record<PadId, Spot>;
  const k = preset === 'big' ? PRESET_SCALE.big : 1;
  for (const id of PADS) {
    const [r, b, s] = PLACES[shape][id];
    const top = b < 0;
    const spread = top ? 1 : 1 + (k - 1) * 0.9;
    let x = (w - r * spread) / w;
    if (options.leftHanded && !top) x = 1 - x;
    spots[id] = { x, y: top ? -b / h : (h - b * spread) / h, s: s * (top ? 1 : k) };
  }
  // For players who use the forefinger too: FIRE goes to the top left, AIM to the top right.
  if (preset === 'claw' && shape !== 'tall') {
    // What AIM would cover up there comes down to where AIM was.
    const down = shape === 'wide' ? 'roll' : 'talk';
    spots[down] = { ...spots[down], x: spots.aim.x, y: spots.aim.y };
    spots.fire = { x: options.leftHanded ? 1 - 74 / w : 74 / w, y: (shape === 'wide' ? 116 : 168) / h, s: 0.9 };
    spots.aim = { x: options.leftHanded ? 74 / w : 1 - 74 / w, y: (shape === 'wide' ? 100 : 150) / h, s: 1 };
    spots.reload = { ...spots.reload, x: options.leftHanded ? 92 / w : 1 - 92 / w, y: (h - (shape === 'wide' ? 98 : 158)) / h };
  }
  return { spots, solid: 0.72 };
}

/** Half the width of a button. USE has a word on it and is more than twice as wide as high. */
export const halfOf = (id: PadId, s: number): number => ((SIZE[id] * s) / 2) * (id === 'use' ? 2.2 : 1);

/**
 * A button that is younger than the player's own layout: as large as the others have become, and as near to its usual
 * place as they leave room.
 */
function squeeze(p: Pads, id: PadId, k: number, w: number, h: number): void {
  const spot = p.spots[id];
  spot.s *= k;
  const r = halfOf(id, spot.s);
  const spread = 1 + (k - 1) * 0.9;
  const usual = { x: spot.x < 0.5 ? spot.x * w * spread : w - (1 - spot.x) * w * spread, y: h - (1 - spot.y) * h * spread };
  const free = (x: number, y: number): boolean =>
    PADS.every((o) => {
      const q = p.spots[o];
      const round = (SIZE[o] * q.s) / 2;
      const beside = Math.max(0, Math.abs(q.x * w - x) - (halfOf(o, q.s) - round));
      return o === id || Math.hypot(beside, q.y * h - y) > round + r + 8;
    });
  for (let far = 0; far < 240; far += 12)
    for (let turn = 0; turn < 16; turn++) {
      const x = usual.x + Math.cos((turn / 8) * Math.PI) * far;
      const y = usual.y + Math.sin((turn / 8) * Math.PI) * far;
      if (x < r + 6 || x > w - r - 6 || y < r + 6 || y > h - r - 6 || !free(x, y)) continue;
      Object.assign(spot, { x: x / w, y: y / h });
      return;
    }
}

const KEY = (s: Shape): string => `sz_pads_v2_${s}`;

export function loadPads(shape: Shape, w: number, h: number): Pads {
  const p = standard(shape, w, h);
  try {
    const saved = JSON.parse(localStorage.getItem(KEY(shape)) ?? 'null') as Pads | null;
    if (saved?.spots) {
      const known = PADS.filter((id) => saved.spots[id]);
      const grown = known.map((id) => saved.spots[id].s / p.spots[id].s).sort((a, b) => a - b);
      for (const id of known) p.spots[id] = { ...p.spots[id], ...saved.spots[id] };
      // Those at the top are as large in every layout.
      for (const id of PADS) if (!saved.spots[id]) squeeze(p, id, PLACES[shape][id][1] < 0 ? 1 : grown[known.length >> 1] || 1, w, h);
      p.solid = saved.solid ?? p.solid;
    }
  } catch {
    // Nothing saved: the standard places.
  }
  return p;
}

export function savePads(shape: Shape, p: Pads): void {
  try {
    localStorage.setItem(KEY(shape), JSON.stringify(p));
  } catch {
    // Storage is closed.
  }
}

export function forgetPads(shape: Shape): void {
  try {
    localStorage.removeItem(KEY(shape));
  } catch {
    // Storage is closed.
  }
}
