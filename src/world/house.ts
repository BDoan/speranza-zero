import * as THREE from 'three';
import { assets } from '../assets/loader';
import { detailReady, draw, refine } from '../engine/detail';
import { LIGHT_TOP, mainsAt, saleAt, weatherUniforms } from './materials';
import { OPEN_AIR, Part, Sight, Way } from './sight';
import type { Sheet } from '../fx/wrecks';
import type { SolidData } from './solids';
import { Baked, buildingMaterial, decalMaterial, ironMaterial, lakeMaterial, pieceMaterial, SurfaceStack } from './surfaces';

/** A grid of places where light was measured: least x and z, squares along x and z, floors, height of the lowest, from floor to floor, how wide a square is. */
type Grid = [number, number, number, number, number, number, number, number];

/** The lists of a house, written by tools/art/light.py (`dressed`). Numbers are metres in the game's axes. */
export interface HouseData {
  /** What each kind of furniture is called. */
  pieces: string[];
  /** The box round each kind of furniture: least and greatest x, y, z. */
  boxes: number[][];
  /** Copies: kind, x, y, z, turn (4), scale, zone, colour, shade. */
  rows: [number, number, number, number, number, number, number, number, number, number, string | null, number][];
  lamps: [number, number, number, string, number, number][];
  /** x, height, z, size. */
  fires: [number, number, number, number][];
  /** Things to search: x, height, z, turn, kind; then the name of a loose one, or the rows of furniture with its doors shut and open. */
  cases: [number, number, number, number, string, (number | string)?, number?][];
  /** Rooms with a name, the special ones first: least and greatest x and z, height of the floor, name, how high it is. */
  places: [number, number, number, number, number, string, number?][];
  /** What one can walk on over its rooms, written like a room: the map has a floor for it. */
  tops?: HouseData['places'];
  /** The rooms beside the open hall, the same on every floor: least and greatest x and z. */
  rooms: [number, number, number, number][];
  /** Light round people. The last grid that holds a place counts: finer ones lie inside the first. None in the open air. */
  people: Grid[];
  /** Streets and squares under the sky: the light there is the light near the ground, and one sees far. */
  open?: boolean;
  /** It has lamps that only burn when the mains are on. */
  main: boolean;
  /** It is a cinema: `main` burns as long as no film runs. */
  film?: boolean;
  /** It is a department store: `main` goes on floor by floor, once the sale begins. */
  sale?: boolean;
  /** Pieces that move, by name: their rows. */
  loose?: Record<string, number>;
  /** Pieces that take turns, by name: the row that stands there at first, and the other. */
  swaps?: Record<string, [number, number]>;
  /** What stops people and shots while a gate is shut, by name: a box for Solids. */
  shut?: Record<string, number[]>;
  /** A house that is cut into parts, because one never sees more than a few of them, and the openings between them. */
  parts?: Part[];
  ways?: Way[];
  /** A house that stands apart from the valley: its own ground, all at one height, and all that is solid there. */
  alone?: SolidData & { floor: number };
  /** Furniture that comes and goes as somebody builds: row, the steps it is there from and to, and its solid boxes from and up to. */
  stages?: Record<string, [number, number, number, number, number][]>;
  /** Places with a name: x, height, z, and which way one looks there. */
  spots?: Record<string, [number, number, number, number]>;
}

/** One kind of furniture, taken apart into plain numbers. */
interface Kit {
  at: Float32Array;
  normal: Float32Array;
  uv: Int16Array;
  color: Uint8Array;
  open: Float32Array;
  index: Uint32Array | Uint16Array;
  /** For each piece: first corner, corners, first index, indices. */
  parts: [number, number, number, number][];
}

/** Zones of the hotel (tools/art/hotel.py): outside, the open hall, then those with rooms, and the torn corner. */
const OUT = 0;
const HALL = 1;
const TORN = 7;
/** Up to where furniture is drawn: how far off, and how many metres above and below, for eyes in front of the house and inside. */
interface Range {
  front: [number, number];
  inside: [number, number];
}
const RANGE: Record<number, Range> = {
  [OUT]: { front: [75, 99], inside: [75, 99] },
  [HALL]: { front: [36, 99], inside: [36, 99] },
  [TORN]: { front: [90, 99], inside: [21, 5.2] }
};
/** From inside one only looks into the rooms of the same floor. */
const ROOMS: Range = { front: [36, 8.8], inside: [21, 1.3] };
/** What stands in the corridors shows across the open hall, from other floors too. */
const CORRIDORS: Range = { front: [36, 8.8], inside: [36, 5.2] };

