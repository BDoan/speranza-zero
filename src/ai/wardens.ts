import * as THREE from 'three';
import { T } from '../config/tuning';
import { WARDEN } from '../config/names';
import { Damage, enemies, HitResult, Target } from '../combat/targets';
import { Machine, MachineKind, Shape } from '../entities/robots';
import { EntityLight } from '../world/materials';
import { Arena } from './arena';
import { angleBetween, Foe, FoeSpec, Mode, rnd, turnTo } from './foe';
import { Track } from './senses';

const CALM = '#7fdcff';
const ALERT = '#ffb52e';
const ANGRY = '#ff4320';

const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const dir = new THREE.Vector3();

const SPECS: Record<MachineKind, FoeSpec> = {
  skitter: { name: WARDEN.skitter, hp: 78, shield: 0, radius: 0.42, tall: 0.6, wide: 0.6, senses: { sight: 24, cone: 1.1, near: 4.5, quick: 0.35, ears: 1.1 } },
  shrike: { name: WARDEN.shrike, hp: 290, shield: 0, radius: 0.6, tall: 1, wide: 0.6, senses: { sight: 46, cone: 0.95, near: 6, quick: 0.55, ears: 0.8 } },
  cinder: { name: WARDEN.cinder, hp: 390, shield: 0, radius: 0.8, tall: 1.2, wide: 0.6, senses: { sight: 38, cone: 0.95, near: 6, quick: 0.6, ears: 0.8 } },
  wrecker: { name: WARDEN.wrecker, hp: 520, shield: 0, radius: 0.62, tall: 1.2, wide: 0.8, senses: { sight: 30, cone: 1.3, near: 6, quick: 0.5, ears: 1.2 } },
  mauler: { name: WARDEN.mauler, hp: 1900, shield: 0, radius: 0.85, tall: 1.8, wide: 1.1, senses: { sight: 40, cone: 1.0, near: 7, quick: 0.6, ears: 1.2 } },
  bulwark: { name: WARDEN.bulwark, hp: 4200, shield: 0, radius: 1.5, tall: 3, wide: 1.7, senses: { sight: 52, cone: 0.9, near: 8, quick: 0.8, ears: 1 } }
};

/** Whoever cares less than this for the rest of the world does not even hear the others call. */
const RAPT = 0.15;
/** How wide the ways of this one have to be: metres. */
export const roomFor = (kind: MachineKind): number => SPECS[kind].wide;

/** Shared by all machines: the glow that tells its mood, breaking, falling over. */
export abstract class Warden extends Foe {
  public readonly machine: Machine;
  public readonly reach: number;
  protected act = 'move';
  protected actTime = 0;
  protected cool = rnd(0.6, 1.6);
  protected charge = 0;
  /** Somebody special: what it is worth besides, what the screen says at its end, and what lies in its wreck. */
  public readonly fame: { xp: number; text: string; drops: string[] } | null = null;
  /** Nothing in its wreck is worth anything any more. */
  public spent = false;
  /** Lies folded up, with a light that breathes, until something wakes it. */
  private asleep = false;
  /** Stands at a place and looks at something, for years if it has to, and comes back when it has been disturbed. */
  private vigil: { place: THREE.Vector3; at: THREE.Vector3; keen: number } | null = null;

  /** `own`: where one of them differs from its kind. */
  constructor(
    public readonly kind: MachineKind,
    arena: Arena,
    own?: Partial<FoeSpec>
  ) {
    super({ ...SPECS[kind], ...own }, 'wardens', arena);
    this.machine = new Machine(kind, (x, z, y) => arena.solids.height(x, z, y));
    this.machine.mood(CALM, true);
    this.reach = this.machine.build.sphere * 1.05;
    arena.scene.add(this.machine.root);
  }

  protected entityLight(): EntityLight {
    return this.machine.light;
  }

