import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FakeRoom } from './room.ts';
import { leftOut } from '../src/seating.ts';

test('the lobby names exactly the people the next start leaves out', () => {
  const room = new FakeRoom();
  const seats = ['Ada', 'Bo', 'Cy', 'Di', 'Ed', 'Flo'].map((n) => room.join(n, 7, `m${n}`));
  const host = seats[0];
  room.run(1);
  host.session.command({ c: 'start' });
  room.run(1);
  host.session.command({ c: 'lobby' });
  room.run(1);
  const late = room.join('Gus', 7, 'mGus');
  room.run(2);
  const roster = host.session.state()!.members;
  const watching = leftOut(roster).map((m) => m.id);
  host.session.command({ c: 'start' });
  room.run(1);
  const after = host.session.state()!.members;
  const sitting = after.filter((m) => m.slot >= 0).map((m) => m.id);
  assert.equal(sitting.length, 4);
  assert.deepEqual([...watching].sort(), after.filter((m) => m.slot < 0).map((m) => m.id).sort());
  assert.ok(sitting.includes(late.id), 'a newcomer who has not sat yet gets a seat before someone who did');
});

test('with four or fewer people nobody is left out', () => {
  const room = new FakeRoom();
  const seats = ['Ada', 'Bo', 'Cy'].map((n) => room.join(n));
  room.run(1);
  assert.equal(leftOut(seats[0].session.state()!.members).length, 0);
});
