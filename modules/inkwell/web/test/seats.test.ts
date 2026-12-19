import assert from 'node:assert/strict';
import test from 'node:test';
import { tookPart } from '../src/stats.ts';
import { FakeRoom, type Member } from './room.ts';

const players = (room: FakeRoom): Array<{ id: string; name: string; score: number; here: boolean }> => room.host.session.state?.players ?? [];

// Two Adas and a Bo, and a turn in which one Ada solves the word.
function scoredNamesake(withMember = true): { room: FakeRoom; scorer: Member; other: Member; score: number } {
  const room = new FakeRoom();
  const first = room.join('Ada', withMember ? 'member-one' : undefined);
  const second = room.join('Ada', withMember ? 'member-two' : undefined);
  room.join('Bo', withMember ? 'member-bo' : undefined);
  room.join('Cy', withMember ? 'member-cy' : undefined);
  room.host.session.start();
  room.settle();
  const word = room.startTurnDrawing();
  const d = room.drawer();
  room.advance(1000);
  const scorer = [first, second].find((m) => m !== d) as Member;
  scorer.session.guess(word);
  room.settle();
  return { room, scorer, other: scorer === first ? second : first, score: players(room).find((p) => p.id === scorer.id)?.score ?? 0 };
}

test('two players with one name are told apart by a number on every screen', () => {
  const room = new FakeRoom();
  room.join('Ada', 'member-one');
  room.join('Ada', 'member-two');
  assert.deepEqual(players(room).map((p) => p.name), ['Ada', 'Ada (2)']);
});

test('a namesake who reloads gets their own seat and score back, whichever Ada drops', () => {
  for (const which of ['scorer', 'other'] as const) {
    const { room, scorer, other, score } = scoredNamesake();
    const gone = which === 'scorer' ? scorer : other;
    const seats = players(room).length;
    const before = players(room).find((p) => p.id === gone.id)?.score;
    room.leave(gone);
    const back = room.join('Ada', gone.member);
    const now = players(room);
    assert.equal(now.length, seats);
    assert.equal(now.find((p) => p.id === back.id)?.score, before);
    assert.equal(now.filter((p) => !p.here).length, 0);
    assert.ok(score > 0);
  }
});

test('both namesakes reload, in either order, and each gets their own seat', () => {
  for (const order of [0, 1]) {
    const { room, scorer, other, score } = scoredNamesake();
    const otherScore = players(room).find((p) => p.id === other.id)?.score ?? 0;
    room.leave(scorer);
    room.leave(other);
    const [m1, m2] = order === 0 ? [scorer.member, other.member] : [other.member, scorer.member];
    const a = room.join('Ada', m1);
    const b = room.join('Ada', m2);
    const now = players(room);
    const mine = (m: Member): number | undefined => now.find((p) => p.id === m.id)?.score;
    assert.equal(mine(order === 0 ? a : b), score);
    assert.equal(mine(order === 0 ? b : a), otherScore);
    assert.equal(now.length, 4);
  }
});

test('a stranger with the same name and another member id cannot take an away seat', () => {
  const { room, scorer, score } = scoredNamesake();
  room.leave(scorer);
  const stranger = room.join('Ada', 'member-stranger');
  const now = players(room);
  assert.equal(now.find((p) => p.id === stranger.id)?.score, 0);
  assert.ok(now.some((p) => !p.here && p.score === score));
});

test('a reload after the host changed still finds the seat, because the snapshot carries the member', () => {
  const { room, scorer, other, score } = scoredNamesake();
  const old = room.host;
  room.leave(old);
  assert.notEqual(room.host, old);
  const reader = old === scorer ? other : scorer;
  room.leave(reader);
  const back = room.join(reader.name, reader.member);
  const wasScore = old === scorer ? score : 0;
  const returned = players(room).find((p) => p.id === back.id);
  assert.equal(returned?.score, reader === scorer ? score : wasScore);
});

test('an older relay without a member id falls back to the name, only when exactly one seat has it', () => {
  const room = new FakeRoom();
  room.join('Ada');
  const bo = room.join('Bo');
  room.host.session.start();
  room.settle();
  room.leave(bo);
  const back = room.join('Bo');
  assert.equal(players(room).filter((p) => p.name === 'Bo').length, 1);
  assert.ok(players(room).find((p) => p.id === back.id));
  const { room: r2, scorer } = scoredNamesake(false);
  r2.leave(scorer);
  const fresh = r2.join('Ada');
  assert.equal(players(r2).find((p) => p.id === fresh.id)?.score, 0);
  assert.equal(players(r2).filter((p) => !p.here).length, 1);
});

test('a member id that is too long or missing is ignored, never trusted', async () => {
  const { seatKey } = await import('../src/seat.ts');
  assert.equal(seatKey(undefined), '');
  assert.equal(seatKey('a'), seatKey('a'));
  assert.notEqual(seatKey('a'), seatKey('b'));
  assert.ok(seatKey('x'.repeat(128)).length <= 14);
});

test('joining while the word of a turn is being shown counts as watching it, until the next turn', () => {
  const room = new FakeRoom();
  for (const n of ['Ada', 'Bo', 'Cy']) room.join(n, `member-${n}`);
  room.host.session.start();
  room.settle();
  const word = room.startTurnDrawing();
  room.advance(1000);
  for (const m of room.members.filter((x) => x !== room.drawer())) m.session.guess(word);
  room.advance(3000);
  assert.equal(room.host.session.state?.phase, 'reveal');
  const late = room.join('Di', 'member-Di');
  const seat = () => room.host.session.state?.players.find((p) => p.id === late.id);
  assert.equal(tookPart('reveal', seat()), false);
  for (let i = 0; i < 200 && room.host.session.state?.phase === 'reveal'; i++) room.advance(100);
  assert.equal(tookPart('choose', seat()), true);
});
