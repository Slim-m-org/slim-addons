// SPDX-License-Identifier: GPL-2.0-or-later
// The packaged page holds Freedoom's game data and nothing of id Software's.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { trim } from '../tools/trim-wad.mjs';
import { parseWad } from '../tools/wad.mjs';

const file = (p) => readFileSync(new URL(p, import.meta.url));
const sha = (b) => createHash('sha256').update(b).digest('hex');
const page = file('../dist/app.html').toString('latin1');
const record = JSON.parse(file('../data/lumps.json'));
const packed = file('../data/freedoom1-e1.wad.z');
const wad = inflateRawSync(packed);
const lumps = parseWad(wad).lumps;

test('the page embeds exactly the committed, trimmed Freedoom data and engine', () => {
  assert.ok(page.includes(packed.toString('base64')));
  assert.ok(page.includes(file('../vendor/doom.wasm.z').toString('base64')));
  assert.deepEqual(inflateRawSync(file('../vendor/doom.wasm.z')), file('../vendor/doom.wasm'));
});

test('every lump in the page is a lump of Freedoom v0.13.0 as recorded when it was trimmed', () => {
  assert.equal(record.source.release, 'freedoom v0.13.0');
  assert.match(record.source.wadSha256, /^[0-9a-f]{64}$/);
  assert.equal(sha(wad), record.trimmedSha256);
  assert.equal(lumps.length, record.lumps.length);
  lumps.forEach((l, i) => {
    assert.equal(l.name, record.lumps[i].name);
    assert.equal(l.data.length, record.lumps[i].size, l.name);
    assert.equal(sha(l.data), record.lumps[i].sha256, l.name);
  });
});

test('the data is an episode of nine levels with no demos, no end screens and no other episodes', () => {
  const names = lumps.map((l) => l.name);
  assert.deepEqual(names.filter((n) => /^E\dM\d$/.test(n)), Array.from({ length: 9 }, (_, i) => `E1M${i + 1}`));
  assert.ok(!names.some((n) => /^(DEMO\d|ENDOOM|MAP\d\d|D_E[234]M\d)$/.test(n)));
  assert.ok(names.includes('PLAYPAL') && names.includes('GENMIDI') && names.includes('TEXTURE1'));
});

test('no lump keeps the trade mark text of the original game files', () => {
  for (const l of lumps) {
    const text = l.data.toString('latin1');
    assert.ok(!/id Software|DOOM\.WAD|DOOM2\.WAD|doom1\.wad/i.test(text) || /^(DEHACKED)$/.test(l.name), l.name);
  }
  assert.ok(!page.includes('DOOM1.WAD') && !page.includes('DOOM2.WAD'));
});

test('the page code reaches for no storage and no network of its own, only the relay socket', () => {
  const sources = readdirSync(new URL('../src/', import.meta.url)).filter((f) => f.endsWith('.js'));
  for (const f of sources) {
    const code = readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    assert.ok(!/\bfetch\s*\(|XMLHttpRequest|importScripts|localStorage|sessionStorage|indexedDB|SharedArrayBuffer|navigator\.sendBeacon|new Worker/.test(code), f);
  }
  const relay = readFileSync(new URL('../src/relay.js', import.meta.url), 'utf8');
  assert.equal([...relay.matchAll(/new WebSocketImpl\(/g)].length, 1);
});

test('trimming the pinned release again gives the committed data', { skip: !process.env.FREEDOOM1_WAD && !existsSync(`${process.env.HOME}/.slimm-scratch/doom-dl/freedoom/x/freedoom-0.13.0/freedoom1.wad`) }, () => {
  const path = process.env.FREEDOOM1_WAD ?? `${process.env.HOME}/.slimm-scratch/doom-dl/freedoom/x/freedoom-0.13.0/freedoom1.wad`;
  const original = readFileSync(path);
  assert.equal(sha(original), record.source.wadSha256);
  const again = trim(original);
  assert.equal(sha(again.wad), record.trimmedSha256);
});

test('every texture, flat and patch a kept level names is in the data', () => {
  const byName = new Map(lumps.map((l, i) => [l.name, i]));
  const name8 = (b, o) => b.toString('latin1', o, o + 8).replace(/\0.*/, '').toUpperCase();
  const tex = lumps[byName.get('TEXTURE1')].data;
  const count = tex.readInt32LE(0);
  const textures = new Set(Array.from({ length: count }, (_, i) => name8(tex, tex.readInt32LE(4 + i * 4))));
  const pn = lumps[byName.get('PNAMES')].data;
  for (let i = 0; i < count; i++) {
    const at = tex.readInt32LE(4 + i * 4);
    for (let p = 0; p < tex.readInt16LE(at + 20); p++) {
      const n = name8(pn, 4 + tex.readInt16LE(at + 22 + p * 10 + 4) * 8);
      assert.ok(byName.has(n), `texture ${name8(tex, at)} needs patch ${n}`);
    }
  }
  for (let m = 1; m <= 9; m++) {
    const at = byName.get(`E1M${m}`);
    const sides = lumps[at + 3].data;
    for (let o = 0; o + 30 <= sides.length; o += 30) for (const k of [4, 12, 20]) {
      const n = name8(sides, o + k);
      assert.ok(n === '-' || textures.has(n), `E1M${m} texture ${n}`);
    }
    const sectors = lumps[at + 8].data;
    for (let o = 0; o + 26 <= sectors.length; o += 26) for (const k of [4, 12]) assert.ok(byName.has(name8(sectors, o + k)), `E1M${m} flat ${name8(sectors, o + k)}`);
  }
});
