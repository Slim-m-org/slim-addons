import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kite, LAPS } from './kite.ts';

// Foes once zigzagged from grid point to grid point, because open ground did not count as floor.
for (const lap of LAPS) {
  test(`a crowd chases without stalling or snapping: ${lap.name}`, () => {
    const r = kite(lap, 5, 20);
    assert.ok(r.weave < 34, `turns ${r.weave.toFixed(0)} degrees for each metre`);
    assert.ok(r.still < 0.015, `stands still ${(r.still * 100).toFixed(1)}% of the time`);
    assert.ok(r.pace > 0.85, `keeps ${(r.pace * 100).toFixed(0)}% of its speed`);
    assert.ok(r.pops <= 1, `${r.pops} jumps`);
  });
}
