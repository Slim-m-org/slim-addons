import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/consts.ts';
import { newMind, thinkBot } from '../src/bots.ts';
import { EV_SINK, Sim } from '../src/sim.ts';
import type { Input } from '../src/sim.ts';

function botRound(seed: number, slots: number[], skill = 0.6): { sim: Sim; sinks: number[][]; t: number } {
  const sim = new Sim(seed);
  sim.place(slots);
  const minds = slots.map((s) => newMind(seed * 31 + s, skill));
  const sinks: number[][] = [];
  let t = 0;
  while (sim.alive().length > 1 && t < 140) {
    const inputs: Array<Input | null> = new Array(8).fill(null);
    slots.forEach((s, i) => {
      const b = sim.boats[s];
      if (b?.alive) inputs[s] = thinkBot(sim, b, minds[i], C.STEP);
    });
    sim.step(C.STEP, inputs);
    for (const e of sim.events) if (e[0] === EV_SINK) sinks.push(e);
    sim.events = [];
    t += C.STEP;
  }
  return { sim, sinks, t };
}

test('a bot round ends with a single boat afloat', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const r = botRound(seed, [0, 1, 2, 3]);
    assert.ok(r.sim.alive().length <= 1, `seed ${seed} never finished`);
    assert.ok(r.t < 120, `seed ${seed} took ${r.t}`);
  }
});

test('bots mostly knock each other off, not drive themselves in', () => {
  let credited = 0;
  let total = 0;
  for (let seed = 1; seed <= 20; seed++) {
    for (const e of botRound(seed, [0, 1, 2, 3, 4]).sinks) {
      total++;
      if (e[4] >= 0) credited++;
    }
  }
  assert.ok(total > 50);
  assert.ok(credited / total > 0.55, `only ${credited} of ${total} were pushes`);
});

test('a skilled bot beats an unskilled one most of the time', () => {
  let wins = 0;
  const games = 40;
  for (let seed = 1; seed <= games; seed++) {
    const sim = new Sim(seed);
    sim.place([0, 1]);
    const minds = [newMind(seed, 0.95), newMind(seed + 100, 0.05)];
    let t = 0;
    while (sim.alive().length > 1 && t < 120) {
      const inputs: Array<Input | null> = [null, null, null, null, null, null, null, null];
      for (const s of [0, 1]) if (sim.boats[s]?.alive) inputs[s] = thinkBot(sim, sim.boats[s]!, minds[s], C.STEP);
      sim.step(C.STEP, inputs);
      sim.events = [];
      t += C.STEP;
    }
    if (sim.boats[0]?.alive && !sim.boats[1]?.alive) wins++;
  }
  assert.ok(wins / games > 0.55, `skilled won ${wins} of ${games}`);
});

test('a bot with a pad item eventually uses it near a foe', () => {
  const sim = new Sim(4);
  sim.place([0, 1]);
  const b = sim.boats[0]!;
  const o = sim.boats[1]!;
  b.x = 0; b.y = 0; b.item = C.PICK_PAD;
  o.x = 3; o.y = 0;
  const mind = newMind(3, 0.8);
  let used = false;
  for (let i = 0; i < 600 && !used; i++) {
    mind.clock = 0;
    used = thinkBot(sim, b, mind, 0.01).use;
  }
  assert.ok(used);
});
