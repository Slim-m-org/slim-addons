import test from 'node:test';
import assert from 'node:assert/strict';
import { ATTACK_SPAWNS, BOMB_MAP, buildGate, DEFEND_SPAWNS, OPEN, SITES, siteAt } from '../src/bomb/map.ts';
import { HOLDS, planFor, STAGES, type PlanView } from '../src/bomb/botplan.ts';
import { ATTACK, DEFEND } from '../src/bomb/rules.ts';
import { worldOf } from '../src/maps.ts';
import { buildNav, findPath, nearestNode, type NavNode } from '../src/nav.ts';
import { PH_PLANTED } from '../src/bomb/pack.ts';
import { END_BLAST, END_DEFUSE } from '../src/bomb/rules.ts';
import { bombHost, run, stand } from './bombmatch.ts';
import { teamOfEnt } from '../src/teams.ts';
import { FREEZE_MS } from '../src/bomb/rules.ts';

const world = buildGate();
let nav: NavNode[] | null = null;
const navOf = (): NavNode[] => (nav ??= buildNav(world));
const solidAt = (x: number, z: number): boolean => world.boxes.some((b) => !b.ramp && b.y0 < 1.5 && b.y1 > 0.2 && x > b.x0 - 0.36 && x < b.x1 + 0.36 && z > b.z0 - 0.36 && z < b.z1 + 0.36);
const reach = (a: { x: number; z: number }, b: { x: number; z: number }): boolean => {
  const n = navOf();
  const from = nearestNode(n, a.x, 0, a.z);
  const to = nearestNode(n, b.x, 0, b.z);
  return from >= 0 && to >= 0 && findPath(n, from, to).length > 0;
};

test('the map is registered under its own id', () => {
  assert.equal(worldOf(BOMB_MAP).id, BOMB_MAP);
  assert.equal(worldOf(BOMB_MAP).name, 'Quarry Gate');
});

test('both sites lie on open floor, apart from each other and from both spawns', () => {
  for (const s of SITES) {
    assert.equal(siteAt(s.at.x, s.at.z), SITES.indexOf(s));
    assert.ok(OPEN.some((r) => s.zone.x0 >= r.x0 && s.zone.x1 <= r.x1 && s.zone.z0 >= r.z0 && s.zone.z1 <= r.z1), `site ${s.name} is inside the open floor`);
    assert.ok(!solidAt(s.at.x, s.at.z), `site ${s.name} centre is clear to stand on`);
  }
  assert.ok(Math.hypot(SITES[0].at.x - SITES[1].at.x, SITES[0].at.z - SITES[1].at.z) > 40);
});

test('no spawn is inside a wall or on a site', () => {
  for (const s of [...ATTACK_SPAWNS, ...DEFEND_SPAWNS]) {
    assert.ok(!solidAt(s.x, s.z), `spawn ${s.x},${s.z}`);
    assert.equal(siteAt(s.x, s.z), -1);
  }
});

test('the attackers can walk to both sites and to the defenders, and every defender hold can be reached', () => {
  const att = ATTACK_SPAWNS[0];
  for (const s of SITES) assert.ok(reach(att, s.at), `attack spawn to ${s.name}`);
  assert.ok(reach(att, DEFEND_SPAWNS[0]), 'attack spawn to defend spawn');
  for (const h of HOLDS) assert.ok(reach(DEFEND_SPAWNS[0], h.at), `defend spawn to hold ${h.at.x},${h.at.z}`);
});

test('the defenders can reach both sites before the attackers', () => {
  const steps = (a: { x: number; z: number }, b: { x: number; z: number }): number => findPath(navOf(), nearestNode(navOf(), a.x, 0, a.z), nearestNode(navOf(), b.x, 0, b.z)).length;
  for (const s of SITES) assert.ok(steps(DEFEND_SPAWNS[0], s.at) < steps(ATTACK_SPAWNS[0], s.at), `defenders get to ${s.name} first`);
});

const view = (o: Partial<PlanView>): PlanView => ({ side: ATTACK, index: 0, carrier: false, site: 0, planted: null, dropped: null, fetch: false, threat: -1, push: true, defuser: null, reach: false, ...o });

test('the carrier walks to the chosen site, and the rest of the attack goes with it', () => {
  for (const site of [0, 1]) {
    const c = planFor(view({ carrier: true, site }));
    assert.deepEqual([c.x, c.z], [SITES[site].at.x, SITES[site].at.z]);
    assert.ok(c.urgent, 'the carrier does not stop to chase');
    for (let i = 1; i < 5; i++) {
      const o = planFor(view({ index: i, site }));
      assert.ok(Math.hypot(o.x - SITES[site].at.x, o.z - SITES[site].at.z) < 8, 'escorts stay near the site');
    }
  }
});

