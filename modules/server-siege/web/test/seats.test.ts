import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FakeRoom } from './room.ts';
import { putMine } from '../src/sim-towers.ts';
import type { Seat } from './room.ts';

const slotOf = (s: Seat, id: string) => s.session.state()!.members.find((m) => m.id === id)?.slot ?? -9;
const minesOf = (s: Seat) => (s.session as unknown as { mines: unknown[] }).mines.length;
const members = (s: Seat) => s.session.state()!.members;
const NEAR: [number, number] = [4, 2];

// `ids` holds the relay's member id per page; pass undefined for a relay too old to send one.
function started(bots: number, pages: Array<[string, string | undefined]>, seed = 7) {
  const room = new FakeRoom();
  const seats = pages.map(([name, member]) => room.join(name, seed, member));
  room.run(1);
  const host = seats[0];
  host.session.command({ c: 'set', bots });
  host.session.command({ c: 'start' });
  room.run(1);
  return { room, seats, host };
}

test('a reload gets the same seat back by member id, with two players of one name, in either order', () => {
  for (const order of [0, 1]) {
    const { room, seats, host } = started(1, [['Ada', 'ma'], ['Ben', 'mb'], ['Ben', 'mc']]);
    const gone = seats[1 + order];
    const other = seats[2 - order];
    const seat = slotOf(host, gone.id);
    host.session.command({ c: 'place', kind: 1, cx: NEAR[0], cy: NEAR[1] });
    room.leave(gone.id);
    room.run(1);
    const back = room.join('Ben', 7, gone.member);
    room.run(1);
    assert.equal(slotOf(host, back.id), seat, 'own seat');
    assert.equal(members(host).filter((m) => m.bot).length, 1, 'the bot keeps its seat');
    assert.equal(slotOf(host, other.id) >= 0, true);
    assert.equal(new Set(members(host).map((m) => m.name)).size, members(host).length, 'names are told apart');
  }
});

test('a reload before the relay noticed the old connection still gets the seat', () => {
  const { room, seats, host } = started(0, [['Ada', 'ma'], ['Bo', 'mb']]);
  const seat = slotOf(host, seats[1].id);
  const back = room.join('Bo', 7, 'mb');
  room.run(1);
  assert.equal(slotOf(host, back.id), seat);
  assert.equal(members(host).filter((m) => !m.bot).length, 2);
});

test('after the host changed, a reload still finds its seat', () => {
  const { room, seats } = started(0, [['Ada', 'ma'], ['Bo', 'mb'], ['Cy', 'mc']]);
  const [host, bo, cy] = seats;
  const cySeat = slotOf(bo, cy.id);
  room.leave(host.id);
  room.run(1);
  room.leave(cy.id);
  room.run(1);
  const back = room.join('Cy', 7, 'mc');
  room.run(1);
  assert.equal(slotOf(bo, back.id), cySeat);
});

test('an older relay without member ids: a name matches only when exactly one away seat has it', () => {
  const { room, seats, host } = started(0, [['Ada', undefined], ['Bo', undefined]]);
  const seat = slotOf(host, seats[1].id);
  room.leave(seats[1].id);
  room.run(1);
  const back = room.join('Bo', 7);
  room.run(1);
  assert.equal(slotOf(host, back.id), seat);
  const dup = started(0, [['Ada', undefined], ['Bo', undefined], ['Bo', undefined]]);
  const bo2 = dup.seats[2];
  dup.room.leave(bo2.id);
  dup.room.leave(dup.seats[1].id);
  dup.room.run(1);
  const fresh = dup.room.join('Bo', 7);
  dup.room.run(1);
  assert.equal(slotOf(dup.host, fresh.id), -1, 'two away seats share the name, so no guess is made');
});

test('two players with one name are told apart on screen', () => {
  const { host } = started(0, [['Ben', 'ma'], ['Ben', 'mb']]);
  assert.equal(new Set(members(host).map((m) => m.name)).size, 2);
});

test('a new player takes a free bot seat before an away player\'s seat', () => {
  const { room, seats, host } = started(1, [['Ada', 'ma'], ['Bo', 'mb']]);
  const awayId = seats[1].id;
  room.leave(awayId);
  room.run(1);
  const fresh = room.join('Cy', 7, 'mc');
  room.run(3);
  assert.equal(members(host).find((m) => m.bot), undefined, 'the bot seat went to the newcomer');
  assert.equal(slotOf(host, fresh.id) >= 0, true);
  assert.equal(members(host).find((m) => m.id === awayId)?.away, true, 'the away seat is still kept');
});

test('a spectator takes the seat of someone who has left, once it has been theirs to return to', () => {
  const { room, seats, host } = started(0, [['Ada', 'ma'], ['Bo', 'mb'], ['Di', 'md'], ['Ed', 'me']]);
  const spectator = room.join('Cy', 7, 'mc');
  room.run(3);
  assert.equal(slotOf(host, spectator.id), -1);
  room.leave(seats[1].id);
  room.run(5);
  assert.equal(slotOf(host, spectator.id), -1, 'the seat is held for its owner at first');
  room.run(25);
  assert.equal(slotOf(host, spectator.id) >= 0, true);
});

