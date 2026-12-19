import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../src/consts.ts';
import { Grid } from '../src/grid.ts';
import { AwayClock, blankMember, freeSlot } from '../src/roster.ts';
import { TeamTally, idleColumns, riseEvery, coopWidth, fitsShared, pieceHolds } from '../src/teamplay.ts';

const team = () => ({ score: 0, lines: 0, level: 0, width: 14, rise: 0 });

test('a team clear scores, builds a combo and breaks it on a lock with no rows', () => {
  const t = new TeamTally(team());
  t.clear(1, false);
  assert.equal(t.team.score, 100);
  t.clear(2, false);
  assert.equal(t.team.score, 100 + 300 + 50);
  assert.equal(t.combo, 1);
  t.clear(0, false);
  assert.equal(t.combo, -1);
  t.clear(1, true);
  assert.equal(t.team.score, 450 + 100 + 2000);
});

test('a gravel row rises on a clock that shortens with the level and never with how fast the team plays', () => {
  const t = new TeamTally(team());
  let rises = 0;
  for (let i = 0; i < 600; i++) if (t.tick(0.1)) rises++;
  assert.equal(rises, Math.floor(60 / riseEvery(0)));
  assert.equal(t.team.rise, rises);
  assert.ok(riseEvery(5) < riseEvery(0));
  assert.equal(riseEvery(99), C.RISE_MIN, 'never quicker than the floor');
});

test('a lane whose player is out does not hold up a row', () => {
  const seated = [{ alive: true, away: false }, { alive: false, away: false }, { alive: true, away: true }];
  assert.deepEqual([...idleColumns(seated, 18)].sort((a, b) => a - b), [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
  assert.equal(idleColumns([{ alive: true, away: false }], 9).size, 0);
});

test('the shared board is four plus five a seat, up to 24', () => {
  assert.equal(coopWidth(1), 9);
  assert.equal(coopWidth(2), 14);
  assert.equal(coopWidth(4), 24);
  assert.equal(coopWidth(8), 24);
});

test('a placed piece must be inside the board and on free cells', () => {
  const g = new Grid(14);
  assert.ok(fitsShared(g, 2, [[1, 21], [2, 21], [3, 21], [4, 21]]));
  assert.ok(!fitsShared(g, 2, [[13, 21], [14, 21], [3, 21], [4, 21]]), 'past the right edge');
  assert.ok(!fitsShared(g, 9, [[1, 21]]), 'not a real shape');
  g.cells[21 * 14 + 1] = 3;
  assert.ok(!fitsShared(g, 2, [[1, 21], [2, 21], [3, 21], [4, 21]]), 'on a stone');
});

test('a falling piece holds exactly its own cells', () => {
  const p = { kind: 0, rot: 0, x: 3, y: 5 };
  assert.ok([[3, 5], [4, 5], [5, 5], [6, 5], [3, 6], [4, 6], [5, 6], [6, 6], [3, 4], [4, 4], [5, 4], [6, 4]].filter(([x, y]) => pieceHolds(p, x, y)).length === 4);
  assert.ok(!pieceHolds(p, 0, 0));
});

test('a seat number is the lowest free one, and -1 at a full table', () => {
  const m = (slot: number) => blankMember(`p${slot}`, 'x', slot, false, 0, false);
  assert.equal(freeSlot([m(0), m(2)]), 1);
  assert.equal(freeSlot(Array.from({ length: C.MAX_PLAYERS }, (_, i) => m(i))), -1);
});

test('an away player is out only after the grace period, and a departed one is forgotten', () => {
  const a = new AwayClock();
  a.start('x');
  a.start('gone');
  assert.deepEqual(a.tick(C.GRACE_S - 1, (id) => id === 'x'), []);
  assert.deepEqual(a.tick(2, (id) => id === 'x'), ['x']);
  a.stop('x');
  assert.deepEqual(a.tick(99, () => true), []);
});
