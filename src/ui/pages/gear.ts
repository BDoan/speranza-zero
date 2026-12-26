import { computeWeaponStats, fits, fitted, PartKind, suits } from '../../combat/ballistics';
import { LobbyView } from '../../engine/lobby';
import { buy, clear, copyKit, equip, fillPrice, freeKit, Gear, GEAR, gear, GearKind, gearOf, GunPlace, gunIn, hangs, kitWorth, MED_FULL, MED_NAME, MED_PRICE, medsWorth, owned, put, worn } from '../../systems/armory';
import { refill, refillPrice } from '../../systems/works';
import { LifterLoadout, MedPouch, WeaponBuild, WeaponPlatformId } from '../../types/game';
import { press } from '../caps';
import { el, esc, money } from '../dom';
import { find } from '../finds';
import { icon } from '../icons';
import { button, choice } from '../parts';
import { placeOf } from '../scale';
import { Album } from './album';
import { Closet } from './closet';
import { coins, Desk, gearPicture, gunPicture, head, Page, poor } from './desk';

/** What the places of a kit are called. A new kind of gear shows up by itself; it only wants a name here. */
const PLACES: Record<string, [string, string]> = {
  gun: ['GUN', 'gun'],
  optic: ['SIGHT', 'optic'],
  muzzle: ['MUZZLE', 'muzzle'],
  barrel: ['BARREL', 'barrel'],
  mag: ['MAGAZINE', 'mag'],
  ammo: ['ROUNDS', 'round'],
  armor: ['VEST', 'vest'],
  shield: ['SHIELD', 'shield'],
  helmet: ['HELMET', 'helmet'],
  pack: ['BACKPACK', 'pack'],
  gadget: ['GADGET', 'bomb'],
  melee: ['CLOSE UP', 'hit']
};
const PARTS: string[] = ['optic', 'muzzle', 'barrel', 'mag', 'ammo'] satisfies PartKind[];
/** These have a picture of their own in the lists; the others show their sign. */
const PICTURED: string[] = ['optic', 'muzzle', 'barrel', 'mag', 'ammo', 'helmet', 'armor', 'pack', 'gadget', 'melee'] satisfies GearKind[];
/** What is really on: a part that does not go on this gun stays at home. */
const wearing = (l: LifterLoadout, at: GunPlace): Record<GearKind, string> => worn({ ...l, weapon: fitted(gunIn(l, at) ?? l.weapon) });
const ARMS: { id: GunPlace; label: string }[] = [
  { id: 'weapon', label: 'MAIN' },
  { id: 'second', label: 'SECOND' },
  { id: 'side', label: 'SIDEARM' }
];
const label = (kind: string): [string, string] => PLACES[kind] ?? [kind.toUpperCase(), 'part'];

const MEDS: Record<keyof MedPouch, [string, string]> = {
  shieldCell: ['cell', 'Charges your shield'],
  bandage: ['bandage', 'Stops light bleeding'],
  tourniquet: ['strap', 'Stops heavy bleeding'],
  splint: ['bone', 'Mends a broken leg'],
  medkit: ['heal', 'Heals half of you']
};
const MED_KEYS = Object.keys(MEDS) as (keyof MedPouch)[];
const MOST = 8;

/** The gun with its parts, what is worn, and the medicine. */
export class GearPage implements Page {
  /** The place that is open, or nothing. */
  private slot: GearKind | 'meds' | 'clothes' | null = null;
  /** Which of the guns the page is about. */
  private arm: GunPlace = 'weapon';
  /** A piece that is only looked at. */
  private trial: string | null = null;
  /** Which guns lie there: what the shop has, or those there is only one of. */
  private side: 'shop' | 'own' = 'shop';
  private album: Album;
  private closet: Closet;
  /** How far down the list is, and whether what is worn has come into sight there. */
  private at = 0;
  private low = false;

  private asked: GearPage['slot'] = null;

  constructor(private d: Desk) {
    this.album = new Album(d, (key) => (this.trial = key), () => this.arm);
    this.closet = new Closet(d);
  }

  /** The next time the page opens, it opens here. */
  public wants(slot: GearPage['slot']): void {
    this.asked = slot;
  }

  public enter(): void {
    this.slot = this.asked;
    this.asked = null;
    this.arm = 'weapon';
    this.trial = null;
    this.at = 0;
    this.low = false;
  }

