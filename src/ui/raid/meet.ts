import { HudState, Meeting } from '../../engine/hud';
import { el, Live } from '../dom';
import { icon } from '../icons';
import './meet.css';

/**
 * The card of somebody new. The face is not in here: the card only has a window, and the game draws the living face into
 * the picture behind it (`src/engine/portrait.ts`).
 */
export class MeetCard {
  public readonly root = el('div.meet');
  private face = el('i.face');
  private note = new Live(el('small'));
  private name = new Live(el('b'));
  private tag = new Live(el('span'));
  private gun = new Live(el('em'));
  private now: Meeting | null = null;
  private leaving = 0;

  /** `raid`: the whole raid screen, which moves the news down while there is a card. */
  constructor(private raid: HTMLElement) {
    const gun = el('p');
    gun.innerHTML = icon('gun');
    gun.append(this.gun.e);
    this.root.append(this.face, el('div', {}, this.note.e, this.name.e, this.tag.e), gun);
  }

  /** The screen has another shape: the window is somewhere else now. */
  public fit(): void {
    if (this.now) this.now.room = null;
  }

  public update(h: HudState): void {
    const m = h.phase === 'raid' ? h.meeting : null;
    if (m !== this.now) this.turn(m);
    if (!m) return;
    if (m.long - m.age < 0.2 && !this.leaving) {
      this.leaving = 1;
      this.root.classList.add('out');
    }
    // Behind an open bag there is no card, and so no face either.
    const shut = this.raid.classList.contains('busy') || this.raid.classList.contains('held');
    if (shut) m.room = null;
    else m.room ??= this.measure();
  }

  private turn(m: Meeting | null): void {
    if (this.now) this.now.room = null;
    this.now = m;
    this.leaving = 0;
    this.root.className = 'meet';
    this.raid.classList.toggle('meets', !!m);
    if (!m) return;
    this.note.text(m.note);
    this.name.text(m.name);
    this.name.cls('long', m.name.length > 9);
    this.tag.text(m.tag);
    this.gun.text(m.gun && `CARRIES ${m.gun.toUpperCase()}`);
    this.raid.classList.toggle('armed', !!m.gun);
    this.root.dataset.team = m.who.team;
    // From the start again, also when one card follows another at once.
    void this.root.offsetWidth;
    this.root.classList.add('show');
  }

  /** Where the window is, as shares of the picture behind it. */
  private measure(): Meeting['room'] {
    const all = document.querySelector('.game-canvas')?.getBoundingClientRect();
    const r = this.face.getBoundingClientRect();
    if (!all?.width || !r.width) return null;
    return { x: (r.left - all.left) / all.width, y: (r.top - all.top) / all.height, w: r.width / all.width, h: r.height / all.height };
  }
}
