// Dev tool, not part of the build: joins one Quaternius character into a single skinned mesh with dead colours baked in. node prep-people.mjs in.glb out.glb skinIndex   (run from a folder that has @gltf-transform/core, extensions and functions)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, quantize } from '@gltf-transform/functions';
const [,, src, dst, which] = process.argv;
const SKIN = [[0.3, 0.37, 0.4], [0.37, 0.38, 0.34], [0.27, 0.33, 0.39], [0.34, 0.39, 0.37]][Number(which)];
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const root = doc.getRoot();
const colour = (mesh, mat, f) => {
  const n = `${mesh}/${mat}`;
  if (/Skin/.test(mat)) return SKIN;
  if (/Eye$|Eye\//.test(n) && !/Eyebrow/.test(n)) return [0.012, 0.012, 0.016];
  if (/Eyebrow|Hair|Moustache|Earring/.test(n)) return f.map((v) => v * 0.45);
  const l = (f[0] + f[1] + f[2]) / 3;
  const d = f.map((v) => (l + (v - l) * 0.45) * 0.85);
  return d.map((v, i) => v * [0.95, 1, 1.08][i]);
};
const prims = [];
for (const node of root.listNodes()) {
  const mesh = node.getMesh();
  if (mesh) for (const p of mesh.listPrimitives()) prims.push({ p, mesh: mesh.getName(), mat: p.getMaterial().getName(), f: p.getMaterial().getBaseColorFactor() });
}
const total = prims.reduce((s, q) => s + q.p.getAttribute('POSITION').getCount(), 0);
const idxTotal = prims.reduce((s, q) => s + q.p.getIndices().getCount(), 0);
const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), jnt = new Uint8Array(total * 4), wgt = new Float32Array(total * 4), col = new Uint8Array(total * 4), idx = new Uint16Array(idxTotal);
let v0 = 0, i0 = 0;
for (const q of prims) {
  const a = (n) => q.p.getAttribute(n);
  const n = a('POSITION').getCount();
  const c = colour(q.mesh, q.mat, q.f);
  for (let i = 0; i < n; i++) {
    { const e = a('POSITION').getElement(i, []); pos.set(e, (v0 + i) * 3); }
    { const e = a('NORMAL').getElement(i, []); nor.set(e, (v0 + i) * 3); }
    { const e = a('JOINTS_0').getElement(i, []); jnt.set(e, (v0 + i) * 4); }
    { const e = a('WEIGHTS_0').getElement(i, []); wgt.set(e, (v0 + i) * 4); }
    col.set([c[0] * 255, c[1] * 255, c[2] * 255, 255].map(Math.round), (v0 + i) * 4);
  }
  const ix = q.p.getIndices();
  for (let i = 0; i < ix.getCount(); i++) idx[i0 + i] = ix.getScalar(i) + v0;
  v0 += n; i0 += ix.getCount();
}
const skinNode = root.listNodes().find((n) => n.getMesh() && n.getSkin() === root.listSkins()[0]);
const mesh = skinNode.getMesh();
for (const p of mesh.listPrimitives()) mesh.removePrimitive(p);
const mk = (type, arr, norm = false) => doc.createAccessor().setType(type).setArray(arr).setNormalized(norm);
const prim = doc.createPrimitive()
  .setAttribute('POSITION', mk('VEC3', pos))
  .setAttribute('JOINTS_0', mk('VEC4', jnt)).setAttribute('WEIGHTS_0', mk('VEC4', wgt))
  .setAttribute('COLOR_0', mk('VEC4', col, true)).setIndices(mk('SCALAR', idx))
  .setMaterial(doc.createMaterial('dead').setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(1).setMetallicFactor(0));
mesh.addPrimitive(prim);
for (const node of root.listNodes()) if (node.getMesh() && node !== skinNode) { node.getMesh().dispose(); node.dispose(); }
for (const a of root.listAnimations()) { for (const c of a.listChannels()) c.dispose(); for (const x of a.listSamplers()) x.dispose(); a.dispose(); }
await doc.transform(prune(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeWeight: 8 }));
await io.write(dst, doc);
