import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, kindOf } from '../src/boxkind.ts';
import { ARENA_MATERIAL } from '../src/mapsurface.ts';
import { BAYS, PLATE_Y0, PLATE_Y1, freePlates, platesOf } from '../src/render/baynumbers.ts';
import { worldOf } from '../src/maps.ts';
import { SITES } from '../src/bomb/map.ts';

const DRAWN = [0, 5];

for (const id of DRAWN) {
  test(`map ${id}: no number plate sits in a box or a ramp`, () => {
    const w = worldOf(id);
    const walls = w.boxes.filter((b) => kindOf(b) === 'perimeter');
    assert.equal(walls.length, 4);
    const clear: Array<[number, number]> = id === 5 ? SITES.flatMap((s) => [[s.at.x, -w.half], [Math.sign(s.at.x) * w.half, s.at.z]] as Array<[number, number]>) : [];
    let shown = 0;
    walls.forEach((b, i) => {
      for (const p of freePlates(w, b, i, clear)) {
        shown++;
        for (const o of w.boxes) {
          if (o === b || o.y1 <= PLATE_Y0 || o.y0 >= PLATE_Y1) continue;
          assert.ok(!(p.x0 < o.x1 && p.x1 > o.x0 && p.z0 < o.z1 && p.z1 > o.z0), `plate ${p.n} on wall ${i} overlaps a box at ${o.x0},${o.z0}`);
        }
        for (const r of w.ramps) assert.ok(!(r.yHi > PLATE_Y0 && p.x0 < r.x1 && p.x1 > r.x0 && p.z0 < r.z1 && p.z1 > r.z0), `plate ${p.n} on wall ${i} is on a ramp`);
      }
    });
    assert.ok(shown >= 16, `only ${shown} plates left`);
  });

  test(`map ${id}: every wall numbers its bays 1 to ${BAYS} once`, () => {
    for (const b of worldOf(id).boxes.filter((o) => kindOf(o) === 'perimeter')) {
      assert.deepEqual(platesOf(b, 0).map((p) => p.n).sort((a, c) => a - c), Array.from({ length: BAYS }, (_, i) => i + 1));
    }
  });
}

for (let id = 0; id <= 5; id++) {
  test(`map ${id}: every tag is a known kind and the footstep agrees with the colour`, () => {
    for (const b of worldOf(id).boxes) {
      if (b.tag === undefined) continue;
      assert.ok(KINDS.has(b.tag), `unknown tag ${b.tag}`);
      const { tag: _t, ...plain } = b;
      assert.equal(ARENA_MATERIAL.ofBox(b), ARENA_MATERIAL.ofBox(plain as typeof b), `tag ${b.tag} at ${b.x0},${b.z0} sounds unlike its colour`);
    }
  });
}
