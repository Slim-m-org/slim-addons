import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENEMIES } from '../src/content.ts';
import { encodeSnap, PH_LOBBY, PH_PLAY, PH_RESULTS } from '../src/wire.ts';
import { FakeRoom } from './room.ts';
import type { Seat } from './room.ts';

const placed = (r: { ok: boolean; id?: number }): number => { assert.ok(r.ok); return r.id!; };
const NAMES = ['Ada', 'Bo', 'Cy', 'Di', 'Ed'];
const members = (s: Seat) => s.session.state()!.members;
const mine = (s: Seat, name: string) => members(s).find((m) => m.name === name);
const towersOf = (s: Seat, slot: number) => s.session.host!.sim!.towers.filter((t) => t.slot === slot).length;

function go(n: number, bots = 0) {
  const room = new FakeRoom();
  const seats = NAMES.slice(0, n).map((name, i) => room.join(name, 7, `m${i}`));
  room.run(1);
  seats[0].session.command({ c: 'set', bots });
  seats[0].session.command({ c: 'start' });
  room.run(0.5);
  for (const p of seats[0].session.host!.sim!.players) p.money = 3000;
  room.run(0.3);
  return { room, seats };
}

const hide = (room: FakeRoom, s: Seat, next: Seat): void => {
  s.session.command({ c: 'vis', hidden: true });
  room.handoff(next.id);
};

test('a host who hides the tab in the lobby is still in the roster and gets a seat', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', 7, 'ma');
  const b = room.join('Bo', 7, 'mb');
  room.run(1);
  hide(room, a, b);
  room.run(2);
  assert.ok(mine(b, 'Ada'), 'Ada is still listed');
  assert.equal(mine(b, 'Ada')!.away, false);
  a.session.command({ c: 'vis', hidden: false });
  room.run(1);
  b.session.command({ c: 'start' });
  room.run(1);
  assert.equal(b.session.state()!.crew, 2);
  assert.ok(a.session.slot() >= 0);
});

test('a host who hides on the results screen keeps a seat for the next round', () => {
  const { room, seats: [a, b] } = go(2);
  hide(room, a, b);
  room.run(5);
  b.session.host!.sim!.lives = 0;
  room.run(1);
  assert.equal(b.session.phase(), PH_RESULTS);
  b.session.command({ c: 'again' });
  room.run(1);
  assert.ok(mine(b, 'Ada'), 'Ada is still listed');
  a.session.command({ c: 'vis', hidden: false });
  room.run(1);
  assert.ok(a.session.slot() >= 0);
});

test('a connected old host keeps their seat when a spectator arrives', () => {
  const { room, seats } = go(4);
  room.handoff(seats[1].id);
  room.run(1);
  room.join('Ed', 7, 'm9');
  room.run(30);
  assert.equal(mine(seats[1], 'Ada')?.slot, 0);
  assert.equal(mine(seats[1], 'Ed')?.slot, -1);
});

test('a lost "visible" report does not leave a player counted as hidden while they act', () => {
  const { room, seats: [a, b] } = go(2);
  const h = a.session.host!;
  b.session.command({ c: 'vis', hidden: true });
  room.run(10);
  room.lose = (_from, _to, d) => d.c === 'vis';
  b.session.command({ c: 'vis', hidden: false });
  h.sim!.players[1].money = 3000;
  const before = towersOf(a, 1);
  b.session.command({ c: 'place', kind: 0, cx: 4, cy: 2 });
  room.run(15);
  assert.equal(h.isHidden(b.id), false);
  assert.equal(towersOf(a, 1), before + 1, 'only the tower the player placed');
});

test('a hidden solo host with a newcomer keeps the match', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', 7, 'ma');
  room.run(1);
  a.session.command({ c: 'set', bots: 2 });
  a.session.command({ c: 'start' });
  room.run(50);
  const wave = a.session.host!.sim!.wave;
  const towers = a.session.host!.sim!.towers.length;
  assert.ok(towers > 2);
  a.session.command({ c: 'vis', hidden: true });
  const b = room.join('Bo', 7, 'mb');
  room.handoff(b.id);
  room.run(3);
  assert.equal(b.session.phase(), PH_PLAY);
  assert.ok(b.session.host!.sim!.towers.length >= towers - 1);
  assert.ok(b.session.host!.sim!.wave >= wave);
  a.session.command({ c: 'vis', hidden: false });
  room.run(1);
  assert.equal(a.session.phase(), PH_PLAY);
});

