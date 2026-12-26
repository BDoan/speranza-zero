import * as THREE from 'three';
import { T } from '../config/tuning';
import { Damage, HitResult, Target, Team } from '../combat/targets';
import { Shape } from '../entities/robots';
import { Feet, PULL } from '../world/fall';
import { EntityLight } from '../world/materials';
import { Arena } from './arena';
import { Area } from './nav';
import { SenseSpec, Senses, Track } from './senses';

let ids = 10;
export const nextId = () => ids++;

export type Mode = 'patrol' | 'look' | 'search' | 'fight' | 'dead';

export const turnTo = (a: number, b: number, max: number): number => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + Math.max(-max, Math.min(max, d));
};

export const angleBetween = (a: number, b: number): number => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export interface FoeSpec {
  name: string;
  hp: number;
  shield: number;
  radius: number;
  tall: number;
  /** Room it needs to walk. */
  wide: number;
  senses: SenseSpec;
}

/** What every enemy has in common: senses, moods, walking, pain and dying. */
export abstract class Foe implements Target {
  public readonly id = nextId();
  public alive = true;
  public readonly pos = new THREE.Vector3();
  public readonly vel = new THREE.Vector3();
  public yaw = Math.random() * 6.28;
  public hp: number;
  public readonly maxHp: number;
  public shield: number;
  public readonly maxShield: number;
  public mode: Mode = 'patrol';
  public readonly senses: Senses;
  public track: Track | null = null;
  public home = new THREE.Vector3();
  public roam = 16;
  /** Those who live in a house keep to their own floor as long as nobody disturbs them. */
  public post: Area | null = null;
  /** Seconds since it died. */
  public deadFor = 0;
  /** When something of it could last be seen. */
  public glimpsed = -1;
  /** Which part that was, and whether it was where the camera looks. */
  public inSight = 0;
  public watched = false;
  /** How simple it is drawn: 0 with every triangle. */
  public step = 0;
  public stunned = 0;
  /** Something else moves it now, after its end. */
  public carried = false;
  /** Its speed, and how hard it hits the player: 1 = as it was made. */
  public slow = 1;
  public might = 1;
  /** It has somewhere else to be, for so many seconds. */
  private errand: { to: THREE.Vector3; left: number; hurry: number } | null = null;
  /** While this lasts it slides on, and its own feet do little. */
  private thrown = 0;
  /** Set for flyers. */
  protected flying = false;
  protected path: THREE.Vector3[] = [];
  protected goal = new THREE.Vector3(NaN, 0, 0);
  protected timer = 0;
  protected modeTime = 0;
  protected repath = 0;
  /** Seconds a big one has stood before a door that is too small for it. */
  private shut = 0;
  private sulk = 0;
  private stuck = 0;
  private lastAt = new THREE.Vector3();
  private poise = 0;
  private lightWait = 0;
  protected readonly feet = new Feet();
  protected want = new THREE.Vector3();

  constructor(
    public readonly spec: FoeSpec,
    public team: Team,
    protected arena: Arena
  ) {
    this.maxHp = this.hp = spec.hp * T.foeHealth.v;
    this.maxShield = this.shield = spec.shield * T.foeHealth.v;
    this.senses = new Senses(this, spec.senses, arena);
  }

  public get name(): string {
    return this.spec.name;
  }

  public abstract readonly reach: number;
  /** The model in the scene. */
  public abstract get body(): THREE.Object3D;
  public abstract center(out: THREE.Vector3): THREE.Vector3;
  public abstract aimAt(out: THREE.Vector3): THREE.Vector3;
  public abstract eye(out: THREE.Vector3): THREE.Vector3;
  public abstract shapes(): Shape[];
  /** The looks: move the model to where the enemy is. */
  public abstract draw(dt: number): void;
  /** How it is drawn: higher steps with fewer triangles; `hidden` leaves out all but its shadow. */
  public abstract detail(step: number, hidden: boolean): void;
  protected abstract fight(dt: number, t: Track): void;
  protected abstract patrol(dt: number): void;
  protected abstract entityLight(): EntityLight;
  public abstract dispose(): void;

