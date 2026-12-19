import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PHASE_COUNTDOWN, PHASE_LOBBY, PHASE_RACING, PHASE_RESULTS } from '../src/consts.ts';
import { adopt } from '../src/adopt.ts';
import { Race } from '../src/race.ts';
import { ITEM_BOOST, ITEM_MAX, ITEM_SLICK } from '../src/wire.ts';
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
  assert.equal(race.racers.length, 2, 'the kart stays so its player can come back');
  assert.equal(race.racerOf('b')!.present, false);
  assert.equal(race.people.size, 1);
  race.join('b2', 'B');
  assert.equal(race.racerOf('b2')!.present, true, 'a new connection with the same name takes the kart back');
  assert.ok(race.racerOf('b') === undefined);
  assert.equal(race.watchers.has('b2'), false);
});

test('someone who joins mid race watches, then is on the next grid', () => {
  const race = new Race(1);
  race.setBots(0);
  race.join('a', 'A');
  race.start();
  race.join('late', 'Late');
  assert.ok(race.watchers.has('late'));
  assert.ok(race.racerOf('late') === undefined);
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

function racing(bots = 0): Race {
  const race = new Race(9);
  race.setBots(bots);
  race.join('a', 'A');
  race.start();
  run(race, 6, () => race.phase === PHASE_RACING);
  return race;
}

test('driving through an item box gives one item, and the box waits before it gives another', () => {
  const race = racing();
  const me = race.racerOf('a')!;
  const at = race.track.at(race.def.boxes[0] * race.track.length, 0);
  const put = (): void => race.report('a', { x: at.x, z: at.z, yaw: at.yaw, vx: 0, vz: 0, flags: 0 });
  put();
  race.step(34);
  assert.ok(me.item >= 1 && me.item <= ITEM_MAX, `item ${me.item}`);
  assert.equal(race.drain().filter((e) => e.e === 'pick').length, 1);
  assert.equal(race.boxMask() & 2, 0, 'the middle box is taken');
  const had = me.item;
  put();
  race.step(34);
  assert.equal(me.item, had, 'holding one, you take no more');
});

test('using an item clears it, and a slick lands behind the kart', () => {
  const race = racing();
  const me = race.racerOf('a')!;
  me.item = ITEM_SLICK;
  me.k.x = 10;
  me.k.z = 20;
  me.k.yaw = 0;
  race.use('a', ITEM_BOOST);
  assert.equal(me.item, ITEM_SLICK, 'a claim for an item you do not hold is ignored');
  race.use('a', ITEM_SLICK);
  assert.equal(me.item, 0);
  assert.equal(race.slicks.length, 1);
  assert.ok(race.slicks[0].z < 20 && Math.abs(race.slicks[0].x - 10) < 0.1);
  race.slickHit('a', race.slicks[0].id);
  assert.equal(race.slicks.length, 0);
});

test('a bot that drives over a slick spins out, unless its shield takes it', () => {
  const race = racing(1);
  const bots = race.racers.filter((r) => r.bot);
  const [bot] = bots;
  race.slicks.push({ id: 99, x: bot.k.x, z: bot.k.z, owner: -1, age: 5 });
  race.step(17);
  assert.ok(bot.k.spinT > 0);
  assert.equal(race.slicks.some((s) => s.id === 99), false);
  bot.k.spinT = 0;
  bot.k.shieldT = 5;
  race.slicks.push({ id: 100, x: bot.k.x, z: bot.k.z, owner: -1, age: 5 });
  race.step(17);
  assert.equal(bot.k.spinT, 0);
  assert.equal(bot.k.shieldT, 0);
});

test('a slick does not catch the kart that dropped it', () => {
  const race = racing(1);
  const [bot] = race.racers.filter((r) => r.bot);
  race.slicks.push({ id: 5, x: bot.k.x, z: bot.k.z, owner: bot.slot, age: 0.2 });
  race.step(17);
  assert.equal(bot.k.spinT, 0);
});

test('a race handed over to a new host keeps its laps, places and items', () => {
  const race = racing(3);
  run(race, 20);
  const before = race.rank().map((r) => [r.id, Math.round(r.prog / 10)]);
  const next = adopt(race.meta(), race.frame(), new Set(['a']), 5000);
  assert.equal(next.phase, PHASE_RACING);
  assert.equal(next.racers.length, 4);
  assert.deepEqual(next.rank().map((r) => [r.id, Math.round(r.prog / 10)]), before);
  next.step(5000);
  assert.ok(next.racers.every((r) => r.prog > 0));
});

test('a connected human who sits still does not hold the finish', () => {
  const race = new Race(5);
  race.setLaps(1);
  race.setBots(2);
  race.join('a', 'Idle');
  race.start();
  run(race, 6, () => race.phase === PHASE_RACING);
  const me = race.racerOf('a')!;
  const put = (): void => race.report('a', { x: me.k.x, z: me.k.z, yaw: me.k.yaw, vx: 0, vz: 0, flags: 0 });
  let t = 0;
  while (race.phase === PHASE_RACING && t < 300) {
    put();
    run(race, 0.25);
    t += 0.25;
  }
  assert.equal(race.phase, PHASE_RESULTS);
  assert.ok(t < 120, `race held ${t}s for an idle human`);
});

test('a player who quit mid race is ranked below the present and gets no time', () => {
  const race = new Race(4);
  race.setLaps(1);
  race.setBots(3);
  race.join('a', 'Gone');
  race.join('b', 'Stays');
  race.start();
  run(race, 6, () => race.phase === PHASE_RACING);
  race.leave('a');
  const b = race.racerOf('b')!;
  let t = 0;
  while (race.phase === PHASE_RACING && t < 400) {
    race.report('b', { x: b.k.x, z: b.k.z, yaw: b.k.yaw, vx: 0, vz: 0, flags: 0 });
    run(race, 0.25);
    t += 0.25;
  }
  assert.equal(race.phase, PHASE_RESULTS);
  const gone = race.racerOf('a')!;
  assert.equal(gone.finishMs, -1);
  assert.ok(gone.place > race.racers.filter((r) => r.finishMs >= 0).length);
});

test('a handoff keeps joiners names and never times the lap it interrupted', () => {
  const race = new Race(5);
  race.setLaps(2);
  race.setBots(2);
  race.join('a', 'Ann');
  race.start();
  run(race, 6, () => race.phase === PHASE_RACING);
  const names = new Map([['a', 'Ann'], ['z', 'Zed']]);
  const next = adopt(race.meta(), race.frame(), new Set(['a', 'z']), 5000, names);
  assert.equal(next.people.get('z')?.name, 'Zed');
  const bot = next.racers.find((r) => r.bot)!;
  run(next, 120, () => next.events.some((e) => e.e === 'lap' && e.a[0] === bot.slot));
  assert.ok(next.events.some((e) => e.e === 'lap' && e.a[0] === bot.slot && e.a[2] === 0));
  assert.equal(bot.best, -1);
});
