import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PHASE_RACING } from '../src/consts.ts';
import { botWants, itemWeights, rollItem, selfEffect, threatFor } from '../src/items.ts';
import { newKart } from '../src/kart.ts';
import { adopt } from '../src/adopt.ts';
import { Race, type Racer } from '../src/race.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import {
  FLAG_BOOST, FLAG_COMET, FLAG_SHIELD, FLAG_SPIN, ITEM_BOOST, ITEM_COMET, ITEM_FLARE, ITEM_MAX, ITEM_MINE, ITEM_QUAKE, ITEM_SEEKER, ITEM_SHIELD, ITEM_SLICK, encodeState, parseState,
} from '../src/wire.ts';

function racing(bots = 2): Race {
  const race = new Race(11);
  race.setBots(bots);
  race.join('a', 'A');
  race.start();
  for (let i = 0; i < 600 && race.phase !== PHASE_RACING; i++) race.step(16.7);
  race.drain();
  return race;
}

// Parks a kart on the road `s` metres along, `lat` metres off the line, facing along it.
function park(race: Race, r: Racer, s: number, lat = 0): void {
  const at = race.track.at(s, lat);
  r.k.x = at.x;
  r.k.z = at.z;
  r.k.yaw = at.yaw;
  r.k.vx = 0;
  r.k.vz = 0;
  r.k.spinT = 0;
  r.k.shieldT = 0;
  r.flags = 0;
  r.heardAt = race.nowMs;
  r.prog = s;
}

function fly(race: Race, seconds: number, until?: () => boolean): void {
  for (let t = 0; t < seconds * 60; t++) {
    race.nowMs += 1000 / 60;
    for (const r of race.racers) if (!race.driven(r)) r.heardAt = race.nowMs;
    race.pods.step(race, 1 / 60);
    if (until?.()) return;
  }
}

const hits = (race: Race): number[][] => race.events.filter((e) => e.e === 'hit').map((e) => e.a);
const bots = (race: Race): Racer[] => race.racers.filter((r) => r.bot);

test('every item can be rolled somewhere in the field, and the leader never gets the catch-up ones', () => {
  const seen = new Set<number>();
  const rnd = mulberry32(5);
  for (let i = 0; i < 4000; i++) seen.add(rollItem(i % 2 === 0 ? 0.5 : 1, rnd()));
  for (let item = 1; item <= ITEM_MAX; item++) assert.ok(seen.has(item), `item ${item} never comes up`);
  const lead = itemWeights(0);
  for (const item of [ITEM_SEEKER, ITEM_QUAKE, ITEM_COMET]) assert.equal(lead[item], 0, `the leader can get item ${item}`);
  for (let i = 0; i < 2000; i++) assert.ok(![ITEM_SEEKER, ITEM_QUAKE, ITEM_COMET].includes(rollItem(0, rnd())));
});

test('the last kart is likelier to get the comet and the seeker than the middle, and the mine goes to the front', () => {
  const back = itemWeights(1);
  const mid = itemWeights(0.5);
  const front = itemWeights(0);
  assert.ok(back[ITEM_COMET] > mid[ITEM_COMET] && back[ITEM_SEEKER] > mid[ITEM_SEEKER]);
  assert.ok(front[ITEM_MINE] > back[ITEM_MINE]);
});

test('a flare flies straight, spins the first kart in its lane and is spent', () => {
  const race = racing();
  const [owner, mark, other] = bots(race);
  park(race, owner, 300);
  park(race, mark, 330);
  park(race, other, 330, 7);
  owner.item = ITEM_FLARE;
  race.pods.activate(race, owner, ITEM_FLARE);
  assert.equal(race.pods.pods.length, 1);
  fly(race, 1.2, () => hits(race).length > 0);
  const [slot, kind, , , spun, by] = hits(race)[0];
  assert.deepEqual([slot, kind, spun, by], [mark.slot, ITEM_FLARE, 1, owner.slot]);
  assert.ok(mark.k.spinT > 0 && other.k.spinT === 0);
  assert.equal(race.pods.pods.length, 0);
});

test('a flare that misses runs out against the verge instead of flying on for ever', () => {
  const race = racing();
  const [owner] = bots(race);
  park(race, owner, 300);
  owner.k.yaw += 1.4;
  race.pods.activate(race, owner, ITEM_FLARE);
  fly(race, 3);
  assert.equal(race.pods.pods.length, 0);
  assert.ok(race.events.some((e) => e.e === 'boom'));
});

