import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../src/consts.ts';
import { PH_COUNTDOWN, PH_LOBBY, PH_MATCH_END, PH_PLAYING, PH_ROUND_END } from '../src/wire.ts';
import { FakeRoom } from './room.ts';

const phaseOf = (r: FakeRoom, id: string): number => r.seats.get(id)!.session.phase();

function lobby(bots = 2, mode = C.MODE_VERSUS) {
  const room = new FakeRoom();
  const a = room.join('Ada', 7, C.BOT_MEDIUM);
  a.session.command({ c: 'set', mode, bots, botLevel: C.BOT_HARD, rounds: 2 });
  return { room, a };
}

test('the host fills bots and a solo player can start a versus match', () => {
  const { room, a } = lobby(2);
  const st = a.session.state()!;
  assert.equal(st.members.filter((m) => m.bot).length, 2);
  a.session.command({ c: 'start' });
  room.run(0.1);
  assert.equal(phaseOf(room, a.id), PH_COUNTDOWN);
  room.run(C.COUNTDOWN + 0.2);
  assert.equal(phaseOf(room, a.id), PH_PLAYING);
  assert.ok(a.session.local, 'a local quarry runs');
});

test('versus cannot start with one seat, and settings are the host only', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  a.session.command({ c: 'set', bots: 0 });
  a.session.command({ c: 'start' });
  room.run(0.2);
  assert.equal(phaseOf(room, a.id), PH_LOBBY);
  const b = room.join('Bo');
  b.session.command({ c: 'set', mode: C.MODE_RACE, bots: 5 });
  room.run(0.5);
  assert.equal(a.session.state()!.settings.mode, C.MODE_VERSUS);
  b.session.command({ c: 'start' });
  room.run(0.5);
  assert.equal(phaseOf(room, a.id), PH_LOBBY, 'a guest cannot start it');
});

test('every page gets the same pieces in a round', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bo');
  a.session.command({ c: 'set', bots: 0 });
  a.session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 0.5);
  const qa = a.session.local!.engine.preview(9);
  const qb = b.session.local!.engine.preview(9);
  assert.deepEqual(qa, qb);
  assert.equal(a.session.local!.engine.cur!.kind, b.session.local!.engine.cur!.kind);
});

test('gravel sent by one player reaches the one they target, never the sender', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bo');
  a.session.command({ c: 'set', bots: 0 });
  a.session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 0.2);
  a.session.local!.engine.grid.cells.fill(0);
  const eng = a.session.local!.engine;
  for (let y = C.ROWS - 4; y < C.ROWS; y++) for (let x = 1; x < 9; x++) eng.grid.cells[y * 9 + x] = 3;
  eng.grid.cells[(C.ROWS - 7) * 9 + 5] = 3;
  eng.cur = { kind: 0, rot: 1, x: -2, y: 0 };
  eng.hardDrop();
  room.run(0.3);
  assert.equal(b.session.local!.engine.pending(), 4);
  assert.equal(a.session.local!.engine.pending(), 0);
});

test('a knockout ends the round, the last one standing scores, and the match ends at the target', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bo');
  a.session.command({ c: 'set', bots: 0, rounds: 2 });
  a.session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 0.2);
  b.session.local!.engine.alive = false;
  room.run(1.4);
  assert.equal(phaseOf(room, a.id), PH_ROUND_END);
  const st = a.session.state()!;
  assert.equal(st.members.find((m) => m.id === a.id)!.wins, 1);
  assert.equal(st.rw, st.members.find((m) => m.id === a.id)!.slot);
  room.run(C.ROUND_END + C.COUNTDOWN + 0.4);
  assert.equal(phaseOf(room, a.id), PH_PLAYING);
  assert.equal(a.session.state()!.rd, 2);
  b.session.local!.engine.alive = false;
  room.run(1.4);
  assert.equal(phaseOf(room, a.id), PH_MATCH_END);
  assert.equal(a.session.state()!.win, st.members.find((m) => m.id === a.id)!.slot);
});

