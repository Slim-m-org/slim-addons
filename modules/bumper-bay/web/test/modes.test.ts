import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { TEAM_BASE, assignTeams, verdict } from '../src/modes.ts';
import { ARENA_RANDOM, MODE_HILL, MODE_LAST, MODE_TEAMS, MOD_RANDOM } from '../src/rules.ts';
import { Sim } from '../src/sim.ts';
import { BOTS_OFF, PH_LOBBY, PH_MATCH_END, PH_PLAYING, PH_ROUND_END } from '../src/wire.ts';
import type { Member } from '../src/wire.ts';

const decided = (v: { over: boolean; winner: number }): { over: boolean; winner: number } => ({ over: v.over, winner: v.winner });
const member = (slot: number, bot = false): Member => ({ id: bot ? `bot:${slot}` : `p${slot}`, slot, name: `P${slot}`, bot, wins: 0, ko: 0, falls: 0, late: false, team: -1, key: '' });

function room(humans: string[], mode: number, seed = 6): Host {
  const host = new Host(humans[0], { send: () => true, events: () => undefined, seed });
  host.settings.bots = BOTS_OFF;
  host.settings.arena = 0;
  host.settings.mod = 0;
  host.settings.mode = mode;
  for (const h of humans) host.addHuman(h, h.toUpperCase());
  return host;
}
const advance = (h: Host, secs: number): void => { for (let i = 0; i < secs * 60; i++) h.update(1 / 60); };
const until = (h: Host, cond: () => boolean, secs: number): boolean => {
  for (let i = 0; i < secs * 60 && !cond(); i++) h.update(1 / 60);
  return cond();
};

test('teams are balanced, people are split first, and a team starts side by side', () => {
  const list = [member(0), member(1), member(2), member(3, true), member(4, true), member(5, true)];
  const order = assignTeams(list);
  const size = [list.filter((m) => m.team === 0).length, list.filter((m) => m.team === 1).length];
  assert.deepEqual(size, [3, 3]);
  assert.notEqual(list[0].team, list[1].team);
  const teams = order.map((slot) => list.find((m) => m.slot === slot)!.team);
  assert.deepEqual(teams, [...teams].sort());
});

test('an odd table puts the extra boat on one team and never leaves a team empty', () => {
  const list = [member(0), member(1), member(2)];
  assignTeams(list);
  assert.deepEqual([list.filter((m) => m.team === 0).length, list.filter((m) => m.team === 1).length].sort(), [1, 2]);
});

test('a teams round is over when only one team has a boat afloat', () => {
  const sim = new Sim(1);
  sim.place([0, 1, 2, 3]);
  const list = [member(0), member(1), member(2), member(3)];
  list[0].team = 0; list[1].team = 0; list[2].team = 1; list[3].team = 1;
  assert.equal(verdict(MODE_TEAMS, sim, list).over, false);
  sim.boats[2]!.alive = false;
  assert.equal(verdict(MODE_TEAMS, sim, list).over, false, 'one navy boat still afloat');
  sim.boats[3]!.alive = false;
  assert.deepEqual(decided(verdict(MODE_TEAMS, sim, list)), { over: true, winner: TEAM_BASE });
  sim.boats[0]!.alive = false;
  sim.boats[1]!.alive = false;
  assert.deepEqual(decided(verdict(MODE_TEAMS, sim, list)), { over: true, winner: -1 });
});

test('last boat standing ends on the last boat, and a sunk pair is a draw', () => {
  const sim = new Sim(1);
  sim.place([0, 1]);
  assert.equal(verdict(MODE_LAST, sim, []).over, false);
  sim.boats[1]!.alive = false;
  assert.deepEqual(decided(verdict(MODE_LAST, sim, [])), { over: true, winner: 0 });
  sim.boats[0]!.alive = false;
  assert.deepEqual(decided(verdict(MODE_LAST, sim, [])), { over: true, winner: -1 });
});

test('king of the raft is won at the goal, not by being the last afloat', () => {
  const sim = new Sim(1);
  sim.place([0, 1]);
  sim.mode = MODE_HILL;
  sim.boats[1]!.alive = false;
  assert.equal(verdict(MODE_HILL, sim, []).over, false);
  sim.hillScore[1] = sim.hillGoal;
  assert.deepEqual(decided(verdict(MODE_HILL, sim, [])), { over: true, winner: 1 });
});

