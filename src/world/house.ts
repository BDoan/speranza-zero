import * as THREE from 'three';
import { assets } from '../assets/loader';
import { detailReady, draw, refine } from '../engine/detail';
import { LIGHT_TOP } from './materials';
import { Baked, buildingMaterial, decalMaterial, ironMaterial, pieceMaterial, SurfaceStack } from './surfaces';

/** The hotel's lists, written by tools/art/light.py (`dressed`). Numbers are metres in the game's axes. */
interface HouseData {
  /** What each kind of furniture is called. */
  pieces: string[];
  /** The box round each kind of furniture: least and greatest x, y, z. */
  boxes: number[][];
  /** Copies: kind, x, y, z, turn (4), scale, zone, colour, shade. */
  rows: [number, number, number, number, number, number, number, number, number, number, string | null, number][];
  lamps: [number, number, number, string, number, number][];
  /** x, height, z, size. */
  fires: [number, number, number, number][];
  /** Things to search: x, height, z, turn, kind; for furniture also its row, and the row of the same piece standing open. */
  cases: [number, number, number, number, string, number?, number?][];
  /** Rooms with a name, the special ones first: least and greatest x and z, height of the floor, name. */
  places: [number, number, number, number, number, string][];
  /** The rooms beside the open hall, the same on every floor: least and greatest x and z. */
  rooms: [number, number, number, number][];
  /** Light round people: least x and z, squares along x and z, floors, height of the lowest, height of a storey. */
  people: [number, number, number, number, number, number, number];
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

/** Parts of the hotel (tools/art/hotel.py): outside, the open hall, then those with rooms, and the torn corner. */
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

/** From here on (metres) furniture is drawn with fewer triangles. */
const SIMPLE = [9, 20];

/** Furniture that is drawn in one go: a room, or a corner of the hall on one floor. */
interface Cell extends Range {
  mesh: THREE.Mesh;
  box: THREE.Box3;
}

/** A piece that can be there or not: its corners in the mesh it belongs to, and where they are when it is there. */
interface Swap {
  corners: THREE.BufferAttribute;
  first: number;
  at: Float32Array;
}

/** A house full of furniture: walls with their own light pictures, rooms that are only drawn when somebody is near. */
export class House {
  public readonly group = new THREE.Group();
  /** From the hall to the air over the roof garden. */
  public readonly bounds = new THREE.Box3();
  private cells: Cell[] = [];
  /** Furniture that opens, by row. */
  private swaps = new Map<number, Swap>();

  private constructor(public readonly data: HouseData, private people: { sky: Float32Array; lamp: Float32Array }) {
    this.group.name = 'house';
    for (const [x0, z0, x1, z1, y] of data.places) this.bounds.union(new THREE.Box3(new THREE.Vector3(x0, y - 1, z0), new THREE.Vector3(x1, y + 4, z1)));
  }

  public static async load(path: string, stack: SurfaceStack, aniso: number): Promise<House> {
    const [data, shell, kit, light, sun, lamp, signs, pieces, people] = await Promise.all([
      assets.json<HouseData>(`${path}/hotel.json`),
      assets.model(`${path}/shell.glb`),
      assets.model(`${path}/kit.glb`),
      assets.texture(`${path}/light.webp`, { srgb: true, channel: 1 }),
      assets.texture(`${path}/sun.webp`, { red: true, channel: 1 }),
      assets.texture(`${path}/lamp.webp`, { srgb: true, channel: 1 }),
      assets.texture(`${path}/signs.webp`, { srgb: true, aniso }),
      assets.pixels(`${path}/pieces.png`),
      assets.pixels(`${path}/people.png`)
    ]);
    const h = new House(data, readPeople(people, data.people));
    const baked: Baked = { light, sun, lamp };
    const wall = buildingMaterial(stack, baked);
    const looks: Record<string, THREE.Material> = { decal: decalMaterial(signs, baked), iron: ironMaterial(signs, baked) };
    for (const m of standing(shell.scene)) {
      const kind = m.name.split('_')[0];
      m.material = looks[kind] ?? wall;
      m.receiveShadow = true;
      if (kind === 'decal') m.renderOrder = 1;
      h.group.add(m);
    }
    await h.furnish(readKit(kit.scene), pieces, pieceMaterial(stack));
    return h;
  }

  /** Joins the copies of furniture that stand together, a few at a time so that nothing on the screen stops. */
  private async furnish(kit: Kit, light: ImageData, mat: THREE.Material): Promise<void> {
    const { rows, boxes, people } = this.data;
    const [x0, z0, nx, nz, , y0, step] = people;
    const n = rows.length;
    const lit = decode(light);
    for (const c of this.data.cases) for (const row of c.slice(5) as number[]) this.swaps.set(row, { corners: null!, first: 0, at: null! });
    const cells = new Map<string, number[]>();
    await detailReady;
    rows.forEach((r, i) => {
      const floor = Math.round((r[2] - y0 - 0.6) / step);
      const room = r[9] > HALL && r[9] !== TORN ? this.data.rooms.findIndex(([a, b, c, d]) => r[1] > a && r[1] < c && r[3] > b && r[3] < d) : -1;
      const where = room >= 0 ? room : `${r[1] < x0 + nx / 2 ? 'w' : 'e'}${r[3] < z0 + nz / 2 ? 'n' : 's'}`;
      const key = `${r[9]}|${r[9] === OUT ? Math.min(floor, 5) : floor}|${where}`;
      cells.set(key, [...(cells.get(key) ?? []), i]);
    });
    for (const [key, list] of cells) {
      const [zone, , where] = key.split('|');
      const mesh = new THREE.Mesh(this.join(kit, boxes, list, lit, n), mat);
      for (const row of list) if (this.swaps.has(row)) this.swaps.get(row)!.corners = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      // While everything that opens still stands there both open and shut.
      while (!refine(mesh.geometry, true));
      mesh.name = `rooms_${key}`;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      this.cells.push({ mesh, box: mesh.geometry.boundingBox!, ...(RANGE[Number(zone)] ?? (Number(where) >= 0 ? ROOMS : CORRIDORS)) });
      this.group.add(mesh);
      await new Promise((ok) => setTimeout(ok));
    }
    this.shut();
  }

