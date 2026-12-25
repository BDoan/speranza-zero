import { LobbyView } from '../../engine/lobby';
import { bestOffer, CATEGORY_NAME, offerFor, sell } from '../../systems/hideoutData';
import { cells, normalizeGridItems, pack, POUCH_COLS, POUCH_ROWS, STASH_COLS, STASH_ROWS } from '../../systems/stashGrid';
import { LootItem } from '../../types/game';
import { press } from '../caps';
import { el, esc, money } from '../dom';
import { show } from '../finds';
import { button, grid } from '../parts';
import { Desk, head, Page } from './desk';

/** What was carried home, on its shelves, and the pocket that nobody can take. */
export class StashPage implements Page {
  private chosen: string | null = null;

  constructor(private d: Desk) {}

  public enter(): void {
    this.chosen = null;
  }

  public view(): LobbyView {
    return 'stash';
  }

  public draw(): HTMLElement {
    const { a } = this.d;
    const p = a.profile();
    const item = [...p.stash, ...p.securePouch].find((i) => i.id === this.chosen) ?? null;
    const tap = (i: LootItem): void => {
      a.click();
      this.chosen = this.chosen === i.id ? null : i.id;
      this.d.draw();
    };
    const all = offerFor(p, p.stash);
    const used = cells(p.stash);
    const room = STASH_COLS * STASH_ROWS;
    return el(
      'section.page.full.stash',
      {},
      head('STASH', el(`span.room${used >= room ? '.warn' : ''}`, {}, `${used} / ${room}`)),
      el(
        'div.scroll.cols',
        {},
        grid(p.stash, STASH_COLS, STASH_ROWS, { chosen: this.chosen, onTap: tap }),
        el(
          `div.sidebar${item ? '.open' : ''}`,
          {},
          el('h3', {}, 'INNER POCKET'),
          el('div.pocket', {}, grid(p.securePouch, POUCH_COLS, POUCH_ROWS, { chosen: this.chosen, onTap: tap }), item ? null : el('p.hint', {}, 'What is in here stays yours, whatever happens below.')),
          this.about(item)
        )
      ),
      el(
        'footer',
        {},
        button('TIDY UP', () => {
          p.stash = pack(p.stash, STASH_COLS, STASH_ROWS) ?? normalizeGridItems(p.stash, STASH_COLS, STASH_ROWS);
          a.click();
          a.changed();
          this.d.draw();
        }, '', 'broom'),
        p.stash.length
          ? button(`SELL ALL FOR ${money(all)}`, () => {
              const n = sell(p, p.stash.map((i) => i.id));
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
    const box = el(`div.about.${item.rarity}`);
    box.innerHTML = `<i></i><b>${esc(item.name)}</b><small>${esc(CATEGORY_NAME[item.category].toUpperCase())}</small><p>${esc(item.description)}</p>`;
    show(box.querySelector('i')!, item);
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
          const to = inPocket ? pack([...p.stash, item], STASH_COLS, STASH_ROWS) : pack([...p.securePouch, item], POUCH_COLS, POUCH_ROWS);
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
      el('p.who', {}, `${o.trader.name} pays the most.`)
    );
    return box;
  }
}
