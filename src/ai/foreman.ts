import * as THREE from 'three';
import { Damage, HitResult, Target } from '../combat/targets';
import type { Line } from '../config/lines';
import { headgear } from '../entities/people';
import type { Yard } from '../world/works';
import { angleBetween, Mode, rnd, turnTo } from './foe';
import { Bulwark } from './wardens';

/** The light of a machine that is at work, and of one that is losing its patience. */
const BUSY = '#ffd24a';
const WARNS = '#ff8a1e';
/** His round, up and down the hall between the generators and the gallery. */
const ROUND = { x: [16, 31], z: [-87, -84] };
/** Metres from which he turns his head to somebody, and from which he can tell a head from a hat. */
const LOOKS = 26;
const TELLS = 16;
/** Seconds he looks at a bare head until he starts to count, and until he is done. */
const COUNTS = 5.5;
const ENOUGH = 11;
/** So much damage he takes for an accident, and forgets so much of it every second. */
const STRAYS = 160;
const FORGIVES = 14;
/** Metres in which it is worth saying something. */
const HEARD = 24;

const v0 = new THREE.Vector3();
const spin = new THREE.Vector3();
const turn = new THREE.Quaternion();

/**
 * The Foreman: a Bulwark that has kept the machine hall in order since everybody else has left. He minds his own
 * business as long as the rules are kept: no hat, no entry, and hands off the strong room. Whoever switches the
 * lights on is his friend for the rest of the shift.
 */
export class Foreman extends Bulwark {
  /** His lines are in `WORKS_VOICES`. */
  public readonly call = 'The Foreman';
  public readonly fame = { xp: 700, text: 'The Foreman has clocked out', drops: ['foreman_whistle'] };
  private readonly hat: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  /** How the hat flies, once it is on its own. */
  private readonly fling = new THREE.Vector3();
  private readonly whirl = new THREE.Vector3();
  private rests = false;
  /** Seconds he has been looking at a bare head. */
  private patience = 0;
  /** What stray shots of the player would have done to him; it wears off. Too much of it is no accident. */
  private strays = 0;
  /** Seconds he goes on looking at whoever has hit him. */
  private startled = 0;
  /** He has nothing to complain about any more. */
  private content = false;
  private sees = false;
  private lookWait = 0;
  /** Seconds until he says something of his own accord. */
  private quiet = rnd(5, 9);
  private last = -1;
  /** Seconds until he has finished what he is saying. */
  private words = 0;
  private way = Math.random() < 0.5 ? 1 : -1;
  private hinted = false;
  private gloats = false;

  constructor(private readonly yard: Yard) {
    super(yard, { name: 'The Foreman', hp: 4600 });
    this.team = 'works';
    this.machine.mood(BUSY, true);
    this.hat = headgear('hard', this.machine.light);
    this.hat.scale.setScalar(2.1);
    this.hat.position.set(0.05, 0.93, 0.12);
    this.hat.rotation.set(-0.05, 0.1, -0.13);
    this.hat.castShadow = true;
    this.machine.hang('turret', this.hat);
    this.place(yard.nav.snap(this.stroll(), this.spec.wide), (this.way * Math.PI) / 2);
  }

  public say(line: Line): void {
    this.arena.say(this, line);
    this.quiet = rnd(26, 46);
  }

  public talk(seconds: number): void {
    this.words = seconds;
    this.machine.glow = 1;
  }

  /** Does he still mind his own business? */
  public get calm(): boolean {
    return this.alive && this.team === 'works';
  }

  /** Somebody has switched the lights on. */
  public please(): void {
    if (!this.calm) return;
    this.content = true;
    this.patience = 0;
    this.machine.mood(BUSY);
    this.say('power');
  }

  /** That was one too many. */
  public provoke(line: 'angry' | 'vault' | 'hurt'): void {
    if (!this.calm) return;
    this.team = 'wardens';
    this.patience = 0;
    this.say(line);
    const { player } = this.yard;
    this.senses.know(player, player.pos, 1);
  }

  /** First the words, then the roar. */
  protected shout(): void {
    this.yard.later(1.5, () => this.alive && super.shout());
  }

  protected onMode(to: Mode, from: Mode): void {
    super.onMode(to, from);
    if (to === 'patrol' && this.calm) this.machine.mood(BUSY);
  }

  /** Up and down the hall, all day long. */
  protected stroll(): THREE.Vector3 {
    this.way = -this.way;
    return this.arena.nav.snap(new THREE.Vector3(this.way * rnd(ROUND.x[0], ROUND.x[1]), 0, rnd(ROUND.z[0], ROUND.z[1])), this.spec.wide);
  }

