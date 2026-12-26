import { GAME } from '../config/names';
import type { FreeArea } from '../engine/glide';
import { freeKit } from '../systems/armory';
import { Homecoming } from '../systems/saveGame';
import { Mail } from '../systems/mail';
import { BOOK, calls } from '../systems/scrapbook';
import { cells, STASH_COLS } from '../systems/stashGrid';
import { within } from '../systems/stars';
import { stashRows } from '../systems/works';
import type { Part } from '../world/base';
import { menuKey } from './caps';
import { CloseUp, CloseUps } from './closeup';
import { el, esc, money } from './dom';
import { icon } from './icons';
import { Letters } from './mail';
import { count, replay, swap } from './motion';
import { AfterPage } from './pages/after';
import { Desk, HomeActions, Page, Tab } from './pages/desk';
import { GearPage } from './pages/gear';
import { OptionsPage } from './pages/options';
import { RaidPage } from './pages/raid';
import { StashPage } from './pages/stash';
import { ready, TownPage } from './pages/town';
import { button, fades } from './parts';
import { placeOf, ui } from './scale';

export type { CloudState, HomeActions, Tab } from './pages/desk';

const TABS: [Tab, string, string][] = [
  ['raid', 'RAID', 'lift'],
  ['gear', 'GEAR', 'gun'],
  ['stash', 'STASH', 'stash'],
  ['town', 'BASE', 'home']
];
const ORDER: Tab[] = ['raid', 'gear', 'stash', 'town', 'settings'];
/** The keys that turn to the tab before and after, where the left hand lies anyway. */
const TURN = ['KeyQ', 'KeyE'];

/** Moves a long list so that the chosen piece, or what can be done with a thing, is clear of its faded edges. */
function follow(sheet: HTMLElement, behavior: ScrollBehavior): void {
  const list = sheet.querySelector<HTMLElement>('.scroll');
  const on = list?.querySelector<HTMLElement>('.slap.on') ?? list?.querySelector<HTMLElement>('.slap') ?? list?.querySelector<HTMLElement>('.piece.on, .plan.on, .sticker.on, .about .acts');
  if (!list || !on) return;
  const a = placeOf(list);
  const b = placeOf(on);
  const edge = Math.min(34, Math.max(0, (a.h - b.h) / 2));
  const low = b.y + b.h - (a.y + a.h - edge);
  const high = b.y - (a.y + edge);
  // Of what is taller than the list, the beginning is seen.
  if (low > 0) list.scrollBy({ top: Math.min(low, Math.max(0, b.y - a.y)), behavior });
  else if (high < 0) list.scrollBy({ top: high, behavior });
}

/** How a page is drawn: with movement from a side, straight in, or in place because only something on it changed. */
type How = 1 | -1 | 0 | 'same';

/** Everything between raids: the bars above and below, and the page between them. */
export class Home implements Desk {
  public readonly root = el('div.home', { hidden: true });
  private tab: Tab = 'raid';
  private bar = el('header.bar-top');
  private nav = el('nav');
  private car = el('div.car');
  private turns = TURN.map((_, n) => el(`i.turn${n ? '.next' : ''}`));
  private main = el('main');
  /** Between the plates: here a finger turns what the camera shows. */
  public readonly touch = el('div.spinner');
  private toastBox = el('div.toasts');
  private purse = el('b');
  private shownTokens = -1;
  private pages: Record<Tab, Page>;
  private raid: RaidPage;
  private gear = new GearPage(this);
  private stash = new StashPage(this);
  private town = new TownPage(this);
  private after_: AfterPage;
  private near: CloseUps;
  private mail = new Letters(this);
  private isAfter = false;

