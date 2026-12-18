import test from 'node:test';
import assert from 'node:assert/strict';
import { ARMS_ORDER } from '../src/armsrace.ts';
import { BLADE, eyeHeight, SHOT_ANGLE, WEAPONS } from '../src/combat.ts';
import { MAX_HP, SIM_DT } from '../src/consts.ts';
import { Host, type HostEnt } from '../src/host.ts';
import { worldOf } from '../src/maps.ts';
import { GRENADE_SHIFT, parseRoster, parseWorld, type ShotClaim, type StateMsg } from '../src/wire.ts';
import { world } from './room.ts';

const ARMS = 1;

function mk(w = world): Host {
  let s = 11;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const h = new Host(w, { rnd, bots: 0 });
  h.stress = false;
  return h;
}

function arena(): { h: Host; a: HostEnt; b: HostEnt } {
  const h = mk();
  h.addHuman('a', 'Ada');
  h.addHuman('b', 'Bea');
  for (const p of ['a', 'b']) h.handleState(p, { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: h.byPeer(p)!.rc, sh: [] });
  h.setMode(ARMS);
  const a = h.byPeer('a')!;
  const b = h.byPeer('b')!;
  for (const e of [a, b]) e.protectUntil = 0;
  return { h, a, b };
}

// A kill through the same path a shot takes.
const kill = (h: Host, by: HostEnt, victim: HostEnt, weapon = by.weapon): void => {
  victim.alive = true;
  victim.hp = MAX_HP;
  victim.protectUntil = 0;
  (h as unknown as { damage(v: HostEnt, n: number, a: HostEnt, w: number, head: boolean, o: number[]): void }).damage(victim, 100, by, weapon, false, [0, 0, 0]);
};

const advance = (h: Host, ms: number): void => {
  for (let i = 0; i < ms / 1000 / SIM_DT; i++) {
    h.step(SIM_DT);
    if (i % 3 === 0) h.buildSnapshot();
  }
};

test('everyone starts on the first weapon and each kill moves the killer one up the order', () => {
  const { h, a, b } = arena();
  assert.equal(a.weapon, ARMS_ORDER[0]);
  for (let i = 1; i < ARMS_ORDER.length; i++) {
    kill(h, a, b);
    assert.equal(a.weapon, ARMS_ORDER[i], `after ${i} kills`);
  }
  assert.equal(a.weapon, BLADE);
  assert.equal(b.weapon, ARMS_ORDER[0], 'the victim does not move');
  assert.equal(h.phase, 0);
});

test('a kill with the last weapon wins the round', () => {
  const { h, a, b } = arena();
  for (let i = 0; i < ARMS_ORDER.length - 1; i++) kill(h, a, b);
  assert.equal(h.phase, 0);
  kill(h, a, b);
  assert.equal(h.phase, 1);
  const ev = [...h.buildSnapshot(), ...h.buildSnapshot()].flatMap((f) => parseWorld(JSON.parse(f))!.ev).find((e) => e.k === 'round' && e.phase === 1);
  assert.equal(ev && ev.k === 'round' ? ev.winner : -2, a.slot);
});

test('the score limit does not end an arms race', () => {
  const { h, a, b } = arena();
  a.kills = 24;
  kill(h, a, b);
  assert.equal(h.phase, 0);
  assert.equal(a.weapon, ARMS_ORDER[1]);
});

test('a blade kill sets the victim back one, never below the first', () => {
  const { h, a, b } = arena();
  kill(h, a, b);
  kill(h, a, b);
  kill(h, b, a, BLADE);
  assert.equal(a.weapon, ARMS_ORDER[1], 'back from level 2 to 1');
  assert.equal(b.weapon, ARMS_ORDER[1], 'the knifer still climbs');
  kill(h, b, a, BLADE);
  kill(h, b, a, BLADE);
  assert.equal(a.weapon, ARMS_ORDER[0], 'stays on the first weapon');
});

test('a death with any other weapon costs nothing', () => {
  const { h, a, b } = arena();
  kill(h, a, b);
  kill(h, b, a);
  assert.equal(a.weapon, ARMS_ORDER[1]);
  assert.equal(b.weapon, ARMS_ORDER[1]);
});

test('the level is kept through a respawn and reset by a new round', () => {
  const { h, a, b } = arena();
  kill(h, a, b);
  kill(h, a, b);
  advance(h, 3500);
  assert.ok(a.alive && b.alive);
  assert.equal(a.weapon, ARMS_ORDER[2]);
  h.setMode(0);
  advance(h, 2000);
  h.setMode(ARMS);
  assert.equal(a.weapon, ARMS_ORDER[0]);
});

test('a player can only fire the weapon they have been given, and ammo never runs out', () => {
  const { h, a, b } = arena();
  a.body.x = 28; a.body.y = 0; a.body.z = 9;
  b.body.x = 28; b.body.y = 0; b.body.z = 12;
  h.buildSnapshot();
  const o = [a.body.x, a.body.y + eyeHeight(false), a.body.z];
  const aimed = (n: number, w: number): ShotClaim => ({ n, w, o: [Math.round(o[0] * 100), Math.round(o[1] * 100), Math.round(o[2] * 100)], yaw: Math.round(Math.atan2(0, -3) * SHOT_ANGLE), pitch: Math.round(Math.atan2(1 - o[1], 3) * SHOT_ANGLE), seed: 1, at: 0x7fffffff });
  const state = (w: number, sh: ShotClaim[]): StateMsg => ({ n: 1, p: [2800, 0, 900, 0, 0], f: 4, w, rc: a.rc, sh });
  h.handleState('a', state(0, [aimed(1, 0)]));
  assert.equal(b.hp, MAX_HP, 'the rifle is not theirs yet');
  let hp = b.hp;
  for (let i = 0; i < 40; i++) {
    advance(h, 250);
    b.hp = MAX_HP;
    h.handleState('a', state(a.weapon, [aimed(10 + i, a.weapon)]));
    hp = Math.min(hp, b.hp);
  }
  assert.ok(hp < MAX_HP, 'the pistol hit');
  assert.equal(h.stats.shotsRejected, 0, 'forty shots, far more than a magazine of 12');
});

