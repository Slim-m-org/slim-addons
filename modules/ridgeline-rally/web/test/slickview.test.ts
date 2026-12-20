import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Terrain } from '../src/render/terrain.ts';
import { surfaceAt } from '../src/render/surface.ts';
import { Track, type Near } from '../src/track.ts';
import { TRACKS } from '../src/trackdefs.ts';

for (const def of TRACKS) {
  test(`${def.key}: a slick dropped on the road sits on the asphalt, not under it`, () => {
    const track = new Track(def.ctl);
    const terrain = new Terrain(track, def);
    const near = {} as Near;
    const out = { y: 0, yaw: 0, pitch: 0 };
    let buried = 0;
    for (let s = 0; s < track.length; s += 5) {
      for (const f of [-0.9, -0.5, 0, 0.5, 0.9]) {
        const p = track.at(s, f * track.at(s).hw);
        surfaceAt(track, (x, z) => terrain.heightAt(x, z), p.x, p.z, out, near);
        assert.ok(Math.abs(out.y - p.y) < 0.2, `s=${s} f=${f}: surface ${out.y} road ${p.y}`);
        if (terrain.heightAt(p.x, p.z) < p.y - 0.05) buried++;
      }
    }
    assert.ok(buried > 100, 'the terrain really is carved under the road, which is what hid the slicks');
  });
}

test('off the road the terrain height is used', () => {
  const def = TRACKS[0];
  const track = new Track(def.ctl);
  const terrain = new Terrain(track, def);
  const out = { y: 0, yaw: 0, pitch: 0 };
  surfaceAt(track, () => 123, 4000, 4000, out, {} as Near);
  assert.equal(out.y, 123);
  void terrain;
});

test('on a slope the slick tilts with the road', () => {
  const def = TRACKS[0];
  const track = new Track(def.ctl);
  const p = track.at(40, 0);
  const out = { y: 0, yaw: 0, pitch: 0 };
  surfaceAt(track, () => 0, p.x, p.z, out, {} as Near);
  assert.ok(Math.abs(out.yaw - p.yaw) < 0.05);
  assert.ok(Math.abs(out.pitch) < 0.5);
});
