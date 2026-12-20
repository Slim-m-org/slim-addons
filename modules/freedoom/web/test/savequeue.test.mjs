// SPDX-License-Identifier: GPL-2.0-or-later
// The save store's write order, its reads before writes, its sweeps and two pages of one person, on the stand-in with the real budget.
import assert from 'node:assert/strict';
import test from 'node:test';
import { META_KEY, START_KEY } from '../src/saves.js';
import { createSaveStore } from '../src/savestore.js';
import { noise, storeRig } from './support/store.mjs';

const pieces = (n) => noise(n * 1460);
const entry = (map) => ({ skill: 4, episode: 1, map, carry: Array.from({ length: 25 }, (_, i) => i), label: `E1M${map}` });
const stored = (r, key) => {
  const row = r.store.rows.find((x) => x.key === key);
  return row ? JSON.parse(row.text) : null;
};

function rig(t, o) {
  const r = storeRig(o);
  t.after(() => r.close());
  return r;
}

test('every write of a page goes through one queue, one request at a time', async (t) => {
  const r = rig(t, { ms: 5 });
  const saves = createSaveStore(r.connect(), r.options);
  await saves.storeManual(pieces(4), 'E1M1');
  const all = [saves.storeStart(entry(2)), saves.storeManual(pieces(5), 'E1M2'), saves.storeStart(entry(3)), saves.deleteManual(), saves.storeManual(pieces(3), 'E1M3'), saves.storeStart(entry(4))];
  const results = await Promise.all(all);
  await saves.idle();
  assert.equal(r.seen.writesAtOnce, 1);
  assert.deepEqual(results.map((x) => x.ok || x.superseded === true), [true, true, true, true, true, true]);
  assert.equal(stored(r, START_KEY).label, 'E1M4');
  assert.equal((await saves.describeManual()).label, 'E1M3');
});

test('of several level starts the newest is the one that is kept, whatever the line does meanwhile', async (t) => {
  for (const cuts of [0, 1, 2, 4, 7]) {
    const r = rig(t, { ms: 5 });
    const saves = createSaveStore(r.connect(), { ...r.options, retryMs: 20 });
    await saves.storeStart(entry(1));
    let n = 0;
    r.fault((c) => (c.op === 'set' && c.key === START_KEY && n++ < cuts ? 'cut' : undefined));
    await Promise.all([2, 3, 4].map((map) => saves.storeStart(entry(map))));
    await saves.idle();
    r.clearFaults();
    assert.notEqual(stored(r, START_KEY).label, 'E1M2', `an older one never lands (${cuts} cuts)`);
    assert.notEqual(stored(r, START_KEY).label, 'E1M3', `an older one never lands (${cuts} cuts)`);
    if (saves.hasUnsent) assert.equal((await saves.flushUnsent()).entry.map, 4, 'what is kept for later is the newest');
    assert.equal(stored(r, START_KEY).label, 'E1M4', `the newest is what ends up kept (${cuts} cuts)`);
  }
});

test('a level start that could not be sent is replaced by a newer one, and only the newer one is written later', async (t) => {
  const r = rig(t);
  const relay = r.connect();
  const saves = createSaveStore(relay, r.options);
  relay.ready = false;
  await saves.storeStart(entry(2));
  await saves.storeStart(entry(3));
  assert.equal(saves.hasUnsent, true);
  relay.ready = true;
  relay.storeLimits = r.store.limits();
  const flushed = await saves.flushUnsent();
  assert.equal(flushed.ok, true);
  assert.equal(flushed.entry.map, 3);
  assert.equal(stored(r, START_KEY).label, 'E1M3');
  assert.equal(saves.hasUnsent, false);
});

test('an older level start that is still retrying gives way as soon as a newer one is asked for', async (t) => {
  const r = rig(t, { ms: 5 });
  const saves = createSaveStore(r.connect(), { ...r.options, retryMs: 20 });
  await saves.storeStart(entry(1));
  const sets = [];
  r.fault((c) => (c.op === 'set' && c.key === START_KEY ? void sets.push(c.n) : undefined));
  r.fault((c) => (c.op === 'set' && c.key === START_KEY && sets.length < 3 ? 'cut' : undefined));
  const older = saves.storeStart(entry(2));
  const newer = saves.storeStart(entry(3));
  const [a, b] = await Promise.all([older, newer]);
  assert.equal(a.superseded, true, 'the older one stood down');
  assert.equal(b.ok, true);
  assert.equal(stored(r, START_KEY).label, 'E1M3');
});

