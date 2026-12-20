// Dev tool, not part of the build: shrinks a downloaded .glb (npm i @gltf-transform/cli sharp somewhere else, run it from there). node prep-glb.mjs in.glb out.glb ClipA,ClipB
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, quantize, resample, textureCompress, dedup, weld } from '@gltf-transform/functions';
import sharp from 'sharp';
const [,, src, dst, keep, size] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const root = doc.getRoot();
for (const n of root.listNodes()) if (n.getMesh()?.getName() === 'Eyelid') { n.getMesh().dispose(); n.dispose(); }
// The texture is a flat palette, so it is baked into vertex colours and dropped: no image has to be decoded in the page.
for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
  const tex = prim.getMaterial()?.getBaseColorTexture();
  if (!tex) continue;
  const { data, info } = await sharp(Buffer.from(tex.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const uv = prim.getAttribute('TEXCOORD_0'); const n = uv.getCount();
  const col = new Uint8Array(n * 4); const t = [0, 0];
  for (let i = 0; i < n; i++) {
    uv.getElement(i, t);
    const x = Math.min(info.width - 1, Math.max(0, Math.floor((((t[0] % 1) + 1) % 1) * info.width))); const y = Math.min(info.height - 1, Math.max(0, Math.floor((((t[1] % 1) + 1) % 1) * info.height)));
    for (let c = 0; c < 4; c++) col[i * 4 + c] = data[(y * info.width + x) * 4 + c];
  }
  prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(col).setNormalized(true));
  prim.setAttribute('TEXCOORD_0', null);
  prim.getMaterial().setBaseColorTexture(null);
}
const names = keep.split(',');
for (const a of root.listAnimations()) if (!names.includes(a.getName())) a.dispose();
const DROP = /^(Tongue|Pinky|Middle|Index|Thumb|Eyelid|PoleTarget|Foot\.[LR]_end)/;
for (const a of root.listAnimations()) for (const c of a.listChannels()) if (DROP.test(c.getTargetNode()?.getName() ?? '')) { const s = c.getSampler(); c.dispose(); if (s && !a.listChannels().some((x) => x.getSampler() === s)) s.dispose(); }
const STEP = +(process.env.STEP ?? 2);
for (const a of root.listAnimations()) for (const s of a.listSamplers()) {
  const t = s.getInput().getArray(); const n = t.length; if (n < 5) continue;
  const keep = []; for (let i = 0; i < n; i++) if (i % STEP === 0 || i === n - 1) keep.push(i);
  const iv = s.getOutput(); const w = iv.getElementSize(); const o = iv.getArray();
  const ni = s.getInput().clone().setArray(new Float32Array(keep.map((i) => t[i])));
  const out = new Float32Array(keep.length * w); keep.forEach((i, k) => { for (let c = 0; c < w; c++) out[k * w + c] = o[i * w + c]; });
  s.setInput(ni); s.setOutput(iv.clone().setArray(out));
}
for (const a of root.listAnimations()) console.log('anim', a.getName());
await doc.transform(prune(), dedup(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeWeight: 8 }));
await io.write(dst, doc);
