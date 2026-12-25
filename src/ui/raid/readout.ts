import type { Act } from '../../controls/keys';
import { HudState } from '../../engine/hud';
import { capFor } from '../caps';
import { el, Live, money } from '../dom';
import { icon } from '../icons';
import { replay } from '../motion';
import { ui } from '../scale';
import { MED_ICON } from './pads';

/** What a player who has not been down yet has to know, in the order it is needed. */
const LESSON: [Act[], string][] = [
  [['ahead', 'left', 'back', 'right'], 'Walk'],
  [['sprint'], 'Sprint'],
  [['roll'], 'Roll, climb over things'],
  [['crouch'], 'Crouch: they hear you less'],
  [['aim'], 'Aim'],
  [['fire'], 'Fire'],
  [['reload'], 'Reload'],
  [['use'], 'Open a case, call a lift'],
  [['heal'], 'Medicine'],
  [['bag'], 'Your bag'],
  [['talk'], 'Wave: some lifters wave back'],
  [['menu'], 'Pause, settings']
];

/**
 * What stands on the raid screen instead of buttons when the player has a keyboard and a mouse, or a gamepad: the gun
 * and what is left in it, medicine and the bag with their keys, and beside a thing the key that opens it.
 */
export class Readout {
  public readonly root = el('div.readout');
  private gun = el('img', { alt: '', hidden: true }) as HTMLImageElement;
  private arms = new Live(el('div.arms'));
  private n = new Live(el('b'));
  private rest = new Live(el('small'));
  private left = new Live(el('i'));
  private reload = new Live(el('span.slot.load'));
  private heal = new Live(el('span.slot.heal'));
  private bag = new Live(el('span.slot.pack'));
  private use = new Live(el('div.do'));
  private wave = new Live(el('div.do.wave'));
  private lesson = el('div.lesson', { hidden: true });

  constructor() {
    this.arms.e.append(this.gun, el('div.count', {}, this.n.e, this.rest.e), el('div.bar', {}, this.left.e), el('div.slots', {}, this.reload.e, this.heal.e, this.bag.e));
    this.root.append(this.arms.e, this.use.e, this.wave.e, this.lesson);
  }

  public arm(url: string): void {
    this.gun.src = url;
    this.gun.hidden = !url;
  }

  /** Something went into the bag. */
  public packed(): void {
    replay(this.bag.e, 'took');
  }

  /** The keys at a glance, for the ride down. */
  public teach(on: boolean): void {
    this.lesson.hidden = !on;
    if (on) this.lesson.innerHTML = LESSON.map(([acts, text]) => [acts.map(capFor).join(''), text]).map(([keys, text]) => (keys ? `<div><span>${keys}</span>${text}</div>` : '')).join('');
  }

  public update(h: HudState): void {
    const busy = h.reload > 0;
    const low = !busy && h.mag <= h.magCap * 0.25;
    this.n.text(String(h.mag));
    this.rest.text(String(h.reserve));
    this.left.style('transform', `scaleX(${(busy ? h.reload : h.magCap ? h.mag / h.magCap : 0).toFixed(3)})`);
    this.arms.cls('low', low);
    this.arms.cls('busy', busy);
    this.reload.html(capFor('reload') + (busy ? 'RELOADING' : 'RELOAD'));
    this.reload.cls('on', busy || (low && h.reserve > 0));
    this.heal.cls('on', !!h.med);
    this.heal.cls('urgent', !!h.med?.urgent);
    if (h.med) this.heal.html(`${capFor('heal')}${icon(MED_ICON[h.med.id])}<b>${h.med.n}</b>`);
    this.bag.html(`${capFor('bag')}${icon('pack')}<b>${money(h.bag.worth)}</b>`);
    this.bag.cls('full', h.bag.n >= h.bag.cap);
    const p = h.prompt;
    this.use.cls('show', !!p && !h.task);
    if (p) {
      this.use.html(capFor('use') + p.label);
      const at = p.screen ?? { x: 0.5, y: 0.6 };
      this.use.style('translate', `${(at.x * ui.w).toFixed(1)}px ${(at.y * ui.h + 24).toFixed(1)}px`);
    }
    this.wave.cls('show', h.talk || h.climb);
    if (h.talk || h.climb) this.wave.html(`${h.climb ? `<span>${capFor('roll')}CLIMB</span>` : ''}${h.talk ? `<span>${capFor('talk')}WAVE</span>` : ''}`);
    this.lesson.classList.toggle('gone', h.phase !== 'down');
  }
}
