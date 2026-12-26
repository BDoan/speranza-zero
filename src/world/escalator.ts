import * as THREE from 'three';
import type { Loop, Sound } from '../audio/sound';

/** Metres per second along the floor, and how many of them its speed grows by in a second. */
const SPEED = 1.1;
const GAINS = 0.7;
/** From one step to the next (STEP in tools/art/store_things.py), and half its width. */
const STEP = 0.4;
const HALF = 0.75;
/** So far above or below the steps feet still stand on them. */
const REACH = 0.55;

/** Whoever stands on it, and what lies there. */
export interface Rider {
  readonly pos: THREE.Vector3;
}

/** A moving stair. It stands still until somebody has switched it on, and then it carries whatever is on it up to the next floor. */
export class Escalator {
  private speed = 0;
  private gone = 0;
  private hum: Loop | null = null;
  private readonly way: number;
  private readonly rise: number;
  private readonly middle: THREE.Vector3;

  /** `foot`: the middle of its lowest step. `top`: x and height of its other end. */
  constructor(
    private readonly foot: THREE.Vector3,
    private readonly top: [number, number],
    private readonly sound: Sound,
    private readonly steps: () => THREE.Mesh | undefined
  ) {
    this.way = Math.sign(top[0] - foot.x);
    this.rise = (top[1] - foot.y) / Math.abs(top[0] - foot.x);
    this.middle = new THREE.Vector3((foot.x + top[0]) / 2, (foot.y + top[1]) / 2, foot.z);
    this.pose();
  }

  private holds(p: THREE.Vector3): boolean {
    const along = (p.x - this.foot.x) * this.way;
    return along > 0 && along < Math.abs(this.top[0] - this.foot.x) && Math.abs(p.z - this.foot.z) < HALF && Math.abs(p.y - this.foot.y - along * this.rise) < REACH;
  }

  /** Call before anybody moves. */
  public update(dt: number, on: boolean, riders: Iterable<Rider>, ear: THREE.Vector3): void {
    if (!on) return;
    this.speed = Math.min(SPEED, this.speed + GAINS * dt);
    const by = this.speed * dt;
    this.gone = (this.gone + by) % STEP;
    this.pose();
    for (const r of riders) if (this.holds(r.pos)) r.pos.x += this.way * by;
    if (this.middle.distanceTo(ear) < 22) (this.hum ??= this.sound.loop('generator')).set(this.middle, 0.16, 1.7);
    else this.quiet();
  }

  private pose(): void {
    const s = this.steps();
    if (s) s.position.set(this.foot.x + this.way * this.gone, this.foot.y + this.rise * this.gone, this.foot.z);
  }

  private quiet(): void {
    this.hum?.stop();
    this.hum = null;
  }

  public dispose(): void {
    this.quiet();
    this.gone = 0;
    this.pose();
  }
}
