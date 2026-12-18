import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Draft, DRAFT_CHARGE_MS, DRAFT_COOLDOWN_MS } from '../src/draft.ts';
import { newKart } from '../src/kart.ts';

const driving = () => {
  const k = newKart(0, 0, 0);
  k.vz = 30;
  return k;
};

test('a tow kicks in after tailing a kart for the charge time', () => {
  const d = new Draft();
  const k = driving();
  const ahead = [{ x: 0.5, z: 10, vx: 0, vz: 28 }];
  assert.equal(d.update(k, ahead, 0), false);
  assert.equal(d.update(k, ahead, DRAFT_CHARGE_MS - 50), false);
  assert.equal(d.update(k, ahead, DRAFT_CHARGE_MS + 10), true);
  assert.ok(k.boostT > 0.5);
});

test('no tow when too far, off to the side, beside or slow', () => {
  const k = driving();
  for (const o of [{ x: 0, z: 40, vx: 0, vz: 28 }, { x: 6, z: 10, vx: 0, vz: 28 }, { x: 0, z: -10, vx: 0, vz: 28 }, { x: 0, z: 10, vx: 0, vz: 3 }]) {
    const d = new Draft();
    d.update(k, [o], 0);
    assert.equal(d.update(k, [o], DRAFT_CHARGE_MS + 100), false);
  }
});

test('the tow has a cooldown and breaking the line resets the charge', () => {
  const d = new Draft();
  const k = driving();
  const ahead = [{ x: 0, z: 10, vx: 0, vz: 28 }];
  d.update(k, ahead, 0);
  assert.equal(d.update(k, ahead, 900), true);
  assert.equal(d.update(k, ahead, 1800), false, 'cooling down');
  const t = 900 + DRAFT_COOLDOWN_MS + 10;
  d.update(k, ahead, t);
  d.update(k, [], t + 500);
  assert.equal(d.update(k, ahead, t + 1000), false, 'the charge restarted');
});
