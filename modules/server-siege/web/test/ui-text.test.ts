import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shortMoney } from '../src/ui-text.ts';

test('money in the top bar stays at five characters or fewer', () => {
  assert.equal(shortMoney(0), '0');
  assert.equal(shortMoney(9999.9), '9999');
  assert.equal(shortMoney(12500), '12.5k');
  assert.equal(shortMoney(20000), '20k');
  assert.equal(shortMoney(974389), '974k');
  assert.equal(shortMoney(1_250_000), '1.3M');
});

import { enemyAdvice, leakAdvice, upgradeDiff } from '../src/ui-text.ts';

test('an upgrade card shows old and new numbers', () => {
  assert.ok(upgradeDiff(1, 0, 0, 0).includes('Every 1.5s to 1.1s'));
  assert.ok(upgradeDiff(0, 0, 0, 0).length > 0);
});

test('a flier is explained by what can hit air, and the loss message names the worst leak', () => {
  const a = enemyAdvice(3);
  assert.ok(a.tags.includes('Flier'));
  assert.match(a.tip, /Hacker/);
  assert.equal(a.tip.includes('Fursuiter'), false, 'ground-only towers are not offered against fliers');
  const leaks = new Array<number>(14).fill(0);
  leaks[3] = 9;
  leaks[0] = 2;
  assert.match(leakAdvice(leaks), /9 Pop-up ads got through/);
  assert.equal(leakAdvice(new Array<number>(14).fill(0)), '');
});

test('the result names the best wave to beat, and says nothing on a first game', async () => {
  const { bestLine } = await import('../src/ui-text.ts');
  assert.equal(bestLine(9, 0), '');
  assert.equal(bestLine(14, 9), 'New personal best: wave 14, up from 9.');
  assert.equal(bestLine(9, 9), 'That ties your best, wave 9.');
  assert.equal(bestLine(5, 9), 'Your best is wave 9.');
});
