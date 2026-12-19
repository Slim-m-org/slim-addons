import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEAPONS } from '../src/combat.ts';
import { ammoPrice, loadValue } from '../src/survival/shop.ts';

const idx = (name: string): number => WEAPONS.findIndex((w) => w.name === name);

test('a refill costs more for a gun whose full load is worth more', () => {
  const pistol = ammoPrice(idx('Tern Pistol'), 0);
  const rifle = ammoPrice(idx('VX-7 Rifle'), 0);
  const lmg = ammoPrice(idx('Bulwark LMG'), 0);
  assert.ok(pistol < rifle && rifle < lmg, `${pistol} ${rifle} ${lmg}`);
  assert.deepEqual([pistol, rifle, lmg], [125, 250, 500]);
});

test('every carried gun lands in one of three prices', () => {
  for (let i = 0; i < 7; i++) assert.ok([125, 250, 500].includes(ammoPrice(i, 0)), `${WEAPONS[i].name} ${loadValue(i)}`);
});
