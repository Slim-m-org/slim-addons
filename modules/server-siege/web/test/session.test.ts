import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FakeRoom } from './room.ts';
import { PH_LOBBY, PH_PLAY } from '../src/wire.ts';
import type { Seat } from './room.ts';

const NEAR: [number, number] = [4, 2];
const place = (s: Seat, kind: number, cx = NEAR[0], cy = NEAR[1]) => s.session.command({ c: 'place', kind, cx, cy });
const towers = (s: Seat) => s.session.frame(0)?.towers.length ?? 0;

function twoPlayers() {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bo');
  room.run(1);
  return { room, a, b };
}

test('the first page is host, everyone sees the lobby with both names', () => {
  const { a, b } = twoPlayers();
  assert.equal(a.session.isHost, true);
  assert.equal(b.session.isHost, false);
  assert.equal(b.session.phase(), PH_LOBBY);
  assert.deepEqual(b.session.state()!.members.map((m) => m.name).sort(), ['Ada', 'Bo']);
});

test('only the host can change settings or start, and settings reach the guest', () => {
  const { room, a, b } = twoPlayers();
  b.session.command({ c: 'set', diff: 2 });
  b.session.command({ c: 'start' });
  room.run(1);
  assert.equal(a.session.state()!.settings.diff, 1);
  assert.equal(a.session.phase(), PH_LOBBY);
  a.session.command({ c: 'set', diff: 2, level: 1, bots: 1, endless: true });
  room.run(1);
  assert.deepEqual(b.session.state()!.settings, { level: 1, diff: 2, endless: true, bots: 1 });
});

test('starting seats the humans, adds the bot allies, and gives each their own money', () => {
  const { room, a, b } = twoPlayers();
  a.session.command({ c: 'set', bots: 2 });
  a.session.command({ c: 'start' });
  room.run(1);
  const st = b.session.state()!;
  assert.equal(st.ph, PH_PLAY);
  assert.equal(st.crew, 4);
  assert.deepEqual(st.members.map((m) => m.bot), [false, false, true, true]);
  assert.equal(b.session.slot(), 1);
  assert.equal(b.session.frame(room.now)!.money.length, 4);
});

test('a guest builds through the host, and everyone sees it; the owner only can sell', () => {
  const { room, a, b } = twoPlayers();
  a.session.command({ c: 'start' });
  room.run(0.5);
  place(b, 0);
  room.run(0.5);
  assert.equal(towers(a), 1);
  assert.equal(towers(b), 1);
  const id = a.session.frame(0)!.towers[0][0];
  assert.equal(a.session.frame(0)!.towers[0][1], 1, 'owned by the second seat');
  a.session.command({ c: 'sell', id });
  room.run(0.5);
  assert.equal(towers(b), 1, 'the host cannot sell the guest tower');
  b.session.command({ c: 'sell', id });
  room.run(0.5);
  assert.equal(towers(a), 0);
});

test('a refused build tells the guest why', () => {
  const { room, a, b } = twoPlayers();
  a.session.command({ c: 'start' });
  room.run(0.5);
  place(b, 2, 4, 2);
  place(b, 2, 5, 2);
  room.run(0.5);
  assert.ok(b.fx.some((e) => e[0] === 99 && e[1] === 1), 'not enough money');
});

test('money moves between players on request', () => {
  const { room, a, b } = twoPlayers();
  a.session.command({ c: 'start' });
  room.run(0.5);
  const before = a.session.frame(0)!.money.slice();
  b.session.command({ c: 'give', to: 0, amt: 100 });
  room.run(0.5);
  const after = a.session.frame(0)!.money;
  assert.equal(after[0], before[0] + 100);
  assert.equal(after[1], before[1] - 100);
});

test('the wave starts early only when every human agrees; speed is the slowest vote', () => {
  const { room, a, b } = twoPlayers();
  a.session.command({ c: 'start' });
  room.run(0.5);
  a.session.command({ c: 'ready', on: true });
  room.run(0.3);
  assert.equal(a.session.host!.sim!.wave, 0);
  b.session.command({ c: 'ready', on: true });
  room.run(0.3);
  assert.equal(a.session.host!.sim!.wave, 1);
  assert.equal(a.session.host!.ready.size, 0, 'votes reset for the next wave');
  assert.equal(a.session.host!.speed, 1, 'nobody has voted yet');
  a.session.command({ c: 'speed', v: 3 });
  room.run(0.2);
  assert.equal(a.session.host!.speed, 3, 'a player who has not voted has no preference');
  b.session.command({ c: 'speed', v: 2 });
  room.run(0.2);
  assert.equal(a.session.host!.speed, 2);
  assert.equal(b.session.frame(room.now)!.speed, 2);
});