/** In a house of parts it depends on the openings. This far one sees furniture through them, from outside and from inside. */
const PARTED: Range = { front: [48, 99], inside: [90, 99] };
/** The furniture of a large part is drawn in pieces of so many metres. */
const PIECE = 18;

/** In a town: how large its pieces are, from which size on a thing belongs to the look of the houses, and how far one sees the smaller ones. */
const TOWN = { piece: 34, large: 2.15, far: 52 };

/** A house that stands apart is one hall: all of it shows, in pieces of so many metres. */
const HALL_PIECE = 9;

/** From here on (metres) furniture is drawn with fewer triangles. */
const SIMPLE = [9, 20];

/** A picture belongs to a piece of furniture if it lies in its box or no more than this (metres) in front of it. */
const STUCK = 0.02;

/** The zone of the machine hall (tools/art/powerhouse.py) that is made of small rooms. */
const CREW = 3;

/** Furniture that is drawn in one go: a room, or a corner of the hall on one floor. */
interface Cell extends Range {
  mesh: THREE.Mesh;
  box: THREE.Box3;
  zone: number;
}

/** The corners of a piece in the mesh it belongs to and, once it has been moved, where they are when it is there. */
interface Spot {
  shape: THREE.BufferGeometry;
  corners: THREE.BufferAttribute;
  first: number;
  count: number;
  home?: Float32Array;
}

/** A house full of furniture: walls with their own light pictures, rooms that are only drawn when somebody is near. */
export class House {
  public readonly group = new THREE.Group();
  /** From the hall to the air over the roof garden. */
  public readonly bounds = new THREE.Box3();
  /** Pieces that move, by name. */
  public readonly loose = new Map<string, THREE.Mesh>();
  /** What shows through its doors, where the house is made of parts. */
  public readonly sight: Sight | null = null;
  private cells: Cell[] = [];
  private walls: { mesh: THREE.Mesh; zone: number }[] = [];
  /** The pictures on its walls and its furniture. */
  private sheets: Sheet[] = [];
  /** Where to find each piece of furniture, by row. */
  private spots = new Map<number, Spot>();
  /** Those that somebody has broken: back in their places with the next raid. */
  private broken = new Set<number>();
  /** Pieces that came or went before the furniture was there. */
  private early = new Map<number, boolean>();

  private constructor(public readonly name: string, public readonly data: HouseData, private light: Lamplight[]) {
    this.group.name = 'house';
    for (const [x0, z0, x1, z1, y, , tall = 5] of data.places) this.bounds.union(new THREE.Box3(new THREE.Vector3(x0, y - 1, z0), new THREE.Vector3(x1, y + tall - 1, z1)));
    if (data.parts && data.ways) this.sight = new Sight(data.parts, data.ways);
  }

  /** Its lists, and the light round people in it: enough to walk, search and fight there. `name`: its folder in the game's files. */
  public static async load(name: string): Promise<House> {
    const data = await assets.json<HouseData>(`${name}/house.json`);
    return new House(name, data, data.people.length ? readPeople(await assets.pixels(`${name}/people.png`), data) : []);
  }

  /** Fetches its walls and its furniture and puts them up. That may come later: the house works without being seen. */
  public async build(stack: SurfaceStack, aniso: number): Promise<this> {
    await Promise.all([this.wall(stack, aniso), this.dress(stack)]);
    return this;
  }

  /** Only its walls: all one sees from far away. */
  public async wall(stack: SurfaceStack, aniso: number): Promise<this> {
    const { name, data } = this;
    const [shell, light, sun, lamp, main, film, signs] = await Promise.all([
      assets.model(`${name}/shell.glb`),
      assets.texture(`${name}/light.webp`, { srgb: true, channel: 1 }),
      assets.texture(`${name}/sun.webp`, { red: true, channel: 1 }),
      data.open ? undefined : assets.texture(`${name}/lamp.webp`, { srgb: true, channel: 1 }),
      data.main ? assets.texture(`${name}/main.webp`, { srgb: true, channel: 1 }) : undefined,
      data.film ? assets.texture(`${name}/film.webp`, { srgb: true, channel: 1 }) : undefined,
      assets.texture(`${name}/signs.webp`, { srgb: true, aniso })
    ]);
    const baked: Baked = { light, sun, lamp, main, film, sale: data.sale };
    const wall = buildingMaterial(stack, baked);
    const looks: Record<string, THREE.Material> = { decal: decalMaterial(signs, baked), iron: ironMaterial(signs, baked), water: lakeMaterial() };
    for (const m of standing(shell.scene)) {
      const [kind, zone] = m.name.split('_');
      m.material = looks[kind] ?? wall;
      m.receiveShadow = true;
      if (kind === 'decal') {
        m.renderOrder = 1;
        this.sheets.push(...sheetsOf(m));
      }
      this.walls.push({ mesh: m, zone: Number(zone ?? -1) });
      this.group.add(m);
    }
    return this;
  }

