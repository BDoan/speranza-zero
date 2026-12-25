/** What the canvases of the raid screen share: colours, letters, and lines that can be read on snow. */
export const CREAM = '#f2efe6';
export const INK = 'rgba(6,11,14,.6)';
export const ORANGE = '#ff6a2b';
export const TEAL = '#6fd6cd';
export const AMBER = '#ffc13b';
export const RED = '#ff4b3e';
export const GREEN = '#a6dc74';
export const DIM = '#9aa4a3';

const HEAD = '"Barlow Condensed", "Arial Narrow", sans-serif';
const WIDE = '"Archivo Wide", "Arial Black", sans-serif';

type G = CanvasRenderingContext2D;

/** The narrow letters, or the wide ones of headings. */
export const letters = (size: number, wide = false, weight = 600): string => (wide ? `800 ${size}px ${WIDE}` : `${weight} ${size}px ${HEAD}`);

/** Letters with a dark edge. */
export function write(g: G, s: string, x: number, y: number, size: number, color: string, { align = 'center' as CanvasTextAlign, weight = 600, wide = false, edge = 3 } = {}): void {
  g.font = letters(size, wide, weight);
  g.textAlign = align;
  g.lineWidth = edge;
  g.strokeStyle = INK;
  g.lineJoin = 'round';
  g.strokeText(s, x, y);
  g.fillStyle = color;
  g.fillText(s, x, y);
}

/** The same line twice: a dark one below makes the light one readable on snow. */
export function line(g: G, path: () => void, color: string, width: number): void {
  g.lineWidth = width + 2;
  g.strokeStyle = INK;
  path();
  g.lineWidth = width;
  g.strokeStyle = color;
  path();
}

/** A small arrow head that points up (1) or down (-1): the thing is on another floor. */
export function floorArrow(g: G, x: number, y: number, dir: number, color: string, s = 4): void {
  g.beginPath();
  g.moveTo(x, y - s * dir);
  g.lineTo(x + s, y + s * 0.8 * dir);
  g.lineTo(x - s, y + s * 0.8 * dir);
  g.closePath();
  g.lineWidth = 2.5;
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.stroke();
  g.fillStyle = color;
  g.fill();
}

/** Less than a storey is the same floor. */
export const STOREY = 2;
