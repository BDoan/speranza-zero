/**
 * Puts people together who all look different. One file holds bodies, heads, hair, hats and clothes
 * in shades of grey, all made for the same body (`tools/art/folk.py`). Every person takes a few
 * pieces from it, bends them to a body and face of their own and dyes them; the result is one mesh
 * with one material. Who wears what is decided in `look.ts`.
 */
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assets } from '../assets/loader';
import { EntityLight, entityShading } from '../world/materials';
import { Cover } from './worn';

/** Which colour of a person a corner takes, see `SLOTS` in `tools/art/folk_wear.py`. */
export type Slot =
  | 'plain' | 'top' | 'trim' | 'under' | 'bottom' | 'patch' | 'shoe' | 'sole' | 'hat' | 'band' | 'scarf' | 'skin' | 'limb' | 'hair'
  | 'beard' | 'brow' | 'scalp' | 'jaw' | 'palm' | 'tip' | 'strap' | 'metal' | 'accent' | 'lens' | 'over' | 'edge' | 'eye' | 'glow';

/** Prints woven into cloth, drawn with the second colour of the slot. The order is that of the layers made below. */
export const PRINTS = ['none', 'camo', 'stripes', 'thin', 'plaid', 'zigzag', 'dots', 'splash', 'digital', 'chevron', 'strands'] as const;
export type Print = (typeof PRINTS)[number];

/** Paint on a face. */
export const PAINTS = ['none', 'band', 'bars', 'half', 'chin', 'claw', 'skull', 'dots'] as const;
export type Paint = (typeof PAINTS)[number];

/** Everything the wardrobe needs to know to make one person. */
export interface Dress {
  /** Whole-body shapes and how much of each; the lifter's own body is all zeros. */
  body: Record<string, number>;
  /** Shapes of the face. */
  face: Record<string, number>;
  /** 1 = as tall as the lifter. */
  size: number;
  pieces: string[];
  /** Which of the skins, by its name. */
  skin: string;
  dyes: Partial<Record<Slot, string>>;
  prints?: Partial<Record<Slot, Print>>;
  /** Shadow of a shaved head and of a beard, 0..1. */
  scalp: number;
  jaw: number;
  paint?: { kind: Paint; color: string };
  /** Shirt inside the trousers. */
  tucked?: boolean;
  /** Goggles pushed up on the forehead. */
  raised?: boolean;
  /** A helmet from the gear lies over the hair, a vest over the chest. */
  helmet?: boolean;
  vest?: boolean;
  /** Shin guards, which need tight trousers under them. */
  guards?: boolean;
  /** Dust and mud from the ground up, 0..1. */
  dirt?: number;
}

interface Piece {
  name: string;
  first: number;
  count: number;
  start: number;
  triangles: number;
  /** What can lie over it, one bit each. */
  under?: string[];
  /** Hard things are only stretched and moved as a whole. */
  fit?: number;
  /** Head and eyes: the first of their own guides. */
  guide?: number;
  ready?: Ready;
}

/** What is worked out once per piece. */
interface Ready {
  /** Guides that every point listens to, and how much. */
  near: Uint16Array;
  share: Float32Array;
  many: number;
  /** Points at the same place, split only by a seam in the picture. */
  weld: Uint16Array;
  welds: number;
  /** Normals of the untouched triangles, per weld. */
  flat: Float32Array;
}

interface Table {
  rows: number;
  stride: number;
  columns: number;
  type: 'int8' | 'uint8' | 'int16' | 'uint16' | 'uint32';
  mode: 'ATTRIBUTES' | 'TRIANGLES';
  at: number;
  size: number;
}

interface Meta {
  step: number;
  tuck: number;
  slots: Slot[];
  skins: string[];
  tones: number[][];
  hair: string[];
  joints: string[];
  parents: number[];
  bind: number[][];
  turns: number[][];
  shapes: { basis: [string, number][]; details: [string, number][]; body: number; head: number; eyes: number; head_follow: number[]; eyes_follow: number[] };
  pieces: Piece[];
  streams: Record<string, Table>;
}

interface Folk {
  meta: Meta;
  piece: Map<string, Piece>;
  place: Int16Array;
  normal: Int8Array;
  uv: Uint16Array;
  joint: Uint8Array;
  weight: Uint8Array;
  tuck: Int8Array;
  slot: Uint8Array;
  index: Uint32Array;
  guide: Int16Array;
  guideJoint: Uint8Array;
  guideWeight: Uint8Array;
  basis: Int8Array;
  shift: Int16Array;
  detail: Int8Array;
  /** 0 trunk, 1 and 2 arms, 3 and 4 legs, per joint. */
  limb: Uint8Array;
  pictures: { map: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture; faces: THREE.Texture; prints: THREE.DataArrayTexture };
}

let folk: Folk | null = null;

const KINDS = { int8: Int8Array, uint8: Uint8Array, int16: Int16Array, uint16: Uint16Array, uint32: Uint32Array };

export async function loadWardrobe(): Promise<void> {
  if (folk) return;
  const [file, map, normal, orm, faces] = await Promise.all([
    assets.binary('people/folk.bin'),
    assets.texture('people/folk.webp', { srgb: true, aniso: 4 }),
    assets.texture('people/folk_n.webp', { aniso: 2 }),
    assets.texture('people/folk_orm.webp'),
    assets.texture('people/faces.webp', { srgb: true, aniso: 4 }),
    MeshoptDecoder.ready
  ]);
  const long = new DataView(file).getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 8, long))) as Meta;
  const read = <T>(name: string): T => {
    const s = meta.streams[name];
    const out = new Uint8Array(s.rows * s.stride);
    MeshoptDecoder.decodeGltfBuffer(out, s.rows, s.stride, new Uint8Array(file, 8 + long + s.at, s.size), s.mode, 'NONE');
    return new KINDS[s.type](out.buffer) as unknown as T;
  };
  folk = {
    meta,
    piece: new Map(meta.pieces.map((p) => [p.name, p])),
    place: read('place'),
    normal: read('normal'),
    uv: read('uv'),
    joint: read('joint'),
    weight: read('weight'),
    tuck: read('tuck'),
    slot: read('slot'),
    index: read('index'),
    guide: read('guide'),
    guideJoint: read('guide_joint'),
    guideWeight: read('guide_weight'),
    basis: read('basis'),
    shift: read('shift'),
    detail: read('detail'),
    limb: Uint8Array.from(meta.joints, limbOf),
    pictures: { map, normal, orm, faces, prints: prints() }
  };
}

/** Names of everything there is to choose from. */
export function wardrobe(): { pieces: string[]; hair: string[]; skins: string[]; body: string[]; face: string[] } {
  const m = folk!.meta;
  return { pieces: m.pieces.map((p) => p.name), hair: m.hair, skins: m.skins, body: m.shapes.basis.map((b) => b[0]), face: m.shapes.details.map((b) => b[0]) };
}

const ARMS = /^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_/;
const LEGS = /^(thigh|calf|foot|ball)_/;

function limbOf(joint: string): number {
  const k = ARMS.test(joint) ? 1 : LEGS.test(joint) ? 3 : 0;
  return k && joint.endsWith('_r') ? k + 1 : k;
}

// ------------------------------------------------------------------ a body

/** One body: where its joints are, and how far its skin moves besides. */
export class Figure {
  /** Joints of the resting body, in the order of the file. */
  public readonly joints: Float32Array;
  private shift: Float32Array;
  private left: Float32Array;

  constructor(
    body: Record<string, number>,
    face: Record<string, number>,
    public readonly size: number
  ) {
    const { meta, shift, basis, detail } = folk!;
    const s = meta.shapes;
    const J = meta.joints.length;
    const G = s.body + s.head + s.eyes;
    this.shift = new Float32Array(J * 3);
    this.left = new Float32Array(G * 3);
    s.basis.forEach(([name, step], n) => {
      const c = body[name];
      if (!c) return;
      for (let i = 0; i < J; i++) for (let a = 0; a < 3; a++) this.shift[i * 3 + a] += shift[(n * J + i) * 4 + a] * meta.step * c;
      for (let i = 0; i < G; i++) for (let a = 0; a < 3; a++) this.left[i * 3 + a] += basis[(n * G + i) * 4 + a] * step * c;
    });
    const D = s.head + s.eyes;
    s.details.forEach(([name, step], n) => {
      const c = face[name];
      if (!c) return;
      for (let i = 0; i < D; i++) for (let a = 0; a < 3; a++) this.left[(s.body + i) * 3 + a] += detail[(n * D + i) * 4 + a] * step * c;
    });
    this.joints = new Float32Array(J * 3);
    for (let i = 0; i < J; i++) for (let a = 0; a < 3; a++) this.joints[i * 3 + a] = (meta.bind[i][a] + this.shift[i * 3 + a]) * size;
  }

  /** How long the legs are compared to the lifter's. */
  public get legs(): number {
    const i = folk!.meta.joints.indexOf('pelvis');
    return this.joints[i * 3 + 1] / folk!.meta.bind[i][1];
  }

  /** How far the whole body was moved up. */
  public up = 0;

  /** Lets the lowest point of the soles stand on the ground. */
  public lift(by: number): void {
    this.up = by;
    for (let i = 1; i < this.joints.length; i += 3) this.joints[i] += by;
  }