test('a host that comes back by welcome after another took over asks first and takes the newer game', () => {
  const { room, seats: [a, b, c] } = go(3);
  room.cut(a);
  for (const o of [b, c]) o.session.onLeave(a.id);
  room.hostId = b.id;
  b.session.onHost(b.id);
  c.session.onHost(b.id);
  room.run(5);
  b.session.host!.sim!.lives = 7;
  room.run(2);
  const epBefore = b.session.host!.ep;
  room.hostId = a.id;
  room.resume(a);
  for (const o of [b, c]) { o.session.onJoin({ id: a.id, name: 'Ada', member: 'm0' }); o.session.onHost(a.id); }
  room.run(4);
  assert.equal(a.session.isHost, true);
  assert.equal(a.session.host!.sim!.lives, 7, 'the newer game, not the old one');
  assert.ok(a.session.host!.ep > epBefore);
  assert.equal(c.session.frame(room.now)!.lives, 7);
  c.session.command({ c: 'place', kind: 1, cx: 4, cy: 2 });
  room.run(1);
  assert.equal(c.session.state()!.towers.length, a.session.host!.sim!.towers.length);
});

test('someone who left just before a handover is not played by a bot, and frees their seat', () => {
  const { room, seats } = go(4);
  room.leave(seats[3].id);
  room.run(1);
  room.handoff(seats[1].id);
  room.run(1);
  for (const p of seats[1].session.host!.sim!.players) p.money = 3000;
  const built = towersOf(seats[1], 3);
  room.run(30);
  assert.equal(towersOf(seats[1], 3), built, 'nobody builds for the absent player');
  room.join('Ed', 7, 'm9');
  room.run(30);
  assert.ok((mine(seats[1], 'Ed')?.slot ?? -1) >= 0, 'the spectator took the freed seat');
});

test('a boss keeps its health through a handover at every crew size', () => {
  for (const n of [2, 3, 4]) {
    const { room, seats } = go(n);
    const sim = seats[0].session.host!.sim!;
    sim.wave = 9;
    sim.startWave();
    sim.list = [{ t: 0, type: 11 }, { t: 500, type: 0 }];
    room.run(1);
    const boss = sim.enemies.find((e) => ENEMIES[e.type].boss)!;
    const [hp, max] = [boss.hp, boss.maxhp];
    room.handoff(seats[1].id);
    room.run(0.05);
    const next = seats[1].session.host!.sim!.enemies.find((e) => ENEMIES[e.type].boss)!;
    assert.ok(Math.abs(next.maxhp / max - 1) < 0.02, `crew ${n}: max health ${max} became ${next.maxhp}`);
    assert.ok(Math.abs(next.hp / hp - 1) < 0.05, `crew ${n}: health ${hp} became ${next.hp}`);
  }
});

test('kills and damage survive a handover, matched by seat', () => {
  const { room, seats } = go(3);
  seats[0].session.host!.sim!.players.forEach((p, i) => { p.kills = 10 * (i + 1); p.dealt = 100 * (i + 1); });
  room.run(1);
  room.handoff(seats[1].id);
  room.run(0.1);
  assert.deepEqual(seats[1].session.host!.sim!.players.map((p) => `${p.kills}/${p.dealt}`), ['10/100', '20/200', '30/300']);
});

test('the bot and the seat hold run on real time, however fast the game is', () => {
  for (const speed of [1, 3]) {
    const { room, seats } = go(3);
    for (const s of seats) s.session.command({ c: 'speed', v: speed });
    const h = seats[0].session.host!;
    room.run(0.2);
    h.sim!.players[2].money = 1000;
    h.sim!.startWave();
    h.sim!.list = [{ t: 500, type: 0 }];
    room.leave(seats[2].id);
    let t = 0;
    while (!h.sim!.towers.some((x) => x.slot === 2) && t < 30) { room.run(0.1); t += 0.1; }
    assert.ok(t >= 7.5, `speed ${speed}: the bot began after ${t.toFixed(1)} s`);
  }
});

