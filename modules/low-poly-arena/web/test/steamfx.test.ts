import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Mesh, MeshBasicMaterial } from 'three';
import { SteamFx } from '../src/render/steamfx.ts';
import { STEAM, STRIKE_WIDEN, SQUARE_MAP, activateLayout } from '../src/survival/layout.ts';

function fx(): SteamFx {
  activateLayout(SQUARE_MAP);
  return new SteamFx();
}

const opacities = (s: SteamFx): number[] => s.group.children.flatMap((g) => g.children.map((c) => ((c as Mesh).material as MeshBasicMaterial).opacity));

test('during the strike no steam, ring or disc has an opacity outside 0 to 1, at any moment of the strike or the vent cycle', () => {
  for (let cycleAt = 0; cycleAt < 9; cycleAt += 1.5) {
    const s = fx();
    s.sync(cycleAt * 10);
    s.setStrike(30);
    for (let t = 0; t < 8; t += 0.05) {
      s.update(0.05);
      for (const o of opacities(s)) assert.ok(o >= 0 && o <= 1, `opacity ${o} at ${t.toFixed(2)} s with the vent ${cycleAt} s in`);
    }
  }
});

test('the warning ring is already as wide as the burn will be', () => {
  const s = fx();
  s.setStrike(20);
  s.update(0.05);
  const ring = s.group.children[0].children.find((c) => (c as Mesh).geometry.type === 'RingGeometry' && c.scale.x > 0) as Mesh;
  assert.equal(ring.scale.x, STRIKE_WIDEN);
  assert.ok(STEAM.length > 0);
});
