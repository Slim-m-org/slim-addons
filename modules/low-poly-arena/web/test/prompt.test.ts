import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS_OFF } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { svOf } from '../src/survival/game.ts';
import { CRATE_COST, DOORS, STATIONS } from '../src/survival/layout.ts';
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
    return promptFor({ x, z, y: 0 }, me, f, use, () => 'Ada', 'VX-7 Rifle', 0);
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

test('a wall for a blade you own never offers ammunition', () => {
  const { ask, sv } = setup();
  const wall = STATIONS.find((s) => s.kind === 'wall' && s.label === 'Kestrel Blade');
  if (!wall) return;
  const p = [...sv.players.values()][0];
  p.owned |= 1 << wall.item;
  sv.doors = 0xffff;
  const at = [wall.x - Math.sin(wall.yaw) * 0.9, wall.z - Math.cos(wall.yaw) * 0.9] as const;
  const got = ask(at[0], at[1], 5000)!;
  assert.equal(got.ok, false);
  assert.ok(!/ammo/i.test(got.action));
  assert.equal(got.price, null);
});

test('a trap says it needs power while the generator is off', () => {
  const { sv } = setup();
  const trap = STATIONS.find((s) => s.kind === 'trap');
  if (!trap) return;
  const f = sv.frame();
  f.power = 0;
  const me = f.players[0];
  const got = promptFor({ x: trap.x - Math.sin(trap.yaw) * 0.9, z: trap.z - Math.cos(trap.yaw) * 0.9, y: 0 }, me, f, sv.useState(), () => 'Ada', 'VX-7 Rifle', 0);
  assert.equal(got?.why, 'needs power');
  assert.equal(got?.ok, false);
});
