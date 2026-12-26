import { buzz, options } from '../../config/tuning';
import { HudState } from '../../engine/hud';
import { el, Live, money, roundsLeft } from '../dom';
import { icon, reachIcon } from '../icons';
import { forgetPads, halfOf, loadPads, PADS, PadId, Pads, PAD_NAME, Preset, savePads, Shape, SIZE, standard } from '../layout';
import { replay } from '../motion';
import { ui } from '../scale';

export const MED_ICON: Record<string, string> = { shieldCell: 'cell', splint: 'bone', medkit: 'heal', bandage: 'bandage', tourniquet: 'strap' };

/** The buttons for the thumbs. The player can drag each to another place and make it larger or smaller. */
export class PadLayer {
  public readonly root = el('div.pads');
  private pads = {} as Record<PadId, Live>;
  private place!: Pads;
  private shape: Shape = 'inner';
  private w = 0;
  private h = 0;
  private ammo = { n: new Live(el('b')), r: new Live(el('small')), ring: null as unknown as Live };
  private gun = el('img.gun', { alt: '', hidden: true }) as HTMLImageElement;
  private use = { icon: new Live(el('em')), text: new Live(el('span')) };
  private heal = { icon: new Live(el('em')), n: new Live(el('small')) };
  private toss = { icon: el('em'), thing: el('img', { alt: '', hidden: true }) as HTMLImageElement, n: new Live(el('small')) };
  private hit = { icon: el('em'), thing: el('img', { alt: '', hidden: true }) as HTMLImageElement };
  /** There is something to throw in this raid, and there is a gun on the back. */
  private armed = false;
  private slung = false;
  private other = el('img', { alt: '', hidden: true }) as HTMLImageElement;
  private worth = new Live(el('small'));
  private crouch = new Live(el('em'));
  private roll = new Live(el('em'));
  private editing: { chosen: PadId; bar: HTMLElement } | null = null;

  /** `frame` is the raid screen; the editor's bar goes on it. */
  constructor(private frame: HTMLElement) {
    const pad = (id: PadId, ...kids: (Node | string)[]): void => {
      const b = el(`button.pad.${id}`, { 'data-b': id, 'aria-label': PAD_NAME[id], tabindex: -1, style: `--n:${PADS.indexOf(id)}` }, ...kids);
      this.pads[id] = new Live(b);
      this.root.append(b);
    };
    const ico = (name: string): HTMLElement => {
      const e = el('em');
      e.innerHTML = icon(name);
      return e;
    };
    pad('fire', ico('round'));
    pad('aim', ico('aim'));
    this.hit.icon.innerHTML = icon('hit');
    pad('hit', this.hit.icon, this.hit.thing);
    const ring = el('span.ring');
    ring.innerHTML = '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="29.500"/><circle class="v" cx="32" cy="32" r="29.500" pathLength="100"/></svg>';
    this.ammo.ring = new Live(ring.querySelector('.v') as unknown as HTMLElement);
    pad('reload', this.gun, ring, this.ammo.n.e, this.ammo.r.e);
    pad('crouch', this.crouch.e);
    pad('roll', this.roll.e);
    pad('heal', this.heal.icon.e, this.heal.n.e);
    this.toss.icon.innerHTML = icon('toss');
    pad('toss', this.toss.icon, this.toss.thing, this.toss.n.e);
    pad('swap', this.other, ico('swap'));
    pad('use', this.use.icon.e, this.use.text.e);
    pad('talk', ico('talk'));
    pad('map', ico('map'));
    pad('bag', ico('pack'), this.worth.e);
    pad('menu', ico('pause'));
    this.heal.icon.html(icon('bandage'));
    this.use.icon.html(icon('case'));
    this.use.text.text('OPEN');
    this.root.addEventListener('pointerdown', (e) => this.grab(e));
  }