  /** What stands in it. */
  public async dress(stack: SurfaceStack): Promise<this> {
    const [kit, pieces] = await Promise.all([assets.model(`${this.name}/kit.glb`), assets.pixels(`${this.name}/pieces.png`)]);
    await this.furnish(readKit(kit.scene), pieces, pieceMaterial(stack, this.data));
    return this;
  }

  /** Is there something to see of it yet? */
  public get built(): boolean {
    return this.cells.length > 0;
  }

  /** Shows all of it at once for as long as `render` takes, so that the graphics chip has seen everything before somebody walks in. */
  public display(render: () => void): void {
    const all = this.group.children;
    for (const m of all) [m.visible, m.frustumCulled] = [true, false];
    render();
    for (const m of all) m.frustumCulled = true;
  }

  /** Joins the copies of furniture that stand together, a few at a time so that nothing on the screen stops. */
  private async furnish(kit: Kit, light: ImageData, mat: THREE.Material): Promise<void> {
    const { rows, boxes, loose = {} } = this.data;
    const n = rows.length;
    const lit = decode(light);
    const cells = new Map<string, { zone: number; range: Range; list: number[] }>();
    await detailReady;
    rows.forEach((r, i) => {
      if (Object.values(loose).includes(i)) return;
      const [where, range] = this.corner(r);
      const key = `${r[9]}|${where}`;
      const cell = cells.get(key);
      if (cell) cell.list.push(i);
      else cells.set(key, { zone: r[9], range, list: [i] });
    });
    for (const [key, { zone, range, list }] of cells) {
      const mesh = new THREE.Mesh(this.join(kit, boxes, list, lit, n), mat);
      // While everything that opens still stands there both open and shut.
      while (!refine(mesh.geometry, true));
      mesh.name = `rooms_${key}`;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      this.cells.push({ mesh, box: this.reach(mesh.geometry.boundingBox!), zone, ...range });
      this.group.add(mesh);
      await new Promise((ok) => setTimeout(ok));
    }
    for (const [name, row] of Object.entries(loose)) {
      const [, x, y, z] = rows[row];
      const mesh = new THREE.Mesh(this.join(kit, boxes, [row], lit, n).translate(-x, -y, -z), mat);
      mesh.name = name;
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      this.loose.set(name, mesh);
      this.group.add(mesh);
    }
    const early = [...this.early];
    this.shut();
    for (const [row, on] of early) this.show(row, on);
  }

