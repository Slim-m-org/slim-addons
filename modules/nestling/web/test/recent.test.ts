import assert from 'node:assert/strict';
import { test } from 'node:test';
import { snapshot } from '../src/view.ts';
import { recapDue, recapFacts, recentFacts } from '../src/ui/recent.ts';
import type { Line } from '../src/ui/log.ts';
import { table } from './support.ts';

const line = (kind: Line['kind'], seat: number, text: string): Line => ({ kind, seat, text });

test('the latest action points at its player unless it is yours', () => {
  const lines = [line('act', 1, 'P1 foraged'), line('gain', 1, 'P1 gains 1 seed'), line('act', 0, 'P0 nested'), line('gain', 0, 'Egg on Wren')];
  assert.equal(recentFacts(lines, 0).look, -1);
  assert.equal(recentFacts(lines, 1).look, 0);
  assert.equal(recentFacts(lines, 2).tail.length, 4);
  assert.equal(recentFacts([], 0).tail.length, 0);
  const long = Array.from({ length: 9 }, (_, i) => line('act', 1, `step ${i}`));
  assert.equal(recentFacts(long, 0).tail[0].text, 'step 5');
});

test('a round recap names who gained, the standings and what comes next', () => {
  const g = table(3, 4);
  g.seats[0].goalPts = 5;
  g.seats[1].goalPts = 3;
  g.round = 1;
  const v = snapshot(g, 't', [false, false, false], false, [false, false, false]);
  const f = recapFacts(['g', 0, 5, 3, 0], v);
  assert.equal(f.title, 'Round 1 is over');
  assert.match(f.scored, /P0 \+5, P1 \+3$/);
  assert.equal(f.standings, 'P0 5 - P1 3 - P2 0');
  assert.match(f.next, /^Next, /);
  g.round = 0;
  const last = recapFacts(['g', 0, 5, 3, 0], snapshot(g, 't', [false, false, false], false, [false, false, false]));
  assert.equal(last.next, '');
});

test('a recap is due after a round goal but not after the last one', () => {
  const g = table(2, 4);
  const mid = snapshot(g, 't', [false, false], false, [false, false]);
  assert.equal(recapDue(['g', 0, 5, 3], mid), true);
  assert.equal(recapDue(['r', 1], mid), false);
  g.phase = 'over';
  assert.equal(recapDue(['g', 3, 5, 3], snapshot(g, 't', [false, false], false, [false, false])), false);
});
