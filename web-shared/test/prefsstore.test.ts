import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { PrefsStore } from '../src/prefsstore.ts';

interface P { sfx: number; music: number }
interface S { games: number; wins: number }

class Totals extends PrefsStore<P, S> {
  addGame(won: boolean): void {
    this.count((s) => ({ games: s.games + 1, wins: s.wins + (won ? 1 : 0) }));
  }
}

const SAVED = { v: 1, p: { sfx: 0.2, music: 0 }, t: { games: 40, wins: 12 } };

function rig(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const saved: unknown[] = [];
  let answer = (): void => undefined;
  let changes = 0;
  const store = new Totals(() => changes++, { sfx: 0.8, music: 0.5 }, { games: 0, wins: 0 }, (raw) => {
    const o = (raw ?? {}) as { p?: Partial<P>; t?: Partial<S> };
    return { prefs: o.p ?? {}, stats: o.t ?? {} };
  });
  void store.attach({ load: (done) => { answer = () => done({ ok: true, value: SAVED }); }, save: (d, done) => { saved.push(d); done(true); } });
  return { store, saved, answer: () => answer(), changes: () => changes, tick: (ms: number) => t.mock.timers.tick(ms) };
}

test('what was saved is read as it is and nothing is written back', (t) => {
  const r = rig(t);
  r.answer();
  assert.deepEqual([r.store.prefs, r.store.stats], [SAVED.p, SAVED.t]);
  r.tick(60000);
  assert.deepEqual(r.saved, []);
});

test('a setting changed and a game counted before the answer are added to what was saved', (t) => {
  const r = rig(t);
  r.store.set({ sfx: 0.9 });
  r.store.addGame(true);
  r.tick(5000);
  assert.deepEqual(r.saved, []);
  r.answer();
  r.tick(1);
  assert.deepEqual(r.saved, [{ v: 1, p: { sfx: 0.9, music: 0 }, t: { games: 41, wins: 13 } }]);
  assert.ok(r.changes() > 0 && r.store.loaded);
});
