import * as THREE from 'three';
import { rnd } from '../ai/foe';
import type { Target } from '../combat/targets';
import { Junk } from '../fx/debris';
import { Film } from '../fx/sheet';
import { Tile } from '../fx/sprites';
import type { House } from './house';
import { Surface } from './solids';
import type { Yard } from './works';

/** So many bullets the hook takes. Any blast nearby is enough at once. */
const HOLDS = 5;
/** From its lower rim up to the hook, to the middle of the slings, and to its own middle. */
const HOOK = 3.7;
const SLINGS = 3.25;
const MIDDLE = 0.75;
/** How near a shot has to pass the middle of the slings. */
const NEAR = 0.8;
/** Seconds from the first sling that snaps to the second. */
const LURCH = 1.05;
/** Where its lower rim comes to rest: on the open turbine under the pit. */
const DOWN = -2.75;
const PULL = 13;
/** Its size: radius and height. */
const WIDE = 2.45;
const TALL = 1.5;

const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const axis = new THREE.Vector3();
const lean = new THREE.Quaternion();
const line = new THREE.Line3();

/**
 * The inside of generator three: forty tons of copper that somebody has left hanging on the crane, right over the
 * open turbine. The hook is old. Whoever shoots at it often enough gets to see what happens, and so does everybody
 * who is down in the cellar at that moment.
 */
export class Rotor {
  private readonly mesh: THREE.Mesh | undefined;
  /** Where its lower rim hangs. */
  private readonly home: THREE.Vector3;
  private readonly solid: number;
  private hits = 0;
  /** Seconds since the first sling has snapped. Below zero both hold. */
  private time = -1;
  private down = false;
  private by: Target | null = null;
  /** How far it leans, how fast that changes, and which way: an angle on the ground. */
  private tilt = 0;
  private speed = 0;
  private way = 0;
  private tick = 0;

  constructor(private raid: Yard, house: House, private hall: { readonly on: boolean; fallen(at: THREE.Vector3): void }) {
    const [, x, y, z] = house.data.rows[house.data.loose!.rotor];
    this.home = new THREE.Vector3(x, y, z);
    this.mesh = house.loose.get('rotor');
    this.solid = raid.solids.cylinder(x, z, WIDE);
    raid.solids.moveCylinder(this.solid, y);
    this.pose(0);
    raid.fx.watchers.push(this);
  }

