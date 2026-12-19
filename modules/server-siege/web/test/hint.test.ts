import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstSpot, needsFirstTower } from '../src/hint.ts';
import { LEVELS, cellFree } from '../src/levels.ts';
import type { Frame } from '../src/view.ts';

const frame = (wave: number, towers: Frame['towers']): Frame => ({ wave, towers }) as Frame;

test('the first-tower hint shows only to a seat with nothing built before wave one', () => {
  assert.equal(needsFirstTower(frame(0, []), 0), true);
  assert.equal(needsFirstTower(frame(0, [[1, 1, 0, 3, 3, 0, 0, 0, 0]]), 0), true, 'a friend building does not count');
  assert.equal(needsFirstTower(frame(0, [[1, 0, 0, 3, 3, 0, 0, 0, 0]]), 0), false);
  assert.equal(needsFirstTower(frame(1, []), 0), false);
  assert.equal(needsFirstTower(frame(0, []), -1), false, 'a spectator has no tower to place');
  assert.equal(needsFirstTower(null, 0), false);
});

test('the suggested square is free, on both maps, and moves off a taken square', () => {
  for (const lv of LEVELS) {
    const a = firstSpot(lv, []);
    assert.ok(a, `${lv.name} has a spot`);
    assert.ok(cellFree(lv, a[0], a[1]));
    const b = firstSpot(lv, [[1, 0, 0, a[0], a[1], 0, 0, 0, 0]]);
    assert.ok(b && (b[0] !== a[0] || b[1] !== a[1]));
  }
});
