import test from 'node:test';
import assert from 'node:assert/strict';
import { creekZ, PINE_MAP, riverDepth, riverSurface, SHORE_TOP } from '../src/creek.ts';
import { creekOf } from '../src/creekwater.ts';
import { BOTS_ALONE, EYE_CROUCH, SIM_DT } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { MAP_COUNT, worldOf } from '../src/maps.ts';
import { FLAG_PLAYING, PINE_REV, PROTO, PROTO_PINE, sameVersion, type StateMsg } from '../src/wire.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

const world = worldOf(PINE_MAP);
const t = world.terrain!;
const creek = creekOf(t);
const rowOf = (x: number) => creek.rows[Math.round((x + 134) / 0.5)];

test('one river runs the whole valley: water at every step from wall to wall, never a dry gap', () => {
  for (let x = -100; x <= 100; x += 0.5) {
    const r = rowOf(x);
    assert.ok(r && r.fade === 1, `no water at ${x}`);
    assert.ok(r.to - r.from > 3 && r.to - r.from < 18, `width ${r.to - r.from} at ${x}`);
  }
});

test('the water only ever falls downstream, and steps down at the rapids', () => {
  let last = Infinity;
  let steps = 0;
  for (let x = -130; x <= 130; x += 0.5) {
    const level = riverSurface(x);
    assert.ok(level <= last + 1e-9, `climbs at ${x}`);
    if (last - level > 0.012) steps++;
    last = level;
  }
  assert.ok(steps >= 8, `${steps} steep half-metres`);
  assert.ok(riverSurface(-100) - riverSurface(100) > 0.3);
});

// The water level changes a little across one ground cell, and the ridge term leaves under a millimetre along z = 0.
test('inside the walls the water is as deep at x as at -x, and the ground away from the river is the same', () => {
  for (let x = -100; x <= 100; x += 1.7) {
    assert.ok(Math.abs(riverDepth(x) - riverDepth(-x)) < 1e-9);
    for (const d of [-26, -14, -6, -4, -2, 0, 2, 4, 6, 14, 26]) {
      const z = creekZ(x) + d;
      const [a, b] = [creek.depthAt(x, z), creek.depthAt(-x, -z)];
      if (a > 0 || b > 0) assert.ok(Math.abs(a - b) < 1.5e-2, `depth ${a} against ${b} at ${x},${z}`);
      if (Math.abs(d) > 24) assert.ok(Math.abs(t.height(x, z) - t.height(-x, -z)) < 2e-3, `ground at ${x},${z}`);
    }
  }
});

// Cover on the banks, the cabins and the bastion stand here, so a seat's ground must not be higher than its twin's.
test('inside the walls, ground standing well above the water is the same height at x and -x', () => {
  let checked = 0;
  for (let x = -99; x <= 99; x += 0.7) {
    for (let d = -24; d <= 24; d += 0.35) {
      const z = creekZ(x) + d;
      const [a, b] = [t.height(x, z), t.height(-x, -z)];
      if (a - riverSurface(x) <= SHORE_TOP || b - riverSurface(-x) <= SHORE_TOP) continue;
      checked++;
      assert.ok(Math.abs(a - b) < 2e-3, `ground ${a} against ${b} at ${x},${z}`);
    }
  }
  assert.ok(checked > 4000, `only ${checked} points checked`);
});

test('no water anywhere a player can walk is deep enough to reach a crouched eye, and the pools are real', () => {
  let deepest = 0;
  for (let x = -100; x <= 100; x += 0.5) for (let z = -30; z <= 30; z += 0.5) deepest = Math.max(deepest, creek.depthAt(x, z) || 0);
  assert.ok(deepest <= EYE_CROUCH - 0.2, `deepest ${deepest}`);
  for (const x of [-84, -40, 40]) assert.ok(creek.depthAt(x, creekZ(x)) > 0.45, `pool at ${x}`);
});

test('fords: the island arms and the downstream bars are shallow enough to wade', () => {
  for (const [x, dz] of [[0, 4.5], [0, -4.5], [26, 0], [70, 0]]) {
    const d = creek.depthAt(x, creekZ(x) + dz);
    assert.ok(d > 0 && d < 0.4, `depth ${d} at ${x}`);
  }
});

test('the middle pickup lies dry on the island, and no spawn, pickup, tree, rock or log stands in the water', () => {
  assert.ok(creek.depthAt(0, 0) < -0.2, 'the island is under water');
  for (const s of world.spawns) assert.ok(!(creek.depthAt(s.x, s.z) > -0.2), `spawn ${s.x},${s.z}`);
  for (const p of world.pickups) assert.ok(!(creek.depthAt(p.x, p.z) > -0.2), `pickup ${p.x},${p.z}`);
  const f = world.forest!;
  for (const p of [...f.trees, ...f.rocks, ...f.logs, ...f.thickets]) assert.ok(!(creek.depthAt(p.x, p.z) > -0.1), `prop at ${p.x},${p.z}`);
});

test('the creek field is laid where the ground was cut: every wet row stands over its own bed', () => {
  for (const r of creek.rows) {
    if (!r || r.fade < 1) continue;
    assert.ok(r.level > t.height(r.x, r.z) || Math.abs(r.x) < 12, `row ${r.x}`);
    assert.equal(creek.surfaceAt(r.x), r.level);
  }
});

