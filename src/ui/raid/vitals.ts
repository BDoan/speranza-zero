import { HudState } from '../../engine/hud';
import { el, Live } from '../dom';
import { icon } from '../icons';
import { replay } from '../motion';
import { Signs } from './signs';

/** Shield in cells, health below it, breath as a thin line, and what is wrong with the player as small signs. */
export class Vitals {
  public readonly root = el('div.vitals');
  private hp = new Live(el('i.v'));
  private lag = new Live(el('i.lag'));
  private n = new Live(el('b'));
  private air = new Live(el('i'));
  private airBox = new Live(el('div.air'));
  private chips = new Live(el('div.chips'));
  private cells = el('div.cells');
  private signs = new Signs();
  private cell: Live[] = [];
  private lagHp = 1;
  private lastHp = 1;
  private full = 0;

  constructor() {
    this.airBox.e.append(this.air.e);
    this.root.append(this.chips.e, this.n.e, el('div.bars', {}, this.cells, el('div.life', {}, this.lag.e, this.hp.e), this.airBox.e), this.signs.root);
  }

  public reset(): void {
    this.lagHp = this.lastHp = 1;
    this.full = 0;
    this.cell = [];
  }

  public update(h: HudState, dt: number): void {
    const hp = Math.max(0, h.hp);
    // What was lost just now stays red for a moment.
    if (hp > this.lagHp) this.lagHp = hp;
    else this.lagHp += (hp - this.lagHp) * (1 - Math.exp(-2.6 * dt));
    if (hp < this.lastHp - 0.004) replay(this.root, 'hurt');
    this.lastHp = hp;
    this.hp.style('transform', `scaleX(${hp.toFixed(3)})`);
    this.lag.style('transform', `scaleX(${this.lagHp.toFixed(3)})`);
    this.n.text(String(Math.ceil(hp * 100)));
    this.root.classList.toggle('low', hp < 0.35);
    this.air.style('transform', `scaleX(${Math.max(0, h.stamina).toFixed(2)})`);
    this.airBox.cls('spent', h.stamina < 0.995);
    this.airBox.cls('out', h.stamina < 0.2);
    this.shield(h);
    this.signs.update(h.signs);
    this.chips.html(
      (h.bleed > 0 ? `<span class="bad">${icon('drop')}${h.bleed > 1 ? 'BLEEDING BADLY' : 'BLEEDING'}</span>` : '') +
        (h.leg ? `<span class="warn">${icon('bone')}LEG</span>` : '') +
        (h.shield <= 0 ? `<span class="ice">${icon('shield')}NO SHIELD</span>` : '') +
        (h.frost > 35 ? `<span class="${h.frost > 78 ? 'bad' : 'ice'}">${icon('frost')}${h.frost > 78 ? 'FREEZING' : 'COLD'}</span>` : '') +
        (h.hidden ? `<span class="good">${icon('hidden')}HIDDEN</span>` : '')
    );
  }

  private shield(h: HudState): void {
    if (this.cell.length !== h.cells) {
      this.cell = Array.from({ length: h.cells }, () => new Live(el('i')));
      this.cells.replaceChildren(...this.cell.map((c) => el('span', {}, c.e)));
      this.full = Math.ceil(h.shield * h.cells - 0.001);
    }
    const have = Math.max(0, h.shield) * h.cells;
    this.cell.forEach((c, i) => c.style('transform', `scaleX(${Math.max(0, Math.min(1, have - i)).toFixed(3)})`));
    // A cell that has just gone out bursts.
    const full = Math.ceil(have - 0.001);
    for (let i = full; i < this.full; i++) replay(this.cell[i].e.parentElement!, 'burst');
    this.full = full;
    this.cells.classList.toggle('none', have <= 0);
  }
}
