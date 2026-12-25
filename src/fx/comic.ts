import * as THREE from 'three';
import { faceOf, lettering, Letters } from '../entities/brush';
import { ui } from '../ui/scale';

/** What letters are written with: from the top down, their edge, and a star behind them. */
export interface Ink {
  top: string;
  low: string;
  edge?: string;
  star?: string;
  /** Or they stand on a card, with a line round them. */
  card?: string;
  line?: string;
  face?: Letters;
}

export const INK = {
  gold: { top: '#fff6b8', low: '#ffab14' },
  red: { top: '#ffb08a', low: '#f0281e' },
  mint: { top: '#d8ffd2', low: '#38c95a' },
  ice: { top: '#ffffff', low: '#58c4ff' },
  pink: { top: '#ffe0f2', low: '#ff4fa8' },
  violet: { top: '#f0dcff', low: '#a45cff' },
  milk: { top: '#ffffff', low: '#ffe9bd' },
  /** For what is worth a star. */
  boom: { top: '#fffbe0', low: '#ffc21e', star: '#e8281c' },
  prize: { top: '#7a2f00', low: '#b84a00', edge: '#fff6d8', star: '#ffc21e' },
  /** Red pencil on paper, a rubber stamp, and a label on a suitcase. */
  pencil: { top: '#f0372b', low: '#c9141c', card: '#fff9ec' },
  stamp: { top: '#e2281f', low: '#b8121a', card: '#fff4dc', line: '#c9141c' },
  label: { top: '#33303a', low: '#17151b', card: '#ffd84a', line: '#17151b' }
} satisfies Record<string, Ink>;

/** Something to be written: `|` begins a new line. Or a picture, `w` by `h` pixels, whose letters are 72 high. */
export type Cut = [text: string, ink: Ink] | { name: string; w: number; h: number; draw(g: CanvasRenderingContext2D): void };

/** Where something is on the sheet, and how large: 1 = as high as one line. */
interface Cell {
  u: number;
  v: number;
  du: number;
  dv: number;
  w: number;
  h: number;
}

export interface Pop {
  cell: Cell;
  at: THREE.Vector3;
  age: number;
  long: number;
  size: number;
  tilt: number;
  rise: number;
  /** It has to go somewhere else, and slides there. */
  to?: THREE.Vector3;
  /** Stays below the middle of the picture, where one aims. */
  low?: boolean;
}

const SHEET = { w: 2048, h: 1024 };
/** Pixels: the letters, from one line to the next, round everything, and how much larger a star is than what is written on it. */
const LETTER = 72;
const LINE = 64;
const ROOM = 14;
const STAR = { w: 1.42, h: 2.3 };
/** How much larger a card is. */
const CARD = { w: 52, h: 34 };
const MOST = 48;
/** The compass and the clock stay free: so much of the picture's height, or so many pixels of the interface. */
const TOP = { share: 0.24, px: 104 };
/** What stays low is this far below the middle, as a share of half the picture's height. */
const LOW = 0.17;
/** On a screen lower than this, small words take up to so many times more of it, but not more than so much: they are to be read there too. */
const SMALL = { px: 540, grow: 1.45, most: 0.066 };

const q0 = new THREE.Quaternion();
const q1 = new THREE.Quaternion();
const turn = new THREE.Euler(0, 0, 0, 'YXZ');
const m4 = new THREE.Matrix4();
const back = new THREE.Quaternion();
const s0 = new THREE.Vector3();
const p0 = new THREE.Vector3();
const p1 = new THREE.Vector3();
const AHEAD = new THREE.Vector3(0, 0, 1);

/** Overshoots a little before it stands. */
const jump = (k: number): number => 1 + 2.9 * (k - 1) ** 3 + 1.9 * (k - 1) ** 2;

/**
 * Words like in a comic: they pop up in the world, drift off and are gone. Nothing hides them, and they are as large from
 * far away as from near by. All of them are cut out of one sheet, which is written on when somebody `learn`s them.
 */
export class Comic {
  /** There is no sheet until there is something to write. */
  private g: CanvasRenderingContext2D | null = null;
  private sheet: THREE.CanvasTexture | null = null;
  private paint = new THREE.MeshBasicMaterial({ transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false, fog: false });
  private mesh: THREE.InstancedMesh;
  private cells = new Map<string, Cell>();
  /** Where the next one goes on the sheet. */
  private pen = { x: 0, y: 0, high: 0 };
  private pops: Pop[] = [];
  private marks: { cell: Cell; at: THREE.Vector3; size: number; tilt: number }[] = [];
  /** Something new is on the sheet. */
  private fresh = false;
  private gone = false;
  /** The camera of the last picture. */
  private eye = new THREE.Vector3();
  private slope = 0.5;

