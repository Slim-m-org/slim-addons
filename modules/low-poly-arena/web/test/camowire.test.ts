import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMO_MAX } from '../src/camo.ts';
import { parseCmd, parseRoster } from '../src/wire.ts';
import { FakeRoom } from './room.ts';

test('a camo command takes whole ids in range only', () => {
  assert.deepEqual(parseCmd({ t: 'c', c: 'camo', v: 7 }), { c: 'camo', v: 7 });
  assert.deepEqual(parseCmd({ t: 'c', c: 'camo', v: 0 }), { c: 'camo', v: 0 });
  for (const v of [-1, CAMO_MAX + 1, 'x', null, NaN]) assert.equal(parseCmd({ t: 'c', c: 'camo', v }), null);
});

test('a roster carries the camos in its order, and an old roster without them still reads', () => {
  const base = { t: 'r', k: 1, s: [[0, 0, 'a']], m: [0, 5000, 1], pt: [], x: 0, o: [0, 1, 0] };
  assert.deepEqual(parseRoster({ ...base, cm: [5] })?.cm, [5]);
  assert.equal(parseRoster(base)?.cm, undefined);
  assert.equal(parseRoster({ ...base, cm: [CAMO_MAX + 1] }), null);
});

test('everyone sees a player choose a camo, late joiners too, and it survives the host leaving', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', false);
  const b = room.join('Bea', false);
  const c = room.join('Cy', false);
  room.run(3);
  b.session.setCamo(9);
  room.run(3);
  const slotOf = (m: typeof a): number => m.session.mySlot;
  for (const m of [a, b, c]) assert.equal(m.session.camoOf(slotOf(b)), 9, `${m.name} sees Bea's camo`);
  assert.equal(a.session.camoOf(slotOf(c)), 0);
  const late = room.join('Di', false);
  room.run(3);
  assert.equal(late.session.camoOf(slotOf(b)), 9);
  room.leave(a);
  room.run(5);
  for (const m of [b, c, late]) assert.equal(m.session.camoOf(slotOf(b)), 9, `${m.name} still sees it after the handover`);
  b.session.setCamo(0);
  room.run(3);
  assert.equal(c.session.camoOf(slotOf(b)), 0);
});

test('a camo id out of range from a peer is ignored by the host', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', false);
  const b = room.join('Bea', false);
  room.run(3);
  a.session.host!.handleCmd(b.id, { c: 'camo', v: CAMO_MAX + 5 });
  room.run(2);
  assert.equal(a.session.camoOf(b.session.mySlot), 0);
});
