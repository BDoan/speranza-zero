import { WeaponPlatformId } from '../types/game';
import comic from './letters/comic.woff2?url';
import crayon from './letters/crayon.woff2?url';
import creepy from './letters/creepy.woff2?url';
import gothic from './letters/gothic.woff2?url';
import marker from './letters/marker.woff2?url';
import neon from './letters/neon.woff2?url';
import pixel from './letters/pixel.woff2?url';
import saloon from './letters/saloon.woff2?url';
import script from './letters/script.woff2?url';
import slab from './letters/slab.woff2?url';
import stencil from './letters/stencil.woff2?url';
import theatre from './letters/theatre.woff2?url';
import typed from './letters/typed.woff2?url';
import wet from './letters/wet.woff2?url';
import { dice } from './look';
import { Motif, MOTIFS } from './motifs';

/**
 * What guns that belong to somebody are painted with. The game paints them itself: a strip with one lane for the right side of
 * the gun and one below it for the left. Whoever paints counts in centimetres from where the grip meets the receiver, x towards
 * the muzzle and y down.
 */
export const LANE = { back: 48, front: 80, up: 14, down: 18 };
export const LONG = LANE.back + LANE.front;
export const HIGH = LANE.up + LANE.down;

/** The lettering, cut down to what is written on guns: `tools/art/letters.py`. */
const LETTERS = { comic, crayon, creepy, gothic, marker, neon, pixel, saloon, script, slab, stencil, theatre, typed, wet };
/** Those, and the two the menus are written in. */
export type Letters = keyof typeof LETTERS | 'wide' | 'narrow';
const FACES: Partial<Record<Letters, string>> = { wide: '800 100px "Archivo Wide", "Arial Black", sans-serif', narrow: '700 100px "Barlow Condensed", "Arial Narrow", sans-serif' };
/** What to tell a canvas to write in these, 100 pixels high. */
export const faceOf = (f: Letters): string => FACES[f] ?? `100px "Lift ${f}", "Archivo Wide", sans-serif`;

let letters: Promise<unknown> | null = null;
/** Fetches the lettering. Never fails: what does not come is written in the letters of the menus. */
export function lettering(): Promise<unknown> {
  letters ??= Promise.all([
    ...Object.entries(LETTERS).map(async ([name, url]) => {
      try {
        document.fonts.add(await new FontFace(`Lift ${name}`, `url(${url})`).load());
      } catch (e) {
        console.warn(`The letters "${name}" did not load`, e);
      }
    }),
    ...Object.values(FACES).map((f) => document.fonts.load(f).catch(() => null))
  ]);
  return letters;
}

export type Rect = [x0: number, y0: number, x1: number, y1: number];
export type Zone = 'stock' | 'body' | 'guard' | 'mag' | 'grip';
/** Middle and half the size of a place. */
export type Spot = [x: number, y: number, r: number];

/** Where the parts of a gun lie. */
export interface Plan {
  /** What belongs to each part, seen from the side, with room to spare. */
  zones: Partial<Record<Zone, Rect>>;
  /** Stays as it was: rails, barrels, rubber. */
  bare: Rect[];
  /** Flat places for a picture. */
  spots: Partial<Record<Zone, Spot>>;
  /** Where a name can be read. On the right the bolt is in the way. */
  name: Rect;
  nameLeft?: Rect;
  /** The same with a short barrel, where the barrel carries the name. */
  nameShort?: Rect;
  /** Degrees the name goes down towards the muzzle, and the same for `nameLeft`. */
  slope?: number;
  slopeLeft?: number;
  /** More places that take paint, on guns with `keys`: there nothing outside the zones does. */
  also?: Rect[];
  /** Something round on the right side that stays as it is. */
  keep?: Spot;
  /** What takes paint besides the body: the magazine, unless it says otherwise, and here and there what moves. */
  mag?: boolean;
  bolt?: boolean;
  /**
   * The gun's own colours that take paint, for guns made of many things: the wood, but not the brass and not the shells on
   * it. Each with how much lighter or darker it may be, of 1, and `true` for metal. Without them everything takes paint.
   */
  keys?: [color: string, light: number, metal?: true][];
  /** How much of the light and dark of the gun itself shows in the paint: less where it has a pattern of its own. */
  relief?: number;
  /** Centimetres by which the lane lies higher than on other guns, or lower where the magazine is long. */
  rise?: number;
  /** A round top: what is painted there must not come from the side again. */
  round?: boolean;
}

