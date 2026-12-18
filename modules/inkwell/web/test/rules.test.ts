import assert from 'node:assert/strict';
import test from 'node:test';
import { Board } from '../src/board.ts';
import { INK_MAX } from '../src/consts.ts';
import { isClose, isMatch, nextHint, normalize, pattern } from '../src/guess.ts';
import { byeText } from '../src/net.ts';
import { drawerPoints, guessBreakdown, guessPoints } from '../src/scoring.ts';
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

test('a quick guess on a clean sheet scores most, and hints cost', () => {
  const fast = guessPoints(1, 1, 0);
  assert.equal(fast, 400);
  assert.ok(guessPoints(0.5, 1, 0) < fast);
  assert.ok(guessPoints(1, 0, 0) < fast);
  assert.equal(guessPoints(1, 1, 1), fast - 60);
  assert.ok(guessPoints(0, 0, 2) >= 20);
});

test('the drawer earns for each guesser and for ink saved', () => {
  assert.equal(drawerPoints(0, 4, 1), 0);
  assert.ok(drawerPoints(3, 3, 1) > drawerPoints(3, 3, 0));
  assert.ok(drawerPoints(3, 3, 0.5) > drawerPoints(1, 3, 0.5));
});

const chunk = (id: number, at: number, pts: number[]) => ({ id, color: 0, width: 0, at, pts });

test('the board takes strokes in order and counts ink by length', () => {
  const b = new Board();
  assert.ok(b.apply(chunk(1, 0, [0, 0, 100, 0])));
  assert.ok(b.apply(chunk(1, 2, [100, 100])));
  assert.equal(b.strokes[0].pts.length, 6);
  assert.ok(Math.abs(b.spent - (4 + 200)) < 1e-6);
});

test('a repeated chunk adds nothing and a gap is refused', () => {
  const b = new Board();
  b.apply(chunk(1, 0, [0, 0, 10, 0]));
  const before = b.spent;
  assert.ok(b.apply(chunk(1, 0, [0, 0, 10, 0])));
  assert.equal(b.spent, before);
  assert.equal(b.apply(chunk(1, 5, [20, 0])), false);
  assert.equal(b.apply(chunk(2, 3, [20, 0])), false);
});

test('undo refunds half the ink and clear refunds none', () => {
  const b = new Board();
  b.apply(chunk(1, 0, [0, 0, 400, 0]));
  const cost = b.strokes[0].cost;
  const spent = b.spent;
  assert.ok(b.undo());
  assert.ok(Math.abs(b.spent - (spent - cost / 2)) < 1e-6);
  b.apply(chunk(2, 0, [0, 0, 400, 0]));
  const s2 = b.spent;
  b.clear();
  assert.equal(b.spent, s2);
  assert.equal(b.strokes.length, 0);
});

test('drawing stops when the ink is gone', () => {
  const b = new Board();
  let id = 1;
  for (; id < 100 && b.inkLeft > 0; id++) {
    b.apply(chunk(id, 0, [0, 0, 800, 0]));
    b.apply(chunk(id, 2, [800, 0, 0, 0]));
  }
  assert.equal(b.inkLeft, 0);
  assert.ok(b.spent < INK_MAX + 1700);
  const n = b.strokes.length;
  assert.equal(b.apply(chunk(500, 0, [1, 1, 2, 2])), false);
  assert.equal(b.strokes.length, n);
});

test('bad numbers are refused', () => {
  const b = new Board();
  assert.equal(b.apply(chunk(1, 0, [0, 0, 9999, 0])), false);
  assert.equal(b.apply(chunk(1, 0, [0, 0, 1.5, 0])), false);
  assert.equal(b.apply({ id: 1, color: 99, width: 0, at: 0, pts: [1, 1] }), false);
  assert.equal(b.apply({ id: 1, color: 0, width: 7, at: 0, pts: [1, 1] }), false);
  assert.equal(b.apply(chunk(1, 0, [1])), false);
});

test('a replay rebuilds the same picture in frames that fit', () => {
  const a = new Board();
  const pts: number[] = [];
  for (let i = 0; i < 300; i++) pts.push((i * 7) % 800, (i * 3) % 600);
  for (let at = 0; at < 300; at += 100) a.apply(chunk(1, at, pts.slice(at * 2, (at + 100) * 2)));
  a.apply(chunk(2, 0, [5, 5]));
  const b = new Board();
  const frames = a.replay();
  assert.ok(frames.length >= 4);
  for (const f of frames) {
    assert.ok(f.pts.length <= 240);
    assert.ok(b.apply(f));
  }
  assert.deepEqual(b.strokes.map((s) => s.pts), a.strokes.map((s) => s.pts));
  assert.ok(Math.abs(b.spent - a.spent) < 1e-6);
});

test('the score breakdown adds up to the points', () => {
  for (const [t, ink, h] of [[1, 1, 0], [0.5, 0.4, 1], [0, 0, 2]] as const) {
    const b = guessBreakdown(t, ink, h);
    assert.equal(b.total, guessPoints(t, ink, h));
    assert.equal(b.total, Math.max(20, b.speed + b.ink - b.hints));
  }
});

test('a full room reads as a sentence', () => {
  assert.match(byeText('room_full'), /full/);
});