  /** Shows the gun in the hands above its ammunition, and the one on the back on the button that takes it. */
  public arm(url: string, other = ''): void {
    this.gun.src = url;
    this.gun.hidden = !url;
    this.other.src = other;
    this.other.hidden = !other;
  }

  /** Shows on THROW what it throws. Without a picture there is a sign. */
  public carry(url: string): void {
    this.toss.thing.src = url;
    this.toss.thing.hidden = !url;
    this.toss.icon.hidden = !!url;
  }

  /** The same on HIT. */
  public wield(url: string): void {
    this.hit.thing.src = url;
    this.hit.thing.hidden = !url;
    this.hit.icon.hidden = !!url;
  }

  /** Something went into the bag. */
  public packed(): void {
    replay(this.pads.bag.e, 'took');
  }

  // ------------------------------------------------------------------ places

  /** Puts the buttons where they belong on this screen. */
  public fit(shape: Shape, w: number, h: number): void {
    this.shape = shape;
    this.w = w;
    this.h = h;
    this.place = loadPads(shape, w, h);
    this.frame.classList.toggle('lefty', options.leftHanded);
    this.put();
  }

  private put(): void {
    this.root.style.setProperty('--solid', String(this.place.solid));
    for (const id of PADS) {
      const s = this.place.spots[id];
      const e = this.pads[id].e;
      e.style.left = `${s.x * 100}%`;
      e.style.top = `${s.y * 100}%`;
      e.style.setProperty('--d', `${(SIZE[id] * s.s).toFixed(1)}px`);
    }
  }

  /** From where to where the middle of the screen is free of buttons between two heights. */
  public gap(top: number, bottom: number): [number, number] {
    let from = 0;
    let to = this.w;
    for (const id of PADS) {
      if ((id === 'toss' && !this.armed) || (id === 'swap' && !this.slung)) continue;
      const s = this.place.spots[id];
      const r = (SIZE[id] * s.s) / 2;
      const y = s.y * this.h;
      if (y + r < top || y - r > bottom) continue;
      const half = halfOf(id, s.s);
      if (s.x > 0.5) to = Math.min(to, s.x * this.w - half);
      else from = Math.max(from, s.x * this.w + half);
    }
    return [from, to];
  }

  /** Back to the standard places on this screen. */
  public forget(): void {
    forgetPads(this.shape);
    this.fit(this.shape, this.w, this.h);
  }

  /** Lets the player drag the buttons about. */
  public edit(done: () => void): void {
    this.endEdit();
    this.fit(this.shape, this.w, this.h);
    this.frame.classList.add('editing');
    const act = (label: string, fn: () => void, cls = '', say = label): HTMLElement => el(`button.key${cls}`, { click: fn, 'aria-label': say }, label);
    const size = (k: number): void => {
      const s = this.place.spots[this.editing!.chosen];
      s.s = Math.max(0.6, Math.min(1.8, s.s * k));
      this.put();
      buzz(8);
    };
    const preset = (p: Preset): void => {
      this.place = standard(this.shape, this.w, this.h, p);
      this.put();
      buzz(12);
    };
    const solid = (d: number): void => {
      this.place.solid = Math.max(0.25, Math.min(1, this.place.solid + d));
      this.put();
    };
    const group = (label: string, ...kids: HTMLElement[]): HTMLElement => el('div.group', {}, el('small', {}, label), el('div', {}, ...kids));
    const bar = el(
      'div.editbar',
      {},
      el('header', {}, el('i.mk'), el('h2', {}, 'MOVE BUTTONS'), act('DONE', () => {
        savePads(this.shape, this.place);
        this.endEdit();
        done();
      }, '.go')),
      el('p', {}, 'Drag a button to its place. Tap one to change its size.'),
      el(
        'div.tools',
        {},
        group('FIRE', act('−', () => size(1 / 1.08), '.sq', 'SMALLER'), act('+', () => size(1.08), '.sq', 'LARGER')),
        group('ALL BUTTONS', act('PALER', () => solid(-0.12)), act('BOLDER', () => solid(0.12))),
        group('LAYOUT', act('STANDARD', () => preset('normal')), act('BIG', () => preset('big')), act('CLAW', () => preset('claw')))
      )
    );
    this.frame.append(bar);
    this.editing = { chosen: 'fire', bar };
    this.choose('fire');
  }

