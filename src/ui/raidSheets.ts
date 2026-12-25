import { BAG_COLS, BAG_ROWS, Raid, VALLEY } from '../engine/raid';
import { MED_INFO, MedId } from '../engine/player';
import { cells, POUCH_COLS, POUCH_ROWS } from '../systems/stashGrid';
import { LootItem } from '../types/game';
import { LootBox } from '../world/loot';
import { clock, el, esc, money } from './dom';
import { icon, lootIcon } from './icons';
import { button, fades, grid, row } from './parts';
import { controlRows, SettingsActions, tunePanel } from './settings';

type Open = { kind: 'loot'; box: LootBox } | { kind: 'bag' } | { kind: 'pause' } | { kind: 'tune' } | null;

const MEDS: Record<MedId, string> = { bandage: 'bandage', tourniquet: 'strap', splint: 'bone', medkit: 'heal', shieldCell: 'cell' };

export interface SheetActions extends SettingsActions {
  pause(on: boolean): void;
  giveUp(): void;
  /** The picture of the gun that is carried. */
  gun(): string;
}

/**
 * The sheets over the raid. A case and the bag lie side by side, so that one sees what still fits. They hang from the
 * top: below them the left thumb can go on walking. The pause menu stops the valley.
 */
export class RaidSheets {
  private open: Open = null;
  private chosen: string | null = null;
  private seen = '';
  /** Cases whose things have been shown one after the other. */
  private known = new WeakSet<LootBox>();
  /** Something did not fit just now. */
  private refused = false;

  constructor(
    private host: HTMLElement,
    private raid: () => Raid | null,
    private act: SheetActions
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
    this.refused = false;
    this.host.replaceChildren();
    if (paused) this.act.pause(false);
  }

  public loot(box: LootBox): void {
    this.chosen = null;
    this.open = { kind: 'loot', box };
    this.draw(true);
  }

  public bag(): void {
    if (this.open?.kind === 'bag') return this.close();
    this.chosen = null;
    this.open = { kind: 'bag' };
    this.act.click();
    this.draw(true);
  }

