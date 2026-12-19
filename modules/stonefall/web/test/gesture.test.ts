import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flickOf, quickest } from '../src/gesture.ts';
import type { Sample } from '../src/gesture.ts';

const CELL = 20;

// A drag of `total` pixels in `steps` equal events `gap` ms apart, then `pause` ms before the finger lifts.
function drag(total: number, steps: number, gap: number, pause: number): { trail: Sample[]; now: number } {
  const trail: Sample[] = [];
  for (let i = 0; i <= steps; i++) trail.push({ t: i * gap, y: (total * i) / steps });
  return { trail, now: steps * gap + pause };
}

for (const gap of [8, 16, 60]) {
  test(`a quick flick down with events ${gap} ms apart is a hard drop, even after a pause before the lift`, () => {
    for (const pause of [0, 40, 90]) {
      const { trail, now } = drag(140, 3, gap, pause);
      const f = flickOf(140, 4, CELL, quickest(trail, now));
      if (gap * 3 + pause <= 260) assert.equal(f, 'hard', `gap ${gap} pause ${pause}`);
    }
  });

  test(`a slow pull with events ${gap} ms apart is never a flick`, () => {
    const steps = Math.ceil(1400 / gap);
    const { trail, now } = drag(140, steps, gap, 0);
    assert.equal(flickOf(140, 4, CELL, quickest(trail, now)), null);
  });

  test(`a quick flick up with events ${gap} ms apart is a hold`, () => {
    const { trail, now } = drag(-120, 3, gap, 30);
    assert.equal(flickOf(-120, 2, CELL, quickest(trail, now)), 'hold');
  });
}

test('a fast move that is too short is not a flick', () => {
  const { trail, now } = drag(30, 3, 8, 0);
  assert.equal(flickOf(30, 0, CELL, quickest(trail, now)), null);
});

test('a diagonal swipe is not a flick', () => {
  const { trail, now } = drag(120, 3, 16, 0);
  assert.equal(flickOf(120, 110, CELL, quickest(trail, now)), null);
});
