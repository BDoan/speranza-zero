import { HudState, News } from '../../engine/hud';
import { LootItem } from '../../types/game';
import { capFor } from '../caps';
import { clock, el, esc, Live, money } from '../dom';
import { isNew, isWanted, show } from '../finds';
import { icon } from '../icons';
import { replay } from '../motion';
import { NEW, WANTED } from '../parts';

/** A line of points, and the widest one, in pixels. */
const LINE = 21;
const WIDEST = 170;
/** So much below the aim stays free. */
const CLEAR = 50;

/** L1 is LIFT 1, and so is LIFT L1. */
const plain = (sign: string): string => sign.replace(/^(?:LIFT )?L(\d)/, 'LIFT $1');

/** What has just happened, told on cards that come and go: things taken, experience, where the player is, the lift. */
export class Cards {
  /** Things taken and news, top left. */
  public readonly feed = el('div.feed');
  /** Experience, under the aim. */
  public readonly pops = el('div.pops');
  /** The name of a place, when the player walks in. */
  public readonly place = el('div.place');
  /** What to do next, for somebody who has never come home. */
  public readonly step = new Live(el('div.step'));
  private stepName = new Live(el('b'));
  private stepText = new Live(el('span'));
  /** The lift that comes or waits, under the clock. */
  public readonly lift = new Live(el('div.lift'));
  private liftIcon = new Live(el('em'));
  private liftText = new Live(el('b'));
  private liftHint = new Live(el('small'));
  private liftLeft = new Live(el('span'));
  private liftBar = new Live(el('i'));
  private queue: LootItem[] = [];
  private wait = 0;
  private scrap: { card: HTMLElement; sum: number; until: number } | null = null;
  private pop: { text: string; n: number; times: number; line: HTMLElement; until: number } | null = null;
  /** Where the points begin, and how far they stand from there: to the side of a button, above words. */
  private popsTop = 0;
  private popsX = 0;
  private popsUp = 0;
  private seenPlace: string | null = null;
  private placeTimer = 0;
  private time = 0;

  constructor() {
    this.step.e.append(this.stepName.e, this.stepText.e);
    this.lift.e.append(this.liftIcon.e, el('div', {}, this.liftText.e, this.liftHint.e), this.liftLeft.e, el('div.bar', {}, this.liftBar.e));
  }

  public clear(): void {
    this.feed.replaceChildren();
    this.pops.replaceChildren();
    this.place.classList.remove('show');
    this.queue = [];
    this.scrap = this.pop = null;
    this.seenPlace = null;
  }

  /** Measures where the points stand on this screen, and keeps them out from under the buttons. */
  public fit(gap: (top: number, bottom: number) => [number, number]): void {
    const P = this.pops;
    this.popsTop = P.offsetTop;
    const [from, to] = gap(this.popsTop, this.popsTop + 3 * LINE);
    const x = P.offsetLeft + P.offsetWidth / 2;
    this.popsX = Math.round(Math.max(from + WIDEST / 2, Math.min(to - WIDEST / 2, x)) - x);
    this.popsUp = 0;
    P.style.translate = `${this.popsX}px 0`;
  }

  /** The points make room for words that begin at `y`: they move up as far as the aim lets them, and the oldest go. */
  public above(y: number, aim: number): void {
    const P = this.pops;
    const most = Math.max(0, this.popsTop - aim - CLEAR);
    while (P.children.length > 1 && this.popsTop - most + P.children.length * LINE > y) P.firstElementChild!.remove();
    const up = Math.min(most, Math.max(0, this.popsTop + P.children.length * LINE - y));
    if (up === this.popsUp) return;
    this.popsUp = up;
    P.style.translate = `${this.popsX}px ${-up}px`;
  }

  /** A card on top of the others, which move down for it. */
  private card(cls: string, html: string, stay = 4200): HTMLElement {
    const c = el(`div.card${cls}`);
    c.innerHTML = html;
    this.feed.prepend(c);
    while (this.feed.children.length > 6) this.feed.lastElementChild!.remove();
    setTimeout(() => c.classList.add('out'), stay);
    setTimeout(() => c.remove(), stay + 350);
    return c;
  }

  public note(text: string, kind: 'info' | 'good' | 'bad'): void {
    this.card(`.msg.${kind}`, `${icon(kind === 'good' ? 'check' : kind === 'bad' ? 'warn' : 'flag')}<span>${esc(text)}</span>`, 4600);
  }

