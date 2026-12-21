import assert from 'node:assert/strict';
import test from 'node:test';
import { SIM_DT } from '../src/consts.ts';
import { Host, type HostEnt } from '../src/host.ts';
import { worldOf } from '../src/maps.ts';
import { MODE_BOMB } from '../src/modes.ts';
import { matchOf } from '../src/bomb/mode.ts';
import { planFor, STOP_REACH, type PlanView } from '../src/bomb/botplan.ts';
import { SITES } from '../src/bomb/map.ts';
import { PH_PLANTED } from '../src/bomb/pack.ts';
import { ATTACK, DEFEND, DEFUSE_MS, END_DEFUSE, FREEZE_MS, PLANT_MS } from '../src/bomb/rules.ts';
import { PLAYING_BIT, teamOfEnt } from '../src/teams.ts';
import { BOMB_REV } from '../src/wire.ts';
import { stand } from './bombmatch.ts';

const view = (o: Partial<PlanView>): PlanView => ({ side: ATTACK, index: 0, carrier: false, site: 0, planted: { x: -27, z: -25 }, dropped: null, fetch: false, threat: -1, push: true, defuser: null, reach: false, ...o });

test('after a plant the guards watch the charge and the way in, and a defuser pulls every attacker in reach onto them', () => {
  const guards = [0, 1, 2, 3, 4].map((i) => planFor(view({ index: i })));
  assert.ok(guards.every((o) => o.prey === undefined && !o.urgent), 'no defuser: they hold');
  assert.ok(guards.some((o) => o.look.x === -27 && o.look.z === -25), 'some of them look at the charge');
  assert.ok(guards.some((o) => o.look.x !== -27), 'the rest watch the approach');
  const stop = planFor(view({ index: 3, defuser: { slot: 7 }, reach: true }));
  assert.equal(stop.prey, 7);
  assert.equal(stop.urgent, true);
  assert.deepEqual([stop.x, stop.z], [-27, -25], 'they go to the charge');
  assert.equal(planFor(view({ index: 3, defuser: { slot: 7 }, reach: false })).prey, undefined, 'one too far away keeps its post');
  assert.equal(planFor(view({ side: DEFEND, defuser: { slot: 7 }, reach: true })).prey, undefined, 'defenders are not told to stop a defuse');
});

function host(seed: number): { h: Host; m: ReturnType<typeof matchOf>; me: HostEnt; guards: HostEnt[] } {
  let s = seed;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const h = new Host(worldOf(0), { rnd, bots: 2 });
  h.stress = false;
  h.addHuman('a', 'a');
  h.handleState('a', { n: 1, p: [0, 0, 0, 0, 0], f: PLAYING_BIT, w: 0, rc: h.byPeer('a')!.rc, sh: [], bz: BOMB_REV });
  h.setMode(MODE_BOMB);
  const m = matchOf(h);
  const me = h.byPeer('a')!;
  const step = (ms: number, each?: () => void): void => {
    for (let i = 0; i < ms / 1000 / SIM_DT - 1e-6; i++) {
      each?.();
      h.step(SIM_DT);
    }
  };
  step(100);
  m.round = teamOfEnt(me) === 0 ? 13 : 1;
  step(100);
  me.protectUntil = 0;
  step(FREEZE_MS + 100);
  const guards = [...h.ents.values()].filter((e) => e.kind === 1 && m.sideOfEnt(e) === ATTACK && e.alive);
  return { h, m, me, guards };
}

// Attackers are around the site when somebody starts defusing; the charge is put down by the bot that carried it.
function defuseAttempt(seed: number): { stopped: boolean; ordered: number; planted: boolean } {
  const { h, m, me, guards } = host(seed);
  const at = SITES[0].at;
  const carrier = guards[0];
  m.carrier = carrier.slot;
  m.using.add(carrier.slot);
  const run = (ms: number, each?: () => void): void => {
    for (let i = 0; i < ms / 1000 / SIM_DT - 1e-6; i++) {
      each?.();
      h.step(SIM_DT);
    }
  };
  run(PLANT_MS + 300, () => { stand(carrier, at.x, at.z); carrier.body.onGround = true; });
  m.using.delete(carrier.slot);
  if (m.phase !== PH_PLANTED || !m.planted) return { stopped: false, ordered: 0, planted: false };
  const p = m.planted;
  guards.forEach((g, i) => stand(g, p.x + Math.sin(i * 1.3) * 9, p.z + 6 + Math.cos(i * 1.3) * 5 + 4));
  me.hp = 100;
  m.using.add(me.slot);
  let ordered = 0;
  let sawWork = false;
  run(DEFUSE_MS + 500, () => {
    if (me.alive) stand(me, p.x + 0.5, p.z);
    if (m.work?.slot === me.slot) sawWork = true;
    if (sawWork && me.alive) ordered = Math.max(ordered, guards.filter((g) => g.alive && m.botOrder(g)?.prey === me.slot).length);
  });
  return { stopped: !(m.ended && m.ended[1] === END_DEFUSE), ordered, planted: sawWork };
}

test('with attackers near, a defuse is stopped in most games and they all turn on the defuser', () => {
  let stopped = 0;
  const seeds = [3, 5, 7, 11, 13, 17, 19, 23];
  for (const seed of seeds) {
    const r = defuseAttempt(seed);
    assert.ok(r.planted, `seed ${seed}: the defuse began`);
    assert.ok(r.ordered >= 3, `seed ${seed}: attackers were told to stop it (${r.ordered})`);
    if (r.stopped) stopped++;
  }
  assert.ok(stopped >= seeds.length - 2, `the defuse was stopped in ${stopped} of ${seeds.length}`);
});
