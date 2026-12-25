import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EntityLight, entityShading, newEntityLight } from '../world/materials';

/**
 * Things made of a few coloured shapes, each drawn in one go: what the circus works with, and what the rivals pull out
 * when they think nobody is looking. Metres and radians, y is up. The colours are in the corners of the shapes, so one
 * paint does for everything, and no picture has to be loaded.
 */
export type Point = readonly [number, number, number];
export type Shape = THREE.BufferGeometry;
/** A colour, or a light: see `glow`. */
export type Ink = string | THREE.Color;
/** How a surface shines: how rough it is, and how much of a metal. */
export type Finish = readonly [number, number];

export const MATT: Finish = [0.85, 0];
export const SATIN: Finish = [0.5, 0];
export const GLOSS: Finish = [0.18, 0];
export const METAL: Finish = [0.42, 0.85];
export const CHROME: Finish = [0.08, 1];

interface Look {
  /** Turned about x, then y, then z. */
  turn?: Point;
  finish?: Finish;
}

const HERE: Point = [0, 0, 0];
const UP = new THREE.Vector3(0, 1, 0);
const vec = (p: Point): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]);

/** A colour that shines by itself, so many times as bright as white paint in the sun. */
export const glow = (color: string, k: number): THREE.Color => new THREE.Color(color).multiplyScalar(k);

export const placed = (at: Point = HERE, turn: Point = HERE, size: number | Point = 1): THREE.Matrix4 =>
  new THREE.Matrix4().compose(vec(at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), typeof size === 'number' ? new THREE.Vector3(size, size, size) : vec(size));

/** Gives a shape its colour and shine, and puts it in its place. */
export function paint(g: THREE.BufferGeometry, ink: Ink, finish: Finish = MATT, place?: THREE.Matrix4): Shape {
  if (place) g.applyMatrix4(place);
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  const n = g.getAttribute('position').count;
  if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
  const c = new THREE.Color(ink);
  const color = new Float32Array(n * 3);
  const shine = new Uint8Array(n * 2);
  const [rough, metal] = finish.map((x) => x * 255);
  for (let i = 0; i < n; i++) {
    color[i * 3] = c.r;
    color[i * 3 + 1] = c.g;
    color[i * 3 + 2] = c.b;
    shine[i * 2] = rough;
    shine[i * 2 + 1] = metal;
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('aShine', new THREE.BufferAttribute(shine, 2, true));
  return g;
}

/** Several shapes as one. */
export const join = (...shapes: Shape[]): Shape => mergeGeometries(shapes)!;

/** The same shape once more, somewhere else. */
export const again = (g: Shape, at: Point, turn: Point = HERE, size: number | Point = 1): Shape => g.clone().applyMatrix4(placed(at, turn, size));

/** What all boxes with broken edges have in common. Every corner has one point on each of the three sides that meet there. */
const EDGED = ((): { corner: number[]; normal: number[]; index: number[] } => {
  const corner: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const point = (s: number[], axis: number): number => (((s[0] + 1) / 2) * 4 + ((s[1] + 1) / 2) * 2 + (s[2] + 1) / 2) * 3 + axis;
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      for (const z of [-1, 1])
        for (let axis = 0; axis < 3; axis++) {
          corner.push(x, y, z);
          normal.push(...[x, y, z].map((s, i) => (i === axis ? s : 0)));
        }
  const p = (i: number): THREE.Vector3 => new THREE.Vector3().fromArray(corner, i * 3).multiplyScalar(0.8).add(new THREE.Vector3().fromArray(normal, i * 3).multiplyScalar(0.2));
  const face = (a: number, b: number, c: number): void => {
    const out = p(a).add(p(b)).add(p(c));
    const n = p(b).sub(p(a)).cross(p(c).sub(p(a)));
    if (n.dot(out) > 0) index.push(a, b, c);
    else index.push(a, c, b);
  };
  const quad = (a: number, b: number, c: number, d: number): void => {
    face(a, b, c);
    face(a, c, d);
  };
  for (let axis = 0; axis < 3; axis++) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    const of = (s: number, a: number, b: number): number[] => {
      const c = [0, 0, 0];
      c[axis] = s;
      c[u] = a;
      c[v] = b;
      return c;
    };
    for (const s of [-1, 1]) quad(point(of(s, -1, -1), axis), point(of(s, 1, -1), axis), point(of(s, 1, 1), axis), point(of(s, -1, 1), axis));
    // The four edges along this axis.
    for (const a of [-1, 1]) for (const b of [-1, 1]) quad(point(of(-1, a, b), u), point(of(1, a, b), u), point(of(1, a, b), v), point(of(-1, a, b), v));
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) face(point([x, y, z], 0), point([x, y, z], 1), point([x, y, z], 2));
  return { corner, normal, index };
})();

