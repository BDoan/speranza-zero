import * as THREE from 'three';
import { WeaponPlatformId } from '../types/game';
import { EntityLight, newEntityLight } from '../world/materials';
import { Surface } from '../world/solids';
import { Arena } from '../ai/arena';
import { bladeLight, canisterLight, screech } from '../fx/arsenal';
import { Damage, enemies, firstTarget, HitResult, Target } from './targets';

/** How fast thrown things fall: a little heavier than real, so that they land where the thumb expects them. */
export const DROP = 13;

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
  kind?: 'bolt' | 'rocket' | 'grenade' | 'blade' | 'canister';
  /** Radius and damage when it bursts. */
  burst?: { r: number; damage: number };
  /** Where a rocket or a canister comes down. */
  goal?: THREE.Vector3;
  fuse?: number;
  /** The gun it left: what it looks like in the air. */
  gun?: WeaponPlatformId;
  /** How often a blade may still bounce, and whether it looks for somebody after that. */
  bounces?: number;
  seeks?: boolean;
  /** Seconds that machines stand still where it bursts. */
  stun?: number;
  /** Stays where it hits. */
  sticks?: boolean;
}

interface Flying extends ShotSpec {
  p: THREE.Vector3;
  v: THREE.Vector3;
  t: number;
  near: boolean;
  mesh?: THREE.Mesh | null;
  /** Who was just cut, and until when that counts. */
  cut?: Map<number, number>;
  turn?: number;
  tilt?: number;
  /** Where it last changed its way: its streak starts there. */
  corner: THREE.Vector3;
}

const step = new THREE.Vector3();
const hitAt = new THREE.Vector3();
const n = new THREE.Vector3();
const c = new THREE.Vector3();
const side = new THREE.Vector3();
const m4 = new THREE.Matrix4();
const q0 = new THREE.Quaternion();
const one: Target[] = [];
const nobody = (): boolean => false;

/** Shots that take time to arrive: enemy bullets, rockets, grenades, saw blades, canisters. They hit whoever is in the way. */
export class Shots {
  private list: Flying[] = [];
  /** Tells the raid about hits, so that it can show and count them. */
  public onHit: ((d: Damage, t: Target, r: HitResult) => void) | null = null;
  public onWhizz: ((p: THREE.Vector3) => void) | null = null;
  public onBurst: ((s: ShotSpec, at: THREE.Vector3) => void) | null = null;
  /** Something that sticks has met somebody, or a wall. */
  public onStick: ((s: ShotSpec, at: THREE.Vector3, dir: THREE.Vector3, on: Target | null) => void) | null = null;
  private spare = new Map<WeaponPlatformId, THREE.Mesh[]>();
  private stuck: { mesh: THREE.Mesh; gun: WeaponPlatformId; left: number }[] = [];
  private light: EntityLight = newEntityLight();
  private lightWait = 0;

  constructor(
    private arena: Arena,
    /** Makes the thing a gun throws, to be seen in the air. */
    private model?: (gun: WeaponPlatformId, light: EntityLight) => THREE.Mesh | null
  ) {}

  public add(s: ShotSpec): void {
    const f: Flying = { ...s, p: s.at.clone(), v: s.dir.clone().multiplyScalar(s.speed), t: 0, near: false, corner: s.at.clone() };
    if (s.gun) {
      f.mesh = this.take(s.gun);
      f.turn = 0;
      f.tilt = (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.35);
    }
    if (s.kind === 'blade') f.cut = new Map();
    this.list.push(f);
  }

  private take(gun: WeaponPlatformId): THREE.Mesh | null {
    let m = this.spare.get(gun)?.pop() ?? null;
    if (!m) {
      // The oldest one in a wall gives up its place.
      const old = this.stuck.length > 7 ? this.stuck.findIndex((x) => x.gun === gun) : -1;
      m = old >= 0 ? this.stuck.splice(old, 1)[0].mesh : (this.model?.(gun, this.light) ?? null);
    }
    if (m) {
      m.visible = true;
      m.scale.setScalar(1);
      this.arena.scene.add(m);
    }
    return m;
  }

  private give(gun: WeaponPlatformId, m: THREE.Mesh | null | undefined): void {
    if (!m) return;
    m.visible = false;
    let l = this.spare.get(gun);
    if (!l) this.spare.set(gun, (l = []));
    l.push(m);
  }

  /** What is about to go off, for the warning on the screen. */
  public threats(): { p: THREE.Vector3; r: number; left: number; from: Target }[] {
    return this.list.filter((s) => s.kind === 'grenade' || (s.kind === 'canister' && s.goal)).map((s) => ({ p: s.goal ?? s.p, r: s.burst!.r, left: Math.max(0, s.fuse! - s.t), from: s.from }));
  }

