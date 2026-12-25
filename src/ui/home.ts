import { computeWeaponStats, fits } from '../combat/ballistics';
import { GAME } from '../config/names';
import { FreeArea, LobbyView } from '../engine/lobby';
import { buy, equip, fillMeds, fillPrice, freeKit, Gear, gear, GearKind, gearOf, insurePrice, kitWorth, MED_FULL, MED_NAME, MED_PRICE, medsWorth, owned, put, rebuy, rebuyPrice, worn } from '../systems/armory';
import { bestOffer, claim, CATEGORY_NAME, CONTRACTS, CRAFT_RECIPES, getContractState, giveLinePart, incrementContractMetric, LINE, offerFor, sell, stationPrice, STATION_TOP, takeFor, TRADERS } from '../systems/hideoutData';
import { Homecoming, levelOf, levelShare } from '../systems/saveGame';
import { cells, normalizeGridItems, pack, POUCH_COLS, POUCH_ROWS, STASH_COLS, STASH_ROWS } from '../systems/stashGrid';
import { LootItem, MedPouch, LifterLoadout, LifterProfile, RaidMode, TraderId, WeatherCondition } from '../types/game';
import { clock, el, esc, money } from './dom';
import { icon, lootIcon } from './icons';
import { button, choice, fades, grid, progress, row, toggle } from './parts';
import { controlRows, moreRows, SettingsActions, tunePanel } from './settings';

export type Tab = 'raid' | 'gear' | 'stash' | 'town' | 'settings';

export interface CloudState {
  name: string | null;
  text: string;
  busy: boolean;
  /** This copy of the game cannot reach the cloud. */
  off: boolean;
}

export interface HomeActions extends SettingsActions {
  profile(): LifterProfile;
  /** Something about the save changed. */
  changed(): void;
  deploy(weather: WeatherCondition, mode: RaidMode): void;
  view(v: LobbyView): void;
  weather(w: WeatherCondition): void;
  dress(l: LifterLoadout): void;
  drag(dx: number): void;
  portraits(): Record<TraderId, string>;
  cloud(): CloudState;
  signIn(): void;
  signOut(): void;
  fullscreen(): void;
  wipe(): void;
}

const SLOTS: [GearKind, string, string][] = [
  ['gun', 'GUN', 'gun'],
  ['optic', 'SIGHT', 'optic'],
  ['muzzle', 'MUZZLE', 'muzzle'],
  ['barrel', 'BARREL', 'barrel'],
  ['mag', 'MAGAZINE', 'mag'],
  ['ammo', 'ROUNDS', 'fire'],
  ['armor', 'VEST', 'vest'],
  ['shield', 'SHIELD', 'shield']
];

const NOTE = {
  clear: 'Clear sight and far shots.',
  cold_snap: 'More loot. You freeze outside: warm up under roofs and at fires.',
  hurricane: 'The most loot. They see and hear less, and so do you.'
} as const;

const FATES: Record<string, string> = {
  'giving up': 'You gave up.',
  'missing the last lift': 'The last lift went up without you.',
  'blood loss': 'You bled out. Bandages stop it.',
  'the fire': 'The fire got you. Rolling puts it out.',
  'the cold': 'You froze. Warm up under roofs and at fires.',
  'the valley': 'The valley got you.'
};
const fate = (how?: string): string => (how ? (FATES[how] ?? `Taken down by ${how}.`) : 'You did not make it.');

const coins = (n: number): string => `<span class="coin">${icon('token')}${money(n)}</span>`;

/** Everything between raids. */
export class Home {
  public readonly root = el('div.home', { hidden: true });
  private tab: Tab = 'raid';
  private weather: WeatherCondition = 'clear';
  private mode: RaidMode = 'pvpve';
  private slot: GearKind | 'meds' | null = null;
  private trial: string | null = null;
  private chosen: string | null = null;
  private town: 'people' | 'bench' | 'line' = 'people';
  private sett: 'controls' | 'more' | 'save' | 'about' = 'controls';
  private tuning = false;
  private bar = el('header.bar-top');
  private nav = el('nav');
  private main = el('main');
  private touch = el('div.spinner');
  private toastBox = el('div.toasts');
  private faces: Record<TraderId, string> | null = null;
  private back: Homecoming | null = null;

  constructor(
    parent: HTMLElement,
    private a: HomeActions
  ) {
    this.root.append(this.touch, this.main, this.bar, this.nav, this.toastBox);
    parent.append(this.root);
    let last: number | null = null;
    this.touch.addEventListener('pointerdown', (e) => {
      last = e.clientX;
      this.touch.setPointerCapture(e.pointerId);
    });
    this.touch.addEventListener('pointermove', (e) => {
      if (last === null) return;
      this.a.drag(e.clientX - last);
      last = e.clientX;
    });
    const up = (): void => void (last = null);
    this.touch.addEventListener('pointerup', up);
    this.touch.addEventListener('pointercancel', up);
  }