  public center(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.pos).setY(this.pos.y + this.machine.build.height * this.machine.build.scale * this.body.scale.y);
  }

  public aimAt(out: THREE.Vector3): THREE.Vector3 {
    return this.center(out);
  }

  public eye(out: THREE.Vector3): THREE.Vector3 {
    return this.center(out);
  }

  public shapes(): Shape[] {
    return this.machine.solids();
  }

  /** Puts it to sleep where it stands. Those who tiptoe past have a chance. `off`: without power it wakes up from nothing but pain. */
  public nap(off = false): void {
    this.asleep = true;
    this.senses.keen = off ? 0 : 0.35;
    this.machine.crouch = 2;
  }

  /** Waits for somebody to switch the mains on. */
  public get off(): boolean {
    return this.asleep && !this.senses.keen;
  }

  public get dozes(): boolean {
    return this.asleep;
  }

  /** What happens the moment it wakes up. */
  public onWake: (() => void) | null = null;

  /** Now it has power: it gets up. */
  public rouse(): void {
    if (this.asleep) this.wake();
  }

  /** From now on it stands here, or at `place`, and looks at something. It cares little for the rest of the world: `keen`, 1 = wide awake. */
  public watch(at: THREE.Vector3, keen = 0.4, place = this.pos.clone()): void {
    this.vigil = { place, at, keen };
    if (this.mode === 'patrol') this.senses.keen = keen;
    if (this.pos.distanceTo(place) < 1) this.yaw = Math.atan2(at.x - this.pos.x, at.z - this.pos.z);
  }

  /** There is nothing to look at any more. */
  public leave(): void {
    this.vigil = null;
    this.senses.keen = 1;
  }

  /** It is where it wants to be, and nobody has disturbed it. */
  public get waiting(): boolean {
    return !!this.vigil && this.alive && this.mode === 'patrol' && this.pos.distanceTo(this.vigil.place) < 1.6;
  }

  /** It has a place to be at, and is not there yet. */
  public get late(): boolean {
    return !!this.vigil && !this.asleep && !this.waiting;
  }

  /** What it looks at is so good that it hears nobody call. */
  public get rapt(): boolean {
    return this.waiting && this.vigil!.keen < RAPT;
  }

  private wake(): void {
    this.asleep = false;
    this.onWake?.();
    this.senses.keen = 1;
    this.machine.crouch = 0;
    this.machine.glow = 1;
    this.stunned = Math.max(this.stunned, rnd(0.35, 0.8));
  }

  protected onMode(to: Mode, from: Mode): void {
    const A = this.arena;
    if (this.asleep) this.wake();
    if (this.vigil) {
      this.senses.keen = to === 'patrol' ? this.vigil.keen : 1;
      this.machine.crouch = 0;
    }
    this.machine.mood(to === 'fight' ? ANGRY : to === 'patrol' ? CALM : ALERT);
    if (to === 'fight' && from !== 'search') this.shout();
    else if (to === 'look') A.sound.play('notice', this.pos, 0.6, this.voice());
    else if (to === 'patrol') A.sound.play('calm', this.pos, 0.4, this.voice());
    if (to !== 'fight') this.setAct('move');
  }

  /** It has seen somebody. */
  protected shout(): void {
    this.arena.sound.play('alert', this.pos, 0.9, this.voice());
  }

  /** The giants let the whole valley know. */
  protected roar(sound: string, rate: number, reach: number): void {
    const A = this.arena;
    A.sound.play(sound, this.pos, 1, rate);
    A.fx.roar(this.eye(v0), reach);
    A.fx.shake += 0.7 * Math.max(0, 1 - this.pos.distanceTo(A.player.pos) / 40);
  }

  /** Small machines chirp, large ones growl. */
  protected voice(): number {
    return { skitter: 1.7, shrike: 1.25, cinder: 1, wrecker: 0.85, mauler: 0.62, bulwark: 0.42 }[this.kind];
  }

  protected setAct(a: string): void {
    this.act = a;
    this.actTime = 0;
  }

  /** May it attack now? Attacks on other enemies are free. */
  protected token(t: Track, kind: string, seconds: number): boolean {
    return t.target !== this.arena.player || this.arena.tokens.take(kind, this.id, seconds, this.arena.time);
  }

  protected giveToken(kind: string): void {
    this.arena.tokens.give(kind, this.id);
  }

  protected strike(t: Target, amount: number, from: THREE.Vector3, kind: Damage['kind'] = 'melee'): void {
    t.center(v3);
    const d = v3.clone().sub(from).normalize();
    t.hurt({ amount: amount * T.foeDamage.v, dir: d, point: v3.clone(), zone: 'body', from: this, kind, pen: 30, shield: 1, armor: 1 });
  }

  protected patrol(dt: number): void {
    if (this.asleep) return;
    if (this.vigil) {
      const { place, at } = this.vigil;
      if (!this.walkTo(dt, place, this.pace() * 0.5)) return;
      this.face(at, 3, dt);
      this.machine.crouch = 0.16 + 0.16 * Math.sin(this.arena.time * 3.1 + this.id);
      return;
    }
    if (Number.isNaN(this.goal.x) && !this.path.length) {
      this.timer -= dt;
      this.yaw += Math.sin(this.modeTime * 0.7 + this.id) * 0.6 * dt;
      if (this.timer <= 0) {
        this.timer = rnd(1.5, 4.5);
        this.spot = this.stroll(this.home, 4, this.roam);
      }
    }
    if (this.spot && this.walkTo(dt, this.spot, this.pace() * 0.42)) this.spot = null;
  }
  protected spot: THREE.Vector3 | null = null;

  protected zoneFactor(d: Damage): { k: number; feel: HitResult['feel'] } {
    if (d.kind === 'blast') return { k: 1.5, feel: 'metal' };
    if (d.zone === 'weak') return { k: 2.3, feel: 'weak' };
    if (d.zone === 'shield') return { k: 0.08, feel: 'plate' };
    if (d.zone === 'leg') return { k: 0.55 * d.armor, feel: 'metal' };
    return { k: d.armor, feel: 'metal' };
  }

  protected flinch(d: Damage, amount: number): void {
    super.flinch(d, amount);
    this.machine.hit(d.dir, Math.min(1, (amount / this.maxHp) * 5 + 0.12));
  }

  protected stagger(strength: number): void {
    this.stunned = Math.max(this.stunned, 0.55 + strength);
    this.setAct('move');
    this.cool = Math.max(this.cool, 0.8);
    this.giveToken('melee');
    this.giveToken('ranged');
    this.center(v0);
    this.arena.fx.spark(v0, 14, '#9fe4ff', 5);
    this.arena.sound.play('stagger', this.pos, 0.8, this.voice());
  }

  protected onDeath(_by: Target | null): void {
    const A = this.arena;
    this.center(v0);
    A.fx.spark(v0, 22, '#ffb45a', 7);
    const giant = this.kind === 'mauler' || this.kind === 'bulwark';
    if (!giant) A.fx.wreck(v0, { skitter: 0.35, shrike: 0.6, cinder: 0.6, wrecker: 0.9 }[this.kind]);
    A.sound.play(giant ? 'bigdie' : 'powerdown', this.pos, 1, { skitter: 1.35, shrike: 1.1, cinder: 1, wrecker: 0.85, mauler: 1.15, bulwark: 0.9 }[this.kind]);
    if (!this.spent) A.salvage(v0.clone(), { skitter: 1, shrike: 2, cinder: 2, wrecker: 2, mauler: 4, bulwark: 7 }[this.kind], this.kind);
  }

  public draw(dt: number): void {
    const m = this.machine;
    if (!this.alive) {
      m.down = Math.min(1, m.down + dt * 1.7);
      if (this.deadFor < 6 && Math.random() < dt * 5) {
        this.center(v0);
        v0.y = Math.max(v0.y - this.machine.build.height * 0.6, this.pos.y + 0.2);
        this.arena.fx.smoke(v0, 0.6 * Math.min(2, this.reach), 0.25, 0.3);
        if (Math.random() < 0.3) this.arena.fx.spark(v0, 4, '#ffd08a', 3);
      }
      m.velocity.multiplyScalar(Math.exp(-6 * dt));
    } else m.velocity.copy(this.vel);
    if (this.asleep) m.glow = this.off ? 0.03 : 0.3 + 0.24 * Math.sin(this.arena.time * 1.5 + this.id);
    m.root.position.copy(this.pos);
    m.root.rotation.y = this.yaw;
    m.update(dt);
  }

  public get body(): THREE.Object3D {
    return this.machine.root;
  }

  public detail(step: number, hidden: boolean): void {
    this.machine.detail(step, hidden);
  }

  public dispose(): void {
    this.machine.dispose();
  }
}

/** Small and quick: runs in packs, crouches, then leaps at you. */
export class Skitter extends Warden {
  private air = 0;
  private long = 0.4;
  private hit = false;
  private side = Math.random() < 0.5 ? -1 : 1;

  constructor(arena: Arena) {
    super('skitter', arena);
    this.machine.onStep = (p) => {
      if (Math.random() < 0.3 && this.alive) arena.sound.play('tick', p, 0.16, rnd(0.9, 1.2));
    };
  }

  protected pace(): number {
    return 5.7;
  }

  protected accel(): number {
    return this.act === 'leap' ? 0 : 12;
  }

