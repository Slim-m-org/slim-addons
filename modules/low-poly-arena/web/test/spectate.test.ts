import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heldPerks } from '../src/survival/icons.ts';
import { Spectator, watchable, watchLine } from '../src/spectate.ts';
import type { ViewEnt } from '../src/interp.ts';

const view = (slot: number, alive = true, watching = false): ViewEnt => ({ slot, name: `p${slot}`, alive, watching, x: slot, y: 0, z: 0, yaw: 0, pitch: 0, crouch: false }) as ViewEnt;

test('only living players who are not waiting themselves can be watched, and never yourself', () => {
  const list = watchable([view(3), view(1, false), view(2, true, true), view(0), view(5)], 5);
  assert.deepEqual(list.map((v) => v.slot), [0, 3]);
});

test('the watched player is kept while alive, then the next is picked, and stepping goes round both ways', () => {
  const s = new Spectator();
  const all = [view(0), view(1), view(2)];
  assert.equal(s.target(all, 9)?.slot, 0);
  s.step(all, 9, 1);
  assert.equal(s.target(all, 9)?.slot, 1);
  s.step(all, 9, -1);
  s.step(all, 9, -1);
  assert.equal(s.target(all, 9)?.slot, 2);
  assert.equal(s.target([view(0), view(1, false), view(2, false)], 9)?.slot, 0, 'the one watched died');
  assert.equal(s.target([view(0, false)], 9), null, 'nobody left');
});

test('with nobody left the camera circles the spot where the player fell', () => {
  const s = new Spectator();
  const a = s.lastLook({ x: 4, y: 0, z: 4 }, 0);
  const b = s.lastLook({ x: 4, y: 0, z: 4 }, 6000);
  assert.notEqual(a.x, b.x);
  assert.ok(Math.hypot(b.x - 4, b.z - 4) < 6.5);
});

test('the line names who is watched and when the player is back', () => {
  assert.equal(watchLine('pp', true), 'Watching pp - back next wave');
  assert.equal(watchLine(null, true), 'Out - back next wave');
});

test('perks held come out in bench order with Last Stand last, and none held is an empty list', () => {
  assert.deepEqual(heldPerks(0b101, 1), [0, 2, 4]);
  assert.deepEqual(heldPerks(0, 0), []);
});