test('a switch to any other weapon is ignored but the player still moves', () => {
  const { h, a } = arena();
  const x = a.body.x + 0.5;
  h.handleState('a', { n: 2, p: [Math.round(x * 100), Math.round(a.body.y * 100), Math.round(a.body.z * 100), 0, 0], f: 4, w: 2, rc: a.rc, sh: [] });
  assert.equal(a.weapon, ARMS_ORDER[0]);
  assert.equal(a.body.x, x);
});

test('the blade reaches a couple of metres and uses no ammo', () => {
  const { h, a, b } = arena();
  a.level = ARMS_ORDER.length - 1;
  a.weapon = BLADE;
  a.body.x = 28; a.body.y = 0; a.body.z = 9;
  b.body.x = 28; b.body.y = 0; b.body.z = 10.2;
  h.buildSnapshot();
  const o = [a.body.x, a.body.y + eyeHeight(false), a.body.z];
  const swing = (n: number, tz: number): ShotClaim => ({ n, w: BLADE, o: [Math.round(o[0] * 100), Math.round(o[1] * 100), Math.round(o[2] * 100)], yaw: Math.round(Math.atan2(0, -(tz - o[2])) * SHOT_ANGLE), pitch: Math.round(Math.atan2(1 - o[1], tz - o[2]) * SHOT_ANGLE), seed: 1, at: 0x7fffffff });
  h.handleState('a', { n: 1, p: [2800, 0, 900, 0, 0], f: 4, w: BLADE, rc: a.rc, sh: [swing(1, 10.2)] });
  assert.equal(b.hp, MAX_HP - WEAPONS[BLADE].damage);
  b.body.z = 14;
  b.hp = MAX_HP;
  advance(h, 600);
  h.handleState('a', { n: 2, p: [2800, 0, 900, 0, 0], f: 4, w: BLADE, rc: a.rc, sh: [swing(2, 14)] });
  assert.equal(b.hp, MAX_HP, 'five metres is out of reach');
});

test('bots keep the weapon the mode gave them and still fight', () => {
  const h = mk();
  h.setBots(2);
  h.addHuman('a', 'Ada');
  h.handleState('a', { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: h.byPeer('a')!.rc, sh: [] });
  h.setMode(ARMS);
  const bots = [...h.ents.values()].filter((e) => e.kind === 1);
  assert.ok(bots.length >= 2);
  advance(h, 20000);
  for (const e of bots) assert.ok(ARMS_ORDER.includes(e.weapon) && e.weapon === ARMS_ORDER[e.level ?? 0], `${e.name} holds ${e.weapon}`);
  assert.ok(bots.some((e) => (e.level ?? 0) > 0 || e.deaths > 0), 'the bots fought each other');
});

test('the level survives a host handover and shows on the roster and records', () => {
  const { h, a, b } = arena();
  for (let i = 0; i < 4; i++) kill(h, a, b);
  kill(h, b, a);
  advance(h, 3500);
  const roster = parseRoster(JSON.parse(h.buildRoster()))!;
  assert.equal(roster.o[2], ARMS);
  const recs = new Map(parseWorld(JSON.parse(h.buildSnapshot()[0]))!.e.map((r) => [r.slot, r]));
  const next = mk();
  next.adopt(roster, recs, new Map([['a', 'Ada'], ['b', 'Bea']]), 100);
  assert.equal(next.mode, ARMS);
  assert.equal(next.byPeer('a')!.weapon, ARMS_ORDER[4]);
  assert.equal(next.byPeer('b')!.weapon, ARMS_ORDER[1]);
  kill(next, next.byPeer('a')!, next.byPeer('b')!);
  assert.equal(next.byPeer('a')!.weapon, ARMS_ORDER[5], 'and keeps climbing from there');
});

test('arms race is not offered on the duel map', () => {
  const h = mk(worldOf(1));
  h.setMode(ARMS);
  assert.deepEqual([h.mode, h.world.id], [ARMS, 0], 'the room moves to a map that can host it');
  const g = mk();
  g.setMode(ARMS);
  assert.equal(g.mode, ARMS);
  (g as unknown as { mapChangedAt: number }).mapChangedAt = -1e9;
  g.setMap(1);
  assert.equal(g.mode, 0, 'a duel map puts the room back to free for all');
  const lone = mk(worldOf(1));
  const roster = parseRoster({ t: 'r', k: 1, s: [], m: [0, 5000, 1], pt: [], x: 0, o: [1, 2, ARMS] })!;
  lone.adopt(roster, new Map(), new Map(), 0);
  assert.equal(lone.mode, 0);
});

test('nobody has grenades, so the last kill has to be made with the blade', () => {
  const { h, a } = arena();
  const rec = h.buildSnapshot().flatMap((f) => parseWorld(JSON.parse(f))!.e).find((e) => e.slot === a.slot)!;
  assert.equal((rec.flags >> GRENADE_SHIFT) & 3, 0);
});
