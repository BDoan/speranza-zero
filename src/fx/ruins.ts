import * as THREE from 'three';
import { Bricks } from './bricks';
import type { Effects } from './effects';
import type { Piece } from './furniture';
import { bubbles, quacked } from './gadgets';
import { Film } from './sheet';
import { Tile } from './sprites';
import type { Speaker } from './speaker';
import { Street } from './street';
import type { Stuff } from './stuff';
import { Traffic } from './traffic';
import { Body, Part, Wreck, Wrecks } from './wrecks';

/** How a piece ends when it has had enough. */
type How =
  /** Every part of it falls by itself. */
  | 'apart'
  /** It topples over in one piece. */
  | 'over'
  /** It hangs on the wall: askew at first, then not at all. */
  | 'nail'
  /** It hangs from the ceiling, over whoever stands below. */
  | 'ceiling'
  /** Nothing is left but shards, or boards and what was in it. */
  | 'shards'
  | 'boards'
  /** It burns, and then it blows up. */
  | 'fuse'
  /** It takes off, and nobody knows where to. */
  | 'rocket'
  /** It has an engine, and an opinion (`Traffic`). */
  | 'motor'
  /** It breaks at its foot and comes down on somebody. */
  | 'timber'
  /** All that is in it comes out as lightning, and then it falls apart. */
  | 'short'
  /** It stays. Only what is on it comes off. */
  | 'never';

interface End {
  how: How;
  /** How many rifle bullets that takes. */
  hits: number;
  /** Single parts of it that are no longer than this (metres) come off before. */
  loose?: number;
  /** How far it jumps when it is hit, in metres. */
  hops?: number;
  /** How much the air holds its parts. */
  air?: number;
}

const each = (names: string, how: How, hits: number, more: Omit<End, 'how' | 'hits'> = {}): [string, End][] => names.split(' ').map((n) => [n, { how, hits, ...more }]);

/** By the names the houses give their pieces. What is not listed stays as it is. */
const ENDS = new Map<string, End>([
  ...each('dining_chair bar_stool', 'apart', 3, { hops: 0.05 }),
  ...each('garden_chair garden_table table_cafe table_side table_stand nightstand', 'apart', 4, { hops: 0.03 }),
  ...each('suitcase suitcase_flat suitcase_mid suitcase_small table_low table_round', 'apart', 5, { hops: 0.03 }),
  ...each('trolley shelf_tall pouf mess_table', 'apart', 6, { hops: 0.02 }),
  ...each('shelf_oak shelf_wide desk map_table sideboard armchair easy_chair lounge_chair steel_table', 'apart', 9, { hops: 0.012 }),
  ...each('sofa_long sofa_short', 'apart', 12, { hops: 0.01, loose: 0.7 }),
  ...each('bed bed_bare bed_broken piano billiards', 'apart', 15, { hops: 0.006 }),
  ...each('bookcase0 bookcase1 bookcase2', 'apart', 11, { loose: 0.45 }),
  ...each('bottles', 'apart', 18, { loose: 0.35 }),
  ...each('scrap scrap_big scrap_small', 'apart', 16, { loose: 0.5 }),
  ...each('plant_broad plant_tall', 'apart', 5, { loose: 0.25, air: 2.6 }),
  ...each('planter_long planter_low toilet washbasin ammo', 'apart', 8, { loose: 0.25 }),
  ...each('coats', 'apart', 7, { loose: 1.3, air: 1.6 }),
  ...each('door_fallen', 'apart', 5),
  ...each('books', 'apart', 5, { loose: 0.4 }),
  ...each('papers0 papers1', 'apart', 5, { loose: 0.4, air: 2.6 }),
  ...each('radio candles succulent', 'apart', 3, { hops: 0.02 }),
  ...each('door', 'over', 5, { hops: 0.01 }),
  ...each('bench', 'over', 6, { hops: 0.02 }),
  ...each('parasol', 'over', 4),
  ...each('telescope school_chair', 'over', 2),
  ...each('painting0 painting1 painting2 painting_askew frame_oval frame_tall', 'nail', 2),
  ...each('chandelier chandelier_small', 'ceiling', 6, { loose: 0.3 }),
  ...each('chandelier_down', 'apart', 12, { loose: 0.3 }),
  ...each('vase_white vase_tall', 'shards', 1),
  ...each('crate', 'boards', 3, { hops: 0.03 }),
  ...each('jerrycan', 'fuse', 3, { hops: 0.03 }),
  ...each('key_rack range', 'never', 0, { loose: 0.35 }),
  // The machine hall.
  ...each('barrel', 'fuse', 3),
  ...each('barrel_blue', 'rocket', 3),
  ...each('extinguisher', 'rocket', 2),
  ...each('goods0 goods1 goods2', 'apart', 14, { loose: 0.5 }),
  ...each('plates', 'apart', 3, { loose: 0.3 }),
  ...each('hat', 'apart', 1),
  ...each('workbench', 'apart', 10, { loose: 0.3, hops: 0.012 }),
  ...each('bunk', 'apart', 12, { hops: 0.01 }),
  ...each('drum drum_flat', 'apart', 14, { hops: 0.008 }),
  ...each('control_desk hat_rack server_rack', 'never', 0, { loose: 0.36 }),
  // Outdoors.
  ...each('crate_big', 'boards', 6, { hops: 0.02 }),
  ...each('solar', 'short', 8, { loose: 1.3 }),
  ...each('lamp_post', 'timber', 5),
  ...each('car', 'motor', 14),
  ...each('truck', 'motor', 20),
  ...each('bus', 'motor', 28),
  // The department store.
  ...each('bed_low', 'apart', 11, { hops: 0.01 }),
  ...each('rail0 rail1 rail2', 'apart', 6, { loose: 0.9, air: 1.4, hops: 0.02 }),
  ...each('carousel0 carousel1', 'apart', 8, { loose: 0.9, air: 1.4 }),
  ...each('folded0 folded1', 'apart', 7, { loose: 0.5, air: 1 }),
  ...each('mannequin_a mannequin_b mannequin_c waiting0 waiting1', 'apart', 3, { loose: 0.4, hops: 0.03 }),
  ...each('shoe_rack0 shoe_rack1 shoe_rack2 toy_rack0 toy_rack1 toy_rack2', 'apart', 16, { loose: 0.45 }),
  ...each('scents0 scents1', 'apart', 9, { loose: 0.3 }),
  ...each('crockery0 crockery1', 'apart', 16, { loose: 0.4 }),
  ...each('tower', 'apart', 2),
  ...each('telly0 telly1 telly2', 'apart', 3, { hops: 0.03 }),
  ...each('tellies', 'apart', 14),
  ...each('mirror', 'apart', 3, { loose: 0.8 }),
  ...each('till shredder desk_lamp', 'apart', 3, { hops: 0.03 }),
  ...each('checkout trolley_cart cubes rocking_cow parcels0 parcels1', 'apart', 7, { hops: 0.02, loose: 0.4 }),
  ...each('duck', 'apart', 12, { hops: 0.08 }),
  ...each('big_robot', 'apart', 14, { loose: 0.5, hops: 0.02 }),
  // The cinema.
  ...each('seats3 seats3_down seats4 seats4_left seats4_right', 'apart', 12, { loose: 0.5 }),
  ...each('poster_tin poster_magnet poster_rust poster_toast poster_plug poster_screws', 'nail', 2),
  ...each('showcase0 showcase1 showcase2 popcorn', 'apart', 12, { loose: 0.35 }),
  ...each('tubs0 tubs1 tubs2 bucket cans cans_low cans_tall ashtray weights', 'apart', 3, { loose: 0.4 }),
  ...each('costumes', 'apart', 7, { loose: 1.3, air: 1.6 }),
  // The town.
  ...each('tub', 'apart', 6, { loose: 0.3, air: 1.6 }),
  ...each('bicycle bin', 'apart', 4, { hops: 0.04 }),
  ...each('feast_a feast_b feast_c', 'apart', 8, { loose: 0.35, hops: 0.02 }),
  ...each('cheese_pallet bread_rack', 'apart', 9, { loose: 0.5 }),
  ...each('stall_cheese stall_bread stall_fruit stall_junk stall_empty stall_cheese_torn stall_bread_torn stall_fruit_torn', 'apart', 12, { loose: 0.4 }),
  ...each('lamp_post_dead', 'timber', 5)
]);

