import test from 'node:test';
import assert from 'node:assert/strict';
import { lineOfSight } from '../src/combat.ts';
import { BOTS_OFF, SIM_DT, STAND_H } from '../src/consts.ts';
import { BotBrain } from '../src/bot.ts';
import { Host } from '../src/host.ts';
import { navOf, worldOf, MAP_COUNT } from '../src/maps.ts';
import { findPath, nearestNode, type NavNode } from '../src/nav.ts';
import { newBody, overlapping, stepBody } from '../src/physics.ts';
import { surfaceAt } from '../src/surfaces.ts';
import { mulberry32 } from '../src/util.ts';
import { parseCmd } from '../src/wire.ts';
import { L1, L2, SLAB } from '../src/yard.ts';

const yard = worldOf(2);
const nav = navOf(2);

const reach = (from: number, blocked: (n: NavNode) => boolean = () => false): Set<number> => {
  const seen = new Set<number>([from]);
  const todo = [from];
  while (todo.length) {
    const i = todo.pop()!;
    for (const j of nav[i].links) {
      if (!seen.has(j) && !blocked(nav[j])) {
        seen.add(j);
        todo.push(j);
      }
    }
  }
  return seen;
};
const at = (x: number, y: number, z: number): number => nearestNode(nav, x, y, z);

test('the yard is map 2 and the wire accepts it', () => {
  assert.equal(MAP_COUNT, 3);
  assert.equal(yard.id, 2);
  assert.deepEqual(parseCmd({ t: 'c', c: 'map', v: 2 }), { c: 'map', v: 2 });
  assert.equal(parseCmd({ t: 'c', c: 'map', v: 3 }), null);
});

test('at least twelve spawns, each clear of every wall and floating at the right height', () => {
  assert.ok(yard.spawns.length >= 12);
  for (const s of yard.spawns) {
    assert.equal(overlapping(yard, s.x, s.y + 0.31, s.z, STAND_H - 0.31), false, `spawn at ${s.x},${s.z} is inside something`);
    const b = newBody(s.x, s.y, s.z);
    for (let i = 0; i < 30; i++) stepBody(yard, b, { fwd: 0, side: 0, yaw: 0, jump: false, sprint: false, crouch: false }, SIM_DT);
    assert.ok(Math.abs(b.y - s.y) < 0.01, `spawn at ${s.x},${s.z} is not on a floor (${b.y})`);
  }
});

test('every spawn reaches every other on foot', () => {
  const first = reach(at(yard.spawns[0].x, yard.spawns[0].y, yard.spawns[0].z));
  for (const s of yard.spawns) assert.ok(first.has(at(s.x, s.y, s.z)), `spawn ${s.x},${s.z} is cut off`);
});

test('no spawn sees another straight ahead, and none sees most of them', () => {
  for (const [i, a] of yard.spawns.entries()) {
    let seen = 0;
    for (const [j, b] of yard.spawns.entries()) {
      if (i === j || !lineOfSight(yard, a.x, a.y + 1.6, a.z, b.x, b.y + 1.2, b.z)) continue;
      seen++;
      const toward = Math.atan2(-(b.x - a.x), -(b.z - a.z));
      const off = Math.abs(Math.atan2(Math.sin(toward - a.yaw), Math.cos(toward - a.yaw)));
      assert.ok(off > 0.6, `spawn ${i} faces spawn ${j}`);
    }
    assert.ok(seen <= yard.spawns.length / 3, `spawn ${i} sees ${seen} spawns`);
  }
});

test('no standing spot sees every spawn', () => {
  let worst = 0;
  for (let x = -22; x <= 22; x += 1.5) {
    for (let z = -22; z <= 22; z += 1.5) {
      for (const y of [SLAB, L1, L2]) {
        if (overlapping(yard, x, y + 0.31, z, STAND_H - 0.31)) continue;
        const floor = yard.query(x, z, x, z).some((b) => b.x0 <= x && b.x1 >= x && b.z0 <= z && b.z1 >= z && Math.abs(b.y1 - y) < 0.01);
        if (!floor) continue;
        const n = yard.spawns.filter((s) => lineOfSight(yard, x, y + 1.6, z, s.x, s.y + 1.2, s.z)).length;
        worst = Math.max(worst, n);
      }
    }
  }
  assert.ok(worst < yard.spawns.length, `one spot sees ${worst} of ${yard.spawns.length}`);
  assert.ok(worst <= Math.ceil(yard.spawns.length * 0.75), `a spot sees ${worst} of ${yard.spawns.length} spawns`);
});