  protected fight(dt: number, t: Track): void {
    this.actTime += dt;
    this.cool -= dt;
    const d = Math.hypot(t.last.x - this.pos.x, t.last.z - this.pos.z);
    const m = this.machine;
    if (this.act === 'wind') {
      this.face(t.last, 9, dt);
      m.crouch = Math.min(1, this.actTime / 0.2);
      m.glow = 1 + Math.sin(this.actTime * 60) * 0.8;
      if (this.actTime > 0.45) {
        // Jumps at where you will be, a little too far.
        this.long = Math.max(0.32, Math.min(0.62, d / 9.5));
        v0.copy(t.target.pos).addScaledVector(t.target.vel, this.long * 0.8).sub(this.pos).setY(0);
        const far = Math.min(7.5, v0.length() + 0.8);
        this.vel.copy(v0.normalize()).multiplyScalar(far / this.long);
        this.yaw = Math.atan2(v0.x, v0.z);
        this.setAct('leap');
        this.hit = false;
        this.arena.sound.play('leap', this.pos, 0.6, 1.5);
      }
      return;
    }
    m.crouch = 0;
    m.glow = 1;
    if (this.act === 'leap') {
      this.want.copy(this.vel);
      this.air = Math.sin(Math.min(1, this.actTime / this.long) * Math.PI);
      m.air = Math.min(1, this.air * 2);
      if (!this.hit) {
        t.target.center(v0);
        if (v0.distanceTo(v1.copy(this.pos).setY(this.pos.y + 0.4 + this.air)) < 1.2) {
          this.hit = true;
          this.strike(t.target, 17, this.pos);
          this.vel.multiplyScalar(-0.25);
        }
      }
      if (this.actTime >= this.long) {
        this.air = 0;
        m.air = 0;
        this.vel.multiplyScalar(0.3);
        this.setAct('rest');
        this.giveToken('melee');
        this.side = -this.side;
        this.arena.fx.dust(this.pos, 0.5, 2);
      }
      return;
    }
    if (this.act === 'rest') {
      // Scurries off to the side before the next jump.
      const a = Math.atan2(this.pos.x - t.last.x, this.pos.z - t.last.z) + this.side * 0.9;
      v0.set(t.last.x + Math.sin(a) * 6.5, t.last.y, t.last.z + Math.cos(a) * 6.5);
      this.walkTo(dt, v0, this.pace() * 0.9);
      if (this.actTime > 0.9) {
        this.setAct('move');
        this.cool = rnd(0.1, 0.9);
      }
      return;
    }
    if (d < 6.2 && t.visible && this.cool <= 0 && this.arena.nav.open(this.pos, t.last, 0.45) && this.token(t, 'melee', 1.6)) {
      this.setAct('wind');
      this.stop();
      this.arena.sound.play('chirp', this.pos, 0.7, 1.6);
      return;
    }
    if (d > 6.5) this.walkTo(dt, t.last, this.pace());
    else {
      const a = Math.atan2(this.pos.x - t.last.x, this.pos.z - t.last.z) + this.side * 0.7;
      v0.set(t.last.x + Math.sin(a) * 5.4, t.last.y, t.last.z + Math.cos(a) * 5.4);
      if (this.walkTo(dt, v0, this.pace() * 0.75)) this.side = -this.side;
      this.face(t.last, 8, dt);
    }
  }

  public center(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.pos).setY(this.pos.y + 0.42 + this.air * 1.15);
  }

  public draw(dt: number): void {
    const y = this.pos.y;
    this.pos.y += this.air * 1.15;
    super.draw(dt);
    this.pos.y = y;
    if (!this.alive) {
      this.air = Math.max(0, this.air - dt * 4);
      this.machine.air = Math.min(this.machine.air, this.air);
    }
  }

  protected onDeath(by: Target | null): void {
    super.onDeath(by);
    this.center(v0);
    this.arena.fx.explosion(v0, 0.28);
    this.arena.sound.play('pop', this.pos, 0.6, 1.3);
  }
}

/** A ceiling this close over the floor makes a room of it: metres. */
const ROOM = 6;
/** Doors let through what flies this high over the floor. */
const LOW = 1.5;

/** Shared by the two that fly. Outside they go straight and over things; in houses low, through doors and up the stairs. */
abstract class Flyer extends Warden {
  protected hover = 4;
  protected height = 4;
  protected angle = Math.random() * 6.28;
  protected way = Math.random() < 0.5 ? -1 : 1;
  protected ring = 15;
  protected wobble = 0;
  /** Follows its prey into houses. The others wait at the windows. */
  protected bold = false;
  /** What it is after has a ceiling over its head. */
  protected housed = false;
  private hum = Math.random() * 3;
  /** What is left of it lies on the ground. */
  private down = false;
  /** Heights of the floor below it and of the ceiling above. */
  private under = 0;
  private roof = Infinity;
  private probe = Math.random() * 0.15;
  private goalAt = new THREE.Vector3();

  constructor(kind: MachineKind, arena: Arena) {
    super(kind, arena);
    this.flying = true;
  }

  public place(p: THREE.Vector3, yaw = this.yaw): this {
    super.place(p, yaw);
    this.under = this.arena.solids.height(p.x, p.z, p.y);
    this.pos.y = this.under + LOW;
    this.roof = this.ceiling(this.pos);
    this.machine.fold = this.inside ? 1 : 0;
    this.pos.y = this.under + (this.inside ? this.level() : this.hover);
    return this;
  }

  private ceiling(p: THREE.Vector3): number {
    const hit = this.arena.solids.ray(p.x, p.y, p.z, 0, 1, 0, 9, undefined, false);
    return hit ? p.y + hit.dist : Infinity;
  }

  private get inside(): boolean {
    return this.roof - this.under < ROOM;
  }

  /** It has to look for a way instead of flying straight. */
  private get through(): boolean {
    return this.inside || (this.bold && this.housed);
  }

  /** How high it flies in a room. */
  private level(): number {
    const room = this.roof - this.under;
    return room < 3.6 ? LOW : Math.min(this.height, room - this.spec.radius - 0.4);
  }

