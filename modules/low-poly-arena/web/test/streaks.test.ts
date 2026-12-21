import test from 'node:test';
import assert from 'node:assert/strict';
import { eyeHeight, SENTRY_GUN, SHOT_ANGLE, WEAPONS } from '../src/combat.ts';
import { FRAME_BUDGET, MAX_HP, SIM_DT } from '../src/consts.ts';
import { Host, type HostEnt } from '../src/host.ts';
import { worldOf } from '../src/maps.ts';
import { ARMOR_MAX, DROP, EARN_AT, RADAR, RADAR_MS, SENTRY, SENTRY_HP, SENTRY_MS } from '../src/streaks.ts';
import { parseCmd, parseRoster, parseWorld, PINE_REV, type ShotClaim } from '../src/wire.ts';
import { world } from './room.ts';

function mk(w = world): Host {
  let s = 5;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const h = new Host(w, { rnd, bots: 0 });
  h.stress = false;
  return h;
}

function pair(): { h: Host; a: HostEnt; b: HostEnt } {
  const h = mk();
  h.addHuman('a', 'Ada');
  h.addHuman('b', 'Bea');
  for (const p of ['a', 'b']) h.handleState(p, { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: h.byPeer(p)!.rc, sh: [] });
  const a = h.byPeer('a')!;
  const b = h.byPeer('b')!;
  a.body.x = 28; a.body.y = 0; a.body.z = 9; a.yaw = 0;
  b.body.x = 28; b.body.y = 0; b.body.z = 19;
  for (const e of [a, b]) e.protectUntil = 0;
  return { h, a, b };
}