test('a shield takes a flare and is used up, and a kart that is already spinning is passed over', () => {
  const race = racing();
  const [owner, mark, spinner] = bots(race);
  park(race, owner, 300);
  park(race, mark, 320);
  mark.k.shieldT = 5;
  race.pods.activate(race, owner, ITEM_FLARE);
  fly(race, 1, () => hits(race).length > 0);
  assert.equal(hits(race)[0][4], 0);
  assert.equal(mark.k.shieldT, 0);
  assert.equal(mark.k.spinT, 0);
  park(race, mark, 500);
  park(race, spinner, 330);
  spinner.k.spinT = 1;
  race.events = [];
  race.pods.activate(race, owner, ITEM_FLARE);
  fly(race, 0.7);
  assert.equal(hits(race).length, 0, 'a spinning kart is not hit again');
});

test('a seeker turns to reach a kart that is not straight ahead of its owner', () => {
  const race = racing();
  const order = race.rank();
  const [lead, chase] = [order[0], order[order.length - 1]];
  park(race, lead, 420, 5);
  park(race, chase, 300);
  lead.k.vx = Math.sin(lead.k.yaw) * 20;
  lead.k.vz = Math.cos(lead.k.yaw) * 20;
  race.pods.activate(race, chase, ITEM_SEEKER);
  const seeker = race.pods.pods[0];
  seeker.yaw = chase.k.yaw - 0.35;
  fly(race, 5, () => hits(race).length > 0);
  assert.ok(hits(race).length > 0, 'the seeker never arrived');
  assert.deepEqual([hits(race)[0][0], hits(race)[0][5]], [lead.slot, chase.slot]);
});

test('a seeker with nobody ahead goes for the nearest rival, and a seeker whose target finished falls apart', () => {
  const race = racing();
  const lead = race.rank()[0];
  race.pods.activate(race, lead, ITEM_SEEKER);
  const near = race.racers.filter((r) => r !== lead).sort((a, b) => Math.hypot(a.k.x - lead.k.x, a.k.z - lead.k.z) - Math.hypot(b.k.x - lead.k.x, b.k.z - lead.k.z))[0];
  assert.equal(race.pods.pods[0].target, near.slot);
  near.finishMs = 1000;
  fly(race, 0.1);
  assert.equal(race.pods.pods.length, 0);
});

test('a mine arms after a moment, then goes off for everything near it, shields counting kart by kart', () => {
  const race = racing();
  const [owner, a, b] = bots(race);
  park(race, owner, 100);
  park(race, a, 400);
  park(race, b, 404);
  race.pods.activate(race, owner, ITEM_MINE);
  const mine = race.pods.pods[0];
  assert.ok(mine.z !== owner.k.z || mine.x !== owner.k.x);
  mine.x = a.k.x;
  mine.z = a.k.z;
  b.k.shieldT = 4;
  fly(race, 0.5);
  assert.equal(hits(race).length, 0, 'an unarmed mine does nothing');
  fly(race, 0.7);
  const out = hits(race);
  assert.equal(out.length, 2, 'both karts in the blast');
  assert.equal(a.k.spinT > 0, true);
  assert.equal(b.k.spinT, 0);
  assert.equal(b.k.shieldT, 0);
  assert.equal(race.pods.pods.length, 0);
});

test('a mine catches the kart that dropped it once it is armed, and only the six newest stay', () => {
  const race = racing();
  const [owner] = bots(race);
  park(race, owner, 100);
  race.pods.activate(race, owner, ITEM_MINE);
  fly(race, 0.5);
  const mine = race.pods.pods[0];
  mine.x = owner.k.x;
  mine.z = owner.k.z;
  fly(race, 0.3);
  assert.equal(hits(race).length, 0, 'safe while the mine is still arming');
  fly(race, 0.3);
  assert.equal(hits(race).length, 1);
  for (let i = 0; i < 8; i++) race.pods.activate(race, owner, ITEM_MINE);
  assert.equal(race.pods.pods.filter((p) => p.kind === ITEM_MINE).length, 6);
});