  public show(tab: Tab = this.tab): void {
    this.root.hidden = false;
    this.back = null;
    this.go(tab);
  }

  public hide(): void {
    this.root.hidden = true;
  }

  public get visible(): boolean {
    return !this.root.hidden;
  }

  private go(tab: Tab): void {
    this.tab = tab;
    this.slot = null;
    this.trial = null;
    this.chosen = null;
    this.tuning = false;
    this.draw();
  }

  /** Redraws the page, as after a cloud save came in. */
  public refresh(): void {
    if (this.visible) this.draw();
  }

  public toast(text: string, kind: 'info' | 'good' | 'bad' = 'info'): void {
    const t = el(`div.${kind}`, {}, text);
    this.toastBox.append(t);
    while (this.toastBox.children.length > 2) this.toastBox.firstElementChild!.remove();
    setTimeout(() => t.remove(), 3200);
  }

  /** A question that has to be answered before anything else. */
  public ask(title: string, text: string, answers: { label: string; sub: string }[], done: (n: number) => void): void {
    this.root.querySelector('.asking')?.remove();
    const box = el(
      'div.asking',
      {},
      el(
        'section.panel',
        {},
        el('header', {}, el('h2', {}, title)),
        el(
          'div.stack',
          {},
          el('p.hint', {}, text),
          ...answers.map((a, n) => {
            const b = el('button.piece', { 'data-answer': n, click: () => {
              this.a.click('equip');
              box.remove();
              done(n);
            } });
            b.innerHTML = `<span>${esc(a.label)}<small>${esc(a.sub)}</small></span>`;
            return b;
          })
        )
      )
    );
    this.root.append(box);
  }

  /** Where the figure can stand. */
  public free(): FreeArea {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const p = this.main.firstElementChild?.getBoundingClientRect();
    const top = 52;
    const low = this.nav.hidden ? h : h - this.nav.getBoundingClientRect().height;
    if (!p || this.back) return { x: 0, y: top, w, h: low - top };
    if (p.width > w * 0.8) {
      if (p.height > h * 0.62) return { x: 0, y: top, w, h: low - top };
      return { x: 0, y: top, w, h: Math.max(80, p.top - top) };
    }
    return { x: 0, y: top, w: Math.max(80, p.left), h: low - top };
  }

  private draw(): void {
    const keep = this.main.querySelector('.scroll')?.scrollTop ?? 0;
    const same = this.root.dataset.tab === this.tab;
    this.root.dataset.tab = this.tab;
    this.root.classList.toggle('after', !!this.back);
    this.drawBar();
    this.drawNav();
    const onBody = this.slot === 'armor' || this.slot === 'shield' || this.slot === 'meds';
    this.a.view(this.back ? 'wide' : this.tab === 'gear' ? (onBody ? 'person' : 'gun') : this.tab === 'raid' ? 'person' : 'wide');
    this.a.dress(this.shownKit());
    const page = this.back ? this.afterPage(this.back) : { raid: () => this.raidPage(), gear: () => this.gearPage(), stash: () => this.stashPage(), town: () => this.townPage(), settings: () => this.settingsPage() }[this.tab]();
    this.main.replaceChildren(page);
    const s = this.main.querySelector<HTMLElement>('.scroll');
    if (s && same) s.scrollTop = keep;
    fades(s ?? this.main.querySelector<HTMLElement>('.rows'));
  }

  private shownKit(): LifterLoadout {
    const p = this.a.profile();
    if (this.tab === 'gear') {
      const l = { ...p.loadout, weapon: { ...p.loadout.weapon } };
      if (this.trial) put(l, this.trial);
      return l;
    }
    return p.hideout.kit === 'own' ? p.loadout : freeKit();
  }

  private drawBar(): void {
    const p = this.a.profile();
    const share = levelShare(p.xp);
    this.bar.replaceChildren();
    const mark = el('div.mark');
    mark.innerHTML = `${icon('lift')}<b>${GAME.title}</b>`;
    const lvl = el('div.level');
    lvl.innerHTML = `<b>${levelOf(p.xp)}</b><div class="bar"><i style="transform:scaleX(${share.toFixed(3)})"></i></div>`;
    lvl.title = 'Your level';
    const purse = el('div.purse');
    purse.innerHTML = coins(p.credits);
    const dials = button('', () => {
      this.a.click();
      this.go(this.tab === 'settings' ? 'raid' : 'settings');
    }, `.x${this.tab === 'settings' ? '.on' : ''}`, 'sliders');
    dials.setAttribute('aria-label', 'Settings');
    this.bar.append(mark, lvl, purse, dials);
  }

