import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextSpeedVote } from '../src/speed.ts';

test('pressing the speed control steps 1x, 2x, 3x and back to 1x', () => {
  let vote = 0;
  const seen: number[] = [];
  for (let i = 0; i < 4; i++) { vote = nextSpeedVote(vote, 1); seen.push(vote); }
  assert.deepEqual(seen, [2, 3, 1, 2]);
});

test('a player with no vote steps up from the speed everyone is running at', () => {
  assert.equal(nextSpeedVote(0, 2), 3);
  assert.equal(nextSpeedVote(0, 3), 1);
});
