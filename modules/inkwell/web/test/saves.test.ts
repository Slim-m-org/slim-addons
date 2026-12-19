import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanSettings, DEFAULTS, type Settings } from '../src/prefs.ts';
import { Prefs } from '../../../../web-shared/src/prefs.ts';
import { addCareer, cleanCareer, emptyCareer, rank, Stats, type SharedStore } from '../src/stats.ts';

test('saved settings are clamped and unknown fields ignored', () => {
  assert.deepEqual(cleanSettings({ sfx: 9, music: -1, motion: false, color: 4, width: 2, evil: 1 }), { sfx: 1, music: 0, motion: false, color: 0xe5484d, width: 2 });
  assert.deepEqual(cleanSettings({ color: -1, width: 1.5, sfx: 'loud', custom: 'red' }), {});
  assert.deepEqual(cleanSettings({ color: 0x336699, width: 9, custom: 0x112233 }), { color: 0x336699, custom: 0x112233 });
  assert.deepEqual(cleanSettings(null), {});
});

function host() {
  const sent: Array<Partial<Settings>> = [];
  const applied: Array<Partial<Settings>> = [];
  const prefs = new Prefs<Settings>({ read: () => ({ ...DEFAULTS }), apply: (s) => applied.push(s), send: (v) => (sent.push(v), true) }, cleanSettings);
  return { prefs, sent, applied };
}

test('nothing is written until the server has answered, and a change before then wins', () => {
  const a = host();
  a.prefs.changed();
  a.prefs.flush();
  assert.equal(a.sent.length, 0);
  a.prefs.onSaved({ sfx: 0.1 });
  assert.equal(a.applied.length, 0);
  a.prefs.flush();
  assert.equal(a.sent.length, 1);
  const b = host();
  b.prefs.onSaved({ sfx: 0.1 });
  assert.deepEqual(b.applied, [{ sfx: 0.1 }]);
});

test('career numbers are checked, added, and the fastest is the smaller one', () => {
  assert.deepEqual(cleanCareer({ wins: -1, games: 'x', solved: 3.7, drawn: 1e12 }), { ...emptyCareer(), solved: 3, drawn: 1e9 });
  const sum = addCareer({ ...emptyCareer(), wins: 2, fastest: 90 }, { ...emptyCareer(), wins: 1, fastest: 40 });
  assert.equal(sum.wins, 3);
  assert.equal(sum.fastest, 40);
  assert.equal(addCareer({ ...emptyCareer(), fastest: 0 }, { ...emptyCareer(), fastest: 70 }).fastest, 70);
});

test('the leaderboard puts wins first, then points', () => {
  const rows = rank([{ ...emptyCareer(), name: 'a', me: false, wins: 1, points: 900 }, { ...emptyCareer(), name: 'b', me: false, wins: 2, points: 10 }, { ...emptyCareer(), name: 'c', me: true, wins: 1, points: 1000 }]);
  assert.deepEqual(rows.map((r) => r.name), ['b', 'c', 'a']);
});

test('stats are sent in a batch, kept when a send fails, and not sent without a store', async () => {
  let saved = emptyCareer();
  let fail = true;
  const store: SharedStore = {
    update: async (_k, change) => {
      if (fail) throw new Error('down');
      saved = change(saved) as typeof saved;
      return { value: saved };
    },
    list: async () => [],
  };
  const stats = new Stats(() => store);
  stats.solved(300, 123);
  stats.gameOver(true);
  assert.equal(await stats.flush(0, true), false);
  fail = false;
  stats.drawn(100, true);
  assert.equal(await stats.flush(1, true), true);
  assert.deepEqual([saved.solved, saved.wins, saved.games, saved.drawn, saved.points, saved.fastest], [1, 1, 1, 1, 400, 123]);
  assert.equal(await stats.flush(2, true), false);
  assert.equal(await new Stats(() => null).flush(0, true), false);
});