  private drawNav(): void {
    const p = this.a.profile();
    this.nav.hidden = !!this.back;
    const ready = CONTRACTS.some((c) => {
      const s = getContractState(p, c.id);
      return !s.claimed && s.progress >= c.goal;
    });
    const tabs: [Tab, string, string, boolean][] = [
      ['raid', 'RAID', 'lift', false],
      ['gear', 'GEAR', 'gun', false],
      ['stash', 'STASH', 'stash', cells(p.stash) >= STASH_COLS * STASH_ROWS],
      ['town', 'TOWN', 'town', ready]
    ];
    this.nav.replaceChildren(
      ...tabs.map(([id, label, ico, dot]) => {
        const b = el(`button${this.tab === id ? '.on' : ''}`, { click: () => {
          this.a.click();
          this.go(id);
        }, 'data-tab': id });
        b.innerHTML = `${icon(ico)}<span>${label}</span>${dot ? '<i></i>' : ''}`;
        return b;
      })
    );
  }

  // ------------------------------------------------------------------ RAID

  private raidPage(): HTMLElement {
    const p = this.a.profile();
    const own = p.hideout.kit === 'own';
    const worth = kitWorth(p.loadout);
    const w = worn(p.loadout);
    const kit = (id: 'free' | 'own', title: string, lines: string): HTMLElement => {
      const b = el(`button.kit${(id === 'own') === own ? '.on' : ''}`, { 'data-kit': id, click: () => {
        p.hideout.kit = id;
        this.a.click('equip');
        this.a.changed();
        this.draw();
      } });
      b.innerHTML = `<b>${title}</b>${lines}`;
      return b;
    };
    const again = rebuyPrice(p);
    const cost = insurePrice(p.loadout);
    const fill = fillPrice(p.loadout.meds);
    const extras: (HTMLElement | null)[] = !own
      ? []
      : [
          cost > 0
            ? toggle(`Insure it for ${money(cost)}`, () => !!p.loadout.insured, (v) => {
                if (v && p.credits < cost) return this.poor(cost);
                p.loadout.insured = v;
                this.a.click(v ? 'equip' : 'back');
                this.a.changed();
              }, 'If you die, your gear comes back')
            : null,
          fill > 0
            ? this.buyRow('heal', 'Fill up medicine', `${Object.values(p.loadout.meds).reduce((x, y) => x + y, 0)} of ${Object.values(MED_FULL).reduce((x, y) => x + y, 0)} pieces`, fill, () => fillMeds(p))
            : null
        ];
    return el(
      'section.panel.side.ready',
      {},
      el('header', {}, el('h2', {}, GAME.map.toUpperCase())),
      el(
        'div.scroll.stack',
        {},
        el('h3', {}, 'WHAT YOU CARRY'),
        el(
          'div.kits',
          {},
          kit('free', 'FREE KIT', `<span>${gear('gun:carbine74')!.name}<br>${gear('armor:2')!.name}</span><em class="good">Nothing to lose</em>`),
          kit('own', 'MY GEAR', `<span>${esc(gear(w.gun)!.name)}<br>${esc(gear(w.armor)!.name)}</span><em class="warn">${worth ? `${money(worth)} at stake` : 'Nothing to lose'}</em>`)
        ),
        ...extras,
        again > 0 && again <= p.credits ? this.buyRow('gun', 'Buy the last kit again', 'The one you lost', again, () => {
          const ok = rebuy(p);
          if (ok) p.hideout.kit = 'own';
          return ok;
        }) : null,
        el('h3', {}, 'WEATHER'),
        choice<WeatherCondition>(
          [
            { id: 'clear', label: 'CLEAR', icon: 'sun' },
            { id: 'cold_snap', label: 'FROST', icon: 'frost' },
            { id: 'hurricane', label: 'STORM', icon: 'storm' }
          ],
          () => this.weather,
          (v) => {
            this.weather = v;
            this.a.click();
            this.a.weather(v);
            this.draw();
          },
          '.flat'
        ),
        el('p.hint', {}, NOTE[this.weather]),
        toggle('Peaceful lifters', () => this.mode === 'ceasefire', (v) => {
          this.mode = v ? 'ceasefire' : 'pvpve';
          this.a.click();
        }, 'Only machines hunt you')
      ),
      button('GO DOWN', () => this.a.deploy(this.weather, this.mode), '.go.big.down', 'lift')
    );
  }

  private poor(price: number): void {
    this.a.click('deny');
    this.toast(`You need ${money(price - this.a.profile().credits)} more tokens`, 'bad');
  }

