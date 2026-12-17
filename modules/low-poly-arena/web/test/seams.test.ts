import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS_OFF } from '../src/consts.ts';
import { GrenadeHand } from '../src/grenadehand.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { SURVIVAL_MAP } from '../src/survival/layout.ts';
import { svOf } from '../src/survival/game.ts';
import { SvMirror } from '../src/survival/mirror.ts';
import { mulberry32 } from '../src/util.ts';
import { parseWorld } from '../src/wire.ts';
import { advance, Hand } from './survivalbot.ts';

const ARMS = 1;
const SURVIVE = 2;

function room(): { h: Host; hand: Hand } {
  const h = new Host(instanceOf(0), { rnd: mulberry32(4), bots: BOTS_OFF });
  const hand = new Hand(h, 'p0', 'Player 0');
  hand.send(64);
  advance(h, 0.5);
  return { h, hand };
}

test('choosing the station map starts the mode that owns it, and another mode leaves it', () => {
  const { h } = room();
  h.handleCmd('p0', { c: 'map', v: SURVIVAL_MAP });
  assert.equal(h.mode, SURVIVE);
  assert.equal(h.world.id, SURVIVAL_MAP);
  advance(h, 2);
  h.handleCmd('p0', { c: 'mode', v: ARMS });
  assert.equal(h.mode, ARMS);
  assert.notEqual(h.world.id, SURVIVAL_MAP);
});

test('the mode cannot be flipped back and forth faster than the map', () => {
  const { h } = room();
  h.handleCmd('p0', { c: 'mode', v: ARMS });
  h.handleCmd('p0', { c: 'mode', v: 0 });
  assert.equal(h.mode, ARMS);
});

test('a lost night names no winner', () => {
  const { h } = room();
  h.handleCmd('p0', { c: 'mode', v: SURVIVE });
  advance(h, 0.5);
  h.buildSnapshot();
  h.endRound();
  const ev = parseWorld(JSON.parse(h.buildSnapshot()[0]))!.ev.find((e) => e.k === 'round');
  assert.ok(ev && ev.k === 'round' && ev.winner === -1);
});

test('foes keep moving when a new host starts its clock again', () => {
  const { h } = room();
  h.handleCmd('p0', { c: 'mode', v: SURVIVE });
  advance(h, 0.5);
  const sv = svOf(h);
  const f = sv.spawnFoe(0, 0, [-12, 0])!;
  const m = new SvMirror();
  m.apply(88000, sv.frame());
  m.rebase();
  f.body.x += 1;
  m.apply(50, sv.frame());
  assert.ok(Math.abs(m.views(50)[0].x - f.body.x) < 0.01);
});

test('the grenade count follows a refill up, and a refused throw down', () => {
  const g = new GrenadeHand();
  g.count = 0;
  g.sync(2);
  assert.equal(g.count, 0, 'a throw the host has not heard of yet stays thrown');
  g.sync(0);
  g.sync(2);
  assert.equal(g.count, 2);
});
