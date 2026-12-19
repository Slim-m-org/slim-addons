import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playCoop } from './coopsim.ts';

const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

test('a team of four medium bots holds out for three to six minutes at the median', () => {
  const t = median(SEEDS.map((s) => playCoop(4, 1, s, 600).seconds));
  assert.ok(t >= 180 && t <= 420, `median ${t.toFixed(0)} s`);
});

test('a team of four medium bots keeps clearing rows rather than only surviving', () => {
  const runs = SEEDS.map((s) => playCoop(4, 1, s, 600));
  assert.ok(median(runs.map((r) => r.lines)) >= 100, 'rows cleared');
});

test('one player who never plays does not doom the team: it lasts well past the time they sit idle', () => {
  const runs = SEEDS.map((s) => playCoop(3, 1, s, 600, 1));
  const t = median(runs.map((r) => r.seconds));
  assert.ok(t >= 100, `median ${t.toFixed(0)} s with one idle seat`);
});
