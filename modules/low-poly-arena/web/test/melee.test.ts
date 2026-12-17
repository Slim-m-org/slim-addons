import test from 'node:test';
import assert from 'node:assert/strict';
import { ARMS_ORDER } from '../src/armsrace.ts';
import { BLADE, eyeHeight, MELEE, SHOT_ANGLE, WEAPONS } from '../src/combat.ts';
import { BOTS_OFF, MAX_HP, SIM_DT } from '../src/consts.ts';
import { Host, type HostEnt } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { Melee, MELEE_COOLDOWN, SWING_SECONDS } from '../src/melee.ts';
import { LocalPlayer } from '../src/player.ts';
import { SURVIVAL_MAP } from '../src/survival/layout.ts';
import { svOf } from '../src/survival/game.ts';
import { MODES } from '../src/modes.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { parseShot, parseState, parseWorld, type ShotClaim } from '../src/wire.ts';
import { mulberry32 } from '../src/util.ts';
import { world } from './room.ts';
import { advance as advanceSv, Hand } from './survivalbot.ts';

function plain(): Host {
  const h = new Host(world, { rnd: mulberry32(7), bots: BOTS_OFF });
  h.stress = false;
  h.addHuman('a', 'Ada');
  h.addHuman('b', 'Bea');
  for (const p of ['a', 'b']) h.handleState(p, { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: h.byPeer(p)!.rc, sh: [] });
  for (const e of [...h.ents.values()]) e.protectUntil = 0;
  return h;
}

const place = (e: HostEnt, x: number, z: number): HostEnt => {
  e.body.x = x;
  e.body.y = 0;
  e.body.z = z;
  return e;
};

function claim(from: HostEnt, tx: number, ty: number, tz: number, n: number, w = MELEE, at = 0x7fffffff): ShotClaim {
  const o = [from.body.x, from.body.y + eyeHeight(from.body.crouch), from.body.z];
  const dx = tx - o[0];
  const dy = ty - o[1];
  const dz = tz - o[2];
  return { n, w, o: [Math.round(o[0] * 100), Math.round(o[1] * 100), Math.round(o[2] * 100)], yaw: Math.round(Math.atan2(-dx, -dz) * SHOT_ANGLE), pitch: Math.round(Math.atan2(dy, Math.hypot(dx, dz)) * SHOT_ANGLE), seed: 1, at };
}

function send(h: Host, peer: string, shots: ShotClaim[], weapon = 0): void {
  const e = h.byPeer(peer)!;
  h.handleState(peer, { n: 1, p: [Math.round(e.body.x * 100), 0, Math.round(e.body.z * 100), 0, 0], f: 4, w: weapon, rc: e.rc, sh: shots });
}

const wait = (h: Host, ms: number): void => {
  for (let i = 0; i < ms / 1000 / SIM_DT; i++) {
    h.step(SIM_DT);
    if (i % 3 === 0) h.buildSnapshot();
  }
};

test('a quick strike hurts someone in reach, with a gun in hand', () => {
  const h = plain();
  const a = place(h.byPeer('a')!, 28, 9);
  const b = place(h.byPeer('b')!, 28, 7.6);
  h.buildSnapshot();
  send(h, 'a', [claim(a, 28, 1.0, 7.6, 1)]);
  assert.equal(b.hp, MAX_HP - WEAPONS[MELEE].damage);
  assert.equal(a.weapon, 0, 'the gun stays in hand');
});

test('it misses past its reach and through a wall', () => {
  const h = plain();
  const a = place(h.byPeer('a')!, 28, 9);
  const b = place(h.byPeer('b')!, 28, 5);
  h.buildSnapshot();
  send(h, 'a', [claim(a, 28, 1.0, 5, 1)]);
  assert.equal(b.hp, MAX_HP);
});

test('there is a pause between strikes that the host enforces, whatever the page says', () => {
  const h = plain();
  const a = place(h.byPeer('a')!, 28, 9);
  const b = place(h.byPeer('b')!, 28, 7.6);
  h.buildSnapshot();
  send(h, 'a', [claim(a, 28, 1.0, 7.6, 1)]);
  wait(h, 150);
  send(h, 'a', [claim(a, 28, 1.0, 7.6, 2)]);
  assert.equal(b.hp, MAX_HP - 40, 'the second came too soon');
  assert.equal(h.stats.shotsRejected, 1);
  wait(h, MELEE_COOLDOWN * 1000);
  send(h, 'a', [claim(a, 28, 1.0, 7.6, 3)]);
  assert.equal(b.hp, MAX_HP - 80);
});