  protected patrol(dt: number): void {
    const p = this.yard.player;
    const far = this.pos.distanceTo(p.pos);
    this.quiet -= dt;
    this.lookWait -= dt;
    this.strays = Math.max(0, this.strays - dt * FORGIVES);
    if (this.startled > 0) {
      this.startled -= dt;
      if (this.startled <= 0 && !this.patience) this.machine.mood(BUSY);
    }
    if (this.lookWait <= 0) {
      this.lookWait = 0.2;
      this.eye(v0);
      this.sees = p.alive && far < LOOKS && this.arena.solids.clear(v0.x, v0.y, v0.z, p.pos.x, p.pos.y + 1.6, p.pos.z);
    }
    if (this.calm && this.sees && far < TELLS && !this.content) this.inspect(dt);
    else if (this.patience > 0) {
      this.patience = Math.max(0, this.patience - dt * 0.6);
      if (!this.patience) this.machine.mood(BUSY);
    }
    if (this.quiet <= 0 && far < HEARD && p.alive) {
      // Never the same joke twice in a row.
      this.last = (this.last + 1 + Math.floor(Math.random() * 3)) % 4;
      this.say(`idle${this.last}` as Line);
    }
    if ((this.patience > 0 || this.startled > 0) && this.sees) {
      this.stop();
      this.yaw = turnTo(this.yaw, Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z), 0.7 * dt);
    } else super.patrol(dt);
  }

  /** Is there a hat on that head? */
  private inspect(dt: number): void {
    const { helmet } = this.yard.player.loadout;
    if (helmet && helmet !== 'none') {
      this.content = true;
      this.patience = 0;
      this.machine.mood(BUSY);
      this.say('hat');
      return;
    }
    const before = this.patience;
    this.patience += dt;
    if (!before) {
      this.machine.mood(WARNS);
      this.say('bare');
      if (!this.hinted) this.yard.later(1.6, () => this.calm && !this.content && this.yard.tell('No hat, no entry. Hard hats hang in the control room and at the west gate.', 'info'));
      this.hinted = true;
    } else if (before < COUNTS && this.patience >= COUNTS) this.say('count');
    else if (this.patience >= ENOUGH) this.provoke('angry');
  }

  protected glance(): number {
    if (!this.sees) return super.glance();
    const { pos } = this.yard.player;
    return THREE.MathUtils.clamp(angleBetween(this.yaw, Math.atan2(pos.x - this.pos.x, pos.z - this.pos.z)), -2.2, 2.2);
  }

  public hurt(d: Damage): HitResult {
    if (this.calm) {
      const shrug: HitResult = { dealt: 0, feel: 'plate', killed: false };
      // What others do to each other round him is none of his business.
      if (d.from !== this.yard.player) return shrug;
      this.strays += d.amount;
      if (this.strays < STRAYS) {
        if (this.startled <= 0) {
          this.machine.mood(WARNS);
          this.say('stray');
        }
        this.startled = 2.4;
        return shrug;
      }
      this.provoke('hurt');
    }
    const half = this.maxHp / 2;
    const before = this.hp;
    const r = super.hurt(d);
    if (before > half && this.hp <= half && this.alive) this.say('hurt');
    return r;
  }

  protected onDeath(by: Target | null): void {
    super.onDeath(by);
    this.say('last');
    // The hat has always been too small.
    this.arena.scene.attach(this.hat);
    this.fling.set(rnd(-1.6, 1.6), 7.5, rnd(-1.6, 1.6));
    this.whirl.set(rnd(-7, 7), rnd(-3, 3), rnd(-7, 7));
  }

  public update(dt: number): void {
    super.update(dt);
    if (this.gloats || !this.alive || this.calm || this.yard.player.alive) return;
    this.gloats = true;
    if (this.pos.distanceTo(this.yard.player.pos) < 40) this.yard.later(1.1, () => this.alive && this.say('won'));
  }

  public draw(dt: number): void {
    super.draw(dt);
    if (this.words > 0) {
      // His lamp is all the mouth he has got.
      this.words -= dt;
      const t = this.words * 19;
      this.machine.glow = this.words > 0 ? 0.35 + 1.5 * Math.abs(Math.sin(t) * Math.sin(t * 0.37 + 1)) : 1;
    }
    if (!this.alive) this.roll(dt);
    else if (this.patience > COUNTS) this.machine.spin = (this.patience - COUNTS) / (ENOUGH - COUNTS);
    else if (this.calm && this.sees) {
      const { pos } = this.yard.player;
      this.machine.aimPitch = Math.atan2(pos.y - this.pos.y - 1.6, Math.max(3, Math.hypot(pos.x - this.pos.x, pos.z - this.pos.z)));
    }
  }

  /** The hat leaves on its own: up, down, a few hops, and it lies there. */
  private roll(dt: number): void {
    if (this.rests || !dt) return;
    const { position: at, quaternion: q } = this.hat;
    this.fling.y -= 9.8 * dt;
    at.addScaledVector(this.fling, dt);
    const fast = this.whirl.length();
    if (fast > 0.01) q.premultiply(turn.setFromAxisAngle(spin.copy(this.whirl).divideScalar(fast), fast * dt));
    const floor = this.arena.solids.height(at.x, at.z, at.y);
    if (at.y > floor + 0.02 || this.fling.y > 0) return;
    at.y = floor + 0.02;
    if (this.fling.y < -1.4) this.arena.sound.play('tink', at, Math.min(1, -this.fling.y * 0.14), 0.5);
    this.rests = this.fling.y > -1.4;
    this.fling.set(this.fling.x * 0.7, -this.fling.y * 0.42, this.fling.z * 0.7);
    this.whirl.multiplyScalar(0.55);
    // It comes to lie on its brim.
    v0.set(0, 1, 0).applyQuaternion(q);
    turn.setFromUnitVectors(v0, spin.set(0, 1, 0));
    q.premultiply(turn.slerp(new THREE.Quaternion(), this.rests ? 0 : 0.45));
  }

  public detail(step: number, hidden: boolean): void {
    super.detail(step, hidden);
    // Its shadow is not worth the trouble while nobody sees it.
    this.hat.visible = !hidden;
  }

  public dispose(): void {
    super.dispose();
    this.hat.removeFromParent();
    this.hat.geometry.dispose();
    this.hat.material.dispose();
  }
}