  public view(): LobbyView {
    if (!this.slot) return this.low ? 'person' : 'gun';
    if (this.slot === 'helmet' || this.slot === 'pack') return this.slot;
    if (this.slot === 'armor') return 'vest';
    if (this.slot === 'gadget') return 'belt';
    return this.slot === 'gun' || PARTS.includes(this.slot) ? 'gun' : 'person';
  }

  public kit(): LifterLoadout {
    const p = this.d.a.profile();
    const l = copyKit(p.loadout);
    if (this.trial) put(l, this.trial, this.arm);
    // The gun that the page is about lies on the case and in the hands. The main gun makes room for it.
    const it = gunIn(l, this.arm);
    if (it && this.arm !== 'weapon') [l.weapon, l[this.arm]] = [it, l.weapon];
    return l;
  }

  public draw(): HTMLElement {
    return this.slot === 'meds' ? this.medicine() : this.slot === 'clothes' ? this.wardrobe() : this.slot ? this.place(this.slot) : this.all();
  }

  private open(slot: GearPage['slot']): void {
    this.d.a.click(slot ? 'ui' : 'back');
    this.slot = slot;
    this.trial = null;
    if (slot === 'gun') {
      const { loadout } = this.d.a.profile();
      this.side = this.arm !== 'side' && gunIn(loadout, this.arm) && gear(wearing(loadout, this.arm).gun)?.own ? 'own' : 'shop';
      this.album.enter();
    }
    this.d.step(slot ? 1 : -1);
  }

  private all(): HTMLElement {
    const { a } = this.d;
    const l = a.profile().loadout;
    const w = wearing(l, this.arm) as Record<string, string>;
    const build = gunIn(l, this.arm);
    const gun = gear(w.gun)!;
    const kinds = [...new Set(GEAR.map((g) => g.kind as string))].filter((k) => k !== 'gun' && w[k]);
    const cell = (kind: string): HTMLElement => {
      const [name, ico] = label(kind);
      const g = gear(w[kind])!;
      const b = el(`button.slot${g.price ? '.fine' : ''}`, { 'data-slot': kind, click: () => this.open(kind as GearKind) });
      b.innerHTML = `<small>${name}</small>${icon(ico)}<span>${esc(g.name)}</span>`;
      return b;
    };
    const card = el('button.gun-card', { 'data-slot': 'gun', click: () => this.open('gun') });
    if (build) {
      card.innerHTML = `<b>${esc(gun.name)}</b><span>${esc(gun.line)}</span>${icon('right', 'go-on')}`;
      card.prepend(gunPicture(a, build, true));
    } else {
      card.classList.add('empty');
      card.innerHTML = `${icon('plus')}<b>NOTHING ON YOUR BACK</b><span>Room for a second gun, for when the first one runs dry.</span>${icon('right', 'go-on')}`;
    }
    const arms = choice<GunPlace>(ARMS, () => this.arm, (v) => {
      this.arm = v;
      a.click();
      a.view(this.view());
      this.d.draw();
    }, '.tabs.arms-of');
    const meds = el('button.meds', { 'data-slot': 'meds', click: () => this.open('meds') });
    meds.innerHTML = MED_KEYS.map((k) => `<span class="${l.meds[k] ? '' : 'none'}">${find(k, MEDS[k][0])}<b>${l.meds[k]}</b></span>`).join('');
    const clothes = el('h3', {}, 'ON YOU');
    const garb = el('button.slot', { 'data-slot': 'clothes', click: () => this.open('clothes') });
    garb.innerHTML = `<small>CLOTHES</small>${icon('clothes')}<span>${esc(this.closet.now)}</span>`;
    const list = el(
      'div.scroll.stack',
      {},
      arms,
      card,
      build ? el('div.slots.parts', {}, ...kinds.filter((k) => PARTS.includes(k) && fits(build.platform, k as PartKind)).map(cell)) : null,
      build ? this.stats(build, null) : null,
      clothes,
      el('div.slots', {}, garb, ...kinds.filter((k) => !PARTS.includes(k)).map(cell)),
      el('h3', {}, 'MEDICINE'),
      meds,
      el('p.hint', {}, 'This goes down with you when you choose MY GEAR. If you die you lose it. Pieces without a price never run out.')
    );
    // The camera follows the thumb: first the gun on its case, further down whoever carries it all.
    list.addEventListener('scroll', () => {
      if (this.slot) return;
      this.at = list.scrollTop;
      this.low = placeOf(clothes).y - placeOf(list).y < list.clientHeight * 0.55;
      a.view(this.view());
    });
    requestAnimationFrame(() => (list.scrollTop = this.at));
    return el('section.page.side.gear', {}, head('MY GEAR', el('span.worth', {}, money(kitWorth(l)))), list);
  }

