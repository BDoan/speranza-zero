import * as THREE from 'three';
import type { Charge } from '../types/game';
import { Bill } from './bill';
import { Junk } from './debris';
import { Effects } from './effects';
import { bubbles } from './gadgets';
import { Ruins } from './ruins';
import { Film } from './sheet';
import type { Speaker } from './speaker';
import { Tile } from './sprites';
import { Thing } from './shapes';
import { HOUSEHOLD, Stuff } from './stuff';
import type { Home } from './wrecks';
import { Yard } from './yard';

/** What a part of a piece of furniture does when it is shot or blown up. */
type Answer =
  | 'soft' | 'bottles' | 'crystal' | 'bulb' | 'china' | 'mirror' | 'toilet' | 'basin' | 'bath' | 'steam' | 'letters' | 'books' | 'clothes' | 'counter'
  | 'piano' | 'billiards' | 'radio' | 'pans' | 'fridge' | 'safe' | 'brass' | 'keys' | 'leaves' | 'canvas' | 'embers' | 'fuel' | 'ammo' | 'wire' | 'wood' | 'iron'
  | 'tins' | 'foam' | 'powder' | 'sand' | 'shower' | 'shell' | 'sun' | 'telly' | 'ducks' | 'corn' | 'cash';

/** Which part of the piece it is: from one height to another above its foot, and how deep from the wall. Nothing: all of it. */
type Part = [Answer, number?, number?, number?];

const each = (names: string, ...parts: Part[]): [string, Part[]][] => names.split(' ').map((n) => [n, parts]);

/** By the names the hotel's list gives its pieces. What is not listed only takes the bullet. */
const PARTS = new Map<string, Part[]>([
  ...each('armchair easy_chair lounge_chair sofa_long sofa_short pouf', ['soft', 0.08, 1]),
  ...each('bed bed_bare bed_broken', ['soft', 0.15, 0.7]),
  ...each('mattress sleeping_bag', ['soft']),
  ...each('bottles', ['wood', 0, 0.9], ['bottles', 0.92]),
  ...each('chandelier', ['crystal', -2.58, -1.1]),
  ...each('chandelier_small', ['crystal', -1.58, -0.3]),
  ...each('chandelier_down', ['crystal', -0.2, 1.2]),
  ...each('lamp_globe', ['bulb', -0.95, -0.5]),
  ...each('lamp_works', ['bulb', -1.36, -0.9]),
  ...each('wall_lamp wall_lamp_dead', ['bulb']),
  ...each('vase_white vase_tall', ['china']),
  ...each('toilet', ['toilet', 0, 0.55], ['toilet', 1.72]),
  ...each('stall', ['toilet', 0, 0.55, 0.66]),
  ...each('washbasin', ['basin', 0.55, 0.98], ['mirror', 1.15]),
  ...each('bathtub', ['bath', 0.1, 0.66]),
  ...each('radiator', ['steam']),
  ...each('papers0 papers1 desk', ['letters']),
  ...each('map_table', ['letters', 0.6]),
  ...each('reception reception_corner', ['counter']),
  ...each('books bookcase0 bookcase1 bookcase2', ['books']),
  ...each('suitcase suitcase_flat suitcase_mid suitcase_small wardrobe wardrobe_open locker locker_open', ['clothes']),
  ...each('coats', ['clothes', 0.4]),
  ...each('piano', ['piano', 0, 1.15]),
  ...each('billiards', ['wood', 0, 0.62], ['billiards', 0.62]),
  ...each('radio', ['radio', 0, 0.45]),
  ...each('range', ['pans']),
  ...each('fridge fridge_open', ['fridge']),
  ...each('safe safe_open', ['safe']),
  ...each('trolley telescope vase_brass', ['brass']),
  ...each('key_rack', ['keys']),
  ...each('plant_broad plant_tall planter_long planter_low succulent', ['leaves']),
  ...each('painting0 painting1 painting2 painting_askew frame_oval frame_tall', ['canvas']),
  ...each('candles embers fireplace', ['embers']),
  ...each('jerrycan', ['fuel']),
  ...each('ammo', ['ammo']),
  ...each('cable cable_long', ['wire']),
  ...each('bar bar_stool bench crate dining_chair door door_fallen nightstand parasol school_chair shelf_oak shelf_tall shelf_wide sideboard table_cafe table_low table_round table_side table_stand', ['wood']),
  ...each('garden_chair garden_table steel_table scrap scrap_big scrap_small', ['iron']),
  // The machine hall.
  ...each('barrel', ['fuel']),
  ...each('barrel_blue', ['foam']),
  ...each('extinguisher', ['powder']),
  ...each('goods0 goods1 goods2 plates', ['tins']),
  ...each('sandbags sandbags_low', ['sand']),
  ...each('shower', ['shower']),
  ...each('bunk', ['soft', 0.25, 0.65], ['soft', 1.15, 1.55]),
  ...each('tank pump', ['steam']),
  ...each('transformer server_rack control_desk control_wall cabinet cabinet_open switch_off switch_on', ['wire']),
  ...each('cage_lamp red_lamp white_lamp', ['bulb']),
  ...each('drum drum_flat crates crates_low mess_table workbench hat hat_rack', ['wood']),
  ...each('flat_car bars', ['iron']),
  // Outdoors.
  ...each('car truck bus', ['shell']),
  ...each('solar', ['sun', 0.5]),
  ...each('crate_big', ['wood']),
  ...each('lamp_post', ['iron']),
  ...each('brazier', ['embers', 0.5]),
  // The department store.
  ...each('bed_low emperor', ['soft', 0.15, 0.8]),
  ...each('mattresses teddy curtain', ['soft']),
  ...each('rail0 rail1 rail2 carousel0 carousel1 folded0 folded1 mannequin_a mannequin_b mannequin_c waiting0 waiting1 cabin shoe_rack0 shoe_rack1 shoe_rack2', ['clothes']),
  ...each('scents0 scents1', ['bottles', 0.5]),
  ...each('crockery0 crockery1 tower', ['china']),
  ...each('telly0 telly1 telly2 tellies', ['telly']),
  ...each('ball_pit', ['billiards']),
  ...each('duck', ['ducks']),
  ...each('mirror', ['mirror']),
  ...each('till checkout', ['cash']),
  ...each('desk_lamp night_light lustre', ['bulb']),
  ...each('shredder', ['letters']),
  ...each('toy_rack0 toy_rack1 toy_rack2 cubes rocking_cow parcels0 parcels1', ['wood']),
  ...each('trolley_cart', ['iron']),
  ...each('big_robot', ['wire']),
  // The cinema.
  ...each('seats3 seats3_down seats4 seats4_left seats4_right seat_heap0', ['soft', 0.3]),
  ...each('popcorn corn_heap tubs0 tubs1 tubs2 bucket', ['corn']),
  ...each('showcase0 showcase1 showcase2', ['bottles']),
  ...each('poster_tin poster_magnet poster_rust poster_toast poster_plug poster_screws', ['canvas']),
  ...each('sconce sconce_house', ['bulb']),
  ...each('costumes lost', ['clothes']),
  ...each('cans cans_low cans_tall ashtray weights', ['iron']),
  ...each('projector_dead', ['wire']),
  // The town.
  ...each('tub', ['leaves']),
  ...each('bicycle bin lamp_post_dead', ['iron']),
  ...each('lantern', ['bulb']),
  ...each('phone_box', ['mirror', 0.8]),
  ...each('post_box', ['letters']),
  ...each('feast_a feast_b feast_c', ['china', 0.7], ['wood', 0, 0.7]),
  ...each('stall_cheese stall_bread stall_fruit stall_junk stall_empty stall_cheese_torn stall_bread_torn stall_fruit_torn cheese_pallet bread_rack', ['wood']),
  ...each('small_car small_car_front small_car_rear', ['shell'])
]);

