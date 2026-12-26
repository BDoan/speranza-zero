import { buzz, options } from '../config/tuning';
import { Input } from '../controls/input';
import { HudState } from '../engine/hud';
import { LifterProfile } from '../types/game';
import { capFor } from './caps';
import { clock, el, Live, money } from './dom';
import { icon } from './icons';
import { Shape, shapeOf } from './layout';
import { ui } from './scale';
import { Cards } from './raid/cards';
import { Compass } from './raid/compass';
import { MeetCard } from './raid/meet';
import { HitKind, Overlay, TEAM } from './raid/overlay';
import { PadLayer } from './raid/pads';
import { Readout } from './raid/readout';
import { Vitals } from './raid/vitals';

/** So much of the screen's width is under the thumb that walks. */
const THUMB = 1 / 6;

/**
 * The raid screen: few buttons for the thumbs, everything else thin or gone until it matters. Compass, clock and the
 * lift on top; what was taken on the left; health at the bottom between the thumbs.
 */
export class RaidHud {
  public readonly root = el('div.raid', { hidden: true });
  /** Sheets are put in here, above the buttons. */
  public readonly sheets = el('div.sheets');
  private pads = new PadLayer(this.root);
  private over: Overlay;
  private compass = new Compass();
  private vitals = new Vitals();
  private cards = new Cards();
  private meet = new MeetCard(this.root);
  private read = new Readout();
  /** Where the picture of a thing to throw comes from, by its key in the armory. */
  public pictureOf: ((key: string) => string | Promise<string>) | null = null;
  private carried = '';
  /** Which of the buttons that not everybody has are there. */
  private slots = '';
  /** What has been explained already. */
  private told = new Set<string>();
  /** Stands over the valley until the browser hands over the mouse. */
  private plate = new Live(el('button.plate'));
  private scope = new Live(el('div.scope'));
  private time = new Live(el('div.time'));
  private foe = { box: new Live(el('div.foe')), name: new Live(el('span')), hp: new Live(el('i')), shield: new Live(el('i.s')) };
  private work = { box: new Live(el('div.work')), label: new Live(el('span')), bar: new Live(el('i')) };
  private title = { box: new Live(el('div.arrival')), a: new Live(el('b')), b: new Live(el('span')) };
  private ride = { box: new Live(el('div.ride')), way: new Live(el('small')), n: new Live(el('b')) };
  private hint = new Live(el('div.hintline'));
  private hints: string[] = [];
  private hintAge = 0;
  private phase = '';
  private shape: Shape = 'inner';
  private w = 0;
  private h = 0;

  constructor(
    parent: HTMLElement,
    private input: Input
  ) {
    this.over = new Overlay(
      input,
      (top, bottom) => this.gap(top, bottom),
      (top, bottom) => this.room(top, bottom)
    );
    this.foe.box.e.append(this.foe.name.e, el('div.bar', {}, this.foe.hp.e), el('div.bar.shield', {}, this.foe.shield.e));
    this.work.box.e.append(this.work.label.e, el('div.bar', {}, this.work.bar.e));
    this.title.box.e.append(el('i.rope'), this.title.a.e, this.title.b.e);
    this.ride.box.e.append(this.ride.way.e, el('div', {}, this.ride.n.e, el('i', {}, 'm')));
    this.root.append(
      this.scope.e,
      this.over.canvas,
      el('div.top', {}, this.compass.root, this.time.e, this.cards.lift.e, this.foe.box.e),
      this.ride.box.e,
      el('div.side', {}, this.cards.place, this.cards.step.e, this.cards.feed),
      this.meet.root,
      this.vitals.root,
      this.cards.pops,
      this.title.box.e,
      this.hint.e,
      this.work.box.e,
      this.read.root,
      this.pads.root,
      this.plate.e,
      this.sheets
    );
    this.plate.e.innerHTML = `${icon('click')}<b>CLICK TO GO ON</b>`;
    this.plate.e.addEventListener('click', () => input.grab());
    parent.append(this.root);
    input.attach(this.pads.root);
    this.fit();
  }

  public show(on: boolean): void {
    this.root.hidden = !on;
    if (!on) return;
    this.fit(true);
    this.phase = '';
    this.vitals.reset();
    this.cards.clear();
    this.over.clear();
  }

