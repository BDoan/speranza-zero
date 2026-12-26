import { WORKS } from '../../config/works';
import { build, levelOf } from '../../systems/works';
import type { Part } from '../../world/base';
import { el } from '../dom';
import { icon } from '../icons';
import { button } from '../parts';
import type { Desk } from './desk';
import { Plan, Plans } from './plans';

/** Everything in the base that can be built up. */
export class Works {
  private plans: Plans;

  constructor(private d: Desk) {
    this.plans = new Plans(d);
  }

  /** What the camera should show: the part whose plan is open. */
  public get part(): Part | null {
    return WORKS.find((w) => w.id === this.plans.open)?.id ?? null;
  }

  public pick(part: Part | null): void {
    this.plans.open = part ?? '';
  }

  public list(): HTMLElement[] {
    const { d } = this;
    const p = d.a.profile();
    return WORKS.map((w) => {
      const at = levelOf(p, w.id) - w.from;
      const step = w.steps[at];
      const look = el('i');
      look.innerHTML = icon(w.icon);
      const plan: Plan = {
        id: w.id,
        look,
        name: w.title,
        line: step?.gives ?? '',
        quip: w.about,
        tokens: step?.tokens ?? 0,
        needs: step?.needs ?? [],
        verb: 'BUILD',
        steps: [at, w.steps.length],
        done: step ? null : 'Built as far as it goes',
        act: () => {
          if (!build(p, w.id)) return false;
          d.a.built(w.id);
          d.toast(step.done, 'good');
          return true;
        }
      };
      return this.plans.row(plan);
    });
  }
}

/** On the page of a part: what its next step would bring, and the way to its plan. */
export function next(d: Desk, part: Part, go: () => void): HTMLElement | null {
  const w = WORKS.find((x) => x.id === part)!;
  const step = w.steps[levelOf(d.a.profile(), part) - w.from];
  if (!step || !d.a.walk()) return null;
  const b = button('', () => {
    d.a.click();
    go();
  }, '.extend', 'tool');
  b.querySelector('span')!.replaceChildren('BUILD IT UP', el('small', {}, step.gives));
  b.insertAdjacentHTML('beforeend', icon('right'));
  return b;
}
