import assert from 'node:assert/strict';
import { test } from 'node:test';
import { growth, KIND_BOSS } from '../src/survival/foes.ts';
import { crowdScale, smallTeamGuard } from '../src/survival/waves.ts';

test('one or two players get a thinner crowd, softer blows and a lighter boss; four see the plain per-player rule', () => {
  assert.ok(crowdScale(1) < 1 && crowdScale(2) < 1.25);
  assert.equal(crowdScale(4), 1.75);
  assert.ok(crowdScale(1) < crowdScale(2) && crowdScale(2) < crowdScale(3) && crowdScale(3) < crowdScale(4));
  assert.ok(smallTeamGuard(1) < smallTeamGuard(2) && smallTeamGuard(2) < smallTeamGuard(3));
  assert.equal(smallTeamGuard(4), 1);
  assert.ok(growth(KIND_BOSS, 5, 1).hp < growth(KIND_BOSS, 5, 2).hp);
});
