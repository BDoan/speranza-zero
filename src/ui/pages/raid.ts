import { GAME } from '../../config/names';
import { LobbyView } from '../../engine/lobby';
import { computeWeaponStats } from '../../combat/ballistics';
import { fillPrice, freeKit, gear, gunsOf, insurePrice, kitWorth, MED_FULL, rebuy, rebuyPrice, worn } from '../../systems/armory';
import { floorOf, mealOf, refill, refillPrice } from '../../systems/works';
import { levelOf, levelShare } from '../../systems/saveGame';
import { titleOf } from '../../systems/scrapbook';
import { RaidMode, WeatherCondition } from '../../types/game';
import { menuKey } from '../caps';
import { el, esc, money } from '../dom';
import { icon } from '../icons';
import { choice, progress, toggle } from '../parts';
import { ui } from '../scale';
import clear from '../pictures/dam-clear.webp';
import frost from '../pictures/dam-frost.webp';
import storm from '../pictures/dam-storm.webp';
import { buyRow, Desk, gunPicture, head, Page, poor } from './desk';
import { dinner } from './kitchen';

const NOTE: Record<WeatherCondition, string> = {
  clear: 'Clear sight and far shots.',
  cold_snap: 'More loot. You freeze outside: warm up under roofs and at fires.',
  hurricane: 'The most loot. They see and hear less, and so do you.'
};

const PICTURE: Record<WeatherCondition, string> = { clear, cold_snap: frost, hurricane: storm };

/** Where to, in what, and down. */
export class RaidPage implements Page {
  public weather: WeatherCondition = 'clear';
  public mode: RaidMode = 'pvpve';

  constructor(private d: Desk) {}

  public enter(): void {
    this.d.a.weather(this.weather);
  }

  public view(): LobbyView {
    return 'person';
  }

  public draw(): HTMLElement {
    const { a } = this.d;
    const p = a.profile();
    const own = p.hideout.kit === 'own';
    const cost = insurePrice(p.loadout);
    const fill = fillPrice(p.loadout.meds);
    const again = rebuyPrice(p);
    const meal = mealOf(p);
    const floor = floorOf(p).length;
    const have = Object.values(p.loadout.meds).reduce((x, y) => x + y, 0);
    const full = Object.values(MED_FULL).reduce((x, y) => x + y, 0);
    return el(
      'section.page.side.ready',
      {},
      head(GAME.map.toUpperCase()),
      el(
        'div.scroll.stack',
        {},
        this.map(),
        meal ? dinner(meal) : null,
        floor ? el('p.news', {}, `${floor > 1 ? `${floor} things lie` : 'One thing lies'} on the floor of your stash. If you go down now, Henk sweeps up and sells it for half.`) : null,
        el('div.kits', {}, this.card('free', own), this.card('own', own)),
        el('div.half', {}, own && cost > 0 ? this.insure(cost) : null, this.peace()),
        own && fill > 0 ? buyRow(this.d, 'medkit', 'Fill up medicine', `${have} of ${full} pieces`, refillPrice(p), () => refill(p)) : null,
        again > 0 && again <= p.credits
          ? buyRow(this.d, 'gun', 'Buy the last kit again', 'The one you lost', again, () => {
              const ok = rebuy(p);
              if (ok) p.hideout.kit = 'own';
              return ok;
            })
          : null
      ),
      this.down(),
      p.raidsCompleted || ui.device === 'touch' ? this.me() : this.first()
    );
  }

  private insure(cost: number): HTMLElement {
    const { a } = this.d;
    const p = a.profile();
    return toggle(`Insure: ${money(cost)}`, () => !!p.loadout.insured, (v) => {
      if (v && p.credits < cost) return poor(this.d, cost);
      p.loadout.insured = v;
      a.click(v ? 'equip' : 'back');
      a.changed();
    }, 'Back if you die');
  }

  private peace(): HTMLElement {
    return toggle('Peaceful lifters', () => this.mode === 'ceasefire', (v) => {
      this.mode = v ? 'ceasefire' : 'pvpve';
      this.d.a.click();
    }, 'Machines only');
  }

  /** The map, in the weather that is chosen. */
  private map(): HTMLElement {
    const { a } = this.d;
    const note = el('p.hint', {}, NOTE[this.weather]);
    const { minutes, lifts } = a.trip();
    const box = el('div.map', { 'data-weather': this.weather });
    for (const [w, url] of Object.entries(PICTURE)) box.append(el('i', { 'data-w': w, style: `background-image:url(${url})` }));
    box.append(
      el('span.fact', {}, `${minutes} MINUTES · ${lifts} WAYS HOME`),
      el('b.name', {}, GAME.map.toUpperCase()),
      choice<WeatherCondition>(
        [
          { id: 'clear', label: 'CLEAR', icon: 'sun' },
          { id: 'cold_snap', label: 'FROST', icon: 'frost' },
          { id: 'hurricane', label: 'STORM', icon: 'storm' }
        ],
        () => this.weather,
        (v) => {
          this.weather = v;
          box.dataset.weather = v;
          note.textContent = NOTE[v];
          a.click();
          a.weather(v);
        }
      )
    );
    return el('div.where', {}, box, note);
  }

  private card(id: 'free' | 'own', own: boolean): HTMLElement {
    const { a } = this.d;
    const p = a.profile();
    const l = id === 'free' ? freeKit() : p.loadout;
    const w = worn(l);
    const more = gunsOf(l).slice(1).map((g) => esc(computeWeaponStats(g).name)).join(', ');
    const worth = id === 'free' ? 0 : kitWorth(l);
    const b = el(`button.kit${(id === 'own') === own ? '.on' : ''}`, { 'data-kit': id, click: () => {
      p.hideout.kit = id;
      a.click('equip');
      a.changed();
      this.d.draw();
    } });
    b.innerHTML = `<b>${id === 'free' ? 'FREE KIT' : 'MY GEAR'}</b><span>${esc(gear(w.gun)!.name)}<br>+ ${more}</span><em class="${worth ? 'warn' : 'good'}">${worth ? `${money(worth)} at stake` : 'Nothing to lose'}</em>`;
    b.querySelector('b')!.after(gunPicture(a, l.weapon, true));
    return b;
  }

  private down(): HTMLElement {
    const b = el('button.btn.go.big.enter.down', { 'data-in': '', click: () => this.d.a.deploy(this.weather, this.mode) });
    b.innerHTML = `${icon('lift')}<span>GO DOWN</span>${menuKey('Enter')}<i class="fall">${icon('down')}${icon('down')}</i>`;
    return b;
  }

  /** What this is about, for somebody who has never come home. On the phone the figure needs that place. */
  private first(): HTMLElement {
    const box = el('div.first', { 'data-in': '' });
    const steps = ['Open cases and take what is worth something.', 'Call a lift. Everybody will hear it, so hold out.', 'Get in. What you carry home is yours. If you die, it is gone.'];
    box.innerHTML = `<h3>YOUR FIRST RAID</h3><ol>${steps.map((s) => `<li>${s}</li>`).join('')}</ol><p>The free kit costs nothing, so there is nothing to lose but the lift.</p>`;
    return box;
  }

  /** Who stands there: the level, under the figure. */
  private me(): HTMLElement {
    const p = this.d.a.profile();
    const box = el('div.me', { 'data-in': '' });
    box.innerHTML = `<b>${levelOf(p.xp)}</b><span>${esc(titleOf(p) ?? 'LIFTER')}<small>${p.raidsCompleted} ${p.raidsCompleted === 1 ? 'raid' : 'raids'} survived</small></span>`;
    box.append(progress(levelShare(p.xp)));
    return box;
  }
}
