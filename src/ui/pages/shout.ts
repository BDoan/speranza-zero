import type { FreeArea } from '../../engine/glide';
import type { Figure } from '../../engine/lobby';
import type { Where } from '../../engine/troupe';
import { el, esc } from '../dom';
import { placeOf, ui } from '../scale';
import './shout.css';

/** Seconds that the words stay after the voice. */
const STAY = 1.3;
/** A finger that has moved less far than this, and is gone this soon, has tapped. */
const TAP = { far: 10, ms: 350 };
/** How wide a bubble may be, or where there is less room, how far it keeps from a head, and from the edges. */
const WIDE = [224, 148];
const GAP = 12;
const EDGE = 8;
/** How far up and aside a bubble may go to be in nobody's way. Next to a head is second best, and under it hides whoever talks. */
const UP = [0, 16, 34, 54, 78, 106, 140];
const ASIDE = [0, 18, -18, 38, -38, 62, -62, 92, -92, 126, -126];
const BESIDE = 420;
const UNDER = 1300;
/** Seconds until the first of them wants to talk, and until it is somebody else. */
const DOTS = { first: 2.5, turn: 14 };

interface Size {
  w: number;
  h: number;
  /** Length of its longest line. */
  line: number;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What the bubbles have to know about the people behind the lifter. */
export interface Crowd {
  figures(): Map<string, Figure>;
  readonly lifter: Figure | null;
  readonly where: Where;
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
/** Pixels that two boxes have in common. */
const shared = (a: Box, b: Box): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** Half as wide as a head. */
const headOf = (f: Figure): number => Math.max(9, f.tall * 0.085);
const around = (f: Figure, r: number): Box => ({ x: f.x - r, y: f.y - r, w: r * 2, h: r * 2 });

/** What people in the picture say, over their heads. Whoever is tapped has something to say. */
export class Shout {
  private layer = el('div.shout');
  private tail = el('i.tail');
  private dots = el('div.dots', {}, el('i'), el('i'), el('i'));
  private said: HTMLElement | null = null;
  private who = '';
  private left = 0;
  /** Size of the bubble, before it has found its place all that it can have, where it is, and where it wants to be. */
  private size: Size = { w: 0, h: 0, line: 0 };
  private sizes: Size[] = [];
  private at = { x: 0, y: 0, fresh: true };
  private goal = { x: 0, y: 0, wait: 0 };
  /** Everybody in the picture, in pixels of the interface, the lifter, and the part of the screen that no plate covers. */
  private all = new Map<string, Figure>();
  private you: Figure | null = null;
  /** Where the lifter's face was in the last seconds. In the air he comes back there. */
  private lane: Box | null = null;
  private free: FreeArea = { x: 0, y: 0, w: 0, h: 0 };
  /** Who shows that there is something new to hear, since when, and who was the last to do so. */
  private keen = '';
  private keenFor = 0;
  private last = '';
  private still = 0;

  constructor(
    /** What the player turns the lifter with. The bubbles lie on top of it and of the shade, and under all plates. */
    private touch: HTMLElement,
    private crowd: () => Crowd | undefined,
    private tap: (who: string) => void,
    /** Has somebody got something new to say? */
    private news: (who: string) => boolean
  ) {
    this.layer.append(this.dots);
    this.dots.hidden = true;
    touch.nextElementSibling!.after(this.layer);
    let down: PointerEvent | null = null;
    touch.addEventListener('pointerdown', (e) => void (down = e));
    touch.addEventListener('pointerup', (e) => {
      const d = down;
      down = null;
      if (!d || e.timeStamp - d.timeStamp > TAP.ms || Math.hypot(e.clientX - d.clientX, e.clientY - d.clientY) > TAP.far) return;
      const who = this.under(e.clientX, e.clientY);
      if (who) this.tap(who);
    });
    touch.addEventListener('pointermove', (e) => e.pointerType === 'mouse' && touch.classList.toggle('someone', !e.buttons && !!this.under(e.clientX, e.clientY)));
  }

  /** Who is at this place of the screen? On the road the lifter stands in front of the others. */
  private under(x: number, y: number): string | null {
    const crowd = this.crowd();
    if (!crowd) return null;
    const you = crowd.lifter;
    const front = !!you && crowd.where === 'road' && Math.abs(x - you.x) < you.tall * 0.15 && y > you.y - you.tall * 0.1;
    let best: string | null = null;
    let least = Infinity;
    for (const [who, f] of crowd.figures()) {
      const dx = Math.abs(x - f.x);
      const off = Math.hypot(dx, y - f.y);
      if (front ? off > 26 : dx > Math.max(26, f.tall * 0.24) || y < f.y - f.tall * 0.12 - 40 || y > f.y + f.tall * 0.95 + 8) continue;
      const far = dx + Math.abs(y - f.y) * 0.25;
      if (far < least) [best, least] = [who, far];
    }
    return best;
  }

