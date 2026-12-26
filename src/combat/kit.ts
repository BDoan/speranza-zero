import * as THREE from 'three';
import { Arena } from '../ai/arena';
import { Foe, rnd } from '../ai/foe';
import { T } from '../config/tuning';
import type { Player } from '../engine/player';
import { wornOf } from '../entities/worn';
import { feathers, strike } from '../fx/arsenal';
import { put } from '../systems/armory';
import type { LootBox } from '../world/loot';
import { Perks, perksOf } from './perks';
import { Damage, enemies, Target } from './targets';

/** Machines remember for this long that somebody with their face has shot. */
const SHOWN = 12;
/** …or has called a lift. */
const CALLED = 25;
/** The Backfire has to cool down before it goes off again. */
const COOL = 20;
/** Seconds between two lightnings of the Hair Raiser. */
const BEAT = 0.9;
/** The canary sings while nobody bad is this close. */
const QUIET = 30;

const c = new THREE.Vector3();
const e = new THREE.Vector3();
const q = new THREE.Quaternion();
const m = new THREE.Matrix4();
const s = new THREE.Vector3();
const turn = new THREE.Euler(0, 0, 0, 'YXZ');
const col = new THREE.Color();

/** What a piece of gear is up to, for the screen. */
export interface Sign {
  key: string;
  /** It would work right now. */
  on: boolean;
  /** 0..1: how far it is on the way back. */
  v: number;
}

/** The raid, as far as the gear needs to know it. */
export interface Ground extends Arena {
  readonly foes: Foe[];
  readonly boxes: LootBox[];
}

/** Rings where somebody has stepped and frames round things worth opening. They shine through walls. */
class Marks {
  private rings: THREE.InstancedMesh;
  private frames: THREE.InstancedMesh;
  private steps: { p: THREE.Vector3; age: number; size: number; color: string }[] = [];
  private clock = 0;

  constructor(private scene: THREE.Object3D) {
    const paint = (): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    this.rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.8, 1, 28).rotateX(-Math.PI / 2), paint(), 40);
    this.frames = new THREE.InstancedMesh(new THREE.RingGeometry(0.62, 1, 4), paint(), 16);
    for (const x of [this.rings, this.frames]) {
      x.count = 0;
      x.frustumCulled = false;
      x.renderOrder = 40;
      scene.add(x);
    }
  }

  public step(p: THREE.Vector3, size: number, color: string): void {
    if (this.steps.length >= 40) this.steps.shift();
    this.steps.push({ p: p.clone(), age: 0, size, color });
  }

  public update(dt: number, boxes: LootBox[], eye: THREE.Vector3, far: number, yaw: number, pitch: number): void {
    this.clock += dt;
    let n = 0;
    for (let i = this.steps.length - 1; i >= 0; i--) {
      const x = this.steps[i];
      if ((x.age += dt) > 0.95) {
        this.steps.splice(i, 1);
        continue;
      }
      const k = x.age / 0.95;
      const r = x.size * (0.25 + 0.95 * Math.sqrt(k));
      this.rings.setMatrixAt(n, m.compose(x.p, q.identity(), s.set(r, 1, r)));
      this.rings.setColorAt(n++, col.set(x.color).multiplyScalar(3 * (1 - k) ** 1.4));
    }
    this.rings.count = n;
    n = 0;
    if (far) {
      q.setFromEuler(turn.set(pitch, yaw, 0));
      const beat = 0.8 + 0.2 * Math.sin(this.clock * 4);
      for (const b of boxes) {
        const d = b.pos.distanceTo(eye);
        if (b.opened || d > far || n >= 16) continue;
        const r = 0.15 + d * 0.013;
        this.frames.setMatrixAt(n, m.compose(e.copy(b.pos).setY(b.pos.y + 0.95), q, s.set(r, r, r)));
        this.frames.setColorAt(n++, col.set(b.kind === 'pod' ? '#ff8a2e' : '#ffd25e').multiplyScalar(2.6 * beat * Math.min(1, (far - d) / 4)));
      }
    }
    this.frames.count = n;
    for (const x of [this.rings, this.frames]) {
      x.instanceMatrix.needsUpdate = true;
      if (x.instanceColor) x.instanceColor.needsUpdate = true;
    }
  }

  public dispose(): void {
    for (const x of [this.rings, this.frames]) {
      this.scene.remove(x);
      x.geometry.dispose();
      (x.material as THREE.Material).dispose();
      x.dispose();
    }
  }
}

