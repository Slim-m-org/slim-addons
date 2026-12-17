import test from 'node:test';
import assert from 'node:assert/strict';
import { eyeHeight, lineOfSight, raycastWorld, SHOT_ANGLE, SNIPER, WEAPONS } from '../src/combat.ts';
import { BOTS_ALONE, BOTS_FILL, BOTS_OFF, MAX_HP, SIM_DT, STAND_H } from '../src/consts.ts';
import { Host, type HostEnt } from '../src/host.ts';
import { navOf, worldOf } from '../src/maps.ts';
import { findPath, nearestNode } from '../src/nav.ts';
import { newBody, overlapping, stepBody } from '../src/physics.ts';
import { IDLE_INPUT, LocalPlayer } from '../src/player.ts';
import { QUALITY, renderScale } from '../src/render/scene3d.ts';
import { horizontalToVertical, zoomedFov, zoomLookScale } from '../src/view.ts';
import { mulberry32 } from '../src/util.ts';
import { parseCmd, parseRoster, parseWorld } from '../src/wire.ts';
import { FakeRoom } from './room.ts';

const forest = worldOf(1);
const mk = (map: number, bots: number): Host => new Host(worldOf(map), { rnd: mulberry32(4), bots });
const bots = (h: Host): number => [...h.ents.values()].filter((e) => e.kind === 1).length;
const play = (h: Host, peer: string): HostEnt => {
  const e = h.byPeer(peer) ?? h.addHuman(peer, peer)!;
  h.handleState(peer, { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: e.rc, sh: [] });
  return e;
};
const advance = (h: Host, ms: number): void => {
  for (let i = 0; i < ms / 1000 / SIM_DT; i++) h.step(SIM_DT);
};

test('bots can be turned off, and a room without them stays without them', () => {
  const h = mk(0, BOTS_FILL);
  play(h, 'a');
  assert.equal(bots(h), 5);
  h.handleCmd('a', { c: 'bots', v: BOTS_OFF });
  assert.equal(bots(h), 0);
  play(h, 'b');
  h.removeHuman('b');
  h.handleCmd('a', { c: 'map', v: 1 });
  advance(h, 3000);
  h.handleCmd('a', { c: 'map', v: 0 });
  assert.equal(h.world.id, 0);
  assert.equal(bots(h), 0);
});

test('bots that only play while you are alone leave when a second person plays and return after', () => {
  const h = mk(0, BOTS_ALONE);
  play(h, 'a');
  assert.equal(bots(h), 5);
  h.addHuman('b', 'b');
  assert.ok(bots(h) > 0, 'somebody on the start screen is not playing yet');
  play(h, 'b');
  assert.equal(bots(h), 0);
  h.removeHuman('b');
  assert.equal(bots(h), 5);
});

test('the clock waits while one person is alone without bots', () => {
  const h = mk(0, BOTS_OFF);
  play(h, 'a');
  const left = h.clockMs;
  advance(h, 5000);
  assert.equal(h.clockMs, left);
  play(h, 'b');
  advance(h, 1000);
  assert.ok(h.clockMs < left);
});

test('a duel seats two, queues the rest, and the loser makes way after a round', () => {
  const h = mk(1, BOTS_ALONE);
  const a = play(h, 'a');
  assert.equal(bots(h), 1, 'one bot to practise on');
  const b = play(h, 'b');
  const c = play(h, 'c');
  assert.equal(bots(h), 0);
  assert.ok(a.alive && b.alive && c.queued && !c.alive);
  advance(h, 5000);
  assert.ok(!c.alive, 'a queued player never spawns');
  a.kills = 3;
  h.clockMs = 1;
  advance(h, 100);
  assert.equal(h.phase, 1);
  h.clockMs = 1;
  advance(h, 100);
  assert.equal(h.phase, 0);
  assert.ok(a.alive && !a.queued && c.alive && !c.queued && b.queued && !b.alive);
  h.removeHuman('a');
  assert.ok(b.alive && !b.queued, 'a free seat goes to the queue');
});

test('changing the map restarts everyone on it with its weapons, and a new host keeps it', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bea');
  room.run(1);
  b.session.setOption('map', 1);
  b.session.setOption('bots', BOTS_OFF);
  room.run(2);
  for (const m of [a, b]) {
    assert.equal(m.session.world.id, 1);
    assert.equal(m.session.bots, BOTS_OFF);
    assert.ok(m.session.me.alive && m.session.me.loadout.includes(m.session.me.weapon));
    assert.ok(Math.abs(m.session.me.body.z) > 40, 'spawned at an end of the forest');
  }
  assert.equal(a.session.botCount(), 0);
  room.leave(a);
  room.run(2);
  assert.ok(b.session.isHost);
  assert.equal(b.session.world.id, 1);
  assert.equal(b.session.host!.bots, BOTS_OFF);
  assert.equal(b.session.botCount(), 0);
});

