// Shrinks the models for download.
//   node tools/art/pack.mjs <folder with node_modules of @gltf-transform/cli> <in.glb> <out.glb> [in out …]
// An output name ending in _lo.glb gets about a quarter of the triangles and no pictures or movements.
// All pieces of one file share the same rounding, so the game can join them without conversions.
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { statSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const [, , lib, ...files] = process.argv;
const need = createRequire(resolve(lib, 'x.js'));
const { NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = need('@gltf-transform/extensions');
const { meshopt, dedup, simplify, weld, prune } = need('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = need('meshoptimizer');

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
for (let i = 0; i < files.length; i += 2) {
  const doc = await io.read(files[i]);
  const skinned = doc.getRoot().listSkins().length > 0;
  if (files[i + 1].endsWith('_lo.glb')) {
    doc.getRoot().listAnimations().forEach((a) => a.dispose());
    doc.getRoot().listTextures().forEach((t) => t.dispose());
    await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.26, error: 0.004 }), prune({ keepAttributes: true }));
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