  constructor(private scene: THREE.Object3D) {
    const shape = new THREE.PlaneGeometry(1, 1);
    shape.setAttribute('cell', new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4));
    this.paint.color.setScalar(1.5);
    this.paint.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 cell;').replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = cell.xy + uv * cell.zw;');
    };
    this.paint.customProgramCacheKey = () => 'comic';
    this.mesh = new THREE.InstancedMesh(shape, this.paint, MOST);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 50;
    this.mesh.count = 0;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  // ------------------------------------------------------------------ the sheet

  private open(): CanvasRenderingContext2D {
    if (this.g) return this.g;
    const c = document.createElement('canvas');
    c.width = SHEET.w;
    c.height = SHEET.h;
    this.g = c.getContext('2d')!;
    this.sheet = this.paint.map = new THREE.CanvasTexture(c);
    this.sheet.colorSpace = THREE.SRGBColorSpace;
    this.sheet.premultiplyAlpha = true;
    this.sheet.anisotropy = 4;
    this.paint.needsUpdate = true;
    return this.g;
  }

  /** Writes all of these down, so that they are there when they are needed. */
  public learn(cuts: Cut[]): void {
    void lettering().then(() => {
      const fresh = cuts.filter((c) => !this.cells.has(nameOf(c)));
      if (this.gone || !fresh.length) return;
      const g = this.open();
      if (!this.write(g, fresh)) {
        // The sheet is full: a new one. What still flies about had its time.
        g.clearRect(0, 0, SHEET.w, SHEET.h);
        this.cells.clear();
        this.clear();
        Object.assign(this.pen, { x: 0, y: 0, high: 0 });
        if (!this.write(g, cuts)) console.warn('More words than fit on a sheet');
      }
      this.sheet!.needsUpdate = true;
      this.fresh = true;
    });
  }

  /** Makes everything ready behind the loading picture. */
  public sample(): void {
    this.open();
    this.fresh = true;
  }

  /** The high ones first: that way there is less left over beside them. False when there is no room. */
  private write(g: CanvasRenderingContext2D, cuts: Cut[]): boolean {
    return cuts
      .map((c) => ({ c, ...measure(g, c) }))
      .sort((a, b) => b.h - a.h)
      .every((x) => this.cut(g, x.c, x.w, x.h));
  }

  private cut(g: CanvasRenderingContext2D, c: Cut, w: number, h: number): boolean {
    const { pen } = this;
    const wide = Math.ceil(w) + 2 * ROOM;
    const high = Math.ceil(h) + 2 * ROOM;
    if (pen.x + wide > SHEET.w) {
      pen.x = 0;
      pen.y += pen.high;
      pen.high = 0;
    }
    if (pen.y + high > SHEET.h) return false;
    g.save();
    g.translate(pen.x + wide / 2, pen.y + high / 2);
    if (Array.isArray(c)) write(g, c[0].split('|'), c[1], w, h);
    else c.draw(g);
    g.restore();
    this.cells.set(nameOf(c), { u: pen.x / SHEET.w, v: 1 - (pen.y + high) / SHEET.h, du: wide / SHEET.w, dv: high / SHEET.h, w: wide / LINE, h: high / LINE });
    pen.x += wide;
    pen.high = Math.max(pen.high, high);
    return true;
  }

  // ------------------------------------------------------------------ in the world

  /** Off while somebody takes a picture. */
  public set shown(on: boolean) {
    this.mesh.visible = on && this.mesh.count > 0;
  }

  /** How high it is in the picture, and how wide: 1 is the height of the picture. */
  public tall(name: string, size: number): number {
    return this.fit(size) * (this.cells.get(name)?.h ?? 1);
  }

  public wide(name: string, size: number): number {
    return this.fit(size) * (this.cells.get(name)?.w ?? 1);
  }

  private fit(size: number): number {
    return Math.max(size, Math.min(SMALL.most, size * THREE.MathUtils.clamp(SMALL.px / ui.h, 1, SMALL.grow)));
  }

  /** It pops up here. `size`: how high a line is, as a share of the picture. */
  public pop(name: string, at: THREE.Vector3, size = 0.05, long = 0.9, tilt = (Math.random() - 0.5) * 0.3, rise = 0.8): Pop | null {
    const cell = this.cells.get(name);
    if (!cell) return null;
    if (this.pops.length >= 24) this.pops.shift();
    const pop = { cell, at: at.clone(), age: 0, long, size: this.fit(size), tilt, rise };
    this.pops.push(pop);
    return pop;
  }

  /** It makes room for another one. */
  public hush(p: Pop): void {
    p.long = Math.min(p.long, p.age + 0.1);
  }

  /** Whether there is room here, below the compass, for something so high. */
  public fits(at: THREE.Vector3, tall: number): boolean {
    p1.copy(at).sub(this.eye).applyQuaternion(back);
    return p1.z > -0.3 || p1.y <= -p1.z * this.slope * (this.top - tall);
  }

  /** How high it goes up in the picture: 1 is its upper edge. */
  private get top(): number {
    return 1 - 2 * Math.min(TOP.share, TOP.px / ui.h);
  }

  /** It is here in this one picture. */
  public mark(name: string, at: THREE.Vector3, size = 0.04, tilt = 0): void {
    const cell = this.cells.get(name);
    if (cell && this.marks.length < MOST) this.marks.push({ cell, at: at.clone(), size: this.fit(size), tilt });
  }

  /** `eye`, `yaw`, `pitch`: the camera. `wide`: half the height of the picture, one metre away from it. */
  public update(dt: number, eye: THREE.Vector3, yaw: number, pitch: number, wide: number): void {
    back.copy(q0.setFromEuler(turn.set(pitch, yaw, 0))).invert();
    this.eye.copy(eye);
    this.slope = wide;
    const { top } = this;
    const side = ui.w / ui.h;
    let n = 0;
    const cell = this.mesh.geometry.getAttribute('cell') as THREE.InstancedBufferAttribute;
    const show = (c: Cell, at: THREE.Vector3, size: number, tilt: number, low = false): void => {
      p1.copy(at).sub(eye).applyQuaternion(back);
      if (n >= MOST || p1.z > -0.3) return;
      const deep = -p1.z;
      // A little smaller where it is far away, so that one sees which one is nearer.
      const tall = size * (0.62 + 0.38 * Math.min(1, 9 / deep));
      // What stands above somebody close by, or beside somebody at the edge, stays in the picture.
      const half = deep * wide;
      p1.y = Math.min(p1.y, half * ((low ? -LOW : top) - c.h * tall));
      const edge = half * Math.max(0, side - c.w * tall);
      if (Math.abs(p1.x) < half * side) p1.x = THREE.MathUtils.clamp(p1.x, -edge, edge);
      const k = 2 * half * tall;
      p1.applyQuaternion(q0).add(eye);
      this.mesh.setMatrixAt(n, m4.compose(p1, q1.setFromAxisAngle(AHEAD, tilt).premultiply(q0), s0.set(c.w * k, c.h * k, 1)));
      cell.setXYZW(n++, c.u, c.v, c.du, c.dv);
    };
    for (const m of this.marks) show(m.cell, m.at, m.size, m.tilt);
    this.marks.length = 0;
    for (let i = 0; i < this.pops.length; i++) {
      const p = this.pops[i];
      if ((p.age += dt) >= p.long) {
        this.pops.splice(i--, 1);
        continue;
      }
      if (p.to) p.at.lerp(p.to, 1 - Math.exp(-16 * dt));
      const k = Math.min(1, p.age / 0.17);
      const out = Math.max(0, 1 - (p.long - p.age) / 0.16);
      p0.copy(p.at).setY(p.at.y + p.rise * (1 - Math.exp(-2.2 * p.age)));
      show(p.cell, p0, p.size * Math.max(0.02, jump(k)) * (1 - out * out), p.tilt * (1.6 - 0.6 * k), p.low);
    }
    // What was just written goes to the graphics chip now, as a dot, and not in the middle of a fight.
    if (!n && this.fresh) this.mesh.setMatrixAt(n++, m4.makeScale(0, 0, 0));
    this.fresh = false;
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (!n) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    cell.needsUpdate = true;
  }

  public clear(): void {
    this.pops.length = this.marks.length = 0;
  }

  public dispose(): void {
    this.gone = true;
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.dispose();
    this.paint.dispose();
    this.sheet?.dispose();
  }
}

