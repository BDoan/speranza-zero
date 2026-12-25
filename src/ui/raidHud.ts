import { buzz, options } from '../config/tuning';
import { Input, STICK } from '../controls/input';
import { HudState, Marker } from '../engine/hud';
import { LifterProfile } from '../types/game';
import { clock, el, Live, money } from './dom';
import { icon, stamp } from './icons';
import { forgetPads, loadPads, PADS, PadId, Pads, PAD_NAME, Preset, savePads, Shape, shapeOf, SIZE, standard } from './layout';

type HitKind = 'hit' | 'weak' | 'shield' | 'plate' | 'kill';

const CREAM = '#f3ead6';
const INK = 'rgba(8,13,14,.55)';
const ORANGE = '#ff7a36';
const TEAL = '#5cc9c2';
const YELLOW = '#ffc845';
const RED = '#ff4a3d';
const GREEN = '#a5d977';
const TEAM = { warden: '#ffb59b', hostile: '#ff9c86', neutral: '#ffe2a0', player: CREAM } as Record<string, string>;
const MARK: Record<HitKind, string> = { hit: '#ffffff', weak: YELLOW, shield: '#8fd8ff', plate: '#b9b6ad', kill: RED };
const FACE = '"Barlow Condensed", "Arial Narrow", sans-serif';

/** The raid screen: few buttons for the thumbs, everything else drawn thinly on top of the valley. */
export class RaidHud {
  public readonly root = el('div.raid', { hidden: true });
  /** Sheets are put in here, above the buttons. */
  public readonly sheets = el('div.sheets');
  private layer = el('div.pads');
  private canvas = el('canvas.over') as unknown as HTMLCanvasElement;
  private g = this.canvas.getContext('2d')!;
  private pads = {} as Record<PadId, Live>;
  private place!: Pads;
  private shape: Shape = 'inner';
  private w = 0;
  private h = 0;
  private dpr = 1;
  private scope = new Live(el('div.scope'));
  private vitals = {
    hp: new Live(el('i')),
    lag: new Live(el('i.lag')),
    shield: new Live(el('i')),
    n: new Live(el('b')),
    chips: new Live(el('div.chips'))
  };
  private vitalsBox = el('div.vitals');
  private lagHp = 1;
  private top = { box: el('div.top'), time: new Live(el('div.time')), goal: new Live(el('div.goal')), foe: new Live(el('div.foe')), foeName: new Live(el('span')), foeHp: new Live(el('i')), foeShield: new Live(el('i.s')) };
  private work = { box: new Live(el('div.work')), label: new Live(el('span')), bar: new Live(el('i')) };
  private title = { box: new Live(el('div.title')), a: new Live(el('b')), b: new Live(el('span')) };
  private gain = new Live(el('div.gain'));
  private hint = new Live(el('div.hintline'));
  private hints: string[] = [];
  private hintAge = 0;
  private feedBox = el('div.feed');
  private ammo = { n: new Live(el('b')), r: new Live(el('small')), ring: null as unknown as Live };
  private useText = new Live(el('span'));
  private useIcon = new Live(el('em'));
  private healText = new Live(el('small'));
  private healIcon = new Live(el('em'));
  private bagText = new Live(el('small'));
  private crouchIcon = new Live(el('em'));
  private mark: { kind: HitKind; age: number } | null = null;
  private time = 0;
  private editing: { chosen: PadId; bar: HTMLElement; done: () => void } | null = null;

