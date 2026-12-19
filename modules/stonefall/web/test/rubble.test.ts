import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../src/consts.ts';
import { attackFor, cancel, pickTarget, spreadTarget } from '../src/rubble.ts';
import type { Rival } from '../src/rubble.ts';

const clear = (rows: number, combo = 0, b2b = false, perfect = false) => attackFor({ rows, combo, b2b, perfect });

test('bigger clears send more, and a single sends nothing', () => {
  assert.deepEqual([1, 2, 3, 4].map((r) => clear(r)), [0, 1, 2, 4]);
});

test('a run of clears adds a bonus that grows, and a single in a run still sends', () => {
  assert.equal(clear(1, 0), 0);
  assert.equal(clear(1, 1), 1);
  assert.equal(clear(1, 3), 2);
  assert.equal(clear(1, 20), 5);
});

test('back to back big clears and a wiped quarry add more', () => {
  assert.equal(clear(4, 0, true), 5);
  assert.equal(clear(2, 0, true), 1);
  assert.equal(clear(4, 0, false, true), 10);
});

test('cancel takes from the oldest first and returns the leftover', () => {
  const inc = [{ n: 2 }, { n: 3 }];
  assert.equal(cancel(inc, 4), 0);
  assert.deepEqual(inc, [{ n: 1 }]);
  assert.equal(cancel(inc, 3), 2);
  assert.equal(inc.length, 0);
});

const rivals: Rival[] = [
  { id: 'a', alive: true, height: 4, score: 900, target: 'me', pending: 0 },
  { id: 'b', alive: true, height: 14, score: 100, target: 'a', pending: 0 },
  { id: 'c', alive: false, height: 20, score: 5000, target: '', pending: 0 },
  { id: 'me', alive: true, height: 6, score: 300, target: 'a', pending: 0 },
];

test('targeting skips the knocked out and respects the mode', () => {
  const r = () => 0.3;
  assert.equal(pickTarget(C.TARGET_ATTACKERS, 'me', rivals, '', r), 'a');
  assert.equal(pickTarget(C.TARGET_WEAKEST, 'me', rivals, '', r), 'b');
  assert.equal(pickTarget(C.TARGET_LEADER, 'me', rivals, '', r), 'a');
  assert.equal(pickTarget(C.TARGET_MANUAL, 'me', rivals, 'b', r), 'b');
  assert.equal(pickTarget(C.TARGET_MANUAL, 'me', rivals, 'c', r) !== 'c', true);
  for (let i = 0; i < 20; i++) assert.notEqual(pickTarget(C.TARGET_RANDOM, 'me', rivals, '', () => i / 20), 'c');
  assert.equal(pickTarget(C.TARGET_RANDOM, 'me', [rivals[2]], '', r), '');
});

test('bots spread their gravel over the tall quarries instead of all picking the weakest', () => {
  const field: Rival[] = [
    { id: 'x', alive: true, height: 12, score: 0, target: '', pending: 0 },
    { id: 'y', alive: true, height: 10, score: 0, target: '', pending: 0 },
    { id: 'z', alive: true, height: 8, score: 0, target: '', pending: 0 },
    { id: 'me', alive: true, height: 2, score: 0, target: '', pending: 0 },
  ];
  const hits = new Map<string, number>();
  for (let i = 0; i < 90; i++) {
    const id = spreadTarget('me', field, () => (i + 0.5) / 90);
    hits.set(id, (hits.get(id) ?? 0) + 1);
  }
  assert.ok([...hits.keys()].length === 3, 'every rival is a possible target');
  assert.ok(hits.get('x')! > hits.get('z')!, 'taller is likelier');
  assert.ok(hits.get('x')! < 70, 'but not everything');
});

test('a player with a heap of gravel waiting is skipped while anyone else is open', () => {
  const field: Rival[] = [
    { id: 'x', alive: true, height: 12, score: 0, target: '', pending: C.PENDING_CAP },
    { id: 'y', alive: true, height: 3, score: 0, target: '', pending: 0 },
  ];
  for (let i = 0; i < 10; i++) assert.equal(spreadTarget('me', field, () => i / 10), 'y');
  assert.equal(pickTarget(C.TARGET_WEAKEST, 'me', field, '', () => 0), 'y');
  field[1].pending = C.PENDING_CAP;
  assert.equal(pickTarget(C.TARGET_WEAKEST, 'me', field, '', () => 0), 'x', 'everyone buried: back to the usual pick');
});
