import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plural } from '../../../../web-shared/src/util.ts';

test('one is singular, everything else plural', () => {
  assert.equal(plural(1, 'lap'), '1 lap');
  assert.equal(plural(0, 'lap'), '0 laps');
  assert.equal(plural(3, 'win'), '3 wins');
});

test('a lap that beats the player own record is a new best, once per race', async () => {
  const { Stats } = await import('../src/career.ts');
  const stats = new Stats(() => null);
  stats.lap(0, 90000);
  assert.equal(stats.newBest, 90000, 'the first lap on a track is a record');
  stats.lap(0, 95000);
  assert.equal(stats.newBest, 90000, 'a slower lap does not replace it');
  stats.lap(0, 80000);
  assert.equal(stats.newBest, 80000);
  stats.startRace();
  stats.lap(0, 85000);
  assert.equal(stats.newBest, -1, 'slower than the record from before');
});
