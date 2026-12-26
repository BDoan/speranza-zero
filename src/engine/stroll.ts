import * as THREE from 'three';
import { T } from '../config/tuning';
import type { Person } from '../entities/people';
import { angleDiff } from '../entities/people';
import { BLOCKS_EYES, Solids, Surface } from '../world/solids';
import type { Shot } from './glide';
import type { Controls } from './player';

/** Metres a second. */
const WALK = 2.5;
const RUN = 5;
/** How wide the lifter is, and where the camera hangs: over the shoulder, behind, up. */
const WIDE = 0.3;
const CAMERA = { side: 0.42, back: 2.75, up: 1.56 };
const TILT = { low: -0.75, high: 0.55 };

const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const fwd = new THREE.Vector3();
const right = new THREE.Vector3();

/** The lifter goes for a walk at home, with the camera behind: no gun, no hurry, nobody shoots. */
export class Stroll {
  public readonly at = new THREE.Vector3();
  /** Which way the camera looks: 0 = north. */
  public yaw = 0;
  private pitch = -0.08;
  /** Which way the lifter faces, as `rotation.y`. */
  public body = 0;
  public speed = 0;
  private vel = new THREE.Vector3();
  private side = CAMERA.side;
  private back = CAMERA.back;
  private eyeY = 0;
  private steps = 0;

  constructor(private solids: Solids) {}

  /** Puts the lifter somewhere. `face`: which way they look, 0 = south. */
  public place(at: THREE.Vector3, face: number): void {
    this.at.copy(at);
    this.solids.push(this.at, WIDE);
    this.eyeY = this.at.y;
    this.body = face;
    this.yaw = face + Math.PI;
    this.pitch = -0.08;
    this.vel.set(0, 0, 0);
    this.speed = 0;
    this.back = CAMERA.back;
  }

  public look(x: number, y: number): void {
    this.yaw -= x;
    this.pitch = THREE.MathUtils.clamp(this.pitch + y, TILT.low, TILT.high);
  }

  /** `free`: the player may walk. `sound`: a foot touches the ground, this loud. */
  public update(dt: number, c: Controls | null, p: Person, sound: (kind: Surface, vol: number) => void): void {
    const k = c?.mouse ? 1 : T.look.v;
    if (c) this.look(c.lookX * k, c.lookY * k);
    const { yaw } = this;
    const push = c ? Math.min(1, Math.hypot(c.moveX, c.moveY)) : 0;
    const quick = push ? (c!.sprint || (c!.eager && push > 0.97) ? RUN : WALK * (0.35 + 0.65 * push)) : 0;
    v0.set(0, 0, 0);
    if (push) v0.set(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(c!.moveY).add(v1.set(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(c!.moveX)).normalize().multiplyScalar(quick);
    this.vel.lerp(v0, 1 - Math.exp(-(push ? 9 : 13) * dt));
    v1.copy(this.at);
    this.at.addScaledVector(this.vel, dt);
    this.solids.push(this.at, WIDE);
    this.at.y = this.solids.height(this.at.x, this.at.z, this.at.y);
    // Whoever walks into a wall does not run on the spot.
    const v = dt > 0 ? Math.hypot(this.at.x - v1.x, this.at.z - v1.z) / dt : 0;
    this.speed += (Math.min(v, this.vel.length()) - this.speed) * (1 - Math.exp(-14 * dt));
    if (this.speed > 0.3 && this.vel.lengthSq() > 0.1) this.body += angleDiff(this.body, Math.atan2(this.vel.x, this.vel.z)) * (1 - Math.exp(-9 * dt));
    p.root.position.copy(this.at);
    p.root.rotation.set(0, this.body, 0);
    p.speed = this.speed < 0.08 ? 0 : this.speed;
    p.moveAngle = 0;
    p.sprinting = this.speed > RUN * 0.8;
    if (this.speed > 0.8 && (this.steps -= this.speed * dt) <= 0) {
      this.steps = this.speed > 3.4 ? 1.55 : 0.92;
      sound(this.solids.underfoot(this.at.x, this.at.z, this.at.y), this.speed > 3.4 ? 0.2 : 0.11);
    }
    this.eyeY += (this.at.y - this.eyeY) * (1 - Math.exp(-11 * dt));
  }

  /** Where the camera is behind the lifter. Never in a wall. */
  public shot(dt: number, out: Shot, aspect: number): Shot {
    const { solids: s, yaw, pitch } = this;
    const cp = Math.cos(pitch);
    fwd.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
    right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    v0.set(this.at.x, this.eyeY + CAMERA.up, this.at.z);
    const wall = s.ray(v0.x, v0.y, v0.z, right.x, 0, right.z, CAMERA.side + 0.25, BLOCKS_EYES);
    const side = wall ? Math.max(0.05, wall.dist - 0.25) : CAMERA.side;
    this.side += (side - this.side) * (1 - Math.exp(-(side < this.side ? 30 : 6) * dt));
    v1.copy(v0).addScaledVector(right, this.side);
    let back = CAMERA.back;
    for (const [ox, oy] of [[0, 0], [0.16, 0.1], [-0.16, 0.1], [0, -0.16]]) {
      v2.copy(v1).addScaledVector(right, ox);
      const h = s.ray(v2.x, v2.y + oy, v2.z, -fwd.x, -fwd.y, -fwd.z, CAMERA.back + 0.2, BLOCKS_EYES);
      if (h) back = Math.min(back, Math.max(0.35, h.dist - 0.2));
    }
    this.back = back < this.back ? back : this.back + (back - this.back) * (1 - Math.exp(-5 * dt));
    out.at.copy(v1).addScaledVector(fwd, -this.back);
    out.yaw = yaw;
    out.tilt = pitch;
    const tan = Math.tan(THREE.MathUtils.degToRad(T.fov.v) / 2);
    out.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.min(tan, 0.95 / Math.max(0.6, aspect) + 0.12 * tan)));
    out.sx = out.sy = 0;
    return out;
  }

  /** So close that the lifter would fill the picture. */
  public get tight(): boolean {
    return this.back < 0.55;
  }
}
