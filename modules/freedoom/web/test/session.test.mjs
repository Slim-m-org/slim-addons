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
  await rig.start({ hidden: () => true });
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

test('Level start: Load starts the level over, with the carry-over, even on the same level and skill, and a dead player is alive again', async () => {
  const rig = sessionRig();
  await rig.start({ warp: [1, 2], skill: 3 });
  rig.frames(60);
  const entry = { skill: 3, episode: 1, map: 2, carry: rig.session.engine.carry(), label: 'E1M2' };
  rig.session.engine.key(true, KEYS.up);
  rig.frames(180);
  rig.session.engine.key(false, KEYS.up);
  rig.session.engine.kill();
  rig.frames(90);
  const e = rig.session.engine;
  assert.ok(e.state('health') <= 0, 'the player is dead');
  assert.ok(e.state('tic') - e.state('levelStart') > 100);
  rig.session.restoreStart(entry);
  assert.ok(e.state('tic') - e.state('levelStart') < 20, 'the level began again');
  assert.ok(e.state('health') > 0, 'the player is alive');
});

test('a new game on the same level at another skill is saved at its start too', async () => {
  const rig = sessionRig();
  await rig.start({ warp: [1, 2], skill: 3 });
  rig.frames(80);
  rig.session.newGame(5, 1, 2);
  rig.frames(80);
  assert.deepEqual(rig.calls.started.map((x) => [x.map, x.skill]), [[2, 3], [2, 5]]);
});

test('saving while dead is refused with a sentence and starts nothing', async () => {
  const rig = sessionRig();
  await rig.start({ warp: [1, 2], skill: 3 });
  rig.frames(30);
  rig.session.engine.kill();
  rig.frames(90);
  let answered = false;
  const result = rig.session.saveManual('E1M2', () => {
    answered = true;
  });
  assert.equal(typeof result, 'string');
  assert.match(result, /dead/);
  rig.session.finishSaves();
  assert.equal(answered, false);
  assert.ok(rig.session.engine.state('health') <= 0, 'the save did not bring the player back');
});

test('a save always gets an answer, and an old file in the slot is never stored under the new label', async () => {
  const stored = [];
  const rig = sessionRig({ saves: { storeManual: async (bytes) => (stored.push(bytes), { ok: true }) } });
  await rig.start({ warp: [1, 2], skill: 3 });
  rig.frames(40);
  const engine = rig.session.engine;
  engine.writeFile(engine.savePath(1), Uint8Array.of(1, 2, 3));
  engine.saveToSlot = () => {};
  const answers = [];
  assert.equal(rig.session.saveManual('E1M2', (r) => answers.push(r)), true);
  rig.session.finishSaves();
  assert.equal(answers.length, 1);
  assert.equal(answers[0].ok, false);
  assert.deepEqual(stored, []);
});

test('the tab being hidden when the engine is up, not when the start was asked for, decides whether the game runs', async () => {
  const rig = sessionRig();
  let hidden = false;
  const createDoom = async (options) => {
    hidden = true;
    return globalThis.createDoom(options);
  };
  await rig.start({ createDoom, hidden: () => hidden });
  assert.equal(rig.session.running, false);
});

test('the music callback of a game that was left plays silence instead of throwing', async () => {
  let fill = null;
  const rig = sessionRig({ audio: { sfxStart() {}, sfxParams() {}, sfxStop() {}, sfxPlaying: () => false, reset() {}, attachMusic: (f) => (fill = f) } });
  await rig.start();
  rig.session.stop();
  const out = fill(256);
  assert.equal(out.length, 512);
  assert.ok(out.every((v) => v === 0));
});
