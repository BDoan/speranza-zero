// Shrinks the models for download.
//   node tools/art/pack.mjs <folder with node_modules of @gltf-transform/cli> [--error 0.004] [--most 1[,mesh=0.002…]] [--least 0] <in.glb> <out.glb> [in out …]
// An output name ending in _lo.glb gets about a quarter of the triangles and no pictures or movements.
// Things made of many small parts lose triangles only with a larger --error (share of a thing's size it may be off,
// but never more than --most metres, for single meshes less), and with --least: loose parts smaller than this many metres
// are left out of the _lo file.
// All pieces of one file share the same rounding, so the game can join them without conversions.
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { statSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const [, , lib, ...files] = process.argv;
const option = (name, normal) => (files[0] === name ? files.splice(0, 2)[1] : normal);
const error = +option('--error', 0.004);
const [most, ...finer] = option('--most', '1').split(',');
const own = new Map(finer.map((f) => f.split('=')));
const least = +option('--least', 0);

/** Leaves out loose parts that nobody can see from afar: rivets, buttons, bristles. */
function withoutSmall(doc) {
  const seen = new Set();
  for (const mesh of doc.getRoot().listMeshes())
    for (const prim of mesh.listPrimitives()) {
      if (seen.has(prim)) continue;
      seen.add(prim);
      const pos = prim.getAttribute('POSITION').getArray();
      const idx = prim.getIndices().getArray();
      // Corners at the same place belong together, whatever their normals say.
      const places = new Map();
      const at = Int32Array.from({ length: pos.length / 3 }, (_, i) => {
        const key = `${Math.round(pos[3 * i] * 5e3)},${Math.round(pos[3 * i + 1] * 5e3)},${Math.round(pos[3 * i + 2] * 5e3)}`;
        if (!places.has(key)) places.set(key, places.size);
        return places.get(key);
      });
      const up = Int32Array.from({ length: places.size }, (_, i) => i);
      const top = (i) => {
        while (up[i] !== i) i = up[i] = up[up[i]];
        return i;
      };
      for (let i = 0; i < idx.length; i += 3) {
        const a = top(at[idx[i]]);
        up[top(at[idx[i + 1]])] = a;
        up[top(at[idx[i + 2]])] = a;
      }
      const box = new Map();
      for (let i = 0; i < at.length; i++) {
        const t = top(at[i]);
        const b = box.get(t) ?? box.set(t, [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]).get(t);
        for (let k = 0; k < 3; k++) {
          b[k] = Math.min(b[k], pos[3 * i + k]);
          b[k + 3] = Math.max(b[k + 3], pos[3 * i + k]);
        }
      }
      const big = (i) => {
        const b = box.get(top(at[i]));
        return Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) >= least;
      };
      const keep = [];
      for (let i = 0; i < idx.length; i += 3) if (big(idx[i])) keep.push(idx[i], idx[i + 1], idx[i + 2]);
      if (keep.length) prim.getIndices().setArray(new idx.constructor(keep));
    }
}
const need = createRequire(resolve(lib, 'x.js'));
const { NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = need('@gltf-transform/extensions');
const { meshopt, dedup, simplifyPrimitive, weld, prune } = need('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = need('meshoptimizer');

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
for (let i = 0; i < files.length; i += 2) {
  const doc = await io.read(files[i]);
  const skinned = doc.getRoot().listSkins().length > 0;
  if (files[i + 1].endsWith('_lo.glb')) {
    doc.getRoot().listAnimations().forEach((a) => a.dispose());
    doc.getRoot().listTextures().forEach((t) => t.dispose());
    if (least) withoutSmall(doc);
    await doc.transform(weld());
    const done = new Set();
    for (const mesh of doc.getRoot().listMeshes())
      for (const prim of mesh.listPrimitives()) {
        if (done.has(prim)) continue;
        done.add(prim);
        const pos = prim.getAttribute('POSITION');
        const [lo, hi] = [pos.getMin([]), pos.getMax([])];
        const size = Math.max(...hi.map((h, k) => h - lo[k]));
        simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: 0.26, error: Math.min(error, (own.get(mesh.getName()) ?? most) / size) });
      }
    await doc.transform(prune({ keepAttributes: true }));
    let n = 0;
    doc.getRoot().listMeshes().forEach((m) => m.listPrimitives().forEach((p) => (n += p.getIndices().getCount() / 3)));
    console.log(files[i + 1], n, 'triangles');
  }
  if (!doc.getRoot().listMeshes().length) {
    // Bones and movements only.
    await doc.transform(dedup());
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  } else await doc.transform(dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'scene', quantizePosition: skinned ? 14 : 16, quantizeNormal: 10, quantizeTexcoord: 14 }));
  mkdirSync(dirname(files[i + 1]), { recursive: true });
  await io.write(files[i + 1], doc);
  console.log(files[i + 1], Math.round(statSync(files[i]).size / 1024), '->', Math.round(statSync(files[i + 1]).size / 1024), 'KB');
}
