import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS_OFF } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { svOf } from '../src/survival/game.ts';
import { CRATE_COST, DOORS, STATIONS } from '../src/survival/layout.ts';
import { useStation } from '../src/survival/gameuse.ts';
import { PHASE_PREP } from '../src/survival/pack.ts';
import { promptFor } from '../src/survival/prompt.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { advance, Hand } from './survivalbot.ts';

function setup(): { ask: (x: number, z: number, points: number) => ReturnType<typeof promptFor>; sv: ReturnType<typeof svOf> } {
  const h = new Host(instanceOf(0), { rnd: mulberry32(5), bots: BOTS_OFF });
  const hand = new Hand(h, 'p0', 'P');
  h.setMode(MODES.indexOf(SURVIVAL));
  hand.send(64);
  advance(h, 0.5);
  const sv = svOf(h);
  sv.breakMs = 5e5;
  const ask = (x: number, z: number, points: number): ReturnType<typeof promptFor> => {
    const p = [...sv.players.values()][0];
    p.points = points;
    const f = sv.frame();
    const me = f.players[0];
    const use = sv.useState();
    return promptFor({ x, z, y: STATIONS.find((s) => Math.hypot(s.x - x, s.z - z) < 1)?.y ?? 0 }, me, f, use, () => 'Ada', 'VX-7 Rifle', 0);
  };
  return { ask, sv };
}

test('a prompt names the key, the action, the price and, when it cannot be done, what is missing', () => {
  const { ask } = setup();
  const crate = STATIONS.find((s) => s.kind === 'crate')!;
  const at = [crate.x - Math.sin(crate.yaw) * 0.9, crate.z - Math.cos(crate.yaw) * 0.9] as const;
  const poor = ask(at[0], at[1], CRATE_COST - 50)!;
  assert.equal(poor.key, 'V');
  assert.equal(poor.price, CRATE_COST);
  assert.equal(poor.ok, false);
  assert.equal(poor.why, '50 more points');
  const rich = ask(at[0], at[1], CRATE_COST)!;
  assert.equal(rich.ok, true);
  assert.equal(rich.why, null);
});

test('a door says what it opens and costs', () => {
  const { ask } = setup();
  const d = DOORS[0];
  const p = ask(d.x - 0.9, d.z, 0)!;
  assert.equal(p.price, d.cost);
  assert.ok(p.text.includes(String(d.cost)));
});

test('away from everything the calm offers to start the wave and counts who is ready', () => {
  const { ask, sv } = setup();
  assert.equal(sv.phase, PHASE_PREP);
  const p = ask(-6, 13, 0)!;
  assert.equal(p.action, 'Start the wave now');
  assert.equal(p.why, '0 of 1 ready');
});

test('the generator says what it does, what needs it says so, and the crate and whetstone never need it', () => {
  const { ask, sv } = setup();
  const front = (kind: string): [number, number] => {
    const s = STATIONS.find((o) => o.kind === kind)!;
    return [s.x - Math.sin(s.yaw) * 0.9, s.z - Math.cos(s.yaw) * 0.9];
  };
  for (const power of [0, 1]) {
    sv.grid = power;
    for (const kind of ['crate', 'forge']) {
      sv.doors = 127;
      const p = ask(...front(kind), 9000)!;
      assert.ok(p.ok, `${kind} with power ${power}: ${p.text}`);
      const s = STATIONS.find((o) => o.kind === kind)!;
      const me = [...sv.players.values()][0];
      const was = [me.points, me.owned, JSON.stringify(me.wl)];
      useStation(sv, me, sv.host.byPeer('p0')!, { kind: 'station', id: s.id });
      assert.ok(me.points < (was[0] as number), `${kind} takes the points it asked for`);
      assert.notDeepEqual([me.owned, JSON.stringify(me.wl)], was.slice(1), `${kind} gives something`);
    }
    const trap = ask(...front('trap'), 9000)!;
    assert.equal(trap.ok, power === 1, trap.text);
    if (power === 0) assert.equal(trap.why, 'start the generator first');
  }
  sv.grid = 0;
  assert.match(ask(...front('power'), 9000)!.text, /start the generator/);
  sv.grid = 1;
  assert.equal(ask(...front('power'), 9000)!.ok, false);
});
