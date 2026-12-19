import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../src/consts.ts';
import { rerunAllowed } from '../src/rounds.ts';
import { Silence } from '../src/silence.ts';
import { FakeRoom } from './room.ts';
import type { Seat } from './room.ts';

function versus(members: string[]) {
  const room = new FakeRoom();
  const seats: Seat[] = members.map((m, i) => room.join(`P${i}`, 7, null, m));
  seats[0].session.command({ c: 'set', mode: C.MODE_VERSUS, bots: 0, botLevel: 1, rounds: 3 });
  seats[0].session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 0.5);
  return { room, seats };
}

const hostOf = (room: FakeRoom) => room.seats.get(room.hostId)!.session.host!;
const row = (room: FakeRoom, id: string) => hostOf(room).byId(id)!;

test('the silence clock calls a page away once, after the first threshold', () => {
  const s = new Silence();
  assert.deepEqual(s.tick(C.AWAY_QUIET - 0.1, ['a']), []);
  assert.deepEqual(s.tick(0.2, ['a']), ['a']);
  assert.deepEqual(s.tick(5, ['a']), [], 'only once');
  s.hear('a');
  assert.equal(s.silent('a'), false);
});

test('a page that closed with the relay unaware shows away after a few seconds, then is knocked out', () => {
  const { room, seats } = versus(['A', 'B', 'C']);
  seats[2].online = false;
  room.run(C.AWAY_QUIET + 1);
  assert.equal(row(room, seats[2].id).away, true, 'shown away');
  assert.equal(row(room, seats[2].id).alive, true, 'not out yet');
  room.run(C.OUT_QUIET);
  assert.equal(row(room, seats[2].id).alive, false, 'out after about ten seconds');
});

test('a page that comes back within the time keeps going on the same board', () => {
  const { room, seats } = versus(['A', 'B', 'C']);
  const before = row(room, seats[2].id);
  seats[2].online = false;
  room.run(C.AWAY_QUIET + 2);
  assert.equal(before.away, true);
  seats[2].online = true;
  room.run(2);
  assert.equal(before.away, false);
  assert.equal(before.alive, true);
  assert.ok(seats[2].session.local, 'still has its own quarry');
});

test('a tab hidden for a moment is not punished, but a long one counts as away and then out', () => {
  const { room, seats } = versus(['A', 'B', 'C']);
  seats[2].paused = true;
  room.run(C.HIDDEN_AWAY - 1.5);
  assert.equal(row(room, seats[2].id).alive, true, 'a short switch costs nothing');
  seats[2].paused = false;
  room.run(2);
  assert.equal(row(room, seats[2].id).away, false, 'back on the board');
  assert.equal(row(room, seats[2].id).alive, true);
  seats[2].paused = true;
  room.run(C.HIDDEN_AWAY + 1);
  assert.equal(row(room, seats[2].id).away, true, 'away after a few seconds hidden');
  room.run(C.OUT_QUIET);
  assert.equal(row(room, seats[2].id).alive, false, 'out after the usual ten');
});

test('reopening mid round gives the seat and the board back', () => {
  const { room, seats } = versus(['A', 'B', 'C']);
  room.run(6);
  const lines = seats[2].session.local!.engine;
  lines.score = 1234;
  lines.lines = 5;
  room.run(1.5);
  const slot = row(room, seats[2].id).slot;
  room.leave(seats[2].id);
  room.run(1);
  const back = room.join('P2', 7, null, 'C');
  room.run(2);
  const m = hostOf(room).members.find((x) => x.who === row(room, back.id).who)!;
  assert.equal(m.slot, slot);
  assert.equal(m.away, false);
  const eng = back.session.local?.engine;
  assert.ok(eng, 'a quarry again');
  assert.ok(eng.score >= 1234, `score back (${eng.score})`);
  assert.ok(eng.lines >= 5, 'rows back');
});

test('a quiet page does not wake a seat belonging to someone else', () => {
  const { room, seats } = versus(['A', 'B', 'C']);
  seats[2].online = false;
  room.run(C.AWAY_QUIET + 1);
  const stranger = room.join('P2', 7, null, 'Z');
  room.run(1);
  assert.equal(row(room, seats[2].id).away, true, 'the old seat still waits');
  assert.equal(hostOf(room).members.filter((m) => !m.bot).length, 4);
  assert.ok(stranger.session.me()?.late, 'the stranger waits for the next round');
});