  public pause(): void {
    if (this.isPaused) return this.close();
    this.open = { kind: 'pause' };
    this.act.pause(true);
    this.act.click();
    this.draw(true);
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

  /** `fresh`: the sheet has just been opened and slides in. */
  private draw(fresh = false): void {
    const r = this.raid();
    const o = this.open;
    if (!r || !o) return;
    const sheet = o.kind === 'loot' ? this.lootSheet(r, o.box) : o.kind === 'bag' ? this.bagSheet(r) : o.kind === 'pause' ? this.pauseSheet(r) : this.tuneSheet();
    sheet.classList.toggle('fresh', fresh);
    this.host.replaceChildren(sheet);
    fades(this.host.querySelector<HTMLElement>('.rows'));
  }

  // ------------------------------------------------------------------ the bag

  private room(r: Raid): HTMLElement {
    const n = cells(r.bag);
    const cap = BAG_COLS * BAG_ROWS;
    const s = el(`span.room${n >= cap || this.refused ? '.full' : ''}`);
    s.innerHTML = `${n}<i>/${cap}</i>`;
    return s;
  }

  /** The right half: what is in the bag and in the inner pocket, and what the chosen thing is. */
  private bagHalf(r: Raid): HTMLElement {
    const item = [...r.bag, ...r.pouch].find((i) => i.id === this.chosen) ?? null;
    const tap = (i: LootItem): void => {
      this.chosen = this.chosen === i.id ? null : i.id;
      this.act.click();
      this.draw();
    };
    const opts = { chosen: this.chosen, onTap: tap };
    return el(
      'div.half.mine',
      {},
      el('header', {}, el('h2', {}, 'BAG'), this.room(r), el('span.worth', {}, money(r.worth()))),
      el(
        'div.pack',
        {},
        grid(r.bag, BAG_COLS, BAG_ROWS, { ...opts, cls: this.refused ? '.full' : '' }),
        el('div.pocket', {}, el('h3', {}, 'INNER POCKET'), grid(r.pouch, POUCH_COLS, POUCH_ROWS, { ...opts, cls: '.safe' })),
        item ? this.about(r, item) : el('p.tip', {}, this.refused ? 'No room for that. Drop something, or put it in your pocket.' : 'Your pocket comes home even if you do not. Tap a thing to move or drop it.')
      )
    );
  }

  private about(r: Raid, item: LootItem): HTMLElement {
    const inPouch = r.pouch.some((i) => i.id === item.id);
    const info = el(`div.about.${item.rarity}`);
    info.innerHTML = `<b>${esc(item.name)}</b><p>${esc(item.description)}</p>`;
    info.append(
      el(
        'div.acts',
        {},
        button(inPouch ? 'TO THE BAG' : 'TO THE POCKET', () => {
          this.refused = !r.shift(item.id);
          this.draw();
        }),
        button('DROP', () => {
          r.drop(item.id);
          this.chosen = null;
          this.refused = false;
          this.draw();
        })
      )
    );
    return info;
  }

  // ------------------------------------------------------------------ a case

  private lootSheet(r: Raid, b: LootBox): HTMLElement {
    this.seen = b.items.map((i) => i.id).join();
    const first = !this.known.has(b);
    this.known.add(b);
    const after = (): void => {
      if (!b.items.length) this.close();
      else this.draw();
    };
    const take = (i: LootItem): void => {
      this.refused = !r.take(b.id, i.id);
      after();
    };
    const all = (): void => {
      // The most worth for the room first, in case the bag gets full.
      this.refused = false;
      for (const i of [...b.items].sort((x, y) => y.value / (y.w * y.h) - x.value / (x.w * x.h))) if (!r.take(b.id, i.id)) this.refused = true;
      after();
    };
    const rows = b.items.map((i, n) => {
      const e = row(i, take);
      e.style.setProperty('--i', String(n));
      return e;
    });
    // Rare things ring when they come to light.
    if (first) b.items.forEach((i, n) => (i.rarity === 'epic' || i.rarity === 'mythic') && setTimeout(() => this.open && this.act.click('rare'), 240 + n * 130));
    return el(
      'section.panel.haul',
      {},
      el(
        'div.half.theirs',
        {},
        el('header', {}, el('i.mk'), el('h2', {}, b.label), button('', () => this.close(), '.x.near', 'x')),
        el(`div.rows${first ? '.found' : ''}`, {}, ...(rows.length ? rows : [el('p.tip', {}, 'Empty.')])),
        button('TAKE ALL', all, '.go.big', 'pack')
      ),
      this.bagHalf(r),
      button('', () => this.close(), '.x.far', 'x')
    );
  }

  // ------------------------------------------------------------------ what the player carries

  private bagSheet(r: Raid): HTMLElement {
    const p = r.player;
    const src = this.act.gun();
    const gun = el('div.gun', {}, src ? el('img', { src, alt: '' }) : null, el('b', {}, p.stats.name), el('span', {}, `${p.mag} / ${p.reserve}`));
    const line = (ico: string, label: string, now: number, most: number, cls: string): HTMLElement => {
      const e = el(`div.stat.${cls}`);
      e.innerHTML = `${icon(ico)}<span>${label}</span><b>${Math.ceil(now)}</b><div class="bar"><i style="transform:scaleX(${(now / most).toFixed(3)})"></i></div>`;
      return e;
    };
    const meds = (Object.keys(MEDS) as MedId[]).map((id) => {
      const n = p.meds[id];
      const m = el(`button.med${n && p.helps(id) ? '.now' : ''}`, { 'data-med': id, 'aria-label': `${MED_INFO[id].label}, ${n}` });
      m.innerHTML = `${icon(MEDS[id])}<b>${n}</b><small>${MED_INFO[id].label}</small>`;
      if (!n) m.setAttribute('disabled', '');
      m.addEventListener('click', () => {
        if (!p.helps(id)) return this.act.click('deny');
        this.close();
        p.use(id);
      });
      return m;
    });
    return el(
      'section.panel.haul.bagsheet',
      {},
      el(
        'div.half.worn',
        {},
        el('header', {}, el('i.mk'), el('h2', {}, 'ON YOU'), button('', () => this.close(), '.x.near', 'x')),
        gun,
        line('heal', 'Health', p.hp, p.maxHp, 'hp'),
        line('shield', 'Shield', p.shield, p.maxShield, 'sh'),
        el('h3', {}, 'MEDICINE'),
        el('div.meds', {}, ...meds)
      ),
      this.bagHalf(r),
      button('', () => this.close(), '.x.far', 'x')
    );
  }

  // ------------------------------------------------------------------ the pause menu

  private pauseSheet(r: Raid): HTMLElement {
    let sure = false;
    const give = button(r.player.alive ? 'GIVE UP' : 'LEAVE', () => {
      if (!sure) {
        sure = true;
        give.querySelector('span')!.textContent = 'SURE? YOU LOSE YOUR BAG';
        give.classList.add('sure');
        return;
      }
      this.close();
      this.act.giveUp();
    }, '.bad', 'flag');
    const fact = (label: string, value: string): HTMLElement => el('div', {}, el('small', {}, label), el('b', {}, value));
    return el(
      'section.panel.pause',
      {},
      el(
        'div.menu',
        {},
        el('header', {}, el('i.mk'), el('h2', {}, 'PAUSED')),
        el('div.facts', {}, fact('LAST LIFT', clock(r.left)), fact('IN THE BAG', money(r.worth())), fact('HEIGHT', `${money(VALLEY + Math.max(0, r.player.pos.y))} m`)),
        button('GO ON', () => this.close(), '.go.big', 'play'),
        button('MOVE BUTTONS', () => {
          this.host.replaceChildren();
          this.act.movePads();
        }, '', 'hand'),
        button('TUNE', () => {
          this.open = { kind: 'tune' };
          this.act.click();
          this.draw(true);
        }, '', 'sliders'),
        give
      ),
      el('div.rows', {}, ...controlRows(this.act))
    );
  }

  private tuneSheet(): HTMLElement {
    return tunePanel(this.act, () => {
      this.open = { kind: 'pause' };
      this.act.click('back');
      this.draw(true);
    });
  }

  /** Back from moving the buttons. */
  public again(): void {
    if (this.open) this.draw();
  }
}
