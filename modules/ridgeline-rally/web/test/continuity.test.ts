import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PHASE_LOBBY, PHASE_RACING, PHASE_RESULTS } from '../src/consts.ts';
import { Race } from '../src/race.ts';
import { SenderLimits } from '../src/senderlimits.ts';
import { encodeEvents, parseEvents, parseMeta, encodeMeta, parseState, encodeState } from '../src/wire.ts';
import { Room } from './room.ts';

function racing(n: number, bots = 0): Room {
  const room = new Room();
  for (let i = 0; i < n; i++) room.add(`p${i}`, `Player ${i}`);
  room.run(1);
  room.sessions.get('p0')!.sendCmd({ c: 'set', bots, laps: 2, track: 1 });
  room.run(1);
  room.sessions.get('p0')!.sendCmd({ c: 'go' });
  room.run(10, () => room.sessions.get('p0')!.phase === PHASE_RACING);
  for (const s of room.sessions.values()) s.autopilot = true;
  room.run(6);
  return room;
}

test('a newcomer handed the host role with no game asks the others and carries on their race', () => {
  const room = racing(2, 1);
  const before = room.sessions.get('p0')!.race!;
  const clock = before.clock;
  const racers = before.racers.length;
  const late = room.add('late', 'Late');
  late.autopilot = true;
  room.giveHost('late');
  room.run(3);
  assert.equal(late.isHost, true);
  assert.ok(late.race, 'the newcomer runs a race');
  assert.equal(late.race!.phase, PHASE_RACING, 'not a fresh lobby');
  assert.equal(late.race!.racers.length, racers);
  assert.ok(late.race!.clock > clock, 'the clock carries on past where it was');
  for (const id of ['p0', 'p1']) assert.equal(room.sessions.get(id)!.phase, PHASE_RACING);
});

test('with nobody holding a game the newcomer host starts a fresh lobby', () => {
  const room = new Room();
  room.add('a', 'A');
  room.add('b', 'B');
  room.giveHost('b');
  room.run(3);
  const b = room.sessions.get('b')!;
  assert.equal(b.race?.phase, PHASE_LOBBY);
});

test('the host drops out and comes back: nothing falls back to an older state', () => {
  const room = racing(3, 1);
  const p0 = room.sessions.get('p0')!;
  room.giveHost('p1');
  room.run(4);
  const p1 = room.sessions.get('p1')!;
  const mid = p1.race!;
  const clock = mid.clock;
  const progs = mid.racers.map((r) => r.prog);
  const seq = mid.seq;
  const at = { x: p0.driver.k.x, z: p0.driver.k.z };
  room.giveHost('p0');
  room.run(1);
  const back = p0.race!;
  assert.ok(back.clock >= clock, `clock ${back.clock} after ${clock}`);
  assert.ok(back.seq > seq);
  back.racers.forEach((r, i) => assert.ok(r.prog >= progs[i] - 1, `racer ${i} went back`));
  assert.ok(Math.hypot(p0.driver.k.x - at.x, p0.driver.k.z - at.z) < 120, 'the host page was not thrown back or forward');
  assert.equal(p0.phase, PHASE_RACING);
});

test('a host whose line was down reconciles who is in the room from the welcome list', () => {
  const room = racing(3, 0);
  const p0 = room.sessions.get('p0')!;
  const peers = [{ id: 'p0', name: 'Player 0' }, { id: 'p1', name: 'Player 1' }, { id: 'p9', name: 'Newer' }];
  p0.onWelcome({ you: 'p0', host: 'p0', peers, maxPlayers: 8 });
  const race = p0.race!;
  assert.equal(race.racerOf('p2')?.present, false, 'who left during the outage is away');
  assert.ok(race.people.has('p9'), 'who joined during the outage is in the room');
  assert.equal(race.people.has('p2'), false);
});

test('a hidden racer is driven by the host at once and the race ends without it; hiding is not a winning move', () => {
  const room = racing(3, 0);
  const host = room.sessions.get('p0')!;
  const hidden = room.sessions.get('p1')!;
  const at = host.race!.racerOf('p1')!.prog;
  hidden.setHidden(true);
  (hidden as unknown as { net: { send: () => boolean } }).net.send = () => true;
  room.run(0.3);
  assert.equal(host.race!.racerOf('p1')!.away, true);
  room.run(1.2);
  assert.ok(host.race!.racerOf('p1')!.prog > at + 5, 'driven within a second, not after the silence timer');
  room.run(400, () => host.phase === PHASE_RESULTS);
  assert.equal(host.phase, PHASE_RESULTS, 'the race still ends');
  const fin = (id: string): number => host.race!.racerOf(id)!.finishMs;
  assert.ok(fin('p2') > 0, 'the player who kept playing finishes');
  assert.ok(fin('p1') < 0 || fin('p2') < fin('p1'), 'hiding never beats playing');
});

test('a racer who was hidden and comes back takes the kart over where the host left it', () => {
  const room = racing(2, 1);
  const host = room.sessions.get('p0')!;
  const guest = room.sessions.get('p1')!;
  guest.setHidden(true);
  guest.autopilot = false;
  room.run(4);
  const rec = host.race!.racerOf('p1')!;
  guest.setHidden(false);
  room.run(0.5);
  assert.ok(Math.hypot(guest.driver.k.x - rec.k.x, guest.driver.k.z - rec.k.z) < 60, 'the page rejoined the kart the host was driving');
  assert.equal(host.race!.racerOf('p1')!.away, false);
});

