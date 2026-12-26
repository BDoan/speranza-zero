import type { Trick } from '../../ai/hound';
import type { Offer } from '../../engine/camp';
import type { Known } from '../../engine/guest';
import type { FreeArea } from '../../engine/glide';
import { LobbyView } from '../../engine/lobby';
import { LifterLoadout, LifterProfile, RaidMode, TraderId, WeaponBuild, WeaponPlatformId, WeatherCondition } from '../../types/game';
import type { Part } from '../../world/base';
import { el, esc, money } from '../dom';
import { find, showGear } from '../finds';
import { icon } from '../icons';
import { SettingsActions } from '../settings';
import type { CloseUp } from '../closeup';
import type { Mail } from '../../systems/mail';

export type Tab = 'raid' | 'gear' | 'stash' | 'town' | 'settings';

export interface CloudState {
  name: string | null;
  text: string;
  busy: boolean;
  /** This copy of the game cannot reach the cloud. */
  off: boolean;
}

/** The lifter goes for a walk in the base. */
export interface Walk {
  /** What can be done where the lifter stands. */
  offers(): Offer[];
  /** Where the thumb that walks went down, and how far it has been pushed. */
  stick: { active: boolean; ox: number; oy: number; dx: number; dy: number };
  /** Is the lifter on the move? */
  strolls(): boolean;
  /** Whatever does not open a page. */
  act(o: Offer): void;
  trick(t: Trick): void;
}

/** What the menus ask of the game. */
export interface HomeActions extends SettingsActions {
  profile(): LifterProfile;
  /** Something about the save changed. */
  changed(): void;
  deploy(weather: WeatherCondition, mode: RaidMode): void;
  view(v: LobbyView): void;
  weather(w: WeatherCondition): void;
  dress(l: LifterLoadout): void;
  /** Puts on the clothes of somebody who was caught, who then has a word to say about it, or one's own. */
  clothe(name?: string): void;
  /** A part of the base has just been built up: everybody looks at it. */
  built(part: Part): void;
  drag(dx: number, dy: number): void;
  portraits(): Record<string, string>;
  /** Lets somebody at home say this line of theirs. Comes back when they begin, with the seconds it takes them, or with 0 when they were cut short. */
  talk(name: string, line: string, polite?: boolean): Promise<number>;
  /** Somebody of the valley stands in front of the station and shows what the player knows about them: nothing, the face, or everything. Whoever stands there already is startled. */
  guest(name: string, known: Known): void;
  /** A picture of a gun with its parts; it comes later when that gun is not loaded yet. */
  gun(b: WeaponBuild): string | Promise<string>;
  /** A picture of an attachment as it looks on this gun, a helmet, a vest or a backpack, by its key in the armory. */
  piece(key: string, gun: WeaponPlatformId): string | Promise<string>;
  /** The base, once it is there: it comes after the title. */
  walk(): Walk | null;
  /** How long a raid lasts, and how many lifts go home. */
  trip(): { minutes: number; lifts: number };
  cloud(): CloudState;
  signIn(): void;
  signOut(): void;
  fullscreen(): void;
  wipe(): void;
}

/** What a page may ask of the menus around it. */
export interface Desk {
  a: HomeActions;
  /** Draws the page again after something on it changed. */
  draw(): void;
  /** Goes one step in (1) or back out (-1): the same, with movement. */
  step(dir: 1 | -1): void;
  go(tab: Tab): void;
  toast(text: string, kind?: 'info' | 'good' | 'bad'): void;
  /** Shows something from close up, and the others of the list after it. */
  look(list: CloseUp[], at: number): void;
  /** Unfolds a letter. `done`: it was torn up. */
  letter(m: Mail, done: () => void): void;
  /** Opens the album, at this page. */
  album(page?: string): void;
  /** Opens the board on which people of the base write what they want. */
  board(): void;
  /** Opens the plan of a part of the base. */
  plan(part: Part): void;
  /** Opens the wardrobe. */
  closet(): void;
  /** The part of the screen that no plate covers: there the figure stands. */
  free(): FreeArea;
}