  /** Just before the doors of a piece that opens, as high as hands are: where its sign hangs. */
  public front(i: number): THREE.Vector3 {
    const [, , , turn, , shut] = this.data.cases[i];
    const [piece, x, y, z] = this.data.rows[shut!];
    const [, , , , tall, deep] = this.data.boxes[piece];
    return new THREE.Vector3(x + Math.sin(turn) * (deep + 0.08), y + Math.min(1.05, tall * 0.6), z + Math.cos(turn) * (deep + 0.08));
  }

  /** Opens a wardrobe or a safe: the shut one goes, the same with its doors open takes its place. */
  public open(i: number): void {
    const [shut, open] = this.data.cases[i].slice(5) as number[];
    if (open === undefined) return;
    this.show(shut, false);
    this.show(open, true);
  }

  /** Shuts everything again for the next raid. */
  public shut(): void {
    for (const c of this.data.cases) {
      const [shut, open] = c.slice(5) as number[];
      if (open === undefined) continue;
      this.show(open, false);
      this.show(shut, true);
    }
  }

  /** A piece that is not there has all its corners in one spot. */
  private show(row: number, on: boolean): void {
    const { corners, first, at } = this.swaps.get(row)!;
    const all = corners.array as Float32Array;
    if (on) all.set(at, first * 3);
    else for (let i = 0; i < at.length; i++) all[first * 3 + i] = at[i % 3];
    corners.addUpdateRange(first * 3, at.length);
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
    const index = new Uint32Array(count);
    const M = new THREE.Matrix4();
    const Q = new THREE.Quaternion();
    const P = new THREE.Vector3();
    const S = new THREE.Vector3();
    const C = new THREE.Color();
    const sum = new Float32Array(6);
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
      const from = v;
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
        }
        sky[v * 4 + 3] = sun;
      }
      const swap = this.swaps.get(i);
      if (swap) {
        swap.first = from;
        swap.at = at.slice(from * 3, v * 3);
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
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }

  /** Which floor a height belongs to: 0 = lobby, 6 = roof. */
  public floor(y: number): number {
    const [, , , , floors, y0, step] = this.data.people;
    return Math.max(0, Math.min(floors - 1, Math.floor((y - y0 + 0.9) / step)));
  }

  /** The name of the room or floor somebody is in, or null outside. */
  public place(p: { x: number; y: number; z: number }): string | null {
    for (const [x0, z0, x1, z1, y, name] of this.data.places) if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1 && p.y > y - 0.9 && p.y < y + 2.5) return name;
    return null;
  }

  /** Hides the rooms nobody can look into. */
  public update(eye: THREE.Vector3): void {
    const inside = this.bounds.containsPoint(eye);
    for (const c of this.cells) {
      const [far, rise] = inside ? c.inside : c.front;
      const off = c.box.distanceToPoint(eye);
      c.mesh.visible = Math.max(c.box.min.y - eye.y, eye.y - c.box.max.y) < rise && off < far;
      if (c.mesh.visible) draw(c.mesh, SIMPLE.filter((d) => off > d).length);
    }
  }

  /**
   * Light round a person inside: of the sky, and of lamps. Returns how much this counts (0 outside, 1 inside).
   * Both in the units of the light pictures.
   */
  public lightAt(at: { x: number; y: number; z: number }, sky: THREE.Color, lamp: THREE.Color): number {
    const [x0, z0, nx, nz, floors, y0, step] = this.data.people;
    const edge = Math.min(at.x - x0, x0 + nx - at.x, at.z - z0, z0 + nz - at.z, at.y - y0 + 1.6);
    if (edge <= 0) return 0;
    const u = Math.max(0, Math.min(nx - 1.001, at.x - x0 - 0.5));
    const v = Math.max(0, Math.min(nz - 1.001, z0 + nz - at.z - 0.5));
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
    sky.setRGB(get(this.people.sky, 0), get(this.people.sky, 1), get(this.people.sky, 2));
    lamp.setRGB(get(this.people.lamp, 0), get(this.people.lamp, 1), get(this.people.lamp, 2));
    return Math.min(1, edge);
  }
}

/** Points were measured a little inside the edges of each side. */
const between = (s: number): number => Math.max(0, Math.min(1, (s - 0.12) / 0.76)) || 0;

/** Adds what the four points of one side feel at a place between them. */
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

/** Left half of the picture: sky, right half: lamps. */
function readPeople(im: ImageData, [, , nx, nz, floors]: HouseData['people']): { sky: Float32Array; lamp: Float32Array } {
  const all = decode(im);
  const sky = new Float32Array(nx * nz * floors * 3);
  const lamp = new Float32Array(nx * nz * floors * 3);
  for (let r = 0; r < nz * floors; r++) {
    for (let c = 0; c < nx * 3; c++) {
      sky[r * nx * 3 + c] = all[r * nx * 6 + c] * LIGHT_TOP;
      lamp[r * nx * 3 + c] = all[r * nx * 6 + nx * 3 + c] * LIGHT_TOP;
    }
  }
  return { sky, lamp };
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