export const PLANS: Partial<Record<WeaponPlatformId, Plan>> = {
  carbine74: {
    zones: { stock: [-34, -6, -9.2, 9], body: [-9.2, -7, 21.4, 1.3], guard: [21.4, -9, 41, 1.5], mag: [3, 1, 24, 26], grip: [-5.2, 0, 3, 13] },
    bare: [[-10, -14, 21.8, -6.6], [40.6, -14, 80, 18], [-34, -8, -32.2, 9], [-5.2, 0.2, 3.4, 18]],
    spots: { stock: [-26, 0.5, 3.2], guard: [31, -3.6, 3.6], mag: [9.4, 7, 2.6] },
    name: [-8.2, -3.2, 20.2, -0.5],
    nameLeft: [-8.2, -4.4, 20.2, -0.5],
    rise: -4
  },
  vesper9: {
    zones: { stock: [-30, -9, -7.4, 9], body: [-7.4, -7.2, 19.4, 5.4], guard: [19.4, -7, 34, 8], mag: [4, 5.4, 14, 26], grip: [-5.2, 0, 3, 13] },
    bare: [[-30, -14, 60, -7.1], [33.6, -14, 80, 18], [-30, -9, -7.4, 9], [-5.2, 0.1, 5.6, 18], [19.6, 1.2, 30, 9]],
    spots: { body: [-2.6, -4.6, 1.9], guard: [26, -3.4, 2.1], mag: [9, 1.6, 1.8] },
    name: [-6.2, -2.6, 18.2, -0.7],
    nameLeft: [-6.4, -6.2, 18.4, -0.9],
    rise: -4
  },
  ferro308: {
    zones: { stock: [-34, -8, -9.6, 9], body: [-9.6, -6.6, 23, 1.4], guard: [23, -8, 54.6, 0], mag: [3, 1.2, 17, 26], grip: [-5.2, 0, 3, 13] },
    bare: [[-10, -14, 54.6, -6.6], [54.4, -14, 80, 18], [-36, -9, -32.6, 9], [-5.2, 0.1, 4, 18], [28, 0.1, 54, 4]],
    spots: { stock: [-27.6, 0.8, 4], guard: [38, -3.4, 2.4], mag: [10.4, 8, 3] },
    name: [-8.8, -3.2, 21.8, -0.6],
    nameLeft: [-8.8, -5.6, 21.8, -0.8],
    rise: -4
  },
  kestrel12: {
    zones: { stock: [-34, -6, -8, 12], body: [-8, -7, 16.6, 1.4], guard: [25, -5, 41, 2.6], grip: [-9, 0.4, -2.4, 12] },
    bare: [[-6, -14, 20, -6.5], [16.8, -14, 25.2, 18], [40.6, -14, 80, 18], [25, -14, 41, -3.6], [-34, -8, -31.6, 9], [-2.6, 1.2, 25, 18]],
    spots: { stock: [-20, 0.6, 3], guard: [33, -0.8, 2.2] },
    name: [-6.2, -2.75, 15.4, -0.85],
    nameLeft: [-6.8, -5.6, 15.6, -0.9],
    bolt: true
  },
  // The barrels carry the name: the stock is full of shells.
  twiceshy: {
    zones: { stock: [-30, -9, -3.5, 12], guard: [8, -9, 38, 1.4] },
    bare: [],
    spots: { stock: [-21.8, 0.8, 3.3] },
    name: [9.4, -4.85, 29.4, -2.75],
    nameShort: [9, -4.7, 19.7, -2.95],
    mag: false,
    bolt: true,
    keys: [['#5c331a', 0.14], ['#373b3e', 0.07, true]],
    round: true
  },
  bellringer: {
    zones: { stock: [-31.2, -9, -2.2, 12], guard: [13, -9, 34, 2] },
    bare: [],
    spots: { stock: [-24.4, 1.4, 3.5], guard: [23.4, -1.6, 1.6] },
    name: [13.8, -3.1, 32.4, -0.2],
    nameLeft: [-29.6, -2.3, -11.4, 2.2],
    keys: [['#7a4821', 0.12], ['#443d30', 0.07]],
    round: true
  },
  sawtooth: {
    zones: { stock: [-26, -9, -13.6, 2], body: [-9, -8, 21.6, 1.2], guard: [26, -5, 38, 0], grip: [-6, 1.2, 4, 12] },
    bare: [],
    spots: { stock: [-20, -4, 2.1], body: [11, -3.4, 2.6] },
    name: [2.6, -5.7, 20, -1],
    nameLeft: [2.6, -4.5, 20, -0.7],
    mag: false,
    keys: [['#cf6520', 0.16], ['#302a1d', 0.11], ['#a46a20', 0.2]],
    relief: 0.2,
    round: true
  },
  cloudburst: {
    zones: { stock: [-8.8, -11, 4.8, 3], body: [4.6, -11, 18.4, -7.2], guard: [16.8, -11, 33, 1] },
    also: [[-23, -5, -11, 6]],
    bare: [],
    spots: { stock: [-1.4, -2, 2.5], guard: [26, -5, 2.6] },
    name: [20.9, -7.4, 32.2, -2.6],
    mag: false,
    keys: [['#1c6a6b', 0.12], ['#d3c8aa', 0.12]],
    relief: 0.5,
    round: true
  },
  livewire: {
    zones: { stock: [-29.6, -8, -8, 8], body: [-8, -10, 12.6, 1.2], grip: [-6, 1.2, 4.4, 12] },
    also: [[14, 0, 21, 9]],
    bare: [],
    spots: { stock: [-24.8, 0.5, 3], body: [-1.4, -2.9, 1.9] },
    name: [-28, -2.8, -9.4, 0.9],
    slope: -9,
    nameLeft: [-4.6, -5.4, 11.8, -1.1],
    mag: false,
    keys: [['#663a1a', 0.12], ['#484233', 0.07], ['#3b5243', 0.09], ['#381d14', 0.07]],
    relief: 0.7,
    round: true
  },
  // The story is on the box with the ammunition.
  millrace: {
    zones: { body: [-5, -15, 12.6, 3], mag: [7.4, 3, 20.6, 18] },
    bare: [],
    spots: { body: [-1.8, -5, 2.2], mag: [14, 9, 3.2] },
    name: [10.8, 5.7, 17.2, 12.7],
    keys: [['#1c6a6b', 0.13], ['#d3c8aa', 0.12], ['#686749', 0.12], ['#c36020', 0.12]],
    relief: 0.25,
    round: true
  },
  hush: {
    zones: { stock: [-21.8, -9, -9.8, 3], body: [-9.8, -9, 23, 3], guard: [23, -9, 38, 1], grip: [-4.4, 1, 4.6, 11] },
    bare: [],
    spots: { stock: [-15.8, -2.4, 2.2], guard: [30, -3.2, 2] },
    name: [-9.2, -4.6, 9.4, -0.6],
    mag: false,
    keys: [['#6f411c', 0.12]],
    round: true
  },
  riveter: {
    zones: { body: [-7, -12, 37, -3.4], mag: [7.4, 0.8, 14.4, 12] },
    bare: [],
    spots: { mag: [10.7, 7.6, 2] },
    name: [-4.2, -7.45, 9.2, -5.7],
    slope: -5.6,
    slopeLeft: -5.6,
    bolt: true,
    keys: [['#b91b1c', 0.13], ['#1f5eac', 0.12]],
    round: true
  },
  // Lid up, name on the bowl.
  stoker: {
    zones: { body: [1.4, -6.5, 16.4, 3], guard: [1, -22, 17.4, -6.5], mag: [4.8, 1.4, 13.4, 14] },
    bare: [],
    spots: { guard: [9, -15, 5], mag: [9, 6, 2.6] },
    name: [3.6, -5.7, 14.2, -2.5],
    keys: [['#bb191b', 0.14], ['#121416', 0.08], ['#2d8539', 0.13]],
    rise: 7,
    round: true
  },
  breakwater: {
    zones: { body: [4, -13, 42, 0.4], guard: [43, -11, 50, 2] },
    keep: [12, -4.6, 2.5],
    bare: [],
    spots: { body: [10, -4.8, 3] },
    name: [15.2, -7.4, 38.6, -1.7],
    nameLeft: [18.8, -7.4, 38.8, -1.7],
    mag: false,
    keys: [['#b61f1c', 0.14], ['#e4dfd1', 0.16]],
    relief: 0.2,
    round: true
  }
};

