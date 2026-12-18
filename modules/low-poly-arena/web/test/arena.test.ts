import test from 'node:test';
import assert from 'node:assert/strict';
import { lineOfSight } from '../src/combat.ts';
import { SIM_DT, STAND_H } from '../src/consts.ts';
import { arenaRoutes, arenaSpots, GANTRY_Y } from '../src/arenalayout.ts';
import { navOf, worldOf } from '../src/maps.ts';
import { findPath, nearestNode } from '../src/nav.ts';
import { newBody, overlapping, stepBody } from '../src/physics.ts';

const arena = worldOf(0);
const nav = navOf(0);

// Walks a simulated body through each point in turn, standing or crouched, and says where it ended up.
function walk(via: Array<[number, number]>, crouch: boolean, y = 0): { ok: boolean; y: number } {
  const b = newBody(via[0][0], y, via[0][1]);
  let k = 1;
  for (let i = 0; i < 60 * 30 && k < via.length; i++) {
    const [tx, tz] = via[k];
    if (Math.hypot(b.x - tx, b.z - tz) < 0.3) {
      k++;
      continue;
    }
    stepBody(arena, b, { fwd: 1, side: 0, yaw: Math.atan2(b.x - tx, b.z - tz), jump: false, sprint: false, crouch }, SIM_DT);
  }
  return { ok: k >= via.length && b.onGround && !overlapping(arena, b.x, b.y + 0.02, b.z, b.crouch ? 1.2 : STAND_H), y: b.y };
}

// Walks to each point in turn, and presses jump only when a ledge stops it, the way a player climbs crates.
function climb(from: [number, number, number], steps: Array<[number, number]>, until: number): number {
  const b = newBody(from[0], from[1], from[2]);
  let k = 0;
  let still = 0;
  for (let i = 0; i < 60 * 40 && k < steps.length; i++) {
    const [x, z] = steps[k];
    if (Math.hypot(b.x - x, b.z - z) < 0.3 && b.onGround && (k < steps.length - 1 || b.y >= until - 0.05)) k++;
    if (k >= steps.length) break;
    const [tx, tz] = steps[k];
    const [px, pz] = [b.x, b.z];
    stepBody(arena, b, { fwd: 1, side: 0, yaw: Math.atan2(b.x - tx, b.z - tz), jump: b.onGround && still > 6, sprint: false, crouch: false }, SIM_DT);
    still = b.onGround && Math.hypot(b.x - px, b.z - pz) < 0.004 ? still + 1 : 0;
  }
  return b.y;
}

test('every way into every hiding spot can be walked end to end, crouched where it is a crawl', () => {
  for (const r of arenaRoutes()) {
    const w = walk(r.via, r.crouch);
    assert.ok(w.ok && Math.abs(w.y) < 0.05, `${r.spot} by the ${r.way} ended at ${w.y.toFixed(2)}`);
  }
});

test('a crawl is too low to walk upright and walkable crouched, in both directions', () => {
  const crawls = arenaRoutes().filter((r) => r.crouch);
  assert.ok(crawls.length >= 12);
  for (const r of crawls) {
    assert.equal(walk(r.via, false).ok, false, `${r.spot} by the ${r.way} fits a standing body`);
    assert.ok(walk([...r.via].reverse(), true).ok, `${r.spot} by the ${r.way} cannot be left`);
  }
});

test('each spot has at least two ways in, and a grenade can be thrown into it', () => {
  const routes = arenaRoutes();
  for (const s of arenaSpots()) {
    const ways = routes.filter((r) => r.spot === s.name);
    assert.ok(ways.length >= 2 && ways.length >= s.exits, `${s.name} has ${ways.length} ways in`);
    const lob = ways.some((r) => {
      const [x, z] = r.via[0];
      const [ix, iz] = r.via[r.via.length - 1];
      return lineOfSight(arena, x, 0.4, z, ix, 0.4, iz) || lineOfSight(arena, r.via[1][0], 0.4, r.via[1][1], ix, 0.4, iz);
    });
    assert.ok(lob, `${s.name} cannot be reached by a thrown grenade`);
  }
});

test('the corner towers: a flight up, and crates that climb it by hand', () => {
  for (let k = 0; k < 4; k++) {
    const turn = (x: number, z: number): [number, number] => {
      let p: [number, number] = [x, z];
      for (let i = 0; i < k; i++) p = [-p[1], p[0]];
      return p;
    };
    const steps = [[21.2, 27], [21.2, 28.2], [21.2, 29.4], [21.2, 30.6], [23.5, 30.6]].map(([x, z]) => turn(x, z));
    const [sx, sz] = turn(19, 26);
    assert.ok(climb([sx, 0, sz], steps, GANTRY_Y) >= GANTRY_Y - 0.01, `tower ${k} cannot be climbed by crates`);
  }
});

test('a container roof is reached from a crate, and a bank by a jump and a mantle', () => {
  assert.ok(climb([8, 0, 24.6], [[10.05, 24.6], [12, 24.6]], 2.4) >= 2.39);
  assert.ok(climb([17, 0, 8.5], [[19.4, 8.5], [20.8, 8.5]], 2.2) >= 2.19);
});

test('the corner towers have three levels above the ground a bot can walk, and bots reach them all', () => {
  const start = nearestNode(nav, arena.spawns[0].x, arena.spawns[0].y, arena.spawns[0].z);
  const levels = new Set<number>();
  for (const [i, n] of nav.entries()) {
    if (n.links.length === 0) continue;
    if (findPath(nav, start, i).length > 0) levels.add(Math.round(n.y * 10) / 10);
  }
  assert.ok([...levels].some((y) => y > GANTRY_Y - 0.4), 'no bot path to a tower top');
  assert.ok([...levels].some((y) => Math.abs(y - 3.2) < 0.2), 'no bot path to the deck');
  assert.ok(nav.some((n) => n.low && n.links.length > 0), 'no crouch node is linked');
});

test('spawns are clear of the walls, and no hiding spot looks at one', () => {
  assert.equal(arena.spawns.length, 16);
  const spots = arenaSpots();
  for (const s of arena.spawns) {
    assert.equal(overlapping(arena, s.x, s.y + 0.31, s.z, STAND_H - 0.31), false, `spawn ${s.x},${s.z} is inside something`);
    for (const p of spots) {
      assert.ok(Math.abs(s.x - p.x) > 1 || Math.abs(s.z - p.z) > 1 || s.y > 0, `spawn ${s.x},${s.z} is in ${p.name}`);
      if (s.y > 0) continue;
      for (const eye of [1.1, 1.62]) assert.equal(lineOfSight(arena, p.x, eye, p.z, s.x, 1.2, s.z), false, `${p.name} looks at spawn ${s.x},${s.z}`);
    }
  }
});

test('no spot sees much of the map: hiding spots a tenth, the deck and the towers about half', () => {
  const nodes = nav.filter((n) => n.links.length > 0);
  const seen = (x: number, y: number, z: number, eye: number): number => nodes.filter((n) => lineOfSight(arena, x, y + eye, z, n.x, n.y + 1.2, n.z)).length / nodes.length;
  for (const s of arenaSpots()) {
    for (const eye of [1.1, 1.62]) assert.ok(seen(s.x, 0, s.z, eye) < 0.13, `${s.name} sees too much at eye ${eye}`);
  }
  assert.ok(seen(26, GANTRY_Y, 26, 1.62) < 0.45, 'a tower top sees too much');
  assert.ok(seen(3, 3.2, 3, 1.62) < 0.55, 'the deck sees too much');
});
