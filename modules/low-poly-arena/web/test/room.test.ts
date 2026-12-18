import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeRoom } from './room.ts';
import { buildNav, findPath, nearestNode } from '../src/nav.ts';
import { navOf } from '../src/maps.ts';
import { world } from './room.ts';
import { Track } from '../src/interp.ts';

const rows = (room: FakeRoom) => room.members[0].session.scoreboard().map((r) => `${r.name}:${r.kills}/${r.deaths}`).join(' ');

test('late joiners get in, bots make room, and everyone sees the same scoreboard names', () => {
  const room = new FakeRoom();
  room.join('Ada');
  room.run(10);
  const late = room.join('Cy');
  room.run(3);
  assert.ok(late.session.ready(), 'late joiner is placed');
  assert.equal(late.session.humanCount(), 2);
  assert.equal(late.session.botCount(), 4);
  const names = (m: typeof late) => m.session.scoreboard().map((r) => r.name).sort().join(',');
  assert.equal(names(late), names(room.members[0]));
});

test('when the host leaves, the next one carries on with scores, bots and clock intact', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bea');
  const c = room.join('Cy');
  room.run(40);
  const before = new Map(b.session.scoreboard().map((r) => [r.name, r]));
  const clockBefore = b.session.clockLeftMs();
  const botNames = b.session.scoreboard().filter((r) => r.bot).map((r) => r.name);
  assert.equal(room.hostId, a.id);
  room.leave(a);
  assert.equal(room.hostId, b.id);
  room.run(2);
  assert.ok(b.session.isHost && !c.session.isHost);
  const after = new Map(b.session.scoreboard().map((r) => [r.name, r]));
  for (const bot of botNames) assert.ok(after.has(bot), `bot ${bot} survived`);
  assert.ok(!after.has('Ada'));
  for (const [name, row] of after) {
    const was = before.get(name);
    if (was) assert.ok(row.kills >= was.kills && row.deaths >= was.deaths, `${name} kept its score ${was.kills} -> ${row.kills}`);
  }
  assert.ok(Math.abs(clockBefore - b.session.clockLeftMs() - 2000) < 1500, `clock ${clockBefore} -> ${b.session.clockLeftMs()}`);
  assert.equal(c.session.humanCount(), 2);
  const total = () => [...b.session.host!.ents.values()].reduce((s, e) => s + e.kills, 0);
  const k0 = total();
  room.run(30);
  assert.ok(total() > k0, 'the match goes on');
  assert.equal(rows(room), c.session.scoreboard().map((r) => `${r.name}:${r.kills}/${r.deaths}`).join(' '));
});

test('a host change is survived twice in a row', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  room.join('Bea');
  const c = room.join('Cy');
  room.run(15);
  room.leave(a);
  room.run(10);
  room.leave(room.host());
  room.run(10);
  assert.equal(room.hostId, c.id);
  assert.ok(c.session.isHost);
  assert.equal(c.session.humanCount(), 1);
  assert.equal(c.session.botCount(), 5);
  assert.ok(c.session.ready());
});

test('a message from someone who is not the host cannot move the world', () => {
  const room = new FakeRoom();
  room.join('Ada');
  const b = room.join('Bea');
  room.run(5);
  const hp = b.session.hp;
  b.session.onMsg('not-the-host', { t: 'w', k: 1, T: 1, part: 0, parts: 1, e: [[b.session.mySlot, 0, 0, 0, 0, 0, 1, 1, 0, 99, 99, 9]], ev: [], sh: [], pk: 0, m: [0, 1, 1] });
  assert.equal(b.session.hp, hp);
  const r = b.session.scoreboard();
  assert.ok(r.every((x) => x.kills < 99));
});

test('a stranger cannot make themselves the host or change the arena', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bea');
  room.run(5);
  const before = a.session.host!.ents.size;
  for (const c of ['stress', 'map', 'mode', 'bots', 'level']) b.session.host === null && a.session.onMsg('p2', { t: 'c', c, v: 1 });
  room.run(1);
  assert.equal(a.session.host!.stress, false);
  assert.equal(a.session.host!.ents.size, before);
  assert.equal(a.session.host!.world.id, 0);
  a.session.onMsg('p2', { t: 'w', k: 1 });
});

