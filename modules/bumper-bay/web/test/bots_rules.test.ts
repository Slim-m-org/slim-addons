import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_ARENAS, arenaById } from '../src/arena.ts';
import { newMind, thinkBot } from '../src/bots.ts';
import * as C from '../src/consts.ts';
import { verdict } from '../src/modes.ts';
import { MODE_HILL, MODE_LAST } from '../src/rules.ts';
import { EV_BUMP, EV_HOP, EV_SINK, newBoat, Sim } from '../src/sim.ts';
import type { Input } from '../src/sim.ts';
import type { Member } from '../src/wire.ts';

const member = (slot: number): Member => ({ id: `bot:${slot}`, slot, name: `B${slot}`, bot: true, wins: 0, ko: 0, falls: 0, late: false, team: -1, key: '' });

function play(arenaId: number, mode: number, seed: number, slots = [0, 1, 2, 3]): { done: boolean; t: number; hops: number; selfFalls: number } {
  const sim = new Sim(seed);
  sim.arena = arenaById(arenaId);
  sim.mode = mode;
  sim.place(slots);
  const members = slots.map(member);
  const minds = slots.map((s) => newMind(seed * 17 + s, 0.7));
  let hops = 0;
  let selfFalls = 0;
  const idle: Input = { mx: 0, my: 0, dash: false, use: false, hop: false };
  while (sim.t < 200) {
    const inputs: Array<Input | null> = new Array(8).fill(null);
    slots.forEach((s, i) => { const b = sim.boats[s]; inputs[s] = b?.alive ? thinkBot(sim, b, minds[i], C.STEP) : idle; });
    sim.step(C.STEP, inputs);
    for (const e of sim.events) {
      if (e[0] === EV_HOP) hops++;
      if (e[0] === EV_SINK && e[4] < 0) selfFalls++;
    }
    sim.events = [];
    if (mode === MODE_HILL) for (const s of slots) if (sim.boats[s] && !sim.boats[s]!.alive && sim.boats[s]!.sink > C.RESPAWN_AFTER) sim.respawn(s);
    if (verdict(mode, sim, members).over) return { done: true, t: sim.t, hops, selfFalls };
  }
  return { done: false, t: sim.t, hops, selfFalls };
}

test('a bots only round ends in every arena before the water is gone', () => {
  for (const a of ALL_ARENAS) {
    for (const seed of [1, 2, 3]) {
      const r = play(a.id, MODE_LAST, seed);
      assert.ok(r.done, `${a.name} seed ${seed} never ended`);
    }
  }
});

test('bots playing king of the raft finish a round by holding it', () => {
  let finished = 0;
  for (const a of ALL_ARENAS) {
    for (const seed of [1, 2]) if (play(a.id, MODE_HILL, seed).done) finished++;
  }
  assert.ok(finished >= 8, `${finished} of 10`);
});

test('bots hop to dodge and also hop now and then', () => {
  let hops = 0;
  for (let seed = 1; seed <= 8; seed++) hops += play(0, MODE_LAST, seed, [0, 1, 2, 3, 4]).hops;
  assert.ok(hops >= 8, `only ${hops} hops across eight rounds`);
});

test('bots do not drive themselves off the edge in the narrow arenas', () => {
  for (const id of [1, 2, 3, 4, 6, 7]) {
    let falls = 0;
    for (let seed = 1; seed <= 4; seed++) falls += play(id, MODE_LAST, seed).selfFalls;
    assert.ok(falls <= 4, `${arenaById(id).name}: ${falls} falls with no one to blame`);
  }
});

test('a bot hops when a boat rams it at speed', () => {
  const sim = new Sim(1);
  sim.place([0, 1]);
  sim.boats[0] = newBoat(0, 0, 0, 0);
  sim.boats[1] = newBoat(1, 4, 0, Math.PI);
  sim.boats[1]!.vx = -26;
  const mind = newMind(5, 1);
  let hopped = false;
  for (let i = 0; i < 30 && !hopped; i++) hopped = thinkBot(sim, sim.boats[0]!, mind, 0.4).hop;
  assert.ok(hopped);
});

