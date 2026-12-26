import { GAME } from '../../config/names';
import { BREEDS, DOG_NAME_LONG, DOG_NAMES, DOGS, FIRST_DOG } from '../../config/dogs';
import type { Asker } from '../../config/errands';
import { TOWNSFOLK } from '../../config/lines';
import type { Offer } from '../../engine/camp';
import { LobbyView } from '../../engine/lobby';
import type { Trick } from '../../ai/hound';
import { claim, CONTRACTS, getContractState, giveLinePart, LINE, TRADERS } from '../../systems/hideoutData';
import { needName, takeFor } from '../../systems/needs';
import { heard, next as turn } from '../../systems/turns';
import { within } from '../../systems/stars';
import { LifterProfile, TraderId } from '../../types/game';
import type { Part } from '../../world/base';
import { el, esc, money } from '../dom';
import { icon } from '../icons';
import { ui } from '../scale';
import { capFor, keyed } from '../caps';
import { button, choice, progress } from '../parts';
import { Bench } from './bench';
import { buyRow, coins, Desk, head, Page } from './desk';
import { Favors, wish } from './favors';
import { Kitchen } from './kitchen';
import { Talk } from './talk';
import { next, Works } from './works';
import './town.css';

type Place = TraderId | 'bench' | 'line' | 'walk' | 'dog' | 'scope' | 'kitchen' | 'board';
type Side = 'tasks' | 'build';

/** The door plates: in front of the station, and in the base. */
const PLACES: Place[] = ['shani', 'vittore', 'dottore', 'bench', 'line'];
const ROOMS: Place[] = ['shani', 'vittore', 'dottore', 'bench', 'kitchen', 'board', 'dog'];
const SIDES: { id: Side; label: string }[] = [{ id: 'tasks', label: 'TASKS' }, { id: 'build', label: 'BUILD' }];
/** What the camera shows while the plan of a part is open. */
const SIGHTS: Record<Part, LobbyView> = { stash: 'stash', bench: 'bench', med: 'med', kennel: 'kennel', kitchen: 'kitchen', radio: 'radio' };
/** What the door plates of the places say that belong to nobody, and their sign. */
const SIGNS: Partial<Record<Place, [string, string]>> = { bench: ['BENCH', 'bench'], line: ['NEW LINE', 'lift'], kitchen: ['KITCHEN', 'fork'], board: ['BOARD', 'paper'], dog: ['DOG', 'dog'] };
const TRICKS: [Trick, string][] = [['sit', 'SIT'], ['lie', 'DOWN'], ['roll', 'ROLL'], ['beg', 'BEG'], ['speak', 'SPEAK']];
/** The player has walked about in the base before. */
const WALKED = 'walked';
/** The keys for what can be done where the lifter stands. */
const KEYS = ['use', 'talk'] as const;

/** Jobs whose pay waits, by who gave them. */
export function ready(p: LifterProfile, who?: TraderId): number {
  return CONTRACTS.filter((c) => {
    const s = getContractState(p, c.id);
    return (!who || c.trader === who) && !s.claimed && s.progress >= c.goal;
  }).length;
}

/** The base: a walk about it, and whoever and whatever one can walk up to. Until its files are there, the same people under the station roof. */
export class TownPage implements Page {
  private at: Place = 'shani';
  private stick = el('div.stick', { hidden: true }, el('i'));
  private prompts = el('div.prompts');
  private offers: Offer[] = [];
  /** How to walk: until the player has done so once. */
  private hint: HTMLElement | null = null;
  private shown = '';
  /** The door plates come in with the page, not again with every person. */
  private fresh = true;
  private talk: Talk;
  private works: Works;
  private bench: Bench;
  private kitchen: Kitchen;
  /** The plan that somebody asked for from outside. */
  private asked: Part | 'tasks' | null = null;
  /** What hangs on the board: what people want, or what can be built. */
  private side: Side = 'tasks';
  private favors: Favors;

  constructor(private d: Desk) {
    this.talk = new Talk(d);
    this.works = new Works(d);
    this.bench = new Bench(d);
    this.kitchen = new Kitchen(d);
    this.favors = new Favors(d);
  }

  public view(): LobbyView {
    if (this.at === 'board') return this.side === 'tasks' ? this.favors.sight : this.works.part ? SIGHTS[this.works.part] : 'plans';
    return this.at === 'walk' ? 'base' : this.at;
  }

  /** The next time the page opens, the plan of this part lies on it, or what people want. */
  public wants(what: Part | 'tasks'): void {
    this.asked = what;
  }