test('a quake charges first, then spins karts in reach once each, and spares its owner', () => {
  const race = racing();
  const [owner, near, far] = bots(race);
  park(race, owner, 300);
  park(race, near, 312);
  park(race, far, 360);
  race.pods.activate(race, owner, ITEM_QUAKE);
  fly(race, 0.4);
  assert.equal(hits(race).length, 0, 'the wave has not left yet');
  fly(race, 1);
  assert.equal(hits(race).length, 1);
  assert.equal(hits(race)[0][0], near.slot);
  assert.equal(owner.k.spinT, 0);
  assert.equal(far.k.spinT, 0);
  assert.equal(race.pods.pods.length, 0);
});

test('a seeker does not catch the kart that fired it while it pulls away, but can later', () => {
  const race = racing();
  const [owner] = bots(race);
  park(race, owner, 300);
  race.pods.activate(race, owner, ITEM_SEEKER);
  const seeker = race.pods.pods[0];
  seeker.x = owner.k.x;
  seeker.z = owner.k.z;
  fly(race, 0.2);
  assert.equal(hits(race).length, 0);
  seeker.age = 1;
  seeker.x = owner.k.x;
  seeker.z = owner.k.z;
  fly(race, 0.05);
  assert.equal(hits(race).length, 1);
});

test('a hit gives the kart a short breather before the next one', () => {
  const race = racing();
  const [owner, mark] = bots(race);
  park(race, owner, 300);
  park(race, mark, 320);
  race.pods.activate(race, owner, ITEM_FLARE);
  fly(race, 1, () => hits(race).length > 0);
  mark.k.spinT = 0;
  race.pods.activate(race, owner, ITEM_FLARE);
  fly(race, 1);
  assert.equal(hits(race).length, 1, 'the second flare arrives inside the breather');
});

test('a connected player is hit from what its page reported, and its shield flag is what blocks', () => {
  const race = racing(1);
  const me = race.racerOf('a')!;
  const [owner] = bots(race);
  park(race, owner, 300);
  park(race, me, 330);
  race.pods.activate(race, owner, ITEM_FLARE);
  me.flags = FLAG_SHIELD;
  fly(race, 1, () => hits(race).length > 0);
  assert.equal(hits(race)[0][0], me.slot);
  assert.equal(hits(race)[0][4], 0, 'blocked');
  assert.equal(me.flags & FLAG_SHIELD, 0);
  assert.equal(me.k.spinT, 0, 'the host does not drive a player kart, the page spins itself');
  park(race, me, 330);
  me.flags = FLAG_SPIN;
  race.events = [];
  race.pods.activate(race, owner, ITEM_FLARE);
  fly(race, 1.5);
  assert.equal(hits(race).length, 0);
});

test('items that act on the kart itself change it, and the comet is the biggest push', () => {
  const k = newKart();
  assert.equal(selfEffect(ITEM_BOOST, k), true);
  const boost = k.boostT;
  assert.equal(selfEffect(ITEM_SHIELD, k), true);
  assert.ok(k.shieldT > 0);
  const k2 = newKart();
  selfEffect(ITEM_COMET, k2);
  assert.ok(k2.boostT > boost * 1.5 && k2.boostMul > k.boostMul);
  assert.equal(selfEffect(ITEM_FLARE, k), false);
});

test('threats name what is coming for a kart and how close it is', () => {
  const pod = (kind: number, x: number, z: number, extra = {}): Parameters<typeof threatFor>[0][number] => ({ id: 1, kind, x, z, yaw: 0, age: 0, target: -1, owner: 3, ...extra });
  assert.equal(threatFor([], 0, 0, 0), null);
  assert.equal(threatFor([pod(ITEM_SEEKER, 0, -40, { target: 0 })], 0, 0, 0)?.text, 'Seeker locked on');
  assert.equal(threatFor([pod(ITEM_SEEKER, 0, -40, { target: 1 })], 0, 0, 0), null, 'a seeker on someone else');
  assert.equal(threatFor([pod(ITEM_FLARE, 0, -30)], 0, 0, 0)?.text, 'Flare in your lane');
  assert.equal(threatFor([pod(ITEM_FLARE, 12, -30)], 0, 0, 0), null, 'a flare in another lane');
  assert.equal(threatFor([pod(ITEM_FLARE, 0, 30)], 0, 0, 0), null, 'a flare already past');
  assert.equal(threatFor([pod(ITEM_FLARE, 0, -30, { owner: 0 })], 0, 0, 0), null, 'your own flare');
  assert.equal(threatFor([pod(ITEM_QUAKE, 5, 5)], 0, 0, 0)?.text, 'Quake charging');
  const near = threatFor([pod(ITEM_SEEKER, 0, -10, { target: 0 })], 0, 0, 0)!;
  const far = threatFor([pod(ITEM_SEEKER, 0, -90, { target: 0 })], 0, 0, 0)!;
  assert.ok(near.level > far.level);
});

