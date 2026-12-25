import * as THREE from 'three';

/** Stiff pieces of gear that are screwed onto a soft one, and that one. */
export const SITS_ON: Record<string, string> = { sign: 'plates' };

/** Cells of a centimetre and a half: a metre across, a metre high from the belt up. */
const CELL = 0.015;
const N = 68;
const LOW = 0.85;
const front = new Float32Array(N * N);
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();

/** Calls `see` for places all over a piece, close enough together to leave out no cell. */
function over(g: THREE.BufferGeometry, see: (cell: number, z: number) => void): void {
  const at = g.getAttribute('position');
  const index = g.index!;
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(at, index.getX(i));
    b.fromBufferAttribute(at, index.getX(i + 1)).sub(a);
    c.fromBufferAttribute(at, index.getX(i + 2)).sub(a);
    const n = Math.max(1, Math.ceil(Math.sqrt(Math.max(b.lengthSq(), c.lengthSq(), b.distanceToSquared(c))) / CELL));
    for (let j = 0; j <= n; j++)
      for (let k = 0; k <= n - j; k++) {
        const x = Math.round((a.x + (b.x * j + c.x * k) / n) / CELL) + N / 2;
        const y = Math.round((a.y + (b.y * j + c.y * k) / n - LOW) / CELL);
        if (x >= 0 && x < N && y >= 0 && y < N) see(y * N + x, a.z + (b.z * j + c.z * k) / n);
      }
  }
}

/** Moves a stiff piece on somebody's chest forward or back until it just lies on what it is screwed to, whatever is worn beneath. */
export function settle(piece: THREE.BufferGeometry, on: THREE.BufferGeometry, gap = 0.007): void {
  front.fill(0);
  over(on, (cell, z) => void (front[cell] = Math.max(front[cell], z)));
  let by = -Infinity;
  over(piece, (cell, z) => void (front[cell] && (by = Math.max(by, front[cell] + gap - z))));
  if (by > -1) piece.translate(0, 0, Math.max(-0.05, Math.min(0.15, by)));
}
