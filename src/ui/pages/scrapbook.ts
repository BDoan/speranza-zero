import { script } from '../../config/lines';
import { Leaf, SAYS, WHERE } from '../../config/scrapbook';
import { LobbyView } from '../../engine/lobby';
import { isGear } from '../../systems/armory';
import { CATEGORY_NAME } from '../../systems/hideoutData';
import { ALL, BOOK, calls, found, has, lookAt, scrapbookOf, takePrize, waits } from '../../systems/scrapbook';
import { LifterProfile, LOOT_TEMPLATES, LootItem, LootRarity } from '../../types/game';
import { CloseUp } from '../closeup';
import { el, esc, money } from '../dom';
import { find, sharp, sizeOf } from '../finds';
import { icon } from '../icons';
import { onSwipe } from '../motion';
import { button, NEW } from '../parts';
import { Desk } from './desk';
import { neighbors } from './neighbors';
import './scrapbook.css';

/** One place on a page. */
export interface Place {
  id: string;
  /** dark: nothing but an outline. half: there, but one has not seen all of it. full: all there. */
  state: 'dark' | 'half' | 'full';
  /** Its picture as HTML. */
  look: string;
  name: string;
  /** By hand, for whoever does not have it yet: where to look. */
  hint: string;
  rarity?: LootRarity;
  /** How many there were. */
  count?: number;
}

/** What a page collects and what one can do with it. Everything around that, from the tab to the prize, is done by the scrapbook. */
export interface Chapter {
  leaf: Leaf;
  places(p: LifterProfile): Place[];
  /** Somebody tapped the n-th of them. */
  tap(d: Desk, n: number): void;
  /** The one that is looked at. */
  chosen?(): string | null;
  /** What Grandma says now, instead of what she wrote on the page. */
  says?(p: LifterProfile): string | undefined;
  /** Under the places: what there is to say about that one. */
  foot?(p: LifterProfile): HTMLElement | null;
  /** The same below whoever stands beside the paper. */
  note?(p: LifterProfile): HTMLElement | null;
  /** The page opens. What Grandma says to that, if it is not what she wrote on it: one of her lines by its name. */
  enter?(d: Desk): string | undefined;
  /** Where the camera looks while it is open. Then the paper is narrow, and there is room beside it for what the camera shows. */
  view?(): LobbyView;
}

/** A thing of the valley from close up. As long as it never was carried home one sees its outline, and where to look for it. */
export function closeUp(p: LifterProfile, id: string): CloseUp {
  const [w, h] = sizeOf(id);
  const t = LOOT_TEMPLATES.find((x) => x.templateId === id)!;
  const n = scrapbookOf(p).had[id] ?? 0;
  const base = { w, h, quick: find(id), sharp: () => sharp(id) };
  if (!n) return { ...base, dark: true, rarity: t.rarity, kind: 'NOT FOUND YET', title: '? ? ?', text: WHERE[id] ?? '', hand: true };
  return { ...base, rarity: t.rarity, kind: CATEGORY_NAME[t.category].toUpperCase(), title: t.name, text: t.description, facts: [['WORTH', money(t.value)], ['CARRIED HOME', `×${n}`]] };
}

/** Shows one of these things from close up, and the others after it. */
export function showAll(d: Desk, list: LootItem[], at: LootItem): void {
  const ids = [...new Set(list.filter((i) => !isGear(i)).map((i) => i.templateId))];
  if (ids.includes(at.templateId)) d.look(ids.map((id) => closeUp(d.a.profile(), id)), ids.indexOf(at.templateId));
}

/** Things out of the valley. A tap shows them from close up. */
const things = (leaf: Leaf): Chapter => ({
  leaf,
  places: (p) =>
    leaf.things.map((id): Place => {
      const t = LOOT_TEMPLATES.find((x) => x.templateId === id)!;
      return { id, state: has(p, id) ? 'full' : 'dark', look: find(id), name: t.name, hint: WHERE[id] ?? '', rarity: t.rarity, count: scrapbookOf(p).had[id] };
    }),
  tap: (d, n) => d.look(leaf.things.map((id) => closeUp(d.a.profile(), id)), n),
  says: (p) => (thanks(p, leaf) ? leaf.thanks!.note : undefined)
});

/** The one thing that Grandma wanted most on this page is there. */
const thanks = (p: LifterProfile, leaf: Leaf): boolean => !!leaf.thanks && has(p, leaf.thanks.for);