const nameOf = (c: Cut): string => (Array.isArray(c) ? c[0] : c.name);

/** How many pixels it takes, without the room round it. */
function measure(g: CanvasRenderingContext2D, c: Cut): { w: number; h: number } {
  if (!Array.isArray(c)) return { w: c.w, h: c.h };
  const [text, ink] = c;
  const lines = text.split('|');
  g.font = faceOf(ink.face ?? 'comic');
  const w = (Math.max(...lines.map((l) => g.measureText(l).width)) * LETTER) / 100 + LETTER * 0.2;
  const h = lines.length * LINE;
  if (ink.card) return { w: w + CARD.w, h: h + CARD.h };
  return ink.star ? { w: w * STAR.w, h: h + LINE * (STAR.h - 1) } : { w, h };
}

/** Always the same sort of untidy. */
const shaky = (i: number): number => Math.sin(i * 12.9898 + 4.1) % 1;

/** Letter for letter, none of them quite straight. The middle is at 0, 0. */
function write(g: CanvasRenderingContext2D, lines: string[], ink: Ink, w: number, h: number): void {
  const edge = ink.edge ?? '#1c1216';
  g.lineJoin = 'round';
  if (ink.star) star(g, w, h, ink.star);
  if (ink.card) {
    card(g, w, h, ink.card, ink.line);
    // Leaning letters are a little too far right and too high for the middle of a card.
    g.translate(-6, 4);
  }
  g.font = faceOf(ink.face ?? 'comic');
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const k = LETTER / 100;
  const each = (paint: (letter: string) => void): void =>
    lines.forEach((l, row) => {
      let x = -g.measureText(l).width / 2;
      const y = (row - (lines.length - 1) / 2) * LINE + LETTER * 0.34;
      [...l].forEach((letter, i) => {
        const wide = g.measureText(letter).width;
        g.save();
        g.translate((x + wide / 2) * k, y + shaky(i + row * 7) * 3);
        g.rotate(shaky(i * 3 + 1) * 0.06);
        g.transform(k, 0, -0.14 * k, k, 0, 0);
        paint(letter);
        g.restore();
        // An I that stands too close to a V reads like an N.
        x += wide + (letter === 'I' && l[i + 1] === 'V' ? 11 : 0);
      });
    });
  // A shadow, the edge, and then the letters themselves.
  g.fillStyle = g.strokeStyle = edge;
  g.lineWidth = 22;
  if (!ink.card) {
    each((c) => g.strokeText(c, 4, 7));
    each((c) => g.strokeText(c, 0, 0));
  }
  const fill = g.createLinearGradient(0, -74, 0, 4);
  fill.addColorStop(0.1, ink.top);
  fill.addColorStop(0.95, ink.low);
  g.fillStyle = fill;
  each((c) => g.fillText(c, 0, 0));
}

