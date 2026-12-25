import { Said, script, TOWN_VOICES, TownVoice, TOWNSFOLK, WELCOMES } from '../../config/lines';
import type { Homecoming } from '../../systems/saveGame';
import { next } from '../../systems/turns';
import type { TraderId } from '../../types/game';
import { el, esc } from '../dom';
import { ui } from '../scale';
import type { Desk } from './desk';
import './talk.css';

/** What the camera shows of somebody under the station roof, in metres, and how far below its middle their belt is: `src/engine/lobby.ts`. */
const SHOWN = { tall: 1.34, wide: 0.74, belt: 0.2 };
/** Seconds before somebody greets the player again who only passed by, and that the words stay after the voice. */
const REST = 25;
const STAY = 1.8;

const pause = (seconds: number): Promise<void> => new Promise((ok) => setTimeout(ok, seconds * 1000));

/** Who has got a picture for a note. Everybody else talks for themselves, where the camera sees them. */
const traderOf = (name: string): TraderId | undefined => (Object.keys(TOWNSFOLK) as TraderId[]).find((id) => TOWNSFOLK[id] === name);

/** What the people of the town say to the player: on paper, out loud, and with a nod. */
export class Talk {
  /** Lives on when the page around it is drawn again. */
  private box = el('div.talk', { role: 'status' });
  private poke: HTMLElement;
  private who: TraderId | null = null;
  /** Counts up with everything new, so that what waits knows that its moment is over. */
  private turn = 0;
  private began = 0;
  private greeted = new Map<TraderId, number>();

  constructor(private d: Desk) {
    this.poke = el('button.poke', { click: () => this.who && this.say(this.who, 'hello') });
  }

  /** The next thing somebody has to say about this. */
  public say(who: TraderId, about: keyof TownVoice, after = 0): void {
    this.greeted.set(who, performance.now());
    const name = TOWNSFOLK[who];
    void this.tell([[name, `${about}${next(`${who}.${about}`, TOWN_VOICES[name][about].length)}`]], after);
  }

  /** The player comes by. */
  public greet(who: TraderId): void {
    this.hush();
    if (performance.now() - (this.greeted.get(who) ?? -Infinity) > REST * 1000) this.say(who, 'hello', 0.55);
  }

  /** A raid is over. The player's own lifter has the first word. */
  public welcome(h: Homecoming): void {
    const how = h.won ? 'alive' : 'lost';
    const bare = !h.won && !h.insured && h.lost.some((g) => g.kind === 'gun');
    const all = [...WELCOMES[how], ...(bare ? WELCOMES.mourn : [])];
    // Whoever is tapped before that has the floor.
    void this.tell(all[next(how, all.length)], h.won ? 2.5 : 1.5, true);
  }

  public hush(): void {
    this.turn++;
    this.box.querySelector('.said')?.remove();
  }

  /** Belongs into every drawing of the page. `who`: they stand there, and can be tapped for another word. */
  public stage(who: TraderId | null = null): HTMLElement {
    this.who = who;
    if (who) {
      this.poke.setAttribute('aria-label', `Talk to ${TOWNSFOLK[who]}`);
      this.box.prepend(this.poke);
    } else this.poke.remove();
    // The words go on where they were.
    this.box.style.setProperty('--late', `${((this.began - performance.now()) / 1000).toFixed(2)}s`);
    queueMicrotask(() => this.place());
    return this.box;
  }

  private async tell(lines: Said[], after = 0, polite = false): Promise<void> {
    this.hush();
    const { turn } = this;
    await pause(after);
    for (const [name, line] of lines) {
      // On another page by now?
      if (turn !== this.turn || !this.box.isConnected || this.box.closest('.out')) return;
      const long = await this.d.a.talk(name, line, polite);
      if (!long || turn !== this.turn) return;
      const who = traderOf(name);
      if (who) this.show(who, script(name)[line], long);
      await pause(long + 0.3);
    }
    await pause(STAY);
    if (turn === this.turn) this.box.querySelector('.said')?.classList.add('off');
  }

  /** Whoever is not standing there sends their picture along. */
  private show(who: TraderId, text: string, long: number): void {
    const words = text.split(' ');
    const p = el('p');
    p.style.setProperty('--pace', `${((long * 0.8) / words.length).toFixed(3)}s`);
    p.innerHTML = words.map((w, i) => `<span style="--n:${i}">${esc(w)}</span>`).join(' ');
    const here = this.who === who;
    const said = here ? el('div.said', {}, p) : el('div.said.note', {}, el('img', { alt: '', src: this.d.a.portraits()[who] }), el('div', {}, el('b', {}, TOWNSFOLK[who]), p));
    this.began = performance.now();
    this.box.style.setProperty('--late', '0s');
    this.box.querySelector('.said')?.remove();
    this.box.append(said);
    this.place();
  }

  /** Between the plates: over the belt of whoever stands there. A note lies at the bottom, or on the title of a page that fills the lower half. */
  private place(): void {
    const sheet = this.box.parentElement;
    if (!sheet?.isConnected) return;
    const f = this.d.free();
    const put = (e: HTMLElement, x: number, y: number): void => {
      e.style.left = `${x.toFixed(1)}px`;
      e.style.top = `${y.toFixed(1)}px`;
    };
    if (this.who) {
      put(this.poke, f.x, f.y);
      this.poke.style.width = `${f.w}px`;
      this.poke.style.height = `${f.h}px`;
    }
    const said = this.box.querySelector<HTMLElement>('.said');
    if (!said) return;
    const note = said.classList.contains('note');
    said.style.maxWidth = `${Math.min(f.w - 14, note ? 340 : 280)}px`;
    // No wider than the longest line.
    const p = said.querySelector('p')!;
    p.style.width = '';
    const words = [...p.children] as HTMLElement[];
    p.style.width = `${Math.max(...words.map((w) => w.offsetLeft + w.offsetWidth)) - Math.min(...words.map((w) => w.offsetLeft)) + 1}px`;
    const end = note && sheet.offsetWidth > ui.w * 0.8 ? sheet.offsetTop + (sheet.firstElementChild as HTMLElement).offsetTop : f.y + f.h;
    const low = end - said.offsetHeight - 12;
    const scale = Math.min(f.h / SHOWN.tall, f.w / SHOWN.wide);
    put(said, f.x + (f.w - said.offsetWidth) / 2, note ? low : Math.min(low, f.y + f.h / 2 + SHOWN.belt * scale));
  }
}
