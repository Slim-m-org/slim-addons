import assert from 'node:assert/strict';
import test from 'node:test';
import { headline, placeOf } from '../src/standing.ts';
import { awardText } from '../src/awards.ts';
import { gameOutcome, tookPart } from '../src/stats.ts';

const p = (id: string, score: number): { id: string; name: string; score: number } => ({ id, name: id.toUpperCase(), score });

test('equal scores share a place and the next place is skipped', () => {
  assert.deepEqual(placeOf([p('a', 9), p('b', 9), p('c', 4), p('d', 4), p('e', 1)]), [1, 1, 3, 3, 5]);
});

test('a level game is a tie, not a win', () => {
  assert.equal(headline([p('a', 597), p('b', 597)], 'a').text, 'A tie: you and B');
  assert.equal(headline([p('a', 600), p('b', 597)], 'a').text, 'You won');
  assert.equal(headline([p('a', 600), p('b', 597)], 'b').text, 'A won');
  assert.equal(headline([p('a', 5), p('b', 5), p('c', 5), p('d', 5)], 'z').text, 'A tie: A, B and 2 others');
});

test('a game counts only for someone who played it, and a win needs points', () => {
  assert.deepEqual(gameOutcome([300, 100], 300, true), { counted: true, won: true });
  assert.deepEqual(gameOutcome([300, 100], 100, true), { counted: true, won: false });
  assert.deepEqual(gameOutcome([0, 0], 0, true), { counted: true, won: false });
  assert.deepEqual(gameOutcome([300, 0], 0, false), { counted: false, won: false });
  assert.deepEqual(gameOutcome([300, 0], undefined, true), { counted: false, won: false });
});

test('award lines say one point, word and time in the singular', () => {
  assert.equal(awardText('eye', 1), 'Sharpest eye, 1 word found');
  assert.equal(awardText('first', 1), 'Quickest on the draw, first to guess 1 time');
  assert.equal(awardText('artist', 1), 'Best artist, 1 point from drawing');
  assert.equal(awardText('eye', 3), 'Sharpest eye, 3 words found');
});

test('someone who only watched the last turn took no part', () => {
  assert.equal(tookPart('draw', { watching: true }), false);
  assert.equal(tookPart('reveal', { watching: true }), false);
  assert.equal(tookPart('draw', { watching: false }), true);
  assert.equal(tookPart('results', { watching: false }), false);
  assert.equal(tookPart('draw', undefined), false);
});