/** The canary on its way out. */
class Bird {
  private body = new THREE.Group();
  private wings: THREE.Mesh[] = [];
  private age = 0;
  private from = new THREE.Vector3();
  private geometries: THREE.BufferGeometry[] = [];
  private paint = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc814').multiplyScalar(0.9), side: THREE.DoubleSide });
  private dark = new THREE.MeshBasicMaterial({ color: '#e06a10' });

  constructor(
    private scene: THREE.Object3D,
    at: THREE.Vector3,
    private yaw: number
  ) {
    this.from.copy(at);
    const make = (g: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh => {
      this.geometries.push(g);
      const x = new THREE.Mesh(g, mat);
      this.body.add(x);
      return x;
    };
    make(new THREE.SphereGeometry(0.052, 10, 7).scale(0.8, 0.85, 1.35), this.paint);
    make(new THREE.SphereGeometry(0.036, 9, 7).translate(0, 0.038, -0.062), this.paint);
    make(new THREE.ConeGeometry(0.011, 0.03, 5).rotateX(-Math.PI / 2).translate(0, 0.034, -0.108), this.dark);
    make(new THREE.ConeGeometry(0.03, 0.09, 4).rotateX(-Math.PI / 2).scale(1, 0.25, 1).translate(0, 0.012, 0.1), this.paint);
    for (const x of [-1, 1]) {
      const wing = new THREE.BufferGeometry();
      wing.setAttribute('position', new THREE.Float32BufferAttribute([0.02 * x, 0.02, -0.045, 0.02 * x, 0.02, 0.05, 0.17 * x, 0.02, 0.02, 0.02 * x, 0.02, -0.045, 0.17 * x, 0.02, 0.02, 0.13 * x, 0.02, -0.04], 3));
      this.wings.push(make(wing, this.paint));
    }
    scene.add(this.body);
  }

  /** False once it is gone. */
  public update(dt: number): boolean {
    this.age += dt;
    const t = this.age;
    // Up and away, ahead of whoever it leaves behind, in wide curves.
    const far = 1.6 * t + 0.9 * t * t;
    const side = Math.sin(t * 3.1) * Math.min(1.5, 0.7 * t);
    this.body.position.set(
      this.from.x - Math.sin(this.yaw) * far + Math.cos(this.yaw) * side,
      this.from.y + 0.25 + 1.15 * t + 0.35 * t * t,
      this.from.z - Math.cos(this.yaw) * far - Math.sin(this.yaw) * side
    );
    this.body.rotation.set(0.35, this.yaw - Math.cos(t * 3.1) * 0.8, 0, 'YXZ');
    this.body.scale.setScalar(1 + 0.35 * Math.min(1, t));
    this.wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * Math.sin(t * 46) * 0.95));
    return t < 4.5;
  }

  public dispose(): void {
    this.scene.remove(this.body);
    this.geometries.forEach((g) => g.dispose());
    this.paint.dispose();
    this.dark.dispose();
  }
}

/**
 * What the player's helmet, vest and backpack do while a raid runs. Everything that only changes a
 * number is in `Perks` and read where the number is needed. One for each raid.
 */
export class Kit {
  private marks: Marks | null = null;
  private walked = new Map<number, number>();
  /** Seconds until the machines believe the face again. */
  private known = 0;
  private cool = 0;
  private wait = 0;
  private song = 3;
  private flown = false;
  private bird: Bird | null = null;
  private side = 1;

  constructor(
    private arena: Ground,
    private feed: (text: string, kind: 'info' | 'good' | 'bad') => void
  ) {
    const p = this.me;
    p.onBroke = () => this.broke();
    p.onDoom = () => this.spared();
    this.look();
  }