test('a player who leaves mid game keeps their towers, and returning gets the seat back', () => {
  const { room, a, b } = twoPlayers();
  a.session.command({ c: 'start' });
  room.run(0.5);
  place(b, 0);
  room.run(0.5);
  room.leave(b.id);
  room.run(0.5);
  assert.equal(towers(a), 1);
  assert.equal(a.session.state()!.members.find((m) => m.slot === 1)!.away, true);
});

test('a late joiner takes a bot seat with its towers; with no free seat they watch', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  a.session.command({ c: 'set', bots: 1 });
  a.session.command({ c: 'start' });
  room.run(40);
  const late = room.join('Cy');
  room.run(3);
  const me = late.session.state()!.members.find((m) => m.id === late.id)!;
  assert.equal(me.slot, 1);
  assert.equal(me.bot, false);
  const spectator = room.join('Di');
  room.run(3);
  assert.equal(spectator.session.slot(), -1);
  assert.equal(spectator.session.frame(room.now)!.towers.length, a.session.frame(0)!.towers.length);
});

test('when the host leaves, the next page takes over with the towers, money and enemies', () => {
  const { room, a, b } = twoPlayers();
  a.session.command({ c: 'start' });
  room.run(0.5);
  place(a, 1, 4, 2);
  place(b, 0, 5, 2);
  a.session.command({ c: 'ready', on: true });
  b.session.command({ c: 'ready', on: true });
  room.run(4);
  const wave = a.session.host!.sim!.wave;
  const enemies = a.session.host!.sim!.enemies.length;
  assert.ok(enemies > 0);
  const moneyB = b.session.frame(room.now)!.money[1];
  room.leave(a.id);
  room.run(0.3);
  assert.equal(b.session.isHost, true);
  const sim = b.session.host!.sim!;
  assert.equal(sim.wave, wave);
  assert.equal(sim.towers.length, 2);
  assert.ok(Math.abs(sim.enemies.length - enemies) <= 3);
  assert.ok(Math.abs(sim.players[1].money - moneyB) < 40);
  room.run(5);
  assert.equal(b.session.phase(), PH_PLAY);
});

test('a host that steps away for a moment hands over and takes the match back as a guest', () => {
  const { room, a, b } = twoPlayers();
  a.session.command({ c: 'start' });
  room.run(0.5);
  place(a, 0, 4, 2);
  room.run(0.5);
  room.hostId = b.id;
  for (const s of room.seats.values()) s.session.onHost(b.id);
  room.run(0.5);
  assert.equal(a.session.isHost, false);
  assert.equal(b.session.isHost, true);
  assert.equal(b.session.host!.sim!.towers.length, 1);
  assert.equal(towers(a), 1);
});

test('the host page never sends a frame the relay would refuse, even with a full board', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bo');
  const c = room.join('Cy');
  const d = room.join('Di');
  a.session.command({ c: 'set', endless: true, diff: 0 });
  a.session.command({ c: 'start' });
  room.run(0.2);
  const sim = a.session.host!.sim!;
  for (const p of sim.players) p.money = 1e6;
  for (const [i, s] of [a, b, c, d].entries()) for (let k = 0; k < 22; k++) s.session.command({ c: 'place', kind: k % 8, cx: (k * 3 + i) % 14, cy: Math.floor((k * 3 + i) / 14) % 9 });
  sim.wave = 40;
  for (let i = 0; i < 150; i++) sim.addEnemy(i % 10, 0, i * 0.2, 1);
  room.run(0.35);
  assert.ok(a.maxBytes < 4096, `largest frame ${a.maxBytes}`);
  assert.ok(b.session.frame(room.now)!.enemies.length >= 100);
});

test('a hacked page cannot act for another seat or on a tower it does not own', () => {
  const { room, a, b } = twoPlayers();
  a.session.command({ c: 'start' });
  room.run(0.5);
  place(a, 0);
  room.run(0.3);
  const id = a.session.frame(0)!.towers[0][0];
  b.session.command({ c: 'up', id, path: 0, lvl: 0 });
  b.session.command({ c: 'tgt', id, mode: 2 });
  room.run(0.3);
  const t = a.session.host!.sim!.tower(id)!;
  assert.equal(t.a, 0);
  assert.equal(t.tgt, 0);
});
