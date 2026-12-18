import assert from 'node:assert/strict';
import { test } from 'node:test';
import { VERGE } from '../src/kart.ts';
import { loopDelta, Track } from '../src/track.ts';
import { TRACKS } from '../src/trackdefs.ts';

for (const def of TRACKS) {
  const t = new Track(def.ctl);
  test(`${def.name}: a loop of a sensible length with room to turn`, () => {
    assert.ok(t.length > 1400 && t.length < 3200, String(t.length));
    assert.ok(t.tightest() > Math.max(...t.hw) + VERGE + 2, `tightest radius ${t.tightest()}`);
  });

  test(`${def.name}: no two parts of the road come close enough to touch`, () => {
    const gap = 2 * (Math.max(...t.hw) + VERGE + 1);
    for (let i = 0; i < t.n; i += 2) {
      for (let j = i + 1; j < t.n; j += 2) {
        const apart = Math.min(j - i, t.n - (j - i)) * t.step;
        if (apart < 90) continue;
        assert.ok(Math.hypot(t.px[i] - t.px[j], t.pz[i] - t.pz[j]) > gap, `samples ${i} and ${j}`);
      }
    }
  });

  test(`${def.name}: nearest() finds the centre line and tells left from right`, () => {
    for (const f of [0.05, 0.3, 0.55, 0.9]) {
      const p = t.at(f * t.length);
      const right = t.at(f * t.length, 4);
      const near = t.nearest(right.x, right.z, 0);
      assert.ok(Math.abs(near.lat - 4) < 0.2, `lat ${near.lat}`);
      assert.ok(Math.abs(near.s - f * t.length) < 3);
      const left = t.nearest(t.at(f * t.length, -5).x, t.at(f * t.length, -5).z, near.i);
      assert.ok(left.lat < -4.5);
      void p;
    }
  });

  test(`${def.name}: the item boxes and pads sit on the road`, () => {
    for (const f of def.boxes) for (const lat of [-4.5, 0, 4.5]) {
      const p = t.at(f * t.length, lat);
      assert.ok(Math.abs(t.nearest(p.x, p.z, 0).lat) < t.at(f * t.length).hw);
    }
    for (const [f, lat] of def.pads) assert.ok(Math.abs(lat) <= 1);
  });
}

test('curvature is positive in a right turn and negative in a left turn', () => {
  const circle = (dir: number) => Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return { x: dir * (60 - 60 * Math.cos(a)) * -1, z: 60 * Math.sin(a), y: 0, w: 8 };
  });
  // Starting at the origin heading +z and curving towards -x is a right turn.
  const right = new Track(circle(1).map((p) => ({ ...p, x: -(60 - 60 * Math.cos(Math.atan2(p.z, 60 - (-p.x)))) })));
  void right;
  const t = new Track(Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return { x: -60 + 60 * Math.cos(a), z: 60 * Math.sin(a), y: 0, w: 8 };
  }));
  assert.ok(t.curv[3] > 0, `curv ${t.curv[3]}`);
  const u = new Track(Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return { x: 60 - 60 * Math.cos(a), z: 60 * Math.sin(a), y: 0, w: 8 };
  }));
  assert.ok(u.curv[3] < 0);
});

test('loopDelta takes the short way round the line', () => {
  assert.equal(loopDelta(10, 20, 1000), 10);
  assert.equal(loopDelta(990, 5, 1000), 15);
  assert.equal(loopDelta(5, 990, 1000), -15);
});
