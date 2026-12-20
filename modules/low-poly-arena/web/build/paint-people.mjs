// Dev tool, not part of the build: gives the joined bodies their night clothes and stains by rewriting the baked colours in place. node build/paint-people.mjs in.glb out.glb a|b|c   (in: what prep-people.mjs wrote)
import { readFileSync, writeFileSync } from 'node:fs';

const [,, src, dst, which] = process.argv;
// From the dulled colour prep-people.mjs baked to what it is on the square: skin gone sallow, cloth still with some of its dye.
const PAINT = {
  a: { '94a2a8': '9d9a72', '4a4a42': '6a3524', '3d3b35': '40241b', a2a6ac: '8d8562', '4c4842': '3f4630', '8c7d6d': '83693f', '605c52': '4f4330' },
  b: { a2a49c: '8f9a74', 767776: '4f6258', '57524a': '2d3b52', '81765c': 'b07f28', '7f6057': 'a44d1a', 353838: '2a2622', '44423b': '2b3038' },
  c: { '8d9aa6': 'a8997a', 222727: '3a332f', '92969c': 'b3a988', '40444a': '7a1a18' },
}[which];
// The Adventurer wears shorts, which reads as a hiker and not as somebody who froze to death.
const LEGS = { a: ['94a2a8', '40422f'] }[which] ?? [];
const BLOOD = ['4e0f0b', '3a0b09', '651510'];
const WET = { Head: 0.2, Neck: 0.4, Chest: 0.34, Abdomen: 0.26, Torso: 0.3, LowerArm: 0.34, Wrist: 0.6 };
const FINGERS = 0.6;

const glb = readFileSync(src);
const len = glb.readUInt32LE(12);
const json = JSON.parse(glb.subarray(20, 20 + len));
const bin = glb.subarray(28 + len);
const READ = { 5121: [1, 'readUInt8'], 5122: [2, 'readInt16LE'], 5123: [2, 'readUInt16LE'] };
const reader = (id) => {
  const a = json.accessors[id];
  const view = json.bufferViews[a.bufferView];
  const [size, read] = READ[a.componentType];
  const step = view.byteStride ?? size * { VEC3: 3, VEC4: 4 }[a.type];
  const base = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
  return { count: a.count, at: (i, k) => base + i * step + k * size, get: (i, k) => bin[read](base + i * step + k * size) };
};
const toSrgb = (v) => Math.round((v / 255) ** (1 / 2.2) * 255).toString(16).padStart(2, '0');
const toLinear = (hex) => [0, 2, 4].map((k) => Math.round((parseInt(hex.slice(k, k + 2), 16) / 255) ** 2.2 * 255));
const noise = (...c) => { let h = 2166136261; for (const v of c) h = Math.imul(h ^ (v + 4096), 16777619) >>> 0; h ^= h >>> 15; return (Math.imul(h, 2246822507) >>> 0) / 4294967296; };

const at = json.meshes[0].primitives[0].attributes;
const [pos, col, joint, weight] = ['POSITION', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0'].map((n) => reader(at[n]));
const CELL = 1800;
const wetness = (name) => (/^(Pinky|Thumb|Index|Middle|Ring)/.test(name) ? FINGERS : WET[name.split('.')[0]] ?? 0.06);
for (let i = 0; i < col.count; i++) {
  const key = [0, 1, 2].map((k) => toSrgb(col.get(i, k))).join('');
  let main = 0;
  for (let k = 1; k < 4; k++) if (weight.get(i, k) > weight.get(i, main)) main = k;
  const bone = json.nodes[json.skins[0].joints[joint.get(i, main)]].name;
  const cell = [0, 1, 2].map((k) => Math.round(pos.get(i, k) / CELL));
  const roll = noise(...cell);
  const cloth = key === LEGS[0] && /Leg/.test(bone) ? LEGS[1] : PAINT[key];
  const hex = cloth && roll < wetness(bone) ? BLOOD[Math.floor(noise(...cell, 7) * BLOOD.length)] : cloth;
  if (hex) toLinear(hex).forEach((v, k) => { bin[col.at(i, k)] = v; });
}
writeFileSync(dst, glb);
