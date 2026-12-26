import { MEALS } from '../../config/meals';
import { cook, levelOf, mealOf } from '../../systems/works';
import { el, esc } from '../dom';
import { find } from '../finds';
import type { Desk } from './desk';
import { Plans } from './plans';

/** What is on the menu. */
export class Kitchen {
  private plans: Plans;

  constructor(private d: Desk) {
    this.plans = new Plans(d);
  }

  public list(): (HTMLElement | null)[] {
    const { d } = this;
    const p = d.a.profile();
    const level = levelOf(p, 'kitchen');
    const eaten = mealOf(p);
    const dishes = MEALS.filter((m) => m !== eaten).map((m) => {
      const look = el('i');
      look.innerHTML = find(m.needs[0][0]);
      return this.plans.row({
        ...m,
        look,
        verb: 'EAT',
        lock: level < m.level ? `KITCHEN ${m.level}` : eaten ? 'NEXT TIME' : null,
        act: () => {
          if (!cook(p, m)) return false;
          d.a.click('munch');
          this.plans.open = '';
          return true;
        }
      });
    });
    return [eaten ? dinner(eaten) : null, el('p.hint', {}, eaten ? 'You are full, dear. The next dish comes after the next raid.' : 'One dish before every raid. It lasts until you are home again.'), ...dishes];
  }
}

/** What the lifter has eaten for the next raid. */
export function dinner(m: (typeof MEALS)[number]): HTMLElement {
  const box = el('div.dinner');
  box.innerHTML = `<i>${find(m.needs[0][0])}</i><span>${esc(m.name)}<small>${esc(m.line)} For the next raid.</small></span>`;
  return box;
}
