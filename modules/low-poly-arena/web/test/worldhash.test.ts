import test from 'node:test';
import assert from 'node:assert/strict';
import { HASH_PARTS, freshWorld, worldHashes } from './fixtures.ts';

// Collision, spawns, pickups, ziplines and gates are shared by host and every page, so a change here desyncs a room that runs old and new builds.
// If a change is on purpose, bump the protocol or accept the mismatch knowingly, then update the table below.
const PINNED: Record<number, Record<string, string>> = {
  0: { rules: '000185fc95bf', boxes: 'b3fa83bc2717', ramps: '42978aac6f13', spawns: '02ce69fe8ebe', pickups: 'e7b851d9784c', ziplines: '0d1befc96a24', gates: '74234e98afe7' },
  1: { rules: '1b60e560b880', boxes: 'cf2cc03a766d', ramps: 'd9627df36b06', spawns: '0a4d353e68ce', pickups: '248cfc0b44b7', ziplines: 'e3b0c44298fc', gates: '74234e98afe7' },
  2: { rules: 'cc036f1240c9', boxes: '77bde4289942', ramps: '89697952bad4', spawns: 'e0d15ca76d78', pickups: 'd4a66ff2c00e', ziplines: 'baf2fc1a408e', gates: '74234e98afe7' },
  3: { rules: '7e55d6ab697a', boxes: '660d80c322d7', ramps: 'a935a3c56a49', spawns: '32875ff43a02', pickups: 'e3b0c44298fc', ziplines: 'e3b0c44298fc', gates: 'f7ae5c376a83' },
  4: { rules: '0c866a5c590c', boxes: '53cd0bf465b5', ramps: '3d8db653ddb7', spawns: '60cd0958c0f6', pickups: 'e3b0c44298fc', ziplines: 'e3b0c44298fc', gates: 'd0ed87e19ae9' },
  5: { rules: '042a59a4d5e7', boxes: 'da938ab0b287', ramps: 'e3b0c44298fc', spawns: 'b0fdd5b1f31d', pickups: 'e3b0c44298fc', ziplines: 'e3b0c44298fc', gates: '74234e98afe7' },
};

for (const id of [0, 1, 2, 3, 4, 5]) {
  test(`map ${id} keeps its geometry, spawns, pickups, ziplines and gates`, () => {
    const got = worldHashes(freshWorld(id));
    const want = PINNED[id];
    if (!want) assert.fail(JSON.stringify(got));
    for (const part of HASH_PARTS) assert.equal(got[part], want[part], `map ${id} ${part} changed: it is a wire-visible change`);
  });
}

test('a hash is repeatable and sees a moved box', () => {
  const a = worldHashes(freshWorld(5));
  assert.deepEqual(worldHashes(freshWorld(5)), a);
  const w = freshWorld(5);
  w.boxes[0] = { ...w.boxes[0], x1: w.boxes[0].x1 + 0.001 };
  assert.notEqual(worldHashes(w).boxes, a.boxes);
});
