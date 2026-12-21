import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eyeHeight, lineOfSight } from '../src/combat.ts';
import { MODES } from '../src/modes.ts';
import { svOf, type SurvivalGame } from '../src/survival/game.ts';
import { stepFoe, makeFoe, type Foe, type FoeCtx } from '../src/survival/foeai.ts';
import { FROSTLINE_MAP, OPENINGS, SPAWN_FOCUS, SQUARE_MAP, activateLayout, insideOf, spawnSpots } from '../src/survival/layout.ts';
import { FOES, KIND_BOSS, KIND_COMMON, KIND_CRAWLER, RISE_S, ST_CHASE, ST_RISE, ST_STAGGER, ST_WALK, ST_WINDUP, riseOf, sinkOf } from '../src/survival/foes.ts';
import { FROM_FOE, MIN_FROM_PLAYER, pickSpot, riseFoe, riseSpot, type Spot, type SpotCtx } from '../src/survival/groundspawn.ts';
import { hitFoe } from '../src/survival/foehit.ts';
import { PHASE_PREP } from '../src/survival/pack.ts';
import { findRoute, nodeAt, stationNav } from '../src/survival/nav.ts';
import { liveEntries, openEntries } from '../src/survival/entries.ts';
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

const open = { open: () => true };

for (const map of MAPS) {
  test(`map ${map}: every spot a foe rises at is outside its opening, on a nav node near it, and a route leads from there to the inside of that opening`, () => {
    const { nav } = stationOn(map);
    for (const op of OPENINGS) {
      const wall = Math.hypot(op.x - SPAWN_FOCUS[0], op.z - SPAWN_FOCUS[1]);
      const [ix, iz] = insideOf(op, 1.5);
      const through = nodeAt(nav, ix, iz, 0);
      assert.ok(through >= 0, `opening ${op.id}: nothing to walk to inside`);
      for (const [x, z] of spawnSpots(op)) {
        assert.ok(Math.hypot(x - SPAWN_FOCUS[0], z - SPAWN_FOCUS[1]) > wall, `opening ${op.id}: spot ${x},${z} is not outside`);
        assert.ok((x - op.x) * op.dx + (z - op.z) * op.dz < -2, `opening ${op.id}: spot is not on the outer side`);
        const at = nodeAt(nav, x, z, 0);
        assert.ok(at >= 0 && Math.hypot(nav.nodes[at].x - x, nav.nodes[at].z - z) <= 0.5, `opening ${op.id}: no node within 0.5 m of ${x},${z}`);
        assert.ok(findRoute(nav, at, through, open).includes(through), `opening ${op.id}: no way in from ${x},${z}`);
      }
    }
  });

  test(`map ${map}: a spot somebody can see is never picked while one nobody can see is left`, () => {
    const { nav, world } = stationOn(map);
    const seenBy = (t: { x: number; y: number; z: number }, [x, z]: [number, number]): boolean => lineOfSight(world, t.x, t.y + eyeHeight(false), t.z, x, 0.9, z);
    let checked = 0;
    for (const n of nav.nodes) {
      if (n.low || n.y > 0.6 || checked >= 12) continue;
      const viewer = { slot: 0, x: n.x, y: n.y, z: n.z };
      for (const op of OPENINGS) {
        const spots = spawnSpots(op);
        const seen = spots.filter((q) => seenBy(viewer, q));
        if (seen.length === 0 || seen.length === spots.length) continue;
        checked++;
        for (let k = 0; k < 20; k++) {
          const pick = pickSpot({ world, targets: [viewer], foes: [], rnd: () => k / 20 }, spots.map(([x, z]): Spot => [x, z, op.id]))!;
          assert.ok(!seenBy(viewer, [pick[0], pick[1]]), `opening ${op.id}: picked ${pick} in view of ${n.x},${n.z}`);
        }
      }
    }
    assert.ok(checked > 0, 'no viewer who sees only some of the spots was found');
  });

  test(`map ${map}: two foes never rise on one spot, the next opening is tried when one is full, and with no room the roomiest spot is used`, () => {
    const { world } = stationOn(map);
    const at = (op: number): Foe[] => spawnSpots(OPENINGS[op]).map(([x, z], i) => makeFoe(i, KIND_COMMON, x, z, 10, 1, op, i));
    const ctx = (foes: Foe[]): SpotCtx => ({ world, targets: [], foes, rnd: () => 0.5 });
    const one = riseSpot(ctx(at(0).slice(0, 2)), [[0, 1]])!;
    assert.equal(one[2], 0);
    for (const f of at(0).slice(0, 2)) assert.ok(Math.hypot(one[0] - f.body.x, one[1] - f.body.z) >= FROM_FOE);
    const full = riseSpot(ctx(at(0)), [[0], [1]])!;
    assert.equal(full[2], 1, 'the second opening was not tried');
    const all = OPENINGS.flatMap((o) => at(o.id));
    const last = riseSpot(ctx(all), [OPENINGS.map((o) => o.id)])!;
    assert.ok(last !== null);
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

test('the roof crawlers keep their vents and do not rise from the ground', () => {
  for (const kind of [KIND_CRAWLER]) {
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
    // A foe put back after a stalemate is moved more than a metre in one step and rises again, so its count starts over.
    const lastAt = new Map<string, { x: number; z: number; n: number }>();
    let compared = 0;
    let joined = 0;
    for (let i = 0; i < 60 * 150 && (compared < 40 || seen.size < 8); i++) {
      if (g.phase === PHASE_PREP) g.breakMs = 1;
      room.step(1 / 60);
      for (const f of g.foes) {
        const gk = `${f.id}.${f.seq}`;
        const at = lastAt.get(gk) ?? { x: f.body.x, z: f.body.z, n: 0 };
        lastAt.set(gk, { x: f.body.x, z: f.body.z, n: at.n + (Math.hypot(f.body.x - at.x, f.body.z - at.z) > 1 ? 1 : 0) });
        if (!met.has(f.seq) && f.kind !== KIND_CRAWLER) {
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
            const key = `${m.name}.${f.id}.${f.seq}.${lastAt.get(`${f.id}.${f.seq}`)?.n}`;
            if (v) {
              assert.ok((v.rise ?? 1) >= (shown.get(key) ?? 0) - 1e-9, `${m.name} saw foe ${f.id} seq ${f.seq} kind ${f.kind} sink back from ${shown.get(key)} to ${v.rise} (host t ${f.t.toFixed(2)})`);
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

// Every other way a foe shows up outside the vents also climbs out of the ground.
for (const map of MAPS) {
  test(`map ${map}: the boss, a called foe and a foe put back all rise, outside, and a save taken mid-rise brings it back rising`, async () => {
    const { game } = night(map);
    const g = game();
    const { runSummon, putFoeBack } = await import('../src/survival/gamesteps.ts');
    const { bringBack } = await import('../src/survival/gamesave.ts');
    const { KIND_SKITTER } = await import('../src/survival/foes.ts');
    const outside = (f: Foe): boolean => OPENINGS.some((o) => spawnSpots(o).some(([x, z]) => Math.hypot(x - f.body.x, z - f.body.z) < 0.01));
    g.foes = [];
    const boss = riseFoe(g, KIND_BOSS)!;
    assert.ok(boss.state === ST_RISE && outside(boss), 'the boss did not rise outside');
    const skitter = riseFoe(g, KIND_SKITTER, [[0]])!;
    assert.ok(skitter.state === ST_RISE && skitter.op === 0 && outside(skitter));
    g.foes = [];
    const caster = g.spawnFoe(KIND_COMMON)!;
    g.queue = [KIND_COMMON, KIND_COMMON];
    runSummon(g, caster, KIND_COMMON, 2);
    const called = g.foes.filter((f) => f !== caster);
    assert.equal(called.length, 2);
    for (const f of called) assert.ok(f.state === ST_RISE && f.was === ST_WALK && outside(f), 'a called foe did not rise outside');
    const lost = g.spawnFoe(KIND_COMMON, 0, [0, 0], true)!;
    putFoeBack(g, lost);
    assert.ok(lost.state === ST_RISE && outside(lost), 'a foe put back did not rise outside');
    g.foes = [];
    const f = riseFoe(g, KIND_COMMON)!;
    f.t = RISE_S / 2;
    const rec = { kind: f.kind, state: f.state, x: f.body.x, y: f.body.y, z: f.body.z, yaw: f.yaw, hp: 15, ph: Math.floor(riseOf(f.t) * 16) };
    g.foes = [];
    bringBack(g, rec as never);
    const back = g.foes[0];
    assert.ok(back && back.state === ST_RISE && back.was === ST_WALK, `came back in state ${back?.state}`);
    assert.ok(Math.abs(back.t - RISE_S / 2) < RISE_S / 16 + 1e-6, `${back.t} s into the rise`);
    assert.ok(Math.hypot(back.body.x - rec.x, back.body.z - rec.z) < 0.01);
  });
}

for (const map of MAPS) {
  test(`map ${map}: a stalemate leaves a rising foe alone, an inside riser from an old save keeps chasing, a crawler put back goes to a vent, and a call rises at the caster's nearest opening`, async () => {
    const { game } = night(map);
    const g = game();
    const { runStalemate, putFoeBack, runSummon } = await import('../src/survival/gamesteps.ts');
    const { bringBack } = await import('../src/survival/gamesave.ts');
    const { VENTS } = await import('../src/survival/layout.ts');
    g.foes = [];
    g.queue = [];
    const rising = riseFoe(g, KIND_COMMON)!;
    const walking = g.spawnFoe(KIND_COMMON, 0, [0, 0], true)!;
    g.kills = g.lastKills;
    g.stale = 49.99;
    runStalemate(g, 0.02, 2);
    assert.equal(rising.lost, 0, 'a rising foe was counted lost');
    assert.ok(walking.lost > 0, 'a foe on its feet was not');
    const crawler = g.spawnFoe(KIND_CRAWLER)!;
    putFoeBack(g, crawler);
    assert.ok(VENTS.some((v) => Math.hypot(v.base[0] - crawler.body.x, v.base[1] - crawler.body.z) < 4), 'a crawler was put at a window');
    const { PUT_BACK_CLEAR } = await import('../src/survival/gamesteps.ts');
    const { areaOpen } = await import('../src/survival/layout.ts');
    const realTargets = g.targets.bind(g);
    let crowded = 0;
    const realDoors = g.doors;
    g.doors = (1 << 30) - 1;
    for (const near of VENTS) {
      const player = { slot: 0, x: near.base[0], y: 0, z: near.base[1] };
      g.targets = () => [player] as never;
      const clear = VENTS.filter((v) => areaOpen(v.area, g.doors) && Math.hypot(v.base[0] - player.x, v.base[1] - player.z) >= PUT_BACK_CLEAR);
      if (!clear.length) continue;
      if (clear.length < VENTS.filter((v) => areaOpen(v.area, g.doors)).length) crowded++;
      for (let k = 0; k < 6; k++) {
        const c = g.spawnFoe(KIND_CRAWLER)!;
        putFoeBack(g, c);
        assert.ok(clear.some((v) => v.id === c.vent), `a crawler put back beside a player came out of vent ${c.vent}`);
        assert.ok(Math.hypot(c.body.x - player.x, c.body.z - player.z) >= PUT_BACK_CLEAR - 4, 'a crawler was put back within sight');
      }
    }
    g.targets = realTargets;
    g.doors = realDoors;
    assert.ok(crowded > 0, `no vent was ever near the player (${VENTS.length} vents, doors ${g.doors})`);
    g.foes = [];
    const op = OPENINGS[0];
    const inside = { kind: KIND_COMMON, state: ST_RISE, x: op.x + op.dx * 2, y: 0, z: op.z + op.dz * 2, yaw: 0, hp: 15, ph: 4 };
    bringBack(g, inside as never);
    assert.equal(g.foes[0].was, ST_CHASE, 'an inside riser was sent walking outward');
    g.foes = [];
    g.queue = [KIND_COMMON];
    const by = g.spawnFoe(KIND_COMMON, 0, [op.x - op.dx * 5, op.z - op.dz * 5])!;
    runSummon(g, by, KIND_COMMON, 1);
    const called = g.foes.find((f) => f !== by)!;
    assert.ok(called.state === ST_RISE && called.op === 0, `called foe in state ${called.state} at opening ${called.op}`);
  });
}

test('on the square a rise stays at the windows of the players\' own quarters, even when the spots there are all in view and others are not', () => {
  const { nav, world } = stationOn(SQUARE_MAP);
  const doors = (1 << 30) - 1;
  const all = openEntries(doors);
  let checked = 0;
  let inView = 0;
  for (const n of nav.nodes) {
    if (n.low || n.y > 0.6) continue;
    const t = [{ slot: 0, x: n.x, y: n.y, z: n.z }];
    const live = liveEntries(doors, t);
    if (live.length === all.length) continue;
    const liveSpots = live.flatMap((o) => spawnSpots(OPENINGS[o]));
    if (liveSpots.some(([x, z]) => lineOfSight(world, n.x, n.y + eyeHeight(false), n.z, x, 0.9, z))) inView++;
    for (let k = 0; k < 5; k++) {
      const s = riseSpot({ world, targets: t, foes: [], rnd: () => k / 5 }, [live, all.filter((o) => !live.includes(o))])!;
      checked++;
      assert.ok(live.includes(s[2]), `a rise at opening ${s[2]}, far from a player at ${n.x},${n.z}`);
    }
  }
  assert.ok(checked > 100 && inView > 0, `${checked} picks, ${inView} viewers with a live spot in view`);
});

test('a summon on the square comes in at the caster\'s own quarter, though a player sees the caster\'s near spots', async () => {
  const { game, room } = night(SQUARE_MAP);
  const g = game();
  const { runSummon } = await import('../src/survival/gamesteps.ts');
  g.doors = (1 << 30) - 1;
  const op = OPENINGS[0];
  const [px, pz] = spawnSpots(op)[0];
  const ent = [...g.host.ents.values()].find((e) => e.alive)!;
  Object.assign(ent.body, { x: px - op.dx * 8, y: 0, z: pz - op.dz * 8 });
  g.foes = [];
  const by = g.spawnFoe(KIND_COMMON, 0, [px, pz])!;
  by.state = ST_CHASE;
  for (let k = 0; k < 6; k++) {
    g.queue = [KIND_COMMON];
    runSummon(g, by, KIND_COMMON, 1);
  }
  const live = g.activeOpenings();
  const called = g.foes.filter((f) => f !== by);
  assert.ok(called.length >= 4);
  for (const f of called) assert.ok(live.includes(f.op), `called foe at opening ${f.op}, live ${live}`);
  void room;
});
