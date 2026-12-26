import { options, saveOptions } from '../config/tuning';
import type { MedId } from '../engine/player';

/** What a key or a button of the mouse can do in a raid. */
export type Act = 'ahead' | 'back' | 'left' | 'right' | 'sprint' | 'crouch' | 'roll' | 'fire' | 'aim' | 'reload' | 'swap' | 'hit' | 'toss' | 'use' | 'talk' | 'bag' | 'map' | 'menu' | 'heal' | MedId;

/** The first key for something, and a second one. Keys go by their place on the keyboard, not by their letter. */
type Pair = (string | null)[];

const KEYS: Record<Act, Pair> = {
  ahead: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  crouch: ['KeyC', null],
  roll: ['Space', null],
  fire: ['Mouse0', null],
  aim: ['Mouse2', null],
  reload: ['KeyR', null],
  swap: ['KeyX', null],
  hit: ['KeyV', null],
  toss: ['KeyG', null],
  use: ['KeyE', 'KeyF'],
  talk: ['KeyT', null],
  bag: ['Tab', 'KeyI'],
  map: ['KeyM', null],
  menu: ['KeyP', null],
  heal: ['KeyQ', 'KeyH'],
  bandage: ['Digit1', null],
  tourniquet: ['Digit2', null],
  splint: ['Digit3', null],
  medkit: ['Digit4', null],
  shieldCell: ['Digit5', null]
};
const ACTS = Object.keys(KEYS) as Act[];

/** Everything that has a key, in the order of the list in the settings. */
export const KEY_LIST: [string, [Act, string][]][] = [
  ['MOVING', [['ahead', 'Forward'], ['back', 'Back'], ['left', 'Left'], ['right', 'Right'], ['sprint', 'Sprint'], ['crouch', 'Crouch'], ['roll', 'Roll']]],
  ['FIGHTING', [['fire', 'Fire'], ['aim', 'Aim'], ['reload', 'Reload'], ['swap', 'Other gun'], ['hit', 'Hit'], ['toss', 'Throw']]],
  ['HANDS', [['use', 'Open, call a lift'], ['bag', 'Bag'], ['map', 'Map'], ['talk', 'Wave'], ['menu', 'Pause']]],
  ['MEDICINE', [['heal', 'What helps most'], ['bandage', 'Bandage'], ['tourniquet', 'Tourniquet'], ['splint', 'Splint'], ['medkit', 'Medkit'], ['shieldCell', 'Shield cell']]]
];

let table: Map<string, Act> | null = null;

/** The two keys for something. A key that the player has given to something else stays there. */
export function keysOf(act: Act): Pair {
  const own = options.keys[act];
  if (own) return own;
  const given = Object.values(options.keys).flat();
  return given.length ? KEYS[act].map((k) => (given.includes(k) ? null : k)) : KEYS[act];
}

/** What a key does. Esc always opens the menu, because browsers keep it for themselves. */
export function actOf(code: string): Act | null {
  if (!table) {
    table = new Map([['Escape', 'menu']]);
    for (const act of ACTS) for (const k of keysOf(act)) if (k) table.set(k, act);
  }
  return table.get(code) ?? null;
}

function set(act: Act, pair: Pair): void {
  if (pair.every((k, i) => k === KEYS[act][i])) delete options.keys[act];
  else options.keys[act] = pair;
  table = null;
}

/**
 * Gives something another key. A key that is in use changes places with the old one.
 * Comes back with what has no key left because of that.
 */
export function bind(act: Act, slot: number, code: string): Act | null {
  const old = keysOf(act)[slot];
  const other = actOf(code);
  if (other) set(other, keysOf(other).map((k) => (k === code ? old : k)));
  set(act, keysOf(act).map((k, i) => (i === slot ? code : k)));
  saveOptions();
  return other && keysOf(other).every((k) => !k) ? other : null;
}

export function resetKeys(): void {
  options.keys = {};
  table = null;
  saveOptions();
}

export const keysChanged = (): boolean => Object.keys(options.keys).length > 0;

// ------------------------------------------------------------------ what is printed on them

const NAMES: Record<string, string> = {
  Space: 'SPACE',
  ShiftLeft: 'SHIFT',
  ShiftRight: 'R SHIFT',
  ControlLeft: 'CTRL',
  ControlRight: 'R CTRL',
  AltLeft: 'ALT',
  AltRight: 'R ALT',
  Escape: 'ESC',
  CapsLock: 'CAPS',
  Backspace: 'BACK',
  Delete: 'DEL',
  Insert: 'INS',
  PageUp: 'PG UP',
  PageDown: 'PG DN',
  NumpadEnter: 'NUM ENTER',
  Mouse0: 'LEFT CLICK',
  Mouse1: 'WHEEL CLICK',
  Mouse2: 'RIGHT CLICK',
  Mouse3: 'MOUSE 4',
  Mouse4: 'MOUSE 5',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Backquote: '`',
  Backslash: '\\',
  Comma: ',',
  Period: '.',
  Slash: '/'
};

/** Keys that carry something else on the keyboards of other countries. */
const VARIES = /^(Key|Minus|Equal|Bracket|Semicolon|Quote|Backquote|Backslash|Comma|Period|Slash|Intl)/;
const printed = new Map<string, string>();

/** Asks the browser what is printed on the keys. Not every one tells. */
export async function readKeyboard(): Promise<void> {
  try {
    const k = (navigator as unknown as { keyboard?: { getLayoutMap?(): Promise<Map<string, string>> } }).keyboard;
    (await k?.getLayoutMap?.())?.forEach((v, code) => VARIES.test(code) && printed.set(code, v));
  } catch {
    // Then every press tells a little.
  }
}

/** Learns from a press what is printed on that key. */
export function learn(e: KeyboardEvent): void {
  if (e.key.length === 1 && !e.shiftKey && !e.altKey && !e.ctrlKey && VARIES.test(e.code)) printed.set(e.code, e.key);
}

export const keyName = (code: string): string => (printed.get(code) ?? NAMES[code] ?? code.replace(/^(Key|Digit|Arrow)/, '').replace(/^Numpad/, 'NUM ')).toUpperCase();
