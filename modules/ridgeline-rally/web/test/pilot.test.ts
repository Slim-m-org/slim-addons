import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Track } from '../src/track.ts';
import { TRACKS } from '../src/trackdefs.ts';
import { flyLap } from './pilot.ts';

// The plain pilot holds full gas and the drift button through every bend; a drift that is hard to hold would show up here as wall hits or time on the grass.
for (const def of TRACKS) {
  test(`${def.name}: a plain scripted pilot holds a drift round the bends and finishes the lap`, () => {
    const track = new Track(def.ctl);
    const plain = flyLap(track, false);
    const drifting = flyLap(track, true);
    assert.ok(drifting.finished, 'finished');
    assert.ok(drifting.driftS / drifting.cornerS > 0.9, `held ${drifting.driftS} of ${drifting.cornerS}s`);
    assert.ok(drifting.walls <= 1, `${drifting.walls} wall hits`);
    assert.ok(drifting.offroadS < 2, `${drifting.offroadS}s on the grass`);
    assert.ok(drifting.seconds < plain.seconds * 1.03, `${drifting.seconds} against ${plain.seconds}`);
  });
}
