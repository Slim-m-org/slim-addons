import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FakeRoom } from './room.ts';
import { cleanName, decodeCmd, encodeCmd } from '../src/wire.ts';
import { frameLoop } from '../src/util.ts';
import { cut } from '../../../../web-shared/src/util.ts';
import { PH_PLAY } from '../src/wire.ts';

const wellFormed = (s: string): boolean => !/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(s);

test('cutting a name never splits an emoji, and lone halves are dropped', () => {
  const name = `${'a'.repeat(23)}\u{1F600}x`;
  const cutName = cleanName(name);
  assert.ok(wellFormed(cutName));
  assert.equal(Array.from(cutName).length, 24);
  assert.ok(cutName.endsWith('\u{1F600}'));
  assert.equal(cut('ab\ud83dcd', 10), 'abcd');
  assert.equal(cut(`${'x'.repeat(79)}\u{1F600}`, 80), `${'x'.repeat(79)}\u{1F600}`);
});

test('a guest named with an emoji on the cut still gets state, names intact on every screen', () => {
  const room = new FakeRoom();
  const a = room.join(`${'a'.repeat(23)}\u{1F600}\u{1F600}`);
  const b = room.join(`${'b'.repeat(80)}\u{1F600}`);
  room.run(1);
  for (const m of a.session.state()!.members) assert.ok(wellFormed(m.name), m.name);
  assert.ok(b.session.state()!.members.every((m) => wellFormed(m.name) && Array.from(m.name).length <= 24));
  const same = room.join('Same');
  const same2 = room.join('Same');
  room.run(1);
  assert.ok(same.session.state()!.members.every((m) => Array.from(m.name).length <= 24));
  assert.notEqual(same2.session.state()!.members.at(-1)!.name, same2.session.state()!.members.at(-2)!.name);
});

test('the frame loop books the next frame before running, so one throw does not stop it', () => {
  const queue: Array<(n: number) => void> = [];
  let runs = 0;
  const tick = frameLoop((cb) => queue.push(cb), () => { runs++; if (runs === 1) throw new Error('boom'); });
  queue.push(tick);
  assert.throws(() => queue.shift()!(0));
  assert.equal(queue.length, 1);
  queue.shift()!(16);
  assert.equal(runs, 2);
});

test('a page that just became host with no game asks the others and carries on with theirs', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bo');
  room.run(1);
  a.session.command({ c: 'start' });
  room.run(0.5);
  a.session.command({ c: 'place', kind: 1, cx: 4, cy: 2 });
  b.session.command({ c: 'place', kind: 0, cx: 5, cy: 2 });
  a.session.command({ c: 'ready', on: true });
  b.session.command({ c: 'ready', on: true });
  room.run(4);
  const wave = a.session.host!.sim!.wave;
  const ep = a.session.host!.ep;
  const c = room.join('Cy');
  room.hostId = c.id;
  for (const s of room.seats.values()) s.session.onHost(c.id);
  room.run(3);
  assert.equal(c.session.isHost, true);
  assert.equal(c.session.phase(), PH_PLAY);
  assert.equal(c.session.host!.sim!.wave, wave);
  assert.equal(c.session.host!.sim!.towers.length, 2);
  assert.ok(c.session.host!.ep > ep, 'the epoch moves above the old one');
  assert.equal(a.session.isHost, false);
});

test('with nobody else present a new host just starts fresh at once', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  room.run(0.1);
  assert.equal(a.session.isHost, true);
});

