import * as THREE from 'three';

/** A box of the valley that belongs to one part of a building: number, then least x, height, z and greatest x, height, z. */
export type Part = [number, number, number, number, number, number, number];
/** An opening between two parts: both numbers, its box (as thick as the wall it is in), and its name if it can be shut. */
export type Way = [number, number, number, number, number, number, number, number, string?];
/** A piece of the screen: least x, y, greatest x, y, from -1 to 1. */
type Pane = [number, number, number, number];

/** The part that is no building at all. */
export const OPEN_AIR = 0;

const WHOLE: Pane = [-1, -1, 1, 1];
/** Whoever stands this close to an opening (metres) looks through all of it. */
const AT_IT = 0.6;
/** Through more openings than this nobody looks. */
const DEEP = 6;

/**
 * What shows through doors and windows. A big building is cut into parts, with openings between them. From the part
 * the eye is in, the look goes through every opening that is on the screen into the next part, and on from there
 * through whatever can be seen inside that opening.
 */
export class Sight {
  /** Names of openings that are shut. */
  public readonly shut = new Set<string>();
  /** For every part the pieces of the screen it may show on. */
  private panes: Pane[][];
  private readonly m = new THREE.Matrix4();
  private readonly eye = new THREE.Vector3();
  private readonly n: number;

  constructor(private readonly parts: Part[], private readonly ways: Way[]) {
    this.n = 1 + Math.max(0, ...parts.map((p) => p[0]));
    this.panes = this.none();
  }

  /** The part a place belongs to: the first box that holds it. */
  public part(p: { x: number; y: number; z: number }): number {
    for (const [k, x0, y0, z0, x1, y1, z1] of this.parts) if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1 && p.z > z0 && p.z < z1) return k;
    return OPEN_AIR;
  }

  /** Metres to the nearest opening into the open air. */
  public off(p: { x: number; y: number; z: number }): number {
    let best = Infinity;
    for (const [a, b, x0, y0, z0, x1, y1, z1] of this.ways)
      if (a === OPEN_AIR || b === OPEN_AIR) best = Math.min(best, Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(y0 - p.y - 1, 0, p.y - y1), Math.max(z0 - p.z, 0, p.z - z1)));
    return best;
  }

  private none(): Pane[][] {
    return Array.from({ length: this.n }, () => []);
  }

  public look(camera: THREE.Camera): void {
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.panes = this.none();
    this.visit(this.part(this.eye), WHOLE, []);
  }

  /** Can anything of this part be on the screen? */
  public shows(part: number): boolean {
    return this.panes[part].length > 0;
  }

  /** Can a box in this part be on the screen? */
  public holds(part: number, b: THREE.Box3): boolean {
    const panes = this.panes[part];
    if (!panes.length) return false;
    if (panes.some((p) => within(WHOLE, p))) return true;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < 8; i++) {
      const v = V.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z, 1).applyMatrix4(this.m);
      if (v.w < 0.05) return true;
      x0 = Math.min(x0, v.x / v.w);
      y0 = Math.min(y0, v.y / v.w);
      x1 = Math.max(x1, v.x / v.w);
      y1 = Math.max(y1, v.y / v.w);
    }
    return panes.some((p) => x0 < p[2] && x1 > p[0] && y0 < p[3] && y1 > p[1]);
  }

  private visit(part: number, pane: Pane, from: number[]): void {
    const old = this.panes[part];
    if (old.some((p) => within(pane, p))) return;
    this.panes[part] = [...old.filter((p) => !within(p, pane)), pane];
    if (from.length >= DEEP) return;
    for (const w of this.ways) {
      if ((w[0] !== part && w[1] !== part) || (w[8] && this.shut.has(w[8]))) continue;
      const next = w[0] === part ? w[1] : w[0];
      if (from.includes(next)) continue;
      const hole = this.hole(w);
      if (!hole) continue;
      const seen: Pane = [Math.max(pane[0], hole[0]), Math.max(pane[1], hole[1]), Math.min(pane[2], hole[2]), Math.min(pane[3], hole[3])];
      if (seen[0] < seen[2] && seen[1] < seen[3]) this.visit(next, seen, [...from, part]);
    }
  }

  /** Where on the screen an opening is, or null when it is behind the eye. */
  private hole([, , x0, y0, z0, x1, y1, z1]: Way): Pane | null {
    const e = this.eye;
    const off = Math.hypot(Math.max(x0 - e.x, 0, e.x - x1), Math.max(y0 - e.y, 0, e.y - y1), Math.max(z0 - e.z, 0, e.z - z1));
    if (off < AT_IT) return WHOLE;
    for (let i = 0; i < 8; i++) C[i].set(i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0, 1).applyMatrix4(this.m);
    let out: Pane | null = null;
    const add = (x: number, y: number): void => {
      out = out ? [Math.min(out[0], x), Math.min(out[1], y), Math.max(out[2], x), Math.max(out[3], y)] : [x, y, x, y];
    };
    // Only what lies in front of the eye: edges that go past it are cut off there.
    const NEAR = 0.05;
    for (const c of C) if (c.w > NEAR) add(c.x / c.w, c.y / c.w);
    for (const [i, j] of EDGES) {
      const a = C[i];
      const b = C[j];
      if (a.w > NEAR === b.w > NEAR) continue;
      const k = (NEAR - a.w) / (b.w - a.w);
      add((a.x + (b.x - a.x) * k) / NEAR, (a.y + (b.y - a.y) * k) / NEAR);
    }
    return out;
  }
}

/** Is the first pane a part of the second? */
function within(a: Pane, b: Pane): boolean {
  return a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3];
}

const V = new THREE.Vector4();
const C = Array.from({ length: 8 }, () => new THREE.Vector4());
/** The edges of a box between its corners, whose numbers say with one bit each how they lie. */
const EDGES = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [1, 2, 4].filter((bit) => !(i & bit)).map((bit) => [i, i | bit]));