test('a guest hidden before a handover is still counted as hidden by the new host', () => {
  const { room, seats } = go(3);
  seats[2].session.command({ c: 'vis', hidden: true });
  room.run(10);
  room.handoff(seats[1].id);
  room.run(12);
  assert.equal(seats[1].session.host!.isHidden(seats[2].id), true);
});

test('a hidden page that reconnects reports it again on the welcome', () => {
  const { room, seats } = go(3);
  seats[2].session.command({ c: 'vis', hidden: true });
  room.run(1);
  room.cut(seats[2]);
  seats[0].session.host!.removeHuman(seats[2].id);
  room.resume(seats[2]);
  seats[0].session.onJoin({ id: seats[2].id, name: 'Cy', member: 'm2' });
  room.run(8);
  assert.equal(seats[0].session.host!.isHidden(seats[2].id), true);
});

test('only a hidden report keeps a page marked hidden: any other command clears it', () => {
  const { room, seats: [a, b] } = go(2);
  b.session.command({ c: 'vis', hidden: true });
  room.run(7);
  assert.equal(a.session.host!.isHidden(b.id), true);
  b.session.command({ c: 'vis', hidden: true });
  assert.equal(a.session.host!.isHidden(b.id), true, 'a repeated hidden report does not reset or clear it');
  b.session.command({ c: 'speed', v: 1 });
  room.run(0.1);
  assert.equal(a.session.host!.isHidden(b.id), false);
});

test('a sender the host has no record of, but who is in the room, is added back', () => {
  const { room, seats: [a, b] } = go(2);
  a.session.host!.members = a.session.host!.members.filter((m) => m.id !== b.id);
  b.session.command({ c: 'speed', v: 2 });
  room.run(0.2);
  assert.ok(mine(a, 'Bo'));
});

test('the lobby survives a lost-ask: nobody answering still starts a fresh game', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', 7, 'ma');
  const b = room.join('Bo', 7, 'mb');
  room.run(1);
  room.lose = (_f, _t, d) => d.m === 'st' || d.m === 'none';
  room.cut(a);
  room.handoff(b.id);
  room.run(3);
  assert.equal(b.session.isHost, true);
  assert.equal(b.session.phase(), PH_LOBBY);
});

test('the first hype upgrade is never weaker than the base, and no upgrade lowers a power stat (a slower swing for a bigger hit is allowed)', async () => {
  const { TOWERS, statsOf } = await import('../src/content.ts');
  for (const t of TOWERS) {
    for (const path of [0, 1]) {
      for (let k = 0; k < t.up[path].length; k++) {
        const from = path ? statsOf(t.id, 0, k) : statsOf(t.id, k, 0);
        const to = path ? statsOf(t.id, 0, k + 1) : statsOf(t.id, k + 1, 0);
        for (const key of Object.keys(from) as Array<keyof typeof from>) {
          if (key === 'cd') continue;
          const worse = to[key] < from[key];
          assert.equal(worse, false, `${t.key} ${t.up[path][k].name}: ${key} ${from[key]} became ${to[key]}`);
        }
      }
    }
  }
});

test('selling refunds 70 percent of what was paid, copies that cost more included', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', 7, 'ma');
  room.run(1);
  a.session.command({ c: 'start' });
  room.run(0.3);
  const sim = a.session.host!.sim!;
  sim.players[0].money = 1e6;
  const ids: number[] = [];
  for (let i = 0; i < 10; i++) ids.push(placed(sim.place(0, 1, i, 2)));
  const tenth = sim.tower(ids[9])!;
  const paid = tenth.paid;
  assert.ok(paid > 150);
  const before = sim.players[0].money;
  sim.sell(0, ids[9]);
  assert.equal(sim.players[0].money - before, Math.floor(paid * 0.7));
});

