import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activateLayout, areaAt, areaOpen } from '../src/survival/layout.ts';
import { buildStation } from '../src/survival/map.ts';
import { SQUARE } from '../src/survival/square.ts';
import { explore } from './escape.ts';

// Each set is what a team may have paid for.
for (const [name, doors] of [['none', 0], ['the depot and the terrace', 92]] as const) {
  test(`Tramway Square with ${name} of the gates paid for, nobody climbs into a part that is still shut`, () => {
    activateLayout(SQUARE.id);
    const shut = buildStation({ id: SQUARE.id });
    shut.live!.apply(doors, shut.live!.boards.map(() => 4));
    const bad = explore(shut, { seeds: SQUARE.hallSpawns.map(([x, z]) => [x, z] as [number, number]), cap: 3500, budgetMs: 100000 }).filter((s) => Math.abs(s.x) > 30.9 || Math.abs(s.z) > 18.9 || !areaOpen(areaAt(s.x, s.z), doors));
    assert.equal(bad.length, 0, `${bad.length} spots, first at ${JSON.stringify(bad[0])}`);
  });
}
