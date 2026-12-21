import test from 'node:test';
import assert from 'node:assert/strict';
import { SIM_DT, SPRINT } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { MAP_COUNT, MAP_LABELS, navOf, worldOf } from '../src/maps.ts';
import { acceptsMap, MODE_BOMB, MODES } from '../src/modes.ts';
import { distancesFrom } from '../src/mapkit/graph.ts';
import { findPath, nearestNode } from '../src/nav.ts';
import { BOMB_MAP } from '../src/bomb/map.ts';
import { matchOf } from '../src/bomb/mode.ts';
import { siteIn } from '../src/bomb/layout.ts';
import { dropSpot } from '../src/bomb/dropspot.ts';
import { bombLayoutOf } from '../src/bomb/layouts.ts';
import { ATTACK_SPAWNS, DEFEND_SPAWNS, isOpen, JUNCTION_LAYOUT as L, JUNCTION_MAP, SIGNAL_BOX, SITES, STATION, UP } from '../src/bomb/junction.ts';
import { MAP_INFO } from '../src/ui/start.ts';
import { teamOfEnt } from '../src/teams.ts';
import { BOMB_REV, PROTO_JUNCTION, sameVersion, type StateMsg } from '../src/wire.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

const world = worldOf(JUNCTION_MAP);
const nav = navOf(JUNCTION_MAP);
type Spot = { x: number; y?: number; z: number };
const node = (s: Spot): number => nearestNode(nav, s.x, s.y ?? 0, s.z);
const seconds = (from: Spot, to: Spot): number => distancesFrom(nav, [node(from)])[node(to)] / SPRINT;
const [attack, defend] = L.centres;

test('Kestrel Junction is map 6, a 5v5 map next to Quarry Gate, and the map picker lists it', () => {
  assert.equal(MAP_COUNT, 7);
  assert.equal(MAP_LABELS[JUNCTION_MAP], 'Kestrel Junction (5v5)');
  assert.equal(world.name, 'Kestrel Junction');
  assert.ok(acceptsMap(MODES[MODE_BOMB], JUNCTION_MAP) && acceptsMap(MODES[MODE_BOMB], BOMB_MAP));
  assert.equal(bombLayoutOf(JUNCTION_MAP), L);
  assert.ok(MAP_INFO.some((m) => m.id === JUNCTION_MAP && m.title === 'Kestrel Junction'));
});

test('both sites are open ground inside their zones, and a charge on an upper floor over a site is not on it', () => {
  for (const [i, s] of SITES.entries()) {
    assert.ok(isOpen(s.at.x, s.at.z), `site ${s.name} is in a block`);
    assert.equal(siteIn(L, s.at.x, s.at.z), i);
    assert.equal(siteIn(L, s.at.x, s.at.z, s.at.z > 0 ? 0 : UP + 1), -1);
  }
  assert.ok(Math.hypot(SITES[0].at.x - SITES[1].at.x, SITES[0].at.z - SITES[1].at.z) > 60);
});

test('every spawn, site, hold, staging and call-out spot is on the walkable graph and reached from both spawns', () => {
  const spots: Array<[string, Spot]> = [
    ...ATTACK_SPAWNS.map((s, i): [string, Spot] => [`attack spawn ${i}`, s]), ...DEFEND_SPAWNS.map((s, i): [string, Spot] => [`defend spawn ${i}`, s]),
    ...SITES.map((s): [string, Spot] => [`site ${s.name}`, s.at]), ...L.holds.map((h, i): [string, Spot] => [`hold ${i}`, h.at]),
    ...L.stages.map((s, i): [string, Spot] => [`stage ${i}`, s]), ...(L.flanks ?? []).map((s, i): [string, Spot] => [`flank ${i}`, s]), ...(L.calls ?? []).map((s, i): [string, Spot] => [`call ${i}`, s]),
  ];
  for (const [name, s] of spots) {
    const n = node(s);
    assert.ok(n >= 0, `${name} has no node`);
    const p = nav[n];
    assert.ok(Math.hypot(p.x - s.x, p.z - s.z) < 2.5 && Math.abs(p.y - (s.y ?? 0)) < 1, `${name} snaps to a node ${p.x},${p.y},${p.z} away from it`);
    for (const from of [attack, defend]) assert.ok(findPath(nav, node(from), n).length > 0, `${name} cannot be walked to`);
  }
});

test('the station and the signal box have upper floors a body walks onto, and the railway bridge has a way underneath', () => {
  const inside = (r: { x0: number; x1: number; z0: number; z1: number }, y: number): number => nav.filter((n) => n.x > r.x0 && n.x < r.x1 && n.z > r.z0 && n.z < r.z1 && Math.abs(n.y - y) < 0.3).length;
  assert.ok(inside(STATION, UP) > 40 && inside(STATION, 0) > 40, 'two floors in the station');
  assert.ok(inside(SIGNAL_BOX, UP) > 10 && inside(SIGNAL_BOX, 0) > 10, 'two floors in the signal box');
  const under = nav.filter((n) => n.x > -66 && n.x < -56 && n.z > -18 && n.z < -6 && n.y < 0.3);
  const over = nav.filter((n) => n.x > -66 && n.x < -56 && n.z > -18 && n.z < -6 && Math.abs(n.y - UP) < 0.3);
  assert.ok(under.length > 10 && over.length > 10, 'the bridge carries the railway over the lane under it');
  assert.ok(findPath(nav, node({ x: 0, z: 20 }), node({ x: 0, y: UP, z: 0 })).length > 0, 'the station stair goes up');
});

