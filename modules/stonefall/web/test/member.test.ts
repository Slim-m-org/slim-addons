import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../src/consts.ts';
import { returningSeat, uniqueName, whoOf } from '../src/roster.ts';
import { FakeRoom } from './room.ts';
import type { Seat } from './room.ts';

function table(members: Array<string | undefined>, names = ['Ada', 'Sam', 'Sam']) {
  const room = new FakeRoom();
  const seats: Seat[] = names.map((n, i) => room.join(n, 7, null, members[i]));
  seats[0].session.command({ c: 'set', mode: C.MODE_VERSUS, bots: 0, botLevel: 1, rounds: 3 });
  seats[0].session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 0.5);
  return { room, seats };
}

const hostOf = (room: FakeRoom) => room.seats.get(room.hostId)!.session.host!;
const memberNamed = (room: FakeRoom, who: string) => hostOf(room).members.find((m) => m.who === whoOf(who))!;

test('two people called Sam are told apart by name on every screen', () => {
  const { seats } = table(['A', 'S1', 'S2']);
  const names = seats[0].session.state()!.members.map((m) => m.name);
  assert.equal(new Set(names.map((n) => n.toLowerCase())).size, 3, names.join());
  assert.ok(names.includes('Sam') && names.includes('Sam (2)'));
  for (const s of seats) assert.deepEqual(s.session.state()!.members.map((m) => m.name), names);
});

for (const order of [['S1', 'S2'], ['S2', 'S1']]) {
  test(`both Sams reload, ${order.join(' then ')}: each gets their own seat back`, () => {
    const { room, seats } = table(['A', 'S1', 'S2']);
    const slots = new Map([['S1', memberNamed(room, 'S1').slot], ['S2', memberNamed(room, 'S2').slot]]);
    const wins = new Map([['S1', 1], ['S2', 2]]);
    for (const [k, v] of wins) memberNamed(room, k).wins = v;
    for (const k of order) room.leave(seats[k === 'S1' ? 1 : 2].id);
    room.run(1);
    for (const k of order) room.join('Sam', 7, null, k);
    room.run(1);
    for (const k of ['S1', 'S2']) {
      const m = memberNamed(room, k);
      assert.equal(m.slot, slots.get(k), `${k} slot`);
      assert.equal(m.wins, wins.get(k), `${k} wins`);
      assert.equal(m.away, false);
    }
    assert.equal(hostOf(room).members.filter((m) => !m.bot).length, 3, 'no seat was left behind or doubled');
  });
}

test('a reload after the host changed still finds the seat', () => {
  const { room, seats } = table(['A', 'S1', 'S2']);
  memberNamed(room, 'S2').wins = 2;
  room.run(1.3);
  const slot = memberNamed(room, 'S2').slot;
  room.leave(seats[0].id);
  room.run(1);
  assert.notEqual(room.hostId, seats[0].id);
  room.leave(seats[2].id);
  room.run(1);
  room.join('Sam', 7, null, 'S2');
  room.run(1);
  const m = memberNamed(room, 'S2');
  assert.equal(m.slot, slot);
  assert.equal(m.wins, 2);
  assert.equal(m.away, false);
});

test('a person who was away when the host changed is kept as away, and returns to their seat', () => {
  const { room, seats } = table(['A', 'S1', 'S2']);
  memberNamed(room, 'S1').wins = 1;
  room.run(1.3);
  const slot = memberNamed(room, 'S1').slot;
  room.leave(seats[1].id);
  room.leave(seats[0].id);
  room.run(1);
  const kept = memberNamed(room, 'S1');
  assert.ok(kept && kept.away, 'the new host still holds the seat');
  room.join('Sam', 7, null, 'S1');
  room.run(1);
  assert.equal(memberNamed(room, 'S1').slot, slot);
  assert.equal(memberNamed(room, 'S1').wins, 1);
});

test('an older server without member: one away seat with the name is handed back', () => {
  const { room, seats } = table([undefined, undefined, undefined], ['Ada', 'Bo', 'Cy']);
  const slot = hostOf(room).members.find((m) => m.name === 'Bo')!.slot;
  room.leave(seats[1].id);
  room.run(1);
  room.join('Bo');
  room.run(1);
  const m = hostOf(room).members.find((x) => x.name === 'Bo')!;
  assert.equal(m.slot, slot);
  assert.equal(m.away, false);
});

test('an older server: two away Sams are never handed to the wrong person', () => {
  const { room, seats } = table([undefined, undefined, undefined]);
  room.leave(seats[1].id);
  room.leave(seats[2].id);
  room.run(1);
  room.join('Sam');
  room.run(1);
  const humans = hostOf(room).members.filter((m) => !m.bot);
  const back = humans.filter((m) => !m.away && m.name.startsWith('Sam'));
  assert.equal(back.length, 1);
  assert.ok(back[0].late, 'a fresh seat that waits for the next round, not an old one');
  assert.equal(humans.filter((m) => m.away).length, 2);
});

test('an older server: a name someone present holds is not handed to a newcomer with the same name', () => {
  const { room, seats } = table([undefined, undefined, undefined], ['Ada', 'Sam', 'Cy']);
  room.leave(seats[1].id);
  room.join('Sam');
  room.run(1);
  room.join('Sam');
  room.run(1);
  const sams = hostOf(room).members.filter((m) => m.name.startsWith('Sam'));
  assert.equal(sams.length, 2);
  assert.equal(new Set(sams.map((m) => m.name)).size, 2);
});

test('a member value is matched before the name, so a different person under the same name gets a fresh seat', () => {
  const { room, seats } = table(['A', 'S1', 'S2']);
  room.leave(seats[1].id);
  room.run(1);
  room.join('Sam', 7, null, 'S3');
  room.run(1);
  const mine = hostOf(room).members.find((m) => m.who === whoOf('S3'))!;
  assert.ok(mine.late, 'the stranger did not take the away seat');
  assert.ok(memberNamed(room, 'S1').away, 'the away seat is still waiting for its owner');
});

test('the pure matching rules', () => {
  const base = { id: 'x', slot: 0, name: 'Sam', bot: false, level: 0, wins: 0, alive: true, place: 0, score: 0, lines: 0, sent: 0, late: false, away: true, fin: 0, who: 'k' };
  assert.equal(returningSeat([base], 'k', 'Other'), base);
  assert.equal(returningSeat([base], 'z', 'Sam'), undefined);
  assert.equal(uniqueName('Sam', [base]), 'Sam (2)');
  assert.equal(uniqueName('Ada', [base]), 'Ada');
  assert.equal(whoOf(undefined), '');
  assert.equal(whoOf('abc'), whoOf('abc'));
  assert.notEqual(whoOf('abc'), whoOf('abd'));
  assert.ok(whoOf('x'.repeat(128)).length <= 8);
});