const kill = (h: Host, by: HostEnt, victim: HostEnt, weapon = 0): void => {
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

const frame = (h: Host) => parseWorld(JSON.parse(h.buildSnapshot()[0]))!;
const streakOf = (h: Host, slot: number) => frame(h).streaks.ks.find((k) => k.slot === slot);

function aimAt(shooter: HostEnt, x: number, y: number, z: number, n: number): ShotClaim {
  const o = [shooter.body.x, shooter.body.y + eyeHeight(false), shooter.body.z];
  const dx = x - o[0]; const dy = y - o[1]; const dz = z - o[2];
  return { n, w: 0, o: [Math.round(o[0] * 100), Math.round(o[1] * 100), Math.round(o[2] * 100)], yaw: Math.round(Math.atan2(-dx, -dz) * SHOT_ANGLE), pitch: Math.round(Math.atan2(dy, Math.hypot(dx, dz)) * SHOT_ANGLE), seed: 1, at: 0x7fffffff };
}

test('rewards come at 3, 5 and 8 kills in one life and a death loses them', () => {
  const { h, a, b } = pair();
  for (let i = 1; i <= 8; i++) {
    kill(h, a, b);
    const want = EARN_AT.reduce((m, at, kind) => (i >= at ? m | (1 << kind) : m), 0);
    assert.equal(streakOf(h, a.slot)?.ready ?? 0, want, `after ${i} kills`);
    assert.equal(streakOf(h, a.slot)?.count, i);
  }
  kill(h, b, a);
  assert.equal(streakOf(h, a.slot), undefined, 'one death clears the count and the unused rewards');
});

test('a reward that is not earned does nothing', () => {
  const { h, a } = pair();
  for (const kind of [RADAR, DROP, SENTRY]) assert.equal(h.streaks.use(a, kind), false);
  h.handleCmd('a', { c: 'streak', v: SENTRY });
  assert.equal(h.streaks.sentries.length, 0);
  assert.equal(parseCmd({ t: 'c', c: 'streak', v: 3 }), null);
  assert.equal(parseCmd({ t: 'c', c: 'streak', v: -1 }), null);
  assert.deepEqual(parseCmd({ t: 'c', c: 'streak', v: 2 }), { c: 'streak', v: 2 });
});

test('a dead player or one in the wrong mode cannot call anything in', () => {
  const { h, a, b } = pair();
  for (let i = 0; i < 3; i++) kill(h, a, b);
  a.alive = false;
  assert.equal(h.streaks.use(a, RADAR), false);
  a.alive = true;
  h.setMode(1);
  assert.equal(h.streaks.use(a, RADAR), false);
});

test('the radar lasts twelve seconds, is announced, and is used up', () => {
  const { h, a, b } = pair();
  for (let i = 0; i < 3; i++) kill(h, a, b);
  h.handleCmd('a', { c: 'streak', v: RADAR });
  const first = frame(h);
  assert.ok(first.ev.some((e) => e.k === 'streak' && e.slot === a.slot && e.kind === RADAR && e.phase === 0), 'everyone is told');
  const rec = first.streaks.ks.find((k) => k.slot === a.slot)!;
  assert.equal(rec.ready, 0);
  assert.ok(rec.radar >= RADAR_MS / 100 - 2 && rec.radar <= RADAR_MS / 100);
  advance(h, RADAR_MS + 500);
  assert.equal(streakOf(h, a.slot)?.radar ?? 0, 0);
  assert.equal(h.streaks.use(a, RADAR), false, 'it cannot be used twice');
});

test('a supply drop falls, lands, and gives anybody who reaches it full ammo and armour', () => {
  const { h, a, b } = pair();
  for (let i = 0; i < 5; i++) kill(h, a, b);
  b.protectUntil = 0;
  assert.ok(h.streaks.use(a, DROP));
  const crate = h.streaks.crates[0];
  assert.ok(Math.hypot(crate.x - a.body.x, crate.z - a.body.z) < 11, 'it lands nearby');
  assert.ok(frame(h).streaks.cr[0].fall > 20, 'it is still in the air');
  a.mag = WEAPONS.map(() => 0);
  a.body.x = crate.x; a.body.z = crate.z; a.body.y = crate.y;
  advance(h, 1500);
  assert.equal(h.streaks.crates.length, 1, 'not before it lands');
  advance(h, 2500);
  assert.equal(h.streaks.crates.length, 0);
  assert.equal(a.mag[0], WEAPONS[0].mag);
  assert.equal(streakOf(h, a.slot)?.armor, ARMOR_MAX);
});

test('armour takes most of each hit until it runs out', () => {
  const { h, a, b } = pair();
  a.ks = { count: 0, ready: 0, radarUntil: 0, armor: ARMOR_MAX, autoAt: 0 };
  a.body.x = 28; a.body.z = 9;
  b.body.x = 28; b.body.z = 19;
  h.buildSnapshot();
  h.handleState('b', { n: 2, p: [2800, 0, 1900, 0, 0], f: 4, w: 0, rc: b.rc, sh: [aimAt(b, 28, 1.0, 9, 1)] });
  const rifle = WEAPONS[0].damage;
  assert.equal(a.hp, MAX_HP - Math.round(rifle * 0.4));
  assert.equal(Math.round(a.ks!.armor), Math.round(ARMOR_MAX - rifle * 0.6));
  a.ks.armor = 0;
  a.hp = MAX_HP;
  advance(h, 300);
  h.handleState('b', { n: 3, p: [2800, 0, 1900, 0, 0], f: 4, w: 0, rc: b.rc, sh: [aimAt(b, 28, 1.0, 9, 2)] });
  assert.equal(a.hp, MAX_HP - rifle);
});

function sentryRoom(): { h: Host; a: HostEnt; b: HostEnt } {
  const r = pair();
  for (let i = 0; i < 8; i++) kill(r.h, r.a, r.b);
  r.b.alive = true;
  r.b.hp = MAX_HP;
  assert.ok(r.h.streaks.use(r.a, SENTRY));
  return r;
}

test('a sentry fights for its owner, credits the kill to them, and does not feed the streak', () => {
  const { h, a, b } = sentryRoom();
  const deaths = b.deaths;
  for (let i = 0; i < 4; i++) h.buildSnapshot();
  const kills: Array<{ killer: number; w: number }> = [];
  let damaged = false;
  for (let i = 0; i < 8 / SIM_DT && kills.length === 0; i++) {
    b.body.x = 28; b.body.z = 19; b.body.y = 0;
    h.step(SIM_DT);
    if (b.hp < MAX_HP) damaged = true;
    if (i % 3 === 0) for (const f of h.buildSnapshot()) for (const e of parseWorld(JSON.parse(f))!.ev) if (e.k === 'kill' && e.w === SENTRY_GUN) kills.push({ killer: e.killer, w: e.w });
  }
  assert.ok(damaged, 'it shot the other player');
  assert.ok(b.deaths > deaths, 'and killed them in a few seconds');
  assert.deepEqual(kills[0], { killer: a.slot, w: SENTRY_GUN });
  assert.equal(a.ks?.count, 8, 'the kill did not count toward the next reward');
  assert.equal(h.streaks.sentries.length, 1, 'killing someone does not use the sentry up');
});

test('a sentry never shoots its owner and an enemy can shoot it down', () => {
  const { h, a, b } = sentryRoom();
  const s = h.streaks.sentries[0];
  a.body.x = s.x + 2; a.body.z = s.z;
  b.protectUntil = 1e12;
  h.buildSnapshot();
  const aHp = a.hp;
  advance(h, 2000);
  assert.equal(a.hp, aHp, 'its owner is safe');
  b.body.x = s.x; b.body.z = s.z + 8; b.body.y = s.y;
  const centre = s.y + 0.55;
  let n = 0;
  let down = false;
  for (let i = 0; i < 14 && !down; i++) {
    advance(h, 120);
    h.handleState('b', { n: 5 + i, p: [Math.round(b.body.x * 100), Math.round(b.body.y * 100), Math.round(b.body.z * 100), 0, 0], f: 4, w: 0, rc: b.rc, sh: [aimAt(b, s.x, centre, s.z, ++n)] });
    down = h.streaks.sentries.length === 0;
  }
  assert.ok(down, `down after ${n} rifle shots`);
  assert.ok(n >= Math.floor(SENTRY_HP / WEAPONS[0].damage), 'it takes a real fight, not one shot');
  assert.ok(frame(h).ev.some((e) => e.k === 'streak' && e.kind === SENTRY && e.phase === 1));
});

test('a shot a hand to the side of a sentry misses it', () => {
  const { h, b } = sentryRoom();
  const s = h.streaks.sentries[0];
  const hp = s.hp;
  b.body.x = s.x; b.body.z = s.z + 8; b.body.y = s.y;
  b.protectUntil = 1e12;
  h.buildSnapshot();
  h.handleState('b', { n: 5, p: [Math.round(b.body.x * 100), 0, Math.round(b.body.z * 100), 0, 0], f: 4, w: 0, rc: b.rc, sh: [aimAt(b, s.x + 0.5, s.y + 0.55, s.z, 1)] });
  assert.equal(s.hp, hp);
});

test('a sentry runs out after twenty seconds', () => {
  const { h, a } = sentryRoom();
  a.alive = false;
  advance(h, SENTRY_MS + 600);
  assert.equal(h.streaks.sentries.length, 0);
});

test('a sentry cannot be called in while one is out, and there is none in a duel', () => {
  const { h, a } = sentryRoom();
  a.ks!.ready |= 1 << SENTRY;
  assert.equal(h.streaks.use(a, SENTRY), false);
  const d = mk(worldOf(1));
  d.addHuman('a', 'Ada');
  d.handleState('a', { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 2, rc: d.byPeer('a')!.rc, sh: [], pr: PINE_REV });
  const e = d.byPeer('a')!;
  e.ks = { count: 8, ready: 7, radarUntil: 0, armor: 0, autoAt: 0 };
  assert.equal(d.streaks.use(e, RADAR), false);
});

test('streak state in the frame parses, a frame without it is empty, and nonsense is refused', () => {
  const { h, a } = sentryRoom();
  const f = JSON.parse(h.buildSnapshot()[0]);
  assert.ok(f.ks && f.sy);
  assert.equal(parseWorld(f)!.streaks.sy[0].owner, a.slot);
  const bare = { ...f };
  delete bare.ks; delete bare.sy; delete bare.cr;
  assert.deepEqual(parseWorld(bare)!.streaks, { ks: [], sy: [], cr: [] });
  for (const bad of [{ ks: [[0, 1, 9, 0, 0]] }, { ks: [[0, 1]] }, { sy: [[1, 2, 3]] }, { sy: new Array(40).fill([1, 0, 0, 0, 0, 0, 1, 1]) }, { cr: 'x' }, { ks: [[0, 1, 2, 0, 1e9]] }]) {
    assert.equal(parseWorld({ ...f, ...bad }), null, JSON.stringify(bad).slice(0, 60));
  }
});

test('a new host carries on the rewards, the sentry and the crate', () => {
  const { h, a, b } = sentryRoom();
  for (let i = 0; i < 5; i++) kill(h, a, b);
  a.ks!.ready |= 1 << DROP;
  assert.ok(h.streaks.use(a, DROP));
  advance(h, 500);
  const roster = parseRoster(JSON.parse(h.buildRoster()))!;
  const fr = frame(h);
  const recs = new Map(fr.e.map((r) => [r.slot, r]));
  const next = mk();
  next.adopt(roster, recs, new Map([['a', 'Ada'], ['b', 'Bea']]), 100, fr.streaks);
  assert.equal(next.streaks.sentries.length, 1);
  assert.equal(next.streaks.sentries[0].owner, a.slot);
  assert.equal(next.streaks.crates.length, 1);
  assert.equal(next.byPeer('a')!.ks?.count, a.ks!.count);
  assert.equal(next.byPeer('a')!.ks?.ready, a.ks!.ready);
});

test('bots use what they earn', () => {
  const h = mk();
  h.addHuman('a', 'Ada');
  h.handleState('a', { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: h.byPeer('a')!.rc, sh: [] });
  h.setBots(2);
  const bot = [...h.ents.values()].find((e) => e.kind === 1)!;
  bot.ks = { count: 8, ready: 7, radarUntil: 0, armor: 0, autoAt: 0 };
  advance(h, 12000);
  assert.equal(bot.ks?.ready ?? 0, 0);
  assert.ok(h.streaks.sentries.some((s) => s.owner === bot.slot) || bot.deaths > 0);
});

test('a full room with every player holding rewards still fits the frame budget', () => {
  const h = mk();
  for (let i = 0; i < 12; i++) {
    h.addHuman(`p${i}`, `Player${i}`);
    h.handleState(`p${i}`, { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: h.byPeer(`p${i}`)!.rc, sh: [] });
  }
  h.setStress(true);
  let i = 0;
  for (const e of h.ents.values()) {
    e.ks = { count: 9, ready: 7, radarUntil: h.t + 9000, armor: 40, autoAt: 1e12 };
    if (i++ < 6) h.streaks.sentries.push({ id: i, owner: e.slot, x: i, y: 0, z: i, yaw: 1, hp: 100, until: h.t + 9000, lock: 0, fireAt: 0 });
  }
  advance(h, 100);
  for (const f of h.buildSnapshot()) assert.ok(f.length <= FRAME_BUDGET + 200, `a frame of ${f.length} bytes`);
});