test('a hidden host hands over and the race still ends', () => {
  const room = racing(3, 0);
  const old = room.sessions.get('p0')!;
  old.setHidden(true);
  room.giveHost('p1');
  (old as unknown as { net: { send: () => boolean } }).net.send = () => true;
  room.run(2);
  const p1 = room.sessions.get('p1')!;
  assert.equal(p1.race!.racerOf('p0')!.away, true);
  room.run(400, () => p1.phase === PHASE_RESULTS);
  assert.equal(p1.phase, PHASE_RESULTS);
});

test('one sender cannot flood the host: commands over the budget are dropped, not queued', () => {
  const limits = new SenderLimits();
  let allowed = 0;
  for (let i = 0; i < 200; i++) if (limits.allow('x', 'me', 1000)) allowed++;
  assert.ok(allowed <= 4, `${allowed} allowed`);
  assert.equal(limits.allow('x', 'me', 2100), true, 'the next second starts fresh');
  assert.equal(limits.allow('y', 'me', 1000), true, 'another sender is unaffected');
  let reports = 0;
  for (let i = 0; i < 200; i++) if (limits.allow('x', 'p', 5000)) reports++;
  assert.ok(reports >= 30 && reports <= 40);
});

test('a guest flooding the host with toggles changes the room only a few times', () => {
  const room = racing(2, 0);
  const host = room.sessions.get('p0')!;
  for (let i = 0; i < 99; i++) host.onMsg('p1', { c: 'away', on: i % 2 === 0 });
  assert.equal(host.race!.racerOf('p1')!.away, false, 'only the first few toggles were acted on');
});

test('somebody without a seat gets one at the next lobby and round', () => {
  const race = new Race(3);
  race.setBots(0);
  race.join('a', 'Ada', -1, 'ma');
  assert.equal(race.start(), true);
  race.join('late', 'Late', -1, 'mlate');
  assert.ok(race.racerOf('late') === undefined, 'a spectator while the race runs');
  assert.equal(race.watchers.has('late'), true);
  race.toLobby();
  assert.equal(race.watchers.has('late'), false);
  assert.equal(race.start(), true);
  assert.ok(race.racerOf('late'), 'seated in the next round');
});

test('every number and table index read from a frame is checked', () => {
  const ev = parseEvents({ v: [['use', 1]] });
  assert.equal(ev[0].a.length, 6);
  assert.ok(ev[0].a.every((n) => Number.isFinite(n)));
  const meta = parseMeta(JSON.parse(encodeMeta({ phase: 0, track: 99, laps: 3, bots: 0, level: 1, clock: 0, top: 46, seq: 1, racers: [], people: [], watchers: [] })));
  assert.ok(meta && meta.track <= 2, `track ${meta?.track}`);
  const state = parseState({ k: [[40, 1e12, NaN, 0, 0, 0, 1 << 30, 5]], p: 9, c: -5, b: 1.5, d: [[1, 99, 0, 0, 0, 0, 99, 99]] });
  assert.ok(state);
  assert.ok(state!.karts[0].slot <= 15 && Math.abs(state!.karts[0].x) <= 5000);
  assert.ok(state!.pods[0].kind <= 7 && state!.pods[0].owner <= 15);
  assert.equal(JSON.stringify(encodeEvents([])).length > 0, true);
  void encodeState;
});

test('a held item index outside the table reads as nothing', () => {
  const room = racing(2, 0);
  const guest = room.sessions.get('p1')!;
  const slot = guest.mySlot;
  (guest as unknown as { recs: Map<number, { flags: number }> }).recs.set(slot, { flags: 15 << 8 } as never);
  assert.equal(guest.myItem(), 0);
});

test('a host whose page was suspended comes back as a guest and takes its kart from the new host', () => {
  const room = racing(3, 0);
  const old = room.sessions.get('p0')!;
  room.frozen.add('p0');
  room.giveHost('p1');
  room.run(5);
  const rec = room.sessions.get('p1')!.race!.racerOf('p0')!;
  assert.equal(old.isHost, true, 'the suspended page still believes it is host');
  room.frozen.delete('p0');
  old.onHost('p1');
  room.run(1);
  assert.ok(old.race === null, 'it is a guest again');
  assert.ok(Math.hypot(old.driver.k.x - rec.k.x, old.driver.k.z - rec.k.z) < 80, 'it is back with the kart the new host kept driving');
  assert.equal(room.sessions.get('p1')!.phase, PHASE_RACING);
});

test('what a hidden page has not drawn does not pile up: kart history and slick bookkeeping stay bounded', () => {
  const room = racing(2, 0);
  const guest = room.sessions.get('p1')!;
  const inner = guest as unknown as { slickHits: { seen: Map<number, number> }; ingestState(s: unknown): void; interps: Map<number, { count: number }> };
  for (let i = 0; i < 2000; i++, room.now += 50) inner.ingestState({ phase: PHASE_RACING, clock: i, karts: [{ slot: 0, x: i, z: 0, yaw: 0, vx: 0, vz: 0, flags: 0, prog: i }], slicks: [{ id: 10000 + i, x: 0, z: 0 }], pods: [], boxes: 0 });
  assert.ok(inner.slickHits.seen.size <= 70, `seen ${inner.slickHits.seen.size}`);
  assert.ok([...inner.interps.values()].every((t) => t.count <= 12));
});
