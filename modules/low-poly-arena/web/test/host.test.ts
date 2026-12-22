import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, type HostEnt } from '../src/host.ts';
import { MAX_HP, PROTECT_MS, RESPAWN_MS, SCORE_LIMIT, SIM_DT } from '../src/consts.ts';
import { eyeHeight, SHOT_ANGLE, WEAPONS } from '../src/combat.ts';

const BODY = WEAPONS[0].damage;
const HEAD = WEAPONS[0].damage * WEAPONS[0].headMul;
import { FLAG_WATCH, parseState, parseRoster, parseWorld, type ShotClaim, type StateMsg } from '../src/wire.ts';
import { world } from './room.ts';

function mk(): Host {
  let s = 7;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const h = new Host(world, { rnd });
  h.stress = false;
  return h;
}

const press = (h: Host, peer: string): void => {
  const e = h.byPeer(peer)!;
  h.handleState(peer, { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: e.rc, sh: [] });
};

// Plain host with the bots removed so that only the test's players act.
function bare(): Host {
  const h = mk();
  h.addHuman('a', 'Ada');
  h.addHuman('b', 'Bea');
  press(h, 'a');
  press(h, 'b');
  for (const e of [...h.ents.values()]) if (e.kind === 1) h.ents.delete(e.slot);
  return h;
}

const place = (h: Host, peer: string, x: number, y: number, z: number, crouch = false): HostEnt => {
  const e = h.byPeer(peer)!;
  e.body.x = x; e.body.y = y; e.body.z = z; e.body.crouch = crouch;
  e.protectUntil = 0;
  return e;
};

function claim(shooter: HostEnt, tx: number, ty: number, tz: number, n: number, w = 0, seed = 1): ShotClaim {
  const o = [shooter.body.x, shooter.body.y + eyeHeight(shooter.body.crouch), shooter.body.z];
  const dx = tx - o[0]; const dy = ty - o[1]; const dz = tz - o[2];
  return { n, w, o: [Math.round(o[0] * 100), Math.round(o[1] * 100), Math.round(o[2] * 100)], yaw: Math.round(Math.atan2(-dx, -dz) * SHOT_ANGLE), pitch: Math.round(Math.atan2(dy, Math.hypot(dx, dz)) * SHOT_ANGLE), seed, at: 0x7fffffff };
}

function send(h: Host, peer: string, shots: ShotClaim[], extra: Partial<StateMsg> = {}): void {
  const e = h.byPeer(peer)!;
  h.handleState(peer, { n: 1, p: [Math.round(e.body.x * 100), Math.round(e.body.y * 100), Math.round(e.body.z * 100), 0, 0], f: 4 | (e.body.crouch ? 2 : 0), w: 0, rc: e.rc, sh: shots, ...extra });
}

const advance = (h: Host, ms: number): void => { for (let i = 0; i < ms / 1000 / SIM_DT; i++) { h.step(SIM_DT); if (i % 3 === 0) h.buildSnapshot(); } };

test('a valid claim hurts the target, a head shot hurts more', () => {
  const h = bare();
  const a = place(h, 'a', 28, 0, 9);
  const b = place(h, 'b', 28, 0, 19);
  h.buildSnapshot();
  send(h, 'a', [claim(a, 28, 1.0, 19, 1)]);
  assert.equal(b.hp, MAX_HP - BODY);
  advance(h, 200);
  send(h, 'a', [claim(a, 28, 1.62, 19, 2)]);
  assert.equal(b.hp, MAX_HP - BODY - HEAD);
});

test('shots faster than the weapon allows are dropped, but a late bunch of honest ones is not', () => {
  const h = bare();
  const a = place(h, 'a', 28, 0, 9);
  place(h, 'b', 28, 0, 19);
  h.buildSnapshot();
  send(h, 'a', Array.from({ length: 12 }, (_, i) => claim(a, 28, 1, 19, i + 1)));
  assert.equal(h.stats.shotsAccepted, 7, 'a stalled line may deliver half a second of shots at once');
  assert.equal(h.stats.shotsRejected, 5);
});

