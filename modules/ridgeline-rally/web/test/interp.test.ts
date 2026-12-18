import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Track } from '../src/interp.ts';

const pose = (x: number, yaw = 0) => ({ x, z: 0, yaw, vx: 10, vz: 0 });
const out = pose(0);

test('a kart is drawn between its two updates', () => {
  const t = new Track();
  t.push(1000, pose(0));
  t.push(1050, pose(10));
  assert.equal(t.sample(1025 + 130, out, 130), true);
  assert.ok(Math.abs(out.x - 5) < 0.01);
});

test('it holds still before the first update and runs on a little after the last', () => {
  const t = new Track();
  t.push(1000, pose(0));
  t.push(1050, pose(10));
  t.sample(900, out);
  assert.equal(out.x, 0);
  t.sample(1050 + 130 + 100, out);
  assert.ok(out.x > 10 && out.x < 12);
  t.sample(1050 + 130 + 5000, out);
  assert.ok(out.x < 13, 'a long silence does not send it flying');
});

test('turning takes the short way round the circle', () => {
  const t = new Track();
  t.push(1000, pose(0, 3.1));
  t.push(1100, pose(0, -3.1));
  t.sample(1050 + 130, out);
  assert.ok(Math.abs(Math.abs(out.yaw) - Math.PI) < 0.1);
});

test('old updates and empty tracks are handled', () => {
  const t = new Track();
  assert.equal(t.sample(5, out), false);
  t.push(100, pose(1));
  t.push(90, pose(2));
  assert.equal(t.count, 1);
  for (let i = 0; i < 40; i++) t.push(200 + i * 50, pose(i));
  assert.ok(t.count <= 12);
});
