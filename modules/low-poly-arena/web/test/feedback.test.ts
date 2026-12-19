import test from 'node:test';
import assert from 'node:assert/strict';
import { ammoState, beatSeconds, emptyText, LOW_HEALTH } from '../src/ui/feedback.ts';

test('the magazine reads empty at nothing, low at a quarter, and a blade shows nothing', () => {
  assert.equal(ammoState(0, 30), 'empty');
  assert.equal(ammoState(7, 30), 'low');
  assert.equal(ammoState(8, 30), '');
  assert.equal(ammoState(1, 6), 'low', 'the last round of a small magazine is low');
  assert.equal(ammoState(2, 6), '', 'but two of six is not');
  assert.equal(ammoState(-1, 1), '');
});

test('the low health beat quickens as health falls and never runs away', () => {
  assert.ok(beatSeconds(5) < beatSeconds(LOW_HEALTH));
  assert.ok(beatSeconds(1) > 0.6);
  assert.equal(beatSeconds(LOW_HEALTH + 40), beatSeconds(LOW_HEALTH));
});

test('an empty magazine says what to do about it', () => {
  assert.equal(emptyText(true, 40), 'Reloading');
  assert.equal(emptyText(false, 40), 'Reload');
  assert.equal(emptyText(false, 0), 'No ammo left');
});
