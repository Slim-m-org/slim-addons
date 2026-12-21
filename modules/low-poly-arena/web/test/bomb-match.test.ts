import test from 'node:test';
import assert from 'node:assert/strict';
import { BOMB_MAP, SITES } from '../src/bomb/map.ts';
import { PH_BUY, PH_LIVE, PH_OVER, PH_PLANTED, PH_WAIT, parseBombFrame } from '../src/bomb/pack.ts';
import { CHARGE_MS, END_BLAST, END_DEFUSE, END_TIME, END_WIPE, FREEZE_MS, PLANT_MS, ROUND_END_MS, ROUND_MS } from '../src/bomb/rules.ts';
import { ITEMS, KIT_ITEM } from '../src/bomb/shop.ts';
import { parseWorld } from '../src/wire.ts';
import { PLAYING_BIT, teamOfEnt } from '../src/teams.ts';
import { bombHost, onTeam, run, stand } from './bombmatch.ts';

const rifle = ITEMS.findIndex((i) => i.name.includes('7.62 Assault'));

// Two people, one on each side, and nobody else: every move in these tests is made by hand.
function duel() {
  const { h, m, ents } = bombHost(0, 'a', 'b');
  const [a, b] = ents;
  run(h, 100);
  const att = teamOfEnt(a) === m.attackers ? a : b;
  const def = att === a ? b : a;
  return { h, m, att, def };
}

const live = (h: ReturnType<typeof duel>['h']) => run(h, FREEZE_MS + 100);

test('the mode plays on its own map and puts two people on opposite teams', () => {
  const { h, att, def } = duel();
  assert.equal(h.world.id, BOMB_MAP);
  assert.notEqual(teamOfEnt(att), teamOfEnt(def));
});

test('a round starts with a frozen buy phase, and shots are not taken then', () => {
  const { h, m, att } = duel();
  assert.equal(m.phase, PH_BUY);
  assert.ok(h.rules.frozen?.(h));
  assert.ok(att.alive);
  assert.equal(m.carrier, att.slot, 'the only attacker carries the charge');
  live(h);
  assert.equal(m.phase, PH_LIVE);
  assert.ok(Math.abs(h.clockMs - (ROUND_MS - 100)) < 200, `round clock ${h.clockMs}`);
});

test('buying works in the buy phase, takes the money, and is refused once the window shuts', () => {
  const { h, m, att, def } = duel();
  m.kitOf(def).money = 3200;
  h.handleCmd('b' === def.peer ? 'b' : def.peer!, { c: 'buy', v: rifle });
  assert.equal(m.kitOf(def).money, 500);
  assert.equal(def.weapon, ITEMS[rifle].weapon);
  h.handleCmd(att.peer!, { c: 'buy', v: KIT_ITEM });
  assert.equal(m.kitOf(att).defuser, false, 'attackers cannot buy a defuse kit');
  h.handleCmd(att.peer!, { c: 'buy', v: 25 });
  live(h);
  run(h, 15500);
  m.kitOf(def).money = 5000;
  h.handleCmd(def.peer!, { c: 'buy', v: KIT_ITEM });
  assert.equal(m.kitOf(def).defuser, false, 'the window shuts fifteen seconds in');
});

test('planting takes three seconds of holding still on a site, and pays', () => {
  const { h, m, att } = duel();
  live(h);
  const site = SITES[0];
  stand(att, site.at.x, site.at.z);
  const before = m.kitOf(att).money;
  m.using.add(att.slot);
  run(h, PLANT_MS - 300, () => stand(att, site.at.x, site.at.z));
  assert.equal(m.phase, PH_LIVE, 'not yet');
  run(h, 500, () => stand(att, site.at.x, site.at.z));
  assert.equal(m.phase, PH_PLANTED);
  assert.equal(m.planted?.site, 0);
  assert.equal(m.kitOf(att).money, before + 300);
  assert.ok(Math.abs(h.clockMs - (CHARGE_MS - 200)) < 300, `charge clock ${h.clockMs}`);
});