  /** Only some gear needs rings and frames. */
  private look(): void {
    if (!this.marks && (this.perks.ears || this.perks.finds)) this.marks = new Marks(this.arena.scene);
  }

  /** Something found on the way goes on at once, by its key in the armory, with all it does. Who owns it at home is not decided here. */
  public dress(key: string): void {
    const p = this.me;
    put(p.loadout, key);
    p.perks = perksOf(p.loadout, p.boons);
    p.person.wear({ ...p.person.outfit, worn: wornOf(p.loadout) });
    this.look();
  }

  private get me(): Player {
    return this.arena.player as Player;
  }

  private get perks(): Perks {
    return this.me.perks;
  }

  /** The gear that is ready to do something, or on its way back to it. */
  public get signs(): Sign[] {
    const P = this.perks;
    const out: Sign[] = [];
    if (P.mask) out.push({ key: 'helmet:borrowed', on: this.me.masked, v: this.me.masked ? 1 : 1 - this.hidingFor / SHOWN });
    if (P.bird) out.push({ key: 'helmet:canary', on: !this.flown, v: this.flown ? 0 : 1 });
    if (P.burst) out.push({ key: 'armor:blast', on: this.cool <= 0 && this.me.shield > 0, v: 1 - this.cool / COOL });
    return out;
  }

  // ------------------------------------------------------------------ the Borrowed Face

  private get hidingFor(): number {
    return Math.min(SHOWN, Math.max(0, this.known, SHOWN - this.me.quiet));
  }

  /** Something the wearer did tells the machines who is under the mask. */
  public reveal(seconds: number): void {
    this.known = Math.max(this.known, seconds);
  }

  /** The siren of a lift: every machine turns round to who has pulled the lever. */
  public called(): void {
    this.reveal(CALLED);
  }

  private face(dt: number): void {
    const p = this.me;
    this.known = Math.max(0, this.known - dt);
    const on = p.alive && this.known <= 0 && p.quiet > SHOWN;
    if (on === p.masked) return;
    p.masked = on;
    if (!p.alive) return;
    this.arena.sound.play(on ? 'mask-on' : 'mask-off', null, 0.5);
    this.feed(on ? 'Machines take you for one of theirs' : 'The machines see through your face', on ? 'good' : 'bad');
  }

  // ------------------------------------------------------------------ the Canary

  /** What should have killed the wearer. True when the bird has paid for it. */
  private spared(): boolean {
    if (!this.perks.bird || this.flown) return false;
    this.flown = true;
    const A = this.arena;
    const p = this.me;
    p.hp = 40;
    p.shield = Math.max(p.shield, p.maxShield * 0.5);
    p.bleed = 0;
    p.burn = 0;
    p.safe = 1.6;
    p.person.wear({ ...p.person.outfit, worn: { ...p.person.outfit.worn, helmet: 'cage' } });
    p.person.head(c).y += 0.3;
    this.bird = new Bird(A.scene, c, p.yaw);
    feathers(A.fx, c);
    A.fx.ring(c, 1.5, '#ffe27a', 0.45, 2.2);
    A.fx.shake += 0.4;
    A.sound.play('canary-out', null, 0.9);
    A.sound.quips.say('canary', 1.1);
    this.feed('The canary has left. The next one is yours.', 'bad');
    return true;
  }

  /** As in a mine: as long as it sings, all is well. */
  private sing(dt: number): void {
    if (this.flown || (this.song -= dt) > 0) return;
    const p = this.me;
    this.song = rnd(3.2, 6.5);
    if (!p.alive || p.quiet < 6 || p.calm < 6) return;
    for (const f of this.arena.foes) if (f.alive && enemies(f.team, 'player') && f.pos.distanceTo(p.pos) < QUIET) return;
    this.arena.sound.play('canary', null, 0.3, rnd(0.92, 1.14));
  }

  // ------------------------------------------------------------------ the Backfire and the Hair Raiser

