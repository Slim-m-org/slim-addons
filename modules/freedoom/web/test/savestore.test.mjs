// SPDX-License-Identifier: GPL-2.0-or-later
// The save store against the stand-in for the server's per-person store: its limits, its request budget, lost answers and cut connections.
import assert from 'node:assert/strict';
import test from 'node:test';
import { DATA_ID, ENGINE_SAVE_VERSION, META_KEY, PIECE_BYTES, START_KEY } from '../src/saves.js';
import { MISMATCH, NO_STORE, OFFLINE, createSaveStore } from '../src/savestore.js';
import { noise, storeRig } from './support/store.mjs';

const pieces = (n) => noise(n * PIECE_BYTES - 40);
const entry = { skill: 4, episode: 1, map: 7, carry: Array.from({ length: 25 }, (_, i) => i * 40), label: 'E1M7' };

function rig(t, o) {
  const r = storeRig(o);
  t.after(() => r.close());
  return { r, saves: createSaveStore(r.connect(), r.options) };
}

test('a level start is one small value that always fits', async (t) => {
  const { r, saves } = rig(t);
  assert.deepEqual(await saves.storeStart(entry), { ok: true });
  const back = await saves.readStart();
  assert.deepEqual([back.skill, back.episode, back.map, back.label], [4, 1, 7, 'E1M7']);
  assert.deepEqual(back.carry, entry.carry);
  assert.ok(r.store.rows.find((x) => x.key === START_KEY).text.length < 600);
});

test('a save of your own comes back whole, over a request budget that runs dry along the way', async (t) => {
  const { r, saves } = rig(t, { ms: 5 });
  for (const label of ['E1M1', 'E1M2', 'E1M2']) await saves.storeManual(pieces(14), label);
  const bytes = pieces(14);
  assert.deepEqual(await saves.storeManual(bytes, 'E1M3'), { ok: true });
  assert.ok(r.seen.busy > 0, 'the server said busy at least once');
  const found = await saves.readManual();
  assert.deepEqual(found.bytes, bytes);
  assert.equal((await saves.describeManual()).label, 'E1M3');
});

test('a save cut short leaves the earlier one readable', async (t) => {
  const { r, saves } = rig(t);
  const first = pieces(6);
  await saves.storeManual(first, 'E1M1');
  for (const after of [2, 5, 9]) {
    r.clearFaults();
    const start = r.calls.length;
    r.fault((c) => (c.n >= start + after ? 'cut' : undefined));
    const result = await saves.storeManual(pieces(8), 'E1M2');
    assert.equal(result.ok, false, `cut after ${after}`);
    r.clearFaults();
    assert.deepEqual((await saves.readManual()).bytes, first, `cut after ${after}`);
  }
});

test('one interrupted save of twelve or more pieces does not block saving: its leftovers go before the next write', async (t) => {
  const { r, saves } = rig(t);
  await saves.storeManual(pieces(13), 'E1M1');
  const start = r.calls.length;
  r.fault((c) => (c.n >= start + 14 ? 'cut' : undefined));
  assert.equal((await saves.storeManual(pieces(13), 'E1M2')).ok, false);
  r.clearFaults();
  assert.ok(r.pieceKeys().length > 13, 'the interrupted save left pieces behind');
  const again = pieces(13);
  assert.deepEqual(await saves.storeManual(again, 'E1M3'), { ok: true });
  assert.deepEqual((await saves.readManual()).bytes, again);
  await saves.idle();
  assert.equal(r.pieceKeys().length, 13);
});

test('leftovers of another copy of the game are cleared once they are old, and spared while they may still be a save in progress', async (t) => {
  const r = storeRig();
  t.after(() => r.close());
  const quick = { ...r.options, retryMs: 20 };
  const saves = createSaveStore(r.connect(), quick);
  const other = createSaveStore(r.connect(), quick);
  await saves.storeManual(pieces(13), 'E1M1');
  const start = r.calls.length;
  r.fault((c) => (c.n >= start + 14 ? 'cut' : undefined));
  await other.storeManual(pieces(13), 'E1M2');
  r.clearFaults();
  const young = await saves.storeManual(pieces(13), 'E1M3');
  assert.equal(young.ok, false, 'the young pieces of the other copy are left alone, so there is no room');
  assert.match(young.reason, /Try again in a minute/);
  r.advance(61000);
  assert.deepEqual(await saves.storeManual(pieces(13), 'E1M3'), { ok: true });
});

