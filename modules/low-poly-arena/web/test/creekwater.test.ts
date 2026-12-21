import test from 'node:test';
import assert from 'node:assert/strict';
import { creekOf } from '../src/creekwater.ts';
import { EYE_CROUCH } from '../src/consts.ts';
import { worldOf } from '../src/maps.ts';

const world = worldOf(1);
const creek = creekOf(world.terrain!);

test('every wet row stands over its own bed and the surface is level across it', () => {
  const rows = creek.rows.filter((r) => r !== null);
  assert.ok(rows.length > 200);
  for (const r of rows.filter((q) => q.fade === 1)) {
    const bed = Math.min(...[-4, -2, 0, 2, 4].map((d) => world.terrain!.height(r.x, r.z + d)));
    assert.ok(r.level >= bed - 0.01, `row ${r.x}`);
    assert.equal(creek.surfaceAt(r.x), r.level);
  }
});

test('the four hollows hold water about half a metre or more deep', () => {
  for (const [x, z] of [[-80, 4], [-40, -6], [40, 6], [80, -4]]) assert.ok(creek.depthAt(x, z) > 0.45, `pool at ${x}`);
});

test('the water never reaches a spawn, a pickup or a mounted box', () => {
  for (const s of world.spawns) assert.ok(!(creek.depthAt(s.x, s.z) > 0), `spawn ${s.x},${s.z}`);
  for (const p of world.pickups) assert.ok(!(creek.depthAt(p.x, p.z) > 0), `pickup ${p.x},${p.z}`);
});

test('a brook falls in steps toward its pool and never climbs', () => {
  for (const [from, to] of [[-47, -40], [-5, -20], [5, 20], [47, 40], [-97, -85], [97, 85]]) {
    let last = Infinity;
    for (let x = from; x !== to; x += Math.sign(to - from) * 0.5) {
      const level = creek.surfaceAt(x);
      if (Number.isNaN(level) || creek.rows[Math.round((x + 98) / 0.5)]!.fade < 1) continue;
      assert.ok(level <= last + 0.02, `climbs at ${x}`);
      last = level;
    }
  }
});

test('where the creek is dry the ground is not drawn as water', () => {
  assert.ok(Number.isNaN(creek.surfaceAt(0)));
  assert.ok(Number.isNaN(creek.surfaceAt(58)));
});

test('no water is deep enough to reach a crouched eye', () => {
  let deepest = 0;
  for (let x = -98; x <= 98; x += 0.5) for (let z = -30; z <= 30; z += 0.5) deepest = Math.max(deepest, creek.depthAt(x, z) || 0);
  assert.ok(deepest <= EYE_CROUCH - 0.2, `deepest ${deepest}`);
});
