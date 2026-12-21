import test from 'node:test';
import assert from 'node:assert/strict';
import { render, SOUNDS, takesOf } from '../src/sound/bank.ts';
import { room } from '../src/sound/synth.ts';
import { surfaceAt } from '../src/surfaces.ts';
import { creekZ } from '../src/creek.ts';
import { creekOf } from '../src/creekwater.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { worldOf } from '../src/maps.ts';

const RATE = 48000;
const LOOPS = ['wind', 'creek', 'hum', 'zipLoop', 'gust'];

test('every sound is finite, uses its range, does not clip and ends in silence', () => {
  for (const name of SOUNDS) {
    for (let take = 0; take < Math.min(2, takesOf(name)); take++) {
      const d = render(name, RATE, mulberry32(take + 1));
      let top = 0;
      let mean = 0;
      for (const v of d) {
        assert.ok(Number.isFinite(v), `${name} has a bad sample`);
        top = Math.max(top, Math.abs(v));
        mean += v;
      }
      assert.ok(top > 0.4 && top <= 1, `${name} peaks at ${top}`);
      assert.ok(Math.abs(mean / d.length) < 0.02, `${name} is off centre by ${mean / d.length}`);
      if (LOOPS.includes(name)) assert.ok(Math.abs(d[0] - d[d.length - 1]) < 0.12, `${name} clicks where it repeats`);
      else assert.ok(Math.abs(d[d.length - 1]) < 0.001 && Math.abs(d[0]) < 0.001, `${name} does not start and end at rest`);
    }
  }
});

test('the room echo dies away', () => {
  const [l] = room(RATE, 1.3, [[0.02, 0.7]], 0.2, mulberry32(1));
  const level = (from: number): number => Math.sqrt(l.slice(from, from + 4800).reduce((s, v) => s + v * v, 0) / 4800);
  assert.ok(level(0) > level(24000) * 3 && level(24000) > level(52000) * 2);
});

test('the ground under foot is told apart', () => {
  const arena = worldOf(0);
  assert.equal(surfaceAt(arena, 11, -0.01, 3), 'stone');
  assert.equal(surfaceAt(arena, 4, 3.19, 1.9), 'metal');
  const crate = arena.boxes.find((b) => b.color === 0xd9823b)!;
  assert.equal(surfaceAt(arena, (crate.x0 + crate.x1) / 2, crate.y1 - 0.01, (crate.z0 + crate.z1) / 2), 'wood');
  const forest = worldOf(1);
  const t = forest.forest!.trees.find((x) => Math.abs(x.x) < 90 && Math.abs(x.z) < 90)!;
  assert.equal(surfaceAt(forest, t.x + t.r, t.y + 2, t.z), 'wood');
  const r = forest.forest!.rocks[0];
  assert.equal(surfaceAt(forest, r.x, r.y + r.h, r.z), 'stone');
  const spot = Array.from({ length: 60 }, (_, k) => creekZ(-40) - 10 + k / 3).find((z) => creekOf(forest.terrain!).depthAt(-40, z) > 0.3)!;
  const pond = [-40, spot];
  assert.equal(surfaceAt(forest, pond[0], forest.terrain!.height(pond[0], pond[1]) - 0.01, pond[1]), 'water');
  assert.equal(surfaceAt(forest, 0, forest.terrain!.height(0, 0) - 0.01, 0), 'earth');
});