test('moving or letting go starts the plant over, and off a site it never starts', () => {
  const { h, m, att } = duel();
  live(h);
  m.using.add(att.slot);
  stand(att, 0, 30);
  run(h, PLANT_MS + 500, () => stand(att, 0, 30));
  assert.equal(m.phase, PH_LIVE, 'no plant outside a site');
  const s = SITES[1].at;
  run(h, 2000, () => stand(att, s.x, s.z));
  stand(att, s.x + 1.5, s.z);
  run(h, 1500, () => stand(att, s.x + 1.5, s.z));
  assert.equal(m.phase, PH_LIVE, 'a step away started it over');
  m.using.delete(att.slot);
  run(h, 3000, () => stand(att, s.x + 1.5, s.z));
  assert.equal(m.phase, PH_LIVE, 'letting go stops it');
});

function planted() {
  const d = duel();
  live(d.h);
  const at = SITES[0].at;
  d.m.using.add(d.att.slot);
  run(d.h, PLANT_MS + 200, () => stand(d.att, at.x, at.z));
  d.m.using.delete(d.att.slot);
  stand(d.att, 0, 30);
  return d;
}

test('defusing takes ten seconds, and wins the round for the defenders', () => {
  const { h, m, def } = planted();
  const p = m.planted!;
  m.using.add(def.slot);
  run(h, 9600, () => stand(def, p.x + 0.5, p.z));
  assert.equal(m.phase, PH_PLANTED, 'not yet');
  run(h, 600, () => stand(def, p.x + 0.5, p.z));
  assert.equal(m.phase, PH_OVER);
  assert.deepEqual(m.ended, [teamOfEnt(def), END_DEFUSE]);
});

test('a defuse kit halves the time', () => {
  const { h, m, def } = planted();
  m.kitOf(def).defuser = true;
  const p = m.planted!;
  m.using.add(def.slot);
  run(h, 5300, () => stand(def, p.x, p.z + 0.5));
  assert.deepEqual(m.ended, [teamOfEnt(def), END_DEFUSE]);
});

test('the charge goes off after forty seconds, kills whoever stands near it, and wins for the attackers', () => {
  const { h, m, att, def } = planted();
  const p = m.planted!;
  stand(def, p.x + 3, p.z);
  run(h, CHARGE_MS - 500, () => stand(def, p.x + 3, p.z));
  assert.equal(m.phase, PH_PLANTED);
  run(h, 700, () => stand(def, p.x + 3, p.z));
  assert.deepEqual(m.ended, [teamOfEnt(att), END_BLAST]);
  assert.equal(def.alive, false, 'three metres from the blast is fatal');
  assert.ok(att.alive, 'the attacker at their spawn lives');
});

test('the defenders win when time runs out with no charge down', () => {
  const { h, m, def } = duel();
  live(h);
  run(h, ROUND_MS + 200);
  assert.deepEqual(m.ended, [teamOfEnt(def), END_TIME]);
});

test('a kill ends the round when it was the last of a side, and nobody comes back in it', () => {
  const { h, m, att, def } = duel();
  live(h);
  h.blast(att, 500, [att.body.x, att.body.y, att.body.z]);
  assert.equal(att.alive, false);
  run(h, 200);
  assert.deepEqual(m.ended, [teamOfEnt(def), END_WIPE]);
  run(h, ROUND_END_MS - 500);
  assert.equal(att.alive, false, 'no respawn inside the round');
  run(h, 1000);
  assert.equal(m.phase, PH_BUY);
  assert.equal(m.round, 2);
  assert.ok(att.alive, 'back for the next round');
});

test('money after a round: the loser gets loss pay, a planted charge adds to it, the winner gets win pay; the dead lose their gear', () => {
  const { h, m, att, def } = planted();
  const [ma, md] = [m.kitOf(att).money, m.kitOf(def).money];
  m.kitOf(def).prim = 0;
  m.kitOf(def).armor = 100;
  m.using.add(def.slot);
  const p = m.planted!;
  run(h, 10300, () => stand(def, p.x, p.z));
  assert.equal(m.kitOf(def).money, md + 3500 + 300, 'objective win and the defuse bonus');
  assert.equal(m.kitOf(att).money, ma + 1900 + 800, 'loss pay and the plant bonus for the side that lost');
  assert.equal(m.kitOf(def).prim, 0, 'a survivor keeps the gun');
  assert.equal(m.kitOf(def).armor, 100);
});