/** Each answer has a sound of its own: how loud, and how many seconds until it may be heard again. */
const HEARD: Partial<Record<Answer, [string, number, number]>> = {
  soft: ['on-bed', 0.8, 0.13], bottles: ['on-glass', 0.8, 0.09], crystal: ['on-crystal', 0.9, 0.2], bulb: ['on-bulb', 0.7, 0.05], china: ['on-china', 0.8, 0.08], mirror: ['on-glass', 0.8, 0.09],
  toilet: ['on-toilet', 0.9, 2.2], basin: ['on-water', 0.7, 0.8], bath: ['on-water', 0.9, 0.8], steam: ['on-pipes', 0.8, 0.3], letters: ['on-paper', 0.8, 0.12], books: ['on-paper', 0.8, 0.12],
  clothes: ['on-clothes', 0.8, 0.16], counter: ['on-bell', 0.9, 0.12], piano: ['on-piano', 1, 0.16], billiards: ['on-balls', 0.9, 0.16], pans: ['on-pots', 0.8, 0.16], fridge: ['on-pots', 0.6, 0.16],
  safe: ['on-safe', 0.8, 0.12], brass: ['on-brass', 0.7, 0.08], keys: ['on-keys', 0.8, 0.14], leaves: ['on-leaves', 0.7, 0.1], canvas: ['on-canvas', 0.7, 0.1], ammo: ['on-ammo', 0.9, 0.5],
  fuel: ['flame', 0.7, 0.9], wire: ['zap', 0.35, 0.12], wood: ['on-wood', 0.5, 0.05], iron: ['on-metal', 0.5, 0.05],
  tins: ['on-pots', 0.45, 0.1], foam: ['on-water', 0.7, 0.3], powder: ['on-pipes', 0.9, 0.3], sand: ['on-sand', 0.6, 0.12], shower: ['on-water', 0.9, 0.8],
  shell: ['motor-hit', 0.8, 0.06], sun: ['on-glass', 0.8, 0.09], telly: ['on-bulb', 1, 0.09], ducks: ['on-duck', 1, 0.12], corn: ['on-paper', 0.6, 0.1], cash: ['on-bell', 0.9, 0.12]
};

/** Seconds a piece needs between two answers. */
const REST = 0.2;
/** From farther away nobody sees what flies out. */
const FAR = 46;
/** So far around the player everything that breaks goes on the bill, whoever it was. */
const BLAMED = 30;

export interface Piece {
  house: Home;
  row: number;
  /** What the house calls it, and the box round it in its own axes. */
  kind: string;
  min: THREE.Vector3;
  max: THREE.Vector3;
  /** Its foot in the world, how it stands, and how big it is. */
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  back: THREE.Quaternion;
  size: number;
  /** The ball round it. */
  mid: THREE.Vector3;
  reach: number;
  parts: { is: Answer; min: THREE.Vector3; max: THREE.Vector3; hits: number }[];
  ready: number;
  /** What it has taken so far, in rifle bullets, and whether that was enough. */
  worn: number;
  over: boolean;
  /** Somebody searches it, or something that is searched stands on it: it stays. */
  fixed: boolean;
}
type Bit = Piece['parts'][number];

/** One hit: where, where it came out again, which way things fly, how hard it was, and how many hits before. */
interface Hit {
  at: THREE.Vector3;
  out: THREE.Vector3;
  through: THREE.Vector3 | null;
  hard: number;
  /** How much to draw: 0 = nobody sees it. */
  n: number;
  /** How light it is there. Clouds and water do not shine in dark rooms. */
  light: number;
  part: Bit;
  piece: Piece;
}

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const UP = new THREE.Vector3(0, 1, 0);
const a0 = new THREE.Vector3();
const a1 = new THREE.Vector3();
const a2 = new THREE.Vector3();
const a3 = new THREE.Vector3();
const tint = new THREE.Color();
const amb = new THREE.Color();
const glow = new THREE.Color();

const DRINKS = ['#7a1230', '#c9761f', '#2f8a4a', '#d9c26a'];
const BALLS = ['#f2bd0c', '#1d4db4', '#c91f2a', '#5b2a88', '#e8761c', '#1c7c44', '#7c1c22', '#151515', '#f7f3e8'];
const FOOD = ['#d3222a', '#7dbd38', '#ee8f1c', '#d3222a', '#f0d24a'];
const COVERS = ['#7c2b2b', '#2c4a6b', '#3d5a35', '#8a6a2c', '#4a2f4f'];
const SOCKS = ['#d8323c', '#2f6fc4', '#f0a81e', '#2f9a5a', '#8a4ac0'];
const SHORTS = ['#fff6f2', '#ffd9de', '#d8ecff', '#fff3c4'];
const TAGS = ['#a3272f', '#23543a', '#23385f'];

/** The place that the furniture stands in. */
export interface Room {
  ground(x: number, z: number, y: number): number;
  light(at: THREE.Vector3, amb: THREE.Color, glow: THREE.Color): void;
  /** Its solid boxes, and a way to take one out or put it back. The same for its posts and barrels: x, y, z, how thick, how high. */
  boxes: readonly number[][];
  solid(box: number, on: boolean): void;
  posts: readonly number[][];
  post(i: number, on: boolean): void;
  /** Hurts everybody near a place. `mine`: it was the player's doing; `bare`: without fire and thunder of its own. */
  hurt(at: THREE.Vector3, radius: number, damage: number, mine: boolean, bare: boolean, note: string): void;
  /** Something to read for the player. */
  note(text: string): void;
  /** Everybody within so many metres comes and looks what is so loud there. */
  lure(at: THREE.Vector3, reach: number, mine: boolean): void;
  /** Is there somebody here who would mind being run over? */
  near(at: THREE.Vector3, radius: number): boolean;
  /** A thing says something: its recording, and the words. Gives back what interrupts it, if it is heard at all. */
  speak(who: Speaker, id: string, text: string): (() => void) | null;
}