/** What burns in a lamp or a chandelier goes out with a crash of its own, the rest sounds like what it is made of. */
type Stuffing = 'wood' | 'metal' | 'soft' | 'glass' | 'paper';
const SOUNDS_LIKE: Partial<Record<string, Stuffing>> = {
  soft: 'soft', clothes: 'soft', canvas: 'wood', leaves: 'paper', letters: 'paper', books: 'paper', keys: 'metal', iron: 'metal', brass: 'metal', ammo: 'metal', fuel: 'metal', radio: 'metal',
  crystal: 'glass', bottles: 'glass', china: 'glass', toilet: 'glass', basin: 'glass', mirror: 'glass', bulb: 'glass', pans: 'metal', tins: 'metal', wire: 'metal', powder: 'metal', foam: 'metal', sun: 'glass', telly: 'glass', ducks: 'soft', corn: 'paper', cash: 'metal'
};

/** What the ruins need from the furniture they are made of. */
export interface Host {
  pieces: readonly Piece[];
  stuff: Stuff;
  /** All that a piece is full of flies out at once. */
  burst(p: Piece, at: THREE.Vector3, out: THREE.Vector3, hard: number): void;
  /** Gives back what ends the sound early, if it is heard at all. */
  say(id: string, at: THREE.Vector3, volume: number, rate?: number, rest?: number): (() => void) | null;
  /** The solid boxes of the place, and a way to take one out or put it back. The same for its posts and barrels. */
  boxes: readonly number[][];
  solid(box: number, on: boolean): void;
  posts: readonly number[][];
  post(i: number, on: boolean): void;
  /** This one is broken for good. */
  broke(p: Piece): void;
  /** Hurts everybody near a place. `bare`: without fire and thunder of its own. `note`: what the player reads when that was somebody's end. */
  hurt(at: THREE.Vector3, radius: number, damage: number, mine: boolean, bare: boolean, note: string): void;
  /** Light of the sky and of lamps. */
  light(at: THREE.Vector3, amb: THREE.Color, glow: THREE.Color): void;
  /** Everybody within so many metres comes and looks what is so loud there. */
  lure(at: THREE.Vector3, reach: number, mine: boolean): void;
  /** Is there somebody here who would mind being run over? */
  near(at: THREE.Vector3, radius: number): boolean;
  /** A thing says something: its recording, and the words. Gives back what interrupts it, if it is heard at all. */
  speak(who: Speaker, id: string, text: string): (() => void) | null;
}

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const a0 = new THREE.Vector3();
const a1 = new THREE.Vector3();
const a2 = new THREE.Vector3();
const q0 = new THREE.Quaternion();

/** Furniture that has had enough: it falls apart, topples, comes off its nail or down from the ceiling. */
export class Ruins {
  private wrecks: Wrecks;
  /** Solid boxes that are no longer there. */
  private open = new Set<number>();
  private felled = new Set<number>();
  /** Whoever hit something last: who is to blame for what comes down. */
  private mine = false;
  private bricks: Bricks;
  private traffic: Traffic;
  private street: Street;

  constructor(private fx: Effects, private host: Host) {
    this.wrecks = new Wrecks({ sight: (p, d, max) => fx.sight(p, d, max) });
    this.bricks = new Bricks(fx.group, (at, amb, glow) => host.light(at, amb, glow));
    this.traffic = new Traffic(fx, host, this.wrecks);
    this.street = new Street(fx, host, this.wrecks);
  }

  public update(dt: number): void {
    this.traffic.update(dt, (p) => p.worn / ENDS.get(p.kind)!.hits);
    this.wrecks.update(dt);
  }

  /** Everything is whole again. */
  public clear(): void {
    this.wrecks.clear();
    this.traffic.clear();
    this.bricks.clear();
    for (const i of this.open) this.host.solid(i, true);
    for (const i of this.felled) this.host.post(i, true);
    this.open.clear();
    this.felled.clear();
    for (const p of this.host.pieces) {
      p.worn = 0;
      p.over = false;
    }
  }

  // ---------------------------------------------------------------- blow by blow