  private stats(gun: WeaponBuild, next: WeaponBuild | null): HTMLElement {
    const now = computeWeaponStats(gun);
    const then = next ? computeWeaponStats(next) : now;
    const rows: [string, (s: typeof now) => number][] = [
      // Roots, so that the guns between the weakest and the wildest still differ.
      ['Damage', (s) => Math.sqrt((s.fleshDamage * s.pellets) / 480)],
      ['Fire rate', (s) => Math.sqrt(s.rpm / 1300)],
      ['Accuracy', (s) => 1 - Math.min(0.95, s.spreadAds / 0.052)],
      ['Steadiness', (s) => 1 - Math.min(0.95, s.recoilKick / 2.1)],
      ['Handling', (s) => s.ergonomics / 100],
      ['Quietness', (s) => 1 - Math.min(0.95, s.noiseRadius / 90)]
    ];
    const box = el('div.stats');
    for (const [name, f] of rows) {
      const x = Math.min(1, f(now));
      const y = Math.min(1, f(then));
      const d = y - x;
      const bar = el('div.bar');
      bar.innerHTML = `<i class="${d > 0.004 ? 'up' : d < -0.004 ? 'down' : ''}" style="transform:scaleX(${Math.max(x, y).toFixed(3)})"></i><i style="transform:scaleX(${Math.min(x, y).toFixed(3)})"></i>`;
      box.append(el('div', {}, el('span', {}, name), bar));
    }
    return box;
  }

  private back(): HTMLElement {
    const b = button('', () => this.open(null), '.x.back', 'left');
    b.setAttribute('aria-label', 'Back');
    return b;
  }

  /** From the shop to the guns that nobody sells, and back. */
  private sides(): HTMLElement {
    return choice<'shop' | 'own'>(
      [
        { id: 'shop', label: 'SHOP' },
        { id: 'own', label: this.album.label() }
      ],
      () => this.side,
      (v) => {
        this.side = v;
        this.trial = null;
        this.album.enter();
        this.d.a.click();
        this.d.draw();
      },
      '.tabs'
    );
  }

  /** Everything that fits one place of the kit. */
  private place(kind: GearKind): HTMLElement {
    const { a } = this.d;
    const p = a.profile();
    const { arm } = this;
    const build = gunIn(p.loadout, arm);
    // Nothing on the back yet: no gun in the list is on.
    const now = kind === 'gun' && !build ? '' : wearing(p.loadout, arm)[kind];
    const shown = this.trial ?? now;
    const g = gear(shown);
    const [kindName, ico] = label(kind);
    const name = kind === 'gun' ? { weapon: 'MAIN GUN', second: 'SECOND GUN', side: 'SIDEARM' }[arm] : kindName;
    const isPart = PARTS.includes(kind);
    const gun = (build ?? p.loadout.weapon).platform;
    if (kind === 'gun' && this.side === 'own')
      return el(
        'section.page.side.gear',
        {},
        el('header.head', {}, this.back(), el('h2', {}, el('span', {}, name))),
        this.sides(),
        el('div.scroll.stack', {}, ...this.album.list(now)),
        el('footer', { 'data-in': '' }, this.album.tale(now))
      );
    const held = gear(wearing(p.loadout, arm).gun)!;
    const list = kind === 'gun' ? gearOf(kind).filter((x) => hangs(x.id as WeaponPlatformId, arm)) : gearOf(kind);
    if (arm === 'side' && kind === 'gun') list.sort((a, b) => a.price - b.price);
    const rows = list.map((x: Gear) => {
      const n = owned(p, x.key);
      const off = isPart && !suits(gun, kind as PartKind, x.id);
      const b = el(`button.piece${x.key === shown ? '.on' : ''}${kind === 'gun' ? '.big' : ''}${off ? '.off' : ''}`, { 'data-key': x.key, click: () => {
        if (off) return a.click('deny');
        // A tap shows it; what is at home goes on at once.
        if (n) {
          equip(p, x.key, arm);
          this.trial = null;
          a.click('equip');
          a.changed();
        } else {
          this.trial = x.key;
          a.click();
        }
        this.d.draw();
      } });
      const line = off ? `Does not go on ${held.own ? '' : 'the '}${held.name}.` : x.line;
      const state = x.key === now ? `<em class="is">${icon('check')}ON</em>` : n === Infinity ? '<em>FREE</em>' : n ? `<em>${n} AT HOME</em>` : coins(x.price);
      b.innerHTML = `${kind === 'gun' ? '' : `<i>${icon(ico)}</i>`}<span>${esc(x.name)}<small>${esc(line)}</small>${x.key === shown ? `<q>${esc(x.quip)}</q>` : ''}</span>${off && !n ? '' : state}`;
      if (kind === 'gun') b.prepend(gunPicture(a, { ...(build ?? freeKit().weapon), own: undefined, platform: x.id as WeaponPlatformId }, x.key === shown));
      else if (PICTURED.includes(kind) && x.id !== 'none') {
        const cell = b.firstElementChild!;
        cell.classList.add('pic');
        cell.replaceChildren(gearPicture(a, x.key, gun));
      }
      return b;
    });
    if (kind === 'gun' && arm === 'second') rows.unshift(this.bare(!build && !this.trial));
    const trial = copyKit(p.loadout);
    if (shown) put(trial, shown, arm);
    const after = gunIn(trial, arm);
    return el(
      'section.page.side.gear',
      {},
      el('header.head', {}, this.back(), el('h2', {}, el('span', {}, name))),
      kind === 'gun' && arm !== 'side' ? this.sides() : null,
      el('div.scroll.stack', {}, ...rows),
      el(
        'footer',
        { 'data-in': '' },
        after && (isPart || kind === 'gun') ? this.stats(build ?? after, after) : null,
        !g || owned(p, shown)
          ? null
          : button(`BUY FOR ${money(g.price)}`, () => {
              if (p.credits < g.price) return poor(this.d, g.price);
              buy(p, g.key, arm);
              this.trial = null;
              a.click('equip');
              a.changed();
              this.d.draw();
            }, '.go.big', 'token')
      )
    );
  }