test('a steady rifle never trips the rate check, even when its claims arrive in bunches', () => {
  const h = bare();
  const a = place(h, 'a', 28, 0, 9);
  place(h, 'b', 28, 0, 19);
  h.buildSnapshot();
  let n = 0;
  for (let burst = 0; burst < 7; burst++) {
    send(h, 'a', Array.from({ length: 4 }, () => claim(a, 28, 1, 19, ++n)));
    advance(h, 4 * 110);
  }
  assert.equal(h.stats.shotsRejected, 0);
});

test('a repeated shot number is ignored', () => {
  const h = bare();
  const a = place(h, 'a', 28, 0, 9);
  const b = place(h, 'b', 28, 0, 19);
  h.buildSnapshot();
  send(h, 'a', [claim(a, 28, 1, 19, 1)]);
  advance(h, 300);
  send(h, 'a', [claim(a, 28, 1, 19, 1)]);
  assert.equal(b.hp, MAX_HP - BODY);
});

test('cover stops a claimed shot', () => {
  const h = bare();
  const a = place(h, 'a', 15, 0, 0, true);
  const b = place(h, 'b', 29, 0, 0);
  h.buildSnapshot();
  send(h, 'a', [claim(a, 29, 1.0, 0, 1)]);
  assert.equal(b.hp, MAX_HP);
});

test('a claim from far away from the shooter or aimed at nothing does no damage', () => {
  const h = bare();
  const a = place(h, 'a', 28, 0, 9);
  const b = place(h, 'b', 28, 0, 19);
  h.buildSnapshot();
  const far = claim(a, 28, 1, 19, 1);
  far.o = [far.o[0], far.o[1], far.o[2] + 600];
  send(h, 'a', [far]);
  assert.equal(b.hp, MAX_HP);
  advance(h, 200);
  const off = claim(a, 24, 1, 19, 2);
  send(h, 'a', [off]);
  assert.equal(b.hp, MAX_HP);
});

test('a target that just moved is hit where the shooter saw it', () => {
  const h = bare();
  const a = place(h, 'a', 28, 0, 9);
  const b = place(h, 'b', 28, 0, 19);
  advance(h, 100);
  const seen = Math.floor(h.t) - 10;
  b.body.x = 29.2;
  h.t += 100;
  h.buildSnapshot();
  send(h, 'a', [claim(a, 28, 1, 19, 1)]);
  assert.equal(b.hp, MAX_HP, 'nobody stands there now');
  h.t += 200;
  send(h, 'a', [{ ...claim(a, 28, 1, 19, 2), at: seen }]);
  assert.equal(b.hp, MAX_HP - BODY);
});

test('a dead shooter and a target under spawn protection are harmless and unharmed', () => {
  const h = bare();
  const a = place(h, 'a', 28, 0, 9);
  const b = place(h, 'b', 28, 0, 19);
  h.buildSnapshot();
  b.protectUntil = h.t + PROTECT_MS;
  send(h, 'a', [claim(a, 28, 1, 19, 1)]);
  assert.equal(b.hp, MAX_HP);
  b.protectUntil = 0;
  a.alive = false;
  advance(h, 200);
  send(h, 'a', [claim(a, 28, 1, 19, 2)]);
  assert.equal(b.hp, MAX_HP);
});

test('the shotgun hurts at close range and barely at long range', () => {
  const h = bare();
  const a = place(h, 'a', 28, 0, 9);
  const b = place(h, 'b', 28, 0, 12);
  h.buildSnapshot();
  send(h, 'a', [claim(a, 28, 1.0, 12, 1, 1, 5)]);
  const near = MAX_HP - b.hp;
  assert.ok(near >= 40, `close range ${near}`);
  const h2 = bare();
  const a2 = place(h2, 'a', 28, 0, -28);
  const b2 = place(h2, 'b', 28, 0, 8);
  h2.buildSnapshot();
  send(h2, 'a', [claim(a2, 28, 1.0, 8, 1, 1, 5)]);
  assert.ok(MAX_HP - b2.hp < 30, `long range ${MAX_HP - b2.hp}`);
});