  /** Furniture with the same answer is drawn in one go: a room, a floor, a corner of the hall, a street. And from how far. */
  private corner([kind, x, y, z, , , , , size, zone]: HouseData['rows'][number]): [string, Range] {
    const { boxes, people, rooms, open, alone } = this.data;
    if (alone) return [`${Math.floor(x / HALL_PIECE)}|${Math.floor(z / HALL_PIECE)}`, { front: [Infinity, 99], inside: [Infinity, 99] }];
    if (open) {
      const b = boxes[kind];
      const large = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) * size > TOWN.large;
      const far: [number, number] = [large ? Infinity : TOWN.far, 99];
      return [`${large ? 'large' : 'small'}|${Math.floor(x / TOWN.piece)}|${Math.floor(z / TOWN.piece)}`, { front: far, inside: far }];
    }
    const room = rooms.findIndex(([a, b, c, d]) => x > a && x < c && z > b && z < d);
    if (this.sight) return [zone === CREW || this.data.film || this.data.sale ? `${room}|${room >= 0 ? 0 : Math.floor(x / PIECE)}` : `-1|${Math.floor(x / PIECE)}`, PARTED];
    const [x0, z0, nx, nz, , y0, step] = people[0];
    const floor = Math.round((y - y0 - 0.6) / step);
    const inRoom = zone > HALL && zone !== TORN && room >= 0;
    const where = inRoom ? room : `${x < x0 + nx / 2 ? 'w' : 'e'}${z < z0 + nz / 2 ? 'n' : 's'}`;
    return [`${zone === OUT ? Math.min(floor, 5) : floor}|${where}`, RANGE[zone] ?? (inRoom ? ROOMS : CORRIDORS)];
  }

  /** What hangs in a room as high as two floors can be seen from the lower one. */
  private reach(box: THREE.Box3): THREE.Box3 {
    const { places } = this.data;
    const c = box.getCenter(P);
    const name = this.place(c);
    const out = box.clone();
    for (const [x0, z0, x1, z1, y, text] of places) if (text === name && c.x > x0 && c.x < x1 && c.z > z0 && c.z < z1) out.min.y = Math.min(out.min.y, y);
    return out;
  }

  /** Just before the doors of a piece that opens, as high as hands are: where its sign hangs. */
  public front(i: number): THREE.Vector3 {
    const turn = this.data.cases[i][3];
    const [piece, x, y, z] = this.data.rows[this.doors(i)![0]];
    const [, , , , tall, deep] = this.data.boxes[piece];
    return new THREE.Vector3(x + Math.sin(turn) * (deep + 0.08), y + Math.min(1.05, tall * 0.6), z + Math.cos(turn) * (deep + 0.08));
  }

  /** The rows of a piece that opens: shut, and with its doors open. */
  private doors(i: number): [number, number] | null {
    const [shut, open] = this.data.cases[i].slice(5);
    return open === undefined ? null : [Number(shut), Number(open)];
  }

  /** Opens a wardrobe or a safe: the shut one goes, the same with its doors open takes its place. */
  public open(i: number): void {
    const pair = this.doors(i);
    if (!pair) return;
    this.show(pair[0], false);
    this.show(pair[1], true);
  }

  /** Which of two pieces that take turns stands there: the second or the first. */
  public turn(name: string, second: boolean): void {
    const pair = this.data.swaps?.[name];
    if (!pair) return;
    this.show(pair[0], !second);
    this.show(pair[1], second);
  }

  /** Furnishes a part of the house as it is at this step of building. */
  public furnishAs(name: string, step: number): void {
    for (const [row, from, to] of this.data.stages?.[name] ?? []) this.show(row, step >= from && step <= to);
  }

  /** Shuts everything again for the next raid, and puts back what was broken. */
  public shut(): void {
    this.whole();
    this.data.cases.forEach((_, i) => {
      const pair = this.doors(i);
      if (!pair) return;
      this.show(pair[1], false);
      this.show(pair[0], true);
    });
    for (const name in this.data.swaps) this.turn(name, false);
  }

  /** A piece of furniture is no more. Only the picture of it: its solid box stays. */
  public gone(row: number): void {
    this.broken.add(row);
    this.show(row, false);
  }

  /** Lets a piece hang so many metres below its place. */
  public sink(row: number, metres: number): void {
    const s = this.spots.get(row);
    if (!s) return;
    this.broken.add(row);
    const home = this.home(s);
    const all = s.corners.array as Float32Array;
    for (let i = 1; i < home.length; i += 3) all[s.first * 3 + i] = home[i] - metres;
    this.moved(s);
  }

  /** Presses a piece flat: this share of its height is left. */
  public press(row: number, share: number): void {
    const s = this.spots.get(row);
    if (!s) return;
    this.broken.add(row);
    const home = this.home(s);
    const [, x, y, z] = this.data.rows[row];
    const all = s.corners.array as Float32Array;
    for (let i = 0; i < home.length; i += 3) {
      const [dx, dy, dz] = [home[i] - x, home[i + 1] - y, home[i + 2] - z];
      // The higher up, the farther it is squeezed out, and nothing stays even.
      const out = 1 + (1 - share) * 0.22 * Math.min(1, dy);
      const dent = 0.09 * (1 - share) * Math.min(1, dy) * Math.sin(home[i] * 7 + home[i + 2] * 5);
      all[s.first * 3 + i] = x + dx * out;
      all[s.first * 3 + i + 1] = y + dy * share + dent;
      all[s.first * 3 + i + 2] = z + dz * out;
    }
    this.moved(s);
  }

  /** Hands out the corners of a piece for whoever moves them one by one. Like the others it is back in its place with the next raid. */
  public take(row: number): { shape: THREE.BufferGeometry; first: number; count: number; home: Float32Array } | null {
    const s = this.spots.get(row);
    if (!s) return null;
    this.broken.add(row);
    return { shape: s.shape, first: s.first, count: s.count, home: this.home(s) };
  }

  /** The pictures that are stuck on a piece: all that lie in its box. */
  public stuck(row: number): Sheet[] {
    const [kind, x, y, z, qx, qy, qz, qw, size] = this.data.rows[row];
    const [x0, y0, z0, x1, y1, z1] = this.data.boxes[kind];
    const box = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)).expandByScalar(STUCK / size);
    const back = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(qx, qy, qz, qw), new THREE.Vector3().setScalar(size)).invert();
    const v = new THREE.Vector3();
    return this.sheets.filter(({ corners, home }) => corners.every((_, i) => box.containsPoint(v.fromArray(home, i * 3).applyMatrix4(back))));
  }

  /** Puts back everything that is gone or has fallen. */
  public whole(): void {
    for (const row of this.broken) this.show(row, true);
    this.broken.clear();
  }

  /** A piece that is not there has all its corners in one spot. */
  private show(row: number, on: boolean): void {
    const s = this.spots.get(row);
    if (!s) this.early.set(row, on);
    if (!s || (on && !s.home)) return;
    const home = this.home(s);
    const all = s.corners.array as Float32Array;
    if (on) all.set(home, s.first * 3);
    else for (let i = 0; i < home.length; i++) all[s.first * 3 + i] = home[i % 3];
    this.moved(s);
  }

  private home(s: Spot): Float32Array {
    return (s.home ??= (s.corners.array as Float32Array).slice(s.first * 3, (s.first + s.count) * 3));
  }

  private moved({ corners, first, count }: Spot): void {
    corners.addUpdateRange(first * 3, count * 3);
    corners.needsUpdate = true;
  }

  private join(kit: Kit, boxes: number[][], list: number[], lit: Float32Array, n: number): THREE.BufferGeometry {
    const { rows } = this.data;
    let corners = 0;
    let count = 0;
    for (const i of list) {
      corners += kit.parts[rows[i][0]][1];
      count += kit.parts[rows[i][0]][3];
    }
    const at = new Float32Array(corners * 3);
    const normal = new Int8Array(corners * 4);
    const uv = new Int16Array(corners * 2);
    const color = new Uint8Array(corners * 4);
    const sky = new Uint8Array(corners * 4);
    const glow = new Uint8Array(corners * 4);
    const mains = this.data.main ? new Uint8Array(corners * 4) : null;
    const index = new Uint32Array(count);
    const M = new THREE.Matrix4();
    const Q = new THREE.Quaternion();
    const P = new THREE.Vector3();
    const S = new THREE.Vector3();
    const C = new THREE.Color();
    const sum = new Float32Array(12);
    const spots: [number, Omit<Spot, 'shape' | 'corners'>][] = [];
    let v = 0;
    let t = 0;
    for (const i of list) {
      const [piece, x, y, z, qx, qy, qz, qw, scale, , paint, shade] = rows[i];
      const [v0, nv, i0, ni] = kit.parts[piece];
      const e = M.compose(P.set(x, y, z), Q.set(qx, qy, qz, qw), S.setScalar(scale)).elements;
      const box = boxes[piece];
      const dye = paint ? C.setStyle(paint, THREE.LinearSRGBColorSpace) : null;
      const soot = shade ** (1 / 2.2);
      const sun = lit[(2 * n + i) * 60] > 0.5 ? 255 : 0;
      for (let q = 0; q < ni; q++) index[t + q] = kit.index[i0 + q] - v0 + v;
      spots.push([i, { first: v, count: nv }]);
      for (let q = 0; q < nv; q++, v++) {
        const k = v0 + q;
        const px = kit.at[k * 3];
        const py = kit.at[k * 3 + 1];
        const pz = kit.at[k * 3 + 2];
        const nx = kit.normal[k * 3];
        const ny = kit.normal[k * 3 + 1];
        const nz = kit.normal[k * 3 + 2];
        at[v * 3] = e[0] * px + e[4] * py + e[8] * pz + x;
        at[v * 3 + 1] = e[1] * px + e[5] * py + e[9] * pz + y;
        at[v * 3 + 2] = e[2] * px + e[6] * py + e[10] * pz + z;
        const g = 127 / scale;
        normal[v * 4] = (e[0] * nx + e[4] * ny + e[8] * nz) * g;
        normal[v * 4 + 1] = (e[1] * nx + e[5] * ny + e[9] * nz) * g;
        normal[v * 4 + 2] = (e[2] * nx + e[6] * ny + e[10] * nz) * g;
        uv[v * 2] = kit.uv[k * 2];
        uv[v * 2 + 1] = kit.uv[k * 2 + 1];
        const main = dye && kit.color[k * 4] > 250 && kit.color[k * 4 + 1] < 5 && kit.color[k * 4 + 2] > 250;
        color[v * 4] = (main ? dye.r * 255 : kit.color[k * 4]) * soot;
        color[v * 4 + 1] = (main ? dye.g * 255 : kit.color[k * 4 + 1]) * soot;
        color[v * 4 + 2] = (main ? dye.b * 255 : kit.color[k * 4 + 2]) * soot;
        color[v * 4 + 3] = kit.color[k * 4 + 3];
        // Light from the side a corner faces, between the four points measured on that side of the piece.
        const a = between((px - box[0]) / (box[3] - box[0]));
        const b = between((py - box[1]) / (box[4] - box[1]));
        const c = between((pz - box[2]) / (box[5] - box[2]));
        sum.fill(0);
        const xx = nx * nx;
        const yy = ny * ny;
        const zz = nz * nz;
        if (xx > 0.01) side(sum, lit, i, n, nx > 0 ? 0 : 1, b, c, xx);
        if (yy > 0.01) {
          if (ny > 0) side(sum, lit, i, n, 2, a, c, yy);
          else for (let s = 0; s < 5; s++) if (s !== 2) side(sum, lit, i, n, s, s < 2 ? b : a, s < 2 ? c : b, yy * 0.15);
        }
        if (zz > 0.01) side(sum, lit, i, n, nz > 0 ? 3 : 4, a, b, zz);
        const open = 0.3 + 0.7 * kit.open[k];
        for (let s = 0; s < 3; s++) {
          sky[v * 4 + s] = 255 * Math.min(1, sum[s] * open) ** (1 / 2.2);
          glow[v * 4 + s] = 255 * Math.min(1, sum[s + 3] * open) ** (1 / 2.2);
          if (mains) mains[v * 4 + s] = 255 * Math.min(1, sum[s + 6] * open) ** (1 / 2.2);
        }
        if (mains) mains[v * 4 + 3] = 255 * Math.min(1, sum[10] * open) ** (1 / 2.2);
        sky[v * 4 + 3] = sun;
      }
      t += ni;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(at, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(color, 4, true));
    g.setAttribute('sky', new THREE.BufferAttribute(sky, 4, true));
    g.setAttribute('glow', new THREE.BufferAttribute(glow, 4, true));
    if (mains) g.setAttribute('mains', new THREE.BufferAttribute(mains, 4, true));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    for (const [row, spot] of spots) this.spots.set(row, { ...spot, shape: g, corners: g.getAttribute('position') as THREE.BufferAttribute });
    return g;
  }

  /** Which floor a height belongs to: 0 = lobby, 6 = roof. */
  public floor(y: number): number {
    if (this.data.open) return 0;
    const [, , , , floors, y0, step] = this.data.people[0];
    return Math.max(0, Math.min(floors - 1, Math.floor((y - y0 + 0.9) / step)));
  }

  /** Is there a roof over somebody at this height? Only the hotel's garden has none. */
  public roofed(y: number): boolean {
    return !!this.sight || this.floor(y) < this.data.people[0][4] - 1;
  }

  /** The name of the room or floor somebody is in, or null outside. */
  public place(p: { x: number; y: number; z: number }): string | null {
    for (const [x0, z0, x1, z1, y, name, tall = 3.4] of this.data.places) if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1 && p.y > y - 0.9 && p.y < y + tall - 0.9) return name;
    return null;
  }

  /** Hides the rooms nobody can look into. `through`: whoever looks is in another house, and sees this one through its doors and windows. */
  public update(camera: THREE.Camera, through: Sight | null = null): void {
    const eye = P.setFromMatrixPosition(camera.matrixWorld);
    const { sight } = this;
    sight?.look(camera);
    const inside = sight ? sight.part(eye) !== OPEN_AIR : this.bounds.containsPoint(eye);
    if (sight) for (const w of this.walls) w.mesh.visible = w.zone > OPEN_AIR ? sight.shows(w.zone) : this.data.parts!.some(([k]) => sight.shows(k));
    else for (const { mesh } of this.walls) mesh.visible = !through || through.holds(OPEN_AIR, bounds(mesh));
    for (const c of this.cells) {
      const [far, rise] = inside ? c.inside : c.front;
      const off = c.box.distanceToPoint(eye);
      c.mesh.visible = Math.max(c.box.min.y - eye.y, eye.y - c.box.max.y) < rise && off < far && (!sight || sight.holds(c.zone, c.box)) && (!through || through.holds(OPEN_AIR, c.box));
      if (c.mesh.visible) draw(c.mesh, SIMPLE.filter((d) => off > d).length);
    }
  }

  /**
   * Light round a person inside: of the sky, and of lamps. Returns how much this counts (0 outside, 1 inside).
   * Both in the units of the light pictures.
   */
  public lightAt(at: { x: number; y: number; z: number }, sky: THREE.Color, lamp: THREE.Color): number {
    for (let g = this.light.length - 1; g >= 0; g--) {
      const l = this.light[g];
      const [x0, z0, nx, nz, floors, y0, step, wide] = l.grid;
      const edge = Math.min(at.x - x0, x0 + nx * wide - at.x, at.z - z0, z0 + nz * wide - at.z, at.y - y0 + 1.6, y0 + floors * step + 9 - at.y);
      if (edge <= 0) continue;
      const u = Math.max(0, Math.min(nx - 1.001, (at.x - x0) / wide - 0.5));
      const v = Math.max(0, Math.min(nz - 1.001, (z0 + nz * wide - at.z) / wide - 0.5));
      const w = Math.max(0, Math.min(floors - 1.001, (at.y - y0) / step));
      const i = Math.floor(u);
      const j = Math.floor(v);
      const k = Math.floor(w);
      const a = u - i;
      const b = v - j;
      const c = w - k;
      const get = (p: Float32Array, o: number) => {
        const plane = (q: number) => {
          const r = ((q * nz + j) * nx + i) * 3 + o;
          return (p[r] * (1 - a) + p[r + 3] * a) * (1 - b) + (p[r + nx * 3] * (1 - a) + p[r + nx * 3 + 3] * a) * b;
        };
        return c < 0.02 ? plane(k) : plane(k) * (1 - c) + plane(k + 1) * c;
      };
      sky.setRGB(get(l.sky, 0), get(l.sky, 1), get(l.sky, 2));
      lamp.setRGB(get(l.lamp, 0), get(l.lamp, 1), get(l.lamp, 2));
      const { uHall, uFilm } = weatherUniforms;
      const on = l.film ? uHall.value : !l.main ? 0 : this.data.sale ? saleAt(at.y) : mainsAt(at.x);
      if (on) for (const [o, c] of RGB.entries()) lamp[c] += get(l.main!, o) * on;
      if (l.film) for (const c of RGB) lamp[c] += get(l.film, 1) * uFilm.value[c];
      if (!this.sight?.part(at)) return Math.max(0, Math.min(1, edge));
      // Under a thick roof no daylight mixes in, except behind the doors.
      if (l.film || this.data.sale) return Math.min(1, this.sight.off(at));
      const [, z1, , n, , , , w1] = this.light[0].grid;
      return Math.max(0, Math.min(1, z1 + n * w1 - at.z));
    }
    return 0;
  }
}