  /** The middle of the slings: what there is to aim at. */
  private slings(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.home).setY(this.home.y + SLINGS);
  }

  /** Every shot in the raid, from here to there. */
  public shot(from: THREE.Vector3, to: THREE.Vector3): void {
    if (this.time >= 0) return;
    line.set(from, to).closestPointToPoint(this.slings(v0), true, v1);
    if (v1.distanceToSquared(v0) > NEAR * NEAR) return;
    const { fx, sound, player } = this.raid;
    // The player's, if it comes from there or the player has it in view.
    const aims = axis.subVectors(v0, fx.eye).normalize().dot(fx.front) > 0.99;
    this.by = aims || from.distanceTo(player.pos) < 4 ? player : null;
    this.hits++;
    axis.subVectors(from, to).normalize();
    fx.clang(v1.clone(), axis.clone().negate(), true);
    sound.play('plate', v0, 0.9, rnd(0.5, 0.6));
    this.way = Math.atan2(axis.x, axis.z);
    this.speed += 0.1;
    if (this.hits === 2 && this.by) this.raid.tell('That hook is not up to code.', 'info');
    if (this.hits >= HOLDS) this.snap();
    else if (this.hits > 1) sound.play('groan', v0, 0.5, rnd(1.7, 1.9));
  }

  public blast(at: THREE.Vector3, size: number): void {
    if (this.time >= 0 || at.distanceTo(this.slings(v0)) > 1.6 + 3 * size) return;
    this.by = this.raid.player;
    this.snap();
  }

  private snap(): void {
    const { fx, sound, player } = this.raid;
    this.time = 0;
    this.slings(v0);
    fx.sparks(v0, v1.set(0, 0.6, 0), 40, 3, 13, 1.1, '#ffc060', 10, 0.03, 0.9);
    fx.blink(v0.clone(), '#ffb060', 7, 0.25);
    fx.dust(v0, 1.2, 5);
    sound.play('crash', v0, 0.8, 1.7);
    sound.play('groan', v0, 1, 1.5);
    this.speed += 0.9;
    fx.shake += 0.25 * Math.max(0, 1 - player.pos.distanceTo(v0) / 40);
    if (player.pos.distanceTo(v0) < 40) this.raid.tell('LOOK OUT BELOW!', 'bad');
  }

  /** Puts it where it is now: `y` metres above its place on the crane. */
  private pose(y: number, centred = 0): void {
    const m = this.mesh;
    if (!m) return;
    axis.set(Math.cos(this.way), 0, -Math.sin(this.way));
    m.quaternion.copy(lean.setFromAxisAngle(axis, this.tilt));
    // It swings about the hook; on its way down it comes back to the middle of the pit.
    v0.set(0, MIDDLE - HOOK, 0).applyQuaternion(lean).setY(MIDDLE - HOOK);
    v0.x *= 1 - centred;
    v0.z *= 1 - centred;
    m.position.copy(this.home).add(v0);
    m.position.y += HOOK + y;
    m.position.sub(v0.set(0, MIDDLE, 0).applyQuaternion(lean));
  }

  public update(dt: number): void {
    if (this.down) {
      // It rocks a little until it has settled.
      if (this.time > 9) return;
      this.time += dt;
      this.tilt = 0.05 + 0.09 * Math.exp(-3.2 * this.time) * Math.cos(15 * this.time);
      this.pose(DOWN - this.home.y, 1);
      return;
    }
    const falls = this.time - LURCH;
    if (falls < 0) {
      // A pendulum that comes to rest. With one sling it hangs askew.
      const rest = this.time < 0 ? 0 : 0.15;
      if (this.time < 0 && Math.abs(this.speed) < 0.002 && Math.abs(this.tilt) < 0.001) return;
      this.speed += (-(this.tilt - rest) * 14 - this.speed * 1.1) * dt;
      this.tilt += this.speed * dt;
      if (this.time >= 0) {
        this.time += dt;
        this.tick -= dt;
        if (this.tick < 0) {
          this.tick = 0.12;
          this.raid.fx.sparks(this.slings(v0), v1.set(0, 0.3, 0), 6, 2, 6, 1, '#ffc060', 8);
        }
      }
      this.pose(this.time < 0 ? 0 : -0.24 * Math.min(1, this.time * 6));
      return;
    }
    this.time += dt;
    const y = -0.24 - 0.5 * PULL * falls * falls;
    this.tilt += dt * 0.12;
    if (this.home.y + y > DOWN) {
      this.pose(y, Math.min(1, falls * 2.2));
      return;
    }
    this.land();
  }

  private land(): void {
    const { raid } = this;
    const { fx, sound, solids, player } = raid;
    const { x, z } = this.home;
    this.down = true;
    this.time = 0;
    this.pose(DOWN - this.home.y, 1);
    solids.moveCylinder(this.solid, DOWN);
    for (const [hx, hz] of [[2.4, 0.95], [0.95, 2.4], [1.7, 1.7]]) solids.addFloor([x, z, hx, hz, 0, DOWN + TALL, DOWN + TALL, 0.4, Surface.Metal]);
    // Whoever has jumped onto the turbine just now has bad luck.
    const pit = new THREE.Vector3(x, DOWN + TALL + 0.4, z);
    const hall = new THREE.Vector3(x, 0.5, z);
    // Without the lamps there is little light for the dust to catch.
    const dust = this.hall.on ? '#ab9a80' : '#5f5647';
    raid.blast(pit, 12, 1100, this.by, 8, false, true);
    raid.blast(hall, 8, 60, this.by, 9, false, true);
    raid.noise(hall, 140, this.by, 'blast');

    const far = player.pos.distanceTo(hall);
    fx.shake += 1.5 * Math.max(0, 1 - far / 75);
    sound.play('bigboom', pit, 1, 0.72);
    sound.play('slam', pit, 1, 0.55);
    sound.play('ringer-big', pit, 1, 0.5);
    raid.later(0.55, () => sound.play('groan', pit, 0.9, 0.8));

    // Sparks shoot out of the pit like a fountain, and dust runs over both floors.
    fx.blink(hall.clone(), '#ffb060', 26, 0.6);
    fx.wave(hall, 30, 1.4, 0.8);
    fx.sparks(pit, v1.set(0, 1, 0), 110, 7, 21, 0.34, '#ffb050', 13, 0.05, 1.7);
    fx.sparks(pit, v1.set(0, 0.2, 0), 60, 4, 13, 1.3, '#9fe4ff', 11, 0.03, 0.9);
    for (const [floor, r] of [[0.02, 3.1], [-6, 4.2]]) {
      fx.put(v0.set(x, floor + 0.14, z), null, { life: 0.6, size: 2 * r, grow: 20, color: '#ffd0a0', bright: 2.4, light: 1, tile: Tile.Shock, flat: true });
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2 + rnd(-0.12, 0.12);
        const v = rnd(8, 13);
        fx.put(v0.set(x + Math.cos(a) * r, floor + 0.4, z + Math.sin(a) * r), v1.set(Math.cos(a) * v, rnd(0.4, 2), Math.sin(a) * v), {
          life: rnd(1.4, 2.6), size: rnd(1.7, 2.7), grow: 1.8, color: dust, alpha: 0.7, film: Film.Puff, from: 0.06, drag: 2.6, floor
        });
      }
    }
    for (let i = 0; i < 7; i++) fx.put(v0.set(x + rnd(-1.6, 1.6), rnd(-1, 0), z + rnd(-1.6, 1.6)), v1.set(rnd(-0.5, 0.5), rnd(4, 9), rnd(-0.5, 0.5)), { life: rnd(2, 3.4), size: rnd(2, 3), grow: 3, color: dust, alpha: 0.75, film: Film.Puff, from: 0.05, drag: 1.7 });
    for (let i = 0; i < 26; i++) {
      const a = rnd(0, 6.283);
      fx.spill(v0.set(x + Math.cos(a) * 2.7, 0.2, z + Math.sin(a) * 2.7), v1.set(Math.cos(a) * rnd(1, 6), rnd(5, 12), Math.sin(a) * rnd(1, 6)), rnd(0.09, 0.24), Math.floor(rnd(0, 4)) as Junk, i % 3 ? '#8f8a80' : '#c98a52', rnd(6, 10));
    }
    // It has shaken the ceiling too.
    for (let i = 0; i < 9; i++) {
      const at = new THREE.Vector3(x + rnd(-20, 14), rnd(13, 15), rnd(-100, -83));
      raid.later(rnd(0.15, 1.3), () => fx.dust(at, rnd(0.8, 1.4), 4, dust));
    }
    if (this.by === player) raid.earn(300, 'Generator three, in pieces. Again.');
    this.hall.fallen(pit);
  }
}
