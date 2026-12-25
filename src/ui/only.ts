import { Gear, gear, gearKey, isGun, OWN_GEAR, trophies } from '../systems/armory';
import { LifterProfile, LootItem } from '../types/game';
import { capFor, keyed } from './caps';
import { el } from './dom';
import { showGear } from './finds';
import { button, row } from './parts';
import './only.css';

/** The card of a gun there is only one of. */
export function only(g: Gear, note: string, ...acts: HTMLElement[]): HTMLElement {
  return el('section.only', {}, showGear(el('i'), g.key), el('small', {}, note), el('b', {}, g.name), el('q', {}, g.quip), el('div.acts', {}, ...acts));
}

/** How many of them are at home. */
export const howMany = (p: LifterProfile): string => `${trophies(p).length} OF ${OWN_GEAR.length}`;

/** Takes a gun into the hands at once. `first`: the key that changes guns does the same. */
export function useIt(use: () => void, first: boolean): HTMLElement {
  const b = button('USE IT', use, '.useit');
  return first ? keyed(b, capFor('swap')) : b;
}

/** A gun in somebody's pack: one there is only one of as a card, any other as a line with a second button. */
export function gunInPack(i: LootItem, first: boolean, take: () => void, use: () => void): HTMLElement {
  const g = gear(gearKey(i))!;
  const e = g.own ? only(g, 'ONE OF A KIND', useIt(use, first), button('TAKE', take)) : el('div.gunline', {}, row(i, take), useIt(use, first));
  e.dataset.item = i.id;
  return e;
}
