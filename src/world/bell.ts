import * as THREE from 'three';
import { Foe, rnd } from '../ai/foe';
import { Rival } from '../ai/rival';
import { Warden } from '../ai/wardens';
import type { Target } from '../combat/targets';
import { dizzy } from '../fx/gadgets';
import { Tile } from '../fx/sprites';
import type { House } from './house';
import type { Yard } from './works';

/** From its lower rim up to the beam it hangs on, and up to its middle. */
const HANGS = 1.7;
const MIDDLE = 0.8;
/** How near a shot has to pass its middle. */
const NEAR = 1.1;
/** A pendulum: how fast it comes back, how soon it comes to rest, what a stroke gives it, and how far it has to swing for the clapper. */
const BACK = 11;
const REST = 0.3;
const STROKE = 2.7;
const CLAPS = 0.26;
/** Metres on which machines cannot stand it, for so many seconds, and how long it is good for nothing but noise afterwards. */
const REACH = 62;
const STUNS = 4.6;
const PAUSE = 20;

const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const line = new THREE.Line3();

/**
 * The bell in the church tower. It has been silent since that morning. Whoever hits it hears why that was better for
 * the machines: their gyroscopes cannot stand it, and the whole town holds its head.
 */
export class Bell {
  /** Its middle, and the beam over it. */
  private readonly at: THREE.Vector3;
  private readonly beam: THREE.Vector3;
  private angle = 0;
  private speed = 0;
  private wait = 0;
  /** The side on which the clapper has struck last. */
  private side = 0;
  private known = false;
  private readonly reeling = new Map<Foe, number>();

  constructor(
    private raid: Yard,
    private town: House
  ) {
    const [, x, y, z] = town.data.rows[town.data.loose!.bell];
    this.at = new THREE.Vector3(x, y + MIDDLE, z);
    this.beam = new THREE.Vector3(x, y + HANGS, z);
    raid.fx.watchers.push(this);
    this.pose();
  }

  /** Every shot in the raid, from here to there. */
  public shot(from: THREE.Vector3, to: THREE.Vector3): void {
    line.set(from, to).closestPointToPoint(this.at, true, v0);
    if (v0.distanceToSquared(this.at) > NEAR * NEAR) return;
    const { fx, player } = this.raid;
    const mine = from.distanceTo(player.pos) < 4 || v1.subVectors(this.at, fx.eye).normalize().dot(fx.front) > 0.99;
    fx.clang(v0.clone(), v1.subVectors(from, to).normalize().clone(), true);
    this.ring(Math.sign(to.x - from.x) || 1, mine ? player : null);
  }

  public blast(at: THREE.Vector3, size: number): void {
    if (at.distanceTo(this.at) < 2 + 3 * size) this.ring(Math.sign(this.at.x - at.x) || 1, this.raid.player);
  }

  private ring(way: number, by: Target | null): void {
    const { raid, at } = this;
    const { fx, player } = raid;
    if (this.wait > 0) {
      // It is still busy with the last one.
      this.speed += way * 0.25;
      raid.sound.play('on-bell', at, 0.7, 0.6);
      return;
    }
    this.wait = PAUSE;
    this.speed += way * STROKE;
    this.side = way;
    this.clap(1);
    fx.wave(at.clone(), 46, 1, 1.1);
    let n = 0;
    for (const f of raid.foes) {
      const d = f.pos.distanceTo(at);
      if (!f.alive || d > REACH) continue;
      if (f instanceof Rival) {
        f.daze(1.3);
        continue;
      }
      // Sound is not that fast.
      raid.later(d / 90, () => {
        if (!f.alive) return;
        f.daze(STUNS);
        this.reeling.set(f, raid.time + STUNS);
      });
      n++;
    }
    if (!by) return;
    raid.earn(this.known ? 20 : 90, 'Rang the bell');
    if (n || !this.known) raid.tell(n > 5 ? 'The whole town holds its head.' : n ? 'It tolls for the robots.' : 'Nobody came. The bell does not mind.', n ? 'good' : 'info');
    this.known = true;
    raid.noise(v0.set(at.x, raid.solids.ground(at.x, at.z), at.z), 45, player, 'thing');
  }

  /** The clapper strikes. The louder, the farther one sees it. */
  private clap(loud: number): void {
    const { raid, at } = this;
    const { fx, sound, player } = raid;
    // Its voice fills the valley: it comes from the tower, but from nearer by.
    sound.play('ringer-big', v0.copy(at).sub(player.pos).multiplyScalar(0.3).add(player.pos), loud, 0.5);
    fx.shake += 0.35 * loud * Math.max(0, 1 - player.pos.distanceTo(at) / 60);
    for (const [grow, life] of [[34 * loud + 8, 1.2], [20 * loud + 5, 0.8]] as const)
      fx.put(at, null, { life, size: 2.4, grow, color: '#ffe0a0', bright: 0.9 * loud + 0.2, light: 1, tile: Tile.Shock, flat: true });
    fx.put(at, null, { life: 0.22, size: 3, grow: 3, color: '#ffe8b8', bright: 3 * loud, light: 1, tile: Tile.Dot });
  }

  public update(dt: number): void {
    this.wait -= dt;
    if (Math.abs(this.speed) > 0.004 || Math.abs(this.angle) > 0.002) {
      const was = this.speed;
      this.speed -= (this.angle * BACK + this.speed * REST) * dt;
      this.angle += this.speed * dt;
      // At the end of a swing the clapper meets the rim.
      const end = was > 0 !== this.speed > 0;
      const side = Math.sign(this.angle);
      if (end && Math.abs(this.angle) > CLAPS && side !== this.side) {
        this.side = side;
        this.clap(Math.min(0.6, Math.abs(this.angle) * 0.7));
      }
      this.pose();
    }
    const { fx, time } = this.raid;
    for (const [f, until] of this.reeling) {
      if (!f.alive || time > until) {
        this.reeling.delete(f);
        if (f instanceof Warden) f.machine.root.rotation.z = 0;
        continue;
      }
      if (!(f instanceof Warden)) continue;
      f.machine.root.rotation.z = 0.16 * Math.min(1, until - time) * Math.sin(time * 9 + f.id);
      dizzy(fx, f.center(v0).setY(f.pos.y + f.spec.tall + 0.25), time + f.id, 0.3 + 0.25 * f.spec.radius);
      if (Math.random() < dt * 2) fx.spark(v0, 3, '#9fe4ff', rnd(2, 4));
    }
  }

  private pose(): void {
    const m = this.town.loose.get('bell');
    if (!m) return;
    m.castShadow = true;
    m.rotation.z = this.angle;
    m.position.set(this.beam.x + Math.sin(this.angle) * HANGS, this.beam.y - Math.cos(this.angle) * HANGS, this.beam.z);
  }

  public dispose(): void {
    this.angle = this.speed = 0;
    this.pose();
    this.reeling.clear();
  }
}