test('nothing is written to the level start before the stored one has been read on this connection', async (t) => {
  const r = rig(t);
  const first = createSaveStore(r.connect(), r.options);
  await first.storeStart(entry(6));
  const saves = createSaveStore(r.connect(), { ...r.options, retryMs: 20 });
  r.fault((c) => (c.op === 'get' && c.key === START_KEY ? 'cut' : undefined));
  const result = await saves.storeStart(entry(1));
  assert.equal(result.ok, false);
  assert.equal(r.calls.filter((c) => c.op === 'set' && c.key === START_KEY).length, 1, 'only the first page ever wrote it');
  assert.equal(stored(r, START_KEY).label, 'E1M6');
  assert.equal(saves.hasUnsent, true);
  r.clearFaults();
  assert.equal((await saves.flushUnsent()).ok, true);
  assert.equal(stored(r, START_KEY).label, 'E1M1');
  const reads = r.calls.filter((c) => c.key === START_KEY).map((c) => c.op);
  assert.ok(reads.indexOf('get', 1) < reads.lastIndexOf('set'), 'a read came before the write');
});

test('a stray piece is left alone the first time it is seen, whatever the clock says, and goes after a minute of this page watching it', async (t) => {
  const r = rig(t, { ms: 5 });
  const quick = { ...r.options, retryMs: 20 };
  const clocks = [Date.now() + 5 * 3_600_000, Date.now() - 5 * 3_600_000, 0, 9e15];
  for (const offset of clocks) {
    const other = createSaveStore(r.connect(), quick);
    const saves = createSaveStore(r.connect(), { ...quick, clock: () => Date.now() + (offset === 0 ? 0 : offset % 1e12) });
    await saves.storeManual(pieces(4), 'E1M1');
    const start = r.calls.length;
    r.fault((c) => (c.n >= start + 6 ? 'cut' : undefined));
    await other.storeManual(pieces(5), 'E1M2');
    r.clearFaults();
    const stray = r.pieceKeys().length - 4;
    assert.ok(stray > 0, 'the interrupted save left pieces');
    await saves.storeManual(pieces(4), 'E1M3');
    await saves.idle();
    assert.equal(r.pieceKeys().length, 4 + stray, `the stray survives its first sighting (clock ${offset})`);
    r.advance(61000);
    await saves.storeManual(pieces(4), 'E1M4');
    await saves.idle();
    assert.equal(r.pieceKeys().length, 4, `and goes once seen for a minute (clock ${offset})`);
    await saves.deleteManual();
    r.advance(61000);
    await saves.deleteManual();
    assert.equal(r.pieceKeys().length, 0);
  }
});

test('deleting the save sweeps by the same rule: its own pieces go, a young stray stays', async (t) => {
  const r = rig(t, { ms: 5 });
  const quick = { ...r.options, retryMs: 20 };
  const saves = createSaveStore(r.connect(), quick);
  const other = createSaveStore(r.connect(), quick);
  await saves.storeManual(pieces(4), 'E1M1');
  const start = r.calls.length;
  r.fault((c) => (c.n >= start + 6 ? 'cut' : undefined));
  await other.storeManual(pieces(5), 'E1M2');
  r.clearFaults();
  const stray = r.pieceKeys().length - 4;
  await saves.deleteManual();
  assert.equal(r.pieceKeys().length, stray, 'only the stray is left, and it is young');
  assert.equal(stored(r, META_KEY), null);
});

test('a piece taken by another page just before the meta is switched is written again, and the save is whole', async (t) => {
  const r = rig(t, { ms: 5 });
  const saves = createSaveStore(r.connect(), r.options);
  await saves.storeManual(pieces(3), 'E1M1');
  let taken = 0;
  r.fault((c) => {
    if (c.op !== 'keys' || taken) return undefined;
    const mine = r.pieceKeys().filter((k) => !stored(r, META_KEY) || !k.startsWith(`m.${stored(r, META_KEY).token}.`));
    if (mine.length < 6) return undefined;
    taken++;
    r.store.rows.splice(r.store.rows.findIndex((x) => x.key === mine[2]), 1);
    return undefined;
  });
  const bytes = pieces(6);
  assert.deepEqual(await saves.storeManual(bytes, 'E1M2'), { ok: true });
  assert.equal(taken, 1, 'a piece was taken');
  r.clearFaults();
  assert.deepEqual((await saves.readManual()).bytes, bytes);
});

