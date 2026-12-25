import * as THREE from 'three';
import type { Arena } from '../ai/arena';
import { Loop } from '../audio/sound';
import type { House } from './house';
import { Surface } from './solids';

/** Metres per second, and how softly it starts and stops. */
const SPEED = 2.6;
const SOFT = 1.3;
/** Seconds until the gate is shut and the platform moves. */
const GATE = 0.9;
/** Half its size along x and z: it fills the shaft. */
const HALF = [2.2, 1.95] as const;
/** Its gates: at the machine hall, and at the road on the dam. */
const ENDS = ['below', 'above'] as const;

/** Whoever stands on the platform, and what lies there. */
interface Rider {
  readonly pos: THREE.Vector3;
  rise?(by: number): void;
}

/**
 * The freight lift in the dam: an open platform between the machine hall and the road on top. Its gates
 * open only where it stands, and only once the mains are on.
 */
export class Hoist {
  /** Middle of the platform, where feet stand. */
  public readonly at = new THREE.Vector3();
  /** Height of its two ends. */
  public readonly heights: number[];
  /** The end it stands at or goes to. */
  public end = 0;
  public moving = false;
  private powered = false;
  /** Seconds since somebody has sent it off. */
  private time = 0;
  private speed = 0;
  /** Where the gate is that it has left last. */
  private sill = 0;
  private readonly storey: number;
  private hum: Loop | null = null;
  private tune: Loop | null = null;

  /** `gates`: what is in the way while they are shut. `riders`: everybody and everything that may be on it. */
  constructor(
    private arena: Arena,
    private house: House,
    private gates: Record<string, number>,
    private riders: () => Rider[]
  ) {
    const { rows, loose, swaps } = house.data;
    const [, x, y, z] = rows[loose!.platform];
    this.at.set(x, y, z);
    this.heights = ENDS.map((n) => rows[swaps![n][0]][2]);
    this.storey = arena.solids.addFloor([x, z, ...HALF, 0, y, y, 0.3, Surface.Metal]);
    ENDS.forEach((_, i) => this.bar(i, false));
    this.lay();
  }

  /** The mains are on. */
  public start(): void {
    this.powered = true;
    this.gate(true);
  }

  /** Does somebody stand on it? */
  public under(p: THREE.Vector3): boolean {
    return Math.abs(p.x - this.at.x) < HALF[0] && Math.abs(p.z - this.at.z) < HALF[1] && Math.abs(p.y - this.at.y) < 0.7;
  }

  /** Sends it to one of its ends. */
  public send(end: number): void {
    if (this.moving || !this.powered || end === this.end) return;
    this.gate(false);
    this.end = end;
    this.moving = true;
    this.time = this.speed = 0;
    this.arena.sound.play('lever', this.at, 0.9, 0.8);
  }

  public update(dt: number): void {
    const { sound, player } = this.arena;
    // Nobody has ever found out how to switch the music off.
    if (this.powered && player.pos.distanceTo(this.at) < 16) {
      this.tune ??= sound.loop('muzak');
      this.tune.set(this.at, 0.55);
    } else {
      this.tune?.stop();
      this.tune = null;
    }
    if (!this.moving) return;
    this.time += dt;
    if (this.time < GATE) return;
    const way = this.heights[this.end] - this.at.y;
    const left = Math.abs(way);
    this.speed = Math.min(SPEED, this.speed + SOFT * dt, Math.sqrt(2 * SOFT * left) + 0.03);
    const step = Math.sign(way) * Math.min(left, this.speed * dt);
    const on = this.aboard();
    this.at.y += step;
    for (const r of on) {
      if (r.rise) r.rise(step);
      else r.pos.y += step;
    }
    this.lay();
    this.hum ??= sound.loop('winch');
    this.hum.set(this.at, 0.7, 0.55 + 0.15 * this.speed);
    if (left - Math.abs(step) > 0.001) return;
    this.moving = false;
    this.hum.stop();
    this.hum = null;
    sound.play('dock', this.at, 0.8, 0.9);
    if (this.under(player.pos)) this.arena.fx.shake += 0.35;
    this.gate(true);
  }

  private lay(): void {
    this.arena.solids.moveStorey(this.storey, this.at.y);
    // The hall may still be on its way down the wire.
    this.house.loose.get('platform')?.position.copy(this.at);
  }

  private bar(end: number, open: boolean): void {
    this.house.turn(ENDS[end], open);
    this.arena.solids.setBox(this.gates[ENDS[end]], open ? 0 : this.house.data.shut![ENDS[end]][8]);
  }

  /** The gate where it stands. */
  private gate(open: boolean): void {
    this.bar(this.end, open);
    this.arena.sound.play(open ? 'doors' : 'latch', this.at, 0.8, 0.75);
    if (open) return;
    this.sill = this.house.data.shut![ENDS[this.end]][0];
    this.aboard();
  }

  /** Who rides along. Nobody is left between the gate and the platform, and nobody walks off its edge on the way. */
  private aboard(): Rider[] {
    const { x, y, z } = this.at;
    const on = this.riders().filter(({ pos }) => pos.x > this.sill && pos.x < x + HALF[0] && Math.abs(pos.z - z) < HALF[1] && Math.abs(pos.y - y) < 0.7);
    for (const { pos } of on) pos.x = Math.max(pos.x, x - HALF[0] + 0.45);
    return on;
  }

  public dispose(): void {
    this.hum?.stop();
    this.tune?.stop();
  }
}
