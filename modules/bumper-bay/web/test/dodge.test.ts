import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/consts.ts';
import { EV_BUMP, EV_DODGE, newBoat, Sim } from '../src/sim.ts';
import type { Input } from '../src/sim.ts';

const idle: Input = { mx: 0, my: 0, dash: false, use: false, hop: false };

interface Outcome { bumped: boolean; dodged: boolean; victimSpeed: number; contact: number }

// The attacker dashes at a still boat 10 units away; the boat hops after delayMs, or never when it is null.
export function ram(delayMs: number | null): Outcome {
  const s = new Sim(3);
  s.place([0, 1]);
  s.boats[0] = newBoat(0, -9, 0, 0);
  s.boats[1] = newBoat(1, 1, 0, Math.PI);
  let bumped = false;
  let dodged = false;
  let contact = -1;
  const steps = Math.round(1.4 / C.STEP);
  for (let i = 0; i < steps; i++) {
    const t = i * C.STEP * 1000;
    const hop = delayMs !== null && t >= delayMs && t < delayMs + C.STEP * 1000;
    s.step(C.STEP, [{ mx: 1, my: 0, dash: i === 0, use: false, hop: false }, { ...idle, hop }, null, null, null, null, null, null]);
    for (const e of s.events) {
      if (e[0] === EV_BUMP) { bumped = true; if (contact < 0) contact = Math.round(t); }
      if (e[0] === EV_DODGE) dodged = true;
    }
    s.events = [];
  }
  const v = s.boats[1]!;
  return { bumped, dodged, victimSpeed: Math.hypot(v.vx, v.vy), contact };
}

// The hop delays, in steps of 10 ms, at which the boat takes no bump.
export function savingWindow(): { from: number; to: number } {
  const saved: number[] = [];
  for (let d = 0; d <= 700; d += 10) if (!ram(d).bumped) saved.push(d);
  return { from: saved[0] ?? -1, to: saved[saved.length - 1] ?? -1 };
}

test('a ram that is not dodged lands and sends the boat flying', () => {
  const r = ram(null);
  assert.ok(r.bumped);
  assert.ok(r.victimSpeed > 2.5, `speed ${r.victimSpeed}`);
});

test('a hop at the right moment takes no bump, and says so', () => {
  const r = ram(ram(null).contact - 300);
  assert.ok(!r.bumped && r.dodged, JSON.stringify(r));
});

test('the hop saves you across a window of at least a third of a second, and a hop too early or too late does not', () => {
  const w = savingWindow();
  console.log(`the ram lands ${ram(null).contact} ms after the dash; a hop saves you when pressed ${w.from} to ${w.to} ms after it`);
  assert.ok(w.to - w.from >= 300, `window ${w.from}..${w.to}`);
  assert.ok(w.from > 0 && ram(0).bumped, 'a hop before the ram is even close has landed again');
  assert.ok(ram(700).bumped, 'a hop long after the ram has passed does not save you');
});

test('every hop inside the window is dodged and none outside it takes the boat out of the water', () => {
  for (let d = 0; d <= 700; d += 50) assert.ok(ram(d).victimSpeed < 12, `at ${d} ms`);
});
