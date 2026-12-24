// Collects where every robot part turns into one small file:
//   node tools/art/robots.mjs <folder with <name>.raw.glb and <name>.json> <out.json>
import { readFileSync, writeFileSync } from 'node:fs';

const [, , from, to] = process.argv;
const out = {};
for (const name of ['skitter', 'shrike', 'cinder', 'wrecker', 'mauler', 'bulwark']) {
  const b = readFileSync(`${from}/${name}.raw.glb`);
  const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
  const parent = {};
  g.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => (parent[c] = i)));
  const parts = g.nodes.map((n, i) => [n.name, parent[i] === undefined ? null : g.nodes[parent[i]].name, ...(n.translation ?? [0, 0, 0]).map((v) => +v.toFixed(4))]);
  out[name] = { parts, ...JSON.parse(readFileSync(`${from}/${name}.json`)) };
}
Object.assign(out.skitter, { hips: [[0.106, -0.02, 0.106], [-0.106, -0.02, 0.106], [0.106, -0.02, -0.106], [-0.106, -0.02, -0.106]], up: 0.15, lo: 0.235, foot: 0 });
writeFileSync(to, JSON.stringify(out));
console.log(JSON.stringify(out).length, 'bytes');