  /** Is sure that somebody is there, but wrong about who it is, and lets it be. */
  protected mistakes(_t: Track): boolean {
    return false;
  }
  /** Called when the mood changes. */
  protected onMode(_to: Mode, _from: Mode): void {}
  protected onDeath(_by: Target | null): void {}
  /** Multiplies damage by where it hit. */
  protected zoneFactor(_d: Damage): { k: number; feel: HitResult['feel'] } {
    return { k: 1, feel: 'metal' };
  }
  protected onZone(_d: Damage, _dealt: number): string | undefined {
    return undefined;
  }

  public place(p: THREE.Vector3, yaw = this.yaw): this {
    this.pos.copy(p);
    this.home.copy(p);
    this.lastAt.copy(p);
    this.yaw = yaw;
    return this;
  }

  /** Takes up its pose at once, before anybody has looked. */
  public pose(): void {
    this.arena.light(this.pos, this.entityLight());
    for (let i = 0; i < 3; i++) this.draw(0.5);
  }

  public update(dt: number): void {
    if (!this.alive) {
      this.deadFor += dt;
      this.slump(dt);
      this.draw(dt);
      return;
    }
    this.senses.update(dt, this.mode === 'fight');
    this.think(dt);
    this.want.multiplyScalar(this.slow);
    if (this.stunned > 0) {
      this.stunned -= dt;
      this.want.multiplyScalar(0);
    }
    this.move(dt);
    this.lightWait -= dt;
    if (this.lightWait <= 0) {
      this.lightWait = 0.12;
      this.arena.light(this.pos, this.entityLight());
    }
    this.draw(dt);
  }

  private setMode(m: Mode): void {
    if (m === this.mode) return;
    const from = this.mode;
    this.mode = m;
    this.modeTime = 0;
    this.onMode(m, from);
  }

  private think(dt: number): void {
    this.modeTime += dt;
    if (this.sulk > 0) {
      this.sulk -= dt;
      this.senses.keen = this.sulk > 0 ? 0.25 : 1;
    } else if (this.mode === 'fight') this.senses.keen = 1;
    this.want.set(0, 0, 0);
    if (this.errand) {
      this.run(this.errand, dt);
      return;
    }
    const t = (this.track = this.senses.best());
    if (this.stunned > 0) return;
    if (!t || t.level < 0.3) {
      if (this.mode !== 'patrol') this.setMode('patrol');
      this.patrol(dt);
      return;
    }
    if (t.level >= 1 && t.unseen < 3.2) {
      if (this.spec.wide > 1 && this.lockedOut(dt, t)) return;
      if (this.mode !== 'fight') {
        if (this.mistakes(t)) return;
        if (t.target === this.arena.player && this.arena.crowded(this, t.grudge)) {
          if (this.mode !== 'look') this.setMode('look');
          this.yaw = turnTo(this.yaw, Math.atan2(t.last.x - this.pos.x, t.last.z - this.pos.z), 2.6 * dt);
          return;
        }
        this.setMode('fight');
        this.arena.alarm(this, t.target, t.last, 24);
      }
      this.fight(dt, t);
      return;
    }
    if (t.level >= 1) {
      if (this.mode !== 'search') this.setMode('search');
      this.search(dt, t);
      return;
    }
    // Something was there. Look first, then go and see.
    if (this.mode !== 'look') this.setMode('look');
    this.yaw = turnTo(this.yaw, Math.atan2(t.last.x - this.pos.x, t.last.z - this.pos.z), 2.6 * dt);
    if (this.modeTime > 1.3) this.search(dt, t, 0.6);
  }

