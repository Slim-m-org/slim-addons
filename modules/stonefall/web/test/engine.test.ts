import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../src/consts.ts';
import { Engine } from '../src/engine.ts';
import type { EngineEvent } from '../src/engine.ts';
import { Grid, decodeGrid, encodeGrid } from '../src/grid.ts';
import { SHAPES, cellsOf, distinctRotations, PieceSource } from '../src/pieces.ts';

const kinds = (e: Engine, t: string): EngineEvent[] => e.events.filter((x) => x.t === t);

function fillRow(g: Grid, y: number, gap = -1): void {
  for (let x = 0; x < g.w; x++) if (x !== gap) g.cells[y * g.w + x] = 3;
}

test('every shape turns four times back to itself and stays in its box', () => {
  SHAPES.forEach((s, k) => {
    const a = cellsOf(k, 0).map((c) => c.join()).sort();
    const b = cellsOf(k, 4).map((c) => c.join()).sort();
    assert.deepEqual(a, b);
    for (let r = 0; r < 4; r++) for (const [x, y] of cellsOf(k, r)) assert.ok(x >= 0 && x < s.box && y >= 0 && y < s.box, `${s.name} ${r}`);
  });
  assert.equal(distinctRotations(2).length, 1);
  assert.equal(distinctRotations(0).length, 2);
});

