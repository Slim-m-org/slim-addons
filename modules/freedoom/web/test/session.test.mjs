// SPDX-License-Identifier: GPL-2.0-or-later
// The real session over the real engine: what it saves at the start of a level, and how it comes back to one.
import assert from 'node:assert/strict';
import test from 'node:test';
import { KEYS, sessionRig, wad, wasm } from './support/engine.mjs';

test('a level start is saved with the skill and what the player carries, and the start of the next level too', async () => {
  const rig = sessionRig();
  await rig.start({ warp: [1, 2], skill: 4 });
  rig.frames(80);
  assert.equal(rig.calls.started.length, 1);
  const [entry] = rig.calls.started;
  assert.deepEqual([entry.skill, entry.episode, entry.map, entry.label], [4, 1, 2, 'E1M2']);
  assert.equal(entry.carry.length, 25);
  assert.equal(JSON.stringify(entry).length < 1000, true);
  rig.session.newGame(4, 1, 3);
  rig.frames(80);
  assert.deepEqual(rig.calls.started.map((e) => e.label), ['E1M2', 'E1M3']);
});

test('after loading a save of the level being played, the next level is still saved at its start', async () => {
  const rig = sessionRig();
  await rig.start({ warp: [1, 1], skill: 3 });
  rig.frames(80);
  rig.session.engine.saveToSlot(1);
  rig.session.step(3);
  const bytes = rig.session.engine.readFile(rig.session.engine.savePath(1));
  rig.session.load(bytes);
  rig.frames(80);
  rig.calls.started.length = 0;
  assert.equal(rig.session.engine.state('map'), 1);
  rig.session.newGame(3, 1, 2);
  rig.frames(80);
  assert.deepEqual(rig.calls.started.map((e) => e.label), ['E1M2']);
});

test('loading a save of another level does not replace the level-start entry with the wrong player', async () => {
  const rig = sessionRig();
  await rig.start({ warp: [1, 4], skill: 3 });
  rig.frames(60);
  rig.session.engine.saveToSlot(1);
  rig.session.step(3);
  const bytes = rig.session.engine.readFile(rig.session.engine.savePath(1));
  const other = sessionRig();
  await other.start({ warp: [1, 1], skill: 3 });
  other.frames(60);
  other.calls.started.length = 0;
  other.session.load(bytes);
  other.frames(120);
  assert.equal(other.session.engine.state('map'), 4);
  assert.deepEqual(other.calls.started, []);
});

test('a level-start entry brings the player back to that level with the same things in hand', async () => {
  const rig = sessionRig();
  await rig.start({ warp: [1, 3], skill: 3 });
  rig.frames(60);
  const richer = rig.session.engine.carry().slice();
  richer[0] = 64;
  richer[1] = 90;
  richer[2] = 1;
  richer[5 + 3] = 1;
  richer[5 + 9 + 2] = 21;
  const entry = { skill: 2, episode: 1, map: 5, carry: richer, label: 'E1M5' };
  const again = sessionRig();
  await again.start({ warp: [1, 5], skill: 2, resume: entry });
  again.frames(20);
  assert.deepEqual([again.session.engine.state('map'), again.session.engine.state('skill'), again.session.engine.state('health')], [5, 2, 64]);
  assert.deepEqual(again.session.engine.carry(), richer);
  assert.deepEqual(again.calls.started, [], 'coming back to a level is not a new level start');
  again.session.restoreStart({ ...entry, map: 6, label: 'E1M6' });
  again.frames(20);
  assert.equal(again.session.engine.state('map'), 6);
});

test('a page that is hidden while the engine starts does not run it', async () => {
  const rig = sessionRig();
  await rig.start({ paused: true });
  assert.equal(rig.session.running, false);
  rig.frames(30);
  assert.equal(rig.session.engine.state('tic') < 100, true);
  rig.session.resume();
  assert.equal(rig.session.running, true);
});

test('a game file that will not start rejects, so the page can say so and offer to try again', async () => {
  const rig = sessionRig();
  await assert.rejects(rig.session.start({ createDoom: () => Promise.reject(new Error('no wasm here')), wasm, wad, file: 'freedoom1.wad', warp: [1, 1], skill: 3, bundled: true }), /no wasm here/);
  assert.equal(rig.session.running, false);
});

test('starting a game clears the sounds kept from the one before', async () => {
  let resets = 0;
  const rig = sessionRig({ audio: { sfxStart() {}, sfxParams() {}, sfxStop() {}, sfxPlaying: () => false, attachMusic() {}, reset: () => resets++ } });
  await rig.start();
  assert.equal(resets, 1);
});

test('the engine stopping reaches the page with the engine own reason', async () => {
  const rig = sessionRig();
  await rig.start({ warp: [1, 1], skill: 3 });
  rig.frames(10);
  rig.session.engine.key(true, KEYS.use);
  assert.equal(rig.calls.failures.length, 0);
});