  /** A bullet went through or into a piece: from where to where. `worth`: how many rifle bullets it counts for. */
  public hit(p: Piece, from: THREE.Vector3, at: THREE.Vector3, way: THREE.Vector3, worth: number, mine: boolean): void {
    const end = ENDS.get(p.kind);
    if (!end || p.over || p.fixed) return;
    this.mine = mine;
    p.worn += worth;
    if (end.how === 'motor') {
      this.traffic.hit(p, p.worn / end.hits, from, way, mine);
      return;
    }
    if (end.hits && p.worn >= end.hits) {
      this.end(p, end, at, way, 1);
      return;
    }
    if (end.how === 'nail') this.askew(p);
    else if (end.loose) this.pluck(p, end.loose, from, way, Math.max(1, Math.round(worth + rnd(-0.3, 0.6))));
    if (end.hops && p.worn > 0.4) this.jolt(p, way, end.hops * Math.min(1.6, 0.6 + 0.4 * worth));
  }

  /** Something has gone off nearby. `near` 1 = right at it, 0 = at the edge; `size` 1 is a blast of five metres. */
  public blast(p: Piece, from: THREE.Vector3, near: number, size: number): void {
    const end = ENDS.get(p.kind);
    if (!end || p.over || p.fixed) return;
    const way = a0.subVectors(p.mid, from);
    if (way.lengthSq() < 1e-3) way.set(rnd(-1, 1), 1, rnd(-1, 1));
    way.normalize().setY(Math.max(0.15, way.y)).normalize();
    p.worn += 1 + 17 * near * Math.min(1.4, size + 0.2);
    const hard = 1 + 1.7 * near * Math.sqrt(size);
    if (end.how === 'motor') this.traffic.blast(p, p.worn / end.hits, from, near, this.mine);
    else if (end.hits && p.worn >= end.hits) this.end(p, end, from.clone(), way.clone(), hard);
    else if (end.how === 'nail') this.askew(p);
    else {
      if (end.loose) this.pluck(p, end.loose, null, way.clone(), Math.ceil(9 * near));
      if (end.hops) this.jolt(p, way, end.hops * 2 * hard);
    }
  }

  /** What lies about near a blow hops. */
  public stir(at: THREE.Vector3, radius: number, power: number, most: number): void {
    this.wrecks.stir(at, radius, power, most);
  }

  /** Was there something here that has come down? Then a bullet leaves no hole in the air. */
  public away(at: THREE.Vector3): boolean {
    return this.host.pieces.some((p) => p.over && p.kind !== 'door' && at.distanceToSquared(p.mid) < p.reach * p.reach && within(p, at, 0.06));
  }

  private take(p: Piece): Wreck | null {
    return this.wrecks.take(p.house, p.row);
  }

  // ---------------------------------------------------------------- before the end

  /** The whole piece jumps a little where it stands, and rocks back. */
  private jolt(p: Piece, way: THREE.Vector3, far: number): void {
    const b = this.take(p)?.rest;
    if (!b?.parts.length) return;
    const to = a1.set(way.x, 0, way.z);
    if (to.lengthSq() < 0.01) to.set(rnd(-1, 1), 0, rnd(-1, 1));
    to.normalize();
    const push = to.clone().multiplyScalar(far);
    const tilt = new THREE.Vector3().crossVectors(UP, to);
    const lean = Math.min(0.14, (far * 1.4) / Math.max(0.3, b.half.y));
    const foot = b.home.y - b.half.y;
    this.wrecks.plan(b, () => {
      const t = b.age / 0.34;
      const k = t < 1 ? Math.sin(t * 9.4) * (1 - t) ** 2 : 0;
      b.q.setFromAxisAngle(tilt, lean * Math.abs(k));
      // It rocks on its feet.
      b.p.copy(a2.set(0, b.home.y - foot, 0).applyQuaternion(b.q)).add(a2.set(b.home.x, foot, b.home.z)).addScaledVector(push, Math.abs(k));
      return t < 1;
    }, true, true);
  }

  /** Parts that are near the way of a bullet come off, the nearest first. Without a bullet: any. */
  private pluck(p: Piece, long: number, from: THREE.Vector3 | null, way: THREE.Vector3, n: number): void {
    const w = this.take(p);
    if (!w) return;
    const near: { part: Part; at: THREE.Vector3; d: number }[] = [];
    for (const part of w.rest.parts) {
      if (2 * Math.max(part.half.x, part.half.y, part.half.z) * p.size > long) continue;
      const at = part.mid.clone().multiplyScalar(p.size).applyQuaternion(p.turn).add(p.at);
      let d = Math.random();
      if (from) {
        const t = a1.subVectors(at, from).dot(way);
        d = a1.addScaledVector(way, -t).length() - 0.5 * part.half.length();
        if (d > 0.16) continue;
      }
      near.push({ part, at, d });
    }
    near.sort((a, b) => a.d - b.d);
    for (const { part, at } of near.slice(0, n)) {
      const b = this.wrecks.loosen(w.rest, [part]);
      if (this.brittle(p, b, at)) continue;
      b.v.copy(way).multiplyScalar(rnd(0.2, 1)).add(a1.set(rnd(-0.5, 0.5), rnd(0.4, 1.6), rnd(-0.5, 0.5)));
      // Off the shelf and into the room, not through the wall behind it.
      const out = a1.set(0, 0, 1).applyQuaternion(p.turn);
      const back = b.v.dot(out);
      if (p.min.z > -0.05 && back < 0.5) b.v.addScaledVector(out, 0.5 - back + rnd(0, 0.9));
      b.w.set(rnd(-5, 5), rnd(-5, 5), rnd(-5, 5));
      this.drop(p, b);
    }
  }

  /** A bottle does not come off: it bursts. So does a pane of glass. */
  private brittle(p: Piece, b: Body, at: THREE.Vector3): boolean {
    const pane = p.kind === 'solar' && Math.min(b.half.x, b.half.y, b.half.z) < 0.03;
    if (!pane && (p.kind !== 'bottles' || b.half.y < 0.08)) return false;
    this.wrecks.vanish(b);
    this.fx.sparks(at, UP, 3, 1, 4, 1, '#eafff4', 6, 0.016, 0.3);
    if (pane) this.host.burst(p, at, UP.clone(), 1.3);
    return true;
  }

