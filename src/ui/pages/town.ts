import { GAME } from '../../config/names';
import { LobbyView } from '../../engine/lobby';
import { gearOf } from '../../systems/armory';
import { CATEGORY_NAME, claim, CONTRACTS, CRAFT_RECIPES, getContractState, giveLinePart, incrementContractMetric, LINE, stationPrice, STATION_TOP, takeFor, TRADERS } from '../../systems/hideoutData';
import { normalizeGridItems, STASH_COLS, STASH_ROWS } from '../../systems/stashGrid';
import { createDefaultProfile, LifterProfile, TraderId, WeaponPlatformId } from '../../types/game';
import { el, esc, money } from '../dom';
import { icon } from '../icons';
import { progress } from '../parts';
import { buyRow, coins, Desk, gunPicture, head, Page } from './desk';
import { Talk } from './talk';

type Place = TraderId | 'bench' | 'line';

const PLACES: Place[] = ['shani', 'vittore', 'dottore', 'bench', 'line'];

/** Jobs whose pay waits, by who gave them. */
export function ready(p: LifterProfile, who?: TraderId): number {
  return CONTRACTS.filter((c) => {
    const s = getContractState(p, c.id);
    return (!who || c.trader === who) && !s.claimed && s.progress >= c.goal;
  }).length;
}

/** The people under the station roof, the workbench and the new line. */
export class TownPage implements Page {
  private at: Place = 'shani';
  /** The door plates come in with the page, not again with every person. */
  private fresh = true;
  private talk: Talk;

  constructor(private d: Desk) {
    this.talk = new Talk(d);
  }

  public view(): LobbyView {
    return this.at;
  }

  public enter(): void {
    this.fresh = true;
    // Whoever has money for the player is seen first.
    const p = this.d.a.profile();
    this.at = PLACES.find((x) => x in TRADERS && ready(p, x as TraderId)) ?? this.at;
    this.meet();
  }

  /** Whoever the player comes to has something to say. */
  private meet(): void {
    if (this.at === 'bench' || this.at === 'line') this.talk.hush();
    else this.talk.greet(this.at);
  }

  public draw(): HTMLElement {
    const p = this.d.a.profile();
    const body = this.at === 'bench' ? this.bench(p) : this.at === 'line' ? this.line(p) : this.trader(p, this.at);
    if (this.at !== 'bench' && this.at !== 'line') body.append(this.talk.stage(this.at));
    body.append(this.doors(p, this.fresh));
    this.fresh = false;
    return body;
  }

  /** Who and what there is to see. */
  private doors(p: LifterProfile, moving: boolean): HTMLElement {
    const { a } = this.d;
    const faces = a.portraits();
    return el(
      'div.doorplates',
      {},
      ...PLACES.map((id, n) => {
        const who = TRADERS[id as TraderId];
        const label = who ? who.name : id === 'bench' ? 'WORKBENCH' : 'NEW LINE';
        const b = el(`button${id === this.at ? '.on' : ''}`, { 'data-place': id, ...(moving ? { 'data-in': '' } : {}), 'aria-label': label, click: () => {
          if (id === this.at) return;
          a.click();
          const dir = n > PLACES.indexOf(this.at) ? 1 : -1;
          this.at = id;
          this.d.step(dir);
          this.meet();
        } });
        b.innerHTML = `${who ? `<img alt="" src="${faces[id as TraderId]}">` : icon(id === 'bench' ? 'bench' : 'lift')}<span>${label}</span>${who && ready(p, id as TraderId) ? '<u></u>' : ''}`;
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
        el('h3', {}, 'JOBS'),
        ...(list.length ? list : [el('p.hint', {}, 'No more jobs for now.')])
      )
    );
  }

  private bench(p: LifterProfile): HTMLElement {
    const list: HTMLElement[] = [];
    for (const st of ['workbench', 'medstation'] as const) {
      const lvl = st === 'workbench' ? p.hideout.workbenchLevel : p.hideout.medStationLevel;
      list.push(el('h3', {}, `${st === 'workbench' ? 'GUNS AND VESTS' : 'SICK BAY'} · LEVEL ${lvl}`));
      for (const r of CRAFT_RECIPES.filter((x) => x.station === st)) {
        const items = r.needs ? takeFor(p, r.needs.category, r.needs.n) : [];
        const locked = lvl < r.minLevel;
        const gun = gearOf('gun').find((g) => r.id === `craft_${g.id}`);
        const look = gun ? gunPicture(this.d.a, { ...createDefaultProfile().loadout.weapon, platform: gun.id as WeaponPlatformId }, false) : r.icon;
        const b = buyRow(this.d, look, r.title, r.subtitle, r.costCredits, () => {
          if (locked || !items) return false;
          p.credits -= r.costCredits;
          p.stash = p.stash.filter((i) => !items.includes(i));
          const text = r.make(p);
          p.stash = normalizeGridItems(p.stash, STASH_COLS, STASH_ROWS);
          p.hideout.craftsCompleted++;
          incrementContractMetric(p, 'crafts', 1);
          this.d.toast(text, 'good');
          return true;
        });
        if (locked || !items) b.classList.add('locked');
        // What goes into it: how many are in the stash, of how many.
        const need = r.needs;
        const have = need ? p.stash.filter((i) => i.category === need.category || i.templateId === need.category).length : 0;
        const line = el(`em.need${locked || !items ? '.lacks' : ''}`);
        line.innerHTML = locked ? `${icon('lock')}Level ${r.minLevel}` : need ? `${icon(items ? 'check' : 'stash')}${Math.min(have, need.n)} / ${need.n} ${esc(CATEGORY_NAME[need.category])}` : '';
        if (line.innerHTML) b.children[1].append(line);
        list.push(b);
      }
      if (lvl < STATION_TOP) {
        list.push(
          buyRow(this.d, 'tool', `Raise to level ${lvl + 1}`, st === 'workbench' ? 'More things to make' : 'More medicine to make', stationPrice(lvl), () => {
            p.credits -= stationPrice(lvl);
            if (st === 'workbench') p.hideout.workbenchLevel++;
            else p.hideout.medStationLevel++;
            return true;
          })
        );
      }
    }
    return el('section.page.side.town', {}, head('WORKBENCH'), el('div.scroll.stack', {}, ...list));
  }

  private line(p: LifterProfile): HTMLElement {
    const h = p.hideout;
    const part = takeFor(p, LINE.needs, 1);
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
        buyRow(this.d, 'cable_clamp', 'Put in one part', part ? `Uses ${part[0].name} from your stash. ${LINE.xp} experience` : `Needs something from ${CATEGORY_NAME[LINE.needs]} in your stash`, LINE.partCredits, () => {
          if (!part) return false;
          p.credits -= LINE.partCredits;
          p.stash = p.stash.filter((i) => i !== part[0]);
          const done = giveLinePart(p);
          this.d.toast(done ? `The line is finished! ${money(LINE.reward)} tokens` : 'One more part in place', 'good');
          return true;
        }),
        el('p.hint', {}, h.expeditionsCompleted ? `Lines finished: ${h.expeditionsCompleted}` : `The finished line pays ${money(LINE.reward)} tokens.`)
      )
    );
  }
}