test('a guest that floods commands is cut off, and others are not affected', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bo');
  room.run(1);
  a.session.command({ c: 'start' });
  room.run(0.5);
  const host = a.session.host!;
  host.sim!.players[1].money = 1e6;
  const sent = (n: number): void => { for (let i = 0; i < n; i++) host.handle(b.id, JSON.parse(encodeCmd({ c: 'place', kind: 0, cx: 4 + (i % 5), cy: 2 + Math.floor(i / 5) }))); };
  sent(200);
  const built = host.sim!.towers.filter((t) => t.slot === 1).length;
  assert.ok(built <= 30, `${built} towers from one burst`);
  const before = host.sim!.towers.length;
  host.handle(a.id, JSON.parse(encodeCmd({ c: 'place', kind: 0, cx: 10, cy: 5 })));
  assert.ok(host.sim!.towers.length >= before);
  host.handle(b.id, JSON.parse(encodeCmd({ c: 'speed', v: 2 })));
  assert.equal(host.votes.get(1), undefined, 'refused while over budget');
  room.run(2);
  host.handle(b.id, JSON.parse(encodeCmd({ c: 'speed', v: 2 })));
  assert.equal(host.votes.get(1), 2, 'accepted again once the budget refills');
});

test('a hidden tab stops holding the speed down and stops blocking the early start', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bo');
  room.run(1);
  a.session.command({ c: 'start' });
  room.run(0.5);
  b.session.command({ c: 'speed', v: 1 });
  a.session.command({ c: 'speed', v: 3 });
  room.run(0.2);
  assert.equal(a.session.host!.speed, 1);
  b.session.command({ c: 'vis', hidden: true });
  room.run(3);
  assert.equal(a.session.host!.speed, 1, 'not yet: a short look away does not count');
  room.run(5);
  assert.equal(a.session.host!.speed, 3, 'hidden for long: its vote no longer holds the table');
  b.session.command({ c: 'vis', hidden: false });
  room.run(0.2);
  assert.equal(a.session.host!.speed, 1);
});

test('a hidden tab keeps its money for the person who earned it', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bo');
  room.run(1);
  a.session.command({ c: 'start' });
  room.run(0.5);
  a.session.host!.sim!.players[1].money = 5000;
  b.session.command({ c: 'vis', hidden: true });
  room.run(12);
  assert.ok(!a.session.host!.sim!.towers.some((t) => t.slot === 1), 'nobody built for the hidden player');
  assert.ok(a.session.host!.sim!.players[1].money >= 5000);
});

test('everything that changes the game for all is refused unless the host sent it', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bo');
  room.run(1);
  for (const c of [{ c: 'set', diff: 2 }, { c: 'start' }, { c: 'lobby' }, { c: 'again' }] as const) b.session.command(c);
  room.run(0.3);
  assert.equal(a.session.host!.settings.diff, 1);
  assert.equal(a.session.phase(), 0);
  a.session.command({ c: 'start' });
  room.run(0.3);
  b.session.command({ c: 'lobby' });
  b.session.command({ c: 'again' });
  room.run(0.3);
  assert.equal(a.session.phase(), PH_PLAY);
  assert.ok(decodeCmd({ c: 'vis', hidden: 'yes' }) === null);
});

test('a player who sat out a round gets a seat before one who just played', () => {
  const room = new FakeRoom();
  const ids = ['A', 'B', 'C', 'D', 'E'].map((n) => room.join(n));
  room.run(1);
  ids[0].session.command({ c: 'start' });
  room.run(0.5);
  const first = ids[0].session.state()!.members.filter((m) => m.slot >= 0).map((m) => m.name);
  const out = ids[0].session.state()!.members.filter((m) => m.slot < 0 && !m.bot).map((m) => m.name);
  assert.equal(out.length, 1);
  ids[0].session.host!.sim!.lives = 0;
  room.run(2);
  ids[0].session.command({ c: 'lobby' });
  room.run(0.5);
  ids[0].session.command({ c: 'start' });
  room.run(0.5);
  const second = ids[0].session.state()!.members.filter((m) => m.slot >= 0).map((m) => m.name);
  assert.ok(second.includes(out[0]), `${out[0]} sat out round one and plays round two (${first} then ${second})`);
});

test('a name with markup is escaped before it reaches the page', async () => {
  const { esc } = await import('../src/ui-text.ts');
  assert.equal(esc('<img src=x onerror=alert(1)>"\''), '&lt;img src=x onerror=alert(1)&gt;&quot;&#39;');
});
