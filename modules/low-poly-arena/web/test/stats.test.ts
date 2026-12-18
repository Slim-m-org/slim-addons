import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCareer, cleanCareer, emptyCareer, Stats, type Career, type SharedStore } from '../src/stats.ts';

class Fake implements SharedStore {
  rows = new Map<string, unknown>();
  fail = false;
  async update(_key: string, change: (old: unknown) => Career): Promise<{ value: Career }> {
    if (this.fail) throw new Error('down');
    const value = change(this.rows.get('me') ?? null);
    this.rows.set('me', value);
    return { value };
  }
  async list(): Promise<Array<{ value: unknown; name: string; mine: boolean }>> {
    return [...this.rows].map(([name, value]) => ({ name, value, mine: name === 'me' }));
  }
}

test('a session adds to the saved numbers instead of replacing them', async () => {
  const db = new Fake();
  db.rows.set('me', { ...emptyCareer(), kills: 10, longest: 90, streak: 2 });
  const s = new Stats(() => db);
  s.kill(false, true, 41.7);
  s.kill(true, false, 5);
  s.kill(false, false, 5);
  s.death();
  s.kill(false, false, 5);
  s.matchOver(true);
  s.played(125000);
  assert.ok(await s.flush(1, true));
  assert.deepEqual(db.rows.get('me'), { kills: 13, bots: 1, deaths: 1, heads: 1, wins: 1, matches: 1, minutes: 2, nights: 0, streak: 3, longest: 90, wave: 0 });
  assert.ok(!(await s.flush(2, true)), 'nothing is sent twice');
});

test('numbers survive a failed save and are not sent too often', async () => {
  const db = new Fake();
  const s = new Stats(() => db);
  s.kill(false, false, 3);
  db.fail = true;
  assert.ok(!(await s.flush(30000)));
  db.fail = false;
  assert.ok(!(await s.flush(31000)), 'too soon');
  assert.ok(await s.flush(60000));
  assert.equal((db.rows.get('me') as Career).kills, 1);
});

test('without shared storage nothing is lost or thrown, and there is no board', async () => {
  const s = new Stats(() => null);
  s.kill(false, false, 3);
  assert.ok(!(await s.flush(1, true)));
  assert.equal(await s.board(), null);
});

test('what other members wrote is cleaned, and the board is sorted', async () => {
  const db = new Fake();
  db.rows.set('a', { kills: 'lots', deaths: -4, wins: Infinity, heads: 2.9, extra: '<b>' });
  db.rows.set('b', { kills: 5 });
  db.rows.set('c', 'nonsense');
  db.rows.set('me', { kills: 9 });
  const rows = (await new Stats(() => db).board())!;
  assert.deepEqual(rows.map((r) => [r.name, r.kills]).slice(0, 2), [['me', 9], ['b', 5]]);
  assert.deepEqual(cleanCareer(db.rows.get('a')), { ...emptyCareer(), heads: 2 });
  assert.equal(addCareer(cleanCareer({ kills: 1e9 }), { ...emptyCareer(), kills: 5 }).kills, 1e9);
});
