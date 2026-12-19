import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TOWERS } from '../src/content.ts';
import { score } from './loo.ts';

const SEEDS = 20;
const CONFIGS: Array<[number, number]> = [[0, 1], [1, 1], [1, 2]];
// Towers whose worth shows in a generic bot game; the other three are held to their niche tests in roles.test.ts.
const GENERIC = ['gamer', 'fursuiter', 'hacker', 'dad', 'tinkerer'];

test('leaving out any generic tower costs uptime on at least one map and difficulty', () => {
  const rows = CONFIGS.map(([level, diff]) => {
    const all = score(level, diff, -1, SEEDS);
    return TOWERS.map((t) => all.score - score(level, diff, t.id, SEEDS).score);
  });
  for (const key of GENERIC) {
    const i = TOWERS.findIndex((t) => t.key === key);
    const best = Math.max(...rows.map((r) => r[i]));
    assert.ok(best >= 0.3, `${key}: leaving it out costs ${best.toFixed(1)} waves at most (${rows.map((r) => r[i].toFixed(1)).join(', ')})`);
  }
});