  /** It falls, and one hears where it lands. */
  private drop(p: Piece, b: Body): void {
    b.air = ENDS.get(p.kind)?.air ?? 0;
    b.onHit = (_, fast) => this.landed(p, b, fast);
    this.wrecks.release(b);
  }

  private landed(p: Piece, b: Body, fast: number): void {
    const like = SOUNDS_LIKE[p.parts[0].is] ?? 'wood';
    if (p.kind === 'bottles' && b.half.y > 0.08 && b.half.x < 0.1) {
      this.host.burst(p, b.p.clone(), UP.clone(), 0.5);
      this.wrecks.vanish(b);
      return;
    }
    if (like === 'paper' || b.hops > 3) return;
    const big = Math.min(1, b.half.length() * 1.4);
    const loud = Math.min(1, fast / 4) * (0.35 + 0.65 * big);
    if (loud > 0.12) this.host.say(`land-${like}`, b.p, loud, rnd(0.9, 1.15) * (1.25 - 0.4 * big), 0.06);
    if (b.hops === 1 && big > 0.3 && fast > 2) this.fx.dust(a0.copy(b.p).setY(b.floor + 0.02), 0.35 * big, 1, '#a99a83');
  }

  // ---------------------------------------------------------------- the end

  private end(p: Piece, end: End, at: THREE.Vector3, way: THREE.Vector3, hard: number): void {
    const w = this.take(p);
    if (!w) return;
    p.over = true;
    if (end.how === 'timber') {
      this.fx.wipe(p.mid, p.reach);
      this.unblock(p);
      this.street.fell(p, w, way.clone(), this.mine);
      return;
    }
    this.host.broke(p);
    const { mid } = p;
    const top = p.at.y + p.max.y * p.size;
    // What it was full of, all at once.
    if (end.how !== 'nail') this.host.burst(p, hard > 1 ? mid.clone() : at, a0.copy(way).negate().setY(0.7).normalize().clone(), 1.5 + 0.5 * hard);
    if (end.how === 'fuse') {
      this.fuse(p, w);
      return;
    }
    this.fx.wipe(mid, p.reach);
    if (end.how === 'short') this.street.short(p, this.mine);
    if (end.how === 'over' && this.topple(p, w, way)) return;
    this.unblock(p);
    if (end.how === 'rocket') {
      this.takeOff(p, w, way);
      return;
    }
    if (end.how === 'nail') this.slide(p, w);
    else if (end.how === 'ceiling') this.comeDown(p, w);
    else if (end.how === 'shards' || end.how === 'boards') this.shatter(p, w, way, hard, end.how === 'boards');
    else this.collapse(p, w, at, way, hard);
    this.orphans(p, top, way, hard);
  }

  /** Nobody bumps into it or hides behind it any more. */
  private unblock(p: Piece): void {
    this.host.boxes.forEach((b, i) => {
      if (this.open.has(i) || !b) return;
      const [x, y, z, hx, hy, hz] = b;
      if (a1.set(x, y, z).distanceToSquared(p.mid) > p.reach * p.reach || !within(p, a1, 0.05)) return;
      const bulk = hx * hy * hz;
      if (bulk > 1.4 * volume(p)) return;
      // A table under a parasol belongs to the table.
      const owner = this.host.pieces.some((o) => o !== p && !o.over && volume(o) < volume(p) && volume(o) > 0.6 * bulk && a1.set(x, y, z).distanceToSquared(o.mid) < o.reach * o.reach && within(o, a1, 0.05));
      if (owner) return;
      this.open.add(i);
      this.host.solid(i, false);
    });
    this.host.posts.forEach(([x, y, z, r, high], i) => {
      if (this.felled.has(i) || !within(p, a1.set(x, y + high / 2, z), 0.05) || (r * r * high) / 2 > 1.4 * volume(p)) return;
      this.felled.add(i);
      this.host.post(i, false);
    });
  }

  /** Every part of it falls by itself. */
  private collapse(p: Piece, w: Wreck, at: THREE.Vector3, way: THREE.Vector3, hard: number): void {
    const like = SOUNDS_LIKE[p.parts[0].is] ?? 'wood';
    const big = Math.min(1, p.reach / 1.3);
    if (like === 'wood' || like === 'metal') this.host.say(`break-${like}`, p.mid, 0.6 + 0.4 * big, 1.25 - 0.4 * big, 0.1);
    else if (like === 'soft') this.host.say('break-wood', p.mid, 0.6, 0.85, 0.1);
    this.splinters(p, way, hard, like);
    for (const b of this.wrecks.split(w.rest)) {
      this.kick(p, b, at, way, hard);
      this.drop(p, b);
    }
    if (p.kind === 'toilet' || p.kind === 'washbasin') this.fountain(p);
  }

  /** Sends a part on its way: along with the blow, and away from the middle of the piece. */
  private kick(p: Piece, b: Body, at: THREE.Vector3, way: THREE.Vector3, hard: number): void {
    const near = Math.exp(-((b.p.distanceTo(at) / 0.45) ** 2));
    const light = THREE.MathUtils.clamp(0.4 / b.half.length(), 0.4, 1.2);
    const out = a1.subVectors(b.p, p.mid).setY(0);
    const far = out.length();
    if (far > 0.03) out.divideScalar(far);
    else out.set(rnd(-1, 1), 0, rnd(-1, 1)).normalize();
    b.v.addScaledVector(way, (hard > 1 ? 1.5 * hard : 0.4 + 1.6 * near) * light * rnd(0.6, 1.3));
    b.v.addScaledVector(out, (0.35 + 0.35 * hard) * rnd(0.4, 1.5));
    b.v.y += rnd(0, 0.7) * hard * light + (hard > 1 ? rnd(0.4, 1.3) * hard * light : 0.9 * near);
    // Legs give way outwards.
    b.w.crossVectors(UP, out).multiplyScalar(rnd(0.8, 3)).add(a2.set(rnd(-1, 1), rnd(-1.4, 1.4), rnd(-1, 1)).multiplyScalar(1 + 2.2 * (hard - 1) + 2 * near));
  }

