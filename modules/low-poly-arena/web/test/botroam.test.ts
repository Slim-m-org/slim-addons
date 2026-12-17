import test from 'node:test';
import assert from 'node:assert/strict';
import { Host } from '../src/host.ts';
import { SIM_DT } from '../src/consts.ts';
import { worldOf } from '../src/maps.ts';
import { LEVEL_EASY, LEVEL_HARD, LEVEL_NORMAL } from '../src/botlevel.ts';

const BOTS_FILL = 2;

function lcg(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

interface Roam { longestStill: number; aboveGround: number; samples: number; zipSamples: number; kills: number }

// Bots alone on a map for a few simulated minutes; the longest time any living bot stayed within half a metre of one spot.
function roam(map: number, minutes: number, seed: number, level = LEVEL_NORMAL): Roam {
  const host = new Host(worldOf(map), { rnd: lcg(seed), bots: BOTS_FILL, level });
  // A duel map seats two, so a person who is moved around now and then gives its one bot somebody to hunt.
  if (worldOf(map).duel) {
    host.addHuman('p', 'Pat');
    const e = host.byPeer('p')!;
    host.handleState('p', { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: e.rc, sh: [] });
  }
  host.rebalanceBots();
  const anchor = new Map<number, { x: number; z: number; since: number; life: number }>();
  const out: Roam = { longestStill: 0, aboveGround: 0, samples: 0, zipSamples: 0, kills: 0 };
  const ground = worldOf(map).spawns.reduce((a, s) => Math.min(a, s.y), Infinity) + 1.5;
  const total = (minutes * 60) / SIM_DT;
  for (let i = 0; i < total; i++) {
    host.step(SIM_DT);
    const person = host.byPeer('p');
    if (person && i % 1200 === 0) {
      const spot = host.world.spawns[(i / 1200 + 3) % host.world.spawns.length];
      Object.assign(person.body, { x: spot.x, y: spot.y, z: spot.z });
    }
    if (i % 24 !== 0) continue;
    const now = i * SIM_DT;
    for (const e of host.ents.values()) {
      if (e.kind !== 1) continue;
      if (!e.alive) {
        anchor.delete(e.slot);
        continue;
      }
      out.samples++;
      if (e.body.y > ground + 1.5) out.aboveGround++;
      if (e.zip) out.zipSamples++;
      const a = anchor.get(e.slot);
      if (!a || Math.hypot(a.x - e.body.x, a.z - e.body.z) > 0.5 || e.zip) anchor.set(e.slot, { x: e.body.x, z: e.body.z, since: now, life: 0 });
      else out.longestStill = Math.max(out.longestStill, now - a.since);
    }
  }
  out.kills = [...host.ents.values()].reduce((n, e) => n + e.kills, 0);
  return out;
}

for (const [map, name] of [[0, 'Arena'], [1, 'Pine Ridge'], [2, 'Brine Works']] as const) {
  test(`bots on ${name} keep moving for several minutes`, () => {
    for (const seed of [3, 17]) {
      const r = roam(map, 4, seed);
      assert.ok(r.samples > 300, 'bots were alive');
      assert.ok(r.longestStill < 14, `a bot stayed put for ${r.longestStill.toFixed(1)} s (seed ${seed})`);
    }
  });
}

test('bots on Brine Works use the galleries and the top, and ride the cables', () => {
  let above = 0;
  let samples = 0;
  let zips = 0;
  for (const seed of [3, 17, 29]) {
    const r = roam(2, 4, seed);
    above += r.aboveGround;
    samples += r.samples;
    zips += r.zipSamples;
  }
  assert.ok(above / samples > 0.12, `only ${((100 * above) / samples).toFixed(1)}% of the time above the floor`);
  assert.ok(zips > 0, 'no bot ever rode a cable');
});

test('every difficulty plays on without getting stuck', () => {
  for (const level of [LEVEL_EASY, LEVEL_NORMAL, LEVEL_HARD]) {
    const r = roam(2, 2, 7, level);
    assert.ok(r.longestStill < 14, `level ${level}: stayed put ${r.longestStill.toFixed(1)} s`);
  }
});
