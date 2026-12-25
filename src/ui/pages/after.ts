import { GAME } from '../../config/names';
import { LobbyView } from '../../engine/lobby';
import { giveBack } from '../../config/ownguns';
import { equip, Gear, isGear, rebuy, rebuyPrice } from '../../systems/armory';
import { CATEGORY_NAME, offerFor, sell } from '../../systems/hideoutData';
import type { Mail } from '../../systems/mail';
import { Homecoming, levelOf, levelShare } from '../../systems/saveGame';
import { pageOf } from '../../systems/scrapbook';
import { pack } from '../../systems/stashGrid';
import { LOOT_TEMPLATES, LootItem } from '../../types/game';
import { keyed, menuKey } from '../caps';
import { clock, el, esc, money } from '../dom';
import { find, showGear } from '../finds';
import { icon } from '../icons';
import { envelope } from '../mail';
import { count } from '../motion';
import { howMany, only } from '../only';
import { button, grid, picture, progress } from '../parts';
import { Desk, Page, Tab } from './desk';
import { newcomers } from './neighbors';
import { showAll } from './scrapbook';
import { Talk } from './talk';

const FATES: Record<string, string> = {
  'giving up': 'You gave up.',
  'missing the last lift': 'The last lift went up without you.',
  'blood loss': 'You bled out. Bandages stop it.',
  'the fire': 'The fire got you. Rolling puts it out.',
  'the cold': 'You froze. Warm up under roofs and at fires.',
  'the fall': 'You fell too far. Rolling as you land takes half of it.',
  'the valley': 'The valley got you.'
};
/** Cells side by side on the shelf for what was carried home. */
const SHELF = 8;
/** Seconds until the post comes. */
const POST = 2;
const fate = (how?: string): string => (how ? (FATES[how] ?? `Taken down by ${how}.`) : 'You did not make it.');

/** What came of a raid. */
export class AfterPage implements Page {
  public home: Homecoming | null = null;
  /** The numbers have run up once. */
  private told = false;
  /** The thing whose story is told; the best one until something else is tapped. */
  private chosen = '';
  private talk: Talk;

  constructor(
    private d: Desk,
    private leave: (tab: Tab) => void,
    private again: () => void
  ) {
    this.talk = new Talk(d);
  }

  public open(h: Homecoming): void {
    this.home = h;
    this.told = false;
    this.chosen = '';
    this.talk.welcome(h);
  }

  public view(): LobbyView {
    return this.home?.won ? 'alive' : 'lost';
  }