test('a practice bot wades the river on its way about, both ways across', () => {
  const h = new Host(world, { rnd: mulberry32(1), bots: BOTS_ALONE });
  h.addHuman('a', 'Ada');
  state(h, 'a', PINE_REV);
  const bot = [...h.ents.values()].find((e) => e.kind === 1)!;
  let wet = 0;
  let crossings = 0;
  let side = Math.sign(bot.body.z - creekZ(bot.body.x));
  for (let i = 0; i < 180 / SIM_DT; i++) {
    h.step(SIM_DT);
    if (creek.wet(bot.body.x, bot.body.z)) wet++;
    const now = Math.sign(bot.body.z - creekZ(bot.body.x));
    if (now !== 0 && now !== side) [crossings, side] = [crossings + 1, now];
  }
  assert.ok(wet > 30 && crossings >= 2, `${wet} ticks in the water, ${crossings} crossings`);
});

function state(h: Host, peer: string, pr?: number, f = FLAG_PLAYING): void {
  const msg: StateMsg = { n: 1, p: [0, 0, 0, 0, 0], f, w: 0, rc: h.byPeer(peer)!.rc, sh: [], mk: MAP_COUNT, ...(pr === undefined ? {} : { pr }) };
  h.handleState(peer, msg);
}

test('a room on Pine Ridge says its own version, and a page never follows a Pine Ridge room that does not', () => {
  assert.ok(sameVersion({ pv: PROTO_PINE, o: [PINE_MAP, 0, 0] }));
  assert.ok(!sameVersion({ pv: PROTO, o: [PINE_MAP, 0, 0] }), 'an old host on Pine Ridge has the old valley');
  assert.ok(sameVersion({ pv: PROTO, o: [0, 0, 0] }));
  const h = new Host(worldOf(0), { rnd: mulberry32(5), bots: 0 });
  h.addHuman('new', 'New');
  state(h, 'new', PINE_REV);
  h.setMap(PINE_MAP, true);
  assert.equal(h.world.id, PINE_MAP);
  const roster = JSON.parse(h.buildRoster()) as { pv: number; op?: number };
  assert.equal(roster.pv, PROTO_PINE);
  assert.equal(roster.op, undefined);
});

test('a page from before the river keeps the room off Pine Ridge, and a duel there moves to Arena when it starts over', () => {
  const h = new Host(worldOf(0), { rnd: mulberry32(5), bots: 0 });
  h.addHuman('new', 'New');
  state(h, 'new', PINE_REV);
  h.addHuman('old', 'Old');
  state(h, 'old');
  h.setMap(PINE_MAP, true);
  assert.equal(h.world.id, 0, 'a vote for Pine Ridge is refused while the old page is here');
  assert.equal((JSON.parse(h.buildRoster()) as { op?: number }).op, 1, 'and the roster says why');

  const g = new Host(worldOf(0), { rnd: mulberry32(5), bots: 0 });
  g.addHuman('new', 'New');
  state(g, 'new', PINE_REV);
  g.setMap(PINE_MAP, true);
  g.addHuman('late', 'Late');
  state(g, 'late');
  assert.ok(g.byPeer('late')!.away || g.world.id === 0, 'the old page stands by on ground it cannot draw');
  g.endRound();
  for (let i = 0; i < 30 / SIM_DT && g.world.id === PINE_MAP; i++) g.step(SIM_DT);
  assert.equal(g.world.id, 0, 'the next round is on Arena');
});

const opOf = (h: Host): number | undefined => (JSON.parse(h.buildRoster()) as { op?: number }).op;

// Two new pages already dueling on Pine Ridge, then an old page that has to wait for a seat.
function pineDuelThenOldPage(): Host {
  const h = new Host(worldOf(0), { rnd: mulberry32(5), bots: 0 });
  for (const peer of ['a', 'b']) {
    h.addHuman(peer, peer);
    state(h, peer, PINE_REV);
  }
  h.setMap(PINE_MAP, true);
  for (const peer of ['a', 'b']) state(h, peer, PINE_REV);
  h.addHuman('old', 'Old');
  state(h, 'old');
  return h;
}

const finishRound = (h: Host): void => {
  h.endRound();
  for (let i = 0; i < 30 / SIM_DT && h.world.id === PINE_MAP; i++) h.step(SIM_DT);
};

test('an old page arriving at a duel under way on Pine Ridge stands by, and the round finishes there before the room moves to Arena', () => {
  const h = pineDuelThenOldPage();
  assert.equal(h.byPeer('old')!.away, true, 'the old page cannot draw the river, so it stands by');
  assert.equal(h.world.id, PINE_MAP, 'the round under way goes on');
  assert.equal(opOf(h), 1, 'and the roster says the next round moves');
  finishRound(h);
  assert.equal(h.world.id, 0, 'after the intermission the room is on Arena');
});

test('a vote that only changes bots or level keeps a round on Pine Ridge going while an old page waits', () => {
  const h = pineDuelThenOldPage();
  h.applyPlan({ ...h.plan(), bots: 1, level: h.level === 0 ? 1 : 0 });
  assert.equal(h.world.id, PINE_MAP, 'the vote kept the map, so the round finishes first');
  finishRound(h);
  assert.equal(h.world.id, 0);
});

for (const bots of [0, BOTS_ALONE]) {
  test(`a host alone on Pine Ridge (bots ${bots}) with an old page in the menu moves to Arena rather than wait out a round`, () => {
    const h = new Host(worldOf(0), { rnd: mulberry32(5), bots });
    h.addHuman('new', 'New');
    state(h, 'new', PINE_REV);
    h.setMap(PINE_MAP, true);
    state(h, 'new', PINE_REV);
    h.addHuman('old', 'Old');
    state(h, 'old', undefined, 0);
    assert.equal(h.byPeer('old')!.waiting, true, 'the old page is still in the menu');
    assert.equal([...h.ents.values()].some((e) => e.kind === 1), bots !== 0, 'the practice bots are there when asked for');
    for (let i = 0; i < 3 && h.world.id === PINE_MAP; i++) h.step(SIM_DT);
    assert.equal(h.world.id, 0);
  });
}
