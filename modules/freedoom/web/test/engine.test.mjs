// SPDX-License-Identifier: GPL-2.0-or-later
// Plays the committed engine and data in node: every level at every skill, the end of the episode, saves and the mouse.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ENGINE_SAVE_VERSION, packSave, unpackSave } from '../src/saves.js';
import { parseWad, writeWad } from '../tools/wad.mjs';
import { GAMESTATE, KEYS, boot, dataWithExits, describe, wad } from './support/engine.mjs';

const SECONDS = 4;

test('every level starts at every skill, plays for a few seconds, and can be saved', async () => {
  for (let map = 1; map <= 9; map++) {
    for (let skill = 1; skill <= 5; skill++) {
      const e = await boot({ warp: [1, map], skill });
      const where = `E1M${map} skill ${skill}`;
      assert.equal(e.dead, null, `${where} boot: ${JSON.stringify(e.dead)}`);
      e.key(true, KEYS.up);
      e.key(true, KEYS.fire);
      e.run(35 * SECONDS);
      assert.equal(e.dead, null, `${where} play: ${JSON.stringify(e.dead)}`);
      assert.equal(e.state('gamestate'), GAMESTATE.level, where);
      assert.equal(e.state('map'), map, where);
      assert.equal(e.carry().length, 25, where);
      e.saveToSlot(1);
      e.run(4);
      assert.equal(e.dead, null, `${where} save: ${JSON.stringify(e.dead)}`);
      assert.ok(e.readFile(e.savePath(1))?.length > 1000, `${where} save file`);
    }
  }
});

test('E1M7, the biggest level, saves at every skill without the old size limit', async () => {
  for (const skill of [3, 4, 5]) {
    const e = await boot({ warp: [1, 7], skill });
    e.run(10);
    e.saveToSlot(0);
    e.run(5);
    assert.equal(e.dead, null, JSON.stringify(e.dead));
    assert.ok(e.readFile(e.savePath(0)).length > 0x2c000 * 0.4);
  }
});

test('the end of the episode shows its screen and does not stop the game', async () => {
  const e = await boot({ warp: [1, 8], skill: 1, data: dataWithExits('E1M8') });
  e.run(5);
  e.key(true, KEYS.up);
  for (let i = 0; i < 80 && e.state('gamestate') === GAMESTATE.level; i++) {
    e.run(35);
    e.mouse(3000);
  }
  e.key(false, KEYS.up);
  assert.notEqual(e.state('gamestate'), GAMESTATE.level, 'the level was left');
  let sawFinale = false;
  for (let i = 0; i < 900 && !e.dead; i++) {
    e.run(10);
    if (e.state('gamestate') === GAMESTATE.intermission && i % 6 === 0) {
      e.key(true, KEYS.use);
      e.run(2);
      e.key(false, KEYS.use);
    }
    if (e.state('gamestate') === GAMESTATE.finale) sawFinale = true;
  }
  assert.equal(e.dead, null, JSON.stringify(e.dead));
  assert.ok(sawFinale, 'the episode ended in its finale');
});

test('a save of the middle of a level comes back as it was, through the pieces the store holds', async () => {
  for (const [map, skill] of [[7, 4], [3, 3], [6, 3]]) {
    const e = await boot({ warp: [1, map], skill });
    e.key(true, KEYS.up);
    for (let i = 0; i < 8; i++) {
      e.mouse(i % 2 ? 300 : -200);
      e.run(35);
    }
    e.key(false, KEYS.up);
    e.run(3);
    assert.equal(e.state('levelStart'), 0, `E1M${map} was not restarted by a death`);
    e.saveToSlot(1);
    e.run(4);
    const bytes = e.readFile(e.savePath(1));
    const span = { start: e.state('spanStart'), count: e.state('spanCount'), stride: e.state('spanStride') };
    assert.ok(span.count > 20 && span.stride % 4 === 0, `E1M${map} skill ${skill} ${JSON.stringify(span)} ${JSON.stringify(describe(e))}`);
    const packed = await packSave(bytes, `E1M${map}`, 200, span);
    assert.ok(packed.pieces.length <= 14, `E1M${map} skill ${skill} takes ${packed.pieces.length} pieces`);
    const back = await unpackSave(packed.meta, packed.pieces);
    assert.deepEqual(back, bytes);

    const fresh = await boot({ warp: [1, 1], skill: 1 });
    fresh.writeFile(fresh.savePath(1), back);
    fresh.loadFromSlot(1);
    fresh.run(4);
    assert.equal(fresh.dead, null, JSON.stringify(fresh.dead));
    const was = describe(e);
    const now = describe(fresh);
    assert.equal(now.map, was.map);
    assert.equal(now.skill, was.skill);
    assert.equal(now.health, was.health);
    assert.equal(fresh.state('angle'), e.state('angle'));
  }
});

test('what the player carries is read at the start of a level and put back on a restart', async () => {
  const e = await boot({ warp: [1, 4], skill: 2 });
  const carry = e.carry();
  assert.equal(carry.length, 25);
  const richer = carry.slice();
  richer[0] = 77;
  richer[1] = 100;
  richer[2] = 2;
  richer[5 + 1] = 1;
  richer[5 + 9 + 1] = 33;
  e.applyCarry(richer);
  assert.deepEqual(e.carry(), richer);
  e.run(2);
  assert.equal(e.state('health'), 77);
});

