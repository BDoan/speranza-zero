import { Team } from '../../combat/targets';
import { Input, STICK } from '../../controls/input';
import { Caption, HudState, Marker } from '../../engine/hud';
import { el } from '../dom';
import { reachIcon, stamp } from '../icons';
import { markColor, markIcon } from './compass';
import { AMBER, CREAM, floorArrow, line, ORANGE, RED, STOREY, write } from './ink';

export type HitKind = 'hit' | 'weak' | 'shield' | 'plate' | 'kill';

/** Behind words, because white letters are lost on snow. */
const PLATE = 'rgba(8,14,17,.62)';
const MARK: Record<HitKind, string> = { hit: '#ffffff', weak: AMBER, shield: '#8fd8ff', plate: '#b9b6ad', kill: RED };
export const TEAM: Record<Team, string> = { wardens: '#ffb59b', hostile: '#ff9c86', neutral: '#ffe2a0', works: '#ffd24a', player: CREAM };

/** Thin lines on top of the picture: the aim, where danger is, what is where, who says what. */
export class Overlay {
  public readonly canvas = el('canvas.over') as unknown as HTMLCanvasElement;
  private g = this.canvas.getContext('2d')!;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private time = 0;
  private mark: { kind: HitKind; age: number } | null = null;
  /** The gauge is full: it flashes once. */
  private full = 9;
  private wasFull = false;

  /** How high above the lower edge the words end that belong to nobody in the picture, during a raid. */
  public foot = 60;
  /** Where those words begin. The points under the aim end above them. */
  public words = Infinity;

  /**
   * `gap` says from where to where the screen is free of buttons between two heights, `room` where words at the
   * bottom can be read: not under a thumb either.
   */
  constructor(
    private input: Input,
    private gap: (top: number, bottom: number) => [number, number],
    private room: (top: number, bottom: number) => [number, number]
  ) {}

  public fit(w: number, h: number, dpr: number): void {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }

