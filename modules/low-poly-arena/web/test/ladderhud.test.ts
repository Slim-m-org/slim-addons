import test from 'node:test';
import assert from 'node:assert/strict';
import { ARMS_ORDER } from '../src/armsrace.ts';
import type { ScoreRow } from '../src/session.ts';
import { ladderWeaponName, LadderWatch, ordinal, standings } from '../src/ui/ladderhud.ts';

const row = (slot: number, name: string, level: number, over: Partial<ScoreRow> = {}): ScoreRow => ({ team: -1, level, slot, name, bot: false, watching: false, queued: false, kills: level, deaths: 0, me: false, ...over });
const N = ARMS_ORDER.length;

test('standings name your level, your place and the leader', () => {
  const rows = [row(1, 'Ada', 5), row(0, 'Me', 2, { me: true }), row(2, 'Bea', 2), row(3, 'Cy', 0)];
  const s = standings(rows, N)!;
  assert.equal(s.level, 2);
  assert.equal(s.place, 2);
  assert.equal(s.players, 4);
  assert.equal(s.leader?.name, 'Ada');
  assert.equal(s.leading, false);
});

test('when you lead alone you are told so, and a shared top is a tie', () => {
  assert.equal(standings([row(0, 'Me', 4, { me: true }), row(1, 'Ada', 1)], N)!.leading, true);
  const tie = standings([row(1, 'Ada', 4), row(0, 'Me', 4, { me: true })], N)!;
  assert.equal(tie.tied, true);
  assert.equal(tie.place, 1);
});

test('somebody who is only watching, or queued, does not count', () => {
  const s = standings([row(0, 'Me', 1, { me: true }), row(1, 'Ada', N - 1, { watching: true }), row(2, 'Bea', -1, { queued: true })], N)!;
  assert.equal(s.players, 1);
  assert.equal(s.place, 1);
  assert.equal(standings([row(1, 'Ada', 3)], N), null, 'nothing to show before you are in');
});

test('the ladder names its weapons and the last one is the blade', () => {
  assert.equal(ladderWeaponName(ARMS_ORDER, N - 1), 'Kestrel Blade');
  assert.equal(ladderWeaponName(ARMS_ORDER, 0), 'Tern Pistol');
  assert.equal(ladderWeaponName(ARMS_ORDER, N), '');
  assert.deepEqual([1, 2, 3, 4, 11, 12, 21].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '21st']);
});

test('reaching the last weapon is announced once, and so is a change of lead', () => {
  const w = new LadderWatch();
  assert.deepEqual(w.notices([row(0, 'Me', 2, { me: true }), row(1, 'Ada', 3)], N), [], 'nothing on the first look');
  assert.deepEqual(w.notices([row(0, 'Me', 2, { me: true }), row(1, 'Ada', 4)], N), []);
  assert.deepEqual(w.notices([row(0, 'Me', 5, { me: true }), row(1, 'Ada', 4)], N), ['You take the lead']);
  assert.deepEqual(w.notices([row(0, 'Me', 5, { me: true }), row(1, 'Ada', N - 1)], N), ['Ada is on the blade', 'Ada takes the lead']);
  assert.deepEqual(w.notices([row(0, 'Me', 5, { me: true }), row(1, 'Ada', N - 1)], N), [], 'not again while nothing changes');
});

test('a tie for the top does not announce a new leader, and a new round starts quietly', () => {
  const w = new LadderWatch();
  w.notices([row(0, 'Me', 3, { me: true }), row(1, 'Ada', 4)], N);
  assert.deepEqual(w.notices([row(0, 'Me', 4, { me: true }), row(1, 'Ada', 4)], N), []);
  w.notices([row(0, 'Me', 0, { me: true }), row(1, 'Ada', 0)], N);
  assert.deepEqual(w.notices([row(0, 'Me', 0, { me: true }), row(1, 'Ada', 1)], N), []);
});
