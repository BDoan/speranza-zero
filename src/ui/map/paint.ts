import { CREAM, DIM, letters, ORANGE, write } from '../raid/ink';
import { House, Land, Layer, Storey } from './land';

/** Which part of a place is shown: its middle, and how many pixels a metre has. */
export interface View {
  x: number;
  z: number;
  k: number;
}

/** A sign that lies on the map, and how many pixels it goes up and down from its place. */
export interface Sign {
  at: { x: number; z: number };
  over: number;
  under: number;
}

export type G = CanvasRenderingContext2D;

export const cream = (a: number): string => `rgba(242,239,230,${a})`;
const GROUND = '#132024';

/** From here on (pixels for a metre) furniture and steps are worth drawing. */
const NEAR = 4.6;
/** And here the names of rooms have room. */
const CLOSE = 5.4;

/**
 * Everything that stands still: the ground, what grows and stands on it, and one floor of every house. Names make room
 * for the `signs`, and stay in the part that is `free` of buttons. `near`: the house that the buttons for the floors belong to.
 */
export function paint(g: G, land: Land, v: View, w: number, h: number, dpr: number, floorOf: (h: House) => Storey, signs: Sign[], free: Room, near: House | null): void {
  const { area, reach, open } = land;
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
  if (around) g.drawImage(around.canvas, around.x0, around.z0, around.wide, around.deep);
  for (const l of land.slopes) stroke(g, l.path, cream(l.y % 25 ? 0.13 : 0.3), px * 0.8);
  g.fillStyle = GROUND;
  g.fillRect(area.x0, area.z0, area.wide, area.deep);
  fill(g, land.meadows, 'rgba(74,128,98,.24)');
  climb(g, land.heights);
  fill(g, land.tracks, 'rgba(214,190,150,.2)');
  fill(g, land.roads, '#40505a');
  g.drawImage(here.canvas, here.x0, here.z0, here.wide, here.deep);
  for (const l of land.heights) stroke(g, l.path, cream(l.y % 5 ? 0.12 : 0.28), px * 0.8);
  fill(g, land.water, '#1f6470');
  stroke(g, land.water, 'rgba(140,220,225,.5)', px);
  if (k > NEAR) fill(g, land.bushes, 'rgba(92,142,98,.4)');
  solid(g, open, '#2c3a41', k);
  for (const q of land.houses) {
    const s = floorOf(q);
    // Where a floor has a hole one looks down into the dark.
    if (!s.open) fill(g, q.storeys[0].floor, '#0a1013');
    solid(g, s, '#2c3a41', k);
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
  out.rect(area.x0 - 600, area.z0 - 600, area.wide + 1200, area.deep + 1200);
  out.rect(reach.x0, reach.z0, reach.x1 - reach.x0, reach.z1 - reach.z0);
  fill(g, out, 'rgba(8,13,16,.56)');

  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const X = (x: number): number => (x - v.x) * k + w / 2;
  const Z = (z: number): number => (z - v.z) * k + h / 2;
  const taken = signs.map(({ at, over, under }): Room => ({ x0: X(at.x) - 24, x1: X(at.x) + 24, y0: Z(at.z) - over, y1: Z(at.z) + under }));
  const close = k > NEAR;
  const seen = (b: Room): boolean => b.x1 > 0 && b.x0 < w && b.y1 > 0 && b.y0 < h;
  for (const q of land.houses) {
    const s = floorOf(q);
    const box = { x0: X(q.x0), y0: Z(q.z0), x1: X(q.x1), y1: Z(q.z1) };
    if (!seen(box)) continue;
    if (k > CLOSE) for (const r of s.rooms) room(g, r.text, X(r.x), Z(r.z), r.wide * k - 8);
    const wide = measure(g, q.name, letters(close ? 12 : 10, true));
    if (!close) {
      const at = label(wide, 10, box, free, taken);
      if (at) write(g, q.name, ...at, 10, q === near ? ORANGE : CREAM, { wide: true });
      continue;
    }
    // Close to it the name stays at the top: one has to know which floor this is.
    const half = Math.max(wide, measure(g, s.name, letters(13.5, false, 700))) / 2 + 7;
    const [x, y] = label(half * 2, 32, box, free, taken) ?? [(Math.max(box.x0, free.x0) + Math.min(box.x1, free.x1)) / 2, free.y0 + 32];
    g.fillStyle = 'rgba(8,14,17,.78)';
    g.beginPath();
    g.roundRect(x - half, y - 32, half * 2, 34, 5);
    g.fill();
    write(g, q.name, x, y - 18, 12, CREAM, { wide: true });
    write(g, s.name, x, y - 4, 13.5, ORANGE, { weight: 700 });
  }
  // From far away there is no room for all of them. The big buildings come first, and the rest appears when one comes closer.
  for (const n of [...land.names].sort((a, b) => Number(!!b.roof) - Number(!!a.roof))) {
    const box = { x0: X(n.x), y0: Z(n.z0), x1: X(n.x), y1: Z(n.z1) };
    if (!seen(box)) continue;
    const wide = measure(g, n.text, letters(10, true));
    const at = n.roof ? on(wide, 10, box, free, taken) : label(wide, 10, box, free, taken, false);
    if (at) write(g, n.text, ...at, 10, CREAM, { wide: true });
  }
}

function measure(g: G, text: string, font: string): number {
  g.font = font;
  return g.measureText(text).width;
}

/** A part of the picture, in its pixels. */
interface Room {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const apart = (a: Room, b: Room): boolean => a.x1 < b.x0 || a.x0 > b.x1 || a.y1 < b.y0 || a.y0 > b.y1;

/** Where the name of a thing has room: over it, below it, further to the side, further away. Gives the middle of its lower edge. `must`: it is written even if it lies on another one. */
function label(wide: number, high: number, thing: Room, free: Room, taken: Room[], must = true): [number, number] | null {
  const half = wide / 2 + 3;
  const x = Math.max(free.x0 + half, Math.min(free.x1 - half, (thing.x0 + thing.x1) / 2));
  const at = (dx: number, y: number): Room => ({ x0: x + dx - half, x1: x + dx + half, y0: y - high + 1, y1: y + 2 });
  const over = thing.y0 - 7;
  const under = thing.y1 + high + 6;
  const near = [0, -14, 14, -28, 28];
  const far = [-44, 44];
  const rows: [number[], number][] = [[near, over], [near, under], [far, over], [far, under], [near, over - 16], [near, under + 16]];
  const tries = rows
    .flatMap(([ds, y]) => ds.map((d) => at(d, y)))
    .filter((r) => r.x0 >= free.x0 && r.x1 <= free.x1 && r.y0 >= free.y0 && r.y1 <= free.y1);
  const r = tries.find((q) => taken.every((t) => apart(q, t))) ?? (must ? tries[0] : null);
  if (!r) return null;
  taken.push(r);
  return [(r.x0 + r.x1) / 2, r.y1 - 2];
}

/** Big buildings that nobody gets into have their name on the roof. */
function on(wide: number, high: number, { x0, y0 }: Room, free: Room, taken: Room[]): [number, number] | null {
  const r = { x0: x0 - wide / 2 - 3, x1: x0 + wide / 2 + 3, y0: y0 - high / 2 - 1, y1: y0 + high / 2 + 2 };
  if (r.x0 < free.x0 || r.x1 > free.x1 || r.y0 < free.y0 || r.y1 > free.y1 || !taken.every((t) => apart(r, t))) return null;
  taken.push(r);
  return [x0, r.y1 - 2];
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
  whole(g, l.below, '#465155');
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
  g.font = letters(size, false, 700);
  const words = text.split(' ');
  const lines = g.measureText(text).width < wide || words.length < 2 ? [text] : words;
  if (lines.some((l) => g.measureText(l).width > wide)) return;
  lines.forEach((l, i) => write(g, l, x, y + 4 + (i - (lines.length - 1) / 2) * 12, size, cream(0.86), { weight: 700 }));
}
