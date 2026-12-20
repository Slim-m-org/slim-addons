// SPDX-License-Identifier: GPL-2.0-or-later
// The save store against the stand-in for the server's per-person store: same limits, same version check.
import assert from 'node:assert/strict';
import test from 'node:test';
import { StoreStandIn } from '../dev/store.mjs';
import { DATA_ID, ENGINE_SAVE_VERSION, META_KEY, PIECE_BYTES, START_KEY } from '../src/saves.js';
import { MISMATCH, createSaveStore } from '../src/savestore.js';

/** A relay that talks to one shared stand-in store, as each page of a person does. */
function relayOn(store, { cut = Infinity, limits = store.limits() } = {}) {
  let sent = 0;
  const call = async (op, extra) => {
    if (sent++ >= cut) return null;
    await null;
    const frame = store.answer({ user: 'u1', name: 'Ada' }, { t: 'store', id: sent, op, ...extra });
    return frame;
  };
  return {
    ready: true,
    storeLimits: limits,
    storeRead: (key) => call('get', { key }).then((a) => (a?.ok ? { d: a.d ?? null, ver: a.ver ?? 0 } : null)),
    storeWrite: (key, d, ver) => call('set', { key, d, ...(ver === undefined ? {} : { ver }) }).then((a) => (a ? { ok: a.ok, error: a.error ?? null } : { ok: false, error: 'offline' })),
    storeDelete: (key) => call('delete', { key }).then((a) => a?.ok === true),
    storeKeys: () => call('keys', {}).then((a) => (a?.ok ? a.keys : null)),
  };
}

const standIn = () => {
  const store = new StoreStandIn(false);
  store.spend = () => true;
  return store;
};
const fast = { retryMs: 1 };

let seed = 12345;
const noise = (n, repeat = 1) => Uint8Array.from({ length: n }, (_, i) => (i % repeat === 0 ? ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >> 16) & 255 : 0));
const save = (n) => noise(n, 6);

test('a level start is one small value that always fits', async () => {
  const store = standIn();
  const saves = createSaveStore(relayOn(store), fast);
  const entry = { skill: 4, episode: 1, map: 7, carry: Array.from({ length: 25 }, (_, i) => i * 40), label: 'E1M7' };
  assert.deepEqual(await saves.storeStart(entry), { ok: true });
  const back = await saves.readStart();
  assert.deepEqual([back.skill, back.episode, back.map, back.label], [4, 1, 7, 'E1M7']);
  assert.deepEqual(back.carry, entry.carry);
  assert.ok(JSON.stringify(store.rows.find((r) => r.key === START_KEY).text).length < 600);
});

test('a save of your own comes back whole', async () => {
  const saves = createSaveStore(relayOn(standIn()), fast);
  const bytes = save(60000);
  assert.deepEqual(await saves.storeManual(bytes, 'E1M3'), { ok: true });
  const found = await saves.readManual();
  assert.deepEqual(found.bytes, bytes);
  assert.equal(found.label, 'E1M3');
  assert.equal((await saves.describeManual()).label, 'E1M3');
});

test('a save cut short leaves the earlier one readable', async () => {
  const store = standIn();
  const first = save(40000);
  await createSaveStore(relayOn(store), fast).storeManual(first, 'E1M1');
  for (const cut of [2, 5, 9]) {
    const failing = createSaveStore(relayOn(store, { cut }), fast);
    const result = await failing.storeManual(save(45000), 'E1M2');
    assert.equal(result.ok, false, `cut after ${cut}`);
    const found = await createSaveStore(relayOn(store), fast).readManual();
    assert.deepEqual(found?.bytes, first, `cut after ${cut}`);
  }
});

test('pieces left by a save that was cut short are cleared by the next one', async () => {
  const store = standIn();
  const saves = createSaveStore(relayOn(store), fast);
  await createSaveStore(relayOn(store, { cut: 8 }), fast).storeManual(save(40000), 'E1M1');
  await saves.storeManual(save(30000), 'E1M2');
  await saves.idle();
  const tokens = new Set(store.rows.filter((r) => r.key.startsWith('m.')).map((r) => r.key.split('.')[1]));
  assert.equal(tokens.size, 1);
});