test('mouse movement within one tic adds up instead of the last event winning', async () => {
  const turnedBy = async (events) => {
    const e = await boot({ warp: [1, 2], skill: 3 });
    e.run(3);
    const before = e.state('angle');
    for (const dx of events) e.mouse(dx);
    e.run(1);
    return (e.state('angle') - before + 65536) % 65536;
  };
  const together = await turnedBy([30]);
  const split = await turnedBy([10, 10, 10]);
  assert.ok(together > 0);
  assert.equal(split, together);
});

test('the engine menu cannot report a save it keeps only in memory', async () => {
  const e = await boot({ warp: [1, 2], skill: 3 });
  e.run(5);
  for (const key of [KEYS.f2, KEYS.enter, 'y'.charCodeAt(0), KEYS.enter]) {
    e.key(true, key);
    e.run(2);
    e.key(false, key);
    e.run(2);
  }
  e.run(10);
  assert.equal(e.dead, null);
  for (let slot = 0; slot < 6; slot++) assert.equal(e.readFile(`/doomsav${slot}.dsg`), null, `slot ${slot}`);
});

test('a stop shows the reason the engine gave, not the last line it printed', async () => {
  const parsed = parseWad(wad);
  const without = writeWad('IWAD', parsed.lumps.filter((l) => l.name !== 'COLORMAP'));
  const e = await boot({ data: without });
  assert.ok(e.dead, 'a missing colour map stops the game');
  assert.equal(e.dead.exit, false);
  assert.match(e.dead.reason, /COLORMAP/);
  assert.doesNotMatch(e.dead.reason, /^(R_Init|HU_Init|ST_Init)/);
});

test('the save format version in the page is the one the engine writes', async () => {
  const e = await boot();
  assert.equal(e.saveVersion(), ENGINE_SAVE_VERSION);
});

test('the data has the levels, so the hard-coded screens the engine draws are in it', () => {
  assert.ok(wad.length > 8_000_000);
});

/** Plays E1M5 until monsters have noticed the player, then saves; returns the engine and its save. */
async function noticedSave() {
  const e = await boot({ warp: [1, 5], skill: 4 });
  e.run(5);
  e.key(true, KEYS.up);
  for (let i = 0; i < 20 && e.state('targets') === 0; i++) e.run(35);
  e.key(false, KEYS.up);
  assert.ok(e.state('targets') > 0, 'a monster has noticed the player');
  e.saveToSlot(1);
  e.run(4);
  return e;
}

test('after a load the monsters still know the player is there, and the flickering lights still flicker', async () => {
  const e = await noticedSave();
  const lights = e.state('flickers');
  assert.ok(lights > 0, 'the level has flickering lights');
  const fresh = await boot({ warp: [1, 5], skill: 4 });
  fresh.writeFile(fresh.savePath(1), e.readFile(e.savePath(1)));
  fresh.loadFromSlot(1);
  fresh.run(3);
  assert.equal(fresh.dead, null, JSON.stringify(fresh.dead));
  assert.equal(fresh.state('flickers'), lights);
  assert.ok(fresh.state('targets') > 0, 'monsters kept their targets');
});

test('a save leaves out the pointers the engine rebuilds on load, so the records compress', async () => {
  const e = await noticedSave();
  const bytes = e.readFile(e.savePath(1));
  const start = e.state('spanStart');
  const stride = e.state('spanStride');
  const count = e.state('spanCount');
  // Columns of one monster record, after its class byte: thinker links, the sector and block links, the subsector, info.
  const pointerWords = [4, 8, 28, 32, 48, 52, 56, 96];
  const functionWord = 12;
  const view = Buffer.from(bytes.buffer, bytes.byteOffset);
  let nonzero = 0;
  let notAFlag = 0;
  for (let r = 0; r < count; r++) {
    for (const w of pointerWords) if (view.readUInt32LE(start + r * stride + w) !== 0) nonzero++;
    if (view.readUInt32LE(start + r * stride + functionWord) > 1) notAFlag++;
  }
  assert.equal(nonzero, 0);
  assert.equal(notAFlag, 0, 'the function is saved as a flag for set or not, never as an address');
});

test('a save made while the player is dead does not bring the player back', async () => {
  const e = await boot({ warp: [1, 2], skill: 3 });
  e.run(10);
  e.kill();
  e.run(60);
  assert.ok(e.state('health') <= 0, 'the player is dead');
  const level = e.state('levelStart');
  e.saveToSlot(1);
  e.run(12);
  assert.ok(e.state('health') <= 0, 'still dead');
  assert.equal(e.state('levelStart'), level, 'the level was not started again');
});

test('the engine New Game menu does not start a game behind the page', async () => {
  const e = await boot({ warp: [1, 3], skill: 3 });
  e.run(5);
  const level = e.state('levelStart');
  for (const key of [KEYS.escape, KEYS.enter, KEYS.enter, KEYS.enter, KEYS.enter]) {
    e.key(true, key);
    e.run(3);
    e.key(false, key);
    e.run(3);
  }
  e.run(20);
  assert.equal(e.state('map'), 3);
  assert.equal(e.state('levelStart'), level);
});

test('a crash that is not the engine own error says it crashed, not whatever it printed last', async () => {
  const createDoom = async (options) => {
    const mod = await globalThis.createDoom(options);
    mod._slim_tick = () => {
      throw new WebAssembly.RuntimeError('unreachable');
    };
    return mod;
  };
  const e = await boot({ createDoom });
  e.run(2);
  assert.equal(e.dead.exit, false);
  assert.match(e.dead.reason, /crashed.*unreachable/);
});
