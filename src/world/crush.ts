import * as THREE from 'three';
import { Foe, rnd } from '../ai/foe';
import { Rival } from '../ai/rival';
import type { Target } from '../combat/targets';
import { Junk } from '../fx/debris';
import type { Yard } from './works';

/** What is said about its victims; `{}` is the name of a person. */
export interface Epitaphs {
  robot: readonly string[];
  person: readonly string[];
}

const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const pick = <X>(a: readonly X[]): X => a[Math.floor(Math.random() * a.length)];

/** Something very heavy that comes along from the east or the west, and what becomes of those who are in its way. */
export class Crush {
  /** What it looks like to somebody who gets hit by it. */
  public readonly self: Target;
  /** Whom it has hit, or who has jumped aside, and until when it leaves them alone. */
  private readonly met = new Map<Target, number>();

  constructor(
    private raid: Yard,
    id: number,
    name: string,
    private says: Epitaphs
  ) {
    const pos = new THREE.Vector3();
    this.self = {
      id, team: 'neutral', name, alive: true, pos, vel: new THREE.Vector3(), reach: 3,
      center: (out) => out.copy(pos).setY(pos.y + 1.6),
      aimAt: (out) => out.copy(pos).setY(pos.y + 1.6),
      shapes: () => [],
      hurt: () => ({ dealt: 0, feel: 'metal', killed: false })
    };
  }

  /** 1 towards the east, -1 towards the west. */
  private get way(): number {
    return Math.sign(this.self.vel.x) || 1;
  }

  public update(): void {
    for (const [who, until] of this.met) if (until < this.raid.time) this.met.delete(who);
  }

  /** Has it dealt with this one just now? */
  public spares(who: Target): boolean {
    return this.met.has(who);
  }

  /** Most people hear it coming: this share of them jumps aside in time. */
  public aside(f: Rival, side: number, share: number): void {
    const jumps = Math.random() < share;
    this.met.set(f, this.raid.time + (jumps ? 4 : 0.2));
    if (jumps) f.toss(v0.set(0, 0, side || 1), 11, 4);
  }

  /**
   * Hits somebody who stands on this `side` of its middle. `k`: how fast it is, 1 at its fastest; `harm`: what that does
   * then; `by`: whose doing it is. True if that was the end of them.
   */
  public hit(f: Foe, side: number, k: number, harm: number, by: Target | null): boolean {
    const { raid, way } = this;
    const { fx, sound, player } = raid;
    side ||= Math.random() < 0.5 ? 1 : -1;
    this.met.set(f, raid.time + 1.2);
    const was = f.alive;
    f.center(v0);
    if (was && k > 0.06)
      f.hurt({ amount: harm * k * k, dir: v1.set(way * 0.9, 0.15, side * 0.4).normalize().clone(), point: v0.clone(), zone: 'body', from: by, kind: 'blast', pen: 100, shield: 1, armor: 1 });
    f.toss(v1.set(way, 0, side * 0.62), 34 * k, 15 * k);
    if (!was && k < 0.5) return false;
    const near = Math.max(0, 1 - player.pos.distanceTo(v0) / 70);
    fx.shake += 0.7 * near * k;
    sound.play(f instanceof Rival ? 'slam' : 'crash', v0, k, rnd(0.9, 1.1));
    if (f instanceof Rival) fx.dust(v0, 1.4, 6);
    else {
      fx.sparks(v0, v1.set(way * 0.8, 0.5, side * 0.5), 46, 5, 19, 0.8, '#ffc060', 11, 0.035, 1);
      fx.blink(v0.clone(), '#ffb060', 9, 0.2);
      for (let i = 0; i < 9; i++) fx.spill(v0, v1.set(way * rnd(4, 15), rnd(3, 9), side * rnd(0, 7)), rnd(0.07, 0.2), Math.floor(rnd(0, 4)) as Junk, i % 2 ? '#8f8a80' : '#b8653a', rnd(5, 9));
    }
    if (!was || f.alive) return false;
    if (near > 0) raid.tell(f instanceof Rival ? pick(this.says.person).replace('{}', f.name) : pick(this.says.robot), 'good');
    return true;
  }

  /** The player gets hit as well. */
  public strike(side: number, k: number, harm: number): void {
    const { raid, way } = this;
    const p = raid.player;
    side ||= 1;
    this.met.set(p, raid.time + 0.9);
    p.hurt({ amount: harm * k ** 1.2, dir: v1.set(way * 0.85, 0, side * 0.5).normalize().clone(), point: p.pos.clone().setY(p.pos.y + 1), zone: 'body', from: this.self, kind: 'blast', pen: 45, shield: 1, armor: 1 });
    p.vel.set(way * 13 * k, p.vel.y, side * 9.5 * k);
    p.toss(8 * k);
    raid.fx.shake += 1.1 * k;
    raid.sound.play('slam', null, k);
  }

  /** Beside it there is no room: puts somebody at this z. */
  public shove(who: Target, side: number, z: number, slow: boolean): void {
    who.pos.z = z;
    if (slow) return;
    who.vel.z = (side || 1) * 3;
    who.vel.x += this.way * 2;
  }
}
