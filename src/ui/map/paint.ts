import { CREAM, DIM, ORANGE, write } from '../raid/ink';
import { House, Land, Layer, Storey } from './land';

/** Which part of a place is shown: its middle, and how many pixels a metre has. */
export interface View {
  x: number;
  z: number;
  k: number;
}

export type G = CanvasRenderingContext2D;

export const cream = (a: number): string => `rgba(242,239,230,${a})`;
const GROUND = '#132024';

/** From here on (pixels for a metre) furniture and steps are worth drawing. */
const NEAR = 4.6;
/** And here the names of rooms have room. */
const CLOSE = 6.5;

/** Everything that stands still: the ground, what grows and stands on it, and one floor of every house. `signs`: where names have to make room. */
export function paint(g: G, land: Land, v: View, w: number, h: number, dpr: number, floorOf: (h: House) => Storey, signs: { x: number; z: number }[]): void {
  const { half, reach, open } = land;
  const [here, around] = land.shades;
  const { k } = v;
  const px = 1 / k;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = GROUND;
  g.fillRect(0, 0, w, h);
  // From here on one unit is a metre.
  g.setTransform(k * dpr, 0, 0, k * dpr, (w / 2 - v.x * k) * dpr, (h / 2 - v.z * k) * dpr);
  g.lineJoin = 'round';
  g.imageSmoothingQuality = 'high';
  climb(g, land.slopes);
  if (around) g.drawImage(around.canvas, -around.half, -around.half, around.half * 2, around.half * 2);
  for (const l of land.slopes) stroke(g, l.path, cream(l.y % 25 ? 0.13 : 0.3), px * 0.8);
  g.fillStyle = GROUND;
  g.fillRect(-half, -half, half * 2, half * 2);
  fill(g, land.meadows, 'rgba(74,128,98,.24)');
  climb(g, land.heights);
  fill(g, land.tracks, 'rgba(214,190,150,.2)');
  fill(g, land.roads, '#40505a');
  g.drawImage(here.canvas, -here.half, -here.half, here.half * 2, here.half * 2);
  for (const l of land.heights) stroke(g, l.path, cream(l.y % 5 ? 0.12 : 0.28), px * 0.8);
  fill(g, land.water, '#1f6470');
  stroke(g, land.water, 'rgba(140,220,225,.5)', px);
  if (k > NEAR) fill(g, land.bushes, 'rgba(92,142,98,.4)');
  solid(g, open, '#2c3a41', k);
  for (const q of land.houses) {
    // Where a floor has a hole one looks down into the dark.
    fill(g, q.storeys[0].floor, '#0a1013');
    solid(g, floorOf(q), '#2c3a41', k);
  }
  fill(g, open.roofs, cream(0.15));
  stroke(g, open.roofs, cream(0.2), px * 0.7);
  for (const t of land.trees) tree(g, t.x, t.z, t.r, t.pine);
  for (const r of land.ropes) {
    const line = new Path2D();
    r.points.forEach((p, i) => (i ? line.lineTo(...p) : line.moveTo(...p)));
    stroke(g, line, 'rgba(8,14,17,.6)', px * 4.5);
    stroke(g, line, r.home ? ORANGE : DIM, px * 2);
  }
  // Nobody gets out there.
  const out = new Path2D();
  out.rect(-half * 9, -half * 9, half * 18, half * 18);
  out.rect(reach.x0, reach.z0, reach.x1 - reach.x0, reach.z1 - reach.z0);
  fill(g, out, 'rgba(8,13,16,.56)');

  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const X = (x: number): number => (x - v.x) * k + w / 2;
  const Z = (z: number): number => (z - v.z) * k + h / 2;
  // A sign with two lines below it.
  const taken = signs.map((s): Room => ({ x0: X(s.x) - 24, x1: X(s.x) + 24, y0: Z(s.z) - 14, y1: Z(s.z) + 42 }));
  const near = k > NEAR;
  for (const q of land.houses) {
    const s = floorOf(q);
    const [x, y] = label(g, q.name, near ? 12 : 10, X((q.x0 + q.x1) / 2), Z(q.z0), Z(q.z1), near ? 14 : 0, taken);
    if (near) write(g, s.name, x, y + 14, 13.5, ORANGE, { weight: 700 });
    if (k > CLOSE) for (const r of s.rooms) room(g, r.text, X(r.x), Z(r.z), r.wide * k - 8);
  }
  for (const n of land.names) label(g, n.text, 10, X(n.x), Z(n.z0), Z(n.z1), 0, taken);
}