  /**
   * Moves points of the lifter's body to this one, not yet scaled to its size. `near` and `share` say
   * which guides on the skin a point listens to.
   */
  public bend(from: Float32Array, joint: ArrayLike<number>, weight: ArrayLike<number>, one: number, near: Uint16Array, share: Float32Array, many: number): Float32Array {
    const out = new Float32Array(from.length);
    const { shift, left } = this;
    for (let i = 0, n = from.length / 3; i < n; i++) {
      let x = from[i * 3];
      let y = from[i * 3 + 1];
      let z = from[i * 3 + 2];
      for (let k = 0; k < 4; k++) {
        const w = weight[i * 4 + k] / one;
        if (!w) continue;
        const j = joint[i * 4 + k] * 3;
        x += w * shift[j];
        y += w * shift[j + 1];
        z += w * shift[j + 2];
      }
      for (let k = 0; k < many; k++) {
        const w = share[i * many + k];
        const g = near[i * many + k] * 3;
        x += w * left[g];
        y += w * left[g + 1];
        z += w * left[g + 2];
      }
      out[i * 3] = x;
      out[i * 3 + 1] = y;
      out[i * 3 + 2] = z;
    }
    return out;
  }
}

const NEAR = 6;
const SOFT = 0.025 ** 2;

/** The six closest guides of every point. An arm never listens to the other arm or a leg. */
function follow(points: Float32Array, limbs: Uint8Array): { near: Uint16Array; share: Float32Array } {
  const { guide, meta } = folk!;
  const G = meta.shapes.body + meta.shapes.head;
  const n = points.length / 3;
  const near = new Uint16Array(n * NEAR);
  const share = new Float32Array(n * NEAR);
  const gx = new Float32Array(G);
  const gy = new Float32Array(G);
  const gz = new Float32Array(G);
  // Sorted by height, so that only the guides next to a point have to be looked at.
  const order = Array.from({ length: G }, (_, i) => i).sort((a, b) => guide[a * 4 + 1] - guide[b * 4 + 1]);
  order.forEach((g, i) => {
    gx[i] = guide[g * 4] * meta.step;
    gy[i] = guide[g * 4 + 1] * meta.step;
    gz[i] = guide[g * 4 + 2] * meta.step;
  });
  const best = new Float32Array(NEAR);
  const who = new Int32Array(NEAR);
  for (let i = 0; i < n; i++) {
    const x = points[i * 3];
    const y = points[i * 3 + 1];
    const z = points[i * 3 + 2];
    const l = limbs[i];
    let lo = 0;
    let hi = G;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (gy[m] < y) lo = m + 1;
      else hi = m;
    }
    best.fill(1e9);
    who.fill(0);
    const look = (g: number) => {
      const o = guide[order[g] * 4 + 3];
      if (l && o && l !== o) return;
      const d = (gx[g] - x) ** 2 + (gy[g] - y) ** 2 + (gz[g] - z) ** 2;
      if (d >= best[NEAR - 1]) return;
      let k = NEAR - 1;
      while (k > 0 && best[k - 1] > d) {
        best[k] = best[k - 1];
        who[k] = who[k - 1];
        k--;
      }
      best[k] = d;
      who[k] = order[g];
    };
    let up = lo;
    let down = lo - 1;
    while (up < G || down >= 0) {
      const a = up < G ? (gy[up] - y) ** 2 : 1e9;
      const b = down >= 0 ? (gy[down] - y) ** 2 : 1e9;
      if (Math.min(a, b) >= best[NEAR - 1]) break;
      if (a < b) look(up++);
      else look(down--);
    }
    let sum = 0;
    for (let k = 0; k < NEAR; k++) sum += 1 / (best[k] + SOFT);
    for (let k = 0; k < NEAR; k++) {
      near[i * NEAR + k] = who[k];
      share[i * NEAR + k] = 1 / (best[k] + SOFT) / sum;
    }
  }
  return { near, share };
}

/** Which points share a place, and how many places there are. */
function welds(points: Float32Array, step: number): { weld: Uint16Array; count: number } {
  const seen = new Map<string, number>();
  const weld = new Uint16Array(points.length / 3);
  for (let i = 0; i < weld.length; i++) {
    const key = `${Math.round(points[i * 3] / step)},${Math.round(points[i * 3 + 1] / step)},${Math.round(points[i * 3 + 2] / step)}`;
    let w = seen.get(key);
    if (w === undefined) seen.set(key, (w = seen.size));
    weld[i] = w;
  }
  return { weld, count: seen.size };
}

/** Normals of all triangles gathered at the welded points, of unit length. */
function facing(p: Float32Array, index: ArrayLike<number>, from: number, to: number, weld: Uint16Array, count: number): Float32Array {
  const out = new Float32Array(count * 3);
  for (let i = from; i < to; i += 3) {
    const a = index[i] * 3;
    const b = index[i + 1] * 3;
    const c = index[i + 2] * 3;
    const ux = p[b] - p[a];
    const uy = p[b + 1] - p[a + 1];
    const uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a];
    const vy = p[c + 1] - p[a + 1];
    const vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    for (const q of [a, b, c]) {
      const w = weld[q / 3] * 3;
      out[w] += x;
      out[w + 1] += y;
      out[w + 2] += z;
    }
  }
  for (let i = 0; i < count * 3; i += 3) {
    const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1;
    out[i] /= l;
    out[i + 1] /= l;
    out[i + 2] /= l;
  }
  return out;
}

function placeOf(p: Piece): Float32Array {
  const { place, meta } = folk!;
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) for (let a = 0; a < 3; a++) out[i * 3 + a] = place[(p.first + i) * 4 + a] * meta.step;
  return out;
}

function prepare(p: Piece): Ready {
  if (p.ready) return p.ready;
  const f = folk!;
  const at = placeOf(p);
  const { weld, count } = welds(at, f.meta.step);
  const flat = facing(at, f.index, p.start * 3, (p.start + p.triangles) * 3, weld, count);
  if (p.guide !== undefined) {
    // Head and eyes have a guide for each of their points.
    const own = p.name === 'head' ? f.meta.shapes.head_follow : f.meta.shapes.eyes_follow;
    p.ready = { near: Uint16Array.from(own, (g) => (p.name === 'head' ? f.meta.shapes.body : 0) + g + (p.name === 'eyes' ? f.meta.shapes.body : 0)), share: new Float32Array(p.count).fill(1), many: 1, weld, welds: count, flat };
    return p.ready;
  }
  const limbs = new Uint8Array(p.count);
  for (let i = 0; i < p.count; i++) limbs[i] = f.limb[f.joint[(p.first + i) * 4]];
  p.ready = { ...follow(at, limbs), many: NEAR, weld, welds: count, flat };
  return p.ready;
}

/** Straightens a bent hard thing, all points or these: the stretch and shift per axis that come closest to where they went. */
function straighten(from: Float32Array, to: Float32Array, part?: number[], low = 0.86, high = 1.2): void {
  const n = part?.length ?? from.length / 3;
  for (let a = 0; a < 3; a++) {
    let sx = 0;
    let sy = 0;
    let xx = 0;
    let xy = 0;
    for (let k = 0; k < n; k++) {
      const i = (part ? part[k] : k) * 3 + a;
      sx += from[i];
      sy += to[i];
      xx += from[i] * from[i];
      xy += from[i] * to[i];
    }
    const spread = xx - (sx * sx) / n;
    const s = spread > 1e-9 ? Math.min(high, Math.max(low, (xy - (sx * sy) / n) / spread)) : 1;
    const o = (sy - s * sx) / n;
    for (let k = 0; k < n; k++) {
      const i = (part ? part[k] : k) * 3 + a;
      to[i] = from[i] * s + o;
    }
  }
}

/**
 * Goggles on a forehead have been moved point by point. Now rubber, rim and glass of each eye go together, as far as the
 * front of them has to; what lies deeper stays in the hair.
 */
function cups(from: Float32Array, to: Float32Array, all: number[][]): void {
  const by = (i: number) => [0, 1, 2].map((c) => to[i * 3 + c] - from[i * 3 + c]);
  const out = (i: number) => from[i * 3 + 1] * Math.sin(UP) + from[i * 3 + 2] * Math.cos(UP);
  // A strap is no such thing.
  const hard = all.filter((part) => !part.some((i) => Math.abs(from[i * 3] - from[part[0] * 3]) > 0.09));
  const side = (part: number[]) => Math.round(part.reduce((s, i) => s + from[i * 3], 0) / part.length / 0.03);
  const moved = [-1, 1].map((s) => {
    const eye = hard.filter((part) => Math.sign(side(part)) === s).flat();
    const front = Math.max(...eye.map(out)) - 0.006;
    return eye.filter((i) => out(i) > front).map(by).reduce((a, b) => (Math.hypot(...b) > Math.hypot(...a) ? b : a), [0, 0, 0]);
  });
  const middle = moved[0].map((v, c) => (v + moved[1][c]) / 2);
  for (const part of hard) {
    const s = side(part);
    const go = s ? moved[s < 0 ? 0 : 1] : middle;
    for (const i of part) for (let c = 0; c < 3; c++) to[i * 3 + c] = from[i * 3 + c] + go[c];
  }
}

// ------------------------------------------------------------------ a person

