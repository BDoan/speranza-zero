import { headOf, Mail, nthOf, remarkOn, senderOf } from '../systems/mail';
import { keyed, menuKey } from './caps';
import { el, esc, money } from './dom';
import { icon } from './icons';
import './mail.css';
import { count } from './motion';
import type { Desk } from './pages/desk';
import { button } from './parts';
import { ui } from './scale';

/** So many things stand on the list one by one. The rest is one line that unfolds. */
const short = (): number => (ui.w < 520 && ui.h < 700 ? 4 : 6);
/** What is on the button, for the letter and for each copy of it. */
const TEAR = ['TEAR IT UP', 'TEAR THAT UP TOO', 'AND THAT ONE'];
/** Milliseconds until the sum begins to run and until the stamp comes down, how long the sum runs, and how long two halves fall. */
const AT = { sum: 560, stamp: 1500, run: 700, fall: 560 };
/** Teeth of a tear from top to bottom, and how far they go to the side, in percent of the paper. */
const TEETH = { many: 24, far: 3.2 };

/** An envelope with a window, as it lies on the page after a raid. */
export function envelope(m: Mail, onTap: () => void): HTMLElement {
  const s = senderOf(m);
  const b = el(`button.envelope.${m.from}${m.torn ? '.torn' : ''}`, { 'data-mail': m.from, click: onTap });
  b.toggleAttribute('disabled', !!m.torn);
  b.innerHTML = m.torn
    ? `<span class="face"><small>${esc(s.name)}</small><b>TORN UP</b></span><small class="yet">They have a photocopier.</small>`
    : `<span class="face"><small>${esc(s.name)}</small><b>${esc(headOf(m))}</b></span><span class="window">${money(m.today)}</span><i class="post">${icon(s.sign)}</i>`;
  return b;
}

/** A letter from somebody who wants money. It lies over everything else until it is put away or torn up. */
export class Letters {
  public readonly root = el('div.letter', { hidden: true, role: 'dialog', 'aria-label': 'Letter' });
  private table = el('div.table');
  private bar = el('div.acts');
  private mail: Mail | null = null;
  private done: () => void = () => {};
  /** 0: the letter itself, 1 and 2: its copies. */
  private copy = 0;
  /** The whole list is unfolded. */
  private whole = false;
  /** Between two copies nothing can be torn. */
  private busy = false;
  private later: number[] = [];

  constructor(private d: Desk) {
    this.root.append(this.table, this.bar, button('', () => this.close(), '.x.shut', 'x'));
    // Beside the paper: enough of it.
    this.root.addEventListener('click', (e) => (e.target === this.root || e.target === this.table || e.target === this.bar) && this.close());
  }

  public get isOpen(): boolean {
    return !this.root.hidden;
  }

  /** `done`: it was torn up with all its copies. */
  public open(m: Mail, done: () => void): void {
    this.mail = m;
    this.done = done;
    this.copy = 0;
    this.whole = this.busy = false;
    this.root.hidden = false;
    this.lay();
    const v = senderOf(m).voice;
    if (v) void this.d.a.talk(v.who, nthOf(v.opens, m));
  }

  public close(): void {
    if (!this.isOpen) return;
    this.stop();
    this.root.hidden = true;
    this.table.replaceChildren();
    this.d.a.click('back');
  }

  /** Esc puts it away, Enter tears it up. While it is there, no key is for the page behind it. */
  public key(e: KeyboardEvent): boolean {
    if (!this.isOpen) return false;
    if (e.code === 'Escape') this.close();
    else if (e.code === 'Enter' && document.activeElement === document.body) this.tear();
    return true;
  }

  private wait(ms: number, then: () => void): void {
    this.later.push(window.setTimeout(then, ms));
  }

  private stop(): void {
    this.later.forEach((t) => clearTimeout(t));
    this.later = [];
  }

  /** The one that lies there, and not half of the last one, which may still be falling. */
  private get top(): HTMLElement | null {
    return this.table.querySelector<HTMLElement>(':scope > .sheet');
  }

  /** Puts the letter, or the next copy of it, on the table. */
  private lay(): void {
    const { a } = this.d;
    const m = this.mail!;
    const sheet = this.paper();
    this.table.append(sheet);
    this.bar.replaceChildren(keyed(button(TEAR[this.copy], () => this.tear(), '.go'), menuKey('Enter')));
    a.click('on-paper');
    const sum = sheet.querySelector<HTMLElement>('.sum b')!;
    const all = m.before + m.today;
    // The first time one may watch it grow.
    if (!this.copy) {
      sum.textContent = money(m.before);
      this.wait(AT.sum, () => {
        count(sum, m.before, all, AT.run);
        a.click('till');
      });
    }
    this.wait(this.copy ? 240 : AT.stamp, () => {
      sheet.classList.add('stamped');
      a.click('stamp');
    });
  }

