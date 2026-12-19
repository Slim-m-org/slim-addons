import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FakeRoom } from './room.ts';

test('a guest who pressed Play while a new host was still asking is seated once it has asked', () => {
  const room = new FakeRoom();
  const a = room.join('A', 7, null, 'ma');
  room.join('B', 7, null, 'mb');
  const c = room.join('C', 7, null, 'mc');
  room.leave(a.id);
  room.run(2);
  const host = room.seats.get(room.hostId)!.session.host!;
  assert.ok(host.byId(c.id), 'the guest has a seat');
});