export const TOPS = ['jacket', 'shirt', 'tee', 'tank', 'jumper', 'parka', 'boiler', 'coat', 'robe', 'dungarees', 'tails', 'tunic'];
const LEGS_ = ['jeans', 'cargo', 'breeches', 'slim', 'shorts'];
/** Trousers that are stuck into the boots. All others fall over them. */
const TIGHT = ['breeches'];
/** Skirts swing open: what they cover is still drawn. */
const SKIRTS = ['coat', 'robe', 'tails'];
/** How far down the long ones reach: metres. */
const HEM = 0.4;
export const hemOf = (d: Dress): number | undefined => (d.pieces.some((p) => p === 'coat' || p === 'robe') ? HEM : undefined);
/** Pieces whose print lies round a wider body than a shirt's. */
const WIDE: Record<string, number> = { poncho: 0.3, cloak: 0.28, robe: 0.2, coat: 0.2, parka: 0.2 };
/** What sits on the front of the face is pushed forward, not sideways. */
const FRONT = ['glasses', 'goggles', 'visor', 'patch', 'respirator', 'mask', 'monocle', 'handlebar'];
/** Hair that is combed back; all other hair falls from the crown. */
const COMBED = new Set(['slick', 'quiff', 'mohawk', 'bun', 'pony']);
export const BEARDS = ['beard', 'longbeard', 'moustache', 'goatee', 'handlebar'];
/** What has to stay outside of which other pieces, and by how much, in the order it is put on. */
const OUTSIDE: [string, string[], number][] = [
  ['boots', TIGHT, 0.005], ...['jeans', 'cargo', 'slim'].map((n): [string, string[], number] => [n, ['boots'], n === 'slim' ? 0.006 : 0.009]), ['shafts', [...LEGS_, 'boiler', 'dungarees', 'boots'], 0.005], ...['jacket', 'shirt', 'coat', 'robe'].map((n): [string, string[], number] => [n, ['chest'], 0.008]),
  ['puffer', TOPS, 0.004], ['poncho', TOPS, 0.01], ['cloak', TOPS, 0.01], ['kerchief', ['head', 'hair'], 0.004],
  ['glasses', ['head'], 0.002], ['goggles', ['head', 'hats'], 0.004], ['visor', ['head', 'hats'], 0.004], ['patch', ['head'], 0.003],
  ['mask', ['head'], 0.003], ['respirator', ['head'], 0.002], ['headset', ['head', 'hats'], 0.005], ['monocle', ['head'], 0.002], ['handlebar', ['head'], 0.001],
  ['bowtie', ['head'], 0.003], ['tails', ['head', 'bowtie'], 0.005], ['keys', [...TOPS, ...LEGS_], 0.006], ['suitcase', TOPS, 0.004],
  ['scarf', [...TOPS, 'puffer', 'cloak', 'poncho'], 0.005], ['scarf', ['coat', 'robe', 'parka'], 0.014], ['shemagh', [...TOPS, 'puffer', 'cloak', 'poncho'], 0.006],
  ['satchel', [...TOPS, 'chest', 'puffer', 'cloak', 'poncho', 'scarf'], 0.006], ['pouches', [...TOPS, ...LEGS_], 0.004], ['bedroll', [...TOPS, 'puffer', 'cloak'], 0.004],
  ['armband', [...TOPS, 'poncho'], 0.004], ['armband', ['parka', 'coat', 'jumper', 'tails', 'tunic'], 0.012], ['armband', ['robe'], 0.02]
];
export const HATS = ['beanie', 'cap', 'flyer', 'kerchief', 'balaclava', 'bucket', 'brim', 'tophat', 'bell', 'pillbox'];
/** What nobody can see any more under gear that covers this. Hair is up to the file, see `meta.hair`. */
const COVERED: Record<Cover, string[]> = {
  hair: ['kerchief', 'beanie'], hat: HATS, hood: ['balaclava'], goggles: ['goggles', 'glasses', 'visor', 'patch', 'monocle'], mask: ['mask', 'respirator'], scarf: ['scarf', 'shemagh'],
  face: ['goatee', 'moustache', 'handlebar', 'beard', 'longbeard', 'mask', 'respirator']
};

/** Numbers above the prints: cloth in the colour of the mark, and a light of that colour. */
const MARK = 250;
const GLOW = 255;

export interface Made {
  geometry: THREE.BufferGeometry;
  figure: Figure;
  /** The outside of the clothes, for the gear that goes over them. */
  ground: Ground;
}

const byte = (c: THREE.Color, out: number[]) => {
  const h = c.getHex(THREE.SRGBColorSpace);
  out[0] = h >> 16;
  out[1] = (h >> 8) & 255;
  out[2] = h & 255;
};

/**
 * The clothes that are left to see under gear. A helmet takes the place of a hat, presses the hair flat, and the goggles come
 * down from the forehead. `guards`: there is something over the shins, and no room for the legs of boots.
 */
export function beneath(d: Dress, covers: Set<Cover>, helmet: boolean, vest: boolean, guards = false): Dress {
  const gone = new Set([...covers].flatMap((c) => (c === 'hair' ? [...folk!.meta.hair, ...COVERED.hair] : COVERED[c])));
  if (helmet) HATS.forEach((h) => gone.add(h));
  if (guards) gone.add('shafts');
  return { ...d, helmet, vest, guards, raised: d.raised && !helmet, pieces: d.pieces.filter((p) => !gone.has(p)) };
}

/** Clothes that are being cut before anybody asks for them. */
const ahead = new Map<string, { work: Generator<void, Made>; made?: Made }>();

/** Works on these clothes for about `ms` milliseconds, to have them later. Says whether they are done. */
export function cutAhead(d: Dress, ms: number): boolean {
  const key = JSON.stringify(d);
  let job = ahead.get(key);
  if (!job) {
    if (ahead.size > 5) ahead.clear();
    ahead.set(key, (job = { work: cut(d) }));
  }
  const end = performance.now() + ms;
  while (!job.made && performance.now() < end) {
    const r = job.work.next();
    if (r.done) job.made = r.value;
  }
  return !!job.made;
}

/** One person's clothes, body and head as a single mesh, in the resting pose. */
export function tailor(d: Dress): Made {
  const key = JSON.stringify(d);
  const job = ahead.get(key);
  ahead.delete(key);
  if (job?.made) return job.made;
  const work = job?.work ?? cut(d);
  for (;;) {
    const r = work.next();
    if (r.done) return r.value;
  }
}