test('a bot holds a flare until a kart is in front of it, then fires', () => {
  const race = racing();
  const [bot, rival] = bots(race);
  park(race, bot, 300);
  park(race, rival, 500);
  bot.item = ITEM_FLARE;
  bot.itemAge = 3;
  assert.equal(botWants(race, race.pods, bot), false);
  park(race, rival, 330);
  assert.equal(botWants(race, race.pods, bot), true);
  park(race, rival, 330, 6);
  assert.equal(botWants(race, race.pods, bot), false, 'a kart in the next lane is not in the sights');
});

test('a bot pops its shield for a seeker, and keeps a quake for when a rival is close', () => {
  const race = racing();
  const [bot, rival, third] = bots(race);
  park(race, bot, 300);
  park(race, rival, 200);
  park(race, third, 700);
  bot.item = ITEM_SHIELD;
  bot.itemAge = 3;
  assert.equal(botWants(race, race.pods, bot), false);
  race.pods.activate(race, rival, ITEM_SEEKER);
  race.pods.pods[0].target = bot.slot;
  race.pods.pods[0].x = bot.k.x;
  race.pods.pods[0].z = bot.k.z - 30;
  assert.equal(botWants(race, race.pods, bot), true);
  bot.item = ITEM_QUAKE;
  assert.equal(botWants(race, race.pods, bot), false);
  park(race, rival, 290);
  assert.equal(botWants(race, race.pods, bot), true);
});

test('bots in a long race fire what they pick up, and nobody is left holding an item all race', () => {
  const race = new Race(21);
  race.setBots(2);
  race.setLaps(2);
  race.join('a', 'A');
  race.start();
  const used = new Set<number>();
  for (let i = 0; i < 60 * 150 && race.phase <= PHASE_RACING; i++) {
    race.step(16.7);
    for (const e of race.drain()) if (e.e === 'use') used.add(e.a[1]);
  }
  assert.ok(used.size >= 4, `bots only used ${[...used].join(',')}`);
  assert.ok(race.racers.filter((r) => r.bot).every((r) => r.itemAge < 30));
});

test('pods cross the wire and survive a change of host', () => {
  const race = racing();
  const [owner, mark] = bots(race);
  park(race, owner, 300);
  park(race, mark, 400);
  race.pods.activate(race, owner, ITEM_SEEKER);
  race.pods.activate(race, owner, ITEM_MINE);
  const frame = race.frame();
  const back = parseState(JSON.parse(encodeState(frame)));
  assert.equal(back?.pods.length, 2);
  assert.deepEqual(back?.pods.map((p) => p.kind), [ITEM_SEEKER, ITEM_MINE]);
  const next = adopt(race.meta(), back, new Set(['a']), 9000);
  assert.deepEqual(next.pods.pods.map((p) => [p.kind, p.owner]), [[ITEM_SEEKER, owner.slot], [ITEM_MINE, owner.slot]]);
  assert.ok(next.pods.pods.every((p) => p.id < next.pods.next));
});

test('a comet shows on the wire as its own flag, a plain boost does not', () => {
  const race = racing();
  const [a, b] = bots(race);
  race.pods.activate(race, a, ITEM_COMET);
  race.pods.activate(race, b, ITEM_BOOST);
  race.step(34);
  const flags = (slot: number): number => race.frame().karts.find((k) => k.slot === slot)!.flags;
  assert.ok((flags(a.slot) & FLAG_COMET) !== 0 && (flags(a.slot) & FLAG_BOOST) !== 0);
  assert.equal(flags(b.slot) & FLAG_COMET, 0);
  assert.ok((flags(b.slot) & FLAG_BOOST) !== 0);
});