  /** For so many seconds it goes there and thinks of nothing else, however hard one shoots at it. */
  public send(to: THREE.Vector3, seconds: number, hurry = 1): void {
    if (!this.alive) return;
    this.errand = { to: to.clone(), left: seconds, hurry };
    this.stop();
    this.repath = 0;
  }

  /** It is on its way somewhere, because somebody has told it to. */
  public get sent(): boolean {
    return !!this.errand;
  }

  private run(e: { to: THREE.Vector3; left: number; hurry: number }, dt: number): void {
    // Whatever it was after is forgotten.
    this.senses.tracks.clear();
    this.track = null;
    if (this.mode !== 'patrol') this.setMode('patrol');
    if ((e.left -= dt) <= 0 || (this.stunned <= 0 && this.walkTo(dt, e.to, this.pace() * e.hurry, true))) this.errand = null;
    if (!this.errand) this.stop();
  }

  /** What does not fit through the door gives up after a while and waits farther off. */
  private lockedOut(dt: number, t: Track): boolean {
    const near = Math.hypot(t.last.x - this.pos.x, t.last.z - this.pos.z) < 10;
    this.shut = near && !t.visible && this.arena.nav.space(t.last) < this.spec.wide ? this.shut + dt : Math.max(0, this.shut - dt * 2);
    if (this.shut < 6) return false;
    this.shut = 0;
    this.sulk = 9;
    this.senses.forget(t.target.id);
    this.home.copy(this.arena.nav.somewhere(this.pos, 11, 19, this.spec.wide));
    this.setMode('patrol');
    return true;
  }

  protected search(dt: number, t: Track, hurry = 0.85): void {
    if (Math.hypot(t.last.x - this.pos.x, t.last.z - this.pos.z) > 2.6 || Math.abs(t.last.y - this.pos.y) > 2) {
      if (!this.walkTo(dt, t.last, this.pace() * hurry)) return;
    }
    // Nothing here: turn around, then widen the search.
    this.timer -= dt;
    this.yaw += Math.sin(this.modeTime * 1.3) * 1.5 * dt;
    if (this.timer <= 0) {
      this.timer = rnd(1.8, 3.2);
      t.last.copy(this.arena.nav.somewhere(t.last, 3, 9, this.spec.wide));
    }
  }

  protected pace(): number {
    return 3;
  }

  /** Where to stroll next: so many metres from a place, or anywhere on its post. */
  protected stroll(from: THREE.Vector3, min: number, max: number, wide = this.spec.wide): THREE.Vector3 {
    return this.post ? this.arena.nav.within(this.post, wide) : this.arena.nav.somewhere(from, min, max, wide);
  }

  /** Walks towards a place, round everything in between. True when it is there. */
  protected walkTo(dt: number, to: THREE.Vector3, speed: number, face = true, avoid?: { p: THREE.Vector3; r: number; cost: number }): boolean {
    const A = this.arena;
    const d = Math.hypot(to.x - this.pos.x, to.z - this.pos.z);
    const rise = Math.abs(to.y - this.pos.y);
    if (d < 0.7 && rise < 1.6) return true;
    this.repath -= dt;
    const moved = Number.isNaN(this.goal.x) || Math.hypot(to.x - this.goal.x, to.y - this.goal.y, to.z - this.goal.z) > Math.min(2.5, 0.6 + (d + rise) * 0.12);
    if ((moved && this.repath <= 0) || !this.path.length) {
      if (this.repath <= 0 && A.mayPath()) {
        A.nav.path(this.pos, to, this.spec.wide, this.path, avoid);
        this.goal.copy(to);
        this.repath = rnd(0.35, 0.6);
      }
    }
    if (!this.path.length) return false;
    let next = this.path[0];
    while (this.path.length > 1) {
      const near = Math.hypot(next.x - this.pos.x, next.z - this.pos.z);
      if (near > 0.8 || (near > 0.3 && !A.nav.reach(this.pos, this.path[1]))) break;
      this.path.shift();
      next = this.path[0];
    }
    v0.set(next.x - this.pos.x, 0, next.z - this.pos.z);
    const left = v0.length();
    if (this.path.length === 1 && left < 0.6) {
      this.path.length = 0;
      this.goal.x = NaN;
      return d < 1.6;
    }
    v0.divideScalar(left || 1);
    const slow = this.path.length === 1 ? Math.min(1, left / 1.2 + 0.25) : 1;
    this.want.copy(v0).multiplyScalar(speed * T.foeSpeed.v * slow);
    if (face) this.yaw = turnTo(this.yaw, Math.atan2(v0.x, v0.z), 6.5 * dt);
    // Caught on something: forget this way.
    if (this.lastAt.distanceToSquared(this.pos) > 0.09) {
      this.lastAt.copy(this.pos);
      this.stuck = 0;
    } else if ((this.stuck += dt) > 0.9) {
      this.stuck = 0;
      this.path.length = 0;
      this.repath = 0;
      this.pos.x += rnd(-0.3, 0.3);
      this.pos.z += rnd(-0.3, 0.3);
    }
    return false;
  }