test('a strike is judged where the target was on the striker\'s screen', () => {
  const h = plain();
  const a = place(h.byPeer('a')!, 28, 9);
  const b = place(h.byPeer('b')!, 28, 7.6);
  h.buildSnapshot();
  wait(h, 100);
  h.buildSnapshot();
  const seen = h.t;
  wait(h, 200);
  place(b, 28, 3);
  wait(h, 100);
  h.buildSnapshot();
  send(h, 'a', [claim(a, 28, 1.0, 7.6, 1, MELEE, seen)]);
  assert.equal(b.hp, MAX_HP - 40);
});

test('a hit shows up as a hit event for the striker', () => {
  const h = plain();
  const a = place(h.byPeer('a')!, 28, 9);
  place(h.byPeer('b')!, 28, 7.6);
  h.buildSnapshot();
  send(h, 'a', [claim(a, 28, 1.0, 7.6, 1)]);
  const events = h.buildSnapshot().flatMap((f) => parseWorld(JSON.parse(f))?.ev ?? []);
  assert.ok(events.some((e) => e.k === 'hit' && e.shooter === a.slot));
});

test('a swing counts a blow once however many of its rays touch the target', () => {
  const h = plain();
  h.setMode(1);
  for (const e of h.ents.values()) e.protectUntil = 0;
  const a = place(h.byPeer('a')!, 28, 9);
  const b = place(h.byPeer('b')!, 28, 7.4);
  a.level = ARMS_ORDER.length - 1;
  a.weapon = BLADE;
  h.buildSnapshot();
  send(h, 'a', [claim(a, 28, 1.2, 7.4, 1, BLADE)], BLADE);
  assert.equal(MAX_HP - b.hp, WEAPONS[BLADE].damage);
});

test('a strike claim is checked like any other: weapon, size and origin', () => {
  assert.equal(parseShot([1, MELEE, 0, 0, 0, 0, 0, 0, 0]).w, MELEE);
  assert.throws(() => parseShot([1, WEAPONS.length, 0, 0, 0, 0, 0, 0, 0]), 'one past the table is refused');
});

test('a strike from far from the striker is refused', () => {
  const h = plain();
  const a = place(h.byPeer('a')!, 28, 9);
  const b = place(h.byPeer('b')!, 28, 3);
  h.buildSnapshot();
  const far = { ...claim(a, 28, 1.0, 3, 1), o: [2800, 162, 400] as [number, number, number] };
  send(h, 'a', [far]);
  assert.equal(b.hp, MAX_HP);
});

test('in arms race a strike with a gun scores a kill but moves nobody on the ladder', () => {
  const h = plain();
  h.setMode(1);
  for (const e of h.ents.values()) e.protectUntil = 0;
  const a = place(h.byPeer('a')!, 28, 9);
  const b = place(h.byPeer('b')!, 28, 7.6);
  b.hp = 30;
  a.level = 3;
  b.level = 3;
  a.weapon = ARMS_ORDER[3];
  b.weapon = ARMS_ORDER[3];
  h.buildSnapshot();
  send(h, 'a', [claim(a, 28, 1.0, 7.6, 1)], a.weapon);
  assert.equal(b.alive, false);
  assert.equal(a.kills, 1);
  assert.equal(a.level, 3, 'no level for the killer');
  assert.equal(b.level, 3, 'none lost by the victim');
});

test('in arms race the blade still takes a level from the one it kills', () => {
  const h = plain();
  h.setMode(1);
  for (const e of h.ents.values()) e.protectUntil = 0;
  const a = place(h.byPeer('a')!, 28, 9);
  const b = place(h.byPeer('b')!, 28, 7.6);
  b.hp = 30;
  a.level = ARMS_ORDER.length - 2;
  b.level = 3;
  a.weapon = ARMS_ORDER[a.level];
  b.weapon = ARMS_ORDER[3];
  h.buildSnapshot();
  send(h, 'a', [claim(a, 28, 1.0, 7.6, 1, BLADE)], a.weapon);
  assert.equal(b.alive, true, 'a claim for a blade that is not held is not taken');
  a.level = ARMS_ORDER.length - 1;
  a.weapon = BLADE;
  wait(h, 600);
  send(h, 'a', [claim(a, 28, 1.0, 7.6, 2, BLADE)], BLADE);
  assert.equal(b.alive, false);
  assert.equal(b.level, 2);
});