  constructor(
    parent: HTMLElement,
    private input: Input
  ) {
    const pad = (id: PadId, ...kids: (Node | string)[]): void => {
      const b = el(`button.pad.${id}`, { 'data-b': id, 'aria-label': PAD_NAME[id], tabindex: -1 }, ...kids);
      this.pads[id] = new Live(b);
      this.layer.append(b);
    };
    const ico = (name: string): HTMLElement => {
      const e = el('em');
      e.innerHTML = icon(name);
      return e;
    };
    pad('fire', ico('fire'));
    pad('aim', ico('aim'));
    const ring = el('span.ring');
    ring.innerHTML = '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="29.500"/><circle class="v" cx="32" cy="32" r="29.500" pathLength="100"/></svg>';
    this.ammo.ring = new Live(ring.querySelector('.v') as unknown as HTMLElement);
    pad('reload', ring, this.ammo.n.e, this.ammo.r.e);
    pad('crouch', this.crouchIcon.e);
    pad('roll', ico('roll'));
    pad('heal', this.healIcon.e, this.healText.e);
    pad('use', this.useIcon.e, this.useText.e);
    pad('talk', ico('talk'));
    pad('bag', ico('pack'), this.bagText.e);
    pad('menu', ico('pause'));

    this.vitalsBox.append(el('div.bar.shield', {}, this.vitals.shield.e), el('div.bar.hp', {}, this.vitals.lag.e, this.vitals.hp.e, this.vitals.n.e), this.vitals.chips.e);
    this.top.foe.e.append(this.top.foeName.e, el('div.bar', {}, this.top.foeHp.e), el('div.bar.shield', {}, this.top.foeShield.e));
    this.top.box.append(this.top.time.e, this.top.goal.e, this.top.foe.e);
    this.work.box.e.append(this.work.label.e, el('div.bar', {}, this.work.bar.e));
    this.title.box.e.append(this.title.a.e, this.title.b.e);
    this.root.append(this.scope.e, this.canvas, this.vitalsBox, this.top.box, this.feedBox, this.gain.e, this.title.box.e, this.hint.e, this.work.box.e, this.layer, this.sheets);
    parent.append(this.root);
    input.attach(this.layer);
    this.layer.addEventListener('pointerdown', (e) => this.editDown(e));
    this.fit();
  }

  public show(on: boolean): void {
    this.root.hidden = !on;
    if (on) {
      this.fit(true);
      this.lagHp = 1;
      this.mark = null;
      this.feedBox.replaceChildren();
    }
  }

  // ------------------------------------------------------------------ places

  /** Puts the buttons where they belong on this screen. */
  public fit(again = false): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (!again && w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.shape = shapeOf(w, h);
    this.root.dataset.shape = this.shape;
    this.place = loadPads(this.shape, w, h);
    this.placePads();
  }

  private placePads(): void {
    this.layer.style.setProperty('--solid', String(this.place.solid));
    for (const id of PADS) {
      const s = this.place.spots[id];
      const e = this.pads[id].e;
      e.style.left = `${s.x * 100}%`;
      e.style.top = `${s.y * 100}%`;
      e.style.setProperty('--d', `${(SIZE[id] * s.s).toFixed(1)}px`);
    }
  }

  /** Lets the player drag the buttons about. */
  public edit(done: () => void): void {
    this.endEdit();
    const wasHidden = this.root.hidden;
    this.root.hidden = false;
    this.fit(true);
    this.root.classList.add('editing');
    const act = (label: string, fn: () => void, cls = ''): HTMLElement => el(`button.key${cls}`, { click: fn, 'aria-label': label }, label);
    const size = (k: number): void => {
      const s = this.place.spots[this.editing!.chosen];
      s.s = Math.max(0.6, Math.min(1.8, s.s * k));
      this.placePads();
      buzz(8);
    };
    const preset = (p: Preset): void => {
      this.place = standard(this.shape, this.w, this.h, p);
      this.placePads();
      buzz(12);
    };
    const bar = el(
      'div.editbar',
      {},
      el('p', {}, 'Drag a button to move it.'),
      el('div.row', {}, el('span.name', {}, 'FIRE'), act('−', () => size(1 / 1.08), '.sq'), act('+', () => size(1.08), '.sq'), el('span.gap'), act('PALER', () => this.solid(-0.12)), act('BOLDER', () => this.solid(0.12))),
      el('div.row', {}, act('STANDARD', () => preset('normal')), act('BIG', () => preset('big')), act('CLAW', () => preset('claw')), el('span.gap'), act('DONE', () => {
        savePads(this.shape, this.place);
        this.endEdit();
        if (wasHidden) this.root.hidden = true;
        done();
      }, '.go'))
    );
    this.root.append(bar);
    this.editing = { chosen: 'fire', bar, done };
    this.choose('fire');
  }