  constructor(
    parent: HTMLElement,
    public a: HomeActions
  ) {
    this.raid = new RaidPage(this);
    this.after_ = new AfterPage(this, (t) => {
      a.click();
      this.show(t);
    }, () => {
      this.isAfter = false;
      a.deploy(this.raid.weather, this.raid.mode);
    });
    this.pages = { raid: this.raid, gear: this.gear, stash: this.stash, town: this.town, settings: new OptionsPage(this) };
    this.near = new CloseUps((kind) => a.click(kind));
    this.frame();
    this.root.append(this.touch, el('div.scrim'), this.main, this.bar, this.nav, this.toastBox, this.near.root, this.mail.root);
    parent.append(this.root);
    let last: [number, number] | null = null;
    this.touch.addEventListener('pointerdown', (e) => {
      last = [e.clientX, e.clientY];
      this.touch.setPointerCapture(e.pointerId);
    });
    this.touch.addEventListener('pointermove', (e) => {
      if (last === null) return;
      this.a.drag((e.clientX - last[0]) / ui.k, (e.clientY - last[1]) / ui.k);
      last = [e.clientX, e.clientY];
    });
    const up = (): void => void (last = null);
    this.touch.addEventListener('pointerup', up);
    this.touch.addEventListener('pointercancel', up);
    // After a click no button keeps the focus, so that Enter is free for the page.
    this.root.addEventListener('click', (e) => {
      if (e.detail && ui.device === 'mouse') (document.activeElement as HTMLElement | null)?.blur();
    });
    window.addEventListener('keydown', (e) => this.key(e));
  }

