import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeCmd, decodeSnap, decodeState, encodeCmd, encodeSnap, encodeState } from '../src/wire.ts';
import type { Snap, StateMsg } from '../src/wire.ts';

const state: StateMsg = {
  ep: 2, v: 5, ph: 1, crew: 2, seed: 99, settings: { level: 1, diff: 2, endless: true, bots: 1 },
  members: [{ id: 'a', slot: 0, name: 'Ada', bot: false, away: false, mk: '', kills: 3, dealt: 40.4 }, { id: 'bot0', slot: 1, name: 'Pixel', bot: true, away: false, mk: '', kills: 0, dealt: 0 }],
  towers: [[1, 0, 2, 3, 4, 1, 2, 3, 0], [2, 1, 7, 5, 5, 0, 0, 0, 12]],
  money: [100, 200],
  sn: 17,
  leaks: [0, 3, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
};

test('state survives a round trip', () => {
  const back = decodeState(JSON.parse(encodeState(state)))!;
  assert.deepEqual(back.towers, state.towers);
  assert.deepEqual(back.settings, state.settings);
  assert.deepEqual(back.leaks, state.leaks);
  assert.equal(back.members[0].dealt, 40);
});

test('a state with a tower off the board or an unknown tower is refused', () => {
  const bad = JSON.parse(encodeState(state));
  bad.tw[3] = 99;
  assert.ok(decodeState(bad) === null);
  const bad2 = JSON.parse(encodeState(state));
  bad2.tw[2] = 40;
  assert.ok(decodeState(bad2) === null);
  assert.ok(decodeState({ m: 'st' }) === null);
});

const snap = (n: number, events: number[][] = []): Snap => ({
  ep: 1, n, ph: 1, phase: 'wave', wave: 7, lives: 20, buildT: 3.34, spawned: 5, speed: 2, ready: 5, money: [10.9, 20], rows: [5, 9, 123, 80, 1, 6, 13, 400, 100, 0], events,
});

test('a snapshot survives a round trip', () => {
  const back = decodeSnap(JSON.parse(encodeSnap(snap(1, [[10, 0, 5, 5, 0, 4]]))))!;
  assert.equal(back.wave, 7);
  assert.equal(back.buildT, 3.3);
  assert.deepEqual(back.money, [10, 20]);
  assert.deepEqual(back.rows, snap(1).rows);
  assert.deepEqual(back.events, [[10, 0, 5, 5, 0, 4]]);
  assert.equal(back.phase, 'wave');
});

test('a snapshot with 150 enemies and a pile of events still fits one relay frame', () => {
  const rows: number[] = [];
  for (let i = 0; i < 150; i++) rows.push(99990 + i, 13 * 4 + 2, 3999, 100, 127);
  const events = Array.from({ length: 40 }, () => [4, 99999, 1234, 1234, 1234, 1234, 1234, 1234, 1234, 1234, 1234, 1234]);
  const out = encodeSnap({ ...snap(1, events), rows });
  assert.ok(JSON.stringify({ t: 'send', to: 'all', d: out }).length < 4096);
  assert.equal(decodeSnap(JSON.parse(out))!.rows.length, 750);
});

test('bad snapshots are refused', () => {
  const ok = JSON.parse(encodeSnap(snap(1)));
  assert.ok(decodeSnap({ ...ok, en: [1, 2, 3] }) === null);
  assert.ok(decodeSnap({ ...ok, en: [1, 4 * 40, 1, 1, 1] }) === null);
  assert.ok(decodeSnap({ ...ok, ps: 9 }) === null);
  assert.ok(decodeSnap({ ...ok, mo: [1, 2, 3, 4, 5] }) === null);
  assert.ok(decodeSnap('x') === null);
});

test('commands are checked for range and type', () => {
  const c = (o: object) => decodeCmd(JSON.parse(encodeCmd(o as never)));
  assert.deepEqual(c({ c: 'place', kind: 3, cx: 4, cy: 5 }), { c: 'place', kind: 3, cx: 4, cy: 5 });
  assert.ok(c({ c: 'place', kind: 9, cx: 4, cy: 5 }) === null);
  assert.ok(c({ c: 'place', kind: 1, cx: 14, cy: 5 }) === null);
  assert.ok(c({ c: 'place', kind: 1.5, cx: 1, cy: 1 }) === null);
  assert.ok(c({ c: 'up', id: 3, path: 2 }) === null);
  assert.ok(c({ c: 'give', to: 1, amt: -5 }) === null);
  assert.ok(c({ c: 'speed', v: 4 }) === null);
  assert.ok(c({ c: 'nope' }) === null);
  assert.deepEqual(c({ c: 'set', diff: 7, level: 1 }), { c: 'set', level: 1 });
});

test('a state with a map, difficulty, phase or seat the game does not have is refused', () => {
  const ok = JSON.parse(encodeState(state));
  assert.ok(decodeState({ ...ok, cfg: [5, 1, 0, 0] }) === null);
  assert.ok(decodeState({ ...ok, cfg: [0, 1.5, 0, 0] }) === null);
  assert.ok(decodeState({ ...ok, cfg: [0, 1, 0, 9] }) === null);
  assert.ok(decodeState({ ...ok, ph: 7 }) === null);
  const seat = JSON.parse(encodeState(state));
  seat.mem[0][1] = 99;
  assert.ok(decodeState(seat) === null);
});

test('a snapshot enemy on a road that does not exist is refused', () => {
  const ok = JSON.parse(encodeSnap(snap(1)));
  assert.ok(decodeSnap({ ...ok, en: [1, 4.5, 1, 1, 1] }) === null);
  assert.ok(decodeSnap({ ...ok, ph: 9 }) === null);
});
