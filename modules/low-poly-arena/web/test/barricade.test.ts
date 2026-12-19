import assert from 'node:assert/strict';
import test from 'node:test';
import { barricade } from '../src/render/barricade.ts';
import { townsfolk } from '../src/render/townsfolk.ts';

for (const [sx, sz] of [[0.3, 9], [9, 0.3]]) {
  test(`a ${sx} by ${sz} barricade fills the box that stops a player and hardly leaves it`, () => {
    const g = barricade(sx, 2.4, sz, 3);
    g.computeBoundingBox();
    const b = g.boundingBox!;
    const size = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z];
    [sx, 2.4, sz].forEach((want, i) => assert.ok(size[i] >= want - 0.1 && size[i] <= want + 0.11, `side ${i}: ${size[i]} for ${want}`));
  });
}

test('a townsfolk face is two eyes with a gap, as wide as it must be to read far off', () => {
  for (const kind of [0, 1, 2, 3, 4, 5, 7]) {
    const eyes = townsfolk(kind).filter((p) => p.glow && p.joint === 'head');
    assert.ok(eyes.length >= 2 && eyes.length % 2 === 0, `kind ${kind} has ${eyes.length}`);
    assert.ok(eyes[1].box[0] - eyes[0].box[3] > 0, `kind ${kind} has no gap`);
  }
});
