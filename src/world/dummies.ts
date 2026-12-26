import * as THREE from 'three';
import type { Arena } from '../ai/arena';
import type { House } from './house';

/** What they are called among the loose pieces of the store. */
const NAMES = [0, 1, 2, 3, 4, 5].map((i) => `dummy${i}`);
/** Metres: they take notice of somebody, and this is as close as they come. */
const NOTICE = 17;
const POLITE = 1.25;
/** Metres per second while nobody looks. */
const PACE = 1.9;
/** Seconds after which they look for a new way round the furniture, and how much room they need. */
const THINKS = 0.9;
const ROOM = 0.6;
/** So far beside the middle of the picture nobody sees them any more: a cosine. */
const CORNER = 0.34;
/** How tall and how wide they are. */
const TALL = 1.8;
const WIDE = 0.3;

interface Dummy {
  readonly name: string;
  readonly home: THREE.Vector3;
  /** Which way it looks in its place. */
  readonly yaw: number;
  readonly pos: THREE.Vector3;
  turn: number;
  /** The corners on the way, and seconds until it is worked out again. */
  readonly path: THREE.Vector3[];
  wait: number;
}

const v0 = new THREE.Vector3();

/** The mannequins of the department store. They never move. It is only that each time one looks round they are closer. */
export class Dummies {
  private readonly all: Dummy[];

  constructor(
    private readonly arena: Arena,
    private readonly house: House
  ) {
    const { rows, loose = {} } = house.data;
    this.all = NAMES.map((name) => {
      const [, x, y, z, , qy, , qw] = rows[loose[name]];
      const home = new THREE.Vector3(x, y, z);
      return { name, home, yaw: 2 * Math.atan2(qy, qw), pos: home.clone(), turn: 0, path: [], wait: 0 };
    });
    this.all.forEach((d) => this.pose(d));
  }

  private pose(d: Dummy): void {
    const mesh = this.house.loose.get(d.name);
    mesh?.position.copy(d.pos);
    mesh?.rotation.set(0, d.turn, 0);
  }

  /** Can the player see it? */
  private seen(d: Dummy): boolean {
    const { eye, front } = this.arena.fx;
    v0.copy(d.pos).setY(d.pos.y + TALL * 0.7).sub(eye);
    if (v0.dot(front) < CORNER * v0.length()) return false;
    const { pos } = d;
    return [0.3, 0.95].some((h) => this.arena.solids.clear(eye.x, eye.y, eye.z, pos.x, pos.y + TALL * h, pos.z));
  }

  /**
   * They come closer to `to`, or only look there if they are `busy`. Returns those that stand right beside the
   * player and in the picture: somebody has just turned round to them.
   */
  public update(dt: number, to: THREE.Vector3, busy: boolean): THREE.Vector3[] {
    const { player } = this.arena;
    const met: THREE.Vector3[] = [];
    for (const d of this.all) {
      const way = v0.subVectors(to, d.pos);
      const off = Math.hypot(way.x, way.z);
      if (Math.abs(way.y) > 1.5 || off > NOTICE) continue;
      const look = Math.atan2(way.x, way.z);
      if (this.seen(d)) {
        if (d.pos.distanceTo(player.pos) < POLITE + 1 && !d.pos.equals(d.home)) met.push(d.pos);
        continue;
      }
      d.turn = look - d.yaw;
      if (!busy && off > POLITE) this.walk(d, to, Math.min(PACE * dt, off - POLITE), dt);
      this.pose(d);
    }
    return met;
  }

  private walk(d: Dummy, to: THREE.Vector3, step: number, dt: number): void {
    const { nav, solids } = this.arena;
    if ((d.wait -= dt) < 0) {
      if (!this.arena.mayPath()) return;
      d.wait = THINKS;
      nav.path(d.pos, to, ROOM, d.path);
    }
    while (d.path.length > 1 && Math.hypot(d.path[0].x - d.pos.x, d.path[0].z - d.pos.z) < 0.3) d.path.shift();
    if (!d.path.length) return;
    const { x, y, z } = d.pos;
    const way = v0.set(d.path[0].x - x, 0, d.path[0].z - z);
    d.pos.addScaledVector(way, Math.min(1, step / (way.length() || 1)));
    solids.push(d.pos, WIDE, TALL);
    // No stairs in these shoes.
    if (Math.abs(solids.height(d.pos.x, d.pos.z, y) - y) > 0.05) d.pos.set(x, y, z);
  }

  public dispose(): void {
    for (const d of this.all) {
      d.pos.copy(d.home);
      d.turn = 0;
      d.path.length = 0;
      this.pose(d);
    }
  }
}