test('what was paid survives a handover, so the sale value does too', () => {
  const { room, seats: [a, b] } = go(2);
  const sim = a.session.host!.sim!;
  sim.players[0].money = 1e6;
  const ids = [4, 5, 6, 7].map((x) => placed(sim.place(0, 1, x, 2)));
  sim.upgrade(0, ids[3], 0);
  const paid = sim.tower(ids[3])!.paid;
  room.run(1);
  room.handoff(b.id);
  room.run(0.1);
  assert.equal(b.session.host!.sim!.tower(ids[3])!.paid, paid);
});

test('three and four players meet a tougher road than two', async () => {
  const { hpScale } = await import('../src/waves.ts');
  const h = [1, 2, 3, 4].map((c) => hpScale(12, 1, c));
  assert.ok(h[1] < h[2] && h[2] < h[3]);
  assert.ok(h[2] / h[1] > 1.2 && h[3] / h[1] > 1.45, `health by crew ${h.map((x) => x.toFixed(1)).join(', ')}`);
  assert.equal(h[1] / h[0], 1.05, 'two players are unchanged');
});

test('a snapshot with more than 150 enemies is cut to fit and still decodes', async () => {
  const { decodeSnap } = await import('../src/wire.ts');
  const { seats: [a] } = go(1);
  const h = a.session.host!;
  for (let i = 0; i < 180; i++) h.sim!.addEnemy(0, 0, i * 0.1, 1);
  const snap = h.snap();
  assert.ok(snap.rows.length <= 150 * 5);
  const { encodeSnap } = await import('../src/wire.ts');
  assert.ok(decodeSnap(JSON.parse(encodeSnap(snap))));
});

test('a double tap on an upgrade buys one step, and an old press is ignored', () => {
  const { room, seats: [a, b] } = go(2);
  const sim = a.session.host!.sim!;
  sim.players[1].money = 5000;
  b.session.command({ c: 'place', kind: 1, cx: 4, cy: 2 });
  room.run(0.2);
  const id = sim.towers[0].id;
  b.session.command({ c: 'up', id, path: 0, lvl: 0 });
  b.session.command({ c: 'up', id, path: 0, lvl: 0 });
  room.run(0.2);
  assert.equal(sim.towers[0].a, 1);
});

test('a guest that floods refused commands is answered only a few times a second', () => {
  const { room, seats: [a, b] } = go(2);
  const before = a.sent;
  for (let i = 0; i < 200; i++) b.session.command({ c: 'sell', id: 999 });
  room.run(0.01);
  assert.ok(a.sent - before <= 8, `${a.sent - before} replies to a flood`);
});

test('a purchase made just before a handover is not given back', () => {
  const { room, seats: [a, b] } = go(2);
  const sim = a.session.host!.sim!;
  sim.players[0].money = 1000;
  room.run(0.3);
  a.session.command({ c: 'place', kind: 1, cx: 4, cy: 2 });
  const after = Math.floor(sim.players[0].money);
  room.run(0.03);
  room.handoff(b.id);
  room.run(0.1);
  assert.equal(b.session.host!.sim!.towers.length, sim.towers.length, 'the tower arrived');
  assert.ok(b.session.host!.sim!.players[0].money <= after + 1, `money ${b.session.host!.sim!.players[0].money} against ${after} after the purchase`);
});

test('the README and manifest say what the code does about selling and aiming', async () => {
  const { readFileSync } = await import('node:fs');
  const root = new URL('../../', import.meta.url);
  const readme = readFileSync(new URL('README.md', root), 'utf8');
  const manifest = readFileSync(new URL('manifest.json', root), 'utf8');
  assert.match(readme, /70 percent of what was paid/);
  assert.match(readme, /slows, stuns and burns/);
  assert.doesNotMatch(manifest, /Every tower has [^.]*four aiming modes/);
});

const asking = (s: Seat) => (s.session as unknown as { asking: { queued: unknown[] } | null }).asking;

