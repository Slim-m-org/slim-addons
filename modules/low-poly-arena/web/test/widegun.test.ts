import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packOwned, OWNED_BITS } from '../src/survival/pack.ts';
import { forgeLevel, forgeStep, FORGE_COSTS } from '../src/survival/shop.ts';
import { STATIONS } from '../src/survival/layout.ts';
import { WEAPONS } from '../src/combat.ts';

test('every weapon index up to the last gun fits in the packed word with the upgrades and ticks beside it', () => {
  const all = (1 << OWNED_BITS) - 1;
  const word = packOwned(all, 31, 15);
  assert.equal(word & all, all);
  assert.equal(word >> OWNED_BITS & 31, 31);
  assert.equal(word >> (OWNED_BITS + 5) & 15, 15);
  assert.ok(word < 2 ** 31);
  assert.ok(WEAPONS.length <= OWNED_BITS);
});

test('the sharpening of the last gun is kept apart from the others, at every level', () => {
  const last = WEAPONS.length - 1;
  let wl = 0;
  for (let n = 1; n <= FORGE_COSTS.length; n++) {
    wl += forgeStep(last);
    assert.equal(forgeLevel(wl, last), n);
    assert.equal(forgeLevel(wl, 0), 0);
    assert.equal(forgeLevel(wl, last - 1), 0);
  }
  assert.ok(Number.isSafeInteger(wl + forgeStep(0)));
});

test('the four newest guns have a wall to be bought at', () => {
  for (const item of [11, 12, 13, 14]) assert.ok(STATIONS.some((s) => s.kind === 'wall' && s.item === item), `gun ${item}`);
});