test('a kill is scored, the victim respawns with protection and a new teleport count', () => {
  const h = bare();
  const a = place(h, 'a', 28, 0, 9);
  const b = place(h, 'b', 28, 0, 19);
  h.buildSnapshot();
  for (let i = 1; i <= 4; i++) {
    send(h, 'a', [claim(a, 28, 1.62, 19, i)]);
    advance(h, 130);
  }
  assert.equal(b.alive, false);
  assert.equal(a.kills, 1);
  assert.equal(b.deaths, 1);
  const rc = b.rc;
  advance(h, RESPAWN_MS + 200);
  assert.equal(b.alive, true);
  assert.equal(b.hp, MAX_HP);
  assert.notEqual(b.rc, rc);
  assert.ok(b.protectUntil > h.t);
});

test('the round ends at the score limit, then restarts with fresh scores', () => {
  const h = bare();
  const a = place(h, 'a', 28, 0, 9);
  place(h, 'b', 28, 0, 19);
  a.kills = SCORE_LIMIT - 1;
  const b = h.byPeer('b')!;
  b.hp = 1;
  h.buildSnapshot();
  send(h, 'a', [claim(a, 28, 1, 19, 1)]);
  assert.equal(h.phase, 1);
  const frames = h.buildSnapshot().map((f) => parseWorld(JSON.parse(f))!);
  assert.ok(frames[0].ev.some((e) => e.k === 'round' && e.phase === 1 && e.winner === a.slot));
  advance(h, 13000);
  assert.equal(h.phase, 0);
  assert.equal(a.kills, 0);
  assert.equal(h.round, 2);
});

test('the clock ends the round too', () => {
  const h = bare();
  h.clockMs = 500;
  advance(h, 600);
  assert.equal(h.phase, 1);
});

test('a teleporting client is rejected and then corrected', () => {
  const h = bare();
  const a = place(h, 'a', 28, 0, 9);
  advance(h, 100);
  const rc = a.rc;
  for (let i = 0; i < 5; i++) {
    advance(h, 50);
    h.handleState('a', { n: i, p: [-2000, 0, -2000, 0, 0], f: 4, w: 0, rc: a.rc, sh: [] });
  }
  assert.ok(a.body.x > 27);
  assert.notEqual(a.rc, rc);
  const frozen = a.body.x;
  h.handleState('a', { n: 9, p: [0, 0, 0, 0, 0], f: 4, w: 0, rc, sh: [] });
  assert.equal(a.body.x, frozen);
});

test('a client inside a wall is refused', () => {
  const h = bare();
  const a = place(h, 'a', 28, 0, 9);
  advance(h, 50);
  h.handleState('a', { n: 1, p: [2800, 0, 940, 0, 0], f: 4, w: 0, rc: a.rc, sh: [] });
  assert.ok(Math.abs(a.body.x - 28) < 0.01);
  h.handleState('a', { n: 2, p: [2850, 0, 900, 0, 0], f: 4, w: 0, rc: a.rc, sh: [] });
  advance(h, 60);
  h.handleState('a', { n: 3, p: [2830, 0, 920, 0, 0], f: 4, w: 0, rc: a.rc, sh: [] });
  assert.ok(a.body.x >= 28);
});

test('bots fill the arena alone and leave as people join', () => {
  const h = mk();
  h.addHuman('a', 'Ada');
  const bots = () => [...h.ents.values()].filter((e) => e.kind === 1).length;
  assert.equal(bots(), 5);
  h.addHuman('b', 'Bea');
  assert.equal(bots(), 4);
  for (const p of ['c', 'd', 'e', 'f']) h.addHuman(p, p);
  assert.equal(bots(), 0);
  h.removeHuman('f');
  assert.equal(bots(), 1);
});