/** Furniture that answers: what it is full of flies out, and in the end it breaks (`Ruins`). */
export class Furniture {
  /** What stands in each house, and the box round all of it. */
  private homes: { pieces: Piece[]; box: THREE.Box3 }[] = [];
  private stuff: Stuff;
  private ruins: Ruins;
  /** The last bullet: some are told twice, once on their way and once where they end. */
  private last = { to: new THREE.Vector3(), time: -1, met: new Set<Piece>() };
  private now = 0;
  private said = new Map<string, number>();
  private readonly charges = new Bill();
  /** How much larger than life everything is drawn, so that one still sees across a hall that it was a sock. */
  private big = 1;

  constructor(
    private fx: Effects,
    houses: Home[],
    private room: Room,
    private play: (sound: string, at: THREE.Vector3, volume: number, rate: number) => (() => void) | null
  ) {
    for (const house of houses) this.fill(house);
    this.stuff = new Stuff({ ...room, sight: (p, d, max) => fx.sight(p, d, max) }, HOUSEHOLD);
    this.stuff.onHop = (kind, at, speed, times) => this.hop(kind, at, speed, times);
    fx.group.add(this.stuff.group);
    this.ruins = new Ruins(fx, {
      ...room, pieces: this.homes.flatMap((h) => h.pieces), stuff: this.stuff,
      burst: (p, at, out, hard) => p.parts.forEach((part) => this.answer(p, part, at, out, null, hard)),
      say: (id, at, volume, rate, rest) => this.say(id, at, volume, rate, rest),
      broke: (p) => this.charge(p)
    });
  }

  /** What has gone to pieces around the player in this raid, and what the house wants for it. */
  public get bill(): Charge[] {
    return this.charges.list();
  }

  private charge(p: Piece): void {
    if (this.fx.eye.distanceTo(p.mid) > BLAMED) return;
    const note = this.charges.add(p.house.name, p.kind, this.now);
    if (note) this.room.note(note);
  }

  private fill(house: Home): void {
    const { pieces, boxes, rows, cases, loose = {}, swaps = {} } = house.data;
    // What opens, turns or is searched stays as it is.
    const kept = new Set([...cases.flatMap((c) => c.slice(5) as number[]), ...Object.values(loose), ...Object.values(swaps).flat()]);
    const box = new THREE.Box3();
    const all: Piece[] = [];
    rows.forEach(([kind, x, y, z, qx, qy, qz, qw, size], row) => {
      const parts = PARTS.get(pieces[kind]);
      if (!parts) return;
      const b = boxes[kind];
      const min = new THREE.Vector3(b[0], b[1], b[2]);
      const max = new THREE.Vector3(b[3], b[4], b[5]);
      const at = new THREE.Vector3(x, y, z);
      const turn = new THREE.Quaternion(qx, qy, qz, qw);
      const mid = min.clone().lerp(max, 0.5).multiplyScalar(size).applyQuaternion(turn).add(at);
      all.push({
        house, row, kind: pieces[kind], min, max, at, turn, size, mid,
        back: turn.clone().invert(),
        reach: (min.distanceTo(max) / 2) * size + 0.05,
        parts: parts.map(([is, from = min.y, to = max.y, deep = max.z]) => ({ is, hits: 0, min: min.clone().setY(Math.max(min.y, from)).subScalar(0.03), max: max.clone().setY(Math.min(max.y, to)).setZ(Math.min(max.z, deep)).addScalar(0.03) })),
        ready: 0, worn: 0, over: false,
        fixed: kept.has(row)
      });
      box.expandByPoint(mid);
    });
    // Whatever carries something to search has to go on carrying it.
    for (const p of all) {
      p.fixed ||= cases.some(([x, y, z]) => {
        a1.set(x, y, z).sub(p.at).applyQuaternion(p.back).divideScalar(p.size);
        return a1.y > 0.2 && a1.y < p.max.y + 0.2 && a1.x > p.min.x && a1.x < p.max.x && a1.z > p.min.z && a1.z < p.max.z;
      });
    }
    this.homes.push({ pieces: all, box: box.expandByScalar(5) });
  }

  /** Everything in the houses that hold one of these places. */
  private around(...places: THREE.Vector3[]): Piece[] {
    return this.homes.filter(({ box }) => places.some((p) => box.containsPoint(p))).flatMap((h) => h.pieces);
  }

  public update(dt: number): void {
    this.now += dt;
    this.stuff.update(dt, this.fx.eye);
    this.ruins.update(dt);
  }

  public clear(): void {
    this.ruins.clear();
    this.stuff.clear();
    this.said.clear();
    this.charges.clear();
    for (const p of this.homes.flatMap((h) => h.pieces)) {
      p.ready = 0;
      for (const b of p.parts) b.hits = 0;
    }
  }

  public dispose(): void {
    this.ruins.clear();
    this.stuff.dispose();
  }

  /** Was there something here that has come down since? */
  public away(at: THREE.Vector3): boolean {
    return this.around(at).length > 0 && this.ruins.away(at);
  }

  // ---------------------------------------------------------------- who is hit

  /**
   * A bullet has flown from one place to another. The first pieces on its way answer, no more than `most`. `worth`: how
   * many rifle bullets one of the player's counts for; 0 = it is somebody else's.
   */
  public shot(from: THREE.Vector3, to: THREE.Vector3, most = 2, worth = 0): void {
    const pieces = this.around(to, from);
    if (!pieces.length) return;
    const way = a0.subVectors(to, from);
    const long = way.length();
    if (long < 0.01) return;
    way.divideScalar(long);
    const found: { piece: Piece; part: Bit; near: number; far: number }[] = [];
    for (const p of pieces) {
      if (p.over) continue;
      // The nearest point of the way to the middle of the piece.
      a1.subVectors(p.mid, from);
      const t = Math.max(0, Math.min(long, a1.dot(way)));
      if (a1.addScaledVector(way, -t).lengthSq() > p.reach * p.reach) continue;
      a1.subVectors(from, p.at).applyQuaternion(p.back).divideScalar(p.size);
      a2.copy(way).applyQuaternion(p.back).divideScalar(p.size);
      let best: (typeof found)[number] | null = null;
      for (const part of p.parts) {
        const s = span(a1, a2, part.min, part.max, long + 0.06);
        if (s && (!best || s[0] < best.near)) best = { piece: p, part, near: s[0], far: s[1] };
      }
      if (best) found.push(best);
    }
    const dir = way.clone();
    const start = from.clone();
    const { last } = this;
    if (this.now - last.time > 0.05 || last.to.distanceToSquared(to) > 1e-5) last.met.clear();
    last.to.copy(to);
    last.time = this.now;
    // What lies on the floor there hops.
    this.ruins.stir(last.to, 0.3, 2.6, 3);
    found.sort((a, b) => a.near - b.near);
    for (const { piece, part, near, far } of found.slice(0, most)) {
      if (last.met.has(piece)) continue;
      last.met.add(piece);
      this.ruins.hit(piece, start, start.clone().addScaledVector(dir, near), dir, worth || 0.6, worth > 0);
      if (piece.over || this.now < piece.ready) continue;
      // Where the bullet ends, the wall and the wood answer for themselves.
      if ((part.is === 'wood' || part.is === 'iron') && far > long - 0.05) continue;
      const at = start.clone().addScaledVector(dir, near);
      const through = far < long - 0.05 ? start.clone().addScaledVector(dir, far) : null;
      this.answer(piece, part, at, a3.copy(dir).negate().addScaledVector(UP, 0.35).normalize().clone(), through, 1);
    }
  }

