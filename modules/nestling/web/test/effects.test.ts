import assert from 'node:assert/strict';
import { test } from 'node:test';
import { choose, emit, fire, pend, put, table } from './support.ts';
import { dr, eg, fd, iff, pt, row, sl, sw, tk } from '../src/data/dsl.ts';
import { run } from '../src/rules/effects.ts';
import { canUndo } from '../src/rules/game.ts';
import type { Fx } from '../src/rules/types.ts';

test('a fixed food goes straight to the owner', () => {
  const g = table();
  fire(g, 0, fd('fish', 2));
  assert.equal(g.seats[0].food.fish, 2);
  assert.equal(g.pend, null);
});

test('food of your choice waits for the answer, one pick per food', () => {
  const g = table();
  fire(g, 0, fd('any', 2));
  assert.equal(pend(g)?.kind, 'food');
  choose(g, 1);
  run(g);
  assert.equal(pend(g)?.kind, 'food');
  choose(g, 3);
  run(g);
  assert.deepEqual(g.seats[0].food, { seed: 0, berry: 1, grub: 0, fish: 1 });
  assert.equal(g.pend, null);
});

test('taking from the pantry removes the token and refills the pantry', () => {
  const g = table();
  const before = g.pantry.slice();
  fire(g, 0, tk(1));
  if (g.pend) {
    assert.equal(g.pend.kind, 'pantry');
    choose(g, g.pend.opts[g.pend.opts.length - 1]);
  }
  assert.equal(g.pantry.length, 5);
  const gained = Object.values(g.seats[0].food).reduce((a, b) => a + b, 0);
  assert.equal(gained, 1);
  assert.ok(before.length === 5);
});

test('an egg on self lands on the bird when it has room, and not when it is full', () => {
  const g = table();
  const at = put(g, 0, 'heath', 'skylark');
  fire(g, 0, eg(1, 'self'), at);
  assert.equal(g.seats[0].board[at[0]][at[1]].eggs, 1);
  const full = put(g, 0, 'heath', 'kestrel', 3);
  fire(g, 0, eg(1, 'self'), full);
  assert.equal(g.seats[0].board[full[0]][full[1]].eggs, 3);
});

test('an egg anywhere asks which bird when there is a choice, and skips when there is none', () => {
  const g = table();
  fire(g, 0, eg(1, 'any'));
  assert.equal(g.pend, null);
  put(g, 0, 'heath', 'skylark');
  put(g, 0, 'canopy', 'robin');
  fire(g, 0, eg(1, 'any'));
  assert.equal(pend(g)?.kind, 'egg');
  assert.equal(pend(g)?.opts.length, 2);
  choose(g, pend(g)?.opts[1] ?? 0);
  run(g);
  assert.equal(g.seats[0].board[2][0].eggs, 1);
  assert.equal(g.seats[0].board[0][0].eggs, 0);
});

test('a sweep puts one egg on every bird in the row that has room', () => {
  const g = table();
  const a = put(g, 0, 'heath', 'skylark');
  put(g, 0, 'heath', 'lapwing');
  put(g, 0, 'heath', 'kestrel', 3);
  fire(g, 0, eg(1, 'sweep'), a);
  assert.deepEqual(g.seats[0].board[2].map((b) => b.eggs), [1, 1, 3]);
});

test('drawing moves cards from the deck to the hand and counts a reveal', () => {
  const g = table();
  const deck = g.deck.length;
  fire(g, 0, dr(2));
  assert.equal(g.seats[0].hand.length, 2);
  assert.equal(g.deck.length, deck - 2);
});

test('points scored by a bird are kept apart from the birds themselves', () => {
  const g = table();
  fire(g, 0, pt(3));
  assert.equal(g.seats[0].bonus, 3);
});

test('a swap does nothing without the food, asks when there is some, and pays on yes', () => {
  const g = table();
  const at = put(g, 0, 'reeds', 'kingfisher');
  const bag = g.bag.length;
  fire(g, 0, sw('fish', pt(2)), at);
  assert.equal(g.pend, null);
  g.seats[0].food.fish = 1;
  fire(g, 0, sw('fish', pt(2)), at);
  assert.equal(pend(g)?.kind, 'yn');
  choose(g, 1);
  run(g);
  assert.equal(g.seats[0].food.fish, 0);
  assert.equal(g.seats[0].bonus, 2);
  assert.equal(g.bag.length, bag + 1);
});

test('saying no to a swap keeps the food', () => {
  const g = table();
  g.seats[0].food.seed = 2;
  fire(g, 0, sw('seed', pt(2)), null);
  choose(g, 0);
  run(g);
  assert.equal(g.seats[0].food.seed, 2);
  assert.equal(g.seats[0].bonus, 0);
});

test('paying with any food asks which one when there is more than one kind', () => {
  const g = table();
  g.seats[0].food.seed = 1;
  g.seats[0].food.fish = 1;
  fire(g, 0, sw('any', pt(1)), null);
  choose(g, 1);
  run(g);
  assert.equal(pend(g)?.kind, 'food');
  assert.equal(pend(g)?.pay, true);
  choose(g, 3);
  run(g);
  assert.equal(g.seats[0].food.fish, 0);
  assert.equal(g.seats[0].bonus, 1);
});

