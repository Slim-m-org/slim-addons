import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MODES } from '../src/modes.ts';
import { svOf, type SurvivalGame } from '../src/survival/game.ts';
import { stepFoe, makeFoe, type FoeCtx } from '../src/survival/foeai.ts';
import { FROSTLINE_MAP, OPENINGS, SPAWN_FOCUS, SQUARE_MAP, activateLayout, insideOf, spawnSpots } from '../src/survival/layout.ts';
import { FOES, KIND_BOSS, KIND_COMMON, KIND_CRAWLER, RISE_S, ST_CHASE, ST_RISE, ST_STAGGER, ST_WALK, ST_WINDUP, riseOf, sinkOf } from '../src/survival/foes.ts';
import { MIN_FROM_PLAYER, hiddenSpots, riseFoe } from '../src/survival/groundspawn.ts';
import { hitFoe } from '../src/survival/foehit.ts';
import { PHASE_PREP } from '../src/survival/pack.ts';
import { nodeAt, stationNav } from '../src/survival/nav.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { buildStation } from '../src/survival/map.ts';
import { FakeRoom } from './room.ts';

const MAPS = [SQUARE_MAP, FROSTLINE_MAP];

function stationOn(map: number) {
  activateLayout(map);
  const nav = stationNav();
  const built = buildStation({ open: true });
  return { nav, world: built.foeView ?? built };
}

for (const map of MAPS) {
  test(`map ${map}: every spot a foe rises at is outside its opening, out on the walking graph, and leads in through that opening`, () => {
    const { nav } = stationOn(map);
    for (const op of OPENINGS) {
      const wall = Math.hypot(op.x - SPAWN_FOCUS[0], op.z - SPAWN_FOCUS[1]);
      const through = nodeAt(nav, insideOf(op, 1.5)[0], insideOf(op, 1.5)[1], 0);
      for (const [x, z] of spawnSpots(op)) {
        assert.ok(Math.hypot(x - SPAWN_FOCUS[0], z - SPAWN_FOCUS[1]) > wall, `opening ${op.id}: spot ${x},${z} is not outside`);
        assert.ok((x - op.x) * op.dx + (z - op.z) * op.dz < -2, `opening ${op.id}: spot is not on the outer side`);
        const at = nodeAt(nav, x, z, 0);
        assert.ok(at >= 0 && through >= 0, `opening ${op.id}: no node at the spot or inside`);
      }
    }
  });

  test(`map ${map}: a spot nobody can see is preferred, and every spot is used when all are seen`, () => {
    const { world } = stationOn(map);
    const op = OPENINGS[0];
    const spots = spawnSpots(op);
    const wall = { slot: 0, x: op.x, y: 0, z: op.z };
    const all = hiddenSpots(world, spots, [], 0);
    assert.equal(all.length, spots.length);
    const picked = hiddenSpots(world, spots, [wall], 0);
    assert.ok(picked.length >= 1 && picked.every((p) => spots.includes(p)));
  });
}

test('a foe rising cannot be hurt by and cannot hurt, comes out on time, and goes on as it was told to', () => {
  const f = makeFoe(1, KIND_COMMON, 0, 0, 100, 1, 0, 1);
  Object.assign(f, { state: ST_RISE, t: 0, was: ST_CHASE });
  const struck: number[] = [];
  const ctx = { targets: [{ slot: 0, x: 0.5, y: 0, z: 0.5 }], foes: [f], strike: () => struck.push(1), hurtAt: () => struck.push(1), boards: [], rnd: Math.random } as unknown as FoeCtx;
  let was = -1;
  for (let t = 0; t < RISE_S - 0.1; t += 0.05) {
    stepFoe(f, 0.05, ctx);
    was = f.state;
    assert.equal(f.state, ST_RISE, `out after ${t.toFixed(2)} s`);
  }
  assert.equal(was, ST_RISE);
  assert.equal(struck.length, 0);
  for (let t = 0; t < 0.3 && f.state === ST_RISE; t += 0.05) stepFoe(f, 0.05, ctx);
  assert.equal(f.state, ST_CHASE);
});

test('a hit that would rock a foe does not pull it out of the ground', async () => {
  const { runFlinch } = await import('../src/survival/gamesteps.ts');
  const f = makeFoe(1, KIND_COMMON, 0, 0, 100, 1, 0, 1);
  Object.assign(f, { state: ST_RISE, t: 1, was: ST_WALK });
  runFlinch(f, 90);
  assert.equal(f.state, ST_RISE);
  assert.notEqual(f.state, ST_STAGGER);
});

