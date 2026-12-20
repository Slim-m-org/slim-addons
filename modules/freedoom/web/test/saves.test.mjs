// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_PIECES, PIECE_BYTES, fromBase64, packSave, toBase64, unpackSave } from '../src/saves.js';
import { DEFAULTS, prefsText, readPrefs } from '../src/prefs.js';

const savegame = (n, seed = 1) => Uint8Array.from({ length: n }, (_, i) => ((i * 31 + seed) % 11 === 0 ? (i >> 4) & 255 : 0));

test('base64 round trips every length, including the padded ones', () => {
  for (let n = 0; n < 40; n++) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + 5) & 255);
    assert.deepEqual(fromBase64(toBase64(bytes)), bytes);
  }
});

test('a savegame goes into pieces the store can hold and comes back byte for byte', async () => {
  const bytes = savegame(60000);
  const packed = await packSave(bytes, 'E1M1');
  assert.ok(packed.pieces.length > 1 && packed.pieces.length <= MAX_PIECES);
  for (const piece of packed.pieces) assert.ok(JSON.stringify(piece).length <= 2048);
  assert.deepEqual(await unpackSave(packed.meta, packed.pieces), bytes);
});

test('the pieces for one slot always fit one store value each', async () => {
  const packed = await packSave(savegame(30000), 'E1M2');
  const frame = JSON.stringify({ t: 'store', id: 999999, op: 'set', key: 'sm.19', d: packed.pieces[0] });
  assert.ok(frame.length < 4096);
  assert.ok(Math.ceil(PIECE_BYTES / 3) * 4 <= 2000);
});

test('a missing, reordered or damaged piece is refused', async () => {
  const packed = await packSave(savegame(40000, 3), 'E1M3');
  assert.equal(await unpackSave(packed.meta, packed.pieces.slice(1)), null);
  const swapped = [...packed.pieces];
  [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
  assert.equal(await unpackSave(packed.meta, swapped), null);
  const damaged = [...packed.pieces];
  damaged[0] = damaged[0].replace(/^./, (c) => (c === 'A' ? 'B' : 'A'));
  assert.equal(await unpackSave(packed.meta, damaged), null);
  assert.equal(await unpackSave({ ...packed.meta, v: 2 }, packed.pieces), null);
});

test('a savegame too large for one slot says so instead of writing part of it', async () => {
  let seed = 7;
  const noise = Uint8Array.from({ length: 200000 }, () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >> 16) & 255);
  const packed = await packSave(noise, 'big');
  assert.ok(packed.tooBig > 0 && !packed.pieces);
});

test('saved settings are made safe on the way in, and always fit the relay value', () => {
  assert.deepEqual(readPrefs(null), DEFAULTS);
  const p = readPrefs({ volume: 9, sens: 'fast', skill: 2.4, level: 99, muted: 'yes', extra: 'x'.repeat(5000) });
  assert.equal(p.volume, 1);
  assert.equal(p.sens, DEFAULTS.sens);
  assert.equal(p.skill, 2);
  assert.equal(p.level, 9);
  assert.equal(p.muted, false);
  assert.ok(prefsText(p).length < 2048);
});