const inRect = (x0: number, x1: number, z0: number, z1: number, minY = 0) => (n: NavNode): boolean => n.x >= x0 && n.x <= x1 && n.z >= z0 && n.z <= z1 && n.y >= minY;

test('the top of the kiln is reachable by two staircases, and either alone is enough', () => {
  const start = at(yard.spawns[0].x, yard.spawns[0].y, yard.spawns[0].z);
  const top = (n: NavNode): boolean => n.y > L2 - 0.2;
  const north = inRect(-4.1, 4.9, -5.5, -4.1, L1 + 0.3);
  const south = inRect(-4.9, 4.1, 4.1, 5.5, L1 + 0.3);
  const all = reach(start);
  assert.ok([...all].some((i) => top(nav[i])), 'nobody can walk to the top');
  assert.ok([...reach(start, north)].some((i) => top(nav[i])), 'the south stair alone does not reach the top');
  assert.ok([...reach(start, south)].some((i) => top(nav[i])), 'the north stair alone does not reach the top');
  assert.equal([...reach(start, (n) => north(n) || south(n))].some((i) => top(nav[i])), false);
});

test('the middle gallery is reachable by three different walks', () => {
  const start = at(yard.spawns[7].x, yard.spawns[7].y, yard.spawns[7].z);
  const gallery = (n: NavNode): boolean => Math.abs(n.y - L1) < 0.3 && Math.abs(n.x) < 7.6 && Math.abs(n.z) < 7.6;
  const south = inRect(-1.9, 1.9, 7.4, 15.1);
  const east = inRect(7.4, 11.1, 3.5, 5.5, L1 - 0.2);
  const west = inRect(-14.1, -7.4, -5.5, -3.5, L1 - 0.2);
  const only = (keep: (n: NavNode) => boolean): boolean => [...reach(start, (n) => (south(n) || east(n) || west(n)) && !keep(n))].some((i) => gallery(nav[i]));
  assert.ok(only(south), 'the south stair');
  assert.ok(only(east), 'the east gantry');
  assert.ok(only(west), 'the west gantry');
});

// Walks to each point in turn with the jump key held, the way a player climbs crates.
function climb(from: [number, number, number], steps: Array<[number, number]>, until: number): number {
  const b = newBody(from[0], from[1], from[2]);
  let k = 0;
  for (let i = 0; i < 60 * 40 && k < steps.length; i++) {
    const [x, z] = steps[k];
    if (Math.hypot(b.x - x, b.z - z) < 0.3 && b.onGround && (k < steps.length - 1 || b.y >= until - 0.05)) k++;
    if (k >= steps.length) break;
    const [tx, tz] = steps[k];
    stepBody(yard, b, { fwd: 1, side: 0, yaw: Math.atan2(b.x - tx, b.z - tz), jump: true, sprint: false, crouch: false }, SIM_DT);
  }
  return b.y;
}

test('crates climb from the floor to the gallery, and from the gallery to the top, by jumping alone', () => {
  assert.ok(climb([12, SLAB, -0.4], [[9.4, -0.4], [8.1, -0.4], [6.5, -0.4]], L1) >= L1 - 0.01);
  assert.ok(climb([-8, L1, 0], [[-5.9, 0.05], [-4.7, -1.1], [-4.6, -2.3], [-3.2, -2.3]], L2) >= L2 - 0.01);
});

test('three cables, each with a clear high end and a lower end on something solid', () => {
  assert.equal(yard.ziplines.length, 3);
  for (const z of yard.ziplines) {
    assert.ok(z.y0 > z.y1 + 1);
    for (const [x, y, zz] of [[z.x0, z.y0, z.z0], [z.x1, z.y1, z.z1]]) {
      assert.ok(Math.abs(x) < 24 && Math.abs(zz) < 24);
      assert.equal(overlapping(yard, x, y, zz, 0.5), false, 'an end is inside something');
      const floor = yard.query(x, zz, x, zz).filter((b) => b.x0 <= x && b.x1 >= x && b.z0 <= zz && b.z1 >= zz && b.y1 <= y).reduce((m, b) => Math.max(m, b.y1), 0);
      assert.ok(y - floor > 0.8 && y - floor < 1.6, `an end hangs ${y - floor} above the floor`);
    }
  }
  assert.equal(worldOf(0).ziplines.length + worldOf(1).ziplines.length, 0);
});