/** A piece of cardboard. */
function card(g: CanvasRenderingContext2D, w: number, h: number, color: string, line?: string): void {
  const box = (off: number): void => {
    g.beginPath();
    g.roundRect(off - w / 2, off - h / 2, w - 2 * off, h - 2 * off, 16 - off * 0.6);
  };
  box(4);
  g.lineWidth = 12;
  g.strokeStyle = '#1c1216';
  g.stroke();
  g.fillStyle = color;
  g.fill();
  if (!line) return;
  box(13);
  g.lineWidth = 5;
  g.strokeStyle = line;
  g.stroke();
}

/** Like something that goes off in a comic. */
function star(g: CanvasRenderingContext2D, w: number, h: number, color: string): void {
  const n = 2 * Math.round(7 + w / 90);
  const way = (grow: number): void => {
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = (i % 2 ? 0.7 : 0.92 + 0.08 * shaky(i)) * grow;
      // Rather a box than an egg: the words are wide.
      const fit = (x: number): number => Math.sign(x) * Math.abs(x) ** 0.72;
      g.lineTo((fit(Math.cos(a)) * r * w) / 2, (fit(Math.sin(a)) * r * h) / 2);
    }
    g.closePath();
  };
  way(1);
  g.lineWidth = 12;
  g.strokeStyle = '#1c1216';
  g.stroke();
  g.fillStyle = '#fff4d4';
  g.fill();
  way(0.9);
  g.fillStyle = color;
  g.fill();
}
