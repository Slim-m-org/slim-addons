import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PHASE_COUNTDOWN, PHASE_LOBBY, PHASE_RACING, PHASE_RESULTS } from '../src/consts.ts';
import { MAX_FRAME } from '../src/consts.ts';
import { Room } from './room.ts';
import type { Session } from '../src/session.ts';
import { ITEM_FLARE, ITEM_SEEKER } from '../src/wire.ts';

function lobby(n: number, bots = 0): Room {
  const room = new Room();
  for (let i = 0; i < n; i++) room.add(`p${i}`, `Player ${i}`);
  room.run(1);
  room.sessions.get('p0')!.sendCmd({ c: 'set', bots, laps: 2, track: 1 });
  room.run(1);
  return room;
}

test('everyone sees the same lobby, and only the host can start the race', () => {
  const room = lobby(3, 1);
  for (const s of room.sessions.values()) {
    assert.equal(s.meta?.people.length, 3);
    assert.equal(s.meta?.track, 1);
    assert.equal(s.phase, PHASE_LOBBY);
  }
  room.sessions.get('p0')!.sendCmd({ c: 'go' });
  room.run(1);
  for (const s of room.sessions.values()) {
    assert.equal(s.phase, PHASE_COUNTDOWN);
    assert.ok(s.mySlot >= 0);
  }
});

test('a full race with three people and bots ends with everyone finishing and back in the lobby', () => {
  const room = lobby(3, 2);
  for (const s of room.sessions.values()) s.autopilot = true;
  room.sessions.get('p0')!.sendCmd({ c: 'go' });
  room.run(10, () => room.sessions.get('p0')!.phase === PHASE_RACING);
  assert.equal(room.sessions.get('p0')!.phase, PHASE_RACING);
  room.run(400, () => room.sessions.get('p2')!.phase === PHASE_RESULTS);
  for (const [id, s] of room.sessions) {
    assert.equal(s.phase, PHASE_RESULTS, `${id} is at ${s.phase}`);
    const rows = s.standings();
    assert.equal(rows.length, 8);
    assert.ok(rows.filter((r) => !r.bot).every((r) => r.finishMs > 0), 'every person finished');
    assert.deepEqual(rows.map((r) => r.place), [1, 2, 3, 4, 5, 6, 7, 8]);
  }
  assert.ok(room.biggest < MAX_FRAME - 100, `biggest frame ${room.biggest}`);
  room.sessions.get('p0')!.sendCmd({ c: 'again' });
  room.run(1);
  for (const s of room.sessions.values()) assert.equal(s.phase, PHASE_LOBBY);
});

test('when the host leaves mid race the next player takes over and the race finishes', () => {
  const room = lobby(3, 2);
  for (const s of room.sessions.values()) s.autopilot = true;
  room.sessions.get('p0')!.sendCmd({ c: 'go' });
  room.run(30, () => room.sessions.get('p1')!.phase === PHASE_RACING);
  room.run(25);
  const before = room.sessions.get('p1')!.standings().find((r) => r.me)!.prog;
  assert.ok(before > 100);
  room.remove('p0');
  room.run(1);
  assert.equal(room.sessions.get('p1')!.isHost, true);
  assert.equal(room.sessions.get('p1')!.race?.phase, PHASE_RACING);
  assert.equal(room.sessions.get('p1')!.race?.racers.length, 8, 'the leaver keeps the kart, a bot drives it meanwhile');
  room.run(400, () => room.sessions.get('p2')!.phase === PHASE_RESULTS);
  assert.equal(room.sessions.get('p2')!.phase, PHASE_RESULTS);
  const mine = room.sessions.get('p2')!.standings().find((r) => r.me)!;
  assert.ok(mine.finishMs > 0);
});

test('someone who arrives mid race watches and joins the next one', () => {
  const room = lobby(2, 1);
  for (const s of room.sessions.values()) s.autopilot = true;
  room.sessions.get('p0')!.sendCmd({ c: 'go' });
  room.run(12);
  const late = room.add('late', 'Late');
  late.autopilot = true;
  room.run(2);
  assert.equal(late.mySlot, -1);
  assert.equal(late.spectating, true);
  assert.ok(late.views(1).length >= 3, 'the spectator sees the field');
  room.run(400, () => late.phase === PHASE_RESULTS);
  room.sessions.get('p0')!.sendCmd({ c: 'again' });
  room.run(1);
  room.sessions.get('p0')!.sendCmd({ c: 'go' });
  room.run(2);
  assert.ok(late.mySlot >= 0, 'on the grid next time');
});