test('a third page in a duel is told to wait, then plays when a seat opens', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bea');
  const c = room.join('Cy');
  a.session.setOption('map', 1);
  room.run(2);
  const waiting = [a, b, c].filter((m) => m.session.queued);
  assert.equal(waiting.length, 1);
  assert.ok(!waiting[0].session.me.placed);
  room.leave([a, b, c].find((m) => !m.session.queued)!);
  room.run(2);
  assert.ok(!waiting[0].session.queued && waiting[0].session.me.alive);
});

test('option commands and rosters outside the known maps and modes are refused', () => {
  assert.deepEqual(parseCmd({ t: 'c', c: 'map', v: 1 }), { c: 'map', v: 1 });
  for (const v of [-1, 3, NaN, '1', null]) assert.equal(parseCmd({ t: 'c', c: 'map', v }), null);
  for (const v of [-1, 3]) assert.equal(parseCmd({ t: 'c', c: 'bots', v }), null);
  const r = { t: 'r', k: 1, s: [], m: [0, 1, 1], pt: [], x: 0 };
  for (const o of [undefined, [9, 0], [0, 9], [0], 'x']) assert.equal(parseRoster({ ...r, o }), null);
});

test('a sniper shot across the forest lands where it was aimed', () => {
  const h = mk(1, BOTS_OFF);
  const a = play(h, 'a');
  const b = play(h, 'b');
  // Two open spots far apart that can see each other's chest and head.
  const rnd = mulberry32(8);
  const spot = (): [number, number, number] => {
    const cm = (v: number): number => Math.round(v * 100) / 100;
    const x = cm((rnd() - 0.5) * 180);
    const z = cm((rnd() - 0.5) * 180);
    return [x, cm(forest.terrain!.height(x, z)), z];
  };
  let tried = 0;
  for (let i = 0; i < 20000 && tried < 25; i++) {
    const p = spot();
    const q = spot();
    const d = Math.hypot(p[0] - q[0], p[2] - q[2]);
    if (d < 100 || overlapping(forest, ...p, STAND_H) || overlapping(forest, ...q, STAND_H)) continue;
    const clear = [0.9, 1.53].every((y) => lineOfSight(forest, p[0], p[1] + 1.62, p[2], q[0], q[1] + y, q[2]));
    if (!clear) continue;
    tried++;
    [a.body.x, a.body.y, a.body.z] = p;
    [b.body.x, b.body.y, b.body.z] = q;
    a.protectUntil = b.protectUntil = 0;
    a.hist = [];
    b.hist = [];
    b.hp = MAX_HP;
    b.alive = true;
    a.mag[SNIPER] = 5;
    a.kills = 0;
    h.t += 3000;
    const dx = q[0] - p[0];
    const dy = q[1] + 1.53 - p[1] - eyeHeight(false);
    const dz = q[2] - p[2];
    const c = (v: number): number => Math.round(v * 100);
    h.handleState('a', {
      n: tried, p: [c(p[0]), c(p[1]), c(p[2]), 0, 0], f: 4, w: SNIPER, rc: a.rc,
      sh: [{ n: tried, w: SNIPER, o: [c(p[0]), c(p[1] + 1.62), c(p[2])], yaw: Math.round(Math.atan2(-dx, -dz) * SHOT_ANGLE), pitch: Math.round(Math.atan2(dy, Math.hypot(dx, dz)) * SHOT_ANGLE), seed: 1, at: 0x7fffffff }],
    });
    assert.equal(b.hp, 0, `a head shot at ${d.toFixed(0)} m kills`);
  }
  assert.ok(tried >= 10, `${tried} long lines of sight`);
});

test('the sniper is exact when scoped and loose from the hip', () => {
  const spread = (aim: boolean): number => {
    let worst = 0;
    for (let s = 1; s < 30; s++) {
      const p = new LocalPlayer();
      p.equip(forest.loadout);
      const at = forest.spawns[0];
      p.place(at.x, at.y, at.z, 0, 1);
      p.alive = true;
      const rnd = mulberry32(s);
      for (let i = 0; i < 30; i++) p.step(forest, { ...IDLE_INPUT, aim }, i * 17, SIM_DT, rnd);
      const res = p.step(forest, { ...IDLE_INPUT, aim, fire: true }, 9000, SIM_DT, rnd);
      worst = Math.max(worst, Math.hypot(res.shots[0].yaw, res.shots[0].pitch) / SHOT_ANGLE);
    }
    return worst;
  };
  assert.ok(spread(true) < 1e-4);
  assert.ok(spread(false) > 0.03);
});

test('a weapon the map does not hand out cannot be fired', () => {
  const h = mk(0, BOTS_OFF);
  const a = play(h, 'a');
  h.handleState('a', { n: 2, p: [0, 0, 0, 0, 0], f: 4, w: SNIPER, rc: a.rc, sh: [{ n: 1, w: SNIPER, o: [0, 0, 0], yaw: 0, pitch: 0, seed: 1, at: 0x7fffffff }] });
  assert.notEqual(a.weapon, SNIPER);
  assert.equal(h.stats.shotsAccepted, 0);
});