  protected stop(): void {
    this.path.length = 0;
    this.goal.x = NaN;
  }

  protected accel(): number {
    return 9;
  }

  protected move(dt: number): void {
    const A = this.arena;
    this.thrown -= dt;
    const k = 1 - Math.exp(-(this.thrown > 0 ? Math.min(3.4, this.accel()) : this.accel()) * dt);
    this.vel.x += (this.want.x - this.vel.x) * k;
    this.vel.z += (this.want.z - this.vel.z) * k;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    // Nobody stands inside somebody else.
    for (const o of A.targets) {
      if (o === this || !o.alive) continue;
      const r = this.spec.radius + ((o as Partial<Foe>).spec?.radius ?? 0.36);
      const dx = this.pos.x - o.pos.x;
      const dz = this.pos.z - o.pos.z;
      const q = dx * dx + dz * dz;
      if (q > r * r || q < 1e-6 || Math.abs(o.pos.y - this.pos.y) > 2.2) continue;
      const d = Math.sqrt(q);
      const f = ((r - d) / d) * 0.6;
      this.pos.x += dx * f;
      this.pos.z += dz * f;
    }
    if (!this.flying) {
      A.solids.push(this.pos, this.spec.radius, this.spec.tall);
      const hit = this.feet.step(this.pos, A.solids.height(this.pos.x, this.pos.z, this.pos.y), dt, 16);
      if (hit > 4) this.landed(hit);
    }
  }

  /** Came down hard, at this many metres per second. */
  protected landed(speed: number): void {
    this.stunned = Math.max(this.stunned, Math.min(1.2, speed * 0.06));
    this.stop();
    this.arena.fx.dust(this.pos, 0.5 + this.spec.radius, 5);
    this.arena.sound.play('land', this.pos, Math.min(1, speed * 0.08));
  }

  /** Turns towards a target. */
  protected face(p: THREE.Vector3, rate: number, dt: number): number {
    const to = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
    this.yaw = turnTo(this.yaw, to, rate * dt);
    return Math.abs(angleBetween(this.yaw, to));
  }

  /** Where a shot has to go to meet a moving target. */
  protected lead(t: Track, speed: number, from: THREE.Vector3, out: THREE.Vector3, share = 1): THREE.Vector3 {
    t.target.center(out);
    if (!t.visible) out.set(t.last.x, t.last.y + 1.1, t.last.z);
    const d = out.distanceTo(from) / speed;
    return out.addScaledVector(t.target.vel, d * share);
  }