test('a bot never hops at a boat that is not coming for it', () => {
  const sim = new Sim(1);
  sim.place([0, 1]);
  sim.boats[0] = newBoat(0, 0, 0, 0);
  sim.boats[1] = newBoat(1, 4, 0, Math.PI);
  sim.boats[1]!.vx = 26;
  const mind = newMind(5, 1);
  let hops = 0;
  for (let i = 0; i < 40; i++) if (thinkBot(sim, sim.boats[0]!, mind, 0.4).hop) hops++;
  assert.equal(hops, 0);
});

test('a bot on a team does not chase its own teammate', () => {
  const sim = new Sim(1);
  sim.place([0, 1, 2]);
  sim.team = [0, 0, 1, -1, -1, -1, -1, -1];
  sim.boats[0] = newBoat(0, 0, 0, 0);
  sim.boats[1] = newBoat(1, 3, 0, 0);
  sim.boats[2] = newBoat(2, -9, 0, 0);
  const mind = newMind(5, 1);
  const inp = thinkBot(sim, sim.boats[0]!, mind, 0.4);
  assert.ok(inp.mx < 0, 'heads for the boat on the other team');
});

test('a bot with a shockwave throws it when two boats crowd it', () => {
  const sim = new Sim(1);
  sim.place([0, 1, 2]);
  sim.boats[0] = newBoat(0, 0, 0, 0);
  sim.boats[0]!.item = C.PICK_BLAST;
  sim.boats[1] = newBoat(1, 3, 0, 0);
  sim.boats[2] = newBoat(2, -3, 1, 0);
  const mind = newMind(5, 1);
  let used = false;
  for (let i = 0; i < 20 && !used; i++) used = thinkBot(sim, sim.boats[0]!, mind, 0.4).use;
  assert.ok(used);
});

test('a bot heads for the raft when nobody is on it', () => {
  const sim = new Sim(1);
  sim.mode = MODE_HILL;
  sim.place([0, 1]);
  const [hx, hy] = sim.hillPos()!;
  sim.boats[0] = newBoat(0, hx - 6, hy, 0);
  sim.boats[1] = newBoat(1, hx - 6, hy + 9, 0);
  const inp = thinkBot(sim, sim.boats[0]!, newMind(3, 1), 0.4);
  assert.ok(inp.mx > 0.7);
});

test('a bot beside the whirlpool drain turns away from it', () => {
  const sim = new Sim(1);
  sim.arena = arenaById(1);
  sim.place([0, 1]);
  sim.boats[0] = newBoat(0, 4.6, 0, 0);
  sim.boats[1] = newBoat(1, -8, 6, 0);
  const inp = thinkBot(sim, sim.boats[0]!, newMind(3, 1), 0.4);
  assert.ok(inp.mx > 0.5, `steers ${inp.mx.toFixed(2)}, away from the hole`);
});

function newcomerRound(seed: number, calm: number): { firstBump: number; newcomerOut: number } {
  const sim = new Sim(seed);
  sim.place([0, 1, 2, 3]);
  sim.calm = calm;
  const minds = [1, 2, 3].map((s) => newMind(seed * 11 + s, 0.8));
  const idle: Input = { mx: 0, my: 0, dash: false, use: false, hop: false };
  let firstBump = 99;
  let newcomerOut = 99;
  while (sim.t < 14) {
    const inputs: Array<Input | null> = new Array(8).fill(null);
    inputs[0] = idle;
    [1, 2, 3].forEach((s, i) => { const b = sim.boats[s]; inputs[s] = b?.alive ? thinkBot(sim, b, minds[i], C.STEP) : idle; });
    sim.step(C.STEP, inputs);
    for (const e of sim.events) {
      if (e[0] === EV_BUMP && (e[4] === 0 || e[5] === 0)) firstBump = Math.min(firstBump, sim.t);
      if (e[0] === EV_SINK && e[1] === 0) newcomerOut = Math.min(newcomerOut, sim.t);
    }
    sim.events = [];
  }
  return { firstBump, newcomerOut };
}

test('bots leave a still newcomer alone for the opening calm, and not after it', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const calm = newcomerRound(seed, 5);
    assert.ok(calm.firstBump >= 5, `seed ${seed}: bumped at ${calm.firstBump}`);
    assert.ok(calm.newcomerOut > 5, `seed ${seed}: out at ${calm.newcomerOut}`);
  }
  const rough = [1, 2, 3, 4, 5, 6].filter((seed) => newcomerRound(seed, 0).firstBump < 5);
  assert.ok(rough.length >= 3, 'without the calm the bots do get to a still boat early');
});
