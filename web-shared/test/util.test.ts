import assert from 'node:assert/strict';
import test from 'node:test';
import { clamp, cut, isFiniteInt, lerp, mulberry32, plural, round1, round2, shuffle } from '../src/util.ts';

test('the seeded generator gives the same run on every page', () => {
  const r = mulberry32(1);
  assert.deepEqual([r(), r(), r()], [0.6270739405881613, 0.002735721180215478, 0.5274470399599522]);
  assert.ok(mulberry32(7)() === mulberry32(7)());
});

test('shuffle keeps every item and is decided by the generator alone', () => {
  const a = shuffle([1, 2, 3, 4, 5, 6], mulberry32(3));
  assert.deepEqual(a, [3, 4, 6, 2, 1, 5]);
  assert.deepEqual([...a].sort(), [1, 2, 3, 4, 5, 6]);
});

test('clamp, lerp and the rounders', () => {
  assert.ok(clamp(-1, 0, 10) === 0 && clamp(11, 0, 10) === 10 && clamp(4, 0, 10) === 4);
  assert.ok(lerp(2, 4, 0.5) === 3);
  assert.ok(round1(1.26) === 1.3 && round2(1.2649) === 1.26);
});

test('isFiniteInt and plural', () => {
  assert.ok(isFiniteInt(3, 0, 5) && !isFiniteInt(3.5, 0, 5) && !isFiniteInt(6, 0, 5) && !isFiniteInt('3', 0, 5) && !isFiniteInt(NaN, 0, 5));
  assert.ok(plural(1, 'lap') === '1 lap' && plural(3, 'lap') === '3 laps');
});

test('cut counts code points and drops half an emoji', () => {
  assert.ok(cut('ab\ud83dcd', 10) === 'abcd');
  assert.ok(cut(`${'x'.repeat(79)}\u{1F600}y`, 80) === `${'x'.repeat(79)}\u{1F600}`);
  assert.ok(cut('\udc00a', 5) === 'a');
  assert.ok(cut('abc', 0) === '');
});
