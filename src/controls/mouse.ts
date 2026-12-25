/** Browsers do not give the mouse back for a little more than a second after the player took it with Esc. */
const PATIENCE = 1700;
/** The share of the window at each edge where a free arrow turns the view. */
const EDGE = 0.04;

const pause = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));

/**
 * The mouse of a computer. In a raid the browser holds it, so that it can turn the view without end. That takes a click;
 * Esc or another window gives it back. Where a page is not allowed to hold it, the arrow stays free and turns the view at
 * the edges of the window.
 */
export class Mouse {
  /** The browser never lets go of the arrow here. */
  public loose = false;
  /** When the player took the mouse back. */
  public lostAt = -1e9;
  public onMove: ((dx: number, dy: number) => void) | null = null;
  /** The player took the mouse back, or went to another window. */
  public onLost: (() => void) | null = null;
  /** Over as soon as the browser has given the mouse, or has said no for good. */
  public answered: Promise<void> = Promise.resolve();
  private want = false;
  private asking = false;
  /** The mouse is ours: the browser has said so. */
  private mine = false;
  /** Given back, but the browser has not said so yet. */
  private going = false;
  /** Movement as it comes from the mouse, without the speed-up that is right for arrows. */
  private raw = true;
  private refused = 0;
  private since = 0;
  private at: { x: number; y: number } | null = null;

  constructor(private holder: HTMLElement) {
    window.addEventListener('mousemove', (e) => this.moved(e));
    document.documentElement.addEventListener('mouseleave', () => (this.at = null));
    document.addEventListener('pointerlockchange', () => this.changed());
  }

  public get held(): boolean {
    return this.mine;
  }

  /** The game needs the mouse and does not have it yet. */
  public get away(): boolean {
    return this.want && !this.mine && !this.loose;
  }

  /** The game needs the mouse from now on. The next click gets it. */
  public need(): void {
    this.want = true;
  }

  /** Takes the mouse. Call it while a click or a key is answered. */
  public grab(): void {
    this.want = true;
    if (!this.asking && !this.mine && !this.loose) this.answered = this.insist();
  }

  private async insist(): Promise<void> {
    this.asking = true;
    const end = performance.now() + PATIENCE;
    while (this.want && !this.mine && !this.loose) {
      // What has just been given back must be back before it can be asked for again.
      const no = this.going ? null : await this.ask().then(() => null, (e: Error) => e);
      if (this.locked && !this.going) {
        this.mine = true;
        this.refused = 0;
        this.since = performance.now();
      } else if (no?.name === 'NotSupportedError' && this.raw) this.raw = false;
      else if (no && /sandbox/i.test(no.message)) this.loose = true;
      else if (performance.now() > end) {
        // Without a click just before, a refusal says nothing about the next time.
        if (no && navigator.userActivation?.isActive !== false && ++this.refused > 1) this.loose = true;
        this.going = false;
        break;
      } else await pause(no ? 120 : 30);
    }
    this.asking = false;
    if (!this.want) this.free();
  }

  /** Gives the arrow back. */
  public free(): void {
    this.want = this.mine = false;
    if (!this.locked) return;
    this.going = true;
    document.exitPointerLock();
  }

  /** A free arrow at the edge of the window goes on turning the view. */
  public edges(dt: number): void {
    if (!this.loose || !this.want || !this.at) return;
    const side = (v: number): number => (v < EDGE ? -1 : v > 1 - EDGE ? 1 : 0);
    const x = side(this.at.x);
    const y = side(this.at.y);
    if (x || y) this.onMove?.(x * 1500 * dt, y * 700 * dt);
  }

  private get locked(): boolean {
    return document.pointerLockElement === this.holder;
  }

  private ask(): Promise<void> {
    const p = this.holder.requestPointerLock(this.raw ? { unadjustedMovement: true } : undefined) as Promise<void> | undefined;
    if (p) return p;
    // Older browsers answer with events only.
    return new Promise((ok, no) => {
      document.addEventListener('pointerlockchange', () => ok(), { once: true });
      document.addEventListener('pointerlockerror', () => no(new Error('refused')), { once: true });
    });
  }

  private changed(): void {
    if (this.locked) {
      this.since = performance.now();
      return;
    }
    this.going = false;
    if (!this.mine) return;
    this.mine = false;
    this.lostAt = performance.now();
    this.onLost?.();
  }

  private moved(e: MouseEvent): void {
    if (!this.want) return;
    if (this.loose) {
      this.at = { x: e.clientX / window.innerWidth, y: e.clientY / window.innerHeight };
      this.onMove?.(e.movementX, e.movementY);
    } else if (this.mine && performance.now() - this.since > 50) this.onMove?.(e.movementX, e.movementY);
  }
}