  /** Something has gone off here. `size` 1 is a blast of five metres. */
  public blast(at: THREE.Vector3, size: number): void {
    const pieces = this.around(at);
    if (!pieces.length) return;
    const wide = 1 + 3.2 * size;
    const from = at.clone();
    this.fx.soon(0.03, () => this.ruins.stir(from, wide, 5 * Math.sqrt(size), 60));
    const near = pieces
      .map((p) => ({ p, d: Math.max(0, p.mid.distanceTo(from) - p.reach * 0.6) }))
      .filter(({ p, d }) => !p.over && d < wide && Math.abs(p.mid.y - from.y) < 2.4)
      .sort((a, b) => a.d - b.d)
      .slice(0, 16);
    for (const { p, d } of near) {
      const part = pick(p.parts);
      const c = part.min.clone().lerp(part.max, 0.5).multiplyScalar(p.size).applyQuaternion(p.turn).add(p.at);
      const way = c.clone().sub(from);
      const far = way.length();
      if (far > 0.6 && this.fx.sight(from, way.divideScalar(far), far) < far - p.reach - 0.2) continue;
      // Whatever stands at a wall has it behind its back, so nothing flies that way.
      way.applyQuaternion(p.back);
      const out = way.setZ(Math.abs(way.z)).applyQuaternion(p.turn).setY(Math.abs(way.y) + 0.8).normalize().clone();
      const k = Math.max(0, 1 - d / wide);
      this.fx.soon(0.02 + d * 0.035, () => {
        this.ruins.blast(p, from, k, size);
        if (!p.over && this.now >= p.ready) this.answer(p, part, c, out, null, 1 + 1.6 * k);
      });
    }
  }

  private answer(piece: Piece, part: Bit, at: THREE.Vector3, out: THREE.Vector3, through: THREE.Vector3 | null, hard: number): void {
    piece.ready = this.now + REST;
    const { eye } = this.fx;
    const seen = eye.distanceTo(at) < FAR && Math.abs(eye.y - at.y) < 6.5;
    this.room.light(at, amb, glow);
    const h: Hit = { at, out, through, hard, n: seen ? this.fx.share(at) : 0, light: Math.min(1, 0.3 + 0.9 * amb.g + 1.3 * glow.g), part, piece };
    const s = HEARD[part.is];
    if (s) this.say(s[0], at, s[1] * Math.min(1.2, 0.8 + 0.2 * hard), rnd(0.93, 1.08), s[2]);
    if (part.is === 'radio') this.tune(h);
    this.big = THREE.MathUtils.clamp(0.75 + eye.distanceTo(at) / 12, 1, 1.8);
    if (seen) this[part.is](h);
    part.hits++;
  }

  private say(id: string, at: THREE.Vector3, volume: number, rate = 1, rest = 0.08): (() => void) | null {
    if (this.now < (this.said.get(id) ?? 0)) return null;
    this.said.set(id, this.now + rest);
    return this.play(id, at, volume, rate);
  }

  private hop(kind: Thing, at: THREE.Vector3, speed: number, times: number): void {
    if (times > 3) return;
    const loud = Math.min(1, speed / 5) * (1 - 0.22 * times);
    if (kind === 'duck') this.say('on-duck', at, 0.8 * loud + 0.2, rnd(0.9, 1.25), 0.12);
    else if (kind === 'ball') this.say('on-balls', at, 0.4 * loud, rnd(1.1, 1.4), 0.07);
    else if (kind === 'pan') this.say('on-pots', at, 0.5 * loud, rnd(0.9, 1.3), 0.1);
    else if (kind === 'key') this.say('on-keys', at, 0.35 * loud, rnd(1.1, 1.4), 0.1);
  }

  // ---------------------------------------------------------------- what flies

  /** Throws `n` things out of the hit: `fast` along the way out, `wild` in all directions, `lift` up. */
  private burst(h: Hit, kind: Thing, n: number, fast: number, wild: number, lift: number, colors: readonly string[] = ['#ffffff'], size: number | THREE.Vector3 = 1, at = h.at): void {
    const count = Math.max(1, Math.round(n * h.n));
    for (let i = 0; i < count; i++) {
      a1.copy(h.out).multiplyScalar(fast * rnd(0.4, 1.1));
      a1.x += rnd(-1, 1) * wild;
      a1.y += rnd(0.3, 1) * lift;
      a1.z += rnd(-1, 1) * wild;
      a2.set(at.x + rnd(-0.08, 0.08), at.y + rnd(-0.05, 0.08), at.z + rnd(-0.08, 0.08));
      this.stuff.toss(kind, a2, a1, { color: pick(colors), size: typeof size === 'number' ? size * this.big * rnd(0.85, 1.2) : a3.copy(size).multiplyScalar(this.big) });
    }
  }

  /** Droplets that shoot up from a place for a while. */
  private jet(h: Hit, from: THREE.Vector3, up: number, wide: number, seconds: number, color = '#cfe4ee'): void {
    const n = Math.round(74 * seconds * h.n);
    const floor = this.fx.floor(from) + 0.02;
    const water = new THREE.Color(color).multiplyScalar(0.55 + 0.6 * h.light);
    for (let i = 0; i < n; i++) {
      const t = (i / n) * seconds;
      const s = 1 - 0.55 * (t / seconds);
      // Most of it goes straight up and falls back in, the rest rains into the room.
      const w = i % 3 ? 0.35 * wide : 1.5 * wide;
      a1.set(rnd(-1, 1) * w, up * s * rnd(0.7, 1.05), rnd(-1, 1) * w).addScaledVector(h.out, 0.5 * s);
      this.fx.put(from, a1, { life: rnd(0.6, 1.1), wait: t, size: this.big * rnd(0.04, 0.09), color: water, bright: 1, alpha: 0.8, light: 0.25, tile: Tile.Lump, streak: 0.05, gravity: 9.8, drag: 0.2, floor });
      if (i % 11 === 0) this.fx.put(from, a2.copy(a1).multiplyScalar(0.55), { life: rnd(0.5, 0.8), wait: t, size: 0.16, grow: 0.4, color: tint.copy(water), alpha: 0.2, film: Film.Puff, from: 0.12, drag: 1.4, gravity: 3 });
    }
  }

  private splash(h: Hit, colors: readonly string[], n: number): void {
    for (let i = 0; i < Math.ceil(n * h.n); i++) {
      a1.copy(h.out).multiplyScalar(rnd(0.6, 3.6)).add(a2.set(rnd(-1.6, 1.6), rnd(-0.4, 2.4), rnd(-1.6, 1.6)));
      this.fx.put(h.at, a1, { life: rnd(0.35, 0.8), size: this.big * rnd(0.035, 0.085), color: pick(colors), bright: 1, alpha: 0.85, light: 0.1, tile: Tile.Lump, streak: 0.04, gravity: 9.8, drag: 0.5 });
    }
  }