  /** A line that costs something. */
  private buyRow(ico: string, title: string, sub: string, price: number, act: () => boolean): HTMLElement {
    const b = el('button.offer');
    b.innerHTML = `<i>${icon(ico)}</i><span>${esc(title)}<small>${esc(sub)}</small></span>${coins(price)}`;
    b.classList.toggle('poor', this.a.profile().credits < price);
    b.addEventListener('click', () => {
      if (this.a.profile().credits < price) return this.poor(price);
      if (!act()) return this.a.click('deny');
      this.a.click('equip');
      this.a.changed();
      this.draw();
    });
    return b;
  }

  // ------------------------------------------------------------------ GEAR

  private gearPage(): HTMLElement {
    const p = this.a.profile();
    const w = worn(p.loadout);
    if (this.slot === 'meds') return this.medsPage();
    if (this.slot) return this.slotPage(this.slot);
    const taken = SLOTS.filter(([k]) => k === 'gun' || k === 'armor' || k === 'shield' || fits(p.loadout.weapon.platform, k));
    const cards = taken.map(([kind, label, ico]) => {
      const g = gear(w[kind])!;
      const b = el('button.slot', { 'data-slot': kind, click: () => {
        this.a.click();
        this.slot = kind;
        this.trial = null;
        this.draw();
      } });
      b.innerHTML = `${icon(ico)}<span><small>${label}</small>${esc(g.name)}</span>`;
      return b;
    });
    const meds = el('button.slot.wide', { 'data-slot': 'meds', click: () => {
      this.a.click();
      this.slot = 'meds';
      this.draw();
    } });
    meds.innerHTML = `${icon('heal')}<span><small>MEDICINE</small>${(Object.keys(MED_NAME) as (keyof MedPouch)[]).map((k) => `${p.loadout.meds[k]} ${p.loadout.meds[k] === 1 ? MED_NAME[k].toLowerCase().slice(0, -1) : MED_NAME[k].toLowerCase()}`).slice(0, 2).join(', ')}, …</span>`;
    return el(
      'section.panel.side.gear',
      {},
      el('header', {}, el('h2', {}, 'MY GEAR'), el('span.worth', {}, money(kitWorth(p.loadout)))),
      el('div.scroll.stack', {}, el('div.slots', {}, ...cards, meds), this.stats(p.loadout, null), el('p.hint', {}, 'You take this gear down when you choose MY GEAR. If you die you lose it. Pieces with no price never run out.'))
    );
  }

  private stats(l: LifterLoadout, next: LifterLoadout | null): HTMLElement {
    const a = computeWeaponStats(l.weapon);
    const b = next ? computeWeaponStats(next.weapon) : a;
    const rows: [string, (s: typeof a) => number][] = [
      ['Damage', (s) => Math.min(1, (s.fleshDamage * s.pellets) / 175)],
      ['Fire rate', (s) => s.rpm / 900],
      ['Accuracy', (s) => 1 - Math.min(0.95, s.spreadAds / 0.052)],
      ['Steadiness', (s) => 1 - Math.min(0.95, s.recoilKick / 2.1)],
      ['Handling', (s) => s.ergonomics / 100],
      ['Quietness', (s) => 1 - Math.min(0.95, s.noiseRadius / 90)]
    ];
    const box = el('div.stats');
    for (const [name, f] of rows) {
      const x = f(a);
      const y = f(b);
      const d = y - x;
      const bar = el('div.bar');
      bar.innerHTML = `<i class="${d > 0.004 ? 'up' : d < -0.004 ? 'down' : ''}" style="transform:scaleX(${Math.max(x, y).toFixed(3)})"></i><i style="transform:scaleX(${Math.min(x, y).toFixed(3)})"></i>`;
      box.append(el('span', {}, name), bar);
    }
    return box;
  }

  private slotPage(kind: GearKind): HTMLElement {
    const p = this.a.profile();
    const now = worn(p.loadout)[kind];
    const [, label] = SLOTS.find((s) => s[0] === kind)!;
    const shown = this.trial ?? now;
    const g = gear(shown)!;
    const have = owned(p, shown);
    const rows = gearOf(kind).map((x: Gear) => {
      const n = owned(p, x.key);
      const b = el(`button.piece${x.key === shown ? '.on' : ''}`, { 'data-key': x.key, click: () => {
        // A tap shows it; what is at home goes on at once.
        if (n) {
          equip(p, x.key);
          this.trial = null;
          this.a.click('equip');
          this.a.changed();
        } else {
          this.trial = x.key;
          this.a.click();
        }
        this.draw();
      } });
      b.innerHTML = `<span>${esc(x.name)}<small>${esc(x.line)}</small></span>${x.key === now ? '<em class="good">ON</em>' : n === Infinity ? '<em>FREE</em>' : n ? `<em>${n} AT HOME</em>` : coins(x.price)}`;
      return b;
    });
    const trial = { ...p.loadout, weapon: { ...p.loadout.weapon } };
    put(trial, shown);
    return el(
      'section.panel.side.gear',
      {},
      el('header', {}, button('', () => {
        this.a.click('back');
        this.slot = null;
        this.trial = null;
        this.draw();
      }, '.x', 'left'), el('h2', {}, label)),
      el('div.scroll.stack', {}, ...rows, kind === 'armor' || kind === 'shield' ? null : this.stats(p.loadout, trial)),
      have
        ? null
        : button(`BUY FOR ${money(g.price)}`, () => {
            if (p.credits < g.price) return this.poor(g.price);
            buy(p, g.key);
            this.trial = null;
            this.a.click('equip');
            this.a.changed();
            this.draw();
          }, '.go.big', 'token')
    );
  }