  /** Back to the standard places on this screen. */
  public forget(): void {
    forgetPads(this.shape);
    this.fit(true);
  }

  private solid(d: number): void {
    this.place.solid = Math.max(0.25, Math.min(1, this.place.solid + d));
    this.placePads();
  }

  private choose(id: PadId): void {
    if (!this.editing) return;
    this.editing.chosen = id;
    for (const p of PADS) this.pads[p].e.classList.toggle('chosen', p === id);
    this.editing.bar.querySelector('.name')!.textContent = PAD_NAME[id];
  }

  private editDown(e: PointerEvent): void {
    if (!this.editing) return;
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-b]');
    if (!b) return;
    e.preventDefault();
    const id = b.dataset.b as PadId;
    this.choose(id);
    const s = this.place.spots[id];
    const ox = e.clientX - s.x * this.w;
    const oy = e.clientY - s.y * this.h;
    const r = (SIZE[id] * s.s) / 2;
    const move = (m: PointerEvent): void => {
      if (m.pointerId !== e.pointerId) return;
      s.x = Math.max(r, Math.min(this.w - r, m.clientX - ox)) / this.w;
      s.y = Math.max(r, Math.min(this.h - r, m.clientY - oy)) / this.h;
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
    this.root.classList.remove('editing');
    for (const p of PADS) this.pads[p].e.classList.remove('chosen');
  }

  // ------------------------------------------------------------------ messages

  public hit(kind: HitKind): void {
    if (this.mark && this.mark.kind === 'kill' && kind !== 'kill' && this.mark.age < 0.25) return;
    this.mark = { kind, age: 0 };
    if (kind === 'kill') buzz([18, 30, 26]);
  }

  public feed(text: string, kind: 'info' | 'good' | 'bad' = 'info'): void {
    const line = el(`div.${kind}`, {}, text);
    this.feedBox.append(line);
    while (this.feedBox.children.length > 3) this.feedBox.firstElementChild!.remove();
    setTimeout(() => line.classList.add('out'), 4600);
    setTimeout(() => line.remove(), 5200);
  }

  /** Shows a new player what the thumbs do, one line after the other, while the lift goes down. */
  public tips(p: LifterProfile): void {
    const touch = window.matchMedia('(pointer: coarse)').matches || this.input.usingTouch;
    const side = options.leftHanded ? ['RIGHT', 'LEFT'] : ['LEFT', 'RIGHT'];
    const first = p.raidsCompleted + p.raidsKia === 0;
    const second = p.raidsCompleted + p.raidsKia === 1;
    this.hints = !touch
      ? []
      : first
        ? [`${side[0]} THUMB: walk. Push it all the way up to sprint.`, `${side[1]} THUMB: look around. You can also drag on FIRE.`, 'AIM: one tap to aim, one more to stop.', 'They hear shots and running. Crouch to be quiet.']
        : second
          ? ['Yellow arrows: something is noticing you. Red: it has seen you.', 'Shoot the glowing parts of machines.', 'Lead machines to other lifters. They fight each other.']
          : [];
    this.hintAge = 0;
  }

  // ------------------------------------------------------------------ every frame