  /** Returns true when something went into the bag. */
  public news(list: News[]): boolean {
    let took = false;
    for (const n of list) {
      if (n.kind === 'item') {
        this.queue.push(n.item);
        took = true;
      } else if (n.kind === 'scrap') {
        this.scraps(n.worth);
        took = true;
      } else this.xp(n.n, n.text);
    }
    return took;
  }

  private scraps(worth: number): void {
    if (this.scrap && this.time < this.scrap.until && this.scrap.card.isConnected) {
      this.scrap.sum += worth;
      this.scrap.card.querySelector('b')!.textContent = `+${money(this.scrap.sum)}`;
      replay(this.scrap.card, 'more');
    } else {
      const card = this.card('.pick.scrap', `<i>${icon('coil')}</i><span>Scrap</span><b>+${money(worth)}</b>`, 3600);
      this.scrap = { card, sum: worth, until: this.time + 3.2 };
    }
  }

  private xp(n: number, text: string): void {
    const p = this.pop;
    if (p && p.text === text && this.time < p.until) {
      p.n += n;
      p.times++;
      p.line.innerHTML = `<b>+${p.n}</b><span>${esc(text)} ×${p.times}</span>`;
      replay(p.line, 'more');
      p.until = this.time + 1.4;
      return;
    }
    const line = el('div');
    line.innerHTML = `<b>+${n}</b><span>${esc(text)}</span>`;
    this.pops.append(line);
    while (this.pops.children.length > 3) this.pops.firstElementChild!.remove();
    this.pop = { text, n, times: 1, line, until: this.time + 1.4 };
    const end = (): void => {
      // More of the same keeps the line on the screen.
      if (this.pop?.line === line && this.time < this.pop.until) {
        setTimeout(end, 500);
        return;
      }
      line.classList.add('out');
      setTimeout(() => line.remove(), 260);
    };
    setTimeout(end, 1900);
  }

  public update(h: HudState, dt: number): void {
    this.time += dt;
    // Several things taken at once follow each other.
    if ((this.wait -= dt) <= 0 && this.queue.length) {
      const i = this.queue.shift()!;
      show(this.card(`.pick.${i.rarity}`, `<i></i><span>${esc(i.name)}</span><b>${money(i.value)}</b>${isNew(i) ? NEW : ''}${isWanted(i) ? WANTED : ''}`).querySelector('i')!, i);
      this.wait = 0.09;
    }
    this.where(h);
    this.lead(h);
    const g = h.goal;
    this.lift.cls('show', !!g && h.phase === 'raid');
    if (!g) return;
    const name = plain(g.lift);
    this.lift.e.dataset.state = g.state;
    this.liftIcon.html(icon('lift'));
    this.liftText.text(g.state === 'coming' ? `${name} IS COMING` : g.state === 'open' ? `${name} IS HERE` : 'STAY INSIDE');
    this.liftHint.text(g.state === 'coming' ? 'Hold out. Everyone heard it.' : g.state === 'open' ? 'Get in before it leaves' : 'The doors are closing');
    this.liftLeft.text(g.left < 60 ? String(Math.ceil(g.left)) : clock(g.left));
    this.liftBar.style('transform', `scaleX(${Math.max(0, Math.min(1, g.share)).toFixed(3)})`);
  }

  /** The first raid, step by step. From the call on, the card of the lift says the rest. */
  private lead(h: HudState): void {
    this.step.cls('show', !!h.lead);
    if (!h.lead) return;
    const key = capFor('use');
    if (h.lead === 'case') {
      this.stepName.text('OPEN A CASE');
      this.stepText.html(`The yellow sign leads to one.${key && ` ${key} opens it.`}`);
    } else {
      const l = h.markers.filter((m) => m.kind === 'lift').sort((a, b) => a.dist - b.dist)[0];
      this.stepName.text('CALL A LIFT');
      if (l && l.dist < 13) this.stepText.html(key ? `Its lever does it. ${key} pulls it.` : 'Its lever does it.');
      else this.stepText.html(`${l ? `${esc(plain(l.name))} is ${Math.round(l.dist)} m away. ` : ''}Or take more first.`);
    }
    if (this.step.e.dataset.step !== h.lead) {
      this.step.e.dataset.step = h.lead;
      replay(this.step.e, 'next');
    }
  }

  private where(h: HudState): void {
    const now = h.phase === 'raid' ? h.shelter : null;
    if (now === this.seenPlace) return;
    this.seenPlace = now;
    if (!now) return;
    this.place.replaceChildren(el('i.mk'), el('b', {}, plain(now)));
    replay(this.place, 'show');
    clearTimeout(this.placeTimer);
    this.placeTimer = window.setTimeout(() => this.place.classList.remove('show'), 3400);
  }
}