  public get walks(): boolean {
    return this.at === 'walk';
  }

  public enter(): void {
    this.fresh = true;
    if (this.d.a.walk()) {
      this.at = this.asked ? 'board' : 'walk';
      if (this.asked) this.pin(this.asked);
      this.asked = null;
      this.meet();
      return;
    }
    // Whoever has money for the player is seen first.
    const p = this.d.a.profile();
    this.at = PLACES.find((x) => x in TRADERS && ready(p, x as TraderId)) ?? this.at;
    this.meet();
  }

  /** Whoever the player comes to has something to say. */
  private meet(): void {
    if (this.at in TRADERS) this.talk.greet(this.at as TraderId);
    else this.talk.hush();
  }

  public draw(): HTMLElement {
    const p = this.d.a.profile();
    if (this.at === 'scope') return this.scope();
    const { at } = this;
    const body = at === 'walk' ? this.walk() : at === 'dog' ? this.kennel(p) : at === 'bench' ? this.workbench() : at === 'kitchen' ? this.eat() : at === 'board' ? this.board(p) : at === 'line' ? this.line(p) : this.trader(p, at);
    if (at in TRADERS) body.append(this.talk.stage(at as TraderId));
    // From everywhere it is one step back to the walk.
    if (at !== 'walk' && this.d.a.walk()) body.querySelector('.head')!.prepend(this.back());
    body.append(this.doors(p, this.fresh));
    this.fresh = false;
    return body;
  }

  private to(at: Place, dir: 1 | -1 = 1): void {
    if (at === this.at) return;
    this.fresh = this.at === 'walk' || at === 'walk';
    this.at = at;
    this.d.step(dir);
    this.meet();
  }

  private back(): HTMLElement {
    const b = button('', () => {
      this.d.a.click('back');
      this.to('walk', -1);
    }, '.x.back', 'left');
    b.setAttribute('aria-label', 'Back');
    return b;
  }

  // ------------------------------------------------------------------ the walk

  private walk(): HTMLElement {
    this.shown = '';
    this.prompts.replaceChildren();
    this.hint = heard(WALKED) ? null : el('p.how', {}, ui.device === 'mouse' ? 'W A S D to walk. Drag to look around.' : 'Left thumb walks, right thumb looks around.');
    return el('section.page.full.walk', {}, this.hint, this.stick, this.prompts);
  }

  public tick(): void {
    const w = this.at === 'walk' && this.d.a.walk();
    if (!w) return;
    const { active, ox, oy, dx, dy } = w.stick;
    this.stick.hidden = !active;
    if (active) {
      this.stick.style.transform = `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)`;
      (this.stick.firstElementChild as HTMLElement).style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    }
    if (this.hint && w.strolls()) {
      turn(WALKED, 2);
      this.hint.remove();
      this.hint = null;
    }
    const offers = w.offers();
    const key = offers.map((o) => o.label + o.about).join();
    this.offers = offers;
    if (key === this.shown) return;
    this.shown = key;
    this.prompts.replaceChildren(
      ...offers.map((o, n) => {
        const b = el(`button.prompt${n ? '.second' : ''}`, { 'data-act': o.act, click: () => this.act(o) });
        b.innerHTML = `${icon(o.icon)}<span>${esc(o.label)}<small>${esc(o.about)}</small></span>`;
        return keyed(b, capFor(KEYS[n]));
      })
    );
  }

  public press(n: number): void {
    if (this.at === 'walk' && this.offers[n]) this.act(this.offers[n]);
  }

  private act(o: Offer): void {
    const { d } = this;
    if (o.act === 'album') d.album();
    else if (o.act === 'clothes') d.closet();
    else if (o.act === 'stash' || o.act === 'lift') {
      d.a.click();
      d.go(o.act === 'lift' ? 'raid' : 'stash');
    } else if (o.act === 'pet' || o.act === 'ball' || o.act === 'talk' || o.act === 'bed') d.a.walk()?.act(o);
    else if (o.act === 'ask') {
      d.a.click();
      this.ask(o.who as Asker);
    } else {
      d.a.click();
      if (o.act === 'board') this.pin('tasks');
      this.to(o.act);
    }
  }

  private scope(): HTMLElement {
    return el('section.page.full.scope', {}, el('i.lens'), this.back(), el('p.hint', {}, 'Drag to look around'));
  }

  // ------------------------------------------------------------------ the dog

