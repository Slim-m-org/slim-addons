// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// Builds the committed data: the trimmed Freedoom WAD and the engine wasm, each deflated once and kept as a file.
// Usage: node tools/pack.mjs [freedoom1.wad from the freedoom-0.13.0 zip]
// With no file it packs the engine alone, which is all that a change to engine/ needs.
// The page build only reads these files, so its output does not depend on the zlib in the node that runs it.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { parseWad } from './wad.mjs';
import { trim } from './trim-wad.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
// The release this data was cut from; any other file is refused unless the person names it.
const SOURCE_WAD_SHA256 = process.env.FREEDOOM1_WAD_SHA256 ?? JSON.parse(readFileSync(`${root}data/lumps.json`, 'utf8')).source.wadSha256;
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const deflate = (b) => deflateRawSync(b, { level: 9, memLevel: 9 });

const wadPath = process.argv[2];
let summary = {};
if (wadPath) {
  const original = readFileSync(wadPath);
  const originalSha = sha256(original);
  if (SOURCE_WAD_SHA256 && originalSha !== SOURCE_WAD_SHA256) throw new Error(`freedoom1.wad has sha256 ${originalSha}`);

  const { wad, report } = trim(wadPath);
  const lumps = parseWad(wad).lumps.map((l) => ({ name: l.name, size: l.data.length, sha256: sha256(l.data) }));
  writeFileSync(`${root}data/freedoom1-e1.wad.z`, deflate(wad));
  summary = { wad: wad.length, wadZ: deflate(wad).length, lumps: lumps.length };
  writeFileSync(`${root}data/lumps.json`, JSON.stringify({
    source: { release: 'freedoom v0.13.0', zipSha256: '3f9b264f3e3ce503b4fb7f6bdcb1f419d93c7b546f4df3e874dd878db9688f59', wadFile: 'freedoom1.wad', wadSha256: originalSha },
    trimmedSha256: sha256(wad), trimmedBytes: wad.length, kept: report.kept, lumps,
  }, null, 1) + '\n');
}

const wasm = readFileSync(`${root}vendor/doom.wasm`);
writeFileSync(`${root}vendor/doom.wasm.z`, deflate(wasm));
console.log({ ...summary, wasm: wasm.length, wasmZ: deflate(wasm).length });
