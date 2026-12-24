import * as THREE from 'three';
import { Surface } from '../world/solids';
import { Arena } from '../ai/arena';
import { Damage, enemies, firstTarget, HitResult, Target } from './targets';

export interface ShotSpec {
  from: Target;
  at: THREE.Vector3;
  dir: THREE.Vector3;
  speed: number;
  damage: number;
  pen: number;
  shield: number;
  armor: number;
  color: string;
  size: number;
  kind?: 'bolt' | 'rocket' | 'grenade';
  /** Radius and damage when it bursts. */
  burst?: { r: number; damage: number };
  /** Where a rocket comes down. */
  goal?: THREE.Vector3;
  fuse?: number;
}

interface Flying extends ShotSpec {
  p: THREE.Vector3;
  v: THREE.Vector3;
  t: number;
  near: boolean;
}

const step = new THREE.Vector3();
const hitAt = new THREE.Vector3();
const n = new THREE.Vector3();
const c = new THREE.Vector3();

/** Shots that take time to arrive: enemy bullets, rockets, grenades. They hit whoever is in the way. */
export class Shots {
  private list: Flying[] = [];
  /** Tells the raid about hits, so that it can show and count them. */
  public onHit: ((d: Damage, t: Target, r: HitResult) => void) | null = null;
  public onWhizz: ((p: THREE.Vector3) => void) | null = null;

  constructor(private arena: Arena) {}

  public add(s: ShotSpec): void {
    this.list.push({ ...s, p: s.at.clone(), v: s.dir.clone().multiplyScalar(s.speed), t: 0, near: false });
  }

  /** Grenades that are about to go off, for the warning on the screen. */
  public threats(): { p: THREE.Vector3; r: number; left: number; from: Target }[] {
    return this.list.filter((s) => s.kind === 'grenade').map((s) => ({ p: s.p, r: s.burst!.r, left: s.fuse! - s.t, from: s.from }));
  }

  public clear(): void {
    this.list.length = 0;
  }

  public update(dt: number): void {
    const A = this.arena;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i];
      s.t += dt;
      let gone = false;
      if (s.kind === 'grenade') gone = this.grenade(s, dt);
      else {
        if (s.kind === 'rocket' && s.goal) {
          // Climbs first, then falls on its mark.
          const left = Math.max(0.05, s.fuse! - s.t);
          c.subVectors(s.goal, s.p).divideScalar(left);
          const k = Math.min(1, s.t / (s.fuse! * 0.55));
          s.v.lerp(c, k * k * 0.35);
          A.fx.smoke(s.p, 0.35, 0.8, 0.28);
          if (s.t >= s.fuse!) {
            this.burst(s, s.goal);
            this.list.splice(i, 1);
            continue;
          }
        }
        const d = s.v.length() * dt;
        step.copy(s.v).normalize();
        const wall = A.solids.ray(s.p.x, s.p.y, s.p.z, step.x, step.y, step.z, d);
        const max = wall ? wall.dist : d;
        const kind = wall ? wall.kind : Surface.Ground;
        if (wall) n.set(wall.nx, wall.ny, wall.nz);
        const hit = firstTarget(A.targets, s.p, step, max, (t) => t === s.from || !enemies(s.from.team, t.team), s.kind === 'rocket' ? 0.1 : 0.04);
        if (hit) {
          hitAt.copy(s.p).addScaledVector(step, hit.dist);
          if (s.burst) this.burst(s, hitAt);
          else {
            const dmg: Damage = { amount: s.damage, dir: step.clone(), point: hitAt.clone(), zone: hit.zone, from: s.from, kind: 'bullet', pen: s.pen, shield: s.shield, armor: s.armor };
            this.onHit?.(dmg, hit.target, hit.target.hurt(dmg));
          }
          gone = true;
        } else if (wall) {
          hitAt.copy(s.p).addScaledVector(step, max);
          if (s.burst) this.burst(s, hitAt.addScaledVector(n, 0.1));
          else {
            A.fx.impact(hitAt, n, kind, 0.7);
            if (hitAt.distanceTo(A.player.pos) < 14) A.sound.impact(hitAt, kind);
          }
          gone = true;
        } else {
          s.p.addScaledVector(step, d);
          A.fx.bolt(s.p, s.v, s.color, s.size);
          if (!s.near && s.from !== A.player) {
            A.player.center(c);
            if (c.distanceToSquared(s.p) < 2.6) {
              s.near = true;
              this.onWhizz?.(s.p);
            }
          }
          gone = s.t > 2.6;
        }
      }
      if (gone) this.list.splice(i, 1);
    }
  }

  private grenade(s: Flying, dt: number): boolean {
    const A = this.arena;
    s.v.y -= 13 * dt;
    const d = s.v.length() * dt;
    if (d > 1e-4) {
      step.copy(s.v).normalize();
      const w = A.solids.ray(s.p.x, s.p.y, s.p.z, step.x, step.y, step.z, d + 0.05);
      if (w) {
        n.set(w.nx, w.ny, w.nz);
        const k = s.v.dot(n);
        s.v.addScaledVector(n, -1.38 * k).multiplyScalar(0.58);
        s.p.addScaledVector(n, 0.03);
        if (Math.abs(k) > 1.6) A.sound.tink(s.p);
      } else s.p.addScaledVector(step, d);
    }
    A.fx.glow(s.p, 0.3 + 0.12 * Math.sin(s.t * 40), '#ff4a2a', 2.2, 0.05);
    A.fx.bolt(s.p, s.v, '#ffb060', 0.05);
    if (s.t >= s.fuse!) {
      this.burst(s, s.p);
      return true;
    }
    return false;
  }

  private burst(s: Flying, at: THREE.Vector3): void {
    this.arena.blast(at.clone(), s.burst!.r, s.burst!.damage, s.from);
  }
}