export interface Words {
  font?: Letters;
  color?: string;
  /** Colour of the line round the letters, and how thick it is compared to their height. */
  line?: string;
  thick?: number;
  /** A second copy behind, down and to the right. */
  shadow?: string;
  turn?: number;
  /** No longer than this: the letters get narrower, and then smaller. */
  width?: number;
}

export interface Look {
  /** Degrees. */
  turn?: number;
  /** Colour and thickness of a border, for a picture 1 high. */
  line?: string;
  thick?: number;
  /** Must not be mirrored. */
  read?: boolean;
}

const rad = (deg: number): number => (deg * Math.PI) / 180;
const shapes = new Map<Motif, Path2D>();
const shapeOf = (m: Motif): Path2D => {
  let p = shapes.get(m);
  if (!p) shapes.set(m, (p = new Path2D(MOTIFS[m])));
  return p;
};

/** Paints one side of a gun. Everything but letters is mirrored for the left side, so that both match over the top. */
export class Brush {
  /** 0..1, always the same for the same gun, and on both sides. */
  public readonly roll: () => number;

  /** The upper and the lower edge of the lane. */
  public readonly top: number;
  public readonly low: number;

  constructor(
    public readonly c: CanvasRenderingContext2D,
    private plan: Plan,
    public readonly left: boolean,
    seed: string
  ) {
    this.roll = dice(seed);
    this.top = -LANE.up - (plan.rise ?? 0);
    this.low = this.top + HIGH;
  }

