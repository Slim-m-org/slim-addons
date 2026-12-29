import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createSettingsSync, type SettingsOptions, type SettingsStorage, type Loaded } from '../src/settingssync.ts';

const DEFAULTS = { volume: 0.8, skill: 3, keys: { left: 'A', right: 'D' } };
const SAVED = { volume: 0.3, skill: 5, keys: { left: 'J', right: 'L' } };
const settle = () => new Promise<void>((r) => { setImmediate(r); });
type Settings = typeof DEFAULTS;
const clean = (v: unknown) => v as Partial<Settings>;

// A storage that answers when the test says so, or never.
function rig(t: TestContext, { held = SAVED, ...extra }: Partial<SettingsOptions<Settings>> & { held?: Settings | null } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const state = { held: held as unknown, mode: 'answer', accept: true, loads: [] as Array<(a: Loaded) => void>, saves: [] as unknown[], applied: [] as Settings[], told: 0 };
  const storage: SettingsStorage = {
    load(done) {
      state.loads.push(done);
      if (state.mode === 'answer') done({ ok: true, value: state.held });
      if (state.mode === 'fail') done({ ok: false });
    },
    save(value, done) {
      state.saves.push(value);
      if (state.accept) state.held = value;
      done(state.accept);
    },
  };
  const sync = createSettingsSync<Settings>({ storage, start: DEFAULTS, clean, apply: (s) => state.applied.push(s), refused: () => state.told++, ...extra });
  const wait = async (ms: number) => {
    for (let i = 0; i < ms; i += 500) {
      t.mock.timers.tick(500);
      await settle();
    }
  };
  return { state, sync, wait };
}

test('what was saved is taken over the start values', (t) => {
  const { sync, state } = rig(t);
  sync.connected();
  assert.deepEqual(sync.value, SAVED);
  assert.deepEqual(state.applied, [SAVED]);
});

test('a change made before the answer is laid over it, and only that value wins', async (t) => {
  const { sync, state, wait } = rig(t);
  sync.change({ volume: 0.9 });
  await wait(5000);
  assert.deepEqual(state.saves, [], 'nothing is written while the saved value is unknown');
  sync.connected();
  await wait(2000);
  assert.deepEqual(state.held, { ...SAVED, volume: 0.9 });
});

test('a load that fails is tried again and never followed by a write of the start values', async (t) => {
  const { sync, state, wait } = rig(t);
  state.mode = 'fail';
  sync.connected();
  sync.change({ skill: 1 });
  await wait(20000);
  assert.ok(state.loads.length >= 3, 'it tries again');
  assert.deepEqual(state.saves, []);
  state.mode = 'answer';
  await wait(40000);
  assert.deepEqual(state.held, { ...SAVED, skill: 1 });
});

test('a load that never answers is given up and asked again, and a late answer counts for nothing', async (t) => {
  const { sync, state, wait } = rig(t);
  state.mode = 'silent';
  sync.connected();
  sync.change({ skill: 1 });
  await wait(14000);
  assert.ok(state.loads.length >= 2, 'asked again');
  assert.deepEqual(state.saves, []);
  state.loads[0]({ ok: true, value: null });
  assert.equal(sync.loaded, false);
  state.mode = 'answer';
  await wait(60000);
  assert.deepEqual(state.held, { ...SAVED, skill: 1 });
});

test('nothing saved is an answer: the first change saves the start values with it', async (t) => {
  const { sync, state, wait } = rig(t, { held: null });
  sync.connected();
  assert.deepEqual(state.saves, []);
  sync.change({ volume: 0.5 });
  await wait(2000);
  assert.deepEqual(state.held, { ...DEFAULTS, volume: 0.5 });
});

test('a refused save is tried again, told once, and keeps the changes made meanwhile', async (t) => {
  const { sync, state, wait } = rig(t);
  sync.connected();
  state.accept = false;
  sync.change({ volume: 0.5 });
  await wait(60000);
  assert.ok(state.saves.length >= 4);
  assert.equal(state.told, 1);
  assert.equal(sync.pending, true);
  state.accept = true;
  sync.change({ skill: 2 });
  await wait(2000);
  assert.equal(sync.pending, false);
  assert.deepEqual(state.held, { ...SAVED, volume: 0.5, skill: 2 });
});

test('a set of keys is one value', async (t) => {
  const { sync, state, wait } = rig(t);
  sync.change({ keys: { left: 'Q', right: 'D' } });
  sync.connected();
  await wait(2000);
  assert.deepEqual((state.held as Settings).keys, { left: 'Q', right: 'D' });
  assert.equal((state.held as Settings).volume, SAVED.volume);
});

test('a page that edits its own settings has only what it changed written', async (t) => {
  const mine = { ...DEFAULTS };
  const { sync, state, wait } = rig(t, { start: undefined, read: () => mine, apply: (s) => Object.assign(mine, s) });
  mine.skill = 1;
  sync.changed();
  sync.connected();
  await wait(2000);
  assert.deepEqual(state.held, { ...SAVED, skill: 1 });
  assert.deepEqual(mine, state.held);
});

test('a later connection takes what another device saved, under what is still unsent here', async (t) => {
  const { sync, state, wait } = rig(t);
  sync.connected();
  sync.change({ volume: 0.5 });
  state.held = { ...SAVED, skill: 4 };
  sync.connected();
  await wait(2000);
  assert.deepEqual(state.held, { ...SAVED, skill: 4, volume: 0.5 });
});

test('flush sends at once, and also while an earlier save is still out', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const sent: Settings[] = [];
  const sync = createSettingsSync<Settings>({ storage: { load: (done) => done({ ok: true, value: null }), save: (v) => sent.push(v as Settings) }, start: DEFAULTS, clean });
  sync.connected();
  sync.change({ volume: 0.1 });
  sync.flush();
  sync.change({ volume: 0.2 });
  sync.flush();
  sync.flush();
  assert.deepEqual(sent.map((s) => s.volume), [0.1, 0.2]);
});

test('dragging a slider saves once, with the last value', async (t) => {
  const { sync, state, wait } = rig(t);
  sync.connected();
  for (const volume of [0.7, 0.6, 0.5]) {
    sync.change({ volume });
    await wait(500);
  }
  await wait(5000);
  assert.deepEqual(state.saves, [{ ...SAVED, volume: 0.5 }]);
});

test('of two saves without an answer, the one that arrived is not replayed and the later one still is', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let held: unknown = { count: 40 };
  const answers: Array<(ok: boolean) => void> = [];
  const sync = createSettingsSync<{ count: number }>({
    storage: { load: (done) => done({ ok: true, value: held }), save: (_, done) => { answers.push(done); } },
    start: { count: 0 },
    clean: (v) => v as { count: number },
  });
  sync.connected();
  sync.update((s) => ({ count: s.count + 1 }));
  sync.flush();
  sync.update((s) => ({ count: s.count + 1 }));
  sync.flush();
  held = { count: 41 };
  for (const answer of answers) answer(false);
  sync.connected();
  assert.equal(sync.value.count, 42);
  held = { count: 42 };
  sync.connected();
  assert.equal(sync.value.count, 42);
  assert.equal(sync.pending, false);
});

test('what only moves forward is not pulled back by a page that knew less', (t) => {
  const { sync } = rig(t, { held: { ...SAVED, skill: 7 }, onlyUp: ['skill'] });
  sync.change({ skill: 4 });
  sync.connected();
  assert.equal(sync.value.skill, 7);
});
