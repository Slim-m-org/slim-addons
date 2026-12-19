import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, type HostEnt } from '../src/host.ts';
import { memberKey } from '../src/seats.ts';
import { PLAYING_BIT, setTeamOfEnt, teamOfEnt } from '../src/teams.ts';
import { parseRoster, parseWorld } from '../src/wire.ts';
import { FakeRoom, world } from './room.ts';

const TDM = 3;
const ARMS = 1;

function mk(): Host {
  let s = 5;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const h = new Host(world, { rnd, bots: 0 });
  h.stress = false;
  return h;
}

function join(h: Host, peer: string, name: string, member?: string): HostEnt {
  h.seats.note(peer, member);
  return h.addHuman(peer, name)!;
}

function score(e: HostEnt, kills: number, deaths = 0): void {
  e.kills = kills;
  e.deaths = deaths;
}

test('two people with one name each get their own score back, whoever reloads first', () => {
  for (const order of [['m1', 'm2'], ['m2', 'm1']]) {
    const h = mk();
    score(join(h, 'p1', 'Ada', 'm1'), 5, 1);
    score(join(h, 'p2', 'Ada', 'm2'), 9, 3);
    const peers: Record<string, string> = { m1: 'p1', m2: 'p2' };
    let n = 10;
    for (const m of order) {
      h.removeHuman(peers[m]);
      peers[m] = `p${n++}`;
      join(h, peers[m], 'Ada', m);
    }
    assert.deepEqual([h.byPeer(peers.m1)!.kills, h.byPeer(peers.m1)!.deaths], [5, 1], `m1 after ${order}`);
    assert.deepEqual([h.byPeer(peers.m2)!.kills, h.byPeer(peers.m2)!.deaths], [9, 3], `m2 after ${order}`);
  }
});

test('a reload whose join comes before the old connection leaves still finds the seat', () => {
  const h = mk();
  score(join(h, 'p1', 'Ada', 'm1'), 7);
  const fresh = join(h, 'p2', 'Ada', 'm1');
  assert.equal(fresh.kills, 0);
  h.removeHuman('p1');
  assert.equal(h.byPeer('p2')!.kills, 7);
});

test('somebody new with the same name does not get an away person\'s seat', () => {
  const h = mk();
  score(join(h, 'p1', 'Ada', 'm1'), 6);
  h.removeHuman('p1');
  assert.equal(join(h, 'p2', 'Ada', 'm9').kills, 0);
  assert.equal(join(h, 'p3', 'Ada', 'm1').kills, 6, 'and the real one still can');
});

test('without a member id a name matches only when one seat is away and nobody here has it', () => {
  const h = mk();
  score(join(h, 'p1', 'Ada'), 4);
  h.removeHuman('p1');
  assert.equal(join(h, 'p2', 'Ada').kills, 4, 'one away seat with that name');
  const g = mk();
  score(join(g, 'p1', 'Ada'), 4);
  score(join(g, 'p2', 'Ada'), 8);
  g.removeHuman('p1');
  g.removeHuman('p2');
  assert.equal(join(g, 'p3', 'Ada').kills, 0, 'two away seats with that name give a fresh seat');
  const f = mk();
  score(join(f, 'p1', 'Ada'), 4);
  join(f, 'p2', 'Bea');
  f.removeHuman('p1');
  join(f, 'p3', 'Cy');
  assert.equal(join(f, 'p4', 'Bea').kills, 0, 'a name that is not away');
  const e = mk();
  score(join(e, 'p1', 'Ada'), 4);
  e.removeHuman('p1');
  join(e, 'p2', 'Ada');
  assert.equal(join(e, 'p3', 'Ada').kills, 0, 'and a second person with it, now that it is taken');
});

test('a reload after the host changed still gets the seat, carried on the roster', () => {
  const h = mk();
  join(h, 'p1', 'Ada', 'm1');
  join(h, 'p2', 'Bea', 'm2');
  score(join(h, 'p3', 'Cy', 'm3'), 8, 2);
  h.removeHuman('p3');
  const text = h.buildRoster();
  assert.ok(text.length < 4096);
  const roster = parseRoster(JSON.parse(text))!;
  assert.equal(roster.aw?.length, 1);
  const next = mk();
  next.seats.note('p2', 'm2');
  next.adopt(roster, new Map(parseWorld(JSON.parse(h.buildSnapshot()[0]))!.e.map((r) => [r.slot, r])), new Map([['p2', 'Bea']]), 100);
  const back = join(next, 'p4', 'Cy', 'm3');
  assert.deepEqual([back.kills, back.deaths], [8, 2]);
});

test('team and arms race place come back with the person', () => {
  const t = mk();
  t.setMode(TDM);
  const a = join(t, 'p1', 'Ada', 'm1');
  join(t, 'p2', 'Bea', 'm2');
  join(t, 'p3', 'Cy', 'm3');
  const team = teamOfEnt(a);
  score(a, 3);
  t.removeHuman('p1');
  assert.equal(teamOfEnt(join(t, 'p4', 'Ada', 'm1')), team);
  const r = mk();
  r.setMode(ARMS);
  const b = join(r, 'p1', 'Ada', 'm1');
  b.level = 4;
  score(b, 4);
  r.removeHuman('p1');
  assert.equal(join(r, 'p2', 'Ada', 'm1').level, 4);
});