test('the loss bonus grows with each round lost in a row', () => {
  const { h, m, att } = duel();
  const pays: number[] = [];
  for (let r = 0; r < 3; r++) {
    live(h);
    const before = m.kitOf(att).money;
    run(h, ROUND_MS + 200);
    pays.push(m.kitOf(att).money - before);
    run(h, ROUND_END_MS + 100);
  }
  assert.deepEqual(pays, [1900, 2400, 2900], 'the pistol round loser is paid the second level');
});

test('sides swap after round twelve and money starts over', () => {
  const { h, m, att, def } = duel();
  const team = teamOfEnt(att);
  m.round = 12;
  m.kitOf(att).money = 9000;
  live(h);
  run(h, ROUND_MS + 200);
  run(h, ROUND_END_MS + 100);
  assert.equal(m.round, 13);
  assert.equal(m.attackers, 1 - team, 'the other team attacks now');
  assert.equal(m.kitOf(att).money, 800);
  assert.equal(m.kitOf(def).money, 800);
  assert.equal(m.carrier, def.slot);
});

test('at 12-12 the match goes to overtime with 10000 each, and ends at the first to sixteen', () => {
  const { h, m, att, def } = duel();
  m.score = [12, 12];
  m.round = 24;
  live(h);
  run(h, ROUND_MS + 200);
  run(h, ROUND_END_MS + 100);
  assert.equal(m.round, 25);
  assert.equal(h.phase, 0, 'no winner at 13-12 in overtime');
  assert.equal(m.kitOf(att).money, 10000);
  m.score = [teamOfEnt(def) === 0 ? 15 : 13, teamOfEnt(def) === 1 ? 15 : 13];
  live(h);
  run(h, ROUND_MS + 200);
  run(h, ROUND_END_MS + 100);
  assert.equal(h.phase, 1, 'sixteen wins it');
});

test('every page is told the round state in the world message, and a broken one drops the message', () => {
  const { h } = duel();
  const raw = JSON.parse(h.buildSnapshot()[0]);
  assert.ok(raw.rf, 'the frame is sent');
  const w = parseWorld(raw);
  assert.equal(w?.rf?.ph, PH_BUY);
  assert.equal(parseWorld({ ...raw, rf: { ...raw.rf, ph: 99 } }), null);
  void parseBombFrame;
});

test('with nobody on one side the mode waits', () => {
  const { h, m } = bombHost(0, 'a');
  run(h, 1000);
  assert.equal(m.phase, PH_WAIT);
});

test('bots fill the room to five a side, and never take a seat from a person', () => {
  const { h } = bombHost(2, 'a', 'b', 'c');
  run(h, 500);
  assert.deepEqual([0, 1].map((t) => onTeam(h, t).length), [5, 5]);
  assert.equal([...h.ents.values()].filter((e) => e.kind === 0 && !e.waiting).length, 3);
});

test('somebody who joins in the buy phase never lands on a team mate', () => {
  const { h, m } = bombHost(2, 'a');
  run(h, 100);
  const late = 'z';
  h.addHuman(late, late);
  h.handleState(late, { n: 1, p: [0, 0, 0, 0, 0], f: PLAYING_BIT, w: 0, rc: h.byPeer(late)!.rc, sh: [] });
  run(h, 100);
  const all = [...h.ents.values()].filter((e) => e.alive);
  for (const a of all) for (const b of all) if (a !== b) assert.ok(Math.hypot(a.body.x - b.body.x, a.body.z - b.body.z) > 1, `${a.name} and ${b.name} share a spot`);
  assert.equal(m.phase, PH_BUY);
});
