import * as THREE from 'three';
import { T } from '../config/tuning';
import { enemies, Target } from '../combat/targets';
import { Arena } from './arena';

export interface SenseSpec {
  /** Metres. */
  sight: number;
  /** Half of the angle it sees, in radians. */
  cone: number;
  /** Notices everything closer than this, whatever the direction. */
  near: number;
  /** Seconds to be sure of something right in front of it. */
  quick: number;
  ears: number;
}

export interface Track {
  target: Target;
  /** 0 = nothing, 0.35 = suspicious, 1 = sure. */
  level: number;
  visible: boolean;
  last: THREE.Vector3;
  vel: THREE.Vector3;
  unseen: number;
  /** Seconds in view without a break. */
  watched: number;
  /** Pain it caused lately. */
  grudge: number;
}

/** Machines find out who hides behind their face when they are this close: metres. */
const UNMASKED = 3.2;

const eye = new THREE.Vector3();
const c = new THREE.Vector3();

/** Metres between two places as ears count them: a floor in between swallows as much as ten metres of air. */
export const apart = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z, Math.max(0, Math.abs(a.y - b.y) - 1.5) * 5);

/** What one enemy sees, hears and remembers. */
export class Senses {
  public readonly tracks = new Map<number, Track>();
  /** 1 = wide awake. Less: dozing, sees and hears only what is close. 0 = switched off: nothing but pain gets through. */
  public keen = 1;
  private wait = Math.random() * 0.13;

  constructor(
    private owner: Target & { yaw: number; eye(out: THREE.Vector3): THREE.Vector3 },
    private spec: SenseSpec,
    private arena: Arena
  ) {}

  private track(t: Target): Track {
    let r = this.tracks.get(t.id);
    if (!r) {
      r = { target: t, level: 0, visible: false, last: t.pos.clone(), vel: new THREE.Vector3(), unseen: 99, watched: 0, grudge: 0 };
      this.tracks.set(t.id, r);
    }
    return r;
  }

  public update(dt: number, fighting: boolean): void {
    this.wait -= dt;
    for (const r of this.tracks.values()) {
      r.grudge *= Math.exp(-0.25 * dt);
      if (r.visible) r.watched += dt;
      else r.unseen += dt;
    }
    if (this.wait > 0) return;
    const step = 0.13;
    this.wait += step;
    const o = this.owner;
    o.eye(eye);
    const fx = Math.sin(o.yaw);
    const fz = Math.cos(o.yaw);
    const cone = Math.cos(fighting ? Math.min(2.6, this.spec.cone * 1.7) : this.spec.cone);
    for (const t of this.arena.targets) {
      if (t === o || t.unnoticed || !enemies(o.team, t.team)) continue;
      if (!t.alive) {
        this.tracks.delete(t.id);
        continue;
      }
      const hide = (t as Target & { cover?: number }).cover ?? 1;
      let sight = this.spec.sight * this.arena.sight * T.foeSight.v * (fighting ? 1.25 : hide * this.keen);
      // Machines and lifters mind their own business until they meet: the valley must not fight itself empty.
      if (t !== this.arena.player && !(this.tracks.get(t.id)?.grudge ?? 0)) sight = Math.min(sight, 21);
      if (this.fooled(t)) sight = Math.min(sight, UNMASKED);
      const dx = t.pos.x - eye.x;
      const dz = t.pos.z - eye.z;
      const d = Math.hypot(dx, dz);
      const known = this.tracks.get(t.id);
      if (d > sight * 1.02) {
        if (known) this.lose(known, step);
        continue;
      }
      const near = d < this.spec.near * (fighting ? 1.4 : hide * Math.min(1, this.keen * 2));
      const ahead = d < 0.01 ? 1 : (dx * fx + dz * fz) / d;
      let sees = near || ahead > cone;
      if (sees) {
        t.center(c);
        sees = this.arena.solids.clear(eye.x, eye.y, eye.z, c.x, c.y, c.z);
        if (!sees && t === this.arena.player) sees = this.arena.solids.clear(eye.x, eye.y, eye.z, c.x, c.y + 0.55, c.z);
      }
      if (!sees) {
        if (known) this.lose(known, step);
        continue;
      }
      const r = known ?? this.track(t);
      const far = d / sight;
      const seconds = near ? this.spec.quick * 0.6 : this.spec.quick * (1 + 5.5 * far * far) * (ahead > 0.8 ? 1 : 1.6);
      if (!r.visible) {
        r.watched = 0;
        r.visible = true;
      }
      r.level = Math.min(1, r.level + (step / seconds) * (fighting ? 3 : 1));
      if (r.level > 0.3) {
        r.last.copy(t.pos);
        r.vel.copy(t.vel);
        r.unseen = 0;
      }
    }
  }

  private fooled(t: Target): boolean {
    return !!t.masked && this.owner.team === 'wardens';
  }

  private lose(r: Track, dt: number): void {
    r.visible = false;
    if (r.level < 1) r.level = Math.max(0, r.level - dt * 0.12);
    else if (r.unseen > 14) r.level = 0.3;
    if (r.level <= 0) this.tracks.delete(r.target.id);
  }

  /** Could it hear this, and would it mind? */
  public hears(p: THREE.Vector3, loud: number, from: Target | null): boolean {
    const o = this.owner;
    if (!from || from === o || from.unnoticed || !from.alive || !enemies(o.team, from.team) || this.fooled(from)) return false;
    return apart(o.pos, p) < loud * this.spec.ears * this.keen;
  }

  /**
   * Something made a noise. Loud and close means more certain, but never completely sure.
   * The curious go and see; the others only lift their heads.
   */
  public hear(p: THREE.Vector3, loud: number, from: Target | null, curious = true): boolean {
    if (!from || !this.hears(p, loud, from)) return false;
    const d = apart(this.owner.pos, p);
    const r = this.track(from);
    const clear = 1 - d / (loud * this.spec.ears);
    if (r.level < 1) r.level = Math.max(r.level, curious ? Math.min(0.92, 0.42 + clear * 0.5) : 0.4);
    if (!r.visible) {
      const miss = Math.min(7, d * 0.14);
      r.last.set(p.x + (Math.random() - 0.5) * miss, p.y, p.z + (Math.random() - 0.5) * miss);
      r.unseen = Math.min(r.unseen, 0.5);
    }
    return true;
  }

  /** A friend called, or a shot hit: now it knows. */
  public know(t: Target, at: THREE.Vector3, grudge = 0): void {
    if (!t.alive || t.unnoticed || !enemies(this.owner.team, t.team) || (!this.keen && !grudge)) return;
    const r = this.track(t);
    r.level = 1;
    r.grudge += grudge;
    if (!r.visible) {
      r.last.copy(at);
      r.unseen = 0;
    }
  }

  public forget(id: number): void {
    this.tracks.delete(id);
  }

  /** Whoever matters most right now. */
  public best(): Track | null {
    let best: Track | null = null;
    let top = -Infinity;
    const p = this.owner.pos;
    for (const r of this.tracks.values()) {
      if (!r.target.alive) {
        this.tracks.delete(r.target.id);
        continue;
      }
      const d = p.distanceTo(r.last);
      const s = r.level * 60 + (r.visible ? 22 : 0) - d * 0.9 - r.unseen * 2 + r.grudge * 0.35;
      if (s > top) {
        top = s;
        best = r;
      }
    }
    return best;
  }
}
