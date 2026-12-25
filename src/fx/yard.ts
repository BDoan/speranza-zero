import * as THREE from 'three';
import { KINDS } from '../world/surfaces';
import type { Valley } from '../world/valley';
import type { Home } from './wrecks';

/**
 * What stands about outdoors: cars, barrels, crates, lamp posts. The valley is one model in a few large pieces, and
 * nobody wrote down which of its triangles are a car. So they are looked up: whatever has a solid box of the size of
 * a car is a car, wherever the level puts it, and what hangs together inside its bounds belongs to it. Until somebody
 * shoots it, it stays part of the valley. Then it gets a shape of its own, on the same material, and can move.
 */
interface Sort {
  kind: string;
  /** Half the size of a solid box of its own, or radius and height of a cylinder, as tools/art/build.py makes them. */
  solid: readonly [number, number, number] | readonly [number, number];
  /** The middle of that box, or the foot of that cylinder, seen from the foot of the thing. */
  at: readonly [number, number, number];
  /** The room it takes, in its own axes. The front of a car looks along -z. */
  min: readonly [number, number, number];
  max: readonly [number, number, number];
  /** Only parts of this surface are meant. */
  only?: (typeof KINDS)[number];
  /** So thick it is for whoever shoots at it, if not as wide as all of it: an arm that reaches out is no wall. */
  thick?: number;
}

/** What can stand on or in something else comes first, and keeps its parts. */
const SORTS: Sort[] = [
  { kind: 'barrel', solid: [0.3, 0.88], at: [0, 0, 0], min: [-0.33, -0.05, -0.33], max: [0.33, 0.93, 0.33] },
  { kind: 'crate_big', solid: [0.5, 0.46, 0.5], at: [0, 0.46, 0], min: [-0.54, -0.04, -0.54], max: [0.54, 0.96, 0.54], only: 'planks' },
  { kind: 'brazier', solid: [0.32, 0.85], at: [0, 0, 0], min: [-0.35, -0.05, -0.35], max: [0.35, 0.9, 0.35] },
  { kind: 'lamp_post', solid: [0.14, 6], at: [0, 0, 0], min: [-2.5, 0.05, -1.2], max: [2.5, 7.4, 1.2], only: 'plate', thick: 0.12 },
  { kind: 'solar', solid: [2.2, 0.95, 0.25], at: [0, 0.95, -0.75], min: [-2.3, -0.35, -1.35], max: [2.3, 2.1, 1.35] },
  { kind: 'car', solid: [0.72, 0.41, 1.6], at: [0, 0.38, 0], min: [-0.85, -0.35, -1.8], max: [0.85, 1.45, 1.8] },
  { kind: 'truck', solid: [1.17, 0.55, 2.25], at: [0, 0.98, 0.95], min: [-1.5, -0.35, -3.25], max: [1.5, 2.6, 3.35] },
  { kind: 'bus', solid: [1.21, 1.3, 4.25], at: [0, 1.42, 0], min: [-1.6, -0.35, -4.6], max: [1.6, 3.6, 4.6] }
];
/** How far (metres) a solid box may be off and still count. */
const NEAR = 0.012;
/** What is within so many metres counts as one place, when parts are put together. */
const FINE = 500;

/** One thing, while it is still part of the valley. */
interface Found {
  mesh: THREE.Mesh<THREE.BufferGeometry>;
  /** Its corners and the triangles between them, by their numbers in that mesh. */
  corners: number[];
  tris: number[];
}

export class Yard implements Home {
  public readonly name = 'valley';
  public readonly data: Home['data'];
  private found: Found[] = [];
  private out = new Map<number, { shape: THREE.BufferGeometry; first: number; count: number; home: Float32Array; colors: Uint8Array }>();

  /** One for each valley: what was taken out of it once stays out. */
  private static all = new WeakMap<Valley, Yard>();

  public static of(valley: Valley): Yard {
    const y = Yard.all.get(valley) ?? new Yard(valley);
    Yard.all.set(valley, y);
    return y;
  }

  private constructor(valley: Valley) {
    const { boxes, cyls, crates } = valley.data;
    this.data = { pieces: [], boxes: [], rows: [], cases: crates };
    const places: { sort: Sort; at: THREE.Vector3; yaw: number }[] = [];
    for (const sort of SORTS) {
      const [a, b, c] = sort.solid;
      const like = (x: number, y: number): boolean => Math.abs(x - y) < NEAR;
      const put = (x: number, y: number, z: number, yaw: number): void => {
        const at = new THREE.Vector3(...sort.at).applyAxisAngle(UP, yaw);
        places.push({ sort, at: at.set(x - at.x, y - at.y, z - at.z), yaw });
      };
      if (c === undefined) for (const q of cyls) like(q[3], a) && like(q[4], b) && put(q[0], q[1], q[2], 0);
      else for (const q of boxes) like(q[3], a) && like(q[4], b) && like(q[5], c) && put(q[0], q[1], q[2], q[6]);
    }
    // The valley's own model: what stands beside the hotel, as it were.
    const own = valley.house.group.parent!.children.filter((m): m is THREE.Mesh<THREE.BufferGeometry> => m instanceof THREE.Mesh && m.name.startsWith('solid_'));
    const rows = own.map((mesh) => {
      const xyz = spots(mesh);
      return { mesh, xyz, bounds: new THREE.Box3().setFromArray(xyz), taken: new Uint8Array(xyz.length / 3), mark: new Uint8Array(xyz.length / 3) };
    });
    for (const { sort, at, yaw } of places) {
      // The machine hall has crates and barrels of its own.
      if (valley.houses.some((h) => h.bounds.containsPoint(at))) continue;
      for (const part of rows) {
        const f = part.bounds.containsPoint(at) ? search(part, sort, at, yaw) : null;
        if (!f) continue;
        this.add(sort, at, yaw, f, part.xyz);
        break;
      }
    }
  }