  public update(h: HudState, dt: number): void {
    this.time += dt;
    const c = this.input.controls;
    const on = h.phase === 'raid';
    this.root.dataset.phase = h.phase;
    const V = this.vitals;
    if (h.hp > this.lagHp) this.lagHp = h.hp;
    else this.lagHp += (h.hp - this.lagHp) * (1 - Math.exp(-2.6 * dt));
    V.hp.style('transform', `scaleX(${Math.max(0, h.hp).toFixed(3)})`);
    V.lag.style('transform', `scaleX(${Math.max(0, this.lagHp).toFixed(3)})`);
    V.shield.style('transform', `scaleX(${Math.max(0, h.shield).toFixed(3)})`);
    V.hp.cls('low', h.hp < 0.35);
    V.n.text(String(Math.max(0, Math.ceil(h.hp * 100))));
    V.chips.html(
      (h.bleed > 0 ? `<span class="bad">${icon('drop')}${h.bleed > 1 ? 'BLEEDING BADLY' : 'BLEEDING'}</span>` : '') +
        (h.leg ? `<span class="warn">${icon('bone')}LEG</span>` : '') +
        (h.frost > 35 ? `<span class="${h.frost > 78 ? 'bad' : 'cold'}">${icon('frost')}${h.frost > 78 ? 'FREEZING' : 'COLD'}</span>` : '') +
        (h.hidden ? `<span class="good">${icon('eye')}HIDDEN</span>` : '')
    );
    // Buttons that only show when they do something.
    const P = this.pads;
    P.aim.cls('on', c.aim);
    P.crouch.cls('on', h.crouched);
    this.crouchIcon.html(icon(h.crouched ? 'stand' : 'crouch'));
    P.heal.cls('off', !h.med || !on);
    P.heal.cls('urgent', !!h.med?.urgent);
    if (h.med) {
      this.healIcon.html(icon(h.med.id === 'shieldCell' ? 'shield' : h.med.id === 'splint' ? 'bone' : h.med.id === 'medkit' ? 'heal' : 'drop'));
      this.healText.text(`${h.med.n}`);
    }
    P.use.cls('off', !h.prompt || !on);
    if (h.prompt) {
      this.useIcon.html(icon(h.prompt.kind === 'lift' ? 'lift' : h.prompt.kind === 'bag' ? 'pack' : 'case'));
      this.useText.text(h.prompt.label);
    }
    P.talk.cls('off', !h.talk || !on);
    P.bag.cls('full', h.bag.n >= h.bag.cap);
    this.bagText.text(money(h.bag.worth));
    // Ammunition lives on the reload button.
    this.ammo.n.text(h.reload > 0 ? '' : String(h.mag));
    this.ammo.r.text(h.reload > 0 ? 'RELOAD' : String(h.reserve));
    this.ammo.ring.style('stroke-dasharray', `${((h.reload > 0 ? h.reload : h.magCap ? h.mag / h.magCap : 0) * 100).toFixed(1)} 100`);
    P.reload.cls('low', h.reload === 0 && h.mag <= h.magCap * 0.25);
    P.reload.cls('busy', h.reload > 0);

    const T = this.top;
    T.time.text(h.phase === 'raid' ? clock(h.left) : '');
    T.time.cls('hot', h.left < 90);
    T.goal.text(h.goal?.text ?? '');
    T.goal.cls('hot', !!h.goal?.hot);
    T.foe.cls('show', !!h.target);
    if (h.target) {
      T.foeName.text(h.target.name);
      T.foeName.style('color', TEAM[h.target.team] ?? CREAM);
      T.foeHp.style('transform', `scaleX(${h.target.hp.toFixed(3)})`);
      T.foeShield.style('transform', `scaleX(${h.target.shield.toFixed(3)})`);
    }
    this.work.box.cls('show', !!h.task);
    if (h.task) {
      this.work.label.text(h.task.label);
      this.work.bar.style('transform', `scaleX(${h.task.share.toFixed(3)})`);
    }
    const t = h.title;
    const seen = t ? Math.min(1, t.age / 0.9, Math.max(0, (7 - t.age) / 1.2)) : 0;
    this.title.box.style('opacity', seen.toFixed(2));
    if (t) {
      this.title.a.text(t.name);
      this.title.b.text(t.sub);
    }
    if (this.hints.length) {
      this.hintAge += dt;
      const k = Math.floor((this.hintAge - 1.2) / 3.6);
      // The last words stay in place while they fade.
      if (k >= 0 && k < this.hints.length) this.hint.text(this.hints[k]);
      this.hint.cls('show', k >= 0 && k < this.hints.length && (this.hintAge - 1.2) % 3.6 < 3.3);
      if (k >= this.hints.length) this.hints = [];
    } else this.hint.cls('show', false);
    this.gain.cls('show', h.gainAge < 1.5);
    if (h.gainAge < 1.5) this.gain.text(`+${money(h.gained)}`);
    this.scope.cls('show', h.scoped);
    if (this.mark) {
      this.mark.age += dt;
      if (this.mark.age > 0.4) this.mark = null;
    }
    this.draw(h, on);
  }