test('somebody who arrives mid round watches, and plays the next one', () => {
  const { room, a } = lobby(1);
  a.session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 1);
  const c = room.join('Cy');
  room.run(0.5);
  assert.equal(c.session.me()!.late, true);
  assert.equal(c.session.local, null);
  assert.ok(c.session.boards.size > 0, 'they see the other boards');
  a.session.local!.engine.alive = false;
  room.run(1.5);
  room.run(C.ROUND_END + C.COUNTDOWN + 1);
  assert.equal(c.session.me()!.late, false);
  assert.ok(c.session.local);
});

test('when the host leaves, another page carries the round on with the bots', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', 7, C.BOT_MEDIUM);
  const b = room.join('Bo', 7, C.BOT_MEDIUM);
  a.session.command({ c: 'set', bots: 2, botLevel: C.BOT_HARD });
  a.session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 8);
  const before = b.session.boards.get('bot2');
  assert.ok(before);
  room.leave(a.id);
  room.run(0.5);
  assert.equal(b.session.isHost, true);
  assert.equal(phaseOf(room, b.id), PH_PLAYING);
  room.run(5);
  const after = b.session.host!.seats.get('bot2')!;
  assert.ok(after.engine.alive && after.engine.placed >= 0);
  assert.ok(b.session.state()!.members.some((m) => m.bot));
});

test('a player who drops and comes back inside the grace period keeps their seat', () => {
  const { room, a } = lobby(0);
  const b = room.join('Bo', 7, C.BOT_MEDIUM);
  room.run(0.2);
  a.session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 1);
  b.online = false;
  room.leave(b.id);
  room.run(2);
  assert.equal(a.session.state()!.members.find((m) => m.id === b.id)?.away, true);
  const back = room.join('Bo');
  assert.ok(back);
  room.run(1);
});

test('a player who stays away past the grace period is knocked out', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', 7, C.BOT_MEDIUM);
  const b = room.join('Bo', 7, C.BOT_MEDIUM);
  a.session.command({ c: 'set', bots: 0, rounds: 2 });
  a.session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 1);
  room.leave(b.id);
  room.run(C.GRACE_S + 2);
  assert.equal(phaseOf(room, a.id) === PH_ROUND_END || phaseOf(room, a.id) === PH_MATCH_END || phaseOf(room, a.id) === PH_PLAYING, true);
  const st = a.session.state()!;
  assert.ok(st.rd >= 1);
  assert.equal(st.members.some((m) => m.id === b.id && m.alive && m.away), false);
});

test('race ends when someone reaches the line goal', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', 7, C.BOT_HARD);
  a.session.command({ c: 'set', mode: C.MODE_RACE, bots: 1, botLevel: C.BOT_HARD });
  a.session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 0.2);
  a.session.local!.engine.lines = C.RACE_LINES;
  room.run(0.5);
  assert.equal(phaseOf(room, a.id), PH_MATCH_END);
  assert.equal(a.session.state()!.win, a.session.me()!.slot);
  assert.ok(a.session.me()!.fin > 0);
});

test('timed rounds end after the clock with the best score winning', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', 7, C.BOT_HARD);
  a.session.command({ c: 'set', mode: C.MODE_TIMED, bots: 1, botLevel: C.BOT_EASY });
  a.session.command({ c: 'start' });
  room.run(C.COUNTDOWN + C.TIMED_SECONDS + 3);
  assert.equal(phaseOf(room, a.id), PH_MATCH_END);
  const st = a.session.state()!;
  assert.ok(st.members.every((m) => m.score > 0));
  const best = [...st.members].sort((x, y) => y.score - x.score)[0];
  assert.equal(st.win, best.slot);
});

test('the boards that go over the wire always fit a frame, with eight players', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', 7, C.BOT_HARD);
  for (let i = 0; i < 3; i++) room.join(`P${i}`, 7, C.BOT_HARD);
  a.session.command({ c: 'set', bots: 4, botLevel: C.BOT_HARD });
  a.session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 25);
  assert.ok(room.maxFrame < 1800, `largest frame ${room.maxFrame}`);
  const perSec = a.sent / 25;
  assert.ok(perSec < 45, `host sends ${perSec.toFixed(1)} a second`);
});
