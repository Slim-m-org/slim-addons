import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SQUARE_MAP, STEAM, activateLayout } from '../src/survival/layout.ts';
import { race, type Scenario } from './footrace.ts';

// Where a foe first appears on Tramway Square: out in the field past every side of the wall.
const ring: Array<[number, number]> = [[-36, -12], [-36, 8], [-10, 24], [10, 24], [-10, -24], [10, -24], [36, -12], [36, 12]];
const dense = (n: Array<[number, number]>): Array<[number, number]> => [...n, ...n.map(([x, z]) => [x + 1.2, z + 1.2] as [number, number])];

const SCENARIOS: Scenario[] = [
  { name: 'ring to the south square', target: [0, 0, 12], spawns: ring },
  { name: 'ring to the cut past the tram', target: [4.9, 0, 2], spawns: ring },
  { name: 'ring to the terrace top', target: [-9.75, 1.8, -14.25], spawns: ring },
  { name: 'ring to the bakery', target: [-21, 0, 10], spawns: ring },
  { name: 'ring to the inn gallery', target: [-26.6, 2.4, -10], spawns: ring },
  { name: 'ring to the inn balcony', target: [-23.25, 2.4, -16.6], spawns: ring },
  { name: 'ring to the pharmacy', target: [24, 0, -12], spawns: ring },
  { name: 'ring to the workshop', target: [21.75, 0, 12], spawns: ring },
  { name: 'crowd 16 to the square', target: [0, 0, 10], spawns: dense(ring) },
  { name: 'skitters 16 to the clock tower', target: [0, 0, 1], kind: 1, spawns: dense(ring) },
  { name: 'brutes 8 to the north lane', target: [0, 0, -14], kind: 2, spawns: ring },
];

const MAX_STUCK = 5;
const MAX_DETOUR = 1.15;

for (const s of SCENARIOS) {
  test(`on Tramway Square foes reach the target in ${s.name} without standing about`, () => {
    activateLayout(SQUARE_MAP);
    // The steam is its own test: here a foe that died on a grate would look like one that never arrived.
    const steam = [...STEAM];
    assert.ok(steam.length > 0, 'the Square has vents to take out');
    STEAM.length = 0;
    const r = race(s, 7, 90, true, 4);
    STEAM.push(...steam);
    assert.equal(r.arrived, r.foes, `${r.arrived}/${r.foes} arrived, worst stuck near ${r.where}`);
    assert.ok(r.worstStuck <= MAX_STUCK, `stuck ${r.worstStuck.toFixed(1)}s near ${r.where}`);
    assert.ok(r.meanRatio <= MAX_DETOUR, `walked ${r.meanRatio.toFixed(2)} times the shortest way`);
  });
}