  // ------------------------------------------------------------------ thin lines on top of the picture

  /** The same line twice: a dark one below makes the light one readable on snow. */
  private line(path: () => void, color: string, width: number): void {
    const g = this.g;
    g.lineWidth = width + 2;
    g.strokeStyle = INK;
    path();
    g.lineWidth = width;
    g.strokeStyle = color;
    path();
  }

  private text(s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center', weight = 600): void {
    const g = this.g;
    g.font = `${weight} ${size}px ${FACE}`;
    g.textAlign = align;
    g.lineWidth = 3;
    g.strokeStyle = INK;
    g.lineJoin = 'round';
    g.strokeText(s, x, y);
    g.fillStyle = color;
    g.fillText(s, x, y);
  }

  private draw(h: HudState, on: boolean): void {
    const g = this.g;
    const w = this.w;
    const H = this.h;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, w, H);
    g.lineCap = 'round';
    if (h.phase === 'dead') return;
    if (h.phase !== 'up') this.thumb();
    if (!on) {
      this.captions(h);
      return;
    }
    this.compass(h);
    this.markers(h);
    this.captions(h);
    const x = w / 2;
    const y = H / 2;
    const small = Math.min(w, H);
    if (!h.scoped) this.crosshair(h, x, y, small);
    this.hitMark(x, y);
    // Where shots came from.
    for (const s of h.hits) {
      const a = Math.max(0, 1 - s.age / 1.5);
      if (!a) continue;
      const r = small * 0.27;
      const at = s.angle - Math.PI / 2;
      const wide = 0.16 + 0.14 * s.hard;
      g.globalAlpha = a;
      g.lineCap = 'butt';
      g.lineWidth = 5 + 5 * s.hard;
      g.strokeStyle = RED;
      g.beginPath();
      g.arc(x, y, r, at - wide, at + wide);
      g.stroke();
      g.globalAlpha = 1;
      g.lineCap = 'round';
    }
    // Eyes that are turning this way.
    for (const n of h.notices) {
      const r = small * 0.2;
      const at = n.angle - Math.PI / 2;
      const px = x + Math.cos(at) * r;
      const py = y + Math.sin(at) * r;
      g.save();
      g.translate(px, py);
      g.rotate(n.angle);
      const s = 7.5;
      const shape = (): void => {
        g.beginPath();
        g.moveTo(0, -s);
        g.lineTo(s * 0.86, s * 0.6);
        g.lineTo(-s * 0.86, s * 0.6);
        g.closePath();
        g.stroke();
      };
      g.globalAlpha = n.fight ? 0.75 : 0.95;
      this.line(shape, n.fight ? RED : YELLOW, 1.6);
      g.beginPath();
      g.rect(-s, s * 0.6 - s * 1.6 * Math.min(1, n.level), s * 2, s * 1.6 * Math.min(1, n.level));
      g.clip();
      g.fillStyle = n.fight ? RED : YELLOW;
      g.beginPath();
      g.moveTo(0, -s);
      g.lineTo(s * 0.86, s * 0.6);
      g.lineTo(-s * 0.86, s * 0.6);
      g.fill();
      g.restore();
    }
    for (const b of h.grenades) {
      const r = small * 0.16;
      const at = b.angle - Math.PI / 2;
      const px = x + Math.cos(at) * r;
      const py = y + Math.sin(at) * r;
      const beat = Math.sin(this.time * (b.left < 1 ? 26 : 14)) > 0;
      g.fillStyle = beat ? RED : 'rgba(20,12,10,.75)';
      g.beginPath();
      g.arc(px, py, 15, 0, 7);
      g.fill();
      g.strokeStyle = CREAM;
      stamp(g, 'blast', px, py, 19, '#ffd9b0');
    }
  }

  private thumb(): void {
    if (!this.input.usingTouch) return;
    const g = this.g;
    const s = this.input.stick;
    if (!s.active) return;
    g.globalAlpha = 0.8;
    this.line(() => {
      g.beginPath();
      g.arc(s.ox, s.oy, STICK, 0, 7);
      g.stroke();
    }, 'rgba(243,234,214,.5)', 1.5);
    const d = Math.hypot(s.dx, s.dy);
    const sprint = this.input.controls.sprint;
    g.fillStyle = sprint ? 'rgba(255,122,54,.85)' : 'rgba(243,234,214,.62)';
    g.beginPath();
    g.arc(s.ox + s.dx, s.oy + s.dy, 23, 0, 7);
    g.fill();
    if (d > STICK * 0.55 && s.dy < 0) {
      // An arrow at the top: push here to sprint.
      g.strokeStyle = sprint ? ORANGE : 'rgba(243,234,214,.55)';
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(s.ox - 8, s.oy - STICK - 9);
      g.lineTo(s.ox, s.oy - STICK - 17);
      g.lineTo(s.ox + 8, s.oy - STICK - 9);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  private crosshair(h: HudState, x: number, y: number, small: number): void {
    const g = this.g;
    void small;
    const gap = Math.max(4, Math.min(this.h * 0.2, h.spread * (this.h / 2)));
    const long = 7 + 3 * (1 - h.aim);
    const color = h.on ? ORANGE : CREAM;
    g.globalAlpha = h.reload > 0 || h.task ? 0.35 : 0.95;
    this.line(() => {
      g.beginPath();
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1]] as const) {
        g.moveTo(x + a * gap, y + b * gap);
        g.lineTo(x + a * (gap + long), y + b * (gap + long));
      }
      if (h.aim < 0.5) {
        g.moveTo(x, y - gap);
        g.lineTo(x, y - gap - long);
      }
      g.stroke();
    }, color, 2);
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, 1.7, 0, 7);
    g.fill();
    if (h.reload > 0) {
      g.globalAlpha = 0.9;
      this.line(() => {
        g.beginPath();
        g.arc(x, y, 21, -Math.PI / 2, -Math.PI / 2 + h.reload * Math.PI * 2);
        g.stroke();
      }, CREAM, 3);
    }
    g.globalAlpha = 1;
  }

  private hitMark(x: number, y: number): void {
    const m = this.mark;
    if (!m) return;
    const g = this.g;
    const big = m.kind === 'kill' ? 1.65 : m.kind === 'weak' ? 1.25 : 1;
    const long = m.kind === 'kill' ? 0.4 : 0.22;
    const k = m.age / long;
    if (k > 1) return;
    const a = 7 * big + 5 * k;
    const b = a + 8 * big;
    g.globalAlpha = 1 - k * k;
    this.line(() => {
      g.beginPath();
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        g.moveTo(x + sx * a * 0.72, y + sy * a * 0.72);
        g.lineTo(x + sx * b * 0.72, y + sy * b * 0.72);
      }
      g.stroke();
    }, MARK[m.kind], m.kind === 'kill' ? 3 : 2.2);
    g.globalAlpha = 1;
  }

  private compass(h: HudState): void {
    const g = this.g;
    const tall = this.shape === 'tall';
    const x = this.w / 2;
    const y = tall ? 92 : 18;
    const half = tall ? this.w * 0.42 : Math.min(180, this.w * 0.22);
    const view = 1.15;
    const heading = -h.yaw;
    g.save();
    g.beginPath();
    g.rect(x - half - 12, y - 18, half * 2 + 24, 56);
    g.clip();
    const fade = (d: number): number => Math.max(0, Math.min(1, (1 - Math.abs(d)) * 3.2));
    for (let i = 0; i < 24; i++) {
      let a = (i * Math.PI) / 12 - heading;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      const k = a / view;
      if (Math.abs(k) > 1) continue;
      const px = x + k * half;
      g.globalAlpha = fade(k) * 0.9;
      if (i % 6 === 0) this.text('NESW'[i / 6], px, y + 6, 17, i === 0 ? ORANGE : CREAM, 'center', 700);
      else {
        this.line(() => {
          g.beginPath();
          g.moveTo(px, y - 2);
          g.lineTo(px, y + (i % 3 === 0 ? 5 : 2));
          g.stroke();
        }, 'rgba(243,234,214,.75)', 1.4);
      }
    }
    g.globalAlpha = 1;
    // A notch that says "you look here".
    g.fillStyle = CREAM;
    g.beginPath();
    g.moveTo(x, y + 13);
    g.lineTo(x - 5, y + 19);
    g.lineTo(x + 5, y + 19);
    g.fill();
    for (const m of [...h.markers].sort((a, b) => b.dist - a.dist)) {
      const k = Math.max(-1, Math.min(1, m.angle / view));
      const px = x + k * half;
      const color = this.markColor(m);
      const at = y + 1;
      g.fillStyle = 'rgba(10,17,18,.8)';
      g.beginPath();
      g.arc(px, at, 10.5, 0, 7);
      g.fill();
      g.strokeStyle = color;
      stamp(g, m.kind === 'pod' ? 'case' : 'lift', px, at, 16, g.strokeStyle as string);
    }
    g.restore();
  }

  private markColor(m: Marker): string {
    return m.kind === 'pod' ? YELLOW : m.kind === 'liftopen' ? GREEN : m.kind === 'liftcoming' ? ORANGE : m.text === 'GONE' ? '#8d938c' : TEAL;
  }

  private markers(h: HudState): void {
    const g = this.g;
    for (const m of h.markers) {
      if (!m.screen) continue;
      const x = m.screen.x * this.w;
      const y = m.screen.y * this.h;
      if (y < 70 || y > this.h - 20 || x < 10 || x > this.w - 10) continue;
      const near = m.kind !== 'pod' && m.dist < 6;
      if (near) continue;
      g.globalAlpha = h.aim > 0.5 ? 0.22 : m.kind === 'lift' ? 0.7 : 1;
      const color = this.markColor(m);
      g.fillStyle = 'rgba(10,17,18,.62)';
      g.beginPath();
      g.arc(x, y, 12, 0, 7);
      g.fill();
      g.strokeStyle = color;
      stamp(g, m.kind === 'pod' ? 'case' : 'lift', x, y, 17, g.strokeStyle as string);
      this.text(`${m.kind === 'pod' ? 'POD' : m.name}  ${Math.round(m.dist)} m`, x, y + 27, 13, color);
      if (m.text) this.text(m.text, x, y - 17, 13, color, 'center', 700);
      g.globalAlpha = 1;
    }
  }

  private captions(h: HudState): void {
    let low = this.h * 0.74;
    const said: { x: number; y: number; half: number }[] = [];
    for (const c of h.captions) {
      const g = this.g;
      g.globalAlpha = Math.min(1, c.left * 2.5);
      const color = TEAM[c.team] ?? CREAM;
      if (c.screen && c.screen.x > 0.04 && c.screen.x < 0.96 && c.screen.y > 0.1) {
        const x = Math.max(70, Math.min(this.w - 70, c.screen.x * this.w));
        let y = c.screen.y * this.h - 6;
        // Two people side by side: one line goes above the other.
        const half = c.text.length * 3.8 + 8;
        for (const o of said) if (Math.abs(o.x - x) < o.half + half && Math.abs(o.y - y) < 35) y = o.y - 36;
        said.push({ x, y, half });
        this.text(c.name.toUpperCase(), x, y - 16, 11, color, 'center', 700);
        this.text(c.text, x, y, 15, CREAM);
      } else {
        this.text(`${c.name.toUpperCase()}:  ${c.text}`, this.w / 2, low, 15, c.team === 'player' ? CREAM : color);
        low -= 20;
      }
      g.globalAlpha = 1;
    }
  }
}
