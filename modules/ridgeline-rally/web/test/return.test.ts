import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PHASE_LOBBY, PHASE_RESULTS } from '../src/consts.ts';
import { adopt } from '../src/adopt.ts';
import { buildRace } from '../src/hostrole.ts';
import { Race } from '../src/race.ts';
import { StateGather } from '../src/stategather.ts';
import type { Session } from '../src/session.ts';
import { Relay, startRace } from './relay.ts';

const progOf = (s: Session, id: string): number => s.race!.racerOf(id)!.prog;
const host = (r: Relay): Session => r.s.get(r.host ?? '')!;

test('frames the phone had already received are not taken as the room on wake', () => {
  const r = new Relay();
  startRace(r, ['Ann', 'Ben', 'Cy'], { laps: 3, sec: 12 });
  const page = r.s.get('p1')!;
  r.hide('p1');
  r.run(0.2);
  r.frozen.add('p1');
  r.run(4);
  const old = r.take('p1');
  r.drop('p1');
  r.run(16);
  const bot = progOf(host(r), 'p1');
  r.frozen.delete('p1');
  r.hid.delete('p1');
  page.setHidden(false);
  for (const m of old) page.onMsg(m.from, m.d);
  r.run(1);
  r.resume('p1');
  r.run(0.6);
  assert.ok(progOf(host(r), 'p1') >= bot - 1, 'the host kept counting from where the bot had it');
});

test('a host that is host again in the welcome takes its kart from the room it asked', () => {
  const r = new Relay();
  startRace(r, ['Ann', 'Ben', 'Cy'], { laps: 3, sec: 12 });
  const page = r.s.get('p0')!;
  r.hide('p0');
  r.run(0.2);
  r.frozen.add('p0');
  r.drop('p0');
  r.run(18);
  const bot = progOf(r.s.get('p1')!, 'p0');
  r.hide('p1');
  r.hide('p2');
  r.discard('p0');
  r.frozen.delete('p0');
  r.hid.delete('p0');
  page.setHidden(false);
  r.resume('p0');
  r.run(1.5);
  assert.equal(page.isHost, true);
  assert.ok(progOf(page, 'p0') >= bot - 1, `back at ${progOf(page, 'p0').toFixed(0)} m, the bot had it at ${bot.toFixed(0)} m`);
  assert.ok(page.driver.prog >= bot - 30, `the page drives from ${page.driver.prog.toFixed(0)} m, not from its old copy`);
});

test('a host that never heard it lost the role takes its kart from the room it asked', () => {
  const r = new Relay();
  startRace(r, ['Ann', 'Ben', 'Cy'], { laps: 3, sec: 12 });
  const page = r.s.get('p0')!;
  r.frozen.add('p0');
  r.hide('p0');
  r.drop('p0');
  r.run(18);
  const bot = progOf(r.s.get('p1')!, 'p0');
  r.hide('p1');
  r.hide('p2');
  r.discard('p0');
  r.frozen.delete('p0');
  r.hid.delete('p0');
  page.setHidden(false);
  r.resume('p0');
  r.run(1.5);
  assert.equal(page.isHost, true);
  assert.ok(progOf(page, 'p0') >= bot - 1, `back at ${progOf(page, 'p0').toFixed(0)} m, the bot had it at ${bot.toFixed(0)} m`);
  assert.ok(page.driver.prog >= bot - 30, `the page drives from ${page.driver.prog.toFixed(0)} m, not from its old copy`);
});

test('a guest made host in the welcome asks the room before it trusts its old copy', () => {
  const r = new Relay();
  startRace(r, ['Ann', 'Ben', 'Cy'], { laps: 3, sec: 10 });
  const guest = r.s.get('p1')!;
  r.frozen.add('p1');
  r.drop('p1');
  r.run(22);
  const clock = r.s.get('p0')!.race!.clock;
  r.hide('p0');
  r.hide('p2');
  r.frozen.delete('p1');
  r.resume('p1');
  r.run(1);
  assert.ok(guest.race!.clock >= clock, `clock ${guest.race!.clock.toFixed(0)} after the room had reached ${clock.toFixed(0)}`);
});

test('a lobby handover keeps counting seq from the meta it took', () => {
  const race = new Race(1);
  race.join('a', 'A');
  const meta = { ...race.meta(), phase: PHASE_LOBBY, seq: 40 };
  const who = { peers: new Map([['a', 'A']]), members: new Map<string, string>(), selfId: 'a', colorPref: -1 };
  assert.equal(buildRace(meta, null, who, 1000).seq, 41);
});

test('a host whose line never returns keeps running the race when nobody else is there', () => {
  const r = new Relay();
  startRace(r, ['Ann'], { bots: 2, laps: 2, sec: 5 });
  const a = r.s.get('p0')!;
  r.drop('p0');
  const clock = a.race!.clock;
  r.run(20);
  assert.ok(a.race!.clock - clock > 15000, 'the clock moved');
});