  private medsPage(): HTMLElement {
    const p = this.a.profile();
    const m = p.loadout.meds;
    const what: Record<keyof MedPouch, string> = { shieldCell: 'Charges your shield', bandage: 'Stops light bleeding', tourniquet: 'Stops heavy bleeding', splint: 'Mends a broken leg', medkit: 'Heals half of you' };
    const rows = (Object.keys(MED_NAME) as (keyof MedPouch)[]).map((k) => {
      const b = el('button.piece', { 'data-med': k, click: () => {
        if (m[k] >= 8) return this.a.click('deny');
        if (p.credits < MED_PRICE[k]) return this.poor(MED_PRICE[k]);
        p.credits -= MED_PRICE[k];
        m[k]++;
        this.a.click();
        this.a.changed();
        this.draw();
      } });
      b.innerHTML = `<span>${m[k]} × ${MED_NAME[k]}<small>${what[k]}</small></span>${coins(MED_PRICE[k])}`;
      return b;
    });
    const fill = fillPrice(m);
    return el(
      'section.panel.side.gear',
      {},
      el('header', {}, button('', () => {
        this.a.click('back');
        this.slot = null;
        this.draw();
      }, '.x', 'left'), el('h2', {}, 'MEDICINE'), el('span.worth', {}, money(medsWorth(m)))),
      el('div.scroll.stack', {}, el('p.hint', {}, 'Tap to buy one more.'), ...rows),
      fill ? button(`FILL UP FOR ${money(fill)}`, () => {
        if (!fillMeds(p)) return this.poor(fill);
        this.a.click('equip');
        this.a.changed();
        this.draw();
      }, '.go.big', 'heal') : null
    );
  }

  // ------------------------------------------------------------------ STASH

  private stashPage(): HTMLElement {
    const p = this.a.profile();
    const item = [...p.stash, ...p.securePouch].find((i) => i.id === this.chosen) ?? null;
    const inPocket = !!item && p.securePouch.some((i) => i.id === item.id);
    const tap = (i: LootItem): void => {
      this.a.click();
      this.chosen = this.chosen === i.id ? null : i.id;
      this.draw();
    };
    const info = el('div.about');
    if (item) {
      const o = bestOffer(p, item);
      info.innerHTML = `<b class="${item.rarity}">${icon(lootIcon(item.templateId))}${esc(item.name)}</b><p>${esc(item.description)}</p>`;
      info.append(
        el(
          'div.acts',
          {},
          button(`SELL ${money(o.price)}`, () => {
            sell(p, [item.id]);
            this.chosen = null;
            this.a.click('scrap');
            this.a.changed();
            this.draw();
          }, '.go'),
          button(inPocket ? 'TO THE STASH' : 'TO THE POCKET', () => {
            const to = inPocket ? pack([...p.stash, item], STASH_COLS, STASH_ROWS) : pack([...p.securePouch, item], POUCH_COLS, POUCH_ROWS);
            if (!to) return this.a.click('deny');
            if (inPocket) {
              p.securePouch = p.securePouch.filter((i) => i.id !== item.id);
              p.stash = to;
            } else {
              p.stash = p.stash.filter((i) => i.id !== item.id);
              p.securePouch = to;
            }
            this.a.click();
            this.a.changed();
            this.draw();
          })
        ),
        el('p.who', {}, `${o.trader.name} pays the most for this.`)
      );
    } else info.innerHTML = '<p>Tap something to sell it or to put it in your pocket. The machines never get what is in the inner pocket.</p>';
    const all = offerFor(p, p.stash);
    return el(
      'section.panel.page.stash',
      {},
      el('header', {}, el('h2', {}, 'STASH'), el('span.room', {}, `${cells(p.stash)}/${STASH_COLS * STASH_ROWS}`)),
      el(
        'div.scroll.cols',
        {},
        grid(p.stash, STASH_COLS, STASH_ROWS, { chosen: this.chosen, onTap: tap }),
        el('div.sidebar', {}, el('h3', {}, 'INNER POCKET'), grid(p.securePouch, POUCH_COLS, POUCH_ROWS, { chosen: this.chosen, onTap: tap }), info)
      ),
      el(
        'footer',
        {},
        button('TIDY UP', () => {
          p.stash = pack(p.stash, STASH_COLS, STASH_ROWS) ?? normalizeGridItems(p.stash, STASH_COLS, STASH_ROWS);
          this.a.click();
          this.a.changed();
          this.draw();
        }),
        p.stash.length
          ? button(`SELL ALL FOR ${money(all)}`, () => {
              const n = sell(p, p.stash.map((i) => i.id));
              this.chosen = null;
              this.a.click('rare');
              this.a.changed();
              this.toast(`Sold for ${money(n)} tokens`, 'good');
              this.draw();
            }, '.go', 'token')
          : null
      )
    );
  }

