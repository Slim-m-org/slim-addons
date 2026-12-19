import assert from 'node:assert/strict';
import { test } from 'node:test';
import { race } from './footrace.ts';
import { SCENARIOS } from './footrace.scenarios.ts';

// Before the flow field the worst of these left a foe standing 40 s and 1 in 16 never arrived.
const MAX_STUCK = 5;
const MAX_DETOUR = 1.1;

for (const s of SCENARIOS) {
  test(`foes reach the target in ${s.name} without standing about`, () => {
    const r = race(s);
    assert.equal(r.arrived, r.foes, `${r.arrived}/${r.foes} arrived, worst stuck near ${r.where}`);
    assert.ok(r.worstStuck <= MAX_STUCK, `stuck ${r.worstStuck.toFixed(1)}s near ${r.where}`);
    assert.ok(r.meanRatio <= MAX_DETOUR, `walked ${r.meanRatio.toFixed(2)} times the shortest way`);
  });
}
