import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { CRAWL_GUN } from '../src/survival/crawl.ts';
import { svOf } from '../src/survival/game.ts';
import { facing } from '../src/survival/hudlayout.ts';
import { parseSave, saveToWire } from '../src/survival/pack.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { Hand } from './survivalbot.ts';

function table(): Host {
  const h = new Host(instanceOf(0), { rnd: mulberry32(3), bots: 0 });
  h.setMode(MODES.indexOf(SURVIVAL));
  return h;
}

function seat(h: Host, peer: string, name: string, member?: string): number {
  h.seats.note(peer, member);
  const hand = new Hand(h, peer, name);
  hand.send(64);
  h.step(0.1);
  return hand.ent.slot;
}

function viaWire(h: Host) {
  return parseSave(JSON.parse(JSON.stringify(saveToWire(svOf(h).save()))));
}

function down(h: Host, slot: number): void {
  const sv = svOf(h);
  const p = sv.players.get(slot)!;
  const e = h.ents.get(slot)!;
  p.lives = 0;
  e.protectUntil = 0;
  sv.hurt(slot, 900, sv.spawnFoe(0, 0, [-3, 0])!);
  assert.ok(p.st === 1, 'down');
}

test('a name key with an emoji at the cut survives the wire whole', () => {
  const h = table();
  const key = `${'k'.repeat(15)}\u{1F600}tail`;
  const a = seat(h, 'a', key);
  seat(h, 'b', 'Bo', 'm2');
  svOf(h).players.get(a)!.points = 5;
  h.removeHuman('a');
  h.step(0.1);
  const kept = viaWire(h).stash![0].key;
  assert.ok(!/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(kept), 'no half of an emoji');
  assert.ok(Array.from(kept).length === 16);
});

test('after a host change a downed player can still crawl and shoot, an out player stays out', () => {
  const h = table();
  const a = seat(h, 'a', 'Ada', 'm1');
  const b = seat(h, 'b', 'Bo', 'm2');
  down(h, a);
  const out = svOf(h).players.get(b)!;
  out.st = 2;
  const saved = viaWire(h);
  const next = table();
  seat(next, 'a', 'Ada', 'm1');
  seat(next, 'b', 'Bo', 'm2');
  svOf(next).restore(saved, []);
  const ea = next.ents.get(a)!;
  assert.ok(ea.alive, 'the downed player is alive');
  assert.ok(ea.hp === 1 && ea.weapon === CRAWL_GUN && ea.respawnAt === Infinity, 'and crawling');
  assert.ok(!next.ents.get(b)!.alive, 'the out player is not');
});

test('a purse whose owner is not at the new host waits for them, and keys beat slot numbers', () => {
  const h = table();
  const a = seat(h, 'a', 'Ada', 'm1');
  const b = seat(h, 'b', 'Bo', 'm2');
  svOf(h).players.get(a)!.points = 777;
  svOf(h).players.get(b)!.points = 888;
  const saved = viaWire(h);
  const swapped = table();
  const nb = seat(swapped, 'b', 'Bo', 'm2');
  svOf(swapped).restore(saved, []);
  assert.ok(svOf(swapped).players.get(nb)!.points === 888, 'Bo keeps their own purse in a different slot');
  const na = seat(swapped, 'a', 'Ada', 'm1');
  assert.ok(svOf(swapped).players.get(na)!.points === 777, 'Ada finds hers when she arrives');
});

test('a reload is not a free revive', () => {
  const h = table();
  const a = seat(h, 'a', 'Ada', 'm1');
  seat(h, 'b', 'Bo', 'm2');
  down(h, a);
  const rem = svOf(h).players.get(a)!.down;
  h.removeHuman('a');
  h.step(0.1);
  const back = seat(h, 'a2', 'Ada', 'm1');
  const p = svOf(h).players.get(back)!;
  const e = h.ents.get(back)!;
  assert.ok(p.st === 1 && p.down > 0 && p.down <= rem, 'still down with the time left');
  assert.ok(e.hp === 1 && e.weapon === CRAWL_GUN, 'and crawling');
});

test('numbers past the wire limits are clamped instead of failing the whole roster', () => {
  const h = table();
  const a = seat(h, 'a', 'Ada', 'm1');
  seat(h, 'b', 'Bo', 'm2');
  const sv = svOf(h);
  sv.players.get(a)!.earned = 5e9;
  sv.players.get(a)!.points = 5e9;
  sv.wave = 123456;
  const parsed = viaWire(h);
  assert.ok(parsed.wave === 9999 && parsed.players[0].earned === 99999999);
});

test('a prompt waits until its target is in front of the player, or right beside them', () => {
  const from = { x: 0, z: 0 };
  assert.ok(facing(0, from, { x: 0, z: -5 }), 'straight ahead');
  assert.ok(!facing(0, from, { x: 0, z: 5 }), 'behind');
  assert.ok(!facing(0, from, { x: 5, z: 0 }), 'to the side');
  assert.ok(facing(0, from, { x: 0.5, z: 0.5 }), 'underfoot');
  assert.ok(facing(0, from, null), 'no target to check');
});

test('a long name keeps its purse when the host changes and the relay sends no member id', () => {
  const h = table();
  const a = seat(h, 'a', 'Maximilian the Third');
  svOf(h).players.get(a)!.points = 5000;
  const next = table();
  const na = seat(next, 'a', 'Maximilian the Third');
  svOf(next).restore(viaWire(h), []);
  assert.equal(svOf(next).players.get(na)!.points, 5000);
});

test('two people with the same name each keep their own purse when one leaves with the host', () => {
  const h = table();
  const first = seat(h, 'a', 'Sam');
  const stays = seat(h, 'b', 'Sam');
  svOf(h).players.get(first)!.points = 1111;
  svOf(h).players.get(stays)!.points = 2222;
  const saved = viaWire(h);
  h.removeHuman('a');
  svOf(h).restore(saved, []);
  assert.equal(svOf(h).players.get(stays)!.points, 2222);
});