/** One screen between raids. */
export interface Page {
  /** Where the camera is. */
  view(): LobbyView;
  /** What the figure wears, when that is not the kit for the next raid. */
  kit?(): LifterLoadout | null;
  draw(): HTMLElement;
  /** The player came here from another page. */
  enter?(): void;
  /** The arrow keys. */
  arrow?(dir: 1 | -1): void;
  /** The keys belong to the lifter, who walks about. */
  readonly walks?: boolean;
  /** Every frame. */
  tick?(): void;
  /** The key for the first or the second thing that can be done here. */
  press?(n: number): void;
}

export const coins = (n: number): string => `<span class="coin">${n ? icon('token') + money(n) : 'FREE'}</span>`;

/** The title over a page. Its letters rise out of the line. */
export function head(title: string, ...more: (HTMLElement | null)[]): HTMLElement {
  const h = el('header.head');
  h.innerHTML = `<i class="mk"></i><h2><span>${esc(title)}</span></h2>`;
  h.append(...more.filter((x): x is HTMLElement => x !== null));
  return h;
}

const wanted = new WeakMap<Element, () => void>();
/** Pictures of guns that are not loaded wait until they are on the screen, so that nobody downloads what they never see. */
const eye = new IntersectionObserver((list) => {
  for (const x of list) {
    if (!x.isIntersecting) continue;
    eye.unobserve(x.target);
    wanted.get(x.target)?.();
  }
});

/** A picture that is taken now, or when it comes onto the screen. */
function picture(cls: string, take: () => string | Promise<string>, here: boolean): HTMLImageElement {
  const img = el(`img.${cls}`, { alt: '' }) as HTMLImageElement;
  const load = (): void => {
    const url = take();
    if (typeof url === 'string') img.src = url;
    else void url.then((u) => {
      img.src = u;
      img.classList.add('late');
    });
  };
  if (here) load();
  else {
    wanted.set(img, load);
    eye.observe(img);
  }
  return img;
}

/** The picture of a gun. */
export const gunPicture = (a: HomeActions, b: WeaponBuild, here: boolean): HTMLImageElement => picture('gun-pic', () => a.gun(b), here);

/** Pieces whose picture was taken before: they are there at once when a page is drawn again. */
const taken = new Set<string>();
/** The picture of a piece of gear. */
export function gearPicture(a: HomeActions, key: string, gun: WeaponPlatformId): HTMLImageElement {
  const id = `${key} ${gun}`;
  const here = taken.has(id);
  taken.add(id);
  return picture('gear-pic', () => a.piece(key, gun), here);
}

/** Not enough tokens. */
export function poor(d: Desk, price: number): void {
  d.a.click('poor');
  d.toast(`You need ${money(price - d.a.profile().credits)} more tokens`, 'bad');
}

/** A line that costs something. `look` is an icon, one of the things of the valley, a piece of gear by its key, or a picture. */
export function buyRow(d: Desk, look: string | HTMLElement, title: string, sub: string, price: number, act: () => boolean): HTMLElement {
  const b = el('button.offer');
  const i = el('i');
  b.innerHTML = `<span>${esc(title)}<small>${esc(sub)}</small></span>${coins(price)}`;
  b.prepend(i);
  if (typeof look !== 'string') {
    i.append(look);
    b.classList.add('pictured');
  } else if (look.includes(':')) showGear(i, look);
  else i.innerHTML = find(look);
  b.classList.toggle('poor', d.a.profile().credits < price);
  b.addEventListener('click', () => {
    if (d.a.profile().credits < price) return poor(d, price);
    if (!act()) return d.a.click('deny');
    d.a.click('equip');
    d.a.changed();
    d.draw();
  });
  return b;
}