  // ------------------------------------------------------------------ TOWN

  private townPage(): HTMLElement {
    const p = this.a.profile();
    const body = { people: () => this.people(p), bench: () => this.bench(p), line: () => this.line(p) }[this.town]();
    return el(
      'section.panel.page.town',
      {},
      el('header', {}, el('h2', {}, GAME.town.toUpperCase())),
      choice([{ id: 'people', label: 'JOBS' }, { id: 'bench', label: 'WORKBENCH' }, { id: 'line', label: 'THE NEW LINE' }], () => this.town, (v) => {
        this.town = v;
        this.a.click();
        this.draw();
      }, '.tabs'),
      body
    );
  }

  private people(p: LifterProfile): HTMLElement {
    this.faces ??= this.a.portraits();
    const cards = Object.values(TRADERS).map((t) => {
      const jobs = CONTRACTS.filter((c) => c.trader === t.id)
        .map((c) => ({ c, s: getContractState(p, c.id) }))
        .sort((x, y) => Number(x.s.claimed) - Number(y.s.claimed));
      const open = jobs.filter((j) => !j.s.claimed).slice(0, 3);
      const list = open.map(({ c, s }) => {
        const ready = s.progress >= c.goal;
        const b = el(`button.job${ready ? '.ready' : ''}`, { 'data-job': c.id, click: () => {
          if (!ready) return this.a.click();
          claim(p, c);
          this.a.click('rare');
          this.a.changed();
          this.toast(`${t.name} paid ${money(c.rewardCredits)} tokens`, 'good');
          this.draw();
        } });
        b.innerHTML = `<span>${esc(c.title)}<small>${esc(c.objective)}</small></span>${ready ? '<em>TAKE THE PAY</em>' : `<em>${s.progress}/${c.goal}</em>`}${coins(c.rewardCredits)}`;
        b.append(progress(s.progress / c.goal));
        return b;
      });
      const face = el('div.face');
      face.innerHTML = `<img alt="" src="${this.faces![t.id]}"><div><b>${t.name}</b><small>${t.role}</small></div>`;
      return el('article', {}, face, el('p.bio', {}, t.bio), ...(list.length ? list : [el('p.hint', {}, 'No more jobs for now.')]));
    });
    return el('div.scroll.folk', {}, ...cards);
  }

  private bench(p: LifterProfile): HTMLElement {
    const box = el('div.scroll.stack');
    for (const st of ['workbench', 'medstation'] as const) {
      const lvl = st === 'workbench' ? p.hideout.workbenchLevel : p.hideout.medStationLevel;
      box.append(el('h3', {}, `${st === 'workbench' ? 'WORKBENCH' : 'SICK BAY'} · LEVEL ${lvl}`));
      for (const r of CRAFT_RECIPES.filter((x) => x.station === st)) {
        const items = r.needs ? takeFor(p, r.needs.category, r.needs.n) : [];
        const locked = lvl < r.minLevel;
        const need = r.needs ? `${r.needs.n} × ${CATEGORY_NAME[r.needs.category]}` : '';
        const b = this.buyRow(r.icon, r.title, locked ? `Needs level ${r.minLevel}` : `${r.subtitle}. Uses ${need}${items ? '' : ' (not in your stash)'}`, r.costCredits, () => {
          if (locked || !items) return false;
          p.credits -= r.costCredits;
          p.stash = p.stash.filter((i) => !items.includes(i));
          const text = r.make(p);
          p.stash = normalizeGridItems(p.stash, STASH_COLS, STASH_ROWS);
          p.hideout.craftsCompleted++;
          incrementContractMetric(p, 'crafts', 1);
          this.toast(text, 'good');
          return true;
        });
        if (locked || !items) b.classList.add('locked');
        box.append(b);
      }
      if (lvl < STATION_TOP) {
        box.append(
          this.buyRow('tool', `Raise to level ${lvl + 1}`, st === 'workbench' ? 'More things to make' : 'More medicine to make', stationPrice(lvl), () => {
            p.credits -= stationPrice(lvl);
            if (st === 'workbench') p.hideout.workbenchLevel++;
            else p.hideout.medStationLevel++;
            return true;
          })
        );
      }
    }
    return box;
  }

