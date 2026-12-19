import assert from 'node:assert/strict';
import { test } from 'node:test';
import { wheelGeometry } from '../src/render/wheel.ts';

function faces(sides: number): Array<{ n: number[]; c: number[] }> {
  const g = wheelGeometry(0.4, 0.36, sides, 0x111111, 0xcccccc);
  const p = g.getAttribute('position').array;
  const idx = g.getIndex()!.array;
  const out = [];
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]].map((k) => [p[k * 3], p[k * 3 + 1], p[k * 3 + 2]]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    out.push({ n: [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], c: [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3] });
  }
  return out;
}

test('every face of a wheel is wound to face away from its middle, so no side is see-through', () => {
  for (const f of faces(10)) {
    const out = f.n[0] * f.c[0] + f.n[1] * f.c[1] + f.n[2] * f.c[2];
    assert.ok(out > 0, `a face looks inward: ${JSON.stringify(f)}`);
  }
});

test('both sides of the wheel carry a tyre wall and a hub, so a turned wheel shows its rim from either side', () => {
  const fs = faces(10);
  const wall = (sign: number): number => fs.filter((f) => Math.sign(f.n[0]) === sign && Math.abs(f.n[0]) > Math.hypot(f.n[1], f.n[2])).length;
  assert.ok(wall(1) >= 20 && wall(-1) >= 20, `${wall(1)} ${wall(-1)}`);
});
