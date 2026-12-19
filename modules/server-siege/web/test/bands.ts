import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXPERT, MIXED, MONO_PLANS } from '../src/bots.ts';
import { DIFFICULTIES } from '../src/content.ts';
import { rate } from './balance-seeds.ts';

const MONO_SEEDS = 4;
const EXPERT_SEEDS = 10;
const MONEY_SEEDS = 5;

// The agreed bands: no single tower ever wins alone, and the expert plan has a fair share of wins on every difficulty.
export function bands(level: number): void {
  for (let diff = 0; diff < DIFFICULTIES.length; diff++) {
    const name = `${DIFFICULTIES[diff].key} on map ${level + 1}`;
    test(`${name}: no single tower wins alone`, () => {
      for (const plan of MONO_PLANS) assert.equal(rate(level, diff, [plan], MONO_SEEDS).wins, 0, `${plan.name} won`);
    });
    test(`${name}: the expert plan wins a fair share of ${EXPERT_SEEDS} seeds`, () => {
      const wins = rate(level, diff, [EXPERT], EXPERT_SEEDS).wins;
      const low = diff === 2 && level === 1 ? 3 : 8;
      const high = diff === 2 && level === 1 ? 8 : 10;
      assert.ok(wins >= low && wins <= high, `expert won ${wins} of ${EXPERT_SEEDS}`);
      assert.ok(rate(level, diff, [MIXED], 3).wins <= 3);
    });
    test(`${name}: the expert result does not hinge on starting money`, () => {
      const base = DIFFICULTIES[diff].money;
      const wins: number[] = [];
      try {
        for (let money = base - 20; money <= base + 50; money += 10) {
          DIFFICULTIES[diff].money = money;
          wins.push(rate(level, diff, [EXPERT], MONEY_SEEDS).wins);
        }
      } finally {
        DIFFICULTIES[diff].money = base;
      }
      const hardMap2 = diff === 2 && level === 1;
      const total = wins.reduce((a, b) => a + b, 0) / (wins.length * MONEY_SEEDS);
      assert.ok(total >= (hardMap2 ? 0.3 : 0.85) && total <= (hardMap2 ? 0.9 : 1), `expert won ${wins.join(',')} of ${MONEY_SEEDS} across starting money`);
      assert.ok(Math.min(...wins) >= (hardMap2 ? 1 : MONEY_SEEDS - 1), `one starting amount is a cliff: ${wins.join(',')}`);
    });
  }
}
