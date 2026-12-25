import * as THREE from 'three';

/** A box of the valley that belongs to one part of a building: number, then least x, height, z and greatest x, height, z. */
export type Part = [number, number, number, number, number, number, number];
/** An opening between two parts: both numbers, its box (flat one way), and its name if it can be shut. */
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
  /** For every part the piece of the screen it may show on. */
  private panes: (Pane | null)[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly eye = new THREE.Vector3();
  private readonly n: number;

  constructor(private readonly parts: Part[], private readonly ways: Way[]) {
    this.n = 1 + Math.max(0, ...parts.map((p) => p[0]));
  }

  /** The part a place belongs to: the first box that holds it. */
  public part(p: { x: number; y: number; z: number }): number {
    for (const [k, x0, y0, z0, x1, y1, z1] of this.parts) if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1 && p.z > z0 && p.z < z1) return k;
    return OPEN_AIR;
  }

  public look(camera: THREE.Camera): void {
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.panes = new Array<Pane | null>(this.n).fill(null);
    this.visit(this.part(this.eye), WHOLE, []);
  }

  /** Can anything of this part be on the screen? */
  public shows(part: number): boolean {
    return !!this.panes[part];
  }

  /** Can a box in this part be on the screen? */
  public holds(part: number, b: THREE.Box3): boolean {
    const pane = this.panes[part];
    if (!pane) return false;
    if (pane[0] <= -1 && pane[1] <= -1 && pane[2] >= 1 && pane[3] >= 1) return true;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < 8; i++) {
      const v = V.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z, 1).applyMatrix4(this.m);
      if (v.w < 0.05) return true;
      x0 = Math.min(x0, v.x / v.w);
      y0 = Math.min(y0, v.y / v.w);
      x1 = Math.max(x1, v.x / v.w);
      y1 = Math.max(y1, v.y / v.w);
    }
    return x0 < pane[2] && x1 > pane[0] && y0 < pane[3] && y1 > pane[1];
  }

  private visit(part: number, pane: Pane, from: number[]): void {
    const old = this.panes[part];
    if (old && old[0] <= pane[0] && old[1] <= pane[1] && old[2] >= pane[2] && old[3] >= pane[3]) return;
    this.panes[part] = old ? [Math.min(old[0], pane[0]), Math.min(old[1], pane[1]), Math.max(old[2], pane[2]), Math.max(old[3], pane[3])] : pane;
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
    // Its four corners, one after the other round it.
    const c = x0 === x1 ? [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]] : y0 === y1 ? [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]] : [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]];
    c.forEach(([x, y, z], i) => C[i].set(x, y, z, 1).applyMatrix4(this.m));
    let out: Pane | null = null;
    const add = (x: number, y: number): void => {
      out = out ? [Math.min(out[0], x), Math.min(out[1], y), Math.max(out[2], x), Math.max(out[3], y)] : [x, y, x, y];
    };
    // Only what lies in front of the eye: edges that go past it are cut off there.
    const NEAR = 0.05;
    for (let i = 0; i < 4; i++) {
      const a = C[i];
      const b = C[(i + 1) % 4];
      if (a.w > NEAR) add(a.x / a.w, a.y / a.w);
      if (a.w > NEAR !== b.w > NEAR) {
        const k = (NEAR - a.w) / (b.w - a.w);
        add((a.x + (b.x - a.x) * k) / NEAR, (a.y + (b.y - a.y) * k) / NEAR);
      }
    }
    return out;
  }
}

const V = new THREE.Vector4();
const C = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()];
