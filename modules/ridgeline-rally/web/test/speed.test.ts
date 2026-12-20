import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PHASE_RESULTS } from '../src/consts.ts';
import { groundAt, newGround } from '../src/ground.ts';
import { LEGACY_TOP_SPEED, newKart, speedOf, stepKart, TOP_SPEED, VERGE, type Controls } from '../src/kart.ts';
import { Race } from '../src/race.ts';
import { Track, type Near } from '../src/track.ts';
import { TRACKS } from '../src/trackdefs.ts';
import { encodeMeta, parseCmd, parseMeta } from '../src/wire.ts';
import { Room } from './room.ts';

const GAS: Controls = { throttle: 1, steer: 0, drift: false };

test('the top speed is clearly higher than it was, not a token step', () => {
  assert.ok(TOP_SPEED >= LEGACY_TOP_SPEED * 1.3, `${TOP_SPEED} against ${LEGACY_TOP_SPEED}`);
  const k = newKart();
  const g = { lat: 0, hw: 8, nx: 1, nz: 0, y: 0, slope: 0 };
  for (let i = 0; i < 60 * 6; i++) stepKart(k, GAS, 1 / 60, g);
  assert.ok(speedOf(k) > TOP_SPEED * 0.95, String(speedOf(k)));
});

test('a kart on the old rules still tops out where it used to', () => {
  const k = newKart(0, 0, 0, 0, LEGACY_TOP_SPEED);
  const g = { lat: 0, hw: 8, nx: 1, nz: 0, y: 0, slope: 0 };
  for (let i = 0; i < 60 * 6; i++) stepKart(k, GAS, 1 / 60, g);
  assert.ok(speedOf(k) > LEGACY_TOP_SPEED * 0.95 && speedOf(k) < LEGACY_TOP_SPEED * 1.02, String(speedOf(k)));
});

test('the quickest kart there is, boosted and thrown at the wall from every side, stays inside it on every track', () => {
  for (const def of TRACKS) {
    const track = new Track(def.ctl);
    const g = newGround();
    const near = {} as Near;
    for (let s = 5; s < track.length; s += 37) {
      for (const turn of [-1.5, -0.9, -0.4, 0.4, 0.9, 1.5]) {
        const at = track.at(s, 0);
        const k = newKart(at.x, at.z, at.yaw + turn, at.y);
        k.boostT = 5;
        k.boostMul = 1.6;
        const v = TOP_SPEED * 1.6;
        k.vx = Math.sin(k.yaw) * v;
        k.vz = Math.cos(k.yaw) * v;
        let hint = 0;
        for (let i = 0; i < 150; i++) {
          groundAt(track, k.x, k.z, hint, k.yaw, g, near);
          hint = near.i;
          stepKart(k, GAS, 1 / 60, g);
          track.nearest(k.x, k.z, hint, near);
          assert.ok(Math.abs(near.lat) <= near.hw + VERGE + 0.25, `${def.key} s=${s} turn=${turn} step ${i}: ${near.lat.toFixed(2)} past ${(near.hw + VERGE).toFixed(2)}`);
        }
      }
    }
  }
});

test('the room speed rides in the meta, and a frame from an older host means the old speed', () => {
  const race = new Race(1);
  race.join('a', 'A');
  const meta = race.meta();
  assert.equal(parseMeta(JSON.parse(encodeMeta(meta)))?.top, TOP_SPEED);
  const old = JSON.parse(encodeMeta(meta));
  delete old.v;
  assert.equal(parseMeta(old)?.top, LEGACY_TOP_SPEED);
  const wild = JSON.parse(encodeMeta(meta));
  wild.v = 9000;
  assert.equal(parseMeta(wild)?.top, 60);
});

test('a page says which rules it knows, and an older host just ignores that', () => {
  assert.deepEqual(parseCmd({ c: 'ver', v: 2 }), { c: 'ver', v: 2 });
  assert.equal(parseCmd({ c: 'ver', v: 'x' })?.c, 'ver');
});

test('the host races fast only when every page in the room knows how', () => {
  const room = (vers: number[]): Race => {
    const race = new Race(1);
    vers.forEach((v, i) => {
      race.join(`p${i}`, `P${i}`);
      if (v > 1) race.setVersion(`p${i}`, v);
    });
    assert.equal(race.start(), true);
    return race;
  };
  const fast = room([2, 2]);
  assert.equal(fast.top, TOP_SPEED);
  assert.ok(fast.racers.every((r) => r.k.top === TOP_SPEED));
  const mixed = room([2, 1]);
  assert.equal(mixed.top, LEGACY_TOP_SPEED);
  assert.ok(mixed.racers.every((r) => r.k.top === LEGACY_TOP_SPEED));
  assert.equal(mixed.meta().top, LEGACY_TOP_SPEED);
});