  public hurt(d: Damage): HitResult {
    if (!this.alive) return { dealt: 0, feel: 'none', killed: false };
    const z = this.zoneFactor(d);
    let amount = d.amount * z.k;
    // Enemies settle their own fights quickly, so that they matter while you watch.
    if (d.from && d.from !== this.arena.player) amount *= 2.3;
    let feel = z.feel;
    let dealt = 0;
    if (this.shield > 0 && d.kind !== 'fire') {
      const s = Math.min(this.shield, amount * d.shield);
      this.shield -= s;
      amount -= s / d.shield;
      dealt += s;
      feel = feel === 'weak' ? 'weak' : 'shield';
      if (this.shield <= 0) {
        this.arena.fx.shatter(this.center(v1), 1);
        this.arena.sound.play('shieldbreak', this.pos, d.from === this.arena.player ? 1 : 0.6);
      }
    }
    this.hp -= amount;
    dealt += amount;
    const broke = this.onZone(d, amount);
    this.flinch(d, amount);
    if (d.from) this.senses.know(d.from, v1.copy(d.from.pos), dealt * (d.from.team === 'wardens' ? 0.6 : 1));
    const killed = this.alive && this.hp <= 0;
    if (killed) this.die(d.from);
    return { dealt, feel, killed, broke };
  }

  /** Enough damage at once makes it stumble. */
  protected poiseMax(): number {
    return this.maxHp * 0.3;
  }

  protected stagger(_strength: number): void {}

  /** Stopped for `seconds` by something stronger than a bullet. */
  public daze(seconds: number): void {
    if (!this.alive) return;
    this.stagger(0);
    this.stunned = Math.max(this.stunned, seconds);
  }

  /** Thrown off its feet along `dir`: metres per second over the ground, and up. The heavier, the less. Works on the dead too. */
  public toss(dir: THREE.Vector3, push: number, up = 0): void {
    const light = 1 / (1 + this.maxHp / 420);
    const flat = Math.hypot(dir.x, dir.z) || 1;
    if (push * light > 1) {
      this.vel.x += (dir.x / flat) * push * light;
      this.vel.z += (dir.z / flat) * push * light;
      this.thrown = 0.5;
    }
    if (this.flying || up * light < 2.4) return;
    // Not through the ceiling.
    const roof = this.arena.solids.ray(this.pos.x, this.pos.y + this.spec.tall * 0.8, this.pos.z, 0, 1, 0, 5);
    const room = roof ? Math.max(0, roof.dist - this.spec.tall * 0.25) : 5;
    this.feet.toss(Math.min(up * light, Math.sqrt(2 * PULL * room)));
  }

  /** The dead slide on a little, and come down when they were in the air. */
  private slump(dt: number): void {
    const A = this.arena;
    if (this.flying || this.carried || (!this.feet.falling && this.vel.x ** 2 + this.vel.z ** 2 < 0.05)) return;
    const k = Math.exp(-(this.feet.falling ? 0.5 : 6) * dt);
    this.vel.x *= k;
    this.vel.z *= k;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    A.solids.push(this.pos, Math.min(0.5, this.spec.radius), 0.7);
    const hit = this.feet.step(this.pos, A.solids.height(this.pos.x, this.pos.z, this.pos.y), dt, 16);
    if (hit < 3) return;
    A.fx.dust(this.pos, 0.5 + this.spec.radius, 5);
    A.sound.play('land', this.pos, Math.min(1, hit * 0.09));
  }

  protected flinch(d: Damage, amount: number): void {
    this.poise += amount;
    if (this.poise > this.poiseMax()) {
      this.poise = 0;
      this.stagger(amount / this.maxHp);
    }
    void d;
  }

  public die(by: Target | null): void {
    if (!this.alive) return;
    this.alive = false;
    this.mode = 'dead';
    this.arena.tokens.drop(this.id);
    this.onDeath(by);
    this.arena.killed(this, by);
  }

  /** 0..1: how sure it is about the player; for the marks on the screen. */
  public notice(): number {
    return this.senses.tracks.get(this.arena.player.id)?.level ?? 0;
  }
}
