import * as THREE from 'three';
import { T } from '../config/tuning';
import { Arena } from '../ai/arena';
import { enemies, missAngle, Target } from './targets';

const RAD = Math.PI / 180;
const o = new THREE.Vector3();
const p = new THREE.Vector3();
const f = new THREE.Vector3();

interface Seen {
  target: Target;
  at: THREE.Vector3;
  /** Angle from the middle of the screen to the target's edge and to its middle. */
  edge: number;
  mid: number;
  dist: number;
  yaw: number;
  pitch: number;
  visible: boolean;
  check: number;
  lastYaw: number;
  lastPitch: number;
  fresh: boolean;
}

/**
 * Helps thumbs on glass: the view slows down over an enemy, follows it when it moves, turns to it
 * when the player starts to aim, and shots that nearly hit are bent onto it.
 */
export class AimAssist {
  private seen = new Map<number, Seen>();
  private snap: { yaw: number; pitch: number; left: number; long: number } | null = null;
  /** The enemy the help holds on to. */
  public focus: Target | null = null;
  /** True when a shot now would hit an enemy. */
  public on = false;
  private onFor = 0;
  private offFor = 9;

  constructor(private arena: Arena) {}

  /** How much the player's own look movement counts, 0..1. */
  public slow(range: number): number {
    const s = this.pick();
    if (!s || s.dist > range) return 1;
    const zone = 1.6 * RAD + this.size(s) * 0.5;
    if (s.edge > zone) return 1;
    return 1 - Math.min(0.85, T.slow.v * T.assist.v) * (1 - s.edge / zone) ** 0.7;
  }

  private size(s: Seen): number {
    return Math.atan2(Math.min(1.1, s.target.reach * 0.62), s.dist);
  }

  private pick(): Seen | null {
    return this.focus ? (this.seen.get(this.focus.id) ?? null) : null;
  }

  /** Looks at what is in front of the camera. */
  public update(dt: number, eye: THREE.Vector3, yaw: number, pitch: number, range: number): void {
    const A = this.arena;
    f.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    let best: Seen | null = null;
    let top = Infinity;
    for (const t of A.targets) {
      if (t === A.player || !t.alive || !enemies('player', t.team)) continue;
      t.aimAt(p);
      o.subVectors(p, eye);
      const dist = o.length();
      if (dist > range || o.dot(f) < dist * 0.35) {
        this.seen.delete(t.id);
        continue;
      }
      let s = this.seen.get(t.id);
      if (!s) {
        s = { target: t, at: new THREE.Vector3(), edge: 9, mid: 9, dist, yaw: 0, pitch: 0, visible: false, check: 0, lastYaw: 0, lastPitch: 0, fresh: true };
        this.seen.set(t.id, s);
      }
      s.at.copy(p);
      s.dist = dist;
      s.check -= dt;
      if (s.check <= 0) {
        s.check = 0.1;
        s.visible = A.solids.clear(eye.x, eye.y, eye.z, p.x, p.y, p.z);
      }
      s.lastYaw = s.yaw;
      s.lastPitch = s.pitch;
      s.yaw = Math.atan2(-o.x, -o.z);
      s.pitch = Math.asin(o.y / dist);
      s.edge = missAngle(eye, f, p, Math.min(0.8, t.reach * 0.5));
      s.mid = missAngle(eye, f, p, 0.001);
      if (!s.visible) continue;
      const score = s.mid + dist * 0.0012 - (t === this.focus ? 2.2 * RAD : 0);
      if (score < top) {
        top = score;
        best = s;
      }
    }
    for (const [id, s] of this.seen) if (!s.target.alive) this.seen.delete(id);
    if (best && best.mid > 16 * RAD) best = null;
    if (best?.target !== this.focus && best) best.fresh = true;
    this.focus = best?.target ?? null;
    this.on = !!best && best.edge < T.bend.v * RAD * 0.6 * Math.max(0.2, T.assist.v);
    if (this.on) {
      this.onFor += dt;
      this.offFor = 0;
    } else {
      this.offFor += dt;
      this.onFor = 0;
    }
  }

  /** True while the gun should fire by itself. */
  public auto(): boolean {
    return this.onFor > 0.09 || (this.offFor < 0.1 && this.offFor > 0);
  }

  /** The player has just started to aim: turn to whoever is nearest to the middle. */
  public startAim(yaw: number, pitch: number): void {
    const s = this.pick();
    const k = Math.min(1, T.snap.v * T.assist.v);
    if (!s || k <= 0 || s.mid > 15 * RAD) return;
    this.snap = { yaw: turn(yaw, s.yaw) * k, pitch: (s.pitch - pitch) * k, left: 1, long: 0.13 };
  }

  /**
   * Turns the view a little by itself: finishes a snap, and follows a moving enemy while the player
   * moves, looks or shoots. Writes the change into `out` (x = yaw, y = pitch).
   */
  public pull(dt: number, yaw: number, pitch: number, active: boolean, aiming: boolean, firing: boolean, lookX: number, range: number, out: THREE.Vector2): void {
    out.set(0, 0);
    if (this.snap) {
      const s = this.snap;
      const now = Math.max(0, s.left - dt / s.long);
      // Fast at first, soft at the end.
      const k = s.left ** 2 - now ** 2;
      out.set(s.yaw * k, s.pitch * k);
      s.left = now;
      if (now <= 0) this.snap = null;
      return;
    }
    const s = this.pick();
    if (!s || !active || s.dist > range) return;
    const zone = (aiming ? 4.2 : 3) * RAD + this.size(s);
    if (s.mid > zone) {
      s.fresh = true;
      return;
    }
    const k = T.pull.v * T.assist.v * (1 - (s.mid / zone) ** 2);
    if (!s.fresh) {
      // Most of what the target moves across the screen is given back.
      const dy = turn(s.lastYaw, s.yaw);
      const dp = s.pitch - s.lastPitch;
      if (Math.abs(dy) < 0.2 && Math.abs(dp) < 0.2) {
        out.x += dy * Math.min(0.9, 0.62 * k);
        out.y += dp * Math.min(0.9, 0.62 * k);
      }
    }
    s.fresh = false;
    const to = turn(yaw, s.yaw);
    const up = s.pitch - pitch;
    // Not against the thumb.
    const against = lookX !== 0 && Math.sign(lookX) !== Math.sign(to) ? 0.15 : 1;
    const rate = (firing ? 3.4 : 1.7) * k * against * dt;
    out.x += to * Math.min(0.5, rate);
    out.y += up * Math.min(0.5, rate);
  }

  /** Bends a shot onto the enemy it would just miss. */
  public bend(from: THREE.Vector3, dir: THREE.Vector3, aiming: boolean): void {
    const s = this.pick();
    if (!s || !s.visible) return;
    const max = T.bend.v * T.assist.v * RAD * (aiming ? 1 : 1.35);
    s.target.aimAt(p);
    const off = missAngle(from, dir, p, Math.min(0.5, s.target.reach * 0.35));
    if (off <= 0 || off > max) return;
    o.subVectors(p, from).normalize();
    dir.lerp(o, 0.92).normalize();
  }

  public clear(): void {
    this.seen.clear();
    this.focus = null;
    this.snap = null;
    this.on = false;
  }
}

function turn(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