for (const def of TRACKS) {
  test(`${def.name}: bots at the new speed finish and stay on the road`, () => {
    const race = new Race(3);
    race.setTrack(def.id);
    race.setLaps(2);
    race.setBots(2);
    race.setLevel(2);
    race.join('h1', 'Ada');
    race.setVersion('h1', 2);
    race.start();
    let off = 0;
    for (let t = 0; t < 400000 && race.phase !== PHASE_RESULTS; t += 16.7) {
      race.step(16.7);
      for (const r of race.racers) if (r.bot && r.k.offroad) off++;
    }
    assert.equal(race.phase, PHASE_RESULTS);
    assert.ok(off < 60 * 7, `${off} bot steps on the grass`);
    const first = Math.min(...race.racers.map((r) => r.finishMs).filter((m) => m > 0)) / 1000;
    assert.ok(first < (2 * race.track.length) / (LEGACY_TOP_SPEED * 1.1), `winner took ${first.toFixed(0)}s`);
  });
}

test('lap times from the older, slower karts never mix with the new ones', async () => {
  const { addCareer, cleanCareer, emptyCareer, Stats } = await import('../src/career.ts');
  const saved = cleanCareer({ best: [60000, -1, -1], fast: [45000, 1, 'x'] });
  assert.deepEqual(saved.best.slice(0, 3), [60000, -1, -1]);
  assert.deepEqual(saved.fast.slice(0, 3), [45000, -1, -1]);
  assert.deepEqual(cleanCareer({ best: [60000] }).fast, emptyCareer().fast, 'an old save has no fast times yet');
  const stats = new Stats(() => null);
  stats.total = { ...emptyCareer(), best: [60000, -1, -1], fast: [-1, -1, -1] };
  stats.lap(0, 52000, true);
  assert.equal(stats.newBest, 52000, 'the first fast lap is a record whatever the old list holds');
  stats.startRace();
  stats.lap(0, 65000, false);
  assert.equal(stats.newBest, -1, 'an old-kart lap is compared with the old record only');
  const sum = addCareer(stats.total, { ...emptyCareer(), fast: [50000, -1, -1] });
  assert.equal(sum.best[0], 60000);
  assert.equal(sum.fast[0], 50000);
});

function startRoom(oldGuest: boolean): Room {
  const room = new Room();
  room.add('p0', 'Host');
  const guest = room.add('p1', 'Guest');
  // A page from before the faster karts never says which rules it knows.
  if (oldGuest) (guest as unknown as { announceRules(): void }).announceRules = () => {};
  room.run(1);
  room.sessions.get('p0')!.sendCmd({ c: 'set', bots: 1, laps: 2, track: 1 });
  room.run(1);
  room.sessions.get('p0')!.sendCmd({ c: 'go' });
  room.run(2);
  return room;
}

test('a room of new pages races at the new speed on the host and on the guest', () => {
  const room = startRoom(false);
  const [host, guest] = [room.sessions.get('p0')!, room.sessions.get('p1')!];
  assert.equal(host.top, TOP_SPEED);
  assert.equal(guest.top, TOP_SPEED);
  room.run(8);
  assert.equal(guest.driver.k.top, TOP_SPEED);
  assert.equal(host.driver.k.top, TOP_SPEED);
});

test('one older page holds the whole room, host and guest, to the old speed', () => {
  const room = startRoom(true);
  const [host, guest] = [room.sessions.get('p0')!, room.sessions.get('p1')!];
  assert.equal(host.top, LEGACY_TOP_SPEED);
  assert.equal(guest.top, LEGACY_TOP_SPEED);
  room.run(8);
  assert.equal(guest.driver.k.top, LEGACY_TOP_SPEED);
  assert.equal(host.driver.k.top, LEGACY_TOP_SPEED);
  assert.ok(host.race!.racers.every((r) => r.k.top === LEGACY_TOP_SPEED), 'the bots too');
});

test('a page that meets an older host drives at the old speed', () => {
  const room = startRoom(false);
  const guest = room.sessions.get('p1')!;
  const meta = { ...guest.meta!, top: LEGACY_TOP_SPEED };
  (guest as unknown as { ingestMeta(m: unknown): void }).ingestMeta(meta);
  room.sessions.get('p0')!.race!.top = LEGACY_TOP_SPEED;
  room.run(3);
  assert.equal(guest.top, LEGACY_TOP_SPEED);
});