  /** What `work` paints only shows on these parts of the gun. */
  public on(zones: string, work: () => void): this {
    const { c } = this;
    c.save();
    c.beginPath();
    for (const z of zones.split(' ') as Zone[]) {
      const r = this.plan.zones[z];
      if (r) c.rect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
    }
    c.clip();
    work();
    c.restore();
    return this;
  }

  /** A flat place on this part, if there is one. */
  public at(zone: Zone, work: (x: number, y: number, r: number) => void): this {
    const s = this.plan.spots[zone];
    if (s) work(...s);
    return this;
  }

  public all(color: string | CanvasGradient | CanvasPattern): this {
    this.c.fillStyle = color;
    this.c.fillRect(-LANE.back, this.top, LONG, HIGH);
    return this;
  }

  /** One colour after another along the gun. */
  public fade(x0: number, x1: number, ...colors: string[]): this {
    const g = this.c.createLinearGradient(x0, 0, x1, 0);
    colors.forEach((k, i) => g.addColorStop(i / (colors.length - 1), k));
    return this.all(g);
  }

  /** Stripes across the gun: one of this colour every `step`. `turn` 0 is upright. */
  public stripes(color: string, step: number, wide: number, turn = 0, from = 0): this {
    const { c } = this;
    c.save();
    c.rotate(rad(turn));
    c.fillStyle = color;
    for (let x = from - 120; x < 120; x += step) c.fillRect(x, -120, wide, 240);
    c.restore();
    return this;
  }

