import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeLayout } from '../src/layout.ts';
import type { Layout, Rect } from '../src/layout.ts';

const sizes: Array<[number, number]> = [[1920, 1080], [1280, 720], [1024, 768], [768, 1024], [390, 844], [360, 640], [844, 390], [667, 375]];

const inside = (r: Rect, w: number, h: number): boolean => r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= w + 0.5 && r.y + r.h <= h + 0.5;
const apart = (a: Rect, b: Rect): boolean => a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5;

function boxes(l: Layout): Rect[] {
  return [l.board, l.hold, l.next, ...l.minis];
}

for (const [w, h] of sizes) {
  for (const n of [0, 1, 3, 7]) {
    for (const touch of [false, true]) {
      test(`${w}x${h} with ${n} others${touch ? ' by touch' : ''}: everything fits and nothing overlaps`, () => {
        const l = computeLayout({ w, h, opponents: n, cols: 9, touch });
        for (const b of boxes(l)) assert.ok(inside(b, w, h), `outside the screen: ${JSON.stringify(b)}`);
        const all = boxes(l);
        for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) assert.ok(apart(all[a], all[b]), `overlap ${a} ${b}: ${JSON.stringify(all[a])} ${JSON.stringify(all[b])}`);
        assert.equal(l.minis.length, n);
        assert.ok(l.board.cell >= 8, `own board cell ${l.board.cell}`);
        if (l.pad === 'bottom' && l.shape === 'tall') for (const b of all) assert.ok(b.y + b.h <= l.padRect.y + 0.5, 'under the buttons');
      });
    }
  }
}

test('opponent boards stay readable on a phone in portrait with seven of them', () => {
  const l = computeLayout({ w: 390, h: 844, opponents: 7, cols: 9, touch: true });
  assert.ok(l.minis[0].cell >= 4, `cell ${l.minis[0].cell}`);
});

test('a wide co-op board shrinks the cell to fit', () => {
  const l = computeLayout({ w: 390, h: 844, opponents: 0, cols: 24, touch: true });
  assert.ok(l.board.w + l.hold.w + l.next.w <= 390);
});

const centreY = (rs: Rect[]): number => (Math.min(...rs.map((r) => r.y)) + Math.max(...rs.map((r) => r.y + r.h))) / 2;

for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 768]] as Array<[number, number]>) {
  for (let n = 2; n <= 7; n++) {
    test(`${w}x${h} with ${n} rivals: the two sides hold ${Math.ceil(n / 2)} and ${Math.floor(n / 2)}, in one cell size, each block centred`, () => {
      const l = computeLayout({ w, h, opponents: n, cols: 9, touch: false });
      const mid = l.board.x + l.board.w / 2;
      const left = l.minis.filter((b) => b.x + b.w / 2 < mid);
      const right = l.minis.filter((b) => b.x + b.w / 2 >= mid);
      assert.equal(left.length, Math.ceil(n / 2));
      assert.equal(right.length, Math.floor(n / 2));
      assert.equal(new Set(l.minis.map((b) => b.cell)).size, 1);
      const area = (TOP: number): number => (TOP + (h - 10)) / 2;
      for (const side of [left, right]) if (side.length > 0) assert.ok(Math.abs(centreY(side) - area(46)) < 24, `a side is off centre: ${centreY(side)}`);
    });
  }
}

test('one rival sits beside the own board, the two centred together', () => {
  const l = computeLayout({ w: 1280, h: 720, opponents: 1, cols: 9, touch: false });
  const used = [l.hold, l.board, l.next, l.minis[0]];
  const left = Math.min(...used.map((r) => r.x));
  const right = Math.max(...used.map((r) => r.x + r.w));
  assert.ok(Math.abs(left - (1280 - right)) < 4, `margins ${left} and ${1280 - right}`);
});

test('a portrait phone gives the board the room and leaves no hole above the buttons', () => {
  const l = computeLayout({ w: 390, h: 844, opponents: 5, cols: 9, touch: true });
  assert.ok(l.board.cell >= 21, `cell ${l.board.cell}`);
  assert.ok(l.board.y >= 56, 'the header buttons clear the board');
  const lowest = Math.max(...l.minis.map((b) => b.y + b.h));
  assert.ok(l.padRect.y - lowest <= 60, `gap above the buttons ${l.padRect.y - lowest}`);
  assert.ok(l.padRect.h >= 52 + 72, 'room for two rows of buttons');
});

test('a landscape phone fills the space beside the board and keeps clear of the buttons', () => {
  const l = computeLayout({ w: 844, h: 390, opponents: 5, cols: 9, touch: true });
  assert.ok(l.minis[0].cell >= 8, `cell ${l.minis[0].cell}`);
  const rail = 156;
  for (const b of l.minis) if (b.y + b.h > 390 - 164) assert.ok(b.x + b.w <= 844 - rail, 'a board runs into the right-hand buttons');
});
