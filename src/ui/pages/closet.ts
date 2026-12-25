import { VOICES } from '../../config/lines';
import { LIFTERS } from '../../config/names';
import { CLOTHES } from '../../config/neighbors';
import { el, esc } from '../dom';
import { icon } from '../icons';
import { button } from '../parts';
import type { Desk } from './desk';
import { portrait, unpack } from './neighbors';
import './closet.css';

/** With fewer things in it one needs no help to choose. */
const PLENTY = 3;
const titleOf = (name: string): string => `${name}'s ${CLOTHES[name][0]}`;

/** What the lifter can put on: their own clothes, and those of everybody who was caught at what they do when nobody is looking. */
export class Closet {
  constructor(private d: Desk) {}

  /** What the lifter has on. */
  public get now(): string {
    const { outfit } = this.d.a.profile().hideout;
    return outfit ? titleOf(outfit) : 'Your own';
  }

  /** Whoever was caught, the last one first. */
  private get owners(): string[] {
    return (this.d.a.profile().hideout.caught ?? []).filter((x) => LIFTERS.includes(x)).reverse();
  }

  public list(): HTMLElement[] {
    unpack();
    const { owners } = this;
    return [
      this.row(),
      ...owners.map((x) => this.row(x)),
      el('p.hint', {}, `${owners.length ? `${owners.length} of ${LIFTERS.length}. ` : ''}Catch somebody at their hobby, and you can wear their clothes. Down there you will be taken for somebody else, until they look twice.`),
      button('WHO IS MISSING?', () => this.d.album('neighbors'), '', 'people')
    ];
  }

  private row(name?: string): HTMLElement {
    const { a } = this.d;
    const on = a.profile().hideout.outfit === name;
    const b = el(`button.piece.garb${on ? '.on' : ''}`, { 'data-of': name ?? '', click: () => {
      if (!on) this.wear(name);
      else if (name) void a.talk(name, 'wear');
      else a.click();
    } });
    const [title, line] = name ? [titleOf(name), CLOTHES[name][1]] : ['Your own clothes', 'Nobody else wants them.'];
    b.innerHTML =
      `<i class="pic">${name ? portrait(name) : icon('clothes')}</i>` +
      `<span>${esc(title)}<small>${esc(line)}</small>${on && name ? `<q>${esc(VOICES[name].wear)}</q>` : ''}</span>` +
      (on ? `<em class="is">${icon('check')}ON</em>` : '');
    return b;
  }

  private wear(name?: string): void {
    this.d.a.clothe(name);
    this.d.draw();
  }

  /** For those who cannot make up their mind. */
  public foot(): HTMLElement | null {
    const { outfit } = this.d.a.profile().hideout;
    const { owners } = this;
    if (owners.length < PLENTY) return null;
    const others = owners.filter((x) => x !== outfit);
    return el('footer', { 'data-in': '' }, button('SURPRISE ME', () => this.wear(others[Math.floor(Math.random() * others.length)]), '.big', 'dice'));
  }
}
