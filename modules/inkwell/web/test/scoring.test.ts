import assert from 'node:assert/strict';
import test from 'node:test';
import { awards, emptyTally, type Tally } from '../src/awards.ts';
import { pickChoices } from '../src/pick.ts';
import { drawerPoints, explain, FIRST_POINTS, guessBreakdown, LAST_SHARE, orderPoints, ordinal, table } from '../src/scoring.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { BANK } from '../src/words.ts';

test('the first guess earns the most and each place earns less, whatever the table size', () => {
  for (const n of [1, 2, 3, 7, 11]) {
    const t = table(n);
    assert.equal(t[0], FIRST_POINTS);
    for (let i = 1; i < t.length; i++) assert.ok(t[i] < t[i - 1], `${n}: ${t}`);
    assert.equal(t[n - 1], n === 1 ? FIRST_POINTS : Math.round(FIRST_POINTS * LAST_SHARE));
  }
});

test('with two players the one guesser still earns the full first prize', () => {
  assert.equal(orderPoints(1, 1), FIRST_POINTS);
  assert.equal(orderPoints(5, 1), FIRST_POINTS);
});

test('a place past the table is treated as the last one', () => {
  assert.equal(orderPoints(99, 4), orderPoints(4, 4));
  assert.equal(orderPoints(0, 4), orderPoints(1, 4));
});

test('speed adds up to its bonus and hints take points off, never below the floor', () => {
  const quick = guessBreakdown(1, 4, 1, 0);
  const slow = guessBreakdown(1, 4, 0, 0);
  assert.equal(quick.total, quick.order + quick.speed);
  assert.ok(quick.total > slow.total);
  assert.equal(slow.speed, 0);
  assert.equal(guessBreakdown(1, 4, 1, 1).total, quick.total - 40);
  assert.ok(guessBreakdown(4, 4, 0, 2).total >= 20);
  const b = guessBreakdown(2, 5, 0.5, 1);
  assert.equal(b.total, b.order + b.speed - b.hints);
});

test('a perfect drawing earns the drawer about the best guess, at every table size, and a lost one nothing', () => {
  assert.equal(drawerPoints([], 4), 0);
  for (const n of [2, 3, 4, 8, 12]) {
    const guessers = n - 1;
    const all = Array.from({ length: guessers }, (_, i) => guessBreakdown(i + 1, guessers, 1, 0).total);
    const ratio = drawerPoints(all, guessers) / all[0];
    assert.ok(ratio >= 0.85 && ratio <= 1.3, `${n} players: drawer ${ratio.toFixed(2)}x the best guess`);
  }
  assert.ok(drawerPoints([500, 400, 300], 7) > drawerPoints([500, 400], 7));
});

test('with two players the faster guesser wins the game', () => {
  const turn = (t: number): { guess: number; draw: number } => {
    const guess = guessBreakdown(1, 1, t, 0).total;
    return { guess, draw: drawerPoints([guess], 1) };
  };
  const a = turn(0.9);
  const b = turn(0.6);
  assert.ok(a.guess + b.draw > b.guess + a.draw);
});

test('the explanation names the place, the speed bonus and the hint cost', () => {
  assert.equal(explain(guessBreakdown(1, 3, 0.5, 0)), '1st of 3: 300 +84 speed');
  assert.match(explain(guessBreakdown(2, 3, 0, 1)), /2nd of 3: 210 -40 hints/);
  assert.equal([11, 12, 13, 21, 22, 23, 101].map(ordinal).join(' '), '11th 12th 13th 21st 22nd 23rd 101st');
});

interface Sim { spread: number; drawShare: number; best: number; worst: number; seatSkew: number }

// Equal players, a few rounds: who guesses when is random, and some drawings are simply harder.
function simulate(players: number, rounds: number, seed: number): Sim {
  const rnd = mulberry32(seed);
  const score = new Array<number>(players).fill(0);
  let drawing = 0;
  let total = 0;
  for (let r = 0; r < rounds; r++) {
    for (let d = 0; d < players; d++) {
      const clarity = 0.4 + 0.6 * rnd();
      const times: Array<{ who: number; t: number }> = [];
      for (let g = 0; g < players; g++) {
        if (g !== d && rnd() < 0.5 + 0.5 * clarity) times.push({ who: g, t: rnd() });
      }
      times.sort((a, b) => a.t - b.t);
      const pts = times.map((x, i) => guessBreakdown(i + 1, players - 1, 1 - x.t, 0).total);
      times.forEach((x, i) => (score[x.who] += pts[i]));
      const dp = drawerPoints(pts, players - 1);
      score[d] += dp;
      drawing += dp;
      total += dp + pts.reduce((a, b) => a + b, 0);
    }
  }
  const mean = score.reduce((a, b) => a + b, 0) / players;
  const sd = Math.sqrt(score.reduce((a, b) => a + (b - mean) ** 2, 0) / players);
  return { spread: sd / mean, drawShare: drawing / total, best: Math.max(...score), worst: Math.min(...score), seatSkew: score[0] / mean };
}