  public center(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.pos);
  }

  public update(dt: number): void {
    this.probe -= dt;
    if (this.alive && this.probe <= 0) {
      this.probe += 0.15;
      this.roof = this.ceiling(this.pos);
      this.machine.fold = this.inside ? 1 : 0;
      const t = this.track;
      this.housed = !!t && this.ceiling(v1.copy(t.last).setY(t.last.y + 1.2)) < t.last.y + ROOM;
    }
    super.update(dt);
  }

  /** The search for ways starts at its feet, if it had any. */
  protected walkTo(dt: number, to: THREE.Vector3, speed: number, face = false): boolean {
    const y = this.pos.y;
    this.pos.y = this.under;
    const there = super.walkTo(dt, to, speed, face);
    this.pos.y = y;
    return there;
  }

  /** Flies straight; walls are met by going round or over. In a house it takes the doors. */
  protected flyTo(dt: number, x: number, y: number, z: number, speed: number): boolean {
    if (this.through) return this.walkTo(dt, this.goalAt.set(x, y, z), speed);
    v0.set(x - this.pos.x, 0, z - this.pos.z);
    const d = v0.length();
    if (d < 0.8) return true;
    this.want.copy(v0).multiplyScalar((speed * T.foeSpeed.v * Math.min(1, d / 2.5)) / d);
    return false;
  }

  protected patrol(dt: number): void {
    if (!this.spot || this.flyTo(dt, this.spot.x, this.spot.y, this.spot.z, this.pace() * 0.45)) {
      this.timer -= dt;
      if (this.timer <= 0 || !this.spot) {
        this.timer = rnd(1, 3);
        this.spot = this.stroll(this.home, 5, this.roam);
      }
    }
    if (this.want.lengthSq() > 0.2) this.yaw = turnTo(this.yaw, Math.atan2(this.want.x, this.want.z), 1.8 * dt);
    this.height = this.hover;
  }

  protected search(dt: number, t: Track, hurry = 0.7): void {
    if (this.through) {
      super.search(dt, t, hurry);
      if (this.want.lengthSq() > 0.2) this.yaw = turnTo(this.yaw, Math.atan2(this.want.x, this.want.z), 3 * dt);
      return;
    }
    if (this.flyTo(dt, t.last.x + Math.sin(this.modeTime) * 5, t.last.y, t.last.z + Math.cos(this.modeTime) * 5, this.pace() * hurry)) return;
    this.yaw = turnTo(this.yaw, this.yaw + Math.sin(this.modeTime * 0.9) * 2, 1.6 * dt);
  }

  protected accel(): number {
    return this.inside ? 5.5 : 3.2;
  }

  protected move(dt: number): void {
    const A = this.arena;
    super.move(dt);
    const inside = this.inside;
    const r = inside ? Math.min(0.42, this.spec.radius) : this.spec.radius;
    v1.copy(this.pos).setY(this.pos.y - r);
    if (A.solids.push(v1, r, r * 2, 0)) {
      this.pos.x = v1.x;
      this.pos.z = v1.z;
      if (!inside) {
        this.way = -this.way;
        this.wobble = 1.2;
      }
    }
    this.wobble = Math.max(0, this.wobble - dt);
    this.under = A.solids.height(this.pos.x, this.pos.z, this.pos.y);
    if (inside) {
      const y = this.under + this.level() + Math.sin(A.time * 1.7 + this.id) * 0.07;
      this.vel.y = (y - this.pos.y) * 5;
    } else {
      let floor = Math.max(this.under, A.solids.height(this.pos.x + this.vel.x * 0.5, this.pos.z + this.vel.z * 0.5, this.pos.y));
      let over = this.height;
      // It rises to the storey of its prey and looks in through the windows, or keeps to the roof it lives on.
      const t = this.mode === 'fight' || this.mode === 'search' ? this.track : null;
      const post = t ? t.last.y : this.home.y;
      if (post > floor + 2.4) {
        floor = post;
        if (t && this.housed) over = 1.6;
      }
      this.vel.y = (floor + over + (this.wobble > 0 ? 2.4 : 0) + Math.sin(A.time * 1.7 + this.id) * 0.25 - this.pos.y) * 1.9;
    }
    this.pos.y += Math.max(-5, Math.min(5, this.vel.y)) * dt;
    this.hum -= dt;
    if (this.hum <= 0) {
      this.hum = 0.5;
      if (this.pos.distanceTo(A.player.pos) < 30) A.sound.play('hover', this.pos, 0.35, this.kind === 'cinder' ? 0.72 : 1);
    }
  }

  /** Keeps moving around its target. In rooms there is no going round: it comes close, sways, and backs off again. */
  protected circle(dt: number, t: Track, speed: number): void {
    const x = this.pos.x - t.last.x;
    const z = this.pos.z - t.last.z;
    if (this.through) {
      const d = Math.hypot(x, z) || 1;
      const near = Math.min(5.5, this.ring * 0.6);
      if (!t.visible || d > near) this.walkTo(dt, t.last, speed);
      else {
        const away = d < near * 0.6 ? 0.6 : 0;
        const side = 0.4 * Math.sin(this.modeTime * 1.1) * this.way;
        this.want.set((x * away + z * side) / d, 0, (z * away - x * side) / d).multiplyScalar(speed * T.foeSpeed.v);
      }
    } else {
      const a = Math.atan2(x, z) + this.way * 0.45;
      this.flyTo(dt, t.last.x + Math.sin(a) * this.ring, t.last.y, t.last.z + Math.cos(a) * this.ring, speed);
    }
    this.face(t.last, 4, dt);
  }

  public draw(dt: number): void {
    const m = this.machine;
    if (!this.alive) {
      if (!this.down) {
        // Falls out of the sky.
        this.vel.y -= 13 * dt;
        this.pos.addScaledVector(this.vel, dt);
        this.yaw += dt * 7;
        this.arena.fx.smoke(this.pos, 0.7, 0.2, 0.4);
        if (Math.random() < dt * 34) this.arena.fx.flame(this.pos, v1.copy(this.vel).multiplyScalar(0.4), 0.34);
        const g = this.arena.solids.height(this.pos.x, this.pos.z, this.pos.y - this.vel.y * dt) + 0.34;
        if (this.pos.y <= g) {
          this.pos.y = g;
          this.down = true;
          this.crash();
        }
      }
      m.root.rotation.z = Math.min(0.42, m.root.rotation.z + dt * 0.8);
    }
    super.draw(dt);
  }

  protected crash(): void {
    this.arena.fx.explosion(this.pos, 0.75);
    this.arena.fx.shake += this.near(0.45, 20);
    this.arena.sound.play('crash', this.pos, 1);
    this.arena.noise(this.pos, 34, null, 'blast');
  }

  protected near(k: number, range: number): number {
    return k * Math.max(0, 1 - this.pos.distanceTo(this.arena.player.pos) / range);
  }
}

/** Keeps its distance, locks on, then fires a burst. Shoot the rotors to bring it down. */
export class Shrike extends Flyer {
  private left = 0;
  private next = 0;
  private rotors = [64, 64, 64, 64];
  private lost = 0;

  constructor(arena: Arena) {
    super('shrike', arena);
    this.hover = this.height = rnd(3.6, 5);
    this.ring = rnd(13, 19);
  }

  protected pace(): number {
    return 7 - this.lost * 2;
  }

  protected fight(dt: number, t: Track): void {
    const A = this.arena;
    this.actTime += dt;
    this.cool -= dt;
    this.height = this.hover;
    const m = this.machine;
    t.target.center(v2);
    if (!t.visible) v2.copy(t.last).setY(t.last.y + 1);
    m.at('gun', 0, -0.03, 0.5, v3);
    const flat = Math.hypot(v2.x - this.pos.x, v2.z - this.pos.z);
    m.aimPitch = Math.atan2(v2.y - this.pos.y, flat);
    if (this.act === 'lock') {
      this.face(t.last, 6, dt);
      this.want.multiplyScalar(0);
      const k = this.actTime / 0.95;
      m.glow = 1 + k * 1.4;
      if (t.visible) A.fx.line(v3, v2, '#ff3a1a', 0.012 + 0.02 * k, 1.5 + k * 3, 0.35 + 0.5 * k);
      if (this.actTime > 0.95) {
        this.setAct('burst');
        this.left = 5;
        this.next = 0;
      } else if (!t.visible && this.actTime > 0.4) {
        this.setAct('move');
        this.giveToken('ranged');
        this.cool = 0.5;
      }
      return;
    }
    if (this.act === 'burst') {
      this.face(t.last, 3, dt);
      this.next -= dt;
      if (this.next <= 0 && this.left > 0) {
        this.next = 0.12;
        this.left--;
        const speed = 62;
        this.lead(t, speed, v3, v2, 0.82 * T.foeAim.v);
        const off = 0.42 / (T.foeAim.v * A.skill) + (this.lost > 0 ? 0.7 : 0);
        v2.x += rnd(-off, off);
        v2.y += rnd(-off, off) * 0.7;
        v2.z += rnd(-off, off);
        dir.subVectors(v2, v3).normalize();
        A.shoot({ from: this, at: v3, dir, speed, damage: 13 * T.foeDamage.v, pen: 28, shield: 1, armor: 1, color: '#ff6a3a', size: 0.075 });
        A.fx.muzzle(v3, dir, 0.7, false);
        A.sound.play('zap', this.pos, 0.8, rnd(0.95, 1.05));
      }
      if (this.left <= 0 && this.actTime > 0.8) {
        this.setAct('move');
        this.giveToken('ranged');
        this.cool = rnd(1.5, 2.6);
        this.way = Math.random() < 0.5 ? -1 : 1;
        m.glow = 1;
      }
      return;
    }
    this.circle(dt, t, this.pace());
    if (!t.visible && t.unseen > 0.8 && !this.housed) {
      // Comes closer to get a view.
      this.flyTo(dt, t.last.x, t.last.y, t.last.z, this.pace());
      this.height = this.hover + 1.5;
    }
    if (this.cool <= 0 && t.visible && t.watched > 0.35 && flat < 34 && this.token(t, 'ranged', 2.4)) {
      this.setAct('lock');
      A.sound.play('lock', this.pos, 0.9);
    }
  }

