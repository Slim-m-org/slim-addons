import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../src/consts.ts';
import { PH_MATCH_END, PH_PLAYING } from '../src/wire.ts';
import { FakeRoom } from './room.ts';

function coop(humans: number, bots: number) {
  const room = new FakeRoom();
  const seats = [room.join('Ada', 7, C.BOT_HARD)];
  for (let i = 1; i < humans; i++) seats.push(room.join(`P${i}`, 7, C.BOT_HARD));
  seats[0].session.command({ c: 'set', mode: C.MODE_COOP, bots, botLevel: C.BOT_HARD });
  seats[0].session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 0.2);
  return { room, seats };
}

test('a co-op board is wide enough for every lane and shared by reference on the host', () => {
  const { seats } = coop(2, 1);
  const st = seats[0].session.state()!;
  assert.equal(st.team.width, 4 + 5 * 3);
  assert.equal(seats[0].session.local!.engine.grid, seats[0].session.host!.coop);
  assert.equal(seats[1].session.local!.engine.grid.w, st.team.width);
});

test('lanes start in different places on the board', () => {
  const { seats } = coop(3, 0);
  const xs = seats.map((s) => s.session.local!.engine.cur!.x);
  assert.equal(new Set(xs).size, 3);
});

test('a piece a guest locks reaches the host and every other page', () => {
  const { room, seats } = coop(2, 0);
  const [a, b] = seats;
  const eng = b.session.local!.engine;
  eng.hardDrop();
  room.run(0.5);
  assert.equal(a.session.host!.coop!.top() < C.ROWS, true);
  assert.deepEqual([...a.session.host!.coop!.cells], [...a.session.coopGrid!.cells]);
  assert.deepEqual([...b.session.coopGrid!.cells], [...a.session.host!.coop!.cells]);
});

test('a lock on cells that are already taken is refused and the board stays as the host has it', () => {
  const { room, seats } = coop(2, 0);
  const [a, b] = seats;
  a.session.local!.engine.hardDrop();
  room.run(0.3);
  const before = [...a.session.host!.coop!.cells];
  const cells = a.session.host!.coop!.cells;
  const taken = cells.findIndex((v) => v !== 0);
  const x = taken % a.session.host!.coop!.w;
  const y = Math.floor(taken / a.session.host!.coop!.w);
  a.session.host!.handle(b.id, { m: 'lk', rd: 1, k: 2, c: [x, y, x + 1, y, x, y - 1, x + 1, y - 1] });
  assert.deepEqual([...a.session.host!.coop!.cells], before);
});

test('rows the team clears count for everyone, whoever placed the piece', () => {
  const { room, seats } = coop(2, 0);
  const [a] = seats;
  const g = a.session.host!.coop!;
  for (let x = 1; x < g.w; x++) g.cells[(C.ROWS - 1) * g.w + x] = 3;
  const eng = a.session.local!.engine;
  eng.cur = { kind: 0, rot: 1, x: -2, y: 0 };
  eng.hardDrop();
  room.run(0.6);
  assert.ok(a.session.state()!.team.lines >= 1, 'the dropped bar cleared the filled row');
  assert.equal(seats[1].session.coop!.lines, a.session.state()!.team.lines, 'both pages count the same rows');
  assert.ok(a.session.state()!.team.score > 0);
});

test('the run ends when every lane is out, and the stack rises as pieces land', () => {
  const { room, seats } = coop(1, 1);
  const [a] = seats;
  room.run(60);
  assert.ok(a.session.state()!.team.rise >= 1, `rise ${a.session.state()!.team.rise}`);
  a.session.local!.engine.alive = false;
  for (const s of a.session.host!.seats.values()) s.engine.alive = false;
  for (const m of a.session.host!.members.filter((x) => x.bot)) a.session.host!.knockOut(m);
  room.run(2.5);
  assert.equal(a.session.phase(), PH_MATCH_END);
});

test('more than four people leaves the others watching', () => {
  const room = new FakeRoom();
  const seats = Array.from({ length: 5 }, (_, i) => room.join(`P${i}`, 7, C.BOT_MEDIUM));
  seats[0].session.command({ c: 'set', mode: C.MODE_COOP, bots: 0 });
  seats[0].session.command({ c: 'start' });
  room.run(C.COUNTDOWN + 0.3);
  assert.equal(seats[0].session.phase(), PH_PLAYING);
  assert.equal(seats[4].session.local, null);
  assert.equal(seats[4].session.me()!.late, true);
});