test('a solo host whose page was suspended gets the match back and the newcomer follows it', () => {
  const { room, seats: [a] } = go(1, 2);
  room.run(20);
  const wave = a.session.host!.sim!.wave;
  room.lose = () => true;
  const b = room.join('Bo', 7, 'mb');
  room.hostId = b.id;
  b.session.onHost(b.id);
  room.run(2);
  assert.equal(b.session.phase(), PH_LOBBY, 'nobody answered, so the newcomer started empty');
  room.lose = null;
  a.session.onHost(b.id);
  a.session.onMsg(b.id, { m: 'ask' });
  room.run(3);
  assert.equal(b.session.phase(), PH_PLAY, 'the late answer is adopted');
  assert.ok(b.session.host!.sim!.wave >= wave);
  assert.equal(a.session.phase(), PH_PLAY, 'the old host follows the new one at once');
  assert.ok(a.session.frame(room.now), 'and has a picture of it');
  assert.equal(a.session.view.ep, b.session.host!.ep);
});

test('a guest follows a new host whatever epoch it starts at', async () => {
  const { View } = await import('../src/view.ts');
  const v = new View();
  v.onState({ ep: 5, v: 40 } as never);
  v.follow();
  v.onState({ ep: 1, v: 2 } as never);
  assert.equal(v.ep, 1);
  assert.equal(v.st!.v, 2);
});

test('a host in an untouched lobby does not take a late answer once someone has pressed start', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', 7, 'ma');
  room.run(1);
  a.session.command({ c: 'start' });
  room.run(0.5);
  const ph = a.session.phase();
  a.session.onMsg('ghost', { m: 'st', ep: 99, v: 1 });
  assert.equal(a.session.phase(), ph);
});

test('commands queued during the ask are capped and the wait ends by the clock, not only by updates', () => {
  const { room, seats } = go(3);
  const b = seats[1];
  room.hostId = b.id;
  room.lose = () => true;
  b.session.onHost(b.id);
  for (let i = 0; i < 5000; i++) b.session.onMsg(seats[2].id, { m: 'cmd', c: 'vis', h: 0 });
  assert.ok(asking(b)!.queued.length <= 64, `${asking(b)!.queued.length} queued`);
  room.now += 3000;
  b.session.onMsg(seats[2].id, { m: 'cmd', c: 'vis', h: 0 });
  assert.ok(asking(b) === null, 'the clock ended the wait');
});

test('a snapshot alone is not an answer, and asks are answered a few times a second at most', () => {
  const { room, seats: [a, b] } = go(2);
  const before = a.sent;
  for (let i = 0; i < 60; i++) a.session.onMsg(b.id, { m: 'ask' });
  assert.ok(a.sent - before <= 20, `${a.sent - before} sends for 60 asks`);
  room.hostId = b.id;
  room.lose = () => true;
  b.session.onHost(b.id);
  const snap = JSON.parse(encodeSnap(a.session.host?.snap() ?? b.session.view.last!));
  b.session.onMsg(a.id, snap);
  b.session.update(0.016);
  assert.ok(asking(b), 'still waiting for a state');
});

test('a sale just before a handover keeps its refund: the newer of snapshot and state decides', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', 7, 'ma');
  room.run(1);
  a.session.command({ c: 'start' });
  room.run(1);
  const h = a.session.host!;
  const sim = h.sim!;
  sim.players[0].money = 1000;
  const id = placed(sim.place(0, 1, 4, 2));
  room.run(0.2);
  const old = h.snap();
  sim.sell(0, id);
  const st = h.state();
  const fresh = new (h.constructor as new (...a: never[]) => typeof h)('a' as never, { send: () => true, events: () => undefined, seed: 1 } as never, 9 as never);
  fresh.restore(st, old, []);
  assert.equal(Math.floor(fresh.sim!.players[0].money), st.money[0]);
  assert.ok(st.money[0] > old.money[0] - 1);
});

test('a guest whose page counted a higher epoch still follows the new host', () => {
  const { room, seats: [, b, c] } = go(3);
  room.run(1);
  c.session.view.ep = 9;
  room.handoff(b.id);
  room.run(3);
  assert.equal(c.session.view.ep, b.session.host!.ep);
  assert.equal(c.session.view.st!.ep, b.session.host!.ep);
});