  /** The line for an empty back. */
  private bare(on: boolean): HTMLElement {
    const { a } = this.d;
    const b = el(`button.piece${on ? '.on' : ''}`, { 'data-key': 'none', click: () => {
      clear(a.profile().loadout, 'second');
      this.trial = null;
      a.click('equip');
      a.changed();
      this.d.draw();
    } });
    b.innerHTML = `<i>${icon('x')}</i><span>No second gun<small>What stays at home cannot be lost.</small></span>${on ? `<em class="is">${icon('check')}ON</em>` : ''}`;
    return b;
  }

  private wardrobe(): HTMLElement {
    return el(
      'section.page.side.gear',
      {},
      el('header.head', {}, this.back(), el('h2', {}, el('span', {}, 'CLOTHES'))),
      el('div.scroll.stack', {}, ...this.closet.list()),
      this.closet.foot()
    );
  }

  private medicine(): HTMLElement {
    const { a } = this.d;
    const p = a.profile();
    const m = p.loadout.meds;
    const rows = MED_KEYS.map((k) => {
      const b = el('button.piece', { 'data-med': k, click: () => {
        if (m[k] >= MOST) return a.click('deny');
        if (p.credits < MED_PRICE[k]) return poor(this.d, MED_PRICE[k]);
        p.credits -= MED_PRICE[k];
        m[k]++;
        a.click();
        a.changed();
        this.d.draw();
      } });
      const dots = Array.from({ length: Math.max(MED_FULL[k], m[k]) }, (_, i) => `<u class="${i < m[k] ? 'full' : ''}"></u>`).join('');
      b.innerHTML = `<i class="pic">${find(k, MEDS[k][0])}</i><span>${MED_NAME[k]}<small>${MEDS[k][1]}</small><s>${dots}</s></span>${coins(MED_PRICE[k])}`;
      return b;
    });
    const cost = refillPrice(p);
    return el(
      'section.page.side.gear',
      {},
      el('header.head', {}, this.back(), el('h2', {}, el('span', {}, 'MEDICINE')), el('span.worth', {}, money(medsWorth(m)))),
      el('div.scroll.stack', {}, ...rows, el('p.hint', {}, `${press(true)} to buy one more.`)),
      fillPrice(m)
        ? el('footer', { 'data-in': '' }, button(cost ? `FILL UP FOR ${money(cost)}` : 'FILL UP FOR FREE', () => {
            if (!refill(p)) return poor(this.d, cost);
            a.click('equip');
            a.changed();
            this.d.draw();
          }, '.go.big', 'heal'))
        : null
    );
  }
}
