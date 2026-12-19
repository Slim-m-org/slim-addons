import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCareer, cleanCareer, emptyCareer, Stats, type CareerStore } from '../src/career.ts';
import { cleanSettings, DEFAULTS, Prefs, type KeyValue, type Settings } from '../src/prefs.ts';

test('saved settings are checked one field at a time', () => {
  assert.deepEqual(cleanSettings(null), {});
  assert.deepEqual(cleanSettings({ fx: 9, music: -3, quality: 7, color: 99, shake: 'yes', mph: true, steer: 1.2 }), { fx: 1, music: 0, steer: 1.2, mph: true });
  assert.deepEqual(cleanSettings({ quality: 3, color: 4, shake: false }), { quality: 3, color: 4, shake: false });
  assert.deepEqual(cleanSettings({ fx: NaN }), {});
});

function memory(saved: unknown): KeyValue & { writes: unknown[] } {
  const writes: unknown[] = [];
  return {
    writes,
    get: async () => ({ value: saved }),
    set: async (_k, v) => { writes.push(v); },
  };
}

test('nothing is written before the saved copy has been read, then changes are saved', async () => {
  const kv = memory({ fx: 0.3, quality: 1 });
  const live: Settings = { ...DEFAULTS };
  const prefs = new Prefs(() => kv, () => live, (s) => Object.assign(live, s));
  live.fx = 0.99;
  prefs.changed();
  assert.equal(await prefs.save(), false, 'not ready yet');
  assert.equal(kv.writes.length, 0);
  await prefs.load();
  assert.equal(live.fx, 0.99, 'a change made first is newer than the saved copy');
  assert.equal(await prefs.save(), true);
  assert.equal(kv.writes.length, 1);
});

test('the saved copy is applied when nothing was changed meanwhile', async () => {
  const kv = memory({ fx: 0.3, quality: 1 });
  const live: Settings = { ...DEFAULTS };
  const prefs = new Prefs(() => kv, () => live, (s) => Object.assign(live, s));
  await prefs.load();
  assert.equal(live.fx, 0.3);
  assert.equal(live.quality, 1);
});

test('a server without a store is left alone', async () => {
  const live: Settings = { ...DEFAULTS };
  const prefs = new Prefs(() => null, () => live, () => undefined);
  await prefs.load();
  assert.equal(await prefs.save(), false);
});

test('career totals are checked and added up', () => {
  const clean = cleanCareer({ races: 3, wins: -1, laps: 'x', best: [91000, 99, null], minutes: 1e15 });
  assert.equal(clean.races, 3);
  assert.equal(clean.wins, 0);
  assert.equal(clean.laps, 0);
  assert.deepEqual(clean.best, [91000, -1, -1]);
  assert.ok(clean.minutes <= 1e9);
  const a = { ...emptyCareer(), races: 2, wins: 1, best: [80000, -1] };
  const b = { ...emptyCareer(), races: 1, best: [79000, 60000] };
  const sum = addCareer(a, b);
  assert.equal(sum.races, 3);
  assert.deepEqual(sum.best, [79000, 60000]);
  assert.deepEqual(addCareer(sum, { ...emptyCareer(), best: [90000, 70000] }).best, [79000, 60000], 'a slower lap never replaces a best');
});

test('stats are sent in batches and kept when a send fails', async () => {
  let stored: unknown = null;
  let failing = false;
  const sharedWrites: Array<[string, unknown]> = [];
  const store: CareerStore = {
    update: async (_k, change) => {
      if (failing) throw new Error('down');
      stored = change(stored);
      return { value: stored };
    },
    shared: {
      set: async (k, v) => { sharedWrites.push([k, v]); },
      list: async () => [
        { key: 'best/0', value: { ms: 70000 }, name: 'Bea', mine: false },
        { key: 'best/0', value: { ms: 65000 }, name: 'Ada', mine: true },
        { key: 'best/0', value: { ms: -5 }, name: 'Cheat', mine: false },
      ],
    },
  };
  const stats = new Stats(() => store);
  stats.lap(0, 66000);
  stats.raceDone(1, 200000);
  failing = true;
  assert.equal(await stats.flush(100000, true), false);
  assert.equal(stats.pending(), true, 'kept for the next try');
  failing = false;
  assert.equal(await stats.flush(200000, true), true);
  assert.equal(stats.total.wins, 1);
  assert.deepEqual(sharedWrites, [['best/0', { ms: 66000 }]]);
  assert.equal(await stats.flush(200001), false, 'nothing left to send');
  const rows = await stats.records(0);
  assert.deepEqual(rows.map((r) => r.name), ['Ada', 'Bea']);
});
