import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/consts.ts';
import { EV_SINK, newBoat, Sim } from '../src/sim.ts';

const idle = { mx: 0, my: 0, dash: false, use: false, hop: false };

// The rammer dashes at a boat near the edge and keeps the stick forward for hold steps.
function edgeRam(attackerX: number, victimX: number, hold: number): { sunk: number[]; speedAfter: number } {
  const s = new Sim(3);
  s.place([0, 1]);
  s.boats[0] = newBoat(0, attackerX, 0, 0);
  s.boats[1] = newBoat(1, victimX, 0, Math.PI);
  const sunk: number[] = [];
  let speedAfter = -1;
  for (let i = 0; i < 150; i++) {
    s.step(C.STEP, [{ ...idle, mx: i < hold ? 1 : 0, dash: i === 0 }, idle, null, null, null, null, null, null]);
    for (const e of s.events) {
      if (e[0] === EV_SINK) sunk.push(e[1]);
      if (e[0] === 1 && speedAfter < 0) speedAfter = s.boats[0]!.vx;
    }
    s.events = [];
  }
  return { sunk, speedAfter };
}

test('a hit that sends the other boat over the edge does not carry the rammer over with it', () => {
  for (const victim of [11, 12, 13, 14]) {
    for (const from of [3, 6, 9]) {
      const r = edgeRam(from, victim, 30);
      assert.ok(r.sunk.includes(1), `the victim at ${victim} goes in`);
      assert.ok(!r.sunk.includes(0), `the rammer from ${from} hit a boat at ${victim} and stayed afloat`);
    }
  }
});

test('the rammer stops on contact instead of following its victim', () => {
  const r = edgeRam(3, 8, 1);
  assert.ok(r.speedAfter < 3, `speed ${r.speedAfter}`);
});

test('driving on into the void after the hit is still your own doing', () => {
  assert.ok(edgeRam(6, 12, 150).sunk.includes(0));
});
