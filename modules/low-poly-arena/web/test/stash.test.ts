import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { svOf } from '../src/survival/game.ts';
import { PHASE_PREP, parseSave, saveToWire } from '../src/survival/pack.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { STASH_MAX } from '../src/survival/stash.ts';
import { START_POINTS } from '../src/survival/waves.ts';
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

test('somebody who steps out and comes back finds their purse, weapons and upgrades, not a fresh start', () => {
  const h = table();
  const sv = svOf(h);
  const a = seat(h, 'a', 'Ada', 'm1');
  seat(h, 'b', 'Bo', 'm2');
  const p = sv.players.get(a)!;
  Object.assign(p, { points: 4321, owned: 0b101111, upg: 5, kills: 7 });
  h.removeHuman('a');
  h.step(0.1);
  assert.ok(!sv.players.has(a), 'gone from the books while away');
  const back = seat(h, 'a2', 'Ada', 'm1');
  const q = sv.players.get(back)!;
  assert.equal(q.points, 4321);
  assert.equal(q.owned, 0b101111);
  assert.equal(q.upg, 5);
  assert.equal(q.kills, 7);
});

test('a stranger with another key starts fresh, and so does a returning name that does not match', () => {
  const h = table();
  const sv = svOf(h);
  const a = seat(h, 'a', 'Ada', 'm1');
  seat(h, 'b', 'Bo', 'm2');
  sv.players.get(a)!.points = 4321;
  h.removeHuman('a');
  h.step(0.1);
  const other = seat(h, 'c', 'Cy', 'm3');
  assert.equal(sv.players.get(other)!.points, START_POINTS);
});

test('without a member key the name finds the record', () => {
  const h = table();
  const sv = svOf(h);
  const a = seat(h, 'a', 'Ada');
  seat(h, 'b', 'Bo');
  sv.players.get(a)!.points = 999;
  h.removeHuman('a');
  h.step(0.1);
  assert.equal(sv.players.get(seat(h, 'a2', 'Ada'))!.points, 999);
});

test('the stash rides in the save so a new host has it, and the roster stays small', () => {
  const h = table();
  const sv = svOf(h);
  seat(h, 'keep', 'Keeper', 'mk');
  for (let i = 0; i < STASH_MAX + 3; i++) {
    const s = seat(h, `x${i}`, `Guest ${i}`, `member-${i}`);
    sv.players.get(s)!.points = 1000 + i;
    h.removeHuman(`x${i}`);
    h.step(0.1);
  }
  const wire = JSON.stringify(saveToWire(sv.save()));
  assert.ok(wire.length < 4096, `the save is ${wire.length} bytes`);
  const parsed = parseSave(JSON.parse(wire));
  assert.equal(parsed.stash?.length, STASH_MAX);
  const next = table();
  const nsv = svOf(next);
  seat(next, 'keep', 'Keeper', 'mk');
  nsv.restore(parsed, []);
  const back = seat(next, 'n', 'Guest 10', 'member-10');
  assert.equal(nsv.players.get(back)!.points, 1010);
});

test('a player whose page is hidden does not hold up the next wave', () => {
  const h = table();
  const sv = svOf(h);
  const a = seat(h, 'a', 'Ada', 'm1');
  const b = seat(h, 'b', 'Bo', 'm2');
  sv.phase = PHASE_PREP;
  sv.breakMs = 20000;
  sv.players.get(a)!.ready = true;
  h.ents.get(b)!.away = true;
  h.step(0.1);
  assert.ok(sv.breakMs <= 6000 + 1, 'ready skip applies with the other page away');
});