const P = new THREE.Vector3();
const RGB = ['r', 'g', 'b'] as const;

/** Points were measured a little inside the edges of each side. */
const between = (s: number): number => Math.max(0, Math.min(1, (s - 0.12) / 0.76)) || 0;

/** Adds what the four points of one side feel at a place between them: of the sky, of lamps, and of what hangs on the mains. */
function side(sum: Float32Array, lit: Float32Array, row: number, n: number, s: number, a: number, b: number, k: number): void {
  const o = (row * 20 + s * 4) * 3;
  const w0 = (1 - a) * (1 - b) * k;
  const w1 = a * (1 - b) * k;
  const w2 = (1 - a) * b * k;
  const w3 = a * b * k;
  for (let c = 0; c < 3; c++) {
    const q = o + c;
    sum[c] += lit[q] * w0 + lit[q + 3] * w1 + lit[q + 6] * w2 + lit[q + 9] * w3;
    const r = q + n * 60;
    sum[c + 3] += lit[r] * w0 + lit[r + 3] * w1 + lit[r + 6] * w2 + lit[r + 9] * w3;
    // After the light of the sky, of the lamps and of the sun follows what can be switched: the mains, and a film.
    for (let e = 0, m = q + n * 180; e < 2 && m < lit.length; e++, m += n * 60) sum[c + 6 + e * 3] += lit[m] * w0 + lit[m + 3] * w1 + lit[m + 6] * w2 + lit[m + 9] * w3;
  }
}