  private add(sort: Sort, at: THREE.Vector3, yaw: number, f: Found, xyz: Float32Array): void {
    const { pieces, boxes, rows } = this.data;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const i of f.corners) {
      const x = xyz[i * 3] - at.x;
      const z = xyz[i * 3 + 2] - at.z;
      [x * c - z * s, xyz[i * 3 + 1] - at.y, x * s + z * c].forEach((v, k) => {
        box[k] = Math.min(box[k], v);
        box[k + 3] = Math.max(box[k + 3], v);
      });
    }
    if (sort.thick) for (const k of [0, 2]) [box[k], box[k + 3]] = [-sort.thick, sort.thick];
    let { kind } = sort;
    // Red and orange ones burn, blue ones are full of something else.
    if (kind === 'barrel') {
      const color = f.mesh.geometry.getAttribute('color');
      if (color.getZ(f.corners[0]) > color.getX(f.corners[0])) kind = 'barrel_blue';
    }
    // Each is a kind of its own: no two of them have their corners in the same order.
    rows.push([pieces.length, at.x, at.y, at.z, 0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2), 1, 0, null, 0]);
    pieces.push(kind);
    boxes.push(box);
    this.found.push(f);
  }

  /** Takes a thing out of the valley. It looks as before, but now its corners are its own. */
  public take(row: number): { shape: THREE.BufferGeometry; first: number; count: number; home: Float32Array } | null {
    const known = this.out.get(row);
    if (known) return known;
    const f = this.found[row];
    if (!f) return null;
    const { mesh, corners, tris } = f;
    const from = mesh.geometry;
    const n = corners.length;
    const place = new Map(corners.map((i, k) => [i, k] as const));
    const shape = new THREE.BufferGeometry();
    const p = from.getAttribute('position');
    const home = new Float32Array(n * 3);
    const normals = new Int8Array(n * 4);
    const normal = from.getAttribute('normal');
    const v = new THREE.Vector3();
    corners.forEach((i, k) => {
      v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrix).toArray(home, k * 3);
      normals.set([normal.getX(i) * 127, normal.getY(i) * 127, normal.getZ(i) * 127], k * 4);
    });
    shape.setAttribute('position', new THREE.BufferAttribute(home.slice(), 3));
    shape.setAttribute('normal', new THREE.BufferAttribute(normals, 4, true));
    // The rest is copied as it is: its colours, its place in the pictures, and in the picture of the light.
    for (const name of ['color', 'uv', 'uv1']) {
      const a = from.getAttribute(name) as THREE.BufferAttribute;
      const Numbers = a.array.constructor as Uint8ArrayConstructor;
      const all = new Numbers(n * a.itemSize);
      corners.forEach((i, k) => {
        for (let j = 0; j < a.itemSize; j++) all[k * a.itemSize + j] = a.array[i * a.itemSize + j];
      });
      shape.setAttribute(name, new THREE.BufferAttribute(all, a.itemSize, a.normalized));
    }
    const all = from.index!;
    const index = new Uint16Array(tris.length * 3);
    tris.forEach((t, k) => {
      for (let j = 0; j < 3; j++) index[k * 3 + j] = place.get(all.getX(t * 3 + j))!;
    });
    shape.setIndex(new THREE.BufferAttribute(index, 1));
    shape.computeBoundingBox();
    shape.computeBoundingSphere();
    // What it was made of so far is no longer drawn.
    let least = Infinity;
    let most = 0;
    for (const t of tris) {
      const i = all.getX(t * 3);
      all.setXYZ(t * 3, i, i, i);
      least = Math.min(least, t);
      most = Math.max(most, t);
    }
    all.addUpdateRange(least * 3, (most + 1 - least) * 3);
    all.needsUpdate = true;
    const m = new THREE.Mesh(shape, mesh.material);
    m.name = `yard_${this.data.pieces[row]}`;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    mesh.parent!.add(m);
    const one = { shape, first: 0, count: n, home, colors: (shape.getAttribute('color').array as Uint8Array).slice() };
    this.out.set(row, one);
    return one;
  }

  /** Is this corner of a thing that was taken out made of that? */
  public made(row: number, corner: number, of: (typeof KINDS)[number]): boolean {
    return this.out.get(row)?.colors[corner * 4 + 3] === KINDS.indexOf(of);
  }

  /** The colour somebody painted it once: the one that most of its sheet metal has. */
  public paint(row: number): THREE.Color {
    const c = this.out.get(row)?.colors ?? [];
    const seen = new Map<number, number>();
    for (let i = 0; i < c.length; i += 4) {
      if (c[i + 3] !== KINDS.indexOf('plate')) continue;
      const rgb = (c[i] << 16) | (c[i + 1] << 8) | c[i + 2];
      seen.set(rgb, (seen.get(rgb) ?? 0) + 1);
    }
    const [most] = [...seen].sort((a, b) => b[1] - a[1]);
    return new THREE.Color(most ? most[0] : '#8a8a86');
  }

  /** Burns the paint off some corners: `left` of its colour stays. `as`: from now on they are made of something else. */
  public burn(row: number, corners: Iterable<number>, left: number, as?: (typeof KINDS)[number]): void {
    const one = this.out.get(row);
    if (!one) return;
    const a = one.shape.getAttribute('color') as THREE.BufferAttribute;
    const all = a.array as Uint8Array;
    for (const i of corners) {
      for (let k = 0; k < 3; k++) all[i * 4 + k] = one.colors[i * 4 + k] * left;
      if (as) all[i * 4 + 3] = KINDS.indexOf(as);
    }
    a.needsUpdate = true;
  }

  /** New paint on everything, for the next raid. */
  public whole(): void {
    for (const { shape, colors } of this.out.values()) {
      const a = shape.getAttribute('color') as THREE.BufferAttribute;
      (a.array as Uint8Array).set(colors);
      a.needsUpdate = true;
    }
  }
}

