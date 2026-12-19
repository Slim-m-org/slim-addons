import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIRST_BUILD, MAX_SEATS, WAVES } from '../src/consts.ts';
import { DIFFICULTIES, ENEMIES } from '../src/content.ts';
import { joinNotice, pageAway, watchText } from '../src/seating.ts';
import { Sim } from '../src/sim.ts';
import { hpScale, waveGroups } from '../src/waves.ts';
import { FakeRoom } from './room.ts';
import type { Seat } from './room.ts';

const sim = (s: Seat) => s.session.host!.sim!;
const slot = (s: Seat) => s.session.slot();
const total = (w: number, crew: number) => waveGroups(w, crew).reduce((n, g) => n + g.count, 0);

function playing(names: string[], bots = 0) {
  const room = new FakeRoom();
  const seats = names.map((n) => room.join(n, 7, `m${n}`));
  room.run(1);
  seats[0].session.command({ c: 'set', bots });
  seats[0].session.command({ c: 'start' });
  room.run(0.5);
  return { room, seats, host: seats[0] };
}

// Clears the road so the wave ends on the next step.
function endWave(s: Seat): void {
  sim(s).spawned = sim(s).list.length;
  sim(s).enemies = [];
}

test('a friend who arrives during a wave watches it and sits down when it is over', () => {
  const { room, host } = playing(['Ada']);
  sim(host).startWave();
  const late = room.join('Cy', 7, 'mCy');
  room.run(3);
  assert.equal(slot(late), -1, 'not in the middle of a wave');
  assert.equal(sim(host).cfg.crew, 1);
  endWave(host);
  room.run(0.5);
  assert.equal(slot(late), 1);
  assert.equal(late.session.state()!.crew, 2);
  assert.ok(sim(host).buildT > FIRST_BUILD - 2, 'time to spend the money');
  late.session.command({ c: 'place', kind: 1, cx: 4, cy: 2 });
  room.run(0.5);
  assert.equal(sim(host).towers.filter((t) => t.slot === 1).length, 1, 'and can build');
});

test('the early start waits for the friend who just sat down', () => {
  const { room, seats: [a] } = playing(['Ada']);
  sim(a).startWave();
  const late = room.join('Cy', 7, 'mCy');
  room.run(3);
  endWave(a);
  room.run(0.1);
  a.session.command({ c: 'ready', on: true });
  room.run(1);
  assert.equal(sim(a).phase, 'build');
  late.session.command({ c: 'ready', on: true });
  room.run(0.5);
  assert.equal(sim(a).wave, 2);
});

test('the waves and the enemy health match a crew of that size from the next wave on', () => {
  const { room, host } = playing(['Ada']);
  const late = room.join('Cy', 7, 'mCy');
  room.run(5);
  assert.equal(slot(late), 1);
  sim(host).wave = 7;
  sim(host).startWave();
  assert.equal(sim(host).list.length, total(8, 2));
  assert.ok(total(8, 2) > total(8, 1));
  room.run(4);
  const e = sim(host).enemies[0];
  assert.equal(e.maxhp, ENEMIES[e.type].hp * hpScale(8, 1, 2));
});

test('the share is the average worth of the crew, and never below the starting money', () => {
  const s = new Sim({ level: 0, diff: 1, endless: false, crew: 2, seed: 1 });
  s.players[0].money = 3000;
  assert.ok(s.place(0, 1, 4, 2).ok);
  s.players[1].money = 1000;
  assert.equal(s.worth(0), 3000, 'a tower counts for what was paid');
  assert.equal(s.addSeat(), 2);
  assert.equal(s.players[2].money, 2000);
  const poor = new Sim({ level: 0, diff: 1, endless: false, crew: 1, seed: 1 });
  poor.players[0].money = 3;
  poor.addSeat();
  assert.equal(poor.players[1].money, DIFFICULTIES[1].money);
});

