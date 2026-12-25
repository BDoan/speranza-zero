import { HOME } from './home';
import type { Idea } from './hobby';
import { PLAY } from './play';
import { STAGE } from './stage';
import { WONDER } from './wonder';
import { WORK } from './work';

export { Hobby } from './hobby';
export type { Around } from './hobby';

/** What everybody loves to do, as long as nobody is looking. */
export const HOBBIES: Record<string, Idea> = { ...HOME, ...PLAY, ...STAGE, ...WONDER, ...WORK };

/** What must be free and level round them: a circle, its middle so many metres ahead of them, and half its width. */
export type Room = readonly [ahead: number, r: number];
const SMALL: Room = [0.45, 1.15];
const LARGE: Record<string, Room> = {
  Ilse: [-0.2, 1.1],
  Tove: [0.2, 1.25],
  Osk: [0.6, 1.25],
  Ludo: [0, 1.25],
  Petra: [-0.45, 1.35],
  Joss: [0, 1.65],
  Vik: [0.5, 1.35],
  Sanna: [0, 2.35],
  Corin: [0.8, 1.3],
  Zuri: [0.4, 1.35],
  Greta: [0.7, 1.15],
  Signe: [0.1, 1.35],
  Tamsin: [0.3, 1.5],
  Ngozi: [0.8, 1.15],
  Runa: [-0.25, 1.45],
  Otto: [0.85, 1.4],
  Emil: [-0.35, 1.25],
  Goran: [0.65, 1.15],
  Jin: [0, 1.4],
  Mato: [0, 1.25],
  Casimir: [-0.35, 1],
  Femi: [0.75, 1.9]
};
export const roomFor = (name: string): Room => LARGE[name] ?? SMALL;
