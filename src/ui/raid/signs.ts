import type { Sign } from '../../combat/kit';
import { gear } from '../../systems/armory';
import { el, Live } from '../dom';
import { icon, IconName } from '../icons';
import { replay } from '../motion';

const ICON: Record<string, IconName> = { 'helmet:borrowed': 'mask', 'helmet:canary': 'bird', 'armor:blast': 'blast', 'barrel:trombone': 'trombone', 'mag:jack': 'jack' };

/** Worn gear that does something of its own. Cream: it would work right now. Dark: its ring fills while it comes back. */
export class Signs {
  public readonly root = el('div.signs');
  private worn = '';
  private shown: { box: Live; ring: Live; on: boolean }[] = [];

  public update(signs: Sign[]): void {
    const worn = signs.map((s) => s.key).join();
    if (worn !== this.worn) {
      this.worn = worn;
      this.shown = signs.map((s) => this.make(s));
      this.root.replaceChildren(...this.shown.map((x) => x.box.e));
      this.root.parentElement?.style.setProperty('--signs', String(signs.length));
    }
    signs.forEach((s, i) => {
      const x = this.shown[i];
      x.ring.style('stroke-dasharray', `${(Math.max(0, Math.min(1, s.v)) * 100).toFixed(0)} 100`);
      if (s.on === x.on) return;
      x.on = s.on;
      x.box.cls('on', s.on);
      x.box.e.classList.remove('back', 'used');
      replay(x.box.e, s.on ? 'back' : 'used');
    });
  }

  private make(s: Sign): { box: Live; ring: Live; on: boolean } {
    const e = el(`span${s.on ? '.on' : ''}`, { role: 'img', 'aria-label': gear(s.key)?.name ?? '' });
    e.innerHTML = `<svg class="ring" viewBox="0 0 64 64"><circle cx="32" cy="32" r="29"/><circle class="v" cx="32" cy="32" r="29" pathLength="100"/></svg>${icon(ICON[s.key] ?? 'star')}`;
    const box = new Live(e);
    return { box, ring: new Live(e.querySelector('.v') as unknown as HTMLElement), on: s.on };
  }
}
