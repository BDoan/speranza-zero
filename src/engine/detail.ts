import { MeshoptSimplifier as tool } from 'meshoptimizer/simplifier';
import * as THREE from 'three';

/**
 * Fewer triangles where nobody can tell. What is far away is drawn with a part of its triangles, on the same corners.
 * For the picture of the sun's shadows there are rough shapes of their own, which nobody ever sees.
 */

/** What is left of the triangles from step to step, and how far a surface may move for it (metres). */
const STEPS: [number, number][] = [
  [0.42, 0.012],
  [0.13, 0.05]
];

let works = false;

/** Wait for this before anything is made simpler. Where the tool does not run, everything is drawn in full. */
export const detailReady: Promise<void> = tool.ready.then(
  () => void (works = tool.supported),
  (e) => console.warn('no simpler shapes', e)
);

/** Where the corners of a shape are, in metres. Packed ones need the place of their mesh. */
function corners(g: THREE.BufferGeometry, place?: THREE.Matrix4): Float32Array {
  const p = g.getAttribute('position');
  if (!place && p.array instanceof Float32Array) return p.array;
  const at = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    if (place) v.applyMatrix4(place);
    v.toArray(at, i * 3);
  }
  return at;
}

/** The same for the tool. Parts that each hang on a bone of their own (`userData.parts`) lie on top of each other: it gets them side by side. */
function spread(g: THREE.BufferGeometry, at: Float32Array): Float32Array {
  if (!g.userData.parts) return at;
  const out = new Float32Array(at);
  const bone = g.getAttribute('skinIndex');
  for (let i = 0; i < bone.count; i++) out[i * 3] += bone.getX(i) * 10;
  return out;
}

/** The same shape in all its steps, the finest first. Whoever throws one away throws away all. */
const families = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry[]>();

function family(g: THREE.BufferGeometry): THREE.BufferGeometry[] {
  let all = families.get(g);
  if (!all) {
    families.set(g, (all = []));
    join(all, g);
  }
  return all;
}

function join(all: THREE.BufferGeometry[], g: THREE.BufferGeometry): void {
  all.push(g);
  families.set(g, all);
  g.addEventListener('dispose', () => {
    for (const other of all.splice(0)) if (other !== g) other.dispose();
  });
}

/**
 * Makes the next simpler step of a shape. Says whether all are there. What is painted on it stays whole, which costs
 * a few triangles more; `torn`: it may come apart where two pieces of the paint meet.
 */
export function refine(g: THREE.BufferGeometry, torn = false): boolean {
  if (!works || !g.index) return true;
  const all = family(g);
  const step = STEPS[all.length - 1];
  if (!step) return true;
  const from = all[all.length - 1];
  // Never more than there are: the tool takes that badly.
  const most = Math.min(from.index!.count, Math.round((all[0].index!.count / 3) * step[0]) * 3);
  const [index] = tool.simplify(new Uint32Array(from.index!.array), spread(g, corners(g)), 3, most, step[1], ['ErrorAbsolute', 'Prune', ...(torn ? (['Permissive'] as const) : [])]);
  const simple = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) simple.setAttribute(name, a);
  simple.morphAttributes = g.morphAttributes;
  simple.setIndex(new THREE.BufferAttribute(index, 1));
  simple.boundingBox = g.boundingBox;
  simple.boundingSphere = g.boundingSphere;
  join(all, simple);
  return all.length > STEPS.length;
}

/** Draws a mesh in one of its steps: 0 is full, higher ones are simpler. */
export function draw(mesh: THREE.Mesh, step: number): void {
  const all = families.get(mesh.geometry);
  if (all) mesh.geometry = all[Math.min(step, all.length - 1)];
}

/** What is on this layer is only there while the picture of the shadows is drawn. */
const SHADES = 7;
const dark = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, shadowSide: THREE.DoubleSide });

