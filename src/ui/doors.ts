import { Live, el, money } from './dom';
import { icon } from './icons';

export interface Trip {
  /** GOING DOWN, GOING UP */
  way: string;
  place: string;
  /** Metres above the sea, from and to. */
  from: number;
  to: number;
}

const SHUT = 0.4;
const OPEN = 0.62;
/** Seconds the doors stay shut at least, so that the journey can be read. */
const STAY = 0.75;
/** Longest wait for something that is still on its way, in milliseconds. */
const PATIENCE = 7000;

/**
 * The orange doors of the cabin. They slide shut over the whole screen, the next place is built behind them, and
 * they open on it. They follow the clock of the game, so a test can step through them.
 */
export class Doors {
  public readonly root = el('div.doors', { hidden: true });
  private k = 0;
  private t = 0;
  private state: 'open' | 'shutting' | 'shut' | 'opening' = 'open';
  private trip: Trip | null = null;
  private act: (() => void) | null = null;
  private until: (() => boolean) | null = null;
  /** Something the next place needs is still on its way. */
  private waits = false;
  /** Share of the journey that went by while waiting. */
  private gone = 0;
  private meter = new Live(el('span'));
  private leaves: Live;

  constructor(
    host: HTMLElement,
    private play: (kind: string, loud: number) => void
  ) {
    const left = el('div.leaf.l');
    const right = el('div.leaf.r');
    const a = el('div.pane', {}, el('small.way'), el('b', {}, this.meter.e, el('i', {}, 'm')));
    const b = el('div.pane', {}, el('small.where'));
    b.insertAdjacentHTML('beforeend', icon('lift'));
    left.append(a);
    right.append(b);
    this.root.append(left, right);
    this.leaves = new Live(this.root);
    host.append(this.root);
  }

  public get busy(): boolean {
    return this.state !== 'open';
  }

  /** Shuts, does `act` behind the doors as soon as `need` is there, and opens again once `until` agrees. */
  public shut(trip: Trip, act: () => void, { until = (): boolean => true, need, patience = PATIENCE }: { until?: () => boolean; need?: Promise<unknown>; patience?: number } = {}): void {
    if (this.busy) return;
    this.trip = trip;
    this.act = act;
    this.until = until;
    this.gone = 0;
    this.waits = !!need;
    if (need) void Promise.race([need, new Promise((ok) => setTimeout(ok, patience))]).then(() => (this.waits = false));
    this.root.querySelector('.way')!.textContent = trip.way;
    this.root.querySelector('.where')!.textContent = trip.place;
    this.root.hidden = false;
    this.root.classList.toggle('up', trip.to > trip.from);
    this.go('shutting');
    this.play('doors', 0.8);
    this.count(0);
    this.draw();
  }

  private go(s: typeof this.state): void {
    this.state = s;
    this.t = 0;
  }

  private count(k: number): void {
    const { from, to } = this.trip!;
    this.meter.text(money(from + (to - from) * k * k * (3 - 2 * k)));
  }

  private draw(): void {
    this.leaves.style('--k', this.k.toFixed(4));
  }

  public update(dt: number): void {
    if (this.state === 'open') return;
    // What is built behind the doors takes a moment; that moment does not count.
    this.t += Math.min(dt, 0.05);
    if (this.state === 'shutting') {
      this.k = Math.pow(Math.min(1, this.t / SHUT), 2.1);
      if (this.t >= SHUT) {
        this.go('shut');
        this.play('dock', 0.7);
      }
    } else if (this.state === 'shut') {
      this.k = 1 - 0.011 * Math.abs(Math.sin(this.t * 26)) * Math.exp(-this.t * 14);
      if (this.act && this.waits) {
        // The metres go on slowly: the cabin has not stopped.
        this.gone += (0.45 - this.gone) * (1 - Math.exp(-0.6 * dt));
        this.count(this.gone);
      } else if (this.act && this.t > 0.12) {
        const f = this.act;
        this.act = null;
        f();
        this.t = 0.12;
      } else if (!this.act) {
        this.count(this.gone + (1 - this.gone) * Math.min(1, (this.t - 0.12) / (STAY - 0.12)));
        if (this.t > STAY && this.until!()) {
          this.go('opening');
          this.play('doors', 0.8);
          this.play('bell', 0.35);
        }
      }
    } else {
      const k = Math.min(1, this.t / OPEN);
      this.k = 1 - k * k * (3 - 2 * k);
      if (k >= 1) {
        this.go('open');
        this.root.hidden = true;
      }
    }
    this.draw();
  }
}