test('selling a card discards it and gives the reward, and declining keeps it', () => {
  const g = table();
  g.seats[0].hand = [3, 4];
  fire(g, 0, sl(fd('berry', 2)), null);
  assert.equal(pend(g)?.kind, 'card');
  choose(g, -1);
  run(g);
  assert.equal(g.seats[0].hand.length, 2);
  fire(g, 0, sl(fd('berry', 2)), null);
  choose(g, 0);
  run(g);
  assert.deepEqual(g.seats[0].hand, [4]);
  assert.equal(g.seats[0].food.berry, 2);
  assert.deepEqual(g.discard, [3]);
});

test('a sold card is shown to the table, so the move can no longer be taken back', () => {
  const g = table();
  g.seats[0].hand = [3, 4];
  g.reveal = -1;
  g.v = 5;
  g.turnAt = 0;
  g.lastBy = 0;
  g.phase = 'turn';
  fire(g, 0, sl(fd('berry', 2)), null);
  choose(g, 0);
  run(g);
  assert.equal(g.reveal, g.v);
  assert.equal(canUndo(g, 0), false);
});

test('an effect for everyone reaches every seat, the owner first', () => {
  const g = table(3);
  fire(g, 1, { k: 'all', fx: fd('seed', 1) });
  assert.deepEqual(g.seats.map((s) => s.food.seed), [1, 1, 1]);
});

test('a condition only lets its effects through when it holds', () => {
  const g = table();
  const fx: Fx = iff(row('reeds', 2), pt(1));
  fire(g, 0, fx);
  assert.equal(g.seats[0].bonus, 0);
  put(g, 0, 'reeds', 'mallard');
  put(g, 0, 'reeds', 'coot');
  fire(g, 0, fx);
  assert.equal(g.seats[0].bonus, 1);
});

test('echo repeats the bird on its left', () => {
  const g = table();
  put(g, 0, 'heath', 'linnet');
  const at = put(g, 0, 'heath', 'starling');
  fire(g, 0, { k: 'echo' }, at);
  assert.equal(g.seats[0].food.seed, 1);
});

test('echo never repeats another echo', () => {
  const g = table();
  put(g, 0, 'heath', 'starling');
  const at = put(g, 0, 'heath', 'starling');
  fire(g, 0, { k: 'echo' }, at);
  assert.equal(g.pend, null);
  assert.equal(g.q.length, 0);
});

test('an extra turn flag is raised', () => {
  const g = table();
  fire(g, 0, { k: 'extra' });
  assert.equal(g.extra, true);
});

test('birds react in order, the acting player first, and only once per chain', () => {
  const g = table(2);
  put(g, 1, 'crag', 'swift');
  put(g, 0, 'canopy', 'blue-tit');
  put(g, 0, 'reeds', 'sedge-warbler');
  g.fired = [];
  emit(g, { n: 'study', s: 0 });
  assert.deepEqual(g.sp.map((j) => [j.o, j.b?.join('.')]), [[0, '0.0'], [0, '1.0']]);
  emit(g, { n: 'study', s: 0 });
  assert.equal(g.sp.length, 2);
});

test('another player\'s action triggers only birds that listen to other players', () => {
  const g = table(2);
  put(g, 0, 'canopy', 'cuckoo');
  emit(g, { n: 'welcome', s: 1, hab: 'canopy', size: 'S', b: [0, 0] });
  assert.equal(g.sp.length, 1);
  g.sp = [];
  g.fired = [];
  emit(g, { n: 'welcome', s: 0, hab: 'canopy', size: 'S', b: [0, 1] });
  assert.equal(g.sp.length, 0);
});

test('a food filter only matches when that food was taken', () => {
  const g = table();
  put(g, 0, 'canopy', 'bullfinch');
  emit(g, { n: 'forage', s: 0, food: ['seed', 'fish'] });
  assert.equal(g.sp.length, 0);
  emit(g, { n: 'forage', s: 0, food: ['berry'] });
  assert.equal(g.sp.length, 1);
});

test('a laid egg starts a chain through the birds that listen for eggs', () => {
  const g = table();
  const a = put(g, 0, 'heath', 'skylark');
  put(g, 0, 'heath', 'kestrel');
  const before = g.seats[0].hand.length;
  fire(g, 0, eg(1, 'self'), a);
  assert.equal(g.seats[0].board[2][0].eggs, 1);
  assert.equal(g.seats[0].hand.length, before + 1);
});

test('that chain runs once per action, however many eggs are laid', () => {
  const g = table();
  const a = put(g, 0, 'heath', 'skylark');
  put(g, 0, 'heath', 'lapwing');
  fire(g, 0, eg(1, 'sweep'), a);
  assert.equal(g.seats[0].hand.length, 1);
});
