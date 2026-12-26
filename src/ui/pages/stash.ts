import { LobbyView } from '../../engine/lobby';
import { bestOffer, offerFor, sell } from '../../systems/hideoutData';
import { BOOK, calls } from '../../systems/scrapbook';
import { needName } from '../../systems/needs';
import { cells, onFloor, pack, POUCH_COLS, POUCH_ROWS, STASH_COLS, tidy } from '../../systems/stashGrid';
import { spared, spareFor } from '../../systems/stars';
import { floorOf, stashRows } from '../../systems/works';
import { LootItem } from '../../types/game';
import { press } from '../caps';
import { el, esc, money } from '../dom';
import { button, grid, picture } from '../parts';
import { Desk, Page } from './desk';
import { Scrapbook, share, showAll } from './scrapbook';
import { next } from './works';

/** What was carried home, on its shelves, the pocket that nobody can take, and the album of all that ever came home. */
export class StashPage implements Page {
  private chosen: string | null = null;
  private album: Scrapbook;
  private inAlbum = false;
  /** The page of the album that somebody asked for from outside. */
  private asked: string | null = null;
  /** The title comes in with the page, not again with the other view. */
  private moving = true;

  constructor(private d: Desk) {
    this.album = new Scrapbook(d);
  }

  /** The next time the page opens, the album lies on it. */
  public wants(page: string): void {
    this.asked = page;
  }

  public enter(): void {
    this.chosen = null;
    this.moving = true;
    this.inAlbum = this.asked !== null;
    if (this.asked !== null) this.album.open(this.asked);
    this.asked = null;
  }

  public view(): LobbyView {
    return this.inAlbum ? this.album.view() : 'stash';
  }

  public arrow(dir: 1 | -1): void {
    if (this.inAlbum) this.album.turn(dir);
  }

  public draw(): HTMLElement {
    const page = this.inAlbum ? this.album.draw(this.head()) : this.shelves();
    this.moving = false;
    return page;
  }

  /** Two titles side by side: the shelves and the album. */
  private head(): HTMLElement {
    const { a } = this.d;
    const p = a.profile();
    const used = cells(p.stash);
    const room = STASH_COLS * stashRows(p);
    const tab = (album: boolean, title: string, dot = false): HTMLElement => {
      const b = el(`button${album === this.inAlbum ? '.on' : ''}`, { 'data-view': album ? 'album' : 'shelves', click: () => {
        if (album === this.inAlbum) return;
        a.click(album ? 'ui' : 'back');
        this.inAlbum = album;
        this.chosen = null;
        if (album) this.album.open();
        this.d.step(album ? 1 : -1);
      } });
      if (this.inAlbum && !album) b.dataset.back = '';
      b.innerHTML = `<h2><span>${title}</span></h2>${dot ? '<u></u>' : ''}`;
      return b;
    };
    const full = !this.inAlbum && used >= room;
    return el(
      `header.head.views${this.moving ? '' : '.still'}`,
      {},
      el('i.mk'),
      tab(false, 'STASH'),
      tab(true, 'ALBUM', !this.inAlbum && BOOK.some((x) => calls(p, x))),
      el(`span.room${full ? '.warn' : ''}`, {}, this.inAlbum ? share(p) : `${used} / ${room}`)
    );
  }

  private shelves(): HTMLElement {
    const { a } = this.d;
    const p = a.profile();
    const item = [...p.stash, ...p.securePouch].find((i) => i.id === this.chosen) ?? null;
    const tap = (i: LootItem): void => {
      a.click();
      this.chosen = this.chosen === i.id ? null : i.id;
      this.d.draw();
    };
    const rows = stashRows(p);
    const floor = floorOf(p);
    // What a star keeps back is not sold with the rest.
    const kept = spared(p);
    const goes = p.stash.filter((i) => !kept.has(i.id));
    const all = offerFor(p, goes);
    const star = (i: LootItem): boolean => kept.has(i.id);
    const opts = { chosen: this.chosen, onTap: tap, star };
    return el(
      'section.page.full.stash',
      {},
      this.head(),
      el(
        'div.scroll.cols',
        {},
        el(
          'div.shelves',
          {},
          grid(p.stash.filter((i) => !onFloor(i, rows)), STASH_COLS, rows, opts),
          floor.length ? el('h3', {}, 'ON THE FLOOR') : null,
          floor.length ? el('p.hint', {}, 'No shelf is free for this. When you go down again, Henk sweeps it up and sells it for half.') : null,
          floor.length ? grid(floor.map((i) => ({ ...i, gy: i.gy! - rows })), STASH_COLS, Math.max(...floor.map((i) => i.gy! - rows + (i.rotated ? i.w : i.h))), { ...opts, cls: '.floor' }) : null,
          next(this.d, 'stash', () => this.d.plan('stash'))
        ),
        el(
          `div.sidebar${item ? '.open' : ''}`,
          {},
          el('h3', {}, 'INNER POCKET'),
          el('div.pocket', {}, grid(p.securePouch, POUCH_COLS, POUCH_ROWS, opts), item ? null : el('p.hint', {}, 'What is in here stays yours, whatever happens below.')),
          this.about(item)
        )
      ),
      el(
        'footer',
        {},
        button('TIDY UP', () => {
          p.stash = tidy(p.stash, STASH_COLS, rows);
          a.click();
          a.changed();
          this.d.draw();
        }, '', 'broom'),
        goes.length
          ? button(`${goes.length < p.stash.length ? 'SELL THE REST' : 'SELL ALL'} FOR ${money(all)}`, () => {
              const n = sell(p, goes.map((i) => i.id));
              this.chosen = null;
              a.click('rare');
              a.changed();
              this.d.toast(`Sold for ${money(n)} tokens`, 'good');
              this.d.draw();
            }, '.go', 'token')
          : null
      )
    );
  }

  private about(item: LootItem | null): HTMLElement {
    const { a } = this.d;
    const p = a.profile();
    if (!item) return el('div.about.empty', {}, el('p.hint', {}, p.stash.length ? `${press(true)} something to see what it is worth.` : 'Nothing here yet. What you carry home goes on these shelves.'));
    const inPocket = p.securePouch.some((i) => i.id === item.id);
    const o = bestOffer(p, item);
    const goals = spareFor(p, item);
    const box = el(`div.about.${item.rarity}`);
    box.innerHTML = `<b>${esc(item.name)}</b><small>${esc(needName(item.category).toUpperCase())}</small><p>${esc(item.description)}</p>`;
    box.prepend(picture(item, () => showAll(this.d, [...p.stash, ...p.securePouch], item)));
    box.append(
      el(
        'div.acts',
        {},
        button(`SELL ${money(o.price)}`, () => {
          sell(p, [item.id]);
          this.chosen = null;
          a.click('scrap');
          a.changed();
          this.d.draw();
        }, '.go'),
        button(inPocket ? 'SHELF' : 'POCKET', () => {
          const to = inPocket ? pack([...p.stash, item], STASH_COLS, stashRows(p)) : pack([...p.securePouch, item], POUCH_COLS, POUCH_ROWS);
          if (!to) return a.click('deny');
          if (inPocket) {
            p.securePouch = p.securePouch.filter((i) => i.id !== item.id);
            p.stash = to;
          } else {
            p.stash = p.stash.filter((i) => i.id !== item.id);
            p.securePouch = to;
          }
          a.click();
          a.changed();
          this.d.draw();
        })
      ),
      el('p.who', {}, `${o.trader.name} pays the most.`),
      goals.length ? el('p.who.for', {}, `You need it for: ${goals.join(', ')}.`) : ''
    );
    return box;
  }
}
