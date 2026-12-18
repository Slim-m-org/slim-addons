import test from 'node:test';
import assert from 'node:assert/strict';
import { MIN_PIXELS, pixelAt, ribbon, type View } from '../src/render/tracer.ts';

const view: View = { x: 0, y: 1.7, z: 0, fovDeg: 75, tall: 720 };
const mid = (c: number[], a: number, b: number): number[] => [0, 1, 2].map((i) => (c[a * 3 + i] + c[b * 3 + i]) / 2);
const gap = (c: number[], a: number, b: number): number => Math.hypot(c[a * 3] - c[b * 3], c[a * 3 + 1] - c[b * 3 + 1], c[a * 3 + 2] - c[b * 3 + 2]);

test('a trail runs from the muzzle to the exact end of the shot', () => {
  const from = [0.3, 1.5, -0.8];
  const to = [40, 12, -230];
  const c = ribbon(from, to, view);
  for (const [i, p] of [from, to].entries()) mid(c, i * 2, i * 2 + 1).forEach((v, k) => assert.ok(Math.abs(v - p[k]) < 1e-9));
});

test('it stays at least a pixel and a half wide at 250 m, where a fixed 2 cm beam is far under a pixel', () => {
  const c = ribbon([0.3, 1.5, -0.8], [10, 5, -250], view);
  const far = gap(c, 2, 3) / pixelAt(view, Math.hypot(10, 5 - 1.7, 250));
  assert.ok(far >= MIN_PIXELS - 1e-6, `${far.toFixed(2)} px at the far end`);
  assert.ok(0.02 / pixelAt(view, 250) < 1, 'the old 2 cm beam would be under a pixel there');
});

test('it does not swell to a fat bar near the camera', () => {
  const c = ribbon([0.3, 1.5, -0.8], [0, 2, -100], view);
  assert.ok(gap(c, 0, 1) < 0.05, `${gap(c, 0, 1)} m near the muzzle`);
});

test('a trail seen end on still has a width', () => {
  const c = ribbon([0, 1.7, -1], [0, 1.7, -300], view);
  assert.ok(gap(c, 2, 3) > 0.1 && gap(c, 0, 1) > 0);
});