  public draw(): HTMLElement {
    const h = this.home!;
    const { a } = this.d;
    const p = a.profile();
    const s = h.summary;
    const worth = offerFor(p, h.loot.filter((i) => p.stash.some((x) => x.id === i.id)));
    const price = rebuyPrice(p);
    const safe = s.securedLoot.filter((i) => !isGear(i));
    const rare = h.gear.filter((g) => g.own);
    const found = h.gear.filter((g) => !g.own);
    const box = el(
      `section.page.side.broad.debrief${h.won ? '.won' : '.lost'}`,
      {},
      el(
        'div.stamp',
        { 'data-in': '' },
        el('b', {}, h.won ? 'HOME ALIVE' : 'LOST'),
        el('span', {}, h.won ? `${GAME.town.toUpperCase()} · ${clock(s.durationSec)} BELOW` : fate(s.causeOfDeath))
      ),
      el(
        'div.scroll.stack',
        {},
        ...rare.map((g) => this.trophy(g)),
        h.won && h.loot.length ? this.haul(h.loot, worth <= 0) : null,
        h.fresh.length ? this.clipping(h) : null,
        h.people.length ? newcomers(p, h.people, !this.told, () => this.d.album('neighbors')) : null,
        ...h.mail.map((m, n) => this.post(m, n)),
        this.facts(h),
        this.level(h),
        safe.length ? el('h3', {}, 'SAFE IN YOUR POCKET') : null,
        safe.length ? this.shelf(safe) : null,
        found.length ? el('h3', {}, 'NEW IN YOUR ARMORY') : null,
        found.length ? this.pieces(found, 'found') : null,
        ...h.jobs.map((j) => el('p.news', {}, `Job done: ${j}. The pay waits in ${GAME.town}.`)),
        h.won && !h.loot.length && !h.gear.length ? el('p.hint', {}, 'An empty bag, but you are alive.') : null,
        !h.won && h.lost.length ? el('h3', {}, 'LEFT BEHIND') : null,
        !h.won && h.lost.length ? this.pieces(h.lost, 'gone') : null,
        ...h.back.map((g) => el('p.news', {}, giveBack(g.own!))),
        !h.won && !h.own ? el('p.hint', {}, 'You went down with the free kit: nothing lost but the loot.') : null,
        !h.won && h.insured ? el('p.news', {}, 'Your gear was insured. It is back in your armory.') : null
      ),
      el(
        'footer',
        {},
        h.won && worth > 0
          ? button(`SELL IT ALL FOR ${money(worth)}`, () => {
              const n = sell(p, h.loot.map((i) => i.id));
              a.click('rare');
              a.changed();
              this.d.toast(`Sold for ${money(n)} tokens`, 'good');
              this.d.draw();
            }, '.wide', 'token')
          : null,
        !h.won && h.own && price > 0 && price <= p.credits
          ? button(`SAME KIT AGAIN FOR ${money(price)}`, () => {
              rebuy(p);
              a.click('equip');
              a.changed();
              this.d.draw();
            }, '.wide', 'gun')
          : null,
        keyed(button('HOME', () => this.leave('raid'), '', 'home'), menuKey('Escape')),
        keyed(button('GO DOWN AGAIN', () => this.again(), '.go.enter', 'lift'), menuKey('Enter'))
      )
    );
    this.told = true;
    box.append(this.talk.stage());
    return box;
  }

  /** A gun there is only one of has come home. */
  private trophy(g: Gear): HTMLElement {
    const { a } = this.d;
    const p = a.profile();
    const on = p.loadout.weapon.own === g.own!.id && p.hideout.kit === 'own';
    const b = button(on ? 'IT IS ON' : 'PUT IT ON', () => {
      equip(p, g.key);
      p.hideout.kit = 'own';
      a.click('equip');
      a.changed();
      this.d.draw();
    }, '', on ? 'check' : 'gun');
    b.toggleAttribute('disabled', on);
    return only(g, `ONE OF A KIND · ${howMany(p)}`, b);
  }

  /** The best thing large and with its story, and under it all of them. */
  private haul(loot: LootItem[], sold: boolean): HTMLElement {
    const best = loot.reduce((a, b) => (b.value > a.value ? b : a));
    const it = loot.find((i) => i.id === this.chosen) ?? best;
    const prize = el(`div.prize.${it.rarity}`);
    prize.innerHTML = `<small>${it === best ? 'BEST FIND' : esc(CATEGORY_NAME[it.category].toUpperCase())}</small><b>${esc(it.name)}</b><p>${esc(it.description)}</p>`;
    prize.prepend(picture(it, () => showAll(this.d, loot, it)));
    return el(`div.prizes${sold ? '.sold' : ''}${this.told ? '' : '.fresh'}`, {}, prize, this.shelf(loot, it.id), sold ? el('span.sale', {}, 'SOLD') : null);
  }

  /** What got its place in the album with this raid. A tap opens it there. */
  private clipping(h: Homecoming): HTMLElement {
    const list = h.fresh.map((id) => LOOT_TEMPLATES.find((t) => t.templateId === id)!).sort((a, b) => b.value - a.value);
    const learned = h.xpAfter - h.xpBefore - h.summary.xpEarned;
    const b = el(`button.clipping${this.told ? '' : '.fresh'}`, { click: () => this.d.album(pageOf(list[0].templateId)!.id) });
    b.innerHTML =
      `<span class="minis">${list.slice(0, 3).map((t) => `<i class="${t.rarity}">${find(t.templateId)}</i>`).join('')}</span>` +
      `<span><b>${list.length > 1 ? `${list.length} ` : ''}NEW IN THE ALBUM${learned > 0 ? ` <em>+${money(learned)} XP</em>` : ''}</b><small>${esc(list.map((t) => t.name).join(', '))}</small></span>` +
      icon('right');
    return b;
  }