test('a shot meets only what is above the ground: nothing of a foe that is buried, all of it once it is out', () => {
  const kind = KIND_COMMON;
  const pose = (rise: number) => ({ x: 0, y: 0, z: 0, yaw: 0, state: ST_RISE, rise });
  const head = FOES[kind].height - 0.15;
  assert.equal(hitFoe(0, head, 3, 0, 0, -1, kind, pose(0.05)), null);
  assert.ok(hitFoe(0, 1.2, 3, 0, 0, -1, kind, pose(1)) !== null);
  assert.equal(hitFoe(0, 1.2, 3, 0, 0, -1, kind, pose(0.05)), null);
  assert.ok(sinkOf(kind, 0) > FOES[kind].height * 0.9 && sinkOf(kind, 1) === 0);
  assert.equal(riseOf(RISE_S / 2), 0.5);
});

test('the kinds that have their own way in do not rise from the ground', () => {
  for (const kind of [KIND_BOSS, KIND_CRAWLER]) {
    const game = { spawnFoe: (k: number) => ({ kind: k, state: ST_WALK }), rnd: () => 0 } as unknown as SurvivalGame;
    assert.equal(riseFoe(game, kind)?.state, ST_WALK);
  }
});

// A night on the real host with two pages, to watch the rise as the pages are shown it.
function night(map: number) {
  const room = new FakeRoom();
  const pages = ['p0', 'p1'].map((name) => room.join(name, false, undefined, `m-${name}`));
  for (const m of pages) m.session.playing = true;
  const run = (secs: number): void => { for (let i = 0; i < secs * 60; i++) room.step(1 / 60); };
  const game = (): SurvivalGame => svOf(room.host().session.host!);
  run(2);
  room.choose({ mode: MODES.indexOf(SURVIVAL), map });
  run(3);
  return { room, pages, run, game };
}

for (const map of MAPS) {
  test(`map ${map}: a night's foes all rise outside a window, far enough from the players, and the pages show what the host has`, () => {
    const { room, pages, game } = night(map);
    const g = game();
    const hitBy: number[] = [];
    g.hurt = (_slot, _dmg, by) => { hitBy.push((by as unknown as { state: number }).state); };
    g.breakMs = 1;
    const seen = new Map<number, { near: number }>();
    const met = new Set<number>();
    const firsts: number[] = [];
    let late: ReturnType<FakeRoom['join']> | null = null;
    const shown = new Map<string, number>();
    let compared = 0;
    let joined = 0;
    for (let i = 0; i < 60 * 150 && (compared < 40 || seen.size < 8); i++) {
      if (g.phase === PHASE_PREP) g.breakMs = 1;
      room.step(1 / 60);
      for (const f of g.foes) {
        if (!met.has(f.seq) && f.kind !== KIND_CRAWLER && f.kind !== KIND_BOSS) {
          met.add(f.seq);
          firsts.push(f.state);
        }
        if (f.state === ST_RISE && !seen.has(f.id)) {
          const near = Math.min(...g.targets().map((t) => Math.hypot(t.x - f.body.x, t.z - f.body.z)));
          seen.set(f.id, { near });
        }
      }
      const rising = g.foes.filter((f) => f.state === ST_RISE && f.t > 0.6 && f.t < RISE_S - 0.4);
      if (rising.length && !late && i > 60 * 8) {
        late = room.join('late', false, undefined, 'm-late');
        late.session.playing = true;
        joined = i;
      }
      if (i % 12 === 0) {
        for (const m of late && i > joined + 60 ? [...pages, late] : pages) {
          const wire = m.session.sv.lastFoes();
          for (const f of rising) {
            const rec = wire.find((q) => q.id === f.id);
            if (!rec) continue;
            assert.equal(rec.state, ST_RISE, `${m.name} is told foe ${f.id} is in state ${rec.state}`);
            assert.ok(Math.abs(rec.ph - Math.min(15, Math.floor(riseOf(f.t) * 16))) <= 1, `${m.name} is told ${rec.ph} sixteenths and the host is at ${riseOf(f.t) * 16}`);
            const v = m.session.foes().find((q) => q.id === f.id);
            const key = `${m.name}.${f.id}.${f.seq}`;
            if (v) {
              assert.ok((v.rise ?? 1) >= (shown.get(key) ?? 0) - 1e-9, `${m.name} saw foe ${f.id} sink back into the ground`);
              shown.set(key, v.rise ?? 1);
            }
            compared++;
          }
        }
      }
    }
    assert.ok(seen.size >= 6, `${seen.size} foes rose`);
    for (const s of seen.values()) assert.ok(s.near >= MIN_FROM_PLAYER, `rose ${s.near.toFixed(1)} m from a player`);
    assert.deepEqual(firsts.filter((st) => st !== ST_RISE), [], 'a foe was first seen on its feet outside');
    assert.ok(compared > 0, 'the pages were compared with the host');
    assert.ok(late !== null, 'somebody joined while one was rising');
    assert.ok(!hitBy.includes(ST_RISE), 'a foe still rising hurt somebody');
  });
}