test('pieces whose delete was refused are tried again and not forgotten', async (t) => {
  const { r, saves } = rig(t);
  await saves.storeManual(pieces(5), 'E1M1');
  let refused = 0;
  r.fault((c) => (c.op === 'delete' && refused++ < 2 ? 'cut' : undefined));
  r.fault((c) => (c.op === 'set' && c.key === META_KEY ? 'lose' : undefined));
  const result = await saves.storeManual(pieces(5), 'E1M2');
  assert.equal(result.ok, true);
  r.clearFaults();
  await saves.idle();
  assert.equal(r.pieceKeys().length, 5);
});

test('a meta write that went through but was never answered counts as saved, and nothing is thrown away', async (t) => {
  const { r, saves } = rig(t);
  await saves.storeManual(pieces(4), 'E1M1');
  r.fault((c) => (c.op === 'set' && c.key === META_KEY ? 'lose' : undefined));
  const bytes = pieces(6);
  assert.deepEqual(await saves.storeManual(bytes, 'E1M2'), { ok: true });
  r.clearFaults();
  const found = await saves.readManual();
  assert.equal(found.label, 'E1M2');
  assert.deepEqual(found.bytes, bytes);
});

test('when the answer to the meta write is lost and the connection stays down, nothing is deleted and the save is checked later', async (t) => {
  const { r, saves } = rig(t);
  await saves.storeManual(pieces(4), 'E1M1');
  const bytes = pieces(6);
  let down = false;
  r.fault((c) => {
    if (c.op === 'set' && c.key === META_KEY) {
      down = true;
      return 'lose';
    }
    return down ? 'cut' : undefined;
  });
  const result = await saves.storeManual(bytes, 'E1M2');
  assert.equal(result.ok, false);
  r.clearFaults();
  assert.deepEqual((await saves.readManual()).bytes, bytes, 'the save that did land can be read once the line is back');
});

test('two pages saving at once never mix their pieces: one save wins whole and the other says so', async (t) => {
  const { r, saves } = rig(t);
  const other = createSaveStore(r.connect(), r.options);
  await saves.storeManual(pieces(4), 'E1M1');
  const a = pieces(6);
  const b = pieces(7);
  const [ra, rb] = await Promise.all([saves.storeManual(a, 'E1M2'), other.storeManual(b, 'E1M3')]);
  assert.equal([ra, rb].filter((x) => x.ok).length, 1, JSON.stringify([ra, rb]));
  assert.match([ra, rb].find((x) => !x.ok).reason, /same moment/);
  const found = await saves.readManual();
  assert.deepEqual(found.bytes, found.label === 'E1M2' ? a : b);
});

test('a save too big for the space says how big it is and changes nothing', async (t) => {
  const { saves } = rig(t);
  const small = pieces(5);
  await saves.storeManual(small, 'E1M1');
  const result = await saves.storeManual(noise(200000), 'E1M2');
  assert.equal(result.ok, false);
  assert.match(result.reason, /KB/);
  assert.deepEqual((await saves.readManual()).bytes, small);
});

test('a save that does not fit beside the earlier one says so, keeps the earlier one, and Delete makes room', async (t) => {
  const { r, saves } = rig(t);
  const first = pieces(20);
  assert.deepEqual(await saves.storeManual(first, 'E1M1'), { ok: true });
  const next = pieces(20);
  const refused = await saves.storeManual(next, 'E1M2');
  assert.equal(refused.ok, false);
  assert.equal(refused.needsReplace, undefined);
  const [, needs, free] = /needs (\d+) KB and only (\d+) KB/.exec(refused.reason);
  assert.ok(Number(needs) > Number(free), refused.reason);
  assert.match(refused.reason, /delete your earlier save/);
  assert.deepEqual((await saves.readManual()).bytes, first, 'the earlier save is untouched');
  assert.equal(r.pieceKeys().length, 20, 'nothing was written');
  assert.deepEqual(await saves.deleteManual(), { ok: true });
  assert.deepEqual(await saves.storeManual(next, 'E1M2'), { ok: true });
  assert.deepEqual((await saves.readManual()).bytes, next);
});

