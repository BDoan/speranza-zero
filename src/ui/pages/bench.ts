import { Recipe, RECIPES, Shelf } from '../../config/recipes';
import { levelFor, make, useless } from '../../systems/making';
import { takeFor } from '../../systems/needs';
import { freeKit, gear, GearKind, owned } from '../../systems/armory';
import { WeaponPlatformId } from '../../types/game';
import { el } from '../dom';
import { find } from '../finds';
import { icon, lootIcon } from '../icons';
import { choice } from '../parts';
import { Desk, gearPicture, gunPicture } from './desk';
import { Plans } from './plans';

const SHELVES: { id: Shelf; label: string }[] = [
  { id: 'guns', label: 'GUNS' },
  { id: 'parts', label: 'PARTS' },
  { id: 'wear', label: 'WEAR' },
  { id: 'rounds', label: 'ROUNDS' }
];
/** These have a shape of their own; the others show their sign. */
const PICTURED: GearKind[] = ['optic', 'muzzle', 'barrel', 'mag', 'ammo', 'helmet', 'armor', 'pack', 'gadget', 'melee'];

/** What can be made: at the workbench, and in the sick bay. */
export class Bench {
  private shelf: Shelf = 'guns';
  private plans: Plans;

  constructor(private d: Desk) {
    this.plans = new Plans(d);
  }

  public tabs(): HTMLElement {
    return choice<Shelf>(SHELVES, () => this.shelf, (v) => {
      this.shelf = v;
      this.plans.open = '';
      this.d.a.click();
      this.d.step(1);
    }, '.tabs');
  }

  public list(shelf = this.shelf): HTMLElement[] {
    const { d } = this;
    const p = d.a.profile();
    // What could be made right now comes first, what needs better tools last.
    const rank = (r: Recipe): number => (levelFor(p, r) < r.level ? 2 + r.level : takeFor(p, r.needs) ? 0 : 1);
    return RECIPES.filter((r) => r.shelf === shelf)
      .sort((a, b) => rank(a) - rank(b) || a.tokens - b.tokens)
      .map((r) => {
        const n = gear(r.id) ? owned(p, r.id) : 0;
        return this.plans.row({
          ...r,
          look: this.look(r),
          line: n ? `${r.line} ${n} at home.` : r.line,
          verb: 'MAKE',
          lock: levelFor(p, r) < r.level ? `LEVEL ${r.level}` : null,
          done: useless(p, r) ? 'Your pouch is full of them.' : null,
          act: () => {
            const text = make(p, r);
            if (!text) return false;
            d.a.click(shelf === 'sick' ? 'heal' : 'nail');
            d.toast(text, 'good');
            return true;
          }
        });
      });
  }

  private look(r: Recipe): HTMLElement {
    const { a } = this.d;
    const [kind, id] = r.id.split(':') as [GearKind, string];
    const { weapon } = freeKit();
    if (kind === 'gun') return gunPicture(a, { ...weapon, platform: id as WeaponPlatformId }, false);
    const i = el('i');
    if (PICTURED.includes(kind)) i.append(gearPicture(a, r.id, a.profile().loadout.weapon.platform));
    else i.innerHTML = r.shelf === 'sick' ? find(id ?? 'medkit') : icon(lootIcon(`gear:${r.id}`));
    return i;
  }
}
