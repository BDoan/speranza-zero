import type * as THREE from 'three';
import { assets } from '../../assets/loader';
import { GAME } from '../../config/names';
import type { HouseData } from '../../world/house';
import type { Stretch } from '../../world/solids';
import type { Valley } from '../../world/valley';
import { Field, loops, soften } from './loops';

/** Shapes seen from above, in metres: x to the right, z down. Whoever stands on the floor sees them like this. */
export interface Layer {
  /** What lies far below somebody who stands on a roof. */
  below: Path2D;
  /** What one stands on. */
  floor: Path2D;
  /** Stairs and ramps, and the edges of their steps. */
  stairs: Path2D;
  steps: Path2D;
  /** Rock and concrete that is as thick as a room and higher than one. */
  mass: Path2D;
  walls: Path2D;
  /** Other things that nobody looks over: containers, columns, wardrobes. */
  blocks: Path2D;
  /** What one can look over: tables, cars, low walls. */
  things: Path2D;
  /** What hangs over the head: roofs, bridges. */
  roofs: Path2D;
}

/** A room: its name, its middle, and how far it goes from wall to wall. */
interface Room {
  text: string;
  x: number;
  z: number;
  wide: number;
}

/** Something that has its name written over it, or under it where there is more room. */
interface Name {
  text: string;
  x: number;
  z0: number;
  z1: number;
  /** Written on the roof of a building that nobody gets into. */
  roof?: boolean;
}

/** One floor of a house. */
export interface Storey extends Layer {
  y: number;
  name: string;
  /** A number or a letter, for its button. */
  sign: string;
  /** Under the sky, with nothing round it but what is far below. */
  open: boolean;
  rooms: Room[];
}

export interface House {
  name: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** From the lowest to the highest. */
  storeys: Storey[];
}

export interface Tree {
  x: number;
  z: number;
  r: number;
  pine: boolean;
}

/** Rooms whose floors differ less than this are on one floor: metres. */
const SAME = 1.25;
/** In metres over the floor: a thing up to here is a kerb; from here on it hides a head; under what starts here one can walk. */
const KERB = 0.28;
const HEAD = 1.55;
const OVER = 1.95;
/** Half the thickness of the strongest wall, and from where on something counts as rock. */
const WALL = 0.36;
const ROCK = 1.3;
/** Dots along one side of the pictures that tell what lies on the ground. */
const FINE = 256;
/** The mountains around the place: how far out the map shows them, how many metres their heights lie apart, and a line every so many metres up. */
const FAR = { reach: 120, step: 2.5, rise: 5 };

const layer = (): Layer => ({ below: new Path2D(), floor: new Path2D(), stairs: new Path2D(), steps: new Path2D(), mass: new Path2D(), walls: new Path2D(), blocks: new Path2D(), things: new Path2D(), roofs: new Path2D() });

/** Lets the game draw a picture between two pieces of work. */
const breathe = (): Promise<void> => new Promise((ok) => setTimeout(ok));

/** A turned box: its middle, half its length and width, and how it is turned. */
function quad(p: Path2D, x: number, z: number, hx: number, hz: number, yaw: number): void {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const at = (u: number, w: number): [number, number] => [x + u * c + w * s, z - u * s + w * c];
  p.moveTo(...at(-hx, -hz));
  p.lineTo(...at(hx, -hz));
  p.lineTo(...at(hx, hz));
  p.lineTo(...at(-hx, hz));
  p.closePath();
}

/** The floor of a house that somebody at this height stands on. */
export function storeyAt(h: House, y: number): Storey {
  let at = h.storeys[0];
  for (const s of h.storeys) if (s.y <= y + 0.9) at = s;
  return at;
}

/**
 * What the map of a place is drawn from. It is worked out once, from the lists that the place itself is built from:
 * whatever is new in the valley is on the map without anybody drawing it.
 */
