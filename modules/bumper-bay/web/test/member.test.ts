import test from 'node:test';
import assert from 'node:assert/strict';
import { Host } from '../src/host.ts';
import { claimAway, shortKey, uniqueNames } from '../src/members.ts';
import { parsePeer } from '../../../../web-shared/src/net.ts';
import { NET_CONFIG } from '../src/netconfig.ts';
import { Session } from '../src/session.ts';
import { BOTS_OFF, PH_COUNTDOWN, PH_PLAYING, decodeState, encodeState } from '../src/wire.ts';
import type { Member } from '../src/wire.ts';

interface Who { id: string; name: string; member?: string }

function room(people: Who[], hostId = people[0].id): Host {
  const host = new Host(hostId, { send: () => true, events: () => undefined, seed: 7 }, 1);
  host.command({ c: 'set', bots: BOTS_OFF });
  for (const p of people) host.addHuman(p.id, p.name, p.member);
  host.command({ c: 'start' });
  for (let i = 0; i < 60 * 8 && host.ph !== PH_PLAYING; i++) host.update(1 / 60);
  return host;
}

const seatOf = (h: Host, id: string): Member => h.byId(id)!;

function score(h: Host, id: string, wins: number, ko: number): void {
  const m = seatOf(h, id);
  m.wins = wins;
  m.ko = ko;
}

test('a player who reloads gets the same boat, team and score back', () => {
  const h = room([{ id: 'a1', name: 'Ada', member: 'm-ada' }, { id: 'b1', name: 'Bea', member: 'm-bea' }, { id: 'c1', name: 'Cy', member: 'm-cy' }]);
  score(h, 'b1', 2, 5);
  const before = { ...seatOf(h, 'b1') };
  h.removeHuman('b1');
  assert.equal(h.byId('b1'), undefined);
  assert.equal(h.away.length, 1);
  h.addHuman('b2', 'Bea', 'm-bea');
  const back = seatOf(h, 'b2');
  assert.deepEqual([back.slot, back.wins, back.ko, back.team], [before.slot, 2, 5, before.team]);
  assert.equal(h.away.length, 0);
});

test('two players with one name each get their own seat back, whichever reloads first', () => {
  for (const order of [['a', 'b'], ['b', 'a']]) {
    const h = room([{ id: 'x1', name: 'Sam', member: 'm-one' }, { id: 'y1', name: 'Sam', member: 'm-two' }, { id: 'z1', name: 'Zed', member: 'm-z' }]);
    score(h, 'x1', 3, 1);
    score(h, 'y1', 1, 9);
    h.removeHuman('x1');
    h.removeHuman('y1');
    const ids: Record<string, [string, string]> = { a: ['x2', 'm-one'], b: ['y2', 'm-two'] };
    for (const who of order) h.addHuman(ids[who][0], 'Sam', ids[who][1]);
    assert.deepEqual([seatOf(h, 'x2').wins, seatOf(h, 'x2').ko], [3, 1], `order ${order}`);
    assert.deepEqual([seatOf(h, 'y2').wins, seatOf(h, 'y2').ko], [1, 9], `order ${order}`);
  }
});

test('a returning person never takes the seat of somebody else who is away', () => {
  const h = room([{ id: 'a1', name: 'Ada', member: 'm-ada' }, { id: 'b1', name: 'Bea', member: 'm-bea' }, { id: 'c1', name: 'Cy', member: 'm-cy' }]);
  score(h, 'b1', 4, 4);
  h.removeHuman('b1');
  h.addHuman('n1', 'Bea', 'm-someone-else');
  assert.equal(seatOf(h, 'n1').wins, 0, 'a stranger with the same name gets a fresh seat');
  assert.equal(h.away.length, 1, 'the real Bea can still come back');
  h.addHuman('b2', 'Bea', 'm-bea');
  assert.equal(seatOf(h, 'b2').wins, 4);
});

test('after the host changed, the new host still gives people their seats back, and so does the old host when it returns', () => {
  const first = room([{ id: 'a1', name: 'Ada', member: 'm-ada' }, { id: 'b1', name: 'Bea', member: 'm-bea' }, { id: 'c1', name: 'Cy', member: 'm-cy' }]);
  score(first, 'a1', 2, 3);
  score(first, 'c1', 1, 1);
  const st = decodeState(JSON.parse(encodeState(first.state())))!;
  const second = new Host('b2', { send: () => true, events: () => undefined, seed: 9 }, 2);
  second.restore(st, null, new Set(['b2', 'c1']), [{ id: 'b2', name: 'Bea', member: 'm-bea' }, { id: 'c1', name: 'Cy', member: 'm-cy' }]);
  assert.equal(second.ph, PH_COUNTDOWN, 'the match goes on with the two who are here');
  assert.equal(second.away.length, 1, 'the old host is away, with its score');
  second.addHuman('a2', 'Ada', 'm-ada');
  assert.deepEqual([seatOf(second, 'a2').wins, seatOf(second, 'a2').ko], [2, 3]);
  assert.equal(seatOf(second, 'c1').wins, 1);
});

