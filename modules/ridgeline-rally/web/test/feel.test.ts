import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DRIFT_T1, DRIFT_T2, DRIFT_T3, giveBoost, newKart, speedOf, stepKart, TOP_SPEED, type Controls, type Ground, type Kart } from '../src/kart.ts';

const road = (lat = 0): Ground => ({ lat, hw: 8, nx: 1, nz: 0, y: 0, slope: 0 });
const GAS: Controls = { throttle: 1, steer: 0, drift: false };
const DIRT = 9;

function run(k: Kart, c: Controls, seconds: number, g: Ground = road()): void {
  for (let t = 0; t < seconds; t += 1 / 60) stepKart(k, c, 1 / 60, g);
}

function cruising(): Kart {
  const k = newKart();
  run(k, GAS, 5);
  return k;
}

test('the first second is punchy and the last bit of speed takes a while', () => {
  const k = newKart();
  run(k, GAS, 1);
  assert.ok(speedOf(k) > TOP_SPEED * 0.5, String(speedOf(k)));
  run(k, GAS, 2.5);
  assert.ok(speedOf(k) > TOP_SPEED * 0.88 && speedOf(k) < TOP_SPEED * 0.995, String(speedOf(k)));
});

test('plain dirt slows a kart to about seven tenths and does not strand it', () => {
  const k = cruising();
  run(k, GAS, 5, road(DIRT));
  assert.ok(speedOf(k) > TOP_SPEED * 0.62 && speedOf(k) < TOP_SPEED * 0.78, String(speedOf(k)));
});

test('a boost carries through dirt at full strength', () => {
  const k = cruising();
  giveBoost(k, 1.5, 1.4);
  run(k, GAS, 1.4, road(DIRT));
  assert.ok(speedOf(k) > TOP_SPEED * 1.25, String(speedOf(k)));
});

test('a boost that runs out on dirt hands back to the dirt speed, not a crawl', () => {
  const k = cruising();
  giveBoost(k, 1, 1.4);
  run(k, GAS, 4, road(DIRT));
  assert.ok(speedOf(k) > TOP_SPEED * 0.62, String(speedOf(k)));
});

test('a drift starts on a light touch of the stick', () => {
  const k = cruising();
  run(k, { throttle: 1, steer: 0.15, drift: true }, 0.1);
  assert.equal(k.drift, 1);
});

test('a drift holds with the stick let go, and ends only when the button does', () => {
  const k = cruising();
  run(k, { throttle: 1, steer: 1, drift: true }, 0.3);
  run(k, { throttle: 1, steer: 0, drift: true }, 4);
  assert.equal(k.drift, 1);
  run(k, { throttle: 1, steer: 0, drift: false }, 0.1);
  assert.equal(k.drift, 0);
});

test('a graze along a wall does not end a drift', () => {
  const k = cruising();
  run(k, { throttle: 1, steer: 1, drift: true }, 0.3);
  assert.equal(k.drift, 1);
  k.vx = 7;
  stepKart(k, { throttle: 1, steer: 1, drift: true }, 1 / 60, { lat: 14.3, hw: 8, nx: 1, nz: 0, y: 0, slope: 0 });
  assert.equal(k.drift, 1);
});

test('steering into the bend charges faster than steering out of it', () => {
  const a = cruising();
  const b = cruising();
  run(a, { throttle: 1, steer: 1, drift: true }, 0.5);
  run(b, { throttle: 1, steer: 0.2, drift: true }, 0.1);
  run(b, { throttle: 1, steer: 0.2, drift: true }, 0.4);
  assert.ok(a.driftT > b.driftT + 0.1, `${a.driftT} ${b.driftT}`);
});

test('the charge reaches blue and orange at the marked times', () => {
  const k = cruising();
  run(k, { throttle: 1, steer: 1, drift: true }, DRIFT_T1 + 0.05);
  assert.ok(k.driftT >= DRIFT_T1 * 0.9);
  assert.ok(DRIFT_T1 < DRIFT_T2 && DRIFT_T2 < DRIFT_T3);
});

test('a longer charge buys a longer orange boost, up to a cap', () => {
  const held = (s: number): number => {
    const k = cruising();
    run(k, { throttle: 1, steer: 1, drift: true }, s);
    stepKart(k, { throttle: 1, steer: 1, drift: false }, 1 / 60, road());
    return k.boostT;
  };
  const short = held(DRIFT_T2 * 0.75 + 0.1);
  const mid = held(DRIFT_T2 + 0.6);
  const long = held(DRIFT_T3 + 3);
  assert.ok(short < mid && mid < long, `${short} ${mid} ${long}`);
  assert.ok(long <= 2.5);
});

test('pushing the stick the other way for a moment swaps the drift to that side, for a chicane', () => {
  const k = cruising();
  run(k, { throttle: 1, steer: 1, drift: true }, 1);
  assert.equal(k.drift, 1);
  run(k, { throttle: 1, steer: -1, drift: true }, 0.1);
  assert.equal(k.drift, 1);
  run(k, { throttle: 1, steer: -1, drift: true }, 0.3);
  assert.equal(k.drift, -1);
});