test('no seat opens in a wave or past four, and the settings given to the game are left alone', () => {
  const cfg = { level: 0, diff: 1, endless: false, crew: 3, seed: 1 };
  const s = new Sim(cfg);
  assert.equal(s.addSeat(), 3);
  assert.equal(s.addSeat(), null);
  assert.equal(s.players.length, MAX_SEATS);
  assert.equal(cfg.crew, 3);
  const w = new Sim({ ...cfg });
  w.startWave();
  assert.equal(w.addSeat(), null);
});

test('four play and a fifth watches', () => {
  const { room, host } = playing(['Ada']);
  const more = ['B', 'C', 'D', 'E'].map((n) => room.join(n, 7, `m${n}`));
  room.run(5);
  assert.deepEqual(more.map(slot), [1, 2, 3, -1]);
  assert.equal(sim(host).players.length, 4);
});

test('a bot hands over its seat before a new one opens', () => {
  const { room, host } = playing(['Ada'], 1);
  const late = room.join('Cy', 7, 'mCy');
  room.run(5);
  assert.equal(slot(late), 1);
  assert.equal(sim(host).cfg.crew, 2, 'the waves stay the same size');
});

test('a seat being kept for someone who dropped goes to the newcomer instead of a bigger crew', () => {
  const { room, seats: [a, b] } = playing(['Ada', 'Bo']);
  room.leave(b.id);
  const late = room.join('Cy', 7, 'mCy');
  room.run(10);
  assert.equal(slot(late), -1);
  assert.equal(sim(a).cfg.crew, 2);
  room.run(14);
  assert.equal(slot(late), 1);
  assert.equal(sim(a).cfg.crew, 2);
});

test('a page nobody is looking at does not make the waves bigger until it is looked at', () => {
  const { room, host } = playing(['Ada']);
  const late = room.join('Cy', 7, 'mCy');
  late.session.command({ c: 'vis', hidden: true });
  room.run(8);
  assert.equal(slot(late), -1);
  assert.equal(sim(host).cfg.crew, 1);
  late.session.command({ c: 'vis', hidden: false });
  room.run(3);
  assert.equal(slot(late), 1);
});

test('a late seat, its money and its towers survive the host leaving at any moment after it opened', () => {
  for (const wait of [0, 1 / 60, 2 / 60, 0.1, 1]) {
    const { room, seats: [a, b] } = playing(['Ada', 'Bo']);
    sim(a).startWave();
    const late = room.join('Cy', 7, 'mCy');
    room.run(3);
    for (const p of sim(a).players) p.money = 5000;
    endWave(a);
    for (let i = 0; i < 120 && slot(late) < 0; i++) room.run(1 / 60);
    assert.equal(slot(late), 2);
    room.run(wait);
    const money = sim(a).players[2].money;
    room.leave(a.id);
    room.run(2);
    assert.equal(slot(late), 2, `wait ${wait}`);
    assert.equal(sim(b).cfg.crew, 3);
    assert.equal(sim(b).phase, 'build', `wait ${wait}: the finished wave does not come back`);
    assert.ok(Math.abs(sim(b).players[2].money - money) < 2, `wait ${wait}: ${sim(b).players[2].money} of ${money}`);
  }
});

test('a late player who reloads gets the same seat, not a fourth one', () => {
  const { room, host } = playing(['Ada']);
  const late = room.join('Cy', 7, 'mCy');
  room.run(5);
  room.leave(late.id);
  room.run(1);
  const back = room.join('Cy', 7, 'mCy');
  room.run(5);
  assert.equal(slot(back), 1);
  assert.equal(sim(host).cfg.crew, 2);
});

test('a page that becomes host while hidden is known to be hidden', () => {
  const { room, seats: [a, b] } = playing(['Ada', 'Bo']);
  b.session.command({ c: 'vis', hidden: true });
  room.leave(a.id);
  room.run(10);
  assert.equal(b.session.host!.isHidden(b.id), true);
});