  private kennel(p: LifterProfile): HTMLElement {
    const { d } = this;
    const pet = (p.hideout.dog ??= { ...FIRST_DOG });
    const name = el('input', { type: 'text', value: pet.name, maxlength: DOG_NAME_LONG, 'aria-label': 'Name of the dog', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done' }) as HTMLInputElement;
    const call = (to: string): void => {
      const text = to.replace(/\s+/g, ' ').trim().slice(0, DOG_NAME_LONG);
      if (text && text !== pet.name) {
        pet.name = text;
        d.a.changed();
        d.a.walk()?.trick('speak');
      }
      name.value = pet.name;
    };
    name.addEventListener('change', () => call(name.value));
    name.addEventListener('keydown', (e) => e.key === 'Enter' && name.blur());
    const dice = button('', () => {
      d.a.click();
      const others = DOG_NAMES.filter((n) => n !== pet.name);
      call(others[Math.floor(Math.random() * others.length)]);
    }, '.x', 'dice');
    dice.setAttribute('aria-label', 'Another name');
    const list = BREEDS.map((id) => {
      const k = DOGS[id];
      const b = el(`button.breed${id === pet.breed ? '.on' : ''}`, { 'data-breed': id, 'aria-pressed': String(id === pet.breed), click: () => {
        if (id === pet.breed) return void d.a.walk()?.trick('speak');
        pet.breed = id;
        d.a.click('equip');
        d.a.changed();
        d.draw();
      } });
      b.innerHTML = `<b>${esc(k.title)}</b><small>${esc(k.about)}</small>${icon('check')}`;
      return b;
    });
    return el(
      'section.page.side.town.kennel',
      {},
      head('YOUR DOG'),
      el(
        'div.scroll.stack',
        {},
        el('div.naming', {}, name, dice),
        el('div.tricks', {}, ...TRICKS.map(([id, label]) => button(label, () => d.a.walk()?.trick(id)))),
        wish(d, 'dog', () => this.ask('dog')),
        el('h3', {}, 'WHICH ONE IS IT?'),
        ...list,
        el('p.hint', {}, 'It costs nothing to change your mind. The dog will not hold it against you.'),
        next(d, 'kennel', () => this.plan('kennel'))
      )
    );
  }

  // ------------------------------------------------------------------ people and places

  /** Who and what there is to see. */
  private doors(p: LifterProfile, moving: boolean): HTMLElement {
    const { a } = this.d;
    const faces = a.portraits();
    const all = a.walk() ? ROOMS : PLACES;
    return el(
      'div.doorplates',
      {},
      ...all.map((id, n) => {
        const who = TRADERS[id as TraderId];
        const [label, sign] = who ? [who.name, ''] : SIGNS[id]!;
        const b = el(`button${id === this.at ? '.on' : ''}`, { 'data-place': id, ...(moving ? { 'data-in': '' } : {}), 'aria-label': label, click: () => {
          if (id === this.at) return;
          a.click();
          if (id === 'board') this.pin('tasks');
          this.to(id, n > all.indexOf(this.at) ? 1 : -1);
        } });
        b.innerHTML = `${who ? `<img alt="" src="${faces[id as TraderId]}">` : icon(sign)}<span>${label}</span>${(who && ready(p, id as TraderId)) || (id === 'board' && within(p)) ? '<u></u>' : ''}`;
        return b;
      })
    );
  }

  private trader(p: LifterProfile, id: TraderId): HTMLElement {
    const { a } = this.d;
    const t = TRADERS[id];
    const jobs = CONTRACTS.filter((c) => c.trader === id).map((c) => ({ c, s: getContractState(p, c.id) }));
    const open = jobs.filter((j) => !j.s.claimed);
    const rep = p.hideout.traderRep[id] ?? 0;
    const list = open.map(({ c, s }) => {
      const done = s.progress >= c.goal;
      const b = el(`button.job${done ? '.ready' : ''}`, { 'data-job': c.id, click: () => {
        if (!done) return a.click();
        claim(p, c);
        a.click('pay');
        a.changed();
        this.talk.say(id, 'paid', 0.35);
        this.d.toast(`${t.name} paid ${money(c.rewardCredits)} tokens`, 'good');
        this.d.draw();
      } });
      b.innerHTML = `<span>${esc(c.title)}<small>${esc(c.objective)}</small></span>${coins(c.rewardCredits)}<em>${done ? 'TAKE THE PAY' : `${s.progress} / ${c.goal}`}</em>`;
      b.append(progress(s.progress / c.goal));
      return b;
    });
    return el(
      'section.page.side.town',
      {},
      head(t.name),
      el(
        'div.scroll.stack',
        {},
        el('p.bio', {}, el('b', {}, t.role), t.bio),
        el('div.trust', {}, el('span', {}, 'TRUST'), progress(Math.min(1, rep / 50)), el('b', {}, `+${Math.round(Math.min(25, rep / 2))} %`)),
        wish(this.d, TOWNSFOLK[id] as Asker, () => this.ask(TOWNSFOLK[id] as Asker)),
        el('h3', {}, 'JOBS'),
        ...(list.length ? list : [el('p.hint', {}, 'No more jobs for now.')]),
        ...(id === 'dottore' ? [el('h3', {}, 'MEDICINE'), ...this.bench.list('sick'), next(this.d, 'med', () => this.plan('med'))] : []),
        id === 'shani' ? next(this.d, 'radio', () => this.plan('radio')) : null
      )
    );
  }

  private workbench(): HTMLElement {
    return el(
      'section.page.side.town.plans',
      {},
      head('WORKBENCH'),
      this.bench.tabs(),
      el('div.scroll.stack', {}, next(this.d, 'bench', () => this.plan('bench')), ...this.bench.list())
    );
  }

  private eat(): HTMLElement {
    return el('section.page.side.town.plans', {}, head('KITCHEN'), el('div.scroll.stack', {}, ...this.kitchen.list(), next(this.d, 'kitchen', () => this.plan('kitchen'))));
  }

  /** What people want, and what can be built. */
  private board(p: LifterProfile): HTMLElement {
    const tabs = choice<Side>(SIDES, () => this.side, (v) => {
      this.d.a.click();
      this.pin(v);
      this.d.step(v === 'build' ? 1 : -1);
    }, '.tabs');
    return el('section.page.side.town.plans', {}, head('BOARD'), tabs, el('div.scroll.stack', {}, ...(this.side === 'tasks' ? this.favors.list() : this.build(p))));
  }

  /** What can be built up in the whole house, and what the whole town builds together. */
  private build(p: LifterProfile): HTMLElement[] {
    const h = p.hideout;
    const line = button('', () => {
      this.d.a.click();
      this.to('line');
    }, '.extend', 'lift');
    line.querySelector('span')!.replaceChildren('THE NEW LINE', el('small', {}, `${h.caravanParts} of ${h.caravanGoal} parts in place`));
    line.insertAdjacentHTML('beforeend', icon('right'));
    return [el('p.hint', {}, 'Bring home what is asked for here, and this place grows.'), ...this.works.list(), line];
  }

  /** Turns the board to one of its sides, or to the plan of a part. */
  private pin(what: Part | Side): void {
    const side = what === 'tasks' || what === 'build';
    this.side = what === 'tasks' ? what : 'build';
    this.works.pick(side ? null : what);
    this.favors.pick(null);
  }

  /** Opens the note of somebody. */
  private ask(who: Asker): void {
    this.pin('tasks');
    this.favors.pick(who);
    this.to('board');
  }

  /** Opens the plan of a part. */
  public plan(part: Part): void {
    this.pin(part);
    this.to('board');
  }

  private line(p: LifterProfile): HTMLElement {
    const h = p.hideout;
    const part = takeFor(p, LINE.needs);
    const clamps = el('div.clamps');
    clamps.innerHTML = Array.from({ length: h.caravanGoal }, (_, i) => `<i class="${i < h.caravanParts ? 'on' : ''}"></i>`).join('');
    return el(
      'section.page.side.town.newline',
      {},
      head('THE NEW LINE'),
      el(
        'div.scroll.stack',
        {},
        el('p.bio', {}, `The old cable will not hold for ever. ${GAME.town} is hanging a second one, clamp by clamp. Every part you give brings it closer, and when it is done the town pays for a feast and for you.`),
        el('div.tally', {}, el('b', {}, `${h.caravanParts}`), el('span', {}, `OF ${h.caravanGoal} PARTS IN PLACE`)),
        clamps,
        buyRow(this.d, 'cable_clamp', 'Put in one part', part ? `Uses ${part[0].name} from your stash. ${LINE.xp} experience` : `Needs something from ${needName(LINE.needs[0][0])} in your stash`, LINE.partCredits, () => {
          const done = giveLinePart(p);
          if (done === null) return false;
          this.d.toast(done ? `The line is finished! ${money(LINE.reward)} tokens` : 'One more part in place', 'good');
          return true;
        }),
        el('p.hint', {}, h.expeditionsCompleted ? `Lines finished: ${h.expeditionsCompleted}` : `The finished line pays ${money(LINE.reward)} tokens.`)
      )
    );
  }
}