test('the arena is full at twelve people', () => {
  const h = mk();
  for (let i = 0; i < 12; i++) assert.ok(h.addHuman(`p${i}`, `P${i}`));
  assert.equal(h.addHuman('late', 'Late'), null);
});

test('stress adds bots and turning it off removes them', () => {
  const h = mk();
  h.addHuman('a', 'Ada');
  h.handleCmd('a', { c: 'stress', v: 1 });
  assert.equal(h.ents.size, 1 + 5 + 24);
  h.handleCmd('a', { c: 'stress', v: 0 });
  assert.equal(h.ents.size, 6);
});

test('a snapshot of a full arena stays under the frame limit and parses', () => {
  const h = mk();
  for (let i = 0; i < 12; i++) h.addHuman(`p${i}`, `P${i}`);
  h.setStress(true);
  advance(h, 2000);
  for (let i = 0; i < 20; i++) {
    h.buildSnapshot().forEach((f) => {
      assert.ok(f.length + 60 < 4096, `frame ${f.length}`);
      assert.ok(parseWorld(JSON.parse(f)));
    });
  }
  const r = h.buildRoster();
  assert.ok(r.length < 4000, `roster ${r.length}`);
  assert.ok(parseRoster(JSON.parse(r)));
  assert.ok(h.ents.size >= 36);
});

test('bots shoot, hit and kill each other', () => {
  const h = mk();
  h.addHuman('a', 'Ada');
  advance(h, 60000);
  const bots = [...h.ents.values()].filter((e) => e.kind === 1);
  assert.ok(bots.reduce((s, b) => s + b.kills, 0) > 3, 'bots score kills');
  assert.ok(h.stats.shotsAccepted === 0);
});

test('bots move around the map rather than standing still', () => {
  const h = mk();
  h.addHuman('a', 'Ada');
  const start = new Map([...h.ents.values()].map((e) => [e.slot, [e.body.x, e.body.z]]));
  advance(h, 20000);
  let moved = 0;
  for (const e of h.ents.values()) if (e.kind === 1 && Math.hypot(e.body.x - start.get(e.slot)![0], e.body.z - start.get(e.slot)![1]) > 4) moved++;
  assert.ok(moved >= 3, `moved ${moved}`);
});

test('a joined human is not in the arena until they press Play', () => {
  const h = mk();
  const e = h.addHuman('a', 'Ada')!;
  const bots = () => [...h.ents.values()].filter((x) => x.kind === 1).length;
  assert.ok(e.waiting && !e.alive);
  assert.equal(bots(), 5, 'bots fill as if the human was coming');
  advance(h, 6000);
  assert.ok(!e.alive && e.deaths === 0 && e.hp === MAX_HP, 'bots cannot kill a waiting player');
  const rec = parseWorld(JSON.parse(h.buildSnapshot()[0]))!.e.find((r) => r.slot === e.slot)!;
  assert.ok((rec.flags & FLAG_WATCH) !== 0 && (rec.flags & 1) === 0, 'the wire says watching, not alive');
  h.handleState('a', { n: 2, p: [0, 0, 0, 0, 0], f: 1 | 4, w: 0, rc: e.rc, sh: [] });
  assert.ok(e.waiting && !e.alive, 'an alive flag from the client is not Play');
  press(h, 'a');
  assert.ok(!e.waiting && e.alive && e.hp === MAX_HP && e.protectUntil > h.t, 'Play spawns them with protection');
});

test('a waiting player cannot shoot, pick up or be a bot target, and a new round leaves them out', () => {
  const h = bare();
  const w = h.addHuman('w', 'Wes')!;
  w.body.x = 28; w.body.y = 0; w.body.z = 9;
  const a = place(h, 'a', 28, 0, 19);
  h.buildSnapshot();
  const hp = a.hp;
  h.handleState('w', { n: 1, p: [2800, 0, 900, 0, 0], f: 4, w: 0, rc: w.rc, sh: [claim(w, 28, 1, 19, 1)] });
  assert.equal(a.hp, hp);
  assert.equal(w.body.x, 28, 'position from a waiting peer is ignored');
  h.clockMs = 10;
  advance(h, 500);
  h.clockMs = 10;
  advance(h, 6000);
  assert.ok(w.waiting && !w.alive, 'still waiting after rounds');
  assert.ok(h.byPeer('a')!.alive);
});

