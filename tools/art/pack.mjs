// Shrinks the models for download.
//   node tools/art/pack.mjs <folder with node_modules of @gltf-transform/cli> <in.glb> <out.glb> [in out …]
// An output name ending in _lo.glb gets about a quarter of the triangles and no pictures or movements.
// All pieces of one file share the same rounding, so the game can join them without conversions.
// Buildings (shell.glb, level.glb) and their furniture (kit.glb) are rounded more. The pieces of a kit come as one mesh;
// its `extras.pieces` say where each begins: [name, first corner, corners, first index, indices].
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { statSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const [, , lib, ...files] = process.argv;
const need = createRequire(resolve(lib, 'x.js'));
const { Logger, NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = need('@gltf-transform/extensions');
const { meshopt, dedup, quantize, reorder, simplify, weld, prune } = need('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = need('meshoptimizer');

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
for (let i = 0; i < files.length; i += 2) {
  const doc = await io.read(files[i]);
  doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  const skinned = doc.getRoot().listSkins().length > 0;
  if (files[i + 1].endsWith('_lo.glb')) {
    doc.getRoot().listAnimations().forEach((a) => a.dispose());
    doc.getRoot().listTextures().forEach((t) => t.dispose());
    await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.26, error: 0.004 }), prune({ keepAttributes: true }));
    let n = 0;
    doc.getRoot().listMeshes().forEach((m) => m.listPrimitives().forEach((p) => (n += p.getIndices().getCount() / 3)));
    console.log(files[i + 1], n, 'triangles');
  }
  const house = /(shell|level|kit)\.glb$/.exec(files[i + 1])?.[1];
  const moves = !doc.getRoot().listMeshes().length;
  if (house) {
    await doc.transform(
      reorder({ encoder: MeshoptEncoder, target: 'size' }),
      quantize({ quantizationVolume: 'scene', quantizePosition: { shell: 15, level: 16, kit: 13 }[house], quantizeNormal: 8, quantizeTexcoord: 14 })
    );
    if (house === 'kit') {
      join(doc);
      await doc.transform(prune({ keepAttributes: true }));
    }
  } else if (moves) await doc.transform(dedup());
  if (house || moves) {
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  } else await doc.transform(dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'scene', quantizePosition: skinned ? 14 : 16, quantizeNormal: 10, quantizeTexcoord: 14 }));
  mkdirSync(dirname(files[i + 1]), { recursive: true });
  await io.write(files[i + 1], doc);
  console.log(files[i + 1], Math.round(statSync(files[i]).size / 1024), '->', Math.round(statSync(files[i + 1]).size / 1024), 'KB');
}

/** Puts all pieces into one mesh and notes where each begins. */
function join(doc) {
  const root = doc.getRoot();
  const nodes = root.listNodes().filter((n) => n.getMesh());
  const prims = nodes.map((n) => n.getMesh().listPrimitives()[0]);
  const all = doc.createPrimitive().setMaterial(prims[0].getMaterial());
  const buffer = root.listBuffers()[0];
  for (const k of prims[0].listSemantics()) {
    const parts = prims.map((p) => p.getAttribute(k));
    const a = new (parts[0].getArray().constructor)(parts.reduce((n, p) => n + p.getArray().length, 0));
    let at = 0;
    for (const p of parts) {
      a.set(p.getArray(), at);
      at += p.getArray().length;
    }
    all.setAttribute(k, doc.createAccessor().setBuffer(buffer).setType(parts[0].getType()).setNormalized(parts[0].getNormalized()).setArray(a));
  }
  const index = new Uint32Array(prims.reduce((n, p) => n + p.getIndices().getCount(), 0));
  const pieces = [];
  let v = 0;
  let t = 0;
  prims.forEach((p, i) => {
    const own = p.getIndices().getArray();
    const n = p.getAttribute('POSITION').getCount();
    pieces.push([nodes[i].getName(), v, n, t, own.length]);
    for (let q = 0; q < own.length; q++) index[t + q] = own[q] + v;
    v += n;
    t += own.length;
  });
  all.setIndices(doc.createAccessor().setBuffer(buffer).setType('SCALAR').setArray(index));
  const first = nodes[0];
  first.setName('kit').getMesh().setName('kit').setExtras({ pieces }).listPrimitives().forEach((p) => p.dispose());
  first.getMesh().addPrimitive(all);
  for (const n of nodes.slice(1)) {
    n.getMesh().dispose();
    n.dispose();
  }
}
