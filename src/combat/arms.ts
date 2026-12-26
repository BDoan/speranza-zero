import type * as THREE from 'three';
import type { Player } from '../engine/player';
import type { Gun, GunRack } from '../entities/guns';
import { stow } from '../entities/stow';
import { gearKey, gunIn, put } from '../systems/armory';
import { LootItem, WeaponBuild, WeaponPlatformId } from '../types/game';
import { computeWeaponStats, fitted, GUNS } from './ballistics';

/** A gun that the player has with them, and what is left in it. */
interface Arm {
  gun: Gun;
  mag: number;
  reserve: number;
  /** What it was in somebody's pack. Null for those from home. */
  item: LootItem | null;
}

/** How a gun looks to the outside: for buttons and lists. */
export interface Carried {
  build: Gun['build'];
  name: string;
  mag: number;
  reserve: number;
  held: boolean;
}

/** Seconds until a gun is away and the other one comes out, and until that one is ready. A small one is there at once. */
const CHANGE = { over: 0.22, long: 0.5 };
const DRAW = { over: 0.12, long: 0.26 };
/** Seconds for which a wish to change guns waits until the hands are free. */
const PATIENCE = 0.8;
/** The spare rounds that come with a gun somebody else has been shooting with. */
const SPARE = 0.5;

const small = (a: Arm): boolean => !!GUNS[a.gun.build.platform].small;
const rounds = (a: Arm): number => a.mag + a.reserve;

/**
 * The guns that the player has in a raid: up to three from home (one for the hands, one for the back, a small one for the
 * hip) and one that belonged to somebody else a minute ago. Those from home always stay with the player.
 */
export class Arms {
  private readonly home: Arm;
  private readonly second: Arm | null;
  private readonly side: Arm;
  private found: Arm | null = null;
  private held: Arm;
  /** Seconds since the hands began to change guns, and the one they want. */
  private clock = 0;
  private wanted: Arm | null = null;
  private wish: { to: Arm | null; left: number } = { to: null, left: 0 };
  /** What was left in those that had to go again, should they come back. */
  private left = new Map<string, { mag: number; reserve: number }>();

  constructor(
    private p: Player,
    private rack: GunRack
  ) {
    this.held = this.home = { gun: p.person.gun!, mag: p.mag, reserve: p.reserve, item: null };
    const second = gunIn(p.loadout, 'second');
    this.second = second && this.ready(second);
    this.side = this.ready(gunIn(p.loadout, 'side')!);
    this.hang();
  }

  /** A gun with everything that it comes with. */
  private ready(build: WeaponBuild): Arm {
    const st = this.p.weigh(fitted(build));
    return { gun: this.rack.assemble(build, this.p.person.light), mag: st.magCapacity, reserve: st.spare, item: null };
  }

  /** All of them, in the order in which the hands go through them. */
  private get list(): Arm[] {
    return [this.home, this.second, this.found, this.side].filter((a) => a !== null);
  }

  /** What is left in a gun. The one in the hands keeps its count with the player. */
  private count(a: Arm): number {
    return a === this.held ? this.p.mag + this.p.reserve : rounds(a);
  }

  /** The gun that comes next: the first one after this with something in it. */
  private get other(): Arm | null {
    const { list } = this;
    const i = list.indexOf(this.held);
    const rest = [...list.slice(i + 1), ...list.slice(0, Math.max(0, i))];
    return rest.find((a) => rounds(a) > 0) ?? rest[0] ?? null;
  }

  /** The gun that comes next, as it is put together. */
  public get back(): Gun['build'] | null {
    return this.other?.gun.build ?? null;
  }

  /** What it is called. */
  public get backName(): string {
    return this.other ? computeWeaponStats(this.other.gun.build).name : '';
  }

  /** Rounds that are left in all the guns that are not in the hands. */
  public get backLeft(): number {
    return this.list.reduce((a, x) => a + (x === this.held ? 0 : rounds(x)), 0);
  }

  /** Every gun that the player has. */
  public get all(): Carried[] {
    const { p } = this;
    return this.list.map((a) => {
      const held = a === this.held;
      return { build: a.gun.build, name: computeWeaponStats(a.gun.build).name, mag: held ? p.mag : a.mag, reserve: held ? p.reserve : a.reserve, held };
    });
  }