/** Pages that collect something else than things, by their id. */
const OTHERS: Record<string, (leaf: Leaf) => Chapter> = { neighbors };
const CHAPTERS: Chapter[] = BOOK.map((leaf) => (OTHERS[leaf.id] ?? things)(leaf));

/** Nobody sticks them in quite straight. */
const TILT = [-1.4, 0.8, -0.5, 1.6, 0.9, -1.1, 1.3, -0.7];
/** Seconds until the first new thing is stuck in, and between two of them. */
const SLAP = { first: 0.45, next: 0.34 };
/** Seconds until Grandma says something to a page. */
const SAID = 0.6;

/** Grandma's scrapbook: everything that was ever carried home, page by page. */
export class Scrapbook {
  private at = 0;
  /** It comes in with a page of the menus, and was not only turned over. */
  private moving = true;
  private turned: 1 | -1 | 0 = 0;
  /** Stuck in since this page was opened. */
  private news = new Set<string>();
  /** Pages that Grandma has read aloud since the game began. */
  private read = new Set<string>();
  /** What was drawn last, and what she had written on it. */
  private page: HTMLElement | null = null;
  private wrote = '';

  constructor(private d: Desk) {}

  /** Opens it at this page, or else where there is something to see or to take. */
  public open(id?: string): void {
    const p = this.d.a.profile();
    const at = CHAPTERS.findIndex(({ leaf }) => (id ? leaf.id === id : calls(p, leaf)));
    if (at >= 0) this.at = at;
    this.moving = true;
    this.news.clear();
    this.enter();
  }

  /** There is something to tell, or else she reads aloud what she wrote on it, once. */
  private enter(): void {
    const { leaf, enter } = CHAPTERS[this.at];
    const news = enter?.(this.d);
    const note = thanks(this.d.a.profile(), leaf) ? `${leaf.id}-thanks` : leaf.id;
    if (!news && this.read.has(note)) return;
    if (!news) this.read.add(note);
    this.say(news ?? note, SAID);
  }

  /** Grandma says one of her lines after so many seconds, if the page is still open and nobody else has the word. */
  private say(line: string, after: number): void {
    const { at } = this;
    const open = (): boolean => this.at === at && !!this.page?.isConnected && !this.page.classList.contains('out');
    if (script('Album')[line]) setTimeout(() => open() && void this.d.a.talk('Album', line, true), after * 1000);
  }

  public view(): LobbyView {
    return CHAPTERS[this.at].view?.() ?? 'stash';
  }

  /** Turns over, to the next page or back. */
  public turn(dir: 1 | -1): void {
    this.go((this.at + dir + CHAPTERS.length) % CHAPTERS.length, dir);
  }

  private go(to: number, dir: 1 | -1): void {
    this.at = to;
    this.turned = dir;
    this.news.clear();
    this.d.a.click('on-paper');
    this.enter();
    this.d.step(dir);
  }

  public draw(head: HTMLElement): HTMLElement {
    const { a } = this.d;
    const p = a.profile();
    const chapter = CHAPTERS[this.at];
    const fresh = lookAt(p, chapter.leaf);
    if (fresh.length) {
      fresh.forEach((id) => this.news.add(id));
      a.changed();
    }
    const paper = this.paper(p, chapter, fresh);
    const turns = this.turned && `.turns.${this.turned > 0 ? 'next' : 'prev'}`;
    const page = el(`section.page.${chapter.view ? 'side.beside' : 'full'}.scrapbook${turns || ''}`, { 'data-chapter': chapter.leaf.id }, head, el('div.book', {}, this.marks(p), paper), chapter.note?.(p) ?? null);
    onSwipe(paper, (dir) => this.turn(dir));
    fresh.forEach((_, n) => setTimeout(() => page.isConnected && !page.classList.contains('out') && a.click('on-paper'), (SLAP.first + n * SLAP.next + 0.12) * 1000));
    // The last place is filled.
    if (fresh.length && waits(p, chapter.leaf)) this.say('approves', SLAP.first + fresh.length * SLAP.next + SAID);
    this.moving = false;
    this.turned = 0;
    return (this.page = page);
  }

