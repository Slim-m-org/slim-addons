import assert from 'node:assert/strict';
import { test } from 'node:test';
import { put, startTurn, table } from './support.ts';
import { apply, canUndo } from '../src/rules/game.ts';

test('a refused move from the next player does not let them undo the previous one', () => {
  const g = startTurn(table(2));
  const a = g.active;
  const b = 1 - a;
  put(g, a, 'canopy', 'mallard', 0);
  assert.equal(apply(g, { t: 'n', e: [0, 0] }, a), null);
  assert.equal(g.active, b);
  assert.equal(canUndo(g, a), true);
  assert.equal(apply(g, { t: 'f', p: [0] }, b), 'bad forage');
  assert.equal(canUndo(g, b), false);
  assert.equal(canUndo(g, a), true);
});

test('a study cannot ask for more blind cards than the deck and discard hold', () => {
  const g = startTurn(table(2));
  const who = g.active;
  g.deck = [g.display[0]];
  g.discard = [];
  g.display = g.display.slice(1);
  const before = g.seats[who].hand.length;
  assert.equal(apply(g, { t: 's', d: [-1, -1] }, who), 'bad pick');
  assert.equal(g.seats[who].hand.length, before);
});