  /** Measures the screen again and puts everything in its place. */
  public fit(again = false): void {
    const { w, h } = ui;
    if (!again && w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    // As fine as the screen, but no more dots than a drawing of thin lines is worth.
    const dpr = Math.min(Math.min(2, window.devicePixelRatio || 1) * ui.k, Math.max(2, 2560 / w));
    this.shape = shapeOf(w, h);
    this.root.dataset.shape = this.shape;
    this.over.fit(w, h, dpr);
    this.compass.fit(this.shape === 'tall' ? w - 24 : Math.min(372, w * 0.47), dpr);
    this.pads.fit(this.shape, w, h);
    this.meet.fit();
    // What nobody in the picture says stands above the bars of health.
    this.over.foot = this.shape === 'tall' ? h * 0.24 : this.shape === 'wide' ? 80 : 86;
    this.settle();
  }

  /** The points know the buttons round them. */
  private settle(): void {
    this.cards.fit((top, bottom) => (this.shape === 'inner' ? this.gap(top, bottom) : [0, this.w]));
  }

  /** From where to where the screen is free of buttons between two heights. */
  private gap(top: number, bottom: number): [number, number] {
    return ui.device === 'touch' ? this.pads.gap(top, bottom) : [0, this.w];
  }

  /** Where words at the bottom can be read: between the buttons, and not under the thumb that walks. */
  private room(top: number, bottom: number): [number, number] {
    let [from, to] = this.gap(top, bottom);
    if (this.shape === 'tall') return [from, to];
    const thumb = ui.device === 'touch' ? this.w * THUMB : 0;
    // On a low screen the points stand beside the aim, on the side of the buttons.
    const past = this.shape === 'wide' ? 24 : this.w / 2;
    if (options.leftHanded) {
      from = Math.max(from, this.w / 2 - past);
      to = Math.min(to, this.w - thumb);
    } else {
      from = Math.max(from, thumb);
      to = Math.min(to, this.w / 2 + past);
    }
    return [from, to];
  }

  /** Lets the player drag the buttons about. */
  public edit(done: () => void): void {
    const hidden = this.root.hidden;
    this.root.hidden = false;
    this.fit();
    this.pads.edit(() => {
      this.settle();
      this.root.hidden = hidden;
      done();
    });
  }

  /** Back to the standard places on this screen. */
  public forget(): void {
    this.pads.forget();
    this.settle();
  }

  /** The pictures of the gun in the hands and of the one on the back. */
  /** The picture of the gun in the hands. */
  private hand = '';

  public arm(url: string, other = ''): void {
    this.pads.arm(url, other);
    this.read.arm(url, other);
    const changed = !!this.hand && this.hand !== url;
    this.hand = url;
    if (changed) this.once('swap', ui.device === 'touch' ? 'You have more than one gun. Tap the small picture to change.' : `${capFor('swap')} takes the next gun.${ui.device === 'mouse' ? ' So does the wheel of the mouse.' : ''}`);
  }

  /** Explains something the first time it matters. */
  private once(what: string, text: string): void {
    if (this.told.has(what)) return;
    this.told.add(what);
    if (!this.hints.length) this.hintAge = 0;
    this.hints.push(text);
  }

  /** Shows what can be thrown, and says once how that is done. */
  private carry(key: string): void {
    this.carried = key;
    const show = (url: string): void => {
      this.pads.carry(url);
      this.read.carry(url);
    };
    show('');
    if (!key) return;
    void Promise.resolve(this.pictureOf?.(key) ?? '').then((url) => key === this.carried && show(url));
    if (ui.device === 'touch') this.once('toss', 'THROW: hold it and slide to aim, let go to throw.');
  }

  /** Shows what one hits with. */
  private wield(key: string): void {
    this.wielded = key;
    void Promise.resolve(this.pictureOf?.(key) ?? '').then((url) => {
      if (key !== this.wielded) return;
      this.pads.wield(url);
      this.read.wield(url);
    });
  }
  private wielded = '';

  /** The valley waits for the mouse. */
  public wait(on: boolean): void {
    this.plate.cls('show', on);
  }

  // ------------------------------------------------------------------ messages

  public hit(kind: HitKind): void {
    this.over.hit(kind);
    if (kind === 'kill') buzz([18, 30, 26]);
  }

  public feed(text: string, kind: 'info' | 'good' | 'bad' = 'info'): void {
    this.cards.note(text, kind);
  }

  /** Shows a new player what the thumbs do, one line after the other, while the lift goes down. */
  public tips(p: LifterProfile): void {
    const touch = ui.device === 'touch';
    const side = options.leftHanded ? ['RIGHT', 'LEFT'] : ['LEFT', 'RIGHT'];
    const first = p.raidsCompleted + p.raidsKia === 0;
    const second = p.raidsCompleted + p.raidsKia === 1;
    this.hints = !touch
      ? []
      : first
        ? [`${side[0]} THUMB: walk. Push it all the way up to sprint.`, `${side[1]} THUMB: look around. You can also drag on FIRE.`, 'AIM: one tap to aim, one more to stop.', 'They hear shots and running. Crouch to be quiet.']
        : second
          ? ['MAP: the whole valley, floor by floor. Tap it to set a mark.', 'Yellow arrows: something is noticing you. Red: it has seen you.', 'Shoot the glowing parts of machines.', 'Lead machines to other lifters. They fight each other.', 'Run or roll against a low wall to get over it.']
          : [];
    this.hintAge = 0;
    this.read.teach(!touch && p.raidsCompleted + p.raidsKia < 3);
  }

  // ------------------------------------------------------------------ every frame

  public update(h: HudState, dt: number): void {
    if (h.phase !== this.phase) {
      this.phase = h.phase;
      this.root.dataset.phase = h.phase;
    }
    this.vitals.update(h, dt);
    if ((h.gadget?.key ?? '') !== this.carried) this.carry(h.gadget?.key ?? '');
    if (h.melee.key !== this.wielded) this.wield(h.melee.key);
    if (h.melee.dry && h.phase === 'raid') this.once('dry', ui.device === 'touch' ? 'Out of rounds: FIRE and HIT both hit people now. Beaten people have rounds on them.' : `Out of rounds: ${capFor('fire')} and ${capFor('hit')} both hit people now. Beaten people have rounds on them.`);
    const touch = ui.device === 'touch';
    if (touch) this.pads.update(h, this.input.controls.aim);
    else this.read.update(h, !!this.input.controls.toss);
    const slots = `${!!h.gadget} ${!!h.second}`;
    if (slots !== this.slots) {
      this.slots = slots;
      this.settle();
    }
    if (h.news.length && this.cards.news(h.news.splice(0))) (touch ? this.pads : this.read).packed();
    this.cards.update(h, dt);
    this.root.classList.toggle('due', h.goal !== null);
    this.meet.update(h);
    const on = h.phase === 'raid';
    if (on) {
      this.compass.draw(h.yaw, h.markers);
      this.time.text(clock(h.left));
      this.time.cls('hot', h.left < 90);
    }
    this.enemy(h);
    this.work.box.cls('show', !!h.task);
    if (h.task) {
      this.work.label.text(h.task.label);
      this.work.bar.style('transform', `scaleX(${h.task.share.toFixed(3)})`);
    }
    this.travel(h);
    this.tell(dt);
    this.scope.cls('show', h.scoped);
    this.over.draw(h, dt);
    if (this.shape !== 'wide') this.cards.above(this.over.words - 6, this.h / 2);
  }

  private enemy(h: HudState): void {
    const F = this.foe;
    const t = h.target;
    F.box.cls('show', !!t && h.phase === 'raid');
    if (!t) return;
    F.name.text(t.name);
    F.name.style('color', TEAM[t.team]);
    F.hp.style('transform', `scaleX(${t.hp.toFixed(3)})`);
    F.shield.style('transform', `scaleX(${t.shield.toFixed(3)})`);
  }

  /** The cabin: how high it is, and the name of the valley. */
  private travel(h: HudState): void {
    const R = this.ride;
    R.box.cls('show', h.height !== null);
    if (h.height !== null) {
      R.way.text(h.phase === 'up' ? 'GOING UP' : 'GOING DOWN');
      R.n.text(money(h.height));
    }
    const t = h.title;
    this.title.box.cls('show', !!t && t.age > 0.7 && t.age < 6.4);
    if (t) {
      this.title.a.text(t.name);
      this.title.b.text(t.sub);
    }
  }

  private tell(dt: number): void {
    // Under an open sheet nobody would read them.
    if (!this.hints.length || this.root.classList.contains('busy')) return this.hint.cls('show', false);
    this.hintAge += dt;
    const k = Math.floor((this.hintAge - 1.2) / 3.6);
    // The last words stay in place while they fade.
    if (k >= 0 && k < this.hints.length) this.hint.html(this.hints[k]);
    this.hint.cls('show', k >= 0 && k < this.hints.length && (this.hintAge - 1.2) % 3.6 < 3.3);
    if (k >= this.hints.length) this.hints = [];
  }
}
