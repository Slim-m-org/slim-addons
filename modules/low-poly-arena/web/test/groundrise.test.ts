import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MODES } from '../src/modes.ts';
import { overlapping } from '../src/physics.ts';
import { svOf, type SurvivalGame } from '../src/survival/game.ts';
import { stepFoe, makeFoe, type FoeCtx } from '../src/survival/foeai.ts';
import { FROSTLINE_MAP, SQUARE_MAP, activateLayout } from '../src/survival/layout.ts';
import { FOES, KIND_BOSS, KIND_COMMON, KIND_CRAWLER, RISE_S, ST_CHASE, ST_RISE, ST_STAGGER, ST_WALK, ST_WINDUP, riseOf, sinkOf } from '../src/survival/foes.ts';
import { MIN_FROM_PLAYER, MIN_FROM_PLAYER_AT_WINDOW, MAX_FROM_PLAYER, groundSpots, pickGround, riseFoe } from '../src/survival/groundspawn.ts';
import { hitFoe } from '../src/survival/foehit.ts';
import { PHASE_PREP } from '../src/survival/pack.ts';
import { stationNav } from '../src/survival/nav.ts';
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

// The walking graph's biggest island, which is where the players are.
function mainland(nav: ReturnType<typeof stationNav>): Set<number> {
  const seen = new Set<number>();
  let best = new Set<number>();
  nav.nodes.forEach((_, start) => {
    if (seen.has(start)) return;
    const part = new Set<number>([start]);
    const todo = [start];
    while (todo.length) {
      const at = todo.pop() as number;
      for (const j of nav.nodes[at].links) if (!part.has(j)) (part.add(j), todo.push(j));
    }
    part.forEach((i) => seen.add(i));
    if (part.size > best.size) best = part;
  });
  return best;
}

for (const map of MAPS) {
  test(`map ${map}: every place a foe may rise stands in the open, clear of solids and of every way in, and joins the town`, () => {
    const { nav, world } = stationOn(map);
    const spots = groundSpots(nav, world);
    assert.ok(spots.length > 30, `${spots.length} spots`);
    const land = mainland(nav);
    for (const i of spots) {
      const n = nav.nodes[i];
      assert.ok(n.y <= 0.6 && !n.low, `node ${i} is not on the ground`);
      assert.ok(!overlapping(world, n.x, n.y + 0.31, n.z, 1.5), `node ${i} is inside something`);
      assert.ok(land.has(i), `node ${i} is cut off from the rest`);
    }
  });

  test(`map ${map}: a spot is never close to a player, never far from them all, never on a foe, and always walkable to somebody`, () => {
    const { nav, world } = stationOn(map);
    const land = [...mainland(nav)];
    let seed = 5;
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const from = land[Math.floor(land.length / 3)];
    const players = [{ slot: 0, x: nav.nodes[from].x, y: 0, z: nav.nodes[from].z }];
    const walkable = new Set(land);
    for (let k = 0; k < 40; k++) {
      const foes = k % 2 ? [makeFoe(1, 0, players[0].x + 14, players[0].z, 10, 1, 0, 1)] : [];
      const s = pickGround({ nav, world, targets: players, foes, rnd, reach: (node) => walkable.has(node) });
      if (!s) continue;
      const d = Math.hypot(s.x - players[0].x, s.z - players[0].z);
      assert.ok(d >= MIN_FROM_PLAYER && d <= MAX_FROM_PLAYER, `${d} m from the player`);
      assert.ok(walkable.has(s.node));
      for (const f of foes) assert.ok(Math.hypot(s.x - f.body.x, s.z - f.body.z) >= 1.6);
    }
    assert.equal(pickGround({ nav, world, targets: [], foes: [], rnd, reach: () => true }), null);
    assert.equal(pickGround({ nav, world, targets: players, foes: [], rnd, reach: () => false }), null);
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
  test(`map ${map}: a night's foes rise at windows and in the open, far enough from the players, and the pages show what the host has`, () => {
    const { room, pages, game } = night(map);
    const g = game();
    const hitBy: number[] = [];
    g.hurt = (_slot, _dmg, by) => { hitBy.push((by as unknown as { state: number }).state); };
    g.breakMs = 1;
    const seen = new Map<number, { open: boolean; near: number }>();
    let late: ReturnType<FakeRoom['join']> | null = null;
    const shown = new Map<string, number>();
    let compared = 0;
    let joined = 0;
    for (let i = 0; i < 60 * 150 && (compared < 40 || seen.size < 8); i++) {
      if (g.phase === PHASE_PREP) g.breakMs = 1;
      room.step(1 / 60);
      for (const f of g.foes) {
        if (f.state === ST_RISE && !seen.has(f.id)) {
          const near = Math.min(...g.targets().map((t) => Math.hypot(t.x - f.body.x, t.z - f.body.z)));
          seen.set(f.id, { open: f.was === ST_CHASE, near });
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
    assert.ok([...seen.values()].some((s) => !s.open), 'none rose at a window');
    // The station is shut at the start, so out in its yard nobody can be walked to until a door is opened.
    if (map === SQUARE_MAP) assert.ok([...seen.values()].some((s) => s.open), 'none rose in the open');
    for (const s of seen.values()) assert.ok(s.near >= (s.open ? MIN_FROM_PLAYER : MIN_FROM_PLAYER_AT_WINDOW) - 0.5, `rose ${s.near.toFixed(1)} m from a player`);
    assert.ok(compared > 0, 'the pages were compared with the host');
    assert.ok(late !== null, 'somebody joined while one was rising');
    assert.ok(!hitBy.includes(ST_RISE), 'a foe still rising hurt somebody');
  });
}
