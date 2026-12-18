import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PHASE_COUNTDOWN, PHASE_LOBBY, PHASE_RACING, PHASE_RESULTS } from '../src/consts.ts';
import { Race } from '../src/race.ts';
import { TRACKS } from '../src/trackdefs.ts';

function run(race: Race, seconds: number, until?: () => boolean): number {
  let t = 0;
  while (t < seconds * 1000) {
    race.step(16.7);
    t += 16.7;
    if (until?.()) break;
  }
  return t / 1000;
}

for (const def of TRACKS) {
  test(`${def.name}: a field of bots finishes every lap`, () => {
    const race = new Race(3);
    race.setTrack(def.id);
    race.setLaps(2);
    race.setBots(2);
    race.join('h1', 'Ada');
    assert.equal(race.start(), true);
    assert.equal(race.phase, PHASE_COUNTDOWN);
    assert.equal(race.racers.length, 8);
    const took = run(race, 400, () => race.phase === PHASE_RESULTS);
    assert.equal(race.phase, PHASE_RESULTS, `still ${race.phase} after ${took}s`);
    const lap = race.track.length / 31;
    for (const r of race.racers) assert.ok(r.prog > race.track.length * 1.3, `${r.name} got ${r.prog.toFixed(0)} m of ${(2 * race.track.length).toFixed(0)}`);
    const first = Math.min(...race.racers.map((r) => r.finishMs).filter((m) => m > 0)) / 1000;
    assert.ok(first > lap * 2 * 0.7 && first < lap * 2 * 1.9, `winner took ${first.toFixed(1)}s for 2 laps of ${race.track.length.toFixed(0)} m`);
  });
}

test('the lobby starts with people and hands out unique colours', () => {
  const race = new Race(1);
  race.join('a', 'A', 2);
  race.join('b', 'B', 2);
  race.join('c', 'C');
  const colors = [...race.people.values()].map((p) => p.color);
  assert.equal(new Set(colors).size, 3);
  assert.equal(race.people.get('a')?.color, 2);
});

test('bots fill to the chosen size and never past eight', () => {
  const race = new Race(1);
  race.setBots(1);
  race.join('a', 'A');
  race.start();
  assert.equal(race.racers.length, 4);
  race.toLobby();
  race.setBots(2);
  for (let i = 0; i < 9; i++) race.join(`p${i}`, `P${i}`);
  race.start();
  assert.equal(race.racers.length, 8);
  assert.equal(race.racers.filter((r) => r.bot).length, 0);
});

test('bots off means a lone driver races alone', () => {
  const race = new Race(1);
  race.setBots(0);
  race.join('a', 'A');
  race.start();
  assert.equal(race.racers.length, 1);
});

test('only the lobby accepts settings', () => {
  const race = new Race(1);
  race.join('a', 'A');
  race.start();
  race.setLaps(5);
  race.setTrack(1);
  assert.equal(race.laps, 3);
  assert.equal(race.trackId, 0);
});

test('the countdown becomes racing, and a driver that goes quiet is driven on', () => {
  const race = new Race(5);
  race.setBots(0);
  race.join('a', 'A');
  race.start();
  run(race, 6, () => race.phase === PHASE_RACING);
  assert.equal(race.phase, PHASE_RACING);
  run(race, 12);
  const me = race.racerOf('a');
  assert.ok(me && me.prog > 150, `driven ahead to ${me?.prog}`);
});

test('a leaving player leaves the grid but not the lobby list of others', () => {
  const race = new Race(1);
  race.setBots(0);
  race.join('a', 'A');
  race.join('b', 'B');
  race.start();
  race.leave('b');
  assert.equal(race.racers.length, 1);
  assert.equal(race.people.size, 1);
});

test('someone who joins mid race watches, then is on the next grid', () => {
  const race = new Race(1);
  race.setBots(0);
  race.join('a', 'A');
  race.start();
  race.join('late', 'Late');
  assert.ok(race.watchers.has('late'));
  assert.equal(race.racerOf('late'), undefined);
  race.toLobby();
  race.start();
  assert.ok(race.racerOf('late'));
});

test('lap and finish events are reported', () => {
  const race = new Race(2);
  race.setBots(1);
  race.setLaps(2);
  race.join('a', 'A');
  race.start();
  run(race, 300, () => race.phase === PHASE_RESULTS);
  const events = race.drain();
  assert.ok(events.some((e) => e.e === 'lap'));
  assert.ok(events.some((e) => e.e === 'fin'));
  assert.ok(events.some((e) => e.e === 'go'));
  assert.equal(race.phase, PHASE_RESULTS);
  run(race, 60, () => race.phase === PHASE_LOBBY);
  assert.equal(race.phase, PHASE_LOBBY);
});
