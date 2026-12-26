import { Act, keyName, keysOf } from '../controls/keys';
import { esc } from './dom';
import { icon } from './icons';
import { ui } from './scale';

/** Keys that carry a picture, and which way it is turned. */
const PICTURES: Record<string, [string, string?]> = { Mouse0: ['click'], Mouse1: ['click3'], Mouse2: ['click2'], ArrowUp: ['left', ' up'], ArrowDown: ['left', ' down'], ArrowLeft: ['left'], ArrowRight: ['right'] };

/** The same things on a gamepad. */
const PAD: Partial<Record<Act, string>> = { use: 'A', roll: 'B', reload: 'X', swap: 'LB', heal: 'Y', aim: 'LT', fire: 'RT', toss: 'RB', sprint: 'LS', hit: 'RS', crouch: 'DOWN', bag: 'VIEW', menu: 'MENU', talk: 'LEFT', map: 'RIGHT' };

/** A key as it looks on the table, as HTML. */
export function cap(code: string): string {
  const name = esc(keyName(code));
  const pic = PICTURES[code];
  return pic ? `<kbd class="cap pic${pic[1] ?? ''}" role="img" aria-label="${name}">${icon(pic[0])}</kbd>` : `<kbd class="cap${name.length > 1 ? ' long' : ''}">${name}</kbd>`;
}

/** The key, or the button of the gamepad, that does something. Nothing for thumbs: they have buttons on the glass. */
export function capFor(act: Act): string {
  if (ui.device === 'touch') return '';
  if (ui.device === 'pad') return PAD[act] ? `<kbd class="cap round">${PAD[act]}</kbd>` : '';
  // Esc does it whatever else is chosen, and everybody knows it.
  const code = act === 'menu' ? 'Escape' : keysOf(act).find(Boolean);
  return code ? cap(code) : '';
}

/** A key of the menus. Nobody can change those, and only a keyboard has them. */
export const menuKey = (code: string): string => (ui.device === 'mouse' ? cap(code) : '');

/** Shows on a button which key does the same. */
export function keyed(b: HTMLElement, sign: string): HTMLElement {
  b.insertAdjacentHTML('beforeend', sign);
  return b;
}

/** What the player does to a button on the screen. */
export const press = (big = false): string => {
  const word = ui.device === 'touch' ? 'tap' : 'click';
  return big ? word[0].toUpperCase() + word.slice(1) : word;
};
