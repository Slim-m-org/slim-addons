import * as C from '../src/consts.ts';
import { newMind, thinkBot } from '../src/bots.ts';
import { arenaById } from '../src/arena.ts';
import { MODE_HILL } from '../src/rules.ts';
import { EV_BUMP, EV_SINK, Sim } from '../src/sim.ts';
import type { Input } from '../src/sim.ts';

export interface MapStats {
  rounds: number;
  length: number;
  firstFall: number;
  earlyFall: number;
  pushed: number;
  drove: number;
  noHit: number;
  timeout: number;
  idle: number;
  // Share of boat time spent within a bot's retreat margin of the edge: a map where this is high has no room to line up a run.
  edge: number;
  seatFirst: number[];
  seatWin: number[];
  seatSpread: number;
  // Falls before the first bump, per fall: how often a boat goes over with nobody having touched anyone.
  fallBeforeBump: number;
}

// Plays bot rounds of last boat on one arena, the way the host does after the opening round (no calm).
export function measure(arenaId: number, n: number, rounds: number, skill = 0.6, seed0 = 1): MapStats {
  const arena = arenaById(arenaId);
  const slots = Array.from({ length: n }, (_, i) => i);
  let edgeT = 0;
  const slow = new Array(8).fill(0);
  let stuckT = 0;
  let length = 0, first = 0, early = 0, pushed = 0, drove = 0, noHit = 0, timeout = 0, idleT = 0, boatT = 0, fbb = 0;
  const seatFirst = new Array(n).fill(0);
  const seatWin = new Array(n).fill(0);
  for (let r = 0; r < rounds; r++) {
    const seed = seed0 + r;
    const sim = new Sim(seed);
    sim.arena = arena;
    sim.grace = C.START_GRACE;
    sim.place(slots);
    const minds = slots.map((s) => newMind(seed * 31 + s, skill));
    let t = 0, bumps = 0, got = false, credited = 0;
    const falls: number[] = [];
    while (sim.alive().length > 1 && t < C.ROUND_LIMIT) {
      const inputs: Array<Input | null> = new Array(8).fill(null);
      for (const s of slots) { const b = sim.boats[s]; if (b?.alive) inputs[s] = thinkBot(sim, b, minds[s], C.STEP); }
      sim.step(C.STEP, inputs);
      if (t > C.START_GRACE) for (const s of slots) { const b = sim.boats[s]; if (b?.alive) { boatT++; if (Math.hypot(b.vx, b.vy) < 1) { idleT++; slow[s]++; if (slow[s] === 180) stuckT += 180; else if (slow[s] > 180) stuckT++; } else slow[s] = 0; if (sim.inside(b.x, b.y) < 3.8) edgeT++; } }
      for (const e of sim.events) {
        if (e[0] === EV_BUMP) bumps++;
        if (e[0] === EV_SINK) {
          if (!got) { first += t; got = true; if (t < 8) early++; seatFirst[e[1]]++; }
          falls.push(t);
          if (e[4] >= 0) { pushed++; credited++; } else { drove++; if (bumps === 0) fbb++; }
        }
      }
      sim.events = [];
      t += C.STEP;
    }
    length += t;
    if (t >= C.ROUND_LIMIT) timeout++;
    if (credited === 0) noHit++;
    const w = sim.alive()[0];
    if (w) seatWin[w.slot]++;
  }
  const mean = rounds / n;
  const seatSpread = Math.max(...seatWin.map((v) => Math.abs(v - mean))) / mean;
  const falls = pushed + drove;
  return {
    rounds, length: length / rounds, firstFall: first / rounds, earlyFall: early / rounds, pushed: pushed / Math.max(1, falls), drove: drove / Math.max(1, falls),
    noHit: noHit / rounds, timeout: timeout / rounds, idle: stuckT / Math.max(1, boatT), edge: edgeT / Math.max(1, boatT), seatFirst, seatWin, seatSpread, fallBeforeBump: fbb / Math.max(1, drove),
  };
}

// King of the raft with bots: seconds to a goal, how often the round times out, and how many boats fall per minute.
export function measureRaft(arenaId: number, n: number, rounds: number, skill = 0.6): { time: number; timeout: number; fallsPerMin: number; seatSpread: number } {
  const arena = arenaById(arenaId);
  const slots = Array.from({ length: n }, (_, i) => i);
  let time = 0, timeout = 0, falls = 0;
  const wins = new Array(n).fill(0);
  for (let r = 0; r < rounds; r++) {
    const sim = new Sim(500 + r);
    sim.arena = arena;
    sim.mode = MODE_HILL;
    sim.place(slots);
    const minds = slots.map((s) => newMind(r * 17 + s, skill));
    const respawn = new Array(n).fill(-1);
    let t = 0, done = false;
    while (t < C.HILL_LIMIT && !done) {
      const inputs: Array<Input | null> = new Array(8).fill(null);
      for (const s of slots) { const b = sim.boats[s]; if (b?.alive) inputs[s] = thinkBot(sim, b, minds[s], C.STEP); }
      sim.step(C.STEP, inputs);
      for (const e of sim.events) if (e[0] === EV_SINK) { falls++; respawn[e[1]] = t + C.RESPAWN_AFTER; }
      sim.events = [];
      for (const s of slots) if (respawn[s] >= 0 && t >= respawn[s]) { sim.respawn(s); respawn[s] = -1; }
      for (const s of slots) if (sim.hillScore[s] >= sim.hillGoal) { done = true; wins[s]++; }
      t += C.STEP;
    }
    time += t;
    if (!done) timeout++;
  }
  const mean = rounds / n;
  return { time: time / rounds, timeout: timeout / rounds, fallsPerMin: (falls / time) * 60, seatSpread: Math.max(...wins.map((v) => Math.abs(v - mean))) / mean };
}