  protected zoneFactor(d: Damage): { k: number; feel: HitResult['feel'] } {
    if (d.zone.startsWith('rotor')) return { k: 0.75 * d.armor, feel: 'weak' };
    return super.zoneFactor(d);
  }

  protected onZone(d: Damage, dealt: number): string | undefined {
    if (this.alive && Math.random() < 0.35) this.way = -this.way;
    if (!d.zone.startsWith('rotor')) return undefined;
    const i = +d.zone.slice(5);
    if (this.rotors[i] <= 0) return undefined;
    this.rotors[i] -= dealt;
    if (this.rotors[i] > 0) return undefined;
    const A = this.arena;
    this.machine.breakPart(d.zone, v0);
    this.lost++;
    A.fx.explosion(v0, 0.3);
    A.fx.chip(v0, v1.set(rnd(-4, 4), 5, rnd(-4, 4)), 0.42, 0.05, 0.42, '#e8e4da', 3);
    A.sound.play('snap', v0, 1);
    if (this.lost >= 2) this.hp = 0;
    else {
      this.stunned = 0.9;
      this.setAct('move');
      this.giveToken('ranged');
    }
    return 'ROTOR';
  }

  protected onDeath(by: Target | null): void {
    super.onDeath(by);
    this.arena.sound.play('fall', this.pos, 0.9);
    this.vel.set(this.vel.x * 0.6 + rnd(-2, 2), 1.5, this.vel.z * 0.6 + rnd(-2, 2));
  }
}

/** Comes close and spits fire. The striped tank under it explodes. */
export class Cinder extends Flyer {
  private tank = 130;
  private hurtWait = 0;
  private leak = 0;

  constructor(arena: Arena) {
    super('cinder', arena);
    this.hover = this.height = 3.7;
    this.ring = 8;
    this.bold = true;
  }

  protected pace(): number {
    return 5.6;
  }

  protected fight(dt: number, t: Track): void {
    const A = this.arena;
    const m = this.machine;
    this.actTime += dt;
    this.cool -= dt;
    t.target.center(v2);
    m.at('nozzle', 0, 0, 0.36, v3);
    const flat = Math.hypot(v2.x - this.pos.x, v2.z - this.pos.z);
    m.aimPitch = Math.atan2(v2.y - 0.4 - this.pos.y, flat);
    if (this.act === 'wind') {
      this.face(t.last, 5, dt);
      this.want.multiplyScalar(0);
      A.fx.glow(v3, 0.2 + this.actTime * 0.4, '#ff8a30', 3, 0.05);
      if (Math.random() < 0.5) A.fx.flame(v3, v0.set(0, 0.6, 0), 0.12);
      m.glow = 1 + this.actTime * 2;
      if (this.actTime > 0.75) {
        this.setAct('burn');
        A.sound.play('flame', this.pos, 1);
      }
      return;
    }
    if (this.act === 'burn') {
      // Turns slowly: run sideways.
      this.face(t.last, 1.25, dt);
      dir.set(Math.sin(this.yaw) * Math.cos(m.aimPitch), Math.sin(m.aimPitch), Math.cos(this.yaw) * Math.cos(m.aimPitch));
      this.want.copy(dir).setY(0).multiplyScalar(1.6);
      for (let i = 0; i < 2; i++) A.fx.flame(v3, v1.copy(dir).multiplyScalar(rnd(13, 19)), 0.75);
      this.hurtWait -= dt;
      if (this.hurtWait <= 0) {
        this.hurtWait = 0.14;
        for (const o of A.targets) {
          if (!o.alive || o === this || !enemies(this.team, o.team)) continue;
          o.center(v0).sub(v3);
          const d = v0.length();
          if (d > 10 || v0.dot(dir) / d < 0.95) continue;
          v0.add(v3);
          if (!A.solids.clear(v3.x, v3.y, v3.z, v0.x, v0.y, v0.z)) continue;
          o.hurt({ amount: 4.6 * T.foeDamage.v, dir: dir.clone(), point: v0.clone(), zone: 'body', from: this, kind: 'fire', pen: 30, shield: 1, armor: 1 });
        }
      }
      if (this.actTime > 1.9) {
        this.setAct('move');
        this.giveToken('ranged');
        this.cool = rnd(1.8, 3);
        this.way = -this.way;
        m.glow = 1;
      }
      return;
    }
    if (t.visible || t.unseen < 1.2) this.circle(dt, t, this.pace());
    else this.flyTo(dt, t.last.x, t.last.y, t.last.z, this.pace());
    if (this.cool <= 0 && t.visible && flat < 10.5 && this.token(t, 'ranged', 3.2)) {
      this.setAct('wind');
      A.sound.play('hiss', this.pos, 0.9);
    }
  }

  protected onZone(d: Damage, dealt: number): string | undefined {
    if (d.zone !== 'weak' || this.tank <= 0) return undefined;
    this.tank -= dealt / 2.3;
    this.leak = 1;
    if (this.tank > 0) return undefined;
    this.hp = 0;
    return 'TANK';
  }

  public draw(dt: number): void {
    super.draw(dt);
    if (this.alive && this.leak > 0 && Math.random() < dt * 26) {
      this.machine.at('tank', 0, -0.1, 0, v0);
      this.arena.fx.flame(v0, v1.set(0, -1, 0), 0.25);
    }
  }

  protected onDeath(by: Target | null): void {
    super.onDeath(by);
    const A = this.arena;
    if (this.tank <= 0) {
      A.fx.explosion(this.pos, 1.5);
      A.blast(this.pos.clone(), 7.5, 85, by);
      this.vel.set(rnd(-3, 3), 3, rnd(-3, 3));
    } else this.vel.set(this.vel.x * 0.5, 0, this.vel.z * 0.5);
  }
}

/** A heavy ball. Rolls up, opens its shell and lets go of a shock wave; then it lies open for a moment. */
export class Wrecker extends Warden {
  private roll = 0;

  constructor(arena: Arena) {
    super('wrecker', arena);
  }

  protected pace(): number {
    return 6.6;
  }

  protected accel(): number {
    return this.act === 'move' ? 2.6 : 7;
  }