test('in survival a strike hurts a foe, and a teammate is never hurt', () => {
  const h = new Host(instanceOf(0), { rnd: mulberry32(5), bots: BOTS_OFF });
  const hands = [new Hand(h, 'p0', 'Ada'), new Hand(h, 'p1', 'Bea')];
  h.handleCmd('p0', { c: 'mode', v: MODES.indexOf(SURVIVAL) });
  for (const hand of hands) hand.send(64);
  assert.equal(h.world.id, SURVIVAL_MAP);
  advanceSv(h, 14, () => hands.forEach((x) => (x.aims = false)));
  const sv = svOf(h);
  const a = hands[0].ent;
  const b = hands[1].ent;
  place(a, b.body.x + 1.4, b.body.z);
  a.protectUntil = b.protectUntil = 0;
  h.buildSnapshot();
  send(h, 'p0', [claim(a, b.body.x, 1.0, b.body.z, 1)]);
  assert.equal(b.hp, MAX_HP, 'a teammate takes nothing');
  let foe = sv.foes[0];
  for (let i = 0; i < 600 && !foe; i++) {
    advanceSv(h, 0.2);
    foe = sv.foes[0];
  }
  assert.ok(foe, 'a foe turned up');
  place(a, foe.body.x + 1.3, foe.body.z);
  h.buildSnapshot();
  const before = foe.hp;
  h.t += 1000;
  send(h, 'p0', [claim(a, foe.body.x, foe.body.y + 1.2, foe.body.z, 2)]);
  assert.ok(foe.hp < before, `${foe.hp} < ${before}`);
});

test('a swing from the page lunges, leaves a claim, and cannot be repeated until the pause is over', () => {
  const p = new LocalPlayer();
  p.place(28, 0, 9, 0, 1);
  p.alive = true;
  const rnd = mulberry32(3);
  const idle = { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1, aim: false };
  const shots: ShotClaim[] = [];
  let swings = 0;
  for (let i = 0; i < 480; i++) {
    const r = p.step(world, { ...idle, melee: i % 2 === 0 && i < 240 }, i * 1000 * SIM_DT, SIM_DT, rnd, 0);
    shots.push(...r.shots);
    if (r.meleed) swings++;
  }
  assert.equal(shots.length, swings);
  assert.ok(swings >= 3 && swings <= Math.ceil(240 * SIM_DT / MELEE_COOLDOWN) + 1, `${swings} swings`);
  assert.ok(shots.every((s) => s.w === MELEE));
  assert.ok(p.body.z < 8.7, `lunged to ${p.body.z}`);
  const blade = new LocalPlayer();
  blade.place(28, 0, 9, 0, 1);
  blade.alive = true;
  blade.loadout = [BLADE];
  blade.weapon = BLADE;
  const r = blade.step(world, { ...idle, melee: true }, 0, SIM_DT, rnd, 0);
  assert.equal(r.shots[0].w, BLADE, 'with the blade in hand the key swings the blade');
});

test('the swing state starts only on a fresh press, and not during the pause', () => {
  const m = new Melee();
  assert.ok(m.step(true, true, 0.01));
  assert.ok(!m.step(true, true, 0.01), 'held is not pressed again');
  m.step(false, true, 0.01);
  assert.ok(!m.step(true, true, 0.01), 'still in the pause');
  for (let i = 0; i < 100; i++) m.step(false, true, 0.01);
  assert.ok(m.step(true, true, 0.01));
  assert.ok(m.busy);
  m.step(false, true, SWING_SECONDS + 0.01);
  assert.ok(!m.busy);
});

test('a state message carries a strike like any shot, and a bad one is dropped whole', () => {
  const good = parseState({ t: 's', n: 1, p: [0, 0, 0, 0, 0], f: 4, w: 0, rc: 0, sh: [[1, MELEE, 0, 0, 0, 0, 0, 0, 0]] });
  assert.equal(good?.sh[0].w, MELEE);
  assert.equal(parseState({ t: 's', n: 1, p: [0, 0, 0, 0, 0], f: 4, w: 0, rc: 0, sh: [[1, 99, 0, 0, 0, 0, 0, 0, 0]] }), null);
});
