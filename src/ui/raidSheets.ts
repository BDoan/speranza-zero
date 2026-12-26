import { GAME } from '../config/names';
import { options } from '../config/tuning';
import type { Answer } from '../controls/input';
import type { Act } from '../controls/keys';
import { Raid, VALLEY } from '../engine/raid';
import { MED_INFO, MedId } from '../engine/player';
import { isGun } from '../systems/armory';
import { cells } from '../systems/stashGrid';
import { LootItem } from '../types/game';
import { LootBox } from '../world/loot';
import { capFor, keyed, press } from './caps';
import { clock, el, esc, Live, money, roundsLeft } from './dom';
import { find, show } from './finds';
import { icon } from './icons';
import { Chart } from './map/chart';
import type { Land } from './map/land';
import { gunInPack, useIt } from './only';
import { button, fades, grid, row } from './parts';
import { ui } from './scale';
import { controlRows, keyPanel, SettingsActions, tunePanel } from './settings';

type Open = { kind: 'loot'; box: LootBox } | { kind: 'bag' } | { kind: 'map' } | { kind: 'pause' } | { kind: 'tune' } | { kind: 'keys' } | null;

const MEDS: Record<MedId, string> = { bandage: 'bandage', tourniquet: 'strap', splint: 'bone', medkit: 'heal', shieldCell: 'cell' };

export interface SheetActions extends SettingsActions {
  pause(on: boolean): void;
  /** A mouse needs its arrow while a sheet is open, and none in the valley. */
  arrow(on: boolean): void;
  giveUp(): void;
  /** The pictures of the gun in the hands and of the one on the back. */
  /** The pictures of all the guns that the player has, in the order of `Arms.all`. */
  guns(): string[];
  /** What the map is drawn from. */
  land(): Promise<Land>;
}

/** Sheets that let the valley go on. */
const FREE = ['loot', 'bag', 'map'];

/**
 * The sheets over the raid. The bag lies on the side of the walking thumb; beside it, under the other thumb, what there
 * is to take or to use. They hang from the top, so that one can still walk. Only the pause menu stops the valley.
 */
export class RaidSheets {
  private open: Open = null;
  private chosen: string | null = null;
  private seen = '';
  /** Cases whose things have come to light one after the other. */
  private known = new WeakSet<LootBox>();
  /** Something did not fit just now. */
  private refused = false;
  private chart = new Chart(
    () => this.raid(),
    () => this.act.click()
  );
  private left = new Live(el('b'));

  constructor(
    private host: HTMLElement,
    private raid: () => Raid | null,
    private act: SheetActions
  ) {
    this.beside(host.parentElement!);
  }

  public get isOpen(): boolean {
    return this.open !== null;
  }

  public get isPaused(): boolean {
    return this.open !== null && !FREE.includes(this.open.kind);
  }

  public close(): void {
    if (!this.open) return;
    const paused = this.isPaused;
    this.open = null;
    this.chosen = null;
    this.refused = false;
    this.host.replaceChildren();
    this.act.arrow(false);
    if (paused) this.act.pause(false);
  }

  /** What an open sheet does with a key. */
  public key(act: Act): Answer {
    const { open } = this;
    if (!open) return 'pass';
    if (act === 'menu') {
      if (open.kind === 'tune' || open.kind === 'keys') this.back();
      else this.close();
      return 'used';
    }
    // The menu is worked with the arrow, or with Tab and Enter as any page.
    if (this.isPaused) return 'browser';
    if (act === 'map') this.map();
    else if (act === 'bag') this.bag(open.kind === 'loot');
    else if (act === 'use') this.host.querySelector<HTMLElement>('.theirs .go')?.click();
    else if (act === 'swap' && this.host.querySelector('.useit')) (this.host.querySelector<HTMLElement>('.theirs .useit') ?? this.host.querySelector<HTMLElement>('.useit')!).click();
    else return 'pass';
    return 'used';
  }

  public loot(box: LootBox): void {
    this.chosen = null;
    this.refused = false;
    this.open = { kind: 'loot', box };
    this.draw(true);
  }