/** A box whose edges are broken, so that they catch the light. */
function chamfer(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  const half = [w / 2, h / 2, d / 2];
  const e = Math.min(r, ...half.map((x) => x * 0.6));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(EDGED.corner.map((s, i) => s * (half[i % 3] - (EDGED.normal[i] ? 0 : e))), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(EDGED.normal, 3));
  g.setIndex(EDGED.index);
  return g;
}

/** A box around its middle: width, height, depth. */
export const box = (ink: Ink, at: Point, size: Point, { turn, finish, round = 0.012 }: Look & { round?: number } = {}): Shape =>
  paint(chamfer(size[0], size[1], size[2], round), ink, finish, placed(at, turn));

/** Something round and long from one place to another. `end`: how thick it is there. */
export function rod(ink: Ink, from: Point, to: Point, thick: number, { finish, end = thick, sides }: { finish?: Finish; end?: number; sides?: number } = {}): Shape {
  const a = vec(from);
  const way = vec(to).sub(a);
  const long = way.length();
  const most = Math.max(thick, end);
  const g = new THREE.CylinderGeometry(end, thick, long, sides ?? (most < 0.02 ? 6 : most < 0.07 ? 10 : most < 0.2 ? 16 : 24), 1);
  const place = new THREE.Matrix4().compose(a.addScaledVector(way, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, way.normalize()), new THREE.Vector3(1, 1, 1));
  return paint(g, ink, finish, place);
}

/** `size`: pulled or squeezed along the axes. */
export const ball = (ink: Ink, at: Point, r: number, { turn, finish, size = 1 }: Look & { size?: number | Point } = {}): Shape =>
  paint(new THREE.SphereGeometry(r, r < 0.03 ? 8 : r < 0.12 ? 12 : 18, r < 0.03 ? 6 : r < 0.12 ? 9 : 13), ink, finish, placed(at, turn, size));

/** Something with flat sides that nobody has made: a stone, a ball of paper. `seed`: which one. */
export function lump(ink: Ink, at: Point, r: number, seed: number, { size = 1, finish, rough = 0.3 }: { size?: number | Point; finish?: Finish; rough?: number } = {}): Shape {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    // The same corner gets the same dent, wherever it turns up.
    const n = Math.sin(Math.round(p.getX(i) * 50) * 12.9 + Math.round(p.getY(i) * 50) * 78.2 + Math.round(p.getZ(i) * 50) * 37.7 + seed * 5.1) * 43758.5;
    const k = 1 - rough * (n - Math.floor(n));
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  g.setIndex(Array.from({ length: p.count }, (_, i) => i));
  const s = typeof size === 'number' ? ([size, size, size] as const) : size;
  return paint(g, ink, finish, placed(at, [seed, seed * 2, 0], [r * s[0], r * s[1], r * s[2]]));
}

/** Lies flat unless it is turned. `arc`: how far round it goes. */
export const ring = (ink: Ink, at: Point, r: number, thick: number, { turn, finish, arc = Math.PI * 2 }: Look & { arc?: number } = {}): Shape =>
  paint(new THREE.TorusGeometry(r, thick, thick < 0.02 ? 6 : 10, Math.max(5, Math.round(((r < 0.12 ? 16 : 26) * arc) / (Math.PI * 2))), arc).rotateX(Math.PI / 2), ink, finish, placed(at, turn));

