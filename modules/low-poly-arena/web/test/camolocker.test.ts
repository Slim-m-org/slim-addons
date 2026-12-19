import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_MS, cleanCamoSave } from '../src/camo.ts';
import { CamoLocker, type OwnStore } from '../src/camolocker.ts';
import { Stats, type SharedStore } from '../src/stats.ts';

// A stand-in for the Space's storage: one value, replaced as a whole, with the same read-then-write shape.
function memory(first: unknown = null): OwnStore & { value: unknown; writes: number } {
  const m = {
    value: first,
    writes: 0,
    get: async () => ({ value: m.value }),
    update: async (_key: string, change: (old: unknown) => unknown) => {
      m.value = change(m.value);
      m.writes++;
      return { value: m.value };
    },
  };
  return m;
}

test('a locker answers offline until the storage has been read', async () => {
  const store = memory();
  const locker = new CamoLocker(() => store, () => undefined);
  assert.equal(await locker.open(DAY_MS, () => 0), 'offline');
  await locker.load();
  const got = await locker.open(DAY_MS, () => 0);
  assert.ok(typeof got === 'object' && got.won === 13 && !got.repeat);
});

test('opening a crate saves the camo as won and picked, and a second one the same day is refused', async () => {
  const store = memory();
  const locker = new CamoLocker(() => store, () => undefined);
  await locker.load();
  await locker.open(3 * DAY_MS, () => 0);
  assert.deepEqual(cleanCamoSave(store.value), { own: 1, day: 3, sel: 13 });
  assert.equal(await locker.open(3 * DAY_MS + 1000, () => 0), 'taken');
  assert.equal(store.writes, 1);
});

test('a crate opened on another device first is not opened twice', async () => {
  const store = memory();
  const mine = new CamoLocker(() => store, () => undefined);
  const other = new CamoLocker(() => store, () => undefined);
  await mine.load();
  await other.load();
  await other.open(5 * DAY_MS, () => 0);
  assert.equal(await mine.open(5 * DAY_MS, () => 0.5), 'taken');
  assert.equal(mine.state.own, 1, 'and it learned what the other device won');
});

test('a camo can only be picked once it is earned, and a pick that is no longer earned is not worn', async () => {
  const store = memory({ own: 0, day: -1, sel: 4 });
  const locker = new CamoLocker(() => store, () => undefined);
  await locker.load();
  assert.equal(locker.effective(50), 0);
  assert.equal(locker.effective(120), 4);
  assert.ok(!locker.pick(5, 100));
  assert.ok(locker.pick(5, 250));
  assert.equal(cleanCamoSave(store.value).sel, 5);
  assert.ok(!locker.pick(13, 1e9), 'a crate camo is not earned by kills');
});

test('a failing storage leaves the locker unloaded and ensure asks again later', async () => {
  let calls = 0;
  const broken: OwnStore = { get: async () => { calls++; throw new Error('down'); }, update: async () => { throw new Error('down'); } };
  const locker = new CamoLocker(() => broken, () => undefined);
  locker.ensure(0);
  await Promise.resolve();
  locker.ensure(1000);
  assert.equal(calls, 1, 'not again at once');
  locker.ensure(4000);
  assert.equal(calls, 2);
  assert.ok(!locker.loaded);
});

test('lifetime kills add the unsent ones to what the server holds', async () => {
  let held: unknown = null;
  const shared: SharedStore = {
    update: async (_k, change) => ({ value: (held = change(held) as never) as never }),
    list: async () => [{ value: held, name: 'Ada', mine: true }],
  };
  const stats = new Stats(() => shared);
  stats.kill(false, false, 0);
  stats.kill(true, false, 0);
  assert.equal(stats.lifetime().kills, 1);
  await stats.flush(1e6, true);
  stats.kill(false, false, 0);
  assert.equal(stats.lifetime().kills, 2);
  assert.ok(!stats.synced);
  await stats.board();
  assert.ok(stats.synced);
  assert.equal(stats.lifetime().kills, 2);
});
