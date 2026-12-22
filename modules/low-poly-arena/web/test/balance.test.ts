import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS } from '../src/combat.ts';
import { PRIMARIES, SECONDARIES } from '../src/loadout.ts';
import { chain, KIT, sim } from './balance.ts';
import { ttk } from './balancetable.ts';

const GUNS = KIT.filter((w) => !WEAPONS[w].melee);

test('every weapon that can be chosen kills in about a second with every shot landing, and none is far ahead', (t) => {
  // A blast that kills with one pull takes no time at all, so it is judged by test/shotgun.test.ts instead.
  // The crossbow is the one exception: its worth is the head shot that kills outright.
  const times = GUNS.filter((w) => WEAPONS[w].pellets === 1 && !WEAPONS[w].quiet).map((w) => ttk(w, 10, 'body'));
  for (const w of GUNS) t.diagnostic(`${WEAPONS[w].name.padEnd(16)} body ${ttk(w, 10, 'body').toFixed(2)} s, head ${ttk(w, 10, 'head').toFixed(2)} s`);
  assert.ok(Math.max(...times) < 1, 'the slowest still kills inside a second');
  assert.ok(Math.max(...times) / Math.min(...times) < 1.4, 'the spread between fastest and slowest stays small');
});

test('no choice is the best in every kind of fight', (t) => {
  const fights: Array<[string, (w: number) => number]> = [
    ['6 m moving', (w) => sim(w, 6, true, false)],
    ['15 m moving', (w) => sim(w, 15, true, false)],
    ['30 m aimed', (w) => sim(w, 30, false, true)],
    ['60 m aimed', (w) => sim(w, 60, false, true)],
    ['4 in a row at 8 m', (w) => chain(w, 8, true)],
    ['4 in a row at 20 m', (w) => chain(w, 20, true)],
  ];
  const wins = new Map<number, string[]>();
  for (const [name, run] of fights) {
    const rows = KIT.filter((w) => !WEAPONS[w].melee).map((w) => ({ w, s: run(w) }));
    const best = Math.min(...rows.map((r) => r.s));
    t.diagnostic(`${name.padEnd(20)} ${rows.map((r) => `${WEAPONS[r.w].name.split(' ').pop()} ${Number.isFinite(r.s) ? r.s.toFixed(2) : '-'}`).join('  ')}`);
    for (const r of rows) if (r.s <= best * 1.03) wins.set(r.w, [...(wins.get(r.w) ?? []), name]);
  }
  for (const [w, where] of wins) assert.ok(where.length < fights.length, `${WEAPONS[w].name} wins everywhere`);
  assert.ok(wins.size >= 3, 'at least three different weapons win somewhere');
});

test('the secondaries are not the primaries in disguise', () => {
  assert.ok(PRIMARIES.every((w) => !SECONDARIES.includes(w)));
  const reach = (w: number): number => WEAPONS[w].range;
  assert.ok(Math.max(...SECONDARIES.map(reach)) <= Math.max(...PRIMARIES.map(reach)));
});