  private splinters(p: Piece, way: THREE.Vector3, hard: number, like: Stuffing): void {
    const n = this.fx.share(p.mid);
    const at = a0.copy(p.mid);
    if (like === 'metal') this.fx.sparks(at, UP, Math.ceil(16 * n), 2, 9, 1.2, '#ffc27a', 9, 0.02, 0.6);
    else {
      for (let i = 0; i < 9 * n; i++) {
        at.set(rnd(p.min.x, p.max.x), rnd(p.min.y, p.max.y), rnd(p.min.z, p.max.z)).multiplyScalar(p.size).applyQuaternion(p.turn).add(p.at);
        this.fx.chip(at, a2.copy(way).multiplyScalar(rnd(0, 2.4) * hard).add(a1.set(rnd(-1.8, 1.8), rnd(0.8, 3.4), rnd(-1.8, 1.8))), 0.014, 0.016, rnd(0.07, 0.2), pick(['#c39a68', '#8a5c38', '#5b3a26']), rnd(1.6, 2.6));
      }
    }
    this.fx.dust(a0.copy(p.mid).setY(p.at.y + p.min.y * p.size + 0.05), 0.5 + 0.5 * p.reach, 3, '#a99a83');
  }

  /** Whatever stood on it or hung over its edge comes down as well. */
  private orphans(p: Piece, top: number, way: THREE.Vector3, hard: number): void {
    this.wrecks.rouse((q) => q.y > p.at.y + 0.2 && q.y < top + 0.4 && within(p, a1.copy(q).setY(p.mid.y), 0.1));
    for (const o of this.host.pieces) {
      const foot = o.at.y + o.min.y * o.size;
      if (o === p || o.over || o.fixed || foot < p.at.y + 0.2 || foot > top + 0.14) continue;
      if (o.at.distanceToSquared(p.mid) > (p.reach + 0.2) ** 2 || !within(p, a1.copy(o.at).setY(p.mid.y), 0.06)) continue;
      const w = this.take(o);
      if (!w) continue;
      o.over = true;
      this.host.broke(o);
      this.unblock(o);
      const end = ENDS.get(o.kind);
      const b = w.rest;
      b.v.copy(way).multiplyScalar(rnd(0.2, 0.7) * hard).add(a1.set(rnd(-0.4, 0.4), rnd(0, 0.8) * hard, rnd(-0.4, 0.4)));
      b.w.set(rnd(-2, 2), rnd(-1, 1), rnd(-2, 2));
      if (end?.how === 'apart' && b.parts.length > 9) {
        // A row of books is no row any more.
        for (const one of this.wrecks.split(b)) {
          one.w.add(a1.set(rnd(-3, 3), rnd(-3, 3), rnd(-3, 3)));
          one.v.add(a1.set(rnd(-0.5, 0.5), rnd(0, 0.6), rnd(-0.5, 0.5)));
          this.drop(o, one);
        }
        continue;
      }
      b.onHit = (_, fast) => {
        if (fast > 1.4 && end?.how === 'shards') {
          this.host.burst(o, b.p.clone(), UP.clone(), 2);
          this.wrecks.vanish(b);
        } else if (fast > 1.4 && end?.how === 'apart') {
          this.host.burst(o, b.p.clone(), UP.clone(), 1.2);
          for (const one of this.wrecks.split(b)) {
            one.v.multiplyScalar(-0.2).add(a1.set(rnd(-1, 1), rnd(0.4, 1.6), rnd(-1, 1)));
            this.drop(o, one);
          }
        } else this.landed(o, b, fast);
      };
      this.wrecks.release(b);
    }
  }

  /** It topples the way it was pushed, if there is room. */
  private topple(p: Piece, w: Wreck, way: THREE.Vector3): boolean {
    const b = w.rest;
    const tall = 2 * b.half.y;
    const to = new THREE.Vector3(way.x, 0, way.z);
    // A door falls out of its frame, not along it.
    if (p.kind === 'door') {
      const out = a1.set(0, 0, 1).applyQuaternion(p.turn);
      to.copy(out).multiplyScalar(way.dot(out) < 0 ? -1 : 1);
    }
    if (to.lengthSq() < 1e-3) to.set(rnd(-1, 1), 0, rnd(-1, 1));
    to.normalize();
    const free = (d: THREE.Vector3): number => this.fx.sight(a2.copy(b.home).setY(b.home.y - 0.4 * b.half.y), d, 1.1 * tall);
    let room = free(to);
    if (room < 0.85 * tall) {
      const other = free(to.negate());
      if (other > room) room = other;
      else to.negate();
    }
    if (room < 0.4 * tall) return false;
    this.host.say('door-creaks', p.mid, 0.8, rnd(0.9, 1.1), 0.2);
    if (p.kind === 'door') {
      // Somebody has bricked up the doorway, so there is still something to run into.
      this.bricks.show(p.at, p.turn, p.size);
      this.fell(p, b, to, room > 0.98 * tall ? Math.PI / 2 : Math.asin(room / tall), room <= 0.98 * tall);
      return true;
    }
    this.unblock(p);
    if (p.kind === 'parasol') {
      // Down to the rim of its roof.
      this.fell(p, b, to, 1, false);
      return true;
    }
    b.onHit = (_, fast) => {
      if (fast < 2.2) return;
      b.onHit = (_b, f) => this.landed(p, b, f);
      this.thump(b.p, to, tall / 2, b.floor);
    };
    this.wrecks.push(b, to, 1.9);
    this.wrecks.release(b);
    return true;
  }

