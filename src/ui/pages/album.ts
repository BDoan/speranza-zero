import { Gear, gear, equip, freeKit, GunPlace, OWN_GEAR, owned, trophies } from '../../systems/armory';
import { WeaponBuild } from '../../types/game';
import { el, esc } from '../dom';
import { icon } from '../icons';
import { Desk } from './desk';
import './album.css';

/** Pictures that were taken before are there at once when the page is drawn again. */
const taken = new Map<string, string>();
/** The others come one after the other. Twenty guns painted at the same time would hold the page up. */
const queue: HTMLElement[] = [];
const jobs = new WeakMap<Element, () => string | Promise<string>>();
let busy = false;

async function work(): Promise<void> {
  if (busy) return;
  busy = true;
  for (let img = queue.shift(); img; img = queue.shift()) {
    if (!img.isConnected) continue;
    const { key } = img.dataset;
    const url = taken.get(key!) ?? (await jobs.get(img)!());
    taken.set(key!, url);
    (img as HTMLImageElement).src = url;
    img.classList.add('late');
    await new Promise((ok) => setTimeout(ok, 24));
  }
  busy = false;
}

const eye = new IntersectionObserver((list) => {
  for (const x of list) {
    if (!x.isIntersecting) continue;
    eye.unobserve(x.target);
    queue.push(x.target as HTMLElement);
  }
  void work();
});

type State = 'mine' | 'seen' | 'dark';

/**
 * The guns there is only one of: what is at home, what others were seen with, and what nobody has shown the player yet. Those
 * are only shadows.
 */
export class Album {
  /** The one that is looked at. */
  private at: string | null = null;

  constructor(
    private d: Desk,
    /** Puts one into the hands of the figure, only to look at it. */
    private hold: (key: string | null) => void,
    /** Which gun of the kit it is about. */
    private place: () => GunPlace
  ) {}

  public enter(): void {
    this.at = null;
  }

  /** What stands on the way there: how many of them are at home. */
  public label(): string {
    return `ONE OF A KIND ${trophies(this.d.a.profile()).length}/${OWN_GEAR.length}`;
  }

  private state(x: Gear): State {
    const p = this.d.a.profile();
    return owned(p, x.key) ? 'mine' : p.hideout.met?.includes(x.own!.who) ? 'seen' : 'dark';
  }

  /** `now`: the gun that is on. */
  public list(now: string): HTMLElement[] {
    const at = this.at ?? now;
    const by = (s: State): Gear[] => OWN_GEAR.filter((x) => this.state(x) === s);
    const part = (title: string, s: State): HTMLElement[] => {
      const all = by(s);
      return all.length ? [el('h3', {}, title), el('div.album', {}, ...all.map((x) => this.tile(x, s, x.key === at, x.key === now)))] : [];
    };
    return [...part('YOURS', 'mine'), ...part('IN THE WRONG HANDS', 'seen'), ...part('NEVER SEEN', 'dark')];
  }

  private tile(x: Gear, s: State, on: boolean, worn: boolean): HTMLElement {
    const { a } = this.d;
    const b = el(`button.${s}${on ? '.on' : ''}`, { 'data-key': x.key, click: () => {
      const p = a.profile();
      this.at = x.key;
      if (s === 'mine') {
        equip(p, x.key, this.place());
        this.hold(null);
        a.click('equip');
        a.changed();
      } else {
        this.hold(s === 'seen' ? x.key : null);
        a.click();
      }
      this.d.draw();
    } });
    if (s === 'dark') b.setAttribute('aria-label', 'A gun you have not seen yet');
    b.append(this.picture(x, s), el('span', {}, s === 'dark' ? '???' : x.name));
    if (worn) b.insertAdjacentHTML('beforeend', icon('check'));
    return b;
  }

  private picture(x: Gear, s: State): HTMLElement {
    // Always with the same parts, or every new sight would mean fifty new pictures.
    const build: WeaponBuild = { ...freeKit().weapon, platform: x.own!.gun, ...(s !== 'dark' && { own: x.id }) };
    const key = `${build.platform}/${build.own ?? ''}`;
    const img = el('img.gun-pic', { alt: '', 'data-key': key }) as HTMLImageElement;
    const url = taken.get(key);
    if (url) img.src = url;
    else {
      jobs.set(img, () => this.d.a.gun(build));
      eye.observe(img);
    }
    return img;
  }

  /** What there is to say about the one that is looked at, or how one gets them. */
  public tale(now: string): HTMLElement {
    const x = gear(this.at ?? now);
    const box = el('div.tale');
    if (!x?.own) {
      box.innerHTML = '<p>Everybody down there carries a gun of their own. Take it off them and get home, and it is yours. Die with it, and they have it back.</p>';
      return box;
    }
    const s = this.state(x);
    const { who } = x.own;
    if (s === 'dark') {
      box.innerHTML = `<b>???</b><p>${who === 'The Concierge' || who === 'Bellhop' ? 'Somebody in the grand hotel carries this one.' : 'Somebody down there carries this one. You have not met yet.'}</p>`;
      return box;
    }
    box.innerHTML = `<b>${esc(x.name)}</b><em>${s === 'mine' ? `${icon('check')}ON` : `${esc(who.toUpperCase())} HAS IT`}</em><p>${esc(x.line)}</p><q>${esc(x.quip)}</q>`;
    return box;
  }
}