  /** Something loud blows grenades away. From then on they are `by`'s, and whoever threw them should run. */
  public blow(by: Target, from: THREE.Vector3, dir: THREE.Vector3, far: number, wide: number): void {
    for (const s of this.list) {
      if (s.kind !== 'grenade' || s.from === by) continue;
      c.subVectors(s.p, from);
      const d = c.length();
      if (d > far || c.dot(dir) < d * Math.cos(wide)) continue;
      s.v.copy(dir).multiplyScalar(14).setY(Math.max(s.v.y, 4.5));
      s.from = by;
      s.fuse = Math.max(s.fuse!, s.t + 0.9);
    }
  }

  public clear(): void {
    for (const s of this.list) if (s.gun) this.give(s.gun, s.mesh);
    this.list.length = 0;
  }

  public dispose(): void {
    this.clear();
    for (const x of this.stuck) this.give(x.gun, x.mesh);
    this.stuck.length = 0;
    this.spare.forEach((l) =>
      l.forEach((m) => {
        m.removeFromParent();
        (m.material as THREE.Material).dispose();
      })
    );
    this.spare.clear();
  }

  public update(dt: number): void {
    const A = this.arena;
    for (let i = this.stuck.length - 1; i >= 0; i--) {
      const x = this.stuck[i];
      x.left -= dt;
      if (x.left < 0.3) x.mesh.scale.setScalar(Math.max(0.01, x.left / 0.3));
      if (x.left > 0) continue;
      this.give(x.gun, x.mesh);
      this.stuck.splice(i, 1);
    }
    this.lightWait -= dt;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i];
      s.t += dt;
      if (s.mesh && this.lightWait <= 0) {
        this.lightWait = 0.08;
        A.light(s.p, this.light.uAmb.value);
      }
      let gone = false;
      if (s.kind === 'grenade') gone = this.grenade(s, dt);
      else if (s.kind === 'blade') gone = this.blade(s, dt);
      else if (s.kind === 'canister') gone = this.canister(s, dt);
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
          else this.strike(s, hit.target, hit.zone);
          if (s.sticks) this.onStick?.(s, hitAt, step, hit.target);
          gone = true;
        } else if (wall) {
          hitAt.copy(s.p).addScaledVector(step, max);
          if (s.burst) this.burst(s, hitAt.addScaledVector(n, 0.1));
          else {
            A.fx.impact(hitAt, n, kind, 0.7);
            if (hitAt.distanceTo(A.player.pos) < 14) A.sound.impact(hitAt, kind);
          }
          if (s.sticks) this.onStick?.(s, hitAt, step, null);
          gone = true;
        } else {
          s.p.addScaledVector(step, d);
          A.fx.bolt(s.p, s.v, s.color, s.size);
          this.whizz(s, 2.6);
          gone = s.t > 2.6;
        }
      }
      if (gone) {
        if (s.gun) this.give(s.gun, s.mesh);
        this.list.splice(i, 1);
      }
    }
  }

  /** Hurts somebody at `hitAt`, coming along `step`. */
  private strike(s: Flying, t: Target, zone: string): void {
    const dmg: Damage = { amount: s.damage, dir: step.clone(), point: hitAt.clone(), zone, from: s.from, kind: 'bullet', pen: s.pen, shield: s.shield, armor: s.armor };
    this.onHit?.(dmg, t, t.hurt(dmg));
  }

  /** The sound of something that flies past the player's ear. */
  private whizz(s: Flying, near: number): void {
    const A = this.arena;
    if (s.near || s.from === A.player) return;
    A.player.center(c);
    if (c.distanceToSquared(s.p) > near) return;
    s.near = true;
    this.onWhizz?.(s.p);
  }

  private grenade(s: Flying, dt: number): boolean {
    const A = this.arena;
    s.v.y -= DROP * dt;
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

  /** Cuts through everyone, bounces off walls, and sticks in the last one. */
  private blade(s: Flying, dt: number): boolean {
    const A = this.arena;
    s.v.y -= 1.1 * dt;
    let left = s.v.length() * dt;
    for (let turn = 0; turn < 4 && left > 1e-4; turn++) {
      step.copy(s.v).normalize();
      const wall = A.solids.ray(s.p.x, s.p.y, s.p.z, step.x, step.y, step.z, left + 0.06);
      const max = wall ? Math.max(0, wall.dist - 0.06) : left;
      const kind = wall ? wall.kind : Surface.Ground;
      if (wall) n.set(wall.nx, wall.ny, wall.nz);
      for (const t of A.targets) {
        if (!t.alive || t === s.from || !enemies(s.from.team, t.team) || (s.cut!.get(t.id) ?? -1) > s.t) continue;
        one[0] = t;
        const hit = firstTarget(one, s.p, step, max + 0.05, nobody, 0.16);
        if (!hit) continue;
        s.cut!.set(t.id, s.t + 0.32);
        hitAt.copy(s.p).addScaledVector(step, hit.dist);
        this.strike(s, t, hit.zone);
        A.fx.spark(hitAt, 7, '#ffd08a', 6);
        A.sound.play('blade-cut', hitAt, 0.8, 0.92 + Math.random() * 0.2);
        s.v.multiplyScalar(0.96);
      }
      s.p.addScaledVector(step, max);
      left -= max;
      if (!wall) break;
      hitAt.copy(s.p).addScaledVector(step, 0.06);
      screech(A.fx, hitAt, n, step);
      bladeLight(A.fx, this.tail(s, 6), hitAt, s.color, 0.16);
      s.corner.copy(s.p);
      if (kind !== Surface.Ground) A.fx.hole(hitAt, n, 0.2);
      if (!s.bounces) {
        this.stick(s);
        return true;
      }
      s.bounces--;
      A.sound.play('blade-bounce', hitAt, 1, 0.9 + Math.random() * 0.3);
      s.v.addScaledVector(n, -2 * s.v.dot(n)).multiplyScalar(0.93);
      s.cut!.clear();
      s.damage *= 0.9;
      if (s.seeks) this.seek(s);
      left *= 0.9;
    }
    this.show(s, dt);
    this.whizz(s, 4);
    return s.t > 3.4;
  }

  /** After a bounce a blade turns to the nearest enemy it could reach. */
  private seek(s: Flying): void {
    const A = this.arena;
    const speed = s.v.length();
    let best = 17;
    let found = false;
    side.set(0, 0, 0);
    for (const t of A.targets) {
      if (!t.alive || t === s.from || !enemies(s.from.team, t.team)) continue;
      t.aimAt(c);
      const d = c.distanceTo(s.p);
      if (d > best || d < 0.4) continue;
      c.addScaledVector(t.vel, d / speed).sub(s.p).normalize();
      // Not back into the wall it came from.
      if (c.dot(n) < 0.06) continue;
      t.aimAt(hitAt);
      if (!A.solids.clear(s.p.x + n.x * 0.1, s.p.y + n.y * 0.1, s.p.z + n.z * 0.1, hitAt.x, hitAt.y, hitAt.z)) continue;
      best = d;
      found = true;
      side.copy(c);
    }
    if (found) s.v.copy(side).multiplyScalar(speed);
  }

  private stick(s: Flying): void {
    const A = this.arena;
    A.sound.play('blade-stick', s.p, 1, 0.94 + Math.random() * 0.12);
    if (!s.mesh || !s.gun) return;
    s.mesh.position.copy(s.p).addScaledVector(step, 0.03);
    this.stuck.push({ mesh: s.mesh, gun: s.gun, left: 9 });
    s.mesh = null;
  }

  /** Where the streak behind a shot begins: at its last corner, or `long` metres back. Leaves the way it flies in `step`. */
  private tail(s: Flying, long: number): THREE.Vector3 {
    return c.copy(s.p).addScaledVector(step, -Math.min(long, s.p.distanceTo(s.corner)));
  }

  /** Puts the model where its shot is: a blade flat along its way, a canister tumbling. */
  private show(s: Flying, dt: number): void {
    const A = this.arena;
    step.copy(s.v).normalize();
    if (s.kind === 'blade') bladeLight(A.fx, this.tail(s, 6), s.p, s.color);
    else canisterLight(A.fx, this.tail(s, 1.6), s.p, s.color);
    const m = s.mesh;
    if (!m) return;
    // Larger than in the hand, or nobody would see it go.
    m.scale.setScalar(s.kind === 'blade' ? 1.6 : 1.5);
    m.position.copy(s.p);
    side.crossVectors(step, c.set(0, 1, 0));
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    c.crossVectors(side, step);
    m.quaternion.setFromRotationMatrix(m4.makeBasis(side, c, step.negate()));
    if (s.kind === 'blade') {
      s.turn! += dt * 46;
      m.quaternion.multiply(q0.setFromAxisAngle(c.set(0, 0, 1), s.tilt!)).multiply(q0.setFromAxisAngle(c.set(0, 1, 0), -s.turn!));
    } else {
      s.turn! += dt * 11;
      m.quaternion.multiply(q0.setFromAxisAngle(c.set(1, 0, 0), -s.turn!));
    }
  }

  /** Thrown high, bursts on whatever it meets first. */
  private canister(s: Flying, dt: number): boolean {
    const A = this.arena;
    s.v.y -= DROP * dt;
    const d = s.v.length() * dt;
    step.copy(s.v).normalize();
    const wall = A.solids.ray(s.p.x, s.p.y, s.p.z, step.x, step.y, step.z, d);
    const max = wall ? wall.dist : d;
    if (wall) n.set(wall.nx, wall.ny, wall.nz);
    const hit = firstTarget(A.targets, s.p, step, max, (t) => t === s.from || !enemies(s.from.team, t.team), 0.14);
    if (hit || wall) {
      hitAt.copy(s.p).addScaledVector(step, hit ? hit.dist : max);
      if (!hit) hitAt.addScaledVector(n, 0.12);
      this.burst(s, hitAt);
      return true;
    }
    s.p.addScaledVector(step, d);
    this.show(s, dt);
    this.whizz(s, 5);
    return s.t > 7;
  }

  private burst(s: Flying, at: THREE.Vector3): void {
    this.arena.blast(at.clone(), s.burst!.r, s.burst!.damage, s.from, 5, s.kind === 'canister');
    this.onBurst?.(s, at);
  }
}
