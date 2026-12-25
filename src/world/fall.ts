import * as THREE from 'three';

export const PULL = 21;

/** Keeps feet on the floor. Where the floor ends, they fall until they meet the next one. */
export class Feet {
  /** Metres per second downwards while in the air. */
  public speed = 0;
  public falling = false;

  /**
   * Moves `p` up or down towards the floor below it. Steps are smoothed (`stiff`: how quickly).
   * Returns how fast it hit the floor, or 0 when it did not land just now.
   */
  public step(p: THREE.Vector3, floor: number, dt: number, stiff: number): number {
    if (this.falling || p.y - floor > 0.75) {
      this.falling = true;
      this.speed += PULL * dt;
      p.y -= this.speed * dt;
      if (p.y > floor) return 0;
      const hit = this.speed;
      p.y = floor;
      this.stop();
      return hit;
    }
    p.y += (floor - p.y) * (1 - Math.exp(-stiff * dt));
    return 0;
  }

  /** Thrown up at this many metres per second. */
  public toss(up: number): void {
    if (this.falling && this.speed < -up) return;
    this.falling = true;
    this.speed = -up;
  }

  public stop(): void {
    this.speed = 0;
    this.falling = false;
  }
}