test('a player who drops and comes back keeps racing', () => {
  const room = lobby(2, 0);
  room.sessions.get('p0')!.sendCmd({ c: 'go' });
  room.run(30, () => room.sessions.get('p0')!.phase === PHASE_RACING);
  for (const s of room.sessions.values()) s.autopilot = true;
  room.run(5);
  // p1 goes quiet for four seconds: the host drives its kart meanwhile.
  const quiet = room.sessions.get('p1')!;
  quiet.autopilot = true;
  const host = room.sessions.get('p0')!;
  const racer = host.race!.racerOf('p1')!;
  const at = racer.prog;
  const send = (quiet as unknown as { net: { send: () => boolean } }).net;
  const original = send.send;
  send.send = () => true;
  room.run(5);
  assert.ok(racer.prog > at + 50, 'the host kept the kart going');
  send.send = original;
  room.run(3);
  assert.ok(racer.prog > at + 100);
});

test('the host sends and receives at a rate the relay allows', () => {
  const room = lobby(4, 4);
  for (const s of room.sessions.values()) s.autopilot = true;
  room.sessions.get('p0')!.sendCmd({ c: 'go' });
  room.run(10, () => room.sessions.get('p0')!.phase === PHASE_RACING);
  const before = room.sent;
  room.run(10);
  const perSecond = (room.sent - before) / 10;
  // The host sends about 20 state frames a second to all; each other player sends about 20 reports.
  assert.ok(perSecond < 20 * 4 + 12, `${perSecond} frames a second in total`);
});

test('a player who drops and comes back mid race gets their kart back', () => {
  const room = lobby(3, 1);
  for (const s of room.sessions.values()) s.autopilot = true;
  room.sessions.get('p0')!.sendCmd({ c: 'go' });
  room.run(30, () => room.sessions.get('p0')!.phase === PHASE_RACING);
  room.run(15);
  room.remove('p2');
  room.run(8);
  const host = room.sessions.get('p0')!;
  const ghost = host.race!.racerOf('p2')!;
  assert.equal(ghost.present, false);
  assert.ok(ghost.prog > 50, 'the kart keeps driving while its player is away');
  const back = room.add('p2b', 'Player 2');
  back.autopilot = true;
  room.run(3);
  assert.ok(back.mySlot >= 0, 'the returning player has their slot');
  assert.equal(back.spectating, false);
  assert.equal(host.race!.racerOf('p2b')!.present, true);
  assert.equal(host.race!.watchers.has('p2b'), false);
  room.run(3);
  const near = host.race!.racerOf('p2b')!;
  assert.ok(Math.hypot(back.driver.k.x - near.k.x, back.driver.k.z - near.k.z) < 40, 'the page drives the same kart the host tracks');
});

test('points carry across races into a room table', () => {
  const room = lobby(2, 0);
  for (let race = 0; race < 2; race++) {
    for (const s of room.sessions.values()) s.autopilot = true;
    room.sessions.get('p0')!.sendCmd({ c: 'go' });
    room.run(400, () => room.sessions.get('p1')!.phase === PHASE_RESULTS);
    room.run(1);
    room.sessions.get('p0')!.sendCmd({ c: 'again' });
    room.run(2);
  }
  for (const s of room.sessions.values()) {
    assert.equal(s.races, 2);
    const t = s.roomTable();
    assert.equal(t.length, 2);
    assert.equal(t[0].pts + t[1].pts, 2 * (10 + 8));
    assert.equal(t[0].wins + t[1].wins, 2);
  }
});

test('a page that resumes mid race does not replay the GO banner', () => {
  const room = lobby(3, 1);
  for (const s of room.sessions.values()) s.autopilot = true;
  room.sessions.get('p0')!.sendCmd({ c: 'go' });
  room.run(30, () => room.sessions.get('p0')!.phase === PHASE_RACING);
  room.run(15);
  room.remove('p2');
  room.run(4);
  let gos = 0;
  const back = room.add('p2b', 'Player 2', { go: () => gos++ });
  back.autopilot = true;
  room.run(4);
  assert.equal(gos, 0);
});