  public clear(): void {
    this.mark = null;
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  public hit(kind: HitKind): void {
    if (this.mark && this.mark.kind === 'kill' && kind !== 'kill' && this.mark.age < 0.25) return;
    this.mark = { kind, age: 0 };
  }

  public draw(h: HudState, dt: number): void {
    const g = this.g;
    this.time += dt;
    if (this.mark && (this.mark.age += dt) > 0.4) this.mark = null;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    g.lineCap = 'round';
    if (h.phase === 'dead') return this.captions(h);
    if (h.phase !== 'up') this.thumb();
    if (h.phase === 'raid') {
      const x = this.w / 2;
      const y = this.h / 2;
      this.things(h);
      this.markers(h);
      if (!h.scoped) this.crosshair(h, x, y);
      this.gauge(h, x, y, dt);
      this.hitMark(x, y);
      this.danger(h, x, y);
    }
    this.captions(h);
  }

  // ------------------------------------------------------------------ the left thumb

  private thumb(): void {
    const s = this.input.stick;
    if (!s.active) return;
    const g = this.g;
    const sprint = this.input.controls.sprint;
    const d = Math.hypot(s.dx, s.dy);
    line(g, () => {
      g.beginPath();
      g.arc(s.ox, s.oy, STICK, 0, 7);
      g.stroke();
    }, 'rgba(242,239,230,.42)', 1.5);
    if (d > 6) {
      // The side of the ring that is pushed lights up.
      const a = Math.atan2(s.dy, s.dx);
      g.lineWidth = 3;
      g.strokeStyle = sprint ? ORANGE : 'rgba(242,239,230,.85)';
      g.globalAlpha = Math.min(1, d / STICK);
      g.beginPath();
      g.arc(s.ox, s.oy, STICK, a - 0.42, a + 0.42);
      g.stroke();
      g.globalAlpha = 1;
    }
    g.fillStyle = sprint ? 'rgba(255,106,43,.86)' : 'rgba(242,239,230,.6)';
    g.beginPath();
    g.arc(s.ox + s.dx, s.oy + s.dy, 22, 0, 7);
    g.fill();
    if (d > STICK * 0.55 && s.dy < 0) {
      // Push on past this arrow to sprint.
      g.strokeStyle = sprint ? ORANGE : 'rgba(242,239,230,.6)';
      g.lineWidth = 2.5;
      g.beginPath();
      for (const up of sprint ? [9, 16] : [9]) {
        g.moveTo(s.ox - 8, s.oy - STICK - up);
        g.lineTo(s.ox, s.oy - STICK - up - 8);
        g.lineTo(s.ox + 8, s.oy - STICK - up);
      }
      g.stroke();
    }
  }

  // ------------------------------------------------------------------ the aim

  private crosshair(h: HudState, x: number, y: number): void {
    const g = this.g;
    const gap = Math.max(4, Math.min(this.h * 0.2, h.spread * (this.h / 2)));
    const long = 7 + 3 * (1 - h.aim);
    const color = h.on ? ORANGE : CREAM;
    g.globalAlpha = h.reload > 0 || h.task ? 0.35 : 0.95;
    line(g, () => {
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
    g.globalAlpha = 1;
    if (h.reload > 0) {
      line(g, () => {
        g.beginPath();
        g.arc(x, y, 21, -Math.PI / 2, -Math.PI / 2 + h.reload * Math.PI * 2);
        g.stroke();
      }, CREAM, 3);
    } else if (!h.task && h.magCap) this.low(h, x, y + Math.max(h.gauge?.kind === 'rings' ? 54 : 40, Math.min(gap + long + 20, this.h * 0.14)));
  }

  /** A word under the aim before the magazine is empty. */
  private low(h: HudState, x: number, y: number): void {
    const none = h.mag === 0;
    if (h.mag > Math.max(1, h.magCap * 0.2) && !none) return;
    if (h.mag > 0 && h.magCap <= 2) return;
    const dry = h.reserve === 0;
    if (dry && !none) return;
    this.g.globalAlpha = none ? 0.72 + 0.28 * Math.sin(this.time * 9) : 0.85;
    write(this.g, dry ? (h.other ? 'EMPTY: FIRE CHANGES GUNS' : 'OUT OF ROUNDS: FIRE HITS') : 'RELOAD', x, y, 13, none ? RED : AMBER, { wide: true });
    this.g.globalAlpha = 1;
  }

  /** What an unusual gun has built up, round the aim: barrels that turn, a charge, bells in a row. */
  private gauge(h: HudState, x: number, y: number, dt: number): void {
    const v = h.gauge?.v ?? 0;
    const full = v > 0.985;
    if (full && !this.wasFull) this.full = 0;
    this.wasFull = full;
    this.full += dt;
    if (!h.gauge) return;
    const g = this.g;
    const flash = Math.max(0, 1 - this.full / 0.35);
    const r = 32 + 5 * flash;
    if (h.gauge.kind === 'rings') {
      // Three bells below the aim.
      const lit = Math.round(v * 3);
      for (let i = 0; i < 3; i++) {
        const mid = Math.PI / 2 + (1 - i) * 0.52;
        g.globalAlpha = i < lit ? 1 : 0.5;
        line(g, () => {
          g.beginPath();
          g.arc(x, y, r, mid - 0.19, mid + 0.19);
          g.stroke();
        }, i < lit ? (full ? ORANGE : AMBER) : 'rgba(242,239,230,.55)', i < lit ? 4 : 2);
      }
      g.globalAlpha = 1;
      return;
    }
    const from = Math.PI * 0.75;
    const all = Math.PI * 1.5;
    g.globalAlpha = 0.5;
    line(g, () => {
      g.beginPath();
      g.arc(x, y, r, from, from + all);
      g.stroke();
    }, 'rgba(242,239,230,.5)', 1.5);
    g.globalAlpha = 1;
    if (v < 0.02) return;
    g.lineWidth = 3.5;
    g.strokeStyle = full ? ORANGE : CREAM;
    g.beginPath();
    g.arc(x, y, r, from, from + all * v);
    g.stroke();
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
    line(g, () => {
      g.beginPath();
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        g.moveTo(x + sx * a * 0.72, y + sy * a * 0.72);
        g.lineTo(x + sx * b * 0.72, y + sy * b * 0.72);
      }
      g.stroke();
    }, MARK[m.kind], m.kind === 'kill' ? 3 : 2.2);
    g.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ danger, round the aim

  private danger(h: HudState, x: number, y: number): void {
    const g = this.g;
    const small = Math.min(this.w, this.h);
    // Where shots came from: a red blade, thick in its middle.
    for (const s of h.hits) {
      const a = Math.max(0, 1 - s.age / 1.5);
      if (!a) continue;
      const r = small * 0.27;
      const at = s.angle - Math.PI / 2;
      const wide = 0.2 + 0.16 * s.hard;
      const thick = 5 + 7 * s.hard;
      g.globalAlpha = a;
      g.fillStyle = RED;
      g.beginPath();
      g.arc(x, y, r, at - wide, at + wide);
      for (let i = 0; i <= 12; i++) {
        const k = 1 - i / 6;
        const e = r + thick * (1 - k * k);
        g.lineTo(x + Math.cos(at + wide * k) * e, y + Math.sin(at + wide * k) * e);
      }
      g.fill();
      g.globalAlpha = 1;
    }
    // Eyes that are turning this way.
    for (const n of h.notices) {
      const r = small * 0.2;
      const at = n.angle - Math.PI / 2;
      const s = 8;
      const color = n.fight ? RED : AMBER;
      const head = (): void => {
        g.beginPath();
        g.moveTo(0, -s);
        g.lineTo(s * 0.9, s * 0.62);
        g.lineTo(0, s * 0.24);
        g.lineTo(-s * 0.9, s * 0.62);
        g.closePath();
      };
      g.save();
      g.translate(x + Math.cos(at) * r, y + Math.sin(at) * r);
      g.rotate(n.angle);
      g.globalAlpha = n.fight ? 0.8 : 0.95;
      line(g, () => {
        head();
        g.stroke();
      }, color, 1.6);
      const k = Math.min(1, n.level);
      g.beginPath();
      g.rect(-s, s * 0.62 - s * 1.62 * k, s * 2, s * 1.62 * k);
      g.clip();
      head();
      g.fillStyle = color;
      g.fill();
      g.restore();
    }
    for (const b of h.grenades) {
      const r = small * 0.16;
      const at = b.angle - Math.PI / 2;
      const px = x + Math.cos(at) * r;
      const py = y + Math.sin(at) * r;
      const beat = Math.sin(this.time * (b.left < 1 ? 26 : 14)) > 0;
      g.fillStyle = beat ? RED : 'rgba(20,12,10,.78)';
      g.beginPath();
      g.arc(px, py, 15, 0, 7);
      g.fill();
      stamp(g, 'blast', px, py, 19, beat ? '#fff1dc' : '#ffb98a');
    }
  }

  // ------------------------------------------------------------------ things in the valley

  /** Dots on cases that nobody has opened; the one within reach gets a sign. */
  private things(h: HudState): void {
    const g = this.g;
    const now = h.prompt?.screen;
    if (h.aim < 0.5) {
      for (const t of h.things) {
        if (!t.screen) continue;
        const x = t.screen.x * this.w;
        const y = t.screen.y * this.h;
        if (now && Math.hypot(x - now.x * this.w, y - now.y * this.h) < 14) continue;
        g.globalAlpha = Math.min(1, (9 - t.dist) / 2.5);
        g.fillStyle = 'rgba(6,11,14,.55)';
        g.beginPath();
        g.arc(x, y, 5.5, 0, 7);
        g.fill();
        g.fillStyle = CREAM;
        g.beginPath();
        g.arc(x, y, 3, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    if (!now || h.task) return;
    const x = now.x * this.w;
    const y = now.y * this.h;
    const beat = (this.time * 0.8) % 1;
    g.globalAlpha = 0.8 * (1 - beat);
    line(g, () => {
      g.beginPath();
      g.arc(x, y, 13 + 11 * beat, 0, 7);
      g.stroke();
    }, CREAM, 1.5);
    g.globalAlpha = 1;
    g.fillStyle = CREAM;
    g.beginPath();
    g.arc(x, y, 13, 0, 7);
    g.fill();
    stamp(g, reachIcon(h.prompt!.kind), x, y, 17, '#0a0f12');
  }

  private markers(h: HudState): void {
    const g = this.g;
    for (const m of h.markers) {
      if (!m.screen) continue;
      const x = m.screen.x * this.w;
      const y = m.screen.y * this.h;
      if (y < 84 || y > this.h - 60 || x < 10 || x > this.w - 10) continue;
      if (m.kind.startsWith('lift') && m.dist < 6) continue;
      g.globalAlpha = h.aim > 0.5 ? 0.22 : m.kind === 'lift' || m.kind === 'liftgone' ? 0.8 : 1;
      this.sign(m, x, y);
      g.globalAlpha = 1;
    }
  }

  private sign(m: Marker, x: number, y: number): void {
    const g = this.g;
    const color = markColor(m);
    const strong = m.kind === 'liftcoming' || m.kind === 'liftopen';
    g.beginPath();
    g.arc(x, y, 13, 0, 7);
    g.fillStyle = strong ? color : 'rgba(8,14,17,.8)';
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = strong ? 'rgba(8,14,17,.55)' : color;
    g.stroke();
    stamp(g, markIcon(m), x, y, 17, strong ? '#0a0f12' : color);
    const floor = m.up > STOREY ? 1 : m.up < -STOREY ? -1 : 0;
    const text = `${m.name}  ${Math.round(m.dist)} m`;
    write(g, text, x, y + 28, 13.5, color, { weight: 700 });
    if (floor) floorArrow(g, x + 8 + text.length * 2.8, y + 23.5, floor, color);
    if (m.text) write(g, m.text, x, y - 18, 13, color, { wide: true });
  }

  /** What people say, over their heads. Those one cannot see are written at the bottom. */
  private captions(h: HudState): void {
    const g = this.g;
    const said: { x: number; y: number; w: number; h: number }[] = [];
    const rest: Caption[] = [];
    for (const c of h.captions) {
      if (!c.screen || c.screen.x < 0.04 || c.screen.x > 0.96 || c.screen.y < 0.1) {
        rest.push(c);
        continue;
      }
      g.globalAlpha = Math.min(1, c.left * 2.5);
      const lines = split(g, c.text, Math.min(236, this.w * 0.44));
      const wide = Math.max(...lines.map((l) => g.measureText(l).width));
      const tall = lines.length * 17;
      const at = c.screen.x * this.w;
      let y = c.screen.y * this.h - 8;
      // Beside the buttons, not under them.
      const [from, to] = this.gap(y - tall - 20, y + 11);
      const x = Math.max(from + wide / 2 + 14, Math.min(to - wide / 2 - 14, at));
      const tip = Math.max(x - wide / 2, Math.min(x + wide / 2, at));
      // Two people side by side: one line goes above the other.
      for (const o of said) if (Math.abs(o.x - x) < (o.w + wide) / 2 + 20 && y > o.y - o.h - 24 && y - tall < o.y + 6) y = o.y - o.h - 26;
      y = Math.max(y, tall + 30);
      said.push({ x, y, w: wide, h: tall });
      g.fillStyle = PLATE;
      g.beginPath();
      g.roundRect(x - wide / 2 - 9, y - tall - 3, wide + 18, tall + 8, 5);
      g.moveTo(tip - 6, y + 5);
      g.lineTo(tip + 6, y + 5);
      g.lineTo(tip, y + 11);
      g.fill();
      write(g, c.name.toUpperCase(), x, y - tall - 8, 10, TEAM[c.team] ?? CREAM, { wide: true });
      lines.forEach((l, i) => write(g, l, x, y - tall + 13 + i * 17, 16, CREAM));
    }
    this.words = rest.length ? this.voices(rest, h.phase) : Infinity;
    g.globalAlpha = 1;
  }

  /**
   * What the player says, and what comes from somebody who is not in the picture: one block at the bottom, above the
   * bars of health or below the name of the valley. Returns where it begins.
   */
  private voices(all: Caption[], phase: HudState['phase']): number {
    const g = this.g;
    let low = phase === 'raid' ? this.h - this.foot : phase === 'dead' ? this.h * 0.76 : this.h - 20;
    const [from, to] = this.room(low - 44 * all.length, low + 9);
    // Between two thumbs two short lines are better than a long one.
    const max = Math.min(to - from < this.w ? 290 : 420, to - from - 36);
    const said = all.map((c) => split(g, c.team === 'player' ? c.text : `${c.name}: ${c.text}`, max));
    const wide = said.map((lines) => Math.max(...lines.map((l) => g.measureText(l).width)) + 20);
    const half = Math.max(...wide) / 2 + 8;
    const x = Math.max(from + half, Math.min(to - half, this.w / 2));
    all.forEach((c, n) => {
      const lines = said[n];
      const tall = lines.length * 18;
      g.globalAlpha = Math.min(1, c.left * 2.5);
      g.fillStyle = PLATE;
      g.beginPath();
      g.roundRect(x - wide[n] / 2, low - tall + 2, wide[n], tall + 5, 5);
      g.fill();
      lines.reverse().forEach((l, i) => write(g, l, x, low - i * 18, 16, TEAM[c.team] ?? CREAM));
      low -= tall + 9;
    });
    return low + 11;
  }
}

/** Breaks a sentence where it gets too wide, into parts of about the same length. */
function split(g: CanvasRenderingContext2D, text: string, wide: number): string[] {
  g.font = '600 16px "Barlow Condensed", "Arial Narrow", sans-serif';
  const all = g.measureText(text).width;
  if (all <= wide) return [text];
  const goal = all / Math.ceil(all / wide);
  const out: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const more = line ? `${line} ${word}` : word;
    const w = g.measureText(more).width;
    // The word goes where it makes less of a mess.
    if (line && (w > wide || (w > goal && w - goal > goal - g.measureText(line).width))) {
      out.push(line);
      line = word;
    } else line = more;
  }
  out.push(line);
  return out;
}
