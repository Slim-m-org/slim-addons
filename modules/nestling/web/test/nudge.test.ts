import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOST_SHOW_MS, NUDGE_GAP_MS } from '../src/consts.ts';
import type { Session } from '../src/session.ts';
import { parseFromHost } from '../src/wire.ts';
import { some, two } from './room.ts';

function untilSeat(a: Session, b: Session, seat: number): void {
  for (let i = 0; i < 60 && a.table?.g?.pend?.seat !== seat; i++) some(a, [a, b], 1);
  assert.equal(a.table?.g?.pend?.seat, seat);
}

test('a guest nudging the host reaches the host page itself', () => {
  const { a, b } = two();
  untilSeat(a, b, 0);
  b.nudge();
  assert.match(a.nudgeLine(), /Ben is waiting for you/);
});

test('the host nudging a guest reaches the guest, and the host is told it went out and when to try again', () => {
  const { r, a, b } = two();
  untilSeat(a, b, 1);
  assert.equal(a.nudgeNote(), '');
  a.nudge();
  assert.match(b.nudgeLine(), /Ada is waiting for you/);
  assert.equal(a.nudgeWait(), NUDGE_GAP_MS);
  assert.match(a.nudgeNote(), /Nudge sent\. You can nudge again in 15 s\./);
  r.now += 5000;
  assert.match(a.nudgeNote(), /in 10 s\./);
  b.nudgedBy = '';
  a.nudge();
  assert.equal(b.nudgeLine(), '');
  r.now += NUDGE_GAP_MS;
  assert.equal(a.nudgeNote(), '');
  a.nudge();
  assert.match(b.nudgeLine(), /Ada/);
});

test('a guest that nudges is told it went out, and is told when the host held it back', () => {
  const { r, a, b } = two();
  untilSeat(a, b, 0);
  b.nudge();
  assert.match(b.nudgeNote(), /Nudge sent/);
  assert.equal(b.nudgeWait(), NUDGE_GAP_MS);
  r.now += NUDGE_GAP_MS + 1;
  a.nudgedBy = '';
  a.table!.nudgeBy('b');
  b.onMsg('a', { t: 'Y', sent: false, wait: 7000 });
  assert.match(b.nudgeNote(), /Nudged a moment ago\. You can nudge again in 7 s\./);
});

test('the nudge line fades after a few seconds', () => {
  const { r, a, b } = two();
  untilSeat(a, b, 1);
  a.nudge();
  assert.notEqual(b.nudgeLine(), '');
  r.now += LOST_SHOW_MS + 1;
  assert.equal(b.nudgeLine(), '');
});

test('nobody is nudged when it is your own move, and the sender hears so', () => {
  const { a, b } = two();
  untilSeat(a, b, 0);
  a.nudge();
  assert.equal(b.nudgeLine(), '');
  assert.equal(a.nudgeWait(), 0);
  assert.match(a.nudgeNote(), /nobody to nudge/);
});

test('the table holds a second nudge for the same person and says how long', () => {
  const { r, a, b } = two();
  untilSeat(a, b, 1);
  const t = a.table!;
  assert.equal(t.nudgeBy('a').sent.length, 1);
  r.now += 4000;
  const again = t.nudgeBy('a');
  assert.deepEqual(again.sent, []);
  assert.equal(again.wait, NUDGE_GAP_MS - 4000);
});

test('an older page ignores the new reply, and a bad one is dropped', () => {
  assert.deepEqual(parseFromHost({ t: 'Y', sent: true, wait: 15000 }), { t: 'Y', sent: true, wait: 15000 });
  assert.equal(parseFromHost({ t: 'Y', sent: 'yes', wait: 1 }), null);
  assert.equal(parseFromHost({ t: 'Y', sent: true, wait: -5 }), null);
  assert.equal(parseFromHost({ t: 'Y2' }), null);
});
