import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { GeoBuilder } from '../src/render/geo.ts';
import { props } from '../src/render/squareprops.ts';
import { OPENINGS, SQUARE_MAP, activateLayout } from '../src/survival/layout.ts';

// A lit-up card standing outside a window shows from inside as a flat pale rectangle in the dark, so nothing unlit may stand in front of an opening but the candle on its sill.
test('no glowing slab stands outside any window of the town', () => {
  activateLayout(SQUARE_MAP);
  const parts = { dull: new GeoBuilder(), metal: new GeoBuilder(), glow: new GeoBuilder() };
  props(parts, mulberry32(7));
  const at = parts.glow.build().getAttribute('position');
  assert.ok(OPENINGS.length > 10);
  let stray = 0;
  for (const o of OPENINGS) {
    for (let i = 0; i < at.count; i++) {
      const out = -((at.getX(i) - o.x) * o.dx + (at.getZ(i) - o.z) * o.dz);
      const side = Math.abs((at.getX(i) - o.x) * o.dz + (at.getZ(i) - o.z) * o.dx);
      if (out > 0.6 && out < 8 && side < 2 && at.getY(i) < 3.2) stray++;
    }
  }
  assert.equal(stray, 0);
});