/** Light pictures are saved like photos. This undoes it: 0 to 1, where 1 is LIGHT_TOP. */
function decode(im: ImageData): Float32Array {
  const table = new Float32Array(256);
  for (let i = 0; i < 256; i++) table[i] = i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4;
  const out = new Float32Array((im.data.length / 4) * 3);
  for (let i = 0, o = 0; i < im.data.length; i += 4) for (let c = 0; c < 3; c++) out[o++] = table[im.data[i + c]];
  return out;
}

/** Light round people in one grid of a house. */
interface Lamplight {
  grid: Grid;
  sky: Float32Array;
  lamp: Float32Array;
  main: Float32Array | null;
  film: Float32Array | null;
}

/** The picture holds the light of the sky at every place of all grids, then that of the lamps, then what hangs on the mains, then that of a film. Each begins with a new row. */
function readPeople(im: ImageData, { people, main, film }: HouseData): Lamplight[] {
  const all = decode(im);
  for (let i = 0; i < all.length; i++) all[i] *= LIGHT_TOP;
  const sum = people.reduce((a, g) => a + g[2] * g[3] * g[4], 0);
  const next = Math.ceil(sum / im.width) * im.width;
  let from = 0;
  return people.map((grid) => {
    const n = grid[2] * grid[3] * grid[4];
    const cut = (k: number): Float32Array => all.subarray((k * next + from) * 3, (k * next + from + n) * 3);
    const out = { grid, sky: cut(0), lamp: cut(1), main: main ? cut(2) : null, film: film ? cut(3) : null };
    from += n;
    return out;
  });
}