test('the save of your own can be deleted, meta first, and takes its pieces with it', async (t) => {
  const { r, saves } = rig(t);
  await saves.storeManual(pieces(9), 'E1M1');
  assert.deepEqual(await saves.deleteManual(), { ok: true });
  assert.equal(await saves.readManual(), null);
  assert.equal(r.pieceKeys().length, 0);
});

test('a save from other game data or another engine layout is refused with one clear sentence', async (t) => {
  const { r, saves } = rig(t);
  await saves.storeManual(pieces(3), 'E1M1');
  await saves.storeStart(entry);
  for (const [key, field, value] of [[META_KEY, 'data', 'other'], [META_KEY, 'eng', ENGINE_SAVE_VERSION + 1], [START_KEY, 'data', 'other'], [START_KEY, 'eng', 0]]) {
    const row = r.store.rows.find((x) => x.key === key);
    const d = JSON.parse(row.text);
    const was = d[field];
    d[field] = value;
    row.text = JSON.stringify(d);
    if (key === META_KEY) {
      assert.deepEqual(await saves.readManual(), { incompatible: true });
      assert.equal((await saves.describeManual()).incompatible, true);
    } else assert.equal((await saves.readStart()).incompatible, true);
    d[field] = was;
    row.text = JSON.stringify(d);
  }
  assert.match(MISMATCH, /different version/);
  assert.ok(DATA_ID.length > 0);
});

test('a dropped connection is not reported as a server without saved games', async (t) => {
  const r = storeRig();
  t.after(() => r.close());
  const down = createSaveStore(r.connect({ ready: false }), r.options);
  const none = createSaveStore({ ready: true, storeLimits: null }, r.options);
  assert.equal((await down.storeStart(entry)).reason, OFFLINE);
  assert.equal((await down.storeManual(pieces(2), 'x')).reason, OFFLINE);
  assert.equal((await none.storeStart(entry)).reason, NO_STORE);
  assert.equal(await none.readStart(), null);
  assert.deepEqual(await down.readStart(), { unknown: true });
});

test('an entry the server could not take is kept and written when the connection is back', async (t) => {
  const r = storeRig();
  t.after(() => r.close());
  const relay = r.connect();
  const saves = createSaveStore(relay, r.options);
  relay.ready = false;
  assert.equal((await saves.storeStart(entry)).ok, false);
  assert.equal(saves.hasUnsent, true);
  assert.equal(r.store.rows.length, 0);
  relay.ready = true;
  relay.storeLimits = r.store.limits();
  const flushed = await saves.flushUnsent();
  assert.equal(flushed.ok, true);
  assert.equal(flushed.entry, entry);
  assert.equal(saves.hasUnsent, false);
  assert.equal((await saves.readStart()).label, 'E1M7');
});

test('a read that gets a busy answer or none is asked again, and a read that stays unanswered is not taken for an empty store', async (t) => {
  const { r, saves } = rig(t);
  await saves.storeManual(pieces(3), 'E1M1');
  await saves.storeStart(entry);
  let n = 0;
  r.fault((c) => (c.op === 'get' && n++ < 2 ? 'cut' : undefined));
  assert.equal((await saves.describeManual()).label, 'E1M1');
  r.clearFaults();
  r.fault((c) => (c.op === 'get' ? 'cut' : undefined));
  assert.deepEqual(await saves.describeManual(), { unknown: true });
  assert.deepEqual(await saves.readManual(), { unknown: true });
  assert.deepEqual(await saves.readStart(), { unknown: true });
});

test('a server with no store says so, and nothing is written', async (t) => {
  const r = storeRig();
  t.after(() => r.close());
  const saves = createSaveStore({ ready: true, storeLimits: null }, r.options);
  assert.equal(saves.available, false);
  assert.equal((await saves.storeStart({})).reason, NO_STORE);
  assert.equal((await saves.storeManual(pieces(1), 'x')).reason, NO_STORE);
  assert.equal(await saves.readManual(), null);
});

test('pieces never carry more than the store allows in one value', async (t) => {
  const { r, saves } = rig(t);
  await saves.storeManual(pieces(9), 'E1M1');
  for (const row of r.store.rows.filter((x) => x.key.startsWith('m.'))) assert.ok(Buffer.byteLength(row.text) <= 2048);
});
