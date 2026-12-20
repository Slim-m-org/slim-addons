// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { engineArgs, scanWad } from '../src/wadscan.js';

function wad(type, names) {
  const table = 12;
  const out = Buffer.alloc(12 + names.length * 16);
  out.write(type, 0, 'latin1');
  out.writeInt32LE(names.length, 4);
  out.writeInt32LE(table, 8);
  names.forEach((n, i) => out.write(n, table + i * 16 + 8, 'latin1'));
  return new Uint8Array(out);
}

test('a Doom II style file is told to the engine as doom2.wad, with its levels', () => {
  const r = scanWad(wad('IWAD', ['PLAYPAL', 'MAP01', 'MAP02', 'THINGS']));
  assert.equal(r.ok, true);
  assert.equal(r.file, 'doom2.wad');
  assert.deepEqual(r.levels.map((l) => l.name), ['MAP01', 'MAP02']);
  assert.deepEqual(r.levels[1].warp, [2]);
});

test('a Doom style file keeps its episodes, and the shareware one is told apart', () => {
  const full = scanWad(wad('IWAD', ['PLAYPAL', 'E1M1', 'E2M3', 'E3M1', 'E4M1']));
  assert.equal(full.file, 'doomu.wad');
  assert.deepEqual(full.levels[1].warp, [2, 3]);
  assert.equal(scanWad(wad('IWAD', ['PLAYPAL', 'E1M1'])).file, 'doom1.wad');
});

test('files that are not a game are refused with a sentence', () => {
  assert.match(scanWad(new Uint8Array(40)).reason, /does not look like a WAD/);
  assert.match(scanWad(wad('PWAD', ['E1M1', 'PLAYPAL'])).reason, /patch WAD/);
  assert.match(scanWad(wad('IWAD', ['PLAYPAL', 'TITLEPIC'])).reason, /no Doom levels/);
  const lying = wad('IWAD', ['PLAYPAL', 'E1M1']);
  new DataView(lying.buffer).setInt32(4, 100000, true);
  assert.equal(scanWad(lying).ok, false);
});

test('the engine is given the file, the skill and where to start', () => {
  assert.deepEqual(engineArgs({ file: 'doom2.wad', skill: 4, warp: [7] }).slice(1, 7), ['-iwad', '/doom2.wad', '-skill', '4', '-warp', '7']);
});

test('Freedoom 2 is told to the engine as Doom II, not as Final Doom', () => {
  const names = ['PLAYPAL', 'MAP01', 'FREEDOOM', 'REDTNT2', 'CAMO1', 'MAP02'];
  assert.equal(scanWad(wad('IWAD', names)).file, 'doom2.wad');
});
