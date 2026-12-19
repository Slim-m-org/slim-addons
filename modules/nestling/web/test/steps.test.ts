import assert from 'node:assert/strict';
import { test } from 'node:test';
import { snapshot } from '../src/view.ts';
import { marksOn } from '../src/ui/hints.ts';
import { StepPlayer } from '../src/ui/steps.ts';
import { startTurn, table } from './support.ts';

const view = (g: ReturnType<typeof table>) => snapshot(g, 't1', g.seats.map(() => false), false, g.seats.map(() => false));
const host = () => ({ screen: null as never, board: null as never, opponents: null as never, cue: () => undefined, refresh: () => undefined });

test('a new table empties the feed and a rolled back version drops its lines', () => {
  const g = startTurn(table(2));
  const p = new StepPlayer(host());
  p.motion = false;
  g.v = 5;
  p.enqueue([['a', 0, 1], ['d', 0, 2]], view(g));
  g.v = 6;
  p.enqueue([['a', 1, 1]], view(g));
  assert.equal(p.lines.length, 3);
  p.dropAfter(5);
  assert.equal(p.lines.length, 2);
  p.dropAfter(5);
  assert.equal(p.lines.length, 2);
  p.reset();
  assert.equal(p.lines.length, 0);
});

test('plan-ahead marks show while waiting, not under your own choice or with no turns left', () => {
  const g = startTurn(table(2));
  g.pend = { seat: 1, kind: 'act', opts: [] };
  g.seats[0].turns = 2;
  assert.equal(marksOn(view(g), 0, true), true);
  assert.equal(marksOn(view(g), 0, false), false);
  g.seats[0].turns = 0;
  assert.equal(marksOn(view(g), 0, true), false);
  g.pend = { seat: 0, kind: 'card', opts: [] };
  assert.equal(marksOn(view(g), 0, true), false);
  g.pend = { seat: 0, kind: 'act', opts: [] };
  assert.equal(marksOn(view(g), 0, true), true);
});
