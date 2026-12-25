import { LootRarity } from '../types/game';
import './closeup.css';
import { el, esc } from './dom';
import { Stretch } from './finds';
import { button } from './parts';
import { ui } from './scale';

/** Something to look at closely. */
export interface CloseUp {
  /** Its shape: so many wide, so many high. */
  w: number;
  h: number;
  /** The picture that is there at once, as HTML. */
  quick: string;
  /** A larger one, fetched when somebody looks. */
  sharp?: () => Promise<Stretch | null>;
  /** Nothing but its outline may be seen. */
  dark?: boolean;
  rarity?: LootRarity;
  /** Over the title: what it is. */
  kind: string;
  title: string;
  text: string;
  /** Written by hand. */
  hand?: boolean;
  /** What else there is to know: a word and a number. */
  facts?: [string, string][];
}

/** How far it can be turned, in degrees, and how far a finger goes for one degree. */
const TURN = { x: 17, y: 30, pull: 5.5 };
/** What counts as a swipe: so far, and in no more than so many milliseconds. */
const SWIPE = { far: 46, long: 420 };
const within = (v: number, most: number): number => Math.max(-most, Math.min(most, v));

/** One thing, as large as the screen allows, and the next with a swipe. A finger or the mouse turns it a little. */
export class CloseUps {
  public readonly root = el('div.closeup', { hidden: true, role: 'dialog', 'aria-label': 'Close-up' });
  private stage = el('div.show');
  private words = el('div.words');
  private count = el('span');
  private bar: HTMLElement;
  private list: CloseUp[] = [];
  private at = 0;
  private from: { id: number; x: number; y: number; t: number } | null = null;

  constructor(private click: (kind?: string) => void) {
    const arrow = (dir: 1 | -1): HTMLElement => {
      const b = button('', () => this.step(dir), '.x', dir > 0 ? 'right' : 'left');
      b.setAttribute('aria-label', dir > 0 ? 'Next' : 'Previous');
      return b;
    };
    this.bar = el('div.pager', {}, arrow(-1), this.count, arrow(1));
    this.root.append(this.stage, this.words, this.bar, button('', () => this.close(), '.x.shut', 'x'));
    this.root.addEventListener('pointerdown', (e) => {
      if ((e.target as Element).closest('button') || !e.isPrimary) return;
      this.from = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
      this.root.setPointerCapture(e.pointerId);
      this.root.classList.add('held');
    });
    this.root.addEventListener('pointermove', (e) => {
      const { from } = this;
      if (from && e.pointerId === from.id) this.turn((e.clientX - from.x) / ui.k / TURN.pull, (e.clientY - from.y) / ui.k / TURN.pull);
      // The mouse does it by itself: the thing looks where the arrow is.
      else if (!from && e.pointerType === 'mouse') this.turn((e.clientX / ui.k / ui.w - 0.5) * 34, (e.clientY / ui.k / ui.h - 0.5) * 20);
    });
    const up = (e: PointerEvent): void => {
      const { from } = this;
      if (!from || e.pointerId !== from.id) return;
      this.from = null;
      this.root.classList.remove('held');
      this.turn(0, 0);
      if (e.type === 'pointercancel') return;
      const dx = (e.clientX - from.x) / ui.k;
      const dy = (e.clientY - from.y) / ui.k;
      const quick = performance.now() - from.t < SWIPE.long;
      if (Math.hypot(dx, dy) < 7) {
        // Beside it: that is enough of it.
        const on = document.elementFromPoint(e.clientX, e.clientY);
        if (!on?.closest('.thing, .words')) this.close();
      } else if (quick && Math.abs(dx) > SWIPE.far && Math.abs(dx) > 1.3 * Math.abs(dy)) this.step(dx < 0 ? 1 : -1);
      else if (quick && dy > SWIPE.far && dy > 1.3 * Math.abs(dx)) this.close();
    };
    this.root.addEventListener('pointerup', up);
    this.root.addEventListener('pointercancel', up);
  }

  public get isOpen(): boolean {
    return !this.root.hidden;
  }

  public open(list: CloseUp[], at: number): void {
    if (!list.length) return;
    this.list = list;
    this.at = within(at, list.length - 1);
    this.bar.hidden = list.length < 2;
    this.root.hidden = false;
    this.click('ui');
    this.draw(0);
  }

  public close(): void {
    if (!this.isOpen) return;
    this.root.hidden = true;
    this.click('back');
  }

  /** Esc closes it, the arrows go on. While it is open, no key is for the page behind it. */
  public key(e: KeyboardEvent): boolean {
    if (!this.isOpen) return false;
    if (e.code === 'Escape') this.close();
    else if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') this.step(e.code === 'ArrowRight' ? 1 : -1);
    return true;
  }

  private step(dir: 1 | -1): void {
    const { length } = this.list;
    if (length < 2) return;
    this.at = (this.at + dir + length) % length;
    this.click('ui');
    this.draw(dir);
  }

  private turn(x: number, y: number): void {
    const s = this.stage.style;
    s.setProperty('--ry', within(x, TURN.y).toFixed(2));
    s.setProperty('--rx', within(-y, TURN.x).toFixed(2));
  }

  private draw(dir: 1 | -1 | 0): void {
    const c = this.list[this.at];
    this.root.className = `closeup ${c.rarity ?? 'common'}${c.dark ? ' dark' : ''}`;
    this.root.style.setProperty('--dir', String(dir));
    const pic = el('div.pic');
    pic.innerHTML = c.quick;
    this.stage.replaceChildren(el('i.beam'), el('i.rays'), el('div.thing', { style: `--w:${c.w};--h:${c.h}` }, el('div.turner', {}, el('div.sways', {}, pic))));
    this.words.innerHTML = `<small>${esc(c.kind)}</small><h2>${esc(c.title)}</h2><p${c.hand ? ' class="hand"' : ''}>${esc(c.text)}</p>`;
    if (c.facts?.length) {
      const box = el('div.known');
      box.innerHTML = c.facts.map(([what, much]) => `<span>${esc(what)}<b>${esc(much)}</b></span>`).join('');
      this.words.append(box);
    }
    this.count.textContent = `${this.at + 1} / ${this.list.length}`;
    void c.sharp?.().then((s) => {
      if (!s || !pic.isConnected) return;
      const look = (of: string): string => `${of}-image:url("${s.url}");${of}-size:${s.size};${of}-position:${s.at}`;
      pic.append(el('i.big', { style: look('background') }));
      if (!c.dark) pic.append(el('i.gloss', { style: `${look('-webkit-mask')};${look('mask')}` }));
      // The small one stays until the large one is surely on the screen.
      setTimeout(() => pic.firstElementChild?.remove(), 160);
    });
  }
}