test('a carrier shot in the air over the railway or an upper floor drops the charge on that floor, not in the street under it', () => {
  const bank = dropSpot(world, { x: -40, y: UP + 0.6, z: -12 }, false);
  assert.ok(Math.abs(bank.y - UP) < 0.01 && bank.x === -40 && bank.z === -12, `on the bank: ${JSON.stringify(bank)}`);
  assert.ok(Math.abs(dropSpot(world, { x: -10, y: UP + 0.5, z: 4 }, false).y - UP) < 0.01, 'on the station floor upstairs');
  assert.equal(dropSpot(world, { x: 0, y: 0.6, z: 20 }, false).y, 0);
  assert.ok(dropSpot(world, { x: 0, y: 1.6, z: -24 }, false).y > 0.5, 'on the square stair');
});

// The timings the map was laid out for, at a sprint along the walkable graph; MAKING-A-MAP.md has the table.
test('attackers reach each site in 18 to 25 s, defenders get there well first, and a rotation takes 12 to 18 s', () => {
  for (const s of SITES) {
    const a = seconds(attack, s.at);
    const d = seconds(defend, s.at);
    assert.ok(a >= 18 && a <= 25, `attack to ${s.name}: ${a.toFixed(1)} s`);
    assert.ok(a - d >= 6, `defence to ${s.name}: ${d.toFixed(1)} s`);
  }
  const rot = seconds(SITES[0].at, SITES[1].at);
  assert.ok(rot >= 12 && rot <= 18, `rotation ${rot.toFixed(1)} s`);
});

test('a page that knows Kestrel Junction is let in, and one from before it moves the next 5v5 match to Quarry Gate', () => {
  assert.ok(sameVersion({ pv: PROTO_JUNCTION }));
  const state = (h: Host, peer: string, mk?: number): void => {
    const msg: StateMsg = { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: h.byPeer(peer)!.rc, sh: [], bz: BOMB_REV, ...(mk === undefined ? {} : { mk }) };
    h.handleState(peer, msg);
  };
  const h = new Host(worldOf(0), { rnd: mulberry32(5), bots: 0 });
  h.addHuman('new', 'New');
  state(h, 'new', MAP_COUNT);
  h.setMode(MODE_BOMB);
  h.setMap(JUNCTION_MAP, true);
  assert.equal(h.world.id, JUNCTION_MAP);
  const roster = (): { pv: number; oj?: number } => JSON.parse(h.buildRoster());
  assert.equal(roster().pv, PROTO_JUNCTION);
  assert.equal(roster().oj, undefined);
  h.addHuman('old', 'Old');
  state(h, 'old');
  assert.ok(h.byPeer('old')!.away, 'the old page stands by on a map it cannot draw');
  assert.equal(roster().oj, 1);
  assert.equal(h.world.id, JUNCTION_MAP, 'the match under way goes on');
  h.endRound();
  for (let i = 0; i < 30 / SIM_DT && h.world.id === JUNCTION_MAP; i++) h.step(SIM_DT);
  assert.equal(h.world.id, BOMB_MAP, 'the next match is on Quarry Gate');
  h.setMap(JUNCTION_MAP, true);
  assert.equal(h.world.id, BOMB_MAP, 'nobody can move the room back while the old page is here');
});

// Ten bots, seeded, a few rounds: both sites see a charge, both sides win, and no bot stands stuck against a wall.
test('ten bots play Kestrel Junction: they plant on both sites, both sides win rounds, and none is stuck', () => {
  let s = 7919;
  const rnd = (): number => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const h = new Host(worldOf(0), { rnd, bots: 10 });
  h.stress = false;
  h.setMode(MODE_BOMB);
  h.setMap(JUNCTION_MAP, true);
  const m = matchOf(h);
  const sites = new Set<number>();
  const sides = new Set<boolean>();
  let was: unknown = null;
  let worst = 0;
  const still = new Map<number, { x: number; z: number; t: number }>();
  for (let i = 0; i < (10 * 60) / SIM_DT; i++) {
    h.step(SIM_DT);
    if (i % 3 === 0) h.buildSnapshot();
    if (m.planted) sites.add(m.planted.site);
    if (m.ended && m.ended !== was) sides.add(m.ended[0] === m.attackers);
    was = m.ended;
    if (i % 30 !== 0 || m.phase !== 2) continue;
    for (const e of h.ents.values()) {
      const p = still.get(e.slot);
      if (!e.alive || !p || Math.hypot(e.body.x - p.x, e.body.z - p.z) > 1.5) still.set(e.slot, { x: e.body.x, z: e.body.z, t: i * SIM_DT });
      else if ((e.brain as unknown as { walker: { stuckCount: number } }).walker.stuckCount >= 3) worst = Math.max(worst, i * SIM_DT - p.t);
    }
  }
  assert.deepEqual([...sites].sort(), [0, 1], 'charges go down on both sites');
  assert.equal(sides.size, 2, 'attack and defence both win rounds');
  assert.ok(worst < 6, `a bot stood stuck for ${worst.toFixed(1)} s`);
  assert.ok([...h.ents.values()].filter((e) => teamOfEnt(e) === 0).length === 5);
});