  /** `shut`: only shuts what is open. */
  public bag(shut = false): void {
    if (shut || this.open?.kind === 'bag') return this.close();
    if (this.isPaused) return;
    this.chosen = null;
    this.refused = false;
    this.open = { kind: 'bag' };
    this.act.click();
    this.draw(true);
  }

  public map(): void {
    if (this.open?.kind === 'map') return this.close();
    if (this.isPaused) return;
    this.open = { kind: 'map' };
    this.act.click();
    this.draw(true);
    void this.act.land().then(
      (land) => this.open?.kind === 'map' && this.chart.open(land),
      () => this.close()
    );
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
    if (this.open.kind === 'map') {
      if (!r.player.alive) return this.close();
      this.left.text(clock(r.left));
      this.left.cls('hot', r.left < 90);
      this.chart.update();
    }
    if (this.open.kind === 'loot') {
      const b = this.open.box;
      if (b.pos.distanceTo(r.player.pos) > 3.3 || !r.player.alive) return this.close();
      const now = b.items.map((i) => i.id).join();
      if (now !== this.seen) this.draw();
    }
    // Its pictures come a moment after the guns have changed places.
    if (this.open.kind === 'bag' && this.inHand(r) !== this.seen) this.draw();
  }

  /** A short tap beside the bag shuts it. Walking and looking about go on. */
  private beside(frame: HTMLElement): void {
    let tap: { id: number; x: number; y: number; t: number } | null = null;
    // A finger that came down outside. When the sheet opens under it, lifting it must not press what has appeared there.
    const stray = new Set<number>();
    frame.addEventListener('pointerdown', (e) => {
      const on = e.target as HTMLElement;
      if (this.host.contains(on)) {
        stray.delete(e.pointerId);
        return;
      }
      if (stray.size > 8) stray.clear();
      stray.add(e.pointerId);
      const free = this.open && !this.isPaused && !on.closest('[data-b]');
      tap = free ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
    });
    this.host.addEventListener('click', (e) => stray.delete((e as PointerEvent).pointerId) && e.stopPropagation(), true);
    frame.addEventListener('pointerup', (e) => {
      if (tap?.id !== e.pointerId) return;
      if (e.timeStamp - tap.t < 240 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10) this.close();
      tap = null;
    });
  }

  /** `fresh`: the sheet has just been opened and slides in. */
  private draw(fresh = false): void {
    const r = this.raid();
    const o = this.open;
    if (!r || !o) return;
    const at = this.host.querySelector('.rows')?.scrollTop ?? 0;
    const sheet =
      o.kind === 'loot'
        ? this.lootSheet(r, o.box)
        : o.kind === 'bag'
          ? this.bagSheet(r)
          : o.kind === 'map'
            ? this.mapSheet(r)
            : o.kind === 'pause'
              ? this.pauseSheet(r)
              : o.kind === 'keys'
                ? keyPanel(this.act, () => this.back())
                : tunePanel(this.act, () => this.back());
    sheet.classList.toggle('fresh', fresh);
    this.host.replaceChildren(sheet);
    if (fresh) this.act.arrow(true);
    const list = this.host.querySelector<HTMLElement>('.rows');
    if (list && !fresh) list.scrollTop = at;
    fades(list);
  }

  private haul(r: Raid, cls: string, other: HTMLElement): HTMLElement {
    return el(`section.panel.haul${cls}${options.leftHanded ? '.lefty' : ''}`, {}, this.bagHalf(r), other, button('', () => this.close(), '.x', 'x'));
  }

  // ------------------------------------------------------------------ the bag

  private room(r: Raid): HTMLElement {
    const n = cells(r.bag);
    const cap = r.bagSize[0] * r.bagSize[1];
    const s = el(`span.room${n >= cap || this.refused ? '.full' : ''}`);
    s.innerHTML = `${n}<i>/${cap}</i>`;
    return s;
  }