test('a reload after the host changed works through the session too', () => {
  const host = new Host('a1', { send: () => true, events: () => undefined, seed: 7 }, 1);
  host.command({ c: 'set', bots: BOTS_OFF });
  host.addHuman('a1', 'Ada', 'm-ada');
  host.addHuman('b1', 'Bea', 'm-bea');
  host.command({ c: 'start' });
  for (let i = 0; i < 600 && host.ph !== PH_PLAYING; i++) host.update(1 / 60);
  seatOf(host, 'b1').wins = 3;
  const st = decodeState(JSON.parse(encodeState(host.state())))!;
  const s = new Session({ send: () => true, fx: () => undefined, now: () => 0 });
  s.onWelcome({ you: 'b9', host: 'b9', peers: [{ id: 'b9', name: 'Bea', member: 'm-bea' }] });
  s.host?.restore(st, null, new Set(['b9']));
  s.onJoin({ id: 'a9', name: 'Ada', member: 'm-ada' });
  s.onMsg('a9', { m: 'seat' });
  assert.ok(s.host?.byId('a9'));
});

test('an older server sends no member: a name that is away once is matched, a clashing one is not', () => {
  const h = room([{ id: 'a1', name: 'Ada' }, { id: 'b1', name: 'Bea' }, { id: 'c1', name: 'Cy' }]);
  score(h, 'b1', 2, 2);
  h.removeHuman('b1');
  h.addHuman('b2', 'Bea');
  assert.equal(seatOf(h, 'b2').wins, 2);
  const g = room([{ id: 'a1', name: 'Sam' }, { id: 'b1', name: 'Sam' }, { id: 'c1', name: 'Cy' }]);
  score(g, 'a1', 3, 0);
  g.removeHuman('a1');
  g.addHuman('a2', 'Sam');
  assert.equal(seatOf(g, 'a2').wins, 0, 'a Sam who is still here blocks guessing, so the newcomer gets a fresh seat');
  assert.equal(g.away.length, 1, 'and the away seat waits for its owner');
});

test('with no member and a present player of the same name, the newcomer gets a fresh seat', () => {
  const away = [{ id: 'old', slot: 1, name: 'Sam', bot: false, wins: 3, ko: 0, falls: 0, late: false, team: -1, key: '' }];
  const present = [{ id: 'now', slot: 0, name: 'sam', bot: false, wins: 0, ko: 0, falls: 0, late: false, team: -1, key: '' }];
  assert.equal(claimAway(away, present, 'Sam', ''), null);
  assert.equal(claimAway(away, [], 'Sam', ''), away[0]);
  assert.equal(claimAway([...away, { ...away[0], id: 'two', slot: 2 }], [], 'Sam', ''), null, 'two away Sams are never guessed between');
  assert.equal(claimAway(away, [], 'Sam', 'unknownkey'), null, 'a key that matches nothing never falls back to the name');
});

test('the member id is read as an optional string of at most 128 characters', () => {
  assert.equal(parsePeer({ id: 'a', name: 'Ada', member: 'm1' }, NET_CONFIG)?.member, 'm1');
  assert.equal(parsePeer({ id: 'a', name: 'Ada' }, NET_CONFIG)?.member, undefined);
  assert.equal(parsePeer({ id: 'a', name: 'Ada', member: 'x'.repeat(129) }, NET_CONFIG)?.member, undefined);
  assert.equal(parsePeer({ id: 'a', name: 'Ada', member: 7 }, NET_CONFIG)?.member, undefined);
});

test('the snapshot carries a short key, and a full room with seats away stays well inside a frame', () => {
  assert.ok(shortKey('x'.repeat(128)).length <= 16);
  assert.notEqual(shortKey('one'), shortKey('two'));
  assert.equal(shortKey(undefined), '');
  const h = room([{ id: 'a1', name: 'A'.repeat(24), member: 'm'.repeat(128) }, { id: 'b1', name: 'B'.repeat(24), member: 'n'.repeat(128) }, { id: 'c1', name: 'C'.repeat(24), member: 'o'.repeat(128) }, { id: 'd1', name: 'D'.repeat(24), member: 'p'.repeat(128) }]);
  h.removeHuman('c1');
  h.removeHuman('d1');
  assert.ok(encodeState(h.state()).length < 1500);
});

test('two people with one name are shown as Sam and Sam (2), the same on every screen', () => {
  const mk = (slot: number, name: string): Member => ({ id: `i${slot}`, slot, name, bot: false, wins: 0, ko: 0, falls: 0, late: false, team: -1, key: '' });
  const shown = uniqueNames([mk(3, 'sam'), mk(1, 'Sam'), mk(2, 'Cy')]);
  assert.deepEqual(shown.map((m) => m.name), ['sam (2)', 'Sam', 'Cy']);
  assert.deepEqual(uniqueNames([mk(0, 'Ada')]).map((m) => m.name), ['Ada']);
});

test('when the room is full an away seat makes way for a newcomer before a bot does', () => {
  const people = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, name: `P${i}`, member: `m${i}` }));
  const h = room(people);
  h.removeHuman('p7');
  assert.equal(h.away.length, 1);
  h.addHuman('new', 'Newcomer', 'm-new');
  assert.ok(h.byId('new'));
  assert.equal(h.away.length, 0);
});

test('a reload that joins before the old page is noticed gone takes over its own seat, and the late leave changes nothing', () => {
  const h = room([{ id: 'a1', name: 'Ada', member: 'm-ada' }, { id: 'b1', name: 'Bea', member: 'm-bea' }, { id: 'c1', name: 'Cy', member: 'm-cy' }]);
  score(h, 'b1', 2, 6);
  h.addHuman('b2', 'Bea', 'm-bea');
  assert.equal(h.humans().length, 3);
  assert.equal(seatOf(h, 'b2').wins, 2);
  h.removeHuman('b1');
  assert.equal(h.away.length, 0);
  assert.equal(seatOf(h, 'b2').ko, 6);
});
