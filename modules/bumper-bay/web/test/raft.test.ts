import test from 'node:test';
import assert from 'node:assert/strict';
import { edgeArrow, raftColor, raftHolder } from '../src/draw_hill.ts';
import { newBoat } from '../src/sim.ts';

test('a raft in view gets no arrow, and one out of view gets an arrow on the edge pointing at it', () => {
  assert.equal(edgeArrow(200, 150, 400, 300), null);
  const right = edgeArrow(900, 150, 400, 300)!;
  assert.ok(right.x > 300 && right.x < 400 && Math.abs(right.y - 150) < 1 && Math.abs(right.ang) < 0.01);
  const corner = edgeArrow(-500, -400, 400, 300)!;
  assert.ok(corner.x >= 0 && corner.y >= 0 && corner.x < 200 && corner.y < 150, 'the arrow stays on screen');
  assert.ok(Math.cos(corner.ang) < 0 && Math.sin(corner.ang) < 0);
});

test('the raft shows who holds it, and red while it is fought over', () => {
  const frame = (boats: ReturnType<typeof newBoat>[]) => ({ boats, hill: [0, 0] as [number, number] });
  assert.equal(raftHolder(frame([newBoat(3, 0.5, 0, 0)])), 3);
  assert.equal(raftHolder(frame([newBoat(3, 0.5, 0, 0), newBoat(4, -0.5, 0, 0)])), -2);
  assert.equal(raftHolder(frame([newBoat(3, 20, 0, 0)])), -1);
  assert.notEqual(raftColor(-2), raftColor(-1));
});