  /** The menus with a keyboard: Q and E go from tab to tab, the arrows from leaf to leaf, Esc goes back, and Enter presses the big button. */
  private key(e: KeyboardEvent): void {
    if (!this.visible || this.root.matches('.waiting') || e.repeat || e.ctrlKey || e.altKey || e.metaKey || this.root.querySelector('.asking') || this.near.key(e) || this.mail.key(e)) return;
    const press = (what: string): boolean => {
      const b = this.main.querySelector<HTMLElement>(`.page:not(.out) ${what}`);
      b?.click();
      return !!b;
    };
    if (this.walking && e.code !== 'Escape') return;
    const turn = this.isAfter ? -1 : TURN.indexOf(e.code);
    if (turn >= 0) {
      const at = TABS.findIndex((t) => t[0] === this.tab) + (turn ? 1 : -1);
      // From the settings both keys lead back.
      this.a.click();
      this.go(this.tab === 'settings' ? 'raid' : TABS[(at + TABS.length) % TABS.length][0]);
    } else if (e.code === 'Escape') {
      // First out of a page inside a page, or a thing is let go. After a raid one of them is always chosen.
      if (press('.back, [data-back]') || (!this.isAfter && press('.tile.chosen'))) return;
      this.a.click('back');
      this.go(this.tab === 'raid' && !this.isAfter ? 'settings' : 'raid');
    } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      if (!this.isAfter) this.pages[this.tab].arrow?.(e.code === 'ArrowRight' ? 1 : -1);
    } else if (e.code === 'Enter' && document.activeElement === document.body) press('.btn.enter');
  }

  /** The lifter walks about in the base: thumbs and keys are for that. */
  public get walking(): boolean {
    return this.visible && !this.isAfter && !!this.pages[this.tab].walks && !this.near.isOpen && !this.mail.isOpen;
  }

  /** Every frame. */
  public tick(): void {
    if (this.visible && !this.isAfter) this.pages[this.tab].tick?.();
  }

  public press(n: number): void {
    this.pages[this.tab].press?.(n);
  }

  /** The two bars. They stay; only what they say changes. */
  private frame(): void {
    const mark = el('div.mark');
    mark.innerHTML = `<i class="mk"></i><b>${GAME.title}</b>`;
    const purse = el('div.purse');
    purse.innerHTML = icon('token');
    purse.append(this.purse);
    const dials = button('', () => {
      this.a.click();
      this.go(this.tab === 'settings' ? 'raid' : 'settings');
    }, '.x.dials', 'cog');
    dials.setAttribute('aria-label', 'Settings');
    this.bar.append(mark, purse, dials);
    this.car.innerHTML = `<div class="hang"><svg viewBox="0 0 60 62" aria-hidden="true"><path class="arm" d="M30 3v9M30 11 19 24M30 11l11 13"/><path class="wheel" d="M22 1h16v5H22z"/><rect class="body" x="3" y="22" width="54" height="38" rx="7"/><path class="sill" d="M3 52h54v3H3z"/></svg><span></span></div>`;
    this.nav.append(el('i.rope'), this.car, ...this.turns);
    for (const [id, label, ico] of TABS) {
      const b = el('button', { 'data-tab': id, click: () => {
        if (this.tab === id && !this.isAfter) return this.again(id);
        this.a.click();
        this.go(id);
      } });
      b.innerHTML = `${icon(ico)}<span>${label}</span><u hidden></u>`;
      this.nav.append(b);
    }
  }

  /** A tap on the tab that is open goes back to its beginning. */
  private again(id: Tab): void {
    this.a.click();
    this.pages[id].enter?.();
    this.draw();
  }

  public look(list: CloseUp[], at: number): void {
    this.near.open(list, at);
  }

  public letter(m: Mail, done: () => void): void {
    this.mail.open(m, done);
  }

  public album(page = ''): void {
    this.a.click();
    this.stash.wants(page);
    if (this.isAfter) this.show('stash');
    else this.go('stash');
  }

  public board(): void {
    this.town.wants('tasks');
    if (this.isAfter) this.show('town');
    else this.go('town');
  }

  public plan(part: Part): void {
    this.town.wants(part);
    this.go('town');
  }

  public closet(): void {
    this.a.click();
    this.gear.wants('clothes');
    this.go('gear');
  }

  /** Comes up over the picture. */
  public show(tab: Tab = this.tab): void {
    this.root.classList.remove('waiting');
    this.root.hidden = false;
    this.isAfter = false;
    this.main.replaceChildren();
    this.tab = tab;
    this.pages[tab].enter?.();
    replay(this.root, 'opening');
    this.paint(0);
  }

  /** Lays the page out unseen, so that the camera knows where to go. */
  public wait(tab: Tab): void {
    this.show(tab);
    this.root.classList.add('waiting');
  }

  public hide(): void {
    this.root.hidden = true;
  }

  public get visible(): boolean {
    return !this.root.hidden;
  }

  public go(tab: Tab): void {
    const dir = ORDER.indexOf(tab) >= ORDER.indexOf(this.tab) ? 1 : -1;
    this.isAfter = false;
    this.tab = tab;
    this.pages[tab].enter?.();
    this.paint(dir);
  }

  public step(dir: 1 | -1): void {
    this.paint(dir);
  }

  public draw(): void {
    this.paint('same');
  }

  /** Draws again what is there, as after a cloud save came in or the phone was folded. */
  public refresh(): void {
    if (this.visible) this.paint('same');
  }

  /** What came of the raid. */
  public after(h: Homecoming): void {
    this.root.classList.remove('waiting');
    this.root.hidden = false;
    this.after_.open(h);
    this.isAfter = true;
    this.tab = 'raid';
    this.main.replaceChildren();
    replay(this.root, 'opening');
    this.paint(0);
  }

  public toast(text: string, kind: 'info' | 'good' | 'bad' = 'info'): void {
    const t = el(`div.${kind}`, {}, text);
    this.toastBox.append(t);
    while (this.toastBox.children.length > 2) this.toastBox.firstElementChild!.remove();
    setTimeout(() => t.classList.add('off'), 2800);
    setTimeout(() => t.remove(), 3100);
  }

  /** A question that has to be answered before anything else. */
  public ask(title: string, text: string, answers: { label: string; sub: string }[], done: (n: number) => void): void {
    this.root.querySelector('.asking')?.remove();
    const list = answers.map((a, n) => {
      const b = el('button.piece', { 'data-answer': n, click: () => {
        this.a.click('equip');
        box.remove();
        done(n);
      } });
      b.innerHTML = `<span>${esc(a.label)}<small>${esc(a.sub)}</small></span>${icon('right')}`;
      return b;
    });
    const box = el('div.asking', {}, el('section.panel', {}, el('header', {}, el('i.mk'), el('h2', {}, title)), el('div.stack', {}, el('p.hint', {}, text), ...list)));
    this.root.append(box);
  }

  /** Where the figure can stand, for the camera: in pixels of the page. A note about them lies below. */
  public stage(): FreeArea {
    const { x, y, w, h } = this.free();
    const note = this.main.querySelector<HTMLElement>('.page:not(.out) > .exhibit');
    const { k } = ui;
    return { x: x * k, y: y * k, w: w * k, h: (h - (note ? note.offsetHeight + 12 : 0)) * k };
  }

  /** The same in pixels of the interface. */
  public free(): FreeArea {
    const { w, h } = ui;
    const page = this.main.querySelector<HTMLElement>('.page:not(.out)');
    // A narrow page of the album leaves its title above whoever stands there.
    const top = this.bar.offsetHeight + (page?.querySelector<HTMLElement>('.beside > .views')?.offsetHeight ?? 0);
    const low = this.nav.hidden ? h : Math.max(h * 0.5, this.nav.offsetTop || h);
    if (!page) return { x: 0, y: top, w, h: low - top };
    // Its place on the page, not where it is while it slides in.
    const x = page.offsetLeft;
    const y = page.offsetTop;
    if (page.classList.contains('full')) return { x: 0, y: top, w, h: low - top };
    if (page.offsetWidth > w * 0.8) return { x: 0, y: top, w, h: Math.max(90, y - top) };
    const rail = page.querySelector<HTMLElement>('.doorplates, .marks');
    const from = rail ? rail.offsetLeft + rail.offsetWidth : 0;
    return { x: from, y: top, w: Math.max(80, x - from), h: low - top };
  }

  private paint(how: How): void {
    const page: Page = this.isAfter ? this.after_ : this.pages[this.tab];
    const keep = this.main.querySelector('.page:not(.out) .scroll')?.scrollTop ?? 0;
    this.root.dataset.tab = this.isAfter ? 'after' : this.tab;
    const p = this.a.profile();
    this.a.view(page.view());
    this.a.dress(page.kit?.() ?? (p.hideout.kit === 'own' ? p.loadout : freeKit()));
    const sheet = page.draw();
    this.root.dataset.size = sheet.classList.contains('full') ? 'full' : sheet.classList.contains('broad') ? 'broad' : 'side';
    if (how === 'same') {
      this.main.replaceChildren(sheet);
      const s = sheet.querySelector<HTMLElement>('.scroll');
      if (s) s.scrollTop = keep;
    } else swap(this.main, sheet, how);
    follow(sheet, how === 'same' ? 'smooth' : 'instant');
    fades(sheet.querySelector<HTMLElement>('.scroll') ?? sheet.querySelector<HTMLElement>('.rows'));
    this.bars();
  }

  /** Brings the two bars up to date; the little cabin rides to the open tab. */
  private bars(): void {
    const p = this.a.profile();
    if (this.shownTokens < 0) this.purse.textContent = money(p.credits);
    else if (this.shownTokens !== p.credits) {
      count(this.purse, this.shownTokens, p.credits);
      replay(this.purse.parentElement!, p.credits > this.shownTokens ? 'more' : 'less');
    }
    this.shownTokens = p.credits;
    this.bar.querySelector('.dials')!.classList.toggle('on', this.tab === 'settings' && !this.isAfter);
    this.nav.hidden = this.isAfter;
    if (this.isAfter) return;
    const dots: Partial<Record<Tab, boolean>> = { stash: cells(p.stash) >= STASH_COLS * stashRows(p) || BOOK.some((x) => calls(p, x)), town: ready(p) > 0 || within(p) };
    let to: HTMLElement | null = null;
    this.turns.forEach((t, n) => (t.innerHTML = menuKey(TURN[n])));
    for (const b of this.nav.querySelectorAll<HTMLElement>('button')) {
      const on = b.dataset.tab === this.tab;
      if (on) to = b;
      b.classList.toggle('on', on);
      b.querySelector<HTMLElement>('u')!.hidden = !dots[b.dataset.tab as Tab];
    }
    // It hangs where the icon of the open tab was. For the settings it rides off the screen.
    const from = placeOf(this.nav).x;
    const ic = to?.querySelector('.ic');
    const at = ic && placeOf(ic);
    const x = (at ? at.x + at.w / 2 : ui.w + 60) - from;
    const old = Number(this.car.dataset.x ?? x);
    this.car.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
    if (Math.abs(old - x) > 1) {
      this.car.style.setProperty('--way', x > old ? '1' : '-1');
      replay(this.car, 'riding');
    }
    this.car.dataset.x = String(x);
    const face = TABS.find((t) => t[0] === this.tab);
    if (face) this.car.querySelector('span')!.innerHTML = icon(face[2]);
  }
}
