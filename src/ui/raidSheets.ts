import { Raid, BAG_COLS, BAG_ROWS } from '../engine/raid';
import { LootItem } from '../types/game';
import { cells, POUCH_COLS, POUCH_ROWS } from '../systems/stashGrid';
import { LootBox } from '../world/loot';
import { el, esc, money } from './dom';
import { icon, lootIcon } from './icons';
import { button, fades, grid, row } from './parts';
import { controlRows, SettingsActions, tunePanel } from './settings';

type Open = { kind: 'loot'; box: LootBox } | { kind: 'bag' } | { kind: 'pause' } | { kind: 'tune' } | null;

/** The sheets over the raid: what is in a case, what is in the bag, the pause menu. */
export class RaidSheets {
  private open: Open = null;
  private chosen: string | null = null;
  private seen = '';

  constructor(
    private host: HTMLElement,
    private raid: () => Raid | null,
    private act: SettingsActions & { pause(on: boolean): void; giveUp(): void }
  ) {}

  public get isOpen(): boolean {
    return this.open !== null;
  }

  public get isPaused(): boolean {
    return this.open?.kind === 'pause' || this.open?.kind === 'tune';
  }

  public close(): void {
    if (!this.open) return;
    const paused = this.isPaused;
    this.open = null;
    this.chosen = null;
    this.host.replaceChildren();
    if (paused) this.act.pause(false);
  }

  public loot(box: LootBox): void {
    this.open = { kind: 'loot', box };
    this.draw();
  }

  public bag(): void {
    if (this.open?.kind === 'bag') return this.close();
    this.chosen = null;
    this.open = { kind: 'bag' };
    this.act.click();
    this.draw();
  }

  public pause(): void {
    if (this.isPaused) return this.close();
    this.open = { kind: 'pause' };
    this.act.pause(true);
    this.act.click();
    this.draw();
  }

  /** Shuts the sheet of a case that is no longer within reach. */
  public update(): void {
    const r = this.raid();
    if (!r || !this.open) return;
    if (r.hud.closeAll && !this.isPaused) return this.close();
    if (this.open.kind === 'loot') {
      const b = this.open.box;
      if (b.pos.distanceTo(r.player.pos) > 3.3 || !r.player.alive) return this.close();
      const now = b.items.map((i) => i.id).join();
      if (now !== this.seen) this.draw();
    }
  }

  private draw(): void {
    const r = this.raid();
    const o = this.open;
    if (!r || !o) return;
    if (o.kind === 'loot') this.host.replaceChildren(this.lootSheet(r, o.box));
    else if (o.kind === 'bag') this.host.replaceChildren(this.bagSheet(r));
    else if (o.kind === 'pause') this.host.replaceChildren(this.pauseSheet(r));
    else
      this.host.replaceChildren(
        tunePanel(this.act, () => {
          this.open = { kind: 'pause' };
          this.act.click('back');
          this.draw();
        })
      );
    fades(this.host.querySelector<HTMLElement>('.rows'));
  }

  private room(r: Raid): HTMLElement {
    const n = cells(r.bag);
    const cap = BAG_COLS * BAG_ROWS;
    const s = el(`span.room${n >= cap ? '.full' : ''}`);
    s.innerHTML = `${icon('pack')}${n}/${cap}`;
    return s;
  }

  private lootSheet(r: Raid, b: LootBox): HTMLElement {
    this.seen = b.items.map((i) => i.id).join();
    const take = (i: LootItem): void => {
      r.take(b.id, i.id);
      if (!b.items.length) this.close();
      else this.draw();
    };
    const all = (): void => {
      // The most worth for the room first, in case the bag gets full.
      for (const i of [...b.items].sort((x, y) => y.value / (y.w * y.h) - x.value / (x.w * x.h))) r.take(b.id, i.id);
      if (!b.items.length) this.close();
      else this.draw();
    };
    return el(
      'section.panel.loot',
      {},
      el('header', {}, el('h2', {}, b.label), this.room(r), button('', () => this.close(), '.x', 'x')),
      el('div.rows', {}, ...(b.items.length ? b.items.map((i) => row(i, take)) : [el('p.note', {}, 'Empty.')])),
      button('TAKE ALL', all, '.go.big', 'hand')
    );
  }

  private bagSheet(r: Raid): HTMLElement {
    const all = [...r.bag, ...r.pouch];
    const item = all.find((i) => i.id === this.chosen) ?? null;
    const tap = (i: LootItem): void => {
      this.chosen = this.chosen === i.id ? null : i.id;
      this.act.click();
      this.draw();
    };
    const inPouch = !!item && r.pouch.some((i) => i.id === item.id);
    const info = el('div.about');
    if (item) {
      info.innerHTML = `<b class="${item.rarity}">${icon(lootIcon(item.templateId))}${esc(item.name)}</b><p>${esc(item.description)}</p>`;
      info.append(
        el(
          'div.acts',
          {},
          button(inPouch ? 'TO THE BAG' : 'TO THE POCKET', () => {
            r.shift(item.id);
            this.draw();
          }),
          button('DROP', () => {
            r.drop(item.id);
            this.chosen = null;
            this.draw();
          })
        )
      );
    } else info.innerHTML = '<p>Tap something to move or drop it. What is in the inner pocket comes home even if you do not.</p>';
    return el(
      'section.panel.bagsheet',
      {},
      el('header', {}, el('h2', {}, 'BAG'), this.room(r), el('span.worth', {}, `${money(r.worth())} tokens`), button('', () => this.close(), '.x', 'x')),
      el('div.cols', {}, grid(r.bag, BAG_COLS, BAG_ROWS, { chosen: this.chosen, onTap: tap }), el('div.side', {}, el('h3', {}, 'INNER POCKET'), grid(r.pouch, POUCH_COLS, POUCH_ROWS, { chosen: this.chosen, onTap: tap }), info))
    );
  }

  private pauseSheet(r: Raid): HTMLElement {
    let sure = false;
    const give = button(r.player.alive ? 'GIVE UP' : 'LEAVE', () => {
      if (!sure) {
        sure = true;
        give.querySelector('span')!.textContent = 'SURE? YOU LOSE YOUR BAG';
        return;
      }
      this.close();
      this.act.giveUp();
    }, '.bad');
    return el(
      'section.panel.pause',
      {},
      el('header', {}, el('h2', {}, 'PAUSED'), button('', () => this.close(), '.x', 'x')),
      el('div.rows', {}, ...controlRows(this.act)),
      el(
        'footer',
        {},
        button('MOVE BUTTONS', () => {
          this.host.replaceChildren();
          this.act.movePads();
        }, '', 'hand'),
        button('TUNE', () => {
          this.open = { kind: 'tune' };
          this.act.click();
          this.draw();
        }, '', 'sliders'),
        give,
        button('GO ON', () => this.close(), '.go')
      )
    );
  }

  /** Back from moving the buttons. */
  public again(): void {
    if (this.open) this.draw();
  }
}
