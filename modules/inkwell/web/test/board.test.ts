import assert from 'node:assert/strict';
import test from 'node:test';
import { Board, ELLIPSE, ELLIPSE_SOLID, FILL, LINE, PEN, RECT, RECT_SOLID, shapeCost, type Chunk } from '../src/board.ts';
import { INK_LEVELS } from '../src/consts.ts';
import { floodMask } from '../src/fill.ts';
import { erasedBy, touches } from '../src/hit.ts';
import { batchChunks, parseFromHost, parseToHost } from '../src/wire.ts';
import { hslToRgb, rgbToHsl } from '../src/util.ts';

const pen = (id: number, at: number, pts: number[], width = 0): Chunk => ({ id, kind: PEN, color: 0, width, at, pts });
const shape = (id: number, kind: number, pts: number[], width = 0): Chunk => ({ id, kind, color: 0xe5484d, width, at: 0, pts });

test('the board takes pen pieces in order and counts ink by length', () => {
  const b = new Board();
  assert.ok(b.apply(pen(1, 0, [0, 0, 100, 0])));
  assert.ok(b.apply(pen(1, 2, [100, 100])));
  assert.equal(b.items[0].pts.length, 6);
  assert.ok(Math.abs(b.spent - (4 + 200)) < 1e-6);
});

test('a repeated chunk adds nothing and a gap is refused', () => {
  const b = new Board();
  b.apply(pen(1, 0, [0, 0, 10, 0]));
  const before = b.spent;
  assert.ok(b.apply(pen(1, 0, [0, 0, 10, 0])));
  assert.equal(b.spent, before);
  assert.equal(b.apply(pen(1, 5, [20, 0])), false);
  assert.equal(b.apply(pen(2, 3, [20, 0])), false);
});

test('undo gives all the ink back, and redo takes it again', () => {
  const b = new Board();
  b.apply(pen(1, 0, [0, 0, 400, 0]));
  const spent = b.spent;
  assert.ok(spent > 0);
  assert.ok(b.undo());
  assert.equal(b.spent, 0);
  assert.ok(b.redo());
  assert.equal(b.spent, spent);
  assert.equal(b.redo(), false);
});

test('a new drawing after an undo drops what could have been redone', () => {
  const b = new Board();
  b.apply(pen(1, 0, [0, 0, 40, 0]));
  b.undo();
  b.apply(pen(2, 0, [0, 0, 40, 0]));
  assert.equal(b.redo(), false);
});

test('erasing returns the ink of what it removed, and undo brings it back in place', () => {
  const b = new Board();
  b.apply(pen(1, 0, [0, 0, 300, 0]));
  b.apply(shape(2, RECT, [10, 10, 200, 100]));
  b.apply(pen(3, 0, [0, 50, 300, 50]));
  const all = b.spent;
  const rect = b.items[1].cost;
  assert.ok(b.erase([2]));
  assert.ok(Math.abs(b.spent - (all - rect)) < 1e-6);
  assert.deepEqual(b.items.map((i) => i.id), [1, 3]);
  assert.ok(b.undo());
  assert.deepEqual(b.items.map((i) => i.id), [1, 2, 3]);
  assert.equal(b.erase([99]), false);
});

test('clear returns every bit of ink and can be undone', () => {
  const b = new Board();
  b.apply(pen(1, 0, [0, 0, 300, 0]));
  b.apply(shape(2, ELLIPSE, [10, 10, 200, 100]));
  assert.ok(b.clear());
  assert.equal(b.items.length, 0);
  assert.equal(b.spent, 0);
  assert.equal(b.clear(), false);
  assert.ok(b.undo());
  assert.equal(b.items.length, 2);
});

test('drawing stops when the ink is gone, and a shape that costs more than is left is refused', () => {
  const b = new Board();
  let id = 1;
  for (; id < 100 && b.inkLeft > 0; id++) {
    b.apply(pen(id, 0, [0, 0, 800, 0]));
    b.apply(pen(id, 2, [800, 0, 0, 0]));
  }
  assert.equal(b.inkLeft, 0);
  const n = b.items.length;
  assert.equal(b.apply(pen(500, 0, [1, 1, 2, 2])), false);
  assert.equal(b.items.length, n);
  const small = new Board();
  small.limit = 100;
  assert.equal(small.apply(shape(1, RECT_SOLID, [0, 0, 700, 500])), false);
  assert.ok(small.apply(shape(2, LINE, [0, 0, 20, 0])));
});