/** Stops after every piece, so that the work can be spread over several pictures. */
function* cut(d: Dress): Generator<void, Made> {
  const f = folk!;
  const { meta } = f;
  const figure = new Figure(d.body, d.face, d.size);
  const list = ['head', 'eyes', ...new Set(d.pieces)].map((n) => f.piece.get(n)).filter((p): p is Piece => !!p);
  const worn = new Set(d.pieces);
  const hairs = new Set(meta.hair);
  const over = (p: Piece, o: string) => {
    if (o === 'waist') return !!d.tucked;
    if (o === 'beanie' && d.helmet) return true;
    return worn.has(o) && !(d.tucked && LEGS_.includes(p.name) && ['shirt', 'tee', 'tank', 'jumper'].includes(o));
  };
  const points = list.reduce((s, p) => s + p.count, 0);
  const corners = list.reduce((s, p) => s + p.triangles * 3, 0);

  // First every piece takes the shape of the body, then the outer ones are laid over the inner ones.
  const shaped = new Map<string, Shaped>();
  for (const p of list) {
    const r = prepare(p);
    const at = placeOf(p);
    const joint = f.joint.subarray(p.first * 4, (p.first + p.count) * 4);
    const weight = f.weight.subarray(p.first * 4, (p.first + p.count) * 4);
    let hide = 0;
    let shut = 0;
    p.under?.forEach((n, k) => {
      if (!over(p, n)) return;
      hide |= 1 << k;
      // Hair is pressed flat up to a finger's width beside the hat, where it can still be seen.
      if (!(LEGS_.includes(p.name) && SKIRTS.includes(n)) && !hairs.has(p.name)) shut |= 1 << k;
    });
    const gone = new Uint8Array(p.count);
    const rest = new Float32Array(at);
    // The ends of a scarf are stuck into the vest.
    if (d.vest && p.name === 'scarf') for (let i = 0; i < p.count; i++) if (at[i * 3 + 1] < 1.43) gone[i] = 2;
    if (hide)
      for (let i = 0; i < p.count; i++) {
        const bits = f.place[(p.first + i) * 4 + 3];
        if (!(bits & hide)) continue;
        gone[i] = bits & shut ? 2 : 1;
        for (let a = 0; a < 3; a++) at[i * 3 + a] += f.tuck[(p.first + i) * 4 + a] * meta.tuck;
      }
    const to = figure.bend(at, joint, weight, 255, r.near, r.share, r.many);
    if (p.fit) straighten(at, to);
    if (p.name === 'goggles' && d.raised) push(to);
    shaped.set(p.name, { piece: p, ready: r, rest, to, gone, joint, weight });
    yield;
  }
  for (const [name, below, gap] of OUTSIDE) {
    const s = shaped.get(name);
    if (!s || (d.guards && name === 'cargo')) continue;
    const ground = new Ground();
    for (const n of below.flatMap((x) => (x === 'hats' ? HATS.concat(meta.hair) : x === 'hair' ? meta.hair : [x]))) {
      const b = shaped.get(n);
      if (b && n !== name) ground.add(b.to, facing(b.to, f.index, b.piece.start * 3, (b.piece.start + b.piece.triangles) * 3, b.ready.weld, b.ready.welds), b.ready.weld, b.gone);
    }
    const before = name === 'goggles' && d.raised ? s.to.slice() : null;
    ground.raise(s.to, f.index, s.piece.start * 3, (s.piece.start + s.piece.triangles) * 3, s.ready.weld, s.ready.welds, gap, FRONT.includes(name));
    if (before) cups(before, s.to, parts(s.ready.weld, s.ready.welds, f.index.subarray(s.piece.start * 3, (s.piece.start + s.piece.triangles) * 3)));
    yield;
  }
  // The legs of boots have spread the trousers that fall over them. Nobody sees them in there.
  const boots = shaped.get('boots');
  const wide = ['jeans', 'cargo', 'slim'].map((n) => shaped.get(n)).find((s) => s);
  if (boots && wide) {
    const hem = wide.rest.reduce((low, v, i) => (i % 3 === 1 && v < low ? v : low), 9) + 0.012;
    for (let i = 0; i < boots.gone.length; i++) if (boots.rest[i * 3 + 1] > hem) boots.gone[i] = 2;
  }

  const ground = new Ground();
  for (const s of shaped.values()) {
    if (meta.hair.includes(s.piece.name) || ['eyes', 'armband'].includes(s.piece.name)) continue;
    ground.add(s.to, facing(s.to, f.index, s.piece.start * 3, (s.piece.start + s.piece.triangles) * 3, s.ready.weld, s.ready.welds), s.ready.weld, s.gone);
    yield;
  }

  const position = new Float32Array(points * 3);
  const normal = new Int8Array(points * 4);
  const uv = new Uint16Array(points * 2);
  const cloth = new Int16Array(points * 4);
  const skinIndex = new Uint8Array(points * 4);
  const skinWeight = new Uint8Array(points * 4);
  const dye1 = new Uint8Array(points * 4);
  const dye2 = new Uint8Array(points * 4);
  const index = new Uint16Array(corners);
  let used = 0;
  let o = 0;

  const skin = Math.max(0, meta.skins.indexOf(d.skin));
  const cell = [skin % 4, Math.floor(skin / 4)];
  const colors = dyes(d, meta, skin);
  const accent = meta.slots.indexOf('accent');
  const shoulder = meta.joints.indexOf('upperarm_l');
  const wrist = meta.joints.indexOf('hand_l');
  const [ax, ay, az] = meta.bind[shoulder];
  const [bx, by, bz] = meta.bind[wrist];
  const al = Math.hypot(bx - ax, by - ay, bz - az);

  for (const { piece: p, ready: r, rest: at, to, gone, joint, weight } of shaped.values()) {
    const flat = facing(to, f.index, p.start * 3, (p.start + p.triangles) * 3, r.weld, r.welds);

    const face = p.guide !== undefined;
    const eyes = p.name === 'eyes';
    const round = WIDE[p.name] ?? 0.155;
    const hairy = meta.hair.includes(p.name) || BEARDS.includes(p.name);
    for (let i = 0; i < p.count; i++) {
      const s = p.first + i;
      const v = o + i;
      for (let a = 0; a < 3; a++) position[v * 3 + a] = to[i * 3 + a] * d.size;
      const w = r.weld[i] * 3;
      let nx = f.normal[s * 4] / 127 + flat[w] - r.flat[w];
      let ny = f.normal[s * 4 + 1] / 127 + flat[w + 1] - r.flat[w + 1];
      let nz = f.normal[s * 4 + 2] / 127 + flat[w + 2] - r.flat[w + 2];
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
      normal[v * 4] = nx * 127;
      normal[v * 4 + 1] = ny * 127;
      normal[v * 4 + 2] = nz * 127;
      if (face) {
        uv[v * 2] = ((eyes ? 3 : cell[0]) * 65535 + f.uv[s * 2]) / 4;
        uv[v * 2 + 1] = ((eyes ? 3 : cell[1]) * 65535 + f.uv[s * 2 + 1]) / 4;
        // Where paint goes: the place on the resting head.
        cloth[v * 4] = clamp16(at[i * 3] / 0.25);
        cloth[v * 4 + 1] = clamp16((at[i * 3 + 1] - 1.6) / 0.25);
        cloth[v * 4 + 2] = eyes ? 16384 : 32767;
      } else {
        uv[v * 2] = f.uv[s * 2];
        uv[v * 2 + 1] = f.uv[s * 2 + 1];
        // Where a print lies: round the body and up, or round the sleeve and along it.
        const x = at[i * 3];
        const y = at[i * 3 + 1];
        const z = at[i * 3 + 2];
        let arm = 0;
        for (let k = 0; k < 4; k++) if (f.limb[joint[i * 4 + k]] % 3 && f.limb[joint[i * 4 + k]] < 3) arm += weight[i * 4 + k] / 255;
        const turn = Math.abs(Math.atan2(x, z - 0.015));
        let pu = turn * round;
        let pv = y + (colors.tilt ? Math.sign(x) * Math.sin(turn) * 0.09 : 0);
        if (hairy) {
          // Strands run from the forehead to the back, or down from the crown: then the picture works out which way that is.
          const combed = COMBED.has(p.name);
          pu = combed ? (Math.abs(x) + y * 0.9) * 4.5 : x;
          pv = combed ? z : y - 1.2;
          if (!combed) cloth[v * 4 + 2] = clamp16((-z - 1) / 2);
        } else if (arm > 0) {
          const e = Math.abs(x) - ax;
          const along = (e * (bx - ax) + (y - ay) * (by - ay) + (z - az) * (bz - az)) / al;
          const side = Math.abs(Math.atan2(z - az, y - ay - ((by - ay) / al) * along + 1e-4));
          pu += (side * 0.055 - pu) * arm;
          pv += (1.42 - along - pv) * arm;
        }
        cloth[v * 4] = clamp16(pu / 2);
        cloth[v * 4 + 1] = clamp16(pv / 2);
      }
      cloth[v * 4 + 3] = gone[i] ? 13000 : 32767;
      for (let k = 0; k < 4; k++) {
        skinIndex[v * 4 + k] = joint[i * 4 + k];
        skinWeight[v * 4 + k] = weight[i * 4 + k];
      }
      const a = colors.slot[f.slot[s * 4]];
      const b = colors.slot[f.slot[s * 4 + 1]];
      dye1[v * 4] = a[0];
      dye1[v * 4 + 1] = a[1];
      dye1[v * 4 + 2] = a[2];
      dye1[v * 4 + 3] = f.slot[s * 4 + 3] ? GLOW : f.slot[s * 4] === accent && p.name === 'armband' ? MARK : f.slot[s * 4 + 2] || hairy ? a[3] : 0;
      // A print is drawn in the slot's own second colour.
      const c = !face && dye1[v * 4 + 3] && dye1[v * 4 + 3] < MARK ? a : null;
      dye2[v * 4] = c ? c[4] : b[0];
      dye2[v * 4 + 1] = c ? c[5] : b[1];
      dye2[v * 4 + 2] = c ? c[6] : b[2];
      dye2[v * 4 + 3] = face ? b[7] : 255 * (1 - loose(p.name, at[i * 3 + 1], at[i * 3 + 2]));
    }
    for (let i = p.start * 3; i < (p.start + p.triangles) * 3; i += 3) {
      const a = f.index[i];
      const b = f.index[i + 1];
      const c = f.index[i + 2];
      if (gone[a] === 2 && gone[b] === 2 && gone[c] === 2) continue;
      index[used++] = o + a;
      index[used++] = o + b;
      index[used++] = o + c;
    }
    o += p.count;
    yield;
  }

  // Everybody stands on their soles.
  let low = 1;
  for (let i = 1; i < position.length; i += 3) low = Math.min(low, position[i]);
  for (let i = 1; i < position.length; i += 3) position[i] -= low;
  figure.lift(-low);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
  g.setAttribute('cloth', new THREE.BufferAttribute(cloth, 4, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4, true));
  g.setAttribute('dye1', new THREE.BufferAttribute(dye1, 4, true));
  g.setAttribute('dye2', new THREE.BufferAttribute(dye2, 4, true));
  g.setIndex(new THREE.BufferAttribute(index.slice(0, used), 1));
  return { geometry: g, figure, ground };
}

const clamp16 = (v: number) => Math.max(-1, Math.min(1, v)) * 32767;

interface Shaped {
  piece: Piece;
  ready: Ready;
  /** Untouched, on the lifter's body. */
  rest: Float32Array;
  to: Float32Array;
  /** 1 = under other cloth, 2 = and never seen. */
  gone: Uint8Array;
  joint: Uint8Array;
  weight: Uint8Array;
}

