import type { HudState, Marker } from '../../engine/hud';
import type { Raid } from '../../engine/raid';
import { el, Live } from '../dom';
import { icon, stamp } from '../icons';
import { markColor, markIcon } from '../raid/compass';
import { AMBER, CREAM, DIM, floorArrow, GREEN, ORANGE, write } from '../raid/ink';
import { placeOf, ui } from '../scale';
import './map.css';
import { House, Land, Storey, storeyAt } from './land';
import { cream, G, paint, Sign, View } from './paint';

/** Pixels at the edge that stay free, and those that the buttons for the floors take. */
const EDGE = 10;
const BAR = 58;
/** Pixels for a metre at most. */
const CLOSEST = 26;
/** A finger that goes further than this pushes the map, a mouse sooner. */
const SLIP = { touch: 9, mouse: 4 };
/** How near to a sign a tap counts as meant for it. */
const NEAR = 20;

const canvas = (cls: string): HTMLCanvasElement => el(`canvas.${cls}`) as unknown as HTMLCanvasElement;
const inside = (h: House, x: number, z: number): boolean => x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1;

/** The map in the hands of the player: it can be pushed about and made larger, and it shows what is going on. */
export class Chart {
  public readonly root = el('div.chart');
  private under = canvas('ground');
  private over = canvas('marks');
  private levels = el('div.levels');
  private me = new Live(el('button.me', { 'aria-label': 'Where I am' }));
  private land: Land | null = null;
  private view: View = { x: 0, z: 0, k: 1 };
  private flight: { from: View; to: View; t: number } | null = null;
  /** The floor that is shown of each house. */
  private shown = new Map<House, Storey>();
  /** The floor that the player is on. */
  private floor: Storey | null = null;
  /** The house whose floors can be picked. */
  private near: House | null = null;
  private buttons = new Map<Storey, Live>();
  private fingers = new Map<number, { x: number; y: number }>();
  private press: { x: number; y: number; t: number; moved: boolean } | null = null;
  private w = 0;
  private h = 0;
  private dpr = 1;
  /** The part of it that no button covers. */
  private free = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private stale = true;
  private signs = 0;
  private last = 0;
  private time = 0;

