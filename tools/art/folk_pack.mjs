// Packs what folk.py wrote for download.
//   node tools/art/folk_pack.mjs <folder with node_modules of meshoptimizer> <folder of folk.py> <out folder>
// folk.bin: 'FOLK', size of the header, header (JSON), then one packed block per table of numbers.
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const [, , lib, from, to] = process.argv;
const { MeshoptEncoder } = createRequire(resolve(lib, 'x.js'))('meshoptimizer');
await MeshoptEncoder.ready;
const meta = JSON.parse(readFileSync(join(from, 'folk.json'), 'utf8'));
const raw = readFileSync(join(from, 'folk.raw'));
const table = Object.fromEntries(Object.entries(meta.streams).map(([k, s]) => [k, new Uint8Array(raw.buffer.slice(raw.byteOffset + s.at, raw.byteOffset + s.at + s.rows * s.stride))]));

// Neighbouring points side by side pack better and draw faster.
const perPoint = ['place', 'normal', 'uv', 'joint', 'weight', 'tuck', 'slot'];
const index = new Uint32Array(table.index.buffer);
for (const p of meta.pieces) {
  const ix = index.slice(p.start * 3, (p.start + p.triangles) * 3);
  const [remap] = MeshoptEncoder.reorderMesh(ix, true, false);
  index.set(ix, p.start * 3);
  for (const n of perPoint) {
    const { stride } = meta.streams[n];
    const old = table[n].slice(p.first * stride, (p.first + p.count) * stride);
    for (let i = 0; i < p.count; i++) table[n].set(old.subarray(i * stride, (i + 1) * stride), (p.first + remap[i]) * stride);
  }
  const follow = meta.shapes[`${p.name}_follow`];
  if (follow) {
    const next = [];
    follow.forEach((g, i) => (next[remap[i]] = g));
    meta.shapes[`${p.name}_follow`] = next;
  }
}

const blocks = [];
let at = 0;
for (const [name, s] of Object.entries(meta.streams)) {
  const triangles = name === 'index';
  const bytes = triangles
    ? MeshoptEncoder.encodeGltfBuffer(new Uint8Array(index.buffer), index.length, 4, 'TRIANGLES')
    : MeshoptEncoder.encodeGltfBuffer(table[name], s.rows, s.stride, 'ATTRIBUTES');
  Object.assign(s, triangles ? { rows: index.length, stride: 4, mode: 'TRIANGLES' } : { mode: 'ATTRIBUTES' }, { at, size: bytes.length });
  blocks.push(bytes);
  console.log(`  ${name.padEnd(13)} ${String(Math.round(table[name].length / 1024)).padStart(6)} -> ${String(Math.round(bytes.length / 1024)).padStart(5)} KB`);
  at += bytes.length;
}
const head = Buffer.from(JSON.stringify(meta));
const start = Buffer.alloc(8);
start.write('FOLK', 0, 'latin1');
start.writeUInt32LE(head.length, 4);
mkdirSync(to, { recursive: true });
writeFileSync(join(to, 'folk.bin'), Buffer.concat([start, head, ...blocks]));
for (const f of ['folk.webp', 'folk_n.webp', 'folk_orm.webp', 'faces.webp']) copyFileSync(join(from, f), join(to, f));
for (const f of ['folk.bin', 'folk.webp', 'folk_n.webp', 'folk_orm.webp', 'faces.webp']) console.log(`${f} ${Math.round(statSync(join(to, f)).size / 1024)} KB`);
