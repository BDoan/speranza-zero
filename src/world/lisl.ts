import * as THREE from 'three';
import { rnd } from '../ai/foe';
import type { House } from './house';
import type { Yard } from './works';

/** How near a shot has to pass her middle: metres. */
const SIZE = 2.4;
/** Seconds until all the air is out, and what is left of her then. */
const LONG = 5.2;
const LEFT = 0.16;
/** Where she flies about: metres round her string, and between these heights below it and above. */
const ROOM = 4;
const LOW = -6.5;
const HIGH = 4.5;
const SPEED = 11;
/** The floor under the dome. */
const FLOOR = -5.9;

const v0 = new THREE.Vector3();
const line = new THREE.Line3();

/** Lisl, the balloon cow under the dome of the department store. She holds a great deal of air, until somebody shoots. */
export class Lisl {
  private readonly home: THREE.Vector3;
  private readonly at: THREE.Vector3;
  private readonly speed = new THREE.Vector3();
  /** Seconds since she has been hit. Below zero nobody has. */
  private since = -1;
  private fell = 0;
  private puff = 0;

  constructor(
    private readonly raid: Yard,
    private readonly house: House
  ) {
    const [, x, y, z] = house.data.rows[house.data.loose!.cow];
    this.home = new THREE.Vector3(x, y, z);
    this.at = this.home.clone();
    raid.fx.watchers.push(this);
  }

  public shot(from: THREE.Vector3, to: THREE.Vector3): void {
    if (this.since >= 0) return;
    line.set(from, to).closestPointToPoint(this.at, true, v0);
    if (v0.distanceTo(this.at) < SIZE) this.burst(v0);
  }

  public blast(at: THREE.Vector3, size: number): void {
    if (this.since < 0 && at.distanceTo(this.at) < SIZE + 3 * size) this.burst(at);
  }

  private burst(hole: THREE.Vector3): void {
    const { raid } = this;
    this.since = 0;
    this.speed.subVectors(this.at, hole).normalize().multiplyScalar(SPEED);
    raid.sound.play('pfft', this.at, 1, 0.55);
    raid.sound.play('cow', this.at, 0.9, 1.5);
    raid.fx.smoke(hole, 1.2, 0.9, 0.4);
    raid.earn(50, 'Let the cow out');
  }

  public update(dt: number): void {
    const cow = this.house.loose.get('cow');
    if (!cow) return;
    if (this.since < 0) {
      const t = this.raid.time;
      cow.position.copy(this.at.copy(this.home)).y += 0.12 * Math.sin(t * 0.6);
      cow.rotation.set(0.03 * Math.sin(t * 0.43), 0.3 * Math.sin(t * 0.11), 0.03 * Math.sin(t * 0.51));
      return;
    }
    if (this.since > LONG) return this.fall(dt, cow);
    this.since += dt;
    const { at, speed, home, raid } = this;
    const left = 1 - this.since / LONG;
    // Air comes out behind her, and never straight.
    speed.x += rnd(-60, 60) * dt;
    speed.y += rnd(-60, 60) * dt;
    speed.z += rnd(-60, 60) * dt;
    speed.setLength(SPEED * (0.35 + 0.65 * left));
    at.addScaledVector(speed, dt);
    const off = v0.subVectors(at, home).setY(0);
    if (off.length() > ROOM && off.dot(speed) > 0) speed.reflect(off.normalize());
    if ((at.y > home.y + HIGH && speed.y > 0) || (at.y < home.y + LOW && speed.y < 0)) speed.y *= -1;
    cow.position.copy(at);
    cow.rotation.x += dt * 9 * left;
    cow.rotation.y += dt * 13 * left;
    cow.scale.setScalar(LEFT + (1 - LEFT) * left);
    if ((this.puff -= dt) > 0) return;
    this.puff = 0.24;
    raid.fx.smoke(at, 0.5 + 0.5 * left, 0.9, 0.25);
    if (left > 0.15) raid.sound.play('pfft', at, 0.5 + 0.4 * left, 0.8 + (1 - left) * 1.1);
  }

  /** What is left of her comes down. */
  private fall(dt: number, cow: THREE.Mesh): void {
    const { at, raid } = this;
    const floor = FLOOR + 0.25;
    if (at.y <= floor) return;
    this.fell += 9 * dt;
    at.y = Math.max(floor, at.y - Math.min(4, this.fell) * dt);
    cow.position.copy(at);
    if (at.y > floor) return;
    raid.sound.play('squeak', at, 0.9, 0.7);
    if (at.distanceTo(raid.player.pos) < 30) raid.tell('Lisl has let herself go.', 'info');
    raid.fx.dust(at, 0.6, 4);
  }

  public dispose(): void {
    const cow = this.house.loose.get('cow');
    cow?.position.copy(this.home);
    cow?.rotation.set(0, 0, 0);
    cow?.scale.setScalar(1);
  }
}