/** The box round something that never moves. */
export function bounds(mesh: THREE.Mesh): THREE.Box3 {
  return (mesh.userData.box ??= new THREE.Box3().setFromObject(mesh));
}

/** The meshes of a file with their places worked out, named after their nodes. */
export function standing(scene: THREE.Object3D): THREE.Mesh[] {
  scene.updateMatrixWorld(true);
  const out: THREE.Mesh[] = [];
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const c = new THREE.Mesh(m.geometry, m.material);
    c.name = m.name || m.parent!.name;
    c.matrixAutoUpdate = false;
    c.matrix.copy(m.matrixWorld);
    out.push(c);
  });
  return out;
}

/** Every picture of a mesh for itself. From then on the mesh stands in the axes of the world, so that its corners can be moved. */
function sheetsOf(m: THREE.Mesh): Sheet[] {
  const shape = new THREE.BufferGeometry().copy(m.geometry);
  // In the file corners are whole numbers in a box of their own, too coarse for a street.
  for (const name of ['position', 'normal']) {
    const a = shape.getAttribute(name);
    shape.setAttribute(name, new THREE.Float32BufferAttribute(Array.from({ length: a.count }, (_, i) => [a.getX(i), a.getY(i), a.getZ(i)]).flat(), 3));
  }
  shape.applyMatrix4(m.matrix);
  m.geometry = shape;
  m.matrix.identity();
  const at = shape.getAttribute('position');
  const normal = shape.getAttribute('normal');
  const index = shape.index!.array;
  // What shares a triangle belongs together.
  const up = Array.from({ length: at.count }, (_, i) => i);
  const root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i])));
  for (let t = 0; t < index.length; t++) up[root(index[t])] = root(index[t - (t % 3)]);
  const lists = new Map<number, number[]>();
  up.forEach((_, i) => {
    const list = lists.get(root(i));
    if (list) list.push(i);
    else lists.set(root(i), [i]);
  });
  return [...lists.values()].map((corners) => ({
    shape, corners,
    home: new Float32Array(corners.flatMap((k) => [at.getX(k), at.getY(k), at.getZ(k)])),
    faces: new Float32Array(corners.flatMap((k) => [normal.getX(k), normal.getY(k), normal.getZ(k)]))
  }));
}