test('only a boat alone on the raft scores, and a crowd scores nothing', () => {
  const sim = new Sim(1);
  sim.mode = MODE_HILL;
  sim.place([0, 1]);
  const [hx, hy] = sim.hillPos()!;
  sim.boats[0]!.x = hx; sim.boats[0]!.y = hy; sim.boats[0]!.vx = 0; sim.boats[0]!.vy = 0;
  sim.boats[1]!.x = -10; sim.boats[1]!.y = 8;
  const none = new Array(8).fill(null);
  for (let i = 0; i < 120; i++) sim.step(C.STEP, none);
  assert.ok(sim.hillScore[0] > 1.9 && sim.hillScore[1] === 0);
  const before = sim.hillScore[0];
  sim.boats[1]!.x = hx + 0.5; sim.boats[1]!.y = hy;
  sim.step(C.STEP, none);
  assert.equal(sim.hillScore[0], before);
});

test('the raft moves on, and there is no raft outside king of the raft', () => {
  const sim = new Sim(1);
  assert.equal(sim.hillPos(), null);
  sim.mode = MODE_HILL;
  const first = sim.hillPos();
  sim.t = C.HILL_MOVE + 1;
  assert.notDeepEqual(sim.hillPos(), first);
});

test('a teams match gives every boat on the winning team a round', () => {
  const host = room(['a', 'b', 'c', 'd'], MODE_TEAMS);
  host.command({ c: 'start' });
  assert.ok(host.members.every((m) => m.team >= 0));
  const winners = host.members.filter((m) => m.team === 0).map((m) => m.slot);
  advance(host, C.COUNTDOWN + 0.5);
  for (const m of host.members.filter((q) => q.team === 1)) host.sim.boats[m.slot]!.alive = false;
  assert.ok(until(host, () => host.ph === PH_ROUND_END, 3));
  assert.equal(host.rw, TEAM_BASE);
  assert.deepEqual(host.members.filter((m) => m.wins === 1).map((m) => m.slot).sort(), winners.sort());
});

test('a teams match is won by a team when its players reach the target', () => {
  const host = room(['a', 'b'], MODE_TEAMS);
  host.command({ c: 'set', target: 3 });
  host.command({ c: 'start' });
  for (let round = 0; round < 3; round++) {
    assert.ok(until(host, () => host.ph === PH_PLAYING, 12));
    const loser = host.members.find((m) => m.team === 1)!;
    host.sim.boats[loser.slot]!.alive = false;
    assert.ok(until(host, () => host.ph === PH_ROUND_END, 3));
    if (round < 2) assert.equal(host.win, -1);
  }
  assert.equal(host.win, TEAM_BASE);
  assert.ok(until(host, () => host.ph === PH_MATCH_END, 6));
});

test('leaving teams mode clears the teams', () => {
  const host = room(['a', 'b'], MODE_TEAMS);
  host.command({ c: 'start' });
  host.toLobby();
  assert.ok(host.members.every((m) => m.team === -1));
});

test('in king of the raft a boat that falls in comes back after a moment', () => {
  const host = room(['a', 'b'], MODE_HILL);
  host.command({ c: 'start' });
  advance(host, C.COUNTDOWN + 1);
  const slot = host.members[0].slot;
  const b = host.sim.boats[slot]!;
  b.x = 40;
  const live = (secs: number): void => { for (let i = 0; i < secs * 60; i++) { for (const m of host.humans()) host.input(m.id, { x: 0, y: 0, d: 0, u: 0, h: 0 }); host.update(1 / 60); } };
  live(0.2);
  assert.equal(host.sim.boats[slot]!.alive, false);
  live(C.RESPAWN_AFTER + 0.8);
  assert.equal(host.sim.boats[slot]!.alive, true);
  assert.equal(host.ph, PH_PLAYING);
});

test('a king of the raft round is won by whoever holds the raft long enough', () => {
  const host = room(['a', 'b'], MODE_HILL);
  host.command({ c: 'start' });
  advance(host, C.COUNTDOWN + 0.5);
  host.sim.hillScore[host.members[1].slot] = host.sim.hillGoal - 0.01;
  const [hx, hy] = host.sim.hillPos()!;
  const b = host.sim.boats[host.members[1].slot]!;
  b.x = hx; b.y = hy;
  host.sim.boats[host.members[0].slot]!.x = -12; host.sim.boats[host.members[0].slot]!.y = 9;
  assert.ok(until(host, () => host.ph === PH_ROUND_END, 2));
  assert.equal(host.rw, host.members[1].slot);
  assert.equal(host.members[1].wins, 1);
});