test('unlimited ink never runs out', () => {
  const b = new Board();
  b.setInk('unlimited');
  for (let i = 1; i < 60; i++) b.apply(shape(i, RECT_SOLID, [0, 0, 700, 500], 4));
  assert.equal(b.items.length, 59);
  assert.equal(b.inkFraction, 1);
  b.setInk('normal');
  assert.equal(b.limit, INK_LEVELS.normal);
});

test('shapes cost by size and brush, solid ones more, and a fill a fixed amount', () => {
  assert.ok(shapeCost(RECT, 0, [0, 0, 100, 100]) < shapeCost(RECT, 3, [0, 0, 100, 100]));
  assert.ok(shapeCost(RECT_SOLID, 0, [0, 0, 100, 100]) > shapeCost(RECT, 0, [0, 0, 100, 100]));
  assert.ok(shapeCost(ELLIPSE_SOLID, 1, [0, 0, 300, 200]) > shapeCost(ELLIPSE, 1, [0, 0, 300, 200]));
  assert.equal(shapeCost(FILL, 0, [5, 5]), shapeCost(FILL, 4, [90, 90]));
  assert.ok(Math.abs(shapeCost(LINE, 0, [0, 0, 30, 40]) - 50) < 1e-9);
});

test('a shape needs exactly its corners and a fill exactly one point', () => {
  const b = new Board();
  assert.equal(b.apply(shape(1, RECT, [0, 0, 10, 10, 20, 20])), false);
  assert.equal(b.apply(shape(1, FILL, [4, 4, 9, 9])), false);
  assert.equal(b.apply(shape(1, 9, [4, 4, 9, 9])), false);
  assert.equal(b.apply({ ...shape(1, FILL, [4, 4]), color: 0x1000000 }), false);
  assert.ok(b.apply(shape(1, FILL, [4, 4])));
  assert.ok(b.apply(shape(1, FILL, [4, 4])));
  assert.equal(b.items.length, 1);
});

test('bad numbers are refused', () => {
  const b = new Board();
  assert.equal(b.apply(pen(1, 0, [0, 0, 9999, 0])), false);
  assert.equal(b.apply(pen(1, 0, [0, 0, 1.5, 0])), false);
  assert.equal(b.apply({ ...pen(1, 0, [1, 1]), width: 7 }), false);
  assert.equal(b.apply(pen(1, 0, [1])), false);
});

test('a replay rebuilds the same picture, shapes and fills included, in frames that fit', () => {
  const a = new Board();
  const pts: number[] = [];
  for (let i = 0; i < 300; i++) pts.push((i * 7) % 800, (i * 3) % 600);
  for (let at = 0; at < 300; at += 100) a.apply(pen(1, at, pts.slice(at * 2, (at + 100) * 2)));
  a.apply(shape(2, RECT_SOLID, [5, 5, 90, 90]));
  a.apply(shape(3, FILL, [50, 50]));
  const b = new Board();
  for (const group of batchChunks(a.replay())) {
    const frame = JSON.stringify({ t: 'sb', c: group.map((c) => [c.id, c.kind, c.color, c.width, c.at, c.pts]) });
    assert.ok(frame.length < 3800);
    const parsed = parseFromHost(JSON.parse(frame));
    assert.equal(parsed?.t, 'sb');
    if (parsed?.t === 'sb') assert.ok(b.applyAll(parsed.c));
  }
  assert.deepEqual(b.items.map((s) => [s.kind, s.pts]), a.items.map((s) => [s.kind, s.pts]));
  assert.ok(Math.abs(b.spent - a.spent) < 1e-6);
});

test('a busy picture of small shapes replays in a few frames', () => {
  const a = new Board();
  a.setInk('unlimited');
  for (let i = 1; i <= 300; i++) a.apply(shape(i, i % 2 ? RECT : LINE, [i, i, i + 30, i + 20]));
  const frames = batchChunks(a.replay());
  assert.ok(frames.length <= 12, `${frames.length} frames`);
});

