import * as THREE from 'three';
import type { Player } from '../engine/player';
import type { Gun, GunRack } from '../entities/guns';
import { gearKey, put } from '../systems/armory';
import { LootItem, WeaponPlatformId } from '../types/game';
import { computeWeaponStats, fitted } from './ballistics';

/** A gun that the player has with them, and what is left in it. */
interface Arm {
  gun: Gun;
  mag: number;
  reserve: number;
  /** What it was in somebody's pack. Null for the one from home. */
  item: LootItem | null;
}

/** Seconds until a gun is on the back and the other one leaves it, and until that one is ready. */
const CHANGE = { over: 0.22, long: 0.5 };
/** Seconds for which a wish to change guns waits until the hands are free. */
const PATIENCE = 0.8;
/** The spare rounds that come with a gun somebody else has been shooting with. */
const SPARE = 0.5;

const size = new THREE.Vector3();

/**
 * The guns that the player has in a raid: the one from home, and one that belonged to somebody else a minute ago.
 * One is in the hands, the other on the back. The one from home always stays with the player.
 */
export class Arms {
  private readonly home: Arm;
  private found: Arm | null = null;
  private held: Arm;
  /** Seconds since the hands began to change guns, and the one they want. */
  private clock = 0;
  private wanted: Arm | null = null;
  private wish = 0;
  /** What was left in those that had to go again, should they come back. */
  private left = new Map<string, { mag: number; reserve: number }>();

  constructor(
    private p: Player,
    private rack: GunRack
  ) {
    this.held = this.home = { gun: p.person.gun!, mag: p.mag, reserve: p.reserve, item: null };
  }

  /** The gun on the back. */
  private get other(): Arm | null {
    return this.held === this.home ? this.found : this.home;
  }

  /** The gun on the back, as it is put together. */
  public get back(): Gun['build'] | null {
    return this.other?.gun.build ?? null;
  }

  /** What it is called. */
  public get backName(): string {
    return this.other ? computeWeaponStats(this.other.gun.build).name : '';
  }

  /** Rounds that are left in the gun on the back and beside it. */
  public get backLeft(): number {
    return this.other ? this.other.mag + this.other.reserve : 0;
  }

  /** No gun has room for another spare round. */
  public get full(): boolean {
    const { p, other } = this;
    return p.reserve >= p.stats.spare && (!other || other.reserve >= p.weigh(other.gun.build).spare);
  }

  /** Every gun has less than a fifth of what it came with. */
  public get low(): boolean {
    const { p, other } = this;
    const few = (n: number, st: { magCapacity: number; spare: number }): boolean => n < (st.magCapacity + st.spare) * 0.2;
    return few(p.mag + p.reserve, p.stats) && (!other || few(this.backLeft, p.weigh(other.gun.build)));
  }

  /** The gun that comes home with the player as something new. */
  public get loot(): LootItem | null {
    return this.found?.item ?? null;
  }

  /** The hands are free to change guns. */
  public get free(): boolean {
    const { p } = this;
    return p.alive && !p.car && !p.frozen && !p.rolling && !p.armful && !this.wanted;
  }

  /** Takes the other gun into the hands, or does so as soon as they are free. */
  public swap(): boolean {
    if (!this.other) return false;
    if (!this.free) {
      this.wish = PATIENCE;
      return false;
    }
    this.begin(this.other);
    return true;
  }

  /** Takes a gun out of a pack into the hands, with the player's own parts on it as far as they fit. Returns the one that had to go for it. */
  public use(item: LootItem): LootItem | null {
    const { p } = this;
    const kit = { ...p.loadout, weapon: { ...this.home.gun.build } };
    put(kit, gearKey(item));
    const build = fitted(kit.weapon);
    const st = p.weigh(build);
    const old = this.found;
    this.found = { gun: this.rack.assemble(build, p.person.light), mag: st.magCapacity, reserve: Math.round(st.spare * SPARE), ...this.left.get(item.id), item };
    if (old && old !== this.held) this.scrap(old);
    this.begin(this.found);
    return old?.item ?? null;
  }

  private begin(next: Arm): void {
    const { p } = this;
    this.wanted = next;
    this.clock = this.wish = 0;
    p.stopTask();
    p.cancelReload();
    p.changing = true;
    p.person.stowed = true;
    p.arena.sound.play('take', null, 0.4, 0.8);
  }

  public update(dt: number): void {
    const { p } = this;
    if (this.wish > 0 && (this.wish -= dt) > 0 && this.free) this.swap();
    if (!p.changing) return;
    this.clock += dt;
    if (this.wanted && (this.clock >= CHANGE.over || !p.alive)) this.exchange(this.wanted);
    if (this.clock >= CHANGE.long || !p.alive) p.changing = false;
  }

  private exchange(next: Arm): void {
    const { p } = this;
    const was = this.held;
    was.mag = p.mag;
    was.reserve = p.reserve;
    this.wanted = null;
    this.held = next;
    p.arm(next.gun, next.mag, next.reserve);
    p.person.stowed = false;
    p.arena.sound.play('rack', null, 0.5);
    if (was === this.home || was === this.found) this.hang(was.gun);
    else this.scrap(was);
  }

  /** Onto the back, with its middle where the strap is. */
  private hang(gun: Gun): void {
    const { strap, behind } = this.p.person;
    strap.clear();
    strap.position.set(0.02, 0.02, -behind);
    gun.body.geometry.computeBoundingBox();
    const box = gun.body.geometry.boundingBox!;
    box.getCenter(gun.group.position).negate();
    // Its left side lies on the back. What sticks out far there sinks in.
    gun.group.position.x += Math.min(0.085, box.getSize(size).x / 2);
    gun.group.quaternion.identity();
    strap.add(gun.group);
  }

  private scrap(a: Arm): void {
    if (a.item) this.left.set(a.item.id, { mag: a.mag, reserve: a.reserve });
    a.gun.group.removeFromParent();
    (a.gun.body.material as THREE.Material).dispose();
  }

  /** So many rounds for this kind of gun, wherever the player has it. */
  public load(kind: WeaponPlatformId, n: number): void {
    const { p } = this;
    const most = (a: Arm): number => {
      const st = p.weigh(a.gun.build);
      return st.spare + st.magCapacity;
    };
    if (this.held.gun.build.platform === kind) p.reserve = Math.min(p.reserve + n, most(this.held));
    else if (this.other?.gun.build.platform === kind) this.other.reserve = Math.min(this.other.reserve + n, most(this.other));
  }

  /** Spare rounds for every gun, as a share of what it comes with. */
  public refill(share: number): void {
    const { p } = this;
    p.reserve = Math.min(p.stats.spare, p.reserve + Math.ceil(p.stats.spare * share));
    if (!this.other) return;
    const { spare } = p.weigh(this.other.gun.build);
    this.other.reserve = Math.min(spare, this.other.reserve + Math.ceil(spare * share));
  }

  public dispose(): void {
    if (this.other) this.scrap(this.other);
  }
}