  /** Stripes along the gun, from `y` down: height and colour, height and colour. An empty colour leaves what is there. */
  public bands(y: number, ...list: (number | string)[]): this {
    for (let i = 0; i < list.length; i += 2) {
      const h = list[i] as number;
      if (list[i + 1]) {
        this.c.fillStyle = list[i + 1] as string;
        this.c.fillRect(-LANE.back, y, LONG, h);
      }
      y += h;
    }
    return this;
  }

  public checks(color: string, size: number, turn = 0): this {
    const { c } = this;
    c.save();
    c.rotate(rad(turn));
    c.fillStyle = color;
    for (let i = Math.floor(-80 / size); i < 80 / size; i++) for (let j = Math.floor(-50 / size); j < 50 / size; j++) if ((i + j) & 1) c.fillRect(i * size, j * size, size, size);
    c.restore();
    return this;
  }

  /** Checked cloth: threads both ways, denser where they cross. */
  public plaid(size: number, ...threads: [color: string, at: number, wide: number, dense: number][]): this {
    const { c } = this;
    c.save();
    for (const [color, at, wide, dense] of threads) {
      c.fillStyle = color;
      c.globalAlpha = dense;
      for (let x = -LANE.back; x < LANE.front; x += size) c.fillRect(x + at * size, this.top, wide * size, HIGH);
      for (let y = Math.floor(this.top / size) * size; y < this.low; y += size) c.fillRect(-LANE.back, y + at * size, LONG, wide * size);
    }
    c.restore();
    return this;
  }

  public dots(color: string, step: number, r: number): this {
    const { c } = this;
    c.fillStyle = color;
    c.beginPath();
    for (let j = Math.floor(-24 / step); j < 24 / step; j++)
      for (let i = Math.floor(-52 / step); i < 84 / step; i++) {
        const x = (i + (j & 1) / 2) * step;
        const y = j * step * 0.87;
        c.moveTo(x + r, y);
        c.arc(x, y, r, 0, 7);
      }
    c.fill();
    return this;
  }

  /** Pointed lines along the gun, `lines` of them, one every `step` further down. */
  public zigzag(color: string, y: number, high: number, long: number, thick: number, step = 1, lines = 1): this {
    const { c } = this;
    c.strokeStyle = color;
    c.lineWidth = thick;
    c.lineJoin = 'miter';
    for (let n = 0; n < lines; n++) {
      c.beginPath();
      for (let i = 0, x = -LANE.back; x < LANE.front; i++, x += long / 2) c.lineTo(x, y + n * step + (i & 1 ? high : 0));
      c.stroke();
    }
    return this;
  }

  /** Round waves; everything below them gets the colour. */
  public waves(color: string, y: number, high: number, long: number, shift = 0): this {
    const { c } = this;
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(-LANE.back, this.low);
    for (let x = -LANE.back; x <= LANE.front; x += 0.5) c.lineTo(x, y + Math.sin(((x + shift) / long) * Math.PI * 2) * high * 0.5);
    c.lineTo(LANE.front, this.low);
    c.fill();
    return this;
  }

