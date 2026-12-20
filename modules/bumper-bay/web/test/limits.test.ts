import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_ARENAS, arenaById } from '../src/arena.ts';
import { newMind, thinkBot } from '../src/bots.ts';
import * as C from '../src/consts.ts';
import { assignTeams, TEAM_BASE, verdict } from '../src/modes.ts';
import { MODE_HILL, MODE_LAST, MODE_TEAMS, MODIFIERS, graceFor } from '../src/rules.ts';
import { Sim } from '../src/sim.ts';
import { RR_LIMIT } from '../src/wire.ts';
import type { Member } from '../src/wire.ts';

const IDLE = { mx: 0, my: 0, dash: false, use: false, hop: false };

function members(slots: number[]): Member[] {
  return slots.map((s) => ({ id: `b${s}`, slot: s, name: `B${s}`, bot: true, wins: 0, ko: 0, falls: 0, late: false, team: -1, key: '' }));
}

// Plays bots (or nobody, when `still`) until the round is decided; returns when and by whom.
function play(arena: number, mode: number, mod: number, slots: number[], seed: number, still = false): { t: number; winner: number; over: boolean } {
  const sim = new Sim(seed);
  sim.arena = arenaById(arena);
  sim.mode = mode;
  sim.mod = mod;
  const ms = members(slots);
  if (mode === MODE_TEAMS) assignTeams(ms);
  sim.team.fill(-1);
  for (const m of ms) sim.team[m.slot] = m.team;
  sim.place(slots);
  sim.grace = graceFor(mod);
  const minds = slots.map((s) => newMind(seed * 31 + s, 0.35 + ((seed + s) % 7) / 10));
  const end = C.ROUND_LIMIT + 10;
  while (sim.t < end) {
    const inputs = new Array(C.MAX_PLAYERS).fill(null);
    slots.forEach((s, i) => {
      const b = sim.boats[s];
      inputs[s] = b?.alive && !still ? thinkBot(sim, b, minds[i], C.STEP) : IDLE;
      if (mode === MODE_HILL && b && !b.alive && b.sink > C.RESPAWN_AFTER) sim.respawn(s);
    });
    sim.step(C.STEP, inputs);
    sim.events = [];
    const v = verdict(mode, sim, ms);
    if (v.over) return { t: sim.t, winner: v.winner, over: true };
  }
  return { t: sim.t, winner: -1, over: false };
}

test('every arena, mode and twist ends a round by the limit, with a winner', () => {
  const limit = (mode: number): number => (mode === MODE_HILL ? C.HILL_LIMIT : C.ROUND_LIMIT);
  let draws = 0;
  let rounds = 0;
  for (const arena of ALL_ARENAS) {
    for (const mode of [MODE_LAST, MODE_TEAMS, MODE_HILL]) {
      for (const mod of MODIFIERS.map((m) => m.id)) {
        for (const slots of [[0, 4], [0, 2, 4, 6]]) {
          const r = play(arena.id, mode, mod, slots, arena.id * 13 + mod + 1);
          rounds++;
          assert.ok(r.over && r.t <= limit(mode) + 0.5, `${arena.name} mode ${mode} twist ${mod} with ${slots.length}: ended ${r.over ? 'at' : 'never, ran to'} ${r.t.toFixed(1)}s`);
          if (r.winner < 0) draws++;
        }
      }
    }
  }
  assert.ok(draws <= rounds * 0.1, `${draws} of ${rounds} rounds had no winner`);
});

test('two boats that sit still, one on each island, are still decided before the limit', () => {
  for (const mod of MODIFIERS.map((m) => m.id)) {
    const r = play(4, MODE_LAST, mod, [0, 4], 3, true);
    assert.ok(r.over && r.t < C.ROUND_LIMIT, `twist ${mod}: ${r.t.toFixed(1)}s`);
  }
});

test('the islands of Twin isles shrink to nothing as the water collapses', () => {
  const twin = arenaById(4);
  assert.ok(twin.sdf(-9.2, 0, 60, 0) <= 0 && twin.sdf(9.2, 0, 60, 0) <= 0, 'no island is left once the water has gone');
  assert.ok(twin.sdf(-9.2, 0, 60, C.R0) > 5, 'a full pond still has its islands');
});

test('at the limit the boat that is further from the edge wins, and a team with more boats wins', () => {
  const sim = new Sim(1);
  sim.arena = arenaById(0);
  sim.place([0, 1]);
  sim.t = C.ROUND_LIMIT;
  sim.ring = 12;
  sim.boats[0]!.x = 8; sim.boats[0]!.y = 0;
  sim.boats[1]!.x = 1; sim.boats[1]!.y = 0;
  const last = verdict(MODE_LAST, sim, members([0, 1]));
  assert.deepEqual([last.over, last.winner, last.reason], [true, 1, RR_LIMIT]);
  const ms = members([0, 1, 2]);
  ms[0].team = 0; ms[1].team = 1; ms[2].team = 1;
  sim.place([0, 1, 2]);
  sim.t = C.ROUND_LIMIT;
  sim.ring = 12;
  const teams = verdict(MODE_TEAMS, sim, ms);
  assert.deepEqual([teams.over, teams.winner, teams.reason], [true, TEAM_BASE + 1, RR_LIMIT]);
});

test('king of the raft takes about half a minute to a minute at every table size', () => {
  const len = (n: number): number => {
    const slots = [0, 1, 2, 3, 4, 5, 6, 7].slice(0, n);
    const ts = [1, 2, 3, 4, 5].map((seed) => play(0, MODE_HILL, 0, slots, seed).t).sort((a, b) => a - b);
    return ts[2];
  };
  for (const n of [2, 3, 4, 6, 8]) {
    const t = len(n);
    assert.ok(t >= 20 && t <= 65, `${n} boats: median ${t.toFixed(0)}s`);
  }
});

test('no round is decided in its first moments, even on Slick or with eight boats', () => {
  for (const arena of ALL_ARENAS) {
    for (const mod of MODIFIERS.map((m) => m.id)) {
      for (const slots of [[0, 4], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5, 6, 7]]) {
        for (const seed of [1, 2, 3]) {
          const r = play(arena.id, MODE_LAST, mod, slots, seed);
          assert.ok(r.t >= graceFor(mod) - 0.05, `${arena.name} twist ${mod} with ${slots.length}: decided at ${r.t.toFixed(1)}s`);
        }
      }
    }
  }
});

test('boats are held in by the edge during the grace and sink after it', () => {
  const sim = new Sim(1);
  sim.arena = arenaById(0);
  sim.place([0, 1]);
  sim.grace = graceFor(0);
  const b = sim.boats[0]!;
  b.x = 15.5; b.y = 0;
  sim.step(C.STEP, new Array(C.MAX_PLAYERS).fill(null));
  assert.ok(b.alive, 'still afloat inside the grace');
  sim.t = sim.grace + 0.1;
  b.x = 18; b.y = 0;
  sim.step(C.STEP, new Array(C.MAX_PLAYERS).fill(null));
  assert.ok(!b.alive, 'sunk once the grace is over');
});