function readKit(scene: THREE.Object3D): Kit {
  const m = standing(scene)[0];
  const g = m.geometry;
  const p = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const uv = g.getAttribute('uv');
  const col = g.getAttribute('color');
  const open = g.getAttribute('_open');
  const n = p.count;
  const kit: Kit = {
    at: new Float32Array(n * 3),
    normal: new Float32Array(n * 3),
    uv: new Int16Array(n * 2),
    color: new Uint8Array(n * 4),
    open: new Float32Array(n),
    index: g.getIndex()!.array as Uint32Array,
    parts: (scene.getObjectByProperty('isMesh', true)!.userData.pieces as [string, number, number, number, number][]).map(([, a, b, c, d]) => [a, b, c, d])
  };
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(m.matrix).toArray(kit.at, i * 3);
    v.fromBufferAttribute(nor, i).normalize().toArray(kit.normal, i * 3);
    kit.uv[i * 2] = uv.getX(i);
    kit.uv[i * 2 + 1] = uv.getY(i);
    kit.color[i * 4] = Math.round(col.getX(i) * 255);
    kit.color[i * 4 + 1] = Math.round(col.getY(i) * 255);
    kit.color[i * 4 + 2] = Math.round(col.getZ(i) * 255);
    kit.color[i * 4 + 3] = Math.round(col.getW(i) * 255);
    kit.open[i] = open.getX(i);
  }
  return kit;
}
