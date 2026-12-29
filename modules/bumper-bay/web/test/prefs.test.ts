import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PREFS, PrefsStore, clean } from '../src/prefs.ts';

// A load or a save left unanswered starts timers that would otherwise keep the run alive.
mock.timers.enable({ apis: ['setTimeout'] });

function rig() {
  const saves: unknown[] = [];
  let loads = 0;
  let changes = 0;
  let answer = (_value: unknown): void => undefined;
  const store = new PrefsStore(() => changes++);
  void store.attach({
    load: (done) => { loads++; answer = (value) => done({ ok: true, value }); },
    save: (d, done) => { saves.push(d); done(true); },
  });
  return { store, saves, answer: (value: unknown) => answer(value), loads: () => loads, changes: () => changes };
}

test('whatever the server hands back is checked field by field', () => {
  assert.deepEqual(clean(null), { prefs: {}, stats: {} });
  assert.deepEqual(clean('x'), { prefs: {}, stats: {} });
  const got = clean({ v: 9, p: { sfx: 4, music: -2, shake: 'a' }, t: { matches: 3.9, wins: -1, kos: 'x', falls: 1e12 } });
  assert.equal(got.prefs.sfx, 1);
  assert.equal(got.prefs.music, 0);
  assert.equal(got.prefs.shake, undefined);
  assert.equal(got.stats.matches, 3);
  assert.equal(got.stats.wins, 0);
  assert.equal(got.stats.kos, undefined);
  assert.equal(got.stats.falls, 1e7);
});

test('it asks for the saved copy and writes nothing before the answer', async () => {
  const r = rig();
  assert.equal(r.loads(), 1);
  r.store.set({ sfx: 0.2 });
  r.store.flush();
  assert.equal(r.saves.length, 0);
});

test('a saved copy is taken over the defaults, but a change made while waiting wins', () => {
  const r = rig();
  r.store.set({ sfx: 0.1 });
  r.answer({ v: 1, p: { sfx: 0.9, music: 0.3 }, t: { matches: 4 } });
  assert.equal(r.store.prefs.sfx, 0.1);
  assert.equal(r.store.stats.matches, 4);
  const fresh = rig();
  fresh.answer({ v: 1, p: { sfx: 0.9, music: 0.3 }, t: { matches: 4 } });
  assert.equal(fresh.store.prefs.sfx, 0.9);
  assert.equal(fresh.store.prefs.music, 0.3);
  assert.equal(fresh.store.prefs.shake, DEFAULT_PREFS.shake);
});

test('after loading, changes are saved once, in a small value', async () => {
  const r = rig();
  r.answer(null);
  r.store.set({ music: 0.25 });
  r.store.addMatch({ matches: 1, wins: 1, kos: 4 });
  r.store.flush();
  assert.equal(r.saves.length, 1);
  const text = JSON.stringify(r.saves[0]);
  assert.ok(text.length < 300);
  assert.ok(text.includes('"music":0.25') && text.includes('"matches":1'));
  r.store.flush();
  assert.equal(r.saves.length, 1);
});

test('stats add up across matches', () => {
  const r = rig();
  r.answer({ v: 1, t: { matches: 2, wins: 1 } });
  r.store.addMatch({ matches: 1, wins: 1, rounds: 5 });
  assert.deepEqual({ ...r.store.stats }, { matches: 3, wins: 2, rounds: 5, kos: 0, falls: 0 });
});