/** How freely cloth swings: 0 = lies on the body, 1 = the hem of a cape. */
function loose(piece: string, y: number, z: number): number {
  const s = (a: number, b: number, v: number) => {
    const k = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
  if (piece === 'cloak') return s(1.32, 0.5, y) * s(0.12, -0.02, z);
  if (piece === 'coat' || piece === 'robe') return 0.62 * s(0.95, 0.42, y) * (0.25 + 0.75 * s(0.1, -0.08, z));
  if (piece === 'tails') return 0.8 * s(1.0, 0.5, y);
  if (piece === 'poncho') return 0.3 * s(1.25, 0.95, y);
  if (piece === 'long' || piece === 'pony' || piece === 'braid') return 0.3 * s(1.52, 1.3, y);
  return 0;
}

/** How far goggles turn when they are pushed up on the forehead. */
const UP = 0.72;
/** Pushes goggles up: the band turns round the middle of the head, a little wider than before. */
function push(p: Float32Array): void {
  let lo = 9;
  let hi = -9;
  let y = 0;
  const n = p.length / 3;
  for (let i = 0; i < n; i++) {
    y += p[i * 3 + 1] / n;
    lo = Math.min(lo, p[i * 3 + 2]);
    hi = Math.max(hi, p[i * 3 + 2]);
  }
  const z = (lo + hi) / 2;
  const c = Math.cos(UP);
  const s = Math.sin(UP);
  for (let i = 0; i < n; i++) {
    const a = (p[i * 3 + 1] - y) * 1.02;
    const b = (p[i * 3 + 2] - z) * 1.02;
    p[i * 3 + 1] = y + a * c + b * s + 0.012;
    p[i * 3 + 2] = z + b * c - a * s - 0.004;
  }
}

const SIDE = [0, -1, 1];
/** The outside of what is already on, as points with normals in cells of four centimetres. */
export class Ground {
  private p: number[] = [];
  private cells = new Map<number, number[]>();

  private static key(x: number, y: number, z: number): number {
    return Math.floor(x * 25 + 64) * 16384 + Math.floor(y * 25 + 8) * 128 + Math.floor(z * 25 + 64);
  }

  public add(at: Float32Array, normal: Float32Array, weld: Uint16Array, gone?: Uint8Array): void {
    const seen = new Uint8Array(normal.length / 3);
    for (let i = 0; i < weld.length; i++) {
      const w = weld[i];
      if (seen[w] || gone?.[i]) continue;
      seen[w] = 1;
      // The inner side of a cape or a scarf is nothing to lie on.
      if (at[i * 3 + 1] > 0.95 && at[i * 3 + 1] < 1.5 && Math.abs(at[i * 3]) < 0.16 && at[i * 3] * normal[w * 3] + at[i * 3 + 2] * normal[w * 3 + 2] < 0) continue;
      const k = Ground.key(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]);
      const id = this.p.length / 6;
      this.p.push(at[i * 3], at[i * 3 + 1], at[i * 3 + 2], normal[w * 3], normal[w * 3 + 1], normal[w * 3 + 2]);
      const c = this.cells.get(k);
      if (c) c.push(id);
      else this.cells.set(k, [id]);
    }
  }

  /** The point of the ground next to this one, or -1. Looks into its own cell first, then only where something nearer can be. */
  private nearest(x: number, y: number, z: number, reach: number): number {
    const { p, cells } = this;
    const fx = x * 25 - Math.floor(x * 25);
    const fy = y * 25 - Math.floor(y * 25);
    const fz = z * 25 - Math.floor(z * 25);
    const home = Ground.key(x, y, z);
    let best = reach * reach;
    let who = -1;
    for (let a = 0; a < 3; a++) {
      const dx = a === 0 ? 0 : (a === 1 ? fx : 1 - fx) * 0.04;
      if (dx * dx >= best) continue;
      for (let b = 0; b < 3; b++) {
        const dy = b === 0 ? 0 : (b === 1 ? fy : 1 - fy) * 0.04;
        if (dx * dx + dy * dy >= best) continue;
        for (let c = 0; c < 3; c++) {
          const dz = c === 0 ? 0 : (c === 1 ? fz : 1 - fz) * 0.04;
          if (dx * dx + dy * dy + dz * dz >= best) continue;
          const cell = cells.get(home + SIDE[a] * 16384 + SIDE[b] * 128 + SIDE[c]);
          if (!cell) continue;
          for (let i = 0; i < cell.length; i++) {
            const o = cell[i] * 6;
            const ex = p[o] - x;
            const ey = p[o + 1] - y;
            const ez = p[o + 2] - z;
            const d = ex * ex + ey * ey + ez * ez;
            if (d < best) {
              best = d;
              who = cell[i];
            }
          }
        }
      }
    }
    return who;
  }

  /** Moves points outwards (or `forward`, where the ground faces that way) until they are `gap` above the ground; what hangs on them moves along. */
  public raise(at: Float32Array, index: ArrayLike<number>, from: number, to: number, weld: Uint16Array, welds: number, gap: number, forward = false): void {
    const { p } = this;
    if (!p.length) return;
    const lift = new Float32Array(welds * 3);
    const seen = new Uint8Array(welds);
    for (let i = 0; i < weld.length; i++) {
      const w = weld[i];
      if (seen[w]) continue;
      seen[w] = 1;
      const x = at[i * 3];
      const y = at[i * 3 + 1];
      const z = at[i * 3 + 2];
      const who = this.nearest(x, y, z, 0.05);
      if (who < 0) continue;
      const nx = p[who * 6 + 3];
      const ny = p[who * 6 + 4];
      const nz = p[who * 6 + 5];
      const need = gap - ((x - p[who * 6]) * nx + (y - p[who * 6 + 1]) * ny + (z - p[who * 6 + 2]) * nz);
      if (need <= 0) continue;
      if (forward && nz > 0.25) {
        lift[w * 3 + 2] = Math.min(need / nz, 0.03);
        continue;
      }
      const k = Math.min(need, 0.06);
      lift[w * 3] = nx * k;
      lift[w * 3 + 1] = ny * k;
      lift[w * 3 + 2] = nz * k;
    }
    const size = (w: number) => Math.hypot(lift[w * 3], lift[w * 3 + 1], lift[w * 3 + 2]);
    for (let n = 0; n < 4; n++)
      for (let i = from; i < to; i += 3)
        for (let e = 0; e < 3; e++) {
          const a = weld[index[i + e]];
          const b = weld[index[i + ((e + 1) % 3)]];
          const la = size(a);
          const lb = size(b);
          const [lo, hi] = la < lb * 0.88 ? [a, b] : lb < la * 0.88 ? [b, a] : [-1, -1];
          if (lo >= 0) for (let c = 0; c < 3; c++) lift[lo * 3 + c] = lift[hi * 3 + c] * 0.88;
        }
    for (let i = 0; i < weld.length; i++) for (let c = 0; c < 3; c++) at[i * 3 + c] += lift[weld[i] * 3 + c];
  }

  /**
   * Lays something made of many layers over the ground. Whatever lies at the same place moves by the same amount, however
   * far out it is, so that a badge stays in front of its plate and the plate in front of its straps. `hard`: groups of
   * points that keep their form.
   */
  public lay(at: Float32Array, index: ArrayLike<number>, weld: Uint16Array, welds: number, hard: number[][], gap: number): void {
    const { p } = this;
    if (!p.length) return;
    // How far every place has to move, and which way.
    const need = new Float32Array(welds * 4);
    const look = (x: number, y: number, z: number, a: number, b: number): void => {
      const who = this.nearest(x, y, z, 0.05) * 6;
      if (who < 0) return;
      const by = Math.min(0.06, gap - ((x - p[who]) * p[who + 3] + (y - p[who + 1]) * p[who + 4] + (z - p[who + 2]) * p[who + 5]));
      for (const w of a === b ? [a] : [a, b]) {
        if (by <= need[w * 4]) continue;
        need[w * 4] = by;
        for (let c = 0; c < 3; c++) need[w * 4 + 1 + c] = p[who + 3 + c];
      }
    };
    const seen = new Uint8Array(welds);
    const first: number[] = [];
    for (let i = 0; i < weld.length; i++) {
      const w = weld[i];
      if (seen[w]) continue;
      seen[w] = 1;
      first.push(i);
      look(at[i * 3], at[i * 3 + 1], at[i * 3 + 2], w, w);
    }
    // Between the ends of a long edge something may stick out as well.
    for (let i = 0; i < index.length; i++) {
      const a = index[i] * 3;
      const b = index[i % 3 === 2 ? i - 2 : i + 1] * 3;
      if (weld[a / 3] > weld[b / 3]) continue;
      const long = Math.hypot(at[a] - at[b], at[a + 1] - at[b + 1], at[a + 2] - at[b + 2]);
      for (let n = Math.floor(long / 0.04), k = 1; k < n; k++) {
        const t = k / n;
        look(at[a] + (at[b] - at[a]) * t, at[a + 1] + (at[b + 1] - at[a + 1]) * t, at[a + 2] + (at[b + 2] - at[a + 2]) * t, weld[a / 3], weld[b / 3]);
      }
    }
    // Per cell the place that has to move most.
    const cells = new Map<number, number>();
    for (const i of first) {
      if (!need[weld[i] * 4]) continue;
      const k = Ground.key(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]);
      const c = cells.get(k);
      if (c === undefined || need[weld[i] * 4] > need[weld[c] * 4]) cells.set(k, i);
    }
    if (!cells.size) return;
    // Those that count for a cell: all of what they need up to three centimetres away, nothing from eight on.
    const around = new Map<number, number[]>();
    const near = (home: number): number[] => {
      let list = around.get(home);
      if (!list) {
        list = [];
        for (let a = -2; a < 3; a++)
          for (let b = -2; b < 3; b++)
            for (let c = -2; c < 3; c++) {
              const i = cells.get(home + a * 16384 + b * 128 + c);
              if (i !== undefined) list.push(i);
            }
        around.set(home, list);
      }
      return list;
    };
    const lift = new Float32Array(welds * 3);
    for (const i of first) {
      const w = weld[i];
      const x = at[i * 3];
      const y = at[i * 3 + 1];
      const z = at[i * 3 + 2];
      let far = need[w * 4];
      let nx = need[w * 4 + 1] * far;
      let ny = need[w * 4 + 2] * far;
      let nz = need[w * 4 + 3] * far;
      for (const o of near(Ground.key(x, y, z))) {
        const t = Math.min(1, (0.08 - Math.hypot(at[o * 3] - x, at[o * 3 + 1] - y, at[o * 3 + 2] - z)) / 0.05);
        if (t <= 0) continue;
        const v = weld[o] * 4;
        const k = need[v] * t * t * (3 - 2 * t);
        far = Math.max(far, k);
        nx += need[v + 1] * k;
        ny += need[v + 2] * k;
        nz += need[v + 3] * k;
      }
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-6) continue;
      lift[w * 3] = (nx / l) * far;
      lift[w * 3 + 1] = (ny / l) * far;
      lift[w * 3 + 2] = (nz / l) * far;
    }
    for (const part of hard) {
      // Nearly as far as its deepest point has to go.
      let most = 0;
      let who = -1;
      const mean = [0, 0, 0];
      for (const i of part) {
        const w = weld[i] * 3;
        const l = Math.hypot(lift[w], lift[w + 1], lift[w + 2]);
        if (l > most) {
          most = l;
          who = w;
        }
        for (let c = 0; c < 3; c++) mean[c] += lift[w + c] / part.length;
      }
      if (who < 0) continue;
      const by = [0, 1, 2].map((c) => 0.75 * lift[who + c] + 0.25 * mean[c]);
      for (const i of part) for (let c = 0; c < 3; c++) at[i * 3 + c] += by[c] - lift[weld[i] * 3 + c];
    }
    for (let i = 0; i < weld.length; i++) for (let c = 0; c < 3; c++) at[i * 3 + c] += lift[weld[i] * 3 + c];
  }

  /** Lets what is strapped to an arm sink until it lies on it. part: which points belong to it; from, to: the bone. */
  public sink(at: Float32Array, part: number[], from: THREE.Vector3, to: THREE.Vector3): void {
    if (!part.length) return;
    const { p } = this;
    const mid = new THREE.Vector3();
    for (const i of part) mid.set(mid.x + at[i * 3], mid.y + at[i * 3 + 1], mid.z + at[i * 3 + 2]);
    mid.divideScalar(part.length);
    const way = to.clone().sub(from);
    const long = way.length();
    way.divideScalar(long);
    const along = mid.clone().sub(from).dot(way);
    const foot = from.clone().addScaledVector(way, along);
    const out = mid.sub(foot);
    const far = out.length();
    out.divideScalar(far);
    let arm = 0;
    const q = new THREE.Vector3();
    for (let i = 0; i < p.length; i += 6) {
      q.set(p[i], p[i + 1], p[i + 2]).sub(foot);
      if (Math.abs(q.dot(way)) < 0.06 && q.lengthSq() < 0.012) arm = Math.max(arm, q.dot(out));
    }
    // Its middle is a good centimetre above its underside.
    const by = far - arm - 0.014;
    if (arm && by > 0) for (const i of part) for (let c = 0; c < 3; c++) at[i * 3 + c] -= out.getComponent(c) * by;
  }
}

