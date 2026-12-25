import { assets } from '../../assets/loader';
import { ALBUM, script, VOICES } from '../../config/lines';
import { LIFTERS } from '../../config/names';
import { HINTS } from '../../config/neighbors';
import sheet from '../../config/neighbors.json';
import type { Leaf } from '../../config/scrapbook';
import type { Known } from '../../engine/guest';
import { scrapbookOf } from '../../systems/scrapbook';
import { next } from '../../systems/turns';
import type { LifterProfile } from '../../types/game';
import { el, esc } from '../dom';
import { icon } from '../icons';
import { button } from '../parts';
import { ui } from '../scale';
import type { Desk } from './desk';
import type { Chapter, Place } from './scrapbook';
import './neighbors.css';

const WHO = sheet.who as Record<string, { tone: string }>;
const { cols, rows } = sheet;
/** The note about somebody: how wide at most, and how far from everything else. */
const WIDE = 300;
const EDGE = 8;

/** Everybody on one sheet, first the faces, then what they do when nobody is looking. Fetched when the page is opened. */
let photos: Promise<HTMLImageElement | null> | null = null;
export const unpack = (): void => void (photos ??= fetchPhotos());
async function fetchPhotos(): Promise<HTMLImageElement | null> {
  const im = new Image();
  im.src = assets.address('people/neighbors.webp');
  if (!(await im.decode().then(() => true, () => false))) return (photos = null);
  document.documentElement.style.setProperty('--neighbors', `url("${im.src}")`);
  return im;
}

/** One picture of the sheet. */
const photo = (n: number, cls: string): string =>
  `<s class="photo ${cls}" style="background-position:${((n % cols) / (cols - 1)) * 100}% ${(Math.floor(n / cols) / (rows - 1)) * 100}%"></s>`;
const face = (n: number, cls = ''): string => photo(n, `face ${cls}`);
const deed = (n: number, cls = ''): string => photo(LIFTERS.length + n, `deed ${cls}`);

/** How much the player knows about somebody: nothing, the face, or everything. */
const known = (p: LifterProfile, name: string): Known => (p.hideout.caught?.includes(name) ? 'full' : p.hideout.met?.includes(name) ? 'half' : 'dark');

/** Their picture: an outline, a face, or what they do when nobody is looking. */
function look(k: Known, name: string, more = true): string {
  const n = LIFTERS.indexOf(name);
  if (k === 'dark') return face(n);
  const rays = `<s class="rays" style="--tone:${WHO[name].tone}"></s>`;
  return rays + (k === 'half' ? face(n) + (more ? '<u>?</u>' : '') : deed(n) + (more ? face(n, 'mini') : ''));
}
/** What there is to say about somebody who was met. */
const about = (k: Known, name: string): string => (k === 'full' ? `caught ${VOICES[name].deed}` : VOICES[name].tag);

/** The face of somebody who was met, for wherever else it is wanted. */
export const portrait = (name: string): string => look('half', name, false);

/** After a raid: who has got a picture in the album. A tap opens it there. */
export function newcomers(p: LifterProfile, names: string[], fresh: boolean, open: () => void): HTMLElement {
  unpack();
  const list = names.map((name) => ({ name, k: known(p, name) })).sort((a, b) => +(b.k === 'full') - +(a.k === 'full'));
  const [{ name, k }] = list;
  const b = el(`button.clipping${fresh ? '.fresh' : ''}`, { click: open });
  b.innerHTML =
    `<span class="minis">${list.slice(0, 3).map((x) => `<i>${look(x.k, x.name, false)}</i>`).join('')}</span>` +
    `<span><b>${list.length > 1 ? `${list.length} NEW NEIGHBORS` : `${esc(name.toUpperCase())} IS`} IN THE ALBUM</b><small>${esc(list.length > 1 ? list.map((x) => x.name).join(', ') : about(k, name))}</small></span>` +
    icon('right');
  return b;
}

/** The people of the valley. Whoever is tapped comes and stands beside the page, and shows what the player knows about them. */
export function neighbors(leaf: Leaf): Chapter {
  let chosen: string | null = null;
  /** What Grandma has to say about them, by its name, and what she has said before. */
  let line = '';
  const told = new Set<string>();
  let desk: Desk;

  const choose = (name: string): void => {
    chosen = name;
    desk.a.guest(name, known(desk.a.profile(), name));
  };
  /** She knows something about everybody who was caught. For the others she has some advice, and says it only once. */
  const remark = (name: string): string | undefined => {
    const k = known(desk.a.profile(), name);
    line = name.toLowerCase();
    if (k !== 'full') {
      const advice = k === 'half' ? 'sneak' : 'dark';
      line = `${advice}${next(`album.${advice}`, ALBUM[advice].length)}`;
      if (told.has(line)) return;
    }
    told.add(line);
    return line;
  };

  return {
    leaf,
    view: () => 'guest',
    chosen: () => chosen,
    says: () => script('Album')[line],
    places: (p) =>
      LIFTERS.map((name): Place => {
        const state = known(p, name);
        return { id: name, state, look: look(state, name), name, hint: HINTS[name] };
      }),
    tap(d, n) {
      const name = LIFTERS[n];
      // Once more: somebody is startled.
      if (name === chosen) return d.a.guest(name, known(d.a.profile(), name));
      d.a.click('on-paper');
      choose(name);
      const words = remark(name);
      if (words) void d.a.talk('Album', words);
      d.draw();
    },
    note(p) {
      if (!chosen) return null;
      const name = chosen;
      const k = known(p, name);
      const worn = p.hideout.outfit === name;
      const box = el('div.exhibit');
      box.innerHTML = `<p><b>${k === 'dark' ? '? ? ?' : esc(name)}</b>${k === 'dark' ? 'You have not met yet' : esc(worn ? VOICES[name].wear : about(k, name))}</p>`;
      // Whoever was caught has left their clothes. The lifter tries them on where they stood.
      if (k === 'full')
        box.append(
          button(worn ? 'GIVE BACK' : 'WEAR IT', () => {
            desk.a.clothe(worn ? undefined : name);
            desk.a.guest(name, k);
            desk.draw();
          }, '', 'clothes')
        );
      // Below whoever stands there.
      queueMicrotask(() => {
        const { x, y, w, h } = desk.free();
        const wide = Math.min(w - 2 * EDGE, WIDE);
        Object.assign(box.style, { left: `${x + (w - wide) / 2}px`, width: `${wide}px`, bottom: `${ui.h - y - h + EDGE}px` });
      });
      return box;
    },
    enter(d) {
      desk = d;
      unpack();
      const p = d.a.profile();
      const { met = [], caught = [] } = p.hideout;
      const all = [...met, ...caught].filter((x) => LIFTERS.includes(x));
      // Somebody new, or whoever stood there the last time.
      const fresh = all.filter((x) => scrapbookOf(p).fresh.includes(x)).pop();
      choose(fresh ?? chosen ?? all.pop() ?? LIFTERS[0]);
      line = '';
      return fresh && remark(fresh);
    }
  };
}

