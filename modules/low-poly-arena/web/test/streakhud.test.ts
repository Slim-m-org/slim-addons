import test from 'node:test';
import assert from 'node:assert/strict';
import { chipsFor } from '../src/ui/streakhud.ts';
import { RADAR, DROP, SENTRY } from '../src/streaks.ts';

const kinds = (count: number, ready: number): string[] => chipsFor(count, ready).map((c) => `${c.kind}${c.ready ? '!' : ''}`);

test('nothing is shown until the life has a kill', () => {
  assert.deepEqual(kinds(0, 0), []);
});

test('only the next reward to earn is shown, with the kills so far', () => {
  assert.deepEqual(chipsFor(1, 0), [{ kind: RADAR, ready: false, label: '1 / 3 kills' }]);
  assert.deepEqual(chipsFor(4, 0).map((c) => c.kind), [DROP]);
  assert.equal(chipsFor(4, 0)[0].label, '4 / 5 kills');
});

test('a reward that is ready is shown with the next one to earn behind it', () => {
  assert.deepEqual(kinds(3, 1 << RADAR), [`${RADAR}!`, `${DROP}`]);
  assert.equal(chipsFor(3, 1 << RADAR)[1].label, '3 / 5 kills');
});

test('once every reward is earned only the ready ones stay, and none when all are used', () => {
  assert.deepEqual(kinds(9, (1 << RADAR) | (1 << DROP) | (1 << SENTRY)), [`${RADAR}!`, `${DROP}!`, `${SENTRY}!`]);
  assert.deepEqual(kinds(9, 1 << SENTRY), [`${SENTRY}!`]);
  assert.deepEqual(kinds(9, 0), []);
});

test('a ready reward still shows when the life is at zero kills', () => {
  assert.deepEqual(kinds(0, 1 << DROP), [`${DROP}!`]);
});