interface Room {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Writes a name over a thing, further to the side or below it if something is in the way. `more`: height of a second line. */
function label(g: G, text: string, size: number, x: number, top: number, low: number, more: number, taken: Room[]): [number, number] {
  g.font = `800 ${size}px "Archivo Wide", "Arial Black", sans-serif`;
  const half = g.measureText(text).width / 2 + 3;
  const at = (dx: number, y: number): Room => ({ x0: x + dx - half, x1: x + dx + half, y0: y - size, y1: y + more + 3 });
  const free = (r: Room): boolean => taken.every((t) => r.x1 < t.x0 || r.x0 > t.x1 || r.y1 < t.y0 || r.y0 > t.y1);
  const over = top - 7 - more;
  const under = low + size + 6;
  const tries = [0, 12, 24, 36, 48].flatMap((d) => [at(-d, over), at(d, over), at(-d, under), at(d, under)]);
  const r = tries.find(free) ?? tries[0];
  taken.push(r);
  const mid = (r.x0 + r.x1) / 2;
  const line = r.y0 + size;
  write(g, text, mid, line, size, CREAM, { wide: true });
  return [mid, line];
}

/** The higher, the paler. The steps grow smaller, so that the highest mountains do not end in white. */
function climb(g: G, heights: Land['heights']): void {
  const pale = (y: number): number => 0.42 * (1 - Math.exp(-y / 24));
  let was = 0;
  for (const l of heights) {
    const now = pale(l.y);
    fill(g, l.path, `rgba(206,214,200,${1 - (1 - now) / (1 - was)})`);
    was = now;
  }
}

function fill(g: G, p: Path2D, color: string): void {
  g.fillStyle = color;
  g.fill(p, 'evenodd');
}

function stroke(g: G, p: Path2D, color: string, width: number): void {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke(p);
}

/** Pieces that overlap are one piece: they are not cut out of each other. */
function whole(g: G, p: Path2D, color: string): void {
  g.fillStyle = color;
  g.fill(p);
}

function solid(g: G, l: Layer, floor: string, k: number): void {
  const px = 1 / k;
  const near = k > NEAR;
  whole(g, l.floor, floor);
  whole(g, l.stairs, '#3d4d54');
  if (near) {
    stroke(g, l.steps, cream(0.3), px * 0.7);
    stroke(g, l.stairs, cream(0.4), px * 0.7);
  }
  whole(g, l.things, near ? '#5d675f' : 'rgba(170,176,160,.4)');
  if (near) stroke(g, l.things, 'rgba(9,14,16,.7)', px * 0.7);
  whole(g, l.blocks, '#99a096');
  if (near) stroke(g, l.blocks, 'rgba(9,14,16,.75)', px * 0.7);
  whole(g, l.mass, '#66716f');
  whole(g, l.walls, CREAM);
  stroke(g, l.walls, CREAM, px * (near ? 0.5 : 0.9));
}

function tree(g: G, x: number, z: number, r: number, pine: boolean): void {
  const disc = (color: string, dx: number, dz: number, s: number): void => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x + dx * r, z + dz * r, r * s, 0, Math.PI * 2);
    g.fill();
  };
  disc('rgba(6,12,12,.5)', 0.2, 0.24, 1);
  disc(pine ? '#2b5749' : '#446d4c', 0, 0, 1);
  disc(pine ? '#386a58' : '#57855c', -0.24, -0.28, 0.56);
}

/** The name of a room, on two lines where it is narrow. */
function room(g: G, text: string, x: number, y: number, wide: number): void {
  const size = 11.5;
  g.font = `700 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  const words = text.split(' ');
  const lines = g.measureText(text).width < wide || words.length < 2 ? [text] : words;
  if (lines.some((l) => g.measureText(l).width > wide)) return;
  lines.forEach((l, i) => write(g, l, x, y + 4 + (i - (lines.length - 1) / 2) * 12, size, cream(0.86), { weight: 700 }));
}