  private glitter(at: THREE.Vector3, n: number, wide: number, color: string, wait = 0.2, size = 1): void {
    for (let i = 0; i < n; i++) this.fx.put(a2.set(at.x + rnd(-1, 1) * wide, at.y + rnd(-1, 1) * wide, at.z + rnd(-1, 1) * wide), a1.set(rnd(-1.6, 1.6), rnd(-1, 1.6), rnd(-1.6, 1.6)), { life: rnd(0.3, 0.8), wait: rnd(0, wait), size: this.big * rnd(0.05, 0.13) * size, color, bright: 5, light: 1, tile: Tile.Star, spin: rnd(-8, 8), gravity: 7, drag: 0.6 });
  }

  private puff(h: Hit, at: THREE.Vector3, out: THREE.Vector3, n: number, size: number, color: string, alpha = 0.5): void {
    tint.set(color).multiplyScalar(h.light);
    for (let i = 0; i < n; i++) this.fx.put(at, a1.copy(out).multiplyScalar(rnd(0.6, 2)).add(a2.set(rnd(-0.5, 0.5), rnd(0, 0.5), rnd(-0.5, 0.5))), { life: rnd(0.6, 1.2), size: this.big * size * rnd(0.8, 1.2), grow: this.big * size, color: tint, alpha, film: Film.Puff, from: 0.1, drag: 3 });
  }

