import { FIRST_DOG } from '../../config/dogs';
import { Asker, Errand } from '../../config/errands';
import { TOWNSFOLK } from '../../config/lines';
import type { LobbyView } from '../../engine/lobby';
import { errands, give, pays, ready, refuse, ROUND } from '../../systems/errands';
import type { LifterProfile, TraderId } from '../../types/game';
import { el, esc, money } from '../dom';
import { showGear } from '../finds';
import { icon } from '../icons';
import { button } from '../parts';
import { coins, type Desk } from './desk';
import { Plans } from './plans';

/** Where the camera finds whoever asks. Arvid is always on his way somewhere. */
const SIGHTS: Record<Asker, LobbyView> = {
  Odile: 'shani',
  Bram: 'vittore',
  'Dr. Seva': 'dottore',
  Grandma: 'grandma',
  Lupe: 'lupe',
  Henk: 'henk',
  Kit: 'kit',
  Arvid: 'plans',
  dog: 'dog'
};

const traderOf = (who: Asker): TraderId | undefined => (Object.keys(TOWNSFOLK) as TraderId[]).find((id) => TOWNSFOLK[id] === who);

/** What the player calls whoever asks. */
export const callOf = (p: LifterProfile, who: Asker): string => (who === 'dog' ? (p.hideout.dog?.name ?? FIRST_DOG.name) : who);

/** A small picture of whoever asks. */
export function faceOf(d: Desk, who: Asker): HTMLElement {
  if (who !== 'dog') return el('img.who', { alt: '', src: d.a.portraits()[traderOf(who) ?? who] });
  const i = el('i');
  i.innerHTML = icon('dog');
  return i;
}

/** What people in the base want from the valley, and what they give for it. */
export class Favors {
  private plans: Plans;

  constructor(private d: Desk) {
    this.plans = new Plans(d);
  }

  private get open(): Errand | undefined {
    return errands(this.d.a.profile()).find((e) => e.id === this.plans.open);
  }

  /** What the camera should show: whoever has the open note on the board. */
  public get sight(): LobbyView {
    const e = this.open;
    return e ? SIGHTS[e.who] : 'plans';
  }

  /** Opens the note of somebody. */
  public pick(who: Asker | null): void {
    this.plans.open = errands(this.d.a.profile()).find((e) => e.who === who)?.id ?? '';
  }

  public list(): HTMLElement[] {
    const { d } = this;
    const p = d.a.profile();
    const open = errands(p);
    return [
      this.round(p),
      ...open.map((e) => this.note(p, e)),
      open.length ? el('p.hint', {}, 'After every raid somebody else thinks of something.') : el('p.hint', {}, 'Nobody wants anything. It will not last. Come back after your next raid.')
    ];
  }

  private note(p: LifterProfile, e: Errand): HTMLElement {
    const { d } = this;
    const { tokens, xp, gift } = pays(e);
    const name = callOf(p, e.who);
    const also = gift ? `${gift.name}${(e.n ?? 1) > 1 ? ` × ${e.n}` : ''}` : '';
    const long = [this.gets(`${money(tokens)} tokens and ${xp} experience`, icon('token'))];
    if (gift) {
      const row = this.gets(also, '', gift.line);
      showGear(row.querySelector('i')!, gift.key);
      long.push(row);
    }
    return this.plans.row({
      id: e.id,
      look: faceOf(d, e.who),
      name: e.title,
      line: name,
      quip: e.note,
      tokens: 0,
      needs: e.needs,
      verb: 'GIVE',
      pays: { short: `<em class="pay">${coins(tokens)}${gift ? icon('plus') : ''}</em>`, long },
      aside: {
        label: 'NOT NOW',
        act: () => {
          refuse(p, e.id);
          d.a.click('back');
          d.a.changed();
          d.draw();
        }
      },
      act: () => {
        const done = give(p, e);
        if (!done) return false;
        this.plans.open = '';
        d.a.click(done.present ? 'rare' : 'pay');
        d.toast(`${name}: ${e.who === 'dog' ? e.thanks : `"${e.thanks}"`}`, 'good');
        if (done.present) d.toast(`A present from everybody: ${done.present.name}`, 'good');
        return true;
      }
    });
  }

  private gets(what: string, sign: string, line = ''): HTMLElement {
    const row = el('div');
    row.innerHTML = `<i>${sign}</i><span>${esc(what)}${line ? `<small>${esc(line)}</small>` : ''}</span>`;
    return row;
  }

  /** How long until everybody puts something together. */
  private round(p: LifterProfile): HTMLElement {
    const n = (p.hideout.favors ?? 0) % ROUND;
    const box = el('div.round');
    box.innerHTML = `<span>A present from everybody ${ROUND - n > 1 ? `in ${ROUND - n} favors` : 'after the next favor'}</span><s>${Array.from({ length: ROUND }, (_, i) => `<u${i < n ? ' class="full"' : ''}></u>`).join('')}</s>`;
    return box;
  }
}

/** On the page of somebody: what they want, and the way to their note on the board. */
export function wish(d: Desk, who: Asker, go: () => void): HTMLElement | null {
  const p = d.a.profile();
  const e = errands(p).find((x) => x.who === who);
  if (!e || !d.a.walk()) return null;
  const b = button('', () => {
    d.a.click();
    go();
  }, '.extend', 'handshake');
  b.querySelector('span')!.replaceChildren(e.title, el('small', {}, ready(p, e) ? 'You have what they want' : 'Wants something from the valley'));
  b.insertAdjacentHTML('beforeend', icon('right'));
  return b;
}