  /** What is in the bag and in the inner pocket, and what the chosen thing is. */
  private bagHalf(r: Raid): HTMLElement {
    const item = [...r.bag, ...r.pouch].find((i) => i.id === this.chosen) ?? null;
    const tap = (i: LootItem): void => {
      this.chosen = this.chosen === i.id ? null : i.id;
      this.refused = false;
      this.act.click();
      this.draw();
    };
    const opts = { chosen: this.chosen, onTap: tap };
    return el(
      'div.half.mine',
      {},
      el('header', {}, el('i.mk'), el('h2', {}, 'BAG'), this.room(r), el('span.worth', {}, money(r.worth()))),
      el(
        // A strongbox of a pocket has no room beside the bag.
        `div.pack${r.pocketSize[0] > 2 ? '.broad' : ''}`,
        { style: `--n:${r.bagSize[0]}` },
        grid(r.bag, ...r.bagSize, { ...opts, cls: this.refused ? '.full' : '' }),
        el('div.pocket', {}, el('h3', {}, 'INNER POCKET'), grid(r.pouch, ...r.pocketSize, { ...opts, cls: '.safe' })),
        item ? this.about(r, item) : el(`p.tip${this.refused ? '.warn' : ''}`, {}, this.refused ? 'No room for that. Drop something, or put it in your pocket.' : `What is in the pocket comes home even if you do not. ${press(true)} a thing to move or drop it.`)
      )
    );
  }

  private about(r: Raid, item: LootItem): HTMLElement {
    const inPouch = r.pouch.some((i) => i.id === item.id);
    const info = el(`div.thing.${item.rarity}`);
    info.innerHTML = `<i></i><b>${esc(item.name)}</b><p>${esc(item.description)}</p>`;
    show(info.querySelector('i')!, item);
    info.append(
      el(
        'div.acts',
        {},
        isGun(item)
          ? useIt(() => {
              if (!r.wield(item.id)) return this.act.click('deny');
              this.chosen = null;
              this.draw();
            }, true)
          : null,
        button(inPouch ? 'BAG' : 'POCKET', () => {
          if (r.shift(item.id)) this.chosen = null;
          this.draw();
        }),
        button('DROP', () => {
          r.drop(item.id);
          this.chosen = null;
          this.draw();
        })
      )
    );
    return info;
  }

  // ------------------------------------------------------------------ a case

  private lootSheet(r: Raid, b: LootBox): HTMLElement {
    this.seen = b.items.map((i) => i.id).join();
    const fresh = !this.known.has(b);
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
    const use = (i: LootItem): void => {
      if (!r.wield(i.id, b.id)) return this.act.click('deny');
      after();
    };
    const first = b.items.find(isGun);
    const rows = b.items.map((i, n) => {
      const e = isGun(i) ? gunInPack(i, i === first, () => take(i), () => use(i)) : row(i, take);
      e.style.setProperty('--i', String(n));
      // How much room it takes, as a small drawing.
      if (!isGun(i)) e.lastElementChild!.before(el('u', { style: `--w:${i.w};--h:${i.h}`, 'aria-label': `${i.w} by ${i.h}` }));
      return e;
    });
    return this.haul(
      r,
      '',
      el(
        'div.half.theirs',
        {},
        el('header', {}, el('h2', {}, b.label)),
        el(`div.rows${fresh ? '.found' : ''}`, {}, ...(rows.length ? rows : [el('p.tip', {}, 'Empty.')])),
        rows.length ? keyed(button('TAKE ALL', all, '.go.big', 'pack'), capFor('use')) : null
      )
    );
  }

  // ------------------------------------------------------------------ what the player carries

  /** Which guns the player has, and whether their pictures are there. */
  private inHand(r: Raid): string {
    return [...r.player.arms.all.map((g) => `${g.name}${g.held}`), ...this.act.guns()].join();
  }