  /** Somebody begins to say something that takes so many seconds. 0 = no more. */
  public say(who: string, seconds: number, text: string): void {
    if (!seconds) {
      if (who === this.who) this.clear();
      return;
    }
    this.clear();
    if (!this.all.has(who)) return;
    const words = text.split(' ');
    const p = el('p', { role: 'status' });
    p.style.setProperty('--pace', `${((seconds * 0.8) / words.length).toFixed(3)}s`);
    p.innerHTML = words.map((w, i) => `<span style="--n:${i}">${esc(w)}</span>`).join(' ');
    this.said = el('div.said', {}, el('b', {}, who), p);
    // Nobody sees it before it has found its place.
    this.said.style.visibility = this.tail.style.visibility = 'hidden';
    // The tip lies over the bubble's shadow, not in it.
    this.layer.append(this.said, this.tail);
    // No wider than its longest line.
    const parts = [...p.children] as HTMLElement[];
    this.sizes = WIDE.map((most) => {
      p.style.width = '';
      this.said!.style.maxWidth = `${most}px`;
      const line = Math.max(...parts.map((w) => w.offsetLeft + w.offsetWidth)) - Math.min(...parts.map((w) => w.offsetLeft)) + 1;
      p.style.width = `${line}px`;
      return { w: this.said!.offsetWidth, h: this.said!.offsetHeight, line };
    });
    this.said.style.maxWidth = 'none';
    this.who = who;
    this.left = seconds + STAY;
    this.at.fresh = true;
    this.goal.wait = 0;
    this.keen = '';
    this.keenFor = 0;
  }

  public clear(): void {
    this.said?.remove();
    this.tail.remove();
    this.said = null;
    this.who = '';
    this.left = 0;
  }

  /** Is somebody in the picture, with room for their words? */
  public sees(who: string): boolean {
    const f = this.all.get(who);
    const { x, y, w, h } = this.free;
    return !!f && f.x > x + EDGE && f.x < x + w - EDGE && f.y > y && f.y < y + h;
  }

  /** `free`: the part of the screen that no plate covers. `quiet`: somebody may show that they have got something to say. `thinks`: whoever is searching for words. */
  public update(dt: number, free: FreeArea, quiet: boolean, thinks: string | null): void {
    const crowd = this.crowd();
    this.free = free;
    this.all.clear();
    this.you = null;
    if (crowd && !this.touch.parentElement!.hidden) {
      const px = ({ x, y, tall }: Figure): Figure => ({ x: x / ui.k, y: y / ui.k, tall: tall / ui.k });
      for (const [who, f] of crowd.figures()) this.all.set(who, px(f));
      this.you = crowd.lifter && px(crowd.lifter);
    }
    this.lane = this.you && this.widen(dt, around(this.you, headOf(this.you) * 1.25));
    if (this.said) {
      this.left -= dt;
      const f = this.all.get(this.who);
      if (this.left <= 0 || !f) this.clear();
      else {
        this.said.classList.toggle('off', this.left < 0.25);
        this.tail.classList.toggle('off', this.left < 0.25);
        this.place(dt, f);
      }
    }
    if (quiet && !this.said) this.beckon(dt);
    else this.still = 0;
    const f = this.said ? undefined : this.all.get(thinks ?? (this.still > DOTS.first ? this.keen : ''));
    this.dots.hidden = !f;
    if (f) this.dots.style.transform = `translate3d(${f.x.toFixed(1)}px, ${(f.y - headOf(f) - 7).toFixed(1)}px, 0)`;
  }

  /** Grows at once and shrinks slowly. */
  private widen(dt: number, now: Box): Box {
    const old = this.lane ?? now;
    const k = Math.exp(-0.45 * dt);
    const x = Math.min(now.x, now.x + (old.x - now.x) * k);
    const y = Math.min(now.y, now.y + (old.y - now.y) * k);
    const far = (a: number, b: number): number => Math.max(a, a + (b - a) * k);
    return { x, y, w: far(now.x + now.w, old.x + old.w) - x, h: far(now.y + now.h, old.y + old.h) - y };
  }

