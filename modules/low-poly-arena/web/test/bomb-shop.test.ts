import test from 'node:test';
import assert from 'node:assert/strict';
import { PISTOL } from '../src/combat.ts';
import { ATTACK, DEFEND } from '../src/bomb/rules.ts';
import { absorb, afterDeath, ARMOR_ITEM, botShopping, buy, freshKit, HELMET_ITEM, ITEMS, KIT_ITEM, loadoutOf, NADE_ITEM, owned, refusal } from '../src/bomb/shop.ts';

const rifle = ITEMS.findIndex((i) => i.name.includes('7.62 Assault'));

test('every item has its own key and a price, and sells a weapon the game has', () => {
  assert.equal(new Set(ITEMS.map((i) => i.key)).size, ITEMS.length);
  for (const i of ITEMS) assert.ok(i.price > 0, i.name);
  assert.ok(rifle >= 0);
});

test('buying a gun takes the money, puts it first in hand, and keeps the sidearm', () => {
  const k = freshKit(3000);
  assert.ok(buy(k, rifle, ATTACK));
  assert.equal(k.money, 300);
  assert.deepEqual(loadoutOf(k), [ITEMS[rifle].weapon, PISTOL]);
  assert.equal(refusal(k, ITEMS[rifle], ATTACK), 'Owned');
  assert.equal(buy(k, rifle, ATTACK), false);
});

test('a player who cannot pay is told so and keeps the money', () => {
  const k = freshKit(800);
  assert.equal(refusal(k, ITEMS[rifle], ATTACK), 'Need $1,900');
  assert.equal(buy(k, rifle, ATTACK), false);
  assert.equal(k.money, 800);
});

test('the defuse kit is for defenders only', () => {
  const k = freshKit(5000);
  assert.equal(refusal(k, ITEMS[KIT_ITEM], ATTACK), 'Defenders only');
  assert.ok(buy(k, KIT_ITEM, DEFEND));
  assert.ok(k.defuser);
  assert.ok(owned(k, ITEMS[KIT_ITEM]));
});

test('a helmet bought without armour pays for the armour too', () => {
  const k = freshKit(1000);
  assert.ok(buy(k, HELMET_ITEM, ATTACK));
  assert.equal(k.money, 0);
  assert.equal(k.armor, 100);
  assert.ok(k.helmet);
  const worn = { ...freshKit(1000), armor: 40 };
  assert.equal(refusal(worn, ITEMS[HELMET_ITEM], ATTACK), '');
  assert.ok(buy(worn, HELMET_ITEM, ATTACK));
  assert.equal(worn.armor, 100);
});

test('grenades stop at two', () => {
  const k = freshKit(5000);
  assert.ok(buy(k, NADE_ITEM, ATTACK));
  assert.ok(buy(k, NADE_ITEM, ATTACK));
  assert.equal(buy(k, NADE_ITEM, ATTACK), false);
  assert.equal(k.nades, 2);
});

test('armour takes half a body hit, and a head hit only with a helmet', () => {
  const k = { ...freshKit(0), armor: 100 };
  assert.equal(absorb(k, 40, false), 20);
  assert.equal(k.armor, 80);
  assert.equal(absorb(k, 40, true), 40, 'no helmet, no help on the head');
  k.helmet = true;
  assert.equal(absorb(k, 40, true), 20);
  const thin = { ...freshKit(0), armor: 4, helmet: true };
  assert.equal(absorb(thin, 40, false), 36, 'thin armour only takes what it has');
  assert.equal(thin.armor, 0);
  assert.equal(thin.helmet, false);
});

test('a death keeps the money and loses the gear', () => {
  const k = { ...freshKit(4000), prim: 0, armor: 100, helmet: true, nades: 2, defuser: true };
  assert.deepEqual(afterDeath(k), freshKit(4000));
});

test('bots buy what they can afford, a rifle and armour when rich, and only what the shop lets them', () => {
  const rich = freshKit(6000);
  for (const i of botShopping(rich, DEFEND, () => 0.5)) buy(rich, i, DEFEND);
  assert.ok(rich.prim >= 0, 'a rich bot takes a main gun');
  assert.ok(rich.armor > 0, 'and armour');
  assert.ok(rich.money >= 0);
  const poor = freshKit(800);
  for (const i of botShopping(poor, ATTACK, () => 0.5)) buy(poor, i, ATTACK);
  assert.ok(poor.money >= 0 && poor.money <= 800);
  assert.equal(poor.prim, -1, 'no main gun on a pistol round');
  void ARMOR_ITEM;
});
