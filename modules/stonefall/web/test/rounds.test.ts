import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../src/consts.ts';
import { levelAt, playedMatch, ranking, suddenRows, verdict } from '../src/rounds.ts';
import type { Member } from '../src/wire.ts';

const m = (slot: number, over: Partial<Member> = {}): Member => ({ id: `p${slot}`, slot, name: `P${slot}`, bot: false, level: 0, wins: 0, alive: true, place: 0, score: 0, lines: 0, sent: 0, late: false, away: false, fin: 0, who: '', ...over });

test('versus ends when one is left, and a draw when none are', () => {
  assert.equal(verdict(C.MODE_VERSUS, [m(0), m(1), m(2, { alive: false })], 5).over, false);
  assert.deepEqual(verdict(C.MODE_VERSUS, [m(0), m(1, { alive: false })], 5), { over: true, winner: 0 });
  assert.deepEqual(verdict(C.MODE_VERSUS, [m(0, { alive: false }), m(1, { alive: false })], 5), { over: true, winner: -1 });
});

test('somebody who joined late does not hold up a versus round', () => {
  assert.deepEqual(verdict(C.MODE_VERSUS, [m(0), m(1, { alive: false }), m(2, { late: true })], 5), { over: true, winner: 0 });
});

test('race goes to the first to forty, ties by who got there first', () => {
  assert.equal(verdict(C.MODE_RACE, [m(0, { lines: 39 }), m(1, { lines: 12 })], 30).over, false);
  assert.deepEqual(verdict(C.MODE_RACE, [m(0, { lines: 40, fin: 5200 }), m(1, { lines: 40, fin: 5100 })], 30), { over: true, winner: 1 });
});

test('timed ends after the clock once everyone has reported, or after a short wait', () => {
  const ms = [m(0, { score: 900 }), m(1, { score: 1200 })];
  assert.equal(verdict(C.MODE_TIMED, ms, C.TIMED_SECONDS - 1).over, false);
  assert.equal(verdict(C.MODE_TIMED, ms, C.TIMED_SECONDS + 0.2).over, false, 'still waiting for the final scores');
  assert.deepEqual(verdict(C.MODE_TIMED, [m(0, { score: 900, fin: 1 }), m(1, { score: 1200, fin: 1 })], C.TIMED_SECONDS + 0.2), { over: true, winner: 1 });
  assert.equal(verdict(C.MODE_TIMED, ms, C.TIMED_SECONDS + 2).over, true);
  assert.equal(verdict(C.MODE_TIMED, [m(0, { score: 5, fin: 1 }), m(1, { score: 5, fin: 1 })], C.TIMED_SECONDS + 2).winner, -1, 'a tie has no winner');
});

test('co-op ends when every lane is out', () => {
  assert.equal(verdict(C.MODE_COOP, [m(0), m(1, { alive: false })], 50).over, false);
  assert.equal(verdict(C.MODE_COOP, [m(0, { alive: false }), m(1, { alive: false })], 50).over, true);
});

test('the results order follows the mode', () => {
  const vs = ranking(C.MODE_VERSUS, [m(0, { wins: 1 }), m(1, { wins: 3 })]);
  assert.deepEqual(vs.map((x) => x.slot), [1, 0]);
  const race = ranking(C.MODE_RACE, [m(0, { lines: 30 }), m(1, { lines: 40, fin: 9000 }), m(2, { lines: 40, fin: 8000 })]);
  assert.deepEqual(race.map((x) => x.slot), [2, 1, 0]);
  const timed = ranking(C.MODE_TIMED, [m(0, { score: 10 }), m(1, { score: 30 })]);
  assert.deepEqual(timed.map((x) => x.slot), [1, 0]);
});

test('versus gets faster with the clock up to a cap, and co-op with the team rows', () => {
  assert.equal(levelAt(C.MODE_VERSUS, 0, 0), 0);
  assert.equal(levelAt(C.MODE_VERSUS, 65, 0), 2);
  assert.equal(levelAt(C.MODE_VERSUS, 9999, 0), 15);
  assert.equal(levelAt(C.MODE_COOP, 100, 24, 9), 6, 'one seat: a level per four rows');
  assert.equal(levelAt(C.MODE_COOP, 100, 24, 24), 1, 'four seats ask for more rows');
  assert.equal(levelAt(C.MODE_COOP, 100, 9999, 24), C.COOP_MAX_LEVEL);
});

test('a tie breaks by rows sent: a draw only when that is level too', () => {
  const dead = { alive: false, place: 1 };
  assert.deepEqual(verdict(C.MODE_VERSUS, [m(0, { ...dead, sent: 6 }), m(1, { ...dead, sent: 2 })], 5), { over: true, winner: 0 });
  assert.deepEqual(verdict(C.MODE_VERSUS, [m(0, { ...dead, sent: 4 }), m(1, { ...dead, sent: 4 })], 5), { over: true, winner: -1 });
  const timed = (a: number, b: number) => verdict(C.MODE_TIMED, [m(0, { score: 900, sent: a, fin: 1 }), m(1, { score: 900, sent: b, fin: 1 })], C.TIMED_SECONDS + 2);
  assert.equal(timed(3, 8).winner, 1);
  assert.equal(timed(5, 5).winner, -1);
});

test('sudden death grows with the time past the limit', () => {
  assert.equal(suddenRows(C.SUDDEN_AT), 1);
  assert.equal(suddenRows(C.SUDDEN_AT + 95), 4);
  assert.equal(suddenRows(10), 1);
});

test('a match counts only for a seated player whose own quarry ran', () => {
  assert.equal(playedMatch(m(0), true), true);
  assert.equal(playedMatch(m(0), false), false, 'joined at the results screen');
  assert.equal(playedMatch(m(1, { late: true }), true), false);
  assert.equal(playedMatch(undefined, true), false);
});