test('the same seed deals the same order, and each bag holds every shape once', () => {
  const a = new PieceSource(5);
  const b = new PieceSource(5);
  const first = Array.from({ length: 18 }, () => a.next());
  assert.deepEqual(first, Array.from({ length: 18 }, () => b.next()));
  assert.deepEqual([...first.slice(0, 9)].sort(), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual([...first.slice(9)].sort(), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.notDeepEqual(first, Array.from({ length: 18 }, ((s) => () => s.next())(new PieceSource(6))));
});

test('a clear drops the rows above it and encodes round trip', () => {
  const g = new Grid();
  fillRow(g, ROWS_LAST());
  g.cells[(C.ROWS - 2) * g.w + 4] = 2;
  assert.deepEqual(g.fullRows(), [C.ROWS - 1]);
  g.clearRows([C.ROWS - 1]);
  assert.equal(g.cells[(C.ROWS - 1) * g.w + 4], 2);
  assert.equal(g.cells[(C.ROWS - 2) * g.w + 4], 0);
  const copy = new Grid();
  assert.ok(decodeGrid(copy, encodeGrid(g)));
  assert.deepEqual(copy.cells, g.cells);
  assert.equal(decodeGrid(copy, 'xx'), false);
});

function ROWS_LAST(): number { return C.ROWS - 1; }

test('rubble pushes the stack up and tells when it pushes cells off the top', () => {
  const g = new Grid();
  g.cells[(C.ROWS - 1) * g.w] = 1;
  assert.equal(g.addRubble(3), false);
  assert.equal(g.cells[(C.ROWS - 2) * g.w], 1);
  assert.equal(g.get(3, C.ROWS - 1), 0);
  assert.equal(g.get(2, C.ROWS - 1), 10);
  g.cells[2] = 5;
  assert.equal(g.addRubble(0), true);
});

test('a hard drop lands on the floor and scores two a row', () => {
  const e = new Engine({ seed: 1 });
  const y0 = e.cur!.y;
  const ghost = e.ghostY();
  e.hardDrop();
  assert.equal(e.score, 2 * (ghost - y0));
  assert.ok(e.grid.top() < C.ROWS);
  assert.equal(kinds(e, 'lock').length, 1);
  assert.ok(e.cur);
});

test('gravity pulls the piece down and a grounded piece locks after the lock delay', () => {
  const e = new Engine({ seed: 2 });
  for (let i = 0; i < 60 * 40; i++) e.step(1 / 60);
  assert.ok(kinds(e, 'lock').length >= 1, 'it locked on its own');
});

test('moving a grounded piece restarts the lock timer, but only so many times', () => {
  const e = new Engine({ seed: 3 });
  e.hardDrop();
  const probe = new Engine({ seed: 3 });
  while (!probe.grounded) probe.step(1 / 60);
  let wiggles = 0;
  for (let i = 0; i < 400 && probe.cur; i++) {
    probe.step(0.2);
    if (!probe.cur) break;
    if (probe.moveX(i % 2 === 0 ? 1 : -1)) wiggles++;
    if (kinds(probe, 'lock').length) break;
  }
  assert.ok(wiggles > 2 && wiggles <= C.MAX_LOCK_RESETS + 2, `wiggles ${wiggles}`);
  assert.ok(kinds(probe, 'lock').length >= 1, 'it did lock in the end');
});

test('a turn beside the wall kicks the piece over instead of failing', () => {
  const e = new Engine({ seed: 4 });
  e.cur = { kind: 0, rot: 1, x: -1, y: 8 };
  assert.ok(e.rotate(1), 'the bar turns even with its column against the wall');
  const e2 = new Engine({ seed: 4 });
  e2.cur = { kind: 0, rot: 0, x: 3, y: 8 };
  e2.grid.cells[8 * 9 + 5] = 1;
  e2.grid.cells[10 * 9 + 5] = 1;
  assert.ok(e2.rotate(1) || e2.rotate(-1) || e2.rotate(2));
});

test('hold swaps once per piece', () => {
  const e = new Engine({ seed: 7 });
  const first = e.cur!.kind;
  assert.ok(e.hold());
  assert.equal(e.holdKind, first);
  assert.equal(e.hold(), false);
  e.hardDrop();
  assert.ok(e.hold());
  assert.equal(e.cur!.kind, first);
});

test('clearing rows scores, counts a combo and reports the attack', () => {
  const e = new Engine({ seed: 9 });
  e.grid = new Grid();
  for (const y of [C.ROWS - 1, C.ROWS - 2]) fillRow(e.grid, y, 4);
  e.cur = { kind: 0, rot: 1, x: 2, y: 0 };
  e.hardDrop();
  const clear = kinds(e, 'clear')[0] as Extract<EngineEvent, { t: 'clear' }>;
  assert.equal(clear.n, 2);
  assert.equal(e.lines, 2);
  assert.equal(e.combo, 0);
  assert.ok(e.score > 0);
});

test('a four row clear sends four, and incoming gravel is cancelled first', () => {
  const e = new Engine({ seed: 9 });
  e.grid = new Grid();
  for (let y = C.ROWS - 4; y < C.ROWS; y++) fillRow(e.grid, y, 0);
  e.grid.cells[(C.ROWS - 6) * 9 + 5] = 2;
  e.receive(3, 'x');
  e.cur = { kind: 0, rot: 1, x: -2, y: 0 };
  e.hardDrop();
  const clear = kinds(e, 'clear')[0] as Extract<EngineEvent, { t: 'clear' }>;
  assert.equal(clear.n, 4);
  assert.equal(clear.attack, 4);
  assert.equal(clear.sent, 1);
  assert.equal(e.pending(), 0);
});

test('gravel waits its delay, then arrives when a piece locks without a clear', () => {
  const e = new Engine({ seed: 11 });
  e.receive(2, 'x');
  e.hardDrop();
  assert.equal(e.pending(), 2, 'too fresh to land');
  e.step(1);
  e.hardDrop();
  assert.equal(e.pending(), 0);
  assert.equal(e.grid.get(0, C.ROWS - 1) + e.grid.get(1, C.ROWS - 1) > 0, true);
  assert.equal(kinds(e, 'rubble').length, 1);
});

test('gravel that pushes the stack past the top ends it', () => {
  const e = new Engine({ seed: 12 });
  for (let y = C.HIDDEN - 1; y < C.ROWS - 1; y++) e.grid.cells[y * 9] = 4;
  e.receive(8, 'x');
  e.step(1);
  e.cur = { kind: 2, rot: 0, x: 4, y: 3 };
  e.hardDrop();
  assert.equal(e.alive, false);
});

test('a piece that cannot be placed at the top ends it', () => {
  const e = new Engine({ seed: 13 });
  for (let y = 0; y < C.ROWS; y++) for (let x = 0; x < 9; x++) e.grid.cells[y * 9 + x] = x === 8 ? 0 : 1;
  e.hardDrop();
  assert.equal(e.alive, false);
});

test('the level follows the rows when asked, and gravity speeds up with it', () => {
  const e = new Engine({ seed: 1, levelByLines: true, level: 1 });
  e.lines = 25;
  e.step(0.01);
  assert.equal(e.level, 3);
  assert.ok(e.gravity > new Engine({ seed: 1 }).gravity);
});

test('a shared board holds other players pieces as solid', () => {
  const cells = new Set(['4,5']);
  const e = new Engine({ seed: 2, blocked: (x, y) => cells.has(`${x},${y}`) });
  assert.equal(e.fitsAt(2, 0, 4, 5), false);
});