test('only the host page can change any lobby setting', () => {
  const host = room(['a', 'b'], MODE_LAST);
  host.command({ c: 'set', arena: 3, mode: 2, mod: 2 }, 'b');
  assert.deepEqual([host.settings.arena, host.settings.mode, host.settings.mod], [0, MODE_LAST, 0]);
  host.command({ c: 'set', arena: 3, mode: 2, mod: 2 }, 'a');
  assert.deepEqual([host.settings.arena, host.settings.mode, host.settings.mod], [3, 2, 2]);
  const before = { ...host.settings };
  host.command({ c: 'set', target: 7, bots: 2, fill: 8 }, 'b');
  assert.deepEqual(host.settings, { ...before, arena: 3, mode: 2, mod: 2 });
  host.command({ c: 'set', target: 7, bots: 2, fill: 8 }, 'a');
  assert.deepEqual([host.settings.target, host.settings.bots, host.settings.fill], [7, 2, 8]);
});

test('only the host page can start, replay or leave to the lobby', () => {
  const host = room(['a', 'b'], MODE_LAST);
  host.command({ c: 'start' }, 'b');
  assert.equal(host.ph, PH_LOBBY);
  host.handle('b', { m: 'cmd', c: 'start' });
  assert.equal(host.ph, PH_LOBBY);
  host.command({ c: 'start' }, 'a');
  assert.notEqual(host.ph, PH_LOBBY);
  host.ph = PH_MATCH_END;
  host.command({ c: 'again' }, 'b');
  assert.equal(host.ph, PH_MATCH_END);
  host.command({ c: 'lobby' }, 'b');
  assert.equal(host.ph, PH_MATCH_END);
  host.command({ c: 'lobby' }, 'a');
  assert.equal(host.ph, PH_LOBBY);
});

test('a guest asking over the wire cannot change the arena either', () => {
  const host = room(['a', 'b'], MODE_LAST);
  host.handle('b', { m: 'cmd', c: 'set', arena: 2, mode: 1, mod: 1 });
  assert.deepEqual([host.settings.arena, host.settings.mode, host.settings.mod], [0, MODE_LAST, 0]);
  host.handle('a', { m: 'cmd', c: 'set', arena: 2 });
  assert.equal(host.settings.arena, 2);
});

test('the lobby shows the arena that was picked, and a random pick shows the pond', () => {
  const host = room(['a', 'b'], MODE_LAST);
  host.command({ c: 'set', arena: 4 });
  assert.equal(host.state().ar, 4);
  assert.equal(host.sim.arena.id, 4);
  assert.equal(host.ph, PH_LOBBY);
  host.command({ c: 'set', arena: ARENA_RANDOM });
  assert.equal(host.state().ar, 0);
});

test('a random arena and twist are chosen fresh each round and told to everyone', () => {
  const host = room(['a', 'b'], MODE_LAST, 11);
  host.command({ c: 'set', arena: ARENA_RANDOM, mod: MOD_RANDOM });
  const seen = new Set<string>();
  for (let i = 0; i < 12; i++) {
    host.command({ c: 'start' });
    seen.add(`${host.state().ar}/${host.state().md}`);
    host.toLobby();
  }
  assert.ok(seen.size >= 5, `only ${seen.size} different rounds`);
  assert.ok([...seen].every((k) => Number(k.split('/')[0]) <= 4 && Number(k.split('/')[1]) <= 5));
});

test('a fixed arena stays the same every round', () => {
  const host = room(['a', 'b'], MODE_LAST);
  host.command({ c: 'set', arena: 2 });
  for (let i = 0; i < 4; i++) { host.command({ c: 'start' }); assert.equal(host.state().ar, 2); host.toLobby(); }
});

test('a new host keeps the arena and the twist of the round in progress', () => {
  const old = room(['a', 'b'], MODE_LAST);
  old.command({ c: 'set', arena: 3, mod: 2 });
  old.command({ c: 'start' });
  advance(old, C.COUNTDOWN + 1);
  const fresh = new Host('b', { send: () => true, events: () => undefined, seed: 2 }, 2);
  fresh.restore(old.state(), old.snap(), new Set(['a', 'b']));
  assert.equal(fresh.sim.arena.id, 3);
  assert.equal(fresh.sim.mod, 2);
});
