import test from 'node:test';
import assert from 'node:assert/strict';
import type { Host, HostEnt } from '../src/host.ts';
import { CLAIM_MS, Limiter, newer } from '../src/succession.ts';
import type { RosterMsg } from '../src/wire.ts';
import { FakeRoom, type Member } from './room.ts';

const ARMS = 1;

function crew(n: number): { room: FakeRoom; ms: Member[] } {
  const room = new FakeRoom();
  const ms = Array.from({ length: n }, (_, i) => room.join(['Ada', 'Bea', 'Cy', 'Dan'][i], false, undefined, `m${i}`));
  for (const m of ms) m.session.playing = true;
  room.run(3);
  return { room, ms };
}

const entOf = (host: Host, m: Member): HostEnt => host.byPeer(m.id)!;

test('the newest game is the later epoch, then the later tick', () => {
  const r = (ep: number | undefined, k: number) => ({ ep, k }) as RosterMsg;
  assert.equal(newer(r(2, 1), r(1, 900)), true);
  assert.equal(newer(r(1, 900), r(2, 1)), false);
  assert.equal(newer(r(1, 5), r(1, 4)), true);
  assert.equal(newer(r(undefined, 5), undefined), true);
  assert.equal(newer(r(undefined, 5), r(undefined, 5)), false);
});

test('the host hides the tab in the menu and the next host still has what only the hidden host knew', () => {
  const { room, ms: [a, b] } = crew(2);
  const hostA = a.session.host!;
  a.hidden = true;
  a.session.setVisible(false);
  entOf(hostA, a).kills = 7;
  room.yield(a);
  room.run(2);
  const hostB = b.session.host!;
  assert.ok(hostB, 'the newcomer took over');
  assert.equal(entOf(hostB, a).kills, 7);
  assert.ok(hostB.epoch > hostA.epoch);
});

test('the host hides the tab on the results screen and the next host is on the results screen too', () => {
  const { room, ms: [a, b] } = crew(2);
  const hostA = a.session.host!;
  a.hidden = true;
  hostA.phase = 1;
  hostA.clockMs = 9000;
  room.yield(a);
  room.run(1);
  const hostB = b.session.host!;
  assert.equal(hostB.phase, 1);
  assert.ok(hostB.clockMs > 5000 && hostB.clockMs <= 9000, `clock ${hostB.clockMs}`);
});

test('a solo host with bots hides the tab and a friend who joins and becomes host does not start a new game', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', false, undefined, 'm0');
  a.session.playing = true;
  room.run(3);
  room.choose({ mode: ARMS });
  room.run(1);
  a.hidden = true;
  entOf(a.session.host!, a).kills = 5;
  const b = room.join('Bea', false, undefined, 'm1');
  room.yield(a);
  room.run(2);
  const hostB = b.session.host!;
  assert.equal(hostB.mode, ARMS);
  assert.equal(entOf(hostB, a).kills, 5);
  assert.ok(hostB.bots !== undefined);
});

test('a host drops, another takes over, and the first returns as host with everything the second built up', () => {
  const { room, ms: [a, b, c] } = crew(3);
  const first = a.session.host!.epoch;
  room.drop(a);
  room.run(3);
  const second = b.session.host!;
  assert.ok(second.epoch > first);
  entOf(second, c).kills = 4;
  second.clockMs = 111000;
  room.run(1);
  room.reconnect(a);
  room.run(2);
  assert.ok(a.session.host === null, 'expected null');
  room.yield(b);
  room.run(2);
  const back = a.session.host!;
  assert.ok(back, 'the first host has the role again');
  assert.ok(back.epoch > second.epoch);
  assert.equal(entOf(back, c).kills, 4);
  assert.ok(back.clockMs <= 111000 && back.clockMs > 100000, `clock ${back.clockMs}`);
});

test('a host whose line was down is brought up to date from the welcome list', () => {
  const { room, ms: [a, b, c] } = crew(3);
  a.offline = true;
  room.leave(c);
  const d = room.join('Dan', false, undefined, 'm3');
  room.reconnect(a);
  room.run(1.5);
  const host = a.session.host!;
  assert.ok(host.byPeer(c.id) === undefined, 'expected undefined');
  assert.ok(host.byPeer(d.id));
  assert.ok(host.byPeer(b.id));
  assert.equal(a.session.peers.has(c.id), false);
});

test('one page flooding commands and states is cut to a burst, then a trickle', () => {
  const { room, ms: [a, b] } = crew(2);
  const host = a.session.host!;
  let seen = 0;
  const handle = host.handleCmd.bind(host);
  host.handleCmd = (peer, cmd) => {
    if (peer === b.id) seen++;
    handle(peer, cmd);
  };
  for (let i = 0; i < 500; i++) a.session.onMsg(b.id, { t: 'c', c: 'camo', v: i % 5 });
  assert.ok(seen > 0 && seen <= 12, `seen ${seen}`);
  room.run(1);
  const before = seen;
  for (let i = 0; i < 500; i++) a.session.onMsg(b.id, { t: 'c', c: 'camo', v: i % 5 });
  assert.ok(seen - before >= 3 && seen - before <= 12, `later ${seen - before}`);
  const states = new Limiter(60, 40);
  let ok = 0;
  for (let i = 0; i < 500; i++) if (states.take('x', 0)) ok++;
  assert.equal(ok, 60);
});