  /** It falls over its lower edge like the board it is, so far and no farther. `breaks`: there is a wall in the way, and it goes to pieces. */
  private fell(p: Piece, b: Body, to: THREE.Vector3, most: number, breaks: boolean): void {
    const tall = 2 * b.half.y;
    const axis = new THREE.Vector3().crossVectors(UP, to);
    const foot = b.home.clone().setY(b.home.y - b.half.y).addScaledVector(to, 0.034);
    const arm = b.home.clone().sub(foot);
    let lean = 0;
    let fast = 0.35;
    this.wrecks.plan(b, (_, dt) => {
      fast += ((1.5 * 11) / tall) * Math.sin(lean + 0.05) * dt;
      lean += fast * dt;
      const there = lean >= most;
      if (there) {
        lean = most;
        if (fast > 1) this.thump(a0.copy(foot).addScaledVector(to, (tall / 2) * Math.sin(most)), to, tall / 2, foot.y);
        fast *= -0.2;
      }
      b.q.setFromAxisAngle(axis, lean);
      b.p.copy(arm).applyQuaternion(b.q).add(foot);
      if (!there) return true;
      if (!breaks) return fast < -0.12;
      for (const one of this.wrecks.split(b)) {
        one.v.multiplyScalar(0.3).add(a1.set(rnd(-0.7, 0.7), rnd(-0.2, 0.8), rnd(-0.7, 0.7)));
        one.w.multiplyScalar(0.3).add(a1.set(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2)));
        this.drop(p, one);
      }
      this.splinters(p, to, 1, 'wood');
      return true;
    });
  }

  /** Something long and heavy has hit the floor: dust on both sides of it. `at`: its middle, `half`: how far it reaches from there. */
  private thump(at: THREE.Vector3, to: THREE.Vector3, half: number, floor: number): void {
    const { x, y, z } = at;
    this.host.say('door-falls', at, 0.6 + 0.4 * Math.min(1, half), 1.2 - 0.25 * half, 0.1);
    const n = Math.ceil(5 * half);
    for (let i = 0; i < n; i++) this.fx.dust(a2.set(x, floor + 0.04, z).addScaledVector(to, half * ((2 * i + 1) / n - 1)), 0.7, 2, '#a99a83');
    this.fx.shake += 0.25 * Math.max(0, 1 - this.fx.eye.distanceTo(a2.set(x, y, z)) / 9);
  }

  // ---------------------------------------------------------------- on the wall

  /** One nail gives way, and the picture swings on the other. */
  private askew(p: Piece): void {
    const b = this.take(p)?.rest;
    if (!b || b.age > 0) return;
    const side = Math.random() < 0.5 ? 1 : -1;
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(p.turn);
    const nail = new THREE.Vector3(side * 0.34 * (p.max.x - p.min.x), p.max.y - 0.03, 0).multiplyScalar(p.size).applyQuaternion(p.turn).add(p.at);
    const arm = b.home.clone().sub(nail);
    const lean = 0.75 * side * Math.atan2(Math.hypot(arm.x, arm.z), -arm.y);
    this.host.say('nail', nail, 0.7, rnd(0.9, 1.1), 0.1);
    this.wrecks.plan(b, () => {
      const a = lean * (1 - Math.exp(-1.7 * b.age) * Math.cos(6.4 * b.age));
      b.q.setFromAxisAngle(n, a);
      b.p.copy(arm).applyQuaternion(b.q).add(nail).addScaledVector(n, 0.012);
      return b.age < 3;
    }, true, true);
  }

  /** The other nail gives way too: down the wall, and there it leans, or falls on its face. */
  private slide(p: Piece, w: Wreck): void {
    const b = w.rest;
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(p.turn);
    const along = new THREE.Vector3(1, 0, 0).applyQuaternion(p.turn);
    const tall = 2 * b.half.y;
    const from = a0.copy(b.home).addScaledVector(n, 0.1);
    const floor = from.y - this.fx.sight(from, DOWN, 12);
    // How it hangs now: turned so far round the wall's own direction.
    const now = 2 * Math.atan2(a1.set(b.q.x, b.q.y, b.q.z).dot(n), b.q.w);
    const off = a1.subVectors(b.p, b.home).dot(along);
    const lean = Math.asin(Math.min(0.5, 0.17 / tall));
    const faints = Math.random() < 0.35;
    let y = b.p.y;
    let v = 0;
    let down = 0;
    let slid = 0;
    let turn = now;
    this.host.say('nail', b.p, 0.7, rnd(0.8, 0.95), 0.1);
    this.wrecks.plan(b, (_, dt) => {
      v -= 11 * dt;
      y += v * dt;
      turn *= Math.exp(-7 * dt);
      const foot = y - b.half.y * Math.abs(Math.cos(turn)) - b.half.x * Math.abs(Math.sin(turn));
      if (foot < floor && v < 0) {
        y += floor - foot;
        if (!down) {
          this.host.say('picture-falls', b.p, 0.9, rnd(0.92, 1.08), 0.1);
          this.host.burst(p, b.p.clone(), n.clone(), 0.7);
          this.fx.dust(a2.copy(b.p).setY(floor + 0.03), 0.4, 2, '#c9bda6');
        }
        down++;
        v = down < 3 ? -0.28 * v : 0;
      }
      // Its foot slides away from the wall, its head stays there.
      if (down) slid = Math.min(1, slid + dt * 4);
      const t = lean * slid * slid * (3 - 2 * slid);
      b.q.setFromAxisAngle(along, -t).multiply(q0.setFromAxisAngle(n, turn));
      b.p.copy(b.home).addScaledVector(along, off).addScaledVector(n, 0.015 + 0.5 * tall * Math.sin(t)).setY(y - 0.5 * tall * (1 - Math.cos(t)));
      if (slid < 1 || v < 0) return true;
      if (faints) {
        b.rests = false;
        b.w.copy(along).multiplyScalar(1.9);
        b.v.copy(n).multiplyScalar(0.4);
        b.age = b.hops = 0;
        b.floor = floor;
        b.onHit = (_b, fast) => {
          if (fast < 1.5) return;
          this.host.say('picture-falls', b.p, 0.7, rnd(0.75, 0.9), 0.1);
          this.fx.dust(a2.copy(b.p).setY(floor + 0.03), 0.6, 3, '#c9bda6');
        };
      }
      return false;
    });
  }

  // ---------------------------------------------------------------- from the ceiling

  /** It groans, it drops a hand's breadth, and then it comes down all at once. */
  private comeDown(p: Piece, w: Wreck): void {
    const b = w.rest;
    const { mine } = this;
    const hook = p.at.clone();
    const arm = b.home.clone().sub(hook);
    const swing = new THREE.Vector3(rnd(-1, 1), 0, rnd(-1, 1)).normalize();
    this.host.say('chain-snaps', hook, 1, 1, 0.1);
    this.fx.sparks(hook, DOWN, Math.ceil(26 * this.fx.share(hook)), 2, 8, 0.9, '#ffd890', 10, 0.022, 0.7);
    this.fx.dust(a0.copy(hook).setY(hook.y - 0.2), 0.8, 3, '#cfc6b4');
    this.wrecks.plan(b, () => {
      const t = b.age;
      const sag = 0.16 * (1 - Math.exp(-9 * t)) + 0.02 * Math.sin(38 * t) * Math.exp(-5 * t);
      b.q.setFromAxisAngle(swing, 0.13 * Math.sin(7.5 * t));
      b.p.copy(arm).applyQuaternion(b.q).add(hook);
      b.p.y -= sag;
      return t < 0.42;
    }, false);
    b.onHit = (_, fast) => this.crash(p, b, fast, mine);
  }

  /** And there it is. */
  private crash(p: Piece, b: Body, fast: number, mine: boolean): void {
    const at = b.p.clone().setY(b.floor + 0.15);
    this.host.say('chandelier-falls', at, 1, 1, 0.2);
    this.fx.slam(at, 2.2, 0.35);
    this.fx.blink(a0.copy(at).setY(at.y + 0.8), '#ffe6b8', 16, 0.4);
    this.fx.sparks(at, UP, Math.ceil(50 * this.fx.share(at)), 3, 12, 1.1, '#ffd890', 11, 0.026, 1);
    this.fx.shake += 0.7 * Math.max(0, 1 - this.fx.eye.distanceTo(at) / 14);
    for (let i = 0; i < 46 * this.fx.share(at); i++) {
      a2.set(at.x + rnd(-0.7, 0.7), b.p.y + rnd(-0.8, 0.6), at.z + rnd(-0.7, 0.7));
      this.host.stuff.toss('shard', a2, a1.set(rnd(-4.5, 4.5), rnd(0.5, 5), rnd(-4.5, 4.5)), { color: pick(['#f4fbff', '#dff1ff', '#fff4dc']), size: rnd(1.2, 2.4), life: 12 });
      this.fx.put(a2, a1.multiplyScalar(0.7), { life: rnd(0.4, 1.1), wait: rnd(0, 0.15), size: rnd(0.08, 0.2), color: pick(['#ffffff', '#bfe9ff', '#ffe6b0']), bright: 5, light: 1, tile: Tile.Star, spin: rnd(-8, 8), gravity: 7, drag: 0.6 });
    }
    const middle = b.p.clone();
    for (const one of this.wrecks.split(b)) {
      const out = a1.subVectors(one.p, middle).setY(0);
      const far = out.length();
      if (far > 0.02) out.divideScalar(far);
      else out.set(rnd(-1, 1), 0, rnd(-1, 1)).normalize();
      const low = 1 - THREE.MathUtils.clamp((one.p.y - middle.y) / 1.2 + 0.5, 0, 1);
      one.v.set(0, -0.12 * fast, 0).addScaledVector(out, rnd(0.6, 2.6) * (0.4 + low)).add(a2.set(rnd(-0.5, 0.5), rnd(0.2, 2.4) * (0.3 + low), rnd(-0.5, 0.5)));
      one.w.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(rnd(2, 9));
      this.drop(p, one);
    }
    this.host.hurt(at.setY(b.floor + 0.6), 2.7, mine ? 170 : 70, mine, true, 'Lights out');
    // Some of its candles go on burning where they lie.
    for (let i = 0; i < 5; i++) {
      const spot = at.clone().add(a1.set(rnd(-0.9, 0.9), 0, rnd(-0.9, 0.9))).setY(b.floor + 0.05);
      for (let t = 0.3; t < 7; t += 0.12) this.fx.soon(t + rnd(0, 0.05), () => this.fx.flame(a2.copy(spot), a1.set(0, 0.5, 0), 0.05 * (1.2 - t / 9)));
    }
  }

  // ---------------------------------------------------------------- nothing is left

  private shatter(p: Piece, w: Wreck, way: THREE.Vector3, hard: number, boards: boolean): void {
    this.wrecks.vanish(w.rest);
    const { stuff } = this.host;
    const n = this.fx.share(p.mid);
    if (!boards) return;
    this.host.say('break-wood', p.mid, 0.9, rnd(1.05, 1.2), 0.1);
    this.splinters(p, way, hard, 'wood');
    for (let i = 0; i < 9 * n; i++) {
      a2.set(rnd(p.min.x, p.max.x), rnd(p.min.y, p.max.y), rnd(p.min.z, p.max.z)).multiplyScalar(p.size).applyQuaternion(p.turn).add(p.at);
      stuff.toss('box', a2, a1.copy(way).multiplyScalar(rnd(0.5, 2.6) * hard).add(a0.set(rnd(-1.6, 1.6), rnd(1, 3.4), rnd(-1.6, 1.6))), { color: pick(['#b98f5c', '#a57b4a', '#8e6a42']), size: a0.set(rnd(0.05, 0.1), 0.016, rnd(0.2, 0.42)), life: 14 });
    }
    // What does one keep in a crate?
    const [what, many, color] = pick([['duck', 3, '#ffffff'], ['sock', 9, '#d8323c'], ['roll', 4, '#ffffff'], ['ball', 11, '#d3222a'], ['shorts', 4, '#ffd9de'], ['book', 6, '#7c2b2b']] as const);
    for (let i = 0; i < many; i++) stuff.toss(what, p.mid, a1.set(rnd(-1.6, 1.6), rnd(2.4, 4.8), rnd(-1.6, 1.6)).addScaledVector(way, 0.8), { color, size: rnd(1.1, 1.35), life: 14 });
  }

  /** The pipe is open, and nobody has the number of a plumber. */
  private fountain(p: Piece): void {
    const at = new THREE.Vector3(0, 0.25, 0.12).multiplyScalar(p.size).applyQuaternion(p.turn).add(p.at);
    const water = new THREE.Color('#cfe4ee').multiplyScalar(0.8);
    const floor = p.at.y + 0.02;
    for (let t = 0; t < 11; t += 0.05) {
      this.fx.soon(t, () => {
        const strong = Math.min(1, (11 - t) / 3) * (0.85 + 0.15 * Math.sin(t * 5));
        for (let i = 0; i < 2 * this.fx.share(at); i++) this.fx.put(at, a1.set(rnd(-0.5, 0.5), rnd(4.6, 5.8) * strong, rnd(-0.5, 0.5)), { life: rnd(0.7, 1.1), size: rnd(0.05, 0.1), color: water, bright: 1, alpha: 0.8, light: 0.25, tile: Tile.Lump, streak: 0.05, gravity: 9.8, drag: 0.2, floor });
      });
      if (Math.round(t * 20) % 24 === 0) this.fx.soon(t, () => this.host.say('on-water', at, 0.6, rnd(0.95, 1.1), 0.4));
    }
  }

  /** A can of fuel burns for a moment, so that one can run. */
  private fuse(p: Piece, w: Wreck): void {
    const { mine } = this;
    const b = w.rest;
    const at = p.mid.clone();
    const long = rnd(0.9, 1.5);
    this.host.say('flame', at, 0.9, 1.1, 0.3);
    for (let t = 0; t < long; t += 0.05) this.fx.soon(t, () => this.fx.flame(at, a1.set(rnd(-1, 1), rnd(2, 4.5), rnd(-1, 1)), 0.12 + 0.2 * (t / long)));
    this.fx.soon(long, () => {
      this.unblock(p);
      this.fx.wipe(p.mid, p.reach + 0.3);
      b.v.set(rnd(-1.8, 1.8), rnd(6.5, 9), rnd(-1.8, 1.8));
      b.w.set(rnd(-9, 9), rnd(-4, 4), rnd(-9, 9));
      this.drop(p, b);
      const barrel = p.kind === 'barrel';
      this.host.hurt(at, barrel ? 4.8 : 4.2, mine ? (barrel ? 115 : 95) : 60, mine, false, barrel ? 'Red barrel. A classic.' : 'Fuel for thought');
    });
  }

  /**
   * It takes off, turns wherever it likes, and comes back from every wall. Out of the extinguisher comes powder. The
   * blue barrels are full of bubble bath, and that has been under pressure for years.
   */
  private takeOff(p: Piece, w: Wreck, way: THREE.Vector3): void {
    const b = w.rest;
    const foam = p.kind === 'barrel_blue';
    const long = foam ? 1.5 : rnd(2.4, 3.2);
    const wide = Math.min(b.half.x, b.half.z) + 0.06;
    const nose = new THREE.Vector3(0.3 * way.x, 1, 0.3 * way.z).normalize();
    const turn = new THREE.Vector3(rnd(-1, 1), 0, rnd(-1, 1));
    const wild = foam ? 9 : 34;
    const step = new THREE.Vector3();
    const amb = new THREE.Color();
    const glow = new THREE.Color();
    const white = new THREE.Color();
    let looked = -1;
    this.host.say(foam ? 'foam' : 'takes-off', b.p, 1, 1, 0.2);
    b.v.set(0, 2.5, 0);
    this.wrecks.plan(b, (_, dt) => {
      const { v } = b;
      turn.add(step.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(wild * Math.sqrt(dt))).multiplyScalar(Math.exp(-2.5 * dt));
      const spin = turn.length();
      if (spin > 0.01) nose.applyAxisAngle(step.copy(turn).divideScalar(spin), spin * dt).normalize();
      v.multiplyScalar(Math.exp(-2.3 * dt)).addScaledVector(nose, (foam ? 25 : 30) * dt);
      v.y -= 9 * dt;
      for (const k of ['x', 'y', 'z'] as const) {
        if (Math.abs(v[k]) < 0.05) continue;
        step.set(0, 0, 0)[k] = Math.sign(v[k]);
        const far = Math.abs(v[k]) * dt + (k === 'y' ? Math.max(wide, b.half.y * Math.abs(nose.y)) : wide);
        if (this.fx.sight(b.p, step, far) >= far) continue;
        if (Math.abs(v[k]) > 2.5) {
          this.host.say('land-metal', b.p, 0.8, rnd(0.8, 1.2), 0.08);
          this.fx.sparks(a1.copy(b.p).addScaledVector(step, wide), a2.copy(step).negate(), 6, 2, 7, 1, '#ffc27a', 8, 0.018, 0.4);
        }
        v[k] *= -0.75;
        nose[k] *= -1;
      }
      b.p.addScaledVector(v, dt);
      b.q.setFromUnitVectors(UP, nose);
      const tail = a0.copy(b.p).addScaledVector(nose, -b.half.y);
      if (b.age - looked > 0.15) {
        looked = b.age;
        this.host.light(b.p, amb, glow);
        white.set(foam ? '#ffffff' : '#f1f0ea').multiplyScalar(Math.min(1, 0.32 + 0.8 * amb.g + 1.2 * glow.g));
      }
      const n = 2 * this.fx.share(b.p);
      for (let i = n > Math.random() ? Math.max(1, Math.round(n)) : 0; i > 0; i--) {
        a1.copy(nose).multiplyScalar(rnd(-7, -3)).add(a2.set(rnd(-0.8, 0.8), rnd(-0.8, 0.8), rnd(-0.8, 0.8)));
        this.fx.put(tail, a1, { life: rnd(0.7, 1.5), size: foam ? 0.34 : 0.2, grow: foam ? 0.5 : 1, color: white, alpha: foam ? 0.85 : 0.55, film: Film.Puff, from: 0.06, drag: 3, gravity: foam ? 1.6 : 0.2 });
      }
      if (foam && Math.random() < 9 * dt) bubbles(this.fx, tail, 2, 0.3);
      return b.age < long;
    }, false);
    if (foam) {
      this.fx.soon(long, () => {
        quacked(this.fx, b.p, 0.7);
        this.host.say('on-duck', b.p, 1, 0.9, 0.1);
        for (let i = 0; i < 4; i++) this.host.stuff.toss('duck', b.p, a1.set(rnd(-2.6, 2.6), rnd(1.5, 4.5), rnd(-2.6, 2.6)), { size: 1.25, life: 14 });
      });
    }
    b.onHit = (_, fast) => this.landed(p, b, fast);
  }
}

/** Is a place inside the box round a piece? */
function within(p: Piece, at: THREE.Vector3, slack: number): boolean {
  const o = new THREE.Vector3().subVectors(at, p.at).applyQuaternion(p.back).divideScalar(p.size);
  return o.x > p.min.x - slack && o.x < p.max.x + slack && o.y > p.min.y - slack && o.y < p.max.y + slack && o.z > p.min.z - slack && o.z < p.max.z + slack;
}

const volume = (p: Piece): number => ((p.max.x - p.min.x) * (p.max.y - p.min.y) * (p.max.z - p.min.z) * p.size ** 3) / 8;
