// SPDX-License-Identifier: GPL-2.0-or-later
// What the start screen knows about saved progress, the question before it is replaced, and the notices around saving.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createAsk } from '../src/progressask.js';
import { announceEnd, createFailureNotice, createProgress } from '../src/progress.js';
import { slotLine, startRow } from '../src/slotinfo.js';
import { OFFLINE, NO_STORE, createSaveStore } from '../src/savestore.js';
import { readPickedWad } from '../src/wadscan.js';

const entry = (map) => ({ v: 2, episode: 1, map, skill: 3, carry: [], label: `E1M${map}`, at: 1 });
const later = () => new Promise((r) => setTimeout(r, 5));

function fakeSaves(initial) {
  const state = { start: initial, save: null, release: null };
  return {
    state,
    readStart: () => (state.hold ? new Promise((r) => (state.release = () => r(state.start))) : Promise.resolve(state.start)),
    describeManual: async () => state.save,
  };
}

test('the level just written is the progress at once, and a slower read that began earlier cannot put an older one back', async () => {
  const saves = fakeSaves(entry(2));
  saves.state.hold = true;
  const progress = createProgress({ saves });
  const reading = progress.refresh();
  await later();
  progress.adopt(entry(5));
  saves.state.release();
  await reading;
  assert.equal(progress.entry.map, 5);
});

test('a read that could not check leaves what was known, and Play can wait for the read in progress', async () => {
  const saves = fakeSaves(entry(4));
  const progress = createProgress({ saves });
  await progress.refresh();
  assert.equal(progress.entry.map, 4);
  saves.state.start = { unknown: true };
  saves.state.save = { unknown: true };
  await progress.refresh();
  assert.equal(progress.entry.map, 4, 'not blanked by a failed read');
  saves.state.start = null;
  saves.state.hold = true;
  const reading = progress.refresh();
  let settled = false;
  progress.settled(1000).then(() => (settled = true));
  await later();
  assert.equal(settled, false, 'waits for the read');
  saves.state.release();
  await reading;
  await later();
  assert.equal(settled, true);
  assert.equal(progress.entry, null, 'a read that found nothing is nothing');
});

test('the question before replacing progress is answered no by Escape, and Escape reaches nothing else while it is up', () => {
  const el = () => ({ hidden: true, textContent: '', onclick: null, focus() { this.focused = true; } });
  const parts = { root: el(), text: el(), yes: el(), no: el() };
  const ask = createAsk(parts);
  assert.equal(ask.cancel(), false, 'nothing to cancel');
  let answer;
  ask.confirm('Replace E1M5?', 'Start a new game', 'Keep E1M5').then((a) => (answer = a));
  assert.equal(parts.root.hidden, false);
  assert.equal(parts.no.focused, true);
  assert.equal(parts.text.textContent, 'Replace E1M5?');
  assert.equal(ask.open, true);
  assert.equal(ask.cancel(), true);
  return later().then(() => {
    assert.equal(answer, false);
    assert.equal(parts.root.hidden, true);
    assert.equal(ask.open, false);
  });
});

test('the first button of the question answers yes', async () => {
  const el = () => ({ hidden: true, textContent: '', onclick: null, focus() {} });
  const parts = { root: el(), text: el(), yes: el(), no: el() };
  const ask = createAsk(parts);
  const answered = ask.confirm('Sure?', 'Yes', 'No');
  parts.yes.onclick();
  assert.equal(await answered, true);
});

test('the first failed autosave is told at once, and later ones at most every half minute', () => {
  const told = [];
  let now = 5000;
  const notice = createFailureNotice({ toast: (t) => told.push(t), now: () => now });
  assert.equal(notice({ ok: false, reason: 'down' }), true);
  now += 10000;
  assert.equal(notice({ ok: false, reason: 'down' }), false);
  now += 25000;
  assert.equal(notice({ ok: false, reason: 'down' }), true);
  assert.equal(notice({ ok: true }), false);
  assert.equal(told.length, 2);
  assert.match(told[0], /down/);
});

