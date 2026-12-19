import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BIRDS } from '../src/data/index.ts';
import { describeBird } from '../src/rules/describe.ts';
import { actionSize } from '../src/rules/bonus.ts';
import { apply } from '../src/rules/game.ts';
import { placing, ranks } from '../src/rules/score.ts';
import { mods, type Game } from '../src/rules/state.ts';
import { idx, put, startTurn, table } from './support.ts';

type Kind = 's' | 'f' | 'n';

function nextAct(g: Game, kind: Kind) {
  const s = g.seats[g.active];
  const m = mods(g);
  if (kind === 's') return { t: 's' as const, d: Array(Math.min(actionSize('study', s.board, m), g.deck.length + g.display.length)).fill(-1) };
  if (kind === 'f') return { t: 'f' as const, p: g.pantry.map((_, i) => i).slice(0, Math.min(actionSize('forage', s.board, m), g.pantry.length)) };
  const spots: number[] = [];
  s.board.forEach((row, h) => row.forEach((b, i) => { for (let k = b.eggs; k < BIRDS[b.c].cap; k++) spots.push(h * 4 + i); }));
  return { t: 'n' as const, e: spots.slice(0, Math.min(actionSize('nest', s.board, m), spots.length)) };
}

// Plays one normal turn greedily, repeating the same kind of action as long as the table lets the seat go on.
function turnLength(g: Game, kind: Kind): number {
  let n = 0;
  const round = g.round;
  while (n < 200 && g.phase === 'turn' && g.round === round && g.pend?.seat === 0) {
    const p = g.pend;
    const a = p.kind === 'act' ? nextAct(g, kind) : { t: 'c' as const, v: p.opts[0] ?? -1 };
    if (apply(g, a, 0)) break;
    n++;
  }
  return n;
}

test('an extra turn cannot be chained: one extra at most per normal turn', () => {
  const g = startTurn(table(2));
  g.active = 0;
  put(g, 0, 'crag', 'alpine-swift');
  put(g, 0, 'crag', 'wallcreeper');
  g.pend = { seat: 0, kind: 'act', opts: [] };
  let studies = 0;
  while (g.pend?.seat === 0 && g.pend.kind === 'act' && studies < 50) {
    if (apply(g, { t: 's', d: Array(Math.min(2, g.deck.length + g.display.length)).fill(-1) }, 0)) break;
    studies++;
  }
  assert.ok(studies <= 2, `${studies} studies in one turn`);
});

test('no bird or pair of birds gives an unbounded run of actions in one turn', () => {
  const withAb = BIRDS.map((b, i) => ({ b, i })).filter((x) => x.b.ab);
  let worst = 0;
  for (const [ai, a] of withAb.entries()) {
    for (const bb of withAb.slice(ai)) {
      for (const kind of ['s', 'f', 'n'] as Kind[]) {
        const g = startTurn(table(2, 4, 5 + ai));
        g.active = 0;
        put(g, 0, a.b.habs[0], a.b.id, 1);
        if (bb.i !== a.i) put(g, 0, bb.b.habs[0], bb.b.id, 1);
        g.seats[0].food = { seed: 9, berry: 9, grub: 9, fish: 9 };
        g.pend = { seat: 0, kind: 'act', opts: [] };
        const n = turnLength(g, kind);
        worst = Math.max(worst, n);
        assert.ok(n < 60, `${a.b.id} + ${bb.b.id} with ${kind}: ${n} actions in one turn`);
      }
    }
  }
  assert.ok(worst > 0);
});

test('the card says an extra turn comes at most once, and an end bonus says its cap', () => {
  assert.match(describeBird(BIRDS[idx('alpine-swift')]), /once|at most one/i);
  assert.match(describeBird(BIRDS[idx('goshawk')]), /up to 8/);
});

test('tied winners share a rank', () => {
  const b = (total: number) => ({ birds: 0, eggs: 3, end: 0, goals: 0, priv: 0, bonus: 0, total, food: 1 });
  const sc = [b(40), b(40), b(30)];
  assert.deepEqual(ranks(sc, placing(sc)), [1, 1, 3]);
});