test('after the host leaves its seat is away at once and its mines are still on the road, for any game seed', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { room, seats, host } = started(0, [['Ada', 'ma'], ['Bo', 'mb']], seed);
    host.session.command({ c: 'place', kind: 7, cx: 4, cy: 2 });
    const sim = host.session.host!.sim!;
    const tower = sim.towers[0];
    for (const [x, y] of [[1.5, 2.5], [2.5, 2.5], [3.5, 2.5]]) putMine(sim, tower, x, y);
    room.run(3);
    assert.equal(sim.mines.length, 3, `seed ${seed}: no wave has started, so nothing set the mines off`);
    room.leave(host.id);
    room.run(0.5);
    const heir = seats[1].session;
    assert.equal(heir.isHost, true, `seed ${seed}`);
    assert.equal(heir.state()!.members.find((m) => m.id === host.id)?.away, true, `seed ${seed}: away at once`);
    assert.equal(heir.host!.sim!.mines.length, 3, `seed ${seed}: mines carried over`);
  }
});

test('when the relay names a new host before it reports the old one gone, the old seat goes away once it is reported', () => {
  const { room, seats, host } = started(0, [['Ada', 'ma'], ['Bo', 'mb']]);
  room.hostId = seats[1].id;
  seats[1].session.onHost(seats[1].id);
  room.run(0.1);
  assert.equal(members(seats[1]).find((m) => m.id === host.id)?.away, false, 'still connected, so hidden at most');
  seats[1].session.onLeave(host.id);
  assert.equal(members(seats[1]).find((m) => m.id === host.id)?.away, true);
});

test('an old host that stayed connected is never marked away, and shows as present once it reports', () => {
  const { room, seats, host } = started(0, [['Ada', 'ma'], ['Bo', 'mb']]);
  host.session.command({ c: 'vis', hidden: true });
  room.handoff(seats[1].id);
  room.run(8);
  assert.equal(members(seats[1]).find((m) => m.id === host.id)?.away, false);
  assert.equal(seats[1].session.host!.isHidden(host.id), true);
  host.session.command({ c: 'vis', hidden: false });
  room.run(0.5);
  assert.equal(seats[1].session.host!.isHidden(host.id), false);
});

test('a visible old host reports so on the handover, even when the report is ahead of the host change', () => {
  const { room, seats, host } = started(0, [['Ada', 'ma'], ['Bo', 'mb']]);
  room.handoff(seats[1].id);
  room.run(8);
  assert.equal(seats[1].session.host!.isHidden(host.id), false);
});

test('a page that joined after the mines were laid still has them when it becomes host', () => {
  const { room, seats, host } = started(0, [['Ada', 'ma'], ['Bo', 'mb']]);
  host.session.command({ c: 'place', kind: 7, cx: 4, cy: 2 });
  const sim = host.session.host!.sim!;
  for (const [x, y] of [[1.5, 2.5], [2.5, 2.5], [3.5, 2.5]]) putMine(sim, sim.towers[0], x, y);
  room.run(3);
  const late = room.join('Cy', 7, 'mc');
  room.run(5);
  room.leave(seats[1].id);
  room.leave(host.id);
  room.run(0.5);
  assert.equal(late.session.isHost, true);
  assert.equal(late.session.host!.sim!.mines.length, 3);
});

test('mines that went off just before someone joined do not come back on the guests', () => {
  const room = new FakeRoom();
  const [h, guest] = [room.join('Ada', 7, 'm0'), room.join('Ben', 7, 'm1')];
  room.run(1);
  h.session.command({ c: 'start' });
  room.run(1);
  h.session.command({ c: 'place', kind: 7, cx: 4, cy: 2 });
  const sim = h.session.host!.sim!;
  sim.towers[0].cd = 1e9;
  for (const x of [1.5, 2.5, 3.5]) putMine(sim, sim.towers[0], x, 2.5);
  room.run(2.5);
  sim.mines = [];
  room.join('Late', 7, 'm2');
  assert.equal(minesOf(guest), 3);
  room.run(10);
  assert.equal(minesOf(guest), 0);
});

test('nobody builds with the money of a person who is in another window or has dropped out', () => {
  const { room, seats, host } = started(1, [['Ada', 'ma'], ['Ben', 'mb'], ['Cy', 'mc']]);
  const money = (id: string): number => host.session.host!.sim!.players[slotOf(host, id)].money;
  const bySlot = (slot: number): number => host.session.host!.sim!.towers.filter((t) => t.slot === slot).length;
  const [, ben, cy] = seats;
  const slots = [slotOf(host, ben.id), slotOf(host, cy.id)];
  const was = money(ben.id);
  ben.session.command({ c: 'vis', hidden: true });
  room.leave(cy.id);
  room.run(30);
  assert.ok(money(ben.id) >= was, `${was} became ${money(ben.id)}`);
  assert.deepEqual(slots.map(bySlot), [0, 0], 'no tower was built for them');
  const bot = members(host).find((m) => m.bot)!;
  assert.ok(bySlot(bot.slot) > 0, 'the bot plays its own seat');
  host.session.command({ c: 'cover', slot: slots[0] });
  host.session.command({ c: 'cover', slot: slots[1] });
  room.run(30);
  assert.equal(bySlot(slots[0]), 0, 'a person who is only in another window cannot be covered');
  assert.ok(bySlot(slots[1]) > 0, 'one who left can, when a teammate says so');
  room.join('Cy', 7, 'mc');
  room.run(1);
  const back = bySlot(slots[1]);
  room.run(20);
  assert.equal(bySlot(slots[1]), back, 'and the seat is theirs again');
});