test('the forest is fair, clear at the spawns, and no spawn sees the other side', () => {
  for (const s of forest.spawns) {
    assert.ok(!overlapping(forest, s.x, s.y, s.z, STAND_H));
    assert.ok(Math.abs(forest.terrain!.height(-s.x, -s.z) - s.y) < 0.02, 'the two ends mirror each other');
    for (const o of forest.spawns) if (o.z * s.z < 0) assert.ok(!lineOfSight(forest, s.x, s.y + 1.62, s.z, o.x, o.y + 1.2, o.z));
  }
});

test('every forest spawn can walk to every other, and both lookouts can be climbed', () => {
  const nav = navOf(1);
  const at = (p: { x: number; y: number; z: number }): number => nearestNode(nav, p.x, p.y, p.z);
  for (const s of forest.spawns) assert.ok(findPath(nav, at(forest.spawns[0]), at(s)).length > 0);
  for (const r of forest.ramps) {
    const up = Math.sign((r.z0 + r.z1) / 2);
    const x = (r.x0 + r.x1) / 2;
    const z = (up > 0 ? r.z1 : r.z0) + up;
    const b = newBody(x, forest.terrain!.height(x, z), z);
    for (let i = 0; i < 160; i++) stepBody(forest, b, { fwd: 1, side: 0, yaw: up > 0 ? 0 : Math.PI, jump: false, sprint: false, crouch: false }, SIM_DT);
    assert.ok(Math.abs(b.y - r.yHi) < 0.01, `stands on the deck, ${b.y} of ${r.yHi}`);
  }
});

test('walking the hills keeps the feet on the ground, and rays meet the same ground', () => {
  const rnd = mulberry32(3);
  for (let k = 0; k < 30; k++) {
    const s = forest.spawns[k % forest.spawns.length];
    const b = newBody(s.x, s.y, s.z);
    const yaw = rnd() * 6.28;
    for (let i = 0; i < 400; i++) {
      stepBody(forest, b, { fwd: 1, side: 0, yaw, jump: false, sprint: true, crouch: false }, SIM_DT);
      assert.ok(b.y >= forest.terrain!.height(b.x, b.z) - 1e-6 && b.onGround, `step ${i} at ${b.x},${b.y},${b.z}`);
    }
    const x = (rnd() - 0.5) * 150;
    const z = (rnd() - 0.5) * 150;
    const t = forest.terrain!.raycast(x, 40, z, 0, -1, 0, 100);
    assert.ok(Math.abs(40 - t - forest.terrain!.height(x, z)) < 0.01);
  }
});

test('a ray asks only the cells it crosses and finds what the area query finds', () => {
  const rnd = mulberry32(12);
  const slow = { ...forest, queryRay: (ox: number, oz: number, dx: number, dz: number, t: number) => forest.query(Math.min(ox, ox + dx * t), Math.min(oz, oz + dz * t), Math.max(ox, ox + dx * t), Math.max(oz, oz + dz * t)) };
  for (let i = 0; i < 400; i++) {
    const a = rnd() * 6.28;
    const x = (rnd() - 0.5) * 180;
    const z = (rnd() - 0.5) * 180;
    const y = forest.terrain!.height(x, z) + 1.6;
    const dir = i < 4 ? [[1, 0], [-1, 0], [0, 1], [0, -1]][i] : [Math.cos(a), Math.sin(a)];
    assert.equal(raycastWorld(forest, x, y, z, dir[0], 0, dir[1], 250)?.t, raycastWorld(slow, x, y, z, dir[0], 0, dir[1], 250)?.t);
  }
});

test('a bot duel in the forest plays out, with hits from far away', () => {
  const room = new FakeRoom();
  const far: number[] = [];
  const a = room.join('Ada', true, { killFeed: (f) => far.push(f.metres) });
  a.session.setOption('map', 1);
  room.run(400);
  assert.ok(far.length >= 2, `kills ${far.length}`);
  assert.ok(Math.max(...far) > 25, `longest ${Math.max(...far)}`);
});

test('ultra draws four times the pixels of high on an ordinary screen, within limits on a huge one', () => {
  const high = renderScale(2, 1, 1920, 1080, 16384);
  const ultra = renderScale(3, 1, 1920, 1080, 16384);
  assert.equal(high, 1);
  assert.equal(ultra, 2);
  const big = renderScale(3, 2, 1920, 1080, 16384);
  assert.ok(big > 2 && big * big * 1920 * 1080 <= 20_000_001);
  assert.ok(renderScale(3, 1, 3000, 1000, 4096) * 3000 <= 4096);
  assert.ok(QUALITY[3].shadows > QUALITY[2].shadows);
});

test('the field of view is horizontal and the scope slows the mouse by its magnification', () => {
  assert.ok(Math.abs(horizontalToVertical(90) - 58.7) < 0.1);
  const base = horizontalToVertical(105);
  const at8 = zoomedFov(base, WEAPONS[SNIPER].zoom[1], 1);
  assert.equal(zoomedFov(base, 8, 0), base);
  assert.ok(Math.abs(zoomLookScale(at8, base, 1) - 1 / 8) < 1e-9);
  assert.ok(Math.abs(zoomLookScale(at8, base, 2) - 1 / 4) < 1e-9);
  assert.equal(zoomLookScale(base, base, 2), 1);
});