test('a hostile state from a waiting peer is refused or harmless', () => {
  const h = mk();
  const e = h.addHuman('a', 'Ada')!;
  for (const f of [-1, 256, NaN, '64', null]) assert.equal(parseState({ t: 's', n: 1, p: [0, 0, 0, 0, 0], f, w: 0, rc: 0 }), null);
  h.handleState('nobody', { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: 0, sh: [] });
  assert.ok(e.waiting);
  const bad = parseRoster({ t: 'r', k: 1, s: [[0, 0, 'a'], [0, 0, 'b']], m: [0, 1, 1], pt: [], x: 0, o: [0, 2, 0] });
  assert.equal(bad, null);
});

test('a new host keeps a waiting player waiting and a playing one playing', () => {
  const h = mk();
  const a = h.addHuman('a', 'Ada')!;
  const b = h.addHuman('b', 'Bea')!;
  press(h, 'a');
  advance(h, 2000);
  const roster = parseRoster(JSON.parse(h.buildRoster()))!;
  const recs = new Map(parseWorld(JSON.parse(h.buildSnapshot()[0]))!.e.map((r) => [r.slot, r]));
  const next = mk();
  next.adopt(roster, recs, new Map([['a', 'Ada'], ['b', 'Bea']]), 100);
  assert.ok(next.byPeer('b')!.waiting && !next.byPeer('b')!.alive);
  assert.ok(!next.byPeer('a')!.waiting && next.byPeer('a')!.alive === a.alive);
  advance(next, 3000);
  assert.ok(next.byPeer('b')!.deaths === 0 && b.deaths === 0);
  press(next, 'b');
  assert.ok(next.byPeer('b')!.alive);
  const ghost = mk();
  ghost.adopt(roster, new Map(), new Map([['a', 'Ada'], ['b', 'Bea']]), 100);
  assert.ok(ghost.byPeer('a')!.waiting, 'a player with no record waits until their next state says Play');
});

test('a hostile last roster and records cannot break the next host or the clients parsing it', () => {
  const src = mk();
  src.addHuman('a', 'Ada');
  press(src, 'a');
  advance(src, 1000);
  const real = parseRoster(JSON.parse(src.buildRoster()))!;
  const recs = new Map(parseWorld(JSON.parse(src.buildSnapshot()[0]))!.e.map((r) => [r.slot, { ...r, kills: 9999, deaths: 9999 }]));
  const hostile = {
    ...real,
    m: [0, 3600000, 100000] as [number, number, number],
    s: [...real.s.filter((e) => e.kind === 1).map((e, i) => (i === 0 ? { ...e, ref: 'Bot\u202e\u0007'.padEnd(64, 'x') } : e)), { slot: 20, kind: 0 as const, ref: 'a' }, { slot: 21, kind: 0 as const, ref: 'a' }, { slot: 22, kind: 0 as const, ref: 'a' }],
  };
  const peers = new Map([['a', 'Ada']]);
  for (let i = 0; i < 12; i++) peers.set(`p${i}`, `P${i}`);
  const h = mk();
  h.adopt(hostile, recs, peers, 0);
  assert.equal(h.humans().filter((e) => e.peer === 'a').length, 1, 'a repeated peer id is one player');
  assert.ok(h.clockMs <= 300000 && h.round <= 99999);
  assert.ok(h.humans().length <= 12);
  for (const e of h.humans()) press(h, e.peer);
  const seen = new Set<number>();
  for (let r = 0; r < 4; r++) {
    h.clockMs = 10;
    for (let i = 0; i < 200; i++) {
      h.step(SIM_DT);
      if (i % 3 === 0) for (const frame of h.buildSnapshot()) {
        assert.ok(parseWorld(JSON.parse(frame)), `world frame parses (round ${h.round})`);
        assert.ok(frame.length <= 4096);
      }
      if (i % 30 === 0) assert.ok(parseRoster(JSON.parse(h.buildRoster())), 'roster parses');
    }
    seen.add(h.round);
  }
  assert.ok(seen.size > 1, 'rounds advance');
  const h2 = mk();
  h2.adopt({ ...real, m: [0, 1000, 99999] }, new Map(), new Map([['a', 'Ada']]), 0);
  h2.clockMs = 10;
  advance(h2, 500);
  assert.ok(h2.round >= 1 && h2.round <= 99999, 'the round wraps instead of passing the parser limit');
  assert.ok(parseWorld(JSON.parse(h2.buildSnapshot()[0])));
});