test('footsteps know salt, metal, wood and stone', () => {
  assert.equal(surfaceAt(yard, -20, SLAB - 0.01, 5), 'earth');
  assert.equal(surfaceAt(yard, 0, L1 - 0.01, 4), 'metal');
  assert.equal(surfaceAt(yard, 9.4, SLAB + 1.19, -0.4), 'wood');
  assert.equal(surfaceAt(yard, 0, 0.01, 16), 'earth');
});

const cellOf = (x: number, y: number, z: number): string => `${Math.floor(x / 3)},${Math.floor(z / 3)},${y > L2 - 0.5 ? 2 : y > L1 - 0.5 ? 1 : 0}`;
const mainland = reach(at(yard.spawns[0].x, yard.spawns[0].y, yard.spawns[0].z));
const walkable = new Set([...mainland].map((i) => cellOf(nav[i].x, nav[i].y, nav[i].z)));

test('a bot left to roam covers the whole yard, the galleries and the top, and never stays stuck', () => {
  const s = yard.spawns[0];
  const body = newBody(s.x, s.y, s.z);
  const brain = new BotBrain(yard, nav, mulberry32(5), 0.6, 0);
  const seen = new Set<string>();
  let still = 0;
  let worst = 0;
  let last = [body.x, body.z];
  for (let i = 0; i < 60 * 14400; i++) {
    const o = brain.think(SIM_DT, { x: body.x, y: body.y, z: body.z, crouch: false, hp: 100, weapon: 0, mag: 30 }, [], []);
    stepBody(yard, body, o.input, SIM_DT);
    if (i % 30) continue;
    seen.add(cellOf(body.x, body.y, body.z));
    still = Math.hypot(body.x - last[0], body.z - last[1]) < 0.3 ? still + 0.5 : 0;
    worst = Math.max(worst, still);
    last = [body.x, body.z];
  }
  const covered = [...walkable].filter((c) => seen.has(c)).length;
  assert.ok(covered / walkable.size > 0.85, `covered ${covered} of ${walkable.size} cells`);
  assert.ok([...seen].some((c) => c.endsWith(',2')) && [...seen].some((c) => c.endsWith(',1')), 'never climbed');
  assert.ok(worst < 6, `stood still for ${worst} s`);
});

test('bots playing a match spread over the ground, climb the galleries, and nobody stays stuck', () => {
  const h = new Host(yard, { rnd: mulberry32(11), bots: BOTS_OFF });
  h.addHuman('a', 'a');
  h.handleState('a', { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: h.byPeer('a')!.rc, sh: [] });
  h.handleCmd('a', { c: 'stress', v: 1 });
  const seen = new Set<string>();
  const still = new Map<number, { x: number; z: number; t: number }>();
  let worst = 0;
  for (let i = 0; i < 60 * 600; i++) {
    h.step(SIM_DT);
    if (i % 30) continue;
    for (const e of h.ents.values()) {
      if (e.kind !== 1 || !e.alive) continue;
      seen.add(cellOf(e.body.x, e.body.y, e.body.z));
      // Strafing at somebody in sight is not being stuck; only a bot with nobody to shoot at counts.
      const fighting = ((e.brain as unknown as { target: number }).target ?? -1) >= 0;
      const s = still.get(e.slot);
      if (s && !fighting && Math.hypot(s.x - e.body.x, s.z - e.body.z) < 0.4) {
        worst = Math.max(worst, i / 60 - s.t);
        if (process.env.DBG && i / 60 - s.t > 20 && i % 300 === 0) console.log('stuck', e.slot, e.body.x.toFixed(1), e.body.y.toFixed(1), e.body.z.toFixed(1));
      }
      else still.set(e.slot, { x: e.body.x, z: e.body.z, t: i / 60 });
    }
  }
  const ground = [...walkable].filter((c) => c.endsWith(',0'));
  const covered = ground.filter((c) => seen.has(c)).length;
  assert.ok(covered / ground.length > 0.8, `bots covered ${covered} of ${ground.length} ground cells`);
  assert.ok([...seen].some((c) => c.endsWith(',1')), 'no bot ever climbed to a gallery');
  assert.ok(worst < 30, `a bot stood still for ${worst} s`);
});