test('a new round clears the seats of people who are away', () => {
  const h = mk();
  score(join(h, 'p1', 'Ada', 'm1'), 5);
  h.removeHuman('p1');
  h.setMode(ARMS);
  assert.equal(join(h, 'p2', 'Ada', 'm1').kills, 0);
});

test('a roster with bad away entries is refused, and one without them reads', () => {
  const base = { t: 'r', k: 1, s: [], m: [0, 5000, 1], pt: [], x: 0, o: [0, 1, 0] };
  assert.equal(parseRoster({ ...base, aw: [['a', 'Ada', 1, 2, 3, 0]] })?.aw?.length, 1);
  assert.equal(parseRoster({ ...base, aw: [['a', 'Ada', 1, 2]] })?.aw?.length, 0, 'a bad seat is dropped, not the roster');
  assert.equal(parseRoster({ ...base, aw: [['x'.repeat(40), 'Ada', 1, 2, 3, 0]] })?.aw?.length, 0);
  assert.equal(parseRoster(base)?.aw, undefined);
});

test('the member key is short and stable, and empty without a member', () => {
  assert.equal(memberKey(undefined), '');
  assert.equal(memberKey('x'.repeat(128)).length <= 8, true);
  assert.equal(memberKey('abc'), memberKey('abc'));
  assert.notEqual(memberKey('abc'), memberKey('abd'));
});

test('two people with one name are told apart on every screen', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', false, undefined, 'm1');
  const b = room.join('Ada', false, undefined, 'm2');
  const c = room.join('Bea', false, undefined, 'm3');
  room.run(3);
  for (const m of [a, b, c]) {
    const names = m.session.scoreboard().filter((r) => !r.bot).map((r) => r.name).sort();
    assert.deepEqual(names, ['Ada', 'Ada (2)', 'Bea'], m.name);
  }
});

test('a reload in a running room gives the score back through the real session path', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', false, undefined, 'm1');
  const b = room.join('Bea', false, undefined, 'm2');
  room.run(3);
  const host = room.host().session.host!;
  score(host.byPeer(b.id)!, 6, 2);
  room.leave(b);
  room.run(1);
  const again = room.join('Bea', false, undefined, 'm2');
  room.run(3);
  const mine = host.byPeer(again.id)!;
  assert.deepEqual([mine.kills, mine.deaths], [6, 2]);
  assert.ok(a.session);
});

test('names are cut by code point and lone surrogates are dropped, so the relay never sees half an emoji', async () => {
  const { cleanName } = await import('../src/util.ts');
  const { parsePeer } = await import('../../../../web-shared/src/net.ts');
  const { NET_CONFIG } = await import('../src/netconfig.ts');
  const face = '\u{1F600}';
  for (const n of [15, 16, 17, 19, 20, 21]) {
    const out = cleanName('a'.repeat(n - 1) + face + 'zzzz');
    assert.doesNotThrow(() => encodeURIComponent(out), `cut at ${n}`);
    assert.equal(JSON.parse(JSON.stringify(out)), out);
  }
  assert.doesNotThrow(() => encodeURIComponent(cleanName('ab\ud83dcd\ude00')));
  const peer = parsePeer({ id: 'p', name: 'x'.repeat(79) + face + 'y' }, NET_CONFIG)!;
  assert.doesNotThrow(() => encodeURIComponent(peer.name));
  const h = mk();
  const e = join(h, 'p1', 'x'.repeat(15) + face, 'm1');
  e.name = 'x'.repeat(15) + face;
  score(e, 3);
  h.removeHuman('p1');
  assert.doesNotThrow(() => encodeURIComponent(h.seats.away[0].name));
});

test('a frame that throws while read does not escape the session', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', false);
  room.run(2);
  const bomb = { t: 'w', get e() { throw new Error('boom'); } };
  assert.doesNotThrow(() => a.session.onMsg(room.hostId, bomb));
});

test('a person who comes back to a team game keeps their team when they press Play', () => {
  for (let seed = 1; seed < 20; seed++) {
    let s = seed;
    const h = new Host(world, { rnd: () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296), bots: 0 });
    h.setMode(TDM);
    const play = (peer: string, member: string): void => {
      join(h, peer, peer, member);
      h.handleState(peer, { n: 1, p: [0, 0, 0, 0, 0], f: PLAYING_BIT, w: 0, rc: h.byPeer(peer)!.rc, sh: [] });
    };
    play('a', 'ma');
    play('b', 'mb');
    play('c', 'mc');
    for (const [peer, team] of [['a', 0], ['b', 0], ['c', 1]] as const) setTeamOfEnt(h.byPeer(peer)!, team);
    score(h.byPeer('a')!, 3);
    h.removeHuman('a');
    play('a2', 'ma');
    assert.ok(teamOfEnt(h.byPeer('a2')!) === 0, `seed ${seed}`);
  }
});
