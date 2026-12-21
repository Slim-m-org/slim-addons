import test from 'node:test';
import assert from 'node:assert/strict';
import { allMaps, freshWorld, HASH_PARTS, worldHashes } from './fixtures.ts';

// Guards what host and pages must agree on (collision, spawns, pickups, ziplines, gates, terrain, thickets, sites, survival layouts; not colour or nav tuning): a failure is wire-visible, so bump the protocol or accept it, then update the table.
const PINNED: Record<number, Record<string, string>> = {
  0: { rules: '7725e13bf3bd', boxes: '14a657e3086c', ramps: '83b53dfd1062', spawns: '02ce69fe8ebe', pickups: 'e7b851d9784c', ziplines: '0d1befc96a24', gates: '74234e98afe7', terrain: 'e3b0c44298fc', thickets: 'e3b0c44298fc', objectives: '28daa2b2523e', layout: 'e3b0c44298fc' },
  1: { rules: '01a9472e78cd', boxes: '00486344a519', ramps: 'b7f538407dcb', spawns: '0a4d353e68ce', pickups: '12d57524e304', ziplines: 'e3b0c44298fc', gates: '74234e98afe7', terrain: 'caee1acd504f', thickets: 'b81670196bdb', objectives: '28daa2b2523e', layout: 'e3b0c44298fc' },
  2: { rules: 'a78aa307195e', boxes: 'b246f9484476', ramps: '93d837aa2be9', spawns: 'e0d15ca76d78', pickups: 'd4a66ff2c00e', ziplines: 'baf2fc1a408e', gates: '74234e98afe7', terrain: 'e3b0c44298fc', thickets: 'e3b0c44298fc', objectives: '28daa2b2523e', layout: 'e3b0c44298fc' },
  3: { rules: '4a91bef70a1f', boxes: '2d45e62c6443', ramps: '6fe05cd2914d', spawns: '32875ff43a02', pickups: 'e3b0c44298fc', ziplines: 'e3b0c44298fc', gates: 'f9610ea16136', terrain: 'e3b0c44298fc', thickets: 'e3b0c44298fc', objectives: '48ec48294324', layout: 'a66973c2c061' },
  4: { rules: '0ea75fa71177', boxes: 'a0965d5d5b56', ramps: 'e83ffd8abf0b', spawns: '60cd0958c0f6', pickups: 'e3b0c44298fc', ziplines: 'e3b0c44298fc', gates: '4a0bf8e19f48', terrain: 'e3b0c44298fc', thickets: 'e3b0c44298fc', objectives: '613902fcc8e1', layout: 'ab087b2f62e2' },
  5: { rules: 'e952ceac41a2', boxes: '4c5c9c7f60d8', ramps: 'e3b0c44298fc', spawns: 'b0fdd5b1f31d', pickups: 'e3b0c44298fc', ziplines: 'e3b0c44298fc', gates: '74234e98afe7', terrain: 'e3b0c44298fc', thickets: 'e3b0c44298fc', objectives: '27d3740ec5b4', layout: 'e3b0c44298fc' },
  6: { rules: '26f6b4a475b2', boxes: 'e28a6eaab6ad', ramps: '21c3b1d977d5', spawns: '91bacf0ba4df', pickups: 'e3b0c44298fc', ziplines: 'e3b0c44298fc', gates: '74234e98afe7', terrain: 'e3b0c44298fc', thickets: 'e3b0c44298fc', objectives: '57b1cc3d8722', layout: 'e3b0c44298fc' },
};

for (const d of allMaps()) {
  test(`map ${d.id} keeps the geometry and gameplay data that host and pages share`, () => {
    const got = worldHashes(freshWorld(d.id), d);
    const want = PINNED[d.id];
    if (!want) assert.fail(`map ${d.id} is not pinned yet: ${JSON.stringify(got)}`);
    for (const part of HASH_PARTS) assert.equal(got[part], want[part], `map ${d.id} ${part} changed: it is a wire-visible change`);
  });
}

test('a hash is repeatable and sees a moved box, without touching the shared world', () => {
  const d = allMaps()[5];
  const a = worldHashes(freshWorld(5), d);
  assert.deepEqual(worldHashes(freshWorld(5), d), a);
  const w = freshWorld(5);
  const moved = { ...w, boxes: w.boxes.map((b, i) => (i === 0 ? { ...b, x1: b.x1 + 0.001 } : b)) };
  assert.notEqual(worldHashes(moved, d).boxes, a.boxes);
  assert.deepEqual(worldHashes(freshWorld(5), d), a);
});

test('a recolour does not move the hash, and terrain and thickets are covered', () => {
  const w = freshWorld(1);
  const a = worldHashes(w, allMaps()[1]);
  const painted = { ...w, boxes: w.boxes.map((b) => ({ ...b, color: b.color ^ 0xffffff })) };
  assert.deepEqual(worldHashes(painted, allMaps()[1]), a);
  assert.notEqual(a.terrain, worldHashes(freshWorld(0), allMaps()[0]).terrain);
  assert.notEqual(a.thickets, worldHashes(freshWorld(0), allMaps()[0]).thickets);
});