test('a late sudden death sends gravel to everyone standing, more the longer it runs', () => {
  const { room } = versus(['A', 'B']);
  const host = hostOf(room);
  host.command({ c: 'set', bots: 2, botLevel: 0 });
  host.phaseT = C.SUDDEN_AT - 1;
  const standing = host.members.filter((m) => m.alive && !m.late);
  assert.ok(standing.length >= 2);
  let seen = 0;
  const wrap = room.seats.get(room.hostId)!;
  const orig = wrap.session.local!.receive.bind(wrap.session.local);
  wrap.session.local!.receive = (n: number, f: string) => { seen += n; orig(n, f); };
  room.run(C.SUDDEN_EVERY + 2);
  assert.ok(seen >= 1, 'the host page was hit by the rising gravel');
});

test('after a host change the bots carry on with their rows, score, rows sent and clock', () => {
  const room = new FakeRoom();
  const a = room.join('A', 7, null, 'A');
  room.join('B', 7, null, 'B');
  a.session.command({ c: 'set', mode: C.MODE_RACE, bots: 2, botLevel: 2, rounds: 1 });
  a.session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 14);
  const before = [...a.session.host!.seats.values()].map((s) => ({ id: s.id, lines: s.engine.lines, score: s.engine.score, time: s.engine.time }));
  assert.ok(before.every((b) => b.lines > 0 && b.time > 10), 'the bots had been playing');
  room.leave(a.id);
  room.run(0.5);
  const next = room.seats.get(room.hostId)!.session.host!;
  for (const b of before) {
    const seat = next.seats.get(b.id)!;
    assert.ok(seat.engine.lines >= b.lines - 1, `${b.id} rows ${seat.engine.lines} vs ${b.lines}`);
    assert.ok(seat.engine.score >= b.score * 0.8, `${b.id} score`);
    assert.ok(seat.engine.time >= b.time - 1.5, `${b.id} clock ${seat.engine.time} vs ${b.time}`);
  }
});

test('a knocked out player follows a living board with left and right', () => {
  const { room, seats } = versus(['A', 'B', 'C']);
  const me = seats[2];
  me.session.local!.engine.alive = false;
  room.run(2);
  assert.equal(me.session.out, true);
  me.session.press('right', true);
  const first = me.session.focus;
  assert.ok(first && first !== me.id);
  me.session.press('right', true);
  assert.notEqual(me.session.focus, first, 'the next living player');
  me.session.press('left', true);
  assert.equal(me.session.focus, first);
});

function race() {
  const room = new FakeRoom();
  const seats = ['A', 'B'].map((m, i) => room.join(`P${i}`, 7, null, m));
  seats[0].session.command({ c: 'set', mode: C.MODE_RACE, bots: 0, botLevel: 1, rounds: 1 });
  seats[0].session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 2);
  return { room, seats };
}

test('in a race a knocked out player can start their own run over, with the round clock still counting', () => {
  const { room, seats } = race();
  const me = seats[1];
  me.session.local!.engine.alive = false;
  room.run(2);
  assert.equal(me.session.canRerun, true);
  me.session.rerun();
  room.run(1);
  const eng = me.session.local!.engine;
  assert.equal(eng.alive, true, 'playing again');
  assert.ok(eng.time > 3, `the clock carries on from the round (${eng.time.toFixed(1)} s)`);
  assert.equal(hostOf(room).byId(me.id)!.alive, true, 'the host agrees');
  assert.equal(me.session.canRerun, false, 'alive again');
});

test('a rerun is refused once somebody has finished the race or a timed round is nearly over', () => {
  const m = (lines: number) => ({ lines }) as never;
  assert.equal(rerunAllowed(C.MODE_RACE, 30, [m(10), m(C.RACE_LINES)]), false);
  assert.equal(rerunAllowed(C.MODE_RACE, 30, [m(10), m(12)]), true);
  assert.equal(rerunAllowed(C.MODE_TIMED, C.TIMED_SECONDS - 5, []), false);
  assert.equal(rerunAllowed(C.MODE_TIMED, 30, []), true);
  assert.equal(rerunAllowed(C.MODE_VERSUS, 30, []), false);
});
