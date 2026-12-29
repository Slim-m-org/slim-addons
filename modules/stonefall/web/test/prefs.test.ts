import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import * as C from '../src/consts.ts';
import { DEFAULT_KEYS } from '../src/input.ts';
import { PrefsStore, cleanBest, cleanPrefs, cleanStats, plausible } from '../src/prefs.ts';
import type { StoreApi } from '../src/prefs.ts';

// A load or a save left unanswered starts timers that would otherwise keep the run alive.
mock.timers.enable({ apis: ['setTimeout'] });

function fake(initial: Record<string, unknown> = {}): { api: StoreApi; saved: Record<string, unknown>; board: Record<string, unknown> } {
  const saved: Record<string, unknown> = { ...initial };
  const board: Record<string, unknown> = {};
  const api: StoreApi = {
    limits: { shared: true },
    get: async (k) => ({ value: saved[k] ?? null, version: 1 }),
    set: async (k, v) => { saved[k] = v; return 2; },
    shared: {
      get: async (k) => ({ value: board[k] ?? null, version: 1 }),
      update: async (k, change) => { board[k] = change(board[k] ?? null); return { value: board[k], version: 2 }; },
      list: async () => [],
    },
  };
  return { api, saved, board };
}

test('saved settings are checked field by field and clamped', () => {
  const p = cleanPrefs({ sfx: 7, music: 'loud', das: -4, ghost: 'yes', theme: 'neon', keys: { left: ['KeyJ'], hard: 5, nonsense: ['KeyZ'] } });
  assert.equal(p.sfx, 1);
  assert.equal('music' in p, false);
  assert.equal(p.das, 40);
  assert.equal('ghost' in p, false);
  assert.equal('theme' in p, false);
  assert.deepEqual(p.keys!.left, ['KeyJ']);
  assert.deepEqual(p.keys!.hard, DEFAULT_KEYS.hard);
  assert.equal(cleanStats('x').rounds, 0);
  assert.equal(cleanBest({ race: 51234.7 }).race, 51234);
});

test('what the server returns is loaded, and nothing is written until it has answered', async () => {
  const { api, saved } = fake({ prefs: { sfx: 0.2 }, stats: { lines: 12 } });
  await api.shared.update('best', () => ({ coop: 900 }));
  const p = new PrefsStore(() => undefined);
  p.set({ shake: 0.5 });
  await p.flush();
  assert.deepEqual(saved.prefs, { sfx: 0.2 }, 'a slow answer is never overwritten with defaults');
  await p.attach(api);
  assert.equal(p.prefs.shake, 0.5, 'a change made before the answer is newer');
  assert.equal(p.prefs.sfx, 0.2, 'what was not changed comes from the saved copy');
  assert.equal(p.stats.lines, 12);
  assert.equal(p.best.coop, 900);
  await p.flush();
  assert.equal((saved['prefs'] as unknown as { shake: number }).shake, 0.5);
});

test('a better time goes to the space board and a worse one does not', async () => {
  const { api, board } = fake();
  const p = new PrefsStore(() => undefined);
  await p.attach(api);
  await p.record(C.MODE_RACE, 61000, true);
  assert.equal((board.best as { race: number }).race, 61000);
  await p.record(C.MODE_RACE, 70000, true);
  assert.equal((board.best as { race: number }).race, 61000);
  await p.record(C.MODE_RACE, 59000, true);
  assert.equal((board.best as { race: number }).race, 59000);
  await p.record(C.MODE_TIMED, 3000, true);
  await p.record(C.MODE_TIMED, 2000, true);
  assert.equal((board.best as { timed: number }).timed, 3000);
  await p.record(C.MODE_VERSUS, 0, true);
  await p.record(C.MODE_VERSUS, 0, false);
  assert.deepEqual([(board.best as { wins: number }).wins, (board.best as { matches: number }).matches], [1, 2]);
});

test('the page keeps working when the store is not there', async () => {
  const p = new PrefsStore(() => undefined);
  await p.attach({ ...fake().api, get: async () => { throw new Error('unavailable'); } });
  p.set({ sfx: 0.1 });
  await p.record(C.MODE_COOP, 500, false);
  assert.equal(p.prefs.sfx, 0.1);
});

test('the board drops results no real game could produce', () => {
  const base = { race: 90000, timed: 40000, coop: 30000, wins: 2, matches: 5 };
  assert.deepEqual(plausible(base), base);
  assert.equal(plausible({ ...base, race: 900 }).race, 0, 'forty rows in under a second');
  assert.equal(plausible({ ...base, timed: 99999999 }).timed, 0);
  assert.equal(plausible({ ...base, coop: 99999999 }).coop, 0);
  assert.equal(plausible({ ...base, wins: 50 }).wins, 5, 'more wins than matches');
});

test('a fast real race stays on the board, and whole-number nonsense does not', () => {
  const base = { race: 90000, timed: 40000, coop: 30000, wins: 2, matches: 5 };
  assert.equal(plausible({ ...base, race: 14000 }).race, 14000, 'a very quick real run');
  for (const bad of [1, 11999, 3600001, 1e15]) assert.equal(cleanBest({ ...base, race: bad }).race === 0 ? 0 : plausible(cleanBest({ ...base, race: bad })).race, 0, String(bad));
});

test('a reconnect before the save went out keeps the totals just counted', async () => {
  const { api } = fake({ stats: { rounds: 4 } });
  const p = new PrefsStore(() => undefined);
  await p.attach(api);
  p.addStats({ rounds: 1 });
  await p.attach(api);
  assert.equal(p.stats.rounds, 5);
});

test('a match counted before the saved totals arrived is added to them, never written over them', async () => {
  const { api, saved } = fake({ stats: { matches: 200, lines: 9000 } });
  const broken: StoreApi = { ...api, get: async () => { throw new Error('unavailable'); } };
  const p = new PrefsStore(() => undefined);
  await p.attach(broken);
  p.addStats({ matches: 1, lines: 20 });
  await p.attach(api);
  await p.flush();
  assert.deepEqual([p.stats.matches, p.stats.lines], [201, 9020]);
  assert.equal((saved.stats as { matches: number }).matches, 201);
  await p.attach(api);
  assert.equal(p.stats.matches, 201, 'and it is added only once');
});

test('totals whose save failed are still added to what the server has later', async () => {
  const { api, saved } = fake({ stats: { matches: 5 } });
  let down = false;
  const p = new PrefsStore(() => undefined);
  const shaky: StoreApi = { ...api, set: async (k, v) => { if (down) throw new Error('offline'); return api.set(k, v); } };
  await p.attach(shaky);
  down = true;
  p.addStats({ matches: 1 });
  await p.flush();
  down = false;
  saved.stats = { matches: 9 };
  await p.attach(shaky);
  await p.flush();
  assert.equal((saved.stats as { matches: number }).matches, 10);
});