test('a save that cannot be completed is not switched in, and the earlier save is untouched', async (t) => {
  const r = rig(t, { ms: 5 });
  const saves = createSaveStore(r.connect(), { ...r.options, retryMs: 20 });
  const earlier = pieces(3);
  await saves.storeManual(earlier, 'E1M1');
  r.fault((c) => {
    if (c.op !== 'keys') return undefined;
    for (const row of r.store.rows.filter((x) => x.key.startsWith('m.') && !x.key.startsWith(`m.${stored(r, META_KEY).token}.`))) r.store.rows.splice(r.store.rows.indexOf(row), 1);
    return undefined;
  });
  r.fault((c) => (c.op === 'set' && c.key !== META_KEY && c.key.startsWith('m.') && c.n % 2 === 0 ? 'cut' : undefined));
  const result = await saves.storeManual(pieces(6), 'E1M2');
  r.clearFaults();
  assert.equal(result.ok, false);
  r.advance(20000);
  const found = await saves.readManual();
  assert.deepEqual(found?.bytes, earlier, JSON.stringify(found && { ...found, bytes: found.bytes?.length }));
});

test('two pages of one person saving at different speeds and on different clocks always leave a readable save when one said it worked', async (t) => {
  const speeds = [3, 40, 150, 700];
  let runs = 0;
  for (const slowA of speeds) {
    for (const slowB of speeds) {
      for (const skew of [0, 90_000, -4_000_000]) {
        const r = rig(t, { ms: 5 });
        const a = createSaveStore(r.connect({ ms: slowA }), { ...r.options, retryMs: 25 });
        const b = createSaveStore(r.connect({ ms: slowB }), { ...r.options, retryMs: 25, clock: () => Date.now() + skew });
        const wrote = new Map();
        const save = async (page, size, label) => {
          const bytes = pieces(size);
          const result = await page.storeManual(bytes, label);
          if (result.ok) wrote.set(label, bytes);
          return result;
        };
        for (let round = 0; round < 4; round++) {
          const results = await Promise.all([save(a, 3 + round, `A${round}`), save(b, 5 - round, `B${round}`), a.storeStart(entry(1 + round)), b.storeStart(entry(5 - round))]);
          r.advance(30000 * (round + 1));
          if (results.slice(0, 2).some((x) => x.ok)) {
            const found = await a.readManual();
            assert.ok(found?.bytes, `readable after round ${round} (${slowA}, ${slowB}, ${skew}): ${JSON.stringify(found)}`);
            assert.deepEqual(found.bytes, wrote.get(found.label), `whole, from the page that said so (${slowA}, ${slowB}, ${skew})`);
            assert.deepEqual((await b.readManual()).bytes, found.bytes);
          }
        }
        await a.idle();
        await b.idle();
        const meta = stored(r, META_KEY);
        assert.ok(r.pieceKeys().every((k) => k.startsWith(`m.${meta.token}.`)) || r.pieceKeys().length <= 3 * meta.n, 'leftovers do not pile up');
        assert.ok(r.seen.writesAtOnce >= 1);
        runs++;
      }
    }
  }
  assert.equal(runs, 48);
});

test('a game begun without knowing what is stored never replaces progress that is further', async (t) => {
  const r = rig(t);
  await createSaveStore(r.connect(), r.options).storeStart(entry(6));
  const relay = r.connect();
  const saves = createSaveStore(relay, r.options);
  relay.ready = false;
  saves.guardStored(true);
  await saves.storeStart(entry(1));
  relay.ready = true;
  relay.storeLimits = r.store.limits();
  const flushed = await saves.flushUnsent();
  assert.equal(flushed.ok, false);
  assert.match(flushed.reason, /E1M6/);
  assert.equal(stored(r, START_KEY).label, 'E1M6');
  assert.equal(saves.hasUnsent, false);
  assert.equal((await saves.storeStart(entry(2))).ok, false, 'the next level of the same game does not either');
  assert.equal(stored(r, START_KEY).label, 'E1M6');
  assert.equal((await saves.storeStart(entry(7))).ok, true, 'a level past it is kept');
  assert.equal(stored(r, START_KEY).label, 'E1M7');
});

test('a new game the player agreed to replaces further progress, also when it is sent after a reconnect', async (t) => {
  const r = rig(t);
  const relay = r.connect();
  const saves = createSaveStore(relay, r.options);
  await saves.storeStart(entry(6));
  relay.ready = false;
  saves.guardStored(false);
  await saves.storeStart(entry(1));
  relay.ready = true;
  relay.epoch = (relay.epoch ?? 0) + 1;
  assert.equal((await saves.flushUnsent()).ok, true);
  assert.equal(stored(r, START_KEY).label, 'E1M1');
});
