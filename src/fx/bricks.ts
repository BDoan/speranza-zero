import * as THREE from 'three';

/**
 * What is behind a locked door of the hotel: bricks, laid in a hurry, and a sign from the management. It is one picture,
 * painted when the first door falls out of its frame.
 */
const PAGE = 768;
/** The wall fills the left side of the picture from top to bottom, the signs are on the right, one above the other. */
const WALL = 332;
const SIGN = 188;
const SIGNS: [string, string][] = [
  ['SORRY! WE RAN', 'OUT OF ROOM.'],
  ['NEXT TIME,', 'KNOCK.'],
  ['ROOM WITH A VIEW', '(VIEW NOT INCLUDED)'],
  ['CONGRATULATIONS!', 'YOU FOUND THE WALL.']
];
/** In metres: the door, and the board that somebody nailed to the bricks. */
const DOOR = [0.95, 2.2];
const BOARD = [0.68, 0.68 * (SIGN / (PAGE - WALL - 4))];
const BRICKS = ['#8e4a34', '#9c5540', '#7d3f2e', '#a8624a', '#6e3a2c', '#935038'];

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

/** Kept between raids, see sprites.ts. */
let paint: THREE.MeshBasicMaterial | null = null;
let picture: THREE.CanvasTexture | null = null;

