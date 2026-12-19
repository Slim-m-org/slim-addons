import assert from 'node:assert/strict';
import test from 'node:test';
import { isClose, isMatch, nextHint, normalize, pattern } from '../src/guess.ts';
import { byeText } from '../src/net.ts';
import { mulberry32 } from '../src/util.ts';
import { choices, WORDS } from '../src/words.ts';

test('a guess matches whatever the case, accents, spaces or hyphens', () => {
  assert.ok(isMatch('  Ice Cream ', 'ice cream'));
  assert.ok(isMatch('icecream', 'ice cream'));
  assert.ok(isMatch('CAFÉ', 'cafe'));
  assert.ok(!isMatch('', 'cat'));
  assert.ok(!isMatch('cats', 'cat'));
  assert.equal(normalize('Hello, World!'), 'helloworld');
});

test('a guess one letter off is close, and nothing else is', () => {
  assert.ok(isClose('castel', 'castle') === false);
  assert.ok(isClose('castl', 'castle'));
  assert.ok(isClose('catsle', 'castle') === false);
  assert.ok(isClose('housf', 'house'));
  assert.ok(!isClose('house', 'house'));
  assert.ok(!isClose('ho', 'house'));
  assert.ok(!isClose('dog', 'house'));
});

test('the pattern hides letters, keeps gaps and shows paid letters', () => {
  assert.equal(pattern('ice cream', []), '___ _____');
  assert.equal(pattern('ice cream', [0, 4]), 'i__ c____');
});

test('a hint never reveals the last hidden letter and never repeats', () => {
  const shown: number[] = [];
  for (let i = 0; i < 2; i++) {
    const at = nextHint('cat', shown, 0.5);
    assert.notEqual(at, null);
    assert.ok(!shown.includes(at as number));
    shown.push(at as number);
  }
  assert.equal(nextHint('cat', shown, 0.5), null);
});

test('word lists are clean, unique and big enough for a long evening', () => {
  const all = [...WORDS.easy, ...WORDS.medium, ...WORDS.hard];
  assert.ok(all.length >= 300);
  assert.equal(new Set(all).size, all.length);
  for (const w of all) assert.match(w, /^[a-z]+( [a-z]+)*$/, w);
});

test('three choices are offered, different, and skip used words', () => {
  const used = new Set(WORDS.easy.slice(0, 20));
  for (let seed = 1; seed < 30; seed++) {
    const c = choices('all', used, mulberry32(seed));
    assert.equal(c.length, 3);
    assert.equal(new Set(c).size, 3);
    for (const w of c) assert.ok(!used.has(w));
  }
  const easy = choices('easy', new Set(), mulberry32(3));
  for (const w of easy) assert.ok(WORDS.easy.includes(w));
});

test('a full room reads as a sentence', () => {
  assert.match(byeText('room_full'), /full/);
});
