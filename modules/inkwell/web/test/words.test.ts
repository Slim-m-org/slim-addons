import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { BANK, LEVELS, THEMES, WORDS, choices, levelOf, themeOf } from '../src/words.ts';

test('the bank holds at least 1500 words, each in one theme and one difficulty', () => {
  assert.ok(BANK.length >= 1500, String(BANK.length));
  assert.equal(new Set(BANK.map((b) => b.word)).size, BANK.length);
  for (const t of THEMES) for (const l of LEVELS) {
    assert.ok(BANK.filter((b) => b.theme === t && b.level === l).length >= 10, `${t} ${l}`);
  }
  for (const l of LEVELS) assert.ok(WORDS[l].length >= 300, l);
  assert.equal(levelOf('apple'), 'easy');
  assert.equal(themeOf('apple'), 'food');
});

test('words are plain, short, and have no near duplicates', () => {
  const all = new Set(BANK.map((b) => b.word));
  for (const w of all) {
    assert.match(w, /^[a-z]+( [a-z]+)*$/, w);
    assert.ok(w.length <= 24, w);
    assert.ok(!all.has(`${w}s`) && !all.has(`${w}es`), `plural of ${w}`);
    if (w.includes(' ')) assert.ok(!all.has(w.replaceAll(' ', '')), `spacing of ${w}`);
  }
});

test('the words every earlier version offered are still offered', () => {
  for (const w of ['apple', 'castle', 'time travel', 'hot air balloon', 'sandcastle', 'dog']) assert.ok(all(w), w);
  function all(w: string): boolean { return BANK.some((b) => b.word === w); }
});

test('a whole session never repeats a word while the bank lasts', () => {
  const used = new Set<string>();
  const rnd = mulberry32(7);
  for (let turn = 0; turn < 400; turn++) {
    const c = choices('all', used, rnd);
    assert.equal(c.length, 3);
    for (const w of c) assert.ok(!used.has(w), w);
    used.add(c[turn % 3]);
  }
});

test('the easy pool only offers easy words, and a theme limits the choices', () => {
  const rnd = mulberry32(2);
  for (let i = 0; i < 40; i++) {
    for (const w of choices('easy', new Set(), rnd)) assert.equal(levelOf(w), 'easy');
    for (const w of choices('all', new Set(), rnd, 3, { theme: 'animals' })) assert.equal(themeOf(w), 'animals');
  }
});