/** Per slot: colour, print, colour of the print, strength on skin. */
function dyes(d: Dress, meta: Meta, skin: number): { slot: number[][]; tilt: boolean } {
  const c = new THREE.Color();
  const rgb = [0, 0, 0];
  const tone = new THREE.Color().setRGB(meta.tones[skin][0], meta.tones[skin][1], meta.tones[skin][2], THREE.LinearSRGBColorSpace);
  const tint = d.dyes.skin ? new THREE.Color(d.dyes.skin) : null;
  if (tint) tone.multiply(tint);
  const second: Partial<Record<Slot, Slot>> = { top: 'trim', bottom: 'patch', over: 'edge', hat: 'band', scarf: 'edge' };
  const strength: Partial<Record<Slot, number>> = { scalp: d.scalp, jaw: d.jaw, brow: 0.9 };
  let tilt = false;
  const slot = meta.slots.map((name) => {
    const own = d.dyes[name];
    if (name === 'limb') c.copy(tone);
    else if (name === 'palm' || name === 'tip') {
      if (own) c.set(own);
      else c.copy(tone);
    } else if (name === 'skin') c.set(own ?? '#ffffff');
    else if (name === 'plain') c.setRGB(1, 1, 1);
    else if (own) c.set(own);
    else if (name === 'beard' || name === 'brow' || name === 'scalp' || name === 'jaw') c.set(d.dyes.hair ?? '#3a2a20');
    else c.set('#808080');
    byte(c, rgb);
    const out = [...rgb];
    const strand = name === 'hair' || name === 'beard';
    const print = strand ? 'strands' : d.prints?.[name] ?? 'none';
    out.push(PRINTS.indexOf(print));
    if (print === 'camo' || print === 'splash' || print === 'digital') tilt = true;
    if (strand) c.multiplyScalar(0.3);
    else c.set(d.dyes[second[name] ?? 'plain'] ?? '#ffffff');
    byte(c, rgb);
    out.push(...rgb, Math.round((strength[name] ?? 1) * 255));
    return out;
  });
  return { slot, tilt };
}

/** The bones' places in a body that has been made, and what undoes them. */
export function skeletonOf(fig: Figure, bones: Map<string, THREE.Bone>): THREE.Skeleton {
  const { meta } = folk!;
  const list: THREE.Bone[] = [];
  const inverses: THREE.Matrix4[] = [];
  const at = (i: number) => new THREE.Vector3(fig.joints[i * 3], fig.joints[i * 3 + 1], fig.joints[i * 3 + 2]);
  meta.joints.forEach((name, i) => {
    const b = bones.get(name)!;
    const q = new THREE.Quaternion().fromArray(meta.turns[i]);
    const p = meta.parents[i];
    b.position.copy(at(i));
    if (p >= 0) b.position.sub(at(p)).applyQuaternion(new THREE.Quaternion().fromArray(meta.turns[p]).invert());
    list.push(b);
    inverses.push(new THREE.Matrix4().compose(at(i), q, new THREE.Vector3(1, 1, 1)).invert());
  });
  return new THREE.Skeleton(list, inverses);
}

// ------------------------------------------------------------------ gear made for the lifter

interface Ware {
  at: Float32Array;
  joint: Uint8Array;
  weight: Float32Array;
  near: Uint16Array;
  share: Float32Array;
  weld: Uint16Array;
  welds: number;
  flat: Float32Array;
  index: ArrayLike<number>;
  /** Points that are strapped to the left forearm. */
  cuff: number[];
  /** Tiles, pouches, bullets, shoulder plates: they keep their form. */
  hard: number[][];
  /** For the points of whatever is strapped to a leg, how high up that is: metres. 0 = everything else. */
  strapped: Float32Array;
}
const wares = new WeakMap<THREE.BufferGeometry, Ware>();

/** The parts of a piece that do not touch each other, each as the points it has. */
function parts(weld: Uint16Array, count: number, index: ArrayLike<number>): number[][] {
  const next = Uint16Array.from({ length: count }, (_, i) => i);
  const root = (i: number): number => {
    while (next[i] !== i) i = next[i] = next[next[i]];
    return i;
  };
  for (let i = 0; i < index.length; i += 3) {
    next[root(weld[index[i]])] = root(weld[index[i + 1]]);
    next[root(weld[index[i + 1]])] = root(weld[index[i + 2]]);
  }
  const out = new Map<number, number[]>();
  for (let i = 0; i < weld.length; i++) {
    const r = root(weld[i]);
    const list = out.get(r);
    if (list) list.push(i);
    else out.set(r, [i]);
  }
  return [...out.values()];
}

/** The hard things on a piece: what is no larger than a hand, and all that a single bone carries. */
function islands(at: Float32Array, joint: ArrayLike<number>, weight: ArrayLike<number>, weld: Uint16Array, count: number, index: ArrayLike<number>): number[][] {
  const plates = new Map<number, number[]>();
  const small = parts(weld, count, index).filter((part) => {
    const size = [0, 1, 2].map((c) => {
      let lo = 9;
      let hi = -9;
      for (const i of part) {
        lo = Math.min(lo, at[i * 3 + c]);
        hi = Math.max(hi, at[i * 3 + c]);
      }
      return hi - lo;
    });
    const long = Math.hypot(...size);
    if (long > 0.3 || !part.every((i) => weight[i * 4] > 0.99)) return long < 0.17;
    const bone = joint[part[0] * 4];
    plates.set(bone, [...(plates.get(bone) ?? []), ...part]);
    return false;
  });
  return [...small, ...plates.values()];
}