test('equal players finish close together at every table size, and drawing is a fair slice of the points', () => {
  const rows: string[] = [];
  for (const n of [2, 4, 8, 12]) {
    const games = Array.from({ length: 200 }, (_, i) => simulate(n, 3, i + 1));
    const avg = (f: (s: Sim) => number): number => games.reduce((a, g) => a + f(g), 0) / games.length;
    const spread = avg((g) => g.spread);
    const share = avg((g) => g.drawShare);
    rows.push(`${n} players: spread ${(spread * 100).toFixed(1)}% best ${Math.round(avg((g) => g.best))} worst ${Math.round(avg((g) => g.worst))} drawing share ${(share * 100).toFixed(0)}% first seat ${avg((g) => g.seatSkew).toFixed(2)}x`);
    assert.ok(spread < 0.2, `${n} players: spread ${spread}`);
    assert.ok(share > 0.1 && share < 0.5, `${n} players: drawing share ${share}`);
    assert.ok(Math.abs(avg((g) => g.seatSkew) - 1) < 0.05, `${n} players: seat skew`);
  }
  console.log(rows.join('\n'));
});

test('the points for a table grow with its size but one guesser never earns more than the first prize', () => {
  const sum = (n: number): number => table(n).reduce((a, b) => a + b, 0);
  assert.ok(sum(11) > sum(3));
  assert.ok(Math.max(...table(11)) <= FIRST_POINTS);
});

const tally = (o: Partial<Tally>): Tally => ({ ...emptyTally(), ...o });

test('awards go to the clear leader of a measure and to nobody on a tie', () => {
  const t = new Map<string, Tally>([
    ['a', tally({ solves: 5, firsts: 2, drawPts: 400, bestMs: 3000 })],
    ['b', tally({ solves: 3, firsts: 2, drawPts: 100, bestMs: 1200 })],
    ['c', tally({ solves: 1 })],
  ]);
  const got = awards(t);
  assert.deepEqual(got.map((x) => x[0]), ['artist', 'eye', 'fast']);
  assert.deepEqual(got.find((x) => x[0] === 'fast'), ['fast', 'b', 1200]);
  assert.equal(awards(new Map()).length, 0);
});

test('words used in earlier games stay out, and a dry theme brings the oldest back instead of failing', () => {
  const theme = BANK[0].theme;
  const inTheme = BANK.filter((b) => b.theme === theme).map((b) => b.word);
  const used = new Set(inTheme);
  const out = pickChoices({ words: 'all', theme, custom: [] }, used, mulberry32(4));
  assert.equal(out.length, 3);
  assert.ok(out.every((w) => inTheme.includes(w)));
  const fresh = new Set(BANK.slice(0, 40).map((b) => b.word));
  for (const w of pickChoices({ words: 'all', theme: 'any', custom: [] }, fresh, mulberry32(5))) assert.ok(!fresh.has(w));
});

test('a custom word is offered while it is unused and never as markup', () => {
  const out = pickChoices({ words: 'all', theme: 'any', custom: ['zig zag'] }, new Set(), mulberry32(2));
  assert.ok(out.includes('zig zag'));
  const used = new Set(['zig zag']);
  assert.ok(!pickChoices({ words: 'all', theme: 'any', custom: ['zig zag'] }, used, mulberry32(2)).includes('zig zag'));
});

test('a two player game is almost never level', () => {
  const games = Array.from({ length: 300 }, (_, i) => simulate(2, 3, i + 1));
  const level = games.filter((g) => g.best === g.worst).length;
  assert.ok(level / games.length < 0.05, `${level} of ${games.length} games ended level`);
});

test('the drawer top turn stays near the best guess when everyone solves, at every table size', () => {
  for (const n of [2, 3, 4, 8, 12]) {
    const rnd = mulberry32(n);
    let worst = Infinity;
    let best = 0;
    for (let k = 0; k < 200; k++) {
      const guessers = n - 1;
      const pts = Array.from({ length: guessers }, (_, i) => guessBreakdown(i + 1, guessers, 1 - 0.4 * rnd() * (i + 1) / guessers, 0).total);
      const ratio = drawerPoints(pts, guessers) / Math.max(...pts);
      worst = Math.min(worst, ratio);
      best = Math.max(best, ratio);
    }
    assert.ok(worst >= 0.8 && best <= 1.35, `${n} players: ${worst.toFixed(2)} to ${best.toFixed(2)}`);
  }
});
