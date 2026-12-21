import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEAPONS } from '../src/combat.ts';
import { BOTS_OFF } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { svOf } from '../src/survival/game.ts';
import { CRATE_COST, DOORS, STATIONS } from '../src/survival/layout.ts';
import { QUEST_ROPE } from '../src/survival/layoutdef.ts';
import { useStation } from '../src/survival/gameuse.ts';
import { PHASE_PREP } from '../src/survival/pack.ts';
import { promptFor } from '../src/survival/prompt.ts';
import { BOX_NONE } from '../src/survival/shop.ts';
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
    return promptFor({ x, z, y: STATIONS.find((s) => Math.hypot(s.x - x, s.z - z) < 1)?.y ?? 0 }, me, f, use, () => 'Ada', '7.62 Assault Rifle', 0);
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
      assert.notDeepEqual([me.owned, JSON.stringify(me.wl), me.box], [...was.slice(1), BOX_NONE], `${kind} gives something`);
      me.box = BOX_NONE;
    }
    const trap = ask(...front('trap'), 9000)!;
    assert.equal(trap.ok, power === 1, trap.text);
    if (power === 0) assert.equal(trap.why, 'needs power');
  }
  sv.grid = 0;
  assert.match(ask(...front('power'), 9000)!.text, /Start the generator/);
  sv.grid = 1;
  assert.equal(ask(...front('power'), 9000), null);
});

test('a wall for a blade you own never offers ammunition', () => {
  const { ask, sv } = setup();
  const wall = STATIONS.find((s) => s.kind === 'wall' && WEAPONS[s.item].name === 'Combat Knife');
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
  const got = promptFor({ x: trap.x - Math.sin(trap.yaw) * 0.9, z: trap.z - Math.cos(trap.yaw) * 0.9, y: 0 }, me, f, sv.useState(), () => 'Ada', '7.62 Assault Rifle', 0);
  assert.equal(got?.why, 'needs power');
  assert.equal(got?.ok, false);
});

test('the lanterns and the rope say what is left to do, and nothing once the bell is silent', () => {
  const { sv } = setup();
  sv.doors = 0xffff;
  const quest = STATIONS.filter((s) => s.kind === 'quest');
  const rope = quest.find((s) => s.item === QUEST_ROPE)!;
  const lantern = quest.find((s) => s.item === 1)!;
  const me = sv.frame().players[0];
  const say = (s: (typeof quest)[number], over: object): ReturnType<typeof promptFor> =>
    promptFor({ x: s.x - Math.sin(s.yaw) * 0.9, z: s.z - Math.cos(s.yaw) * 0.9, y: s.y ?? 0 }, me, { ...sv.frame(), ...over }, sv.useState(), () => 'Ada', '7.62 Assault Rifle', 0);
  assert.equal(say(lantern, { power: 0 })?.why, 'needs power');
  assert.equal(say(lantern, { power: 1 })?.ok, true);
  assert.equal(say(lantern, { power: 1, lanterns: 1 }), null);
  assert.equal(say(rope, { lanterns: 3 })?.why, '1 red lantern still lit');
  assert.equal(say(rope, { lanterns: 7 })?.why, 'wait for the toll');
  const now = say(rope, { lanterns: 7, strike: 10, rope: 40 })!;
  assert.equal(now.ok, true);
  assert.equal(now.key, 'Hold V');
  assert.equal(now.progress, 0.4);
  assert.equal(say(rope, { lanterns: 7, bell: 1 }), null);
});

test('a gun that takes the place of another says which one goes', () => {
  const { ask, sv } = setup();
  sv.doors = 0xffff;
  const wall = STATIONS.find((s) => s.kind === 'wall' && WEAPONS[s.item].melee !== true)!;
  const other = WEAPONS.findIndex((w, i) => i > 0 && i !== wall.item && w.melee !== true);
  const p = [...sv.players.values()][0];
  const at = [wall.x - Math.sin(wall.yaw) * 0.9, wall.z - Math.cos(wall.yaw) * 0.9] as const;
  p.owned = 1;
  assert.equal(ask(at[0], at[1], 9000)!.why, null);
  p.owned = 1 | (1 << other);
  assert.equal(ask(at[0], at[1], 9000)!.why, 'swaps your 7.62 Assault Rifle');
});