test('two pages saving at once never mix their pieces: one save wins whole and the other says so', async () => {
  const store = standIn();
  await createSaveStore(relayOn(store), fast).storeManual(save(20000), 'E1M1');
  const a = save(40000);
  const b = save(41000);
  const [ra, rb] = await Promise.all([createSaveStore(relayOn(store), fast).storeManual(a, 'E1M2'), createSaveStore(relayOn(store), fast).storeManual(b, 'E1M3')]);
  assert.equal([ra, rb].filter((r) => r.ok).length, 1, JSON.stringify([ra, rb]));
  const loser = [ra, rb].find((r) => !r.ok);
  assert.match(loser.reason, /same moment/);
  const found = await createSaveStore(relayOn(store), fast).readManual();
  assert.ok(found.label === 'E1M2' || found.label === 'E1M3');
  assert.deepEqual(found.bytes, found.label === 'E1M2' ? a : b);
});

test('a save too big for the space says how big it is and changes nothing', async () => {
  const store = standIn();
  const saves = createSaveStore(relayOn(store), fast);
  const small = save(30000);
  await saves.storeManual(small, 'E1M1');
  const huge = noise(200000);
  const result = await saves.storeManual(huge, 'E1M2');
  assert.equal(result.ok, false);
  assert.match(result.reason, /KB/);
  assert.deepEqual((await saves.readManual()).bytes, small);
});

test('a save that fits alone but not beside the earlier one is refused plainly, and the earlier one stays', async () => {
  const store = standIn();
  const saves = createSaveStore(relayOn(store), fast);
  const big = noise(41000, 1);
  assert.deepEqual(await saves.storeManual(big, 'E1M1'), { ok: true });
  const again = await saves.storeManual(noise(41000, 1), 'E1M2');
  assert.equal(again.ok, false);
  assert.match(again.reason, /room|Nothing was changed/);
  assert.deepEqual((await saves.readManual()).bytes, big);
});

test('a save from other game data or another engine layout is refused with one clear sentence', async () => {
  const store = standIn();
  const saves = createSaveStore(relayOn(store), fast);
  await saves.storeManual(save(10000), 'E1M1');
  await saves.storeStart({ skill: 3, episode: 1, map: 2, carry: new Array(25).fill(0), label: 'E1M2' });
  for (const [key, field, value] of [[META_KEY, 'data', 'other'], [META_KEY, 'eng', ENGINE_SAVE_VERSION + 1], [START_KEY, 'data', 'other'], [START_KEY, 'eng', 0]]) {
    const row = store.rows.find((r) => r.key === key);
    const d = JSON.parse(row.text);
    const was = d[field];
    d[field] = value;
    row.text = JSON.stringify(d);
    if (key === META_KEY) {
      assert.deepEqual(await saves.readManual(), { incompatible: true });
      assert.equal((await saves.describeManual()).incompatible, true);
    } else {
      assert.equal((await saves.readStart()).incompatible, true);
    }
    d[field] = was;
    row.text = JSON.stringify(d);
  }
  assert.match(MISMATCH, /different version/);
  assert.equal(DATA_ID.length > 0, true);
});

test('a server with no store says so, and nothing is written', async () => {
  const relay = { ready: true, storeLimits: null };
  const saves = createSaveStore(relay, fast);
  assert.equal(saves.available, false);
  assert.match((await saves.storeStart({})).reason, /does not keep/);
  assert.match((await saves.storeManual(save(100), 'x')).reason, /does not keep/);
  assert.equal(await saves.readStart(), null);
  assert.equal(await saves.readManual(), null);
});

test('a busy server is asked again', async () => {
  const store = standIn();
  let refuse = 2;
  store.spend = () => refuse-- <= 0;
  const saves = createSaveStore(relayOn(store), fast);
  assert.deepEqual(await saves.storeStart({ skill: 3, episode: 1, map: 1, carry: [], label: 'E1M1' }), { ok: true });
});

test('pieces never carry more than the store allows in one value', async () => {
  const store = standIn();
  await createSaveStore(relayOn(store), fast).storeManual(save(50000), 'E1M1');
  for (const row of store.rows.filter((r) => r.key.startsWith('m.'))) assert.ok(Buffer.byteLength(row.text) <= 2048);
  assert.ok(PIECE_BYTES <= 1500);
});