  /** A letter comes in when everything else is told, and the bell of the reception rings. */
  private post(m: Mail, n: number): HTMLElement {
    const e = envelope(m, () => this.d.letter(m, () => this.d.draw()));
    if (this.told) return e;
    const late = POST + n * 0.35;
    e.classList.add('fresh');
    e.style.setProperty('--late', `${late}s`);
    setTimeout(() => e.isConnected && !e.closest('.out') && this.d.a.click('on-bell'), late * 1000 + 120);
    return e;
  }

  /** Things side by side, each as large as it is in the bag. */
  private shelf(things: LootItem[], chosen = ''): HTMLElement {
    const laid = pack(things, SHELF, 20) ?? things;
    const rows = Math.max(...laid.map((i) => (i.gy ?? 0) + (i.rotated ? i.w : i.h)));
    const onTap = (i: LootItem): void => {
      this.d.a.click();
      this.chosen = i.id;
      this.d.draw();
    };
    const first = this.home!.fresh.map((id) => laid.find((i) => i.templateId === id)?.id);
    const g = grid(laid, SHELF, rows, { ...(chosen ? { chosen, onTap } : {}), fresh: (i) => first.includes(i.id) });
    [...g.children].forEach((t, n) => (t as HTMLElement).style.setProperty('--n', String(n)));
    return el('div.shelf', {}, g);
  }

  /** Pieces of gear with their photographs. */
  private pieces(list: Gear[], cls: string): HTMLElement {
    const box = el('div.chips');
    for (const g of new Set(list)) {
      const many = list.filter((x) => x === g).length;
      box.append(el(`p.${cls}`, {}, showGear(el('i'), g.key), el('span', {}, many > 1 ? `${g.name} ×${many}` : g.name)));
    }
    return box;
  }

  private facts(h: Homecoming): HTMLElement {
    const s = h.summary;
    const box = el('div.facts');
    const add = (ico: string, n: number, text: string, show = money): void => {
      const b = el('b', {}, show(n));
      const f = el('div');
      f.innerHTML = icon(ico);
      f.append(b, el('small', {}, text));
      box.append(f);
      if (!this.told && n > 0) count(b, 0, n, 1100, show);
    };
    add('machine', s.arcKills, 'Wardens');
    add('person', s.rivalKills, 'Lifters');
    add('case', s.metrics.cratesSearched, 'Cases');
    if (h.won) add('token', s.lootValue, 'Worth');
    else add('clock', s.durationSec, 'Below', clock);
    return box;
  }

  private level(h: Homecoming): HTMLElement {
    const up = levelOf(h.xpAfter) - levelOf(h.xpBefore);
    const bar = progress(levelShare(h.xpAfter));
    const fill = bar.firstElementChild as HTMLElement;
    if (!this.told) {
      // From where it was, once the page is there.
      const now = fill.style.transform;
      fill.style.transform = `scaleX(${up > 0 ? 0 : levelShare(h.xpBefore).toFixed(3)})`;
      setTimeout(() => {
        fill.style.transition = 'transform 1.2s cubic-bezier(0.16, 0.84, 0.24, 1)';
        fill.style.transform = now;
      }, 500);
    }
    const earned = h.xpAfter - h.xpBefore;
    const gain = el('b', {}, `+${money(earned)}`);
    if (!this.told) count(gain, 0, earned, 1200, (n) => `+${money(n)}`);
    return el('div.xp', {}, el('span', {}, `LEVEL ${levelOf(h.xpAfter)}`), bar, gain, up > 0 ? el('p', {}, `You reached level ${levelOf(h.xpAfter)}. The valley will send more after you.`) : null);
  }
}