function raceOfTwo(): { room: Room; a: Session; b: Session } {
  const room = new Room();
  room.add('a', 'Ann');
  room.add('b', 'Ben');
  room.run(1);
  room.sessions.get('a')!.sendCmd({ c: 'set', bots: 0, laps: 2, track: 0 });
  room.run(1);
  room.sessions.get('a')!.sendCmd({ c: 'go' });
  room.run(10, () => room.sessions.get('b')!.phase === PHASE_RACING);
  const a = room.sessions.get('a')!;
  const b = room.sessions.get('b')!;
  a.driver.place(300, 0);
  b.driver.place(330, 0);
  room.run(0.5);
  return { room, a, b };
}

test('a flare fired by one player reaches the other page, which spins out; a shield turns it away', () => {
  const { room, a, b } = raceOfTwo();
  const race = a.race!;
  race.racerOf('a')!.item = ITEM_FLARE;
  room.run(0.5);
  assert.equal(a.myItem(), ITEM_FLARE);
  a.useItem();
  room.sessions.get('b')!.sendCmd({ c: 'me', color: 1 });
  room.run(1.5, () => b.driver.k.spinT > 0);
  assert.ok(b.driver.k.spinT > 0, 'the page that was hit spins');
  assert.equal(a.driver.k.spinT, 0);
  room.run(4);
  a.driver.place(330, 0);
  b.driver.place(330, 0);
  b.driver.k.x = a.driver.k.x + Math.sin(a.driver.k.yaw) * 30;
  b.driver.k.z = a.driver.k.z + Math.cos(a.driver.k.yaw) * 30;
  b.driver.k.shieldT = 6;
  race.racerOf('a')!.item = ITEM_FLARE;
  room.run(0.5);
  a.useItem();
  room.run(1.5, () => b.driver.k.shieldT === 0);
  assert.equal(b.driver.k.shieldT, 0, 'the shield was used up');
  assert.equal(b.driver.k.spinT, 0, 'and the flare did nothing else');
});

test('a player sees a warning while a seeker is locked on, and clears it when it is gone', () => {
  const { room, a, b } = raceOfTwo();
  a.race!.racerOf('a')!.item = ITEM_SEEKER;
  room.run(0.5);
  a.useItem();
  room.run(0.3);
  assert.equal(b.threat()?.text, 'Seeker locked on');
  assert.equal(a.threat(), null);
  room.run(6, () => b.driver.k.spinT > 0);
  room.run(1);
  assert.equal(b.threat(), null);
});

test('only the host changes settings or starts the race, and the next host takes over when it leaves', () => {
  const room = lobby(3, 0);
  const [host, guest, third] = ['p0', 'p1', 'p2'].map((id) => room.sessions.get(id)!);
  guest.sendCmd({ c: 'set', laps: 5, track: 0 });
  guest.sendCmd({ c: 'go' });
  room.run(2);
  assert.equal(host.meta?.laps, 2);
  assert.equal(host.meta?.track, 1);
  assert.equal(host.phase, PHASE_LOBBY);
  room.remove('p0');
  room.run(1);
  assert.equal(guest.isHost, true);
  guest.sendCmd({ c: 'set', laps: 5 });
  room.run(2);
  assert.equal(third.meta?.laps, 5);
  third.sendCmd({ c: 'go' });
  room.run(1);
  assert.equal(third.phase, PHASE_LOBBY);
  guest.sendCmd({ c: 'go' });
  room.run(1);
  assert.equal(third.phase, PHASE_COUNTDOWN);
});

test('a player the host has been driving for silence is listed as away', async () => {
  const { computeStandings } = await import('../src/standings.ts');
  const { Race } = await import('../src/race.ts');
  const { FLAG_GHOST } = await import('../src/wire.ts');
  const race = new Race(1);
  race.setBots(0);
  race.join('a', 'A');
  race.join('b', 'B');
  race.start();
  const meta = race.meta();
  const quiet = meta.racers.find((r) => r.id === 'b')!;
  const frame = race.frame();
  frame.karts.find((k) => k.slot === quiet.slot)!.flags |= FLAG_GHOST;
  const recs = new Map(frame.karts.map((k) => [k.slot, k]));
  const rows = computeStandings({ meta, recs, mySlot: meta.racers.find((r) => r.id === 'a')!.slot, phase: 2, driver: { prog: 0, lap: 0 } as never });
  assert.equal(rows.find((r) => r.id === 'b')!.present, false);
  assert.equal(rows.find((r) => r.id === 'a')!.present, true);
});