function roundEvent(h: Host): { winner: number } | undefined {
  for (const f of h.buildSnapshot()) {
    const ev = parseWorld(JSON.parse(f))!.ev.find((e) => e.k === 'round' && e.phase === 1);
    if (ev && ev.k === 'round') return { winner: ev.winner };
  }
  return undefined;
}

test('a clock that runs out on a full tie names nobody', () => {
  const h = bare();
  h.endRound();
  assert.equal(roundEvent(h)?.winner, -1);
});

test('a clock that runs out with one more kill names that player', () => {
  const h = bare();
  const b = h.byPeer('b')!;
  b.kills = 1;
  h.endRound();
  assert.equal(roundEvent(h)?.winner, b.slot);
});

test('a tie on kills is broken by fewer deaths', () => {
  const h = bare();
  const a = h.byPeer('a')!;
  h.byPeer('b')!.deaths = 1;
  h.endRound();
  assert.equal(roundEvent(h)?.winner, a.slot);
});

test('a page shows a round that ended level as a draw', async () => {
  const { FakeRoom } = await import('./room.ts');
  const room = new FakeRoom();
  const a = room.join('Ada', false);
  const b = room.join('Bea', false);
  a.session.playing = b.session.playing = true;
  room.run(2);
  const host = room.host().session.host!;
  host.endRound();
  room.run(0.5);
  assert.ok(a.session.roundDraw && b.session.roundDraw);
});

test('answering a new host\'s question leaves the roster due for broadcast', async () => {
  const { FakeRoom } = await import('./room.ts');
  const room = new FakeRoom();
  const a = room.join('Ada', false);
  room.run(2);
  const host = a.session.host!;
  host.buildRoster();
  host.dirtyRoster();
  (a.session as unknown as { answerQuery(to: string, n: number): void }).answerQuery('p9', 1);
  assert.ok(host.rosterDue());
});

test('a page that joins while the end screen is up learns who won, or that it was a draw', async () => {
  const { FakeRoom } = await import('./room.ts');
  const room = new FakeRoom();
  const a = room.join('Ada', false);
  const b = room.join('Bea', false);
  a.session.playing = b.session.playing = true;
  room.run(2);
  const host = room.host().session.host!;
  host.byPeer(b.id)!.kills = 3;
  host.endRound();
  room.run(3);
  const c = room.join('Cy', false);
  c.session.playing = true;
  room.run(1);
  assert.equal(c.session.match.phase, 1);
  assert.equal(c.session.roundWinner, 'Bea');
  assert.equal(c.session.roundDraw, false);
});

test('a page that joins during a draw is told it was a draw', async () => {
  const { FakeRoom } = await import('./room.ts');
  const room = new FakeRoom();
  const a = room.join('Ada', false);
  const b = room.join('Bea', false);
  a.session.playing = b.session.playing = true;
  room.run(2);
  room.host().session.host!.endRound();
  room.run(3);
  const c = room.join('Cy', false);
  c.session.playing = true;
  room.run(1);
  assert.equal(c.session.match.phase, 1);
  assert.equal(c.session.roundDraw, true);
});
