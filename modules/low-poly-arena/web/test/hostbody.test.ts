import test from 'node:test';
import assert from 'node:assert/strict';
import { WIRE_SLACK } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { overlapping } from '../src/physics.ts';
import { world } from './room.ts';

// A wall on the Arena's upper deck: z from -7.85 to -7.55, from the deck at 3.2 up to 4.25.
const FLUSH_Z = -7.19;

test('a body flush against a wall is not in it, but one well inside is', () => {
  assert.equal(overlapping(world, -4.5, 3.25, FLUSH_Z, 1.7, WIRE_SLACK), false);
  assert.equal(overlapping(world, -4.5, 3.25, -7.3, 1.7, WIRE_SLACK), true);
});

test('the host keeps believing a player who slides along a wall and rounds to the centimetre', () => {
  const h = new Host(world, { rnd: () => 0.5, bots: 0 });
  h.addHuman('a', 'Ada');
  const e = h.byPeer('a')!;
  h.handleState('a', { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: e.rc, sh: [] });
  Object.assign(e.body, { x: -4.7, y: 3.2, z: FLUSH_Z });
  for (const x of [-4.62, -4.55, -4.51, -4.45]) {
    h.step(0.05);
    h.handleState('a', { n: 2, p: [Math.round(x * 100), 320, Math.round(FLUSH_Z * 100), 0, 0], f: 4, w: 0, rc: e.rc, sh: [] });
  }
  assert.equal(h.stats.stateRejected, 0);
  assert.equal(e.body.x, -4.45);
});