export class Land {
  /** The stretch whose ground is known. */
  public readonly area: Stretch;
  /** Where one can walk. */
  public readonly reach: { x0: number; z0: number; x1: number; z1: number };
  /** Everything higher than `y`, one shape on the other: in the valley, and round it. */
  public readonly heights: { y: number; path: Path2D }[] = [];
  public readonly slopes: { y: number; path: Path2D }[] = [];
  public meadows = new Path2D();
  public tracks = new Path2D();
  public roads = new Path2D();
  public readonly water = new Path2D();
  /** The same once more: least and greatest x and z, and how high it stands. */
  private surface: [number, number, number, number, number][] = [];
  /** Light and shadow on the slopes: in the valley, and round it. */
  public readonly shades: ({ canvas: HTMLCanvasElement } & Stretch)[] = [];
  public readonly open = layer();
  public readonly trees: Tree[] = [];
  public readonly bushes = new Path2D();
  /** `home`: it takes the player home. */
  public readonly ropes: { sign: string; home: boolean; points: [number, number][] }[];
  public readonly houses: House[] = [];
  public readonly names: Name[] = [];

  private constructor(private valley: Valley) {
    const { solids, data } = valley;
    this.area = solids.area;
    const L = solids.limit;
    this.reach = { x0: L.minX, z0: L.minZ, x1: L.maxX, z1: L.maxZ };
    this.ropes = data.lifts.map((l) => ({ sign: l.sign, home: data.stations.some((s) => s.sign === l.sign && s.exit), points: l.path.map((p): [number, number] => [p[0], p[2]]) }));
    // The walls stand round the area.
    this.names = [
      ...(data.landmarks ?? []).map(([x, z, text]) => ({ text, x, z0: z, z1: z, roof: true })),
      ...data.shelters.map(([x, z, , hz, text]) => ({ text, x, z0: z - hz - 0.5, z1: z + hz + 0.5 }))
    ];
  }

  /** Takes a tenth of a second in all, in small pieces. */
  public static async of(valley: Valley): Promise<Land> {
    const land = new Land(valley);
    await land.relief();
    await land.mountains();
    await land.cover();
    land.pools();
    land.plants();
    await breathe();
    land.build();
    return land;
  }

  /** The ground of the valley, with a line for every metre. */
  private async relief(): Promise<void> {
    const { x0, z0, wide, deep } = this.area;
    const f = soften({ v: this.valley.solids.heights, across: wide + 1, down: deep + 1, step: 1, x0, z0 }, 1);
    let top = -Infinity;
    for (const h of f.v) top = Math.max(top, h);
    for (let y = 1; y < top; y++) {
      await breathe();
      this.heights.push({ y, path: loops(f, y) });
    }
    this.light(f);
  }

  /** Paints the side of the slopes that lies away from the light. It comes from the upper left, as on every map. */
  private light({ v, across, down, step, x0, z0 }: Field): void {
    const canvas = document.createElement('canvas');
    canvas.width = across;
    canvas.height = down;
    const g = canvas.getContext('2d')!;
    const im = g.createImageData(across, down);
    const at = (i: number, j: number): number => v[Math.max(0, Math.min(down - 1, j)) * across + Math.max(0, Math.min(across - 1, i))];
    for (let j = 0; j < down; j++) {
      for (let i = 0; i < across; i++) {
        const lit = (at(i + 1, j) - at(i - 1, j) + at(i, j + 1) - at(i, j - 1)) / (2 * step);
        const c = lit > 0 ? 255 : 0;
        im.data.set([c, c, c, Math.min(1, Math.abs(lit) * 0.55) * (c ? 30 : 100)], (j * across + i) * 4);
      }
    }
    g.putImageData(im, 0, 0);
    this.shades.push({ canvas, x0: x0 - step / 2, z0: z0 - step / 2, wide: across * step, deep: down * step });
  }