  /** Looks for the place where the bubble hides the least, and draws its tip towards the head. */
  private place(dt: number, me: Figure): void {
    const { free, you, at, goal } = this;
    const r = headOf(me);
    if ((this.goal.wait -= dt) <= 0) {
      this.goal.wait = 0.2;
      // What should stay in sight, and how badly.
      const keep: [Box, number][] = [];
      if (you) keep.push([this.lane!, 5], [{ x: you.x - you.tall * 0.14, y: you.y, w: you.tall * 0.28, h: you.tall * 0.5 }, 0.5]);
      for (const [who, g] of this.all) if (who !== this.who) keep.push([around(g, headOf(g)), 4]);
      for (const e of this.touch.parentElement!.querySelectorAll('.page:not(.out) > :is(.me, .first)')) keep.push([placeOf(e), 8]);
      const old = { ...goal };
      let least = Infinity;
      for (const size of at.fresh ? this.sizes : [this.size]) {
        const { w, h } = size;
        const [x0, x1] = [free.x + EDGE, free.x + free.w - EDGE - w];
        const [y0, y1] = [free.y + 2, free.y + free.h - 4 - h];
        const weigh = (x: number, y: number, dear: number): void => {
          // Where there is no room at all it takes what it gets.
          let cost = dear + Math.max(0, y0 - y, y - y1) * 100;
          for (const [box, weight] of keep) cost += shared({ x, y, w, h }, box) * weight;
          // It stays where it is unless somewhere else is a good deal better.
          if (!at.fresh) cost += Math.hypot(x - old.x, y - old.y) * 9;
          if (cost >= least) return;
          least = cost;
          this.size = size;
          goal.x = x;
          goal.y = y;
        };
        for (const up of UP)
          for (const aside of ASIDE) {
            const x = clamp(me.x - w / 2 + aside, x0, Math.max(x0, x1));
            const far = up * 7 + Math.abs(x + w / 2 - me.x) * 5;
            weigh(x, me.y - r - GAP - up - h, far);
            weigh(x, me.y + r + GAP + up, far + UNDER);
          }
        for (const x of [me.x + r + GAP * 2, me.x - r - GAP * 2 - w])
          for (const part of [0.5, 0.3, 0.7])
            if (x >= x0 && x <= x1) weigh(x, clamp(me.y - h * part, y0, Math.max(y0, y1)), BESIDE + Math.abs(part - 0.5) * 60);
      }
      if (at.fresh) {
        this.said!.querySelector('p')!.style.width = `${this.size.line}px`;
        this.said!.style.visibility = this.tail.style.visibility = '';
      }
    }
    const { w, h } = this.size;
    const go = at.fresh ? 1 : 1 - Math.exp(-7 * dt);
    at.fresh = false;
    at.x += (goal.x - at.x) * go;
    at.y += (goal.y - at.y) * go;
    this.said!.style.transform = `translate3d(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px, 0)`;
    // From the edge next to the head to right before the head.
    const beside = me.y > at.y + 6 && me.y < at.y + h - 6 && (me.x < at.x || me.x > at.x + w);
    const x = beside ? (me.x < at.x ? at.x + 5 : at.x + w - 5) : clamp(me.x, at.x + 20, at.x + w - 20);
    const y = beside ? clamp(me.y, at.y + 20, at.y + h - 20) : at.y + h / 2 < me.y ? at.y + h - 5 : at.y + 5;
    const far = Math.hypot(me.x - x, me.y - y);
    const long = Math.max(8, far - r - 3);
    const turn = Math.atan2(-(me.x - x), me.y - y);
    this.tail.style.height = `${long.toFixed(1)}px`;
    this.tail.style.transform = `translate3d(${(x - 9).toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${turn.toFixed(3)}rad)`;
  }

  /** Three dots over the head of somebody who has something to say that the player has never heard. */
  private beckon(dt: number): void {
    const { all, you, free } = this;
    this.still = all.size ? this.still + dt : 0;
    this.keenFor += dt;
    const room = (n: string): boolean => {
      const f = all.get(n);
      return !!f && this.sees(n) && f.y > free.y + 34 && (!you || Math.abs(f.x - you.x) > you.tall * 0.12);
    };
    if (this.still > DOTS.first && (!this.keen || this.keenFor > DOTS.turn || !room(this.keen))) {
      const names = [...all.keys()].filter((n) => room(n) && this.news(n));
      this.keen = names[(names.indexOf(this.last) + 1) % names.length] ?? '';
      this.last = this.keen || this.last;
      this.keenFor = 0;
      if (this.keen) {
        this.dots.classList.remove('pop');
        void this.dots.offsetWidth;
        this.dots.classList.add('pop');
      }
    }
  }
}