  /** The shield has just gone out. */
  private broke(): void {
    if (!this.perks.burst || this.cool > 0) return;
    this.cool = COOL;
    const p = this.me;
    p.safe = Math.max(p.safe, 0.3);
    this.reveal(SHOWN);
    p.center(c);
    this.arena.fx.ring(c, this.perks.burst, '#ffcf5a', 0.4, 2.6);
    this.arena.blast(c.clone(), this.perks.burst, 120 * T.damage.v, p, 11);
    this.arena.sound.quips.say('backfire', 0.6);
  }

  /** Lightning for whoever fights the wearer and stands too close. It never gives away somebody who hides. */
  private coil(dt: number): void {
    if ((this.wait -= dt) > 0) return;
    const A = this.arena;
    const p = this.me;
    this.wait = 0.12;
    if (!p.alive || p.car) return;
    p.person.bone(this.side > 0 ? 'clavicle_l' : 'clavicle_r', c);
    c.y += 0.16;
    const from = c.clone();
    let best: Target | null = null;
    let near = this.perks.coil;
    for (const f of A.foes) {
      if (!f.alive || !enemies('player', f.team) || f.mode !== 'fight' || f.track?.target !== p) continue;
      f.aimAt(e);
      const d = e.distanceTo(from) - f.reach * 0.4;
      if (d > near || !A.solids.clear(from.x, from.y, from.z, e.x, e.y, e.z)) continue;
      near = d;
      best = f;
    }
    if (!best) return;
    this.wait = BEAT;
    const t = best;
    const bone = this.side > 0 ? 'clavicle_l' : 'clavicle_r';
    this.side = -this.side;
    t.aimAt(e);
    A.arsenal.arc((o) => p.person.bone(bone, o).setY(o.y + 0.16), (o) => t.aimAt(o), 0.2, 0.9);
    strike(A.fx, e, 0.8);
    A.fx.glow(from, 0.4, '#8fd0ff', 2.6, 0.12);
    A.sound.play('zap-jump', from, 0.8, rnd(0.8, 1));
    A.sound.quips.say('hair', 0.3);
    if (t.team === 'wardens') this.reveal(SHOWN);
    const d: Damage = { amount: 20 * T.damage.v, dir: e.clone().sub(from).normalize(), point: e.clone(), zone: 'body', from: p, kind: 'shock', pen: 50, shield: 1.4, armor: 1.2 };
    A.arsenal.struckBy(d, t);
  }

  // ------------------------------------------------------------------ the Long Ears and the Party Line

  private listen(dt: number): void {
    const p = this.me;
    for (const f of this.arena.foes) {
      if (!f.alive || f.pos.distanceTo(p.pos) > this.perks.ears) continue;
      const v = Math.hypot(f.vel.x, f.vel.z);
      const big = f.maxHp > 1000 ? 2.3 : f.team === 'wardens' ? 1 : 0.8;
      // Rotors are never still.
      const flies = f.pos.y - this.arena.solids.height(f.pos.x, f.pos.z, f.pos.y) > 1.2;
      if (v < 0.5 && !flies) continue;
      const left = (this.walked.get(f.id) ?? 0) - Math.max(v, flies ? 2.4 : 0) * dt;
      this.walked.set(f.id, left > 0 ? left : 1.35 * Math.sqrt(big));
      if (left > 0) continue;
      this.marks!.step(e.copy(f.pos).setY(f.pos.y + 0.06), big, f.team === 'wardens' ? '#ffb23a' : f.team === 'hostile' ? '#ff4a2c' : '#6dffa8');
    }
  }

  // ------------------------------------------------------------------ every frame

  public update(dt: number): void {
    const P = this.perks;
    const p = this.me;
    this.cool = Math.max(0, this.cool - dt);
    if (P.mask) this.face(dt);
    if (P.bird) this.sing(dt);
    if (P.coil) this.coil(dt);
    if (P.ears) this.listen(dt);
    this.marks?.update(dt, this.arena.boxes, p.pos, p.alive ? P.finds : 0, p.yaw, p.pitch);
    if (this.bird && !this.bird.update(dt)) {
      this.bird.dispose();
      this.bird = null;
    }
  }

  public dispose(): void {
    this.marks?.dispose();
    this.bird?.dispose();
  }
}
