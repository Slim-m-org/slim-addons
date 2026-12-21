import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEAPONS } from '../src/combat.ts';
import { ammoPrice, loadValue } from '../src/survival/shop.ts';

const idx = (name: string): number => WEAPONS.findIndex((w) => w.name === name);

test('a refill costs more for a gun whose full load is worth more', () => {
  const pistol = ammoPrice(1 << idx('9mm Pistol'), 0);
  const rifle = ammoPrice(1 << idx('7.62 Assault Rifle'), 0);
  const lmg = ammoPrice(1 << idx('Belt-fed LMG'), 0);
  assert.ok(pistol < rifle && rifle < lmg, `${pistol} ${rifle} ${lmg}`);
  assert.deepEqual([pistol, rifle, lmg], [125, 250, 500]);
});

test('a refill fills both guns, so the better of the two sets its price', () => {
  const both = (1 << idx('9mm Pistol')) | (1 << idx('Belt-fed LMG'));
  assert.equal(ammoPrice(both, 0), 500);
});

test('every carried gun lands in one of three prices', () => {
  for (let i = 0; i < 7; i++) assert.ok([125, 250, 500].includes(ammoPrice(1 << i, 0)), `${WEAPONS[i].name} ${loadValue(i)}`);
});
