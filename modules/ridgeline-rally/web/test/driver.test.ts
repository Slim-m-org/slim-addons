import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Driver, OFFROAD_RESPAWN_S } from '../src/driver.ts';
import { Track } from '../src/track.ts';
import { TRACKS } from '../src/trackdefs.ts';

test('a kart left off the tarmac is put back on the road after a few seconds', () => {
  const def = TRACKS[0];
  const d = new Driver(new Track(def.ctl), def);
  d.place(200, 0);
  const at = d.track.at(200, 0);
  d.k.x += Math.cos(at.yaw) * (at.hw + 6);
  d.k.z -= Math.sin(at.yaw) * (at.hw + 6);
  let recovered = false;
  for (let t = 0; t < (OFFROAD_RESPAWN_S + 2) * 60 && !recovered; t++) {
    d.k.vx = 0;
    d.k.vz = 0;
    recovered = d.step(1 / 60, { throttle: 1, steer: 0, drift: false }, false, false).recovered;
  }
  assert.ok(recovered, 'recovered');
  assert.equal(d.k.offroad, false);
});