  /** Reads the heights off the mountains that the place is surrounded with. */
  private async mountains(): Promise<void> {
    const m = this.valley.group.getObjectByName('mountains') as THREE.Mesh | undefined;
    if (!m) return;
    const { reach, step } = FAR;
    const { x0, z0, wide, deep } = this.area;
    const across = Math.round((wide + reach * 2) / step) + 1;
    const down = Math.round((deep + reach * 2) / step) + 1;
    const f: Field = { v: new Float32Array(across * down), across, down, step, x0: x0 - reach, z0: z0 - reach };
    const { position } = m.geometry.attributes;
    const index = m.geometry.index!;
    const at = (corner: number): [number, number, number] => {
      const i = index.getX(corner);
      return [(position.getX(i) - f.x0) / step, (position.getZ(i) - f.z0) / step, position.getY(i)];
    };
    for (let t = 0; t < index.count; t += 3) {
      const [ax, az, ay] = at(t);
      const [bx, bz, by] = at(t + 1);
      const [cx, cz, cy] = at(t + 2);
      const size = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (!size) continue;
      for (let j = Math.max(0, Math.ceil(Math.min(az, bz, cz))); j <= Math.min(down - 1, Math.max(az, bz, cz)); j++) {
        for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); i <= Math.min(across - 1, Math.max(ax, bx, cx)); i++) {
          const b = ((i - ax) * (cz - az) - (cx - ax) * (j - az)) / size;
          const c = ((bx - ax) * (j - az) - (i - ax) * (bz - az)) / size;
          if (b >= 0 && c >= 0 && b + c <= 1) f.v[j * across + i] = ay + (by - ay) * b + (cy - ay) * c;
        }
      }
    }
    this.light(f);
    let top = 0;
    for (const h of f.v) top = Math.max(top, h);
    for (let y = FAR.rise; y < top; y += FAR.rise) {
      await breathe();
      this.slopes.push({ y, path: loops(f, y) });
    }
  }

  /** What lies on the ground: meadow, gravel, asphalt. */
  private async cover(): Promise<void> {
    const im = await assets.pixels('level/splat.webp');
    const { x0, z0, wide } = this.area;
    const k = im.width / FINE;
    const across = FINE;
    const down = im.height / k;
    const step = wide / across;
    const shape = async (channel: number, r: number, level: number): Promise<Path2D> => {
      await breathe();
      const v = new Float32Array(across * down);
      for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) v[j * across + i] = im.data[(Math.floor((j + 0.5) * k) * im.width + Math.floor((i + 0.5) * k)) * 4 + channel];
      const f: Field = { v, across, down, step, x0: x0 + step / 2, z0: z0 + step / 2 };
      return loops(soften(f, r), level);
    };
    this.meadows = await shape(0, 3, 105);
    this.tracks = await shape(1, 1, 125);
    this.roads = await shape(2, 1, 125);
  }

  private pools(): void {
    this.valley.group.traverse((o) => {
      if (o.name !== 'water') return;
      const { geometry, position } = o as THREE.Mesh;
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      this.water.rect(position.x + min.x, position.z + min.z, max.x - min.x, max.z - min.z);
      this.surface.push([position.x + min.x, position.z + min.z, position.x + max.x, position.z + max.z, position.y + max.y]);
    });
  }

  private plants(): void {
    const { trees, bushes } = this.valley.data;
    const { x0, z0, wide, deep } = this.area;
    for (const [kind, x, , z, s] of trees) if (x > x0 && x < x0 + wide && z > z0 && z < z0 + deep) this.trees.push({ x, z, r: (kind === 'pine' ? 1.15 : 1.7) * s, pine: kind === 'pine' });
    for (const [x, , z, r] of bushes) {
      this.bushes.moveTo(x + r * 0.8, z);
      this.bushes.arc(x, z, r * 0.8, 0, Math.PI * 2);
    }
  }

  /** Sorts everything solid by what it is to somebody who stands beside it. */
  private build(): void {
    const { solids, data, house, works, cinema, store } = this.valley;
    this.houses.push(this.house(GAME.hotel, house.data), this.house(GAME.hall, works.data, 'BG1D'), this.house('LUX', cinema.data, 'SB'), this.house('GALERIE', store.data));
    const inside = (x: number, z: number): House | undefined => this.houses.find((h) => x > h.x0 - 0.8 && x < h.x1 + 0.8 && z > h.z0 - 0.8 && z < h.z1 + 0.8);
    const drowned = (x: number, z: number, high: number): boolean => this.surface.some(([x0, z0, x1, z1, y]) => x > x0 && x < x1 && z > z0 && z < z1 && high < y);
    /** `wide`: half of its smaller side. */
    const sort = (x: number, z: number, low: number, high: number, wide: number, add: (p: Path2D) => void): void => {
      const h = inside(x, z);
      for (const l of h?.storeys ?? [this.open]) {
        const foot = h ? (l as Storey).y : solids.height(x, z, (low + high) / 2);
        if (high < foot + KERB) {
          if (h && (l as Storey).open && wide > ROCK && !drowned(x, z, high)) add(l.below);
          continue;
        }
        if (low > foot + OVER) {
          if (!h && wide > ROCK) add(l.roofs);
        } else if (high < foot + HEAD) add(l.things);
        else add(wide < WALL ? l.walls : wide > ROCK && high > foot + 5 ? l.mass : l.blocks);
      }
    };
    for (const [x, y, z, hx, hy, hz, yaw] of data.boxes) sort(x, z, y - hy, y + hy, Math.min(hx, hz), (p) => quad(p, x, z, hx, hz, yaw));
    for (const [x, y, z, r, h] of data.cyls)
      sort(x, z, y, y + h, r, (p) => {
        p.moveTo(x + r, z);
        p.arc(x, z, r, 0, Math.PI * 2);
      });
    for (const [x, z, hx, hz, yaw, y0, y1, thick] of data.floors) {
      const h = thick === undefined ? undefined : inside(x, z);
      const flat = Math.abs(y1 - y0) < 0.3;
      for (const l of h?.storeys ?? [this.open]) {
        const y = h ? (l as Storey).y : y0;
        // Stairs are on the floor that they start from, and on the one that they lead to.
        if (h && (flat ? Math.abs(y0 - y) > 0.35 : Math.max(y0, y1) < y - 0.3 || Math.min(y0, y1) > y + 1.8)) continue;
        quad(flat ? l.floor : l.stairs, x, z, hx, hz, yaw);
        const steps = flat ? 0 : Math.round(hx / 0.17);
        for (let i = 1; i < steps; i++) {
          const u = hx * ((2 * i) / steps - 1);
          quad(l.steps, x + u * Math.cos(yaw), z - u * Math.sin(yaw), 0, hz, yaw);
        }
      }
    }
  }

  /** A house has a floor at every height where it has rooms with a name. `signs`: a letter for each, from the lowest to the highest. */
  private house(name: string, { places, tops = [] }: HouseData, signs = ''): House {
    const h: House = { name: name.toUpperCase(), x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity, storeys: [] };
    const area = ([x0, z0, x1, z1]: (typeof places)[number]): number => (x1 - x0) * (z1 - z0);
    // The largest first: it gives the floor its name, the others are rooms on it.
    for (const p of [...places, ...tops].sort((a, b) => area(b) - area(a))) {
      const [x0, z0, x1, z1, y, text] = p;
      h.x0 = Math.min(h.x0, x0);
      h.z0 = Math.min(h.z0, z0);
      h.x1 = Math.max(h.x1, x1);
      h.z1 = Math.max(h.z1, z1);
      const s = h.storeys.find((q) => Math.abs(q.y - y) < SAME);
      if (!s) {
        // It need not say the name of the house twice.
        h.storeys.push({ ...layer(), y, open: tops.includes(p), name: text === h.name ? 'GROUND FLOOR' : text, sign: /\d/.exec(text)?.[0] ?? (text.startsWith('ROOF') ? 'R' : text.split(' ').pop()![0]), rooms: [] });
        continue;
      }
      // Two halves of one room have one name.
      const twin = s.rooms.find((r) => r.text === text);
      if (twin) Object.assign(twin, { x: (twin.x + (x0 + x1) / 2) / 2, z: (twin.z + (z0 + z1) / 2) / 2, wide: twin.wide + x1 - x0 });
      else s.rooms.push({ text, x: (x0 + x1) / 2, z: (z0 + z1) / 2, wide: x1 - x0 });
    }
    h.storeys.sort((a, b) => a.y - b.y);
    h.storeys.forEach((q, i) => (q.sign = signs[i] ?? q.sign));
    return h;
  }
}
