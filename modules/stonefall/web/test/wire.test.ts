import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../src/consts.ts';
import {
  DEFAULT_SETTINGS, PH_PLAYING, cleanName, decodeBoard, decodeCmd, decodeCoop, decodeLock, decodeState, encodeBoard, encodeCoop, encodeLock, encodeState,
} from '../src/wire.ts';
import type { BoardMsg, Member, StateMsg } from '../src/wire.ts';

const member = (slot: number, over: Partial<Member> = {}): Member => ({ id: `p${slot}`, slot, name: `Name ${slot}`, bot: false, level: 1, wins: 2, alive: true, place: 0, score: 1234, lines: 9, sent: 4, late: false, away: false, fin: 0, who: 'k1', ...over });

const state = (): StateMsg => ({
  ep: 3, ph: PH_PLAYING, rd: 2, seed: 987654321, mode: C.MODE_COOP, pt: 12.5, rw: -1, win: -1, settings: { ...DEFAULT_SETTINGS },
  members: [member(0), member(1, { bot: true, name: 'Flint' })], team: { score: 500, lines: 3, level: 0, width: 14, rise: 1 },
});

test('a room state survives the wire', () => {
  const s = state();
  assert.deepEqual(decodeState(JSON.parse(encodeState(s))), s);
});

test('a state with a wrong field, too many members or a bad slot is refused', () => {
  const good = JSON.parse(encodeState(state()));
  assert.equal(decodeState({ ...good, ep: 'x' }), null);
  assert.equal(decodeState({ ...good, mem: Array.from({ length: 9 }, () => good.mem[0]) }), null);
  assert.equal(decodeState({ ...good, mem: [[...good.mem[0].slice(0, 1), 99, ...good.mem[0].slice(2)]] }), null);
  assert.equal(decodeState({ ...good, tm: [1, 2] }), null);
  assert.equal(decodeState(null), null);
});

const board = (): BoardMsg => ({ rd: 2, g: '.........111111111', p: { kind: 3, rot: 1, x: 4, y: 6 }, h: 2, s: 4000, l: 12, alive: true, pn: 3, c: 2, tg: 'p1', at: 7, t: 41.2, fin: false });

test('a board survives the wire and stays small', () => {
  const b = board();
  const text = encodeBoard(b);
  const back = decodeBoard(JSON.parse(text))!;
  assert.deepEqual({ ...back, id: undefined }, { ...b, id: undefined });
  assert.ok(text.length < 200);
  const full = 'x'.repeat(0) + '1'.repeat(C.COLS * C.ROWS);
  assert.ok(encodeBoard({ ...b, g: full }).length < 400, 'even a full board is far under a frame');
});

test('a bot board names its owner', () => {
  assert.equal(decodeBoard(JSON.parse(encodeBoard(board(), 'bot3')))!.id, 'bot3');
});

test('a board with a missing number, a bad piece or a huge grid is refused', () => {
  const good = JSON.parse(encodeBoard(board()));
  assert.equal(decodeBoard({ ...good, s: null }), null);
  assert.equal(decodeBoard({ ...good, p: [1, 2, 3] }), null);
  assert.equal(decodeBoard({ ...good, g: 'x'.repeat(5000) }), null);
  assert.equal(decodeBoard({ ...good, m: 'z' }), null);
});

test('co-op grids and locks round trip, and a lock with the wrong number of cells is refused', () => {
  const cg = { rd: 1, g: '1'.repeat(14), score: 5, lines: 1, level: 0, combo: -1 };
  assert.deepEqual(decodeCoop(JSON.parse(encodeCoop(cg))), cg);
  const lk = JSON.parse(encodeLock(2, 4, [[1, 2], [2, 2], [3, 2], [3, 3]]));
  assert.deepEqual(decodeLock(lk), { rd: 2, kind: 4, cells: [[1, 2], [2, 2], [3, 2], [3, 3]] });
  assert.equal(decodeLock({ ...lk, c: [1, 2, 3] }), null);
  assert.equal(decodeLock({ ...lk, c: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }), null);
  assert.equal(decodeLock({ ...lk, c: [1, 2, 3, 4, 5, 'x'] }), null);
});

test('commands outside what the lobby offers are cut down', () => {
  assert.deepEqual(decodeCmd({ c: 'set', mode: 9, bots: 99, botLevel: 5, rounds: 4 }), { c: 'set' });
  assert.deepEqual(decodeCmd({ c: 'set', mode: 2, bots: 3, botLevel: 1, rounds: 5 }), { c: 'set', mode: 2, bots: 3, botLevel: 1, rounds: 5 });
  assert.equal(decodeCmd({ c: 'format' }), null);
});

test('names lose control characters and are capped', () => {
  assert.equal(cleanName('  Ada\u0000\u0007  '), 'Ada');
  assert.equal(cleanName(''), 'Player');
  assert.equal(cleanName('x'.repeat(60)).length, 24);
  assert.equal(cleanName(7), 'Player');
});