test('twelve people and the stress bots stay far inside 60 messages a second and 4096 bytes', () => {
  const room = new FakeRoom();
  for (let i = 0; i < 12; i++) room.join(`P${i}`);
  room.run(5);
  room.members[3].session.setStress(true);
  room.run(25);
  const host = room.host();
  const report = room.members.map((m) => ({ name: m.name, host: m.id === room.hostId, sent: m.sent, perSec: m.sent / 30, peak: room.maxRate(m), maxFrame: m.maxFrame }));
  const worst = report.reduce((a, b) => (b.peak > a.peak ? b : a));
  const frame = Math.max(...report.map((r) => r.maxFrame));
  console.log(`budget: host peak ${room.maxRate(host)} msg/s, client peak ${Math.max(...report.filter((r) => !r.host).map((r) => r.peak))} msg/s, largest frame ${frame} B, entities ${host.session.host!.ents.size}`);
  console.log(`budget: host avg ${(host.sent / 30).toFixed(1)}/s ${(host.sentBytes / 30 / 1024).toFixed(1)} KB/s; client avg ${(room.members[1].sent / 30).toFixed(1)}/s ${(room.members[1].sentBytes / 30 / 1024).toFixed(1)} KB/s`);
  assert.ok(worst.peak <= 45, `peak ${worst.peak}`);
  assert.ok(frame < 4096);
  assert.equal(host.session.host!.humans().length, 12);
});

test('the nav graph connects every spawn to every other, across both levels', () => {
  const nav = navOf(0);
  assert.ok(nav.length > 300);
  const spawn = world.spawns.map((s) => nearestNode(nav, s.x, s.y, s.z));
  for (const s of spawn) {
    const p = findPath(nav, spawn[0], s);
    assert.ok(p.length > 0, `no path to node ${s}`);
  }
  const deck = world.spawns.findIndex((s) => s.y > 3);
  const path = findPath(nav, spawn[0], spawn[deck]);
  assert.ok(path.some((i) => nav[i].y > 1 && nav[i].y < 3), 'the route climbs a ramp');
  assert.ok(buildNav(world).length === nav.length, 'nav is deterministic');
});

test('other players are interpolated, extrapolated briefly, and do not slide on respawn', () => {
  const rec = (x: number, rc = 1) => ({ slot: 1, x, y: 0, z: 0, yaw: 0, pitch: 0, flags: 1, hp: 100, w: 0, kills: 0, deaths: 0, rc, ph: 0 });
  const t = new Track(rec(0));
  t.push(0, rec(0));
  t.push(50, rec(100));
  t.push(100, rec(200));
  assert.ok(Math.abs(t.at(75)!.x - 1.5) < 1e-9);
  assert.ok(Math.abs(t.at(125)!.x - 2.5) < 1e-9, 'extrapolates');
  assert.ok(t.at(2000)!.x <= 2 + 0.02 * 250 + 1e-6, 'but only briefly');
  assert.equal(t.at(2000)!.speed, 0);
  t.push(150, rec(5000, 2));
  assert.equal(t.at(120)!.x, 50);
});

test('a visitor who has not pressed Play is watching, untouched, and joins when they do', () => {
  const room = new FakeRoom();
  room.join('Ada');
  const v = room.join('Vic', false);
  room.run(20);
  const row = () => v.session.scoreboard().find((r) => r.name === 'Vic')!;
  assert.ok(row().watching && row().deaths === 0, 'listed as joining, never killed');
  assert.ok(!v.session.ready(), 'not placed in the world');
  v.session.playing = true;
  room.run(2);
  assert.ok(v.session.ready() && !row().watching, 'Play puts them in');
  room.leave(room.members[0]);
  room.run(5);
  assert.ok(v.session.ready() && v.session.isHost, 'a handover keeps a playing player in');
});
