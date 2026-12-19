import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../src/consts.ts';
import { PH_PLAYING } from '../src/wire.ts';
import { FakeRoom } from './room.ts';

function knockedOut(mode = C.MODE_VERSUS) {
  const room = new FakeRoom();
  const host = room.join('Ada');
  const guest = room.join('Bo');
  host.session.command({ c: 'set', mode, bots: 1, botLevel: 0, rounds: 3 });
  host.session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 1);
  guest.session.local!.engine.alive = false;
  room.run(3);
  return { room, host, guest };
}

test('someone knocked out of a versus round may practice, and a live player may not', () => {
  const { host, guest } = knockedOut();
  assert.equal(guest.session.spectating, true);
  assert.equal(guest.session.canPractice, true);
  assert.equal(host.session.canPractice, false);
  guest.session.startPractice();
  assert.ok(guest.session.practice?.engine.alive);
  host.session.startPractice();
  assert.equal(host.session.practice, null);
});

test('a practice run sends nothing to the others and keys go to it, not to the followed board', () => {
  const { room, host, guest } = knockedOut();
  guest.session.startPractice();
  const run = guest.session.practice!;
  const before = JSON.stringify(host.session.boards.get(guest.id) ?? null);
  const hostFocus = guest.session.focus;
  guest.session.press('right', true);
  guest.session.press('right', false);
  assert.equal(guest.session.focus, hostFocus);
  for (let i = 0; i < 6; i++) {
    guest.session.press('hard', true);
    guest.session.press('hard', false);
    room.run(0.3);
  }
  assert.ok(run.engine.placed >= 6, `placed ${run.engine.placed}`);
  assert.equal(JSON.stringify(host.session.boards.get(guest.id) ?? null), before);
  const m = host.session.state()!.members.find((x) => x.id === guest.id)!;
  assert.equal(m.score, 0);
  assert.equal(m.alive, false);
});

test('a run that ends starts over by itself, and stopping hands the arrows back to following', () => {
  const { room, guest } = knockedOut();
  guest.session.startPractice();
  const first = guest.session.practice!;
  first.engine.alive = false;
  room.run(2);
  assert.notEqual(guest.session.practice, first);
  assert.ok(guest.session.practice!.engine.alive);
  guest.session.stopPractice();
  assert.equal(guest.session.practice, null);
  assert.equal(guest.session.watching, true);
});

test('practice ends with the round', () => {
  const { room, host, guest } = knockedOut();
  guest.session.startPractice();
  host.session.local!.engine.alive = false;
  room.run(4);
  assert.notEqual(host.session.state()!.ph, PH_PLAYING);
  assert.equal(guest.session.practice, null);
  assert.equal(guest.session.canPractice, false);
});

test('a late joiner can watch with the arrows and practice, and race keeps its own rerun instead', () => {
  const room = new FakeRoom();
  const host = room.join('Ada');
  host.session.command({ c: 'set', mode: C.MODE_VERSUS, bots: 2, botLevel: 0, rounds: 3 });
  host.session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 1);
  const late = room.join('Cy');
  room.run(1);
  assert.equal(late.session.me()?.late, true);
  assert.equal(late.session.spectating, true);
  late.session.press('right', true);
  late.session.press('right', false);
  const first = late.session.focus;
  assert.notEqual(first, '');
  late.session.press('right', true);
  late.session.press('right', false);
  assert.notEqual(late.session.focus, first);
  late.session.startPractice();
  assert.ok(late.session.practice);
  const race = knockedOut(C.MODE_RACE);
  assert.equal(race.guest.session.canRerun, true);
  assert.equal(race.guest.session.canPractice, false);
});

test('co-op has no spectating', () => {
  const { guest } = knockedOut(C.MODE_COOP);
  assert.equal(guest.session.spectating, false);
});

test('new handling settings reach a running practice run at once', () => {
  const { guest } = knockedOut();
  guest.session.startPractice();
  const run = guest.session.practice!;
  guest.session.setHandling({ das: 0.04, arr: 0, sdf: 40, tdas: 0.1 });
  assert.equal(run.engine.softRate, 40);
  assert.equal(guest.session.local!.engine.softRate, 40);
});
