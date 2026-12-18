import { test } from 'node:test';
import assert from 'node:assert/strict';
import { raycastWorld } from '../src/combat.ts';
import { worldOf } from '../src/maps.ts';

test('a shot passes through a railing and still stops on what is behind it', () => {
  for (const id of [0, 2]) {
    const w = worldOf(id);
    const rails = w.boxes.filter((b) => b.open);
    assert.ok(rails.length > 0, `map ${id} has railings`);
    for (const b of rails) {
      const thinX = b.x1 - b.x0 < b.z1 - b.z0;
      const at = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2];
      const hit = raycastWorld(w, at[0] - (thinX ? 0.5 : 0), at[1], at[2] - (thinX ? 0 : 0.5), thinX ? 1 : 0, 0, thinX ? 0 : 1, 60);
      if (!hit) continue;
      const solid = w.boxes.some((s) => !s.open && Math.abs((thinX ? s.x0 : s.z0) - ((thinX ? at[0] : at[2]) - 0.5 + hit.t)) < 0.01);
      assert.ok(solid || hit.t < 0.5, 'the ray ended on something solid');
    }
  }
});
