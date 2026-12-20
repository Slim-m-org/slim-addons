import test from 'node:test';
import assert from 'node:assert/strict';
import { arenaById } from '../src/arena.ts';
import { newMind, thinkBot } from '../src/bots.ts';
import * as C from '../src/consts.ts';
import { Sim } from '../src/sim.ts';
import type { Boat } from '../src/sim.ts';

const GIVES: Record<string, (b: Boat) => void> = {
  heavy: (b) => { b.heavy = C.HEAVY_TIME; },
  turbo: (b) => { b.turbo = C.TURBO_TIME; },
  bubble: (b) => { b.bubble = C.BUBBLE_TIME; },
  pogo: (b) => { b.pogo = C.POGO_TIME; },
  buoy: (b) => { b.buoy = C.BUOY_TIME; },
  pad: (b) => { b.item = C.PICK_PAD; },
  blast: (b) => { b.item = C.PICK_BLAST; },
  anchor: (b) => { b.item = C.PICK_ANCHOR; },
};
const IDLE = { mx: 0, my: 0, dash: false, use: false, hop: false };

// One seeded fight between bots with no new pickups; the boat in slot 0 starts with the item.
function fight(arena: number, slots: number[], seed: number, give?: (b: Boat) => void): boolean {
  const sim = new Sim(seed);
  sim.arena = arenaById(arena);
  sim.place(slots);
  if (give) give(sim.boats[slots[0]]!);
  const minds = slots.map((s) => newMind(seed * 31 + s, 0.7));
  while (sim.t < 150) {
    sim.pickTimer = 1e9;
    const inputs = new Array(C.MAX_PLAYERS).fill(null);
    slots.forEach((s, i) => { const b = sim.boats[s]; inputs[s] = b?.alive ? thinkBot(sim, b, minds[i], C.STEP) : IDLE; });
    sim.step(C.STEP, inputs);
    sim.events = [];
    const live = slots.filter((s) => sim.boats[s]?.alive);
    if (live.length <= 1) return live[0] === slots[0];
  }
  return false;
}

const rate = (arena: number, slots: number[], give: (b: Boat) => void, n: number): number => {
  let wins = 0;
  for (let seed = 1; seed <= n; seed++) if (fight(arena, slots, seed, give)) wins++;
  return (100 * wins) / n;
};

test('every pickup wins a duel between 55 and 68 percent of the time', () => {
  for (const [name, give] of Object.entries(GIVES)) {
    const r = rate(0, [0, 4], give, 300);
    assert.ok(r >= 55 && r <= 68, `${name} wins ${r.toFixed(0)}% of duels`);
  }
});

test('no pickup is worse than empty hands in a four boat pond, and each one helps', () => {
  const base = rate(0, [0, 2, 4, 6], () => undefined, 200);
  for (const [name, give] of Object.entries(GIVES)) {
    const r = rate(0, [0, 2, 4, 6], give, 200);
    assert.ok(r >= base + 1, `${name} wins ${r.toFixed(0)}% against ${base.toFixed(0)}% with nothing`);
  }
});
