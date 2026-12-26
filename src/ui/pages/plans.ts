import { WHERE } from '../../config/scrapbook';
import { have, isCategory, needName, Needs, takeFor } from '../../systems/needs';
import { star, STARS, stars } from '../../systems/stars';
import { LootCategory } from '../../types/game';
import { el, esc, money } from '../dom';
import { find } from '../finds';
import { icon } from '../icons';
import { button } from '../parts';
import { coins, Desk, poor } from './desk';
import './plans.css';

/** Something that is built, made or cooked out of things from the valley. */
export interface Plan {
  /** What its star is kept under. */
  id: string;
  look: HTMLElement;
  name: string;
  line: string;
  /** What there is to say about it, once somebody looks closer. */
  quip: string;
  tokens: number;
  needs: Needs;
  /** On the button: "MAKE", "BUILD". */
  verb: string;
  /** Steps that are done, of how many. */
  steps?: [done: number, of: number];
  /** Why it cannot be had yet. */
  lock?: string | null;
  /** There is nothing left to do, and this is what it says. */
  done?: string | null;
  /** What one gets for it, when it is not something that is paid for: beside its name, and a line for each once it is open. */
  pays?: { short: string; long: HTMLElement[] };
  /** Another way out than a star. */
  aside?: { label: string; act(): void };
  /** Does it. False when it did not work out after all. */
  act(): boolean;
}

const SIGNS: Record<LootCategory, string> = { arc_core: 'machine', weapon_part: 'part', medical: 'heal', intel: 'paper', valuable: 'gem' };
/** A thing, or the sign for all of its kind. */
const look = (what: string): string => (isCategory(what) ? icon(SIGNS[what]) : find(what));

/** A list of plans. One of them is open and tells everything about itself. */
export class Plans {
  constructor(
    private d: Desk,
    /** The one that is open. */
    public open = ''
  ) {}

  public row(x: Plan): HTMLElement {
    const { d } = this;
    const p = d.a.profile();
    const on = this.open === x.id;
    const full = !!takeFor(p, x.needs);
    const can = !x.lock && !x.done && full && p.credits >= x.tokens;
    const starred = stars(p).includes(x.id);
    const face = el('button.face', { 'aria-expanded': String(on), click: () => {
      this.open = on ? '' : x.id;
      d.a.click(on ? 'back' : 'ui');
      d.draw();
    } });
    const says = el('span', {}, x.name, el('small', {}, x.done || x.line));
    if (x.steps) says.append(el('s', {}, ...Array.from({ length: x.steps[1] }, (_, n) => el(`u${n < x.steps![0] ? '.full' : ''}`))));
    if (!x.done && !x.lock && !on) says.append(this.chips(x.needs));
    face.append(x.look, says);
    face.insertAdjacentHTML('beforeend', x.lock ? `<em>${icon('lock')}${esc(x.lock)}</em>` : x.done ? `<em class="is">${icon('check')}</em>` : (x.pays?.short ?? coins(x.tokens)));
    if (starred && !x.done) face.insertAdjacentHTML('beforeend', `<mark class="star">${icon('star')}</mark>`);
    const box = el(`div.plan${on ? '.on' : ''}${can ? '.can' : ''}${x.lock ? '.locked' : ''}`, { 'data-plan': x.id }, face);
    face.classList.toggle('poor', !x.done && p.credits < x.tokens);
    if (!on) return box;
    box.append(el('q', {}, x.quip));
    if (x.done) return box;
    box.append(el('div.wants', {}, ...x.needs.map(([what, n]) => this.want(what, n))));
    if (x.pays) box.append(el('div.gets', {}, ...x.pays.long));
    const mark = x.aside ? button(x.aside.label, x.aside.act) : button(starred ? 'STARRED' : 'STAR', () => {
      if (!star(p, x.id)) {
        d.a.click('deny');
        return d.toast(`Not more than ${STARS} stars at once`, 'bad');
      }
      d.a.click(starred ? 'back' : 'equip');
      d.a.changed();
      d.draw();
    }, starred ? '.starred' : '', 'star');
    if (!x.aside) mark.setAttribute('aria-pressed', String(starred));
    const go = x.lock ? null : button(x.pays ? x.verb : `${x.verb} FOR ${money(x.tokens)}`, () => {
      if (!full) {
        d.a.click('deny');
        return d.toast('Something is still missing', 'bad');
      }
      if (p.credits < x.tokens) return poor(d, x.tokens);
      if (!x.act()) return d.a.click('deny');
      d.a.changed();
      d.draw();
    }, can ? '.go' : '.not', x.pays ? 'handshake' : 'token');
    box.append(el('div.does', {}, mark, go), starred ? el('p.hint', {}, 'What it needs has a star down in the valley, and is not sold with the rest.') : '');
    return box;
  }

  /** What goes into it, small: how much of it is there, of how much. */
  private chips(needs: Needs): HTMLElement {
    const p = this.d.a.profile();
    const box = el('div.goes');
    box.innerHTML = needs
      .map(([what, n]) => {
        const h = Math.min(n, have(p, what));
        return `<span class="${h < n ? 'lacks' : ''}" title="${esc(needName(what))}"><i>${look(what)}</i>${h}/${n}</span>`;
      })
      .join('');
    return box;
  }

  /** The same large, with where it lies as long as it is missing. */
  private want(what: string, n: number): HTMLElement {
    const h = have(this.d.a.profile(), what);
    const b = el(`div${h < n ? '.lacks' : ''}`);
    const name = isCategory(what) ? `Any ${needName(what)}` : needName(what);
    b.innerHTML = `<i>${look(what)}</i><span>${esc(name)}${h < n && WHERE[what] ? `<small>${esc(WHERE[what])}</small>` : ''}</span><b>${Math.min(h, n)} / ${n}</b>`;
    return b;
  }
}