  /** Patches as on an army tent, one colour over the other. */
  public patches(size: number, ...colors: string[]): this {
    const { c, roll } = this;
    for (const color of colors) {
      c.fillStyle = color;
      for (let n = 0; n < 1100 / (size * size); n++) {
        const x = roll() * LONG - LANE.back;
        const y = roll() * HIGH + this.top;
        const w = size * (0.6 + roll());
        c.beginPath();
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2;
          const r = w * (0.35 + 0.35 * roll());
          c.lineTo(x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 0.75);
        }
        c.fill();
      }
    }
    return this;
  }

  public pic(m: Motif, x: number, y: number, size: number, color: string, o: Look = {}): this {
    const { c } = this;
    c.save();
    c.translate(x, y);
    if (o.read && this.left) c.scale(-1, 1);
    c.rotate(rad(o.turn ?? 0));
    c.scale(size / 256, size / 256);
    c.translate(-128, -128);
    const p = shapeOf(m);
    if (o.line) {
      c.strokeStyle = o.line;
      c.lineWidth = (o.thick ?? 0.16) * 256;
      c.lineJoin = 'round';
      c.stroke(p);
    }
    c.fillStyle = color;
    c.fill(p);
    c.restore();
    return this;
  }

  /** Places all over the gun, none closer to another than `gap`. */
  public strew(gap: number, one: (x: number, y: number, n: number) => void): this {
    const { roll } = this;
    const at: [number, number][] = [];
    for (let n = 0; n < 1200; n++) {
      const x = roll() * LONG - LANE.back;
      const y = roll() * HIGH + this.top;
      if (at.some(([a, b]) => (a - x) ** 2 + (b - y) ** 2 < gap * gap)) continue;
      at.push([x, y]);
      one(x, y, at.length - 1);
    }
    return this;
  }

  /** Small pictures all over, each a little different in size and turned by up to `turn` degrees. */
  public strewn(list: Motif[], colors: string[], size: number, gap: number, o: Look = {}): this {
    const { roll } = this;
    return this.strew(gap, (x, y, n) => {
      this.pic(list[n % list.length], x, y, size * (0.75 + 0.5 * roll()), colors[Math.floor(roll() * colors.length)], { ...o, turn: (roll() - 0.5) * 2 * (o.turn ?? 180) });
    });
  }

  /** Letters with their middle at this place. `high`: how tall the word is from its highest to its lowest point. */
  public words(text: string, x: number, y: number, high: number, o: Words = {}): this {
    const { c } = this;
    c.save();
    c.translate(x, y);
    if (this.left) c.scale(-1, 1);
    c.rotate(rad(o.turn ?? 0));
    c.font = faceOf(o.font ?? 'wide');
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    const m = c.measureText(text);
    const up = m.actualBoundingBoxAscent;
    const down = m.actualBoundingBoxDescent;
    const from = -m.actualBoundingBoxLeft;
    const long = m.actualBoundingBoxRight - from;
    let k = high / (up + down);
    let narrow = 1;
    if (o.width && long * k > o.width) {
      narrow = Math.max(0.72, o.width / (long * k));
      k = Math.min(k, o.width / (long * narrow));
    }
    c.scale(k * narrow, k);
    c.translate(-from - long / 2, (up - down) / 2);
    c.lineJoin = 'round';
    const thick = (up + down) * (o.thick ?? 0.3);
    if (o.shadow) {
      const d = (up + down) * 0.13;
      c.fillStyle = c.strokeStyle = o.shadow;
      c.lineWidth = o.line ? thick : 1;
      c.strokeText(text, d, d);
      c.fillText(text, d, d);
    }
    if (o.line) {
      c.strokeStyle = o.line;
      c.lineWidth = thick;
      c.strokeText(text, 0, 0);
    }
    c.fillStyle = o.color ?? '#fff';
    c.fillText(text, 0, 0);
    c.restore();
    return this;
  }

  /** The gun's name, as large as it goes where there is room for it, over more lines if it has any. `plate`: a plate behind it, and a line on that. */
  public name(text: string, o: Words & { plate?: string; edge?: string } = {}): this {
    const [x0, y0, x1, y1] = (this.left && this.plan.nameLeft) || this.plan.name;
    const w = x1 - x0;
    const h = y1 - y0;
    const x = (x0 + x1) / 2;
    const y = (y0 + y1) / 2;
    const slope = (this.left ? this.plan.slopeLeft : this.plan.slope) ?? 0;
    if (o.plate) this.plate(x, y, w + 0.6, h + 0.5, o.plate, o.edge, slope);
    const lines = text.split('\n');
    const high = h / lines.length;
    lines.forEach((t, i) => this.words(t, x, y0 + (i + 0.5) * high, high * (o.plate ? 0.7 : 0.86), { width: w * 0.95, turn: this.left ? -slope : slope, ...o }));
    return this;
  }

  /** A sticker, a sign, a window: `x` and `y` in its middle. */
  public plate(x: number, y: number, w: number, h: number, color: string, line?: string, turn = 0, round = 0.4, thick = 0.18): this {
    const { c } = this;
    c.save();
    c.translate(x, y);
    c.rotate(rad(turn));
    c.beginPath();
    c.roundRect(-w / 2, -h / 2, w, h, round);
    c.fillStyle = color;
    c.fill();
    if (line) {
      c.strokeStyle = line;
      c.lineWidth = thick;
      c.stroke();
    }
    c.restore();
    return this;
  }

  /** A line through these points: x, y, x, y... */
  public line(color: string, thick: number, ...points: number[]): this {
    const { c } = this;
    c.strokeStyle = color;
    c.lineWidth = thick;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.stroke();
    return this;
  }

  /** A shape with these corners. */
  public shape(color: string, ...points: number[]): this {
    const { c } = this;
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.fill();
    return this;
  }

  public ball(color: string, x: number, y: number, r: number, line?: string, thick = 0.2): this {
    const { c } = this;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    if (color) {
      c.fillStyle = color;
      c.fill();
    }
    if (line) {
      c.strokeStyle = line;
      c.lineWidth = thick;
      c.stroke();
    }
    return this;
  }

  /** A star with many points, as on price tags. */
  public burst(color: string, x: number, y: number, r: number, points = 14, deep = 0.78): this {
    const p: number[] = [];
    for (let i = 0; i < points * 2; i++) {
      const a = (i / points) * Math.PI;
      const q = i & 1 ? r * deep : r;
      p.push(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    return this.shape(color, ...p);
  }

  /** Small chips and scratches: what is under the paint shows again. */
  public wear(much = 1): this {
    const { c, roll } = this;
    c.save();
    c.globalCompositeOperation = 'destination-out';
    for (let n = 0; n < 70 * much; n++) {
      const x = roll() * LONG - LANE.back;
      const y = roll() * HIGH + this.top;
      const r = 0.08 + 0.3 * roll() ** 3;
      c.beginPath();
      for (let i = 0; i < 6; i++) c.lineTo(x + Math.cos(i) * r * (0.6 + 1.2 * roll()), y + Math.sin(i) * r * (0.5 + 0.8 * roll()));
      c.fill();
    }
    c.lineWidth = 0.06;
    for (let n = 0; n < 40 * much; n++) {
      const x = roll() * LONG - LANE.back;
      const y = roll() * HIGH + this.top;
      c.globalAlpha = 0.3 + 0.6 * roll();
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + (roll() - 0.3) * 5, y + (roll() - 0.5) * 1.6);
      c.stroke();
    }
    c.restore();
    return this;
  }

  /** From here on, paint only stays where this gun takes any. */
  public mask(): this {
    const { c, plan } = this;
    if (!plan.keys) return this;
    c.beginPath();
    for (const [a, b, x, y] of [...Object.values(plan.zones), ...(plan.also ?? [])]) c.rect(a, b, x - a, y - b);
    c.clip();
    return this;
  }

  /** Takes the paint off where the gun has none. */
  public bare(): void {
    const { c, plan } = this;
    for (const [a, b, x, y] of plan.bare) c.clearRect(a, b, x - a, y - b);
    if (!plan.keep || this.left) return;
    c.save();
    c.globalCompositeOperation = 'destination-out';
    this.ball('#000', ...plan.keep);
    c.restore();
  }
}