  public center(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.pos).setY(this.pos.y + 0.6);
  }

  protected fight(dt: number, t: Track): void {
    const A = this.arena;
    const m = this.machine;
    this.actTime += dt;
    this.cool -= dt;
    const d = Math.hypot(t.last.x - this.pos.x, t.last.z - this.pos.z);
    if (this.act === 'charge') {
      const k = this.actTime / 1.35;
      m.open = Math.min(1, k * 1.6);
      m.glow = 1 + k * 3;
      this.center(v0);
      if (Math.random() < 0.6) A.fx.spark(v0, 2, '#ff7a3a', 4);
      if (this.actTime > 1.35) {
        this.setAct('spent');
        A.fx.explosion(v0, 1);
        A.fx.ring(v0, 6, '#ff9a5a', 0.4, 2.4);
        A.blast(v0.clone(), 6.2, 58 * T.foeDamage.v, this, 8);
        this.giveToken('melee');
        m.glow = 0.35;
      }
      return;
    }
    if (this.act === 'spent') {
      if (this.actTime > 2.5) {
        this.setAct('move');
        this.cool = rnd(0.8, 1.6);
        m.glow = 1;
      } else if (Math.random() < dt * 9) A.fx.smoke(this.center(v0), 0.5, 0.7, 0.25);
      return;
    }
    m.open = Math.max(0, m.open - dt * 2.4);
    if (d < 4.6 && t.visible && this.cool <= 0 && this.token(t, 'melee', 1.6)) {
      this.setAct('charge');
      this.stop();
      A.fx.warn(this.pos, 6.2, 1.35);
      A.sound.play('charge', this.pos, 1);
      return;
    }
    if (d > 3) this.walkTo(dt, t.last, this.pace());
    else {
      v0.set(this.pos.x - t.last.x, 0, this.pos.z - t.last.z).normalize();
      this.want.copy(v0).multiplyScalar(2.5);
    }
  }

  protected zoneFactor(d: Damage): { k: number; feel: HitResult['feel'] } {
    if (d.kind === 'blast') return { k: 1.4, feel: 'metal' };
    // Open, its insides show.
    return this.machine.open > 0.35 ? { k: 2.2, feel: 'weak' } : { k: 0.62 * d.armor, feel: 'plate' };
  }

  protected onMode(to: Mode, from: Mode): void {
    super.onMode(to, from);
    if (to !== 'fight') this.machine.glow = 1;
  }

  public draw(dt: number): void {
    const v = Math.hypot(this.vel.x, this.vel.z);
    this.roll -= dt * v;
    if (this.roll < 0 && this.alive && v > 1) {
      this.roll = 1.6;
      if (this.pos.distanceTo(this.arena.player.pos) < 34) this.arena.sound.play('rumble', this.pos, Math.min(0.8, v * 0.13));
      this.arena.fx.dust(this.pos, 0.6, 1);
    }
    const y = this.pos.y;
    this.pos.y += 0.57;
    super.draw(dt);
    this.pos.y = y;
    if (this.mode !== 'fight') this.machine.open = Math.max(0, this.machine.open - dt * 2);
  }

  protected onDeath(by: Target | null): void {
    super.onDeath(by);
    this.center(v0);
    this.arena.fx.explosion(v0, 0.8);
    this.arena.sound.play('boom', this.pos, 0.8, 1.2);
  }
}

/** The hunter: circles, jumps at you with a crash, swipes. Its glowing core is at the back. */
export class Mauler extends Warden {
  private air = 0;
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private long = 0.7;
  private side = Math.random() < 0.5 ? -1 : 1;
  private swiped = false;

  constructor(arena: Arena) {
    super('mauler', arena);
    this.machine.onStep = (p) => {
      if (!this.alive) return;
      const d = p.distanceTo(arena.player.pos);
      if (d < 34) arena.sound.play('stomp', p, 0.45, 1.35);
      if (d < 18) arena.fx.dust(p, 0.5, 1);
    };
  }

  protected pace(): number {
    return 5.3;
  }

  protected shout(): void {
    this.roar('growl', 0.8, 9);
  }

  protected accel(): number {
    return 6;
  }

  public aimAt(out: THREE.Vector3): THREE.Vector3 {
    // The core counts as the target when you can see its back.
    const p = this.arena.player.pos;
    const a = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
    if (Math.abs(angleBetween(this.yaw, a)) > 2.0) return this.machine.at('core', 0, 0, -0.05, out);
    return this.center(out);
  }

  public center(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.pos).setY(this.pos.y + 1.25 + this.air);
  }

  protected fight(dt: number, t: Track): void {
    const A = this.arena;
    const m = this.machine;
    this.actTime += dt;
    this.cool -= dt;
    const d = Math.hypot(t.last.x - this.pos.x, t.last.z - this.pos.z);
    m.aimYaw = angleBetween(this.yaw, Math.atan2(t.last.x - this.pos.x, t.last.z - this.pos.z));
    if (this.act === 'wind') {
      this.face(this.to, 5, dt);
      m.crouch = Math.min(1, this.actTime / 0.35);
      m.glow = 1 + this.actTime * 2.2;
      if (this.actTime < 0.45) {
        // Still picking where to land; after that it is committed.
        this.pickLanding(t);
      }
      if (this.actTime > 0.8) {
        this.setAct('leap');
        this.from.copy(this.pos);
        this.long = 0.5 + this.from.distanceTo(this.to) * 0.028;
        A.sound.play('leap', this.pos, 1, 0.7);
        A.fx.dust(this.pos, 1.4, 6);
      }
      return;
    }
    if (this.act === 'leap') {
      const k = Math.min(1, this.actTime / this.long);
      this.pos.x = THREE.MathUtils.lerp(this.from.x, this.to.x, k);
      this.pos.z = THREE.MathUtils.lerp(this.from.z, this.to.z, k);
      const y = THREE.MathUtils.lerp(this.from.y, this.to.y, k);
      this.air = Math.sin(k * Math.PI) * (1.6 + this.from.distanceTo(this.to) * 0.13);
      this.vel.subVectors(this.to, this.from).divideScalar(this.long);
      this.vel.y = Math.cos(k * Math.PI) * 6;
      this.want.copy(this.vel).setY(0);
      this.pos.y = y;
      m.air = k < 0.9 ? 1 : 0;
      m.crouch = 0;
      if (k >= 1) {
        this.air = 0;
        m.air = 0;
        this.vel.set(0, 0, 0);
        this.want.set(0, 0, 0);
        this.setAct('rest');
        m.crouch = 0.8;
        A.fx.slam(this.pos, 4.6);
        A.sound.play('slam', this.pos, 1);
        A.blast(v0.copy(this.pos).setY(this.pos.y + 0.4).clone(), 4.6, 46 * T.foeDamage.v, this, 7);
        this.giveToken('melee');
      }
      return;
    }
    if (this.act === 'rest') {
      // Out of breath: the moment to run round to its core.
      m.crouch = Math.max(0.35, 0.8 - this.actTime * 0.4);
      m.glow = 0.5;
      if (Math.random() < dt * 14) A.fx.smoke(m.at('core', 0, 0.2, -0.1, v0), 0.4, 0.85, 0.3);
      if (this.actTime > 1.7) {
        this.setAct('move');
        this.cool = rnd(1.2, 2.4);
        this.side = -this.side;
        m.glow = 1;
      }
      return;
    }
    if (this.act === 'swipe') {
      this.face(t.last, this.actTime < 0.45 ? 6 : 1, dt);
      m.crouch = this.actTime < 0.5 ? 0.5 : 0;
      m.glow = 1 + (this.actTime < 0.5 ? this.actTime * 3 : 0);
      if (this.actTime > 0.55 && !this.swiped) {
        this.swiped = true;
        this.vel.set(Math.sin(this.yaw) * 9, 0, Math.cos(this.yaw) * 9);
        A.sound.play('swing', this.pos, 1, 0.7);
        for (const o of A.targets) {
          if (!o.alive || !enemies(this.team, o.team)) continue;
          const e = Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z);
          if (e > 3.9 || Math.abs(angleBetween(this.yaw, Math.atan2(o.pos.x - this.pos.x, o.pos.z - this.pos.z))) > 1.05) continue;
          this.strike(o, 32, this.pos);
        }
        A.fx.dust(v0.copy(this.pos).addScaledVector(dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), 1.6), 1, 4);
      }
      if (this.actTime > 1.25) {
        this.setAct('move');
        this.cool = rnd(0.9, 1.8);
        this.giveToken('melee');
      }
      return;
    }
    m.crouch = Math.max(0, m.crouch - dt * 3);
    m.glow = 1;
    if (this.cool <= 0 && t.visible) {
      if (d < 3.9 && this.token(t, 'melee', 1.6)) {
        this.setAct('swipe');
        this.swiped = false;
        this.stop();
        A.sound.play('growl', this.pos, 0.9, 1.2);
        return;
      }
      if (d > 5.5 && d < 17 && this.token(t, 'melee', 2.4)) {
        this.pickLanding(t);
        this.setAct('wind');
        this.stop();
        A.sound.play('growl', this.pos, 1);
        A.fx.warn(this.to, 4.6, 1.35);
        return;
      }
    }
    if (d > 13 || !t.visible) this.walkTo(dt, t.last, this.pace());
    else {
      const a = Math.atan2(this.pos.x - t.last.x, this.pos.z - t.last.z) + this.side * 0.6;
      v0.set(t.last.x + Math.sin(a) * 9, t.last.y, t.last.z + Math.cos(a) * 9);
      if (this.arena.nav.space(v0) < this.spec.wide) this.side = -this.side;
      this.walkTo(dt, v0, this.pace() * 0.72);
    }
  }

  private pickLanding(t: Track): void {
    const A = this.arena;
    v0.copy(t.target.pos).addScaledVector(t.target.vel, 0.45);
    v1.subVectors(v0, this.pos).setY(0);
    const d = Math.min(16, v1.length() + 0.6);
    this.to.copy(this.pos).addScaledVector(v1.normalize(), d);
    A.nav.snap(this.to, 1);
  }

  protected move(dt: number): void {
    if (this.act === 'leap') return;
    super.move(dt);
  }

  protected zoneFactor(d: Damage): { k: number; feel: HitResult['feel'] } {
    if (d.kind === 'blast') return { k: 1.2, feel: 'metal' };
    if (d.zone === 'body') return { k: 0.6 * d.armor, feel: 'plate' };
    if (d.zone === 'head') return { k: 0.95 * d.armor, feel: 'metal' };
    if (d.zone === 'weak') return { k: 2.4, feel: 'weak' };
    return super.zoneFactor(d);
  }

  protected stagger(s: number): void {
    if (this.act === 'leap') return;
    super.stagger(s + 0.5);
    this.machine.crouch = 0.8;
  }

  public draw(dt: number): void {
    const y = this.pos.y;
    this.pos.y += this.air;
    super.draw(dt);
    this.pos.y = y;
    if (!this.alive) this.air = Math.max(0, this.air - dt * 7);
    if (this.mode !== 'fight') {
      this.machine.crouch = Math.max(0, this.machine.crouch - dt * 2);
      this.machine.aimYaw = this.mode === 'patrol' ? Math.sin(this.modeTime * 0.8) * 0.5 : 0;
    }
  }

  protected onDeath(by: Target | null): void {
    super.onDeath(by);
    this.machine.air = 0;
    const A = this.arena;
    this.center(v0);
    A.fx.finale(v0, 1.2, (what, p) => A.sound.play(what, p));
    A.fx.shake += 0.6 * Math.max(0, 1 - this.pos.distanceTo(A.player.pos) / 26);
    A.sound.play('boom', this.pos, 1, 0.9);
  }
}