/** What a piece of gear needs before it can be bent to a body. Worked out once. */
function ware(mesh: THREE.SkinnedMesh): Ware {
  const g = mesh.geometry;
  const known = wares.get(g);
  if (known) return known;
  const f = folk!;
  const P = g.getAttribute('position');
  const J = g.getAttribute('skinIndex');
  const W = g.getAttribute('skinWeight');
  const n = P.count;
  const map = mesh.skeleton.bones.map((b) => Math.max(0, f.meta.joints.indexOf(b.name)));
  // The file keeps its points in a box of its own; any joint's two matrices lead back to metres.
  const j0 = J.getX(0);
  const k = map[j0];
  m0.compose(new THREE.Vector3().fromArray(f.meta.bind[k]), new THREE.Quaternion().fromArray(f.meta.turns[k]), new THREE.Vector3(1, 1, 1)).multiply(mesh.skeleton.boneInverses[j0]);
  const at = new Float32Array(n * 3);
  const joint = new Uint8Array(n * 4);
  const weight = new Float32Array(n * 4);
  const limbs = new Uint8Array(n);
  const cuff: number[] = [];
  const forearm = f.meta.joints.indexOf('lowerarm_l');
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(m0).toArray(at, i * 3);
    let top = 0;
    let sum = 0;
    for (let c = 0; c < 4; c++) {
      const s = W.getComponent(i, c);
      joint[i * 4 + c] = map[J.getComponent(i, c)] ?? 0;
      weight[i * 4 + c] = s;
      sum += s;
      if (s > weight[i * 4 + top]) top = c;
    }
    for (let c = 0; c < 4; c++) weight[i * 4 + c] /= sum || 1;
    limbs[i] = f.limb[joint[i * 4 + top]];
    if (joint[i * 4] === forearm && weight[i * 4] > 0.98) cuff.push(i);
  }
  const { weld, count } = welds(at, 1e-4);
  const index = g.index!.array;
  const strapped = new Float32Array(n);
  for (const part of parts(weld, count, index)) {
    let leg = 0;
    let high = 0;
    for (const i of part) {
      high += at[i * 3 + 1] / part.length;
      for (let c = 0; c < 4; c++) if (f.limb[joint[i * 4 + c]] > 2) leg += weight[i * 4 + c] / part.length;
    }
    if (leg > 0.9) for (const i of part) strapped[i] = high;
  }
  const w = { at, joint, weight, ...follow(at, limbs), weld, welds: count, flat: facing(at, index, 0, index.length, weld, count), index, cuff, hard: islands(at, joint, weight, weld, count, index), strapped };
  wares.set(g, w);
  return w;
}

/** Works out in short turns what all clothes and all gear need before they can be put on anybody, so that the first people of a raid come as fast as the rest. */
export function warmUp(gear: THREE.SkinnedMesh[]): void {
  const todo = [...folk!.meta.pieces.map((p) => () => void prepare(p)), ...gear.map((m) => () => void ware(m))];
  const turn = () => {
    const end = performance.now() + 2;
    while (todo.length && performance.now() < end) todo.shift()!();
    if (todo.length) setTimeout(turn, 50);
  };
  setTimeout(turn, 1000);
}
const m0 = new THREE.Matrix4();

/**
 * A piece of gear that was modelled on the lifter, made to sit on this body and over its clothes. `stiff` keeps its form.
 * `hem`: how far down a coat reaches. What is strapped to the legs above that is under it.
 */
export function fitGear(mesh: THREE.SkinnedMesh, fig: Figure, stiff: boolean, ground?: Ground, hem = Infinity): THREE.BufferGeometry {
  const { meta } = folk!;
  const g = mesh.geometry;
  const N = g.getAttribute('normal');
  const w = ware(mesh);
  const n = N.count;
  const to = fig.bend(w.at, w.joint, w.weight, 1, w.near, w.share, NEAR);
  if (stiff) straighten(w.at, to, undefined, 0.9, 1.25);
  else for (const part of w.hard) straighten(w.at, to, part, 0.94, 1.2);
  if (ground && !stiff) {
    ground.lay(to, w.index, w.weld, w.welds, w.hard, 0.005);
    // The joints already have the size of the person, the points get it at the end.
    const joint = (name: string) => new THREE.Vector3().fromArray(fig.joints, meta.joints.indexOf(name) * 3).sub(new THREE.Vector3(0, fig.up, 0)).divideScalar(fig.size);
    ground.sink(to, w.cuff, joint('lowerarm_l'), joint('hand_l'));
  }
  if (ground && stiff) {
    // Moves as a whole, as far as the part that is deepest in the cloth has to.
    const free = new Float32Array(to);
    ground.raise(free, w.index, 0, w.index.length, w.weld, w.welds, 0.004);
    let far = 0;
    let who = 0;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(free[i * 3] - to[i * 3], free[i * 3 + 1] - to[i * 3 + 1], free[i * 3 + 2] - to[i * 3 + 2]);
      if (d > far) {
        far = d;
        who = i;
      }
    }
    const by = [0, 1, 2].map((a) => (free[who * 3 + a] - to[who * 3 + a]) * (a === 1 ? 0.2 : 0.75));
    for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) to[i * 3 + a] += by[a];
  }
  const flat = facing(to, w.index, 0, w.index.length, w.weld, w.welds);
  const normal = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const k = w.weld[i] * 3;
    const x = N.getX(i) + flat[k] - w.flat[k];
    const y = N.getY(i) + flat[k + 1] - w.flat[k + 1];
    const z = N.getZ(i) + flat[k + 2] - w.flat[k + 2];
    const l = Math.hypot(x, y, z) || 1;
    normal[i * 4] = (x / l) * 127;
    normal[i * 4 + 1] = (y / l) * 127;
    normal[i * 4 + 2] = (z / l) * 127;
    for (let a = 0; a < 3; a++) to[i * 3 + a] *= fig.size;
    to[i * 3 + 1] += fig.up;
  }
  const made = new THREE.BufferGeometry();
  made.setAttribute('position', new THREE.BufferAttribute(to, 3));
  made.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
  made.setAttribute('skinIndex', new THREE.BufferAttribute(w.joint, 4));
  made.setAttribute('skinWeight', new THREE.BufferAttribute(w.weight, 4));
  for (const name of Object.keys(g.attributes)) if (!made.hasAttribute(name)) made.setAttribute(name, g.getAttribute(name));
  const under = (i: number): boolean => w.strapped[i] > hem;
  made.setIndex(w.strapped.some((y) => y > hem) ? new THREE.BufferAttribute(Uint16Array.from(w.index).filter((_, i, all) => !under(all[i - (i % 3)])), 1) : g.index);
  return made;
}

// ------------------------------------------------------------------ the material

/** Single stubbles in the first layer, then the prints, all repeating. */
function prints(): THREE.DataArrayTexture {
  const n = 128;
  const L = PRINTS.length;
  const data = new Uint8Array(n * n * L);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const cloud = (cells: number) => {
    const g = Float32Array.from({ length: cells * cells }, rnd);
    return (x: number, y: number) => {
      const u = (x / n) * cells;
      const v = (y / n) * cells;
      const i = Math.floor(u);
      const j = Math.floor(v);
      const s = (t: number) => t * t * (3 - 2 * t);
      const q = (a: number, b: number) => g[((b + cells) % cells) * cells + ((a + cells) % cells)];
      const fx = s(u - i);
      const fy = s(v - j);
      return (q(i, j) * (1 - fx) + q(i + 1, j) * fx) * (1 - fy) + (q(i, j + 1) * (1 - fx) + q(i + 1, j + 1) * fx) * fy;
    };
  };
  const put = (layer: number, fn: (x: number, y: number) => number) => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) data[(layer * n + y) * n + x] = Math.max(0, Math.min(1, fn(x, y))) * 255;
  };
  const a = cloud(5);
  const b = cloud(11);
  const c = cloud(24);
  const k = cloud(9);
  const big = (x: number, y: number) => a(x, y) * 0.55 + b(x, y) * 0.3 + c(x, y) * 0.15;
  const edge = (v: number, at: number, soft: number) => (v - at) / soft + 0.5;
  put(0, () => rnd());
  put(PRINTS.indexOf('camo'), (x, y) => Math.max(edge(big(x, y), 0.52, 0.02), 0.5 * edge(big((x * 1 + 50) % n, (y * 1 + 77) % n), 0.56, 0.02)));
  put(PRINTS.indexOf('stripes'), (_, y) => (y % 32 < 14 ? 1 : 0));
  put(PRINTS.indexOf('thin'), (_, y) => (y % 16 < 4 ? 1 : 0));
  put(PRINTS.indexOf('plaid'), (x, y) => (x % 64 < 26 ? 0.5 : 0) + (y % 64 < 26 ? 0.5 : 0) - ((x + 18) % 64 < 4 || (y + 18) % 64 < 4 ? 0.35 : 0) + (x % 64 > 10 && x % 64 < 14 ? 0.3 : 0));
  put(PRINTS.indexOf('zigzag'), (x, y) => {
    const z = Math.abs((x % 32) - 16);
    const h = (y + z) % 64;
    return h < 9 || (h > 16 && h < 20) ? 1 : Math.abs((x % 16) - 8) + Math.abs((y % 64) - 44) < 6 ? 1 : 0;
  });
  put(PRINTS.indexOf('dots'), (x, y) => edge(6.5 - Math.hypot((x % 32) - 16, ((y + (Math.floor(x / 32) % 2) * 16) % 32) - 16), 0, 1.4));
  put(PRINTS.indexOf('splash'), (x, y) => edge(k(x, y) * 0.6 + c(x, y) * 0.4, 0.62, 0.03));
  put(PRINTS.indexOf('digital'), (x, y) => {
    const v = big(Math.floor(x / 5) * 5, Math.floor(y / 5) * 5) + (c(Math.floor(x / 5) * 5, Math.floor(y / 5) * 5) - 0.5) * 0.35;
    return v > 0.56 ? 1 : v > 0.48 ? 0.5 : 0;
  });
  put(PRINTS.indexOf('chevron'), (x, y) => ((y + Math.abs((x % 64) - 32) * 0.8) % 64 < 20 ? 1 : 0));
  // Hair: every column a strand of its own, a little lighter and darker on its way down.
  const column = Float32Array.from({ length: n }, rnd);
  const lock = cloud(16);
  put(PRINTS.indexOf('strands'), (x, y) => {
    const i = (x + Math.round(Math.sin((y / n) * Math.PI * 2) * 2) + n) % n;
    return (0.45 * column[i] + 0.25 * column[(i + 1) % n] + 0.45 * lock(x, Math.floor(y / 4) % n)) ** 1.6;
  });
  const t = new THREE.DataArrayTexture(data, n, n, L);
  t.format = THREE.RedFormat;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 2;
  t.needsUpdate = true;
  return t;
}

