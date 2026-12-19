import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/consts.ts';
import { EV_BUMP, newBoat, Sim } from '../src/sim.ts';
import type { Input } from '../src/sim.ts';

const none: Array<Input | null> = new Array(8).fill(null);

// A boat sails straight into another at rest; returns how fast the other one leaves.
function hit(speed: number, offsetY = 0): { victim: number; sim: Sim } {
  const s = new Sim(1);
  s.place([0, 1]);
  s.boats[0] = newBoat(0, -4, 0, 0);
  s.boats[1] = newBoat(1, 0, offsetY, Math.PI);
  s.boats[0]!.vx = speed;
  for (let i = 0; i < 20; i++) s.step(C.STEP, none);
  return { victim: Math.hypot(s.boats[1]!.vx, s.boats[1]!.vy), sim: s };
}

test('a faster ram sends the other boat further than a slow one, more than speed alone explains', () => {
  const slow = hit(6).victim;
  const fast = hit(14).victim;
  assert.ok(fast > slow * 2.4, `${fast} against ${slow}`);
});

test('a glancing blow moves the other boat less than a head-on one at the same speed', () => {
  const head = hit(12, 0).victim;
  const glance = hit(12, 2.6).victim;
  assert.ok(glance < head * 0.75, `${glance} against ${head}`);
});

test('a dash weighs in with extra kick', () => {
  const plain = hit(12).victim;
  const s = new Sim(1);
  s.place([0, 1]);
  s.boats[0] = newBoat(0, -4, 0, 0);
  s.boats[1] = newBoat(1, 0, 0, Math.PI);
  s.boats[0]!.vx = 12;
  s.boats[0]!.dashT = 0.3;
  for (let i = 0; i < 20; i++) s.step(C.STEP, none);
  assert.ok(Math.hypot(s.boats[1]!.vx, s.boats[1]!.vy) > plain * 1.1);
});

test('the bump event names the attacker and the direction of the hit', () => {
  const { sim } = hit(12);
  const e = sim.events.find((q) => q[0] === EV_BUMP)!;
  assert.equal(e[6], 0);
  assert.ok(e[7] > 90 && Math.abs(e[8]) < 10);
});

test('a bubble takes much of a hit off and hands a little more back', () => {
  const plain = hit(12);
  const s = new Sim(1);
  s.place([0, 1]);
  s.boats[0] = newBoat(0, -4, 0, 0);
  s.boats[1] = newBoat(1, 0, 0, Math.PI);
  s.boats[1]!.bubble = 5;
  s.boats[0]!.vx = 12;
  for (let i = 0; i < 20; i++) s.step(C.STEP, none);
  assert.ok(s.boats[1]!.vx < plain.victim * 0.7, 'the bubble boat moves much less');
  assert.ok(s.boats[0]!.vx < plain.sim.boats[0]!.vx - 0.4, 'the rammer is thrown back harder off a bubble');
});