test('a connection that is gone for good is told over the game too, not only on the start screen', () => {
  const log = [];
  const io = (mode) => ({ mode, say: (t) => log.push(['say', t]), toast: (t) => log.push(['toast', t]) });
  announceEnd(io('start'), 'Lost.');
  assert.deepEqual(log.splice(0), [['say', 'Lost.']]);
  announceEnd(io('play'), 'Lost.');
  assert.deepEqual(log.splice(0), [['say', 'Lost.'], ['toast', 'Lost.']]);
});

test('a saved game row says when it could not be checked and still lets Load be tried', () => {
  assert.deepEqual(slotLine('Your save', null), { text: 'Your save: empty', canLoad: false });
  assert.equal(slotLine('Your save', { unknown: true }).canLoad, true);
  assert.match(slotLine('Your save', { unknown: true }).text, /could not check/);
  assert.equal(slotLine('Your save', { label: 'E1M3', at: Date.now(), incompatible: true }).canLoad, false);
  assert.match(slotLine('Your save', { label: 'E1M3', at: Date.now() }).text, /E1M3, just now/);
});

test('a picked game file that is over 64 MB or cannot be read gets a sentence of its own', async () => {
  const huge = await readPickedWad({ size: 70 * 1048576, arrayBuffer: async () => new ArrayBuffer(1) });
  assert.equal(huge.ok, false);
  assert.match(huge.reason, /70 MB.*64 MB/);
  const broken = await readPickedWad({ size: 1000, arrayBuffer: async () => Promise.reject(new Error('no memory')) });
  assert.equal(broken.ok, false);
  assert.match(broken.reason, /could not be read/);
  const fine = await readPickedWad({ size: 4, arrayBuffer: async () => Uint8Array.of(1, 2, 3, 4).buffer });
  assert.deepEqual([...fine.bytes], [1, 2, 3, 4]);
});

test('a level start that could not be checked is a row that says so, not one with an undefined label', () => {
  const row = startRow({ unknown: true });
  assert.deepEqual(row, { unknown: true });
  assert.match(slotLine('Level start', row).text, /could not check/);
  assert.doesNotMatch(slotLine('Level start', row).text, /undefined/);
  assert.equal(startRow(null), null);
  assert.equal(slotLine('Level start', startRow({ label: 'E1M2', at: Date.now() })).text.startsWith('Level start: E1M2'), true);
});

test('the note of the saves list says why there is nothing: the line is down, or the server keeps no saves', () => {
  const down = createSaveStore({ ready: false, storeLimits: null });
  const none = createSaveStore({ ready: true, storeLimits: null });
  assert.equal(down.unavailable, OFFLINE);
  assert.equal(none.unavailable, NO_STORE);
  assert.notEqual(down.unavailable, none.unavailable);
});

test('Play pressed before the server has welcomed the page waits for the stored progress, however late it comes', async () => {
  for (const delay of [30, 60, 150]) {
    const saves = fakeSaves(entry(6));
    let welcomed = () => {};
    const progress = createProgress({ saves, ready: new Promise((resolve) => (welcomed = resolve)) });
    let decided = null;
    const play = progress.settled().then(() => (decided = progress.entry));
    setTimeout(async () => {
      await progress.refresh();
      welcomed();
    }, delay);
    await later();
    assert.equal(decided, null, `still waiting at ${delay}`);
    await play;
    assert.equal(decided.map, 6, `Play knew E1M6 after a welcome at ${delay}`);
  }
});

test('Play does not wait for a connection that was given up, and not for ever for one that says nothing', async () => {
  const saves = fakeSaves(entry(6));
  const gone = createProgress({ saves, ready: Promise.resolve() });
  await gone.settled();
  assert.equal(gone.entry, null);
  const silent = createProgress({ saves, ready: new Promise(() => {}) });
  const began = Date.now();
  await silent.settled(40);
  assert.ok(Date.now() - began < 1000);
});