  /** The tabs at the side of the book. */
  private marks(p: LifterProfile): HTMLElement {
    return el(
      'div.marks',
      { style: `--all:${CHAPTERS.length}` },
      ...CHAPTERS.map(({ leaf }, n) => {
        const b = el(`button${n === this.at ? '.on' : ''}`, { 'data-page': leaf.id, ...(this.moving ? { 'data-in': '' } : {}), 'aria-label': leaf.name, click: () => n !== this.at && this.go(n, n > this.at ? 1 : -1) });
        b.innerHTML = `${icon(leaf.icon)}<span>${esc(leaf.short)}</span><small>${found(p, leaf)} / ${leaf.things.length}</small>${n !== this.at && calls(p, leaf) ? '<u></u>' : ''}`;
        return b;
      })
    );
  }

  private paper(p: LifterProfile, chapter: Chapter, fresh: string[]): HTMLElement {
    const { leaf } = chapter;
    const chosen = chapter.chosen?.();
    // There are two of them, because on the upright cover screen it takes the free place after the last sticker. One shows.
    const stamp = (): HTMLElement | null => (scrapbookOf(p).paid.includes(leaf.id) ? el('span.approved', {}, SAYS.approves) : null);
    // The prize waits until the last new thing sticks.
    const late = fresh.length ? SLAP.first + fresh.length * SLAP.next : 0;
    return el(
      'div.paper',
      this.moving ? { 'data-in': '' } : {},
      el('header', {}, el('h2', {}, leaf.name), this.hand(chapter, p)),
      el(
        'div.places.scroll',
        {},
        ...chapter.places(p).map((x, n) => this.place(x, n, fresh.indexOf(x.id), x.id === chosen, () => chapter.tap(this.d, n))),
        stamp()
      ),
      chapter.foot?.(p) ?? null,
      this.prize(p, leaf, late),
      stamp()
    );
  }

  /** In her own hand. Something new is written down while she says it. */
  private hand({ leaf, says }: Chapter, p: LifterProfile): HTMLElement {
    const text = says?.(p) ?? leaf.note;
    const fresh = this.wrote !== text && text !== leaf.note;
    this.wrote = text;
    const note = el(`p.hand${fresh ? '.writes' : ''}`);
    note.innerHTML = text.split(' ').map((w, n) => `<span style="--n:${n}">${esc(w)}</span>`).join(' ');
    return note;
  }

  private place(x: Place, n: number, late: number, on: boolean, tap: () => void): HTMLElement {
    const here = x.state !== 'dark';
    const b = el(`button.sticker.${x.rarity ?? 'common'}.${x.state}${late >= 0 ? '.slap' : ''}${on ? '.on' : ''}`, {
      'data-thing': x.id,
      style: `--tilt:${TILT[n % TILT.length]}deg${late >= 0 ? `;--late:${(SLAP.first + late * SLAP.next).toFixed(2)}s` : ''}`,
      'aria-label': here ? x.name : `Not found yet. ${x.hint}`,
      click: tap
    });
    b.innerHTML =
      (!here || late >= 0 ? `<span class="hole"><i>${x.look}</i><em>${esc(x.hint)}</em></span>` : '') +
      (here ? `<span class="glossy"><i>${x.look}${(x.count ?? 0) > 1 ? `<small>×${x.count}</small>` : ''}</i><b>${esc(x.name)}</b>${this.news.has(x.id) ? NEW : ''}</span>` : '');
    return b;
  }

  /** What a full page pays: what there is to win, a button to take it, or a note that it was taken. */
  private prize(p: LifterProfile, leaf: Leaf, late: number): HTMLElement {
    const { a } = this.d;
    if (waits(p, leaf)) {
      const b = button(`TAKE YOUR PRIZE: ${money(leaf.tokens)}`, () => {
        if (!takePrize(p, leaf)) return;
        a.click('pay');
        a.changed();
        void a.talk('Album', 'prize');
        this.d.toast(SAYS.prize, 'good');
        this.d.draw();
      }, '.go.big.claim', 'token');
      b.style.setProperty('--late', `${late.toFixed(2)}s`);
      return b;
    }
    const paid = scrapbookOf(p).paid.includes(leaf.id);
    const box = el(`p.coupon${paid ? '.paid' : ''}`, { style: `--share:${(found(p, leaf) / leaf.things.length).toFixed(3)}` });
    box.innerHTML = paid
      ? `${icon('check')}<span><b>${esc(leaf.title)}</b> ${money(leaf.tokens)} paid</span>`
      : `${icon('token')}<span>Fill the page for <b>${money(leaf.tokens)}</b> tokens and the name <b>${esc(leaf.title)}</b></span>`;
    return box;
  }
}

/** How much of the book is filled. */
export const share = (p: LifterProfile): string => `${BOOK.reduce((n, x) => n + found(p, x), 0)} / ${ALL}`;