  constructor(
    private raid: () => Raid | null,
    private click: () => void
  ) {
    this.me.e.innerHTML = icon('aim');
    this.me.e.addEventListener('click', () => this.home());
    this.root.append(this.under, this.over, this.levels, this.me.e);
    this.root.addEventListener('pointerdown', (e) => this.down(e));
    this.root.addEventListener('pointermove', (e) => this.move(e));
    this.root.addEventListener('pointerup', (e) => this.up(e));
    this.root.addEventListener('pointercancel', (e) => this.up(e));
    this.root.addEventListener('wheel', (e) => {
      e.preventDefault();
      const at = this.at(e);
      this.zoom(Math.exp(-Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 100) * 0.24), at.x, at.y);
    });
  }

  /** The map is opened: the house the player is in, or the part of the place where they are. */
  public open(land: Land): void {
    this.land = land;
    this.shown.clear();
    this.fingers.clear();
    this.flight = null;
    this.near = null;
    this.last = performance.now();
    this.fit();
    const raid = this.raid()!;
    const p = raid.player.pos;
    for (const r of land.ropes) r.home = raid.lifts.some((l) => l.name === r.sign);
    const h = land.houses.find((q) => inside(q, p.x, p.z));
    // The floor at the height of the ground, where one comes in.
    for (const q of land.houses) this.shown.set(q, storeyAt(q, 0));
    this.floor = null;
    this.follow(p);
    this.set(h ? this.around(h, true) : this.part(p.z));
  }

  /** The place is long and narrow, a screen is not: as much of it as is still easy to read, at this height of the map. */
  private part(z: number): View {
    const { reach } = this.land!;
    const { x0, y0, x1, y1 } = this.free;
    const whole = this.around(reach, true);
    const k = Math.max(whole.k, Math.min(whole.k * 2, (x1 - x0) / (reach.x1 - reach.x0)));
    const half = (y1 - y0) / k / 2;
    const middle = (reach.z0 + reach.z1) / 2;
    const at = reach.z1 - reach.z0 > half * 2 ? Math.max(reach.z0 + half, Math.min(reach.z1 - half, z)) : middle;
    return { k, x: (reach.x0 + reach.x1 + (this.w - x0 - x1) / k) / 2, z: at + (this.h - y0 - y1) / k / 2 };
  }

  /** Shows the floor that the player comes to, unless they are looking at another one. */
  private follow(p: Raid['player']['pos']): House | undefined {
    const h = this.land!.houses.find((q) => inside(q, p.x, p.z));
    const floor = h ? storeyAt(h, p.y) : null;
    if (h && floor !== this.floor && (!this.floor || this.shown.get(h) === this.floor)) {
      this.shown.set(h, floor!);
      this.stale = true;
    }
    this.floor = floor;
    return h;
  }

  private fit(): void {
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    if (!w || (w === this.w && h === this.h)) return;
    this.w = w;
    this.h = h;
    this.dpr = Math.min(2, window.devicePixelRatio || 1) * ui.k;
    for (const c of [this.under, this.over]) {
      c.width = Math.round(w * this.dpr);
      c.height = Math.round(h * this.dpr);
    }
    // The floors stand on the right, or in a row below on a phone that is held upright.
    const row = getComputedStyle(this.levels).flexDirection.startsWith('row');
    this.free = { x0: EDGE, y0: EDGE, x1: w - (row ? EDGE : BAR), y1: h - (row ? BAR : EDGE) };
    this.set(this.view);
  }

  // ------------------------------------------------------------------ which part of the place

  /** A view that shows all of this, and the name above it. */
  private around(b: { x0: number; z0: number; x1: number; z1: number }, named = false): View {
    const { x0, y0, x1, y1 } = this.free;
    const top = named ? y0 + 42 : y0;
    const k = Math.min(CLOSEST, (x1 - x0) / (b.x1 - b.x0), (y1 - top) / (b.z1 - b.z0));
    return { k, x: (b.x0 + b.x1 + (this.w - x0 - x1) / k) / 2, z: (b.z0 + b.z1 + (this.h - top - y1) / k) / 2 };
  }

  private set(v: View): void {
    const { reach } = this.land!;
    const least = this.around(reach).k * 0.92;
    this.view = {
      k: Math.max(least, Math.min(CLOSEST, v.k)),
      x: Math.max(reach.x0, Math.min(reach.x1, v.x)),
      z: Math.max(reach.z0, Math.min(reach.z1, v.z))
    };
    this.stale = true;
  }

  /** Larger or smaller, while the spot under the finger stays where it is. */
  private zoom(by: number, x: number, y: number): void {
    const { view } = this;
    this.flight = null;
    const spot = this.spot(x, y);
    this.set({ ...view, k: view.k * by });
    const { k } = this.view;
    this.set({ k, x: spot.x - (x - this.w / 2) / k, z: spot.z - (y - this.h / 2) / k });
  }

  private fly(to: View): void {
    this.flight = { from: this.view, to, t: 0 };
  }

  /** To the player, close enough to see the next corner. */
  private home(): void {
    const p = this.raid()!.player.pos;
    const h = this.land?.houses.find((q) => inside(q, p.x, p.z));
    this.click();
    if (h) this.shown.set(h, storeyAt(h, p.y));
    this.fly({ x: p.x, z: p.z, k: Math.max(this.view.k, 9) });
  }

  private spot(x: number, y: number): { x: number; z: number } {
    const { view } = this;
    return { x: view.x + (x - this.w / 2) / view.k, z: view.z + (y - this.h / 2) / view.k };
  }

  private on(x: number, z: number): [number, number] {
    const { view } = this;
    return [(x - view.x) * view.k + this.w / 2, (z - view.z) * view.k + this.h / 2];
  }

  /** Whether something is outside, or on the floor of a house that is shown. */
  private sees(p: { x: number; y: number; z: number }): boolean {
    const h = this.land!.houses.find((q) => inside(q, p.x, p.z));
    return !h || storeyAt(h, p.y) === this.shown.get(h);
  }

  // ------------------------------------------------------------------ fingers and the mouse

  private at(e: MouseEvent): { x: number; y: number } {
    const r = placeOf(this.root);
    return { x: e.clientX / ui.k - r.x, y: e.clientY / ui.k - r.y };
  }

  private down(e: PointerEvent): void {
    if ((e.target as HTMLElement).closest('button') || !this.land || e.button > 0) return;
    e.preventDefault();
    this.root.setPointerCapture(e.pointerId);
    const at = this.at(e);
    this.fingers.set(e.pointerId, at);
    this.flight = null;
    // A second finger makes it a pinch, not a tap.
    this.press = { ...at, t: e.timeStamp, moved: this.fingers.size > 1 };
  }

  private move(e: PointerEvent): void {
    const f = this.fingers.get(e.pointerId);
    if (!f || !this.press) return;
    const at = this.at(e);
    const slip = e.pointerType === 'mouse' ? SLIP.mouse : SLIP.touch;
    if (!this.press.moved && Math.hypot(at.x - this.press.x, at.y - this.press.y) < slip) return;
    this.press.moved = true;
    const { view } = this;
    const other = [...this.fingers].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const was = Math.hypot(f.x - other.x, f.y - other.y);
      const now = Math.hypot(at.x - other.x, at.y - other.y);
      if (was > 10 && now > 10) this.zoom(now / was, (at.x + other.x) / 2, (at.y + other.y) / 2);
      this.set({ ...this.view, x: this.view.x - (at.x - f.x) / 2 / this.view.k, z: this.view.z - (at.y - f.y) / 2 / this.view.k });
    } else this.set({ ...view, x: view.x - (at.x - f.x) / view.k, z: view.z - (at.y - f.y) / view.k });
    this.fingers.set(e.pointerId, at);
  }

  private up(e: PointerEvent): void {
    if (!this.fingers.delete(e.pointerId)) return;
    const p = this.press;
    if (p && !p.moved && e.type === 'pointerup' && e.timeStamp - p.t < 500) this.tap(p.x, p.y);
    if (!this.fingers.size) this.press = null;
  }

  /** Sets the player's own mark, or takes it away. On a sign it snaps to what the sign stands for. */
  private tap(x: number, y: number): void {
    const r = this.raid()!;
    const land = this.land!;
    this.click();
    this.stale = true;
    const off = (p: { x: number; z: number }): number => {
      const [a, b] = this.on(p.x, p.z);
      return Math.hypot(a - x, b - y);
    };
    if (r.mark && off(r.mark) < NEAR) {
      r.mark = null;
      return;
    }
    const signs = [...r.lifts.map((l) => l.center), ...[...r.found, ...r.ammo.all].map((b) => b.pos).filter((q) => this.sees(q))].sort((a, b) => off(a) - off(b));
    if (signs[0] && off(signs[0]) < NEAR) {
      r.mark = signs[0].clone();
      return;
    }
    const s = this.spot(x, y);
    const { reach } = land;
    const h = land.houses.find((q) => inside(q, s.x, s.z));
    s.x = Math.max(reach.x0, Math.min(reach.x1, s.x));
    s.z = Math.max(reach.z0, Math.min(reach.z1, s.z));
    r.mark = r.player.pos.clone().set(s.x, h ? this.shown.get(h)!.y : r.solids.height(s.x, s.z, r.solids.ground(s.x, s.z) + 1), s.z);
  }

  // ------------------------------------------------------------------ floors

  /** Offers the floors of the house nearest to the middle of the map, or to the player as long as the whole place is shown. */
  private pick(p: Raid['player']['pos']): void {
    const { view, w, h } = this;
    const { houses, reach } = this.land!;
    const at = view.k < this.around(reach).k * 1.25 ? p : view;
    const off = (q: House): number => Math.hypot(Math.max(q.x0 - at.x, 0, at.x - q.x1), Math.max(q.z0 - at.z, 0, at.z - q.z1));
    const seen = (q: House): boolean => (q.x1 - view.x) * view.k > -w / 2 && (q.x0 - view.x) * view.k < w / 2 && (q.z1 - view.z) * view.k > -h / 2 && (q.z0 - view.z) * view.k < h / 2;
    const best = houses.filter((q) => q.storeys.length > 1 && seen(q)).sort((a, b) => off(a) - off(b))[0] ?? null;
    if (best === this.near) return;
    this.near = best;
    this.stale = true;
    this.buttons.clear();
    for (const s of best?.storeys ?? []) {
      const b = el('button.level', { 'aria-label': s.name, 'data-level': s.sign }, s.sign);
      b.addEventListener('click', () => {
        this.click();
        this.shown.set(best!, s);
        this.stale = true;
        // From far away one would not see much of it.
        const close = this.around(best!, true);
        if (this.view.k < close.k * 0.6) this.fly(close);
      });
      this.buttons.set(s, new Live(b));
    }
    this.levels.replaceChildren(...[...this.buttons.values()].map((b) => b.e).reverse());
  }

  // ------------------------------------------------------------------ every frame

  public update(): void {
    const r = this.raid();
    const { land } = this;
    if (!r || !land) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    this.fit();
    if (!this.w) return;
    const hall = this.follow(r.player.pos);
    const f = this.flight;
    if (f) {
      f.t = Math.min(1, f.t + dt / 0.38);
      const e = 1 - (1 - f.t) ** 3;
      const mix = (a: number, b: number): number => a + (b - a) * e;
      this.set({ x: mix(f.from.x, f.to.x), z: mix(f.from.z, f.to.z), k: f.from.k * (f.to.k / f.from.k) ** e });
      if (f.t === 1) this.flight = null;
    }
    // Names make room for the lifts, for the pod once it is known, and for the player's mark.
    const signs: Sign[] = [
      ...r.lifts.map((l) => ({ at: l.center, over: 14, under: 42 })),
      ...r.boxes.filter((b) => b.kind === 'pod' && r.found.has(b)).map((b) => ({ at: b.pos, over: 14, under: 28 })),
      ...r.ammo.all.filter((c) => this.sees(c.pos)).map((c) => ({ at: c.pos, over: 9, under: 9 })),
      ...this.fires(r).map((at) => ({ at, over: 10, under: 10 })),
      ...(r.mark ? [{ at: r.mark, over: 28, under: 18 }] : [])
    ];
    // On the way to a house the buttons stay as they are.
    if (!this.flight) this.pick(r.player.pos);
    if (this.stale || signs.length !== this.signs) {
      this.stale = false;
      this.signs = signs.length;
      paint(this.under.getContext('2d')!, land, this.view, this.w, this.h, this.dpr, (q) => this.shown.get(q)!, signs, this.free, this.near);
    }
    this.live(r, hall);
  }

  /** `hall`: the house that the player is in. */
  private live(r: Raid, hall: House | undefined): void {
    const g = this.over.getContext('2d')!;
    const h = r.hud;
    const p = r.player.pos;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    this.trail(g, r);
    const { near } = this;
    const shut = near ? [...r.found].filter((b) => !b.opened && inside(near, b.pos.x, b.pos.z)).map((b) => storeyAt(near, b.pos.y)) : [];
    for (const [s, b] of this.buttons) {
      b.cls('on', this.shown.get(near!) === s);
      b.cls('here', this.floor === s);
      b.cls('left', shut.includes(s));
    }
    for (const f of this.fires(r)) this.fire(g, ...this.on(f.x, f.z));
    for (const c of r.ammo.all) if (this.sees(c.pos)) this.rounds(g, c, ...this.on(c.pos.x, c.pos.z));
    for (const b of r.found) if (this.sees(b.pos)) this.box(g, b, ...this.on(b.pos.x, b.pos.z));
    // The one that matters now lies on top.
    const rank = (m: Marker): number => (m.kind === 'liftgone' ? 0 : m.kind === 'lift' ? 1 : 2);
    for (const m of [...h.markers].sort((a, b) => rank(a) - rank(b))) this.sign(g, m);
    this.player(g, r, hall ? Math.sign(this.floor!.y - this.shown.get(hall)!.y) : 0);
    const [x, y] = this.on(p.x, p.z);
    this.me.cls('away', x < 0 || y < 0 || x > this.w || y > this.h);
  }

  /** The way so far. In a house only what was walked on the floor that is shown. */
  private trail(g: G, r: Raid): void {
    g.beginPath();
    let on = false;
    for (const q of [...r.trail, r.player.pos]) {
      const see = this.sees(q);
      if (see && on) g.lineTo(...this.on(q.x, q.z));
      else if (see) g.moveTo(...this.on(q.x, q.z));
      on = see;
    }
    g.setLineDash([0.1, 5]);
    g.lineCap = 'round';
    g.lineWidth = 2.4;
    g.strokeStyle = cream(0.5);
    g.stroke();
    g.setLineDash([]);
  }

  /** In the cold one looks for a fire. */
  private fires(r: Raid): Raid['player']['pos'][] {
    return r.setup.weather === 'cold_snap' ? r.fires.map((f) => f.p).filter((p) => this.sees(p)) : [];
  }

  private fire(g: G, x: number, y: number): void {
    disc(g, x, y, 9, ORANGE, 'rgba(8,14,17,.7)');
    stamp(g, 'fire', x, y - 0.5, 14, '#0a0f12');
  }

  private box(g: G, b: Raid['boxes'][number], x: number, y: number): void {
    const shut = !b.opened;
    const r = shut ? 8 : 6.5;
    g.globalAlpha = b.empty ? 0.62 : 1;
    disc(g, x, y, r, shut ? AMBER : 'rgba(8,14,17,.86)', shut ? 'rgba(8,14,17,.7)' : b.empty ? DIM : CREAM);
    stamp(g, b.empty ? 'check' : b.kind === 'bag' ? 'pack' : 'case', x, y, r * 1.35, shut ? '#0a0f12' : b.empty ? DIM : CREAM);
    g.globalAlpha = 1;
  }

  /** A crate with rounds. Pale as long as it is empty. */
  private rounds(g: G, c: Raid['ammo']['all'][number], x: number, y: number): void {
    g.globalAlpha = c.ready ? 1 : 0.5;
    disc(g, x, y, 8, 'rgba(8,14,17,.9)', c.ready ? GREEN : DIM);
    stamp(g, 'round', x, y, 11, c.ready ? GREEN : DIM);
    g.globalAlpha = 1;
  }

  /** A lift, a pod, the player's own mark: the same signs as on the compass. */
  private sign(g: G, m: Marker): void {
    const at = m.kind === 'mark' ? this.raid()!.mark! : m.at;
    const [x, y] = this.on(at.x, at.z);
    const color = markColor(m);
    const strong = m.kind === 'liftcoming' || m.kind === 'liftopen';
    if (strong) {
      const beat = (this.time * 0.9) % 1;
      g.globalAlpha = 1 - beat;
      g.strokeStyle = color;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, 12 + 16 * beat, 0, 7);
      g.stroke();
      g.globalAlpha = 1;
    }
    // Pale: it is on another floor than the one that is shown.
    g.globalAlpha = this.sees(at) ? 1 : 0.45;
    if (m.kind === 'mark') {
      pin(g, x, y, color);
    } else {
      disc(g, x, y, 12, strong ? color : 'rgba(8,14,17,.9)', strong ? 'rgba(8,14,17,.6)' : color);
      stamp(g, markIcon(m), x, y, 16, strong ? '#0a0f12' : color);
    }
    const low = m.kind === 'mark' ? 14 : 25;
    const far = `${Math.round(m.dist)} m`;
    if (m.kind.startsWith('lift')) {
      write(g, m.name.replace(/^L/, 'LIFT '), x, y + low, 13.5, color, { weight: 700 });
      write(g, m.text || far, x, y + low + 12.5, 12.5, color, { weight: 700 });
    } else write(g, far, x, y + low, 12.5, color, { weight: 700 });
    g.globalAlpha = 1;
  }

  /** `floor`: up or down from what the map shows to where the player is. */
  private player(g: G, r: Raid, floor: number): void {
    const { pos, yaw } = r.player;
    const [x, y] = this.on(pos.x, pos.z);
    g.save();
    g.translate(x, y);
    g.rotate(-yaw);
    if (!floor) {
      const far = g.createRadialGradient(0, 0, 6, 0, 0, 52);
      far.addColorStop(0, cream(0.42));
      far.addColorStop(1, cream(0));
      g.fillStyle = far;
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, 52, -Math.PI / 2 - 0.62, -Math.PI / 2 + 0.62);
      g.fill();
    }
    g.beginPath();
    g.moveTo(0, -11);
    g.lineTo(8.5, 9);
    g.lineTo(0, 4.5);
    g.lineTo(-8.5, 9);
    g.closePath();
    g.lineJoin = 'round';
    g.lineWidth = 5;
    g.strokeStyle = 'rgba(8,14,17,.9)';
    g.stroke();
    g.fillStyle = floor ? DIM : CREAM;
    g.fill();
    g.restore();
    if (floor) floorArrow(g, x + 16, y, floor, CREAM, 5);
  }
}

/** Its tip is the place. */
function pin(g: G, x: number, y: number, color: string): void {
  g.beginPath();
  g.arc(x, y - 17, 8.5, Math.PI * 0.85, Math.PI * 2.15);
  g.lineTo(x, y);
  g.closePath();
  g.lineJoin = 'round';
  g.lineWidth = 4;
  g.strokeStyle = 'rgba(8,14,17,.85)';
  g.stroke();
  g.fillStyle = color;
  g.fill();
  g.beginPath();
  g.arc(x, y - 17, 3.4, 0, Math.PI * 2);
  g.fillStyle = '#0a0f12';
  g.fill();
}

function disc(g: G, x: number, y: number, r: number, color: string, edge: string): void {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
  g.lineWidth = 1.4;
  g.strokeStyle = edge;
  g.stroke();
}