test('a visible host that kept driving offline is not set back when it returns as a guest', () => {
  const r = new Relay();
  startRace(r, ['Ann', 'Ben', 'Cy'], { laps: 3, sec: 8 });
  const page = r.s.get('p0')!;
  r.drop('p0');
  r.run(8);
  const before = page.driver.prog;
  r.resume('p0');
  r.run(0.3);
  assert.ok(page.driver.prog >= before, 'still where it drove to');
});

test('a gather prefers the later game by seq over the one with the larger clock', () => {
  const g = new StateGather({ send: () => true, clock: () => 0, others: () => 2 });
  const race = new Race(1);
  race.setBots(0);
  race.join('a', 'A');
  race.start();
  race.phase = 2;
  race.seq = 2;
  race.clock = 90000;
  const racing = { m: race.meta(), s: race.frame() };
  race.phase = PHASE_RESULTS;
  race.seq = 3;
  race.clock = 1000;
  const results = { m: race.meta(), s: race.frame() };
  for (const [id, c] of [['x', results], ['y', racing]] as const) {
    for (const f of StateGather.answer(c.m, c.s)) g.offer(id, JSON.parse(f) as Record<string, unknown>);
  }
  assert.equal(g.meta?.seq, 3);
});

test('a state from another phase is not used and the karts start on the grid, not at the origin', () => {
  const race = new Race(1);
  race.setBots(0);
  race.join('a', 'A');
  race.join('b', 'B');
  race.start();
  race.phase = 2;
  const g = new StateGather({ send: () => true, clock: () => 0, others: () => 1 });
  for (const f of StateGather.answer(race.meta(), { ...race.frame(), phase: 1 })) g.offer('x', JSON.parse(f) as Record<string, unknown>);
  assert.ok(g.state === null);
  const next = adopt(g.meta!, g.state, new Set(['a', 'b']), 5000);
  const spots = next.racers.map((x) => `${x.k.x.toFixed(1)},${x.k.z.toFixed(1)}`);
  assert.ok(!spots.includes('0.0,0.0'), 'nobody at the origin');
  assert.equal(new Set(spots).size, 2, 'on different grid spots');
});

test('next to its own game a gather refuses a seq far ahead or other racers in the same phase, and counts its own vote', () => {
  const race = new Race(1);
  race.setBots(0);
  race.join('a', 'A');
  race.join('b', 'B');
  race.start();
  const own = { meta: race.meta(), clock: race.clock };
  const make = (seq: number, ids: string[]): Race => {
    const x = new Race(1);
    x.setBots(0);
    ids.forEach((id) => x.join(id, id));
    x.start();
    x.seq = seq;
    return x;
  };
  const ask = (copies: Array<[string, Race]>): number | undefined => {
    const g = new StateGather({ send: () => true, clock: () => 0, others: () => copies.length }, '', own);
    for (const [from, x] of copies) for (const f of StateGather.answer(x.meta(), x.frame())) g.offer(from, JSON.parse(f) as Record<string, unknown>);
    return g.meta?.seq;
  };
  assert.equal(ask([['f', make(1e9, ['a', 'b'])]]), undefined, 'far ahead');
  assert.equal(ask([['f', make(own.meta.seq + 5, ['x', 'y', 'z'])]]), undefined, 'other racers in the same phase');
  assert.equal(ask([['h', make(own.meta.seq + 2, ['a', 'b'])], ['f', make(own.meta.seq + 900, ['a', 'b'])]]), own.meta.seq + 900, 'a plausible later copy is kept');
});

test('a host blip does not let one forged answer replace the race when others agree', () => {
  const r = new Relay();
  startRace(r, ['Ann', 'Ben', 'Eve'], { laps: 2, sec: 8 });
  const a = r.s.get('p0')!;
  const real = a.race!.racers.map((x) => x.id).join();
  const eve = r.s.get('p2')!;
  const answer = eve.onMsg.bind(eve);
  const forged = ['p2', 'zz'].map((id, i) => [i, id, id, 0, i, i, 4, -1, 0, -1, -1, 1, '']);
  eve.onMsg = (from, d) => {
    if ((d as { t?: string } | null)?.t !== '?') return answer(from, d);
    r.inject('p0', 'p2', { t: 'R', k: 'M', d: { t: 'M', p: 2, tr: 0, l: 5, b: 0, lv: 1, c: 9e8, q: 1e9, r: forged, pe: [], w: [] } });
  };
  r.drop('p0');
  r.run(1);
  r.resume('p0');
  r.run(2);
  assert.equal(a.race!.racers.map((x) => x.id).join(), real);
});