  private line(p: LifterProfile): HTMLElement {
    const h = p.hideout;
    const part = takeFor(p, LINE.needs, 1);
    const box = el('div.scroll.stack.newline');
    box.append(
      el('p.hint', {}, 'The old cable will not hold for ever. Cresta is hanging a second one, clamp by clamp. Every part you give brings it closer, and when it is done the town pays for a feast and for you.'),
      el('div.big', {}, el('b', {}, `${h.caravanParts} / ${h.caravanGoal}`), el('span', {}, 'PARTS IN PLACE')),
      progress(h.caravanParts / h.caravanGoal, '.thick'),
      this.buyRow('cable_clamp', 'Put in one part', part ? `Uses ${part[0].name} from your stash. ${LINE.xp} experience` : `Needs something from ${CATEGORY_NAME[LINE.needs]} in your stash`, LINE.partCredits, () => {
        if (!part) return false;
        p.credits -= LINE.partCredits;
        p.stash = p.stash.filter((i) => i !== part[0]);
        const done = giveLinePart(p);
        this.toast(done ? `The line is finished! ${money(LINE.reward)} tokens` : 'One more part in place', 'good');
        return true;
      }),
      el('p.hint', {}, h.expeditionsCompleted ? `Lines finished: ${h.expeditionsCompleted}` : `The finished line pays ${money(LINE.reward)} tokens.`)
    );
    return box;
  }

  // ------------------------------------------------------------------ SETTINGS

  private settingsPage(): HTMLElement {
    if (this.tuning) {
      const t = tunePanel(this.a, () => {
        this.tuning = false;
        this.a.click('back');
        this.draw();
      });
      t.classList.add('page');
      return t;
    }
    const p = this.a.profile();
    const c = this.a.cloud();
    const pages: Record<typeof this.sett, () => (HTMLElement | null)[]> = {
      controls: () => [
        ...controlRows(this.a),
        el('div.pair', {}, button('MOVE BUTTONS', () => this.a.movePads(), '', 'hand'), button('BUTTONS AS BEFORE', () => {
          this.a.forgetPads();
          this.a.click('back');
          this.toast('The buttons are back in their places');
        })),
        button('TUNE HOW IT FEELS', () => {
          this.a.click();
          this.tuning = true;
          this.draw();
        }, '', 'sliders')
      ],
      more: () => [...moreRows(this.a), button('FULL SCREEN', () => this.a.fullscreen(), '', 'full')],
      save: () => {
        let sure = false;
        const wipe = button('START OVER', () => {
          if (!sure) {
            sure = true;
            wipe.querySelector('span')!.textContent = 'TAP AGAIN: EVERYTHING IS DELETED';
            return this.a.click('deny');
          }
          this.a.wipe();
        }, '.bad');
        return [
          el('p.hint', {}, 'Your progress is saved on this device by itself.'),
          el('p.hint', {}, c.off ? 'This test copy cannot reach the cloud save.' : c.name ? `Signed in as ${c.name}. A copy is kept in the cloud too.` : 'Sign in with Google to keep a copy in the cloud and to play on another device.'),
          c.text ? el('p.hint.warn', {}, c.text) : null,
          c.off ? null : c.name ? button('SIGN OUT', () => this.a.signOut()) : button(c.busy ? 'ONE MOMENT …' : 'SIGN IN WITH GOOGLE', () => this.a.signIn(), '.go', 'cloud'),
          el('div.record', {}, ...([['Raids survived', p.raidsCompleted], ['Raids lost', p.raidsKia], ['Wardens destroyed', p.arcKills], ['Lifters met', p.rivalEncounters]] as [string, number][]).flatMap(([k, v]) => [el('span', {}, k), el('b', {}, money(v))])),
          wipe
        ];
      },
      about: () => [
        el('p.hint', {}, `${GAME.short} is made for one phone and one player.`),
        el('p.hint', {}, 'People: MakeHuman (Data Collection AB, Joel Palmius, Jonas Hauquier), CC0. Movements: Universal Animation Library by Quaternius, CC0. Surfaces and sky: Poly Haven (Greg Zaal, Jarod Guest and others) and ambientCG, CC0. Letters: Barlow by Jeremy Tribby, Open Font License. Built with three.js, MIT.'),
        el('p.hint', {}, 'Machines, guns, buildings, the valley, icons, sounds and music were made for this game.'),
        el('a.hint', { href: `${import.meta.env.BASE_URL}licences.txt`, target: '_blank', rel: 'noopener' }, 'All licences')
      ]
    };
    return el(
      'section.panel.page.settings',
      {},
      el('header', {}, el('h2', {}, 'SETTINGS')),
      choice([{ id: 'controls', label: 'CONTROLS' }, { id: 'more', label: 'SOUND & PICTURE' }, { id: 'save', label: 'SAVED GAME' }, { id: 'about', label: 'THANKS' }], () => this.sett, (v) => {
        this.sett = v;
        this.a.click();
        this.draw();
      }, '.tabs'),
      el('div.scroll.stack', {}, ...pages[this.sett]())
    );
  }