  private bagSheet(r: Raid): HTMLElement {
    const p = r.player;
    const pictures = this.act.guns();
    this.seen = this.inHand(r);
    const line = (ico: string, label: string, now: number, most: number, cls: string): HTMLElement => {
      const e = el(`div.stat.${cls}`);
      e.innerHTML = `${icon(ico)}<span>${label}</span><b>${Math.ceil(now)}</b><div class="bar"><i style="transform:scaleX(${(now / most).toFixed(3)})"></i></div>`;
      return e;
    };
    const meds = (Object.keys(MEDS) as MedId[]).map((id) => {
      const n = p.meds[id];
      const m = el(`button.dose${n && p.helps(id) ? '.now' : ''}`, { 'data-med': id, 'aria-label': `${MED_INFO[id].label}, ${n}` });
      m.innerHTML = `${find(id, MEDS[id])}<b>${n}</b><small>${MED_INFO[id].label}</small>${capFor(id)}`;
      if (!n) m.setAttribute('disabled', '');
      m.addEventListener('click', () => {
        if (!p.helps(id)) return this.act.click('deny');
        this.close();
        p.use(id);
      });
      return m;
    });
    const arms = p.arms.all.map((g, i) => {
      const left = [String(g.mag), el('i', {}, `/${roundsLeft(g.reserve)}`)];
      const e = el(g.held ? 'div.arm' : 'button.arm.back', {}, pictures[i] ? el('img', { src: pictures[i], alt: '' }) : null, el('b', {}, g.name), el('span', {}, ...left));
      if (g.held) return e;
      e.insertAdjacentHTML('beforeend', g.name === p.arms.backName ? capFor('swap') || icon('swap') : icon('swap'));
      e.addEventListener('click', () => {
        this.close();
        p.arms.swap(i);
      });
      return e;
    });
    // The one in the hands comes first.
    arms.sort((a, b) => Number(a.tagName === 'BUTTON') - Number(b.tagName === 'BUTTON'));
    return this.haul(
      r,
      '.bagsheet',
      el(
        'div.half.worn',
        {},
        el('header', {}, el('h2', {}, 'ON YOU')),
        el(`div.arms${arms.length > 3 ? '.many' : ''}`, {}, ...arms),
        line('heal', 'Health', p.hp, p.maxHp, 'hp'),
        line('shield', 'Shield', p.shield, p.maxShield, 'sh'),
        el('h3', {}, 'MEDICINE'),
        el('div.doses', {}, ...meds)
      )
    );
  }

  // ------------------------------------------------------------------ the map

  private mapSheet(r: Raid): HTMLElement {
    const tip = r.setup.weather === 'cold_snap' ? 'A fire keeps you warm, and so does a roof.' : `${press(true)} the map to set a mark. ${press(true)} the mark to remove it.`;
    return el(
      'section.panel.atlas',
      {},
      el('header', {}, el('i.mk'), el('h2', {}, GAME.map.toUpperCase()), el('span.until', {}, el('small', {}, 'LAST LIFT'), this.left.e)),
      this.chart.root,
      el('p.tip', {}, tip),
      button('', () => this.close(), '.x', 'x')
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
        el('div.told', {}, fact('LAST LIFT', clock(r.left)), fact('IN THE BAG', money(r.worth())), fact('HEIGHT', `${money(VALLEY + Math.max(0, r.player.pos.y))} m`)),
        keyed(button('GO ON', () => this.close(), '.go.big', 'play'), capFor('menu')),
        ui.device === 'touch'
          ? button('MOVE BUTTONS', () => {
              this.host.replaceChildren();
              this.act.movePads();
            }, '', 'hand')
          : ui.device === 'mouse'
            ? button('CHANGE KEYS', () => this.turn('keys'), '', 'keyboard')
            : null,
        button('TUNE', () => this.turn('tune'), '', 'sliders'),
        give
      ),
      el('div.rows', {}, ...controlRows(this.act))
    );
  }

  /** From the menu to a page behind it. */
  private turn(kind: 'keys' | 'tune'): void {
    this.open = { kind };
    this.act.click();
    this.draw(true);
  }

  private back(): void {
    this.open = { kind: 'pause' };
    this.act.click('back');
    this.draw(true);
  }

  /** Back from moving the buttons. */
  public again(): void {
    if (this.open) this.draw(true);
  }

  /** Something it shows has changed. */
  public refresh(): void {
    this.draw();
  }
}
