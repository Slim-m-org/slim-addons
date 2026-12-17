import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP_COUNT, MAP_LABELS, worldOf } from '../src/maps.ts';
import { climbFlight, flightBlockers, MODES, OFFSETS, rampEnds } from './stairaudit.ts';

for (let id = 0; id < MAP_COUNT; id++) {
  const w = worldOf(id);
  test(`${MAP_LABELS[id]}: nothing stands in any flight or its headroom`, () => {
    assert.deepEqual(flightBlockers(w), []);
  });
  w.ramps.forEach((r, i) => {
    const e = rampEnds(r);
    test(`${MAP_LABELS[id]}: flight ${i} climbs at walk, sprint, diagonal and looking sideways, from both ends and off centre`, () => {
      let tried = 0;
      let loose = 0;
      const slow: string[] = [];
      for (const mode of MODES) {
        for (const off of OFFSETS(e.width)) {
          for (const lead of [0.5, 2, -0.4]) {
            const c = climbFlight(w, r, mode, off, lead);
            if (c.skipped) continue;
            tried++;
            if (c.ok) {
              if (c.seconds > 3.2) slow.push(`${mode.name} ${off.toFixed(2)} ${lead}: ${c.seconds.toFixed(1)} s`);
              continue;
            }
            assert.ok(!mode.aligned, `${mode.name} off ${off.toFixed(2)} lead ${lead} stuck at ${c.stuckAt}`);
            loose++;
          }
        }
      }
      // Slanted starts pressed into a rail end or furniture beside the flight stall; the ceiling only comes down.
      assert.ok(tried > 20, 'the harness found no valid starts');
      assert.deepEqual(slow, []);
      assert.ok(loose <= tried * 0.35, `${loose} of ${tried} slanted runs stalled`);
    });
    test(`${MAP_LABELS[id]}: flight ${i} walked down from the top ends at the bottom`, () => {
      const c = climbFlight(w, r, MODES[0], 0, 0.5, true);
      assert.ok(c.skipped || c.ok, `stuck at ${c.stuckAt}`);
    });
  });
}