  /** No gun has room for another spare round. */
  public get full(): boolean {
    const { p } = this;
    return this.list.every((a) => (a === this.held ? p.reserve >= p.stats.spare : a.reserve >= p.weigh(a.gun.build).spare));
  }

  /** Every gun has less than a fifth of what it came with. One that never runs dry says nothing about that. */
  public get low(): boolean {
    const { p } = this;
    return this.list.every((a) => {
      const st = p.weigh(a.gun.build);
      return st.spare === Infinity || this.count(a) < (st.magCapacity + st.spare) * 0.2;
    });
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

  /** Takes another gun into the hands, or does so as soon as they are free: the next one, or number `i` of all of them. */
  public swap(i?: number): boolean {
    return this.take(i === undefined ? this.other : (this.list[i] ?? null));
  }

  private take(to: Arm | null): boolean {
    if (!to || to === this.held) return false;
    if (!this.free) {
      this.wish = { to, left: PATIENCE };
      return false;
    }
    this.begin(to);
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
    this.found = { gun: this.rack.assemble(build, p.person.light), mag: st.magCapacity, reserve: st.spare === Infinity ? Infinity : Math.round(st.spare * SPARE), ...this.left.get(item.id), item };
    if (old && old !== this.held) this.scrap(old);
    this.begin(this.found);
    return old?.item ?? null;
  }

  private begin(next: Arm): void {
    const { p } = this;
    this.wanted = next;
    this.clock = this.wish.left = 0;
    p.stopTask();
    p.cancelReload();
    p.changing = true;
    p.person.stowed = true;
    p.arena.sound.play('take', null, 0.4, 0.8);
  }

  public update(dt: number): void {
    const { p } = this;
    if (this.wish.left > 0 && (this.wish.left -= dt) > 0 && this.free) this.take(this.wish.to);
    if (!p.changing) return;
    this.clock += dt;
    const pace = small(this.wanted ?? this.held) ? DRAW : CHANGE;
    if (this.wanted && (this.clock >= pace.over || !p.alive)) this.exchange(this.wanted);
    if (this.clock >= pace.long || !p.alive) p.changing = false;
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
    if (!this.list.includes(was)) this.scrap(was);
    this.hang();
  }

  /** Puts everything away that is not in the hands. */
  private hang(): void {
    stow(this.p.person, this.list.filter((a) => a !== this.held).map((a) => a.gun));
  }

  private scrap(a: Arm): void {
    if (a.item) this.left.set(a.item.id, { mag: a.mag, reserve: a.reserve });
    a.gun.group.removeFromParent();
    (a.gun.body.material as THREE.Material).dispose();
  }

  /** So many rounds for this kind of gun, wherever the player has it. */
  public load(kind: WeaponPlatformId, n: number): void {
    const { p } = this;
    const a = [this.held, ...this.list].find((x) => x.gun.build.platform === kind);
    if (!a) return;
    const st = p.weigh(a.gun.build);
    const most = st.spare + st.magCapacity;
    if (a === this.held) p.reserve = Math.min(p.reserve + n, most);
    else a.reserve = Math.min(a.reserve + n, most);
  }

  /** Spare rounds for every gun, as a share of what it comes with. */
  public refill(share: number): void {
    const { p } = this;
    for (const a of this.list) {
      const { spare } = p.weigh(a.gun.build);
      const now = a === this.held ? p.reserve : a.reserve;
      // A gun that was filled up beyond that by something else keeps what it has.
      const next = Math.max(now, Math.min(spare, now + Math.ceil(spare * share)));
      if (a === this.held) p.reserve = next;
      else a.reserve = next;
    }
  }

  /** Back to a real gun as soon as there are rounds for one again, for those who had nothing left but the one that never runs dry. */
  public better(): void {
    if (this.p.reserve === Infinity) this.take(this.list.find((a) => a.reserve !== Infinity && rounds(a) > 0) ?? null);
  }

  public dispose(): void {
    for (const a of this.list) if (a !== this.held) this.scrap(a);
  }
}
