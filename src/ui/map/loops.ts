/** A field of numbers on a grid, row by row, `step` metres apart: how many there are each way, and where the first one lies. */
export interface Field {
  v: Float32Array;
  across: number;
  down: number;
  step: number;
  x0: number;
  z0: number;
}

/** Evens out a field: each number becomes the mean of its neighbours up to `r` away, twice over. */
export function soften(f: Field, r: number): Field {
  let from = f.v;
  for (let pass = 0; pass < 4; pass++) {
    const to = new Float32Array(from.length);
    // By turns along the rows and down the columns: how many lines there are, how long they are, from one number to the next, from one line to the next.
    const [lines, n, along, beside] = pass % 2 ? [f.across, f.down, f.across, 1] : [f.down, f.across, 1, f.across];
    for (let line = 0; line < lines; line++) {
      const at = (i: number): number => from[line * beside + Math.max(0, Math.min(n - 1, i)) * along];
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < n; i++) {
        to[line * beside + i * along] = sum / (2 * r + 1);
        sum += at(i + r + 1) - at(i - r);
      }
    }
    from = to;
  }
  return { ...f, v: from };
}

/**
 * Draws round everything in the field that is more than `level`: closed loops, in metres, to fill or to follow with a
 * line. Between two numbers the line runs where it would be if they grew evenly.
 */
export function loops(f: Field, level: number): Path2D {
  const { v, across, down, step, x0, z0 } = f;
  // One more row all round that is less than anything, so that every loop closes.
  const w = across + 2;
  const get = (i: number, j: number): number => (i < 1 || j < 1 || i > across || j > down ? -Infinity : v[(j - 1) * across + i - 1]);
  // Where the line crosses the side to the right of a point (even) and the side below it (odd).
  const spot = (id: number): [number, number] => {
    const at = id >> 1;
    const i = at % w;
    const j = (at - i) / w;
    const a = get(i, j);
    const b = id & 1 ? get(i, j + 1) : get(i + 1, j);
    const t = a === -Infinity ? 1 : b === -Infinity ? 0 : (level - a) / (b - a);
    return [(i - 1 + (id & 1 ? 0 : t)) * step + x0, (j - 1 + (id & 1 ? t : 0)) * step + z0];
  };
  // From each crossing to the next one, with what is more than the level on the left.
  const next = new Map<number, number>();
  for (let j = 0; j <= down; j++) {
    for (let i = 0; i <= across; i++) {
      const o = j * w + i;
      const a = get(i, j) > level;
      const b = get(i + 1, j) > level;
      const c = get(i + 1, j + 1) > level;
      const d = get(i, j + 1) > level;
      if (a === b && b === c && c === d) continue;
      const top = o * 2;
      const right = (o + 1) * 2 + 1;
      const low = (o + w) * 2;
      const left = o * 2 + 1;
      // Two corners that face each other: the middle decides whether they belong together.
      const cross = a === c && b === d;
      const joined = cross && (get(i, j) + get(i + 1, j) + get(i + 1, j + 1) + get(i, j + 1)) / 4 > level === a;
      if (cross) {
        const ends = a ? (joined ? [[top, right], [low, left]] : [[top, left], [low, right]]) : joined ? [[right, top], [left, low]] : [[left, top], [right, low]];
        for (const [x, y] of ends) next.set(x, y);
        continue;
      }
      const sides: [number, boolean, boolean][] = [[top, a, b], [right, b, c], [low, c, d], [left, d, a]];
      const out = sides.find(([, x, y]) => x && !y)!;
      const back = sides.find(([, x, y]) => !x && y)!;
      next.set(out[0], back[0]);
    }
  }
  const path = new Path2D();
  while (next.size) {
    const first = next.keys().next().value as number;
    const line: [number, number][] = [];
    for (let id: number | undefined = first; id !== undefined && next.has(id); ) {
      const to: number = next.get(id)!;
      next.delete(id);
      line.push(spot(id));
      id = to;
    }
    if (line.length < 3) continue;
    // Round the corners off: the crossings only pull at the line.
    const mid = (p: [number, number], q: [number, number]): [number, number] => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    path.moveTo(...mid(line[line.length - 1], line[0]));
    line.forEach((p, i) => path.quadraticCurveTo(...p, ...mid(p, line[(i + 1) % line.length])));
    path.closePath();
  }
  return path;
}