const FACE_PAINT = /* glsl */ `
  // Paint on the skin. p: across the face and up from between the eyes, in metres.
  float facePaint( vec2 p, float kind ) {
    float x = abs( p.x ), y = p.y;
    if ( kind < 1.5 ) return smoothstep( .015, .012, abs( y - .040 ) ) * smoothstep( .095, .085, x );
    if ( kind < 2.5 ) return max( smoothstep( .0045, .003, abs( y - .012 + ( x - .05 ) * .15 ) ), smoothstep( .0045, .003, abs( y + .003 + ( x - .05 ) * .15 ) ) ) * step( .026, x ) * step( x, .066 );
    if ( kind < 3.5 ) return smoothstep( -.001, .001, p.x + .006 * sin( y * 90.0 ) );
    if ( kind < 4.5 ) return smoothstep( .011, .009, x ) * step( y, -.045 ) + smoothstep( .004, .003, abs( y + .052 + x * .6 ) ) * step( x, .05 );
    if ( kind < 5.5 ) { float s = p.x * .8 + y * .35; return smoothstep( .0042, .0025, abs( mod( s + .008, .016 ) - .008 ) ) * smoothstep( .030, .026, abs( p.x - .028 ) ) * smoothstep( .062, .055, abs( y - .010 ) ); }
    if ( kind < 6.5 ) return max( smoothstep( .024, .021, length( vec2( x - .032, ( y - .038 ) * 1.1 ) ) ), max( smoothstep( .010, .007, x + max( 0.0, y + .002 ) * .4 ) * step( abs( y - .002 ), .012 ), smoothstep( .0022, .0012, abs( mod( p.x + .004, .008 ) - .004 ) ) * step( abs( y + .036 ), .011 ) * step( x, .038 ) ) );
    vec2 q = vec2( x - .045, y - .066 + ( x - .03 ) * .35 );
    return smoothstep( .0042, .0032, length( vec2( mod( q.x + .006, .012 ) - .006, q.y ) ) ) * step( x, .075 ) * step( .012, x );
  }`;

/** What changes while somebody walks about. */
export interface Live {
  /** Which way loose cloth is blown, seen from the person, and the time. */
  uFlow: { value: THREE.Vector4 };
  /** Colour of the armband and its light: friend or foe. */
  uMark: { value: THREE.Color };
}

/** The one material of all these people; every person has a copy for their own light. */
export function folkMaterial(light: EntityLight, live: Live, dress: Dress): THREE.MeshStandardMaterial {
  const { paint } = dress;
  const p = folk!.pictures;
  const m = new THREE.MeshStandardMaterial({ name: 'folk', map: p.map, normalMap: p.normal, side: THREE.DoubleSide, roughness: 1, metalness: 1 });
  const own = {
    uOrm: { value: p.orm },
    uFaces: { value: p.faces },
    uPrints: { value: p.prints },
    uPaint: { value: new THREE.Vector4(0, 0, 0, 0) },
    uDirt: { value: dress.dirt ?? 0.6 },
    ...live
  };
  if (paint && paint.kind !== 'none') {
    const c = new THREE.Color(paint.color);
    own.uPaint.value.set(c.r, c.g, c.b, PAINTS.indexOf(paint.kind));
  }
  m.onBeforeCompile = (sh) => {
    entityShading(sh, light);
    Object.assign(sh.uniforms, own);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 cloth, dye1, dye2; uniform vec4 uFlow; varying vec4 vCloth, vDye1, vDye2;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vCloth = cloth; vDye1 = vec4( pow( dye1.rgb, vec3( 2.2 ) ), dye1.a * 255.0 ); vDye2 = vec4( pow( dye2.rgb, vec3( 2.2 ) ), dye2.a );')
      .replace(
        '#include <skinning_vertex>',
        /* glsl */ `#include <skinning_vertex>
        if ( cloth.z < .25 && dye2.a < .995 ) {
          float free = 1.0 - dye2.a;
          float wave = sin( uFlow.w * 6.3 + position.y * 7.0 + position.x * 5.0 ) + .5 * sin( uFlow.w * 9.7 - position.x * 13.0 + position.y * 4.0 );
          float gust = length( uFlow.xyz );
          transformed += uFlow.xyz * free * ( 1.0 + .16 * wave ) + vec3( .35 * wave, .55 * free, .5 * wave ) * free * ( .012 + .11 * gust );
        }`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nprecision mediump sampler2DArray;\nuniform sampler2D uOrm, uFaces; uniform sampler2DArray uPrints; uniform vec4 uPaint; uniform vec3 uMark; uniform float uDirt; varying vec4 vCloth, vDye1, vDye2; vec4 folkOrm; float folkGlow;\n${FACE_PAINT}`
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec2 fx = dFdx( vMapUv ), fy = dFdy( vMapUv );
        folkOrm = texture2D( uOrm, vMapUv );
        folkGlow = 0.0;
        if ( vCloth.z > .25 ) {
          vec4 px = textureGrad( uFaces, vMapUv, fx, fy );
          if ( vCloth.z > .75 ) {
            float n = texture( uPrints, vec3( vMapUv * 60.0, 0.0 ) ).r;
            vec3 bare = px.rgb * vDye1.rgb;
            float hair = clamp( px.a * vDye2.a * ( .72 + .62 * n ), 0.0, 1.0 );
            float gone = 0.0;
            if ( uPaint.w > .5 ) {
              gone = facePaint( vCloth.xy * .25, uPaint.w ) * ( .62 + .3 * n ) * smoothstep( -.46, -.40, vCloth.y );
              bare = mix( bare, uPaint.rgb * ( .55 + .75 * dot( px.rgb, vec3( .4 ) ) ), clamp( gone, 0.0, .93 ) );
            }
            diffuseColor.rgb = mix( bare, vDye2.rgb * .8, hair * .94 );
            folkOrm = vec4( 1.0, mix( .56, .78, max( hair, gone ) ), 0.0, 1.0 );
          } else {
            diffuseColor.rgb = px.rgb * mix( vec3( 1.0 ), vDye2.rgb * 1.7, px.a );
            folkOrm = vec4( 1.0, .10, 0.0, 1.0 );
          }
        } else {
          vec4 px = texture2D( map, vMapUv );
          float second = px.a;
          vec3 dye = vDye1.rgb;
          if ( vDye1.a > 249.0 ) dye = uMark;
          else if ( vDye1.a > .5 ) {
            vec2 at = vCloth.xy;
            if ( vCloth.z < -.1 ) at.x = abs( atan( at.x * 2.0, -vCloth.z * 2.0 - 1.03 ) ) * .225;
            float print = texture( uPrints, vec3( at * 5.6, floor( vDye1.a + .5 ) ) ).r;
            second = print;
          }
          diffuseColor.rgb = min( px.rgb * 2.38, vec3( 1.6 ) ) * mix( dye, vDye2.rgb, second );
          // Dust and mud climb up from the ground, and white cloth is never pure white.
          float spot = texture( uPrints, vec3( vCloth.xy * 1.7, 1.0 ) ).r;
          float dirt = uDirt * clamp( smoothstep( .75, .0, vCloth.y * 2.0 ) * ( .35 + .75 * spot ) + .10 * spot, 0.0, 1.0 );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .115, .088, .060 ) * ( .6 + px.r ), dirt * .75 );
          diffuseColor.rgb = diffuseColor.rgb * .92 / ( 1.0 + max( 0.0, max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ) - .35 ) * .55 );
          if ( vDye1.a > 252.0 ) { folkGlow = 1.0; diffuseColor.rgb = uMark; }
        }`
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = folkOrm.g;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = folkOrm.b;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += folkGlow * uMark * 5.0;')
      .replace(
        '#include <aomap_fragment>',
        'float ambientOcclusion = folkOrm.r * vCloth.w; reflectedLight.indirectDiffuse *= ambientOcclusion; reflectedLight.indirectSpecular *= ambientOcclusion; reflectedLight.directDiffuse *= .5 + .5 * vCloth.w;'
      )
      .replace(
        '#include <normal_fragment_maps>',
        THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'if ( vCloth.z > .25 ) mapN = vec3( 0.0, 0.0, 1.0 );')
      );
  };
  m.customProgramCacheKey = () => 'entity-folk';
  return m;
}