/** Turned on a lathe: [radius, height] from bottom to top. */
export const pot = (ink: Ink, at: Point, profile: (readonly [number, number])[], { turn, finish, sides = 20 }: Look & { sides?: number } = {}): Shape =>
  paint(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides), ink, finish, placed(at, turn));

/** Sawn out of a board, seen from the front: [x, y] all the way round. */
export const cutout = (ink: Ink, at: Point, outline: (readonly [number, number])[], thick: number, { turn, finish }: Look = {}): Shape =>
  paint(
    new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y))), { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2),
    ink,
    finish,
    placed(at, turn)
  );

/** A cord or a hose through all these places. */
export const hose = (ink: Ink, through: Point[], thick: number, { finish, steps = through.length * 5, sides = 6 }: { finish?: Finish; steps?: number; sides?: number } = {}): Shape =>
  paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(through.map(vec)), steps, thick, sides), ink, finish);

/** Cloth, paper and everything else that is bent: `at` says where the place u, v (0..1) of it is. Both sides can be seen. `ink` of every field, counted along u and v. */
export function sheet(ink: Ink | ((i: number, j: number) => Ink), at: (u: number, v: number) => Point, nu: number, nv: number, { finish = MATT, thick = 0.008 }: { finish?: Finish; thick?: number } = {}): Shape {
  const spot: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const grid: { p: THREE.Vector3; n: THREE.Vector3 }[][] = [];
  const d = 0.004;
  const upright = (u: number, v: number): THREE.Vector3 => {
    const du = vec(at(Math.min(1, u + d), v)).sub(vec(at(Math.max(0, u - d), v)));
    const dv = vec(at(u, Math.min(1, v + d))).sub(vec(at(u, Math.max(0, v - d))));
    return du.cross(dv);
  };
  for (let i = 0; i <= nu; i++) {
    grid.push([]);
    for (let j = 0; j <= nv; j++) {
      const [u, v] = [i / nu, j / nv];
      const n = upright(u, v);
      // Where all of it comes together in one point, a little further out counts.
      if (n.lengthSq() < 1e-14) n.copy(upright(u, v < 0.5 ? v + 0.03 : v - 0.03));
      grid[i].push({ p: vec(at(u, v)), n: n.normalize() });
    }
  }
  const c = new THREE.Color();
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      c.set(typeof ink === 'function' ? ink(i, j) : ink);
      for (const side of [1, -1]) {
        const k = spot.length / 3;
        for (const { p, n } of [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]]) {
          spot.push(p.x + (n.x * side * thick) / 2, p.y + (n.y * side * thick) / 2, p.z + (n.z * side * thick) / 2);
          normal.push(n.x * side, n.y * side, n.z * side);
          color.push(c.r, c.g, c.b);
        }
        if (side > 0) index.push(k, k + 1, k + 2, k, k + 2, k + 3);
        else index.push(k, k + 2, k + 1, k, k + 3, k + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(spot, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  paint(g, '#ffffff', finish);
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return g;
}

/** A strip of cloth along a line, in stripes across. It is as wide to the sides, unless the line goes that way itself. */
export function strip(inks: Ink[], through: Point[], wide: number, thick: number, long = 0.07, finish?: Finish): Shape {
  const line = new THREE.CatmullRomCurve3(through.map(vec));
  const n = Math.max(2, Math.round(line.getLength() / long));
  const at = line.getSpacedPoints(n);
  const side = new THREE.Vector3(1, 0, 0);
  const across = at.map((p, i) => {
    const along = at[Math.min(n, i + 1)].clone().sub(at[Math.max(0, i - 1)]).normalize();
    return side.addScaledVector(along, -side.dot(along)).normalize().clone();
  });
  const spot = (u: number, v: number): Point => {
    const i = Math.min(n - 1, Math.floor(v * n));
    const k = v * n - i;
    const p = at[i].clone().lerp(at[i + 1], k).addScaledVector(across[i].clone().lerp(across[i + 1], k), (0.5 - u) * wide);
    return [p.x, p.y, p.z];
  };
  return sheet((_, j) => inks[j % inks.length], spot, 1, n, { finish, thick });
}

/** Strokes on a grid three wide and five high: two digits are a place, x and y; "/" lifts the brush. */
const LETTERS: Record<string, string> = {
  A: '0003142320/0222',
  B: '000414231202/12211000',
  C: '231403011021',
  D: '00041423211000',
  E: '24040020/0212',
  F: '240400/0212',
  G: '2314030110212212',
  H: '0004/2024/0222',
  I: '1014',
  J: '24211001',
  K: '0004/240220',
  L: '040020',
  M: '0004122420',
  N: '00042024',
  O: '10010314232110',
  P: '000414231202',
  Q: '10010314232110/1120',
  R: '000414231202/1220',
  S: '23140312211001',
  T: '0424/1410',
  U: '0401102124',
  V: '041024',
  W: '0400122024',
  X: '0024/0420',
  Y: '041224/1210',
  Z: '04240020',
  '0': '10010314232110',
  '1': '031410',
  '2': '0314230020',
  '3': '042412211001',
  '4': '10140121',
  '5': '24040212211001',
  '6': '2314030110211202',
  '7': '042410',
  '8': '120314231221100112',
  '9': '10212314031222',
  '!': '1412/1010',
  '?': '0314231211/1010',
  "'": '1413',
  '.': '1010',
  '-': '0222'
};

/** Words made of straight strokes, upright, around their middle. `high`: of the letters. */
export function letters(ink: Ink, text: string, at: Point, high: number, { turn, finish, thick = 0.16, deep = 0.012 }: Look & { thick?: number; deep?: number } = {}): Shape {
  const u = high / 4;
  const w = high * thick;
  const strokes: THREE.BufferGeometry[] = [];
  let x = 0;
  for (const c of text) {
    if (c === ' ') {
      x += 1.8;
      continue;
    }
    const lines = LETTERS[c].split('/').map((l) => (l.match(/\d\d/g) ?? []).map((p) => [+p[0], +p[1]]));
    const left = Math.min(...lines.flat().map((p) => p[0]));
    const right = Math.max(...lines.flat().map((p) => p[0]));
    for (const line of lines) {
      for (let i = 0; i + 1 < line.length; i++) {
        const [a, b] = [line[i], line[i + 1]];
        const dx = (b[0] - a[0]) * u;
        const dy = (b[1] - a[1]) * u;
        const g = new THREE.BoxGeometry(Math.hypot(dx, dy) + w, w, deep);
        strokes.push(g.applyMatrix4(placed([(x + (a[0] + b[0]) / 2 - left) * u, ((a[1] + b[1]) / 2 - 2) * u, 0], [0, 0, Math.atan2(dy, dx)])));
      }
    }
    x += right - left + 1.05;
  }
  const all = mergeGeometries(strokes)!.translate((-(x - 1.05) / 2) * u, 0, 0);
  return paint(all, ink, finish, placed(at, turn));
}

/** One paint for all things that somebody has: the colours are in the shapes. What is brighter than white shines by itself. */
export function thingPaint(light: EntityLight): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.name = 'thing';
  m.onBeforeCompile = (s) => {
    entityShading(s, light);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aShine; varying vec2 vShine;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vShine = aShine;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vShine;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= min( vColor, vec3( 1.0 ) );')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vShine.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vShine.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += max( vColor - vec3( 1.0 ), vec3( 0.0 ) );');
  };
  m.customProgramCacheKey = () => 'entity-thing';
  return m;
}

export function thing(shapes: Shape[], paint: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(shapes.length > 1 ? join(...shapes) : shapes[0], paint);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/**
 * A crumb. Drawn once behind the loading picture and never thrown away, it keeps the graphics card ready for whatever
 * somebody pulls out in the middle of a raid.
 */
export const crumb = (at: THREE.Vector3): THREE.Mesh => thing([ball('#ffffff', [at.x, at.y, at.z], 0.02)], thingPaint(newEntityLight()));