test('somebody who joins late is seated, and a queued player with a free seat is seated when the round starts', () => {
  const { room, ms: [a, b] } = crew(2);
  const c = room.join('Cy', false, undefined, 'm2');
  room.run(1);
  const host = a.session.host!;
  assert.equal(entOf(host, c).waiting, true);
  c.session.playing = true;
  room.run(2);
  assert.equal(entOf(host, c).waiting, false);
  const e = entOf(host, b);
  e.queued = true;
  e.alive = false;
  (host as unknown as { newRound(): void }).newRound();
  assert.equal(e.queued, false);
  assert.equal(e.alive, true);
});

test('the match clock, the round and the grace before a refused suggestion can be repeated all carry over', () => {
  const { room, ms: [a, b] } = crew(2);
  const host = a.session.host!;
  host.clockMs = 123000;
  (host as unknown as { round: number }).round = 5;
  const retry = (host.ballots as unknown as { retryAt: Map<string, number> }).retryAt;
  retry.set(b.id, host.t + 15000);
  room.run(1.2);
  a.hidden = true;
  room.yield(a);
  room.run(2);
  const next = b.session.host!;
  assert.ok(next.clockMs > 118000 && next.clockMs <= 123000, `clock ${next.clockMs}`);
  assert.equal((next as unknown as { round: number }).round, 5);
  const left = ((next.ballots as unknown as { retryAt: Map<string, number> }).retryAt.get(b.id) ?? 0) - next.t;
  assert.ok(left > 8000 && left <= 15000, `grace ${left}`);
});

test('a hidden page counts as away at once, stays a peer, and any command brings it back', () => {
  const { room, ms: [a, b, c] } = crew(3);
  const host = a.session.host!;
  const other = { ...host.plan(), bots: host.plan().bots === 0 ? 1 : 0 };
  a.session.suggest(other);
  assert.ok(host.ballots.open, 'with everybody looking a suggestion needs a second yes');
  host.ballots.open = null;
  b.hidden = true;
  c.hidden = true;
  b.session.setVisible(false);
  c.session.setVisible(false);
  room.run(60);
  assert.equal(host.humans().length, 3, 'a hidden page is still a player');
  assert.equal(entOf(host, b).away, true);
  a.session.suggest(other);
  assert.ok(host.ballots.open === null, 'expected null');
  assert.ok(JSON.stringify(host.plan()) === JSON.stringify(other), 'the one who is looking decides');
  host.handleCmd(b.id, { c: 'camo', v: 1 });
  assert.equal(entOf(host, b).away, false);
  b.session.setVisible(true);
  room.run(0.2);
  assert.equal(entOf(host, c).away, true);
  c.session.setVisible(true);
  room.run(0.2);
  assert.equal(entOf(host, c).away, false);
});

test('visibility is reported on a welcome and on every host change', () => {
  const { room, ms: [a, b, c] } = crew(3);
  const host = a.session.host!;
  b.session.visible = false;
  b.hidden = true;
  room.reconnect(b);
  room.run(0.5);
  assert.equal(entOf(host, b).away, true, 'on welcome');
  b.hidden = false;
  b.session.setVisible(true);
  c.hidden = true;
  c.session.setVisible(false);
  room.run(0.5);
  room.yield(a);
  room.run(2);
  assert.equal(b.session.host?.byPeer(c.id)?.away, true, 'after the host changed');
});

test('a new host publishes nothing and accepts nothing until it has asked everybody', () => {
  const { room, ms: [a, b, c] } = crew(3);
  const sentBefore = b.sentTypes.length;
  room.yield(a);
  assert.ok(b.session.host === null, 'expected null');
  assert.equal(b.session.isHost, false);
  assert.deepEqual(b.sentTypes.slice(sentBefore), ['q']);
  b.session.onMsg(c.id, { t: 'c', c: 'map', v: 1 });
  b.session.onMsg(c.id, { t: 'c', c: 'suggest', v: [0, 0, 0, 1] });
  room.run(1);
  const host = b.session.host!;
  assert.ok(host);
  assert.ok(host.ballots.open === null, 'expected null');
  assert.ok(b.sentTypes.slice(sentBefore).every((t, i) => i > 0 || t === 'q'));
});

test('a peer that never answers delays the new host only until the claim timeout', () => {
  const { room, ms: [a, b, c] } = crew(3);
  c.offline = true;
  a.hidden = true;
  room.yield(a);
  room.run(CLAIM_MS / 2000);
  assert.ok(b.session.host === null, 'expected null');
  room.run(1);
  assert.ok(b.session.host);
});

test('a host with no state anywhere starts a fresh game, with epoch 1', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', false);
  assert.equal(a.session.host?.epoch, 1);
});
