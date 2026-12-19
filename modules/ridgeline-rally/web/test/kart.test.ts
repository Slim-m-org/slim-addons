import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bump, DRIFT_T1, giveBoost, newKart, speedOf, spinOut, stepKart, TOP_SPEED, VERGE, type Controls, type Ground, type Kart } from '../src/kart.ts';

const road = (lat = 0): Ground => ({ lat, hw: 8, nx: 1, nz: 0, y: 0, slope: 0 });
const GAS: Controls = { throttle: 1, steer: 0, drift: false };

function run(k: Kart, c: Controls, seconds: number, g: Ground = road()): void {
  for (let t = 0; t < seconds; t += 1 / 60) stepKart(k, c, 1 / 60, g);
}

test('a kart on the gas reaches close to top speed', () => {
  const k = newKart();
  run(k, GAS, 8);
  assert.ok(speedOf(k) > TOP_SPEED * 0.97 && speedOf(k) < TOP_SPEED * 1.02, String(speedOf(k)));
});

test('it gets going quickly: most of the speed in two seconds', () => {
  const k = newKart();
  run(k, GAS, 2);
  assert.ok(speedOf(k) > TOP_SPEED * 0.7);
});

test('coasting slows it and braking slows it faster', () => {
  const a = newKart();
  const b = newKart();
  run(a, GAS, 6);
  run(b, GAS, 6);
  run(a, { throttle: 0, steer: 0, drift: false }, 1.5);
  run(b, { throttle: -1, steer: 0, drift: false }, 1.5);
  assert.ok(speedOf(b) < speedOf(a));
  assert.ok(speedOf(a) < TOP_SPEED);
});

test('reverse is slow', () => {
  const k = newKart();
  run(k, { throttle: -1, steer: 0, drift: false }, 5);
  assert.ok(speedOf(k) < 10);
});

test('grass slows the kart to about two thirds', () => {
  const k = newKart();
  run(k, GAS, 6);
  run(k, GAS, 6, road(9));
  assert.ok(speedOf(k) < TOP_SPEED * 0.78, String(speedOf(k)));
});

test('the wall at the edge of the verge stops a kart leaving', () => {
  const k = newKart();
  k.yaw = Math.PI / 2;
  run(k, GAS, 1);
  const limit = 8 + VERGE;
  let worst = 0;
  const ev = { hit: 0 };
  for (let t = 0; t < 3; t += 1 / 60) {
    stepKart(k, GAS, 1 / 60, road(k.x));
    worst = Math.max(worst, Math.abs(k.x));
    ev.hit = Math.max(ev.hit, Math.abs(k.vx));
  }
  assert.ok(worst < limit + 0.5, `reached ${worst}`);
});

test('steering turns the kart and it needs speed to do it', () => {
  const still = newKart();
  run(still, { throttle: 0, steer: 1, drift: false }, 1);
  assert.equal(still.yaw, 0);
  const k = newKart();
  run(k, GAS, 3);
  run(k, { throttle: 1, steer: 1, drift: false }, 1);
  assert.ok(k.yaw < -0.5, 'a right turn lowers the yaw');
});

test('steer right drifts right, and the drift charges into a mini turbo', () => {
  const k = newKart();
  run(k, GAS, 4);
  run(k, { throttle: 1, steer: 1, drift: true }, 0.2);
  assert.equal(k.drift, 1);
  run(k, { throttle: 1, steer: 1, drift: true }, DRIFT_T1 + 0.4);
  const ev = stepKart(k, { throttle: 1, steer: 1, drift: false }, 1 / 60, road());
  assert.equal(ev.turbo >= 1, true);
  assert.ok(k.boostT > 0.5);
  assert.equal(k.drift, 0);
});

test('a drift that is let go at once gives nothing', () => {
  const k = newKart();
  run(k, GAS, 4);
  run(k, { throttle: 1, steer: 1, drift: true }, 0.3);
  run(k, { throttle: 1, steer: 1, drift: false }, 0.1);
  assert.equal(k.boostT, 0);
});

test('a drift is held through a long turn without stalling', () => {
  const k = newKart();
  run(k, GAS, 4);
  run(k, { throttle: 1, steer: 1, drift: true }, 4);
  assert.equal(k.drift, 1);
  assert.ok(speedOf(k) > 22, String(speedOf(k)));
});

test('a boost lifts the top speed and runs out', () => {
  const k = newKart();
  run(k, GAS, 6);
  giveBoost(k, 1.5, 1.5);
  run(k, GAS, 1.4);
  assert.ok(speedOf(k) > TOP_SPEED * 1.15, String(speedOf(k)));
  run(k, GAS, 4);
  assert.ok(speedOf(k) < TOP_SPEED * 1.05);
  assert.equal(k.boostMul, 1);
});

test('a spin out cuts speed and takes the controls for a moment', () => {
  const k = newKart();
  run(k, GAS, 6);
  const before = speedOf(k);
  spinOut(k);
  assert.ok(speedOf(k) < before * 0.4);
  run(k, GAS, 0.5);
  assert.ok(k.spinT > 0);
  run(k, GAS, 3);
  assert.equal(k.spinT, 0);
});

test('two karts that overlap are pushed apart', () => {
  const a = newKart(0, 0, 0);
  a.vz = 20;
  const touched = bump(a, 0, 1.5, 0, 10);
  assert.equal(touched, true);
  assert.ok(a.z < 0, 'pushed back');
  assert.ok(a.vz < 20, 'and slowed');
  assert.equal(bump(newKart(0, 0), 0, 30, 0, 0), false);
});