  private paper(): HTMLElement {
    const m = this.mail!;
    const s = senderOf(m);
    const line = (what: string, price: number, cls = ''): string => `<p class="charge ${cls}"><span>${esc(what)}</span><i></i><b>${price ? money(price) : 'free'}</b></p>`;
    const most = short();
    const shown = this.whole || m.lines.length <= most + 1 ? m.lines : m.lines.slice(0, most);
    const rest = m.lines.slice(shown.length);
    const stamp = this.copy ? s.stamps.copies[this.copy - 1] : m.won ? s.stamps.won : s.stamps.lost;
    const sheet = el(`div.sheet.${m.from}.copy${this.copy}`);
    sheet.innerHTML =
      `<header>${icon(s.sign)}<b>${esc(s.name)}</b><small>${esc(s.desk)}</small></header>` +
      `<div class="words"><h2>${esc(headOf(m))}</h2><p>${esc(nthOf(s.opens, m))}</p></div>` +
      `<div class="list">${shown.map((c) => line(`${c.n} × ${c.what}`, c.n * c.price)).join('')}</div>` +
      `<div class="sums">${m.before ? line('Today', m.today) + line('Still open', m.before) : ''}${line('You owe us', m.before + m.today, 'sum')}</div>` +
      `<div class="signed"><p>${esc(remarkOn(m))}</p><i class="ink">${esc(stamp)}</i></div>` +
      `<footer><span>${esc(nthOf(s.prints, m))}</span><span>Do not fold, burn or tear.</span></footer>`;
    if (rest.length) {
      const more = el('button.more', { click: () => this.unfold() });
      const things = rest.reduce((n, c) => n + c.n, 0);
      more.innerHTML = line(`and ${things} more ${things > 1 ? 'things' : 'thing'}`, rest.reduce((n, c) => n + c.n * c.price, 0));
      sheet.querySelector('.list')!.append(more);
    }
    return sheet;
  }

  private unfold(): void {
    if (this.busy) return;
    this.whole = true;
    this.d.a.click('on-paper');
    const old = this.top!;
    const sheet = this.paper();
    sheet.classList.add('still', ...(old.classList.contains('stamped') ? ['stamped'] : []));
    sheet.style.animation = 'none';
    old.replaceWith(sheet);
  }

  /** Down the middle, and both halves fall. There is another one under it, twice. */
  private tear(): void {
    const sheet = this.top;
    if (!sheet || this.busy) return;
    const { a } = this.d;
    const m = this.mail!;
    this.stop();
    this.busy = true;
    const edge = Array.from({ length: TEETH.many + 1 }, (_, i) => `${(50 + (Math.random() - 0.5) * 2 * TEETH.far + Math.sin(i * 0.7) * 1.4).toFixed(2)}% ${((i / TEETH.many) * 100).toFixed(2)}%`);
    const halves = [-1, 1].map((side) => {
      const half = sheet.cloneNode(true) as HTMLElement;
      half.classList.add('still');
      half.style.clipPath = `polygon(${side < 0 ? '0% 0%' : '100% 0%'}, ${edge.join(', ')}, ${side < 0 ? '0% 100%' : '100% 100%'})`;
      return el(`div.half`, { style: `--side:${side}` }, half);
    });
    const { scrollTop } = sheet;
    // The sum may still have been running.
    halves.forEach((h) => (h.querySelector('.sum b')!.textContent = money(m.before + m.today)));
    sheet.replaceWith(...halves);
    halves.forEach((h) => (h.firstElementChild!.scrollTop = scrollTop));
    // The paper itself makes no sound that is loud enough: cloth under it does.
    for (const s of ['rip', 'on-paper', 'on-clothes']) a.click(s);
    const v = senderOf(m).voice;
    if (v) void a.talk(v.who, v.torn[this.copy]);
    this.copy++;
    setTimeout(() => halves.forEach((h) => h.remove()), AT.fall + 200);
    this.wait(this.copy < TEAR.length ? 330 : AT.fall, () => {
      this.busy = false;
      if (this.copy < TEAR.length) return this.lay();
      m.torn = true;
      this.close();
      this.d.toast('Torn up three times. It still counts.');
      this.done();
    });
  }
}
