import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../src/consts.ts';
import { FakeRoom } from './room.ts';

for (const delay of [0, 1, 3]) {
  test(`a page reloaded mid-round gets its board back when Play is pressed ${delay} s later`, () => {
    const room = new FakeRoom();
    const a = room.join('A', 7, 1, 'ma');
    const b = room.join('B', 7, 1, 'mb');
    room.join('C', 7, 1, 'mc');
    room.run(2);
    a.session.command({ c: 'set', mode: C.MODE_VERSUS, rounds: 1 });
    a.session.command({ c: 'start' });
    room.run(8);
    assert.ok(b.session.local !== null);
    room.leave(b.id);
    const back = room.join('B', 7, 1, 'mb', false);
    room.run(delay);
    back.session.sit();
    room.run(3);
    assert.ok(back.session.local !== null);
  });
}