  // ------------------------------------------------------------------ after a raid

  public after(h: Homecoming): void {
    this.root.hidden = false;
    this.back = h;
    this.tab = 'raid';
    this.draw();
  }

  private afterPage(h: Homecoming): HTMLElement {
    const p = this.a.profile();
    const names = (list: Gear[]): string[] => [...new Set(list.map((g) => g.name))].map((n) => {
      const many = list.filter((g) => g.name === n).length;
      return many > 1 ? `${n} ×${many}` : n;
    });
    const s = h.summary;
    const worth = offerFor(p, h.loot.filter((i) => p.stash.some((x) => x.id === i.id)));
    const up = levelOf(h.xpAfter) - levelOf(h.xpBefore);
    const leave = (tab: Tab): void => {
      this.a.click();
      this.show(tab);
    };
    const fact = (ico: string, n: string, text: string): string => `<div>${icon(ico)}<b>${n}</b><small>${text}</small></div>`;
    const facts = el('div.facts');
    facts.innerHTML = fact('machine', String(s.arcKills), 'Wardens') + fact('person', String(s.rivalKills), 'Lifters') + fact('clock', clock(s.durationSec), 'below') + fact('token', money(s.scrap ?? 0), 'from scrap');
    const again = rebuyPrice(p);
    return el(
      `section.panel.page.debrief${h.won ? '.won' : '.lost'}`,
      {},
      el('header', {}, el('h2', {}, h.won ? 'HOME ALIVE' : 'LOST IN THE VALLEY')),
      el(
        'div.scroll.stack',
        {},
        h.won ? null : el('p.how', {}, fate(s.causeOfDeath)),
        facts,
        el('div.xp', {}, el('span', {}, `LEVEL ${levelOf(h.xpAfter)}`), progress(levelShare(h.xpAfter)), el('b', {}, `+${money(s.xpEarned)}`)),
        up > 0 ? el('p.news', {}, `You reached level ${levelOf(h.xpAfter)}. The valley will send more after you.`) : null,
        ...h.jobs.map((j) => el('p.news', {}, `Job done: ${j}. The pay waits in ${GAME.town}.`)),
        h.gear.length ? el('h3', {}, 'NEW IN YOUR ARMORY') : null,
        h.gear.length ? el('div.chips', {}, ...names(h.gear).map((n) => el('p.found', {}, n))) : null,
        h.won && h.loot.length ? el('h3', {}, worth > 0 ? 'CARRIED HOME' : 'CARRIED HOME, ALL SOLD') : null,
        h.won && h.loot.length ? el('div.haul', {}, ...[...h.loot].sort((x, y) => y.value - x.value).map((i) => row(i, () => this.a.click()))) : null,
        h.won && !h.loot.length && !h.gear.length ? el('p.hint', {}, 'An empty bag, but you are alive.') : null,
        !h.won && h.lost.length ? el('h3', {}, 'LEFT BEHIND') : null,
        !h.won && h.lost.length ? el('div.chips', {}, ...names(h.lost).map((n) => el('p.gone', {}, n))) : null,
        !h.won && !h.own ? el('p.hint', {}, 'You went down with the free kit: nothing lost but the loot.') : null,
        !h.won && h.insured ? el('p.news', {}, 'Your gear was insured. It is back in your armory.') : null
      ),
      el(
        'footer',
        {},
        h.won && worth > 0
          ? button(`SELL IT ALL FOR ${money(worth)}`, () => {
              const n = sell(p, h.loot.map((i) => i.id));
              this.a.click('rare');
              this.a.changed();
              this.toast(`Sold for ${money(n)} tokens`, 'good');
              this.draw();
            }, '', 'token')
          : null,
        !h.won && h.own && again > 0 && again <= p.credits
          ? button(`SAME KIT AGAIN FOR ${money(again)}`, () => {
              rebuy(p);
              this.a.click('equip');
              this.a.changed();
              this.draw();
            }, '', 'gun')
          : null,
        button('HOME', () => leave('raid')),
        button('GO DOWN AGAIN', () => {
          this.back = null;
          this.a.deploy(this.weather, this.mode);
        }, '.go', 'lift')
      )
    );
  }
}
