import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_CUSTOM_LENGTH, parseCustom, summary } from '../src/custom.ts';
import { isMatch, nextHint, pattern } from '../src/guess.ts';
import { cleanSettings } from '../src/wire.ts';

test('letters of any language survive, with their accents', () => {
  const { kept, refused } = parseCustom('Pokémon, ünïcode, 猫, привет мир');
  assert.deepEqual(kept, ['pokémon', 'ünïcode', '猫', 'привет мир']);
  assert.equal(refused.length, 0);
});

test('hyphens and apostrophes stay and are shown as blanks of their own', () => {
  const { kept } = parseCustom("moon-pie, rock'n'roll, don't");
  assert.deepEqual(kept, ['moon-pie', "rock'n'roll", "don't"]);
  assert.equal(pattern('moon-pie', []), '____-___');
  assert.equal(pattern("don't", [0]), "d__'_");
});

test('an entry is kept whole or refused whole, never mended into fragments', () => {
  const { kept, refused } = parseCustom('<b>bold</b>, c++, ' + 'x'.repeat(MAX_CUSTOM_LENGTH + 1) + ', fine');
  assert.deepEqual(kept, ['fine']);
  assert.equal(refused.length, 3);
  assert.match(refused[0].why, /characters/);
  assert.match(refused[2].why, /longer/);
});

test('the host is told what was kept and what was refused, in plain words', () => {
  const text = summary(parseCustom('pokémon, c++, pokémon'));
  assert.match(text, /1 of your words/);
  assert.match(text, /"c\+\+"/);
  assert.match(text, /listed twice/);
});

test('a guess matches with or without accents, in any script', () => {
  assert.ok(isMatch('pokemon', 'pokémon'));
  assert.ok(isMatch('POKÉMON', 'pokemon'));
  assert.ok(isMatch('ünïcode', 'unicode'));
  assert.ok(isMatch('猫', '猫'));
  assert.ok(!isMatch('猫', '犬'));
  assert.equal(nextHint('猫犬', [], 0), 0);
});

test('what travels in the state is the same list the host kept', () => {
  const { kept } = parseCustom('pokémon, moon-pie, 猫');
  assert.deepEqual(cleanSettings({ custom: kept }).custom, kept);
  assert.deepEqual(cleanSettings({ custom: ['<b>', 'ok'] }).custom, ['ok']);
});