  /** A place on the piece, in its own axes: x along the wall, y up, z into the room. */
  private spot(p: Piece, x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, y, z).multiplyScalar(p.size).applyQuaternion(p.turn).add(p.at);
  }

  // ---------------------------------------------------------------- the answers

  /** Beds and armchairs are full of feathers, and springs. */
  private soft(h: Hit): void {
    const first = h.part.hits === 0;
    this.puff(h, h.at, h.out, 2, 0.5 * h.hard, '#e6ddcc');
    this.burst(h, 'feather', (first ? 20 : 8) * h.hard, 4.4, 2.2, 3, ['#ffffff', '#fbf7ee', '#f1ece2']);
    if (h.through) {
      const back = h.out;
      h.out = a3.subVectors(h.through, h.at).normalize().setY(0.4).clone();
      this.puff(h, h.through, h.out, 1, 0.45, '#e6ddcc');
      this.burst(h, 'feather', first ? 9 : 4, 4, 1.8, 2.6, ['#ffffff', '#fbf7ee'], 1, h.through);
      h.out = back;
    }
    if (Math.random() < 0.28 * h.hard) this.fx.spill(h.at, a1.copy(h.out).multiplyScalar(2.4).setY(rnd(3, 5.4)), rnd(0.13, 0.19), Junk.Spring, '#b9bcc0', 5);
  }

  /** Red, white, and now and then champagne. */
  private bottles(h: Hit): void {
    this.splash(h, [pick(DRINKS), pick(DRINKS)], 26 * h.hard);
    this.burst(h, 'shard', 12 * h.hard, 2.8, 2, 2.2, ['#5f8f5a', '#8a5a2c', '#cfe6dd', '#3f6a4a'], 1.3);
    this.glitter(h.at, Math.ceil(7 * h.n), 0.16, '#eafff4', 0.08);
    if (h.part.hits % 4 === 0) this.jet(h, a3.copy(h.at).setY(h.at.y + 0.1).clone(), 4.2, 0.7, 0.9, '#ffe6a4');
  }

  /** It rains glass, wave after wave, and one hears it come down. */
  private crystal(h: Hit): void {
    const { piece: p, part, at } = h;
    const floor = this.floor(at);
    const falls = Math.sqrt(Math.max(0.1, at.y - floor.y) / 6);
    this.fx.blink(at, '#ffe6b8', 7, 0.2);
    this.fx.sparks(at, h.out, Math.ceil(12 * h.n), 2, 9, 1, '#ffd890', 10, 0.024, 0.7);
    this.glitter(at, Math.ceil(9 * h.n), 0.5, '#ffffff', 0.05, 2);
    const waves = part.hits === 0 || h.hard > 1.5 ? 3 : 1;
    for (let k = 0; k < waves; k++) {
      this.fx.soon(k * 0.17, () => {
        const n = Math.ceil((10 + 5 * h.hard) * h.n);
        for (let i = 0; i < n; i++) {
          const from = this.spot(p, rnd(part.min.x, part.max.x) * 0.85, rnd(part.min.y, THREE.MathUtils.lerp(part.min.y, part.max.y, 0.6)), rnd(part.min.z, part.max.z) * 0.85);
          this.stuff.toss('shard', from, a1.set(rnd(-1.1, 1.1), rnd(-0.5, 1.6), rnd(-1.1, 1.1)), { color: pick(['#f4fbff', '#dff1ff', '#fff4dc']), size: this.big * rnd(1, 2) });
          if (i % 2) this.glitter(from, 1, 0.1, pick(['#ffffff', '#bfe9ff', '#ffe6b0']), 0.3, 1.7);
        }
        this.fx.soon(falls, () => this.say('on-glass', floor, 0.55 - 0.1 * k, rnd(1.15, 1.4), 0.12));
      });
    }
  }

  private floor(at: THREE.Vector3): THREE.Vector3 {
    return at.clone().setY(this.fx.floor(at));
  }

  private bulb(h: Hit): void {
    if (h.part.hits > 1) {
      this.fx.sparks(h.at, h.out, Math.ceil(4 * h.n), 2, 6, 0.9, '#ffd890', 7, 0.016, 0.35);
      return;
    }
    this.fx.blink(h.at, '#ffe2b0', 9, 0.16);
    this.fx.put(h.at, null, { life: 0.1, size: 0.9, grow: 0.5, color: '#fff0cc', bright: 8, light: 1, tile: Tile.Burst });
    this.fx.sparks(h.at, UP, Math.ceil(14 * h.n), 2, 7, 1.3, '#ffd07a', 10, 0.02, 0.8);
    this.burst(h, 'shard', 6, 1.4, 1.2, 1.4, ['#fff2d8', '#ffffff'], 0.8);
    this.puff(h, h.at, UP, 1, 0.3, '#c9c4bb', 0.3);
  }

  private china(h: Hit): void {
    this.burst(h, 'shard', 10 * h.hard, 2.4, 1.6, 2.4, ['#f7f6f0', '#f7f6f0', '#dfe8f2', '#5a84b8'], 1.25);
    this.puff(h, h.at, h.out, 1, 0.3, '#e9e6df', 0.35);
  }

  private mirror(h: Hit): void {
    this.burst(h, 'shard', 12 * h.hard, 2.2, 1.4, 1, ['#e8f3f7', '#cfe2ea', '#ffffff'], 1.35);
    this.glitter(h.at, Math.ceil(8 * h.n), 0.2, '#f2fbff');
  }

  /** It flushes, and the paper runs for its life. */
  private toilet(h: Hit): void {
    const { piece: p } = h;
    const bowl = this.spot(p, 0, 0.42, 0.4);
    const first = h.part.hits === 0;
    if (first || Math.random() < 0.4) this.jet(h, bowl, first ? 6.4 : 4, 0.55, first ? 1.9 : 0.8);
    this.burst(h, 'shard', 5 * h.hard, 2, 1.4, 2.2, ['#f7f6f0'], 1.2);
    if (first || Math.random() < 0.12) {
      a1.copy(h.out).multiplyScalar(2.6).setY(rnd(4, 5));
      this.stuff.toss('roll', a2.copy(bowl).setY(bowl.y + 0.15), a1, { size: 1.15 });
    }
  }

  private basin(h: Hit): void {
    this.jet(h, this.spot(h.piece, 0, 0.92, 0.17), 4.2, 0.6, h.part.hits === 0 ? 1.5 : 0.6);
    this.burst(h, 'shard', 4 * h.hard, 2, 1.2, 1.6, ['#f7f6f0'], 1.1);
  }

  /** There was a duck in it. There is always a duck in it. */
  private bath(h: Hit): void {
    const { piece: p } = h;
    const first = h.part.hits === 0;
    this.jet(h, this.spot(p, rnd(-0.4, 0.4), 0.55, rnd(-0.12, 0.12)), first ? 5.4 : 3.6, 0.9, first ? 1.2 : 0.5);
    if (!first && Math.random() > 0.14) return;
    a1.copy(h.out).multiplyScalar(1.7).setY(rnd(4.6, 5.6));
    this.stuff.toss('duck', this.spot(p, rnd(-0.3, 0.3), 0.6, 0), a1, { size: 1.25 });
    this.fx.soon(0.12, () => this.say('on-duck', h.at, 0.9, 1, 0.12));
  }

  private steam(h: Hit): void {
    this.fx.sparks(h.at, h.out, Math.ceil(6 * h.n), 2, 8, 0.8, '#ffd08a', 8, 0.018, 0.4);
    const n = Math.round((h.part.hits < 3 ? 22 : 9) * h.n);
    const at = h.at.clone();
    const way = h.out.clone().add(a1.set(rnd(-0.5, 0.5), rnd(-0.1, 0.4), rnd(-0.5, 0.5))).normalize();
    const white = new THREE.Color('#f4f6f7').multiplyScalar(h.light);
    for (let i = 0; i < n; i++) {
      const t = (i / n) * 1.7;
      const v = (1 - 0.6 * (i / n)) * rnd(3.4, 5);
      this.fx.put(at, a1.copy(way).multiplyScalar(v).add(a2.set(rnd(-0.4, 0.4), rnd(-0.2, 0.5), rnd(-0.4, 0.4))), { life: rnd(0.5, 1.1), wait: t, size: 0.12, grow: 1.1, color: white, alpha: 0.36, film: Film.Puff, from: 0.05, drag: 3.2, gravity: -0.9 });
    }
  }

  private letters(h: Hit): void {
    this.burst(h, 'sheet', (h.part.hits === 0 ? 9 : 4) * h.hard, 3, 1.7, 3.4, ['#ffffff', '#f6efdc', '#fff9ea']);
  }

  private books(h: Hit): void {
    const first = h.part.hits === 0;
    this.burst(h, 'book', (first ? 3 : 1.4) * h.hard, 3, 1.2, 2.2, COVERS);
    this.burst(h, 'sheet', (first ? 6 : 3) * h.hard, 2.6, 1.6, 2.6, ['#f6efdc', '#fbf6e6'], 0.8);
    this.puff(h, h.at, h.out, 1, 0.35, '#b8a98c', 0.4);
  }

  /** A programme with a bang at the end. */
  private telly(h: Hit): void {
    const first = h.part.hits === 0;
    this.fx.blink(h.at, '#a8dcff', 8, 0.16);
    this.burst(h, 'shard', (first ? 14 : 5) * h.hard, 3, 1.6, 1.6, ['#2c3a40', '#cfe2ea', '#8fb4c0'], 1.3);
    this.fx.sparks(h.at, h.out, Math.ceil((first ? 16 : 6) * h.n), 2, 8, 1.1, '#a8e4ff', 10, 0.02, 0.6);
    if (!first) return;
    this.fx.arc(h.at, h.at.clone().addScaledVector(h.out, 0.7), '#9fd8ff', 0.1, 0.2);
    this.puff(h, h.at, h.out, 2, 0.35, '#5a5c5e', 0.5);
  }

  /** The large one is full of small ones. */
  private ducks(h: Hit): void {
    this.burst(h, 'duck', (h.part.hits === 0 ? 7 : 1.6) * h.hard, 3, 1.5, 4, ['#ffffff'], 1.1);
  }

  private corn(h: Hit): void {
    this.burst(h, 'box', (h.part.hits === 0 ? 26 : 12) * h.hard, 2.6, 1.8, 3.6, ['#fff6d8', '#ffe9a6', '#f7d774'], new THREE.Vector3(0.035, 0.03, 0.035));
  }

  /** Nobody has ever got change here. */
  private cash(h: Hit): void {
    this.burst(h, 'sheet', (h.part.hits === 0 ? 10 : 3) * h.hard, 2.2, 1.5, 3.6, ['#b9d6b0', '#d6c7a2', '#c9b7d2'], 0.6);
    this.fx.sparks(h.at, h.out, Math.ceil(5 * h.n), 2, 7, 0.9, '#ffd890', 8, 0.016, 0.4);
  }

  /** Whoever left in a hurry left these. */
  private clothes(h: Hit): void {
    const { hits } = h.part;
    this.puff(h, h.at, h.out, 1, 0.4, '#b9ab98', 0.35);
    const n = (hits < 6 ? 1 : 0.3) * h.hard;
    if (hits === 0 || Math.random() < 0.5 * n) this.burst(h, 'shorts', hits === 0 ? 1.4 * h.hard : 1, 2.6, 1, 3.6, SHORTS);
    if (hits === 0 || Math.random() < 0.9 * n) this.burst(h, 'sock', hits === 0 ? 3 * h.hard : 1.3, 3, 1.4, 3.4, SOCKS);
  }

  /** Ding. Nobody comes. */
  private counter(h: Hit): void {
    const { piece: p } = h;
    this.fx.star(this.spot(p, 0, 1.16, 0.1), 0.5, '#ffe9a8', 0.3);
    if (h.part.hits % 3 === 0) this.burst(h, 'sheet', 4 * h.hard, 1.6, 1.3, 3.4, ['#ffffff', '#f6efdc'], 1, this.spot(p, 0, 1.15, 0));
    if (h.part.hits === 0) this.burst(h, 'key', 2, 1.8, 1, 3.2, TAGS, 1.6, this.spot(p, 0, 1.15, 0));
  }

  private piano(h: Hit): void {
    const first = h.part.hits === 0;
    const white = new THREE.Vector3(0.028, 0.022, 0.17);
    this.burst(h, 'box', (first ? 6 : 3) * h.hard, 2.4, 1.6, 3.6, ['#fbf6ea'], white);
    this.burst(h, 'box', (first ? 3 : 1.5) * h.hard, 2.4, 1.6, 3.6, ['#161616'], new THREE.Vector3(0.016, 0.022, 0.11));
    this.notes(h.at, Math.ceil(3 * h.hard * h.n), 0.05);
    if (Math.random() < 0.3) this.fx.spill(h.at, a1.copy(h.out).multiplyScalar(2).setY(4), 0.16, Junk.Spring, '#d6b04a', 5);
  }

  private notes(at: THREE.Vector3, n: number, gap: number): void {
    for (let i = 0; i < n; i++) {
      const p = at.clone().add(a1.set(rnd(-0.3, 0.3), rnd(0, 0.3), rnd(-0.3, 0.3)));
      this.fx.soon(i * gap, () => this.stuff.toss('note', p, a1.set(rnd(-0.8, 0.8), rnd(1.3, 2.3), rnd(-0.8, 0.8)), { color: tint.setHSL(Math.random(), 0.85, 0.58), size: this.big * rnd(0.24, 0.34), life: rnd(1.1, 1.7) }));
    }
  }

  private billiards(h: Hit): void {
    this.burst(h, 'ball', (h.part.hits === 0 ? 8 : 3) * h.hard, 2.6, 2, 2.6, BALLS, 1.15);
    for (let i = 0; i < 3; i++) this.fx.chip(h.at, a1.copy(h.out).multiplyScalar(2).add(a2.set(rnd(-1, 1), rnd(1, 3), rnd(-1, 1))), 0.05, 0.006, 0.04, '#2c7a4a', 1.8);
  }

  /** It plays two seconds of what the whole valley listens to, until it has had enough. */
  private tune(h: Hit): void {
    const { at, part } = h;
    if (part.hits < 3) this.say('on-radio', at, 0.9, [1, 1.12, 0.8][part.hits], 1.6);
    else if (part.hits === 3) this.say('zap', at, 0.5, 0.8);
  }

  private radio(h: Hit): void {
    this.fx.sparks(h.at, h.out, Math.ceil(9 * h.n), 2, 8, 0.9, '#9fe4ff', 9, 0.018, 0.5);
    if (h.part.hits < 3) this.notes(h.at, Math.ceil(7 * h.n), 0.3);
    else this.fx.smoke(h.at, 0.35, 0.3, 0.3);
  }

  private pans(h: Hit): void {
    this.fx.sparks(h.at, h.out, Math.ceil(9 * h.n), 3, 9, 0.8, '#ffc070', 8, 0.018, 0.5);
    this.burst(h, 'pan', (h.part.hits === 0 ? 2.4 : 1) * h.hard, 2.4, 1.4, 3.4, ['#b9683a', '#4a4c50', '#9da2a8'], 1);
  }

  /** The inside is still cold. */
  private fridge(h: Hit): void {
    const n = Math.round(9 * h.n);
    tint.set('#e6f3fa').multiplyScalar(h.light);
    for (let i = 0; i < n; i++) this.fx.put(h.at, a1.copy(h.out).multiplyScalar(rnd(0.5, 1.6)).setY(rnd(-0.3, 0.2)), { life: rnd(0.9, 1.7), wait: rnd(0, 0.5), size: 0.3, grow: 0.8, color: tint, alpha: 0.34, film: Film.Puff, from: 0.1, drag: 1.8, gravity: 0.5 });
    this.burst(h, 'ball', (h.part.hits === 0 ? 5 : 2) * h.hard, 2.6, 1.4, 2.8, FOOD, 1.2);
    this.splash(h, ['#fbfaf4'], 9 * h.hard);
  }

  private safe(h: Hit): void {
    this.fx.sparks(h.at, h.out, Math.ceil(16 * h.n), 4, 13, 0.7, '#ffcf80', 10, 0.02, 0.6);
    this.fx.put(h.at, null, { life: 0.28, size: 0.2, grow: 1.5, color: '#ffe2b0', bright: 1.6, light: 1, tile: Tile.Shock });
  }

  private brass(h: Hit): void {
    this.fx.sparks(h.at, h.out, Math.ceil(12 * h.n), 3, 12, 0.8, '#ffd060', 10, 0.019, 0.55);
    this.fx.star(h.at, 0.45, '#ffe9a0', 0.18);
  }

  private keys(h: Hit): void {
    this.burst(h, 'key', (h.part.hits === 0 ? 11 : 4) * h.hard, 2.6, 1.8, 3, TAGS, 1.7);
    this.glitter(h.at, Math.ceil(4 * h.n), 0.2, '#ffe9a0', 0.15);
  }

  private leaves(h: Hit): void {
    this.burst(h, 'feather', (h.part.hits === 0 ? 16 : 7) * h.hard, 3, 1.8, 2.8, ['#8fc24a', '#a9d45c', '#6fa83c', '#c9d866'], 1.25);
    for (let i = 0; i < 4; i++) this.fx.chip(h.at, a1.copy(h.out).multiplyScalar(1.6).add(a2.set(rnd(-1.2, 1.2), rnd(0.6, 2.6), rnd(-1.2, 1.2))), rnd(0.015, 0.035), rnd(0.015, 0.03), rnd(0.015, 0.035), '#4a3626', 1.6);
  }

  private canvas(h: Hit): void {
    this.burst(h, 'box', 3 * h.hard, 1.8, 1, 1.4, ['#c79a3c', '#e0bb5c', '#8a6422'], new THREE.Vector3(0.028, 0.02, 0.13));
    this.burst(h, 'box', 4 * h.hard, 1.6, 1.1, 1.2, ['#6b4a33', '#38506b', '#8c7a55', '#7c3b34'], new THREE.Vector3(0.07, 0.004, 0.05));
    this.puff(h, h.at, h.out, 1, 0.3, '#c9bda6', 0.35);
  }

  private embers(h: Hit): void {
    this.fx.sparks(h.at, UP, Math.ceil(20 * h.n), 2, 8, 0.9, '#ff9a3c', 10, 0.022, 1.1);
    this.puff(h, h.at, h.out, 1, 0.4, '#6d6660', 0.4);
  }

  /** A hole in a can of fuel, and what comes out burns. */
  private fuel(h: Hit): void {
    const at = h.at.clone();
    const way = h.out.clone();
    this.fx.blink(at, '#ff9a4a', 9, 0.5);
    for (let i = 0; i < 15; i++) this.fx.soon(i * 0.055, () => this.fx.flame(at, a1.copy(way).multiplyScalar(6.4 * (1 - 0.045 * i)).setY(way.y * 3 + 0.8), 0.14 + 0.09 * Math.random()));
  }

  /** Like popcorn. */
  private ammo(h: Hit): void {
    const n = Math.round(4 + 3 * h.hard);
    const { at } = h;
    for (let i = 0; i < n; i++) {
      this.fx.soon(i * 0.075 + rnd(0, 0.05), () => {
        const p = a3.set(at.x + rnd(-0.25, 0.25), at.y + rnd(0, 0.2), at.z + rnd(-0.25, 0.25)).clone();
        this.fx.sparks(p, UP, Math.ceil(5 * h.n), 4, 13, 0.7, '#ffc070', 11, 0.02, 0.5);
        this.fx.put(p, null, { life: 0.06, size: 0.5, color: '#ffd9a0', bright: 7, light: 1, tile: Tile.Burst });
        this.fx.shell(p, a1.set(rnd(-2, 2), rnd(2.5, 5), rnd(-2, 2)), Math.random() < 0.3);
      });
    }
  }

  private wire(h: Hit): void {
    for (let i = 0; i < 2; i++) this.fx.arc(h.at, a3.set(h.at.x + rnd(-0.7, 0.7), h.at.y - rnd(0.2, 1), h.at.z + rnd(-0.7, 0.7)).clone(), '#9fd8ff', 0.1, 0.2, i * 0.12);
    this.fx.sparks(h.at, UP, Math.ceil(12 * h.n), 2, 8, 1.2, '#a8e4ff', 10, 0.02, 0.7);
  }

  /** Every one of them is tomato soup. */
  private tins(h: Hit): void {
    this.fx.sparks(h.at, h.out, Math.ceil(5 * h.n), 2, 8, 0.8, '#ffc27a', 7, 0.016, 0.4);
    if (h.piece.kind !== 'plates') this.splash(h, ['#d2391c', '#e4581f', '#c22d17'], 18 * h.hard);
  }

  /** Somebody has put bubble bath into the blue barrels. */
  private foam(h: Hit): void {
    const at = h.at.clone();
    const way = h.out.clone();
    tint.set('#ffffff').multiplyScalar(Math.min(1, 0.25 + h.light));
    const n = Math.round(16 * h.n);
    for (let i = 0; i < n; i++) {
      const k = 1 - 0.7 * (i / n);
      this.fx.put(at, a1.copy(way).multiplyScalar(rnd(3, 5) * k).add(a2.set(rnd(-0.4, 0.4), rnd(0, 0.8), rnd(-0.4, 0.4))), { life: rnd(0.8, 1.7), wait: (i / n) * 1.2, size: 0.14, grow: 0.32, color: tint, alpha: 0.85, film: Film.Puff, from: 0.05, drag: 1.6, gravity: 5, floor: this.fx.floor(at) + 0.02 });
    }
    bubbles(this.fx, at, Math.ceil(5 * h.n), 0.25);
  }

  private powder(h: Hit): void {
    this.steam(h);
    this.puff(h, h.at, h.out, 3, 0.45, '#f1f0ea', 0.6);
  }

  /** It runs out for a while, as sand does. */
  private sand(h: Hit): void {
    const at = h.at.clone();
    const way = h.out.clone();
    const floor = this.fx.floor(at) + 0.01;
    const n = Math.round(30 * h.n);
    tint.set('#d9bd85').multiplyScalar(Math.min(1, 0.2 + h.light));
    for (let i = 0; i < n; i++) this.fx.put(at, a1.copy(way).multiplyScalar(rnd(0.4, 1)).add(a2.set(rnd(-0.2, 0.2), rnd(-0.2, 0.2), rnd(-0.2, 0.2))), { life: 0.6, wait: (i / n) * 1.6, size: this.big * rnd(0.025, 0.055), color: tint, bright: 1, alpha: 0.95, light: 0.1, tile: Tile.Lump, streak: 0.03, gravity: 9.8, floor });
    this.puff(h, at, way, 2, 0.34, '#cdb182', 0.5);
  }

  /** Cold, of course. */
  private shower(h: Hit): void {
    const from = this.spot(h.piece, 0, 2.04, 0.3);
    const floor = h.piece.at.y + 0.1;
    const water = new THREE.Color('#cfe4ee').multiplyScalar(0.55 + 0.6 * h.light);
    const n = Math.round(120 * h.n);
    for (let i = 0; i < n; i++) this.fx.put(from, a1.set(rnd(-0.9, 0.9), rnd(-3, -1.6), rnd(-0.9, 0.9)), { life: 0.55, wait: (i / n) * 2.2, size: this.big * rnd(0.03, 0.055), color: water, bright: 1, alpha: 0.8, light: 0.25, tile: Tile.Lump, streak: 0.07, gravity: 9.8, floor });
  }

  private wood(h: Hit): void {
    const n = Math.ceil(4 * h.hard * h.n);
    for (let i = 0; i < n; i++) this.fx.chip(h.at, a1.copy(h.out).multiplyScalar(rnd(1, 4)).add(a2.set(rnd(-1.4, 1.4), rnd(0.6, 2.8), rnd(-1.4, 1.4))), 0.012, 0.014, rnd(0.06, 0.17), pick(['#c39a68', '#8a5c38', '#5b3a26']), 1.8);
    this.puff(h, h.at, h.out, 1, 0.3, '#a58763', 0.45);
  }

  private iron(h: Hit): void {
    this.fx.sparks(h.at, h.out, Math.ceil(9 * h.n), 3, 11, 0.8, '#ffc27a', 9, 0.018, 0.5);
  }

  /** Flakes of the paint that somebody polished every Sunday. */
  private shell(h: Hit): void {
    this.iron(h);
    const { house, row } = h.piece;
    const paint = house instanceof Yard ? house.paint(row) : '#b9b2a6';
    const n = Math.ceil(5 * h.hard * h.n);
    for (let i = 0; i < n; i++) this.fx.chip(h.at, a1.copy(h.out).multiplyScalar(rnd(1, 4)).add(a2.set(rnd(-1.6, 1.6), rnd(0.8, 3.2), rnd(-1.6, 1.6))), rnd(0.03, 0.07), 0.004, rnd(0.05, 0.1), i % 4 ? paint : '#4a4038', 2.2);
  }

  /** Blue glass, and a little of the light that was in it. */
  private sun(h: Hit): void {
    this.burst(h, 'shard', 12 * h.hard, 2.4, 1.6, 2, ['#16305e', '#24508c', '#0f1f3d', '#8fc4ea'], 1.4);
    this.fx.arc(h.at, a3.set(h.at.x + rnd(-1, 1), h.at.y - rnd(0, 0.5), h.at.z + rnd(-1, 1)).clone(), '#9fd8ff', 0.12, 0.2);
    this.fx.sparks(h.at, h.out, Math.ceil(10 * h.n), 2, 8, 1.2, '#a8e4ff', 9, 0.02, 0.6);
    this.fx.blink(h.at, '#9fd8ff', 5, 0.14);
  }
}

/** Where a straight line goes into a box and comes out of it, in its own measure. */
function span(p: THREE.Vector3, d: THREE.Vector3, min: THREE.Vector3, max: THREE.Vector3, long: number): [number, number] | null {
  let near = 0;
  let far = long;
  for (const k of ['x', 'y', 'z'] as const) {
    if (Math.abs(d[k]) < 1e-7) {
      if (p[k] < min[k] || p[k] > max[k]) return null;
      continue;
    }
    const a = (min[k] - p[k]) / d[k];
    const b = (max[k] - p[k]) / d[k];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return null;
  }
  return [near, far];
}
