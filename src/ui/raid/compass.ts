import { Marker } from '../../engine/hud';
import { el } from '../dom';
import { IconName, stamp } from '../icons';
import { AMBER, CREAM, DIM, floorArrow, GREEN, line, ORANGE, STOREY, TEAL, write } from './ink';

const TALL = 48;
/** Degrees to either side that the strip shows. */
const VIEW = 64;
const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export const markColor = (m: Marker): string => (m.kind === 'mark' ? CREAM : m.kind === 'pod' ? AMBER : m.kind === 'ammo' ? GREEN : m.kind === 'liftopen' ? GREEN : m.kind === 'liftcoming' ? ORANGE : m.kind === 'liftgone' ? DIM : TEAL);
export const markIcon = (m: Marker): IconName => (m.kind === 'mark' ? 'pin' : m.kind === 'pod' ? 'case' : m.kind === 'ammo' ? 'round' : 'lift');

/**
 * The strip at the top of the screen: which way the player looks, where the lifts are and how far. The ticks and
 * letters of the full circle are painted once and only pushed along; the strip is painted again when it has moved.
 */
export class Compass {
  public readonly root = el('div.compass');
  private canvas = el('canvas') as unknown as HTMLCanvasElement;
  private g = this.canvas.getContext('2d')!;
  private circle = document.createElement('canvas');
  private fade: CanvasGradient | null = null;
  private w = 0;
  private dpr = 1;
  private seen = '';

  constructor() {
    this.root.append(this.canvas);
  }

  public fit(w: number, dpr: number): void {
    this.w = Math.round(w);
    this.dpr = dpr;
    this.canvas.width = this.w * dpr;
    this.canvas.height = TALL * dpr;
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${TALL}px`;
    this.fade = this.g.createLinearGradient(0, 0, this.w, 0);
    for (const [at, a] of [[0, 0], [0.2, 1], [0.8, 1], [1, 0]]) this.fade.addColorStop(at, `rgba(0,0,0,${a})`);
    this.seen = '';
    this.paint();
    // The letters may still be on their way.
    void document.fonts?.ready.then(() => {
      this.paint();
      this.seen = '';
    });
  }

  private get step(): number {
    return this.w / (VIEW * 2);
  }

  /** The full circle, with as much again at its end as one look shows. */
  private paint(): void {
    const c = this.circle;
    const deg = this.step;
    c.width = Math.ceil((360 + VIEW * 2) * deg * this.dpr);
    c.height = 28 * this.dpr;
    const g = c.getContext('2d')!;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.lineCap = 'round';
    for (let d = -Math.ceil(VIEW / 5) * 5; d <= 360 + VIEW; d += 5) {
      const a = (d + 720) % 360;
      const x = (d + VIEW) * deg;
      const main = a % 15 === 0;
      line(g, () => {
        g.beginPath();
        g.moveTo(x, 3);
        g.lineTo(x, main ? 8 : 5);
        g.stroke();
      }, main ? 'rgba(242,239,230,.9)' : 'rgba(242,239,230,.5)', main ? 1.6 : 1.2);
      if (a % 90 === 0) write(g, POINTS[a / 45], x, 24, 14, a === 0 ? ORANGE : CREAM, { wide: true });
      else if (a % 45 === 0) write(g, POINTS[a / 45], x, 23, 14, CREAM, { weight: 700 });
      else if (main) write(g, String(a), x, 22, 11.5, 'rgba(242,239,230,.72)');
    }
  }

  public draw(yaw: number, markers: Marker[]): void {
    const now = `${yaw.toFixed(3)}|${markers.map((m) => `${m.kind}${m.angle.toFixed(2)},${Math.round(m.dist)},${m.up > STOREY ? 1 : m.up < -STOREY ? -1 : 0}`).join()}`;
    if (now === this.seen) return;
    this.seen = now;
    const g = this.g;
    const { w, dpr } = this;
    const mid = w / 2;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const heading = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
    // The closest one last: where two lie in one direction, its number is the one to read.
    const signs = [...markers]
      .sort((a, b) => b.dist - a.dist)
      .map((m) => {
        const off = (m.angle * 180) / Math.PI;
        const side = Math.abs(off) > VIEW - 7 ? Math.sign(off) : 0;
        return { m, side, x: side ? mid + side * (mid - 17) : mid + off * this.step };
      });
    const from = heading * this.step * dpr;
    g.drawImage(this.circle, Math.round(from), 0, w * dpr, 9 * dpr, 0, 0, w * dpr, 9 * dpr);
    // Letters that a sign would cover in part are left out.
    for (let a = Math.ceil((heading - VIEW) / 15) * 15; a <= heading + VIEW; a += 15) {
      const x = mid + (a - heading) * this.step;
      if (signs.some((o) => Math.abs(o.x - x) < 23)) continue;
      const at = Math.round((x - 15) * dpr);
      g.drawImage(this.circle, Math.round(from + at), 9 * dpr, 30 * dpr, 19 * dpr, at, 9 * dpr, 30 * dpr, 19 * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = this.fade!;
    g.fillRect(0, 0, w, TALL);
    g.globalCompositeOperation = 'source-over';
    // You look here.
    g.fillStyle = CREAM;
    g.beginPath();
    g.moveTo(mid - 5, 0);
    g.lineTo(mid + 5, 0);
    g.lineTo(mid, 7);
    g.fill();
    for (const { m, side, x } of signs) {
      const color = markColor(m);
      g.globalAlpha = side && m.kind !== 'liftcoming' && m.kind !== 'liftopen' ? 0.75 : 1;
      g.fillStyle = 'rgba(8,14,17,.86)';
      g.beginPath();
      g.arc(x, 16, 11.5, 0, 7);
      g.fill();
      g.lineWidth = 1.4;
      g.strokeStyle = color;
      g.stroke();
      stamp(g, markIcon(m), x, 16, 15, color);
      if (side) {
        // Behind you: this way round is shorter.
        line(g, () => {
          g.beginPath();
          g.moveTo(x + side * 13.5, 12);
          g.lineTo(x + side * 16.5, 16);
          g.lineTo(x + side * 13.5, 20);
          g.stroke();
        }, color, 1.8);
      }
      const floor = m.up > STOREY ? 1 : m.up < -STOREY ? -1 : 0;
      const text = `${Math.round(m.dist)} m`;
      const half = text.length * 2.6 + 1.5;
      // At the ends of the strip it stays whole.
      const at = Math.max(half + 1, Math.min(w - half - (floor ? 16 : 1), x - (floor ? 5 : 0)));
      g.clearRect(at - half - 5, 31, half * 2 + (floor ? 24 : 10), 17);
      write(g, text, at, 43, 13, color, { weight: 700 });
      if (floor) floorArrow(g, at + half + 10.5, 38.5, floor, color);
      g.globalAlpha = 1;
    }
  }
}
