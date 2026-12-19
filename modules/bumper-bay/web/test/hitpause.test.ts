import test from 'node:test';
import assert from 'node:assert/strict';
import { Host } from '../src/host.ts';
import { newBoat } from '../src/sim.ts';

function playing(): Host {
  const host = new Host('me', { send: () => true, events: () => undefined, seed: 4 });
  host.settings.arena = 0;
  host.settings.mod = 0;
  host.settings.bots = 0;
  host.addHuman('me', 'Me');
  host.addHuman('you', 'You');
  host.command({ c: 'start' });
  for (let i = 0; i < 4 * 60; i++) host.update(1 / 60);
  return host;
}

test('a hard bump freezes the match for a few frames, a soft one does not', () => {
  const hard = playing();
  hard.sim.boats[0] = newBoat(0, -3, 0, 0);
  hard.sim.boats[1] = newBoat(1, 0.5, 0, Math.PI);
  hard.sim.boats[0]!.vx = 20;
  const t0 = hard.sim.t;
  for (let i = 0; i < 8; i++) hard.update(1 / 60);
  const frozen = hard.sim.t - t0;
  assert.ok(frozen < 8 / 60 - 0.04, `only ${frozen} seconds passed in 8 frames`);

  const soft = playing();
  soft.sim.boats[0] = newBoat(0, -3, 0, 0);
  soft.sim.boats[1] = newBoat(1, 0.5, 0, Math.PI);
  soft.sim.boats[0]!.vx = 3.5;
  const s0 = soft.sim.t;
  for (let i = 0; i < 8; i++) soft.update(1 / 60);
  assert.ok(soft.sim.t - s0 > 7.5 / 60);
});

test('the freeze is short enough to feel like weight, not lag', () => {
  const host = playing();
  host.sim.boats[0] = newBoat(0, -3, 0, 0);
  host.sim.boats[1] = newBoat(1, 0.5, 0, Math.PI);
  host.sim.boats[0]!.vx = 40;
  const t0 = host.sim.t;
  for (let i = 0; i < 30; i++) host.update(1 / 60);
  assert.ok(host.sim.t - t0 > 0.5 - 0.11);
});