/** A rough shape that throws a shadow in place of the fine ones. Hang it on whatever it belongs to. */
export function shade(shape: THREE.BufferGeometry, bones?: THREE.Skeleton): THREE.Mesh {
  let m: THREE.Mesh;
  if (bones) {
    const s = new THREE.SkinnedMesh(shape, dark);
    s.bind(bones, new THREE.Matrix4());
    m = s;
  } else m = new THREE.Mesh(shape, dark);
  m.name = 'shade';
  m.castShadow = true;
  m.layers.set(SHADES);
  return m;
}

export const isShade = (o: THREE.Object3D): boolean => o.layers.isEnabled(SHADES);

/** Called just before the picture of the shadows is drawn, and after everything is. */
export function showShades(camera: THREE.Camera, on: boolean): void {
  if (on) camera.layers.enable(SHADES);
  else camera.layers.disable(SHADES);
}

/** Leaves out what nobody can see. Its shade stays. */
export function hide(mesh: THREE.Object3D, on: boolean): void {
  if (on) mesh.layers.disable(0);
  else mesh.layers.enable(0);
}

/**
 * A rough shape with only the corners it needs, in metres. `most`: triangles; `error`: how far off a surface may be.
 * `clear` tells which corners belong to something light shines through.
 */
export function rough(shapes: THREE.BufferGeometry[], most: number, error: number, place?: THREE.Matrix4, clear?: (g: THREE.BufferGeometry, corner: number) => boolean): THREE.BufferGeometry {
  const list = shapes.filter((g) => g.index);
  const skin = list.every((g) => g.getAttribute('skinIndex'));
  const parts = list.map((g) => {
    // Corners at the same place count as one, or seams would hold everything in place.
    const at = corners(g, place);
    const loose = spread(g, at);
    let index = new Uint32Array(g.index!.array);
    if (clear) index = index.filter((_, i) => !clear(g, g.index!.getX(i - (i % 3))));
    if (works) {
      const same = tool.generatePositionRemap(loose, 3);
      for (let i = 0; i < index.length; i++) index[i] = same[index[i]];
    }
    return { g, at, loose, index };
  });
  const total = parts.reduce((n, p) => n + p.index.length, 0);
  let count = 0;
  for (const p of parts) {
    const left = Math.min(p.index.length, Math.floor((most * p.index.length) / total) * 3);
    if (works) p.index = new Uint32Array(tool.simplify(p.index, p.loose, 3, left, error, ['ErrorAbsolute', 'Prune', 'Permissive'])[0]);
    count += p.index.length;
  }
  const index = new Uint32Array(count);
  const from: [(typeof parts)[0], number][] = [];
  let n = 0;
  for (const p of parts) {
    const place = new Map<number, number>();
    for (const i of p.index) {
      let k = place.get(i);
      if (k === undefined) {
        place.set(i, (k = from.length));
        from.push([p, i]);
      }
      index[n++] = k;
    }
  }
  const out = new THREE.BufferGeometry();
  const at = new Float32Array(from.length * 3);
  from.forEach(([p, i], k) => at.set(p.at.subarray(i * 3, i * 3 + 3), k * 3));
  out.setAttribute('position', new THREE.BufferAttribute(at, 3));
  if (skin) {
    const bones = new Uint8Array(from.length * 4);
    const pull = new Uint8Array(from.length * 4);
    from.forEach(([{ g }, i], k) => {
      const J = g.getAttribute('skinIndex');
      const W = g.getAttribute('skinWeight');
      for (let c = 0; c < 4; c++) {
        bones[k * 4 + c] = J.getComponent(i, c);
        pull[k * 4 + c] = Math.round(W.getComponent(i, c) * 255);
      }
    });
    out.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
    out.setAttribute('skinWeight', new THREE.BufferAttribute(pull, 4, true));
  }
  out.setIndex(from.length < 65536 ? new THREE.BufferAttribute(new Uint16Array(index), 1) : new THREE.BufferAttribute(index, 1));
  return out;
}