function draw(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PAGE;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#a89c8a';
  g.fillRect(0, 0, PAGE, PAGE);
  const tall = 26;
  const wide = 84;
  for (let row = 0, y = 2; y < PAGE; row++, y += tall) {
    for (let x = -wide * (row % 2 ? 0.95 : 0.45); x < WALL; x += wide) {
      const [bx, by] = [x + rnd(1, 4), y + rnd(0, 3)];
      const [bw, bh] = [wide - rnd(5, 9), tall - rnd(5, 8)];
      g.fillStyle = BRICKS[Math.floor(Math.random() * BRICKS.length)];
      g.fillRect(bx, by, bw, bh);
      // Light from above, and crumbs.
      g.fillStyle = 'rgba(255,225,200,.16)';
      g.fillRect(bx, by, bw, 2);
      g.fillStyle = 'rgba(20,8,4,.34)';
      g.fillRect(bx, by + bh - 2, bw, 3);
      for (let i = 0; i < 12; i++) {
        g.fillStyle = i % 2 ? 'rgba(30,10,5,.22)' : 'rgba(255,215,190,.13)';
        g.fillRect(bx + rnd(0, bw - 6), by + rnd(2, bh - 4), rnd(1, 7), rnd(1, 3));
      }
      // Nobody has wiped the mortar off.
      if (Math.random() < 0.55) {
        g.fillStyle = '#b8ac99';
        g.beginPath();
        g.ellipse(bx + rnd(0, bw), by + bh + 1, rnd(5, 14), rnd(3, 6), 0, 0, 7);
        g.fill();
      }
    }
  }
  // The frame throws its shadow on it, and so does the board.
  for (const [x0, y0, x1, y1] of [[0, 0, 26, 0], [WALL, 0, WALL - 18, 0], [0, 0, 0, 40]]) {
    const shade = g.createLinearGradient(x0, y0, x1, y1);
    shade.addColorStop(0, 'rgba(8,4,3,.62)');
    shade.addColorStop(1, 'rgba(8,4,3,0)');
    g.fillStyle = shade;
    g.fillRect(0, 0, WALL, PAGE);
  }
  const k = WALL / DOOR[0];
  g.save();
  g.translate(WALL / 2 + 4, PAGE * 0.36 + 7);
  g.rotate(0.07);
  g.filter = 'blur(5px)';
  g.fillStyle = 'rgba(8,4,3,.6)';
  g.fillRect((-BOARD[0] * k) / 2, (-BOARD[1] * k) / 2, BOARD[0] * k, BOARD[1] * k);
  g.restore();
  SIGNS.forEach((lines, i) => {
    const x = WALL + 4;
    const y = i * (SIGN + 5);
    const w = PAGE - x;
    g.save();
    g.beginPath();
    g.rect(x - 2, y - 2, w + 2, SIGN + 4);
    g.clip();
    g.fillStyle = ['#e8dcc0', '#e2d9c6', '#eadfc4', '#dfd3b8'][i];
    g.fillRect(x - 2, y - 2, w + 2, SIGN + 4);
    for (let n = 0; n < 46; n++) {
      g.fillStyle = `rgba(110,78,44,${rnd(0.04, 0.15)})`;
      g.fillRect(x, y + rnd(0, SIGN), w, rnd(0.6, 2.4));
    }
    g.strokeStyle = 'rgba(70,40,20,.5)';
    g.lineWidth = 6;
    g.strokeRect(x, y, w, SIGN);
    for (const nail of [x + 16, x + w - 16]) {
      g.fillStyle = '#3a3430';
      g.beginPath();
      g.arc(nail, y + SIGN / 2, 5, 0, 7);
      g.fill();
    }
    lines.forEach((text, row) => brush(g, text, x + w / 2, y + SIGN * (row ? 0.73 : 0.32), w - 64, row ? '#1f1a18' : '#a3221c'));
    g.restore();
  });
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Letters painted by hand: none stands quite straight. */
function brush(g: CanvasRenderingContext2D, text: string, x: number, y: number, wide: number, color: string): void {
  const face = (px: number): string => `700 ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  g.font = face(100);
  const size = Math.min(78, (100 * wide) / g.measureText(text).width);
  g.font = face(size);
  g.textBaseline = 'middle';
  g.fillStyle = color;
  let at = x - g.measureText(text).width / 2;
  for (const letter of text) {
    g.save();
    g.translate(at, y + rnd(-2, 2));
    g.rotate(rnd(-0.035, 0.035));
    g.fillText(letter, 0, 0);
    g.restore();
    at += g.measureText(letter).width;
  }
}

/** The walls that have come to light so far. */
export class Bricks {
  private walls: THREE.Mesh[] = [];
  private next = Math.floor(Math.random() * SIGNS.length);

  constructor(private group: THREE.Group, private light: (at: THREE.Vector3, amb: THREE.Color, glow: THREE.Color) => void) {
    if (paint) return;
    paint = new THREE.MeshBasicMaterial({ name: 'bricks', vertexColors: true, map: new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1) });
    paint.map!.needsUpdate = true;
    // Something to draw, once and out of sight, so that the shader is ready when the first door falls.
    const g = new THREE.BufferGeometry();
    for (const [name, n] of [['position', 3], ['color', 3], ['uv', 2]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * n), n));
    const once = new THREE.Mesh(g, paint);
    once.frustumCulled = false;
    once.onAfterRender = () => (once.visible = false);
    this.walls.push(once);
    this.group.add(once);
  }

  /** Fills the frame of a door: where the middle of its threshold is, and how it stands. */
  public show(foot: THREE.Vector3, turn: THREE.Quaternion, size: number): void {
    if (!picture) {
      picture = draw();
      paint!.map!.dispose();
      paint!.map = picture;
    }
    const at: number[] = [];
    const uv: number[] = [];
    const color: number[] = [];
    const index: number[] = [];
    const amb = new THREE.Color();
    const glow = new THREE.Color();
    const p = new THREE.Vector3();
    const board = (x: number, y: number, z: number, w: number, h: number, lean: number, u0: number, v0: number, u1: number, v1: number): void => {
      const from = at.length / 3;
      for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const [a, b] = [(s * w) / 2, (t * h) / 2];
        p.set(x + a * Math.cos(lean) - b * Math.sin(lean), y + a * Math.sin(lean) + b * Math.cos(lean), z);
        at.push(p.x, p.y, p.z);
        uv.push(s < 0 ? u0 : u1, 1 - (t < 0 ? v1 : v0));
        p.z += 0.4;
        this.light(p.multiplyScalar(size).applyQuaternion(turn).add(foot), amb, glow);
        // Much duller than somebody who stands there: a wall sees only half of the room.
        const grey = (amb.r + amb.g + amb.b) / 6 + (glow.r + glow.g + glow.b) / 6;
        for (const c of ['r', 'g', 'b'] as const) color.push(0.1 + 0.3 * grey + 0.28 * amb[c] + 0.32 * glow[c]);
      }
      index.push(from, from + 1, from + 2, from, from + 2, from + 3);
    };
    const sign = this.next++ % SIGNS.length;
    board(0, 0.01 + DOOR[1] / 2, 0.02, DOOR[0], DOOR[1], 0, 1 / PAGE, 0, (WALL - 1) / PAGE, 1);
    board(0, 0.01 + DOOR[1] * 0.64, 0.032, BOARD[0], BOARD[1], -0.07, (WALL + 4) / PAGE, (sign * (SIGN + 5)) / PAGE, 1, (sign * (SIGN + 5) + SIGN) / PAGE);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setIndex(index);
    const wall = new THREE.Mesh(g, paint!);
    wall.position.copy(foot);
    wall.quaternion.copy(turn);
    wall.scale.setScalar(size);
    this.walls.push(wall);
    this.group.add(wall);
  }

  public clear(): void {
    for (const w of this.walls) {
      w.removeFromParent();
      w.geometry.dispose();
    }
    this.walls.length = 0;
  }
}