test('someone on the start screen does not take the seat a friend who is playing could have', () => {
  const { room, host } = playing(['Ada'], 1);
  const idle = room.join('Di', 7, 'mDi');
  idle.session.command({ c: 'vis', hidden: true });
  const late = room.join('Cy', 7, 'mCy');
  room.run(5);
  assert.equal(slot(late), 1, 'the seat the bot had');
  assert.equal(slot(idle), -1);
  assert.equal(sim(host).cfg.crew, 2);
});

test('someone on the start screen does not take the seat of a player who dropped', () => {
  const { room, seats: [a, b] } = playing(['Ada', 'Bo']);
  const idle = room.join('Di', 7, 'mDi');
  idle.session.command({ c: 'vis', hidden: true });
  room.leave(b.id);
  room.run(40);
  assert.equal(slot(idle), -1);
  const back = room.join('Bo', 7, 'mBo');
  room.run(3);
  assert.equal(slot(back), 1);
  assert.equal(sim(a).cfg.crew, 2);
});

test('two friends who sit down together are both named', () => {
  const { room, host } = playing(['Ada']);
  const before = { seed: host.session.state()!.seed, crew: 1 };
  const [c, d] = [room.join('Cy', 7, 'mCy'), room.join('Di', 7, 'mDi')];
  room.run(5);
  const st = host.session.state()!;
  assert.equal(joinNotice(before, st, host.id), 'Cy and Di joined the crew. Waves are now sized for 3 players.');
  assert.equal(joinNotice(before, st, d.id), 'You and Cy joined the crew. Waves are now sized for 3 players.');
  assert.equal(joinNotice(before, st, c.id), 'You and Di joined the crew. Waves are now sized for 3 players.');
});

test('everyone is told who joined, once, and a new game says nothing', () => {
  const { room, host } = playing(['Ada']);
  const before = { seed: host.session.state()!.seed, crew: 1 };
  const late = room.join('Cy', 7, 'mCy');
  room.run(5);
  const st = host.session.state()!;
  assert.equal(joinNotice(before, st, host.id), 'Cy joined the crew. Waves are now sized for 2 players.');
  assert.equal(joinNotice(before, late.session.state()!, late.id), 'You joined the crew. Waves are now sized for 2 players.');
  assert.equal(joinNotice({ seed: st.seed, crew: 2 }, st, host.id), null);
  assert.equal(joinNotice({ seed: st.seed + 1, crew: 1 }, st, host.id), null);
  assert.equal(joinNotice(null, st, host.id), null);
});

test('the start screen counts as away until Play, but a seated player may look at the menu', () => {
  assert.equal(pageAway({ hidden: false, onMenu: true, played: false, seated: false }), true);
  assert.equal(pageAway({ hidden: false, onMenu: true, played: false, seated: true }), true);
  assert.equal(pageAway({ hidden: false, onMenu: false, played: true, seated: false }), false);
  assert.equal(pageAway({ hidden: false, onMenu: true, played: true, seated: true }), false);
  assert.equal(pageAway({ hidden: false, onMenu: true, played: true, seated: false }), true);
  assert.equal(pageAway({ hidden: true, onMenu: false, played: true, seated: true }), true);
});

test('a watcher is told when they can play', () => {
  const { room, host } = playing(['Ada']);
  const st = host.session.state()!;
  const soon = /when this wave is over/;
  assert.match(watchText(st, 3), soon);
  assert.doesNotMatch(watchText({ ...st, crew: MAX_SEATS }, 3), soon);
  assert.doesNotMatch(watchText(st, WAVES), soon);
  assert.match(watchText({ ...st, settings: { ...st.settings, endless: true } }, WAVES), soon);
  const kept = st.members.map((m) => ({ ...m, away: true }));
  assert.doesNotMatch(watchText({ ...st, members: kept }, 3), soon);
  room.run(0.1);
});
