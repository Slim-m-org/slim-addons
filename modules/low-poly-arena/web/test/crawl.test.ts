import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS_OFF } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { LocalPlayer } from '../src/player.ts';
import { CRAWL_GUN, CRAWL_PACE } from '../src/survival/crawl.ts';
import { DOWN_SECONDS, svOf } from '../src/survival/game.ts';
import { SvMirror } from '../src/survival/mirror.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { advance, Hand } from './survivalbot.ts';

function downed(): { h: Host; hands: Hand[]; sv: ReturnType<typeof svOf>; slot: number } {
  const h = new Host(instanceOf(0), { rnd: mulberry32(5), bots: BOTS_OFF });
  const hands = [new Hand(h, 'p0', 'P0'), new Hand(h, 'p1', 'P1')];
  h.setMode(MODES.indexOf(SURVIVAL));
  for (const hand of hands) hand.send(64);
  advance(h, 0.5);
  const sv = svOf(h);
  sv.breakMs = 1e9;
  const f = sv.spawnFoe(0, 0, [-2, 0])!;
  const slot = hands[0].ent.slot;
  sv.players.get(slot)!.lives = 0;
  for (const e of h.ents.values()) e.protectUntil = 0;
  sv.hurt(slot, 500, f);
  sv.foes = [];
  return { h, hands, sv, slot };
}

test('somebody who is down holds only the pistol and keeps it for the whole count', () => {
  const { h, sv, slot } = downed();
  assert.equal(sv.players.get(slot)!.st, 1);
  assert.deepEqual(h.loadoutOf(h.ents.get(slot)!), [CRAWL_GUN]);
  assert.equal(h.ents.get(slot)!.weapon, CRAWL_GUN);
});

test('the one who is down is still in the room: the host still hears them and foes leave them alone', () => {
  const { h, sv, slot } = downed();
  const e = h.ents.get(slot)!;
  assert.ok(e.alive);
  const foe = sv.spawnFoe(0, 0, [e.body.x + 0.5, e.body.z], true)!;
  Object.assign(foe.body, { x: e.body.x + 0.5, z: e.body.z });
  advance(h, 2);
  assert.equal(sv.players.get(slot)!.st, 1, 'still down, not finished off');
});

test('the page of somebody who is down crawls at a fraction of the pace with the pistol, and walks again once up', () => {
  const m = new SvMirror();
  const me = new LocalPlayer();
  m.mine = 4;
  const player = { slot: 4, st: 1, owned: 0b1011, upg: 0, cards: 0, tick: 0, lives: 0, points: 0, down: 30, rem: 30, ready: false, kills: 0, name: '' } as never;
  m.players.set(4, player);
  m.syncMe(me, 4);
  assert.equal(me.crawl, CRAWL_PACE);
  assert.deepEqual(me.loadout, [CRAWL_GUN]);
  m.players.set(4, { ...(player as object), st: 0 } as never);
  m.syncMe(me, 4);
  assert.equal(me.crawl, 1);
  assert.ok(me.loadout.length > 1);
});

test('a player who is not helped is out when the count ends', () => {
  const { h, sv, slot } = downed();
  advance(h, DOWN_SECONDS + 1);
  assert.equal(sv.players.get(slot)!.st, 2);
  assert.ok(!h.ents.get(slot)!.alive);
});