test('erase and redo messages are checked', () => {
  assert.deepEqual(parseToHost({ t: 'e', ids: [1, 2] }), { t: 'e', ids: [1, 2] });
  assert.equal(parseToHost({ t: 'e', ids: [] }), null);
  assert.equal(parseToHost({ t: 'e', ids: [1.5] }), null);
  assert.equal(parseToHost({ t: 'e', ids: Array.from({ length: 41 }, (_, i) => i) }), null);
  assert.deepEqual(parseToHost({ t: 'y' }), { t: 'y' });
  assert.equal(parseFromHost({ t: 'sb', c: [[1, 0, 0, 0, 0, [1]]] }), null);
});

test('the eraser touches what is under it, strokes before fills', () => {
  const b = new Board();
  b.apply(pen(1, 0, [100, 100, 300, 100]));
  b.apply(shape(2, RECT, [400, 400, 600, 500]));
  b.apply(shape(3, ELLIPSE_SOLID, [100, 300, 200, 400]));
  assert.ok(touches(b.items[0], 200, 104, 5));
  assert.ok(!touches(b.items[0], 200, 160, 5));
  assert.ok(touches(b.items[1], 400, 450, 3));
  assert.ok(!touches(b.items[1], 500, 450, 3));
  assert.ok(touches(b.items[2], 150, 350, 3));
  assert.deepEqual(erasedBy(b.items, [200, 100, 500, 400], 6), [1, 2]);
});

test('bucket fill covers the closed region and stops at the walls', () => {
  const w = 20;
  const h = 10;
  const img = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 0; y < h; y++) {
    const i = (y * w + 10) * 4;
    img[i] = img[i + 1] = img[i + 2] = 0;
  }
  const mask = floodMask(img, w, h, 2, 5);
  assert.equal(mask[5 * w + 2], 1);
  assert.equal(mask[5 * w + 8], 1);
  assert.equal(mask[5 * w + 12], 0);
  assert.equal(mask[5 * w + 15], 0);
});

test('custom colours convert both ways', () => {
  assert.equal(hslToRgb(0, 100, 50), 0xff0000);
  assert.equal(hslToRgb(120, 100, 50), 0x00ff00);
  assert.equal(hslToRgb(0, 0, 100), 0xffffff);
  const [hu, s, l] = rgbToHsl(0x3e63dd);
  assert.ok(Math.abs(hslToRgb(hu, s, l) - 0x3e63dd) < 0x030303);
});

test('a rubber cuts a pen stroke where it passes and gives back the ink of the cut away part', () => {
  const b = new Board();
  const pts = [100, 100, 200, 100, 300, 100, 400, 100, 500, 100];
  b.apply({ id: 1, kind: 0, color: 1, width: 1, at: 0, pts });
  const full = b.spent;
  assert.ok(b.rub(1, 12, [300, 100]));
  assert.ok(b.items.length === 2);
  assert.ok(b.spent < full);
  assert.ok(b.items.every((it) => it.pts.length >= 4));
  b.undo();
  assert.equal(b.items.length, 1);
  assert.equal(b.spent, full);
});

test('a rubber leaves shapes alone and passes of one gesture undo together', () => {
  const b = new Board();
  b.apply({ id: 1, kind: 2, color: 1, width: 1, at: 0, pts: [100, 100, 300, 300] });
  assert.equal(b.rub(1, 12, [100, 100]), false);
  b.apply({ id: 2, kind: 0, color: 1, width: 1, at: 0, pts: [100, 500, 400, 500, 700, 500] });
  assert.ok(b.rub(7, 10, [200, 500]));
  assert.ok(b.rub(7, 10, [600, 500]));
  assert.equal(b.items.filter((it) => it.kind === 0).length, 3);
  b.undo();
  assert.equal(b.items.filter((it) => it.kind === 0).length, 1);
});

test('a rub outside the sheet or too big is refused', () => {
  const b = new Board();
  b.apply({ id: 1, kind: 0, color: 1, width: 1, at: 0, pts: [100, 100, 200, 100] });
  assert.equal(b.rub(1, 500, [100, 100]), false);
  assert.equal(b.rub(1, 10, [5000, 100]), false);
  assert.equal(b.rub(1, 10, []), false);
});