  private choose(id: PadId): void {
    if (!this.editing) return;
    this.editing.chosen = id;
    for (const p of PADS) this.pads[p].e.classList.toggle('chosen', p === id);
    this.editing.bar.querySelector('.group small')!.textContent = PAD_NAME[id];
  }

  private grab(e: PointerEvent): void {
    if (!this.editing) return;
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-b]');
    if (!b) return;
    e.preventDefault();
    const id = b.dataset.b as PadId;
    this.choose(id);
    const s = this.place.spots[id];
    const ox = e.clientX / ui.k - s.x * this.w;
    const oy = e.clientY / ui.k - s.y * this.h;
    const r = (SIZE[id] * s.s) / 2;
    const move = (m: PointerEvent): void => {
      if (m.pointerId !== e.pointerId) return;
      s.x = Math.max(r, Math.min(this.w - r, m.clientX / ui.k - ox)) / this.w;
      s.y = Math.max(r, Math.min(this.h - r, m.clientY / ui.k - oy)) / this.h;
      b.style.left = `${s.x * 100}%`;
      b.style.top = `${s.y * 100}%`;
    };
    const up = (m: PointerEvent): void => {
      if (m.pointerId !== e.pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  private endEdit(): void {
    if (!this.editing) return;
    this.editing.bar.remove();
    this.editing = null;
    this.frame.classList.remove('editing');
    for (const p of PADS) this.pads[p].e.classList.remove('chosen');
  }

  // ------------------------------------------------------------------ every frame

  /** Some buttons only show when they do something. */
  public update(h: HudState, aiming: boolean): void {
    const on = h.phase === 'raid';
    const P = this.pads;
    P.aim.cls('on', aiming);
    P.crouch.cls('on', h.crouched);
    this.crouch.html(icon(h.crouched ? 'stand' : 'crouch'));
    this.roll.html(icon(h.climb ? 'climb' : 'roll'));
    P.roll.cls('climb', h.climb);
    P.heal.cls('off', !h.med || !on);
    P.heal.cls('urgent', !!h.med?.urgent);
    if (h.med) {
      this.heal.icon.html(icon(MED_ICON[h.med.id]));
      this.heal.n.text(String(h.med.n));
    }
    P.hit.cls('off', !on);
    P.hit.cls('dry', h.melee.dry);
    this.armed = !!h.gadget;
    P.toss.cls('off', !h.gadget || !on);
    P.toss.cls('none', !h.gadget?.n);
    if (h.gadget) this.toss.n.text(String(h.gadget.n));
    this.slung = !!h.second;
    P.swap.cls('off', !h.second || !on);
    P.use.cls('off', !h.prompt || !on);
    if (h.prompt) {
      this.use.icon.html(icon(reachIcon(h.prompt.kind)));
      this.use.text.text(h.prompt.label);
    }
    P.talk.cls('off', !h.talk || !on);
    P.bag.cls('full', h.bag.n >= h.bag.cap);
    this.worth.text(money(h.bag.worth));
    // Ammunition lives on the reload button.
    const busy = h.reload > 0;
    this.ammo.n.text(busy ? '' : String(h.mag));
    this.ammo.r.text(busy ? 'RELOAD' : roundsLeft(h.reserve));
    this.ammo.ring.style('stroke-dasharray', `${((busy ? h.reload : h.magCap ? h.mag / h.magCap : 0) * 100).toFixed(1)} 100`);
    P.reload.cls('low', !busy && h.mag <= h.magCap * 0.25);
    P.reload.cls('busy', busy);
  }
}
