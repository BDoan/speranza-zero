import * as THREE from 'three';

/** The part of the screen that no plate covers, in CSS pixels. */
export interface FreeArea {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A number that follows another one softly, without ever running past it. */
export class Glide {
  public v = 0;
  private speed = 0;
  public to(goal: number, rate: number, dt: number): void {
    const d = this.v - goal;
    const k = (this.speed + rate * d) * dt;
    const e = Math.exp(-rate * dt);
    this.v = goal + (d + k) * e;
    this.speed = (this.speed - rate * k) * e;
  }
  public set(v: number): void {
    this.v = v;
    this.speed = 0;
  }
}

/** A camera place: where it stands, where it looks (turn and tilt), how wide, and how far the picture is pushed aside. */
export interface Shot {
  at: THREE.Vector3;
  yaw: number;
  tilt: number;
  fov: number;
  sx: number;
  sy: number;
}

/** So wide that `tall` and `wide` metres round `look` fit into the free part of the screen, and so far aside that they are in its middle. `look` is used up. */
export function frame(s: Shot, look: THREE.Vector3, tall: number, wide: number, W: number, H: number, free: FreeArea, fov = 0): Shot {
  const d = s.at.distanceTo(look);
  // The figure from head to boots, with some air.
  s.fov = Math.min(80, fov || THREE.MathUtils.radToDeg(2 * Math.atan(Math.max((tall * H) / free.h, (wide * H) / free.w) / 2 / d)));
  look.sub(s.at);
  s.yaw = Math.atan2(-look.x, -look.z);
  s.tilt = Math.atan2(look.y, Math.hypot(look.x, look.z));
  s.sx = W / 2 - (free.x + free.w / 2);
  s.sy = H / 2 - (free.y + free.h / 2);
  return s;
}