/** A walking fortress: gatling gun, rockets, a shield arm. When the gun runs hot, its reactor lies open. */
export class Bulwark extends Warden {
  /** Where the turret points, seen from the body. */
  protected aim = 0;
  private next = 0;
  private pods = [260, 260];
  private salvo = rnd(5, 9);
  private rockets = 0;
  private rocketWait = 0;
  private fired = 0;

  constructor(arena: Arena, own?: Partial<FoeSpec>) {
    super('bulwark', arena, own);
    this.machine.onStep = (p) => {
      if (!this.alive) return;
      const d = p.distanceTo(arena.player.pos);
      arena.sound.play('stomp', p, 1, 0.75);
      arena.fx.dust(p, 1, 3);
      arena.fx.shake += 0.16 * Math.max(0, 1 - d / 26);
    };
  }

  protected pace(): number {
    return 1.7;
  }

  protected shout(): void {
    this.roar('roar', 1, 16);
  }

  protected accel(): number {
    return 3;
  }

  public center(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.pos).setY(this.pos.y + 2.5);
  }

  public eye(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.pos).setY(this.pos.y + 3.3);
  }

  public aimAt(out: THREE.Vector3): THREE.Vector3 {
    const p = this.arena.player.pos;
    const a = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
    if (Math.abs(angleBetween(this.yaw + this.aim, a)) > 1.8) return this.machine.at('reactor', 0, 0, -0.2, out);
    return this.center(out);
  }

  protected fight(dt: number, t: Track): void {
    const A = this.arena;
    const m = this.machine;
    this.actTime += dt;
    this.cool -= dt;
    this.salvo -= dt;
    t.target.center(v2);
    if (!t.visible) v2.set(t.last.x, t.last.y + 1, t.last.z);
    const flat = Math.hypot(v2.x - this.pos.x, v2.z - this.pos.z);
    const to = Math.atan2(v2.x - this.pos.x, v2.z - this.pos.z);
    // The turret follows slowly while it fires: keep moving.
    const rate = this.act === 'fire' ? 0.62 : 1.5;
    this.aim = turnTo(this.aim, angleBetween(this.yaw, to), rate * dt);
    m.aimYaw = this.aim;
    m.aimPitch = Math.atan2(v2.y - (this.pos.y + 2.9), flat);
    this.volley(dt, t);

    if (this.act === 'stomp') {
      m.crouch = this.actTime < 0.7 ? this.actTime / 0.7 : 0;
      if (this.actTime > 0.75) {
        this.setAct('move');
        this.cool = 1.4;
        A.fx.slam(this.pos, 5.4);
        A.sound.play('slam', this.pos, 1, 0.8);
        A.blast(v0.copy(this.pos).setY(this.pos.y + 0.4).clone(), 5.4, 38 * T.foeDamage.v, this, 9);
      }
      return;
    }
    if (this.act === 'spin') {
      m.spin = Math.min(1, this.actTime / 1.1);
      m.glow = 1 + this.actTime;
      m.at('barrels', 0, 0, 1.25, v3);
      if (t.visible) A.fx.line(v3, v2, '#ff3a1a', 0.02, 2, 0.5);
      if (this.actTime > 1.2) {
        this.setAct('fire');
        this.next = 0;
        this.fired = 0;
      }
      return;
    }
    if (this.act === 'fire') {
      m.spin = 1;
      this.next -= dt;
      while (this.next <= 0) {
        this.next += 0.085;
        this.fired++;
        m.at('barrels', 0, 0, 1.25, v3);
        // The barrels sit at the side of the turret: their shots meet its line of sight where the target is.
        const a = this.yaw + this.aim;
        const p = m.aimPitch;
        dir.set(Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)).multiplyScalar(Math.max(5, flat)).add(v0.copy(this.pos).setY(this.pos.y + 2.9)).sub(v3).normalize();
        // The first shots go wide.
        const off = (0.04 + 0.06 * Math.max(0, 1 - this.fired / 10)) / (T.foeAim.v * A.skill);
        dir.x += rnd(-off, off);
        dir.y += rnd(-off, off) * 0.7;
        dir.z += rnd(-off, off);
        dir.normalize();
        A.shoot({ from: this, at: v3, dir, speed: 74, damage: 5 * T.foeDamage.v, pen: 34, shield: 1, armor: 1, color: '#ffa03a', size: 0.085 });
        if (this.fired % 2) A.fx.muzzle(v3, dir, 1.3, false);
        A.sound.play('gatling', this.pos, 0.9, rnd(0.96, 1.05));
        if (this.fired % 3 === 0) A.fx.shell(m.at('gun', 0.4, 0, 0.1, v0), v1.set(rnd(-1, 1), 2, rnd(-1, 1)), true);
      }
      if (this.actTime > 3) {
        this.setAct('hot');
        this.giveToken('ranged');
        A.sound.play('vent', this.pos, 1);
      }
      return;
    }
    if (this.act === 'hot') {
      m.spin = Math.max(0, m.spin - dt * 0.8);
      m.glow = 0.6 + 0.5 * Math.sin(this.actTime * 14);
      if (Math.random() < dt * 30) A.fx.smoke(m.at('reactor', rnd(-0.2, 0.2), 0.4, -0.2, v0), 0.9, 0.9, 0.35);
      if (this.actTime > 3) {
        this.setAct('move');
        this.cool = rnd(0.8, 1.8);
        m.glow = 1;
      }
      return;
    }
    m.spin = Math.max(0, m.spin - dt);
    if (flat < 4.4 && this.cool <= 0) {
      this.setAct('stomp');
      this.stop();
      A.fx.warn(this.pos, 5.4, 0.75);
      A.sound.play('growl', this.pos, 1, 0.8);
      return;
    }
    if (this.cool <= 0 && t.visible && flat < 46 && Math.abs(angleBetween(this.aim, angleBetween(this.yaw, to))) < 0.2 && this.token(t, 'ranged', 4.6)) {
      this.setAct('spin');
      this.stop();
      A.sound.play('spinup', this.pos, 1);
      return;
    }
    if (flat > 20 || !t.visible) this.walkTo(dt, t.last, this.pace());
    else if (Math.abs(this.aim) > 1.1) this.yaw = turnTo(this.yaw, to, 0.8 * dt);
  }

  /** Rockets that climb and come down on marked ground. */
  private volley(dt: number, t: Track): void {
    const A = this.arena;
    const pods = this.pods.filter((p) => p > 0).length;
    if (!pods) return;
    if (this.rockets > 0) {
      this.rocketWait -= dt;
      if (this.rocketWait > 0) return;
      this.rocketWait = 0.24;
      this.rockets--;
      const i = this.pods[0] > 0 && (this.pods[1] <= 0 || this.rockets % 2 === 0) ? 0 : 1;
      this.machine.at(`pod${i}`, 0, 0.3, 0.1, v3);
      v0.copy(t.target.pos).addScaledVector(t.target.vel, rnd(0, 1.4));
      v0.x += rnd(-2.8, 2.8);
      v0.z += rnd(-2.8, 2.8);
      v0.y = A.solids.height(v0.x, v0.z, t.target.pos.y);
      const fuse = 1.75;
      // Under a roof they climb less.
      const roof = A.solids.ray(v3.x, v3.y, v3.z, 0, 1, 0, 12)?.dist ?? 12;
      A.fx.warn(v0, 2.9, fuse);
      A.shoot({ from: this, at: v3, dir: v1.set(rnd(-0.2, 0.2), 1, rnd(-0.2, 0.2)).normalize(), speed: 17 * Math.min(1, Math.max(0.2, (roof - 1.5) / 8)), damage: 0, pen: 40, shield: 1, armor: 1, color: '#ffb35a', size: 0.12, kind: 'rocket', goal: v0.clone().setY(v0.y + 0.2), fuse, burst: { r: 3.1, damage: 34 * T.foeDamage.v } });
      A.fx.muzzle(v3, v1, 1.2, false);
      A.sound.play('rocket', this.pos, 0.9);
      return;
    }
    if (this.salvo <= 0 && t.unseen < 2.5 && this.pos.distanceTo(t.last) > 7) {
      this.salvo = rnd(9, 13);
      this.rockets = pods * 2;
      this.rocketWait = 0.4;
      A.sound.play('lock', this.pos, 1, 0.7);
    }
  }

  protected zoneFactor(d: Damage): { k: number; feel: HitResult['feel'] } {
    if (d.kind === 'blast') return { k: 1.1, feel: 'metal' };
    if (d.zone === 'body') return { k: 0.5 * d.armor, feel: 'plate' };
    if (d.zone === 'head') return { k: 0.9 * d.armor, feel: 'metal' };
    if (d.zone === 'weak') return { k: this.act === 'hot' ? 3.4 : 2.2, feel: 'weak' };
    if (d.zone.startsWith('pod')) return { k: 0.8 * d.armor, feel: 'weak' };
    return super.zoneFactor(d);
  }

  protected onZone(d: Damage, dealt: number): string | undefined {
    if (!d.zone.startsWith('pod')) return undefined;
    const i = +d.zone.slice(3);
    if (this.pods[i] <= 0) return undefined;
    this.pods[i] -= dealt;
    if (this.pods[i] > 0) return undefined;
    this.machine.breakPart(d.zone, v0);
    this.arena.fx.explosion(v0, 0.6);
    this.arena.sound.play('snap', v0, 1, 0.8);
    this.hp -= 180;
    return 'ROCKETS';
  }

  protected poiseMax(): number {
    return this.maxHp * 0.24;
  }

  protected stagger(s: number): void {
    super.stagger(s + 1);
    this.machine.spin = 0;
  }

  public draw(dt: number): void {
    super.draw(dt);
    if (this.mode !== 'fight' && this.alive) {
      this.machine.spin = Math.max(0, this.machine.spin - dt);
      this.machine.crouch = 0;
      this.aim = turnTo(this.aim, this.glance(), dt * 0.8);
      this.machine.aimYaw = this.aim;
      this.machine.aimPitch = -0.05;
    }
  }

  /** Where it looks while nothing is the matter. */
  protected glance(): number {
    return Math.sin(this.modeTime * 0.4) * 0.9;
  }

  protected onDeath(by: Target | null): void {
    super.onDeath(by);
    const A = this.arena;
    this.center(v0);
    A.fx.finale(v0, 2, (what, p) => A.sound.play(what, p));
    A.blast(v0.clone(), 9, 70, by, 10);
    A.fx.shake += 1.2 * Math.max(0, 1 - this.pos.distanceTo(A.player.pos) / 40);
  }
}

/** The two that take a whole magazine, and a story to tell afterwards. */
export const isGiant = (t: Target): t is Warden => t instanceof Warden && (t.kind === 'mauler' || t.kind === 'bulwark');

export function makeWarden(kind: MachineKind, arena: Arena): Warden {
  switch (kind) {
    case 'skitter':
      return new Skitter(arena);
    case 'shrike':
      return new Shrike(arena);
    case 'cinder':
      return new Cinder(arena);
    case 'wrecker':
      return new Wrecker(arena);
    case 'mauler':
      return new Mauler(arena);
    case 'bulwark':
      return new Bulwark(arena);
  }
}
