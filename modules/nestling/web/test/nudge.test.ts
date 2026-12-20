import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOST_SHOW_MS, NUDGE_GAP_MS } from '../src/consts.ts';
import type { Session } from '../src/session.ts';
import { parseFromHost } from '../src/wire.ts';
import { Room, some, two } from './room.ts';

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

function three(): { r: Room; pages: Session[] } {
  const r = new Room();
  const pages = [r.join('a', 'Ada', ''), r.join('b', 'Ben', ''), r.join('c', 'Cy', '')];
  pages[0].lobbyDo((t) => { t.rounds = 3; });
  pages[0].startGame();
  pages.forEach((p, i) => p.act({ t: 'k', s: i, i: 0 }));
  return { r, pages };
}

function untilPend(pages: Session[], ok: (seat: number) => boolean): number {
  const host = pages[0];
  for (let i = 0; i < 80 && !ok(host.table?.g?.pend?.seat ?? -1); i++) some(host, pages, 1);
  const seat = host.table?.g?.pend?.seat ?? -1;
  assert.ok(ok(seat));
  return seat;
}

test('a nudge is forgotten once the person has moved, and does not return on their next turn', () => {
  const { a, b } = two();
  untilSeat(a, b, 1);
  a.nudge();
  assert.notEqual(b.nudgeLine(), '');
  some(a, [a, b], 1);
  assert.equal(b.nudgeLine(), '');
  untilSeat(a, b, 1);
  assert.equal(b.nudgeLine(), '');
});

test('the wait after a nudge does not follow the sender to the next player', () => {
  const { pages } = three();
  const [a] = pages;
  const first = untilPend(pages, (s) => s !== 0);
  a.nudge();
  assert.equal(a.nudgeWait(), NUDGE_GAP_MS);
  untilPend(pages, (s) => s !== 0 && s !== first);
  assert.equal(a.nudgeWait(), 0);
  assert.equal(a.nudgeNote(), '');
  const next = a.table!.g!.pend!.seat;
  a.nudge();
  assert.match(pages[next].nudgeLine(), /Ada is waiting/);
});

test('a nudge that crosses a move reaches nobody, and one for another seat or turn is ignored', () => {
  const { pages } = three();
  const [a, b, c] = pages;
  const now = untilPend(pages, (s) => s === 2);
  assert.equal(now, 2);
  b.onMsg('a', { t: 'Z', by: 'Ada', seat: 0, v: 1 });
  assert.equal(b.nudgeLine(), '');
  c.onMsg('a', { t: 'Z', by: 'Ada', seat: 2, v: 0 });
  assert.equal(c.nudgeLine(), '', 'a nudge older than the table is ignored');
  a.onMsg('b', { t: 'nudge', seat: 1 });
  assert.equal(c.nudgeLine(), '', 'a nudge meant for the seat that already moved goes nowhere');
  a.onMsg('b', { t: 'nudge', seat: 2 });
  assert.match(c.nudgeLine(), /Ben is waiting/);
});

test('an older page nudging without a seat still reaches whoever is up', () => {
  const { a, b } = two();
  untilSeat(a, b, 1);
  b.onMsg('a', { t: 'Z', by: 'Ada' });
  assert.match(b.nudgeLine(), /Ada is waiting/);
});

test('the host answers a guest that keeps nudging at most once a second', () => {
  const { r, a, b } = two();
  untilSeat(a, b, 0);
  const replies: string[] = [];
  const real = b.onMsg.bind(b);
  b.onMsg = (from, d) => {
    if ((d as { t?: string }).t === 'Y') replies.push('Y');
    real(from, d);
  };
  for (let i = 0; i < 5; i++) a.onMsg('b', { t: 'nudge' });
  assert.equal(replies.length, 1);
  r.now += 1500;
  a.onMsg('b', { t: 'nudge' });
  assert.equal(replies.length, 2);
});