test('before it pushes, the attack gathers at the mouth of the lane to its site', () => {
  for (const site of [0, 1]) {
    const o = planFor(view({ carrier: true, site, push: false }));
    assert.ok(Math.hypot(o.x - STAGES[site].x, o.z - STAGES[site].z) < 4);
    assert.ok(reach(ATTACK_SPAWNS[0], STAGES[site]) && reach(STAGES[site], SITES[site].at));
  }
});

test('a dropped charge is fetched by the attacker nearest to it', () => {
  const o = planFor(view({ dropped: { x: 3, z: 4 }, fetch: true }));
  assert.deepEqual([o.x, o.z], [3, 4]);
});

test('defenders spread over both sites, rotate to the one under attack, and go for a planted charge', () => {
  const spots = [0, 1, 2, 3, 4].map((index) => planFor(view({ side: DEFEND, index })));
  assert.ok(spots.some((o) => o.x < -15), 'somebody holds A');
  assert.ok(spots.some((o) => o.x > 15), 'somebody holds B');
  for (const threat of [0, 1]) {
    const near = [0, 1, 2, 3, 4].map((index) => planFor(view({ side: DEFEND, index, threat }))).filter((o) => Math.hypot(o.x - SITES[threat].at.x, o.z - SITES[threat].at.z) < 9);
    assert.equal(near.length, 4, `four of five end up on ${SITES[threat].name} when it is hit, one stays on the other site`);
  }
  const p = planFor(view({ side: DEFEND, index: 2, planted: { x: -27, z: -25 } }));
  assert.deepEqual([p.x, p.z], [-27, -25]);
});

// One person on the given side who cannot be hurt and stays out of the way, the person's bot teammates out of the round, and five bots against them.
function withBots(side: number) {
  const { h, m, ents } = bombHost(2, 'a');
  const me = ents[0];
  const team = teamOfEnt(me);
  m.round = (side === ATTACK) === (team === 0) ? 1 : 13;
  run(h, 100);
  for (const e of h.ents.values()) {
    if (e === me || teamOfEnt(e) !== team) continue;
    e.protectUntil = 0;
    h.blast(e, 999, [e.body.x, e.body.y, e.body.z]);
  }
  const park = side === ATTACK ? { x: 0, z: 38 } : { x: 0, z: -38 };
  const hold = () => {
    me.protectUntil = Infinity;
    if (!m.planted || side === DEFEND) stand(me, park.x, park.z);
  };
  return { h, m, me, hold };
}

// What one round came to: the site a charge went down on, and how it ended.
function watchRound(h: ReturnType<typeof withBots>['h'], m: ReturnType<typeof withBots>['m'], ms: number, each: () => void): { site: number; why: number } {
  let site = -1;
  let why = -1;
  run(h, ms, () => {
    each();
    if (m.planted && site < 0) site = m.planted.site;
    if (m.ended && why < 0) why = m.ended[1];
  });
  return { site, why };
}

for (const site of [0, 1]) {
  test(`attacking bots carry the charge to site ${SITES[site].name} and plant it`, () => {
    const { h, m, me, hold } = withBots(DEFEND);
    m.site = site;
    const out = watchRound(h, m, 100 * 1000, hold);
    assert.equal(out.site, site, 'planted on the chosen site');
    assert.equal(out.why, END_BLAST, 'nobody defuses, so it goes off');
    assert.ok(m.score[1 - teamOfEnt(me)] === 1);
  });
}

test('defending bots go to a planted charge and defuse it', () => {
  const { h, m, me, hold } = withBots(ATTACK);
  m.carrier = me.slot;
  run(h, FREEZE_MS + 200, hold);
  const at = SITES[1].at;
  m.using.add(me.slot);
  run(h, 3500, () => stand(me, at.x, at.z));
  m.using.delete(me.slot);
  assert.equal(m.phase, PH_PLANTED);
  const out = watchRound(h, m, 41000, () => {
    hold();
    stand(me, 0, 38);
  });
  assert.equal(out.why, END_DEFUSE);
});

test('ten bots play rounds out: they buy, plant, both teams win rounds', () => {
  const { h, m } = bombHost(2);
  const sites = new Set<number>();
  const wins = [0, 0];
  let bought = false;
  let was: unknown = null;
  run(h, 15 * 60 * 1000, () => {
    if (m.planted) sites.add(m.planted.site);
    if (m.ended && m.ended !== was) wins[m.ended[0]]++;
    was = m.ended;
    if (!bought) bought = [...h.ents.values()].some((e) => m.kitOf(e).prim >= 0 || m.kitOf(e).armor > 0);
  });
  assert.ok(wins[0] + wins[1] >= 10, `rounds played ${wins}`);
  assert.ok(bought, 'bots spend their money');
  assert.deepEqual([...sites].sort(), [0, 1], 'charges go down on both sites');
  assert.ok(wins[0] > 0 && wins[1] > 0, `both teams win rounds: ${wins}`);
});
