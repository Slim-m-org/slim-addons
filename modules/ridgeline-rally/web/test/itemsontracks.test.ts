import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PHASE_RESULTS } from '../src/consts.ts';
import { Race, type RaceEvent } from '../src/race.ts';
import { TRACKS } from '../src/trackdefs.ts';

// Bots must reach for their items on every track, and what they drop or fire must stay on that track's road.
for (const def of TRACKS) {
  test(`${def.name}: bots use items, and mines and seekers stay near the road`, () => {
    const race = new Race(5);
    race.setTrack(def.id);
    race.setLaps(2);
    race.setBots(2);
    race.join('h1', 'Ada');
    race.start();
    const uses = new Map<number, number>();
    let stray = 0;
    for (let t = 0; t < 400 * 1000 && race.phase !== PHASE_RESULTS; t += 16.7) {
      race.step(16.7);
      const events: RaceEvent[] = race.drain();
      for (const e of events) if (e.e === 'use') uses.set(e.a[1], (uses.get(e.a[1]) ?? 0) + 1);
      for (const p of race.pods.pods) {
        const n = race.track.nearest(p.x, p.z, 0, {} as never);
        if (Math.abs(n.lat) > n.hw + 12) stray++;
      }
    }
    const total = [...uses.values()].reduce((a, b) => a + b, 0);
    assert.ok(total >= 8, `only ${total} item uses`);
    assert.ok(uses.size >= 3, `only ${uses.size} kinds used`);
    assert.equal(stray, 0, `${stray} pod samples off the road`);
  });
}
