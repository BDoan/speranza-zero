/** Counts how smoothly the game runs, for the small line on the screen and for the report. */
export class Meter {
  /** Averages over the last second. */
  public fps = 0;
  public script = 0;
  public late = 0;
  private n = 0;
  private time = 0;
  private work = 0;
  private slow = 0;
  private raid = { frames: 0, seconds: 0, late: 0, work: 0, worst: 0 };
  /** Fires once a second with fresh numbers. */
  public onSecond: (() => void) | null = null;

  /** One drawn frame: seconds since the last one, and what the script needed for it in ms. */
  public tick(dt: number, ms: number, goal: number): void {
    if (dt <= 0 || dt > 0.24) return;
    const late = dt > goal;
    this.n++;
    this.time += dt;
    this.work += ms;
    if (late) this.slow++;
    const r = this.raid;
    r.frames++;
    r.seconds += dt;
    r.work += ms;
    r.worst = Math.max(r.worst, dt);
    if (late) r.late++;
    if (this.time < 1) return;
    this.fps = this.n / this.time;
    this.script = this.work / this.n;
    this.late = this.slow / this.n;
    this.n = this.time = this.work = this.slow = 0;
    this.onSecond?.();
  }

  /** Starts counting again, as at the beginning of a raid. */
  public begin(): void {
    this.raid = { frames: 0, seconds: 0, late: 0, work: 0, worst: 0 };
  }

  public summary(): string {
    const r = this.raid;
    if (r.seconds < 5) return 'not measured yet';
    const share = (x: number): string => `${Math.round((x / r.frames) * 100)} %`;
    return `${(r.frames / r.seconds).toFixed(0)} pictures a second over ${Math.round(r.seconds)} s, ${share(r.late)} late, longest ${Math.round(r.worst * 1000)} ms, script ${(r.work / r.frames).toFixed(1)} ms`;
  }
}

/** The name of the graphics chip, where the browser tells it. */
export function chipName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  try {
    const x = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  } catch {
    return 'unknown';
  }
}