const UP = new THREE.Vector3(0, 1, 0);

/** A piece of the valley: where its corners are, in metres, and which of them belong to something already. */
interface Block {
  mesh: THREE.Mesh<THREE.BufferGeometry>;
  xyz: Float32Array;
  taken: Uint8Array;
  /** For notes during one search: a look in here is much faster than in a map, and there are very many corners. */
  mark: Uint8Array;
}

function spots(m: THREE.Mesh<THREE.BufferGeometry>): Float32Array {
  const p = m.geometry.getAttribute('position');
  const at = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(m.matrix).toArray(at, i * 3);
  return at;
}

/** Everything in the bounds of a thing that hangs together and does not reach out of them. */
function search({ mesh, xyz, taken, mark }: Block, sort: Sort, at: THREE.Vector3, yaw: number): Found | null {
  const g = mesh.geometry;
  const color = g.getAttribute('color');
  const only = sort.only ? KINDS.indexOf(sort.only) : -1;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const { min, max } = sort;
  const far = Math.hypot(Math.max(max[0], -min[0]), Math.max(max[2], -min[2]));
  // Each corner points to another one of the same part, the first of them to itself.
  const up = new Map<number, number>();
  const root = (i: number): number => {
    let r = i;
    while (up.get(r) !== r) r = up.get(r)!;
    up.set(i, r);
    return r;
  };
  const met = new Map<string, number>();
  for (let i = 0; i < taken.length; i++) {
    const x = xyz[i * 3] - at.x;
    const z = xyz[i * 3 + 2] - at.z;
    if (x > far || x < -far || z > far || z < -far || taken[i]) continue;
    const u = x * c - z * s;
    const v = xyz[i * 3 + 1] - at.y;
    const w = x * s + z * c;
    if (u < min[0] || u > max[0] || v < min[1] || v > max[1] || w < min[2] || w > max[2]) continue;
    // Where two pictures meet on it, corners lie there twice.
    const key = `${Math.round(u * FINE)} ${Math.round(v * FINE)} ${Math.round(w * FINE)}`;
    const same = met.get(key);
    if (same === undefined) met.set(key, i);
    up.set(i, same === undefined ? i : root(same));
  }
  if (!up.size) return null;
  for (const i of up.keys()) mark[i] = 1;
  const index = g.index!.array;
  const inside: number[] = [];
  const torn: number[] = [];
  for (let t = 0; t < index.length; t += 3) {
    const i = index[t];
    const j = index[t + 1];
    const k = index[t + 2];
    const n = mark[i] + mark[j] + mark[k];
    if (n === 0) continue;
    if (n === 3) {
      const r = root(i);
      up.set(root(j), r);
      up.set(root(k), r);
      inside.push(t / 3);
    } else torn.push(...[i, j, k].filter((q) => mark[q]));
  }
  for (const i of up.keys()) mark[i] = 0;
  const not = new Set(torn.map(root));
  if (only >= 0) for (const i of up.keys()) if (Math.round(color.getW(i) * 255) !== only) not.add(root(i));
  const corners = [...up.keys()].filter((i) => !not.has(root(i)));
  const tris = inside.filter((t) => !not.has(root(index[t * 3])));
  if (!tris.length) return null;
  for (const i of corners) taken[i] = 1;
  return { mesh, corners, tris };
}
