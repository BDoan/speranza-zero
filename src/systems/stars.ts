import { MEALS } from '../config/meals';
import { RECIPES } from '../config/recipes';
import { WORKS } from '../config/works';
import { LifterProfile, LootItem } from '../types/game';
import { atHome, choose, fits, have, Needs, takeFor } from './needs';
import { errands } from './errands';
import { levelOf } from './works';

/** So many things can be starred at once. */
export const STARS = 4;

/** What a starred thing is called, costs and needs next. Null once there is nothing left to do about it. */
export function goal(p: LifterProfile, id: string): { name: string; tokens: number; needs: Needs } | null {
  const work = WORKS.find((w) => w.id === id);
  if (work) {
    const step = work.steps[levelOf(p, work.id) - work.from];
    return step ? { name: work.title, tokens: step.tokens, needs: step.needs } : null;
  }
  const r = RECIPES.find((x) => x.id === id) ?? MEALS.find((x) => x.id === id);
  return r ? { name: r.name, tokens: r.tokens, needs: r.needs } : null;
}

export const stars = (p: LifterProfile): string[] => (p.hideout.stars ??= []);

/** Stars something, or takes its star away. False when there are too many. */
export function star(p: LifterProfile, id: string): boolean {
  const list = stars(p);
  if (list.includes(id)) p.hideout.stars = list.filter((x) => x !== id);
  else if (list.length < STARS) list.push(id);
  else return false;
  return true;
}

/** Everything that the starred things need and that somebody asks for, added up. */
function wishes(p: LifterProfile): Needs {
  const sum = new Map<string, number>();
  const all = [...errands(p), ...stars(p).map((id) => goal(p, id))];
  for (const x of all) for (const [what, n] of x?.needs ?? []) sum.set(what, (sum.get(what) ?? 0) + n);
  return [...sum];
}

/** The things at home that are put by for something starred or for somebody. They are not sold with the rest. */
export const spared = (p: LifterProfile): Set<string> => new Set(choose(atHome(p), wishes(p)).items.map((i) => i.id));

/** Whether a thing down in the valley is still missing for something starred or for somebody. */
export const wanted = (p: LifterProfile, i: LootItem): boolean => wishes(p).some(([what, n]) => fits(what, i) && have(p, what) < n);

/** What a thing at home is put by for. */
export const spareFor = (p: LifterProfile, i: LootItem): string[] =>
  [...errands(p).map((e) => ({ name: e.title, needs: e.needs })), ...stars(p).map((id) => goal(p, id))].filter((g) => g?.needs.some(([what]) => fits(what, i))).map((g) => g!.name);

/** Something starred could be done right now, or somebody can get what they asked for. */
export const within = (p: LifterProfile): boolean => errands(p).some((e) => takeFor(p, e.needs)) || stars(p).some((id) => {
  const g = goal(p, id);
  return !!g && p.credits >= g.tokens && !!takeFor(p, g.needs);
});
