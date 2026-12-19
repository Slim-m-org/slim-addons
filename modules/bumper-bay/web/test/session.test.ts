import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/consts.ts';
import { PH_COUNTDOWN, PH_LOBBY, PH_MATCH_END, PH_PLAYING, PH_ROUND_END } from '../src/wire.ts';
import { FakeRoom } from './room.ts';

test('the first one in is the host and the next ones see the same lobby', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bea');
  room.run(0.5);
  assert.equal(a.session.isHost, true);
  assert.equal(b.session.isHost, false);
  assert.equal(b.session.state()!.members.length, 2);
  assert.equal(b.session.me()!.name, 'Bea');
  assert.equal(b.session.phase(), PH_LOBBY);
});

test('the host starts the match and a guest sees the same phases, and a guest cannot start it', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bea');
  room.run(0.3);
  b.session.command({ c: 'start' });
  room.run(0.3);
  assert.equal(a.session.phase(), PH_LOBBY, 'a guest asking to start does nothing');
  a.session.command({ c: 'start' });
  room.run(0.3);
  assert.equal(a.session.phase(), PH_COUNTDOWN);
  assert.equal(b.session.phase(), PH_COUNTDOWN);
  room.run(C.COUNTDOWN + 0.5);
  assert.equal(b.session.phase(), PH_PLAYING);
  assert.ok(b.session.frame(room.now)!.boats.length === 2);
});

test('a guest steers its boat through the host', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bea');
  room.run(0.3);
  a.session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 0.5);
  const slot = b.session.me()!.slot;
  const x0 = b.session.frame(room.now)!.boats.find((q) => q.slot === slot)!.x;
  b.session.setMove(1, 0);
  room.run(0.5);
  const x1 = b.session.frame(room.now)!.boats.find((q) => q.slot === slot)!.x;
  assert.ok(x1 - x0 > 0.8, `moved ${x1 - x0}`);
});

test('a guest dash reaches the host once', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bea');
  room.run(0.3);
  a.session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 0.5);
  b.session.setMove(1, 0);
  room.run(0.1);
  b.session.pressDash();
  room.run(0.05);
  const boat = a.session.host!.sim.boats[b.session.me()!.slot]!;
  assert.ok(boat.dashCd > 1);
  assert.ok(a.fx.some((e) => e[0] === 2));
  assert.ok(b.fx.some((e) => e[0] === 2));
});

test('a full match with three players and a bot ends and can be played again', () => {
  const room = new FakeRoom();
  const seats = [room.join('Ada'), room.join('Bea'), room.join('Cy')];
  room.run(0.3);
  seats[0].session.command({ c: 'set', target: 3, bots: 2, fill: 4 });
  room.run(0.3);
  assert.equal(seats[2].session.state()!.members.length, 4);
  seats[0].session.command({ c: 'start' });
  const steer = (): void => {
    for (const s of seats) {
      const f = s.session.frame(room.now);
      const me = f?.boats.find((q) => q.slot === s.session.me()!.slot);
      if (me) s.session.setMove(-me.x * 0.1, -me.y * 0.1);
    }
  };
  let guard = 0;
  while (seats[2].session.phase() !== PH_MATCH_END && guard++ < 6000) room.run(0.5, steer);
  assert.equal(seats[2].session.phase(), PH_MATCH_END);
  const st = seats[2].session.state()!;
  assert.ok(st.win >= 0);
  assert.equal(st.members.find((m) => m.slot === st.win)!.wins, 3);
  seats[0].session.command({ c: 'again' });
  room.run(0.4);
  assert.equal(seats[0].session.phase(), PH_COUNTDOWN);
  assert.equal(seats[1].session.state()!.rd, 1);
});

test('no frame the host sends ever exceeds the relay limit, with eight in the room', () => {
  const room = new FakeRoom();
  const seats = Array.from({ length: 7 }, (_, i) => room.join(`P${i}`));
  seats[0].session.command({ c: 'set', bots: 2, fill: 8 });
  room.run(0.3);
  seats[0].session.command({ c: 'start' });
  assert.doesNotThrow(() => room.run(40));
  assert.ok(seats[0].sent / 40 < C.SEND_BUDGET_PER_SEC * 0.75);
  assert.ok(seats[3].sent / 40 < 12);
});

test('when the host leaves mid round another page takes over and the round goes on', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bea');
  const c = room.join('Cy');
  room.run(0.3);
  a.session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 5);
  const before = c.session.state()!;
  assert.equal(before.ph, PH_PLAYING);
  room.leave(a.id);
  room.run(0.5);
  assert.equal(b.session.isHost, true);
  assert.equal(c.session.isHost, false);
  assert.ok(b.session.state()!.ep > before.ep);
  assert.equal(b.session.state()!.members.length, 2);
  assert.equal(c.session.state()!.members.length, 2);
  assert.equal(c.session.phase(), PH_PLAYING);
  const guard = { n: 0 };
  while (c.session.phase() === PH_PLAYING && guard.n++ < 400) room.run(0.5);
  assert.equal(c.session.phase(), PH_ROUND_END);
  assert.equal(c.session.state()!.rd, 1);
});

test('a host that comes back as a guest plays on without a second host', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bea');
  room.run(0.3);
  a.session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 2);
  room.handoff(b.id);
  room.run(0.5);
  assert.equal(a.session.isHost, false);
  assert.equal(b.session.isHost, true);
  assert.equal(a.session.phase(), PH_PLAYING);
  assert.equal(a.session.state()!.members.length, 2);
  a.session.setMove(1, 0);
  room.run(0.5);
  const slot = a.session.me()!.slot;
  assert.ok(b.session.host!.sim.boats[slot]!.vx > 2);
});

test('a guest that missed a leave while dropped is reconciled on the next welcome', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bea');
  room.run(0.3);
  a.session.peers.delete(b.id);
  a.session.onWelcome({ you: a.id, host: a.id, peers: [{ id: a.id, name: 'Ada' }] });
  assert.equal(a.session.host!.humans().length, 1);
});

test('a ninth connection is the relay job, but eight real players fit with no bots', () => {
  const room = new FakeRoom();
  const seats = Array.from({ length: 8 }, (_, i) => room.join(`P${i}`));
  room.run(0.5);
  assert.equal(seats[7].session.state()!.members.length, 8);
  assert.equal(seats[7].session.state()!.members.filter((m) => m.bot).length, 0);
});
